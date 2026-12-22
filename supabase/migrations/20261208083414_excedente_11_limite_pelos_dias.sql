-- O limite de cada contrato é a provisão pelos dias em que morou na casa nesse mês (o Bruno, a 8 de Dezembro de 2026:
-- "se duas pessoas ficaram em outubro aproximadamente meio mês, o plafond dela não pode ser 50 €, mas aproximadamente
-- metade. O plafond tem de ser proporcional aos dias que ficam na casa senão as contas não batem certo").
--
-- Até aqui (decisão 5 do caderno das contas do excedente) cada contrato que tocava o mês trazia a provisão inteira, e
-- um quarto que mudava de inquilino a meio do mês contava duas provisões no limite da casa. Agora o limite de um
-- contrato é provisão × dias no mês ÷ dias do mês, e o da casa a soma deles, em fracções exactas: o denominador comum
-- passa a levar também os dias do mês, e o limite arredonda-se só no fim, com o cêntimo que sobra repartido pela ordem
-- do resto maior (`privado.repartir`). O resto da conta fica igual. A mesma regra está na app (`dados/contaDoMes.ts`).

create or replace function privado.acerto_do_mes(casa text, mes date)
returns jsonb
language plpgsql
stable security definer
set search_path to ''
as $function$
declare
  primeiro date := date_trunc('month', mes)::date;
  ultimo date := (date_trunc('month', mes) + interval '1 month - 1 day')::date;
  nd integer;
  f_id text[]; f_versao integer[]; f_ini date[]; f_fim date[]; f_v numeric[]; f_n numeric[];
  k_id text[]; k_ini date[]; k_fim date[]; k_prov numeric[];
  nf integer; nk integer;
  vivos integer[]; pagam integer[];
  den numeric;
  i integer; j integer; x date;
  custo numeric;
  t_num numeric := 0;
  p_num numeric := 0;
  parte_num numeric[]; dias integer[];
  limite_num numeric := 0;
  limite numeric := 0;
  soma_dias numeric := 0;
  excesso_num numeric;
  pagantes_ids text[] := '{}'; pagantes_partes numeric[] := '{}'; pagantes_excessos numeric[] := '{}';
  pagantes_limites numeric[] := '{}';
  partes numeric[]; excedentes numeric[]; limites numeric[];
  total numeric; pagantes numeric; excesso numeric;
  linhas jsonb := '[]'::jsonb;
  p integer;
begin
  nd := ultimo - primeiro + 1;
  select coalesce(array_agg(f.id order by f.inicio, f.id), '{}'), coalesce(array_agg(f.versao order by f.inicio, f.id), '{}'),
    coalesce(array_agg(f.inicio order by f.inicio, f.id), '{}'), coalesce(array_agg(f.fim order by f.inicio, f.id), '{}'),
    coalesce(array_agg(round(f.valor * 100) order by f.inicio, f.id), '{}'),
    coalesce(array_agg((f.fim - f.inicio + 1)::numeric order by f.inicio, f.id), '{}')
  into f_id, f_versao, f_ini, f_fim, f_v, f_n
  from public.faturas f
  where f.casa_id = casa and f.apagado_em is null and f.inicio <= ultimo and f.fim >= primeiro;
  select coalesce(array_agg(c.id order by c.id), '{}'), coalesce(array_agg(c.inicio order by c.id), '{}'),
    coalesce(array_agg(coalesce(c.termina_em, c.fim) order by c.id), '{}'),
    coalesce(array_agg(round(c.provisao_de_consumos * 100) order by c.id), '{}')
  into k_id, k_ini, k_fim, k_prov
  from public.contratos c
  join public.unidades u on u.id = c.unidade_id and u.organizacao_id = c.organizacao_id
  where u.casa_id = casa and coalesce(c.termina_em, c.fim) >= c.inicio
    and c.inicio <= ultimo and coalesce(c.termina_em, c.fim) >= primeiro;
  nf := coalesce(array_length(f_id, 1), 0);
  nk := coalesce(array_length(k_id, 1), 0);
  vivos := array_fill(0, array[nd]);
  pagam := array_fill(0, array[nd]);
  for i in 1 .. nd loop
    x := primeiro + (i - 1);
    for j in 1 .. nk loop
      if x between k_ini[j] and k_fim[j] then
        vivos[i] := vivos[i] + 1;
        if k_prov[j] > 0 then
          pagam[i] := pagam[i] + 1;
        end if;
      end if;
    end loop;
  end loop;
  -- Os dias do mês entram no denominador: o limite de cada contrato é provisão × dias ÷ dias do mês.
  den := privado.mmc(array(select distinct y from unnest(f_n) as y))
    * privado.mmc(array(select distinct y::numeric from unnest(vivos) as y where y > 0))
    * nd;
  parte_num := array_fill(0::numeric, array[greatest(nk, 1)]);
  dias := array_fill(0, array[greatest(nk, 1)]);
  for i in 1 .. nd loop
    x := primeiro + (i - 1);
    custo := 0;
    for j in 1 .. nf loop
      if x between f_ini[j] and f_fim[j] then
        custo := custo + f_v[j] * div(den, f_n[j]);
      end if;
    end loop;
    t_num := t_num + custo;
    if vivos[i] > 0 then
      p_num := p_num + div(custo, vivos[i]) * pagam[i];
      for j in 1 .. nk loop
        if k_prov[j] > 0 and x between k_ini[j] and k_fim[j] then
          parte_num[j] := parte_num[j] + div(custo, vivos[i]);
          dias[j] := dias[j] + 1;
        end if;
      end loop;
    end if;
  end loop;
  for j in 1 .. nk loop
    if k_prov[j] > 0 then
      limite_num := limite_num + k_prov[j] * dias[j] * div(den, nd);
      soma_dias := soma_dias + dias[j];
      pagantes_ids := pagantes_ids || k_id[j];
      pagantes_partes := pagantes_partes || parte_num[j];
      pagantes_limites := pagantes_limites || (k_prov[j] * dias[j] * div(den, nd));
    end if;
  end loop;
  total := privado.ao_centimo(t_num, den);
  pagantes := privado.ao_centimo(p_num, den);
  limite := privado.ao_centimo(limite_num, den);
  excesso_num := greatest(0, p_num - limite_num);
  excesso := privado.ao_centimo(excesso_num, den);
  partes := privado.repartir(pagantes_ids, pagantes_partes, den, pagantes);
  limites := privado.repartir(pagantes_ids, pagantes_limites, den, limite);
  if soma_dias > 0 then
    for j in 1 .. nk loop
      if k_prov[j] > 0 then
        pagantes_excessos := pagantes_excessos || (excesso_num * dias[j]);
      end if;
    end loop;
    excedentes := privado.repartir(pagantes_ids, pagantes_excessos, den * soma_dias, excesso);
  else
    excedentes := array_fill(0::numeric, array[greatest(coalesce(array_length(pagantes_ids, 1), 0), 1)]);
  end if;
  p := 0;
  for j in 1 .. nk loop
    if k_prov[j] > 0 then
      p := p + 1;
      linhas := linhas || jsonb_build_object('id', k_id[j], 'inicio', k_ini[j], 'fim', k_fim[j], 'provisao', k_prov[j],
        'dias', dias[j], 'parte', partes[p], 'limite', limites[p], 'excedente', excedentes[p]);
    else
      linhas := linhas || jsonb_build_object('id', k_id[j], 'inicio', k_ini[j], 'fim', k_fim[j], 'provisao', 0,
        'dias', 0, 'parte', 0, 'limite', 0, 'excedente', 0);
    end if;
  end loop;
  return jsonb_build_object(
    'mes', primeiro, 'total', total, 'pagantes', pagantes, 'limite', limite, 'nao_atribuido', total - pagantes,
    'excesso', excesso,
    'faturas', coalesce((
      select jsonb_agg(jsonb_build_object('id', f_id[q.n], 'versao', f_versao[q.n], 'inicio', f_ini[q.n],
        'fim', f_fim[q.n], 'valor', f_v[q.n],
        'no_mes', privado.ao_centimo(f_v[q.n] * (least(f_fim[q.n], ultimo) - greatest(f_ini[q.n], primeiro) + 1), f_n[q.n]))
        order by q.n)
      from generate_series(1, nf) as q(n)), '[]'::jsonb),
    'contratos', linhas);
end;
$function$;
