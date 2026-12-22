-- A vida da casa pela gestão: os avisos depois da verificação (21 de outubro de 2026). O que a verificação das
-- correcções de vida_da_casa_2_avisos_revisao confirmou:
--
-- 1. Quem saiu não lê nenhuma mudança feita depois de sair, também a do "mostrar até": um aviso caducado antes de a
--    pessoa entrar, a que a gestão tire depois a data, voltava a aparecer-lhe. A base passa a guardar quando o aviso
--    mudou por último, fosse o que fosse (alterado_em); a regra de leitura olha a essa data, e o mudado_em fica só
--    para o "Mudado a" que os residentes vêem (o título ou o texto). Os que já existiam ficam com ela vazia.
-- 2. Duas gravações do mesmo aviso ao mesmo tempo fazem fila: a segunda espera pela primeira e lê o que ela deixou
--    (um bloqueio por id, e a linha trancada). Assim o "antes" não deixa passar uma mudança perdida, e um "Publicar"
--    repetido enquanto o primeiro corre não acaba num erro de chave repetida.
-- 3. A folha de um aviso novo manda "antes" nulo, que diz "não existia": se o aviso já existe com outra coisa (a
--    resposta do primeiro "Publicar" perdeu-se, e escreveu-se outra vez antes de carregar), a base recusa em vez de
--    o mudar sem conferir.

alter table public.avisos add column alterado_em timestamptz;

create or replace function privado.gravar_aviso(aviso jsonb)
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
  antes jsonb := aviso -> 'antes';
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  existente public.avisos;
  voz text;
  mudou_o_que_se_le boolean;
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

  -- Uma gravação de cada vez por aviso: a segunda lê o que a primeira deixou.
  perform pg_advisory_xact_lock(hashtextextended('avisos:' || coalesce(id_do_aviso, ''), 0));
  select a.* into existente from public.avisos a where a.id = id_do_aviso for update;
  if found then
    if existente.casa_id <> casa.id or existente.apagado_em is not null then
      raise exception 'Este aviso já não está nesta casa.' using errcode = 'P0001';
    end if;
    -- O que já lá está: nada a mudar.
    if titulo_escrito = existente.titulo and texto_escrito = existente.texto
      and ate_escrito is not distinct from existente.ate then
      return;
    end if;
    -- A folha de um aviso novo diz que ele não existia.
    if aviso ? 'antes' and jsonb_typeof(antes) = 'null' then
      raise exception 'Este aviso já foi publicado. Feche a folha e abra-o na lista para o mudar.' using errcode = 'P0001';
    end if;
    if jsonb_typeof(antes) = 'object' and (
      (antes ->> 'titulo') is distinct from existente.titulo
      or coalesce(antes ->> 'texto', '') is distinct from existente.texto
      or nullif(antes ->> 'ate', '') is distinct from existente.ate::text) then
      raise exception 'Este aviso mudou entretanto noutro sítio. Feche a folha e abra-o outra vez para ver como está.'
        using errcode = 'P0001';
    end if;
    if ate_escrito is not null and ate_escrito < existente.data then
      raise exception 'O aviso não pode sair do Início antes do dia em que se publicou (%).', privado.dia(existente.data)
        using errcode = 'P0001';
    end if;
    mudou_o_que_se_le := titulo_escrito is distinct from existente.titulo
      or texto_escrito is distinct from existente.texto;
    update public.avisos a
    set titulo = titulo_escrito,
        texto = texto_escrito,
        ate = ate_escrito,
        mudado_em = case when mudou_o_que_se_le then now() else existente.mudado_em end,
        alterado_em = now()
    where a.id = id_do_aviso;
    insert into privado.autoria_dos_avisos (aviso_id, mudado_por) values (id_do_aviso, eu)
    on conflict (aviso_id) do update set mudado_por = excluded.mudado_por;
  else
    if coalesce(id_do_aviso, '') !~ '^av-[a-z0-9]{10}$' then
      raise exception 'O aviso não traz um identificador da app.' using errcode = 'P0001';
    end if;
    if ate_escrito is not null and ate_escrito < hoje then
      raise exception 'O aviso não pode sair do Início antes de hoje.' using errcode = 'P0001';
    end if;
    select coalesce(nullif(btrim(g.contacto), ''), nullif(btrim(g.marca), '')) into voz
    from public.entidades_gestoras g where g.organizacao_id = casa.organizacao_id;
    insert into public.avisos (id, organizacao_id, casa_id, titulo, texto, data, autor, ate, publicado_em)
    values (id_do_aviso, casa.organizacao_id, casa.id, titulo_escrito, texto_escrito, hoje, coalesce(voz, 'A gestão'),
      ate_escrito, now());
    insert into privado.autoria_dos_avisos (aviso_id, criado_por) values (id_do_aviso, eu);
  end if;
end;
$$;

create or replace function privado.apagar_aviso(qual text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  eu uuid := (select auth.uid());
  existente public.avisos;
begin
  perform pg_advisory_xact_lock(hashtextextended('avisos:' || coalesce(qual, ''), 0));
  select a.* into existente from public.avisos a where a.id = qual for update;
  if not found or existente.apagado_em is not null
    or not (existente.organizacao_id in (select privado.minhas_organizacoes()) or privado.e_superadmin()) then
    raise exception 'Este aviso já não existe.' using errcode = 'P0001';
  end if;
  update public.avisos a set apagado_em = now() where a.id = qual;
  insert into privado.autoria_dos_avisos (aviso_id, apagado_por) values (qual, eu)
  on conflict (aviso_id) do update set apagado_por = excluded.apagado_por;
end;
$$;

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
        and coalesce(avisos.ate, 'infinity'::date) >= k.inicio
        and (avisos.alterado_em is null
          or (avisos.alterado_em at time zone 'Europe/Lisbon')::date <= coalesce(k.termina_em, k.fim)))));
