-- Um acerto do congelado não se escreve por cima de outro: com um acerto de 10 € e o resto devolvido, reescrevê-lo
-- para 35 € deixava a dívida a 5 € quando devia ser 25 €. Refaz-se desfazendo primeiro (que confere as devoluções).
-- Caderno das contas do excedente (docs/cadernos/2026-10-22-contas-do-excedente.md), "O que se faz já".
create or replace function privado.mudar_congelado(qual text, mudanca jsonb)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  k public.contratos := privado.contrato_da_gestao(qual, 'Só a gestão do contrato acerta a caução.');
  l public.liquidacoes;
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  em date := nullif(mudanca ->> 'acerto_em', '')::date;
  ate date := nullif(mudanca ->> 'congelado_ate', '')::date;
  escrita text := nullif(btrim(coalesce(mudanca ->> 'nota', '')), '');
  pedido numeric;
  devolvido numeric;
begin
  select * into l from public.liquidacoes x where x.contrato_id = k.id and x.desfeita_em is null for update;
  if not found then
    raise exception 'A caução deste contrato não está liquidada.' using errcode = 'P0001';
  end if;
  if l.congelado <= 0 then
    raise exception 'Esta liquidação não congelou nenhum valor.' using errcode = 'P0001';
  end if;
  if char_length(escrita) > 1000 then
    raise exception 'A nota vai até 1000 caracteres.' using errcode = 'P0001';
  end if;
  if l.divida_paga_em is not null and (coalesce((mudanca ->> 'desfazer_acerto')::boolean, false) or mudanca ? 'acerto_em') then
    raise exception 'A dívida desta liquidação está dada por paga: desfaça primeiro o pagamento.' using errcode = 'P0001';
  end if;
  if coalesce((mudanca ->> 'desfazer_acerto')::boolean, false) then
    -- Sem o acerto, o que se pode devolver é só o resto da caução depois das parcelas e do congelado.
    select coalesce(sum((x ->> 'valor')::numeric), 0) into pedido from jsonb_array_elements(l.parcelas) as x;
    select coalesce(sum(d.valor), 0) into devolvido from public.devolucoes_de_caucao d
    where d.contrato_id = k.id and d.desfeita_em is null;
    if devolvido > greatest(0, k.caucao - pedido) - least(l.congelado, greatest(0, k.caucao - pedido)) then
      raise exception 'Já se devolveu parte do que o acerto libertou: desfaça primeiro essa devolução.' using errcode = 'P0001';
    end if;
    update public.liquidacoes set acerto_em = null, acerto_excedente = null, acerto_nota = null where id = l.id;
    return;
  end if;
  if mudanca ? 'acerto_em' then
    if l.acerto_em is not null then
      raise exception 'Esta liquidação já tem o acerto do congelado.' using errcode = 'P0001';
    end if;
    if em is null then
      raise exception 'Escreva o dia do acerto.' using errcode = 'P0001';
    end if;
    if em > hoje then
      raise exception 'O acerto não pode ser depois de hoje.' using errcode = 'P0001';
    end if;
    if em < l.liquidada_em then
      raise exception 'O acerto não pode ser antes da liquidação, a %.', privado.dia(l.liquidada_em)
        using errcode = 'P0001';
    end if;
    if jsonb_typeof(mudanca -> 'acerto_excedente') <> 'number' or (mudanca ->> 'acerto_excedente')::numeric < 0
      or (mudanca ->> 'acerto_excedente')::numeric > 99999.99
      or round((mudanca ->> 'acerto_excedente')::numeric, 2) <> (mudanca ->> 'acerto_excedente')::numeric then
      raise exception 'O excedente vai de 0 a 99 999,99 €, com cêntimos no máximo.' using errcode = 'P0001';
    end if;
    update public.liquidacoes set acerto_em = em, acerto_excedente = (mudanca ->> 'acerto_excedente')::numeric,
      acerto_nota = escrita
    where id = l.id;
    return;
  end if;
  if ate is null then
    raise exception 'Escreva até quando fica o valor congelado.' using errcode = 'P0001';
  end if;
  if ate < hoje then
    raise exception 'O valor congelado não pode ficar até um dia que já passou.' using errcode = 'P0001';
  end if;
  if escrita is null then
    raise exception 'Para manter o valor congelado, escreva o motivo.' using errcode = 'P0001';
  end if;
  update public.liquidacoes set congelado_ate = ate, congelado_motivo = escrita where id = l.id;
end;
$function$;
