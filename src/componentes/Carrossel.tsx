import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Icone } from "../lib/Icone";

/** Secção com fila que anda de página em página.
 *
 *  Nenhum cartão fica cortado: a largura de cada um é uma fração exata da
 *  pista, decidida por `--carrossel-n` nas consultas de media, por isso cabem
 *  sempre N inteiros. Mantém-se `overflow-x: auto` com encaixe, para o dedo
 *  continuar a arrastar no telemóvel.
 *
 *  As setas vivem no cabeçalho, ao lado do título, e não sobre os cartões.
 *  Sobrepostas tapavam o conteúdo, e num ecrã estreito não há goteira onde as
 *  pôr de fora: no telemóvel ficavam mesmo por cima do título do cartão.
 *
 *  Desaparecem quando tudo cabe: um controlo que não faz nada é pior do que
 *  controlo nenhum. */
export function Carrossel({ titulo, id, nota, children }: {
  titulo: string;
  id: string;
  nota?: string;
  children: ReactNode;
}) {
  const pista = useRef<HTMLDivElement>(null);
  const [podeRecuar, setPodeRecuar] = useState(false);
  const [podeAvancar, setPodeAvancar] = useState(false);

  const medir = useCallback(() => {
    const el = pista.current;
    if (!el) return;
    /* Uma folga de 2 px absorve o arredondamento das larguras fracionárias,
       que senão deixava a seta ativa no fim da pista. */
    setPodeRecuar(el.scrollLeft > 2);
    setPodeAvancar(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
  }, []);

  useEffect(() => {
    const el = pista.current;
    if (!el) return;
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(el);
    return () => observador.disconnect();
  }, [medir, children]);

  const andar = (sentido: 1 | -1) => {
    const el = pista.current;
    if (!el) return;
    el.scrollBy({ left: sentido * el.clientWidth, behavior: "smooth" });
  };

  const temSetas = podeRecuar || podeAvancar;

  return (
    <section className="o-stack carrossel" aria-labelledby={id}>
      <div className="comunidade__cabecalho">
        <h2 id={id} className="o-h3">{titulo}</h2>
        {nota && <span className="o-caption">{nota}</span>}
        {temSetas && (
          <div className="carrossel__setas">
            <button
              type="button"
              className="carrossel__seta o-pressable"
              aria-label="Ver os anteriores"
              aria-controls={`${id}-pista`}
              disabled={!podeRecuar}
              onClick={() => andar(-1)}
            >
              <Icone nome="chevronLeft" tamanho={20} />
            </button>
            <button
              type="button"
              className="carrossel__seta o-pressable"
              aria-label="Ver os seguintes"
              aria-controls={`${id}-pista`}
              disabled={!podeAvancar}
              onClick={() => andar(1)}
            >
              <Icone nome="chevronRight" tamanho={20} />
            </button>
          </div>
        )}
      </div>

      <div id={`${id}-pista`} className="carrossel__pista" ref={pista} onScroll={medir}>
        {children}
      </div>
    </section>
  );
}
