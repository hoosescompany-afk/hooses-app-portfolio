-- A vida da casa pela gestão: os avisos depois da revisão (21 de outubro de 2026). O que a revisão adversarial
-- confirmou na migração vida_da_casa_1_avisos:
--
-- 1. Um aviso que já existe muda-se seja qual for o id: o formato da app (av- e dez símbolos) confere-se só ao criar.
--    Os da demonstração ("a1", "a2", de antes desta obra) ficavam por mudar.
-- 2. Quem muda e quem apaga guarda-se sempre (insert ... on conflict), também num aviso sem linha de autoria, como
--    os da demonstração (que ficam com o criado_por vazio e o criado_em do dia em que alguém os mudou). Mudar só o
--    "mostrar até" também conta como mudar (mudado_por), embora não escreva o "mudado a" que os residentes vêem.
-- 3. Uma folha aberta sobre um aviso que mudou noutro sítio não o repõe: a app manda também o título, o texto e o
--    "mostrar até" como estavam ao abrir (antes), e a base recusa quando já não batem certo. Gravar outra vez o que
--    já lá está não muda nada e não é erro (uma resposta perdida na rede, e o "Publicar" carregado outra vez).
-- 4. A hora da publicação (publicado_em), para os avisos do mesmo dia ficarem do mais recente para trás. Os que já
--    existiam ficam com a hora desta migração, que só desempata avisos do mesmo dia.
-- 5. Quem saiu não lê o que mudou depois de sair: um aviso cujo título ou texto mudou depois do fim efectivo do
--    contrato deixa de se lhe mostrar. A regra fica: um residente lê os avisos publicados até ao fim efectivo de um
--    contrato seu na casa, em vigor durante ele e sem mudanças depois dele, de um contrato que não foi revogado
--    antes de começar (um por começar também conta).

alter table public.avisos add column publicado_em timestamptz not null default now();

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

  select a.* into existente from public.avisos a where a.id = id_do_aviso;
  if found then
    if existente.casa_id <> casa.id or existente.apagado_em is not null then
      raise exception 'Este aviso já não está nesta casa.' using errcode = 'P0001';
    end if;
    -- O que já lá está: nada a mudar.
    if titulo_escrito = existente.titulo and texto_escrito = existente.texto
      and ate_escrito is not distinct from existente.ate then
      return;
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
        mudado_em = case when mudou_o_que_se_le then now() else existente.mudado_em end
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
  select a.* into existente from public.avisos a where a.id = qual;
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
        and (avisos.mudado_em is null
          or (avisos.mudado_em at time zone 'Europe/Lisbon')::date <= coalesce(k.termina_em, k.fim)))));
