-- O questionário da consultoria (www.hooses.com/consultoria) chega ao Hoob, na área Consultoria. Como o da venda: três
-- pedidos por hora do mesmo email, quarenta por hora ao todo. Sem autorização para avisos, que a página não a pede.
-- POR APLICAR: só depois de o Bruno aprovar a publicação da página.
create function public.receber_pedido_de_consultoria(p_nome text, p_email text, p_telefone text, p_versao text, p_respostas jsonb)
returns text language plpgsql security definer set search_path to '' as $$
declare
  v_email text := lower(btrim(p_email));
  v_hora timestamptz := now() - interval '1 hour';
begin
  perform pg_advisory_xact_lock(hashtext('receber_pedido_de_consultoria'));
  if (select count(*) from public.hoob_movimentos m join public.hoob_pessoas p on coalesce(p.junta_a, p.id) = m.pessoa_id
      where p.email = v_email and m.tipo = 'pedido' and m.area = 'consultoria' and m.quando >= v_hora) >= 3 then return 'repetido'; end if;
  if (select count(*) from public.hoob_movimentos m
      where m.tipo = 'pedido' and m.area = 'consultoria' and m.quando >= v_hora) >= 40 then return 'cheio'; end if;
  perform privado.hoob_receber_na_area('consultoria', null, 'questionario', p_nome, v_email, p_telefone, false,
    'Questionário da consultoria (' || p_versao || ')', p_respostas, now());
  return 'gravado';
end $$;
revoke all on function public.receber_pedido_de_consultoria(text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.receber_pedido_de_consultoria(text, text, text, text, jsonb) to service_role;
