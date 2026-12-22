import type { Credito } from "../creditos/modelo";
import type { InvestimentoDaCasa } from "./modelo";

/** O investimento das casas do seed, por baixo da loja (`investimento/loja.ts`),
 *  como o exemplo das despesas. Mostra as quatro maneiras que o relatório tem de
 *  saber dizer: o Barreiro comprado com crédito, o Lavradio sem crédito, o Seixal
 *  com crédito e uma avaliação do banco, que manda sobre a estimativa do INE, e
 *  a Moita sem nada, para se ver uma casa por preencher. As obras de cada uma
 *  são despesas, no exemplo das despesas, e os créditos estão a seguir
 *  (`CREDITOS_DE_EXEMPLO`), na tabela deles.
 *
 *  Os valores são de exemplo, e não os de casa nenhuma. As datas são fixas: uma
 *  compra não anda com o dia de hoje. */
export const INVESTIMENTOS_DE_EXEMPLO: Record<string, InvestimentoDaCasa> = {
  c1: {
    compra: { valor: 168_000, data: "2019-03-15" },
    aquisicao: { imt: 5_120, impostoDoSelo: 1_344, escrituraERegisto: 1_150, mediacao: 6_150 },
    area: 118,
  },
  c2: {
    compra: { valor: 145_000, data: "2021-06-10" },
    aquisicao: { imt: 3_300, impostoDoSelo: 1_160, escrituraERegisto: 980 },
    area: 96,
  },
  c3: {
    compra: { valor: 210_000, data: "2018-09-20" },
    aquisicao: { imt: 7_870, impostoDoSelo: 1_680, escrituraERegisto: 1_200, mediacao: 7_380 },
    area: 152,
    avaliacao: { valor: 405_000, data: "2026-03-18", quem: "Banco, para a renegociação do crédito" },
  },
};

/** Os créditos das casas do exemplo (caderno `2026-10-30-creditos.md`), que o
 *  `scripts/demonstracao.mjs` escreve na tabela `creditos`: os dois créditos à
 *  habitação de antes, com o plano inteiro (o montante, o prazo e a TAN), e a
 *  primeira prestação no mês a seguir ao da escritura. As contas ficam as de
 *  antes. Os ids são fixos, para a demonstração os repor iguais. */
export const CREDITOS_DE_EXEMPLO: Credito[] = [
  {
    id: "cr-barreit4", casaId: "c1", nome: "Crédito à habitação", primeiraPrestacao: "2019-04-15",
    montante: 134_400, prazoEmMeses: 360, taxaAnual: 3.1, criadoEm: "2019-03-15T12:00:00.000Z",
  },
  {
    id: "cr-seixa2t5", casaId: "c3", nome: "Crédito à habitação", primeiraPrestacao: "2018-11-01",
    montante: 150_000, prazoEmMeses: 420, taxaAnual: 2.4, criadoEm: "2018-10-01T12:00:00.000Z",
  },
];
