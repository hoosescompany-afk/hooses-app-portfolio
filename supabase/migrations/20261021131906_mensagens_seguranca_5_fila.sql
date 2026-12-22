-- A segurança das mensagens, quinta parte (21 de outubro de 2026): os dois reparos da última verificação ao gatilho
-- da quarta parte.
--
-- 1. O gatilho e o envio fazem fila pela mesma chave (um bloqueio da transacção, por id de mensagem). Sem isso, num
--    armazenamento que não volta à regra no fim do carregamento, um carregamento que acabasse durante o envio podia
--    gravar antes de o envio ficar visível (o gatilho não via a mensagem) e depois de a função ler o ficheiro antigo.
-- 2. O gatilho deixa passar as marcas de apagado: com versões ligadas no contentor, apagar um ficheiro insere uma marca
--    em vez de tirar a linha, e o autor deixava de poder apagar o anexo que enviou, que a regra de apagar permite.

create or replace function privado.recusar_anexo_em_mensagem_enviada()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.bucket_id = 'anexos' and not coalesce(new.is_delete_marker, false) then
    perform pg_advisory_xact_lock(hashtextextended('anexos:' || split_part(new.name, '/', 2), 0));
    if privado.mensagem_existe(split_part(new.name, '/', 2)) then
      raise exception 'A pasta desta mensagem já não recebe ficheiros.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

create or replace trigger anexos_fechados_depois_do_envio
  before insert on storage.objects
  for each row when (new.bucket_id = 'anexos' and not coalesce(new.is_delete_marker, false))
  execute function privado.recusar_anexo_em_mensagem_enviada();

create or replace function privado.enviar_mensagem(mensagem jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  quem text := mensagem ->> 'autor_id';
  destino text := nullif(mensagem ->> 'para', '');
  id_da_mensagem text := mensagem ->> 'id';
  texto text := nullif(btrim(coalesce(mensagem ->> 'texto', '')), '');
  anexos jsonb := mensagem -> 'anexos';
  casa public.casas;
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  mora_hoje boolean;
begin
  if quem is null or quem = 'gestao' or not privado.pode_agir_como(quem) then
    raise exception 'Só o próprio residente escreve em seu nome.' using errcode = 'P0001';
  end if;
  select c.* into casa from public.casas c where c.id = mensagem ->> 'casa_id';
  if not found then
    raise exception 'Esta casa já não existe.' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public.contrato_titulares t
    join public.contratos k on k.id = t.contrato_id
    join public.unidades u on u.id = k.unidade_id and u.organizacao_id = k.organizacao_id
    where t.inquilino_id = quem and u.casa_id = casa.id
  ) then
    raise exception 'Esta casa não é a de quem escreve.' using errcode = 'P0001';
  end if;
  select exists (
    select 1 from public.contrato_titulares t
    join public.contratos k on k.id = t.contrato_id
    join public.unidades u on u.id = k.unidade_id and u.organizacao_id = k.organizacao_id
    where t.inquilino_id = quem and u.casa_id = casa.id and k.inicio <= hoje and coalesce(k.termina_em, k.fim) >= hoje
  ) into mora_hoje;
  if destino is null and not mora_hoje then
    raise exception 'Só quem mora na casa escreve no grupo dela.' using errcode = 'P0001';
  end if;
  if destino is not null and destino <> 'gestao' then
    if not mora_hoje or not exists (
      select 1 from public.contrato_titulares t
      join public.contratos k on k.id = t.contrato_id
      join public.unidades u on u.id = k.unidade_id and u.organizacao_id = k.organizacao_id
      where t.inquilino_id = destino and u.casa_id = casa.id and k.inicio <= hoje
        and coalesce(k.termina_em, k.fim) >= hoje
    ) then
      raise exception 'Só se fala à parte com quem mora na casa hoje.' using errcode = 'P0001';
    end if;
  end if;
  if coalesce(id_da_mensagem, '') !~ '^m-[a-z0-9]{10}$' then
    raise exception 'A mensagem não traz um identificador da app.' using errcode = 'P0001';
  end if;
  if anexos is not null and jsonb_typeof(anexos) not in ('array', 'null') then
    raise exception 'Os anexos desta mensagem não se lêem.' using errcode = 'P0001';
  end if;
  if texto is null and coalesce(jsonb_array_length(case when jsonb_typeof(anexos) = 'array' then anexos end), 0) = 0 then
    raise exception 'A mensagem está vazia.' using errcode = 'P0001';
  end if;
  if char_length(texto) > 4000 then
    raise exception 'A mensagem passa dos 4 000 caracteres.' using errcode = 'P0001';
  end if;
  -- A mesma chave do gatilho anexos_fechados_depois_do_envio: um carregamento que acaba ao mesmo tempo espera pelo
  -- envio, e então já vê a mensagem; ou acaba antes, e o envio lê o ficheiro dele.
  perform pg_advisory_xact_lock(hashtextextended('anexos:' || id_da_mensagem, 0));
  anexos := privado.anexos_conferidos(anexos, casa.organizacao_id, id_da_mensagem);
  insert into public.mensagens (id, organizacao_id, casa_id, autor_id, para, texto, anexos)
  values (id_da_mensagem, casa.organizacao_id, casa.id, quem, destino, texto, anexos);
  insert into privado.autoria_das_mensagens (mensagem_id, escrita_por) values (id_da_mensagem, (select auth.uid()));
end;
$$;
