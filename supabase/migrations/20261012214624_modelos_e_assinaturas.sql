-- Fase 3 da passagem ao servidor, terceira parte: os modelos próprios de cada
-- organização e as assinaturas dos proprietários, que viviam no browser.
-- Caderno docs/cadernos/2026-10-12-servidor.md, secção B.

-- --- Os modelos próprios ---------------------------------------------------------------
-- Cada modelo carregado é uma versão nova do seu lugar, e as versões não se apagam:
-- um rascunho gerado fixa as que estavam em uso (rascunhos.modelos), e o texto
-- delas tem de continuar à mão. O número de uma versão nunca se repete no lugar.

create table public.modelos_proprios (
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  lugar text not null check (lugar in ('quarto-1', 'quarto-2', 'casa-1', 'casa-2', 'regulamento-quarto', 'regulamento-casa')),
  versao integer not null check (versao > 0),
  -- O nome do ficheiro que se carregou.
  ficheiro text not null check (char_length(ficheiro) between 1 and 300),
  formato text not null check (formato in ('md', 'docx')),
  carregado_em text not null,
  caracteres integer not null check (caracteres >= 0),
  -- O texto já em Markdown: o de um .md como veio, o de um .docx convertido.
  texto text not null check (char_length(texto) between 1 and 500000),
  carregado_por uuid default auth.uid() references auth.users (id) on delete set null,
  primary key (organizacao_id, lugar, versao)
);
create index modelos_proprios_carregado_por on public.modelos_proprios (carregado_por);

-- O modelo em uso em cada lugar. Um lugar que aqui não está usa o da Hooses.
create table public.modelos_em_uso (
  organizacao_id text not null,
  lugar text not null,
  versao integer not null,
  primary key (organizacao_id, lugar),
  foreign key (organizacao_id, lugar, versao)
    references public.modelos_proprios (organizacao_id, lugar, versao) on delete cascade
);

-- As organizações onde a pessoa é inquilina: lê os modelos delas, que escrevem o
-- regulamento da sua casa e o contrato que assinou.
create function privado.organizacoes_onde_moro()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select distinct i.organizacao_id from public.inquilinos i where i.user_id = (select auth.uid());
$$;
revoke execute on function privado.organizacoes_onde_moro() from public;
grant execute on function privado.organizacoes_onde_moro() to authenticated;

alter table public.modelos_proprios enable row level security;
alter table public.modelos_em_uso enable row level security;

create policy "A gestão e o inquilino leem os modelos próprios"
  on public.modelos_proprios for select to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin())
    or organizacao_id in (select privado.organizacoes_onde_moro()));
create policy "A gestão carrega modelos próprios"
  on public.modelos_proprios for insert to authenticated
  with check (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));

create policy "A gestão e o inquilino leem os modelos em uso"
  on public.modelos_em_uso for select to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin())
    or organizacao_id in (select privado.organizacoes_onde_moro()));
create policy "A gestão põe um modelo em uso"
  on public.modelos_em_uso for insert to authenticated
  with check (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));
create policy "A gestão troca o modelo em uso"
  on public.modelos_em_uso for update to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()))
  with check (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));
create policy "A gestão volta ao modelo da Hooses"
  on public.modelos_em_uso for delete to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));

-- Guardar um modelo: a versão seguinte do lugar, já em uso, numa operação só. Corre
-- com as regras de quem chama (security invoker): só a gestão da organização.
create function public.guardar_modelo_proprio(
  organizacao text, lugar_do_modelo text, nome_do_ficheiro text, formato_do_ficheiro text, texto_do_modelo text,
  quando text
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  nova integer;
begin
  perform pg_advisory_xact_lock(hashtext('modelos:' || organizacao || ':' || lugar_do_modelo));
  select coalesce(max(m.versao), 0) + 1 into nova
  from public.modelos_proprios m where m.organizacao_id = organizacao and m.lugar = lugar_do_modelo;
  insert into public.modelos_proprios (organizacao_id, lugar, versao, ficheiro, formato, carregado_em, caracteres, texto)
  values (organizacao, lugar_do_modelo, nova, nome_do_ficheiro, formato_do_ficheiro, quando, char_length(texto_do_modelo),
    texto_do_modelo);
  insert into public.modelos_em_uso (organizacao_id, lugar, versao)
  values (organizacao, lugar_do_modelo, nova)
  on conflict (organizacao_id, lugar) do update set versao = excluded.versao;
  return nova;
end;
$$;
revoke execute on function public.guardar_modelo_proprio(text, text, text, text, text, text) from public, anon;
grant execute on function public.guardar_modelo_proprio(text, text, text, text, text, text) to authenticated;

-- A ligação pública do regulamento escreve-o com o modelo em uso da organização da
-- casa: devolve-o com a casa e os espaços.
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
    )
  )
  from public.casas c
  where c.chave_do_regulamento = chave;
$$;

-- --- As assinaturas dos proprietários ---------------------------------------------------
-- Uma por proprietário, com o consentimento: a imagem limpa vai para o contentor
-- privado "assinaturas", em <organização>/<proprietário>/<nome>.png, e a linha diz
-- onde está, o tamanho e quando se consentiu. Só a gestão da organização lhes chega.

create table public.assinaturas (
  proprietario_id text not null,
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  caminho text not null,
  largura integer not null check (largura > 0),
  altura integer not null check (altura > 0),
  consentida_em text not null,
  guardada_em text not null,
  -- A frase que se autorizou, para se saber, um dia, o que se autorizou.
  autorizacao text not null,
  guardada_por uuid default auth.uid() references auth.users (id) on delete set null,
  primary key (proprietario_id, organizacao_id),
  foreign key (proprietario_id, organizacao_id)
    references public.proprietarios (id, organizacao_id) on delete cascade
);
create index assinaturas_organizacao on public.assinaturas (organizacao_id);
create index assinaturas_guardada_por on public.assinaturas (guardada_por);

alter table public.assinaturas enable row level security;
create policy "A gestão da organização lê e escreve as assinaturas"
  on public.assinaturas for all to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()))
  with check (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('assinaturas', 'assinaturas', false, 2097152, array['image/png'])
on conflict (id) do nothing;

create policy "A gestão lê as assinaturas"
  on storage.objects for select to authenticated
  using (bucket_id = 'assinaturas' and (
    (storage.foldername(name))[1] in (select privado.minhas_organizacoes()) or (select privado.e_superadmin())));
create policy "A gestão guarda assinaturas"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'assinaturas' and (
    (storage.foldername(name))[1] in (select privado.minhas_organizacoes()) or (select privado.e_superadmin())));
create policy "A gestão troca assinaturas"
  on storage.objects for update to authenticated
  using (bucket_id = 'assinaturas' and (
    (storage.foldername(name))[1] in (select privado.minhas_organizacoes()) or (select privado.e_superadmin())));
create policy "A gestão apaga assinaturas"
  on storage.objects for delete to authenticated
  using (bucket_id = 'assinaturas' and (
    (storage.foldername(name))[1] in (select privado.minhas_organizacoes()) or (select privado.e_superadmin())));

-- --- Avisos de mudança ------------------------------------------------------------------
alter publication supabase_realtime add table public.modelos_proprios, public.modelos_em_uso, public.assinaturas;
