-- Fase 3 da passagem ao servidor, segunda parte: as contas dos inquilinos.
-- Caderno docs/cadernos/2026-10-12-servidor.md, decisões 3 e 5 e secção C.
--
-- O inquilino cria a sua senha no fim do formulário do convite, que é quando a
-- app já sabe quem ele é: a conta nasce com o token do convite, e a base liga-a
-- ao convite (e à pessoa, se o contrato já estiver assinado). Desde aí, lê o que
-- é dele — a sua linha, os seus contratos com os titulares, os pagamentos, os
-- recibos, as marcas e os documentos deles — e a casa onde tem contrato: a casa,
-- os quartos, os espaços, os proprietários e os documentos dela. Não escreve
-- nada por aqui: o que escrever (reservas, ocorrências, mensagens) entra na fase
-- 4, por funções.

-- --- Quem o inquilino é, e o que é dele ---------------------------------------------
-- Funções no esquema privado, que a API não mostra, e security definer: são o que
-- as regras de acesso perguntam, sem passarem elas próprias pelas regras.

create function privado.inquilinos_que_sou()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select i.id from public.inquilinos i where i.user_id = (select auth.uid());
$$;

create function privado.contratos_que_tenho()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select t.contrato_id from public.contrato_titulares t
  where t.inquilino_id in (select privado.inquilinos_que_sou());
$$;

-- A própria pessoa e quem assina com ela: o contrato já os tem aos dois.
create function privado.inquilinos_que_vejo()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select privado.inquilinos_que_sou()
  union
  select t.inquilino_id from public.contrato_titulares t
  where t.contrato_id in (select privado.contratos_que_tenho());
$$;

create function privado.casas_onde_moro()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select distinct u.casa_id from public.contratos c
  join public.unidades u on u.id = c.unidade_id and u.organizacao_id = c.organizacao_id
  where c.id in (select privado.contratos_que_tenho());
$$;

create function privado.proprietarios_das_minhas_casas()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select distinct cp.proprietario_id from public.casa_proprietarios cp
  where cp.casa_id in (select privado.casas_onde_moro());
$$;

-- Os rascunhos de onde saíram os contratos da pessoa: só depois de assinados.
-- Antes disso, o que ela vê do rascunho é o formulário do convite.
create function privado.rascunhos_que_assinei()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select r.id from public.rascunhos r
  where r.assinado_em is not null and ('ct-' || r.id) in (select privado.contratos_que_tenho());
$$;

-- As pastas dos ficheiros dos contratos da pessoa, no contentor "contratos"
-- (lib/documentos.ts): o assinado pela chave do rascunho, o importado por
-- "importado-<id>".
create function privado.pastas_do_inquilino()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select case when c like 'ct-%' then substr(c, 4) else 'importado-' || substr(c, 4) end
  from privado.contratos_que_tenho() as c
  where c like 'ct-%' or c like 'ci-%';
$$;

revoke execute on function privado.inquilinos_que_sou() from public;
revoke execute on function privado.contratos_que_tenho() from public;
revoke execute on function privado.inquilinos_que_vejo() from public;
revoke execute on function privado.casas_onde_moro() from public;
revoke execute on function privado.proprietarios_das_minhas_casas() from public;
revoke execute on function privado.rascunhos_que_assinei() from public;
revoke execute on function privado.pastas_do_inquilino() from public;
grant execute on function privado.inquilinos_que_sou() to authenticated;
grant execute on function privado.contratos_que_tenho() to authenticated;
grant execute on function privado.inquilinos_que_vejo() to authenticated;
grant execute on function privado.casas_onde_moro() to authenticated;
grant execute on function privado.proprietarios_das_minhas_casas() to authenticated;
grant execute on function privado.rascunhos_que_assinei() to authenticated;
grant execute on function privado.pastas_do_inquilino() to authenticated;

-- --- As regras de acesso -------------------------------------------------------------
-- Cada tabela que o inquilino lê troca a regra única da gestão ("lê e escreve")
-- por quatro: ler, para a gestão ou para o inquilino; e criar, mudar e apagar, só
-- para a gestão. Uma regra só por operação, para a base não avaliar duas a cada
-- linha lida.

do $$
declare
  gestao constant text := '(organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()))';
  t record;
  p record;
begin
  for t in
    select * from (values
      ('inquilinos', 'id in (select privado.inquilinos_que_vejo())'),
      ('contratos', 'id in (select privado.contratos_que_tenho())'),
      ('contrato_titulares', 'contrato_id in (select privado.contratos_que_tenho())'),
      ('pagamentos', 'contrato_id in (select privado.contratos_que_tenho())'),
      ('recibos', 'contrato_id in (select privado.contratos_que_tenho())'),
      ('marcas_de_pagamento', 'contrato_id in (select privado.contratos_que_tenho())'),
      ('destinos_das_caucoes', 'contrato_id in (select privado.contratos_que_tenho())'),
      ('documentos', 'contrato_id in (select privado.contratos_que_tenho()) or casa_id in (select privado.casas_onde_moro())'),
      ('casas', 'id in (select privado.casas_onde_moro())'),
      ('unidades', 'casa_id in (select privado.casas_onde_moro())'),
      ('zonas', 'casa_id in (select privado.casas_onde_moro())'),
      ('casa_proprietarios', 'casa_id in (select privado.casas_onde_moro())'),
      ('proprietarios', 'id in (select privado.proprietarios_das_minhas_casas())'),
      ('rascunhos', 'id in (select privado.rascunhos_que_assinei())'),
      ('convites', 'rascunho_id in (select privado.rascunhos_que_assinei())')
    ) as v(tabela, do_inquilino)
  loop
    for p in
      select policyname from pg_policies
      where schemaname = 'public' and tablename = t.tabela and policyname like 'A gestão da organização lê e escreve%'
    loop
      execute format('drop policy %I on public.%I', p.policyname, t.tabela);
    end loop;
    execute format('create policy %I on public.%I for select to authenticated using (%s or %s)',
      'A gestão e o inquilino leem ' || t.tabela, t.tabela, gestao, t.do_inquilino);
    execute format('create policy %I on public.%I for insert to authenticated with check %s',
      'A gestão cria ' || t.tabela, t.tabela, gestao);
    execute format('create policy %I on public.%I for update to authenticated using %s with check %s',
      'A gestão muda ' || t.tabela, t.tabela, gestao, gestao);
    execute format('create policy %I on public.%I for delete to authenticated using %s',
      'A gestão apaga ' || t.tabela, t.tabela, gestao);
  end loop;
end;
$$;

-- Os ficheiros dos contratos: a gestão, e o inquilino os dos seus.
drop policy "A gestão lê os ficheiros dos contratos" on storage.objects;
create policy "A gestão e o inquilino leem os ficheiros dos contratos"
  on storage.objects for select to authenticated
  using (bucket_id = 'contratos' and (
    (storage.foldername(name))[1] in (select privado.minhas_organizacoes())
    or (select privado.e_superadmin())
    or (storage.foldername(name))[2] in (select privado.pastas_do_inquilino())));

-- --- A conta nasce no convite ----------------------------------------------------------
-- O formulário manda, com o registo, o tipo "inquilino" e o token. A conta liga-se
-- ao convite se ele estiver confirmado, ainda sem conta, e com o mesmo email que a
-- pessoa confirmou; e, se o contrato já estiver assinado, à pessoa que ela passou
-- a ser, se ainda não tiver conta. Sem isso não se cria a conta: um registo que
-- não se liga a nada era uma conta sem onde entrar.
create or replace function privado.ao_criar_utilizador()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  dados jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  nome_da_pessoa text := left(coalesce(nullif(btrim(dados ->> 'nome'), ''), split_part(new.email, '@', 1)), 120);
  nova text;
  convite public.convites;
begin
  if dados ->> 'tipo' = 'gestao' then
    insert into public.organizacoes (nome, criada_por)
    values (left(coalesce(nullif(btrim(dados ->> 'organizacao'), ''), nome_da_pessoa), 120), new.id)
    returning id into nova;
    insert into public.membros (organizacao_id, user_id, papel, nome)
    values (nova, new.id, case when dados ->> 'papel' = 'gestor' then 'gestor' else 'proprietario' end, nome_da_pessoa);
  elsif dados ->> 'tipo' = 'inquilino' then
    select * into convite from public.convites c
    where c.token = dados ->> 'convite'
      and c.preenchido_em is not null
      and c.user_id is null
      and lower(btrim(c.dados ->> 'email')) = lower(new.email)
    for update;
    if not found then
      raise exception 'Este convite não aceita uma conta nova.' using errcode = 'P0001';
    end if;
    update public.convites set user_id = new.id where token = convite.token;
    if convite.inquilino_id is not null then
      update public.inquilinos set user_id = new.id
      where id = convite.inquilino_id and organizacao_id = convite.organizacao_id and user_id is null;
    end if;
  end if;
  return new;
end;
$$;

-- --- A conta, com as organizações onde se é inquilino ----------------------------------
-- O inquilino não é membro de nenhuma organização, e não lê a linha dela (tem a
-- comissão, que é da gestão). As organizações onde mora contam-se aqui, com o
-- nome que deu no convite ou o que a gestão tem dele.
create function privado.organizacoes_do_inquilino()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', o.id,
    'nome', o.nome,
    'demonstracao', o.demonstracao,
    'papel', 'inquilino',
    'nome_do_membro', x.nome
  ) order by o.criada_em), '[]'::jsonb)
  from (
    select distinct on (organizacao_id) organizacao_id, nome
    from (
      select i.organizacao_id, i.nome, 1 as prioridade
      from public.inquilinos i where i.user_id = (select auth.uid())
      union all
      select c.organizacao_id, coalesce(nullif(btrim(c.dados ->> 'nome'), ''), c.nome), 2
      from public.convites c where c.user_id = (select auth.uid())
    ) todas
    order by organizacao_id, prioridade
  ) x
  join public.organizacoes o on o.id = x.organizacao_id
  where not exists (
    select 1 from public.membros m where m.organizacao_id = o.id and m.user_id = (select auth.uid())
  );
$$;
revoke execute on function privado.organizacoes_do_inquilino() from public;
grant execute on function privado.organizacoes_do_inquilino() to authenticated;

create or replace function public.a_minha_conta()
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
    ), '[]'::jsonb) || privado.organizacoes_do_inquilino()
  );
$$;

-- --- O convite diz se já tem conta ------------------------------------------------------
create or replace function public.convite_por_token(chave_do_convite text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'convite', jsonb_build_object(
      'token', c.token, 'nome', c.nome, 'email', c.email, 'criado_em', c.criado_em, 'aberto_em', c.aberto_em,
      'preenchido_em', c.preenchido_em, 'dados', c.dados, 'tem_conta', c.user_id is not null
    ),
    'rascunho', jsonb_build_object(
      'id', r.id, 'unidade_id', r.unidade_id, 'inicio', r.inicio, 'duracao_meses', r.duracao_meses, 'fim', r.fim,
      'renda_habitacional', r.renda_habitacional, 'provisao_de_consumos', r.provisao_de_consumos,
      'taxa_de_servicos', r.taxa_de_servicos, 'caucao', r.caucao, 'criado_em', r.criado_em, 'gerado_em', r.gerado_em,
      'enviado_para_assinatura_em', r.enviado_para_assinatura_em, 'assinado_em', r.assinado_em,
      'titulares', (select count(*) from public.convites x where x.rascunho_id = r.id),
      'preenchidos', (select count(*) from public.convites x where x.rascunho_id = r.id and x.preenchido_em is not null)
    ),
    'unidade', jsonb_build_object('nome', u.nome, 'tipo', u.tipo),
    'casa', jsonb_build_object(
      'nome', ca.nome, 'morada', ca.morada, 'localidade', ca.localidade, 'tipologia', ca.tipologia,
      'regime', ca.regime, 'conta_iban', ca.conta_iban, 'conta_titular', ca.conta_titular
    )
  )
  from public.convites c
  join public.rascunhos r on r.id = c.rascunho_id
  join public.unidades u on u.id = r.unidade_id
  join public.casas ca on ca.id = u.casa_id
  where c.token = chave_do_convite;
$$;
