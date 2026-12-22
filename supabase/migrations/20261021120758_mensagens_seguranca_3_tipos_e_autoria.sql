-- A segurança das mensagens, terceira parte (21 de outubro de 2026): o que a verificação adversarial das duas
-- primeiras confirmou (três revisores, 21 achados confirmados em 27).
--
-- 1. Os tipos de ficheiro passam a ser uma lista do que se aceita, e não do que se recusa. A lista de recusas da
--    segunda parte deixava passar text/xsl, os +xml e grafias com espaços, que o browser abre como documento e onde
--    um elemento XHTML corre script no domínio do Supabase. Agora cada tipo de anexo tem os seus tipos de ficheiro
--    (imagens que não correm script, vídeos, áudios, e documentos do PDF, do Office, do LibreOffice, texto e zip),
--    o tipo do anexo tem de bater com o do ficheiro, um ficheiro sem tipo recusa-se, e o contentor anexos ganha a
--    mesma lista (o armazenamento recusa logo no carregamento). As mesmas listas vivem em src/lib/tiposDeFicheiro.ts.
-- 2. Os contentores contratos e ocorrencias aceitavam image/*, que inclui image/svg+xml. Um SVG guardado como contrato
--    importado ou como auto da vistoria abria-se num separador por um endereço blob:, que tem a origem da app, e o
--    script dele lia a sessão de quem o abrisse (o inquilino, outro membro, o super admin). Passam a uma lista
--    explícita de imagens que não correm script, e a app passa a abrir só PDF e essas imagens (o resto descarrega-se).
-- 3. O ficheiro de uma mensagem enviada não se troca. A segunda parte prendia a leitura ao id do ficheiro, mas uma
--    ligação assinada aponta para o caminho: quem a tinha recebido antes de o autor apagar o ficheiro e guardar outro
--    no mesmo caminho recebia o novo, até a ligação caducar. Agora não se guarda nada na pasta de uma mensagem que já
--    existe (privado.mensagem_existe), e a pasta tem de ser <organização>/<id da app>/: apagado, o caminho fica vago,
--    e a ligação antiga dá "não encontrado". O autor continua a poder apagar o seu anexo.
-- 4. No máximo 10 anexos por mensagem; os bytes guardados são os do armazenamento, e não os que a app diz; os
--    segundos vão até 24 horas.
-- 5. A regra de ler anexos filtra primeiro pela organização, e só depois pergunta por cada ficheiro: sem isso, uma
--    listagem do contentor corria privado.ve_o_anexo para os ficheiros de todas as organizações.
-- 6. O escrita_por sai da tabela mensagens para privado.autoria_das_mensagens, que a API não alcança. A terceira parte
--    que estava prevista tirava à coluna o SELECT por coluna, e partia os separadores abertos com a app de antes, que
--    pediam "*". A coluna fica, sempre vazia (uma restrição o garante), e apaga-se quando o Bruno quiser; e
--    privado.enviar_mensagem escreve quem gravou na tabela nova. Nenhuma mensagem tinha o escrita_por preenchido.
--    Saem também o SELECT do anon, que a regra das mensagens já não deixava ler, e o TRUNCATE, o TRIGGER e o REFERENCES
--    do anon e do authenticated.

-- As listas, numa função só, para a base e para a função dos anexos.
create function privado.tipos_de_ficheiro(tipo text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select case tipo
    when 'imagem' then array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif',
      'image/avif']
    when 'video' then array['video/mp4', 'video/webm', 'video/quicktime', 'video/3gpp']
    when 'audio' then array['audio/webm', 'audio/ogg', 'audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/wav',
      'audio/x-wav', 'audio/x-m4a']
    when 'documento' then array['application/pdf', 'text/plain', 'text/csv', 'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/vnd.oasis.opendocument.text', 'application/vnd.oasis.opendocument.spreadsheet',
      'application/vnd.oasis.opendocument.presentation', 'application/zip']
    else array[]::text[]
  end;
$$;
revoke all on function privado.tipos_de_ficheiro(text) from public, anon, authenticated;

update storage.buckets
set allowed_mime_types = privado.tipos_de_ficheiro('imagem') || privado.tipos_de_ficheiro('video')
  || privado.tipos_de_ficheiro('audio') || privado.tipos_de_ficheiro('documento')
where id = 'anexos';
update storage.buckets
set allowed_mime_types = array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
where id = 'contratos';
update storage.buckets
set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif',
  'image/avif']
where id = 'ocorrencias';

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
      raise exception 'O ficheiro % não se envia nas mensagens: mande-o numa imagem, num vídeo, num áudio, em PDF ou num documento do Office.',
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

-- Se já há uma mensagem com este id: a pasta dela não recebe mais ficheiros. De segurança definer, porque quem guarda
-- não lê, por regra, todas as mensagens.
create function privado.mensagem_existe(mensagem text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.mensagens m where m.id = mensagem);
$$;
revoke all on function privado.mensagem_existe(text) from public, anon;
grant execute on function privado.mensagem_existe(text) to authenticated;

alter policy "Quem mora na casa guarda anexos" on storage.objects
  with check (bucket_id = 'anexos' and owner_id = (select auth.uid())::text
    and array_length(storage.foldername(name), 1) = 2
    and (storage.foldername(name))[2] ~ '^m-[a-z0-9]{10}$'
    and not privado.mensagem_existe((storage.foldername(name))[2])
    and (
      (storage.foldername(name))[1] in (select privado.organizacoes_onde_moro())
      or (storage.foldername(name))[1] in (select privado.minhas_organizacoes())
      or (select privado.e_superadmin())));

alter function privado.ve_o_anexo(text, uuid) cost 1000;

alter policy "Quem lê a mensagem lê os anexos" on storage.objects
  using (bucket_id = 'anexos' and (
    owner_id = (select auth.uid())::text
    or (
      ((storage.foldername(name))[1] in (select privado.minhas_organizacoes())
        or (storage.foldername(name))[1] in (select privado.organizacoes_onde_moro())
        or (storage.foldername(name))[1] in (select privado.demonstracoes_que_vejo())
        or (select privado.e_superadmin()))
      and privado.ve_o_anexo(name, id))));

-- Quem gravou cada mensagem, fora da API.
create table privado.autoria_das_mensagens (
  mensagem_id text primary key references public.mensagens (id) on delete cascade,
  escrita_por uuid references auth.users (id) on delete set null,
  escrita_em timestamptz not null default now()
);
alter table privado.autoria_das_mensagens enable row level security;
revoke all on table privado.autoria_das_mensagens from public, anon, authenticated;

alter table public.mensagens alter column escrita_por drop default;
alter table public.mensagens add constraint mensagens_escrita_por_vazia check (escrita_por is null);
revoke select on public.mensagens from anon;
revoke truncate, trigger, references on public.mensagens from anon, authenticated;

create or replace function privado.enviar_mensagem(mensagem jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  quem text := mensagem ->> 'autor_id';
  destino text := nullif(mensagem ->> 'para', '');
  id_da_mensagem text := mensagem ->> 'id';
  texto text := nullif(btrim(coalesce(mensagem ->> 'texto', '')), '');
  anexos jsonb := mensagem -> 'anexos';
  casa public.casas;
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  mora_hoje boolean;
begin
  if quem is null or quem = 'gestao' or not privado.pode_agir_como(quem) then
    raise exception 'Só o próprio residente escreve em seu nome.' using errcode = 'P0001';
  end if;
  select c.* into casa from public.casas c where c.id = mensagem ->> 'casa_id';
  if not found then
    raise exception 'Esta casa já não existe.' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public.contrato_titulares t
    join public.contratos k on k.id = t.contrato_id
    join public.unidades u on u.id = k.unidade_id and u.organizacao_id = k.organizacao_id
    where t.inquilino_id = quem and u.casa_id = casa.id
  ) then
    raise exception 'Esta casa não é a de quem escreve.' using errcode = 'P0001';
  end if;
  select exists (
    select 1 from public.contrato_titulares t
    join public.contratos k on k.id = t.contrato_id
    join public.unidades u on u.id = k.unidade_id and u.organizacao_id = k.organizacao_id
    where t.inquilino_id = quem and u.casa_id = casa.id and k.inicio <= hoje and coalesce(k.termina_em, k.fim) >= hoje
  ) into mora_hoje;
  if destino is null and not mora_hoje then
    raise exception 'Só quem mora na casa escreve no grupo dela.' using errcode = 'P0001';
  end if;
  if destino is not null and destino <> 'gestao' then
    if not mora_hoje or not exists (
      select 1 from public.contrato_titulares t
      join public.contratos k on k.id = t.contrato_id
      join public.unidades u on u.id = k.unidade_id and u.organizacao_id = k.organizacao_id
      where t.inquilino_id = destino and u.casa_id = casa.id and k.inicio <= hoje
        and coalesce(k.termina_em, k.fim) >= hoje
    ) then
      raise exception 'Só se fala à parte com quem mora na casa hoje.' using errcode = 'P0001';
    end if;
  end if;
  if coalesce(id_da_mensagem, '') !~ '^m-[a-z0-9]{10}$' then
    raise exception 'A mensagem não traz um identificador da app.' using errcode = 'P0001';
  end if;
  if anexos is not null and jsonb_typeof(anexos) not in ('array', 'null') then
    raise exception 'Os anexos desta mensagem não se lêem.' using errcode = 'P0001';
  end if;
  if texto is null and coalesce(jsonb_array_length(case when jsonb_typeof(anexos) = 'array' then anexos end), 0) = 0 then
    raise exception 'A mensagem está vazia.' using errcode = 'P0001';
  end if;
  if char_length(texto) > 4000 then
    raise exception 'A mensagem passa dos 4 000 caracteres.' using errcode = 'P0001';
  end if;
  anexos := privado.anexos_conferidos(anexos, casa.organizacao_id, id_da_mensagem);
  insert into public.mensagens (id, organizacao_id, casa_id, autor_id, para, texto, anexos)
  values (id_da_mensagem, casa.organizacao_id, casa.id, quem, destino, texto, anexos);
  insert into privado.autoria_das_mensagens (mensagem_id, escrita_por) values (id_da_mensagem, (select auth.uid()));
end;
$$;
