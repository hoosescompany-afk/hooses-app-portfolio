import { Document, Font, Image, Link, Page, StyleSheet, Text, View, pdf } from "@react-pdf/renderer";
import { Fragment } from "react";
import type { ReactNode } from "react";
import type { FonteDoRegulamento } from "../../dados/seed";
import { preencherDocumento } from "../documento";
import type { AssinaturaNoContrato, BlocoDoDocumento, DocumentoPreenchido, Peca } from "../documento";
import { anexoDoContrato, preencherRegulamento } from "../regulamento";
import { assinaturasNasLinhas } from "./assinaturas";
import type { AssinaturasNasLinhas } from "./assinaturas";
import type { CoresDoPdf } from "./cores";
import type { ContratoParaPdf } from "./index";
import { Logotipo } from "./logotipo";
import { paraOPdf, pedacosDoEndereco, umaPalavraSo } from "./tipografia";

/** O contrato em PDF: a árvore do documento preenchido (`DocumentoPreenchido`,
 *  de `preencherDocumento`) escrita em papel A4 com o `@react-pdf/renderer`, com
 *  texto verdadeiro — que se seleciona, se pesquisa e se lê em voz alta —, a Exo
 *  embutida e o número das páginas.
 *
 *  **É o módulo pesado**: traz a biblioteca, que traz o motor de paginação, e o
 *  `documento.ts`, que traz os quatro modelos. Só se carrega por `import()`,
 *  dentro de `pdfDoContrato` (`index.ts`); ninguém precisa dele para ver a app.
 *
 *  O PDF é outra forma de mostrar a mesma árvore, e mais nada: o conteúdo, as
 *  correções aos modelos e as faltas são todos do `documento.ts`.
 *
 *  **A identidade é a da folha do contrato que a app mostrava no ecrã** até o
 *  documento passar a ser o PDF, a 11 de outubro de 2026, passada para papel:
 *  as medidas em px dos tokens que essa folha usava, a 0,75 pt cada, que é como
 *  o browser as imprimia; as margens de 20, 20 e 22 mm da folha de impressão; o
 *  logótipo à cabeça com o filete por baixo; os títulos com os pesos, as caixas
 *  e os espaçamentos de lá; as faltas no sítio delas, com o fundo âmbar; e
 *  "Página N de M" no rodapé, à direita. As cores chegam já lidas dos tokens
 *  (`cores.ts`), e a letra já com o endereço de cada ficheiro (`letra.ts` no
 *  browser, os caminhos no disco no script de verificação).
 *
 *  **Desenha também tabelas** (`tabela`, desde 11 de outubro de 2026), que
 *  nenhum contrato tem e o Regulamento Interno tem.
 *
 *  **E o Regulamento Interno de cada casa** (caderno
 *  `docs/cadernos/2026-10-07-regulamento-da-casa.md`, secção 4): no PDF de
 *  todos os contratos, depois da última página, a começar numa página nova e
 *  com o número do anexo à cabeça (`gerarPdf`); e sozinho, para o endereço do
 *  regulamento de cada casa (`gerarPdfDoRegulamento`). Um ficheiro feito de
 *  partes que começam cada uma numa página nova com o papel timbrado
 *  (`pdfDasPartes`), e "Página N de M" a correr o ficheiro inteiro.
 *
 *  **E a assinatura guardada de cada proprietário** (caderno
 *  `docs/cadernos/2026-10-07-casa-configuravel.md`, secção 3-A, 12 de outubro
 *  de 2026): no contrato gerado, a imagem dela na linha onde o Senhorio assina
 *  (`assinaturasNasLinhas`), com o que o modelo lá escreve por baixo, como nas
 *  outras linhas — "Senhorio" nos de quarto, "Senhorio: nome" nos de casa
 *  inteira. O texto não muda, e sem assinaturas o PDF sai como saía. */

/** Onde está cada ficheiro da Exo: um endereço no browser, um caminho no disco
 *  em Node. */
export type LetraDoPdf = {
  regular: string;
  medio: string;
  seminegrito: string;
  negrito: string;
  italico: string;
  /** O negrito dentro do itálico. */
  seminegritoItalico: string;
};

export type OpcoesDoMotor = { cores: CoresDoPdf; letra: LetraDoPdf };

/* --- A letra ------------------------------------------------------------------ */

const FAMILIA = "Exo";

/** O nome com que a família está registada na biblioteca, ou `null` antes do
 *  primeiro PDF e depois de um que falhou (`esquecerLetra`). */
let familiaRegistada: string | null = null;
let registos = 0;

/** A família regista-se na primeira vez que se gera um PDF desde que a app
 *  abriu: a biblioteca guarda-a, e os ficheiros, depois de descarregados,
 *  ficam com ela. É por isso que o primeiro PDF demora e os seguintes não.
 *
 *  Devolve o nome com que ficou: "Exo" e, depois de uma falha, "Exo-2",
 *  "Exo-3"… Quem gera passa-o aos estilos e ao medidor, e não o volta a ler,
 *  para dois PDF a gerar ao mesmo tempo não trocarem de família a meio. */
function registarLetra(letra: LetraDoPdf): string {
  if (familiaRegistada) return familiaRegistada;
  registos += 1;
  const familia = registos === 1 ? FAMILIA : `${FAMILIA}-${registos}`;
  Font.register({
    family: familia,
    fonts: [
      { src: letra.regular, fontWeight: 400 },
      { src: letra.medio, fontWeight: 500 },
      { src: letra.seminegrito, fontWeight: 600 },
      { src: letra.negrito, fontWeight: 700 },
      { src: letra.italico, fontWeight: 400, fontStyle: "italic" },
      { src: letra.seminegritoItalico, fontWeight: 600, fontStyle: "italic" },
    ],
  });
  Font.registerHyphenationCallback(umaPalavraSo);
  familiaRegistada = familia;
  return familia;
}

/** Depois de um PDF que falhou, a família fica esquecida, e o seguinte
 *  regista-a de novo, com outro nome.
 *
 *  A biblioteca (`@react-pdf/font` 4.1) guarda a primeira tentativa de
 *  carregar cada ficheiro, mesmo a que falhou, e nunca a repete; e um segundo
 *  registo com o mesmo nome junta ficheiros atrás dos que falharam, que
 *  continuam a ser os escolhidos. Sem isto, um ficheiro da letra que não
 *  chegasse uma vez — a rede que caiu a meio — fazia falhar todos os PDF até
 *  se recarregar a página, quando o aviso do ecrã manda tentar outra vez. Com
 *  outro nome, a biblioteca vai buscar os seis de novo (os que já tinham
 *  chegado vêm, em regra, da cache do browser).
 *
 *  Esquece-se em qualquer falha, e não só nas da letra, porque a biblioteca
 *  não diz de onde veio o erro; o preço é ir buscar outra vez a letra no PDF
 *  seguinte. Só se esquece a família de quem falhou: se entretanto outro PDF
 *  já registou outra, essa fica. */
function esquecerLetra(familia: string) {
  if (familiaRegistada === familia) familiaRegistada = null;
}

/* --- Sem hífenes ------------------------------------------------------------- */

/** Nenhuma linha parte onde não há espaço, e por isso nenhuma ganha um hífen.
 *
 *  O texto de um bloco chega à biblioteca aos pedaços, um por peça — cada
 *  valor, negrito, falta e ligação é um filho do `Text` —, e a biblioteca
 *  (`@react-pdf/textkit` 4.9) põe entre dois pedaços seguidos sem espaço no
 *  meio um ponto de separação silábica, onde a linha pode partir com um hífen.
 *  Partia: "NIF 246813572-" no fim de uma linha e ", residente no imóvel
 *  locado" no princípio da seguinte, ou "solteira-,". Num contrato é texto que
 *  não se assinou. A separação silábica já está desligada dentro das palavras
 *  (`umaPalavraSo`); esta fecha-a entre os pedaços.
 *
 *  10 000 é o infinito do algoritmo de quebra (Knuth e Plass): uma penalidade
 *  desse tamanho é uma quebra proibida, e a linha só parte nos espaços. A
 *  biblioteca lê-a só no `Text` de fora, o que se pagina, e por isso vai em
 *  todos os de bloco — títulos, parágrafos, itens, a assinatura e o rodapé.
 *  Fecha também o hífen dos espaços seguidos, que o `paraOPdf` já junta. */
const SEM_HIFENES = 10000;

/* --- As medidas -------------------------------------------------------------- */

/** Um px de CSS em pontos: 96 px por polegada, 72 pt. Os tokens da folha estão
 *  em px, e é assim que o browser os imprimia. */
const px = (n: number) => n * 0.75;
const MM = 72 / 25.4;

/** A folha A4, ao alto, que é o `size="A4"` da página. */
const A4 = { largura: 210 * MM, altura: 297 * MM };

/** As margens da folha de impressão: 20 mm em cima e dos lados, 22 em baixo,
 *  onde vive o número da página. */
const MARGEM = { cima: 20 * MM, lados: 20 * MM, baixo: 22 * MM };

/** O corpo a 12 pt, os 16 px de `--o-text-lg`: texto contratual de adesão, que
 *  o DL 446/85 não deixa abaixo dos 11 pt. A entrelinha é a da biblioteca,
 *  `--o-leading-normal`. */
const CORPO = px(16);
const ENTRELINHA = 1.5;
const LINHA = CORPO * ENTRELINHA;

/** O título do contrato a 18 px (`--o-text-xl`), com o espaçamento entre
 *  letras `--o-tracking-wide`; as secções em caixa alta com o
 *  `--o-tracking-caps`; o título do contrato e as cláusulas com a entrelinha
 *  `--o-leading-snug`. */
const TITULO = px(18);
const ESPACAMENTO_DO_TITULO = TITULO * 0.02;
const ESPACAMENTO_DAS_SECCOES = CORPO * 0.09;
const ENTRELINHA_DOS_TITULOS = 1.32;

/** O vão entre dois blocos, `--o-space-5`. */
const VAO = px(12);

/** O recuo das alíneas e das listas, `--o-space-8`; numa lista numerada, o
 *  lugar do número, `--o-space-9`. */
const RECUO = px(24);
const MARCADOR = px(32);

/** A largura da linha: o A4 menos as margens dos lados. */
const LARGURA_DA_LINHA = A4.largura - 2 * MARGEM.lados;

/** Um parágrafo não deixa menos de três linhas no fundo de uma página
 *  (`orphans`) nem menos de três no cimo da seguinte (`widows`), como a folha
 *  de impressão pedia. */
const ORFAS = 3;
const VIUVAS = 3;

/** Uma linha de assinatura nunca fica sozinha no fundo de uma página: leva
 *  consigo a linha de baixo, que diz quem assina ("Senhorio",
 *  "Arrendatário"). */
const PRESENCA_DEPOIS_DA_ASSINATURA = VAO + LINHA;

/** A altura onde assenta uma assinatura guardada, por cima da linha: 56 px, 42
 *  pt, perto de 15 mm, que é a altura de uma assinatura à mão. Cabe no ar que
 *  a linha já tem por cima (`margemAntes`, 64 px), e por isso a linha não muda
 *  de sítio por levar uma assinatura. */
const ALTURA_DA_ASSINATURA = px(56);

/** A largura de uma linha de assinatura, 288 px, que é também a mais comprida
 *  que uma assinatura guardada pode ficar. */
const LARGURA_DA_ASSINATURA = px(96 * 3);

/** A grossura da linha de assinatura, 1 px. Conta na altura de uma linha com
 *  assinatura, que a biblioteca mede com o filete dentro. */
const FILETE_DA_ASSINATURA = px(1);

/** Quanto o traço desce abaixo da linha, como desce o de quem assina à mão:
 *  pousado em cima dela, rente, lia-se como um carimbo. */
const DESCIDA_DA_ASSINATURA = px(4);

/** Uma imagem de um modelo no tamanho do ecrã, até aos 384 px que a folha lhe
 *  deixa. Hoje nenhuma chega cá: os códigos QR do Regulamento Interno saem
 *  pelas `CORRECOES_AOS_MODELOS` antes de o Markdown ser lido, porque o
 *  regulamento vai anexo no mesmo PDF, e a assinatura "Uma casa: Hooses"
 *  desenha-se em vectores (`imagemDaFigura`). Fica para a imagem que um modelo
 *  venha a trazer. */
const LARGURA_MAXIMA_DA_IMAGEM = px(96 * 4);

/** O espaço entre os pedaços de um endereço partido (`pedacosDoEndereco`): um
 *  espaço normal, que é o único onde o motor de texto parte a linha, em letra
 *  tão pequena que não se vê — 0,1 pt. */
const LETRA_DO_PONTO_DE_QUEBRA = 0.1;

/** O recuo da falta, o `padding: 0 6px` do realce no ecrã: um espaço de
 *  pontuação e um fino, que a Exo tem e que não partem a linha. A biblioteca
 *  não dá recuo a um pedaço de texto dentro de uma linha. */
const RECUO_DA_FALTA = "\u2008\u2009";

const estilos = (cores: CoresDoPdf, familia: string) => StyleSheet.create({
  pagina: {
    paddingTop: MARGEM.cima,
    paddingHorizontal: MARGEM.lados,
    paddingBottom: MARGEM.baixo,
    fontFamily: familia,
    fontSize: CORPO,
    lineHeight: ENTRELINHA,
    color: cores.tinta,
    /* Sem as ligaduras da Exo ("fi", "fl"): a biblioteca escreve o glifo de
       uma ligadura como dois caracteres de uma vez, e há leitores de PDF que só
       ficam com o primeiro — "fns" onde se assinou "fins", "certifcado" — e já
       não se encontra o que se procura nem se copia o que se lê. Um contrato
       tem de dizer o que diz em qualquer leitor, e um f e um i separados vêem-se
       quase iguais. Os algarismos tabulares da folha (`tabular-nums`) não têm
       tradução: a Exo não traz a variante tabular (`tnum`), e no ecrã a regra
       também não muda nada. */
    fontFeatureSettings: { liga: false },
  },
  /* O papel timbrado: o logótipo a 32 px (`--o-space-9`), com o filete por
     baixo, a 20 px (`--o-space-7`). */
  cabecalho: {
    flexDirection: "row",
    alignItems: "center",
    paddingBottom: px(20),
    borderBottomWidth: px(1),
    borderBottomStyle: "solid",
    borderBottomColor: cores.filete,
  },
  documento: {
    fontSize: TITULO,
    fontWeight: 700,
    lineHeight: ENTRELINHA_DOS_TITULOS,
    letterSpacing: ESPACAMENTO_DO_TITULO,
    color: cores.titulo,
  },
  subtitulo: { color: cores.subtitulo },
  seccao: {
    fontWeight: 700,
    letterSpacing: ESPACAMENTO_DAS_SECCOES,
    textTransform: "uppercase",
    color: cores.titulo,
  },
  clausula: { fontWeight: 700, lineHeight: ENTRELINHA_DOS_TITULOS, color: cores.clausula },
  /* As alíneas recuadas: a letra é o marcador. */
  alinea: { paddingLeft: RECUO },
  lista: { paddingLeft: RECUO, gap: px(6) },
  listaOrdenada: { gap: px(6) },
  itemOrdenado: { flexDirection: "row" },
  marcador: { width: MARCADOR, paddingRight: px(8), textAlign: "right" },
  textoDoItem: { flex: 1 },
  separador: { borderTopWidth: px(1), borderTopStyle: "solid", borderTopColor: cores.filete },
  /* As linhas para assinar, lado a lado quando são duas, com 288 px cada. */
  assinaturas: { flexDirection: "row", flexWrap: "wrap", gap: px(24) },
  linhaDeAssinatura: {
    width: LARGURA_DA_ASSINATURA,
    flexShrink: 1,
    borderBottomWidth: FILETE_DA_ASSINATURA,
    borderBottomStyle: "solid",
    borderBottomColor: cores.tinta,
  },
  /* A linha que leva uma assinatura guardada: com a altura onde ela assenta,
     e a imagem encostada ao fundo, sobre a linha. */
  linhaComAssinatura: { height: ALTURA_DA_ASSINATURA + FILETE_DA_ASSINATURA, justifyContent: "flex-end" },
  figura: { flexDirection: "row", flexWrap: "wrap", gap: px(16) },
  /* As tabelas (`medirTabela`): cada fila com o filete por baixo, menos a
     última. */
  filaDaTabela: {
    flexDirection: "row",
    borderBottomWidth: FILETE,
    borderBottomStyle: "solid",
    borderBottomColor: cores.filete,
  },
  ultimaFilaDaTabela: { borderBottomWidth: 0 },
  celula: { paddingVertical: RESPIRO_DA_CELULA },
  textoDoCabecalho: { fontWeight: 600, color: cores.clausula },
  ligacao: { color: cores.clausula, textDecoration: "underline" },
  pontoDeQuebra: { fontSize: LETRA_DO_PONTO_DE_QUEBRA },
  falta: { backgroundColor: cores.fundoDaFalta, color: cores.falta, fontWeight: 600 },
  /* "Página N de M" a 12 px (`--o-text-xs`), em tinta clara, encostado à
     direita e ao meio da margem de baixo, onde o browser o punha.

     Posto pelo topo e não pelo fundo da folha: com `bottom`, a biblioteca
     (4.9) entra num ciclo de páginas quando o último bloco do contrato passa
     sozinho para uma página nova — o separador que os modelos de quarto põem
     entre as duas imagens do fim —, e a geração falha. Pelo topo dá o mesmo
     sítio e não falha. */
  rodape: {
    position: "absolute",
    left: MARGEM.lados,
    right: MARGEM.lados,
    top: A4.altura - MARGEM.baixo / 2 - px(12) / 2,
    fontSize: px(12),
    lineHeight: 1,
    textAlign: "right",
    color: cores.rodape,
  },
});

type Estilos = ReturnType<typeof estilos>;

/* --- As imagens --------------------------------------------------------------- */

/** A largura e a altura, em píxeis, de uma imagem PNG ou JPEG, lidas do
 *  cabeçalho do ficheiro. A biblioteca, sem medidas, estica a imagem à largura
 *  da linha; a folha mostra-as no tamanho delas. */
function dimensoes(bytes: Uint8Array): { largura: number; altura: number } | null {
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes.length >= 24) {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return { largura: v.getUint32(16), altura: v.getUint32(20) };
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let i = 2;
    while (i + 8 < bytes.length) {
      if (bytes[i] !== 0xff) { i += 1; continue; }
      const marca = bytes[i + 1];
      /* Os SOF, que dizem as medidas; o C4, o C8 e o CC têm o mesmo prefixo e
         são outra coisa. */
      if (marca >= 0xc0 && marca <= 0xcf && marca !== 0xc4 && marca !== 0xc8 && marca !== 0xcc) {
        return { altura: (bytes[i + 5] << 8) | bytes[i + 6], largura: (bytes[i + 7] << 8) | bytes[i + 8] };
      }
      i += 2 + ((bytes[i + 2] << 8) | bytes[i + 3]);
    }
  }
  return null;
}

/** Uma imagem embutida que a biblioteca saiba embutir, com as medidas dela em
 *  píxeis. A biblioteca só embute PNG e JPEG, e um GIF, um WebP ou um endereço
 *  da web ficavam a meio caminho — um endereço obrigava a ir buscá-lo a outro
 *  sítio a cada PDF. Esses ficam de fora do papel. */
function lerImagem(endereco: string): { src: string; largura: number; altura: number } | null {
  const dados = /^data:image\/(png|jpe?g);base64,([A-Za-z0-9+/=\s]+)$/.exec(endereco);
  if (!dados) return null;
  const base64 = dados[2].replace(/\s/g, "");
  const medidas = dimensoes(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)));
  if (!medidas || medidas.largura <= 0 || medidas.altura <= 0) return null;
  return { src: `data:image/${dados[1]};base64,${base64}`, ...medidas };
}

/** Uma imagem de um modelo, no tamanho do ecrã. Os modelos só trazem PNG
 *  embutidos, que o `markdown.ts` já filtrou (`imagemSegura`). */
function medidasDaImagem(endereco: string): { src: string; largura: number; altura: number } | null {
  const lida = lerImagem(endereco);
  if (!lida) return null;
  const largura = Math.min(px(lida.largura), LARGURA_MAXIMA_DA_IMAGEM);
  return { src: lida.src, largura, altura: (largura * lida.altura) / lida.largura };
}

function imagem({ endereco }: { endereco: string }, chave: number): ReactNode {
  const medidas = medidasDaImagem(endereco);
  if (!medidas) return null;
  return <Image key={chave} src={medidas.src} style={{ width: medidas.largura, height: medidas.altura }} />;
}

/* --- A assinatura da Hooses ------------------------------------------------------ */

/** A marca, no modelo, da imagem "Uma casa: Hooses" que fecha os dois modelos de
 *  quarto (`![][image2]`). No modelo é um PNG de 208 × 50 px, que no papel se
 *  esticava e pixelizava; o Bruno, a 11 de outubro de 2026: "eu já partilhei o
 *  logo em vetor para evitar pixelizações destas". Reconhece-se pela marca e
 *  não pelo conteúdo, e o modelo não muda: no lugar da imagem vai "Uma casa:" na
 *  Exo, em itálico como na imagem, e o logótipo vectorial do cabeçalho, à mesma
 *  altura. Chega sempre num parágrafo só dela, e por isso numa figura; dentro de
 *  uma frase ficaria a imagem, que um `View` não entra num `Text`. */
const MARCA_DA_ASSINATURA_DA_HOOSES = "image2";

/** O logótipo a 32 px (`--o-space-9`), à cabeça do contrato e na assinatura do
 *  fim. */
const ALTURA_DO_LOGOTIPO = px(32);

const eAAssinaturaDaHooses = (im: { referencia?: string }) => im.referencia === MARCA_DA_ASSINATURA_DA_HOOSES;

/** Uma imagem de uma figura: a assinatura da Hooses em vectores, ou a imagem do
 *  modelo como vem. */
function imagemDaFigura(im: { endereco: string; referencia?: string }, chave: number): ReactNode {
  if (!eAAssinaturaDaHooses(im)) return imagem(im, chave);
  return (
    <View key={chave} style={{ flexDirection: "row", alignItems: "center", gap: px(8) }}>
      <Text style={{ fontStyle: "italic" }} hyphenationPenalty={SEM_HIFENES}>Uma casa:</Text>
      <Logotipo altura={ALTURA_DO_LOGOTIPO} />
    </View>
  );
}

/** A altura de uma imagem de uma figura, para a figura não ficar sozinha no fim
 *  de uma página. */
const alturaNaFigura = (im: { endereco: string; referencia?: string }) =>
  (eAAssinaturaDaHooses(im) ? Math.max(ALTURA_DO_LOGOTIPO, LINHA) : medidasDaImagem(im.endereco)?.altura ?? 0);

/* --- As assinaturas guardadas ------------------------------------------------------ */

/** A assinatura guardada de um proprietário, do tamanho de uma assinatura à
 *  mão: tão alta quanto a zona onde assenta (`ALTURA_DA_ASSINATURA`), ou menos
 *  se for tão comprida que não caiba na `larguraMaxima`. Vai em PNG, com o
 *  fundo transparente, tal como se guardou: a biblioteca embute os píxeis
 *  todos, e uma assinatura de 1200 píxeis fica a 400 por polegada ou mais. Uma
 *  imagem que não se deixe ler fica de fora, e a linha fica em branco, para se
 *  assinar à mão — que é o que a linha era antes. */
function imagemDaAssinatura(a: AssinaturaNoContrato, larguraMaxima: number, estilo: Record<string, number>): ReactNode {
  const lida = lerImagem(a.imagem);
  if (!lida) return null;
  const escala = Math.min(larguraMaxima / lida.largura, ALTURA_DA_ASSINATURA / lida.altura);
  return <Image src={lida.src} style={{ width: lida.largura * escala, height: lida.altura * escala, ...estilo }} />;
}

/* --- As peças de texto ---------------------------------------------------- */

type Contexto = {
  e: Estilos;
  /** O negrito do modelo no corpo é o semi-negrito (600) da folha; num título,
   *  que já é negrito, não fica mais leve do que o resto (700). */
  pesoDoForte: 600 | 700;
  /** Dentro de uma ligação, um endereço pode partir-se (`pedacosDoEndereco`). */
  naLigacao: boolean;
};

function pecas(lista: Peca[], c: Contexto): ReactNode[] {
  return lista.map((p, i) => peca(p, c, i));
}

function peca(p: Peca, c: Contexto, chave: number): ReactNode {
  switch (p.tipo) {
    case "texto":
    case "valor": {
      const texto = paraOPdf(p.texto);
      if (!c.naLigacao) return texto;
      const pedacos = pedacosDoEndereco(texto);
      if (pedacos.length === 1) return texto;
      return (
        <Text key={chave}>
          {pedacos.flatMap((pedaco, i) => (i === 0
            ? [pedaco]
            : [<Text key={`q${i}`} style={c.e.pontoDeQuebra}> </Text>, pedaco]))}
        </Text>
      );
    }
    case "forte":
      return <Text key={chave} style={{ fontWeight: c.pesoDoForte }}>{pecas(p.filhos, c)}</Text>;
    case "enfase":
      return <Text key={chave} style={{ fontStyle: "italic" }}>{pecas(p.filhos, c)}</Text>;
    case "ligacao":
      return (
        <Link key={chave} src={p.endereco} style={c.e.ligacao}>
          {pecas(p.filhos, { ...c, naLigacao: true })}
        </Link>
      );
    case "imagem":
      return imagem(p, chave);
    case "falta":
      /* A frase inteira no sítio do valor, em destaque. A cor nunca vai
         sozinha: o texto diz o que falta. */
      return <Text key={chave} style={c.e.falta}>{RECUO_DA_FALTA}{paraOPdf(p.frase)}{RECUO_DA_FALTA}</Text>;
  }
}

/* --- Os blocos ------------------------------------------------------------------ */

/** O ar por cima de cada bloco, como na folha: o vão de uma pilha entre
 *  parágrafos, e mais por cima dos títulos do que por baixo, que pertencem ao
 *  que vem a seguir. */
function margemAntes(bloco: BlocoDoDocumento, primeiro: boolean): number {
  /* Por baixo do papel timbrado, `--o-space-10`. */
  if (primeiro) return px(40);
  switch (bloco.tipo) {
    case "titulo":
      if (bloco.papel === "seccao") return px(40);
      if (bloco.papel === "clausula") return px(32);
      return VAO;
    case "separador":
      return px(32);
    case "assinatura":
      /* O ar onde a assinatura assenta, `--o-space-12`. */
      return px(64);
    default:
      return VAO;
  }
}

/* --- Medir antes de paginar ------------------------------------------------- */

/* Um título nunca fica sozinho no fundo de uma página, e um parágrafo curto
   não parte. A biblioteca deixa pedir, a cada elemento, quanto tem de caber
   depois dele na mesma página (`minPresenceAhead`), e leva-o para a seguinte se
   não couber; mas não mede o que vem a seguir, e essa conta é nossa. Um vão e
   três linhas não chegavam: um título seguido de outro ("CLÁUSULAS" e logo "1.
   CLÁUSULA PRIMEIRA") ficava sozinho quando o segundo passava, e um título
   seguido de um parágrafo curto também, porque o parágrafo ia inteiro.

   Mede-se com a própria Exo, que a biblioteca carrega antes de paginar (e que
   depois já tem), e contam-se as linhas como as conta quem parte a linha à
   primeira oportunidade, só nos espaços normais. */

type Peso = 400 | 600 | 700;

/** A letra como a biblioteca a carrega, no pouco que aqui se usa. */
type LetraCarregada = {
  unitsPerEm: number;
  layout(texto: string, opcoes?: Record<string, boolean>): { advanceWidth: number };
};

/** A largura de um texto, em pontos. */
type Medir = (texto: string, peso: Peso, tamanho: number) => number;

/** O regular do corpo, o semi-negrito do negrito do corpo e das faltas, e o
 *  negrito dos títulos. O itálico mede-se pelo direito, que na Exo tem quase as
 *  mesmas larguras. */
const PESOS_MEDIDOS: readonly Peso[] = [400, 600, 700];

/* --- Os glifos sem carácter --------------------------------------------------- */

/** As seis letras da família, como se registam (`registarLetra`). */
const VARIANTES_DA_LETRA = [
  { fontWeight: 400 }, { fontWeight: 500 }, { fontWeight: 600 }, { fontWeight: 700 },
  { fontWeight: 400, fontStyle: "italic" }, { fontWeight: 600, fontStyle: "italic" },
] as const;

/** A letra como a biblioteca (`fontkit` 2) a guarda, no pouco que aqui se
 *  usa: os caracteres que tem, e o glifo de cada um. */
type LetraComCaracteres = {
  characterSet: number[];
  glyphForCodePoint(codigo: number): { codePoints: number[] } | null;
};

/** As letras já arrumadas, cada uma uma vez enquanto a app estiver aberta. */
const letrasArrumadas = new WeakSet<object>();

/** Cada glifo de cada letra já carregada fica com o carácter que é.
 *
 *  **Sem isto, um PDF estragava o seguinte.** A biblioteca das letras guarda
 *  cada glifo da primeira vez que o vê, com os caracteres dessa vez, e nunca
 *  mais os muda; e ao embutir a letra num PDF vai buscar as peças dos glifos
 *  compostos — o C do Ç, o A do Ã — sem carácter nenhum. Num regulamento cujos
 *  títulos tinham "INTERPRETAÇÃO" e nenhum C sozinho, o C do negrito ficava
 *  guardado assim, e no PDF seguinte, na mesma sessão, o motor de texto contava
 *  mal as letras de cada palavra: "APLICAÇÃO DE R" numa linha e "ESERVAS" na
 *  outra, e o texto do PDF a dizer "APLIVAÇÃO" (revisão de 11 de outubro de
 *  2026). Dentro do mesmo PDF não acontece, porque o texto todo se arruma antes
 *  de a letra se embutir.
 *
 *  Pedir o glifo de cada carácter que a letra tem deixa-os todos guardados com
 *  o seu, antes de o texto se arrumar e de a letra se embutir; um que já
 *  estivesse guardado sem carácter — uma letra carregada num PDF anterior, como
 *  o itálico, que só se carrega quando o texto o usa — ganha-o agora. Corre-se
 *  antes de cada PDF, e cada letra só se percorre uma vez. */
function arrumarGlifos(familia: string) {
  for (const variante of VARIANTES_DA_LETRA) {
    const letra = Font.getFont({ fontFamily: familia, ...variante })?.data as unknown as LetraComCaracteres | null | undefined;
    if (!letra || letrasArrumadas.has(letra)) continue;
    for (const codigo of letra.characterSet) {
      const glifo = letra.glyphForCodePoint(codigo);
      if (glifo && glifo.codePoints.length === 0) glifo.codePoints = [codigo];
    }
    letrasArrumadas.add(letra);
  }
}

async function medidor(familia: string): Promise<Medir> {
  await Promise.all(PESOS_MEDIDOS.map((fontWeight) => Font.load({ fontFamily: familia, fontWeight })));
  arrumarGlifos(familia);
  const letras = new Map(PESOS_MEDIDOS.map((peso) => [
    peso,
    Font.getFont({ fontFamily: familia, fontWeight: peso }).data as unknown as LetraCarregada | null,
  ]));
  return (texto, peso, tamanho) => {
    const letra = letras.get(peso);
    if (!letra) throw new Error(`A Exo de peso ${peso} não carregou.`);
    return (letra.layout(texto, { liga: false }).advanceWidth * tamanho) / letra.unitsPerEm;
  };
}

type Pedaco = { texto: string; peso: Peso };

/** O texto de uma sequência de peças aos pedaços, cada um com o peso com que o
 *  motor o escreve: `peso` no texto simples e `forte` no negrito do modelo. */
function pedacosDeTexto(lista: Peca[], peso: Peso, forte: Peso): Pedaco[] {
  const ler = (pecasDeDentro: Peca[], pesoDeAgora: Peso): Pedaco[] => pecasDeDentro.flatMap((p): Pedaco[] => {
    switch (p.tipo) {
      case "texto":
      case "valor":
        return [{ texto: paraOPdf(p.texto), peso: pesoDeAgora }];
      case "forte":
        return ler(p.filhos, forte);
      case "enfase":
        return ler(p.filhos, pesoDeAgora);
      case "ligacao":
        /* Um endereço parte nos pontos de quebra, que aqui contam como
           espaços. */
        return ler(p.filhos, pesoDeAgora).map((q) => ({ ...q, texto: pedacosDoEndereco(q.texto).join(" ") }));
      case "imagem":
        return [];
      case "falta":
        return [{ texto: `${RECUO_DA_FALTA}${paraOPdf(p.frase)}${RECUO_DA_FALTA}`, peso: 600 }];
    }
  });
  return ler(lista, peso);
}

/** A largura de cada palavra de um texto, e a do espaço entre elas. Uma
 *  palavra é o que fica entre dois espaços normais, os únicos onde o motor de
 *  texto parte a linha. `espacamento` é o espaçamento entre letras, que as
 *  secções e o título do contrato levam. */
function palavrasDe(pedacos: Pedaco[], tamanho: number, medir: Medir, espacamento = 0) {
  const palavras: number[] = [];
  let palavra = 0;
  let aMeio = false;
  for (const { texto, peso } of pedacos) {
    for (const parte of texto.split(/( +)/)) {
      if (!parte) continue;
      if (parte[0] === " ") {
        if (aMeio) palavras.push(palavra);
        palavra = 0;
        aMeio = false;
        continue;
      }
      palavra += medir(parte, peso, tamanho) + espacamento * parte.length;
      aMeio = true;
    }
  }
  if (aMeio) palavras.push(palavra);
  return { palavras, espaco: medir(" ", 400, tamanho) + espacamento };
}

/** As linhas que um texto ocupa numa largura, partindo à primeira
 *  oportunidade. */
function contarLinhas(pedacos: Pedaco[], tamanho: number, largura: number, medir: Medir, espacamento = 0): number {
  const { palavras, espaco } = palavrasDe(pedacos, tamanho, medir, espacamento);
  let linhas = 1;
  let ocupado = -1;
  for (const largo of palavras) {
    if (ocupado < 0) ocupado = largo;
    else if (ocupado + espaco + largo <= largura) ocupado += espaco + largo;
    else {
      linhas += 1;
      ocupado = largo;
    }
  }
  return linhas;
}

/** O que a paginação precisa de saber de cada bloco: a altura de um título, as
 *  linhas de um parágrafo (uma entrada) ou de cada item de uma lista; numa
 *  tabela, a largura de cada coluna e o cabeçalho e cada fila medidos. */
type Medida =
  | { tipo: "titulo"; altura: number }
  | { tipo: "texto"; linhas: number[] }
  | { tipo: "tabela"; larguras: number[]; cabecalho: FilaMedida; filas: FilaMedida[] }
  | { tipo: "outro" };

/** Uma fila de uma tabela: a altura, com o respiro e o filete, e as linhas da
 *  célula mais alta. */
type FilaMedida = { altura: number; linhas: number };

/* --- As tabelas ------------------------------------------------------------------ */

/* As do Regulamento Interno, na identidade da folha e das tabelas da app
   (`.o-table`): só filetes horizontais, sem grelha nem fundos — um debaixo do
   cabeçalho e um debaixo de cada fila menos a última —, a toda a largura da
   linha, com o texto a 12 pt como o resto do documento. O cabeçalho vai em
   semi-negrito, na cor das cláusulas, e não na caixa alta pequena das tabelas
   do ecrã: no papel é texto do Regulamento, que o DL 446/85 não deixa abaixo dos
   11 pt. O texto da primeira coluna encosta à margem do texto corrido. */

/** O ar por cima e por baixo do texto de cada fila, `--o-space-3`: um
 *  Regulamento tem tabelas de dezasseis filas, e o respiro das tabelas do ecrã
 *  (`--o-space-5`) estendia-as por mais meia página. */
const RESPIRO_DA_CELULA = px(6);

/** O vão entre duas colunas, o `--o-space-6` das células da `.o-table`. */
const VAO_ENTRE_COLUNAS = px(16);

const FILETE = px(1);

/** Uma tabela nunca deixa o cabeçalho sozinho no fundo de uma página: leva
 *  consigo as duas primeiras filas, que com ele fazem as três linhas que um
 *  parágrafo também não deixa ficar (`ORFAS`). E as duas últimas filas nunca se
 *  separam, para a página seguinte não abrir com uma fila só. */
const FILAS_JUNTAS = 2;

/** Uma tabela com menos de quatro filas não parte: não cabem as duas de cima e
 *  as duas de baixo, e vai inteira para a página seguinte. */
const naoParteATabela = (filas: number) => filas < 2 * FILAS_JUNTAS;

/** A folga que se junta à largura natural de cada coluna, para um texto medido
 *  numa linha só caber numa linha só também no motor de texto, que arredonda
 *  as larguras de outra maneira. */
const FOLGA_DA_COLUNA = 0.5;

/** As larguras das colunas, a somar a largura da linha.
 *
 *  **Se couberem todas com o texto numa linha só**, cada uma fica com essa
 *  largura e o que sobra vai para a primeira, que é o nome da coisa de que a
 *  fila trata (o artigo, a intervenção, o canal); as outras são valores, e
 *  ficam com a largura do que dizem. É o que deixa as seis tabelas seguidas do
 *  recheio-tipo (11.2) com a coluna do valor no mesmo sítio, encostada à
 *  direita — com a sobra repartida na proporção das larguras, como faz o
 *  browser, cada uma punha-a onde o seu artigo mais comprido mandava.
 *
 *  **Senão**, cada coluna fica com a sua palavra mais comprida, e o que sobra
 *  reparte-se na proporção do que cada uma ainda queria para caber numa linha,
 *  como no browser. Se nem as palavras couberem, na proporção delas — uma
 *  palavra mais larga do que a coluna sai dela, que o motor de texto não a
 *  parte. */
function repartirLarguras(natural: number[], minimo: number[], largura: number): number[] {
  const soma = (lista: number[]) => lista.reduce((a, b) => a + b, 0);
  const somaNatural = soma(natural);
  if (somaNatural <= largura) return natural.map((n, i) => (i === 0 ? n + largura - somaNatural : n));
  const somaMinima = soma(minimo);
  if (somaMinima <= largura) {
    const quer = natural.map((n, i) => n - minimo[i]);
    const somaQuer = soma(quer);
    return minimo.map((m, i) => m + ((largura - somaMinima) * quer[i]) / somaQuer);
  }
  return minimo.map((m) => (largura * m) / somaMinima);
}

/** O texto de uma célula aos pedaços: o cabeçalho em semi-negrito, com o
 *  negrito do modelo em negrito; o corpo como um parágrafo. */
const pedacosDaCelula = (celula: Peca[], doCabecalho: boolean) =>
  (doCabecalho ? pedacosDeTexto(celula, 600, 700) : pedacosDeTexto(celula, 400, 600));

function medirTabela(b: Extract<BlocoDoDocumento, { tipo: "tabela" }>, medir: Medir): Medida {
  const colunas = b.alinhamentos.length;
  const vao = (i: number) => (i < colunas - 1 ? VAO_ENTRE_COLUNAS : 0);
  const filas = [b.cabecalho, ...b.corpo];
  const natural = Array.from({ length: colunas }, (_, i) => vao(i));
  const minimo = [...natural];
  filas.forEach((fila, n) => fila.forEach((celula, i) => {
    const { palavras, espaco } = palavrasDe(pedacosDaCelula(celula, n === 0), CORPO, medir);
    if (palavras.length === 0) return;
    const numaLinha = palavras.reduce((a, p) => a + p, 0) + espaco * (palavras.length - 1);
    natural[i] = Math.max(natural[i], numaLinha + FOLGA_DA_COLUNA + vao(i));
    minimo[i] = Math.max(minimo[i], Math.max(...palavras) + FOLGA_DA_COLUNA + vao(i));
  }));
  const larguras = repartirLarguras(natural, minimo, LARGURA_DA_LINHA);
  const medirFila = (fila: Peca[][], n: number): FilaMedida => {
    const linhas = Math.max(1, ...fila.map((celula, i) =>
      contarLinhas(pedacosDaCelula(celula, n === 0), CORPO, larguras[i] - vao(i), medir)));
    return { altura: linhas * LINHA + 2 * RESPIRO_DA_CELULA + FILETE, linhas };
  };
  const medidas = filas.map(medirFila);
  return { tipo: "tabela", larguras, cabecalho: medidas[0], filas: medidas.slice(1) };
}

/** O princípio de uma tabela, que tem de caber na página onde ela começa: o
 *  cabeçalho e as primeiras filas, ou a tabela toda, se não partir.
 *
 *  Com uma linha de folga, como o princípio de um parágrafo, quando alguma
 *  dessas filas tem uma célula de várias linhas: aí o motor de texto pode
 *  fazer uma linha a mais do que as medidas. Uma célula de uma linha só não
 *  tem que enganar — a coluna tem a largura do texto dela, e mais a
 *  `FOLGA_DA_COLUNA` —, e uma folga que não é precisa só leva tabelas para a
 *  página seguinte sem razão: a dos canais do 14.1, com o título e o parágrafo
 *  que a apresenta, deixava 248 pt em branco no fundo de uma página. */
function principioDaTabela(medida: Extract<Medida, { tipo: "tabela" }>): number {
  const { cabecalho, filas } = medida;
  const contadas = [cabecalho, ...(naoParteATabela(filas.length) ? filas : filas.slice(0, FILAS_JUNTAS))];
  const folga = contadas.some((f) => f.linhas > 1) ? LINHA : 0;
  return contadas.reduce((a, f) => a + f.altura, 0) + folga;
}

function medirBloco(b: BlocoDoDocumento, medir: Medir): Medida {
  const doCorpo = (pecasDoTexto: Peca[], recuo: number) =>
    contarLinhas(pedacosDeTexto(pecasDoTexto, 400, 600), CORPO, LARGURA_DA_LINHA - recuo, medir);
  if (b.tipo === "paragrafo") return { tipo: "texto", linhas: [doCorpo(b.conteudo, b.alinea ? RECUO : 0)] };
  if (b.tipo === "lista") {
    return { tipo: "texto", linhas: b.itens.map((item) => doCorpo(item, b.ordenada ? MARCADOR : RECUO)) };
  }
  if (b.tipo === "tabela") return medirTabela(b, medir);
  if (b.tipo !== "titulo") return { tipo: "outro" };
  const pedacos = pedacosDeTexto(b.conteudo, b.papel === "subtitulo" ? 400 : 700, 700);
  const linhas = (tamanho: number, espacamento = 0, lista = pedacos) =>
    contarLinhas(lista, tamanho, LARGURA_DA_LINHA, medir, espacamento);
  switch (b.papel) {
    case "documento":
      return { tipo: "titulo", altura: linhas(TITULO, ESPACAMENTO_DO_TITULO) * TITULO * ENTRELINHA_DOS_TITULOS };
    case "seccao": {
      const maiusculas = pedacos.map((q) => ({ ...q, texto: q.texto.toLocaleUpperCase("pt-PT") }));
      return { tipo: "titulo", altura: linhas(CORPO, ESPACAMENTO_DAS_SECCOES, maiusculas) * LINHA };
    }
    case "clausula":
      return { tipo: "titulo", altura: linhas(CORPO) * CORPO * ENTRELINHA_DOS_TITULOS };
    case "subtitulo":
      return { tipo: "titulo", altura: linhas(CORPO) * LINHA };
  }
}

/* Um texto de menos de seis linhas não parte: não cabem as três de baixo e as
   três de cima, e vai inteiro para a página seguinte. As linhas medidas aqui e
   as que a biblioteca faz podem diferir numa, para um lado ou para o outro: ela
   equilibra o comprimento das linhas e aperta um pouco os espaços, e quem parte
   à primeira oportunidade não. As duas regras abaixo valem para a medida e
   para uma linha a mais ou a menos. */

/** Um texto que de certeza não chega às seis linhas. Diz-se à biblioteca que
 *  não o parta (`wrap={false}`): com três linhas por baixo pedidas e só uma ou
 *  duas no parágrafo, ela deixava-o onde estava, e as linhas que não cabiam
 *  saíam pela margem de baixo. */
const naoParte = (linhas: number) => linhas + 1 < ORFAS + VIUVAS;

/** O princípio de um texto que tem de ficar na página do título de cima: as
 *  três primeiras linhas, se de certeza parte; senão todo, com uma linha de
 *  folga, e nunca mais de cinco, que é o mais que tem um texto que não parte. */
function principioDoTexto(linhas: number): number {
  if (linhas - 1 >= ORFAS + VIUVAS) return ORFAS * LINHA;
  return Math.min(linhas + 1, ORFAS + VIUVAS - 1) * LINHA;
}

/** O princípio de um bloco que tem de ficar na página do título de cima: um
 *  título inteiro; o princípio de um parágrafo, ou do primeiro item de uma
 *  lista; o cabeçalho e as primeiras filas de uma tabela; numa figura, a imagem
 *  mais alta; numa assinatura, a linha e quem assina. */
function principio(b: BlocoDoDocumento, medida: Medida): number {
  if (medida.tipo === "titulo") return medida.altura;
  if (medida.tipo === "texto") return medida.linhas.length > 0 ? principioDoTexto(medida.linhas[0]) : 0;
  if (medida.tipo === "tabela") return principioDaTabela(medida);
  switch (b.tipo) {
    case "figura": return Math.max(0, ...b.imagens.map(alturaNaFigura));
    case "assinatura": return PRESENCA_DEPOIS_DA_ASSINATURA;
    default: return px(1);
  }
}

/** Um parágrafo que é o título do que vem a seguir sem o ser
 *  (`comOSeguinte`: no regulamento, a categoria do recheio). */
const eTituloEmParagrafo = (b: BlocoDoDocumento | undefined) => b?.tipo === "paragrafo" && b.comOSeguinte === true;

/** Se o bloco `j` vai com o princípio do bloco seguinte, curto bastante para
 *  não partir, e não fica sozinho no fundo de uma página com ele na seguinte:
 *    - um parágrafo que é o título do que vem a seguir (`comOSeguinte`);
 *    - o parágrafo que apresenta a tabela de baixo ("Aplicam-se os seguintes
 *      limites:");
 *    - o que apresenta um desses títulos, que por sua vez vai com a tabela ou
 *      a falta dele: "…os seguintes valores de referência:", "DESCANSO" e a
 *      tabela do recheio vão os três juntos (revisão de 11 de outubro de
 *      2026).
 *  Um parágrafo que parte não precisa: o que dele passa leva o seguinte atrás. */
function vaiComOSeguinte(blocos: readonly BlocoDoDocumento[], medidas: readonly Medida[], j: number): boolean {
  const b = blocos[j];
  const seguinte = blocos[j + 1];
  const medida = medidas[j];
  if (b.tipo !== "paragrafo" || !seguinte || medida.tipo !== "texto" || !naoParte(medida.linhas[0] ?? 1)) return false;
  return b.comOSeguinte === true || seguinte.tipo === "tabela" || eTituloEmParagrafo(seguinte);
}

/** O que tem de caber depois do bloco `j`, que vai com o seguinte
 *  (`vaiComOSeguinte`): o princípio do seguinte, com o ar que leva por cima, e,
 *  se também esse vai com o seu, o que esse pede. */
function presencaDoSeguinte(blocos: readonly BlocoDoDocumento[], medidas: readonly Medida[], j: number): number {
  const presenca = margemAntes(blocos[j + 1], false) + principio(blocos[j + 1], medidas[j + 1]);
  return vaiComOSeguinte(blocos, medidas, j + 1) ? presenca + presencaDoSeguinte(blocos, medidas, j + 1) : presenca;
}

/** Quanto tem de caber depois do título `i` para ele ficar onde está: os
 *  títulos que venham logo a seguir, inteiros, e o princípio do primeiro bloco
 *  que não seja título, cada um com o ar que leva por cima — e, se esse bloco
 *  vai com o seguinte (o parágrafo que apresenta uma tabela, por exemplo),
 *  também o que ele pede. */
function presencaDepoisDoTitulo(blocos: readonly BlocoDoDocumento[], medidas: readonly Medida[], i: number): number {
  let presenca = 0;
  for (let j = i + 1; j < blocos.length; j += 1) {
    presenca += margemAntes(blocos[j], false) + principio(blocos[j], medidas[j]);
    if (blocos[j].tipo === "titulo") continue;
    if (vaiComOSeguinte(blocos, medidas, j)) presenca += presencaDoSeguinte(blocos, medidas, j);
    break;
  }
  return presenca;
}

function bloco(
  blocos: readonly BlocoDoDocumento[],
  medidas: readonly Medida[],
  i: number,
  e: Estilos,
  /** As assinaturas guardadas das linhas do Senhorio (`assinaturasNasLinhas`),
   *  só no contrato. */
  assinaturas?: AssinaturasNasLinhas,
): ReactNode {
  const b = blocos[i];
  const medida = medidas[i];
  const chave = i;
  const margem = { marginTop: margemAntes(b, i === 0) };
  const assinadas = assinaturas?.get(i);
  const corpo: Contexto = { e, pesoDoForte: 600, naLigacao: false };
  /* As linhas medidas do parágrafo, ou de cada item de uma lista. */
  const linhasDe = (n: number) => (medida.tipo === "texto" ? medida.linhas[n] ?? 1 : 1);
  switch (b.tipo) {
    case "titulo": {
      const presenca = presencaDepoisDoTitulo(blocos, medidas, i);
      if (b.papel === "subtitulo") {
        return (
          <Text
            key={chave}
            style={[e.subtitulo, margem]}
            minPresenceAhead={presenca}
            hyphenationPenalty={SEM_HIFENES}
          >
            {pecas(b.conteudo, corpo)}
          </Text>
        );
      }
      return (
        <Text
          key={chave}
          style={[e[b.papel], margem]}
          minPresenceAhead={presenca}
          hyphenationPenalty={SEM_HIFENES}
        >
          {pecas(b.conteudo, { ...corpo, pesoDoForte: 700 })}
        </Text>
      );
    }
    case "paragrafo":
      /* "Senhorio: Maria …", na casa inteira, com a assinatura guardada dela
         por cima do nome, e os dois sempre na mesma página. Com o dobro do
         ar por cima, para não se ler como de quem está na linha de cima. */
      if (assinadas?.[0]) {
        return (
          <View key={chave} style={{ marginTop: 2 * margem.marginTop }} wrap={false}>
            {imagemDaAssinatura(assinadas[0], LARGURA_DA_ASSINATURA, { marginBottom: px(2) })}
            <Text style={b.alinea ? e.alinea : {}} hyphenationPenalty={SEM_HIFENES}>{pecas(b.conteudo, corpo)}</Text>
          </View>
        );
      }
      return (
        <Text
          key={chave}
          style={b.alinea ? [e.alinea, margem] : margem}
          wrap={!naoParte(linhasDe(0))}
          orphans={ORFAS}
          widows={VIUVAS}
          hyphenationPenalty={SEM_HIFENES}
          {...(vaiComOSeguinte(blocos, medidas, i)
            ? { minPresenceAhead: presencaDoSeguinte(blocos, medidas, i) }
            : {})}
        >
          {pecas(b.conteudo, corpo)}
        </Text>
      );
    case "lista":
      return (
        <View key={chave} style={[b.ordenada ? e.listaOrdenada : e.lista, margem]}>
          {b.itens.map((item, n) => (b.ordenada
            ? (
              <View key={n} style={e.itemOrdenado} wrap={!naoParte(linhasDe(n))}>
                <Text style={e.marcador} hyphenationPenalty={SEM_HIFENES}>{`${n + 1}.`}</Text>
                <Text style={e.textoDoItem} orphans={ORFAS} widows={VIUVAS} hyphenationPenalty={SEM_HIFENES}>
                  {pecas(item, corpo)}
                </Text>
              </View>
            )
            /* Sem marcador, como na folha: os itens dos modelos já abrem com a
               alínea ("a)", "b)"), e um ponto à frente dela seria um segundo. */
            : (
              <Text
                key={n}
                wrap={!naoParte(linhasDe(n))}
                orphans={ORFAS}
                widows={VIUVAS}
                hyphenationPenalty={SEM_HIFENES}
              >
                {pecas(item, corpo)}
              </Text>
            )))}
        </View>
      );
    case "separador":
      return <View key={chave} style={[e.separador, margem]} />;
    case "assinatura":
      if (assinadas) {
        /* As linhas do Senhorio com alguma assinatura guardada: todas com a
           altura onde ela assenta — a que não a tem fica em branco, à mesma
           altura das outras —, e essa altura sai do ar por cima, para as
           linhas ficarem onde estavam. */
        return (
          <View
            key={chave}
            style={[e.assinaturas, { marginTop: margem.marginTop - ALTURA_DA_ASSINATURA }]}
            wrap={false}
            minPresenceAhead={PRESENCA_DEPOIS_DA_ASSINATURA}
          >
            {assinadas.map((a, n) => (
              <View key={n} style={[e.linhaDeAssinatura, e.linhaComAssinatura]}>
                {a && imagemDaAssinatura(a, LARGURA_DA_ASSINATURA, { marginBottom: -DESCIDA_DA_ASSINATURA })}
              </View>
            ))}
          </View>
        );
      }
      return (
        <View key={chave} style={[e.assinaturas, margem]} wrap={false} minPresenceAhead={PRESENCA_DEPOIS_DA_ASSINATURA}>
          {Array.from({ length: b.linhas }, (_, n) => <View key={n} style={e.linhaDeAssinatura} />)}
        </View>
      );
    case "figura":
      return (
        <View key={chave} style={[e.figura, margem]} wrap={false}>
          {b.imagens.map((im, n) => imagemDaFigura(im, n))}
        </View>
      );
    case "tabela":
      return medida.tipo === "tabela" ? tabela(b, medida, chave, margem, e) : null;
  }
}

const ALINHAMENTO_DO_TEXTO = { esquerda: "left", centro: "center", direita: "right" } as const;

/** Uma tabela, com o cabeçalho repetido no cimo de cada página por onde passe.
 *
 *  **O cabeçalho repete-se por ser `fixed`**: a biblioteca (4.9) põe um filho
 *  `fixed` de uma caixa que parte em todas as partes dela. O preço é que o põe
 *  também quando a primeira fila já não cabe, e o cabeçalho ficava sozinho no
 *  fundo da página — a biblioteca não o leva para a seguinte, porque um
 *  `fixed` não parte nem se move. Por isso **a tabela não começa onde o seu
 *  princípio não cabe**: vai à frente dela uma caixa sem altura, com o ar que a
 *  tabela leva por cima, que pede à biblioteca o cabeçalho e as primeiras filas
 *  na mesma página (`minPresenceAhead`) e, se não couberem, passa com a tabela
 *  para a página seguinte. Um título por cima de uma tabela faz a mesma conta
 *  (`presencaDepoisDoTitulo`).
 *
 *  Cada fila é inteira numa página (`wrap={false}`), e as duas últimas vão
 *  juntas; uma tabela curta vai toda junta (`naoParteATabela`). */
function tabela(
  b: Extract<BlocoDoDocumento, { tipo: "tabela" }>,
  medida: Extract<Medida, { tipo: "tabela" }>,
  chave: number,
  margem: { marginTop: number },
  e: Estilos,
): ReactNode {
  const colunas = b.alinhamentos.length;
  const corpo: Contexto = { e, pesoDoForte: 600, naLigacao: false };
  const celulas = (fila: Peca[][], doCabecalho: boolean) => fila.map((celula, i) => (
    <Text
      key={i}
      style={[
        e.celula,
        doCabecalho ? e.textoDoCabecalho : {},
        {
          width: medida.larguras[i],
          paddingRight: i < colunas - 1 ? VAO_ENTRE_COLUNAS : 0,
          textAlign: ALINHAMENTO_DO_TEXTO[b.alinhamentos[i]],
        },
      ]}
      hyphenationPenalty={SEM_HIFENES}
    >
      {pecas(celula, doCabecalho ? { ...corpo, pesoDoForte: 700 } : corpo)}
    </Text>
  ));
  const fila = (n: number) => (
    <View key={n} style={[e.filaDaTabela, n === b.corpo.length - 1 ? e.ultimaFilaDaTabela : {}]} wrap={false}>
      {celulas(b.corpo[n], false)}
    </View>
  );
  const juntasNoFim = Math.max(0, b.corpo.length - FILAS_JUNTAS);
  return (
    <Fragment key={chave}>
      <View style={margem} minPresenceAhead={principioDaTabela(medida)} />
      <View wrap={!naoParteATabela(b.corpo.length)}>
        <View fixed style={[e.filaDaTabela, b.corpo.length === 0 ? e.ultimaFilaDaTabela : {}]} wrap={false}>
          {celulas(b.cabecalho, true)}
        </View>
        {b.corpo.slice(0, juntasNoFim).map((_, n) => fila(n))}
        {juntasNoFim < b.corpo.length && (
          <View wrap={false}>
            {b.corpo.slice(juntasNoFim).map((_, n) => fila(juntasNoFim + n))}
          </View>
        )}
      </View>
    </Fragment>
  );
}

/* --- O documento ---------------------------------------------------------------- */

/** Os metadados do PDF: o título é o nome do ficheiro, que é também o que o
 *  separador mostra; o autor, a entidade gestora. */
type Identificacao = { nome: string; autor?: string };

/** O documento como a biblioteca o recebe: o `Document` à cabeça, com uma
 *  `Page` por parte — o contrato, e o anexo —, que se parte em quantas páginas
 *  forem precisas, o papel timbrado na primeira de cada parte e o rodapé em
 *  todas. Uma função, e não um componente: a biblioteca quer o `Document` na
 *  raiz do que lhe dão.
 *
 *  **Cada parte numa `Page` sua** é o que faz o anexo começar numa página nova,
 *  sem ninguém ter de medir onde acaba o contrato. O número das páginas é o do
 *  ficheiro, e não o da parte: a biblioteca dá ao rodapé o `pageNumber` e o
 *  `totalPages` do documento inteiro (os da parte são outros, `subPage…`), e é
 *  assim que um contrato com o regulamento anexo diz "Página 23 de 41". O anexo
 *  leva o papel timbrado como o contrato, e por isso as páginas dele são as do
 *  regulamento que o endereço da casa abre sozinho. */
function documentoEmPdf({ partes, nome, autor, cores, familia }: Identificacao & {
  /** Os blocos de cada parte e as medidas de cada bloco, pela ordem
   *  (`medirBloco`), e as assinaturas guardadas da parte que as tiver. */
  partes: readonly {
    blocos: readonly BlocoDoDocumento[];
    medidas: readonly Medida[];
    assinaturas?: AssinaturasNasLinhas;
  }[];
  cores: CoresDoPdf;
  /** O nome com que a Exo está registada (`registarLetra`). */
  familia: string;
}) {
  const e = estilos(cores, familia);
  return (
    <Document title={nome} author={autor} creator="Hooses" language="pt-PT">
      {partes.map(({ blocos, medidas, assinaturas }, n) => (
        <Page key={n} size="A4" style={e.pagina}>
          <View style={e.cabecalho}>
            <Logotipo altura={ALTURA_DO_LOGOTIPO} />
          </View>
          {blocos.map((_, i) => bloco(blocos, medidas, i, e, assinaturas))}
          <Text
            fixed
            style={e.rodape}
            hyphenationPenalty={SEM_HIFENES}
            render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`}
          />
        </Page>
      ))}
    </Document>
  );
}

/** O que o motor lê de um documento preenchido: só os blocos. O resto do
 *  `DocumentoPreenchido` (o modelo, as faltas) é de quem o preencheu, e um
 *  documento que não é um contrato — o Regulamento Interno — passa pelo mesmo
 *  motor sem ter de fingir um modelo de contrato. */
export type ArvoreDoPdf = Pick<DocumentoPreenchido<unknown>, "blocos"> & {
  /** As assinaturas guardadas nas linhas do Senhorio (`assinaturasNasLinhas`):
   *  só o contrato as traz, e só quando algum proprietário a guardou. */
  assinaturas?: AssinaturasNasLinhas;
};

/** O PDF de um ficheiro feito de partes, cada uma a começar numa página nova
 *  com o papel timbrado: o contrato e o regulamento anexo. Está à vista, como
 *  `pdfDoDocumento`, para o script de verificação poder pôr à prova árvores que
 *  os modelos de hoje não trazem. */
export async function pdfDasPartes(
  partes: readonly ArvoreDoPdf[],
  identificacao: Identificacao,
  { cores, letra }: OpcoesDoMotor,
): Promise<Blob> {
  const familia = registarLetra(letra);
  try {
    const medir = await medidor(familia);
    const medidas = partes.map(({ blocos, assinaturas }) => ({
      blocos, assinaturas, medidas: blocos.map((b) => medirBloco(b, medir)),
    }));
    return await pdf(documentoEmPdf({ partes: medidas, cores, familia, ...identificacao })).toBlob();
  } catch (erro) {
    /* Para o PDF seguinte poder ir buscar a letra outra vez; o erro segue
       para quem chamou, que diz ao gestor o que se passou. */
    esquecerLetra(familia);
    throw erro;
  }
}

/** O PDF de um documento já preenchido, numa parte só. Está à vista para o
 *  script de verificação poder pôr à prova o que os modelos de hoje não trazem
 *  (uma lista numerada, uma imagem a meio de uma frase, uma tabela). */
export function pdfDoDocumento(documento: ArvoreDoPdf, identificacao: Identificacao, opcoes: OpcoesDoMotor): Promise<Blob> {
  return pdfDasPartes([documento], identificacao, opcoes);
}

/** O PDF do contrato: os modelos preenchidos com os dados, na folha A4, e, a
 *  seguir à última página, o regulamento da casa como anexo
 *  (`anexoDoContrato`). Sem o regulamento, o anexo diz que falta. Os
 *  proprietários que tragam a assinatura guardada (`ProprietarioNoContrato.
 *  assinatura`) ficam com ela na linha do Senhorio; o anexo não tem linhas de
 *  assinatura. */
export function gerarPdf(c: ContratoParaPdf, opcoes: OpcoesDoMotor): Promise<Blob> {
  const contrato = preencherDocumento(c.dados);
  return pdfDasPartes(
    [{ ...contrato, assinaturas: assinaturasNasLinhas(contrato.blocos, c.dados.proprietarios) }, anexoDoContrato(c)],
    { nome: c.nome, autor: c.dados.entidadeGestora?.denominacao },
    opcoes,
  );
}

/** O PDF do regulamento de uma casa, sozinho: o que o endereço do regulamento
 *  abre (`/regulamento/:chave`), o mesmo que vai anexo aos contratos dela, sem
 *  o contrato e sem o número do anexo à cabeça — que é da numeração do
 *  contrato, e não do regulamento. O autor é a entidade gestora, como no
 *  contrato. */
export function gerarPdfDoRegulamento(fonte: FonteDoRegulamento, nome: string, opcoes: OpcoesDoMotor): Promise<Blob> {
  return pdfDoDocumento(preencherRegulamento(fonte), { nome, autor: fonte.entidadeGestora.denominacao }, opcoes);
}
