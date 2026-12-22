-- As leads do site passam para a folha do Google "Leads do site" (função lead-do-site, docs/folha-das-leads/).
-- na_folha_em diz quando a folha confirmou que a recebeu; vazia, a lead vai com o pedido seguinte.
alter table public.leads_do_site add column if not exists na_folha_em timestamptz;
