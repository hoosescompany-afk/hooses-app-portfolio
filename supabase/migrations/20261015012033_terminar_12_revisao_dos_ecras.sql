-- Terminar e renovar um contrato: o que a revisão dos ecrãs ainda pediu à base.
--
-- - Uma caução de um contrato revogado antes de começar liquida-se sem saída, que esse contrato não tem
--   (privado.liquidar_caucao); antes, a base pedia uma saída que registar_saida recusava.
-- - Só se devolve o que a liquidação diz que sobra (privado.registar_devolucao, privado.a_devolver_da_liquidacao):
--   devolver mais era mudar o que se retém sem o dizer, e isso faz-se desfazendo a liquidação.
-- - Não se termina antes do prazo, nem se desfaz uma cessação dessas, num contrato com a caução liquidada: as rendas
--   que a liquidação pôs na caução ficavam fora do contrato. Não renovar, que não muda o último dia, regista-se.
-- - Uma saída nova não se regista num contrato que continua na renovação assinada, nem num com a caução já arrumada
--   (privado.registar_saida), como a ficha já não a oferece (mostraASaida).

-- O que a liquidação deixa devolver, em euros: o resto da caução depois das parcelas e do congelado, e, feito o
-- acerto, o que sobrou do congelado. É o aDevolver de contasDaCaucao (src/contratos/caucao.ts).
create function privado.a_devolver_da_liquidacao(l public.liquidacoes, caucao numeric)
returns numeric
language sql
immutable
set search_path = ''
as $$
  with p as (
    select greatest(0, caucao - coalesce(sum((x ->> 'valor')::numeric), 0)) as resta
    from jsonb_array_elements(l.parcelas) as x
  ), c as (
    select p.resta, least(l.congelado, p.resta) as congelado from p
  )
  select c.resta - c.congelado
    + case when l.acerto_em is not null then c.congelado - least(coalesce(l.acerto_excedente, 0), c.congelado) else 0 end
  from c;
$$;
revoke execute on function privado.a_devolver_da_liquidacao(public.liquidacoes, numeric) from public, anon, authenticated;

create or replace function privado.liquidar_caucao(liquidacao jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  k public.contratos := privado.contrato_da_gestao(liquidacao ->> 'contrato_id', 'Só a gestão do contrato liquida a caução.');
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  em date := nullif(liquidacao ->> 'liquidada_em', '')::date;
  as_parcelas jsonb := coalesce(liquidacao -> 'parcelas', '[]'::jsonb);
  o_congelado numeric := coalesce(nullif(liquidacao ->> 'congelado', '')::numeric, 0);
  ate date := nullif(liquidacao ->> 'congelado_ate', '')::date;
  motivo text := nullif(btrim(coalesce(liquidacao ->> 'congelado_motivo', '')), '');
  prazo date := nullif(liquidacao ->> 'devolver_ate', '')::date;
  escrita text := nullif(btrim(coalesce(liquidacao ->> 'nota', '')), '');
  p jsonb;
  novo text;
begin
  if k.caucao <= 0 then
    raise exception 'Este contrato não tem caução.' using errcode = 'P0001';
  end if;
  if k.caucao_recebida_em is null then
    raise exception 'Registe primeiro o dia em que a caução foi recebida.' using errcode = 'P0001';
  end if;
  -- Uma caução devolvida, ou que passou para o contrato que renova este, já está arrumada: liquidá-la outra vez
  -- devolvia-a duas vezes.
  if k.caucao_devolvida is not null then
    raise exception 'A caução deste contrato já está arrumada: foi devolvida, ou passou para o contrato que o renova.'
      using errcode = 'P0001';
  end if;
  if exists (select 1 from public.liquidacoes l where l.contrato_id = k.id and l.desfeita_em is null) then
    raise exception 'A caução já está liquidada. Para a mudar, desfaça primeiro a liquidação.' using errcode = 'P0001';
  end if;
  -- Sem saída, só depois do fim; ou num contrato revogado antes de começar, que não tem saída a registar.
  if not exists (select 1 from public.saidas s where s.contrato_id = k.id and s.desfeita_em is null)
    and coalesce(k.termina_em, k.fim) >= hoje and coalesce(k.termina_em, k.fim) >= k.inicio then
    raise exception 'A caução liquida-se depois da saída: registe primeiro a saída.' using errcode = 'P0001';
  end if;
  if em is null then
    raise exception 'Escreva o dia da liquidação.' using errcode = 'P0001';
  end if;
  if em > hoje then
    raise exception 'A liquidação não pode ser depois de hoje.' using errcode = 'P0001';
  end if;
  if em < k.caucao_recebida_em then
    raise exception 'A liquidação não pode ser antes de a caução ter entrado, a %.',
      to_char(k.caucao_recebida_em, 'DD/MM/YYYY') using errcode = 'P0001';
  end if;
  if jsonb_typeof(as_parcelas) <> 'array' then
    raise exception 'As parcelas não se deixam ler.' using errcode = 'P0001';
  end if;
  if jsonb_array_length(as_parcelas) > 100 then
    raise exception 'Uma liquidação leva até 100 parcelas.' using errcode = 'P0001';
  end if;
  for p in select x from jsonb_array_elements(as_parcelas) as x loop
    if jsonb_typeof(p) <> 'object' or nullif(btrim(coalesce(p ->> 'descricao', '')), '') is null then
      raise exception 'Escreva o que é cada parcela.' using errcode = 'P0001';
    end if;
    if char_length(p ->> 'descricao') > 200 then
      raise exception 'O que é cada parcela vai até 200 caracteres.' using errcode = 'P0001';
    end if;
    if coalesce(p ->> 'tipo', '') not in ('renda', 'preaviso', 'penal', 'dano', 'limpeza', 'consumos', 'encargos', 'outra') then
      raise exception 'Uma parcela não diz o que é.' using errcode = 'P0001';
    end if;
    if not privado.e_valor(p -> 'valor') then
      raise exception 'O valor de cada parcela vai de 0,01 € a 99 999,99 €, com cêntimos no máximo.' using errcode = 'P0001';
    end if;
    if p ? 'mes' and (p ->> 'tipo' <> 'renda' or coalesce(p ->> 'mes', '') !~ '^\d{4}-(0[1-9]|1[0-2])$') then
      raise exception 'Só uma renda diz o mês, e como AAAA-MM.' using errcode = 'P0001';
    end if;
    if nullif(btrim(coalesce(p ->> 'base', '')), '') is null and nullif(btrim(coalesce(p ->> 'motivo', '')), '') is null then
      raise exception 'A parcela "%" não tem cláusula que a funde: escreva o motivo.', p ->> 'descricao' using errcode = 'P0001';
    end if;
    if char_length(p ->> 'base') > 120 or char_length(p ->> 'motivo') > 500 then
      raise exception 'A base vai até 120 caracteres, e o motivo até 500.' using errcode = 'P0001';
    end if;
  end loop;
  if o_congelado < 0 or o_congelado > k.caucao or round(o_congelado, 2) <> o_congelado then
    raise exception 'O valor congelado vai de 0 até à caução, % €.', replace(to_char(k.caucao, 'FM9999990.00'), '.', ',')
      using errcode = 'P0001';
  end if;
  if o_congelado > 0 and ate is null then
    raise exception 'Escreva até quando fica o valor congelado.' using errcode = 'P0001';
  end if;
  if ate < em then
    raise exception 'O valor congelado não pode acabar antes da liquidação.' using errcode = 'P0001';
  end if;
  if char_length(motivo) > 1000 or char_length(escrita) > 1000 then
    raise exception 'O motivo e a nota vão até 1000 caracteres.' using errcode = 'P0001';
  end if;
  if prazo < em then
    raise exception 'O prazo da devolução não pode ser antes da liquidação.' using errcode = 'P0001';
  end if;

  insert into public.liquidacoes (organizacao_id, contrato_id, liquidada_em, parcelas, congelado, congelado_ate,
    congelado_motivo, devolver_ate, nota)
  values (k.organizacao_id, k.id, em, as_parcelas, o_congelado, case when o_congelado > 0 then ate end,
    case when o_congelado > 0 then motivo end, prazo, escrita)
  returning id into novo;
  return novo;
end;
$$;

create or replace function privado.registar_devolucao(devolucao jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  k public.contratos := privado.contrato_da_gestao(devolucao ->> 'contrato_id', 'Só a gestão do contrato regista a devolução.');
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  dia date := nullif(devolucao ->> 'data', '')::date;
  escrita text := nullif(btrim(coalesce(devolucao ->> 'nota', '')), '');
  ja numeric;
  pode numeric;
  novo text;
begin
  if not exists (select 1 from public.liquidacoes l where l.contrato_id = k.id and l.desfeita_em is null) then
    raise exception 'Liquide primeiro a caução: o que se devolve é o que sobra dela.' using errcode = 'P0001';
  end if;
  if dia is null then
    raise exception 'Escreva o dia da devolução.' using errcode = 'P0001';
  end if;
  if dia > hoje then
    raise exception 'A devolução não pode ser depois de hoje.' using errcode = 'P0001';
  end if;
  if dia < k.caucao_recebida_em then
    raise exception 'A devolução não pode ser antes de a caução ter entrado, a %.',
      to_char(k.caucao_recebida_em, 'DD/MM/YYYY') using errcode = 'P0001';
  end if;
  if not privado.e_valor(devolucao -> 'valor') then
    raise exception 'O valor devolvido vai de 0,01 € a 99 999,99 €, com cêntimos no máximo.' using errcode = 'P0001';
  end if;
  if char_length(escrita) > 1000 then
    raise exception 'A nota vai até 1000 caracteres.' using errcode = 'P0001';
  end if;
  select coalesce(sum(d.valor), 0) into ja from public.devolucoes_de_caucao d
  where d.contrato_id = k.id and d.desfeita_em is null;
  select privado.a_devolver_da_liquidacao(l, k.caucao) into pode from public.liquidacoes l
  where l.contrato_id = k.id and l.desfeita_em is null;
  -- Só se devolve o que a liquidação diz que sobra: o resto depois das parcelas e do congelado, e, feito o acerto, o
  -- que sobrou do congelado. Devolver mais é mudar o que se retém, e isso faz-se desfazendo a liquidação.
  if ja + (devolucao ->> 'valor')::numeric > pode then
    raise exception 'O que se devolve não pode passar o que a liquidação deixa devolver, % €. Para devolver mais, desfaça a liquidação e faça-a outra vez.',
      replace(to_char(greatest(0, pode - ja), 'FM9999990.00'), '.', ',') using errcode = 'P0001';
  end if;
  insert into public.devolucoes_de_caucao (organizacao_id, contrato_id, data, valor, nota)
  values (k.organizacao_id, k.id, dia, (devolucao ->> 'valor')::numeric, escrita)
  returning id into novo;
  return novo;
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
  values (k.organizacao_id, k.id, qual, recebida, como, efeito, escrita);
  update public.contratos set termina_em = efeito where id = k.id and organizacao_id = k.organizacao_id;

  -- Uma renovação revogada antes de começar devolve a caução ao contrato que renovava.
  if efeito < k.inicio and k.renova_de is not null then
    perform privado.desfazer_passagem_da_caucao(k.organizacao_id, k.renova_de, k.id);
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

create or replace function privado.desfazer_cessacao(qual text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.cessacoes;
  k public.contratos;
  renovado public.contratos;
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
begin
  -- Primeiro o contrato, e só depois a cessação e a saída, como as outras funções: sem isto, um registar_saida ao
  -- mesmo tempo deixava a saída gravada e a cessação desfeita.
  select * into k from public.contratos x where x.id = qual for update;
  if not found or not (k.organizacao_id in (select privado.minhas_organizacoes()) or privado.e_superadmin()) then
    raise exception 'Este contrato não tem cessação registada.' using errcode = 'P0001';
  end if;
  select * into c from public.cessacoes x
  where x.contrato_id = k.id and x.organizacao_id = k.organizacao_id and x.desfeita_em is null for update;
  if not found then
    raise exception 'Este contrato não tem cessação registada.' using errcode = 'P0001';
  end if;
  if c.efeito_em < hoje then
    raise exception 'O contrato já acabou, a %: a cessação já não se desfaz.', to_char(c.efeito_em, 'DD/MM/YYYY')
      using errcode = 'P0001';
  end if;
  if c.forma <> 'caducidade'
    and exists (select 1 from public.liquidacoes l where l.contrato_id = k.id and l.desfeita_em is null) then
    raise exception 'A caução deste contrato já está liquidada: desfaça primeiro a liquidação.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.saidas s where s.contrato_id = k.id and s.desfeita_em is null) then
    raise exception 'A saída já está registada: a cessação já não se desfaz. Desfaça primeiro a saída.'
      using errcode = 'P0001';
  end if;
  -- Uma renovação revogada antes de começar não volta a renovar um contrato que, entretanto, passou a acabar mais
  -- cedo, ou que tem a cessação registada: ficava um vazio entre os dois, ou um contrato terminado e renovado.
  if k.renova_de is not null then
    select * into renovado from public.contratos x where x.id = k.renova_de and x.organizacao_id = k.organizacao_id
    for update;
    if found and coalesce(renovado.termina_em, renovado.fim) + 1 <> k.inicio then
      raise exception 'O contrato que este renovava passou a acabar a %: a renovação já não o continua, e a cessação não se desfaz.',
        to_char(coalesce(renovado.termina_em, renovado.fim), 'DD/MM/YYYY') using errcode = 'P0001';
    end if;
    if found and renovado.termina_em is not null then
      raise exception 'O contrato que este renovava tem a cessação registada: desfaça-a primeiro.' using errcode = 'P0001';
    end if;
  end if;
  begin
    update public.contratos set termina_em = null where id = k.id and organizacao_id = k.organizacao_id;
  exception when exclusion_violation then
    raise exception 'A unidade já tem outro contrato a começar depois de %: a cessação não se desfaz.',
      to_char(c.efeito_em, 'DD/MM/YYYY') using errcode = 'P0001';
  end;
  update public.cessacoes set desfeita_em = now(), desfeita_por = auth.uid() where id = c.id;
  -- A renovação volta a valer: a caução volta a passar, se ainda puder.
  if k.renova_de is not null and c.efeito_em < k.inicio then
    perform privado.passar_caucao_na_renovacao(k.organizacao_id, k.renova_de, k.id, false);
  end if;
end;
$$;


create or replace function privado.registar_saida(saida jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  k public.contratos := privado.contrato_da_gestao(saida ->> 'contrato_id', 'Só a gestão do contrato regista a saída.');
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  chaves date := nullif(saida ->> 'chaves_em', '')::date;
  vistoria date := nullif(saida ->> 'vistoria_em', '')::date;
  quem text := nullif(btrim(coalesce(saida ->> 'presentes', '')), '');
  escrita text := nullif(btrim(coalesce(saida ->> 'nota', '')), '');
  os_danos jsonb := coalesce(saida -> 'danos', '[]'::jsonb);
  todas boolean := coalesce((saida ->> 'chaves_todas')::boolean, true);
  d jsonb;
  atual text;
begin
  if coalesce(k.termina_em, k.fim) < k.inicio then
    raise exception 'Este contrato não chegou a começar: não há saída a registar.' using errcode = 'P0001';
  end if;
  if coalesce(k.termina_em, k.fim) > hoje + 30 and not exists (
    select 1 from public.cessacoes c where c.contrato_id = k.id and c.desfeita_em is null
  ) then
    raise exception 'Sem cessação registada, a saída regista-se a partir de 30 dias antes do fim do prazo, %. Registe primeiro como acaba o contrato.',
      to_char(k.fim, 'DD/MM/YYYY') using errcode = 'P0001';
  end if;
  -- Uma saída nova não se regista num contrato que continua na renovação assinada (quem lá mora fica, e a caução
  -- passa), nem num com a caução já arrumada: é o que a ficha oferece (mostraASaida). A que já está regista-se outra
  -- vez, para a mudar.
  if not exists (select 1 from public.saidas s where s.contrato_id = k.id and s.desfeita_em is null) then
    if exists (
      select 1 from public.contratos x
      where x.renova_de = k.id and x.organizacao_id = k.organizacao_id and coalesce(x.termina_em, x.fim) >= x.inicio
    ) then
      raise exception 'Este contrato continua na renovação assinada: não há saída a registar.' using errcode = 'P0001';
    end if;
    if k.caucao_devolvida is not null then
      raise exception 'A caução deste contrato já está arrumada: não há saída a registar.' using errcode = 'P0001';
    end if;
  end if;
  if chaves is null then
    raise exception 'Escreva o dia em que as chaves foram entregues.' using errcode = 'P0001';
  end if;
  if chaves > hoje then
    raise exception 'As chaves não podem ter sido entregues depois de hoje.' using errcode = 'P0001';
  end if;
  if chaves < k.inicio then
    raise exception 'As chaves não podem ter sido entregues antes de o contrato começar, a %.',
      to_char(k.inicio, 'DD/MM/YYYY') using errcode = 'P0001';
  end if;
  if vistoria > hoje then
    raise exception 'A vistoria não pode ter sido depois de hoje.' using errcode = 'P0001';
  end if;
  if vistoria < k.inicio then
    raise exception 'A vistoria não pode ter sido antes de o contrato começar, a %.',
      to_char(k.inicio, 'DD/MM/YYYY') using errcode = 'P0001';
  end if;
  if char_length(quem) > 300 then
    raise exception 'Quem esteve na vistoria vai até 300 caracteres.' using errcode = 'P0001';
  end if;
  if char_length(escrita) > 1000 then
    raise exception 'A nota vai até 1000 caracteres.' using errcode = 'P0001';
  end if;
  if jsonb_typeof(os_danos) <> 'array' then
    raise exception 'Os danos não se deixam ler.' using errcode = 'P0001';
  end if;
  if jsonb_array_length(os_danos) > 100 then
    raise exception 'Uma vistoria leva até 100 danos.' using errcode = 'P0001';
  end if;
  for d in select x from jsonb_array_elements(os_danos) as x loop
    if jsonb_typeof(d) <> 'object' or nullif(btrim(coalesce(d ->> 'descricao', '')), '') is null then
      raise exception 'Escreva o que é cada dano.' using errcode = 'P0001';
    end if;
    if char_length(d ->> 'descricao') > 200 then
      raise exception 'O que é cada dano vai até 200 caracteres.' using errcode = 'P0001';
    end if;
    if coalesce(d ->> 'origem', '') not in ('recheio', 'tarifario', 'mao') then
      raise exception 'Cada dano vem do recheio, do tarifário ou escreve-se à mão.' using errcode = 'P0001';
    end if;
    if not privado.e_valor(d -> 'valor') then
      raise exception 'O valor de cada dano vai de 0,01 € a 99 999,99 €, com cêntimos no máximo.' using errcode = 'P0001';
    end if;
  end loop;
  if exists (select 1 from public.liquidacoes l where l.contrato_id = k.id and l.desfeita_em is null) then
    raise exception 'A caução já está liquidada com esta saída. Para a mudar, desfaça primeiro a liquidação.'
      using errcode = 'P0001';
  end if;

  select s.id into atual from public.saidas s where s.contrato_id = k.id and s.desfeita_em is null for update;
  if found then
    update public.saidas set chaves_em = chaves, chaves_todas = todas, vistoria_em = vistoria, presentes = quem,
      danos = os_danos, nota = escrita, mudada_em = now()
    where id = atual;
    return atual;
  end if;
  insert into public.saidas (organizacao_id, contrato_id, chaves_em, chaves_todas, vistoria_em, presentes, danos, nota)
  values (k.organizacao_id, k.id, chaves, todas, vistoria, quem, os_danos, escrita)
  returning id into atual;
  return atual;
end;
$$;
