-- A casa de uma fotografia de uma unidade é a casa dessa unidade: a base preenche-a, e quem
-- guarda a fotografia de um quarto só diz o quarto.

create function privado.casa_da_fotografia()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.unidade_id is not null then
    select u.casa_id into new.casa_id from public.unidades u
    where u.id = new.unidade_id and u.organizacao_id = new.organizacao_id;
  end if;
  return new;
end;
$$;
revoke execute on function privado.casa_da_fotografia() from public;

create trigger casa_da_fotografia
  before insert or update of unidade_id, casa_id on public.fotografias
  for each row execute function privado.casa_da_fotografia();
