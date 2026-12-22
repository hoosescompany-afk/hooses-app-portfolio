-- As facturas depois da revisão adversarial (21 de outubro de 2026). O que ela confirmou em vida_da_casa_14:
--
-- 1. A casa "com provisão" lia-se só do preço pedido das unidades, que muda daqui em diante: pôr a provisão dos quartos
--    a zero deixava a gestão sem poder carregar as facturas de quem ainda a paga. Conta também um contrato da casa que
--    a paga (que chegou a começar).
-- 2. Passar a casa a inteira deixava as facturas da casa por quartos na base, sem ninguém as poder mudar, e lidas por
--    quem viesse morar. Um gatilho recusa a mudança enquanto a casa tiver facturas (a folha da casa di-lo antes).
-- 3. As frases da base passam a ser as da folha (as datas campo a campo, os cêntimos, e a fotografia em HEIC).

create or replace function privado.ficheiro_da_fatura(escrito jsonb, pasta text, existente jsonb)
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
  if lower(split_part(coalesce(tipo_do_ficheiro, ''), ';', 1)) in ('image/heic', 'image/heif') then
    raise exception 'Esta fotografia está em HEIC, que nem todos os browsers mostram: tire-a em JPEG, ou guarde a factura em PDF.'
      using errcode = 'P0001';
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

create or replace function privado.gravar_fatura(fatura jsonb)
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
  -- Com provisão: alguma unidade a pede hoje, ou algum contrato da casa a paga (o preço pedido muda daqui em diante,
  -- e os contratos assinados ficam com o que se acordou).
  if not exists (select 1 from public.unidades u where u.casa_id = casa.id and u.organizacao_id = casa.organizacao_id
      and u.provisao_de_consumos > 0)
    and not exists (select 1 from public.contratos k
      join public.unidades u on u.id = k.unidade_id and u.organizacao_id = k.organizacao_id
      where u.casa_id = casa.id and u.organizacao_id = casa.organizacao_id and k.provisao_de_consumos > 0
        and coalesce(k.termina_em, k.fim) >= k.inicio) then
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

  -- O período, dia a dia, com as frases da folha (gestao/faturas.ts).
  if coalesce(fatura ->> 'inicio', '') = '' then
    raise exception 'Escreva o primeiro dia da factura.' using errcode = 'P0001';
  end if;
  if coalesce(fatura ->> 'fim', '') = '' then
    raise exception 'Escreva o último dia da factura.' using errcode = 'P0001';
  end if;
  begin
    if (fatura ->> 'inicio') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
      raise exception using errcode = '22007';
    end if;
    inicio_escrito := (fatura ->> 'inicio')::date;
  exception when others then
    raise exception 'O primeiro dia não se lê.' using errcode = 'P0001';
  end;
  begin
    if (fatura ->> 'fim') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
      raise exception using errcode = '22007';
    end if;
    fim_escrito := (fatura ->> 'fim')::date;
  exception when others then
    raise exception 'O último dia não se lê.' using errcode = 'P0001';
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
    raise exception 'O valor não se lê: escreva-o como 47,83, com cêntimos no máximo.' using errcode = 'P0001';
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

-- A casa passada a inteira não leva facturas: uma casa arrendada inteira não as tem pela gestão (decisão 22).
create function privado.faturas_da_casa_inteira()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.faturas f where f.casa_id = new.id and f.apagado_em is null) then
    raise exception 'Esta casa tem facturas da água, da luz ou do gás carregadas, que uma casa arrendada inteira não tem pela gestão: apague-as primeiro na Utilização, separador Consumos.'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function privado.faturas_da_casa_inteira() from public, anon, authenticated;
create trigger faturas_da_casa_inteira
  before update of regime on public.casas
  for each row when (old.regime is distinct from new.regime and new.regime = 'inteira')
  execute function privado.faturas_da_casa_inteira();
