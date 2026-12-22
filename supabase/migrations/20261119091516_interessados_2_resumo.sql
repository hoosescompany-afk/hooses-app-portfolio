-- Os interessados, segunda parte: no registar_interesse, a variável do resumo do email chamava-se como a coluna
-- `resumo` da lista de não contactar, e a função recusava-se a correr ("column reference is ambiguous"). Chama-se agora
-- `email_resumido`, que não é o nome de nenhuma coluna (nem `resumo` nem `resumo_do_email`, das entradas do formulário).

create or replace function public.registar_interesse(chave_da_ligacao text, dados jsonb, armadilha text, segundos numeric,
  origem text)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  l public.ligacoes_de_interesse;
  gestora jsonb;
  p jsonb;
  email_resumido text;
  falso text := 'pc-' || substr(privado.ligacao_ao_acaso(), 1, 10);
  novo text;
  recusa text;
  quer boolean := coalesce((dados ->> 'consentimento')::boolean, false);
  canais text[] := '{}';
begin
  select * into l from public.ligacoes_de_interesse where chave = chave_da_ligacao and char_length(chave_da_ligacao) = 24;
  if not found then raise exception 'Esta ligação não abre nenhum formulário.' using errcode = 'P0001'; end if;
  gestora := privado.gestora_do_formulario(l.organizacao_id);
  if gestora is null then
    raise exception 'Este formulário ainda não está pronto. Fale com quem lhe deu a ligação.' using errcode = 'P0001';
  end if;
  if origem is null or not (origem in ('https://app.hooses.com', 'https://hooses-app.vercel.app')
    or origem ~ '^http://(localhost|127\.0\.0\.1):[0-9]{2,5}$') then
    raise exception 'Este formulário só se envia a partir da app.' using errcode = 'P0001';
  end if;

  -- Os limites contam-se uma ligação de cada vez.
  perform pg_advisory_xact_lock(hashtextextended('formulario:' || l.id, 0));

  if l.desligada_em is not null then recusa := 'desligada';
  elsif coalesce(armadilha, '') <> '' then recusa := 'armadilha';
  elsif coalesce(segundos, 0) < 3 then recusa := 'tempo';
  end if;

  p := privado.pedido_arrumado(l.organizacao_id, dados, true);
  if coalesce((dados ->> 'maior')::boolean, false) is false then
    raise exception 'Para pedir um quarto tem de ter 18 anos ou mais.' using errcode = 'P0001';
  end if;
  if quer then
    if jsonb_typeof(dados -> 'canais') = 'array' then
      select coalesce(array_agg(distinct x order by x), '{}') into canais from jsonb_array_elements_text(dados -> 'canais') x;
    end if;
    if canais = '{}' or not canais <@ array['email', 'whatsapp'] then
      raise exception 'Escolha por onde quer receber os outros quartos.' using errcode = 'P0001';
    end if;
  end if;
  email_resumido := privado.resumo_do_contacto(l.organizacao_id, p ->> 'email');

  if recusa is null and (select count(*) from public.entradas_do_formulario e
      where e.ligacao_id = l.id and e.recusa is null and e.quando > now() - interval '1 hour') >= 30 then
    recusa := 'limite';
  end if;
  if recusa is null and (select count(*) from public.entradas_do_formulario e
      where e.organizacao_id = l.organizacao_id and e.resumo_do_email = email_resumido and e.recusa is null
        and e.quando > now() - interval '1 day') >= 3 then
    recusa := 'limite';
  end if;
  if recusa is null and not quer and exists (select 1 from public.nao_contactar n
      where n.organizacao_id = l.organizacao_id and n.resumo in (email_resumido,
        privado.resumo_do_contacto(l.organizacao_id, privado.telemovel_canonico(p ->> 'telemovel')))) then
    recusa := 'nao_contactar';
  end if;

  insert into public.entradas_do_formulario (organizacao_id, ligacao_id, resumo_do_email, recusa)
  values (l.organizacao_id, l.id, email_resumido, recusa);
  if recusa is not null then return jsonb_build_object('pedido', falso); end if;

  novo := falso;
  insert into public.pedidos_por_confirmar (id, organizacao_id, ligacao_id, token, email, dados, origem)
  values (novo, l.organizacao_id, l.id, privado.ligacao_ao_acaso(), p ->> 'email',
    p || jsonb_build_object('consentimento', quer, 'canais', to_jsonb(canais),
      'canal', coalesce(l.canal, p ->> 'canal', 'outro'),
      'casas', case when l.casa_id is not null and (p -> 'casas') = '[]'::jsonb then jsonb_build_array(l.casa_id)
        else p -> 'casas' end),
    origem);
  return jsonb_build_object('pedido', novo);
end $$;
revoke all on function public.registar_interesse(text, jsonb, text, numeric, text) from public;
grant execute on function public.registar_interesse(text, jsonb, text, numeric, text) to anon, authenticated;
