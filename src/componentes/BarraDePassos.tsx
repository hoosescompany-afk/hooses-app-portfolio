import { Icone } from "../lib/Icone";

/** Um passo da barra: o nome, a dica que se lê enquanto não se escolheu nada,
 *  e o que já se escolheu, que a substitui. */
export type PassoDaBarra = { nome: string; dica: string; valor: string | null };

/** A barra dos passos das folhas por passos — o "Novo contrato", o "Importar
 *  contrato", a "Nova casa" e o "Terminar contrato" —, presa ao topo da folha.
 *  É a da reserva — as mesmas classes, o mesmo comportamento —, com os passos
 *  que lhe chegam: diz quantos há, em qual se está e o que já se escolheu em
 *  cada um. Volta-se a um passo anterior carregando nele; ao seguinte, só
 *  quando o de agora está certo.
 *
 *  Era uma cópia em cada folha até 14 de outubro de 2026, quando chegou a
 *  quarta. `rotulo` é o que diz a quem ouve ("Passos do novo contrato"). */
export function BarraDePassos({ passos, passo, seguinteAlcancavel, aoIr, rotulo, fechada = false }: {
  passos: readonly PassoDaBarra[];
  passo: number;
  seguinteAlcancavel: boolean;
  aoIr: (i: number) => void;
  rotulo: string;
  /** Os passos todos dados e sem volta: o que eles faziam já se gravou (o
   *  "Novo contrato", no ecrã de enviar o convite). Nenhum se carrega. */
  fechada?: boolean;
}) {
  return (
    <ol className="passos novo-contrato__passos" aria-label={rotulo}>
      {passos.map((p, i) => {
        const alcancavel = !fechada && (i <= passo || (i === passo + 1 && seguinteAlcancavel));
        const estado = i === passo ? " is-atual" : i < passo ? " is-feito" : "";
        return (
          <li key={p.nome} className={`passos__item${estado}`}>
            <button
              type="button"
              className="passos__alvo"
              disabled={!alcancavel}
              aria-current={i === passo ? "step" : undefined}
              onClick={() => aoIr(i)}
            >
              <span className="passos__bola" aria-hidden="true">
                {i < passo ? <Icone nome="check" tamanho={16} /> : i + 1}
              </span>
              <span className="passos__nome">{p.nome}</span>
              <span className="passos__nota">{p.valor ?? p.dica}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
