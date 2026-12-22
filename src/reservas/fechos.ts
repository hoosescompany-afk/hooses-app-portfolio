import type { Reserva, Zona } from "../dados/seed";
import type { Novidade } from "../residente/dados";
import { contagem, data, diaEMes, hora } from "../lib/formato";

/** Os espaços fechados pela gestão, e o que isso faz às reservas.
 *
 *  Desde 12 de outubro de 2026 (caderno `docs/cadernos/2026-10-12-reservas.md`),
 *  a gestão pode fechar um ou mais espaços de uma casa por um período — a
 *  limpeza, uma reparação, um corte de água —, e é a única coisa que faz nas
 *  reservas. O residente vê essas horas tomadas, com o motivo, e as reservas que
 *  lá estavam cancelam-se e ele é avisado no sino.
 *
 *  Aqui vivem a forma, as contas e as palavras, sem React e sem a loja: a loja
 *  (`reservas/loja.ts`) guarda, as regras de marcar (`dados/zonas.ts`)
 *  perguntam, e as páginas mostram. Não importa nada de `dados/zonas.ts`, que é
 *  quem importa daqui. */

/** Um fecho: uma casa, um ou mais espaços dela, de um momento a outro, e o
 *  motivo, que os residentes lêem. */
export type FechoDeEspaco = {
  id: string;
  casaId: string;
  /** Os espaços que fecha, todos da casa e todos dos que se reservam: fechar
   *  um que não se reserva não muda nada a ninguém. Pela ordem da casa. */
  zonaIds: string[];
  /** "AAAA-MM-DDTHH:MM", em hora local, como as reservas. O fim é exclusivo: um
   *  fecho até às 12:00 deixa marcar a partir das 12:00. */
  inicio: string;
  fim: string;
  motivo: string;
  /** Quem fechou, pelo nome de quem estava na sessão, e quando. */
  autor: string;
  criadoEm: string;
};

/** Uma reserva que um fecho cancelou.
 *
 *  **Fica guardada à parte do fecho, e com o que dele é preciso para a
 *  explicar** — o motivo e o período —, porque um fecho que se reabre antes de
 *  começar apaga-se, e o cancelamento não se desfaz: quem tinha a reserva foi
 *  avisado, e pode já ter marcado outra hora, que lhe gastava o limite do
 *  quarto duas vezes. A reserva vai como estava, para o sino dizer qual era.
 *
 *  **Ou que o fim de um contrato cancelou**, desde a cessação (caderno
 *  `docs/cadernos/2026-10-12-terminar-e-renovar.md`): a base cancela as
 *  reservas de quem sai que começam depois do último dia, com o `contratoId` e
 *  sem fecho (`fechoId` vazio, e sem período). Não é de fecho nenhum, e as
 *  fichas e as folhas dos fechos, que as escolhem pelo `fechoId`, não a
 *  mostram. */
export type ReservaCancelada = {
  reserva: Reserva;
  /** O fecho que a cancelou, ou vazio quando foi o fim de um contrato. */
  fechoId: string;
  /** O contrato cujo fim a cancelou, quando foi esse o motivo. */
  contratoId?: string;
  motivo: string;
  /** O período do fecho, como era quando cancelou. Vazio quando não foi um
   *  fecho. */
  de: string;
  ate: string;
  /** Quem fechou, para o sino o dizer como diz quem respondeu ou avisou. */
  autor: string;
  canceladaEm: string;
};

const ms = (iso: string) => new Date(iso).getTime();
const fimDaReserva = (x: Pick<Reserva, "inicio" | "minutos">) => ms(x.inicio) + x.minutos * 60_000;

/* --- As contas --------------------------------------------------------------- */

/** Se um fecho apanha um intervalo de um espaço, os dois em milissegundos. */
export const fechoApanha = (
  f: Pick<FechoDeEspaco, "zonaIds" | "inicio" | "fim">,
  zonaId: string,
  de: number,
  ate: number,
) => f.zonaIds.includes(zonaId) && ms(f.inicio) < ate && ms(f.fim) > de;

/** O fecho que apanha estas horas deste espaço, ou nenhum. */
export const fechoNasHoras = <F extends Pick<FechoDeEspaco, "zonaIds" | "inicio" | "fim">>(
  fechos: readonly F[],
  zonaId: string,
  de: number,
  ate: number,
): F | undefined => fechos.find((f) => fechoApanha(f, zonaId, de, ate));

/** As reservas que um fecho cancela: as dos espaços dele que se cruzam com ele
 *  e ainda não acabaram — a que está a decorrer também, que fechar é parar.
 *  As que já acabaram ficam, que aconteceram. Da que começa primeiro. */
export function reservasQueCancela(
  f: Pick<FechoDeEspaco, "zonaIds" | "inicio" | "fim">,
  reservas: readonly Reserva[],
  agora: Date,
): Reserva[] {
  return reservas
    .filter((x) => fimDaReserva(x) > agora.getTime() && fechoApanha(f, x.zonaId, ms(x.inicio), fimDaReserva(x)))
    .sort((a, b) => a.inicio.localeCompare(b.inicio));
}

/** Uma cancelada reconhece-se pela reserva e pela hora a que começava: as do
 *  seed contam-se a partir de hoje e a "r9" de amanhã não é a de hoje, e uma
 *  cancelada há uma semana não pode esconder a que tem hoje o mesmo nome. */
const chaveDaReserva = (x: Pick<Reserva, "id" | "inicio">) => `${x.id}@${x.inicio}`;

/** Se esta reserva foi cancelada por um fecho. */
export const foiCancelada = (x: Pick<Reserva, "id" | "inicio">, canceladas: readonly ReservaCancelada[]) =>
  canceladas.some((c) => chaveDaReserva(c.reserva) === chaveDaReserva(x));

/** As reservas sem as que um fecho cancelou. É por aqui que uma cancelada sai
 *  das listas, deixa a hora livre e deixa de contar para o limite do quarto. */
export function semAsCanceladas<R extends Pick<Reserva, "id" | "inicio">>(
  reservas: readonly R[],
  canceladas: readonly ReservaCancelada[],
): R[] {
  if (canceladas.length === 0) return [...reservas];
  const fora = new Set(canceladas.map((c) => chaveDaReserva(c.reserva)));
  return reservas.filter((x) => !fora.has(chaveDaReserva(x)));
}

/** Os fechos que fecham pelo menos um destes espaços. */
export const fechosDosEspacos = <F extends Pick<FechoDeEspaco, "zonaIds">>(
  fechos: readonly F[],
  zonaIds: Iterable<string>,
): F[] => {
  const ids = new Set(zonaIds);
  return fechos.filter((f) => f.zonaIds.some((id) => ids.has(id)));
};

/** Os que ainda não acabaram, do que começa primeiro: os que se mostram como
 *  "a decorrer e por vir". */
export const fechosPorAcabar = <F extends Pick<FechoDeEspaco, "inicio" | "fim">>(fechos: readonly F[], agora: Date): F[] =>
  fechos.filter((f) => ms(f.fim) > agora.getTime()).sort((a, b) => a.inicio.localeCompare(b.inicio));

/** Se um fecho está a decorrer agora. */
export const aDecorrer = (f: Pick<FechoDeEspaco, "inicio" | "fim">, agora: Date) =>
  ms(f.inicio) <= agora.getTime() && ms(f.fim) > agora.getTime();

/** Os fechos que tocam um dia ("AAAA-MM-DD"), de um espaço ou de todos. */
export function fechosDoDia<F extends Pick<FechoDeEspaco, "zonaIds" | "inicio" | "fim">>(
  fechos: readonly F[],
  dia: string,
): F[] {
  const abre = new Date(`${dia}T00:00`).getTime();
  const seguinte = new Date(abre);
  seguinte.setDate(seguinte.getDate() + 1);
  return fechos.filter((f) => ms(f.inicio) < seguinte.getTime() && ms(f.fim) > abre);
}

/** Se um fecho apanha um espaço de um momento a outro inteiro, os dois em
 *  milissegundos: é o que apaga um dia no calendário do residente, quando o
 *  horário dele está todo fechado. Os fechos juntam-se, e dois seguidos fecham
 *  como um. */
export function fechadoDeTodo(
  fechos: readonly Pick<FechoDeEspaco, "zonaIds" | "inicio" | "fim">[],
  zonaId: string,
  de: number,
  ate: number,
) {
  const doEspaco = fechos
    .filter((f) => fechoApanha(f, zonaId, de, ate))
    .sort((a, b) => ms(a.inicio) - ms(b.inicio));
  let coberto = de;
  for (const f of doEspaco) {
    if (ms(f.inicio) > coberto) return false;
    coberto = Math.max(coberto, ms(f.fim));
    if (coberto >= ate) return true;
  }
  return coberto >= ate;
}

/* --- O que se escreve no pop-up ------------------------------------------------ */

/** O que a folha do fecho tem escrito, tal como está nos campos. */
export type FechoEscrito = {
  casaId: string;
  zonaIds: string[];
  /** "AAAA-MM-DD" e "HH:MM", dos campos de data e de hora do aparelho. */
  diaDeInicio: string;
  horaDeInicio: string;
  diaDeFim: string;
  horaDeFim: string;
  motivo: string;
};

/** O motivo lê-se numa linha da folha de reservar e no sino: uma frase, e não
 *  uma carta. */
export const MAXIMO_DO_MOTIVO = 120;

/** Os motivos que a folha propõe, e que se escrevem por cima. */
export const MOTIVOS_PROPOSTOS = ["Limpeza", "Reparação", "Obras", "Corte de água", "Corte de luz"] as const;

export type CampoDoFecho = "espacos" | "inicio" | "fim" | "motivo";

/** O fecho que sai do que se escreveu, sem o id, o autor e a hora. */
export const lerFechoEscrito = (e: FechoEscrito): Pick<FechoDeEspaco, "casaId" | "zonaIds" | "inicio" | "fim" | "motivo"> => ({
  casaId: e.casaId,
  zonaIds: e.zonaIds,
  inicio: `${e.diaDeInicio}T${e.horaDeInicio}`,
  fim: `${e.diaDeFim}T${e.horaDeFim}`,
  motivo: e.motivo.trim(),
});

/** Porque é que cada campo não serve, por palavras, ou nada no que serve. As
 *  mesmas palavras dentro da folha, junto ao campo, e na recusa da loja.
 *
 *  `zonas` são os espaços que se reservam na casa do fecho, e `fechos` os que já
 *  há: um espaço não fecha duas vezes nas mesmas horas, que a segunda não dizia
 *  nada e cancelava o que a primeira já tinha cancelado. */
export function problemasDoFecho(
  e: FechoEscrito,
  zonas: readonly Pick<Zona, "id" | "nome" | "casaId">[],
  fechos: readonly FechoDeEspaco[],
  agora: Date,
): Partial<Record<CampoDoFecho, string>> {
  const problemas: Partial<Record<CampoDoFecho, string>> = {};
  const daCasa = zonas.filter((z) => z.casaId === e.casaId);
  const escolhidas = daCasa.filter((z) => e.zonaIds.includes(z.id));

  if (escolhidas.length === 0) problemas.espacos = "Escolha pelo menos um espaço.";
  else if (escolhidas.length !== e.zonaIds.length) problemas.espacos = "Só se fecham os espaços que se reservam nesta casa.";

  const temInicio = Boolean(e.diaDeInicio && e.horaDeInicio);
  const temFim = Boolean(e.diaDeFim && e.horaDeFim);
  const { inicio, fim } = lerFechoEscrito(e);
  /* Ao minuto: a hora que se escreve agora não está no passado por segundos. */
  const esteMinuto = Math.floor(agora.getTime() / 60_000) * 60_000;

  if (!temInicio) problemas.inicio = "Escreva o dia e a hora em que fecha.";
  else if (Number.isNaN(ms(inicio))) problemas.inicio = "Esse dia ou essa hora não se percebem.";
  else if (ms(inicio) < esteMinuto) problemas.inicio = "Esse momento já passou. Um fecho começa agora ou depois.";

  if (!temFim) problemas.fim = "Escreva o dia e a hora em que reabre.";
  else if (Number.isNaN(ms(fim))) problemas.fim = "Esse dia ou essa hora não se percebem.";
  else if (temInicio && ms(fim) <= ms(inicio)) problemas.fim = "Reabre depois de fechar: o fim vem depois do início.";

  if (!problemas.espacos && !problemas.inicio && !problemas.fim) {
    for (const z of escolhidas) {
      const outro = fechoNasHoras(fechos, z.id, ms(inicio), ms(fim));
      if (outro) {
        problemas.espacos = `${z.nome} já está fechado ${quandoDoFecho(outro)}.`;
        break;
      }
    }
  }

  const motivo = e.motivo.trim();
  if (!motivo) problemas.motivo = "Escreva o motivo: é o que os residentes lêem.";
  else if (motivo.length > MAXIMO_DO_MOTIVO) problemas.motivo = `O motivo tem no máximo ${MAXIMO_DO_MOTIVO} caracteres.`;

  return problemas;
}

/* --- As palavras ----------------------------------------------------------------- */

/** "15 Out, 18:00 – 22:00", ou com os dois dias quando reabre noutro: "15 Out,
 *  18:00 – 17 Out, 09:00". */
export function quandoDoFecho(f: Pick<FechoDeEspaco, "inicio" | "fim">) {
  if (f.inicio.slice(0, 10) === f.fim.slice(0, 10)) return `${diaEMes(f.inicio)}, ${hora(f.inicio)} – ${hora(f.fim)}`;
  return `${diaEMes(f.inicio)}, ${hora(f.inicio)} – ${diaEMes(f.fim)}, ${hora(f.fim)}`;
}

/** "a, b e c". */
const enumerar = (itens: readonly string[]) =>
  itens.length < 2 ? itens.join("") : `${itens.slice(0, -1).join(", ")} e ${itens[itens.length - 1]}`;

/** Os nomes dos espaços de um fecho, pela ordem da casa: "Cozinha e
 *  Lavandaria". Como a casa os escreveu, e por isso nunca a meio de uma frase
 *  que tenha de concordar com eles — "Fechado" é o letreiro, como o de uma loja
 *  (caderno, ponto 10). Um espaço que entretanto se apagou não se nomeia. */
export function espacosDoFecho(f: Pick<FechoDeEspaco, "zonaIds">, zonas: readonly Pick<Zona, "id" | "nome">[]) {
  const nomes = zonas.filter((z) => f.zonaIds.includes(z.id)).map((z) => z.nome);
  return nomes.length > 0 ? enumerar(nomes) : "Um espaço que já não existe";
}

/** O que se fez, numa frase, por cima da ficha do fecho acabado de criar. */
export function fraseDoFechoCriado(canceladas: number) {
  if (canceladas === 0) return "Fechado. Não havia reservas nessas horas, e quem mora na casa vê o fecho no sino.";
  if (canceladas === 1) return "Fechado. 1 reserva cancelada, e quem a marcou vê porquê no sino.";
  return `Fechado. ${contagem(canceladas, "reserva cancelada", "reservas canceladas")}, e quem as marcou vê porquê no sino.`;
}

/** Quando se carrega em "Reabrir": um fecho que ainda não começou apaga-se, e
 *  um que já começou acaba agora, que o que passou aconteceu. */
export const reabrirApaga = (f: Pick<FechoDeEspaco, "inicio">, agora: Date) => ms(f.inicio) > agora.getTime();

/* --- O sino do residente --------------------------------------------------------- */

/** Uma semana, como o resto do sino (`novidadesDe`). */
const SETE_DIAS = 7 * 86_400_000;

/** Se foi o fim de um contrato, e não um fecho, que a cancelou. */
const peloContrato = (c: Pick<ReservaCancelada, "contratoId" | "fechoId">) => Boolean(c.contratoId) && !c.fechoId;

/** O que os fechos dizem a um residente, no sino.
 *
 *  Quem teve uma reserva cancelada lê qual era, porquê e até quando; quem mora
 *  na casa lê que o espaço fecha, enquanto o fecho não acabar. Uma pessoa a quem
 *  um fecho cancelou a reserva não lê também que ele fecha: o cancelamento já o
 *  diz. Uma semana, como os avisos e as respostas.
 *
 *  Uma reserva que o fim do contrato cancelou diz-se aqui também, com o motivo
 *  que a base escreveu ("O contrato acaba a 30 Nov 2026."), e não conta como
 *  sendo de um fecho. */
export function novidadesDosFechos(
  fechos: readonly FechoDeEspaco[],
  canceladas: readonly ReservaCancelada[],
  inquilinoId: string,
  zonas: readonly Pick<Zona, "id" | "nome">[],
  agora = new Date(),
): Novidade[] {
  const ids = new Set(zonas.map((z) => z.id));
  const recente = (iso: string) => agora.getTime() - ms(iso) < SETE_DIAS;

  const minhas = canceladas.filter((c) =>
    c.reserva.inquilinoId === inquilinoId && ids.has(c.reserva.zonaId) && recente(c.canceladaEm));
  /* Só as dos fechos: uma que o fim do contrato cancelou não tem fecho. */
  const avisadas = new Set(minhas.filter((c) => !peloContrato(c)).map((c) => c.fechoId));

  const cancelamentos: Novidade[] = minhas.map((c) => {
    const nome = zonas.find((z) => z.id === c.reserva.zonaId)?.nome ?? "Espaço";
    /* O fim do contrato: não há outra hora a marcar depois dele, e quem
       precisar do espaço antes de sair fala com a gestão. O motivo é a frase
       que a base escreveu, já com o ponto final; a seguir aos dois pontos
       começa em minúscula. A base escreve o dia como a app desde 15 de outubro
       de 2026 ("30 Nov 2026"); os cancelados antes guardaram "30/11/2026", e a
       troca fica para esses. */
    if (peloContrato(c)) {
      const escrito = c.motivo.replace(
        /\b(\d{2})\/(\d{2})\/(\d{4})\b/,
        (_, d: string, m: string, a: string) => data(`${a}-${m}-${d}`),
      );
      const motivo = escrito.charAt(0).toLowerCase() + escrito.slice(1);
      return {
        id: `cancelada-${chaveDaReserva(c.reserva)}`,
        icone: "lock",
        titulo: `Reserva cancelada: ${nome}`,
        detalhe: "Cancelada pela gestão",
        quando: c.canceladaEm.slice(0, 10),
        texto: `A sua reserva de ${diaEMes(c.reserva.inicio)}, às ${hora(c.reserva.inicio)}, foi cancelada: `
          + `${motivo} Pode falar com a gestão se precisar do espaço até lá.`,
      };
    }
    return {
      id: `cancelada-${chaveDaReserva(c.reserva)}`,
      icone: "lock",
      titulo: `Reserva cancelada: ${nome}`,
      detalhe: c.autor ? `Cancelada por ${c.autor}` : "Cancelada pela gestão",
      quando: c.canceladaEm.slice(0, 10),
      texto: `A sua reserva de ${diaEMes(c.reserva.inicio)}, às ${hora(c.reserva.inicio)}, foi cancelada: a gestão `
        + `fechou este espaço ${quandoDoFecho({ inicio: c.de, fim: c.ate })}. Motivo: ${c.motivo}. `
        + "Pode marcar outra hora nas Reservas.",
      para: "/residente/reservas",
      acao: "Ver as reservas",
    };
  });

  const avisos: Novidade[] = fechosPorAcabar(fechosDosEspacos(fechos, ids), agora)
    .filter((f) => recente(f.criadoEm) && !avisadas.has(f.id))
    .map((f) => ({
      id: `fecho-${f.id}`,
      icone: "lock",
      titulo: espacosDoFecho(f, zonas),
      detalhe: `Fechado por ${f.autor}`,
      quando: f.criadoEm.slice(0, 10),
      texto: `Fechado ${quandoDoFecho(f)}. Motivo: ${f.motivo}. Nessas horas não se reserva.`,
    }));

  return [...cancelamentos, ...avisos];
}
