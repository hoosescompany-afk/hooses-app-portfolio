-- Fase 6 da passagem ao servidor: com a confirmação do email ligada no Supabase (13 de outubro de 2026),
-- uma conta liga-se ao inquilino que tem o seu email, em qualquer organização, sem precisar de convite.
-- Só com o email confirmado: é a prova de que a caixa de correio é de quem criou a conta. Sem isso,
-- qualquer pessoa criava uma conta com o email de um inquilino e entrava na casa dele.
--
-- Liga-se nos dois sentidos, porque a conta e o inquilino podem nascer por qualquer ordem:
--  - quando o email de uma conta fica confirmado (o "Sou inquilino" do Criar conta, o Google, que já
--    chega confirmado, ou um email mudado e confirmado), aos inquilinos que já existem com ele;
--  - quando um inquilino nasce ou muda de email (um contrato importado, assinado ou escrito pela
--    gestão), à conta confirmada que já existe com ele.
-- Nunca desliga nem troca: um inquilino que já tem conta fica com ela. A organização de demonstração
-- fica de fora: os emails dela são de exemplo, e um domínio de exemplo pode ter dono.

create function privado.ao_confirmar_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email_confirmed_at is not null
    and new.email is not null
    and (tg_op = 'INSERT'
      or old.email_confirmed_at is null
      or old.email is distinct from new.email) then
    update public.inquilinos i
    set user_id = new.id
    where i.user_id is null
      and lower(btrim(i.email)) = lower(btrim(new.email))
      and i.organizacao_id in (select o.id from public.organizacoes o where not o.demonstracao);
  end if;
  return new;
end;
$$;
revoke execute on function privado.ao_confirmar_email() from public, anon, authenticated;

create trigger ao_confirmar_email
after insert or update of email_confirmed_at, email on auth.users
for each row execute function privado.ao_confirmar_email();

create function privado.inquilino_com_conta()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.user_id is null
    and new.email is not null
    and (tg_op = 'INSERT' or old.email is distinct from new.email)
    and not exists (select 1 from public.organizacoes o where o.id = new.organizacao_id and o.demonstracao) then
    select u.id into new.user_id
    from auth.users u
    where u.email_confirmed_at is not null
      and lower(btrim(u.email)) = lower(btrim(new.email))
    limit 1;
  end if;
  return new;
end;
$$;
revoke execute on function privado.inquilino_com_conta() from public, anon, authenticated;

create trigger inquilino_com_conta
before insert or update of email on public.inquilinos
for each row execute function privado.inquilino_com_conta();
