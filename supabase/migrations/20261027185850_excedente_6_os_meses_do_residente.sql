-- As contas do excedente, parte 5: os meses da casa para o residente (caderno
-- `docs/cadernos/2026-10-22-contas-do-excedente.md`, decisão 16, e anexo B).
--
-- O residente deixa de calcular: lê os seus lançamentos (a parte, o limite, o excedente, o destino), que a regra de
-- `lancamentos_de_consumos` já lhe dá, e, de cada mês da casa, o total facturado e o limite da casa, fechado ou não. A
-- tabela `meses_de_consumos` continua só da gestão (traz a parte dos vizinhos): o residente recebe os dois números por
-- uma função, e mais nada.
--
-- Quem saiu lê as facturas dos meses do seu tempo, e não as dos fechos: a conta passou a ser a do mês do calendário, e
-- um mês conta todas as facturas que lhe tocam.
--
-- Sem instruções que apaguem (o conector do Supabase pede confirmação a qualquer uma, e a pergunta não chega ao Bruno).

-- 1. O tempo de cada contrato meu, em meses inteiros: do primeiro dia do mês do início ao último dia do mês do fim
--    efectivo. Um contrato revogado antes de começar não tem tempo nenhum.
create function privado.meses_do_meu_tempo()
returns table (casa_id text, primeiro date, ultimo date)
language sql
stable
security definer
set search_path = ''
as $$
  select u.casa_id, date_trunc('month', k.inicio)::date,
    (date_trunc('month', coalesce(k.termina_em, k.fim)) + interval '1 month - 1 day')::date
  from public.contratos k
  join public.unidades u on u.id = k.unidade_id and u.organizacao_id = k.organizacao_id
  where k.id in (select privado.contratos_que_tenho())
    and coalesce(k.termina_em, k.fim) >= k.inicio;
$$;

revoke all on function privado.meses_do_meu_tempo() from public, anon;
grant execute on function privado.meses_do_meu_tempo() to authenticated;

-- 2. As facturas que se lêem: a gestão todas; quem tem na casa um contrato em vigor ou por começar, as da casa; quem já
--    saiu, as que tocam um mês do seu tempo (a conta desse mês inteiro, para ser a mesma da gestão).
alter policy "A gestão lê faturas" on public.faturas
  using (
    organizacao_id in (select privado.minhas_organizacoes())
    or (select privado.e_superadmin())
    or (apagado_em is null and (
      casa_id in (select privado.casas_onde_moro_ou_vou_morar())
      or exists (
        select 1 from privado.meses_do_meu_tempo() m
        where m.casa_id = faturas.casa_id and faturas.inicio <= m.ultimo and faturas.fim >= m.primeiro)))
  );

-- A regra antiga lia os fechos (o mês de arrumação de cada factura), que deixaram de contar.
revoke execute on function privado.fechos_do_meu_tempo() from authenticated;

-- 3. Os meses das casas de quem lê, do primeiro mês com facturas da casa ao de hoje: a quem tem na casa um contrato em
--    vigor ou por começar, todos; a quem saiu, os do seu tempo; e, na demonstração, os de todas as casas dela, para o
--    "Ver a app como". De cada mês fechado, cada vez em vigor (o id, para ligar os lançamentos), o total e o limite da
--    casa, quando fechou e os dias que ficaram de fora; de cada mês por fechar, o total facturado até hoje, o limite da
--    casa, o estado e o que falta. Os valores em euros.
create function public.meses_das_minhas_casas(organizacao text)
returns table (
  casa_id text, mes date, id bigint, vez integer, total numeric, limite numeric, fechado_em timestamptz,
  estado text, falta jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c record;
  m date;
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  conta jsonb;
  quem_paga boolean;
  em_falta jsonb;
begin
  for c in
    select k.id as casa, k.consumos,
      k.id in (select privado.casas_onde_moro_ou_vou_morar())
        or k.organizacao_id in (select privado.demonstracoes_que_vejo()) as todos,
      -- Do primeiro mês com facturas, ou do primeiro fechado, se for antes (a primeira factura apagada ou mudada não
      -- tira um mês que já fechou).
      least(privado.primeiro_mes_de_consumos(k.id), (
        select min(v.mes) from public.meses_de_consumos v where v.casa_id = k.id and v.desfeito_em is null)) as primeiro
    from public.casas k
    where k.organizacao_id = organizacao
      and (k.id in (select privado.casas_onde_moro_ou_vou_morar())
        or k.id in (select x.casa_id from privado.meses_do_meu_tempo() x)
        or k.organizacao_id in (select privado.demonstracoes_que_vejo()))
    order by k.id
  loop
    continue when c.primeiro is null;
    m := c.primeiro;
    while m <= date_trunc('month', hoje)::date loop
      -- E, a quem saiu, também um mês fechado com lançamentos dos seus contratos fora do seu tempo (uma revogação
      -- registada tarde): são dinheiro dele.
      if c.todos or exists (
        select 1 from privado.meses_do_meu_tempo() x where x.casa_id = c.casa and m between x.primeiro and x.ultimo
      ) or exists (
        select 1 from public.meses_de_consumos v
        join public.lancamentos_de_consumos l on l.mes_id = v.id
        where v.casa_id = c.casa and v.mes = m and v.desfeito_em is null
          and l.contrato_id in (select privado.contratos_que_tenho())
      ) then
        if exists (
          select 1 from public.meses_de_consumos v where v.casa_id = c.casa and v.mes = m and v.desfeito_em is null
        ) then
          return query
            select v.casa_id, v.mes, v.id, v.vez, v.total, v.limite, v.fechado_em, 'fechado'::text, v.dias_em_falta
            from public.meses_de_consumos v
            where v.casa_id = c.casa and v.mes = m and v.desfeito_em is null
            order by v.vez;
        else
          conta := privado.acerto_do_mes(c.casa, m);
          quem_paga := privado.mes_com_quem_pague(c.casa, m);
          em_falta := case when quem_paga then privado.falta_do_mes(c.casa, m, c.consumos) else '[]'::jsonb end;
          return query select c.casa, m, null::bigint, null::integer,
            round((conta ->> 'total')::numeric / 100, 2), round((conta ->> 'limite')::numeric / 100, 2), null::timestamptz,
            case
              when not quem_paga then 'semAcerto'
              when (m + interval '1 month - 1 day')::date < hoje and jsonb_array_length(em_falta) = 0 then 'completo'
              else 'provisorio'
            end,
            em_falta;
        end if;
      end if;
      m := (m + interval '1 month')::date;
    end loop;
  end loop;
end;
$$;

revoke all on function public.meses_das_minhas_casas(text) from public, anon;
grant execute on function public.meses_das_minhas_casas(text) to authenticated;
