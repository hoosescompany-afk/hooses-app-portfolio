-- O convite para a app, primeira parte, a 14 de outubro de 2026 (CLAUDE.md, "O convite para a app"): a tabela
-- dos convites de acesso. Um por pessoa: um novo substitui o anterior. A chave é o id, e não o token, porque o
-- Realtime manda a chave de uma linha apagada a todos os que ouvem a tabela, sem regras de acesso. O token tem 24
-- símbolos do alfabeto das ligações (ALFABETO_DAS_LIGACOES), 120 bits ao acaso, escolhidos na base; o email é o
-- da pessoa quando o convite se fez, e se a gestão o mudar o convite deixa de valer. Só a gestão lê, e ninguém
-- escreve pela API: escreve-se só pelas funções de `20261014140000_convites_de_acesso_3_resto.sql`.
--
-- A migração dividiu-se em três porque o conector do Supabase expira antes de se conseguir autorizar uma
-- comprida: esta e a segunda aplicaram-se pelo conector, a terceira no editor de SQL.

create table public.convites_de_acesso (
  id text primary key default privado.novo_id('a-'),
  token text not null unique check (token ~ '^[a-km-np-z2-9]{24}$'),
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  inquilino_id text not null unique,
  email text not null check (email = lower(btrim(email)) and email <> ''),
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid() references auth.users (id) on delete set null,
  expira_em timestamptz not null default now() + interval '30 days',
  aceite_em timestamptz,
  aceite_por uuid references auth.users (id) on delete set null,
  foreign key (inquilino_id, organizacao_id) references public.inquilinos (id, organizacao_id) on delete cascade
);
create index convites_de_acesso_organizacao on public.convites_de_acesso (organizacao_id);
create index convites_de_acesso_inquilino on public.convites_de_acesso (inquilino_id, organizacao_id);
create index convites_de_acesso_criado_por on public.convites_de_acesso (criado_por);
create index convites_de_acesso_aceite_por on public.convites_de_acesso (aceite_por);
alter table public.convites_de_acesso enable row level security;
revoke all on public.convites_de_acesso from anon, authenticated;
grant select on public.convites_de_acesso to authenticated;
create policy "A gestão lê os convites de acesso"
  on public.convites_de_acesso for select to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));
alter publication supabase_realtime add table public.convites_de_acesso;
