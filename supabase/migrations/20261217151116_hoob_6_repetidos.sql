-- Os contactos repetidos do Hoob (pedido do Bruno a 17 de Dezembro de 2026): a app avisa quando duas fichas têm o mesmo
-- telemóvel, e é o Bruno que diz se são a mesma pessoa. Juntar não apaga nada: a ficha que sai fica presa à que fica
-- (`junta_a`), com o email, o telemóvel, a ligação de saída e a autorização que eram dela. É por isso que o segundo email
-- se reconhece no formulário seguinte e que as ligações já enviadas continuam a funcionar.

alter table public.hoob_pessoas
  add column junta_a uuid references public.hoob_pessoas (id) on delete cascade,
  add column junta_em timestamptz,
  add constraint hoob_pessoas_junta_a_outra check (junta_a <> id and (junta_a is null) = (junta_em is null));
create index hoob_pessoas_junta_a on public.hoob_pessoas (junta_a) where junta_a is not null;

-- "São pessoas diferentes": o par não volta a aparecer.
create table public.hoob_pares_diferentes (
  uma uuid not null references public.hoob_pessoas (id) on delete cascade,
  outra uuid not null references public.hoob_pessoas (id) on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (uma, outra),
  check (uma < outra)
);
create index hoob_pares_diferentes_outra on public.hoob_pares_diferentes (outra);
alter table public.hoob_pares_diferentes enable row level security;
revoke all on public.hoob_pares_diferentes from anon, authenticated;
grant select, insert on public.hoob_pares_diferentes to authenticated;
create policy "Só a administração da Hooses" on public.hoob_pares_diferentes for all to authenticated
  using ((select privado.e_superadmin())) with check ((select privado.e_superadmin()));

-- Uma ficha junta não tem prazo seu: sai quando sair a ficha a que está presa.
create or replace function privado.hoob_arrumar() returns trigger language plpgsql security definer set search_path to '' as $$
begin
  new.nome := btrim(regexp_replace(new.nome, '\s+', ' ', 'g'));
  new.email := nullif(lower(btrim(coalesce(new.email, ''))), '');
  new.telefone := nullif(btrim(coalesce(new.telefone, '')), '');
  new.telefone_canonico := privado.telemovel_canonico(new.telefone);
  if tg_op = 'UPDATE' then
    new.criado_em := old.criado_em;
    new.token_de_saida := old.token_de_saida;
  end if;
  new.conservar_ate := case
    when new.junta_a is not null then null
    when exists (select 1 from public.hoob_interesses i where i.pessoa_id = new.id and i.estado = 'cliente') then null
    when new.avisos_em is not null
      or exists (select 1 from public.hoob_interesses i where i.pessoa_id = new.id and i.origem = 'calculadora')
      then (new.ultimo_contacto_em + interval '24 months')::date
    else (new.ultimo_contacto_em + interval '90 days')::date end;
  return new;
end $$;

-- Um interesse só muda de pessoa quando a ficha dele se juntou à nova. E o estado que vem da outra ficha traz a data dele.
create or replace function privado.hoob_arrumar_interesse() returns trigger language plpgsql security definer set search_path to '' as $$
begin
  if new.estado is distinct from old.estado and new.estado_em is not distinct from old.estado_em then new.estado_em := now(); end if;
  new.criado_em := least(old.criado_em, new.criado_em);
  if new.pessoa_id <> old.pessoa_id
    and not exists (select 1 from public.hoob_pessoas p where p.id = old.pessoa_id and p.junta_a = new.pessoa_id) then
    new.pessoa_id := old.pessoa_id;
  end if;
  return new;
end $$;

-- Só uma mudança feita agora entra no histórico: a que vem de uma junção já lá está, com o dia em que aconteceu.
create or replace function privado.hoob_depois_do_interesse() returns trigger language plpgsql security definer set search_path to '' as $$
begin
  if tg_op = 'UPDATE' and new.estado is distinct from old.estado and new.estado_em = now() then
    insert into public.hoob_movimentos (pessoa_id, tipo, area, dados)
    values (new.pessoa_id, 'estado', new.area, jsonb_build_object('de', old.estado, 'para', new.estado));
  end if;
  update public.hoob_pessoas set nome = nome where id = new.pessoa_id;
  return null;
end $$;

create function privado.hoob_primeiro_nome(p_nome text) returns text language sql immutable set search_path to '' as $$
  select split_part(btrim(translate(lower(p_nome), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc')), ' ', 1)
$$;

-- Recebe alguém de um formulário, numa área. Junta-o a quem já cá está **pelo email**, o principal ou um dos outros. Pelo
-- telemóvel só quando um dos lados não tem email e o primeiro nome é o mesmo: um telemóvel pode ser de um casal. Os outros
-- casos ficam com ficha própria, e a app avisa.
create or replace function privado.hoob_receber_na_area(p_area text, p_casa text, p_origem text, p_nome text, p_email text, p_telefone text,
  p_avisos boolean, p_como text, p_respostas jsonb, p_quando timestamptz) returns uuid
language plpgsql security definer set search_path to '' as $$
declare
  v_email text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  v_telefone text := privado.telemovel_canonico(p_telefone);
  v_linha uuid;
  v_id uuid;
  v_antes text;
begin
  perform pg_advisory_xact_lock(hashtext('hoob_pessoas'));
  select id, coalesce(junta_a, id) into v_linha, v_id from public.hoob_pessoas where email = v_email;
  if v_id is null and v_telefone is not null then
    select r.id, r.id into v_linha, v_id from public.hoob_pessoas p join public.hoob_pessoas r on r.id = coalesce(p.junta_a, p.id)
    where p.telefone_canonico = v_telefone and (r.email is null or v_email is null)
      and privado.hoob_primeiro_nome(p.nome) = privado.hoob_primeiro_nome(p_nome)
    order by r.ultimo_contacto_em desc limit 1;
  end if;
  if v_id is null then
    insert into public.hoob_pessoas (criado_em, nome, email, telefone, avisos_em, avisos_como, ultimo_contacto_em)
    values (p_quando, p_nome, v_email, p_telefone, case when p_avisos then p_quando end, case when p_avisos then p_como end, p_quando)
    returning id into v_id;
  else
    -- O número que sai fica no histórico: quem escreve com outro telemóvel pode ter-se enganado.
    select telefone into v_antes from public.hoob_pessoas
    where id = v_id and telefone is not null and v_telefone is not null and telefone_canonico is distinct from v_telefone;
    -- A autorização é do email com que se deu. Dada com um dos outros, fica nesse, e não passa para o principal.
    if p_avisos and v_linha <> v_id then
      update public.hoob_pessoas set avisos_em = p_quando, avisos_como = p_como where id = v_linha;
    end if;
    update public.hoob_pessoas set
      nome = p_nome, email = coalesce(email, v_email), telefone = coalesce(nullif(btrim(p_telefone), ''), telefone),
      avisos_em = case when p_avisos and v_linha = v_id then p_quando else avisos_em end,
      avisos_como = case when p_avisos and v_linha = v_id then p_como else avisos_como end,
      nao_contactar_em = case when p_avisos and v_linha = v_id then null else nao_contactar_em end,
      ultimo_contacto_em = greatest(ultimo_contacto_em, p_quando)
    where id = v_id;
  end if;
  insert into public.hoob_interesses as i (pessoa_id, area, casa, origem, criado_em, estado_em, respostas)
  values (v_id, p_area, p_casa, p_origem, p_quando, p_quando, p_respostas)
  on conflict (pessoa_id, area) do update set
    casa = coalesce(excluded.casa, i.casa), respostas = i.respostas || excluded.respostas,
    estado = case when i.estado = 'fora' then 'novo' else i.estado end;
  insert into public.hoob_movimentos (pessoa_id, quando, tipo, canal, area, texto, dados)
  values (v_id, p_quando, 'pedido', p_origem, p_area, coalesce('Telemóvel anterior: ' || v_antes, ''), p_respostas);
  return v_id;
end $$;

-- O questionário da venda conta os pedidos da pessoa, e não os do email: com dois, o limite não dobra.
create or replace function public.receber_interesse_na_venda(p_casa text, p_nome text, p_email text, p_telefone text, p_avisos boolean,
  p_versao text, p_respostas jsonb) returns text language plpgsql security definer set search_path to '' as $$
declare
  v_email text := lower(btrim(p_email));
  v_hora timestamptz := now() - interval '1 hour';
begin
  perform pg_advisory_xact_lock(hashtext('receber_interesse_na_venda'));
  if (select count(*) from public.hoob_movimentos m join public.hoob_pessoas p on coalesce(p.junta_a, p.id) = m.pessoa_id
      where p.email = v_email and m.tipo = 'pedido' and m.area = 'venda' and m.quando >= v_hora) >= 3 then return 'repetido'; end if;
  if (select count(*) from public.hoob_movimentos m
      where m.tipo = 'pedido' and m.area = 'venda' and m.quando >= v_hora) >= 40 then return 'cheio'; end if;
  perform privado.hoob_receber_na_area('venda', p_casa, 'questionario', p_nome, v_email, p_telefone, p_avisos,
    'Questionário da venda (' || p_versao || ')', p_respostas, now());
  return 'gravado';
end $$;

-- A ligação de saída de qualquer das fichas juntas tira a pessoa de todos os envios.
create or replace function public.hoob_sair(p_token uuid) returns boolean language plpgsql security definer set search_path to '' as $$
declare v_id uuid;
begin
  select coalesce(junta_a, id) into v_id from public.hoob_pessoas where token_de_saida = p_token;
  if v_id is null then return false; end if;
  update public.hoob_pessoas set avisos_em = null, avisos_como = null,
    nao_contactar_em = case when id = v_id then coalesce(nao_contactar_em, now()) else nao_contactar_em end
  where id = v_id or junta_a = v_id;
  insert into public.hoob_movimentos (pessoa_id, tipo) select v_id, 'saida'
  where not exists (select 1 from public.hoob_movimentos where pessoa_id = v_id and tipo = 'saida' and quando > now() - interval '1 day');
  return true;
end $$;

-- Junta duas fichas numa operação só. `p_fica` é a que fica, com o nome, o email e o telemóvel dela; o resto soma-se. As
-- regras são as de `src/hoob/repetidos.ts`, que as mostra antes de se carregar.
create function public.hoob_juntar(p_fica uuid, p_sai uuid) returns void language plpgsql security definer set search_path to '' as $$
declare
  f public.hoob_pessoas;
  s public.hoob_pessoas;
  v_ordem constant text[] := array['fora', 'novo', 'contactado', 'visita', 'visitou', 'proposta', 'cliente'];
  v_nota text;
  v_nao timestamptz;
begin
  if not privado.e_superadmin() then raise exception 'Só a administração da Hooses junta fichas.' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('hoob_pessoas'));
  select * into f from public.hoob_pessoas where id = p_fica for update;
  select * into s from public.hoob_pessoas where id = p_sai for update;
  -- Um segundo toque, ou uma resposta perdida: já está feito.
  if s.junta_a = p_fica then return; end if;
  if f.id is null or s.id is null or f.id = s.id or f.junta_a is not null or s.junta_a is not null then
    raise exception 'Uma destas fichas já não está na lista. Feche e veja outra vez.' using errcode = 'P0001';
  end if;
  if f.email is null and s.email is not null then
    raise exception 'Fique com a ficha que tem email.' using errcode = 'P0001';
  end if;
  v_nota := case when s.nota = '' or s.nota = f.nota then f.nota when f.nota = '' then s.nota else f.nota || E'\n\n' || s.nota end;
  if char_length(v_nota) > 4000 then
    raise exception 'As duas notas juntas passam dos 4 000 caracteres. Encurte uma antes de juntar.' using errcode = 'P0001';
  end if;
  -- Quem pediu para não receber, numa das duas, continua fora dos envios, e nenhuma autorização anterior fica de pé.
  v_nao := least(f.nao_contactar_em, s.nao_contactar_em);

  update public.hoob_pessoas set junta_a = p_fica where junta_a = p_sai;
  update public.hoob_pessoas set junta_a = p_fica, junta_em = now(), nota = '' where id = p_sai;

  -- Na mesma área: o estado mais avançado, com a data e a visita dele, e as respostas das duas, com as mais recentes por
  -- cima. O interesse que sai fica na ficha que saiu, como estava.
  update public.hoob_interesses i set
    estado = case when o.avanca then o.estado else i.estado end,
    estado_em = case when o.avanca then o.estado_em else i.estado_em end,
    visita_em = case when o.avanca then coalesce(o.visita_em, i.visita_em) else coalesce(i.visita_em, o.visita_em) end,
    respostas = case when o.mais_recente then i.respostas || o.respostas else o.respostas || i.respostas end,
    casa = case when o.mais_recente then coalesce(o.casa, i.casa) else coalesce(i.casa, o.casa) end,
    origem = case when 'calculadora' in (i.origem, o.origem) then 'calculadora' when o.criado_em < i.criado_em then o.origem else i.origem end,
    criado_em = least(i.criado_em, o.criado_em)
  from (select x.*, array_position(v_ordem, x.estado) > array_position(v_ordem, y.estado) as avanca, 
      (select coalesce(max(m.quando), x.criado_em) from public.hoob_movimentos m where m.pessoa_id = p_sai and m.area = x.area and m.tipo = 'pedido')
      > (select coalesce(max(m.quando), y.criado_em) from public.hoob_movimentos m where m.pessoa_id = p_fica and m.area = y.area and m.tipo = 'pedido') as mais_recente
    from public.hoob_interesses x join public.hoob_interesses y on y.area = x.area and y.pessoa_id = p_fica where x.pessoa_id = p_sai) o
  where i.pessoa_id = p_fica and i.area = o.area;
  update public.hoob_interesses x set pessoa_id = p_fica where x.pessoa_id = p_sai
    and not exists (select 1 from public.hoob_interesses y where y.pessoa_id = p_fica and y.area = x.area);
  update public.hoob_movimentos set pessoa_id = p_fica where pessoa_id = p_sai;

  -- A autorização é do email com que se deu: a da ficha que sai fica com o email dela. Só passa quando não há nenhum
  -- email, que o telemóvel é o mesmo.
  update public.hoob_pessoas set nota = v_nota, telefone = coalesce(f.telefone, s.telefone),
    ultimo_contacto_em = greatest(f.ultimo_contacto_em, s.ultimo_contacto_em), nao_contactar_em = v_nao,
    avisos_em = case when v_nao is not null then null when f.email is null then coalesce(f.avisos_em, s.avisos_em) else f.avisos_em end,
    avisos_como = case when v_nao is not null then null when f.email is null and f.avisos_em is null then s.avisos_como else f.avisos_como end
  where id = p_fica;
  if v_nao is not null then
    update public.hoob_pessoas set avisos_em = null, avisos_como = null where junta_a = p_fica and avisos_em is not null;
  end if;
end $$;

-- Troca o email principal por um dos outros, cada um com a autorização que deu. Uma autorização mais recente do que o
-- pedido de não receber é a última palavra da pessoa, e levanta-o.
create function public.hoob_email_principal(p_pessoa uuid, p_outra uuid) returns void language plpgsql security definer set search_path to '' as $$
declare
  f public.hoob_pessoas;
  o public.hoob_pessoas;
  v_vale boolean;
begin
  if not privado.e_superadmin() then raise exception 'Só a administração da Hooses muda o email principal.' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('hoob_pessoas'));
  select * into f from public.hoob_pessoas where id = p_pessoa for update;
  select * into o from public.hoob_pessoas where id = p_outra and junta_a = p_pessoa for update;
  if f.id is null or o.email is null then raise exception 'Este email já não está na ficha. Feche e veja outra vez.' using errcode = 'P0001'; end if;
  v_vale := o.avisos_em is not null and (f.nao_contactar_em is null or o.avisos_em > f.nao_contactar_em);
  -- Os dois emails não podem estar repetidos nem por um instante: o que sobe dá primeiro o lugar.
  update public.hoob_pessoas set email = 'troca-' || id || '@hooses.invalid' where id = o.id;
  update public.hoob_pessoas set email = o.email, avisos_em = case when v_vale then o.avisos_em end,
    avisos_como = case when v_vale then o.avisos_como end, nao_contactar_em = case when v_vale then null else nao_contactar_em end where id = f.id;
  update public.hoob_pessoas set email = f.email, telefone = coalesce(telefone, f.telefone), avisos_em = f.avisos_em, avisos_como = f.avisos_como where id = o.id;
end $$;

revoke all on function public.hoob_juntar(uuid, uuid), public.hoob_email_principal(uuid, uuid) from public, anon;
grant execute on function public.hoob_juntar(uuid, uuid), public.hoob_email_principal(uuid, uuid) to authenticated;
revoke all on function privado.hoob_primeiro_nome(text) from public;
