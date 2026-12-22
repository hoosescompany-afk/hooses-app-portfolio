import { vigoraEm } from "./seed";
import type { Contrato, Reserva, Zona } from "./seed";
import { regimeDaZona } from "./zonas";

/** Oito semanas de marcações passadas, geradas.
 *
 *  A página de utilização precisa de padrões, e doze reservas de uma semana
 *  não têm nenhum. Isto escreve o que uma casa de três a quatro pessoas faz
 *  num mês e meio: toda a gente toma banho de manhã, janta-se quase todos os
 *  dias, a roupa faz-se ao sábado de manhã e em dois serões, o terraço é de
 *  fim de semana e a sala comum é de sexta e sábado à noite.
 *
 *  **Vive fora do `seed.ts` e fora do array `reservas`, e isso é a decisão que
 *  interessa.** `reservasDaCasa` devolve esse array inteiro à `FolhaDeReserva`,
 *  que para cada vaga de hora faz uma busca linear com duas datas por
 *  comparação. No chuveiro são umas cem vagas: com doze reservas são mil e
 *  duzentas comparações por render, com duzentas e sessenta passam a vinte e
 *  seis mil, a cada toque no passo da hora, num telemóvel. Multiplicar por
 *  vinte o custo do fluxo mais tocado da app para alimentar uma página de
 *  consulta é o pior negócio que há. Só esta página lê isto.
 *
 *  **Semente fixa, e não `Math.random()`.** Um gráfico que muda a cada
 *  recarregamento não se discute, não se compara com a captura de ontem e não
 *  se pode dizer que está errado. A semente é a data absoluta do dia, e por
 *  isso o sábado é sempre o mesmo sábado à medida que a janela desliza — a
 *  lavandaria de sábado de manhã não escorrega um dia por dia. */

/** Oito semanas: 56 dias é múltiplo de sete e dá oito amostras de cada dia da
 *  semana, sem nenhum dia a pesar mais do que outro. Quatro semanas davam oito
 *  fins de semana e um jantar fora movia uma barra à vista. Doze chegavam a
 *  Julho, quando metade da casa está fora e o terraço é outro espaço. */
export const SEMANAS = 8;

/** Um gerador congruencial linear. Não precisa de ser bom: precisa de ser
 *  igual amanhã ao que foi hoje, e de caber em dez linhas sem dependências. */
function sorteador(semente: number) {
  let x = (semente * 1103515245 + 12345) >>> 0;
  return () => {
    x = (x * 1103515245 + 12345) >>> 0;
    return x / 4294967296;
  };
}

type Perfil = {
  zonaId: string;
  /** Um lance possível: a que horas costuma ser, com que folga, quanto tempo,
   *  e com que probabilidade acontece naquele dia. */
  lances: {
    /** Só nos dias que a função aceitar. */
    quando: (diaDaSemana: number) => boolean;
    /** Minutos desde a meia-noite, antes da folga. Um por pessoa quando o
     *  hábito é pessoal, um só quando é da casa. */
    hora: number | number[];
    folga: number;
    /** Escolhe-se um, com estes pesos. Têm de estar em `blocos`. */
    duracoes: { minutos: number; peso: number }[];
    probabilidade: number;
    /** Um lance por pessoa com contrato vivo, ou um só para a casa toda. */
    porPessoa: boolean;
  }[];
};

const eFimDeSemana = (d: number) => d === 0 || d === 6;

/** O que cada espaço é, escrito como intenção e nunca como linhas à mão. */
const PERFIS: Perfil[] = [
  {
    /* O chuveiro é o que mais se marca, porque é o que mais dá conflito: são
       quatro pessoas a querer a mesma meia hora antes do trabalho. */
    zonaId: "z5",
    lances: [
      {
        quando: (d) => !eFimDeSemana(d),
        hora: [7 * 60 + 10, 7 * 60 + 40, 8 * 60 + 10, 7 * 60 + 20],
        folga: 45,
        duracoes: [{ minutos: 20, peso: 60 }, { minutos: 10, peso: 25 }, { minutos: 30, peso: 15 }],
        probabilidade: 0.85,
        porPessoa: true,
      },
      {
        /* Ao fim de semana o hábito escorrega duas horas e meia, que é o que
           uma casa faz quando não há despertador. */
        quando: eFimDeSemana,
        hora: [9 * 60 + 40, 10 * 60 + 10, 10 * 60 + 40, 9 * 60 + 50],
        folga: 60,
        duracoes: [{ minutos: 20, peso: 55 }, { minutos: 30, peso: 30 }, { minutos: 10, peso: 15 }],
        probabilidade: 0.7,
        porPessoa: true,
      },
    ],
  },
  {
    zonaId: "z1",
    lances: [
      {
        quando: () => true,
        hora: 19 * 60 + 45,
        folga: 45,
        duracoes: [{ minutos: 90, peso: 45 }, { minutos: 60, peso: 35 }, { minutos: 120, peso: 20 }],
        probabilidade: 0.85,
        porPessoa: false,
      },
      {
        quando: eFimDeSemana,
        hora: 12 * 60 + 45,
        folga: 30,
        duracoes: [{ minutos: 60, peso: 55 }, { minutos: 90, peso: 45 }],
        probabilidade: 0.6,
        porPessoa: false,
      },
    ],
  },
  {
    zonaId: "z3",
    lances: [
      {
        quando: (d) => d === 6,
        hora: [9 * 60, 10 * 60 + 30],
        folga: 0,
        duracoes: [{ minutos: 90, peso: 100 }],
        probabilidade: 0.85,
        porPessoa: true,
      },
      {
        quando: (d) => d === 2 || d === 4,
        hora: [18 * 60, 19 * 60 + 30],
        folga: 0,
        duracoes: [{ minutos: 90, peso: 100 }],
        probabilidade: 0.45,
        porPessoa: false,
      },
    ],
  },
  {
    zonaId: "z4",
    lances: [
      {
        quando: eFimDeSemana,
        hora: [15 * 60, 17 * 60],
        folga: 0,
        duracoes: [{ minutos: 120, peso: 65 }, { minutos: 240, peso: 35 }],
        probabilidade: 0.62,
        porPessoa: false,
      },
      {
        quando: (d) => d === 3 || d === 5,
        hora: 17 * 60,
        folga: 0,
        duracoes: [{ minutos: 120, peso: 100 }],
        probabilidade: 0.35,
        porPessoa: false,
      },
    ],
  },
  {
    zonaId: "z2",
    lances: [
      {
        /* As 19:00 estão na lista por uma razão de aritmética e não de gosto: a
           sala fecha às 23:00 e o bloco de quatro horas só cabe se começar aí.
           Sem esta entrada, metade das durações sorteadas era rejeitada por não
           caber, e a zona caía abaixo do piso de oito marcações — ficava
           "ainda sem procura" numa casa onde a sala se usa todas as sextas. */
        quando: (d) => d === 5 || d === 6,
        hora: [19 * 60, 20 * 60 + 30, 21 * 60],
        folga: 0,
        duracoes: [{ minutos: 120, peso: 70 }, { minutos: 240, peso: 30 }],
        probabilidade: 0.85,
        porPessoa: false,
      },
      {
        /* Um serão a meio da semana, que uma sala comum tem. */
        quando: (d) => d === 3,
        hora: 21 * 60,
        folga: 0,
        duracoes: [{ minutos: 120, peso: 100 }],
        probabilidade: 0.4,
        porPessoa: false,
      },
    ],
  },
];

const doisDigitos = (n: number) => String(n).padStart(2, "0");
const chaveDoDia = (d: Date) =>
  `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}`;
const aHora = (m: number) => `${doisDigitos(Math.floor(m / 60))}:${doisDigitos(m % 60)}`;

/** As marcações das últimas oito semanas desta casa.
 *
 *  `contratos` são os **desta casa**, e só esses: cada titular de um contrato
 *  vivo num dia é alguém que lá mora e marca. Com os de todas as casas, o Barreiro ganhava
 *  as marcações de quem mora no Lavradio e no Seixal.
 *
 *  `jaMarcadas` são as reservas que já existem no seed: entram na verificação
 *  de sobreposição porque duas das doze caem dentro da janela — o próprio
 *  comentário do seed diz "ontem e anteontem, para a lista ter passado" — e
 *  sem isto os dois conjuntos podiam contradizer-se. */
export function historicoDeReservas(
  zonas: Zona[],
  contratos: Contrato[],
  jaMarcadas: Reserva[] = [],
  hoje = new Date(),
  semanas = SEMANAS,
): Reserva[] {
  const dias = semanas * 7;
  const feitas: Reserva[] = [];
  /* Por zona, os intervalos já ocupados, para não marcar duas coisas em cima
     uma da outra. Uma sobreposição punha a razão acima de 100 % e a barra
     fora da pista. */
  const ocupado = new Map<string, { de: number; a: number }[]>();

  for (const r of jaMarcadas) {
    const de = new Date(r.inicio).getTime();
    empilhar(ocupado, r.zonaId, de, de + r.minutos * 60_000);
  }

  const hojeZero = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());

  for (let atras = dias; atras >= 1; atras--) {
    const dia = new Date(hojeZero);
    dia.setDate(dia.getDate() - atras);
    const chave = chaveDoDia(dia);
    const diaDaSemana = dia.getDay();
    /* A semente é a data absoluta e não o índice do ciclo: assim o mesmo dia
       gera sempre o mesmo, hoje e daqui a uma semana. */
    const sorte = sorteador(
      dia.getFullYear() * 10_000 + (dia.getMonth() + 1) * 100 + dia.getDate(),
    );

    /* Quem lá mora nesse dia, pelos contratos: ninguém ganha marcações
       anteriores ao dia em que entrou nem posteriores ao dia em que saiu — o
       ex-inquilino do Quarto 5 do Barreiro marca até ao último dia do
       contrato e pára aí. O último dia é o de facto (`vigoraEm`): quem saiu
       antes do prazo pára no dia em que saiu. O `Inquilino` teve um `desde`,
       que estava errado em quatro dos cinco e saiu do modelo: o início de
       alguém conta-se do contrato. */
    /* As pessoas, e não os contratos: um casal que arrenda junto toma dois
       banhos. Num quarto é uma por contrato, e a lista é a mesma de antes. */
    const vivos = contratos
      .filter((c) => vigoraEm(c, chave))
      .flatMap((c) => c.titulares);
    if (vivos.length === 0) continue;

    for (const perfil of PERFIS) {
      const zona = zonas.find((z) => z.id === perfil.zonaId);
      if (!zona) continue;
      const { abre, fecha, passo } = regimeDaZona(zona);

      for (const lance of perfil.lances) {
        if (!lance.quando(diaDaSemana)) continue;
        const quantos = lance.porPessoa ? vivos.length : 1;

        for (let i = 0; i < quantos; i++) {
          if (sorte() > lance.probabilidade) continue;

          /* Quando o lance é por pessoa, cada uma tem o seu hábito e a ordem
             importa. Quando é da casa, a hora sorteia-se: com o índice, e sendo
             ele sempre zero, a segunda opção da lista nunca saltava, e a sala
             comum ficava presa às 20:30 todas as sextas de oito semanas. */
          const base = !Array.isArray(lance.hora)
            ? lance.hora
            : lance.porPessoa
              ? lance.hora[i % lance.hora.length]
              : lance.hora[Math.floor(sorte() * lance.hora.length)];
          const desvio = lance.folga
            ? Math.round((sorte() * 2 - 1) * lance.folga)
            : 0;
          /* Ao passo da zona, a contar da abertura: uma marcação que a
             `FolhaDeReserva` não deixasse fazer descrevia uma casa que a app
             não permite. */
          let minuto = abre + Math.round((base + desvio - abre) / passo) * passo;
          const duracao = sortearDuracao(lance.duracoes, sorte());
          if (!zona.blocos.includes(duracao)) continue;
          if (minuto < abre) minuto = abre;
          if (minuto + duracao > fecha) continue;

          const inicio = new Date(`${chave}T${aHora(minuto)}`).getTime();
          const fim = inicio + duracao * 60_000;
          if (colide(ocupado, zona.id, inicio, fim)) continue;
          empilhar(ocupado, zona.id, inicio, fim);

          feitas.push({
            id: `h-${zona.id}-${chave.replace(/-/g, "")}-${minuto}`,
            zonaId: zona.id,
            inquilinoId: vivos[lance.porPessoa ? i : Math.floor(sorte() * vivos.length)],
            inicio: `${chave}T${aHora(minuto)}`,
            minutos: duracao,
          });
        }
      }
    }
  }

  return feitas;
}

function sortearDuracao(duracoes: { minutos: number; peso: number }[], r: number) {
  const total = duracoes.reduce((s, d) => s + d.peso, 0);
  let acumulado = r * total;
  for (const d of duracoes) {
    acumulado -= d.peso;
    if (acumulado <= 0) return d.minutos;
  }
  return duracoes[duracoes.length - 1].minutos;
}

function empilhar(
  mapa: Map<string, { de: number; a: number }[]>, zonaId: string, de: number, a: number,
) {
  const lista = mapa.get(zonaId);
  if (lista) lista.push({ de, a });
  else mapa.set(zonaId, [{ de, a }]);
}

function colide(
  mapa: Map<string, { de: number; a: number }[]>, zonaId: string, de: number, a: number,
) {
  return (mapa.get(zonaId) ?? []).some((o) => de < o.a && a > o.de);
}
