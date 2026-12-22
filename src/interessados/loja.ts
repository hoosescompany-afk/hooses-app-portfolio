import { criarLojaDaBase, lerTodas } from "../lib/lojaDaBase";
import { erroDaBase, ligacao } from "../lib/supabase";
import type { Interessado, InteressadoEscrito, LigacaoDeInteresse, Movimento } from "./modelo";
import { pedidoDoEscrito } from "./modelo";
import { interessadoDaLinha, ligacaoDaLinha, movimentoDaLinha } from "./naBase";

/** Onde vivem os interessados: na base, nas tabelas `interessados`,
 *  `movimentos_de_interessados` e `ligacoes_de_interesse`, que só a gestão da
 *  organização lê (caderno `docs/cadernos/2026-11-18-interessados.md`). A
 *  organização inteira em memória (`lib/lojaDaBase.ts`), com o Realtime a trazer
 *  o que chega pelo formulário e o que outro aparelho mudou.
 *
 *  **Nada se escreve pela API**: cada acção chama uma função da base, que confere
 *  quem chama, os campos (com as frases de `modelo.ts`) e a versão que a folha
 *  abriu, e a loja relê-se a seguir. Os ids dos novos (um interessado, um
 *  movimento, uma ligação) fixa-os a folha ao abrir: carregar outra vez depois de
 *  uma resposta perdida não duplica nada, que a base reconhece o id. */

export type DadosDosInteressados = {
  interessados: Interessado[];
  movimentos: Movimento[];
  ligacoes: LigacaoDeInteresse[];
  /** As entradas recusadas nas últimas 24 horas, por ligação. */
  recusas: Record<string, number>;
};

const VAZIO: DadosDosInteressados = { interessados: [], movimentos: [], ligacoes: [], recusas: {} };

const loja = criarLojaDaBase<DadosDosInteressados>({
  nome: "interessados",
  vazio: VAZIO,
  tabelas: [{ tabela: "interessados" }, { tabela: "movimentos_de_interessados" }, { tabela: "ligacoes_de_interesse" }],
  carregar: async (organizacao) => {
    const base = ligacao();
    const [interessados, movimentos, ligacoes, recusas] = await Promise.all([
      lerTodas((de, ate) => base.from("interessados").select("*").eq("organizacao_id", organizacao)
        .order("criado_em").order("id").range(de, ate)),
      lerTodas((de, ate) => base.from("movimentos_de_interessados").select("*").eq("organizacao_id", organizacao)
        .order("quando").order("id").range(de, ate)),
      lerTodas((de, ate) => base.from("ligacoes_de_interesse").select("*").eq("organizacao_id", organizacao)
        .order("criada_em").order("id").range(de, ate)),
      base.rpc("recusas_do_formulario", { organizacao }).then(({ data, error }) => {
        if (error) throw error;
        return data ?? [];
      }),
    ]);
    return {
      interessados: interessados.map(interessadoDaLinha),
      movimentos: movimentos.map(movimentoDaLinha),
      ligacoes: ligacoes.map(ligacaoDaLinha),
      recusas: Object.fromEntries(recusas.map((r) => [r.ligacao_id, Number(r.recusas)])),
    };
  },
});

export const lerInteressados = () => loja.ler();
export const useInteressados = () => loja.use();
export const recarregarInteressados = () => loja.recarregar();

export type Feito = { ok: true; versao?: number } | { ok: false; razao: string };

const SEM_ORGANIZACAO = "Os dados da organização ainda não chegaram. Tente outra vez daqui a pouco.";

/* Chama uma função da base e relê a loja, aceite ou recusada: numa recusa por
   versão, a folha reaberta mostra o interessado como a base o tem. */
async function chamar(funcao: string, argumentos: Record<string, unknown>): Promise<Feito> {
  try {
    const { data, error } = await ligacao().rpc(funcao as never, argumentos as never);
    void loja.recarregar();
    if (error) return { ok: false, razao: erroDaBase(error) };
    const r = data as { versao?: number } | null;
    return { ok: true, versao: r?.versao };
  } catch (causa) {
    void loja.recarregar();
    return { ok: false, razao: erroDaBase(causa) };
  }
}

/** Regista um interessado à mão (versão 0, com o id que a folha fixou) ou muda
 *  um que já existe. `pediuContacto` é a confirmação de que a pessoa pediu para
 *  ser contactada, que só um novo leva. */
export function gravarInteressado(
  id: string,
  versao: number,
  e: InteressadoEscrito,
  pediuContacto = false,
): Promise<Feito> {
  const organizacao = loja.organizacao();
  if (!organizacao) return Promise.resolve({ ok: false, razao: SEM_ORGANIZACAO });
  return chamar("gravar_interessado", {
    i: { ...pedidoDoEscrito(e), id, versao, organizacao_id: organizacao, pediu_contacto: pediuContacto },
  });
}

/** Um envio, um contacto, uma nota ou um "Avisei", com o id fixado ao abrir. */
export function registarMovimento(m: {
  id: string;
  interessadoId: string;
  tipo: "envio" | "contacto" | "nota" | "aviso";
  deQuem: "gestao" | "pessoa";
  dados: Record<string, unknown>;
}): Promise<Feito> {
  return chamar("registar_movimento", {
    m: { id: m.id, interessado_id: m.interessadoId, tipo: m.tipo, de_quem: m.deQuem, dados: m.dados },
  });
}

/** Marca a visita; `quando` em "AAAA-MM-DDTHH:MM", na hora de Lisboa. */
export const marcarVisita = (id: string, versao: number, quando: string, casaId: string, unidadeId: string | null) =>
  chamar("marcar_visita", { qual: id, versao_aberta: versao, quando, casa: casaId, unidade: unidadeId });

export const resultadoDaVisita = (id: string, versao: number, resultado: "feita" | "faltou" | "desmarcada",
  nota: string) => chamar("resultado_da_visita", { qual: id, versao_aberta: versao, resultado, nota });

export const mudarEstado = (id: string, versao: number, estado: "novo" | "contacto" | "desistiu" | "nao_seguimos",
  motivo: string | null, nota: string) =>
  chamar("mudar_estado_do_interessado", { qual: id, versao_aberta: versao, estado_novo: estado, motivo_dito: motivo,
    nota });

export const usarDadosDoPedido = (id: string, versao: number, movimentoId: string) =>
  chamar("usar_dados_do_pedido", { qual: id, versao_aberta: versao, movimento: movimentoId });

export const ligarRascunhoAoInteressado = (id: string, rascunhoId: string, emailDoTitular: string,
  respostaAte: string | null) =>
  chamar("ligar_rascunho_ao_interessado", { qual: id, rascunho: rascunhoId, email_do_titular: emailDoTitular,
    resposta_ate_dita: respostaAte ?? "" });

/** Apaga um interessado e o histórico. `naoContactar`: pediu para não ser
 *  contactado, e o resumo dos contactos fica na lista de não contactar. */
export const apagarInteressado = (id: string, versao: number, naoContactar: boolean) =>
  chamar("apagar_interessado", { qual: id, versao_aberta: versao, nao_contactar: naoContactar });

/** Cria ou muda uma ligação do formulário. `chaveNova` troca a chave (a antiga
 *  deixa de abrir); `desligada` desliga-a ou liga-a outra vez. */
export function gravarLigacao(l: {
  id: string;
  versao: number;
  nome: string;
  canal: string | null;
  casaId: string | null;
  desligada?: boolean;
  chaveNova?: boolean;
}): Promise<Feito> {
  const organizacao = loja.organizacao();
  if (!organizacao) return Promise.resolve({ ok: false, razao: SEM_ORGANIZACAO });
  return chamar("gravar_ligacao_de_interesse", {
    l: { id: l.id, versao: l.versao, organizacao_id: organizacao, nome: l.nome, canal: l.canal, casa_id: l.casaId,
      desligada: l.desligada, chave_nova: l.chaveNova },
  });
}
