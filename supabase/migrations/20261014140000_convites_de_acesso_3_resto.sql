-- O convite para a app, terceira parte, aplicada a 14 de outubro de 2026 no editor de SQL do Supabase, e não pelo
-- conector, que expirava antes de se conseguir autorizar uma migração comprida: por isso não está no histórico de
-- migrações da base, e a versão do nome é a hora aproximada. As duas primeiras partes (a tabela e o token ao acaso)
-- estão em 20261014135204 e 20261014135346.
begin;

-- O convite para a app, a 14 de outubro de 2026 (CLAUDE.md, "Por decidir": "Convidar para a app" na ficha do
-- inquilino). A gestão faz uma ligação para uma pessoa dos seus inquilinos; a pessoa abre-a, prova pelo email
-- que o endereço é dela, escolhe a palavra-passe e aceita, e só então a conta fica com a casa.
--
-- Substitui a ligação automática pelo email confirmado (20261013142733), que deixava três portas abertas:
--  - quem soubesse o email de um inquilino criava, sem convite, uma conta com uma palavra-passe sua; o
--    inquilino recebia "Confirme a sua conta na Hooses", carregava, e essa conta ficava com a casa dele (o
--    Supabase não troca a palavra-passe de uma conta por confirmar quando alguém se regista outra vez);
--  - qualquer conta da gestão escrevia um inquilino com o email de um estranho, e a organização dela
--    aparecia na conta dele;
--  - e o user_id, que a API deixava escrever à gestão, fazia o mesmo sem email nenhum.
-- Daqui em diante o user_id de um inquilino só o escreve a base: por um convite de acesso aceite, ou pela
-- conta criada no fim do formulário da contratação (privado.ao_criar_utilizador e assinar_rascunho).

-- --- Sem ligações automáticas pelo email ---------------------------------------------------------------
drop trigger ao_confirmar_email on auth.users;
drop function privado.ao_confirmar_email();
drop trigger inquilino_com_conta on public.inquilinos;
drop function privado.inquilino_com_conta();

-- --- O user_id não se escreve pela API -----------------------------------------------------------------
-- Um privilégio de coluna não se tira enquanto houver o da tabela: tira-se o da tabela e dá-se o das colunas
-- que as funções da gestão escrevem (gravar_pessoas, gravar_rascunho, assinar_rascunho). Uma coluna nova
-- nestas duas tabelas precisa do seu grant.
revoke insert, update on public.inquilinos from anon, authenticated;
grant insert (id, organizacao_id, nome, email, telemovel, fotografia, nif, documento, emergencia, estado_civil,
  naturalidade, data_nascimento, criado_em) on public.inquilinos to authenticated;
grant update (nome, email, telemovel, fotografia, nif, documento, emergencia, estado_civil, naturalidade,
  data_nascimento) on public.inquilinos to authenticated;

revoke insert, update on public.convites from anon, authenticated;
grant insert (token, rascunho_id, organizacao_id, ordem, nome, email, criado_em, aberto_em, preenchido_em, dados)
  on public.convites to authenticated;
grant update (ordem, nome, email, inquilino_id) on public.convites to authenticated;

-- --- Assinar: a conta do formulário passa à pessoa, pela base ------------------------------------------
-- O assinar_rascunho corre como a gestão, que já não escreve o user_id: a cópia do convite para a pessoa
-- passa para aqui, e só quando a pessoa ficou com o email com que a conta nasceu.
create function privado.ligar_contas_do_rascunho(organizacao text, rascunho text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.inquilinos i set user_id = c.user_id
  from public.convites c
  join public.rascunhos r on r.id = c.rascunho_id and r.organizacao_id = c.organizacao_id
  where c.rascunho_id = ligar_contas_do_rascunho.rascunho
    and c.organizacao_id = ligar_contas_do_rascunho.organizacao
    and (c.organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()))
    and r.assinado_em is not null
    and c.inquilino_id = i.id and i.organizacao_id = c.organizacao_id
    and c.user_id is not null and i.user_id is null
    and lower(btrim(i.email)) = lower(btrim(c.dados ->> 'email'));
$$;
revoke execute on function privado.ligar_contas_do_rascunho(text, text) from public, anon;
grant execute on function privado.ligar_contas_do_rascunho(text, text) to authenticated;

create or replace function public.assinar_rascunho(
  organizacao text, rascunho_id text, assinado_em text, ficheiro jsonb, renova_de text, convites jsonb,
  pessoas jsonb, contrato jsonb, titulares jsonb, documento jsonb
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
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

  -- Quem criou conta no fim do formulário fica ligado à pessoa que passou a ser.
  perform privado.ligar_contas_do_rascunho(organizacao, assinar_rascunho.rascunho_id);
end;
$$;

-- A gestão prepara a ligação. Devolve a que ainda vale, a não ser que peça outra.
create function privado.preparar_convite_de_acesso(inquilino text, outro boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  pessoa public.inquilinos;
  convite public.convites_de_acesso;
  email_de_agora text;
begin
  select * into pessoa from public.inquilinos i
  where i.id = preparar_convite_de_acesso.inquilino
    and (i.organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()))
  for update;
  if not found then
    raise exception 'Esta pessoa não está nos inquilinos desta organização.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.organizacoes o where o.id = pessoa.organizacao_id and o.demonstracao) then
    raise exception 'Na demonstração, os inquilinos são de exemplo e não têm conta própria.' using errcode = 'P0001';
  end if;
  email_de_agora := lower(btrim(pessoa.email));
  if email_de_agora !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]{2,}$' then
    raise exception 'O email desta pessoa não parece válido: corrija-o antes de a convidar.' using errcode = 'P0001';
  end if;
  if exists (select 1 from auth.users u where u.id = pessoa.user_id and u.email_confirmed_at is not null) then
    raise exception 'Esta pessoa já tem conta na app.' using errcode = 'P0001';
  end if;
  select * into convite from public.convites_de_acesso c where c.inquilino_id = pessoa.id;
  if found and not outro and convite.aceite_em is null and convite.expira_em > now()
    and convite.email = email_de_agora then
    return jsonb_build_object('token', convite.token, 'criado_em', convite.criado_em, 'expira_em', convite.expira_em);
  end if;
  delete from public.convites_de_acesso c where c.inquilino_id = pessoa.id;
  insert into public.convites_de_acesso (token, organizacao_id, inquilino_id, email)
  values (privado.ligacao_ao_acaso(), pessoa.organizacao_id, pessoa.id, email_de_agora)
  returning * into convite;
  return jsonb_build_object('token', convite.token, 'criado_em', convite.criado_em, 'expira_em', convite.expira_em);
end;
$$;
revoke execute on function privado.preparar_convite_de_acesso(text, boolean) from public, anon;
grant execute on function privado.preparar_convite_de_acesso(text, boolean) to authenticated;

create function public.preparar_convite_de_acesso(inquilino text, outro boolean default false)
returns jsonb
language sql
security invoker
set search_path = ''
as $$ select privado.preparar_convite_de_acesso(inquilino, outro); $$;
revoke execute on function public.preparar_convite_de_acesso(text, boolean) from public, anon;
grant execute on function public.preparar_convite_de_acesso(text, boolean) to authenticated;

-- A pessoa aceita. Só com uma sessão aberta pela ligação de um email (o amr do token): uma conta que alguém
-- tivesse criado com o email dela, e com uma palavra-passe sua, não aceita por ela. E só sem outras sessões
-- abertas na conta: a app muda a palavra-passe e fecha as outras antes de aceitar, e quem tivesse entrado
-- com a palavra-passe de antes fica de fora. Com `so_verificar`, faz as mesmas verificações e não muda nada:
-- a app pergunta antes de mudar a palavra-passe, para uma recusa não a deixar mudada à toa.
create function privado.aceitar_convite_de_acesso(chave text, so_verificar boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  eu uuid := (select auth.uid());
  amr jsonb := coalesce(auth.jwt() -> 'amr', '[]'::jsonb);
  o_email text;
  confirmado timestamptz;
  convite public.convites_de_acesso;
  pessoa public.inquilinos;
begin
  if eu is null then
    raise exception 'Entre pela ligação que lhe chegou por email.' using errcode = 'P0001';
  end if;
  select lower(btrim(u.email)), u.email_confirmed_at into o_email, confirmado from auth.users u where u.id = eu;
  if confirmado is null then
    raise exception 'Falta confirmar o email: abra a ligação que lhe chegou.' using errcode = 'P0001';
  end if;
  -- O amr vem como [{"method": "otp", ...}] ou, no formato do RFC 8176, como ["otp"].
  if jsonb_typeof(amr) <> 'array' or not exists (
    select 1 from jsonb_array_elements(amr) e
    where coalesce(e ->> 'method', e #>> '{}') in ('otp', 'magiclink', 'email/signup', 'recovery', 'invite', 'email_change')
  ) then
    raise exception 'Para juntar a conta à casa, entre pela ligação que lhe chegou por email.' using errcode = 'P0001';
  end if;
  if not so_verificar and exists (
    select 1 from auth.sessions s
    where s.user_id = eu and s.id::text <> coalesce(auth.jwt() ->> 'session_id', '')
  ) then
    raise exception 'Há outra sessão aberta nesta conta. Carregue outra vez em «Guardar e entrar».' using errcode = 'P0001';
  end if;
  select * into convite from public.convites_de_acesso c where c.token = chave for update;
  if not found then
    raise exception 'Esta ligação não abre nenhum convite.' using errcode = 'P0001';
  end if;
  select * into pessoa from public.inquilinos i
  where i.id = convite.inquilino_id and i.organizacao_id = convite.organizacao_id for update;
  -- Já é desta conta (a do formulário da contratação, por confirmar): só se marca.
  if pessoa.user_id = eu then
    if so_verificar then
      return jsonb_build_object('organizacao', convite.organizacao_id);
    end if;
    update public.convites_de_acesso c set aceite_em = coalesce(c.aceite_em, now()), aceite_por = coalesce(c.aceite_por, eu)
    where c.id = convite.id;
    return jsonb_build_object('organizacao', convite.organizacao_id);
  end if;
  if convite.aceite_em is not null then
    raise exception 'Este convite já foi usado.' using errcode = 'P0001';
  end if;
  if convite.expira_em <= now() then
    raise exception 'Este convite já não vale: peça outro à gestão da casa.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.organizacoes o where o.id = convite.organizacao_id and o.demonstracao) then
    raise exception 'Na demonstração, os inquilinos são de exemplo e não têm conta própria.' using errcode = 'P0001';
  end if;
  if lower(btrim(pessoa.email)) <> convite.email then
    raise exception 'O email desta pessoa mudou depois do convite: peça outro à gestão da casa.' using errcode = 'P0001';
  end if;
  if o_email <> convite.email then
    raise exception 'Este convite é para %: entre com a conta desse email.', convite.email using errcode = 'P0001';
  end if;
  -- Uma conta por confirmar ligada à pessoa (a do formulário, com um email que a gestão depois corrigiu) não
  -- entra, e dá o lugar à que provou o email agora. Uma confirmada é de alguém: não se troca.
  if exists (select 1 from auth.users u where u.id = pessoa.user_id and u.email_confirmed_at is not null) then
    raise exception 'Esta pessoa já tem outra conta na app.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.membros m where m.user_id = eu and m.organizacao_id = convite.organizacao_id) then
    raise exception 'Esta conta é da gestão desta organização: o convite é para a conta do inquilino.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.inquilinos i
             where i.user_id = eu and i.organizacao_id = convite.organizacao_id and i.id <> pessoa.id) then
    raise exception 'Esta conta já é de outra pessoa desta organização.' using errcode = 'P0001';
  end if;
  if so_verificar then
    return jsonb_build_object('organizacao', convite.organizacao_id);
  end if;
  update public.inquilinos i set user_id = eu where i.id = pessoa.id and i.organizacao_id = pessoa.organizacao_id;
  update public.convites_de_acesso c set aceite_em = now(), aceite_por = eu where c.id = convite.id;
  return jsonb_build_object('organizacao', convite.organizacao_id);
end;
$$;
revoke execute on function privado.aceitar_convite_de_acesso(text, boolean) from public, anon;
grant execute on function privado.aceitar_convite_de_acesso(text, boolean) to authenticated;

create function public.aceitar_convite_de_acesso(chave text, so_verificar boolean default false)
returns jsonb
language sql
security invoker
set search_path = ''
as $$ select privado.aceitar_convite_de_acesso(chave, so_verificar); $$;
revoke execute on function public.aceitar_convite_de_acesso(text, boolean) from public, anon;
grant execute on function public.aceitar_convite_de_acesso(text, boolean) to authenticated;

-- A página da ligação, sem conta: só o que ela mostra. Nada de quem são os outros, nem se o email tem conta
-- noutro sítio; o "aceite" diz só que este convite já não serve: aceite, ou feito quando a pessoa já tinha a
-- conta confirmada. Uma conta confirmada depois, pela ligação do próprio convite, ainda escolhe a
-- palavra-passe e aceita. Uma chave que não existe, ou da demonstração, não devolve nada.
create function public.convite_de_acesso(chave text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when c.aceite_em is not null
      or exists (select 1 from auth.users u where u.id = i.user_id and u.email_confirmed_at < c.criado_em)
      then jsonb_build_object('estado', 'aceite')
    when c.expira_em <= now() or lower(btrim(i.email)) <> c.email
      then jsonb_build_object('estado', 'caducado',
        'gestora', coalesce(nullif(btrim(g.marca), ''), nullif(btrim(g.denominacao), ''), o.nome))
    else jsonb_build_object(
      'estado', 'valido',
      'nome', split_part(btrim(i.nome), ' ', 1),
      'email', c.email,
      'expira_em', c.expira_em,
      'casa', (
        select ca.nome
        from public.contrato_titulares t
        join public.contratos ct on ct.id = t.contrato_id and ct.organizacao_id = t.organizacao_id
        join public.unidades un on un.id = ct.unidade_id and un.organizacao_id = ct.organizacao_id
        join public.casas ca on ca.id = un.casa_id and ca.organizacao_id = un.organizacao_id
        where t.inquilino_id = i.id and t.organizacao_id = i.organizacao_id
        order by ct.inicio desc
        limit 1),
      'gestora', coalesce(nullif(btrim(g.marca), ''), nullif(btrim(g.denominacao), ''), o.nome))
  end
  from public.convites_de_acesso c
  join public.inquilinos i on i.id = c.inquilino_id and i.organizacao_id = c.organizacao_id
  join public.organizacoes o on o.id = c.organizacao_id
  left join public.entidades_gestoras g on g.organizacao_id = c.organizacao_id
  where c.token = chave and not o.demonstracao;
$$;
revoke execute on function public.convite_de_acesso(text) from public;
grant execute on function public.convite_de_acesso(text) to anon, authenticated;

-- A ficha: quem tem conta e se já confirmou o email. Só ids e um sim ou não; nunca o uuid nem o email da conta.
-- A quem não é da gestão da organização (um inquilino, cuja loja também a pede) não devolve nada.
create function privado.contas_dos_inquilinos(organizacao text)
returns table (inquilino_id text, confirmada boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select i.id, u.email_confirmed_at is not null
  from public.inquilinos i
  join auth.users u on u.id = i.user_id
  where i.organizacao_id = contas_dos_inquilinos.organizacao
    and (i.organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));
$$;
revoke execute on function privado.contas_dos_inquilinos(text) from public, anon;
grant execute on function privado.contas_dos_inquilinos(text) to authenticated;

create function public.contas_dos_inquilinos(organizacao text)
returns table (inquilino_id text, confirmada boolean)
language sql
stable
security invoker
set search_path = ''
as $$ select * from privado.contas_dos_inquilinos(organizacao); $$;
revoke execute on function public.contas_dos_inquilinos(text) from public, anon;
grant execute on function public.contas_dos_inquilinos(text) to authenticated;

commit;
