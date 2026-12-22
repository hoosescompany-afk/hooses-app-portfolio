import { investimentoDaLinha, investimentoParaLinha } from "../casas/naBase";
import { criarLojaDaBase } from "../lib/lojaDaBase";
import { erroDaBase, ligacao } from "../lib/supabase";
import { investimentoVazio } from "./modelo";
import type { InvestimentoDaCasa } from "./modelo";

/** Onde vive o investimento de cada casa: na base de dados, na tabela
 *  `investimentos`, uma linha por casa que o tem, desde a fase 1 da passagem ao
 *  servidor (caderno `docs/cadernos/2026-10-12-servidor.md`). É o dinheiro do
 *  senhorio, e só a gestão da organização o lê (e, um dia, o dono da casa).
 *
 *  A organização inteira em memória (`lib/lojaDaBase.ts`), como as casas.
 *  **Todos lêem daqui** (`lerInvestimentos`, `useInvestimentos`): a ficha da
 *  casa, o "Nova casa" e os Relatórios. O exemplo de antes
 *  (`investimento/exemplo.ts`) é o da organização de demonstração, que
 *  `scripts/demonstracao.mjs` escreve na base. */

const loja = criarLojaDaBase<Record<string, InvestimentoDaCasa>>({
  nome: "investimento",
  vazio: {},
  tabelas: [{ tabela: "investimentos" }],
  carregar: async (organizacao) => {
    const { data, error } = await ligacao().from("investimentos").select("*").eq("organizacao_id", organizacao);
    if (error) throw new Error(erroDaBase(error));
    return Object.fromEntries((data ?? []).map((l) => [l.casa_id, investimentoDaLinha(l)]));
  },
});

/** O investimento de todas as casas que o têm, pelo id da casa. */
export const lerInvestimentos = () => loja.ler();

/** O mesmo, num componente, a desenhar outra vez quando muda. */
export function useInvestimentos(): Record<string, InvestimentoDaCasa> {
  return loja.use();
}

export type FeitoNoInvestimento = { ok: true; frase: string } | { ok: false; razao: string };

/** Guarda o investimento de uma casa; um vazio apaga-o. Devolve a frase do que
 *  se fez, para a ficha a mostrar, ou a razão por que a base não o guardou. */
export async function definirInvestimento(casaId: string, investimento: InvestimentoDaCasa): Promise<FeitoNoInvestimento> {
  const organizacao = loja.organizacao();
  if (!organizacao) return { ok: false, razao: "Os dados da organização ainda não chegaram. Tente outra vez daqui a pouco." };
  const antes = loja.ler()[casaId];
  const vazio = investimentoVazio(investimento);
  if (JSON.stringify(antes ?? {}) === JSON.stringify(vazio ? {} : investimento)) {
    return { ok: true, frase: "O investimento ficou como estava." };
  }
  try {
    const base = ligacao().from("investimentos");
    const { error } = vazio
      ? await base.delete().eq("casa_id", casaId).eq("organizacao_id", organizacao)
      : await base.upsert(investimentoParaLinha(casaId, organizacao, investimento) as never);
    if (error) return { ok: false, razao: erroDaBase(error) };
  } catch (causa) {
    return { ok: false, razao: erroDaBase(causa) };
  }
  loja.mudar((atual) => {
    const proximo = { ...atual };
    if (vazio) delete proximo[casaId];
    else proximo[casaId] = investimento;
    return proximo;
  });
  return {
    ok: true,
    frase: vazio
      ? "O investimento desta casa saiu. Os relatórios deixam de mostrar a rentabilidade dela."
      : "O investimento mudou. Os relatórios contam a rentabilidade com ele, também nos meses que já passaram.",
  };
}
