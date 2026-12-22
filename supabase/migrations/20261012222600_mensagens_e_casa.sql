-- Fase 4 da passagem ao servidor, terceira parte: as mensagens (o grupo da casa e as
-- conversas directas, com os anexos), os avisos, os códigos de acesso e as instruções.
-- Caderno docs/cadernos/2026-10-12-servidor.md, secções B e C.

-- --- Quem mora onde, hoje -----------------------------------------------------------------

-- As casas e as unidades onde a pessoa tem um contrato em vigor hoje (hora de Lisboa):
-- é só a estes que um código de acesso se mostra.
create function privado.unidades_onde_moro_hoje()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select k.unidade_id from public.contratos k
  where k.id in (select privado.contratos_que_tenho())
    and k.inicio <= (now() at time zone 'Europe/Lisbon')::date
    and k.fim >= (now() at time zone 'Europe/Lisbon')::date;
$$;

create function privado.casas_onde_moro_hoje()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select u.casa_id from public.unidades u where u.id in (select privado.unidades_onde_moro_hoje());
$$;

revoke execute on function privado.unidades_onde_moro_hoje() from public;
revoke execute on function privado.casas_onde_moro_hoje() from public;
grant execute on function privado.unidades_onde_moro_hoje() to authenticated;
grant execute on function privado.casas_onde_moro_hoje() to authenticated;

-- --- As mensagens ----------------------------------------------------------------------------

create table public.mensagens (
  id text primary key,
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  casa_id text not null,
  -- O inquilino que escreveu, ou "gestao".
  autor_id text not null,
  -- O destinatário de uma directa (um inquilino, ou "gestao"); vazio no grupo.
  para text,
  texto text check (char_length(texto) <= 4000),
  -- Os anexos: [{ tipo, nome, caminho | url, segundos?, bytes? }].
  anexos jsonb not null default '[]'::jsonb check (jsonb_typeof(anexos) = 'array'),
  enviada timestamptz not null default now(),
  escrita_por uuid default auth.uid() references auth.users (id) on delete set null,
  check (texto is not null or jsonb_array_length(anexos) > 0),
  foreign key (casa_id, organizacao_id) references public.casas (id, organizacao_id) on delete cascade
);
create index mensagens_organizacao on public.mensagens (organizacao_id);
create index mensagens_casa on public.mensagens (casa_id, organizacao_id);
create index mensagens_escrita_por on public.mensagens (escrita_por);

alter table public.mensagens enable row level security;

-- A gestão lê o grupo e o que é com ela; uma directa entre dois inquilinos é deles.
-- O residente lê o grupo da casa dentro das datas de um contrato seu lá, o que ele
-- próprio escreveu, e as directas em que é uma das pontas.
create policy "Quem está na conversa lê as mensagens"
  on public.mensagens for select to authenticated
  using (
    ((organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()))
      and (para is null or para = 'gestao' or autor_id = 'gestao'))
    or autor_id in (select privado.inquilinos_que_sou())
    or para in (select privado.inquilinos_que_sou())
    or (para is null and exists (
      select 1 from public.contratos k
      join public.unidades u on u.id = k.unidade_id and u.organizacao_id = k.organizacao_id
      where k.id in (select privado.contratos_que_tenho()) and u.casa_id = mensagens.casa_id
        and (mensagens.enviada at time zone 'Europe/Lisbon')::date between k.inicio and k.fim
    ))
  );
revoke insert, update, delete on public.mensagens from anon, authenticated;

-- As mensagens que quem está na sessão pode ler, pelas regras de cima: as dos anexos
-- que abre. Corre com as permissões de quem chama, e por isso a regra é a mesma.
create function privado.mensagens_que_vejo()
returns setof text
language sql
stable
security invoker
set search_path = ''
as $$ select m.id from public.mensagens m; $$;
revoke execute on function privado.mensagens_que_vejo() from public;
grant execute on function privado.mensagens_que_vejo() to authenticated;

-- Escrever: quem escreve é quem está na sessão (ou, na demonstração, o residente que a
-- gestão está a ver). No grupo, só quem mora lá hoje; numa directa, quem mora lá hoje
-- fala com quem mora lá hoje, e quem já saiu ou ainda não entrou fala só com a gestão.
create function privado.enviar_mensagem(mensagem jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  quem text := mensagem ->> 'autor_id';
  destino text := nullif(mensagem ->> 'para', '');
  casa public.casas;
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  mora_hoje boolean;
begin
  if quem is null or quem = 'gestao' or not privado.pode_agir_como(quem) then
    raise exception 'Só o próprio residente escreve em seu nome.' using errcode = 'P0001';
  end if;
  select c.* into casa from public.casas c where c.id = mensagem ->> 'casa_id';
  if not found then
    raise exception 'Esta casa já não existe.' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public.contrato_titulares t
    join public.contratos k on k.id = t.contrato_id
    join public.unidades u on u.id = k.unidade_id and u.organizacao_id = k.organizacao_id
    where t.inquilino_id = quem and u.casa_id = casa.id
  ) then
    raise exception 'Esta casa não é a de quem escreve.' using errcode = 'P0001';
  end if;
  select exists (
    select 1 from public.contrato_titulares t
    join public.contratos k on k.id = t.contrato_id
    join public.unidades u on u.id = k.unidade_id and u.organizacao_id = k.organizacao_id
    where t.inquilino_id = quem and u.casa_id = casa.id and k.inicio <= hoje and k.fim >= hoje
  ) into mora_hoje;
  if destino is null and not mora_hoje then
    raise exception 'Só quem mora na casa escreve no grupo dela.' using errcode = 'P0001';
  end if;
  if destino is not null and destino <> 'gestao' then
    if not mora_hoje or not exists (
      select 1 from public.contrato_titulares t
      join public.contratos k on k.id = t.contrato_id
      join public.unidades u on u.id = k.unidade_id and u.organizacao_id = k.organizacao_id
      where t.inquilino_id = destino and u.casa_id = casa.id and k.inicio <= hoje and k.fim >= hoje
    ) then
      raise exception 'Só se fala à parte com quem mora na casa hoje.' using errcode = 'P0001';
    end if;
  end if;
  if nullif(btrim(coalesce(mensagem ->> 'texto', '')), '') is null
    and jsonb_array_length(coalesce(mensagem -> 'anexos', '[]'::jsonb)) = 0 then
    raise exception 'A mensagem está vazia.' using errcode = 'P0001';
  end if;
  insert into public.mensagens (id, organizacao_id, casa_id, autor_id, para, texto, anexos)
  values (mensagem ->> 'id', casa.organizacao_id, casa.id, quem, destino,
    nullif(btrim(coalesce(mensagem ->> 'texto', '')), ''), coalesce(mensagem -> 'anexos', '[]'::jsonb));
end;
$$;
revoke execute on function privado.enviar_mensagem(jsonb) from public, anon;
grant execute on function privado.enviar_mensagem(jsonb) to authenticated;
create function public.enviar_mensagem(mensagem jsonb)
returns void language sql security invoker set search_path = ''
as $$ select privado.enviar_mensagem(mensagem); $$;
revoke execute on function public.enviar_mensagem(jsonb) from public, anon;
grant execute on function public.enviar_mensagem(jsonb) to authenticated;

-- Os anexos, no contentor privado "anexos", em <organização>/<mensagem>/<nome>: lê-os
-- quem lê a mensagem, e quem os guardou.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('anexos', 'anexos', false, 26214400, null)
on conflict (id) do nothing;

create policy "Quem lê a mensagem lê os anexos"
  on storage.objects for select to authenticated
  using (bucket_id = 'anexos' and (
    (storage.foldername(name))[2] in (select privado.mensagens_que_vejo())
    or owner_id = (select auth.uid())::text));
create policy "Quem mora na casa guarda anexos"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'anexos' and (
    (storage.foldername(name))[1] in (select privado.organizacoes_onde_moro())
    or (storage.foldername(name))[1] in (select privado.minhas_organizacoes()) or (select privado.e_superadmin())));
create policy "Quem guardou um anexo apaga-o"
  on storage.objects for delete to authenticated
  using (bucket_id = 'anexos' and owner_id = (select auth.uid())::text);

-- --- Os avisos, os códigos e as instruções -----------------------------------------------------
-- São da gestão, que os escreve (ainda sem ecrã: os da demonstração entram pelo
-- exemplo), e da casa, que os lê.

create table public.avisos (
  id text primary key,
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  casa_id text not null,
  titulo text not null check (char_length(btrim(titulo)) between 1 and 200),
  texto text not null check (char_length(texto) <= 4000),
  data date not null,
  autor text not null,
  foreign key (casa_id, organizacao_id) references public.casas (id, organizacao_id) on delete cascade
);
create index avisos_organizacao on public.avisos (organizacao_id);
create index avisos_casa on public.avisos (casa_id, organizacao_id);

create table public.codigos (
  id text primary key,
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  casa_id text not null,
  familia text not null check (familia in ('porta', 'cacifo', 'rede', 'servico')),
  nome text not null,
  -- Só nos que são de uma unidade; sem ela, é da casa.
  unidade_id text,
  -- [{ rotulo, valor, secreto }]
  campos jsonb not null default '[]'::jsonb check (jsonb_typeof(campos) = 'array'),
  nota text,
  atualizado date not null,
  foreign key (casa_id, organizacao_id) references public.casas (id, organizacao_id) on delete cascade,
  foreign key (unidade_id, organizacao_id) references public.unidades (id, organizacao_id) on delete cascade
);
create index codigos_organizacao on public.codigos (organizacao_id);
create index codigos_casa on public.codigos (casa_id, organizacao_id);
create index codigos_unidade on public.codigos (unidade_id, organizacao_id);

create table public.instrucoes (
  id text primary key,
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  casa_id text not null,
  titulo text not null,
  descricao text not null,
  -- O id de um espaço, ou "quarto" ou "casa".
  onde text not null,
  tipo text not null check (tipo in ('video', 'embutido', 'ligacao')),
  ficheiro jsonb,
  segundos integer,
  ligacao text,
  fonte text,
  proporcao numeric,
  autor text not null,
  publicada date not null,
  foreign key (casa_id, organizacao_id) references public.casas (id, organizacao_id) on delete cascade
);
create index instrucoes_organizacao on public.instrucoes (organizacao_id);
create index instrucoes_casa on public.instrucoes (casa_id, organizacao_id);

alter table public.avisos enable row level security;
alter table public.codigos enable row level security;
alter table public.instrucoes enable row level security;

-- Ler: a gestão, e quem tem contrato na casa (os códigos, só quem mora lá hoje, e os de
-- um quarto só esse quarto). Escrever: a gestão.
do $$
declare
  gestao constant text := '(organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()))';
  t record;
begin
  for t in select * from (values
    ('avisos', 'casa_id in (select privado.casas_onde_moro())'),
    ('codigos', 'casa_id in (select privado.casas_onde_moro_hoje()) and (unidade_id is null or unidade_id in (select privado.unidades_onde_moro_hoje()))'),
    ('instrucoes', 'casa_id in (select privado.casas_onde_moro())')
  ) as v(tabela, do_inquilino)
  loop
    execute format('create policy %I on public.%I for select to authenticated using (%s or (%s))',
      'A gestão e a casa leem ' || t.tabela, t.tabela, gestao, t.do_inquilino);
    execute format('create policy %I on public.%I for insert to authenticated with check %s',
      'A gestão cria ' || t.tabela, t.tabela, gestao);
    execute format('create policy %I on public.%I for update to authenticated using %s with check %s',
      'A gestão muda ' || t.tabela, t.tabela, gestao, gestao);
    execute format('create policy %I on public.%I for delete to authenticated using %s',
      'A gestão apaga ' || t.tabela, t.tabela, gestao);
  end loop;
end;
$$;

alter publication supabase_realtime add table public.mensagens, public.avisos, public.codigos, public.instrucoes;
