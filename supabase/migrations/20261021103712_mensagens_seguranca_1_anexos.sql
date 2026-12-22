-- A segurança das mensagens, primeira parte (21 de outubro de 2026): os anexos e o limite do texto, que o caderno
-- da caixa de entrada (docs/cadernos/2026-10-15-caixa-de-entrada.md, decisão 9 e anexo técnico D) encontrou e que
-- não esperam pela caixa.
--
-- 1. A enviar_mensagem gravava os anexos tal como vinham. Um anexo com um endereço de fora ia parar ao <img src> do
--    balão de quem lia: um pixel de seguimento, que dizia a hora e o IP de quem abriu a conversa. Agora cada anexo
--    tem um dos quatro tipos, um nome e um caminho na pasta desta mensagem (<organização da casa>/<mensagem>/), e o
--    caminho é de um ficheiro do contentor anexos guardado por quem envia. Um endereço recusa-se. A base guarda só o
--    tipo, o nome, o caminho, os segundos e os bytes, e mais nada do que veio.
-- 2. O limite dos 4 000 caracteres era só a restrição da tabela, e a recusa chegava como "O servidor não guardou a
--    mudança. Tente outra vez daqui a pouco.", que manda repetir uma coisa que nunca passa. Agora diz-se.
-- 3. O id da mensagem é o da app (m- e dez símbolos), porque é ele que dá o nome à pasta dos anexos.
-- 4. A regra de ler os anexos deixava quem lê a mensagem X ler qualquer ficheiro da pasta <organização>/X/, e a de
--    guardar só confere a organização: um residente podia pôr um ficheiro na pasta da mensagem de outra pessoa, e
--    quem lê essa mensagem descarregava-o pela API. Agora lê-se um ficheiro que está nos anexos de uma mensagem que
--    se lê, ou que se guardou.
--
-- Os anexos do exemplo da demonstração são ficheiros da app, com um endereço relativo, e entram pelo SQL da
-- demonstração, sem passar pela função. A mensagem que a gestão escreve como um residente, na demonstração, passa:
-- o ficheiro é da sessão, que é a da gestão.

create function privado.anexos_conferidos(anexos jsonb, organizacao text, mensagem text)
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
    if eu is null or caminho is null
      or char_length(caminho) <= char_length(pasta)
      or left(caminho, char_length(pasta)) <> pasta
      or strpos(substr(caminho, char_length(pasta) + 1), '/') > 0
      or caminho = any(vistos)
      or not exists (
        select 1 from storage.objects o
        where o.bucket_id = 'anexos' and o.name = caminho and o.owner_id = eu
      ) then
      raise exception 'Este anexo não pertence a esta mensagem.' using errcode = 'P0001';
    end if;
    vistos := vistos || caminho;
    conferidos := conferidos || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
      'tipo', anexo ->> 'tipo',
      'nome', nome,
      'caminho', caminho,
      'segundos', case when jsonb_typeof(anexo -> 'segundos') = 'number' and (anexo ->> 'segundos')::numeric >= 0
        then anexo -> 'segundos' end,
      'bytes', case when jsonb_typeof(anexo -> 'bytes') = 'number' and (anexo ->> 'bytes')::numeric >= 0
        then anexo -> 'bytes' end
    )));
  end loop;
  return conferidos;
end;
$$;
revoke all on function privado.anexos_conferidos(jsonb, text, text) from public, anon, authenticated;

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
end;
$$;

-- Os caminhos dos anexos das mensagens que quem pede lê: de segurança invoker, para a regra das mensagens decidir.
create function privado.anexos_que_vejo()
returns setof text
language sql
stable
set search_path = ''
as $$
  select a ->> 'caminho'
  from public.mensagens m, jsonb_array_elements(m.anexos) a
  where jsonb_typeof(a -> 'caminho') = 'string';
$$;
revoke all on function privado.anexos_que_vejo() from public, anon;
grant execute on function privado.anexos_que_vejo() to authenticated;

alter policy "Quem lê a mensagem lê os anexos" on storage.objects
  using (bucket_id = 'anexos' and (
    name in (select privado.anexos_que_vejo())
    or owner_id = (select auth.uid())::text));
