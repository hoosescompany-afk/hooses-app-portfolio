import { Icone } from "../lib/Icone";
import "../app/indicadores.css";

export type Indicador = { icone: string; etiqueta: string; valor: string; legenda?: string | null };

/** Os números de cima de uma página da gestão: o ícone, a etiqueta, o número e
 *  uma legenda por baixo. A peça dos indicadores do Painel no telemóvel, sem a
 *  cena: são os números de uma casa ou de um mês, e não a porta para outra
 *  página. Quatro numa fila no computador e dois a dois abaixo disso. Nasceu na
 *  Utilização e serve também as Despesas. */
export function Indicadores({ itens }: { itens: readonly Indicador[] }) {
  return (
    <div className="numeros">
      {itens.map((i) => (
        <section key={i.etiqueta} className="o-card numeros__cartao">
          <div className="o-card__body numeros__corpo">
            <span className="residente__icone numeros__icone" aria-hidden="true">
              <Icone nome={i.icone} tamanho={20} />
            </span>
            <h2 className="o-overline">{i.etiqueta}</h2>
            <p className="conta__valor numeros__valor"><strong>{i.valor}</strong></p>
            {i.legenda && <p className="o-caption legenda-de-valor">{i.legenda}</p>}
          </div>
        </section>
      ))}
    </div>
  );
}
