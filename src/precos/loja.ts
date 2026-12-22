import { criarLojaDaBase, lerTodas } from "../lib/lojaDaBase";
import { ligacao } from "../lib/supabase";
import { precoDaLinha } from "./naBase";
import type { PrecoPedido } from "./naBase";

/** Onde vive o histórico do preço pedido de cada unidade: na base, na tabela
 *  `precos_pedidos` (caderno `docs/cadernos/2026-11-11-quartos.md`, decisão 5). Lê-o
 *  só a gestão da organização, como o investimento; um inquilino lê zero linhas.
 *
 *  A organização inteira em memória (`lib/lojaDaBase.ts`), com o Realtime a trazer
 *  o preço que outro aparelho mudou: a linha nova nasce de um gatilho quando se
 *  grava uma unidade, e o aviso chega por aqui. **Não há acções**: o preço muda-se
 *  na unidade (`casas/loja.ts`), e esta loja só lê. Quem acabou de mudar um preço
 *  pode pedir a leitura já (`recarregarPrecosPedidos`), sem esperar pelo aviso.
 *
 *  Por unidade e pelo instante, do mais antigo para o mais recente, e no mesmo
 *  instante pelo número, que é a ordem por que a base os escreveu. */
const loja = criarLojaDaBase<PrecoPedido[]>({
  nome: "precos-pedidos",
  vazio: [],
  tabelas: [{ tabela: "precos_pedidos" }],
  carregar: async (organizacao) => {
    const linhas = await lerTodas((de, ate) => ligacao().from("precos_pedidos").select("*")
      .eq("organizacao_id", organizacao)
      .order("unidade_id").order("desde").order("id").range(de, ate));
    return linhas.map(precoDaLinha);
  },
});

/** O histórico de todas as unidades da organização, agora. */
export const lerPrecosPedidos = () => loja.ler();

/** O mesmo, num componente, a desenhar outra vez quando muda. */
export const usePrecosPedidos = () => loja.use();

/** Lê outra vez, em silêncio: depois de gravar um preço, para a ficha da unidade
 *  dizer desde quando vale sem esperar pelo aviso do Realtime. */
export const recarregarPrecosPedidos = () => loja.recarregar();
