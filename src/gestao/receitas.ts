import type { Casa, Contrato, Pagamento } from "../dados/seed";
import {
  ROTULO_DO_RETIDO_NA_FONTE, acabouEm, caucaoRetida, chegouAVigorar, fimEfectivo, totalMensal, valorAPagar, valorNoBanco,
} from "../dados/seed";
import {
  caucaoPassouNaRenovacao, contasDaCaucao, receitasDaDividaDeConsumos, receitasDaLiquidacao,
} from "../contratos/caucao";
import type { ParteDaReceita } from "../contratos/caucao";
import { contagem, euros, nomeDoMes } from "../lib/formato";
import { chaveDaMarca } from "../pagamentos/regra";
import type { MarcaDoPagamento, MarcasDosPagamentos } from "../pagamentos/regra";
import { categoriaDaReceita } from "../receitas/modelo";
import type { ReceitaAvulsa } from "../receitas/modelo";
import type { LinhaDeContrato, VistaDaGestao } from "./dados";
import { textoDaCaucao } from "./contratos";
import { dia } from "./quartos";

/** As receitas vistas pela gestão, mês a mês (caderno
 *  `docs/cadernos/2026-10-12-receitas.md`): as mensalidades de cada contrato, as
 *  receitas avulsas e as partes das cauções que se retiveram. Tudo o que a
 *  página escreve sai daqui, e os Relatórios lêem daqui as cauções retidas
 *  (`caucoesRetidasDe`), para as duas páginas contarem o mesmo. */

type Vista = Pick<VistaDaGestao, "casas" | "contratos" | "diaDeVencimento" | "hoje">;

export type EstadoDaMensalidade = "recebida" | "atraso" | "porVencer";

export type LinhaDeReceita =
  | {
    tipo: "mensalidade";
    id: string;
    casa: Casa;
    contrato: LinhaDeContrato;
    pagamento: Pagamento;
    /** O que entra no banco (`valorNoBanco`): a mensalidade, menos o retido na
     *  fonte num contrato com uma empresa que retém. É o que se recebe, o que
     *  se deve e o que os indicadores somam. */
    valor: number;
    /** A mensalidade inteira (`valorAPagar`), que é a do recibo e a das receitas
     *  dos Relatórios. Igual ao `valor` sem retenção. */
    bruto: number;
    /** O IRS que a empresa retém na fonte sobre a renda habitacional deste mês e
     *  entrega às Finanças por conta do senhorio (caderno da empresa
     *  arrendatária, decisão 6). Nunca é dívida; não existe numa renda paga com
     *  a caução, que a empresa não pagou. */
    retidoNaFonte?: number;
    estado: EstadoDaMensalidade;
    /** O que o gestor marcou, quando marcou. */
    marca?: MarcaDoPagamento;
  }
  | { tipo: "avulsa"; id: string; casa: Casa; receita: ReceitaAvulsa; valor: number; contrato?: LinhaDeContrato }
  | ({ tipo: "caucao"; casa: Casa; contrato: LinhaDeContrato } & CaucaoRetida);

const cent = (v: number) => Math.round(v * 100);
const somar = (vs: readonly number[]) => vs.reduce((s, v) => s + cent(v), 0) / 100;

/* --- As cauções retidas ----------------------------------------------------------- */

/** Uma das coisas que a caução cobriu, por palavras: uma parcela da liquidação,
 *  com o que a caução pagou dela (`coberto`) e o que ela pedia (`valor`), ou o
 *  excedente dos consumos que o congelado cobriu no acerto; e, na dívida dada
 *  por paga, o que se pagou de cada parcela. */
export type ParteDaCaucao = ParteDaReceita;

/** Uma parte retida da caução que é receita, no dia dela. Há duas espécies, e
 *  é `comoRenda` que as separa (caderno do terminar e renovar, decisão 7):
 *    - **como renda**, com comissão de gestão: as rendas do pré-aviso em falta,
 *      a cláusula penal e a parte coberta de uma renda que não ficou paga por
 *      inteiro; e, num contrato sem liquidação, a parte retida do
 *      `caucaoDevolvida`, como sempre contou;
 *    - **sem comissão**, nas outras receitas: os danos, a limpeza, os encargos,
 *      as outras parcelas, a provisão e a taxa de uma renda coberta em parte e,
 *      no dia do acerto, o excedente dos consumos.
 *  E, no dia em que se dá por paga, a dívida que a liquidação deixou fora das
 *  rendas, partida da mesma maneira ("Dívida da saída paga").
 *  As rendas que a caução pagou por inteiro não estão aqui: ficam pagas, e
 *  entram como mensalidades ("Paga com a caução a …"). */
export type CaucaoRetida = {
  /** "c-<contrato>" sem liquidação; "c-<contrato>-<n>" com ela, pela ordem das
   *  receitas da liquidação. É também o `?receita=` da ficha. */
  id: string;
  data: string;
  valor: number;
  comoRenda: boolean;
  /** "Caução retida como renda", "Caução retida", "Caução retida · consumos". */
  descricao: string;
  /** O porquê, numa linha: as parcelas, ou o motivo da devolução. */
  motivo: string;
  /** As parcelas que a compõem, numa caução liquidada na ficha do contrato;
   *  vazio num contrato sem liquidação, que só tem o motivo. */
  partes: ParteDaCaucao[];
  /** Se veio da liquidação da caução, que se faz na ficha do contrato. */
  liquidada: boolean;
  /** Se é a dívida da saída que a liquidação deixou, paga à parte. */
  dividaPaga: boolean;
};

/** As partes retidas da caução de um contrato que são receita, cada uma com o
 *  dia dela. Num contrato com a caução liquidada, o que a liquidação dá às
 *  contas (`receitasDaLiquidacao`), com as parcelas de cada uma; num contrato
 *  sem liquidação, a parte retida do `caucaoDevolvida`, como renda. Uma caução
 *  que passou para a renovação volta por inteiro, e não retém nada. */
export function caucoesRetidasDe(c: Contrato): CaucaoRetida[] {
  /* A dívida de consumos paga (ou devolvida), que é do contrato, com ou sem
     caução (caderno das contas do excedente, decisão 14): sem comissão, no dia de
     cada pagamento. */
  const dosConsumos = receitasDaDividaDeConsumos(c).map((r, i): CaucaoRetida => ({
    id: `d-${c.id}-${i + 1}`, data: r.data, valor: r.valor, comoRenda: false, descricao: r.descricao,
    motivo: r.partes.map((p) => p.descricao).join(", "), partes: r.partes, liquidada: false, dividaPaga: true,
  }));
  if (!c.liquidacao) {
    const d = c.caucaoDevolvida;
    const retida = caucaoRetida(c);
    if (!d || retida <= 0) return dosConsumos;
    return [{
      id: `c-${c.id}`, data: d.data, valor: retida, comoRenda: true, descricao: "Caução retida como renda",
      motivo: d.motivo ?? "", partes: [], liquidada: false, dividaPaga: false,
    }, ...dosConsumos];
  }
  /* O que a liquidação dá às contas, cada receita com as parcelas de onde vem
     (`receitasDaLiquidacao`). */
  return [...receitasDaLiquidacao(c).map((r, i) => ({
    id: `c-${c.id}-${i + 1}`, data: r.data, valor: r.valor, comoRenda: r.comoRenda, descricao: r.descricao,
    motivo: r.partes.map((p) => (cent(p.coberto) < cent(p.valor) ? `${p.descricao} (em parte)` : p.descricao)).join(", "),
    partes: r.partes,
    liquidada: true,
    dividaPaga: r.dividaPaga,
  })), ...dosConsumos];
}

/** As linhas de um mês ("AAAA-MM"): as mensalidades dos contratos em vigor
 *  nele, pela ordem das casas e das unidades; as receitas avulsas; e as partes
 *  retidas das cauções com o dia nesse mês (`caucoesRetidasDe`), uma linha por
 *  cada. Em vigor até ao mês do fim efectivo, como nas rendas do
 *  Painel (`rendasDoMes`): quem saiu a meio do prazo não tem mensalidades
 *  depois do mês da saída, e um contrato revogado antes de começar não tem
 *  nenhuma. */
export function receitasDoMes(
  vista: Vista,
  avulsas: readonly ReceitaAvulsa[],
  marcas: MarcasDosPagamentos,
  mes: string,
): LinhaDeReceita[] {
  const casaDe = (id: string) => vista.casas.find((c) => c.id === id);
  const linhas: LinhaDeReceita[] = [];

  for (const c of vista.contratos) {
    if (!chegouAVigorar(c.contrato)) continue;
    if (c.contrato.inicio.slice(0, 7) > mes || mes > fimEfectivo(c.contrato).slice(0, 7)) continue;
    const pagamento = c.pagamentos.find((p) => p.mes === mes);
    if (!pagamento) continue;
    const estado: EstadoDaMensalidade = pagamento.data ? "recebida" : pagamento.estado === "atraso" ? "atraso" : "porVencer";
    linhas.push({
      tipo: "mensalidade", id: `m-${c.contrato.id}-${mes}`, casa: c.casa, contrato: c, pagamento,
      valor: valorNoBanco(pagamento), bruto: valorAPagar(pagamento),
      ...(pagamento.retidoNaFonte ? { retidoNaFonte: pagamento.retidoNaFonte } : {}),
      estado, marca: marcas[chaveDaMarca(c.contrato.id, mes)],
    });
  }

  for (const r of avulsas) {
    if (r.data.slice(0, 7) !== mes) continue;
    const casa = casaDe(r.casaId);
    if (!casa) continue;
    linhas.push({
      tipo: "avulsa", id: r.id, casa, receita: r, valor: r.valor,
      contrato: r.contratoId ? vista.contratos.find((c) => c.contrato.id === r.contratoId) : undefined,
    });
  }

  for (const c of vista.contratos) {
    for (const retida of caucoesRetidasDe(c.contrato)) {
      if (retida.data.slice(0, 7) !== mes) continue;
      linhas.push({ tipo: "caucao", casa: c.casa, contrato: c, ...retida });
    }
  }
  return linhas;
}

/** O dia de uma linha, para ordenar e para mostrar. */
export const diaDaLinha = (l: LinhaDeReceita) =>
  (l.tipo === "mensalidade" ? l.pagamento.data ?? `${l.pagamento.mes}-01` : l.tipo === "avulsa" ? l.receita.data : l.data);

/** O título de uma linha: o quarto e a casa, o que foi, ou a caução. */
export function tituloDaLinha(l: LinhaDeReceita, comCasa: boolean): string {
  const daCasa = comCasa ? ` · ${l.casa.nome}` : "";
  if (l.tipo === "mensalidade") return `${l.contrato.unidade.tipo === "casa" ? "Casa inteira" : l.contrato.unidade.nome}${daCasa}`;
  if (l.tipo === "avulsa") return l.receita.descricao;
  return `${l.descricao} · ${l.contrato.unidade.tipo === "casa" ? "Casa inteira" : l.contrato.unidade.nome}${daCasa}`;
}

/** A empresa que arrenda e paga, num contrato com empresa (caderno da empresa
 *  arrendatária, decisões 4 e 7): a firma, ou "empresa" quando o contrato tem
 *  uma que já não está na loja; sem empresa, `null`. Escreve-se a seguir a um
 *  artigo: "A Firma deve…", "Paga pela empresa". */
export function empresaDe(c: LinhaDeContrato): string | null {
  if (c.empresa === undefined) return null;
  return c.empresa?.firma ?? "empresa";
}

/** De quem é um contrato, numa linha: os titulares, ou, num contrato com
 *  empresa, "Firma · residente", que é quem paga e quem mora. */
export function deQuem(c: LinhaDeContrato): string {
  const nomes = c.titulares.map((t) => t.nome).join(" e ");
  const empresa = empresaDe(c);
  if (empresa === null) return nomes;
  return [empresa.replace(/^./, (x) => x.toUpperCase()), nomes].filter(Boolean).join(" · ");
}

/** De quem, ou o que é, por baixo do título. */
export function legendaDaLinha(l: LinhaDeReceita, comCasa: boolean): string {
  if (l.tipo === "mensalidade") return deQuem(l.contrato);
  if (l.tipo === "avulsa") {
    return [
      categoriaDaReceita(l.receita.categoria).nome,
      l.contrato ? deQuem(l.contrato) : null,
      comCasa ? l.casa.nome : null,
    ].filter(Boolean).join(" · ");
  }
  return [deQuem(l.contrato), l.motivo].filter(Boolean).join(" · ");
}

/* --- O cartão das cauções ---------------------------------------------------------- */

/** Uma caução no cartão das Receitas, que leva à ficha do contrato, onde ela se
 *  regista e se liquida (caderno do terminar e renovar, secção 4):
 *    `porConfirmar` o contrato acabou e nunca se registou que ela entrou;
 *    `porDevolver`  o contrato acabou e ela não voltou toda — por liquidar, ou
 *                   liquidada com valor congelado ou com o resto por devolver;
 *    `devolvida`    voltou dinheiro dela neste mês;
 *    `recebida`     entrou neste mês.
 *  As duas primeiras são pendências e aparecem em qualquer mês; as outras só no
 *  delas. Nenhuma é receita: a parte que se retém está na lista, nas linhas
 *  "Caução retida". Uma caução que passou para a renovação não entrou nem saiu
 *  (`caucaoPassouNaRenovacao`), e não aparece. */
export type CaucaoDoCartao = {
  tipo: "porConfirmar" | "porDevolver" | "devolvida" | "recebida";
  contrato: LinhaDeContrato;
  /** A caução, nas pendências e na recebida; o que voltou no mês, na devolvida. */
  valor: number;
  /** O que falta, ou o que aconteceu, por baixo do nome. */
  texto: string;
};

const ORDEM_NO_CARTAO: Record<CaucaoDoCartao["tipo"], number> = { porConfirmar: 0, porDevolver: 1, devolvida: 2, recebida: 3 };

/** As cauções do cartão num mês ("AAAA-MM"), uma por contrato: as pendências
 *  primeiro, e depois o que voltou e o que entrou nesse mês. */
export function caucoesDoCartao(contratos: readonly LinhaDeContrato[], mes: string): CaucaoDoCartao[] {
  const itens: CaucaoDoCartao[] = [];
  for (const l of contratos) {
    const c = l.contrato;
    if (cent(c.caucao) <= 0) continue;
    /* O dia em que acabou, que já passou: num contrato revogado antes de
       começar é o da revogação, e não a véspera do início (`acabouEm`). */
    const acabou = dia(acabouEm(c));
    if (l.caucao === "porConfirmar") {
      itens.push({ tipo: "porConfirmar", contrato: l, valor: c.caucao, texto: `acabou a ${acabou}, sem registo de que entrou` });
      continue;
    }
    if (l.caucao === "porDevolver") {
      /* Liquidada, o valor é o que falta acertar — o que falta devolver, o
         congelado, ou a dívida por pagar —, e não a caução inteira. */
      const contas = contasDaCaucao(c);
      const texto = c.liquidacao ? textoDaCaucao(l) : `acabou a ${acabou}, por liquidar`;
      const valor = contas
        ? (contas.falta > 0 ? contas.falta : contas.congeladoPorAcertar ? contas.congelado : contas.dividaPorPagar)
        : c.caucao;
      itens.push({ tipo: "porDevolver", contrato: l, valor, texto });
      continue;
    }
    /* O que voltou neste mês: as devoluções de uma liquidação, ou a devolução
       de sempre, num contrato sem ela. Fechada neste mês conta mesmo sem
       dinheiro de volta, que é a caução retida por inteiro. */
    const fechouNoMes = c.caucaoDevolvida?.data.slice(0, 7) === mes
      && !(l.renovadoPor && caucaoPassouNaRenovacao(c, l.renovadoPor));
    const devolvido = c.liquidacao
      ? somar((c.devolucoes ?? []).filter((d) => d.data.slice(0, 7) === mes).map((d) => d.valor))
      : fechouNoMes ? c.caucaoDevolvida?.valor ?? 0 : 0;
    if (fechouNoMes || cent(devolvido) > 0) {
      const texto = l.caucao === "devolvida" ? textoDaCaucao(l) : `devolvidos ${euros(devolvido)} neste mês`;
      itens.push({ tipo: "devolvida", contrato: l, valor: devolvido, texto: texto.replace(/^./, (x) => x.toLowerCase()) });
      continue;
    }
    /* A que passou da renovação não entrou: não é caução recebida. */
    if (c.caucaoRecebidaEm?.slice(0, 7) === mes && !(l.renova && caucaoPassouNaRenovacao(l.renova, c))) {
      itens.push({ tipo: "recebida", contrato: l, valor: c.caucao, texto: `recebida a ${dia(c.caucaoRecebidaEm)}` });
    }
  }
  return itens.sort((a, b) => ORDEM_NO_CARTAO[a.tipo] - ORDEM_NO_CARTAO[b.tipo]);
}

/* --- Os filtros ------------------------------------------------------------------ */

export const FILTROS_DE_TIPO = [
  { id: "mensalidades", nome: "Mensalidades" },
  { id: "outras", nome: "Outras receitas" },
] as const;
export type FiltroDeTipo = (typeof FILTROS_DE_TIPO)[number]["id"];
export const passaNoTipo = (l: LinhaDeReceita, f: FiltroDeTipo) => (f === "mensalidades" ? l.tipo === "mensalidade" : l.tipo !== "mensalidade");

export const FILTROS_DE_ESTADO = [
  { id: "recebida", nome: "Recebidas" },
  { id: "atraso", nome: "Em atraso" },
  { id: "porVencer", nome: "Por vencer" },
] as const;
export type FiltroDeEstado = (typeof FILTROS_DE_ESTADO)[number]["id"];
/** As outras receitas entraram todas: contam como recebidas. */
export const passaNoEstado = (l: LinhaDeReceita, f: FiltroDeEstado) =>
  (l.tipo === "mensalidade" ? l.estado === f : f === "recebida");

/** O que a pesquisa procura numa linha. */
export const textoDaPesquisa = (l: LinhaDeReceita) =>
  `${tituloDaLinha(l, true)} ${legendaDaLinha(l, true)} ${l.tipo === "avulsa" ? categoriaDaReceita(l.receita.categoria).nome : ""}`;

/* --- As contas e as palavras ---------------------------------------------------- */

/** O que entrou: as mensalidades recebidas, as avulsas e as cauções retidas,
 *  com e sem comissão. Das mensalidades, o que entrou no banco: o retido na
 *  fonte vai da empresa para as Finanças (`retidoNaFonteDe`). */
export const recebidoDe = (linhas: readonly LinhaDeReceita[]) =>
  somar(linhas.filter((l) => l.tipo !== "mensalidade" || l.estado === "recebida").map((l) => l.valor));

/** O que está em atraso, pelo que devia entrar no banco: o retido na fonte
 *  nunca é dívida. */
export const emAtrasoDe = (linhas: readonly LinhaDeReceita[]) =>
  somar(linhas.filter((l) => l.tipo === "mensalidade" && l.estado === "atraso").map((l) => l.valor));

/** O que as empresas retiveram na fonte das mensalidades recebidas, que não
 *  entrou no banco: a legenda do Recebido di-lo à parte. */
export const retidoNaFonteDe = (linhas: readonly LinhaDeReceita[]) =>
  somar(linhas.flatMap((l) => (l.tipo === "mensalidade" && l.estado === "recebida" && l.retidoNaFonte ? [l.retidoNaFonte] : [])));

/** "Outubro: 13 mensalidades, 1 em atraso", por baixo do título da página. */
export function subtituloDasReceitas(mes: string, linhas: readonly LinhaDeReceita[]): string {
  const mensalidades = linhas.filter((l) => l.tipo === "mensalidade");
  const atrasadas = mensalidades.filter((l) => l.tipo === "mensalidade" && l.estado === "atraso").length;
  const partes = [`${nomeDoMes(mes)} de ${mes.slice(0, 4)}`, contagem(mensalidades.length, "mensalidade", "mensalidades")];
  if (atrasadas > 0) partes.push(`${atrasadas} em atraso`);
  return partes.join(" · ");
}

/** A mensalidade por extenso: a que diz o contrato, e o acerto, quando o há. */
export function rubricasDaMensalidade(p: Pagamento): { rotulo: string; valor: string }[] {
  const linhas = [{ rotulo: "Renda habitacional", valor: euros(p.rendaHabitacional) }];
  if (p.provisaoDeConsumos > 0) linhas.push({ rotulo: "Provisão de consumos", valor: euros(p.provisaoDeConsumos) });
  if (p.taxaDeServicos > 0) linhas.push({ rotulo: "Taxa de serviços", valor: euros(p.taxaDeServicos) });
  if (p.acertoDeConsumos) linhas.push({ rotulo: "Acerto de consumos", valor: euros(p.acertoDeConsumos) });
  linhas.push({ rotulo: "Total", valor: euros(p.acertoDeConsumos ? valorAPagar(p) : totalMensal(p)) });
  return linhas;
}

/** A seguir ao total, numa mensalidade com retenção na fonte: o que a empresa
 *  retém e o que entra no banco (ou já entrou). Sem retenção, nada: nem uma
 *  linha a zero. */
export function rubricasDaRetencao(
  l: Extract<LinhaDeReceita, { tipo: "mensalidade" }>,
): { rotulo: string; valor: string }[] {
  if (!l.retidoNaFonte) return [];
  return [
    { rotulo: ROTULO_DO_RETIDO_NA_FONTE, valor: `−${euros(l.retidoNaFonte)}` },
    { rotulo: l.estado === "recebida" ? "Entrou no banco" : "A entrar no banco", valor: euros(l.valor) },
  ];
}
