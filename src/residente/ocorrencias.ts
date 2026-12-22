import type {
  EstadoDeOcorrencia, Foto, Ocorrencia, TipoDeOcorrencia, Unidade, Urgencia, Zona,
} from "../dados/seed";
import { ALFABETO_DAS_LIGACOES } from "../dados/seed";
import { json } from "../lib/linhas";
import { criarLojaDaBase, lerOrganizacaoAtiva, lerTodas } from "../lib/lojaDaBase";
import { erroDaBase, ligacao } from "../lib/supabase";
import type { Database } from "../lib/tiposDaBase";
import { paraSubir } from "../lib/tiposDeFicheiro";

/** As ocorrências: os problemas e as sugestões que os residentes levantam, e o
 *  estado e a resposta que a gestão lhes dá.
 *
 *  **Na base de dados**, desde a fase 4 da passagem ao servidor (migração
 *  `20261012220237_ocorrencias.sql`), na tabela `ocorrencias`, da organização em
 *  que se está, em memória (`lib/lojaDaBase.ts`). O residente lê as suas, e a
 *  gestão as da organização; escrever, o residente escreve pelas funções da base
 *  (`levantar_ocorrencia`, `corrigir_ocorrencia`, `eliminar_ocorrencia`), que
 *  conferem que é o próprio, e a gestão só muda o estado e a resposta.
 *
 *  **O anonimato é da base.** Uma anónima não guarda o autor na sua linha: fica à
 *  parte, numa tabela que só o próprio autor lê (`ocorrencias_anonimas`). A gestão
 *  recebe-a sem `autorId` e não tem como o saber; o residente junta-o aqui às suas.
 *
 *  **As fotografias vão para o armazenamento de ficheiros**, no contentor privado
 *  `ocorrencias`, em `<organização>/<ocorrência>/<n>-<nome>`, antes de a
 *  ocorrência se gravar; a linha guarda onde estão, e as páginas recebem ligações
 *  assinadas, que valem umas horas e se renovam a cada leitura. */

type Linha = Database["public"]["Tables"]["ocorrencias"]["Row"];

const CONTENTOR = "ocorrencias";
/* Quanto tempo vale a ligação de uma fotografia: a loja lê outra vez a cada
   mudança e a cada entrada, muito antes de ela acabar. */
const VALIDADE_DAS_LIGACOES = 12 * 60 * 60;

/** Uma fotografia como a linha a guarda. */
type FotoGuardada = { caminho: string; nome: string; bytes: number };

function fotosDaLinha(fotos: unknown): FotoGuardada[] {
  if (!Array.isArray(fotos)) return [];
  return fotos.flatMap((f) => (f && typeof f === "object" && typeof (f as FotoGuardada).caminho === "string"
    ? [{ caminho: (f as FotoGuardada).caminho, nome: String((f as FotoGuardada).nome ?? ""), bytes: Number((f as FotoGuardada).bytes) || 0 }]
    : []));
}

/* As ligações assinadas das fotografias, todas de uma vez. Uma que falhe fica
   sem ligação, e a miniatura fica vazia em vez de partir a lista. */
async function ligacoesAssinadas(caminhos: readonly string[]): Promise<Map<string, string>> {
  if (caminhos.length === 0) return new Map();
  const { data } = await ligacao().storage.from(CONTENTOR).createSignedUrls([...caminhos], VALIDADE_DAS_LIGACOES);
  return new Map((data ?? []).flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl] as const] : [])));
}

function ocorrenciaDaLinha(l: Linha, autorAnonimo: string | undefined, ligacoes: ReadonlyMap<string, string>): Ocorrencia {
  const resposta = l.resposta as Ocorrencia["resposta"] | null;
  const fotos: Foto[] = fotosDaLinha(l.fotos).map((f) => ({ ...f, url: ligacoes.get(f.caminho) ?? "" }));
  return {
    id: l.id,
    casaId: l.casa_id,
    /* Numa anónima vista pela gestão, vazio: é o que a base lhe dá. */
    autorId: l.autor_id ?? autorAnonimo ?? "",
    tipo: l.tipo as TipoDeOcorrencia,
    onde: l.onde,
    assunto: l.assunto,
    descricao: l.descricao,
    criada: l.criada,
    ...(l.editada ? { editada: l.editada } : {}),
    estado: l.estado as EstadoDeOcorrencia,
    ...(l.urgencia ? { urgencia: l.urgencia as Urgencia } : {}),
    ...(fotos.length > 0 ? { fotos } : {}),
    ...(l.anonima ? { anonima: true } : {}),
    ...(resposta ? { resposta } : {}),
  };
}

const loja = criarLojaDaBase<Ocorrencia[]>({
  nome: "ocorrencias",
  vazio: [],
  tabelas: [{ tabela: "ocorrencias" }, { tabela: "ocorrencias_anonimas" }],
  carregar: async (organizacao) => {
    const base = ligacao();
    const [linhas, anonimas] = await Promise.all([
      lerTodas((de, ate) => base.from("ocorrencias").select("*").eq("organizacao_id", organizacao)
        .order("criada", { ascending: false }).order("id").range(de, ate)),
      lerTodas((de, ate) => base.from("ocorrencias_anonimas").select("*").eq("organizacao_id", organizacao)
        .order("ocorrencia_id").range(de, ate)),
    ]);
    const autores = new Map(anonimas.map((a) => [a.ocorrencia_id, a.autor_id]));
    const ligacoes = await ligacoesAssinadas(linhas.flatMap((l) => fotosDaLinha(l.fotos).map((f) => f.caminho)));
    return linhas.map((l) => ocorrenciaDaLinha(l, autores.get(l.id), ligacoes));
  },
});

/** As ocorrências que quem está na sessão pode ver, da mais recente para trás:
 *  o residente as suas, a gestão as da organização (as anónimas sem autor). */
export const useOcorrencias = () => loja.use();
export const lerOcorrencias = () => loja.ler();

/* --- Escrever ---------------------------------------------------------------- */

export type ResultadoDaOcorrencia<T = object> = ({ ok: true } & T) | { ok: false; razao: string };

const SEM_ORGANIZACAO = "Os dados da casa ainda não chegaram. Tente outra vez daqui a pouco.";

function aoAcaso(tamanho: number): string {
  const bytes = new Uint8Array(tamanho);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => ALFABETO_DAS_LIGACOES[b % ALFABETO_DAS_LIGACOES.length]).join("");
}

/* O nome do ficheiro no caminho, em base64url, para os acentos e os espaços. */
function paraOCaminho(nome: string): string {
  let binario = "";
  for (const byte of new TextEncoder().encode(nome)) binario += String.fromCharCode(byte);
  return btoa(binario).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/* Guarda as fotografias acabadas de escolher e devolve as da ocorrência como a
   linha as guarda, pela ordem do ecrã. As que já estavam guardadas ficam. Cada
   uma que sobe fica em `subidas`, para se apagar se a seguinte falhar. */
async function guardarFotos(
  organizacao: string,
  id: string,
  fotos: readonly Foto[],
  subidas: string[],
): Promise<FotoGuardada[]> {
  const guardadas: FotoGuardada[] = [];
  for (const foto of fotos) {
    if (foto.caminho && !foto.ficheiro) {
      guardadas.push({ caminho: foto.caminho, nome: foto.nome, bytes: foto.bytes });
      continue;
    }
    if (!foto.ficheiro) continue;
    const caminho = `${organizacao}/${id}/${Date.now().toString(36)}${aoAcaso(4)}-${paraOCaminho(foto.nome)}`;
    const { error } = await ligacao().storage.from(CONTENTOR)
      .upload(caminho, paraSubir(foto.ficheiro));
    if (error) throw error;
    subidas.push(caminho);
    guardadas.push({ caminho, nome: foto.nome, bytes: foto.bytes });
  }
  return guardadas;
}

function apagarFotos(caminhos: readonly string[]) {
  if (caminhos.length === 0) return;
  void ligacao().storage.from(CONTENTOR).remove([...caminhos]);
}

/** Se a ocorrência já está na base: depois de uma falha de rede, a função pode
 *  tê-la gravado sem a resposta chegar. */
async function jaGravada(id: string): Promise<boolean> {
  const { data, error } = await ligacao().from("ocorrencias").select("id").eq("id", id).maybeSingle();
  return !error && data !== null;
}

/* Uma falha sem código depois de chamar a base é a rede: não se sabe se ficou.
   As fotografias não se apagam (tiravam-nas a uma ocorrência gravada), e a frase
   diz para ver antes de mandar outra vez, que a repetição duplicava. */
const recusadaPelaBase = (causa: unknown) => Boolean((causa as { code?: string } | null)?.code);

/** A recusa do armazenamento a uma fotografia, por palavras: a folha já confere
 *  o tamanho e o tipo, mas o contentor pode mudar. */
function recusaDoArmazenamento(causa: unknown): string {
  const { status, statusCode, message = "" } = (causa ?? {}) as { status?: number; statusCode?: string; message?: string };
  const codigo = String(statusCode ?? status ?? "");
  if (codigo === "413" || /maximum allowed size|too large/i.test(message)) {
    return "Uma das fotografias passa dos 10 MB, o máximo de uma fotografia.";
  }
  if (codigo === "415" || /mime type/i.test(message)) return "Uma das fotografias não é JPEG, PNG, WebP, GIF, HEIC ou AVIF.";
  return erroDaBase(causa);
}

/** Se a correcção ficou, pelo dia da edição que se mandou. */
async function correcaoGravada(id: string, editada: string | undefined): Promise<boolean> {
  if (!editada) return false;
  const { data, error } = await ligacao().from("ocorrencias").select("editada").eq("id", id).maybeSingle();
  return !error && data?.editada === editada;
}

const paraALinha = (o: Omit<Ocorrencia, "fotos">, fotos: FotoGuardada[]) => ({
  id: o.id,
  casa_id: o.casaId,
  autor_id: o.autorId,
  tipo: o.tipo,
  onde: o.onde,
  assunto: o.assunto,
  descricao: o.descricao,
  criada: o.criada,
  editada: o.editada ?? null,
  urgencia: o.urgencia ?? null,
  anonima: Boolean(o.anonima),
  fotos,
});

/** Levanta uma ocorrência nova: guarda as fotografias, e depois a ocorrência,
 *  que a base confere — é o próprio, numa casa onde tem contrato. Recusada, as
 *  fotografias que se guardaram apagam-se; numa falha de rede, pergunta-se se
 *  ficou, como nas mensagens. Nunca rejeita. */
export async function registar(nova: Omit<Ocorrencia, "id">): Promise<ResultadoDaOcorrencia<{ ocorrencia: Ocorrencia }>> {
  const organizacao = lerOrganizacaoAtiva()?.id;
  if (!organizacao) return { ok: false, razao: SEM_ORGANIZACAO };
  const ocorrencia: Ocorrencia = { ...nova, id: `oc-${aoAcaso(8)}` };
  const subidas: string[] = [];
  let chamouABase = false;
  try {
    const fotos = await guardarFotos(organizacao, ocorrencia.id, ocorrencia.fotos ?? [], subidas);
    chamouABase = true;
    const { error } = await ligacao().rpc("levantar_ocorrencia", { ocorrencia: json(paraALinha(ocorrencia, fotos)) as never });
    if (error) throw error;
  } catch (causa) {
    if (!chamouABase || recusadaPelaBase(causa)) {
      apagarFotos(subidas);
      return { ok: false, razao: chamouABase ? erroDaBase(causa) : recusaDoArmazenamento(causa) };
    }
    if (await jaGravada(ocorrencia.id)) {
      await loja.recarregar();
      return { ok: true, ocorrencia };
    }
    /* A lista relê-se em silêncio: se ficou, aparece. */
    void loja.recarregar();
    return {
      ok: false,
      razao: "Não foi possível confirmar se a ocorrência ficou registada. Veja a lista antes de a mandar outra vez.",
    };
  }
  await loja.recarregar();
  return { ok: true, ocorrencia };
}

/** Guarda a versão corrigida de uma ocorrência: as fotografias novas guardam-se,
 *  e as que saíram apagam-se depois de a base aceitar. O estado e a resposta são
 *  da gestão, e a base não os deixa mexer. Nunca rejeita. */
export async function alterar(ocorrencia: Ocorrencia, antes?: Ocorrencia): Promise<ResultadoDaOcorrencia> {
  const organizacao = lerOrganizacaoAtiva()?.id;
  if (!organizacao) return { ok: false, razao: SEM_ORGANIZACAO };
  let fotos: FotoGuardada[] = [];
  const subidas: string[] = [];
  let chamouABase = false;
  const jaGuardadas = new Set((antes?.fotos ?? []).flatMap((f) => (f.caminho ? [f.caminho] : [])));
  try {
    fotos = await guardarFotos(organizacao, ocorrencia.id, ocorrencia.fotos ?? [], subidas);
    chamouABase = true;
    const { error } = await ligacao().rpc("corrigir_ocorrencia", { ocorrencia: json(paraALinha(ocorrencia, fotos)) as never });
    if (error) throw error;
  } catch (causa) {
    if (!chamouABase || recusadaPelaBase(causa)) {
      apagarFotos(subidas);
      return { ok: false, razao: chamouABase ? erroDaBase(causa) : recusaDoArmazenamento(causa) };
    }
    /* Sem resposta: pergunta-se pela edição que se mandou. Ficou, é uma correcção
       como as outras; não se sabe, as fotografias ficam e a lista relê-se. */
    if (!(await correcaoGravada(ocorrencia.id, ocorrencia.editada))) {
      void loja.recarregar();
      return {
        ok: false,
        razao: "Não foi possível confirmar se a correcção ficou guardada. Veja a ocorrência antes de a mandar outra vez.",
      };
    }
  }
  const ficam = new Set(fotos.map((f) => f.caminho));
  apagarFotos([...jaGuardadas].filter((c) => !ficam.has(c)));
  await loja.recarregar();
  return { ok: true };
}

/** Tira uma ocorrência, com as fotografias dela. Só o autor. Nunca rejeita. */
export async function eliminar(ocorrencia: Ocorrencia): Promise<ResultadoDaOcorrencia> {
  try {
    const { error } = await ligacao().rpc("eliminar_ocorrencia", { qual: ocorrencia.id });
    if (error) throw error;
  } catch (causa) {
    return { ok: false, razao: erroDaBase(causa) };
  }
  apagarFotos((ocorrencia.fotos ?? []).flatMap((f) => (f.caminho ? [f.caminho] : [])));
  loja.mudar((lista) => lista.filter((o) => o.id !== ocorrencia.id));
  return { ok: true };
}

/** O que a gestão muda numa ocorrência: o estado e a resposta, os dois de uma
 *  vez, como o pop-up da Manutenção os guarda. Sem resposta, a ocorrência fica
 *  sem ela, mesmo que tivesse uma. */
export type MudancaDaGestao = Pick<Ocorrencia, "estado" | "resposta">;

/** Guarda o que a gestão mudou numa ocorrência — o estado e a resposta. As regras
 *  do que se pode guardar (uma ocorrência fechada sem seguimento leva sempre
 *  resposta) estão em `gestao/manutencao.ts`, onde o pop-up as lê antes de chegar
 *  aqui. Nunca rejeita. */
export async function mudarPelaGestao(id: string, mudanca: MudancaDaGestao): Promise<ResultadoDaOcorrencia> {
  try {
    const { error } = await ligacao().from("ocorrencias")
      .update({ estado: mudanca.estado, resposta: (mudanca.resposta ?? null) as never })
      .eq("id", id);
    if (error) throw error;
  } catch (causa) {
    return { ok: false, razao: erroDaBase(causa) };
  }
  loja.mudar((lista) => lista.map((o) => {
    if (o.id !== id) return o;
    const { resposta: _antiga, ...resto } = o;
    return { ...resto, estado: mudanca.estado, ...(mudanca.resposta ? { resposta: mudanca.resposta } : {}) };
  }));
  return { ok: true };
}

/* --- Levar uma ocorrência até à página ----------------------------------
   O sino abre a ficha onde o residente estiver, mas corrigir é outra coisa: o
   formulário vive na página das ocorrências e não se duplica na barra de
   cima. O pedido fica aqui, a navegação leva lá, e a página recolhe-o ao
   montar. Consome-se à leitura de propósito: um pedido que ficasse reabria o
   formulário da próxima vez que se entrasse na página. */
let correccaoPedida: string | null = null;

export function pedirCorreccao(id: string) {
  correccaoPedida = id;
}

export function recolherCorreccao() {
  const id = correccaoPedida;
  correccaoPedida = null;
  return id;
}

/* --- As palavras ----------------------------------------------------------
   O estado é o mesmo nos dois casos, a palavra não: uma sugestão não se
   resolve, aceita-se, e não fica "em curso" mas em análise. Tratar as duas
   pelo mesmo nome soaria a formulário de empresa. */
export const ESTADOS: Record<TipoDeOcorrencia, Record<EstadoDeOcorrencia, string>> = {
  problema: {
    recebida: "Recebida", emCurso: "Em curso",
    concluida: "Resolvida", semSeguimento: "Sem seguimento",
  },
  sugestao: {
    recebida: "Recebida", emCurso: "Em análise",
    concluida: "Resolvida", semSeguimento: "Sem seguimento",
  },
};

/** A cor de cada estado. A palavra vai sempre junto: a cor sozinha não diz
 *  nada a quem não a distingue. */
export const TOM: Record<EstadoDeOcorrencia, string> = {
  recebida: "o-badge--info",
  emCurso: "o-badge--warning",
  concluida: "o-badge--success",
  semSeguimento: "",
};

export const TIPOS: { id: TipoDeOcorrencia; nome: string; icone: string; dica: string }[] = [
  { id: "problema", nome: "Problema", icone: "wrench", dica: "Algo avariado ou que não está bem" },
  { id: "sugestao", nome: "Sugestão", icone: "sparkles", dica: "Uma ideia para a casa ou para a gestão" },
];

export const URGENCIAS: { id: Urgencia; nome: string }[] = [
  { id: "podeEsperar", nome: "Pode esperar" },
  { id: "incomoda", nome: "Incomoda" },
  { id: "urgente", nome: "Urgente" },
];

/** Só está em aberto o que ainda espera alguma coisa da gestão.
 *  Pede só o estado: a gestão conta com ela ocorrências a que tirou o autor,
 *  e a pergunta não depende de quem escreveu. */
export const emAberto = (o: Pick<Ocorrencia, "estado">) =>
  o.estado === "recebida" || o.estado === "emCurso";

/** Já passou pelas mãos de alguém: alterar o texto agora muda aquilo a que a
 *  gestão respondeu, ou aquilo que está a ser tratado neste momento. */
export const jaMexida = (o: Ocorrencia) => Boolean(o.resposta) || o.estado !== "recebida";

/* --- Onde ----------------------------------------------------------------
   Os espaços comuns são dados e mudam de casa para casa; o quarto é de quem
   está a ver; a casa em geral e a gestão são de todas. A lista sai daqui para
   que o formulário e a lista digam o mesmo sítio pelo mesmo nome.
   Numa casa inteira não há "o meu quarto": a casa toda é de quem a arrenda, e
   "a casa em geral" já diz tudo. */
export type Local = { id: string; nome: string; icone: string };

/** Os sítios de uma ocorrência ou de uma instrução, pela ordem da casa: o
 *  quarto, os espaços comuns, a casa em geral e a gestão (só das ocorrências: as
 *  instruções deixaram-na a 21 de outubro de 2026, e a página delas tira-a).
 *
 *  **Os espaços são todos** (`espacosEEquipamentos`), e não só os que se
 *  reservam (`zonas`). A sala e a casa de banho de serviço do Lavradio não se
 *  marcam, mas avariam, sujam-se e têm instruções como os outros; lidos das
 *  reservas, ficavam de fora, e quem quisesse dizer que a sanita da entrada
 *  pinga tinha de o arrumar em "a casa em geral". É também a lista onde a
 *  gestão procura o nome do sítio (`ondeDaOcorrencia`, em `gestao/casas.ts`):
 *  sendo a mesma dos dois lados, a ocorrência diz o mesmo sítio a quem a
 *  escreveu e a quem a trata. */
export function locaisDaCasa(
  unidade: Unidade,
  espacos: readonly Pick<Zona, "id" | "nome" | "icone">[],
): Local[] {
  return [
    ...(unidade.tipo === "quarto"
      ? [{ id: "quarto", nome: `O meu quarto · ${unidade.nome}`, icone: "bed" }]
      : []),
    ...espacos.map((z) => ({ id: z.id, nome: z.nome, icone: z.icone })),
    { id: "casa", nome: "A casa em geral", icone: "building" },
    { id: "gestao", nome: "A gestão", icone: "users" },
  ];
}

/** O sítio de uma ocorrência, em palavras. Um espaço apagado depois de alguém
 *  o ter reportado deixa de constar da lista, e a ocorrência fica sem sítio —
 *  daí a saída pelo genérico em vez de um espaço em branco. */
export function ondeE(onde: string, locais: Local[]) {
  return locais.find((l) => l.id === onde) ?? { id: onde, nome: "Na casa", icone: "building" };
}
