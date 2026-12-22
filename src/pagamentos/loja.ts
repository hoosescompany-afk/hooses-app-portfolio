import { marcaDaLinha } from "../contratos/naBase";
import { criarLojaDaBase, lerTodas } from "../lib/lojaDaBase";
import { erroDaBase, ligacao } from "../lib/supabase";
import { chaveDaMarca } from "./regra";
import type { MarcaDoPagamento, MarcasDosPagamentos } from "./regra";

/** As marcas do gestor nas mensalidades — "em atraso" e "recebida", com o dia —
 *  (caderno `2026-10-12-receitas.md`, ponto 6). Sem marca, a mensalidade segue a
 *  regra do dia 8 (`pagamentos/regra.ts`).
 *
 *  **Guardam-se na base**, na tabela `marcas_de_pagamento`, desde a fase 2 da
 *  passagem ao servidor, com quem marcou e quando; em memória como as outras
 *  lojas da base (`lib/lojaDaBase.ts`). Lêem-nas a fonte da gestão e a do
 *  residente; marca-se na página das Receitas. */

const loja = criarLojaDaBase<MarcasDosPagamentos>({
  nome: "marcas",
  vazio: {},
  tabelas: [{ tabela: "marcas_de_pagamento" }],
  carregar: async (organizacao) => {
    const linhas = await lerTodas((de, ate) => ligacao().from("marcas_de_pagamento").select("*")
      .eq("organizacao_id", organizacao).order("contrato_id").order("mes").range(de, ate));
    return Object.fromEntries(linhas.map((l) => [chaveDaMarca(l.contrato_id, l.mes), marcaDaLinha(l)]));
  },
});

export const lerMarcasDosPagamentos = () => loja.ler();

export function useMarcasDosPagamentos(): MarcasDosPagamentos {
  return loja.use();
}

/** A marca de uma mensalidade, ou nada, que a devolve à regra. Devolve a razão
 *  quando a base não a guardou. */
export async function marcarPagamento(
  contratoId: string, mes: string, marca: MarcaDoPagamento | null,
): Promise<{ ok: true } | { ok: false; razao: string }> {
  const organizacao = loja.organizacao();
  if (!organizacao) return { ok: false, razao: "Os dados da organização ainda não chegaram. Tente outra vez daqui a pouco." };
  try {
    const tabela = ligacao().from("marcas_de_pagamento");
    const { error } = marca
      ? await tabela.upsert({
        organizacao_id: organizacao, contrato_id: contratoId, mes, tipo: marca.tipo,
        data: marca.tipo === "recebida" ? marca.data : null, marcada_em: new Date().toISOString(),
      })
      : await tabela.delete().eq("organizacao_id", organizacao).eq("contrato_id", contratoId).eq("mes", mes);
    if (error) return { ok: false, razao: erroDaBase(error) };
  } catch (causa) {
    return { ok: false, razao: erroDaBase(causa) };
  }
  const chave = chaveDaMarca(contratoId, mes);
  loja.mudar((atual) => {
    const proximas: Record<string, MarcaDoPagamento> = { ...atual };
    if (marca) proximas[chave] = marca;
    else delete proximas[chave];
    return proximas;
  });
  return { ok: true };
}
