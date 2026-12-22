-- O registo pelo email primeiro, terceira parte (15 de outubro de 2026): o que a segunda revisão adversarial
-- confirmou, do lado da base.
--
-- 1. A conta liga-se ao convite da contratação como se liga ao convite para a app (aceitar_convite_de_acesso):
--    com uma sessão aberta pela ligação de um email (o amr do token) e sem outra sessão aberta na conta. Sem
--    isso, quem soubesse a palavra-passe de uma conta, ou lá tivesse uma sessão aberta, passava a ver a casa
--    nova quando o dono juntasse a conta ao contrato. A repetição, com o convite já desta conta, responde antes
--    destas verificações, para a app poder pedir a organização sem uma sessão da ligação.
-- 2. A pessoa do contrato só passa a esta conta se o email dela ainda for o da conta, como em
--    ligar_contas_do_rascunho e em aceitar_convite_de_acesso. O email do convite fica como a pessoa o confirmou,
--    e a gestão pode ter-lhe mudado o email na ficha depois: quem herdasse a caixa antiga, onde está a ligação do
--    convite, ficava com a casa, e o dono ficava de fora. Com o email mudado, o convite não se liga, e a pessoa
--    entra pelo convite para a app.
-- 3. A app não muda o email de uma conta, e a base recusa o pedido. Por uma mudança de email confirmada, uma conta
--    que já tinha palavra-passe e sessão (uma anónima, se um dia se ligar) ficava com o email de outra pessoa
--    sem passar pelo gatilho que anula, ao confirmar, a palavra-passe escrita antes de se provar o email. Passam
--    a confirmação da mudança e o UpdatePassword, que escrevem o email_change vazio, e a mudança feita no painel
--    do Supabase, que escreve o email directamente.

create or replace function privado.ligar_conta_ao_convite(chave text)
returns jsonb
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
  if convite.user_id = eu then
    return jsonb_build_object('organizacao', convite.organizacao_id);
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
  if exists (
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
  update public.convites c set user_id = eu where c.token = convite.token;
  if convite.inquilino_id is not null then
    update public.inquilinos i set user_id = eu
    where i.id = convite.inquilino_id and i.organizacao_id = convite.organizacao_id and i.user_id is null
      and lower(btrim(i.email)) = lower(conta.email);
  end if;
  return jsonb_build_object('organizacao', convite.organizacao_id);
end;
$$;

create function privado.recusar_mudanca_de_email()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'A app não muda o email de uma conta.' using errcode = 'P0001';
end;
$$;

revoke execute on function privado.recusar_mudanca_de_email() from public, anon, authenticated;

create trigger recusar_mudanca_de_email
  before update of email_change on auth.users
  for each row
  when (coalesce(new.email_change, '') <> '' and new.email_change is distinct from old.email_change)
  execute function privado.recusar_mudanca_de_email();
