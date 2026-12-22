-- O dia da troca, parte 2: a restrição. Aplicada pelo conector a 12 de novembro de 2026, sem pedir confirmação. Escrita para o editor: leva um
-- `drop constraint`, e o conector pede confirmação a qualquer instrução que apague (a pergunta não chega ao Bruno). A
-- parte 1 (as funções) vai pelo conector.
--
-- Até aqui, um contrato que acabava a 15 e outro que começava a 15 na mesma unidade sobrepunham-se num dia. Passa a ser
-- regra que esse dia, e só esse, é dos dois: quem sai sai de manhã e quem entra entra à tarde. O intervalo de cada
-- contrato passa a ser meio aberto no último dia, `[inicio, fim efectivo)`, como o `ocupaAte` da app:
-- - um revogado antes de começar (termina_em na véspera do início) dá um intervalo vazio, e não ocupa nada;
-- - um contrato de um dia só (a cessação com efeito no primeiro dia) ocupa esse dia, `[inicio, inicio + 1)`;
-- - um contrato que acaba a 16 e outro que começa a 15 continuam a sobrepor-se.
--
-- Conferido só com SELECT, a 11 de novembro de 2026: nenhum dos contratos de hoje se sobrepõe pela regra nova, e o
-- Quarto 1 com o fim efectivo a 15 Nov 2026 aceita um contrato a começar a 15 e recusa um a começar a 14 ou a 8.

alter table public.contratos
  drop constraint contratos_sem_sobreposicao,
  add constraint contratos_sem_sobreposicao
    exclude using gist (
      unidade_id with =,
      daterange(
        inicio,
        case
          when coalesce(termina_em, fim) < inicio then inicio
          when coalesce(termina_em, fim) = inicio then inicio + 1
          else coalesce(termina_em, fim)
        end,
        '[)'
      ) with &&
    );
