-- O telemóvel passa a opcional no pedido do relatório da calculadora do site. A restrição do tamanho (9 a 30) fica, e
-- deixa passar o vazio (null).
alter table public.leads_do_site alter column telefone drop not null;
