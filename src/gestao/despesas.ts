import type { Casa } from "../dados/seed";
import { CATEGORIAS, QUEM_PAGA, categoriaDe, lancamentos, total, vezesDaRegular } from "../despesas/modelo";
import type { CategoriaDeDespesa, Despesa, DespesaRegular, Lancamento, QuemPaga } from "../despesas/modelo";
import { contagem, euros, nomeDoMes } from "../lib/formato";
import { fichaDaOcorrencia } from "./manutencao";
import type { VistaDaGestao } from "./dados";
import { nomeDaGestora } from "../organizacao/gestora";
import { fraseSemPlano, prestacaoNoMes, ultimaPrestacao } from "../creditos/modelo";
import type { Credito } from "../creditos/modelo";

/** As despesas vistas pela gestão: cada linha com a casa, o sítio, quem paga
 *  por extenso, a ocorrência e o contrato a que está ligada. Caderno
 *  `docs/cadernos/2026-10-12-despesas.md`.
 *
 *  Só as das casas que este utilizador gere: uma despesa de outra casa não
 *  passa, como nas outras listas. Tudo o que a página escreve sai daqui. */

type Vista = Pick<VistaDaGestao, "casas" | "linhasDasCasas" | "unidades" | "contratos" | "ocorrencias" | "entidadeGestora">;

export type LinhaDeDespesa = {
  lancamento: Lancamento;
  casa: Casa;
  /** "Lavandaria", "Quarto 5", "A casa em geral". */
  onde: string;
  /** Quem paga, por extenso: "Senhorio", "Alberto Sousa", "Hooses, Lda.". */
  quem: string;
  contrato?: { id: string; nomes: string[]; quarto: string };
  ocorrencia?: { id: string; assunto: string; para: string };
  regular?: DespesaRegular;
  /** Só na prestação de um crédito, que se conta da lista dos créditos da casa e
   *  não se guarda nas despesas (`prestacoesDoMes`). */
  doCredito?: DoCredito;
};

/** A prestação de um mês: o crédito, o número dela e, com o plano, os juros, o
 *  capital e o que fica em dívida depois dela; sem plano, a frase do que falta.
 *  `ultima` é o dia da última prestação, quando se sabe. */
export type DoCredito = {
  credito: Credito;
  numero: number;
  de?: number;
  juros?: number;
  capital?: number;
  emDivida?: number;
  ultima: string | null;
  semPlano: string | null;
};

/** O sítio de uma despesa, como se lê. */
export function ondeDaDespesa(d: Pick<Despesa, "casaId" | "zonaId" | "unidadeId">, vista: Pick<Vista, "linhasDasCasas" | "unidades">) {
  if (d.zonaId) {
    const zona = vista.linhasDasCasas.find((l) => l.casa.id === d.casaId)?.espacosEEquipamentos.find((z) => z.id === d.zonaId);
    return zona?.nome ?? "Um espaço que já não existe";
  }
  if (d.unidadeId) return vista.unidades.find((u) => u.unidade.id === d.unidadeId)?.unidade.nome ?? "Um quarto que já não existe";
  return "A casa em geral";
}

/** As linhas de um conjunto de lançamentos, só das casas desta vista. */
export function linhasDeDespesas(
  linhas: readonly Lancamento[],
  regulares: readonly DespesaRegular[],
  vista: Vista,
): LinhaDeDespesa[] {
  return linhas.flatMap((l) => {
    const casa = vista.casas.find((c) => c.id === l.casaId);
    if (!casa) return [];
    const doContrato = l.contratoId ? vista.contratos.find((c) => c.contrato.id === l.contratoId) : undefined;
    const contrato = doContrato
      ? { id: doContrato.contrato.id, nomes: doContrato.titulares.map((t) => t.nome), quarto: doContrato.unidade.nome }
      : undefined;
    const daOcorrencia = l.ocorrenciaId ? vista.ocorrencias.find((o) => o.id === l.ocorrenciaId) : undefined;
    return [{
      lancamento: l,
      casa,
      onde: ondeDaDespesa(l, vista),
      quem: quemPagaPorExtenso(l.quemPaga, contrato, nomeDaGestora(vista.entidadeGestora)),
      contrato,
      ocorrencia: daOcorrencia
        ? { id: daOcorrencia.id, assunto: daOcorrencia.assunto, para: fichaDaOcorrencia(daOcorrencia.id) }
        : undefined,
      regular: l.regularId ? regulares.find((r) => r.id === l.regularId) : undefined,
    }];
  });
}

/** "Senhorio", o nome de quem paga quando é um inquilino, ou a gestora. */
export function quemPagaPorExtenso(quem: QuemPaga, contrato: { nomes: string[] } | undefined, gestora: string) {
  if (quem === "inquilino") return contrato && contrato.nomes.length > 0 ? contrato.nomes.join(" e ") : "Inquilino";
  if (quem === "gestora") return gestora;
  return "Senhorio";
}

/** As linhas de um mês ("AAAA-MM"), da mais recente para trás. */
export function despesasDoMes(
  juncao: { despesas: readonly Despesa[]; regulares: readonly DespesaRegular[] },
  mes: string,
  hoje: string,
  vista: Vista,
) {
  const ultimo = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0).getDate();
  return linhasDeDespesas(
    lancamentos(juncao.despesas, juncao.regulares, `${mes}-01`, `${mes}-${String(ultimo).padStart(2, "0")}`, hoje),
    juncao.regulares,
    vista,
  );
}

/* --- As prestações dos créditos ------------------------------------------------- */

const PREFIXO_DO_CREDITO = "credito:";

/** O id de uma prestação na lista e no endereço: `credito:<id do crédito>@<mês>`. */
export const idDaPrestacao = (creditoId: string, mes: string) => `${PREFIXO_DO_CREDITO}${creditoId}@${mes}`;

/** A prestação de cada crédito das casas desta vista num mês ("AAAA-MM"), como
 *  uma linha da lista (caderno `2026-10-30-creditos.md`, decisão 6): da categoria
 *  Créditos, do senhorio, "A casa em geral", com o nome do crédito. Conta-se da
 *  lista dos créditos (`prestacaoNoMes`), e não se guarda: muda-se na ficha da
 *  casa, e não aqui. Um mês só a conta quando o dia dela já chegou (`hoje`).
 *
 *  **Só para a página das Despesas**, que é o que se gasta. Os Relatórios lêem os
 *  créditos da lista, com os juros no resultado e o capital no fluxo de caixa; se
 *  os lessem também daqui, contavam duas vezes. Por isso fica fora de
 *  `despesasDoMes`. */
export function prestacoesDoMes(
  creditos: readonly Credito[],
  mes: string,
  hoje: string,
  vista: Pick<Vista, "casas">,
): LinhaDeDespesa[] {
  return creditos.flatMap((credito) => {
    const casa = vista.casas.find((c) => c.id === credito.casaId);
    if (!casa) return [];
    const noMes = prestacaoNoMes(credito, mes, hoje);
    if (!noMes) return [];
    return [{
      lancamento: {
        id: idDaPrestacao(credito.id, mes),
        casaId: casa.id,
        categoria: "creditos",
        descricao: credito.nome,
        valor: noMes.valor,
        quemPaga: "senhorio",
        autor: "Créditos da casa",
        criadaEm: `${credito.primeiraPrestacao}T00:00`,
        data: noMes.dia,
        naoFeita: false,
      },
      casa,
      onde: "A casa em geral",
      quem: quemPagaPorExtenso("senhorio", undefined, ""),
      doCredito: {
        credito,
        numero: noMes.numero,
        ...(noMes.de ? { de: noMes.de } : {}),
        ...(noMes.juros !== undefined ? { juros: noMes.juros, capital: noMes.capital, emDivida: noMes.emDivida } : {}),
        ultima: ultimaPrestacao(credito),
        semPlano: fraseSemPlano(credito),
      },
    }];
  });
}

/** A linha da prestação pelo id da lista (`credito:<crédito>@<mês>`), para a
 *  ficha que se abre pelo endereço de outro mês (uma ligação dos Relatórios). */
export function prestacaoPeloId(
  id: string,
  creditos: readonly Credito[],
  hoje: string,
  vista: Pick<Vista, "casas">,
): LinhaDeDespesa | undefined {
  const m = id.startsWith(PREFIXO_DO_CREDITO) ? /^(.+)@(\d{4}-(?:0[1-9]|1[0-2]))$/.exec(id.slice(PREFIXO_DO_CREDITO.length)) : null;
  if (!m) return undefined;
  return prestacoesDoMes(creditos.filter((c) => c.id === m[1]), m[2], hoje, vista)[0];
}

/** As linhas do mês na página: as despesas e, junto delas, as prestações dos
 *  créditos, pela ordem da lista (do dia mais recente para trás). */
export function despesasEPrestacoesDoMes(
  juncao: { despesas: readonly Despesa[]; regulares: readonly DespesaRegular[] },
  creditos: readonly Credito[],
  mes: string,
  hoje: string,
  vista: Vista,
) {
  return [...despesasDoMes(juncao, mes, hoje, vista), ...prestacoesDoMes(creditos, mes, hoje, vista)]
    .sort((x, y) => y.lancamento.data.localeCompare(x.lancamento.data) || x.lancamento.descricao.localeCompare(y.lancamento.descricao));
}

/** Se a linha conta como regular nos números de cima: as vezes de uma regular e
 *  as prestações dos créditos, que também se repetem todos os meses. */
export const eRegular = (l: LinhaDeDespesa) => Boolean(l.lancamento.regularId || l.doCredito);

/* --- Os filtros --------------------------------------------------------------- */

export const FILTROS_DE_CATEGORIA = CATEGORIAS.map((c) => ({ id: c.id, nome: c.nome }));
export const FILTROS_DE_QUEM_PAGA = QUEM_PAGA.map((q) => ({ id: q.id, nome: q.nome }));
export const passaNaCategoria = (l: LinhaDeDespesa, id: CategoriaDeDespesa) => l.lancamento.categoria === id;
export const passaEmQuemPaga = (l: LinhaDeDespesa, id: QuemPaga) => l.lancamento.quemPaga === id;

/** O que a pesquisa encontra numa despesa: o que foi, o fornecedor, a casa, o
 *  sítio, a categoria, quem paga e a ocorrência. */
export const textoDaPesquisa = (l: LinhaDeDespesa) => [
  l.lancamento.descricao, l.lancamento.fornecedor ?? "", l.casa.nome, l.onde,
  categoriaDe(l.lancamento.categoria).nome, l.quem, l.ocorrencia?.assunto ?? "",
].join(" ");

/* --- As palavras --------------------------------------------------------------- */

/** "Outubro de 2026 · 612,30 € em 23 despesas". */
export function subtituloDasDespesas(mes: string, linhas: readonly LinhaDeDespesa[]) {
  const contadas = linhas.filter((l) => !l.lancamento.naoFeita);
  return `${nomeDoMes(mes)} de ${mes.slice(0, 4)} · ${euros(total(contadas.map((l) => l.lancamento)))} em `
    + contagem(contadas.length, "despesa", "despesas");
}

/** O que soma por quem paga, num conjunto de linhas. */
export const totalDe = (linhas: readonly LinhaDeDespesa[], filtro: (l: LinhaDeDespesa) => boolean = () => true) =>
  total(linhas.filter(filtro).map((l) => l.lancamento));

/* --- A manutenção e a limpeza de uma casa, para a Utilização ------------------ */

/** Os meses ("AAAA-MM") dos últimos `quantos`, do mais antigo ao de agora. */
export function ultimosMeses(hoje: string, quantos: number) {
  const d = new Date(Number(hoje.slice(0, 4)), Number(hoje.slice(5, 7)) - 1, 1);
  return Array.from({ length: quantos }, (_, i) => {
    const m = new Date(d.getFullYear(), d.getMonth() - (quantos - 1 - i), 1);
    return `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, "0")}`;
  });
}

/** As linhas de uma casa entre o primeiro dia de um mês e hoje. */
export function despesasDaCasa(
  juncao: { despesas: readonly Despesa[]; regulares: readonly DespesaRegular[] },
  casaId: string,
  desdeOMes: string,
  hoje: string,
  vista: Vista,
) {
  return linhasDeDespesas(
    lancamentos(
      juncao.despesas.filter((d) => d.casaId === casaId),
      juncao.regulares.filter((r) => r.casaId === casaId),
      `${desdeOMes}-01`,
      hoje,
      hoje,
    ),
    juncao.regulares,
    vista,
  );
}

/** Onde se gasta: o total por sítio, do que mais custou para o que menos. */
export function porSitio(linhas: readonly LinhaDeDespesa[]) {
  const mapa = new Map<string, { onde: string; total: number; vezes: number }>();
  for (const l of linhas) {
    if (l.lancamento.naoFeita) continue;
    const atual = mapa.get(l.onde) ?? { onde: l.onde, total: 0, vezes: 0 };
    atual.total = Math.round((atual.total + l.lancamento.valor) * 100) / 100;
    atual.vezes++;
    mapa.set(l.onde, atual);
  }
  return [...mapa.values()].sort((a, b) => b.total - a.total);
}

/** As limpezas regulares de uma casa, mês a mês: as previstas pelas regras e as
 *  feitas, para o idioma "realizado face a meta" da lei dos gráficos. */
export function limpezasPorMes(regulares: readonly DespesaRegular[], meses: readonly string[], hoje: string) {
  return meses.map((mes) => regulares.reduce(
    (soma, r) => {
      const { previstas, feitas } = vezesNoMes(r, mes, hoje);
      return { mes, previstas: soma.previstas + previstas, feitas: soma.feitas + feitas };
    },
    { mes, previstas: 0, feitas: 0 },
  ));
}

/** As vezes de uma regular num mês, já passadas, e quantas se fizeram. */
export function vezesNoMes(regular: DespesaRegular, mes: string, hoje: string) {
  const ultimo = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0).getDate();
  const vezes = vezesDaRegular(regular, `${mes}-01`, `${mes}-${String(ultimo).padStart(2, "0")}`, hoje);
  return { previstas: vezes.length, feitas: vezes.filter((v) => !regular.naoFeitas.includes(v)).length };
}
