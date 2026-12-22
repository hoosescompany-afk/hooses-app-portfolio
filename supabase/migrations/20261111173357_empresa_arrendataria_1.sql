-- A empresa arrendatária e o residente que ela indica, fase 1 (caderno docs/cadernos/2026-11-11-empresa-arrendataria.md).
--
-- Um contrato pode ter uma arrendatária que é uma empresa: é ela que assina, paga e recebe os recibos em seu nome. Os
-- titulares do contrato continuam a ser quem mora (num contrato com empresa, os residentes), e por isso tudo o que é do
-- residente — a conta, as regras de leitura, o grupo, as reservas, os códigos — não muda.
--
-- A empresa é um registo da organização, que serve vários contratos. Preenche os seus dados por uma ligação sem conta
-- (decisão 4), como o convite: empresa_por_token, abrir_empresa e preencher_empresa, públicas, que só dão e escrevem o
-- que o formulário mostra. A gestão cria-a, muda-a e faz uma ligação nova pela API, com as regras de sempre.
--
-- Nada aqui apaga: o gravar_rascunho (que apaga os convites que saem) fica como está, e embrulha-se numa função nova
-- que grava também a empresa, como o gravar_casas_com_consumos.

create table public.empresas (
  id text primary key check (id ~ '^em-[abcdefghijkmnpqrstuvwxyz23456789]{8}$'),
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  firma text not null check (firma = btrim(firma) and char_length(firma) between 1 and 200),
  nipc text check (nipc ~ '^[0-9]{9}$'),
  sede text check (sede = btrim(sede) and char_length(sede) between 1 and 300),
  codigo_postal text check (codigo_postal ~ '^[0-9]{4}-[0-9]{3}$'),
  localidade text check (localidade = btrim(localidade) and char_length(localidade) between 1 and 120),
  certidao_permanente text check (char_length(certidao_permanente) between 1 and 40),
  -- Quem a representa na assinatura: [{ nome, qualidade, documento: { tipo, numero, validade } }].
  representantes jsonb not null default '[]'::jsonb
    check (jsonb_typeof(representantes) = 'array' and jsonb_array_length(representantes) <= 4),
  -- Quem trata do arrendamento, e o contacto para a renda: é a quem se escreve sobre pagamentos.
  contacto_nome text check (contacto_nome = btrim(contacto_nome) and char_length(contacto_nome) between 1 and 120),
  email text check (char_length(email) between 3 and 254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  telefone text check (char_length(telefone) between 1 and 40),
  -- Uma sociedade tem sempre contabilidade organizada, e retém 25 % da renda (art. 101.º do CIRS). Usa-se na fase 3.
  retem_na_fonte boolean not null default true,
  -- A ligação: o token, longo e ao acaso, e as datas dela, "AAAA-MM-DDTHH:MM", como as dos convites.
  token text unique check (char_length(token) >= 16),
  ligacao_feita_em text,
  aberta_em text,
  preenchida_em text,
  consentimento_em text,
  criada_em text not null,
  unique (id, organizacao_id),
  unique (organizacao_id, nipc)
);
alter table public.empresas enable row level security;

comment on table public.empresas is
  'As empresas que arrendam (caderno 2026-11-11-empresa-arrendataria.md): a arrendatária de um contrato cujos titulares são os residentes que ela indica.';

create index empresas_organizacao on public.empresas (organizacao_id);

create policy "A gestão da organização lê e escreve as empresas"
  on public.empresas for all to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()))
  with check (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));

revoke all on table public.empresas from anon;

alter publication supabase_realtime add table public.empresas;

-- --- A empresa no rascunho e no contrato -----------------------------------------------------------

alter table public.rascunhos add column empresa_id text;
alter table public.rascunhos add constraint rascunhos_empresa_id_organizacao_id_fkey
  foreign key (empresa_id, organizacao_id) references public.empresas (id, organizacao_id);
create index rascunhos_empresa on public.rascunhos (empresa_id) where empresa_id is not null;

alter table public.contratos add column empresa_id text;
alter table public.contratos add constraint contratos_empresa_id_organizacao_id_fkey
  foreign key (empresa_id, organizacao_id) references public.empresas (id, organizacao_id);
create index contratos_empresa on public.contratos (empresa_id) where empresa_id is not null;

-- Os contratos escrevem-se com a lista das colunas que a gestão pode pôr (a API não os muda): a nova junta-se.
grant insert (empresa_id) on public.contratos to authenticated;

comment on column public.contratos.empresa_id is
  'A empresa arrendatária, quando é uma empresa que arrenda: os titulares são então os residentes que ela indica.';

-- O contrato que se grava na assinatura e na importação leva a empresa.
create or replace function privado.gravar_contrato(organizacao text, contrato jsonb, titulares jsonb, documento jsonb)
 returns void
 language sql
 set search_path to ''
as $function$
  insert into public.contratos (
    id, organizacao_id, unidade_id, inicio, fim, renda_habitacional, provisao_de_consumos, taxa_de_servicos, caucao,
    renova_de, caucao_recebida_em, caucao_devolvida, comunicado_as_financas, origem, celebrado_em, importado_em,
    ficheiro, renova_automaticamente, empresa_id
  )
  select x.id, organizacao, x.unidade_id, x.inicio, x.fim, x.renda_habitacional, x.provisao_de_consumos,
    x.taxa_de_servicos, x.caucao, x.renova_de, x.caucao_recebida_em, x.caucao_devolvida, x.comunicado_as_financas,
    x.origem, x.celebrado_em, x.importado_em, x.ficheiro, coalesce(x.renova_automaticamente, false), x.empresa_id
  from jsonb_to_record(contrato) as x(
    id text, unidade_id text, inicio date, fim date, renda_habitacional numeric, provisao_de_consumos numeric,
    taxa_de_servicos numeric, caucao numeric, renova_de text, caucao_recebida_em date, caucao_devolvida jsonb,
    comunicado_as_financas date, origem text, celebrado_em date, importado_em text, ficheiro jsonb,
    renova_automaticamente boolean, empresa_id text
  );

  insert into public.contrato_titulares (contrato_id, inquilino_id, organizacao_id, ordem)
  select x.contrato_id, x.inquilino_id, organizacao, x.ordem
  from jsonb_to_recordset(titulares) as x(contrato_id text, inquilino_id text, ordem integer);

  insert into public.documentos (
    id, organizacao_id, familia, nome, clausula, descricao, emitido_em, ficheiro, ligacao, campos, casa_id, contrato_id
  )
  select x.id, organizacao, x.familia, x.nome, x.clausula, x.descricao, x.emitido_em, x.ficheiro, x.ligacao, x.campos,
    x.casa_id, x.contrato_id
  from jsonb_to_record(documento) as x(
    id text, familia text, nome text, clausula text, descricao text, emitido_em date, ficheiro jsonb, ligacao text,
    campos jsonb, casa_id text, contrato_id text
  );
$function$;

-- A renovação registada na ficha (registar_renovacao, por aditamento ou a automática) continua com a mesma empresa,
-- como continua com os mesmos titulares. Um gatilho, para não reescrever a função inteira.
create function privado.empresa_da_renovacao()
 returns trigger
 language plpgsql
 set search_path to ''
as $function$
begin
  if new.empresa_id is null and new.renova_de is not null and new.aditamento_em is not null then
    select k.empresa_id into new.empresa_id
    from public.contratos k where k.id = new.renova_de and k.organizacao_id = new.organizacao_id;
  end if;
  return new;
end;
$function$;

create trigger contratos_empresa_da_renovacao before insert on public.contratos
  for each row execute function privado.empresa_da_renovacao();

-- Gravar um rascunho com a empresa: o gravar_rascunho de sempre, e a empresa a seguir, numa operação.
create function public.gravar_rascunho_com_empresa(organizacao text, rascunho jsonb, convites jsonb)
 returns void
 language plpgsql
 set search_path to ''
as $function$
declare
  a_empresa text := nullif(rascunho ->> 'empresa_id', '');
begin
  perform public.gravar_rascunho(organizacao, rascunho, convites);
  update public.rascunhos r set empresa_id = a_empresa
  where r.id = rascunho ->> 'id' and r.organizacao_id = organizacao and r.assinado_em is null
    and r.empresa_id is distinct from a_empresa;
end;
$function$;

revoke execute on function public.gravar_rascunho_com_empresa(text, jsonb, jsonb) from public, anon;
grant execute on function public.gravar_rascunho_com_empresa(text, jsonb, jsonb) to authenticated;

-- O convite de um residente diz que o contrato é com uma empresa, para o formulário pedir só o que é de quem mora.
create or replace function public.convite_por_token(chave_do_convite text)
 returns jsonb
 language sql
 stable security definer
 set search_path to ''
as $function$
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
      'titulares', t.titulares,
      'preenchidos', (select count(*) from public.convites x where x.rascunho_id = r.id and x.preenchido_em is not null),
      'escreve_imposto_do_selo', (
        (m.versao is null and (r.gerado_em is null or r.gerado_em >= '2026-10-28'))
        or exists (
          select 1 from public.modelos_proprios mp
          where mp.organizacao_id = r.organizacao_id and mp.lugar = l.lugar and mp.versao = m.versao
            and mp.texto ~ '\{\{\s*IMPOSTO\\?_DO\\?_SELO\s*(@[^}]*)?\}\}'
        )
      ),
      'empresa', (select jsonb_build_object('firma', e.firma) from public.empresas e where e.id = r.empresa_id)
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
  cross join lateral (select count(*) as titulares from public.convites x where x.rascunho_id = r.id) t
  cross join lateral (select u.tipo || '-' || case when t.titulares >= 2 then '2' else '1' end as lugar) l
  cross join lateral (
    select case
      when r.modelos is not null then (r.modelos ->> l.lugar)::integer
      else (select e.versao from public.modelos_em_uso e where e.organizacao_id = r.organizacao_id and e.lugar = l.lugar)
    end as versao
  ) m
  where c.token = chave_do_convite;
$function$;

-- --- A ligação da empresa ----------------------------------------------------------------------------
-- Abre sem conta, em qualquer aparelho. Dá só o que o formulário mostra: os dados da própria empresa, os
-- arrendamentos que ela tem por assinar (o quarto, a casa e o início) e a gestora.

create function public.empresa_por_token(chave_da_empresa text)
 returns jsonb
 language sql
 stable security definer
 set search_path to ''
as $function$
  select jsonb_build_object(
    'empresa', jsonb_build_object(
      'firma', e.firma, 'nipc', e.nipc, 'sede', e.sede, 'codigo_postal', e.codigo_postal, 'localidade', e.localidade,
      'certidao_permanente', e.certidao_permanente, 'representantes', e.representantes,
      'contacto_nome', e.contacto_nome, 'email', e.email, 'telefone', e.telefone,
      'aberta_em', e.aberta_em, 'preenchida_em', e.preenchida_em
    ),
    'arrendamentos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'unidade', u.nome, 'tipo', u.tipo, 'casa', ca.nome, 'localidade', ca.localidade, 'inicio', r.inicio
      ) order by r.inicio, r.id)
      from public.rascunhos r
      join public.unidades u on u.id = r.unidade_id
      join public.casas ca on ca.id = u.casa_id
      where r.empresa_id = e.id and r.organizacao_id = e.organizacao_id and r.assinado_em is null
    ), '[]'::jsonb),
    'gestora', (
      select jsonb_build_object('marca', g.marca, 'denominacao', g.denominacao, 'email', g.email)
      from public.entidades_gestoras g where g.organizacao_id = e.organizacao_id
    )
  )
  from public.empresas e
  where e.token = chave_da_empresa and char_length(chave_da_empresa) >= 16;
$function$;

create function public.abrir_empresa(chave_da_empresa text, quando text)
 returns void
 language sql
 security definer
 set search_path to ''
as $function$
  update public.empresas e set aberta_em = quando
  where e.token = chave_da_empresa and char_length(chave_da_empresa) >= 16 and e.aberta_em is null
    and quando ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$';
$function$;

-- Confirmar os dados: as recusas com as palavras do formulário (empresas/modelo.ts), e uma vez só. Depois de
-- confirmados, só a gestão os muda, ou faz uma ligação nova.
create function public.preencher_empresa(chave_da_empresa text, dados jsonb, quando text)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_firma text := btrim(coalesce(dados ->> 'firma', ''));
  v_nipc text := regexp_replace(coalesce(dados ->> 'nipc', ''), '\s', '', 'g');
  v_sede text := nullif(btrim(coalesce(dados ->> 'sede', '')), '');
  v_cp text := nullif(btrim(coalesce(dados ->> 'codigo_postal', '')), '');
  v_localidade text := nullif(btrim(coalesce(dados ->> 'localidade', '')), '');
  v_certidao text := nullif(btrim(coalesce(dados ->> 'certidao_permanente', '')), '');
  v_contacto text := nullif(btrim(coalesce(dados ->> 'contacto_nome', '')), '');
  v_email text := nullif(btrim(coalesce(dados ->> 'email', '')), '');
  v_telefone text := nullif(btrim(coalesce(dados ->> 'telefone', '')), '');
  v_representantes jsonb := coalesce(dados -> 'representantes', '[]'::jsonb);
  r jsonb;
  a_empresa public.empresas;
begin
  if jsonb_typeof(dados) is distinct from 'object' or octet_length(dados::text) > 20000 then
    raise exception 'Os dados não se perceberam.' using errcode = 'P0001';
  end if;
  if quando !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$' then
    raise exception 'Os dados não se perceberam.' using errcode = 'P0001';
  end if;

  select * into a_empresa from public.empresas e
  where e.token = chave_da_empresa and char_length(chave_da_empresa) >= 16
  for update;
  if not found then
    raise exception 'Esta ligação já não abre os dados da empresa. Peça outra à gestão.' using errcode = 'P0001';
  end if;
  if a_empresa.preenchida_em is not null then
    raise exception 'Estes dados já foram confirmados. Para os mudar, fale com a gestão.' using errcode = 'P0001';
  end if;

  if char_length(v_firma) = 0 then
    raise exception 'Escreva a firma da empresa, como está na certidão permanente.' using errcode = 'P0001';
  end if;
  if char_length(v_firma) > 200 then
    raise exception 'A firma vai até 200 caracteres.' using errcode = 'P0001';
  end if;
  if v_nipc !~ '^[0-9]{9}$' then
    raise exception 'O NIPC tem nove algarismos.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.empresas o
    where o.organizacao_id = a_empresa.organizacao_id and o.nipc = v_nipc and o.id <> a_empresa.id
  ) then
    raise exception 'Este NIPC já é de outra empresa registada pela gestão. Fale com a gestão.' using errcode = 'P0001';
  end if;
  if v_sede is null or char_length(v_sede) > 300 then
    raise exception 'Escreva a morada da sede, até 300 caracteres.' using errcode = 'P0001';
  end if;
  if v_cp is null or v_cp !~ '^[0-9]{4}-[0-9]{3}$' then
    raise exception 'O código postal escreve-se com quatro algarismos, um traço e três algarismos.' using errcode = 'P0001';
  end if;
  if v_localidade is null or char_length(v_localidade) > 120 then
    raise exception 'Escreva a localidade da sede.' using errcode = 'P0001';
  end if;
  if v_certidao is not null and char_length(v_certidao) > 40 then
    raise exception 'O código da certidão permanente vai até 40 caracteres.' using errcode = 'P0001';
  end if;
  if jsonb_typeof(v_representantes) is distinct from 'array'
    or jsonb_array_length(v_representantes) not between 1 and 4 then
    raise exception 'Diga quem representa a empresa na assinatura: de uma a quatro pessoas.' using errcode = 'P0001';
  end if;
  for r in select * from jsonb_array_elements(v_representantes) loop
    if jsonb_typeof(r) is distinct from 'object'
      or char_length(btrim(coalesce(r ->> 'nome', ''))) not between 1 and 120
      or char_length(btrim(coalesce(r ->> 'qualidade', ''))) not between 1 and 80 then
      raise exception 'Cada representante leva o nome e a qualidade em que assina (gerente, administrador, procurador).'
        using errcode = 'P0001';
    end if;
  end loop;
  if v_contacto is null or char_length(v_contacto) > 120 then
    raise exception 'Diga quem trata do arrendamento na empresa.' using errcode = 'P0001';
  end if;
  if v_email is null or char_length(v_email) > 254 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Escreva um email onde a gestão possa falar da renda.' using errcode = 'P0001';
  end if;
  if v_telefone is null or char_length(v_telefone) > 40 then
    raise exception 'Escreva um telefone para a renda.' using errcode = 'P0001';
  end if;

  update public.empresas e set
    firma = v_firma, nipc = v_nipc, sede = v_sede, codigo_postal = v_cp, localidade = v_localidade,
    certidao_permanente = v_certidao, representantes = v_representantes, contacto_nome = v_contacto,
    email = v_email, telefone = v_telefone, aberta_em = coalesce(e.aberta_em, quando), preenchida_em = quando,
    consentimento_em = quando
  where e.id = a_empresa.id;
end;
$function$;

revoke execute on function public.empresa_por_token(text) from public;
revoke execute on function public.abrir_empresa(text, text) from public;
revoke execute on function public.preencher_empresa(text, jsonb, text) from public;
grant execute on function public.empresa_por_token(text) to anon, authenticated;
grant execute on function public.abrir_empresa(text, text) to anon, authenticated;
grant execute on function public.preencher_empresa(text, jsonb, text) to anon, authenticated;
