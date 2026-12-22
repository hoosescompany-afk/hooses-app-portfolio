-- As contas do excedente, parte 4: a caução e a dívida de consumos (caderno
-- `docs/cadernos/2026-10-22-contas-do-excedente.md`, decisões 13 e 14, e anexo A e B).
--
-- O que passa do limite e vai para a caução entra nela de duas maneiras: um mês fechado antes da liquidação entra como
-- parcela "Consumos", ligada aos lançamentos (a base escreve-a ao liquidar); um mês fechado depois entra num acerto do
-- valor congelado, e há tantos acertos quantos for preciso. O que passa do congelado fica em dívida de consumos, que é do
-- contrato, e paga-se por registos, como a dívida da saída. Nada se apaga: desfazer marca.
--
-- Sem instruções que apaguem (o conector do Supabase pede confirmação a qualquer uma, e a pergunta não chega ao Bruno).

-- 1. Os acertos do valor congelado: um por "Fazer o acerto", com o excedente líquido dos lançamentos que levou (a mais ou
--    a menos) e se devolveu o que sobrava do congelado (`liberta`), que é quando a caução deixa de receber excedentes.
create table public.acertos_do_congelado (
  id bigint generated always as identity primary key,
  organizacao_id text not null references public.organizacoes (id),
  contrato_id text not null,
  liquidacao_id text not null references public.liquidacoes (id),
  feito_em date not null,
  excedente numeric(10, 2) not null check (excedente between -99999.99 and 99999.99),
  liberta boolean not null default false,
  nota text check (char_length(nota) <= 1000),
  registado_por uuid default auth.uid(),
  registado_em timestamptz not null default now(),
  desfeito_em timestamptz,
  desfeito_por uuid,
  foreign key (contrato_id, organizacao_id) references public.contratos (id, organizacao_id)
);
create index acertos_do_congelado_organizacao on public.acertos_do_congelado (organizacao_id);
create index acertos_do_congelado_contrato on public.acertos_do_congelado (contrato_id);
create unique index acertos_do_congelado_um_que_liberta on public.acertos_do_congelado (liquidacao_id)
  where liberta and desfeito_em is null;

-- 2. Os pagamentos de uma dívida do contrato: a da saída (o que a liquidação deixou para lá da caução, fora das rendas)
--    e a de consumos (o excedente sem renda nem caução, e o que passou do congelado). Um valor negativo é dinheiro que
--    voltou a quem pagou (uma diferença a menos de quem já não tem renda nem caução, decisão 14).
create table public.pagamentos_de_dividas (
  id text primary key default privado.novo_id('pd-'),
  organizacao_id text not null references public.organizacoes (id),
  contrato_id text not null,
  origem text not null check (origem in ('saida', 'consumos')),
  data date not null,
  valor numeric(10, 2) not null check (valor <> 0 and valor between -99999.99 and 99999.99),
  nota text check (char_length(nota) <= 1000),
  registado_por uuid default auth.uid(),
  registado_em timestamptz not null default now(),
  desfeito_em timestamptz,
  desfeito_por uuid,
  foreign key (contrato_id, organizacao_id) references public.contratos (id, organizacao_id)
);
create index pagamentos_de_dividas_organizacao on public.pagamentos_de_dividas (organizacao_id);
create index pagamentos_de_dividas_contrato on public.pagamentos_de_dividas (contrato_id);

-- Os lançamentos apontam para a liquidação ou para o acerto onde entraram.
alter table public.lancamentos_de_consumos
  add foreign key (na_liquidacao) references public.liquidacoes (id),
  add foreign key (no_acerto) references public.acertos_do_congelado (id);

-- Lê a gestão da organização, o super admin e quem assina o contrato; ninguém escreve pela API.
alter table public.acertos_do_congelado enable row level security;
alter table public.pagamentos_de_dividas enable row level security;
revoke all on table public.acertos_do_congelado from public, anon, authenticated;
revoke all on table public.pagamentos_de_dividas from public, anon, authenticated;
-- Coluna a coluna, sem quem registou nem quem desfez: o inquilino lê estas linhas, e o identificador da conta de um
-- membro da gestão não é dele (como na autoria das mensagens).
grant select (id, organizacao_id, contrato_id, liquidacao_id, feito_em, excedente, liberta, nota, registado_em,
  desfeito_em) on table public.acertos_do_congelado to authenticated;
grant select (id, organizacao_id, contrato_id, origem, data, valor, nota, registado_em, desfeito_em)
  on table public.pagamentos_de_dividas to authenticated;
create policy "A gestão e o inquilino leem acertos_do_congelado" on public.acertos_do_congelado for select to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin())
    or contrato_id in (select privado.contratos_que_tenho()));
create policy "A gestão e o inquilino leem pagamentos_de_dividas" on public.pagamentos_de_dividas for select
  to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin())
    or contrato_id in (select privado.contratos_que_tenho()));
alter publication supabase_realtime add table public.acertos_do_congelado, public.pagamentos_de_dividas;

-- 3. O que já estava nas colunas da liquidação passa às tabelas novas (as colunas saem numa migração a seguir, depois
--    da app nova): o acerto de antes, que devolveu o resto do congelado, e a dívida dada por paga, pelo que era nesse dia.
insert into public.acertos_do_congelado (organizacao_id, contrato_id, liquidacao_id, feito_em, excedente, liberta, nota)
select l.organizacao_id, l.contrato_id, l.id, l.acerto_em, coalesce(l.acerto_excedente, 0), true, l.acerto_nota
from public.liquidacoes l
where l.desfeita_em is null and l.acerto_em is not null;

insert into public.pagamentos_de_dividas (organizacao_id, contrato_id, origem, data, valor, nota)
select l.organizacao_id, l.contrato_id, 'saida', l.divida_paga_em, x.valor, 'A dívida dada por paga antes dos registos.'
from public.liquidacoes l
join public.contratos k on k.id = l.contrato_id
cross join lateral (
  select greatest(0, coalesce(sum((p ->> 'valor')::numeric), 0) - k.caucao)
    + greatest(0, coalesce(l.acerto_excedente, 0) - least(l.congelado, greatest(0, k.caucao
      - coalesce(sum((p ->> 'valor')::numeric), 0)))) as valor
  from jsonb_array_elements(l.parcelas) as p
) x
where l.desfeita_em is null and l.divida_paga_em is not null and x.valor > 0;

-- 4. As contas de uma liquidação, como a app as faz (`contasDaCaucao`): o que as parcelas pedem, o que sobra da caução,
--    o congelado, o excedente dos acertos e se o resto do congelado já se devolveu; o que se pode devolver; a dívida da
--    saída (o que as parcelas pedem para lá da caução, sem as rendas de um mês, que se acertam nos pagamentos); e a
--    dívida de consumos que os acertos deixaram (o excedente para lá do congelado).
create or replace function privado.contas_da_liquidacao(l public.liquidacoes, caucao numeric)
 returns table (pedido numeric, resta numeric, congelado numeric, excedente numeric, liberta boolean,
   a_devolver numeric, divida_da_saida numeric, divida_de_consumos numeric)
 language sql
 stable
 security definer
 set search_path to ''
as $function$
  with parcelas as (
    select (e.p ->> 'valor')::numeric as valor, e.p ->> 'tipo' = 'renda' and e.p ? 'mes' as de_um_mes,
      coalesce(sum((e.p ->> 'valor')::numeric) over (order by e.ord rows between unbounded preceding and 1 preceding), 0)
        as antes
    from jsonb_array_elements(l.parcelas) with ordinality as e(p, ord)
  ), p as (
    select coalesce(sum(x.valor), 0) as pedido,
      coalesce(sum(x.valor - greatest(0, least(x.valor, caucao - x.antes))) filter (where x.de_um_mes), 0) as das_rendas
    from parcelas x
  ), a as (
    select coalesce(sum(x.excedente), 0) as excedente, coalesce(bool_or(x.liberta), false) as liberta
    from public.acertos_do_congelado x where x.liquidacao_id = l.id and x.desfeito_em is null
  ), b as (
    select p.pedido, p.das_rendas, greatest(0, caucao - p.pedido) as resta,
      least(l.congelado, greatest(0, caucao - p.pedido)) as g, a.excedente, a.liberta
    from p, a
  )
  select b.pedido, b.resta, b.g, b.excedente, b.liberta,
    b.resta - b.g + case when b.liberta then b.g - least(greatest(b.excedente, 0), b.g) else 0 end
      + greatest(-b.excedente, 0),
    greatest(0, greatest(0, b.pedido - caucao) - b.das_rendas),
    greatest(0, b.excedente - b.g)
  from b;
$function$;

-- O que se pode devolver, e a dívida fora das rendas, pelas contas novas (a mesma assinatura de antes).
create or replace function privado.a_devolver_da_liquidacao(l public.liquidacoes, caucao numeric)
 returns numeric
 language sql
 stable
 security definer
 set search_path to ''
as $function$
  select c.a_devolver from privado.contas_da_liquidacao(l, caucao) c;
$function$;

create or replace function privado.divida_da_liquidacao(l public.liquidacoes, caucao numeric)
 returns numeric
 language sql
 stable
 security definer
 set search_path to ''
as $function$
  select c.divida_da_saida + c.divida_de_consumos from privado.contas_da_liquidacao(l, caucao) c;
$function$;

-- A dívida da saída que falta pagar.
create or replace function privado.divida_da_saida_por_pagar(contrato text)
 returns numeric
 language sql
 stable
 security definer
 set search_path to ''
as $function$
  select coalesce((
    select c.divida_da_saida from public.liquidacoes l join public.contratos k on k.id = l.contrato_id
    cross join lateral privado.contas_da_liquidacao(l, k.caucao) c
    where l.contrato_id = contrato and l.desfeita_em is null), 0)
  - coalesce((select sum(d.valor) from public.pagamentos_de_dividas d
    where d.contrato_id = contrato and d.origem = 'saida' and d.desfeito_em is null), 0);
$function$;

-- A dívida de consumos de um contrato que falta pagar (negativa: a devolver): os lançamentos sem renda nem caução, o
-- que os acertos deixaram para lá do congelado, menos o que se pagou (ou devolveu).
create or replace function privado.divida_de_consumos(contrato text)
 returns numeric
 language sql
 stable
 security definer
 set search_path to ''
as $function$
  select coalesce((
    select sum(x.lancado) from public.lancamentos_de_consumos x
    join public.meses_de_consumos v on v.id = x.mes_id
    where v.desfeito_em is null and x.contrato_id = contrato and x.destino in ('divida', 'devolver')), 0)
  + coalesce((
    select c.divida_de_consumos
      -- O que se devolveu para lá do que, com os acertos de agora, havia a devolver: um acerto a menos devolvido, e
      -- depois um a mais, deixam a pessoa com dinheiro que já não é dela.
      + greatest(0, coalesce((select sum(d.valor) from public.devolucoes_de_caucao d
          where d.contrato_id = contrato and d.desfeita_em is null), 0)
        - (c.resta - least(greatest(c.excedente, 0), c.congelado) + greatest(-c.excedente, 0)))
    from public.liquidacoes l join public.contratos k on k.id = l.contrato_id
    cross join lateral privado.contas_da_liquidacao(l, k.caucao) c
    where l.contrato_id = contrato and l.desfeita_em is null), 0)
  - coalesce((select sum(d.valor) from public.pagamentos_de_dividas d
    where d.contrato_id = contrato and d.origem = 'consumos' and d.desfeito_em is null), 0);
$function$;

-- 5. A caução que ainda recebe excedentes: a do próprio contrato, ou a da renovação para onde passou (decisão 13),
--    recebida e não arrumada; liquidada, só enquanto o valor congelado ainda não se devolveu (um congelado de zero não
--    recebe nada: o que vier vai para a dívida de consumos).
create or replace function privado.caucao_aberta(contrato text)
 returns text
 language sql
 stable
 security definer
 set search_path to ''
as $function$
  with recursive cadeia as (
    select c.id, c.inicio from public.contratos c where c.id = contrato
    union all
    select n.id, n.inicio from public.contratos n join cadeia on n.renova_de = cadeia.id
    where coalesce(n.termina_em, n.fim) >= n.inicio
  )
  select c.id from cadeia k join public.contratos c on c.id = k.id
  where c.caucao > 0 and c.caucao_recebida_em is not null
    -- Arrumada, a não ser que tenha passado para uma renovação que se revogou antes de começar: essa volta a este
    -- contrato no mesmo gesto, e o excedente que a revogação reencaminha é dela.
    and (c.caucao_devolvida is null or exists (
      select 1 from public.contratos n where n.renova_de = c.id and coalesce(n.termina_em, n.fim) < n.inicio
        and n.caucao_recebida_em = n.inicio and not exists (
          select 1 from public.contratos o where o.renova_de = c.id and coalesce(o.termina_em, o.fim) >= o.inicio)))
    and not exists (
      select 1 from public.liquidacoes l where l.contrato_id = c.id and l.desfeita_em is null
        and (l.congelado <= 0 or l.acerto_em is not null or exists (
          select 1 from public.acertos_do_congelado a where a.liquidacao_id = l.id and a.desfeito_em is null and a.liberta)))
  order by c.inicio desc
  limit 1
$function$;

-- Os lançamentos que esperam pela caução de um contrato: com destino caução nela, de uma vez em vigor, e ainda fora da
-- liquidação e dos acertos.
create or replace function privado.consumos_por_acertar(contrato text)
 returns table (id bigint, lancado numeric, mes date)
 language sql
 stable
 security definer
 set search_path to ''
as $function$
  select x.id, x.lancado, v.mes from public.lancamentos_de_consumos x
  join public.meses_de_consumos v on v.id = x.mes_id
  where v.desfeito_em is null and x.destino = 'caucao' and x.caucao_contrato_id = contrato
    and x.na_liquidacao is null and x.no_acerto is null
$function$;

-- 6. Liquidar a caução: como antes, e, no fim, os consumos que esperam pela caução entram nela. A mais, numa parcela
--    "Consumos" ligada aos lançamentos, no sítio que a app lhe guardou (a parcela `automatica`), ou no fim; a menos, num
--    acerto que o devolve. A app nunca escreve os lançamentos de uma parcela: a base escolhe-os.
create or replace function privado.liquidar_caucao(liquidacao jsonb)
 returns text
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  k public.contratos := privado.contrato_da_gestao(liquidacao ->> 'contrato_id', 'Só a gestão do contrato liquida a caução.');
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  em date := nullif(liquidacao ->> 'liquidada_em', '')::date;
  as_parcelas jsonb := coalesce(liquidacao -> 'parcelas', '[]'::jsonb);
  escritas jsonb := '[]'::jsonb;
  o_lugar integer;
  o_congelado numeric := coalesce(nullif(liquidacao ->> 'congelado', '')::numeric, 0);
  ate date := nullif(liquidacao ->> 'congelado_ate', '')::date;
  motivo text := nullif(btrim(coalesce(liquidacao ->> 'congelado_motivo', '')), '');
  prazo date := nullif(liquidacao ->> 'devolver_ate', '')::date;
  escrita text := nullif(btrim(coalesce(liquidacao ->> 'nota', '')), '');
  p jsonb;
  novo text;
  soma numeric;
  ids jsonb;
  meses text;
  consumos jsonb;
  acerto bigint;
  -- A cláusula e o motivo da parcela de consumos, como a app os escreveu no lugar dela (um modelo próprio não cita
  -- cláusulas); sem o lugar, só o motivo.
  a_clausula text;
  o_porque text := 'O excedente dos consumos acima do limite, que a conta de cada mês apurou.';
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
      privado.dia(k.caucao_recebida_em) using errcode = 'P0001';
  end if;
  if jsonb_typeof(as_parcelas) <> 'array' then
    raise exception 'As parcelas não se deixam ler.' using errcode = 'P0001';
  end if;
  if jsonb_array_length(as_parcelas) > 100 then
    raise exception 'Uma liquidação leva até 100 parcelas.' using errcode = 'P0001';
  end if;
  for p in select x from jsonb_array_elements(as_parcelas) as x loop
    -- O lugar dos consumos, que a base preenche: guarda-se a posição, e não o que a app escreveu nele.
    if jsonb_typeof(p) = 'object' and coalesce((p ->> 'automatica')::boolean, false) then
      if o_lugar is null then
        o_lugar := jsonb_array_length(escritas);
        a_clausula := left(nullif(btrim(coalesce(p ->> 'base', '')), ''), 120);
        o_porque := coalesce(left(nullif(btrim(coalesce(p ->> 'motivo', '')), ''), 500), o_porque);
      end if;
      continue;
    end if;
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
    -- Os lançamentos de uma parcela, só a base os escreve.
    escritas := escritas || jsonb_build_array(p - 'lancamentos' - 'automatica');
  end loop;
  if o_congelado < 0 or o_congelado > k.caucao or round(o_congelado, 2) <> o_congelado then
    raise exception 'O valor congelado vai de 0 até à caução, %.', privado.euros(k.caucao)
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
  values (k.organizacao_id, k.id, em, escritas, o_congelado, case when o_congelado > 0 then ate end,
    case when o_congelado > 0 then motivo end, prazo, escrita)
  returning id into novo;

  -- Os consumos que esperam pela caução, depois de a liquidação existir (uma renda que ela paga por inteiro pode ter
  -- mandado o excedente dessa renda para a caução, no mesmo gesto).
  select coalesce(sum(c.lancado), 0), coalesce(jsonb_agg(c.id order by c.id), '[]'::jsonb) into soma, ids
  from privado.consumos_por_acertar(k.id) c;
  -- "agosto de 2026", ou "7 meses, de janeiro a agosto de 2026".
  select case when count(*) = 1 then lower(privado.mes_por_extenso(to_char(min(d.mes), 'YYYY-MM')))
    else count(*) || ' meses, de ' || lower(privado.mes_por_extenso(to_char(min(d.mes), 'YYYY-MM'))) || ' a '
      || lower(privado.mes_por_extenso(to_char(max(d.mes), 'YYYY-MM'))) end
  into meses
  from (select distinct c.mes from privado.consumos_por_acertar(k.id) c) d;
  if soma > 0 then
    consumos := jsonb_strip_nulls(jsonb_build_object('id', 'consumos', 'tipo', 'consumos',
      'descricao', left('Consumos acima do limite (' || meses || ')', 200), 'valor', soma,
      'base', a_clausula, 'motivo', case when a_clausula is null then o_porque end, 'lancamentos', ids));
    if o_lugar is null or o_lugar >= jsonb_array_length(escritas) then
      escritas := escritas || jsonb_build_array(consumos);
    else
      escritas := (select jsonb_agg(x order by o) from (
        select e.x, e.o::numeric as o from jsonb_array_elements(escritas) with ordinality as e(x, o)
        union all select consumos, o_lugar + 0.5) s);
    end if;
    if jsonb_array_length(escritas) > 100 then
      raise exception 'Uma liquidação leva até 100 parcelas.' using errcode = 'P0001';
    end if;
    update public.liquidacoes set parcelas = escritas where id = novo;
    update public.lancamentos_de_consumos x set na_liquidacao = novo where x.id in (select (j #>> '{}')::bigint from jsonb_array_elements(ids) j);
  elsif soma < 0 then
    -- Uma diferença a menos (pagou a mais numa renda, e já não tem renda onde a receber): devolve-se com a caução.
    insert into public.acertos_do_congelado (organizacao_id, contrato_id, liquidacao_id, feito_em, excedente, nota)
    values (k.organizacao_id, k.id, novo, em, soma, 'Consumos pagos a mais (' || meses || '), devolvidos com a caução.')
    returning id into acerto;
    update public.lancamentos_de_consumos x set no_acerto = acerto
    where x.id in (select (j #>> '{}')::bigint from jsonb_array_elements(ids) j);
  elsif jsonb_array_length(ids) > 0 then
    -- A mais e a menos que se anulam: entram na liquidação sem parcela, para não ficarem à espera de uma caução que já
    -- se acertou (um deles podia refazer-se depois, e ir para a dívida, com o outro preso aqui).
    update public.lancamentos_de_consumos x set na_liquidacao = novo
    where x.id in (select (j #>> '{}')::bigint from jsonb_array_elements(ids) j);
  end if;
  return novo;
end;
$function$;

-- 7. Desfazer a liquidação: como antes, e os consumos que ela levou (na parcela e nos acertos) voltam a esperar pela
--    caução. Recusa-se enquanto houver devoluções ou pagamentos da dívida que dependam dela.
create or replace function privado.desfazer_liquidacao(qual text)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  k public.contratos := privado.contrato_da_gestao(qual, 'Só a gestão do contrato desfaz a liquidação.');
  l public.liquidacoes;
  mes_marcado text;
begin
  select * into l from public.liquidacoes x where x.contrato_id = k.id and x.desfeita_em is null for update;
  if not found then
    raise exception 'A caução deste contrato não está liquidada.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.devolucoes_de_caucao d where d.contrato_id = k.id and d.desfeita_em is null) then
    raise exception 'Há devoluções registadas desta caução: desfaça-as primeiro.' using errcode = 'P0001';
  end if;
  if l.divida_paga_em is not null
    or exists (select 1 from public.pagamentos_de_dividas d where d.contrato_id = k.id and d.origem = 'saida'
      and d.desfeito_em is null) then
    raise exception 'Há pagamentos da dívida desta liquidação: desfaça-os primeiro.' using errcode = 'P0001';
  end if;
  -- Uma renda que a caução cobriu em parte, e cujo resto se marcou recebido, passava a contar inteira sem a
  -- liquidação: a marca diz que o resto entrou, e não o mês todo.
  select m.mes into mes_marcado
  from privado.rendas_cobertas_em_parte(l, k.caucao) as r(mes)
  join public.marcas_de_pagamento m
    on m.contrato_id = k.id and m.organizacao_id = k.organizacao_id and m.mes = r.mes and m.tipo = 'recebida'
  limit 1;
  if mes_marcado is not null then
    raise exception 'O resto da renda de % foi marcado como recebido, depois de a caução cobrir parte dela: desfaça primeiro a marca, nas Receitas.',
      privado.mes_por_extenso(mes_marcado) using errcode = 'P0001';
  end if;
  update public.acertos_do_congelado set desfeito_em = now(), desfeito_por = auth.uid()
  where liquidacao_id = l.id and desfeito_em is null;
  update public.lancamentos_de_consumos x set na_liquidacao = null
  where x.na_liquidacao = l.id;
  update public.lancamentos_de_consumos x set no_acerto = null
  where x.no_acerto in (select a.id from public.acertos_do_congelado a where a.liquidacao_id = l.id);
  -- Sem os acertos, o que passava do congelado deixa de ser dívida: se já se pagou, desfaz-se primeiro esse pagamento.
  if privado.divida_de_consumos(k.id) < 0 and exists (select 1 from public.pagamentos_de_dividas d
    where d.contrato_id = k.id and d.origem = 'consumos' and d.desfeito_em is null and d.valor > 0) then
    raise exception 'Já se pagou parte da dívida de consumos que os acertos deixaram: desfaça primeiro esse pagamento.'
      using errcode = 'P0001';
  end if;
  update public.liquidacoes set desfeita_em = now(), desfeita_por = auth.uid() where id = l.id;
end;
$function$;

-- 8. Fazer o acerto do valor congelado: soma os consumos que esperam pela caução (os meses fechados depois da
--    liquidação), e, se se pedir, devolve o que sobra do congelado. O que passa do congelado fica em dívida de
--    consumos; uma diferença a menos devolve-se.
create or replace function privado.fazer_acerto_do_congelado(contrato text, acerto jsonb)
 returns bigint
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  k public.contratos := privado.contrato_da_gestao(contrato, 'Só a gestão do contrato acerta a caução.');
  l public.liquidacoes;
  c record;
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  em date := nullif(acerto ->> 'feito_em', '')::date;
  liberta boolean := coalesce((acerto ->> 'liberta')::boolean, false);
  escrita text := nullif(btrim(coalesce(acerto ->> 'nota', '')), '');
  soma numeric;
  ids bigint[];
  novo bigint;
begin
  select * into l from public.liquidacoes x where x.contrato_id = k.id and x.desfeita_em is null for update;
  if not found then
    raise exception 'A caução deste contrato não está liquidada.' using errcode = 'P0001';
  end if;
  select * into c from privado.contas_da_liquidacao(l, k.caucao);
  if c.liberta or l.acerto_em is not null then
    raise exception 'O resto do valor congelado já se devolveu: os consumos que chegarem a seguir ficam em dívida de consumos.'
      using errcode = 'P0001';
  end if;
  if em is null then
    raise exception 'Escreva o dia do acerto.' using errcode = 'P0001';
  end if;
  if em > hoje then
    raise exception 'O acerto não pode ser depois de hoje.' using errcode = 'P0001';
  end if;
  if em < l.liquidada_em then
    raise exception 'O acerto não pode ser antes da liquidação, a %.', privado.dia(l.liquidada_em) using errcode = 'P0001';
  end if;
  if char_length(escrita) > 1000 then
    raise exception 'A nota vai até 1000 caracteres.' using errcode = 'P0001';
  end if;
  perform 1 from public.lancamentos_de_consumos x where x.caucao_contrato_id = k.id for update;
  select coalesce(sum(p.lancado), 0), coalesce(array_agg(p.id), '{}') into soma, ids from privado.consumos_por_acertar(k.id) p;
  if cardinality(ids) = 0 and not liberta then
    raise exception 'Não há consumos por acertar. Para devolver o que sobra do valor congelado, escolha devolvê-lo.'
      using errcode = 'P0001';
  end if;
  if cardinality(ids) = 0 and c.congelado <= 0 then
    raise exception 'Não há consumos por acertar nem valor congelado a devolver.' using errcode = 'P0001';
  end if;
  insert into public.acertos_do_congelado (organizacao_id, contrato_id, liquidacao_id, feito_em, excedente, liberta, nota)
  values (k.organizacao_id, k.id, l.id, em, soma, liberta, escrita)
  returning id into novo;
  update public.lancamentos_de_consumos x set no_acerto = novo where x.id = any (ids);
  return novo;
end;
$function$;

-- Desfazer o último acerto: os consumos dele voltam a esperar. Pela ordem inversa: não se desfaz enquanto uma devolução
-- ou um pagamento dependerem dele.
create or replace function privado.desfazer_acerto_do_congelado(contrato text)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  k public.contratos := privado.contrato_da_gestao(contrato, 'Só a gestão do contrato acerta a caução.');
  l public.liquidacoes;
  a public.acertos_do_congelado;
  antes numeric;
  devolvido numeric;
begin
  select * into l from public.liquidacoes x where x.contrato_id = k.id and x.desfeita_em is null for update;
  if not found then
    raise exception 'A caução deste contrato não está liquidada.' using errcode = 'P0001';
  end if;
  select * into a from public.acertos_do_congelado x where x.liquidacao_id = l.id and x.desfeito_em is null
  order by x.registado_em desc, x.id desc limit 1 for update;
  if not found then
    raise exception 'Esta liquidação não tem acertos do valor congelado.' using errcode = 'P0001';
  end if;
  antes := privado.divida_de_consumos(k.id);
  update public.acertos_do_congelado set desfeito_em = now(), desfeito_por = auth.uid() where id = a.id;
  update public.lancamentos_de_consumos x set no_acerto = null where x.no_acerto = a.id;
  select coalesce(sum(d.valor), 0) into devolvido from public.devolucoes_de_caucao d
  where d.contrato_id = k.id and d.desfeita_em is null;
  if devolvido > privado.a_devolver_da_liquidacao(l, k.caucao) then
    raise exception 'Já se devolveu parte do que este acerto libertou: desfaça primeiro essa devolução.' using errcode = 'P0001';
  end if;
  if antes >= 0 and privado.divida_de_consumos(k.id) < 0 then
    raise exception 'Já se pagou a dívida de consumos que este acerto deixou: desfaça primeiro esse pagamento.'
      using errcode = 'P0001';
  end if;
end;
$function$;

-- 9. mudar_congelado fica só para manter o valor congelado (dia 45 sem factura): o acerto faz-se pelas funções novas.
create or replace function privado.mudar_congelado(qual text, mudanca jsonb)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  k public.contratos := privado.contrato_da_gestao(qual, 'Só a gestão do contrato acerta a caução.');
  l public.liquidacoes;
  c record;
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  ate date := nullif(mudanca ->> 'congelado_ate', '')::date;
  escrita text := nullif(btrim(coalesce(mudanca ->> 'nota', '')), '');
begin
  if mudanca ? 'acerto_em' or coalesce((mudanca ->> 'desfazer_acerto')::boolean, false) then
    raise exception 'O acerto do valor congelado faz-se agora pelos meses de consumos: recarregue a página.'
      using errcode = 'P0001';
  end if;
  select * into l from public.liquidacoes x where x.contrato_id = k.id and x.desfeita_em is null for update;
  if not found then
    raise exception 'A caução deste contrato não está liquidada.' using errcode = 'P0001';
  end if;
  select * into c from privado.contas_da_liquidacao(l, k.caucao);
  if c.congelado <= 0 then
    raise exception 'Esta liquidação não congelou nenhum valor.' using errcode = 'P0001';
  end if;
  if c.liberta or l.acerto_em is not null then
    raise exception 'O resto do valor congelado já se devolveu.' using errcode = 'P0001';
  end if;
  if char_length(escrita) > 1000 then
    raise exception 'A nota vai até 1000 caracteres.' using errcode = 'P0001';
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
$function$;

-- 10. Registar o pagamento de uma dívida do contrato: a da saída ou a de consumos, em parte ou por inteiro. Numa dívida
--     de consumos negativa (a devolver), o registo é a devolução, e guarda-se a menos.
create or replace function privado.registar_pagamento_de_divida(pagamento jsonb)
 returns text
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  k public.contratos := privado.contrato_da_gestao(pagamento ->> 'contrato_id', 'Só a gestão do contrato regista o pagamento.');
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  a_origem text := pagamento ->> 'origem';
  dia date := nullif(pagamento ->> 'data', '')::date;
  escrita text := nullif(btrim(coalesce(pagamento ->> 'nota', '')), '');
  o_valor numeric;
  falta numeric;
  l public.liquidacoes;
  novo text;
begin
  if coalesce(a_origem, '') not in ('saida', 'consumos') then
    raise exception 'O pagamento não diz de que dívida é.' using errcode = 'P0001';
  end if;
  if dia is null then
    raise exception 'Escreva o dia do pagamento.' using errcode = 'P0001';
  end if;
  if dia > hoje then
    raise exception 'O pagamento não pode ser depois de hoje.' using errcode = 'P0001';
  end if;
  if not privado.e_valor(pagamento -> 'valor') then
    raise exception 'O valor vai de 0,01 € a 99 999,99 €, com cêntimos no máximo.' using errcode = 'P0001';
  end if;
  if char_length(escrita) > 1000 then
    raise exception 'A nota vai até 1000 caracteres.' using errcode = 'P0001';
  end if;
  o_valor := (pagamento ->> 'valor')::numeric;
  -- Dois registos ao mesmo tempo da mesma dívida fazem fila.
  perform pg_advisory_xact_lock(hashtextextended('dividas:' || k.id, 0));
  if a_origem = 'saida' then
    select * into l from public.liquidacoes x where x.contrato_id = k.id and x.desfeita_em is null;
    if not found then
      raise exception 'A caução deste contrato não está liquidada.' using errcode = 'P0001';
    end if;
    if dia < l.liquidada_em then
      raise exception 'O pagamento não pode ser antes da liquidação, a %.', privado.dia(l.liquidada_em) using errcode = 'P0001';
    end if;
    falta := privado.divida_da_saida_por_pagar(k.id);
    if falta <= 0 then
      raise exception 'A liquidação não deixou nada por pagar fora das rendas.' using errcode = 'P0001';
    end if;
    if o_valor > falta then
      raise exception 'O pagamento não pode passar o que está por pagar, %.', privado.euros(falta) using errcode = 'P0001';
    end if;
  else
    if dia < k.inicio then
      raise exception 'O pagamento não pode ser antes de o contrato começar, a %.', privado.dia(k.inicio) using errcode = 'P0001';
    end if;
    falta := privado.divida_de_consumos(k.id);
    if falta = 0 then
      raise exception 'Este contrato não tem consumos por pagar nem por devolver.' using errcode = 'P0001';
    end if;
    if o_valor > abs(falta) then
      raise exception '% não pode passar %.', case when falta > 0 then 'O pagamento' else 'A devolução' end,
        privado.euros(abs(falta)) using errcode = 'P0001';
    end if;
    if falta < 0 then
      o_valor := -o_valor;
    end if;
  end if;
  insert into public.pagamentos_de_dividas (organizacao_id, contrato_id, origem, data, valor, nota)
  values (k.organizacao_id, k.id, a_origem, dia, o_valor, escrita)
  returning id into novo;
  return novo;
end;
$function$;

create or replace function privado.desfazer_pagamento_de_divida(qual text)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  d public.pagamentos_de_dividas;
begin
  select * into d from public.pagamentos_de_dividas x where x.id = qual and x.desfeito_em is null for update;
  if not found or not (d.organizacao_id in (select privado.minhas_organizacoes()) or privado.e_superadmin()) then
    raise exception 'Este pagamento não existe.' using errcode = 'P0001';
  end if;
  update public.pagamentos_de_dividas set desfeito_em = now(), desfeito_por = auth.uid() where id = d.id;
end;
$function$;

-- As de fora, como as outras: o que a app chama.
create or replace function public.fazer_acerto_do_congelado(contrato text, acerto jsonb)
 returns bigint language sql set search_path to ''
as $function$ select privado.fazer_acerto_do_congelado(contrato, acerto); $function$;
create or replace function public.desfazer_acerto_do_congelado(contrato text)
 returns void language sql set search_path to ''
as $function$ select privado.desfazer_acerto_do_congelado(contrato); $function$;
create or replace function public.registar_pagamento_de_divida(pagamento jsonb)
 returns text language sql set search_path to ''
as $function$ select privado.registar_pagamento_de_divida(pagamento); $function$;
create or replace function public.desfazer_pagamento_de_divida(qual text)
 returns void language sql set search_path to ''
as $function$ select privado.desfazer_pagamento_de_divida(qual); $function$;

revoke all on function privado.contas_da_liquidacao(public.liquidacoes, numeric) from public, anon, authenticated;
revoke all on function privado.divida_da_saida_por_pagar(text) from public, anon, authenticated;
revoke all on function privado.divida_de_consumos(text) from public, anon, authenticated;
revoke all on function privado.consumos_por_acertar(text) from public, anon, authenticated;
revoke all on function privado.fazer_acerto_do_congelado(text, jsonb) from public, anon;
revoke all on function privado.desfazer_acerto_do_congelado(text) from public, anon;
revoke all on function privado.registar_pagamento_de_divida(jsonb) from public, anon;
revoke all on function privado.desfazer_pagamento_de_divida(text) from public, anon;
grant execute on function privado.fazer_acerto_do_congelado(text, jsonb) to authenticated;
grant execute on function privado.desfazer_acerto_do_congelado(text) to authenticated;
grant execute on function privado.registar_pagamento_de_divida(jsonb) to authenticated;
grant execute on function privado.desfazer_pagamento_de_divida(text) to authenticated;
revoke all on function public.fazer_acerto_do_congelado(text, jsonb) from public, anon;
revoke all on function public.desfazer_acerto_do_congelado(text) from public, anon;
revoke all on function public.registar_pagamento_de_divida(jsonb) from public, anon;
revoke all on function public.desfazer_pagamento_de_divida(text) from public, anon;
grant execute on function public.fazer_acerto_do_congelado(text, jsonb) to authenticated;
grant execute on function public.desfazer_acerto_do_congelado(text) to authenticated;
grant execute on function public.registar_pagamento_de_divida(jsonb) to authenticated;
grant execute on function public.desfazer_pagamento_de_divida(text) to authenticated;
