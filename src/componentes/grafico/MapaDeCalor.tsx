import type { ReactNode } from "react";
import { Icone } from "../../lib/Icone";

/** Os cinco tons do mapa, do mais leve ao mais carregado. */
const TONS = [1, 2, 3, 4, 5] as const;

export type LinhaDoMapaDeCalor = {
  chave: string;
  rotulo: string;
  icone?: string;
  /** Um valor por coluna; `null` onde não há o que medir — o espaço está
   *  fechado a essa hora —, que fica em branco e não a zero. */
  celulas: (number | null)[];
};

/** O tom de uma célula: em branco sem valor, o mais leve no zero, e do 1 ao 5
 *  pela fração do maior valor do mapa. Relativo de propósito: o mapa responde a
 *  "onde e quando é mais", e o número exacto do sítio mais carregado vai por
 *  palavras na nota por baixo. */
function tom(valor: number | null, maximo: number) {
  if (valor === null) return "fechado";
  if (valor <= 0 || maximo <= 0) return "0";
  return String(Math.min(5, Math.max(1, Math.ceil((valor / maximo) * 5))));
}

/** Um mapa de calor: linhas por colunas, a cor do acento mais carregada onde o
 *  valor é maior.
 *
 *  **É o terceiro tipo de gráfico da app**, a seguir às colunas e às pistas, e
 *  entrou a 12 de outubro de 2026 com a Utilização da gestão (caderno
 *  `2026-10-12-utilizacao.md`), como o desenho de referência o tinha ("Picos de
 *  reserva por zona e hora"). Tem o cabeçalho dos outros (`grafico__cabeca`), e
 *  as regras dele estão na lei dos gráficos do `CLAUDE.md`: sem hachura, que
 *  não há previsto nenhum; cinco tons do acento e uma legenda "Menos … Mais";
 *  a célula sem valor em branco; o valor de cada célula para quem ouve, e no
 *  título dela para quem passa o rato.
 *
 *  É uma tabela, porque é uma: quem ouve percorre-a linha a linha, com o nome
 *  da linha e da coluna em cada célula. */
export function MapaDeCalor({
  titulo, subtitulo, colunas, linhas, maximo, descrever, rotularDeEm = 1, controlo, rodape,
}: {
  titulo: string;
  /** Diz a unidade, como o dos outros gráficos. */
  subtitulo: string;
  /** O rótulo de cada coluna, curto: "19:00". */
  colunas: string[];
  linhas: LinhaDoMapaDeCalor[];
  /** O valor do tom mais carregado. */
  maximo: number;
  /** A célula por extenso, para quem ouve e para o título: "Cozinha, 19:00 –
   *  20:00: 62 %". */
  descrever: (linha: LinhaDoMapaDeCalor, coluna: number, valor: number | null) => string;
  /** Escreve o rótulo de uma coluna em cada tantas, quando são muitas para a
   *  largura. */
  rotularDeEm?: number;
  controlo?: ReactNode;
  rodape?: ReactNode;
}) {
  return (
    <figure className="grafico mapa">
      <figcaption className="grafico__cabeca">
        <div className="grafico__titulos">
          <h2 className="grafico__titulo">{titulo}</h2>
          <p className="o-caption grafico__subtitulo">{subtitulo}</p>
        </div>
        <div className="grafico__legenda mapa__legenda" aria-hidden="true">
          <span className="grafico__legenda-item">Menos</span>
          {TONS.map((t) => <span key={t} className="mapa__amostra" data-tom={t} />)}
          <span className="grafico__legenda-item">Mais</span>
        </div>
      </figcaption>

      {controlo && <div className="grafico__controlo">{controlo}</div>}

      <table className="mapa__tabela">
        <caption className="o-sr-only">{titulo}. {subtitulo}</caption>
        <thead>
          <tr>
            <td className="mapa__canto" />
            {colunas.map((rotulo, c) => (
              <th key={rotulo} scope="col" className="coluna__eixo mapa__eixo">
                {c % rotularDeEm === 0 ? rotulo : <span className="o-sr-only">{rotulo}</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map((linha) => (
            <tr key={linha.chave}>
              <th scope="row" className="mapa__rotulo">
                <span className="mapa__rotulo-corpo">
                  {linha.icone && <Icone nome={linha.icone} tamanho={16} />}
                  <span className="mapa__nome">{linha.rotulo}</span>
                </span>
              </th>
              {linha.celulas.map((valor, c) => {
                const texto = descrever(linha, c, valor);
                return (
                  <td key={colunas[c]} className="mapa__celula" data-tom={tom(valor, maximo)} title={texto}>
                    <span className="o-sr-only">{texto}</span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      {rodape && <p className="o-caption grafico__rodape">{rodape}</p>}
    </figure>
  );
}
