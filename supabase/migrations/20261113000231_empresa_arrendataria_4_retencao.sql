-- A empresa arrendatária, fase 3: a retenção na fonte (caderno
-- docs/cadernos/2026-11-11-empresa-arrendataria.md, decisão 6).
--
-- A retenção vive no contrato, e não só na empresa: a dispensa do art. 101.º-B
-- do CIRS é do senhorio, e o residente, que não lê as empresas, tem de contar o
-- mesmo que a gestão. Fixa-se ao nascer o contrato, a partir da empresa (ou do
-- contrato que renova, com a mesma empresa), e a gestão muda-a por uma função.
-- Sem instruções que apaguem, para o conector a aplicar.

alter table public.contratos add column if not exists retem_na_fonte boolean not null default false;

comment on column public.contratos.retem_na_fonte is
  'Se a empresa arrendatária retém IRS na fonte sobre a renda habitacional (art. 101.º do CIRS). Só com empresa.';

alter table public.contratos add constraint contratos_retencao_so_com_empresa
  check (not retem_na_fonte or empresa_id is not null);

-- O SELECT de contratos é de tabela; o INSERT é por coluna.
grant insert (retem_na_fonte) on public.contratos to authenticated;

-- Assinar e importar: a retenção que a app manda, ou, sem ela, a do contrato
-- que este renova com a mesma empresa, ou a da empresa.
create or replace function privado.gravar_contrato(organizacao text, contrato jsonb, titulares jsonb, documento jsonb)
 returns void
 language sql
 set search_path to ''
as $function$
  insert into public.contratos (
    id, organizacao_id, unidade_id, inicio, fim, renda_habitacional, provisao_de_consumos, taxa_de_servicos, caucao,
    renova_de, caucao_recebida_em, caucao_devolvida, comunicado_as_financas, origem, celebrado_em, importado_em,
    ficheiro, renova_automaticamente, empresa_id, retem_na_fonte
  )
  select x.id, organizacao, x.unidade_id, x.inicio, x.fim, x.renda_habitacional, x.provisao_de_consumos,
    x.taxa_de_servicos, x.caucao, x.renova_de, x.caucao_recebida_em, x.caucao_devolvida, x.comunicado_as_financas,
    x.origem, x.celebrado_em, x.importado_em, x.ficheiro, coalesce(x.renova_automaticamente, false), x.empresa_id,
    case when x.empresa_id is null then false else coalesce(
      x.retem_na_fonte,
      (select k.retem_na_fonte from public.contratos k
        where k.id = x.renova_de and k.organizacao_id = organizacao and k.empresa_id = x.empresa_id),
      (select e.retem_na_fonte from public.empresas e
        where e.id = x.empresa_id and e.organizacao_id = organizacao),
      true
    ) end
  from jsonb_to_record(contrato) as x(
    id text, unidade_id text, inicio date, fim date, renda_habitacional numeric, provisao_de_consumos numeric,
    taxa_de_servicos numeric, caucao numeric, renova_de text, caucao_recebida_em date, caucao_devolvida jsonb,
    comunicado_as_financas date, origem text, celebrado_em date, importado_em text, ficheiro jsonb,
    renova_automaticamente boolean, empresa_id text, retem_na_fonte boolean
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

-- A renovação registada na ficha (por aditamento, ou a automática) leva a
-- empresa e a retenção do contrato que renova.
create or replace function privado.empresa_da_renovacao()
 returns trigger
 language plpgsql
 set search_path to ''
as $function$
declare
  anterior public.contratos;
begin
  if new.renova_de is not null and new.aditamento_em is not null then
    select * into anterior from public.contratos k
    where k.id = new.renova_de and k.organizacao_id = new.organizacao_id;
    if found then
      if new.empresa_id is null then
        new.empresa_id := anterior.empresa_id;
      end if;
      if new.empresa_id is not null and new.empresa_id = anterior.empresa_id then
        new.retem_na_fonte := anterior.retem_na_fonte;
      end if;
    end if;
  end if;
  return new;
end;
$function$;

-- A gestão muda a retenção de um contrato: a dispensa do senhorio.
create or replace function public.mudar_retencao_do_contrato(qual text, retem boolean)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  k public.contratos;
begin
  k := privado.contrato_da_gestao(qual, 'Só a gestão do contrato o muda.');
  if k.empresa_id is null then
    raise exception 'Só um contrato com uma empresa arrendatária tem retenção na fonte.' using errcode = 'P0001';
  end if;
  if retem is null then
    raise exception 'Diga se a empresa retém IRS na fonte.' using errcode = 'P0001';
  end if;
  update public.contratos set retem_na_fonte = retem where id = k.id and organizacao_id = k.organizacao_id;
end;
$function$;

revoke execute on function public.mudar_retencao_do_contrato(text, boolean) from public, anon;
grant execute on function public.mudar_retencao_do_contrato(text, boolean) to authenticated;
