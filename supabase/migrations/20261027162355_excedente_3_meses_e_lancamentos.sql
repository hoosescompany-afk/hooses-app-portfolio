-- As contas do excedente, parte 3 (caderno docs/cadernos/2026-10-22-contas-do-excedente.md, decisões 2, 4 a 7, 9 a 12,
-- 17 e 18, e o anexo técnico A): os meses fechados e o que cada contrato paga a mais. Sem instruções que apaguem
-- (o conector do Supabase pede confirmação para elas, e a pergunta não chega ao Bruno): as chaves estrangeiras ficam
-- com a acção de omissão, que recusa apagar o que tem lançamentos, como o caderno pede para um contrato.

-- 17. A base conhece o dia de vencimento. Só o 8, até as Definições o deixarem mudar.
alter table public.organizacoes add column dia_de_vencimento integer not null default 8
  check (dia_de_vencimento between 1 and 28);

-- Um mês de consumos fechado, numa casa: uma linha por vez (a primeira, e uma por cada diferença). Refazer marca a vez
-- de antes com desfeito_em e escreve outra; nada se apaga.
create table public.meses_de_consumos (
  id bigint generated always as identity primary key,
  organizacao_id text not null references public.organizacoes (id),
  casa_id text not null,
  mes date not null check (extract(day from mes) = 1),
  vez integer not null check (vez >= 1),
  -- Em euros, arredondados ao cêntimo pela regra do anexo B.
  total numeric(10, 2) not null,
  limite numeric(10, 2) not null,
  nao_atribuido numeric(10, 2) not null,
  -- Os consumos que a casa tinha quando o mês se fechou (decisão 3).
  consumos text[] not null,
  -- Num fecho com dias em falta (decisão 6): [{ consumo, inicio, fim }], e o motivo.
  dias_em_falta jsonb not null default '[]'::jsonb check (jsonb_typeof(dias_em_falta) = 'array'),
  motivo text check (char_length(motivo) <= 1000),
  -- O que entrou na conta: [{ id, versao, no_mes }] e [{ id, inicio, fim, provisao }], para saber se mudou.
  faturas jsonb not null check (jsonb_typeof(faturas) = 'array'),
  contratos jsonb not null check (jsonb_typeof(contratos) = 'array'),
  -- O que o fechou ou o mudou: 'fatura:<id>', 'contrato:<id>', 'liquidacao:<id>', 'dias_em_falta' ou 'tempo'.
  origem text not null,
  fechado_em timestamptz not null default now(),
  desfeito_em timestamptz,
  foreign key (casa_id, organizacao_id) references public.casas (id, organizacao_id),
  unique (id, organizacao_id),
  check (motivo is null or jsonb_array_length(dias_em_falta) > 0)
);
create unique index meses_de_consumos_uma_vez_em_vigor on public.meses_de_consumos (casa_id, mes, vez)
  where desfeito_em is null;
create index meses_de_consumos_organizacao on public.meses_de_consumos (organizacao_id);

-- O que cada contrato paga a mais num mês, numa vez: a parte, o limite, o excedente do mês até esta vez e o que esta vez
-- lança (o excedente menos o que as vezes anteriores lançaram, a mais ou a menos), e para onde vai.
create table public.lancamentos_de_consumos (
  id bigint generated always as identity primary key,
  organizacao_id text not null references public.organizacoes (id),
  mes_id bigint not null,
  contrato_id text not null,
  dias integer not null check (dias >= 0),
  parte numeric(10, 2) not null,
  limite numeric(10, 2) not null,
  excedente numeric(10, 2) not null check (excedente >= 0),
  lancado numeric(10, 2) not null,
  -- renda: na mensalidade de renda_mes do contrato renda_contrato_id; caucao: na caução de caucao_contrato_id;
  -- divida: em dívida de consumos do contrato; devolver: a devolver a quem o pagou.
  destino text check (destino in ('renda', 'caucao', 'divida', 'devolver')),
  renda_contrato_id text,
  renda_mes text check (renda_mes ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  caucao_contrato_id text,
  -- Uma renda que deixou de existir passa o lançamento para a caução ou para a dívida (decisão 11).
  reencaminhado_em timestamptz,
  -- Onde entrou na caução (a parte 4 da obra escreve-os).
  na_liquidacao text,
  no_acerto bigint,
  foreign key (mes_id, organizacao_id) references public.meses_de_consumos (id, organizacao_id),
  foreign key (contrato_id, organizacao_id) references public.contratos (id, organizacao_id),
  foreign key (renda_contrato_id, organizacao_id) references public.contratos (id, organizacao_id),
  foreign key (caucao_contrato_id, organizacao_id) references public.contratos (id, organizacao_id),
  check ((lancado = 0) = (destino is null)),
  check (destino is distinct from 'renda' or (renda_contrato_id is not null and renda_mes is not null)),
  check (destino is distinct from 'caucao' or caucao_contrato_id is not null),
  unique (mes_id, contrato_id)
);
create index lancamentos_de_consumos_organizacao on public.lancamentos_de_consumos (organizacao_id);
create index lancamentos_de_consumos_contrato on public.lancamentos_de_consumos (contrato_id);
create index lancamentos_de_consumos_renda on public.lancamentos_de_consumos (renda_contrato_id, renda_mes);
create index lancamentos_de_consumos_caucao on public.lancamentos_de_consumos (caucao_contrato_id);

-- Quem fez a gravação que fechou ou mudou cada vez, fora da API, como nos avisos.
create table privado.autoria_dos_meses (
  mes_id bigint primary key references public.meses_de_consumos (id),
  fechado_por uuid references auth.users (id),
  desfeito_por uuid references auth.users (id)
);
alter table privado.autoria_dos_meses enable row level security;
revoke all on table privado.autoria_dos_meses from public, anon, authenticated;

-- Lê a gestão da organização, e o super admin. Os lançamentos, também quem assina o contrato deles. Ninguém escreve
-- pela API: só as funções.
alter table public.meses_de_consumos enable row level security;
alter table public.lancamentos_de_consumos enable row level security;
revoke all on table public.meses_de_consumos from public, anon, authenticated;
revoke all on table public.lancamentos_de_consumos from public, anon, authenticated;
grant select on table public.meses_de_consumos to authenticated;
grant select on table public.lancamentos_de_consumos to authenticated;
create policy "A gestão lê os meses de consumos" on public.meses_de_consumos for select to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));
create policy "A gestão e quem assina lêem os lançamentos" on public.lancamentos_de_consumos for select to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin())
    or contrato_id in (select privado.contratos_que_tenho()));

alter publication supabase_realtime add table public.meses_de_consumos, public.lancamentos_de_consumos;

-- 18. A escrita directa de pagamentos fecha-se: a app só os lê, e o acerto de uma mensalidade vem dos lançamentos.
revoke all on table public.pagamentos from anon, authenticated;
grant select on table public.pagamentos to authenticated;
-- A conta de um mês (decisões 1 a 6 e anexo B). Em cêntimos e em frações exactas: cada factura conta, em cada dia do
-- seu período, o seu valor a dividir pelos dias dele; o custo de cada dia reparte-se por quem lá vive nesse dia; e só no
-- fim se arredonda, contrato a contrato, com o cêntimo que sobra pela ordem do resto maior e, em empate, do id. Tudo
-- anda em numeradores inteiros sobre um denominador comum (o mínimo múltiplo comum dos dias das facturas e de quantos
-- vivem na casa em cada dia), e divide-se com div(), que é exacto. A app conta da mesma maneira (src/dados/consumos.ts).

create or replace function privado.mmc(valores numeric[])
 returns numeric
 language plpgsql
 immutable
 set search_path to ''
as $function$
declare
  r numeric := 1;
  v numeric;
begin
  foreach v in array coalesce(valores, '{}'::numeric[]) loop
    if v > 0 then
      r := lcm(r, v);
    end if;
  end loop;
  return r;
end;
$function$;

-- num/den ao cêntimo, metade para cima (num >= 0, den > 0).
create or replace function privado.ao_centimo(num numeric, den numeric)
 returns numeric
 language sql
 immutable
 set search_path to ''
as $function$
  select div(2 * num + den, 2 * den)
$function$;

-- Reparte um total em cêntimos por partes exactas (numeradores sobre den): cada uma fica com a parte inteira, e os
-- cêntimos que sobram vão para as de resto maior e, em empate, de id menor.
create or replace function privado.repartir(ids text[], numeradores numeric[], den numeric, total numeric)
 returns numeric[]
 language plpgsql
 immutable
 set search_path to ''
as $function$
declare
  n integer := coalesce(array_length(ids, 1), 0);
  resultado numeric[] := '{}'::numeric[];
  sobra numeric;
  i integer;
  ordem integer;
begin
  for i in 1 .. n loop
    resultado := resultado || div(numeradores[i], den);
  end loop;
  sobra := total - coalesce((select sum(x) from unnest(resultado) as x), 0);
  for ordem in
    select t.o::integer from unnest(numeradores, ids) with ordinality as t(num, id, o)
    order by mod(t.num, den) desc, t.id
    limit greatest(sobra, 0)::integer
  loop
    resultado[ordem] := resultado[ordem] + 1;
  end loop;
  return resultado;
end;
$function$;

-- A conta de um mês de uma casa. Não escreve nada. Os valores em cêntimos.
create or replace function privado.acerto_do_mes(casa text, mes date)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to ''
as $function$
declare
  primeiro date := date_trunc('month', mes)::date;
  ultimo date := (date_trunc('month', mes) + interval '1 month - 1 day')::date;
  nd integer;
  f_id text[]; f_versao integer[]; f_ini date[]; f_fim date[]; f_v numeric[]; f_n numeric[];
  k_id text[]; k_ini date[]; k_fim date[]; k_prov numeric[];
  nf integer; nk integer;
  vivos integer[]; pagam integer[];
  den numeric;
  i integer; j integer; x date;
  custo numeric;
  t_num numeric := 0;
  p_num numeric := 0;
  parte_num numeric[]; dias integer[];
  limite numeric := 0;
  soma_dias numeric := 0;
  excesso_num numeric;
  pagantes_ids text[] := '{}'; pagantes_partes numeric[] := '{}'; pagantes_excessos numeric[] := '{}';
  partes numeric[]; excedentes numeric[];
  total numeric; pagantes numeric; excesso numeric;
  linhas jsonb := '[]'::jsonb;
  p integer;
begin
  nd := ultimo - primeiro + 1;
  select coalesce(array_agg(f.id order by f.inicio, f.id), '{}'), coalesce(array_agg(f.versao order by f.inicio, f.id), '{}'),
    coalesce(array_agg(f.inicio order by f.inicio, f.id), '{}'), coalesce(array_agg(f.fim order by f.inicio, f.id), '{}'),
    coalesce(array_agg(round(f.valor * 100) order by f.inicio, f.id), '{}'),
    coalesce(array_agg((f.fim - f.inicio + 1)::numeric order by f.inicio, f.id), '{}')
  into f_id, f_versao, f_ini, f_fim, f_v, f_n
  from public.faturas f
  where f.casa_id = casa and f.apagado_em is null and f.inicio <= ultimo and f.fim >= primeiro;

  -- Os contratos da casa que tocam o mês e chegaram a vigorar, até ao último dia em que lá se morou.
  select coalesce(array_agg(c.id order by c.id), '{}'), coalesce(array_agg(c.inicio order by c.id), '{}'),
    coalesce(array_agg(coalesce(c.termina_em, c.fim) order by c.id), '{}'),
    coalesce(array_agg(round(c.provisao_de_consumos * 100) order by c.id), '{}')
  into k_id, k_ini, k_fim, k_prov
  from public.contratos c
  join public.unidades u on u.id = c.unidade_id and u.organizacao_id = c.organizacao_id
  where u.casa_id = casa and coalesce(c.termina_em, c.fim) >= c.inicio
    and c.inicio <= ultimo and coalesce(c.termina_em, c.fim) >= primeiro;

  nf := coalesce(array_length(f_id, 1), 0);
  nk := coalesce(array_length(k_id, 1), 0);
  vivos := array_fill(0, array[nd]);
  pagam := array_fill(0, array[nd]);
  for i in 1 .. nd loop
    x := primeiro + (i - 1);
    for j in 1 .. nk loop
      if x between k_ini[j] and k_fim[j] then
        vivos[i] := vivos[i] + 1;
        if k_prov[j] > 0 then
          pagam[i] := pagam[i] + 1;
        end if;
      end if;
    end loop;
  end loop;

  den := privado.mmc(array(select distinct y from unnest(f_n) as y))
    * privado.mmc(array(select distinct y::numeric from unnest(vivos) as y where y > 0));

  parte_num := array_fill(0::numeric, array[greatest(nk, 1)]);
  dias := array_fill(0, array[greatest(nk, 1)]);
  for i in 1 .. nd loop
    x := primeiro + (i - 1);
    custo := 0;
    for j in 1 .. nf loop
      if x between f_ini[j] and f_fim[j] then
        custo := custo + f_v[j] * div(den, f_n[j]);
      end if;
    end loop;
    t_num := t_num + custo;
    if vivos[i] > 0 then
      p_num := p_num + div(custo, vivos[i]) * pagam[i];
      for j in 1 .. nk loop
        if k_prov[j] > 0 and x between k_ini[j] and k_fim[j] then
          parte_num[j] := parte_num[j] + div(custo, vivos[i]);
          dias[j] := dias[j] + 1;
        end if;
      end loop;
    end if;
  end loop;

  -- O limite da casa: a provisão inteira de cada contrato que paga provisão e lá morou no mês (decisões 1 e 5).
  for j in 1 .. nk loop
    if k_prov[j] > 0 then
      limite := limite + k_prov[j];
      soma_dias := soma_dias + dias[j];
      pagantes_ids := pagantes_ids || k_id[j];
      pagantes_partes := pagantes_partes || parte_num[j];
    end if;
  end loop;

  total := privado.ao_centimo(t_num, den);
  pagantes := privado.ao_centimo(p_num, den);
  excesso_num := greatest(0, p_num - limite * den);
  excesso := privado.ao_centimo(excesso_num, den);
  partes := privado.repartir(pagantes_ids, pagantes_partes, den, pagantes);
  if soma_dias > 0 then
    for j in 1 .. nk loop
      if k_prov[j] > 0 then
        pagantes_excessos := pagantes_excessos || (excesso_num * dias[j]);
      end if;
    end loop;
    excedentes := privado.repartir(pagantes_ids, pagantes_excessos, den * soma_dias, excesso);
  else
    excedentes := array_fill(0::numeric, array[greatest(coalesce(array_length(pagantes_ids, 1), 0), 1)]);
  end if;

  p := 0;
  for j in 1 .. nk loop
    if k_prov[j] > 0 then
      p := p + 1;
      linhas := linhas || jsonb_build_object('id', k_id[j], 'inicio', k_ini[j], 'fim', k_fim[j], 'provisao', k_prov[j],
        'dias', dias[j], 'parte', partes[p], 'limite', k_prov[j], 'excedente', excedentes[p]);
    else
      linhas := linhas || jsonb_build_object('id', k_id[j], 'inicio', k_ini[j], 'fim', k_fim[j], 'provisao', 0,
        'dias', 0, 'parte', 0, 'limite', 0, 'excedente', 0);
    end if;
  end loop;

  return jsonb_build_object(
    'mes', primeiro, 'total', total, 'pagantes', pagantes, 'limite', limite, 'nao_atribuido', total - pagantes,
    'excesso', excesso,
    'faturas', coalesce((
      select jsonb_agg(jsonb_build_object('id', f_id[q.n], 'versao', f_versao[q.n], 'inicio', f_ini[q.n],
        'fim', f_fim[q.n], 'valor', f_v[q.n],
        'no_mes', privado.ao_centimo(f_v[q.n] * (least(f_fim[q.n], ultimo) - greatest(f_ini[q.n], primeiro) + 1), f_n[q.n]))
        order by q.n)
      from generate_series(1, nf) as q(n)), '[]'::jsonb),
    'contratos', linhas);
end;
$function$;

-- Os dias de um mês com um contrato que paga provisão sem factura de um dos consumos da casa, desde a primeira
-- factura desse consumo na casa (decisão 6): [{ consumo, inicio, fim }], pela ordem da casa e dos dias.
create or replace function privado.falta_do_mes(casa text, mes date, consumos text[])
 returns jsonb
 language sql
 stable
 security definer
 set search_path to ''
as $function$
  with dias as (
    select g::date as dia
    from generate_series(date_trunc('month', mes), date_trunc('month', mes) + interval '1 month - 1 day', interval '1 day') g
    where exists (
      select 1 from public.contratos c
      join public.unidades u on u.id = c.unidade_id and u.organizacao_id = c.organizacao_id
      where u.casa_id = casa and c.provisao_de_consumos > 0 and coalesce(c.termina_em, c.fim) >= c.inicio
        and g::date between c.inicio and coalesce(c.termina_em, c.fim))
  ),
  sem as (
    select c.consumo, d.dia, d.dia - (row_number() over (partition by c.consumo order by d.dia))::integer as grupo
    from unnest(consumos) as c(consumo)
    cross join lateral (
      select min(f.inicio) as primeira from public.faturas f
      where f.casa_id = casa and f.apagado_em is null and c.consumo = any (f.abrange)
    ) p
    join dias d on p.primeira is not null and d.dia >= p.primeira
    where not exists (
      select 1 from public.faturas f
      where f.casa_id = casa and f.apagado_em is null and c.consumo = any (f.abrange) and d.dia between f.inicio and f.fim)
  )
  select coalesce(jsonb_agg(jsonb_build_object('consumo', g.consumo, 'inicio', g.inicio, 'fim', g.fim)
    order by array_position(array['agua', 'eletricidade', 'gas'], g.consumo), g.inicio), '[]'::jsonb)
  from (select s.consumo, min(s.dia) as inicio, max(s.dia) as fim from sem s group by s.consumo, s.grupo) g
$function$;

-- O primeiro mês com facturas da casa: os de antes não têm acerto.
create or replace function privado.primeiro_mes_de_consumos(casa text)
 returns date
 language sql
 stable
 security definer
 set search_path to ''
as $function$
  select date_trunc('month', min(f.inicio))::date from public.faturas f where f.casa_id = casa and f.apagado_em is null
$function$;

-- Se um mês tem algum dia com um contrato que paga provisão.
create or replace function privado.mes_com_quem_pague(casa text, mes date)
 returns boolean
 language sql
 stable
 security definer
 set search_path to ''
as $function$
  select exists (
    select 1 from public.contratos c
    join public.unidades u on u.id = c.unidade_id and u.organizacao_id = c.organizacao_id
    where u.casa_id = casa and c.provisao_de_consumos > 0 and coalesce(c.termina_em, c.fim) >= c.inicio
      and c.inicio <= (date_trunc('month', mes) + interval '1 month - 1 day')::date
      and coalesce(c.termina_em, c.fim) >= date_trunc('month', mes)::date)
$function$;

revoke all on function privado.mmc(numeric[]) from public, anon, authenticated;
revoke all on function privado.ao_centimo(numeric, numeric) from public, anon, authenticated;
revoke all on function privado.repartir(text[], numeric[], numeric, numeric) from public, anon, authenticated;
revoke all on function privado.acerto_do_mes(text, date) from public, anon, authenticated;
revoke all on function privado.falta_do_mes(text, date, text[]) from public, anon, authenticated;
revoke all on function privado.primeiro_mes_de_consumos(text) from public, anon, authenticated;
revoke all on function privado.mes_com_quem_pague(text, date) from public, anon, authenticated;
-- O fecho do acerto de cada mês (decisões 7 a 11): a base fecha sozinha um mês que ficou completo, no mesmo gesto que o
-- completou, e guarda o que cada contrato paga a mais e para onde vai. O que mudar depois refaz o fecho, enquanto nada
-- dele entrou numa renda vencida nem na caução, e senão lança a diferença.

-- Se a liquidação da caução de um contrato pagou por inteiro a renda de um mês (a caução cobre as parcelas pela ordem).
create or replace function privado.renda_paga_pela_caucao(contrato text, mes text)
 returns boolean
 language sql
 stable
 security definer
 set search_path to ''
as $function$
  select exists (
    select 1
    from public.liquidacoes l
    join public.contratos c on c.id = l.contrato_id and c.organizacao_id = l.organizacao_id
    cross join lateral (
      select e.p, sum((e.p ->> 'valor')::numeric) over (order by e.ord) as acumulado
      from jsonb_array_elements(l.parcelas) with ordinality as e(p, ord)
    ) x
    where l.contrato_id = contrato and l.desfeita_em is null
      and x.p ->> 'tipo' = 'renda' and x.p ->> 'mes' = mes and x.acumulado <= c.caucao)
$function$;

-- O dia em que vence a renda de um mês de um contrato: o dia de vencimento da organização, ou o início do contrato
-- quando é depois dele (como a regra do dia 8 da app).
create or replace function privado.vencimento_da_renda(contrato text, mes text)
 returns date
 language sql
 stable
 security definer
 set search_path to ''
as $function$
  select greatest(c.inicio, make_date(substr(mes, 1, 4)::integer, substr(mes, 6, 2)::integer, o.dia_de_vencimento))
  from public.contratos c join public.organizacoes o on o.id = c.organizacao_id
  where c.id = contrato
$function$;

-- A caução de um contrato que ainda recebe excedentes: a do próprio, ou a da renovação para onde passou (decisão 13),
-- recebida e não arrumada; com a liquidação feita, só enquanto o valor congelado está por acertar. A parte 4 da obra
-- abre-a aos acertos seguintes.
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
  where c.caucao > 0 and c.caucao_recebida_em is not null and c.caucao_devolvida is null
    and not exists (
      select 1 from public.liquidacoes l where l.contrato_id = c.id and l.desfeita_em is null
        and not (l.congelado > 0 and l.acerto_em is null))
  order by c.inicio desc
  limit 1
$function$;

-- Para onde vai o que um contrato paga a mais (ou a menos) num fecho feito em `quando` (decisões 8, 9, 13 e 14): a
-- primeira renda dele, ou da renovação dele, que vence no mês seguinte ao do fecho ou depois, sem pagamento registado,
-- sem a marca "recebida" e não paga pela caução; sem ela, a caução; sem caução, a dívida (ou, a menos, a devolver).
create or replace function privado.destino_do_excedente(contrato text, valor numeric, quando date, sem_renda boolean)
 returns table (destino text, renda_contrato_id text, renda_mes text, caucao_contrato_id text)
 language plpgsql
 stable
 security definer
 set search_path to ''
as $function$
declare
  r record;
  caucao text;
begin
  if valor = 0 then
    return query select null::text, null::text, null::text, null::text;
    return;
  end if;
  if not sem_renda then
    with recursive cadeia as (
      select c.id, c.inicio, coalesce(c.termina_em, c.fim) as fim from public.contratos c
      where c.id = contrato and coalesce(c.termina_em, c.fim) >= c.inicio
      union all
      select n.id, n.inicio, coalesce(n.termina_em, n.fim) from public.contratos n join cadeia on n.renova_de = cadeia.id
      where coalesce(n.termina_em, n.fim) >= n.inicio
    )
    select k.id, to_char(m.m, 'YYYY-MM') as mes into r
    from cadeia k
    cross join lateral generate_series(
      greatest(date_trunc('month', k.inicio), date_trunc('month', quando) + interval '1 month'),
      date_trunc('month', k.fim), interval '1 month') as m(m)
    where not exists (select 1 from public.pagamentos p where p.contrato_id = k.id and p.mes = to_char(m.m, 'YYYY-MM'))
      and not exists (select 1 from public.marcas_de_pagamento x
        where x.contrato_id = k.id and x.mes = to_char(m.m, 'YYYY-MM') and x.tipo = 'recebida')
      and not privado.renda_paga_pela_caucao(k.id, to_char(m.m, 'YYYY-MM'))
    order by m.m, privado.vencimento_da_renda(k.id, to_char(m.m, 'YYYY-MM')), k.id
    limit 1;
    if found then
      return query select 'renda'::text, r.id::text, r.mes::text, null::text;
      return;
    end if;
  end if;
  caucao := privado.caucao_aberta(contrato);
  if caucao is not null then
    return query select 'caucao'::text, null::text, null::text, caucao;
    return;
  end if;
  return query select case when valor > 0 then 'divida' else 'devolver' end, null::text, null::text, null::text;
end;
$function$;

-- Se um lançamento já entrou numa renda vencida (o próprio dia do vencimento conta), na caução, ou em dívida.
create or replace function privado.lancamento_entrou(l public.lancamentos_de_consumos, hoje date)
 returns boolean
 language sql
 stable
 security definer
 set search_path to ''
as $function$
  select case l.destino
    when 'renda' then privado.vencimento_da_renda(l.renda_contrato_id, l.renda_mes) <= hoje
    when 'caucao' then l.na_liquidacao is not null or l.no_acerto is not null
    when 'divida' then true
    when 'devolver' then true
    else false
  end
$function$;

-- Escreve uma vez de um mês: a linha do mês e um lançamento por contrato que paga provisão (ou que já tinha lançamentos
-- no mês), com o que esta vez lança face ao que as vezes em vigor já lançaram (`ja`, { contrato: euros }).
create or replace function privado.escrever_vez(
  a_casa public.casas, m date, vez integer, origem text, falta jsonb, motivo text, conta jsonb, ja jsonb)
 returns bigint
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  novo bigint;
  linha jsonb;
  excedente numeric;
  lancado numeric;
  d record;
  contrato text;
begin
  insert into public.meses_de_consumos (organizacao_id, casa_id, mes, vez, total, limite, nao_atribuido, consumos,
    dias_em_falta, motivo, faturas, contratos, origem)
  values (a_casa.organizacao_id, a_casa.id, m, vez, (conta ->> 'total')::numeric / 100,
    (conta ->> 'limite')::numeric / 100, (conta ->> 'nao_atribuido')::numeric / 100, a_casa.consumos,
    coalesce(falta, '[]'::jsonb), motivo, conta -> 'faturas', conta -> 'contratos', origem)
  returning id into novo;
  insert into privado.autoria_dos_meses (mes_id, fechado_por) values (novo, (select auth.uid()));

  for linha in select x from jsonb_array_elements(conta -> 'contratos') as x where (x ->> 'provisao')::numeric > 0 loop
    excedente := (linha ->> 'excedente')::numeric / 100;
    lancado := excedente - coalesce((ja ->> (linha ->> 'id'))::numeric, 0);
    select * into d from privado.destino_do_excedente(linha ->> 'id', lancado, hoje, false);
    insert into public.lancamentos_de_consumos (organizacao_id, mes_id, contrato_id, dias, parte, limite, excedente,
      lancado, destino, renda_contrato_id, renda_mes, caucao_contrato_id)
    values (a_casa.organizacao_id, novo, linha ->> 'id', (linha ->> 'dias')::integer, (linha ->> 'parte')::numeric / 100,
      (linha ->> 'limite')::numeric / 100, excedente, lancado, d.destino, d.renda_contrato_id, d.renda_mes,
      d.caucao_contrato_id);
  end loop;
  -- Quem tinha lançamentos no mês e saiu da conta (um contrato que deixou de tocar o mês) devolve-os.
  for contrato in select k from jsonb_object_keys(coalesce(ja, '{}'::jsonb)) as k
    where not exists (select 1 from jsonb_array_elements(conta -> 'contratos') as x
      where x ->> 'id' = k and (x ->> 'provisao')::numeric > 0) loop
    lancado := - (ja ->> contrato)::numeric;
    if lancado <> 0 then
      select * into d from privado.destino_do_excedente(contrato, lancado, hoje, false);
      insert into public.lancamentos_de_consumos (organizacao_id, mes_id, contrato_id, dias, parte, limite, excedente,
        lancado, destino, renda_contrato_id, renda_mes, caucao_contrato_id)
      values (a_casa.organizacao_id, novo, contrato, 0, 0, 0, 0, lancado, d.destino, d.renda_contrato_id, d.renda_mes,
        d.caucao_contrato_id);
    end if;
  end loop;
  return novo;
end;
$function$;

-- O que entrou na conta de um mês, para saber se mudou: as facturas pelas datas e pelo valor (trocar só o ficheiro não
-- muda a conta), e os contratos pelas datas e pela provisão.
create or replace function privado.retrato_da_conta(faturas jsonb, contratos jsonb)
 returns jsonb
 language sql
 immutable
 set search_path to ''
as $function$
  select jsonb_build_array(
    coalesce((select jsonb_agg(jsonb_build_array(f ->> 'id', f ->> 'inicio', f ->> 'fim', (f ->> 'valor')::numeric)
      order by f ->> 'id') from jsonb_array_elements(faturas) f), '[]'::jsonb),
    coalesce((select jsonb_agg(jsonb_build_array(c ->> 'id', c ->> 'inicio', c ->> 'fim', (c ->> 'provisao')::numeric)
      order by c ->> 'id') from jsonb_array_elements(contratos) c), '[]'::jsonb))
$function$;

-- Põe um mês de uma casa em dia (decisões 7 e 10): por fechar, fecha-o se ficou completo; fechado, refaz o fecho se a
-- conta mudou e nada dele entrou numa renda vencida nem na caução, e senão lança a diferença.
create or replace function privado.atualizar_mes(casa text, mes date, origem text)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  m date := date_trunc('month', mes)::date;
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  a_casa public.casas;
  conta jsonb;
  falta jsonb;
  ultima public.meses_de_consumos;
  ja jsonb;
  primeiro date;
  muda boolean;
begin
  select c.* into a_casa from public.casas c where c.id = casa;
  if not found then
    return;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('meses:' || casa, 0));
  select v.* into ultima from public.meses_de_consumos v
  where v.casa_id = casa and v.mes = m and v.desfeito_em is null
  order by v.vez desc limit 1;

  if ultima.id is null then
    -- Por fechar: só um mês que acabou, a partir do primeiro com facturas, com quem pague provisão e sem nada em falta.
    primeiro := privado.primeiro_mes_de_consumos(casa);
    if primeiro is null or m < primeiro or (m + interval '1 month - 1 day')::date >= hoje
      or not privado.mes_com_quem_pague(casa, m) then
      return;
    end if;
    falta := privado.falta_do_mes(casa, m, a_casa.consumos);
    if jsonb_array_length(falta) > 0 then
      return;
    end if;
    perform privado.escrever_vez(a_casa, m, 1, origem, '[]'::jsonb, null, privado.acerto_do_mes(casa, m), '{}'::jsonb);
    return;
  end if;

  -- Fechado: só se a conta mudou.
  conta := privado.acerto_do_mes(casa, m);
  if privado.retrato_da_conta(conta -> 'faturas', conta -> 'contratos')
    = privado.retrato_da_conta(ultima.faturas, ultima.contratos) then
    return;
  end if;

  if not exists (
    select 1 from public.lancamentos_de_consumos l
    join public.meses_de_consumos v on v.id = l.mes_id
    where v.casa_id = casa and v.mes = m and v.desfeito_em is null and privado.lancamento_entrou(l, hoje)
  ) then
    -- Nada entrou: refaz-se, como se o mês fechasse agora pela primeira vez.
    update privado.autoria_dos_meses a set desfeito_por = (select auth.uid())
    where a.mes_id in (select v.id from public.meses_de_consumos v where v.casa_id = casa and v.mes = m and v.desfeito_em is null);
    update public.meses_de_consumos v set desfeito_em = now()
    where v.casa_id = casa and v.mes = m and v.desfeito_em is null;
    if not privado.mes_com_quem_pague(casa, m) then
      return;
    end if;
    falta := privado.falta_do_mes(casa, m, a_casa.consumos);
    perform privado.escrever_vez(a_casa, m, 1, origem, falta,
      case when jsonb_array_length(falta) > 0 then ultima.motivo end, conta, '{}'::jsonb);
    return;
  end if;

  -- Já entrou alguma coisa: lança-se a diferença, contrato a contrato, se a houver.
  select coalesce(jsonb_object_agg(x.contrato_id, x.soma), '{}'::jsonb) into ja
  from (
    select l.contrato_id, sum(l.lancado) as soma from public.lancamentos_de_consumos l
    join public.meses_de_consumos v on v.id = l.mes_id
    where v.casa_id = casa and v.mes = m and v.desfeito_em is null
    group by l.contrato_id
  ) x;
  select exists (
    select 1 from jsonb_array_elements(conta -> 'contratos') as c
    where (c ->> 'provisao')::numeric > 0
      and (c ->> 'excedente')::numeric / 100 <> coalesce((ja ->> (c ->> 'id'))::numeric, 0)
  ) or exists (
    select 1 from jsonb_each_text(ja) as j(contrato, soma)
    where j.soma::numeric <> 0 and not exists (
      select 1 from jsonb_array_elements(conta -> 'contratos') as c
      where c ->> 'id' = j.contrato and (c ->> 'provisao')::numeric > 0)
  ) into muda;
  if not muda then
    return;
  end if;
  falta := privado.falta_do_mes(casa, m, a_casa.consumos);
  perform privado.escrever_vez(a_casa, m, ultima.vez + 1, origem, falta,
    case when jsonb_array_length(falta) > 0 then ultima.motivo end, conta, ja);
end;
$function$;

-- Fecha os meses de uma casa que ficaram completos e ainda não se fecharam (um mês completo pelo tempo, ou cuja última
-- factura chegou antes de ele acabar).
create or replace function privado.fechar_pendentes(casa text, origem text)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  primeiro date := privado.primeiro_mes_de_consumos(casa);
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  m date;
begin
  if primeiro is null then
    return;
  end if;
  for m in
    select g::date from generate_series(primeiro, date_trunc('month', hoje) - interval '1 month', interval '1 month') g
    where not exists (select 1 from public.meses_de_consumos v
      where v.casa_id = casa and v.mes = g::date and v.desfeito_em is null)
  loop
    perform privado.atualizar_mes(casa, m, origem);
  end loop;
end;
$function$;

-- A tarefa diária: fecha, em todas as casas, os meses que ficaram completos.
create or replace function privado.fechar_meses_completos()
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  casa text;
begin
  for casa in select distinct f.casa_id from public.faturas f where f.apagado_em is null loop
    perform privado.fechar_pendentes(casa, 'tempo');
  end loop;
end;
$function$;

-- Uma renda que deixou de existir (decisão 11): os lançamentos que iam para uma renda deste contrato ainda por vencer, e
-- que já não se paga (o contrato acaba antes, não chegou a começar, ou a caução pagou esse mês por inteiro), passam para
-- a caução ou para a dívida do contrato de onde vêm.
create or replace function privado.reencaminhar_lancamentos(contrato text)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  l public.lancamentos_de_consumos;
  k public.contratos;
  d record;
begin
  select c.* into k from public.contratos c where c.id = contrato;
  for l in
    select x.* from public.lancamentos_de_consumos x
    join public.meses_de_consumos v on v.id = x.mes_id
    where v.desfeito_em is null and x.destino = 'renda' and x.renda_contrato_id = contrato
  loop
    if privado.vencimento_da_renda(contrato, l.renda_mes) <= hoje then
      continue;
    end if;
    if k.id is not null and coalesce(k.termina_em, k.fim) >= k.inicio
      and l.renda_mes between to_char(k.inicio, 'YYYY-MM') and to_char(coalesce(k.termina_em, k.fim), 'YYYY-MM')
      and not privado.renda_paga_pela_caucao(contrato, l.renda_mes) then
      continue;
    end if;
    select * into d from privado.destino_do_excedente(l.contrato_id, l.lancado, hoje, true);
    update public.lancamentos_de_consumos x
    set destino = d.destino, caucao_contrato_id = d.caucao_contrato_id, reencaminhado_em = now()
    where x.id = l.id;
  end loop;
end;
$function$;

-- Uma renovação assinada: o que ia para a caução do contrato anterior, e ainda não entrou nela, passa a uma renda da
-- renovação, que continua o mesmo contrato (decisão 8).
create or replace function privado.reencaminhar_para_a_renovacao(anterior text)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  l public.lancamentos_de_consumos;
  d record;
begin
  for l in
    select x.* from public.lancamentos_de_consumos x
    join public.meses_de_consumos v on v.id = x.mes_id
    where v.desfeito_em is null and x.destino = 'caucao' and x.na_liquidacao is null and x.no_acerto is null
      and x.contrato_id in (
        with recursive antes as (
          select c.id, c.renova_de from public.contratos c where c.id = anterior
          union all
          select c.id, c.renova_de from public.contratos c join antes on c.id = antes.renova_de
        )
        select a.id from antes a)
  loop
    select * into d from privado.destino_do_excedente(l.contrato_id, l.lancado, hoje, false);
    if d.destino = 'renda' then
      update public.lancamentos_de_consumos x
      set destino = 'renda', renda_contrato_id = d.renda_contrato_id, renda_mes = d.renda_mes, caucao_contrato_id = null,
          reencaminhado_em = now()
      where x.id = l.id;
    end if;
  end loop;
end;
$function$;

-- Os gatilhos: o gesto que muda as contas de um mês põe-no em dia, no mesmo gesto. As funções ficam aqui; os gatilhos
-- e a tarefa diária ligam-se numa migração à parte, com a app que lê os meses, para nada se fechar antes de ela o saber
-- mostrar.
create or replace function privado.faturas_mudam_os_meses()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  m date;
  inicio date := new.inicio;
  fim date := new.fim;
begin
  if tg_op = 'UPDATE' then
    inicio := least(inicio, old.inicio);
    fim := greatest(fim, old.fim);
  end if;
  for m in
    select g::date from generate_series(date_trunc('month', inicio), date_trunc('month', fim), interval '1 month') g
  loop
    perform privado.atualizar_mes(new.casa_id, m, 'fatura:' || new.id);
  end loop;
  perform privado.fechar_pendentes(new.casa_id, 'fatura:' || new.id);
  return null;
end;
$function$;

create or replace function privado.contratos_mudam_os_meses()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  casa text;
  primeiro date;
  ate date := date_trunc('month', (now() at time zone 'Europe/Lisbon')::date)::date;
  m date;
  inicio date := new.inicio;
  fim date := greatest(new.fim, coalesce(new.termina_em, new.fim));
begin
  if tg_op = 'UPDATE' then
    if new.inicio = old.inicio and new.fim = old.fim and new.termina_em is not distinct from old.termina_em
      and new.provisao_de_consumos = old.provisao_de_consumos then
      return null;
    end if;
    inicio := least(inicio, old.inicio);
    fim := greatest(fim, old.fim, coalesce(old.termina_em, old.fim));
  end if;
  select u.casa_id into casa from public.unidades u where u.id = new.unidade_id and u.organizacao_id = new.organizacao_id;
  primeiro := privado.primeiro_mes_de_consumos(casa);
  if primeiro is not null then
    for m in
      select g::date from generate_series(greatest(primeiro, date_trunc('month', inicio)),
        least(ate, date_trunc('month', fim)), interval '1 month') g
    loop
      perform privado.atualizar_mes(casa, m, 'contrato:' || new.id);
    end loop;
    perform privado.fechar_pendentes(casa, 'contrato:' || new.id);
  end if;
  perform privado.reencaminhar_lancamentos(new.id);
  if tg_op = 'INSERT' and new.renova_de is not null then
    perform privado.reencaminhar_para_a_renovacao(new.renova_de);
  end if;
  return null;
end;
$function$;

create or replace function privado.liquidacoes_mudam_os_lancamentos()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  perform privado.reencaminhar_lancamentos(new.contrato_id);
  return null;
end;
$function$;


-- 6. "Fechar com dias em falta": o único fecho que a gestão faz à mão, quando uma factura não vai chegar.
create or replace function privado.fechar_com_dias_em_falta(casa text, mes text, motivo text)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  a_casa public.casas;
  m date;
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  motivo_escrito text := btrim(coalesce(motivo, ''));
  primeiro date;
  falta jsonb;
begin
  if (select auth.uid()) is null then
    raise exception 'Entre na sua conta para fechar um mês.' using errcode = 'P0001';
  end if;
  select c.* into a_casa from public.casas c where c.id = casa;
  if not found then
    raise exception 'Esta casa já não existe.' using errcode = 'P0001';
  end if;
  if not (a_casa.organizacao_id in (select privado.minhas_organizacoes()) or privado.e_superadmin()) then
    raise exception 'Só a gestão da casa fecha um mês.' using errcode = 'P0001';
  end if;
  if coalesce(mes, '') !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then
    raise exception 'O mês não se lê.' using errcode = 'P0001';
  end if;
  m := (mes || '-01')::date;
  if motivo_escrito = '' then
    raise exception 'Escreva porque é que o mês se fecha sem as facturas todas.' using errcode = 'P0001';
  end if;
  if char_length(motivo_escrito) > 1000 then
    raise exception 'O motivo passa dos 1 000 caracteres.' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('meses:' || casa, 0));
  if (m + interval '1 month - 1 day')::date >= hoje then
    raise exception '% ainda não acabou.', privado.mes_por_extenso(mes) using errcode = 'P0001';
  end if;
  primeiro := privado.primeiro_mes_de_consumos(casa);
  if primeiro is null or m < primeiro then
    raise exception 'Os meses antes da primeira factura da casa não têm acerto.' using errcode = 'P0001';
  end if;
  if not privado.mes_com_quem_pague(casa, m) then
    raise exception 'Em % ninguém pagou provisão de consumos nesta casa: não há acerto a fechar.',
      lower(privado.mes_por_extenso(mes)) using errcode = 'P0001';
  end if;
  if exists (select 1 from public.meses_de_consumos v where v.casa_id = casa and v.mes = m and v.desfeito_em is null) then
    raise exception '% já está fechado.', privado.mes_por_extenso(mes) using errcode = 'P0001';
  end if;
  falta := privado.falta_do_mes(casa, m, a_casa.consumos);
  if jsonb_array_length(falta) = 0 then
    raise exception '% já tem as facturas todas: fecha-se sozinho.', privado.mes_por_extenso(mes) using errcode = 'P0001';
  end if;
  perform privado.escrever_vez(a_casa, m, 1, 'dias_em_falta', falta, motivo_escrito, privado.acerto_do_mes(casa, m),
    '{}'::jsonb);
end;
$function$;

create or replace function public.fechar_com_dias_em_falta(casa text, mes text, motivo text)
 returns void
 language sql
 set search_path to ''
as $function$
  select privado.fechar_com_dias_em_falta(casa, mes, motivo)
$function$;

revoke all on function privado.renda_paga_pela_caucao(text, text) from public, anon, authenticated;
revoke all on function privado.vencimento_da_renda(text, text) from public, anon, authenticated;
revoke all on function privado.caucao_aberta(text) from public, anon, authenticated;
revoke all on function privado.destino_do_excedente(text, numeric, date, boolean) from public, anon, authenticated;
revoke all on function privado.lancamento_entrou(public.lancamentos_de_consumos, date) from public, anon, authenticated;
revoke all on function privado.escrever_vez(public.casas, date, integer, text, jsonb, text, jsonb, jsonb)
  from public, anon, authenticated;
revoke all on function privado.retrato_da_conta(jsonb, jsonb) from public, anon, authenticated;
revoke all on function privado.atualizar_mes(text, date, text) from public, anon, authenticated;
revoke all on function privado.fechar_pendentes(text, text) from public, anon, authenticated;
revoke all on function privado.fechar_meses_completos() from public, anon, authenticated;
revoke all on function privado.reencaminhar_lancamentos(text) from public, anon, authenticated;
revoke all on function privado.reencaminhar_para_a_renovacao(text) from public, anon, authenticated;
revoke all on function privado.faturas_mudam_os_meses() from public, anon, authenticated;
revoke all on function privado.contratos_mudam_os_meses() from public, anon, authenticated;
revoke all on function privado.liquidacoes_mudam_os_lancamentos() from public, anon, authenticated;
revoke all on function privado.fechar_com_dias_em_falta(text, text, text) from public, anon;
grant execute on function privado.fechar_com_dias_em_falta(text, text, text) to authenticated;
revoke all on function public.fechar_com_dias_em_falta(text, text, text) from public, anon;
grant execute on function public.fechar_com_dias_em_falta(text, text, text) to authenticated;
