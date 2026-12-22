import { textoDasPecas } from "../documento";
import type { AssinaturaNoContrato, BlocoDoDocumento, Peca, ProprietarioNoContrato } from "../documento";

/** Onde vai a assinatura guardada de cada proprietário, no PDF de um contrato
 *  gerado (caderno da casa configurável, secção 3-A).
 *
 *  O texto do contrato não muda: a assinatura é uma imagem que o PDF desenha
 *  por cima da linha onde o Senhorio assina, e quem a tem não deixa de ter a
 *  linha — fica assinada. Os modelos não marcam essa linha, e por isso ela
 *  reconhece-se pelo que os modelos lá escrevem, que é diferente nas duas
 *  famílias:
 *    - **nos de quarto**, uma linha de traços com "Senhorio" no parágrafo de
 *      baixo; com vários proprietários, a linha repete-se, uma por cada um e
 *      pela ordem do contrato (`repetirOSenhorio`, em `documento.ts`), e a
 *      assinatura de cada um vai na sua;
 *    - **nos de casa inteira**, sem traços, o parágrafo "Senhorio:
 *      {{NOME_PROPRIETARIO}}", um por proprietário, cada um com o número dele
 *      na marca (`@2`, `@3`); a assinatura vai por cima do nome.
 *
 *  Quando o Bruno mudar o sítio das assinaturas num modelo, isto deixa de as
 *  encontrar e as linhas ficam em branco, como se ninguém tivesse assinatura
 *  guardada: o contrato continua certo, e assina-se à mão.
 *
 *  Só funções puras, sem a biblioteca: o motor usa-as, e o script testa-as. */

/** As assinaturas de cada bloco que é uma linha de assinatura do Senhorio,
 *  pelo índice do bloco: uma entrada por linha desse bloco, `null` onde o
 *  proprietário não tem assinatura guardada. Só entram os blocos com alguma. */
export type AssinaturasNasLinhas = ReadonlyMap<number, readonly (AssinaturaNoContrato | null)[]>;

/** O rótulo por baixo dos traços do Senhorio, nos modelos de quarto. */
const ROTULO_DO_SENHORIO = "Senhorio";

/** O princípio do parágrafo onde o Senhorio assina, nos de casa inteira. */
const ASSINA_O_SENHORIO = "Senhorio:";

/** A marca do nome do proprietário, com o número dele quando há vários. */
const MARCA_DO_NOME = /^NOME_PROPRIETARIO(?:@(\d+))?$/;

/** De que proprietário é o nome que um parágrafo escreve (0 para o primeiro),
 *  pela primeira marca do nome que lá estiver, preenchida ou em falta. */
function proprietarioDoNome(pecas: readonly Peca[]): number | null {
  for (const p of pecas) {
    if (p.tipo === "valor" || p.tipo === "falta") {
      const m = MARCA_DO_NOME.exec(p.marca);
      if (m) return (m[1] ? Number(m[1]) : 1) - 1;
    } else if (p.tipo === "forte" || p.tipo === "enfase" || p.tipo === "ligacao") {
      const dentro = proprietarioDoNome(p.filhos);
      if (dentro !== null) return dentro;
    }
  }
  return null;
}

/** As linhas do Senhorio que levam uma assinatura guardada. Vazio quando
 *  nenhum proprietário a tem — e então o PDF sai igual ao de antes de haver
 *  assinaturas. */
export function assinaturasNasLinhas(
  blocos: readonly BlocoDoDocumento[],
  proprietarios: readonly ProprietarioNoContrato[],
): AssinaturasNasLinhas {
  const linhas = new Map<number, (AssinaturaNoContrato | null)[]>();
  if (!proprietarios.some((p) => p.assinatura)) return linhas;
  const de = (indice: number) => proprietarios[indice]?.assinatura ?? null;

  blocos.forEach((b, i) => {
    if (b.tipo === "assinatura") {
      const rotulo = blocos[i + 1];
      if (rotulo?.tipo !== "paragrafo" || textoDasPecas(rotulo.conteudo).trim() !== ROTULO_DO_SENHORIO) return;
      const deCadaUm = Array.from({ length: b.linhas }, (_, n) => de(n));
      if (deCadaUm.some(Boolean)) linhas.set(i, deCadaUm);
      return;
    }
    if (b.tipo === "paragrafo" && textoDasPecas(b.conteudo).trimStart().startsWith(ASSINA_O_SENHORIO)) {
      const indice = proprietarioDoNome(b.conteudo);
      const assinatura = indice === null ? null : de(indice);
      if (assinatura) linhas.set(i, [assinatura]);
    }
  });
  return linhas;
}
