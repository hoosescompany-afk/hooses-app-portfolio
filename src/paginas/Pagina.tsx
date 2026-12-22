import type { ReactNode } from "react";

/** Moldura comum a todas as páginas: título, subtítulo e ações à direita.
 *
 *  O título é quase sempre texto, mas pode levar uma ligação dentro: na ficha
 *  do contrato, "Quarto 3 · Barreiro T4", o nome da casa leva à ficha dela. */
export function Pagina({ titulo, subtitulo, acoes, children }: {
  titulo: ReactNode; subtitulo?: string; acoes?: ReactNode; children?: ReactNode;
}) {
  return (
    <>
      <div className="pagina__cabecalho">
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <h1 className="titulo">{titulo}</h1>
          {subtitulo && <p className="subtitulo">{subtitulo}</p>}
        </div>
        {acoes}
      </div>
      {children}
    </>
  );
}
