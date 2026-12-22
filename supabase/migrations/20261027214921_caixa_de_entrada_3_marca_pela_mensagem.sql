-- A caixa de entrada da gestão, parte 3: a marca cobre a mensagem que a gestão leu (revisão de 27 de outubro de 2026).
--
-- "Não precisa de resposta" marcava a última mensagem do residente que a base encontrasse no momento. Uma mensagem que
-- chegasse entre a ficha se abrir e o clique ficava coberta sem a gestão a ter lido, e a conversa saía da espera com
-- uma pergunta por responder. Agora a app diz que mensagem viu (`ate`), e a base recusa quando já há outra do residente
-- depois dela: a ficha mostra-a, e a gestão decide outra vez.
--
-- A versão de dois argumentos fica sem `execute` para quem usa a app: um separador aberto com a app de antes recebe a
-- recusa da base em vez de marcar às cegas. Não se apaga pelo conector, que pede confirmação a qualquer instrução que
-- apague; sai numa migração do editor, quando o Bruno quiser.

create function privado.dar_conversa_por_tratada(casa text, inquilino text, ate text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a_casa public.casas := privado.casa_da_conversa(casa, inquilino);
  pessoa text := nullif(inquilino, '');
  a_mensagem public.mensagens;
  marca public.conversas_tratadas;
begin
  perform pg_advisory_xact_lock(hashtextextended('conversa:' || a_casa.id || '/' || coalesce(pessoa, ''), 0));
  -- A mensagem que a app viu tem de ser do residente e desta conversa.
  select m.* into a_mensagem from public.mensagens m
  where m.id = ate and m.casa_id = a_casa.id and m.autor_id <> 'gestao'
    and (case when pessoa is null then m.para is null else m.autor_id = pessoa and m.para = 'gestao' end);
  if not found then
    raise exception 'Esta conversa não tem mensagens por responder.' using errcode = 'P0001';
  end if;
  -- E a última dele: uma mais nova, que a ficha ainda não mostrava, pede outra leitura.
  if exists (
    select 1 from public.mensagens m
    where m.casa_id = a_casa.id and m.autor_id <> 'gestao' and m.id <> a_mensagem.id
      and (case when pessoa is null then m.para is null else m.autor_id = pessoa and m.para = 'gestao' end)
      and m.enviada > a_mensagem.enviada
  ) then
    raise exception 'Chegou uma mensagem nova nesta conversa. Leia-a antes de a dar por tratada.' using errcode = 'P0001';
  end if;
  select t.* into marca from public.conversas_tratadas t
  where t.casa_id = a_casa.id and t.inquilino_id is not distinct from pessoa and t.desfeita_em is null;
  if found then
    -- Marcar outra vez a mesma não muda nada, e não é erro: outro separador pode ter chegado primeiro.
    if marca.ate_mensagem = a_mensagem.id then
      return;
    end if;
    update public.conversas_tratadas t set desfeita_em = now(), desfeita_por = (select auth.uid()) where t.id = marca.id;
  end if;
  insert into public.conversas_tratadas (organizacao_id, casa_id, inquilino_id, ate_mensagem)
  values (a_casa.organizacao_id, a_casa.id, pessoa, a_mensagem.id);
end;
$$;
revoke all on function privado.dar_conversa_por_tratada(text, text, text) from public, anon;
grant execute on function privado.dar_conversa_por_tratada(text, text, text) to authenticated;

create function public.dar_conversa_por_tratada(casa text, inquilino text, ate text)
returns void
language sql
set search_path = ''
as $$ select privado.dar_conversa_por_tratada(casa, inquilino, ate); $$;
revoke all on function public.dar_conversa_por_tratada(text, text, text) from public, anon;
grant execute on function public.dar_conversa_por_tratada(text, text, text) to authenticated;

revoke execute on function public.dar_conversa_por_tratada(text, text) from authenticated;
revoke execute on function privado.dar_conversa_por_tratada(text, text) from authenticated;
