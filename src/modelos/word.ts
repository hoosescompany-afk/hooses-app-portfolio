/** Um modelo em Word (`.docx`) passado ao Markdown que o `markdown.ts` lê —
 *  o mesmo dos modelos da Hooses —, no browser e sem servidor (caderno de 11 de
 *  outubro de 2026, secção 1): é o que um cliente tem.
 *
 *  **O `mammoth` lê o Word, e só quando se carrega um ficheiro**: importa-se
 *  dentro de `converterWord`, por `import()`, e fica fora do bundle principal.
 *  Dá HTML, e o HTML que ele escreve é pequeno e sempre o mesmo (parágrafos,
 *  títulos, negrito, itálico, listas, ligações, tabelas, imagens), e por isso
 *  lê-se aqui à mão, sem o DOM do browser — o mesmo código corre num script.
 *
 *  **Passam**: os títulos, os parágrafos, o negrito, o itálico, as listas, as
 *  ligações e, porque o `markdown.ts` as lê desde o regulamento, as tabelas
 *  simples — que é onde o regulamento escreve o recheio e as intervenções. Uma
 *  linha de tabela só com um marcador de lista (`{{#CADA_INTERVENCAO}}`, numa
 *  célula, e as outras vazias) passa a ser a linha do marcador, que é como se
 *  escreve num Word o que no Markdown fica entre as linhas da tabela.
 *
 *  **O que não passa diz-se** (`perdas`), uma frase por coisa, e não em
 *  silêncio: as imagens, as células unidas, as listas dentro de listas, a
 *  numeração automática, o sublinhado e o riscado, o expoente e o índice, as
 *  notas de rodapé, os estilos que a app não conhece, o cabeçalho e o rodapé.
 *  O tipo de letra, as cores e o alinhamento nunca passam, e isso diz-se sempre
 *  (`FORMATACAO_DO_WORD`).
 *
 *  **As marcas passam tal e qual**, mesmo quando o Word as partiu em pedaços com
 *  formatações diferentes (`{{NOME_` a negrito e `INQUILINO_1}}` não): a marca
 *  fica toda com a formatação do seu primeiro carácter, que de outra maneira
 *  saía com asteriscos lá dentro e não se lia. */

/** O que a conversão dá: o texto em Markdown e o que ficou pelo caminho. */
export type ConversaoDoWord = {
  /** O Markdown, com as marcas `{{ASSIM}}` como estavam no Word. */
  texto: string;
  /** O que não passou, uma frase por coisa. Vazia, passou tudo o que a app sabe
   *  escrever — e a formatação é sempre a da app (`FORMATACAO_DO_WORD`). */
  perdas: string[];
};

/** O que nunca passa de um Word, e que as Definições dizem sempre que se carrega
 *  um. */
export const FORMATACAO_DO_WORD = "O tipo de letra, os tamanhos, as cores e o alinhamento do Word não passam: o PDF "
  + "escreve o modelo com a letra e o papel da app.";

/* --- O HTML do mammoth, lido à mão -------------------------------------------------- */

type No = { tag: string; atributos: Record<string, string>; filhos: (No | string)[] };

const VAZIOS = new Set(["img", "br", "hr"]);

function descodificar(texto: string): string {
  return texto.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (todo, e: string) => {
    const nome = e.toLowerCase();
    if (nome === "amp") return "&";
    if (nome === "lt") return "<";
    if (nome === "gt") return ">";
    if (nome === "quot") return "\"";
    if (nome === "apos") return "'";
    if (nome === "nbsp") return " ";
    const codigo = nome.startsWith("#x") ? parseInt(nome.slice(2), 16) : parseInt(nome.slice(1), 10);
    return Number.isFinite(codigo) ? String.fromCodePoint(codigo) : todo;
  });
}

/** A árvore do HTML: só etiquetas, atributos entre aspas e texto, que é o que o
 *  mammoth escreve. Uma etiqueta que feche sem ter aberto ignora-se. */
function lerHtml(html: string): No {
  const raiz: No = { tag: "raiz", atributos: {}, filhos: [] };
  const pilha: No[] = [raiz];
  const etiqueta = /<(\/?)([a-zA-Z0-9]+)((?:\s+[a-zA-Z-]+(?:="[^"]*")?)*)\s*(\/?)>/g;
  let desde = 0;
  for (const m of html.matchAll(etiqueta)) {
    const em = m.index ?? 0;
    if (em > desde) pilha[pilha.length - 1].filhos.push(descodificar(html.slice(desde, em)));
    desde = em + m[0].length;
    const tag = m[2].toLowerCase();
    if (m[1]) {
      const onde = pilha.map((n) => n.tag).lastIndexOf(tag);
      if (onde > 0) pilha.length = onde;
      continue;
    }
    const atributos: Record<string, string> = {};
    for (const a of m[3].matchAll(/([a-zA-Z-]+)(?:="([^"]*)")?/g)) atributos[a[1].toLowerCase()] = descodificar(a[2] ?? "");
    const no: No = { tag, atributos, filhos: [] };
    pilha[pilha.length - 1].filhos.push(no);
    if (!VAZIOS.has(tag) && !m[4]) pilha.push(no);
  }
  if (desde < html.length) pilha[pilha.length - 1].filhos.push(descodificar(html.slice(desde)));
  return raiz;
}

/* --- O que se perdeu, contado pelo caminho ----------------------------------------- */

type Perdas = {
  imagens: number;
  unidas: boolean;
  listasDentro: boolean;
  numeradas: boolean;
  comMarcas: boolean;
  sublinhado: boolean;
  riscado: boolean;
  /** Texto em expoente ou em índice: passa para a linha, e "m²" fica "m2". */
  expoente: boolean;
  notas: boolean;
  tabelaNaTabela: boolean;
  listaNaTabela: boolean;
};

/* --- O texto de um parágrafo -------------------------------------------------------- */

type Formato = { forte: boolean; enfase: boolean; ligacao?: string };
type Pedaco = Formato & { texto: string };

/** Os pedaços de texto de um conteúdo, cada um com a sua formatação. */
function pedacos(filhos: readonly (No | string)[], formato: Formato, perdas: Perdas): Pedaco[] {
  const saida: Pedaco[] = [];
  for (const f of filhos) {
    if (typeof f === "string") {
      if (f) saida.push({ ...formato, texto: f.replace(/[\t\r\n]+/g, " ") });
      continue;
    }
    switch (f.tag) {
      case "strong":
      case "b":
        saida.push(...pedacos(f.filhos, { ...formato, forte: true }, perdas));
        break;
      case "em":
      case "i":
        saida.push(...pedacos(f.filhos, { ...formato, enfase: true }, perdas));
        break;
      case "u":
        perdas.sublinhado = true;
        saida.push(...pedacos(f.filhos, formato, perdas));
        break;
      case "s":
      case "del":
        perdas.riscado = true;
        saida.push(...pedacos(f.filhos, formato, perdas));
        break;
      case "sup":
      case "sub":
        /* O número de uma nota de rodapé também vem em expoente, e as notas já
           se contam pela ligação delas: só o resto é expoente que se perde. */
        if (!temReferenciaDeNota(f)) perdas.expoente = true;
        saida.push(...pedacos(f.filhos, formato, perdas));
        break;
      case "br":
        saida.push({ ...formato, texto: " " });
        break;
      case "img":
        perdas.imagens += 1;
        break;
      case "a": {
        const endereco = f.atributos.href ?? "";
        /* As setas de volta das notas de rodapé, e as próprias notas: a seta sai,
           o número da nota fica como texto. */
        if (/^#(footnote|endnote)-ref-/.test(endereco)) break;
        if (/^#(footnote|endnote)-/.test(endereco)) perdas.notas = true;
        const ligacao = /^(https?:|mailto:)/i.test(endereco) ? endereco : formato.ligacao;
        saida.push(...pedacos(f.filhos, { ...formato, ligacao }, perdas));
        break;
      }
      default:
        saida.push(...pedacos(f.filhos, formato, perdas));
    }
  }
  return saida;
}

/** Se um conteúdo leva a ligação de uma nota de rodapé ou de fim: é como o
 *  mammoth escreve o número dela no texto, em expoente. */
const temReferenciaDeNota = (no: No): boolean => no.filhos.some((f) => typeof f !== "string"
  && ((f.tag === "a" && /^#(footnote|endnote)-/.test(f.atributos.href ?? "")) || temReferenciaDeNota(f)));

const MARCA = /\{\{[^{}\n]*\}\}/g;

/** Uma marca partida em pedaços com formatações diferentes fica toda com a do
 *  primeiro carácter dela. */
function marcasInteiras(lista: Pedaco[]): Pedaco[] {
  const letras = lista.flatMap((p) => [...p.texto].map((ch) => ({ ...p, texto: ch })));
  const texto = letras.map((l) => l.texto).join("");
  /* O índice de cada carácter de `texto` na lista de letras: os caracteres fora
     do plano básico ocupam duas posições na cadeia e uma letra só. */
  const indice: number[] = [];
  letras.forEach((l, i) => { for (let k = 0; k < l.texto.length; k++) indice.push(i); });
  for (const m of texto.matchAll(MARCA)) {
    const de = indice[m.index ?? 0];
    const ate = indice[(m.index ?? 0) + m[0].length - 1];
    for (let i = de + 1; i <= ate; i++) letras[i] = { ...letras[de], texto: letras[i].texto };
  }
  const juntas: Pedaco[] = [];
  for (const l of letras) {
    const ultimo = juntas[juntas.length - 1];
    if (ultimo && ultimo.forte === l.forte && ultimo.enfase === l.enfase && ultimo.ligacao === l.ligacao) ultimo.texto += l.texto;
    else juntas.push({ ...l });
  }
  return juntas;
}

/** O texto escapado para o Markdown, fora das marcas: as barras, os asteriscos,
 *  os parênteses rectos, as barras verticais e as chavetas soltas. */
function escapar(texto: string): string {
  const partes: string[] = [];
  let desde = 0;
  for (const m of texto.matchAll(MARCA)) {
    partes.push(escaparSemMarcas(texto.slice(desde, m.index)), m[0]);
    desde = (m.index ?? 0) + m[0].length;
  }
  partes.push(escaparSemMarcas(texto.slice(desde)));
  return partes.join("");
}
const escaparSemMarcas = (t: string) => t.replace(/[\\*[\]|{}]/g, (c) => `\\${c}`);

/** Os pedaços em Markdown. Dois pedaços formatados de maneiras diferentes e
 *  encostados um ao outro, sem espaço pelo meio, ficam com a formatação de
 *  ambos: o `markdown.ts` fecha um negrito na primeira série de dois asteriscos,
 *  e "**a***b*" ficava com os asteriscos à vista. Os espaços das pontas de um
 *  pedaço formatado saem para fora dos asteriscos, que de outra maneira não
 *  abriam nem fechavam. */
function emMarkdown(lista: Pedaco[]): string {
  const p = marcasInteiras(lista);
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1];
    const b = p[i];
    const formatados = (a.forte || a.enfase) && (b.forte || b.enfase);
    if (formatados && (a.forte !== b.forte || a.enfase !== b.enfase) && !/\s$/.test(a.texto) && !/^\s/.test(b.texto)) {
      const forte = a.forte || b.forte;
      const enfase = a.enfase || b.enfase;
      a.forte = forte; b.forte = forte; a.enfase = enfase; b.enfase = enfase;
    }
  }
  const juntos: Pedaco[] = [];
  for (const x of p) {
    const ultimo = juntos[juntos.length - 1];
    if (ultimo && ultimo.forte === x.forte && ultimo.enfase === x.enfase && ultimo.ligacao === x.ligacao) ultimo.texto += x.texto;
    else juntos.push({ ...x });
  }

  /* Dentro de uma ligação, os pedaços dela; fora, um a um. */
  let saida = "";
  for (let i = 0; i < juntos.length;) {
    const ligacao = juntos[i].ligacao;
    let j = i;
    while (j < juntos.length && juntos[j].ligacao === ligacao) j++;
    const dentro = juntos.slice(i, j).map(comAsteriscos).join("");
    saida += ligacao && dentro.trim() ? `[${dentro}](${enderecoSeguro(ligacao)})` : dentro;
    i = j;
  }
  return saida.replace(/ /g, " ").replace(/ {2,}/g, " ").trim();
}

/* O `markdown.ts` acaba o endereço no primeiro parêntese que fecha, e num
   espaço: vão codificados. */
const enderecoSeguro = (endereco: string) =>
  endereco.replace(/[()\s]/g, (c) => (c === "(" ? "%28" : c === ")" ? "%29" : "%20"));

function comAsteriscos(p: Pedaco): string {
  const delim = p.forte && p.enfase ? "***" : p.forte ? "**" : p.enfase ? "*" : "";
  const texto = escapar(p.texto);
  if (!delim || !texto.trim()) return texto;
  const antes = /^\s*/.exec(texto)![0];
  const depois = /\s*$/.exec(texto)![0];
  return `${antes}${delim}${texto.trim()}${delim}${depois}`;
}

/** O que, no princípio de uma linha, o Markdown leria como outra coisa que não
 *  texto — um título, um item de lista, um separador — escapado. "1. Objeto",
 *  escrito à mão num parágrafo, não pode passar a uma lista. */
function principioSeguro(linha: string): string {
  if (/^#/.test(linha)) return `\\${linha}`;
  if (/^[-+*](\s|$)/.test(linha) || /^([-*_])(\s*\1){2,}\s*$/.test(linha)) return `\\${linha}`;
  const numero = /^(\d{1,9})([.)])(\s|$)/.exec(linha);
  if (numero) return `${numero[1]}\\${numero[2]}${linha.slice(numero[1].length + 1)}`;
  return linha;
}

/** Um parágrafo que é só um marcador de bloco sai sem formatação: o regulamento
 *  só o reconhece numa linha que seja ele e mais nada. */
function soMarcador(lista: Pedaco[]): string | null {
  const texto = lista.map((p) => p.texto).join("").trim();
  return /^\{\{\s*[#/][^{}]*\}\}$/.test(texto) ? texto : null;
}

const linhaDe = (lista: Pedaco[]) => soMarcador(lista) ?? principioSeguro(emMarkdown(lista));

/* --- Os blocos ----------------------------------------------------------------------- */

const SEM_FORMATO: Formato = { forte: false, enfase: false };

/** Os itens de uma lista, com as listas de dentro passadas ao mesmo nível. */
function itensDaLista(lista: No, perdas: Perdas): Pedaco[][] {
  const itens: Pedaco[][] = [];
  for (const li of lista.filhos) {
    if (typeof li === "string" || li.tag !== "li") continue;
    const proprios = li.filhos.filter((f) => typeof f === "string" || (f.tag !== "ul" && f.tag !== "ol"));
    const texto = proprios.flatMap((f) => (typeof f !== "string" && f.tag === "p"
      ? [...pedacos(f.filhos, SEM_FORMATO, perdas), { ...SEM_FORMATO, texto: " " }]
      : pedacos([f], SEM_FORMATO, perdas)));
    if (texto.some((p) => p.texto.trim())) itens.push(texto);
    for (const dentro of li.filhos) {
      if (typeof dentro !== "string" && (dentro.tag === "ul" || dentro.tag === "ol")) {
        perdas.listasDentro = true;
        itens.push(...itensDaLista(dentro, perdas));
      }
    }
  }
  return itens;
}

/** O texto de uma célula, numa linha só: os parágrafos dela juntos por um
 *  espaço, e uma lista ou uma tabela lá dentro passadas a texto corrido. */
function textoDaCelula(celula: No, perdas: Perdas): string {
  const lista: Pedaco[] = [];
  const juntar = (filhos: readonly (No | string)[]) => {
    for (const f of filhos) {
      if (typeof f !== "string" && (f.tag === "ul" || f.tag === "ol")) {
        perdas.listaNaTabela = true;
        for (const item of itensDaLista(f, perdas)) lista.push(...item, { ...SEM_FORMATO, texto: "; " });
      } else if (typeof f !== "string" && f.tag === "table") {
        perdas.tabelaNaTabela = true;
        juntar(f.filhos);
      } else if (typeof f !== "string" && ["p", "h1", "h2", "h3", "h4", "h5", "h6", "tr", "td", "th", "tbody", "thead"].includes(f.tag)) {
        juntar(f.filhos);
        lista.push({ ...SEM_FORMATO, texto: " " });
      } else {
        lista.push(...pedacos([f], SEM_FORMATO, perdas));
      }
    }
  };
  juntar(celula.filhos);
  return soMarcador(lista) ?? emMarkdown(lista).replace(/;\s*$/, "");
}

const filhosComTag = (no: No, tags: readonly string[]) =>
  no.filhos.filter((f): f is No => typeof f !== "string" && tags.includes(f.tag));

/** Uma tabela do Word em tabela GFM, com a primeira linha por cabeçalho. As
 *  células unidas desfazem-se — a de cima ou da esquerda fica com o texto, as
 *  outras vazias —, e diz-se. */
function tabela(no: No, perdas: Perdas): string[] {
  const filas = [...filhosComTag(no, ["tr"]), ...filhosComTag(no, ["thead", "tbody", "tfoot"]).flatMap((g) => filhosComTag(g, ["tr"]))];
  const grelha: string[][] = [];
  const pendentes: { coluna: number; resta: number }[] = [];
  for (const fila of filas) {
    const linha: string[] = [];
    let coluna = 0;
    const ocupar = () => {
      for (let p = pendentes.find((x) => x.coluna === coluna && x.resta > 0); p; p = pendentes.find((x) => x.coluna === coluna && x.resta > 0)) {
        linha.push("");
        p.resta -= 1;
        coluna += 1;
      }
    };
    for (const celula of filhosComTag(fila, ["td", "th"])) {
      ocupar();
      linha.push(textoDaCelula(celula, perdas));
      const largura = Math.max(1, Number(celula.atributos.colspan) || 1);
      const altura = Math.max(1, Number(celula.atributos.rowspan) || 1);
      if (largura > 1 || altura > 1) perdas.unidas = true;
      for (let k = 0; k < largura; k++) {
        if (k > 0) linha.push("");
        if (altura > 1) pendentes.push({ coluna: coluna + k, resta: altura - 1 });
      }
      coluna += largura;
    }
    ocupar();
    grelha.push(linha);
  }
  const colunas = Math.max(0, ...grelha.map((l) => l.length));
  if (colunas === 0) return [];
  /* As barras verticais do texto já vêm escapadas (`escapar`). */
  const fila = (l: string[]) => `| ${Array.from({ length: colunas }, (_, i) => l[i] ?? "").join(" | ")} |`;
  /* Uma linha só com um marcador de lista sai como a linha do marcador. */
  const marcador = (l: string[]) => {
    const cheias = l.filter((t) => t.trim());
    return cheias.length === 1 && /^\{\{\s*[#/][^{}]*\}\}$/.test(cheias[0]) ? cheias[0] : null;
  };
  const saida: string[] = [];
  let comCabecalho = false;
  for (const l of grelha) {
    const m = marcador(l);
    if (m) { saida.push(m); continue; }
    saida.push(fila(l));
    if (!comCabecalho) {
      saida.push(`| ${Array.from({ length: colunas }, () => ":----").join(" | ")} |`);
      comCabecalho = true;
    }
  }
  return saida;
}

/** Os blocos de um conteúdo, cada um com as suas linhas. */
function blocos(no: No, perdas: Perdas): string[][] {
  const saida: string[][] = [];
  for (const f of no.filhos) {
    if (typeof f === "string") {
      if (f.trim()) saida.push([linhaDe(pedacos([f], SEM_FORMATO, perdas))]);
      continue;
    }
    const nivel = /^h([1-6])$/.exec(f.tag);
    if (nivel) {
      const texto = emMarkdown(pedacos(f.filhos, SEM_FORMATO, perdas));
      if (texto) saida.push([`${"#".repeat(Number(nivel[1]))} ${texto}`]);
      continue;
    }
    switch (f.tag) {
      case "p": {
        const lista = pedacos(f.filhos, SEM_FORMATO, perdas);
        if (lista.some((p) => p.texto.trim())) saida.push([linhaDe(lista)]);
        break;
      }
      case "ul":
      case "ol": {
        /* As notas de rodapé, que o mammoth põe no fim numa lista numerada: são
           notas, e não numeração do Word. */
        const notas = filhosComTag(f, ["li"]).every((li) => /^(footnote|endnote)-/.test(li.atributos.id ?? ""));
        if (notas) perdas.notas = true;
        else if (f.tag === "ol") perdas.numeradas = true;
        else perdas.comMarcas = true;
        const itens = itensDaLista(f, perdas).map((item) => emMarkdown(item)).filter(Boolean);
        if (itens.length > 0) saida.push(itens.map((item, i) => (f.tag === "ol" ? `${i + 1}. ${item}` : `- ${item}`)));
        break;
      }
      case "table": {
        const linhas = tabela(f, perdas);
        if (linhas.length > 0) saida.push(linhas);
        break;
      }
      case "img":
        perdas.imagens += 1;
        break;
      case "hr":
        saida.push(["---"]);
        break;
      default:
        saida.push(...blocos(f, perdas));
    }
  }
  return saida;
}

/* --- O cabeçalho e o rodapé ------------------------------------------------------------
   O mammoth não os lê, e não diz que lá estavam. Lêem-se aqui os nomes do
   ficheiro (um .docx é um zip) e o texto dos `word/header*.xml` e
   `word/footer*.xml`: um cabeçalho com texto ou com uma imagem — o logótipo do
   cliente — diz-se. Sem `DecompressionStream`, ou com um zip que não se perceba,
   não se diz nada, e a frase da formatação, que se diz sempre, cobre-o. */

async function inflar(dados: Uint8Array): Promise<string> {
  const fluxo = new Blob([dados as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new TextDecoder().decode(await new Response(fluxo).arrayBuffer());
}

async function cabecalhoOuRodapeComConteudo(bytes: ArrayBuffer): Promise<boolean> {
  if (typeof DecompressionStream === "undefined") return false;
  try {
    const v = new DataView(bytes);
    let fim = -1;
    for (let i = bytes.byteLength - 22; i >= Math.max(0, bytes.byteLength - 65_557); i--) {
      if (v.getUint32(i, true) === 0x06054b50) { fim = i; break; }
    }
    if (fim < 0) return false;
    const entradas = v.getUint16(fim + 10, true);
    let p = v.getUint32(fim + 16, true);
    const nomes = new TextDecoder();
    for (let n = 0; n < entradas && v.getUint32(p, true) === 0x02014b50; n++) {
      const metodo = v.getUint16(p + 10, true);
      const tamanho = v.getUint32(p + 20, true);
      const tamanhoDoNome = v.getUint16(p + 28, true);
      const extra = v.getUint16(p + 30, true);
      const comentario = v.getUint16(p + 32, true);
      const local = v.getUint32(p + 42, true);
      const nome = nomes.decode(new Uint8Array(bytes, p + 46, tamanhoDoNome));
      p += 46 + tamanhoDoNome + extra + comentario;
      if (!/^word\/(header|footer)\d*\.xml$/.test(nome)) continue;
      const inicio = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
      const dados = new Uint8Array(bytes, inicio, tamanho);
      const xml = metodo === 0 ? new TextDecoder().decode(dados) : metodo === 8 ? await inflar(dados) : "";
      const texto = [...xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join("");
      if (texto.trim() || /<w:drawing\b|<v:imagedata\b|<w:pict\b/.test(xml)) return true;
    }
  } catch {
    return false;
  }
  return false;
}

/* --- Converter ----------------------------------------------------------------------- */

/* Os estilos do Word que não mudam nada ao texto: passarem a texto normal não é
   perda nenhuma, e dizê-lo era ruído. */
const ESTILOS_SEM_PERDA = new Set([
  "normal", "list paragraph", "body text", "normal (web)", "no spacing", "plain text", "default paragraph font",
  "hyperlink", "footnote text", "footnote reference", "endnote text", "endnote reference", "table paragraph",
]);

const plural = (n: number, um: string, varios: string) => (n === 1 ? um : varios);

/** Converte um `.docx` no Markdown de um modelo. Rejeita só quando o ficheiro
 *  não é um Word que o mammoth leia — um `.doc` antigo, um ficheiro estragado
 *  —, com a razão por palavras. */
export async function converterWord(ficheiro: Blob | ArrayBuffer): Promise<ConversaoDoWord> {
  const bytes = ficheiro instanceof ArrayBuffer ? ficheiro : await ficheiro.arrayBuffer();
  const modulo = await import("mammoth");
  const mammoth = (modulo as unknown as { default?: typeof modulo }).default ?? modulo;
  const perdas: Perdas = {
    imagens: 0, unidas: false, listasDentro: false, numeradas: false, comMarcas: false, sublinhado: false,
    riscado: false, expoente: false, notas: false, tabelaNaTabela: false, listaNaTabela: false,
  };

  let resultado: { value: string; messages: { type: string; message: string }[] };
  try {
    /* O mammoth do browser lê o `arrayBuffer`; o de Node, num script, o
       `buffer`, que aceita o mesmo. */
    const entrada = { arrayBuffer: bytes, buffer: bytes } as unknown as { arrayBuffer: ArrayBuffer };
    resultado = await mammoth.convertToHtml(entrada, {
      styleMap: [
        "p[style-name='Title'] => h1:fresh",
        "p[style-name='Subtitle'] => h2:fresh",
        "u => u",
      ],
      /* As imagens contam-se e não se lêem: não passam para o modelo. */
      convertImage: mammoth.images.imgElement(async () => {
        perdas.imagens += 1;
        return { src: "" };
      }),
      ignoreEmptyParagraphs: true,
    });
  } catch {
    throw new Error("Não foi possível ler este ficheiro como um documento do Word (.docx). Se é um .doc antigo, "
      + "abra-o no Word e guarde-o como .docx.");
  }

  /* As imagens já contaram no convertImage; as etiquetas <img> que ficam no HTML
     não contam outra vez. */
  const imagens = perdas.imagens;
  const linhas = blocos(lerHtml(resultado.value), perdas).map((b) => b.join("\n"));
  perdas.imagens = imagens;
  const texto = `${linhas.join("\n\n")}\n`;

  const estilos = [...new Set(resultado.messages
    .map((m) => /Unrecognised (?:paragraph|run) style: '([^']*)'/.exec(m.message)?.[1])
    .filter((n): n is string => Boolean(n) && !ESTILOS_SEM_PERDA.has(n!.toLowerCase())))];

  const frases: string[] = [];
  if (perdas.imagens > 0) {
    frases.push(`${plural(perdas.imagens, "A imagem do ficheiro não passa", `As ${perdas.imagens} imagens do ficheiro não passam`)} para o modelo.`);
  }
  if (perdas.unidas) frases.push("As células unidas das tabelas passam separadas: o texto fica na primeira, e as outras vazias.");
  if (perdas.tabelaNaTabela) frases.push("As tabelas dentro de tabelas passam a texto corrido na célula onde estavam.");
  if (perdas.listaNaTabela) frases.push("As listas dentro de tabelas passam a texto corrido, separadas por ponto e vírgula.");
  if (perdas.listasDentro) frases.push("As listas dentro de listas passam a um nível só.");
  if (perdas.numeradas) {
    frases.push("A numeração automática do Word (1.1, a), i.) passa a uma lista numerada 1., 2., 3.: confira as alíneas e "
      + "os números das cláusulas no PDF do modelo.");
  }
  if (perdas.comMarcas) frases.push("As listas com marcas passam sem o símbolo da marca, como as alíneas dos modelos da Hooses.");
  if (perdas.sublinhado) frases.push("O sublinhado não passa: o texto fica, sem ele.");
  if (perdas.riscado) frases.push("O texto riscado passa sem o risco: confirme se era para ficar.");
  if (perdas.expoente) {
    frases.push("O texto em expoente ou em índice passa para a linha (m² fica m2): confirme-o no PDF do modelo.");
  }
  if (perdas.notas) frases.push("As notas de rodapé passam para o fim do modelo, numa lista, com o número no texto.");
  if (estilos.length > 0) {
    frases.push(`${plural(estilos.length, "O estilo", "Os estilos")} do Word ${estilos.map((e) => `«${e}»`).join(", ")} `
      + `${plural(estilos.length, "passa", "passam")} a texto normal.`);
  }
  if (await cabecalhoOuRodapeComConteudo(bytes)) {
    frases.push("O cabeçalho e o rodapé do Word não passam: o PDF tem os da app, com o logótipo e as páginas.");
  }
  return { texto, perdas: frases };
}

/* --- Ler o ficheiro que se carregou -------------------------------------------------- */

/** O que se carregou, já em Markdown, pronto para verificar e guardar. */
export type FicheiroDoModelo = ConversaoDoWord & { formato: "md" | "docx"; ficheiro: string };

/** Lê o ficheiro de um modelo pela extensão: um `.md` (ou `.markdown`, ou
 *  `.txt`) tal como veio, em UTF-8; um `.docx` convertido. Rejeita, com a razão,
 *  outro formato — um `.doc`, um `.pdf`, um `.odt`. */
export async function lerFicheiroDoModelo(ficheiro: File): Promise<FicheiroDoModelo> {
  const nome = ficheiro.name;
  if (/\.docx$/i.test(nome)) return { ...(await converterWord(ficheiro)), formato: "docx", ficheiro: nome };
  if (/\.(md|markdown|txt)$/i.test(nome)) {
    const texto = new TextDecoder("utf-8").decode(await ficheiro.arrayBuffer()).replace(/^﻿/, "");
    return { texto, perdas: [], formato: "md", ficheiro: nome };
  }
  if (/\.doc$/i.test(nome)) {
    throw new Error("Os ficheiros .doc antigos não se lêem. Abra-o no Word e guarde-o como .docx.");
  }
  throw new Error("O modelo carrega-se em Word (.docx) ou em Markdown (.md).");
}
