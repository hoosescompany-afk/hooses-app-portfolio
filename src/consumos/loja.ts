import type { DadosDosMeses, DestinoDoLancamento, EstadoDoMes, Lancamento, MesDaCasaLido, MesDeConsumos } from "./modelo";
import { SEM_MESES, contratosDaLinha, diasEmFaltaDaLinha, faturasDaLinha } from "./modelo";
import type { Consumo } from "../dados/seed";
import { criarLojaDaBase, lerTodas } from "../lib/lojaDaBase";
import { erroDaBase, ligacao } from "../lib/supabase";
import type { Database } from "../lib/tiposDaBase";

/** Os meses de consumos fechados e os lançamentos do excedente (`consumos/modelo.ts`).
 *
 *  **Na base de dados**, nas tabelas `meses_de_consumos` e `lancamentos_de_consumos`
 *  (migração `20261027162355_excedente_3_meses_e_lancamentos.sql`), que só as
 *  funções da base escrevem; em memória (`lib/lojaDaBase.ts`). **Quem lê** diz a
 *  base: a gestão os da organização; quem assina um contrato, os lançamentos dele,
 *  e nenhum mês (a conta da casa, com a parte dos vizinhos, é da gestão). De cada
 *  mês das casas onde tem contrato, o residente recebe só o total facturado e o
 *  limite da casa, fechado ou não, pela função `meses_das_minhas_casas` (decisão
 *  16; migração `20261027185850_excedente_6_os_meses_do_residente.sql`), que à
 *  gestão de uma organização normal não dá nada. Ouve também as facturas: um mês
 *  por fechar muda com elas. */

type LinhaDoMes = Database["public"]["Tables"]["meses_de_consumos"]["Row"];
type LinhaDoLancamento = Database["public"]["Tables"]["lancamentos_de_consumos"]["Row"];

const COLUNAS_DOS_MESES = "id, casa_id, mes, vez, total, limite, nao_atribuido, consumos, dias_em_falta, motivo, faturas, contratos, origem, fechado_em, desfeito_em";
const COLUNAS_DOS_LANCAMENTOS = "id, mes_id, contrato_id, dias, parte, limite, excedente, lancado, destino, renda_contrato_id, renda_mes, caucao_contrato_id, reencaminhado_em, na_liquidacao, no_acerto";

const mesDaLinha = (l: Omit<LinhaDoMes, "organizacao_id">): MesDeConsumos => ({
  id: l.id,
  casaId: l.casa_id,
  mes: l.mes.slice(0, 7),
  vez: l.vez,
  total: Number(l.total),
  limite: Number(l.limite),
  naoAtribuido: Number(l.nao_atribuido),
  consumos: l.consumos as Consumo[],
  diasEmFalta: diasEmFaltaDaLinha(l.dias_em_falta),
  ...(l.motivo ? { motivo: l.motivo } : {}),
  faturas: faturasDaLinha(l.faturas),
  contratos: contratosDaLinha(l.contratos),
  origem: l.origem,
  fechadoEm: l.fechado_em,
  ...(l.desfeito_em ? { desfeitoEm: l.desfeito_em } : {}),
});

const lancamentoDaLinha = (l: Omit<LinhaDoLancamento, "organizacao_id">): Lancamento => ({
  id: l.id,
  mesId: l.mes_id,
  contratoId: l.contrato_id,
  dias: l.dias,
  parte: Number(l.parte),
  limite: Number(l.limite),
  excedente: Number(l.excedente),
  lancado: Number(l.lancado),
  ...(l.destino ? { destino: l.destino as DestinoDoLancamento } : {}),
  ...(l.renda_contrato_id ? { rendaContratoId: l.renda_contrato_id } : {}),
  ...(l.renda_mes ? { rendaMes: l.renda_mes } : {}),
  ...(l.caucao_contrato_id ? { caucaoContratoId: l.caucao_contrato_id } : {}),
  ...(l.reencaminhado_em ? { reencaminhadoEm: l.reencaminhado_em } : {}),
  ...(l.na_liquidacao ? { naLiquidacao: l.na_liquidacao } : {}),
  ...(l.no_acerto !== null ? { noAcerto: l.no_acerto } : {}),
});

type LinhaDaCasa = Database["public"]["Functions"]["meses_das_minhas_casas"]["Returns"][number];

const ESTADOS: readonly EstadoDoMes[] = ["fechado", "completo", "provisorio", "semAcerto"];

const daCasaDaLinha = (l: LinhaDaCasa): MesDaCasaLido => ({
  casaId: l.casa_id,
  mes: l.mes.slice(0, 7),
  /* A função devolve nulos num mês por fechar, que os tipos gerados não dizem. */
  ...(l.id !== null ? { id: Number(l.id) } : {}),
  ...(l.vez !== null ? { vez: l.vez } : {}),
  total: Number(l.total),
  limite: Number(l.limite),
  ...(l.fechado_em ? { fechadoEm: l.fechado_em } : {}),
  /* Um estado que a app não conhece lê-se como provisório: nunca se cobra por ele. */
  estado: ESTADOS.includes(l.estado as EstadoDoMes) ? (l.estado as EstadoDoMes) : "provisorio",
  falta: diasEmFaltaDaLinha(l.falta),
});

const loja = criarLojaDaBase<DadosDosMeses>({
  nome: "meses-de-consumos",
  vazio: SEM_MESES,
  tabelas: [{ tabela: "meses_de_consumos" }, { tabela: "lancamentos_de_consumos" }, { tabela: "faturas" }],
  carregar: async (organizacao) => {
    const [meses, lancamentos, daCasa] = await Promise.all([
      lerTodas<Omit<LinhaDoMes, "organizacao_id">>((de, ate) => ligacao().from("meses_de_consumos")
        .select(COLUNAS_DOS_MESES).eq("organizacao_id", organizacao).order("id").range(de, ate)),
      lerTodas<Omit<LinhaDoLancamento, "organizacao_id">>((de, ate) => ligacao().from("lancamentos_de_consumos")
        .select(COLUNAS_DOS_LANCAMENTOS).eq("organizacao_id", organizacao).order("id").range(de, ate)),
      lerTodas<LinhaDaCasa>((de, ate) => ligacao().rpc("meses_das_minhas_casas", { organizacao }).range(de, ate)),
    ]);
    return {
      meses: meses.map(mesDaLinha),
      lancamentos: lancamentos.map(lancamentoDaLinha),
      daCasa: daCasa.map(daCasaDaLinha),
    };
  },
});

/** Os meses fechados e os lançamentos que quem está na sessão pode ver. */
export const useMesesDeConsumos = () => loja.use();
export const lerMesesDeConsumos = () => loja.ler();
/** Lê outra vez da base, depois de um gesto que mudou onde os lançamentos
 *  entraram (a liquidação da caução, um acerto do valor congelado). */
export const recarregarMesesDeConsumos = () => loja.recarregar();

/** "Fechar com dias em falta" (decisão 6): o único fecho que a gestão faz à mão,
 *  quando uma factura não vai chegar. A base confere tudo outra vez e diz as
 *  recusas por palavras. */
export async function fecharComDiasEmFalta(
  casaId: string, mes: string, motivo: string,
): Promise<{ ok: true } | { ok: false; razao: string }> {
  try {
    const { error } = await ligacao().rpc("fechar_com_dias_em_falta", { casa: casaId, mes, motivo });
    if (error) return { ok: false, razao: erroDaBase(error) };
  } catch (causa) {
    return { ok: false, razao: erroDaBase(causa) };
  }
  void loja.recarregar();
  return { ok: true };
}
