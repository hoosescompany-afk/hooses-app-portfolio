import { useState } from "react";
import type { CSSProperties } from "react";
import { useEntrada } from "./entrada";

/** Colunas ancoradas à linha de base, com a aura em hachura por trás.
 *
 *  Dois idiomas e mais nenhum, como o CLAUDE.md manda:
 *
 *  - **`meta`** — realizado face ao previsto. A hachura atrás é a capacidade, o
 *    sólido à frente é o que aconteceu, mais estreito, com aro branco de 2 px
 *    para a hachura espreitar por cima e dos lados.
 *  - **`lado-a-lado`** — itens diferentes, duas barras com 2 px de vão, índigo
 *    e madeira: as receitas e os custos dos Relatórios. Cada barra leva a sua
 *    aura, que espreita por cima e dos lados — uma só atrás das duas, à altura
 *    da mais alta, lia-se como um previsto por cima dos custos —; no destaque
 *    só a primeira acende, que a madeira é a segunda série e não muda.
 *
 *  A hachura significa sempre a mesma coisa em toda a app — o previsto, a
 *  capacidade, o que falta — e é por isso que ela não é opcional aqui.
 *
 *  Nunca empilhado, nunca dois eixos verticais.
 *
 *  **O montante de qualquer coluna lê-se com o rato por cima, ou ao carregar
 *  nela** (o Bruno, a 8 de Dezembro de 2026: "quero que apareça sempre o
 *  montante da barra sempre que eu passar o rato ou clicar na barra"). Continua
 *  a haver um rótulo directo só: o da coluna apontada, ou, sem nenhuma, o do
 *  destaque. Carregar fixa-a (no telemóvel não há rato); carregar outra vez
 *  larga-a. */
export type ColunaMeta = { chave: string; rotulo: string; meta: number; valor: number };
export type ColunaPar = { chave: string; rotulo: string; a: number; b: number };

type Comum = {
  /** O topo da escala, na unidade dos dados. Nunca o maior valor observado:
   *  um eixo que se encolhe para as barras ficarem bonitas mente sobre elas. */
  maximo: number;
  /** A única coluna que leva rótulo directo. `null` quando não há nenhuma. */
  destaque: number | null;
  formato: (v: number) => string;
  /** De quantas em quantas colunas se escreve o rótulo do eixo. */
  rotularDeEm?: number;
};

export function Colunas(
  p: Comum & (
    | { idioma: "meta"; itens: ColunaMeta[] }
    | { idioma: "lado-a-lado"; itens: ColunaPar[]; series: [string, string] }
  ),
) {
  const rotularDeEm = p.rotularDeEm ?? 1;
  const entrou = useEntrada(p.itens.length);
  const [comORato, setComORato] = useState<number | null>(null);
  const [fixada, setFixada] = useState<number | null>(null);
  /* A coluna cujo montante se escreve: a do rato, a carregada, ou o destaque. */
  /* Com duas séries, o destaque nunca teve rótulo: só a coluna apontada. */
  const rotulada = comORato ?? fixada ?? (p.idioma === "meta" ? p.destaque : null);

  return (
    <div className="grafico__colunas" data-idioma={p.idioma} data-entrou={entrou ? "" : undefined}>
      {p.itens.map((item, i) => {
        const destacada = p.destaque === i;
        const comRotulo = rotulada === i;
        /* Quando se rotula de duas em duas, a fase acerta-se pela coluna em
           destaque e não pela primeira. Sem isto, a coluna que interessa podia
           ser precisamente uma das saltadas — e ficava a única barra com
           rótulo directo por cima de um eixo em branco. */
        const fase = p.destaque === null ? 0 : p.destaque % rotularDeEm;
        const rotula = i % rotularDeEm === fase;

        return (
          <div
            key={item.chave}
            className="coluna"
            /* A cascata é da barra e não do contentor. A `.o-stagger` da casa faz
               entrar com fade e subida, e somada ao crescimento da coluna davam
               dois movimentos no mesmo elemento — lê-se como agitação. Aqui
               cresce da linha de base, que é o que diz "isto é uma quantidade",
               e o índice só atrasa a partida. */
            /* `--fv` é a fracção do valor, posta no pai para o rótulo directo a
               poder ler: o `--f` da barra vive no irmão, e uma variável de CSS
               desce mas não atravessa. Sem isto o rótulo caía para a linha de
               base em vez de ficar por cima da barra. */
            style={{
              "--i": i,
              "--fv": p.maximo > 0
                ? Math.max(0, Math.min(1, (p.idioma === "meta"
                  ? (item as ColunaMeta).valor
                  : Math.max((item as ColunaPar).a, (item as ColunaPar).b)) / p.maximo))
                : 0,
            } as CSSProperties}
            data-destaque={destacada ? "" : undefined}
            data-apontada={comRotulo && !destacada ? "" : undefined}
            onPointerEnter={(e) => { if (e.pointerType === "mouse") setComORato(i); }}
            onPointerLeave={(e) => { if (e.pointerType === "mouse") setComORato((r) => (r === i ? null : r)); }}
            onClick={() => setFixada((f) => (f === i ? null : i))}
          >
            <div className="coluna__pilha">
              {p.idioma === "meta" ? (
                <>
                  {/* A hachura primeiro, no fundo do empilhamento: é a
                      capacidade, e o que aconteceu desenha-se por cima dela. */}
                  <span
                    className="coluna__aura"
                    style={altura((item as ColunaMeta).meta, p.maximo)}
                    aria-hidden="true"
                  />
                  <span
                    className="coluna__valor"
                    style={altura((item as ColunaMeta).valor, p.maximo)}
                    aria-label={`${item.rotulo}: ${p.formato((item as ColunaMeta).valor)}`}
                  />
                </>
              ) : (
                <>
                  <span className="coluna__aura coluna__aura--a" style={altura((item as ColunaPar).a, p.maximo)} aria-hidden="true" />
                  <span className="coluna__aura coluna__aura--b" style={altura((item as ColunaPar).b, p.maximo)} aria-hidden="true" />
                  <span
                    className="coluna__valor coluna__valor--a"
                    style={altura((item as ColunaPar).a, p.maximo)}
                    aria-label={`${item.rotulo}, ${p.series[0]}: ${p.formato((item as ColunaPar).a)}`}
                  />
                  <span
                    className="coluna__valor coluna__valor--b"
                    style={altura((item as ColunaPar).b, p.maximo)}
                    aria-label={`${item.rotulo}, ${p.series[1]}: ${p.formato((item as ColunaPar).b)}`}
                  />
                </>
              )}

              {comRotulo && (
                <span className="coluna__rotulo-directo" aria-hidden={destacada ? undefined : true}>
                  {p.idioma === "meta"
                    ? p.formato((item as ColunaMeta).valor)
                    : `${p.formato((item as ColunaPar).a)} · ${p.formato((item as ColunaPar).b)}`}
                </span>
              )}
            </div>
            <span className="coluna__eixo">{rotula ? item.rotulo : ""}</span>
          </div>
        );
      })}
    </div>
  );
}

/** A fração vai como variável de CSS e não como altura em píxeis: a transição
 *  de entrada precisa de um valor de partida, e `@starting-style` sobre uma
 *  percentagem é a única forma de a barra crescer da base sem keyframes. */
function altura(v: number, maximo: number): CSSProperties {
  const f = maximo > 0 ? Math.max(0, Math.min(1, v / maximo)) : 0;
  return { "--f": f } as CSSProperties;
}
