/** O imposto do selo do arrendamento, que os contratos põem a cargo do
 *  arrendatário (decisão do Bruno a 28 de outubro de 2026: "todos os contratos
 *  devem referir isso").
 *
 *  A taxa é a da verba 2 da Tabela Geral do Imposto do Selo: 10 % da renda de um
 *  mês. Paga-se uma vez, quando o senhorio comunica o contrato à Autoridade
 *  Tributária (até ao fim do mês seguinte ao do início), e outra vez só num
 *  aumento de renda acordado, sobre o aumento. Quem o deve ao Estado é o senhorio
 *  (é o sujeito passivo); pô-lo a cargo do arrendatário é um acordo entre as
 *  partes, e por isso está escrito no contrato, com o valor: 3.8 nos modelos de
 *  quarto da Hooses, 17.3 nos de casa inteira (`{{IMPOSTO_DO_SELO}}`).
 *
 *  **A base é o valor mensal global**: a renda habitacional, a provisão de
 *  consumos e a taxa de serviços, somadas (o Bruno, a 28 de outubro de 2026: "o
 *  imposto do selo é sobre 10% não apenas da renda, mas de todos os valores
 *  somados, ou seja, renda + despesas"). Numa casa inteira é só a renda: os
 *  modelos de casa inteira não escrevem as outras duas, e o 17.3 diz "10 % da
 *  renda de um mês". Para o valor do contrato bater com o que a AT liquida,
 *  o Modelo 2 declara o mesmo valor mensal; a app, nos recibos, conta como renda
 *  só a renda habitacional (`baseTributavel`, em `dados/seed.ts`), e quem faz a
 *  contabilidade acerta as duas coisas (ver "Por decidir" no `CLAUDE.md`).
 *
 *  Módulo leve, sem os modelos: o documento conta-o pela marca e os ecrãs das
 *  condições mostram-no antes de se assinar. */

import type { Rubricas } from "../dados/seed";
import { euros } from "../lib/formato";

/** A taxa da verba 2, em percentagem da renda de um mês. */
export const TAXA_DO_IMPOSTO_DO_SELO = 10;

/** O nome da marca, sem chavetas. */
export const MARCA_DO_IMPOSTO_DO_SELO = "IMPOSTO_DO_SELO";

/** O dia em que os modelos da Hooses passaram a escrever o imposto do selo. O
 *  texto da Hooses não tem versões, e um rascunho gerado antes deste dia enviou
 *  um contrato sem a cláusula: os ecrãs não lha atribuem (`geradoEm`). */
export const DESDE_O_IMPOSTO_DO_SELO = "2026-10-28";

/** O imposto do selo de um valor mensal, ao cêntimo: 520,00 € dão 52,00 €, e
 *  449,95 € dão 45,00 € (44,995 arredondado para cima, como se arredonda o
 *  meio cêntimo). Conta-se em cêntimos inteiros, para 0,1 × 449,95 não sair
 *  44,994999… */
export function impostoDoSelo(valorMensal: number): number {
  const centimos = Math.round(valorMensal * 100);
  return Math.round((centimos * TAXA_DO_IMPOSTO_DO_SELO) / 100) / 100;
}

/** A base do imposto, em cêntimos inteiros somados: num quarto, as três
 *  rubricas; numa casa inteira, só a renda, que é o que o contrato escreve. Uma
 *  rubrica que falta conta zero. */
export function baseDoImpostoDoSelo(r: Partial<Rubricas>, tipo: "quarto" | "casa"): number {
  const c = (v: number | undefined) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v * 100) : 0);
  if (tipo === "casa") return c(r.rendaHabitacional) / 100;
  return (c(r.rendaHabitacional) + c(r.provisaoDeConsumos) + c(r.taxaDeServicos)) / 100;
}

/** O imposto do selo de um contrato, pelas rubricas e pelo tipo da unidade. */
export const impostoDoSeloDe = (r: Partial<Rubricas>, tipo: "quarto" | "casa") =>
  impostoDoSelo(baseDoImpostoDoSelo(r, tipo));

/** Como os ecrãs da gestão o escrevem nas condições: "52,00 €, a cargo do
 *  arrendatário", ou "dos arrendatários" com dois titulares, como o contrato
 *  diz. Com uma empresa arrendatária, "a cargo da arrendatária": é ela a parte
 *  no contrato, e os residentes não o pagam, sejam quantos forem. Quando se
 *  paga é o que o modelo diz, e a ficha não o repete. */
export const textoDoImpostoDoSelo = (
  r: Partial<Rubricas>,
  tipo: "quarto" | "casa",
  titulares = 1,
  empresa = false,
) =>
  `${euros(impostoDoSeloDe(r, tipo))}, a cargo ${
    empresa ? "da arrendatária" : titulares > 1 ? "dos arrendatários" : "do arrendatário"
  }`;
