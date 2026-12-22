-- O mês em que o acerto dos consumos de uma casa começa na app (30 de outubro de 2026, na passagem do Base44).
-- Uma casa que vem de outra ferramenta já acertou lá os consumos de antes, e as facturas desses meses entram para
-- contar o custo nos relatórios e no gráfico do ano, sem se acertarem outra vez: sem isto, a base fechava sozinha os
-- meses antigos e lançava o excedente a quem já o pagou (e a quem já saiu). Vazio quer dizer desde a primeira factura,
-- como sempre foi. É o primeiro dia de um mês.
alter table public.casas add column acerto_desde date;
alter table public.casas add constraint casas_acerto_desde_no_dia_1
  check (acerto_desde is null or extract(day from acerto_desde) = 1);
comment on column public.casas.acerto_desde is
  'O primeiro mês com acerto dos consumos na app; os de antes contam o custo e não se acertam. Vazio: desde a primeira factura.';

-- O primeiro mês com acerto: o da primeira factura, ou o do acerto_desde da casa, se for depois. Sem facturas, nenhum,
-- como antes. Todas as contas da base passam por aqui (atualizar_mes, fechar_pendentes, fechar_com_dias_em_falta, os
-- gatilhos dos contratos e meses_das_minhas_casas).
create or replace function privado.primeiro_mes_de_consumos(casa text)
 returns date
 language sql
 stable security definer
 set search_path to ''
as $function$
  select greatest(date_trunc('month', min(f.inicio))::date, (select k.acerto_desde from public.casas k where k.id = casa))
  from public.faturas f where f.casa_id = casa and f.apagado_em is null
  having min(f.inicio) is not null
$function$;
