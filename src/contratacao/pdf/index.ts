/** O contrato e o regulamento em PDF, para os ecrãs.
 *
 *  Decidido pelo Bruno a 7 de outubro de 2026 (caderno
 *  `docs/cadernos/2026-10-07-documento-em-pdf.md`): o documento do contrato é o
 *  PDF, que é o que se manda aos titulares e aos proprietários, o que se assina
 *  e o que se arquiva. A app gera-o no browser, e abre-o num separador novo ou
 *  descarrega-o com o nome certo. Desde 11 de outubro de 2026 (caderno
 *  `2026-10-07-regulamento-da-casa.md`) leva no fim o Regulamento Interno da
 *  casa, como anexo; e o regulamento de cada casa tem também o seu PDF, sem o
 *  contrato, que é o que o endereço do regulamento abre.
 *
 *  **Este módulo é leve**, e é o único que os ecrãs importam. A biblioteca, a
 *  letra, os quatro modelos de contrato e os dois do regulamento só se carregam
 *  por `import()` dentro de `pdfDoContrato` e de `pdfDoRegulamento`, na
 *  primeira vez que alguém pede um PDF; o bundle principal não os traz. */
import type { FonteDoRegulamento } from "../../dados/seed";
import type { BlocoDoDocumento, DadosDoDocumento, Falta } from "../documento";
import type { FonteComModelos } from "../regulamento";
import { nomesDosTitulares } from "../../gestao/contratos";
import { arvoreDaLiquidacao } from "../../contratos/documentoDaLiquidacao";
import type { DocumentoDaLiquidacao } from "../../contratos/documentoDaLiquidacao";
import { carregarTextos } from "../../modelos/loja";

export { abrirPdf, descarregarPdf } from "./separador";
export type { OQueSeAbre } from "./separador";

/** O que se pode pôr num PDF: o documento preenchido, o nome do ficheiro
 *  (`nomeDoFicheiroDoContrato`), que é também o título do PDF, e o regulamento
 *  da casa, que vai anexo.
 *
 *  `regulamento` é o que o regulamento da casa do contrato lê, montado como em
 *  todo o lado (`FonteDoRegulamento`): na gestão,
 *  `gestao.regulamentoDaCasa(linha.casa.id)`; no residente, `r.regulamento`.
 *  **Sem ele, o anexo do PDF diz que falta** — por extenso, no sítio dele —, e
 *  não acaba no contrato como se não houvesse anexo nenhum: todos os contratos
 *  o levam (decisão 2 do caderno do regulamento). Os três sítios que geram o
 *  contrato passam-no — a ficha do contrato, a do rascunho e o residente —, e
 *  as fichas contam as faltas do PDF inteiro (`faltasDoContratoComOAnexo`).
 *  É opcional porque a vista pode não ter a casa (`regulamentoDaCasa` dá
 *  `null`), e então o anexo diz que falta, e essa falta trava o envio. */
export type ContratoParaPdf = { dados: DadosDoDocumento; nome: string; regulamento?: FonteDoRegulamento };

/** As cores lêem-se dos tokens na raiz da página, de cada vez, e são só as de
 *  paleta, que nenhum tema muda (`cores.ts`): o PDF sai igual em modo claro e
 *  em modo escuro. */
async function opcoesDoMotor() {
  const [{ LETRA }, { coresDoPdf }] = await Promise.all([import("./letra"), import("./cores")]);
  const raiz = getComputedStyle(document.documentElement);
  return { cores: coresDoPdf((token) => raiz.getPropertyValue(token)), letra: LETRA };
}

/** Gera o PDF do contrato, com o regulamento da casa anexo. Lento na primeira
 *  vez (carrega a biblioteca e a letra), rápido depois.
 *
 *  Espera primeiro pelos textos dos modelos próprios que estejam no IndexedDB
 *  (`carregarTextos`, em `modelos/loja.ts`): um contrato gerado com um deles
 *  sai com o texto dele, e não com a falta de quem ainda o esperava.
 *
 *  Falha — e quem chama diz que não foi possível gerar o PDF — se a biblioteca
 *  não carregar ou se faltar um token. */
export async function pdfDoContrato(c: ContratoParaPdf): Promise<Blob> {
  const [{ gerarPdf }, opcoes] = await Promise.all([import("./motor"), opcoesDoMotor(), carregarTextos()]);
  return gerarPdf(c, opcoes);
}

/** Gera o PDF do regulamento de uma casa, sozinho: o que o endereço do
 *  regulamento abre e se descarrega, com o nome de
 *  `nomeDoFicheiroDoRegulamento`. É o mesmo texto que vai anexo aos contratos
 *  da casa, com o modelo que a organização tem hoje em uso — ou, com
 *  `fonte.modelos`, o que se pedir: é assim que as Definições mostram um modelo
 *  ("Ver o modelo"), `{ [lugar]: versao }` para um próprio e `{}` para o da
 *  Hooses. Falha como o do contrato. */
export async function pdfDoRegulamento(fonte: FonteComModelos): Promise<Blob> {
  const [{ gerarPdfDoRegulamento }, opcoes] = await Promise.all([import("./motor"), opcoesDoMotor(), carregarTextos()]);
  return gerarPdfDoRegulamento(fonte, nomeDoFicheiroDoRegulamento(fonte.casa), opcoes);
}

/** Gera o PDF de um relatório da gestão (`arvoreDoRelatorio`, em
 *  `gestao/relatorios.ts`), pelo motor do contrato: o papel timbrado, a Exo,
 *  as tabelas do regulamento e "Página N de M", com a gestora como autora.
 *  Não lê modelo nenhum, e por isso não espera pelos textos do IndexedDB.
 *  Falha como o do contrato. */
export async function pdfDoRelatorio(blocos: BlocoDoDocumento[], nome: string, autor: string): Promise<Blob> {
  const [{ pdfDoDocumento }, opcoes] = await Promise.all([import("./motor"), opcoesDoMotor()]);
  return pdfDoDocumento({ blocos }, { nome, autor }, opcoes);
}

/** Gera o PDF da liquidação da caução de um contrato (`documentoDaLiquidacao`
 *  e a árvore dele, `arvoreDaLiquidacao`, em `contratos/documentoDaLiquidacao.ts`),
 *  pelo motor do contrato, como o do relatório: o papel timbrado, a Exo, as
 *  tabelas e "Página N de M", com a gestora como autora e o nome "Liquidação
 *  da caução - …" como título. É a discriminação escrita que o 10.7 do
 *  regulamento de quarto e o 15.3 da casa inteira pedem. `hoje` em
 *  "AAAA-MM-DD", o dia em que se prepara. Falha como o do contrato. */
export async function pdfDaLiquidacao(d: DocumentoDaLiquidacao, hoje: string): Promise<Blob> {
  const [{ pdfDoDocumento }, opcoes] = await Promise.all([import("./motor"), opcoesDoMotor()]);
  return pdfDoDocumento({ blocos: arvoreDaLiquidacao(d, hoje) }, { nome: d.nome, autor: d.autor }, opcoes);
}

/** O que falta ao regulamento de uma casa, para a lista do que falta
 *  (`FaltasDoDocumento`) num ecrã que não carregou o motor: lê os modelos do
 *  regulamento por `import()`, como o PDF, sem a biblioteca. Vazia, o
 *  regulamento está completo. */
export async function carregarFaltasDoRegulamento(fonte: FonteDoRegulamento): Promise<Falta[]> {
  const [{ faltasDoRegulamento }] = await Promise.all([import("../regulamento"), carregarTextos()]);
  return faltasDoRegulamento(fonte);
}

/** "Contrato de arrendamento - Quarto 3 - Barreiro T4 - Rita Cardoso": o nome
 *  do ficheiro, sem a extensão, e o título do PDF. Sem os titulares quando
 *  ainda não há. Hífens e não pontos médios, que nem todos os sistemas de
 *  ficheiros os aceitam bem.
 *
 *  Serve uma linha de contrato ou de rascunho da gestão, que têm os dois a
 *  unidade, a casa e os titulares pela ordem do contrato.
 *
 *  Com uma empresa arrendatária, a firma no lugar dos titulares ("… - Barreiro
 *  T4 - Obras do Sul, Lda."): é ela a parte que assina, e os residentes que
 *  indica podem mudar sem o contrato mudar de nome. `firma` vem à parte porque
 *  a linha só tem o id da empresa; sem ela, como antes. */
export function nomeDoFicheiroDoContrato(
  dados: {
    unidade: { nome: string };
    casa: { nome: string };
    titulares: readonly { nome: string }[];
  },
  firma?: string,
): string {
  const partes = ["Contrato de arrendamento", dados.unidade.nome, dados.casa.nome];
  if (firma?.trim()) partes.push(firma.trim());
  else if (dados.titulares.length > 0) partes.push(nomesDosTitulares(dados.titulares));
  return partes.join(" - ");
}

/** "Regulamento interno - Barreiro T4": o nome do ficheiro do regulamento de
 *  uma casa, sem a extensão, e o título do PDF. Com hífen, pela razão do do
 *  contrato. */
export const nomeDoFicheiroDoRegulamento = (casa: { nome: string }) => `Regulamento interno - ${casa.nome}`;
