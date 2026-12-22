-- A comissão de cada senhorio e de cada casa, desde 13 de outubro de 2026 (o Bruno: "posso querer cobrar uma
-- comissão diferente para cada senhorio e para cada casa, posso inclusive cobrar comissões diferentes entre
-- várias casas pertencentes ao mesmo proprietário").
--
-- Vale, numa casa, a dela; sem ela, a do primeiro dos seus senhorios, pela ordem do contrato, que tenha a sua;
-- sem nenhuma, a da organização. A conta faz-se na app (`comissaoDaCasa`, em `comissao/loja.ts`).
--
-- Uma tabela à parte, e não colunas da casa e do proprietário: um inquilino lê a casa onde mora e os senhorios
-- dela, e com isso lia também a comissão que a gestão cobra, que não é dele. Aqui só a gestão chega. A coluna
-- `casas.comissao_percentagem` passa para cá e sai.

create table public.comissoes_proprias (
  id bigint generated always as identity primary key,
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  casa_id text,
  proprietario_id text,
  percentagem numeric(5, 2) not null check (percentagem between 0 and 100),
  mudada_em timestamptz not null default now(),
  mudada_por uuid default auth.uid(),
  constraint comissao_de_uma_coisa check ((casa_id is null) <> (proprietario_id is null)),
  foreign key (casa_id, organizacao_id) references public.casas (id, organizacao_id) on delete cascade,
  foreign key (proprietario_id, organizacao_id) references public.proprietarios (id, organizacao_id) on delete cascade
);
create unique index comissoes_proprias_casa on public.comissoes_proprias (casa_id) where casa_id is not null;
create unique index comissoes_proprias_proprietario on public.comissoes_proprias (proprietario_id)
  where proprietario_id is not null;
create index comissoes_proprias_organizacao on public.comissoes_proprias (organizacao_id);

alter table public.comissoes_proprias enable row level security;
revoke all on public.comissoes_proprias from anon;

create policy "A gestão lê as comissões próprias" on public.comissoes_proprias for select to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));
create policy "A gestão cria comissões próprias" on public.comissoes_proprias for insert to authenticated
  with check (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));
create policy "A gestão muda as comissões próprias" on public.comissoes_proprias for update to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()))
  with check (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));
create policy "A gestão apaga comissões próprias" on public.comissoes_proprias for delete to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));

insert into public.comissoes_proprias (organizacao_id, casa_id, percentagem)
select organizacao_id, id, comissao_percentagem from public.casas where comissao_percentagem is not null;

alter table public.casas drop column comissao_percentagem;

alter publication supabase_realtime add table public.comissoes_proprias;
