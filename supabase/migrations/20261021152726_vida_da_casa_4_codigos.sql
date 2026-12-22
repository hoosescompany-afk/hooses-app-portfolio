-- A vida da casa pela gestão, segunda parte (21 de outubro de 2026): os códigos de acesso (caderno
-- docs/cadernos/2026-10-21-a-vida-da-casa.md, decisões 2, 3, 6 e 11 a 16).
--
-- 1. Só quem gere a casa os vê e muda (decisão 2): os membros da organização com o papel de gestor, e, na
--    demonstração, quem a vê (decisão 14: o super admin fica fora das outras, menos nas que gere). O proprietário
--    deixa de os ler e de os escrever, até "O proprietário só as dele" estar decidido. Quem mora na casa hoje lê os
--    da casa e os do seu quarto, como até aqui.
-- 2. Escrevem-se por funções (privado.gravar_codigo, privado.apagar_codigo), e não directamente na tabela, que perde
--    o INSERT, o UPDATE e o DELETE, e o TRUNCATE, o TRIGGER e o REFERENCES. As funções conferem a família, o nome
--    (1 a 120), o quarto (desta casa), os campos (1 a 6, cada um com um nome de 1 a 60, um valor de 1 a 500 e o
--    "tapa-se" dito), a nota (até 1 000) e o id da app (cd- e dez símbolos), e escrevem o que é da base: o
--    "Actualizado a" (atualizado, só quando muda um valor: decisão 15), a versão e o histórico.
-- 3. A versão (versao): a folha manda a que abriu, e a base recusa quando outro separador já mudou o código.
--    Gravar o que já lá está não muda nada e não é erro, e duas gravações do mesmo código fazem fila.
-- 4. Apagar marca (apagado_em) e esvazia os campos e a nota: um código apagado não guarda as chaves que tinha.
--    Ninguém o lê depois.
-- 5. O histórico sem valores (decisão 13), em privado.historico_dos_codigos: quem, quando, que código e o que mudou
--    (os nomes dos campos cujo valor mudou, e se mudou o nome, o quarto, a família, a nota ou o que se tapa). Lê-o
--    quem gere a casa, por public.historico_dos_codigos.
-- 6. criado_em, para o sino do residente distinguir um código novo de um que mudou.
-- 7. public.codigos_da_minha_casa: o que a loja do residente lê, para a gestão deixar de descarregar os códigos da
--    organização inteira sem os mostrar (decisão 11). Na demonstração dá os da organização, para o "Ver a app como".

alter table public.codigos add column criado_em timestamptz not null default now();
alter table public.codigos add column versao integer not null default 1;
alter table public.codigos add column apagado_em timestamptz;

revoke insert, update, delete, truncate, trigger, references on public.codigos from anon, authenticated;

create table privado.historico_dos_codigos (
  id bigint generated always as identity primary key,
  codigo_id text not null references public.codigos (id) on delete cascade,
  organizacao_id text not null,
  casa_id text not null,
  nome text not null,
  accao text not null check (accao in ('criado', 'mudado', 'apagado')),
  valores text[] not null default '{}',
  outros text[] not null default '{}',
  quem uuid references auth.users (id) on delete set null,
  quando timestamptz not null default now()
);
create index historico_dos_codigos_casa on privado.historico_dos_codigos (casa_id, quando desc);
alter table privado.historico_dos_codigos enable row level security;
revoke all on table privado.historico_dos_codigos from public, anon, authenticated;

-- As organizações em que se é gestor.
create function privado.organizacoes_que_giro()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select organizacao_id from public.membros where user_id = (select auth.uid()) and papel = 'gestor';
$$;
revoke all on function privado.organizacoes_que_giro() from public, anon;
grant execute on function privado.organizacoes_que_giro() to authenticated;

-- Quem vê e muda os códigos de uma organização: o gestor, e, na demonstração, quem a vê.
create function privado.gere_os_codigos(organizacao text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select organizacao in (select privado.organizacoes_que_giro())
    or organizacao in (select privado.demonstracoes_que_vejo());
$$;
revoke all on function privado.gere_os_codigos(text) from public, anon;
grant execute on function privado.gere_os_codigos(text) to authenticated;

alter policy "A gestão e a casa leem codigos" on public.codigos
  using (
    apagado_em is null and (
      organizacao_id in (select privado.organizacoes_que_giro())
      or organizacao_id in (select privado.demonstracoes_que_vejo())
      or (casa_id in (select privado.casas_onde_moro_hoje())
        and (unidade_id is null or unidade_id in (select privado.unidades_onde_moro_hoje())))));

-- Os campos escritos, conferidos e limpos: só rotulo, valor e secreto.
create function privado.campos_do_codigo(campos jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  campo jsonb;
  rotulo text;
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
revoke all on function privado.campos_do_codigo(jsonb) from public, anon;

create function privado.gravar_codigo(codigo jsonb)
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
    if existente.nome <> nome_escrito then outros_mudados := outros_mudados || 'nome'; end if;
    if existente.familia <> familia_escrita then outros_mudados := outros_mudados || 'familia'; end if;
    if existente.unidade_id is distinct from unidade_escrita then outros_mudados := outros_mudados || 'quarto'; end if;
    if existente.nota is distinct from nota_escrita then outros_mudados := outros_mudados || 'nota'; end if;
    if cardinality(valores_mudados) = 0 and existente.campos <> campos_escritos then
      outros_mudados := outros_mudados || 'campos';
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
revoke all on function privado.gravar_codigo(jsonb) from public, anon;
grant execute on function privado.gravar_codigo(jsonb) to authenticated;

create function public.gravar_codigo(codigo jsonb)
returns void
language sql
set search_path = ''
as $$ select privado.gravar_codigo(codigo); $$;
revoke all on function public.gravar_codigo(jsonb) from public, anon;
grant execute on function public.gravar_codigo(jsonb) to authenticated;

create function privado.apagar_codigo(qual text, versao_aberta integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  eu uuid := (select auth.uid());
  existente public.codigos;
begin
  perform pg_advisory_xact_lock(hashtextextended('codigos:' || coalesce(qual, ''), 0));
  select c.* into existente from public.codigos c where c.id = qual for update;
  if not found or existente.apagado_em is not null or not privado.gere_os_codigos(existente.organizacao_id) then
    raise exception 'Este código já não existe.' using errcode = 'P0001';
  end if;
  if versao_aberta is not null and versao_aberta <> existente.versao then
    raise exception 'Este código mudou entretanto noutro sítio. Feche a folha e abra-o outra vez para ver como está.'
      using errcode = 'P0001';
  end if;
  update public.codigos c
  set apagado_em = now(), campos = '[]'::jsonb, nota = null, versao = existente.versao + 1
  where c.id = qual;
  insert into privado.historico_dos_codigos (codigo_id, organizacao_id, casa_id, nome, accao, quem)
  values (qual, existente.organizacao_id, existente.casa_id, existente.nome, 'apagado', eu);
end;
$$;
revoke all on function privado.apagar_codigo(text, integer) from public, anon;
grant execute on function privado.apagar_codigo(text, integer) to authenticated;

create function public.apagar_codigo(qual text, versao_aberta integer)
returns void
language sql
set search_path = ''
as $$ select privado.apagar_codigo(qual, versao_aberta); $$;
revoke all on function public.apagar_codigo(text, integer) from public, anon;
grant execute on function public.apagar_codigo(text, integer) to authenticated;

-- O histórico de uma casa, do mais recente para trás, sem valores: lê-o quem gere a casa. Quem fez diz-se pelo
-- nome de membro na organização; o super admin que não é membro é "A administração da Hooses"; uma conta que já
-- não está na organização, "Alguém que já não está na organização".
create function privado.historico_dos_codigos(casa text)
returns table (quando timestamptz, quem text, accao text, codigo text, valores text[], outros text[])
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
    raise exception 'Só quem gere a casa vê o histórico dos códigos.' using errcode = 'P0001';
  end if;
  return query
    select h.quando,
      coalesce(m.nome, case when s.user_id is not null then 'A administração da Hooses' end,
        'Alguém que já não está na organização'),
      h.accao, h.nome, h.valores, h.outros
    from privado.historico_dos_codigos h
    left join public.membros m on m.user_id = h.quem and m.organizacao_id = h.organizacao_id
    left join public.superadmins s on s.user_id = h.quem
    where h.casa_id = casa
    order by h.quando desc, h.id desc
    limit 200;
end;
$$;
revoke all on function privado.historico_dos_codigos(text) from public, anon;
grant execute on function privado.historico_dos_codigos(text) to authenticated;

create function public.historico_dos_codigos(casa text)
returns table (quando timestamptz, quem text, accao text, codigo text, valores text[], outros text[])
language sql
stable
set search_path = ''
as $$ select * from privado.historico_dos_codigos(casa); $$;
revoke all on function public.historico_dos_codigos(text) from public, anon;
grant execute on function public.historico_dos_codigos(text) to authenticated;

-- O que a loja do residente lê: os códigos da casa onde mora hoje (os da casa e os do seu quarto), e, na
-- demonstração, os da organização inteira, para o "Ver a app como". Corre com os privilégios de quem chama, e a
-- regra de leitura continua a valer.
create function public.codigos_da_minha_casa(organizacao text)
returns setof public.codigos
language sql
stable
set search_path = ''
as $$
  select c.* from public.codigos c
  where c.organizacao_id = organizacao and c.apagado_em is null
    and ((c.casa_id in (select privado.casas_onde_moro_hoje())
        and (c.unidade_id is null or c.unidade_id in (select privado.unidades_onde_moro_hoje())))
      or c.organizacao_id in (select privado.demonstracoes_que_vejo()))
  order by c.id;
$$;
revoke all on function public.codigos_da_minha_casa(text) from public, anon;
grant execute on function public.codigos_da_minha_casa(text) to authenticated;
