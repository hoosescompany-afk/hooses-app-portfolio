-- Fase 4 da passagem ao servidor, quarta parte: as fotografias das casas e dos quartos, e as
-- facturas dos consumos. Caderno docs/cadernos/2026-10-12-servidor.md, secções B e C.

-- --- As fotografias ----------------------------------------------------------------------------
-- De uma casa (unidade vazia) ou de uma unidade dela: um quarto, ou a casa arrendada inteira. A
-- imagem e a miniatura vão para o contentor privado "fotografias", em
-- <organização>/<fotografia>/<imagem|miniatura>.<webp|jpg>. Só a gestão as vê e as guarda: são
-- para mostrar o quarto a quem o vai arrendar e para lembrar como estava.

create table public.fotografias (
  id text primary key,
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  casa_id text not null,
  unidade_id text,
  nome text not null check (char_length(nome) <= 300),
  -- A primeira é a capa; "Tornar capa" dá-lhe uma ordem abaixo da mais pequena.
  ordem integer not null,
  caminho text not null,
  caminho_da_miniatura text not null,
  criada_em timestamptz not null default now(),
  guardada_por uuid default auth.uid() references auth.users (id) on delete set null,
  foreign key (casa_id, organizacao_id) references public.casas (id, organizacao_id) on delete cascade,
  foreign key (unidade_id, organizacao_id) references public.unidades (id, organizacao_id) on delete cascade
);
create index fotografias_organizacao on public.fotografias (organizacao_id);
create index fotografias_casa on public.fotografias (casa_id, organizacao_id);
create index fotografias_unidade on public.fotografias (unidade_id, organizacao_id);
create index fotografias_guardada_por on public.fotografias (guardada_por);

alter table public.fotografias enable row level security;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotografias', 'fotografias', false, 5242880, array['image/webp', 'image/jpeg'])
on conflict (id) do nothing;

create policy "A gestão vê as fotografias das casas"
  on storage.objects for select to authenticated
  using (bucket_id = 'fotografias' and (
    (storage.foldername(name))[1] in (select privado.minhas_organizacoes()) or (select privado.e_superadmin())));
create policy "A gestão guarda as fotografias das casas"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'fotografias' and (
    (storage.foldername(name))[1] in (select privado.minhas_organizacoes()) or (select privado.e_superadmin())));
create policy "A gestão apaga as fotografias das casas"
  on storage.objects for delete to authenticated
  using (bucket_id = 'fotografias' and (
    (storage.foldername(name))[1] in (select privado.minhas_organizacoes()) or (select privado.e_superadmin())));

-- --- As facturas -------------------------------------------------------------------------------
-- As da água, da luz e do gás de cada casa, arrumadas pelo fecho ("AAAA-MM") e apuradas pelo
-- período que cobrem. A gestão escreve-as (ainda sem ecrã: as da demonstração entram pelo
-- exemplo); lê-as também quem tem contrato na casa, que paga o excedente.

create table public.faturas (
  id text primary key,
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  casa_id text not null,
  mes text not null check (mes ~ '^[0-9]{4}-[0-9]{2}$'),
  inicio date not null,
  fim date not null check (fim >= inicio),
  abrange text[] not null check (cardinality(abrange) > 0 and abrange <@ array['agua', 'eletricidade', 'gas']),
  fornecedor text not null check (char_length(btrim(fornecedor)) between 1 and 200),
  valor numeric(10, 2) not null check (valor >= 0),
  carregada_em date not null default ((now() at time zone 'Europe/Lisbon')::date),
  -- { nome, url } de um ficheiro da app, ou { nome, caminho } quando a gestão as carregar.
  ficheiro jsonb not null check (jsonb_typeof(ficheiro) = 'object'),
  foreign key (casa_id, organizacao_id) references public.casas (id, organizacao_id) on delete cascade
);
create index faturas_organizacao on public.faturas (organizacao_id);
create index faturas_casa on public.faturas (casa_id, organizacao_id);

alter table public.faturas enable row level security;

-- Ler: a gestão, e nas facturas quem tem contrato na casa. Escrever: a gestão.
do $$
declare
  gestao constant text := '(organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()))';
  t record;
begin
  for t in select * from (values
    ('fotografias', 'false'),
    ('faturas', 'casa_id in (select privado.casas_onde_moro())')
  ) as v(tabela, do_inquilino)
  loop
    execute format('create policy %I on public.%I for select to authenticated using (%s or (%s))',
      'A gestão lê ' || t.tabela, t.tabela, gestao, t.do_inquilino);
    execute format('create policy %I on public.%I for insert to authenticated with check %s',
      'A gestão cria ' || t.tabela, t.tabela, gestao);
    execute format('create policy %I on public.%I for update to authenticated using %s with check %s',
      'A gestão muda ' || t.tabela, t.tabela, gestao, gestao);
    execute format('create policy %I on public.%I for delete to authenticated using %s',
      'A gestão apaga ' || t.tabela, t.tabela, gestao);
  end loop;
end;
$$;

alter publication supabase_realtime add table public.fotografias, public.faturas;
