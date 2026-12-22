-- Terminar e renovar um contrato: o que a revisão final ainda pediu à base.
--
-- - A caução só passa para a renovação quando é a mesma (privado.passar_caucao_na_renovacao). Maior, passava só a do
--   anterior, e a diferença que nunca entrasse deixava a caução inteira por confirmar; o caderno pede "a caução (a
--   mesma)". Com outra caução, o anterior liquida-se e a nova regista-se quando entrar.
-- - Uma renovação revogada antes de começar devolve sempre a caução ao anterior (privado.devolver_caucao_ao_anterior),
--   e a cessação guarda-o (cessacoes.caucao_voltou): a renovação fica sem caução recebida, e a app não a diz por
--   confirmar.
-- - Não se regista à parte a caução de uma renovação que passou do anterior, nem a que voltou para ele
--   (privado.registar_caucao_recebida).
-- - Não se desfaz a liquidação depois de marcado recebido o resto de uma renda que ela cobriu em parte
--   (privado.desfazer_liquidacao, privado.rendas_cobertas_em_parte).
-- - Quem mora na casa lê só as suas reservas canceladas: o motivo do cancelamento de um vizinho dizia o dia em que o
--   contrato dele acaba, que privado.vizinhos já não diz.

alter table public.cessacoes add column caucao_voltou boolean not null default false;

-- Os meses das rendas que a caução da liquidação cobre só em parte, pela ordem das parcelas: o que elas pedem,
-- acumulado, passa a caução nessa parcela, sem a ter passado antes dela. É a cobertura de contasDaCaucao.
create function privado.rendas_cobertas_em_parte(l public.liquidacoes, caucao numeric)
returns setof text
language sql
immutable
set search_path = ''
as $$
  select x.p ->> 'mes'
  from (
    select e.p, sum((e.p ->> 'valor')::numeric) over (order by e.ord) as acumulado
    from jsonb_array_elements(l.parcelas) with ordinality as e(p, ord)
  ) x
  where x.p ->> 'tipo' = 'renda' and x.p ? 'mes'
    and x.acumulado > caucao and x.acumulado - (x.p ->> 'valor')::numeric < caucao;
$$;
revoke execute on function privado.rendas_cobertas_em_parte(public.liquidacoes, numeric) from public, anon, authenticated;

create or replace function privado.passar_caucao_na_renovacao(organizacao text, renovado text, novo text, ao_assinar boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.contratos;
  n public.contratos;
begin
  if not (organizacao in (select privado.minhas_organizacoes()) or privado.e_superadmin()) then
    raise exception 'Só a gestão do contrato o renova.' using errcode = 'P0001';
  end if;
  select * into a from public.contratos x where x.id = renovado and x.organizacao_id = organizacao for update;
  select * into n from public.contratos x where x.id = novo and x.organizacao_id = organizacao for update;
  if a.id is null or n.id is null or n.renova_de is distinct from a.id then
    return false;
  end if;
  if a.caucao <= 0 or a.caucao_recebida_em is null or a.caucao_devolvida is not null or a.termina_em is not null
    or n.caucao <> a.caucao or coalesce(n.termina_em, n.fim) < n.inicio
    or exists (
      select 1 from public.liquidacoes l
      where l.contrato_id = a.id and l.organizacao_id = organizacao and l.desfeita_em is null
    )
  then
    if ao_assinar then
      update public.contratos set caucao_recebida_em = null
      where id = n.id and organizacao_id = organizacao and caucao_recebida_em = n.inicio;
    end if;
    return false;
  end if;
  update public.contratos set caucao_devolvida = jsonb_build_object(
    'data', to_char(n.inicio, 'YYYY-MM-DD'), 'valor', a.caucao, 'motivo', 'Passou para o contrato que o renova.'
  )
  where id = a.id and organizacao_id = organizacao;
  update public.contratos set caucao_recebida_em = n.inicio where id = n.id and organizacao_id = organizacao;
  return true;
end;
$$;

-- Devolve a caução ao contrato renovado quando a renovação é revogada antes de começar: o anterior volta a tê-la, e
-- a renovação deixa de a ter recebida, seja qual for o dia em que lá estava. Devolve se havia passagem a desfazer.
-- (Uma função nova, e não a desfazer_passagem_da_caucao com outro retorno, que pedia um drop.)
create function privado.devolver_caucao_ao_anterior(organizacao text, renovado text, novo text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  n public.contratos;
begin
  select * into n from public.contratos x where x.id = novo and x.organizacao_id = organizacao;
  if not found then
    return false;
  end if;
  update public.contratos a set caucao_devolvida = null
  where a.id = renovado and a.organizacao_id = organizacao
    and a.caucao_devolvida ->> 'motivo' = 'Passou para o contrato que o renova.'
    and (a.caucao_devolvida ->> 'data')::date = n.inicio;
  if not found then
    return false;
  end if;
  update public.contratos set caucao_recebida_em = null where id = n.id and organizacao_id = organizacao;
  return true;
end;
$$;
revoke execute on function privado.devolver_caucao_ao_anterior(text, text, text) from public, anon, authenticated;

-- A de antes fica, a chamar a nova, para nada a chamar com a regra velha.
create or replace function privado.desfazer_passagem_da_caucao(organizacao text, renovado text, novo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform privado.devolver_caucao_ao_anterior(organizacao, renovado, novo);
end;
$$;

create or replace function privado.terminar_contrato(cessacao jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  k public.contratos;
  casa text;
  qual text := cessacao ->> 'forma';
  recebida date := nullif(cessacao ->> 'comunicada_em', '')::date;
  como text := nullif(cessacao ->> 'meio', '');
  efeito date := nullif(cessacao ->> 'efeito_em', '')::date;
  escrita text := nullif(btrim(coalesce(cessacao ->> 'nota', '')), '');
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  renovacao public.contratos;
  canceladas integer;
  nova text;
begin
  select * into k from public.contratos x where x.id = cessacao ->> 'contrato_id' for update;
  if not found or not (k.organizacao_id in (select privado.minhas_organizacoes()) or privado.e_superadmin()) then
    raise exception 'Só a gestão do contrato o termina.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.cessacoes c
    where c.contrato_id = k.id and c.organizacao_id = k.organizacao_id and c.desfeita_em is null
  ) then
    raise exception 'Este contrato já tem a cessação registada. Para a mudar, desfaça-a primeiro.' using errcode = 'P0001';
  end if;
  if qual is null or qual not in ('denuncia', 'revogacao', 'resolucao', 'caducidade') then
    raise exception 'Escolha como acaba o contrato.' using errcode = 'P0001';
  end if;
  -- Com a caução liquidada, um fim mais cedo deixava fora do contrato as rendas que a liquidação pôs nela: desfaz-se
  -- primeiro. Não renovar não muda o último dia, e regista-se.
  if qual <> 'caducidade'
    and exists (select 1 from public.liquidacoes l where l.contrato_id = k.id and l.desfeita_em is null) then
    raise exception 'A caução deste contrato já está liquidada: desfaça primeiro a liquidação.' using errcode = 'P0001';
  end if;
  if como is not null and como not in ('email', 'carta-registada', 'em-mao', 'outro') then
    raise exception 'Escolha como chegou a comunicação.' using errcode = 'P0001';
  end if;
  if efeito is null then
    raise exception 'Escreva o dia em que o contrato acaba.' using errcode = 'P0001';
  end if;
  if efeito > k.fim then
    raise exception 'O contrato não pode acabar depois do prazo, %.', to_char(k.fim, 'DD/MM/YYYY') using errcode = 'P0001';
  end if;
  if efeito < k.inicio - 1 then
    raise exception 'O contrato não pode acabar antes de começar, a %.', to_char(k.inicio, 'DD/MM/YYYY')
      using errcode = 'P0001';
  end if;
  -- Um contrato que já começou não acaba antes do início: um ano trocado no dia de efeito deixava-o como se nunca
  -- tivesse vigorado, com as rendas recebidas fora das contas, e sem volta, que o dia de efeito já passou.
  if efeito < k.inicio and k.inicio <= hoje then
    raise exception 'O contrato já começou, a %: não pode acabar antes disso.', to_char(k.inicio, 'DD/MM/YYYY')
      using errcode = 'P0001';
  end if;
  if qual = 'caducidade' and efeito <> k.fim then
    raise exception 'Sem renovação, o contrato acaba no fim do prazo, %.', to_char(k.fim, 'DD/MM/YYYY')
      using errcode = 'P0001';
  end if;
  if qual <> 'caducidade' and recebida is null then
    raise exception 'Escreva o dia em que a comunicação chegou.' using errcode = 'P0001';
  end if;
  if recebida > hoje then
    raise exception 'A comunicação não pode ter chegado depois de hoje.' using errcode = 'P0001';
  end if;
  -- Uma denúncia ou uma resolução não produzem efeito antes de chegarem; um acordo pode dizer que já saiu.
  if qual in ('denuncia', 'resolucao') and efeito < recebida then
    raise exception 'O contrato não pode acabar antes de a comunicação chegar, a %.', to_char(recebida, 'DD/MM/YYYY')
      using errcode = 'P0001';
  end if;
  if char_length(escrita) > 1000 then
    raise exception 'A nota vai até 1000 caracteres.' using errcode = 'P0001';
  end if;
  -- Uma renovação assinada promete a unidade aos mesmos titulares no dia a seguir ao prazo: terminar antes deixava
  -- um vazio entre os dois, com a renovação a dizer que não o há.
  select * into renovacao from public.contratos x
  where x.renova_de = k.id and x.organizacao_id = k.organizacao_id
    and coalesce(x.termina_em, x.fim) >= x.inicio
  limit 1;
  if found then
    raise exception 'Este contrato já tem uma renovação assinada, a começar a %. Termine primeiro a renovação.',
      to_char(renovacao.inicio, 'DD/MM/YYYY') using errcode = 'P0001';
  end if;

  insert into public.cessacoes (organizacao_id, contrato_id, forma, comunicada_em, meio, efeito_em, nota)
  values (k.organizacao_id, k.id, qual, recebida, como, efeito, escrita)
  returning id into nova;
  update public.contratos set termina_em = efeito where id = k.id and organizacao_id = k.organizacao_id;

  -- Uma renovação revogada antes de começar devolve a caução ao contrato que renovava, e a cessação di-lo: a
  -- renovação fica sem caução recebida, e não por confirmar.
  if efeito < k.inicio and k.renova_de is not null
    and privado.devolver_caucao_ao_anterior(k.organizacao_id, k.renova_de, k.id) then
    update public.cessacoes set caucao_voltou = true where id = nova;
  end if;

  -- As reservas que os titulares marcaram nos espaços desta casa para depois do último dia cancelam-se, como as de um
  -- fecho, com o contrato no lugar do fecho: quem as tinha lê porquê. Ficam as de quem tem outro contrato na mesma
  -- casa nesse dia (quem muda de quarto).
  select u.casa_id into casa from public.unidades u where u.id = k.unidade_id and u.organizacao_id = k.organizacao_id;
  update public.reservas r set cancelamento = jsonb_build_object(
    'contratoId', k.id, 'fechoId', '', 'motivo', 'O contrato acaba a ' || to_char(efeito, 'DD/MM/YYYY') || '.',
    'de', '', 'ate', '', 'autor', 'A gestão', 'canceladaEm', to_char(now() at time zone 'Europe/Lisbon', 'YYYY-MM-DD"T"HH24:MI'))
  from public.zonas z
  where z.id = r.zona_id and z.casa_id = casa and r.cancelamento is null and r.fim > now()
    and (r.inicio at time zone 'Europe/Lisbon')::date > efeito
    and r.inquilino_id in (select t.inquilino_id from public.contrato_titulares t where t.contrato_id = k.id)
    and not exists (
      select 1 from public.contrato_titulares t2
      join public.contratos k2 on k2.id = t2.contrato_id
      join public.unidades u2 on u2.id = k2.unidade_id and u2.organizacao_id = k2.organizacao_id
      where t2.inquilino_id = r.inquilino_id and k2.id <> k.id and u2.casa_id = casa
        and k2.inicio <= (r.inicio at time zone 'Europe/Lisbon')::date
        and coalesce(k2.termina_em, k2.fim) >= (r.inicio at time zone 'Europe/Lisbon')::date
    );
  get diagnostics canceladas = row_count;
  return canceladas;
end;
$$;

create or replace function privado.registar_caucao_recebida(qual text, dia date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  k public.contratos := privado.contrato_da_gestao(qual, 'Só a gestão do contrato regista a caução.');
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
begin
  if k.caucao <= 0 then
    raise exception 'Este contrato não tem caução.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.liquidacoes l where l.contrato_id = k.id and l.desfeita_em is null) then
    raise exception 'A caução já está liquidada. Para mudar o dia em que entrou, desfaça primeiro a liquidação.'
      using errcode = 'P0001';
  end if;
  if dia > hoje then
    raise exception 'A caução não pode ter entrado depois de hoje.' using errcode = 'P0001';
  end if;
  -- A caução de uma renovação que passou do contrato anterior, ou que voltou para ele quando a renovação foi
  -- revogada antes de começar, não entrou à parte: registá-la punha a mesma caução a devolver duas vezes.
  if k.renova_de is not null and exists (
    select 1 from public.contratos a
    where a.id = k.renova_de and a.organizacao_id = k.organizacao_id
      and a.caucao_devolvida ->> 'motivo' = 'Passou para o contrato que o renova.'
      and (a.caucao_devolvida ->> 'data')::date = k.inicio
  ) then
    raise exception 'A caução deste contrato passou do contrato anterior, no dia em que começa: não se regista à parte.'
      using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.cessacoes c
    where c.contrato_id = k.id and c.organizacao_id = k.organizacao_id and c.desfeita_em is null and c.caucao_voltou
  ) then
    raise exception 'A caução voltou ao contrato que este renovava, que não chegou a começar: não se regista aqui.'
      using errcode = 'P0001';
  end if;
  update public.contratos set caucao_recebida_em = dia where id = k.id and organizacao_id = k.organizacao_id;
end;
$$;

create or replace function privado.desfazer_liquidacao(qual text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  k public.contratos := privado.contrato_da_gestao(qual, 'Só a gestão do contrato desfaz a liquidação.');
  mes_marcado text;
begin
  if exists (select 1 from public.devolucoes_de_caucao d where d.contrato_id = k.id and d.desfeita_em is null) then
    raise exception 'Há devoluções registadas desta caução: desfaça-as primeiro.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.liquidacoes l where l.contrato_id = k.id and l.desfeita_em is null and l.divida_paga_em is not null
  ) then
    raise exception 'A dívida desta liquidação está dada por paga: desfaça primeiro o pagamento.' using errcode = 'P0001';
  end if;
  -- Uma renda que a caução cobriu em parte, e cujo resto se marcou recebido, passava a contar inteira sem a
  -- liquidação: a marca diz que o resto entrou, e não o mês todo.
  select m.mes into mes_marcado
  from public.liquidacoes l
  cross join lateral privado.rendas_cobertas_em_parte(l, k.caucao) as r(mes)
  join public.marcas_de_pagamento m
    on m.contrato_id = k.id and m.organizacao_id = k.organizacao_id and m.mes = r.mes and m.tipo = 'recebida'
  where l.contrato_id = k.id and l.organizacao_id = k.organizacao_id and l.desfeita_em is null
  limit 1;
  if mes_marcado is not null then
    raise exception 'O resto da renda de % foi marcado como recebido, depois de a caução cobrir parte dela: desfaça primeiro a marca, nas Receitas.',
      to_char(to_date(mes_marcado || '-01', 'YYYY-MM-DD'), 'MM/YYYY') using errcode = 'P0001';
  end if;
  update public.liquidacoes set desfeita_em = now(), desfeita_por = auth.uid()
  where contrato_id = k.id and organizacao_id = k.organizacao_id and desfeita_em is null;
  if not found then
    raise exception 'A caução deste contrato não está liquidada.' using errcode = 'P0001';
  end if;
end;
$$;

-- Quem mora na casa lê as reservas dos espaços dela, e das canceladas só as suas.
alter policy "A gestão e quem mora na casa leem as reservas"
  on public.reservas
  using (
    organizacao_id in (select privado.minhas_organizacoes())
    or (select privado.e_superadmin())
    or (zona_id in (select privado.zonas_onde_moro())
      and (cancelamento is null or inquilino_id in (select privado.inquilinos_que_sou())))
  );
