import type { Contrato } from "../dados/seed";
import { maximoDeTitulares } from "../dados/seed";
import { lerCasas } from "../casas/loja";
import type { DadosDasCasas } from "../casas/operacoes";
import { lerContratos, recarregarContratos } from "../contratos/loja";
import type { DadosDosContratos } from "../contratos/loja";
import {
  contratoParaLinha, documentoParaLinha, inquilinoParaLinha, titularesParaLinhas,
} from "../contratos/naBase";
import { guardarAssinado } from "../lib/documentos";
import type { GuardaDoAssinado } from "../lib/documentos";
import { criarLojaDaBase, lerTodas } from "../lib/lojaDaBase";
import { modelosEmUsoAgora } from "../modelos/loja";
import { erroDaBase, ligacao } from "../lib/supabase";
import { convitesParaLinhas, estadoDasLinhas, rascunhoParaLinha } from "./naBase";
import { ESTADO_VAZIO, comOsAssinados, idDoDocumentoDoRascunho, percurso } from "./rascunhos";
import type {
  AssinaturaNoEnvio, BaseDaContratacao, EstadoDaContratacao, MudancaDasCondicoes, Passo, PedidoDeRascunho,
  RascunhoDeContrato, Recusa, TitularPedido,
} from "./rascunhos";

/** Onde vivem os contratos em preparação: na base de dados, desde a fase 3 da
 *  passagem ao servidor (caderno `docs/cadernos/2026-10-12-servidor.md`;
 *  migração `20261012210841_contratacao.sql`), nas tabelas `rascunhos` e
 *  `convites`, da organização em que se está, em memória (`lib/lojaDaBase.ts`).
 *
 *  **As regras continuam em `rascunhos.ts`** (`percurso`), com as recusas em
 *  português, e correm aqui, sobre a memória, antes de se gravar: o rascunho que
 *  um passo devolve vai para a base (`gravar_rascunho`), e só depois a memória
 *  muda. Por isso as ações devolvem uma promessa.
 *
 *  **O formulário do convite não passa por aqui**: quem o abre não tem conta, e
 *  lê e escreve o seu convite pelas funções públicas da base
 *  (`contratacao/vistaDoConvite.ts`). O que escreve chega a esta memória pelo
 *  Supabase Realtime, e o gestor vê o convite passar a "preenchido" sem
 *  recarregar.
 *
 *  **Assinar grava o contrato** (`assinar_rascunho`): o contrato, os titulares,
 *  as pessoas — as novas, e as que já eram inquilinas com os dados que
 *  confirmaram — e o documento, numa operação só, e o ficheiro assinado vai para
 *  o armazenamento de ficheiros (`lib/documentos.ts`). Daí em diante é um
 *  contrato como os outros, na loja dos contratos; o rascunho assinado fica, para
 *  a ficha dele levar à do contrato e o PDF se escrever com o que se confirmou.
 *
 *  **As unidades são as da loja das casas** (`casas/loja.ts`), e os contratos e
 *  as pessoas os da loja dos contratos (`contratos/loja.ts`). As lojas perguntam
 *  umas às outras sempre de dentro de funções, nunca ao carregar o módulo. */

const loja = criarLojaDaBase<EstadoDaContratacao>({
  nome: "contratacao",
  vazio: ESTADO_VAZIO,
  tabelas: [{ tabela: "rascunhos" }, { tabela: "convites" }],
  carregar: async (organizacao) => {
    const base = ligacao();
    const [rascunhos, convites] = await Promise.all([
      lerTodas((de, ate) => base.from("rascunhos").select("*").eq("organizacao_id", organizacao)
        .order("criado_em").order("id").range(de, ate)),
      lerTodas((de, ate) => base.from("convites").select("*").eq("organizacao_id", organizacao)
        .order("rascunho_id").order("ordem").range(de, ate)),
    ]);
    return estadoDasLinhas(rascunhos, convites);
  },
});

/** O que a app sabe sem esta loja: as casas, as unidades, as zonas e os
 *  proprietários da loja das casas, e os contratos, as pessoas e os documentos
 *  da loja dos contratos — os assinados pelo percurso e os importados incluídos,
 *  que estão na base. É contra isto que se confere uma assinatura. Lido de cada
 *  vez, e não guardado ao carregar. */
const daBase = (): BaseDaContratacao & DadosDasCasas => {
  const { contratos, inquilinos, documentos } = lerContratos();
  return { ...lerCasas(), contratos, inquilinos, documentos };
};

/** O que cada ação devolve: o que se fez, ou a razão por que não se fez. */
export type Resultado<T = object> = ({ ok: true } & T) | Recusa;

const AINDA_NAO: Recusa = {
  ok: false, razao: "Os dados da organização ainda não chegaram. Tente outra vez daqui a pouco.",
};

/* Aplica um passo à memória e grava na base o que ele mudou: os rascunhos novos
   ou mudados (`gravar_rascunho`) e os apagados (`apagar_rascunho`). A memória só
   muda depois de a base aceitar. */
async function aplicar<T>(passo: (atual: EstadoDaContratacao) => Passo<T>): Promise<Resultado<T>> {
  const organizacao = loja.organizacao();
  if (!organizacao) return AINDA_NAO;
  const atual = loja.ler();
  const feito = passo(atual);
  if (!feito.ok) return feito;
  const { estado: proximo, ...resto } = feito;
  if (proximo !== atual) {
    const antes = new Map(atual.rascunhos.map((r) => [r.id, r]));
    const depois = new Set(proximo.rascunhos.map((r) => r.id));
    try {
      for (const r of proximo.rascunhos) {
        if (antes.get(r.id) === r) continue;
        const { error } = await ligacao().rpc("gravar_rascunho_com_empresa", {
          organizacao, rascunho: rascunhoParaLinha(r) as never, convites: convitesParaLinhas(r) as never,
        });
        if (error) return { ok: false, razao: erroDaBase(error) };
      }
      for (const id of antes.keys()) {
        if (depois.has(id)) continue;
        const { error } = await ligacao().rpc("apagar_rascunho", { organizacao, rascunho_id: id });
        if (error) return { ok: false, razao: erroDaBase(error) };
      }
    } catch (causa) {
      return { ok: false, razao: erroDaBase(causa) };
    }
    loja.mudar(() => proximo);
  }
  return resto as Resultado<T>;
}

/* --- Ler ----------------------------------------------------------------------- */

/** Os rascunhos, todos — os assinados incluídos, de onde a ficha de um rascunho
 *  leva à do contrato. Volta a desenhar quem o usa sempre que algo muda, neste
 *  aparelho ou noutro. */
export function useContratacao(): EstadoDaContratacao {
  return loja.use();
}

/** O mesmo, fora de um componente: para o que se conta no momento de um
 *  clique. */
export const lerContratacao = (): EstadoDaContratacao => loja.ler();

/** Lê outra vez da base, sem deixar de mostrar o que tem, e passa à frente de
 *  uma leitura de fundo que ainda vá a meio. É para confirmar o que a memória
 *  diz quando pode estar atrasada: um rascunho acabado de criar que desaparece
 *  dela pode ser só uma leitura começada antes de a base o gravar, e não um
 *  rascunho apagado. */
export const lerContratacaoOutraVez = (): Promise<void> => loja.recarregar();

/** As casas, as unidades, as zonas e os proprietários, e os contratos, as
 *  pessoas e os documentos: a base inteira, que o residente (`useResidente`) e
 *  "Ver a app como" (`usePerfisDeDemonstracao` e o `simular` da sessão) lêem. O
 *  nome ficou de quando a base era o seed e os assinados e os importados se lhe
 *  juntavam aqui; desde a fase 3 da passagem ao servidor, estão todos na base.
 *  Quem já tem as lojas lidas de um hook passa-as, para contar com as mesmas. */
export const comOsAssinadosDoSeed = (
  casas: DadosDasCasas = lerCasas(),
  dosContratos: Pick<DadosDosContratos, "contratos" | "inquilinos" | "documentos"> = lerContratos(),
) => {
  const { contratos, inquilinos, documentos } = dosContratos;
  return { ...casas, contratos, inquilinos, documentos };
};

/* --- As ações do percurso -------------------------------------------------------
   Pela ordem em que acontecem. Todas devolvem `{ ok: true, … }` ou
   `{ ok: false, razao }`; `agora` só se passa num script. */

/** Cria um rascunho e devolve-o, para a página abrir a ficha dele. */
export const criarRascunho = (pedido: PedidoDeRascunho, agora = new Date()) =>
  aplicar((atual) => percurso.criar(atual, pedido, daBase(), agora));

/** Muda o início, a duração, as rubricas ou a caução. Se mudar alguma coisa, o
 *  documento gerado deixa de valer e tem de se gerar outra vez. Diz se mudou
 *  (`mudou`): o rascunho que devolve é sempre outro objeto, mudasse ou não. */
export const mudarCondicoes = (id: string, mudanca: MudancaDasCondicoes) =>
  aplicar((atual) => percurso.mudarCondicoes(atual, id, mudanca));

/** Acrescenta um titular e devolve o convite dele. Cabem dois, menos numa casa
 *  inteira com empresa, onde cabem os residentes de uma casa
 *  (`maximoDeTitulares`): o tipo da unidade é o da loja das casas, que o
 *  rascunho só guarda pelo id. Uma unidade que já lá não está conta como quarto,
 *  que é o limite mais curto. */
export const acrescentarTitular = (id: string, titular: TitularPedido, agora = new Date()) =>
  aplicar((atual) => {
    const r = atual.rascunhos.find((x) => x.id === id);
    const tipo = lerCasas().unidades.find((u) => u.id === r?.unidadeId)?.tipo ?? "quarto";
    const maximo = maximoDeTitulares(tipo, Boolean(r?.empresaId));
    return percurso.acrescentarTitular(atual, id, titular, agora, lerContratos().inquilinos, maximo);
  });

/** Tira um titular e o convite dele. */
export const tirarTitular = (id: string, token: string) =>
  aplicar((atual) => percurso.tirarTitular(atual, id, token));

/** Fixa o documento: só com todos os convites preenchidos. Chamar outra vez não
 *  muda a data. */
export const gerarContrato = (id: string, agora = new Date()) =>
  aplicar((atual) => percurso.gerar(atual, id, agora, modelosEmUsoAgora()));

/** O gestor diz que enviou o contrato para assinatura. `assinaturas` são os
 *  proprietários que, nesse instante, já assinavam no documento pela
 *  assinatura guardada, e que ficam fixos com o envio. */
export const marcarEnviado = (id: string, agora = new Date(), assinaturas: readonly AssinaturaNoEnvio[] = []) =>
  aplicar((atual) => percurso.marcarEnviado(atual, id, agora, assinaturas));

/** "Marcar como assinado" com o ficheiro que o gestor juntou: o rascunho passa a
 *  contrato, que a gestão, o residente e "Ver a app como" passam a ver.
 *
 *  1. As regras de sempre (`percurso.marcarAssinado`): recusado — com a razão —
 *     se a unidade já tiver um contrato que se sobreponha a estas datas, ou se um
 *     titular tiver confirmado o email de outra pessoa, entre outras.
 *  2. O contrato, os titulares, as pessoas e o documento vão para a base numa
 *     operação só (`assinar_rascunho`), que recusa outra vez o que outro aparelho
 *     tenha assinado entretanto.
 *  3. Só depois o ficheiro, para o armazenamento de ficheiros
 *     (`guardarAssinado`): a marca é o que pode ser recusado, e um ficheiro
 *     guardado antes dela ficava órfão. A escrita acaba depois e nunca rejeita
 *     (`guarda`): o contrato fica assinado na mesma, e um `{ guardado: false }`
 *     traz o aviso, que a ficha do contrato mostra (`useAssinadoDoContrato`).
 *  Devolve o contrato, para a página abrir a ficha dele. */
export async function marcarAssinadoComFicheiro(id: string, ficheiro: File, agora = new Date()): Promise<Resultado<{
  rascunho: RascunhoDeContrato;
  contrato: Contrato;
  guarda: Promise<GuardaDoAssinado>;
}>> {
  const organizacao = loja.organizacao();
  if (!organizacao) return AINDA_NAO;
  const base = daBase();
  const feito = percurso.marcarAssinado(loja.ler(), id, { nome: ficheiro.name }, base, agora);
  if (!feito.ok) return feito;
  const { rascunho, contrato } = feito;

  /* As pessoas e o documento como a junção de sempre os contaria: quem já era
     inquilino fica com os dados que confirmou, e com a fotografia que tinha. */
  const junto = comOsAssinados(base, [rascunho]);
  const titulares = new Set(contrato.titulares);
  const pessoas = junto.inquilinos.filter((i) => titulares.has(i.id));
  const documento = junto.documentos.find((d) => d.id === idDoDocumentoDoRascunho(rascunho.id));
  if (!documento) return { ok: false, razao: "Não foi possível preparar o documento do contrato." };

  try {
    const { error } = await ligacao().rpc("assinar_rascunho", {
      organizacao,
      rascunho_id: rascunho.id,
      assinado_em: rascunho.assinadoEm ?? "",
      ficheiro: rascunho.ficheiroAssinado as never,
      /* Os tipos gerados não sabem que o argumento aceita nada: a função lê-o assim. */
      renova_de: (rascunho.renovaDe ?? null) as never,
      convites: rascunho.convites.map((c) => ({ token: c.token, inquilino_id: c.inquilinoId ?? null })) as never,
      pessoas: pessoas.map((p) => inquilinoParaLinha(p, organizacao)) as never,
      contrato: contratoParaLinha(contrato, organizacao) as never,
      titulares: titularesParaLinhas(contrato, organizacao) as never,
      documento: documentoParaLinha(documento, organizacao) as never,
    });
    if (error) return { ok: false, razao: erroDaBase(error) };
  } catch (causa) {
    return { ok: false, razao: erroDaBase(causa) };
  }
  loja.mudar((atual) => ({
    ...atual, rascunhos: atual.rascunhos.map((r) => (r.id === rascunho.id ? rascunho : r)),
  }));
  await recarregarContratos();
  return { ok: true, rascunho, contrato, guarda: guardarAssinado(id, ficheiro, agora) };
}

/** Apaga um rascunho que ainda não foi assinado. As ligações dele deixam de
 *  abrir. */
export const apagarRascunho = (id: string) => aplicar((atual) => percurso.apagar(atual, id));
