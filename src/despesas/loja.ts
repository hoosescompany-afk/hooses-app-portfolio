import { useMemo } from "react";
import { ALFABETO_DAS_LIGACOES } from "../dados/seed";
import { isoLocal } from "../lib/formato";
import { criarLojaDaBase, lerTodas } from "../lib/lojaDaBase";
import { erroDaBase, ligacao } from "../lib/supabase";
import type { Database } from "../lib/tiposDaBase";
import { lerEscrita, problemasDaDespesa } from "./modelo";
import type { CategoriaDeDespesa, Despesa, DespesaEscrita, DespesaRegular, Frequencia, QuemPaga } from "./modelo";

/** Onde vivem as despesas: **na base de dados**, desde a fase 5 da passagem ao
 *  servidor (migração `20261013071006_dinheiro_e_organizacao.sql`), nas tabelas
 *  `despesas` (as avulsas) e `despesas_regulares`, da organização em que se
 *  está, em memória (`lib/lojaDaBase.ts`), com o Realtime a trazer o que outro
 *  aparelho mudou. Só a gestão lhes chega.
 *
 *  **Todos lêem daqui** (`lerDespesas`, `useDespesas`): a página das Despesas, a
 *  ficha de uma ocorrência, a ficha da casa, a Utilização e os Relatórios. As
 *  vezes de uma regular continuam a contar-se, e não a guardar-se — só as não
 *  feitas são um facto (`nao_feitas`).
 *
 *  Cada ação confere a escrita com as regras de `modelo.ts` antes de enviar, com
 *  as mesmas palavras, e só muda a memória depois de a base a aceitar. Nenhuma
 *  rejeita: uma recusa vem com a razão, por palavras. As da demonstração são as
 *  do exemplo (`despesas/exemplo.ts`), que o `scripts/demonstracao.mjs` escreve
 *  na base. */

type LinhaDaDespesa = Database["public"]["Tables"]["despesas"]["Row"];
type LinhaDaRegular = Database["public"]["Tables"]["despesas_regulares"]["Row"];

export type DespesasDaJuncao = { despesas: Despesa[]; regulares: DespesaRegular[] };

const VAZIO: DespesasDaJuncao = { despesas: [], regulares: [] };

/* --- A conversão ----------------------------------------------------------------- */

function comumDaLinha(l: LinhaDaDespesa | LinhaDaRegular) {
  return {
    casaId: l.casa_id,
    categoria: l.categoria as CategoriaDeDespesa,
    descricao: l.descricao,
    valor: Number(l.valor),
    quemPaga: l.quem_paga as QuemPaga,
    ...(l.contrato_id ? { contratoId: l.contrato_id } : {}),
    ...(l.zona_id ? { zonaId: l.zona_id } : {}),
    ...(l.unidade_id ? { unidadeId: l.unidade_id } : {}),
    ...(l.fornecedor ? { fornecedor: l.fornecedor } : {}),
    autor: l.autor,
    criadaEm: l.criada_em,
  };
}

const despesaDaLinha = (l: LinhaDaDespesa): Despesa => ({
  ...comumDaLinha(l), id: l.id, data: l.data, ...(l.ocorrencia_id ? { ocorrenciaId: l.ocorrencia_id } : {}),
});

const regularDaLinha = (l: LinhaDaRegular): DespesaRegular => ({
  ...comumDaLinha(l), id: l.id, frequencia: l.frequencia as Frequencia, desde: l.desde,
  ...(l.ate ? { ate: l.ate } : {}), naoFeitas: [...(l.nao_feitas ?? [])].sort(),
});

/** A parte comum como a linha a guarda: o que falta vai a `null`, para uma
 *  mudança o apagar. */
function comumParaALinha(d: Despesa | DespesaRegular) {
  return {
    casa_id: d.casaId,
    categoria: d.categoria,
    descricao: d.descricao,
    valor: d.valor,
    quem_paga: d.quemPaga,
    contrato_id: d.contratoId ?? null,
    zona_id: d.zonaId ?? null,
    unidade_id: d.unidadeId ?? null,
    fornecedor: d.fornecedor ?? null,
    autor: d.autor,
    criada_em: d.criadaEm,
  };
}

const despesaParaALinha = (d: Despesa) => ({
  ...comumParaALinha(d), data: d.data, ocorrencia_id: d.ocorrenciaId ?? null,
});

const regularParaALinha = (r: DespesaRegular) => ({
  ...comumParaALinha(r), frequencia: r.frequencia, desde: r.desde, ate: r.ate ?? null, nao_feitas: r.naoFeitas,
});

/* --- A loja ---------------------------------------------------------------------- */

const loja = criarLojaDaBase<DespesasDaJuncao>({
  nome: "despesas",
  vazio: VAZIO,
  tabelas: [{ tabela: "despesas" }, { tabela: "despesas_regulares" }],
  carregar: async (organizacao) => {
    const base = ligacao();
    const [despesas, regulares] = await Promise.all([
      lerTodas((de, ate) => base.from("despesas").select("*").eq("organizacao_id", organizacao)
        .order("criada_em").order("id").range(de, ate)),
      lerTodas((de, ate) => base.from("despesas_regulares").select("*").eq("organizacao_id", organizacao)
        .order("criada_em").order("id").range(de, ate)),
    ]);
    return { despesas: despesas.map(despesaDaLinha), regulares: regulares.map(regularDaLinha) };
  },
});

/** As despesas e as regulares da organização, agora. */
export const lerDespesas = () => loja.ler();

/** O mesmo, e um novo render sempre que muda, aqui ou noutro aparelho. */
export const useDespesas = () => loja.use();

/** As despesas ligadas a uma ocorrência: os custos dela. */
export function useCustosDaOcorrencia(ocorrenciaId: string) {
  const { despesas } = useDespesas();
  return useMemo(() => despesas.filter((d) => d.ocorrenciaId === ocorrenciaId), [despesas, ocorrenciaId]);
}

/* --- Os ids ---------------------------------------------------------------------- */

function aoAcaso(tamanho: number): string {
  const bytes = new Uint8Array(tamanho);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => ALFABETO_DAS_LIGACOES[b % ALFABETO_DAS_LIGACOES.length]).join("");
}

/** `d-` numa despesa, `dr-` numa regular, e oito símbolos ao acaso. */
const novoId = (prefixo: "d" | "dr") => `${prefixo}-${aoAcaso(8)}`;

/* --- As ações -------------------------------------------------------------------- */

export type Recusa = { ok: false; razao: string };

const SEM_ORGANIZACAO = "Os dados da organização ainda não chegaram. Tente outra vez daqui a pouco.";

const primeiroProblema = (e: DespesaEscrita) => {
  const p = problemasDaDespesa(e);
  return p.casa ?? p.categoria ?? p.descricao ?? p.valor ?? p.contrato ?? p.data ?? p.ate ?? null;
};

/* Corre uma escrita na base; devolve a recusa, por palavras, ou `null`. */
async function naBase(escrever: () => PromiseLike<{ error: unknown }>): Promise<string | null> {
  try {
    const { error } = await escrever();
    return error ? erroDaBase(error) : null;
  } catch (causa) {
    return erroDaBase(causa);
  }
}

/** Cria uma despesa: avulsa, ou regular quando a escrita diz que se repete. */
export async function criarDespesa(
  e: DespesaEscrita,
  autor: string,
  agora = new Date(),
): Promise<{ ok: true; despesa: Despesa } | { ok: true; regular: DespesaRegular } | Recusa> {
  const razao = primeiroProblema(e);
  if (razao) return { ok: false, razao };
  /* Os créditos escrevem-se na ficha da casa (caderno `2026-10-30-creditos.md`,
     decisão 6): uma despesa nova não os leva. */
  if (e.categoria === "creditos") return { ok: false, razao: "Os créditos escrevem-se na ficha da casa, na secção Créditos." };
  const organizacao = loja.organizacao();
  if (!organizacao) return { ok: false, razao: SEM_ORGANIZACAO };
  const comum = { ...lerEscrita(e), autor, criadaEm: isoLocal(agora) };
  if (e.repete) {
    const regular: DespesaRegular = {
      ...comum, id: novoId("dr"), frequencia: e.repete, desde: e.data, ...(e.ate ? { ate: e.ate } : {}), naoFeitas: [],
    };
    const recusa = await naBase(() => ligacao().from("despesas_regulares")
      .insert({ id: regular.id, organizacao_id: organizacao, ...regularParaALinha(regular) }));
    if (recusa) return { ok: false, razao: recusa };
    loja.mudar((d) => ({ ...d, regulares: [...d.regulares.filter((r) => r.id !== regular.id), regular] }));
    return { ok: true, regular };
  }
  const despesa: Despesa = {
    ...comum, id: novoId("d"), data: e.data, ...(e.ocorrenciaId ? { ocorrenciaId: e.ocorrenciaId } : {}),
  };
  const recusa = await naBase(() => ligacao().from("despesas")
    .insert({ id: despesa.id, organizacao_id: organizacao, ...despesaParaALinha(despesa) }));
  if (recusa) return { ok: false, razao: recusa };
  loja.mudar((d) => ({ ...d, despesas: [...d.despesas.filter((x) => x.id !== despesa.id), despesa] }));
  return { ok: true, despesa };
}

/** Muda uma despesa avulsa. O autor e a hora de criação ficam os dela. */
export async function mudarDespesa(id: string, e: DespesaEscrita): Promise<{ ok: true; despesa: Despesa } | Recusa> {
  const razao = primeiroProblema(e);
  if (razao) return { ok: false, razao };
  const antes = loja.ler().despesas.find((d) => d.id === id);
  if (!antes) return { ok: false, razao: "Essa despesa já não existe." };
  const despesa: Despesa = {
    id, autor: antes.autor, criadaEm: antes.criadaEm, ...lerEscrita(e), data: e.data,
    ...(e.ocorrenciaId ? { ocorrenciaId: e.ocorrenciaId } : {}),
  };
  const recusa = await naBase(() => ligacao().from("despesas").update(despesaParaALinha(despesa)).eq("id", id));
  if (recusa) return { ok: false, razao: recusa };
  loja.mudar((d) => ({ ...d, despesas: d.despesas.map((x) => (x.id === id ? despesa : x)) }));
  return { ok: true, despesa };
}

/** Muda uma regular, daqui para a frente e para trás: é a mesma regra. As não
 *  feitas ficam. */
export async function mudarRegular(id: string, e: DespesaEscrita): Promise<{ ok: true; regular: DespesaRegular } | Recusa> {
  const razao = primeiroProblema(e);
  if (razao) return { ok: false, razao };
  if (!e.repete) return { ok: false, razao: "Uma regular repete-se: escolha de quanto em quanto tempo." };
  const antes = loja.ler().regulares.find((r) => r.id === id);
  if (!antes) return { ok: false, razao: "Essa despesa regular já não existe." };
  const regular: DespesaRegular = {
    id, autor: antes.autor, criadaEm: antes.criadaEm, naoFeitas: antes.naoFeitas, ...lerEscrita(e),
    frequencia: e.repete, desde: e.data, ...(e.ate ? { ate: e.ate } : {}),
  };
  const recusa = await naBase(() => ligacao().from("despesas_regulares").update(regularParaALinha(regular)).eq("id", id));
  if (recusa) return { ok: false, razao: recusa };
  loja.mudar((d) => ({ ...d, regulares: d.regulares.map((r) => (r.id === id ? regular : r)) }));
  return { ok: true, regular };
}

/* Muda uma parte de uma regular que já existe, na base e depois na memória. */
async function mudarNaRegular(
  id: string,
  mudanca: (antes: DespesaRegular) => DespesaRegular | Recusa,
): Promise<{ ok: true } | Recusa> {
  const antes = loja.ler().regulares.find((r) => r.id === id);
  if (!antes) return { ok: false, razao: "Essa despesa regular já não existe." };
  const depois = mudanca(antes);
  if ("ok" in depois) return depois;
  const recusa = await naBase(() => ligacao().from("despesas_regulares")
    .update({ ate: depois.ate ?? null, nao_feitas: depois.naoFeitas }).eq("id", id));
  if (recusa) return { ok: false, razao: recusa };
  loja.mudar((d) => ({ ...d, regulares: d.regulares.map((r) => (r.id === id ? depois : r)) }));
  return { ok: true };
}

/** Termina uma regular num dia: as vezes até lá ficam, e não há mais. */
export const terminarRegular = (id: string, dia: string) =>
  mudarNaRegular(id, (antes) => (dia < antes.desde
    ? { ok: false, razao: "Termina depois da primeira vez." }
    : { ...antes, ate: dia }));

/** Marca uma vez de uma regular como não feita, ou repõe-na. */
export const marcarNaoFeita = (regularId: string, dia: string, naoFeita: boolean) =>
  mudarNaRegular(regularId, (antes) => ({
    ...antes,
    naoFeitas: naoFeita ? [...new Set([...antes.naoFeitas, dia])].sort() : antes.naoFeitas.filter((x) => x !== dia),
  }));

/** Apaga uma despesa avulsa, ou uma regular com as vezes todas dela. */
export async function apagar(id: string): Promise<{ ok: true } | Recusa> {
  const { despesas, regulares } = loja.ler();
  const eAvulsa = despesas.some((d) => d.id === id);
  if (!eAvulsa && !regulares.some((r) => r.id === id)) return { ok: false, razao: "Essa despesa já não existe." };
  const recusa = await naBase(() => ligacao().from(eAvulsa ? "despesas" : "despesas_regulares").delete().eq("id", id));
  if (recusa) return { ok: false, razao: recusa };
  loja.mudar((d) => ({ despesas: d.despesas.filter((x) => x.id !== id), regulares: d.regulares.filter((r) => r.id !== id) }));
  return { ok: true };
}
