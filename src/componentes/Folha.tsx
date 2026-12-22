import { useEffect, useId, useRef, useState } from "react";
import type { CSSProperties, PointerEvent as EventoDePonteiro, ReactNode } from "react";
import { Icone } from "../lib/Icone";

/** Modal centrado no desktop, folha que sobe de baixo no telemóvel, com pega.
 *
 *  Assenta em `.o-modal` de components.css, que já traz o vidro, o fundo e as
 *  transições; o que se acrescenta é a variante de baixo, que a biblioteca
 *  ainda não tem, e o arrastar para fechar.
 *
 *  Usa `<dialog>` nativo: traz de graça a camada de topo, o foco preso lá
 *  dentro, o Escape e o restauro do foco ao fechar. O que o nativo não faz é
 *  fechar ao carregar no fundo — isso trata-se aqui. */

/** Acima disto, larga-se e fecha, por mais devagar que se tenha arrastado. */
const LIMIAR_EM_PIXEIS = 110;
/** Um lançar rápido chega, mesmo sem percorrer a distância toda. */
const LIMIAR_DE_VELOCIDADE = 0.11;

export function Folha({
  aberta, aoFechar, titulo, subtitulo, cabecalho, children, rodape, classe, estilo, largarFicheiros,
}: {
  aberta: boolean;
  aoFechar: () => void;
  /** Quase sempre texto. Pode levar uma ligação dentro — na ficha da unidade,
   *  o nome da casa leva à ficha dela —, e o rótulo do diálogo continua a ser o
   *  texto todo. */
  titulo: ReactNode;
  subtitulo?: string;
  /** Uma variante de folha, quando o conteúdo precisa de outra largura. Até
   *  hoje só há uma: `folha--retrato`, para o vídeo filmado ao alto. */
  classe?: string;
  /** Variáveis de CSS para a folha inteira, quando o que lá dentro se mede por
   *  elas. O vídeo ao alto põe aqui a sua proporção, e é dela que a largura da
   *  folha e a caixa do leitor saem, as duas. */
  estilo?: CSSProperties;
  /** O que fica preso ao topo, por baixo do título: uma barra de passos, um
   *  filtro. Vive fora do corpo porque o corpo é o que rola, e um cabeçalho
   *  que rola com o conteúdo deixa de ser cabeçalho. */
  cabecalho?: ReactNode;
  children: ReactNode;
  rodape?: ReactNode;
  /** Ficheiros largados em qualquer ponto da folha, e não só no corpo: na ficha
   *  de uma conversa, a caixa de escrever está no rodapé, e é para lá que o
   *  olhar vai. Enquanto se arrasta por cima, a folha leva `data-a-largar`. */
  largarFicheiros?: { aceita: boolean; aoLargar: (ficheiros: File[]) => void };
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const arrasto = useRef<{ y: number; t: number; ponteiro: number } | null>(null);
  /* Um id por folha, e não um escrito à mão: há sempre várias montadas — as
     duas do sino, no cabeçalho, estão lá fechadas em todas as páginas — e com
     o mesmo id o rótulo de todas apontava para o título da primeira, vazio. */
  const idDoTitulo = useId();
  /* Onde o ponteiro desceu. Um clique que começa dentro da caixa e acaba no
     fundo — seleccionar um nome e largar um pouco fora — dispara no antepassado
     comum dos dois, que é o próprio <dialog>. */
  const desceuNoFundo = useRef(false);
  const [aLargar, setALargar] = useState(false);

  useEffect(() => {
    const el = dialogo.current;
    if (!el) return;
    if (aberta && !el.open) el.showModal();
    if (!aberta && el.open) el.close();
  }, [aberta]);

  /* O `close` nativo dispara com Escape, e não só com o nosso botão: sem isto
     o estado de quem chama ficava a dizer "aberta" com a folha já fechada. */
  useEffect(() => {
    const el = dialogo.current;
    if (!el) return;
    const aoFecharNativo = () => {
      el.style.transition = "";
      el.style.transform = "";
      arrasto.current = null;
      aoFechar();
    };
    el.addEventListener("close", aoFecharNativo);
    return () => el.removeEventListener("close", aoFecharNativo);
  }, [aoFechar]);

  /* Carregar no fundo fecha. O alvo é o próprio <dialog> só quando se acerta
     fora da caixa, porque o conteúdo vive todo em filhos — e o gesto tem de ter
     começado lá também, senão uma selecção largada fora da caixa fechava-a. */
  function aoCarregar(evento: React.MouseEvent<HTMLDialogElement>) {
    if (desceuNoFundo.current && evento.target === dialogo.current) dialogo.current?.close();
    desceuNoFundo.current = false;
  }

  /* --- Arrastar para fechar, só na variante de baixo ----------------------
     No desktop a folha é um modal centrado e não há para onde a puxar. */
  const eFolhaDeBaixo = () => window.matchMedia("(max-width: 640px)").matches;

  function agarrar(evento: EventoDePonteiro<HTMLDivElement>) {
    if (!eFolhaDeBaixo()) return;
    /* Um toque que começa num controlo da zona de arrasto — o Fechar, a
       ligação do título — é desse controlo, e não de arrastar. Capturado o
       ponteiro pela zona, o resto do gesto passava a ser dela, e o clique
       podia já não chegar ao controlo. */
    const controlo = evento.target instanceof Element ? evento.target.closest("a, button") : null;
    if (controlo && evento.currentTarget.contains(controlo)) return;
    /* Dedos a mais depois do primeiro são ignorados: sem isto, trocar de dedo a
       meio faz a folha saltar para a posição do novo. */
    if (arrasto.current) return;
    arrasto.current = { y: evento.clientY, t: evento.timeStamp, ponteiro: evento.pointerId };
    evento.currentTarget.setPointerCapture(evento.pointerId);
  }

  function arrastar(evento: EventoDePonteiro<HTMLDivElement>) {
    const inicio = arrasto.current;
    const el = dialogo.current;
    if (!inicio || !el || evento.pointerId !== inicio.ponteiro) return;

    const percorrido = evento.clientY - inicio.y;
    /* Para cima não há para onde ir, mas trava-se com atrito e não com parede:
       as coisas no mundo real abrandam antes de parar. */
    const y = percorrido >= 0 ? percorrido : percorrido / 4;
    el.style.transition = "none";
    /* Direto no elemento, e não por variável no pai: uma variável herdada
       obrigaria a recalcular o estilo de tudo o que está dentro da folha. */
    el.style.transform = `translateY(${y}px)`;
  }

  function largar(evento: EventoDePonteiro<HTMLDivElement>) {
    const inicio = arrasto.current;
    const el = dialogo.current;
    if (!inicio || !el || evento.pointerId !== inicio.ponteiro) return;
    arrasto.current = null;

    const percorrido = evento.clientY - inicio.y;
    const decorrido = Math.max(evento.timeStamp - inicio.t, 1);
    const velocidade = percorrido / decorrido;

    el.style.transition = "";
    el.style.transform = "";

    if (percorrido > LIMIAR_EM_PIXEIS || velocidade > LIMIAR_DE_VELOCIDADE) el.close();
  }

  return (
    <dialog
      ref={dialogo}
      className={classe ? `o-modal folha ${classe}` : "o-modal folha"}
      style={estilo}
      onPointerDown={(evento) => { desceuNoFundo.current = evento.target === dialogo.current; }}
      onClick={aoCarregar}
      aria-labelledby={idDoTitulo}
      data-a-largar={aLargar ? "" : undefined}
      /* Só ficheiros: um texto ou uma ligação arrastados para a caixa de escrever
         entram nela, como em qualquer campo. */
      onDragOver={largarFicheiros ? (e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        if (largarFicheiros.aceita) setALargar(true);
      } : undefined}
      onDragLeave={largarFicheiros ? (e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setALargar(false);
      } : undefined}
      onDrop={largarFicheiros ? (e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setALargar(false);
        if (largarFicheiros.aceita) largarFicheiros.aoLargar([...e.dataTransfer.files]);
      } : undefined}
    >
      {/* A pega e o cabeçalho são a zona de arrasto. O corpo fica de fora
          porque rola, e as duas coisas disputariam o mesmo gesto. */}
      <div
        className="folha__agarrar"
        onPointerDown={agarrar}
        onPointerMove={arrastar}
        onPointerUp={largar}
        onPointerCancel={largar}
      >
        <div className="folha__pega" aria-hidden="true" />
        <div className="o-modal__head">
          <div className="folha__titulos">
            <h2 id={idDoTitulo} className="o-modal__title">{titulo}</h2>
            {subtitulo && <p className="o-modal__sub">{subtitulo}</p>}
          </div>
          <button
            type="button"
            className="o-btn o-btn--icon o-btn--ghost o-pressable folha__fechar"
            aria-label="Fechar"
            onClick={() => dialogo.current?.close()}
          >
            <Icone nome="close" tamanho={20} />
          </button>
        </div>
      </div>
      {/* Fora da zona de arrasto: aqui há coisas em que se toca, e o mesmo
          gesto não pode servir para arrastar a folha e para escolher um passo. */}
      {cabecalho && <div className="folha__cabecalho">{cabecalho}</div>}
      <div className="o-modal__body">{children}</div>
      {rodape && <div className="o-modal__foot">{rodape}</div>}
    </dialog>
  );
}
