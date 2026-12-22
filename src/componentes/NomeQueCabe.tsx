import { useLayoutEffect, useRef, useState } from "react";

/** Um nome numa linha só: o inteiro quando cabe, o curto quando não.
 *
 *  Num cartão estreito, "Carolina Martins" partia em "Carolina" e "Martins",
 *  e o apelido ficava sozinho numa linha a parecer outra pessoa. Por decisão
 *  do Bruno a 6 de outubro de 2026, quando o nome inteiro não cabe na linha,
 *  o apelido passa à inicial — "Carolina M." —, e a pessoa continua a ler-se
 *  de uma vez.
 *
 *  Mede-se e não se adivinha. A largura que o nome tem para si é a da linha
 *  onde vive (`linha`), menos o que está antes dele — o ícone e o vão —, e a
 *  largura do nome inteiro mede-se com a letra que ele tem de facto. Volta a
 *  medir quando a linha muda de largura e quando a letra da marca acaba de
 *  carregar, que até lá o browser mede com a de recurso, mais estreita.
 *
 *  Quem ouve tem sempre o nome inteiro: o curto vai escondido do leitor de
 *  ecrã, e o inteiro vai-lhe dito por baixo. */
export function NomeQueCabe({ completo, curto, maisCurto, linha, className }: {
  completo: string;
  curto: string;
  /** Um terceiro degrau, para quando nem o curto cabe: o período de um
   *  contrato passa de "Set 2025 – Ago 2026" a "Set 25 – Ago 26" e daí a "até
   *  Ago 26". O último é o recurso, e fica mesmo que não caiba. */
  maisCurto?: string;
  /** O seletor do antepassado cuja largura é a da linha, como `.reserva__meta`. */
  linha: string;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  /* Qual dos textos se mostra: 0 o inteiro, 1 o curto, 2 o mais curto. */
  const [degrau, setDegrau] = useState(0);

  useLayoutEffect(() => {
    const el = ref.current;
    const contentor = el?.closest(linha);
    const textos = [completo, curto, ...(maisCurto ? [maisCurto] : [])];
    if (!el || !contentor || new Set(textos).size < 2) return;
    const pincel = document.createElement("canvas").getContext("2d");
    if (!pincel) return;

    const medir = () => {
      const estilo = getComputedStyle(el);
      pincel.font = `${estilo.fontWeight} ${estilo.fontSize} ${estilo.fontFamily}`;
      const inicio = el.getBoundingClientRect().left - contentor.getBoundingClientRect().left;
      const disponivel = contentor.clientWidth - inicio;
      /* Um píxel de folga: o browser arredonda a linha e o canvas não, e um
         nome que cabe à justa no canvas partia na página. */
      const primeiro = textos.findIndex((texto) => pincel.measureText(texto).width + 1 <= disponivel);
      setDegrau(primeiro === -1 ? textos.length - 1 : primeiro);
    };

    medir();
    /* Volta a medir quando a linha muda de largura e quando o próprio texto
       muda — é o que acontece quando a letra da marca chega e substitui a de
       recurso: a linha fica igual e o texto alarga. A letra carrega aos
       bocados, peso a peso, e um `fonts.ready` lido à montagem já podia estar
       resolvido antes de o peso deste texto ser pedido; por isso ouve-se
       também cada carregamento que acaba. Encontrado a 6 de outubro de 2026:
       o período de um contrato ficava partido em duas linhas porque se tinha
       medido com a letra de recurso, mais estreita. */
    const observador = new ResizeObserver(medir);
    observador.observe(contentor);
    observador.observe(el);
    let vivo = true;
    document.fonts?.ready.then(() => { if (vivo) medir(); });
    document.fonts?.addEventListener("loadingdone", medir);
    return () => {
      vivo = false;
      observador.disconnect();
      document.fonts?.removeEventListener("loadingdone", medir);
    };
  }, [completo, curto, maisCurto, linha]);

  const mostrado = degrau === 0 ? completo : degrau === 1 ? curto : (maisCurto ?? curto);
  if (mostrado === completo) return <span ref={ref} className={className}>{completo}</span>;
  return (
    <span ref={ref} className={className}>
      <span aria-hidden="true">{mostrado}</span>
      <span className="o-sr-only">{completo}</span>
    </span>
  );
}
