import { useState } from "react";
import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { Nota } from "./Nota";
import { Folha } from "./Folha";
import { Icone } from "../lib/Icone";
import { data, diaDaSemanaCurto, duracao, hora } from "../lib/formato";
import { fimDaReserva } from "../residente/dados";
import type { Quem } from "../residente/dados";
import type { Reserva, Zona } from "../dados/seed";
import { eReservaDeDias, quandoDaReserva } from "../dados/zonas";

/** Uma reserva por inteiro, e o botão de a desmarcar.
 *
 *  O cartão da lista diz o espaço, a hora e quem — e não diz a data, de
 *  propósito: quem a diz é o rótulo do troço. Aqui diz-se tudo, porque esta
 *  folha abre-se fora do contexto que a explicava.
 *
 *  Desmarcar só aparece nas minhas e só enquanto não acabarem. A de outra
 *  pessoa vê-se e mais nada: numa casa partilhada, quem marcou é quem
 *  desmarca, e um botão que não devia estar ali é pior do que não haver
 *  botão nenhum.
 *
 *  Uma reserva de um dia ou mais troca o dia e a hora pelo começo e pelo fim,
 *  cada um com o dia da semana: "Segunda, 12 Out 2026, 10:00" e "Quarta, 14
 *  Out 2026, 10:00". Um dia e uma hora só diziam metade dela. */
export function FichaDeReserva({ reserva, zona, quem, agora, aoFechar, aoDesmarcar }: {
  reserva: Reserva | null;
  zona?: Zona;
  quem: Quem;
  agora: Date;
  aoFechar: () => void;
  /** Desmarca, e devolve a razão por que não se desmarcou, ou `null`. */
  aoDesmarcar: (x: Reserva) => Promise<string | null>;
}) {
  const [recusa, setRecusa] = useState<string | null>(null);
  if (!reserva) return <Folha aberta={false} aoFechar={aoFechar} titulo="">{null}</Folha>;

  const fim = fimDaReserva(reserva);
  const acabou = fim <= agora.getTime();
  const podeDesmarcar = quem.eu && !acabou;
  const deDias = eReservaDeDias(reserva);

  const linhas = [
    { rotulo: "Espaço", valor: zona?.nome ?? "Espaço" },
    ...(deDias
      ? [
        { rotulo: "Começa", valor: diaEHora(reserva.inicio) },
        { rotulo: "Acaba", valor: diaEHora(new Date(fim).toISOString()) },
      ]
      : [
        { rotulo: "Dia", valor: data(reserva.inicio) },
        { rotulo: "Hora", valor: quandoDaReserva(reserva) },
      ]),
    { rotulo: "Duração", valor: duracao(reserva.minutos) },
    {
      rotulo: "Reservado por",
      valor: quem.quarto ? `${quem.nome} · ${quem.quarto}` : quem.nome,
    },
  ];

  return (
    <Folha
      aberta
      aoFechar={aoFechar}
      titulo={zona?.nome ?? "Reserva"}
      subtitulo={deDias ? quandoDaReserva(reserva) : `${data(reserva.inicio)} · ${hora(reserva.inicio)}`}
      rodape={
        podeDesmarcar ? (
          <>
            <button type="button" className="o-btn marcar__voltar" onClick={aoFechar}>
              Fechar
            </button>
            <BotaoDeGuardar
              className="o-btn o-btn--danger"
              aoCarregar={async () => setRecusa(await aoDesmarcar(reserva))}
            >
              <Icone nome="trash" tamanho={20} />
              Desmarcar
            </BotaoDeGuardar>
          </>
        ) : (
          <button type="button" className="o-btn o-btn--primary" onClick={aoFechar}>
            Fechar
          </button>
        )
      }
    >
      <dl className="consumos__conta">
        {linhas.map((l) => (
          <div key={l.rotulo} className="consumos__linha">
            <dt>{l.rotulo}</dt>
            <dd>{l.valor}</dd>
          </div>
        ))}
      </dl>

      {recusa && <Nota tom="alerta">{recusa}</Nota>}
      {acabou && (
        <Nota>
          Esta reserva já passou. Fica na lista do dia a que pertence e sai de vista quando o dia
          acabar.
        </Nota>
      )}
      {!acabou && !quem.eu && (
        <Nota>O espaço está ocupado nesta hora. Quem marcou é quem desmarca.</Nota>
      )}
    </Folha>
  );
}

/** "Segunda, 12 Out 2026, 10:00": o dia da semana à frente, porque numa
 *  reserva de dois dias é por ele que se percebe quanto tempo é. */
const diaEHora = (iso: string) => `${diaDaSemanaCurto(new Date(iso))}, ${data(iso)}, ${hora(iso)}`;
