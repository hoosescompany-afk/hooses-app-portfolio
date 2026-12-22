import type { CSSProperties } from "react";
import { useEntrada } from "./entrada";
import { Icone } from "../../lib/Icone";

/** Um ranking em pistas horizontais, com a mesma aura em hachura das colunas.
 *
 *  Pistas e não colunas por duas razões. "Chuveiro · WC grande" não cabe
 *  debaixo de uma coluna a 375 px de largura, e o CLAUDE.md já prevê a hachura
 *  "nas pistas dos rankings" — a forma está na lei, só não estava escrita em
 *  código.
 *
 *  O idioma é o mesmo `meta` das colunas: a hachura é a capacidade, o sólido é
 *  o que aconteceu. Numa pista a capacidade nem sempre é a largura toda — uma
 *  zona que só abre meia hora dentro do intervalo tem menos tempo para dar, e
 *  a pista encolhe com ela. É isso que impede a hachura de ser uma moldura
 *  constante, que é o defeito que mata este tipo de gráfico. */
export type ItemDePista = {
  chave: string;
  rotulo: string;
  /** Segunda linha, mais pequena. Ex.: "19:00 – 21:00". */
  nota?: string;
  icone?: string;
  /** A capacidade desta pista, na unidade dos dados. */
  meta: number;
  /** `null` é "ainda sem procura": desenha-se a hachura e mais nada. Não se
   *  inventa um pico a partir de três marcações. */
  valor: number | null;
};

export function Pistas({
  itens, maximo, destaque, formato, aoEscolher, semDados,
}: {
  itens: ItemDePista[];
  maximo: number;
  destaque: number | null;
  formato: (v: number) => string;
  aoEscolher?: (chave: string) => void;
  /** O que se lê numa pista sem procura, em vez do valor. */
  semDados?: string;
}) {
  const entrou = useEntrada(itens.length);
  return (
    <div className="grafico__pistas" data-entrou={entrou ? "" : undefined}>
      {itens.map((item, i) => {
        const escolhida = destaque === i;
        const conteudo = (
          <>
            <span className="pista__nome">
              {item.icone && <Icone nome={item.icone} tamanho={20} />}
              <span className="pista__texto">
                <span className="pista__rotulo">{item.rotulo}</span>
                {item.nota && <span className="o-caption pista__nota">{item.nota}</span>}
              </span>
            </span>
            <span className="pista__calha">
              <span
                className="pista__aura"
                style={largura(item.meta, maximo)}
                aria-hidden="true"
              />
              {item.valor !== null && (
                <span className="pista__valor" style={largura(item.valor, maximo)} />
              )}
            </span>
            <span className="pista__leitura">
              {item.valor === null ? (semDados ?? "—") : formato(item.valor)}
            </span>
          </>
        );

        if (!aoEscolher) {
          return (
            <div
              key={item.chave}
              className="pista"
              style={{ "--i": i } as CSSProperties}
              data-escolhida={escolhida ? "" : undefined}
            >
              {conteudo}
            </div>
          );
        }

        return (
          <button
            key={item.chave}
            type="button"
            className="pista pista--alvo o-pressable"
            style={{ "--i": i } as CSSProperties}
            data-escolhida={escolhida ? "" : undefined}
            aria-pressed={escolhida}
            onClick={() => aoEscolher(item.chave)}
          >
            {conteudo}
          </button>
        );
      })}
    </div>
  );
}

function largura(v: number, maximo: number): CSSProperties {
  const f = maximo > 0 ? Math.max(0, Math.min(1, v / maximo)) : 0;
  return { "--f": f } as CSSProperties;
}
