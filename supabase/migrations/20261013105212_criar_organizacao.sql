-- Fase 6 da passagem ao servidor: uma conta que entra sem organização — quem cria a conta com o
-- Google, que não passa pelo formulário de registo da app — cria a sua, como o registo cria
-- (privado.ao_criar_utilizador): a organização, o membro e a gestora.

create function privado.criar_organizacao(nome text, organizacao text, papel text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  eu uuid := (select auth.uid());
  nome_da_pessoa text;
  nome_da_organizacao text;
  nova text;
begin
  if eu is null then
    raise exception 'Entre com a sua conta antes de criar a organização.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.membros m where m.user_id = eu)
    or exists (select 1 from public.superadmins s where s.user_id = eu) then
    raise exception 'Esta conta já pertence a uma organização.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.inquilinos i where i.user_id = eu) then
    raise exception 'Esta conta é de um inquilino: entra na casa onde mora.' using errcode = 'P0001';
  end if;
  nome_da_pessoa := left(coalesce(
    nullif(btrim(nome), ''),
    (select split_part(u.email, '@', 1) from auth.users u where u.id = eu)
  ), 120);
  if nome_da_pessoa is null or nome_da_pessoa = '' then
    raise exception 'Falta o nome.' using errcode = 'P0001';
  end if;
  nome_da_organizacao := left(coalesce(nullif(btrim(organizacao), ''), nome_da_pessoa), 120);
  insert into public.organizacoes (nome, criada_por)
  values (nome_da_organizacao, eu)
  returning id into nova;
  insert into public.membros (organizacao_id, user_id, papel, nome)
  values (nova, eu, case when papel = 'gestor' then 'gestor' else 'proprietario' end, nome_da_pessoa);
  insert into public.entidades_gestoras (organizacao_id, marca, contacto, mudado_por)
  values (nova, nullif(left(btrim(nome_da_organizacao), 80), ''), nullif(btrim(nome_da_pessoa), ''), eu);
  return nova;
end;
$$;
revoke execute on function privado.criar_organizacao(text, text, text) from public, anon;
grant execute on function privado.criar_organizacao(text, text, text) to authenticated;

create function public.criar_organizacao(nome text, organizacao text, papel text)
returns text
language sql
security invoker
set search_path = ''
as $$ select privado.criar_organizacao(nome, organizacao, papel); $$;
revoke execute on function public.criar_organizacao(text, text, text) from public, anon;
grant execute on function public.criar_organizacao(text, text, text) to authenticated;
