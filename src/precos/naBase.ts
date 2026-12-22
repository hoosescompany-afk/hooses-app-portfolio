import { numero } from "../lib/linhas";
import type { Database } from "../lib/tiposDaBase";

/** O histórico do preço pedido na base e na app (migração
 *  `20261111170915_precos_pedidos.sql`, caderno `docs/cadernos/2026-11-11-quartos.md`,
 *  decisão 5): a linha da tabela `precos_pedidos` e o `PrecoPedido`, num sítio só.
 *  Só se lê: escreve-a um gatilho da base, de cada vez que a renda, a provisão ou a
 *  taxa de uma unidade mudam, e ninguém a escreve pela API. */

type LinhaDoPreco = Database["public"]["Tables"]["precos_pedidos"]["Row"];

/** Um preço que uma unidade pediu, desde um instante. */
export type PrecoPedido = {
  /** O número da base, que também desempata dois preços do mesmo instante. */
  id: number;
  unidadeId: string;
  casaId: string;
  rendaHabitacional: number;
  provisaoDeConsumos: number;
  taxaDeServicos: number;
  /** O instante em que passou a valer, como a base o guarda, com o fuso. */
  desde: string;
  /** A linha da passagem, de uma unidade que já existia quando o histórico
   *  começou (11 de novembro de 2026): o preço já valia antes, e lê-se "pelo
   *  menos desde". */
  inicial: boolean;
};

export function precoDaLinha(l: LinhaDoPreco): PrecoPedido {
  return {
    id: l.id,
    unidadeId: l.unidade_id,
    casaId: l.casa_id,
    rendaHabitacional: numero(l.renda_habitacional),
    provisaoDeConsumos: numero(l.provisao_de_consumos),
    taxaDeServicos: numero(l.taxa_de_servicos),
    desde: l.desde,
    inicial: l.inicial,
  };
}
