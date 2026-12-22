-- Os interessados, quarta parte (as funções): três lacunas entre o caderno docs/cadernos/2026-11-18-interessados.md e a
-- base das partes 1 a 3. Nenhuma assinatura muda, e nada se apaga.
--
-- 1. Decisão 10: no registo à mão, obrigatórios só o nome, o canal e um contacto. `pedido_arrumado` deixa a procura e
--    a entrada (ou "o mais cedo possível") por dizer quando o pedido não vem do formulário; o que vier dito confere-se
--    como sempre. As restrições da tabela mudaram na parte anterior (`…_interessados_4_restricoes.sql`).
-- 2. Decisão 23: quando um contrato passa a ocupar uma unidade (assinar um rascunho, importar, registar uma renovação),
--    quem estava em Proposta por um rascunho dessa unidade, com datas que o contrato agora ocupa, e não é quem ficou com
--    ele, volta a Em contacto, com um movimento "estado" que o diz. Num gatilho de restrição adiado em `contratos`, para
--    correr no fim da transacção, quando o rascunho assinado já tem o `contrato_id` e o contrato os titulares: as funções
--    da contratação não mudam.
-- 3. Decisão 3: uma organização nova nasce com a ligação geral do formulário, como a parte 1 a deu às que já existiam.
--    Num gatilho em `organizacoes`: `criar_organizacao` não muda.

-- 1. A procura e a entrada, opcionais na gestão.
create or replace function privado.pedido_arrumado(organizacao text, d jsonb, do_formulario boolean)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  nome text := btrim(coalesce(d ->> 'nome', ''));
  email text := nullif(lower(btrim(coalesce(d ->> 'email', ''))), '');
  telemovel text := nullif(btrim(coalesce(d ->> 'telemovel', '')), '');
  entrada date;
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  orcamento numeric;
  casas text[] := '{}';
  acompanhante jsonb;
  a_nome text; a_email text; a_tel text;
  procura text := nullif(d ->> 'procura', '');
  mensagem text := nullif(btrim(coalesce(d ->> 'mensagem', '')), '');
begin
  if jsonb_typeof(d) <> 'object' or pg_column_size(d) > 20000 then
    raise exception 'O pedido não se lê.' using errcode = 'P0001';
  end if;
  if nome = '' then raise exception 'Escreva o nome.' using errcode = 'P0001'; end if;
  if char_length(nome) > 120 then raise exception 'O nome passa dos 120 caracteres.' using errcode = 'P0001'; end if;
  if do_formulario and email is null then raise exception 'Escreva o email.' using errcode = 'P0001'; end if;
  if do_formulario and telemovel is null then raise exception 'Escreva o telemóvel.' using errcode = 'P0001'; end if;
  if email is null and telemovel is null then
    raise exception 'Escreva o telemóvel ou o email.' using errcode = 'P0001';
  end if;
  if email is not null and not privado.email_valido(email) then
    raise exception 'Este email não parece completo: confirme o que vem antes e depois do @.' using errcode = 'P0001';
  end if;
  if telemovel is not null and not privado.telemovel_valido(telemovel) then
    raise exception 'Este telemóvel não parece completo. Um número estrangeiro começa por + e o indicativo do país.'
      using errcode = 'P0001';
  end if;
  -- Na gestão, a entrada pode ficar por dizer; dita, confere-se como no formulário.
  if privado.sim(d -> 'mais_cedo') is false and (do_formulario or coalesce(d ->> 'entrada', '') <> '') then
    if coalesce(d ->> 'entrada', '') !~ '^\d{4}-\d{2}-\d{2}$' then
      raise exception 'Diga a partir de quando, ou escolha "O mais cedo possível".' using errcode = 'P0001';
    end if;
    begin entrada := (d ->> 'entrada')::date;
    exception when others then raise exception 'Este dia não existe.' using errcode = 'P0001'; end;
    if entrada < hoje then raise exception 'Este dia já passou.' using errcode = 'P0001'; end if;
    if entrada > hoje + interval '2 years' then
      raise exception 'Este dia é daqui a mais de dois anos.' using errcode = 'P0001';
    end if;
  end if;
  if coalesce(d ->> 'duracao', '') not in ('', 'curta', 'media', 'ano') then
    raise exception 'O tempo não se lê.' using errcode = 'P0001';
  end if;
  -- Na gestão, a procura pode ficar por dizer; dita, confere-se como no formulário.
  if procura is null and do_formulario or procura is not null and procura not in ('quarto', 'quarto_casal', 'casa') then
    raise exception 'Diga o que procura.' using errcode = 'P0001';
  end if;
  if procura = 'casa' and not exists (select 1 from public.casas where organizacao_id = organizacao and regime = 'inteira')
    or procura <> 'casa' and not exists (select 1 from public.casas where organizacao_id = organizacao and regime = 'quartos')
  then
    raise exception 'Esta gestão não arrenda o que escolheu.' using errcode = 'P0001';
  end if;
  if nullif(d ->> 'orcamento', '') is not null then
    begin orcamento := (d ->> 'orcamento')::numeric;
    exception when others then raise exception 'O valor não se lê.' using errcode = 'P0001'; end;
    if orcamento <= 0 then raise exception 'O valor tem de ser maior do que zero.' using errcode = 'P0001'; end if;
    if orcamento > 99999.99 then raise exception 'O valor passa dos 99 999,99 €.' using errcode = 'P0001'; end if;
    if orcamento <> round(orcamento, 2) then
      raise exception 'O valor vai até aos cêntimos.' using errcode = 'P0001';
    end if;
  end if;
  if jsonb_typeof(d -> 'casas') = 'array' then
    select coalesce(array_agg(distinct x), '{}') into casas from jsonb_array_elements_text(d -> 'casas') x;
    if exists (select 1 from unnest(casas) x where x not in (select id from public.casas where organizacao_id = organizacao))
    then
      raise exception 'Uma das casas escolhidas já não existe.' using errcode = 'P0001';
    end if;
  end if;
  if coalesce(d ->> 'ocupacao', '') not in ('', 'estudo', 'trabalho', 'outro') then
    raise exception 'A ocupação não se lê.' using errcode = 'P0001';
  end if;
  if char_length(mensagem) > 2000 then
    raise exception 'A mensagem passa dos 2 000 caracteres.' using errcode = 'P0001';
  end if;
  -- Quem vem com a pessoa só num quarto para um casal ou numa casa inteira, como na app (sem a procura, não se guarda).
  if jsonb_typeof(d -> 'acompanhante') = 'object' and procura <> 'quarto' then
    a_nome := nullif(btrim(coalesce(d -> 'acompanhante' ->> 'nome', '')), '');
    a_email := nullif(lower(btrim(coalesce(d -> 'acompanhante' ->> 'email', ''))), '');
    a_tel := nullif(btrim(coalesce(d -> 'acompanhante' ->> 'telemovel', '')), '');
    if a_email is not null and not privado.email_valido(a_email) then
      raise exception 'O email de quem vem consigo não parece completo.' using errcode = 'P0001';
    end if;
    if a_tel is not null and not privado.telemovel_valido(a_tel) then
      raise exception 'O telemóvel de quem vem consigo não parece completo.' using errcode = 'P0001';
    end if;
    if char_length(a_nome) > 120 then
      raise exception 'O nome de quem vem consigo passa dos 120 caracteres.' using errcode = 'P0001';
    end if;
    if a_nome is not null or a_email is not null or a_tel is not null then
      acompanhante := jsonb_strip_nulls(jsonb_build_object('nome', a_nome, 'email', a_email, 'telemovel', a_tel));
    end if;
  end if;
  if coalesce(d ->> 'canal', '') <> '' and d ->> 'canal' not in ('idealista', 'olx', 'uniplaces', 'spotahome',
    'facebook', 'instagram', 'whatsapp', 'telefone', 'recomendacao', 'site', 'outro') then
    raise exception 'O canal não se lê.' using errcode = 'P0001';
  end if;
  return jsonb_strip_nulls(jsonb_build_object(
    'nome', nome, 'email', email, 'telemovel', telemovel, 'entrada', entrada,
    'mais_cedo', privado.sim(d -> 'mais_cedo'), 'duracao', nullif(d ->> 'duracao', ''),
    'procura', procura, 'orcamento', orcamento, 'casas', to_jsonb(casas),
    'ocupacao', nullif(d ->> 'ocupacao', ''), 'mensagem', mensagem, 'acompanhante', acompanhante,
    'canal', nullif(d ->> 'canal', '')));
end $$;
revoke all on function privado.pedido_arrumado(text, jsonb, boolean) from public, anon, authenticated;

-- 2. Um quarto que fica ocupado tira as propostas dos outros.
--
-- Conta a proposta pelo último movimento "proposta" do interessado (o rascunho e a unidade), e só quando as datas do
-- rascunho, se ele ainda existe, chocam com as do contrato pela regra de `contratos_sem_sobreposicao` (o último dia de
-- um é o primeiro do outro sem choque: o dia da troca). Quem ficou com o contrato (o rascunho assinado é o dele, ou
-- `privado.contrato_do_interessado` dá este contrato) fica como está. O movimento não leva a chave `unidade`: a app lê-a
-- como uma unidade mostrada à pessoa, e a nota do quarto ocupado (que vem da proposta) sumia.
create or replace function privado.propostas_de_um_quarto_ocupado()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  c public.contratos;
  assinado text;
  ocupa daterange;
  p record;
  i public.interessados;
  frase text;
begin
  select * into c from public.contratos where id = new.id;
  if not found or c.unidade_id is null then return null; end if;
  ocupa := daterange(c.inicio, case
      when coalesce(c.termina_em, c.fim) < c.inicio then c.inicio
      when coalesce(c.termina_em, c.fim) = c.inicio then c.inicio + 1
      else coalesce(c.termina_em, c.fim) end, '[)');
  if isempty(ocupa) then return null; end if;
  select r.id into assinado from public.rascunhos r
  where r.organizacao_id = c.organizacao_id and (r.contrato_id = c.id or 'ct-' || r.id = c.id)
  limit 1;
  select case when u.tipo = 'casa' then 'A casa ' || ca.nome || ' ficou ocupada por outro contrato.'
    else 'O ' || u.nome || ' · ' || ca.nome || ' ficou ocupado por outro contrato.' end
  into frase
  from public.unidades u join public.casas ca on ca.id = u.casa_id where u.id = c.unidade_id;

  for p in
    select x.id as interessado_id, m.dados ->> 'rascunho' as rascunho
    from public.interessados x
    cross join lateral (
      select mv.dados from public.movimentos_de_interessados mv
      where mv.interessado_id = x.id and mv.tipo = 'estado' and mv.dados ->> 'estado' = 'proposta'
      order by mv.quando desc, mv.id desc limit 1) m
    where x.organizacao_id = c.organizacao_id and x.estado = 'proposta'
      and m.dados ->> 'unidade' = c.unidade_id
      and (m.dados ->> 'rascunho') is distinct from assinado
  loop
    if exists (select 1 from public.rascunhos r where r.id = p.rascunho and not (ocupa && daterange(r.inicio, case
        when r.fim < r.inicio then r.inicio when r.fim = r.inicio then r.inicio + 1 else r.fim end, '[)'))) then
      continue;
    end if;
    perform pg_advisory_xact_lock(hashtextextended('interessado:' || p.interessado_id, 0));
    select * into i from public.interessados where id = p.interessado_id for update;
    if not found or i.estado <> 'proposta' then continue; end if;
    if exists (select 1 from public.rascunhos r where r.id = assinado and r.interessado_id = i.id)
      or exists (select 1 from privado.contrato_do_interessado(i) k where k.contrato_id = c.id) then
      continue;
    end if;
    update public.interessados set estado = 'contacto', resposta_ate = null, versao = versao + 1
    where id = i.id returning * into i;
    perform privado.movimento(i, 'estado', 'gestao', jsonb_strip_nulls(jsonb_build_object('estado', 'contacto',
      'ocupada', true, 'unidade_ocupada', c.unidade_id, 'contrato', c.id, 'rascunho_da_proposta', p.rascunho,
      'nota', frase)));
  end loop;
  return null;
end $$;
revoke all on function privado.propostas_de_um_quarto_ocupado() from public, anon, authenticated;

create constraint trigger contratos_ocupam_as_propostas
  after insert on public.contratos
  deferrable initially deferred
  for each row execute function privado.propostas_de_um_quarto_ocupado();

-- 3. A ligação geral de uma organização nova, com a forma da parte 1.
create or replace function privado.ligacao_geral_da_organizacao_nova()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.ligacoes_de_interesse (id, organizacao_id, chave, nome)
  values ('li-' || substr(privado.ligacao_ao_acaso(), 1, 8), new.id, privado.ligacao_ao_acaso(), 'Ligação geral');
  return null;
end $$;
revoke all on function privado.ligacao_geral_da_organizacao_nova() from public, anon, authenticated;

create trigger organizacoes_ligacao_geral
  after insert on public.organizacoes
  for each row execute function privado.ligacao_geral_da_organizacao_nova();
