-- Terminar e renovar um contrato: a saída e a caução (caderno docs/cadernos/2026-10-12-terminar-e-renovar.md,
-- secções 3 e 4).
--
-- - A saída: o dia em que as chaves foram entregues (todas, com as cópias), a vistoria (o dia, quem esteve) e os
--   danos encontrados, cada um com o valor, a partir do recheio-tipo, do tarifário ou escrito à mão. O auto, quando
--   o há, vai para o contentor dos contratos, em <organização>/saida-<contrato>/.
-- - A liquidação da caução: as parcelas que se retêm, cada uma com a base (a cláusula) ou o motivo; o valor
--   congelado para os consumos por facturar (10.6 do regulamento de quarto) e até quando; o acerto dele, quando a
--   factura chega; e o prazo da devolução.
-- - As devoluções: cada vez que se devolve dinheiro da caução, o dia e o valor (a de agora e a do acerto).
-- - O dia em que a caução foi recebida, que os contratos da contratação e os importados não tinham onde registar.
--
-- Só se guardam factos: o que se devolve, o que fica em dívida e o estado da caução contam-se na app. Nada se apaga:
-- uma saída, uma liquidação ou uma devolução desfeita fica marcada, com quem a desfez e quando, como as cessações.
-- Lê a gestão da organização e quem assina o contrato; ninguém escreve pela API, só pelas funções de baixo.

-- --- As tabelas --------------------------------------------------------------------------------------------------

create table public.saidas (
  id text primary key default privado.novo_id('sa-'),
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  contrato_id text not null,
  chaves_em date not null,
  -- Se vieram todas as chaves recebidas e as cópias (5.2 do regulamento de casa inteira).
  chaves_todas boolean not null default true,
  vistoria_em date,
  presentes text check (char_length(presentes) <= 300),
  -- [{ id, origem: recheio|tarifario|mao, descricao, valor, referencia?, acrescimo?, soma? }]
  danos jsonb not null default '[]'::jsonb check (jsonb_typeof(danos) = 'array'),
  nota text check (char_length(nota) <= 1000),
  registada_por uuid default auth.uid() references auth.users (id) on delete set null,
  registada_em timestamptz not null default now(),
  mudada_em timestamptz not null default now(),
  desfeita_em timestamptz,
  desfeita_por uuid references auth.users (id) on delete set null,
  foreign key (contrato_id, organizacao_id) references public.contratos (id, organizacao_id) on delete cascade
);
create unique index saidas_uma_em_vigor on public.saidas (contrato_id, organizacao_id) where desfeita_em is null;
create index saidas_organizacao on public.saidas (organizacao_id);
create index saidas_registada_por on public.saidas (registada_por);
create index saidas_desfeita_por on public.saidas (desfeita_por);

create table public.liquidacoes (
  id text primary key default privado.novo_id('lq-'),
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  contrato_id text not null,
  liquidada_em date not null,
  -- [{ id, tipo: renda|preaviso|penal|dano|limpeza|consumos|encargos|outra, descricao, valor, base?, mes?, motivo? }]
  parcelas jsonb not null default '[]'::jsonb check (jsonb_typeof(parcelas) = 'array'),
  congelado numeric(10, 2) not null default 0 check (congelado >= 0),
  congelado_ate date,
  congelado_motivo text check (char_length(congelado_motivo) <= 1000),
  acerto_em date,
  acerto_excedente numeric(10, 2) check (acerto_excedente >= 0),
  acerto_nota text check (char_length(acerto_nota) <= 1000),
  devolver_ate date,
  nota text check (char_length(nota) <= 1000),
  registada_por uuid default auth.uid() references auth.users (id) on delete set null,
  registada_em timestamptz not null default now(),
  desfeita_em timestamptz,
  desfeita_por uuid references auth.users (id) on delete set null,
  foreign key (contrato_id, organizacao_id) references public.contratos (id, organizacao_id) on delete cascade,
  check ((acerto_em is null) = (acerto_excedente is null)),
  check (congelado = 0 or congelado_ate is not null)
);
create unique index liquidacoes_uma_em_vigor on public.liquidacoes (contrato_id, organizacao_id)
  where desfeita_em is null;
create index liquidacoes_organizacao on public.liquidacoes (organizacao_id);
create index liquidacoes_registada_por on public.liquidacoes (registada_por);
create index liquidacoes_desfeita_por on public.liquidacoes (desfeita_por);

create table public.devolucoes_de_caucao (
  id text primary key default privado.novo_id('dv-'),
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  contrato_id text not null,
  data date not null,
  valor numeric(10, 2) not null check (valor > 0),
  nota text check (char_length(nota) <= 1000),
  registada_por uuid default auth.uid() references auth.users (id) on delete set null,
  registada_em timestamptz not null default now(),
  desfeita_em timestamptz,
  desfeita_por uuid references auth.users (id) on delete set null,
  foreign key (contrato_id, organizacao_id) references public.contratos (id, organizacao_id) on delete cascade
);
create index devolucoes_de_caucao_contrato on public.devolucoes_de_caucao (contrato_id, organizacao_id);
create index devolucoes_de_caucao_organizacao on public.devolucoes_de_caucao (organizacao_id);
create index devolucoes_de_caucao_registada_por on public.devolucoes_de_caucao (registada_por);
create index devolucoes_de_caucao_desfeita_por on public.devolucoes_de_caucao (desfeita_por);

alter table public.saidas enable row level security;
alter table public.liquidacoes enable row level security;
alter table public.devolucoes_de_caucao enable row level security;

create policy "A gestão e o inquilino leem saidas"
  on public.saidas for select to authenticated
  using (
    organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin())
    or contrato_id in (select privado.contratos_que_tenho())
  );
create policy "A gestão e o inquilino leem liquidacoes"
  on public.liquidacoes for select to authenticated
  using (
    organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin())
    or contrato_id in (select privado.contratos_que_tenho())
  );
create policy "A gestão e o inquilino leem devolucoes_de_caucao"
  on public.devolucoes_de_caucao for select to authenticated
  using (
    organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin())
    or contrato_id in (select privado.contratos_que_tenho())
  );
revoke insert, update, delete, truncate on public.saidas from anon, authenticated;
revoke insert, update, delete, truncate on public.liquidacoes from anon, authenticated;
revoke insert, update, delete, truncate on public.devolucoes_de_caucao from anon, authenticated;

alter publication supabase_realtime add table public.saidas;
alter publication supabase_realtime add table public.liquidacoes;
alter publication supabase_realtime add table public.devolucoes_de_caucao;

-- O inquilino lê o auto da vistoria dos seus contratos, como lê o contrato assinado.
create or replace function privado.pastas_do_inquilino()
returns setof text
language sql
stable security definer
set search_path = ''
as $$
  select case when c like 'ct-%' then substr(c, 4) else 'importado-' || substr(c, 4) end
  from privado.contratos_que_tenho() as c
  where c like 'ct-%' or c like 'ci-%'
  union
  select 'saida-' || c from privado.contratos_que_tenho() as c;
$$;

-- --- O que se pergunta em todas ---------------------------------------------------------------------------------

-- O contrato, se quem chama é da gestão dele; senão, a recusa.
create function privado.contrato_da_gestao(qual text, recusa text)
returns public.contratos
language plpgsql
security definer
set search_path = ''
as $$
declare
  k public.contratos;
begin
  select * into k from public.contratos x where x.id = qual for update;
  if not found or not (k.organizacao_id in (select privado.minhas_organizacoes()) or privado.e_superadmin()) then
    raise exception '%', recusa using errcode = 'P0001';
  end if;
  return k;
end;
$$;
revoke execute on function privado.contrato_da_gestao(text, text) from public, anon, authenticated;

-- Um valor em euros que se aceita: um número, de 0,01 a 99 999,99, com cêntimos no máximo.
create function privado.e_valor(v jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(v) = 'number' and (v #>> '{}')::numeric > 0 and (v #>> '{}')::numeric <= 99999.99
    and round((v #>> '{}')::numeric, 2) = (v #>> '{}')::numeric;
$$;
revoke execute on function privado.e_valor(jsonb) from public, anon, authenticated;

-- --- A caução recebida -------------------------------------------------------------------------------------------

create function privado.registar_caucao_recebida(qual text, dia date)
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
  update public.contratos set caucao_recebida_em = dia where id = k.id and organizacao_id = k.organizacao_id;
end;
$$;

-- --- A saída -----------------------------------------------------------------------------------------------------

create function privado.registar_saida(saida jsonb)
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

create function privado.desfazer_saida(qual text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  k public.contratos := privado.contrato_da_gestao(qual, 'Só a gestão do contrato desfaz a saída.');
begin
  if exists (select 1 from public.liquidacoes l where l.contrato_id = k.id and l.desfeita_em is null) then
    raise exception 'A caução já está liquidada com esta saída. Desfaça primeiro a liquidação.' using errcode = 'P0001';
  end if;
  update public.saidas set desfeita_em = now(), desfeita_por = auth.uid()
  where contrato_id = k.id and organizacao_id = k.organizacao_id and desfeita_em is null;
  if not found then
    raise exception 'Este contrato não tem saída registada.' using errcode = 'P0001';
  end if;
end;
$$;

-- Uma cessação não se desfaz depois de registada a saída: o inquilino já entregou as chaves.
create or replace function privado.desfazer_cessacao(qual text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.cessacoes;
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
begin
  select * into c from public.cessacoes x where x.contrato_id = qual and x.desfeita_em is null for update;
  if not found or not (c.organizacao_id in (select privado.minhas_organizacoes()) or privado.e_superadmin()) then
    raise exception 'Este contrato não tem cessação registada.' using errcode = 'P0001';
  end if;
  if c.efeito_em < hoje then
    raise exception 'O contrato já acabou, a %: a cessação já não se desfaz.', to_char(c.efeito_em, 'DD/MM/YYYY')
      using errcode = 'P0001';
  end if;
  if exists (select 1 from public.saidas s where s.contrato_id = c.contrato_id and s.desfeita_em is null) then
    raise exception 'A saída já está registada: a cessação já não se desfaz. Desfaça primeiro a saída.'
      using errcode = 'P0001';
  end if;
  begin
    update public.contratos set termina_em = null where id = c.contrato_id and organizacao_id = c.organizacao_id;
  exception when exclusion_violation then
    raise exception 'A unidade já tem outro contrato a começar depois de %: a cessação não se desfaz.',
      to_char(c.efeito_em, 'DD/MM/YYYY') using errcode = 'P0001';
  end;
  update public.cessacoes set desfeita_em = now(), desfeita_por = auth.uid() where id = c.id;
end;
$$;

-- --- A liquidação ------------------------------------------------------------------------------------------------

create function privado.liquidar_caucao(liquidacao jsonb)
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

create function privado.desfazer_liquidacao(qual text)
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
  update public.liquidacoes set desfeita_em = now(), desfeita_por = auth.uid()
  where contrato_id = k.id and organizacao_id = k.organizacao_id and desfeita_em is null;
  if not found then
    raise exception 'A caução deste contrato não está liquidada.' using errcode = 'P0001';
  end if;
end;
$$;

-- O valor congelado: o acerto, quando a factura chega (o excedente da parte do contrato, que se retém), ou mantê-lo
-- depois do prazo, com o motivo; e desfazer o acerto.
create function privado.mudar_congelado(qual text, mudanca jsonb)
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
  if coalesce((mudanca ->> 'desfazer_acerto')::boolean, false) then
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

-- --- As devoluções -----------------------------------------------------------------------------------------------

create function privado.registar_devolucao(devolucao jsonb)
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
  if ja + (devolucao ->> 'valor')::numeric > k.caucao then
    raise exception 'O que se devolve não pode passar a caução, % €.', replace(to_char(k.caucao, 'FM9999990.00'), '.', ',')
      using errcode = 'P0001';
  end if;
  insert into public.devolucoes_de_caucao (organizacao_id, contrato_id, data, valor, nota)
  values (k.organizacao_id, k.id, dia, (devolucao ->> 'valor')::numeric, escrita)
  returning id into novo;
  return novo;
end;
$$;

create function privado.desfazer_devolucao(qual text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.devolucoes_de_caucao;
begin
  select * into d from public.devolucoes_de_caucao x where x.id = qual and x.desfeita_em is null for update;
  if not found or not (d.organizacao_id in (select privado.minhas_organizacoes()) or privado.e_superadmin()) then
    raise exception 'Esta devolução não existe.' using errcode = 'P0001';
  end if;
  update public.devolucoes_de_caucao set desfeita_em = now(), desfeita_por = auth.uid() where id = d.id;
end;
$$;

-- --- O que a API chama -------------------------------------------------------------------------------------------

revoke execute on function privado.registar_caucao_recebida(text, date) from public, anon;
revoke execute on function privado.registar_saida(jsonb) from public, anon;
revoke execute on function privado.desfazer_saida(text) from public, anon;
revoke execute on function privado.liquidar_caucao(jsonb) from public, anon;
revoke execute on function privado.desfazer_liquidacao(text) from public, anon;
revoke execute on function privado.mudar_congelado(text, jsonb) from public, anon;
revoke execute on function privado.registar_devolucao(jsonb) from public, anon;
revoke execute on function privado.desfazer_devolucao(text) from public, anon;
grant execute on function privado.registar_caucao_recebida(text, date) to authenticated;
grant execute on function privado.registar_saida(jsonb) to authenticated;
grant execute on function privado.desfazer_saida(text) to authenticated;
grant execute on function privado.liquidar_caucao(jsonb) to authenticated;
grant execute on function privado.desfazer_liquidacao(text) to authenticated;
grant execute on function privado.mudar_congelado(text, jsonb) to authenticated;
grant execute on function privado.registar_devolucao(jsonb) to authenticated;
grant execute on function privado.desfazer_devolucao(text) to authenticated;

create function public.registar_caucao_recebida(qual text, dia date)
returns void language sql security invoker set search_path = ''
as $$ select privado.registar_caucao_recebida(qual, dia); $$;
create function public.registar_saida(saida jsonb)
returns text language sql security invoker set search_path = ''
as $$ select privado.registar_saida(saida); $$;
create function public.desfazer_saida(qual text)
returns void language sql security invoker set search_path = ''
as $$ select privado.desfazer_saida(qual); $$;
create function public.liquidar_caucao(liquidacao jsonb)
returns text language sql security invoker set search_path = ''
as $$ select privado.liquidar_caucao(liquidacao); $$;
create function public.desfazer_liquidacao(qual text)
returns void language sql security invoker set search_path = ''
as $$ select privado.desfazer_liquidacao(qual); $$;
create function public.mudar_congelado(qual text, mudanca jsonb)
returns void language sql security invoker set search_path = ''
as $$ select privado.mudar_congelado(qual, mudanca); $$;
create function public.registar_devolucao(devolucao jsonb)
returns text language sql security invoker set search_path = ''
as $$ select privado.registar_devolucao(devolucao); $$;
create function public.desfazer_devolucao(qual text)
returns void language sql security invoker set search_path = ''
as $$ select privado.desfazer_devolucao(qual); $$;

revoke execute on function public.registar_caucao_recebida(text, date) from public, anon;
revoke execute on function public.registar_saida(jsonb) from public, anon;
revoke execute on function public.desfazer_saida(text) from public, anon;
revoke execute on function public.liquidar_caucao(jsonb) from public, anon;
revoke execute on function public.desfazer_liquidacao(text) from public, anon;
revoke execute on function public.mudar_congelado(text, jsonb) from public, anon;
revoke execute on function public.registar_devolucao(jsonb) from public, anon;
revoke execute on function public.desfazer_devolucao(text) from public, anon;
grant execute on function public.registar_caucao_recebida(text, date) to authenticated;
grant execute on function public.registar_saida(jsonb) to authenticated;
grant execute on function public.desfazer_saida(text) to authenticated;
grant execute on function public.liquidar_caucao(jsonb) to authenticated;
grant execute on function public.desfazer_liquidacao(text) to authenticated;
grant execute on function public.mudar_congelado(text, jsonb) to authenticated;
grant execute on function public.registar_devolucao(jsonb) to authenticated;
grant execute on function public.desfazer_devolucao(text) to authenticated;
