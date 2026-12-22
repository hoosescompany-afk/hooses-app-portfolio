import type { Reserva, Zona } from "./seed";
import { UM_DIA_EM_MINUTOS, antecedenciaDe } from "./seed";
import { diaEMes, duracao, hora, semana } from "../lib/formato";
import { fechadoDeTodo, fechoNasHoras, fechosDosEspacos, fechosPorAcabar, quandoDoFecho } from "../reservas/fechos";
import type { FechoDeEspaco } from "../reservas/fechos";

/** O horário de um espaço comum, e as contas de minutos que o acompanham.
 *
 *  Estava tudo privado dentro da `FolhaDeReserva`, que era o único sítio que
 *  precisava. Deixou de ser: a página de utilização mede a procura contra o
 *  horário de cada espaço, e três das cinco zonas não declaram horário nenhum
 *  — herdam estas constantes. Escrever o mesmo horário por omissão em dois
 *  ficheiros era pôr o denominador de três gráficos a depender de uma cópia,
 *  e uma divergência dessas não dá erro nenhum: dá percentagens erradas, que
 *  ninguém repara.
 *
 *  Saiu de lá tal e qual, sem uma mudança de comportamento.
 *
 *  **E as regras de marcar**, desde 12 de outubro de 2026, quando a casa passou
 *  a configurá-las (caderno `2026-10-07-casa-configuravel.md`, secção 4): a
 *  antecedência, o limite por quarto e os blocos de um dia ou mais. Vivem aqui,
 *  e não dentro da folha, pela mesma razão do horário: a folha pergunta-as a
 *  cada passo, a lista das reservas e a ficha precisam de saber dizer uma
 *  reserva de dois dias, e um script tem de as poder conferir sem desenhar
 *  nada. A folha não decide nada que não esteja aqui.
 *
 *  **E os fechos da gestão**, desde 12 de outubro de 2026 (caderno
 *  `2026-10-12-reservas.md`): uma hora fechada fica tomada, com "Fechado" no
 *  lugar do nome; um dia com o horário todo fechado apaga-se; e a nota do passo
 *  do dia diz os fechos antes de se escolher. Os fechos vêm sempre por
 *  argumento, e nunca por omissão: esquecê-los era deixar marcar numa hora
 *  fechada sem erro nenhum.
 *
 *  **E os dias em que a pessoa mora na casa**, desde 15 de outubro de 2026 (o
 *  terminar e renovar): a base só deixa marcar num dia em que algum contrato
 *  dela na casa vigora, pelo fim efectivo ("Nesse dia já não mora na casa.").
 *  Quem tem a saída marcada para daqui a dois dias não vê acesos os cinco
 *  seguintes, e a nota do dia diz até quando mora lá. Vem por argumento, como
 *  os fechos (`moraNoDia`, do residente), e pela mesma razão. */

/** O que vale quando a zona não diz outra coisa. Cada espaço pode trazer o seu
 *  horário e o seu passo, porque uma casa não é igual à outra e um chuveiro não
 *  é uma sala comum: ver o tipo `Zona`. */
export const ABRE = 7 * 60;
export const FECHA = 23 * 60;
export const PASSO = 30;

/** "07:30" → 450. */
export const aMinutos = (hhmm: string) =>
  Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** 450 → "07:30". */
export const aHora = (minutos: number) =>
  `${doisDigitos(Math.floor(minutos / 60))}:${doisDigitos(minutos % 60)}`;

const doisDigitos = (n: number) => String(n).padStart(2, "0");

/** O horário desta zona: o que ela declarar, e o comum para o que não declarar.
 *  O passo nunca é maior do que o bloco mais curto — de nada serve oferecer
 *  dez minutos de chuveiro de meia em meia hora. */
export function regimeDaZona(zona: Zona) {
  return {
    abre: zona.abre ? aMinutos(zona.abre) : ABRE,
    fecha: zona.fecha ? aMinutos(zona.fecha) : FECHA,
    passo: zona.passo ?? Math.min(PASSO, ...zona.blocos),
  };
}

/* --- Os dias -----------------------------------------------------------------
   Tudo pelo calendário local. O `toISOString` daria a data em UTC, e em
   Portugal isso muda de dia antes da meia-noite. */

/** 22 de setembro de 2026 → "2026-09-22". */
export const chaveDoDia = (d: Date) =>
  `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}`;

/** Ao meio-dia, e não à meia-noite: uma chave só-data lê-se como UTC, e fora
 *  de Portugal isso muda o dia. O meio-dia local nunca cai no dia errado. */
const lerDia = (chave: string) => new Date(`${chave}T12:00`);

/** "2026-10-12" mais dois dias → "2026-10-14". */
export function somarDias(chave: string, dias: number) {
  const d = lerDia(chave);
  d.setDate(d.getDate() + dias);
  return chaveDoDia(d);
}

/** Quando acaba, em milissegundos. É a conta do `fimDaReserva` do residente,
 *  repetida e não importada: esse módulo traz a sessão e o React, e este é
 *  lido por scripts e pelo apuramento da utilização, que não os têm. */
const fimDe = (x: Pick<Reserva, "inicio" | "minutos">) =>
  new Date(x.inicio).getTime() + x.minutos * 60_000;

/* --- As reservas de um dia ou mais -------------------------------------------
   A tabela 5.2 do Regulamento Interno dá 48 horas ao estendal, e a folha do
   espaço da gestão oferece blocos de 24 e 48 horas. Até esta obra a folha da
   reserva só marcava dentro de um dia, e um bloco desses não tinha hora nenhuma
   para escolher. */

/** Se um bloco se marca por dias (`UM_DIA_EM_MINUTOS` ou mais). Num bloco
 *  destes a janela do dia (`abre` e `fecha`) deixa de ser onde a reserva cabe
 *  inteira e passa a ser a que horas pode começar: a reserva começa nela e
 *  acaba à mesma hora um ou dois dias depois. É a mesma fronteira com que
 *  `casasCoerentes` deixa estes blocos passar do horário da zona.
 *
 *  "À mesma hora" conta minutos e não o relógio: no fim de semana em que a hora
 *  muda, um bloco de 24 horas dura 24 horas e acaba uma hora antes ou depois no
 *  mostrador. A `Reserva` guarda o começo e os minutos, e é isso que manda — e
 *  a folha di-lo antes de se confirmar (`fimDoBlocoDeDias`), em vez de prometer
 *  a mesma hora que a linha e a ficha depois desmentiam. */
export const eBlocoDeDias = (minutos: number) => minutos >= UM_DIA_EM_MINUTOS;

/** Se uma reserva é das de um dia ou mais, que se dizem com os dias. */
export const eReservaDeDias = (x: Pick<Reserva, "minutos">) => eBlocoDeDias(x.minutos);

/** Quando é uma reserva, para uma linha: "10:00 – 11:30", sem o dia, que o diz
 *  o título do troço onde a linha está; e numa de um dia ou mais o começo e o
 *  fim com os dias, "12 Out, 10:00 – 14 Out, 10:00" — "10:00 – 10:00" não diz
 *  nada, e o fim de uma reserva destas está noutro dia que nenhum título diz.
 *
 *  Só as de um dia ou mais. As outras não passam da meia-noite com os horários
 *  que as zonas aceitam, e a única que passa — a do seed que começa na meia hora
 *  em curso, à noite — lê-se bem como "23:30 – 01:30", que é como se diz um
 *  serão. */
export function quandoDaReserva(x: Pick<Reserva, "inicio" | "minutos">) {
  const fim = new Date(fimDe(x)).toISOString();
  if (!eReservaDeDias(x)) return `${hora(x.inicio)} – ${hora(fim)}`;
  return `${diaEMes(x.inicio)}, ${hora(x.inicio)} – ${diaEMes(fim)}, ${hora(fim)}`;
}

/** As reservas por dia, de hoje para a frente, para a lista das reservas.
 *
 *  Fica o que ainda ocupa algum minuto de hoje ou do que vem: o que já passou
 *  de todo sai, porque a lista é para saber o que vem aí, não para arquivo — e
 *  a que acabou à meia-noite em ponto já passou, como no Início (`eDeHoje`).
 *  Cada uma vai para o dia em que começa, e **a que começou antes de hoje e
 *  ainda não acabou vai para hoje**: uma de 48 horas que começou ontem é de
 *  hoje, que é quando ocupa o espaço, e no dia de ontem abria a lista com um
 *  troço já passado. */
export function reservasPorDia(reservas: readonly Reserva[], agora: Date) {
  const hoje = chaveDoDia(agora);
  const abreODia = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()).getTime();
  const mapa = new Map<string, Reserva[]>();
  for (const x of reservas) {
    if (fimDe(x) <= abreODia) continue;
    const doInicio = x.inicio.slice(0, 10);
    const chave = doInicio < hoje ? hoje : doInicio;
    const lista = mapa.get(chave);
    if (lista) lista.push(x);
    else mapa.set(chave, [x]);
  }
  return [...mapa.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([chave, lista]) => ({
      chave,
      reservas: lista.sort((a, b) => a.inicio.localeCompare(b.inicio)),
    }));
}

/* --- A antecedência ------------------------------------------------------- */

/** Os dias em que se pode começar uma reserva neste espaço: de hoje até hoje
 *  mais a antecedência dele (`antecedenciaDe`, por omissão os sete do 5.4: "não
 *  devem ser feitas reservas com mais de uma semana de antecedência"). Com sete,
 *  hoje e os sete seguintes — a segunda-feira que vem marca-se numa segunda.
 *  Conta-se em dias e não em horas: é o que o calendário mostra, e uma janela a
 *  fechar a meio de um dia não se vê numa grelha de dias. */
export function janelaDeMarcacao(zona: Pick<Zona, "antecedenciaMaxima">, agora: Date) {
  const primeiro = chaveDoDia(agora);
  return { primeiro, ultimo: somarDias(primeiro, antecedenciaDe(zona)) };
}

/* --- O limite por quarto ---------------------------------------------------- */

/** O período do limite a que um dia pertence: o próprio dia, ou a semana de
 *  segunda a domingo — a do calendário da folha, que abre à segunda como em
 *  Portugal, e que é a que se lê numa fila da grelha. */
export function periodoDoLimite(por: "dia" | "semana", dia: string) {
  if (por === "dia") return { de: dia, a: dia };
  const recuo = (lerDia(dia).getDay() + 6) % 7;
  const de = somarDias(dia, -recuo);
  return { de, a: somarDias(de, 6) };
}

/** As reservas deste espaço que contam para o limite do quarto no período de
 *  um dia: as do quarto, que comecem nesse período, já passadas ou por vir — a
 *  máquina usada na segunda gasta a vez da semana, mesmo na sexta.
 *
 *  **Um quarto de dois titulares conta como um** (4.6 do Regulamento), e por
 *  isso a pergunta é `doQuarto`, e não "é esta pessoa": as reservas da outra
 *  pessoa do quarto contam como as minhas. Vazio quando a zona não tem limite. */
export function usosDoQuarto(
  zona: Pick<Zona, "id" | "limite">,
  dia: string,
  reservas: readonly Reserva[],
  doQuarto: (inquilinoId: string) => boolean,
): Reserva[] {
  if (!zona.limite) return [];
  const { de, a } = periodoDoLimite(zona.limite.por, dia);
  return reservas.filter((x) => {
    if (x.zonaId !== zona.id || !doQuarto(x.inquilinoId)) return false;
    const chave = x.inicio.slice(0, 10);
    return chave >= de && chave <= a;
  });
}

/** Se o quarto já gastou neste período as vezes que o espaço dá. */
export const limiteAtingido = (
  zona: Pick<Zona, "id" | "limite">,
  dia: string,
  reservas: readonly Reserva[],
  doQuarto: (inquilinoId: string) => boolean,
) => Boolean(zona.limite) && usosDoQuarto(zona, dia, reservas, doQuarto).length >= zona.limite!.vezes;

/** "uma utilização por semana por quarto", "2 utilizações por dia por quarto":
 *  as palavras do 5.2 do Regulamento, que é onde o residente as leu primeiro. */
export function limiteEmPalavras(limite: NonNullable<Zona["limite"]>) {
  const vezes = limite.vezes === 1 ? "uma utilização" : `${limite.vezes} utilizações`;
  return `${vezes} por ${limite.por} por quarto`;
}

/* --- Os dias e as horas da folha de reserva --------------------------------- */

/** Se um dia se pode escolher neste espaço: está na janela da antecedência, a
 *  pessoa mora na casa nesse dia, e o quarto ainda não chegou ao limite no
 *  período dele. É isto que acende e apaga os dias do calendário, e é por isso
 *  que o limite, a antecedência e o fim do contrato se dizem antes de se
 *  escolher o dia, e nunca como um erro ao confirmar. */
export function diaMarcavel(
  zona: Zona,
  dia: string,
  reservas: readonly Reserva[],
  fechos: readonly FechoDeEspaco[],
  agora: Date,
  doQuarto: (inquilinoId: string) => boolean,
  moraNoDia: (dia: string) => boolean,
) {
  const { primeiro, ultimo } = janelaDeMarcacao(zona, agora);
  return dia >= primeiro && dia <= ultimo && moraNoDia(dia) && !limiteAtingido(zona, dia, reservas, doQuarto)
    && !diaFechado(zona, dia, fechos);
}

/** O último dia da janela de marcação em que a pessoa mora na casa, ou `null`
 *  quando não mora em nenhum (já saiu, ou ainda não entrou). É o `ultimo` da
 *  janela quando o contrato vai para lá dela. */
export function ultimoDiaMorado(
  zona: Pick<Zona, "antecedenciaMaxima">,
  agora: Date,
  moraNoDia: (dia: string) => boolean,
): string | null {
  const { primeiro, ultimo } = janelaDeMarcacao(zona, agora);
  for (let dia = ultimo; dia >= primeiro; dia = somarDias(dia, -1)) {
    if (moraNoDia(dia)) return dia;
  }
  return null;
}

/** Se um dia está fechado de todo neste espaço: os fechos tapam-lhe o horário
 *  inteiro, da hora a que abre à hora a que fecha. Num bloco de um dia ou mais
 *  o horário é o das horas de começo, e por isso a pergunta é a mesma. */
export function diaFechado(zona: Zona, dia: string, fechos: readonly FechoDeEspaco[]) {
  const { abre, fecha } = regimeDaZona(zona);
  /* Pela meia-noite e não pela hora escrita: fechar às 24:00 é a meia-noite do
     dia seguinte, que o `aHora` não escreve. */
  const meiaNoite = new Date(`${dia}T00:00`).getTime();
  return fechadoDeTodo(fechos, zona.id, meiaNoite + abre * 60_000, meiaNoite + fecha * 60_000);
}

/** Uma hora a que um bloco pode começar: os minutos desde a meia-noite, a
 *  reserva que a ocupa (se houver), o fecho que a apanha (se houver) e se já
 *  passou. */
export type HoraDoBloco = { minuto: number; choque?: Reserva; fecho?: FechoDeEspaco; passou: boolean };

/** As horas a que um bloco pode começar num dia.
 *
 *  Num bloco de menos de um dia, a reserva cabe inteira na janela do dia:
 *  começa depois de abrir e acaba antes de fechar. Num bloco de um dia ou mais
 *  (`eBlocoDeDias`), a janela diz só a que horas se pode começar — até antes de
 *  fechar —, e a reserva acaba à mesma hora um ou dois dias depois, que também
 *  está dentro da janela.
 *
 *  **O choque conta-se pelas horas e não pelo dia**: uma reserva de 48 horas
 *  que começou ontem ocupa hoje, e as horas que ela toma aparecem tomadas, com
 *  quem reservou, como as outras. Pela mesma conta, uma hora de começo de um
 *  bloco de dois dias fica tomada por uma reserva de depois de amanhã que caia
 *  dentro dela. `reservas` podem ser as da casa toda: ficam as deste espaço.
 *
 *  **Um fecho conta como uma reserva**: a hora cujo bloco toca um fecho do
 *  espaço fica tomada por ele. `fechos` também podem ser os da casa toda. */
export function horasDoBloco(
  zona: Zona,
  dia: string,
  bloco: number,
  reservas: readonly Reserva[],
  fechos: readonly FechoDeEspaco[],
  agora: Date,
): HoraDoBloco[] {
  const { abre, fecha, passo } = regimeDaZona(zona);
  const daZona = reservas.filter((x) => x.zonaId === zona.id);
  const deDias = eBlocoDeDias(bloco);
  const horas: HoraDoBloco[] = [];
  for (let m = abre; deDias ? m < fecha : m + bloco <= fecha; m += passo) {
    const inicio = new Date(`${dia}T${aHora(m)}`).getTime();
    const fim = inicio + bloco * 60_000;
    horas.push({
      minuto: m,
      choque: daZona.find((x) => new Date(x.inicio).getTime() < fim && fimDe(x) > inicio),
      fecho: fechoNasHoras(fechos, zona.id, inicio, fim),
      passou: inicio < agora.getTime(),
    });
  }
  return horas;
}

/** Porque é que uma reserva não se pode marcar, ou `null` quando pode.
 *
 *  A folha não chega a mostrar nenhuma destas razões: cada passo só oferece o
 *  que passa aqui — os espaços que se reservam, os blocos deles, os dias da
 *  janela que o quarto ainda tem, as horas livres. Esta é a mesma pergunta feita
 *  de uma vez, para o confirmar não depender de os passos estarem certos, e
 *  para quem marcar por outro caminho (a gestão, um dia, ou o servidor) fazer as
 *  mesmas contas e dizer as mesmas palavras. */
export function recusaDaReserva(
  zona: Zona,
  nova: Pick<Reserva, "inicio" | "minutos" | "inquilinoId">,
  reservas: readonly Reserva[],
  fechos: readonly FechoDeEspaco[],
  agora: Date,
  doQuarto: (inquilinoId: string) => boolean,
  moraNoDia: (dia: string) => boolean,
): string | null {
  if (!zona.reservavel) return `${zona.nome} não se reserva.`;
  if (!zona.blocos.includes(nova.minutos)) return `${zona.nome} não se marca por ${duracao(nova.minutos)}.`;
  const dia = nova.inicio.slice(0, 10);
  const { primeiro, ultimo } = janelaDeMarcacao(zona, agora);
  /* Pela ordem da base (`marcar_reserva`), com as palavras dela: quem não mora
     lá hoje não marca, e ninguém marca num dia em que já não mora lá. */
  if (!moraNoDia(primeiro)) return "Só quem mora na casa marca os espaços dela.";
  if (!moraNoDia(dia)) return "Nesse dia já não mora na casa.";
  if (dia < primeiro) return "Esse dia já passou.";
  if (dia > ultimo) return `${antecedenciaEmPalavras(zona)}, até ${diaEMes(ultimo)}.`;
  if (zona.limite && limiteAtingido(zona, dia, reservas, doQuarto)) {
    return `Esse quarto já chegou ao limite deste espaço: ${limiteEmPalavras(zona.limite)}.`;
  }
  const minuto = aMinutos(nova.inicio.slice(11, 16));
  const aHoraDela = horasDoBloco(zona, dia, nova.minutos, reservas, fechos, agora).find((h) => h.minuto === minuto);
  if (!aHoraDela) return `${zona.nome} não começa reservas às ${aHora(minuto)}.`;
  if (aHoraDela.passou) return "Essa hora já passou.";
  if (aHoraDela.fecho) return `Essa hora está fechada pela gestão. Motivo: ${aHoraDela.fecho.motivo}.`;
  if (aHoraDela.choque) return "Essa hora já está reservada.";
  return null;
}

/* --- O que a folha diz ------------------------------------------------------ */

/** "Marca-se com até 7 dias de antecedência". */
const antecedenciaEmPalavras = (zona: Pick<Zona, "antecedenciaMaxima">) => {
  const n = antecedenciaDe(zona);
  return `Marca-se com até ${n} ${n === 1 ? "dia" : "dias"} de antecedência`;
};

/** "a, b e c". */
const enumerar = (itens: string[]) =>
  itens.length < 2 ? itens.join("") : `${itens.slice(0, -1).join(", ")} e ${itens[itens.length - 1]}`;

/** O que a folha diz no passo do dia, antes de se escolher: até quando se
 *  marca, até quando a pessoa mora na casa, quando o contrato acaba antes de a
 *  janela fechar, o limite do quarto, os períodos da janela em que o quarto já
 *  lá chegou — que são os dias que o calendário apaga sem outra explicação —,
 *  e os fechos do espaço que caem na janela, com o motivo.
 *
 *  "Marca-se com até 7 dias de antecedência, até 19 Out. Uma utilização por
 *  semana por quarto. O seu quarto já chegou ao limite na semana de 12 a 18 de
 *  Outubro, 2026, e esses dias ficam fechados." */
export function regrasAntesDoDia(
  zona: Zona,
  reservas: readonly Reserva[],
  fechos: readonly FechoDeEspaco[],
  agora: Date,
  doQuarto: (inquilinoId: string) => boolean,
  moraNoDia: (dia: string) => boolean,
) {
  const janela = janelaDeMarcacao(zona, agora);
  const { primeiro } = janela;
  const partes = [`${antecedenciaEmPalavras(zona)}, até ${diaEMes(janela.ultimo)}.`];
  /* O contrato que acaba antes de a janela fechar corta-a: os dias depois dele
     apagam-se no calendário, e a razão diz-se aqui. */
  const morado = ultimoDiaMorado(zona, agora, moraNoDia);
  if (morado === null) return "Só quem mora na casa marca os espaços dela.";
  if (morado < janela.ultimo) partes.push(`O seu contrato acaba a ${diaEMes(morado)}: marca-se até esse dia.`);
  const ultimo = morado;
  /* Os fechos por acabar que começam antes de a janela fechar: "Fechado 15 Out,
     18:00 – 22:00. Motivo: Limpeza." Vão no fim, depois do limite, que é da
     casa; o fecho é de agora. */
  const fimDaJanela = `${somarDias(ultimo, 1)}T00:00`;
  const fechados = fechosPorAcabar(fechosDosEspacos(fechos, [zona.id]), agora)
    .filter((f) => f.inicio < fimDaJanela)
    .map((f) => `Fechado ${quandoDoFecho(f)}. Motivo: ${f.motivo}.`);
  if (!zona.limite) return [...partes, ...fechados].join(" ");

  const limite = limiteEmPalavras(zona.limite);
  partes.push(`${limite[0].toUpperCase()}${limite.slice(1)}.`);

  /* Os períodos que a janela toca, cada um uma vez, e deles os que o quarto já
     encheu. */
  const cheios: { de: string; a: string }[] = [];
  for (let dia = primeiro; dia <= ultimo; dia = somarDias(dia, 1)) {
    const periodo = periodoDoLimite(zona.limite.por, dia);
    if (cheios.some((p) => p.de === periodo.de)) continue;
    if (limiteAtingido(zona, dia, reservas, doQuarto)) cheios.push(periodo);
  }
  if (cheios.length === 0) return [...partes, ...fechados].join(" ");

  if (zona.limite.por === "semana") {
    const semanas = cheios.map((p) => `de ${semana(lerDia(p.de), lerDia(p.a))}`);
    partes.push(
      `O seu quarto já chegou ao limite ${cheios.length === 1 ? "na semana" : "nas semanas"} `
      + `${enumerar(semanas)}, e esses dias ficam fechados.`,
    );
  } else {
    const dias = cheios.map((p) => `a ${diaEMes(p.de)}`);
    partes.push(
      `O seu quarto já chegou ao limite ${enumerar(dias)}, e `
      + `${cheios.length === 1 ? "esse dia fica fechado" : "esses dias ficam fechados"}.`,
    );
  }
  return [...partes, ...fechados].join(" ");
}

/** O que a folha diz no passo da hora de um bloco de um dia ou mais: que a hora
 *  é a de começo, e quando acaba. Sem isto, "10:00" numa grelha de horas lia-se
 *  como uma reserva às dez, e não como dois dias a partir das dez.
 *
 *  **Quando a hora muda pelo meio, di-lo.** A reserva dura os minutos do bloco
 *  (`eBlocoDeDias`): no fim de semana da mudança da hora, 24 horas a partir das
 *  10:00 acabam às 09:00 (outubro) ou às 11:00 (março). Prometer "à mesma hora"
 *  e mostrar depois outra na linha e na ficha era o pior das duas coisas. Com
 *  a hora escolhida (`minuto`), diz a hora certa a que acaba; antes, conta pelo
 *  meio-dia, que nunca está perto da mudança (de madrugada). */
export function fimDoBlocoDeDias(dia: string, bloco: number, minuto?: number) {
  const comeco = "A hora que escolher é a de começo";
  const inicio = new Date(`${dia}T${aHora(minuto ?? 12 * 60)}`);
  const fim = new Date(inicio.getTime() + bloco * 60_000);
  /* Quanto o relógio do fim anda face ao do começo, além dos minutos do bloco:
     o deslocamento da hora local é o simétrico do `getTimezoneOffset`. */
  const mudanca = inicio.getTimezoneOffset() - fim.getTimezoneOffset();
  const aoDia = diaEMes(chaveDoDia(fim));
  if (mudanca !== 0) {
    const quanto = Math.abs(mudanca) === 60 ? "uma hora" : duracao(Math.abs(mudanca));
    const dura = bloco % 60 === 0 ? `${bloco / 60} horas` : duracao(bloco);
    const as = minuto === undefined ? "" : ` às ${hora(fim.toISOString())}`;
    return `${comeco}, e a reserva dura ${dura}. Como a hora muda pelo meio, acaba a ${aoDia}${as}, ${quanto} `
      + `${mudanca < 0 ? "mais cedo" : "mais tarde"} no relógio do que a hora de começo.`;
  }
  if (bloco % UM_DIA_EM_MINUTOS !== 0) return `${comeco}, e a reserva acaba ${duracao(bloco)} depois.`;
  const dias = bloco / UM_DIA_EM_MINUTOS;
  const quando = dias === 1 ? "do dia seguinte" : `${dias === 2 ? "dois" : dias} dias depois`;
  return `${comeco}, e a reserva acaba à mesma hora ${quando}, a ${diaEMes(somarDias(dia, dias))}.`;
}

