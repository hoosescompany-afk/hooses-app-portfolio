-- As contas do excedente: desfazer uma importação depois de os meses lhe terem lançado consumos (caderno
-- `docs/cadernos/2026-10-22-contas-do-excedente.md`, decisão 11; achado da revisão adversarial).
--
-- **Aplica-se no editor de SQL do Supabase, e não pelo conector**: apaga lançamentos, e o conector pede confirmação a
-- qualquer instrução que apague (a pergunta não chega ao Bruno). Aplica-se depois da migração dos gatilhos
-- (`20261027185944_excedente_8_os_gatilhos_e_a_madrugada.sql`).
--
-- Com os gatilhos ligados, importar um contrato numa casa com facturas fecha ou refaz os meses dele, e o contrato fica
-- com lançamentos (também a zero), e às vezes com acertos do congelado e pagamentos de dívidas. As chaves estrangeiras
-- não deixavam apagá-lo, e "Desfazer importação" dava um erro sem explicação. Agora:
--
-- - se algum consumo dele, ou de outro contrato numa renda ou na caução dele, já entrou numa renda vencida, na caução ou
--   numa dívida, ou é uma devolução, recusa-se com a razão;
-- - senão, os consumos de outros contratos que iam para uma renda ou para a caução dele passam para onde iriam sem ele
--   (a caução aberta de quem os paga, ou a dívida), os dele saem com ele, e saem também os acertos do congelado e os
--   pagamentos de dívidas dele, como a liquidação e a saída, que já saíam em cascata;
-- - e os meses fechados que ele tocava contam-se outra vez sem ele (refazem-se, ou lançam a diferença aos outros
--   contratos, como sempre). Um mês por fechar fecha-se de madrugada, se ficou completo sem ele.

create or replace function privado.contrato_sai_dos_consumos()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  l public.lancamentos_de_consumos;
  d record;
  dele_liquidacoes text[];
  dele_acertos bigint[];
begin
  if exists (
    select 1 from public.lancamentos_de_consumos x
    join public.meses_de_consumos v on v.id = x.mes_id
    where v.desfeito_em is null and x.lancado <> 0
      and (x.contrato_id = old.id or x.renda_contrato_id = old.id or x.caucao_contrato_id = old.id)
      and privado.lancamento_entrou(x, hoje)
  ) then
    raise exception 'Os consumos deste contrato já entraram numa renda vencida, na caução ou numa dívida: a importação já não se desfaz.'
      using errcode = 'P0001';
  end if;
  select coalesce(array_agg(q.id), '{}') into dele_liquidacoes from public.liquidacoes q where q.contrato_id = old.id;
  select coalesce(array_agg(a.id), '{}') into dele_acertos from public.acertos_do_congelado a where a.contrato_id = old.id;
  -- Os de outros contratos que iam para uma renda ou para a caução dele (o renovado, numa renovação importada) passam
  -- para onde iriam sem ele. Numa vez desfeita só se mudam para a chave estrangeira deixar apagar: já não contam.
  for l in
    select x.* from public.lancamentos_de_consumos x
    where x.contrato_id <> old.id and (x.renda_contrato_id = old.id or x.caucao_contrato_id = old.id)
  loop
    select * into d from privado.destino_do_excedente(l.contrato_id, l.lancado, hoje, true);
    if d.caucao_contrato_id = old.id then
      d.destino := case when l.lancado > 0 then 'divida' else 'devolver' end;
      d.caucao_contrato_id := null;
    end if;
    update public.lancamentos_de_consumos x
    set destino = d.destino, renda_contrato_id = null, renda_mes = null, caucao_contrato_id = d.caucao_contrato_id,
      reencaminhado_em = now(), na_liquidacao = null, no_acerto = null
    where x.id = l.id;
  end loop;
  -- O que ainda apontava para a liquidação ou para os acertos dele (só em vezes desfeitas, que nas outras já entrou).
  update public.lancamentos_de_consumos x set na_liquidacao = null
  where x.na_liquidacao = any (dele_liquidacoes);
  update public.lancamentos_de_consumos x set no_acerto = null
  where x.no_acerto = any (dele_acertos);
  delete from public.lancamentos_de_consumos x where x.contrato_id = old.id;
  delete from public.acertos_do_congelado a where a.contrato_id = old.id;
  delete from public.pagamentos_de_dividas p where p.contrato_id = old.id;
  return old;
end;
$function$;

create or replace function privado.contrato_saiu_dos_consumos()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  casa text;
  m date;
begin
  select u.casa_id into casa from public.unidades u where u.id = old.unidade_id and u.organizacao_id = old.organizacao_id;
  if casa is null then
    return null;
  end if;
  -- Só os meses que já estão fechados: os outros fecham-se no gesto seguinte ou de madrugada. Na reposição da
  -- demonstração, que apaga os meses antes dos contratos, não há nenhum.
  for m in
    select distinct v.mes from public.meses_de_consumos v
    where v.casa_id = casa and v.desfeito_em is null
      and v.mes between date_trunc('month', old.inicio)::date and date_trunc('month', coalesce(old.termina_em, old.fim))::date
    order by v.mes
  loop
    perform privado.atualizar_mes(casa, m, 'importacao_desfeita:' || old.id);
  end loop;
  return null;
end;
$function$;

revoke all on function privado.contrato_sai_dos_consumos() from public, anon, authenticated;
revoke all on function privado.contrato_saiu_dos_consumos() from public, anon, authenticated;

create trigger contratos_saem_dos_consumos
  before delete on public.contratos
  for each row execute function privado.contrato_sai_dos_consumos();
create trigger contratos_sairam_dos_consumos
  after delete on public.contratos
  for each row execute function privado.contrato_saiu_dos_consumos();
