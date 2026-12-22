import type { Reserva, Zona } from "./seed";
import { chaveDoDia, regimeDaZona } from "./zonas";

/** A procura dos espaços comuns: quanto tempo de cada um fica tomado, e a que
 *  horas.
 *
 *  **A medida é uma só em toda a página**, e escolheu-se contra duas que
 *  pareciam mais óbvias e que mentem:
 *
 *  - *Contar marcações* põe o chuveiro em primeiro sempre. Ele cabe vinte
 *    vezes no dia, em blocos de dez minutos; a sala comum cabe duas, em blocos
 *    de quatro horas. Vinte contra duas não diz nada sobre procura.
 *  - *Minutos sobre o dia de abertura inteiro* põe tudo entre 5 % e 20 % num
 *    eixo que vai a 100 %, numa casa de três ou quatro pessoas. Fica honesto e
 *    fica vazio, e o que decide o ranking passa a ser quantas horas cada
 *    horário por acaso declara.
 *
 *  O que fica é **a percentagem dos minutos de um intervalo de duas horas que
 *  estiveram reservados, em média por dia**. Um minuto é um minuto em qualquer
 *  zona, duas horas de chuveiro e duas horas de sala comum são o mesmo tecto,
 *  e as pontas desta casa aterram entre um quinto e metade do eixo.
 *
 *  Recebe tudo por argumento e não importa o seed, como `consumos.ts` já faz:
 *  quem chama é que sabe de que casa está a falar. */

/* A grelha é fixa e não começa na abertura de cada zona: assim a coluna das
   19–21 da cozinha e a das 19–21 do terraço falam do mesmo pedaço de dia, e as
   duas leem-se uma contra a outra sem converter nada de cabeça.
   Ancora às cinco da manhã, e não à meia-noite, por causa dos
   às cinco da manhã, e não à meia-noite, por causa dos intervalos de duas
   horas: assim ficam 05–07, 07–09, …, 19–21, e o jantar
   de uma casa cabe todo numa coluna em vez de se partir entre as 18–20 e as
   20–22. Como 300 é múltiplo de 60, a mesma âncora serve para a resolução à
   hora. */
const PRIMEIRO = 5 * 60;
/** Duas horas. É o que enche as barras num telemóvel e o que não descreve
 *  hábitos de ninguém numa casa de quatro. No desktop há largura para a hora,
 *  e a página pede a outra resolução — mas pede-a para os dois gráficos ao
 *  mesmo tempo, nunca só para um: dois gráficos em percentagem lado a lado com
 *  denominadores diferentes é a unidade escondida que esta página existe para
 *  não ter. */
export const DUAS_HORAS = 120;
export const UMA_HORA = 60;

/** Menos de uma marcação por semana não é procura, é ruído: uma só mexia a
 *  coluna vários pontos percentuais. */
const PISO_DA_ZONA = 8;
/** Abaixo disto a casa não tem forma nenhuma para mostrar, e a página diz-o
 *  por palavras em vez de desenhar um gráfico plano. */
export const PISO_DA_CASA = 20;

export type Intervalo = {
  /** Minutos desde a meia-noite. */
  inicio: number;
  fim: number;
  /** Minutos deste intervalo em que a zona está aberta. É a capacidade, é o
   *  denominador, e é o que a hachura desenha: nas pontas do horário vale
   *  menos do que a largura inteira, e a barra de fundo encolhe com ela. */
  aberto: number;
  /** Fração do tempo aberto que fica reservada, em média por dia. 0 a 1. */
  todos: number;
  semana: number;
  fimDeSemana: number;
};

export type ProcuraDaZona = {
  id: string;
  nome: string;
  icone: string;
  abre: number;
  fecha: number;
  intervalos: Intervalo[];
  /** Índice do intervalo de maior procura, ou null abaixo do piso. */
  ponta: number | null;
  /** Índice do de menor procura entre os que têm o intervalo inteiro aberto:
   *  não se anuncia como "a hora mais calma" um coto de meia hora encostado ao
   *  fecho. */
  calmo: number | null;
  reservas: number;
};

export type Procura = {
  /** A largura de cada intervalo, em minutos: 120 ou 60. Viaja com os dados
   *  porque quem os lê precisa dela — para saber o que é um intervalo inteiro,
   *  e para escrever a unidade no subtítulo. */
  largura: number;
  /** "AAAA-MM-DD", inclusive. */
  de: string;
  a: string;
  dias: number;
  diasDeSemana: number;
  diasDeFimDeSemana: number;
  reservas: number;
  zonas: ProcuraDaZona[];
};

export type Segmento = "todos" | "semana" | "fimDeSemana";

const eFimDeSemana = (d: Date) => d.getDay() === 0 || d.getDay() === 6;

export function procuraDaCasa(
  zonas: Zona[],
  reservas: Reserva[],
  hoje = new Date(),
  semanas = 8,
  largura = DUAS_HORAS,
): Procura {
  const dias = semanas * 7;
  const hojeZero = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  /* Dos dias −56 a −1 inclusive. Hoje fica de fora: o dia ainda não aconteceu
     todo, e meio dia contado como um inteiro puxa todas as barras para baixo. */
  const primeiro = new Date(hojeZero);
  primeiro.setDate(primeiro.getDate() - dias);
  const ultimo = new Date(hojeZero);
  ultimo.setDate(ultimo.getDate() - 1);

  const de = chaveDoDia(primeiro);
  const a = chaveDoDia(ultimo);

  let diasDeFimDeSemana = 0;
  for (let i = 0; i < dias; i++) {
    const d = new Date(primeiro);
    d.setDate(d.getDate() + i);
    if (eFimDeSemana(d)) diasDeFimDeSemana++;
  }
  const diasDeSemana = dias - diasDeFimDeSemana;

  /* As que tocam a janela, e não só as que começam nela: uma de 48 horas que
     começou na véspera do primeiro dia põe lá minutos. Contam-se como marcações
     só as que começam na janela — cada uma uma vez, no dia em que se marcou. */
  const tocaNaJanela = reservas.filter((r) =>
    r.inicio.slice(0, 10) <= a && new Date(r.inicio).getTime() + r.minutos * 60_000 > primeiro.getTime());

  const porZona = zonas.map(
    (z) => apurarZona(z, tocaNaJanela, de, a, dias, diasDeSemana, diasDeFimDeSemana, largura),
  );

  return {
    largura,
    de,
    a,
    dias,
    diasDeSemana,
    diasDeFimDeSemana,
    reservas: porZona.reduce((s, z) => s + z.reservas, 0),
    zonas: porZona,
  };
}

function apurarZona(
  zona: Zona,
  reservas: Reserva[],
  de: string,
  a: string,
  dias: number,
  diasDeSemana: number,
  diasDeFimDeSemana: number,
  largura: number,
): ProcuraDaZona {
  const { abre, fecha } = regimeDaZona(zona);

  /* Os intervalos da grelha fixa que tocam o horário da zona. O que fica com
     zero minutos abertos não existe para esta zona. */
  const molde: { inicio: number; fim: number; aberto: number }[] = [];
  for (let inicio = PRIMEIRO; inicio < 24 * 60 + PRIMEIRO; inicio += largura) {
    const fim = inicio + largura;
    const aberto = Math.min(fim, fecha) - Math.max(inicio, abre);
    if (aberto > 0) molde.push({ inicio, fim, aberto });
  }

  const minutos = molde.map(() => ({ todos: 0, semana: 0, fimDeSemana: 0 }));
  const daZona = reservas.filter((r) => r.zonaId === zona.id);
  /* As marcações desta zona são as que começam na janela. As outras — uma de
     dois dias que começou na véspera — só emprestam minutos. */
  const marcacoes = daZona.filter((r) => {
    const chave = r.inicio.slice(0, 10);
    return chave >= de && chave <= a;
  }).length;

  for (const r of daZona) {
    const comeca = new Date(r.inicio);
    const desde = comeca.getTime();
    const ate = desde + r.minutos * 60_000;

    /* Dia a dia, por onde a reserva passa: a de 48 horas que começa na
       segunda às dez põe minutos na segunda, na terça e na quarta, e cada um
       conta no seu dia — o sábado é de fim de semana mesmo que a reserva tenha
       começado na sexta. A janela do dia nunca passa da meia-noite (fecha no
       máximo às 24:00), e por isso o dia em que a reserva começa é o primeiro
       que ela pode tocar. */
    for (
      let d = new Date(comeca.getFullYear(), comeca.getMonth(), comeca.getDate());
      d.getTime() < ate;
      d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)
    ) {
      const chave = chaveDoDia(d);
      if (chave < de || chave > a) continue;
      const fds = eFimDeSemana(d);
      /* Pelo relógio desse dia, e não por minutos desde a meia-noite em
         milissegundos: no dia em que a hora muda, as 19:00 continuam a ser as
         19:00. */
      const as = (m: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, m).getTime();

      molde.forEach((bloco, i) => {
        /* Os minutos que esta reserva põe NESTE intervalo, e não a reserva
           inteira em cada intervalo que toca: uma de 240 às 15:00 dá 120 ao
           15–17 e 120 ao 17–19. E só os da parte aberta do intervalo, que é o
           denominador: uma reserva de dois dias passa a noite com o espaço
           fechado, e esses minutos não cabem em hora nenhuma da grelha. As de
           dentro do dia já cabiam todas na parte aberta, e não mudam. */
        const dentro = (Math.min(ate, as(Math.min(bloco.fim, fecha)))
          - Math.max(desde, as(Math.max(bloco.inicio, abre)))) / 60_000;
        if (dentro <= 0) return;
        minutos[i].todos += dentro;
        if (fds) minutos[i].fimDeSemana += dentro;
        else minutos[i].semana += dentro;
      });
    }
  }

  const intervalos: Intervalo[] = molde.map((bloco, i) => ({
    ...bloco,
    /* Limita-se a 1. Nada no modelo `Reserva` impede sobreposições — nem o
       tipo, nem o seed — e duas sobrepostas punham a razão acima de 100 % e a
       barra fora da pista. Uma conta que só está certa enquanto ninguém erra
       não está certa. */
    todos: fracao(minutos[i].todos, bloco.aberto * dias),
    semana: fracao(minutos[i].semana, bloco.aberto * diasDeSemana),
    fimDeSemana: fracao(minutos[i].fimDeSemana, bloco.aberto * diasDeFimDeSemana),
  }));

  const bastante = marcacoes >= PISO_DA_ZONA;

  return {
    id: zona.id,
    nome: zona.nome,
    icone: zona.icone,
    abre,
    fecha,
    intervalos,
    ponta: bastante ? indiceDoMaior(intervalos) : null,
    calmo: bastante ? indiceDoMenorInteiro(intervalos, largura) : null,
    reservas: marcacoes,
  };
}

const fracao = (parte: number, todo: number) => (todo > 0 ? Math.min(1, parte / todo) : 0);

/** Empate resolve-se pelo mais cedo: entre duas horas igualmente tomadas, a
 *  primeira é a que descreve melhor o dia. */
function indiceDoMaior(intervalos: Intervalo[]) {
  let melhor = 0;
  intervalos.forEach((x, i) => {
    if (x.todos > intervalos[melhor].todos) melhor = i;
  });
  return intervalos[melhor].todos > 0 ? melhor : null;
}

function indiceDoMenorInteiro(intervalos: Intervalo[], largura: number) {
  let melhor = -1;
  intervalos.forEach((x, i) => {
    if (x.aberto < largura) return;
    if (melhor === -1 || x.todos < intervalos[melhor].todos) melhor = i;
  });
  return melhor === -1 ? null : melhor;
}

/** O valor de um intervalo no segmento escolhido. */
export const valorDe = (x: Intervalo, s: Segmento) =>
  s === "semana" ? x.semana : s === "fimDeSemana" ? x.fimDeSemana : x.todos;

/** O índice do intervalo mais e menos tomado, dentro de um segmento. */
export function pontaECalmo(z: ProcuraDaZona, s: Segmento, largura: number) {
  if (z.ponta === null) return { ponta: null, calmo: null };
  let ponta = 0;
  let calmo = -1;
  z.intervalos.forEach((x, i) => {
    if (valorDe(x, s) > valorDe(z.intervalos[ponta], s)) ponta = i;
    if (x.aberto < largura) return;
    if (calmo === -1 || valorDe(x, s) < valorDe(z.intervalos[calmo], s)) calmo = i;
  });
  return {
    ponta: valorDe(z.intervalos[ponta], s) > 0 ? ponta : null,
    calmo: calmo === -1 ? null : calmo,
  };
}
