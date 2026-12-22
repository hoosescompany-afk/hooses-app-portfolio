import type { Instrucao } from "../dados/seed";
import type { FicheiroEscolhido } from "../gestao/instrucoes";
import { problemaDoFicheiro } from "../gestao/instrucoes";
import { json } from "../lib/linhas";
import { criarAssinador, criarNovasTentativas, enderecoDaApp, ligacaoAgora } from "../lib/ligacoesAssinadas";
import { criarLojaDaBase, lerOrganizacaoAtiva, lerTodas } from "../lib/lojaDaBase";
import { erroDaBase, ligacao } from "../lib/supabase";
import type { Database } from "../lib/tiposDaBase";
import { paraSubir } from "../lib/tiposDeFicheiro";
import { aoAcaso, nomeParaGuardar, paraOCaminho } from "../lib/nomesDosFicheiros";

/** As instruções de cada casa: como se fazem as coisas nela (caderno
 *  `2026-10-21-a-vida-da-casa.md`, decisões 2 a 6 e 17 a 19; migração
 *  `20261021173030_vida_da_casa_10_instrucoes.sql`).
 *
 *  **Uma loja para os dois lados.** A base diz quem lê o quê: a gestão as da
 *  organização, e um residente as da casa onde tem um contrato em vigor ou por
 *  começar (`privado.casas_com_instrucoes`); quem já saiu deixa de as ler. A
 *  leitura pede as colunas uma a uma (`COLUNAS`) e deixa de fora as apagadas.
 *
 *  **Os ficheiros** dos vídeos e dos PDF vivem no contentor privado `instrucoes`,
 *  em `<organização>/<casa>/<instrução>/<ficheiro>`, e chegam às páginas por
 *  ligações assinadas, guardadas de uma leitura para a seguinte
 *  (`lib/ligacoesAssinadas.ts`). Os três vídeos do exemplo são ficheiros da app,
 *  e só esses: um endereço de fora não chega ao `<video>`.
 *
 *  **Escreve a gestão, pelas funções da base** (`gravar_instrucao`,
 *  `apagar_instrucao`), que conferem tudo outra vez com as frases de
 *  `gestao/instrucoes.ts`, e devolvem o caminho do ficheiro que deixou de se usar,
 *  que a loja apaga: o armazenamento não deixa apagar ficheiros por SQL. */

const COLUNAS = "id, casa_id, titulo, descricao, onde, tipo, ficheiro, segundos, ligacao, fonte, proporcao, autor, publicada, versao";

type Linha = Pick<Database["public"]["Tables"]["instrucoes"]["Row"],
  "id" | "casa_id" | "titulo" | "descricao" | "onde" | "tipo" | "ficheiro" | "segundos" | "ligacao" | "fonte"
  | "proporcao" | "autor" | "publicada" | "versao">;

const CONTENTOR = "instrucoes";

/** O ficheiro como a base o guarda. */
type FicheiroGuardado = {
  nome: string; caminho?: string; url?: string; objeto?: string; bytes?: number; largura?: number; altura?: number;
};

function ficheiroDaLinha(f: unknown): FicheiroGuardado | null {
  if (!f || typeof f !== "object" || Array.isArray(f)) return null;
  const x = f as Record<string, unknown>;
  if (typeof x.nome !== "string") return null;
  const numero = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : undefined);
  return {
    nome: x.nome,
    ...(typeof x.caminho === "string" ? { caminho: x.caminho } : {}),
    ...(typeof x.url === "string" ? { url: x.url } : {}),
    ...(numero(x.bytes) !== undefined ? { bytes: numero(x.bytes) } : {}),
    ...(numero(x.largura) !== undefined ? { largura: numero(x.largura) } : {}),
    ...(numero(x.altura) !== undefined ? { altura: numero(x.altura) } : {}),
  };
}

const ligacoesAssinadas = criarAssinador(CONTENTOR);

const loja = criarLojaDaBase<Instrucao[]>({
  nome: "instrucoes",
  vazio: [],
  tabelas: [{ tabela: "instrucoes" }],
  carregar: async (organizacao) => {
    try {
      return await lerInstrucoes(organizacao);
    } catch (causa) {
      /* Uma leitura que falha (a rede) tenta outra vez sozinha, também quando é
         a de um vídeo que pediu outra ligação (`pedirOutraVez`). */
      tentarOutraVez(1);
      throw causa;
    }
  },
});

async function lerInstrucoes(organizacao: string): Promise<Instrucao[]> {
  const linhas = await lerTodas<Linha>((de, ate) => ligacao().from("instrucoes").select(COLUNAS)
    .eq("organizacao_id", organizacao).is("apagado_em", null)
    .order("publicada", { ascending: false }).order("id").range(de, ate));
  const ficheiros = new Map(linhas.flatMap((l) => {
    const f = ficheiroDaLinha(l.ficheiro);
    return f ? [[l.id, f] as const] : [];
  }));
  const { ligacoes, falhados } = await ligacoesAssinadas(
    organizacao,
    [...ficheiros.values()].flatMap((f) => (f.caminho ? [f.caminho] : [])),
  );
  /* Os que não abriram tentam outra vez sozinhos, numa leitura silenciosa. */
  tentarOutraVez(falhados.size);
  return linhas.map((l): Instrucao => {
    const f = ficheiros.get(l.id);
    return {
      id: l.id,
      casaId: l.casa_id,
      titulo: l.titulo,
      descricao: l.descricao,
      onde: l.onde,
      tipo: l.tipo as Instrucao["tipo"],
      ...(f ? {
        ficheiro: {
          nome: f.nome,
          url: f.caminho ? ligacoes.get(f.caminho) ?? "" : enderecoDaApp(f.url),
          ...(f.caminho ? { caminho: f.caminho } : {}),
          /* O de um ficheiro da app, como a base o guarda: a folha manda-o
             outra vez tal e qual quando o mantém, e a base compara-o. */
          ...(!f.caminho && f.url ? { original: f.url } : {}),
          ...(f.bytes !== undefined ? { bytes: f.bytes } : {}),
          ...(f.largura !== undefined && f.altura !== undefined ? { largura: f.largura, altura: f.altura } : {}),
          ...(f.caminho && falhados.has(f.caminho) ? { naoAbriu: true } : {}),
        },
      } : {}),
      ...(l.segundos !== null ? { segundos: l.segundos } : {}),
      ...(l.ligacao ? { ligacao: l.ligacao } : {}),
      ...(l.fonte ? { fonte: l.fonte } : {}),
      ...(l.proporcao !== null ? { proporcao: Number(l.proporcao) } : {}),
      autor: l.autor,
      publicada: l.publicada,
      versao: l.versao,
    };
  });
}

const tentarOutraVez = criarNovasTentativas(() => loja.recarregar());

/** As instruções que quem está na sessão pode ler, da mais recente para trás. */
export const useInstrucoes = () => loja.use();

/** Pede outra vez a ligação de um ficheiro que não abriu (um vídeo que deu erro,
 *  com a ligação caducada ou o ficheiro trocado): esquece a que estava guardada e
 *  relê a loja em silêncio. Sem rede, a leitura tenta outra vez sozinha. */
export function pedirOutraVez(caminho: string) {
  ligacoesAssinadas.esquecer(caminho);
  void loja.recarregar();
}

/** Uma ligação nova para abrir agora o ficheiro de uma instrução (o PDF, num
 *  separador): a guardada pode ter caducado numa página aberta há horas, e o
 *  ficheiro pode ter saído entretanto (a instrução apagada ou mudada, que o
 *  Realtime não avisa a quem mora na casa). `"em falta"` quando o ficheiro já
 *  não está, e então a loja relê-se; `null` quando não houve resposta. */
export async function ligacaoParaAbrir(caminho: string): Promise<string | "em falta" | null> {
  const endereco = await ligacaoAgora(CONTENTOR, caminho);
  if (endereco === "em falta") pedirOutraVez(caminho);
  return endereco;
}

/** O id de uma instrução nova, no formato que a base confere (in- e dez
 *  símbolos). A folha tira-o uma vez, ao abrir. */
export const novoIdDaInstrucao = () => `in-${aoAcaso(10)}`;

/** A recusa do armazenamento por palavras: o tamanho ou o tipo, que a app já
 *  confere, mas podem mudar no contentor. */
function erroDoArmazenamento(causa: unknown, tipo: "video" | "documento"): string | null {
  const { status, statusCode, message = "" } = (causa ?? {}) as { status?: number; statusCode?: string; message?: string };
  const codigo = String(statusCode ?? status ?? "");
  if (codigo === "413" || /maximum allowed size|too large/i.test(message)) {
    return tipo === "video"
      ? "O vídeo passa dos 50 MB: corte-o, ou ponha-o no YouTube ou no Vimeo e cole aqui a ligação."
      : "O PDF passa dos 20 MB.";
  }
  if (codigo === "415" || /mime type/i.test(message)) {
    return tipo === "video"
      ? "Este vídeo não toca em todos os telemóveis: grave-o ou converta-o em MP4, ou ponha-o no YouTube ou no Vimeo e cole aqui a ligação."
      : "Este ficheiro não é um PDF.";
  }
  return null;
}

/** Apaga ficheiros que deixaram de se usar, sem esperar nem falhar: um que fique
 *  é um ficheiro solto, que só a gestão lê. */
function apagarFicheiros(caminhos: readonly (string | null | undefined)[]) {
  const lista = caminhos.filter((c): c is string => typeof c === "string" && c.length > 0);
  if (lista.length > 0) void ligacao().storage.from(CONTENTOR).remove(lista);
}

export type InstrucaoParaGravar = {
  id: string;
  casaId: string;
  /** A versão que a folha abriu, ou 0 numa instrução nova. */
  versao: number;
  titulo: string;
  descricao: string;
  onde: string;
  tipo: Instrucao["tipo"];
  ligacao?: string;
  fonte?: string;
  segundos?: number;
  proporcao?: number;
  /** No vídeo e no PDF. */
  ficheiro?: FicheiroEscolhido;
  /** O caminho do ficheiro que a instrução tinha quando a folha abriu. */
  caminhoAntes?: string;
};

/** `incerto` quando a rede caiu e não se sabe o que a base fez. */
export type ResultadoDaInstrucao = { ok: true } | { ok: false; razao: string; incerto?: true };

/** Se a instrução está na base como se mandou, campo a campo: depois de uma
 *  falha de rede, a base pode tê-la gravado sem a resposta chegar. Uma mudança de
 *  outro separador, ou de um espaço apagado, sobe também a versão, e não conta.
 *  Devolve também o caminho do ficheiro que a instrução tem agora, para só se
 *  apagar o de antes quando ela já não o usa. `null` quando não se sabe. */
async function ficouComoSeMandou(
  i: InstrucaoParaGravar,
  ficheiro: Record<string, unknown> | null,
): Promise<{ ficou: boolean; caminhoAtual?: string } | null> {
  const { data, error } = await ligacao().from("instrucoes")
    .select("titulo, descricao, onde, tipo, ligacao, fonte, segundos, proporcao, ficheiro, versao")
    .eq("id", i.id).is("apagado_em", null).maybeSingle();
  if (error) return null;
  if (!data) return { ficou: false };
  const atual = ficheiroDaLinha(data.ficheiro);
  const comLigacao = i.tipo === "ligacao" || i.tipo === "embutido";
  /* A base guarda a duração num vídeo e a forma num do YouTube ou do Vimeo, e a
     forma arredondada a quatro casas. O nome do sítio só se compara quando se
     escreveu: sem ele, é a base que o tira do endereço. */
  const segundos = i.tipo === "video" || i.tipo === "embutido" ? i.segundos ?? null : null;
  const proporcao = i.tipo === "embutido" && i.proporcao !== undefined ? Math.round(i.proporcao * 10000) / 10000 : null;
  const ficou = data.versao > i.versao && data.titulo === i.titulo && data.descricao === i.descricao
    && data.onde === i.onde && data.tipo === i.tipo
    && (!comLigacao || (data.ligacao ?? "") === (i.ligacao ?? "").trim())
    && (i.tipo !== "ligacao" || !i.fonte?.trim() || data.fonte === i.fonte.trim())
    && data.segundos === segundos
    && (data.proporcao === null ? proporcao === null : proporcao !== null && Math.abs(Number(data.proporcao) - proporcao) < 1e-6)
    && (ficheiro === null
      ? atual === null
      : typeof ficheiro.caminho === "string" ? atual?.caminho === ficheiro.caminho : atual?.url === ficheiro.url);
  return { ficou, ...(atual?.caminho ? { caminhoAtual: atual.caminho } : {}) };
}

/** Publica uma instrução nova ou muda uma que já existe. Um ficheiro novo sobe
 *  primeiro, para a pasta da instrução, e só depois a instrução se grava, que a
 *  base confere (o ficheiro tem de ser de quem grava, do tipo e do tamanho
 *  certos). Recusada, o ficheiro novo apaga-se; gravada, apaga-se o que deixou de
 *  se usar. Uma falha de rede depois de chamar a base não diz se ficou, e
 *  pergunta-se. Nunca rejeita. */
export async function gravarInstrucao(i: InstrucaoParaGravar): Promise<ResultadoDaInstrucao> {
  const organizacao = lerOrganizacaoAtiva()?.id;
  if (!organizacao) return { ok: false, razao: "Os dados da casa ainda não chegaram. Tente outra vez daqui a pouco." };
  const comFicheiro = i.tipo === "video" || i.tipo === "documento" ? i.tipo : null;
  let ficheiro: Record<string, unknown> | null = null;
  let caminhoNovo: string | undefined;

  if (comFicheiro && i.ficheiro) {
    if ("novo" in i.ficheiro) {
      const problema = problemaDoFicheiro(i.ficheiro.novo, comFicheiro);
      if (problema) return { ok: false, razao: problema };
      const nome = nomeParaGuardar(i.ficheiro.novo, comFicheiro === "video" ? "Vídeo" : "Documento.pdf");
      caminhoNovo = `${organizacao}/${i.casaId}/${i.id}/${aoAcaso(4)}-${paraOCaminho(nome)}`;
      /* Com o tipo da lista (`paraSubir`): o contentor compara-o com a dele. */
      const { error } = await ligacao().storage.from(CONTENTOR).upload(caminhoNovo, paraSubir(i.ficheiro.novo));
      if (error) return { ok: false, razao: erroDoArmazenamento(error, comFicheiro) ?? erroDaBase(error) };
      ficheiro = {
        nome,
        caminho: caminhoNovo,
        ...(i.ficheiro.largura && i.ficheiro.altura ? { largura: i.ficheiro.largura, altura: i.ficheiro.altura } : {}),
      };
    } else {
      /* O que a base tem, tal e qual: o caminho, ou o `url` de um ficheiro da app
         como a base o guarda. */
      const { mantido } = i.ficheiro;
      ficheiro = mantido.caminho
        ? { nome: mantido.nome, caminho: mantido.caminho }
        : mantido.original ? { nome: mantido.nome, url: mantido.original } : { nome: mantido.nome };
    }
  }

  const { data, error } = await ligacao().rpc("gravar_instrucao", {
    instrucao: json({
      id: i.id,
      casa_id: i.casaId,
      versao: i.versao,
      titulo: i.titulo,
      descricao: i.descricao,
      onde: i.onde,
      tipo: i.tipo,
      ligacao: i.ligacao ?? null,
      fonte: i.fonte ?? null,
      segundos: i.segundos ?? null,
      proporcao: i.proporcao ?? null,
      ficheiro,
    }) as never,
  });
  if (error) {
    if ((error as { code?: string }).code) {
      apagarFicheiros([caminhoNovo]);
      void loja.recarregar();
      return { ok: false, razao: erroDaBase(error) };
    }
    /* A rede: pergunta-se à base se ficou como se mandou. Gravada, o ficheiro de
       antes apaga-se se a instrução já não o usa; não gravada ou sem resposta, o
       novo fica (a base podia estar ainda a gravá-la). */
    const lida = await ficouComoSeMandou(i, comFicheiro ? ficheiro : null);
    if (lida?.ficou) {
      if (i.caminhoAntes && i.caminhoAntes !== lida.caminhoAtual) apagarFicheiros([i.caminhoAntes]);
      await loja.recarregar();
      return { ok: true };
    }
    void loja.recarregar();
    return {
      ok: false,
      razao: "Não foi possível confirmar se a instrução ficou guardada. Veja a lista antes de a guardar outra vez.",
      incerto: true,
    };
  }
  apagarFicheiros([typeof data === "string" ? data : null]);
  await loja.recarregar();
  return { ok: true };
}

/** Apaga uma instrução: deixa de aparecer a quem mora na casa, e o ficheiro dela
 *  apaga-se. `versao` é a que a folha abriu. Nunca rejeita. */
export async function apagarInstrucao(id: string, versao: number, caminho?: string): Promise<ResultadoDaInstrucao> {
  const { data, error } = await ligacao().rpc("apagar_instrucao", { qual: id, versao_aberta: versao });
  if (error) {
    if (!(error as { code?: string }).code) {
      /* A rede: a gestão lê também as apagadas, e pergunta-se se ficou. */
      const lida = await ligacao().from("instrucoes").select("apagado_em").eq("id", id).maybeSingle();
      if (!lida.error && lida.data?.apagado_em) {
        apagarFicheiros([caminho]);
        await loja.recarregar();
        return { ok: true };
      }
      void loja.recarregar();
      return {
        ok: false,
        razao: "Não foi possível confirmar se a instrução se apagou. Veja a lista antes de a apagar outra vez.",
        incerto: true,
      };
    }
    void loja.recarregar();
    return { ok: false, razao: erroDaBase(error) };
  }
  apagarFicheiros([typeof data === "string" ? data : null]);
  await loja.recarregar();
  return { ok: true };
}
