-- Os códigos de acesso: a API deixa de ler os valores (21 de outubro de 2026). Desde a migração 6, a app lê os campos
-- e a nota só por funções (public.valores_dos_codigos, para quem gere a casa, e public.codigos_da_minha_casa, para
-- quem mora nela), e não pela tabela. Aqui a tabela deixa de dar essas duas colunas à API: o authenticated fica com o
-- SELECT das outras, uma a uma, e o anon com nenhuma. O Realtime respeita os privilégios por coluna
-- (realtime.apply_rls), e por isso também deixa de mandar os valores de cada código que muda: avisa só que mudou.
-- Aplica-se depois de a app que já não lê select("*") de public.codigos estar no ar.

revoke select on public.codigos from anon, authenticated;
grant select (id, organizacao_id, casa_id, familia, nome, unidade_id, atualizado, criado_em, versao, apagado_em)
  on public.codigos to authenticated;
