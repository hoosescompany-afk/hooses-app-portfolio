-- As organizações que uma conta esconde (28 de outubro de 2026). O Bruno, que é super admin e membro da demonstração,
-- pediu para a tirar do caminho e validar só com os dados reais: "podes também tirar a conta de demonstração, para eu
-- conseguir validar mesmo com dados reais apenas". Escolheu escondê-la da conta dele, e não a apagar: os dados da
-- demonstração ficam na base, para os ensaios e para a mostrar a clientes.
--
-- Esconder é uma preferência de quem vê, e não uma regra de acesso: a conta continua a poder ler o que lia (o super
-- admin, tudo), e só a lista das organizações que a app recebe (`a_minha_conta`) as deixa de fora. Sem ela na lista, a
-- app abre noutra, e o menu da conta não a oferece. O "Ver a app como" só existe na demonstração, e vai com ela.
--
-- Não há ecrã para esconder nem para mostrar: escreve-se na base. Mostrar outra vez é pôr `escondida` a falso, e nada
-- se apaga (o conector do Supabase pede confirmação a qualquer instrução que apague, e a pergunta não chega ao Bruno).
-- Sem chaves estrangeiras: com elas, uma linha daqui bloqueava apagar a conta ou a organização. Uma linha de uma conta
-- ou de uma organização que já não existe não esconde nada.

create table privado.organizacoes_escondidas (
  user_id uuid not null,
  organizacao_id text not null,
  escondida boolean not null default true,
  mudada_em timestamptz not null default now(),
  primary key (user_id, organizacao_id)
);

revoke all on table privado.organizacoes_escondidas from public, anon, authenticated;

-- As que a conta de quem chama esconde.
create function privado.organizacoes_que_escondi()
returns text[]
language sql
stable
security definer
set search_path to ''
as $$
  select coalesce(array_agg(e.organizacao_id), '{}'::text[])
  from privado.organizacoes_escondidas e
  where e.user_id = (select auth.uid()) and e.escondida;
$$;

revoke all on function privado.organizacoes_que_escondi() from public, anon;
grant execute on function privado.organizacoes_que_escondi() to authenticated;

-- A conta, como antes, sem as organizações escondidas: as de membro (e, ao super admin, todas) e as de inquilino, pela
-- mesma ordem.
create or replace function public.a_minha_conta()
returns jsonb
language sql
stable
set search_path to ''
as $function$
  select jsonb_build_object(
    'superadmin', exists (select 1 from public.superadmins s where s.user_id = (select auth.uid())),
    'palavra_passe', privado.tenho_palavra_passe(),
    'organizacoes', (
      select coalesce(jsonb_agg(t.organizacao order by t.n), '[]'::jsonb)
      from jsonb_array_elements(
        coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', o.id,
            'nome', o.nome,
            'demonstracao', o.demonstracao,
            'papel', m.papel,
            'nome_do_membro', m.nome
          ) order by o.demonstracao, o.criada_em)
          from public.organizacoes o
          left join public.membros m on m.organizacao_id = o.id and m.user_id = (select auth.uid())
        ), '[]'::jsonb) || privado.organizacoes_do_inquilino()
      ) with ordinality as t(organizacao, n)
      where not ((t.organizacao ->> 'id') = any (privado.organizacoes_que_escondi()))
    )
  );
$function$;
