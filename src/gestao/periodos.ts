import { nomeDoMes, nomeDoMesCurto } from "../lib/formato";

/** Os períodos dos relatórios: o mês, o trimestre, o semestre e o ano (caderno
 *  `docs/cadernos/2026-10-12-relatorios.md`, "Os períodos e a comparação").
 *
 *  Um período é sempre feito de meses inteiros do calendário, e é por meses
 *  que o relatório se conta e se soma. Aqui só se nomeia, se anda para o lado e
 *  se escreve no endereço. */

export type TipoDePeriodo = "mes" | "trimestre" | "semestre" | "ano";

/** `numero` é o mês (1 a 12), o trimestre (1 a 4), o semestre (1 ou 2), ou 1
 *  num ano. */
export type Periodo = { tipo: TipoDePeriodo; ano: number; numero: number };

export const TIPOS_DE_PERIODO: { id: TipoDePeriodo; nome: string }[] = [
  { id: "mes", nome: "Mês" },
  { id: "trimestre", nome: "Trimestre" },
  { id: "semestre", nome: "Semestre" },
  { id: "ano", nome: "Ano" },
];

const MESES_DO_TIPO: Record<TipoDePeriodo, number> = { mes: 1, trimestre: 3, semestre: 6, ano: 12 };

/** Quantos períodos o gráfico mostra, a acabar no do relatório: meio ano de
 *  meses, dois anos de trimestres, três de semestres, cinco anos. */
export const NO_GRAFICO: Record<TipoDePeriodo, number> = { mes: 6, trimestre: 8, semestre: 6, ano: 5 };

const PLURAL: Record<TipoDePeriodo, string> = { mes: "meses", trimestre: "trimestres", semestre: "semestres", ano: "anos" };

const dois = (n: number) => String(n).padStart(2, "0");

/** O mês ao lado, "AAAA-MM". */
export function mesAoLado(mes: string, meses: number): string {
  const d = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)) - 1 + meses, 1);
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}`;
}

export const primeiroMes = (p: Periodo) => `${p.ano}-${dois((p.numero - 1) * MESES_DO_TIPO[p.tipo] + 1)}`;
export const ultimoMes = (p: Periodo) => mesAoLado(primeiroMes(p), MESES_DO_TIPO[p.tipo] - 1);
export const mesesDoPeriodo = (p: Periodo) =>
  Array.from({ length: MESES_DO_TIPO[p.tipo] }, (_, i) => mesAoLado(primeiroMes(p), i));

/** O período de um tipo que contém um mês. */
export function periodoDoMes(tipo: TipoDePeriodo, mes: string): Periodo {
  return { tipo, ano: Number(mes.slice(0, 4)), numero: Math.ceil(Number(mes.slice(5, 7)) / MESES_DO_TIPO[tipo]) };
}

export const periodoAoLado = (p: Periodo, n: number) =>
  periodoDoMes(p.tipo, mesAoLado(primeiroMes(p), n * MESES_DO_TIPO[p.tipo]));

/** O mesmo período do ano anterior. */
export const homologo = (p: Periodo): Periodo => ({ ...p, ano: p.ano - 1 });

/** O período ainda não acabou, ou ainda não começou. */
export const periodoPorFechar = (p: Periodo, hoje: string) => ultimoMes(p) >= hoje.slice(0, 7);

/* --- As palavras --------------------------------------------------------------- */

const comTrimestre = (p: Periodo) => p.tipo === "trimestre" || p.tipo === "semestre";

/** "setembro de 2026", "3.º trimestre de 2026", "1.º semestre de 2026",
 *  "2026". */
export function nomeDoPeriodo(p: Periodo): string {
  if (p.tipo === "mes") return `${nomeDoMes(primeiroMes(p)).toLowerCase()} de ${p.ano}`;
  if (p.tipo === "ano") return String(p.ano);
  return `${p.numero}.º ${p.tipo} de ${p.ano}`;
}

/** Com maiúscula, para um título: "Setembro de 2026", "3.º trimestre de
 *  2026". */
export const tituloDoPeriodo = (p: Periodo) => nomeDoPeriodo(p).replace(/^./, (l) => l.toUpperCase());

/** Com a preposição que lhe cabe — "do" num trimestre e num semestre, "de" no
 *  resto —, que é como entra numa frase. */
export const doPeriodo = (p: Periodo) => `${comTrimestre(p) ? "do" : "de"} ${nomeDoPeriodo(p)}`;
export const noPeriodo = (p: Periodo) => `${comTrimestre(p) ? "no" : "em"} ${nomeDoPeriodo(p)}`;
export const aoPeriodo = (p: Periodo) => `${comTrimestre(p) ? "ao" : "a"} ${nomeDoPeriodo(p)}`;

/** O cabeçalho de uma coluna da conta: "Setembro 2026", "3.º trim. 2026",
 *  "1.º sem. 2026", "2026". */
export function cabecalhoDoPeriodo(p: Periodo): string {
  if (p.tipo === "mes") return `${nomeDoMes(primeiroMes(p))} ${p.ano}`;
  if (p.tipo === "ano") return String(p.ano);
  return `${p.numero}.º ${p.tipo === "trimestre" ? "trim." : "sem."} ${p.ano}`;
}

/** No eixo do gráfico, a 11 px: "Set", "3T 26", "1S 26", "2026". */
export function rotuloCurto(p: Periodo): string {
  if (p.tipo === "mes") return nomeDoMesCurto(p.numero - 1);
  if (p.tipo === "ano") return String(p.ano);
  return `${p.numero}${p.tipo === "trimestre" ? "T" : "S"} ${String(p.ano).slice(2)}`;
}

/** "Os últimos 6 meses", "Os últimos 8 trimestres". */
export const ultimosPeriodos = (tipo: TipoDePeriodo, n: number) => `Os últimos ${n} ${PLURAL[tipo]}`;

/* --- No endereço ---------------------------------------------------------------- */

/** "2026-09", "2026-T3", "2026-S1", "2026". */
export function periodoParaOEndereco(p: Periodo): string {
  if (p.tipo === "mes") return primeiroMes(p);
  if (p.tipo === "ano") return String(p.ano);
  return `${p.ano}-${p.tipo === "trimestre" ? "T" : "S"}${p.numero}`;
}

/** O contrário, ou `null` quando o texto não é um período. */
export function lerPeriodo(texto: string | null): Periodo | null {
  if (!texto) return null;
  let m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(texto);
  if (m) return { tipo: "mes", ano: Number(m[1]), numero: Number(m[2]) };
  m = /^(\d{4})-T([1-4])$/.exec(texto);
  if (m) return { tipo: "trimestre", ano: Number(m[1]), numero: Number(m[2]) };
  m = /^(\d{4})-S([12])$/.exec(texto);
  if (m) return { tipo: "semestre", ano: Number(m[1]), numero: Number(m[2]) };
  m = /^(\d{4})$/.exec(texto);
  if (m) return { tipo: "ano", ano: Number(m[1]), numero: 1 };
  return null;
}
