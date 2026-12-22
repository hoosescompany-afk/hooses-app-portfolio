import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { Nota } from "./Nota";
import { useState } from "react";
import { Folha } from "./Folha";
import { Icone } from "../lib/Icone";
import type { Quem } from "../residente/dados";
import { marcar } from "../residente/marcadas";
import type { Reserva, Zona } from "../dados/seed";
import type { FechoDeEspaco } from "../reservas/fechos";
import {
  aHora, chaveDoDia, diaFechado, diaMarcavel, eBlocoDeDias, fimDoBlocoDeDias, horasDoBloco, janelaDeMarcacao,
  limiteAtingido, limiteEmPalavras, recusaDaReserva, regrasAntesDoDia,
} from "../dados/zonas";
import { anoMesDe, dataPorExtenso, diaDaSemanaCurto, duracao, nomeDoMes } from "../lib/formato";

/** Seis, sempre: e o maximo que um mes pode ocupar e manter a grelha com a
 *  mesma altura em todos os meses e o que impede a folha de saltar ao navegar. */
const SEMANAS_NA_GRELHA = 6;

const PASSOS = [
  { nome: "Espaço", dica: "Qual" },
  { nome: "Dia", dica: "Quando" },
  { nome: "Duração", dica: "Quanto tempo" },
  { nome: "Hora", dica: "A que horas" },
] as const;

/** A folha que marca uma reserva: espaço, dia, duração e hora, por esta ordem.
 *
 *  Vive aqui e não numa página porque se marca de dois sítios: do Início, onde
 *  a reserva é a ação principal do dia, e da página das reservas. Um fluxo com
 *  quatro escolhas dependentes não se escreve duas vezes.
 *
 *  Um passo de cada vez, e não os quatro empilhados: empilhados, cada escolha
 *  fazia aparecer conteúdo abaixo da dobra e obrigava a rolar para descobrir
 *  que havia mais. O que se escolhe tem de estar à frente dos olhos.
 *
 *  **O que a casa configurou manda em cada passo, e diz-se antes de se
 *  escolher** (caderno da casa configurável, secção 4). Os espaços são só os
 *  que se reservam — já chegam assim do residente —, cada um com o limite por
 *  quarto, se o tiver; o passo do dia abre a dizer até quando se marca e o que
 *  o quarto já gastou, e o calendário só acende os dias que sobram; e num bloco
 *  de um dia ou mais a hora é a de começo, e o passo diz quando acaba. Por isso
 *  confirmar nunca dá erro: o que não se podia marcar não chegou a ser
 *  oferecido. As contas são todas de `dados/zonas.ts`, e a folha não decide
 *  nada que lá não esteja.
 *
 *  `reservas` são as da casa como quem marca as vê (`useReservasDaVisita`):
 *  com as marcadas nesta visita e sem as desmarcadas, porque ocupam horas e
 *  gastam o limite do quarto como as outras.
 *
 *  `fechos` são os da gestão nos espaços da casa (`useFechosDosEspacos`): a nota
 *  do dia di-los, um dia fechado de todo apaga-se, e uma hora fechada fica
 *  tomada, com "Fechado" no lugar do nome.
 *
 *  `moraNoDia` diz os dias em que quem marca mora na casa (`useResidente`):
 *  os de depois da saída não se acendem, e a nota do dia diz até quando, como
 *  a base confere ao marcar. */
export function FolhaDeReserva({ aberta, aoFechar, zonas, reservas, fechos, inquilinoId, vizinho, moraNoDia, agora }: {
  aberta: boolean;
  aoFechar: () => void;
  zonas: Zona[];
  reservas: Reserva[];
  fechos: readonly FechoDeEspaco[];
  inquilinoId: string;
  vizinho: (id: string) => Quem;
  moraNoDia: (dia: string) => boolean;
  agora: Date;
}) {
  const [passo, setPasso] = useState(0);
  const [recusaDaBase, setRecusaDaBase] = useState<string | null>(null);
  const [sentido, setSentido] = useState<"frente" | "tras">("frente");
  const [zonaId, setZonaId] = useState<string | null>(null);
  const [dia, setDia] = useState<string | null>(null);
  const [bloco, setBloco] = useState<number | null>(null);
  const [minuto, setMinuto] = useState<number | null>(null);
  /* O mês que o calendário mostra. Começa no de hoje e anda com as setas. */
  const [mes, setMes] = useState(() => new Date(agora.getFullYear(), agora.getMonth(), 1));

  const zona = zonas.find((z) => z.id === zonaId);
  const escolhas = [zona ?? null, dia, bloco, minuto];
  const escolhido = escolhas[passo] !== null && escolhas[passo] !== undefined;
  const ultimo = passo === PASSOS.length - 1;

  /* Quem conta para o limite do quarto: eu, e quem mora no mesmo quarto. Um
     quarto de dois titulares conta como um (4.6 do Regulamento), e as marcações
     da outra pessoa gastam as vezes do quarto como as minhas. O quarto sai do
     contrato de cada um nesta casa, pelo `vizinho`; numa casa inteira vem vazio,
     e aí só contam as minhas — mas numa casa inteira não há espaços comuns. */
  const meuQuarto = vizinho(inquilinoId).quarto;
  const doMeuQuarto = (id: string) => id === inquilinoId || (meuQuarto !== "" && vizinho(id).quarto === meuQuarto);

  /* Cada escolha leva à seguinte sozinha: são quatro toques em vez de oito, e
     o rodapé fica para voltar atrás e para confirmar, que são as duas coisas
     que não devem acontecer por engano. */
  const avancar = () => { setSentido("frente"); setPasso((p) => Math.min(p + 1, PASSOS.length - 1)); };
  const voltar = () => { setSentido("tras"); setPasso((p) => Math.max(p - 1, 0)); };

  function fechar() {
    setRecusaDaBase(null);
    setPasso(0);
    setSentido("frente");
    setZonaId(null);
    setDia(null);
    setBloco(null);
    setMinuto(null);
    setMes(new Date(agora.getFullYear(), agora.getMonth(), 1));
    aoFechar();
  }

  async function confirmar() {
    if (!zona || !dia || bloco === null || minuto === null) return;
    const nova: Reserva = {
      /* Chega para a chave do React e para não colidir com o seed, e o instante
         em que se marca faz de cada marcação uma: a mesma hora marcada outra
         vez, depois de desmarcada ou cancelada por um fecho, é outra reserva.
         A base confere-a outra vez, com as mesmas regras. */
      id: `r-${zona.id}-${dia}-${minuto}-${Date.now().toString(36)}`,
      zonaId: zona.id,
      inquilinoId,
      inicio: dia + "T" + aHora(minuto),
      minutos: bloco,
    };
    /* Os passos só oferecem o que passa aqui, e isto não devia recusar nunca.
       Fica para o confirmar não depender de os passos estarem certos: uma
       reserva que a casa não deixa marcar não entra, nem por engano. */
    const recusaDaApp = recusaDaReserva(zona, nova, reservas, fechos, agora, doMeuQuarto, moraNoDia);
    if (recusaDaApp) {
      setRecusaDaBase(recusaDaApp);
      return;
    }
    const feito = await marcar(nova);
    if (!feito.ok) {
      setRecusaDaBase(feito.razao);
      return;
    }
    fechar();
  }

  return (
    <Folha
      aberta={aberta}
      aoFechar={fechar}
      titulo="Fazer reserva"
      cabecalho={
        <BarraDePassos
          passo={passo}
          valores={[
            zona?.nome ?? null,
            dia ? rotuloCurto(dia) : null,
            bloco !== null ? duracao(bloco) : null,
            minuto !== null ? aHora(minuto) : null,
          ]}
          aoIr={(i) => { setSentido(i > passo ? "frente" : "tras"); setPasso(i); }}
        />
      }
      rodape={
        <>
          <button type="button" className="o-btn marcar__voltar" onClick={passo === 0 ? fechar : voltar}>
            {passo === 0 ? "Cancelar" : "Voltar"}
          </button>
          {ultimo ? (
            <BotaoDeGuardar className="o-btn o-btn--primary" desligado={!escolhido} aoCarregar={confirmar}>
              Confirmar reserva
            </BotaoDeGuardar>
          ) : (
            <button type="button" className="o-btn o-btn--primary" disabled={!escolhido} onClick={avancar}>
              Continuar
            </button>
          )}
        </>
      }
    >
      <div className="marcar" data-sentido={sentido}>
        {/* A chave é o passo: o ecrã de fora sai, o novo entra, e é isso que dá
            a transição de entrada sem uma linha de JavaScript. */}
        <div key={passo} className="marcar__ecra marcar__pilha">
          {recusaDaBase && ultimo && <Nota tom="alerta">{recusaDaBase}</Nota>}
          {/* A regra da casa vive dentro do painel branco, com o resto do
              passo: fora dele lia-se como aviso da app e não da casa. */}
          {zona?.nota && passo > 0 && (
            <Nota>{zona.nota}</Nota>
          )}
          {passo === 0 && (
            <div className="marcar__espacos">
              {zonas.map((z) => (
                <button
                  key={z.id}
                  type="button"
                  className={"o-card o-card--interactive residente__alvo escolha" + (z.id === zonaId ? " is-escolhida" : "")}
                  aria-pressed={z.id === zonaId}
                  onClick={() => {
                    if (z.id !== zonaId) {
                      setBloco(null);
                      setMinuto(null);
                      /* O dia fica se este espaço também o deixa marcar: outra
                         antecedência, ou o limite do quarto já gasto aqui, e
                         ficava escolhido um dia que este calendário apaga. */
                      if (dia && !diaMarcavel(z, dia, reservas, fechos, agora, doMeuQuarto, moraNoDia)) setDia(null);
                    }
                    setZonaId(z.id);
                    avancar();
                  }}
                >
                  <div className="o-card__body residente__item">
                    <span className="residente__icone">
                      <Icone nome={z.icone} tamanho={24} />
                    </span>
                    <span className="residente__texto">
                      <span className="residente__nome">{z.nome}</span>
                      {/* O limite por quarto vai com os blocos, antes de se
                          escolher o espaço: é uma regra dele, como as
                          durações, e quem só pode lavar uma vez por semana
                          quer sabê-lo antes de ir ao calendário. */}
                      <span className="o-caption">
                        {[...z.blocos.map(duracao), ...(z.limite ? [limiteEmPalavras(z.limite)] : [])].join(" · ")}
                      </span>
                    </span>
                    <Icone nome="chevronRight" className="residente__seta" />
                  </div>
                </button>
              ))}
            </div>
          )}

          {passo === 1 && zona && (
            <>
              {/* Até quando se marca e o que o quarto já gastou, ditos antes de
                  se escolher, por cima do calendário que os aplica: um dia
                  apagado sem razão à vista parece uma avaria. */}
              <Nota>{regrasAntesDoDia(zona, reservas, fechos, agora, doMeuQuarto, moraNoDia)}</Nota>
              <Calendario
                mes={mes}
                aoMudarMes={setMes}
                agora={agora}
                escolhido={dia}
                estadoDoDia={(chave) => {
                  const { primeiro, ultimo: fim } = janelaDeMarcacao(zona, agora);
                  /* Depois da saída é "fora", como depois da janela: a nota
                     por cima diz até quando mora lá. */
                  if (chave < primeiro || chave > fim || !moraNoDia(chave)) return "fora";
                  if (diaFechado(zona, chave, fechos)) return "fechado";
                  return limiteAtingido(zona, chave, reservas, doMeuQuarto) ? "cheio" : "marcavel";
                }}
                aoEscolher={(chave) => {
                  if (chave !== dia) setMinuto(null);
                  setDia(chave);
                  avancar();
                }}
              />
            </>
          )}

          {passo === 2 && zona && (
            <div className="marcar__duracoes" role="radiogroup" aria-label="Duração">
              {zona.blocos.map((b) => (
                <button
                  key={b}
                  type="button" role="radio"
                  className="o-segment__item marcar__duracao"
                  aria-checked={b === bloco}
                  onClick={() => {
                    if (b !== bloco) setMinuto(null);
                    setBloco(b);
                    avancar();
                  }}
                >
                  {duracao(b)}
                </button>
              ))}
            </div>
          )}

          {passo === 3 && zona && dia && bloco !== null && (
            <Horas
              zona={zona}
              dia={dia}
              bloco={bloco}
              reservas={reservas}
              fechos={fechos}
              agora={agora}
              escolhida={minuto}
              aoEscolher={setMinuto}
              quemE={vizinho}
            />
          )}
        </div>
      </div>
    </Folha>
  );
}


/** A grelha das horas do dia escolhido.
 *
 *  As ocupadas ficam lá, apagadas, com o nome de quem reservou: saber que a
 *  cozinha está tomada das sete às oito e meia vale mais do que ver um buraco
 *  na grelha, e numa casa partilhada saber por quem é metade da informação.
 *
 *  Num bloco de um dia ou mais as horas são as de começo, e a nota por cima diz
 *  quando a reserva acaba. Uma hora fica tomada quando o bloco inteiro choca com
 *  outra reserva, mesmo que ela seja de ontem e ainda dure, ou de amanhã.
 *
 *  Uma hora que um fecho da gestão apanha fica tomada como as outras, com
 *  "Fechado" no lugar do nome: o motivo já o disse a nota do passo do dia. */
function Horas({ zona, dia, bloco, reservas, fechos, agora, escolhida, aoEscolher, quemE }: {
  zona: Zona;
  dia: string;
  bloco: number;
  reservas: Reserva[];
  fechos: readonly FechoDeEspaco[];
  agora: Date;
  escolhida: number | null;
  aoEscolher: (m: number) => void;
  quemE: (id: string) => Quem;
}) {
  const horas = horasDoBloco(zona, dia, bloco, reservas, fechos, agora);
  const livres = horas.filter((h) => !h.choque && !h.fecho && !h.passou).length;
  const deDias = eBlocoDeDias(bloco);

  return (
    <>
      {/* Com a hora escolhida, a nota diz a que horas acaba — que só não é a
          mesma no fim de semana da mudança da hora. */}
      {deDias && <Nota>{fimDoBlocoDeDias(dia, bloco, escolhida ?? undefined)}</Nota>}
      {livres === 0 && (
        <p className="o-caption marcar__vazio">
          {deDias
            ? `Não há ${duracao(bloco)} livres a começar neste dia. Volte atrás e escolha outra duração ou outro dia.`
            : `Não há ${duracao(bloco)} seguidos neste dia. Volte atrás e escolha outra duração ou outro dia.`}
        </p>
      )}
      <div className="marcar__horas" role="radiogroup" aria-label={deDias ? "Hora de começo" : "Hora"}>
        {horas.map((h) => {
          const ocupadaPor = h.fecho ? "Fechado" : h.choque ? quemE(h.choque.inquilinoId).nome : undefined;
          const indisponivel = Boolean(ocupadaPor) || h.passou;
          return (
            <button
              key={h.minuto}
              type="button" role="radio"
              className="o-segment__item marcar__hora"
              aria-checked={h.minuto === escolhida}
              disabled={indisponivel}
              onClick={() => aoEscolher(h.minuto)}
            >
              {/* `span` e não `strong`: o negrito era só visual, e o `.o-segment__item`
                  já lhe dá o peso que uma opção precisa. */}
              <span>{aHora(h.minuto)}</span>
              {ocupadaPor && <span className="marcar__quem">{ocupadaPor}</span>}
              {!ocupadaPor && h.passou && <span className="marcar__quem">Passou</span>}
            </button>
          );
        })}
      </div>
    </>
  );
}

/** O calendário do passo do dia, mês a mês.
 *
 *  Comporta-se como um calendário e não como uma lista de dias disponíveis, que
 *  é a diferença entre saber em que semana cai o dia 30 e ter de contar pelos
 *  dedos. As regras são as de qualquer calendário:
 *
 *    · o mês aparece inteiro, do dia 1 ao último, mesmo que a metade da frente
 *      já tenha passado;
 *    · as semanas nunca se cortam a meio — os dias do mês anterior e do
 *      seguinte que fecham a primeira e a última semana ficam lá, apagados;
 *    · seis semanas sempre, para a grelha não mudar de altura ao mudar de mês
 *      e a folha não saltar debaixo do dedo;
 *    · a semana abre à segunda, como em Portugal;
 *    · navega-se para qualquer mês, para trás ou para a frente.
 *
 *  O que é da reserva, e não do calendário, é o que se pode tocar: só os dias
 *  da janela de marcação do espaço, e deles os que o quarto ainda tem. O resto
 *  vê-se e não se escolhe. Quem diz que dias são é a folha (`estadoDoDia`); o
 *  calendário só os desenha. */
function Calendario({ mes, aoMudarMes, agora, escolhido, estadoDoDia, aoEscolher }: {
  mes: Date;
  aoMudarMes: (d: Date) => void;
  agora: Date;
  escolhido: string | null;
  /** `fora` da janela de marcação, `fechado` de todo pela gestão, `cheio`
   *  porque o quarto já chegou ao limite nesse período, ou `marcavel`. */
  estadoDoDia: (chave: string) => "fora" | "fechado" | "cheio" | "marcavel";
  aoEscolher: (chave: string) => void;
}) {
  const hoje = chaveDoDia(agora);

  /* Da segunda-feira que abre a semana do dia 1, e depois seis semanas certas.
     `getDay()` conta de domingo, por isso o domingo recua seis. */
  const primeiroDoMes = new Date(mes.getFullYear(), mes.getMonth(), 1);
  const abertura = new Date(primeiroDoMes);
  abertura.setDate(1 - ((primeiroDoMes.getDay() + 6) % 7));
  const celulas = Array.from({ length: SEMANAS_NA_GRELHA * 7 }, (_, i) =>
    new Date(abertura.getFullYear(), abertura.getMonth(), abertura.getDate() + i));

  const mesAnterior = new Date(mes.getFullYear(), mes.getMonth() - 1, 1);
  const mesSeguinte = new Date(mes.getFullYear(), mes.getMonth() + 1, 1);

  return (
    <div className="o-cal marcar__calendario">
      <div className="o-cal__head">
        <button
          type="button" className="o-cal__nav" aria-label="Mês anterior"
          onClick={() => aoMudarMes(mesAnterior)}
        >
          <Icone nome="chevronLeft" tamanho={20} />
        </button>
        <span className="o-cal__title" aria-live="polite">
          {nomeDoMes(anoMesDe(mes))} {mes.getFullYear()}
        </span>
        <button
          type="button" className="o-cal__nav" aria-label="Mês seguinte"
          onClick={() => aoMudarMes(mesSeguinte)}
        >
          <Icone nome="chevronRight" tamanho={20} />
        </button>
      </div>

      {/* As iniciais repetem-se (S T Q Q S S D) e não se leem em voz alta:
          quem ouve recebe a data por extenso no rótulo de cada dia. */}
      <div className="o-cal__weekdays" aria-hidden="true">
        {["S", "T", "Q", "Q", "S", "S", "D"].map((letra, i) => (
          <span key={i} className="o-cal__weekday">{letra}</span>
        ))}
      </div>

      <div className="o-cal__grid">
        {celulas.map((d) => {
          const chave = chaveDoDia(d);
          const foraDoMes = d.getMonth() !== mes.getMonth();
          const estado = estadoDoDia(chave);
          const classes = ["o-cal__day"];
          if (foraDoMes) classes.push("is-outside");
          if (chave === hoje) classes.push("is-today");
          if (chave === escolhido) classes.push("is-edge");
          return (
            <div key={chave} className="o-cal__cell">
              <button
                type="button"
                className={classes.join(" ")}
                /* O dia apagado pelo limite diz porquê a quem ouve; a quem vê,
                   di-lo a nota por cima do calendário. */
                aria-label={estado === "cheio"
                  ? `${dataPorExtenso(d)}, o seu quarto já chegou ao limite`
                  : estado === "fechado" ? `${dataPorExtenso(d)}, fechado pela gestão` : dataPorExtenso(d)}
                aria-current={chave === escolhido ? "date" : undefined}
                disabled={estado !== "marcavel"}
                onClick={() => aoEscolher(chave)}
              >
                {d.getDate()}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** "2026-09-25" → "Sexta, 25". Curto porque vive numa coluna estreita. */
function rotuloCurto(chave: string) {
  const d = new Date(`${chave}T12:00`);
  return `${diaDaSemanaCurto(d)}, ${d.getDate()}`;
}

/** A barra dos quatro passos, no topo da folha.
 *
 *  Diz três coisas ao mesmo tempo: quantos passos há, em qual se está, e o que
 *  já se escolheu em cada um dos anteriores. A última é a que a torna mais do
 *  que decoração — sem ela, ao chegar à hora já não se via que dia se tinha
 *  escolhido.
 *
 *  Clicar num passo anterior volta lá. Nos que vêm à frente não se clica: as
 *  escolhas dependem umas das outras e saltar a duração não deixaria a grelha
 *  das horas saber o que mostrar. */
function BarraDePassos({ passo, valores, aoIr }: {
  passo: number;
  valores: (string | null)[];
  aoIr: (i: number) => void;
}) {
  return (
    <ol className="passos" aria-label="Passos da reserva">
      {PASSOS.map((p, i) => {
        /* Alcançável: o passo atual, os que ficaram para trás, e o seguinte
           quando o atual já tem escolha. */
        const alcancavel = i <= passo || (i === passo + 1 && valores[passo] !== null);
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
                {/* Dado é dado: o número dá lugar ao visto, e a bola enche. */}
                {i < passo ? <Icone nome="check" tamanho={16} /> : i + 1}
              </span>
              <span className="passos__nome">{p.nome}</span>
              <span className="passos__nota">{valores[i] ?? p.dica}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

