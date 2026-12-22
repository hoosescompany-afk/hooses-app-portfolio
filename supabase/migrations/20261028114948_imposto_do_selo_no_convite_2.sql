-- O imposto do selo na ligação do convite, segunda parte (28 de outubro de 2026). O
-- texto da Hooses não tem versões, e um rascunho gerado antes deste dia enviou um
-- contrato sem a cláusula: a ligação não lha atribui, como os ecrãs da gestão
-- (DESDE_O_IMPOSTO_DO_SELO, em src/contratacao/impostoDoSelo.ts). O resto fica
-- como na primeira parte (20261028114311_imposto_do_selo_no_convite.sql).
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
      )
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
