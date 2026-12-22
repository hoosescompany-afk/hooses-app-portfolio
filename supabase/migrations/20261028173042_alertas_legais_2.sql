-- Os alertas legais, segunda parte (28 de outubro de 2026): a chamada de todas as manhãs à função `alertas-legais`,
-- que manda o email. A função não pede sessão (o pg_cron não a tem), e por isso confere uma chave que só a base
-- conhece: nasce aqui, ao acaso, no Vault do Supabase, e não se escreve no código nem passa por quem escreveu isto (só
-- vai, no cabeçalho, da base para a função). O pg_cron põe-na no cabeçalho, e a função pergunta à base se confere
-- (`chave_dos_alertas_legais_confere`, só para a chave de serviço). Sem ela, a função não faz nada. E, do que a
-- revisão confirmou: as três funções da primeira parte deixam de se poder chamar sem sessão, a renovação recusa-se a
-- um contrato com a saída registada, e a renovação automática de um contrato (o anterior renovava-se sozinho) não pede
-- aditamento nem abre o alerta da comunicação às Finanças. Nada aqui apaga.

-- 0. A demonstração fica de fora pela marca dela (organizacoes.demonstracao), como em todas as outras regras da
-- base, e não pelo id: uma segunda organização de demonstração mandava emails com as pessoas de exemplo. O resto
-- como na primeira parte.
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
    where not exists (select 1 from public.organizacoes o where o.id = x.organizacao_id and o.demonstracao)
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
  where not o.demonstracao and exists (select 1 from porMandar p where p.organizacao_id = o.id);
$function$;

revoke execute on function public.alertas_legais_por_enviar() from public, anon, authenticated;
grant execute on function public.alertas_legais_por_enviar() to service_role;

-- 1. A chave, uma vez só (repetida, fica a que já lá está).
do $chave$
begin
  if not exists (select 1 from vault.secrets where name = 'hooses_alertas_legais') then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'hooses_alertas_legais',
      'A chave da chamada diária da função alertas-legais pelo pg_cron.'
    );
  end if;
end;
$chave$;

-- 2. A função confere a chave que recebeu.
create or replace function public.chave_dos_alertas_legais_confere(chave text)
 returns boolean
 language sql
 stable
 security definer
 set search_path to ''
as $function$
  select coalesce(chave, '') <> '' and exists (
    select 1 from vault.decrypted_secrets s where s.name = 'hooses_alertas_legais' and s.decrypted_secret = chave
  );
$function$;

revoke execute on function public.chave_dos_alertas_legais_confere(text) from public, anon, authenticated;
grant execute on function public.chave_dos_alertas_legais_confere(text) to service_role;

-- 3. Todas as manhãs, às 08:23 UTC (08:23 em Lisboa no inverno, 09:23 no verão), depois do fecho dos meses de
-- consumos (03:17). Repetido, o pg_cron troca o trabalho com o mesmo nome.
select cron.schedule(
  'hooses-alertas-legais',
  '23 8 * * *',
  $cron$
  select net.http_post(
    url := 'https://eozgnbgwykprqjausssr.supabase.co/functions/v1/alertas-legais',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-hooses-chave', (select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'hooses_alertas_legais')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $cron$
);

-- 4. As três funções da gestão da primeira parte ficaram, como nasceram, com o execute do PUBLIC e do anon. As outras
-- da gestão só o dão ao authenticated e à service_role: um pedido sem sessão trancava a linha de um contrato de id
-- adivinhável (`privado.contrato_da_gestao` faz `for update` antes de ver quem chama) e só depois recusava.
revoke execute on function public.registar_renovacao(text, text, date, date) from public, anon;
revoke execute on function public.registar_comunicacao_as_financas(text, date) from public, anon;
revoke execute on function public.mudar_renovacao_automatica(text, boolean) from public, anon;
grant execute on function public.registar_renovacao(text, text, date, date) to authenticated, service_role;
grant execute on function public.registar_comunicacao_as_financas(text, date) to authenticated, service_role;
grant execute on function public.mudar_renovacao_automatica(text, boolean) to authenticated, service_role;

-- 5. Com as chaves entregues, um contrato já não se renova: a caução passava para a renovação e a pendência dela sumia
-- (o `registar_saida` recusa o caminho contrário, uma saída num contrato com renovação). A frase é a da app
-- (`errosDaRenovacao`), pela mesma ordem: depois da cessação, antes da renovação que já houver. Num contrato que se
-- renova sozinho não há aditamento: o dia guardado é o em que se renovou, e as frases dizem-no, como as da app.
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
  chaves date;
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
  select s.chaves_em into chaves from public.saidas s where s.contrato_id = k.id and s.desfeita_em is null limit 1;
  if found then
    raise exception 'Este contrato tem a saída registada, com as chaves entregues a %: já não se renova. Para o renovar, desfaça primeiro a saída.',
      privado.dia(chaves) using errcode = 'P0001';
  end if;
  select * into outro from public.contratos x
  where x.renova_de = k.id and x.organizacao_id = k.organizacao_id and coalesce(x.termina_em, x.fim) >= x.inicio
  limit 1;
  if found then
    raise exception 'Este contrato já tem uma renovação registada, a começar a %.', privado.dia(outro.inicio)
      using errcode = 'P0001';
  end if;
  if aditamento is null then
    if k.renova_automaticamente then
      raise exception 'Escreva o dia em que o contrato se renovou.' using errcode = 'P0001';
    end if;
    raise exception 'Escreva o dia em que se assinou o aditamento.' using errcode = 'P0001';
  end if;
  if aditamento > hoje then
    if k.renova_automaticamente then
      raise exception 'A renovação não pode ter acontecido depois de hoje.' using errcode = 'P0001';
    end if;
    raise exception 'O aditamento não pode ter sido assinado depois de hoje.' using errcode = 'P0001';
  end if;
  if aditamento < k.inicio then
    if k.renova_automaticamente then
      raise exception 'A renovação não pode ser anterior ao início do contrato, a %.', privado.dia(k.inicio)
        using errcode = 'P0001';
    end if;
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

revoke execute on function public.registar_renovacao(text, text, date, date) from public, anon;
grant execute on function public.registar_renovacao(text, text, date, date) to authenticated, service_role;

-- 6. A renovação automática de um contrato (o anterior renovava-se sozinho) faz-se pela cláusula dele, e não é uma
-- alteração: não abre o alerta da comunicação às Finanças. Conta-se do anterior, e não da própria renovação, que pode
-- ou não renovar-se sozinha no termo dela. Igual na app (`eRenovacaoAutomatica`, em `contarAlertas`).
create or replace function privado.alertas_legais(hoje date)
 returns table(organizacao_id text, contrato_id text, tipo text, prazo date, urgente boolean)
 language sql
 stable security definer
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
      exists (select 1 from public.liquidacoes l where l.contrato_id = c.id and l.desfeita_em is null) as liquidado,
      coalesce((
        select a.renova_automaticamente from public.contratos a
        where a.id = c.renova_de and a.organizacao_id = c.organizacao_id
      ), false) as renovacao_automatica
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
  where k.aditamento_em is not null and k.comunicado_as_financas is null and not k.renovacao_automatica
  union all
  select k.organizacao_id, k.id, 'comunicar_contrato', p.prazo, hoje >= p.prazo - 7
  from k cross join lateral (select (date_trunc('month', k.inicio) + interval '2 months' - interval '1 day')::date
    as prazo) p
  where k.aditamento_em is null and k.comunicado_as_financas is null
    and k.inicio <= hoje and hoje <= coalesce(k.termina_em, k.fim);
$function$;

revoke execute on function privado.alertas_legais(date) from public, anon, authenticated;
