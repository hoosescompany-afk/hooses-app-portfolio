-- O imposto sobre as rendas, nos Relatórios (caderno docs/cadernos/2026-10-30-impostos-e-media.md, decisão 2).
--
-- Uma percentagem da organização, 10 % por omissão, que a gestão muda nas Definições: os Relatórios contam-na sobre a
-- mesma base da comissão de gestão (as rendas habitacionais cobradas e as cauções retidas como renda), no mês da
-- renda, e o resultado líquido passa a ser depois dela. Guarda-se como a comissão da organização: uma coluna da
-- organização, numeric(5, 2) como a comissao_percentagem (duas casas decimais, de 0 a 100), que a gestão escreve pela
-- API com o mesmo grant de coluna e a mesma política de update ("A gestão muda a comissão da organização", que confere
-- só a linha, e não as colunas, e por isso serve também esta).
--
-- Nada mais muda: o criar_organizacao escreve a organização com as colunas que nomeia, e a nova nasce com o 10 por
-- omissão; o a_minha_conta não a lê; o inquilino não lê a linha da organização (a regra de leitura é a dos membros e do
-- super admin), e o SELECT da tabela, que o authenticated já tem por inteiro, cobre a coluna nova. Sem nenhuma
-- instrução que apague.

alter table public.organizacoes
  add column imposto_sobre_rendas numeric(5, 2) not null default 10
    check (imposto_sobre_rendas between 0 and 100);

comment on column public.organizacoes.imposto_sobre_rendas is
  'O imposto sobre as rendas, em percentagem, que os Relatórios descontam ao senhorio (10 % por omissão).';

-- Da organização, a gestão muda a comissão e, agora, o imposto sobre as rendas.
grant update (imposto_sobre_rendas) on public.organizacoes to authenticated;
