-- A caixa de entrada da gestão, parte 4: a versão de dois argumentos da marca diz para recarregar (verificação de 27 de
-- outubro de 2026).
--
-- A parte 3 tirou o `execute` à versão antiga de `dar_conversa_por_tratada`, para um separador aberto com a app de
-- antes não marcar às cegas. A recusa que lhe chegava era a de uma permissão em falta ("Esta conta não pode mudar os
-- dados desta organização."), falsa e sem dizer o que fazer. Agora a versão pública de dois argumentos devolve a frase
-- certa, e a privada continua sem `execute`. Troca-se o corpo, e não se apaga nada.

create or replace function public.dar_conversa_por_tratada(casa text, inquilino text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'A app foi actualizada. Recarregue a página para marcar esta conversa.' using errcode = 'P0001';
end;
$$;
grant execute on function public.dar_conversa_por_tratada(text, text) to authenticated;
