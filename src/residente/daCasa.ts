import type { Aviso, Codigo } from "../dados/seed";
import { ALFABETO_DAS_LIGACOES } from "../dados/seed";
import { isoEmLisboa } from "../lib/formato";
import { json } from "../lib/linhas";
import { criarLojaDaBase, lerTodas } from "../lib/lojaDaBase";
import { erroDaBase, ligacao } from "../lib/supabase";

/** O que a gestão deixa a cada casa: os avisos e os códigos de acesso. As
 *  instruções têm a sua loja (`instrucoes/loja.ts`), com os ficheiros.
 *
 *  **Na base de dados**, desde a fase 4 da passagem ao servidor (migração
 *  `20261012222600_mensagens_e_casa.sql`), nas tabelas `avisos` e `codigos`. A
 *  base diz quem lê o quê: os avisos, quem tem contrato na casa, dentro das datas
 *  dele; **os códigos, só quem mora lá hoje, e os de um quarto só esse quarto** — um código abre uma porta, e quem já saiu não o leva. Os da
 *  demonstração entram pelo exemplo.
 *
 *  **Os avisos escreve-os a gestão na ficha da casa**, desde 21 de outubro de 2026
 *  (migrações `20261021132900_vida_da_casa_1_avisos.sql` e
 *  `20261021145448_vida_da_casa_2_avisos_revisao.sql`), pelas funções da base
 *  (`gravarAviso`, `apagarAviso`), que conferem quem escreve e põem o dia, a hora
 *  da publicação, quem assina e o "mudado a". Um aviso apagado fica marcado na
 *  base: o residente deixa de o ler, e a loja não o traz. E quem saiu lê só os do
 *  seu tempo: os publicados até ao fim do contrato, em vigor durante ele e sem
 *  mudanças depois dele.
 *
 *  **Os códigos escreve-os quem gere a casa**, desde 21 de outubro de 2026
 *  (migração `20261021152726_vida_da_casa_4_codigos.sql`), na ficha da casa, pela
 *  loja da gestão (`codigos/loja.ts`). Aqui lêem-se só os de quem mora (por
 *  `codigos_da_minha_casa`). */

export type DadosDaCasa = { avisos: Aviso[]; codigos: Codigo[] };

const VAZIO: DadosDaCasa = { avisos: [], codigos: [] };

const loja = criarLojaDaBase<DadosDaCasa>({
  nome: "da-casa",
  vazio: VAZIO,
  tabelas: [{ tabela: "avisos" }, { tabela: "codigos" }],
  carregar: async (organizacao) => {
    const base = ligacao();
    const [avisos, codigos] = await Promise.all([
      lerTodas((de, ate) => base.from("avisos")
        .select("id, casa_id, titulo, texto, data, autor, ate, mudado_em, alterado_em, publicado_em")
        .eq("organizacao_id", organizacao).is("apagado_em", null)
        .order("data", { ascending: false }).order("publicado_em", { ascending: false }).order("id")
        .range(de, ate)),
      /* Os da casa onde se mora hoje (e, na demonstração, os da organização, para o
         "Ver a app como"): a gestão deixa de descarregar aqui os da organização
         inteira, que lê na ficha da casa, por `codigos/loja.ts`. */
      lerTodas((de, ate) => base.rpc("codigos_da_minha_casa", { organizacao }).range(de, ate)),
    ]);
    return {
      avisos: avisos.map((a): Aviso => ({
        id: a.id,
        casaId: a.casa_id,
        titulo: a.titulo,
        texto: a.texto,
        data: a.data,
        autor: a.autor,
        ...(a.ate ? { ate: a.ate } : {}),
        /* Na hora de Lisboa, como a base conta o dia de quem saiu. */
        ...(a.mudado_em ? { mudadoEm: isoEmLisboa(new Date(a.mudado_em)) } : {}),
        ...(a.alterado_em ? { alteradoEm: isoEmLisboa(new Date(a.alterado_em)) } : {}),
        /* Como vem, com os microssegundos: é só para ordenar. */
        ...(a.publicado_em ? { publicadoEm: a.publicado_em } : {}),
      })),
      codigos: codigos.map((c): Codigo => ({
        id: c.id,
        casaId: c.casa_id,
        familia: c.familia as Codigo["familia"],
        nome: c.nome,
        ...(c.unidade_id ? { unidadeId: c.unidade_id } : {}),
        /* Um `secreto` que não venha dito tapa-se: mostrar uma chave às claras por
           falta de um campo era o pior engano. */
        campos: (Array.isArray(c.campos) ? c.campos : []).map((x) => {
          const campo = (x ?? {}) as { rotulo?: unknown; valor?: unknown; secreto?: unknown };
          return { rotulo: String(campo.rotulo ?? ""), valor: String(campo.valor ?? ""), secreto: campo.secreto !== false };
        }),
        ...(c.nota ? { nota: c.nota } : {}),
        atualizado: c.atualizado,
        criadoEm: isoEmLisboa(new Date(c.criado_em)).slice(0, 10),
        versao: c.versao,
      })),
    };
  },
});

export const useDaCasa = () => loja.use();

export type ResultadoDoAviso = { ok: true; id: string } | { ok: false; razao: string };

function aoAcaso(tamanho: number): string {
  const bytes = new Uint8Array(tamanho);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => ALFABETO_DAS_LIGACOES[b % ALFABETO_DAS_LIGACOES.length]).join("");
}

/** O id de um aviso novo, no formato que a base confere (av- e dez símbolos).
 *  A folha tira-o uma vez, ao abrir: carregar outra vez em "Publicar" depois de
 *  uma resposta perdida na rede manda o mesmo, e a base não duplica o aviso. */
export const novoIdDoAviso = () => `av-${aoAcaso(10)}`;

/** O aviso como estava quando a folha abriu, ou `null` num aviso novo ("não
 *  existia"). A base recusa a mudança quando o aviso já não está assim (outro
 *  separador mudou-o entretanto, ou um "Publicar" cuja resposta se perdeu já o
 *  gravou), para a folha não repor nem mudar sem conferir. */
export type AvisoAntes = { titulo: string; texto: string; ate?: string } | null;

/** Se o aviso está na base como se mandou: depois de uma falha de rede, a base
 *  pode tê-lo gravado sem a resposta chegar. `null` quando não se sabe. */
async function ficouComoSeMandou(id: string, titulo: string, texto: string, ate: string | null): Promise<boolean | null> {
  const { data, error } = await ligacao().from("avisos").select("titulo, texto, ate")
    .eq("id", id).is("apagado_em", null).maybeSingle();
  if (error) return null;
  return data !== null && data.titulo === titulo && data.texto === texto && (data.ate ?? null) === ate;
}

/** Publica um aviso novo ou muda um que já existe. A base confere tudo outra
 *  vez, com as mesmas frases de `gestao/avisos.ts`, e devolve a recusa por
 *  palavras; gravar o que já lá está não muda nada e não é erro. Depois de uma
 *  recusa a loja relê-se, para a folha reaberta mostrar o aviso como a base o
 *  tem; depois de uma falha de rede pergunta-se à base se ficou. Nunca rejeita. */
export async function gravarAviso(aviso: {
  id: string;
  casaId: string;
  titulo: string;
  texto: string;
  ate?: string;
  antes: AvisoAntes;
}): Promise<ResultadoDoAviso> {
  const { id } = aviso;
  const ate = aviso.ate ?? null;
  const { error } = await ligacao().rpc("gravar_aviso", {
    aviso: json({
      id, casa_id: aviso.casaId, titulo: aviso.titulo, texto: aviso.texto, ate,
      antes: aviso.antes ? { titulo: aviso.antes.titulo, texto: aviso.antes.texto, ate: aviso.antes.ate ?? null } : null,
    }) as never,
  });
  if (error) {
    if (!(error as { code?: string }).code && await ficouComoSeMandou(id, aviso.titulo, aviso.texto, ate)) {
      await loja.recarregar();
      return { ok: true, id };
    }
    void loja.recarregar();
    return { ok: false, razao: erroDaBase(error) };
  }
  await loja.recarregar();
  return { ok: true, id };
}

/** Apaga um aviso: sai do Início e do sino de todos os residentes. Nunca
 *  rejeita. */
export async function apagarAviso(id: string): Promise<ResultadoDoAviso> {
  const { error } = await ligacao().rpc("apagar_aviso", { qual: id });
  if (error) {
    void loja.recarregar();
    return { ok: false, razao: erroDaBase(error) };
  }
  await loja.recarregar();
  return { ok: true, id };
}
