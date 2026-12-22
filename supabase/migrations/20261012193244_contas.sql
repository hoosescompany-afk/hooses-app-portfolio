-- A passagem ao servidor, fase 0: as contas.
-- Caderno docs/cadernos/2026-10-12-servidor.md, aprovado pelo Bruno a 12 de outubro de 2026.
--
-- As organizações, quem é membro de cada uma e com que papel, e o super admin
-- (a equipa da Hooses). Uma conta nova da gestão cria a sua organização ao
-- nascer; a organização de demonstração existe à parte, com o exemplo.

-- O que as regras de acesso usam vive num esquema que a API não mostra: as
-- funções daqui chamam-se das políticas, e não de fora.
create schema privado;
grant usage on schema privado to authenticated;

-- Os ids são texto, com o prefixo e oito símbolos ao acaso do alfabeto das
-- ligações da app (ALFABETO_DAS_LIGACOES, em src/dados/seed.ts), como os que a
-- app já cria: os endereços e o código continuam como estão.
create function privado.novo_id(prefixo text)
returns text
language sql
volatile
set search_path = ''
as $$
  select prefixo || string_agg(
    substr('abcdefghijkmnpqrstuvwxyz23456789', 1 + get_byte(b.bytes, i.n) % 32, 1), '' order by i.n)
  from (select extensions.gen_random_bytes(8) as bytes) as b
  cross join generate_series(0, 7) as i(n);
$$;
grant execute on function privado.novo_id(text) to authenticated;

create table public.organizacoes (
  id text primary key default privado.novo_id('o-'),
  nome text not null check (char_length(btrim(nome)) between 1 and 120),
  -- A de demonstração tem o exemplo e o "Ver a app como"; uma a sério, não.
  demonstracao boolean not null default false,
  criada_por uuid references auth.users (id) on delete set null,
  criada_em timestamptz not null default now()
);
create index organizacoes_criada_por on public.organizacoes (criada_por);

create table public.membros (
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  papel text not null check (papel in ('gestor', 'proprietario')),
  nome text not null check (char_length(btrim(nome)) between 1 and 120),
  criado_em timestamptz not null default now(),
  primary key (organizacao_id, user_id)
);
create index membros_user_id on public.membros (user_id);

create table public.superadmins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  criado_em timestamptz not null default now()
);

-- Quem é quem, para as políticas. Definidas pelo dono, para lerem as tabelas
-- de que dependem sem passarem pelas políticas delas, que as chamam.
create function privado.e_superadmin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.superadmins where user_id = (select auth.uid()));
$$;

create function privado.minhas_organizacoes()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select organizacao_id from public.membros where user_id = (select auth.uid());
$$;

revoke execute on function privado.e_superadmin() from public;
revoke execute on function privado.minhas_organizacoes() from public;
grant execute on function privado.e_superadmin() to authenticated;
grant execute on function privado.minhas_organizacoes() to authenticated;

alter table public.organizacoes enable row level security;
alter table public.membros enable row level security;
alter table public.superadmins enable row level security;

create policy "Os membros e o super admin leem a organização"
  on public.organizacoes for select to authenticated
  using (id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));

create policy "Os membros veem os colegas, e o super admin todos"
  on public.membros for select to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));

create policy "Cada um vê se é super admin"
  on public.superadmins for select to authenticated
  using (user_id = (select auth.uid()));

-- Ninguém cria, muda nem apaga organizações, membros ou super admins pela API:
-- uma organização nasce com a conta (abaixo), e o resto, por agora, faz-se na
-- base. As tabelas não têm políticas de escrita, e por isso recusam-na.

-- A conta de quem entrou: se é super admin e as organizações a que pertence,
-- com o papel em cada uma. O super admin vê também as outras, sem papel.
-- Corre com os direitos de quem chama, pelas políticas acima.
create function public.a_minha_conta()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'superadmin', exists (select 1 from public.superadmins s where s.user_id = (select auth.uid())),
    'organizacoes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', o.id,
        'nome', o.nome,
        'demonstracao', o.demonstracao,
        'papel', m.papel,
        'nome_do_membro', m.nome
      ) order by o.demonstracao, o.criada_em)
      from public.organizacoes o
      left join public.membros m on m.organizacao_id = o.id and m.user_id = (select auth.uid())
    ), '[]'::jsonb)
  );
$$;
revoke execute on function public.a_minha_conta() from public, anon;
grant execute on function public.a_minha_conta() to authenticated;

-- Uma conta da gestão cria a sua organização ao nascer, e fica gestora ou
-- proprietária dela, como escolheu no "Criar conta". Os dados vêm do que a app
-- manda com o registo (tipo, nome, organização e papel); sem o tipo "gestao" —
-- um inquilino, quando entrar pelo convite —, não se cria nada aqui.
create function privado.ao_criar_utilizador()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  dados jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  nome_da_pessoa text := left(coalesce(nullif(btrim(dados ->> 'nome'), ''), split_part(new.email, '@', 1)), 120);
  nova text;
begin
  if dados ->> 'tipo' = 'gestao' then
    insert into public.organizacoes (nome, criada_por)
    values (left(coalesce(nullif(btrim(dados ->> 'organizacao'), ''), nome_da_pessoa), 120), new.id)
    returning id into nova;
    insert into public.membros (organizacao_id, user_id, papel, nome)
    values (nova, new.id, case when dados ->> 'papel' = 'gestor' then 'gestor' else 'proprietario' end, nome_da_pessoa);
  end if;
  return new;
end;
$$;
revoke execute on function privado.ao_criar_utilizador() from public;

create trigger ao_criar_utilizador
  after insert on auth.users
  for each row execute function privado.ao_criar_utilizador();

-- A organização de demonstração, com o exemplo. O id é fixo para os scripts
-- que a enchem e a repõem a encontrarem.
insert into public.organizacoes (id, nome, demonstracao)
values ('o-demonstracao', 'Hooses · demonstração', true);
