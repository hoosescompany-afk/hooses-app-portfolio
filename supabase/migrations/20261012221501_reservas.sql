-- Fase 4 da passagem ao servidor, segunda parte: as reservas dos espaços comuns, os
-- fechos da gestão e quem mora na casa.
-- Caderno docs/cadernos/2026-10-12-servidor.md, secções B e C.
--
-- As horas guardam-se com o fuso (timestamptz), a partir da hora de Lisboa que a app
-- escreve ("AAAA-MM-DDTHH:MM"): é assim que a duração de uma reserva no fim de semana
-- em que a hora muda dá as mesmas contas que a app faz. As regras de marcar repetem as
-- de src/dados/zonas.ts (recusaDaReserva), com as mesmas palavras, numa função da base:
-- o residente não marca por outro caminho.

alter table public.zonas add constraint zonas_id_organizacao unique (id, organizacao_id);

create function privado.de_lisboa(local text)
returns timestamptz
language sql
stable
set search_path = ''
as $$ select (local::timestamp at time zone 'Europe/Lisbon'); $$;

-- "07:30" → 450; "24:00" → 1440.
create function privado.minutos_do_dia(hhmm text)
returns integer
language sql
immutable
set search_path = ''
as $$ select case when hhmm is null then null else split_part(hhmm, ':', 1)::int * 60 + split_part(hhmm, ':', 2)::int end; $$;

-- --- As tabelas ----------------------------------------------------------------------------

create table public.reservas (
  id text primary key,
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  zona_id text not null,
  inquilino_id text not null,
  inicio timestamptz not null,
  fim timestamptz not null check (fim > inicio),
  minutos integer not null check (minutos between 1 and 2880),
  criada_em timestamptz not null default now(),
  -- Cancelada por um fecho: { fechoId, motivo, de, ate, autor, canceladaEm }. Fica, para
  -- o residente ser avisado e o limite do quarto deixar de a contar.
  cancelamento jsonb,
  foreign key (zona_id, organizacao_id) references public.zonas (id, organizacao_id) on delete cascade,
  foreign key (inquilino_id, organizacao_id) references public.inquilinos (id, organizacao_id) on delete cascade,
  constraint reservas_sem_sobreposicao
    exclude using gist (zona_id with =, tstzrange(inicio, fim) with &&) where (cancelamento is null)
);
create index reservas_organizacao on public.reservas (organizacao_id);
create index reservas_zona on public.reservas (zona_id, organizacao_id);
create index reservas_inquilino on public.reservas (inquilino_id, organizacao_id);

create table public.fechos (
  id text primary key,
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  casa_id text not null,
  zona_ids text[] not null check (cardinality(zona_ids) > 0),
  inicio timestamptz not null,
  fim timestamptz not null check (fim > inicio),
  motivo text not null check (char_length(btrim(motivo)) between 1 and 120),
  -- Quem fechou, pelo nome de quem estava na sessão, e quando ("AAAA-MM-DDTHH:MM").
  autor text not null,
  criado_em text not null,
  criado_por uuid default auth.uid() references auth.users (id) on delete set null,
  foreign key (casa_id, organizacao_id) references public.casas (id, organizacao_id) on delete cascade
);
create index fechos_organizacao on public.fechos (organizacao_id);
create index fechos_casa on public.fechos (casa_id, organizacao_id);
create index fechos_criado_por on public.fechos (criado_por);

-- Os espaços das casas onde a pessoa tem contrato: os que vê marcados.
create function privado.zonas_onde_moro()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select z.id from public.zonas z where z.casa_id in (select privado.casas_onde_moro());
$$;
revoke execute on function privado.zonas_onde_moro() from public;
grant execute on function privado.zonas_onde_moro() to authenticated;

alter table public.reservas enable row level security;
alter table public.fechos enable row level security;

create policy "A gestão e quem mora na casa leem as reservas"
  on public.reservas for select to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin())
    or zona_id in (select privado.zonas_onde_moro()));
create policy "A gestão e quem mora na casa leem os fechos"
  on public.fechos for select to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin())
    or casa_id in (select privado.casas_onde_moro()));
-- Escreve-se só pelas funções de baixo.
revoke insert, update, delete on public.reservas from anon, authenticated;
revoke insert, update, delete on public.fechos from anon, authenticated;

-- --- Marcar e desmarcar -----------------------------------------------------------------------

create function privado.marcar_reserva(reserva jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  quem text := reserva ->> 'inquilino_id';
  z public.zonas;
  duracao integer := (reserva ->> 'minutos')::integer;
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  hora_local timestamp := (reserva ->> 'inicio')::timestamp;
  dia date := (reserva ->> 'inicio')::timestamp::date;
  comeca timestamptz := privado.de_lisboa(reserva ->> 'inicio');
  acaba timestamptz;
  quarto text;
  abre integer;
  fecha integer;
  passo integer;
  minuto integer;
  usos integer;
  antecedencia integer;
begin
  if quem is null or not privado.pode_agir_como(quem) then
    raise exception 'Só o próprio residente marca uma reserva.' using errcode = 'P0001';
  end if;
  select * into z from public.zonas x where x.id = reserva ->> 'zona_id';
  if not found then
    raise exception 'Esse espaço já não existe.' using errcode = 'P0001';
  end if;
  if not z.reservavel then
    raise exception '% não se reserva.', z.nome using errcode = 'P0001';
  end if;
  if duracao is null or not (duracao = any (z.blocos)) then
    raise exception '% não se marca por esse tempo.', z.nome using errcode = 'P0001';
  end if;
  select k.unidade_id into quarto
  from public.contrato_titulares t
  join public.contratos k on k.id = t.contrato_id
  join public.unidades u on u.id = k.unidade_id and u.organizacao_id = k.organizacao_id
  where t.inquilino_id = quem and u.casa_id = z.casa_id and k.inicio <= hoje and k.fim >= hoje
  limit 1;
  if not found then
    raise exception 'Só quem mora na casa marca os espaços dela.' using errcode = 'P0001';
  end if;
  acaba := comeca + make_interval(mins => duracao);
  antecedencia := coalesce(z.antecedencia_maxima, 7);
  if dia < hoje then
    raise exception 'Esse dia já passou.' using errcode = 'P0001';
  end if;
  if dia > hoje + antecedencia then
    raise exception 'Marca-se com até % % de antecedência, até %.', antecedencia,
      case when antecedencia = 1 then 'dia' else 'dias' end, to_char(hoje + antecedencia, 'DD/MM')
      using errcode = 'P0001';
  end if;
  if z.limite is not null then
    select count(*) into usos
    from public.reservas r
    where r.zona_id = z.id and r.cancelamento is null
      and r.inquilino_id in (
        select t.inquilino_id from public.contrato_titulares t
        join public.contratos k on k.id = t.contrato_id
        where k.unidade_id = quarto and k.inicio <= dia and k.fim >= dia
      )
      and case when z.limite ->> 'por' = 'dia'
        then (r.inicio at time zone 'Europe/Lisbon')::date = dia
        else date_trunc('week', r.inicio at time zone 'Europe/Lisbon') = date_trunc('week', hora_local) end;
    if usos >= (z.limite ->> 'vezes')::integer then
      raise exception 'Esse quarto já chegou ao limite deste espaço.' using errcode = 'P0001';
    end if;
  end if;
  abre := coalesce(privado.minutos_do_dia(z.abre), 420);
  fecha := coalesce(privado.minutos_do_dia(z.fecha), 1380);
  passo := coalesce(z.passo, least(30, (select min(b) from unnest(z.blocos) as b)));
  minuto := extract(hour from hora_local)::integer * 60 + extract(minute from hora_local)::integer;
  if minuto < abre or (minuto - abre) % passo <> 0
    or (case when duracao >= 1440 then minuto >= fecha else minuto + duracao > fecha end) then
    raise exception '% não começa reservas a essa hora.', z.nome using errcode = 'P0001';
  end if;
  if comeca < now() then
    raise exception 'Essa hora já passou.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.fechos f
    where z.id = any (f.zona_ids) and tstzrange(f.inicio, f.fim) && tstzrange(comeca, acaba)
  ) then
    raise exception 'Essa hora está fechada pela gestão.' using errcode = 'P0001';
  end if;
  begin
    insert into public.reservas (id, organizacao_id, zona_id, inquilino_id, inicio, fim, minutos)
    values (reserva ->> 'id', z.organizacao_id, z.id, quem, comeca, acaba, duracao);
  exception when exclusion_violation then
    raise exception 'Essa hora já está reservada.' using errcode = 'P0001';
  end;
end;
$$;

-- Desmarcar: a própria pessoa, enquanto a reserva não acabou.
create function privado.desmarcar_reserva(qual text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.reservas;
begin
  select * into r from public.reservas x where x.id = qual;
  if not found then
    return;
  end if;
  if not privado.pode_agir_como(r.inquilino_id) then
    raise exception 'Só quem marcou desmarca uma reserva.' using errcode = 'P0001';
  end if;
  if r.fim <= now() then
    raise exception 'Essa reserva já acabou.' using errcode = 'P0001';
  end if;
  delete from public.reservas x where x.id = qual;
end;
$$;

-- --- Os fechos da gestão --------------------------------------------------------------------

-- Fechar: os espaços que se reservam numa casa da organização, e cancelar, na mesma
-- operação, as reservas que ainda não acabaram nesse período — nenhuma entra entre as
-- duas. Devolve quantas cancelou.
create function privado.fechar_espacos(fecho jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.casas;
  espacos text[] := array(select jsonb_array_elements_text(coalesce(fecho -> 'zona_ids', '[]'::jsonb)));
  comeca timestamptz := privado.de_lisboa(fecho ->> 'inicio');
  acaba timestamptz := privado.de_lisboa(fecho ->> 'fim');
  porque text := btrim(coalesce(fecho ->> 'motivo', ''));
  canceladas integer;
begin
  select * into c from public.casas x where x.id = fecho ->> 'casa_id';
  if not found or not (c.organizacao_id in (select privado.minhas_organizacoes()) or privado.e_superadmin()) then
    raise exception 'Só a gestão da casa fecha os espaços dela.' using errcode = 'P0001';
  end if;
  if cardinality(espacos) = 0 or exists (
    select 1 from unnest(espacos) as e
    where not exists (select 1 from public.zonas z where z.id = e and z.casa_id = c.id and z.reservavel)
  ) then
    raise exception 'Escolha os espaços que fecham, todos desta casa e dos que se reservam.' using errcode = 'P0001';
  end if;
  if acaba <= comeca then
    raise exception 'O fim tem de ser depois do início.' using errcode = 'P0001';
  end if;
  if acaba <= now() then
    raise exception 'Esse período já passou.' using errcode = 'P0001';
  end if;
  if char_length(porque) not between 1 and 120 then
    raise exception 'Escreva o motivo, até 120 caracteres.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.fechos f
    where f.zona_ids && espacos and tstzrange(f.inicio, f.fim) && tstzrange(comeca, acaba)
  ) then
    raise exception 'Um destes espaços já está fechado nesse período.' using errcode = 'P0001';
  end if;
  insert into public.fechos (id, organizacao_id, casa_id, zona_ids, inicio, fim, motivo, autor, criado_em)
  values (fecho ->> 'id', c.organizacao_id, c.id, espacos, comeca, acaba, porque,
    coalesce(nullif(btrim(fecho ->> 'autor'), ''), 'A gestão'), fecho ->> 'criado_em');
  update public.reservas r set cancelamento = jsonb_build_object(
    'fechoId', fecho ->> 'id', 'motivo', porque, 'de', fecho ->> 'inicio', 'ate', fecho ->> 'fim',
    'autor', coalesce(nullif(btrim(fecho ->> 'autor'), ''), 'A gestão'), 'canceladaEm', fecho ->> 'criado_em')
  where r.zona_id = any (espacos) and r.cancelamento is null and r.fim > now()
    and tstzrange(r.inicio, r.fim) && tstzrange(comeca, acaba);
  get diagnostics canceladas = row_count;
  return canceladas;
end;
$$;

-- Reabrir: um fecho que ainda não começou apaga-se; um que já começou acaba agora. As
-- reservas que cancelou não voltam. Devolve se se apagou.
create function privado.reabrir_fecho(qual text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  f public.fechos;
  agora timestamptz := date_trunc('minute', now());
begin
  select * into f from public.fechos x where x.id = qual;
  if not found then
    raise exception 'Esse fecho já não existe: alguém o reabriu entretanto.' using errcode = 'P0001';
  end if;
  if not (f.organizacao_id in (select privado.minhas_organizacoes()) or privado.e_superadmin()) then
    raise exception 'Só a gestão da casa reabre os espaços dela.' using errcode = 'P0001';
  end if;
  if f.fim <= now() then
    raise exception 'Esse fecho já acabou.' using errcode = 'P0001';
  end if;
  if agora <= f.inicio then
    delete from public.fechos x where x.id = qual;
    return true;
  end if;
  update public.fechos x set fim = agora where x.id = qual;
  return false;
end;
$$;

-- --- Quem mora na casa ------------------------------------------------------------------------
-- O que um residente sabe dos vizinhos: os contratos da casa onde mora (as datas e o
-- quarto, para saber quem lá está e de que quarto) e, de quem os assina, o nome próprio
-- e a fotografia. Nada de rendas, contactos nem documentos.
create function privado.vizinhos()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'contrato_id', k.id, 'unidade_id', k.unidade_id, 'inicio', k.inicio, 'fim', k.fim,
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
  where u.casa_id in (select privado.casas_onde_moro());
$$;

revoke execute on function privado.marcar_reserva(jsonb) from public, anon;
revoke execute on function privado.desmarcar_reserva(text) from public, anon;
revoke execute on function privado.fechar_espacos(jsonb) from public, anon;
revoke execute on function privado.reabrir_fecho(text) from public, anon;
revoke execute on function privado.vizinhos() from public, anon;
grant execute on function privado.marcar_reserva(jsonb) to authenticated;
grant execute on function privado.desmarcar_reserva(text) to authenticated;
grant execute on function privado.fechar_espacos(jsonb) to authenticated;
grant execute on function privado.reabrir_fecho(text) to authenticated;
grant execute on function privado.vizinhos() to authenticated;

-- As portas do esquema público, com as permissões de quem chama.
create function public.marcar_reserva(reserva jsonb)
returns void language sql security invoker set search_path = ''
as $$ select privado.marcar_reserva(reserva); $$;
create function public.desmarcar_reserva(qual text)
returns void language sql security invoker set search_path = ''
as $$ select privado.desmarcar_reserva(qual); $$;
create function public.fechar_espacos(fecho jsonb)
returns integer language sql security invoker set search_path = ''
as $$ select privado.fechar_espacos(fecho); $$;
create function public.reabrir_fecho(qual text)
returns boolean language sql security invoker set search_path = ''
as $$ select privado.reabrir_fecho(qual); $$;
create function public.vizinhos()
returns jsonb language sql stable security invoker set search_path = ''
as $$ select privado.vizinhos(); $$;
revoke execute on function public.marcar_reserva(jsonb) from public, anon;
revoke execute on function public.desmarcar_reserva(text) from public, anon;
revoke execute on function public.fechar_espacos(jsonb) from public, anon;
revoke execute on function public.reabrir_fecho(text) from public, anon;
revoke execute on function public.vizinhos() from public, anon;
grant execute on function public.marcar_reserva(jsonb) to authenticated;
grant execute on function public.desmarcar_reserva(text) to authenticated;
grant execute on function public.fechar_espacos(jsonb) to authenticated;
grant execute on function public.reabrir_fecho(text) to authenticated;
grant execute on function public.vizinhos() to authenticated;

alter publication supabase_realtime add table public.reservas, public.fechos;
