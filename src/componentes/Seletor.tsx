import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { Icone } from "../lib/Icone";

/** Uma opção do selector.
 *    `icone`    a cara da pílula é este ícone;
 *    `pessoa`   a cara é a de uma pessoa: a fotografia, quando a carregou,
 *               ou o ícone de pessoa — nunca as iniciais (ver Pessoa.tsx);
 *    sem nenhum dos dois, a pílula não leva cara e fica só com o nome;
 *    `abaixo`   uma legenda por baixo do nome, quando desempata dois nomes
 *               parecidos (o quarto de cada vizinho no Grupo). */
export type OpcaoDoSeletor<T> = {
  id: T;
  nome: string;
  icone?: string;
  pessoa?: boolean;
  fotografia?: string;
  abaixo?: string;
};

/** O selector de pílulas da app. Nasceu no Grupo do residente — as conversas —
 *  e passou a ser o único a 6 de outubro de 2026: os filtros dos Quartos tinham
 *  de seguir as regras dele, e havia três maneiras de escrever o mesmo
 *  segmento (o do Grupo, um `Escolha` e um primeiro `Seletor`).
 *
 *  As regras são as do Grupo, e não se negoceiam por página:
 *  - a calha é o `o-segment` da biblioteca, encostada à esquerda e do tamanho do
 *    que leva; quando não cabe, rola por dentro, sem barra à vista;
 *  - as setas vivem **dentro** da calha, uma em cada ponta, e só aparecem do
 *    lado onde há mesmo alguma coisa escondida. Dizem que há mais — no
 *    telemóvel, onde se arrasta, é só isso que falta — e no computador, onde não
 *    há arrastar, são o botão que lá chega;
 *  - o bordo do lado escondido esbate-se: uma pílula cortada a direito parece o
 *    fim da lista;
 *  - os itens não encolhem, e a cara redonda enche-se de acento na escolhida.
 *
 *  **O teclado é o de um grupo de escolhas**, e é o mesmo nos dois modos: o
 *  grupo é uma paragem de Tab só, a da escolhida, e as setas andam de opção em
 *  opção a escolher, com Home e End às pontas. Cada opção como paragem própria
 *  eram onze Tabs da pesquisa à tabela dos quartos, e o leitor de ecrã
 *  anunciava "botão de opção, 2 de 5" com setas que não faziam nada.
 *
 *  **A escolhida fica sempre à vista.** No telemóvel a fila rola, e quem chegava
 *  a `?estado=atraso` via "Todos, Ocupados, Reservados" sem nenhum marcado. Rola
 *  a fila e só ela; a página não se mexe.
 *
 *  O `modo` muda só a semântica, e não o desenho. "filtro" quando a escolha só
 *  diz o que entra numa lista que é sempre a mesma — os quartos, as reservas —,
 *  e aí é `radiogroup`, como a biblioteca prevê para o rádio de um grupo.
 *  "separadores" quando troca o que está por baixo — a conversa no Grupo —, e
 *  aí é `tablist`. */
export function Seletor<T extends string | null>({
  rotulo, opcoes, escolhida, aoEscolher, modo = "filtro", rotulosDasSetas, classe,
}: {
  rotulo: string;
  opcoes: readonly OpcaoDoSeletor<T>[];
  escolhida: T;
  /** `pelasSetas` diz que a escolha veio do teclado, a percorrer as opções.
   *  Quem guarda a escolha no endereço substitui a entrada do histórico em vez
   *  de empilhar uma por seta: cinco setas não podem ser cinco "voltar". */
  aoEscolher: (id: T, pelasSetas: boolean) => void;
  modo?: "filtro" | "separadores";
  /** O que as setas da calha dizem a quem ouve o ecrã: "Ver as conversas
   *  anteriores", "Ver mais conversas". Por omissão fala de opções. */
  rotulosDasSetas?: [esquerda: string, direita: string];
  /** Classe a mais na calha, para a disposição de cada página. */
  classe?: string;
}) {
  const fila = useRef<HTMLDivElement>(null);
  const [maisEsq, setMaisEsq] = useState(false);
  const [maisDir, setMaisDir] = useState(false);
  const eFiltro = modo === "filtro";

  /* Mede-se ao rolar e ao mudar de tamanho. O `resize` apanha também a rotação
     do telemóvel, que é quando a fila passa de caber a não caber. Volta a medir
     quando o número de opções muda, que é quando a largura muda sem rolar. */
  const quantas = opcoes.length;
  useEffect(() => {
    const el = fila.current;
    if (!el) return;
    const medir = () => {
      setMaisEsq(el.scrollLeft > 2);
      setMaisDir(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
    };
    medir();
    el.addEventListener("scroll", medir, { passive: true });
    window.addEventListener("resize", medir);
    return () => {
      el.removeEventListener("scroll", medir);
      window.removeEventListener("resize", medir);
    };
  }, [quantas]);

  /* Antes de pintar, para a escolhida não aparecer cortada e saltar depois. */
  useLayoutEffect(() => {
    const el = fila.current;
    const item = el?.querySelector<HTMLElement>("[data-escolhida]");
    if (!el || !item) return;
    const caixa = el.getBoundingClientRect();
    const alvo = item.getBoundingClientRect();
    if (alvo.left < caixa.left) el.scrollLeft -= caixa.left - alvo.left;
    else if (alvo.right > caixa.right) el.scrollLeft += alvo.right - caixa.right;
  }, [escolhida]);

  /* Sem nenhuma escolhida, a paragem é a primeira: o grupo tem de se poder
     alcançar na mesma. */
  const comParagem = opcoes.some((o) => o.id === escolhida) ? escolhida : opcoes[0]?.id;

  function aoTeclar(evento: KeyboardEvent<HTMLDivElement>) {
    const botoes = [...(fila.current?.querySelectorAll<HTMLButtonElement>("[role='radio'], [role='tab']") ?? [])];
    const daqui = botoes.indexOf(evento.target as HTMLButtonElement);
    if (daqui < 0) return;
    const ultimo = botoes.length - 1;
    const destino = evento.key === "ArrowRight" || evento.key === "ArrowDown" ? (daqui === ultimo ? 0 : daqui + 1)
      : evento.key === "ArrowLeft" || evento.key === "ArrowUp" ? (daqui === 0 ? ultimo : daqui - 1)
        : evento.key === "Home" ? 0
          : evento.key === "End" ? ultimo
            : null;
    if (destino === null) return;
    evento.preventDefault();
    botoes[destino].focus();
    if (opcoes[destino].id !== escolhida) aoEscolher(opcoes[destino].id, true);
  }

  const [setaEsq, setaDir] = rotulosDasSetas ?? ["Ver as opções anteriores", "Ver mais opções"];

  return (
    <div className={classe ? `seletor o-segment o-segment--inline ${classe}` : "seletor o-segment o-segment--inline"}>
      <Seta lado="esq" mostra={maisEsq} rotulo={setaEsq} aoCarregar={() => deslizar(fila.current, -1)} />
      <div
        ref={fila}
        className="seletor__fila"
        role={eFiltro ? "radiogroup" : "tablist"}
        aria-label={rotulo}
        data-mais-esq={maisEsq ? "" : undefined}
        data-mais-dir={maisDir ? "" : undefined}
        onKeyDown={aoTeclar}
      >
        {opcoes.map((o) => {
          const sim = o.id === escolhida;
          return (
            <button
              key={o.id ?? ""}
              type="button"
              className="o-segment__item o-pressable"
              role={eFiltro ? "radio" : "tab"}
              aria-checked={eFiltro ? sim : undefined}
              aria-selected={eFiltro ? undefined : sim}
              tabIndex={o.id === comParagem ? 0 : -1}
              data-escolhida={sim ? "" : undefined}
              onClick={() => { if (!sim) aoEscolher(o.id, false); }}
            >
              {(o.icone || o.pessoa) && (
                <span className="seletor__cara" aria-hidden="true">
                  {o.pessoa && o.fotografia
                    ? <img src={o.fotografia} alt="" />
                    : <Icone nome={o.icone ?? "user"} tamanho={16} />}
                </span>
              )}
              {/* A legenda por baixo do nome, e não ao lado: ao lado duplicava a
                  largura de cada pílula e obrigava a arrastar uma fila que cabia. */}
              <span className="seletor__quem">
                {o.nome}
                {o.abaixo && <span className="seletor__legenda">{o.abaixo}</span>}
              </span>
            </button>
          );
        })}
      </div>
      <Seta lado="dir" mostra={maisDir} rotulo={setaDir} aoCarregar={() => deslizar(fila.current, 1)} />
    </div>
  );
}

/** A seta de um dos lados. Fica pousada no vidro da calha, sem fundo próprio em
 *  repouso: uma segunda superfície fazia dela um controlo à parte em vez da
 *  ponta da calha. Não é paragem de Tab — o teclado já anda pelas setas do
 *  grupo, e chega a todas as opções sem ela. */
function Seta({ lado, mostra, rotulo, aoCarregar }: {
  lado: "esq" | "dir";
  mostra: boolean;
  rotulo: string;
  aoCarregar: () => void;
}) {
  if (!mostra) return null;
  return (
    <button
      type="button"
      tabIndex={-1}
      className={`seletor__seta seletor__seta--${lado} o-pressable`}
      aria-label={rotulo}
      onClick={aoCarregar}
    >
      <Icone nome={lado === "esq" ? "chevronLeft" : "chevronRight"} tamanho={16} />
    </button>
  );
}

/** Corre a fila cerca de dois terços da sua largura, para a pílula seguinte
 *  ficar à vista sem se perder de vista aquela em que se estava. */
function deslizar(el: HTMLElement | null, sentido: 1 | -1) {
  if (!el) return;
  const suave = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollBy({ left: sentido * el.clientWidth * 0.66, behavior: suave ? "smooth" : "auto" });
}
