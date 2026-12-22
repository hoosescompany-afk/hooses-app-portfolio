import { limpo, numeroOpcional, ouNull } from "../lib/linhas";
import type { Database } from "../lib/tiposDaBase";
import type { Credito } from "./modelo";

/** Os créditos na base e na app (migração `20261030122005_creditos.sql`): a linha
 *  da tabela `creditos` e o `Credito`, num sítio só, nos dois sentidos. Como nas
 *  casas (`casas/naBase.ts`): **o que a base guarda vazio não existe no objeto**,
 *  e um campo que não está no objeto vai para a base como `null`. */

type LinhaDoCredito = Database["public"]["Tables"]["creditos"]["Row"];

export function creditoDaLinha(l: LinhaDoCredito): Credito {
  return limpo<Credito>({
    id: l.id,
    casaId: l.casa_id,
    nome: l.nome,
    primeiraPrestacao: l.primeira_prestacao,
    montante: numeroOpcional(l.montante),
    prestacao: numeroOpcional(l.prestacao),
    prazoEmMeses: numeroOpcional(l.prazo_em_meses),
    taxaAnual: numeroOpcional(l.taxa_anual),
    terminadoEm: l.terminado_em ?? undefined,
    deRegular: l.de_regular ?? undefined,
    criadoEm: l.criado_em,
  });
}

/** O que se escreve numa mudança: o que se edita na folha. A casa, a marca de
 *  onde veio e o dia em que nasceu não mudam. */
export const mudancaDoCredito = (c: Pick<Credito, "nome" | "primeiraPrestacao" | "montante" | "prestacao" | "prazoEmMeses" | "taxaAnual" | "terminadoEm">) => ({
  nome: c.nome,
  primeira_prestacao: c.primeiraPrestacao,
  montante: ouNull(c.montante),
  prestacao: ouNull(c.prestacao),
  prazo_em_meses: ouNull(c.prazoEmMeses),
  taxa_anual: ouNull(c.taxaAnual),
  terminado_em: ouNull(c.terminadoEm),
});

/** A linha inteira de um crédito novo, para a loja e para os scripts (a
 *  demonstração e a passagem do Base44). */
export const creditoParaLinha = (c: Credito, organizacaoId: string) => ({
  id: c.id,
  organizacao_id: organizacaoId,
  casa_id: c.casaId,
  ...mudancaDoCredito(c),
  de_regular: ouNull(c.deRegular),
  criado_em: c.criadoEm,
});
