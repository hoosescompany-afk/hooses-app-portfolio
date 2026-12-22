import type { ArtigoDoRecheio, DadosDaOrganizacao, Intervencao } from "../dados/seed";
import { gestao, organizacaoDe } from "../dados/seed";
import { criarLojaDaBase } from "../lib/lojaDaBase";
import { erroDaBase, ligacao } from "../lib/supabase";
import { lerGestora, useGestora } from "./gestora";
import {
  ESTADO_VAZIO_DA_ORGANIZACAO, baseDoRecheio, dadosDaOrganizacao, estadoDaLinha, operacoesDaOrganizacao,
  paraGuardarAOrganizacao, recheioEmUso,
} from "./recheio";
import type {
  BaseDoRecheio, EstadoDaOrganizacao, PassoDaOrganizacao, RecheioDaOrganizacao, RecusaDaOrganizacao,
} from "./recheio";

/** Onde vive o que é da organização e se muda nas Definições: o recheio-tipo
 *  (11.2) e o tarifário das intervenções (11.4) do regulamento (caderno
 *  `2026-10-11-modelos-e-importar-contrato.md`). As regras estão em `recheio.ts`;
 *  aqui só se guarda e se avisa quem lê.
 *
 *  **Na base de dados**, desde a fase 5 da passagem ao servidor (migração
 *  `20261013071006_dinheiro_e_organizacao.sql`), na tabela `recheios`: uma linha
 *  por organização que mudou alguma coisa, com cada parte inteira (a vazia é a do
 *  Regulamento Interno da Hooses, a `gestao` do seed), em memória
 *  (`lib/lojaDaBase.ts`) e com o Realtime. Escreve-a a gestão; lê-a também quem
 *  mora numa casa da organização.
 *
 *  **Todos os que escrevem o regulamento lêem daqui** (`lerOrganizacao`,
 *  `useOrganizacao`): a vista da gestão (a ficha da casa e o anexo dos contratos)
 *  e o residente. A página pública do regulamento recebe o da organização da
 *  casa pela função `regulamento_da_casa` (`organizacaoDoRecheioGuardado`). Uma
 *  mudança chega ao regulamento de todas as casas, em qualquer aparelho, e ao
 *  anexo dos contratos gerados a seguir; um contrato já assinado fica com o
 *  ficheiro que se assinou.
 *
 *  Cada ação aplica a operação ao que está em memória — que o Realtime mantém em
 *  dia — e grava as duas partes de uma vez; só depois de a base aceitar muda a
 *  memória. Uma ação recusada não muda nada e devolve a razão, para o pop-up a
 *  mostrar. */

/** O que a organização tem sem nada mudado: a marca, o recheio e o tarifário da
 *  `gestao` do seed, que são os do Regulamento Interno da Hooses. */
const DO_SEED: DadosDaOrganizacao = organizacaoDe(gestao);
const BASE: BaseDoRecheio = baseDoRecheio(DO_SEED);

const loja = criarLojaDaBase<EstadoDaOrganizacao>({
  nome: "recheios",
  vazio: ESTADO_VAZIO_DA_ORGANIZACAO,
  tabelas: [{ tabela: "recheios" }],
  carregar: async (organizacao) => {
    const { data, error } = await ligacao().from("recheios").select("recheio, tarifario")
      .eq("organizacao_id", organizacao).maybeSingle();
    if (error) throw error;
    return data ? estadoDaLinha(data.recheio, data.tarifario) : ESTADO_VAZIO_DA_ORGANIZACAO;
  },
});

/* O que se lê, contado uma vez por estado e por nome comercial: os hooks
   comparam por identidade, e um objeto novo a cada leitura desenhava tudo outra
   vez. O nome comercial que o regulamento escreve é o da gestora da
   organização (`organizacao/gestora.ts`), e não o do seed. */
let contado: {
  estado: EstadoDaOrganizacao; marca: string; emUso: RecheioDaOrganizacao; dados: DadosDaOrganizacao;
} | null = null;

function contar(estado: EstadoDaOrganizacao, marca: string) {
  if (contado?.estado !== estado || contado.marca !== marca) {
    contado = {
      estado, marca, emUso: recheioEmUso(estado, BASE), dados: { ...dadosDaOrganizacao(estado, DO_SEED), marca },
    };
  }
  return contado;
}

/* --- Ler ----------------------------------------------------------------------- */

/** O que o regulamento lê da organização — a marca, o recheio-tipo e o
 *  tarifário em uso, sem ids —, para o que se conta fora de um componente. O
 *  mesmo objeto enquanto nada mudar; sem nada mudado, as listas do seed. */
export const lerOrganizacao = (): DadosDaOrganizacao => contar(loja.ler(), lerGestora().marca).dados;

/** O mesmo, num componente: volta a desenhar quem o usa sempre que o recheio
 *  ou o tarifário mudam, neste aparelho ou noutro. */
export function useOrganizacao(): DadosDaOrganizacao {
  const estado = loja.use();
  const { marca } = useGestora();
  return contar(estado, marca).dados;
}

/** O recheio-tipo e o tarifário com os ids e o que mudou, para a secção das
 *  Definições, que edita linha a linha. */
export const lerRecheioDaOrganizacao = (): RecheioDaOrganizacao => contar(loja.ler(), lerGestora().marca).emUso;

/** O mesmo, num componente. */
export function useRecheioDaOrganizacao(): RecheioDaOrganizacao {
  const estado = loja.use();
  const { marca } = useGestora();
  return contar(estado, marca).emUso;
}

/** O que o regulamento de uma casa escreve da organização dela, a partir do que
 *  a função pública `regulamento_da_casa` manda (as duas partes do recheio, ou
 *  nada, e o nome comercial da gestora): para a página do regulamento, que abre
 *  sem conta e pode ser de outra organização. */
export function organizacaoDoRecheioGuardado(
  guardado: { recheio?: unknown; tarifario?: unknown } | null | undefined,
  marca = "",
): DadosDaOrganizacao {
  const estado = guardado ? estadoDaLinha(guardado.recheio, guardado.tarifario) : ESTADO_VAZIO_DA_ORGANIZACAO;
  return { ...dadosDaOrganizacao(estado, DO_SEED), marca };
}

/* --- As ações -------------------------------------------------------------------- */

/** O que cada ação devolve: o que se fez, ou a razão por que não se fez. */
export type ResultadoDaOrganizacao<T = object> = ({ ok: true } & T) | RecusaDaOrganizacao;

/* Aplica uma operação ao que está em memória e grava o resultado. */
async function aplicar<T>(
  operacao: (atual: EstadoDaOrganizacao) => PassoDaOrganizacao<T>,
): Promise<ResultadoDaOrganizacao<T>> {
  const organizacao = loja.organizacao();
  if (!organizacao) return { ok: false, razao: "Os dados da organização ainda não chegaram. Tente outra vez daqui a pouco." };
  const atual = loja.ler();
  const feito = operacao(atual);
  if (!feito.ok) return feito;
  const { estado: proximo, ...resto } = feito;
  if (paraGuardarAOrganizacao(proximo) !== paraGuardarAOrganizacao(atual)) {
    try {
      const { error } = await ligacao().from("recheios").upsert({
        organizacao_id: organizacao,
        recheio: (proximo.recheio ?? null) as never,
        tarifario: (proximo.tarifario ?? null) as never,
        mudado_em: new Date().toISOString(),
      });
      if (error) return { ok: false, razao: erroDaBase(error) };
    } catch (causa) {
      return { ok: false, razao: erroDaBase(causa) };
    }
    loja.mudar(() => proximo);
  }
  return resto as ResultadoDaOrganizacao<T>;
}

/** Uma categoria nova no fim do recheio-tipo, com o primeiro artigo. */
export const acrescentarCategoria = (pedido: { categoria: string; artigo: ArtigoDoRecheio }) =>
  aplicar((atual) => operacoesDaOrganizacao.acrescentarCategoria(atual, BASE, pedido));

/** O nome de uma categoria. */
export const editarCategoria = (categoriaId: string, pedido: { categoria: string }) =>
  aplicar((atual) => operacoesDaOrganizacao.editarCategoria(atual, BASE, categoriaId, pedido));

/** Uma categoria inteira, com os artigos — nunca a última. */
export const retirarCategoria = (categoriaId: string) =>
  aplicar((atual) => operacoesDaOrganizacao.retirarCategoria(atual, BASE, categoriaId));

/** Um artigo novo no fim de uma categoria. */
export const acrescentarArtigo = (categoriaId: string, pedido: ArtigoDoRecheio) =>
  aplicar((atual) => operacoesDaOrganizacao.acrescentarArtigo(atual, BASE, categoriaId, pedido));

/** O nome e o valor de um artigo. */
export const editarArtigo = (artigoId: string, pedido: ArtigoDoRecheio) =>
  aplicar((atual) => operacoesDaOrganizacao.editarArtigo(atual, BASE, artigoId, pedido));

/** Um artigo — nunca o último da sua categoria. */
export const retirarArtigo = (artigoId: string) =>
  aplicar((atual) => operacoesDaOrganizacao.retirarArtigo(atual, BASE, artigoId));

/** Uma intervenção nova no fim do tarifário. */
export const acrescentarIntervencao = (pedido: Intervencao) =>
  aplicar((atual) => operacoesDaOrganizacao.acrescentarIntervencao(atual, BASE, pedido));

/** O nome, o valor e a soma de uma intervenção. */
export const editarIntervencao = (intervencaoId: string, pedido: Intervencao) =>
  aplicar((atual) => operacoesDaOrganizacao.editarIntervencao(atual, BASE, intervencaoId, pedido));

/** Uma intervenção — nunca a última. */
export const retirarIntervencao = (intervencaoId: string) =>
  aplicar((atual) => operacoesDaOrganizacao.retirarIntervencao(atual, BASE, intervencaoId));

/** Os valores do Regulamento Interno, nas duas partes ou só na pedida. */
export const voltarAosValoresDoRegulamento = (parte?: "recheio" | "tarifario") =>
  aplicar((atual) => operacoesDaOrganizacao.voltarAosValoresDoRegulamento(atual, parte));

/** O recheio-tipo e o tarifário do Regulamento Interno, com os ids: o que
 *  "Voltar aos valores do Regulamento" repõe, para a confirmação o dizer. */
export const valoresDoRegulamento = (): BaseDoRecheio => BASE;
