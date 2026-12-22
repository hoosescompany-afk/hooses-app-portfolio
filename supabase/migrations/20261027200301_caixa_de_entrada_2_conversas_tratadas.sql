-- A caixa de entrada da gestão, parte 2: a marca "Não precisa de resposta" (caderno
-- `docs/cadernos/2026-10-15-caixa-de-entrada.md`, decisão 7 e anexo técnico C; pergunta 4).
--
-- "Por responder" conta-se a partir das mensagens, na app: a última mensagem da conversa é do residente. A marca é o
-- único facto que se guarda: a gestão diz que a última mensagem do residente não pede resposta (um "obrigado"), e a
-- conversa sai da espera. Uma mensagem nova do residente põe-na outra vez por responder, sem ninguém desmarcar nada,
-- porque a marca aponta para a mensagem que cobre (`ate_mensagem`) e deixa de ser a última. Pela mensagem, e não pelo
-- instante: a app lê as horas ao minuto, e duas mensagens no mesmo minuto não se distinguiam.
--
-- Uma conversa é uma casa e uma pessoa (`inquilino_id`), ou só a casa no grupo de uma casa arrendada inteira. Há no
-- máximo uma marca em vigor por conversa; desfazer marca (`desfeita_em`), e nada se apaga.
--
-- Sem chaves estrangeiras para a casa nem para a pessoa (posto em dia a 27 de outubro de 2026): uma casa apaga-se, e
-- "Desfazer importação" apaga as pessoas que só esse contrato trazia; com a chave, uma marca bloqueava as duas coisas.
-- Uma marca de uma casa ou de uma pessoa que já não existe não conta, porque só se lê junto de uma conversa.
--
-- Lê a gestão da organização e o super admin, como as mensagens com a gestão; os residentes não, nem sabem que existe.
-- Ninguém escreve pela API: só pelas duas funções, que conferem que quem chama é membro da organização da casa.

create table public.conversas_tratadas (
  id bigint generated always as identity primary key,
  organizacao_id text not null references public.organizacoes (id),
  casa_id text not null,
  inquilino_id text,
  ate_mensagem text not null,
  marcada_por uuid default auth.uid(),
  marcada_em timestamptz not null default now(),
  desfeita_em timestamptz,
  desfeita_por uuid
);
create index conversas_tratadas_organizacao on public.conversas_tratadas (organizacao_id);
create unique index conversas_tratadas_uma_por_conversa on public.conversas_tratadas (casa_id, coalesce(inquilino_id, ''))
  where desfeita_em is null;

alter table public.conversas_tratadas enable row level security;
revoke all on table public.conversas_tratadas from public, anon, authenticated;
-- Coluna a coluna, sem quem marcou nem quem desfez: que membro da gestão o fez não se mostra nesta obra.
grant select (id, organizacao_id, casa_id, inquilino_id, ate_mensagem, marcada_em, desfeita_em)
  on table public.conversas_tratadas to authenticated;
create policy "A gestão lê as conversas tratadas" on public.conversas_tratadas for select to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));
alter publication supabase_realtime add table public.conversas_tratadas;

-- A casa e a conversa, conferidas: a casa existe, quem chama é membro da organização dela, e uma conversa sem pessoa é o
-- grupo de uma casa arrendada inteira. Devolve a casa.
create function privado.casa_da_conversa(casa text, inquilino text)
returns public.casas
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  a_casa public.casas;
begin
  select c.* into a_casa from public.casas c where c.id = casa;
  if not found then
    raise exception 'Esta casa já não existe.' using errcode = 'P0001';
  end if;
  if a_casa.organizacao_id not in (select privado.minhas_organizacoes()) then
    raise exception 'Só a gestão desta organização trata as conversas dela.' using errcode = 'P0001';
  end if;
  if nullif(inquilino, '') is null and a_casa.regime <> 'inteira' then
    raise exception 'Numa casa por quartos, o grupo é de quem lá mora e não entra na caixa.' using errcode = 'P0001';
  end if;
  return a_casa;
end;
$$;
revoke all on function privado.casa_da_conversa(text, text) from public, anon, authenticated;

create function privado.dar_conversa_por_tratada(casa text, inquilino text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a_casa public.casas := privado.casa_da_conversa(casa, inquilino);
  pessoa text := nullif(inquilino, '');
  ultima text;
  marca public.conversas_tratadas;
begin
  perform pg_advisory_xact_lock(hashtextextended('conversa:' || a_casa.id || '/' || coalesce(pessoa, ''), 0));
  -- A última mensagem do residente nesta conversa, pela ordem em que a app as lê.
  select m.id into ultima from public.mensagens m
  where m.casa_id = a_casa.id and m.autor_id <> 'gestao'
    and (case when pessoa is null then m.para is null else m.autor_id = pessoa and m.para = 'gestao' end)
  order by m.enviada desc, m.id desc
  limit 1;
  if ultima is null then
    raise exception 'Esta conversa não tem mensagens por responder.' using errcode = 'P0001';
  end if;
  select t.* into marca from public.conversas_tratadas t
  where t.casa_id = a_casa.id and t.inquilino_id is not distinct from pessoa and t.desfeita_em is null;
  if found then
    -- Marcar outra vez a mesma não muda nada, e não é erro: outro separador pode ter chegado primeiro.
    if marca.ate_mensagem = ultima then
      return;
    end if;
    update public.conversas_tratadas t set desfeita_em = now(), desfeita_por = (select auth.uid()) where t.id = marca.id;
  end if;
  insert into public.conversas_tratadas (organizacao_id, casa_id, inquilino_id, ate_mensagem)
  values (a_casa.organizacao_id, a_casa.id, pessoa, ultima);
end;
$$;
revoke all on function privado.dar_conversa_por_tratada(text, text) from public, anon;
grant execute on function privado.dar_conversa_por_tratada(text, text) to authenticated;

create function privado.desfazer_conversa_tratada(casa text, inquilino text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a_casa public.casas := privado.casa_da_conversa(casa, inquilino);
  pessoa text := nullif(inquilino, '');
begin
  perform pg_advisory_xact_lock(hashtextextended('conversa:' || a_casa.id || '/' || coalesce(pessoa, ''), 0));
  -- Sem marca em vigor não há nada a desfazer, e também não é erro: outro separador pode tê-la desfeito.
  update public.conversas_tratadas t set desfeita_em = now(), desfeita_por = (select auth.uid())
  where t.casa_id = a_casa.id and t.inquilino_id is not distinct from pessoa and t.desfeita_em is null;
end;
$$;
revoke all on function privado.desfazer_conversa_tratada(text, text) from public, anon;
grant execute on function privado.desfazer_conversa_tratada(text, text) to authenticated;

create function public.dar_conversa_por_tratada(casa text, inquilino text)
returns void
language sql
set search_path = ''
as $$ select privado.dar_conversa_por_tratada(casa, inquilino); $$;
revoke all on function public.dar_conversa_por_tratada(text, text) from public, anon;
grant execute on function public.dar_conversa_por_tratada(text, text) to authenticated;

create function public.desfazer_conversa_tratada(casa text, inquilino text)
returns void
language sql
set search_path = ''
as $$ select privado.desfazer_conversa_tratada(casa, inquilino); $$;
revoke all on function public.desfazer_conversa_tratada(text, text) from public, anon;
grant execute on function public.desfazer_conversa_tratada(text, text) to authenticated;
