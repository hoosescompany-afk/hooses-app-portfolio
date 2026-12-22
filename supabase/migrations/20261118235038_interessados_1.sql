-- Os interessados, primeira parte: as tabelas, as regras de leitura, o formulário público, a escrita da gestão e o
-- que apaga (sair, apagar à mão e o trabalho de madrugada). Caderno docs/cadernos/2026-11-18-interessados.md,
-- aprovado pelo Bruno a 18 de novembro de 2026.

-- O telemóvel numa forma só, para comparar e para o wa.me: só algarismos, com 351 à frente de um número português de
-- nove algarismos (2, 3 ou 9). A app repete a regra (telemovelCanonico, em contratacao/formularioDoConvite.ts).
create function privado.telemovel_canonico(t text)
returns text language sql immutable set search_path = ''
as $$
  select case
    when s ~ '^(\+351|00351)?[239][0-9]{8}$' then '351' || right(s, 9)
    when s ~ '^(\+|00)[1-9][0-9]{6,14}$' then regexp_replace(s, '^(\+|00)', '')
    else null end
  from (select regexp_replace(coalesce(t, ''), '[[:space:].()-]', '', 'g') as s) x;
$$;

-- A regra do telemovelValido da app: português, com ou sem indicativo, ou estrangeiro com + ou 00.
create function privado.telemovel_valido(t text)
returns boolean language sql immutable set search_path = ''
as $$
  select s ~ '^(\+351|00351)?[239][0-9]{8}$' or (s ~ '^(\+|00)[1-9][0-9]{6,14}$' and s !~ '^(\+|00)351')
  from (select regexp_replace(coalesce(t, ''), '[[:space:].()-]', '', 'g') as s) x;
$$;

create function privado.email_valido(e text)
returns boolean language sql immutable set search_path = ''
as $$ select coalesce(e, '') ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]{2,}$' and char_length(e) <= 254; $$;

-- Um resumo de um contacto, para a lista de não contactar e para os limites, sem o guardar por extenso.
create function privado.resumo_do_contacto(organizacao text, contacto text)
returns text language sql immutable set search_path = ''
as $$ select encode(extensions.digest(organizacao || ':' || contacto, 'sha256'), 'hex'); $$;

revoke all on function privado.telemovel_canonico(text), privado.telemovel_valido(text), privado.email_valido(text),
  privado.resumo_do_contacto(text, text) from public, anon, authenticated;

-- As ligações do formulário: uma por omissão (sem canal: quem chega diz como soube) e as que a gestão fizer por canal.
create table public.ligacoes_de_interesse (
  id text primary key,
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  chave text not null unique check (chave ~ '^[a-km-np-z2-9]{24}$'),
  nome text not null check (char_length(btrim(nome)) between 1 and 120),
  canal text check (canal in ('idealista', 'olx', 'uniplaces', 'spotahome', 'facebook', 'instagram', 'whatsapp',
    'telefone', 'recomendacao', 'site', 'outro')),
  casa_id text,
  desligada_em timestamptz,
  criada_em timestamptz not null default now(),
  versao integer not null default 1,
  unique (id, organizacao_id),
  foreign key (casa_id, organizacao_id) references public.casas (id, organizacao_id) on delete set null (casa_id)
);
create index ligacoes_de_interesse_organizacao on public.ligacoes_de_interesse (organizacao_id);

create table public.interessados (
  id text primary key check (id ~ '^it-[a-km-np-z2-9]{10}$'),
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  nome text not null check (char_length(btrim(nome)) between 1 and 120),
  email text check (email is null or privado.email_valido(email)),
  telemovel text check (telemovel is null or privado.telemovel_valido(telemovel)),
  telemovel_canonico text,
  acompanhante jsonb check (acompanhante is null or jsonb_typeof(acompanhante) = 'object'),
  entrada date,
  mais_cedo boolean not null default false,
  duracao text check (duracao in ('curta', 'media', 'ano')),
  procura text not null check (procura in ('quarto', 'quarto_casal', 'casa')),
  orcamento numeric(10, 2) check (orcamento > 0 and orcamento <= 99999.99),
  casas text[] not null default '{}',
  ocupacao text check (ocupacao in ('estudo', 'trabalho', 'outro')),
  mensagem text check (char_length(mensagem) <= 2000),
  canal text not null check (canal in ('idealista', 'olx', 'uniplaces', 'spotahome', 'facebook', 'instagram',
    'whatsapp', 'telefone', 'recomendacao', 'site', 'outro')),
  ligacao_id text,
  origem text not null check (origem in ('formulario', 'gestao')),
  estado text not null default 'novo' check (estado in ('novo', 'contacto', 'visita', 'proposta', 'desistiu',
    'nao_seguimos')),
  motivo text,
  nota_do_estado text check (char_length(nota_do_estado) <= 1000),
  resposta_ate date,
  visita_em timestamptz,
  visita_casa_id text,
  visita_unidade_id text,
  consentimento_em timestamptz,
  consentimento_texto text,
  consentimento_canais text[] not null default '{}',
  token_de_saida text not null unique,
  conservar_ate date not null,
  criado_em timestamptz not null default now(),
  versao integer not null default 1,
  unique (id, organizacao_id),
  check (email is not null or telemovel is not null),
  check (entrada is not null or mais_cedo),
  check (consentimento_canais <@ array['email', 'whatsapp']),
  check ((estado = 'visita') = (visita_em is not null)),
  foreign key (ligacao_id, organizacao_id) references public.ligacoes_de_interesse (id, organizacao_id)
    on delete set null (ligacao_id)
);
create unique index interessados_email on public.interessados (organizacao_id, lower(email)) where email is not null;
create unique index interessados_telemovel on public.interessados (organizacao_id, telemovel_canonico)
  where telemovel_canonico is not null;

-- O telemóvel canónico é sempre o da base.
create function privado.interessado_canonico()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.telemovel_canonico := privado.telemovel_canonico(new.telemovel);
  new.email := nullif(lower(btrim(coalesce(new.email, ''))), '');
  return new;
end $$;
create trigger interessados_canonico before insert or update on public.interessados
  for each row execute function privado.interessado_canonico();

create table public.movimentos_de_interessados (
  id text primary key default privado.novo_id('mi-'),
  organizacao_id text not null,
  interessado_id text not null,
  tipo text not null check (tipo in ('pedido', 'envio', 'contacto', 'visita', 'resultado', 'estado', 'nota',
    'aviso', 'dados')),
  de_quem text not null check (de_quem in ('gestao', 'pessoa')),
  quando timestamptz not null default now(),
  dados jsonb not null default '{}' check (jsonb_typeof(dados) = 'object'),
  foreign key (interessado_id, organizacao_id) references public.interessados (id, organizacao_id) on delete cascade
);
create index movimentos_de_interessados_interessado on public.movimentos_de_interessados (interessado_id);
create index movimentos_de_interessados_organizacao on public.movimentos_de_interessados (organizacao_id);

-- Quem fez cada movimento, fora da API, e em cascata: um interessado apagado não deixa nada.
create table privado.autoria_dos_interessados (
  movimento_id text primary key references public.movimentos_de_interessados (id) on delete cascade,
  feito_por uuid
);

-- Os pedidos do formulário antes de o email se confirmar (sete dias), e o registo de cada entrada no formulário,
-- aceite ou recusada, para os limites (dois dias). Nenhuma das duas se lê pela API.
create table public.pedidos_por_confirmar (
  id text primary key,
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  ligacao_id text not null references public.ligacoes_de_interesse (id) on delete cascade,
  token text not null unique,
  email text not null,
  dados jsonb not null,
  origem text not null,
  criado_em timestamptz not null default now(),
  email_mandado_em timestamptz,
  confirmado_em timestamptz
);
create table public.entradas_do_formulario (
  id bigint generated always as identity primary key,
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  ligacao_id text not null references public.ligacoes_de_interesse (id) on delete cascade,
  quando timestamptz not null default now(),
  resumo_do_email text,
  recusa text check (recusa in ('armadilha', 'tempo', 'limite', 'desligada', 'nao_contactar'))
);
create index entradas_do_formulario_ligacao on public.entradas_do_formulario (ligacao_id, quando);
create index entradas_do_formulario_email on public.entradas_do_formulario (organizacao_id, resumo_do_email, quando);

create table public.nao_contactar (
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  resumo text not null,
  desde timestamptz not null default now(),
  primary key (organizacao_id, resumo)
);

alter table public.rascunhos add column interessado_id text;
alter table public.rascunhos add foreign key (interessado_id, organizacao_id)
  references public.interessados (id, organizacao_id) on delete set null (interessado_id);
create index rascunhos_interessado on public.rascunhos (interessado_id) where interessado_id is not null;

alter table public.ligacoes_de_interesse enable row level security;
alter table public.interessados enable row level security;
alter table public.movimentos_de_interessados enable row level security;
alter table public.pedidos_por_confirmar enable row level security;
alter table public.entradas_do_formulario enable row level security;
alter table public.nao_contactar enable row level security;

create policy "A gestão da organização lê as ligações do formulário" on public.ligacoes_de_interesse
  for select to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));
create policy "A gestão da organização lê os interessados" on public.interessados
  for select to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));
create policy "A gestão da organização lê os movimentos dos interessados" on public.movimentos_de_interessados
  for select to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));

revoke all on public.ligacoes_de_interesse, public.interessados, public.movimentos_de_interessados,
  public.pedidos_por_confirmar, public.entradas_do_formulario, public.nao_contactar from anon, authenticated;
grant select on public.ligacoes_de_interesse, public.interessados, public.movimentos_de_interessados to authenticated;

alter publication supabase_realtime add table public.ligacoes_de_interesse, public.interessados,
  public.movimentos_de_interessados;

-- Uma ligação geral para cada organização que já existe; as novas fazem-na nas Definições.
insert into public.ligacoes_de_interesse (id, organizacao_id, chave, nome)
select 'li-' || substr(privado.ligacao_ao_acaso(), 1, 8), o.id, privado.ligacao_ao_acaso(), 'Ligação geral'
from public.organizacoes o;

-- Quem pode gerir os interessados de uma organização.
create function privado.gere_os_interessados(organizacao text)
returns boolean language sql stable security definer set search_path = ''
as $$ select organizacao in (select privado.minhas_organizacoes()) or privado.e_superadmin(); $$;
revoke all on function privado.gere_os_interessados(text) from public, anon;
grant execute on function privado.gere_os_interessados(text) to authenticated;

-- A gestora diz-se responsável no formulário só com a denominação e o email.
create function privado.gestora_do_formulario(organizacao text)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select case when nullif(btrim(g.denominacao), '') is null or nullif(btrim(g.email), '') is null then null
    else jsonb_build_object('denominacao', g.denominacao, 'marca', coalesce(nullif(btrim(g.marca), ''), g.denominacao),
      'natureza', g.natureza, 'email', g.email, 'telefone', g.telefone) end
  from public.entidades_gestoras g where g.organizacao_id = organizacao;
$$;
revoke all on function privado.gestora_do_formulario(text) from public, anon, authenticated;

-- A frase do consentimento, igual à que a página mostra (fraseDoConsentimento, em gestao/interessados.ts).
create function privado.frase_do_consentimento(denominacao text, canais text[])
returns text language sql immutable set search_path = ''
as $$
  select 'Aceito que ' || denominacao || ' me envie outros quartos disponíveis durante 12 meses, por '
    || case when canais @> array['email', 'whatsapp'] then 'email e WhatsApp'
            when canais @> array['whatsapp'] then 'WhatsApp' else 'email' end || '.';
$$;
revoke all on function privado.frase_do_consentimento(text, text[]) from public, anon, authenticated;

-- O que a página do formulário mostra: a ligação, a gestora e as casas (o nome, a localidade e o regime).
create function public.interesse_por_chave(chave_da_ligacao text)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  l public.ligacoes_de_interesse;
  gestora jsonb;
begin
  select * into l from public.ligacoes_de_interesse where chave = chave_da_ligacao and char_length(chave_da_ligacao) = 24;
  if not found then return null; end if;
  if l.desligada_em is not null then return jsonb_build_object('estado', 'desligada'); end if;
  gestora := privado.gestora_do_formulario(l.organizacao_id);
  if gestora is null then return jsonb_build_object('estado', 'sem_gestora'); end if;
  return jsonb_build_object(
    'estado', 'aberta',
    'canal', l.canal,
    'casa_id', l.casa_id,
    'gestora', gestora,
    'casas', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.nome, 'localidade', c.localidade,
        'regime', c.regime) order by c.ordem, c.nome)
      from public.casas c where c.organizacao_id = l.organizacao_id), '[]'::jsonb));
end $$;
revoke all on function public.interesse_por_chave(text) from public;
grant execute on function public.interesse_por_chave(text) to anon, authenticated;

-- Os campos de um pedido, conferidos com as frases da app (problemasDoPedido, em gestao/interessados.ts). Devolve o
-- pedido arrumado. `do_formulario` pede os dois contactos e a declaração da idade; na gestão basta um contacto.
create function privado.pedido_arrumado(organizacao text, d jsonb, do_formulario boolean)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  nome text := btrim(coalesce(d ->> 'nome', ''));
  email text := nullif(lower(btrim(coalesce(d ->> 'email', ''))), '');
  telemovel text := nullif(btrim(coalesce(d ->> 'telemovel', '')), '');
  entrada date;
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  orcamento numeric;
  casas text[] := '{}';
  acompanhante jsonb;
  a_nome text; a_email text; a_tel text;
  procura text := d ->> 'procura';
  mensagem text := nullif(btrim(coalesce(d ->> 'mensagem', '')), '');
begin
  if jsonb_typeof(d) <> 'object' or pg_column_size(d) > 20000 then
    raise exception 'O pedido não se lê.' using errcode = 'P0001';
  end if;
  if nome = '' then raise exception 'Escreva o nome.' using errcode = 'P0001'; end if;
  if char_length(nome) > 120 then raise exception 'O nome passa dos 120 caracteres.' using errcode = 'P0001'; end if;
  if do_formulario and email is null then raise exception 'Escreva o email.' using errcode = 'P0001'; end if;
  if do_formulario and telemovel is null then raise exception 'Escreva o telemóvel.' using errcode = 'P0001'; end if;
  if email is null and telemovel is null then
    raise exception 'Escreva o telemóvel ou o email.' using errcode = 'P0001';
  end if;
  if email is not null and not privado.email_valido(email) then
    raise exception 'Este email não parece completo: confirme o que vem antes e depois do @.' using errcode = 'P0001';
  end if;
  if telemovel is not null and not privado.telemovel_valido(telemovel) then
    raise exception 'Este telemóvel não parece completo. Um número estrangeiro começa por + e o indicativo do país.'
      using errcode = 'P0001';
  end if;
  if coalesce((d ->> 'mais_cedo')::boolean, false) is false then
    if coalesce(d ->> 'entrada', '') !~ '^\d{4}-\d{2}-\d{2}$' then
      raise exception 'Diga a partir de quando, ou escolha "O mais cedo possível".' using errcode = 'P0001';
    end if;
    begin entrada := (d ->> 'entrada')::date;
    exception when others then raise exception 'Este dia não existe.' using errcode = 'P0001'; end;
    if entrada < hoje then raise exception 'Este dia já passou.' using errcode = 'P0001'; end if;
    if entrada > hoje + interval '2 years' then
      raise exception 'Este dia é daqui a mais de dois anos.' using errcode = 'P0001';
    end if;
  end if;
  if coalesce(d ->> 'duracao', '') not in ('', 'curta', 'media', 'ano') then
    raise exception 'O tempo não se lê.' using errcode = 'P0001';
  end if;
  if procura is null or procura not in ('quarto', 'quarto_casal', 'casa') then
    raise exception 'Diga o que procura.' using errcode = 'P0001';
  end if;
  if procura = 'casa' and not exists (select 1 from public.casas where organizacao_id = organizacao and regime = 'inteira')
    or procura <> 'casa' and not exists (select 1 from public.casas where organizacao_id = organizacao and regime = 'quartos')
  then
    raise exception 'Esta gestão não arrenda o que escolheu.' using errcode = 'P0001';
  end if;
  if nullif(d ->> 'orcamento', '') is not null then
    begin orcamento := (d ->> 'orcamento')::numeric;
    exception when others then raise exception 'O valor não se lê.' using errcode = 'P0001'; end;
    if orcamento <= 0 then raise exception 'O valor tem de ser maior do que zero.' using errcode = 'P0001'; end if;
    if orcamento > 99999.99 then raise exception 'O valor passa dos 99 999,99 €.' using errcode = 'P0001'; end if;
    if orcamento <> round(orcamento, 2) then
      raise exception 'O valor vai até aos cêntimos.' using errcode = 'P0001';
    end if;
  end if;
  if jsonb_typeof(d -> 'casas') = 'array' then
    select coalesce(array_agg(distinct x), '{}') into casas from jsonb_array_elements_text(d -> 'casas') x;
    if exists (select 1 from unnest(casas) x where x not in (select id from public.casas where organizacao_id = organizacao))
    then
      raise exception 'Uma das casas escolhidas já não existe.' using errcode = 'P0001';
    end if;
  end if;
  if coalesce(d ->> 'ocupacao', '') not in ('', 'estudo', 'trabalho', 'outro') then
    raise exception 'A ocupação não se lê.' using errcode = 'P0001';
  end if;
  if char_length(mensagem) > 2000 then
    raise exception 'A mensagem passa dos 2 000 caracteres.' using errcode = 'P0001';
  end if;
  if jsonb_typeof(d -> 'acompanhante') = 'object' and procura <> 'quarto' then
    a_nome := nullif(btrim(coalesce(d -> 'acompanhante' ->> 'nome', '')), '');
    a_email := nullif(lower(btrim(coalesce(d -> 'acompanhante' ->> 'email', ''))), '');
    a_tel := nullif(btrim(coalesce(d -> 'acompanhante' ->> 'telemovel', '')), '');
    if a_email is not null and not privado.email_valido(a_email) then
      raise exception 'O email de quem vem consigo não parece completo.' using errcode = 'P0001';
    end if;
    if a_tel is not null and not privado.telemovel_valido(a_tel) then
      raise exception 'O telemóvel de quem vem consigo não parece completo.' using errcode = 'P0001';
    end if;
    if char_length(a_nome) > 120 then
      raise exception 'O nome de quem vem consigo passa dos 120 caracteres.' using errcode = 'P0001';
    end if;
    if a_nome is not null or a_email is not null or a_tel is not null then
      acompanhante := jsonb_strip_nulls(jsonb_build_object('nome', a_nome, 'email', a_email, 'telemovel', a_tel));
    end if;
  end if;
  if coalesce(d ->> 'canal', '') <> '' and d ->> 'canal' not in ('idealista', 'olx', 'uniplaces', 'spotahome',
    'facebook', 'instagram', 'whatsapp', 'telefone', 'recomendacao', 'site', 'outro') then
    raise exception 'O canal não se lê.' using errcode = 'P0001';
  end if;
  return jsonb_strip_nulls(jsonb_build_object(
    'nome', nome, 'email', email, 'telemovel', telemovel, 'entrada', entrada,
    'mais_cedo', coalesce((d ->> 'mais_cedo')::boolean, false), 'duracao', nullif(d ->> 'duracao', ''),
    'procura', procura, 'orcamento', orcamento, 'casas', to_jsonb(casas),
    'ocupacao', nullif(d ->> 'ocupacao', ''), 'mensagem', mensagem, 'acompanhante', acompanhante,
    'canal', nullif(d ->> 'canal', '')));
end $$;
revoke all on function privado.pedido_arrumado(text, jsonb, boolean) from public, anon, authenticated;

-- O prazo de conservação a partir de hoje: 12 meses com consentimento, 90 dias sem ele.
create function privado.prazo_do_interessado(com_consentimento boolean)
returns date language sql stable set search_path = ''
as $$
  select ((now() at time zone 'Europe/Lisbon')::date
    + case when com_consentimento then interval '12 months' else interval '90 days' end)::date;
$$;
revoke all on function privado.prazo_do_interessado(boolean) from public, anon, authenticated;

-- O formulário: confere a ligação e as defesas, regista a entrada, e grava o pedido por confirmar. Responde sempre
-- com um id de pedido, também quando recusa por uma defesa, para quem chama não aprender nada; só as frases dos
-- campos voltam como recusas. A página pede a seguir o email de confirmação (a função Edge email-do-interesse).
create function public.registar_interesse(chave_da_ligacao text, dados jsonb, armadilha text, segundos numeric,
  origem text)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  l public.ligacoes_de_interesse;
  gestora jsonb;
  p jsonb;
  resumo text;
  falso text := 'pc-' || substr(privado.ligacao_ao_acaso(), 1, 10);
  novo text;
  recusa text;
  quer boolean := coalesce((dados ->> 'consentimento')::boolean, false);
  canais text[] := '{}';
begin
  select * into l from public.ligacoes_de_interesse where chave = chave_da_ligacao and char_length(chave_da_ligacao) = 24;
  if not found then raise exception 'Esta ligação não abre nenhum formulário.' using errcode = 'P0001'; end if;
  gestora := privado.gestora_do_formulario(l.organizacao_id);
  if gestora is null then
    raise exception 'Este formulário ainda não está pronto. Fale com quem lhe deu a ligação.' using errcode = 'P0001';
  end if;
  if origem is null or not (origem in ('https://app.hooses.com', 'https://hooses-app.vercel.app')
    or origem ~ '^http://(localhost|127\.0\.0\.1):[0-9]{2,5}$') then
    raise exception 'Este formulário só se envia a partir da app.' using errcode = 'P0001';
  end if;

  -- Os limites contam-se uma ligação de cada vez.
  perform pg_advisory_xact_lock(hashtextextended('formulario:' || l.id, 0));

  if l.desligada_em is not null then recusa := 'desligada';
  elsif coalesce(armadilha, '') <> '' then recusa := 'armadilha';
  elsif coalesce(segundos, 0) < 3 then recusa := 'tempo';
  end if;

  p := privado.pedido_arrumado(l.organizacao_id, dados, true);
  if coalesce((dados ->> 'maior')::boolean, false) is false then
    raise exception 'Para pedir um quarto tem de ter 18 anos ou mais.' using errcode = 'P0001';
  end if;
  if quer then
    if jsonb_typeof(dados -> 'canais') = 'array' then
      select coalesce(array_agg(distinct x order by x), '{}') into canais from jsonb_array_elements_text(dados -> 'canais') x;
    end if;
    if canais = '{}' or not canais <@ array['email', 'whatsapp'] then
      raise exception 'Escolha por onde quer receber os outros quartos.' using errcode = 'P0001';
    end if;
  end if;
  resumo := privado.resumo_do_contacto(l.organizacao_id, p ->> 'email');

  if recusa is null and (select count(*) from public.entradas_do_formulario e
      where e.ligacao_id = l.id and e.recusa is null and e.quando > now() - interval '1 hour') >= 30 then
    recusa := 'limite';
  end if;
  if recusa is null and (select count(*) from public.entradas_do_formulario e
      where e.organizacao_id = l.organizacao_id and e.resumo_do_email = resumo and e.recusa is null
        and e.quando > now() - interval '1 day') >= 3 then
    recusa := 'limite';
  end if;
  if recusa is null and not quer and exists (select 1 from public.nao_contactar n
      where n.organizacao_id = l.organizacao_id and n.resumo in (resumo,
        privado.resumo_do_contacto(l.organizacao_id, privado.telemovel_canonico(p ->> 'telemovel')))) then
    recusa := 'nao_contactar';
  end if;

  insert into public.entradas_do_formulario (organizacao_id, ligacao_id, resumo_do_email, recusa)
  values (l.organizacao_id, l.id, resumo, recusa);
  if recusa is not null then return jsonb_build_object('pedido', falso); end if;

  novo := falso;
  insert into public.pedidos_por_confirmar (id, organizacao_id, ligacao_id, token, email, dados, origem)
  values (novo, l.organizacao_id, l.id, privado.ligacao_ao_acaso(), p ->> 'email',
    p || jsonb_build_object('consentimento', quer, 'canais', to_jsonb(canais),
      'canal', coalesce(l.canal, p ->> 'canal', 'outro'),
      'casas', case when l.casa_id is not null and (p -> 'casas') = '[]'::jsonb then jsonb_build_array(l.casa_id)
        else p -> 'casas' end),
    origem);
  return jsonb_build_object('pedido', novo);
end $$;
revoke all on function public.registar_interesse(text, jsonb, text, numeric, text) from public;
grant execute on function public.registar_interesse(text, jsonb, text, numeric, text) to anon, authenticated;

-- O que a função Edge lê para mandar o email de confirmação, com a chave de serviço. Marca-o mandado: um pedido
-- só recebe um email, e só na primeira hora.
create function privado.email_do_pedido(qual text)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  p public.pedidos_por_confirmar;
begin
  select * into p from public.pedidos_por_confirmar where id = qual for update;
  if not found or p.email_mandado_em is not null or p.confirmado_em is not null
    or p.criado_em < now() - interval '1 hour' then
    return null;
  end if;
  update public.pedidos_por_confirmar set email_mandado_em = now() where id = qual;
  return jsonb_build_object('email', p.email, 'nome', p.dados ->> 'nome', 'token', p.token, 'origem', p.origem,
    'gestora', privado.gestora_do_formulario(p.organizacao_id));
end $$;
revoke all on function privado.email_do_pedido(text) from public, anon, authenticated;
create function public.email_do_pedido(qual text)
returns jsonb language sql volatile security definer set search_path = ''
as $$ select privado.email_do_pedido(qual); $$;
revoke all on function public.email_do_pedido(text) from public, anon, authenticated;
grant execute on function public.email_do_pedido(text) to service_role;

-- O que a página de confirmação mostra antes de se carregar no botão.
create function public.pedido_por_token(token_do_pedido text)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'estado', case when p.confirmado_em is not null then 'confirmado'
      when p.criado_em < now() - interval '7 days' then 'caducado' else 'por_confirmar' end,
    'nome', split_part(p.dados ->> 'nome', ' ', 1),
    'gestora', coalesce(privado.gestora_do_formulario(p.organizacao_id) ->> 'marca', ''))
  from public.pedidos_por_confirmar p where p.token = token_do_pedido and char_length(token_do_pedido) = 24;
$$;
revoke all on function public.pedido_por_token(text) from public;
grant execute on function public.pedido_por_token(text) to anon, authenticated;

-- A regra única de "Ficou com um quarto" (a app repete-a em ficouComUmQuarto): o contrato que saiu do rascunho dele,
-- ou um contrato que entrou na app depois do interessado com um titular com o email ou o telemóvel dele.
create function privado.contrato_do_interessado(i public.interessados)
returns table (contrato_id text, inicio date) language sql stable security definer set search_path = ''
as $$
  select c.id, c.inicio from public.contratos c
  where c.organizacao_id = i.organizacao_id
    and (c.id in (select r.contrato_id from public.rascunhos r where r.interessado_id = i.id and r.contrato_id is not null)
      or (c.criado_em > i.criado_em and exists (
        select 1 from public.contrato_titulares t join public.inquilinos q on q.id = t.inquilino_id
        where t.contrato_id = c.id
          and ((i.email is not null and lower(q.email) = i.email)
            or (i.telemovel_canonico is not null and privado.telemovel_canonico(q.telemovel) = i.telemovel_canonico)))))
  order by c.criado_em limit 1;
$$;
revoke all on function privado.contrato_do_interessado(public.interessados) from public, anon, authenticated;

-- Um movimento novo, com a autoria à parte.
create function privado.movimento(i public.interessados, tipo text, de_quem text, dados jsonb, id_da_app text default null)
returns text language plpgsql volatile security definer set search_path = ''
as $$
declare
  novo text;
begin
  insert into public.movimentos_de_interessados (id, organizacao_id, interessado_id, tipo, de_quem, dados)
  values (coalesce(id_da_app, privado.novo_id('mi-')), i.organizacao_id, i.id, tipo, de_quem, coalesce(dados, '{}'))
  returning id into novo;
  insert into privado.autoria_dos_interessados (movimento_id, feito_por) values (novo, (select auth.uid()));
  return novo;
end $$;
revoke all on function privado.movimento(public.interessados, text, text, jsonb, text) from public, anon, authenticated;

-- Confirmar o email de um pedido: cria o interessado, ou junta o pedido ao que já existe sem lhe mudar o nome nem os
-- contactos (a gestão escolhe "Usar estes dados").
create function public.confirmar_interesse(token_do_pedido text)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  p public.pedidos_por_confirmar;
  d jsonb;
  i public.interessados;
  outro public.interessados;
  quer boolean;
  canais text[];
  gestora jsonb;
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  tel text;
  diferencas jsonb;
begin
  select * into p from public.pedidos_por_confirmar where token = token_do_pedido and char_length(token_do_pedido) = 24
    for update;
  if not found then return jsonb_build_object('estado', 'nao_existe'); end if;
  gestora := privado.gestora_do_formulario(p.organizacao_id);
  if p.confirmado_em is not null then
    return jsonb_build_object('estado', 'confirmado', 'gestora', gestora ->> 'marca');
  end if;
  if p.criado_em < now() - interval '7 days' then return jsonb_build_object('estado', 'caducado'); end if;
  d := p.dados;
  quer := coalesce((d ->> 'consentimento')::boolean, false);
  select coalesce(array_agg(x), '{}') into canais from jsonb_array_elements_text(coalesce(d -> 'canais', '[]')) x;
  tel := privado.telemovel_canonico(d ->> 'telemovel');

  perform pg_advisory_xact_lock(hashtextextended('interessados:' || p.organizacao_id, 0));
  select * into i from public.interessados where organizacao_id = p.organizacao_id and email = lower(p.email) for update;
  if found then
    diferencas := jsonb_strip_nulls(jsonb_build_object(
      'nome', case when d ->> 'nome' is distinct from i.nome then d ->> 'nome' end,
      'telemovel', case when tel is distinct from i.telemovel_canonico then d ->> 'telemovel' end));
    update public.interessados set
      entrada = (d ->> 'entrada')::date, mais_cedo = coalesce((d ->> 'mais_cedo')::boolean, false),
      duracao = d ->> 'duracao', procura = d ->> 'procura', orcamento = (d ->> 'orcamento')::numeric,
      casas = coalesce((select array_agg(x) from jsonb_array_elements_text(d -> 'casas') x), '{}'),
      ocupacao = d ->> 'ocupacao', mensagem = coalesce(d ->> 'mensagem', mensagem),
      acompanhante = coalesce(d -> 'acompanhante', acompanhante),
      estado = case when estado = 'desistiu' then 'novo' else estado end,
      motivo = case when estado = 'desistiu' then null else motivo end,
      consentimento_em = case when quer then now() else consentimento_em end,
      consentimento_texto = case when quer then privado.frase_do_consentimento(gestora ->> 'denominacao', canais)
        else consentimento_texto end,
      consentimento_canais = case when quer then canais else consentimento_canais end,
      conservar_ate = greatest(conservar_ate, privado.prazo_do_interessado(quer or consentimento_em is not null)),
      versao = versao + 1
    where id = i.id returning * into i;
    perform privado.movimento(i, 'pedido', 'pessoa', jsonb_build_object('pedido', d, 'contactos', diferencas,
      'voltou', i.estado = 'nao_seguimos'));
  else
    select * into outro from public.interessados where organizacao_id = p.organizacao_id and telemovel_canonico = tel;
    if found then
      -- O telemóvel é de outra ficha: o pedido fica lá, e a gestão decide.
      perform privado.movimento(outro, 'pedido', 'pessoa', jsonb_build_object('pedido', d,
        'contactos', jsonb_build_object('email', p.email), 'outra_ficha', true));
    else
      insert into public.interessados (id, organizacao_id, nome, email, telemovel, acompanhante, entrada, mais_cedo,
        duracao, procura, orcamento, casas, ocupacao, mensagem, canal, ligacao_id, origem, consentimento_em,
        consentimento_texto, consentimento_canais, token_de_saida, conservar_ate)
      values ('it-' || substr(privado.ligacao_ao_acaso(), 1, 10), p.organizacao_id, d ->> 'nome', p.email,
        d ->> 'telemovel', d -> 'acompanhante', (d ->> 'entrada')::date, coalesce((d ->> 'mais_cedo')::boolean, false),
        d ->> 'duracao', d ->> 'procura', (d ->> 'orcamento')::numeric,
        coalesce((select array_agg(x) from jsonb_array_elements_text(d -> 'casas') x), '{}'),
        d ->> 'ocupacao', d ->> 'mensagem', coalesce(d ->> 'canal', 'outro'), p.ligacao_id, 'formulario',
        case when quer then now() end,
        case when quer then privado.frase_do_consentimento(gestora ->> 'denominacao', canais) end,
        case when quer then canais else '{}' end, privado.ligacao_ao_acaso(), privado.prazo_do_interessado(quer))
      returning * into i;
      perform privado.movimento(i, 'pedido', 'pessoa', jsonb_build_object('pedido', d));
    end if;
  end if;
  if quer then
    -- Quem consente outra vez, confirmado pelo email, sai da lista de não contactar.
    delete from public.nao_contactar n where n.organizacao_id = p.organizacao_id
      and n.resumo in (privado.resumo_do_contacto(p.organizacao_id, lower(p.email)),
        privado.resumo_do_contacto(p.organizacao_id, coalesce(tel, '')));
  end if;
  update public.pedidos_por_confirmar set confirmado_em = now() where id = p.id;
  return jsonb_build_object('estado', 'confirmado', 'gestora', gestora ->> 'marca');
end $$;
revoke all on function public.confirmar_interesse(text) from public;
grant execute on function public.confirmar_interesse(text) to anon, authenticated;

-- A escrita da gestão. Todas conferem que quem chama gere a organização, e as que mudam a ficha a versão que a folha
-- abriu.
create function privado.interessado_da_gestao(qual text, versao_aberta integer)
returns public.interessados language plpgsql volatile security definer set search_path = ''
as $$
declare
  i public.interessados;
begin
  if (select auth.uid()) is null then raise exception 'Entre na sua conta.' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('interessado:' || coalesce(qual, ''), 0));
  select * into i from public.interessados where id = qual for update;
  if not found then raise exception 'Este interessado já não existe.' using errcode = 'P0001'; end if;
  if not privado.gere_os_interessados(i.organizacao_id) then
    raise exception 'Só a gestão da organização mexe nos interessados.' using errcode = 'P0001';
  end if;
  if versao_aberta is not null and versao_aberta <> i.versao then
    raise exception 'Este interessado mudou entretanto noutro sítio. Feche e abra outra vez para ver como está.'
      using errcode = 'P0001';
  end if;
  return i;
end $$;
revoke all on function privado.interessado_da_gestao(text, integer) from public, anon, authenticated;

-- Criar ou mudar um interessado à mão. Num novo, a versão aberta é 0 e o id é o que a folha fixou ao abrir: gravar
-- outra vez o mesmo não duplica.
create function public.gravar_interessado(i jsonb)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  qual text := i ->> 'id';
  versao_aberta integer := coalesce((i ->> 'versao')::integer, 0);
  org text := i ->> 'organizacao_id';
  existente public.interessados;
  p jsonb;
  tel text;
  canal_dito text := i ->> 'canal';
begin
  if (select auth.uid()) is null then raise exception 'Entre na sua conta.' using errcode = 'P0001'; end if;
  if versao_aberta = 0 then
    if qual is null or qual !~ '^it-[a-km-np-z2-9]{10}$' then
      raise exception 'Este interessado não tem um id que a app reconheça.' using errcode = 'P0001';
    end if;
    if not privado.gere_os_interessados(org) then
      raise exception 'Só a gestão da organização mexe nos interessados.' using errcode = 'P0001';
    end if;
    perform pg_advisory_xact_lock(hashtextextended('interessado:' || qual, 0));
    select * into existente from public.interessados where id = qual;
    if found then
      if existente.nome = btrim(i ->> 'nome') then return jsonb_build_object('id', qual, 'versao', existente.versao); end if;
      raise exception 'Este interessado já foi registado. Feche e abra outra vez para ver como está.'
        using errcode = 'P0001';
    end if;
  else
    existente := privado.interessado_da_gestao(qual, versao_aberta);
    org := existente.organizacao_id;
  end if;
  p := privado.pedido_arrumado(org, i, false);
  if canal_dito is null or canal_dito not in ('idealista', 'olx', 'uniplaces', 'spotahome', 'facebook', 'instagram',
    'whatsapp', 'telefone', 'recomendacao', 'site', 'outro') then
    raise exception 'Diga por onde chegou.' using errcode = 'P0001';
  end if;
  tel := privado.telemovel_canonico(p ->> 'telemovel');
  perform pg_advisory_xact_lock(hashtextextended('interessados:' || org, 0));
  if exists (select 1 from public.interessados x where x.organizacao_id = org and x.id <> qual
      and x.email = p ->> 'email') then
    raise exception 'Já há um interessado com este email.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.interessados x where x.organizacao_id = org and x.id <> qual
      and x.telemovel_canonico = tel) then
    raise exception 'Já há um interessado com este telemóvel.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.nao_contactar n where n.organizacao_id = org
      and n.resumo in (privado.resumo_do_contacto(org, coalesce(p ->> 'email', '')),
        privado.resumo_do_contacto(org, coalesce(tel, '')))) then
    raise exception 'Esta pessoa pediu para não ser contactada. Só um pedido dela pelo formulário a traz de volta.'
      using errcode = 'P0001';
  end if;
  if versao_aberta = 0 then
    if coalesce((i ->> 'pediu_contacto')::boolean, false) is false then
      raise exception 'Confirme que a pessoa pediu para ser contactada.' using errcode = 'P0001';
    end if;
    insert into public.interessados (id, organizacao_id, nome, email, telemovel, acompanhante, entrada, mais_cedo,
      duracao, procura, orcamento, casas, ocupacao, mensagem, canal, origem, token_de_saida, conservar_ate)
    values (qual, org, p ->> 'nome', p ->> 'email', p ->> 'telemovel', p -> 'acompanhante', (p ->> 'entrada')::date,
      coalesce((p ->> 'mais_cedo')::boolean, false), p ->> 'duracao', p ->> 'procura', (p ->> 'orcamento')::numeric,
      coalesce((select array_agg(x) from jsonb_array_elements_text(p -> 'casas') x), '{}'), p ->> 'ocupacao',
      p ->> 'mensagem', canal_dito, 'gestao', privado.ligacao_ao_acaso(), privado.prazo_do_interessado(false))
    returning * into existente;
    perform privado.movimento(existente, 'dados', 'gestao', jsonb_build_object('registado', true));
  else
    update public.interessados set nome = p ->> 'nome', email = p ->> 'email', telemovel = p ->> 'telemovel',
      acompanhante = p -> 'acompanhante', entrada = (p ->> 'entrada')::date,
      mais_cedo = coalesce((p ->> 'mais_cedo')::boolean, false), duracao = p ->> 'duracao', procura = p ->> 'procura',
      orcamento = (p ->> 'orcamento')::numeric,
      casas = coalesce((select array_agg(x) from jsonb_array_elements_text(p -> 'casas') x), '{}'),
      ocupacao = p ->> 'ocupacao', mensagem = p ->> 'mensagem', canal = canal_dito, versao = versao + 1
    where id = qual returning * into existente;
    perform privado.movimento(existente, 'dados', 'gestao', '{}'::jsonb);
  end if;
  return jsonb_build_object('id', existente.id, 'versao', existente.versao);
end $$;
revoke all on function public.gravar_interessado(jsonb) from public, anon;
grant execute on function public.gravar_interessado(jsonb) to authenticated;

-- "Usar estes dados": o nome, o email ou o telemóvel que vieram num pedido passam para a ficha.
create function public.usar_dados_do_pedido(qual text, versao_aberta integer, movimento text)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  i public.interessados := privado.interessado_da_gestao(qual, versao_aberta);
  m public.movimentos_de_interessados;
  c jsonb;
begin
  select * into m from public.movimentos_de_interessados where id = movimento and interessado_id = i.id and tipo = 'pedido';
  if not found then raise exception 'Este pedido já não existe.' using errcode = 'P0001'; end if;
  c := coalesce(m.dados -> 'contactos', '{}');
  if c ? 'email' and exists (select 1 from public.interessados x where x.organizacao_id = i.organizacao_id
      and x.id <> i.id and x.email = lower(c ->> 'email')) then
    raise exception 'Este email é de outro interessado.' using errcode = 'P0001';
  end if;
  if c ? 'telemovel' and exists (select 1 from public.interessados x where x.organizacao_id = i.organizacao_id
      and x.id <> i.id and x.telemovel_canonico = privado.telemovel_canonico(c ->> 'telemovel')) then
    raise exception 'Este telemóvel é de outro interessado.' using errcode = 'P0001';
  end if;
  update public.interessados set nome = coalesce(c ->> 'nome', nome), email = coalesce(c ->> 'email', email),
    telemovel = coalesce(c ->> 'telemovel', telemovel), versao = versao + 1
  where id = i.id returning * into i;
  perform privado.movimento(i, 'dados', 'gestao', jsonb_build_object('do_pedido', movimento, 'contactos', c));
  return jsonb_build_object('id', i.id, 'versao', i.versao);
end $$;
revoke all on function public.usar_dados_do_pedido(text, integer, text) from public, anon;
grant execute on function public.usar_dados_do_pedido(text, integer, text) to authenticated;

-- Um envio, um contacto, uma nota ou um "Avisei". O id é o que a app fixou: repetido, não duplica. O primeiro envio
-- ou contacto passa um Novo a Em contacto; um gesto da pessoa estica o prazo de conservação.
create function public.registar_movimento(m jsonb)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  i public.interessados := privado.interessado_da_gestao(m ->> 'interessado_id', null);
  tipo text := m ->> 'tipo';
  de_quem text := coalesce(m ->> 'de_quem', 'gestao');
  qual text := m ->> 'id';
  dados jsonb := coalesce(m -> 'dados', '{}');
begin
  if tipo not in ('envio', 'contacto', 'nota', 'aviso') then
    raise exception 'Este movimento não se regista assim.' using errcode = 'P0001';
  end if;
  if de_quem not in ('gestao', 'pessoa') or (tipo in ('envio', 'aviso') and de_quem <> 'gestao') then
    raise exception 'Diga de quem partiu.' using errcode = 'P0001';
  end if;
  if qual is null or qual !~ '^mi-[a-km-np-z2-9]{10}$' then
    raise exception 'Este movimento não tem um id que a app reconheça.' using errcode = 'P0001';
  end if;
  if jsonb_typeof(dados) <> 'object' or pg_column_size(dados) > 8000 then
    raise exception 'O movimento não se lê.' using errcode = 'P0001';
  end if;
  if char_length(dados ->> 'nota') > 1000 then
    raise exception 'A nota passa dos 1 000 caracteres.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.movimentos_de_interessados where id = qual) then
    return jsonb_build_object('id', i.id, 'versao', i.versao);
  end if;
  perform privado.movimento(i, tipo, de_quem, dados, qual);
  update public.interessados set
    estado = case when estado = 'novo' and tipo in ('envio', 'contacto') then 'contacto' else estado end,
    conservar_ate = case when de_quem = 'pessoa' and estado not in ('desistiu')
      then greatest(conservar_ate, privado.prazo_do_interessado(consentimento_em is not null)) else conservar_ate end,
    versao = versao + 1
  where id = i.id returning * into i;
  return jsonb_build_object('id', i.id, 'versao', i.versao);
end $$;
revoke all on function public.registar_movimento(jsonb) from public, anon;
grant execute on function public.registar_movimento(jsonb) to authenticated;

-- Marcar uma visita, e dizer como correu.
create function public.marcar_visita(qual text, versao_aberta integer, quando text, casa text, unidade text)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  i public.interessados := privado.interessado_da_gestao(qual, versao_aberta);
  dia_e_hora timestamp;
begin
  if coalesce(quando, '') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$' then
    raise exception 'Diga o dia e a hora da visita.' using errcode = 'P0001';
  end if;
  begin dia_e_hora := quando::timestamp;
  exception when others then raise exception 'Este dia não existe.' using errcode = 'P0001'; end;
  if not exists (select 1 from public.casas c where c.id = casa and c.organizacao_id = i.organizacao_id) then
    raise exception 'Escolha a casa da visita.' using errcode = 'P0001';
  end if;
  if unidade is not null and not exists (select 1 from public.unidades u where u.id = unidade and u.casa_id = casa) then
    raise exception 'Este quarto não é desta casa.' using errcode = 'P0001';
  end if;
  update public.interessados set estado = 'visita', visita_em = dia_e_hora at time zone 'Europe/Lisbon',
    visita_casa_id = casa, visita_unidade_id = unidade, versao = versao + 1
  where id = i.id returning * into i;
  perform privado.movimento(i, 'visita', 'gestao',
    jsonb_strip_nulls(jsonb_build_object('quando', quando, 'casa', casa, 'unidade', unidade)));
  return jsonb_build_object('id', i.id, 'versao', i.versao);
end $$;
revoke all on function public.marcar_visita(text, integer, text, text, text) from public, anon;
grant execute on function public.marcar_visita(text, integer, text, text, text) to authenticated;

create function public.resultado_da_visita(qual text, versao_aberta integer, resultado text, nota text)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  i public.interessados := privado.interessado_da_gestao(qual, versao_aberta);
begin
  if i.estado <> 'visita' then raise exception 'Este interessado não tem uma visita marcada.' using errcode = 'P0001'; end if;
  if resultado not in ('feita', 'faltou', 'desmarcada') then
    raise exception 'Diga como correu a visita.' using errcode = 'P0001';
  end if;
  if char_length(nota) > 1000 then raise exception 'A nota passa dos 1 000 caracteres.' using errcode = 'P0001'; end if;
  perform privado.movimento(i, 'resultado', case when resultado = 'feita' then 'pessoa' else 'gestao' end,
    jsonb_strip_nulls(jsonb_build_object('resultado', resultado, 'nota', nullif(btrim(coalesce(nota, '')), ''),
      'quando', to_char(i.visita_em at time zone 'Europe/Lisbon', 'YYYY-MM-DD"T"HH24:MI'), 'casa', i.visita_casa_id,
      'unidade', i.visita_unidade_id)));
  update public.interessados set estado = 'contacto', visita_em = null, visita_casa_id = null, visita_unidade_id = null,
    conservar_ate = case when resultado = 'feita'
      then greatest(conservar_ate, privado.prazo_do_interessado(consentimento_em is not null)) else conservar_ate end,
    versao = versao + 1
  where id = i.id returning * into i;
  return jsonb_build_object('id', i.id, 'versao', i.versao);
end $$;
revoke all on function public.resultado_da_visita(text, integer, text, text) from public, anon;
grant execute on function public.resultado_da_visita(text, integer, text, text) to authenticated;

-- Mudar o estado à mão: Novo, Em contacto, Desistiu ou Não seguimos (a visita e a proposta têm as suas funções).
-- Quem desistiu fica 30 dias.
create function public.mudar_estado_do_interessado(qual text, versao_aberta integer, estado_novo text, motivo_dito text,
  nota text)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  i public.interessados := privado.interessado_da_gestao(qual, versao_aberta);
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
begin
  if estado_novo not in ('novo', 'contacto', 'desistiu', 'nao_seguimos') then
    raise exception 'Este estado não se escolhe assim.' using errcode = 'P0001';
  end if;
  if estado_novo = 'desistiu' and coalesce(motivo_dito, '') not in ('preco', 'datas', 'localizacao', 'outro_sitio',
    'sem_resposta', 'outro') then
    raise exception 'Diga porque desistiu.' using errcode = 'P0001';
  end if;
  if estado_novo = 'nao_seguimos' and coalesce(motivo_dito, '') not in ('orcamento', 'datas', 'tipo', 'sem_quarto',
    'outro') then
    raise exception 'Diga porque não seguiram.' using errcode = 'P0001';
  end if;
  if char_length(nota) > 1000 then raise exception 'A nota passa dos 1 000 caracteres.' using errcode = 'P0001'; end if;
  update public.interessados set estado = estado_novo,
    motivo = case when estado_novo in ('desistiu', 'nao_seguimos') then motivo_dito end,
    nota_do_estado = nullif(btrim(coalesce(nota, '')), ''),
    visita_em = null, visita_casa_id = null, visita_unidade_id = null, resposta_ate = null,
    conservar_ate = case when estado_novo = 'desistiu' then least(conservar_ate, hoje + 30) else conservar_ate end,
    versao = versao + 1
  where id = i.id returning * into i;
  perform privado.movimento(i, 'estado', 'gestao', jsonb_strip_nulls(jsonb_build_object('estado', estado_novo,
    'motivo', i.motivo, 'nota', i.nota_do_estado)));
  return jsonb_build_object('id', i.id, 'versao', i.versao);
end $$;
revoke all on function public.mudar_estado_do_interessado(text, integer, text, text, text) from public, anon;
grant execute on function public.mudar_estado_do_interessado(text, integer, text, text, text) to authenticated;

-- "Preparar contrato": o rascunho fica a saber de que interessado veio, e o interessado passa a Proposta. Sem email,
-- fica com o do titular.
create function public.ligar_rascunho_ao_interessado(qual text, rascunho text, email_do_titular text,
  resposta_ate_dita text)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  i public.interessados := privado.interessado_da_gestao(qual, null);
  r public.rascunhos;
  ate date;
begin
  select * into r from public.rascunhos where id = rascunho and organizacao_id = i.organizacao_id for update;
  if not found then raise exception 'Este contrato em preparação já não existe.' using errcode = 'P0001'; end if;
  if nullif(resposta_ate_dita, '') is not null then
    begin ate := resposta_ate_dita::date;
    exception when others then raise exception 'Este dia não existe.' using errcode = 'P0001'; end;
  end if;
  update public.rascunhos set interessado_id = i.id where id = r.id;
  update public.interessados set estado = 'proposta', resposta_ate = ate, visita_em = null, visita_casa_id = null,
    visita_unidade_id = null,
    email = case when email is null and privado.email_valido(lower(email_do_titular))
      and not exists (select 1 from public.interessados x where x.organizacao_id = i.organizacao_id
        and x.email = lower(email_do_titular)) then lower(email_do_titular) else email end,
    versao = versao + 1
  where id = i.id returning * into i;
  perform privado.movimento(i, 'estado', 'gestao', jsonb_build_object('estado', 'proposta', 'rascunho', r.id,
    'unidade', r.unidade_id));
  return jsonb_build_object('id', i.id, 'versao', i.versao);
end $$;
revoke all on function public.ligar_rascunho_ao_interessado(text, text, text, text) from public, anon;
grant execute on function public.ligar_rascunho_ao_interessado(text, text, text, text) to authenticated;

-- As ligações do formulário: criar, mudar o nome, o canal ou a casa, desligar e ligar, e trocar a chave (a antiga
-- deixa de abrir).
create function public.gravar_ligacao_de_interesse(l jsonb)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  qual text := l ->> 'id';
  versao_aberta integer := coalesce((l ->> 'versao')::integer, 0);
  org text := l ->> 'organizacao_id';
  existente public.ligacoes_de_interesse;
  nome_dito text := btrim(coalesce(l ->> 'nome', ''));
  canal_dito text := nullif(l ->> 'canal', '');
  casa_dita text := nullif(l ->> 'casa_id', '');
begin
  if (select auth.uid()) is null then raise exception 'Entre na sua conta.' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('ligacao:' || coalesce(qual, ''), 0));
  select * into existente from public.ligacoes_de_interesse where id = qual for update;
  if found then
    org := existente.organizacao_id;
    if versao_aberta = 0 then
      if existente.nome = nome_dito then return jsonb_build_object('id', qual, 'versao', existente.versao); end if;
      raise exception 'Esta ligação já foi feita. Feche e abra outra vez para ver como está.' using errcode = 'P0001';
    end if;
    if versao_aberta <> existente.versao then
      raise exception 'Esta ligação mudou entretanto noutro sítio. Feche e abra outra vez para ver como está.'
        using errcode = 'P0001';
    end if;
  elsif versao_aberta <> 0 then
    raise exception 'Esta ligação já não existe.' using errcode = 'P0001';
  elsif qual is null or qual !~ '^li-[a-km-np-z2-9]{8}$' then
    raise exception 'Esta ligação não tem um id que a app reconheça.' using errcode = 'P0001';
  end if;
  if not privado.gere_os_interessados(org) then
    raise exception 'Só a gestão da organização mexe no formulário.' using errcode = 'P0001';
  end if;
  if nome_dito = '' then raise exception 'Dê um nome à ligação.' using errcode = 'P0001'; end if;
  if char_length(nome_dito) > 120 then raise exception 'O nome passa dos 120 caracteres.' using errcode = 'P0001'; end if;
  if canal_dito is not null and canal_dito not in ('idealista', 'olx', 'uniplaces', 'spotahome', 'facebook', 'instagram',
    'whatsapp', 'telefone', 'recomendacao', 'site', 'outro') then
    raise exception 'O canal não se lê.' using errcode = 'P0001';
  end if;
  if casa_dita is not null and not exists (select 1 from public.casas c where c.id = casa_dita and c.organizacao_id = org) then
    raise exception 'Esta casa já não existe.' using errcode = 'P0001';
  end if;
  if existente.id is null then
    insert into public.ligacoes_de_interesse (id, organizacao_id, chave, nome, canal, casa_id)
    values (qual, org, privado.ligacao_ao_acaso(), nome_dito, canal_dito, casa_dita) returning * into existente;
  else
    update public.ligacoes_de_interesse set nome = nome_dito, canal = canal_dito, casa_id = casa_dita,
      desligada_em = case when coalesce((l ->> 'desligada')::boolean, desligada_em is not null)
        then coalesce(desligada_em, now()) end,
      chave = case when coalesce((l ->> 'chave_nova')::boolean, false) then privado.ligacao_ao_acaso() else chave end,
      versao = versao + 1
    where id = qual returning * into existente;
  end if;
  return jsonb_build_object('id', existente.id, 'versao', existente.versao, 'chave', existente.chave);
end $$;
revoke all on function public.gravar_ligacao_de_interesse(jsonb) from public, anon;
grant execute on function public.gravar_ligacao_de_interesse(jsonb) to authenticated;

-- As entradas recusadas nas últimas 24 horas, por ligação, sem dados pessoais.
create function public.recusas_do_formulario(organizacao text)
returns table (ligacao_id text, recusas bigint) language sql stable security definer set search_path = ''
as $$
  select e.ligacao_id, count(*) from public.entradas_do_formulario e
  where e.organizacao_id = organizacao and privado.gere_os_interessados(organizacao)
    and e.recusa in ('armadilha', 'tempo', 'limite') and e.quando > now() - interval '24 hours'
  group by e.ligacao_id;
$$;
revoke all on function public.recusas_do_formulario(text) from public, anon;
grant execute on function public.recusas_do_formulario(text) to authenticated;

-- Apagar: a pessoa pela ligação das mensagens, a gestão à mão, e a base de madrugada, pelos prazos.

-- O que a página de saída mostra antes de se carregar no botão.
create function public.interessado_para_sair(token text)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('nome', split_part(i.nome, ' ', 1),
    'gestora', coalesce(privado.gestora_do_formulario(i.organizacao_id) ->> 'marca', ''))
  from public.interessados i where i.token_de_saida = token and char_length(token) = 24;
$$;
revoke all on function public.interessado_para_sair(text) from public;
grant execute on function public.interessado_para_sair(text) to anon, authenticated;

-- Apaga um interessado e o histórico, e, quando pediu para não ser contactado, guarda o resumo dos contactos.
create function privado.apagar_o_interessado(i public.interessados, nao_contactar boolean)
returns void language plpgsql volatile security definer set search_path = ''
as $$
begin
  if nao_contactar then
    insert into public.nao_contactar (organizacao_id, resumo)
    select i.organizacao_id, privado.resumo_do_contacto(i.organizacao_id, x)
    from unnest(array[i.email, i.telemovel_canonico]) x where x is not null
    on conflict do nothing;
  end if;
  delete from public.interessados where id = i.id;
end $$;
revoke all on function privado.apagar_o_interessado(public.interessados, boolean) from public, anon, authenticated;

create function public.sair_do_interesse(token text)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  i public.interessados;
begin
  select * into i from public.interessados where token_de_saida = token and char_length(token) = 24 for update;
  if not found then return jsonb_build_object('estado', 'nao_existe'); end if;
  perform privado.apagar_o_interessado(i, true);
  return jsonb_build_object('estado', 'saiu',
    'gestora', coalesce(privado.gestora_do_formulario(i.organizacao_id) ->> 'marca', ''));
end $$;
revoke all on function public.sair_do_interesse(text) from public;
grant execute on function public.sair_do_interesse(text) to anon, authenticated;

create function public.apagar_interessado(qual text, versao_aberta integer, nao_contactar boolean)
returns void language plpgsql volatile security definer set search_path = ''
as $$
begin
  perform privado.apagar_o_interessado(privado.interessado_da_gestao(qual, versao_aberta), coalesce(nao_contactar, false));
end $$;
revoke all on function public.apagar_interessado(text, integer, boolean) from public, anon;
grant execute on function public.apagar_interessado(text, integer, boolean) to authenticated;

-- De madrugada: os interessados cujo prazo passou, quem ficou com um quarto há mais de 30 dias de o contrato
-- começar, os pedidos por confirmar com mais de sete dias e as entradas do formulário com mais de dois.
create function privado.apagar_interessados_fora_de_prazo()
returns void language plpgsql volatile security definer set search_path = ''
as $$
declare
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
begin
  delete from public.interessados i where i.conservar_ate < hoje
    or exists (select 1 from privado.contrato_do_interessado(i) c where c.inicio + 30 < hoje);
  delete from public.pedidos_por_confirmar where criado_em < now() - interval '7 days';
  delete from public.entradas_do_formulario where quando < now() - interval '2 days';
end $$;
revoke all on function privado.apagar_interessados_fora_de_prazo() from public, anon, authenticated;

select cron.schedule('hooses-apagar-interessados', '41 3 * * *', 'select privado.apagar_interessados_fora_de_prazo()');
