import { Icone } from "../lib/Icone";
import type { Zona } from "../dados/seed";
import type { FechoDeEspaco } from "../reservas/fechos";
import { aDecorrer, espacosDoFecho, quandoDoFecho } from "../reservas/fechos";

/** Um fecho da gestão no meio das reservas do residente, nas Reservas e no
 *  Início (caderno `2026-10-12-reservas.md`, ponto 8).
 *
 *  A forma da `LinhaDeReserva`, para se ler como mais uma coisa que ocupa os
 *  espaços: o cadeado no lugar do ícone do espaço, os espaços que fecha, quando
 *  — sempre com os dias, que um fecho atravessa os títulos dos troços —, e o
 *  motivo na linha onde uma reserva tem a pessoa. É um artigo e não se abre:
 *  diz tudo o que há para dizer, e não há nada que o residente lhe possa fazer.
 *  A etiqueta é "Fechado", o letreiro, que não concorda com nenhum nome. */
export function LinhaDoFecho({ fecho, zonas, agora }: {
  fecho: FechoDeEspaco;
  zonas: readonly Zona[];
  agora: Date;
}) {
  return (
    <article className="o-card residente__reserva residente__fecho">
      <div className="o-card__body reserva">
        <span className="residente__icone">
          <Icone nome="lock" tamanho={24} />
        </span>
        <span className="reserva__corpo">
          <span className="residente__nome">{espacosDoFecho(fecho, zonas)}</span>
          <p className="reserva__meta o-caption">
            <span>
              <Icone nome="clock" tamanho={16} />
              {quandoDoFecho(fecho)}
            </span>
          </p>
          <p className="reserva__meta o-caption">
            <span>
              <Icone nome="info" tamanho={16} />
              <span className="o-sr-only">Motivo:&nbsp;</span>
              {fecho.motivo}
            </span>
          </p>
        </span>
        <span className="o-badge o-badge--warning">{aDecorrer(fecho, agora) ? "Fechado agora" : "Fechado"}</span>
      </div>
    </article>
  );
}
