import { CONSUMOS, chegouAVigorar, fimEfectivo } from "./seed";
import type { Consumo, Contrato, Fatura, Unidade } from "./seed";

/** A conta de um mês de consumos de uma casa (caderno
 *  `docs/cadernos/2026-10-22-contas-do-excedente.md`, decisões 1 a 6 e anexo B).
 *
 *  **O acerto é do mês do calendário**: o de setembro é o de 1 a 30 de setembro.
 *  Cada factura conta, em cada dia do seu período, o seu valor a dividir pelos
 *  dias dele; o custo de cada dia reparte-se por quem lá vive nesse dia, e a
 *  parte de quem não paga provisão fica para o senhorio. No mês, o que coube a
 *  quem paga provisão compara-se com **o limite da casa**, que é a soma dos
 *  limites dos contratos que lá moraram: **a provisão de cada um pelos dias em que
 *  lá morou nesse mês** (provisão × dias ÷ dias do mês), desde 8 de Dezembro de
 *  2026 (o Bruno: "o plafond tem de ser proporcional aos dias que ficam na casa
 *  senão as contas não batem certo"; até aí, a provisão inteira, decisão 5); o que
 *  passa reparte-se por esses contratos na proporção dos dias de cada um (partes
 *  iguais num mês inteiro).
 *
 *  **É a mesma conta da base** (`privado.acerto_do_mes`), ao cêntimo: tudo anda
 *  em numeradores inteiros sobre um denominador comum (o mínimo múltiplo comum
 *  dos dias das facturas e de quantos vivem na casa em cada dia), em `bigint`, e
 *  só no fim se arredonda, contrato a contrato, com o cêntimo que sobra pela ordem
 *  do resto maior e, em empate, do id. A base fecha o mês com a dela; a app
 *  mostra esta nos meses por fechar, como provisória. */

export type ParteDoMes = {
  contratoId: string;
  unidadeId: string;
  /** Os dias do mês em que o contrato esteve vivo. */
  dias: number;
  /** O que lhe coube do custo dos dias em que lá morou. */
  parte: number;
  /** A provisão que assinou, pelos dias em que lá morou no mês: o seu limite. */
  limite: number;
  /** A sua parte do que a casa passou do limite. */
  excedente: number;
};

export type ContaDoMes = {
  /** "AAAA-MM". */
  mes: string;
  inicio: string;
  fim: string;
  /** O custo do mês, de todas as facturas que lhe tocam, pelos dias dele. */
  total: number;
  /** O que coube a quem paga provisão. */
  pagantes: number;
  /** A soma dos limites de quem lá morou no mês (cada provisão pelos dias). */
  limite: number;
  /** Os dias de casa vazia e a parte de quem não paga provisão: do senhorio. */
  naoAtribuido: number;
  /** O que a casa passou do limite. */
  excesso: number;
  /** Cada factura que toca o mês, com o que lhe cabe nele. */
  faturas: { fatura: Fatura; noMes: number }[];
  /** Um por contrato que paga provisão e tocou o mês. */
  partes: ParteDoMes[];
};

/** O custo de um mês ("AAAA-MM") de uma casa, por consumo, para o gráfico do ano
 *  (decisão 2): o mesmo total da conta do mês, ao cêntimo, e cada consumo pelos
 *  dias dele, com a luz e o gás de uma factura só a meias. Os cêntimos que sobram
 *  vão pela ordem do resto maior, para os consumos somarem o total. */
export function custoDoMes(casaId: string, mes: string, faturas: readonly Fatura[]): {
  total: number; porConsumo: Record<Consumo, number>; temFaturas: boolean;
} {
  const { inicio, fim } = diasDoMesCalendario(mes);
  const doMes = faturas.filter((f) => f.casaId === casaId && f.inicio <= fim && f.fim >= inicio && f.abrange.length > 0);
  const den = mmc(doMes.map((f) => BigInt(diasEntre(f.inicio, f.fim) * f.abrange.length)));
  const nums = new Map<Consumo, bigint>(CONSUMOS.map((c) => [c.id, 0n]));
  for (const f of doMes) {
    const desde = f.inicio > inicio ? f.inicio : inicio;
    const ate = f.fim < fim ? f.fim : fim;
    const parte = centimos(f.valor) * BigInt(diasEntre(desde, ate)) * (den / BigInt(diasEntre(f.inicio, f.fim) * f.abrange.length));
    for (const c of f.abrange) nums.set(c, (nums.get(c) ?? 0n) + parte);
  }
  const ids = CONSUMOS.map((c) => c.id);
  const totalNum = ids.reduce((s, c) => s + (nums.get(c) ?? 0n), 0n);
  const total = aoCentimo(totalNum, den);
  const partes = repartir(ids, ids.map((c) => nums.get(c) ?? 0n), den, total);
  return {
    total: euros(total),
    porConsumo: Object.fromEntries(ids.map((c, i) => [c, euros(partes[i])])) as Record<Consumo, number>,
    temFaturas: doMes.length > 0,
  };
}

/** Um consumo sem factura em dias de quem paga provisão (decisão 6). */
export type DiasEmFalta = { consumo: Consumo; inicio: string; fim: string };

const dois = (n: number) => String(n).padStart(2, "0");
const diasDoMes = (mes: string) => new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0).getDate();
const DIA_EM_MS = 24 * 60 * 60 * 1000;
const utc = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
const diasEntre = (inicio: string, fim: string) => Math.round((utc(fim) - utc(inicio)) / DIA_EM_MS) + 1;
const centimos = (euros: number) => BigInt(Math.round(euros * 100));
const euros = (c: bigint) => Number(c) / 100;

/** O primeiro e o último dia de um mês "AAAA-MM". */
export const diasDoMesCalendario = (mes: string) => ({ inicio: `${mes}-01`, fim: `${mes}-${dois(diasDoMes(mes))}` });

function mdc(a: bigint, b: bigint): bigint {
  while (b !== 0n) [a, b] = [b, a % b];
  return a;
}
const mmc = (valores: Iterable<bigint>) => {
  let r = 1n;
  for (const v of valores) if (v > 0n) r = (r / mdc(r, v)) * v;
  return r;
};

/** num/den ao cêntimo, metade para cima (num >= 0). */
const aoCentimo = (num: bigint, den: bigint) => (2n * num + den) / (2n * den);

/** Reparte um total em cêntimos por partes exactas (numeradores sobre den): cada
 *  uma fica com a parte inteira, e os cêntimos que sobram vão para as de resto
 *  maior e, em empate, de id menor (pela ordem dos códigos, como a base). */
function repartir(ids: readonly string[], numeradores: readonly bigint[], den: bigint, total: bigint): bigint[] {
  const r = numeradores.map((n) => n / den);
  let sobra = total - r.reduce((a, b) => a + b, 0n);
  const ordem = ids.map((id, i) => ({ id, i, resto: numeradores[i] % den }))
    .sort((a, b) => (a.resto === b.resto ? (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) : a.resto > b.resto ? -1 : 1));
  for (const o of ordem) {
    if (sobra <= 0n) break;
    r[o.i] += 1n;
    sobra -= 1n;
  }
  return r;
}

type ContratoDaConta = Pick<Contrato, "id" | "unidadeId" | "inicio" | "fim" | "terminaEm" | "provisaoDeConsumos">;

/** Os contratos de uma casa que chegaram a vigorar e tocam o período. */
function contratosQueTocam<C extends ContratoDaConta>(
  casaId: string, inicio: string, fim: string, unidades: readonly Pick<Unidade, "id" | "casaId">[], contratos: readonly C[],
): C[] {
  const daCasa = new Set(unidades.filter((u) => u.casaId === casaId).map((u) => u.id));
  return contratos.filter((c) => daCasa.has(c.unidadeId) && chegouAVigorar(c) && c.inicio <= fim && fimEfectivo(c) >= inicio);
}

/** A conta de um mês ("AAAA-MM") de uma casa. Não guarda nada. */
export function acertoDoMes(
  casaId: string,
  mes: string,
  faturas: readonly Fatura[],
  unidades: readonly Pick<Unidade, "id" | "casaId">[],
  contratos: readonly ContratoDaConta[],
): ContaDoMes {
  const { inicio, fim } = diasDoMesCalendario(mes);
  const nd = diasDoMes(mes);
  const dias = Array.from({ length: nd }, (_, i) => `${mes}-${dois(i + 1)}`);
  const ordemDe = (f: Fatura) => CONSUMOS.findIndex((c) => f.abrange.includes(c.id));
  const doMes = faturas
    .filter((f) => f.casaId === casaId && f.inicio <= fim && f.fim >= inicio)
    .map((f) => ({ fatura: f, v: centimos(f.valor), n: BigInt(diasEntre(f.inicio, f.fim)) }));
  const vivosDoMes = contratosQueTocam(casaId, inicio, fim, unidades, contratos)
    .map((c) => ({ c, prov: centimos(c.provisaoDeConsumos), fim: fimEfectivo(c) }));

  const vivos = dias.map((d) => vivosDoMes.filter((k) => k.c.inicio <= d && d <= k.fim));
  /* Os dias do mês entram no denominador: o limite de cada contrato é
     provisão × dias ÷ dias do mês, em fracção exacta, como na base. */
  const den = mmc(doMes.map((f) => f.n)) * mmc(vivos.map((v) => BigInt(v.length))) * BigInt(nd);

  let tNum = 0n;
  let pNum = 0n;
  const parteNum = new Map<string, bigint>();
  const diasDe = new Map<string, number>();
  dias.forEach((d, i) => {
    let custo = 0n;
    for (const f of doMes) if (f.fatura.inicio <= d && d <= f.fatura.fim) custo += f.v * (den / f.n);
    tNum += custo;
    const v = vivos[i];
    if (v.length === 0) return;
    const porCabeca = custo / BigInt(v.length);
    for (const k of v) {
      if (k.prov <= 0n) continue;
      pNum += porCabeca;
      parteNum.set(k.c.id, (parteNum.get(k.c.id) ?? 0n) + porCabeca);
      diasDe.set(k.c.id, (diasDe.get(k.c.id) ?? 0) + 1);
    }
  });

  const pagantes = vivosDoMes.filter((k) => k.prov > 0n);
  const limiteNums = pagantes.map((k) => k.prov * BigInt(diasDe.get(k.c.id) ?? 0) * (den / BigInt(nd)));
  const limiteNum = limiteNums.reduce((s, n) => s + n, 0n);
  const limite = aoCentimo(limiteNum, den);
  const somaDias = pagantes.reduce((s, k) => s + BigInt(diasDe.get(k.c.id) ?? 0), 0n);
  const total = aoCentimo(tNum, den);
  const pagos = aoCentimo(pNum, den);
  const excessoNum = pNum > limiteNum ? pNum - limiteNum : 0n;
  const excesso = aoCentimo(excessoNum, den);
  const ids = pagantes.map((k) => k.c.id);
  const partes = repartir(ids, pagantes.map((k) => parteNum.get(k.c.id) ?? 0n), den, pagos);
  const limites = repartir(ids, limiteNums, den, limite);
  const excedentes = somaDias > 0n
    ? repartir(ids, pagantes.map((k) => excessoNum * BigInt(diasDe.get(k.c.id) ?? 0)), den * somaDias, excesso)
    : pagantes.map(() => 0n);

  /* Pela ordem da casa (água, luz, gás) e do período, para a lista ser sempre a mesma. */
  const faturasDoMes = [...doMes]
    .sort((a, b) => ordemDe(a.fatura) - ordemDe(b.fatura) || a.fatura.inicio.localeCompare(b.fatura.inicio))
    .map((f) => {
      const desde = f.fatura.inicio > inicio ? f.fatura.inicio : inicio;
      const ate = f.fatura.fim < fim ? f.fatura.fim : fim;
      return { fatura: f.fatura, noMes: euros(aoCentimo(f.v * BigInt(diasEntre(desde, ate)), f.n)) };
    });

  return {
    mes, inicio, fim,
    total: euros(total),
    pagantes: euros(pagos),
    limite: euros(limite),
    naoAtribuido: euros(total - pagos),
    excesso: euros(excesso),
    faturas: faturasDoMes,
    partes: pagantes.map((k, i) => ({
      contratoId: k.c.id,
      unidadeId: k.c.unidadeId,
      dias: diasDe.get(k.c.id) ?? 0,
      parte: euros(partes[i]),
      limite: euros(limites[i]),
      excedente: euros(excedentes[i]),
    })),
  };
}

/** Os dias de um mês com um contrato que paga provisão sem factura de um dos
 *  consumos da casa, desde a primeira factura desse consumo na casa (decisão 6),
 *  pela ordem da casa e dos dias. Vazio quer dizer que o mês tem as facturas todas. */
export function faltaDoMes(
  casaId: string,
  mes: string,
  consumos: readonly Consumo[],
  faturas: readonly Fatura[],
  unidades: readonly Pick<Unidade, "id" | "casaId">[],
  contratos: readonly ContratoDaConta[],
): DiasEmFalta[] {
  const { inicio, fim } = diasDoMesCalendario(mes);
  const pagam = contratosQueTocam(casaId, inicio, fim, unidades, contratos).filter((c) => c.provisaoDeConsumos > 0);
  const dias = Array.from({ length: diasDoMes(mes) }, (_, i) => `${mes}-${dois(i + 1)}`)
    .filter((d) => pagam.some((c) => c.inicio <= d && d <= fimEfectivo(c)));
  const daCasa = faturas.filter((f) => f.casaId === casaId);
  const falta: DiasEmFalta[] = [];
  for (const c of CONSUMOS.map((x) => x.id).filter((id) => consumos.includes(id))) {
    const dele = daCasa.filter((f) => f.abrange.includes(c));
    const primeira = dele.map((f) => f.inicio).sort()[0];
    if (!primeira) continue;
    let aberto: DiasEmFalta | null = null;
    let anterior = "";
    for (const d of dias) {
      if (d < primeira || dele.some((f) => f.inicio <= d && d <= f.fim)) continue;
      if (aberto && diasEntre(anterior, d) === 2) {
        aberto.fim = d;
      } else {
        aberto = { consumo: c, inicio: d, fim: d };
        falta.push(aberto);
      }
      anterior = d;
    }
  }
  return falta;
}

/** O primeiro mês com acerto: o da primeira factura da casa, ou o mês em que o
 *  acerto começou na app (`Casa.acertoDesde`), se for depois. Os de antes não se
 *  acertam. Sem facturas, nenhum. É a conta de `privado.primeiro_mes_de_consumos`. */
export function primeiroMesDeConsumos(
  casaId: string,
  faturas: readonly Pick<Fatura, "casaId" | "inicio">[],
  acertoDesde?: string,
): string | null {
  const primeira = faturas.filter((f) => f.casaId === casaId).map((f) => f.inicio.slice(0, 7)).sort()[0];
  if (!primeira) return null;
  return acertoDesde && acertoDesde > primeira ? acertoDesde : primeira;
}

/** Se algum contrato que paga provisão morou na casa nesse mês. */
export function mesComQuemPague(
  casaId: string, mes: string, unidades: readonly Pick<Unidade, "id" | "casaId">[], contratos: readonly ContratoDaConta[],
): boolean {
  const { inicio, fim } = diasDoMesCalendario(mes);
  return contratosQueTocam(casaId, inicio, fim, unidades, contratos).some((c) => c.provisaoDeConsumos > 0);
}
