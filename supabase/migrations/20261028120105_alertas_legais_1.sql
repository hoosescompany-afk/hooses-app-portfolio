-- Os alertas legais, primeira parte (28 de outubro de 2026; caderno
-- docs/cadernos/2026-10-28-alertas-legais.md). A renovação automática e o dia do
-- aditamento no contrato; as três acções da gestão (registar a renovação por
-- aditamento, a comunicação às Finanças e a renovação automática); a regra dos
-- quatro alertas, igual à da app (src/gestao/alertasLegais.ts); e o que o email
-- diário precisa: a tabela do que já se mandou e as duas funções que só a função
-- `alertas-legais` (com a chave de serviço) chama. Nada aqui apaga.

-- 1. Os campos. A renovação automática escolhe-se na importação de um contrato e
-- muda-se na ficha dele; o dia do aditamento só o escreve `registar_renovacao`.
alter table public.contratos
  add column if not exists aditamento_em date,
  add column if not exists renova_automaticamente boolean not null default false;

grant select (aditamento_em, renova_automaticamente) on public.contratos to authenticated;
grant insert (renova_automaticamente) on public.contratos to authenticated;

-- A importação passa a gravar a renovação automática (o resto como estava).
create or replace function privado.gravar_contrato(organizacao text, contrato jsonb, titulares jsonb, documento jsonb)
 returns void
 language sql
 set search_path to ''
as $function$
  insert into public.contratos (
    id, organizacao_id, unidade_id, inicio, fim, renda_habitacional, provisao_de_consumos, taxa_de_servicos, caucao,
    renova_de, caucao_recebida_em, caucao_devolvida, comunicado_as_financas, origem, celebrado_em, importado_em,
    ficheiro, renova_automaticamente
  )
  select x.id, organizacao, x.unidade_id, x.inicio, x.fim, x.renda_habitacional, x.provisao_de_consumos,
    x.taxa_de_servicos, x.caucao, x.renova_de, x.caucao_recebida_em, x.caucao_devolvida, x.comunicado_as_financas,
    x.origem, x.celebrado_em, x.importado_em, x.ficheiro, coalesce(x.renova_automaticamente, false)
  from jsonb_to_record(contrato) as x(
    id text, unidade_id text, inicio date, fim date, renda_habitacional numeric, provisao_de_consumos numeric,
    taxa_de_servicos numeric, caucao numeric, renova_de text, caucao_recebida_em date, caucao_devolvida jsonb,
    comunicado_as_financas date, origem text, celebrado_em date, importado_em text, ficheiro jsonb,
    renova_automaticamente boolean
  );

  insert into public.contrato_titulares (contrato_id, inquilino_id, organizacao_id, ordem)
  select x.contrato_id, x.inquilino_id, organizacao, x.ordem
  from jsonb_to_recordset(titulares) as x(contrato_id text, inquilino_id text, ordem integer);

  insert into public.documentos (
    id, organizacao_id, familia, nome, clausula, descricao, emitido_em, ficheiro, ligacao, campos, casa_id, contrato_id
  )
  select x.id, organizacao, x.familia, x.nome, x.clausula, x.descricao, x.emitido_em, x.ficheiro, x.ligacao, x.campos,
    x.casa_id, x.contrato_id
  from jsonb_to_record(documento) as x(
    id text, familia text, nome text, clausula text, descricao text, emitido_em date, ficheiro jsonb, ligacao text,
    campos jsonb, casa_id text, contrato_id text
  );
$function$;

-- 2. Registar a renovação por aditamento (decisão 2): um contrato novo que continua o anterior, com a mesma unidade,
-- os mesmos titulares e as mesmas condições, a começar no dia a seguir ao prazo, e a caução a passar pela regra de
-- sempre. Não tem documento: o documento é o contrato anterior e o aditamento, assinado fora da app.
create or replace function public.registar_renovacao(anterior text, novo text, aditamento date, novo_fim date)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  k public.contratos;
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  comeca date;
  outro public.contratos;
begin
  k := privado.contrato_da_gestao(anterior, 'Só a gestão do contrato o renova.');
  if coalesce(novo, '') !~ '^ca-[a-z0-9]{10}$' then
    raise exception 'A renovação não tem um identificador da app.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.contratos x where x.id = novo) then
    -- Um "Registar" repetido depois de uma resposta perdida: a renovação já lá está.
    if exists (
      select 1 from public.contratos x
      where x.id = novo and x.renova_de = k.id and x.aditamento_em = aditamento and x.fim = novo_fim
    ) then
      return;
    end if;
    raise exception 'Já há um contrato com este identificador.' using errcode = 'P0001';
  end if;
  if coalesce(k.termina_em, k.fim) < k.inicio then
    raise exception 'Este contrato não chegou a começar: não se renova.' using errcode = 'P0001';
  end if;
  if k.termina_em is not null then
    raise exception 'Este contrato tem a cessação registada, a acabar a %. Para o renovar, desfaça primeiro a cessação.',
      privado.dia(k.termina_em) using errcode = 'P0001';
  end if;
  select * into outro from public.contratos x
  where x.renova_de = k.id and x.organizacao_id = k.organizacao_id and coalesce(x.termina_em, x.fim) >= x.inicio
  limit 1;
  if found then
    raise exception 'Este contrato já tem uma renovação registada, a começar a %.', privado.dia(outro.inicio)
      using errcode = 'P0001';
  end if;
  if aditamento is null then
    raise exception 'Escreva o dia em que se assinou o aditamento.' using errcode = 'P0001';
  end if;
  if aditamento > hoje then
    raise exception 'O aditamento não pode ter sido assinado depois de hoje.' using errcode = 'P0001';
  end if;
  if aditamento < k.inicio then
    raise exception 'O aditamento não pode ser anterior ao início do contrato, a %.', privado.dia(k.inicio)
      using errcode = 'P0001';
  end if;
  comeca := k.fim + 1;
  if novo_fim is null then
    raise exception 'Escreva a nova data de termo.' using errcode = 'P0001';
  end if;
  if novo_fim <= k.fim then
    raise exception 'A nova data de termo tem de ser depois do prazo de agora, a %.', privado.dia(k.fim)
      using errcode = 'P0001';
  end if;
  if novo_fim > (comeca + interval '30 years')::date then
    raise exception 'A renovação vai até 30 anos.' using errcode = 'P0001';
  end if;
  select * into outro from public.contratos x
  where x.unidade_id = k.unidade_id and x.organizacao_id = k.organizacao_id and x.id <> k.id
    and coalesce(x.termina_em, x.fim) >= x.inicio
    and x.inicio <= novo_fim and coalesce(x.termina_em, x.fim) >= comeca
  order by x.inicio
  limit 1;
  if found then
    raise exception 'A unidade já tem outro contrato de % a %: a renovação sobrepunha-se.',
      privado.dia(outro.inicio), privado.dia(coalesce(outro.termina_em, outro.fim)) using errcode = 'P0001';
  end if;

  insert into public.contratos (
    id, organizacao_id, unidade_id, inicio, fim, renda_habitacional, provisao_de_consumos, taxa_de_servicos, caucao,
    renova_de, aditamento_em, renova_automaticamente
  ) values (
    novo, k.organizacao_id, k.unidade_id, comeca, novo_fim, k.renda_habitacional, k.provisao_de_consumos,
    k.taxa_de_servicos, k.caucao, k.id, aditamento, k.renova_automaticamente
  );
  insert into public.contrato_titulares (contrato_id, inquilino_id, organizacao_id, ordem)
  select novo, t.inquilino_id, k.organizacao_id, t.ordem
  from public.contrato_titulares t where t.contrato_id = k.id;

  perform privado.passar_caucao_na_renovacao(k.organizacao_id, k.id, novo, true);
end;
$function$;

-- 3. A comunicação às Finanças: o dia, ou nada para a desfazer. Num contrato que renova por aditamento, a
-- comunicação é a da alteração, que não vem antes do aditamento; num importado, não vem antes de se celebrar.
create or replace function public.registar_comunicacao_as_financas(qual text, dia date)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  k public.contratos;
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
begin
  k := privado.contrato_da_gestao(qual, 'Só a gestão do contrato o comunica às Finanças.');
  if dia is not null and dia > hoje then
    raise exception 'A comunicação não pode ter sido feita depois de hoje.' using errcode = 'P0001';
  end if;
  if dia is not null and k.aditamento_em is not null and dia < k.aditamento_em then
    raise exception 'A alteração não pode ter sido comunicada antes de se assinar o aditamento, a %.',
      privado.dia(k.aditamento_em) using errcode = 'P0001';
  end if;
  if dia is not null and k.celebrado_em is not null and dia < k.celebrado_em then
    raise exception 'O contrato não pode ter sido comunicado antes de se celebrar, a %.', privado.dia(k.celebrado_em)
      using errcode = 'P0001';
  end if;
  update public.contratos set comunicado_as_financas = dia where id = k.id and organizacao_id = k.organizacao_id;
end;
$function$;

-- 4. A renovação automática, que cala os alertas da renovação (a app continua a acabar o contrato no termo).
create or replace function public.mudar_renovacao_automatica(qual text, sim boolean)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  k public.contratos;
begin
  k := privado.contrato_da_gestao(qual, 'Só a gestão do contrato o muda.');
  if sim is null then
    raise exception 'Diga se o contrato se renova automaticamente.' using errcode = 'P0001';
  end if;
  update public.contratos set renova_automaticamente = sim where id = k.id and organizacao_id = k.organizacao_id;
end;
$function$;

-- 5. Os quatro alertas, contados para um dia, com a regra da app (src/gestao/alertasLegais.ts), e mais nada
-- guardado (decisões 3 e 4). Só contratos que chegaram a vigorar.
--   decidir              em vigor, a 60 dias ou menos do termo, sem renovação automática, sem cessação, sem
--                        renovação e sem outro contrato da unidade depois dele; o prazo é o termo;
--   expirado (crítico)   o mesmo, com o termo já passado, sem a saída registada e com a caução por acertar;
--   comunicar_renovacao  uma renovação por aditamento sem o dia da comunicação; o prazo é o último dia do mês
--                        seguinte ao do aditamento;
--   comunicar_contrato   um contrato em vigor, que não renova por aditamento, sem o dia da comunicação; o prazo é o
--                        último dia do mês seguinte ao do início (art. 60.º do Código do Imposto do Selo).
-- Os dois últimos passam a urgentes a 7 dias do prazo, ou depois dele.
create or replace function privado.alertas_legais(hoje date)
 returns table (organizacao_id text, contrato_id text, tipo text, prazo date, urgente boolean)
 language sql
 stable
 security definer
 set search_path to ''
as $function$
  with k as (
    select c.*,
      exists (
        select 1 from public.contratos r
        where r.renova_de = c.id and r.organizacao_id = c.organizacao_id and coalesce(r.termina_em, r.fim) >= r.inicio
      ) as renovado,
      exists (
        select 1 from public.contratos d
        where d.unidade_id = c.unidade_id and d.organizacao_id = c.organizacao_id and d.id <> c.id
          and d.inicio > c.fim and coalesce(d.termina_em, d.fim) >= d.inicio
      ) as seguido,
      exists (select 1 from public.saidas s where s.contrato_id = c.id and s.desfeita_em is null) as com_saida,
      exists (select 1 from public.liquidacoes l where l.contrato_id = c.id and l.desfeita_em is null) as liquidado
    from public.contratos c
    where coalesce(c.termina_em, c.fim) >= c.inicio
  )
  select k.organizacao_id, k.id, 'decidir', k.fim, false from k
  where not k.renova_automaticamente and k.termina_em is null and not k.renovado and not k.seguido
    and k.inicio <= hoje and hoje <= k.fim and k.fim - hoje <= 60
  union all
  select k.organizacao_id, k.id, 'expirado', k.fim, true from k
  where not k.renova_automaticamente and k.termina_em is null and not k.renovado and not k.seguido
    and k.fim < hoje and not k.com_saida and not k.liquidado and k.caucao_devolvida is null
  union all
  select k.organizacao_id, k.id, 'comunicar_renovacao', p.prazo, hoje >= p.prazo - 7
  from k cross join lateral (select (date_trunc('month', k.aditamento_em) + interval '2 months' - interval '1 day')::date
    as prazo) p
  where k.aditamento_em is not null and k.comunicado_as_financas is null
  union all
  select k.organizacao_id, k.id, 'comunicar_contrato', p.prazo, hoje >= p.prazo - 7
  from k cross join lateral (select (date_trunc('month', k.inicio) + interval '2 months' - interval '1 day')::date
    as prazo) p
  where k.aditamento_em is null and k.comunicado_as_financas is null
    and k.inicio <= hoje and hoje <= coalesce(k.termina_em, k.fim);
$function$;

revoke execute on function privado.alertas_legais(date) from public;

-- 6. O que o email diário já mandou: um email no dia em que o alerta nasce, e outro no dia em que passa a urgente
-- (decisão 7). Sem chaves estrangeiras, como as marcas das conversas: com elas, uma linha daqui bloqueava apagar um
-- contrato importado ou uma organização. Só as funções de baixo lhe chegam.
create table if not exists public.alertas_enviados (
  organizacao_id text not null,
  contrato_id text not null,
  tipo text not null check (tipo in ('decidir', 'expirado', 'comunicar_renovacao', 'comunicar_contrato')),
  estado text not null check (estado in ('novo', 'urgente')),
  prazo date not null,
  enviado_em timestamptz not null default now(),
  primary key (contrato_id, tipo, estado)
);
alter table public.alertas_enviados enable row level security;
revoke all on table public.alertas_enviados from anon, authenticated;

-- 7. Os alertas por mandar hoje, por organização, com quem os recebe (os membros da gestão com o email
-- confirmado) e o que o email escreve. Fora a demonstração, cujas pessoas são de exemplo. Só a chave de serviço a
-- chama, pela função `alertas-legais`.
create or replace function public.alertas_legais_por_enviar()
 returns jsonb
 language sql
 stable
 security definer
 set search_path to ''
as $function$
  with hoje as (select (now() at time zone 'Europe/Lisbon')::date as d),
  a as (
    select x.*,
      not exists (
        select 1 from public.alertas_enviados e where e.contrato_id = x.contrato_id and e.tipo = x.tipo
      ) as novo,
      x.urgente and not exists (
        select 1 from public.alertas_enviados e
        where e.contrato_id = x.contrato_id and e.tipo = x.tipo and e.estado = 'urgente'
      ) as passou_a_urgente
    from hoje cross join lateral privado.alertas_legais(hoje.d) x
    where x.organizacao_id <> 'o-demonstracao'
  ),
  porMandar as (
    select a.*, c.fim, c.aditamento_em, u.nome as unidade, u.tipo as tipo_da_unidade, ca.nome as casa,
      (select coalesce(jsonb_agg(i.nome order by t.ordem), '[]'::jsonb)
       from public.contrato_titulares t join public.inquilinos i on i.id = t.inquilino_id
       where t.contrato_id = c.id) as titulares,
      (select r.fim from public.contratos r where r.id = c.renova_de) as fim_anterior
    from a
    join public.contratos c on c.id = a.contrato_id
    join public.unidades u on u.id = c.unidade_id and u.organizacao_id = c.organizacao_id
    join public.casas ca on ca.id = u.casa_id
    where a.novo or a.passou_a_urgente
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'organizacao_id', o.id,
    'organizacao', o.nome,
    'destinatarios', (
      select coalesce(jsonb_agg(distinct au.email), '[]'::jsonb)
      from public.membros m join auth.users au on au.id = m.user_id
      where m.organizacao_id = o.id and m.papel in ('gestor', 'proprietario')
        and au.email is not null and au.email_confirmed_at is not null and au.deleted_at is null
    ),
    'alertas', (
      select jsonb_agg(jsonb_build_object(
        'contrato_id', p.contrato_id, 'tipo', p.tipo, 'urgente', p.urgente, 'novo', p.novo,
        'prazo', p.prazo, 'prazo_texto', privado.dia(p.prazo), 'dias_ate_ao_prazo', p.prazo - (select d from hoje),
        'termo_texto', privado.dia(p.fim), 'aditamento_texto', privado.dia(p.aditamento_em),
        'termo_anterior_texto', privado.dia(p.fim_anterior),
        'unidade', p.unidade, 'tipo_da_unidade', p.tipo_da_unidade, 'casa', p.casa, 'titulares', p.titulares
      ) order by p.prazo, p.contrato_id)
      from porMandar p where p.organizacao_id = o.id
    )
  ) order by o.id), '[]'::jsonb)
  from public.organizacoes o
  where exists (select 1 from porMandar p where p.organizacao_id = o.id);
$function$;

-- 8. Depois de mandado, o que se mandou: o "novo" e, num alerta urgente, o "urgente". Repetido, não faz nada.
create or replace function public.registar_alertas_enviados(alertas jsonb)
 returns void
 language sql
 security definer
 set search_path to ''
as $function$
  insert into public.alertas_enviados (organizacao_id, contrato_id, tipo, estado, prazo)
  select x.organizacao_id, x.contrato_id, x.tipo, e.estado, x.prazo
  from jsonb_to_recordset(alertas) as x(organizacao_id text, contrato_id text, tipo text, prazo date, urgente boolean)
  cross join lateral (
    select 'novo' as estado
    union all
    select 'urgente' where x.urgente
  ) e
  on conflict (contrato_id, tipo, estado) do nothing;
$function$;

revoke execute on function public.alertas_legais_por_enviar() from public, anon, authenticated;
revoke execute on function public.registar_alertas_enviados(jsonb) from public, anon, authenticated;
grant execute on function public.alertas_legais_por_enviar() to service_role;
grant execute on function public.registar_alertas_enviados(jsonb) to service_role;

-- 9. O pg_net, para o pg_cron chamar a função do email (o trabalho entra na segunda parte, com a função no ar).
create extension if not exists pg_net;
