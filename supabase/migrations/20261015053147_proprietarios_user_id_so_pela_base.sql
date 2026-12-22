-- O user_id de um proprietário não se escreve pela API, como o dos inquilinos desde o convite para a app
-- (20261014140000_convites_de_acesso_3_resto.sql). Ainda não se usa: quando um utilizador "proprietário" se
-- ligar ao seu registo, liga-o uma função da base, que confere quem é.
--
-- Um privilégio de coluna não se tira enquanto houver o da tabela: tira-se o da tabela e dá-se o das colunas
-- que o gravar_casas escreve (é security invoker, e escreve com os privilégios de quem o chama). Uma coluna
-- nova nesta tabela precisa do seu grant. O anónimo fica sem nenhum: as regras de acesso já lhe recusavam
-- tudo, e assim nem o privilégio tem.
revoke insert, update on public.proprietarios from anon, authenticated;
grant insert (id, organizacao_id, nome, email, telemovel, nif, estado_civil, naturalidade, data_nascimento,
  documento, morada, conjuge, ordem, criado_em) on public.proprietarios to authenticated;
grant update (nome, email, telemovel, nif, estado_civil, naturalidade, data_nascimento, documento, morada,
  conjuge, ordem) on public.proprietarios to authenticated;
