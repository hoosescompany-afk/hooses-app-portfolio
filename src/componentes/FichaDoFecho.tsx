import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Folha } from "./Folha";
import { Nota } from "./Nota";
import { OQueSeFez } from "./FichaDaUnidade";
import { Icone } from "../lib/Icone";
import { contagem, data, diaEMes, hora } from "../lib/formato";
import { fichaDaCasa } from "../gestao/casas";
import type { EspacoDaGestao, QuemReservou } from "../gestao/utilizacao";
import { reabrir } from "../reservas/loja";
import { aDecorrer, espacosDoFecho, quandoDoFecho, reabrirApaga } from "../reservas/fechos";
import type { FechoDeEspaco, ReservaCancelada } from "../reservas/fechos";
import "../app/utilizacao-da-gestao.css";

/** A ficha de um fecho: que espaços, de quando a quando, porquê, quem fechou e
 *  as reservas que cancelou, e "Reabrir" (caderno `2026-10-12-reservas.md`,
 *  ponto 7).
 *
 *  Abre-se pelo endereço (`?fecho=`), como a ficha de uma ocorrência na
 *  Manutenção, e é aqui que se vem parar depois de fechar: a frase do que se
 *  fez por cima, e o fecho por baixo, tal como ficou guardado.
 *
 *  **Reabrir pede confirmação, e diz antes o que faz**: um fecho que ainda não
 *  começou apaga-se; um que já começou acaba agora. As reservas canceladas não
 *  voltam — quem as tinha já foi avisado, e pode ter marcado outra hora. Um
 *  fecho que já acabou não se reabre: fica como registo. */
export function FichaDoFecho({ fecho, espacos, canceladas, quem, frase, aoFechar }: {
  fecho: FechoDeEspaco | null;
  espacos: readonly EspacoDaGestao[];
  /** As que este fecho cancelou. */
  canceladas: readonly ReservaCancelada[];
  quem: (id: string) => QuemReservou;
  /** O que se acabou de fazer, quando se chega aqui a fechar. */
  frase: string | null;
  aoFechar: () => void;
}) {
  /* A folha continua montada sem fecho para a saída ter o que animar. */
  if (!fecho) return <Folha aberta={false} aoFechar={aoFechar} titulo="">{null}</Folha>;
  return (
    <Ficha
      key={fecho.id}
      fecho={fecho}
      espacos={espacos}
      canceladas={canceladas}
      quem={quem}
      frase={frase}
      aoFechar={aoFechar}
    />
  );
}

function Ficha({ fecho, espacos, canceladas, quem, frase, aoFechar }: {
  fecho: FechoDeEspaco;
  espacos: readonly EspacoDaGestao[];
  canceladas: readonly ReservaCancelada[];
  quem: (id: string) => QuemReservou;
  frase: string | null;
  aoFechar: () => void;
}) {
  const [aConfirmar, setAConfirmar] = useState(false);
  const [feito, setFeito] = useState<string | null>(frase);
  const [recusa, setRecusa] = useState<string | null>(null);
  const agora = new Date();
  const zonas = espacos.map((e) => e.zona);
  const casa = espacos.find((e) => e.casa.id === fecho.casaId)?.casa;
  const acabou = new Date(fecho.fim).getTime() <= agora.getTime();
  const apaga = reabrirApaga(fecho, agora);
  const nomeDe = (zonaId: string) => zonas.find((z) => z.id === zonaId)?.nome ?? "Espaço";

  async function confirmar() {
    const feitoAgora = await reabrir(fecho.id);
    if (!feitoAgora.ok) {
      setRecusa(feitoAgora.razao);
      setAConfirmar(false);
      return;
    }
    if (feitoAgora.apagado) {
      aoFechar();
      return;
    }
    setAConfirmar(false);
    setFeito("Reaberto. O que já passou fica no calendário, e daqui para a frente já se reserva.");
  }

  const oQueFaz = apaga
    ? "Ainda não começou: reabrir apaga o fecho, e ninguém volta a ver o aviso."
    : "Já começou: reabrir acaba-o agora, e o que passou fica no calendário.";
  const asCanceladas = canceladas.length === 0
    ? ""
    : canceladas.length === 1
      ? " A reserva que cancelou não volta: quem a tinha já foi avisado, e pode ter marcado outra hora."
      : ` As ${contagem(canceladas.length, "reserva", "reservas")} que cancelou não voltam: quem as tinha já foi avisado, e pode ter marcado outra hora.`;

  return (
    <Folha
      aberta
      aoFechar={aoFechar}
      titulo={espacosDoFecho(fecho, zonas)}
      subtitulo={`Fechado · ${casa?.nome ?? "Casa"}`}
      rodape={acabou ? (
        <button type="button" className="o-btn" onClick={aoFechar}>Fechar</button>
      ) : aConfirmar ? (
        <>
          <button type="button" className="o-btn" onClick={() => setAConfirmar(false)}>Voltar</button>
          <BotaoDeGuardar className="o-btn o-btn--primary" aoCarregar={confirmar}>Reabrir</BotaoDeGuardar>
        </>
      ) : (
        <>
          <button type="button" className="o-btn" onClick={aoFechar}>Fechar</button>
          <button type="button" className="o-btn" onClick={() => { setAConfirmar(true); setFeito(null); }}>
            <Icone nome="refresh" tamanho={16} />
            Reabrir
          </button>
        </>
      )}
    >
      <div className="ficha o-stack">
        <OQueSeFez frase={feito} />

        <div className="ficha__estado">
          <span className="o-caption ocorrencia__meta">
            <span>
              <Icone nome="clock" tamanho={16} />
              {quandoDoFecho(fecho)}
            </span>
            {casa && (
              <span>
                <Icone nome="building" tamanho={16} />
                <Link to={fichaDaCasa(casa.id)}>{casa.nome}</Link>
              </span>
            )}
            <span>
              <Icone nome="user" tamanho={16} />
              Fechado por {fecho.autor} a {data(fecho.criadoEm)}, {hora(fecho.criadoEm)}
            </span>
          </span>
          <span className="o-badge o-badge--warning">
            {acabou ? "Acabou" : aDecorrer(fecho, agora) ? "Fechado agora" : "Por começar"}
          </span>
        </div>

        <p className="o-body-sm ficha__texto">
          <span className="o-text-secondary">Motivo: </span>
          {fecho.motivo}
        </p>

        <section className="o-stack">
          <h3 className="o-overline">Reservas canceladas</h3>
          {canceladas.length === 0 ? (
            <p className="o-caption">Nenhuma: não havia reservas nessas horas quando se fechou.</p>
          ) : (
            <ul className="consumos__conta painel__lista uso__lista">
              {canceladas.map((c) => {
                const pessoa = quem(c.reserva.inquilinoId);
                return (
                  <li key={`${c.reserva.id}@${c.reserva.inicio}`} className="residente__item uso__linha">
                    <span className="residente__texto">
                      <span className="uso__titulo">{nomeDe(c.reserva.zonaId)}</span>
                      <span className="o-caption">
                        {[pessoa.nome, pessoa.quarto].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <span className="uso__direita">
                      <span className="uso__hora">{hora(c.reserva.inicio)}</span>
                      <span className="o-caption legenda-de-valor">{diaEMes(c.reserva.inicio)}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {aConfirmar && <Nota tom="aviso">{oQueFaz}{asCanceladas}</Nota>}
        {recusa && <Nota tom="alerta">{recusa}</Nota>}
      </div>
    </Folha>
  );
}
