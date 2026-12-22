-- A porta do registo, fechada na base (estava no "Por decidir" do CLAUDE.md, "A mesma porta noutros dois
-- sítios"). O "Criar conta" da gestão e o "Crie a sua conta" do fim do convite pediam a palavra-passe antes de o
-- email se confirmar, e o Supabase não a troca numa conta por confirmar: quem registasse primeiro o email de
-- outra pessoa, com uma palavra-passe sua, ficava com a conta quando o dono a confirmasse.
--
-- 1. Confirmar o email anula a palavra-passe que lá estava. Quem a escreveu não provou a caixa de correio; quem a
--    confirma prova-a, e escolhe a sua com a sessão que a ligação abre. É o que o Supabase já faz quando junta o
--    Google a uma conta por confirmar (RemoveUnconfirmedIdentities, internal/models/user.go), e põe-na a NULL como
--    ele: o Authenticate recusa uma palavra-passe nula. Só na primeira confirmação (uma mudança de email numa
--    conta confirmada não toca), e não quando a mesma instrução escreve uma palavra-passe nova (o painel, ao criar
--    ou confirmar uma conta com palavra-passe). Um convite do painel do Supabase com palavra-passe perdê-la-ia: a
--    app não os usa.
-- 2. A organização da gestão já não nasce no registo: nasce com a sessão, por criar_organizacao, que é o que o
--    passo da ligação chama (src/paginas/ConcluirRegisto.tsx). O ramo do inquilino fica: a conta nova liga-se ao
--    convite ao nascer, e é do dono do email, porque só ele a confirma e confirmar anula a palavra-passe de antes.
create function privado.anular_palavra_passe_por_provar()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.encrypted_password := null;
  return new;
end;
$$;

revoke execute on function privado.anular_palavra_passe_por_provar() from public, anon, authenticated;

create trigger anular_palavra_passe_por_provar
  before update of email_confirmed_at on auth.users
  for each row
  when (old.email_confirmed_at is null and new.email_confirmed_at is not null
    and new.encrypted_password is not distinct from old.encrypted_password)
  execute function privado.anular_palavra_passe_por_provar();

create or replace function privado.ao_criar_utilizador()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  registo jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  convite public.convites;
begin
  if registo ->> 'tipo' = 'inquilino' then
    select * into convite from public.convites c
    where c.token = registo ->> 'convite'
      and c.preenchido_em is not null
      and c.user_id is null
      and lower(btrim(c.dados ->> 'email')) = lower(new.email)
    for update;
    if not found then
      raise exception 'Este convite não aceita uma conta nova.' using errcode = 'P0001';
    end if;
    update public.convites c set user_id = new.id where c.token = convite.token;
    if convite.inquilino_id is not null then
      update public.inquilinos i set user_id = new.id
      where i.id = convite.inquilino_id and i.organizacao_id = convite.organizacao_id and i.user_id is null;
    end if;
  end if;
  return new;
end;
$$;
