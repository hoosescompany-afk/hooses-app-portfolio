-- A passagem ao servidor, fase 1: as casas.
-- Caderno docs/cadernos/2026-10-12-servidor.md.
--
-- As casas, as unidades (os quartos, ou a casa inteira), os espaços e
-- equipamentos comuns, os proprietários e a ordem deles em cada casa, o
-- investimento de cada casa e a comissão de gestão (da organização e de cada
-- casa). Cada linha é de uma organização, e só a gestão dela — e o super admin —
-- a lê e escreve.
--
-- As regras de cada mudança continuam na app (src/casas/operacoes.ts), com as
-- recusas em português; a base guarda, garante que nada se cruza entre
-- organizações e recusa o que ficaria incoerente.

-- --- A comissão da organização -------------------------------------------------

alter table public.organizacoes
  add column comissao_percentagem numeric(5, 2) not null default 10
    check (comissao_percentagem between 0 and 100),
  add column comissao_iva numeric(5, 2) not null default 23
    check (comissao_iva between 0 and 100);

-- Da organização, a gestão muda só a comissão; o resto, por agora, faz-se na base.
revoke update on public.organizacoes from anon, authenticated;
grant update (comissao_percentagem, comissao_iva) on public.organizacoes to authenticated;

create policy "A gestão muda a comissão da organização"
  on public.organizacoes for update to authenticated
  using (id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()))
  with check (id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));

-- --- As tabelas ---------------------------------------------------------------------
-- As chaves estrangeiras levam a organização junto com o id (`(casa_id,
-- organizacao_id)`): uma linha nunca aponta para a casa de outra organização,
-- mesmo que alguém o tente pela API.

create table public.proprietarios (
  id text primary key default privado.novo_id('p-'),
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  nome text not null check (char_length(btrim(nome)) between 1 and 200),
  email text not null,
  telemovel text not null,
  nif text,
  estado_civil text,
  naturalidade text,
  data_nascimento date,
  -- DocumentoDeIdentificacao: { tipo, numero, validade }
  documento jsonb,
  morada text,
  -- { nome, nif, documento }, só quando o cônjuge não é dono e tem de consentir
  conjuge jsonb,
  -- A conta do proprietário na app, para quando o proprietário vir só as suas
  -- casas (por decidir, no CLAUDE.md). Vazia por agora.
  user_id uuid references auth.users (id) on delete set null,
  ordem integer not null default 0,
  criado_em timestamptz not null default now(),
  unique (id, organizacao_id)
);
create index proprietarios_organizacao on public.proprietarios (organizacao_id);
create index proprietarios_user_id on public.proprietarios (user_id);

create table public.casas (
  id text primary key default privado.novo_id('c-'),
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  nome text not null check (char_length(btrim(nome)) between 1 and 120),
  morada text not null,
  codigo_postal text not null check (codigo_postal ~ '^\d{4}-\d{3}$'),
  localidade text not null,
  concelho text not null,
  distrito text not null,
  tipologia text not null,
  regime text not null check (regime in ('quartos', 'inteira')),
  conta_iban text not null default '',
  conta_titular text not null default '',
  identificacao_predial text,
  -- { numero, validade }
  certificado_energetico jsonb,
  -- { situacao: emitida | dispensada | requerida, ... }
  licenca_de_utilizacao jsonb,
  -- A chave da ligação do regulamento: 24 símbolos do alfabeto das ligações,
  -- única em toda a base e fixa (o endereço que já se partilhou).
  chave_do_regulamento text not null unique check (chave_do_regulamento ~ '^[a-kmnp-z2-9]{24}$'),
  -- Só as regras que diferem do Regulamento Interno, e só nas casas por quartos.
  regras jsonb,
  -- A comissão própria desta casa; vazia, vale a da organização.
  comissao_percentagem numeric(5, 2) check (comissao_percentagem between 0 and 100),
  ordem integer not null default 0,
  criada_em timestamptz not null default now(),
  unique (id, organizacao_id)
);
create index casas_organizacao on public.casas (organizacao_id);
-- O nome é o que distingue as casas em toda a app, sem contar maiúsculas.
create unique index casas_nome on public.casas (organizacao_id, lower(btrim(nome)));

-- Os proprietários de cada casa, pela ordem do contrato.
create table public.casa_proprietarios (
  casa_id text not null,
  proprietario_id text not null,
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  ordem integer not null,
  primary key (casa_id, proprietario_id),
  foreign key (casa_id, organizacao_id) references public.casas (id, organizacao_id) on delete cascade,
  foreign key (proprietario_id, organizacao_id) references public.proprietarios (id, organizacao_id) on delete restrict
);
create index casa_proprietarios_proprietario on public.casa_proprietarios (proprietario_id, organizacao_id);
create index casa_proprietarios_organizacao on public.casa_proprietarios (organizacao_id);
create index casa_proprietarios_casa on public.casa_proprietarios (casa_id, organizacao_id);

create table public.unidades (
  id text primary key default privado.novo_id('q-'),
  casa_id text not null,
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  tipo text not null check (tipo in ('quarto', 'casa')),
  nome text not null check (char_length(btrim(nome)) between 1 and 120),
  renda_habitacional numeric(10, 2) not null check (renda_habitacional >= 0),
  provisao_de_consumos numeric(10, 2) not null check (provisao_de_consumos >= 0),
  taxa_de_servicos numeric(10, 2) not null check (taxa_de_servicos >= 0),
  plafond_de_consumo numeric(10, 2) not null check (plafond_de_consumo >= 0),
  -- Os atributos do quarto, todos opcionais.
  area numeric(7, 2) check (area > 0),
  casa_de_banho text check (casa_de_banho in ('privativa', 'partilhada')),
  cama text check (cama in ('solteiro', 'casal')),
  exterior text check (exterior in ('varanda', 'janela', 'nenhum')),
  mobilado boolean,
  ordem integer not null default 0,
  foreign key (casa_id, organizacao_id) references public.casas (id, organizacao_id) on delete cascade,
  unique (casa_id, nome)
);
create index unidades_casa on public.unidades (casa_id, organizacao_id);
create index unidades_organizacao on public.unidades (organizacao_id);

create table public.zonas (
  id text primary key default privado.novo_id('z-'),
  casa_id text not null,
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  nome text not null check (char_length(btrim(nome)) between 1 and 120),
  icone text not null,
  tipo text not null check (tipo in ('espaco', 'equipamento')),
  reservavel boolean not null,
  -- Os blocos de duração, em minutos (vazio num espaço que não se reserva).
  blocos integer[] not null default '{}',
  passo integer check (passo > 0),
  abre text check (abre ~ '^([01]\d|2[0-4]):[0-5]\d$'),
  fecha text check (fecha ~ '^([01]\d|2[0-4]):[0-5]\d$'),
  nota text,
  -- { vezes, por: dia | semana }
  limite jsonb,
  antecedencia_maxima integer check (antecedencia_maxima > 0),
  tipo_de_espaco text not null,
  descricao text,
  localizacao text,
  tem text[] not null default '{}',
  capacidade integer check (capacidade > 0),
  ordem integer not null default 0,
  foreign key (casa_id, organizacao_id) references public.casas (id, organizacao_id) on delete cascade
);
create index zonas_casa on public.zonas (casa_id, organizacao_id);
create index zonas_organizacao on public.zonas (organizacao_id);

-- O que a casa custou, tudo opcional (caderno 2026-10-12-rentabilidade.md):
-- uma linha por casa que o tem.
create table public.investimentos (
  casa_id text primary key,
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  -- { valor, data }
  compra jsonb,
  -- { imt?, impostoDoSelo?, escrituraERegisto?, mediacao?, outros? }
  aquisicao jsonb,
  area numeric(9, 2) check (area > 0),
  -- { montante, inicio, prazoEmMeses, taxaAnual }
  credito jsonb,
  -- { valor, data, quem? }
  avaliacao jsonb,
  atualizado_em timestamptz not null default now(),
  foreign key (casa_id, organizacao_id) references public.casas (id, organizacao_id) on delete cascade
);
create index investimentos_organizacao on public.investimentos (organizacao_id);
create index investimentos_casa on public.investimentos (casa_id, organizacao_id);

-- --- Quem lê e escreve -----------------------------------------------------------

alter table public.proprietarios enable row level security;
alter table public.casas enable row level security;
alter table public.casa_proprietarios enable row level security;
alter table public.unidades enable row level security;
alter table public.zonas enable row level security;
alter table public.investimentos enable row level security;

create policy "A gestão da organização lê e escreve os proprietários"
  on public.proprietarios for all to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()))
  with check (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));

create policy "A gestão da organização lê e escreve as casas"
  on public.casas for all to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()))
  with check (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));

create policy "A gestão da organização lê e escreve os donos de cada casa"
  on public.casa_proprietarios for all to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()))
  with check (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));

create policy "A gestão da organização lê e escreve as unidades"
  on public.unidades for all to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()))
  with check (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));

create policy "A gestão da organização lê e escreve os espaços"
  on public.zonas for all to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()))
  with check (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));

-- O dinheiro do senhorio: só a gestão (e, um dia, o dono da casa).
create policy "A gestão da organização lê e escreve o investimento"
  on public.investimentos for all to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()))
  with check (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));

-- --- Gravar uma mudança ---------------------------------------------------------------
-- O que a app manda é a camada que uma operação de src/casas/operacoes.ts
-- devolveu, com as linhas já no formato das colunas: o que se guardou (novo ou
-- mudado) e os ids do que se apagou, em cada uma das quatro listas. Grava-se
-- tudo junto ou nada: criar uma casa traz a casa, os quartos, os espaços e os
-- proprietários novos. Corre com os direitos de quem chama, pelas políticas.
create function public.gravar_casas(organizacao text, mudancas jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  -- Os proprietários primeiro, que as casas apontam para eles.
  insert into public.proprietarios as p (
    id, organizacao_id, nome, email, telemovel, nif, estado_civil, naturalidade, data_nascimento, documento,
    morada, conjuge, ordem
  )
  select x.id, organizacao, x.nome, x.email, x.telemovel, x.nif, x.estado_civil, x.naturalidade,
    x.data_nascimento, x.documento, x.morada, x.conjuge, x.ordem
  from jsonb_to_recordset(coalesce(mudancas #> '{proprietarios,guardadas}', '[]')) as x(
    id text, nome text, email text, telemovel text, nif text, estado_civil text, naturalidade text,
    data_nascimento date, documento jsonb, morada text, conjuge jsonb, ordem integer
  )
  on conflict (id) do update set
    nome = excluded.nome, email = excluded.email, telemovel = excluded.telemovel, nif = excluded.nif,
    estado_civil = excluded.estado_civil, naturalidade = excluded.naturalidade,
    data_nascimento = excluded.data_nascimento, documento = excluded.documento, morada = excluded.morada,
    conjuge = excluded.conjuge
  where p.organizacao_id = organizacao;

  -- As casas. A comissão própria não vem aqui: muda-se à parte.
  insert into public.casas as c (
    id, organizacao_id, nome, morada, codigo_postal, localidade, concelho, distrito, tipologia, regime,
    conta_iban, conta_titular, identificacao_predial, certificado_energetico, licenca_de_utilizacao,
    chave_do_regulamento, regras, ordem
  )
  select x.id, organizacao, x.nome, x.morada, x.codigo_postal, x.localidade, x.concelho, x.distrito,
    x.tipologia, x.regime, x.conta_iban, x.conta_titular, x.identificacao_predial, x.certificado_energetico,
    x.licenca_de_utilizacao, x.chave_do_regulamento, x.regras, x.ordem
  from jsonb_to_recordset(coalesce(mudancas #> '{casas,guardadas}', '[]')) as x(
    id text, nome text, morada text, codigo_postal text, localidade text, concelho text, distrito text,
    tipologia text, regime text, conta_iban text, conta_titular text, identificacao_predial text,
    certificado_energetico jsonb, licenca_de_utilizacao jsonb, chave_do_regulamento text, regras jsonb,
    ordem integer
  )
  on conflict (id) do update set
    nome = excluded.nome, morada = excluded.morada, codigo_postal = excluded.codigo_postal,
    localidade = excluded.localidade, concelho = excluded.concelho, distrito = excluded.distrito,
    tipologia = excluded.tipologia, regime = excluded.regime, conta_iban = excluded.conta_iban,
    conta_titular = excluded.conta_titular, identificacao_predial = excluded.identificacao_predial,
    certificado_energetico = excluded.certificado_energetico,
    licenca_de_utilizacao = excluded.licenca_de_utilizacao, regras = excluded.regras
    -- A chave do regulamento nunca muda: é o endereço que já se partilhou.
  where c.organizacao_id = organizacao;

  -- Os donos de cada casa guardada, pela ordem que vem.
  delete from public.casa_proprietarios
  where organizacao_id = organizacao
    and casa_id in (
      select x.id from jsonb_to_recordset(coalesce(mudancas #> '{casas,guardadas}', '[]')) as x(id text)
    );
  insert into public.casa_proprietarios (casa_id, proprietario_id, organizacao_id, ordem)
  select x.id, e.proprietario, organizacao, e.n
  from jsonb_to_recordset(coalesce(mudancas #> '{casas,guardadas}', '[]')) as x(id text, proprietarios jsonb),
    jsonb_array_elements_text(x.proprietarios) with ordinality as e(proprietario, n);

  -- Os espaços e as unidades apagados saem antes dos novos entrarem: mudar o
  -- regime troca os quartos pela casa inteira, e os nomes não se podem cruzar.
  delete from public.zonas
  where organizacao_id = organizacao
    and id in (select jsonb_array_elements_text(coalesce(mudancas #> '{zonas,apagadas}', '[]')));
  delete from public.unidades
  where organizacao_id = organizacao
    and id in (select jsonb_array_elements_text(coalesce(mudancas #> '{unidades,apagadas}', '[]')));

  insert into public.unidades as u (
    id, casa_id, organizacao_id, tipo, nome, renda_habitacional, provisao_de_consumos, taxa_de_servicos,
    plafond_de_consumo, area, casa_de_banho, cama, exterior, mobilado, ordem
  )
  select x.id, x.casa_id, organizacao, x.tipo, x.nome, x.renda_habitacional, x.provisao_de_consumos,
    x.taxa_de_servicos, x.plafond_de_consumo, x.area, x.casa_de_banho, x.cama, x.exterior, x.mobilado, x.ordem
  from jsonb_to_recordset(coalesce(mudancas #> '{unidades,guardadas}', '[]')) as x(
    id text, casa_id text, tipo text, nome text, renda_habitacional numeric, provisao_de_consumos numeric,
    taxa_de_servicos numeric, plafond_de_consumo numeric, area numeric, casa_de_banho text, cama text,
    exterior text, mobilado boolean, ordem integer
  )
  on conflict (id) do update set
    tipo = excluded.tipo, nome = excluded.nome, renda_habitacional = excluded.renda_habitacional,
    provisao_de_consumos = excluded.provisao_de_consumos, taxa_de_servicos = excluded.taxa_de_servicos,
    plafond_de_consumo = excluded.plafond_de_consumo, area = excluded.area,
    casa_de_banho = excluded.casa_de_banho, cama = excluded.cama, exterior = excluded.exterior,
    mobilado = excluded.mobilado
  where u.organizacao_id = organizacao;

  insert into public.zonas as z (
    id, casa_id, organizacao_id, nome, icone, tipo, reservavel, blocos, passo, abre, fecha, nota, limite,
    antecedencia_maxima, tipo_de_espaco, descricao, localizacao, tem, capacidade, ordem
  )
  select x.id, x.casa_id, organizacao, x.nome, x.icone, x.tipo, x.reservavel, x.blocos, x.passo, x.abre,
    x.fecha, x.nota, x.limite, x.antecedencia_maxima, x.tipo_de_espaco, x.descricao, x.localizacao, x.tem,
    x.capacidade, x.ordem
  from jsonb_to_recordset(coalesce(mudancas #> '{zonas,guardadas}', '[]')) as x(
    id text, casa_id text, nome text, icone text, tipo text, reservavel boolean, blocos integer[],
    passo integer, abre text, fecha text, nota text, limite jsonb, antecedencia_maxima integer,
    tipo_de_espaco text, descricao text, localizacao text, tem text[], capacidade integer, ordem integer
  )
  on conflict (id) do update set
    nome = excluded.nome, icone = excluded.icone, tipo = excluded.tipo, reservavel = excluded.reservavel,
    blocos = excluded.blocos, passo = excluded.passo, abre = excluded.abre, fecha = excluded.fecha,
    nota = excluded.nota, limite = excluded.limite, antecedencia_maxima = excluded.antecedencia_maxima,
    tipo_de_espaco = excluded.tipo_de_espaco, descricao = excluded.descricao,
    localizacao = excluded.localizacao, tem = excluded.tem, capacidade = excluded.capacidade
  where z.organizacao_id = organizacao;

  -- As casas e os proprietários apagados, no fim.
  delete from public.casas
  where organizacao_id = organizacao
    and id in (select jsonb_array_elements_text(coalesce(mudancas #> '{casas,apagadas}', '[]')));
  delete from public.proprietarios
  where organizacao_id = organizacao
    and id in (select jsonb_array_elements_text(coalesce(mudancas #> '{proprietarios,apagadas}', '[]')));
end;
$$;
revoke execute on function public.gravar_casas(text, jsonb) from public, anon;
grant execute on function public.gravar_casas(text, jsonb) to authenticated;

-- --- O regulamento de uma casa, sem conta --------------------------------------------
-- A ligação do regulamento abre sem conta (/regulamento/:chave). Pela chave, e só
-- o que o regulamento escreve da casa: o nome, a morada, a localidade, o
-- concelho, a tipologia, o regime, as regras e os espaços — nem a conta da renda,
-- nem os proprietários, nem os dados legais. Uma chave que não existe não diz
-- nada.
create function public.regulamento_da_casa(chave text)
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
    ), '[]'::jsonb)
  )
  from public.casas c
  where c.chave_do_regulamento = chave;
$$;
revoke execute on function public.regulamento_da_casa(text) from public;
grant execute on function public.regulamento_da_casa(text) to anon, authenticated;

-- --- Avisos de mudança ------------------------------------------------------------------
-- Uma mudança feita noutro aparelho chega às páginas abertas pelo Supabase
-- Realtime, que respeita as políticas acima.
alter publication supabase_realtime add table
  public.casas, public.unidades, public.zonas, public.proprietarios, public.casa_proprietarios,
  public.investimentos, public.organizacoes;
