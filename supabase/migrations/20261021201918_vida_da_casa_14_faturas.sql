-- A vida da casa pela gestão, quarta parte (21 de outubro de 2026): as facturas da água, da luz e do gás (caderno
-- docs/cadernos/2026-10-21-a-vida-da-casa.md, decisões 2 a 4 e 20 a 23).
--
-- 1. Escrevem-se por funções, e não directamente na tabela: privado.gravar_fatura (carregar e mudar) e
--    privado.apagar_fatura. Conferem que quem escreve é da gestão da organização da casa (ou o super admin), que a
--    casa tem provisão de consumos (decisão 22), o id da app (ft- e dez símbolos, só ao carregar), a versão que a
--    folha abriu (0 numa nova), o período (o fim nunca antes do início, e nada depois de hoje, na hora de Lisboa), o
--    fecho (um mês real, um dos que o período toca: a app propõe o do início, decisão 20), o que cobre (a água, a
--    eletricidade, o gás, sem repetir), o fornecedor (1 a 200), o valor (maior do que zero, até 99 999,99 €, com
--    cêntimos no máximo) e o ficheiro, obrigatório (decisão 21: PDF, JPEG, PNG ou WebP, até 10 MB). A base escreve o
--    dia em que se carregou (carregada_em, só ao carregar: mudá-la mudava a renda onde o excedente entra), a versão e
--    quem escreveu (privado.autoria_das_faturas). O authenticated perde a escrita directa, e o anon a leitura.
-- 2. Sem sobrepor o mesmo consumo na mesma casa (decisão 23): a função confere-o, com um bloqueio por casa, e diz a
--    factura com que choca; três restrições de exclusão, uma por consumo, guardam o mesmo por baixo. As águas da
--    demonstração sobrepunham-se cinco dias por mês (do dia 1 ao dia 5 do mês seguinte): passam a começar no dia 6.
-- 3. Os ficheiros vão para o contentor privado faturas, em <organização>/<casa>/<factura>/<ficheiro>, só PDF, JPEG,
--    PNG e WebP (nunca image/*, que aceita SVG). A factura guarda o caminho, o id do ficheiro (objeto) e os bytes que
--    o armazenamento diz; um ficheiro novo tem de ser de quem grava. Lê-o a gestão da organização, e quem lê a
--    factura que o lista com aquele id (privado.ve_o_ficheiro_da_fatura). Guarda-o e apaga-o a gestão da
--    organização. Os PDF da demonstração continuam a ser ficheiros da app (ficheiro.url), e só ficam enquanto a
--    factura não trocar de ficheiro.
-- 4. Gravar devolve o caminho do ficheiro que deixou de se usar, e apagar o da factura apagada, para a app o apagar.
--    Apagar marca a factura (apagado_em), e não a tira da base.
-- 5. Quem lê (decisão 4): a gestão todas, também as apagadas (para o Realtime lhe avisar o apagar); quem tem na
--    casa um contrato em vigor ou por começar, as da casa; quem já saiu, as dos fechos que tocam um contrato seu
--    (o fecho inteiro, a casa e o mês: com só parte das facturas de um fecho, a conta do acerto saía outra). Até aqui
--    lia-as quem tivesse um contrato na casa, de qualquer tempo, também as que chegavam depois de sair.
-- 6. As restrições antigas do mês (que aceitava 2026-13) e do valor (que aceitava zero, que a app lê como "sem
--    dados") ficam, e as novas, mais apertadas, juntam-se-lhes.

-- As águas da demonstração, sem se sobreporem.
update public.faturas f
set inicio = f.inicio + 5
where f.organizacao_id = 'o-demonstracao' and f.casa_id = 'c1'
  and f.id in ('f-agua-2026-02', 'f-agua-2026-03', 'f-agua-2026-04', 'f-agua-2026-05', 'f-agua-2026-06',
    'f-agua-2026-07', 'f-agua-2026-08')
  and extract(day from f.inicio) = 1;

alter table public.faturas add column versao integer not null default 1;
alter table public.faturas add column criada_em timestamptz;
alter table public.faturas add column alterada_em timestamptz;
alter table public.faturas add column apagado_em timestamptz;
update public.faturas set criada_em = (carregada_em + time '12:00') at time zone 'Europe/Lisbon' where criada_em is null;
alter table public.faturas alter column criada_em set default now();
alter table public.faturas alter column criada_em set not null;

alter table public.faturas add constraint faturas_mes_real check (mes ~ '^[0-9]{4}-(0[1-9]|1[0-2])$');
alter table public.faturas add constraint faturas_valor_positivo check (valor > 0);
alter table public.faturas add constraint faturas_agua_sem_sobreposicao
  exclude using gist (casa_id with =, daterange(inicio, fim, '[]') with &&)
  where ('agua' = any (abrange) and apagado_em is null);
alter table public.faturas add constraint faturas_eletricidade_sem_sobreposicao
  exclude using gist (casa_id with =, daterange(inicio, fim, '[]') with &&)
  where ('eletricidade' = any (abrange) and apagado_em is null);
alter table public.faturas add constraint faturas_gas_sem_sobreposicao
  exclude using gist (casa_id with =, daterange(inicio, fim, '[]') with &&)
  where ('gas' = any (abrange) and apagado_em is null);

create table privado.autoria_das_faturas (
  fatura_id text primary key references public.faturas (id) on delete cascade,
  criado_por uuid references auth.users (id) on delete set null,
  criado_em timestamptz not null default now(),
  mudado_por uuid references auth.users (id) on delete set null,
  apagado_por uuid references auth.users (id) on delete set null
);
alter table privado.autoria_das_faturas enable row level security;
revoke all on table privado.autoria_das_faturas from public, anon, authenticated;

revoke insert, update, delete, truncate, trigger, references on public.faturas from anon, authenticated;
revoke select on public.faturas from anon;

-- As casas onde se tem um contrato em vigor ou por começar (que chegue a começar: um revogado antes do início acaba
-- na véspera dele). É a regra das instruções (privado.casas_com_instrucoes), aqui com o nome do que é.
create function privado.casas_onde_moro_ou_vou_morar()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select distinct u.casa_id from public.contratos k
  join public.unidades u on u.id = k.unidade_id and u.organizacao_id = k.organizacao_id
  where k.id in (select privado.contratos_que_tenho())
    and coalesce(k.termina_em, k.fim) >= (now() at time zone 'Europe/Lisbon')::date
    and coalesce(k.termina_em, k.fim) >= k.inicio;
$$;
revoke all on function privado.casas_onde_moro_ou_vou_morar() from public, anon;
grant execute on function privado.casas_onde_moro_ou_vou_morar() to authenticated;

-- Os fechos (a casa e o mês) com uma factura que toca o tempo de um contrato seu, até ao fim efectivo: os de quem já
-- saiu. Lê a tabela por inteiro (segurança definer), que a regra de leitura dela não se pode ler a si própria.
create function privado.fechos_do_meu_tempo()
returns table (casa_id text, mes text)
language sql
stable
security definer
set search_path = ''
as $$
  select distinct f.casa_id, f.mes from public.faturas f
  join public.unidades u on u.casa_id = f.casa_id and u.organizacao_id = f.organizacao_id
  join public.contratos k on k.unidade_id = u.id and k.organizacao_id = u.organizacao_id
  where k.id in (select privado.contratos_que_tenho())
    and coalesce(k.termina_em, k.fim) >= k.inicio
    and f.apagado_em is null
    and f.inicio <= coalesce(k.termina_em, k.fim)
    and f.fim >= k.inicio;
$$;
revoke all on function privado.fechos_do_meu_tempo() from public, anon;
grant execute on function privado.fechos_do_meu_tempo() to authenticated;

alter policy "A gestão lê faturas" on public.faturas
  using (
    organizacao_id in (select privado.minhas_organizacoes())
    or (select privado.e_superadmin())
    or (apagado_em is null and (
      casa_id in (select privado.casas_onde_moro_ou_vou_morar())
      or (casa_id, mes) in (select x.casa_id, x.mes from privado.fechos_do_meu_tempo() x))));

-- Os tipos de ficheiro, com os das facturas: o PDF e as fotografias que todos os browsers desenham.
create or replace function privado.tipos_de_ficheiro(tipo text)
returns text[]
language sql
immutable
set search_path = ''
as $$
  select case tipo
    when 'imagem' then array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif',
      'image/avif']
    when 'video' then array['video/mp4', 'video/webm', 'video/quicktime', 'video/3gpp', 'video/x-m4v']
    when 'audio' then array['audio/webm', 'audio/ogg', 'audio/mpeg', 'audio/mp3', 'audio/mp4', 'audio/aac', 'audio/wav',
      'audio/x-wav', 'audio/x-m4a']
    when 'documento' then array['application/pdf', 'text/plain', 'text/csv', 'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/vnd.oasis.opendocument.text', 'application/vnd.oasis.opendocument.spreadsheet',
      'application/vnd.oasis.opendocument.presentation', 'application/zip', 'application/x-zip-compressed']
    when 'instrucao-video' then array['video/mp4', 'video/webm']
    when 'instrucao-documento' then array['application/pdf']
    when 'fatura' then array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
    else array[]::text[]
  end;
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('faturas', 'faturas', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- O ficheiro de uma factura, conferido: o mesmo que já lá estava (também um da app, na demonstração), ou um ficheiro
-- novo na pasta desta factura, guardado por quem grava, do tipo e do tamanho certos.
create function privado.ficheiro_da_fatura(escrito jsonb, pasta text, existente jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  eu text := (select auth.uid())::text;
  nome text;
  caminho text;
  objeto uuid;
  tipo_do_ficheiro text;
  tamanho text;
begin
  if escrito is null or jsonb_typeof(escrito) is distinct from 'object' then
    raise exception 'Escolha o ficheiro da factura: o PDF, ou uma fotografia dela.' using errcode = 'P0001';
  end if;

  -- Um ficheiro da app (os PDF da demonstração): só o que já lá estava.
  if escrito ? 'url' then
    if existente is null or not (existente ? 'url') or existente ->> 'url' is distinct from escrito ->> 'url' then
      raise exception 'Este ficheiro não pertence a esta factura.' using errcode = 'P0001';
    end if;
    return existente;
  end if;

  caminho := case when jsonb_typeof(escrito -> 'caminho') = 'string' then escrito ->> 'caminho' end;
  if caminho is null or char_length(caminho) <= char_length(pasta) or left(caminho, char_length(pasta)) <> pasta
    or strpos(substr(caminho, char_length(pasta) + 1), '/') > 0 then
    raise exception 'Este ficheiro não pertence a esta factura.' using errcode = 'P0001';
  end if;

  -- O mesmo ficheiro que já lá estava, guardado por quem for: confere-se que ainda está guardado.
  if existente is not null and existente ->> 'caminho' = caminho then
    select o.metadata ->> 'mimetype' into tipo_do_ficheiro
    from storage.objects o
    where o.bucket_id = 'faturas' and o.name = caminho collate "C" and o.id::text = existente ->> 'objeto'
      and o.archived_at is null and not coalesce(o.is_delete_marker, false)
    limit 1;
    if tipo_do_ficheiro is null then
      raise exception 'O ficheiro desta factura já não está guardado. Escolha-o outra vez.' using errcode = 'P0001';
    end if;
    return existente;
  end if;

  nome := case when jsonb_typeof(escrito -> 'nome') = 'string' then btrim(escrito ->> 'nome') end;
  if coalesce(nome, '') = '' then
    raise exception 'O ficheiro não tem nome.' using errcode = 'P0001';
  end if;
  if char_length(nome) > 255 then
    raise exception 'O nome do ficheiro passa dos 255 caracteres.' using errcode = 'P0001';
  end if;
  if eu is not null then
    select o.id, o.metadata ->> 'mimetype', o.metadata ->> 'size' into objeto, tipo_do_ficheiro, tamanho
    from storage.objects o
    where o.bucket_id = 'faturas' and o.name = caminho collate "C" and o.owner_id = eu
      and o.archived_at is null and not coalesce(o.is_delete_marker, false)
    limit 1;
  end if;
  if objeto is null then
    raise exception 'Este ficheiro não pertence a esta factura.' using errcode = 'P0001';
  end if;
  if tipo_do_ficheiro is null
    or not (lower(regexp_replace(split_part(tipo_do_ficheiro, ';', 1), '^\s+|\s+$', '', 'g'))
      = any (privado.tipos_de_ficheiro('fatura'))) then
    raise exception 'O ficheiro % não é um PDF nem uma fotografia em JPEG, PNG ou WebP.', nome using errcode = 'P0001';
  end if;
  if tamanho is null or tamanho !~ '^[0-9]{1,12}$' then
    raise exception 'Este ficheiro não pertence a esta factura.' using errcode = 'P0001';
  end if;
  if tamanho::bigint > 10485760 then
    raise exception 'O ficheiro % passa dos 10 MB.', nome using errcode = 'P0001';
  end if;
  return jsonb_build_object('nome', nome, 'caminho', caminho, 'objeto', objeto::text, 'bytes', tamanho::bigint);
end;
$$;
revoke all on function privado.ficheiro_da_fatura(jsonb, text, jsonb) from public, anon, authenticated;

-- Carregar uma factura nova, ou mudar uma que já existe. Devolve o caminho do ficheiro que deixou de se usar.
create function privado.gravar_fatura(fatura jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  eu uuid := (select auth.uid());
  id_da_fatura text := fatura ->> 'id';
  casa public.casas;
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  inicio_escrito date;
  fim_escrito date;
  mes_escrito text := fatura ->> 'mes';
  abrange_escrito text[];
  fornecedor_escrito text := btrim(coalesce(fatura ->> 'fornecedor', ''));
  valor_escrito numeric;
  ficheiro_escrito jsonb;
  versao_aberta integer;
  existente public.faturas;
  outra public.faturas;
  consumo text;
begin
  if eu is null then
    raise exception 'Entre na sua conta para carregar uma factura.' using errcode = 'P0001';
  end if;
  select c.* into casa from public.casas c where c.id = fatura ->> 'casa_id' for share;
  if not found then
    raise exception 'Esta casa já não existe.' using errcode = 'P0001';
  end if;
  if not (casa.organizacao_id in (select privado.minhas_organizacoes()) or privado.e_superadmin()) then
    raise exception 'Só a gestão da casa carrega facturas.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.unidades u where u.casa_id = casa.id and u.organizacao_id = casa.organizacao_id
      and u.provisao_de_consumos > 0) then
    raise exception 'Nesta casa a água, a luz e o gás estão em nome de quem lá mora: não há facturas a carregar.'
      using errcode = 'P0001';
  end if;

  -- O que cobre: a água, a eletricidade e o gás, sem repetir.
  if jsonb_typeof(fatura -> 'abrange') is distinct from 'array'
    or exists (select 1 from jsonb_array_elements(fatura -> 'abrange') x where jsonb_typeof(x) <> 'string') then
    raise exception 'Escolha o que a factura cobre: a água, a eletricidade ou o gás.' using errcode = 'P0001';
  end if;
  select array_agg(c order by array_position(array['agua', 'eletricidade', 'gas'], c)) into abrange_escrito
  from (select distinct x as c from jsonb_array_elements_text(fatura -> 'abrange') x) y;
  if abrange_escrito is null or not (abrange_escrito <@ array['agua', 'eletricidade', 'gas']) then
    raise exception 'Escolha o que a factura cobre: a água, a eletricidade ou o gás.' using errcode = 'P0001';
  end if;

  -- O período.
  if coalesce(fatura ->> 'inicio', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    or coalesce(fatura ->> 'fim', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
    raise exception 'Escreva o período da factura: o primeiro e o último dia.' using errcode = 'P0001';
  end if;
  begin
    inicio_escrito := (fatura ->> 'inicio')::date;
    fim_escrito := (fatura ->> 'fim')::date;
  exception when others then
    raise exception 'O período da factura não se lê.' using errcode = 'P0001';
  end;
  if fim_escrito < inicio_escrito then
    raise exception 'A factura acaba antes de começar.' using errcode = 'P0001';
  end if;
  if fim_escrito > hoje then
    raise exception 'A factura não pode acabar depois de hoje.' using errcode = 'P0001';
  end if;

  -- O fecho: um dos meses que o período toca.
  if coalesce(mes_escrito, '') !~ '^[0-9]{4}-(0[1-9]|1[0-2])$'
    or mes_escrito < to_char(inicio_escrito, 'YYYY-MM') or mes_escrito > to_char(fim_escrito, 'YYYY-MM') then
    raise exception 'O fecho tem de ser um dos meses que a factura cobre.' using errcode = 'P0001';
  end if;

  if fornecedor_escrito = '' then
    raise exception 'Escreva o fornecedor.' using errcode = 'P0001';
  end if;
  if char_length(fornecedor_escrito) > 200 then
    raise exception 'O fornecedor passa dos 200 caracteres.' using errcode = 'P0001';
  end if;

  if jsonb_typeof(fatura -> 'valor') is distinct from 'number' then
    raise exception 'Escreva o valor da factura.' using errcode = 'P0001';
  end if;
  valor_escrito := (fatura ->> 'valor')::numeric;
  if valor_escrito <= 0 then
    raise exception 'O valor tem de ser maior do que zero.' using errcode = 'P0001';
  end if;
  if valor_escrito > 99999.99 then
    raise exception 'O valor passa dos %.', privado.euros(99999.99) using errcode = 'P0001';
  end if;
  if valor_escrito <> round(valor_escrito, 2) then
    raise exception 'O valor leva cêntimos, no máximo.' using errcode = 'P0001';
  end if;

  if jsonb_typeof(fatura -> 'versao') = 'number' then
    versao_aberta := (fatura ->> 'versao')::integer;
  end if;

  -- Uma gravação de cada vez por casa: a sobreposição confere-se contra o que as outras deixaram.
  perform pg_advisory_xact_lock(hashtextextended('faturas:' || casa.id, 0));
  select f.* into existente from public.faturas f where f.id = id_da_fatura for update;
  if found then
    if existente.casa_id <> casa.id or existente.apagado_em is not null then
      raise exception 'Esta factura já não existe. Feche a folha.' using errcode = 'P0001';
    end if;
  else
    -- A folha de uma factura que já existia e entretanto se apagou não a carrega outra vez.
    if versao_aberta is not null and versao_aberta > 0 then
      raise exception 'Esta factura já não existe. Feche a folha.' using errcode = 'P0001';
    end if;
    if coalesce(id_da_fatura, '') !~ '^ft-[a-z0-9]{10}$' then
      raise exception 'A factura não traz um identificador da app.' using errcode = 'P0001';
    end if;
  end if;

  -- O ficheiro, obrigatório. Numa folha desactualizada, o que não bate diz-se com a frase da versão.
  if existente.id is not null and versao_aberta is not null and versao_aberta <> existente.versao then
    begin
      ficheiro_escrito := privado.ficheiro_da_fatura(fatura -> 'ficheiro',
        casa.organizacao_id || '/' || casa.id || '/' || id_da_fatura || '/', existente.ficheiro);
    exception when sqlstate 'P0001' then
      if versao_aberta = 0 then
        raise exception 'Esta factura já foi carregada. Feche a folha e abra-a na lista para a mudar.'
          using errcode = 'P0001';
      end if;
      raise exception 'Esta factura mudou entretanto noutro sítio. Feche a folha e abra-a outra vez para ver como está.'
        using errcode = 'P0001';
    end;
  else
    ficheiro_escrito := privado.ficheiro_da_fatura(fatura -> 'ficheiro',
      casa.organizacao_id || '/' || casa.id || '/' || id_da_fatura || '/',
      case when existente.id is not null then existente.ficheiro end);
  end if;

  if existente.id is not null then
    -- O que já lá está: nada a mudar.
    if existente.mes = mes_escrito and existente.inicio = inicio_escrito and existente.fim = fim_escrito
      and existente.abrange = abrange_escrito and existente.fornecedor = fornecedor_escrito
      and existente.valor = valor_escrito and existente.ficheiro is not distinct from ficheiro_escrito then
      return null;
    end if;
    if versao_aberta = 0 then
      raise exception 'Esta factura já foi carregada. Feche a folha e abra-a na lista para a mudar.'
        using errcode = 'P0001';
    end if;
    if versao_aberta is not null and versao_aberta <> existente.versao then
      raise exception 'Esta factura mudou entretanto noutro sítio. Feche a folha e abra-a outra vez para ver como está.'
        using errcode = 'P0001';
    end if;
  end if;

  -- Sem sobrepor o mesmo consumo na mesma casa.
  select f.* into outra from public.faturas f
  where f.casa_id = casa.id and f.apagado_em is null and f.id <> coalesce(id_da_fatura, '')
    and f.abrange && abrange_escrito and f.inicio <= fim_escrito and f.fim >= inicio_escrito
  order by f.inicio
  limit 1;
  if found then
    consumo := (select c from unnest(array['agua', 'eletricidade', 'gas']) c
      where c = any (outra.abrange) and c = any (abrange_escrito) limit 1);
    raise exception '% desta casa já tem uma factura de % a % (%). Uma factura não se sobrepõe a outra do mesmo consumo: acerte o período, ou mude a outra.',
      case consumo when 'agua' then 'A água' when 'eletricidade' then 'A eletricidade' else 'O gás' end,
      privado.dia(outra.inicio), privado.dia(outra.fim), outra.fornecedor
      using errcode = 'P0001';
  end if;

  begin
    if existente.id is not null then
      update public.faturas f
      set mes = mes_escrito,
          inicio = inicio_escrito,
          fim = fim_escrito,
          abrange = abrange_escrito,
          fornecedor = fornecedor_escrito,
          valor = valor_escrito,
          ficheiro = ficheiro_escrito,
          versao = existente.versao + 1,
          alterada_em = now()
      where f.id = id_da_fatura;
    else
      insert into public.faturas (id, organizacao_id, casa_id, mes, inicio, fim, abrange, fornecedor, valor,
        carregada_em, ficheiro)
      values (id_da_fatura, casa.organizacao_id, casa.id, mes_escrito, inicio_escrito, fim_escrito, abrange_escrito,
        fornecedor_escrito, valor_escrito, hoje, ficheiro_escrito);
    end if;
  exception when exclusion_violation then
    raise exception 'Esta factura sobrepõe-se a outra do mesmo consumo nesta casa: acerte o período.'
      using errcode = 'P0001';
  end;

  if existente.id is not null then
    insert into privado.autoria_das_faturas (fatura_id, mudado_por) values (id_da_fatura, eu)
    on conflict (fatura_id) do update set mudado_por = excluded.mudado_por;
    -- O ficheiro que deixou de se usar, para a app o apagar.
    if existente.ficheiro ? 'caminho'
      and existente.ficheiro ->> 'caminho' is distinct from ficheiro_escrito ->> 'caminho' then
      return existente.ficheiro ->> 'caminho';
    end if;
    return null;
  end if;
  insert into privado.autoria_das_faturas (fatura_id, criado_por) values (id_da_fatura, eu);
  return null;
end;
$$;
revoke all on function privado.gravar_fatura(jsonb) from public, anon;
grant execute on function privado.gravar_fatura(jsonb) to authenticated;

create function public.gravar_fatura(fatura jsonb)
returns text
language sql
set search_path = ''
as $$ select privado.gravar_fatura(fatura); $$;
revoke all on function public.gravar_fatura(jsonb) from public, anon;
grant execute on function public.gravar_fatura(jsonb) to authenticated;

-- Apagar uma factura: marca-a, e devolve o caminho do ficheiro dela.
create function privado.apagar_fatura(qual text, versao_aberta integer)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  eu uuid := (select auth.uid());
  existente public.faturas;
begin
  select f.* into existente from public.faturas f where f.id = qual;
  if not found or not (existente.organizacao_id in (select privado.minhas_organizacoes()) or privado.e_superadmin()) then
    raise exception 'Esta factura já não existe.' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('faturas:' || existente.casa_id, 0));
  select f.* into existente from public.faturas f where f.id = qual for update;
  if not found or existente.apagado_em is not null then
    raise exception 'Esta factura já não existe.' using errcode = 'P0001';
  end if;
  if versao_aberta is not null and versao_aberta <> existente.versao then
    raise exception 'Esta factura mudou entretanto noutro sítio. Feche a folha e abra-a outra vez para ver como está.'
      using errcode = 'P0001';
  end if;
  update public.faturas f set apagado_em = now(), versao = existente.versao + 1 where f.id = qual;
  insert into privado.autoria_das_faturas (fatura_id, apagado_por) values (qual, eu)
  on conflict (fatura_id) do update set apagado_por = excluded.apagado_por;
  return existente.ficheiro ->> 'caminho';
end;
$$;
revoke all on function privado.apagar_fatura(text, integer) from public, anon;
grant execute on function privado.apagar_fatura(text, integer) to authenticated;

create function public.apagar_fatura(qual text, versao_aberta integer)
returns text
language sql
set search_path = ''
as $$ select privado.apagar_fatura(qual, versao_aberta); $$;
revoke all on function public.apagar_fatura(text, integer) from public, anon;
grant execute on function public.apagar_fatura(text, integer) to authenticated;

-- Os ficheiros das facturas, no armazenamento.

-- A pasta de uma factura onde quem está pode guardar: <organização>/<casa>/<factura>/, de uma casa de uma organização
-- que gere, e de uma factura que existe nessa casa ou com um id da app. O parâmetro lê-se por $1: o nome dele
-- confundia-se com a coluna nome da casa (privado.pasta_de_instrucao_que_gero, na migração vida_da_casa_11).
create function privado.pasta_de_fatura_que_gero(nome text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select array_length(storage.foldername($1), 1) = 3
    and ((storage.foldername($1))[1] in (select privado.minhas_organizacoes()) or privado.e_superadmin())
    and exists (select 1 from public.casas c
      where c.id = (storage.foldername($1))[2] and c.organizacao_id = (storage.foldername($1))[1])
    and ((storage.foldername($1))[3] ~ '^ft-[a-z0-9]{10}$'
      or exists (select 1 from public.faturas f
        where f.id = (storage.foldername($1))[3] and f.casa_id = (storage.foldername($1))[2]
          and f.apagado_em is null));
$$;
revoke all on function privado.pasta_de_fatura_que_gero(text) from public, anon;
grant execute on function privado.pasta_de_fatura_que_gero(text) to authenticated;

-- Quem lê a factura que lista o ficheiro, com aquele id, lê o ficheiro. Corre com os privilégios de quem lê: a regra
-- de leitura das facturas decide.
create function privado.ve_o_ficheiro_da_fatura(nome text, objeto uuid)
returns boolean
language sql
stable
cost 1000
set search_path = ''
as $$
  select exists (
    select 1 from public.faturas f
    where f.id = split_part($1, '/', 3)
      and f.casa_id = split_part($1, '/', 2)
      and f.organizacao_id = split_part($1, '/', 1)
      and f.apagado_em is null
      and f.ficheiro @> jsonb_build_object('caminho', $1, 'objeto', $2::text));
$$;
revoke all on function privado.ve_o_ficheiro_da_fatura(text, uuid) from public, anon;
grant execute on function privado.ve_o_ficheiro_da_fatura(text, uuid) to authenticated;

create policy "A gestão guarda os ficheiros das facturas"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'faturas'
    and owner_id = (select auth.uid())::text
    and privado.pasta_de_fatura_que_gero(name));

create policy "A gestão e a casa lêem os ficheiros das facturas"
  on storage.objects for select to authenticated
  using (bucket_id = 'faturas' and (
    (storage.foldername(name))[1] in (select privado.minhas_organizacoes())
    or (select privado.e_superadmin())
    or ((storage.foldername(name))[2] in (select privado.casas_onde_moro())
      and privado.ve_o_ficheiro_da_fatura(name, id))));

create policy "A gestão apaga os ficheiros das facturas"
  on storage.objects for delete to authenticated
  using (bucket_id = 'faturas' and (
    (storage.foldername(name))[1] in (select privado.minhas_organizacoes())
    or (select privado.e_superadmin())));
