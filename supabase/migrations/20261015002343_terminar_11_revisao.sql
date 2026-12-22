-- Terminar e renovar um contrato: as correcções da revisão adversarial.
--
-- - A caução passa para a renovação pela base (privado.passar_caucao_na_renovacao), e só quando deve: o anterior
--   recebeu-a, não a devolveu nem liquidou, não tem cessação, e a nova é igual ou maior. Igual, a renovação fica com
--   ela recebida no dia em que começa; maior, a diferença paga-se e a renovação regista-a recebida quando entrar.
--   Menor, não passa: o anterior liquida-se como os outros. Antes passava também com a nova menor, e a diferença
--   desaparecia das contas.
-- - Uma renovação revogada antes de começar devolve a caução ao anterior (privado.desfazer_passagem_da_caucao), e
--   desfazer essa revogação volta a passá-la. Antes, o anterior ficava "devolvido" sem nada se ter devolvido.
-- - Não se renova um contrato com a cessação registada (privado.conferir_o_renovado), nem se desfaz a revogação de
--   uma renovação cujo contrato anterior tem, entretanto, a cessação registada.
-- - Não se liquida uma caução já arrumada (devolvida, ou passada para a renovação).
-- - A dívida que fica para lá da caução, fora das rendas (danos, cláusula penal, pré-aviso, consumos), dá-se por paga
--   num dia (liquidacoes.divida_paga_em, privado.registar_divida_paga): até lá, a caução não fica arrumada.
-- - O acerto do congelado não se desfaz depois de se ter devolvido o que ele libertou.
-- - Uma denúncia ou uma resolução não produzem efeito antes de a comunicação chegar.
-- - desfazer_cessacao tranca o contrato antes de ler a cessação e a saída, como as outras funções desta obra.
-- - A API deixa de poder mudar contratos: a caução, as datas e a unidade só mudam pelas funções.
-- - Quem só tem um contrato revogado antes de começar continua a ler a casa (casas_onde_moro), e os vizinhos só
--   recebem o fim efectivo dos outros depois de ter passado, sem os contratos que não chegaram a começar.

-- --- A dívida paga ------------------------------------------------------------------------------------------------

alter table public.liquidacoes add column divida_paga_em date;
alter table public.liquidacoes add constraint liquidacoes_divida_depois_da_liquidacao
  check (divida_paga_em is null or divida_paga_em >= liquidada_em);

-- O que a liquidação deixa em dívida, em euros: o que as parcelas pedem para lá da caução e o excedente do acerto
-- para lá do congelado. É a conta de contasDaCaucao (src/contratos/caucao.ts), sem as devoluções.
create function privado.divida_da_liquidacao(l public.liquidacoes, caucao numeric)
returns numeric
language sql
immutable
set search_path = ''
as $$
  with p as (
    select coalesce(sum((x ->> 'valor')::numeric), 0) as pedido from jsonb_array_elements(l.parcelas) as x
  )
  select greatest(0, p.pedido - caucao)
    + greatest(0, coalesce(l.acerto_excedente, 0) - least(l.congelado, greatest(0, caucao - p.pedido)))
  from p;
$$;
revoke execute on function privado.divida_da_liquidacao(public.liquidacoes, numeric) from public, anon, authenticated;

create function privado.registar_divida_paga(qual text, dia date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  k public.contratos := privado.contrato_da_gestao(qual, 'Só a gestão do contrato regista a dívida paga.');
  l public.liquidacoes;
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
begin
  select * into l from public.liquidacoes x where x.contrato_id = k.id and x.desfeita_em is null for update;
  if not found then
    raise exception 'A caução deste contrato não está liquidada.' using errcode = 'P0001';
  end if;
  if dia is not null then
    if privado.divida_da_liquidacao(l, k.caucao) <= 0 then
      raise exception 'Esta liquidação não deixou nada em dívida.' using errcode = 'P0001';
    end if;
    if dia > hoje then
      raise exception 'A dívida não pode ter sido paga depois de hoje.' using errcode = 'P0001';
    end if;
    if dia < l.liquidada_em then
      raise exception 'A dívida não pode ter sido paga antes da liquidação, a %.', to_char(l.liquidada_em, 'DD/MM/YYYY')
        using errcode = 'P0001';
    end if;
  end if;
  update public.liquidacoes set divida_paga_em = dia where id = l.id;
end;
$$;

-- --- A caução que passa na renovação ------------------------------------------------------------------------------

-- O contrato que se renova, trancado: não se renova um contrato com a cessação registada (a de "não renovar"
-- incluída), que é o inverso do que terminar_contrato recusa.
create function privado.conferir_o_renovado(organizacao text, renovado text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.contratos;
begin
  if not (organizacao in (select privado.minhas_organizacoes()) or privado.e_superadmin()) then
    raise exception 'Só a gestão do contrato o renova.' using errcode = 'P0001';
  end if;
  select * into a from public.contratos x where x.id = renovado and x.organizacao_id = organizacao for update;
  if found and a.termina_em is not null then
    raise exception 'O contrato que este renova tem a cessação registada, a acabar a %. Desfaça primeiro a cessação.',
      to_char(a.termina_em, 'DD/MM/YYYY') using errcode = 'P0001';
  end if;
end;
$$;

-- Passa a caução do contrato renovado para o que o renova, quando deve. Devolve se passou. Ao assinar, quando não
-- passa, a renovação não fica com a caução recebida no dia em que começa, que nenhum dinheiro entrou.
create function privado.passar_caucao_na_renovacao(organizacao text, renovado text, novo text, ao_assinar boolean)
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
    or n.caucao < a.caucao or coalesce(n.termina_em, n.fim) < n.inicio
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
  if n.caucao = a.caucao then
    update public.contratos set caucao_recebida_em = n.inicio
    where id = n.id and organizacao_id = organizacao and caucao_recebida_em is null;
  elsif n.caucao_recebida_em = n.inicio then
    -- Maior: a diferença paga-se, e a renovação regista a caução recebida quando entrar.
    update public.contratos set caucao_recebida_em = null where id = n.id and organizacao_id = organizacao;
  end if;
  return true;
end;
$$;

-- Desfaz a passagem quando a renovação é revogada antes de começar: o anterior volta a ter a caução, e a renovação
-- deixa de a ter recebida. Menos quando a renovação já registou a caução recebida noutro dia (a maior, com a
-- diferença paga): então o dinheiro todo está nela, e devolve-se por ela.
create function privado.desfazer_passagem_da_caucao(organizacao text, renovado text, novo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  n public.contratos;
begin
  select * into n from public.contratos x where x.id = novo and x.organizacao_id = organizacao;
  if not found or (n.caucao_recebida_em is not null and n.caucao_recebida_em <> n.inicio) then
    return;
  end if;
  update public.contratos a set caucao_devolvida = null
  where a.id = renovado and a.organizacao_id = organizacao
    and a.caucao_devolvida ->> 'motivo' = 'Passou para o contrato que o renova.'
    and (a.caucao_devolvida ->> 'data')::date = n.inicio;
  if found then
    update public.contratos set caucao_recebida_em = null
    where id = n.id and organizacao_id = organizacao and caucao_recebida_em = n.inicio;
  end if;
end;
$$;

revoke execute on function privado.conferir_o_renovado(text, text) from public, anon;
revoke execute on function privado.passar_caucao_na_renovacao(text, text, text, boolean) from public, anon;
revoke execute on function privado.desfazer_passagem_da_caucao(text, text, text) from public, anon, authenticated;
revoke execute on function privado.registar_divida_paga(text, date) from public, anon;
-- assinar_rascunho corre como quem chama, e chama as duas primeiras.
grant execute on function privado.conferir_o_renovado(text, text) to authenticated;
grant execute on function privado.passar_caucao_na_renovacao(text, text, text, boolean) to authenticated;
grant execute on function privado.registar_divida_paga(text, date) to authenticated;

create function public.registar_divida_paga(qual text, dia date)
returns void language sql security invoker set search_path = ''
as $$ select privado.registar_divida_paga(qual, dia); $$;
revoke execute on function public.registar_divida_paga(text, date) from public, anon;
grant execute on function public.registar_divida_paga(text, date) to authenticated;

-- --- Terminar ---------------------------------------------------------------------------------------------------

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

-- --- A liquidação -------------------------------------------------------------------------------------------------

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
  if not exists (select 1 from public.saidas s where s.contrato_id = k.id and s.desfeita_em is null)
    and coalesce(k.termina_em, k.fim) >= hoje then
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

create or replace function privado.desfazer_liquidacao(qual text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  k public.contratos := privado.contrato_da_gestao(qual, 'Só a gestão do contrato desfaz a liquidação.');
begin
  if exists (select 1 from public.devolucoes_de_caucao d where d.contrato_id = k.id and d.desfeita_em is null) then
    raise exception 'Há devoluções registadas desta caução: desfaça-as primeiro.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.liquidacoes l where l.contrato_id = k.id and l.desfeita_em is null and l.divida_paga_em is not null
  ) then
    raise exception 'A dívida desta liquidação está dada por paga: desfaça primeiro o pagamento.' using errcode = 'P0001';
  end if;
  update public.liquidacoes set desfeita_em = now(), desfeita_por = auth.uid()
  where contrato_id = k.id and organizacao_id = k.organizacao_id and desfeita_em is null;
  if not found then
    raise exception 'A caução deste contrato não está liquidada.' using errcode = 'P0001';
  end if;
end;
$$;

-- O valor congelado: o acerto, quando a factura chega, ou mantê-lo depois do prazo, com o motivo; e desfazer o
-- acerto, menos depois de se ter devolvido o que ele libertou, ou de a dívida estar dada por paga.
create or replace function privado.mudar_congelado(qual text, mudanca jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  k public.contratos := privado.contrato_da_gestao(qual, 'Só a gestão do contrato acerta a caução.');
  l public.liquidacoes;
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  em date := nullif(mudanca ->> 'acerto_em', '')::date;
  ate date := nullif(mudanca ->> 'congelado_ate', '')::date;
  escrita text := nullif(btrim(coalesce(mudanca ->> 'nota', '')), '');
  pedido numeric;
  devolvido numeric;
begin
  select * into l from public.liquidacoes x where x.contrato_id = k.id and x.desfeita_em is null for update;
  if not found then
    raise exception 'A caução deste contrato não está liquidada.' using errcode = 'P0001';
  end if;
  if l.congelado <= 0 then
    raise exception 'Esta liquidação não congelou nenhum valor.' using errcode = 'P0001';
  end if;
  if char_length(escrita) > 1000 then
    raise exception 'A nota vai até 1000 caracteres.' using errcode = 'P0001';
  end if;
  if l.divida_paga_em is not null and (coalesce((mudanca ->> 'desfazer_acerto')::boolean, false) or mudanca ? 'acerto_em') then
    raise exception 'A dívida desta liquidação está dada por paga: desfaça primeiro o pagamento.' using errcode = 'P0001';
  end if;
  if coalesce((mudanca ->> 'desfazer_acerto')::boolean, false) then
    -- Sem o acerto, o que se pode devolver é só o resto da caução depois das parcelas e do congelado.
    select coalesce(sum((x ->> 'valor')::numeric), 0) into pedido from jsonb_array_elements(l.parcelas) as x;
    select coalesce(sum(d.valor), 0) into devolvido from public.devolucoes_de_caucao d
    where d.contrato_id = k.id and d.desfeita_em is null;
    if devolvido > greatest(0, k.caucao - pedido) - least(l.congelado, greatest(0, k.caucao - pedido)) then
      raise exception 'Já se devolveu parte do que o acerto libertou: desfaça primeiro essa devolução.' using errcode = 'P0001';
    end if;
    update public.liquidacoes set acerto_em = null, acerto_excedente = null, acerto_nota = null where id = l.id;
    return;
  end if;
  if mudanca ? 'acerto_em' then
    if em is null then
      raise exception 'Escreva o dia do acerto.' using errcode = 'P0001';
    end if;
    if em > hoje then
      raise exception 'O acerto não pode ser depois de hoje.' using errcode = 'P0001';
    end if;
    if em < l.liquidada_em then
      raise exception 'O acerto não pode ser antes da liquidação, a %.', to_char(l.liquidada_em, 'DD/MM/YYYY')
        using errcode = 'P0001';
    end if;
    if jsonb_typeof(mudanca -> 'acerto_excedente') <> 'number' or (mudanca ->> 'acerto_excedente')::numeric < 0
      or (mudanca ->> 'acerto_excedente')::numeric > 99999.99
      or round((mudanca ->> 'acerto_excedente')::numeric, 2) <> (mudanca ->> 'acerto_excedente')::numeric then
      raise exception 'O excedente vai de 0 a 99 999,99 €, com cêntimos no máximo.' using errcode = 'P0001';
    end if;
    update public.liquidacoes set acerto_em = em, acerto_excedente = (mudanca ->> 'acerto_excedente')::numeric,
      acerto_nota = escrita
    where id = l.id;
    return;
  end if;
  if ate is null then
    raise exception 'Escreva até quando fica o valor congelado.' using errcode = 'P0001';
  end if;
  if ate < hoje then
    raise exception 'O valor congelado não pode ficar até um dia que já passou.' using errcode = 'P0001';
  end if;
  if escrita is null then
    raise exception 'Para manter o valor congelado, escreva o motivo.' using errcode = 'P0001';
  end if;
  update public.liquidacoes set congelado_ate = ate, congelado_motivo = escrita where id = l.id;
end;
$$;

-- --- Assinar uma renovação ----------------------------------------------------------------------------------------

create or replace function public.assinar_rascunho(
  organizacao text, rascunho_id text, assinado_em text, ficheiro jsonb, renova_de text, convites jsonb, pessoas jsonb,
  contrato jsonb, titulares jsonb, documento jsonb
)
returns void
language plpgsql
set search_path = ''
as $function$
begin
  perform 1 from public.rascunhos r
  where r.id = assinar_rascunho.rascunho_id and r.organizacao_id = organizacao and r.assinado_em is null
    and r.enviado_para_assinatura_em is not null
  for update;
  if not found then
    raise exception 'Este contrato já foi assinado, ou ainda não foi enviado para assinatura.' using errcode = 'P0001';
  end if;

  -- O contrato que se renova, trancado e sem cessação registada.
  if assinar_rascunho.renova_de is not null then
    perform privado.conferir_o_renovado(organizacao, assinar_rascunho.renova_de);
  end if;

  perform privado.gravar_pessoas(organizacao, pessoas);
  perform privado.gravar_contrato(organizacao, contrato, titulares, documento);

  update public.rascunhos r set
    assinado_em = assinar_rascunho.assinado_em, ficheiro_assinado = assinar_rascunho.ficheiro,
    renova_de = assinar_rascunho.renova_de, contrato_id = contrato ->> 'id'
  where r.id = assinar_rascunho.rascunho_id and r.organizacao_id = organizacao;

  update public.convites c set inquilino_id = x.inquilino_id
  from jsonb_to_recordset(convites) as x(token text, inquilino_id text)
  where c.token = x.token and c.rascunho_id = assinar_rascunho.rascunho_id and c.organizacao_id = organizacao;

  -- A caução do contrato renovado passa para a renovação, quando deve; a base decide, e não o que a app mandou.
  if assinar_rascunho.renova_de is not null then
    perform privado.passar_caucao_na_renovacao(organizacao, assinar_rascunho.renova_de, contrato ->> 'id', true);
  end if;

  -- Quem criou conta no fim do formulário fica ligado à pessoa que passou a ser.
  perform privado.ligar_contas_do_rascunho(organizacao, assinar_rascunho.rascunho_id);
end;
$function$;

-- --- A API não muda contratos -------------------------------------------------------------------------------------

-- Os contratos nascem pela contratação (o insert de privado.gravar_contrato, que corre como quem chama) e
-- apagam-se ao desfazer uma importação; o resto muda só pelas funções. Retirar o privilégio da tabela retira também
-- os das colunas.
revoke update on public.contratos from anon, authenticated;

-- --- Quem mora na casa --------------------------------------------------------------------------------------------

-- As casas de que a pessoa lê os dados: as de qualquer contrato seu, passado, por vir, ou revogado antes de começar
-- (a caução que pagou na assinatura devolve-se, e lê-se do lado dela).
create or replace function privado.casas_onde_moro()
returns setof text
language sql
stable security definer
set search_path = ''
as $$
  select distinct u.casa_id from public.contratos c
  join public.unidades u on u.id = c.unidade_id and u.organizacao_id = c.organizacao_id
  where c.id in (select privado.contratos_que_tenho());
$$;

-- Os vizinhos: os contratos da casa que chegaram a começar, e o fim efectivo de cada um só depois de ter passado.
-- Antes disso, a cessação de um vizinho é da gestão e de quem a assina: um colega de casa não lê pela API que ele
-- vai sair, nem que o põem fora.
create or replace function privado.vizinhos()
returns jsonb
language sql
stable security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'contrato_id', k.id, 'unidade_id', k.unidade_id, 'inicio', k.inicio, 'fim', k.fim,
    'termina_em', case when k.termina_em < (now() at time zone 'Europe/Lisbon')::date then k.termina_em end,
    'titulares', (
      select jsonb_agg(jsonb_build_object(
        'id', i.id, 'nome', split_part(btrim(i.nome), ' ', 1), 'fotografia', i.fotografia
      ) order by t.ordem)
      from public.contrato_titulares t join public.inquilinos i on i.id = t.inquilino_id
      where t.contrato_id = k.id
    )
  )), '[]'::jsonb)
  from public.contratos k
  join public.unidades u on u.id = k.unidade_id and u.organizacao_id = k.organizacao_id
  where u.casa_id in (select privado.casas_onde_moro())
    and coalesce(k.termina_em, k.fim) >= k.inicio;
$$;
