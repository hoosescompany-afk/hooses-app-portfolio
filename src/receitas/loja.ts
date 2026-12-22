import { ALFABETO_DAS_LIGACOES } from "../dados/seed";
import { isoLocal } from "../lib/formato";
import { criarLojaDaBase, lerTodas } from "../lib/lojaDaBase";
import { erroDaBase, ligacao } from "../lib/supabase";
import type { Database } from "../lib/tiposDaBase";
import { lerValorDaReceita, problemasDaReceita } from "./modelo";
import type { CategoriaDeReceita, ReceitaAvulsa, ReceitaEscrita } from "./modelo";

/** Onde vivem as receitas avulsas: **na base de dados**, desde a fase 5 da
 *  passagem ao servidor (migração `20261013071006_dinheiro_e_organizacao.sql`),
 *  na tabela `receitas`, da organização em que se está, em memória
 *  (`lib/lojaDaBase.ts`), com o Realtime. Só a gestão lhes chega. **Todos lêem
 *  daqui** (`lerReceitas`, `useReceitas`): a página das Receitas e os Relatórios.
 *  As da demonstração são as do exemplo (`receitas/exemplo.ts`), que o
 *  `scripts/demonstracao.mjs` escreve na base. */

type Linha = Database["public"]["Tables"]["receitas"]["Row"];

const receitaDaLinha = (l: Linha): ReceitaAvulsa => ({
  id: l.id,
  casaId: l.casa_id,
  categoria: l.categoria as CategoriaDeReceita,
  descricao: l.descricao,
  valor: Number(l.valor),
  data: l.data,
  ...(l.contrato_id ? { contratoId: l.contrato_id } : {}),
  autor: l.autor,
  criadaEm: l.criada_em,
});

const paraALinha = (r: ReceitaAvulsa) => ({
  casa_id: r.casaId,
  categoria: r.categoria,
  descricao: r.descricao,
  valor: r.valor,
  data: r.data,
  contrato_id: r.contratoId ?? null,
  autor: r.autor,
  criada_em: r.criadaEm,
});

const loja = criarLojaDaBase<ReceitaAvulsa[]>({
  nome: "receitas",
  vazio: [],
  tabelas: [{ tabela: "receitas" }],
  carregar: async (organizacao) => {
    const linhas = await lerTodas((de, ate) => ligacao().from("receitas").select("*")
      .eq("organizacao_id", organizacao).order("criada_em").order("id").range(de, ate));
    return linhas.map(receitaDaLinha);
  },
});

export const lerReceitas = () => loja.ler();

export const useReceitas = (): ReceitaAvulsa[] => loja.use();

function novoId(): string {
  const bytes = new Uint8Array(8);
  globalThis.crypto.getRandomValues(bytes);
  return `r-${Array.from(bytes, (b) => ALFABETO_DAS_LIGACOES[b % ALFABETO_DAS_LIGACOES.length]).join("")}`;
}

export type FeitoNaReceita = { ok: true; receita: ReceitaAvulsa; frase: string } | { ok: false; razao: string };

function daEscrita(e: ReceitaEscrita): Omit<ReceitaAvulsa, "id" | "autor" | "criadaEm"> {
  return {
    casaId: e.casaId,
    categoria: e.categoria as CategoriaDeReceita,
    descricao: e.descricao.trim(),
    valor: lerValorDaReceita(e.valor),
    data: e.data,
    ...(e.contratoId ? { contratoId: e.contratoId } : {}),
  };
}

/* Corre uma escrita na base; devolve a recusa, por palavras, ou `null`. */
async function naBase(escrever: () => PromiseLike<{ error: unknown }>): Promise<string | null> {
  try {
    const { error } = await escrever();
    return error ? erroDaBase(error) : null;
  } catch (causa) {
    return erroDaBase(causa);
  }
}

/** Uma receita nova, de quem a regista. Nunca rejeita. */
export async function criarReceita(e: ReceitaEscrita, autor: string): Promise<FeitoNaReceita> {
  const hoje = isoLocal(new Date()).slice(0, 10);
  const problemas = Object.values(problemasDaReceita(e, hoje));
  if (problemas.length > 0) return { ok: false, razao: problemas[0]! };
  const organizacao = loja.organizacao();
  if (!organizacao) return { ok: false, razao: "Os dados da organização ainda não chegaram. Tente outra vez daqui a pouco." };
  const receita: ReceitaAvulsa = { id: novoId(), ...daEscrita(e), autor, criadaEm: isoLocal(new Date()) };
  const recusa = await naBase(() => ligacao().from("receitas")
    .insert({ id: receita.id, organizacao_id: organizacao, ...paraALinha(receita) }));
  if (recusa) return { ok: false, razao: recusa };
  loja.mudar((lista) => [...lista.filter((r) => r.id !== receita.id), receita]);
  return { ok: true, receita, frase: "A receita ficou registada." };
}

/** Muda uma receita que já existe. Nunca rejeita. */
export async function mudarReceita(id: string, e: ReceitaEscrita): Promise<FeitoNaReceita> {
  const antes = loja.ler().find((r) => r.id === id);
  if (!antes) return { ok: false, razao: "Esta receita já não existe: foi apagada, talvez noutro aparelho." };
  const hoje = isoLocal(new Date()).slice(0, 10);
  const problemas = Object.values(problemasDaReceita(e, hoje));
  if (problemas.length > 0) return { ok: false, razao: problemas[0]! };
  const { contratoId: _c, ...semContrato } = antes;
  const receita: ReceitaAvulsa = { ...semContrato, ...daEscrita(e) };
  const recusa = await naBase(() => ligacao().from("receitas").update(paraALinha(receita)).eq("id", id));
  if (recusa) return { ok: false, razao: recusa };
  loja.mudar((lista) => lista.map((r) => (r.id === id ? receita : r)));
  return { ok: true, receita, frase: "A receita mudou." };
}

/** Apaga uma receita. Devolve a razão de uma recusa, ou `null`. Nunca rejeita. */
export async function apagarReceita(id: string): Promise<string | null> {
  const recusa = await naBase(() => ligacao().from("receitas").delete().eq("id", id));
  if (recusa) return recusa;
  loja.mudar((lista) => lista.filter((r) => r.id !== id));
  return null;
}
