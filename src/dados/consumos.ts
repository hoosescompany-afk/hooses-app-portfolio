import type { Contrato } from "./seed";

/** O limite de consumos de cada contrato.
 *
 *  A conta do excedente é do mês do calendário e faz-se na base, que fecha cada
 *  mês quando tem as facturas todas e lança o que cada contrato paga a mais e
 *  para onde vai (caderno das contas do excedente; `dados/contaDoMes.ts` é a
 *  mesma conta na app, para os meses por fechar, e `consumos/modelo.ts` lê o que
 *  a base lançou). Fica aqui só o limite, que as fichas e os Consumos dizem. */

/** O plafond mensal de um contrato: a provisão de consumos que ele assinou,
 *  como o 2.3 do regulamento diz ("constitui o limite mensal de consumo"), desde
 *  25 de outubro de 2026 (caderno das contas do excedente, decisão 1). Até aí
 *  era o da unidade de hoje, e mudar o preço pedido de um quarto mudava as contas
 *  de meses que já passaram. */
export function plafondDoContrato(c: Pick<Contrato, "provisaoDeConsumos">): number {
  return c.provisaoDeConsumos;
}
