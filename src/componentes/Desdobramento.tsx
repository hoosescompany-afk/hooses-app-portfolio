import { rubricasCobradas } from "../dados/seed";
import type { Rubricas } from "../dados/seed";
import { euros } from "../lib/formato";

/** As três rubricas de um mês, com os nomes curtos, mais o acerto quando o há.
 *
 *  Serve tanto um pagamento como o contrato — as duas coisas têm as mesmas três
 *  rubricas, e essa é a razão de o tipo `Rubricas` existir à parte.
 *
 *  Vive aqui e não dentro das Rendas porque o Início mostra a mesma conta: o
 *  cartão do Status resume o próximo pagamento e as Rendas abrem-no, e são duas
 *  vistas do mesmo número. Duas cópias deste desdobramento acabariam a dizer
 *  coisas diferentes sobre o mesmo mês.
 *
 *  Só as rubricas que se cobram: numa casa inteira com a água e a luz em nome
 *  de quem lá mora, "Consumos 0,00 €" e "Serviços 0,00 €" eram duas linhas a
 *  explicar o que o contrato não tem. A renda fica sempre, mesmo sozinha — é
 *  ela que diz de que é feito o total. */
export function Desdobramento({ rubricas, acerto }: {
  rubricas: Rubricas;
  acerto?: number;
}) {
  return (
    <dl className="conta__rubricas">
      {rubricasCobradas(rubricas).map((rub) => (
        <div key={rub.campo}>
          <dt>{rub.curto}</dt>
          <dd>{euros(rubricas[rub.campo])}</dd>
        </div>
      ))}
      {/* "Consumos adicionais" e não "acerto de Agosto": a parcela de cima já se
          chama Consumos — é a provisão — e esta é o que passou dela. Dito
          assim, as duas leem-se como um par e não é preciso saber o que é um
          acerto nem de que mês vem. De que fecho veio explica-se nos Consumos,
          que é onde a conta se pode contestar. */}
      {acerto !== undefined && acerto !== 0 && (
        <div>
          {/* A menos, é uma conta que mudou depois de cobrada: desconta-se. */}
          <dt>{acerto > 0 ? "Consumos adicionais" : "Consumos a descontar"}</dt>
          <dd>{acerto > 0 ? "+" : "−"}{euros(Math.abs(acerto))}</dd>
        </div>
      )}
    </dl>
  );
}
