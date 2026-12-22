-- As contas do excedente: acertar a diferença a devolver dos consumos com a dívida da saída (decidido a 27 de outubro
-- de 2026, "decide o que achares melhor"; caderno `docs/cadernos/2026-10-22-contas-do-excedente.md`, decisão 14).
--
-- Um contrato que pagou consumos a mais e já não tem renda nem caução onde os receber tem dinheiro a devolver; se o
-- mesmo contrato ainda deve parte da saída (os danos, a cláusula penal, o pré-aviso), devolver de um lado e cobrar do
-- outro é mexer dinheiro à toa. A gestão acerta uma com a outra num gesto: o menor dos dois valores fica registado
-- como devolvido dos consumos e como pago da dívida da saída, no mesmo dia, cada registo a apontar para o outro
-- (`compensa`). Nas Receitas, um entra e o outro sai, e o que fica é o que de facto se pagou ou devolveu. Desfazer
-- um desfaz os dois.
--
-- Sem instruções que apaguem (o conector do Supabase pede confirmação a qualquer uma, e a pergunta não chega ao Bruno).

-- 1. O par de cada registo. Lê-o também o inquilino, como as outras colunas, sem quem registou nem quem desfez.
alter table public.pagamentos_de_dividas add column compensa text references public.pagamentos_de_dividas (id);
grant select (compensa) on table public.pagamentos_de_dividas to authenticated;

-- 2. Acertar: o menor entre a dívida da saída por pagar e o que há a devolver dos consumos.
create or replace function privado.acertar_as_dividas(contrato text, acerto jsonb)
 returns text
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  k public.contratos := privado.contrato_da_gestao(contrato, 'Só a gestão do contrato acerta as dívidas.');
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  dia date := nullif(acerto ->> 'data', '')::date;
  l public.liquidacoes;
  saida numeric;
  consumos numeric;
  o_valor numeric;
  devolucao text;
  pagamento text;
begin
  if dia is null then
    raise exception 'Escreva o dia do acerto.' using errcode = 'P0001';
  end if;
  if dia > hoje then
    raise exception 'O acerto não pode ser depois de hoje.' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('dividas:' || k.id, 0));
  select * into l from public.liquidacoes x where x.contrato_id = k.id and x.desfeita_em is null;
  if not found then
    raise exception 'A caução deste contrato não está liquidada: não há dívida da saída a acertar.' using errcode = 'P0001';
  end if;
  if dia < l.liquidada_em then
    raise exception 'O acerto não pode ser antes da liquidação, a %.', privado.dia(l.liquidada_em) using errcode = 'P0001';
  end if;
  saida := privado.divida_da_saida_por_pagar(k.id);
  consumos := privado.divida_de_consumos(k.id);
  if saida <= 0 then
    raise exception 'Este contrato já não tem dívida da saída por pagar.' using errcode = 'P0001';
  end if;
  if consumos >= 0 then
    raise exception 'Este contrato não tem consumos pagos a mais por devolver.' using errcode = 'P0001';
  end if;
  o_valor := least(saida, -consumos);
  insert into public.pagamentos_de_dividas (organizacao_id, contrato_id, origem, data, valor, nota)
  values (k.organizacao_id, k.id, 'consumos', dia, -o_valor, 'Acertado com a dívida da saída.')
  returning id into devolucao;
  insert into public.pagamentos_de_dividas (organizacao_id, contrato_id, origem, data, valor, nota, compensa)
  values (k.organizacao_id, k.id, 'saida', dia, o_valor, 'Acertado com os consumos pagos a mais.', devolucao)
  returning id into pagamento;
  update public.pagamentos_de_dividas set compensa = pagamento where id = devolucao;
  return pagamento;
end;
$function$;

-- 3. Desfazer um pagamento desfaz também o do par, quando é um acerto.
create or replace function privado.desfazer_pagamento_de_divida(qual text)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  d public.pagamentos_de_dividas;
begin
  select * into d from public.pagamentos_de_dividas x where x.id = qual and x.desfeito_em is null for update;
  if not found or not (d.organizacao_id in (select privado.minhas_organizacoes()) or privado.e_superadmin()) then
    raise exception 'Este pagamento não existe.' using errcode = 'P0001';
  end if;
  update public.pagamentos_de_dividas set desfeito_em = now(), desfeito_por = auth.uid()
  where (id = d.id or id = d.compensa) and desfeito_em is null;
end;
$function$;

create or replace function public.acertar_as_dividas(contrato text, acerto jsonb)
 returns text language sql set search_path to ''
as $function$ select privado.acertar_as_dividas(contrato, acerto); $function$;

revoke all on function privado.acertar_as_dividas(text, jsonb) from public, anon;
grant execute on function privado.acertar_as_dividas(text, jsonb) to authenticated;
revoke all on function public.acertar_as_dividas(text, jsonb) from public, anon;
grant execute on function public.acertar_as_dividas(text, jsonb) to authenticated;
