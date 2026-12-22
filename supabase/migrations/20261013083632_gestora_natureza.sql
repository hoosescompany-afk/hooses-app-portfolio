-- Quem gere as casas pode ser uma empresa ou um prestador independente, em nome próprio (o
-- Bruno, a 13 de outubro de 2026). Os contratos escrevem-na de maneira diferente: uma sociedade
-- tem firma, NIPC e sede; uma pessoa tem nome, NIF e domicílio. Vazia enquanto não se escolhe.

alter table public.entidades_gestoras
  add column natureza text check (natureza in ('colectiva', 'singular'));

-- A gestora de exemplo da demonstração é uma sociedade.
update public.entidades_gestoras set natureza = 'colectiva' where organizacao_id = 'o-demonstracao';
