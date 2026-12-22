import { criarLojaDaBase, lerTodas } from "../lib/lojaDaBase";
import { erroDaBase, ligacao } from "../lib/supabase";
import { recarregarMensagens } from "../residente/conversa";

/** As marcas "Não precisa de resposta" da caixa de entrada da gestão (caderno
 *  `docs/cadernos/2026-10-15-caixa-de-entrada.md`, decisão 7).
 *
 *  "Por responder" conta-se das mensagens (`gestao/mensagens.ts`): a última da
 *  conversa é do residente. A marca é o único facto que se guarda — a gestão diz
 *  que a última mensagem do residente não pede resposta, um "obrigado" —, e
 *  aponta para essa mensagem (`ateMensagem`), e não para um instante: a app lê as
 *  horas ao minuto. Uma mensagem nova do residente deixa a marca para trás, e a
 *  conversa volta a ficar por responder sem ninguém desmarcar nada.
 *
 *  **Na base de dados**, na tabela `conversas_tratadas` (migração
 *  `20261027200301_caixa_de_entrada_2_conversas_tratadas.sql`), que só a gestão da
 *  organização lê; escreve-se só pelas duas funções (`dar_conversa_por_tratada`,
 *  `desfazer_conversa_tratada`), que conferem que quem chama é membro da
 *  organização da casa. Desfazer marca, e nada se apaga. Aqui chegam só as que
 *  estão em vigor. */

export type ConversaTratada = {
  casaId: string;
  /** A pessoa da conversa à parte, ou nada no grupo de uma casa arrendada
   *  inteira. */
  inquilinoId?: string;
  /** A última mensagem do residente que a marca cobre. */
  ateMensagem: string;
};

type Linha = { casa_id: string; inquilino_id: string | null; ate_mensagem: string };

const loja = criarLojaDaBase<ConversaTratada[]>({
  nome: "conversas-tratadas",
  vazio: [],
  tabelas: [{ tabela: "conversas_tratadas" }],
  carregar: async (organizacao) => {
    const linhas = await lerTodas<Linha>((de, ate) => ligacao().from("conversas_tratadas")
      .select("casa_id, inquilino_id, ate_mensagem")
      .eq("organizacao_id", organizacao).is("desfeita_em", null).order("id").range(de, ate));
    return linhas.map((l) => ({
      casaId: l.casa_id,
      ...(l.inquilino_id ? { inquilinoId: l.inquilino_id } : {}),
      ateMensagem: l.ate_mensagem,
    }));
  },
});

/** As marcas em vigor da organização em que se está. Muda quando se marca ou se
 *  desfaz, aqui ou noutro aparelho. */
export const useConversasTratadas = () => loja.use();

/** Marca a conversa como "Não precisa de resposta" até à mensagem do residente
 *  que a ficha mostrava (`ateMensagem`). A base recusa quando chegou outra depois
 *  dela, que a gestão ainda não leu (migração
 *  `20261027214921_caixa_de_entrada_3_marca_pela_mensagem.sql`). Marcar outra vez
 *  a mesma não é erro. Devolve a razão de uma recusa, ou `null`. Nunca rejeita. */
export async function darPorTratada(
  casaId: string,
  inquilinoId: string | undefined,
  ateMensagem: string,
): Promise<string | null> {
  return chamar(() => ligacao().rpc("dar_conversa_por_tratada", {
    casa: casaId, inquilino: inquilinoId ?? "", ate: ateMensagem,
  }));
}

/** Desfaz a marca da conversa. Sem marca em vigor não há nada a desfazer, e
 *  também não é erro: outro separador pode tê-la desfeito. */
export async function desfazerTratada(casaId: string, inquilinoId: string | undefined): Promise<string | null> {
  return chamar(() => ligacao().rpc("desfazer_conversa_tratada", { casa: casaId, inquilino: inquilinoId ?? "" }));
}

/* Numa recusa, lêem-se outra vez as marcas e as mensagens: a razão mais provável é
   uma mensagem nova, ou uma marca posta noutro aparelho, cujo aviso do Realtime se
   perdeu, e sem isto a ficha não a mostrava e cada clique dava a mesma recusa. */
async function chamar(pedido: () => PromiseLike<{ error: unknown }>): Promise<string | null> {
  try {
    const { error } = await pedido();
    if (error) {
      await Promise.allSettled([loja.recarregar(), recarregarMensagens()]);
      return erroDaBase(error);
    }
  } catch (causa) {
    return erroDaBase(causa);
  }
  await loja.recarregar();
  return null;
}
