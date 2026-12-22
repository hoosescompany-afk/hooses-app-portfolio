-- A entidade gestora de cada organização: o que os contratos de casa inteira e o regulamento
-- escrevem da empresa que gere as casas (o nome comercial, a firma, o NIPC, a sede, o email e o
-- telefone) e o nome de quem fala pela gestão aos residentes. Até aqui eram os da Hooses, Lda.,
-- do exemplo da app, em todas as organizações.

create table public.entidades_gestoras (
  organizacao_id text primary key references public.organizacoes (id) on delete cascade,
  -- O nome comercial, como abre o regulamento: "Hooses".
  marca text check (char_length(btrim(marca)) between 1 and 80),
  -- A firma, como está no registo: "Hooses, Lda.".
  denominacao text check (char_length(btrim(denominacao)) between 1 and 200),
  -- O número de pessoa colectiva, em três grupos: "516 482 739".
  nipc text check (nipc ~ '^[0-9]{3} [0-9]{3} [0-9]{3}$'),
  -- A sede, com o código postal.
  sede text check (char_length(btrim(sede)) between 1 and 300),
  email text check (char_length(email) <= 200 and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]{2,}$'),
  telefone text check (char_length(btrim(telefone)) between 1 and 40),
  -- Quem fala pela gestão no grupo da casa e nas conversas à parte.
  contacto text check (char_length(btrim(contacto)) between 1 and 120),
  mudado_em timestamptz not null default now(),
  mudado_por uuid default auth.uid() references auth.users (id) on delete set null
);
create index entidades_gestoras_mudado_por on public.entidades_gestoras (mudado_por);

alter table public.entidades_gestoras enable row level security;

-- Lê-a a gestão e quem mora numa casa da organização (o contrato e o regulamento dele
-- escrevem-na, e o grupo da casa diz quem fala pela gestão). Escreve-a a gestão.
create policy "A gestão e a casa lêem a gestora"
  on public.entidades_gestoras for select to authenticated
  using (
    organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin())
    or organizacao_id in (select privado.organizacoes_onde_moro())
  );
create policy "A gestão cria a gestora"
  on public.entidades_gestoras for insert to authenticated
  with check (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));
create policy "A gestão muda a gestora"
  on public.entidades_gestoras for update to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()))
  with check (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));
create policy "A gestão apaga a gestora"
  on public.entidades_gestoras for delete to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));

alter publication supabase_realtime add table public.entidades_gestoras;

-- As organizações que já existem começam com o nome comercial e com quem fala pela gestão, como
-- as novas (abaixo); o resto fica por preencher, nas Definições.
insert into public.entidades_gestoras (organizacao_id, marca, contacto)
select o.id, left(btrim(o.nome), 80),
  (select left(btrim(m.nome), 120) from public.membros m where m.organizacao_id = o.id and btrim(m.nome) <> ''
   order by m.nome limit 1)
from public.organizacoes o
where not o.demonstracao and btrim(o.nome) <> ''
on conflict (organizacao_id) do nothing;

-- Uma conta da gestão cria a sua organização e, com ela, a gestora: o nome comercial é o da
-- organização, e quem fala pela gestão é quem criou a conta.
create or replace function privado.ao_criar_utilizador()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  registo jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  nome_da_pessoa text := left(coalesce(nullif(btrim(registo ->> 'nome'), ''), split_part(new.email, '@', 1)), 120);
  nome_da_organizacao text;
  nova text;
  convite public.convites;
begin
  if registo ->> 'tipo' = 'gestao' then
    nome_da_organizacao := left(coalesce(nullif(btrim(registo ->> 'organizacao'), ''), nome_da_pessoa), 120);
    insert into public.organizacoes (nome, criada_por)
    values (nome_da_organizacao, new.id)
    returning id into nova;
    insert into public.membros (organizacao_id, user_id, papel, nome)
    values (nova, new.id, case when registo ->> 'papel' = 'gestor' then 'gestor' else 'proprietario' end, nome_da_pessoa);
    insert into public.entidades_gestoras (organizacao_id, marca, contacto, mudado_por)
    values (nova, nullif(left(btrim(nome_da_organizacao), 80), ''), nullif(btrim(nome_da_pessoa), ''), new.id);
  elsif registo ->> 'tipo' = 'inquilino' then
    select * into convite from public.convites c
    where c.token = registo ->> 'convite'
      and c.preenchido_em is not null
      and c.user_id is null
      and lower(btrim(c.dados ->> 'email')) = lower(new.email)
    for update;
    if not found then
      raise exception 'Este convite não aceita uma conta nova.' using errcode = 'P0001';
    end if;
    update public.convites c set user_id = new.id where c.token = convite.token;
    if convite.inquilino_id is not null then
      update public.inquilinos i set user_id = new.id
      where i.id = convite.inquilino_id and i.organizacao_id = convite.organizacao_id and i.user_id is null;
    end if;
  end if;
  return new;
end;
$$;

-- A ligação pública do regulamento manda também o que ele escreve da gestora.
create or replace function public.regulamento_da_casa(chave text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'casa', jsonb_build_object(
      'id', c.id, 'nome', c.nome, 'morada', c.morada, 'codigo_postal', c.codigo_postal,
      'localidade', c.localidade, 'concelho', c.concelho, 'distrito', c.distrito, 'tipologia', c.tipologia,
      'regime', c.regime, 'chave_do_regulamento', c.chave_do_regulamento, 'regras', c.regras
    ),
    'zonas', coalesce((
      select jsonb_agg(to_jsonb(z) - 'organizacao_id' order by z.ordem, z.id)
      from public.zonas z where z.casa_id = c.id
    ), '[]'::jsonb),
    'modelo', (
      select jsonb_build_object(
        'lugar', m.lugar, 'versao', m.versao, 'ficheiro', m.ficheiro, 'formato', m.formato,
        'carregado_em', m.carregado_em, 'caracteres', m.caracteres, 'texto', m.texto
      )
      from public.modelos_em_uso e
      join public.modelos_proprios m
        on m.organizacao_id = e.organizacao_id and m.lugar = e.lugar and m.versao = e.versao
      where e.organizacao_id = c.organizacao_id
        and e.lugar = case when c.regime = 'inteira' then 'regulamento-casa' else 'regulamento-quarto' end
    ),
    'recheio', (
      select jsonb_build_object('recheio', r.recheio, 'tarifario', r.tarifario)
      from public.recheios r where r.organizacao_id = c.organizacao_id
    ),
    'gestora', (
      select jsonb_build_object('marca', g.marca, 'denominacao', g.denominacao, 'email', g.email, 'telefone', g.telefone)
      from public.entidades_gestoras g where g.organizacao_id = c.organizacao_id
    )
  )
  from public.casas c
  where c.chave_do_regulamento = chave;
$$;

-- O formulário do convite nomeia a gestora na autorização do tratamento dos dados, e dá o email
-- dela para os corrigir.
create or replace function public.convite_por_token(chave_do_convite text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'convite', jsonb_build_object(
      'token', c.token, 'nome', c.nome, 'email', c.email, 'criado_em', c.criado_em, 'aberto_em', c.aberto_em,
      'preenchido_em', c.preenchido_em, 'dados', c.dados, 'tem_conta', c.user_id is not null
    ),
    'rascunho', jsonb_build_object(
      'id', r.id, 'unidade_id', r.unidade_id, 'inicio', r.inicio, 'duracao_meses', r.duracao_meses, 'fim', r.fim,
      'renda_habitacional', r.renda_habitacional, 'provisao_de_consumos', r.provisao_de_consumos,
      'taxa_de_servicos', r.taxa_de_servicos, 'caucao', r.caucao, 'criado_em', r.criado_em, 'gerado_em', r.gerado_em,
      'enviado_para_assinatura_em', r.enviado_para_assinatura_em, 'assinado_em', r.assinado_em,
      'titulares', (select count(*) from public.convites x where x.rascunho_id = r.id),
      'preenchidos', (select count(*) from public.convites x where x.rascunho_id = r.id and x.preenchido_em is not null)
    ),
    'unidade', jsonb_build_object('nome', u.nome, 'tipo', u.tipo),
    'casa', jsonb_build_object(
      'nome', ca.nome, 'morada', ca.morada, 'localidade', ca.localidade, 'tipologia', ca.tipologia,
      'regime', ca.regime, 'conta_iban', ca.conta_iban, 'conta_titular', ca.conta_titular
    ),
    'gestora', (
      select jsonb_build_object('marca', g.marca, 'denominacao', g.denominacao, 'email', g.email)
      from public.entidades_gestoras g where g.organizacao_id = c.organizacao_id
    )
  )
  from public.convites c
  join public.rascunhos r on r.id = c.rascunho_id
  join public.unidades u on u.id = r.unidade_id
  join public.casas ca on ca.id = u.casa_id
  where c.token = chave_do_convite;
$$;
