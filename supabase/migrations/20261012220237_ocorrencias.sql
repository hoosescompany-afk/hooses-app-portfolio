-- Fase 4 da passagem ao servidor, primeira parte: as ocorrências (os problemas e as
-- sugestões que os residentes levantam) e as fotografias delas.
-- Caderno docs/cadernos/2026-10-12-servidor.md, secções B e C.
--
-- **O anonimato é da base, e não da página.** Uma ocorrência anónima não guarda o
-- autor na sua linha: guarda-o à parte, em ocorrencias_anonimas, que só o próprio
-- autor lê. A gestão lê a ocorrência inteira e não tem como saber quem a escreveu.

-- --- Quem pode agir como um inquilino ------------------------------------------------
-- O próprio, com a sua conta; e, só na organização de demonstração, a gestão dela e o
-- super admin, que é o que o "Ver a app como" faz quando marca ou escreve pelo
-- residente. Fora da demonstração, ninguém escreve em nome de outra pessoa.
create function privado.pode_agir_como(inquilino text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.inquilinos i
    where i.id = inquilino and (
      i.user_id = (select auth.uid())
      or exists (
        select 1 from public.organizacoes o
        where o.id = i.organizacao_id and o.demonstracao
          and (o.id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()))
      )
    )
  );
$$;
revoke execute on function privado.pode_agir_como(text) from public;
grant execute on function privado.pode_agir_como(text) to authenticated;

-- --- As tabelas ---------------------------------------------------------------------------

create table public.ocorrencias (
  id text primary key,
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  casa_id text not null,
  -- O inquilino que a escreveu; vazio numa anónima, cujo autor está em ocorrencias_anonimas.
  autor_id text,
  tipo text not null check (tipo in ('problema', 'sugestao')),
  -- O id de um espaço, ou "quarto", "casa" ou "gestao".
  onde text not null check (char_length(onde) between 1 and 60),
  assunto text not null check (char_length(assunto) between 1 and 200),
  descricao text not null check (char_length(descricao) between 1 and 5000),
  criada text not null,
  editada text,
  estado text not null default 'recebida' check (estado in ('recebida', 'emCurso', 'concluida', 'semSeguimento')),
  urgencia text check (urgencia in ('podeEsperar', 'incomoda', 'urgente')),
  anonima boolean not null default false,
  -- As fotografias: [{ caminho, nome, bytes }], no contentor "ocorrencias".
  fotos jsonb not null default '[]'::jsonb check (jsonb_typeof(fotos) = 'array'),
  -- A resposta da gestão: { autor, texto, data }.
  resposta jsonb,
  unique (id, organizacao_id),
  check (anonima = (autor_id is null)),
  foreign key (casa_id, organizacao_id) references public.casas (id, organizacao_id) on delete cascade,
  foreign key (autor_id, organizacao_id) references public.inquilinos (id, organizacao_id) on delete cascade
);
create index ocorrencias_organizacao on public.ocorrencias (organizacao_id);
create index ocorrencias_casa on public.ocorrencias (casa_id, organizacao_id);
create index ocorrencias_autor on public.ocorrencias (autor_id, organizacao_id);

create table public.ocorrencias_anonimas (
  ocorrencia_id text primary key,
  organizacao_id text not null,
  autor_id text not null,
  foreign key (ocorrencia_id, organizacao_id) references public.ocorrencias (id, organizacao_id) on delete cascade,
  foreign key (autor_id, organizacao_id) references public.inquilinos (id, organizacao_id) on delete cascade
);
create index ocorrencias_anonimas_organizacao on public.ocorrencias_anonimas (organizacao_id);
create index ocorrencias_anonimas_autor on public.ocorrencias_anonimas (autor_id, organizacao_id);

-- As ocorrências de quem está na sessão, as assinadas e as anónimas: as que pode ler,
-- corrigir e apagar, e cujas fotografias abre.
create function privado.minhas_ocorrencias()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select o.id from public.ocorrencias o where o.autor_id in (select privado.inquilinos_que_sou())
  union
  select a.ocorrencia_id from public.ocorrencias_anonimas a where a.autor_id in (select privado.inquilinos_que_sou());
$$;
revoke execute on function privado.minhas_ocorrencias() from public;
grant execute on function privado.minhas_ocorrencias() to authenticated;

-- --- Quem lê e quem escreve ---------------------------------------------------------------
-- Ler: a gestão da organização, e o autor as suas. Escrever: o residente pelas funções de
-- baixo; a gestão só muda o estado e a resposta, e mais nenhuma coluna.

alter table public.ocorrencias enable row level security;
alter table public.ocorrencias_anonimas enable row level security;

create policy "A gestão e o autor leem as ocorrências"
  on public.ocorrencias for select to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin())
    or id in (select privado.minhas_ocorrencias()));
create policy "A gestão responde às ocorrências"
  on public.ocorrencias for update to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()))
  with check (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));

revoke insert, update, delete on public.ocorrencias from anon, authenticated;
grant update (estado, resposta) on public.ocorrencias to authenticated;
revoke insert, update, delete on public.ocorrencias_anonimas from anon, authenticated;

create policy "Só o autor sabe que escreveu uma anónima"
  on public.ocorrencias_anonimas for select to authenticated
  using (autor_id in (select privado.inquilinos_que_sou()));

-- --- O que o residente faz -------------------------------------------------------------------

-- Os campos que o residente escreve, conferidos como a folha os confere.
create function privado.conferir_ocorrencia(o jsonb)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if coalesce(o ->> 'tipo', '') not in ('problema', 'sugestao') then
    raise exception 'O tipo da ocorrência não se percebeu.' using errcode = 'P0001';
  end if;
  if nullif(btrim(coalesce(o ->> 'assunto', '')), '') is null or nullif(btrim(coalesce(o ->> 'descricao', '')), '') is null
    or nullif(btrim(coalesce(o ->> 'onde', '')), '') is null then
    raise exception 'Falta o sítio, o assunto ou a descrição.' using errcode = 'P0001';
  end if;
  if o ->> 'tipo' = 'problema' and coalesce(o ->> 'urgencia', '') not in ('podeEsperar', 'incomoda', 'urgente') then
    raise exception 'Falta dizer a urgência do problema.' using errcode = 'P0001';
  end if;
  if jsonb_typeof(coalesce(o -> 'fotos', '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(o -> 'fotos', '[]'::jsonb)) > 3 then
    raise exception 'Uma ocorrência leva no máximo três fotografias.' using errcode = 'P0001';
  end if;
end;
$$;
revoke execute on function privado.conferir_ocorrencia(jsonb) from public;

-- Levantar: o autor é quem está na sessão (ou, na demonstração, o residente que a
-- gestão está a ver), e a casa é uma onde ele tem contrato.
create function public.levantar_ocorrencia(ocorrencia jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  autor text := ocorrencia ->> 'autor_id';
  casa public.casas;
  sem_nome boolean := coalesce((ocorrencia ->> 'anonima')::boolean, false);
begin
  if autor is null or not privado.pode_agir_como(autor) then
    raise exception 'Só o próprio residente levanta uma ocorrência.' using errcode = 'P0001';
  end if;
  select c.* into casa from public.casas c
  join public.inquilinos i on i.organizacao_id = c.organizacao_id and i.id = autor
  where c.id = ocorrencia ->> 'casa_id'
    and exists (
      select 1 from public.contrato_titulares t
      join public.contratos k on k.id = t.contrato_id
      join public.unidades u on u.id = k.unidade_id and u.organizacao_id = k.organizacao_id
      where t.inquilino_id = autor and u.casa_id = c.id
    );
  if not found then
    raise exception 'Esta casa não é a de quem escreve.' using errcode = 'P0001';
  end if;
  perform privado.conferir_ocorrencia(ocorrencia);
  insert into public.ocorrencias (
    id, organizacao_id, casa_id, autor_id, tipo, onde, assunto, descricao, criada, estado, urgencia, anonima, fotos
  ) values (
    ocorrencia ->> 'id', casa.organizacao_id, casa.id, case when sem_nome then null else autor end,
    ocorrencia ->> 'tipo', ocorrencia ->> 'onde', btrim(ocorrencia ->> 'assunto'), btrim(ocorrencia ->> 'descricao'),
    ocorrencia ->> 'criada', 'recebida',
    case when ocorrencia ->> 'tipo' = 'problema' then ocorrencia ->> 'urgencia' end,
    sem_nome, coalesce(ocorrencia -> 'fotos', '[]'::jsonb)
  );
  if sem_nome then
    insert into public.ocorrencias_anonimas (ocorrencia_id, organizacao_id, autor_id)
    values (ocorrencia ->> 'id', casa.organizacao_id, autor);
  end if;
end;
$$;

-- O autor de uma ocorrência, quem quer que a esteja a mexer: o da linha, ou o
-- guardado à parte numa anónima.
create function privado.autor_da_ocorrencia(qual text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select o.autor_id from public.ocorrencias o where o.id = qual),
    (select a.autor_id from public.ocorrencias_anonimas a where a.ocorrencia_id = qual)
  );
$$;
revoke execute on function privado.autor_da_ocorrencia(text) from public;

-- Corrigir: o texto, o sítio, a urgência, as fotografias e o anonimato, e só o autor.
-- O estado e a resposta são da gestão, e ficam.
create function public.corrigir_ocorrencia(ocorrencia jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  alvo text := ocorrencia ->> 'id';
  autor text := privado.autor_da_ocorrencia(alvo);
  sem_nome boolean := coalesce((ocorrencia ->> 'anonima')::boolean, false);
  org text;
begin
  if autor is null or not privado.pode_agir_como(autor) then
    raise exception 'Só quem a escreveu corrige uma ocorrência.' using errcode = 'P0001';
  end if;
  perform privado.conferir_ocorrencia(ocorrencia);
  select o.organizacao_id into org from public.ocorrencias o where o.id = alvo;
  delete from public.ocorrencias_anonimas a where a.ocorrencia_id = alvo;
  update public.ocorrencias set
    tipo = ocorrencia ->> 'tipo',
    onde = ocorrencia ->> 'onde',
    assunto = btrim(ocorrencia ->> 'assunto'),
    descricao = btrim(ocorrencia ->> 'descricao'),
    urgencia = case when ocorrencia ->> 'tipo' = 'problema' then ocorrencia ->> 'urgencia' end,
    fotos = coalesce(ocorrencia -> 'fotos', '[]'::jsonb),
    anonima = sem_nome,
    autor_id = case when sem_nome then null else autor end,
    editada = ocorrencia ->> 'editada'
  where id = alvo;
  if sem_nome then
    insert into public.ocorrencias_anonimas (ocorrencia_id, organizacao_id, autor_id) values (alvo, org, autor);
  end if;
end;
$$;

-- Eliminar: só o autor. As fotografias apagam-se do armazenamento pela app.
create function public.eliminar_ocorrencia(qual text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  autor text := privado.autor_da_ocorrencia(qual);
begin
  if autor is null or not privado.pode_agir_como(autor) then
    raise exception 'Só quem a escreveu elimina uma ocorrência.' using errcode = 'P0001';
  end if;
  delete from public.ocorrencias o where o.id = qual;
end;
$$;

revoke execute on function public.levantar_ocorrencia(jsonb) from public, anon;
revoke execute on function public.corrigir_ocorrencia(jsonb) from public, anon;
revoke execute on function public.eliminar_ocorrencia(text) from public, anon;
grant execute on function public.levantar_ocorrencia(jsonb) to authenticated;
grant execute on function public.corrigir_ocorrencia(jsonb) to authenticated;
grant execute on function public.eliminar_ocorrencia(text) to authenticated;

-- --- As fotografias -----------------------------------------------------------------------
-- No contentor privado "ocorrencias", em <organização>/<ocorrência>/<nome>. O residente
-- guarda-as na organização onde mora antes de levantar a ocorrência, e lê e apaga as das
-- suas; a gestão lê as da organização.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ocorrencias', 'ocorrencias', false, 10485760, array['image/*'])
on conflict (id) do nothing;

create policy "A gestão e o autor leem as fotografias das ocorrências"
  on storage.objects for select to authenticated
  using (bucket_id = 'ocorrencias' and (
    (storage.foldername(name))[1] in (select privado.minhas_organizacoes()) or (select privado.e_superadmin())
    or (storage.foldername(name))[2] in (select privado.minhas_ocorrencias())));
create policy "O residente guarda fotografias das ocorrências"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'ocorrencias' and (
    (storage.foldername(name))[1] in (select privado.organizacoes_onde_moro())
    or (storage.foldername(name))[1] in (select privado.minhas_organizacoes()) or (select privado.e_superadmin())));
create policy "O autor e a gestão apagam fotografias das ocorrências"
  on storage.objects for delete to authenticated
  using (bucket_id = 'ocorrencias' and (
    (storage.foldername(name))[1] in (select privado.minhas_organizacoes()) or (select privado.e_superadmin())
    or (storage.foldername(name))[2] in (select privado.minhas_ocorrencias())));

-- --- Avisos de mudança ---------------------------------------------------------------------
alter publication supabase_realtime add table public.ocorrencias, public.ocorrencias_anonimas;
