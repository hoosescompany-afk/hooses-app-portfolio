/* ---------------------------------------------------------------------------
   Limpar uma assinatura: tirar o papel, deixar o traço
   ----------------------------------------------------------------------------
   Ver docs/cadernos/2026-10-07-casa-configuravel.md, secção 3-A.

   Um proprietário carrega uma fotografia ou uma digitalização da assinatura,
   e o contrato gerado põe-na na linha do Senhorio. Uma fotografia traz o papel
   — branco-acinzentado, com sombras, às vezes com a mesa à volta —, e no PDF o
   papel do contrato já lá está: o que se põe por cima tem de ser só a tinta,
   com o resto transparente, recortada rente ao traço. Este ficheiro faz isso.

   **Só aritmética sobre píxeis** (`{ data, width, height }`, o `ImageData` do
   canvas), sem o browser: a leitura e a escrita da imagem pelo canvas vivem em
   `lib/assinaturas.ts`, e isto corre igual num script, em Node, que é onde se
   prova com uma imagem de teste.

   O caminho, por esta ordem:
   1. **o papel, por zonas**: a luz de uma fotografia não é igual em toda a
      folha — um canto à sombra é mais escuro do que a tinta de outro canto ao
      sol —, e por isso o papel não é uma cor só. Mede-se em azulejos, cada um
      com o claro que lá predomina, e alisa-se entre eles;
   2. **o escuro de cada píxel face ao papel à volta dele**, de zero (papel) a
      um (preto);
   3. **a tinta**: quão escuro é o miolo do traço nesta imagem — uma
      esferográfica azul fotografada fica muito aquém de um marcador preto
      digitalizado —, e os limiares saem daí, com uma rampa entre o "é papel" e
      o "é tinta" que guarda o contorno suave do traço;
   4. **as manchas**: pó, grão e ruído, que ficam soltos e pequenos, saem; e a
      mesa que espreita no bordo de uma fotografia também, que é um bloco cheio
      e não um traço;
   5. **o recorte**, rente à tinta, com uma margem de um ou dois píxeis para o
      contorno não ficar cortado;
   6. **a cor**: o traço todo numa cor só, a do miolo, escurecida se a
      fotografia a deixou deslavada — quem lê o contrato tem de ver uma
      assinatura, e não uma sombra dela;
   7. **o tamanho**: acima de 1200 × 600 píxeis reduz-se, que no papel a
      assinatura não passa de uns 76 por 15 milímetros, e 1200 píxeis aí são
      perto de 400 por polegada — nítida, sem pesar no PDF.
   ------------------------------------------------------------------------ */

/** Uma imagem em píxeis RGBA, quatro bytes por píxel, linha a linha: o
 *  `ImageData` do canvas, ou o que um script lê de um PNG. */
export type Pixeis = {
  data: Uint8ClampedArray | Uint8Array;
  width: number;
  height: number;
};

/** A assinatura limpa: o traço numa cor só, o resto transparente. */
export type AssinaturaLimpa = {
  imagem: { data: Uint8ClampedArray<ArrayBuffer>; width: number; height: number };
  /** A cor do traço, em RGB. */
  tinta: readonly [number, number, number];
  /** O rectângulo da imagem de origem que ficou, com a margem; pode começar
   *  antes do bordo quando a tinta lhe toca, e o que fica de fora é
   *  transparente. */
  recorte: { x: number; y: number; largura: number; altura: number };
  /** Se se reduziu para caber em `LIMITES_DA_ASSINATURA`. */
  reduzida: boolean;
  /** Um aviso para quem a vê antes de guardar — pouca resolução —, ou nada. */
  aviso: string | null;
};

export type ResultadoDaLimpeza = ({ ok: true } & AssinaturaLimpa) | { ok: false; razao: string };

/** O maior tamanho que se guarda. Ver o passo 7 do cabeçalho. */
export const LIMITES_DA_ASSINATURA = { largura: 1200, altura: 600 } as const;

/* --- As medidas do caminho ------------------------------------------------- */

/** O peso de cada canal na luminância (Rec. 709): a tinta azul, que é a mais
 *  comum depois da preta, lê-se escura como deve. */
const PESOS = [0.2126, 0.7152, 0.0722] as const;

/** O claro que predomina num azulejo é o do papel: noventa por cento dos
 *  píxeis de um azulejo estão abaixo dele. O traço de uma assinatura ocupa
 *  muito menos do que um décimo de um azulejo, e não o puxa. */
const PERCENTIL_DO_PAPEL = 0.9;

/** O lado de cada azulejo: um vigésimo do lado maior, entre 12 e 80 píxeis.
 *  Maior do que a grossura do traço, para o traço nunca encher um azulejo, e
 *  pequeno bastante para seguir uma sombra que atravessa a folha. */
const ladoDoAzulejo = (largura: number, altura: number) =>
  Math.min(80, Math.max(12, Math.round(Math.max(largura, altura) / 20)));

/** Abaixo disto um píxel é papel, por mais que a rampa diga. O grão do papel e
 *  o ruído de uma fotografia ficam por volta de 0,02 a 0,05. */
const ESCURO_MINIMO = 0.1;

/** O miolo do traço tem de ser pelo menos isto mais escuro do que o papel;
 *  senão, o que se vê é papel com grão, e não uma assinatura. */
const TINTA_MINIMA = 0.2;

/** Os candidatos a tinta precisam de ser pelo menos isto, e pelo menos dois
 *  décimos de milésimo da imagem, para se poder dizer quão escuro é o miolo. */
const CANDIDATOS_MINIMOS = 12;

/** O miolo do traço é o escuro que nove em cada dez candidatos a tinta não
 *  alcançam: os píxeis do contorno, mais claros, ficam abaixo. */
const PERCENTIL_DO_MIOLO = 0.9;

/** A rampa entre papel e tinta, em fracções do miolo: abaixo de 30 % é papel,
 *  acima de 55 % é tinta cheia, e entre os dois a transparência do contorno. */
const INICIO_DA_RAMPA = 0.3;
const FIM_DA_RAMPA = 0.55;

/** Mais tinta do que isto, em fracção da imagem, não é uma assinatura em papel
 *  claro: é uma fotografia de outra coisa, ou papel escuro. */
const TINTA_MAXIMA = 0.25;

/** Uma mancha solta mais leve do que isto sai: dois milésimos da tinta toda,
 *  e nunca menos de quatro píxeis. O ponto de um "i" pesa uns cinco a dez
 *  milésimos e fica. */
const MANCHA_RELATIVA = 0.002;
const MANCHA_ABSOLUTA = 4;

/** Uma mancha que toca o bordo, é um bloco cheio (`ENCHIMENTO_DE_FORA`) e é
 *  três vezes mais grossa do que o traço típico é a mesa, ou a sombra de fora
 *  da folha, e sai. */
const GROSSURA_DE_FORA = 3;

/** Quanto da caixa que a contém uma mancha tem de encher para ser um bloco, e
 *  não um traço: a mesa ou a sombra enchem quase toda a sua, e um traço de
 *  assinatura — laçadas, curvas, letras — deixa a maior parte da dele em
 *  branco. Sem esta condição, uma assinatura recortada rente, a tocar no
 *  bordo, saía como mesa sempre que a única mancha de dentro fosse um grão de
 *  pó, que fazia de traço típico. */
const ENCHIMENTO_DE_FORA = 0.5;

/** Menos tinta do que isto, em píxeis, depois de tiradas as manchas, não é
 *  uma assinatura: é pó. */
const TINTA_MINIMA_EM_PIXEIS = 40;

/** A margem à volta da tinta, em fracção do lado maior do traço, e nunca
 *  menos de dois píxeis: o bastante para o contorno não ficar cortado. */
const MARGEM_RELATIVA = 0.02;
const MARGEM_MINIMA = 2;

/** O traço mais claro que se aceita, em luminância (0 a 255). Uma fotografia
 *  com pouca luz deixa a tinta preta num cinzento-médio; escurece-se até aqui,
 *  sem mudar o tom. */
const LUMINANCIA_MAXIMA_DA_TINTA = 80;

/** Uma assinatura mais estreita do que isto sai desfocada no contrato. */
const LARGURA_NITIDA = 400;

/* --- As razões -------------------------------------------------------------- */

const IMAGEM_ESTRAGADA = "A imagem está vazia ou não se deixou ler. Experimente outra.";
const SEM_TRACO = "Não se encontrou traço nenhum na imagem. Fotografe a assinatura em papel branco, de perto e com "
  + "boa luz, ou digitalize-a.";
const NAO_PARECE = "Isto não parece uma assinatura em papel claro: há escuro em mais de um quarto da imagem. "
  + "Fotografe só a assinatura, em papel branco.";

const limitar = (v: number, de: number, a: number) => Math.min(a, Math.max(de, v));

/* --- 1 e 2 · O papel, por zonas, e o escuro de cada píxel ------------------- */

/** A luminância de cada píxel, pousado em branco: um PNG que já venha com
 *  transparência conta como papel onde é transparente. */
function luminancias({ data, width, height }: Pixeis): Float32Array {
  const n = width * height;
  const saida = new Float32Array(n);
  for (let i = 0, p = 0; i < n; i += 1, p += 4) {
    const a = data[p + 3] / 255;
    const l = PESOS[0] * data[p] + PESOS[1] * data[p + 1] + PESOS[2] * data[p + 2];
    saida[i] = a * l + (1 - a) * 255;
  }
  return saida;
}

/** O claro do papel em cada azulejo (`PERCENTIL_DO_PAPEL`), e depois o maior
 *  de cada um e dos oito à volta: um azulejo onde por acaso o traço se adensa
 *  fica com o papel dos vizinhos, em vez de passar a tinta por papel. */
function papelPorAzulejo(luz: Float32Array, largura: number, altura: number, lado: number) {
  const colunas = Math.ceil(largura / lado);
  const filas = Math.ceil(altura / lado);
  const medidos = new Float32Array(colunas * filas);
  const histograma = new Uint32Array(256);
  for (let ay = 0; ay < filas; ay += 1) {
    for (let ax = 0; ax < colunas; ax += 1) {
      histograma.fill(0);
      const x0 = ax * lado;
      const y0 = ay * lado;
      const x1 = Math.min(largura, x0 + lado);
      const y1 = Math.min(altura, y0 + lado);
      for (let y = y0; y < y1; y += 1) {
        for (let x = x0; x < x1; x += 1) histograma[Math.min(255, luz[y * largura + x] | 0)] += 1;
      }
      const quantos = (x1 - x0) * (y1 - y0);
      const ate = quantos * PERCENTIL_DO_PAPEL;
      let somados = 0;
      let valor = 255;
      for (let v = 0; v < 256; v += 1) {
        somados += histograma[v];
        if (somados >= ate) { valor = v; break; }
      }
      medidos[ay * colunas + ax] = valor + 0.5;
    }
  }
  const papel = new Float32Array(colunas * filas);
  for (let ay = 0; ay < filas; ay += 1) {
    for (let ax = 0; ax < colunas; ax += 1) {
      let maior = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const x = ax + dx;
          const y = ay + dy;
          if (x >= 0 && y >= 0 && x < colunas && y < filas) maior = Math.max(maior, medidos[y * colunas + x]);
        }
      }
      papel[ay * colunas + ax] = maior;
    }
  }
  return { papel, colunas, filas };
}

/** Para cada coordenada, os dois azulejos entre os quais fica o centro do
 *  píxel e o peso do segundo: a interpolação bilinear entre os centros dos
 *  azulejos, que alisa o papel de um para o outro sem degraus. */
function vizinhos(comprimento: number, lado: number, azulejos: number) {
  const primeiro = new Int32Array(comprimento);
  const segundo = new Int32Array(comprimento);
  const peso = new Float32Array(comprimento);
  for (let i = 0; i < comprimento; i += 1) {
    const f = (i + 0.5) / lado - 0.5;
    const a = limitar(Math.floor(f), 0, azulejos - 1);
    primeiro[i] = a;
    segundo[i] = Math.min(a + 1, azulejos - 1);
    peso[i] = limitar(f - a, 0, 1);
  }
  return { primeiro, segundo, peso };
}

/** O escuro de cada píxel face ao papel à volta dele, de 0 a 1, escrito por
 *  cima das luminâncias (é a mesma conta de memória: uma fotografia de dois
 *  mil píxeis tem três milhões deles). */
function escurecer(luz: Float32Array, largura: number, altura: number): Float32Array {
  const lado = ladoDoAzulejo(largura, altura);
  const { papel, colunas, filas } = papelPorAzulejo(luz, largura, altura, lado);
  const px = vizinhos(largura, lado, colunas);
  const py = vizinhos(altura, lado, filas);
  for (let y = 0; y < altura; y += 1) {
    const f0 = py.primeiro[y] * colunas;
    const f1 = py.segundo[y] * colunas;
    const wy = py.peso[y];
    for (let x = 0; x < largura; x += 1) {
      const c0 = px.primeiro[x];
      const c1 = px.segundo[x];
      const wx = px.peso[x];
      const cima = papel[f0 + c0] * (1 - wx) + papel[f0 + c1] * wx;
      const baixo = papel[f1 + c0] * (1 - wx) + papel[f1 + c1] * wx;
      const fundo = cima * (1 - wy) + baixo * wy;
      const i = y * largura + x;
      luz[i] = limitar((fundo - luz[i]) / Math.max(fundo, 1), 0, 1);
    }
  }
  return luz;
}

/* --- 3 · A tinta ------------------------------------------------------------ */

/** Quão escuro é o miolo do traço (`PERCENTIL_DO_MIOLO` dos candidatos), ou
 *  `null` quando não há traço que se veja. */
function nivelDaTinta(escuro: Float32Array): number | null {
  const CAIXAS = 1000;
  const histograma = new Uint32Array(CAIXAS + 1);
  let candidatos = 0;
  for (let i = 0; i < escuro.length; i += 1) {
    if (escuro[i] > ESCURO_MINIMO) {
      histograma[Math.round(escuro[i] * CAIXAS)] += 1;
      candidatos += 1;
    }
  }
  if (candidatos < Math.max(CANDIDATOS_MINIMOS, escuro.length * 0.0002)) return null;
  const ate = candidatos * PERCENTIL_DO_MIOLO;
  let somados = 0;
  for (let c = 0; c <= CAIXAS; c += 1) {
    somados += histograma[c];
    if (somados >= ate) {
      const nivel = c / CAIXAS;
      return nivel >= TINTA_MINIMA ? nivel : null;
    }
  }
  return null;
}

/* --- 4 · As manchas ----------------------------------------------------------- */

type Mancha = {
  peso: number; area: number; contorno: number; tocaNoBordo: boolean;
  /* A caixa que a contém, para se saber quanto dela enche. */
  x0: number; y0: number; x1: number; y1: number;
};

/** Tira, de `alfa`, o que não é traço: as manchas soltas leves de mais e os
 *  blocos cheios encostados ao bordo (`GROSSURA_DE_FORA`, `ENCHIMENTO_DE_FORA`).
 *
 *  As manchas contam-se ligadas em oito direcções, como se lê um traço que
 *  passa em diagonal de um píxel para o outro. A grossura de uma mancha é o
 *  dobro da área a dividir pelo contorno: num traço de largura s dá s, e num
 *  bloco cheio dá perto do lado menor dele.
 *
 *  **Só um bloco encostado ao bordo pode ser a mesa**: a mancha toca o bordo e
 *  enche pelo menos metade da caixa que a contém. Um traço que toca o bordo —
 *  o de uma assinatura recortada rente, que é o recorte mais comum — não
 *  enche a sua, e fica, seja qual for a grossura. A grossura típica é a
 *  mediana, pesada pela tinta, das manchas que não são esses blocos — a mesa
 *  pesa mais do que a assinatura inteira e puxava-a para cima —; e, pesada
 *  pela tinta, um grão de pó solto não a decide. */
function tirarManchas(alfa: Float32Array, largura: number, altura: number) {
  const n = largura * altura;
  const rotulos = new Int32Array(n).fill(-1);
  const pilha = new Int32Array(n);
  const manchas: Mancha[] = [];

  for (let inicio = 0; inicio < n; inicio += 1) {
    if (alfa[inicio] <= 0 || rotulos[inicio] >= 0) continue;
    const rotulo = manchas.length;
    const mancha: Mancha = {
      peso: 0, area: 0, contorno: 0, tocaNoBordo: false,
      x0: largura, y0: altura, x1: -1, y1: -1,
    };
    let topo = 0;
    pilha[topo++] = inicio;
    rotulos[inicio] = rotulo;
    while (topo > 0) {
      const i = pilha[--topo];
      const x = i % largura;
      const y = (i - x) / largura;
      mancha.peso += alfa[i];
      mancha.area += 1;
      if (x < mancha.x0) mancha.x0 = x;
      if (x > mancha.x1) mancha.x1 = x;
      if (y < mancha.y0) mancha.y0 = y;
      if (y > mancha.y1) mancha.y1 = y;
      if (x === 0 || y === 0 || x === largura - 1 || y === altura - 1) {
        mancha.tocaNoBordo = true;
        mancha.contorno += 1;
      } else if (alfa[i - 1] <= 0 || alfa[i + 1] <= 0 || alfa[i - largura] <= 0 || alfa[i + largura] <= 0) {
        mancha.contorno += 1;
      }
      for (let dy = -1; dy <= 1; dy += 1) {
        const yy = y + dy;
        if (yy < 0 || yy >= altura) continue;
        for (let dx = -1; dx <= 1; dx += 1) {
          const xx = x + dx;
          if ((dx === 0 && dy === 0) || xx < 0 || xx >= largura) continue;
          const j = yy * largura + xx;
          if (alfa[j] > 0 && rotulos[j] < 0) {
            rotulos[j] = rotulo;
            pilha[topo++] = j;
          }
        }
      }
    }
    manchas.push(mancha);
  }
  if (manchas.length === 0) return;

  /* Primeiro o que é de fora da folha, e só depois as manchas leves: a mesa
     pesa mais do que a assinatura inteira, e contada na tinta toda subia o
     peso mínimo de uma mancha até levar o ponto do "i". */
  const grossura = (m: Mancha) => (2 * m.area) / Math.max(1, m.contorno);
  const enchimento = (m: Mancha) => m.area / ((m.x1 - m.x0 + 1) * (m.y1 - m.y0 + 1));
  const blocoNoBordo = (m: Mancha) => m.tocaNoBordo && enchimento(m) >= ENCHIMENTO_DE_FORA;
  const visiveis = manchas.filter((m) => m.peso >= MANCHA_ABSOLUTA);
  const tracos = visiveis.filter((m) => !blocoNoBordo(m));
  const contadas = (tracos.length > 0 ? tracos : visiveis)
    .map((m) => ({ g: grossura(m), peso: m.peso }))
    .sort((a, b) => a.g - b.g);
  const metade = contadas.reduce((s, c) => s + c.peso, 0) / 2;
  let acumulado = 0;
  let tipica = contadas[0]?.g ?? 1;
  for (const c of contadas) {
    acumulado += c.peso;
    if (acumulado >= metade) { tipica = c.g; break; }
  }
  const limiteDeFora = Math.max(4, GROSSURA_DE_FORA * tipica);
  const deFora = manchas.map((m) => blocoNoBordo(m) && grossura(m) > limiteDeFora);

  const pesoDaFolha = manchas.reduce((s, m, i) => (deFora[i] ? s : s + m.peso), 0);
  const minimo = Math.max(MANCHA_ABSOLUTA, MANCHA_RELATIVA * pesoDaFolha);
  const sai = manchas.map((m, i) => deFora[i] || m.peso < minimo);
  for (let i = 0; i < n; i += 1) {
    if (rotulos[i] >= 0 && sai[rotulos[i]]) alfa[i] = 0;
  }
}

/* --- 7 · O tamanho -------------------------------------------------------------- */

/** A transparência reduzida pela média de cada caixa de píxeis: o traço é de
 *  uma cor só, e reduzir a transparência é reduzir a imagem. */
function reduzir(alfa: Float32Array, largura: number, altura: number, novaLargura: number, novaAltura: number) {
  const saida = new Float32Array(novaLargura * novaAltura);
  for (let y = 0; y < novaAltura; y += 1) {
    const ya = Math.floor((y * altura) / novaAltura);
    const yb = Math.max(ya + 1, Math.floor(((y + 1) * altura) / novaAltura));
    for (let x = 0; x < novaLargura; x += 1) {
      const xa = Math.floor((x * largura) / novaLargura);
      const xb = Math.max(xa + 1, Math.floor(((x + 1) * largura) / novaLargura));
      let soma = 0;
      for (let yy = ya; yy < yb; yy += 1) {
        for (let xx = xa; xx < xb; xx += 1) soma += alfa[yy * largura + xx];
      }
      saida[y * novaLargura + x] = soma / ((yb - ya) * (xb - xa));
    }
  }
  return saida;
}

/* --- O caminho todo ----------------------------------------------------------------- */

/** Tira o papel de uma imagem de uma assinatura, recorta-a rente ao traço e
 *  dá-lhe uma cor só. Recusa, com a razão, uma imagem sem traço que se veja ou
 *  que não pareça uma assinatura em papel claro. Não muda a imagem que recebe. */
export function limparAssinatura(origem: Pixeis): ResultadoDaLimpeza {
  const { data, width: largura, height: altura } = origem;
  if (!(largura > 0 && altura > 0) || !Number.isInteger(largura) || !Number.isInteger(altura)
    || data.length < largura * altura * 4) {
    return { ok: false, razao: IMAGEM_ESTRAGADA };
  }
  const n = largura * altura;

  /* 1 e 2: a mesma memória passa de luminância a escuro, e daí a
     transparência. */
  const valores = escurecer(luminancias(origem), largura, altura);
  const nivel = nivelDaTinta(valores);
  if (nivel === null) return { ok: false, razao: SEM_TRACO };

  /* 3: a rampa. */
  const de = Math.max(ESCURO_MINIMO, INICIO_DA_RAMPA * nivel);
  const ate = Math.max(de + 0.05, FIM_DA_RAMPA * nivel);
  let tinta = 0;
  for (let i = 0; i < n; i += 1) {
    const a = limitar((valores[i] - de) / (ate - de), 0, 1);
    valores[i] = a;
    tinta += a;
  }
  if (tinta / n > TINTA_MAXIMA) return { ok: false, razao: NAO_PARECE };
  const alfa = valores;

  /* 4 */
  tirarManchas(alfa, largura, altura);

  /* 5: o rectângulo da tinta, e a cor do miolo, que é onde a tinta é cheia. */
  let x0 = largura;
  let y0 = altura;
  let x1 = -1;
  let y1 = -1;
  let restante = 0;
  const miolo = [0, 0, 0];
  let noMiolo = 0;
  for (let y = 0; y < altura; y += 1) {
    for (let x = 0; x < largura; x += 1) {
      const i = y * largura + x;
      const a = alfa[i];
      if (a <= 0) continue;
      restante += a;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      if (a >= 1) {
        const p = i * 4;
        const transparencia = data[p + 3] / 255;
        for (let c = 0; c < 3; c += 1) miolo[c] += transparencia * data[p + c] + (1 - transparencia) * 255;
        noMiolo += 1;
      }
    }
  }
  if (x1 < 0 || restante < TINTA_MINIMA_EM_PIXEIS) return { ok: false, razao: SEM_TRACO };

  /* 6: a cor, escurecida se vier deslavada. */
  let cor = noMiolo > 0 ? miolo.map((c) => c / noMiolo) : [0, 0, 0];
  const luminancia = PESOS[0] * cor[0] + PESOS[1] * cor[1] + PESOS[2] * cor[2];
  if (luminancia > LUMINANCIA_MAXIMA_DA_TINTA) cor = cor.map((c) => (c * LUMINANCIA_MAXIMA_DA_TINTA) / luminancia);
  const rgb = cor.map((c) => Math.round(limitar(c, 0, 255))) as [number, number, number];

  /* 5: o recorte, com a margem; o que cai fora da imagem é transparente. */
  const margem = Math.max(MARGEM_MINIMA, Math.round(MARGEM_RELATIVA * Math.max(x1 - x0 + 1, y1 - y0 + 1)));
  const rx = x0 - margem;
  const ry = y0 - margem;
  const rl = x1 - x0 + 1 + 2 * margem;
  const ra = y1 - y0 + 1 + 2 * margem;
  let recortada = new Float32Array(rl * ra);
  for (let y = Math.max(0, ry); y < Math.min(altura, ry + ra); y += 1) {
    for (let x = Math.max(0, rx); x < Math.min(largura, rx + rl); x += 1) {
      recortada[(y - ry) * rl + (x - rx)] = alfa[y * largura + x];
    }
  }

  /* 7 */
  const escala = Math.max(1, rl / LIMITES_DA_ASSINATURA.largura, ra / LIMITES_DA_ASSINATURA.altura);
  let fl = rl;
  let fa = ra;
  if (escala > 1) {
    fl = Math.max(1, Math.round(rl / escala));
    fa = Math.max(1, Math.round(ra / escala));
    recortada = reduzir(recortada, rl, ra, fl, fa);
  }

  const saida = new Uint8ClampedArray(fl * fa * 4);
  for (let i = 0, p = 0; i < fl * fa; i += 1, p += 4) {
    saida[p] = rgb[0];
    saida[p + 1] = rgb[1];
    saida[p + 2] = rgb[2];
    saida[p + 3] = Math.round(recortada[i] * 255);
  }

  return {
    ok: true,
    imagem: { data: saida, width: fl, height: fa },
    tinta: rgb,
    recorte: { x: rx, y: ry, largura: rl, altura: ra },
    reduzida: escala > 1,
    aviso: rl < LARGURA_NITIDA
      ? `A assinatura ficou com ${rl} píxeis de largura, e no contrato pode sair desfocada. Uma fotografia mais de `
        + "perto, ou uma digitalização, sai mais nítida."
      : null,
  };
}
