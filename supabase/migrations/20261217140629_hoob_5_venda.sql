-- O questionário da venda (www.hooses.com/venda): entra direito no Hoob, na área Venda, sem tabela própria. Chama-a só a
-- função `venda-do-site`, com a chave de serviço, depois de conferir cada resposta.
-- Devolve 'gravado'; 'repetido' ao quarto pedido da mesma pessoa numa hora; e 'cheio' acima de 40 pedidos de todos.
create function public.receber_interesse_na_venda(p_casa text, p_nome text, p_email text, p_telefone text, p_avisos boolean,
  p_versao text, p_respostas jsonb) returns text language plpgsql security definer set search_path to '' as $$
declare
  v_email text := lower(btrim(p_email));
  v_hora timestamptz := now() - interval '1 hour';
begin
  -- Um pedido de cada vez, para a conta da hora ser certa e dois iguais não criarem a mesma pessoa.
  perform pg_advisory_xact_lock(hashtext('receber_interesse_na_venda'));
  if (select count(*) from public.hoob_movimentos m join public.hoob_pessoas p on p.id = m.pessoa_id
      where p.email = v_email and m.tipo = 'pedido' and m.area = 'venda' and m.quando >= v_hora) >= 3 then return 'repetido'; end if;
  if (select count(*) from public.hoob_movimentos m
      where m.tipo = 'pedido' and m.area = 'venda' and m.quando >= v_hora) >= 40 then return 'cheio'; end if;
  -- A versão do texto que a pessoa aceitou fica com a autorização, quando a dá.
  perform privado.hoob_receber_na_area('venda', p_casa, 'questionario', p_nome, v_email, p_telefone, p_avisos,
    'Questionário da venda (' || p_versao || ')', p_respostas, now());
  return 'gravado';
end $$;
revoke all on function public.receber_interesse_na_venda(text, text, text, text, boolean, text, jsonb) from public, anon, authenticated;
grant execute on function public.receber_interesse_na_venda(text, text, text, text, boolean, text, jsonb) to service_role;
