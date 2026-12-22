import type { Contrato, Inquilino } from "../dados/seed";
import { criarLojaDaBase } from "../lib/lojaDaBase";
import { ligacao } from "../lib/supabase";

/** Quem mora na casa do residente: o que ele precisa de saber dos vizinhos para
 *  ver quem reservou um espaço, quem está na conversa e de que quarto é cada um.
 *
 *  Desde a fase 4 da passagem ao servidor, um inquilino com a sua conta só lê da
 *  base a sua linha e os seus contratos. Os vizinhos chegam por uma função à parte
 *  (`vizinhos`), que dá os contratos da casa onde mora — as datas e o quarto — e,
 *  de quem os assina, **o nome próprio e a fotografia, e mais nada**: nem rendas,
 *  nem contactos, nem documentos. A camada do residente junta-os aos seus
 *  (`comOsVizinhos`) como pessoas e contratos sem nada disso, e o resto das contas
 *  — a conversa, as reservas, os consumos — corre como sempre.
 *
 *  A gestão, que já lê a organização inteira, recebe uma lista vazia. */

type Vizinho = {
  contrato_id: string;
  unidade_id: string;
  inicio: string;
  /** O prazo assinado. */
  fim: string;
  /** O último dia de facto, quando há uma cessação registada (a coluna
   *  `termina_em`): é por ele que se sabe se o vizinho ainda lá mora. */
  termina_em?: string | null;
  titulares: { id: string; nome: string; fotografia: string | null }[] | null;
};

const loja = criarLojaDaBase<Vizinho[]>({
  nome: "vizinhos",
  vazio: [],
  tabelas: [{ tabela: "contratos" }, { tabela: "contrato_titulares" }],
  carregar: async () => {
    const { data, error } = await ligacao().rpc("vizinhos");
    if (error) throw error;
    return (Array.isArray(data) ? data : []) as unknown as Vizinho[];
  },
});

export const useVizinhos = () => loja.use();

/** As pessoas e os contratos que o residente conhece, mais os dos vizinhos que
 *  ainda lá não estavam: pessoas só com o nome próprio e a fotografia, e
 *  contratos só com o quarto, as datas e quem os assina, com as rubricas a zero —
 *  nenhuma conta do residente lê o dinheiro de outro contrato. As datas levam o
 *  fim de facto (`terminaEm`) quando o há: sem ele, quem saiu antes do prazo
 *  continuava a morar lá para o residente, na conversa, nas reservas e no
 *  acerto dos consumos, onde a parte de cada um ficava diferente da que a
 *  gestão conta. */
export function comOsVizinhos(
  inquilinos: readonly Inquilino[],
  contratos: readonly Contrato[],
  vizinhos: readonly Vizinho[],
): { inquilinos: Inquilino[]; contratos: Contrato[] } {
  const pessoas = new Map(inquilinos.map((i) => [i.id, i]));
  const deles = new Map(contratos.map((c) => [c.id, c]));
  for (const v of vizinhos) {
    for (const t of v.titulares ?? []) {
      if (!pessoas.has(t.id)) {
        pessoas.set(t.id, {
          id: t.id, nome: t.nome, email: "", telemovel: "", ...(t.fotografia ? { fotografia: t.fotografia } : {}),
        });
      }
    }
    if (!deles.has(v.contrato_id)) {
      deles.set(v.contrato_id, {
        id: v.contrato_id, unidadeId: v.unidade_id, titulares: (v.titulares ?? []).map((t) => t.id),
        inicio: v.inicio, fim: v.fim, ...(v.termina_em ? { terminaEm: v.termina_em } : {}),
        rendaHabitacional: 0, provisaoDeConsumos: 0, taxaDeServicos: 0, caucao: 0,
      });
    }
  }
  return { inquilinos: [...pessoas.values()], contratos: [...deles.values()] };
}
