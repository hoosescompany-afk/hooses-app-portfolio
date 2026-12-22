import type {
  Casa, ContactoDeEmergencia, Contrato, Documento, DocumentoDeIdentificacao, Inquilino, Proprietario, Rubricas,
} from "../dados/seed";
import { ALFABETO_DAS_LIGACOES, fimEfectivo } from "../dados/seed";
import { data, isoLocal } from "../lib/formato";
import { ACEITA_DE_CONTRATO, eFicheiroDeContrato } from "../lib/tiposDeFicheiro";
import type { BaseDaContratacao, Convite, RascunhoDeContrato, Recusa } from "./rascunhos";
import {
  DURACAO_MAXIMA_EM_MESES, comOsAssinados, contratoQueRenova, contratosQueSobrepoem, dadosIniciais, diaValido,
  emailsDeOutraPessoa, fimDoContrato, nifEscrito, telemovelEscrito,
} from "./rascunhos";

/** O contrato importado: o que já foi assinado fora da app e a gestão traz para
 *  cá, com o ficheiro (caderno `docs/cadernos/2026-10-11-modelos-e-importar-
 *  contrato.md`, secção 3).
 *
 *  É o par de `rascunhos.ts`, pela mesma razão: as regras são funções puras, que
 *  recebem o estado e devolvem o seguinte, para se provarem num script sem
 *  `localStorage` nem React. Quem guarda é `lojaDosImportados.ts`; os bytes do
 *  ficheiro vivem no IndexedDB, por `lib/documentos.ts`.
 *
 *  **Não é um rascunho, e não passa pelos modelos.** O contrato já está escrito
 *  e assinado: não há convites, não há documento a gerar, nem anexo, nem a
 *  assinatura guardada do proprietário. O documento do contrato é o ficheiro
 *  que se importou. E por isso não há o limite de dois titulares dos modelos —
 *  o contrato tem os que tem.
 *
 *  **Guarda-se o que a gestão escreveu, e o contrato conta-se dele**, como o de
 *  um rascunho assinado: o `Contrato`, os `Inquilino` e o `Documento` saem do
 *  importado de cada vez que se pedem (`comOsImportados`), e juntam-se aos do
 *  seed pelo mesmo caminho dos assinados. Só se fixam ao importar as duas
 *  coisas que dependem do que já havia nesse dia, como na contratação: quem
 *  cada titular passou a ser (`inquilinoId`) e o contrato que este renova.
 *
 *  **Obrigatório é o que a lei pede a um contrato de arrendamento e o que a app
 *  precisa para o gerir** (art. 2.º do DL 160/2006 e o NRAU): as partes — os
 *  titulares com nome e NIF; o senhorio sai dos proprietários da casa —, o
 *  locado, a renda, a data de celebração, o início e o prazo, e a caução, em
 *  que zero é um valor. Mais o email e o telemóvel de cada titular, por
 *  decisão do Bruno a 11 de outubro de 2026: é por eles que a pessoa entra na
 *  app e que a gestão a contacta. */

/* --- O que se pede ---------------------------------------------------------------- */

/** Os passos do "Importar contrato", pela ordem do pop-up. O quinto, rever, não
 *  pede nada: mostra os outros. */
export type PassoDaImportacao = "ficheiro" | "unidade" | "condicoes" | "titulares";

export const PASSOS_DA_IMPORTACAO: readonly PassoDaImportacao[] = ["ficheiro", "unidade", "condicoes", "titulares"];

/** Um titular como a gestão o escreve, a partir do contrato que tem na mão.
 *
 *  **Em texto, vazio enquanto não se escreveu**, como os dados do convite: o
 *  pop-up guarda o que se escreve, e um campo a meio é um texto a meio. Os
 *  quatro primeiros são obrigatórios; os outros são os que a ficha do
 *  inquilino mostra como "Por preencher", e chegam quando a gestão os tiver. O
 *  documento e o contacto de emergência entram inteiros ou não entram: metade
 *  de um documento diz-se, e não se perde em silêncio. */
export type TitularDaImportacao = {
  nome: string;
  nif: string;
  email: string;
  telemovel: string;
  documento?: { tipo: DocumentoDeIdentificacao["tipo"] | ""; numero: string; validade: string };
  estadoCivil?: string;
  naturalidade?: string;
  /** "AAAA-MM-DD". */
  dataNascimento?: string;
  emergencia?: { nome: string; relacao: string; telemovel: string };
};

/** O prazo, como o contrato o diz: a duração em meses, ou o dia em que acaba.
 *  `null` e "" são o que ainda não se escreveu. */
export type PrazoDaImportacao = { duracaoMeses: number | null } | { fim: string };

/** O que o pop-up junta ao longo dos passos. As datas em "AAAA-MM-DD", vazias
 *  enquanto não se escreveram; os valores em euros, `null` enquanto não se
 *  escreveram — a caução a zero é um valor, e não a falta dele. */
export type PedidoDeImportacao = {
  /** O contrato assinado: o PDF, ou uma fotografia dele, como no "Marcar como
   *  assinado". Um `File` de um `<input type="file">`. */
  ficheiro: Blob | null;
  /** O quarto ou a casa inteira; "" enquanto não se escolheu. */
  unidadeId: string;
  celebradoEm: string;
  inicio: string;
  prazo: PrazoDaImportacao;
  rendaHabitacional: number | null;
  /** As outras rubricas, quando o contrato as tem; sem elas, zero. */
  provisaoDeConsumos?: number | null;
  taxaDeServicos?: number | null;
  caucao: number | null;
  /** Quando a caução entrou, se já se sabe. Com a caução a zero não se guarda:
   *  não há dia em que zero euros tenham entrado. */
  caucaoRecebidaEm?: string;
  /** A devolução, num contrato importado que já acabou e a teve. Sem ela, um
   *  contrato antigo com a caução recebida ficava "Caução por devolver" para
   *  sempre, que a app ainda não tem onde a registar depois. */
  caucaoDevolvida?: { data: string; valor: number | null; motivo?: string };
  comunicadoAsFinancas?: string;
  /** Se o contrato diz que se renova sozinho no termo. Não, por omissão: os
   *  modelos da Hooses afastam-no, e um contrato de fora só o tem quando o
   *  escreve. Só cala os alertas da renovação (`gestao/alertasLegais.ts`). */
  renovaAutomaticamente?: boolean;
  /** Um ou mais, o principal primeiro. Sem limite: o contrato já está escrito.
   *  Com uma empresa, os residentes que ela indica. */
  titulares: TitularDaImportacao[];
  /** A empresa que arrenda, quando é uma empresa (caderno
   *  `docs/cadernos/2026-11-11-empresa-arrendataria.md`): o id dela. É ela a
   *  parte do contrato, com o NIPC, e os titulares são os residentes, a quem a
   *  lei não pede o NIF. */
  empresaId?: string;
};

/** O que o `accept` do campo do ficheiro leva: os mesmos do "Marcar como
 *  assinado". */
export const TIPOS_DO_FICHEIRO_IMPORTADO = ACEITA_DE_CONTRATO;

/* --- O que se guarda ---------------------------------------------------------------- */

/** Um titular de um contrato importado, já arrumado como a app escreve — o
 *  NIF em grupos, o telemóvel com o indicativo, o email em minúsculas — e com
 *  quem passou a ser (`inquilinoId`), fixado ao importar. */
export type TitularImportado = {
  inquilinoId: string;
  nome: string;
  nif: string;
  email: string;
  telemovel: string;
  documento?: DocumentoDeIdentificacao;
  estadoCivil?: string;
  naturalidade?: string;
  dataNascimento?: string;
  emergencia?: ContactoDeEmergencia;
};

/** Um contrato importado, como a loja o guarda.
 *    `celebradoEm`  o dia em que se assinou, que a lei pede e que o `Contrato`
 *                   não tem: é a data do documento (`Documento.emitidoEm`);
 *    `fim`          o último dia, escrito ou contado da duração;
 *    `ficheiro`     só o nome, o tipo e o tamanho: os bytes vivem no IndexedDB
 *                   deste browser, pela chave do importado (`lib/documentos.ts`);
 *    `importadoEm`  "AAAA-MM-DDTHH:MM", quando a gestão o trouxe;
 *    `renovaDe`     o contrato que este renova, fixado ao importar, com o
 *                   sentido do `Contrato.renovaDe`;
 *    `renovaAutomaticamente` só quando é verdade, como no `Contrato`. */
export type ContratoImportado = {
  id: string;
  unidadeId: string;
  celebradoEm: string;
  inicio: string;
  fim: string;
  rubricas: Rubricas;
  caucao: number;
  caucaoRecebidaEm?: string;
  caucaoDevolvida?: { data: string; valor: number; motivo?: string };
  comunicadoAsFinancas?: string;
  titulares: TitularImportado[];
  ficheiro: { nome: string; tipo: string; bytes: number };
  importadoEm: string;
  renovaDe?: string;
  renovaAutomaticamente?: boolean;
  /** A empresa que arrenda, quando é uma empresa. */
  empresaId?: string;
};

/** O que a loja guarda. Um objeto, e não a lista solta, para poder crescer sem
 *  mudar de forma, como o da contratação. */
export type EstadoDosImportados = { importados: ContratoImportado[] };

export const ESTADO_VAZIO_DOS_IMPORTADOS: EstadoDosImportados = { importados: [] };

/** O que as regras precisam de saber do resto da app, **já com tudo junto**: as
 *  casas e as unidades da loja das casas, os proprietários, e os contratos e as
 *  pessoas do seed, dos rascunhos assinados e dos outros importados. A loja
 *  monta-a (`comOsAssinadosDoSeed`); um script passa o que quiser. */
export type BaseDaImportacao = Pick<BaseDaContratacao, "unidades" | "contratos" | "inquilinos"> & {
  casas: readonly Casa[];
  proprietarios: readonly Proprietario[];
};

/* --- Os ids ------------------------------------------------------------------------- */

/* O prefixo dos contratos importados. Os do seed não o têm ("ct2") e os dos
   rascunhos têm outro ("ct-"), e é por isso que o id chega para dizer de onde
   veio um contrato — como diz o `idDoRascunhoDoContrato`. */
const PREFIXO_DO_CONTRATO = "ci-";
/* O do documento do contrato, o mesmo dos outros: "doc-contrato-" à frente do
   id do contrato. `idDoRascunhoDoDocumento` não o confunde com o de um
   rascunho, porque o contrato dele não começa por "ct-". */
const PREFIXO_DO_DOCUMENTO = "doc-contrato-";

/** O id do contrato que sai de um importado. Conta-se, e não se guarda. */
export const idDoContratoDoImportado = (importadoId: string) => `${PREFIXO_DO_CONTRATO}${importadoId}`;

/** O caminho de volta: o importado de onde saiu um contrato, ou `null` quando o
 *  contrato não foi importado. Não confere se o importado existe. */
export function idDoImportadoDoContrato(contratoId: string): string | null {
  if (!contratoId.startsWith(PREFIXO_DO_CONTRATO)) return null;
  return contratoId.slice(PREFIXO_DO_CONTRATO.length) || null;
}

/** O id do documento do contrato importado: o "Contrato de arrendamento" que
 *  abre o ficheiro. */
export const idDoDocumentoDoImportado = (importadoId: string) =>
  `${PREFIXO_DO_DOCUMENTO}${idDoContratoDoImportado(importadoId)}`;

/** O caminho de volta: o importado de onde saiu um documento, ou `null`. É o
 *  que diz ao cartão do documento que há um ficheiro guardado neste browser. */
export function idDoImportadoDoDocumento(documentoId: string): string | null {
  if (!documentoId.startsWith(PREFIXO_DO_DOCUMENTO)) return null;
  return idDoImportadoDoContrato(documentoId.slice(PREFIXO_DO_DOCUMENTO.length));
}

/** Se um contrato foi importado: é a pergunta que a ficha faz para dizer a
 *  origem, para não gerar o PDF dos modelos — o documento é o ficheiro — e para
 *  dizer que os pagamentos começam vazios. */
export const eImportado = (c: Pick<Contrato, "origem">) => c.origem === "importado";

/** O importado de onde saiu um contrato, com o que só ele sabe: o dia em que se
 *  celebrou, quando se importou e o nome do ficheiro. `undefined` num contrato
 *  que não foi importado. */
export function importadoDoContrato(
  importados: readonly ContratoImportado[],
  contratoId: string,
): ContratoImportado | undefined {
  const id = idDoImportadoDoContrato(contratoId);
  return id ? importados.find((i) => i.id === id) : undefined;
}

/* Ao acaso e não em sequência, como os rascunhos: dois separadores a contar do
   mesmo número davam o mesmo id. No alfabeto das ligações do seed, que é o de
   todos os ids que a app inventa. */
function aoAcaso(tamanho: number): string {
  const bytes = new Uint8Array(tamanho);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
  else for (let i = 0; i < tamanho; i++) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (b) => ALFABETO_DAS_LIGACOES[b % ALFABETO_DAS_LIGACOES.length]).join("");
}

/** Um id novo para um importado. A loja escolhe-o antes de guardar o ficheiro,
 *  que se guarda pela chave dele. */
export const novoIdDoImportado = () => aoAcaso(8);
/* O formato dos inquilinos novos da contratação, para uma pessoa nova ser
   igual venha de onde vier. */
const novoIdDeInquilino = () => `i-${aoAcaso(8)}`;

/* --- Escrever como a app escreve ---------------------------------------------------- */

const emailArrumado = (email: string) => email.trim().toLowerCase();
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const vazio = (x: string | undefined | null) => !x || !x.trim();

/** "1 Nov 2026", como a interface escreve um dia. */
const dia = (iso: string) => data(`${iso}T12:00`);

/** O último dia do contrato, do prazo que se escreveu: o fim, quando se
 *  escreveu o fim; o que sai da duração (`fimDoContrato`, a mesma regra dos
 *  rascunhos e do documento), quando se escreveu a duração. "" enquanto não se
 *  pode contar. Para o passo de rever o escrever antes de se importar. */
export function fimDoPrazo(inicio: string, prazo: PrazoDaImportacao): string {
  if ("fim" in prazo) return diaValido(prazo.fim) ? prazo.fim : "";
  const meses = prazo.duracaoMeses;
  if (meses === null || !Number.isInteger(meses) || meses < 1 || !diaValido(inicio)) return "";
  return fimDoContrato(inicio, meses);
}

/* "de Ana Lopes", ou "do 2.º titular" enquanto não tem nome: o titular de uma
   frase do que falta. E o mesmo à cabeça de uma frase: "Ana Lopes", "O 2.º
   titular". */
const deQuem = (t: Pick<TitularDaImportacao, "nome">, i: number) =>
  (vazio(t.nome) ? `do ${i + 1}.º titular` : `de ${t.nome.trim()}`);
const quemE = (t: Pick<TitularDaImportacao, "nome">, i: number) =>
  (vazio(t.nome) ? `O ${i + 1}.º titular` : t.nome.trim());

/* O nome que um `File` traz; um `Blob` solto não tem nenhum. */
const nomeDoFicheiro = (f: Blob) =>
  (typeof File !== "undefined" && f instanceof File && f.name.trim()) || "Contrato assinado";

/* --- O que falta, e o que se recusa ------------------------------------------------ */

/** Uma coisa por acertar antes de importar: o que falta, o que está mal
 *  escrito, ou o que a contratação também recusa — a unidade já arrendada
 *  nessas datas, o email que é de outra pessoa.
 *    `passo`    onde se diz, no pop-up;
 *    `campo`    o campo, para a frase ir para junto dele: "ficheiro",
 *               "unidadeId", "celebradoEm", "inicio", "prazo",
 *               "rendaHabitacional", "provisaoDeConsumos", "taxaDeServicos",
 *               "caucao", "caucaoRecebidaEm", "caucaoDevolvida",
 *               "comunicadoAsFinancas", "titulares", e nos titulares os nomes
 *               dos campos de `TitularDaImportacao`;
 *    `titular`  nos titulares, qual, pelo índice no pedido;
 *    `frase`    o que se mostra, e que diz o que fazer. */
export type ProblemaDaImportacao = {
  passo: PassoDaImportacao;
  campo: string;
  titular?: number;
  frase: string;
};

/** Os de um passo, pela ordem em que se dizem: é o que o pop-up mostra, e o
 *  que não o deixa seguir. */
export const problemasDoPasso = (problemas: readonly ProblemaDaImportacao[], passo: PassoDaImportacao) =>
  problemas.filter((p) => p.passo === passo);

/** O primeiro passo com alguma coisa por acertar, ou `null`: para onde o
 *  "Importar" leva quem lá carregou com um passo de trás por acertar. */
export const primeiroPassoPorAcertar = (problemas: readonly ProblemaDaImportacao[]): PassoDaImportacao | null =>
  PASSOS_DA_IMPORTACAO.find((p) => problemas.some((x) => x.passo === p)) ?? null;

/* Um valor em euros que se pode escrever: um número, finito, de zero para
   cima. */
const euroValido = (v: number) => typeof v === "number" && Number.isFinite(v) && v >= 0;

/** Tudo o que há por acertar num pedido, passo a passo e, em cada passo, pela
 *  ordem dos campos. Vazio quando se pode importar.
 *
 *  **Confere contra tudo**: a unidade escolhe-se da junção das casas deste
 *  browser, e os contratos e as pessoas são os do seed, os dos rascunhos
 *  assinados e os dos outros importados. A sobreposição só se conta com a
 *  unidade e as datas certas, e o email de outra pessoa só com o email certo:
 *  o que falta diz-se primeiro.
 *
 *  `agora` é para as datas que não podem ser depois de hoje: um contrato
 *  importado já foi celebrado, e a caução recebida e a comunicação às Finanças
 *  já aconteceram. */
export function problemasDaImportacao(
  pedido: PedidoDeImportacao,
  base: BaseDaImportacao,
  agora = new Date(),
): ProblemaDaImportacao[] {
  const hoje = isoLocal(agora).slice(0, 10);
  const problemas: ProblemaDaImportacao[] = [];
  const diz = (passo: PassoDaImportacao, campo: string, frase: string, titular?: number) =>
    problemas.push({ passo, campo, frase, ...(titular === undefined ? {} : { titular }) });

  /* 1. O ficheiro: é o que se importa. */
  const f = pedido.ficheiro;
  if (!f) diz("ficheiro", "ficheiro", "Falta o ficheiro do contrato assinado.");
  else if (f.size === 0) diz("ficheiro", "ficheiro", "O ficheiro está vazio. Escolha o PDF do contrato assinado.");
  else if (!eFicheiroDeContrato(f)) {
    diz("ficheiro", "ficheiro", "O ficheiro tem de ser o PDF do contrato assinado, ou uma fotografia dele em JPEG, PNG, WebP ou HEIC.");
  }

  /* 2. A unidade, e quem é o senhorio: os proprietários da casa dela. */
  const unidade = base.unidades.find((u) => u.id === pedido.unidadeId);
  if (vazio(pedido.unidadeId)) diz("unidade", "unidadeId", "Falta a unidade: o quarto, ou a casa inteira.");
  else if (!unidade) diz("unidade", "unidadeId", "Essa unidade já não existe. Escolha outra.");
  else {
    const casa = base.casas.find((c) => c.id === unidade.casaId);
    const donos = casa ? casa.proprietarios.filter((id) => base.proprietarios.some((p) => p.id === id)) : [];
    if (!casa) diz("unidade", "unidadeId", "A casa dessa unidade já não existe. Escolha outra.");
    else if (donos.length === 0) {
      diz("unidade", "unidadeId", `A casa ${casa.nome} não tem proprietários, e é deles que sai o senhorio do `
        + "contrato. Acrescente-os na ficha da casa.");
    }
  }

  /* 3. As condições. */
  const fim = condicoes(pedido, hoje, (campo, frase) => diz("condicoes", campo, frase));
  if (unidade && fim) {
    const outro = contratosQueSobrepoem(base.contratos, unidade.id, pedido.inicio, fim)
      .sort((a, b) => a.inicio.localeCompare(b.inicio))[0];
    if (outro) {
      const qual = unidade.tipo === "casa" ? "A casa" : `O ${unidade.nome}`;
      diz("condicoes", "inicio",
        `${qual} já tem um contrato de ${dia(outro.inicio)} a ${dia(fimEfectivo(outro))}, que se sobrepõe a este. `
        + "Confirme as datas, ou a unidade.");
    }
  }

  /* 4. Os titulares: com uma empresa, os residentes, que não são parte do
     contrato e a quem a lei não pede o NIF. A empresa escolhe-se no mesmo passo
     (`componentes/QuemArrenda.tsx`, que lhe confere o NIPC). */
  if (pedido.empresaId !== undefined && vazio(pedido.empresaId)) {
    diz("titulares", "empresa", "Escolha a empresa que arrenda.");
  }
  titulares(
    pedido.titulares, base.inquilinos, (campo, frase, i) => diz("titulares", campo, frase, i), Boolean(pedido.empresaId),
  );

  return problemas;
}

/** As condições, campo a campo. Devolve o último dia do contrato quando o
 *  início e o prazo se lêem — é com ele que se conta a sobreposição —, ou ""
 *  quando não. */
function condicoes(
  p: PedidoDeImportacao,
  hoje: string,
  diz: (campo: string, frase: string) => void,
): string {
  if (vazio(p.celebradoEm)) diz("celebradoEm", "Falta a data em que o contrato foi celebrado.");
  else if (!diaValido(p.celebradoEm)) diz("celebradoEm", "A data de celebração não é um dia válido.");
  else if (p.celebradoEm > hoje) {
    diz("celebradoEm", "A data de celebração é depois de hoje: um contrato importado já foi assinado.");
  }

  const inicioBom = !vazio(p.inicio) && diaValido(p.inicio);
  if (vazio(p.inicio)) diz("inicio", "Falta a data de início.");
  else if (!inicioBom) diz("inicio", "A data de início não é um dia válido.");

  /* O prazo: a duração ou o fim, até aos trinta anos que o art. 1095.º do
     Código Civil deixa. Sem o mínimo de um ano dos modelos: um contrato
     importado pode ser de um semestre de estudos (n.º 3 do mesmo artigo), e já
     está assinado. */
  let fim = "";
  if ("fim" in p.prazo) {
    if (vazio(p.prazo.fim)) diz("prazo", "Falta o prazo: a duração em meses, ou o dia em que o contrato acaba.");
    else if (!diaValido(p.prazo.fim)) diz("prazo", "O dia em que o contrato acaba não é um dia válido.");
    else if (inicioBom && p.prazo.fim <= p.inicio) diz("prazo", "O contrato tem de acabar depois do dia em que começa.");
    else if (inicioBom && p.prazo.fim > fimDoContrato(p.inicio, DURACAO_MAXIMA_EM_MESES)) {
      diz("prazo", "O prazo passa dos 30 anos, que é o máximo (art. 1095.º do Código Civil).");
    } else if (inicioBom) fim = p.prazo.fim;
  } else {
    const meses = p.prazo.duracaoMeses;
    if (meses === null) diz("prazo", "Falta o prazo: a duração em meses, ou o dia em que o contrato acaba.");
    else if (!Number.isInteger(meses) || meses < 1 || meses > DURACAO_MAXIMA_EM_MESES) {
      diz("prazo", "A duração é em meses inteiros, de 1 a 360, que são os 30 anos do art. 1095.º do Código Civil.");
    } else if (inicioBom) fim = fimDoContrato(p.inicio, meses);
  }

  if (p.rendaHabitacional === null) diz("rendaHabitacional", "Falta a renda mensal.");
  else if (!euroValido(p.rendaHabitacional) || p.rendaHabitacional <= 0) {
    diz("rendaHabitacional", "A renda é um valor em euros maior do que zero.");
  }
  if (p.provisaoDeConsumos != null && !euroValido(p.provisaoDeConsumos)) {
    diz("provisaoDeConsumos", "A provisão para consumos é um valor em euros, de zero para cima.");
  }
  if (p.taxaDeServicos != null && !euroValido(p.taxaDeServicos)) {
    diz("taxaDeServicos", "A taxa de serviços é um valor em euros, de zero para cima.");
  }

  if (p.caucao === null) diz("caucao", "Falta a caução. Se o contrato não tem, escreva zero.");
  else if (!euroValido(p.caucao)) diz("caucao", "A caução é um valor em euros, de zero para cima.");
  const comCaucao = p.caucao !== null && euroValido(p.caucao) && p.caucao > 0;

  const recebida = comCaucao && !vazio(p.caucaoRecebidaEm) ? p.caucaoRecebidaEm ?? "" : "";
  if (recebida && !diaValido(recebida)) diz("caucaoRecebidaEm", "O dia em que a caução foi recebida não é um dia válido.");
  else if (recebida > hoje) diz("caucaoRecebidaEm", "A caução não pode ter sido recebida depois de hoje.");

  /* A devolução, com as regras do `casasCoerentes`: só se devolve o que se
     recebeu, nunca mais do que a caução nem antes do fim, e uma parte retida
     leva sempre o motivo. */
  const devolvida = p.caucaoDevolvida;
  if (devolvida && comCaucao && (!vazio(devolvida.data) || devolvida.valor !== null)) {
    if (vazio(devolvida.data)) diz("caucaoDevolvida", "Falta o dia em que a caução foi devolvida.");
    else if (!diaValido(devolvida.data)) diz("caucaoDevolvida", "O dia em que a caução foi devolvida não é um dia válido.");
    else if (devolvida.data > hoje) diz("caucaoDevolvida", "A caução não pode ter sido devolvida depois de hoje.");
    else if (fim && devolvida.data < fim) diz("caucaoDevolvida", "A caução só se devolve depois de o contrato acabar.");
    if (!recebida) diz("caucaoDevolvida", "Só se devolve uma caução que se recebeu: falta o dia em que foi recebida.");
    if (devolvida.valor === null) diz("caucaoDevolvida", "Falta quanto se devolveu da caução.");
    else if (!euroValido(devolvida.valor) || devolvida.valor > (p.caucao ?? 0)) {
      diz("caucaoDevolvida", "O que se devolveu vai de zero ao valor da caução.");
    } else if (devolvida.valor < (p.caucao ?? 0) && vazio(devolvida.motivo)) {
      diz("caucaoDevolvida", "Falta o motivo da parte retida da caução: é a primeira coisa que se contesta.");
    }
  }

  const financas = p.comunicadoAsFinancas ?? "";
  if (!vazio(financas)) {
    if (!diaValido(financas)) diz("comunicadoAsFinancas", "O dia da comunicação às Finanças não é um dia válido.");
    else if (financas > hoje) diz("comunicadoAsFinancas", "A comunicação às Finanças não pode ser depois de hoje.");
    /* A mesma regra de `registar_comunicacao_as_financas`, com a frase dela: a
       ficha recusava depois o dia que a importação tinha aceitado. */
    else if (!vazio(p.celebradoEm) && diaValido(p.celebradoEm) && financas < p.celebradoEm) {
      diz("comunicadoAsFinancas", `O contrato não pode ter sido comunicado antes de se celebrar, a ${dia(p.celebradoEm)}.`);
    }
  }
  return fim;
}

/** Os titulares, um a um, e depois os dois que só se vêem juntos: o mesmo email
 *  em dois titulares, e o email que já é de outra pessoa. */
function titulares(
  lista: readonly TitularDaImportacao[],
  pessoas: readonly Inquilino[],
  diz: (campo: string, frase: string, titular?: number) => void,
  residentes = false,
) {
  if (lista.length === 0) {
    diz("titulares", residentes ? "Falta quem mora: pelo menos um residente." : "Falta pelo menos um titular.");
    return;
  }
  lista.forEach((t, i) => {
    const quem = deQuem(t, i);
    if (vazio(t.nome)) diz("nome", `Falta o nome do ${i + 1}.º ${residentes ? "residente" : "titular"}.`, i);
    if (vazio(t.nif)) {
      if (!residentes) diz("nif", `Falta o NIF ${quem}.`, i);
    } else if (t.nif.replace(/\D/g, "").length !== 9 || /[^\d\s.-]/.test(t.nif.trim())) {
      diz("nif", `O NIF ${quem} tem de ter nove algarismos.`, i);
    }
    if (vazio(t.email)) diz("email", `Falta o email ${quem}.`, i);
    else if (!EMAIL.test(emailArrumado(t.email))) diz("email", `O email ${quem} não parece válido.`, i);
    const algarismos = t.telemovel.replace(/\D/g, "").length;
    if (vazio(t.telemovel)) diz("telemovel", `Falta o telemóvel ${quem}.`, i);
    else if (algarismos < 9 || algarismos > 15 || /[^\d\s+().-]/.test(t.telemovel.trim())) {
      diz("telemovel", `O telemóvel ${quem} não parece um número de telefone.`, i);
    }

    /* Os opcionais: só se diz o que está a meio ou mal escrito. */
    const doc = t.documento;
    if (doc && (!vazio(doc.tipo) || !vazio(doc.numero) || !vazio(doc.validade))) {
      const falta = [vazio(doc.tipo) && "o tipo", vazio(doc.numero) && "o número", vazio(doc.validade) && "a validade"]
        .filter((x): x is string => Boolean(x));
      if (falta.length) {
        diz("documento", `${falta.length === 1 ? "Falta" : "Faltam"} ${emFrase(falta)} do documento de identificação ${quem}.`, i);
      } else if (!diaValido(doc.validade)) {
        diz("documento", `A validade do documento ${quem} não é um dia válido.`, i);
      }
    }
    if (!vazio(t.dataNascimento) && !diaValido(t.dataNascimento ?? "")) {
      diz("dataNascimento", `A data de nascimento ${quem} não é um dia válido.`, i);
    }
    const emg = t.emergencia;
    if (emg && (!vazio(emg.nome) || !vazio(emg.relacao) || !vazio(emg.telemovel))) {
      const falta = [vazio(emg.nome) && "o nome", vazio(emg.relacao) && "a relação", vazio(emg.telemovel) && "o telemóvel"]
        .filter((x): x is string => Boolean(x));
      if (falta.length) {
        diz("emergencia", `${falta.length === 1 ? "Falta" : "Faltam"} ${emFrase(falta)} do contacto de emergência ${quem}.`, i);
      }
    }
  });

  /* O mesmo email em dois titulares: seriam a mesma pessoa duas vezes no
     contrato, e uma entrada na app para duas pessoas. Dito no segundo. */
  const emails = lista.map((t) => emailArrumado(t.email));
  emails.forEach((email, i) => {
    if (email && emails.indexOf(email) !== i) {
      diz("email", `${quemE(lista[i], i)} tem o mesmo email de outro titular. Cada titular entra na app pelo seu.`, i);
    }
  });

  /* O email de outra pessoa, pela mesma regra da contratação ao marcar como
     assinado (`emailsDeOutraPessoa`), e não por uma cópia dela: o email é de
     alguém que já está nos Inquilinos, e nem o NIF nem o nome são os dessa
     pessoa. Sem isto, importado assim, quem está no contrato passava a ser a
     outra: a ficha dela ficava com o nome e o NIF de quem se escreveu. A regra
     lê convites, e cada titular entra como um convite confirmado. Só os que já
     têm nome: sem ele, a regra dava "outra pessoa" a quem ainda não acabou de
     se escrever, e o que falta já se diz acima. */
  const convites: Convite[] = lista.flatMap((t, i) => (vazio(t.nome) ? [] : [{
    token: String(i), nome: t.nome, email: t.email, estado: "preenchido" as const, criadoEm: "",
    dados: { ...dadosIniciais(t.nome, t.email), nif: t.nif },
  }]));
  for (const { convite, pessoa } of emailsDeOutraPessoa({ convites }, pessoas)) {
    const i = Number(convite.token);
    const t = lista[i];
    if (!EMAIL.test(emailArrumado(t.email))) continue;
    diz("email",
      `O email ${emailArrumado(t.email)}, ${deQuem(t, i)}, é de ${pessoa.nome}, que já está nos Inquilinos, e o nome `
      + "e o NIF não são os dessa pessoa. Confirme o email: cada pessoa entra na app pelo seu.", i);
  }
}

/** Uma lista em frase: "o tipo", "o tipo e o número", "o tipo, o número e a
 *  validade". */
function emFrase(partes: string[]): string {
  if (partes.length <= 1) return partes[0] ?? "";
  return `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}`;
}

/* --- Os passos -------------------------------------------------------------------- */

/** O que um passo devolve: o estado seguinte e o que se fez, ou a recusa, com
 *  tudo o que há por acertar em `problemas` — a `razao` é o primeiro. */
export type PassoDosImportados<T = object> =
  | ({ ok: true; estado: EstadoDosImportados } & T)
  | RecusaDaImportacao;
export type RecusaDaImportacao = Recusa & { problemas?: ProblemaDaImportacao[] };

const recusa = (razao: string, problemas?: ProblemaDaImportacao[]): RecusaDaImportacao =>
  ({ ok: false, razao, ...(problemas ? { problemas } : {}) });

/* O titular arrumado como a app escreve, com quem passa a ser. Os opcionais só
   existem quando vieram inteiros, como o problema de cima exige. */
function titularArrumado(t: TitularDaImportacao, inquilinoId: string): TitularImportado {
  const doc = t.documento;
  const emg = t.emergencia;
  return {
    inquilinoId,
    nome: t.nome.trim(),
    nif: nifEscrito(t.nif),
    email: emailArrumado(t.email),
    telemovel: telemovelEscrito(t.telemovel),
    ...(doc && doc.tipo && !vazio(doc.numero) && diaValido(doc.validade)
      ? { documento: { tipo: doc.tipo, numero: doc.numero.trim(), validade: doc.validade } }
      : {}),
    ...(!vazio(t.estadoCivil) ? { estadoCivil: (t.estadoCivil ?? "").trim() } : {}),
    ...(!vazio(t.naturalidade) ? { naturalidade: (t.naturalidade ?? "").trim() } : {}),
    ...(!vazio(t.dataNascimento) ? { dataNascimento: t.dataNascimento } : {}),
    ...(emg && !vazio(emg.nome) && !vazio(emg.relacao) && !vazio(emg.telemovel)
      ? { emergencia: { nome: emg.nome.trim(), relacao: emg.relacao.trim(), telemovel: telemovelEscrito(emg.telemovel) } }
      : {}),
  };
}

/** Importar: confere o pedido contra tudo (`problemasDaImportacao`) e, sem nada
 *  por acertar, junta o importado ao estado.
 *
 *  Fixa quem cada titular passa a ser — **quem já está nos Inquilinos
 *  reconhece-se pelo email**, como na contratação, e continua a ser a mesma
 *  pessoa; quem é novo ganha um id — e, quando é uma renovação, o contrato que
 *  renova (`contratoQueRenova`, a regra dos rascunhos): a mesma unidade e os
 *  mesmos titulares, a começar no dia a seguir.
 *
 *  `id` é o do importado, que a loja escolhe antes de guardar o ficheiro pela
 *  chave dele; um script deixa-o à omissão. */
function importar(
  estado: EstadoDosImportados,
  pedido: PedidoDeImportacao,
  base: BaseDaImportacao,
  agora = new Date(),
  id = novoIdDoImportado(),
): PassoDosImportados<{ importado: ContratoImportado; contrato: Contrato }> {
  const problemas = problemasDaImportacao(pedido, base, agora);
  if (problemas.length > 0) return recusa(problemas[0].frase, problemas);
  if (estado.importados.some((i) => i.id === id)) return recusa("Este contrato já foi importado.");

  /* Com os problemas vazios, tudo isto existe e se lê. */
  const ficheiro = pedido.ficheiro as Blob;
  const fim = fimDoPrazo(pedido.inicio, pedido.prazo);
  const caucao = pedido.caucao ?? 0;
  const ids = pedido.titulares.map((t) => {
    const email = emailArrumado(t.email);
    return base.inquilinos.find((i) => emailArrumado(i.email) === email)?.id ?? novoIdDeInquilino();
  });
  const renova = contratoQueRenova(base.contratos, pedido.unidadeId, pedido.inicio, ids, pedido.empresaId);
  const recebida = caucao > 0 && !vazio(pedido.caucaoRecebidaEm) ? pedido.caucaoRecebidaEm : undefined;
  const devolvida = caucao > 0 && recebida && pedido.caucaoDevolvida && !vazio(pedido.caucaoDevolvida.data)
    ? pedido.caucaoDevolvida
    : undefined;

  const importado: ContratoImportado = {
    id,
    unidadeId: pedido.unidadeId,
    celebradoEm: pedido.celebradoEm,
    inicio: pedido.inicio,
    fim,
    rubricas: {
      rendaHabitacional: pedido.rendaHabitacional ?? 0,
      provisaoDeConsumos: pedido.provisaoDeConsumos ?? 0,
      taxaDeServicos: pedido.taxaDeServicos ?? 0,
    },
    caucao,
    ...(recebida ? { caucaoRecebidaEm: recebida } : {}),
    ...(devolvida
      ? {
        caucaoDevolvida: {
          data: devolvida.data,
          valor: devolvida.valor ?? caucao,
          ...((devolvida.valor ?? caucao) < caucao && !vazio(devolvida.motivo) ? { motivo: (devolvida.motivo ?? "").trim() } : {}),
        },
      }
      : {}),
    ...(!vazio(pedido.comunicadoAsFinancas) ? { comunicadoAsFinancas: pedido.comunicadoAsFinancas } : {}),
    titulares: pedido.titulares.map((t, i) => titularArrumado(t, ids[i])),
    ficheiro: { nome: nomeDoFicheiro(ficheiro), tipo: ficheiro.type, bytes: ficheiro.size },
    importadoEm: isoLocal(agora),
    ...(renova ? { renovaDe: renova.id } : {}),
    ...(pedido.renovaAutomaticamente ? { renovaAutomaticamente: true } : {}),
    ...(pedido.empresaId ? { empresaId: pedido.empresaId } : {}),
  };
  return {
    ok: true,
    estado: { ...estado, importados: [...estado.importados, importado] },
    importado,
    contrato: contratoDoImportado(importado),
  };
}

/** Desfazer uma importação: o contrato sai, com o documento, e as pessoas que
 *  só ele trazia. Recusa-se, com a razão, quando:
 *  - já não existe;
 *  - **outro contrato o renova** — um importado depois dele, ou um assinado pelo
 *    percurso —: esse ficava a renovar um contrato que não existe, e a ligação
 *    entre os dois partia-se.
 *  Um contrato importado não tem pagamentos nem recibos (começam vazios), e por
 *  isso nada mais fica pendurado nele.
 *
 *  `contratos` são todos, os da base e os que saíram desta loja: é contra eles
 *  que se procura quem o renova. */
function desfazer(
  estado: EstadoDosImportados,
  id: string,
  contratos: readonly Contrato[],
): PassoDosImportados<{ importado: ContratoImportado }> {
  const importado = estado.importados.find((i) => i.id === id);
  if (!importado) return recusa("Este contrato importado já não existe.");
  const contratoId = idDoContratoDoImportado(id);
  const renovacao = contratos.find((c) => c.renovaDe === contratoId);
  if (renovacao) {
    return recusa(
      `O contrato de ${dia(renovacao.inicio)} a ${dia(renovacao.fim)} renova este, e ficava a renovar um contrato `
      + "que não existe. Enquanto houver essa renovação, esta importação não se desfaz.",
    );
  }
  return { ok: true, estado: { ...estado, importados: estado.importados.filter((i) => i.id !== id) }, importado };
}

/** Os passos, juntos. A loja aplica-os ao que tem guardado; um script aplica-os
 *  a um estado qualquer. */
export const importacao = { importar, desfazer };

/* --- Do importado ao contrato -------------------------------------------------------- */

/** O contrato de um importado: as condições que se escreveram, os titulares em
 *  quem se tornaram, e a origem, que a ficha mostra. */
export function contratoDoImportado(i: ContratoImportado): Contrato {
  return {
    id: idDoContratoDoImportado(i.id),
    unidadeId: i.unidadeId,
    titulares: i.titulares.map((t) => t.inquilinoId),
    inicio: i.inicio,
    fim: i.fim,
    rendaHabitacional: i.rubricas.rendaHabitacional,
    provisaoDeConsumos: i.rubricas.provisaoDeConsumos,
    taxaDeServicos: i.rubricas.taxaDeServicos,
    caucao: i.caucao,
    ...(i.renovaDe ? { renovaDe: i.renovaDe } : {}),
    ...(i.caucaoRecebidaEm ? { caucaoRecebidaEm: i.caucaoRecebidaEm } : {}),
    ...(i.caucaoDevolvida ? { caucaoDevolvida: { ...i.caucaoDevolvida } } : {}),
    ...(i.comunicadoAsFinancas ? { comunicadoAsFinancas: i.comunicadoAsFinancas } : {}),
    origem: "importado",
    celebradoEm: i.celebradoEm,
    importadoEm: i.importadoEm,
    ficheiro: { ...i.ficheiro },
    ...(i.renovaAutomaticamente ? { renovaAutomaticamente: true } : {}),
    ...(i.empresaId ? { empresa: i.empresaId } : {}),
  };
}

/** A pessoa que um titular importado passou a ser. Quem já era inquilino fica
 *  com o que se escreveu agora, que é o mais recente — como na contratação —, e
 *  com o que tinha e a importação não trouxe: a fotografia, e os opcionais que
 *  se deixaram em branco. */
function inquilinoDoTitular(t: TitularImportado, anterior?: Inquilino): Inquilino {
  return {
    ...anterior,
    id: t.inquilinoId,
    nome: t.nome,
    email: t.email,
    telemovel: t.telemovel,
    nif: t.nif,
    ...(t.documento ? { documento: { ...t.documento } } : {}),
    ...(t.emergencia ? { emergencia: { ...t.emergencia } } : {}),
    ...(t.estadoCivil ? { estadoCivil: t.estadoCivil } : {}),
    ...(t.naturalidade ? { naturalidade: t.naturalidade } : {}),
    ...(t.dataNascimento ? { dataNascimento: t.dataNascimento } : {}),
  };
}

/** O contrato importado, como documento do contrato. Sem cláusula — o texto não
 *  é o dos modelos, e o número de uma cláusula de outro contrato não se sabe —,
 *  com a data em que foi celebrado.
 *
 *  Sem `ficheiro`, como o do rascunho assinado: os bytes guardam-se no IndexedDB
 *  deste browser e só dão um endereço `blob:` enquanto a página está aberta.
 *  Quem mostra o cartão pergunta-lhe pelo id (`useAssinadoDoDocumento`, que
 *  chega à chave do importado por `idDoImportadoDoDocumento`). */
function documentoDoImportado(i: ContratoImportado): Documento {
  return {
    id: idDoDocumentoDoImportado(i.id),
    familia: "contrato",
    contratoId: idDoContratoDoImportado(i.id),
    nome: "Contrato de arrendamento",
    descricao:
      "O contrato assinado fora da app, importado pela gestão.",
    emitidoEm: i.celebradoEm,
    campos: [
      { rotulo: "Ficheiro", valor: i.ficheiro.nome },
      { rotulo: "Importado a", valor: i.importadoEm.slice(0, 10) },
    ],
  };
}

/** A base com o que os importados trouxeram: os contratos, as pessoas e os
 *  documentos. É a mesma junção dos rascunhos assinados (`comOsAssinados`), e
 *  faz-se antes dela; quem lê as duas lê-as por `comOsImportadosEOsAssinados`,
 *  que acerta as pessoas que estão nas duas, e não sabe de onde veio cada
 *  contrato.
 *
 *  Os contratos e os documentos vêm a seguir aos da base. As pessoas que já
 *  existiam ficam no mesmo lugar, com os dados novos; as novas vêm no fim, pela
 *  ordem em que se importaram. */
export function comOsImportados<B extends BaseDaContratacao>(base: B, importados: readonly ContratoImportado[]): B {
  if (importados.length === 0) return base;
  const pelaOrdem = [...importados].sort((a, b) => a.importadoEm.localeCompare(b.importadoEm));
  const pessoas = [...base.inquilinos];
  for (const i of pelaOrdem) {
    for (const t of i.titulares) {
      const onde = pessoas.findIndex((p) => p.id === t.inquilinoId);
      if (onde >= 0) pessoas[onde] = inquilinoDoTitular(t, pessoas[onde]);
      else pessoas.push(inquilinoDoTitular(t));
    }
  }
  return {
    ...base,
    contratos: [...base.contratos, ...pelaOrdem.map(contratoDoImportado)],
    inquilinos: pessoas,
    documentos: [...base.documentos, ...pelaOrdem.map(documentoDoImportado)],
  };
}

/** **A junção da contratação**: a base com os importados e os rascunhos
 *  assinados, que é o que a gestão (`comAContratacao`), o residente e "Ver a
 *  app como" (`comOsAssinadosDoSeed`) lêem.
 *
 *  Uma pessoa que está num importado e num rascunho assinado aparece uma vez —
 *  o mesmo `inquilinoId`, fixado pelo email — **com os dados que entraram por
 *  último**: os do convite, à data em que o rascunho se assinou, ou os
 *  escritos na importação, à data em que se importou. É o que o "Importar
 *  contrato" promete a quem reconhece pelo email ("com os dados que escrever
 *  aqui"): sem isto, o convite ficava sempre por cima, e um telemóvel escrito
 *  numa importação depois perdia-se sem aviso. Do que a importação deixou em
 *  branco fica o que a pessoa já tinha, como em `inquilinoDoTitular`. */
export function comOsImportadosEOsAssinados<B extends BaseDaContratacao>(
  base: B,
  importados: readonly ContratoImportado[],
  rascunhos: readonly RascunhoDeContrato[],
): B {
  const juntos = comOsAssinados(comOsImportados(base, importados), rascunhos);
  if (importados.length === 0) return juntos;
  /* O dia em que cada pessoa entrou por um convite pela última vez, contado
     dos mesmos assinados que `comOsAssinados` junta. */
  const peloConvite = new Map<string, string>();
  for (const r of rascunhos) {
    if (!r.assinadoEm || !r.convites.every((c) => c.inquilinoId)) continue;
    for (const c of r.convites) {
      const antes = peloConvite.get(c.inquilinoId!);
      if (!antes || r.assinadoEm > antes) peloConvite.set(c.inquilinoId!, r.assinadoEm);
    }
  }
  if (peloConvite.size === 0) return juntos;
  /* Os importados depois desse dia voltam a escrever-se por cima, pela ordem
     em que se importaram: é a ordem do tempo, contada à parte porque as duas
     junções não sabem uma da outra. As datas vão ao minuto, e no mesmo minuto
     fica a importação, que é quem promete os dados escritos. */
  const pessoas = [...juntos.inquilinos];
  let mudou = false;
  for (const i of [...importados].sort((a, b) => a.importadoEm.localeCompare(b.importadoEm))) {
    for (const t of i.titulares) {
      const convite = peloConvite.get(t.inquilinoId);
      const onde = pessoas.findIndex((p) => p.id === t.inquilinoId);
      if (!convite || i.importadoEm < convite || onde < 0) continue;
      pessoas[onde] = inquilinoDoTitular(t, pessoas[onde]);
      mudou = true;
    }
  }
  return mudou ? { ...juntos, inquilinos: pessoas } : juntos;
}

/* --- Ler o que estava guardado ---------------------------------------------------
   Como na contratação: o que vem do `localStorage` não é de confiança, e lê-se
   peça a peça. Um importado que não se perceba fica de fora, e os outros
   ficam. */

const eTexto = (x: unknown): x is string => typeof x === "string";
const eNumero = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const eObjeto = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const diaOuNada = (x: unknown): string | undefined => (eTexto(x) && diaValido(x) ? x : undefined);

const TIPOS_DE_DOCUMENTO: readonly DocumentoDeIdentificacao["tipo"][] = [
  "Cartão de Cidadão", "Passaporte", "Título de residência",
];

function lerTitular(x: unknown): TitularImportado | null {
  if (!eObjeto(x)) return null;
  const { inquilinoId, nome, nif, email, telemovel } = x;
  if (![inquilinoId, nome, nif, email, telemovel].every((v) => eTexto(v) && v.trim())) return null;
  const doc = eObjeto(x.documento) ? x.documento : null;
  const tipo = doc && TIPOS_DE_DOCUMENTO.find((t) => t === doc.tipo);
  const emg = eObjeto(x.emergencia) ? x.emergencia : null;
  /* Um opcional que não se perceba perde-se sozinho, e não leva o titular. */
  return {
    inquilinoId: inquilinoId as string, nome: nome as string, nif: nif as string, email: email as string,
    telemovel: telemovel as string,
    ...(doc && tipo && eTexto(doc.numero) && doc.numero && diaOuNada(doc.validade)
      ? { documento: { tipo, numero: doc.numero, validade: doc.validade as string } }
      : {}),
    ...(eTexto(x.estadoCivil) && x.estadoCivil ? { estadoCivil: x.estadoCivil } : {}),
    ...(eTexto(x.naturalidade) && x.naturalidade ? { naturalidade: x.naturalidade } : {}),
    ...(diaOuNada(x.dataNascimento) ? { dataNascimento: x.dataNascimento as string } : {}),
    ...(emg && eTexto(emg.nome) && emg.nome && eTexto(emg.relacao) && emg.relacao && eTexto(emg.telemovel) && emg.telemovel
      ? { emergencia: { nome: emg.nome, relacao: emg.relacao, telemovel: emg.telemovel } }
      : {}),
  };
}

function lerImportado(x: unknown): ContratoImportado | null {
  if (!eObjeto(x)) return null;
  const { id, unidadeId, celebradoEm, inicio, fim, rubricas, caucao, ficheiro, importadoEm } = x;
  if (!eTexto(id) || !id || !eTexto(unidadeId) || !unidadeId || !eTexto(importadoEm)) return null;
  if (!diaOuNada(celebradoEm) || !diaOuNada(inicio) || !diaOuNada(fim) || (fim as string) <= (inicio as string)) return null;
  if (!eObjeto(rubricas) || !eNumero(caucao) || caucao < 0) return null;
  const { rendaHabitacional, provisaoDeConsumos, taxaDeServicos } = rubricas;
  if (!eNumero(rendaHabitacional) || rendaHabitacional <= 0) return null;
  if (!eNumero(provisaoDeConsumos) || provisaoDeConsumos < 0 || !eNumero(taxaDeServicos) || taxaDeServicos < 0) return null;
  if (!eObjeto(ficheiro) || !eTexto(ficheiro.nome) || !ficheiro.nome) return null;
  if (!Array.isArray(x.titulares) || x.titulares.length === 0) return null;
  const lidos = x.titulares.map(lerTitular);
  if (lidos.some((t) => t === null)) return null;
  const osTitulares = lidos as TitularImportado[];
  /* Cada titular uma pessoa diferente, como o `casasCoerentes` exige a um
     contrato. */
  if (new Set(osTitulares.map((t) => t.inquilinoId)).size !== osTitulares.length) return null;

  const recebida = caucao > 0 ? diaOuNada(x.caucaoRecebidaEm) : undefined;
  const dev = eObjeto(x.caucaoDevolvida) ? x.caucaoDevolvida : null;
  const devolvida = recebida && dev && diaOuNada(dev.data) && eNumero(dev.valor) && dev.valor >= 0 && dev.valor <= caucao
    && (dev.valor === caucao || (eTexto(dev.motivo) && dev.motivo.trim()))
    ? { data: dev.data as string, valor: dev.valor, ...(dev.valor < caucao ? { motivo: dev.motivo as string } : {}) }
    : undefined;
  const financas = diaOuNada(x.comunicadoAsFinancas);
  return {
    id, unidadeId,
    celebradoEm: celebradoEm as string, inicio: inicio as string, fim: fim as string,
    rubricas: { rendaHabitacional, provisaoDeConsumos, taxaDeServicos },
    caucao,
    ...(recebida ? { caucaoRecebidaEm: recebida } : {}),
    ...(devolvida ? { caucaoDevolvida: devolvida } : {}),
    ...(financas ? { comunicadoAsFinancas: financas } : {}),
    titulares: osTitulares,
    ficheiro: {
      nome: ficheiro.nome,
      tipo: eTexto(ficheiro.tipo) ? ficheiro.tipo : "",
      bytes: eNumero(ficheiro.bytes) ? ficheiro.bytes : 0,
    },
    importadoEm,
    ...(eTexto(x.renovaDe) && x.renovaDe ? { renovaDe: x.renovaDe } : {}),
    ...(x.renovaAutomaticamente === true ? { renovaAutomaticamente: true } : {}),
    ...(eTexto(x.empresaId) && x.empresaId ? { empresaId: x.empresaId } : {}),
  };
}

/** A versão da forma guardada. Muda no dia em que a forma mudar de maneira
 *  que a leitura de cima não saiba acompanhar. */
export const VERSAO_DOS_IMPORTADOS = 1;

/** O estado a partir do que estava guardado. Uma forma que não se perceba dá o
 *  estado vazio; um importado que não se perceba fica de fora, e dois com o
 *  mesmo id — só de mão humana — ficam no primeiro. */
export function lerEstadoDosImportados(guardado: unknown): EstadoDosImportados {
  if (!eObjeto(guardado) || guardado.versao !== VERSAO_DOS_IMPORTADOS || !Array.isArray(guardado.importados)) {
    return ESTADO_VAZIO_DOS_IMPORTADOS;
  }
  const ids = new Set<string>();
  return {
    importados: guardado.importados.map(lerImportado).filter((i): i is ContratoImportado => {
      if (!i || ids.has(i.id)) return false;
      ids.add(i.id);
      return true;
    }),
  };
}

/** O que se escreve no `localStorage`. */
export const paraGuardarOsImportados = (estado: EstadoDosImportados) =>
  JSON.stringify({ versao: VERSAO_DOS_IMPORTADOS, importados: estado.importados });
