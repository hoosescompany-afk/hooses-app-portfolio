import { criarLojaDaBase } from "../lib/lojaDaBase";
import { erroDaBase, ligacao } from "../lib/supabase";

/** A comissão de gestão: a percentagem da renda habitacional cobrada que a
 *  gestora cobra ao senhorio, e o IVA dela (caderno
 *  `docs/cadernos/2026-10-12-relatorios.md`, pontos 2 e 3).
 *
 *  **A percentagem é da organização, e cada senhorio e cada casa podem ter a
 *  sua**, desde 13 de outubro de 2026 (o Bruno: "posso querer cobrar uma
 *  comissão diferente para cada senhorio e para cada casa"). Numa casa vale a
 *  dela; sem ela, a do primeiro dos seus senhorios, pela ordem do contrato, que
 *  tenha a sua; sem nenhuma, a da organização (`comissaoDaCasa`). O IVA é um só,
 *  da organização. Os relatórios lêem-na por `comissaoDaCasa`, e a ficha da casa
 *  e as Definições mudam-na pelas ações daqui.
 *
 *  **Guarda-se na base**: a percentagem e o IVA em colunas da organização
 *  (`comissao_percentagem`, `comissao_iva`, 10 % e 23 % quando a organização
 *  nasce), e as próprias numa tabela que só a gestão lê (`comissoes_proprias`,
 *  uma linha por casa ou por senhorio que a tem): um inquilino lê a casa onde
 *  mora e os senhorios dela, e não deve ler o que a gestão lhes cobra. Em
 *  memória como as outras lojas da base (`lib/lojaDaBase.ts`). */

export type Comissao = {
  /** A percentagem da organização, de 0 a 100. */
  percentagem: number;
  /** O IVA sobre a comissão, de 0 a 100. Zero numa gestora isenta. */
  iva: number;
  /** A percentagem de cada casa que tem a sua, pelo id. */
  porCasa: Record<string, number>;
  /** A percentagem de cada senhorio que tem a sua, pelo id do proprietário. */
  porProprietario: Record<string, number>;
};

/** O que vale sem nada guardado: 10 %, a do ecrã de referência, e o IVA à
 *  taxa normal do continente. */
export const COMISSAO_DO_EXEMPLO: Comissao = { percentagem: 10, iva: 23, porCasa: {}, porProprietario: {} };

const ePercentagem = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 100;

const loja = criarLojaDaBase<Comissao>({
  nome: "comissao",
  vazio: COMISSAO_DO_EXEMPLO,
  tabelas: [{ tabela: "organizacoes", coluna: "id" }, { tabela: "comissoes_proprias" }],
  carregar: async (organizacao) => {
    const base = ligacao();
    const [daOrganizacao, proprias] = await Promise.all([
      base.from("organizacoes").select("comissao_percentagem, comissao_iva").eq("id", organizacao).maybeSingle(),
      base.from("comissoes_proprias").select("casa_id, proprietario_id, percentagem").eq("organizacao_id", organizacao),
    ]);
    const erro = daOrganizacao.error ?? proprias.error;
    if (erro) throw new Error(erroDaBase(erro));
    /* Um inquilino não lê a linha da organização nem as próprias: a comissão é
       da gestão, e ele fica com a do exemplo, que nenhuma página dele mostra. */
    if (!daOrganizacao.data) return COMISSAO_DO_EXEMPLO;
    const porCasa: Record<string, number> = {};
    const porProprietario: Record<string, number> = {};
    for (const linha of proprias.data ?? []) {
      const valor = Number(linha.percentagem);
      if (!ePercentagem(valor)) continue;
      if (linha.casa_id) porCasa[linha.casa_id] = valor;
      else if (linha.proprietario_id) porProprietario[linha.proprietario_id] = valor;
    }
    return {
      percentagem: Number(daOrganizacao.data.comissao_percentagem),
      iva: Number(daOrganizacao.data.comissao_iva),
      porCasa,
      porProprietario,
    };
  },
});

/** A comissão, agora. */
export const lerComissao = () => loja.ler();

/** A comissão, e um novo render sempre que muda, neste aparelho ou noutro. */
export function useComissao(): Comissao {
  return loja.use();
}

/** Uma percentagem escrita como se escreveu: "10 %", "12,5 %". Não é a
 *  `percentagem` de `formato.ts`, que recebe uma fracção e arredonda às
 *  unidades: a comissão de um contrato não se arredonda. */
export const taxa = (v: number) => `${v.toLocaleString("pt-PT", { maximumFractionDigits: 2 })}\u202F%`;

/** O valor como se escreve num campo: "10", "12,5". */
export const percentagemEscrita = (v: number) => v.toLocaleString("pt-PT", { maximumFractionDigits: 2, useGrouping: false });

/** De onde vem a percentagem de uma casa. */
export type OrigemDaComissao =
  | { de: "casa" }
  | { de: "senhorio"; proprietarioId: string }
  | { de: "organizacao" };

/** A percentagem que vale numa casa, e de onde vem: a dela; sem ela, a do
 *  primeiro dos `proprietarios` (os ids, pela ordem do contrato) que tenha a
 *  sua; sem nenhuma, a da organização. `daCasa` diz só se é a dela. */
export function comissaoDaCasa(
  c: Comissao, casaId: string, proprietarios: readonly string[] = [],
): { percentagem: number; daCasa: boolean; origem: OrigemDaComissao } {
  const daCasa = c.porCasa[casaId];
  if (daCasa !== undefined) return { percentagem: daCasa, daCasa: true, origem: { de: "casa" } };
  const senhorio = proprietarios.find((id) => c.porProprietario[id] !== undefined);
  if (senhorio) {
    return { percentagem: c.porProprietario[senhorio], daCasa: false, origem: { de: "senhorio", proprietarioId: senhorio } };
  }
  return { percentagem: c.percentagem, daCasa: false, origem: { de: "organizacao" } };
}

/** Os senhorios de uma casa com comissões próprias diferentes umas das outras:
 *  vale a do primeiro, e a ficha da casa di-lo. */
export function senhoriosEmDesacordo(c: Comissao, proprietarios: readonly string[]): boolean {
  const deles = proprietarios.filter((id) => c.porProprietario[id] !== undefined).map((id) => c.porProprietario[id]);
  return new Set(deles).size > 1;
}

/* --- Escrever -------------------------------------------------------------------- */

/** O que se escreve num campo de percentagem, lido: "10", "12,5", "7.5 %".
 *  `null` quando não é um número de 0 a 100 com duas casas no máximo. */
export function lerPercentagem(texto: string): number | null {
  const limpo = texto.replace(/%/g, "").replace(/\s/g, "").replace(",", ".");
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(limpo)) return null;
  const valor = Number(limpo);
  return ePercentagem(valor) ? valor : null;
}

/** A razão de um campo de percentagem não servir, com as palavras dos
 *  pop-ups; `null` quando serve. */
export function problemaDaPercentagem(texto: string, oQue: "comissão" | "IVA"): string | null {
  if (texto.trim() === "") return oQue === "IVA" ? "Escreva a taxa do IVA. Uma gestora isenta escreve 0." : "Escreva a percentagem da comissão.";
  return lerPercentagem(texto) === null ? "Escreva um número de 0 a 100, com duas casas decimais no máximo." : null;
}

export type FeitoNaComissao = { ok: true; frase: string } | { ok: false; razao: string };

const AINDA_NAO = "Os dados da organização ainda não chegaram. Tente outra vez daqui a pouco.";

/** A percentagem e o IVA da organização. As casas com a sua ficam com a sua. */
export async function definirComissaoDaOrganizacao(escrita: { percentagem: string; iva: string }): Promise<FeitoNaComissao> {
  const percentagem = lerPercentagem(escrita.percentagem);
  const iva = lerPercentagem(escrita.iva);
  if (percentagem === null) return { ok: false, razao: problemaDaPercentagem(escrita.percentagem, "comissão")! };
  if (iva === null) return { ok: false, razao: problemaDaPercentagem(escrita.iva, "IVA")! };
  const organizacao = loja.organizacao();
  if (!organizacao) return { ok: false, razao: AINDA_NAO };
  const antes = lerComissao();
  if (antes.percentagem === percentagem && antes.iva === iva) return { ok: true, frase: "A comissão ficou como estava." };
  try {
    /* Com a linha que a base gravou de volta: uma escrita que as regras de
       acesso não deixam passar não dá erro, muda zero linhas. */
    const { data, error } = await ligacao().from("organizacoes")
      .update({ comissao_percentagem: percentagem, comissao_iva: iva }).eq("id", organizacao)
      .select("comissao_percentagem, comissao_iva");
    if (error) return { ok: false, razao: erroDaBase(error) };
    if (data?.length !== 1) return { ok: false, razao: "Não foi possível mudar a comissão desta organização." };
  } catch (causa) {
    return { ok: false, razao: erroDaBase(causa) };
  }
  loja.mudar((atual) => ({ ...atual, percentagem, iva }));
  const proprias = Object.keys(antes.porCasa).length + Object.keys(antes.porProprietario).length;
  return {
    ok: true,
    frase: proprias > 0
      ? "A comissão mudou. As casas e os senhorios com percentagem própria ficam com a sua."
      : "A comissão mudou. Os relatórios passam a contá-la assim, também nos meses que já passaram.",
  };
}

/** Grava, ou apaga com `null`, a percentagem própria de uma casa ou de um
 *  senhorio: uma linha por cada, que se muda quando já existe. */
async function gravarPropria(
  coluna: "casa_id" | "proprietario_id", id: string, percentagem: number | null, existia: boolean,
): Promise<string | null> {
  const organizacao = loja.organizacao();
  if (!organizacao) return AINDA_NAO;
  try {
    const tabela = ligacao().from("comissoes_proprias");
    const { error } = percentagem === null
      ? await tabela.delete().eq(coluna, id).eq("organizacao_id", organizacao)
      : existia
        ? await tabela.update({ percentagem, mudada_em: new Date().toISOString() }).eq(coluna, id).eq("organizacao_id", organizacao)
        : await tabela.insert(coluna === "casa_id"
          ? { organizacao_id: organizacao, casa_id: id, percentagem }
          : { organizacao_id: organizacao, proprietario_id: id, percentagem });
    return error ? erroDaBase(error) : null;
  } catch (causa) {
    return erroDaBase(causa);
  }
}

/** A percentagem de um senhorio, que vale em todas as casas dele que não têm a
 *  sua; `null` volta à da organização. */
export async function definirComissaoDoSenhorio(proprietarioId: string, texto: string | null): Promise<FeitoNaComissao> {
  const antes = lerComissao();
  const percentagem = texto === null ? null : lerPercentagem(texto);
  if (texto !== null && percentagem === null) return { ok: false, razao: problemaDaPercentagem(texto, "comissão")! };
  const tinha = antes.porProprietario[proprietarioId];
  if ((tinha ?? null) === percentagem) return { ok: true, frase: "A comissão ficou como estava." };
  const razao = await gravarPropria("proprietario_id", proprietarioId, percentagem, tinha !== undefined);
  if (razao) return { ok: false, razao };
  loja.mudar((atual) => {
    const porProprietario = { ...atual.porProprietario };
    if (percentagem === null) delete porProprietario[proprietarioId];
    else porProprietario[proprietarioId] = percentagem;
    return { ...atual, porProprietario };
  });
  return percentagem === null
    ? { ok: true, frase: "O senhorio passou a usar a comissão da organização, nas casas dele que não têm a sua." }
    : {
      ok: true,
      frase: "A comissão do senhorio mudou, em todas as casas dele que não têm a sua. Os relatórios passam a contá-la assim, também nos meses que já passaram.",
    };
}

/** A percentagem de uma casa; `null` volta à do senhorio, ou à da organização. */
export async function definirComissaoDaCasa(casaId: string, texto: string | null): Promise<FeitoNaComissao> {
  const antes = lerComissao();
  const percentagem = texto === null ? null : lerPercentagem(texto);
  if (texto !== null && percentagem === null) return { ok: false, razao: problemaDaPercentagem(texto, "comissão")! };
  const tinha = antes.porCasa[casaId];
  if ((tinha ?? null) === percentagem) return { ok: true, frase: "A comissão ficou como estava." };
  const razao = await gravarPropria("casa_id", casaId, percentagem, tinha !== undefined);
  if (razao) return { ok: false, razao };
  loja.mudar((atual) => {
    const porCasa = { ...atual.porCasa };
    if (percentagem === null) delete porCasa[casaId];
    else porCasa[casaId] = percentagem;
    return { ...atual, porCasa };
  });
  return percentagem === null
    ? { ok: true, frase: "Esta casa deixou de ter comissão própria." }
    : { ok: true, frase: "A comissão desta casa mudou. Os relatórios passam a contá-la assim, também nos meses que já passaram." };
}
