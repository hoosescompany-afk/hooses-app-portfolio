import { useLayoutEffect } from "react";
import { useLocation, useNavigate, useNavigationType } from "react-router-dom";

/* ---------------------------------------------------------------------------
   Da lista à ficha e de volta
   ----------------------------------------------------------------------------
   Os Inquilinos foram a primeira lista a abrir páginas-filhas, e os Contratos
   a segunda; o caminho de ida e volta é o mesmo nas duas, e vive aqui para não
   se escrever duas vezes com duas pequenas diferenças. Quatro peças:

   - a lista abre a ficha com `useAberturaDaLista`, que deixa no estado da
     navegação o endereço dela tal como está (`VindoDaLista`) e guarda onde a
     janela estava;
   - a ficha sobe ao topo a cada ficha nova com `useTopoDaFicha`;
   - o Voltar da ficha é o `VoltarALista` (`componentes/VoltarALista.tsx`),
     que lê esse estado com `listaDeOrigem`;
   - a lista, ao voltar pelo histórico, repõe a janela com `useScrollDaLista`.

   Fica num ficheiro de `lib` e não no do componente porque o componente só
   pode exportar componentes: o resto partia o recarregamento a quente.
   ------------------------------------------------------------------------ */

/** O que a lista deixa no `location.state` ao abrir uma ficha. */
export type VindoDaLista = {
  /** A lista tal como estava — caminho e `location.search`, com os filtros, a
   *  pesquisa, a vista e a ordem: `/inquilinos?casa=c1&estado=atraso`. É para
   *  aqui que o Voltar leva. */
  lista: string;
  /** Se a entrada de antes desta, no histórico, é essa mesma lista. Só então
   *  o Voltar recua em vez de a abrir de novo. A lista põe-no a `true`; uma
   *  ficha que passa a lista a outra ficha da mesma lista põe-no a `false`. */
  recua: boolean;
};

/** De onde se veio, lido do `location.state` de uma ficha cuja lista é
 *  `destino` ("/inquilinos", "/contratos").
 *
 *  Só se aceita o que for mesmo um endereço dessa lista: o estado da
 *  navegação não é sítio de onde se tire um caminho qualquer, e o caminho do
 *  Voltar é sempre o da lista. Por isso é que leva o caminho e não só a
 *  pesquisa — o estado que a lista dos Contratos deixasse, levado por engano a
 *  uma ficha de inquilino, punha-lhe os filtros dos contratos e um recuar para
 *  o sítio errado; assim não passa da verificação. Sem estado, ou com um que
 *  não serve — quem entra pelo endereço, quem vem dos Quartos ou de outra
 *  ficha —, volta-se à lista sem filtros e sem recuar. */
export function listaDeOrigem(estado: unknown, destino: string): VindoDaLista {
  const semNada: VindoDaLista = { lista: destino, recua: false };
  if (typeof estado !== "object" || estado === null || !("lista" in estado)) return semNada;
  const { lista } = estado;
  /* Com a barra no fim também é a lista: o router responde a "/contratos/"
     como a "/contratos", e quem lá entrou assim — por um marcador, por um
     endereço escrito à mão — deixa-a no caminho. Recusada, o Voltar perdia os
     filtros e o sítio na lista, sem se perceber porquê. */
  const daLista = typeof lista === "string" && [destino, `${destino}/`].some(
    (caminho) => lista === caminho || lista.startsWith(`${caminho}?`),
  );
  if (!daLista) return semNada;
  return { lista, recua: "recua" in estado && estado.recua === true };
}

/** O estado que uma ficha passa a outra ficha da mesma lista — a do outro
 *  titular, nos Inquilinos —, para o Voltar de lá continuar a levar à lista
 *  como estava.
 *
 *  Leva a lista, mas não o recuar: a entrada de antes da segunda ficha é a
 *  primeira, e recuar levava a ela com o rótulo da lista escrito. */
export function paraOutraFicha(estado: unknown, destino: string): VindoDaLista {
  return { lista: listaDeOrigem(estado, destino).lista, recua: false };
}

/** Onde estava a janela em cada entrada do histórico que uma lista deixou,
 *  pela chave da entrada. Fora do componente porque a lista desmonta-se ao
 *  abrir a página-filha, e a posição tem de lhe sobreviver. */
const POSICOES = new Map<string, number>();

/** Uma lista que abre páginas-filhas — os Inquilinos e os Contratos, que
 *  abrem a ficha de cada pessoa e de cada contrato — volta ao sítio onde
 *  estava.
 *
 *  O `BrowserRouter` não trata do scroll da janela, e o restauro do browser
 *  repõe-no antes de a lista voltar a existir, contra uma página vazia. Quem
 *  abria a ficha da Inês a meio da lista e voltava encontrava-a no topo, ou à
 *  altura a que estava a ficha.
 *
 *  Não é de toda a app, de propósito: os filtros no endereço e as folhas que
 *  abrem por endereço (as Instruções do residente) também mudam a entrada do
 *  histórico, e uma regra geral de "ao topo em cada navegação" fazia saltar a
 *  página a cada filtro escolhido. Por isso é a lista que diz quando sai — a
 *  função devolvida chama-se no gesto de abrir a filha — e é ela que, ao
 *  voltar pelo histórico, repõe onde estava.
 *
 *  Uma lista nova não a chama à mão: usa `useAberturaDaLista`, que a chama e
 *  deixa também o estado de que o Voltar precisa. */
export function useScrollDaLista() {
  const { key } = useLocation();
  const tipo = useNavigationType();

  useLayoutEffect(() => {
    if (tipo !== "POP") return;
    const y = POSICOES.get(key);
    if (y !== undefined) window.scrollTo(0, y);
  }, [key, tipo]);

  return () => {
    POSICOES.set(key, window.scrollY);
  };
}

/** O que se espalha numa `<Link>` que abre uma ficha a partir da lista. */
export type LigacaoDaLista = { to: string; state: VindoDaLista; onClick: () => void };

/** Como uma lista abre as suas fichas, pelos dois caminhos que tem:
 *
 *  - `ligacao(para)` dá o que se espalha na `<Link>` do cartão —
 *    `<Link {...ligacao(fichaDoContrato(id))} className="o-card …">` —: o
 *    endereço, o estado com a lista como está e o gesto que guarda a janela.
 *    Continua a ser uma ligação, e abre-se noutro separador como qualquer
 *    outra; aí o estado não vai, e a ficha volta à lista sem filtros;
 *  - `abrir(para)` faz o mesmo de uma vez, para a linha da tabela, que não é
 *    ligação (`Tabela`, `aoAbrir`).
 *
 *  O endereço da lista é o de agora, caminho e pesquisa, e por isso a mesma
 *  chamada serve qualquer lista sem lhe dizer qual é. */
export function useAberturaDaLista() {
  const { pathname, search } = useLocation();
  const navegar = useNavigate();
  const guardarScroll = useScrollDaLista();
  const vindo: VindoDaLista = { lista: pathname + search, recua: true };

  return {
    ligacao: (para: string): LigacaoDaLista => ({ to: para, state: vindo, onClick: guardarScroll }),
    abrir: (para: string) => {
      guardarScroll();
      navegar(para, { state: vindo });
    },
  };
}

/** Uma ficha começa no topo, ou na secção que o fragmento do endereço nomeia.
 *
 *  A janela rola com a página, e o router não a devolve ao topo: vinda da lista
 *  a meio, a ficha abria a meio também, e de uma ficha para a do outro titular
 *  abria à altura em que se carregou. Ao topo em cada ficha nova — `chave` é o
 *  id dela —, menos no voltar atrás e no avançar do browser, onde é ele que
 *  repõe onde se estava; e, com um fragmento ("/casas/c1#creditos"), no
 *  elemento com esse id, quando o há. Antes de pintar, para não se ver o
 *  salto. */
export function useTopoDaFicha(chave: string | undefined) {
  const tipo = useNavigationType();
  const { hash } = useLocation();
  useLayoutEffect(() => {
    if (tipo === "POP") return;
    /* Um endereço com fragmento ("#creditos") abre a ficha nessa secção, e não
       no topo: é a promessa de quem levou lá ("Ver os créditos"). */
    const alvo = hash.length > 1 ? document.getElementById(decodeURIComponent(hash.slice(1))) : null;
    if (alvo) alvo.scrollIntoView({ block: "start" });
    else window.scrollTo(0, 0);
  }, [chave, tipo, hash]);
}
