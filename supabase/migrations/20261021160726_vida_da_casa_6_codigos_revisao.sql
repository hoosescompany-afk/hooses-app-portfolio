-- Os códigos de acesso depois da revisão adversarial (21 de outubro de 2026). O que ela confirmou nas migrações
-- vida_da_casa_4_codigos e 5:
--
-- 1. Quem entregou as chaves deixa de ler os códigos nesse dia, e não só no fim do contrato (o Bruno: "os códigos já
--    deixam de se ver no dia em que sai"). A saída pode registar-se semanas antes do dia de efeito, e a gestão, que o
--    "A completar" manda mudar a porta e o cacifo a partir do dia das chaves, entregava o código novo a quem saiu.
--    privado.unidades_com_codigos_hoje e privado.casas_com_codigos_hoje são as de quem mora hoje sem os contratos com
--    uma saída em vigor e as chaves já entregues; servem só os códigos (o grupo, as reservas e as mensagens seguem o
--    fim efectivo, de propósito).
-- 2. A gestão vê também os códigos apagados (sem valores: apagar esvazia-os), para o Realtime lhe avisar o apagar; a
--    loja filtra-os. Quem mora vê só os em vigor.
-- 3. public.codigos_da_minha_casa passa a security definer, com o filtro escrito, e os valores de uma casa para a
--    gestão lêem-se por public.valores_dos_codigos, com a versão: assim a app deixa de ler os campos da tabela, e a
--    migração seguinte pode tirar à API a leitura das colunas campos e nota, que o Realtime então deixa de mandar.
-- 4. Num código novo, a folha manda a versão 0, que diz "não existia": um "Criar" repetido depois de uma resposta
--    perdida, com o código já mudado por outra pessoa, recusa-se em vez de escrever por cima.
-- 5. O histórico diz um valor mudado só quando o valor mudou (renomear um campo não é mudar o valor), e diz "os
--    campos" sempre que mudam os nomes, a ordem ou o que se tapa, também quando muda um valor na mesma gravação.
-- 6. Dois campos com o mesmo nome recusam-se: o histórico e os residentes identificam os campos pelo nome.
-- 7. Os códigos que já existiam ficaram com criado_em na hora da migração 4; passam ao meio-dia do "Actualizado a",
--    como o script da demonstração os escreve, para o sino não dizer "novo" de um que mudou.

create function privado.unidades_com_codigos_hoje()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select k.unidade_id from public.contratos k
  where k.id in (select privado.contratos_que_tenho())
    and k.inicio <= (now() at time zone 'Europe/Lisbon')::date
    and coalesce(k.termina_em, k.fim) >= (now() at time zone 'Europe/Lisbon')::date
    and not exists (
      select 1 from public.saidas s
      where s.contrato_id = k.id and s.desfeita_em is null
        and s.chaves_em <= (now() at time zone 'Europe/Lisbon')::date);
$$;
revoke all on function privado.unidades_com_codigos_hoje() from public, anon;
grant execute on function privado.unidades_com_codigos_hoje() to authenticated;

create function privado.casas_com_codigos_hoje()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select u.casa_id from public.unidades u where u.id in (select privado.unidades_com_codigos_hoje());
$$;
revoke all on function privado.casas_com_codigos_hoje() from public, anon;
grant execute on function privado.casas_com_codigos_hoje() to authenticated;

alter policy "A gestão e a casa leem codigos" on public.codigos
  using (
    organizacao_id in (select privado.organizacoes_que_giro())
    or organizacao_id in (select privado.demonstracoes_que_vejo())
    or (apagado_em is null
      and casa_id in (select privado.casas_com_codigos_hoje())
      and (unidade_id is null or unidade_id in (select privado.unidades_com_codigos_hoje()))));

create or replace function public.codigos_da_minha_casa(organizacao text)
returns setof public.codigos
language sql
stable
security definer
set search_path = ''
as $$
  select c.* from public.codigos c
  where c.organizacao_id = organizacao and c.apagado_em is null
    and ((c.casa_id in (select privado.casas_com_codigos_hoje())
        and (c.unidade_id is null or c.unidade_id in (select privado.unidades_com_codigos_hoje())))
      or c.organizacao_id in (select privado.demonstracoes_que_vejo()))
  order by c.id;
$$;
revoke all on function public.codigos_da_minha_casa(text) from public, anon;
grant execute on function public.codigos_da_minha_casa(text) to authenticated;

-- Os valores dos códigos de uma casa, com a versão, para quem a gere.
create function privado.valores_dos_codigos(casa text)
returns table (id text, campos jsonb, nota text, versao integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  organizacao text;
begin
  select c.organizacao_id into organizacao from public.casas c where c.id = casa;
  if organizacao is null or not privado.gere_os_codigos(organizacao) then
    raise exception 'Só quem gere a casa vê os códigos de acesso.' using errcode = 'P0001';
  end if;
  return query
    select k.id, k.campos, k.nota, k.versao from public.codigos k
    where k.casa_id = casa and k.apagado_em is null
    order by k.id;
end;
$$;
revoke all on function privado.valores_dos_codigos(text) from public, anon;
grant execute on function privado.valores_dos_codigos(text) to authenticated;

create function public.valores_dos_codigos(casa text)
returns table (id text, campos jsonb, nota text, versao integer)
language sql
stable
set search_path = ''
as $$ select * from privado.valores_dos_codigos(casa); $$;
revoke all on function public.valores_dos_codigos(text) from public, anon;
grant execute on function public.valores_dos_codigos(text) to authenticated;

create or replace function privado.campos_do_codigo(campos jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  campo jsonb;
  rotulo text;
  vistos text[] := '{}';
  limpos jsonb := '[]'::jsonb;
begin
  if jsonb_typeof(campos) is distinct from 'array' or jsonb_array_length(campos) = 0 then
    raise exception 'O código precisa de pelo menos um campo.' using errcode = 'P0001';
  end if;
  if jsonb_array_length(campos) > 6 then
    raise exception 'Um código tem no máximo seis campos.' using errcode = 'P0001';
  end if;
  for campo in select value from jsonb_array_elements(campos) loop
    if jsonb_typeof(campo) is distinct from 'object' then
      raise exception 'Um dos campos não se lê.' using errcode = 'P0001';
    end if;
    rotulo := btrim(coalesce(campo ->> 'rotulo', ''));
    if rotulo = '' then
      raise exception 'Cada campo precisa de um nome, como "Código" ou "Palavra-passe".' using errcode = 'P0001';
    end if;
    if char_length(rotulo) > 60 then
      raise exception 'O nome de um campo passa dos 60 caracteres.' using errcode = 'P0001';
    end if;
    if lower(rotulo) = any (vistos) then
      raise exception 'Dois campos têm o mesmo nome, "%".', rotulo using errcode = 'P0001';
    end if;
    vistos := array_append(vistos, lower(rotulo));
    if jsonb_typeof(campo -> 'valor') is distinct from 'string' or btrim(campo ->> 'valor') = '' then
      raise exception 'O campo "%" está vazio.', rotulo using errcode = 'P0001';
    end if;
    if char_length(campo ->> 'valor') > 500 then
      raise exception 'O campo "%" passa dos 500 caracteres.', rotulo using errcode = 'P0001';
    end if;
    if jsonb_typeof(campo -> 'secreto') is distinct from 'boolean' then
      raise exception 'Diga se o campo "%" se tapa.', rotulo using errcode = 'P0001';
    end if;
    limpos := limpos || jsonb_build_array(jsonb_build_object(
      'rotulo', rotulo, 'valor', campo ->> 'valor', 'secreto', (campo ->> 'secreto')::boolean));
  end loop;
  return limpos;
end;
$$;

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
  valores_antes text[];
  valores_depois text[];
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
  if jsonb_typeof(codigo -> 'versao') = 'number' then
    versao_aberta := (codigo ->> 'versao')::integer;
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
    -- A folha de um código novo diz que ele não existia.
    if versao_aberta = 0 then
      raise exception 'Este código já foi criado. Feche a folha e abra-o na lista para o mudar.' using errcode = 'P0001';
    end if;
    if versao_aberta is not null and versao_aberta <> existente.versao then
      raise exception 'Este código mudou entretanto noutro sítio. Feche a folha e abra-o outra vez para ver como está.'
        using errcode = 'P0001';
    end if;
    -- Os nomes dos campos cujo valor mudou: um valor que deixou de estar entre os de antes, ou que saiu. Renomear
    -- um campo, com o mesmo valor, não é mudar o valor.
    select coalesce(array_agg(v ->> 'valor' order by v ->> 'valor'), '{}') into valores_antes
    from jsonb_array_elements(existente.campos) v;
    select coalesce(array_agg(v ->> 'valor' order by v ->> 'valor'), '{}') into valores_depois
    from jsonb_array_elements(campos_escritos) v;
    select coalesce(array_agg(distinct r order by r), '{}') into valores_mudados from (
      select n ->> 'rotulo' as r from jsonb_array_elements(campos_escritos) n
      where not ((n ->> 'valor') = any (valores_antes))
      union
      select v ->> 'rotulo' from jsonb_array_elements(existente.campos) v
      where not ((v ->> 'valor') = any (valores_depois))) x;
    if existente.nome <> nome_escrito then outros_mudados := array_append(outros_mudados, 'nome'); end if;
    if existente.familia <> familia_escrita then outros_mudados := array_append(outros_mudados, 'familia'); end if;
    if existente.unidade_id is distinct from unidade_escrita then outros_mudados := array_append(outros_mudados, 'quarto'); end if;
    if existente.nota is distinct from nota_escrita then outros_mudados := array_append(outros_mudados, 'nota'); end if;
    -- Os nomes dos campos, a ordem e o que se tapa.
    if (select jsonb_agg(jsonb_build_array(v -> 'rotulo', v -> 'secreto')) from jsonb_array_elements(existente.campos) v)
      is distinct from
      (select jsonb_agg(jsonb_build_array(v -> 'rotulo', v -> 'secreto')) from jsonb_array_elements(campos_escritos) v) then
      outros_mudados := array_append(outros_mudados, 'campos');
    end if;
    update public.codigos c
    set familia = familia_escrita,
        nome = nome_escrito,
        unidade_id = unidade_escrita,
        campos = campos_escritos,
        nota = nota_escrita,
        atualizado = case when valores_depois is distinct from valores_antes then hoje else existente.atualizado end,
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

update public.codigos set criado_em = privado.de_lisboa(atualizado::text || 'T12:00')
where versao = 1 and criado_em >= '2026-10-21 15:00:00+00' and criado_em < '2026-10-21 16:00:00+00';
