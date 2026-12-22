-- A empresa arrendatária, fase 2: as duas restrições que se trocam com um drop, e que por isso o Bruno aplica no
-- editor de SQL do painel do Supabase (o conector pede confirmação a qualquer instrução que apague, e a pergunta não
-- chega; ver "Como correr" no CLAUDE.md). Não está no histórico de migrações da base.
--
-- 1. Os rascunhos podem durar de 1 a 360 meses. Abaixo de 12, só com uma empresa e com o motivo: isso confere-o a
--    verificação adiada privado.prazo_do_rascunho (migração empresa_arrendataria_2), e a app antes dela.
-- 2. Os modelos próprios podem ocupar os dois lugares novos, o quarto e a casa inteira com uma empresa arrendatária.

alter table public.rascunhos drop constraint rascunhos_duracao_meses_check;
alter table public.rascunhos add constraint rascunhos_duracao_meses_check
  check (duracao_meses between 1 and 360);

alter table public.modelos_proprios drop constraint modelos_proprios_lugar_check;
alter table public.modelos_proprios add constraint modelos_proprios_lugar_check
  check (lugar in (
    'quarto-1', 'quarto-2', 'casa-1', 'casa-2', 'quarto-empresa', 'casa-empresa', 'regulamento-quarto', 'regulamento-casa'
  ));
