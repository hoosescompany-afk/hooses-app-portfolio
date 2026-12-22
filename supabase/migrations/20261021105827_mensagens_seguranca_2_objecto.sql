-- A segurança das mensagens, segunda parte (21 de outubro de 2026): o que a revisão adversarial da primeira parte
-- encontrou.
--
-- 1. O anexo prende-se ao ficheiro, e não só ao nome dele. A primeira parte conferia o caminho, e a leitura seguia-o:
--    quem enviou podia apagar o ficheiro (a regra "Quem guardou um anexo apaga-o" deixa) e guardar outro no mesmo
--    caminho, e a mensagem passava a mostrar outra coisa (a fotografia de um dano, trocada depois de mandada à
--    gestão); e, com o ficheiro em falta, qualquer conta que guarda na organização punha lá o seu, que quem lê a
--    mensagem recebia como anexo do autor. Agora a base guarda no anexo o id do ficheiro (objeto), e lê-se o ficheiro
--    com esse id e mais nenhum: um trocado ou posto depois não se lê, e o anexo diz que já não está disponível.
-- 2. A leitura confere ficheiro a ficheiro, pela chave da mensagem (privado.ve_o_anexo): a mensagem é a da pasta do
--    ficheiro (<organização>/<mensagem>/), e lista esse caminho com esse id. A primeira parte calculava, em cada
--    pedido ao contentor, os caminhos de todas as mensagens que se lêem, a percorrer a tabela inteira; e confiava no
--    caminho guardado, que podia ser de outra pasta.
-- 3. A procura do ficheiro, ao enviar, usa o índice do armazenamento (que está em collate "C").
-- 4. Quem guarda um anexo fica dono dele: a regra de guardar confere o owner_id, que o armazenamento preenche com a
--    conta da sessão. Sem isso, o owner_id só era de confiança porque o esquema storage não está na API.
-- 5. Não se envia uma página web nem uma imagem SVG (text/html, application/xhtml+xml, image/svg+xml, text/xml,
--    application/xml, pelo tipo com que o ficheiro se guardou): abertas pela ligação assinada, correm no domínio do
--    Supabase, e serviam para uma página falsa de entrar.
--
-- As funções privado.anexos_que_vejo (da primeira parte) e privado.mensagens_que_vejo (da fase 4) deixam de servir a
-- regra, e o authenticated deixa de as poder chamar; não se apagam, como as outras.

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
  vistos text[] := '{}';
  conferidos jsonb := '[]'::jsonb;
begin
  if anexos is null or jsonb_typeof(anexos) = 'null' then
    return conferidos;
  end if;
  if jsonb_typeof(anexos) <> 'array' then
    raise exception 'Os anexos desta mensagem não se lêem.' using errcode = 'P0001';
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
      select o.id, o.metadata ->> 'mimetype' into objeto, tipo_do_ficheiro
      from storage.objects o
      where o.bucket_id = 'anexos' and o.name = caminho collate "C" and o.owner_id = eu
        and o.archived_at is null and not coalesce(o.is_delete_marker, false)
      limit 1;
    end if;
    if objeto is null then
      raise exception 'Este anexo não pertence a esta mensagem.' using errcode = 'P0001';
    end if;
    if lower(btrim(split_part(coalesce(tipo_do_ficheiro, ''), ';', 1)))
      in ('text/html', 'application/xhtml+xml', 'image/svg+xml', 'text/xml', 'application/xml') then
      raise exception 'As páginas web e as imagens SVG não se enviam nas mensagens.' using errcode = 'P0001';
    end if;
    vistos := vistos || caminho;
    conferidos := conferidos || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
      'tipo', anexo ->> 'tipo',
      'nome', nome,
      'caminho', caminho,
      'objeto', objeto::text,
      'segundos', case when jsonb_typeof(anexo -> 'segundos') = 'number' and (anexo ->> 'segundos')::numeric >= 0
        then anexo -> 'segundos' end,
      'bytes', case when jsonb_typeof(anexo -> 'bytes') = 'number' and (anexo ->> 'bytes')::numeric >= 0
        then anexo -> 'bytes' end
    )));
  end loop;
  return conferidos;
end;
$$;

-- Se quem pede lê o ficheiro de anexos com este nome e este id: a mensagem da pasta dele, que se lê (a regra das
-- mensagens decide, porque a função é de segurança invoker), lista o caminho com o id.
create function privado.ve_o_anexo(nome text, objeto uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.mensagens m
    where m.id = split_part(nome, '/', 2)
      and m.organizacao_id = split_part(nome, '/', 1)
      and m.anexos @> jsonb_build_array(jsonb_build_object('caminho', nome, 'objeto', objeto::text))
  );
$$;
revoke all on function privado.ve_o_anexo(text, uuid) from public, anon;
grant execute on function privado.ve_o_anexo(text, uuid) to authenticated;

alter policy "Quem lê a mensagem lê os anexos" on storage.objects
  using (bucket_id = 'anexos' and (
    owner_id = (select auth.uid())::text
    or privado.ve_o_anexo(name, id)));

alter policy "Quem mora na casa guarda anexos" on storage.objects
  with check (bucket_id = 'anexos' and owner_id = (select auth.uid())::text and (
    (storage.foldername(name))[1] in (select privado.organizacoes_onde_moro())
    or (storage.foldername(name))[1] in (select privado.minhas_organizacoes()) or (select privado.e_superadmin())));

revoke execute on function privado.anexos_que_vejo() from authenticated;
revoke execute on function privado.mensagens_que_vejo() from public, anon, authenticated;
