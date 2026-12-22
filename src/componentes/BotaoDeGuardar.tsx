import { useState } from "react";
import type { ReactNode, Ref } from "react";

/** Um botão que grava na base. Enquanto a gravação vai a caminho fica "a
 *  guardar" (`is-loading`, da biblioteca) e não se carrega outra vez: desde a
 *  passagem ao servidor, guardar deixou de ser instantâneo, e um segundo toque
 *  impaciente gravava duas vezes. O que o botão faz devolve a promessa da
 *  gravação; a frase do que se fez, ou a recusa, continua a ser de quem o usa. */
export function BotaoDeGuardar({ className, aoCarregar, children, desligado = false, ref }: {
  className: string;
  aoCarregar: () => void | Promise<unknown>;
  children: ReactNode;
  desligado?: boolean;
  ref?: Ref<HTMLButtonElement>;
}) {
  const [aGuardar, setAGuardar] = useState(false);

  async function carregar() {
    if (aGuardar) return;
    setAGuardar(true);
    try {
      await aoCarregar();
    } finally {
      setAGuardar(false);
    }
  }

  return (
    <button
      ref={ref}
      type="button"
      className={`${className}${aGuardar ? " is-loading" : ""}`}
      disabled={desligado || aGuardar}
      onClick={() => void carregar()}
    >
      {children}
    </button>
  );
}
