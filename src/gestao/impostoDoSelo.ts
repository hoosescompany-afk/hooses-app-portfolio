import { idDoRascunhoDoContrato } from "../contratacao/rascunhos";
import type { RascunhoDeContrato } from "../contratacao/rascunhos";
import { impostoDoSeloDe } from "../contratacao/impostoDoSelo";
import { contratoEscreveOImpostoDoSelo } from "../modelos/loja";

/** O imposto do selo a cargo de quem arrenda, num contrato que já existe: a
 *  regra que a ficha do contrato usa para o dizer nas condições, e que os
 *  Relatórios usam para contar o reembolso (caderno
 *  `docs/cadernos/2026-10-30-impostos-e-media.md`, decisão 3). Uma regra só,
 *  para os dois nunca discordarem.
 *
 *  **Só um contrato que saiu de um rascunho o escreve**: com os modelos que o
 *  rascunho fixou ao gerar-se e o dia em que se gerou
 *  (`contratoEscreveOImpostoDoSelo`). Os do exemplo, os importados (que não
 *  dizem quem o paga), as renovações por aditamento (que não têm texto próprio)
 *  e os gerados antes de 28 de outubro de 2026 não têm a cláusula. O valor é o
 *  que o contrato escreve (`impostoDoSeloDe`), com as rubricas do rascunho, que
 *  são as que se assinaram. */
export function seloACargoDeQuemArrenda(
  contratoId: string,
  tipo: "quarto" | "casa",
  rascunhos: readonly RascunhoDeContrato[],
): { origem: RascunhoDeContrato; valor: number } | null {
  const rascunhoId = idDoRascunhoDoContrato(contratoId);
  const origem = rascunhoId ? rascunhos.find((r) => r.id === rascunhoId && r.assinadoEm) : undefined;
  if (!origem) return null;
  // Com uma empresa arrendatária, o lugar do modelo é o da empresa, seja quantos
  // forem os residentes (`lugarDoContrato`).
  const comEmpresa = Boolean(origem.empresaId);
  if (!contratoEscreveOImpostoDoSelo(tipo, origem.convites.length, origem.modelos ?? {}, origem.geradoEm, comEmpresa)) {
    return null;
  }
  return { origem, valor: impostoDoSeloDe(origem.rubricas, tipo) };
}

/** O reembolso do imposto do selo de cada contrato que o põe a cargo de quem
 *  arrenda, pelo id do contrato: o que os Relatórios contam no mês em que o
 *  contrato começa, presumido pago na assinatura. Os outros contratos não
 *  estão aqui. */
export function reembolsosDoSelo(
  contratos: readonly { contrato: { id: string }; unidade: { tipo: "quarto" | "casa" } }[],
  rascunhos: readonly RascunhoDeContrato[],
): ReadonlyMap<string, number> {
  const mapa = new Map<string, number>();
  for (const c of contratos) {
    const selo = seloACargoDeQuemArrenda(c.contrato.id, c.unidade.tipo, rascunhos);
    if (selo) mapa.set(c.contrato.id, selo.valor);
  }
  return mapa;
}
