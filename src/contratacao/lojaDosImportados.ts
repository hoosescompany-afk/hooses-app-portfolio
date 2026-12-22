import type { Contrato } from "../dados/seed";
import { lerOrganizacaoAtiva } from "../lib/lojaDaBase";
import { erroDaBase, ligacao } from "../lib/supabase";
import { recarregarContratos } from "../contratos/loja";
import {
  contratoParaLinha, documentoParaLinha, inquilinoParaLinha, titularesParaLinhas,
} from "../contratos/naBase";
import { apagarFicheiroImportado, guardarFicheiroImportado } from "../lib/documentos";
import { comOsAssinadosDoSeed } from "./loja";
import {
  ESTADO_VAZIO_DOS_IMPORTADOS, comOsImportados, idDoDocumentoDoImportado, idDoImportadoDoContrato, importacao,
  novoIdDoImportado, problemasDaImportacao,
} from "./importados";
import type { ContratoImportado, PedidoDeImportacao, ProblemaDaImportacao, RecusaDaImportacao } from "./importados";

/** Importar um contrato que já estava assinado fora da app, e desfazê-lo.
 *
 *  **Desde a fase 3 da passagem ao servidor, um importado é um contrato da base**
 *  (`origem: "importado"`, com o dia em que se celebrou, quando se importou e o
 *  ficheiro), e as pessoas dele são inquilinos da base: não há loja à parte. As
 *  regras continuam em `importados.ts` (`importacao.importar`,
 *  `problemasDaImportacao`), com as recusas em português, e correm aqui antes
 *  de se gravar; o ficheiro vai para o armazenamento de ficheiros
 *  (`lib/documentos.ts`), pela chave do importado. */

/** O que cada ação devolve: o que se fez, ou a razão por que não se fez — e, no
 *  "Importar", tudo o que há por acertar, em `problemas`. */
export type ResultadoDosImportados<T = object> = ({ ok: true } & T) | RecusaDaImportacao;

/* Tudo contra o que um importado se confere, contado no momento: as casas, os
   contratos e as pessoas da base. */
const daBase = () => comOsAssinadosDoSeed();

/** O que há por acertar num pedido, contra tudo o que a app sabe agora: o que
 *  falta, o que está mal escrito, a sobreposição a outro contrato da mesma
 *  unidade e o email que já é de outra pessoa. Vazio quando se pode importar.
 *  Não muda nada: é o que o pop-up pergunta a cada passo, para dizer o que
 *  falta e não deixar seguir (`problemasDoPasso`). */
export function verificarImportacao(pedido: PedidoDeImportacao, agora = new Date()): ProblemaDaImportacao[] {
  return problemasDaImportacao(pedido, daBase(), agora);
}

/** Importa um contrato: confere-o, guarda o ficheiro e grava o contrato. A
 *  partir daí é um contrato como os outros — nos Contratos, na ficha da unidade,
 *  nos Inquilinos, no residente e em "Ver a app como" —, com o ficheiro como
 *  documento.
 *
 *  **Por esta ordem**:
 *  1. confere, sem guardar nada — com alguma coisa por acertar, devolve a
 *     recusa, com a primeira em `razao` e todas em `problemas`;
 *  2. guarda o ficheiro (`guardarFicheiroImportado`), pela chave do importado.
 *     Sem ele não há contrato: o documento é o ficheiro. Se não se guardar, a
 *     importação recusa-se com a razão;
 *  3. grava o contrato, os titulares, as pessoas e o documento numa operação só
 *     (`importar_contrato`), conferido outra vez contra o que está na base: outro
 *     aparelho pode ter assinado ou importado um contrato da mesma unidade nas
 *     mesmas datas. Recusado aqui, o ficheiro que se guardou apaga-se.
 *  Devolve o importado e o contrato, para a página abrir a ficha dele. Nunca
 *  rejeita. */
export async function importarContrato(
  pedido: PedidoDeImportacao,
  agora = new Date(),
): Promise<ResultadoDosImportados<{ importado: ContratoImportado; contrato: Contrato }>> {
  const organizacao = lerOrganizacaoAtiva()?.id;
  if (!organizacao) return { ok: false, razao: "Os dados da organização ainda não chegaram. Tente outra vez daqui a pouco." };
  const id = novoIdDoImportado();
  const prova = importacao.importar(ESTADO_VAZIO_DOS_IMPORTADOS, pedido, daBase(), agora, id);
  if (!prova.ok) return prova;

  const guarda = await guardarFicheiroImportado(id, pedido.ficheiro as Blob, agora);
  if (!guarda.guardado) {
    return {
      ok: false,
      razao: guarda.aviso,
      problemas: [{ passo: "ficheiro", campo: "ficheiro", frase: guarda.aviso }],
    };
  }

  const base = daBase();
  const feito = importacao.importar(ESTADO_VAZIO_DOS_IMPORTADOS, pedido, base, agora, id);
  if (!feito.ok) {
    void apagarFicheiroImportado(id);
    return feito;
  }
  const { importado, contrato } = feito;
  /* As pessoas e o documento como a junção de sempre os contaria: quem já era
     inquilino fica com os dados escritos agora, e com o que a importação não
     trouxe. */
  const junto = comOsImportados(base, [importado]);
  const titulares = new Set(contrato.titulares);
  const pessoas = junto.inquilinos.filter((i) => titulares.has(i.id));
  const documento = junto.documentos.find((d) => d.id === idDoDocumentoDoImportado(id));
  try {
    const { error } = await ligacao().rpc("importar_contrato", {
      organizacao,
      pessoas: pessoas.map((p) => inquilinoParaLinha(p, organizacao)) as never,
      contrato: contratoParaLinha(contrato, organizacao) as never,
      titulares: titularesParaLinhas(contrato, organizacao) as never,
      documento: (documento ? documentoParaLinha(documento, organizacao) : null) as never,
    });
    if (error) {
      void apagarFicheiroImportado(id);
      const razao = erroDaBase(error);
      return { ok: false, razao, problemas: [{ passo: "condicoes", campo: "inicio", frase: razao }] };
    }
  } catch (causa) {
    void apagarFicheiroImportado(id);
    return { ok: false, razao: erroDaBase(causa) };
  }
  await recarregarContratos();
  return { ok: true, importado, contrato };
}

/** Desfaz uma importação: o contrato sai de todo o lado, com as pessoas que só
 *  ele trazia, e o ficheiro apaga-se. Recebe o id do contrato (`ci-…`), que é o
 *  que a ficha tem.
 *
 *  Recusa-se, com a razão, quando já não existe, ou quando outro contrato o
 *  renova — esse ficava a renovar um contrato que não existe. Aceite, devolve a
 *  escrita que apaga o ficheiro (`ficheiro`), que acaba depois e nunca rejeita. */
export async function desfazerImportacao(contratoId: string): Promise<ResultadoDosImportados<{
  ficheiro: Promise<void>;
}>> {
  const organizacao = lerOrganizacaoAtiva()?.id;
  if (!organizacao) return { ok: false, razao: "Os dados da organização ainda não chegaram. Tente outra vez daqui a pouco." };
  const importadoId = idDoImportadoDoContrato(contratoId);
  if (!importadoId) return { ok: false, razao: "Este contrato não foi importado." };
  try {
    const { error } = await ligacao().rpc("desfazer_importacao", { organizacao, contrato_id: contratoId });
    if (error) return { ok: false, razao: erroDaBase(error) };
  } catch (causa) {
    return { ok: false, razao: erroDaBase(causa) };
  }
  await recarregarContratos();
  return { ok: true, ficheiro: apagarFicheiroImportado(importadoId) };
}
