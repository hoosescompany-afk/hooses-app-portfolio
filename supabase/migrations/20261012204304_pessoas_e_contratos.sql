-- A passagem ao servidor, fase 2: as pessoas e os contratos.
-- Caderno docs/cadernos/2026-10-12-servidor.md.
--
-- Os inquilinos, os contratos e os titulares de cada um, os pagamentos que se
-- registaram, os recibos de renda e os documentos; e o que a gestão marca nas
-- Receitas: as mensalidades em atraso ou recebidas fora da regra do dia 8, e o
-- destino das cauções. Como as casas: cada linha é de uma organização, e só a
-- gestão dela — e o super admin — a lê e escreve. O inquilino a ler o que é
-- dele entra com a conta dele, na fase 3.
--
-- Só se guardam factos. O estado de um pagamento, o da caução, o do contrato e
-- os meses pagos pela regra do dia 8 contam-se na app, como sempre.

-- Os contratos apontam para a unidade junto com a organização, como tudo o
-- resto: a unidade passa a dizê-lo.
alter table public.unidades add constraint unidades_id_organizacao_key unique (id, organizacao_id);

create table public.inquilinos (
  id text primary key default privado.novo_id('i-'),
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  nome text not null check (char_length(btrim(nome)) between 1 and 200),
  email text not null,
  telemovel text not null,
  fotografia text,
  nif text,
  -- { tipo, numero, validade }
  documento jsonb,
  -- { nome, relacao, telemovel }
  emergencia jsonb,
  estado_civil text,
  naturalidade text,
  data_nascimento date,
  -- A conta da pessoa na app, ligada quando entrar pela primeira vez (fase 3).
  user_id uuid references auth.users (id) on delete set null,
  criado_em timestamptz not null default now(),
  unique (id, organizacao_id)
);
create index inquilinos_organizacao on public.inquilinos (organizacao_id);
create index inquilinos_user_id on public.inquilinos (user_id);
-- O email é o que reconhece uma pessoa na organização (a contratação conta com isso).
create unique index inquilinos_email on public.inquilinos (organizacao_id, lower(btrim(email)));

create table public.contratos (
  id text primary key default privado.novo_id('ct-'),
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  unidade_id text not null,
  inicio date not null,
  fim date not null check (fim >= inicio),
  renda_habitacional numeric(10, 2) not null check (renda_habitacional >= 0),
  provisao_de_consumos numeric(10, 2) not null check (provisao_de_consumos >= 0),
  taxa_de_servicos numeric(10, 2) not null check (taxa_de_servicos >= 0),
  caucao numeric(10, 2) not null check (caucao >= 0),
  -- O contrato que este renova: a mesma unidade e os mesmos titulares.
  renova_de text,
  caucao_recebida_em date,
  -- { data, valor, motivo? }: um valor abaixo da caução é a parte retida.
  caucao_devolvida jsonb,
  comunicado_as_financas date,
  -- 'importado' num contrato assinado fora da app (o resto da importação é
  -- da contratação, na fase 3).
  origem text check (origem in ('importado')),
  criado_em timestamptz not null default now(),
  unique (id, organizacao_id),
  -- Uma unidade com contratos não se apaga: é a ela que o histórico está preso.
  foreign key (unidade_id, organizacao_id) references public.unidades (id, organizacao_id) on delete restrict,
  foreign key (renova_de, organizacao_id) references public.contratos (id, organizacao_id) on delete restrict
);
create index contratos_organizacao on public.contratos (organizacao_id);
create index contratos_unidade on public.contratos (unidade_id, organizacao_id);
create index contratos_renova_de on public.contratos (renova_de, organizacao_id);

-- Os titulares de cada contrato, o principal primeiro.
create table public.contrato_titulares (
  contrato_id text not null,
  inquilino_id text not null,
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  ordem integer not null,
  primary key (contrato_id, inquilino_id),
  foreign key (contrato_id, organizacao_id) references public.contratos (id, organizacao_id) on delete cascade,
  foreign key (inquilino_id, organizacao_id) references public.inquilinos (id, organizacao_id) on delete restrict
);
create index contrato_titulares_organizacao on public.contrato_titulares (organizacao_id);
create index contrato_titulares_contrato on public.contrato_titulares (contrato_id, organizacao_id);
create index contrato_titulares_inquilino on public.contrato_titulares (inquilino_id, organizacao_id);

-- Os pagamentos que se registaram (os do exemplo e, um dia, os do Base44). Os
-- meses sem registo pagam-se pela regra do dia 8, na app.
create table public.pagamentos (
  id text primary key default privado.novo_id('pg-'),
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  contrato_id text not null,
  mes text not null check (mes ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  renda_habitacional numeric(10, 2) not null,
  provisao_de_consumos numeric(10, 2) not null,
  taxa_de_servicos numeric(10, 2) not null,
  -- O acerto dos consumos desse mês: positivo a pagar, negativo a devolver.
  acerto_de_consumos numeric(10, 2),
  data date,
  referencia text,
  unique (contrato_id, mes),
  foreign key (contrato_id, organizacao_id) references public.contratos (id, organizacao_id) on delete cascade
);
create index pagamentos_organizacao on public.pagamentos (organizacao_id);
create index pagamentos_contrato on public.pagamentos (contrato_id, organizacao_id);

-- Os recibos de renda que o senhorio passou no Portal das Finanças.
create table public.recibos (
  id text primary key default privado.novo_id('rc-'),
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  contrato_id text not null,
  numero text not null,
  emitido_em date not null,
  inicio text not null check (inicio ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  fim text not null check (fim ~ '^\d{4}-(0[1-9]|1[0-2])$' and fim >= inicio),
  valor numeric(10, 2) not null,
  -- { nome, url }
  ficheiro jsonb not null,
  foreign key (contrato_id, organizacao_id) references public.contratos (id, organizacao_id) on delete cascade
);
create index recibos_organizacao on public.recibos (organizacao_id);
create index recibos_contrato on public.recibos (contrato_id, organizacao_id);

-- Os documentos de um contrato ou de uma casa.
create table public.documentos (
  id text primary key default privado.novo_id('doc-'),
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  familia text not null check (familia in ('contrato', 'casa')),
  nome text not null,
  clausula text,
  descricao text not null,
  emitido_em date,
  -- { nome, url }
  ficheiro jsonb,
  ligacao text,
  -- [{ rotulo, valor }]
  campos jsonb,
  casa_id text,
  contrato_id text,
  check ((familia = 'contrato' and contrato_id is not null) or (familia = 'casa' and casa_id is not null)),
  foreign key (casa_id, organizacao_id) references public.casas (id, organizacao_id) on delete cascade,
  foreign key (contrato_id, organizacao_id) references public.contratos (id, organizacao_id) on delete cascade
);
create index documentos_organizacao on public.documentos (organizacao_id);
create index documentos_casa on public.documentos (casa_id, organizacao_id);
create index documentos_contrato on public.documentos (contrato_id, organizacao_id);

-- O que a gestão marca numa mensalidade, por cima da regra do dia 8: "em
-- atraso", ou "recebida" com o dia. Sem chave estrangeira para o contrato até
-- à fase 3: os contratos que a contratação assina e importa ainda vivem no
-- browser, e também se marcam.
create table public.marcas_de_pagamento (
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  contrato_id text not null,
  mes text not null check (mes ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  tipo text not null check (tipo in ('atraso', 'recebida')),
  data date,
  check ((tipo = 'recebida') = (data is not null)),
  marcada_por uuid default auth.uid() references auth.users (id) on delete set null,
  marcada_em timestamptz not null default now(),
  primary key (organizacao_id, contrato_id, mes)
);
create index marcas_de_pagamento_marcada_por on public.marcas_de_pagamento (marcada_por);

-- O destino da caução de um contrato, registado nas Receitas: o valor
-- devolvido (abaixo da caução, a diferença ficou retida) e o motivo, que é
-- obrigatório quando se retém (a app confere-o). Por cima do que o contrato
-- diz. Sem chave estrangeira até à fase 3, pela razão das marcas.
create table public.destinos_das_caucoes (
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  contrato_id text not null,
  data date not null,
  valor numeric(10, 2) not null check (valor >= 0),
  motivo text,
  registado_por uuid default auth.uid() references auth.users (id) on delete set null,
  registado_em timestamptz not null default now(),
  primary key (organizacao_id, contrato_id)
);
create index destinos_das_caucoes_registado_por on public.destinos_das_caucoes (registado_por);

-- --- Quem lê e escreve -----------------------------------------------------------

alter table public.inquilinos enable row level security;
alter table public.contratos enable row level security;
alter table public.contrato_titulares enable row level security;
alter table public.pagamentos enable row level security;
alter table public.recibos enable row level security;
alter table public.documentos enable row level security;
alter table public.marcas_de_pagamento enable row level security;
alter table public.destinos_das_caucoes enable row level security;

create policy "A gestão da organização lê e escreve os inquilinos"
  on public.inquilinos for all to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()))
  with check (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));

create policy "A gestão da organização lê e escreve os contratos"
  on public.contratos for all to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()))
  with check (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));

create policy "A gestão da organização lê e escreve os titulares"
  on public.contrato_titulares for all to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()))
  with check (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));

create policy "A gestão da organização lê e escreve os pagamentos"
  on public.pagamentos for all to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()))
  with check (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));

create policy "A gestão da organização lê e escreve os recibos"
  on public.recibos for all to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()))
  with check (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));

create policy "A gestão da organização lê e escreve os documentos"
  on public.documentos for all to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()))
  with check (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));

create policy "A gestão da organização lê e escreve as marcas dos pagamentos"
  on public.marcas_de_pagamento for all to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()))
  with check (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));

create policy "A gestão da organização lê e escreve o destino das cauções"
  on public.destinos_das_caucoes for all to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()))
  with check (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));

-- --- Avisos de mudança ------------------------------------------------------------------

alter publication supabase_realtime add table
  public.inquilinos, public.contratos, public.contrato_titulares, public.pagamentos, public.recibos,
  public.documentos, public.marcas_de_pagamento, public.destinos_das_caucoes;
