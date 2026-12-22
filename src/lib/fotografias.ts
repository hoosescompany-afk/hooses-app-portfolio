import { criarLojaDaBase, lerTodas } from "./lojaDaBase";
import { erroDaBase, ligacao } from "./supabase";
import type { Database } from "./tiposDaBase";

/* ---------------------------------------------------------------------------
   As fotografias de cada quarto, de cada casa inteira e de cada casa
   ----------------------------------------------------------------------------
   **No servidor**, desde a fase 4 da passagem ao servidor (migração
   `20261012224405_fotografias_e_faturas.sql`): a imagem e a miniatura vão para
   o contentor privado `fotografias` do armazenamento de ficheiros, em
   `<organização>/<fotografia>/<imagem|miniatura>.<webp|jpg>`, e a tabela
   `fotografias` diz de quem é cada uma, o nome e a ordem. Só a gestão da
   organização lhes chega, e abrem em qualquer aparelho dela; as páginas recebem
   ligações assinadas, que valem doze horas e se renovam ao ler outra vez. As que
   se guardaram antes, no IndexedDB de um browser, ficaram lá, e não passam:
   carregam-se outra vez. As páginas só conhecem o `useFotografias` e o
   `useCapa`.

   Antes de guardar, cada imagem é reduzida a 1600 píxeis no lado maior, que
   chega para a ver em ecrã inteiro num portátil, e ganha uma miniatura de 320
   para o azulejo dos cartões e para a grelha da ficha. Uma fotografia de 12
   megapíxeis passa de 4 MB a uns 300 KB, e a lista não carrega doze originais
   para mostrar doze quadrados de 48 píxeis.

   A primeira é a capa: é a que aparece no azulejo do cartão. "Tornar capa"
   passa uma para a frente.
   ------------------------------------------------------------------------ */

export const MAX_FOTOGRAFIAS = 12;
const LADO_MAIOR = 1600;
const LADO_DA_MINIATURA = 320;

/** De quem são as fotografias: de uma unidade — um quarto, ou uma casa
 *  arrendada inteira — ou de uma casa, desde 7 de outubro de 2026, para a
 *  página das Casas. */
export type DonoDasFotografias = { unidadeId: string } | { casaId: string };

/** A chave com que as fotografias de um dono se arrumam: o id da unidade, ou
 *  `casa:` e o id da casa, que nenhum id de unidade tem. */
export const chaveDoDono = (dono: DonoDasFotografias) =>
  ("unidadeId" in dono ? dono.unidadeId : `casa:${dono.casaId}`);

/** O que as páginas recebem: endereços prontos a pôr numa `<img>`. */
export type FotografiaGuardada = {
  id: string;
  nome: string;
  url: string;
  miniatura: string;
};

/* --- O servidor ------------------------------------------------------------ */

type Linha = Database["public"]["Tables"]["fotografias"]["Row"];

const CONTENTOR = "fotografias";
const VALIDADE_DAS_LIGACOES = 12 * 60 * 60;
/** Uma ligação que acaba dentro de duas horas pede-se outra vez ao ler. */
const RENOVAR_ANTES = 2 * 60 * 60 * 1000;

/* As ligações assinadas, pelo caminho do ficheiro. Guardam-se de uma leitura para
   a outra: o aviso de outro aparelho lê a tabela outra vez, e uma ligação nova
   para a mesma imagem obrigava o browser a descarregá-la de novo. */
const assinadas = new Map<string, { url: string; ate: number }>();

async function assinar(caminhos: readonly string[]): Promise<boolean> {
  const agora = Date.now();
  const faltam = [...new Set(caminhos)].filter((c) => (assinadas.get(c)?.ate ?? 0) <= agora + RENOVAR_ANTES);
  let tudo = true;
  for (let i = 0; i < faltam.length; i += 200) {
    const { data, error } = await ligacao().storage.from(CONTENTOR)
      .createSignedUrls(faltam.slice(i, i + 200), VALIDADE_DAS_LIGACOES);
    if (error) {
      tudo = false;
      continue;
    }
    for (const d of data ?? []) {
      if (d.path && d.signedUrl) assinadas.set(d.path, { url: d.signedUrl, ate: agora + VALIDADE_DAS_LIGACOES * 1000 });
      else tudo = false;
    }
  }
  return tudo;
}

const donoDaLinha = (l: Linha) => l.unidade_id ?? `casa:${l.casa_id}`;

type EmMemoria = {
  linhas: Linha[];
  /** As de cada dono, pela ordem: a primeira é a capa. */
  porDono: ReadonlyMap<string, FotografiaGuardada[]>;
  erro: string | null;
};

function emMemoria(linhas: Linha[], erro: string | null = null): EmMemoria {
  const porDono = new Map<string, FotografiaGuardada[]>();
  const pelaOrdem = [...linhas].sort((a, b) => a.ordem - b.ordem || a.criada_em.localeCompare(b.criada_em));
  for (const l of pelaOrdem) {
    const chave = donoDaLinha(l);
    const lista = porDono.get(chave) ?? [];
    lista.push({
      id: l.id,
      nome: l.nome,
      url: assinadas.get(l.caminho)?.url ?? "",
      miniatura: assinadas.get(l.caminho_da_miniatura)?.url ?? "",
    });
    porDono.set(chave, lista);
  }
  return { linhas, porDono, erro };
}

const SEM_LIGACOES = "Não foi possível abrir as fotografias guardadas no servidor. Recarregue a página.";

const loja = criarLojaDaBase<EmMemoria>({
  nome: "fotografias",
  vazio: emMemoria([]),
  tabelas: [{ tabela: "fotografias" }],
  carregar: async (organizacao) => {
    const linhas = await lerTodas((de, ate) => ligacao().from("fotografias").select("*")
      .eq("organizacao_id", organizacao).order("ordem").order("criada_em").range(de, ate));
    const assinou = await assinar(linhas.flatMap((l) => [l.caminho, l.caminho_da_miniatura]));
    return emMemoria(linhas, assinou ? null : SEM_LIGACOES);
  },
});

/* --- As imagens ---------------------------------------------------------- */

/** A imagem reduzida ao `lado` maior, em WebP, ou em JPEG onde o browser não
 *  escreva WebP. A orientação da câmara aplica-se antes de desenhar, para uma
 *  fotografia tirada ao alto não ficar deitada. */
async function reduzir(ficheiro: Blob, lado: number): Promise<Blob> {
  const bitmap = await createImageBitmap(ficheiro, { imageOrientation: "from-image" });
  const escala = Math.min(1, lado / Math.max(bitmap.width, bitmap.height));
  const largura = Math.round(bitmap.width * escala);
  const altura = Math.round(bitmap.height * escala);
  const tela = document.createElement("canvas");
  tela.width = largura;
  tela.height = altura;
  const pincel = tela.getContext("2d");
  if (!pincel) throw new Error("Não foi possível preparar a fotografia.");
  pincel.drawImage(bitmap, 0, 0, largura, altura);
  bitmap.close();
  const comTipo = (tipo: string) =>
    new Promise<Blob | null>((resolver) => tela.toBlob(resolver, tipo, 0.82));
  const webp = await comTipo("image/webp");
  if (webp && webp.type === "image/webp") return webp;
  const jpeg = await comTipo("image/jpeg");
  if (!jpeg) throw new Error("Não foi possível preparar a fotografia.");
  return jpeg;
}

const extensao = (imagem: Blob) => (imagem.type === "image/webp" ? "webp" : "jpg");

/* --- Guardar, apagar e arrumar -------------------------------------------- */

const SEM_ORGANIZACAO = "Os dados da organização ainda não chegaram. Tente outra vez daqui a pouco.";

/** Guarda uma fotografia de um dono: a imagem e a miniatura, e depois a linha.
 *  Recusada a linha, os ficheiros apagam-se. */
async function guardarUma(organizacao: string, dono: DonoDasFotografias, ficheiro: File, ordem: number): Promise<Linha> {
  const [imagem, miniatura] = await Promise.all([reduzir(ficheiro, LADO_MAIOR), reduzir(ficheiro, LADO_DA_MINIATURA)]);
  const id = crypto.randomUUID();
  const caminho = `${organizacao}/${id}/imagem.${extensao(imagem)}`;
  const caminhoDaMiniatura = `${organizacao}/${id}/miniatura.${extensao(miniatura)}`;
  const contentor = ligacao().storage.from(CONTENTOR);
  const guardados: string[] = [];
  try {
    for (const [onde, blob] of [[caminho, imagem], [caminhoDaMiniatura, miniatura]] as const) {
      const { error } = await contentor.upload(onde, blob, { contentType: blob.type });
      if (error) throw error;
      guardados.push(onde);
    }
    const { data, error } = await ligacao().from("fotografias").insert({
      id,
      organizacao_id: organizacao,
      /* Numa unidade, a base põe a casa dela. */
      casa_id: "casaId" in dono ? dono.casaId : "",
      unidade_id: "unidadeId" in dono ? dono.unidadeId : null,
      nome: ficheiro.name.slice(0, 300),
      ordem,
      caminho,
      caminho_da_miniatura: caminhoDaMiniatura,
    }).select().single();
    if (error) throw error;
    return data;
  } catch (causa) {
    if (guardados.length > 0) void contentor.remove(guardados);
    throw causa;
  }
}

/** Os ficheiros das fotografias destas unidades, como estão em memória: para a
 *  loja das casas os apagar depois de retirar um quarto ou de mudar o regime,
 *  que apagam as linhas com as unidades. Pede-se antes de gravar, enquanto a
 *  memória ainda as tem. */
export function ficheirosDasFotografiasDe(unidadeIds: readonly string[]): string[] {
  const ids = new Set(unidadeIds);
  return loja.ler().linhas
    .filter((l) => l.unidade_id !== null && ids.has(l.unidade_id))
    .flatMap((l) => [l.caminho, l.caminho_da_miniatura]);
}

/** Apaga estes ficheiros do armazenamento, sem esperar nem avisar: as linhas já
 *  saíram, e um ficheiro que fique é só espaço. */
export function apagarFicheirosDasFotografias(caminhos: readonly string[]) {
  if (caminhos.length > 0) void ligacao().storage.from(CONTENTOR).remove([...caminhos]);
}

/* --- O que as páginas usam ---------------------------------------------- */

const SEM_NENHUMA: FotografiaGuardada[] = [];

/** As fotografias de um dono, a primeira é a capa, e as ações sobre elas.
 *  `acrescentar` devolve quantas entraram e, quando alguma ficou de fora, a
 *  razão, dita por palavras para a ficha a mostrar; `apagar` e `tornarCapa`
 *  devolvem a razão de uma recusa, ou `null`. Nenhuma rejeita. */
export function useFotografias(dono: DonoDasFotografias) {
  const chave = chaveDoDono(dono);
  const { porDono, erro } = loja.use();
  const fotografias = porDono.get(chave) ?? SEM_NENHUMA;
  const carregada = loja.organizacao() !== null;

  async function acrescentar(ficheiros: FileList | File[]): Promise<{ entraram: number; aviso: string | null }> {
    const organizacao = loja.organizacao();
    if (!organizacao) return { entraram: 0, aviso: SEM_ORGANIZACAO };
    const imagens = [...ficheiros].filter((f) => f.type.startsWith("image/"));
    const ignoradas = ficheiros.length - imagens.length;
    const existentes = loja.ler().linhas.filter((l) => donoDaLinha(l) === chave);
    const lugares = MAX_FOTOGRAFIAS - existentes.length;
    const aGuardar = imagens.slice(0, Math.max(0, lugares));
    const deFora = imagens.length - aGuardar.length;
    const avisos: string[] = [];
    if (ignoradas > 0) avisos.push(ignoradas === 1 ? "Um ficheiro não era imagem." : `${ignoradas} ficheiros não eram imagens.`);
    /* Sem dizer de quê: a mesma frase serve um quarto e uma casa, e quantas
       cabem é o que interessa a quem escolheu de mais. */
    if (deFora > 0) {
      avisos.push(`Só cabem ${MAX_FOTOGRAFIAS} fotografias: ${deFora === 1 ? "uma ficou" : `${deFora} ficaram`} de fora.`);
    }

    let ordem = existentes.reduce((m, l) => Math.max(m, l.ordem), -1);
    let entraram = 0;
    for (const ficheiro of aGuardar) {
      try {
        ordem += 1;
        const linha = await guardarUma(organizacao, dono, ficheiro, ordem);
        await assinar([linha.caminho, linha.caminho_da_miniatura]);
        loja.mudar((atual) => emMemoria([...atual.linhas.filter((l) => l.id !== linha.id), linha], atual.erro));
        entraram += 1;
      } catch {
        avisos.push(`Não foi possível guardar ${ficheiro.name}.`);
      }
    }
    return { entraram, aviso: avisos.length ? avisos.join(" ") : null };
  }

  async function apagar(id: string): Promise<string | null> {
    const linha = loja.ler().linhas.find((l) => l.id === id);
    if (!linha) return null;
    try {
      const { error } = await ligacao().from("fotografias").delete().eq("id", id);
      if (error) return erroDaBase(error);
    } catch (causa) {
      return erroDaBase(causa);
    }
    apagarFicheirosDasFotografias([linha.caminho, linha.caminho_da_miniatura]);
    loja.mudar((atual) => emMemoria(atual.linhas.filter((l) => l.id !== id), atual.erro));
    return null;
  }

  /** Passa uma fotografia para a frente: a capa é a primeira. */
  async function tornarCapa(id: string): Promise<string | null> {
    const doDono = loja.ler().linhas.filter((l) => donoDaLinha(l) === chave);
    const primeira = doDono.reduce((m, l) => Math.min(m, l.ordem), 0);
    if (!doDono.some((l) => l.id === id)) return null;
    try {
      const { error } = await ligacao().from("fotografias").update({ ordem: primeira - 1 }).eq("id", id);
      if (error) return erroDaBase(error);
    } catch (causa) {
      return erroDaBase(causa);
    }
    loja.mudar((atual) => emMemoria(atual.linhas.map((l) => (l.id === id ? { ...l, ordem: primeira - 1 } : l)), atual.erro));
    return null;
  }

  return { carregada, fotografias, erro, acrescentar, apagar, tornarCapa };
}

/** A miniatura da capa de um dono, para o azulejo de um cartão; `null`
 *  enquanto não houver fotografias, e o cartão mostra o ícone. */
export function useCapa(dono: DonoDasFotografias): string | null {
  return loja.use().porDono.get(chaveDoDono(dono))?.[0]?.miniatura || null;
}
