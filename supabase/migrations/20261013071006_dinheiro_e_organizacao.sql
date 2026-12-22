-- Fase 5 da passagem ao servidor: o dinheiro e a organização. As despesas (avulsas e
-- regulares), as receitas avulsas, e o recheio-tipo e o tarifário das intervenções de cada
-- organização. Caderno docs/cadernos/2026-10-12-servidor.md, secções B e C.

-- --- As despesas -----------------------------------------------------------------------------
-- Uma avulsa é de um dia; uma regular repete-se, e as vezes dela contam-se na app (só as que
-- não se fizeram se guardam). O espaço, o quarto, o contrato e a ocorrência são opcionais, e
-- quando um deles se apaga a despesa fica, sem ele.

create table public.despesas (
  id text primary key,
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  casa_id text not null,
  categoria text not null
    check (categoria in ('manutencao', 'limpeza', 'condominio', 'servicos', 'seguros', 'impostos', 'obras', 'outra')),
  descricao text not null check (char_length(btrim(descricao)) between 1 and 120),
  valor numeric(12, 2) not null check (valor > 0),
  quem_paga text not null default 'senhorio' check (quem_paga in ('senhorio', 'inquilino', 'gestora')),
  contrato_id text,
  zona_id text,
  unidade_id text,
  fornecedor text check (char_length(fornecedor) <= 200),
  data date not null,
  ocorrencia_id text,
  -- Quem a registou, pelo nome que tinha, e quando ("AAAA-MM-DDTHH:MM", hora de Lisboa).
  autor text not null,
  criada_em text not null check (criada_em ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}'),
  criada_por uuid default auth.uid() references auth.users (id) on delete set null,
  foreign key (casa_id, organizacao_id) references public.casas (id, organizacao_id) on delete cascade,
  foreign key (contrato_id, organizacao_id) references public.contratos (id, organizacao_id) on delete set null (contrato_id),
  foreign key (zona_id, organizacao_id) references public.zonas (id, organizacao_id) on delete set null (zona_id),
  foreign key (unidade_id, organizacao_id) references public.unidades (id, organizacao_id) on delete set null (unidade_id),
  foreign key (ocorrencia_id, organizacao_id) references public.ocorrencias (id, organizacao_id) on delete set null (ocorrencia_id)
);
create index despesas_organizacao on public.despesas (organizacao_id);
create index despesas_casa on public.despesas (casa_id, organizacao_id);
create index despesas_contrato on public.despesas (contrato_id, organizacao_id);
create index despesas_zona on public.despesas (zona_id, organizacao_id);
create index despesas_unidade on public.despesas (unidade_id, organizacao_id);
create index despesas_ocorrencia on public.despesas (ocorrencia_id, organizacao_id);
create index despesas_criada_por on public.despesas (criada_por);

create table public.despesas_regulares (
  id text primary key,
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  casa_id text not null,
  categoria text not null
    check (categoria in ('manutencao', 'limpeza', 'condominio', 'servicos', 'seguros', 'impostos', 'obras', 'outra')),
  descricao text not null check (char_length(btrim(descricao)) between 1 and 120),
  valor numeric(12, 2) not null check (valor > 0),
  quem_paga text not null default 'senhorio' check (quem_paga in ('senhorio', 'inquilino', 'gestora')),
  contrato_id text,
  zona_id text,
  unidade_id text,
  fornecedor text check (char_length(fornecedor) <= 200),
  frequencia text not null check (frequencia in ('semanal', 'quinzenal', 'mensal')),
  -- A primeira vez; o dia da semana (ou do mês) das outras é o dela.
  desde date not null,
  -- O último dia em que ainda conta, quando o há.
  ate date check (ate >= desde),
  -- As vezes que não se fizeram, pelo dia.
  nao_feitas date[] not null default '{}',
  autor text not null,
  criada_em text not null check (criada_em ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}'),
  criada_por uuid default auth.uid() references auth.users (id) on delete set null,
  foreign key (casa_id, organizacao_id) references public.casas (id, organizacao_id) on delete cascade,
  foreign key (contrato_id, organizacao_id) references public.contratos (id, organizacao_id) on delete set null (contrato_id),
  foreign key (zona_id, organizacao_id) references public.zonas (id, organizacao_id) on delete set null (zona_id),
  foreign key (unidade_id, organizacao_id) references public.unidades (id, organizacao_id) on delete set null (unidade_id)
);
create index despesas_regulares_organizacao on public.despesas_regulares (organizacao_id);
create index despesas_regulares_casa on public.despesas_regulares (casa_id, organizacao_id);
create index despesas_regulares_contrato on public.despesas_regulares (contrato_id, organizacao_id);
create index despesas_regulares_zona on public.despesas_regulares (zona_id, organizacao_id);
create index despesas_regulares_unidade on public.despesas_regulares (unidade_id, organizacao_id);
create index despesas_regulares_criada_por on public.despesas_regulares (criada_por);

-- --- As receitas avulsas ---------------------------------------------------------------------
-- O que entra nas casas além das mensalidades: um reembolso, o estacionamento, a lavandaria,
-- uma multa. As mensalidades e as cauções têm as suas tabelas.

create table public.receitas (
  id text primary key,
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  casa_id text not null,
  categoria text not null check (categoria in ('reembolso', 'estacionamento', 'lavandaria', 'multa', 'outra')),
  descricao text not null check (char_length(btrim(descricao)) between 1 and 120),
  valor numeric(12, 2) not null check (valor > 0 and valor <= 99999.99),
  data date not null,
  contrato_id text,
  autor text not null,
  criada_em text not null check (criada_em ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}'),
  criada_por uuid default auth.uid() references auth.users (id) on delete set null,
  foreign key (casa_id, organizacao_id) references public.casas (id, organizacao_id) on delete cascade,
  foreign key (contrato_id, organizacao_id) references public.contratos (id, organizacao_id) on delete set null (contrato_id)
);
create index receitas_organizacao on public.receitas (organizacao_id);
create index receitas_casa on public.receitas (casa_id, organizacao_id);
create index receitas_contrato on public.receitas (contrato_id, organizacao_id);
create index receitas_criada_por on public.receitas (criada_por);

-- --- O recheio-tipo e o tarifário ------------------------------------------------------------
-- Uma linha por organização que mudou alguma coisa nas Definições: o recheio-tipo (11.2) e o
-- tarifário das intervenções (11.4) do regulamento, cada um inteiro, com os ids das linhas.
-- Uma parte vazia é a do Regulamento Interno da Hooses, que está na app. Lê-o também quem mora
-- numa casa da organização, porque o regulamento da casa dele o escreve.

create table public.recheios (
  organizacao_id text primary key references public.organizacoes (id) on delete cascade,
  recheio jsonb check (recheio is null or jsonb_typeof(recheio) = 'array'),
  tarifario jsonb check (tarifario is null or jsonb_typeof(tarifario) = 'array'),
  mudado_em timestamptz not null default now(),
  mudado_por uuid default auth.uid() references auth.users (id) on delete set null
);
create index recheios_mudado_por on public.recheios (mudado_por);

alter table public.despesas enable row level security;
alter table public.despesas_regulares enable row level security;
alter table public.receitas enable row level security;
alter table public.recheios enable row level security;

-- Ler e escrever: a gestão. O recheio lê-o também quem mora numa casa da organização.
do $$
declare
  gestao constant text := '(organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()))';
  t record;
begin
  for t in select * from (values
    ('despesas', 'false'),
    ('despesas_regulares', 'false'),
    ('receitas', 'false'),
    ('recheios', 'organizacao_id in (select privado.organizacoes_onde_moro())')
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

alter publication supabase_realtime add table public.despesas, public.despesas_regulares, public.receitas, public.recheios;

-- --- A ligação pública do regulamento --------------------------------------------------------
-- Passa a mandar também o recheio-tipo e o tarifário da organização da casa, para abrir igual
-- em qualquer aparelho. O resto fica como estava.

create or replace function public.regulamento_da_casa(chave text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'casa', jsonb_build_object(
      'id', c.id, 'nome', c.nome, 'morada', c.morada, 'codigo_postal', c.codigo_postal,
      'localidade', c.localidade, 'concelho', c.concelho, 'distrito', c.distrito, 'tipologia', c.tipologia,
      'regime', c.regime, 'chave_do_regulamento', c.chave_do_regulamento, 'regras', c.regras
    ),
    'zonas', coalesce((
      select jsonb_agg(to_jsonb(z) - 'organizacao_id' order by z.ordem, z.id)
      from public.zonas z where z.casa_id = c.id
    ), '[]'::jsonb),
    'modelo', (
      select jsonb_build_object(
        'lugar', m.lugar, 'versao', m.versao, 'ficheiro', m.ficheiro, 'formato', m.formato,
        'carregado_em', m.carregado_em, 'caracteres', m.caracteres, 'texto', m.texto
      )
      from public.modelos_em_uso e
      join public.modelos_proprios m
        on m.organizacao_id = e.organizacao_id and m.lugar = e.lugar and m.versao = e.versao
      where e.organizacao_id = c.organizacao_id
        and e.lugar = case when c.regime = 'inteira' then 'regulamento-casa' else 'regulamento-quarto' end
    ),
    'recheio', (
      select jsonb_build_object('recheio', r.recheio, 'tarifario', r.tarifario)
      from public.recheios r where r.organizacao_id = c.organizacao_id
    )
  )
  from public.casas c
  where c.chave_do_regulamento = chave;
$$;
