import type { Contrato, Documento, Inquilino, Pagamento, ReciboDeRenda } from "../dados/seed";
import { criarLojaDaBase, lerTodas } from "../lib/lojaDaBase";
import { ligacao } from "../lib/supabase";
import {
  casoDaLinha, cessacaoDaLinha, contratoDaLinha, devolucaoDaLinha, documentoDaLinha, inquilinoDaLinha, liquidacaoDaLinha,
  pagamentoDaLinha, pagamentoDeDividaDaLinha, reciboDaLinha, saidaDaLinha,
} from "./naBase";
import { comACaucaoLiquidada } from "./caucao";

/** Onde vivem as pessoas e os contratos: na base de dados, desde a fase 2 da
 *  passagem ao servidor (caderno `docs/cadernos/2026-10-12-servidor.md`;
 *  migração `20261012204304_pessoas_e_contratos.sql`). Os inquilinos, os
 *  contratos com os titulares, os pagamentos que se registaram, os recibos e os
 *  documentos da organização em que se está, em memória (`lib/lojaDaBase.ts`).
 *
 *  **Todos lêem daqui**, onde antes liam as listas do seed: a fonte da gestão
 *  (`fonteDaGestao`), a do residente (`useResidente`) e a contratação
 *  (`comOsAssinadosDoSeed`, que lhes junta os contratos que ela assinou e os
 *  importados). Os contratos nascem pela contratação; o fim deles — a cessação,
 *  a saída, a liquidação da caução e as devoluções — lê-se daqui, na mesma
 *  carga, e escreve-se pelas funções da base (`contratos/terminar.ts`). O que a
 *  gestão marca nas mensalidades tem a sua loja (`pagamentos/loja.ts`). */

export type DadosDosContratos = {
  inquilinos: Inquilino[];
  contratos: Contrato[];
  pagamentos: Pagamento[];
  recibos: ReciboDeRenda[];
  documentos: Documento[];
};

/* Sem quem registou nem quem desfez: a base não dá essas colunas a ninguém pela
   API, porque o inquilino lê estas linhas e o identificador da conta de um membro
   da gestão não é dele; um `select("*")` era recusado. */
const COLUNAS_DOS_ACERTOS =
  "id, organizacao_id, contrato_id, liquidacao_id, feito_em, excedente, liberta, nota, registado_em, desfeito_em";
const COLUNAS_DOS_PAGAMENTOS_DE_DIVIDAS =
  "id, organizacao_id, contrato_id, origem, data, valor, nota, compensa, registado_em, desfeito_em";

const VAZIO: DadosDosContratos = { inquilinos: [], contratos: [], pagamentos: [], recibos: [], documentos: [] };

const loja = criarLojaDaBase<DadosDosContratos>({
  nome: "contratos",
  vazio: VAZIO,
  tabelas: [
    { tabela: "inquilinos" }, { tabela: "contratos" }, { tabela: "contrato_titulares" }, { tabela: "pagamentos" },
    { tabela: "recibos" }, { tabela: "documentos" }, { tabela: "cessacoes" }, { tabela: "saidas" },
    { tabela: "liquidacoes" }, { tabela: "devolucoes_de_caucao" }, { tabela: "acertos_do_congelado" },
    { tabela: "pagamentos_de_dividas" }, { tabela: "casos_dos_contratos" },
  ],
  carregar: async (organizacao) => {
    const base = ligacao();
    const [
      inquilinos, contratos, titulares, pagamentos, recibos, documentos, cessacoes, saidas, liquidacoes, devolucoes,
      acertos, dividasPagas, casos,
    ] = await Promise.all([
      lerTodas((de, ate) => base.from("inquilinos").select("*").eq("organizacao_id", organizacao)
        .order("criado_em").order("id").range(de, ate)),
      lerTodas((de, ate) => base.from("contratos").select("*").eq("organizacao_id", organizacao)
        .order("criado_em").order("id").range(de, ate)),
      lerTodas((de, ate) => base.from("contrato_titulares").select("*").eq("organizacao_id", organizacao)
        .order("contrato_id").order("ordem").range(de, ate)),
      lerTodas((de, ate) => base.from("pagamentos").select("*").eq("organizacao_id", organizacao)
        .order("mes").order("id").range(de, ate)),
      lerTodas((de, ate) => base.from("recibos").select("*").eq("organizacao_id", organizacao)
        .order("emitido_em").order("id").range(de, ate)),
      lerTodas((de, ate) => base.from("documentos").select("*").eq("organizacao_id", organizacao)
        .order("id").range(de, ate)),
      /* As cessações em vigor, lidas na mesma carga que os contratos: o
         `termina_em` de um e a cessação do outro nunca discordam entre duas
         leituras (caderno do terminar e renovar, secção 1). */
      lerTodas((de, ate) => base.from("cessacoes").select("*").eq("organizacao_id", organizacao)
        .is("desfeita_em", null).order("id").range(de, ate)),
      /* A saída, a liquidação da caução e as devoluções, as que estão em vigor:
         também na mesma carga, para a caução de um contrato nunca se ler com a
         liquidação de uma leitura e as devoluções de outra. */
      lerTodas((de, ate) => base.from("saidas").select("*").eq("organizacao_id", organizacao)
        .is("desfeita_em", null).order("id").range(de, ate)),
      lerTodas((de, ate) => base.from("liquidacoes").select("*").eq("organizacao_id", organizacao)
        .is("desfeita_em", null).order("id").range(de, ate)),
      lerTodas((de, ate) => base.from("devolucoes_de_caucao").select("*").eq("organizacao_id", organizacao)
        .is("desfeita_em", null).order("data").order("id").range(de, ate)),
      /* Os acertos do valor congelado e os pagamentos das dívidas fora das
         rendas (caderno das contas do excedente, decisões 13 e 14), também na
         mesma carga. */
      lerTodas((de, ate) => base.from("acertos_do_congelado").select(COLUNAS_DOS_ACERTOS).eq("organizacao_id", organizacao)
        .is("desfeito_em", null).order("id").range(de, ate)),
      lerTodas((de, ate) => base.from("pagamentos_de_dividas").select(COLUNAS_DOS_PAGAMENTOS_DE_DIVIDAS).eq("organizacao_id", organizacao)
        .is("desfeito_em", null).order("data").order("id").range(de, ate)),
      /* Os casos encerrados, e as notas do acerto: a quem mora na casa a base não
         devolve nenhum. */
      lerTodas((de, ate) => base.from("casos_dos_contratos").select("*").eq("organizacao_id", organizacao)
        .order("contrato_id").range(de, ate)),
    ]);
    const titularesDe = (contratoId: string) => titulares
      .filter((t) => t.contrato_id === contratoId)
      .sort((a, b) => a.ordem - b.ordem)
      .map((t) => t.inquilino_id);
    const hoje = new Date();
    return {
      inquilinos: inquilinos.map(inquilinoDaLinha),
      contratos: comACaucaoLiquidada(contratos.map((c) => {
        const cessacao = cessacoes.find((x) => x.contrato_id === c.id);
        const saida = saidas.find((x) => x.contrato_id === c.id);
        const liquidacao = liquidacoes.find((x) => x.contrato_id === c.id);
        const dele = devolucoes.filter((x) => x.contrato_id === c.id);
        const pagas = dividasPagas.filter((x) => x.contrato_id === c.id);
        const caso = casos.find((x) => x.contrato_id === c.id);
        const contrato = contratoDaLinha(c, titularesDe(c.id), cessacao ? cessacaoDaLinha(cessacao) : undefined);
        return {
          ...contrato,
          ...(saida ? { saida: saidaDaLinha(saida) } : {}),
          ...(liquidacao ? { liquidacao: liquidacaoDaLinha(liquidacao, acertos) } : {}),
          ...(dele.length > 0 ? { devolucoes: dele.map(devolucaoDaLinha) } : {}),
          ...(pagas.length > 0 ? { dividasPagas: pagas.map(pagamentoDeDividaDaLinha) } : {}),
          ...(caso ? { caso: casoDaLinha(caso) } : {}),
        };
      })),
      pagamentos: pagamentos.map((p) => pagamentoDaLinha(p, hoje)),
      recibos: recibos.map(reciboDaLinha),
      documentos: documentos.map(documentoDaLinha),
    };
  },
});

/** As pessoas e os contratos da organização em que se está. O mesmo objeto
 *  enquanto nada mudar. */
export const lerContratos = (): DadosDosContratos => loja.ler();

/** O mesmo, num componente, a desenhar outra vez quando muda, aqui ou noutro
 *  aparelho. */
export function useContratos(): DadosDosContratos {
  return loja.use();
}

/** Lê outra vez da base, depois de uma escrita que mudou contratos ou pessoas
 *  por uma função da base (assinar, importar, desfazer): as páginas que se abrem
 *  a seguir já os encontram, sem esperar pelo aviso do Realtime. */
export const recarregarContratos = () => loja.recarregar();
