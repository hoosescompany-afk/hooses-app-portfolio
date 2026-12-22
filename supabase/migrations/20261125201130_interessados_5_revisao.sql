-- Os interessados, quinta parte: o que a revisão adversarial de 25 de novembro de 2026 confirmou na base (caderno
-- docs/cadernos/2026-11-18-interessados.md). Nenhuma assinatura muda, e nada se apaga: duas colunas novas e uma
-- restrição nova, sobre tabelas vazias.
--
-- 1. A lista de não contactar só larga o que se provou (decisão 19). Confirmar um pedido com consentimento prova o
--    email, e não o telemóvel: tirava da lista também o telemóvel do pedido, que podia ser de outra pessoa, e dava-lhe
--    o WhatsApp. Os resumos de quem sai guardam-se agora em grupo (`nao_contactar.grupo`, o mesmo para o email e o
--    telemóvel da mesma ficha), e o consentimento confirmado tira o email e o grupo dele, e mais nada. Um telemóvel da
--    lista que não é do grupo do email do pedido não entra no pedido: o pedido segue sem ele, e sem o WhatsApp.
-- 8. Um pedido de quem está na lista, sem a caixa dos outros quartos, deixava-se cair em silêncio (a página dizia que
--    se mandara o email). Responder ao pedido de agora não depende do consentimento (decisão 5): segue, confirmado pelo
--    email, e a pessoa continua na lista. A gestão pode mexer na ficha que daí nasce: o registo à mão só recusa os
--    contactos da lista quando são novos na ficha.
-- 3. O limite de três emails por dia conta a caixa (sem o "+etiqueta", e sem os pontos no Gmail), e há um segundo, de
--    dez por dia, que conta a caixa entre todas as organizações (`entradas_do_formulario.resumo_da_caixa`).
-- 6. Os resumos são um HMAC com uma chave que nasce aqui, ao acaso, no Vault, e não um sha256 sem segredo: o de um
--    telemóvel invertia-se por força bruta. As tabelas dos resumos estão vazias.
-- 4. Sair, ou o "Apagar" da gestão, apaga também os pedidos por confirmar da pessoa (pelo email ou pelo telemóvel), e
--    confirmar um pedido esvazia-o: fica só o que a página da ligação precisa para dizer "confirmado".
-- 5. O pedido que entra na ficha de outra pessoa ("outra_ficha") leva o prazo de quem o fez, e o trabalho de madrugada
--    apaga-o quando passa; sai também quando a pessoa do email sai ou é apagada.
-- 7. Numa ligação presa a uma casa, a casa entra no pedido só quando ele não diz as casas e procura o que ela arrenda:
--    uma lista vazia mandada pela página é "Qualquer uma".
-- 12. O texto do consentimento é o que a pessoa leu: o formulário manda-o (`dados.consentimento_texto`), a base confere-o
--    com a gestora desse momento e guarda-o no pedido, e a confirmação copia-o. Um consentimento sem texto não conta.

-- 6. A chave dos resumos, uma vez só (repetida, fica a que já lá está).
do $chave$
begin
  if not exists (select 1 from vault.secrets where name = 'hooses_resumos_dos_contactos') then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'hooses_resumos_dos_contactos',
      'A chave dos resumos dos contactos: a lista de não contactar e os limites do formulário de interesse.'
    );
  end if;
end;
$chave$;

create or replace function privado.resumo_do_contacto(organizacao text, contacto text)
returns text language plpgsql stable security definer set search_path = ''
as $$
declare
  k text;
begin
  if contacto is null then return null; end if;
  select s.decrypted_secret into k from vault.decrypted_secrets s where s.name = 'hooses_resumos_dos_contactos';
  if k is null then raise exception 'Falta a chave dos resumos dos contactos.'; end if;
  return encode(extensions.hmac(coalesce(organizacao, '') || ':' || contacto, k, 'sha256'), 'hex');
end $$;
revoke all on function privado.resumo_do_contacto(text, text) from public, anon, authenticated;

-- 3. A caixa de um email: em minúsculas, sem o "+etiqueta" e, no Gmail, sem os pontos. Só para os limites: o email
--    guarda-se como a pessoa o escreveu.
create or replace function privado.caixa_do_email(e text)
returns text language sql immutable set search_path = ''
as $$
  select case when x.u is null or x.d is null then x.l
    else coalesce(nullif(case when x.d in ('gmail.com', 'googlemail.com') then replace(split_part(x.u, '+', 1), '.', '')
      else split_part(x.u, '+', 1) end, ''), x.u)
      || '@' || case when x.d = 'googlemail.com' then 'gmail.com' else x.d end end
  from (select l, substring(l from '^([^@]*)@') u, substring(l from '@([^@]*)$') d
        from (select nullif(lower(btrim(coalesce(e, ''))), '') l) a) x;
$$;
revoke all on function privado.caixa_do_email(text) from public, anon, authenticated;

alter table public.entradas_do_formulario add column if not exists resumo_da_caixa text;
create index if not exists entradas_do_formulario_caixa on public.entradas_do_formulario (resumo_da_caixa, quando);

-- 1. O grupo de cada resumo: o mesmo para os contactos da mesma ficha.
alter table public.nao_contactar add column if not exists grupo text;
create index if not exists nao_contactar_grupo on public.nao_contactar (organizacao_id, grupo);

-- 12. Um consentimento guarda sempre o texto que o prova.
alter table public.interessados add constraint interessados_consentimento_com_texto
  check (consentimento_em is null or consentimento_texto is not null);

-- 1, 3, 7, 8 e 12. O formulário.
create or replace function public.registar_interesse(chave_da_ligacao text, dados jsonb, armadilha text, segundos numeric,
  origem text)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  l public.ligacoes_de_interesse;
  gestora jsonb;
  p jsonb;
  email_resumido text;
  caixa_resumida text;
  falso text := 'pc-' || substr(privado.ligacao_ao_acaso(), 1, 10);
  novo text;
  recusa text;
  quer boolean := privado.sim(dados -> 'consentimento');
  canais text[] := '{}';
  texto text;
  lido text := nullif(btrim(coalesce(dados ->> 'consentimento_texto', '')), '');
  tel text;
  grupo_do_email text;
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
    -- 12. O texto que a caixa mostrou é o desta gestora; outro, de uma página aberta antes de ela mudar, não se guarda.
    texto := privado.frase_do_consentimento(gestora ->> 'denominacao', canais);
    if lido is not null and lido is distinct from texto then
      raise exception 'Os dados da gestão mudaram desde que abriu esta página. Recarregue-a e envie outra vez.'
        using errcode = 'P0001';
    end if;
  end if;

  -- 3. Os limites contam a caixa do email, nesta organização e em todas.
  email_resumido := privado.resumo_do_contacto(l.organizacao_id, privado.caixa_do_email(p ->> 'email'));
  caixa_resumida := privado.resumo_do_contacto('', privado.caixa_do_email(p ->> 'email'));

  if recusa is null and (select count(*) from public.entradas_do_formulario e
      where e.ligacao_id = l.id and e.recusa is null and e.quando > now() - interval '1 hour') >= 30 then
    recusa := 'limite';
  end if;
  if recusa is null and (select count(*) from public.entradas_do_formulario e
      where e.organizacao_id = l.organizacao_id and e.resumo_do_email = email_resumido and e.recusa is null
        and e.quando > now() - interval '1 day') >= 3 then
    recusa := 'limite';
  end if;
  if recusa is null and (select count(*) from public.entradas_do_formulario e
      where e.resumo_da_caixa = caixa_resumida and e.recusa is null and e.quando > now() - interval '1 day') >= 10 then
    recusa := 'limite';
  end if;

  insert into public.entradas_do_formulario (organizacao_id, ligacao_id, resumo_do_email, resumo_da_caixa, recusa)
  values (l.organizacao_id, l.id, email_resumido, caixa_resumida, recusa);
  if recusa is not null then return jsonb_build_object('pedido', falso); end if;

  -- 1 e 8. A lista de não contactar não trava o pedido de agora, que se confirma pelo email. Um telemóvel da lista só
  -- fica no pedido quando é do grupo do email do pedido (os dois saíram juntos, e a confirmação prova o email).
  tel := privado.telemovel_canonico(p ->> 'telemovel');
  select n.grupo into grupo_do_email from public.nao_contactar n
    where n.organizacao_id = l.organizacao_id and n.resumo = privado.resumo_do_contacto(l.organizacao_id, p ->> 'email');
  if tel is not null and exists (select 1 from public.nao_contactar n
      where n.organizacao_id = l.organizacao_id and n.resumo = privado.resumo_do_contacto(l.organizacao_id, tel)
        and (grupo_do_email is null or n.grupo is null or n.grupo <> grupo_do_email)) then
    p := p - 'telemovel';
    canais := array_remove(canais, 'whatsapp');
    if canais = '{}' then quer := false; texto := null; end if;
  end if;

  novo := falso;
  insert into public.pedidos_por_confirmar (id, organizacao_id, ligacao_id, token, email, dados, origem)
  values (novo, l.organizacao_id, l.id, privado.ligacao_ao_acaso(), p ->> 'email',
    p || jsonb_build_object('consentimento', quer, 'canais', to_jsonb(canais),
      'canal', coalesce(l.canal, p ->> 'canal', 'outro'),
      -- 7. A casa da ligação entra só quando o pedido não diz as casas e procura o que ela arrenda.
      'casas', case when l.casa_id is not null and not (dados ? 'casas') and exists (select 1 from public.casas c
          where c.id = l.casa_id and c.organizacao_id = l.organizacao_id
            and (c.regime = 'inteira') = (p ->> 'procura' = 'casa'))
        then jsonb_build_array(l.casa_id) else p -> 'casas' end)
      || case when quer then jsonb_build_object('consentimento_texto', texto) else '{}'::jsonb end,
    origem);
  return jsonb_build_object('pedido', novo);
end $$;
revoke all on function public.registar_interesse(text, jsonb, text, numeric, text) from public;
grant execute on function public.registar_interesse(text, jsonb, text, numeric, text) to anon, authenticated;

-- 1, 4, 5 e 12. A confirmação.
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
  texto text;
  gestora jsonb;
  tel text;
  diferencas jsonb;
  grupo_do_email text;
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
  quer := privado.sim(d -> 'consentimento');
  select coalesce(array_agg(x), '{}') into canais from jsonb_array_elements_text(coalesce(d -> 'canais', '[]')) x;
  -- 12. O texto que a pessoa leu, guardado ao enviar; um pedido de antes desta parte monta-o com a gestora de agora, e
  -- sem ela não há consentimento que se prove.
  texto := coalesce(nullif(d ->> 'consentimento_texto', ''),
    privado.frase_do_consentimento(gestora ->> 'denominacao', canais));
  if quer and (texto is null or canais = '{}') then quer := false; end if;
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
      consentimento_texto = case when quer then texto else consentimento_texto end,
      consentimento_canais = case when quer then canais else consentimento_canais end,
      conservar_ate = greatest(conservar_ate, privado.prazo_do_interessado(quer or consentimento_em is not null)),
      versao = versao + 1
    where id = i.id returning * into i;
    perform privado.movimento(i, 'pedido', 'pessoa', jsonb_build_object('pedido', d, 'contactos', diferencas,
      'voltou', i.estado = 'nao_seguimos'));
    -- O telemóvel do pedido é de outra ficha: o pedido entra também nela, com a nota, e a gestão decide (decisão 8). A
    -- cópia leva o prazo de quem o fez (5).
    select * into outro from public.interessados
      where organizacao_id = p.organizacao_id and telemovel_canonico = tel and id <> i.id;
    if found then
      perform privado.movimento(outro, 'pedido', 'pessoa', jsonb_build_object('pedido', d,
        'contactos', jsonb_build_object('email', p.email), 'outra_ficha', true,
        'conservar_ate', privado.prazo_do_interessado(quer)));
    end if;
  else
    select * into outro from public.interessados where organizacao_id = p.organizacao_id and telemovel_canonico = tel;
    if found then
      -- O telemóvel é de outra ficha: o pedido fica lá, e a gestão decide, até ao prazo de quem o fez (5).
      perform privado.movimento(outro, 'pedido', 'pessoa', jsonb_build_object('pedido', d,
        'contactos', jsonb_build_object('email', p.email), 'outra_ficha', true,
        'conservar_ate', privado.prazo_do_interessado(quer)));
    else
      insert into public.interessados (id, organizacao_id, nome, email, telemovel, acompanhante, entrada, mais_cedo,
        duracao, procura, orcamento, casas, ocupacao, mensagem, canal, ligacao_id, origem, consentimento_em,
        consentimento_texto, consentimento_canais, token_de_saida, conservar_ate)
      values ('it-' || substr(privado.ligacao_ao_acaso(), 1, 10), p.organizacao_id, d ->> 'nome', p.email,
        d ->> 'telemovel', d -> 'acompanhante', (d ->> 'entrada')::date, coalesce((d ->> 'mais_cedo')::boolean, false),
        d ->> 'duracao', d ->> 'procura', (d ->> 'orcamento')::numeric,
        coalesce((select array_agg(x) from jsonb_array_elements_text(d -> 'casas') x), '{}'),
        d ->> 'ocupacao', d ->> 'mensagem', coalesce(d ->> 'canal', 'outro'), p.ligacao_id, 'formulario',
        case when quer then now() end, case when quer then texto end,
        case when quer then canais else '{}' end, privado.ligacao_ao_acaso(), privado.prazo_do_interessado(quer))
      returning * into i;
      perform privado.movimento(i, 'pedido', 'pessoa', jsonb_build_object('pedido', d));
    end if;
  end if;
  if quer then
    -- 1. Quem consente outra vez, confirmado pelo email, sai da lista de não contactar: o email que provou e o grupo
    -- dele (o telemóvel que saiu com ele). Um telemóvel da lista de outro grupo nem chegou ao pedido.
    select n.grupo into grupo_do_email from public.nao_contactar n
      where n.organizacao_id = p.organizacao_id and n.resumo = privado.resumo_do_contacto(p.organizacao_id, lower(p.email));
    delete from public.nao_contactar n where n.organizacao_id = p.organizacao_id
      and (n.resumo = privado.resumo_do_contacto(p.organizacao_id, lower(p.email))
        or (grupo_do_email is not null and n.grupo = grupo_do_email));
  end if;
  -- 4. Confirmado, o pedido esvazia-se: a ligação só precisa de dizer que já está.
  update public.pedidos_por_confirmar set confirmado_em = now(), email = '', dados = '{}'::jsonb where id = p.id;
  return jsonb_build_object('estado', 'confirmado', 'gestora', gestora ->> 'marca');
end $$;
revoke all on function public.confirmar_interesse(text) from public;
grant execute on function public.confirmar_interesse(text) to anon, authenticated;

-- 1, 4 e 5. Apagar.
create or replace function privado.apagar_o_interessado(i public.interessados, nao_contactar boolean)
returns void language plpgsql volatile security definer set search_path = ''
as $$
declare
  grupo text := 'g-' || substr(privado.ligacao_ao_acaso(), 1, 10);
begin
  if nao_contactar then
    insert into public.nao_contactar (organizacao_id, resumo, grupo)
    select i.organizacao_id, privado.resumo_do_contacto(i.organizacao_id, x), grupo
    from unnest(array[i.email, i.telemovel_canonico]) x where x is not null
    on conflict do nothing;
  end if;
  -- 4. Os pedidos da pessoa ainda por confirmar.
  delete from public.pedidos_por_confirmar q where q.organizacao_id = i.organizacao_id
    and q.confirmado_em is null
    and ((i.email is not null and lower(q.email) = i.email)
      or (i.telemovel_canonico is not null and privado.telemovel_canonico(q.dados ->> 'telemovel') = i.telemovel_canonico));
  -- 5. As cópias dos pedidos dela nas fichas de outras pessoas.
  if i.email is not null then
    delete from public.movimentos_de_interessados m where m.organizacao_id = i.organizacao_id
      and m.interessado_id <> i.id and m.tipo = 'pedido' and m.dados ->> 'outra_ficha' = 'true'
      and lower(m.dados -> 'contactos' ->> 'email') = i.email;
  end if;
  delete from public.interessados where id = i.id;
end $$;
revoke all on function privado.apagar_o_interessado(public.interessados, boolean) from public, anon, authenticated;

-- 5. De madrugada, também as cópias de um pedido noutra ficha cujo prazo passou.
create or replace function privado.apagar_interessados_fora_de_prazo()
returns void language plpgsql volatile security definer set search_path = ''
as $$
declare
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
begin
  delete from public.interessados i where i.conservar_ate < hoje
    or exists (select 1 from privado.contrato_do_interessado(i) c where c.inicio + 30 < hoje);
  delete from public.movimentos_de_interessados m where m.tipo = 'pedido' and m.dados ->> 'outra_ficha' = 'true'
    and m.dados ->> 'conservar_ate' ~ '^\d{4}-\d{2}-\d{2}$' and (m.dados ->> 'conservar_ate')::date < hoje;
  delete from public.pedidos_por_confirmar where criado_em < now() - interval '7 days';
  delete from public.entradas_do_formulario where quando < now() - interval '2 days';
end $$;
revoke all on function privado.apagar_interessados_fora_de_prazo() from public, anon, authenticated;

-- 8. A gestão mexe na ficha de quem está na lista e pediu pelo formulário: só os contactos novos na ficha se recusam.
create or replace function public.gravar_interessado(i jsonb)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  qual text := i ->> 'id';
  versao_aberta integer := coalesce((i ->> 'versao')::integer, 0);
  org text := i ->> 'organizacao_id';
  existente public.interessados;
  p jsonb;
  tel text;
  canal_dito text := i ->> 'canal';
begin
  if (select auth.uid()) is null then raise exception 'Entre na sua conta.' using errcode = 'P0001'; end if;
  if versao_aberta = 0 then
    if qual is null or qual !~ '^it-[a-km-np-z2-9]{10}$' then
      raise exception 'Este interessado não tem um id que a app reconheça.' using errcode = 'P0001';
    end if;
    if not privado.gere_os_interessados(org) then
      raise exception 'Só a gestão da organização mexe nos interessados.' using errcode = 'P0001';
    end if;
    perform pg_advisory_xact_lock(hashtextextended('interessado:' || qual, 0));
    select * into existente from public.interessados where id = qual;
    if found then
      if existente.nome = btrim(i ->> 'nome') then return jsonb_build_object('id', qual, 'versao', existente.versao); end if;
      raise exception 'Este interessado já foi registado. Feche e abra outra vez para ver como está.'
        using errcode = 'P0001';
    end if;
  else
    existente := privado.interessado_da_gestao(qual, versao_aberta);
    org := existente.organizacao_id;
  end if;
  p := privado.pedido_arrumado(org, i, false);
  if canal_dito is null or canal_dito not in ('idealista', 'olx', 'uniplaces', 'spotahome', 'facebook', 'instagram',
    'whatsapp', 'telefone', 'recomendacao', 'site', 'outro') then
    raise exception 'Diga por onde chegou.' using errcode = 'P0001';
  end if;
  tel := privado.telemovel_canonico(p ->> 'telemovel');
  perform pg_advisory_xact_lock(hashtextextended('interessados:' || org, 0));
  if exists (select 1 from public.interessados x where x.organizacao_id = org and x.id <> qual
      and x.email = p ->> 'email') then
    raise exception 'Já há um interessado com este email.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.interessados x where x.organizacao_id = org and x.id <> qual
      and x.telemovel_canonico = tel) then
    raise exception 'Já há um interessado com este telemóvel.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.nao_contactar n where n.organizacao_id = org
      and n.resumo in (
        case when versao_aberta = 0 or (p ->> 'email') is distinct from existente.email
          then privado.resumo_do_contacto(org, p ->> 'email') end,
        case when versao_aberta = 0 or tel is distinct from existente.telemovel_canonico
          then privado.resumo_do_contacto(org, tel) end)) then
    raise exception 'Esta pessoa pediu para não ser contactada. Só um pedido dela pelo formulário a traz de volta.'
      using errcode = 'P0001';
  end if;
  if versao_aberta = 0 then
    if coalesce((i ->> 'pediu_contacto')::boolean, false) is false then
      raise exception 'Confirme que a pessoa pediu para ser contactada.' using errcode = 'P0001';
    end if;
    insert into public.interessados (id, organizacao_id, nome, email, telemovel, acompanhante, entrada, mais_cedo,
      duracao, procura, orcamento, casas, ocupacao, mensagem, canal, origem, token_de_saida, conservar_ate)
    values (qual, org, p ->> 'nome', p ->> 'email', p ->> 'telemovel', p -> 'acompanhante', (p ->> 'entrada')::date,
      coalesce((p ->> 'mais_cedo')::boolean, false), p ->> 'duracao', p ->> 'procura', (p ->> 'orcamento')::numeric,
      coalesce((select array_agg(x) from jsonb_array_elements_text(p -> 'casas') x), '{}'), p ->> 'ocupacao',
      p ->> 'mensagem', canal_dito, 'gestao', privado.ligacao_ao_acaso(), privado.prazo_do_interessado(false))
    returning * into existente;
    perform privado.movimento(existente, 'dados', 'gestao', jsonb_build_object('registado', true));
  else
    update public.interessados set nome = p ->> 'nome', email = p ->> 'email', telemovel = p ->> 'telemovel',
      acompanhante = p -> 'acompanhante', entrada = (p ->> 'entrada')::date,
      mais_cedo = coalesce((p ->> 'mais_cedo')::boolean, false), duracao = p ->> 'duracao', procura = p ->> 'procura',
      orcamento = (p ->> 'orcamento')::numeric,
      casas = coalesce((select array_agg(x) from jsonb_array_elements_text(p -> 'casas') x), '{}'),
      ocupacao = p ->> 'ocupacao', mensagem = p ->> 'mensagem', canal = canal_dito, versao = versao + 1
    where id = qual returning * into existente;
    perform privado.movimento(existente, 'dados', 'gestao', '{}'::jsonb);
  end if;
  return jsonb_build_object('id', existente.id, 'versao', existente.versao);
end $$;
revoke all on function public.gravar_interessado(jsonb) from public, anon;
grant execute on function public.gravar_interessado(jsonb) to authenticated;
