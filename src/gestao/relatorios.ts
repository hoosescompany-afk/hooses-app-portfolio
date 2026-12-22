import type { BlocoDoDocumento, Peca } from "../contratacao/documento";
import type { MesDaCasa as MesDeConsumos } from "./mesesDeConsumos";
import type { Casa, Fatura, Proprietario } from "../dados/seed";
import {
  TAXA_DE_RETENCAO_DAS_RENDAS, TAXA_DE_RETENCAO_ESCRITA, chegouAVigorar, fimEfectivo, moradaComLocalidade, nomeDosConsumos, retidoSobreARenda, totalMensal,
  valorAPagar, valorNoBanco,
} from "../dados/seed";
import { comissaoDaCasa, taxa } from "../comissao/loja";
import type { Comissao } from "../comissao/loja";
import { CATEGORIAS, categoriaDe, eInvestimento, lancamentos } from "../despesas/modelo";
import type { CategoriaDeDespesa, Despesa, DespesaRegular } from "../despesas/modelo";
import { contagem, diaEMes, euros, nomeDoMes, percentagem } from "../lib/formato";
import { despesasDoMes } from "./despesas";
import { caucoesRetidasDe } from "./receitas";
import {
  NO_GRAFICO, aoPeriodo, cabecalhoDoPeriodo, doPeriodo, homologo, mesAoLado, mesesDoPeriodo, noPeriodo, periodoAoLado,
  periodoDoMes, periodoPorFechar, primeiroMes, tituloDoPeriodo, ultimoMes, ultimosPeriodos,
} from "./periodos";
import type { Periodo } from "./periodos";
import type { LinhaDeDespesa } from "./despesas";
import type { LinhaDeContrato, LinhaDeUnidade, VistaDaGestao } from "./dados";
import { origemDoValor, temInvestimento, totalDaAquisicao, valorDaCasa } from "../investimento/modelo";
import type { InvestimentoDaCasa, ValorDaCasa } from "../investimento/modelo";
import {
  emDividaEm, montanteConhecido, nomesDosCreditos, planoDoCredito, prestacaoNoMes, quantosNomes, semAsQuePassaram,
  semOQueFalta, semPlanoPeloQueFalta, terminouAte,
} from "../creditos/modelo";
import type { Credito } from "../creditos/modelo";
import { categoriaDaReceita } from "../receitas/modelo";
import type { ReceitaAvulsa } from "../receitas/modelo";
import { TAXA_DO_IMPOSTO_DO_SELO, impostoDoSelo } from "../contratacao/impostoDoSelo";
import { rotuloDoImpostoSobreRendas } from "../impostos/loja";
import type { Impostos } from "../impostos/loja";

/** Os relatórios da gestão: a conta do senhorio num período — um mês, um
 *  trimestre, um semestre ou um ano —, de uma casa, de um proprietário ou de
 *  todas as casas, com a comparação escolhida (caderno
 *  `docs/cadernos/2026-10-12-relatorios.md`).
 *
 *  **A conta lê-se como uma demonstração de resultados**: as receitas cobradas
 *  das mensalidades desse mês, rubrica a rubrica; as facturas dos consumos do
 *  fecho desse mês e as despesas que o senhorio paga; a comissão de gestão e o
 *  IVA dela; os juros dos créditos e as prestações dos que não têm plano; os
 *  impostos do senhorio, o imposto sobre as rendas e o imposto do selo dos
 *  contratos novos, com o reembolso de quem arrenda quando o contrato o põe a
 *  cargo dele (caderno `2026-10-30-impostos-e-media.md`); e o resultado líquido,
 *  o que fica ao senhorio, já depois dos impostos. Receitas menos custos é o
 *  resultado. O que está em atraso não é um custo: diz-se ao lado, e por
 *  contrato.
 *
 *  **O fluxo de caixa é o da operação**: o resultado menos o capital amortizado
 *  dos créditos e menos o IRS que uma empresa arrendatária reteve na fonte, que
 *  conta nas receitas e no resultado mas não chegou à conta do senhorio (caderno
 *  `2026-11-11-empresa-arrendataria.md`, decisão 6). As obras e o equipamento ficam fora dele, numa linha à parte,
 *  que não soma a nada (decisão 4). **A média por mês** do resultado e do fluxo
 *  conta os meses fechados do período, desde o primeiro com movimento (decisão
 *  5).
 *
 *  **Os créditos lêem-se da lista dos créditos de cada casa**, e nunca das
 *  Despesas (caderno `2026-10-30-creditos.md`, decisão 7): cada prestação parte-se
 *  em juros, custo, e capital amortizado, que sai só do fluxo de caixa; a de um
 *  crédito sem plano conta inteira, como custo. As despesas regulares que
 *  passaram para um crédito escondem-se aqui como nas Despesas
 *  (`semAsQuePassaram`).
 *
 *  **Conta-se de cada vez, e não se guarda**: um pagamento que entra depois
 *  muda o relatório de um mês que já passou, e uma comissão que muda conta
 *  também para trás. Tudo em cêntimos inteiros até ao fim, como as despesas. */

type Vista = Pick<
  VistaDaGestao,
  | "hoje" | "casas" | "linhasDasCasas" | "unidades" | "contratos" | "ocorrencias" | "entidadeGestora"
  | "consumosDaCasa" | "temConsumos" | "proprietarios" | "diaDeVencimento"
>;
/** As despesas e as receitas avulsas, das lojas delas. As receitas são
 *  opcionais: quem conta sem elas conta como antes. */
type Juncao = { despesas: readonly Despesa[]; regulares: readonly DespesaRegular[]; receitas?: readonly ReceitaAvulsa[] };

const cent = (v: number) => Math.round(v * 100);
const somar = (valores: readonly number[]) => valores.reduce((s, v) => s + cent(v), 0) / 100;
const dois = (n: number) => String(n).padStart(2, "0");

export { mesAoLado };

/** "setembro de 2026". */
export const mesPorExtenso = (mes: string) => `${nomeDoMes(mes).toLowerCase()} de ${mes.slice(0, 4)}`;

export { taxa };

/** Um valor com o sinal à vista, com o menos tipográfico: "−286,00 €". O zero
 *  sai sem sinal, mesmo quando é o zero de um custo (o `-0` dos números). */
export function comSinal(v: number): string {
  const c = cent(v);
  if (c === 0) return euros(0);
  return c < 0 ? `−${euros(-c / 100)}` : euros(c / 100);
}

/* --- A conta de um mês ------------------------------------------------------------ */

export type ContaDoMes = {
  mes: string;
  /** O que entrou das mensalidades deste mês, rubrica a rubrica. Os acertos de
   *  consumos a devolver entram a subtrair. */
  receitas: {
    renda: number; provisao: number; taxa: number; acertos: number;
    /** A parte das cauções que se reteve no mês como renda, e entra na base da
     *  comissão: as rendas do pré-aviso em falta, a cláusula penal e a parte
     *  coberta de uma renda que não ficou paga por inteiro, numa caução
     *  liquidada; e a parte retida de uma caução sem liquidação (caderno
     *  `2026-10-12-receitas.md`, ponto 5). */
    caucoes: number;
    /** As receitas avulsas do mês — os reembolsos, o estacionamento… — e a
     *  parte das cauções retida sem comissão: os danos, a limpeza, os encargos e
     *  os consumos do acerto (caderno do terminar e renovar, decisão 7). */
    outras: number;
    total: number;
  };
  /** O que as mensalidades deste mês pediam, pagas ou não. */
  previsto: number;
  /** O que delas ainda não entrou na conta do senhorio: em atraso, ou ainda por
   *  vencer. Num contrato com uma empresa que retém na fonte, sem o retido
   *  (`valorNoBanco`), que vai da empresa para as Finanças e nunca é dívida. */
  porCobrar: number;
  /** O que delas passou do dia de pagamento sem entrar, também sem o retido. */
  emAtraso: number;
  /** As facturas da água, da luz e do gás do fecho deste mês. */
  consumos: number;
  /** As despesas que o senhorio paga, por categoria, só as que têm valor. */
  despesas: { categoria: CategoriaDeDespesa; valor: number }[];
  totalDeDespesas: number;
  /** A comissão de gestão, sobre a renda habitacional cobrada, e o IVA dela. */
  comissao: number;
  iva: number;
  /** Os consumos, as despesas, a comissão, o IVA, os créditos — os juros e as
   *  prestações sem plano — e os impostos, líquidos do reembolso: receitas
   *  menos custos é o resultado. */
  custos: number;
  /** Os juros das prestações dos créditos com plano nesse mês, pelo método
   *  francês: um custo, como manda a boa prática (caderno
   *  `2026-10-30-creditos.md`, decisão 1). */
  juros: number;
  /** As prestações dos créditos sem plano (sem a TAN e o prazo), inteiras: um
   *  custo, com o capital, que sem o plano não se separa dos juros. */
  semPlano: number;
  /** O imposto sobre as rendas (caderno `2026-10-30-impostos-e-media.md`,
   *  decisão 2): a taxa da organização sobre a base da comissão — as rendas
   *  habitacionais cobradas e as cauções retidas como renda —, no mês da renda,
   *  ao cêntimo por casa. */
  impostoSobreRendas: number;
  /** O imposto do selo dos contratos que começaram no mês (decisão 3): 10 % da
   *  renda habitacional de cada um, os importados incluídos e as renovações por
   *  contrato novo; não as por aditamento nem as automáticas, que não fazem
   *  contrato novo. */
  impostoDoSelo: number;
  /** O que quem arrenda reembolsa desse imposto, nos contratos que o põem a
   *  cargo dele, presumido pago na assinatura: positivo, e desce os impostos. */
  reembolsoDoSelo: number;
  /** O resultado líquido: as receitas menos os custos, depois dos impostos. */
  resultado: number;
  /** O IRS que as empresas arrendatárias retiveram na fonte sobre as rendas
   *  cobradas deste mês (`Pagamento.retidoNaFonte`) e entregaram às Finanças por
   *  conta do senhorio (caderno `2026-11-11-empresa-arrendataria.md`, decisão
   *  6). A renda conta bruta nas receitas, e o retido não é custo: é um
   *  pagamento por conta do IRS do senhorio. Uma renda paga com a caução não tem
   *  retenção. */
  retidoNaFonte: number;
  /** A parte do retido na fonte que passa do imposto sobre as rendas que os
   *  custos já contam sobre essas mesmas rendas (decidido pelo Bruno a 13 de
   *  novembro de 2026: "tirar só a diferença"). O imposto estimado dessas rendas
   *  fica pago pelo retido, e o que sobra dele não chegou à conta e só volta no
   *  reembolso do IRS: é isso que sai do fluxo de caixa. Nunca abaixo de zero,
   *  por casa e por mês: um retido abaixo do imposto deixa o resto por pagar, que
   *  os custos já contam. */
  retidoAlemDoImposto: number;
  /** Depois do resultado (caderno `2026-10-12-rentabilidade.md`, ponto 6): o
   *  capital dos créditos que as prestações amortizaram, que não é custo (fica do
   *  senhorio, como património). */
  amortizacao: number;
  /** As obras e o equipamento pagos pelo senhorio, que são investimento: uma
   *  linha à parte, que não soma ao resultado nem ao fluxo (decisão 4). */
  investimento: number;
  /** O fluxo de caixa da operação: o resultado menos o capital amortizado dos
   *  créditos e menos o retido na fonte que passa do imposto sobre essas rendas
   *  (`retidoAlemDoImposto`). O dinheiro da gestão do dia-a-dia que chegou à
   *  conta, sem as obras. */
  saldo: number;
};

/** Os impostos de uma conta, líquidos do reembolso, como mexem nos custos. */
export const impostosDe = (c: ContaDoMes) =>
  (cent(c.impostoSobreRendas) + cent(c.impostoDoSelo) - cent(c.reembolsoDoSelo)) / 100;

/** Várias contas do mesmo período numa só: a de um proprietário, a de todas
 *  as casas, o acumulado do ano. */
function juntarContas(mes: string, contas: readonly ContaDoMes[]): ContaDoMes {
  const de = (ler: (c: ContaDoMes) => number) => somar(contas.map(ler));
  const despesas = CATEGORIAS
    .map((c) => ({ categoria: c.id, valor: somar(contas.flatMap((x) => x.despesas.filter((d) => d.categoria === c.id).map((d) => d.valor))) }))
    .filter((d) => cent(d.valor) !== 0);
  return {
    mes,
    receitas: {
      renda: de((c) => c.receitas.renda),
      provisao: de((c) => c.receitas.provisao),
      taxa: de((c) => c.receitas.taxa),
      acertos: de((c) => c.receitas.acertos),
      caucoes: de((c) => c.receitas.caucoes),
      outras: de((c) => c.receitas.outras),
      total: de((c) => c.receitas.total),
    },
    previsto: de((c) => c.previsto),
    porCobrar: de((c) => c.porCobrar),
    emAtraso: de((c) => c.emAtraso),
    consumos: de((c) => c.consumos),
    despesas,
    totalDeDespesas: de((c) => c.totalDeDespesas),
    comissao: de((c) => c.comissao),
    iva: de((c) => c.iva),
    custos: de((c) => c.custos),
    juros: de((c) => c.juros),
    semPlano: de((c) => c.semPlano),
    impostoSobreRendas: de((c) => c.impostoSobreRendas),
    impostoDoSelo: de((c) => c.impostoDoSelo),
    reembolsoDoSelo: de((c) => c.reembolsoDoSelo),
    resultado: de((c) => c.resultado),
    retidoNaFonte: de((c) => c.retidoNaFonte),
    retidoAlemDoImposto: de((c) => c.retidoAlemDoImposto),
    amortizacao: de((c) => c.amortizacao),
    investimento: de((c) => c.investimento),
    saldo: de((c) => c.saldo),
  };
}

/* --- Uma casa num mês ------------------------------------------------------------- */

/** Como ficou a mensalidade de um contrato num mês:
 *    `paga`        entrou, com o dia;
 *    `porVencer`   ainda não passou o dia de pagamento;
 *    `emAtraso`    passou, e não entrou;
 *    `semRegisto`  passou, e a app não tem a linha desse mês — um contrato
 *                  assinado pelo percurso, que ainda não tem pagamentos. Não se
 *                  diz "em atraso" a um proprietário do que a app não sabe. */
export type EstadoDaRenda = "paga" | "porVencer" | "emAtraso" | "semRegisto";

export type RendaDoMes = {
  contrato: LinhaDeContrato;
  /** O que a mensalidade pedia: a do registo do mês, com o acerto, ou a do
   *  contrato quando não há registo. */
  devido: number;
  /** O que dela entra na conta do senhorio (`valorNoBanco`): o devido menos o
   *  que a empresa retém na fonte, quando retém. */
  noBanco: number;
  /** O que a empresa retém na fonte sobre a renda habitacional desse mês, num
   *  contrato que retém; 0 nos outros e numa renda paga com a caução. */
  retidoNaFonte: number;
  estado: EstadoDaRenda;
  pagaEm?: string;
};

/** Uma receita que não é mensalidade, para as listas do relatório: uma parte
 *  retida de uma caução, ou uma receita avulsa. `comoRenda` diz se entra na
 *  base da comissão, como renda: só as cauções retidas como renda. O `id` é o
 *  da linha das Receitas, onde a ficha dela se abre. */
export type OutraReceita = {
  id: string; tipo: "caucao" | "avulsa"; comoRenda: boolean; data: string; valor: number; descricao: string; legenda: string;
};

export type MesDaCasa = {
  casa: Casa;
  conta: ContaDoMes;
  /** A comissão que vale nesta casa, e se é dela ou da organização. */
  percentagem: number;
  daCasa: boolean;
  /** Os contratos em vigor no mês, pela ordem das unidades. */
  rendas: RendaDoMes[];
  /** As unidades sem contrato nenhum nesse mês. */
  vagas: LinhaDeUnidade[];
  unidades: number;
  /** As facturas que tocam o mês, com o que lhes coube nele, pelos dias. */
  faturas: FaturaNoRelatorio[];
  /** As despesas do senhorio, feitas, da mais recente para trás, sem as obras. */
  despesas: LinhaDeDespesa[];
  /** As obras e o equipamento pagos pelo senhorio nesse mês: investimento. */
  obras: LinhaDeDespesa[];
  /** As prestações dos créditos da casa nesse mês, lidas da lista dos créditos. */
  prestacoes: PrestacaoNoRelatorio[];
  /** Os contratos que começaram nesse mês e pagam o imposto do selo. */
  selos: SeloNoRelatorio[];
  /** As receitas que não são mensalidades: as cauções retidas, com e sem
   *  comissão, e as avulsas. */
  outrasReceitas: OutraReceita[];
  /** O que se gastou na casa e não é do senhorio: o que pagam os inquilinos e
   *  a gestora. Fica de fora da conta, e diz-se. */
  deOutros: number;
  /** A casa paga consumos pela gestão (`temConsumos`), teve contratos no mês, e
   *  o mês ainda não tem as facturas todas (está por fechar). Sem contratos não
   *  há consumos por pagar a esperar; e numa casa que deixou de ter provisão, as
   *  facturas que ficaram contam nos meses delas, mas os meses seguintes não
   *  esperam por nenhuma, que a gestão já não as carrega. */
  semFaturas: boolean;
};

/** O imposto do selo de um contrato novo, no mês em que começou: 10 % da renda
 *  habitacional, e o reembolso de quem arrenda quando o texto do contrato o põe
 *  a cargo dele (`gestao/impostoDoSelo.ts`), ou `null` quando não põe — os
 *  importados, que não dizem quem o paga, e os outros sem a cláusula. */
export type SeloNoRelatorio = { contrato: LinhaDeContrato; mes: string; imposto: number; reembolso: number | null };

/** O que os Relatórios precisam de saber dos impostos: a taxa do imposto sobre
 *  as rendas da organização (`impostos/loja.ts`) e o reembolso do imposto do
 *  selo de cada contrato que o põe a cargo de quem arrenda, pelo id do contrato
 *  (`reembolsosDoSelo`), que a página conta com os rascunhos e os modelos. */
export type ImpostosDoRelatorio = Impostos & { reembolsosDoSelo: ReadonlyMap<string, number> };

/** A prestação de um crédito num mês, como os Relatórios a contam: inteira, e,
 *  com o plano, partida em juros e capital. */
export type PrestacaoNoRelatorio = { credito: Credito; mes: string; dia: string; valor: number; juros?: number; capital?: number };

/** Uma factura que toca o período, com o que lhe coube nele: a conta é a do mês
 *  do calendário (caderno das contas do excedente, decisões 2 e 15), e uma
 *  factura de 6 de julho a 5 de agosto conta cinco dias em agosto. `mes` é o
 *  primeiro mês do período em que conta, para a ficha dela abrir nesse mês.
 *  `fatura` falta quando se apagou depois de o mês fechar. */
export type FaturaNoRelatorio = {
  id: string; inicio: string; fim: string; valor: number; noPeriodo: number; mes: string; fatura?: Fatura;
};

function mesDaCasa(
  vista: Vista,
  casa: Casa,
  mes: string,
  despesasDoMesInteiro: readonly LinhaDeDespesa[],
  /** Os meses de consumos da casa (`mesesDaCasa`), ou `null` quando não há
   *  contas de consumos para ela. */
  mesesDeConsumos: readonly MesDeConsumos[] | null,
  comissao: Comissao,
  /** Os créditos desta casa (`creditos/loja.ts`). */
  creditos: readonly Credito[],
  avulsas: readonly ReceitaAvulsa[],
  impostos: ImpostosDoRelatorio,
): MesDaCasa {
  const vencimento = `${mes}-${dois(vista.diaDeVencimento)}`;
  const ordem = (l: LinhaDeContrato) => vista.unidades.findIndex((u) => u.unidade.id === l.unidade.id);
  /* Os contratos com mensalidade no mês, até ao mês em que acabam de facto: o
     quarto de quem saiu a meio do prazo é uma vaga a partir do mês seguinte, e
     não uma renda em atraso. Um revogado antes de começar não tem nenhum. */
  const emVigor = vista.contratos
    .filter((c) => c.casa.id === casa.id && chegouAVigorar(c.contrato)
      && c.contrato.inicio.slice(0, 7) <= mes && mes <= fimEfectivo(c.contrato).slice(0, 7))
    .sort((a, b) => ordem(a) - ordem(b) || a.contrato.inicio.localeCompare(b.contrato.inicio));

  /* As receitas são brutas, como o recibo: a renda inteira, também a de um
     contrato com uma empresa que retém na fonte. O que falta cobrar e o que está
     em atraso é o que falta entrar na conta (`valorNoBanco`): o retido de uma
     renda por pagar não é dívida. O retido das rendas pagas soma-se à parte, como
     as receitas (caderno `2026-11-11-empresa-arrendataria.md`, decisão 6). */
  let renda = 0, provisao = 0, taxaDeServicos = 0, acertos = 0, previsto = 0, porCobrar = 0, emAtraso = 0, retido = 0;
  /* A renda habitacional das rendas pagas com retenção: a base do imposto que o
     retido já paga. */
  let rendasRetidas = 0;
  const rendas: RendaDoMes[] = emVigor.map((c) => {
    const registo = c.pagamentos.find((p) => p.mes === mes);
    const devido = registo ? valorAPagar(registo) : totalMensal(c.rubricas);
    /* Sem registo, o que a regra do dia 8 poria nele: a renda do contrato, com a
       retenção quando o contrato retém. */
    const retidoNaFonte = registo
      ? registo.retidoNaFonte ?? 0
      : c.contrato.retemNaFonte ? retidoSobreARenda(c.rubricas.rendaHabitacional) : 0;
    const noBanco = registo ? valorNoBanco(registo) : (cent(devido) - cent(retidoNaFonte)) / 100;
    const base = { contrato: c, devido, noBanco, retidoNaFonte };
    previsto += cent(devido);
    if (registo?.data) {
      renda += cent(registo.rendaHabitacional);
      provisao += cent(registo.provisaoDeConsumos);
      taxaDeServicos += cent(registo.taxaDeServicos);
      acertos += cent(registo.acertoDeConsumos ?? 0);
      retido += cent(retidoNaFonte);
      if (cent(retidoNaFonte) !== 0) rendasRetidas += cent(registo.rendaHabitacional);
      return { ...base, estado: "paga", pagaEm: registo.data };
    }
    porCobrar += cent(noBanco);
    if (vista.hoje <= vencimento) return { ...base, estado: "porVencer" };
    emAtraso += cent(noBanco);
    return { ...base, estado: registo ? "emAtraso" : "semRegisto" };
  });

  /* O custo dos consumos é o do mês do calendário, pelos dias de cada factura
     (decisão 15): o que a base guardou ao fechar o mês, ou a conta de agora num
     mês por fechar. O excedente que se recupera dele entra numa renda seguinte,
     na linha "Acertos de consumos". */
  const doMes = mesesDeConsumos?.find((m) => m.mes === mes);
  const consumos = doMes ? cent(doMes.total) : 0;

  const daCasa = despesasDoMesInteiro.filter((l) => l.casa.id === casa.id && !l.lancamento.naoFeita);
  const doSenhorio = daCasa.filter((l) => l.lancamento.quemPaga === "senhorio" && !eInvestimento(l.lancamento.categoria));
  const obras = daCasa.filter((l) => l.lancamento.quemPaga === "senhorio" && eInvestimento(l.lancamento.categoria));
  const investido = cent(somar(obras.map((l) => l.lancamento.valor)));
  /* As prestações dos créditos, da lista e nunca das Despesas, só as que já
     caíram (o dia delas já chegou): com o plano, os juros são custo e o capital
     fica para o fluxo de caixa; sem ele, a prestação inteira é custo. */
  const prestacoes: PrestacaoNoRelatorio[] = creditos.flatMap((c) => {
    const p = prestacaoNoMes(c, mes, vista.hoje);
    if (!p) return [];
    return [{
      credito: c, mes, dia: p.dia, valor: p.valor,
      ...(p.juros !== undefined && p.capital !== undefined ? { juros: p.juros, capital: p.capital } : {}),
    }];
  });
  const juros = cent(somar(prestacoes.map((p) => p.juros ?? 0)));
  const amortizacao = cent(somar(prestacoes.map((p) => p.capital ?? 0)));
  const semPlano = cent(somar(prestacoes.filter((p) => p.juros === undefined).map((p) => p.valor)));
  const porCategoria = CATEGORIAS
    .map((c) => ({ categoria: c.id, valor: somar(doSenhorio.filter((l) => l.lancamento.categoria === c.id).map((l) => l.lancamento.valor)) }))
    .filter((d) => cent(d.valor) !== 0);
  const totalDeDespesas = cent(somar(doSenhorio.map((l) => l.lancamento.valor)));

  /* As cauções retidas neste mês, as mesmas linhas das Receitas
     (`caucoesRetidasDe`), e as receitas avulsas. As retidas como renda — as do
     pré-aviso, a cláusula penal, a parte de uma renda, e a retida de uma caução
     sem liquidação — entram na base da comissão; as outras retidas (danos,
     limpeza, encargos, consumos) e as avulsas não. */
  const outrasReceitas: OutraReceita[] = [
    ...vista.contratos
      .filter((c) => c.casa.id === casa.id)
      .flatMap((c) => caucoesRetidasDe(c.contrato)
        .filter((r) => r.data.slice(0, 7) === mes)
        .map((r): OutraReceita => ({
          id: r.id, tipo: "caucao", comoRenda: r.comoRenda, data: r.data, valor: r.valor,
          descricao: `${r.descricao} · ${c.unidade.tipo === "casa" ? "Casa inteira" : c.unidade.nome}`,
          legenda: [c.titulares.map((x) => x.nome).join(" e "), r.motivo].filter(Boolean).join(" · "),
        }))),
    ...avulsas
      .filter((r) => r.casaId === casa.id && r.data.slice(0, 7) === mes)
      .map((r): OutraReceita => ({
        id: r.id, tipo: "avulsa", comoRenda: false, data: r.data, valor: r.valor, descricao: r.descricao,
        legenda: categoriaDaReceita(r.categoria).nome,
      })),
  ];
  const caucoes = cent(somar(outrasReceitas.filter((o) => o.comoRenda).map((o) => o.valor)));
  const outras = cent(somar(outrasReceitas.filter((o) => !o.comoRenda).map((o) => o.valor)));

  const { percentagem, daCasa: propria } = comissaoDaCasa(comissao, casa.id, casa.proprietarios);
  const valorDaComissao = Math.round(((renda + caucoes) * percentagem) / 100);
  const iva = Math.round((valorDaComissao * comissao.iva) / 100);

  /* Os impostos do senhorio (caderno `2026-10-30-impostos-e-media.md`). O
     imposto sobre as rendas tem a base da comissão: o que se declara como renda,
     sem a provisão nem a taxa de serviços, que pagam as contas da casa. O do
     selo conta no mês em que cada contrato novo começa, depois de ter começado
     (até hoje) e só num que chegou a vigorar; uma renovação registada na ficha
     (por aditamento, ou a automática, que também guarda o dia em `aditamentoEm`)
     não faz contrato novo. */
  const impostoSobreRendas = Math.round(((renda + caucoes) * impostos.sobreRendas) / 100);
  const selos: SeloNoRelatorio[] = vista.contratos
    .filter((c) => c.casa.id === casa.id && chegouAVigorar(c.contrato) && c.contrato.aditamentoEm === undefined
      && c.contrato.inicio.slice(0, 7) === mes && c.contrato.inicio <= vista.hoje)
    .sort((a, b) => a.contrato.inicio.localeCompare(b.contrato.inicio) || ordem(a) - ordem(b))
    .map((c) => ({
      contrato: c, mes, imposto: impostoDoSelo(c.rubricas.rendaHabitacional), reembolso: impostos.reembolsosDoSelo.get(c.contrato.id) ?? null,
    }));
  const doSelo = cent(somar(selos.map((x) => x.imposto)));
  const reembolsoDoSelo = cent(somar(selos.map((x) => x.reembolso ?? 0)));

  const receitas = renda + provisao + taxaDeServicos + acertos + caucoes + outras;
  const custos = consumos + totalDeDespesas + valorDaComissao + iva + juros + semPlano + impostoSobreRendas + doSelo - reembolsoDoSelo;
  /* O retido paga o imposto estimado das rendas sobre que se reteve, que os
     custos já contam; só o que passa dele sai do fluxo de caixa. */
  const retidoAlemDoImposto = Math.max(0, retido - Math.round((rendasRetidas * impostos.sobreRendas) / 100));

  return {
    casa,
    conta: {
      mes,
      receitas: {
        renda: renda / 100, provisao: provisao / 100, taxa: taxaDeServicos / 100, acertos: acertos / 100,
        caucoes: caucoes / 100, outras: outras / 100, total: receitas / 100,
      },
      previsto: previsto / 100,
      porCobrar: porCobrar / 100,
      emAtraso: emAtraso / 100,
      consumos: consumos / 100,
      despesas: porCategoria,
      totalDeDespesas: totalDeDespesas / 100,
      comissao: valorDaComissao / 100,
      iva: iva / 100,
      custos: custos / 100,
      juros: juros / 100,
      semPlano: semPlano / 100,
      impostoSobreRendas: impostoSobreRendas / 100,
      impostoDoSelo: doSelo / 100,
      reembolsoDoSelo: reembolsoDoSelo / 100,
      resultado: (receitas - custos) / 100,
      retidoNaFonte: retido / 100,
      retidoAlemDoImposto: retidoAlemDoImposto / 100,
      amortizacao: amortizacao / 100,
      investimento: investido / 100,
      saldo: (receitas - custos - amortizacao - retidoAlemDoImposto) / 100,
    },
    percentagem,
    daCasa: propria,
    rendas,
    vagas: vista.unidades.filter((u) => u.casa.id === casa.id && !emVigor.some((c) => c.unidade.id === u.unidade.id)),
    unidades: vista.unidades.filter((u) => u.casa.id === casa.id).length,
    faturas: (doMes?.faturas ?? []).map((f) => ({
      id: f.id, inicio: f.inicio, fim: f.fim, valor: f.valor, noPeriodo: f.noMes, mes, ...(f.fatura ? { fatura: f.fatura } : {}),
    })),
    despesas: doSenhorio,
    obras,
    prestacoes,
    selos,
    outrasReceitas,
    deOutros: somar(daCasa.filter((l) => l.lancamento.quemPaga !== "senhorio").map((l) => l.lancamento.valor)),
    semFaturas: vista.temConsumos(casa.id) && mesesDeConsumos !== null && mes <= vista.hoje.slice(0, 7) && rendas.length > 0
      && (!doMes || doMes.estado === "provisorio" || Boolean(doMes.antesDoAcerto && doMes.falta.length > 0)),
  };
}

/* --- O relatório ------------------------------------------------------------------ */

/** De quem é o relatório: todas as casas, uma casa, ou as de um proprietário. */
export type Ambito = { tipo: "todas" } | { tipo: "casa"; id: string } | { tipo: "proprietario"; id: string };

/** Com que se compara: o período anterior (agosto face a setembro) ou o mesmo
 *  do ano anterior (setembro de 2025). */
export type ModoDeComparar = "anterior" | "homologo";

/** As mensalidades de um contrato no período, mês a mês, e o que pediam. */
export type RendaNoPeriodo = {
  contrato: LinhaDeContrato; meses: RendaDoMes[]; devido: number;
  /** O que a empresa reteve na fonte nas mensalidades pagas, somado (o de um
   *  mês por pagar não conta: ainda não houve retenção). */
  retidoNaFonte: number;
};

/** Uma casa num período: as contas dos meses somadas, as rendas contrato a
 *  contrato, as unidades vagas o período inteiro, e as facturas, as despesas e
 *  as obras de todos os meses. */
export type CasaNoPeriodo = {
  casa: Casa;
  conta: ContaDoMes;
  percentagem: number;
  daCasa: boolean;
  rendas: RendaNoPeriodo[];
  /** As unidades que não tiveram contrato em mês nenhum do período. */
  vagas: LinhaDeUnidade[];
  unidades: number;
  /** Os meses de unidade com contrato, sobre os possíveis: 0,8 é 80 %. */
  ocupacao: number | null;
  faturas: FaturaNoRelatorio[];
  despesas: LinhaDeDespesa[];
  obras: LinhaDeDespesa[];
  /** Os créditos que tiveram prestações no período, cada um uma vez, com elas
   *  somadas. */
  creditos: CreditoNoPeriodo[];
  /** Os contratos novos do período, com o imposto do selo de cada um. */
  selos: SeloNoRelatorio[];
  outrasReceitas: OutraReceita[];
  deOutros: number;
  /** Os meses ("AAAA-MM") em que a casa pagava consumos, tinha contratos e o
   *  mês ainda não tem as facturas todas. */
  mesesSemFaturas: string[];
};

/** As prestações de um crédito num período, somadas: quantas, o total, e os
 *  juros e o capital quando o crédito tem plano. `ultima` é a última prestação
 *  do período, para a ficha dela abrir no mês dela. */
export type CreditoNoPeriodo = {
  credito: Credito; vezes: number; total: number; juros: number; capital: number; comPlano: boolean; ultima: PrestacaoNoRelatorio;
};

/** As prestações dos meses de um período, juntas por crédito, pela ordem do
 *  nome. */
function creditosDoPeriodo(prestacoes: readonly PrestacaoNoRelatorio[]): CreditoNoPeriodo[] {
  const porId = new Map<string, CreditoNoPeriodo>();
  for (const p of prestacoes) {
    const antes = porId.get(p.credito.id);
    porId.set(p.credito.id, antes
      ? {
        ...antes, vezes: antes.vezes + 1, total: somar([antes.total, p.valor]), juros: somar([antes.juros, p.juros ?? 0]),
        capital: somar([antes.capital, p.capital ?? 0]), comPlano: antes.comPlano && p.juros !== undefined,
        ultima: p.dia > antes.ultima.dia ? p : antes.ultima,
      }
      : { credito: p.credito, vezes: 1, total: p.valor, juros: p.juros ?? 0, capital: p.capital ?? 0, comPlano: p.juros !== undefined, ultima: p });
  }
  return [...porId.values()].sort((a, b) => a.credito.nome.localeCompare(b.credito.nome, "pt-PT"));
}

const maisRecentePrimeiro = (a: LinhaDeDespesa, b: LinhaDeDespesa) =>
  b.lancamento.data.localeCompare(a.lancamento.data) || a.lancamento.descricao.localeCompare(b.lancamento.descricao);

/** As facturas dos meses de um período, cada uma uma vez, com o que lhe coube em
 *  todos eles somado; pela ordem do início. */
function faturasDoPeriodo(faturas: readonly FaturaNoRelatorio[]): FaturaNoRelatorio[] {
  const porId = new Map<string, FaturaNoRelatorio>();
  for (const f of faturas) {
    const antes = porId.get(f.id);
    porId.set(f.id, antes ? { ...antes, noPeriodo: somar([antes.noPeriodo, f.noPeriodo]) } : f);
  }
  return [...porId.values()].sort((a, b) => a.inicio.localeCompare(b.inicio) || a.id.localeCompare(b.id));
}

/** Os meses de uma casa, juntos num período. */
function casaNoPeriodo(meses: readonly MesDaCasa[]): CasaNoPeriodo {
  const ultimo = meses[meses.length - 1];
  const porContrato = new Map<string, RendaNoPeriodo>();
  for (const m of meses) {
    for (const r of m.rendas) {
      const id = r.contrato.contrato.id;
      const atual = porContrato.get(id) ?? { contrato: r.contrato, meses: [], devido: 0, retidoNaFonte: 0 };
      atual.meses.push(r);
      atual.devido = Math.round((atual.devido + r.devido) * 100) / 100;
      /* Só o retido dos meses pagos, como na conta: um mês que a empresa ainda
         não pagou não teve retenção. */
      if (r.estado === "paga") atual.retidoNaFonte = Math.round((atual.retidoNaFonte + r.retidoNaFonte) * 100) / 100;
      porContrato.set(id, atual);
    }
  }
  const comContrato = new Set(meses.flatMap((m) => m.rendas.map((r) => r.contrato.unidade.id)));
  const possiveis = meses.reduce((s, m) => s + m.unidades, 0);
  const ocupadas = meses.reduce((s, m) => s + m.unidades - m.vagas.length, 0);
  return {
    casa: ultimo.casa,
    conta: juntarContas(ultimo.conta.mes, meses.map((m) => m.conta)),
    percentagem: ultimo.percentagem,
    daCasa: ultimo.daCasa,
    rendas: [...porContrato.values()].sort((a, b) =>
      a.contrato.unidade.nome.localeCompare(b.contrato.unidade.nome, "pt-PT", { numeric: true })
      || a.contrato.contrato.inicio.localeCompare(b.contrato.contrato.inicio)),
    vagas: ultimo.vagas.filter((v) => !comContrato.has(v.unidade.id)),
    unidades: ultimo.unidades,
    ocupacao: possiveis > 0 ? ocupadas / possiveis : null,
    faturas: faturasDoPeriodo(meses.flatMap((m) => m.faturas)),
    despesas: meses.flatMap((m) => m.despesas).sort(maisRecentePrimeiro),
    obras: meses.flatMap((m) => m.obras).sort(maisRecentePrimeiro),
    creditos: creditosDoPeriodo(meses.flatMap((m) => m.prestacoes)),
    selos: meses.flatMap((m) => m.selos),
    outrasReceitas: meses.flatMap((m) => m.outrasReceitas).sort((a, b) => b.data.localeCompare(a.data)),
    deOutros: somar(meses.map((m) => m.deOutros)),
    mesesSemFaturas: meses.filter((m) => m.semFaturas).map((m) => m.conta.mes),
  };
}

export type Relatorio = {
  ambito: Ambito;
  /** O dia a que as contas se referem ("AAAA-MM-DD"): o mês dele é o primeiro
   *  que não está fechado. */
  hoje: string;
  /** "Barreiro T4", "Carla Mendes", "Todas as casas". */
  nome: string;
  periodo: Periodo;
  /** Cada casa do âmbito no período, pela ordem das casas. */
  casas: CasaNoPeriodo[];
  conta: ContaDoMes;
  /** O período anterior: a frase compara-se com ele quando não se escolheu
   *  comparação. */
  anterior: { periodo: Periodo; conta: ContaDoMes };
  /** A comparação escolhida, que dá as colunas da conta. */
  comparacao: { modo: ModoDeComparar; periodo: Periodo; conta: ContaDoMes } | null;
  /** De janeiro ao fim do período, quando ele não começa em janeiro. */
  acumulado: ContaDoMes | null;
  /** Os últimos períodos do mesmo tipo, a acabar neste, para o gráfico. */
  serie: { periodo: Periodo; conta: ContaDoMes }[];
  /** As percentagens da comissão em uso nas casas do âmbito, sem repetidas. */
  percentagens: number[];
  iva: number;
  /** O imposto sobre as rendas da organização, para o rótulo e as notas. */
  impostos: Impostos;
  /** A média por mês do resultado e do fluxo nos meses fechados do período
   *  (`MediaPorMes`); `null` num período de um mês, ou sem meses fechados. */
  media: MediaPorMes | null;
  /** A mesma média na segunda coluna da conta: a do comparado, quando se
   *  compara, ou a do acumulado desde janeiro; `null` quando a do período não se
   *  mostra, ou essa coluna não tem meses fechados com movimento. */
  mediaDaOutraColuna: MediaPorMes | null;
  /** Os contratos novos da segunda coluna da conta (os do comparado, ou os de
   *  janeiro ao fim do período), para as notas do imposto do selo dizerem também
   *  o que essa coluna mostra; vazia sem segunda coluna. */
  selosDaOutraColuna: SeloNoRelatorio[];
  /** A quem se envia: os donos da casa, ou o proprietário. Vazio em todas. */
  destinatarios: Proprietario[];
  /** No relatório de um proprietário, as casas dele que têm outros donos. */
  emCompropriedade: { casa: Casa; outros: Proprietario[] }[];
  /** A rentabilidade do investimento, nos 12 meses que acabam no fim do
   *  período, nas casas que o têm escrito. */
  rentabilidade: Rentabilidade;
};

/** As casas de um âmbito, ou `null` quando ele não existe nesta vista. */
function casasDoAmbito(vista: Vista, ambito: Ambito): { nome: string; casas: Casa[]; destinatarios: Proprietario[] } | null {
  if (ambito.tipo === "todas") return { nome: "Todas as casas", casas: vista.casas, destinatarios: [] };
  if (ambito.tipo === "casa") {
    const casa = vista.casas.find((c) => c.id === ambito.id);
    if (!casa) return null;
    const donos = casa.proprietarios.map((id) => vista.proprietarios.find((p) => p.id === id)).filter((p): p is Proprietario => Boolean(p));
    return { nome: casa.nome, casas: [casa], destinatarios: donos };
  }
  const dono = vista.proprietarios.find((p) => p.id === ambito.id);
  const casas = vista.casas.filter((c) => c.proprietarios.includes(ambito.id));
  if (!dono || casas.length === 0) return null;
  return { nome: dono.nome, casas, destinatarios: [dono] };
}

/** O primeiro ano que a app conhece nas casas de um âmbito: o do contrato mais
 *  antigo que chegou a vigorar. É até onde o gráfico dos anos e o menu dos anos
 *  voltam atrás. */
export function primeiroAnoDasCasas(vista: Pick<Vista, "contratos">, casaIds: readonly string[], hoje: string): number {
  const inicios = vista.contratos
    .filter((c) => casaIds.includes(c.casa.id) && chegouAVigorar(c.contrato))
    .map((c) => Number(c.contrato.inicio.slice(0, 4)));
  return Math.min(Number(hoje.slice(0, 4)), ...inicios);
}

/** A média por mês de um período (caderno `2026-10-30-impostos-e-media.md`,
 *  decisão 5): a soma do resultado (e do fluxo de caixa da operação) dos meses
 *  fechados — os que acabaram antes do mês de hoje —, a partir do primeiro mês
 *  com movimento nas casas do âmbito (uma receita, uma despesa, um consumo, um
 *  crédito ou um imposto), a dividir por quantos são. Um mês sem nada depois do
 *  primeiro conta, a zero: é um mês em que não sobrou nada. `de` e `ate` são o
 *  primeiro e o último ("AAAA-MM"). */
export type MediaPorMes = { meses: number; de: string; ate: string; resultado: number; fluxo: number };

/** "9 meses fechados, de janeiro a setembro", "2 meses fechados, julho e
 *  agosto", "1 mês fechado, julho"; com o ano, "de julho a dezembro de 2025". */
export function mesesDaMedia(m: MediaPorMes, comAno = false): string {
  const de = nomeDoMes(m.de).toLowerCase();
  const ate = nomeDoMes(m.ate).toLowerCase();
  const quando = m.meses === 1 ? de : m.meses === 2 ? `${de} e ${ate}` : `de ${de} a ${ate}`;
  return `${contagem(m.meses, "mês fechado", "meses fechados")}, ${quando}${comAno ? ` de ${m.ate.slice(0, 4)}` : ""}`;
}

/** Se uma conta teve algum movimento: uma receita, uma despesa (as obras
 *  incluídas), um consumo, um crédito ou um imposto. */
const temMovimento = (c: ContaDoMes) => [
  c.receitas.total, c.consumos, c.totalDeDespesas, c.investimento, c.juros, c.semPlano, c.amortizacao,
  c.impostoSobreRendas, c.impostoDoSelo, c.reembolsoDoSelo, c.comissao,
].some((v) => cent(v) !== 0);

/** Até onde se volta atrás à procura do primeiro mês com movimento: vinte anos. */
const MESES_A_PROCURAR = 240;

/** O relatório de um âmbito num período, com a comparação escolhida, ou
 *  `null` quando o âmbito não é desta vista. Conta-se mês a mês, e os meses
 *  somam-se: o período, o anterior, o comparado, o acumulado do ano, os do
 *  gráfico e os 12 da rentabilidade, cada mês uma vez só. Os créditos vêm da
 *  lista deles (`creditos/loja.ts`), e as despesas regulares que passaram para
 *  um crédito ficam de fora, como nas Despesas. */
export function relatorioDoPeriodo(
  vista: Vista,
  juncaoInteira: Juncao,
  comissao: Comissao,
  investimentos: Readonly<Record<string, InvestimentoDaCasa>>,
  creditos: readonly Credito[],
  impostos: ImpostosDoRelatorio,
  ambito: Ambito,
  periodo: Periodo,
  comparar: ModoDeComparar | null,
): Relatorio | null {
  const doAmbito = casasDoAmbito(vista, ambito);
  if (!doAmbito) return null;
  const { casas } = doAmbito;
  const juncao = semAsQuePassaram(juncaoInteira, creditos);
  const creditosDe = new Map(casas.map((c) => [c.id, creditos.filter((x) => x.casaId === c.id)]));

  const consumosDasCasas = new Map(casas.map((c) => [c.id, vista.consumosDaCasa(c.id)?.meses ?? null]));
  const cache = new Map<string, MesDaCasa[]>();
  const doMes = (m: string) => {
    let feito = cache.get(m);
    if (!feito) {
      const despesas = despesasDoMes(juncao, m, vista.hoje, vista);
      feito = casas.map((c) => mesDaCasa(
        vista, c, m, despesas, consumosDasCasas.get(c.id) ?? null, comissao, creditosDe.get(c.id) ?? [], juncao.receitas ?? [],
        impostos,
      ));
      cache.set(m, feito);
    }
    return feito;
  };
  const contaDosMeses = (meses: readonly string[]) =>
    juntarContas(meses[meses.length - 1], meses.flatMap((m) => doMes(m).map((x) => x.conta)));
  const contaDe = (p: Periodo) => contaDosMeses(mesesDoPeriodo(p));

  const meses = mesesDoPeriodo(periodo).map(doMes);
  const daqui = casas.map((_, i) => casaNoPeriodo(meses.map((m) => m[i])));
  const anterior = periodoAoLado(periodo, -1);
  const comparado = comparar === "anterior" ? anterior : comparar === "homologo" ? homologo(periodo) : null;

  const janeiro = `${periodo.ano}-01`;
  const doAno: string[] = [];
  for (let m = janeiro; m <= ultimoMes(periodo); m = mesAoLado(m, 1)) doAno.push(m);

  /* A média por mês: o primeiro mês com movimento procura-se a partir do mais
     cedo em que pode haver algum (o início de um contrato, uma despesa, uma
     receita, um crédito, um mês de consumos), e só quando é preciso. */
  const mesDeHoje = vista.hoje.slice(0, 7);
  let primeiroComMovimento: string | null | undefined;
  const primeiroMesComMovimento = (): string | null => {
    if (primeiroComMovimento !== undefined) return primeiroComMovimento;
    const ids = new Set(casas.map((c) => c.id));
    const ultimoFechado = mesAoLado(mesDeHoje, -1);
    const candidatos = [
      ...vista.contratos.filter((c) => ids.has(c.casa.id) && chegouAVigorar(c.contrato)).map((c) => c.contrato.inicio),
      ...juncao.despesas.filter((d) => ids.has(d.casaId)).map((d) => d.data),
      ...juncao.regulares.filter((d) => ids.has(d.casaId)).map((d) => d.desde),
      ...(juncao.receitas ?? []).filter((r) => ids.has(r.casaId)).map((r) => r.data),
      ...[...creditosDe.values()].flatMap((cs) => cs.map((c) => c.primeiraPrestacao)),
      ...[...consumosDasCasas.values()].flatMap((ms) => (ms ?? []).map((m) => m.mes)),
    ].map((d) => d.slice(0, 7)).filter((m) => m <= ultimoFechado).sort();
    primeiroComMovimento = null;
    if (candidatos.length === 0) return null;
    const desde = [candidatos[0], mesAoLado(ultimoFechado, -(MESES_A_PROCURAR - 1))].sort()[1];
    for (let m = desde; m <= ultimoFechado; m = mesAoLado(m, 1)) {
      if (doMes(m).some((x) => temMovimento(x.conta))) {
        primeiroComMovimento = m;
        break;
      }
    }
    return primeiroComMovimento;
  };
  const mediaDosMeses = (meses: readonly string[]): MediaPorMes | null => {
    if (!meses.some((m) => m < mesDeHoje)) return null;
    const primeiro = primeiroMesComMovimento();
    if (!primeiro) return null;
    const fechados = meses.filter((m) => m < mesDeHoje && m >= primeiro);
    if (fechados.length === 0) return null;
    const contas = fechados.flatMap((m) => doMes(m).map((x) => x.conta));
    const porMes = (ler: (c: ContaDoMes) => number) =>
      Math.round(contas.reduce((t, c) => t + cent(ler(c)), 0) / fechados.length) / 100;
    return { meses: fechados.length, de: fechados[0], ate: fechados[fechados.length - 1], resultado: porMes((c) => c.resultado), fluxo: porMes((c) => c.saldo) };
  };

  const primeiroAno = primeiroAnoDasCasas(vista, casas.map((c) => c.id), vista.hoje);
  const quantos = NO_GRAFICO[periodo.tipo];
  const serie = Array.from({ length: quantos }, (_, i) => periodoAoLado(periodo, i - (quantos - 1)))
    .filter((p, i) => periodo.tipo !== "ano" || p.ano >= primeiroAno || i === quantos - 1)
    .map((p) => ({ periodo: p, conta: contaDe(p) }));

  /* A média não se mostra num período de um mês, que é ele próprio um mês. Na
     segunda coluna da conta, a do comparado ou a do acumulado: é o número que se
     compara entre um período a meio e um inteiro, ou entre períodos com outro
     número de meses com movimento, que os totais não comparam. */
  const media = periodo.tipo === "mes" ? null : mediaDosMeses(mesesDoPeriodo(periodo));
  const comAcumulado = primeiroMes(periodo) > janeiro;
  const mediaDaOutraColuna = !media ? null
    : comparado && comparar ? mediaDosMeses(mesesDoPeriodo(comparado))
    : comAcumulado ? mediaDosMeses(doAno)
    : null;
  const selosDosMeses = (ms: readonly string[]) => ms.flatMap((m) => doMes(m).flatMap((x) => x.selos));
  const selosDaOutraColuna = comparado && comparar ? selosDosMeses(mesesDoPeriodo(comparado))
    : comAcumulado ? selosDosMeses(doAno)
    : [];

  return {
    ambito,
    hoje: vista.hoje,
    nome: doAmbito.nome,
    periodo,
    casas: daqui,
    conta: contaDe(periodo),
    anterior: { periodo: anterior, conta: contaDe(anterior) },
    comparacao: comparado && comparar ? { modo: comparar, periodo: comparado, conta: contaDe(comparado) } : null,
    acumulado: comAcumulado ? contaDosMeses(doAno) : null,
    serie,
    /* Sem casas no âmbito — uma organização que ainda não tem nenhuma —, vale a
       da organização: a página e o PDF escrevem sempre uma percentagem. */
    percentagens: daqui.length > 0
      ? [...new Set(daqui.map((x) => x.percentagem))].sort((a, b) => a - b)
      : [comissao.percentagem],
    iva: comissao.iva,
    impostos: { sobreRendas: impostos.sobreRendas },
    media,
    mediaDaOutraColuna,
    selosDaOutraColuna,
    destinatarios: doAmbito.destinatarios,
    emCompropriedade: ambito.tipo === "proprietario"
      ? casas
        .filter((c) => c.proprietarios.length > 1)
        .map((c) => ({
          casa: c,
          outros: c.proprietarios
            .filter((id) => id !== ambito.id)
            .map((id) => vista.proprietarios.find((p) => p.id === id))
            .filter((p): p is Proprietario => Boolean(p)),
        }))
      : [],
    /* A rentabilidade acaba no último mês do período, mas nunca depois do último
       mês fechado: num período a meio (o ano de agora), os meses que ainda não
       aconteceram contavam a zero e desciam os números por ano. */
    rentabilidade: rentabilidadeDoAmbito(
      vista, juncao, casas, investimentos, creditosDe, [ultimoMes(periodo), mesAoLado(mesDeHoje, -1)].sort()[0], doMes,
    ),
  };
}

/* --- A rentabilidade do investimento ------------------------------------------------ */

/** Até onde se volta atrás para somar o que já se recuperou: dez anos. */
const MESES_RECUPERADOS = 120;

/** Um crédito da casa, como a rentabilidade o conta: o montante que se sabe (o
 *  escrito, ou o que o plano calcula), que desce o capital próprio, e o que fica
 *  em dívida no fim do mês, que sem plano não se sabe. */
export type CreditoNaRentabilidade = {
  credito: Credito;
  casa: Casa;
  montante: number | null;
  emDivida: number | null;
  comPlano: boolean;
};

export type RentabilidadeDaCasa = {
  casa: Casa;
  /** O preço, os custos de aquisição e as obras até ao fim do mês. */
  compra: number;
  aquisicao: number;
  obras: number;
  total: number;
  /** Quantos dos últimos 12 meses contam: os que vêm depois da compra e do
   *  primeiro contrato. Abaixo de 12, os valores por ano anualizam-se. */
  meses: number;
  /** Por ano, pelos meses que contam. O resultado de exploração é o de antes do
   *  financiamento: sem os juros dos créditos, sem as prestações dos que não têm
   *  plano e sem as que ainda estejam registadas nas Despesas, na categoria
   *  Créditos; e já depois dos impostos, que vêm no resultado. */
  receitasAnuais: number;
  exploracaoAnual: number;
  /** Os impostos do senhorio, líquidos do reembolso, que o resultado já leva. */
  impostosAnuais: number;
  jurosAnuais: number;
  semPlanoAnuais: number;
  nasDespesasAnuais: number;
  resultadoAnual: number;
  amortizacaoAnual: number;
  /** O IRS retido na fonte pelas empresas arrendatárias que passa do imposto
   *  sobre essas rendas, por ano (`ContaDoMes.retidoAlemDoImposto`): não chegou
   *  à conta, e sai do fluxo de caixa do ano. */
  retidoAnual: number;
  /** Os créditos da casa que já existiam no fim do mês, os acabados incluídos:
   *  financiaram o investimento. */
  creditos: CreditoNaRentabilidade[];
  /** Os créditos sem plano que tiveram prestações nos meses que contam. */
  inteiros: Credito[];
  valor: ValorDaCasa | null;
  /** O primeiro mês que se soma no recuperado, e quanto (antes do
   *  financiamento, como a rentabilidade líquida). */
  desde: string | null;
  recuperado: number;
};

export type Rentabilidade = {
  casas: RentabilidadeDaCasa[];
  /** As casas do âmbito sem preço de compra escrito. */
  semInvestimento: Casa[];
  compra: number;
  aquisicao: number;
  obras: number;
  total: number;
  receitasAnuais: number;
  exploracaoAnual: number;
  impostosAnuais: number;
  jurosAnuais: number;
  semPlanoAnuais: number;
  nasDespesasAnuais: number;
  resultadoAnual: number;
  amortizacaoAnual: number;
  retidoAnual: number;
  /** Fracções: 0,048 é 4,8 %. `null` sem investimento. A bruta conta as
   *  receitas cobradas inteiras, antes de qualquer custo e dos impostos, e a
   *  líquida o resultado de exploração, depois dos impostos e antes do
   *  financiamento, como o investimento total, que conta o que os créditos
   *  pagaram: o capital deles não conta duas vezes. */
  bruta: number | null;
  liquida: number | null;
  /** Ao ritmo do resultado de exploração; `null` quando ele não é positivo. */
  anosParaRecuperar: number | null;
  /** Os créditos das casas, com uma regra só (caderno `2026-10-30-creditos.md`,
   *  decisão 1): o capital próprio é o investimento menos o que os créditos
   *  financiaram (os montantes que se sabem), e a dívida a soma do que fica em
   *  cada um. `null` sem créditos. */
  creditos: {
    lista: CreditoNaRentabilidade[];
    /** A soma dos montantes que se sabem. */
    montante: number;
    /** A soma do que fica em dívida nos créditos com plano. */
    emDivida: number;
    capitalProprio: number;
    /** O resultado líquido, depois dos juros e das prestações sem plano, a
     *  dividir pelo capital próprio; `null` quando nenhum crédito tem montante, ou
     *  o capital próprio não é positivo. */
    sobreCapitalProprio: number | null;
    /** O fluxo de caixa da operação: o resultado líquido menos o capital
     *  amortizado e menos o retido na fonte que passa do imposto sobre essas
     *  rendas, por ano, sem as obras (caderno
     *  `2026-10-30-impostos-e-media.md`, decisão 4), como o da conta. */
    fluxoAnual: number;
    /** Os que não têm montante, e por isso não descem o capital próprio. */
    semMontante: Credito[];
    /** Os que ainda não acabaram e não têm plano, de que não se sabe a dívida. */
    semDivida: Credito[];
  } | null;
  /** Os créditos sem plano que tiveram prestações nos meses que contam. */
  inteiros: Credito[];
  /** O valor das casas que o têm (avaliação ou INE), e a valorização face ao
   *  preço de compra delas. A dívida é a dos créditos dessas casas. */
  valor: { valor: number; compra: number; valorizacao: number; emDivida: number; casas: number } | null;
  desde: string | null;
  recuperado: number;
  /** O último dos 12 meses que contam ("AAAA-MM"): o último do período, ou o
   *  último mês fechado, quando o período ainda não acabou. */
  ate: string;
};

/** As prestações que ainda estejam nas Despesas, na categoria Créditos (as que
 *  um separador com a app de antes criou): contam inteiras, como até aqui. */
const nasDespesasDoMes = (c: ContaDoMes) => c.despesas.find((d) => d.categoria === "creditos")?.valor ?? 0;
/** O resultado de antes do financiamento: o líquido, com os juros, as
 *  prestações sem plano e as das Despesas devolvidos. Os impostos ficam: é o
 *  rendimento da casa depois dos impostos, seja como for paga. */
const exploracaoDoMes = (c: ContaDoMes) =>
  (cent(c.resultado) + cent(c.juros) + cent(c.semPlano) + cent(nasDespesasDoMes(c))) / 100;

function rentabilidadeDoAmbito(
  vista: Vista,
  juncao: Juncao,
  casas: readonly Casa[],
  investimentos: Readonly<Record<string, InvestimentoDaCasa>>,
  creditosDe: ReadonlyMap<string, readonly Credito[]>,
  mes: string,
  doMes: (m: string) => MesDaCasa[],
): Rentabilidade {
  const ultimoDia = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0).getDate();
  const fimDoMes = `${mes}-${dois(ultimoDia)}`;
  /* A dívida no fim do mês, ou hoje, num mês que ainda não acabou: a prestação
     que ainda não caiu ainda não a desceu. */
  const diaDaDivida = [fimDoMes, vista.hoje].sort()[0];
  const obrasAte = lancamentos(juncao.despesas, juncao.regulares, "0000-01-01", fimDoMes, vista.hoje)
    .filter((l) => eInvestimento(l.categoria) && l.quemPaga === "senhorio" && !l.naoFeita);
  const doze = Array.from({ length: 12 }, (_, i) => mesAoLado(mes, i - 11));

  const porCasa: RentabilidadeDaCasa[] = [];
  const semInvestimento: Casa[] = [];
  casas.forEach((casa, indice) => {
    const inv = investimentos[casa.id];
    if (!temInvestimento(inv)) {
      semInvestimento.push(casa);
      return;
    }
    /* Conta-se a partir da compra e do primeiro contrato que chegou a vigorar:
       antes de um ou de outro, a casa não rendia nem tinha como render. */
    const primeiroContrato = vista.contratos
      .filter((c) => c.casa.id === casa.id && chegouAVigorar(c.contrato))
      .map((c) => c.contrato.inicio.slice(0, 7))
      .sort()[0];
    const comeco = [inv.compra.data.slice(0, 7), primeiroContrato ?? inv.compra.data.slice(0, 7)].sort()[1];
    const janela = doze.filter((m) => m >= comeco);
    const meses = janela.map((m) => doMes(m)[indice]);
    const contas = meses.map((m) => m.conta);
    const porAno = (ler: (c: ContaDoMes) => number) =>
      (janela.length === 0 ? 0 : Math.round((somar(contas.map(ler)) * 12 * 100) / janela.length) / 100);

    const desde = comeco <= mes ? [comeco, mesAoLado(mes, -(MESES_RECUPERADOS - 1))].sort()[1] : null;
    let recuperado = 0;
    if (desde) {
      for (let m = desde; m <= mes; m = mesAoLado(m, 1)) recuperado += cent(exploracaoDoMes(doMes(m)[indice].conta));
    }

    /* Os créditos que já existiam no fim do mês: o dinheiro chega antes da
       primeira prestação, e por isso conta também o que começa a pagar-se no mês
       a seguir. Os acabados ficam: financiaram o investimento. */
    const creditos: CreditoNaRentabilidade[] = (creditosDe.get(casa.id) ?? [])
      .filter((c) => c.primeiraPrestacao.slice(0, 7) <= mesAoLado(mes, 1))
      .map((c) => ({
        credito: c, casa, montante: montanteConhecido(c), emDivida: emDividaEm(c, diaDaDivida), comPlano: Boolean(planoDoCredito(c)),
      }));
    const inteiros = [...new Map(meses.flatMap((m) => m.prestacoes)
      .filter((p) => p.juros === undefined)
      .map((p) => [p.credito.id, p.credito])).values()];

    const obras = somar(obrasAte.filter((l) => l.casaId === casa.id).map((l) => l.valor));
    const aquisicao = totalDaAquisicao(inv.aquisicao);
    porCasa.push({
      casa,
      compra: inv.compra.valor,
      aquisicao,
      obras,
      total: somar([inv.compra.valor, aquisicao, obras]),
      meses: janela.length,
      receitasAnuais: porAno((c) => c.receitas.total),
      exploracaoAnual: porAno(exploracaoDoMes),
      impostosAnuais: porAno(impostosDe),
      jurosAnuais: porAno((c) => c.juros),
      semPlanoAnuais: porAno((c) => c.semPlano),
      nasDespesasAnuais: porAno(nasDespesasDoMes),
      resultadoAnual: porAno((c) => c.resultado),
      amortizacaoAnual: porAno((c) => c.amortizacao),
      retidoAnual: porAno((c) => c.retidoAlemDoImposto),
      creditos,
      inteiros,
      valor: valorDaCasa(inv, casa.concelho),
      desde,
      recuperado: recuperado / 100,
    });
  });

  const de = (ler: (x: RentabilidadeDaCasa) => number) => somar(porCasa.map(ler));
  const total = de((x) => x.total);
  const exploracaoAnual = de((x) => x.exploracaoAnual);
  const resultadoAnual = de((x) => x.resultadoAnual);
  const amortizacaoAnual = de((x) => x.amortizacaoAnual);
  const retidoAnual = de((x) => x.retidoAnual);
  const lista = porCasa.flatMap((x) => x.creditos);
  const montante = somar(lista.map((c) => c.montante ?? 0));
  const capitalProprio = Math.round((total - montante) * 100) / 100;
  const emDividaDe = (cs: readonly CreditoNaRentabilidade[]) => somar(cs.map((c) => c.emDivida ?? 0));
  const comValor = porCasa.filter((x) => x.valor);
  const valorTotal = somar(comValor.map((x) => x.valor!.valor));
  const compraDosComValor = somar(comValor.map((x) => x.compra));
  const desdes = porCasa.map((x) => x.desde).filter((d): d is string => Boolean(d)).sort();

  return {
    casas: porCasa,
    semInvestimento,
    compra: de((x) => x.compra),
    aquisicao: de((x) => x.aquisicao),
    obras: de((x) => x.obras),
    total,
    receitasAnuais: de((x) => x.receitasAnuais),
    exploracaoAnual,
    impostosAnuais: de((x) => x.impostosAnuais),
    jurosAnuais: de((x) => x.jurosAnuais),
    semPlanoAnuais: de((x) => x.semPlanoAnuais),
    nasDespesasAnuais: de((x) => x.nasDespesasAnuais),
    resultadoAnual,
    amortizacaoAnual,
    retidoAnual,
    bruta: total > 0 ? de((x) => x.receitasAnuais) / total : null,
    liquida: total > 0 ? exploracaoAnual / total : null,
    anosParaRecuperar: total > 0 && exploracaoAnual > 0 ? total / exploracaoAnual : null,
    creditos: lista.length > 0
      ? {
        lista,
        montante,
        emDivida: emDividaDe(lista),
        capitalProprio,
        sobreCapitalProprio: cent(montante) > 0 && capitalProprio > 0 ? resultadoAnual / capitalProprio : null,
        fluxoAnual: (cent(resultadoAnual) - cent(amortizacaoAnual) - cent(retidoAnual)) / 100,
        semMontante: lista.filter((c) => c.montante === null).map((c) => c.credito),
        semDivida: lista.filter((c) => c.emDivida === null && !terminouAte(c.credito, diaDaDivida)).map((c) => c.credito),
      }
      : null,
    inteiros: porCasa.flatMap((x) => x.inteiros),
    valor: comValor.length > 0
      ? {
        valor: valorTotal,
        compra: compraDosComValor,
        valorizacao: valorTotal - compraDosComValor,
        emDivida: emDividaDe(comValor.flatMap((x) => x.creditos)),
        casas: comValor.length,
      }
      : null,
    desde: desdes[0] ?? null,
    recuperado: de((x) => x.recuperado),
    ate: mes,
  };
}

/** Uma fracção com uma casa decimal: "4,8 %". As rentabilidades não se
 *  arredondam às unidades, que entre 4 % e 5 % vai muito dinheiro. */
export const percentagemFina = (v: number) =>
  `${(v * 100).toLocaleString("pt-PT", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;

/** "Março de 2025". */
const mesComAno = (m: string) => `${nomeDoMes(m)} de ${m.slice(0, 4)}`;

/** Se há financiamento a contar: créditos nas casas, ou prestações que ainda
 *  estejam nas Despesas, na categoria Créditos. */
const comFinanciamento = (x: Rentabilidade) =>
  x.creditos !== null || cent(x.jurosAnuais) !== 0 || cent(x.semPlanoAnuais) !== 0 || cent(x.nasDespesasAnuais) !== 0;

/** Se o capital próprio se diz: algum crédito tem montante. */
const comCapitalProprio = (x: Rentabilidade) => Boolean(x.creditos && cent(x.creditos.montante) > 0);

/** Onde acabam os 12 meses da rentabilidade, para o subtítulo dela: "do 3.º
 *  trimestre de 2026", ou, num período que ainda não acabou, "de setembro de
 *  2026, o último mês fechado". */
export const fimDaRentabilidade = (r: Pick<Relatorio, "periodo" | "rentabilidade">) =>
  r.rentabilidade.ate < ultimoMes(r.periodo)
    ? `${doPeriodo(periodoDoMes("mes", r.rentabilidade.ate))}, o último mês fechado`
    : doPeriodo(r.periodo);

/** A rentabilidade por palavras, por cima dos números; `null` sem
 *  investimento em casa nenhuma do âmbito. */
export function fraseDaRentabilidade(r: Relatorio): string | null {
  const x = r.rentabilidade;
  if (x.casas.length === 0 || x.liquida === null || x.bruta === null) return null;
  const financiado = comFinanciamento(x);
  /* A líquida é depois dos impostos, e a bruta antes de tudo: as palavras dizem
     o que conta, quando há impostos a contar. */
  const comImpostos = cent(x.impostosAnuais) !== 0;
  const antes = comImpostos && financiado ? ", depois dos impostos e antes do financiamento,"
    : comImpostos ? ", depois dos impostos,"
    : financiado ? ", antes do financiamento,"
    : "";
  const partes = [
    `${x.casas.some((c) => c.meses < 12) ? "Por ano, ao ritmo dos últimos meses" : "Nos últimos 12 meses"}, `
      + `${x.casas.length === 1 ? "a casa rendeu" : "as casas renderam"} ${percentagemFina(x.liquida)} líquidos`
      + `${antes} sobre ${euros(x.total)} investidos (${percentagemFina(x.bruta)} brutos, antes de qualquer custo).`,
  ];
  if (financiado) {
    /* As palavras pelo que não é zero: os juros, as prestações que contam
       inteiras (sem plano, ou ainda nas Despesas), ou as duas. */
    const comJuros = cent(x.jurosAnuais) !== 0;
    const inteiras = cent(x.semPlanoAnuais) !== 0 || cent(x.nasDespesasAnuais) !== 0;
    const depois = comJuros && inteiras ? "Depois dos juros dos créditos e das prestações sem plano, o"
      : comJuros ? "Depois dos juros dos créditos, o"
      : inteiras ? "Depois das prestações dos créditos, que contam inteiras, o"
      : "O";
    partes.push(`${depois} resultado líquido é de ${comSinal(x.resultadoAnual)} por ano`
      + `${x.creditos
        ? `, e o fluxo de caixa da operação, depois ${oQueSaiDoFluxo({ amortizacao: x.amortizacaoAnual, retidoAlemDoImposto: x.retidoAnual }) ?? "do capital amortizado"}, de ${comSinal(x.creditos.fluxoAnual)}`
        : ""}.`);
  }
  if (comCapitalProprio(x) && x.creditos?.sobreCapitalProprio != null) {
    partes.push(`Sobre o capital próprio, ${percentagemFina(x.creditos.sobreCapitalProprio)}.`);
  }
  if (x.anosParaRecuperar !== null) {
    partes.push(`A este ritmo, o investimento recupera-se em cerca de ${Math.round(x.anosParaRecuperar)} anos.`);
  }
  if (x.valor && x.valor.casas === x.casas.length && x.valor.compra > 0) {
    partes.push(`${x.casas.length === 1 ? "A casa vale" : "As casas valem"} hoje ${euros(x.valor.valor)}, `
      + `${x.valor.valorizacao >= 0 ? "mais" : "menos"} ${percentagemFina(Math.abs(x.valor.valorizacao) / x.valor.compra)} `
      + `do que ${x.casas.length === 1 ? "custou" : "custaram"}.`);
  }
  return partes.join(" ");
}

/** Um bloco da rentabilidade, para a página e para o PDF: o título e as linhas,
 *  a última a cheio quando é o total. */
export type BlocoDaRentabilidade = { titulo: string; linhas: { rotulo: string; valor: string; forte?: boolean }[] };

export function blocosDaRentabilidade(r: Relatorio): BlocoDaRentabilidade[] {
  const x = r.rentabilidade;
  if (x.casas.length === 0) return [];
  const blocos: BlocoDaRentabilidade[] = [];
  const financiado = comFinanciamento(x);

  const investimento: BlocoDaRentabilidade = {
    titulo: "O investimento",
    linhas: [
      { rotulo: "Preço de compra", valor: euros(x.compra) },
      { rotulo: "Custos de aquisição", valor: euros(x.aquisicao) },
      { rotulo: "Obras e equipamento", valor: euros(x.obras) },
      { rotulo: "Investimento total", valor: euros(x.total), forte: true },
    ],
  };
  if (x.creditos && comCapitalProprio(x)) {
    const comMontante = x.creditos.lista.filter((c) => c.montante !== null);
    investimento.linhas.push(
      {
        rotulo: comMontante.length === 1 ? `Crédito (${comMontante[0].credito.nome})` : `Créditos (${comMontante.length})`,
        valor: euros(x.creditos.montante),
      },
      { rotulo: "Capital próprio", valor: euros(x.creditos.capitalProprio) },
    );
  }
  blocos.push(investimento);

  const anualizado = x.casas.some((c) => c.meses < 12);
  const ano: BlocoDaRentabilidade = {
    titulo: anualizado ? "Por ano, pelos últimos meses" : "Os últimos 12 meses",
    linhas: [
      { rotulo: "Receitas cobradas", valor: euros(x.receitasAnuais) },
      financiado
        ? { rotulo: "Resultado antes do financiamento", valor: comSinal(x.exploracaoAnual) }
        : { rotulo: "Resultado líquido", valor: comSinal(x.resultadoAnual) },
      { rotulo: "Rentabilidade bruta", valor: x.bruta === null ? "—" : percentagemFina(x.bruta) },
      { rotulo: "Rentabilidade líquida", valor: x.liquida === null ? "—" : percentagemFina(x.liquida), forte: true },
    ],
  };
  if (financiado) {
    if (cent(x.jurosAnuais) !== 0 || x.creditos?.lista.some((c) => c.comPlano)) {
      ano.linhas.push({ rotulo: "Juros dos créditos", valor: comSinal(-x.jurosAnuais) });
    }
    if (cent(x.semPlanoAnuais) !== 0) ano.linhas.push({ rotulo: "Prestações sem a TAN", valor: comSinal(-x.semPlanoAnuais) });
    if (cent(x.nasDespesasAnuais) !== 0) ano.linhas.push({ rotulo: "Créditos nas Despesas", valor: comSinal(-x.nasDespesasAnuais) });
    ano.linhas.push({ rotulo: "Resultado líquido", valor: comSinal(x.resultadoAnual) });
  }
  if (x.creditos) {
    ano.linhas.push({ rotulo: "Capital amortizado dos créditos", valor: comSinal(-x.amortizacaoAnual) });
    if (cent(x.retidoAnual) !== 0) ano.linhas.push({ rotulo: ROTULO_DO_RETIDO, valor: comSinal(-x.retidoAnual) });
    ano.linhas.push({ rotulo: "Fluxo de caixa da operação", valor: comSinal(x.creditos.fluxoAnual), forte: !comCapitalProprio(x) });
    if (comCapitalProprio(x)) {
      ano.linhas.push({
        rotulo: "Sobre o capital próprio",
        valor: x.creditos.sobreCapitalProprio === null ? "—" : percentagemFina(x.creditos.sobreCapitalProprio),
        forte: true,
      });
    }
  }
  blocos.push(ano);

  if (x.valor) {
    const valor: BlocoDaRentabilidade = {
      titulo: "O valor da casa",
      linhas: [
        { rotulo: x.valor.casas === 1 ? "Valor hoje" : `Valor hoje (${x.valor.casas} casas)`, valor: euros(x.valor.valor) },
        { rotulo: "Preço de compra", valor: euros(x.valor.compra) },
        {
          rotulo: "Valorização",
          valor: `${comSinal(x.valor.valorizacao)}${x.valor.compra > 0 ? ` (${x.valor.valorizacao >= 0 ? "+" : "−"}${percentagemFina(Math.abs(x.valor.valorizacao) / x.valor.compra)})` : ""}`,
          forte: true,
        },
      ],
    };
    if (x.valor.emDivida > 0) {
      valor.linhas.push(
        { rotulo: "Em dívida nos créditos", valor: comSinal(-x.valor.emDivida) },
        { rotulo: "Património líquido", valor: euros(x.valor.valor - x.valor.emDivida), forte: true },
      );
    }
    blocos.push(valor);
  }

  blocos.push({
    titulo: "A recuperação",
    linhas: [
      ...(x.desde
        ? [{ rotulo: `${financiado ? "Antes do financiamento, desde" : "Resultado desde"} ${mesComAno(x.desde).toLowerCase()}`, valor: comSinal(x.recuperado) }]
        : []),
      { rotulo: "Do investimento", valor: x.total > 0 ? percentagemFina(x.recuperado / x.total) : "—" },
      {
        rotulo: "Recupera-se, a este ritmo, em",
        valor: x.anosParaRecuperar === null ? "—" : contagem(Math.round(x.anosParaRecuperar), "ano", "anos"),
        forte: true,
      },
    ],
  });
  return blocos;
}

/** O que se diz por baixo da rentabilidade: de onde vem o valor de cada casa,
 *  as casas anualizadas, as que não têm investimento, e os créditos. */
export function notasDaRentabilidade(r: Relatorio): string[] {
  const x = r.rentabilidade;
  const notas: string[] = [];
  for (const c of x.casas) {
    if (c.valor) notas.push(`${x.casas.length > 1 ? `${c.casa.nome} · ` : ""}${origemDoValor(c.valor)}.`);
  }
  const anualizadas = x.casas.filter((c) => c.meses < 12);
  for (const c of anualizadas) {
    notas.push(c.meses === 0
      ? `${c.casa.nome} ainda não tem meses depois da compra e do primeiro contrato: conta zero por ano.`
      : `${c.casa.nome} tem ${contagem(c.meses, "mês", "meses")} depois da compra e do primeiro contrato: os valores por ano contam-se por eles.`);
  }
  if (x.ate < ultimoMes(r.periodo)) {
    notas.push(`O período ainda não acabou: a rentabilidade conta até ao fim ${fimDaRentabilidade(r)}, e os meses que ainda não aconteceram ficam de fora.`);
  }
  if (x.desde) {
    notas.push(`O resultado acumulado conta desde ${mesComAno(x.desde).toLowerCase()}, o primeiro mês que a app conhece depois da compra; o de antes não está cá.`);
  }
  if (x.creditos?.lista.some((c) => c.comPlano)) {
    notas.push("Os juros e o capital dos créditos contam-se pelo método francês, com a TAN escrita na ficha da casa (ou calculada do montante, da prestação e do prazo): num crédito de taxa variável são uma aproximação. Os juros são custo; o capital amortizado, que fica do senhorio, sai só do fluxo de caixa.");
  }
  /* A cada grupo o que lhe falta: um crédito sem o prazo não ouve que lhe falta
     a TAN. */
  for (const g of semPlanoPeloQueFalta(x.inteiros)) {
    const um = g.creditos.length === 1;
    notas.push(`${g.sem}, ${um ? `a prestação de ${nomesDosCreditos(g.creditos)} conta inteira` : `as prestações de ${nomesDosCreditos(g.creditos)} contam inteiras`} no resultado líquido, com o capital, que não se separa dos juros. Escrevendo ${g.escrever} na ficha da casa, ${um ? "parte-se sozinha" : "partem-se sozinhas"}, também nos meses que já passaram.`);
  }
  if (x.creditos && x.creditos.semMontante.length > 0) {
    /* O verbo concorda com os nomes escritos: dois "Cetelem" são um nome. */
    const um = quantosNomes(x.creditos.semMontante) === 1;
    notas.push(`${nomesDosCreditos(x.creditos.semMontante)} ${um ? "não tem" : "não têm"} o montante escrito, e ${um ? "não desce" : "não descem"} o capital próprio: se ${um ? "pagou" : "pagaram"} parte da compra ou das obras, o capital próprio é menor do que o que aqui se diz, e a rentabilidade sobre ele, maior.`);
  }
  if (x.valor && x.creditos && x.creditos.semDivida.length > 0) {
    notas.push(`Sem o plano, não se sabe o que fica em dívida em ${nomesDosCreditos(x.creditos.semDivida)}: o património líquido não o desconta.`);
  }
  if (cent(x.nasDespesasAnuais) !== 0) {
    notas.push("Ainda há prestações registadas nas Despesas, na categoria Créditos, que contam inteiras, como até aqui: passe esses créditos para a secção Créditos da ficha da casa, e apague as despesas.");
  }
  if (x.obras > 0 && x.creditos) {
    notas.push("O fluxo de caixa é o da operação, sem as obras: elas somam ao investimento, também as que um crédito pagou, e o dinheiro do crédito não entra na conta.");
  }
  if (x.semInvestimento.length > 0 && x.casas.length > 0) {
    notas.push(`Sem o preço de compra escrito, ficam de fora da rentabilidade: ${x.semInvestimento.map((c) => c.nome).join(", ")}.`);
  }
  notas.push(comFinanciamento(x)
    ? "A rentabilidade bruta conta as receitas cobradas, antes de qualquer custo e dos impostos; a líquida conta o resultado depois dos impostos do senhorio e antes do financiamento, e a do capital próprio o resultado depois dele. As obras e o equipamento somam ao investimento, e não ao resultado."
    : "A rentabilidade bruta conta as receitas cobradas, antes de qualquer custo e dos impostos; a líquida conta o resultado depois dos impostos do senhorio, como o resto do relatório. As obras e o equipamento somam ao investimento, e não ao resultado.");
  return notas;
}

/** Os âmbitos que se podem escolher: as casas, pela ordem delas, e os donos
 *  de alguma, pelo nome. */
export function opcoesDoAmbito(vista: Pick<Vista, "casas" | "proprietarios">) {
  return {
    casas: vista.casas.map((c) => ({ id: c.id, nome: c.nome })),
    proprietarios: vista.proprietarios
      .filter((p) => vista.casas.some((c) => c.proprietarios.includes(p.id)))
      .map((p) => ({ id: p.id, nome: p.nome }))
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-PT")),
  };
}

/* --- As palavras -------------------------------------------------------------------- */

/** "Comissão de gestão (10 % das rendas)", ou, com casas de percentagens
 *  diferentes, "(a percentagem de cada casa)". */
export function rotuloDaComissao(r: Pick<Relatorio, "percentagens">): string {
  return r.percentagens.length === 1
    ? `Comissão de gestão (${taxa(r.percentagens[0])} das rendas)`
    : "Comissão de gestão (a percentagem de cada casa)";
}

export const rotuloDoIva = (r: Pick<Relatorio, "iva">) => `IVA da comissão (${taxa(r.iva)})`;

/** "Retido na fonte pela empresa, além do imposto sobre essas rendas": a linha
 *  do fluxo de caixa (caderno `2026-11-11-empresa-arrendataria.md`, decisão 6, e
 *  o Bruno a 13 de novembro de 2026: "tirar só a diferença"). O retido paga o
 *  imposto estimado dessas rendas, que o resultado já conta; o que passa dele
 *  não chegou à conta e volta no reembolso do IRS. */
export const ROTULO_DO_RETIDO = "Retido na fonte pela empresa, além do imposto sobre essas rendas";

/** "IRS retido na fonte pela empresa (25 % da renda), já entregue às Finanças":
 *  o retido inteiro, como o email o diz, com a taxa do dado. */
export const ROTULO_DO_RETIDO_INTEIRO = `IRS retido na fonte pela empresa (${TAXA_DE_RETENCAO_ESCRITA} da renda), já entregue às Finanças`;

/** O que sai do resultado até ao fluxo de caixa da operação, por palavras, para
 *  ir a seguir a "depois": "do capital dos créditos", "do IRS retido na fonte
 *  pela empresa", ou os dois; `null` quando nada sai, e o fluxo é o resultado.
 *  A frase e o email não falam de créditos que não há. */
export function oQueSaiDoFluxo(c: Pick<ContaDoMes, "amortizacao" | "retidoAlemDoImposto">): string | null {
  const capital = cent(c.amortizacao) !== 0;
  const retido = cent(c.retidoAlemDoImposto) !== 0;
  return capital && retido ? "do capital dos créditos e do IRS retido na fonte além do imposto sobre essas rendas"
    : capital ? "do capital dos créditos"
    : retido ? "do IRS retido na fonte além do imposto sobre essas rendas"
    : null;
}

/** Quem arrenda, na lista das rendas: os titulares, ou, num contrato com uma
 *  empresa arrendatária, a firma e os residentes ("Firma · Alexandre Lopes"),
 *  como nos Contratos; sem a empresa na loja, "Empresa arrendatária". */
export function quemArrendaNoRelatorio(c: LinhaDeContrato): string {
  const nomes = c.titulares.map((t) => t.nome).join(" e ");
  if (c.empresa === undefined) return nomes;
  return [c.empresa?.firma || "Empresa arrendatária", nomes].filter(Boolean).join(" · ");
}

/** As colunas da conta: o período e, a seguir, o comparado com a variação (em
 *  euros e em percentagem), ou, sem comparação, o acumulado desde janeiro
 *  quando o período não começa em janeiro. */
export type ColunasDaConta = { titulos: string[]; variacao: boolean };

export function colunasDaConta(r: Relatorio): ColunasDaConta {
  if (r.comparacao) {
    return { titulos: [cabecalhoDoPeriodo(r.periodo), cabecalhoDoPeriodo(r.comparacao.periodo), "Variação", "%"], variacao: true };
  }
  if (r.acumulado) return { titulos: [cabecalhoDoPeriodo(r.periodo), "Desde janeiro"], variacao: false };
  return { titulos: [cabecalhoDoPeriodo(r.periodo)], variacao: false };
}

/** Uma linha da conta, com os valores como mexem no resultado — as receitas a
 *  somar, os custos a subtrair —, um por coluna de valor (o período, e o
 *  comparado ou o acumulado). `grupo` é o total de um bloco, `linha` uma das
 *  partes dele, e `resultado` o fim (o resultado líquido e o fluxo de caixa da
 *  operação). `media` é a média por mês do que está por cima, que pode faltar
 *  numa coluna sem meses fechados (`null`, "—"); e `aparte` é o que não soma a
 *  nada — as obras e o equipamento, com o valor investido, positivo. */
export type LinhaDaConta = {
  rotulo: string; valores: (number | null)[]; nivel: "grupo" | "linha" | "resultado" | "media" | "aparte";
};

/** Um valor da conta como se escreve: com o sinal à vista, ou "—" quando a
 *  coluna não o tem (a média de um período sem meses fechados). */
export const valorDaConta = (v: number | null) => (v === null ? "—" : comSinal(v));

/** A variação de uma linha da conta face à segunda coluna; sem um dos dois
 *  valores, "—". A linha das obras à parte também não a tem: a variação conta
 *  como mexe no resultado, e o investimento não mexe nele (com o valor positivo,
 *  menos obras ler-se-ia como um resultado pior). */
export const variacaoDaLinha = (l: LinhaDaConta) => {
  const [a, b] = l.valores;
  return l.nivel === "aparte" || a === null || b === null || a === undefined || b === undefined
    ? { euros: "—", percentagem: "—" }
    : variacao(a, b);
};

/** A conta como se lê, de cima para baixo: o mesmo para a página e para o
 *  PDF. Uma rubrica a zero em todas as colunas não aparece — numa casa inteira
 *  não há provisão nem taxa de serviços —, menos a renda, que é sempre a
 *  primeira. */
export function linhasDaConta(r: Relatorio, gestora: string): LinhaDaConta[] {
  const contas = [r.conta, ...(r.comparacao ? [r.comparacao.conta] : r.acumulado ? [r.acumulado] : [])];
  const v = (ler: (c: ContaDoMes) => number) => contas.map(ler);
  const mexe = (valores: number[]) => valores.some((x) => cent(x) !== 0);
  const linhas: LinhaDaConta[] = [];
  const juntar = (rotulo: string, valores: (number | null)[], nivel: LinhaDaConta["nivel"]) => linhas.push({ rotulo, valores, nivel });
  /* As médias, uma por coluna: a do período e, na segunda, a do comparado ou a
     do acumulado. */
  const medias = r.media ? [r.media, ...(contas.length > 1 ? [r.mediaDaOutraColuna] : [])] : null;

  juntar("Receitas cobradas", v((c) => c.receitas.total), "grupo");
  juntar("Renda habitacional", v((c) => c.receitas.renda), "linha");
  const provisao = v((c) => c.receitas.provisao);
  if (mexe(provisao)) juntar("Provisão de consumos", provisao, "linha");
  const taxaDeServicos = v((c) => c.receitas.taxa);
  if (mexe(taxaDeServicos)) juntar("Taxa de serviços", taxaDeServicos, "linha");
  const acertos = v((c) => c.receitas.acertos);
  if (mexe(acertos)) juntar("Acertos de consumos", acertos, "linha");
  const caucoes = v((c) => c.receitas.caucoes);
  if (mexe(caucoes)) juntar("Cauções retidas como renda", caucoes, "linha");
  const outras = v((c) => c.receitas.outras);
  if (mexe(outras)) juntar("Outras receitas", outras, "linha");

  juntar("Despesas e consumos", v((c) => -(c.consumos + c.totalDeDespesas)), "grupo");
  const consumos = v((c) => -c.consumos);
  if (mexe(consumos) || r.casas.some((c) => c.mesesSemFaturas.length > 0)) juntar("Água, luz e gás", consumos, "linha");
  for (const cat of CATEGORIAS) {
    const valores = v((c) => -(c.despesas.find((d) => d.categoria === cat.id)?.valor ?? 0));
    /* Uma prestação que ainda esteja nas Despesas, na categoria Créditos (de um
       separador com a app de antes), conta aqui como até agora, e com outro nome
       que o do grupo dos créditos, para não se lerem como a mesma coisa. */
    if (mexe(valores)) juntar(cat.id === "creditos" ? "Créditos nas Despesas" : cat.nome, valores, "linha");
  }

  juntar(`Gestão · ${gestora}`, v((c) => -(c.comissao + c.iva)), "grupo");
  juntar(rotuloDaComissao(r), v((c) => -c.comissao), "linha");
  const iva = v((c) => -c.iva);
  if (r.iva > 0 || mexe(iva)) juntar(rotuloDoIva(r), iva, "linha");

  /* Os créditos (caderno `2026-10-30-creditos.md`, decisão 7): os juros dos que
     têm plano e as prestações inteiras dos que não têm são custo, e entram no
     resultado. O capital vem depois dele. */
  const juros = v((c) => -c.juros);
  const semPlano = v((c) => -c.semPlano);
  if (mexe(juros) || mexe(semPlano)) {
    juntar("Créditos", v((c) => -(c.juros + c.semPlano)), "grupo");
    if (mexe(juros)) juntar("Juros", juros, "linha");
    if (mexe(semPlano)) juntar("Prestações sem a TAN", semPlano, "linha");
  }

  /* Os impostos do senhorio (caderno `2026-10-30-impostos-e-media.md`): o
     imposto sobre as rendas, com a taxa no rótulo, sempre que a taxa não é zero
     (como o IVA da comissão); o do selo dos contratos novos; e o reembolso de
     quem arrenda, a somar. O IRS que uma empresa arrendatária reteve na fonte
     não vem aqui: é um pagamento por conta do imposto do senhorio, e não um
     custo; diz-se no fluxo de caixa, a seguir ao resultado. */
  const sobreRendas = v((c) => -c.impostoSobreRendas);
  const selo = v((c) => -c.impostoDoSelo);
  const reembolso = v((c) => c.reembolsoDoSelo);
  if (r.impostos.sobreRendas > 0 || mexe(sobreRendas) || mexe(selo) || mexe(reembolso)) {
    juntar("Impostos", v((c) => -impostosDe(c)), "grupo");
    if (r.impostos.sobreRendas > 0 || mexe(sobreRendas)) juntar(rotuloDoImpostoSobreRendas(r.impostos), sobreRendas, "linha");
    if (mexe(selo)) juntar("Imposto do selo dos contratos novos", selo, "linha");
    if (mexe(reembolso)) juntar("Reembolsado por quem arrenda", reembolso, "linha");
  }

  juntar("Resultado líquido", v((c) => c.resultado), "resultado");
  if (medias) juntar("Resultado médio por mês", medias.map((m) => m?.resultado ?? null), "media");

  /* Depois do resultado, o capital que as prestações amortizaram, que não é
     custo (fica do senhorio), e o IRS retido na fonte que passa do imposto sobre
     essas rendas, que não chegou à conta e só volta no reembolso do IRS (o
     imposto estimado dessas rendas, que os custos já contam, fica pago por ele):
     saem do fluxo de caixa da operação, o dinheiro da gestão do dia-a-dia. Só
     quando há um ou outro; sem eles, o fluxo é o resultado. */
  const amortizacao = v((c) => -c.amortizacao);
  const retido = v((c) => -c.retidoAlemDoImposto);
  if (mexe(amortizacao) || mexe(retido)) {
    if (mexe(amortizacao)) juntar("Capital amortizado dos créditos", amortizacao, "grupo");
    if (mexe(retido)) juntar(ROTULO_DO_RETIDO, retido, "grupo");
    juntar("Fluxo de caixa da operação", v((c) => c.saldo), "resultado");
    if (medias) juntar("Fluxo médio por mês", medias.map((m) => m?.fluxo ?? null), "media");
  }
  /* As obras e o equipamento, à parte: são investimento, e não saem do
     resultado nem do fluxo. O valor investido, positivo. */
  const investido = v((c) => c.investimento);
  if (mexe(investido)) juntar("Investimento no período: obras e equipamento", investido, "aparte");
  return linhas;
}

/* Às unidades, como as outras; uma variação que arredonda a zero sem o ser leva
   uma casa decimal, para "−0 %" não dizer que mudou e que não mudou. */
function percentagemDaVariacao(fraccao: number): string {
  return Math.round(fraccao * 100) === 0 && fraccao > 0
    ? `${(fraccao * 100).toLocaleString("pt-PT", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`
    : percentagem(fraccao);
}

/** A variação de um valor face ao comparado, como mexe no resultado: "+120,00
 *  €" e "+8 %". Sem comparado (zero), a percentagem é "—". */
export function variacao(valor: number, comparado: number): { euros: string; percentagem: string } {
  const diferenca = cent(valor) - cent(comparado);
  const sinal = diferenca > 0 ? "+" : diferenca < 0 ? "−" : "";
  return {
    euros: diferenca === 0 ? euros(0) : `${sinal}${euros(Math.abs(diferenca) / 100)}`,
    percentagem: cent(comparado) === 0 ? "—" : `${sinal}${percentagemDaVariacao(Math.abs(diferenca) / Math.abs(cent(comparado)))}`,
  };
}

export { periodoPorFechar };

/** A leitura do período por palavras, por cima da conta: o resultado e o que é
 *  das receitas, logo a seguir a comparação dele — a escolhida, ou o período
 *  anterior —, a média por mês, o fluxo de caixa da operação, as obras à parte e
 *  o que ficou por cobrar. A comparação vem colada ao resultado, que é dele que
 *  fala: depois das obras, "Mais 1 000,00 € do que em 2025" lia-se como sendo
 *  delas. */
export function fraseDoRelatorio(r: Relatorio, hoje: string): string {
  const { conta, periodo } = r;
  const partes: string[] = [];

  if (cent(conta.receitas.total) === 0 && cent(conta.custos) === 0 && cent(conta.amortizacao) === 0 && cent(conta.investimento) === 0) {
    return `${noPeriodo(periodo).replace(/^./, (l) => l.toUpperCase())} não entrou nem saiu nada.`;
  }
  if (cent(conta.resultado) < 0) {
    partes.push(`O resultado ${doPeriodo(periodo)} foi negativo: ${comSinal(conta.resultado)}.`);
  } else if (cent(conta.receitas.total) > 0) {
    partes.push(`O resultado ${doPeriodo(periodo)} foi de ${euros(conta.resultado)}, ${percentagem(conta.resultado / conta.receitas.total)} do que se cobrou.`);
  } else {
    partes.push(`O resultado ${doPeriodo(periodo)} foi de ${euros(conta.resultado)}.`);
  }
  const outro = r.comparacao ?? r.anterior;
  if (cent(outro.conta.receitas.total) !== 0 || cent(outro.conta.custos) !== 0 || cent(outro.conta.saldo) !== 0) {
    const diferenca = cent(conta.resultado) - cent(outro.conta.resultado);
    partes.push(diferenca === 0
      ? `O mesmo que ${noPeriodo(outro.periodo)}.`
      : `${diferenca > 0 ? "Mais" : "Menos"} ${euros(Math.abs(diferenca) / 100)} do que ${noPeriodo(outro.periodo)}.`);
  }
  if (r.media) partes.push(`Em média, ${comSinal(r.media.resultado)} por mês, em ${mesesDaMedia(r.media)}.`);
  const retido = fraseDoRetido(r);
  if (retido) partes.push(retido);
  const sai = oQueSaiDoFluxo(conta);
  if (sai && cent(conta.saldo) !== cent(conta.resultado)) {
    partes.push(`Depois ${sai}, o fluxo de caixa da operação foi de ${comSinal(conta.saldo)}`
      + `${r.media ? ` (em média, ${comSinal(r.media.fluxo)} por mês)` : ""}.`);
  }
  if (cent(conta.investimento) !== 0) {
    partes.push(`À parte, ${euros(conta.investimento)} de investimento em obras e equipamento.`);
  }

  const emAtraso = r.casas.flatMap((c) => c.rendas.flatMap((x) => x.meses))
    .filter((x) => x.estado === "emAtraso" || x.estado === "semRegisto");
  if (emAtraso.length > 0) {
    partes.push(`Ficaram por cobrar ${euros(conta.emAtraso)}, de ${contagem(emAtraso.length, "mensalidade", "mensalidades")}.`);
  } else if (cent(conta.porCobrar) > 0 && periodoPorFechar(periodo, hoje)) {
    partes.push(`Faltam ${euros(conta.porCobrar)}, que ainda não passaram do dia de pagamento.`);
  } else if (cent(conta.previsto) > 0) {
    partes.push("Cobrou-se tudo o que era devido.");
  }
  return partes.join(" ");
}

/** As empresas que retiveram na fonte nas rendas cobradas do período, sem
 *  repetidas: as que estão na loja, e `null` por cada uma que já lá não está. */
function empresasQueRetiveram(r: Pick<Relatorio, "casas">): (string | null)[] {
  const ids = new Map<string, string | null>();
  for (const c of r.casas) {
    for (const x of c.rendas) {
      if (!x.meses.some((m) => m.estado === "paga" && cent(m.retidoNaFonte) !== 0)) continue;
      const empresa = x.contrato.empresa;
      ids.set(empresa?.id ?? `sem:${x.contrato.contrato.id}`, empresa?.firma || null);
    }
  }
  return [...ids.values()];
}

/** O retido na fonte por palavras, para a frase do relatório: quem o reteve,
 *  quanto, que foi às Finanças por conta do senhorio, que conta no resultado e
 *  que não chegou à conta. `null` sem retenção no período. */
export function fraseDoRetido(r: Pick<Relatorio, "casas" | "conta">): string | null {
  if (cent(r.conta.retidoNaFonte) === 0) return null;
  const empresas = empresasQueRetiveram(r);
  const varias = empresas.length > 1;
  const quem = varias ? "As empresas arrendatárias" : empresas[0] ? `A ${empresas[0]}` : "A empresa arrendatária";
  const alem = cent(r.conta.retidoAlemDoImposto) !== 0;
  return `${quem} ${varias ? "retiveram" : "reteve"} na fonte ${euros(r.conta.retidoNaFonte)} de IRS sobre as rendas `
    + `e ${varias ? "entregaram-nos" : "entregou-os"} às Finanças por conta do senhorio: pagam o imposto sobre essas rendas, `
    + (alem
      ? `que o resultado já conta, e os ${euros(r.conta.retidoAlemDoImposto)} que passam dele não chegaram à conta e voltam no reembolso do IRS.`
      : "que o resultado já conta.");
}

/** Como ficaram as mensalidades de um contrato no período, para a lista das
 *  rendas: num mês, a dele ("Paga a 3 Set", "Em atraso"); em vários, a conta
 *  delas ("1 em atraso", "As 3 pagas"). `tom` é o da etiqueta; sem tom, é uma
 *  legenda, e não uma etiqueta. */
export function estadoDaRenda(x: RendaNoPeriodo): { texto: string; tom: "perigo" | "aviso" | "neutro" | null } {
  if (x.meses.length === 1) {
    const m = x.meses[0];
    if (m.estado === "paga") return { texto: m.pagaEm ? `Paga a ${diaEMes(m.pagaEm)}` : "Paga", tom: null };
    if (m.estado === "porVencer") return { texto: "Por vencer", tom: "neutro" };
    if (m.estado === "emAtraso") return { texto: "Em atraso", tom: "perigo" };
    return { texto: "Sem registo", tom: "aviso" };
  }
  const conta = (e: EstadoDaRenda) => x.meses.filter((m) => m.estado === e).length;
  if (conta("emAtraso") > 0) return { texto: `${conta("emAtraso")} em atraso`, tom: "perigo" };
  if (conta("semRegisto") > 0) return { texto: `${conta("semRegisto")} sem registo`, tom: "aviso" };
  if (conta("porVencer") > 0) return { texto: `${conta("porVencer")} por vencer`, tom: "neutro" };
  return { texto: x.meses.length === 2 ? "As duas pagas" : `As ${x.meses.length} pagas`, tom: null };
}

/** "4 de 5 quartos arrendados", "Arrendada", "Vaga"; num período de vários
 *  meses, a ocupação: "Ocupação de 80 %", "Arrendada todo o período". */
export function ocupacaoDaCasa(c: CasaNoPeriodo, meses: number): string {
  if (meses === 1) {
    if (c.casa.regime === "inteira") return c.rendas.length > 0 ? "Arrendada" : "Vaga";
    return `${c.unidades - c.vagas.length} de ${contagem(c.unidades, "quarto arrendado", "quartos arrendados")}`;
  }
  if (c.ocupacao === null) return "Sem unidades";
  if (c.casa.regime === "inteira") {
    if (c.ocupacao >= 1) return "Arrendada todo o período";
    if (c.ocupacao <= 0) return "Vaga todo o período";
    return `Arrendada ${percentagem(c.ocupacao)} do período`;
  }
  return `Ocupação de ${percentagem(c.ocupacao)}`;
}

/** Uma linha da lista das despesas: num mês, cada despesa; em vários, cada
 *  despesa avulsa e cada regular uma vez, com as vezes somadas. */
export type DespesaNoPeriodo = {
  chave: string;
  linha: LinhaDeDespesa;
  vezes: number;
  total: number;
};

export function despesasNoPeriodo(c: CasaNoPeriodo, meses: number): DespesaNoPeriodo[] {
  const todas = [...c.despesas, ...c.obras];
  if (meses === 1) return todas.map((l) => ({ chave: l.lancamento.id, linha: l, vezes: 1, total: l.lancamento.valor }));
  const grupos = new Map<string, DespesaNoPeriodo>();
  for (const l of todas) {
    const chave = l.lancamento.regularId ?? l.lancamento.id;
    const atual = grupos.get(chave);
    if (atual) {
      atual.vezes += 1;
      atual.total = Math.round((atual.total + l.lancamento.valor) * 100) / 100;
    } else {
      grupos.set(chave, { chave, linha: l, vezes: 1, total: l.lancamento.valor });
    }
  }
  return [...grupos.values()];
}

/** O que se diz de um crédito na lista dos gastos: os juros e o capital, com o
 *  plano; sem ele, que a prestação conta inteira. */
export const legendaDoCreditoNoPeriodo = (x: CreditoNoPeriodo) => (x.comPlano
  ? `Créditos · ${euros(x.juros)} de juros e ${euros(x.capital)} de capital`
  : `Créditos · ${semOQueFalta(x.credito) ?? "sem plano"}, conta inteira`);

/** "setembro", "agosto e setembro", "janeiro, março e abril": os meses de um
 *  período, sem o ano. */
function mesesPorExtenso(meses: readonly string[]): string {
  const nomes = [...new Set(meses)].sort().map((m) => nomeDoMes(m).toLowerCase());
  return nomes.length < 2 ? nomes.join("") : `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`;
}

/** O que se diz por baixo da conta, quando há: as facturas que ainda não
 *  chegaram, o que pagaram outros, as casas de vários donos. */
export function notasDoRelatorio(r: Relatorio): string[] {
  const notas: string[] = [];
  const semFaturas = r.casas.filter((c) => c.mesesSemFaturas.length > 0);
  if (semFaturas.length > 0) {
    const meses = [...new Set(semFaturas.flatMap((c) => c.mesesSemFaturas))];
    const anos = [...new Set(meses.map((m) => m.slice(0, 4)))];
    /* Até três meses dizem-se pelo nome; mais, conta-se: doze nomes seguidos
       não se lêem. */
    const quando = meses.length > 3
      ? `de ${meses.length} meses ${doPeriodo(r.periodo)}`
      : `de ${anos.length === 1 ? `${mesesPorExtenso(meses)} de ${anos[0]}` : mesesPorExtenso(meses)}`;
    const quais = r.casas.length === 1 ? "" : ` (${semFaturas.map((c) => c.casa.nome).join(", ")})`;
    notas.push(`As facturas da água, da luz e do gás ${quando} ainda não chegaram todas${quais}: o custo desses meses conta só as que já foram carregadas, e as outras entram no relatório quando o forem.`);
  }
  /* O consumo de um mês custa nesse mês, pelos dias das facturas, e o que passou
     do limite recupera-se numa renda seguinte (decisão 15 do caderno das contas
     do excedente): sem esta nota, um mês com consumos altos e sem acertos parece
     um mês perdido. */
  if (r.casas.some((c) => cent(c.conta.consumos) > 0)) {
    notas.push("Os consumos contam no mês em que se gastaram, pelos dias de cada factura. O que passa do limite de consumos da casa paga-o quem lá mora, numa renda seguinte, e entra na linha Acertos de consumos do mês dessa renda.");
  }
  const deOutros = somar(r.casas.map((c) => c.deOutros));
  if (cent(deOutros) > 0) {
    notas.push(`Ficam de fora ${euros(deOutros)} de despesas ${doPeriodo(r.periodo)} que não são do senhorio: as que pagam os inquilinos ou a gestora.`);
  }
  for (const { casa, outros } of r.emCompropriedade) {
    notas.push(`${casa.nome} é também de ${outros.map((p) => p.nome).join(" e ")}: entra inteira, sem a divisão pelas quotas de cada um.`);
  }
  notas.push(...notasDosImpostos(r));
  if (r.media) {
    const outra = r.comparacao ? cabecalhoDoPeriodo(r.comparacao.periodo) : r.acumulado ? "desde janeiro" : null;
    notas.push(`A média por mês conta os meses fechados ${doPeriodo(r.periodo)} desde o primeiro com movimento ${r.casas.length === 1 ? "nesta casa" : "nestas casas"}: `
      + `${mesesDaMedia(r.media)}. É a soma desses meses a dividir por quantos são`
      + `${periodoPorFechar(r.periodo, r.hoje) ? ", e o mês em curso fica de fora" : ""}.`
      + `${outra === null ? ""
        : r.mediaDaOutraColuna
          ? ` Na coluna ${outra === "desde janeiro" ? "desde janeiro" : `de ${outra}`}, ${mesesDaMedia(r.mediaDaOutraColuna, Boolean(r.comparacao))}.`
          : ` Na coluna ${outra === "desde janeiro" ? "desde janeiro" : `de ${outra}`}, não há meses fechados com movimento.`}`);
  }
  /* As colunas da conta, para as notas dizerem o que se vê nela. */
  const colunas = [r.conta, ...(r.comparacao ? [r.comparacao.conta] : r.acumulado ? [r.acumulado] : [])];
  const comCapital = colunas.some((c) => cent(c.amortizacao) !== 0);
  const comRetido = colunas.some((c) => cent(c.retidoNaFonte) !== 0);
  const comRetidoNoFluxo = colunas.some((c) => cent(c.retidoAlemDoImposto) !== 0);
  const comObras = colunas.some((c) => cent(c.investimento) !== 0);
  if (comRetido || r.casas.some((c) => c.rendas.some((x) => cent(x.retidoNaFonte) !== 0))) {
    notas.push(`Num contrato com uma empresa arrendatária que retém na fonte, a empresa paga a mensalidade menos ${taxa(TAXA_DE_RETENCAO_DAS_RENDAS)} da renda habitacional, `
      + "que retém de IRS e entrega às Finanças por conta do senhorio. A renda conta inteira nas receitas, como no recibo, e a comissão e o imposto sobre as rendas contam-se sobre ela; "
      + "o retido é um pagamento por conta do IRS do senhorio, que o desconta no imposto do ano seguinte, e não um custo: não entra nos impostos nem no resultado. "
      + "Paga o imposto sobre essas rendas, que os custos já contam; só o que passa dele sai do fluxo de caixa da operação, na linha a seguir ao resultado: "
      + "não chegou à conta, e volta no reembolso do IRS. "
      + "O que fica por cobrar conta só o que falta entrar na conta: o retido de uma renda por pagar não é dívida.");
  }
  if (comCapital || comRetidoNoFluxo || comObras) {
    const sai = [
      comCapital ? "o capital amortizado dos créditos" : null,
      comRetidoNoFluxo ? "o IRS retido na fonte que passa do imposto sobre essas rendas" : null,
    ].filter(Boolean).join(" e ");
    notas.push([
      comCapital || comRetidoNoFluxo
        ? `O fluxo de caixa da operação é o resultado líquido menos ${sai}: o dinheiro da gestão do dia-a-dia${comRetidoNoFluxo ? " que chegou à conta" : ""}.`
        : null,
      comObras ? "As obras e o equipamento ficam à parte, na última linha: são investimento, que a rentabilidade soma ao que a casa custou, e não saem do resultado nem do fluxo de caixa." : null,
    ].filter(Boolean).join(" "));
  }
  notas.push("As rendas contam-se pelo mês a que dizem respeito, e só o que já entrou.");
  return notas;
}

/** O que se diz dos impostos do senhorio por baixo da conta: a taxa e a base do
 *  imposto sobre as rendas; e, quando alguma coluna da conta tem contratos novos
 *  (os do período, e os do comparado ou do acumulado, que a conta também mostra),
 *  o imposto do selo deles, o reembolso de quem arrenda e quem o paga nos outros.
 *  São notas para quem recebe o relatório, que não tem as Definições: dizem o que
 *  se contou, e não onde se muda. */
function notasDosImpostos(r: Relatorio): string[] {
  const notas: string[] = [];
  notas.push(r.impostos.sobreRendas > 0
    ? `O imposto sobre as rendas conta-se a ${taxa(r.impostos.sobreRendas)} das rendas habitacionais cobradas e das cauções retidas como renda, a base da comissão, no mês da renda: é o que esse mês vai custar, e não o dia em que se paga às Finanças.`
    : "Este relatório não desconta imposto sobre as rendas.");
  const doPeriodo_ = r.casas.flatMap((c) => c.selos);
  const daOutra = r.selosDaOutraColuna;
  /* O acumulado traz também os do período: cada contrato uma vez. */
  const selos = [...new Map([...doPeriodo_, ...daOutra].map((x) => [x.contrato.contrato.id, x])).values()];
  if (selos.length === 0) return notas;
  const novos = (n: number) => (n === 0 ? "nenhum contrato novo" : contagem(n, "contrato novo", "contratos novos"));
  const outra = r.comparacao ? doPeriodo(r.comparacao.periodo) : "desde janeiro";
  const quantos = `${novos(doPeriodo_.length)} ${doPeriodo(r.periodo)}`
    + `${daOutra.length > 0 ? `; ${novos(daOutra.length)} ${outra}` : ""}`;
  notas.push(`O imposto do selo conta no mês em que cada contrato novo começa, a ${taxa(TAXA_DO_IMPOSTO_DO_SELO)} da renda habitacional `
    + `(${quantos}). As renovações por aditamento e as automáticas não fazem contrato novo, e não o pagam.`);
  const comReembolso = selos.filter((x) => x.reembolso !== null);
  const importados = selos.filter((x) => x.reembolso === null && x.contrato.contrato.origem === "importado");
  const semClausula = selos.filter((x) => x.reembolso === null && x.contrato.contrato.origem !== "importado");
  if (comReembolso.length > 0) {
    notas.push(`${comReembolso.length === 1 ? "Um contrato põe" : `${comReembolso.length} contratos põem`} o imposto do selo a cargo de quem arrenda: o reembolso conta no mesmo mês, presumido pago na assinatura, com a caução.`);
    /* Num quarto, o contrato cobra a taxa sobre o valor mensal global, e o
       imposto conta-se sobre a renda habitacional: os dois não batem. */
    if (comReembolso.some((x) => cent(x.reembolso ?? 0) !== cent(x.imposto))) {
      notas.push(`Num quarto, o contrato cobra a quem arrenda ${taxa(TAXA_DO_IMPOSTO_DO_SELO)} do valor mensal global (a renda, a provisão de consumos e a taxa de serviços), e o relatório conta o imposto sobre a renda habitacional, que é o que se declara como renda: o reembolso passa do imposto.`);
    }
  }
  /* Um contrato que a app escreveu sem a cláusula não a tem; de um importado, a
     app não sabe o que o texto diz, que a importação não o regista. */
  if (semClausula.length > 0) {
    const sos = semClausula.length === selos.length;
    notas.push(`${semClausula.length === 1 ? (sos ? "O contrato não diz" : "Um contrato não diz") : `${sos ? "Os" : semClausula.length} contratos não dizem`} que o imposto do selo fica a cargo de quem arrenda: é custo do senhorio.`);
  }
  if (importados.length > 0) {
    notas.push(`${importados.length === 1 ? "No contrato importado" : "Nos contratos importados"}, a app não sabe se o imposto do selo fica a cargo de quem arrenda: conta-o como custo do senhorio.`);
  }
  return notas;
}

/* --- Partilhar ---------------------------------------------------------------------- */

/** "Barreiro T4", "Barreiro T4 e Lavradio T3", "Barreiro T4, Lavradio T3 e
 *  Seixal T5": as casas de um relatório, por extenso. */
export function nomesDasCasas(r: Pick<Relatorio, "casas">): string {
  const nomes = r.casas.map((c) => c.casa.nome);
  return nomes.length < 2 ? nomes.join("") : `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`;
}

/** O que o relatório é, numa linha, por baixo do título do PDF: a casa com a
 *  morada; o proprietário com as casas dele; ou todas as casas. */
export function deQueE(r: Relatorio): string {
  if (r.ambito.tipo === "casa" && r.casas[0]) return `${r.nome} · ${moradaComLocalidade(r.casas[0].casa)}`;
  if (r.ambito.tipo === "proprietario") return `${r.nome} · ${nomesDasCasas(r)}`;
  return r.nome;
}

/** "Relatório de setembro de 2026", "Relatório do 3.º trimestre de 2026". */
export const tituloDoRelatorio = (r: Pick<Relatorio, "periodo">) => `Relatório ${doPeriodo(r.periodo)}`;

/** "Relatório do 3.º trimestre de 2026 - Barreiro T4". */
export const nomeDoFicheiroDoRelatorio = (r: Pick<Relatorio, "periodo" | "nome">) => `${tituloDoRelatorio(r)} - ${r.nome}`;

/** O email ao proprietário: os destinatários, o assunto e o resumo. O PDF não
 *  vai junto — o browser não o pode juntar —, e a página di-lo. */
export function emailDoRelatorio(r: Relatorio, gestora: string): { para: string[]; assunto: string; corpo: string } {
  const primeiro = (nome: string) => nome.trim().split(/\s+/)[0];
  const ola = r.destinatarios.length === 1 ? `Olá, ${primeiro(r.destinatarios[0].nome)},` : "Olá,";
  /* "da casa Barreiro T4", e não "de Barreiro T4" nem "do Barreiro T4": o
     nome de uma casa não diz se leva artigo. */
  const deQue = r.casas.length === 1 ? `da casa ${r.casas[0].casa.nome}` : "das suas casas";
  const { conta } = r;
  const linhas = [
    ola,
    "",
    `Junto o relatório ${doPeriodo(r.periodo)} ${deQue}.`,
    "",
    `Receitas cobradas: ${euros(conta.receitas.total)}`,
    `Despesas e consumos: ${euros(conta.consumos + conta.totalDeDespesas)}`,
    `${rotuloDaComissao(r)}, com IVA: ${euros(conta.comissao + conta.iva)}`,
    ...(cent(conta.juros + conta.semPlano) !== 0
      ? [`Créditos, ${cent(conta.juros) === 0 ? "as prestações sem plano" : cent(conta.semPlano) !== 0 ? "os juros e as prestações sem plano" : "os juros"}: ${euros(conta.juros + conta.semPlano)}`]
      : []),
    ...(r.impostos.sobreRendas > 0 || cent(conta.impostoSobreRendas) !== 0
      ? [`${rotuloDoImpostoSobreRendas(r.impostos)}: ${euros(conta.impostoSobreRendas)}`]
      : []),
    ...(cent(conta.impostoDoSelo) !== 0 ? [`Imposto do selo dos contratos novos: ${euros(conta.impostoDoSelo)}`] : []),
    ...(cent(conta.reembolsoDoSelo) !== 0 ? [`Reembolsado por quem arrenda, do imposto do selo: ${euros(conta.reembolsoDoSelo)}`] : []),
    `Resultado líquido${cent(impostosDe(conta)) !== 0 ? ", depois dos impostos" : ""}: ${comSinal(conta.resultado)}`,
    ...(r.media ? [`Resultado médio por mês, em ${mesesDaMedia(r.media)}: ${comSinal(r.media.resultado)}`] : []),
    ...(cent(conta.retidoNaFonte) !== 0 ? [`${ROTULO_DO_RETIDO_INTEIRO}: ${euros(conta.retidoNaFonte)}`] : []),
    ...(cent(conta.saldo) !== cent(conta.resultado)
      ? [
        `Fluxo de caixa da operação, depois ${oQueSaiDoFluxo(conta) ?? "do capital dos créditos"}: ${comSinal(conta.saldo)}`,
        ...(r.media ? [`Fluxo médio por mês: ${comSinal(r.media.fluxo)}`] : []),
      ]
      : []),
    ...(cent(conta.investimento) !== 0 ? [`À parte, investimento em obras e equipamento: ${euros(conta.investimento)}`] : []),
  ];
  if (r.comparacao) {
    const d = variacao(conta.resultado, r.comparacao.conta.resultado);
    linhas.push(`Face ${aoPeriodo(r.comparacao.periodo)}: ${d.euros} no resultado (${d.percentagem})`);
  }
  const x = r.rentabilidade;
  if (x.liquida !== null) {
    linhas.push(`Rentabilidade líquida ${x.casas.some((c) => c.meses < 12) ? "por ano" : "nos últimos 12 meses"}: ${percentagemFina(x.liquida)} sobre ${euros(x.total)} investidos`);
  }
  if (cent(conta.emAtraso) > 0) linhas.push("", `Ficaram por cobrar ${euros(conta.emAtraso)}, que entram no relatório quando forem pagos.`);
  linhas.push("", "Com os melhores cumprimentos,", gestora);
  return {
    para: r.destinatarios.map((p) => p.email),
    assunto: `${tituloDoRelatorio(r)} · ${nomesDasCasas(r)}`,
    corpo: linhas.join("\n"),
  };
}

/** O `mailto:` de todos os emails da app (`lib/partilhar.ts`): CRLF nas quebras,
 *  a arroba à vista e os meses com maiúscula. */
export { mailto } from "../lib/partilhar";

/* --- O PDF -------------------------------------------------------------------------- */

const texto = (t: string): Peca => ({ tipo: "texto", texto: t });
const forte = (t: string): Peca => ({ tipo: "forte", filhos: [texto(t)] });
const paragrafo = (t: string): BlocoDoDocumento => ({ tipo: "paragrafo", conteudo: [texto(t)], alinea: false });
const seccao = (t: string): BlocoDoDocumento => ({ tipo: "titulo", papel: "seccao", conteudo: [texto(t)] });

/** O relatório como o motor do PDF o lê (`contratacao/pdf`): o título, quem o
 *  preparou e quando, a frase do período, a conta com a comparação ou o
 *  acumulado do ano, a rentabilidade, as casas quando são várias, as rendas, as
 *  despesas e os consumos, os últimos períodos e as notas. As mesmas palavras
 *  da página. */
export function arvoreDoRelatorio(r: Relatorio, gestora: string, hoje: string): BlocoDoDocumento[] {
  const varias = r.casas.length > 1;
  const meses = mesesDoPeriodo(r.periodo).length;
  const colunas = colunasDaConta(r);
  const blocos: BlocoDoDocumento[] = [
    { tipo: "titulo", papel: "documento", conteudo: [texto(tituloDoRelatorio(r))] },
    { tipo: "titulo", papel: "subtitulo", conteudo: [texto(deQueE(r))] },
    paragrafo(`Preparado por ${gestora} a ${Number(hoje.slice(8, 10))} de ${mesPorExtenso(hoje.slice(0, 7))}.${periodoPorFechar(r.periodo, hoje) ? " O período ainda não acabou: os valores podem mudar." : ""}`),
    paragrafo(fraseDoRelatorio(r, hoje)),
    seccao("A conta"),
    {
      tipo: "tabela",
      alinhamentos: ["esquerda", ...colunas.titulos.map(() => "direita" as const)],
      cabecalho: [[texto("")], ...colunas.titulos.map((t) => [texto(t)])],
      corpo: linhasDaConta(r, gestora).map((l) => {
        /* A cheio os grupos e os resultados; as partes, as médias e o que fica
           à parte, em texto. */
        const peca = (t: string) => (l.nivel === "grupo" || l.nivel === "resultado" ? forte(t) : texto(t));
        const celulas = [[peca(l.rotulo)], ...l.valores.map((x) => [peca(valorDaConta(x))])];
        if (colunas.variacao) {
          const d = variacaoDaLinha(l);
          celulas.push([peca(d.euros)], [peca(d.percentagem)]);
        }
        return celulas;
      }),
    },
  ];

  const frase = fraseDaRentabilidade(r);
  if (frase) {
    blocos.push(seccao("Rentabilidade do investimento"), paragrafo(frase));
    for (const b of blocosDaRentabilidade(r)) {
      blocos.push({
        tipo: "tabela",
        alinhamentos: ["esquerda", "direita"],
        cabecalho: [[texto(b.titulo)], [texto("")]],
        corpo: b.linhas.map((l) => [[l.forte ? forte(l.rotulo) : texto(l.rotulo)], [l.forte ? forte(l.valor) : texto(l.valor)]]),
      });
    }
    blocos.push({ tipo: "lista", ordenada: false, itens: notasDaRentabilidade(r).map((n) => [texto(n)]) });
  }

  if (varias) {
    blocos.push(seccao("Por casa"), {
      tipo: "tabela",
      alinhamentos: ["esquerda", "direita", "direita", "direita"],
      cabecalho: [[texto("Casa")], [texto("Receitas")], [texto("Custos")], [texto("Resultado")]],
      corpo: r.casas.map((c) => [
        [texto(c.casa.nome)], [texto(euros(c.conta.receitas.total))], [texto(comSinal(-c.conta.custos))], [forte(comSinal(c.conta.resultado))],
      ]),
    });
  }

  const rendas = r.casas.flatMap((c) => [
    ...c.rendas.map((x) => [
      [texto(varias ? `${x.contrato.unidade.nome} · ${c.casa.nome}` : x.contrato.unidade.nome)],
      [texto(quemArrendaNoRelatorio(x.contrato))],
      [texto(cent(x.retidoNaFonte) !== 0 ? `${euros(x.devido)} (${euros(x.retidoNaFonte)} retidos na fonte)` : euros(x.devido))],
      [texto(estadoDaRenda(x).texto)],
    ]),
    ...c.vagas.map((v) => [
      [texto(varias ? `${v.unidade.nome} · ${c.casa.nome}` : v.unidade.nome)], [texto("Sem contrato")], [texto("")], [texto("Vago")],
    ]),
  ]);
  const outrasReceitas = r.casas.flatMap((c) => c.outrasReceitas.map((o) => [
    [texto(diaEMes(o.data))],
    [texto(`${o.descricao} · ${o.legenda}${varias ? ` · ${c.casa.nome}` : ""}`)],
    [texto(euros(o.valor))],
  ]));
  blocos.push(seccao(`Rendas ${doPeriodo(r.periodo)}`));
  blocos.push(rendas.length > 0
    ? {
      tipo: "tabela",
      alinhamentos: ["esquerda", "esquerda", "direita", "esquerda"],
      cabecalho: [
        [texto(varias || r.casas[0]?.casa.regime === "inteira" ? "Unidade" : "Quarto")],
        [texto(r.casas.some((c) => c.rendas.some((x) => x.contrato.empresa !== undefined)) ? "Quem arrenda" : "Titulares")],
        [texto(meses === 1 ? "Mensalidade" : "Mensalidades")],
        [texto("Estado")],
      ],
      corpo: rendas,
    }
    : paragrafo("Nenhuma unidade nestas casas."));
  if (outrasReceitas.length > 0) {
    blocos.push(seccao(`Outras receitas ${doPeriodo(r.periodo)}`), {
      tipo: "tabela",
      alinhamentos: ["esquerda", "esquerda", "direita"],
      cabecalho: [[texto("Quando")], [texto("O quê")], [texto("Valor")]],
      corpo: outrasReceitas,
    });
  }

  const gastos = r.casas.flatMap((c) => [
    /* A parte de cada factura que cabe no período, pelos dias: a de uma factura
       que o atravessa leva o valor inteiro entre parênteses. */
    ...c.faturas.map((f) => [
      [texto(`${diaEMes(f.inicio)} a ${diaEMes(f.fim)}`)],
      [texto(`${f.fatura ? `${nomeDosConsumos(f.fatura.abrange)} · ${f.fatura.fornecedor}` : "Factura apagada"}${varias ? ` · ${c.casa.nome}` : ""}`)],
      [texto(cent(f.noPeriodo) === cent(f.valor) ? euros(f.noPeriodo) : `${euros(f.noPeriodo)} (de ${euros(f.valor)})`)],
    ]),
    ...despesasNoPeriodo(c, meses).map((d) => [
      [texto(d.vezes > 1 ? `${d.vezes} vezes` : diaEMes(d.linha.lancamento.data))],
      [texto(`${d.linha.lancamento.descricao} · ${categoriaDe(d.linha.lancamento.categoria).nome}${eInvestimento(d.linha.lancamento.categoria) ? " (investimento)" : ""}${varias ? ` · ${c.casa.nome}` : ""}`)],
      [texto(euros(d.total))],
    ]),
    /* As prestações dos créditos, da lista deles: com o plano, os juros que
       contaram no resultado. */
    ...c.creditos.map((x) => [
      [texto(x.vezes > 1 ? `${x.vezes} prestações` : diaEMes(x.ultima.dia))],
      [texto(`${x.credito.nome} · ${legendaDoCreditoNoPeriodo(x)}${varias ? ` · ${c.casa.nome}` : ""}`)],
      [texto(euros(x.total))],
    ]),
  ]);
  blocos.push(seccao(`Despesas e consumos ${doPeriodo(r.periodo)}`));
  blocos.push(gastos.length > 0
    ? {
      tipo: "tabela",
      alinhamentos: ["esquerda", "esquerda", "direita"],
      cabecalho: [[texto("Quando")], [texto("O quê")], [texto("Valor")]],
      corpo: gastos,
    }
    : paragrafo("Nenhuma despesa do senhorio neste período."));

  blocos.push(seccao(ultimosPeriodos(r.periodo.tipo, r.serie.length)), {
    tipo: "tabela",
    alinhamentos: ["esquerda", "direita", "direita", "direita"],
    cabecalho: [[texto("Período")], [texto("Receitas")], [texto("Custos")], [texto("Resultado")]],
    corpo: r.serie.map(({ periodo, conta }) => [
      [texto(tituloDoPeriodo(periodo))],
      [texto(euros(conta.receitas.total))],
      [texto(comSinal(-conta.custos))],
      [forte(comSinal(conta.resultado))],
    ]),
  });

  blocos.push(seccao("Notas"), { tipo: "lista", ordenada: false, itens: notasDoRelatorio(r).map((n) => [texto(n)]) });
  return blocos;
}
