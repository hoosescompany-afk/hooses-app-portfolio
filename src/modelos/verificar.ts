import { BLOCOS, MARCAS, MARCAS_DO_CODIGO } from "../contratacao/documento";
import type { DefinicaoDeMarca } from "../contratacao/documento";
import { maximoDeTitulares } from "../dados/seed";
import { MARCA_DO_IMPOSTO_DO_SELO } from "../contratacao/impostoDoSelo";
import { LISTAS_DO_REGULAMENTO, MARCA_DA_FICHA, MARCAS_DO_REGULAMENTO } from "../contratacao/regulamento";
import type { MarcaNoTexto, ProblemaNoModelo } from "./estrutura";
import { errosDaEstrutura, marcasNoTexto, marcasPorFechar } from "./estrutura";
import type { DefinicaoDoLugar, LugarDoModelo } from "./lugares";
import { definicaoDoLugar } from "./lugares";

/** A verificação de um modelo ao carregar (caderno de 11 de outubro de 2026,
 *  secção 1): o que se diz a quem carrega, antes de guardar.
 *
 *  Três coisas, e só a primeira impede:
 *    **os erros** — um bloco aberto e não fechado, e os outros que o documento
 *    não sabe ler (`errosDaEstrutura`): o modelo não se guarda;
 *    **as marcas que a app não conhece**, uma a uma, com a linha e o porquê —
 *    escritas mal, de outro lugar, ou de uma lista fora dela. Ficavam por
 *    preencher em todos os contratos, e nenhum seguia para assinatura;
 *    **as essenciais que faltam** ("este modelo não escreve a renda"): avisam e
 *    não bloqueiam, que o texto é do cliente.
 *
 *  **Traz as tabelas das marcas**, e com elas os modelos da Hooses inteiros:
 *  carrega-se com a página das Definições, que já é à parte. A loja não passa
 *  por aqui (só pela estrutura). */

/** Uma marca do texto que o documento não vai saber preencher, e porquê. */
export type MarcaComAviso = MarcaNoTexto & { porque: string };

/** Uma essencial que o modelo não escreve. */
export type EssencialEmFalta = {
  /** "a renda". */
  diz: string;
  /** As marcas que a escrevem: todas, ou uma delas quando `umaDe`. */
  marcas: string[];
  /** A frase inteira, para mostrar: "Este modelo não escreve a renda
   *  ({{VALOR_RENDA}})." */
  frase: string;
};

export type VerificacaoDoModelo = {
  lugar: LugarDoModelo;
  /** Sem erros: o modelo guarda-se, com os avisos que houver. */
  podeGuardar: boolean;
  erros: ProblemaNoModelo[];
  desconhecidas: MarcaComAviso[];
  essenciaisEmFalta: EssencialEmFalta[];
  /** As marcas que o modelo usa e a app preenche, sem repetições, pela ordem do
   *  texto: os marcadores de bloco vêm com o `#`. */
  conhecidas: string[];
};

/* --- As essenciais --------------------------------------------------------------- */

type Essencial = { diz: string; marcas: string[]; umaDe?: true };

const ORDINAIS = ["primeiro", "segundo"];

/** As essenciais de um contrato: o que a lei pede a um contrato de
 *  arrendamento e a app precisa para o gerir (art. 2.º do DL 160/2006 e NRAU) —
 *  as mesmas que o caderno torna obrigatórias ao importar um contrato
 *  (secção 3): as partes, com o nome e o NIF (o senhorio e cada titular do
 *  lugar), o locado (a morada e, num quarto, qual), a renda, a data de
 *  celebração, o início e o prazo (o fim ou a duração), e a caução. Os
 *  contactos, que ao importar também são obrigatórios, não: são da app, e não
 *  da lei, e a app já os tem do convite.
 *
 *  E uma que não é da lei, mas da Hooses: o imposto do selo a cargo do
 *  arrendatário, que todos os contratos referem (decisão do Bruno a 28 de
 *  outubro de 2026; `contratacao/impostoDoSelo.ts`). Como as outras, avisa e
 *  não impede: o texto é do cliente.
 *
 *  **Num lugar de empresa** (caderno de 11 de novembro de 2026), a parte que
 *  arrenda é a empresa: a firma, o NIPC, a sede e quem a representa, no lugar do
 *  nome e do NIF de cada titular; e os residentes que ela indica, pelo bloco que
 *  os repete (ou, num quarto, onde cabem só dois, pelo primeiro com número). O
 *  motivo de um prazo abaixo de um ano não é essencial: só se escreve nesse
 *  prazo. */
function essenciaisDoContrato(def: DefinicaoDoLugar): Essencial[] {
  const titulares = def.titulares ?? 1;
  const dosTitulares: Essencial[] = def.empresa
    ? [
      { diz: "a firma da empresa arrendatária", marcas: ["NOME_EMPRESA"] },
      { diz: "o NIPC da empresa arrendatária", marcas: ["NIPC_EMPRESA"] },
      { diz: "a sede da empresa arrendatária", marcas: ["SEDE_EMPRESA"] },
      { diz: "quem representa a empresa arrendatária", marcas: ["REPRESENTANTES_EMPRESA"] },
      def.unidade === "quarto"
        ? { diz: "os residentes", marcas: ["#CADA_RESIDENTE", "NOME_RESIDENTE_1"], umaDe: true }
        : { diz: "os residentes", marcas: ["#CADA_RESIDENTE"] },
    ]
    : Array.from({ length: titulares }, (_, i) => {
      const quem = titulares === 1 ? "do arrendatário" : `do ${ORDINAIS[i]} arrendatário`;
      return [
        { diz: `o nome ${quem}`, marcas: [`NOME_INQUILINO_${i + 1}`] },
        { diz: `o NIF ${quem}`, marcas: [`NIF_${i + 1}`] },
      ];
    }).flat();
  const aCargo = def.empresa ? "da arrendatária" : titulares === 1 ? "do arrendatário" : "dos arrendatários";
  return [
    { diz: "o nome do senhorio", marcas: ["NOME_PROPRIETARIO"] },
    { diz: "o NIF do senhorio", marcas: ["NIF_PROPRIETARIO"] },
    ...dosTitulares,
    { diz: "a morada do locado", marcas: ["MORADA_IMOVEL"] },
    ...(def.unidade === "quarto" ? [{ diz: "o quarto que se arrenda", marcas: ["IDENTIFICACAO_QUARTO"] }] : []),
    { diz: "a renda", marcas: ["VALOR_RENDA"] },
    { diz: "a data de celebração", marcas: ["DATA_CONTRATO"] },
    { diz: "a data de início", marcas: ["DATA_INICIO"] },
    { diz: "o prazo", marcas: ["DATA_FIM", "DURACAO_CONTRATO"], umaDe: true },
    { diz: "a caução", marcas: ["VALOR_CAUCAO"] },
    { diz: `o imposto do selo a cargo ${aCargo}`, marcas: [MARCA_DO_IMPOSTO_DO_SELO] },
    /* Só se escreve abaixo de um ano, mas o mesmo modelo serve todos os prazos:
       sem ela, um contrato de seis meses saía sem o motivo que a lei manda
       exarar (art. 1095.º, n.º 3, do CC), e o documento diz a falta. */
    ...(def.empresa ? [{ diz: "o motivo de um prazo abaixo de um ano", marcas: ["MOTIVO_DO_PRAZO"] }] : []),
  ];
}

/** As essenciais de um regulamento: **as que preenchem o que é da casa**, que é
 *  o que faz de um regulamento o desta casa e não um texto qualquer. Numa casa
 *  por quartos, a ficha e as regras dela (os espaços, os serviços, as
 *  pernoitas, o silêncio, o grupo de residentes); numa casa inteira, que não
 *  tem nada disso, a ficha. O recheio e as intervenções são da organização, e
 *  ficam de fora. */
function essenciaisDoRegulamento(unidade: "quarto" | "casa"): Essencial[] {
  const ficha: Essencial = { diz: "a ficha da casa", marcas: [MARCA_DA_FICHA] };
  if (unidade === "casa") return [ficha];
  return [
    ficha,
    { diz: "os espaços comuns", marcas: ["ZONAS_COMUNS"] },
    { diz: "os espaços que se reservam", marcas: ["ZONAS_RESERVAVEIS", "#CADA_ZONA_RESERVAVEL"], umaDe: true },
    { diz: "os serviços incluídos na taxa", marcas: ["SERVICOS_INCLUIDOS"] },
    { diz: "as pernoitas de visitas", marcas: ["PERNOITAS", "PERIODO_DAS_PERNOITAS"] },
    {
      diz: "o horário de silêncio",
      marcas: ["SILENCIO_DIAS_UTEIS_INICIO", "SILENCIO_DIAS_UTEIS_FIM", "SILENCIO_FIM_DE_SEMANA_INICIO", "SILENCIO_FIM_DE_SEMANA_FIM"],
    },
    { diz: "o grupo de residentes", marcas: ["GRUPO_DE_RESIDENTES"] },
  ];
}

const comChavetas = (nome: string) => `{{${nome}}}`;

function essenciaisEmFalta(essenciais: Essencial[], usadas: ReadonlySet<string>): EssencialEmFalta[] {
  return essenciais.flatMap((e): EssencialEmFalta[] => {
    const tem = e.marcas.filter((m) => usadas.has(m));
    if (e.umaDe ? tem.length > 0 : tem.length === e.marcas.length) return [];
    const faltam = e.marcas.filter((m) => !usadas.has(m));
    const frase = tem.length === 0
      ? `Este modelo não escreve ${e.diz} (${faltam.map(comChavetas).join(e.umaDe ? " ou " : ", ")}).`
      : `Este modelo escreve só parte de ${e.diz}: ${faltam.length === 1 ? "falta" : "faltam"} ${faltam.map(comChavetas).join(", ")}.`;
    return [{ diz: e.diz, marcas: e.marcas, frase }];
  });
}

/* --- As marcas que a app conhece -------------------------------------------------- */

/** A distância de edição entre dois nomes, para sugerir a marca que se queria
 *  escrever quando se escreveu outra. */
function distancia(a: string, b: string): number {
  const linha = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = linha[0];
    linha[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const acima = linha[j];
      linha[j] = Math.min(linha[j] + 1, linha[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = acima;
    }
  }
  return linha[b.length];
}

/** "Será {{NOME_INQUILINO_1}}?", quando há uma conhecida perto. */
function sugestao(nome: string, conhecidas: readonly string[]): string {
  const normal = nome.toUpperCase().replace(/[\s-]+/g, "_");
  let melhor: { nome: string; d: number } | null = null;
  for (const c of conhecidas) {
    const d = distancia(normal, c);
    if (!melhor || d < melhor.d) melhor = { nome: c, d };
  }
  return melhor && melhor.d <= Math.max(2, Math.floor(melhor.nome.length / 4)) ? ` Será ${comChavetas(melhor.nome)}?` : "";
}

const DESCONHECIDA = "A app não conhece esta marca, e ela ficava por preencher em todos os documentos.";

/** Se uma marca ou um bloco é do arrendatário do lugar: os da empresa e dos
 *  residentes só nos lugares de empresa, os da pessoa que arrenda só nos de
 *  pessoas, e os outros em todos. A mesma regra da lista das marcas. */
const doArrendatario = (arrendatario: DefinicaoDeMarca["arrendatario"], def: DefinicaoDoLugar) =>
  arrendatario === undefined || (arrendatario === "empresa") === !!def.empresa;

/** As marcas do residente que, dentro do bloco {{#CADA_RESIDENTE}}, se escrevem
 *  sem número: as `_n` que vêm dos residentes. */
const DO_RESIDENTE = new Set(Object.entries(MARCAS)
  .filter(([nome, d]) => nome.endsWith("_n") && d.vemDe.startsWith("residentes["))
  .map(([nome]) => nome.slice(0, -2)));

/** Até que número se escreve uma marca `_n` num lugar: os titulares do lugar,
 *  ou os residentes que cabem num contrato com empresa (dois no quarto, oito na
 *  casa inteira, `maximoDeTitulares`). */
const numeradasAte = (def: DefinicaoDoLugar) => (def.empresa ? maximoDeTitulares(def.unidade, true) : def.titulares ?? 1);

/** As marcas de contrato que se podem escrever num lugar: as das tabelas do
 *  arrendatário dele, com as `_n` numeradas até onde o lugar chega, sem as que
 *  só servem de aviso; num lugar de empresa, também as do residente sem número,
 *  que vivem dentro do bloco. */
function conhecidasDoContrato(def: DefinicaoDoLugar): string[] {
  const nomes: string[] = [];
  const ate = numeradasAte(def);
  for (const [nome, d] of Object.entries({ ...MARCAS, ...MARCAS_DO_CODIGO })) {
    if (d.soAviso || !doArrendatario(d.arrendatario, def)) continue;
    if (nome.endsWith("_n")) for (let n = 1; n <= ate; n++) nomes.push(`${nome.slice(0, -2)}_${n}`);
    else nomes.push(nome);
  }
  if (def.empresa) nomes.push(...DO_RESIDENTE);
  return nomes;
}

/** A frase de uma marca ou de um bloco de outro arrendatário. */
function deOutroArrendatario(def: DefinicaoDoLugar, bloco: boolean): string {
  if (!def.empresa) {
    return `${bloco ? "Este bloco é" : "É"} dos contratos com uma empresa arrendatária: neste lugar, em que arrendam `
      + `pessoas, ${bloco ? "nunca se mostra como deve" : "fica sempre por preencher"}.`;
  }
  const residentes = def.unidade === "quarto"
    ? "Os residentes escrevem-se com {{NOME_RESIDENTE_1}} e {{N_DOCUMENTO_RESIDENTE_1}}, ou dentro do bloco {{#CADA_RESIDENTE}}."
    : "Os residentes escrevem-se dentro do bloco {{#CADA_RESIDENTE}}.";
  return `${bloco ? "Este bloco é" : "É"} da pessoa que arrenda: num contrato com uma empresa arrendatária `
    + `${bloco ? "nunca se mostra como deve" : "fica sempre por preencher"}. ${residentes}`;
}

/** O porquê de uma marca de contrato não se preencher, ou `null` quando se
 *  preenche. `dentroDe` é o bloco aberto onde ela está, se algum: as marcas do
 *  residente sem número só se lêem dentro do {{#CADA_RESIDENTE}}, e o motivo do
 *  prazo só dentro do {{#PRAZO_TRANSITORIO}}. */
function porqueNoContrato(
  nome: string,
  def: DefinicaoDoLugar,
  conhecidas: readonly string[],
  dentroDe: string | null,
): string | null {
  const titulares = def.titulares ?? 1;
  if (nome.startsWith("#")) {
    const bloco = nome.slice(1).trim();
    if (!BLOCOS[bloco]) return `A app não sabe quando mostrar este bloco.${sugestao(bloco, Object.keys(BLOCOS)).replace("{{", "{{#")}`;
    return doArrendatario(BLOCOS[bloco].arrendatario, def) ? null : deOutroArrendatario(def, true);
  }
  const [base, indice] = nome.split("@");
  if (indice !== undefined && !/^\d+$/.test(indice)) return DESCONHECIDA;
  if (DO_RESIDENTE.has(base)) {
    if (!def.empresa) return deOutroArrendatario(def, false);
    /* O bloco numera-as com _1, _2; um @ ficava por ler, e cada residente
       saía em falta. */
    if (indice !== undefined) {
      return "As marcas do residente não levam @: dentro do bloco {{#CADA_RESIDENTE}} escrevem-se sem número, e fora "
        + `dele com o número do residente, ${comChavetas(`${base}_1`)}.`;
    }
    if (dentroDe === "CADA_RESIDENTE") return null;
    return `Sem número, escreve-se só dentro do bloco {{#CADA_RESIDENTE}}: fora dele, com o número do residente, `
      + `${comChavetas(`${base}_1`)}.`;
  }
  const definicao = MARCAS[base] ?? MARCAS_DO_CODIGO[base];
  if (definicao?.soAviso) {
    return "É um aviso que a app põe no texto dos modelos da Hooses: num modelo fica sempre por preencher.";
  }
  if (definicao && !doArrendatario(definicao.arrendatario, def)) return deOutroArrendatario(def, false);
  if (base === "MOTIVO_DO_PRAZO" && dentroDe !== "PRAZO_TRANSITORIO") {
    return "Escreve-se só dentro do bloco {{#PRAZO_TRANSITORIO}}: fora dele, num contrato de um ano ou mais, fica por "
      + "preencher e o contrato não segue para assinatura.";
  }
  if (definicao && !base.endsWith("_n")) return null;
  if (base.endsWith("_n") && MARCAS[base]) {
    const sem = base.slice(0, -2);
    if (def.empresa) {
      return `Escreve-se com o número do residente, ${comChavetas(`${sem}_1`)}, ou sem número dentro do bloco `
        + "{{#CADA_RESIDENTE}}.";
    }
    return `Escreve-se com o número do titular: ${comChavetas(`${sem}_1`)}`
      + `${titulares > 1 ? ` ou ${comChavetas(`${sem}_2`)}` : ""}.`;
  }
  const doTitular = /^(.+)_(\d+)$/.exec(base);
  const numerada = doTitular ? MARCAS[`${doTitular[1]}_n`] : undefined;
  if (doTitular && numerada) {
    if (!doArrendatario(numerada.arrendatario, def)) return deOutroArrendatario(def, false);
    const n = Number(doTitular[2]);
    const ate = numeradasAte(def);
    if (n >= 1 && n <= ate) return null;
    if (def.empresa) {
      return `Num${def.unidade === "quarto" ? " quarto" : "a casa inteira"} com uma empresa arrendatária cabem até ${ate} `
        + "residentes: esta marca fica sempre por preencher.";
    }
    return titulares === 1
      ? "Este lugar é o de um titular só: esta marca fica sempre por preencher."
      : `Este lugar é o de ${titulares} titulares: esta marca fica sempre por preencher.`;
  }
  return `${DESCONHECIDA}${sugestao(base, conhecidas)}`;
}

/** As marcas de regulamento que se podem escrever num lugar, com os blocos: as
 *  que não são só das casas por quartos, numa casa inteira. */
function conhecidasDoRegulamento(unidade: "quarto" | "casa"): string[] {
  return [
    MARCA_DA_FICHA,
    ...Object.entries(MARCAS_DO_REGULAMENTO).filter(([, d]) => unidade === "quarto" || d.modelos === "todos").map(([n]) => n),
  ];
}

/** As listas que um lugar sabe repetir: numa casa inteira, as que têm alguma
 *  marca que lá se escreve. */
const listasDoLugar = (unidade: "quarto" | "casa") => Object.keys(LISTAS_DO_REGULAMENTO).filter((lista) =>
  unidade === "quarto"
  || Object.values(MARCAS_DO_REGULAMENTO).some((d) => d.lista === lista && d.modelos === "todos"));

function porqueNoRegulamento(
  m: MarcaNoTexto,
  unidade: "quarto" | "casa",
  dentroDe: readonly string[],
  linha: string,
  conhecidas: readonly string[],
): string | null {
  if (m.nome.startsWith("#")) {
    const lista = m.nome.slice(1).trim();
    if (!LISTAS_DO_REGULAMENTO[lista]) {
      return `A app não sabe repetir este bloco.${sugestao(lista, Object.keys(LISTAS_DO_REGULAMENTO)).replace("{{", "{{#")}`;
    }
    if (!listasDoLugar(unidade).includes(lista)) {
      return "Este bloco é dos regulamentos de quarto: numa casa inteira não tem nada que repetir, e fica a falta no "
        + "sítio dele.";
    }
    if (lista === "CADA_ARTIGO_DO_RECHEIO" && !dentroDe.includes("CADA_CATEGORIA_DO_RECHEIO")) {
      return "Os artigos repetem-se dentro de cada categoria: este bloco vai dentro de {{#CADA_CATEGORIA_DO_RECHEIO}}.";
    }
    return null;
  }
  const [base] = m.nome.split("@");
  if (base === MARCA_DA_FICHA) {
    /* Sozinha na linha, com ou sem negrito à volta (`eSoAFicha`, no
       regulamento). */
    return linha.replace(/\{\{[^{}]*\}\}/, "").replace(/[*\s]/g, "") === ""
      ? null
      : "A ficha da casa vai num parágrafo só dela: a meio de outro texto fica por preencher.";
  }
  if (base.startsWith("SEM_")) return "É uma marca que a app usa por dentro, e não se escreve num modelo.";
  const definicao = MARCAS_DO_REGULAMENTO[base];
  if (!definicao) return `${DESCONHECIDA}${sugestao(base, conhecidas)}`;
  if (unidade === "casa" && definicao.modelos === "quarto") {
    return "É das casas por quartos: numa casa inteira fica sempre por preencher.";
  }
  if (definicao.lista && !dentroDe.includes(definicao.lista)) {
    return `Usa-se dentro do bloco {{#${definicao.lista}}}: fora dele fica sempre por preencher.`;
  }
  return null;
}

/* --- Verificar ---------------------------------------------------------------------- */

/** Verifica o texto de um modelo (o Markdown de um `.md`, ou o de um `.docx` já
 *  convertido) para um lugar. Não muda nada nem guarda nada: diz. */
export function verificarModelo(lugar: LugarDoModelo, texto: string): VerificacaoDoModelo {
  const def = definicaoDoLugar(lugar);
  const erros = errosDaEstrutura(lugar, texto);
  const marcas = marcasNoTexto(texto);
  const linhas = texto.replace(/\r\n?/g, "\n").split("\n");
  const desconhecidas: MarcaComAviso[] = marcasPorFechar(texto).map((m) => ({
    ...m,
    porque: m.nome.startsWith("{{")
      ? "Esta marca abre e não fecha na mesma linha: falta }} no fim, e o documento escrevia-a tal e qual."
      : "Estas chavetas fecham uma marca que não abriu: falta {{ no princípio, e o documento escrevia-as tal e qual.",
  }));
  const conhecidas: string[] = [];

  if (def.documento === "contrato") {
    const todas = conhecidasDoContrato(def);
    /* O bloco aberto, para as marcas que só se lêem dentro de um: no contrato
       não há blocos dentro de blocos (`errosDaEstrutura`), e basta um. */
    let aberto: string | null = null;
    for (const m of marcas) {
      if (m.nome.startsWith("/")) {
        if (m.nome.slice(1).trim() === aberto) aberto = null;
        continue;
      }
      const porque = porqueNoContrato(m.nome, def, todas, aberto);
      if (porque) desconhecidas.push({ ...m, porque });
      else conhecidas.push(m.nome.split("@")[0]);
      if (m.nome.startsWith("#")) aberto = m.nome.slice(1).trim();
    }
  } else {
    const todas = conhecidasDoRegulamento(def.unidade);
    const abertas: string[] = [];
    for (const m of marcas) {
      if (m.nome.startsWith("/")) {
        const lista = m.nome.slice(1).trim();
        const onde = abertas.lastIndexOf(lista);
        if (onde >= 0) abertas.splice(onde, 1);
        continue;
      }
      const porque = porqueNoRegulamento(m, def.unidade, abertas, linhas[m.linha - 1] ?? "", todas);
      if (porque) desconhecidas.push({ ...m, porque });
      else conhecidas.push(m.nome.split("@")[0]);
      if (m.nome.startsWith("#")) abertas.push(m.nome.slice(1).trim());
    }
  }

  const usadas = new Set(conhecidas);
  const essenciais = def.documento === "contrato"
    ? essenciaisDoContrato(def)
    : essenciaisDoRegulamento(def.unidade);
  return {
    lugar,
    podeGuardar: erros.length === 0,
    erros,
    desconhecidas: desconhecidas.sort((a, b) => a.linha - b.linha),
    essenciaisEmFalta: essenciaisEmFalta(essenciais, usadas),
    conhecidas: [...usadas],
  };
}
