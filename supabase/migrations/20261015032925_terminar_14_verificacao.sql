-- Terminar e renovar um contrato: o que a verificação da revisão final ainda pediu à base.
--
-- - Desfazer a revogação de uma renovação só volta a passar a caução quando ela tinha passado e voltado
--   (cessacoes.caucao_voltou): uma que nunca passou, registada à parte, ficava apagada e a do anterior dada por passada.
--   E privado.passar_caucao_na_renovacao, fora da assinatura, nunca escreve por cima de uma caução registada noutro dia.
-- - A recusa de registar à parte a caução que passou do anterior não vale numa renovação revogada antes de começar:
--   com outra renovação assinada para o mesmo início, a passagem é dessa, e não desta.

create or replace function privado.passar_caucao_na_renovacao(organizacao text, renovado text, novo text, ao_assinar boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.contratos;
  n public.contratos;
begin
  if not (organizacao in (select privado.minhas_organizacoes()) or privado.e_superadmin()) then
    raise exception 'Só a gestão do contrato o renova.' using errcode = 'P0001';
  end if;
  select * into a from public.contratos x where x.id = renovado and x.organizacao_id = organizacao for update;
  select * into n from public.contratos x where x.id = novo and x.organizacao_id = organizacao for update;
  if a.id is null or n.id is null or n.renova_de is distinct from a.id then
    return false;
  end if;
  -- Fora da assinatura, nunca por cima de uma caução que a renovação registou à parte.
  if not ao_assinar and n.caucao_recebida_em is not null and n.caucao_recebida_em <> n.inicio then
    return false;
  end if;
  if a.caucao <= 0 or a.caucao_recebida_em is null or a.caucao_devolvida is not null or a.termina_em is not null
    or n.caucao <> a.caucao or coalesce(n.termina_em, n.fim) < n.inicio
    or exists (
      select 1 from public.liquidacoes l
      where l.contrato_id = a.id and l.organizacao_id = organizacao and l.desfeita_em is null
    )
  then
    if ao_assinar then
      update public.contratos set caucao_recebida_em = null
      where id = n.id and organizacao_id = organizacao and caucao_recebida_em = n.inicio;
    end if;
    return false;
  end if;
  update public.contratos set caucao_devolvida = jsonb_build_object(
    'data', to_char(n.inicio, 'YYYY-MM-DD'), 'valor', a.caucao, 'motivo', 'Passou para o contrato que o renova.'
  )
  where id = a.id and organizacao_id = organizacao;
  update public.contratos set caucao_recebida_em = n.inicio where id = n.id and organizacao_id = organizacao;
  return true;
end;
$$;

create or replace function privado.desfazer_cessacao(qual text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
    raise exception 'O contrato já acabou, a %: a cessação já não se desfaz.', to_char(c.efeito_em, 'DD/MM/YYYY')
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
        to_char(coalesce(renovado.termina_em, renovado.fim), 'DD/MM/YYYY') using errcode = 'P0001';
    end if;
    if found and renovado.termina_em is not null then
      raise exception 'O contrato que este renovava tem a cessação registada: desfaça-a primeiro.' using errcode = 'P0001';
    end if;
  end if;
  begin
    update public.contratos set termina_em = null where id = k.id and organizacao_id = k.organizacao_id;
  exception when exclusion_violation then
    raise exception 'A unidade já tem outro contrato a começar depois de %: a cessação não se desfaz.',
      to_char(c.efeito_em, 'DD/MM/YYYY') using errcode = 'P0001';
  end;
  update public.cessacoes set desfeita_em = now(), desfeita_por = auth.uid() where id = c.id;
  -- A renovação volta a valer: a caução volta a passar, se tinha passado e voltado (caucao_voltou), e se ainda puder.
  -- Uma que nunca passou fica como estava, com a caução que se registou à parte.
  if k.renova_de is not null and c.efeito_em < k.inicio and c.caucao_voltou then
    perform privado.passar_caucao_na_renovacao(k.organizacao_id, k.renova_de, k.id, false);
  end if;
end;
$$;

create or replace function privado.registar_caucao_recebida(qual text, dia date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  k public.contratos := privado.contrato_da_gestao(qual, 'Só a gestão do contrato regista a caução.');
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
begin
  if k.caucao <= 0 then
    raise exception 'Este contrato não tem caução.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.liquidacoes l where l.contrato_id = k.id and l.desfeita_em is null) then
    raise exception 'A caução já está liquidada. Para mudar o dia em que entrou, desfaça primeiro a liquidação.'
      using errcode = 'P0001';
  end if;
  if dia > hoje then
    raise exception 'A caução não pode ter entrado depois de hoje.' using errcode = 'P0001';
  end if;
  -- A caução de uma renovação que passou do contrato anterior, ou que voltou para ele quando a renovação foi
  -- revogada antes de começar, não entrou à parte: registá-la punha a mesma caução a devolver duas vezes.
  if k.renova_de is not null and coalesce(k.termina_em, k.fim) >= k.inicio and exists (
    select 1 from public.contratos a
    where a.id = k.renova_de and a.organizacao_id = k.organizacao_id
      and a.caucao_devolvida ->> 'motivo' = 'Passou para o contrato que o renova.'
      and (a.caucao_devolvida ->> 'data')::date = k.inicio
  ) then
    raise exception 'A caução deste contrato passou do contrato anterior, no dia em que começa: não se regista à parte.'
      using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.cessacoes c
    where c.contrato_id = k.id and c.organizacao_id = k.organizacao_id and c.desfeita_em is null and c.caucao_voltou
  ) then
    raise exception 'A caução voltou ao contrato que este renovava, que não chegou a começar: não se regista aqui.'
      using errcode = 'P0001';
  end if;
  update public.contratos set caucao_recebida_em = dia where id = k.id and organizacao_id = k.organizacao_id;
end;
$$;
