-- O registo pelo email primeiro, quarta parte (16 de outubro de 2026): o que a terceira revisão adversarial
-- confirmou, do lado da base.
--
-- 1. A junção ao convite da contratação verifica-se antes de mexer na conta, como o convite para a app
--    (aceitar_convite_de_acesso com so_verificar): a app escolhe a palavra-passe e fecha as outras sessões antes de
--    ligar, e uma recusa previsível (a conta da gestão da organização do convite, a demonstração, o email da pessoa
--    mudado) chegava depois, com a conta já mexida. As verificações passam para privado.conferir_ligacao_ao_convite,
--    que as duas funções chamam: privado.ligar_conta_ao_convite, como antes, e privado.verificar_ligacao_ao_convite,
--    que não escreve nada e não confere as outras sessões, que a app fecha a seguir. O nome é outro, e não um
--    segundo argumento da que existe, para não se apagar nenhuma função.
-- 2. O gatilho que recusa mudar o email deixa passar o apagar suave do Supabase Auth, que ofusca o email_change ao
--    escrever o deleted_at. A app e o painel apagam a sério, mas um apagar suave não pode falhar por isto.

create function privado.conferir_ligacao_ao_convite(chave text, com_sessoes boolean)
returns public.convites
language plpgsql
security definer
set search_path = ''
as $$
declare
  eu uuid := auth.uid();
  amr jsonb := coalesce(auth.jwt() -> 'amr', '[]'::jsonb);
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
  -- A repetição, com o convite já desta conta, responde antes das outras verificações.
  if convite.user_id = eu then
    return convite;
  end if;
  if convite.user_id is not null then
    raise exception 'Este convite já tem uma conta.' using errcode = 'P0001';
  end if;
  -- O amr vem como [{"method": "otp", ...}] ou, no formato do RFC 8176, como ["otp"].
  if jsonb_typeof(amr) <> 'array' or not exists (
    select 1 from jsonb_array_elements(amr) e
    where coalesce(e ->> 'method', e #>> '{}') in ('otp', 'magiclink', 'email/signup', 'recovery', 'invite', 'email_change')
  ) then
    raise exception 'Para juntar a conta a este contrato, entre pela ligação que lhe chegou por email.' using errcode = 'P0001';
  end if;
  if com_sessoes and exists (
    select 1 from auth.sessions s
    where s.user_id = eu and s.id::text <> coalesce(auth.jwt() ->> 'session_id', '')
  ) then
    raise exception 'Há outra sessão aberta nesta conta. Tente outra vez: as outras sessões fecham-se ao guardar.' using errcode = 'P0001';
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
  if convite.inquilino_id is not null and not exists (
    select 1 from public.inquilinos i
    where i.id = convite.inquilino_id and i.organizacao_id = convite.organizacao_id
      and lower(btrim(i.email)) = lower(conta.email)
  ) then
    raise exception 'O email desta pessoa mudou depois do convite: peça à gestão da casa a ligação para a app.' using errcode = 'P0001';
  end if;
  return convite;
end;
$$;

revoke execute on function privado.conferir_ligacao_ao_convite(text, boolean) from public, anon, authenticated;

create or replace function privado.ligar_conta_ao_convite(chave text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  eu uuid := auth.uid();
  convite public.convites;
  o_email text;
begin
  convite := privado.conferir_ligacao_ao_convite(chave, true);
  if convite.user_id = eu then
    return jsonb_build_object('organizacao', convite.organizacao_id);
  end if;
  select lower(u.email) into o_email from auth.users u where u.id = eu;
  update public.convites c set user_id = eu where c.token = convite.token;
  if convite.inquilino_id is not null then
    update public.inquilinos i set user_id = eu
    where i.id = convite.inquilino_id and i.organizacao_id = convite.organizacao_id and i.user_id is null
      and lower(btrim(i.email)) = o_email;
  end if;
  return jsonb_build_object('organizacao', convite.organizacao_id);
end;
$$;

create function privado.verificar_ligacao_ao_convite(chave text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  convite public.convites;
begin
  convite := privado.conferir_ligacao_ao_convite(chave, false);
  return jsonb_build_object('organizacao', convite.organizacao_id);
end;
$$;

revoke execute on function privado.verificar_ligacao_ao_convite(text) from public, anon;
grant execute on function privado.verificar_ligacao_ao_convite(text) to authenticated;

create function public.verificar_ligacao_ao_convite(chave text)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select privado.verificar_ligacao_ao_convite(chave);
$$;

revoke execute on function public.verificar_ligacao_ao_convite(text) from public, anon;
grant execute on function public.verificar_ligacao_ao_convite(text) to authenticated;

create or replace function privado.recusar_mudanca_de_email()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.deleted_at is not null then
    return new;
  end if;
  raise exception 'A app não muda o email de uma conta.' using errcode = 'P0001';
end;
$$;
