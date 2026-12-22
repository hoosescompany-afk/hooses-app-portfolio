-- O dia da troca, parte 1: as funções. O último dia de um contrato pode ser o primeiro do seguinte, na mesma unidade
-- (o Bruno, a 11 de novembro de 2026: "O [inquilino] vai sair no dia 15 de manhã e o [seguinte] entra à tarde. Não existe
-- sobreposição."). Aplica-se pelo conector: só troca o corpo de três funções, sem apagar nada. A restrição da tabela,
-- que tira a restrição antiga, está na parte 2, que o Bruno aplica no editor de SQL do Supabase.
--
-- Muda, com as contas da app (`contratosQueSobrepoem` e `ocupaAte` em `contratacao/rascunhos.ts`, `gestao/dados.ts`,
-- `gestao/alertasLegais.ts` e o `casasCoerentes`):
-- - `registar_renovacao`: a sobreposição da renovação a outro contrato da unidade conta-se pela regra nova;
-- - `privado.alertas_legais`: um contrato seguido de outro da mesma unidade a começar no último dia dele já não pede que
--   se decida a renovação (o "seguido" passa de `>` a `>=`), como na app (`contarAlertas`);
-- - `privado.desfazer_cessacao`: a recusa diz que o outro contrato começa no dia de efeito ou depois, que agora pode
--   ser o próprio dia de efeito.
--
-- Cada corpo é o que estava em vigor a 11 de novembro de 2026 (pg_get_functiondef), só com estas trocas.

-- --- A renovação por aditamento ------------------------------------------------------

-- A versão em vigor (pg_get_functiondef a 11 de novembro de 2026), com a sobreposição pela regra nova: um contrato que
-- começa no último dia da renovação, ou acaba no primeiro, já não se sobrepõe a ela.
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
  -- O último dia de um contrato pode ser o primeiro do seguinte (o dia da troca), como na restrição
  -- contratos_sem_sobreposicao e na app (errosDaRenovacao).
  select * into outro from public.contratos x
  where x.unidade_id = k.unidade_id and x.organizacao_id = k.organizacao_id and x.id <> k.id
    and coalesce(x.termina_em, x.fim) >= x.inicio
    and x.inicio < novo_fim and comeca < coalesce(x.termina_em, x.fim)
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

-- --- Os alertas legais ---------------------------------------------------------------

-- A versão em vigor, com o "seguido" a partir do último dia do contrato (o dia da troca), e não só do seguinte.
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
          and d.inicio >= c.fim and coalesce(d.termina_em, d.fim) >= d.inicio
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

-- --- Desfazer a cessação -------------------------------------------------------------

-- A versão em vigor, com a recusa da sobreposição a dizer o dia de efeito também: o contrato seguinte pode começar no
-- próprio dia de efeito, que é o dia da troca.
create or replace function privado.desfazer_cessacao(qual text)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  c public.cessacoes;
  k public.contratos;
  renovado public.contratos;
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
begin
  -- Primeiro o contrato, e só depois a cessação e a saída, como as outras funções: sem isto, um registar_saida ao
  -- mesmo tempo deixava a saída gravada e a cessação desfeita.
  select * into k from public.contratos x where x.id = qual for update;
  if not found or not (k.organizacao_id in (select privado.minhas_organizacoes()) or privado.e_superadmin()) then
    raise exception 'Este contrato não tem cessação registada.' using errcode = 'P0001';
  end if;
  select * into c from public.cessacoes x
  where x.contrato_id = k.id and x.organizacao_id = k.organizacao_id and x.desfeita_em is null for update;
  if not found then
    raise exception 'Este contrato não tem cessação registada.' using errcode = 'P0001';
  end if;
  if c.efeito_em < hoje then
    raise exception 'O contrato já acabou, a %: a cessação já não se desfaz.', privado.dia(c.efeito_em)
      using errcode = 'P0001';
  end if;
  if c.forma <> 'caducidade'
    and exists (select 1 from public.liquidacoes l where l.contrato_id = k.id and l.desfeita_em is null) then
    raise exception 'A caução deste contrato já está liquidada: desfaça primeiro a liquidação.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.saidas s where s.contrato_id = k.id and s.desfeita_em is null) then
    raise exception 'A saída já está registada: a cessação já não se desfaz. Desfaça primeiro a saída.'
      using errcode = 'P0001';
  end if;
  -- Uma renovação revogada antes de começar não volta a renovar um contrato que, entretanto, passou a acabar mais
  -- cedo, ou que tem a cessação registada: ficava um vazio entre os dois, ou um contrato terminado e renovado.
  if k.renova_de is not null then
    select * into renovado from public.contratos x where x.id = k.renova_de and x.organizacao_id = k.organizacao_id
    for update;
    if found and coalesce(renovado.termina_em, renovado.fim) + 1 <> k.inicio then
      raise exception 'O contrato que este renovava passou a acabar a %: a renovação já não o continua, e a cessação não se desfaz.',
        privado.dia(coalesce(renovado.termina_em, renovado.fim)) using errcode = 'P0001';
    end if;
    if found and renovado.termina_em is not null then
      raise exception 'O contrato que este renovava tem a cessação registada: desfaça-a primeiro.' using errcode = 'P0001';
    end if;
  end if;
  begin
    update public.contratos set termina_em = null where id = k.id and organizacao_id = k.organizacao_id;
  exception when exclusion_violation then
    raise exception 'A unidade já tem outro contrato a começar a % ou depois: a cessação não se desfaz.',
      privado.dia(c.efeito_em) using errcode = 'P0001';
  end;
  update public.cessacoes set desfeita_em = now(), desfeita_por = auth.uid() where id = c.id;
  -- A renovação volta a valer: a caução volta a passar, se tinha passado e voltado (caucao_voltou), e se ainda puder.
  -- Uma que nunca passou fica como estava, com a caução que se registou à parte.
  if k.renova_de is not null and c.efeito_em < k.inicio and c.caucao_voltou then
    perform privado.passar_caucao_na_renovacao(k.organizacao_id, k.renova_de, k.id, false);
  end if;
end;
$function$;
