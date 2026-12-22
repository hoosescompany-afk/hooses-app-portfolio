-- O cêntimo que sobra desempata pelo id na ordem dos códigos dos caracteres, como a app (src/dados/contaDoMes.ts): a
-- ordem da língua da base põe "ct-a" e "cta" noutra ordem.
create or replace function privado.repartir(ids text[], numeradores numeric[], den numeric, total numeric)
 returns numeric[]
 language plpgsql
 immutable
 set search_path to ''
as $function$
declare
  n integer := coalesce(array_length(ids, 1), 0);
  resultado numeric[] := '{}'::numeric[];
  sobra numeric;
  i integer;
  ordem integer;
begin
  for i in 1 .. n loop
    resultado := resultado || div(numeradores[i], den);
  end loop;
  sobra := total - coalesce((select sum(x) from unnest(resultado) as x), 0);
  for ordem in
    select t.o::integer from unnest(numeradores, ids) with ordinality as t(num, id, o)
    order by mod(t.num, den) desc, t.id collate "C"
    limit greatest(sobra, 0)::integer
  loop
    resultado[ordem] := resultado[ordem] + 1;
  end loop;
  return resultado;
end;
$function$;
revoke all on function privado.repartir(text[], numeric[], numeric, numeric) from public, anon, authenticated;
