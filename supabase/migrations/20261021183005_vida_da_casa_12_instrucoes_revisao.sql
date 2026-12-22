-- As instruções depois da revisão adversarial (21 de outubro de 2026). O que ela confirmou em vida_da_casa_10:
--
-- 1. Uma gravação e um espaço apagado (ou a casa passada a inteira) ao mesmo tempo deixavam a instrução presa a um
--    espaço que já não existe, ou aos quartos de uma casa inteira: o gatilho não via a gravação por confirmar. A
--    gravação tranca agora a casa (for share) e o espaço (for key share), e o apagar e a mudança de regime esperam.
-- 2. Uma ligação do YouTube com dois "v=" passava pelo segundo, e a app lê o primeiro (URLSearchParams): confere-se o
--    primeiro.
-- 3. Uma folha desactualizada recebia a frase do ficheiro ("não pertence a esta instrução") e não a da versão.
-- 4. Um ficheiro da app (o exemplo da demonstração) fica também num PDF, se for um PDF; num vídeo, se não for.

create or replace function privado.ficheiro_da_instrucao(escrito jsonb, tipo text, pasta text, existente jsonb)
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

  -- Um ficheiro da app (os vídeos da demonstração, e um PDF dela): só o que já lá estava, e do tipo da instrução (o
  -- PDF pela extensão).
  if escrito ? 'url' then
    if existente is null or not (existente ? 'url') or existente ->> 'url' is distinct from escrito ->> 'url'
      or (tipo = 'documento') <> (lower(existente ->> 'url') ~ '\.pdf$') then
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

create or replace function privado.gravar_instrucao(instrucao jsonb)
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
  -- A casa e o espaço trancam-se enquanto se grava: uma mudança de regime ou um espaço apagado ao mesmo tempo esperam
  -- por esta gravação, e os gatilhos deles vêem-na e passam-na para a casa em geral.
  select c.* into casa from public.casas c where c.id = instrucao ->> 'casa_id' for share;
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
    perform 1 from public.zonas z where z.id = onde_escrito and z.casa_id = casa.id for key share;
    if not found then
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
          and (coalesce((regexp_match('&' || coalesce(substring(resto from '^[^?#]*\?([^#]*)'), ''), '&v=([^&]*)'))[1], '')
              ~ '^[A-Za-z0-9_-]{11}$'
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
    if existente.id is not null and versao_aberta is not null and versao_aberta <> existente.versao then
      -- Uma folha desactualizada: o ficheiro que ela conhecia pode já não ser o desta instrução. Gravar o mesmo que lá
      -- está continua a não ser erro; outra coisa recusa-se com a frase da versão, e não com a do ficheiro.
      begin
        ficheiro_escrito := privado.ficheiro_da_instrucao(instrucao -> 'ficheiro', tipo_escrito,
          casa.organizacao_id || '/' || casa.id || '/' || id_da_instrucao || '/', existente.ficheiro);
      exception when sqlstate 'P0001' then
        if versao_aberta = 0 then
          raise exception 'Esta instrução já foi publicada. Feche a folha e abra-a na lista para a mudar.'
            using errcode = 'P0001';
        end if;
        raise exception 'Esta instrução mudou entretanto noutro sítio. Feche a folha e abra-a outra vez para ver como está.'
          using errcode = 'P0001';
      end;
    else
      ficheiro_escrito := privado.ficheiro_da_instrucao(instrucao -> 'ficheiro', tipo_escrito,
        casa.organizacao_id || '/' || casa.id || '/' || id_da_instrucao || '/',
        case when existente.id is not null then existente.ficheiro end);
    end if;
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
