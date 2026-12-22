import { acertoDoMes, diasDoMesCalendario, faltaDoMes, mesComQuemPague, primeiroMesDeConsumos } from "../dados/contaDoMes";
import type { DiasEmFalta } from "../dados/contaDoMes";
import { fimEfectivo } from "../dados/seed";
import type { Consumo, Contrato, Fatura, Pagamento, Unidade } from "../dados/seed";
import type { DadosDosMeses, DestinoDoLancamento, EstadoDoMes, Lancamento, MesDeConsumos } from "../consumos/modelo";
import { mesesFechadosDaCasa } from "../consumos/modelo";
import { deQue } from "./faturas";
import { data, euros, nomeDoMes } from "../lib/formato";

/** Os meses de consumos de uma casa, para a Utilização da gestão (caderno das
 *  contas do excedente, decisões 6, 7 e 10).
 *
 *  Do primeiro mês com facturas da casa ao de hoje, do mais recente para trás.
 *  **Fechado**, quando a base o fechou: a conta é a que ela guardou, e cada
 *  contrato diz para onde foi o que paga a mais. **Completo**, quando acabou e
 *  tem as facturas todas mas a base ainda não o fechou (fecha-se de madrugada,
 *  ou com a gravação seguinte). **Provisório**, quando falta alguma factura ou
 *  ainda não acabou: a conta é a da app (`acertoDoMes`), e não se cobra nada.
 *  **Sem acerto**, quando ninguém pagou provisão nesse mês. */

export type { EstadoDoMes } from "../consumos/modelo";

/** Para onde foi uma parte do que um contrato paga a mais num mês fechado. */
export type DestinoDaLinha = {
  destino: DestinoDoLancamento;
  valor: number;
  rendaContratoId?: string;
  rendaMes?: string;
  /** Numa renda, o dia em que vence (o dia de vencimento, ou o início do
   *  contrato quando o primeiro mês começa depois dele). */
  vence?: string;
  caucaoContratoId?: string;
  /** Se já entrou: a renda venceu, ou a caução já o leva na liquidação ou no
   *  acerto do congelado; a dívida e o que se devolve contam-se logo. */
  entrou: boolean;
};

/** Uma vez depois da primeira: o mês mudou depois de fechado, e esta é a
 *  diferença que se lançou (a mais ou a menos). */
export type MudancaDoMes = { em: string; origem: string; valor: number };

export type LinhaDoMes = {
  contratoId: string;
  quarto: string;
  titulares: string[];
  dias: number;
  parte: number;
  limite: number;
  excedente: number;
  /** Só num mês fechado: a soma dos lançamentos em vigor, por destino. */
  destinos: DestinoDaLinha[];
};

/** Uma factura que entrou na conta do mês, com o que lhe coube nele. `fatura`
 *  falta quando foi apagada depois de o mês fechar. */
export type FaturaDoMes = { id: string; noMes: number; inicio: string; fim: string; valor: number; fatura?: Fatura };

export type MesDaCasa = {
  /** "AAAA-MM". */
  mes: string;
  estado: EstadoDoMes;
  /** Se o mês já acabou (o último dia é antes de hoje). */
  acabou: boolean;
  total: number;
  limite: number;
  naoAtribuido: number;
  /** O que a casa passou do limite: a soma dos excedentes. */
  excesso: number;
  linhas: LinhaDoMes[];
  faturas: FaturaDoMes[];
  /** O que falta para o mês estar completo; num fechado com dias em falta, os
   *  dias que ficaram de fora. */
  falta: DiasEmFalta[];
  motivo?: string;
  /** Num mês fechado, quando e pelo quê (a primeira vez em vigor). */
  fechadoEm?: string;
  origem?: string;
  /** As diferenças lançadas depois do fecho, pela ordem. */
  mudancas: MudancaDoMes[];
  /** As vezes em vigor do fecho, pela ordem: a primeira e as diferenças. */
  vezes: MesDeConsumos[];
  /** Num mês de antes de o acerto começar na app (`Casa.acertoDesde`), o mês em
   *  que começou ("AAAA-MM"): o custo conta, e não se acerta. O estado é
   *  "semAcerto". */
  antesDoAcerto?: string;
};

/** O nome do quarto e quem assina cada contrato, para as linhas. */
export type NomesDosContratos = (contratoId: string) => { quarto: string; titulares: string[] };

const dois = (n: number) => String(n).padStart(2, "0");
const mesSeguinte = (mes: string) => {
  const d = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 1);
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}`;
};
const somar = (valores: readonly number[]) => Math.round(valores.reduce((s, v) => s + Math.round(v * 100), 0)) / 100;

/** O dia em que vence a renda de um mês ("AAAA-MM"): o dia de vencimento, ou o
 *  início do contrato quando ele começa depois desse dia (a regra do dia 8,
 *  `privado.vencimento_da_renda`). */
export function vencimentoDaRenda(mes: string, diaDeVencimento: number, inicio?: string): string {
  const dia = `${mes}-${dois(diaDeVencimento)}`;
  return inicio && inicio > dia ? inicio : dia;
}

/** Os destinos de um contrato num mês fechado: os lançamentos das vezes em vigor
 *  somados por destino (e por renda), sem os que se anulam. Uma parte da caução
 *  que já entrou e outra que ainda não ficam em linhas à parte. */
export function destinosDe(
  lancamentos: readonly Lancamento[], inicioDe: (contratoId: string) => string | undefined,
  diaDeVencimento: number, hoje: string,
): DestinoDaLinha[] {
  const porChave = new Map<string, DestinoDaLinha>();
  for (const l of lancamentos) {
    if (!l.destino || l.lancado === 0) continue;
    const vence = l.destino === "renda" && l.rendaMes
      ? vencimentoDaRenda(l.rendaMes, diaDeVencimento, l.rendaContratoId ? inicioDe(l.rendaContratoId) : undefined)
      : undefined;
    const entrou = l.destino === "renda" ? Boolean(vence && vence <= hoje)
      : l.destino === "caucao" ? Boolean(l.naLiquidacao || l.noAcerto !== undefined)
        : true;
    const chave = [l.destino, l.rendaContratoId ?? "", l.rendaMes ?? "", l.caucaoContratoId ?? "", entrou].join("|");
    const antes = porChave.get(chave);
    porChave.set(chave, {
      destino: l.destino,
      valor: somar([antes?.valor ?? 0, l.lancado]),
      ...(l.rendaContratoId ? { rendaContratoId: l.rendaContratoId } : {}),
      ...(l.rendaMes ? { rendaMes: l.rendaMes } : {}),
      ...(vence ? { vence } : {}),
      ...(l.caucaoContratoId ? { caucaoContratoId: l.caucaoContratoId } : {}),
      entrou,
    });
  }
  return [...porChave.values()].filter((d) => d.valor !== 0);
}

export function mesesDaCasa(
  casaId: string,
  consumos: readonly Consumo[],
  faturas: readonly Fatura[],
  unidades: readonly Pick<Unidade, "id" | "casaId">[],
  contratos: readonly Contrato[],
  dados: DadosDosMeses,
  nomes: NomesDosContratos,
  hoje: string,
  diaDeVencimento: number,
  /** O primeiro mês com acerto na app (`Casa.acertoDesde`): os de antes, com
   *  facturas, entram com o custo e sem acerto. */
  acertoDesde?: string,
): MesDaCasa[] {
  const inicioDe = (id: string) => contratos.find((c) => c.id === id)?.inicio;
  const fechados = mesesFechadosDaCasa(dados, casaId);
  /* Do primeiro mês com facturas, ou do primeiro fechado, se for antes: apagar ou
     mudar a primeira factura da casa não tira da lista um mês que já fechou. Os
     meses de antes do acerto contam-se também, para o custo deles. */
  const primeiro = [primeiroMesDeConsumos(casaId, faturas), ...fechados.keys()]
    .filter((m): m is string => Boolean(m)).sort()[0];
  if (!primeiro) return [];
  const faturasDaCasa = faturas.filter((f) => f.casaId === casaId);
  const porId = new Map(faturasDaCasa.map((f) => [f.id, f]));
  const meses: MesDaCasa[] = [];
  for (let mes = primeiro; mes <= hoje.slice(0, 7); mes = mesSeguinte(mes)) {
    const acabou = diasDoMesCalendario(mes).fim < hoje;
    const vezes = fechados.get(mes) ?? [];
    if (vezes.length > 0) {
      const ultima = vezes[vezes.length - 1];
      const ids = new Set(vezes.map((v) => v.id));
      const lancamentos = dados.lancamentos.filter((l) => ids.has(l.mesId));
      /* O último lançamento de cada contrato: a base escreve um em cada vez para
         todos os que pagam provisão, e este é o que diz o excedente de agora. */
      const vezDe = new Map(vezes.map((v) => [v.id, v.vez]));
      const ultimos = new Map<string, Lancamento>();
      for (const l of lancamentos) {
        const antes = ultimos.get(l.contratoId);
        if (!antes || (vezDe.get(l.mesId) ?? 0) > (vezDe.get(antes.mesId) ?? 0)) ultimos.set(l.contratoId, l);
      }
      const linhas = [...new Set(lancamentos.map((l) => l.contratoId))].map((contratoId): LinhaDoMes => {
        const l = ultimos.get(contratoId);
        return {
          contratoId,
          ...nomes(contratoId),
          dias: l?.dias ?? 0,
          parte: l?.parte ?? 0,
          limite: l?.limite ?? 0,
          excedente: l?.excedente ?? 0,
          destinos: destinosDe(lancamentos.filter((x) => x.contratoId === contratoId), inicioDe, diaDeVencimento, hoje),
        };
      });
      meses.push({
        mes,
        estado: "fechado",
        acabou,
        total: ultima.total,
        limite: ultima.limite,
        naoAtribuido: ultima.naoAtribuido,
        excesso: somar(linhas.map((l) => l.excedente)),
        linhas: ordenadas(linhas),
        faturas: ultima.faturas.map((f) => ({ ...f, ...(porId.get(f.id) ? { fatura: porId.get(f.id) } : {}) })),
        falta: ultima.diasEmFalta,
        ...(ultima.motivo ? { motivo: ultima.motivo } : {}),
        fechadoEm: vezes[0].fechadoEm,
        origem: vezes[0].origem,
        mudancas: vezes.slice(1).map((v) => ({
          em: v.fechadoEm,
          origem: v.origem,
          valor: somar(lancamentos.filter((l) => l.mesId === v.id).map((l) => l.lancado)),
        })),
        vezes,
      });
      continue;
    }
    const conta = acertoDoMes(casaId, mes, faturasDaCasa, unidades, contratos);
    const faturasDoMes = conta.faturas.map(({ fatura, noMes }) => ({
      id: fatura.id, noMes, inicio: fatura.inicio, fim: fatura.fim, valor: fatura.valor, fatura,
    }));
    if (acertoDesde && mes < acertoDesde) {
      /* Sem acerto, mas com o que falta: um buraco nas facturas é custo a menos
         nos Relatórios, e diz-se. */
      const emFalta = mesComQuemPague(casaId, mes, unidades, contratos)
        ? faltaDoMes(casaId, mes, consumos, faturasDaCasa, unidades, contratos) : [];
      meses.push({
        mes, estado: "semAcerto", acabou, total: conta.total, limite: conta.limite, naoAtribuido: 0,
        excesso: 0, linhas: [], faturas: faturasDoMes, falta: emFalta, mudancas: [], vezes: [], antesDoAcerto: acertoDesde,
      });
      continue;
    }
    const comQuemPague = mesComQuemPague(casaId, mes, unidades, contratos);
    const falta = comQuemPague ? faltaDoMes(casaId, mes, consumos, faturasDaCasa, unidades, contratos) : [];
    meses.push({
      mes,
      estado: !comQuemPague ? "semAcerto" : acabou && falta.length === 0 ? "completo" : "provisorio",
      acabou,
      total: conta.total,
      limite: conta.limite,
      naoAtribuido: conta.naoAtribuido,
      excesso: conta.excesso,
      linhas: ordenadas(conta.partes.map((p) => ({
        contratoId: p.contratoId, ...nomes(p.contratoId), dias: p.dias, parte: p.parte, limite: p.limite,
        excedente: p.excedente, destinos: [],
      }))),
      faturas: faturasDoMes,
      falta,
      mudancas: [],
      vezes: [],
    });
  }
  return meses.reverse();
}

/** De quem paga mais para quem paga menos, e pelo quarto. */
const ordenadas = (linhas: LinhaDoMes[]) =>
  linhas.sort((a, b) => b.excedente - a.excedente || a.quarto.localeCompare(b.quarto));

/** O que falta a um mês, por palavras: "Falta a luz de 15 a 30 Set 2026.",
 *  "Faltam a água de 6 a 30 Set 2026 e o gás de 1 Set 2026." `dia` escreve um
 *  dia como a app ("6 Set 2026"). Os dias em falta são sempre do mesmo mês. */
export function fraseDaFalta(falta: readonly DiasEmFalta[], dia: (iso: string) => string): string {
  if (falta.length === 0) return "";
  const nome: Record<Consumo, string> = { agua: "a água", eletricidade: "a luz", gas: "o gás" };
  const partes = falta.map((f) => (f.inicio === f.fim
    ? `${nome[f.consumo]} de ${dia(f.inicio)}`
    : `${nome[f.consumo]} de ${Number(f.inicio.slice(8, 10))} a ${dia(f.fim)}`));
  const juntas = partes.length < 2 ? partes[0] : `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}`;
  return `${partes.length < 2 ? "Falta" : "Faltam"} ${juntas}.`;
}

/* --- As palavras ------------------------------------------------------------ */

/** A etiqueta do estado de um mês, com a classe do tom. Os tons funcionais
 *  levam sempre o rótulo. */
export function etiquetaDoMes(m: Pick<MesDaCasa, "estado" | "acabou">): { texto: string; classe: string } {
  switch (m.estado) {
    case "fechado": return { texto: "Fechado", classe: "o-badge o-badge--success" };
    case "completo": return { texto: "Completo", classe: "o-badge o-badge--info" };
    case "semAcerto": return { texto: "Sem acerto", classe: "o-badge" };
    default: return m.acabou
      ? { texto: "Por completar", classe: "o-badge o-badge--warning" }
      : { texto: "Em curso", classe: "o-badge" };
  }
}

const juntar = (partes: readonly string[]) =>
  (partes.length < 2 ? partes.join("") : `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}`);

/** Pelo que um mês fechou ou mudou (`origem` da base): "com a factura da luz de
 *  15 Set 2026 a 14 Out 2026", "quando o mês acabou". */
export function fraseDaOrigem(origem: string, faturas: readonly Fatura[], nomes: NomesDosContratos): string {
  const [tipo, id] = [origem.slice(0, origem.indexOf(":")), origem.slice(origem.indexOf(":") + 1)];
  if (tipo === "fatura") {
    const f = faturas.find((x) => x.id === id);
    return f ? `com a factura ${deQue(f.abrange)} de ${data(f.inicio)} a ${data(f.fim)}` : "com uma factura que entretanto se apagou";
  }
  if (tipo === "contrato") {
    const { titulares } = nomes(id);
    return titulares.length > 0 ? `com uma mudança no contrato de ${juntar(titulares)}` : "com uma mudança num contrato";
  }
  if (tipo === "liquidacao") return "com a liquidação de uma caução";
  if (tipo === "importacao_desfeita") return "com um contrato importado que se desfez";
  if (origem === "regra:limite_pelos_dias") return "com o limite de cada contrato a contar pelos dias em que morou na casa";
  if (origem === "dias_em_falta") return "à mão, com dias em falta";
  if (origem === "tempo") return "quando o mês acabou, já com as facturas todas";
  return "";
}

/** Para onde vai, ou foi, uma parte do excedente: "na renda de novembro",
 *  "entrou na renda de outubro", "na caução", "em dívida", "a devolver". Uma
 *  renda de outro contrato é a da renovação (decisão 8). */
export function fraseDoDestino(d: DestinoDaLinha, contratoId: string): string {
  switch (d.destino) {
    case "renda": {
      const renda = `na renda de ${d.rendaMes ? nomeDoMes(d.rendaMes).toLowerCase() : "um mês"}`;
      const daRenovacao = d.rendaContratoId && d.rendaContratoId !== contratoId ? ", da renovação" : "";
      return `${d.entrou ? "entrou " : ""}${renda}${daRenovacao}`;
    }
    case "caucao": return d.entrou ? "acertado na caução" : "na caução";
    case "divida": return "em dívida";
    default: return "a devolver";
  }
}

/** O excedente que ainda não entrou: o das rendas por vencer, com os meses delas,
 *  e o que a caução ainda não leva (a liquidação, ou o acerto do congelado). */
export function excedentePorCobrar(meses: readonly MesDaCasa[]): { nasRendas: number; mesesDasRendas: string[]; naCaucao: number } {
  const destinos = meses.flatMap((m) => m.linhas.flatMap((l) => l.destinos)).filter((d) => !d.entrou);
  const rendas = destinos.filter((d) => d.destino === "renda");
  return {
    nasRendas: somar(rendas.map((d) => d.valor)),
    mesesDasRendas: [...new Set(rendas.map((d) => d.rendaMes).filter((m): m is string => Boolean(m)))].sort(),
    naCaucao: somar(destinos.filter((d) => d.destino === "caucao").map((d) => d.valor)),
  };
}

/** "de novembro", "de novembro e dezembro". */
export const dosMeses = (meses: readonly string[]) => juntar(meses.map((m) => nomeDoMes(m).toLowerCase()));

/* --- O que uma factura vai fazer às contas ---------------------------------- */

/** O contrato e as renovações que o continuam (a mesma unidade e os mesmos
 *  titulares, a começar no dia a seguir: `renovaDe`), sem os revogados antes de
 *  começar. */
function cadeiaDe(contratoId: string, contratos: readonly Contrato[]): Contrato[] {
  const cadeia: Contrato[] = [];
  let atual = contratos.find((c) => c.id === contratoId);
  while (atual) {
    if (fimEfectivo(atual) >= atual.inicio) cadeia.push(atual);
    const anterior: Contrato = atual;
    atual = contratos.find((c) => c.renovaDe === anterior.id);
  }
  return cadeia;
}

/** Para onde iria hoje o que um contrato paga a mais, como a base o decide
 *  (`privado.destino_do_excedente`): a primeira renda dele, ou da renovação, a
 *  partir do mês seguinte, que ainda não entrou à parte nem foi paga pela caução;
 *  sem ela, a caução ainda aberta; sem caução, a dívida (ou, a menos, a
 *  devolver). É o que a folha da factura anuncia antes de gravar: a Utilização
 *  diz depois o que a base fez. */
export function destinoProvavel(
  contratoId: string, valor: number, contratos: readonly Contrato[],
  pagamentoDe: (contratoId: string, mes: string) => Pagamento | undefined, hoje: string,
): { destino: DestinoDoLancamento; rendaMes?: string } {
  const cadeia = cadeiaDe(contratoId, contratos);
  for (const k of cadeia) {
    const ultimo = fimEfectivo(k).slice(0, 7);
    for (let mes = [k.inicio.slice(0, 7), mesSeguinte(hoje.slice(0, 7))].sort()[1]; mes <= ultimo; mes = mesSeguinte(mes)) {
      const p = pagamentoDe(k.id, mes);
      if (!p || (!p.abatidoNaCaucao && (!p.data || p.pelaRegra))) return { destino: "renda", rendaMes: mes };
    }
  }
  const caucaoAberta = [...cadeia].reverse().some((c) => c.caucao > 0 && c.caucaoRecebidaEm && !c.caucaoDevolvida
    && (!c.liquidacao || (c.liquidacao.congelado > 0 && !c.liquidacao.acertos.some((a) => a.liberta))));
  if (caucaoAberta) return { destino: "caucao" };
  return { destino: valor > 0 ? "divida" : "devolver" };
}

/** Uma factura como a folha a vai gravar: o que conta para as contas. */
export type FaturaEscrita = Pick<Fatura, "inicio" | "fim" | "valor" | "abrange">;

/** O que a gravação vai fazer a um mês; `aviso` quando mexe no que já se cobrou. */
export type EfeitoNaConta = { texto: string; aviso: boolean };

/** O que gravar (ou apagar) uma factura vai fazer a cada mês que ela toca, antes
 *  de gravar (caderno das contas do excedente, decisão 10): fecha um mês que
 *  fica completo, refaz um fechado de que nada se cobrou ainda, ou lança a
 *  diferença, contrato a contrato, num que já entrou numa renda ou na caução.
 *  `antes` é a factura que se muda (ou apaga), `depois` a que fica (nula ao
 *  apagar). Um mês que continua por completar diz o que lhe falta, só quando a
 *  factura fica. */
export function efeitosDaFatura({
  casaId, consumos, faturas, unidades, contratos, meses, nomes, pagamentoDe, hoje, antes, depois, acertoDesde,
}: {
  casaId: string;
  consumos: readonly Consumo[];
  /** As facturas da casa como estão agora. */
  faturas: readonly Fatura[];
  unidades: readonly Pick<Unidade, "id" | "casaId">[];
  contratos: readonly Contrato[];
  meses: readonly MesDaCasa[];
  nomes: NomesDosContratos;
  pagamentoDe: (contratoId: string, mes: string) => Pagamento | undefined;
  hoje: string;
  antes: Fatura | null;
  depois: FaturaEscrita | null;
  /** O primeiro mês com acerto na app (`Casa.acertoDesde`). */
  acertoDesde?: string;
}): EfeitoNaConta[] {
  const daCasa = faturas.filter((f) => f.casaId === casaId && f.id !== antes?.id);
  const nova = depois ? { ...(antes ?? { id: "factura-nova", casaId }), ...depois } as Fatura : null;
  const comEla = nova ? [...daCasa, nova] : daCasa;
  const tocados = new Set<string>();
  for (const f of [antes, depois]) {
    if (!f || !(f.inicio <= f.fim)) continue;
    for (let mes = f.inicio.slice(0, 7); mes <= f.fim.slice(0, 7) && mes <= hoje.slice(0, 7); mes = mesSeguinte(mes)) tocados.add(mes);
  }
  const primeiro = primeiroMesDeConsumos(casaId, comEla, acertoDesde);
  /* Uma factura de um consumo que a casa não tinha liga-o na base antes de o mês
     se contar (o gatilho `faturas_ligam_os_consumos_da_casa`): conta-se já com ele. */
  const comOsDela = [...new Set([...consumos, ...(depois?.abrange ?? [])])];
  const efeitos: EfeitoNaConta[] = [];
  const dizer = (texto: string, aviso = false) => efeitos.push({ texto, aviso });
  /* Os meses de antes do acerto na app só contam o custo: diz-se uma vez, pelos
     da factura que fica; ao apagar, que sai do custo deles. */
  if (acertoDesde) {
    const deUma = (f: { inicio: string; fim: string } | null) => {
      const ms: string[] = [];
      if (!f || !(f.inicio <= f.fim)) return ms;
      for (let mes = f.inicio.slice(0, 7); mes <= f.fim.slice(0, 7) && mes <= hoje.slice(0, 7); mes = mesSeguinte(mes)) {
        if (mes < acertoDesde && meses.find((x) => x.mes === mes)?.estado !== "fechado") ms.push(mes);
      }
      return ms;
    };
    const quais = (ms: string[]) => (ms.length === 1 ? `${nomeDoMes(ms[0])} de ${ms[0].slice(0, 4)}` : `${ms.length} meses`);
    const desde = `${nomeDoMes(acertoDesde).toLowerCase()} de ${acertoDesde.slice(0, 4)}`;
    const ficam = deUma(depois);
    const saem = deUma(antes).filter((m) => !ficam.includes(m));
    if (ficam.length > 0) {
      dizer(`${quais(ficam)} ${ficam.length === 1 ? "é" : "são"} de antes de o acerto dos consumos começar na app (${desde}): `
        + "a factura conta como custo nos relatórios, e não se acerta com ninguém.");
    }
    if (saem.length > 0) {
      dizer(`${quais(saem)} ${saem.length === 1 ? "perde" : "perdem"} o custo desta factura nos relatórios e no gráfico do ano, `
        + `sem acerto, que ${saem.length === 1 ? "é" : "são"} de antes de ${desde}.`);
    }
  }
  for (const mes of [...tocados].sort()) {
    const agora = meses.find((m) => m.mes === mes);
    /* Antes do primeiro mês com facturas só conta um mês já fechado: a base
       refá-lo, ou lança a diferença, também quando lhe tiram a última factura. */
    if ((!primeiro || mes < primeiro) && agora?.estado !== "fechado") continue;
    const oMes = `${nomeDoMes(mes)} de ${mes.slice(0, 4)}`;
    const deOMes = `o acerto de ${oMes.replace(/^./, (c) => c.toLowerCase())}`;
    const conta = acertoDoMes(casaId, mes, comEla, unidades, contratos);
    if (agora?.estado === "fechado") {
      const ultima = agora.vezes[agora.vezes.length - 1];
      const retrato = (fs: readonly { id: string; inicio: string; fim: string; valor: number }[]) =>
        fs.map((f) => [f.id, f.inicio, f.fim, Math.round(f.valor * 100)].join("|")).sort().join(";");
      /* Só o fornecedor ou o ficheiro mudou: a conta é a mesma, e a base não lhe toca. */
      if (retrato(ultima.faturas) === retrato(conta.faturas.map((x) => x.fatura))) continue;
      const entrou = agora.linhas.some((l) => l.destinos.some((d) => d.entrou));
      const falta = faltaDoMes(casaId, mes, comOsDela, comEla, unidades, contratos);
      if (!entrou) {
        dizer(`Refaz ${deOMes}, de que ainda nada se cobrou: ${conta.excesso > 0
          ? `${euros(conta.excesso)} acima do limite`
          : "fica dentro do limite"}${falta.length > 0 ? `, e ficam dias sem factura, que não entram no acerto (${fraseDaFalta(falta, data).replace(/^Faltam? /, "").replace(/\.$/, "")})` : ""}.`);
        continue;
      }
      const ja = new Map(agora.linhas.map((l) => [l.contratoId, l.excedente]));
      const novos = new Map(conta.partes.map((p) => [p.contratoId, p.excedente]));
      const diferencas = [...new Set([...ja.keys(), ...novos.keys()])]
        .map((id) => ({ id, valor: Math.round(((novos.get(id) ?? 0) - (ja.get(id) ?? 0)) * 100) / 100 }))
        .filter((d) => d.valor !== 0);
      if (diferencas.length === 0) continue;
      const partes = diferencas.map((d) => {
        const { quarto, titulares } = nomes(d.id);
        const quem = [quarto, titulares.join(" e ")].filter(Boolean).join(", ");
        const para = destinoProvavel(d.id, d.valor, contratos, pagamentoDe, hoje);
        const onde = para.destino === "renda" && para.rendaMes ? `na renda de ${nomeDoMes(para.rendaMes).toLowerCase()}`
          : para.destino === "caucao" ? "na caução" : para.destino === "divida" ? "em dívida" : "a devolver";
        return `${quem || "um contrato que já saiu da conta"}: ${d.valor > 0 ? "+" : "−"}${euros(Math.abs(d.valor))}, ${onde}`;
      });
      dizer(`Muda ${deOMes}, que já entrou numa renda ou na caução: lança-se a diferença (${partes.join("; ")}).`, true);
      continue;
    }
    const acabou = diasDoMesCalendario(mes).fim < hoje;
    if (!acabou || !mesComQuemPague(casaId, mes, unidades, contratos)) continue;
    const falta = faltaDoMes(casaId, mes, comOsDela, comEla, unidades, contratos);
    if (falta.length === 0) {
      /* Para onde vai, contrato a contrato, como a base o decide: a renda de quem
         ainda a tem, e a caução ou a dívida de quem já saiu. */
      const destinos = conta.partes.filter((p) => p.excedente > 0)
        .map((p) => destinoProvavel(p.contratoId, p.excedente, contratos, pagamentoDe, hoje).destino);
      const paraOnde = destinos.every((d) => d === "renda") ? "que seguem para as rendas de quem lá morou"
        : destinos.some((d) => d === "renda") ? "que seguem para as rendas de quem lá mora, e para a caução ou a dívida de quem já saiu"
          : "que seguem para a caução ou a dívida de quem lá morou";
      dizer(`Fecha ${deOMes}: ${conta.excesso > 0
        ? `${euros(conta.excesso)} acima do limite, ${paraOnde}`
        : "ficou dentro do limite, e ninguém paga a mais"}.`);
    } else if (depois) {
      dizer(`${oMes} continua por completar: ${fraseDaFalta(falta, data).replace(/^./, (c) => c.toLowerCase())}`);
    }
  }
  return efeitos;
}

/** Os meses do tempo de um contrato que ainda não fecharam ("AAAA-MM"): os que
 *  não estão fechados na base nem são sem acerto, do primeiro mês com facturas
 *  (ou do início do contrato) ao do fim efectivo. Sem facturas nenhumas na casa,
 *  todos. Só a quem paga provisão: os outros não têm acerto. É o que decide se
 *  a liquidação congela alguma coisa (decisão 13). */
export function mesesPorFecharDoContrato(
  c: Pick<Contrato, "inicio" | "fim" | "terminaEm" | "provisaoDeConsumos">,
  meses: readonly Pick<MesDaCasa, "mes" | "estado">[],
  /** O primeiro mês com acerto na app (`Casa.acertoDesde`): os de antes que não
   *  fecharam nunca vão fechar, e não ficam por fechar. */
  acertoDesde?: string,
): string[] {
  if (c.provisaoDeConsumos <= 0) return [];
  const ultimo = fimEfectivo(c).slice(0, 7);
  const primeiroDaCasa = [...meses].map((m) => m.mes).sort()[0];
  const porFechar: string[] = [];
  for (let mes = c.inicio.slice(0, 7); mes <= ultimo; mes = mesSeguinte(mes)) {
    if (primeiroDaCasa && mes < primeiroDaCasa) continue;
    if (acertoDesde && mes < acertoDesde && meses.find((x) => x.mes === mes)?.estado !== "fechado") continue;
    const m = meses.find((x) => x.mes === mes);
    if (!m || (m.estado !== "fechado" && m.estado !== "semAcerto")) porFechar.push(mes);
  }
  return porFechar;
}

/** O que muda ao desligar consumos de uma casa, na folha da casa. Avisa-se e não
 *  se recusa (decidido a 27 de outubro de 2026): a casa pode ter passado o gás
 *  para o nome de quem lá mora. Os meses por fechar que ainda esperam por uma
 *  factura deles deixam de esperar, e fecham sem ela; as que já estão carregadas
 *  continuam a contar no custo dos meses que cobrem. Nada, quando não muda nada
 *  disso. */
export function fraseDeDesligarConsumos(
  desligados: readonly Consumo[],
  meses: readonly Pick<MesDaCasa, "mes" | "estado" | "falta">[],
  faturas: readonly Pick<Fatura, "abrange">[],
): string | null {
  if (desligados.length === 0) return null;
  const esperam = meses
    .filter((m) => m.estado !== "fechado" && m.falta.some((f) => desligados.includes(f.consumo)))
    .map((m) => m.mes)
    .sort();
  const comFaturas = desligados.filter((c) => faturas.some((f) => f.abrange.includes(c)));
  if (esperam.length === 0 && comFaturas.length === 0) return null;
  /* "setembro e outubro de 2026", e o ano em cada um quando mudam de ano. */
  const porAno = new Map<string, string[]>();
  for (const m of esperam) porAno.set(m.slice(0, 4), [...(porAno.get(m.slice(0, 4)) ?? []), nomeDoMes(m).toLowerCase()]);
  const juntar = (partes: readonly string[]) =>
    (partes.length < 2 ? partes.join("") : `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}`);
  const nomes = juntar([...porAno].map(([ano, ms]) => `${juntar(ms)} de ${ano}`));
  const frases: string[] = [];
  if (esperam.length > 0) {
    frases.push(`${nomes.charAt(0).toUpperCase()}${nomes.slice(1)} ${esperam.length === 1 ? "deixa" : "deixam"} de esperar `
      + `pela factura ${deQue(desligados)} para fechar: se ainda vier uma desse tempo, carregue-a antes de desligar.`);
  }
  if (comFaturas.length > 0) {
    frases.push(`As facturas ${deQue(comFaturas)} já carregadas continuam a contar no custo dos meses que cobrem, e `
      + `carregar outra volta a ligar ${comFaturas.length === 1 ? "esse consumo" : "esses consumos"}.`);
  }
  return frases.join(" ");
}
