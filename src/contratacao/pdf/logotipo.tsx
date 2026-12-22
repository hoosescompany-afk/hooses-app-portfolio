import { Path, Svg } from "@react-pdf/renderer";
import fonte from "../../../logo/Logótipo índico (csv).svg?raw";

/** O logótipo índigo à cabeça do contrato, em vectores: os caminhos do
 *  original da marca, desenhados pelo PDF, e nunca uma imagem rasterizada, que
 *  no papel e com zoom se via aos quadrados.
 *
 *  Lê o original da pasta `logo/` da raiz, que o Bruno lá pôs a 7 de outubro de
 *  2026 para se usar sempre que se justifique; é igual, byte a byte, ao
 *  `public/marca/logotipo-indigo.svg` que a app serve no ecrã. A cor é a do
 *  próprio ficheiro: é o logótipo, e se a marca mudar o ficheiro o PDF muda com
 *  ele.
 *
 *  O SVG da marca é só caminhos com preenchimento, e é só isso que se lê. Um
 *  original que deixe de o ser — com grupos, transformações ou outras formas —
 *  não passa calado: sem caminhos, gerar o PDF falha e diz porquê. */

type Caminho = { d: string; fill: string; fillRule?: "evenodd" | "nonzero" };

const atributos = (etiqueta: string) =>
  Object.fromEntries([...etiqueta.matchAll(/([\w:-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));

function lerLogotipo(svg: string) {
  const raiz = atributos(/<svg\b[^>]*>/.exec(svg)?.[0] ?? "");
  const caixa = (raiz.viewBox ?? "").split(/[\s,]+/).map(Number);
  const caminhos = [...svg.matchAll(/<path\b[^>]*>/g)].flatMap((m): Caminho[] => {
    const a = atributos(m[0]);
    if (!a.d || !a.fill || a.fill === "none") return [];
    const regra = a["fill-rule"];
    return [{ d: a.d, fill: a.fill, ...(regra === "evenodd" || regra === "nonzero" ? { fillRule: regra } : {}) }];
  });
  if (caixa.length !== 4 || caixa.some((n) => !Number.isFinite(n)) || caminhos.length === 0) {
    throw new Error("O logótipo da marca (logo/Logótipo índico (csv).svg) já não é um SVG só de caminhos.");
  }
  return { caixa: caixa.join(" "), proporcao: caixa[2] / caixa[3], caminhos };
}

let lido: ReturnType<typeof lerLogotipo> | null = null;

/** O logótipo com a altura dada, em pontos, e a largura que a proporção do
 *  original lhe dá. */
export function Logotipo({ altura }: { altura: number }) {
  lido ??= lerLogotipo(fonte);
  return (
    <Svg viewBox={lido.caixa} style={{ height: altura, width: altura * lido.proporcao }}>
      {lido.caminhos.map((c, i) => <Path key={i} d={c.d} fill={c.fill} fillRule={c.fillRule} />)}
    </Svg>
  );
}
