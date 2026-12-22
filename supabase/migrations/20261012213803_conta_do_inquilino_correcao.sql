-- Correcção à migração das contas dos inquilinos: dentro da função, a variável
-- "dados" confundia-se com a coluna "dados" dos convites, e a base recusava todos
-- os registos de inquilinos ("column reference is ambiguous"). Passa a chamar-se
-- "registo".
create or replace function privado.ao_criar_utilizador()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  registo jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  nome_da_pessoa text := left(coalesce(nullif(btrim(registo ->> 'nome'), ''), split_part(new.email, '@', 1)), 120);
  nova text;
  convite public.convites;
begin
  if registo ->> 'tipo' = 'gestao' then
    insert into public.organizacoes (nome, criada_por)
    values (left(coalesce(nullif(btrim(registo ->> 'organizacao'), ''), nome_da_pessoa), 120), new.id)
    returning id into nova;
    insert into public.membros (organizacao_id, user_id, papel, nome)
    values (nova, new.id, case when registo ->> 'papel' = 'gestor' then 'gestor' else 'proprietario' end, nome_da_pessoa);
  elsif registo ->> 'tipo' = 'inquilino' then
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
