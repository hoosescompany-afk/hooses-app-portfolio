-- As instruções: a pasta onde a gestão guarda os ficheiros (21 de outubro de 2026). Em
-- privado.pasta_de_instrucao_que_gero, o parâmetro nome confundia-se, dentro da consulta às casas, com a coluna nome
-- da casa, e a função dizia sempre que não: nenhum ficheiro se guardava. O corpo passa a ler o parâmetro por $1.

create or replace function privado.pasta_de_instrucao_que_gero(nome text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select array_length(storage.foldername($1), 1) = 3
    and ((storage.foldername($1))[1] in (select privado.minhas_organizacoes()) or privado.e_superadmin())
    and exists (select 1 from public.casas c
      where c.id = (storage.foldername($1))[2] and c.organizacao_id = (storage.foldername($1))[1])
    and ((storage.foldername($1))[3] ~ '^in-[a-z0-9]{10}$'
      or exists (select 1 from public.instrucoes i
        where i.id = (storage.foldername($1))[3] and i.casa_id = (storage.foldername($1))[2]
          and i.apagado_em is null));
$$;
