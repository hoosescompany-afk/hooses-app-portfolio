-- As prestações dos créditos da casa são despesas: a categoria "creditos" nas despesas e nas regulares.
-- O Bruno, a 30 de outubro de 2026, ao passar os créditos do Base44: "afinal coloca tudo como despesa". A prestação
-- inteira (os juros e o capital) conta no resultado do mês, como no Base44; o crédito do investimento fica para o
-- capital próprio e a dívida, e já não se tira outra vez nos relatórios.
alter table public.despesas drop constraint despesas_categoria_check;
alter table public.despesas add constraint despesas_categoria_check check (categoria = any (array[
  'manutencao', 'limpeza', 'condominio', 'servicos', 'seguros', 'impostos', 'obras', 'creditos', 'outra'
]));

alter table public.despesas_regulares drop constraint despesas_regulares_categoria_check;
alter table public.despesas_regulares add constraint despesas_regulares_categoria_check check (categoria = any (array[
  'manutencao', 'limpeza', 'condominio', 'servicos', 'seguros', 'impostos', 'obras', 'creditos', 'outra'
]));
