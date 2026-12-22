/** Um intérprete pequeno do Markdown dos modelos de contrato.
 *
 *  Lê só o que os modelos do Bruno usam, e que é o que o Google Docs exporta:
 *  títulos (`#` a `######`), parágrafos, negrito e itálico com asteriscos,
 *  listas (`*`, `-`, `+` ou `1.`), separadores (`---`), ligações
 *  (`[texto](endereço)` e `[texto][referência]`), endereços soltos, imagens por
 *  referência (`![][image1]`, com a definição `[image1]: <data:…>` no fim do
 *  ficheiro) e os escapes com barra (`\_`, `\.`, `\:`, `\+`). E, desde 11 de
 *  outubro de 2026, as tabelas GFM simples do Regulamento Interno ("As
 *  tabelas", mais abaixo), que nenhum modelo de contrato tem.
 *
 *  **Feito à mão, e não com uma biblioteca**, por três razões. O caderno de 7 de
 *  outubro de 2026 pede-o sem bibliotecas novas. Os modelos são texto jurídico
 *  com um vocabulário pequeno e fechado, e um intérprete completo traria regras
 *  que aqui só podiam estragar — o `_` como itálico, por exemplo, que num modelo
 *  onde todos os traços baixos vêm escapados não tem uso nenhum. E, sobretudo,
 *  **as marcas `{{ASSIM}}` saem daqui como peças próprias**, e não como texto: é
 *  isso que deixa o preenchimento meter os valores das pessoas depois de o
 *  Markdown estar lido, sem que um nome com asteriscos vire negrito nem um
 *  endereço escrito num formulário vire ligação.
 *
 *  Não produz HTML. Devolve uma árvore, e quem a mostra é um componente React,
 *  que escapa o texto sozinho: não há `dangerouslySetInnerHTML` em lado nenhum
 *  deste caminho.
 *
 *  As quebras de linha dentro de um parágrafo juntam-se com um espaço, incluindo
 *  as "duras" (dois espaços no fim da linha). São restos da exportação do Google
 *  Docs, e não intenção: no 3.1 dos modelos de quarto partiam "a quantia mensal
 *  de" do valor da renda. */

/** Uma peça de texto dentro de um parágrafo, de um título ou de um item. */
export type Linha =
  | { tipo: "texto"; texto: string }
  | { tipo: "forte"; filhos: Linha[] }
  | { tipo: "enfase"; filhos: Linha[] }
  | { tipo: "ligacao"; endereco: string; filhos: Linha[] }
  /** `referencia` é a marca de uma imagem por referência (`image2` em
   *  `![][image2]`), em minúsculas: é por ela que o PDF reconhece a assinatura
   *  "Uma casa: Hooses" dos modelos de quarto e a desenha em vectores. */
  | { tipo: "imagem"; endereco: string; alt: string; referencia?: string }
  /** `{{NOME}}`, com o nome já sem escapes (`{{NOME\_X}}` dá `NOME_X`). Os
   *  marcadores de bloco que não tenham sido resolvidos antes também chegam
   *  aqui, com o `#` ou a `/` à frente — e quem preenche trata-os como uma
   *  marca que não conhece, em vez de os deixar passar como texto. */
  | { tipo: "marca"; nome: string };

export type Bloco =
  /** O nível é o do `#`, tal como vem. Os modelos não são coerentes entre si
   *  — o título é `#` num, `##` noutro e um parágrafo em negrito num terceiro —
   *  e por isso quem arruma o documento decide pelo conteúdo, e não por isto. */
  | { tipo: "titulo"; nivel: number; conteudo: Linha[] }
  | { tipo: "paragrafo"; conteudo: Linha[] }
  | { tipo: "lista"; ordenada: boolean; itens: Linha[][] }
  | { tipo: "separador" }
  /** Uma tabela GFM: as células do cabeçalho e as de cada fila do corpo, cada
   *  uma com o seu texto em linha, e o alinhamento de cada coluna, da linha de
   *  alinhamento. Todas as filas têm tantas células como o cabeçalho. */
  | { tipo: "tabela"; alinhamentos: Alinhamento[]; cabecalho: Linha[][]; corpo: Linha[][][] };

/** O alinhamento de uma coluna: `:---` ou `---` encosta à esquerda, `---:` à
 *  direita, `:---:` ao centro. Sem dois pontos, a norma GFM não diz nada, e é a
 *  esquerda, que é a regra da casa. */
export type Alinhamento = "esquerda" | "centro" | "direita";

/* Os caracteres que uma barra pode escapar, os da norma CommonMark: toda a
   pontuação ASCII. Uma barra antes de outra coisa é uma barra. */
const ESCAPAVEL = /[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~]/;

/* Endereços soltos no texto do modelo, como a ligação ao Regulamento Interno
   que os modelos de quarto ainda trazem — e que já não chega cá: o
   preenchimento troca-a pelo regulamento anexo (`CORRECOES_AOS_MODELOS`, em
   `documento.ts`) antes de ler o Markdown. A pontuação no fim fica de fora:
   "…/view." acaba no "w" e não no ponto. */
const ENDERECO_SOLTO = /\bhttps?:\/\/[^\s<>"]*[^\s<>".,;:!?)\]'"]/g;

/** Só se liga para a web e para o email. Um `javascript:` num modelo seria
 *  sempre engano, e um contrato não abre programas. */
export const ligacaoSegura = (endereco: string) => /^(https?:|mailto:)/i.test(endereco);

/** As imagens dos modelos são PNG embutidos: a assinatura "Uma casa: Hooses"
 *  dos modelos de quarto, que é a única que cá chega — os códigos QR do
 *  Regulamento Interno, que esses modelos ainda trazem, saem antes de o
 *  Markdown ser lido (`CORRECOES_AOS_MODELOS`, em `documento.ts`), porque o
 *  regulamento vai anexo no mesmo PDF. Aceita-se isso e endereços da web; um
 *  SVG embutido fica de fora, porque é o único formato de imagem que traz
 *  código. */
export const imagemSegura = (endereco: string) =>
  /^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=\s]+$/.test(endereco)
  || /^https:\/\//i.test(endereco);

/** O texto corrido de uma sequência de peças, sem formatação. As marcas
 *  escrevem-se como estão no modelo, `{{NOME}}`. */
export function textoSimples(linhas: Linha[]): string {
  return linhas.map((l) => {
    switch (l.tipo) {
      case "texto": return l.texto;
      case "forte":
      case "enfase":
      case "ligacao": return textoSimples(l.filhos);
      case "imagem": return "";
      case "marca": return `{{${l.nome}}}`;
    }
  }).join("");
}

/* O princípio de cada bloco que não é um parágrafo. */
const TITULO = /^ {0,3}(#{1,6})(?:\s+(.*))?$/;
const SEPARADOR = /^ {0,3}([-*_])(\s*\1){2,}\s*$/;
const ITEM = /^ {0,3}([*+-]|\d{1,9}[.)])\s+(.*)$/;

/** Lê um modelo inteiro. */
export function lerMarkdown(fonte: string): Bloco[] {
  /* A tabulação vertical (U+000B) é a quebra de linha manual do Google Docs
     onde o Markdown não tem como a escrever: dentro de uma célula, entre
     "Máquina de lavar roupa" e "(Caso exista)", no 5.2 do Regulamento Interno.
     Junta-se com um espaço, como as quebras de linha de um parágrafo; no PDF
     seria um carácter que a Exo não tem. Nenhum modelo de contrato a tem. */
  const linhas = fonte.replace(/\r\n?/g, "\n").replace(/\v/g, " ").split("\n");

  /* As definições de referência saem primeiro, de onde estiverem: nos modelos
     de quarto vêm no fim, depois das imagens que as usam. Uma delas tem 42 mil
     caracteres de PNG numa linha só. */
  const referencias = new Map<string, string>();
  const corpo: string[] = [];
  for (const linha of linhas) {
    const definicao = /^ {0,3}\[([^\]^][^\]]*)\]:\s*<?([^\s>]+)>?\s*$/.exec(linha);
    if (definicao) referencias.set(definicao[1].trim().toLowerCase(), definicao[2]);
    else corpo.push(linha);
  }
  const lerLinha = (texto: string) => lerTextoEmLinha(texto, referencias);

  const blocos: Bloco[] = [];
  let paragrafo: string[] = [];
  let lista: { ordenada: boolean; itens: string[][] } | null = null;
  /* Um item aceita linhas de continuação até à primeira linha em branco. Depois
     dela, só uma linha recuada continua o item; uma encostada à margem fecha a
     lista e começa um parágrafo. */
  let itemAberto = false;
  let tabela: { alinhamentos: Alinhamento[]; cabecalho: string[]; corpo: string[][] } | null = null;

  const fecharParagrafo = () => {
    if (paragrafo.length === 0) return;
    blocos.push({ tipo: "paragrafo", conteudo: lerLinha(paragrafo.join(" ")) });
    paragrafo = [];
  };
  const fecharTabela = () => {
    if (!tabela) return;
    const colunas = tabela.alinhamentos.length;
    /* Uma fila com células a menos fica com as que faltam vazias, e uma com
       células a mais perde as que sobram, como na norma GFM: a coluna é a do
       cabeçalho. */
    const acerto = (celulas: string[]) => Array.from({ length: colunas }, (_, i) => lerLinha(celulas[i] ?? ""));
    blocos.push({
      tipo: "tabela",
      alinhamentos: tabela.alinhamentos,
      cabecalho: acerto(tabela.cabecalho),
      corpo: tabela.corpo.map(acerto),
    });
    tabela = null;
  };
  const fecharLista = () => {
    if (!lista) return;
    blocos.push({
      tipo: "lista",
      ordenada: lista.ordenada,
      itens: lista.itens.map((item) => lerLinha(item.join(" "))),
    });
    lista = null;
    itemAberto = false;
  };

  for (const original of corpo) {
    const linha = original.replace(/\s+$/, "");

    if (linha.trim() === "") {
      fecharParagrafo();
      fecharTabela();
      itemAberto = false;
      continue;
    }

    /* Uma tabela continua enquanto as linhas tiverem barras e não abrirem um
       título nem um item. A norma GFM leva para a tabela qualquer linha até à
       primeira em branco, mesmo sem barras; aqui uma linha sem barras fecha-a e
       segue o seu caminho, que é o que um ponto do Regulamento encostado a uma
       tabela quer dizer. */
    if (tabela) {
      if (temBarra(linha) && !TITULO.test(linha) && !ITEM.test(linha)) {
        tabela.corpo.push(partirEmCelulas(linha));
        continue;
      }
      fecharTabela();
    }

    /* A linha de alinhamento debaixo da última linha de um parágrafo, com as
       mesmas colunas, faz dessa linha o cabeçalho de uma tabela, e o resto do
       parágrafo fica parágrafo. Sem a linha de alinhamento não há tabela: é
       por isso que "1. CLÁUSULA PRIMEIRA | OBJETO DO CONTRATO", com a sua
       barra, continua a ser o que era. */
    const alinhamentos = paragrafo.length > 0 ? lerAlinhamentos(linha) : null;
    if (alinhamentos) {
      const ultima = paragrafo[paragrafo.length - 1];
      const cabecalho = partirEmCelulas(ultima);
      if (temBarra(ultima) && cabecalho.length === alinhamentos.length) {
        paragrafo.pop();
        fecharParagrafo();
        tabela = { alinhamentos, cabecalho, corpo: [] };
        continue;
      }
    }

    const titulo = TITULO.exec(linha);
    if (titulo) {
      fecharParagrafo();
      fecharLista();
      const texto = (titulo[2] ?? "").trim();
      /* "### " sem nada, que os modelos de quarto trazem antes do Anexo I, não
         é título nenhum. */
      if (texto) blocos.push({ tipo: "titulo", nivel: titulo[1].length, conteudo: lerLinha(texto) });
      continue;
    }

    if (SEPARADOR.test(linha)) {
      fecharParagrafo();
      fecharLista();
      blocos.push({ tipo: "separador" });
      continue;
    }

    const item = ITEM.exec(linha);
    if (item) {
      fecharParagrafo();
      const ordenada = /\d/.test(item[1]);
      if (!lista || lista.ordenada !== ordenada) {
        fecharLista();
        lista = { ordenada, itens: [] };
      }
      lista.itens.push([item[2].trim()]);
      itemAberto = true;
      continue;
    }

    if (lista) {
      const ultimo = lista.itens[lista.itens.length - 1];
      if (itemAberto || /^\s{2,}/.test(original)) {
        ultimo.push(linha.trim());
        itemAberto = true;
        continue;
      }
      fecharLista();
    }
    paragrafo.push(linha.trim());
  }
  fecharParagrafo();
  fecharLista();
  fecharTabela();
  return blocos;
}

/* --------------------------------------------------------------------------
   As tabelas
   --------------------------------------------------------------------------
   As do Regulamento Interno são tabelas GFM simples — o cabeçalho, a linha de
   alinhamento e as filas, com barras nas pontas —, e é isso que se lê: sem
   tabelas dentro de listas nem de citações, que os modelos não têm. Uma barra
   escapada (`\|`) é texto da célula, e a barra sai no `lerTextoEmLinha`, como
   qualquer escape. */

/** Se a linha tem uma barra que não esteja escapada. */
function temBarra(linha: string): boolean {
  for (let i = 0; i < linha.length; i++) {
    if (linha[i] === "\\") i++;
    else if (linha[i] === "|") return true;
  }
  return false;
}

/** As células de uma linha de tabela, aparadas, sem as barras das pontas. O
 *  texto de cada uma vem como está no modelo, com os escapes, para o
 *  `lerTextoEmLinha` o ler como o de um parágrafo. */
function partirEmCelulas(linha: string): string[] {
  const celulas: string[] = [];
  let atual = "";
  let fechouComBarra = false;
  const texto = linha.trim();
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    fechouComBarra = false;
    if (c === "\\" && i + 1 < texto.length) {
      atual += c + texto[i + 1];
      i++;
    } else if (c === "|") {
      celulas.push(atual.trim());
      atual = "";
      fechouComBarra = true;
    } else {
      atual += c;
    }
  }
  if (!fechouComBarra) celulas.push(atual.trim());
  /* A barra da ponta esquerda abre a primeira célula, e não fecha uma vazia. */
  if (texto.startsWith("|")) celulas.shift();
  return celulas;
}

/** Os alinhamentos de uma linha de alinhamento (`| :---- | ---: |`), ou `null`
 *  se a linha não o for. Tem de ter uma barra, como a do cabeçalho: sem ela,
 *  `---` é um separador. */
function lerAlinhamentos(linha: string): Alinhamento[] | null {
  if (!temBarra(linha)) return null;
  const celulas = partirEmCelulas(linha);
  if (celulas.length === 0) return null;
  const alinhamentos: Alinhamento[] = [];
  for (const celula of celulas) {
    const m = /^(:?)-+(:?)$/.exec(celula);
    if (!m) return null;
    alinhamentos.push(m[1] && m[2] ? "centro" : m[2] ? "direita" : "esquerda");
  }
  return alinhamentos;
}

/* --------------------------------------------------------------------------
   O texto dentro de um bloco
   ------------------------------------------------------------------------ */

function lerTextoEmLinha(fonte: string, referencias: Map<string, string>): Linha[] {
  const saida: Linha[] = [];
  let texto = "";
  const despejar = () => {
    if (!texto) return;
    saida.push(...ligarEnderecosSoltos(texto));
    texto = "";
  };

  let i = 0;
  while (i < fonte.length) {
    const c = fonte[i];

    if (c === "\\" && i + 1 < fonte.length && ESCAPAVEL.test(fonte[i + 1])) {
      texto += fonte[i + 1];
      i += 2;
      continue;
    }

    if (fonte.startsWith("{{", i)) {
      const fim = fonte.indexOf("}}", i + 2);
      const dentro = fim > i + 2 ? fonte.slice(i + 2, fim) : "";
      if (dentro && !dentro.includes("{")) {
        despejar();
        saida.push({ tipo: "marca", nome: dentro.replace(/\\(.)/g, "$1").trim() });
        i = fim + 2;
        continue;
      }
    }

    if (c === "!" && fonte[i + 1] === "[") {
      const lido = lerReferenciaOuEndereco(fonte, i + 1, referencias);
      if (lido) {
        despejar();
        if (imagemSegura(lido.endereco)) {
          saida.push({
            tipo: "imagem",
            endereco: lido.endereco,
            alt: semEscapes(lido.rotulo),
            ...(lido.referencia ? { referencia: lido.referencia } : {}),
          });
        }
        i = lido.fim;
        continue;
      }
    }

    if (c === "[") {
      const lido = lerReferenciaOuEndereco(fonte, i, referencias);
      if (lido) {
        despejar();
        const filhos = lerTextoEmLinha(lido.rotulo, referencias);
        if (ligacaoSegura(lido.endereco)) saida.push({ tipo: "ligacao", endereco: lido.endereco, filhos });
        else saida.push(...filhos);
        i = lido.fim;
        continue;
      }
    }

    if (c === "*") {
      const lido = lerEnfase(fonte, i, referencias);
      if (lido) {
        despejar();
        saida.push(lido.no);
        i = lido.fim;
        continue;
      }
      /* Uma série de asteriscos que não abre nada é texto, e passa-se inteira:
         partida, o segundo asterisco tentava abrir sozinho e casava com o
         fecho de outra coisa. */
      let n = 0;
      while (fonte[i + n] === "*") n++;
      texto += fonte.slice(i, i + n);
      i += n;
      continue;
    }

    texto += c;
    i++;
  }
  despejar();
  return saida;
}

const semEscapes = (texto: string) => texto.replace(/\\([!-/:-@[-`{-~])/g, "$1");

/** Abre em `inicio` uma série de 1 a 3 asteriscos seguida de texto, e fecha
 *  na primeira série do mesmo tamanho que venha logo a seguir a texto. As
 *  séries de outro tamanho que encontra pelo caminho são ênfases lá de dentro
 *  ("**negrito com *itálico* dentro**") e saltam-se; as marcas e os escapes
 *  também, para um `**{{NOME}}**` ou um `**1\.**` fecharem onde devem. */
function lerEnfase(fonte: string, inicio: number, referencias: Map<string, string>) {
  let n = 0;
  while (fonte[inicio + n] === "*") n++;
  if (n > 3) return null;
  const aSeguir = fonte[inicio + n];
  if (!aSeguir || /\s/.test(aSeguir)) return null;

  let j = inicio + n;
  while (j < fonte.length) {
    if (fonte[j] === "\\") { j += 2; continue; }
    if (fonte.startsWith("{{", j)) {
      const fim = fonte.indexOf("}}", j + 2);
      if (fim > 0) { j = fim + 2; continue; }
    }
    if (fonte[j] === "*") {
      let m = 0;
      while (fonte[j + m] === "*") m++;
      if (m === n && !/\s/.test(fonte[j - 1])) {
        const filhos = lerTextoEmLinha(fonte.slice(inicio + n, j), referencias);
        const no: Linha = n === 1
          ? { tipo: "enfase", filhos }
          : n === 2
            ? { tipo: "forte", filhos }
            : { tipo: "forte", filhos: [{ tipo: "enfase", filhos }] };
        return { no, fim: j + m };
      }
      j += m;
      continue;
    }
    j++;
  }
  return null;
}

/** `[rótulo](endereço)`, `[rótulo][referência]` ou `[rótulo][]`, com o `[` em
 *  `inicio`. O atalho `[referência]` sozinho não se lê, de propósito: num
 *  contrato há parênteses rectos que não são ligações. */
function lerReferenciaOuEndereco(fonte: string, inicio: number, referencias: Map<string, string>) {
  let profundidade = 0;
  let j = inicio;
  for (; j < fonte.length; j++) {
    if (fonte[j] === "\\") { j++; continue; }
    if (fonte[j] === "[") profundidade++;
    else if (fonte[j] === "]" && --profundidade === 0) break;
  }
  if (j >= fonte.length) return null;
  const rotulo = fonte.slice(inicio + 1, j);

  if (fonte[j + 1] === "(") {
    const fim = fonte.indexOf(")", j + 2);
    if (fim < 0) return null;
    const endereco = semEscapes(fonte.slice(j + 2, fim).trim().replace(/^<|>$/g, "").split(/\s+/)[0] ?? "");
    return endereco ? { rotulo, endereco, fim: fim + 1 } : null;
  }
  if (fonte[j + 1] === "[") {
    const fim = fonte.indexOf("]", j + 2);
    if (fim < 0) return null;
    const chave = (fonte.slice(j + 2, fim) || rotulo).trim().toLowerCase();
    const endereco = referencias.get(chave);
    return endereco ? { rotulo, endereco, fim: fim + 1, referencia: chave } : null;
  }
  return null;
}

function ligarEnderecosSoltos(texto: string): Linha[] {
  const pecas: Linha[] = [];
  let desde = 0;
  for (const m of texto.matchAll(ENDERECO_SOLTO)) {
    const em = m.index ?? 0;
    if (em > desde) pecas.push({ tipo: "texto", texto: texto.slice(desde, em) });
    pecas.push({ tipo: "ligacao", endereco: m[0], filhos: [{ tipo: "texto", texto: m[0] }] });
    desde = em + m[0].length;
  }
  if (desde < texto.length) pecas.push({ tipo: "texto", texto: texto.slice(desde) });
  return pecas;
}
