import type { Codigo } from "../dados/seed";
import { ALFABETO_DAS_LIGACOES } from "../dados/seed";
import { isoEmLisboa } from "../lib/formato";
import { json } from "../lib/linhas";
import { criarLojaDaBase, lerTodas } from "../lib/lojaDaBase";
import { erroDaBase, ligacao } from "../lib/supabase";
import type { EscritoDoCodigo, LinhaDoHistorico } from "../gestao/codigos";

/** Os códigos de acesso vistos pela gestão (caderno `2026-10-21-a-vida-da-casa.md`,
 *  decisões 11 a 15; migração `20261021152726_vida_da_casa_4_codigos.sql`).
 *
 *  **Duas leituras, e não uma.** Ao entrar, a loja lê só o que diz que códigos
 *  há, sem valores: o nome, a família, o quarto, o "Actualizado a" e a versão
 *  (`CodigoDaGestao`), que a ficha da casa lista e o "A completar" conta. Os
 *  valores e a nota lêem-se só quando a secção Acessos de uma casa se abre
 *  (`valoresDosCodigos`), dessa casa e de mais nenhuma: a gestão deixa de
 *  descarregar as chaves da organização inteira para as ter na memória sem as
 *  mostrar. A tabela não dá à API as colunas dos valores, e por isso o Realtime
 *  também não os manda: avisa só que um código mudou.
 *
 *  **Quem lê.** A base dá-os a quem gere a casa (o papel de gestor) e, na
 *  demonstração, a quem a vê; a um proprietário e ao super admin de fora não dá
 *  nenhum, e a loja fica vazia. A escrita passa pelas funções da base
 *  (`gravar_codigo`, `apagar_codigo`), que conferem tudo outra vez, com as frases
 *  de `gestao/codigos.ts`. */

/** Um código sem os valores nem a nota. */
export type CodigoDaGestao = Omit<Codigo, "campos" | "nota"> & { versao: number };

const loja = criarLojaDaBase<CodigoDaGestao[]>({
  nome: "codigos-da-gestao",
  vazio: [],
  tabelas: [{ tabela: "codigos" }],
  carregar: async (organizacao) => {
    const base = ligacao();
    const linhas = await lerTodas((de, ate) => base.from("codigos")
      .select("id, casa_id, familia, nome, unidade_id, atualizado, criado_em, versao")
      .eq("organizacao_id", organizacao).is("apagado_em", null)
      .order("id").range(de, ate));
    return linhas.map((c): CodigoDaGestao => ({
      id: c.id,
      casaId: c.casa_id,
      familia: c.familia as Codigo["familia"],
      nome: c.nome,
      ...(c.unidade_id ? { unidadeId: c.unidade_id } : {}),
      atualizado: c.atualizado,
      criadoEm: isoEmLisboa(new Date(c.criado_em)).slice(0, 10),
      versao: c.versao,
    }));
  },
});

export const useCodigosDaGestao = () => loja.use();

/** Lê outra vez os nomes e as datas, em silêncio. */
export const recarregarCodigosDaGestao = () => loja.recarregar();

/** Os valores e a nota dos códigos de uma casa, por id, com a versão a que
 *  pertencem, lidos agora pela função da base (`valores_dos_codigos`), que só os
 *  dá a quem gere a casa: a tabela não os dá à API. Lança se a base recusa ou não
 *  responde: quem pede diz-o por palavras. */
export async function valoresDosCodigos(
  casaId: string,
): Promise<Map<string, Pick<Codigo, "campos" | "nota"> & { versao: number }>> {
  const { data, error } = await ligacao().rpc("valores_dos_codigos", { casa: casaId });
  if (error) throw new Error(erroDaBase(error));
  return new Map((data ?? []).map((c) => [c.id, {
    campos: (Array.isArray(c.campos) ? c.campos : []).map((x) => {
      const campo = (x ?? {}) as { rotulo?: unknown; valor?: unknown; secreto?: unknown };
      return { rotulo: String(campo.rotulo ?? ""), valor: String(campo.valor ?? ""), secreto: campo.secreto !== false };
    }),
    ...(c.nota ? { nota: c.nota } : {}),
    versao: c.versao,
  }]));
}

export type ResultadoDoCodigo = { ok: true; id: string } | { ok: false; razao: string };

function aoAcaso(tamanho: number): string {
  const bytes = new Uint8Array(tamanho);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => ALFABETO_DAS_LIGACOES[b % ALFABETO_DAS_LIGACOES.length]).join("");
}

/** O id de um código novo, no formato que a base confere (cd- e dez símbolos).
 *  A folha tira-o uma vez, ao abrir, para um "Criar" repetido depois de uma
 *  falha de rede não o duplicar. */
export const novoIdDoCodigo = () => `cd-${aoAcaso(10)}`;

/** Cria um código (com a versão 0, que diz "não existia") ou muda um que existe
 *  (com a versão que a folha abriu). A base confere tudo outra vez e recusa por
 *  palavras; gravar o que já lá está não muda nada e não é erro. Depois de uma
 *  recusa, a loja relê-se, para a folha reaberta mostrar o código como a base o
 *  tem. Nunca rejeita. */
export async function gravarCodigo(codigo: {
  id: string;
  casaId: string;
  versao: number;
  escrito: EscritoDoCodigo;
}): Promise<ResultadoDoCodigo> {
  const { id, escrito } = codigo;
  const { error } = await ligacao().rpc("gravar_codigo", {
    codigo: json({
      id,
      casa_id: codigo.casaId,
      familia: escrito.familia,
      nome: escrito.nome.trim(),
      unidade_id: escrito.unidadeId || null,
      campos: escrito.campos.map((c) => ({ rotulo: c.rotulo.trim(), valor: c.valor, secreto: c.secreto })),
      nota: escrito.nota.trim(),
      versao: codigo.versao,
    }) as never,
  });
  await loja.recarregar();
  if (error) return { ok: false, razao: erroDaBase(error) };
  return { ok: true, id };
}

/** Apaga um código: sai dos Acessos de quem mora na casa, e a base esquece os
 *  valores dele. Nunca rejeita. */
export async function apagarCodigo(id: string, versao: number): Promise<ResultadoDoCodigo> {
  const { error } = await ligacao().rpc("apagar_codigo", { qual: id, versao_aberta: versao });
  await loja.recarregar();
  if (error) return { ok: false, razao: erroDaBase(error) };
  return { ok: true, id };
}

/** O histórico dos códigos de uma casa, do mais recente para trás, sem valores.
 *  Lança se a base recusa ou não responde. */
export async function historicoDosCodigos(casaId: string): Promise<LinhaDoHistorico[]> {
  const { data, error } = await ligacao().rpc("historico_dos_codigos", { casa: casaId });
  if (error) throw new Error(erroDaBase(error));
  return (data ?? []).map((l) => ({
    quando: l.quando,
    quem: l.quem,
    accao: l.accao as LinhaDoHistorico["accao"],
    codigo: l.codigo,
    valores: l.valores ?? [],
    outros: l.outros ?? [],
  }));
}
