-- Os códigos de acesso, uma correcção (21 de outubro de 2026): em privado.gravar_codigo, juntar ao que mudou
-- ("nome", "quarto", …) com array_append, e não com ||, que lia a palavra como uma lista e recusava qualquer
-- mudança que não fosse só de valores. Apanhado no ensaio, antes de a app a usar.

create or replace function privado.gravar_codigo(codigo jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  eu uuid := (select auth.uid());
  id_do_codigo text := codigo ->> 'id';
  casa public.casas;
  familia_escrita text := codigo ->> 'familia';
  nome_escrito text := btrim(coalesce(codigo ->> 'nome', ''));
  unidade_escrita text := nullif(codigo ->> 'unidade_id', '');
  nota_escrita text := nullif(btrim(coalesce(codigo ->> 'nota', '')), '');
  campos_escritos jsonb;
  versao_aberta integer;
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  existente public.codigos;
  valores_mudados text[];
  outros_mudados text[] := '{}';
begin
  if eu is null then
    raise exception 'Entre na sua conta para mudar os códigos de acesso.' using errcode = 'P0001';
  end if;
  select c.* into casa from public.casas c where c.id = codigo ->> 'casa_id';
  if not found then
    raise exception 'Esta casa já não existe.' using errcode = 'P0001';
  end if;
  if not privado.gere_os_codigos(casa.organizacao_id) then
    raise exception 'Só quem gere a casa muda os códigos de acesso.' using errcode = 'P0001';
  end if;
  if familia_escrita is null or familia_escrita not in ('porta', 'cacifo', 'rede', 'servico') then
    raise exception 'Escolha o que o código abre: uma porta, um cacifo, a rede ou um serviço.' using errcode = 'P0001';
  end if;
  if nome_escrito = '' then
    raise exception 'O código precisa de um nome.' using errcode = 'P0001';
  end if;
  if char_length(nome_escrito) > 120 then
    raise exception 'O nome passa dos 120 caracteres.' using errcode = 'P0001';
  end if;
  if unidade_escrita is not null and not exists (
    select 1 from public.unidades u where u.id = unidade_escrita and u.casa_id = casa.id and u.tipo = 'quarto') then
    raise exception 'Este quarto não é desta casa.' using errcode = 'P0001';
  end if;
  campos_escritos := privado.campos_do_codigo(codigo -> 'campos');
  if char_length(coalesce(nota_escrita, '')) > 1000 then
    raise exception 'A nota passa dos 1 000 caracteres.' using errcode = 'P0001';
  end if;

  -- Uma gravação de cada vez por código: a segunda lê o que a primeira deixou.
  perform pg_advisory_xact_lock(hashtextextended('codigos:' || coalesce(id_do_codigo, ''), 0));
  select c.* into existente from public.codigos c where c.id = id_do_codigo for update;
  if found then
    if existente.casa_id <> casa.id or existente.apagado_em is not null then
      raise exception 'Este código já não está nesta casa.' using errcode = 'P0001';
    end if;
    -- O que já lá está: nada a mudar.
    if existente.familia = familia_escrita and existente.nome = nome_escrito
      and existente.unidade_id is not distinct from unidade_escrita
      and existente.campos = campos_escritos and existente.nota is not distinct from nota_escrita then
      return;
    end if;
    if jsonb_typeof(codigo -> 'versao') = 'number' then
      versao_aberta := (codigo ->> 'versao')::integer;
      if versao_aberta <> existente.versao then
        raise exception 'Este código mudou entretanto noutro sítio. Feche a folha e abra-o outra vez para ver como está.'
          using errcode = 'P0001';
      end if;
    end if;
    -- Os nomes dos campos cujo valor mudou, entrou ou saiu.
    select coalesce(array_agg(distinct r order by r), '{}') into valores_mudados from (
      select n ->> 'rotulo' as r from jsonb_array_elements(campos_escritos) n
      where not exists (select 1 from jsonb_array_elements(existente.campos) v
        where v ->> 'rotulo' = n ->> 'rotulo' and v ->> 'valor' = n ->> 'valor')
      union
      select v ->> 'rotulo' from jsonb_array_elements(existente.campos) v
      where not exists (select 1 from jsonb_array_elements(campos_escritos) n
        where n ->> 'rotulo' = v ->> 'rotulo' and n ->> 'valor' = v ->> 'valor')) x;
    if existente.nome <> nome_escrito then outros_mudados := array_append(outros_mudados, 'nome'); end if;
    if existente.familia <> familia_escrita then outros_mudados := array_append(outros_mudados, 'familia'); end if;
    if existente.unidade_id is distinct from unidade_escrita then outros_mudados := array_append(outros_mudados, 'quarto'); end if;
    if existente.nota is distinct from nota_escrita then outros_mudados := array_append(outros_mudados, 'nota'); end if;
    if cardinality(valores_mudados) = 0 and existente.campos <> campos_escritos then
      outros_mudados := array_append(outros_mudados, 'campos');
    end if;
    update public.codigos c
    set familia = familia_escrita,
        nome = nome_escrito,
        unidade_id = unidade_escrita,
        campos = campos_escritos,
        nota = nota_escrita,
        atualizado = case when (
            select coalesce(array_agg(v ->> 'valor' order by v ->> 'valor'), '{}') from jsonb_array_elements(campos_escritos) v)
          is distinct from (
            select coalesce(array_agg(v ->> 'valor' order by v ->> 'valor'), '{}') from jsonb_array_elements(existente.campos) v)
          then hoje else existente.atualizado end,
        versao = existente.versao + 1
    where c.id = id_do_codigo;
    insert into privado.historico_dos_codigos (codigo_id, organizacao_id, casa_id, nome, accao, valores, outros, quem)
    values (id_do_codigo, casa.organizacao_id, casa.id, nome_escrito, 'mudado', valores_mudados, outros_mudados, eu);
  else
    if coalesce(id_do_codigo, '') !~ '^cd-[a-z0-9]{10}$' then
      raise exception 'O código não traz um identificador da app.' using errcode = 'P0001';
    end if;
    insert into public.codigos (id, organizacao_id, casa_id, familia, nome, unidade_id, campos, nota, atualizado)
    values (id_do_codigo, casa.organizacao_id, casa.id, familia_escrita, nome_escrito, unidade_escrita, campos_escritos,
      nota_escrita, hoje);
    insert into privado.historico_dos_codigos (codigo_id, organizacao_id, casa_id, nome, accao, valores, quem)
    values (id_do_codigo, casa.organizacao_id, casa.id, nome_escrito, 'criado',
      (select coalesce(array_agg(distinct v ->> 'rotulo'), '{}') from jsonb_array_elements(campos_escritos) v), eu);
  end if;
end;
$$;
