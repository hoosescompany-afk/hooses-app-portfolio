-- O Hoob pelas quatro áreas da Hooses (pedido do Bruno a 17 de Dezembro de 2026): a app, a consultoria, o arrendamento e a
-- venda. Cada pessoa tem um interesse por área, e é o interesse que tem o estado: um proprietário pode ser cliente da app
-- e estar ainda por contactar na consultoria. Os contactos, as autorizações e o prazo continuam a ser da pessoa.

create table public.hoob_interesses (
  id uuid primary key default gen_random_uuid(),
  pessoa_id uuid not null references public.hoob_pessoas (id) on delete cascade,
  area text not null check (area in ('app', 'consultoria', 'arrendamento', 'venda')),
  -- A casa do portefólio, quando é de arrendar ou de vender.
  casa text check (casa is null or char_length(casa) between 1 and 60),
  criado_em timestamptz not null default now(),
  origem text not null check (origem in ('questionario', 'calculadora', 'formulario', 'whatsapp', 'telefone', 'email', 'recomendacao', 'outro')),
  estado text not null default 'novo' check (estado in ('novo', 'contactado', 'visita', 'visitou', 'proposta', 'cliente', 'fora')),
  estado_em timestamptz not null default now(),
  visita_em timestamptz,
  respostas jsonb not null default '{}' check (jsonb_typeof(respostas) = 'object' and octet_length(respostas::text) < 8000),
  unique (pessoa_id, area)
);
alter table public.hoob_interesses enable row level security;
revoke all on public.hoob_interesses from anon, authenticated;
grant select, insert, update on public.hoob_interesses to authenticated;
create policy "Só a administração da Hooses" on public.hoob_interesses for all to authenticated
  using ((select privado.e_superadmin())) with check ((select privado.e_superadmin()));
alter publication supabase_realtime add table public.hoob_interesses;

alter table public.hoob_movimentos add column area text check (area in ('app', 'consultoria', 'arrendamento', 'venda'));
alter table public.hoob_envios add column area text check (area in ('app', 'consultoria', 'arrendamento', 'venda'));

-- O que passou para o interesse deixa de se escrever na pessoa. As colunas antigas ficam, sem uso, até à migração que as tira.
alter table public.hoob_pessoas alter column origem set default 'outro';
create or replace function privado.hoob_contar_o_estado() returns trigger language plpgsql security definer set search_path to '' as $$
begin
  return null;
end $$;

-- Arruma a pessoa antes de a gravar. O prazo: sem fim enquanto for cliente em alguma área; 24 meses depois do último
-- contacto com autorização, ou vinda da calculadora; 90 dias sem ela.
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
    when exists (select 1 from public.hoob_interesses i where i.pessoa_id = new.id and i.estado = 'cliente') then null
    when new.avisos_em is not null
      or exists (select 1 from public.hoob_interesses i where i.pessoa_id = new.id and i.origem = 'calculadora')
      then (new.ultimo_contacto_em + interval '24 months')::date
    else (new.ultimo_contacto_em + interval '90 days')::date end;
  return new;
end $$;

create function privado.hoob_arrumar_interesse() returns trigger language plpgsql security definer set search_path to '' as $$
begin
  if new.estado is distinct from old.estado then new.estado_em := now(); end if;
  new.criado_em := old.criado_em;
  new.pessoa_id := old.pessoa_id;
  return new;
end $$;
create trigger hoob_arrumar_interesse before update on public.hoob_interesses
  for each row execute function privado.hoob_arrumar_interesse();

-- Depois de gravar: a mudança de estado fica no histórico, e o prazo da pessoa conta-se outra vez.
create function privado.hoob_depois_do_interesse() returns trigger language plpgsql security definer set search_path to '' as $$
begin
  if tg_op = 'UPDATE' and new.estado is distinct from old.estado then
    insert into public.hoob_movimentos (pessoa_id, tipo, area, dados)
    values (new.pessoa_id, 'estado', new.area, jsonb_build_object('de', old.estado, 'para', new.estado));
  end if;
  update public.hoob_pessoas set nome = nome where id = new.pessoa_id;
  return null;
end $$;
create trigger hoob_depois_do_interesse after insert or update on public.hoob_interesses
  for each row execute function privado.hoob_depois_do_interesse();

-- Recebe alguém de um formulário, numa área: junta-o a quem já cá está, pelo email e depois pelo telefone, ou cria-o. Um
-- interesse novo entra como novo, e um que tinha ficado sem seguimento volta a sê-lo.
create function privado.hoob_receber_na_area(p_area text, p_casa text, p_origem text, p_nome text, p_email text, p_telefone text,
  p_avisos boolean, p_como text, p_respostas jsonb, p_quando timestamptz) returns uuid
language plpgsql security definer set search_path to '' as $$
declare
  v_email text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  v_telefone text := privado.telemovel_canonico(p_telefone);
  v_id uuid;
begin
  select id into v_id from public.hoob_pessoas where email = v_email for update;
  if v_id is null and v_telefone is not null then
    select id into v_id from public.hoob_pessoas
    where telefone_canonico = v_telefone and (email is null or v_email is null)
    order by ultimo_contacto_em desc limit 1 for update;
  end if;
  if v_id is null then
    insert into public.hoob_pessoas (criado_em, nome, email, telefone, avisos_em, avisos_como, ultimo_contacto_em)
    values (p_quando, p_nome, v_email, p_telefone, case when p_avisos then p_quando end, case when p_avisos then p_como end, p_quando)
    returning id into v_id;
  else
    update public.hoob_pessoas set
      nome = p_nome, email = coalesce(email, v_email), telefone = coalesce(nullif(btrim(p_telefone), ''), telefone),
      avisos_em = case when p_avisos then p_quando else avisos_em end,
      avisos_como = case when p_avisos then p_como else avisos_como end,
      nao_contactar_em = case when p_avisos then null else nao_contactar_em end,
      ultimo_contacto_em = greatest(ultimo_contacto_em, p_quando)
    where id = v_id;
  end if;
  insert into public.hoob_interesses as i (pessoa_id, area, casa, origem, criado_em, estado_em, respostas)
  values (v_id, p_area, p_casa, p_origem, p_quando, p_quando, p_respostas)
  on conflict (pessoa_id, area) do update set
    casa = coalesce(excluded.casa, i.casa), respostas = i.respostas || excluded.respostas,
    estado = case when i.estado = 'fora' then 'novo' else i.estado end;
  insert into public.hoob_movimentos (pessoa_id, quando, tipo, canal, area, dados) values (v_id, p_quando, 'pedido', p_origem, p_area, p_respostas);
  return v_id;
end $$;

create or replace function privado.hoob_do_questionario() returns trigger language plpgsql security definer set search_path to '' as $$
begin
  perform privado.hoob_receber_na_area('arrendamento', new.casa, 'questionario', new.nome, new.email, new.telefone, new.avisos,
    'Questionário da visita', new.respostas, new.criado_em);
  return null;
exception when others then
  raise warning 'hoob: o pedido de visita % não entrou: %', new.id, sqlerrm;
  return null;
end $$;

create or replace function privado.hoob_da_calculadora() returns trigger language plpgsql security definer set search_path to '' as $$
begin
  perform privado.hoob_receber_na_area('app', null, 'calculadora', new.nome, new.email, new.telefone, coalesce(new.novidades, false),
    'Calculadora do site', coalesce(new.pedido, '{}') || jsonb_build_object('perfil', new.perfil), new.criado_em);
  return null;
exception when others then
  raise warning 'hoob: o pedido da calculadora % não entrou: %', new.id, sqlerrm;
  return null;
end $$;

-- "Nova pessoa": a pessoa e o primeiro interesse numa operação só, com as regras de acesso de quem chama.
create function public.hoob_nova_pessoa(p_id uuid, p_nome text, p_email text, p_telefone text, p_nota text, p_avisos boolean,
  p_area text, p_casa text, p_origem text) returns uuid language plpgsql set search_path to '' as $$
declare v_interesse uuid;
begin
  insert into public.hoob_pessoas (id, nome, email, telefone, nota, avisos_em, avisos_como)
  values (p_id, p_nome, p_email, p_telefone, p_nota, case when p_avisos then now() end, case when p_avisos then 'Registado pela Hooses' end);
  insert into public.hoob_interesses (pessoa_id, area, casa, origem) values (p_id, p_area, p_casa, p_origem) returning id into v_interesse;
  return v_interesse;
end $$;
revoke all on function public.hoob_nova_pessoa(uuid, text, text, text, text, boolean, text, text, text) from public, anon;
grant execute on function public.hoob_nova_pessoa(uuid, text, text, text, text, boolean, text, text, text) to authenticated;
revoke all on function privado.hoob_arrumar_interesse(), privado.hoob_depois_do_interesse(),
  privado.hoob_receber_na_area(text, text, text, text, text, text, boolean, text, jsonb, timestamptz) from public;

-- Quem já cá está passa para a sua área: quem procura quarto, para o arrendamento; os outros, para a app.
insert into public.hoob_interesses (pessoa_id, area, casa, origem, criado_em, estado, estado_em, visita_em, respostas)
select id, case when tipo = 'quarto' then 'arrendamento' else 'app' end, case when tipo = 'quarto' then 'hakuna' end,
  origem, criado_em, estado, estado_em, visita_em, respostas
from public.hoob_pessoas;
