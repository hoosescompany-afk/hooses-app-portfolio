-- O Hoob, o backoffice da Hooses (caderno docs/cadernos/2026-12-17-hoob.md): as pessoas que falam com a Hooses, venham de
-- onde vierem, numa lista só, com o histórico de cada uma. É da Hooses e não de uma organização: só o super admin as lê.

create table public.hoob_pessoas (
  id uuid primary key default gen_random_uuid(),
  criado_em timestamptz not null default now(),
  nome text not null check (char_length(btrim(nome)) between 1 and 120),
  email text check (email is null or (char_length(email) <= 200 and email like '%_@_%._%')),
  telefone text check (telefone is null or char_length(telefone) between 6 and 30),
  telefone_canonico text,
  tipo text not null default 'quarto' check (tipo in ('quarto', 'proprietario', 'gestor', 'outro')),
  origem text not null check (origem in ('questionario', 'calculadora', 'whatsapp', 'telefone', 'email', 'recomendacao', 'outro')),
  estado text not null default 'novo' check (estado in ('novo', 'contactado', 'visita', 'visitou', 'proposta', 'cliente', 'fora')),
  estado_em timestamptz not null default now(),
  visita_em timestamptz,
  nota text not null default '' check (char_length(nota) <= 4000),
  -- As respostas do último formulário, para a ficha as mostrar sem ir ao histórico.
  respostas jsonb not null default '{}' check (jsonb_typeof(respostas) = 'object' and octet_length(respostas::text) < 8000),
  -- Quando aceitou receber avisos e novidades, e onde o disse. Sem isto só se lhe escreve sobre o que pediu.
  avisos_em timestamptz,
  avisos_como text check (avisos_como is null or char_length(avisos_como) <= 200),
  nao_contactar_em timestamptz,
  ultimo_contacto_em timestamptz not null default now(),
  -- O dia em que se apaga sozinha; vazio enquanto for cliente. Conta-o a base (privado.hoob_arrumar).
  conservar_ate date,
  token_de_saida uuid not null default gen_random_uuid() unique,
  check (email is not null or telefone is not null)
);
create unique index hoob_pessoas_email on public.hoob_pessoas (email) where email is not null;
create index hoob_pessoas_telefone on public.hoob_pessoas (telefone_canonico);
create index hoob_pessoas_prazo on public.hoob_pessoas (conservar_ate);

create table public.hoob_envios (
  id uuid primary key,
  criado_em timestamptz not null default now(),
  canal text not null check (canal in ('email', 'whatsapp')),
  natureza text not null check (natureza in ('pedido', 'novidades')),
  assunto text not null default '' check (char_length(assunto) <= 200),
  texto text not null check (char_length(texto) between 1 and 6000),
  pedidos integer not null default 0,
  enviados integer not null default 0,
  por uuid default auth.uid()
);

create table public.hoob_movimentos (
  id uuid primary key default gen_random_uuid(),
  pessoa_id uuid not null references public.hoob_pessoas (id) on delete cascade,
  quando timestamptz not null default now(),
  tipo text not null check (tipo in ('pedido', 'contacto', 'recebida', 'estado', 'envio', 'avisos', 'saida')),
  canal text check (canal in ('questionario', 'calculadora', 'whatsapp', 'telefone', 'email', 'pessoalmente')),
  texto text not null default '' check (char_length(texto) <= 6000),
  dados jsonb not null default '{}',
  envio_id uuid references public.hoob_envios (id),
  -- O id da mensagem no WhatsApp, para uma mesma mensagem nunca entrar duas vezes quando ele se ligar.
  id_externo text unique
);
create index hoob_movimentos_pessoa on public.hoob_movimentos (pessoa_id, quando desc);

-- Arruma a pessoa antes de a gravar: o email em minúsculas, o telefone numa forma só, e até quando se guarda. Com
-- autorização para avisos, ou vinda da calculadora, 24 meses depois do último contacto; sem ela, 90 dias; cliente, sem prazo.
create function privado.hoob_arrumar() returns trigger language plpgsql set search_path to '' as $$
begin
  new.nome := btrim(regexp_replace(new.nome, '\s+', ' ', 'g'));
  new.email := nullif(lower(btrim(coalesce(new.email, ''))), '');
  new.telefone := nullif(btrim(coalesce(new.telefone, '')), '');
  new.telefone_canonico := privado.telemovel_canonico(new.telefone);
  if tg_op = 'UPDATE' then
    if new.estado is distinct from old.estado then new.estado_em := now(); end if;
    new.criado_em := old.criado_em;
    new.token_de_saida := old.token_de_saida;
  end if;
  new.conservar_ate := case
    when new.estado = 'cliente' then null
    when new.avisos_em is not null or new.origem = 'calculadora' then (new.ultimo_contacto_em + interval '24 months')::date
    else (new.ultimo_contacto_em + interval '90 days')::date end;
  return new;
end $$;
create trigger hoob_arrumar before insert or update on public.hoob_pessoas
  for each row execute function privado.hoob_arrumar();

-- Cada mudança de estado fica no histórico, venha de onde vier.
create function privado.hoob_contar_o_estado() returns trigger language plpgsql security definer set search_path to '' as $$
begin
  insert into public.hoob_movimentos (pessoa_id, tipo, dados)
  values (new.id, 'estado', jsonb_build_object('de', old.estado, 'para', new.estado));
  return null;
end $$;
create trigger hoob_contar_o_estado after update on public.hoob_pessoas
  for each row when (old.estado is distinct from new.estado) execute function privado.hoob_contar_o_estado();

-- Recebe alguém de um formulário: junta-o a quem já cá está, pelo email e depois pelo telefone, ou cria-o. Quem tinha
-- ficado sem seguimento e volta a pedir passa outra vez a novo.
create function privado.hoob_receber(p_origem text, p_tipo text, p_nome text, p_email text, p_telefone text,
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
    insert into public.hoob_pessoas (criado_em, nome, email, telefone, tipo, origem, estado_em, respostas, avisos_em, avisos_como, ultimo_contacto_em)
    values (p_quando, p_nome, v_email, p_telefone, p_tipo, p_origem, p_quando, p_respostas,
      case when p_avisos then p_quando end, case when p_avisos then p_como end, p_quando)
    returning id into v_id;
  else
    update public.hoob_pessoas set
      nome = p_nome, email = coalesce(email, v_email), telefone = coalesce(nullif(btrim(p_telefone), ''), telefone),
      respostas = respostas || p_respostas,
      estado = case when estado = 'fora' then 'novo' else estado end,
      avisos_em = case when p_avisos then p_quando else avisos_em end,
      avisos_como = case when p_avisos then p_como else avisos_como end,
      nao_contactar_em = case when p_avisos then null else nao_contactar_em end,
      ultimo_contacto_em = greatest(ultimo_contacto_em, p_quando)
    where id = v_id;
  end if;
  insert into public.hoob_movimentos (pessoa_id, quando, tipo, canal, dados) values (v_id, p_quando, 'pedido', p_origem, p_respostas);
  return v_id;
end $$;

-- O questionário passa a poder trazer a autorização para avisos.
alter table public.visitas_do_site add column avisos boolean not null default false;

-- Os formulários do site entram sozinhos. Uma falha aqui nunca perde o pedido: ele já está na tabela dele, e o erro fica nos registos.
create function privado.hoob_do_questionario() returns trigger language plpgsql security definer set search_path to '' as $$
begin
  perform privado.hoob_receber('questionario', 'quarto', new.nome, new.email, new.telefone, new.avisos,
    'Questionário da visita', new.respostas, new.criado_em);
  return null;
exception when others then
  raise warning 'hoob: o pedido de visita % não entrou: %', new.id, sqlerrm;
  return null;
end $$;
create trigger hoob_do_questionario after insert on public.visitas_do_site
  for each row execute function privado.hoob_do_questionario();

create function privado.hoob_da_calculadora() returns trigger language plpgsql security definer set search_path to '' as $$
begin
  perform privado.hoob_receber('calculadora', case when new.perfil = 'gestor' then 'gestor' else 'proprietario' end,
    new.nome, new.email, new.telefone, coalesce(new.novidades, false), 'Calculadora do site', coalesce(new.pedido, '{}'), new.criado_em);
  return null;
exception when others then
  raise warning 'hoob: o pedido da calculadora % não entrou: %', new.id, sqlerrm;
  return null;
end $$;
create trigger hoob_da_calculadora after insert on public.leads_do_site
  for each row execute function privado.hoob_da_calculadora();

-- Deixar de receber, pela ligação que vai em cada mensagem: sem conta, e sem dizer de quem é a ligação.
create function public.hoob_sair(p_token uuid) returns boolean language plpgsql security definer set search_path to '' as $$
declare v_id uuid;
begin
  update public.hoob_pessoas set avisos_em = null, avisos_como = null, nao_contactar_em = coalesce(nao_contactar_em, now())
  where token_de_saida = p_token returning id into v_id;
  if v_id is null then return false; end if;
  insert into public.hoob_movimentos (pessoa_id, tipo) select v_id, 'saida'
  where not exists (select 1 from public.hoob_movimentos where pessoa_id = v_id and tipo = 'saida' and quando > now() - interval '1 day');
  return true;
end $$;
revoke all on function public.hoob_sair(uuid) from public;
grant execute on function public.hoob_sair(uuid) to anon, authenticated;

revoke all on function privado.hoob_arrumar(), privado.hoob_contar_o_estado(), privado.hoob_do_questionario(), privado.hoob_da_calculadora(),
  privado.hoob_receber(text, text, text, text, text, boolean, text, jsonb, timestamptz) from public;

alter table public.hoob_pessoas enable row level security;
alter table public.hoob_movimentos enable row level security;
alter table public.hoob_envios enable row level security;
revoke all on public.hoob_pessoas, public.hoob_movimentos, public.hoob_envios from anon, authenticated;
grant select, insert, update, delete on public.hoob_pessoas to authenticated;
grant select, insert on public.hoob_movimentos to authenticated;
grant select, insert, update on public.hoob_envios to authenticated;
create policy "Só a administração da Hooses" on public.hoob_pessoas for all to authenticated
  using ((select privado.e_superadmin())) with check ((select privado.e_superadmin()));
create policy "Só a administração da Hooses" on public.hoob_movimentos for all to authenticated
  using ((select privado.e_superadmin())) with check ((select privado.e_superadmin()));
create policy "Só a administração da Hooses" on public.hoob_envios for all to authenticated
  using ((select privado.e_superadmin())) with check ((select privado.e_superadmin()));
alter publication supabase_realtime add table public.hoob_pessoas, public.hoob_movimentos;

-- Os que já cá estão, pela ordem em que chegaram, menos os pedidos de teste de 17 de Dezembro de 2026.
do $$
declare r record;
begin
  for r in select * from public.leads_do_site order by criado_em loop
    perform privado.hoob_receber('calculadora', case when r.perfil = 'gestor' then 'gestor' else 'proprietario' end,
      r.nome, r.email, r.telefone, coalesce(r.novidades, false), 'Calculadora do site', coalesce(r.pedido, '{}'), r.criado_em);
  end loop;
  for r in select * from public.visitas_do_site where versao_do_aviso <> 'teste' and nome <> 'Teste Hooses' order by criado_em loop
    perform privado.hoob_receber('questionario', 'quarto', r.nome, r.email, r.telefone, false, null, r.respostas, r.criado_em);
  end loop;
end $$;

select cron.schedule('hooses-apagar-pessoas-do-hoob', '53 3 * * *',
  $$delete from public.hoob_pessoas where conservar_ate < current_date$$);
