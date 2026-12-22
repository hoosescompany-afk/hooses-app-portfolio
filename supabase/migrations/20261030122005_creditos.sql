-- Os créditos de cada casa, com uma regra só para todos (caderno docs/cadernos/2026-10-30-creditos.md).
--
-- Uma linha por crédito: o nome ("BPI", "Cetelem"), o dia da primeira prestação e, opcionais, o montante, a
-- prestação, o prazo em meses e a TAN; o dia em que se acabou de pagar, quando foi antes do prazo; e, nos que
-- vieram de uma despesa regular, o id dela (de_regular), para a app a esconder nas Despesas e nos Relatórios.
-- A app conta o plano de cada um (os juros, o capital e o que fica em dívida) e não o guarda.
--
-- Escreve-se pela API, uma linha de cada vez, como o investimento: as mesmas regras de acesso (só a gestão da
-- organização e o super admin; o inquilino não lê), e a casa na chave estrangeira, com a organização.
--
-- A passagem não tira nada do que lá estava: copia cada investimentos.credito para aqui (a coluna antiga fica,
-- sem uso, e um separador com a app de antes continua a funcionar até se recarregar) e as despesas regulares da
-- categoria Créditos, que ficam na base e que a app deixa de contar pelo de_regular.

create table public.creditos (
  id text primary key check (id ~ '^cr-[abcdefghijkmnpqrstuvwxyz23456789]{8}$'),
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  casa_id text not null,
  nome text not null check (nome = btrim(nome) and char_length(nome) between 1 and 120),
  primeira_prestacao date not null,
  montante numeric check (montante > 0 and montante <= 100000000 and montante = round(montante, 2)),
  prestacao numeric check (prestacao > 0 and prestacao <= 100000000 and prestacao = round(prestacao, 2)),
  prazo_em_meses integer check (prazo_em_meses between 1 and 600),
  taxa_anual numeric check (taxa_anual >= 0 and taxa_anual <= 20 and taxa_anual = round(taxa_anual, 3)),
  terminado_em date check (terminado_em >= primeira_prestacao),
  -- A despesa regular de onde veio, na passagem. Sem chave estrangeira: apagar a regular na app não mexe aqui.
  de_regular text,
  criado_em timestamptz not null default now(),
  foreign key (casa_id, organizacao_id) references public.casas (id, organizacao_id) on delete cascade
);
alter table public.creditos enable row level security;

comment on table public.creditos is
  'Os créditos de cada casa (caderno 2026-10-30-creditos.md). A app conta o plano; aqui só o que se escreveu.';
comment on column public.creditos.primeira_prestacao is
  'O dia da primeira prestação, como se vê no extracto. O dia do mês é o de todas as prestações.';
comment on column public.creditos.terminado_em is
  'O dia em que se acabou de pagar, antes do prazo. A prestação desse mês conta se o dia dela não passar deste.';
comment on column public.creditos.de_regular is
  'A despesa regular da categoria Créditos de onde o crédito veio: a app deixa de a contar.';

create index creditos_organizacao on public.creditos (organizacao_id);
create index creditos_casa on public.creditos (casa_id, organizacao_id);
create index creditos_de_regular on public.creditos (de_regular) where de_regular is not null;

-- O dinheiro do senhorio: só a gestão (e, um dia, o dono da casa), como o investimento.
create policy "A gestão da organização lê e escreve os créditos"
  on public.creditos for all to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()))
  with check (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));

-- O anónimo não chega aqui (sem política já não chegava; assim nem pede).
revoke all on table public.creditos from anon;

-- Uma mudança feita noutro aparelho chega às páginas abertas pelo Supabase Realtime.
alter publication supabase_realtime add table public.creditos;

-- --- A passagem ------------------------------------------------------------------------------------

-- O crédito que cada casa tinha no investimento: { montante, inicio, prazoEmMeses, taxaAnual }. A primeira
-- prestação é a do mês a seguir ao início, no mesmo dia, ou no último dia do mês quando ele não o tem (o
-- PostgreSQL limita-o sozinho: 31 de janeiro mais um mês é 28 ou 29 de fevereiro). As contas ficam iguais. O da
-- Hakuna chama-se como o banco, e os outros (os da demonstração) "Crédito à habitação".
insert into public.creditos (
  id, organizacao_id, casa_id, nome, primeira_prestacao, montante, prazo_em_meses, taxa_anual
)
select
  privado.novo_id('cr-'),
  i.organizacao_id,
  i.casa_id,
  case when i.casa_id = 'c-ifx4624c' then 'BPI' else 'Crédito à habitação' end,
  ((i.credito ->> 'inicio')::date + interval '1 month')::date,
  (i.credito ->> 'montante')::numeric,
  (i.credito ->> 'prazoEmMeses')::integer,
  (i.credito ->> 'taxaAnual')::numeric
from public.investimentos i
where jsonb_typeof(i.credito) = 'object'
  and i.credito ? 'inicio'
  and not exists (
    select 1 from public.creditos c where c.casa_id = i.casa_id and c.de_regular is null
      and c.primeira_prestacao = ((i.credito ->> 'inicio')::date + interval '1 month')::date
  );

-- As despesas regulares mensais da categoria Créditos (os créditos pessoais da Hakuna, de que só se sabe a
-- prestação): o nome é a descrição, a prestação o valor, a primeira prestação o desde, e o fim, quando o há, o
-- dia em que terminou. Ficam com a marca de onde vieram, e a app deixa de contar a regular no mesmo instante em
-- que o crédito começa a contar.
insert into public.creditos (
  id, organizacao_id, casa_id, nome, primeira_prestacao, prestacao, terminado_em, de_regular
)
select
  privado.novo_id('cr-'),
  r.organizacao_id,
  r.casa_id,
  btrim(left(btrim(r.descricao), 120)),
  r.desde,
  r.valor,
  r.ate,
  r.id
from public.despesas_regulares r
where r.categoria = 'creditos'
  and r.frequencia = 'mensal'
  and not exists (select 1 from public.creditos c where c.de_regular = r.id);
