-- As leads da calculadora de rentabilidade do site (caderno docs/cadernos/2026-11-19-calculadora-de-rentabilidade.md,
-- secção 6). Escreve-as só a função `lead-do-site`, com a chave de serviço: nem o anónimo nem a app as escrevem pela
-- API. Lê-as só o super admin. O pedido guarda o que a pessoa escreveu e o resultado que a calculadora lhe mostrou.
create table public.leads_do_site (
  id uuid primary key default gen_random_uuid(),
  criado_em timestamptz not null default now(),
  origem text not null default 'calculadora' check (origem in ('calculadora')),
  nome text not null check (char_length(nome) between 2 and 120),
  email text not null check (char_length(email) between 5 and 200 and email like '%_@_%._%'),
  telefone text not null check (char_length(telefone) between 9 and 30),
  perfil text not null check (perfil in ('gestor', 'proprietario')),
  novidades boolean not null default false,
  pedido jsonb not null default '{}'::jsonb check (jsonb_typeof(pedido) = 'object' and octet_length(pedido::text) < 4000),
  consentimento_em timestamptz not null default now(),
  avisado_em timestamptz
);
create index leads_do_site_email_criado on public.leads_do_site (lower(email), criado_em desc);
alter table public.leads_do_site enable row level security;
revoke all on public.leads_do_site from anon, authenticated;
grant select on public.leads_do_site to authenticated;
create policy "O super admin lê as leads do site" on public.leads_do_site
  for select to authenticated using (privado.e_superadmin());
