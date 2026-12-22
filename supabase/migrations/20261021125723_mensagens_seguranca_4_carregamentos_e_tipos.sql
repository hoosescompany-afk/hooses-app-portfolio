-- A segurança das mensagens, quarta parte (21 de outubro de 2026): o que a última verificação adversarial confirmou
-- do lado da base (três revisores, sete achados confirmados e catorze menores).
--
-- 1. A pasta de uma mensagem enviada fecha-se também a um carregamento que começou antes do envio. A regra de guardar
--    corre quando o carregamento começa; um carregamento resumível (ou um corpo mandado devagar) aberto antes de a
--    mensagem existir acabava depois dela, gravado pelo armazenamento como superutilizador, sem voltar à regra, e
--    trocava o ficheiro atrás das ligações já assinadas (que apontam para o caminho). Um gatilho antes de cada linha
--    nova do contentor anexos recusa-a quando já há uma mensagem com o id da pasta, também como superutilizador e num
--    "insert ... on conflict". As versões do armazenamento a partir da 1.81 voltam a correr a regra no fim; o gatilho
--    não depende disso.
-- 2. A lista aceita também o zip que o Windows entrega (application/x-zip-compressed), o vídeo .m4v (video/x-m4v) e o
--    áudio que alguns browsers dão como audio/mp3, que antes da terceira parte se enviavam.
-- 3. A recusa do tipo diz o que se aceita.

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
    else array[]::text[]
  end;
$$;
revoke all on function privado.tipos_de_ficheiro(text) from public, anon, authenticated;

update storage.buckets
set allowed_mime_types = privado.tipos_de_ficheiro('imagem') || privado.tipos_de_ficheiro('video')
  || privado.tipos_de_ficheiro('audio') || privado.tipos_de_ficheiro('documento')
where id = 'anexos';

create or replace function privado.anexos_conferidos(anexos jsonb, organizacao text, mensagem text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  pasta text := organizacao || '/' || mensagem || '/';
  eu text := (select auth.uid())::text;
  anexo jsonb;
  nome text;
  caminho text;
  objeto uuid;
  tipo_do_ficheiro text;
  tamanho text;
  vistos text[] := '{}';
  conferidos jsonb := '[]'::jsonb;
begin
  if anexos is null or jsonb_typeof(anexos) = 'null' then
    return conferidos;
  end if;
  if jsonb_typeof(anexos) <> 'array' then
    raise exception 'Os anexos desta mensagem não se lêem.' using errcode = 'P0001';
  end if;
  if jsonb_array_length(anexos) > 10 then
    raise exception 'Uma mensagem leva no máximo 10 anexos.' using errcode = 'P0001';
  end if;
  for anexo in select a from jsonb_array_elements(anexos) a loop
    if jsonb_typeof(anexo) <> 'object' or anexo ? 'url' then
      raise exception 'Este anexo não pertence a esta mensagem.' using errcode = 'P0001';
    end if;
    if jsonb_typeof(anexo -> 'tipo') is distinct from 'string'
      or anexo ->> 'tipo' not in ('imagem', 'video', 'audio', 'documento') then
      raise exception 'Um anexo não diz se é uma imagem, um vídeo, um áudio ou um documento.' using errcode = 'P0001';
    end if;
    nome := case when jsonb_typeof(anexo -> 'nome') = 'string' then anexo ->> 'nome' end;
    if nullif(btrim(coalesce(nome, '')), '') is null then
      raise exception 'Um anexo não tem nome.' using errcode = 'P0001';
    end if;
    if char_length(nome) > 255 then
      raise exception 'O nome de um anexo passa dos 255 caracteres.' using errcode = 'P0001';
    end if;
    caminho := case when jsonb_typeof(anexo -> 'caminho') = 'string' then anexo ->> 'caminho' end;
    objeto := null;
    if eu is not null and caminho is not null
      and char_length(caminho) > char_length(pasta)
      and left(caminho, char_length(pasta)) = pasta
      and strpos(substr(caminho, char_length(pasta) + 1), '/') = 0
      and not caminho = any(vistos) then
      select o.id, o.metadata ->> 'mimetype', o.metadata ->> 'size' into objeto, tipo_do_ficheiro, tamanho
      from storage.objects o
      where o.bucket_id = 'anexos' and o.name = caminho collate "C" and o.owner_id = eu
        and o.archived_at is null and not coalesce(o.is_delete_marker, false)
      limit 1;
    end if;
    if objeto is null then
      raise exception 'Este anexo não pertence a esta mensagem.' using errcode = 'P0001';
    end if;
    -- O tipo como o armazenamento o guardou, só com o que vem antes do ";" e sem os espaços das pontas; tem de estar,
    -- tal e qual, na lista do tipo do anexo. Um espaço ou uma tabulação a meio não se tira: o browser leria outro tipo.
    if tipo_do_ficheiro is null
      or not (lower(regexp_replace(split_part(tipo_do_ficheiro, ';', 1), '^\s+|\s+$', '', 'g'))
        = any(privado.tipos_de_ficheiro(anexo ->> 'tipo'))) then
      raise exception 'O ficheiro % não se envia nas mensagens: mande-o como fotografia (JPEG, PNG, WebP, GIF, HEIC), vídeo (MP4, MOV, WebM), áudio, PDF, documento do Office ou do LibreOffice, texto ou zip.',
        nome using errcode = 'P0001';
    end if;
    vistos := vistos || caminho;
    conferidos := conferidos || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
      'tipo', anexo ->> 'tipo',
      'nome', nome,
      'caminho', caminho,
      'objeto', objeto::text,
      'segundos', case when jsonb_typeof(anexo -> 'segundos') = 'number'
          and (anexo ->> 'segundos')::numeric between 0 and 86400
        then anexo -> 'segundos' end,
      'bytes', case when tamanho ~ '^[0-9]{1,12}$' then tamanho::bigint end
    )));
  end loop;
  return conferidos;
end;
$$;

create function privado.recusar_anexo_em_mensagem_enviada()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.bucket_id = 'anexos' and privado.mensagem_existe(split_part(new.name, '/', 2)) then
    raise exception 'A pasta desta mensagem já não recebe ficheiros.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function privado.recusar_anexo_em_mensagem_enviada() from public, anon, authenticated;

create trigger anexos_fechados_depois_do_envio
  before insert on storage.objects
  for each row when (new.bucket_id = 'anexos')
  execute function privado.recusar_anexo_em_mensagem_enviada();
