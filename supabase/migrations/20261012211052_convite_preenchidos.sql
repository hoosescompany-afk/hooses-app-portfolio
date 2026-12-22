-- O convite diz também quantos titulares já confirmaram os dados: a página de
-- confirmação diz "ainda falta o outro titular" sem dizer quem é.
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
      'preenchido_em', c.preenchido_em, 'dados', c.dados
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
    )
  )
  from public.convites c
  join public.rascunhos r on r.id = c.rascunho_id
  join public.unidades u on u.id = r.unidade_id
  join public.casas ca on ca.id = u.casa_id
  where c.token = chave_do_convite;
$$;
