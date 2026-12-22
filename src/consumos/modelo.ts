import type { Consumo, Contrato, LancamentoDoContrato } from "../dados/seed";
import type { DiasEmFalta } from "../dados/contaDoMes";
import { chaveDaMarca } from "../pagamentos/regra";
import { isoEmLisboa } from "../lib/formato";

/** Os meses de consumos que a base fechou e o que cada contrato paga a mais
 *  (caderno `docs/cadernos/2026-10-22-contas-do-excedente.md`, decisões 7 a 12;
 *  tabelas `meses_de_consumos` e `lancamentos_de_consumos`).
 *
 *  **A base fecha sozinha** um mês que ficou completo, no gesto que o completou
 *  (uma factura, um contrato) ou de madrugada, e guarda a conta dele e, contrato
 *  a contrato, o excedente e para onde vai. O que mudar depois refaz o fecho,
 *  enquanto nada dele entrou numa renda vencida nem na caução, e senão lança a
 *  diferença numa vez nova. A app lê o que a base guardou: só nos meses por
 *  fechar mostra a sua conta (`dados/contaDoMes.ts`), como provisória. */

export type DestinoDoLancamento = "renda" | "caucao" | "divida" | "devolver";

/** Uma factura que entrou na conta do mês, com o que lhe coube nele. */
export type FaturaNoMes = { id: string; versao: number; inicio: string; fim: string; valor: number; noMes: number };

/** Um contrato que tocou o mês, como entrou na conta. */
export type ContratoNoMes = {
  id: string; inicio: string; fim: string; provisao: number; dias: number; parte: number; limite: number; excedente: number;
};

/** Uma vez do fecho de um mês: a primeira, ou uma diferença depois de ele mudar. */
export type MesDeConsumos = {
  id: number;
  casaId: string;
  /** "AAAA-MM". */
  mes: string;
  vez: number;
  total: number;
  limite: number;
  naoAtribuido: number;
  /** Os consumos que a casa tinha quando o mês se fechou. */
  consumos: Consumo[];
  /** Num fecho com dias em falta, os dias que ficaram de fora, e o motivo. */
  diasEmFalta: DiasEmFalta[];
  motivo?: string;
  faturas: FaturaNoMes[];
  contratos: ContratoNoMes[];
  /** O que o fechou: "fatura:<id>", "contrato:<id>", "liquidacao:<id>", "dias_em_falta" ou "tempo". */
  origem: string;
  fechadoEm: string;
  desfeitoEm?: string;
};

/** O que um contrato paga a mais (ou a menos) numa vez, e para onde vai. */
export type Lancamento = {
  id: number;
  mesId: number;
  contratoId: string;
  dias: number;
  parte: number;
  limite: number;
  /** O excedente do mês até esta vez. */
  excedente: number;
  /** O que esta vez lança: o excedente menos o que as vezes anteriores lançaram. */
  lancado: number;
  destino?: DestinoDoLancamento;
  /** No destino renda: a mensalidade ("AAAA-MM") de que contrato. */
  rendaContratoId?: string;
  rendaMes?: string;
  /** No destino caução: a caução de que contrato (o próprio, ou a renovação para onde passou). */
  caucaoContratoId?: string;
  /** Quando a renda deixou de existir e o lançamento passou para a caução ou para a dívida. */
  reencaminhadoEm?: string;
  naLiquidacao?: string;
  noAcerto?: number;
};

/** Em que ponto está um mês: **fechado** pela base; **completo**, quando acabou e
 *  tem as facturas todas mas a base ainda não o fechou; **provisório**, quando
 *  falta alguma factura ou ainda não acabou; **sem acerto**, quando ninguém pagou
 *  provisão nele. */
export type EstadoDoMes = "fechado" | "completo" | "provisorio" | "semAcerto";

/** Um mês de uma casa como o residente o lê (`meses_das_minhas_casas`, decisão
 *  16): o total facturado e o limite da casa, e mais nada da conta, que traz a
 *  parte dos vizinhos. Num mês fechado, uma linha por vez em vigor, com o id que
 *  liga os lançamentos; num por fechar, uma linha sem id, com o que já se
 *  facturou e o que falta. */
export type MesDaCasaLido = {
  casaId: string;
  /** "AAAA-MM". */
  mes: string;
  id?: number;
  vez?: number;
  total: number;
  limite: number;
  fechadoEm?: string;
  estado: EstadoDoMes;
  /** O que falta a um mês por fechar; num fechado com dias em falta, os dias
   *  que ficaram de fora. */
  falta: DiasEmFalta[];
};

/** `daCasa` é o que a função dá a quem tem contrato nas casas (e, na
 *  demonstração, à gestão, para o "Ver a app como"); a gestão de uma
 *  organização normal lê os meses inteiros, em `meses`, e recebe-o vazio. */
export type DadosDosMeses = { meses: MesDeConsumos[]; lancamentos: Lancamento[]; daCasa: MesDaCasaLido[] };

export const SEM_MESES: DadosDosMeses = { meses: [], lancamentos: [], daCasa: [] };

/* --- A leitura das linhas da base ------------------------------------------ */

/** O dia ("AAAA-MM-DD") de um instante da base, na hora de Lisboa. */
export const diaDeLisboa = (instante: string) => (instante ? isoEmLisboa(new Date(instante)).slice(0, 10) : "");

const texto = (x: unknown) => (typeof x === "string" ? x : "");
const numero = (x: unknown) => (typeof x === "number" ? x : Number(x ?? 0));
const lista = (x: unknown): Record<string, unknown>[] =>
  Array.isArray(x) ? x.filter((y): y is Record<string, unknown> => Boolean(y) && typeof y === "object") : [];
const deCentimos = (x: unknown) => numero(x) / 100;

export function faturasDaLinha(x: unknown): FaturaNoMes[] {
  return lista(x).map((f) => ({
    id: texto(f.id), versao: numero(f.versao), inicio: texto(f.inicio), fim: texto(f.fim),
    valor: deCentimos(f.valor), noMes: deCentimos(f.no_mes),
  }));
}

export function contratosDaLinha(x: unknown): ContratoNoMes[] {
  return lista(x).map((c) => ({
    id: texto(c.id), inicio: texto(c.inicio), fim: texto(c.fim), provisao: deCentimos(c.provisao),
    dias: numero(c.dias), parte: deCentimos(c.parte), limite: deCentimos(c.limite), excedente: deCentimos(c.excedente),
  }));
}

export function diasEmFaltaDaLinha(x: unknown): DiasEmFalta[] {
  return lista(x).map((d) => ({ consumo: texto(d.consumo) as Consumo, inicio: texto(d.inicio), fim: texto(d.fim) }));
}

/* --- O que se lê deles ------------------------------------------------------ */

/** As vezes em vigor (o mês não foi refeito por cima delas), pelo id: as da
 *  tabela, que a gestão lê, e as que o residente recebe pela função. */
export function vezesEmVigor(dados: DadosDosMeses): Map<number, { casaId: string; mes: string; vez: number; fechadoEm: string }> {
  const vezes = new Map<number, { casaId: string; mes: string; vez: number; fechadoEm: string }>();
  for (const m of dados.meses) {
    if (!m.desfeitoEm) vezes.set(m.id, { casaId: m.casaId, mes: m.mes, vez: m.vez, fechadoEm: m.fechadoEm });
  }
  for (const m of dados.daCasa) {
    if (m.id !== undefined && m.fechadoEm && !vezes.has(m.id)) {
      vezes.set(m.id, { casaId: m.casaId, mes: m.mes, vez: m.vez ?? 1, fechadoEm: m.fechadoEm });
    }
  }
  return vezes;
}

/** Os lançamentos de uma vez em vigor (o mês não foi refeito por cima dela). */
export function lancamentosEmVigor(dados: DadosDosMeses): Lancamento[] {
  const emVigor = vezesEmVigor(dados);
  return dados.lancamentos.filter((l) => emVigor.has(l.mesId));
}

/** O excedente que entra em cada mensalidade, pela chave do contrato e do mês
 *  da renda (`chaveDaMarca`): a soma dos lançamentos em vigor com destino renda.
 *  A regra do dia 8 soma-o ao `acertoDeConsumos` dessa mensalidade (decisão 12). */
export function acertosDasRendas(lancamentos: readonly Lancamento[]): Map<string, number> {
  const somas = new Map<string, number>();
  for (const l of lancamentos) {
    if (l.destino !== "renda" || !l.rendaContratoId || !l.rendaMes) continue;
    const chave = chaveDaMarca(l.rendaContratoId, l.rendaMes);
    somas.set(chave, Math.round(((somas.get(chave) ?? 0) + l.lancado) * 100) / 100);
  }
  return somas;
}

/** As vezes em vigor de cada mês de uma casa ("AAAA-MM"), pela ordem da vez. */
export function mesesFechadosDaCasa(dados: DadosDosMeses, casaId: string): Map<string, MesDeConsumos[]> {
  const porMes = new Map<string, MesDeConsumos[]>();
  for (const m of dados.meses) {
    if (m.casaId !== casaId || m.desfeitoEm) continue;
    porMes.set(m.mes, [...(porMes.get(m.mes) ?? []), m].sort((a, b) => a.vez - b.vez));
  }
  return porMes;
}

/** Os lançamentos em vigor de cada contrato, como o contrato os lê
 *  (`Contrato.consumos`): os dele, os que vão para a caução dele vindos de um
 *  contrato que ele renova, e os que vão para uma renda dele vindos desse
 *  contrato. Quem os soma filtra pelo destino e pelo contrato que lhe interessa. `em` é o dia em que o mês fechou, ou em que o
 *  lançamento mudou de destino. */
export function lancamentosDosContratos(dados: DadosDosMeses): Map<string, LancamentoDoContrato[]> {
  const vezes = vezesEmVigor(dados);
  const porContrato = new Map<string, LancamentoDoContrato[]>();
  const juntar = (id: string, l: LancamentoDoContrato) => porContrato.set(id, [...(porContrato.get(id) ?? []), l]);
  for (const l of dados.lancamentos) {
    const vez = vezes.get(l.mesId);
    if (!vez) continue;
    const doContrato: LancamentoDoContrato = {
      id: l.id,
      contratoId: l.contratoId,
      mes: vez.mes,
      lancado: l.lancado,
      ...(l.destino ? { destino: l.destino } : {}),
      ...(l.rendaContratoId ? { rendaContratoId: l.rendaContratoId } : {}),
      ...(l.rendaMes ? { rendaMes: l.rendaMes } : {}),
      ...(l.caucaoContratoId ? { caucaoContratoId: l.caucaoContratoId } : {}),
      ...(l.naLiquidacao ? { naLiquidacao: l.naLiquidacao } : {}),
      ...(l.noAcerto !== undefined ? { noAcerto: l.noAcerto } : {}),
      /* O dia de Lisboa, e não o de Greenwich: um fecho de madrugada no horário de
         verão é ainda do dia anterior em UTC. */
      em: diaDeLisboa(l.reencaminhadoEm ?? vez.fechadoEm),
    };
    juntar(l.contratoId, doContrato);
    if (l.caucaoContratoId && l.caucaoContratoId !== l.contratoId) juntar(l.caucaoContratoId, doContrato);
    /* E ao contrato da renda que o leva, quando é outro (o renovado lança na renda
       da renovação): a liquidação da renovação conta-o nessa renda. Só enquanto o
       destino é a renda: reencaminhado, o lançamento guarda a renda de antes. */
    if (l.destino === "renda" && l.rendaContratoId && l.rendaContratoId !== l.contratoId
      && l.rendaContratoId !== l.caucaoContratoId) juntar(l.rendaContratoId, doContrato);
  }
  return porContrato;
}

/** Os contratos com os lançamentos deles (`Contrato.consumos`). */
export function comOsConsumos<C extends Contrato>(contratos: readonly C[], dados: DadosDosMeses): C[] {
  const porContrato = lancamentosDosContratos(dados);
  return contratos.map((c) => {
    const deles = porContrato.get(c.id);
    return deles ? { ...c, consumos: deles } : c;
  });
}
