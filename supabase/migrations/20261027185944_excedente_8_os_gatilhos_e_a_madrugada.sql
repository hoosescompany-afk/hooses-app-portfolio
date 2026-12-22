-- As contas do excedente, o fecho sozinho (caderno `docs/cadernos/2026-10-22-contas-do-excedente.md`, decisões 7 a 12):
-- a base fecha um mês no gesto que o completa (uma factura carregada ou mudada, um contrato que muda de datas ou de
-- provisão), refaz-o ou lança a diferença quando ele muda depois, e passa os lançamentos de um contrato para a caução
-- quando a liquidação muda; e, de madrugada, fecha os meses que acabaram com as facturas todas. As funções são as da
-- parte 3 (`20261027162355_excedente_3_meses_e_lancamentos.sql`); aqui só se ligam.
--
-- Aplica-se depois das partes 4 e 5 (`20261027185822_excedente_5_caucao_e_divida.sql` e
-- `20261027185850_excedente_6_os_meses_do_residente.sql`) e da revisão do fecho
-- (`20261027185927_excedente_7_revisao_do_fecho.sql`), com a app delas no ar.
--
-- Sem instruções que apaguem (o conector do Supabase pede confirmação a qualquer uma, e a pergunta não chega ao Bruno).

-- 1. Os gestos que mudam um mês. Uma factura apagada é uma actualização (`apagado_em`), e entra aqui.
create trigger faturas_mudam_os_meses_de_consumos
  after insert or update on public.faturas
  for each row execute function privado.faturas_mudam_os_meses();
create trigger contratos_mudam_os_meses_de_consumos
  after insert or update of inicio, fim, termina_em, provisao_de_consumos on public.contratos
  for each row execute function privado.contratos_mudam_os_meses();
create trigger liquidacoes_mudam_os_lancamentos
  after insert or update of parcelas, desfeita_em on public.liquidacoes
  for each row execute function privado.liquidacoes_mudam_os_lancamentos();

-- 2. De madrugada, às 03:17 em Lisboa no horário de inverno (o pg_cron conta em UTC): os meses que acabaram e já têm as
--    facturas todas, e que nenhum gesto fechou.
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('hooses-fechar-meses-de-consumos', '17 3 * * *', $$select privado.fechar_meses_completos()$$);

-- 3. Os meses que já estão completos fecham-se agora, pela mesma função.
select privado.fechar_meses_completos();
