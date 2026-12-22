-- A página da venda compara só rendas com rendas: a função passa a dar também a renda habitacional dos contratos de hoje.
do $$
declare d text := pg_get_functiondef('public.recebido_da_casa_a_venda'::regproc); n text;
begin
  n := replace(d, 'select distinct on (ct.unidade_id) ct.mensalidade from ct', 'select distinct on (ct.unidade_id) ct.mensalidade, ct.renda_habitacional::numeric as renda from ct');
  n := replace(n, '''total'', coalesce(sum(mensalidade), 0), ''quartos'', count(*)', '''total'', coalesce(sum(mensalidade), 0), ''renda'', coalesce(sum(renda), 0), ''quartos'', count(*)');
  if n = d or position('''renda'', coalesce' in n) = 0 or position('ct.renda_habitacional::numeric as renda' in n) = 0 then
    raise exception 'A função mudou: não encontrei os sítios a trocar.';
  end if;
  execute n;
end $$;
