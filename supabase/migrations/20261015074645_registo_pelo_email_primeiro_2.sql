-- O que a revisão adversarial do registo pelo email primeiro (20261015061158) confirmou, do lado da base.
--
-- 1. O gatilho que anula a palavra-passe ao confirmar o email passa a fazê-lo só quando a confirmação veio de
--    uma ligação mandada por email (confirmation_sent_at ou recovery_sent_at): é aí que alguém pode ter escrito
--    a palavra-passe antes de o dono provar a caixa de correio. Uma conta criada no painel do Supabase com
--    "Auto Confirm User" (o INSERT com a palavra-passe e depois um UPDATE só de email_confirmed_at) já não fica
--    sem ela. A cláusula WHEN fica como estava, para não se apagar o gatilho: a condição nova vive no corpo.
-- 2. A conta deixa de se ligar ao convite da contratação no registo. O privado.ao_criar_utilizador decidia-o
--    pelos metadados de quem fazia o registo, e qualquer gestão podia prender a sua organização a um email que
--    não era seu: preenchia o seu próprio convite com esse email e pedia a ligação com o token. Agora liga-a
--    privado.ligar_conta_ao_convite, chamada com a sessão de quem provou o email, quando essa pessoa a pede na
--    página do convite; e recusa a demonstração, cujos inquilinos são de exemplo, e as contas da gestão da
--    organização, como aceitar_convite_de_acesso. O gatilho fica, sem nada para fazer.
-- 3. A conta diz se já tem palavra-passe (a_minha_conta, 'palavra_passe'), para a app a pedir a quem ainda não
--    a escolheu, em vez de lhe oferecer "seguir sem mudar" uma palavra-passe que não existe.

create or replace function privado.anular_palavra_passe_por_provar()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.confirmation_sent_at is null and old.recovery_sent_at is null then
    return new;
  end if;
  new.encrypted_password := null;
  return new;
end;
$$;

create or replace function privado.ao_criar_utilizador()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Desde 15 de outubro de 2026 não faz nada: a organização da gestão nasce com a sessão
  -- (criar_organizacao) e a conta do inquilino liga-se ao convite pela ligar_conta_ao_convite.
  return new;
end;
$$;

-- Se a conta de agora já tem palavra-passe. A de quem só entrou pela ligação do email, ou pelo Google, não tem.
create function privado.tenho_palavra_passe()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select coalesce(u.encrypted_password, '') <> '' from auth.users u where u.id = (select auth.uid())), false);
$$;

revoke execute on function privado.tenho_palavra_passe() from public, anon;
grant execute on function privado.tenho_palavra_passe() to authenticated;

create or replace function public.a_minha_conta()
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'superadmin', exists (select 1 from public.superadmins s where s.user_id = (select auth.uid())),
    'palavra_passe', privado.tenho_palavra_passe(),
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

-- A conta de agora liga-se ao convite da contratação: o futuro inquilino voltou pela ligação do email, ou já
-- tinha sessão, e pediu-o na página do convite. A conta tem o email que a pessoa confirmou no convite, e o
-- email está confirmado: é dela. Devolve a organização.
create function privado.ligar_conta_ao_convite(chave text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  eu uuid := auth.uid();
  conta auth.users;
  convite public.convites;
begin
  if eu is null then
    raise exception 'Entre pela ligação que lhe chegou por email.' using errcode = 'P0001';
  end if;
  select * into conta from auth.users u where u.id = eu;
  if conta.email_confirmed_at is null then
    raise exception 'Falta confirmar o email: abra a ligação que lhe chegou.' using errcode = 'P0001';
  end if;
  select * into convite from public.convites c where c.token = chave for update;
  if not found then
    raise exception 'Esta ligação não abre nenhum convite.' using errcode = 'P0001';
  end if;
  if convite.user_id = eu then
    return jsonb_build_object('organizacao', convite.organizacao_id);
  end if;
  if convite.user_id is not null then
    raise exception 'Este convite já tem uma conta.' using errcode = 'P0001';
  end if;
  if convite.preenchido_em is null then
    raise exception 'Confirme primeiro os seus dados neste convite.' using errcode = 'P0001';
  end if;
  if lower(btrim(coalesce(convite.dados ->> 'email', ''))) <> lower(conta.email) then
    raise exception 'Este convite é para %: entre com a conta desse email.', convite.dados ->> 'email' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.organizacoes o where o.id = convite.organizacao_id and o.demonstracao) then
    raise exception 'Na demonstração, os inquilinos são de exemplo e não têm conta própria.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.membros m where m.organizacao_id = convite.organizacao_id and m.user_id = eu) then
    raise exception 'Esta conta é da gestão desta organização: o convite é para a conta do inquilino.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.inquilinos i
    where i.organizacao_id = convite.organizacao_id and i.user_id = eu and lower(btrim(i.email)) <> lower(conta.email)
  ) then
    raise exception 'Esta conta já é de outra pessoa desta organização.' using errcode = 'P0001';
  end if;
  update public.convites c set user_id = eu where c.token = convite.token;
  if convite.inquilino_id is not null then
    update public.inquilinos i set user_id = eu
    where i.id = convite.inquilino_id and i.organizacao_id = convite.organizacao_id and i.user_id is null;
  end if;
  return jsonb_build_object('organizacao', convite.organizacao_id);
end;
$$;

revoke execute on function privado.ligar_conta_ao_convite(text) from public, anon;
grant execute on function privado.ligar_conta_ao_convite(text) to authenticated;

create function public.ligar_conta_ao_convite(chave text)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select privado.ligar_conta_ao_convite(chave);
$$;

revoke execute on function public.ligar_conta_ao_convite(text) from public, anon;
grant execute on function public.ligar_conta_ao_convite(text) to authenticated;
