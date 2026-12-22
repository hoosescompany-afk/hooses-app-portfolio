-- A empresa arrendatária, fase 2 (caderno docs/cadernos/2026-11-11-empresa-arrendataria.md, decisões 5 e 10): o
-- prazo abaixo de um ano com o motivo, e o lugar do modelo com empresa no convite.
--
-- Um contrato com uma empresa pode durar menos de um ano, para fins especiais transitórios (art. 1095.º, n.º 3, do
-- Código Civil), com o motivo escrito: a coluna motivo_do_prazo, e uma verificação adiada para o fim da transacção,
-- porque o gravar_rascunho de sempre insere a linha antes de o gravar_rascunho_com_empresa lhe pôr a empresa e o
-- motivo. A verificação lê a linha como está no fim, e não a do momento de cada escrita.
--
-- Nada aqui apaga. A restrição antiga (12 a 360 meses) e a dos lugares dos modelos próprios saem pelo editor de SQL
-- do Bruno (20261111183800_empresa_arrendataria_3_pelo_editor.sql): até lá, a base continua a recusar menos de 12
-- meses, e os modelos próprios nos dois lugares novos.

alter table public.rascunhos add column motivo_do_prazo text
  check (motivo_do_prazo = btrim(motivo_do_prazo) and char_length(motivo_do_prazo) between 1 and 500);

comment on column public.rascunhos.motivo_do_prazo is
  'Porque é que o contrato dura menos de um ano (art. 1095.º, n.º 3, do CC). Só com empresa e abaixo de 12 meses.';

create function privado.prazo_do_rascunho()
 returns trigger
 language plpgsql
 set search_path to ''
as $function$
declare
  r public.rascunhos;
begin
  select * into r from public.rascunhos x where x.id = new.id;
  if not found then
    return null;
  end if;
  if r.duracao_meses < 12 and (r.empresa_id is null or r.motivo_do_prazo is null) then
    raise exception 'Um contrato com menos de um ano só se faz com uma empresa arrendatária e com o motivo escrito (art. 1095.º, n.º 3, do Código Civil).'
      using errcode = 'P0001';
  end if;
  return null;
end;
$function$;

create constraint trigger rascunhos_prazo_curto
  after insert or update on public.rascunhos
  deferrable initially deferred
  for each row execute function privado.prazo_do_rascunho();

-- Gravar um rascunho com a empresa e o motivo do prazo: o gravar_rascunho de sempre, e os dois a seguir.
create or replace function public.gravar_rascunho_com_empresa(organizacao text, rascunho jsonb, convites jsonb)
 returns void
 language plpgsql
 set search_path to ''
as $function$
declare
  a_empresa text := nullif(rascunho ->> 'empresa_id', '');
  o_motivo text := nullif(btrim(coalesce(rascunho ->> 'motivo_do_prazo', '')), '');
begin
  perform public.gravar_rascunho(organizacao, rascunho, convites);
  update public.rascunhos r set empresa_id = a_empresa, motivo_do_prazo = o_motivo
  where r.id = rascunho ->> 'id' and r.organizacao_id = organizacao and r.assinado_em is null
    and (r.empresa_id is distinct from a_empresa or r.motivo_do_prazo is distinct from o_motivo);
end;
$function$;

-- O convite pergunta pelo lugar do modelo para saber se o contrato escreve o imposto do selo: com uma empresa, o
-- lugar é o da empresa ("quarto-empresa", "casa-empresa").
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
  cross join lateral (
    select case
      when r.empresa_id is not null then u.tipo || '-empresa'
      else u.tipo || '-' || case when t.titulares >= 2 then '2' else '1' end
    end as lugar
  ) l
  cross join lateral (
    select case
      when r.modelos is not null then (r.modelos ->> l.lugar)::integer
      else (select e.versao from public.modelos_em_uso e where e.organizacao_id = r.organizacao_id and e.lugar = l.lugar)
    end as versao
  ) m
  where c.token = chave_do_convite;
$function$;
