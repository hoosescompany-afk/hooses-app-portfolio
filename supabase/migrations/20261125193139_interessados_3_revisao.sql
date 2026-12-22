-- Os interessados, terceira parte: o que o ensaio da base de 25 de novembro de 2026 encontrou nas funções das partes 1
-- e 2 (todas corridas, em transacções desfeitas, com um gestor, um super admin, um inquilino, uma conta de fora e o
-- anónimo). Nenhuma assinatura muda.
--
-- 1. Um sim ou não que não se lê (`"consentimento": "talvez"`) dava um erro do Postgres em inglês ("invalid input
--    syntax for type boolean"). Lêem-se agora por `privado.sim`, que só aceita o verdadeiro do JSON (ou o texto
--    "true"): o resto é não, e o pedido segue as regras de sempre.
-- 2. `email_do_pedido` dava o pedido sem a gestora, e marcava-o mandado, quando a gestora deixou de ter a denominação
--    ou o email entre o formulário e o email: a função Edge não tinha em nome de quem escrever. Agora não dá nada e
--    não o marca.
-- 3. `confirmar_interesse`: um pedido pelo email de um interessado com o telemóvel de outra ficha entrava só na do
--    email. A decisão 8 do caderno diz que entra nas duas, com uma nota: entra também na do telemóvel.
-- 4. A função do gatilho dos interessados deixa de se poder chamar pela API (não fazia nada, mas estava à vista).

create or replace function privado.sim(v jsonb)
returns boolean language sql immutable set search_path = ''
as $$ select coalesce(v = 'true'::jsonb or v = '"true"'::jsonb, false); $$;
revoke all on function privado.sim(jsonb) from public, anon, authenticated;

revoke all on function privado.interessado_canonico() from public, anon, authenticated;

-- 1. Os sim ou não do pedido.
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
  procura text := d ->> 'procura';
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
  if privado.sim(d -> 'mais_cedo') is false then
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
  if procura is null or procura not in ('quarto', 'quarto_casal', 'casa') then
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

create or replace function public.registar_interesse(chave_da_ligacao text, dados jsonb, armadilha text, segundos numeric,
  origem text)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  l public.ligacoes_de_interesse;
  gestora jsonb;
  p jsonb;
  email_resumido text;
  falso text := 'pc-' || substr(privado.ligacao_ao_acaso(), 1, 10);
  novo text;
  recusa text;
  quer boolean := privado.sim(dados -> 'consentimento');
  canais text[] := '{}';
begin
  select * into l from public.ligacoes_de_interesse where chave = chave_da_ligacao and char_length(chave_da_ligacao) = 24;
  if not found then raise exception 'Esta ligação não abre nenhum formulário.' using errcode = 'P0001'; end if;
  gestora := privado.gestora_do_formulario(l.organizacao_id);
  if gestora is null then
    raise exception 'Este formulário ainda não está pronto. Fale com quem lhe deu a ligação.' using errcode = 'P0001';
  end if;
  if origem is null or not (origem in ('https://app.hooses.com', 'https://hooses-app.vercel.app')
    or origem ~ '^http://(localhost|127\.0\.0\.1):[0-9]{2,5}$') then
    raise exception 'Este formulário só se envia a partir da app.' using errcode = 'P0001';
  end if;

  -- Os limites contam-se uma ligação de cada vez.
  perform pg_advisory_xact_lock(hashtextextended('formulario:' || l.id, 0));

  if l.desligada_em is not null then recusa := 'desligada';
  elsif coalesce(armadilha, '') <> '' then recusa := 'armadilha';
  elsif coalesce(segundos, 0) < 3 then recusa := 'tempo';
  end if;

  p := privado.pedido_arrumado(l.organizacao_id, dados, true);
  if not privado.sim(dados -> 'maior') then
    raise exception 'Para pedir um quarto tem de ter 18 anos ou mais.' using errcode = 'P0001';
  end if;
  if quer then
    if jsonb_typeof(dados -> 'canais') = 'array' then
      select coalesce(array_agg(distinct x order by x), '{}') into canais from jsonb_array_elements_text(dados -> 'canais') x;
    end if;
    if canais = '{}' or not canais <@ array['email', 'whatsapp'] then
      raise exception 'Escolha por onde quer receber os outros quartos.' using errcode = 'P0001';
    end if;
  end if;
  email_resumido := privado.resumo_do_contacto(l.organizacao_id, p ->> 'email');

  if recusa is null and (select count(*) from public.entradas_do_formulario e
      where e.ligacao_id = l.id and e.recusa is null and e.quando > now() - interval '1 hour') >= 30 then
    recusa := 'limite';
  end if;
  if recusa is null and (select count(*) from public.entradas_do_formulario e
      where e.organizacao_id = l.organizacao_id and e.resumo_do_email = email_resumido and e.recusa is null
        and e.quando > now() - interval '1 day') >= 3 then
    recusa := 'limite';
  end if;
  if recusa is null and not quer and exists (select 1 from public.nao_contactar n
      where n.organizacao_id = l.organizacao_id and n.resumo in (email_resumido,
        privado.resumo_do_contacto(l.organizacao_id, privado.telemovel_canonico(p ->> 'telemovel')))) then
    recusa := 'nao_contactar';
  end if;

  insert into public.entradas_do_formulario (organizacao_id, ligacao_id, resumo_do_email, recusa)
  values (l.organizacao_id, l.id, email_resumido, recusa);
  if recusa is not null then return jsonb_build_object('pedido', falso); end if;

  novo := falso;
  insert into public.pedidos_por_confirmar (id, organizacao_id, ligacao_id, token, email, dados, origem)
  values (novo, l.organizacao_id, l.id, privado.ligacao_ao_acaso(), p ->> 'email',
    p || jsonb_build_object('consentimento', quer, 'canais', to_jsonb(canais),
      'canal', coalesce(l.canal, p ->> 'canal', 'outro'),
      'casas', case when l.casa_id is not null and (p -> 'casas') = '[]'::jsonb then jsonb_build_array(l.casa_id)
        else p -> 'casas' end),
    origem);
  return jsonb_build_object('pedido', novo);
end $$;
revoke all on function public.registar_interesse(text, jsonb, text, numeric, text) from public;
grant execute on function public.registar_interesse(text, jsonb, text, numeric, text) to anon, authenticated;

-- 2. Sem a gestora, não há email.
create or replace function privado.email_do_pedido(qual text)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  p public.pedidos_por_confirmar;
  gestora jsonb;
begin
  select * into p from public.pedidos_por_confirmar where id = qual for update;
  if not found or p.email_mandado_em is not null or p.confirmado_em is not null
    or p.criado_em < now() - interval '1 hour' then
    return null;
  end if;
  gestora := privado.gestora_do_formulario(p.organizacao_id);
  if gestora is null then return null; end if;
  update public.pedidos_por_confirmar set email_mandado_em = now() where id = qual;
  return jsonb_build_object('email', p.email, 'nome', p.dados ->> 'nome', 'token', p.token, 'origem', p.origem,
    'gestora', gestora);
end $$;
revoke all on function privado.email_do_pedido(text) from public, anon, authenticated;

-- 3. O pedido entra também na ficha do telemóvel, quando é outra.
create or replace function public.confirmar_interesse(token_do_pedido text)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  p public.pedidos_por_confirmar;
  d jsonb;
  i public.interessados;
  outro public.interessados;
  quer boolean;
  canais text[];
  gestora jsonb;
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  tel text;
  diferencas jsonb;
begin
  select * into p from public.pedidos_por_confirmar where token = token_do_pedido and char_length(token_do_pedido) = 24
    for update;
  if not found then return jsonb_build_object('estado', 'nao_existe'); end if;
  gestora := privado.gestora_do_formulario(p.organizacao_id);
  if p.confirmado_em is not null then
    return jsonb_build_object('estado', 'confirmado', 'gestora', gestora ->> 'marca');
  end if;
  if p.criado_em < now() - interval '7 days' then return jsonb_build_object('estado', 'caducado'); end if;
  d := p.dados;
  quer := coalesce((d ->> 'consentimento')::boolean, false);
  select coalesce(array_agg(x), '{}') into canais from jsonb_array_elements_text(coalesce(d -> 'canais', '[]')) x;
  tel := privado.telemovel_canonico(d ->> 'telemovel');

  perform pg_advisory_xact_lock(hashtextextended('interessados:' || p.organizacao_id, 0));
  select * into i from public.interessados where organizacao_id = p.organizacao_id and email = lower(p.email) for update;
  if found then
    diferencas := jsonb_strip_nulls(jsonb_build_object(
      'nome', case when d ->> 'nome' is distinct from i.nome then d ->> 'nome' end,
      'telemovel', case when tel is distinct from i.telemovel_canonico then d ->> 'telemovel' end));
    update public.interessados set
      entrada = (d ->> 'entrada')::date, mais_cedo = coalesce((d ->> 'mais_cedo')::boolean, false),
      duracao = d ->> 'duracao', procura = d ->> 'procura', orcamento = (d ->> 'orcamento')::numeric,
      casas = coalesce((select array_agg(x) from jsonb_array_elements_text(d -> 'casas') x), '{}'),
      ocupacao = d ->> 'ocupacao', mensagem = coalesce(d ->> 'mensagem', mensagem),
      acompanhante = coalesce(d -> 'acompanhante', acompanhante),
      estado = case when estado = 'desistiu' then 'novo' else estado end,
      motivo = case when estado = 'desistiu' then null else motivo end,
      consentimento_em = case when quer then now() else consentimento_em end,
      consentimento_texto = case when quer then privado.frase_do_consentimento(gestora ->> 'denominacao', canais)
        else consentimento_texto end,
      consentimento_canais = case when quer then canais else consentimento_canais end,
      conservar_ate = greatest(conservar_ate, privado.prazo_do_interessado(quer or consentimento_em is not null)),
      versao = versao + 1
    where id = i.id returning * into i;
    perform privado.movimento(i, 'pedido', 'pessoa', jsonb_build_object('pedido', d, 'contactos', diferencas,
      'voltou', i.estado = 'nao_seguimos'));
    -- O telemóvel do pedido é de outra ficha: o pedido entra também nela, com a nota, e a gestão decide (decisão 8).
    select * into outro from public.interessados
      where organizacao_id = p.organizacao_id and telemovel_canonico = tel and id <> i.id;
    if found then
      perform privado.movimento(outro, 'pedido', 'pessoa', jsonb_build_object('pedido', d,
        'contactos', jsonb_build_object('email', p.email), 'outra_ficha', true));
    end if;
  else
    select * into outro from public.interessados where organizacao_id = p.organizacao_id and telemovel_canonico = tel;
    if found then
      -- O telemóvel é de outra ficha: o pedido fica lá, e a gestão decide.
      perform privado.movimento(outro, 'pedido', 'pessoa', jsonb_build_object('pedido', d,
        'contactos', jsonb_build_object('email', p.email), 'outra_ficha', true));
    else
      insert into public.interessados (id, organizacao_id, nome, email, telemovel, acompanhante, entrada, mais_cedo,
        duracao, procura, orcamento, casas, ocupacao, mensagem, canal, ligacao_id, origem, consentimento_em,
        consentimento_texto, consentimento_canais, token_de_saida, conservar_ate)
      values ('it-' || substr(privado.ligacao_ao_acaso(), 1, 10), p.organizacao_id, d ->> 'nome', p.email,
        d ->> 'telemovel', d -> 'acompanhante', (d ->> 'entrada')::date, coalesce((d ->> 'mais_cedo')::boolean, false),
        d ->> 'duracao', d ->> 'procura', (d ->> 'orcamento')::numeric,
        coalesce((select array_agg(x) from jsonb_array_elements_text(d -> 'casas') x), '{}'),
        d ->> 'ocupacao', d ->> 'mensagem', coalesce(d ->> 'canal', 'outro'), p.ligacao_id, 'formulario',
        case when quer then now() end,
        case when quer then privado.frase_do_consentimento(gestora ->> 'denominacao', canais) end,
        case when quer then canais else '{}' end, privado.ligacao_ao_acaso(), privado.prazo_do_interessado(quer))
      returning * into i;
      perform privado.movimento(i, 'pedido', 'pessoa', jsonb_build_object('pedido', d));
    end if;
  end if;
  if quer then
    -- Quem consente outra vez, confirmado pelo email, sai da lista de não contactar.
    delete from public.nao_contactar n where n.organizacao_id = p.organizacao_id
      and n.resumo in (privado.resumo_do_contacto(p.organizacao_id, lower(p.email)),
        privado.resumo_do_contacto(p.organizacao_id, coalesce(tel, '')));
  end if;
  update public.pedidos_por_confirmar set confirmado_em = now() where id = p.id;
  return jsonb_build_object('estado', 'confirmado', 'gestora', gestora ->> 'marca');
end $$;
revoke all on function public.confirmar_interesse(text) from public;
grant execute on function public.confirmar_interesse(text) to anon, authenticated;
