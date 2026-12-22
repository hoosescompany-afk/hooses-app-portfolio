import type { Casa, Reserva, Zona } from "../dados/seed";
import { aHora, chaveDoDia, regimeDaZona, somarDias } from "../dados/zonas";
import { PISO_DA_CASA, procuraDaCasa, valorDe } from "../dados/utilizacao";
import type { Procura, ProcuraDaZona, Segmento } from "../dados/utilizacao";
import { CONSUMOS } from "../dados/seed";
import type { Consumo } from "../dados/seed";
import type { ConsumoAnual } from "../dados/consumoAnual";
import { contagem, euros, percentagem } from "../lib/formato";
import { SEMANAS_DE_RESERVAS } from "./dados";
import type { VistaDaGestao } from "./dados";

/** A Utilização da gestão: como os espaços comuns de uma casa são reservados.
 *
 *  Caderno `docs/cadernos/2026-10-12-utilizacao.md`. A página é de uma casa de
 *  cada vez, e tudo aqui se conta para uma casa e um período: as reservas e as
 *  horas, os espaços mais utilizados, os picos por espaço e hora, a semana da
 *  casa e quem reserva, por quarto. Por cima de `dados/utilizacao.ts`, a conta
 *  da Utilização do residente — a percentagem do tempo aberto que fica
 *  reservada —, para os dois lados dizerem o mesmo número do mesmo espaço.
 *
 *  Recebe as reservas já como a gestão as vê: as do seed, as do histórico, as
 *  marcadas nesta visita, sem as desmarcadas e sem as que um fecho cancelou. */

/* --- As casas, os espaços e as pessoas ---------------------------------------- */

/** Um espaço que se reserva, com a casa dele. */
export type EspacoDaGestao = { zona: Zona; casa: Casa };

/** Os espaços que se reservam em todas as casas, pela ordem das casas e, em
 *  cada uma, pela ordem dela. */
export const espacosDaGestao = (vista: Pick<VistaDaGestao, "linhasDasCasas">): EspacoDaGestao[] =>
  vista.linhasDasCasas.flatMap((l) => l.zonas.map((zona) => ({ zona, casa: l.casa })));

/** Quem reservou: o nome e, numa casa por quartos, o quarto. */
export type QuemReservou = { id: string; nome: string; quarto?: string };

/** Quem é cada pessoa, pela linha dela nos Inquilinos (o contrato de agora, ou
 *  o último). Uma pessoa que lá não está fica "Sem nome", e a reserva conta. */
export function quemReservou(vista: Pick<VistaDaGestao, "inquilinos">) {
  const porId = new Map<string, QuemReservou>(vista.inquilinos.map((l) => [l.inquilino.id, {
    id: l.inquilino.id,
    nome: l.inquilino.nome,
    quarto: l.unidade.tipo === "quarto" ? l.unidade.nome : undefined,
  }]));
  return (id: string): QuemReservou => porId.get(id) ?? { id, nome: "Sem nome" };
}

/** Uma reserva vista pela gestão: a reserva, o espaço e a casa, e quem. É o que
 *  a folha do fecho precisa para dizer, antes de fechar, o que cancela. */
export type ReservaDaGestao = { reserva: Reserva; espaco: EspacoDaGestao; quem: QuemReservou };

/** As reservas com o espaço e a pessoa, da que começa primeiro. As de um espaço
 *  que já não se reserva ficam de fora. */
export function reservasDaGestao(
  reservas: readonly Reserva[],
  espacos: readonly EspacoDaGestao[],
  quem: (id: string) => QuemReservou,
): ReservaDaGestao[] {
  const porZona = new Map(espacos.map((e) => [e.zona.id, e]));
  return reservas
    .flatMap((reserva) => {
      const espaco = porZona.get(reserva.zonaId);
      return espaco ? [{ reserva, espaco, quem: quem(reserva.inquilinoId) }] : [];
    })
    .sort((a, b) => a.reserva.inicio.localeCompare(b.reserva.inicio));
}

/* --- O período ------------------------------------------------------------------- */

/** As últimas 4 ou 8 semanas: o histórico tem oito (`SEMANAS_DE_RESERVAS`). */
export const PERIODOS = [4, 8] as const;
export type Periodo = (typeof PERIODOS)[number];
export const ePeriodo = (texto: string | null): Periodo | null =>
  PERIODOS.find((p) => String(p) === texto) ?? null;

/** Os segmentos dos dias, os da Utilização do residente. */
export const SEGMENTOS: { id: Segmento; nome: string }[] = [
  { id: "todos", nome: "Todos os dias" },
  { id: "semana", nome: "Dias úteis" },
  { id: "fimDeSemana", nome: "Fim de semana" },
];
export const eSegmento = (texto: string | null): Segmento | null =>
  SEGMENTOS.find((s) => s.id === texto)?.id ?? null;

/* --- O uso de uma casa ----------------------------------------------------------- */

/** Um espaço no período: as reservas que lá começaram, os minutos reservados
 *  dentro do horário dele, e a percentagem do tempo aberto que isso é, em cada
 *  segmento. */
export type EspacoUsado = {
  zona: Zona;
  reservas: number;
  minutos: number;
  taxa: Record<Segmento, number>;
  procura: ProcuraDaZona;
};

/** Um quarto no período: quem lá mora ou morou e reservou, e quanto. Um quarto
 *  de dois titulares conta como um, como no limite do regulamento (4.6). */
export type QuartoQueReserva = { chave: string; quarto: string; nomes: string[]; reservas: number; minutos: number };

/** Uma linha do mapa de calor: o rótulo e um valor por coluna, `null` onde não
 *  há o que medir (o espaço está fechado a essa hora). */
export type LinhaDoMapa = { chave: string; rotulo: string; icone?: string; celulas: (number | null)[] };

/** Um mapa de calor: as colunas (o minuto em que cada uma começa, e a largura
 *  delas), as linhas e o maior valor, que é o tom mais carregado. */
export type MapaDeCalor = { colunas: number[]; largura: number; linhas: LinhaDoMapa[]; maximo: number };

export type UsoDaCasa = {
  /** "AAAA-MM-DD", inclusive. Hoje fica de fora, que ainda não aconteceu todo. */
  de: string;
  a: string;
  dias: number;
  semanas: number;
  /** As reservas que começaram no período, e os minutos delas. */
  reservas: number;
  minutos: number;
  /** As do período de antes, do mesmo tamanho, quando o histórico o cobre. */
  anteriores: number | null;
  /** Se há marcações que cheguem para falar de padrões (`PISO_DA_CASA`). */
  bastante: boolean;
  /** Do mais utilizado para o menos, pelas horas reservadas. */
  espacos: EspacoUsado[];
  procura: Procura;
  /** A semana da casa: um dia da semana por linha, de segunda a domingo, e em
   *  cada célula quantos espaços estão em uso, em média, a essa hora. */
  semana: MapaDeCalor;
  /** A hora de mais espaços em uso, em média, contados todos os dias. */
  ponta: { inicio: number; fim: number; emUso: number } | null;
  /** Do quarto que mais reserva para o que menos, pelas horas. */
  quartos: QuartoQueReserva[];
};

const DIAS_DA_SEMANA_CURTOS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
/** "à segunda", "ao sábado": como o dia se diz a meio de uma frase. */
const NO_DIA = ["à segunda", "à terça", "à quarta", "à quinta", "à sexta", "ao sábado", "ao domingo"];

/** Segunda é 0 e domingo 6, como a semana se lê em Portugal. */
const diaDaSemana = (d: Date) => (d.getDay() + 6) % 7;

/** O uso dos espaços de uma casa nas últimas `semanas`, em colunas de
 *  `largura` minutos (uma hora no computador, duas no telemóvel, como na
 *  Utilização do residente). */
export function usoDaCasa(
  zonas: Zona[],
  reservas: readonly Reserva[],
  quem: (id: string) => QuemReservou,
  hoje: Date,
  semanas: number,
  largura: number,
): UsoDaCasa {
  const ids = new Set(zonas.map((z) => z.id));
  const daCasa = reservas.filter((r) => ids.has(r.zonaId));
  const procura = procuraDaCasa(zonas, daCasa, hoje, semanas, largura);
  const { de, a, dias } = procura;
  const comecaNa = (r: Reserva, desde: string, ate: string) => r.inicio.slice(0, 10) >= desde && r.inicio.slice(0, 10) <= ate;
  const doPeriodo = daCasa.filter((r) => comecaNa(r, de, a));

  /* O período de antes só se compara quando o histórico o tem todo: com oito
     semanas para trás não há nada antes delas, e uma comparação com um vazio
     dizia que a casa duplicou. */
  const anteriores = semanas * 2 <= SEMANAS_DE_RESERVAS
    ? daCasa.filter((r) => comecaNa(r, somarDias(de, -dias), somarDias(de, -1))).length
    : null;

  /* Cada espaço pelas contas da Utilização do residente: os minutos de cada
     intervalo são a fração dele que ficou reservada, vezes o tempo aberto, vezes
     os dias do segmento. */
  const diasDe: Record<Segmento, number> = {
    todos: procura.dias, semana: procura.diasDeSemana, fimDeSemana: procura.diasDeFimDeSemana,
  };
  const espacos: EspacoUsado[] = procura.zonas
    .map((p) => {
      const zona = zonas.find((z) => z.id === p.id)!;
      const aberto = p.intervalos.reduce((s, x) => s + x.aberto, 0);
      const taxa = (s: Segmento) => (aberto > 0
        ? p.intervalos.reduce((soma, x) => soma + valorDe(x, s) * x.aberto, 0) / aberto
        : 0);
      return {
        zona,
        reservas: p.reservas,
        minutos: p.intervalos.reduce((s, x) => s + x.todos * x.aberto, 0) * diasDe.todos,
        taxa: { todos: taxa("todos"), semana: taxa("semana"), fimDeSemana: taxa("fimDeSemana") },
        procura: p,
      };
    })
    .sort((x, y) => y.minutos - x.minutos);

  /* As colunas: as da grelha da procura, que começa às cinco da manhã, e só as
     que algum espaço tem aberto. */
  const colunas = [...new Set(procura.zonas.flatMap((p) => p.intervalos.map((x) => x.inicio)))].sort((x, y) => x - y);

  /* A semana da casa: os minutos reservados em cada dia da semana e em cada
     coluna, só dentro do horário de cada espaço, como a procura conta. */
  const soma = DIAS_DA_SEMANA_CURTOS.map(() => colunas.map(() => 0));
  const quantosDias = DIAS_DA_SEMANA_CURTOS.map(() => 0);
  for (let i = 0; i < dias; i++) quantosDias[diaDaSemana(new Date(`${somarDias(de, i)}T12:00`))]++;
  for (const r of daCasa) {
    const zona = zonas.find((z) => z.id === r.zonaId)!;
    const { abre, fecha } = regimeDaZona(zona);
    const comeca = new Date(r.inicio);
    const desde = comeca.getTime();
    const ate = desde + r.minutos * 60_000;
    for (
      let d = new Date(comeca.getFullYear(), comeca.getMonth(), comeca.getDate());
      d.getTime() < ate;
      d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)
    ) {
      const chave = chaveDoDia(d);
      if (chave < de || chave > a) continue;
      const as = (m: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, m).getTime();
      colunas.forEach((inicio, c) => {
        const dentro = (Math.min(ate, as(Math.min(inicio + largura, fecha))) - Math.max(desde, as(Math.max(inicio, abre))))
          / 60_000;
        if (dentro > 0) soma[diaDaSemana(d)][c] += dentro;
      });
    }
  }
  const linhasDaSemana: LinhaDoMapa[] = DIAS_DA_SEMANA_CURTOS.map((rotulo, w) => ({
    chave: String(w),
    rotulo,
    celulas: colunas.map((_, c) => (quantosDias[w] > 0 ? soma[w][c] / (largura * quantosDias[w]) : null)),
  }));
  const semana: MapaDeCalor = {
    colunas,
    largura,
    linhas: linhasDaSemana,
    maximo: Math.max(0, ...linhasDaSemana.flatMap((l) => l.celulas.map((v) => v ?? 0))),
  };

  /* A hora de ponta da casa: a coluna com mais espaços em uso, contados todos
     os dias do período. */
  const porColuna = colunas.map((_, c) => soma.reduce((s, linha) => s + linha[c], 0) / (largura * dias));
  const maior = porColuna.reduce((m, v, c) => (v > porColuna[m] ? c : m), 0);
  const ponta = colunas.length > 0 && porColuna[maior] > 0
    ? { inicio: colunas[maior], fim: colunas[maior] + largura, emUso: porColuna[maior] }
    : null;

  /* Por quarto, pelas reservas que começaram no período. */
  const porQuarto = new Map<string, QuartoQueReserva>();
  for (const r of doPeriodo) {
    const pessoa = quem(r.inquilinoId);
    const chave = pessoa.quarto ?? `pessoa:${pessoa.id}`;
    const linha = porQuarto.get(chave) ?? { chave, quarto: pessoa.quarto ?? pessoa.nome, nomes: [], reservas: 0, minutos: 0 };
    if (pessoa.quarto && !linha.nomes.includes(pessoa.nome)) linha.nomes.push(pessoa.nome);
    linha.reservas++;
    linha.minutos += r.minutos;
    porQuarto.set(chave, linha);
  }

  return {
    de,
    a,
    dias,
    semanas,
    reservas: doPeriodo.length,
    minutos: doPeriodo.reduce((s, r) => s + r.minutos, 0),
    anteriores,
    bastante: procura.reservas >= PISO_DA_CASA,
    espacos,
    procura,
    semana,
    ponta,
    quartos: [...porQuarto.values()].sort((x, y) => y.minutos - x.minutos),
  };
}

/** O mapa dos espaços: um espaço por linha, pela ordem dos mais utilizados, e
 *  em cada célula a percentagem desse tempo que ficou reservada, no segmento. */
export function mapaDosEspacos(uso: UsoDaCasa, segmento: Segmento): MapaDeCalor {
  const linhas = uso.espacos.map((e) => ({
    chave: e.zona.id,
    rotulo: e.zona.nome,
    icone: e.zona.icone,
    celulas: uso.semana.colunas.map((inicio) => {
      const x = e.procura.intervalos.find((i) => i.inicio === inicio);
      return x ? valorDe(x, segmento) : null;
    }),
  }));
  return {
    colunas: uso.semana.colunas,
    largura: uso.semana.largura,
    linhas,
    maximo: Math.max(0, ...linhas.flatMap((l) => l.celulas.map((v) => v ?? 0))),
  };
}

/* --- As palavras ----------------------------------------------------------------- */

/** "41 h", arredondado à hora: um total de semanas não precisa dos minutos. */
export const horas = (minutos: number) => `${Math.round(minutos / 60)} h`;

/** "1,8", com uma casa decimal. */
export const umDecimal = (v: number) =>
  v.toLocaleString("pt-PT", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** "19:00 – 20:00". */
export const intervalo = (inicio: number, largura: number) => `${aHora(inicio % (24 * 60))} – ${aHora((inicio + largura) % (24 * 60))}`;

/** "+11 face às 4 semanas anteriores", "Igual às 4 semanas anteriores". */
export function comparacao(uso: Pick<UsoDaCasa, "reservas" | "anteriores" | "semanas">) {
  if (uso.anteriores === null) return null;
  const diferenca = uso.reservas - uso.anteriores;
  const antes = `às ${uso.semanas} semanas anteriores`;
  if (diferenca === 0) return `Igual ${antes}`;
  return `${diferenca > 0 ? "+" : "−"}${Math.abs(diferenca)} face ${antes}`;
}

const NO_SEGMENTO: Record<Segmento, string> = {
  todos: "contados todos os dias",
  semana: "nos dias úteis",
  fimDeSemana: "ao fim de semana",
};

/** O ponto mais tomado do mapa dos espaços, por palavras: "O mais tomado é
 *  Cozinha, das 19:00 às 20:00: 62 % desse tempo esteve reservado, nos dias
 *  úteis." O nome vai como a casa o escreveu, sem artigo que tenha de concordar. */
export function fraseDosPicos(mapa: MapaDeCalor, segmento: Segmento) {
  let melhor: { linha: LinhaDoMapa; c: number; v: number } | null = null;
  for (const linha of mapa.linhas) {
    linha.celulas.forEach((v, c) => {
      if (v !== null && v > 0 && (!melhor || v > melhor.v)) melhor = { linha, c, v };
    });
  }
  if (!melhor) return "Não houve reservas neste período.";
  const { linha, c, v } = melhor as { linha: LinhaDoMapa; c: number; v: number };
  const inicio = mapa.colunas[c];
  return `O momento mais tomado é ${linha.rotulo}, das ${aHora(inicio)} às ${aHora((inicio + mapa.largura) % (24 * 60))}: `
    + `${percentagem(v)} desse tempo esteve reservado, ${NO_SEGMENTO[segmento]}.`;
}

/** O ponto mais movimentado da semana: "A casa tem mais movimento à sexta, das
 *  19:00 às 20:00, com 1,8 espaços em uso em média." */
export function fraseDaSemana(mapa: MapaDeCalor) {
  let melhor: { w: number; c: number; v: number } | null = null;
  mapa.linhas.forEach((linha, w) => linha.celulas.forEach((v, c) => {
    if (v !== null && v > 0 && (!melhor || v > melhor.v)) melhor = { w, c, v };
  }));
  if (!melhor) return "Não houve reservas neste período.";
  const { w, c, v } = melhor as { w: number; c: number; v: number };
  const inicio = mapa.colunas[c];
  const espacos = v < 1.05 && v >= 0.95 ? "1 espaço" : `${umDecimal(v)} espaços`;
  return `A casa tem mais movimento ${NO_DIA[w]}, das ${aHora(inicio)} às ${aHora((inicio + mapa.largura) % (24 * 60))}, `
    + `com ${espacos} em uso, em média.`;
}

/** Quanto pesa cada quarto: "Quarto 3 faz 31 % das horas reservadas, e Quarto 2,
 *  o que menos reserva, 9 %." */
export function fraseDosQuartos(quartos: readonly QuartoQueReserva[]) {
  const total = quartos.reduce((s, q) => s + q.minutos, 0);
  if (quartos.length === 0 || total === 0) return "Ninguém reservou neste período.";
  const primeiro = quartos[0];
  const parte = (q: QuartoQueReserva) => percentagem(q.minutos / total);
  if (quartos.length === 1) return `${primeiro.quarto} fez todas as reservas do período.`;
  const ultimo = quartos[quartos.length - 1];
  return `${primeiro.quarto} faz ${parte(primeiro)} das horas reservadas, e ${ultimo.quarto}, o que menos reserva, ${parte(ultimo)}.`;
}

/** "14 reservas · 18 % do tempo aberto", por baixo do nome do espaço. */
export const notaDoEspaco = (e: EspacoUsado, segmento: Segmento) =>
  `${contagem(e.reservas, "reserva", "reservas")} · ${percentagem(e.taxa[segmento])} do tempo aberto`;

/* --- Os consumos ----------------------------------------------------------------- */

/** O que a casa gastou no ano, por palavras, e quantas vezes passou o plafond:
 *  "Em 2026, a casa gastou 1 012,40 € (água 301,10 €, eletricidade 512,30 €,
 *  gás 199,00 €). Passou o plafond em 3 dos 6 meses com facturas." Num consumo
 *  só, quanto custou e quanto pesa no total. Sem plafond (uma casa que deixou de
 *  ter provisão, com as facturas que ficaram), só o que gastou. */
export function fraseDoAno(anual: ConsumoAnual, consumo: Consumo | "total", semPlafond = false) {
  const comDados = anual.meses.filter((m) => m.temDados);
  if (comDados.length === 0) return `Ainda não há facturas desta casa em ${anual.ano}.`;
  if (consumo !== "total") {
    const nome = CONSUMOS.find((c) => c.id === consumo)!.nome;
    const valor = anual.totalPorConsumo[consumo];
    return `${nome}: ${euros(valor)} em ${anual.ano}, ${percentagem(anual.total > 0 ? valor / anual.total : 0)} do que a casa gastou.`;
  }
  const partes = CONSUMOS.map((c) => `${c.nome.toLowerCase()} ${euros(anual.totalPorConsumo[c.id])}`).join(", ");
  /* Numa casa que deixou de ter provisão, não há plafond a passar. */
  if (semPlafond) return `Em ${anual.ano}, a casa gastou ${euros(anual.total)} (${partes}).`;
  const acima = comDados.filter((m) => m.total > m.plafond).length;
  const plafond = comDados.length === 1
    ? (acima === 0 ? "Ficou dentro do plafond no único mês com facturas." : "Passou o plafond no único mês com facturas.")
    : acima === 0
      ? `Ficou dentro do plafond em todos os ${comDados.length} meses com facturas.`
      : `Passou o plafond em ${acima} dos ${comDados.length} meses com facturas.`;
  return `Em ${anual.ano}, a casa gastou ${euros(anual.total)} (${partes}). ${plafond}`;
}
