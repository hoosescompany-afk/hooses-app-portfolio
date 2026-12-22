import { Icone } from "../lib/Icone";
import { data } from "../lib/formato";
import { ESTADOS, TOM, ondeE, type Local } from "../residente/ocorrencias";
import type { Ocorrencia } from "../dados/seed";

/** Uma ocorrência na lista.
 *
 *  O cartão inteiro é o alvo e não leva botão próprio: uma seta discreta à
 *  direita e a ficha abre por cima. Mostra o essencial — o que é, onde, quando
 *  e em que pé está — e o texto todo fica para a ficha.
 *
 *  A etiqueta vai encostada à direita, como nas reservas: são a mesma fila de
 *  cartões e o olho procura o estado sempre no mesmo sítio. Colada ao título,
 *  a distância até ela mudava com o comprimento do assunto.
 *
 *  Um só estado por item. "Respondida" e "Sem nome" não são um segundo estado:
 *  a primeira é o que decide se se abre a ficha agora ou se fica para depois,
 *  e sem ela a resposta da gestão ficava escondida atrás de um toque que
 *  ninguém dá; a segunda é o que o próprio escolheu ao enviar. */
export function LinhaDeOcorrencia({ ocorrencia, locais, aoAbrir }: {
  ocorrencia: Ocorrencia;
  locais: Local[];
  aoAbrir: () => void;
}) {
  const local = ondeE(ocorrencia.onde, locais);
  const tom = TOM[ocorrencia.estado];

  return (
    <button type="button" className="o-card o-card--interactive residente__alvo ocorrencia" onClick={aoAbrir}>
      <span className="o-card__body residente__item">
        <span className="residente__icone">
          <Icone nome={ocorrencia.tipo === "problema" ? "wrench" : "sparkles"} tamanho={24} />
        </span>
        <span className="residente__texto">
          <span className="residente__nome">{ocorrencia.assunto}</span>
          <span className="o-caption ocorrencia__meta">
            <span>
              <Icone nome={local.icone} tamanho={16} />
              {local.nome}
            </span>
            <span>
              <Icone nome="calendar" tamanho={16} />
              {data(ocorrencia.criada)}
            </span>
            {ocorrencia.anonima && (
              <span>
                <Icone nome="eyeOff" tamanho={16} />
                Sem nome
              </span>
            )}
            {ocorrencia.resposta && (
              <span className="ocorrencia__respondida">
                <Icone nome="chat" tamanho={16} />
                Respondida
              </span>
            )}
          </span>
        </span>
        {/* Irmã do bloco de texto e não filha dele: a fila do cartão está
            centrada, e é por isso que a etiqueta fica no meio da altura em vez
            de colada à primeira linha do título. */}
        <span className={`o-badge${tom ? ` ${tom}` : ""}`}>
          {ESTADOS[ocorrencia.tipo][ocorrencia.estado]}
        </span>
        <Icone nome="chevronRight" className="residente__seta" />
      </span>
    </button>
  );
}
