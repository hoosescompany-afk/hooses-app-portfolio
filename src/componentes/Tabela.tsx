import { useState } from "react";
import type { JSX, MouseEvent, ReactNode } from "react";
import { Icone } from "../lib/Icone";

/** Uma coluna da tabela.
 *
 *  A célula é uma função e não um campo, porque quase nenhuma coluna da gestão
 *  é um valor cru: o inquilino leva o avatar, o pagamento leva a etiqueta e os
 *  dias de atraso por baixo, o contrato leva quanto falta. Quem sabe desenhar a
 *  célula é o ecrã; a tabela só sabe pô-la no sítio. */
export type Coluna<T> = {
  /** Identifica a coluna: é a chave do React e é a ela que `ordemInicial` e
   *  `ordem` se referem. */
  chave: string;
  /** O que se lê no cabeçalho. Pode ir vazio, e então é o `rotulo` que diz ao
   *  leitor de ecrã o que a coluna é. */
  titulo: string;
  /** O nome da coluna para o leitor de ecrã, quando é outro que não o título
   *  visível (ou quando o título vai vazio). Substitui-o, não se lhe soma. */
  rotulo?: string;
  celula: (linha: T) => ReactNode;
  /** Encostada à direita e com algarismos tabulares, no cabeçalho e nas
   *  células, para os valores se lerem em coluna. */
  numerica?: boolean;
  /** Torna a coluna ordenável. Recebe duas linhas e diz qual vem primeiro em
   *  sentido ascendente; o descendente é o mesmo comparador ao contrário. */
  ordenar?: (a: T, b: T) => number;
  /** Classe a mais, posta no cabeçalho e em todas as células da coluna. */
  classe?: string;
};

export type Ordem = { chave: string; sentido: "asc" | "desc" };

/** Uma linha que abre tem de dizer o que abre. O tipo obriga a trazer as duas
 *  coisas juntas: sem o rótulo, o botão da seta de cada linha chamava-se só
 *  "Abrir", e quem ouve o ecrã ficava com catorze botões iguais. */
type Abertura<T> =
  | {
      /** A linha inteira é o alvo: carregar em qualquer sítio dela abre-a. */
      aoAbrir: (linha: T) => void;
      /** O nome do botão da seta, que é o caminho do teclado e do leitor de
       *  ecrã: "Abrir Quarto 3, Barreiro T4". */
      rotuloDaLinha: (linha: T) => string;
    }
  | { aoAbrir?: undefined; rotuloDaLinha?: undefined };

/** Quem guarda a ordem. Por omissão é a tabela, e a ordem vive enquanto ela
 *  estiver montada: chega quando a ficha abre por cima da lista, como nos
 *  Quartos. Quando a ficha é outra página, a lista desmonta-se e a ordem ia
 *  com ela; aí é a página que a guarda — no endereço — e a tabela só a mostra
 *  e avisa quando se carrega num cabeçalho. O tipo não deixa misturar as duas
 *  maneiras. */
type Ordenacao =
  | {
      /** A ordem com que a tabela abre. Só vale à montagem: depois é de quem
       *  a usa, carregando nos cabeçalhos. */
      ordemInicial?: Ordem;
      ordem?: undefined;
      aoOrdenar?: undefined;
    }
  | {
      ordemInicial?: undefined;
      /** A ordem que se mostra, guardada por quem usa a tabela. */
      ordem: Ordem;
      /** A ordem que um carregar no cabeçalho pede. A tabela não a aplica
       *  sozinha: espera que volte em `ordem`. */
      aoOrdenar: (ordem: Ordem) => void;
    };

export type PropsDaTabela<T> = {
  linhas: readonly T[];
  colunas: readonly Coluna<T>[];
  chave: (linha: T) => string;
  /** O `<caption>`, só para o leitor de ecrã: o título da página já o diz a
   *  quem vê. Sem ponto final, porque a tabela pode acrescentar-lhe a dica da
   *  ordenação. */
  legenda: string;
  /** O que aparece no lugar das linhas quando não há nenhuma. */
  vazio?: ReactNode;
} & Ordenacao & Abertura<T>;

/** O que, dentro de uma célula, já sabe o que fazer com um clique. Um clique
 *  que caia num destes não abre a linha: uma ligação para o email do inquilino
 *  ou um botão dentro da célula fazem a sua coisa e só a sua. O botão da seta
 *  também está aqui, e abre a linha pelo seu próprio clique. */
const CLICAVEL = "a[href], button, input, select, textarea, label, summary, [role='button'], [role='link'], [contenteditable='true']";

/** Tabela de dados da gestão, sobre a `.o-table` da biblioteca.
 *
 *  **A linha inteira é o alvo**, como os cartões das listas: sem botão próprio
 *  por linha, uma seta discreta à direita e a ficha abre por cima. O `<tr>`
 *  ouve o rato; o teclado e o leitor de ecrã chegam lá pelo botão da seta, que
 *  é o único sítio focável da linha. Um `<tr>` com `tabindex` e `role="button"`
 *  seria o atalho, e partia a tabela: o leitor de ecrã deixava de a ler como
 *  linhas e colunas.
 *
 *  **A primeira coluna é o cabeçalho da linha** (`<th scope="row">`). É ela que
 *  diz de que linha se fala, e é por isso que quem navega célula a célula ouve
 *  "Quarto 3, Mensalidade, 420 €" e não só "420 €".
 *
 *  **A ordenação é estável e parte sempre da ordem recebida.** Ordenar pela
 *  mensalidade e depois pelo contrato não guarda nada da primeira: os empates
 *  ficam pela ordem em que as linhas chegaram, que é a que o ecrã escolheu
 *  (por casa e por nome, nos quartos). Encadear ordens anteriores dava uma
 *  tabela cuja arrumação dependia do caminho que se fez até ela.
 *
 *  O `aria-sort` vai só no cabeçalho da coluna ordenada, e a ausência dele é o
 *  "none". É o que o ARIA pede (um cabeçalho de cada vez) e é o que a
 *  biblioteca espera: o CSS dela trata qualquer `th[aria-sort]` como activo. */
export function Tabela<T>(props: PropsDaTabela<T>): JSX.Element {
  const { linhas, colunas, chave, legenda, vazio } = props;
  const abrir = props.aoAbrir ? { aoAbrir: props.aoAbrir, rotulo: props.rotuloDaLinha } : null;

  const [ordemPropria, setOrdemPropria] = useState<Ordem | null>(props.ordemInicial ?? null);
  const ordem = props.ordem ?? ordemPropria;

  const ordenadaPor = ordem ? colunas.find((c) => c.chave === ordem.chave)?.ordenar : undefined;
  const visiveis = ordem && ordenadaPor
    ? [...linhas].sort((a, b) => (ordem.sentido === "asc" ? ordenadaPor(a, b) : ordenadaPor(b, a)))
    : linhas;

  const ordenavel = colunas.some((c) => c.ordenar);
  const numeroDeColunas = colunas.length + (abrir ? 1 : 0);

  /** Primeiro carregar ordena de forma ascendente; voltar a carregar na mesma
   *  coluna inverte, e assim sucessivamente. Não há terceiro estado "sem
   *  ordem": a tabela tem sempre uma ordem que se percebe, e a de origem
   *  recupera-se pela coluna que lhe corresponde. */
  function ordenarPor(coluna: Coluna<T>) {
    const nova: Ordem = ordem?.chave === coluna.chave
      ? { chave: coluna.chave, sentido: ordem.sentido === "asc" ? "desc" : "asc" }
      : { chave: coluna.chave, sentido: "asc" };
    if (props.aoOrdenar) props.aoOrdenar(nova);
    else setOrdemPropria(nova);
  }

  function aoCarregarNaLinha(evento: MouseEvent<HTMLTableRowElement>, linha: T) {
    if (!abrir || evento.defaultPrevented) return;
    const clicavel = (evento.target as Element).closest(CLICAVEL);
    if (clicavel && evento.currentTarget.contains(clicavel)) return;
    /* Arrastar para seleccionar texto — copiar um nome, um valor — também
       acaba num clique. Se no fim há texto seleccionado, era isso que se
       queria fazer, e a ficha não se abre por cima. */
    if (window.getSelection()?.type === "Range") return;
    abrir.aoAbrir(linha);
  }

  return (
    <div className="o-table-wrap tabela">
      <table className="o-table">
        <caption className="o-sr-only">
          {legenda}
          {ordenavel && ", ordenável pelos cabeçalhos com botão"}
        </caption>
        <thead>
          <tr>
            {colunas.map((coluna) => {
              const sentido = ordem?.chave === coluna.chave && coluna.ordenar ? ordem.sentido : null;
              const nome = coluna.rotulo ? (
                <>
                  <span aria-hidden="true">{coluna.titulo}</span>
                  <span className="o-sr-only">{coluna.rotulo}</span>
                </>
              ) : coluna.titulo;
              /* A seta da ordem fica do lado de dentro da coluna: à direita do
                 título no texto, à esquerda nos números. Invisível, continua a
                 ocupar o lugar, e do outro lado empurrava o título para fora
                 do alinhamento dos valores por baixo dele. */
              const seta = <Icone nome="arrowUp" tamanho={16} />;
              return (
                <th
                  key={coluna.chave}
                  scope="col"
                  className={classes(coluna.numerica && "o-table__num", coluna.classe)}
                  aria-sort={sentido === "asc" ? "ascending" : sentido === "desc" ? "descending" : undefined}
                >
                  {coluna.ordenar ? (
                    <button type="button" className="o-table__sort" onClick={() => ordenarPor(coluna)}>
                      {coluna.numerica && seta}
                      {nome}
                      {!coluna.numerica && seta}
                    </button>
                  ) : nome}
                </th>
              );
            })}
            {abrir && (
              <th scope="col" className="tabela__seta">
                <span className="o-sr-only">Abrir</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {visiveis.length === 0 ? (
            <tr className="o-table__empty">
              <td colSpan={numeroDeColunas}>
                {vazio ?? <p className="o-caption">Nada para mostrar.</p>}
              </td>
            </tr>
          ) : (
            visiveis.map((linha) => (
              <tr
                key={chave(linha)}
                className={abrir ? "tabela__alvo" : undefined}
                onClick={abrir ? (evento) => aoCarregarNaLinha(evento, linha) : undefined}
              >
                {colunas.map((coluna, indice) => {
                  const classe = classes(coluna.numerica && "o-table__num", coluna.classe);
                  return indice === 0 ? (
                    <th key={coluna.chave} scope="row" className={classe}>{coluna.celula(linha)}</th>
                  ) : (
                    <td key={coluna.chave} className={classe}>{coluna.celula(linha)}</td>
                  );
                })}
                {abrir && (
                  <td className="tabela__seta">
                    <button
                      type="button"
                      className="tabela__abrir"
                      aria-label={abrir.rotulo(linha)}
                      onClick={() => abrir.aoAbrir(linha)}
                    >
                      <Icone nome="chevronRight" />
                    </button>
                  </td>
                )}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

function classes(...nomes: (string | false | undefined)[]): string | undefined {
  return nomes.filter(Boolean).join(" ") || undefined;
}
