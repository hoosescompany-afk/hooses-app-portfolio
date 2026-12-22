-- A passagem ao servidor, fase 3 (primeira parte): a contratação.
-- Caderno docs/cadernos/2026-10-12-servidor.md.
--
-- Os contratos em preparação (rascunhos) e os convites de cada titular; o
-- formulário do convite, que abre sem conta, por funções que só deixam ver e
-- escrever o que é desse convite; e assinar um rascunho e importar um contrato
-- passam a gravar o contrato, os titulares, as pessoas e o documento, numa
-- operação só. Os ficheiros dos contratos assinados e importados vão para o
-- armazenamento de ficheiros, no contentor "contratos", por organização.
--
-- As regras de cada passo continuam na app (src/contratacao/rascunhos.ts e
-- importados.ts), com as recusas em português; a base guarda, confere o que não
-- pode ficar incoerente — dois contratos da mesma unidade nas mesmas datas — e
-- não deixa nada cruzar organizações.

create extension if not exists btree_gist with schema extensions;

-- --- Os contratos -----------------------------------------------------------------

alter table public.contratos
  -- Num importado: o dia em que se celebrou, quando se importou ("AAAA-MM-DDTHH:MM")
  -- e o ficheiro ({ nome, tipo, bytes }).
  add column celebrado_em date,
  add column importado_em text,
  add column ficheiro jsonb;

-- Dois contratos da mesma unidade não se sobrepõem: o primeiro a ser assinado
-- ou importado fica com ela.
alter table public.contratos
  add constraint contratos_sem_sobreposicao
  exclude using gist (unidade_id with =, daterange(inicio, fim, '[]') with &&);

-- --- Os rascunhos e os convites -----------------------------------------------------
-- As datas com hora ficam como a app as escreve, "AAAA-MM-DDTHH:MM", hora de Lisboa.

create table public.rascunhos (
  id text primary key,
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  unidade_id text not null,
  inicio date not null,
  duracao_meses integer not null check (duracao_meses between 12 and 360),
  fim date not null,
  renda_habitacional numeric(10, 2) not null check (renda_habitacional >= 0),
  provisao_de_consumos numeric(10, 2) not null check (provisao_de_consumos >= 0),
  taxa_de_servicos numeric(10, 2) not null check (taxa_de_servicos >= 0),
  caucao numeric(10, 2) not null check (caucao >= 0),
  anexar_certificado_energetico boolean,
  criado_em text not null,
  gerado_em text,
  -- Os modelos próprios em uso quando se gerou, por lugar.
  modelos jsonb,
  enviado_para_assinatura_em text,
  -- [{ proprietarioId, guardadaEm }]
  assinaturas_no_envio jsonb,
  assinado_em text,
  -- { nome }
  ficheiro_assinado jsonb,
  renova_de text,
  -- O contrato que saiu dele, quando se assinou.
  contrato_id text,
  unique (id, organizacao_id),
  foreign key (unidade_id, organizacao_id) references public.unidades (id, organizacao_id) on delete restrict,
  foreign key (contrato_id, organizacao_id) references public.contratos (id, organizacao_id) on delete set null (contrato_id)
);
create index rascunhos_organizacao on public.rascunhos (organizacao_id);
create index rascunhos_unidade on public.rascunhos (unidade_id, organizacao_id);
create index rascunhos_contrato on public.rascunhos (contrato_id, organizacao_id);

create table public.convites (
  -- A chave da ligação (/convite/:token): longa e ao acaso.
  token text primary key check (char_length(token) >= 16),
  rascunho_id text not null,
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  ordem integer not null,
  nome text not null,
  email text not null,
  criado_em text not null,
  aberto_em text,
  preenchido_em text,
  -- O que a pessoa escreveu no formulário (DadosDoConvite).
  dados jsonb not null,
  -- Quem a pessoa passou a ser ao assinar.
  inquilino_id text,
  -- A conta que a pessoa criou no fim do formulário (fase 3, contas dos inquilinos).
  user_id uuid references auth.users (id) on delete set null,
  foreign key (rascunho_id, organizacao_id) references public.rascunhos (id, organizacao_id) on delete cascade,
  foreign key (inquilino_id, organizacao_id) references public.inquilinos (id, organizacao_id) on delete set null (inquilino_id)
);
create index convites_rascunho on public.convites (rascunho_id, organizacao_id);
create index convites_organizacao on public.convites (organizacao_id);
create index convites_inquilino on public.convites (inquilino_id, organizacao_id);
create index convites_user_id on public.convites (user_id);

alter table public.rascunhos enable row level security;
alter table public.convites enable row level security;

create policy "A gestão da organização lê e escreve os rascunhos"
  on public.rascunhos for all to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()))
  with check (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));

create policy "A gestão da organização lê e escreve os convites"
  on public.convites for all to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()))
  with check (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));

-- --- O que a gestão grava ------------------------------------------------------------

-- Um rascunho e os convites dele, como uma operação de rascunhos.ts os deixou.
-- Dos convites que já existem, a gestão só muda o nome, o email e a ordem: o
-- que a pessoa escreveu, e quando abriu e confirmou, são dela, e chegam pelo
-- formulário. Um rascunho assinado já não se muda.
create function public.gravar_rascunho(organizacao text, rascunho jsonb, convites jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  o_id text := rascunho ->> 'id';
begin
  insert into public.rascunhos as r (
    id, organizacao_id, unidade_id, inicio, duracao_meses, fim, renda_habitacional, provisao_de_consumos,
    taxa_de_servicos, caucao, anexar_certificado_energetico, criado_em, gerado_em, modelos,
    enviado_para_assinatura_em, assinaturas_no_envio
  )
  select x.id, organizacao, x.unidade_id, x.inicio, x.duracao_meses, x.fim, x.renda_habitacional,
    x.provisao_de_consumos, x.taxa_de_servicos, x.caucao, x.anexar_certificado_energetico, x.criado_em,
    x.gerado_em, x.modelos, x.enviado_para_assinatura_em, x.assinaturas_no_envio
  from jsonb_to_record(rascunho) as x(
    id text, unidade_id text, inicio date, duracao_meses integer, fim date, renda_habitacional numeric,
    provisao_de_consumos numeric, taxa_de_servicos numeric, caucao numeric, anexar_certificado_energetico boolean,
    criado_em text, gerado_em text, modelos jsonb, enviado_para_assinatura_em text, assinaturas_no_envio jsonb
  )
  on conflict (id) do update set
    unidade_id = excluded.unidade_id, inicio = excluded.inicio, duracao_meses = excluded.duracao_meses,
    fim = excluded.fim, renda_habitacional = excluded.renda_habitacional,
    provisao_de_consumos = excluded.provisao_de_consumos, taxa_de_servicos = excluded.taxa_de_servicos,
    caucao = excluded.caucao, anexar_certificado_energetico = excluded.anexar_certificado_energetico,
    gerado_em = excluded.gerado_em, modelos = excluded.modelos,
    enviado_para_assinatura_em = excluded.enviado_para_assinatura_em,
    assinaturas_no_envio = excluded.assinaturas_no_envio
  where r.organizacao_id = organizacao and r.assinado_em is null;
  if not found then
    raise exception 'Este contrato já foi assinado, e não se muda.' using errcode = 'P0001';
  end if;

  delete from public.convites c
  where c.rascunho_id = o_id and c.organizacao_id = organizacao
    and c.token not in (select x.token from jsonb_to_recordset(convites) as x(token text));

  insert into public.convites as c (
    token, rascunho_id, organizacao_id, ordem, nome, email, criado_em, aberto_em, preenchido_em, dados
  )
  select x.token, o_id, organizacao, x.ordem, x.nome, x.email, x.criado_em, x.aberto_em, x.preenchido_em, x.dados
  from jsonb_to_recordset(convites) as x(
    token text, ordem integer, nome text, email text, criado_em text, aberto_em text, preenchido_em text, dados jsonb
  )
  on conflict (token) do update set ordem = excluded.ordem, nome = excluded.nome, email = excluded.email
  where c.rascunho_id = o_id and c.organizacao_id = organizacao;
end;
$$;
revoke execute on function public.gravar_rascunho(text, jsonb, jsonb) from public, anon;
grant execute on function public.gravar_rascunho(text, jsonb, jsonb) to authenticated;

create function public.apagar_rascunho(organizacao text, rascunho_id text)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  delete from public.rascunhos r
  where r.id = rascunho_id and r.organizacao_id = organizacao and r.assinado_em is null;
  if not found then
    raise exception 'Este contrato já foi assinado, ou já não existe.' using errcode = 'P0001';
  end if;
end;
$$;
revoke execute on function public.apagar_rascunho(text, text) from public, anon;
grant execute on function public.apagar_rascunho(text, text) to authenticated;

-- Grava as pessoas de um contrato: as novas entram, as que já eram inquilinas
-- ficam com os dados que se escreveram agora (a fotografia, que não vem, fica).
create function privado.gravar_pessoas(organizacao text, pessoas jsonb)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.inquilinos as i (
    id, organizacao_id, nome, email, telemovel, fotografia, nif, documento, emergencia, estado_civil, naturalidade,
    data_nascimento
  )
  select x.id, organizacao, x.nome, x.email, x.telemovel, x.fotografia, x.nif, x.documento, x.emergencia,
    x.estado_civil, x.naturalidade, x.data_nascimento
  from jsonb_to_recordset(pessoas) as x(
    id text, nome text, email text, telemovel text, fotografia text, nif text, documento jsonb, emergencia jsonb,
    estado_civil text, naturalidade text, data_nascimento date
  )
  on conflict (id) do update set
    nome = excluded.nome, email = excluded.email, telemovel = excluded.telemovel, nif = excluded.nif,
    documento = excluded.documento, emergencia = excluded.emergencia, estado_civil = excluded.estado_civil,
    naturalidade = excluded.naturalidade, data_nascimento = excluded.data_nascimento
  where i.organizacao_id = organizacao;
$$;

-- Grava um contrato, os titulares e o documento dele.
create function privado.gravar_contrato(organizacao text, contrato jsonb, titulares jsonb, documento jsonb)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.contratos (
    id, organizacao_id, unidade_id, inicio, fim, renda_habitacional, provisao_de_consumos, taxa_de_servicos, caucao,
    renova_de, caucao_recebida_em, caucao_devolvida, comunicado_as_financas, origem, celebrado_em, importado_em,
    ficheiro
  )
  select x.id, organizacao, x.unidade_id, x.inicio, x.fim, x.renda_habitacional, x.provisao_de_consumos,
    x.taxa_de_servicos, x.caucao, x.renova_de, x.caucao_recebida_em, x.caucao_devolvida, x.comunicado_as_financas,
    x.origem, x.celebrado_em, x.importado_em, x.ficheiro
  from jsonb_to_record(contrato) as x(
    id text, unidade_id text, inicio date, fim date, renda_habitacional numeric, provisao_de_consumos numeric,
    taxa_de_servicos numeric, caucao numeric, renova_de text, caucao_recebida_em date, caucao_devolvida jsonb,
    comunicado_as_financas date, origem text, celebrado_em date, importado_em text, ficheiro jsonb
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
$$;

grant execute on function privado.gravar_pessoas(text, jsonb) to authenticated;
grant execute on function privado.gravar_contrato(text, jsonb, jsonb, jsonb) to authenticated;

-- O assinado voltou: o rascunho passa a contrato, numa operação só. A app
-- confere antes, com as razões em português (rascunhos.ts, marcarAssinado), e
-- manda o que daí sai; a base volta a recusar o que não pode ficar incoerente —
-- um rascunho já assinado, outro contrato da unidade nas mesmas datas.
create function public.assinar_rascunho(
  organizacao text, rascunho_id text, assinado_em text, ficheiro jsonb, renova_de text, convites jsonb,
  pessoas jsonb, contrato jsonb, titulares jsonb, documento jsonb
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform 1 from public.rascunhos r
  where r.id = assinar_rascunho.rascunho_id and r.organizacao_id = organizacao and r.assinado_em is null
    and r.enviado_para_assinatura_em is not null
  for update;
  if not found then
    raise exception 'Este contrato já foi assinado, ou ainda não foi enviado para assinatura.' using errcode = 'P0001';
  end if;

  perform privado.gravar_pessoas(organizacao, pessoas);
  perform privado.gravar_contrato(organizacao, contrato, titulares, documento);

  update public.rascunhos r set
    assinado_em = assinar_rascunho.assinado_em, ficheiro_assinado = assinar_rascunho.ficheiro,
    renova_de = assinar_rascunho.renova_de, contrato_id = contrato ->> 'id'
  where r.id = assinar_rascunho.rascunho_id and r.organizacao_id = organizacao;

  update public.convites c set inquilino_id = x.inquilino_id
  from jsonb_to_recordset(convites) as x(token text, inquilino_id text)
  where c.token = x.token and c.rascunho_id = assinar_rascunho.rascunho_id and c.organizacao_id = organizacao;

  -- Quem criou conta no fim do formulário fica ligado à pessoa que passou a ser.
  update public.inquilinos i set user_id = c.user_id
  from public.convites c
  where c.rascunho_id = assinar_rascunho.rascunho_id and c.organizacao_id = organizacao
    and c.inquilino_id = i.id and i.organizacao_id = organizacao and c.user_id is not null and i.user_id is null;
end;
$$;
revoke execute on function public.assinar_rascunho(text, text, text, jsonb, text, jsonb, jsonb, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.assinar_rascunho(text, text, text, jsonb, text, jsonb, jsonb, jsonb, jsonb, jsonb) to authenticated;

-- Um contrato assinado fora da app, importado com o ficheiro.
create function public.importar_contrato(organizacao text, pessoas jsonb, contrato jsonb, titulares jsonb, documento jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform privado.gravar_pessoas(organizacao, pessoas);
  perform privado.gravar_contrato(organizacao, contrato, titulares, documento);
end;
$$;
revoke execute on function public.importar_contrato(text, jsonb, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.importar_contrato(text, jsonb, jsonb, jsonb, jsonb) to authenticated;

-- Desfaz uma importação: o contrato sai, com os titulares, o documento, as marcas
-- e o destino da caução, e as pessoas que só ele trazia. Recusa-se quando outro
-- contrato o renova.
create function public.desfazer_importacao(organizacao text, contrato_id text)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  pessoas text[];
begin
  if exists (
    select 1 from public.contratos c
    where c.renova_de = desfazer_importacao.contrato_id and c.organizacao_id = organizacao
  ) then
    raise exception 'Outro contrato renova este, e ficava a renovar um contrato que não existe.' using errcode = 'P0001';
  end if;
  select array_agg(t.inquilino_id) into pessoas
  from public.contrato_titulares t
  where t.contrato_id = desfazer_importacao.contrato_id and t.organizacao_id = organizacao;

  delete from public.contratos c
  where c.id = desfazer_importacao.contrato_id and c.organizacao_id = organizacao and c.origem = 'importado';
  if not found then
    raise exception 'Este contrato importado já não existe.' using errcode = 'P0001';
  end if;
  delete from public.marcas_de_pagamento m
  where m.contrato_id = desfazer_importacao.contrato_id and m.organizacao_id = organizacao;
  delete from public.destinos_das_caucoes d
  where d.contrato_id = desfazer_importacao.contrato_id and d.organizacao_id = organizacao;

  delete from public.inquilinos i
  where i.organizacao_id = organizacao and i.id = any (coalesce(pessoas, '{}'))
    and not exists (select 1 from public.contrato_titulares t where t.inquilino_id = i.id);
end;
$$;
revoke execute on function public.desfazer_importacao(text, text) from public, anon;
grant execute on function public.desfazer_importacao(text, text) to authenticated;

-- --- O formulário do convite, sem conta ------------------------------------------------
-- Pela chave do convite, e só o que o formulário mostra: o convite da própria
-- pessoa, as condições do contrato, a unidade e a casa, e a conta para onde se
-- paga — nunca os dados dos outros titulares, nem quem são.

create function public.convite_por_token(chave_do_convite text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'convite', jsonb_build_object(
      'token', c.token, 'nome', c.nome, 'email', c.email, 'criado_em', c.criado_em, 'aberto_em', c.aberto_em,
      'preenchido_em', c.preenchido_em, 'dados', c.dados
    ),
    'rascunho', jsonb_build_object(
      'id', r.id, 'unidade_id', r.unidade_id, 'inicio', r.inicio, 'duracao_meses', r.duracao_meses, 'fim', r.fim,
      'renda_habitacional', r.renda_habitacional, 'provisao_de_consumos', r.provisao_de_consumos,
      'taxa_de_servicos', r.taxa_de_servicos, 'caucao', r.caucao, 'criado_em', r.criado_em, 'gerado_em', r.gerado_em,
      'enviado_para_assinatura_em', r.enviado_para_assinatura_em, 'assinado_em', r.assinado_em,
      'titulares', (select count(*) from public.convites x where x.rascunho_id = r.id)
    ),
    'unidade', jsonb_build_object('nome', u.nome, 'tipo', u.tipo),
    'casa', jsonb_build_object(
      'nome', ca.nome, 'morada', ca.morada, 'localidade', ca.localidade, 'tipologia', ca.tipologia,
      'regime', ca.regime, 'conta_iban', ca.conta_iban, 'conta_titular', ca.conta_titular
    )
  )
  from public.convites c
  join public.rascunhos r on r.id = c.rascunho_id
  join public.unidades u on u.id = r.unidade_id
  join public.casas ca on ca.id = u.casa_id
  where c.token = chave_do_convite;
$$;

-- A pessoa abriu a ligação: só conta a primeira vez.
create function public.abrir_convite(chave_do_convite text, quando text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.convites c set aberto_em = quando
  where c.token = chave_do_convite and c.aberto_em is null;
$$;

-- O que a pessoa escreveu, a meio. Depois de confirmado, ou com o contrato
-- assinado, já não se muda pela ligação.
create function public.guardar_convite(chave_do_convite text, novos_dados jsonb, quando text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if jsonb_typeof(novos_dados) <> 'object' or octet_length(novos_dados::text) > 20000 then
    raise exception 'Os dados não se perceberam.' using errcode = 'P0001';
  end if;
  update public.convites c set dados = novos_dados, aberto_em = coalesce(c.aberto_em, quando)
  from public.rascunhos r
  where c.token = chave_do_convite and r.id = c.rascunho_id and r.assinado_em is null and c.preenchido_em is null;
  if not found then
    raise exception 'Estes dados já foram confirmados, ou o contrato já foi assinado.' using errcode = 'P0001';
  end if;
end;
$$;

-- A pessoa confirma os dados. A app confere antes o que falta (dadosEmFalta).
create function public.preencher_convite(chave_do_convite text, novos_dados jsonb, quando text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if jsonb_typeof(novos_dados) <> 'object' or octet_length(novos_dados::text) > 20000 then
    raise exception 'Os dados não se perceberam.' using errcode = 'P0001';
  end if;
  update public.convites c set dados = novos_dados, aberto_em = coalesce(c.aberto_em, quando), preenchido_em = quando
  from public.rascunhos r
  where c.token = chave_do_convite and r.id = c.rascunho_id and r.assinado_em is null and c.preenchido_em is null;
end;
$$;

revoke execute on function public.convite_por_token(text) from public;
revoke execute on function public.abrir_convite(text, text) from public;
revoke execute on function public.guardar_convite(text, jsonb, text) from public;
revoke execute on function public.preencher_convite(text, jsonb, text) from public;
grant execute on function public.convite_por_token(text) to anon, authenticated;
grant execute on function public.abrir_convite(text, text) to anon, authenticated;
grant execute on function public.guardar_convite(text, jsonb, text) to anon, authenticated;
grant execute on function public.preencher_convite(text, jsonb, text) to anon, authenticated;

-- --- Os ficheiros dos contratos ---------------------------------------------------------
-- O assinado de um rascunho e o ficheiro de um importado, no contentor
-- "contratos", em <organização>/<chave>/<nome>. Só a gestão da organização.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('contratos', 'contratos', false, 26214400, array['application/pdf', 'image/*'])
on conflict (id) do nothing;

create policy "A gestão lê os ficheiros dos contratos"
  on storage.objects for select to authenticated
  using (bucket_id = 'contratos' and (
    (storage.foldername(name))[1] in (select privado.minhas_organizacoes()) or (select privado.e_superadmin())));

create policy "A gestão guarda ficheiros de contratos"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'contratos' and (
    (storage.foldername(name))[1] in (select privado.minhas_organizacoes()) or (select privado.e_superadmin())));

create policy "A gestão troca ficheiros de contratos"
  on storage.objects for update to authenticated
  using (bucket_id = 'contratos' and (
    (storage.foldername(name))[1] in (select privado.minhas_organizacoes()) or (select privado.e_superadmin())));

create policy "A gestão apaga ficheiros de contratos"
  on storage.objects for delete to authenticated
  using (bucket_id = 'contratos' and (
    (storage.foldername(name))[1] in (select privado.minhas_organizacoes()) or (select privado.e_superadmin())));

-- --- Avisos de mudança ------------------------------------------------------------------

alter publication supabase_realtime add table public.rascunhos, public.convites;
