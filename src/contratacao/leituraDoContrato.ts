import { ESTADOS_CIVIS, TIPOS_DE_DOCUMENTO } from "./formularioDoConvite";
import type { DocumentoDeIdentificacao } from "../dados/seed";

/** A leitura de um contrato de arrendamento a partir do texto do PDF, para o
 *  "Importar contrato" vir preenchido (pedido do Bruno a 11 de novembro de
 *  2026: "importo um pdf já com o contrato e os dados ficam todos preenchidos.
 *  Só preciso de os confirmar").
 *
 *  **Funções puras, sobre o texto**: quem tira o texto do PDF é
 *  `textoDoPdf.ts`, e quem passa o que se leu aos campos da folha é
 *  `escritaDaImportacao.ts` (`escritaDoContratoLido`), que conhece as casas.
 *  Ensaia-se com o texto de um contrato verdadeiro, sem browser.
 *
 *  **Lê-se pelas frases dos contratos de arrendamento portugueses**, com os
 *  modelos da Hooses à cabeça (os quatro de `templates_agreements/`, e os que o
 *  Base44 gerava deles): "com início em … e término em …", "a título de Renda
 *  Habitacional", "a título de caução", "SEGUNDO (Arrendatário)", "NIF", o
 *  canal de comunicação de cada arrendatário. As datas e os valores lêem-se nas
 *  formas em que se escrevem ("08/11/2026", "3 de novembro de 2026", "350,00€",
 *  "1 200,00 €"). O que não se encontra fica por ler, e a folha di-lo: um campo
 *  vazio pede-se, e um valor adivinhado ficava escrito num contrato.
 *
 *  **Nada daqui é a última palavra**: a folha mostra tudo o que se leu, campo a
 *  campo, e só importa depois de a gestão passar por cada passo. As regras que
 *  decidem se um contrato entra são as de sempre (`importados.ts`). */

/* --- O que se lê ------------------------------------------------------------------ */

export type TitularLido = {
  nome?: string;
  /** Nove algarismos, sem espaços. */
  nif?: string;
  documento?: Partial<DocumentoDeIdentificacao>;
  /** Um dos `ESTADOS_CIVIS`. "solteiro/a", que não diz qual, fica em
   *  `estadoCivilPorEscolher`. */
  estadoCivil?: string;
  /** O que o contrato escreveu quando não é um dos `ESTADOS_CIVIS`. */
  estadoCivilPorEscolher?: string;
  naturalidade?: string;
  /** "AAAA-MM-DD". */
  dataNascimento?: string;
  email?: string;
  telemovel?: string;
};

export type ContratoLido = {
  /** Se o contrato é de um quarto ou da casa inteira, pelo título e pelo texto. */
  tipo?: "quarto" | "casa";
  /** O quarto como o contrato o escreve ("Q1", "Quarto 3"). */
  quarto?: string;
  /** A morada do locado como o contrato a escreve. */
  morada?: string;
  /** "AAAA-MM-DD". */
  celebradoEm?: string;
  inicio?: string;
  fim?: string;
  /** Quando o contrato só diz a duração ("pelo prazo de um ano"). */
  duracaoMeses?: number;
  rendaHabitacional?: number;
  provisaoDeConsumos?: number;
  taxaDeServicos?: number;
  caucao?: number;
  /** O contrato diz que a caução se paga no dia em que se assina (o 3.4 dos
   *  modelos de quarto: "paga nesta data"). */
  caucaoNaAssinatura?: boolean;
  /** Só quando o contrato o diz por estas palavras; os modelos da Hooses
   *  afastam-na. */
  renovaAutomaticamente?: boolean;
  titulares: TitularLido[];
  /** O que se viu e não se leu, com a razão, para a folha o dizer: um fiador que
   *  ficou de fora, um casal escrito num só parágrafo. */
  avisos: string[];
};

/** Abaixo disto, o PDF não tem texto que se leia: é uma fotografia. */
export const TEXTO_MINIMO = 400;

/* --- O texto ----------------------------------------------------------------------- */

/** O texto numa linha só, como se lê: as ligaduras desfeitas ("ﬁ" é "fi"), os
 *  espaços finos e os de não quebrar como espaços, os asteriscos e os
 *  sublinhados do Markdown fora, e os espaços seguidos num só. As quebras de
 *  linha e de página também são espaços: uma frase parte-se onde a página
 *  acaba. O "º" e o "ª" ficam como estão, que o NFKC fazia deles "o" e "a"
 *  ("1.º andar" passava a "1.o andar", e é assim que a folha mostra a morada).
 *
 *  O texto tem um tecto (`MAXIMO_DO_TEXTO`), antes e depois do NFKC, que desdobra
 *  alguns caracteres em muitos ("ﷺ" dá dezoito): 1 MB de PDF dava 18 MB de texto,
 *  e todas as procuras corriam sobre ele.
 *
 *  As marcas combinantes seguidas ficam nas primeiras trinta (`MARCAS_A_MAIS`),
 *  como no "Stream-Safe Text Format" do UAX #15: o NFKC e o NFD põem-nas por ordem
 *  uma a uma, e uma sequência longa delas, sem letra nenhuma, levava um tempo que
 *  crescia com o quadrado dela (30 KB, 200 ms; 300 KB, 24 s). Nenhum texto as
 *  escreve assim; um PDF estragado, ou feito de propósito, pode. */
export function arrumarTexto(texto: string): string {
  return normalizadoComTecto(texto.slice(0, MAXIMO_DO_TEXTO).replace(MARCAS_A_MAIS, "$1"))
    .replace(/[    ]/g, " ")
    .replace(/[‐‑‒–—]/g, "-")
    .replace(/[*\\]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAXIMO_DO_TEXTO);
}

/** O texto que se lê, no máximo: umas 100 páginas, que nenhum contrato passa. O
 *  resto não se lê, e a leitura nunca passa do tempo de um texto deste tamanho. */
export const MAXIMO_DO_TEXTO = 300_000;
/** Mais de trinta marcas combinantes seguidas, guardadas as trinta primeiras no
 *  grupo (com o "$1", e não um corte em unidades de UTF-16, que partia a meio uma
 *  marca fora do plano básico). Com o "ﾞ" e o "ﾟ", que não são marcas e que o NFKC
 *  faz marcas. Só a partir do princípio de cada sequência: tentado em cada marca,
 *  uma sequência de 29 seguida de uma letra lia-se outra vez a partir de cada uma
 *  delas, e o tempo crescia com o quadrado dela. */
const MARCAS_A_MAIS = /(?<![\p{M}ﾞﾟ])([\p{M}ﾞﾟ]{30})[\p{M}ﾞﾟ]+/gu;
/** O "º" e o "ª" trocados, durante o NFKC, por dois caracteres de uso privado,
 *  que ele não muda. */
const ORDINAL_M = "";
const ORDINAL_F = "";

/** O NFKC do texto inteiro de uma vez por pedaço (e não um por cada "º"), com o
 *  "º" e o "ª" guardados, aos pedaços de 16 000 caracteres partidos num espaço
 *  (o NFKC de um espaço não se junta ao que está ao lado), até o resultado
 *  chegar ao tecto. */
function normalizadoComTecto(texto: string): string {
  let saida = "";
  for (let de = 0; de < texto.length && saida.length < MAXIMO_DO_TEXTO;) {
    let ate = Math.min(texto.length, de + 16_000);
    if (ate < texto.length) {
      const espaco = texto.slice(ate, ate + 1000).search(/\s/);
      if (espaco >= 0) ate += espaco;
    }
    saida += texto.slice(de, ate).replace(/[\uE000\uE001]/g, " ").replace(/º/g, ORDINAL_M).replace(/ª/g, ORDINAL_F).normalize("NFKC")
      .replaceAll(ORDINAL_M, "º").replaceAll(ORDINAL_F, "ª");
    de = ate;
  }
  return saida;
}

/** Os caracteres que podem encurtar o texto sem acentos: um acento solto, que não
 *  se juntou a nenhuma letra ("Joa˜o", "Gonc¸alves", de um PDF que desenha os
 *  acentos à parte), e os ideogramas de compatibilidade fora do plano básico, que
 *  o NFD faz de uma unidade de UTF-16. Com um deles, um texto que também tenha um
 *  carácter que alonga (o hangul, a hamza) podia ficar com o mesmo comprimento e
 *  os índices trocados pelo meio. */
const PODE_ENCURTAR = /[\u0300-\u036F]|\uD87E[\uDC00-\uDE1F]/;

/** Sem acentos, em minúsculas, com o comprimento do texto (cada letra acentuada
 *  perde só o acento), para os índices servirem nos dois: é o texto em que a
 *  leitura procura. Quando o NFD o muda — um acento solto encurta, uma sílaba de
 *  hangul ou uma letra com hamza alongam —, cada carácter cuja forma sem acentos
 *  não tem o seu comprimento fica como está, e só os outros perdem o acento e
 *  passam a minúsculas. */
function semAcentosNoSitio(texto: string): string {
  const simples = texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  if (simples.length === texto.length && !PODE_ENCURTAR.test(texto)) return simples;
  /* Cada carácter diferente uma vez só: um texto destes repete os mesmos. */
  const vistos = new Map<string, string>();
  return texto.replace(/[^ -@[-~]/gu, (c) => {
    let s = vistos.get(c);
    if (s === undefined) {
      s = c.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
      if (s.length !== c.length) s = c;
      vistos.set(c, s);
    }
    return s;
  });
}

/** Para comparar: sem acentos, em minúsculas. Os acentos escritos à parte da letra
 *  juntam-se-lhe primeiro (o NFC): "João" com o til à parte dá "joao", como o
 *  outro. */
export const semAcentos = (texto: string) => semAcentosNoSitio(texto.normalize("NFC"));

/* --- As datas ---------------------------------------------------------------------- */

const MESES = [
  "janeiro", "fevereiro", "marco", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];
const MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

const doisAlgarismos = (n: number) => String(n).padStart(2, "0");

/** "AAAA-MM-DD", só se o dia existe. */
function dataIso(ano: number, mes: number, dia: number): string | undefined {
  if (!(ano >= 1900 && ano <= 2200 && mes >= 1 && mes <= 12 && dia >= 1 && dia <= 31)) return undefined;
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  if (d.getUTCMonth() !== mes - 1) return undefined;
  return `${ano}-${doisAlgarismos(mes)}-${doisAlgarismos(dia)}`;
}

/** As formas de uma data, numa expressão: "08/11/2026", "8-11-2026",
 *  "8.11.2026", "2026-11-08", "8 de novembro de 2026", "1 Set 2026", e o
 *  primeiro dia com o ordinal, "1.º de setembro de 2026", também escrito "1º",
 *  "1.o" ou "1°". Os anos de dois algarismos ("01/09/26") não se lêem: o século
 *  adivinhava-se. */
const DATA = new RegExp(
  "(\\d{1,2})\\s?[/.-]\\s?(\\d{1,2})\\s?[/.-]\\s?(\\d{4})"
    + "|(\\d{4})-(\\d{2})-(\\d{2})"
    /* O mês nas duas caixas, para a expressão servir também onde se procura sem
       `i` (o lugar e a data das assinaturas). */
    + "|(\\d{1,2})(?:\\.?[ºo°])?\\.?\\s+(?:de\\s+)?([a-zA-Zà-ÿÀ-Ýç]{3,9})\\.?\\s+(?:de\\s+)?(\\d{4})",
  "i",
);

/** A primeira data do texto, ou nada. */
export function lerData(texto: string): string | undefined {
  const m = DATA.exec(texto);
  return m ? dataDaCorrespondencia(m) : undefined;
}

function dataDaCorrespondencia(m: RegExpExecArray): string | undefined {
  if (m[1]) return dataIso(Number(m[3]), Number(m[2]), Number(m[1]));
  if (m[4]) return dataIso(Number(m[4]), Number(m[5]), Number(m[6]));
  const nome = semAcentosNoSitio(m[8]);
  let mes = MESES.indexOf(nome);
  if (mes < 0) mes = MESES_CURTOS.indexOf(nome.slice(0, 3));
  /* Um nome que não é mês ("1 de cada ano") não é uma data. */
  if (mes < 0 || (nome.length > 3 && !MESES[mes].startsWith(nome) && !nome.startsWith(MESES_CURTOS[mes]))) {
    return undefined;
  }
  return dataIso(Number(m[9]), mes + 1, Number(m[7]));
}

/** A data que começa a menos de `ate` caracteres de `depois` (o sítio onde uma
 *  frase acaba), e só quando é o primeiro número a seguir: uma data numa forma
 *  que não se lê ("01/09/26") não se salta, que a seguinte era a do término, e o
 *  início ficava com o dia do fim. */
function dataNoSitio(texto: string, depois: number, ate = 40): string | undefined {
  const resto = texto.slice(depois, depois + ate + 30);
  const d = DATA.exec(resto);
  return d && d.index <= ate && !/\d/.test(resto.slice(0, d.index)) ? dataDaCorrespondencia(d) : undefined;
}

/** A data logo a seguir à primeira vez que o texto escreve a frase. */
function dataDepois(texto: string, frase: RegExp, ate = 40): string | undefined {
  const m = frase.exec(texto);
  return m ? dataNoSitio(texto, m.index + m[0].length, ate) : undefined;
}

/** As palavras que acabam num ponto sem acabar a frase ("Rua Dr. António",
 *  "Av. Eng. Duarte Pacheco", "art. 1095.º", "Imobiliária, Lda."), sem acentos
 *  e sem o "º" e o "ª". Uma maiúscula sozinha também ("Rua D. João", "João P.
 *  Silva"). */
const ABREVIATURAS = new Set([
  "dr", "dra", "drs", "dras", "eng", "enga", "engs", "arq", "arqt", "prof", "profa", "profs", "sr", "sra", "srs", "sras",
  "exmo", "exma", "exmos", "exmas", "sto", "sta", "av", "avs", "pc", "pca", "lg", "lgo", "tv", "trav", "estr", "qta",
  "urb", "bl", "lt", "cx", "ap", "apt", "apto", "esq", "dto", "dta", "fte", "frt", "lda", "ld", "cia", "art", "arts",
  "al", "als", "n", "nr", "cf", "etc", "pag", "pags", "pp", "ref", "tel", "tlm", "ext", "aprox", "cel", "gen", "cap",
  "ten", "maj", "cmdt", "alm", "pe", "fr", "mons", "vol", "cod", "dec", "reg", "doc", "docs", "freg", "conc", "dist",
  "com", "comte", "cons", "visc", "pres", "mal", "brig", "sarg", "insp", "dep", "b", "lj", "cv", "edif", "pct",
  "pcta", "rot", "calc", "azin", "trv", "jd", "pq", "bc", "pr", "con", "hab", "fracc", "frac",
]);

/** As palavras que nomeiam uma coisa por uma letra ("a fração designada pela
 *  letra B.", "o recheio descrito no Anexo I."): a letra a seguir a elas acaba a
 *  frase, e não é a inicial de um nome. Sem acentos. */
const NOMEADAS_POR_LETRA = new Set([
  "letra", "anexo", "anexos", "apendice", "bloco", "lote", "fracao", "tipo", "edificio", "torre", "piso", "porta",
  "entrada", "escada", "corpo", "zona", "grupo", "serie", "classe", "categoria", "alinea", "quadro", "modelo",
  "documento", "parte", "seccao", "secao", "capitulo", "quarto", "sala", "nivel", "lugar", "garagem", "box",
]);
/** As palavras que abrem uma frase, como se escrevem: uma letra sozinha seguida
 *  de uma delas acaba a frase ("… do Anexo I. Cláusula Segunda …"). O "O" e o
 *  "A" só com uma minúscula a seguir ("O contrato", e não "Maria J. A. Costa"). */
const ABRE_A_FRASE = /^\s+(?:(?:O|A|Os|As)\s+\p{Ll}|(?:CL[AÁ]USULA|Cl[aá]usula|Considerando|Nos|Na|No|Em|Este|Esta|Pelo|Pela|Para|Sem|Caso|Durante|Fica|Ficam|Qualquer|Todas?|Todos|Sempre|Quando|Após|Até)\b)/u;

/** As abreviaturas que fecham uma morada ou uma firma ("2.º Esq.", "Casa Boa,
 *  Lda."), e por isso acabam muitas vezes a frase: antes do começo de outra
 *  (`ABRE_A_FRASE`: "…, 2.º Esq. A Arrendatária pode…", "Lda. CLÁUSULA SEGUNDA"),
 *  o ponto é também o da frase. Sem acentos, em minúsculas. */
const FECHAM_A_MORADA = new Set(["esq", "dto", "dta", "fte", "frt", "lda", "ld", "cia", "etc", "apto", "apt", "ap", "bl", "lt", "urb", "edif"]);

/** Se o ponto em `ponto` acaba uma abreviatura, e não uma frase. Uma letra
 *  sozinha ("Rua D. João", "João P. Silva") é uma inicial, menos antes do começo
 *  de outra frase. Depois de uma palavra que nomeia uma coisa por uma letra
 *  ("letra B. A Arrendatária…", "Anexo I. Cláusula Segunda", "Anexo I. (…)"), a
 *  letra acaba a frase sempre, menos quando o que vem a seguir é um algarismo ou
 *  uma minúscula, que é a morada a continuar ("letra B. 2.º Esq.", "Lote B.
 *  2830-000"). Uma abreviatura que fecha uma morada ou uma firma
 *  (`FECHAM_A_MORADA`) acaba a frase antes do começo de outra. */
function acabaAbreviatura(texto: string, ponto: number): boolean {
  const palavra = /([\p{L}ºª]+)$/u.exec(texto.slice(Math.max(0, ponto - 12), ponto))?.[1];
  if (!palavra) return false;
  if (palavra.length > 1 && FECHAM_A_MORADA.has(semAcentosNoSitio(palavra).replace(/[ºª]/g, ""))
    && ABRE_A_FRASE.test(texto.slice(ponto + 1, ponto + 40))) return false;
  if (palavra.length === 1) {
    const seguinte = texto.slice(ponto + 1, ponto + 40);
    if (ABRE_A_FRASE.test(seguinte)) return false;
    const antes = /(\p{L}+)\s+$/u.exec(texto.slice(Math.max(0, ponto - 1 - 24), ponto - 1))?.[1];
    if (antes && NOMEADAS_POR_LETRA.has(semAcentosNoSitio(antes)) && !/^\s+[\d\p{Ll}]/u.test(seguinte)) return false;
  }
  return /^\p{Lu}$/u.test(palavra) || ABREVIATURAS.has(semAcentosNoSitio(palavra).replace(/[ºª]/g, ""));
}

/** O fim de uma frase, de uma cláusula ou de uma alínea: um ponto (que não seja
 *  de uma abreviatura), dois pontos ou um ponto de interrogação seguidos de
 *  maiúscula ou de algarismo, um ponto e vírgula, o número de uma cláusula ("1.
 *  ", "2.2. ", "15.4 ") ou uma alínea ("a) "). */
const CORTE_DA_FRASE = /[.!?:]\s+(?=[\p{Lu}\d"“(])|;\s+|\s\d{1,2}\.\d{1,2}\.?\s|\s\d{1,2}\.\s|\s[a-z]\)\s/gu;

/** O que pode vir logo a seguir ao título de uma cláusula: o começo de uma frase
 *  ("O contrato", "O Senhorio", "Nos termos") ou o número de um ponto ("1."). */
const ABRE_DEPOIS_DO_TITULO = "\\p{Lu}\\p{Ll}|\\p{Lu}\\s+\\p{Ll}|\\p{Lu}\\s+\\p{Lu}\\p{Ll}|\\d{1,2}\\.";
/** O título de uma cláusula, que não acaba num ponto e que, com as linhas
 *  juntas, se cola à frase de baixo: entre parênteses ("CLÁUSULA SEGUNDA (Prazo e
 *  Renovação) O contrato…", "Cláusula 2.ª (Duração, renovação e oposição)"), em
 *  maiúsculas ("CLÁUSULA SEGUNDA – PRAZO, RENOVAÇÃO E DENÚNCIA O arrendamento…",
 *  pelo menos duas palavras, a última de letras), ou a seguir a um traço
 *  ("Cláusula 2.ª – Prazo e renovação O contrato…"). As palavras dele ("Renovação",
 *  "Renda") não são da frase. */
const TITULO_DA_CLAUSULA = new RegExp(
  `\\(\\p{Lu}[^()]{0,60}\\)\\s+(?=${ABRE_DEPOIS_DO_TITULO})`
    + `|(?<![\\p{L}\\d])\\p{Lu}{2,}(?:[ ,–-]+[\\p{Lu}\\d][\\p{Lu}\\dºª.]*){0,11}[ ,–-]+\\p{Lu}{2,}\\s+(?=${ABRE_DEPOIS_DO_TITULO})`
    + `|\\b(?:CL[AÁ]USULA|Cl[aá]usula)\\s+\\S{1,12}(?:\\s+\\p{Lu}\\S{0,12})?\\s*[–:|-]\\s*\\p{Lu}[\\p{L},]*(?:\\s+[\\p{L},]+){0,8}?\\s+(?=${ABRE_DEPOIS_DO_TITULO})`,
  "gu",
);

type ComecoDaFrase = {
  /** Onde a frase começa, depois do título da cláusula, se o tem. */
  frase: number;
  /** Onde começa o título que está logo antes da frase, ou a frase, sem título. */
  titulo: number;
};

/** Onde começa a frase em que está a posição `ate`: no último corte dos 300
 *  caracteres antes dela (o fim de outra frase, ou o título de uma cláusula), ou
 *  300 caracteres antes, sem corte nenhum. */
function comecoDaFrase(texto: string, ate: number): ComecoDaFrase {
  const de = Math.max(0, ate - 300);
  const antes = texto.slice(de, ate);
  let frase = 0;
  for (const m of antes.matchAll(CORTE_DA_FRASE)) {
    if (m[0][0] === "." && acabaAbreviatura(antes, m.index)) continue;
    frase = m.index + m[0].length;
  }
  let titulo = frase;
  for (const m of antes.matchAll(TITULO_DA_CLAUSULA)) {
    const fim = m.index + m[0].length;
    if (fim < frase) continue;
    titulo = frase;
    frase = fim;
  }
  return { frase: de + frase, titulo: de + titulo };
}

/** O título de uma cláusula, ou o nome dela com maiúscula ("Cláusula
 *  Terceira"), que pode ser o título. */
const TITULO_OU_CLAUSULA = new RegExp(`${TITULO_DA_CLAUSULA.source}|\\b(?:CL[AÁ]USULA|Cl[aá]usula)\\s+(?:\\d|\\p{Lu})`, "u");
/** Onde começa o primeiro título de uma cláusula entre `de` e `ate`, ou `ate`. */
function primeiroTitulo(texto: string, de: number, ate: number): number {
  const m = TITULO_OU_CLAUSULA.exec(texto.slice(de, ate));
  return m ? de + m.index : ate;
}

/** No princípio da frase, o que diz que a data é claramente de outra coisa que
 *  não o princípio ou o fim do prazo deste contrato: o contrato anterior e os
 *  considerandos sobre ele, o fim de um contrato (a denúncia, a revogação, a
 *  resolução, a cessação, a oposição, a caducidade), a renovação como verbo (não
 *  a que se diz do prazo: "pelo prazo de 3 anos, renovável, e produz efeitos a
 *  partir de …", "sem renovação automática, com início em …", "renovando-se por
 *  períodos de um ano, com início em …"), a actualização, a prorrogação, o
 *  aditamento, e outro contrato que não o de arrendamento ("O contrato de
 *  fornecimento de eletricidade tem início em …"). Sem acentos, em minúsculas. */
const OUTRA_COISA = new RegExp(
  "\\b(?:anterior|considerando|vigor(?:ou|ava|ara)\\b|revog|denunc|cess|resol|rescis|rescind|oposic|opor(?:-se|em)?\\b|opoe"
    + "|(?<!\\b(?:sem|nao(?: se| ha| havera| havendo| sendo)?) )renov(?!avel|aveis|ando)|actualiz|atualiz|caduc|prorrog"
    + "|aditament|adenda"
    + "|contratos? de (?:fornecimento|prestacao|servico|seguro|trabalho|credito|mutuo|compra|promessa|empreitada|comodato"
    + "|mediacao|telecomunica|internet|eletricidade|electricidade|energia|agua|gas\\b))",
);
/** O que pode ser de outra coisa, e também se diz na frase do prazo deste
 *  contrato ("O contrato, com a renda acordada…, tem início em", "Paga a caução,
 *  o contrato produz efeitos", "O arrendamento, para ocupação permanente…"): a
 *  renda e os pagamentos, a entrega das chaves e a ocupação, as alterações e as
 *  comunicações, a caução e o fiador, as obras, o regulamento, o fim e a
 *  renovação no gerúndio. Só tira a frase quando o contrato não é o sujeito dela
 *  (`SUJEITO_DO_CONTRATO`): "O pagamento da renda tem início em 01/10/2026". */
const TALVEZ_OUTRA_COISA = new RegExp(
  "\\b(?:renovando|suspen|transmi|termin|find[oa]|extin|expir"
    + "|renda|pagament|pag(?:a|o|os|as|ar|ue|ra)\\b|devid|juro|mora\\b|indemniz|entreg|chave|ocup|mudanc|altera"
    + "|comunica|notifica|seguro|fianc|fiador|cauc|pre-?aviso|antecedencia|obra|regulamento)",
);
/** No fim, numa frase que não é a do início, tudo o que pode ser de outra coisa,
 *  e o que tem prazo e não é o contrato ("O certificado energético tem termo a
 *  12/03/2030", "O período experimental termina em …", "A vistoria de entrada
 *  termina a …", "um período de carência que termina em …"). */
const OUTRA_COISA_NO_FIM = new RegExp(
  `${OUTRA_COISA.source}|${TALVEZ_OUTRA_COISA.source}`
    + "|\\b(?:certificad|licenc|valid|garantia|documento|cartao|passaporte|experimental|periodo (?:inicial|de adaptacao)"
    + "|primeiro mes|vistoria|limpeza|carencia|mediac|mediador|bonifica|isenc|isent|desconto|reduc|reduzid|caso\\b|hipotese)",
);
/** Na frase do início, o que pode ficar entre a data dele e a frase do fim
 *  (`FRASE_DO_FIM`), e mais nada: a ligação ("e termina em", ", terminando em", "e
 *  o seu termo em"), um parêntese ("(um de setembro de dois mil e vinte e seis)")
 *  o que diz que a data é a do próprio início ("data da entrega das chaves",
 *  "data da assinatura") e a renovação do próprio prazo ("e, não havendo
 *  oposição, renovando-se por iguais períodos, termina em …"). Qualquer outra coisa ("ficando as obras a cargo do
 *  Senhorio, com termo em …", "com um período de carência que termina em …") pode
 *  ser a de que o fim fala, e o fim fica por ler. Sem acentos, em minúsculas,
 *  depois da data do início. */
const FIM_LIGADO_AO_INICIO = new RegExp(
  "^\\s*(?:\\([^()]{0,120}\\)\\s*)?(?:,?\\s*inclusive\\s*)?"
    + "(?:,?\\s*(?:(?:a|que e a|sendo esta a)\\s+)?(?:data|dia) d[ao] (?:entrega das chaves|assinatura|celebracao)"
    + "(?: d[oe]s?t?[ea]? (?:presente )?(?:contrato|arrendamento))?\\s*)?"
    + "(?:,?\\s*e?,?\\s*(?:nao havendo oposicao,?\\s*)?renovando-se (?:automaticamente )?por (?:iguais|sucessivos|identicos) periodos"
    + "(?: de (?:um|1) ano)?\\s*)?"
    + "(?:,\\s*|\\s+)(?:e\\s+|sendo\\s+)?(?:com\\s+|(?:o|a)\\s+(?:seu\\s+|sua\\s+)?)?$",
);
/** A data do início à cabeça do troço, lida ou não ("01/09/26"), para se ver o que
 *  vem a seguir a ela. */
const DATA_A_CABECA = new RegExp(`^\\s*(?:${DATA.source}|[\\d/.-]{4,12})`, "i");
/** O sujeito de uma frase sobre o prazo deste contrato. */
const DO_CONTRATO = /\b(?:contrato|arrendamento|locacao|prazo|vigencia|duracao)\b/;
/** O contrato à cabeça da frase, como sujeito dela: "O contrato", "O presente
 *  arrendamento", "A presente locação", "O prazo" (sozinho, ou "do contrato", ou
 *  "de três anos": não "O prazo de pagamento", "A vigência do seguro", "A
 *  duração das obras"), também depois de um pedaço
 *  com vírgula ("Sem prejuízo do pagamento antecipado, o contrato…", "Paga a
 *  caução, o contrato…"), ou "É celebrado pelo prazo de". Não "A denúncia do
 *  contrato", "O lugar de estacionamento … integra o presente contrato", "O
 *  primeiro mês de arrendamento". Sem acentos, em minúsculas. */
const SUJEITO_DO_CONTRATO = new RegExp(
  "^[^a-z]*(?:(?:[^,;]{0,100},\\s*){0,3}(?:(?:o|a|este|esta|presente|referido|referida|dito|dita)\\s+){0,2}"
    + "(?:contrato(?!s| de (?!arrendamento))|arrendamento(?! d[oa] (?:lugar|garagem|estacionamento|arrecadacao|parqueamento))|locacao"
    + "|(?:prazo|vigencia|duracao)\\b(?!\\s+(?:d[eoa]s?|para|com)\\b(?!\\s+(?:(?:presente|referido|dito)\\s+)?(?:contrato|arrendamento|locacao|duracao|vigencia)\\b"
    + "|\\s+(?:\\d|uma?\\b|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|dezoito|vinte|trinta))))\\b"
    + "|(?:[a-z]+\\s+){0,2}pel[oa] (?:prazo|periodo) de\\b)",
);
/** O título de uma cláusula que é de outra coisa ("(Denúncia)", "(Renovação)"), e
 *  não também do prazo ("(Prazo e Renovação)", "PRAZO, RENOVAÇÃO E DENÚNCIA"). */
const TITULO_DO_PRAZO = /\b(?:prazo|duracao|vigencia|periodo|inicio)\b/;
/** Antes do fim escrito antes do início, só o contrato ("O contrato termina em
 *  31/08/2029 e tem início em …"): "O contrato, cujo período experimental termina
 *  em …" não é o fim dele. */
const SO_O_CONTRATO = /^[^a-z]*(?:(?:o|a|este|esta|presente)\s+){0,2}(?:contrato(?: de arrendamento)?|arrendamento|locacao)\s*$/;
/** O prazo dito na frase, para um "com início" sem o contrato por sujeito: "pelo
 *  prazo de um ano, com início em …", "com prazo certo, com início em …". Não "O
 *  período inicial de adaptação, com início em …". */
const PRAZO_NA_FRASE = /\b(?:pel[oa]|com|tem|ter[aá]|de) (?:o |a )?(?:prazo|periodo|duracao)\b/;
/** O próprio contrato, à cabeça da frase. */
const O_PRESENTE_CONTRATO = /\bpresente (?:contrato|arrendamento)\b/;

/** Um troço do texto sem acentos, como está e, quando tem acentos soltos, também
 *  com eles tirados e as letras de cada lado deles juntas, para se reconhecerem
 *  as palavras que eles partem: um PDF que desenha o acento à parte dá
 *  "den´uncia", "denu´ncia" ou "den´ uncia", que o NFKC faz um espaço seguido da
 *  marca, e "denúncia" deixava de se reconhecer ("A den´uncia do contrato produz
 *  efeitos em …" passava pelo início do contrato). Só para ver se uma frase é de
 *  outra coisa, e conta como tal quando uma das duas o diz: juntar as letras
 *  pode também juntar duas palavras, e o troço como está guarda-as. Os índices
 *  do troço sem eles já não são os do texto. */
function comESemAcentosSoltos(troco: string): string[] {
  const sem = troco.replace(/\s?[\u0300-\u036F]+\s?/g, "");
  return sem === troco ? [troco] : [troco, sem];
}
const algumaDiz = (outra: RegExp, troco: string) => comESemAcentosSoltos(troco).some((v) => outra.test(v));

/** Se a frase antes da expressão (`antes`, sem acentos) diz o que `outra` apanha.
 *  Uma expressão que se pendura no que vem antes ("com efeitos", "com início", "a
 *  partir de") é dele: lê-se a frase toda ("o contrato poderá renovar-se por mais
 *  um ano, com efeitos a partir de 01/09/2027"; "um contrato de arrendamento do
 *  mesmo locado, revogado por acordo com efeitos em 31/08/2026"). Um verbo
 *  ("produz efeitos", "tem início", "inicia") é do sujeito da frase: depois de ",
 *  e" lêem-se só esse pedaço e a cabeça da frase, e esta não conta quando é o
 *  próprio contrato ("O presente contrato renova o anterior, que termina em
 *  31/08/2026, e tem início em 01/09/2026"). */
function deOutraCoisa(antesComAcentos: string, verbo: boolean, outra: RegExp): boolean {
  return comESemAcentosSoltos(antesComAcentos).some((antes) => deOutraCoisaNoTroco(antes, verbo, outra));
}
function deOutraCoisaNoTroco(antes: string, verbo: boolean, outra: RegExp): boolean {
  const e = verbo ? antes.lastIndexOf(", e ") : -1;
  if (e < 0) return outra.test(antes);
  const virgula = antes.indexOf(",");
  const cabeca = antes.slice(0, virgula);
  return outra.test(antes.slice(e + 4)) || (!O_PRESENTE_CONTRATO.test(cabeca) && outra.test(cabeca));
}

type FraseDoInicio = {
  frase: RegExp;
  /** Só numa frase sobre o contrato, o arrendamento, a locação ou o prazo. */
  doContrato: boolean;
  /** Se a expressão é um verbo (e não um complemento que se pendura no que vem antes). */
  verbo: (expressao: string) => boolean;
};
const EFEITOS = /\b(?:produz(?:indo)?|produzir[aá]) (?:os seus )?efeitos (?:a partir de|desde|em|a|no dia)/gi;
/** As frases do início, da mais forte para a mais fraca, cada uma procurada no
 *  texto inteiro antes da seguinte: um "a partir de" solto ("pode ocupar o
 *  quarto a partir de 25/08, para a mudança") que viesse antes do "com início
 *  em" dava o dia da mudança. Em cada uma, a primeira vez que é deste contrato
 *  (`deOutraCoisa`): "A denúncia produz efeitos em 31/12/2026" e "o contrato
 *  anterior, revogado com efeitos em 31/08/2026" não são o início, e passa-se à
 *  vez seguinte. Os efeitos com o sujeito à frente dos efeitos sem ele ("O prazo
 *  é de 3 anos. Produz efeitos a partir de …"), e estes à frente do "com
 *  efeitos" e do "a partir de", que se dizem de mais coisas e por isso só contam
 *  com o contrato por sujeito ("O lugar de estacionamento integra o presente
 *  contrato e pode ser utilizado a partir de 15/09/2026" não é o início). */
const FRASES_DO_INICIO: FraseDoInicio[] = [
  { frase: /\b(?:com|tem|ter[aá]) in[ií]cio (?:em|a|no dia)/gi, doContrato: false, verbo: (x) => !/^com/i.test(x) },
  { frase: EFEITOS, doContrato: true, verbo: () => true },
  { frase: /\bin[ií]cia(?:-se)? (?:em|a|no dia)/gi, doContrato: true, verbo: () => true },
  { frase: EFEITOS, doContrato: false, verbo: () => true },
  { frase: /\bcom efeitos (?:a partir de|desde|em|a|no dia)/gi, doContrato: true, verbo: () => false },
  { frase: /\ba partir d[eo]\b/gi, doContrato: true, verbo: () => false },
];
/** As vezes de cada frase que se lêem, para um texto que a repete não fazer
 *  esperar. */
const VEZES_DE_CADA_FRASE = 40;
/** A frase do fim do prazo. "Termina" e "cessa" também se dizem de outras
 *  coisas (o contrato anterior, o certificado energético), e por isso o fim
 *  procura-se depois da frase do início, perto dela, e, depois do fim da frase
 *  do início, numa frase que não é de outra coisa (`OUTRA_COISA_NO_FIM`) e
 *  antes da cláusula seguinte. */
const FRASE_DO_FIM = /(?:t[eé]rmino|termo|termina(?:ndo|r[aá])?|cessa(?:ndo|r[aá])?|(?:\be|com) fim) (?:em|a|no dia)/gi;
/** Até onde se procura o fim depois da frase do início. */
const JANELA_DO_FIM = 600;
/** "com início em 01/09/2026 até 31/08/2027", ou "a 31/08/2027", logo a seguir
 *  à data do início. */
const ATE_AO_FIM = new RegExp(`^\\s?(?:${DATA.source})\\s?,?\\s(?:e\\s)?(?:at[eé]|a)\\s`, "i");
/** Sem o início, o fim só se lê numa frase sobre o prazo ou a duração: o
 *  período só quando é o do contrato ("pelo período de 3 anos"), e não "O período
 *  experimental termina em …". */
const DO_PRAZO = new RegExp(
  "\\b(?:prazo|duracao|vigencia)\\b|\\bperiodo (?:contratual|do (?:presente )?(?:contrato|arrendamento)"
    + "|de (?:\\d|uma?\\b|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|dezoito|vinte|trinta))",
);

/** Na frase do fim, o que separa o sujeito do fim do resto da frase: uma
 *  vírgula, um ponto e vírgula, um relativo ("pelo prazo do curso, cujo ano
 *  letivo termina em …") ou um "e" ("pelo prazo do curso e o ano letivo termina
 *  em …"). Sem acentos, em minúsculas. */
const ANTES_DO_SUJEITO_DO_FIM = /[,;]|\b(?:cuj[oa]s?|que|qual|e)\b/g;
/** As palavras que ligam o fim ao que vem antes, sem serem o sujeito dele (", com
 *  termo em", ", sendo o seu termo em", "e o seu termo em", "o qual termina em"). */
const LIGACAO_DO_FIM = /^\s*(?:(?:com|sendo|tendo|o|a|os|as|seu|sua|qual)\s+)*/;

/** Se `pedaco` (sem acentos) não diz nada, ou diz o contrato, o arrendamento, a
 *  locação, o prazo, a vigência, a duração ou o período dele. */
const vazioOuDoContrato = (pedaco: string) => !/[a-z]/.test(pedaco) || DO_CONTRATO.test(pedaco) || DO_PRAZO.test(pedaco);

/** A frase que diz o arrendamento pelo verbo ("O locado é arrendado à
 *  Arrendatária, com início em … e termo em …"). Sem acentos. */
const ARRENDADO = /\barrendad[oa]s?\b/;

/** Se o fim, numa frase que não está ligada ao início, é o do contrato: a frase
 *  `daFrase` (sem acentos, do começo dela até à expressão do fim) não diz nada
 *  antes do verbo ("2.2 Termina em …") ou diz o contrato, o prazo dele ou que se
 *  arrenda (`ARRENDADO`), e o
 *  sujeito do verbo, depois do último corte (`ANTES_DO_SUJEITO_DO_FIM`) e sem as
 *  palavras que o ligam (`LIGACAO_DO_FIM`), também. O que tem termo num contrato
 *  não cabe numa lista do que se recusa ("A fidelização da internet termina em
 *  …", "A cedência do lugar de garagem termina em …"), e o prazo a meio da frase
 *  não é o sujeito do fim ("… pelo prazo do curso, cujo ano letivo termina em
 *  …"). */
function fimDoContrato(daFrase: string): boolean {
  if (!vazioOuDoContrato(daFrase) && !ARRENDADO.test(daFrase)) return false;
  let corte = 0;
  for (const c of daFrase.matchAll(ANTES_DO_SUJEITO_DO_FIM)) corte = c.index + c[0].length;
  return vazioOuDoContrato(daFrase.slice(corte).replace(LIGACAO_DO_FIM, ""));
}

/** O fim depois da frase do início (que acaba em `depois`). Na mesma frase, só
 *  ligado ao início (`FIM_LIGADO_AO_INICIO`: "com início em 01/09/2026, data da
 *  entrega das chaves, e termina em …"); com outra coisa pelo meio ("O primeiro
 *  mês de arrendamento, com início em … e termo em 30/09/2026", "com início em …,
 *  ficando as obras a cargo do Senhorio, com termo em …"), o fim fica por ler, sem
 *  se passar às frases seguintes, que eram de outra coisa. Depois do fim da frase,
 *  a primeira frase do fim que não é de outra coisa (`OUTRA_COISA_NO_FIM`), com o
 *  título da cláusula dela, e antes da cláusula seguinte. Uma frase que a leitura
 *  não separou da do início, por o ponto ser também o de uma abreviatura ("…,
 *  Lda. A comissão de mediação termina em …"), lê-se assim também: depois do
 *  ponto, quando o que vem a seguir abre uma frase (`ABRE_A_FRASE`), e senão com
 *  o filtro sobre tudo o que está depois do início. */
function fimDepois(texto: string, t: string, depois: number): string | undefined {
  const ate = Math.min(texto.length, depois + JANELA_DO_FIM);
  const outraClausula = primeiroTitulo(texto, depois, ate);
  let vezes = 0;
  for (const m of texto.slice(depois, ate).matchAll(FRASE_DO_FIM)) {
    if (++vezes > VEZES_DE_CADA_FRASE) return undefined;
    const onde = depois + m.index;
    const comeco = comecoDaFrase(texto, onde);
    let titulo = comeco.titulo;
    /* Onde começa o sujeito da frase do fim. */
    let deQuem = comeco.frase;
    if (comeco.frase <= depois) {
      const pontos = [...texto.slice(depois, onde).matchAll(/[.!?](?=\s+\p{Lu})/gu)];
      if (!pontos.length) {
        const troco = t.slice(depois, onde);
        const data = DATA_A_CABECA.exec(troco);
        return data && FIM_LIGADO_AO_INICIO.test(troco.slice(data[0].length))
          ? dataNoSitio(texto, onde + m[0].length)
          : undefined;
      }
      /* Depois do último ponto, quando o que vem a seguir abre uma frase ("Lda. O
         contrato termina em …"); senão ("Eng. Silva, com termo em …"), tudo o que
         está depois do início. */
      const ponto = depois + pontos[pontos.length - 1].index + 1;
      titulo = ABRE_A_FRASE.test(texto.slice(ponto, ponto + 40)) ? ponto : depois;
      deQuem = titulo === ponto ? ponto : comeco.frase;
    }
    if (onde > outraClausula) return undefined;
    if (algumaDiz(OUTRA_COISA_NO_FIM, t.slice(Math.max(depois, titulo), onde))) continue;
    if (!fimDoContrato(t.slice(deQuem, onde))) continue;
    return dataNoSitio(texto, onde + m[0].length);
  }
  return undefined;
}

/** O fim sem o início: numa frase sobre o prazo ("O prazo é de 3 anos,
 *  terminando em …"), que não é de outra coisa, e nunca no texto inteiro, que
 *  dava o termo do certificado. A frase lê-se com o título da cláusula, que diz
 *  se é do prazo ("Cláusula Segunda (Prazo) O contrato termina em …"). O prazo a
 *  meio da frase não chega: o fim tem de ser do contrato (`fimDoContrato`), e não
 *  "… pelo prazo do curso, cujo ano letivo termina em …". */
function fimDoPrazo(texto: string, t: string): string | undefined {
  let vezes = 0;
  for (const m of texto.matchAll(FRASE_DO_FIM)) {
    if (++vezes > VEZES_DE_CADA_FRASE) return undefined;
    const { titulo, frase } = comecoDaFrase(texto, m.index);
    const antes = t.slice(titulo, m.index);
    if (!DO_PRAZO.test(antes) || algumaDiz(OUTRA_COISA_NO_FIM, antes)) continue;
    if (!fimDoContrato(t.slice(frase, m.index))) continue;
    return dataNoSitio(texto, m.index + m[0].length);
  }
  return undefined;
}

/** O início, pela frase mais forte que o contrato escreve e que é dele, e o fim:
 *  logo a seguir à data do início ("… até 31/08/2027"), ou pela frase do fim que
 *  vem depois da do início, a menos de `JANELA_DO_FIM` caracteres ("com início
 *  em … e término em …"), ou antes dela na mesma frase ("O contrato termina em
 *  31/08/2029 e tem início em 01/09/2026"). Antes dela fica o que o contrato diz
 *  de outras coisas: "O presente contrato sucede ao anterior, que termina em
 *  31/08/2026", "O certificado energético tem termo a 12/03/2030". Sem o
 *  início, o fim só se lê na frase do prazo (`fimDoPrazo`). `t` é o texto sem
 *  acentos.
 *
 *  **Na dúvida, o início fica por ler**: uma frase com o contrato por sujeito
 *  e uma data, que diz que é de outra coisa ("O contrato, que substitui o
 *  anterior, tem início em …"), pode ser a do prazo, e então não se desce às
 *  frases mais fracas nem se aceita outra vez da mesma frase sem o contrato por
 *  sujeito e sem nada que a ponha em causa: uma data errada entrava nos passos
 *  como se fosse do papel. */
function inicioEFim(texto: string, t: string): { inicio?: string; fim?: string } {
  let inicio: string | undefined;
  /* Onde acaba a frase do início que é deste contrato: a que deu a data, ou a
     primeira, quando nenhuma deu ("com início em 01/09/26 e término em
     31/08/2027" dá o fim, e o início fica por ler). */
  let depois: number | undefined;
  /* Onde começa a frase que deu o início, e onde está a expressão dela. */
  let fraseDoInicio: { comeco: number; onde: number } | undefined;
  let duvida = false;
  procura: for (const { frase, doContrato, verbo } of FRASES_DO_INICIO) {
    let vezes = 0;
    for (const m of texto.matchAll(frase)) {
      if (++vezes > VEZES_DE_CADA_FRASE) break;
      const comeco = comecoDaFrase(texto, m.index);
      const antes = t.slice(comeco.frase, m.index);
      const eVerbo = verbo(m[0]);
      /* O sujeito só depois do último ponto seguido de maiúscula, que a leitura
         tomou por abreviatura ("…, 2.º Esq. A utilização da garagem, com início em
         …"): o contrato da frase de antes não é o sujeito desta. */
      const pontosNoMeio = [...texto.slice(comeco.frase, m.index).matchAll(/[.!?](?=\s+\p{Lu})/gu)];
      const deQuem = pontosNoMeio.length ? pontosNoMeio[pontosNoMeio.length - 1].index + 1 : 0;
      const daFrase = antes.slice(deQuem);
      const sujeitoAte = SUJEITO_DO_CONTRATO.exec(daFrase)?.[0].length;
      const sujeito = sujeitoAte !== undefined;
      /* Um complemento ("com efeitos", "a partir de") só com o contrato por
         sujeito; um verbo, numa frase sobre o contrato, com o título. O "com
         início" também com o prazo na frase, ou sozinho à cabeça dela ("2.2. com
         início em …"): "O primeiro mês de arrendamento, com início em … e termo
         em …" não é o prazo. */
      if (doContrato && !(eVerbo ? DO_CONTRATO.test(t.slice(comeco.titulo, m.index)) : sujeito)) continue;
      if (!doContrato && !eVerbo && !sujeito && !PRAZO_NA_FRASE.test(daFrase) && /[a-z]/.test(daFrase)) continue;
      /* Os efeitos sem o contrato por sujeito, só sem nada antes do verbo ("O prazo
         é de 3 anos. Produz efeitos a partir de …"): "A bolsa de estudo produz
         efeitos a partir de …" é de outra coisa. */
      if (frase === EFEITOS && !doContrato && !sujeito && /[a-z]/.test(daFrase)) continue;
      const titulo = t.slice(comeco.titulo, comeco.frase);
      const outra = deOutraCoisa(antes, eVerbo, OUTRA_COISA)
        || comESemAcentosSoltos(titulo).some((v) => OUTRA_COISA.test(v) && !TITULO_DO_PRAZO.test(v));
      /* Num complemento ("com efeitos", "a partir de"), o que pode ser de outra
         coisa entre o contrato e ele é dele: "O contrato permite ocupar o locado a
         partir de …", "O presente contrato prevê …, sendo a renda devida a partir
         de …". Antes do contrato não ("Paga a caução, o contrato…"). */
      const talvez = deOutraCoisa(antes, eVerbo, TALVEZ_OUTRA_COISA);
      const talvezNoComplemento = doContrato && !eVerbo && sujeito && algumaDiz(TALVEZ_OUTRA_COISA, daFrase.slice(sujeitoAte));
      const fimDaFrase = m.index + m[0].length;
      const data = dataNoSitio(texto, fimDaFrase);
      const deste = !outra && !talvezNoComplemento && (!talvez || sujeito) && (!duvida || (sujeito && !talvez));
      if (!deste) {
        if (outra && sujeito && data) duvida = true;
        continue;
      }
      if (data) {
        inicio = data;
        depois = fimDaFrase;
        fraseDoInicio = { comeco: comeco.frase, onde: m.index };
        break procura;
      }
      /* A frase é deste contrato e a data não se lê: passa-se à frase seguinte. */
      depois ??= fimDaFrase;
      break;
    }
    if (duvida) break;
  }
  if (depois === undefined) {
    const fim = fimDoPrazo(texto, t);
    return fim ? { fim } : {};
  }
  const fim = (inicio ? dataDepois(texto.slice(depois, depois + 200), ATE_AO_FIM, 5) : undefined)
    ?? fimDepois(texto, t, depois)
    ?? (fraseDoInicio ? fimAntesNaFrase(texto, t, fraseDoInicio.comeco, fraseDoInicio.onde) : undefined);
  return { ...(inicio ? { inicio } : {}), ...(fim ? { fim } : {}) };
}

/** O fim escrito antes do início, na mesma frase ("O contrato termina em
 *  31/08/2029 e tem início em 01/09/2026"): a primeira frase do fim, só com o
 *  contrato antes dela (`SO_O_CONTRATO`), e não "O presente contrato renova o
 *  anterior, que termina em 31/08/2026, e tem início em …". */
function fimAntesNaFrase(texto: string, t: string, comeco: number, onde: number): string | undefined {
  const m = new RegExp(FRASE_DO_FIM.source, "i").exec(texto.slice(comeco, onde));
  if (!m) return undefined;
  if (!SO_O_CONTRATO.test(t.slice(comeco, comeco + m.index))) return undefined;
  return dataNoSitio(texto, comeco + m.index + m[0].length);
}

/** Os números de uma duração por extenso. */
const DURACAO_POR_EXTENSO: Record<string, number> = {
  um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10,
  onze: 11, doze: 12, dezoito: 18, vinte: 20, trinta: 30,
};
/** Um número de uma duração, em algarismos ou por extenso, com o outro entre
 *  parênteses ("1 (um)", "seis (6)"). */
const NUMERO_DA_DURACAO = "(\\d{1,3}|uma?|dois|duas|tr[eê]s|quatro|cinco|seis|sete|oito|nove|dezoito|dez|onze|doze|vinte|trinta)\\b\\s*(?:\\([^)]{0,30}\\)\\s*)?";
const PRAZO = new RegExp(`pelo (?:prazo|per[ií]odo) de ${NUMERO_DA_DURACAO}(anos?|m[eê]s(?:es)?)\\b`, "i");
/** O que se soma à duração ("1 (um) ano e 6 (seis) meses", "um ano e meio"), ou
 *  o que ela não sabe contar ("e quinze dias"). */
const E_MAIS = new RegExp(`^\\s*,?\\s*e\\s+(?:(meio)\\b|${NUMERO_DA_DURACAO}(anos?|m[eê]s(?:es)?|dias?|semanas?)\\b)`, "i");

const numeroDaDuracao = (escrito: string) => (/\d/.test(escrito) ? Number(escrito) : DURACAO_POR_EXTENSO[semAcentosNoSitio(escrito)]);

/** A duração em meses, quando o contrato só a diz ("pelo prazo de um ano"),
 *  com os meses que se lhe somam ("1 (um) ano e 6 (seis) meses" são 18). O que
 *  não dá meses certos ("um mês e meio", "um ano e quinze dias") fica por ler:
 *  doze meses eram um contrato a acabar antes do que se assinou. */
function duracaoEmMeses(texto: string): number | undefined {
  const prazo = PRAZO.exec(texto);
  if (!prazo) return undefined;
  const emAnos = /^ano/i.test(prazo[2]);
  let meses = numeroDaDuracao(prazo[1]) * (emAnos ? 12 : 1);
  const fim = prazo.index + prazo[0].length;
  const mais = E_MAIS.exec(texto.slice(fim, fim + 60));
  if (mais) {
    if (mais[1]) {
      if (!emAnos) return undefined;
      meses += 6;
    } else if (emAnos && /^m/i.test(mais[3])) {
      meses += numeroDaDuracao(mais[2]);
    } else {
      return undefined;
    }
  }
  return meses >= 1 && meses <= 360 ? meses : undefined;
}

/** O lugar e a data por cima das assinaturas ("Barreiro, 03 de Novembro de
 *  2026"): procura-se primeiro a vírgula com a data a seguir (`VIRGULA_E_DATA`), e
 *  só nela o lugar, nos 42 caracteres antes da vírgula (`LUGAR_ANTES_DA_VIRGULA`,
 *  a começar por maiúscula). Procurado ao contrário, o lugar tentava-se em cada
 *  maiúscula do texto, e um texto com muitas, numa cadeia de dois bytes (basta
 *  um "€"), levava centenas de milissegundos. Sem `i`. */
const VIRGULA_E_DATA = new RegExp(`,\\s*(?:aos\\s+|em\\s+|a\\s+)?(${DATA.source})`, "gu");
const LUGAR_ANTES_DA_VIRGULA = /(?:^|[\s.])\p{Lu}[\p{L} .'-]{1,40}$/u;
/** O comprimento máximo do lugar, com o espaço ou o ponto antes dele. */
const ATE_AO_LUGAR = 42;
/** As vírgulas com uma data que se lêem à procura do lugar e da data. */
const VEZES_DO_LUGAR_E_DATA = 200;
/** O rótulo de quem assina, como se escreve debaixo dos traços. */
const QUEM_ASSINA = "(?:(?:O|A|Os|As|OS|AS|Pel[oa]s?|PEL[OA]S?)\\s+)?(?:Senhori[oa]s?|SENHORI[OA]S?|Arrendat[aá]ri[oa]s?|ARRENDAT[AÁ]RI[OA]S?"
  + "|(?:Primeir|Segund)[oa]s?\\s+Outorgantes?|(?:PRIMEIR|SEGUND)[OA]S?\\s+OUTORGANTES?|Assinaturas?|ASSINATURAS?)";
/** Logo a seguir à data das assinaturas: os traços, o fim do texto, ou o rótulo
 *  de quem assina, seguido de dois pontos, de traços, de um parêntese, de outro
 *  rótulo ou do fim. Uma frase que continua não é ("… no termo do contrato, em
 *  31/08/2027. O Senhorio procede à vistoria."). Sem `i`, para "o senhorio" a
 *  meio de uma frase não passar por rótulo. Pegajosa: lê-se no sítio onde a data
 *  acaba. */
const DEPOIS_DO_LUGAR_E_DATA = new RegExp(
  `[\\s.]*(?:_{3,}|\\.{5,}|$|${QUEM_ASSINA}\\s*(?::|_{3,}|\\.{5,}|\\(|$|${QUEM_ASSINA}))`,
  "uy",
);

/** O dia em que se celebrou: o do primeiro lugar e data que está por cima das
 *  assinaturas (o anexo pode repetir o bloco delas), ou o de "celebrado em". */
function diaDaCelebracao(texto: string): string | undefined {
  let vezes = 0;
  for (const m of texto.matchAll(VIRGULA_E_DATA)) {
    if (++vezes > VEZES_DO_LUGAR_E_DATA) break;
    /* Com o texto cortado antes do princípio, o "^" não é o do texto: a janela
       tem então um carácter a mais do que o lugar, e o "^" nunca serve. */
    if (!LUGAR_ANTES_DA_VIRGULA.test(texto.slice(Math.max(0, m.index - ATE_AO_LUGAR), m.index))) continue;
    DEPOIS_DO_LUGAR_E_DATA.lastIndex = m.index + m[0].length;
    if (!DEPOIS_DO_LUGAR_E_DATA.test(texto)) continue;
    const data = lerData(m[1]);
    if (data) return data;
  }
  return dataDepois(texto, /celebrado (?:em|a|no dia)/i);
}

/* --- A renovação ------------------------------------------------------------------- */

/** O contrato diz que não se renova sozinho, em qualquer sítio: com isto, um
 *  "renova-se automaticamente" noutra frase não se lê. O "afast…" é uma palavra
 *  inteira, do princípio ao fim, até 17 letras ("afastada", "afastamento",
 *  "afastando"): sem isso, num texto sem espaços com "afast" muitas vezes, cada
 *  um voltava a ler os seguintes, e a procura crescia com o quadrado do texto. */
const SEM_RENOVACAO = new RegExp(
  "n[aã]o (?:se )?renova|n[aã]o (?:[eé] |ser[aá] )?renov[aá]vel|n[aã]o (?:h[aá]|haver[aá]) (?:lugar a )?renova"
    + "|exclu[ií]da a renova|renova[cç][aã]o (?:autom[aá]tica )?(?:fica )?(?:exclu[ií]da|afastada)"
    + "|sem renova[cç][aã]o autom|\\bafast\\w{0,12}\\b[^.]{0,120}renova[cç][aã]o autom",
  "i",
);
/** Na frase da renovação, o que diz que é a regra da lei, ou que tem excepção: "Nos
 *  termos do art. 1096.º do Código Civil, o contrato renova-se automaticamente…,
 *  salvo estipulação em contrário." */
const RESSALVA_DA_RENOVACAO = /\bsalvo\b|\bexce(?:p)?to\b|\bnos termos d|\bart(?:igo|\.)\s*\d|c[oó]digo civil|\blei\b|\bnrau\b/i;
/** O fim de uma frase ou o começo de uma alínea, para cortar a frase onde está a
 *  renovação. */
const FRONTEIRA_DA_FRASE = /[.;]\s+(?=\p{Lu})|\s\d{1,2}\.\d{1,2}\.?\s/gu;

/** A frase do texto onde está o troço de `de` a `ate`. */
function fraseEm(texto: string, de: number, ate: number): string {
  const antes = texto.slice(Math.max(0, de - 300), de);
  const fronteiras = [...antes.matchAll(FRONTEIRA_DA_FRASE)];
  const ultima = fronteiras[fronteiras.length - 1];
  const depois = texto.slice(ate, ate + 300);
  const seguinte = depois.search(FRONTEIRA_DA_FRASE);
  return (ultima ? antes.slice(ultima.index + ultima[0].length) : antes)
    + texto.slice(de, ate)
    + (seguinte >= 0 ? depois.slice(0, seguinte) : depois);
}

/** Se o contrato diz que se renova sozinho: "renova-se automaticamente", numa
 *  frase sem ressalva, e nenhuma a dizer que não se renova. Na dúvida, fica por
 *  ler: uma renovação automática a mais calava os alertas legais da renovação. */
function renovaSozinho(texto: string): boolean {
  if (SEM_RENOVACAO.test(texto)) return false;
  for (const m of texto.matchAll(/renova-se automaticamente/gi)) {
    if (!RESSALVA_DA_RENOVACAO.test(fraseEm(texto, m.index, m.index + m[0].length))) return true;
  }
  return false;
}

/* --- Os valores -------------------------------------------------------------------- */

/** A marca de uma quebra de linha entre um algarismo e três ("… Pág. 3\n450,00
 *  €"): o algarismo do fim da linha (um rodapé, um cabeçalho, o número de uma
 *  alínea) passava por milhares do valor que abre a linha seguinte (3 450,00 €).
 *  Um valor que comece ou acabe nela não se lê; um "1 200,00 €" que a linha
 *  partiu no espaço também não, que não se distingue do rodapé. Só existe no
 *  texto que os valores lêem, no sítio do espaço em que a quebra se torna: os
 *  dois textos têm o mesmo comprimento. É o "word joiner", que o `\s` não apanha
 *  e o NFKC não muda. */
const MARCA_DA_QUEBRA = "\u2060";
const QUEBRA_ANTES_DE_MILHARES = /(\d)[ \t]*(?:\r?\n[ \t\f\v]*)+(?=\d{3}(?!\d))/g;

/** Um número escrito como um valor: com espaços ou pontos nos milhares, e a
 *  vírgula ou o ponto nos cêntimos. */
const NUMERO_DO_VALOR = "\\d{1,3}(?:[ .]\\d{3})+(?:,\\d{1,2})?|\\d+(?:[,.]\\d{1,2})?";

/** Um valor em euros, com o símbolo antes ou depois, ou "euros"/"EUR" depois:
 *  "350,00€", "1 200,00 €", "1.200,00 €", "€ 350", "350 euros". O número não
 *  começa nem acaba a meio de outro, com um algarismo, uma vírgula ou um ponto
 *  colados: num valor em formato inglês ("€1,250.00", "EUR 1,100") ficava 1,25
 *  ou 1,10 €, e assim fica por ler. Nem começa nem acaba na marca de uma
 *  quebra de linha (`MARCA_DA_QUEBRA`). */
const VALOR = new RegExp(
  `(?:€|eur\\b)\\s?(${NUMERO_DO_VALOR})(?!\\d|[.,]\\d|${MARCA_DA_QUEBRA})`
    + `|(?<![\\d.,${MARCA_DA_QUEBRA}])(${NUMERO_DO_VALOR})(?!\\d|[.,]\\d|${MARCA_DA_QUEBRA})\\s?(?:€|euros?\\b|eur\\b)`,
  "gi",
);

/** "1 200,50" → 1200.5. Um ponto seguido de três algarismos é de milhares. */
function numeroDoValor(escrito: string): number | undefined {
  let t = escrito.replace(/ /g, "");
  if (/\.\d{3}(?:,|$)/.test(t)) t = t.replace(/\./g, "");
  t = t.replace(",", ".");
  const n = Number(t);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : undefined;
}

/** Os valores de um troço do texto (de `de` a `ate`), com as posições no texto
 *  inteiro. O ponto de "Eur." é do valor quando a frase continua a seguir, com
 *  uma minúscula, um parêntese ou uma vírgula ("acrescido de 450,00 Eur. a
 *  título de caução"): sem ele, o ponto contava como o fim da frase, e o valor
 *  ficava por ler. Com uma maiúscula a seguir ("… de 350,00 EUR. A título de
 *  caução, …"), é mesmo o fim da frase, e fica fora. Olha-se para o texto
 *  inteiro, e não só para o troço, que pode acabar logo a seguir ao ponto. */
function valores(texto: string, de = 0, ate = texto.length): { valor: number; inicio: number; fim: number }[] {
  const lista: { valor: number; inicio: number; fim: number }[] = [];
  const troco = texto.slice(de, ate);
  VALOR.lastIndex = 0;
  for (let m = VALOR.exec(troco); m; m = VALOR.exec(troco)) {
    const n = numeroDoValor(m[1] ?? m[2]);
    if (n === undefined) continue;
    let fim = de + m.index + m[0].length;
    if (/eur$/i.test(m[0]) && /^\.\s?[a-zà-ÿ(,]/.test(texto.slice(fim, fim + 3))) fim += 1;
    lista.push({ valor: n, inicio: de + m.index, fim });
  }
  return lista;
}

/** O fim de uma frase ou de uma alínea, entre um valor e a frase que o diz: o
 *  valor é então de outra frase ("A renda mensal é de 450,00 €. 3.2. A título
 *  de caução, …"). */
const FIM_DE_FRASE = /[.;](?:\s|$)|\b\d{1,2}\.\d{1,2}\.?(?:\s|$)|\s[a-z]\)\s/i;

/** Um número escrito também por extenso, à maneira jurídica ("2 (duas)
 *  rendas", "duas (2) rendas"), que não é um valor: sai do troço entre a frase e
 *  o valor antes de se procurarem algarismos. Um valor sem símbolo escrito
 *  assim ("900 (novecentos) euros") fica, para a guarda o recusar. */
const NUMERO_POR_EXTENSO = /\b\d{1,3}\s?\([a-zà-ÿ ]+\)(?!\s?(?:€|euros?\b|eur\b))|\b[a-zà-ÿ]+\s?\(\d{1,3}\)(?!\s?(?:€|euros?\b|eur\b))/gi;

type ValorNoTexto = { valor: number; inicio: number; fim: number };

/** O valor logo a seguir ao sítio onde uma frase acaba (`depois`), a menos de
 *  `ate` caracteres, na mesma frase e sem outro número pelo meio, com o que fica
 *  entre os dois. Depois de um "e" ou de um "ou" já é outra coisa. */
function valorAseguir(texto: string, depois: number, ate: number): (ValorNoTexto & { meio: string }) | undefined {
  const v = valores(texto, depois, depois + ate + 25)[0];
  if (!v || v.inicio - depois > ate) return undefined;
  const meio = texto.slice(depois, v.inicio);
  return FIM_DE_FRASE.test(meio) || /\d/.test(meio.replace(NUMERO_POR_EXTENSO, " ")) || /^\s*,?\s*(?:e|ou)\s/i.test(meio)
    ? undefined
    : { ...v, meio };
}

/** O valor logo a seguir a uma frase, a menos de `ate` caracteres dela, na
 *  mesma frase e sem outro número pelo meio: "a título de caução, a quantia de
 *  900,00 €", "a caução correspondente a 2 (duas) rendas, no valor de 900,00 €".
 *  Depois de um "e" ou de um "ou" já é outra coisa ("a título de caução e 50,00 €
 *  de …"). `recusar` olha para o que vem logo a seguir ao valor (a renda "por
 *  ano"). */
function valorDepois(texto: string, frase: RegExp, ate = 40, recusar?: RegExp): number | undefined {
  const m = frase.exec(texto);
  if (!m) return undefined;
  const v = valorAseguir(texto, m.index + m[0].length, ate);
  if (!v || (recusar && recusar.test(texto.slice(v.fim, v.fim + 120)))) return undefined;
  return v.valor;
}

/** Entre um valor e a frase que vem depois dele, o nome de outro item: o valor é
 *  desse ("450,00 € de renda e, a título de caução, 900,00 €"). */
const OUTRO_ITEM = /\b(?:renda|provis|taxa|cau[cç]|t[ií]tulo)/i;
/** O que diz quanto vale o valor, e não de que item é: "900,00 €,
 *  correspondente a duas rendas, a título de caução". */
const QUANTAS_RENDAS = /\b(?:correspondentes?|equivalentes?|igua(?:l|is))\s+(?:a|ao|[àa]s?)\s+(?:\S+\s+){0,2}rendas?\b/gi;
/** Entre um valor e a frase, uma vírgula ou um "e" no fim: a frase abre outro
 *  item, e o valor de antes pode ser do anterior, que não tem nome ("A renda é
 *  de 400,00 €, acrescida, a título de provisão, de 50,00 €"; "450,00 €
 *  relativos a setembro e, a título de caução, 900,00 €"). */
const ABRE_OUTRO = /(?:,|\b(?:e|ou)(?:\s+ainda)?)\s*,?\s*$/i;
/** Logo a seguir a um valor, a frase do item dele: numa lista ("50,00 €, a
 *  título de provisão, 30,00 €, a título de taxa"), o valor que vem depois de
 *  uma frase é do item seguinte. */
const ITEM_A_SEGUIR = /^\s*(?:\([^)]{0,80}\)\s*)?[,;]?\s*(?:a t[ií]tulo d|relativ|referente|de (?:renda|provis|taxa|cau[cç]))/i;
/** Logo antes de um valor, o nome do item dele, com dois pontos ou com um "de":
 *  "Renda: 400,00 €", "a renda mensal é de 400,00 €", "Provisão para consumos
 *  de 50,00 €". Não um "a título de renda, 50,00 €", que numa lista ("400,00 €,
 *  a título de renda, 50,00 €, a título de provisão") é do valor de antes. */
const ITEM_ANTES = new RegExp(
  "(?<!(?:t[ií]tulo|relativ[oa]s?|referentes?)\\s+(?:de|d[oa]|[aà]|ao)\\s+)"
    + "\\b(?:renda|provis[aã]o|taxa de servi[cç]os|cau[cç][aã]o)\\b(?:\\s+(?:mensal|habitacional|para consumos|de consumos))?"
    + "\\s*(?::|(?:[eé]\\s+)?(?:de|no valor de|no montante de))\\s*$",
  "i",
);

const semParenteses = (troco: string) => troco.replace(/\([^)]{0,200}\)/g, " ").replace(QUANTAS_RENDAS, " ");

/** O valor logo antes de uma frase, a menos de `ate` caracteres dela e na
 *  mesma frase: "50,00€ a título de Provisão". O último antes da frase, e só se
 *  o que fica entre os dois, sem os parênteses, não acaba a frase nem nomeia
 *  outro item, nem é `recusar`. Quando o que fica entre os dois acaba numa
 *  vírgula ou num "e" (`ABRE_OUTRO`), a frase pode abrir outro item, e o valor
 *  de antes ser do anterior: não fica quando é logo a seguir ao nome de um item
 *  ("Renda: 400,00 €, a título de provisão, 50,00 €"), nem quando a frase tem o
 *  seu valor logo depois, que não é de outro item ("A renda é de 400,00 €,
 *  acrescida, a título de provisão, de 50,00 €"). Dá-se então `undefined`, para
 *  o `valorDepois` da mesma frase o ler. */
function valorAntes(texto: string, frase: RegExp, ate = 40, recusar?: RegExp): number | undefined {
  const m = frase.exec(texto);
  if (!m) return undefined;
  const desde = Math.max(0, m.index - ate - 25);
  const antes = valores(texto, desde, m.index);
  const ultimo = antes[antes.length - 1];
  if (!ultimo || m.index - ultimo.fim > ate) return undefined;
  /* Um valor que a quebra de linha partiu nos milhares ("1\n040,00 €"), entre o
     último que se leu e a frase, não se lê, e é ele o mais perto da frase: o de
     antes é de outro item ("520,00 €, acrescido de 1 040,00 € a título de
     caução"), e o campo fica por ler. */
  if (texto.slice(ultimo.fim, m.index).includes(MARCA_DA_QUEBRA)) return undefined;
  const meio = semParenteses(texto.slice(ultimo.fim, m.index));
  if (FIM_DE_FRASE.test(meio) || OUTRO_ITEM.test(meio) || recusar?.test(meio)) return undefined;
  if (ABRE_OUTRO.test(meio)) {
    if (ITEM_ANTES.test(texto.slice(Math.max(0, ultimo.inicio - 60), ultimo.inicio))) return undefined;
    const depois = valorAseguir(texto, m.index + m[0].length, ate);
    if (depois && !OUTRO_ITEM.test(semParenteses(depois.meio)) && !ITEM_A_SEGUIR.test(texto.slice(depois.fim, depois.fim + 120))) {
      return undefined;
    }
  }
  return ultimo.valor;
}

/** Logo a seguir ao valor da renda, que é por ano: "9 600,00 € por ano",
 *  "anuais", "ao ano". A renda que se lê é a do mês. */
const POR_ANO = /^\s*(?:\([^)]{0,80}\)\s*)?,?\s*(?:por ano|ao ano|anuais|anual(?:mente)?|\/\s?ano)\b/i;

const primeiro = <T>(...lidos: (T | undefined)[]) => lidos.find((x) => x !== undefined);

/** A "quantia mensal de" que é a renda: com a palavra logo a seguir ao valor
 *  ("a quantia mensal de 400,00 € (quatrocentos euros), a título de renda", "de
 *  renda", "como renda"), ou com a renda a dizer que é ela ("A renda é fixada
 *  na quantia mensal de", "A renda corresponde à quantia mensal de"). Cada
 *  pedaço do que vem a seguir ao valor apanha coisas diferentes, e o número
 *  e o parêntese têm um tamanho máximo: uma procura que falha não volta atrás
 *  por caminhos repetidos, que num texto mal extraído ("0,5,5,5,…", ou muitos
 *  parênteses por fechar) faziam esperar horas. */
const QUANTIA_MENSAL_DA_RENDA = new RegExp(
  "(?<!(?:primeira|[uú]ltima|1\\.?[ªa])\\s)\\brenda(?: mensal)?"
    + "(?: (?:[eé]|ser[aá]|fica|corresponde|equivale|fixada|estipulada|acordada|convencionada|definida)){1,2}"
    + " (?:[aà]|na|em) quantia mensal de"
    + "|quantia mensal de(?=\\s?(?:€\\s?)?\\d[\\d .,]{0,20}(?:€|euros?\\b|eur\\b\\.?)?\\s?(?:\\([^)]{0,80}\\)\\s?)?,?\\s?"
    + "(?:a t[ií]tulo de |de |como )?rendas?\\b)",
  "i",
);

/* --- As partes ------------------------------------------------------------------------ */

const ARRENDATARIOS = /SEGUND[OA]S?\s*\(\s*Arrendat[aá]ri[oa]s?\s*\)\s*:?/i;
const FIM_DAS_PARTES = /É livremente|O locado é gerido|CL[AÁ]USULAS|Entre (?:os|as) outorgantes|celebram (?:o|entre si)/i;
/** O começo de outra parte depois dos arrendatários, que não é titular: um
 *  fiador ("TERCEIRO (Fiador):", "FIADOR:"), outro interveniente. Sem `i`: um
 *  "terceiros" em minúsculas a meio do parágrafo de um arrendatário não corta. */
const OUTRA_PARTE = /\b(?:TERCEIR[OA]S?|Terceir[oa]s?)\b(?:\s+(?:OUTORGANTES?|Outorgantes?))?\s*[(:]|\(\s*Fiador|\b(?:FIADOR(?:A|ES|AS)?|Fiador(?:a|es|as)?)\s*[(:]|\bINTERVENIENTES?\b/;
/** Um fiador, quando vem sem cabeçalho ("e, como fiador e principal pagador,
 *  …", "que se constitui fiador", "(fiadora)"). */
const FIADOR = /\bfiador(?:a|es|as)?\b|\bprincipa(?:l|is) pagador(?:a|es|as)?\b|\bfian[cç]a\b/gi;
/** Logo antes da palavra, o que diz que o fiador não há: "dispensando fiador",
 *  "sem fiador", "não há lugar a fiança". */
const NAO_HA_FIADOR = /(?:\bsem|\bdispens\w*|\bn[aã]o\s+(?:h[aá]|haver[aá]|existe|se exige|exige|tem)|\bnenhum|\bisent\w*|\bprescind\w*)\s+(?:de\s+|lugar\s+a\s+)?(?:qualquer\s+|um\s+|uma\s+|o\s+|a\s+|presta[cç][aã]o\s+de\s+)?$/i;

/** Se o texto fala de um fiador que intervém, e não só de um que não há. */
function falaDeFiador(texto: string): boolean {
  for (const m of texto.matchAll(FIADOR)) {
    if (!NAO_HA_FIADOR.test(texto.slice(Math.max(0, m.index - 40), m.index))) return true;
  }
  return false;
}
const AVISO_DO_FIADOR = "O contrato tem um fiador ou outro interveniente além do senhorio e dos arrendatários, que não "
  + "entra como titular: confirme os titulares no passo deles.";
/** O que acaba o parágrafo de cada arrendatário. */
const FIM_DE_CADA = /,?\s*(?:adiante|doravante)\s+designad[oa]s?\s+(?:como|por)\s+(?:"|“)?(?:Segund[oa]\s+Outorgante|Arrendat[aá]ri[oa])s?(?:"|”)?\.?|,?\s*que intervém como (?:Segund[oa]\s+Outorgante|Arrendat[aá]ri[oa])s?\.?/gi;

const NIF = /(?:\bNIF\b|contribuinte(?:\s+fiscal)?|n[uú]mero de identifica[cç][aã]o fiscal)\s*(?:n\.?\s?[ºo°]\.?|n[uú]mero)?\s*:?\s*(\d[\d .]{7,12}\d)/i;
const DOCUMENTO = /(?:detentor|titular|portador)a?\s+d[oae]s?\s+(cart[aã]o de cidad[aã]o|passaporte|t[ií]tulo de resid[eê]ncia|autoriza[cç][aã]o de resid[eê]ncia|cart[aã]o de residente)\s*(?:n\.?\s?[ºo°]\.?|n[uú]mero)?\s*:?\s*([A-Z0-9][A-Z0-9 ]{3,20}?)(?=\s*(?:,|;|\.\s|\bv[aá]lid|\bNIF\b|\bcom\b|\bemitid|\be\b|$))/i;

function tipoDoDocumento(escrito: string): DocumentoDeIdentificacao["tipo"] | undefined {
  const t = semAcentosNoSitio(escrito);
  if (t.startsWith("cartao de cidadao")) return TIPOS_DE_DOCUMENTO[0];
  if (t.startsWith("passaporte")) return TIPOS_DE_DOCUMENTO[1];
  if (t.startsWith("titulo de residencia") || t.startsWith("autorizacao de residencia") || t.startsWith("cartao de residente")) {
    return TIPOS_DE_DOCUMENTO[2];
  }
  return undefined;
}

/** O estado civil do parágrafo de um titular: um dos da lista, o mais comprido
 *  que lá está ("separado judicialmente…" antes de "separado"); ou o que se
 *  escreveu, quando não diz o género ("solteiro/a"). */
function estadoCivil(paragrafo: string): Pick<TitularLido, "estadoCivil" | "estadoCivilPorEscolher"> {
  const t = semAcentosNoSitio(paragrafo);
  const duplo = /\b(solteir|casad|divorciad|viuv)[oa]\s?\/\s?[oa]\b/.exec(t);
  if (duplo) return { estadoCivilPorEscolher: paragrafo.slice(duplo.index, duplo.index + duplo[0].length) };
  const achado = estadosCivisPeloComprimento().find(({ expressao }) => expressao.test(t));
  return achado ? { estadoCivil: achado.estado } : {};
}

/** Os `ESTADOS_CIVIS`, do mais comprido para o mais curto, cada um com a sua
 *  expressão, feitas uma vez só (na primeira leitura) e não uma por parágrafo. */
let estadosCivis: { estado: string; expressao: RegExp }[] | undefined;
function estadosCivisPeloComprimento() {
  estadosCivis ??= [...ESTADOS_CIVIS]
    .sort((a, b) => b.length - a.length)
    .map((estado) => ({ estado, expressao: new RegExp(`\\b${semAcentosNoSitio(estado)}\\b`) }));
  return estadosCivis;
}

/** As palavras de um nome que se escrevem em minúsculas. */
/** A palavra que abre o título de uma cláusula ou de uma parte do contrato, à
 *  cabeça do que seria um nome. */
const TITULO_DE_SECCAO = /^(?:CL[AÁ]USULA|Cl[aá]usula|ARTIGO|Artigo|CAP[IÍ]TULO|Cap[ií]tulo|ANEXO|Anexo|SEC[CÇ][AÃ]O|Sec[cç][aã]o|T[IÍ]TULO|T[ií]tulo|CONSIDERANDOS?|Considerandos?)(?![\p{L}\p{M}])/u;
const PARTICULAS_DO_NOME = new Set(["de", "da", "do", "das", "dos", "e", "del", "della", "di", "du", "van", "von", "der", "den", "la", "le", "y"]);

/** O nome é o princípio do parágrafo, até à primeira coisa que já não é o nome:
 *  sem o rótulo ("Nome: Ana Maria Costa"), e até à vírgula, ao ponto e vírgula
 *  ou ao parêntese ("Ana Maria Costa (doravante "Arrendatária")"). Cada palavra
 *  começa por maiúscula, menos as partículas: uma frase que ficou no bloco das
 *  partes ("Acordam entre si o presente contrato…") não passa por um nome. */
function nomeDoParagrafo(paragrafo: string): string | undefined {
  const sem = paragrafo
    .replace(/^\s*(?:e\s+|;\s*|,\s*|\d+[.)]\s*|[a-z]\)\s*)/i, "")
    .replace(/^\s*nome(?:\s+completo)?\s*:\s*/i, "");
  const corte = /,|;|\(|\s+(?:detentor|titular|portador|natural|nascid|com o NIF|NIF|contribuinte|solteir|casad|divorciad|vi[uú]v|separad|maior|residente|de nacionalidade)/i.exec(sem);
  const nome = (corte ? sem.slice(0, corte.index) : sem).replace(/\s+/g, " ").trim();
  const palavras = nome.split(" ");
  /* Um nome tem pelo menos duas palavras, e letras. */
  if (!(palavras.length >= 2 && nome.length <= 120 && /\p{L}/u.test(nome) && !/\d/.test(nome))) return undefined;
  /* O título de uma cláusula que vem logo a seguir ao último arrendatário
     ("Cláusula Segunda (Prazo)", "Artigo Primeiro") não é outro titular. */
  if (TITULO_DE_SECCAO.test(nome)) return undefined;
  return palavras.every((p) => PARTICULAS_DO_NOME.has(p) || /^(?:d['’])?\p{Lu}/u.test(p)) ? nome : undefined;
}

/** Os rótulos de um NIF, que também se escrevem no plural ("contribuintes
 *  fiscais n.º 212345673 e 223456789"). */
const ROTULO_DO_NIF = /(?:\bNIFs?\b|contribuintes?(?:\s+fisca(?:l|is))?|n[uú]meros? de identifica[cç][aã]o fiscal)\s*(?:n\.?\s?[ºo°]s?\.?|n[uú]meros?|respe(?:c)?tivamente)?\s*:?\s*/gi;

/** Os NIF que um parágrafo escreve: os números de nove algarismos logo a seguir
 *  a um rótulo, também numa lista ("212345673 e 223456789"). Só a seguir a um
 *  rótulo, que o número de um título de residência também pode ter nove. */
function nifsDoParagrafo(paragrafo: string): Set<string> {
  const nifs = new Set<string>();
  for (const m of paragrafo.matchAll(ROTULO_DO_NIF)) {
    const resto = paragrafo.slice(m.index + m[0].length, m.index + m[0].length + 80);
    const lista = /^\d[\d .]{7,12}\d(?:\s*(?:,|;|e)\s*(?:o\s+)?(?:NIF\s*|n\.?\s?[ºo°]\.?\s*)?\d[\d .]{7,12}\d)*/i.exec(resto);
    for (const n of lista?.[0].match(/\d[\d .]{7,12}\d/g) ?? []) {
      const so = n.replace(/\D/g, "");
      if (so.length === 9) nifs.add(so);
    }
  }
  return nifs;
}

/** As palavras de um parágrafo que fala de mais de uma pessoa: o plural do
 *  estado civil e do resto da identificação, e "X e mulher Y". */
const PLURAL = /\b(?:casad[oa]s|solteir[oa]s|divorciad[oa]s|vi[uú]v[oa]s|separad[oa]s|contribuintes|residentes|domiciliad[oa]s|portador(?:es|as)|detentor(?:es|as)|naturais|nascid[oa]s|ambos|ambas|e\s+(?:sua\s+)?(?:mulher|marido|esposa|esposo|c[oô]njuge))\b/i;

/** Se o parágrafo de um arrendatário escreve duas pessoas ("João Pedro Silva e
 *  Maria Santos Silva, casados entre si, contribuintes fiscais n.º … e …"):
 *  dois NIF, ou as palavras no plural. Não se parte em " e " seguido de
 *  maiúscula, que há apelidos assim ("Gonçalves e Fonseca"). O "que intervêm em
 *  conjunto como Arrendatários" do fim do último parágrafo não conta. */
function temMaisDeUm(paragrafo: string): boolean {
  const corpo = paragrafo.replace(/,?\s*que interv[eêé]m\b[\s\S]*$/i, "");
  return nifsDoParagrafo(corpo).size >= 2 || PLURAL.test(corpo);
}

/** Um número de telefone: o indicativo, também entre parênteses ("(+44) 7911
 *  123456"), e os algarismos com um espaço, um ponto ou um hífen entre eles, e
 *  nunca mais do que um: " - " ou " / " separam dois números, que não se juntam
 *  num. */
const NUMERO_DE_TELEFONE = "(?:\\(\\s?(?:\\+|00)\\d{1,4}\\s?\\)\\s?|\\+|00)?\\d(?:[ .-]?\\d){7,16}";
/** O telefone que o parágrafo de um titular escreve, depois de um rótulo. */
const TELEFONE_DO_PARAGRAFO = new RegExp(`\\b(?:telefone|telem[oó]vel|tlm|tel)\\b\\.?\\s*(?:n\\.?\\s?[ºo°]\\.?)?\\s*:?\\s*(${NUMERO_DE_TELEFONE})`, "i");

/** Um número português tem nove algarismos; com o indicativo, de nove a
 *  quinze. Outra conta é um número partido, ou dois juntos. */
function telefoneValido(escrito: string): boolean {
  const algarismos = escrito.replace(/\D/g, "").length;
  return /^\(?\s?(?:\+|00)/.test(escrito) ? algarismos >= 9 && algarismos <= 15 : algarismos === 9;
}

/** Num parágrafo de um arrendatário, a menção de quem fala por ele (um
 *  procurador, um representante, a mãe "que o representa"): um contacto
 *  escrito depois dela pode ser dessa pessoa. */
const QUEM_O_REPRESENTA = /\b(?:representa|procurad|mandat[aá]ri|tutor|curador|na pessoa d[eoa]\b|aos cuidados d)/i;
/** O rótulo logo antes de um email ("com o email", "endereço eletrónico:"). */
const ROTULO_ANTES_DO_EMAIL = /(?:\be-?mail|endere[cç]o(?: de)?(?: correio)? (?:electr|eletr)[oó]nico|correio (?:electr|eletr)[oó]nico)\s*:?\s*$/i;

/** O titular de um parágrafo, e o que se sabe do email e do telefone que lá
 *  estão, para o `lerContrato` decidir entre eles e os do bloco de contactos. */
type TitularDoParagrafo = {
  titular: TitularLido;
  /** O email vem logo a seguir a um rótulo, e antes de qualquer menção de quem
   *  representa o titular: é dele. */
  emailComRotulo: boolean;
  /** O email ou o telefone vêm depois de uma menção de quem o representa. */
  emailDeOutro: boolean;
  telefoneDeOutro: boolean;
};

function titularDoParagrafo(paragrafo: string, fora: ReadonlySet<string>): TitularDoParagrafo {
  /* A identificação do titular lê-se só até à menção de quem o representa: o
     NIF, o estado civil, o documento, a naturalidade e o nascimento que vêm
     depois dela ("neste ato representado por sua mãe, Mary Ann Smith,
     divorciada, contribuinte n.º …") são dessa pessoa. */
  const representante = QUEM_O_REPRESENTA.exec(paragrafo)?.index ?? Infinity;
  const proprio = paragrafo.slice(0, representante);
  const t: TitularLido = { ...estadoCivil(proprio) };
  const nome = nomeDoParagrafo(paragrafo);
  if (nome) t.nome = nome;
  const nif = NIF.exec(proprio)?.[1].replace(/\D/g, "");
  if (nif && nif.length === 9) t.nif = nif;
  /* O email e o telefone que o parágrafo do titular escreve. Se são dele, e se
     passam à frente dos do bloco de contactos, decide-o o `lerContrato`. */
  const email = [...paragrafo.matchAll(EMAIL)].find((e) => !fora.has(e[0].toLowerCase()));
  let emailComRotulo = false;
  let emailDeOutro = false;
  if (email) {
    t.email = email[0].toLowerCase();
    emailDeOutro = email.index > representante;
    emailComRotulo = !emailDeOutro && ROTULO_ANTES_DO_EMAIL.test(paragrafo.slice(Math.max(0, email.index - 50), email.index));
  }
  const telefone = TELEFONE_DO_PARAGRAFO.exec(paragrafo);
  let telefoneDeOutro = false;
  if (telefone && telefoneValido(telefone[1])) {
    t.telemovel = telefoneArrumado(telefone[1]);
    telefoneDeOutro = telefone.index > representante;
  }
  const doc = DOCUMENTO.exec(proprio);
  if (doc) {
    const tipo = tipoDoDocumento(doc[1]);
    const numero = doc[2].trim();
    const validade = dataDepois(proprio.slice(doc.index), /v[aá]lid[oa] at[eé]/i, 5);
    if (tipo) t.documento = { tipo, numero, ...(validade ? { validade } : {}) };
  }
  const natural = /natural (?:de|da|do)\s+([^,;]{2,60}?)(?=,|;| com | titular| detentor| nascid)/i.exec(proprio);
  if (natural) t.naturalidade = natural[1].trim();
  const nascimento = dataDepois(proprio, /(?:data de nascimento(?: em| a)?|nascid[oa] (?:em|a))/i, 5);
  if (nascimento) t.dataNascimento = nascimento;
  return { titular: t, emailComRotulo, emailDeOutro, telefoneDeOutro };
}

/** Até onde se procura o fim das partes, depois de "SEGUNDO (Arrendatário)":
 *  chega para dez arrendatários e os fiadores. Sem o fim aqui dentro, o bloco é
 *  de 1 500 caracteres, como sem fim nenhum. */
const TECTO_DAS_PARTES = 10000;
/** Acima de tantos titulares, o bloco das partes não se lê: um contrato com mais
 *  é raro, e um texto que os desse era um bloco mal lido, com centenas de
 *  titulares que a folha desenhava um a um. */
const MAXIMO_DE_TITULARES_LIDOS = 10;
const AVISO_DE_MUITOS = `O bloco dos arrendatários parece ter mais de ${MAXIMO_DE_TITULARES_LIDOS} pessoas: os dados `
  + "deles não se leram, para não se ler mal o bloco. Escreva cada um no passo dos titulares.";

/** Onde acaba a primeira frase de um texto: nos dois pontos, ou num ponto
 *  seguido de maiúscula que não seja de uma abreviatura ("Rua Dr. António", "Av.
 *  Eng. Duarte Pacheco"). */
function fimDaPrimeiraFrase(texto: string): number {
  for (const m of texto.matchAll(/:\s|\.\s+(?=\p{Lu})/gu)) {
    if (m[0][0] === "." && acabaAbreviatura(texto, m.index)) continue;
    return m.index;
  }
  return texto.length;
}

/** Os parágrafos dos arrendatários: o bloco entre "SEGUNDO (Arrendatário)" e o
 *  começo das cláusulas, ou de outra parte (um fiador), partido onde cada um
 *  acaba ("adiante designado como Arrendatário"). Um fiador não é titular, e um
 *  parágrafo que escreve duas pessoas não se lê: as duas ficavam num titular
 *  só. Os dois dizem-se nos avisos. Com mais de `MAXIMO_DE_TITULARES_LIDOS`, não
 *  se lê nenhum. */
function titularesDasPartes(texto: string, fora: ReadonlySet<string>): { titulares: TitularDoParagrafo[]; avisos: string[] } {
  const avisos: string[] = [];
  const avisarDoFiador = () => {
    if (!avisos.includes(AVISO_DO_FIADOR)) avisos.push(AVISO_DO_FIADOR);
  };
  const inicio = ARRENDATARIOS.exec(texto);
  if (!inicio) return { titulares: [], avisos };
  const depois = texto.slice(inicio.index + inicio[0].length, inicio.index + inicio[0].length + TECTO_DAS_PARTES);
  const fim = FIM_DAS_PARTES.exec(depois);
  let bloco = fim ? depois.slice(0, fim.index) : depois.slice(0, 1500);
  const outra = OUTRA_PARTE.exec(bloco);
  if (outra) {
    bloco = bloco.slice(0, outra.index);
    avisarDoFiador();
  }
  /* Cada um acaba em "adiante designado como Arrendatário" (os modelos de
     quarto) ou em "; e" antes do seguinte (os de casa inteira, que dizem
     "que intervêm como Arrendatários" só no fim). */
  const pedacos = bloco.split(FIM_DE_CADA);
  /* O que vem depois do último "adiante designado como Arrendatário" acaba no
     fim da primeira frase, e só é de um arrendatário com o nome dele à cabeça: um
     fecho das partes que a leitura não conhece ("Acordam entre si, dispensando
     fiador, o presente contrato…, que se rege pelos artigos seguintes:") trazia as
     cláusulas, e com elas o NIF do senhorio, um fiador que não há, um plural que
     não é de ninguém. Pode ser um fiador sem cabeçalho ("e, como fiadores e
     principais pagadores, Carlos …; e Maria …"): sai inteiro, com o aviso, sem
     se partir em "; e", que deixava o segundo fiador sem a palavra e o passava a
     titular. Quando a frase começa por um nome, o fiador procura-se no pedaço
     todo, que a frase pode acabar antes da palavra num ponto que a leitura não
     conhece ("residente na Rua Visc. de …, que se constitui fiador"). */
  if (pedacos.length > 1) {
    const ultimo = pedacos[pedacos.length - 1];
    const frase = ultimo.slice(0, fimDaPrimeiraFrase(ultimo));
    const comNome = nomeDoParagrafo(frase) !== undefined;
    if (falaDeFiador(frase) || (comNome && falaDeFiador(ultimo))) {
      avisarDoFiador();
      pedacos[pedacos.length - 1] = "";
    } else {
      pedacos[pedacos.length - 1] = comNome ? frase : "";
    }
  }
  const titulares: TitularDoParagrafo[] = [];
  /* Os que se leram: os titulares e os parágrafos de mais de um. */
  let lidos = 0;
  for (const pedaco of pedacos) {
    for (const bruto of pedaco.split(/;\s*e\s+(?=\p{Lu})/u)) {
      const p = bruto.trim();
      if (p.length <= 5) continue;
      /* Um fiador, e o que vem a seguir a ele no mesmo pedaço ("Carlos …, como
         fiador; e Maria …"), que é outro fiador ou não se sabe de quem é. */
      if (falaDeFiador(p)) {
        avisarDoFiador();
        break;
      }
      if (++lidos > MAXIMO_DE_TITULARES_LIDOS) {
        return { titulares: [], avisos: [...avisos.filter((a) => a === AVISO_DO_FIADOR), AVISO_DE_MUITOS] };
      }
      if (temMaisDeUm(p)) {
        const quem = p.replace(/^\s*(?:e\s+|[;,]\s*)/i, "").split(/[,;]/)[0].trim().slice(0, 80);
        avisos.push(`O contrato escreve mais de um arrendatário no mesmo parágrafo ("${quem}"): os dados deles não se `
          + "leram, para não juntar duas pessoas num titular. Escreva cada um no passo dos titulares.");
        continue;
      }
      const t = titularDoParagrafo(p, fora);
      if (t.titular.nome || t.titular.nif) titulares.push(t);
      else lidos--;
    }
  }
  return { titulares, avisos };
}

/* --- Os contactos ---------------------------------------------------------------------- */

/** Um email. Só começa onde começa a parte de antes da arroba, e não a meio
 *  dela: começar em cada letra de uma palavra comprida sem arroba fazia a procura
 *  crescer com o quadrado do tamanho dela. Dá os mesmos emails. */
const EMAIL = /(?<![A-Z0-9._%+-])[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
/** Um telefone do bloco de contactos, como o do parágrafo (`NUMERO_DE_TELEFONE`):
 *  " - " ou " / " separam dois números, que não se juntam num. */
const TELEFONE = new RegExp(NUMERO_DE_TELEFONE);

/** Um indicativo entre parênteses, "(+44)" ou "(0044)". */
const INDICATIVO_ENTRE_PARENTESES = /\(\s*((?:\+|00)\d{1,4})\s*\)/g;

/** "912345678" → "912 345 678"; "+351912345678" → "+351 912 345 678"; o resto
 *  como se escreveu, com o indicativo fora dos parênteses ("(+44) 7911 123456"
 *  → "+44 7911 123456"). */
function telefoneArrumado(escrito: string): string {
  const so = escrito.replace(/[\s().-]/g, "");
  const pt = /^(?:\+351|00351)?([239]\d{8})$/.exec(so);
  if (pt) {
    const n = pt[1];
    const grupos = `${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}`;
    return so.startsWith("+") || so.startsWith("00") ? `+351 ${grupos}` : grupos;
  }
  return escrito.replace(INDICATIVO_ENTRE_PARENTESES, "$1 ").replace(/\s+/g, " ").trim();
}

/** O fim do bloco de contactos dos arrendatários: a cláusula seguinte ("16.6.",
 *  "16. CLÁUSULA"), um traço de separação, ou o cabeçalho de outra parte
 *  ("SENHORIO:", "em representação do SENHORIO:", "Fiador:"): sem ele, um
 *  arrendatário sem telefone ficava com o do senhorio, escrito a seguir. */
const FIM_DO_BLOCO = /\s\d{1,2}\.\d{1,2}\.?\s|\s\d{1,2}\.\s+CL[AÁ]USULA|CL[AÁ]USULA|---|\b(?:senhori[oa]s?|fiador(?:a|es|as)?|gestora?|propriet[aá]ri[oa]s?|primeir[oa] outorgante)\b[^:.;]{0,30}:/i;
/** Um "Arrendatário:" que é o rótulo de uma assinatura, e não o cabeçalho dos
 *  contactos: "O Arrendatário: ________", "Pelo Arrendatário:". O que vem a
 *  seguir pode ser o rodapé de outra entidade, com o email e o telefone dela. */
const ANTES_DO_ROTULO_DA_ASSINATURA = /(?:^|[\s.(])(?:O|A|Os|As|OS|AS|Pel[oa]s?|PEL[OA]S?)\s+$/;
const LINHA_DA_ASSINATURA = /^\s*(?:_{3,}|\.{5,})/;
/** Antes de um cabeçalho dos contactos sem rótulos, a cláusula das comunicações:
 *  só aí os emails soltos do bloco são os dos arrendatários. */
const CLAUSULA_DAS_COMUNICACOES = /comunica[cç]|notifica[cç]|\bcanais\b|\bcontactos\b|endere[cç]os?\b|correio electr|correio eletr|domic[ií]lio convencionado/i;
/** O fim de uma linha do bloco: a alínea seguinte, uma marca de lista ou o
 *  rótulo do outro contacto. */
const FIM_DA_LINHA = /\s[a-z]\)\s|[●•▪]|\b(?:e-?mail|correio electr[oó]nico|correio eletr[oó]nico|telefones?|telem[oó]ve(?:l|is)|tlm)\s*:/i;
/** Os rótulos, e não o começo de um endereço ("email.ana@…", "tel@…"). */
const ROTULO_DO_EMAIL = /\b(?:e-?mails?|correio electr[oó]nico|correio eletr[oó]nico)\b(?![@.\w-])\s*:?/i;
const ROTULO_DO_TELEFONE = /\b(?:telefones?|telem[oó]ve(?:l|is)|tlm|tel)\b(?![@\w-])\.?\s*:?/i;

/** O que se escreve depois de um rótulo do bloco, até ao fim da linha. */
function linhaDoRotulo(bloco: string, rotulo: RegExp): string | undefined {
  const r = rotulo.exec(bloco);
  if (!r) return undefined;
  const depois = bloco.slice(r.index + r[0].length);
  const fim = FIM_DA_LINHA.exec(depois);
  return fim ? depois.slice(0, fim.index) : depois;
}

/** Os pedaços de uma linha de contactos, um por arrendatário e pela ordem, com
 *  os vazios: "x@a.pt e/ou y@b.pt" dá dois, e " e/ou y@b.pt", com o do primeiro
 *  em branco, também dá dois, o primeiro vazio. Tirar os vazios passava o
 *  contacto do 2.º titular para o 1.º. Os parênteses saem antes, que um
 *  "(WhatsApp)" não é outro pedaço, menos os de um indicativo, que é parte do
 *  número: "(+44) 7911 123456" dá "+44 7911 123456", e não um número que não
 *  se marca de Portugal. */
function pedacosDaLinha(linha: string): string[] {
  const limpa = linha
    .replace(INDICATIVO_ENTRE_PARENTESES, " $1 ")
    .replace(/\([^)]*\)/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[;.,]+$/, "")
    .trim();
  return ` ${limpa} `.split(/\s(?:e\s?\/\s?ou|e|ou|\/)\s|[;,]/i).map((p) => p.trim());
}

/** Os emails e os telefones dos arrendatários, um por titular e pela ordem: os
 *  do bloco de contactos deles ("ARRENDATÁRIO/S: a) E-mail: …; b) Telefone:
 *  …"), com "" no lugar de um em branco. Sem esse bloco, nada: os emails que o
 *  contrato escreve noutros sítios podem ser do senhorio, e não se dão pela
 *  ordem.
 *
 *  O bloco é o de um cabeçalho "Arrendatário:" que não é o rótulo de uma
 *  assinatura, e o com rótulos ("E-mail:", "Telefone:") passa à frente do sem
 *  eles. Sem o rótulo do email, os emails soltos do bloco só contam na cláusula
 *  das comunicações ("Arrendatário: ana@…. Senhorio: …"): noutro sítio podem
 *  ser de quem quer que o contrato escreva a seguir. */
function contactosDosArrendatarios(texto: string, fora: ReadonlySet<string>): { emails: string[]; telefones: string[] } {
  const emailDe = (pedaco: string) => {
    const e = pedaco.match(EMAIL)?.[0]?.toLowerCase();
    return e && !fora.has(e) ? e : "";
  };
  /* Só os últimos `VEZES_DE_CADA_FRASE`, que se lêem do fim para o princípio: um
     texto com o cabeçalho repetido milhares de vezes lia-os todos. O bloco dos
     contactos é dos últimos do texto. */
  const cabecalhos: RegExpExecArray[] = [];
  for (const c of texto.matchAll(/Arrendat[aá]ri[oa]s?(?:\s?\/\s?[oa]?s)?\s*:/gi)) {
    cabecalhos.push(c);
    if (cabecalhos.length > 2 * VEZES_DE_CADA_FRASE) cabecalhos.splice(0, VEZES_DE_CADA_FRASE);
  }
  let semRotulos: { emails: string[]; telefones: string[] } | undefined;
  for (const c of cabecalhos.slice(-VEZES_DE_CADA_FRASE).reverse()) {
    const depois = c.index + c[0].length;
    if (ANTES_DO_ROTULO_DA_ASSINATURA.test(texto.slice(Math.max(0, c.index - 12), c.index))) continue;
    const janela = texto.slice(depois, depois + 400);
    if (LINHA_DA_ASSINATURA.test(janela)) continue;
    const fim = FIM_DO_BLOCO.exec(janela);
    const bloco = fim ? janela.slice(0, fim.index) : janela;
    const linhaDosEmails = linhaDoRotulo(bloco, ROTULO_DO_EMAIL);
    const linhaDosTelefones = linhaDoRotulo(bloco, ROTULO_DO_TELEFONE);
    const comRotulos = linhaDosEmails !== undefined || linhaDosTelefones !== undefined;
    const nasComunicacoes = CLAUSULA_DAS_COMUNICACOES.test(texto.slice(Math.max(0, c.index - 300), c.index));
    if (!comRotulos && (semRotulos || !nasComunicacoes)) continue;
    /* Sem o rótulo, os emails do bloco, cada um um pedaço. */
    const emails = linhaDosEmails !== undefined
      ? pedacosDaLinha(linhaDosEmails).map(emailDe)
      : nasComunicacoes ? (bloco.match(EMAIL) ?? []).map(emailDe).filter((e) => e) : [];
    if (!emails.some((e) => e)) continue;
    /* Os telefones depois do rótulo, até ao fim da linha, um por pedaço
       ("911 111 111 e/ou 912 222 222"), para não se colar a um o número de uma
       cláusula ("16."). */
    const telefones = linhaDosTelefones === undefined ? [] : pedacosDaLinha(linhaDosTelefones).map((pedaco) => {
      const t = TELEFONE.exec(pedaco)?.[0] ?? "";
      return t && telefoneValido(t) ? telefoneArrumado(t) : "";
    });
    if (comRotulos) return { emails, telefones };
    semRotulos = { emails, telefones };
  }
  return semRotulos ?? { emails: [], telefones: [] };
}

/* --- O contrato ------------------------------------------------------------------------- */

/** As linhas que são só o rodapé de uma página: o número dela ("2"), "Página 2
 *  de 12", "Pág. 2", "2/12". O pdf.js põe-nas no fim do texto de cada página, e,
 *  com as quebras de linha feitas espaços, colavam-se ao valor ou ao telefone que
 *  abre a página seguinte ("2" e "350,00€" davam 2 350,00 €). Tiram-se antes de
 *  arrumar o texto, enquanto as quebras de linha ainda lá estão. */
const RODAPE = /^[ \t\f\v]*(?:P[aá]g(?:ina|\.)?[ \t]*\d{1,3}(?:[ \t]*(?:de|\/)[ \t]*\d{1,3})?|\d{1,3}(?:[ \t]*\/[ \t]*\d{1,3})?|[-–—][ \t]*\d{1,3}[ \t]*[-–—])[ \t\f\v]*$/gim;
/** O número da página no fim de uma linha com mais texto, que o pdf.js dá num
 *  pedaço só: "Contrato de Arrendamento - Página 2 de 12", "Imobiliária Exemplo,
 *  Lda. · Pág. 3/12". Sai só o número; o resto da linha fica. Começa só no
 *  primeiro espaço antes dele (`(?<![ \t])`), para uma linha com muitos espaços
 *  seguidos não fazer a procura crescer com o quadrado deles. */
const PAGINA_NO_FIM_DA_LINHA = /(?<![ \t])[ \t]+(?:P[aá]g(?:ina|\.)?[ \t]*\d{1,3}(?:[ \t]*(?:de|\/)[ \t]*\d{1,3})?|\d{1,3}[ \t]*\/[ \t]*\d{1,3})[ \t]*$/gim;

/** A morada do locado: "imóvel/fração/prédio … sito em <morada>", até ao fim da
 *  frase ou a ", correspondente", ", descrito", …. */
const MORADA_DO_LOCADO = /(?:im[oó]vel|fra[cç][aã]o|pr[eé]dio)[^.]{0,80}?\bsit[oa] (?:em|na|no)\s+(.{5,160}?)(?=, (?:correspondente|descrit|inscrit|com a|freguesia)|\.(?:\s|$))/iy;
const PALAVRA_DO_LOCADO = /im[oó]vel|fra[cç][aã]o|pr[eé]dio/gi;

/** A primeira morada do locado, lida a partir de cada "imóvel", "fração" ou
 *  "prédio" das primeiras `VEZES_DE_CADA_FRASE`: lida de uma vez no texto
 *  inteiro, cada uma voltava a ler as moradas possíveis dos 80 caracteres
 *  seguintes, e um texto que as repetisse levava centenas de milissegundos. É a
 *  mesma morada, que a procura de uma vez só também começava numa delas. */
function moradaDoLocado(texto: string): string | undefined {
  let vezes = 0;
  for (const m of texto.matchAll(PALAVRA_DO_LOCADO)) {
    if (++vezes > VEZES_DE_CADA_FRASE) return undefined;
    MORADA_DO_LOCADO.lastIndex = m.index;
    const morada = MORADA_DO_LOCADO.exec(texto);
    if (morada) return morada[1].trim();
  }
  return undefined;
}

/** Lê o contrato. `excluir` são os emails que não são de arrendatários (o da
 *  gestora, os dos proprietários), para não se darem a um titular. */
export function lerContrato(textoDoPdf: string, excluir: readonly string[] = []): ContratoLido {
  /* Os valores lêem-se no texto com a marca das quebras de linha entre
     algarismos (`MARCA_DA_QUEBRA`); o resto, no mesmo texto com um espaço no
     lugar dela. */
  const semRodapes = textoDoPdf.slice(0, MAXIMO_DO_TEXTO).replace(RODAPE, "").replace(PAGINA_NO_FIM_DA_LINHA, "");
  const tv = arrumarTexto(semRodapes.replace(QUEBRA_ANTES_DE_MILHARES, `$1${MARCA_DA_QUEBRA}`));
  const texto = tv.replaceAll(MARCA_DA_QUEBRA, " ");
  const t = semAcentosNoSitio(texto);
  const fora = new Set(excluir.map((e) => e.toLowerCase()));
  const lido: ContratoLido = { titulares: [], avisos: [] };

  /* O tipo: o título dos modelos de quarto diz "de quarto"; um contrato que dá
     de arrendamento "o quarto identificado como" é de um quarto. */
  const quarto = /quarto identificad[oa] (?:como|por) (.{1,40}?)(?=,| no im[oó]vel| sito|\.|;)/i.exec(texto);
  if (quarto) lido.quarto = quarto[1].trim();
  if (/fim habitacional de quarto|arrendamento de quarto/.test(t) || quarto) lido.tipo = "quarto";
  else if (/contrato de arrendamento/.test(t)) lido.tipo = "casa";

  /* A morada acaba no fim da frase, e não no primeiro ponto: o "1.º andar" e o
     "Esq." ficam, e o código postal que vem depois deles também, que é por ele
     que a casa se acha. */
  const morada = moradaDoLocado(texto);
  if (morada) lido.morada = morada;

  /* As datas: o início e o fim (`inicioEFim`); sem o fim, a duração. */
  const { inicio, fim } = inicioEFim(texto, t);
  if (inicio) lido.inicio = inicio;
  if (fim) lido.fim = fim;
  if (!fim) {
    const meses = duracaoEmMeses(texto);
    if (meses !== undefined) lido.duracaoMeses = meses;
  }

  /* A data em que se celebrou: a que está por cima das assinaturas
     ("Barreiro, 03 de Novembro de 2026" e os traços), ou "celebrado em". */
  const celebradoEm = diaDaCelebracao(texto);
  if (celebradoEm) lido.celebradoEm = celebradoEm;

  /* Os valores: a renda, a provisão, a taxa e a caução, pelas frases do 3.1 a
     3.4 dos modelos de quarto e do 3.1 e 3.5 dos de casa inteira, e pelas mais
     comuns de outros contratos. A "renda é de" vem antes da "quantia mensal",
     e esta só é a renda com a palavra logo a seguir ao valor ("a quantia mensal
     de 400,00 €, a título de renda") ou com a renda a dizer que é ela ("A renda
     é fixada na quantia mensal de"): pode ser a do condomínio, ou a da garagem
     ("Além da renda, paga a quantia mensal de 40,00 €", "… a quantia mensal de
     50,00 €, juntamente com a renda"). A "primeira" ou a "última" renda não é a
     renda mensal. Nem a renda que é por ano ("A renda é de 9 600,00 € por
     ano"). Os valores lêem-se no texto com a marca das quebras de linha
     (`tv`). */
  const renda = primeiro(
    valorAntes(tv, /a t[ií]tulo de renda habitacional/i, 40, POR_ANO),
    valorDepois(tv, /(?<!(?:primeira|[uú]ltima|1\.?[ªa])\s)\brenda mensal (?:[eé] de|de|no valor de|no montante de|ascende a)/i, 40, POR_ANO),
    valorDepois(tv, /(?<!(?:primeira|[uú]ltima|1\.?[ªa])\s)\brenda (?:[eé] de|no valor de|no montante de)\b/i, 40, POR_ANO),
    valorDepois(tv, QUANTIA_MENSAL_DA_RENDA, 40, POR_ANO),
  );
  if (renda !== undefined) lido.rendaHabitacional = renda;
  /* Na provisão, na taxa e na caução, primeiro o valor logo antes da frase
     ("acrescido de 450,00€ a título de caução", o 3.4 dos modelos de quarto;
     "400,00 € a título de renda, 50,00 € a título de provisão, 30,00 € a título
     de taxa"), e só depois o de a seguir a ela ("a título de caução, a quantia
     de 900,00 €"): com o de depois primeiro, numa lista ficava o valor do item
     seguinte. O de antes não atravessa o fim da frase nem o nome de outro item,
     nem é o de um item anterior sem nome (`valorAntes`), e é isso que impede o
     valor da frase anterior de passar à frente. */
  const provisao = primeiro(
    valorAntes(tv, /a t[ií]tulo de provis[aã]o/i),
    valorDepois(tv, /a t[ií]tulo de provis[aã]o/i),
    valorDepois(tv, /provis[aã]o (?:para encargos de consumo|de consumos)[^.]{0,40}?(?:de|no valor de)/i),
  );
  if (provisao !== undefined) lido.provisaoDeConsumos = provisao;
  const taxa = primeiro(
    valorAntes(tv, /relativ[oa]s? [aà] taxa de servi[cç]os/i),
    valorAntes(tv, /a t[ií]tulo de taxa de servi[cç]os/i),
    valorDepois(tv, /relativ[oa]s? [aà] taxa de servi[cç]os/i),
    valorDepois(tv, /a t[ií]tulo de taxa de servi[cç]os/i),
    valorDepois(tv, /taxa de servi[cç]os(?: e manuten[cç][aã]o)?[^.]{0,30}?(?:de|no valor de)/i),
  );
  if (taxa !== undefined) lido.taxaDeServicos = taxa;
  /* "A caução é de", com o acento: "a caução e a renda de setembro, 1 350,00 €"
     não é a caução. */
  const caucao = primeiro(
    valorAntes(tv, /a t[ií]tulo de cau[cç][aã]o/i),
    valorDepois(tv, /a t[ií]tulo de cau[cç][aã]o/i),
    valorDepois(tv, /a cau[cç][aã]o,? no valor de/i),
    valorDepois(tv, /cau[cç][aã]o (?:é |no |de |correspondente a )?(?:valor |montante )?(?:de )?/i, 30),
  );
  if (caucao !== undefined) lido.caucao = caucao;
  /* "O Arrendatário paga nesta data … acrescido de … a título de caução": o
     3.4 dos modelos de quarto. */
  if (/paga nesta data[^.]{0,400}a t[ií]tulo de cau[cç][aã]o/i.test(texto)) lido.caucaoNaAssinatura = true;

  if (renovaSozinho(texto)) lido.renovaAutomaticamente = true;

  /* Os titulares e os contactos deles, pela ordem do contrato. */
  const { titulares, avisos } = titularesDasPartes(texto, fora);
  lido.avisos.push(...avisos);
  const { emails, telefones } = contactosDosArrendatarios(texto, fora);
  /* Os do bloco vão pela ordem, e só quando há um pedaço por titular (em branco,
     se o contrato o deixou em branco): com outro número, não se sabe de quem é
     cada um. O bloco é o canal que o contrato convenciona, e o email do
     parágrafo só lhe passa à frente quando é do titular: com o rótulo antes ("com
     o email …"), ou porque o bloco também o dá a um arrendatário (e então era a
     ordem do bloco que podia estar trocada). Sem isso, fica só quando o bloco não
     dá nenhum a esse titular ("(contacto erasmus@…)"), e nunca o que vem depois
     de quem o representa ("representado por procurador com o email …"), que é
     desse. O telefone do parágrafo tem sempre rótulo e passa à frente, menos o
     que vem depois de quem o representa. */
  const pelaOrdem = (lista: string[]) => (lista.length === titulares.length ? lista : []);
  const comEmail = pelaOrdem(emails);
  const comTelefone = pelaOrdem(telefones);
  const emailsDoBloco = new Set(emails.filter((e) => e));
  const telefonesDoBloco = new Set(telefones.filter((e) => e));
  lido.titulares = titulares.map(({ titular, emailComRotulo, emailDeOutro, telefoneDeOutro }, i) => {
    const t: TitularLido = { ...titular };
    if (t.email && !emailComRotulo && !emailsDoBloco.has(t.email) && (emailDeOutro || comEmail[i])) delete t.email;
    if (t.telemovel && telefoneDeOutro && !telefonesDoBloco.has(t.telemovel)) delete t.telemovel;
    if (!t.email && comEmail[i]) t.email = comEmail[i];
    if (!t.telemovel && comTelefone[i]) t.telemovel = comTelefone[i];
    return t;
  });
  return lido;
}
