-- A vida da casa pela gestão, terceira parte (21 de outubro de 2026): as instruções (caderno
-- docs/cadernos/2026-10-21-a-vida-da-casa.md, decisões 2 a 6 e 17 a 19).
--
-- 1. Escrevem-se por funções, e não directamente na tabela: privado.gravar_instrucao (criar e mudar) e
--    privado.apagar_instrucao. Conferem que quem escreve é da gestão da organização da casa (ou o super admin), o id
--    da app (in- e dez símbolos, só ao criar), a versão que a folha abriu (0 num novo), o título (1 a 200), a
--    descrição (até 2 000), onde se usa (a casa, os quartos numa casa por quartos, ou um espaço desta casa) e o que
--    cada tipo leva: a ligação (https, sem espaços, com o nome do sítio), o vídeo do YouTube ou do Vimeo (a ligação
--    de um vídeo que a app sabe mostrar; o nome do sítio põe-no a base), o vídeo carregado (MP4 ou WebM, até 50 MB) e
--    o PDF (até 20 MB). A base escreve o dia da publicação, quem assina (quem fala pela gestão), a versão e quem
--    escreveu (privado.autoria_das_instrucoes). O authenticated perde a escrita directa, e o anon a leitura.
-- 2. Os ficheiros vão para o contentor privado instrucoes, em <organização>/<casa>/<instrução>/<ficheiro>, e só
--    MP4, WebM e PDF entram (nunca image/*, que aceita SVG). A instrução guarda o caminho, o id do ficheiro (objeto)
--    e os bytes que o armazenamento diz; um ficheiro novo tem de ser de quem grava. Lê-o a gestão da organização, e
--    quem lê a instrução que o lista com aquele id (privado.ve_o_ficheiro_da_instrucao). Guarda-o e apaga-o a
--    gestão da organização. Os três vídeos da demonstração continuam a ser ficheiros da app (ficheiro.url), e só
--    ficam enquanto a instrução não trocar de ficheiro.
-- 3. Gravar devolve o caminho do ficheiro que deixou de se usar (trocado, ou de uma instrução que passou a ligação),
--    e apagar o da instrução apagada, para a app o apagar: o armazenamento não deixa apagar ficheiros por SQL.
-- 4. Apagar marca a instrução (apagado_em), e não a tira da base.
-- 5. Quem lê (decisão 4): a gestão todas, também as apagadas (para o Realtime lhe avisar o apagar); um residente as
--    da casa onde tem um contrato em vigor ou por começar (privado.casas_com_instrucoes). Até aqui lia as de qualquer
--    contrato, também depois de sair.
-- 6. Um espaço apagado, ou a casa passada a inteira (decisão 18): as instruções desse espaço, ou as "dos quartos",
--    passam para a casa em geral, por gatilhos de segurança definer (o gravar_casas corre com os privilégios de quem
--    o chama, que já não escreve na tabela). Uma casa apagada leva as instruções com ela.

alter table public.instrucoes add column versao integer not null default 1;
alter table public.instrucoes add column criada_em timestamptz;
alter table public.instrucoes add column alterada_em timestamptz;
alter table public.instrucoes add column apagado_em timestamptz;
update public.instrucoes set criada_em = (publicada + time '12:00') at time zone 'Europe/Lisbon' where criada_em is null;
alter table public.instrucoes alter column criada_em set default now();
alter table public.instrucoes alter column criada_em set not null;

create table privado.autoria_das_instrucoes (
  instrucao_id text primary key references public.instrucoes (id) on delete cascade,
  criado_por uuid references auth.users (id) on delete set null,
  criado_em timestamptz not null default now(),
  mudado_por uuid references auth.users (id) on delete set null,
  apagado_por uuid references auth.users (id) on delete set null
);
alter table privado.autoria_das_instrucoes enable row level security;
revoke all on table privado.autoria_das_instrucoes from public, anon, authenticated;

revoke insert, update, delete, truncate, trigger, references on public.instrucoes from anon, authenticated;
revoke select on public.instrucoes from anon;

-- As casas onde se tem um contrato em vigor ou por começar (que chegue a começar: um revogado antes do início acaba
-- na véspera dele).
create function privado.casas_com_instrucoes()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select distinct u.casa_id from public.contratos k
  join public.unidades u on u.id = k.unidade_id and u.organizacao_id = k.organizacao_id
  where k.id in (select privado.contratos_que_tenho())
    and coalesce(k.termina_em, k.fim) >= (now() at time zone 'Europe/Lisbon')::date
    and coalesce(k.termina_em, k.fim) >= k.inicio;
$$;
revoke all on function privado.casas_com_instrucoes() from public, anon;
grant execute on function privado.casas_com_instrucoes() to authenticated;

alter policy "A gestão e a casa leem instrucoes" on public.instrucoes
  using (
    organizacao_id in (select privado.minhas_organizacoes())
    or (select privado.e_superadmin())
    or (apagado_em is null and casa_id in (select privado.casas_com_instrucoes())));

-- Os tipos de ficheiro, com os das instruções: o vídeo que toca em todos os browsers, e o PDF.
create or replace function privado.tipos_de_ficheiro(tipo text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select case tipo
    when 'imagem' then array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif',
      'image/avif']
    when 'video' then array['video/mp4', 'video/webm', 'video/quicktime', 'video/3gpp', 'video/x-m4v']
    when 'audio' then array['audio/webm', 'audio/ogg', 'audio/mpeg', 'audio/mp3', 'audio/mp4', 'audio/aac', 'audio/wav',
      'audio/x-wav', 'audio/x-m4a']
    when 'documento' then array['application/pdf', 'text/plain', 'text/csv', 'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/vnd.oasis.opendocument.text', 'application/vnd.oasis.opendocument.spreadsheet',
      'application/vnd.oasis.opendocument.presentation', 'application/zip', 'application/x-zip-compressed']
    when 'instrucao-video' then array['video/mp4', 'video/webm']
    when 'instrucao-documento' then array['application/pdf']
    else array[]::text[]
  end;
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('instrucoes', 'instrucoes', false, 52428800, array['video/mp4', 'video/webm', 'application/pdf'])
on conflict (id) do nothing;

-- O ficheiro de uma instrução de vídeo ou PDF, conferido: o mesmo que já lá estava (também um da app, na
-- demonstração), ou um ficheiro novo na pasta desta instrução, guardado por quem grava, do tipo e do tamanho certos.
create function privado.ficheiro_da_instrucao(escrito jsonb, tipo text, pasta text, existente jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  eu text := (select auth.uid())::text;
  nome text;
  caminho text;
  objeto uuid;
  tipo_do_ficheiro text;
  tamanho text;
  limite bigint := case tipo when 'video' then 52428800 else 20971520 end;
  largura integer;
  altura integer;
begin
  if escrito is null or jsonb_typeof(escrito) is distinct from 'object' then
    if tipo = 'video' then
      raise exception 'Escolha o vídeo da instrução.' using errcode = 'P0001';
    end if;
    raise exception 'Escolha o PDF da instrução.' using errcode = 'P0001';
  end if;

  -- Um ficheiro da app (os vídeos da demonstração): só o que já lá estava, e só num vídeo.
  if escrito ? 'url' then
    if existente is null or not (existente ? 'url') or existente ->> 'url' is distinct from escrito ->> 'url'
      or tipo <> 'video' then
      raise exception 'Este ficheiro não pertence a esta instrução.' using errcode = 'P0001';
    end if;
    return existente;
  end if;

  caminho := case when jsonb_typeof(escrito -> 'caminho') = 'string' then escrito ->> 'caminho' end;
  if caminho is null or char_length(caminho) <= char_length(pasta) or left(caminho, char_length(pasta)) <> pasta
    or strpos(substr(caminho, char_length(pasta) + 1), '/') > 0 then
    raise exception 'Este ficheiro não pertence a esta instrução.' using errcode = 'P0001';
  end if;

  -- O mesmo ficheiro que já lá estava, guardado por quem for: confere-se o tipo outra vez (a instrução pode ter
  -- passado de vídeo a PDF).
  if existente is not null and existente ->> 'caminho' = caminho then
    select o.metadata ->> 'mimetype' into tipo_do_ficheiro
    from storage.objects o
    where o.bucket_id = 'instrucoes' and o.name = caminho collate "C" and o.id::text = existente ->> 'objeto'
      and o.archived_at is null and not coalesce(o.is_delete_marker, false)
    limit 1;
    if tipo_do_ficheiro is null then
      raise exception 'O ficheiro desta instrução já não está guardado. Escolha-o outra vez.' using errcode = 'P0001';
    end if;
    if not (lower(regexp_replace(split_part(tipo_do_ficheiro, ';', 1), '^\s+|\s+$', '', 'g'))
        = any (privado.tipos_de_ficheiro('instrucao-' || tipo))) then
      if tipo = 'video' then
        raise exception 'O ficheiro desta instrução não é um vídeo. Escolha o vídeo.' using errcode = 'P0001';
      end if;
      raise exception 'O ficheiro desta instrução não é um PDF. Escolha o PDF.' using errcode = 'P0001';
    end if;
    return existente;
  end if;

  nome := case when jsonb_typeof(escrito -> 'nome') = 'string' then btrim(escrito ->> 'nome') end;
  if coalesce(nome, '') = '' then
    raise exception 'O ficheiro não tem nome.' using errcode = 'P0001';
  end if;
  if char_length(nome) > 255 then
    raise exception 'O nome do ficheiro passa dos 255 caracteres.' using errcode = 'P0001';
  end if;
  if eu is not null then
    select o.id, o.metadata ->> 'mimetype', o.metadata ->> 'size' into objeto, tipo_do_ficheiro, tamanho
    from storage.objects o
    where o.bucket_id = 'instrucoes' and o.name = caminho collate "C" and o.owner_id = eu
      and o.archived_at is null and not coalesce(o.is_delete_marker, false)
    limit 1;
  end if;
  if objeto is null then
    raise exception 'Este ficheiro não pertence a esta instrução.' using errcode = 'P0001';
  end if;
  if tipo_do_ficheiro is null
    or not (lower(regexp_replace(split_part(tipo_do_ficheiro, ';', 1), '^\s+|\s+$', '', 'g'))
      = any (privado.tipos_de_ficheiro('instrucao-' || tipo))) then
    if tipo = 'video' then
      raise exception 'O vídeo % não toca em todos os telemóveis: grave-o ou converta-o em MP4, ou ponha-o no YouTube ou no Vimeo e cole aqui a ligação.',
        nome using errcode = 'P0001';
    end if;
    raise exception 'O ficheiro % não é um PDF.', nome using errcode = 'P0001';
  end if;
  if tamanho is null or tamanho !~ '^[0-9]{1,12}$' then
    raise exception 'Este ficheiro não pertence a esta instrução.' using errcode = 'P0001';
  end if;
  if tamanho::bigint > limite then
    if tipo = 'video' then
      raise exception 'O vídeo % passa dos 50 MB: corte-o, ou ponha-o no YouTube ou no Vimeo e cole aqui a ligação.',
        nome using errcode = 'P0001';
    end if;
    raise exception 'O PDF % passa dos 20 MB.', nome using errcode = 'P0001';
  end if;
  if tipo = 'video' then
    if jsonb_typeof(escrito -> 'largura') = 'number' and (escrito ->> 'largura') ~ '^[0-9]{1,5}$'
      and jsonb_typeof(escrito -> 'altura') = 'number' and (escrito ->> 'altura') ~ '^[0-9]{1,5}$' then
      largura := (escrito ->> 'largura')::integer;
      altura := (escrito ->> 'altura')::integer;
      if largura = 0 or altura = 0 then
        largura := null;
        altura := null;
      end if;
    end if;
  end if;
  return jsonb_strip_nulls(jsonb_build_object(
    'nome', nome,
    'caminho', caminho,
    'objeto', objeto::text,
    'bytes', tamanho::bigint,
    'largura', largura,
    'altura', altura));
end;
$$;
revoke all on function privado.ficheiro_da_instrucao(jsonb, text, text, jsonb) from public, anon, authenticated;

create function privado.gravar_instrucao(instrucao jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  eu uuid := (select auth.uid());
  id_da_instrucao text := instrucao ->> 'id';
  casa public.casas;
  titulo_escrito text := btrim(coalesce(instrucao ->> 'titulo', ''));
  descricao_escrita text := btrim(coalesce(instrucao ->> 'descricao', ''));
  onde_escrito text := coalesce(instrucao ->> 'onde', '');
  tipo_escrito text := instrucao ->> 'tipo';
  ligacao_escrita text;
  fonte_escrita text;
  anfitriao text;
  resto text;
  segundos_escritos integer;
  proporcao_escrita numeric;
  ficheiro_escrito jsonb;
  versao_aberta integer;
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  existente public.instrucoes;
  voz text;
begin
  if eu is null then
    raise exception 'Entre na sua conta para escrever uma instrução.' using errcode = 'P0001';
  end if;
  select c.* into casa from public.casas c where c.id = instrucao ->> 'casa_id';
  if not found then
    raise exception 'Esta casa já não existe.' using errcode = 'P0001';
  end if;
  if not (casa.organizacao_id in (select privado.minhas_organizacoes()) or privado.e_superadmin()) then
    raise exception 'Só a gestão da casa escreve instruções.' using errcode = 'P0001';
  end if;
  if titulo_escrito = '' then
    raise exception 'A instrução precisa de um título.' using errcode = 'P0001';
  end if;
  if char_length(titulo_escrito) > 200 then
    raise exception 'O título passa dos 200 caracteres.' using errcode = 'P0001';
  end if;
  if char_length(descricao_escrita) > 2000 then
    raise exception 'A descrição passa dos 2 000 caracteres.' using errcode = 'P0001';
  end if;
  if onde_escrito = 'quarto' then
    if casa.regime <> 'quartos' then
      raise exception 'Esta casa arrenda-se inteira: a instrução é da casa em geral.' using errcode = 'P0001';
    end if;
  elsif onde_escrito <> 'casa' then
    if not exists (select 1 from public.zonas z where z.id = onde_escrito and z.casa_id = casa.id) then
      raise exception 'Este espaço já não é desta casa. Escolha outra vez onde se usa.' using errcode = 'P0001';
    end if;
  end if;
  if tipo_escrito is null or tipo_escrito not in ('video', 'embutido', 'ligacao', 'documento') then
    raise exception 'Escolha o que a instrução leva: um vídeo, um vídeo do YouTube ou do Vimeo, uma ligação ou um PDF.'
      using errcode = 'P0001';
  end if;

  -- A ligação, na ligação e no vídeo do YouTube ou do Vimeo.
  if tipo_escrito in ('ligacao', 'embutido') then
    ligacao_escrita := btrim(coalesce(instrucao ->> 'ligacao', ''));
    if ligacao_escrita = '' then
      raise exception 'Cole a ligação.' using errcode = 'P0001';
    end if;
    if char_length(ligacao_escrita) > 2000 then
      raise exception 'A ligação passa dos 2 000 caracteres.' using errcode = 'P0001';
    end if;
    if ligacao_escrita ~ '[[:space:][:cntrl:]]' or ligacao_escrita !~* '^https://[^/?#@\\]+([/?#].*)?$' then
      raise exception 'A ligação tem de começar por https:// e não pode ter espaços.' using errcode = 'P0001';
    end if;
    anfitriao := lower(substring(ligacao_escrita from '^[hH][tT][tT][pP][sS]://([^/?#:]+)'));
    resto := substring(ligacao_escrita from '^[hH][tT][tT][pP][sS]://[^/?#]+(.*)$');
    if anfitriao is null or anfitriao !~ '^[^.]+(\.[^.]+)+$' then
      raise exception 'A ligação tem de começar por https:// e não pode ter espaços.' using errcode = 'P0001';
    end if;
    anfitriao := regexp_replace(anfitriao, '^www\.', '');
    if tipo_escrito = 'embutido' then
      -- As formas de ligação que a app sabe mostrar (src/lib/embutir.ts).
      if (anfitriao = 'youtu.be' and resto ~ '^/[A-Za-z0-9_-]{11}([?#].*)?$')
        or (anfitriao in ('youtube.com', 'm.youtube.com', 'youtube-nocookie.com')
          and (resto ~ '^[^?#]*\?([^#]*&)?v=[A-Za-z0-9_-]{11}(&|#|$)'
            or (resto !~ '^[^?#]*\?([^#]*&)?v=' and resto ~ '^/(shorts|embed|live|v)/[A-Za-z0-9_-]{11}([/?#].*)?$'))) then
        fonte_escrita := 'YouTube';
      elsif anfitriao in ('vimeo.com', 'player.vimeo.com') and resto ~ '^/([^?#]*/)?[0-9]+(/[^?#]*)?([?#].*)?$' then
        fonte_escrita := 'Vimeo';
      else
        raise exception 'Esta ligação não é de um vídeo do YouTube ou do Vimeo. Cole a ligação do vídeo, ou escolha "Ligação".'
          using errcode = 'P0001';
      end if;
    else
      fonte_escrita := btrim(coalesce(instrucao ->> 'fonte', ''));
      if fonte_escrita = '' then
        fonte_escrita := anfitriao;
      end if;
      if char_length(fonte_escrita) > 120 then
        raise exception 'O nome do sítio passa dos 120 caracteres.' using errcode = 'P0001';
      end if;
    end if;
  end if;

  -- A duração, nos vídeos; a proporção, no do YouTube ou do Vimeo (a de um vídeo carregado é a do ficheiro).
  if tipo_escrito in ('video', 'embutido') and jsonb_typeof(instrucao -> 'segundos') = 'number' then
    if (instrucao ->> 'segundos') !~ '^[0-9]{1,6}$' or (instrucao ->> 'segundos')::integer not between 1 and 86400 then
      raise exception 'A duração do vídeo não se lê.' using errcode = 'P0001';
    end if;
    segundos_escritos := (instrucao ->> 'segundos')::integer;
  end if;
  if tipo_escrito = 'embutido' and jsonb_typeof(instrucao -> 'proporcao') = 'number' then
    proporcao_escrita := round((instrucao ->> 'proporcao')::numeric, 4);
    if proporcao_escrita not between 0.25 and 4 then
      raise exception 'A forma do vídeo não se lê.' using errcode = 'P0001';
    end if;
  end if;
  if jsonb_typeof(instrucao -> 'versao') = 'number' then
    versao_aberta := (instrucao ->> 'versao')::integer;
  end if;

  -- Uma gravação de cada vez por instrução: a segunda lê o que a primeira deixou.
  perform pg_advisory_xact_lock(hashtextextended('instrucoes:' || coalesce(id_da_instrucao, ''), 0));
  select i.* into existente from public.instrucoes i where i.id = id_da_instrucao for update;
  if found then
    if existente.casa_id <> casa.id or existente.apagado_em is not null then
      raise exception 'Esta instrução já não existe. Feche a folha.' using errcode = 'P0001';
    end if;
  else
    -- A folha de uma instrução que já existia e entretanto se apagou não a cria outra vez.
    if versao_aberta is not null and versao_aberta > 0 then
      raise exception 'Esta instrução já não existe. Feche a folha.' using errcode = 'P0001';
    end if;
    if coalesce(id_da_instrucao, '') !~ '^in-[a-z0-9]{10}$' then
      raise exception 'A instrução não traz um identificador da app.' using errcode = 'P0001';
    end if;
  end if;

  if tipo_escrito in ('video', 'documento') then
    ficheiro_escrito := privado.ficheiro_da_instrucao(instrucao -> 'ficheiro', tipo_escrito,
      casa.organizacao_id || '/' || casa.id || '/' || id_da_instrucao || '/',
      case when existente.id is not null then existente.ficheiro end);
  end if;

  if existente.id is not null then
    -- O que já lá está: nada a mudar.
    if existente.titulo = titulo_escrito and existente.descricao = descricao_escrita and existente.onde = onde_escrito
      and existente.tipo = tipo_escrito and existente.ficheiro is not distinct from ficheiro_escrito
      and existente.segundos is not distinct from segundos_escritos
      and existente.ligacao is not distinct from ligacao_escrita and existente.fonte is not distinct from fonte_escrita
      and existente.proporcao is not distinct from proporcao_escrita then
      return null;
    end if;
    -- A folha de uma instrução nova diz que ela não existia.
    if versao_aberta = 0 then
      raise exception 'Esta instrução já foi publicada. Feche a folha e abra-a na lista para a mudar.'
        using errcode = 'P0001';
    end if;
    if versao_aberta is not null and versao_aberta <> existente.versao then
      raise exception 'Esta instrução mudou entretanto noutro sítio. Feche a folha e abra-a outra vez para ver como está.'
        using errcode = 'P0001';
    end if;
    update public.instrucoes i
    set titulo = titulo_escrito,
        descricao = descricao_escrita,
        onde = onde_escrito,
        tipo = tipo_escrito,
        ficheiro = ficheiro_escrito,
        segundos = segundos_escritos,
        ligacao = ligacao_escrita,
        fonte = fonte_escrita,
        proporcao = proporcao_escrita,
        versao = existente.versao + 1,
        alterada_em = now()
    where i.id = id_da_instrucao;
    insert into privado.autoria_das_instrucoes (instrucao_id, mudado_por) values (id_da_instrucao, eu)
    on conflict (instrucao_id) do update set mudado_por = excluded.mudado_por;
    -- O ficheiro que deixou de se usar, para a app o apagar.
    if existente.ficheiro ? 'caminho'
      and existente.ficheiro ->> 'caminho' is distinct from ficheiro_escrito ->> 'caminho' then
      return existente.ficheiro ->> 'caminho';
    end if;
    return null;
  end if;

  select coalesce(nullif(btrim(g.contacto), ''), nullif(btrim(g.marca), '')) into voz
  from public.entidades_gestoras g where g.organizacao_id = casa.organizacao_id;
  insert into public.instrucoes (id, organizacao_id, casa_id, titulo, descricao, onde, tipo, ficheiro, segundos,
    ligacao, fonte, proporcao, autor, publicada)
  values (id_da_instrucao, casa.organizacao_id, casa.id, titulo_escrito, descricao_escrita, onde_escrito, tipo_escrito,
    ficheiro_escrito, segundos_escritos, ligacao_escrita, fonte_escrita, proporcao_escrita, coalesce(voz, 'A gestão'),
    hoje);
  insert into privado.autoria_das_instrucoes (instrucao_id, criado_por) values (id_da_instrucao, eu);
  return null;
end;
$$;
revoke all on function privado.gravar_instrucao(jsonb) from public, anon;
grant execute on function privado.gravar_instrucao(jsonb) to authenticated;

create function public.gravar_instrucao(instrucao jsonb)
returns text
language sql
set search_path = ''
as $$ select privado.gravar_instrucao(instrucao); $$;
revoke all on function public.gravar_instrucao(jsonb) from public, anon;
grant execute on function public.gravar_instrucao(jsonb) to authenticated;

create function privado.apagar_instrucao(qual text, versao_aberta integer)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  eu uuid := (select auth.uid());
  existente public.instrucoes;
begin
  perform pg_advisory_xact_lock(hashtextextended('instrucoes:' || coalesce(qual, ''), 0));
  select i.* into existente from public.instrucoes i where i.id = qual for update;
  if not found or existente.apagado_em is not null
    or not (existente.organizacao_id in (select privado.minhas_organizacoes()) or privado.e_superadmin()) then
    raise exception 'Esta instrução já não existe.' using errcode = 'P0001';
  end if;
  if versao_aberta is not null and versao_aberta <> existente.versao then
    raise exception 'Esta instrução mudou entretanto noutro sítio. Feche a folha e abra-a outra vez para ver como está.'
      using errcode = 'P0001';
  end if;
  update public.instrucoes i set apagado_em = now(), versao = existente.versao + 1 where i.id = qual;
  insert into privado.autoria_das_instrucoes (instrucao_id, apagado_por) values (qual, eu)
  on conflict (instrucao_id) do update set apagado_por = excluded.apagado_por;
  return existente.ficheiro ->> 'caminho';
end;
$$;
revoke all on function privado.apagar_instrucao(text, integer) from public, anon;
grant execute on function privado.apagar_instrucao(text, integer) to authenticated;

create function public.apagar_instrucao(qual text, versao_aberta integer)
returns text
language sql
set search_path = ''
as $$ select privado.apagar_instrucao(qual, versao_aberta); $$;
revoke all on function public.apagar_instrucao(text, integer) from public, anon;
grant execute on function public.apagar_instrucao(text, integer) to authenticated;

-- Um espaço apagado: as instruções dele passam para a casa em geral. Numa casa apagada, as instruções vão com ela.
create function privado.instrucoes_do_espaco_apagado()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.casas c where c.id = old.casa_id) then
    update public.instrucoes i
    set onde = 'casa', versao = i.versao + 1, alterada_em = now()
    where i.casa_id = old.casa_id and i.onde = old.id;
  end if;
  return old;
end;
$$;
revoke all on function privado.instrucoes_do_espaco_apagado() from public, anon, authenticated;

create trigger instrucoes_do_espaco_apagado
  before delete on public.zonas
  for each row execute function privado.instrucoes_do_espaco_apagado();

-- A casa passada a inteira: as instruções "dos quartos" passam para a casa em geral.
create function privado.instrucoes_da_casa_inteira()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.instrucoes i
  set onde = 'casa', versao = i.versao + 1, alterada_em = now()
  where i.casa_id = new.id and i.onde = 'quarto';
  return null;
end;
$$;
revoke all on function privado.instrucoes_da_casa_inteira() from public, anon, authenticated;

create trigger instrucoes_da_casa_inteira
  after update of regime on public.casas
  for each row when (old.regime is distinct from new.regime and new.regime = 'inteira')
  execute function privado.instrucoes_da_casa_inteira();

-- Os ficheiros das instruções, no armazenamento.

-- A pasta de uma instrução onde quem está pode guardar: <organização>/<casa>/<instrução>/, de uma casa de uma
-- organização que gere, e de uma instrução que existe nessa casa ou com um id da app.
create function privado.pasta_de_instrucao_que_gero(nome text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select array_length(storage.foldername(nome), 1) = 3
    and ((storage.foldername(nome))[1] in (select privado.minhas_organizacoes()) or privado.e_superadmin())
    and exists (select 1 from public.casas c
      where c.id = (storage.foldername(nome))[2] and c.organizacao_id = (storage.foldername(nome))[1])
    and ((storage.foldername(nome))[3] ~ '^in-[a-z0-9]{10}$'
      or exists (select 1 from public.instrucoes i
        where i.id = (storage.foldername(nome))[3] and i.casa_id = (storage.foldername(nome))[2]
          and i.apagado_em is null));
$$;
revoke all on function privado.pasta_de_instrucao_que_gero(text) from public, anon;
grant execute on function privado.pasta_de_instrucao_que_gero(text) to authenticated;

-- Quem lê a instrução que lista o ficheiro, com aquele id, lê o ficheiro. Corre com os privilégios de quem lê: a
-- regra de leitura das instruções decide.
create function privado.ve_o_ficheiro_da_instrucao(nome text, objeto uuid)
returns boolean
language sql
stable
cost 1000
set search_path = ''
as $$
  select exists (
    select 1 from public.instrucoes i
    where i.id = split_part(nome, '/', 3)
      and i.casa_id = split_part(nome, '/', 2)
      and i.organizacao_id = split_part(nome, '/', 1)
      and i.apagado_em is null
      and i.ficheiro @> jsonb_build_object('caminho', nome, 'objeto', objeto::text));
$$;
revoke all on function privado.ve_o_ficheiro_da_instrucao(text, uuid) from public, anon;
grant execute on function privado.ve_o_ficheiro_da_instrucao(text, uuid) to authenticated;

create policy "A gestão guarda os ficheiros das instruções"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'instrucoes'
    and owner_id = (select auth.uid())::text
    and privado.pasta_de_instrucao_que_gero(name));

create policy "A gestão e a casa lêem os ficheiros das instruções"
  on storage.objects for select to authenticated
  using (bucket_id = 'instrucoes' and (
    (storage.foldername(name))[1] in (select privado.minhas_organizacoes())
    or (select privado.e_superadmin())
    or ((storage.foldername(name))[2] in (select privado.casas_com_instrucoes())
      and privado.ve_o_ficheiro_da_instrucao(name, id))));

create policy "A gestão apaga os ficheiros das instruções"
  on storage.objects for delete to authenticated
  using (bucket_id = 'instrucoes' and (
    (storage.foldername(name))[1] in (select privado.minhas_organizacoes())
    or (select privado.e_superadmin())));
