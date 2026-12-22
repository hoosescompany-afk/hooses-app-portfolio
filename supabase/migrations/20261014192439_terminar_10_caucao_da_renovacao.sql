-- Terminar e renovar um contrato: a caução passa para a renovação (caderno
-- docs/cadernos/2026-10-12-terminar-e-renovar.md, secção 5). Ao assinar um contrato que renova outro, o anterior
-- fica com a caução "devolvida" por inteiro no dia em que o novo começa, com o motivo, quando foi recebida e ainda não
-- foi devolvida nem liquidada; a app escreve no novo o dia em que a recebeu, o mesmo (rascunhos.ts, marcarAssinado).
-- Nenhum dinheiro entra nem sai. Antes, quem renovava ficava com a caução "por receber" no novo e "por devolver" no
-- anterior.

create or replace function public.assinar_rascunho(
  organizacao text, rascunho_id text, assinado_em text, ficheiro jsonb, renova_de text, convites jsonb, pessoas jsonb,
  contrato jsonb, titulares jsonb, documento jsonb
)
returns void
language plpgsql
set search_path = ''
as $function$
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

  -- A caução do contrato renovado passa para a renovação, quando a app a deu por recebida nela.
  if assinar_rascunho.renova_de is not null and nullif(contrato ->> 'caucao_recebida_em', '') is not null then
    update public.contratos k set caucao_devolvida = jsonb_build_object(
      'data', contrato ->> 'inicio', 'valor', k.caucao, 'motivo', 'Passou para o contrato que o renova.'
    )
    where k.id = assinar_rascunho.renova_de and k.organizacao_id = organizacao
      and k.caucao_recebida_em is not null and k.caucao_devolvida is null
      and not exists (
        select 1 from public.liquidacoes l where l.contrato_id = k.id and l.organizacao_id = k.organizacao_id
          and l.desfeita_em is null
      );
  end if;

  -- Quem criou conta no fim do formulário fica ligado à pessoa que passou a ser.
  perform privado.ligar_contas_do_rascunho(organizacao, assinar_rascunho.rascunho_id);
end;
$function$;
