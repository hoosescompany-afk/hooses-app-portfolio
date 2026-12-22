-- As contas do excedente, a revisão do fecho (caderno `docs/cadernos/2026-10-22-contas-do-excedente.md`, decisões 7 a 13):
-- o que a revisão adversarial das partes 3 a 6 encontrou nas funções da parte 3
-- (`20261027162355_excedente_3_meses_e_lancamentos.sql`), antes de os gatilhos se ligarem.
--
-- - Refazer um mês guarda a renda que ele tinha escolhido, enquanto ela não vencer: a correcção de uma factura no dia 3
--   não passa o excedente de novembro para dezembro.
-- - Um mês fechado de que nada entrou, e que fica sem as facturas todas (uma factura apagada para se carregar outra
--   vez), volta a estar por completar, em vez de fechar com dias em falta sem motivo.
-- - Um mês que muda sem mudar o que cada um paga escreve a vez seguinte com a diferença a zero: o total e as facturas
--   do mês ficam certos para os Relatórios e para o residente.
-- - Uma renda que sai do contrato (uma cessação com efeito para trás) leva o excedente para a caução ou para a dívida,
--   também quando já tinha vencido; uma que a liquidação paga por inteiro leva-o para a caução do próprio contrato,
--   que o junta à parcela de consumos, mesmo com o congelado a zero; e desfazer a cessação devolve-o à renda.
-- - O bloqueio dos meses de uma casa pede primeiro os contratos dela, para não se cruzar com quem tranca um contrato.
-- - Quem fechou e quem desfez um mês guarda-se numa tabela sem chave para as contas: apagar uma conta não esbarra nela.
--
-- Sem instruções que apaguem (o conector do Supabase pede confirmação a qualquer uma, e a pergunta não chega ao Bruno).

-- 1. A autoria dos fechos. A tabela `privado.autoria_dos_meses` fica, vazia e sem uso, até uma migração que apague.
create table privado.autoria_dos_fechos (
  mes_id bigint primary key references public.meses_de_consumos (id),
  fechado_por uuid,
  desfeito_por uuid
);
alter table privado.autoria_dos_fechos enable row level security;
revoke all on table privado.autoria_dos_fechos from public, anon, authenticated;
insert into privado.autoria_dos_fechos (mes_id, fechado_por, desfeito_por)
select a.mes_id, a.fechado_por, a.desfeito_por from privado.autoria_dos_meses a
on conflict (mes_id) do nothing;

-- 2. O bloqueio dos meses de uma casa: primeiro os contratos dela (as linhas que um lançamento novo vai pedir, pela
--    chave estrangeira), e só depois o bloqueio consultivo. Quem já tranca um contrato (uma cessação) espera aqui, sem
--    ter o bloqueio dos meses, e não se cruzam.
create or replace function privado.trancar_os_meses(casa text)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  perform 1 from public.contratos c
  join public.unidades u on u.id = c.unidade_id and u.organizacao_id = c.organizacao_id
  where u.casa_id = casa
  order by c.id
  for key share of c;
  perform pg_advisory_xact_lock(hashtextextended('meses:' || casa, 0));
end;
$function$;

-- 3. Escrever uma vez, com o dia a partir do qual se procura a renda (`desde`): o do fecho de antes, num mês que se
--    refaz, para o excedente ficar na renda que já se anunciava, se ainda não venceu; hoje, nas outras.
create or replace function privado.escrever_vez_desde(
  a_casa public.casas, m date, vez integer, origem text, falta jsonb, motivo text, conta jsonb, ja jsonb, desde date)
 returns bigint
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  novo bigint;
  linha jsonb;
  excedente numeric;
  lancado numeric;
  d record;
  contrato text;
begin
  insert into public.meses_de_consumos (organizacao_id, casa_id, mes, vez, total, limite, nao_atribuido, consumos,
    dias_em_falta, motivo, faturas, contratos, origem)
  values (a_casa.organizacao_id, a_casa.id, m, vez, (conta ->> 'total')::numeric / 100,
    (conta ->> 'limite')::numeric / 100, (conta ->> 'nao_atribuido')::numeric / 100, a_casa.consumos,
    coalesce(falta, '[]'::jsonb), motivo, conta -> 'faturas', conta -> 'contratos', origem)
  returning id into novo;
  insert into privado.autoria_dos_fechos (mes_id, fechado_por) values (novo, (select auth.uid()));
  for linha in select x from jsonb_array_elements(conta -> 'contratos') as x where (x ->> 'provisao')::numeric > 0 loop
    excedente := (linha ->> 'excedente')::numeric / 100;
    lancado := excedente - coalesce((ja ->> (linha ->> 'id'))::numeric, 0);
    select * into d from privado.destino_do_excedente(linha ->> 'id', lancado, coalesce(desde, hoje), false);
    if d.destino = 'renda' and privado.vencimento_da_renda(d.renda_contrato_id, d.renda_mes) <= hoje then
      select * into d from privado.destino_do_excedente(linha ->> 'id', lancado, hoje, false);
    end if;
    insert into public.lancamentos_de_consumos (organizacao_id, mes_id, contrato_id, dias, parte, limite, excedente,
      lancado, destino, renda_contrato_id, renda_mes, caucao_contrato_id)
    values (a_casa.organizacao_id, novo, linha ->> 'id', (linha ->> 'dias')::integer, (linha ->> 'parte')::numeric / 100,
      (linha ->> 'limite')::numeric / 100, excedente, lancado, d.destino, d.renda_contrato_id, d.renda_mes,
      d.caucao_contrato_id);
  end loop;
  for contrato in select k from jsonb_object_keys(coalesce(ja, '{}'::jsonb)) as k
    where not exists (select 1 from jsonb_array_elements(conta -> 'contratos') as x
      where x ->> 'id' = k and (x ->> 'provisao')::numeric > 0) loop
    lancado := - (ja ->> contrato)::numeric;
    if lancado <> 0 then
      select * into d from privado.destino_do_excedente(contrato, lancado, hoje, false);
      insert into public.lancamentos_de_consumos (organizacao_id, mes_id, contrato_id, dias, parte, limite, excedente,
        lancado, destino, renda_contrato_id, renda_mes, caucao_contrato_id)
      values (a_casa.organizacao_id, novo, contrato, 0, 0, 0, 0, lancado, d.destino, d.renda_contrato_id, d.renda_mes,
        d.caucao_contrato_id);
    end if;
  end loop;
  return novo;
end;
$function$;

create or replace function privado.escrever_vez(
  a_casa public.casas, m date, vez integer, origem text, falta jsonb, motivo text, conta jsonb, ja jsonb)
 returns bigint
 language sql
 security definer
 set search_path to ''
as $function$
  select privado.escrever_vez_desde(a_casa, m, vez, origem, falta, motivo, conta, ja, null)
$function$;

-- 4. Atualizar um mês: fechá-lo quando fica completo; refazê-lo enquanto nada dele entrou (com a renda que tinha, ou
--    de volta a por completar se deixou de ter as facturas todas e não foi a gestão a fechá-lo com dias em falta); e,
--    depois de algo entrar, lançar a diferença numa vez nova, também quando ela é zero e só mudou a conta da casa.
create or replace function privado.atualizar_mes(casa text, mes date, origem text)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  m date := date_trunc('month', mes)::date;
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  a_casa public.casas;
  conta jsonb;
  falta jsonb;
  ultima public.meses_de_consumos;
  ja jsonb;
  primeiro date;
  desde date;
begin
  select c.* into a_casa from public.casas c where c.id = casa;
  if not found then
    return;
  end if;
  perform privado.trancar_os_meses(casa);
  select v.* into ultima from public.meses_de_consumos v
  where v.casa_id = casa and v.mes = m and v.desfeito_em is null
  order by v.vez desc limit 1;
  if ultima.id is null then
    primeiro := privado.primeiro_mes_de_consumos(casa);
    if primeiro is null or m < primeiro or (m + interval '1 month - 1 day')::date >= hoje
      or not privado.mes_com_quem_pague(casa, m) then
      return;
    end if;
    falta := privado.falta_do_mes(casa, m, a_casa.consumos);
    if jsonb_array_length(falta) > 0 then
      return;
    end if;
    perform privado.escrever_vez_desde(a_casa, m, 1, origem, '[]'::jsonb, null, privado.acerto_do_mes(casa, m),
      '{}'::jsonb, null);
    return;
  end if;
  conta := privado.acerto_do_mes(casa, m);
  if privado.retrato_da_conta(conta -> 'faturas', conta -> 'contratos')
    = privado.retrato_da_conta(ultima.faturas, ultima.contratos) then
    return;
  end if;
  if not exists (
    select 1 from public.lancamentos_de_consumos l
    join public.meses_de_consumos v on v.id = l.mes_id
    where v.casa_id = casa and v.mes = m and v.desfeito_em is null and privado.lancamento_entrou(l, hoje)
  ) then
    select (min(v.fechado_em) at time zone 'Europe/Lisbon')::date into desde from public.meses_de_consumos v
    where v.casa_id = casa and v.mes = m and v.desfeito_em is null;
    update privado.autoria_dos_fechos a set desfeito_por = (select auth.uid())
    where a.mes_id in (select v.id from public.meses_de_consumos v where v.casa_id = casa and v.mes = m and v.desfeito_em is null);
    update public.meses_de_consumos v set desfeito_em = now()
    where v.casa_id = casa and v.mes = m and v.desfeito_em is null;
    if not privado.mes_com_quem_pague(casa, m) then
      return;
    end if;
    falta := privado.falta_do_mes(casa, m, a_casa.consumos);
    -- Sem as facturas todas, só a gestão fecha um mês, e com motivo (decisão 6): o que ela fechou assim fica fechado,
    -- e o que se fechou sozinho volta a estar por completar.
    if jsonb_array_length(falta) > 0 and ultima.motivo is null then
      return;
    end if;
    perform privado.escrever_vez_desde(a_casa, m, 1, origem, falta,
      case when jsonb_array_length(falta) > 0 then ultima.motivo end, conta, '{}'::jsonb, desde);
    return;
  end if;
  select coalesce(jsonb_object_agg(x.contrato_id, x.soma), '{}'::jsonb) into ja
  from (
    select l.contrato_id, sum(l.lancado) as soma from public.lancamentos_de_consumos l
    join public.meses_de_consumos v on v.id = l.mes_id
    where v.casa_id = casa and v.mes = m and v.desfeito_em is null
    group by l.contrato_id
  ) x;
  falta := privado.falta_do_mes(casa, m, a_casa.consumos);
  perform privado.escrever_vez_desde(a_casa, m, ultima.vez + 1, origem, falta,
    case when jsonb_array_length(falta) > 0 then ultima.motivo end, conta, ja, null);
end;
$function$;

-- 5. Reencaminhar os lançamentos de um contrato quando a renda deles deixa de existir, e devolvê-los quando volta.
--    Fora do contrato (uma cessação com efeito para trás), sai também uma renda que já venceu: não há mensalidade onde
--    ele tenha entrado. Paga por inteiro pela caução, vai para a caução do próprio contrato, que a liquidação junta à
--    parcela de consumos. E um lançamento reencaminhado volta à renda dele quando ela volta a existir (desfazer a
--    cessação), se ainda não entrou na liquidação nem num acerto e, na dívida, se nada dela se pagou.
create or replace function privado.reencaminhar_lancamentos(contrato text)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  l public.lancamentos_de_consumos;
  k public.contratos;
  d record;
  dentro boolean;
begin
  select c.* into k from public.contratos c where c.id = contrato;
  for l in
    select x.* from public.lancamentos_de_consumos x
    join public.meses_de_consumos v on v.id = x.mes_id
    where v.desfeito_em is null and x.destino = 'renda' and x.renda_contrato_id = contrato
  loop
    dentro := k.id is not null and coalesce(k.termina_em, k.fim) >= k.inicio
      and l.renda_mes between to_char(k.inicio, 'YYYY-MM') and to_char(coalesce(k.termina_em, k.fim), 'YYYY-MM');
    if dentro and privado.vencimento_da_renda(contrato, l.renda_mes) <= hoje then
      continue;
    end if;
    if dentro and not privado.renda_paga_pela_caucao(contrato, l.renda_mes) then
      continue;
    end if;
    if dentro then
      update public.lancamentos_de_consumos x
      set destino = 'caucao', caucao_contrato_id = contrato, reencaminhado_em = now()
      where x.id = l.id;
      continue;
    end if;
    select * into d from privado.destino_do_excedente(l.contrato_id, l.lancado, hoje, true);
    update public.lancamentos_de_consumos x
    set destino = d.destino, caucao_contrato_id = d.caucao_contrato_id, reencaminhado_em = now()
    where x.id = l.id;
  end loop;
  for l in
    select x.* from public.lancamentos_de_consumos x
    join public.meses_de_consumos v on v.id = x.mes_id
    where v.desfeito_em is null and x.reencaminhado_em is not null and x.renda_contrato_id = contrato
      and x.destino in ('caucao', 'divida', 'devolver') and x.na_liquidacao is null and x.no_acerto is null
  loop
    if k.id is null or coalesce(k.termina_em, k.fim) < k.inicio
      or l.renda_mes not between to_char(k.inicio, 'YYYY-MM') and to_char(coalesce(k.termina_em, k.fim), 'YYYY-MM')
      or privado.vencimento_da_renda(contrato, l.renda_mes) <= hoje
      or privado.renda_paga_pela_caucao(contrato, l.renda_mes) then
      continue;
    end if;
    if l.destino <> 'caucao' and exists (select 1 from public.pagamentos_de_dividas p
      where p.contrato_id = l.contrato_id and p.origem = 'consumos' and p.desfeito_em is null) then
      continue;
    end if;
    update public.lancamentos_de_consumos x
    set destino = 'renda', caucao_contrato_id = null, reencaminhado_em = null
    where x.id = l.id;
  end loop;
end;
$function$;

-- 6. "Fechar com dias em falta", com o mesmo bloqueio.
create or replace function privado.fechar_com_dias_em_falta(casa text, mes text, motivo text)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  a_casa public.casas;
  m date;
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  motivo_escrito text := btrim(coalesce(motivo, ''));
  primeiro date;
  falta jsonb;
begin
  if (select auth.uid()) is null then
    raise exception 'Entre na sua conta para fechar um mês.' using errcode = 'P0001';
  end if;
  select c.* into a_casa from public.casas c where c.id = casa;
  if not found then
    raise exception 'Esta casa já não existe.' using errcode = 'P0001';
  end if;
  if not (a_casa.organizacao_id in (select privado.minhas_organizacoes()) or privado.e_superadmin()) then
    raise exception 'Só a gestão da casa fecha um mês.' using errcode = 'P0001';
  end if;
  if coalesce(mes, '') !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then
    raise exception 'O mês não se lê.' using errcode = 'P0001';
  end if;
  m := (mes || '-01')::date;
  if motivo_escrito = '' then
    raise exception 'Escreva porque é que o mês se fecha sem as facturas todas.' using errcode = 'P0001';
  end if;
  if char_length(motivo_escrito) > 1000 then
    raise exception 'O motivo passa dos 1 000 caracteres.' using errcode = 'P0001';
  end if;
  perform privado.trancar_os_meses(casa);
  if (m + interval '1 month - 1 day')::date >= hoje then
    raise exception '% ainda não acabou.', privado.mes_por_extenso(mes) using errcode = 'P0001';
  end if;
  primeiro := privado.primeiro_mes_de_consumos(casa);
  if primeiro is null or m < primeiro then
    raise exception 'Os meses antes da primeira factura da casa não têm acerto.' using errcode = 'P0001';
  end if;
  if not privado.mes_com_quem_pague(casa, m) then
    raise exception 'Em % ninguém pagou provisão de consumos nesta casa: não há acerto a fechar.',
      lower(privado.mes_por_extenso(mes)) using errcode = 'P0001';
  end if;
  if exists (select 1 from public.meses_de_consumos v where v.casa_id = casa and v.mes = m and v.desfeito_em is null) then
    raise exception '% já está fechado.', privado.mes_por_extenso(mes) using errcode = 'P0001';
  end if;
  falta := privado.falta_do_mes(casa, m, a_casa.consumos);
  if jsonb_array_length(falta) = 0 then
    raise exception '% já tem as facturas todas: fecha-se sozinho.', privado.mes_por_extenso(mes) using errcode = 'P0001';
  end if;
  perform privado.escrever_vez_desde(a_casa, m, 1, 'dias_em_falta', falta, motivo_escrito, privado.acerto_do_mes(casa, m),
    '{}'::jsonb, null);
end;
$function$;

revoke all on function privado.trancar_os_meses(text) from public, anon, authenticated;
revoke all on function privado.escrever_vez_desde(public.casas, date, integer, text, jsonb, text, jsonb, jsonb, date)
  from public, anon, authenticated;
revoke all on function privado.escrever_vez(public.casas, date, integer, text, jsonb, text, jsonb, jsonb)
  from public, anon, authenticated;
revoke all on function privado.atualizar_mes(text, date, text) from public, anon, authenticated;
revoke all on function privado.reencaminhar_lancamentos(text) from public, anon, authenticated;
