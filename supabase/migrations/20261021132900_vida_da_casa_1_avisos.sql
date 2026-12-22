-- A vida da casa pela gestão, primeira parte (21 de outubro de 2026): os avisos (caderno
-- docs/cadernos/2026-10-21-a-vida-da-casa.md, decisões 2 a 9).
--
-- 1. Escreve-se por funções, e não directamente na tabela: privado.gravar_aviso (criar e mudar) e privado.apagar_aviso.
--    Conferem que quem escreve é da gestão da organização da casa (ou o super admin), o id da app (av- e dez
--    símbolos), o título (1 a 200 caracteres), o texto (até 4 000) e o "mostrar até", e escrevem o que é da base: o
--    dia da publicação (hoje, na hora de Lisboa), quem assina (quem fala pela gestão, das Definições), o "mudado a" e
--    quem escreveu. O authenticated perde o INSERT, o UPDATE e o DELETE da tabela, e o TRUNCATE, o TRIGGER e o
--    REFERENCES do anon e do authenticated.
-- 2. O "mostrar até" (ate): opcional; passado esse dia, o aviso sai do Início dos residentes. Não acaba antes do dia em
--    que se publicou.
-- 3. O "mudado a" (mudado_em): quando o título ou o texto mudam depois de publicado; os residentes vêem-no.
-- 4. Quem escreveu e quem mudou guardam-se em privado.autoria_dos_avisos, que a API não alcança.
-- 5. Apagar marca o aviso (apagado_em), e não o tira da base: os residentes deixam de o ler, e a gestão deixa de o ver
--    na app. Assim nada se perde por engano, e uma migração não apaga linhas.
-- 6. Quem saiu lê só o do seu tempo (decisão 4): um residente lê os avisos publicados até ao fim efectivo de um
--    contrato seu na casa e em vigor durante ele (sem "mostrar até", ou com ele depois do início), de um contrato que
--    chegou a começar. Até aqui lia todos os da casa de qualquer contrato, também os de depois de sair.

alter table public.avisos add column ate date;
alter table public.avisos add column mudado_em timestamptz;
alter table public.avisos add column apagado_em timestamptz;
alter table public.avisos add constraint avisos_ate_depois_da_data check (ate is null or ate >= data);

create table privado.autoria_dos_avisos (
  aviso_id text primary key references public.avisos (id) on delete cascade,
  criado_por uuid references auth.users (id) on delete set null,
  criado_em timestamptz not null default now(),
  mudado_por uuid references auth.users (id) on delete set null,
  apagado_por uuid references auth.users (id) on delete set null
);
alter table privado.autoria_dos_avisos enable row level security;
revoke all on table privado.autoria_dos_avisos from public, anon, authenticated;

revoke insert, update, delete, truncate, trigger, references on public.avisos from anon, authenticated;

create function privado.gravar_aviso(aviso jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  eu uuid := (select auth.uid());
  id_do_aviso text := aviso ->> 'id';
  casa public.casas;
  titulo_escrito text := btrim(coalesce(aviso ->> 'titulo', ''));
  texto_escrito text := btrim(coalesce(aviso ->> 'texto', ''));
  ate_escrito date;
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  existente public.avisos;
  voz text;
begin
  if eu is null then
    raise exception 'Entre na sua conta para escrever um aviso.' using errcode = 'P0001';
  end if;
  select c.* into casa from public.casas c where c.id = aviso ->> 'casa_id';
  if not found then
    raise exception 'Esta casa já não existe.' using errcode = 'P0001';
  end if;
  if not (casa.organizacao_id in (select privado.minhas_organizacoes()) or privado.e_superadmin()) then
    raise exception 'Só a gestão da casa escreve avisos.' using errcode = 'P0001';
  end if;
  if coalesce(id_do_aviso, '') !~ '^av-[a-z0-9]{10}$' then
    raise exception 'O aviso não traz um identificador da app.' using errcode = 'P0001';
  end if;
  if titulo_escrito = '' then
    raise exception 'O aviso precisa de um título.' using errcode = 'P0001';
  end if;
  if char_length(titulo_escrito) > 200 then
    raise exception 'O título passa dos 200 caracteres.' using errcode = 'P0001';
  end if;
  if char_length(texto_escrito) > 4000 then
    raise exception 'O texto passa dos 4 000 caracteres.' using errcode = 'P0001';
  end if;
  if nullif(aviso ->> 'ate', '') is not null then
    if aviso ->> 'ate' !~ '^\d{4}-\d{2}-\d{2}$' then
      raise exception 'O dia até quando se mostra não se lê.' using errcode = 'P0001';
    end if;
    begin
      ate_escrito := (aviso ->> 'ate')::date;
    exception when others then
      raise exception 'O dia até quando se mostra não se lê.' using errcode = 'P0001';
    end;
  end if;

  select a.* into existente from public.avisos a where a.id = id_do_aviso;
  if found then
    if existente.casa_id <> casa.id or existente.apagado_em is not null then
      raise exception 'Este aviso já não está nesta casa.' using errcode = 'P0001';
    end if;
    if ate_escrito is not null and ate_escrito < existente.data then
      raise exception 'O aviso não pode sair do Início antes do dia em que se publicou (%).', privado.dia(existente.data)
        using errcode = 'P0001';
    end if;
    update public.avisos a
    set titulo = titulo_escrito,
        texto = texto_escrito,
        ate = ate_escrito,
        mudado_em = case when titulo_escrito is distinct from existente.titulo or texto_escrito is distinct from existente.texto
          then now() else existente.mudado_em end
    where a.id = id_do_aviso;
    if titulo_escrito is distinct from existente.titulo or texto_escrito is distinct from existente.texto then
      update privado.autoria_dos_avisos set mudado_por = eu where aviso_id = id_do_aviso;
    end if;
  else
    if ate_escrito is not null and ate_escrito < hoje then
      raise exception 'O aviso não pode sair do Início antes de hoje.' using errcode = 'P0001';
    end if;
    select coalesce(nullif(btrim(g.contacto), ''), nullif(btrim(g.marca), '')) into voz
    from public.entidades_gestoras g where g.organizacao_id = casa.organizacao_id;
    insert into public.avisos (id, organizacao_id, casa_id, titulo, texto, data, autor, ate)
    values (id_do_aviso, casa.organizacao_id, casa.id, titulo_escrito, texto_escrito, hoje, coalesce(voz, 'A gestão'),
      ate_escrito);
    insert into privado.autoria_dos_avisos (aviso_id, criado_por) values (id_do_aviso, eu);
  end if;
end;
$$;
revoke all on function privado.gravar_aviso(jsonb) from public, anon;
grant execute on function privado.gravar_aviso(jsonb) to authenticated;

create function public.gravar_aviso(aviso jsonb)
returns void
language sql
set search_path = ''
as $$ select privado.gravar_aviso(aviso); $$;
revoke all on function public.gravar_aviso(jsonb) from public, anon;
grant execute on function public.gravar_aviso(jsonb) to authenticated;

create function privado.apagar_aviso(qual text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  eu uuid := (select auth.uid());
  existente public.avisos;
begin
  select a.* into existente from public.avisos a where a.id = qual;
  if not found or existente.apagado_em is not null
    or not (existente.organizacao_id in (select privado.minhas_organizacoes()) or privado.e_superadmin()) then
    raise exception 'Este aviso já não existe.' using errcode = 'P0001';
  end if;
  update public.avisos a set apagado_em = now() where a.id = qual;
  update privado.autoria_dos_avisos set apagado_por = eu where aviso_id = qual;
end;
$$;
revoke all on function privado.apagar_aviso(text) from public, anon;
grant execute on function privado.apagar_aviso(text) to authenticated;

create function public.apagar_aviso(qual text)
returns void
language sql
set search_path = ''
as $$ select privado.apagar_aviso(qual); $$;
revoke all on function public.apagar_aviso(text) from public, anon;
grant execute on function public.apagar_aviso(text) to authenticated;

-- Os residentes: só os avisos do seu tempo, e nunca um apagado.
alter policy "A gestão e a casa leem avisos" on public.avisos
  using (
    (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()))
    or (apagado_em is null and exists (
      select 1
      from public.contratos k
      join public.unidades u on u.id = k.unidade_id and u.organizacao_id = k.organizacao_id
      where k.id in (select privado.contratos_que_tenho())
        and u.casa_id = avisos.casa_id
        and coalesce(k.termina_em, k.fim) >= k.inicio
        and avisos.data <= coalesce(k.termina_em, k.fim)
        and coalesce(avisos.ate, 'infinity'::date) >= k.inicio)));
