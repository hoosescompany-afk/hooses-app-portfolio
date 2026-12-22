import { chegouAVigorar, dadosDePagamento, vencimentoDe } from "../dados/seed";
import type { Contrato, LancamentoDoContrato, ParcelaDaCaucao, TipoDaParcela } from "../dados/seed";
import { data } from "../lib/formato";

/** As contas da caução de um contrato liquidado (caderno
 *  `docs/cadernos/2026-10-12-terminar-e-renovar.md`, secção 4): o que se
 *  retém, o que fica em dívida, o valor congelado e o acerto dele, o que se
 *  devolve e o que ainda falta devolver. **Só se guardam factos** — as
 *  parcelas, o congelado, o acerto e as devoluções —; isto conta-se de cada
 *  vez, em cêntimos inteiros, sem React e sem a loja.
 *
 *  A ordem manda: a caução cobre as parcelas pela ordem em que estão, e o que
 *  sobra fica congelado; o que as parcelas pedem para lá da caução fica em
 *  dívida (10.5 do regulamento de quarto, 15.4 da casa inteira), e paga-se à
 *  parte. A proposta põe as rendas à cabeça, que são o que a caução cobre
 *  primeiro. */

const cent = (v: number) => Math.round(v * 100);
const emEuros = (c: number) => c / 100;

/** As parcelas que contam como renda e entram na base da comissão: as rendas
 *  abatidas, as do pré-aviso em falta e a cláusula penal. As outras — danos,
 *  limpeza, consumos, encargos — são receita sem comissão (decisão 7). */
export const PARCELAS_DE_RENDA: ReadonlySet<TipoDaParcela> = new Set<TipoDaParcela>(["renda", "preaviso", "penal"]);

export type ParcelaCoberta = { parcela: ParcelaDaCaucao; coberto: number };

export type ContasDaCaucao = {
  caucao: number;
  /** O que as parcelas pedem, somadas. */
  pedido: number;
  /** O que a caução cobre das parcelas. */
  retido: number;
  /** O que as parcelas pedem para lá da caução: fica em dívida. */
  emDivida: number;
  /** O que ficou congelado, nunca mais do que sobrou depois das parcelas. */
  congelado: number;
  /** Se o valor congelado ainda está à espera dos consumos: não se devolveu o
   *  resto dele (`AcertoDoCongelado.liberta`). */
  congeladoPorAcertar: boolean;
  /** O excedente líquido dos acertos feitos (a menos, quando negativo). */
  excedenteDosAcertos: number;
  /** Do excedente dos acertos, o que o congelado cobre (retido). */
  excedenteCoberto: number;
  /** O que os acertos deixaram para lá do congelado: é dívida de consumos do
   *  contrato (`dividaForaDasRendas`), e não da saída. */
  consumosAcimaDoCongelado: number;
  /** O que se devolveu para lá do que, com os acertos de agora, havia a devolver
   *  (um acerto a menos devolvido, e depois um a mais): dívida de consumos, como
   *  a base a conta (`privado.divida_de_consumos`). */
  consumosDevolvidosAMais: number;
  /** O que se devolve, com o que já se sabe: o resto da caução depois das
   *  parcelas e do congelado; devolvido o resto do congelado, o que sobrou dele;
   *  e o que os acertos deram a menos. */
  aDevolver: number;
  /** O que a liquidação deixa devolver, sem contar o que se devolveu a mais
   *  (`privado.a_devolver_da_liquidacao`): é contra ele que a base recusa
   *  desfazer um acerto de que uma devolução depende. */
  aDevolverPelaLiquidacao: number;
  devolvido: number;
  /** O que ainda falta devolver; nunca negativo. */
  falta: number;
  /** Do que as parcelas deixam em dívida, o que não é renda de um mês: os danos,
   *  a cláusula penal, o pré-aviso, a limpeza, os consumos da parcela. As rendas
   *  de um mês acertam-se nos pagamentos (`rendasNaLiquidacao`); isto paga-se à
   *  parte, por registos (`Contrato.dividasPagas`, origem "saida"). */
  dividaForaDasRendas: number;
  /** O que já se pagou dela. */
  dividaPaga: number;
  /** O que falta pagar dela; nunca negativo. */
  dividaPorPagar: number;
  /** Tudo acertado: o resto do congelado devolvido (ou nenhum), devolvido o que
   *  havia a devolver, e paga a dívida da saída. A dívida de consumos é do
   *  contrato, e não fecha a caução. */
  fechada: boolean;
  /** O dia em que ficou fechada: o último da liquidação, dos acertos, dos
   *  pagamentos da dívida da saída e das devoluções. */
  fechadaEm?: string;
  /** Cada parcela com o que a caução cobre dela, pela ordem. */
  cobertas: ParcelaCoberta[];
  /** As parcelas que não são renda de um mês, com o que a caução não cobriu
   *  delas: a dívida da saída, parte a parte, para entrar nas receitas quando se
   *  paga. */
  porCobrir: { parcela: ParcelaDaCaucao; valor: number }[];
};

/** As contas da caução de um contrato liquidado; `null` sem liquidação. São as
 *  da base (`privado.contas_da_liquidacao`).
 *
 *  **O que se devolve para lá do que havia a devolver** tira-se do que se
 *  retinha, do fim da ordem para o princípio — primeiro o congelado (ou, depois
 *  de devolvido o resto dele, o excedente que ele cobria), depois as parcelas,
 *  da última para a primeira —: o dinheiro que voltou ao inquilino deixa de
 *  contar como receita, e uma renda que deixe de estar coberta volta a dever-se.
 *  O que fica em dívida não muda: é o que as parcelas pediam para lá da caução. */
export function contasDaCaucao(
  c: Pick<Contrato, "caucao" | "liquidacao" | "devolucoes" | "dividasPagas">,
): ContasDaCaucao | null {
  const l = c.liquidacao;
  if (!l) return null;
  const caucao = cent(c.caucao);
  let resta = caucao;
  const iniciais = l.parcelas.map((parcela) => {
    const coberto = Math.min(resta, cent(parcela.valor));
    resta -= coberto;
    return { parcela, coberto };
  });
  const pedido = l.parcelas.reduce((s, p) => s + cent(p.valor), 0);
  const congeladoDaLiquidacao = Math.min(cent(l.congelado), resta);
  const excedente = l.acertos.reduce((s, a) => s + cent(a.excedente), 0);
  const liberta = l.acertos.some((a) => a.liberta);
  const excedenteDoAcerto = Math.min(Math.max(excedente, 0), congeladoDaLiquidacao);
  const emDivida = Math.max(0, pedido - caucao);
  const aDevolverSemMais = resta - congeladoDaLiquidacao
    + (liberta ? congeladoDaLiquidacao - excedenteDoAcerto : 0) + Math.max(-excedente, 0);
  const devolvido = (c.devolucoes ?? []).reduce((s, d) => s + cent(d.valor), 0);

  /* O que se devolveu a mais, tirado do fim para o princípio: o congelado que
     ainda não se reteve, o excedente que ele cobria, e as parcelas. */
  let aMais = Math.max(0, devolvido - aDevolverSemMais);
  const devolvidoAMais = aMais;
  let congelado = congeladoDaLiquidacao;
  let excedenteCoberto = excedenteDoAcerto;
  if (!liberta) {
    const tirado = Math.min(aMais, congelado - excedenteCoberto);
    congelado -= tirado;
    aMais -= tirado;
  }
  {
    const tirado = Math.min(aMais, excedenteCoberto);
    excedenteCoberto -= tirado;
    if (!liberta) congelado -= tirado;
    aMais -= tirado;
  }
  const cobertasEmCentimos = iniciais.map((x) => ({ ...x }));
  for (let i = cobertasEmCentimos.length - 1; i >= 0 && aMais > 0; i -= 1) {
    const tirado = Math.min(aMais, cobertasEmCentimos[i].coberto);
    cobertasEmCentimos[i].coberto -= tirado;
    aMais -= tirado;
  }
  const retido = cobertasEmCentimos.reduce((s, x) => s + x.coberto, 0);
  const congeladoPorAcertar = congelado > 0 && !liberta;
  const aDevolver = aDevolverSemMais + (devolvidoAMais - aMais);
  const falta = Math.max(0, aDevolver - devolvido);

  /* A dívida das rendas de um mês acerta-se nos pagamentos; a outra fica aqui.
     Conta-se pela cobertura da liquidação, antes do que se devolveu a mais,
     como o `emDivida`. */
  const dividaDasRendas = iniciais.reduce(
    (s, { parcela, coberto }) => s + (parcela.tipo === "renda" && parcela.mes ? cent(parcela.valor) - coberto : 0),
    0,
  );
  const dividaForaDasRendas = Math.max(0, emDivida - dividaDasRendas);
  const pagos = (c.dividasPagas ?? []).filter((d) => d.origem === "saida");
  const dividaPaga = pagos.reduce((s, d) => s + cent(d.valor), 0);
  const dividaPorPagar = Math.max(0, dividaForaDasRendas - dividaPaga);
  const fechada = !congeladoPorAcertar && falta === 0 && dividaPorPagar === 0;
  const dias = [
    l.liquidadaEm, ...l.acertos.map((a) => a.em), ...pagos.map((d) => d.data),
    ...(c.devolucoes ?? []).map((d) => d.data),
  ]
    .filter((d): d is string => Boolean(d))
    .sort();
  return {
    caucao: emEuros(caucao),
    pedido: emEuros(pedido),
    retido: emEuros(retido),
    emDivida: emEuros(emDivida),
    congelado: emEuros(congelado),
    congeladoPorAcertar,
    excedenteDosAcertos: emEuros(excedente),
    excedenteCoberto: emEuros(excedenteCoberto),
    consumosAcimaDoCongelado: emEuros(Math.max(0, excedente - congeladoDaLiquidacao)),
    consumosDevolvidosAMais: emEuros(Math.max(0, devolvido
      - (resta - Math.min(Math.max(excedente, 0), congeladoDaLiquidacao) + Math.max(-excedente, 0)))),
    aDevolver: emEuros(aDevolver),
    aDevolverPelaLiquidacao: emEuros(aDevolverSemMais),
    devolvido: emEuros(devolvido),
    falta: emEuros(falta),
    dividaForaDasRendas: emEuros(dividaForaDasRendas),
    dividaPaga: emEuros(dividaPaga),
    dividaPorPagar: emEuros(dividaPorPagar),
    fechada,
    ...(fechada ? { fechadaEm: dias[dias.length - 1] } : {}),
    cobertas: cobertasEmCentimos.map(({ parcela, coberto }) => ({ parcela, coberto: emEuros(coberto) })),
    porCobrir: iniciais
      .filter(({ parcela, coberto }) => !(parcela.tipo === "renda" && parcela.mes) && cent(parcela.valor) > coberto)
      .map(({ parcela, coberto }) => ({ parcela, valor: emEuros(cent(parcela.valor) - coberto) })),
  };
}

/** Os consumos que esperam pela caução de um contrato (decisão 13): os
 *  lançamentos com destino caução nela, ainda fora da liquidação e dos acertos.
 *  Entram na liquidação, numa parcela que a base escreve, ou no acerto seguinte
 *  do valor congelado. `meses` são os dos lançamentos ("AAAA-MM"), por ordem. */
export function consumosPorAcertar(c: Pick<Contrato, "id" | "consumos">): {
  valor: number; meses: string[]; lancamentos: LancamentoDoContrato[];
} {
  const lancamentos = (c.consumos ?? []).filter((x) => x.destino === "caucao" && x.caucaoContratoId === c.id
    && !x.naLiquidacao && x.noAcerto === undefined);
  return {
    valor: emEuros(lancamentos.reduce((s, x) => s + cent(x.lancado), 0)),
    meses: [...new Set(lancamentos.map((x) => x.mes))].sort(),
    lancamentos,
  };
}

/** A dívida de consumos de um contrato (caderno das contas do excedente,
 *  decisão 14): o excedente que não coube numa renda nem na caução (os
 *  lançamentos com destino dívida, e a menos os que vão a devolver), mais o que
 *  os acertos do valor congelado deixaram para lá dele, menos o que se pagou (ou
 *  devolveu). É do contrato, com ou sem caução. `saldo` positivo está por pagar;
 *  negativo, por devolver. `desde` é o dia mais antigo de onde vem. */
export type DividaDeConsumos = { devido: number; pago: number; saldo: number; desde?: string };

export function dividaDeConsumos(
  c: Pick<Contrato, "caucao" | "liquidacao" | "devolucoes" | "dividasPagas" | "consumos">,
): DividaDeConsumos {
  const lancamentos = (c.consumos ?? []).filter((x) => x.destino === "divida" || x.destino === "devolver");
  const contas = contasDaCaucao(c);
  const doCongelado = contas ? cent(contas.consumosAcimaDoCongelado) + cent(contas.consumosDevolvidosAMais) : 0;
  const devido = lancamentos.reduce((s, x) => s + cent(x.lancado), 0) + doCongelado;
  const pago = (c.dividasPagas ?? []).filter((d) => d.origem === "consumos").reduce((s, d) => s + cent(d.valor), 0);
  const dias = [
    ...lancamentos.map((x) => x.em),
    ...(doCongelado > 0 && c.liquidacao ? c.liquidacao.acertos.map((a) => a.em) : []),
  ].sort();
  return {
    devido: emEuros(devido), pago: emEuros(pago), saldo: emEuros(devido - pago), ...(dias[0] ? { desde: dias[0] } : {}),
  };
}

/** O que se acerta entre a diferença a devolver dos consumos e a dívida da saída
 *  por pagar do mesmo contrato (`acertar_as_dividas`): o menor dos dois, quando
 *  há os dois. Devolver de um lado e cobrar do outro era mexer dinheiro à toa. */
export function acertoDasDividas(
  c: Pick<Contrato, "caucao" | "liquidacao" | "devolucoes" | "dividasPagas" | "consumos">,
): { valor: number; saida: number; consumos: number } | null {
  const saida = cent(contasDaCaucao(c)?.dividaPorPagar ?? 0);
  const consumos = -cent(dividaDeConsumos(c).saldo);
  if (saida <= 0 || consumos <= 0) return null;
  return { valor: emEuros(Math.min(saida, consumos)), saida: emEuros(saida), consumos: emEuros(consumos) };
}

/** O que o contrato deve fora das rendas e ainda não se pagou: a dívida da saída
 *  (o que a liquidação deixou para lá da caução) e a de consumos. Zero sem nada.
 *  Põe o contrato "Em atraso", como uma renda vencida (`chaveDoEstadoDoContrato`). */
export const dividaDaSaidaPorPagar = (
  c: Pick<Contrato, "caucao" | "liquidacao" | "devolucoes" | "dividasPagas" | "consumos" | "caso">,
) => (c.caso?.encerradoEm
  ? 0
  : emEuros(cent(contasDaCaucao(c)?.dividaPorPagar ?? 0)
    /* Acertada a caução sem os consumos, os que fecharem depois também não se cobram. */
    + (c.caso?.semConsumos ? 0 : Math.max(0, cent(dividaDeConsumos(c).saldo)))));

/** De onde vem o que o contrato deve fora das rendas, por palavras: "da saída",
 *  "de consumos", ou "fora das rendas" quando são as duas. */
export function deOndeVemADivida(c: Pick<Contrato, "caucao" | "liquidacao" | "devolucoes" | "dividasPagas" | "consumos">): string {
  const saida = cent(contasDaCaucao(c)?.dividaPorPagar ?? 0) > 0;
  const consumos = cent(dividaDeConsumos(c).saldo) > 0;
  return saida && consumos ? "fora das rendas" : consumos ? "de consumos" : "da saída";
}

/** O dia em que nasceu a dívida fora das rendas por pagar: o da liquidação,
 *  quando as parcelas passam a caução; o do primeiro mês ou acerto que a deixou,
 *  quando é de consumos. `undefined` sem dívida por pagar. */
export function diaDaDividaDaSaida(
  c: Pick<Contrato, "caucao" | "liquidacao" | "devolucoes" | "dividasPagas" | "consumos">,
): string | undefined {
  const contas = contasDaCaucao(c);
  const consumos = dividaDeConsumos(c);
  const dias = [
    contas && c.liquidacao && contas.dividaPorPagar > 0 ? c.liquidacao.liquidadaEm : undefined,
    consumos.saldo > 0 ? consumos.desde : undefined,
  ].filter((d): d is string => Boolean(d)).sort();
  return dias[0];
}

/** Uma renda de um mês posta na liquidação: o dia dela, o que a parcela pede
 *  e o que a caução cobre. */
export type RendaNaLiquidacao = { em: string; valor: number; coberto: number };

/** As rendas de um mês que a liquidação pôs na caução, pelo mês ("AAAA-MM").
 *  É o que a regra do dia 8 lê (`pagamentos/regra.ts`): **o mês vale o que a
 *  parcela pede** — a última renda de uma casa inteira proporcional aos dias,
 *  ou o valor que o gestor escreveu —; coberta por inteiro, fica paga com a
 *  caução; coberta em parte, ou nada, deve-se o resto, e a parte coberta conta
 *  como caução retida (`receitasDaLiquidacao`). */
export function rendasNaLiquidacao(c: Pick<Contrato, "caucao" | "liquidacao" | "devolucoes">): Map<string, RendaNaLiquidacao> {
  const contas = contasDaCaucao(c);
  const meses = new Map<string, RendaNaLiquidacao>();
  if (!contas || !c.liquidacao) return meses;
  for (const { parcela, coberto } of contas.cobertas) {
    if (parcela.tipo !== "renda" || !parcela.mes) continue;
    const antes = meses.get(parcela.mes);
    meses.set(parcela.mes, {
      em: c.liquidacao.liquidadaEm,
      valor: emEuros((antes ? cent(antes.valor) : 0) + cent(parcela.valor)),
      coberto: emEuros((antes ? cent(antes.coberto) : 0) + cent(coberto)),
    });
  }
  return meses;
}

/** Os meses que a caução paga por inteiro, cada um com o dia da liquidação:
 *  "Abatido na caução a …". */
export function abatimentosDaCaucao(c: Pick<Contrato, "caucao" | "liquidacao" | "devolucoes">): Map<string, string> {
  const meses = new Map<string, string>();
  for (const [mes, r] of rendasNaLiquidacao(c)) {
    if (cent(r.coberto) === cent(r.valor)) meses.set(mes, r.em);
  }
  return meses;
}

/** O excedente dos consumos que uma parcela de renda leva (caderno das contas do
 *  excedente, decisões 12 e 13): o que a base lançou nessa renda, de qualquer
 *  contrato (o renovado lança na renda da renovação), **só quando a renda já
 *  tinha vencido no dia da liquidação**: aí o acerto entrou nela e faz parte do
 *  que se deve. Numa renda por vencer, a parcela leva só a mensalidade: paga
 *  por inteiro pela caução, a base passa o lançamento para a caução, que o leva
 *  na parcela "Consumos"; paga em parte, o acerto fica na renda e paga-se com o
 *  resto dela (`comARegraDoDia8`). Pode ser negativo (uma diferença a menos). */
export function acertoNaParcela(
  c: Pick<Contrato, "id" | "inicio" | "consumos">, mes: string | undefined, liquidadaEm: string,
): number {
  if (!mes || vencimentoDaRenda(c, mes) > liquidadaEm) return 0;
  return emEuros((c.consumos ?? [])
    .filter((l) => l.destino === "renda" && l.rendaContratoId === c.id && l.rendaMes === mes)
    .reduce((s, l) => s + cent(l.lancado), 0));
}

/** Se algum consumo do contrato, ou de outro numa renda ou na caução dele, já
 *  entrou: numa renda vencida, na liquidação ou num acerto da caução, numa dívida
 *  ou numa devolução (`privado.lancamento_entrou`). É o que impede desfazer uma
 *  importação, que a base recusa com a mesma razão. */
export function consumosJaEntraram(c: Pick<Contrato, "id" | "inicio" | "consumos">, hoje: string): boolean {
  return (c.consumos ?? []).some((l) => {
    if (l.lancado === 0 || !l.destino) return false;
    if (l.destino === "renda") {
      return Boolean(l.rendaMes) && vencimentoDaRenda(l.rendaContratoId === c.id ? c : { inicio: "" }, l.rendaMes!) <= hoje;
    }
    if (l.destino === "caucao") return Boolean(l.naLiquidacao) || l.noAcerto !== undefined;
    return true;
  });
}

/** O dia em que vence a renda de um mês de um contrato: o dia de vencimento, ou o
 *  início quando o primeiro mês começa depois dele (`privado.vencimento_da_renda`). */
export const vencimentoDaRenda = (c: Pick<Contrato, "inicio">, mes: string) => {
  const dia = vencimentoDe(mes, dadosDePagamento.diaDeVencimento);
  return c.inicio > dia ? c.inicio : dia;
};

/** O que a caução cobre de uma parcela, em cêntimos, partido entre o que conta
 *  como renda (com a comissão) e o que não. A cláusula penal e o pré-aviso são
 *  renda por inteiro (decisão 7); numa renda de um mês, só a parte da renda
 *  habitacional na mensalidade do contrato, na proporção — a provisão de
 *  consumos e a taxa de serviços não são renda —, como num mês pago com a
 *  caução por inteiro; o resto não tem comissão. */
export function divisaoDaCobertura(
  parcela: ParcelaDaCaucao,
  coberto: number,
  c: Pick<Contrato, "id" | "inicio" | "rendaHabitacional" | "provisaoDeConsumos" | "taxaDeServicos" | "consumos" | "liquidacao">,
): { comoRenda: number; semComissao: number } {
  const total = cent(coberto);
  if (!PARCELAS_DE_RENDA.has(parcela.tipo)) return { comoRenda: 0, semComissao: total };
  if (parcela.tipo !== "renda" || !parcela.mes) return { comoRenda: total, semComissao: 0 };
  const renda = cent(c.rendaHabitacional);
  /* O excedente dos consumos que a base lançou nessa renda conta na mensalidade
     quando a parcela o leva (caderno das contas do excedente, decisão 15), e não
     tem comissão: sem ele no denominador, parte dele contava como renda. */
  const mensalidade = renda + cent(c.provisaoDeConsumos) + cent(c.taxaDeServicos)
    + cent(acertoNaParcela(c, parcela.mes, c.liquidacao?.liquidadaEm ?? ""));
  const comoRenda = mensalidade > 0 ? Math.round((total * renda) / mensalidade) : total;
  return { comoRenda, semComissao: total - comoRenda };
}

/** O que a liquidação de uma caução dá às contas da casa, com o dia de cada
 *  coisa, e as parcelas de onde vem:
 *    - no dia da liquidação, o que a caução cobre como renda (com comissão: o
 *      pré-aviso, a cláusula penal e a parte da renda habitacional numa renda
 *      coberta só em parte) e o que cobre sem comissão (os danos, a limpeza,
 *      os encargos, os consumos, e a provisão e a taxa dessa renda). As rendas
 *      pagas com a caução por inteiro não entram aqui: contam nos meses delas,
 *      pelos pagamentos;
 *    - no dia de cada acerto do valor congelado, o excedente dos consumos que
 *      o congelado cobriu;
 *    - no dia de cada pagamento da dívida da saída, o que se pagou, partido da
 *      mesma maneira. Antes disso, o que fica em dívida não é receita. */
export type ParteDaReceita = { descricao: string; coberto: number; valor: number };
export type ReceitaDaLiquidacao = {
  data: string;
  valor: number;
  comoRenda: boolean;
  descricao: string;
  partes: ParteDaReceita[];
  /** Se é a dívida da saída, paga à parte, e não o que a caução reteve. */
  dividaPaga: boolean;
};

export function receitasDaLiquidacao(
  c: Pick<
    Contrato, "id" | "inicio" | "caucao" | "liquidacao" | "devolucoes" | "dividasPagas" | "rendaHabitacional"
    | "provisaoDeConsumos" | "taxaDeServicos" | "consumos"
  >,
): ReceitaDaLiquidacao[] {
  const contas = contasDaCaucao(c);
  const l = c.liquidacao;
  if (!contas || !l) return [];
  const abatidos = abatimentosDaCaucao(c);
  const comoRenda: ParteDaReceita[] = [];
  const semComissao: ParteDaReceita[] = [];
  for (const { parcela, coberto } of contas.cobertas) {
    if (cent(coberto) <= 0) continue;
    if (parcela.tipo === "renda" && parcela.mes && abatidos.has(parcela.mes)) continue;
    const coberta = divisaoDaCobertura(parcela, coberto, c);
    const pedida = divisaoDaCobertura(parcela, parcela.valor, c);
    if (coberta.comoRenda > 0) {
      comoRenda.push({ descricao: parcela.descricao, coberto: emEuros(coberta.comoRenda), valor: emEuros(pedida.comoRenda) });
    }
    if (coberta.semComissao > 0) {
      semComissao.push({
        descricao: coberta.comoRenda > 0 ? `${parcela.descricao}, provisão e taxa` : parcela.descricao,
        coberto: emEuros(coberta.semComissao),
        valor: emEuros(pedida.semComissao),
      });
    }
  }
  const linhas: ReceitaDaLiquidacao[] = [];
  const soma = (partes: ParteDaReceita[]) => emEuros(partes.reduce((s, p) => s + cent(p.coberto), 0));
  if (comoRenda.length > 0) {
    linhas.push({ data: l.liquidadaEm, valor: soma(comoRenda), comoRenda: true, descricao: "Caução retida como renda", partes: comoRenda, dividaPaga: false });
  }
  if (semComissao.length > 0) {
    linhas.push({ data: l.liquidadaEm, valor: soma(semComissao), comoRenda: false, descricao: "Caução retida", partes: semComissao, dividaPaga: false });
  }
  /* Cada acerto do valor congelado retém do congelado a parte do excedente que
     ele cobre, no dia do acerto: o que o acerto acrescenta ao que já estava
     retido. Um acerto a menos devolve; e o que se devolveu a mais tira-se ao
     total (`excedenteCoberto`). */
  const congeladoDaLiquidacao = Math.min(cent(l.congelado), Math.max(0, cent(c.caucao) - cent(contas.pedido)));
  let acumulado = 0;
  let retidoAntes = 0;
  let aMenosAntes = 0;
  for (const a of l.acertos) {
    acumulado += cent(a.excedente);
    const retidoAgora = Math.min(Math.min(Math.max(acumulado, 0), congeladoDaLiquidacao), cent(contas.excedenteCoberto));
    /* Um acerto a menos (consumos que as rendas já cobraram a mais) devolve-se
       com a caução: sai das receitas no dia dele, que tinham entrado nos acertos
       de consumos dessas rendas. */
    const aMenosAgora = Math.max(-acumulado, 0);
    const diferenca = (retidoAgora - retidoAntes) - (aMenosAgora - aMenosAntes);
    retidoAntes = retidoAgora;
    aMenosAntes = aMenosAgora;
    if (diferenca === 0) continue;
    const descricao = a.nota?.trim() || (diferenca > 0
      ? "Consumos acima do limite, no acerto do valor congelado"
      : "Consumos a menos, devolvidos com a caução");
    linhas.push({
      data: a.em, valor: emEuros(diferenca), comoRenda: false, descricao: "Caução retida · consumos",
      partes: [{ descricao, coberto: emEuros(diferenca), valor: emEuros(diferenca) }], dividaPaga: false,
    });
  }
  /* A dívida da saída paga, registo a registo: cada pagamento cobre as parcelas
     que a caução não cobriu, pela ordem, e parte-se como elas (como renda, ou
     sem comissão). */
  const porCobrir = contas.porCobrir.map((x) => ({ ...x, falta: cent(x.valor) }));
  for (const d of [...(c.dividasPagas ?? [])].filter((x) => x.origem === "saida").sort((a, b) => a.data.localeCompare(b.data))) {
    let resto = cent(d.valor);
    const pagaComoRenda: ParteDaReceita[] = [];
    const pagaSemComissao: ParteDaReceita[] = [];
    for (const x of porCobrir) {
      if (resto <= 0) break;
      const coberto = Math.min(resto, x.falta);
      if (coberto <= 0) continue;
      x.falta -= coberto;
      resto -= coberto;
      const parte = { descricao: x.parcela.descricao, coberto: emEuros(coberto), valor: x.valor };
      (PARCELAS_DE_RENDA.has(x.parcela.tipo) ? pagaComoRenda : pagaSemComissao).push(parte);
    }
    if (pagaComoRenda.length > 0) {
      linhas.push({
        data: d.data, valor: soma(pagaComoRenda), comoRenda: true, descricao: "Dívida da saída paga, como renda",
        partes: pagaComoRenda, dividaPaga: true,
      });
    }
    if (pagaSemComissao.length > 0) {
      linhas.push({
        data: d.data, valor: soma(pagaSemComissao), comoRenda: false, descricao: "Dívida da saída paga",
        partes: pagaSemComissao, dividaPaga: true,
      });
    }
  }
  return linhas;
}

/** O que a dívida de consumos dá às contas: cada pagamento, no dia dele, sem
 *  comissão (os consumos pagam as contas da casa); e cada devolução, a menos. */
export function receitasDaDividaDeConsumos(c: Pick<Contrato, "dividasPagas">): ReceitaDaLiquidacao[] {
  return [...(c.dividasPagas ?? [])]
    .filter((d) => d.origem === "consumos")
    .sort((a, b) => a.data.localeCompare(b.data))
    .map((d) => {
      const descricao = d.valor > 0 ? "Dívida de consumos paga" : "Consumos pagos a mais, devolvidos";
      return {
        data: d.data, valor: d.valor, comoRenda: false, descricao,
        partes: [{ descricao: d.nota?.trim() || descricao, coberto: d.valor, valor: d.valor }], dividaPaga: true,
      };
    });
}

/** O que a liquidação escreve no `caucaoDevolvida` de sempre, para o estado da
 *  caução, as pendências e as listas o lerem como antes: devolvida quando
 *  fechada, no dia em que fechou, com o que se devolveu; e nada enquanto não
 *  fecha, que a caução continua por devolver. */
export function caucaoDevolvidaDaLiquidacao(
  c: Pick<Contrato, "caucao" | "liquidacao" | "devolucoes" | "dividasPagas">,
): Contrato["caucaoDevolvida"] {
  const contas = contasDaCaucao(c);
  if (!contas?.fechada || !contas.fechadaEm || !c.liquidacao) return undefined;
  /* O dia é o da última devolução, ou o da liquidação quando nada voltou (a
     caução retida por inteiro): "Devolvida a …" diz quando o dinheiro voltou, e
     não o dia do acerto ou da dívida paga, que só fecharam as contas. */
  const devolucoes = (c.devolucoes ?? []).map((d) => d.data).sort();
  /* Sem devoluções, a caução ficou retida por inteiro: na liquidação, ou no
     último acerto, quando foram eles que retiveram o congelado. */
  const acerto = c.liquidacao.acertos.map((a) => a.em).sort().pop();
  const retidaEm = acerto && acerto > c.liquidacao.liquidadaEm ? acerto : c.liquidacao.liquidadaEm;
  const dia = devolucoes[devolucoes.length - 1] ?? retidaEm;
  return { data: dia, valor: contas.devolvido, motivo: `Liquidada a ${data(`${c.liquidacao.liquidadaEm}T12:00`)}` };
}

/** Os contratos com o `caucaoDevolvida` contado da liquidação, nos que a têm.
 *  Nos outros fica o que a base guardou (os do exemplo e os importados). */
export function comACaucaoLiquidada<C extends Contrato>(contratos: readonly C[]): C[] {
  return contratos.map((c) => {
    if (!c.liquidacao) return c;
    const devolvida = caucaoDevolvidaDaLiquidacao(c);
    const { caucaoDevolvida: _antiga, ...sem } = c;
    return (devolvida ? { ...sem, caucaoDevolvida: devolvida } : sem) as C;
  });
}

/* --- A caução que passa na renovação ------------------------------------------------ */

/** O motivo que a base escreve no contrato renovado quando a caução passa para
 *  o que o renova (`assinar_rascunho`). */
export const MOTIVO_DA_CAUCAO_QUE_PASSOU = "Passou para o contrato que o renova.";

/** Se a caução de um contrato passou para o que o renova, ao assinar a
 *  renovação (caderno do terminar e renovar, secção 5): o anterior fica com ela
 *  "devolvida" no dia em que o novo começa, por inteiro, e o novo com ela
 *  recebida nesse dia. Nenhum dinheiro entrou nem saiu: nem uma é receita, nem a
 *  outra devolução. Como o seed já escrevia a do Alberto (ct6a). */
export function caucaoPassouNaRenovacao(
  anterior: Pick<Contrato, "caucao" | "caucaoDevolvida" | "liquidacao">,
  novo: Pick<Contrato, "inicio" | "fim" | "terminaEm" | "renovaDe">,
): boolean {
  /* Uma passagem nunca tem liquidação: a base só passa a caução sem ela. Uma
     caução liquidada e devolvida por inteiro no dia em que a renovação começa
     voltou mesmo ao inquilino. E uma renovação revogada antes de começar não a
     tem: voltou ao anterior, ou passou para a que se assinou a seguir, com o
     mesmo início. */
  const d = anterior.caucaoDevolvida;
  return Boolean(novo.renovaDe && chegouAVigorar(novo) && !anterior.liquidacao && d && d.data === novo.inicio
    && cent(d.valor) === cent(anterior.caucao));
}

/** Se a caução do contrato que se renova passa para a renovação ao assinar
 *  (`privado.passar_caucao_na_renovacao`, que decide pela base com as mesmas
 *  regras): foi recebida, não foi devolvida nem liquidada, o contrato não tem a
 *  cessação registada, e a nova é **a mesma** ("a caução (a mesma)", caderno do
 *  terminar e renovar, secção 5). Com outra, para mais ou para menos, não
 *  passa: o anterior liquida-se como os outros, e a nova regista-se recebida
 *  quando entrar. Passando, a renovação fica com ela recebida no dia em que
 *  começa. */
export const caucaoPassaParaARenovacao = (
  anterior: Pick<Contrato, "caucao" | "caucaoRecebidaEm" | "caucaoDevolvida" | "liquidacao" | "terminaEm">,
  novaCaucao: number,
) => Boolean(anterior.caucao > 0 && anterior.caucaoRecebidaEm && !anterior.caucaoDevolvida && !anterior.liquidacao
  && anterior.terminaEm === undefined && cent(novaCaucao) === cent(anterior.caucao));
