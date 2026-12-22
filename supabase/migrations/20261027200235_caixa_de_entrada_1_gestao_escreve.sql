-- A caixa de entrada da gestão, parte 1: a gestão escreve (caderno `docs/cadernos/2026-10-15-caixa-de-entrada.md`,
-- aprovado a 27 de outubro de 2026; anexo técnico A e B).
--
-- A gestão responde aos residentes por uma função própria, e a do residente (`privado.enviar_mensagem`) continua a
-- recusar `'gestao'`: nenhum residente passa a poder falar como a gestão, e o "Ver a app como" da demonstração continua
-- a escrever pela função de sempre, em nome de um residente.
--
-- - À parte, a gestão escreve a qualquer titular de um contrato numa unidade da casa, em qualquer data: em vigor, por
--   começar, acabado ou revogado. É a regra que a base já aplica ao residente que escreve à gestão, vista ao contrário,
--   e é o que deixa responder a quem saiu sobre a caução.
-- - No grupo de uma casa arrendada inteira, que é a conversa dos titulares com a gestão, só quando alguém lá mora hoje:
--   sem isso a mensagem não chegava a ninguém. No grupo de uma casa por quartos não escreve: é de quem lá mora.
-- - Só os membros da organização da casa (gestor ou proprietário) escrevem em nome dela. O super admin não, numa
--   organização de que não é membro: lê o que lê hoje, mas não responde aos residentes de um cliente com a voz da gestora
--   dele (pergunta 7).
-- - Cada mensagem guarda a voz com que se escreveu (`voz_da_gestao`): o "quem fala pela gestão" desse momento, com as
--   palavras de `quemFalaPelaGestao` (o contacto, senão o nome comercial, senão "A gestão"). Mudar o contacto deixa de
--   mudar quem respondeu antes (pergunta 3). As mensagens sem voz, as da demonstração, lêem a de hoje, como antes.
-- - Os anexos conferem-se como os do residente (`privado.anexos_conferidos`), e quem gravou fica na mesma tabela da
--   autoria (`privado.autoria_das_mensagens`), fora da API.
--
-- A coluna lê-se pelo `SELECT` que o `authenticated` já tem da tabela inteira, sem `grant` próprio.

alter table public.mensagens add column voz_da_gestao text
  constraint mensagens_voz_so_da_gestao check (
    voz_da_gestao is null or (autor_id = 'gestao' and char_length(voz_da_gestao) between 1 and 120)
  );

create function privado.enviar_mensagem_da_gestao(mensagem jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  pessoa text := nullif(mensagem ->> 'para', '');
  id_da_mensagem text := mensagem ->> 'id';
  texto text := nullif(btrim(coalesce(mensagem ->> 'texto', '')), '');
  anexos jsonb := mensagem -> 'anexos';
  casa public.casas;
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  voz text;
begin
  select c.* into casa from public.casas c where c.id = mensagem ->> 'casa_id';
  if not found then
    raise exception 'Esta casa já não existe.' using errcode = 'P0001';
  end if;
  -- Sem o atalho do super admin: só quem é membro da organização da casa.
  if casa.organizacao_id not in (select privado.minhas_organizacoes()) then
    raise exception 'Só a gestão desta organização escreve em nome dela.' using errcode = 'P0001';
  end if;
  if pessoa is null then
    if casa.regime <> 'inteira' then
      raise exception 'Numa casa por quartos, a gestão escreve à parte a cada residente: o grupo é de quem lá mora.'
        using errcode = 'P0001';
    end if;
    if not exists (
      select 1 from public.contratos k
      join public.unidades u on u.id = k.unidade_id and u.organizacao_id = k.organizacao_id
      where u.casa_id = casa.id and k.inicio <= hoje and coalesce(k.termina_em, k.fim) >= hoje
    ) then
      raise exception 'Ninguém mora nesta casa hoje. Escreva à parte a quem lá morou.' using errcode = 'P0001';
    end if;
  elsif pessoa = 'gestao' or not exists (
    select 1 from public.contrato_titulares t
    join public.contratos k on k.id = t.contrato_id
    join public.unidades u on u.id = k.unidade_id and u.organizacao_id = k.organizacao_id
    where t.inquilino_id = pessoa and u.casa_id = casa.id
  ) then
    raise exception 'Esta pessoa não tem contrato nesta casa.' using errcode = 'P0001';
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
  -- A chave do gatilho anexos_fechados_depois_do_envio, como na função do residente.
  perform pg_advisory_xact_lock(hashtextextended('anexos:' || id_da_mensagem, 0));
  anexos := privado.anexos_conferidos(anexos, casa.organizacao_id, id_da_mensagem);
  select coalesce(nullif(btrim(g.contacto), ''), nullif(btrim(g.marca), '')) into voz
  from public.entidades_gestoras g where g.organizacao_id = casa.organizacao_id;
  insert into public.mensagens (id, organizacao_id, casa_id, autor_id, para, texto, anexos, voz_da_gestao)
  values (id_da_mensagem, casa.organizacao_id, casa.id, 'gestao', pessoa, texto, anexos, left(coalesce(voz, 'A gestão'), 120));
  insert into privado.autoria_das_mensagens (mensagem_id, escrita_por) values (id_da_mensagem, (select auth.uid()));
end;
$$;
revoke all on function privado.enviar_mensagem_da_gestao(jsonb) from public, anon;
grant execute on function privado.enviar_mensagem_da_gestao(jsonb) to authenticated;

create function public.enviar_mensagem_da_gestao(mensagem jsonb)
returns void
language sql
set search_path = ''
as $$ select privado.enviar_mensagem_da_gestao(mensagem); $$;
revoke all on function public.enviar_mensagem_da_gestao(jsonb) from public, anon;
grant execute on function public.enviar_mensagem_da_gestao(jsonb) to authenticated;
