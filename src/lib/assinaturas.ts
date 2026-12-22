import { useCallback, useMemo, useSyncExternalStore } from "react";
import type { AssinaturaNoContrato } from "../contratacao/documento";
import { isoLocal } from "./formato";
import { lerOrganizacaoAtiva } from "./lojaDaBase";
import { supabase } from "./supabase";

/* ---------------------------------------------------------------------------
   A assinatura de cada proprietário, no servidor
   ----------------------------------------------------------------------------
   Ver docs/cadernos/2026-10-07-casa-configuravel.md, secção 3-A.

   O Bruno, a 11 de outubro de 2026: "nas casas onde eu seja o proprietário e
   para poupar constrangimentos futuros, quero que já apareça a minha
   assinatura, assim no meu caso em concreto bastará recolher as assinaturas dos
   inquilinos". Vale para qualquer proprietário que o queira.

   **Guarda-se no servidor, e nunca no repositório nem no seed**: uma
   assinatura no código ia para onde o código fosse. Desde a fase 3 da passagem
   ao servidor (migração `20261012214624_modelos_e_assinaturas.sql`), a imagem
   vai para o contentor privado `assinaturas` do armazenamento de ficheiros, em
   `<organização>/<proprietário>/<instante>.png`, e a tabela `assinaturas` diz
   onde está, o tamanho e o consentimento. Só a gestão da organização lhes chega,
   e abre em qualquer aparelho dela. As que se guardaram antes, no browser,
   ficaram lá, e não passam: carregam-se outra vez.

   A chave é o id do proprietário (`Proprietario.id`): a assinatura é da
   pessoa, e vai nos contratos de todas as casas de que ela é dona.

   **Guardar pede o consentimento expresso**, a caixa marcada com
   `AUTORIZACAO_DA_ASSINATURA`, e regista o dia (`consentidaEm`) e a frase que
   se autorizou; sem ele, `guardarAssinatura` recusa. "Retirar assinatura"
   apaga-a, e os contratos gerados a seguir voltam a ter a linha em branco.

   **Quem lhe chega é a gestão da organização**, toda: qualquer gestor pode
   carregar ou usar a assinatura de um proprietário, e a base guarda quem a
   guardou (`guardada_por`). Quando um proprietário tiver conta ligada ao seu
   registo, só o próprio a carrega, vê ou retira, e cada uso fica registado
   (ver "Por decidir" no CLAUDE.md). As páginas só conhecem o que vem exportado.

   **O que se guarda é já a assinatura limpa**: o PNG que sai de
   `prepararAssinatura` — o traço sem o papel, recortado, numa cor só
   (`limpezaDaAssinatura.ts`) —, e não a fotografia que se carregou, que não
   fica em lado nenhum.
   ------------------------------------------------------------------------ */

/** A frase do consentimento, tal como a caixa a mostra e como se guarda com a
 *  assinatura. */
export const AUTORIZACAO_DA_ASSINATURA =
  "Autorizo que esta assinatura seja posta nos contratos gerados das casas de que sou proprietário";

/** A assinatura limpa, pronta a guardar e a mostrar antes de guardar. */
export type AssinaturaPreparada = {
  /** O PNG, com o fundo transparente. */
  png: Blob;
  largura: number;
  altura: number;
  /** Um aviso para mostrar com ela — pouca resolução —, ou nada. */
  aviso: string | null;
  /** Um endereço `blob:` do PNG, para o `<img>` da pré-visualização. Quem o
   *  pediu liberta-o (`URL.revokeObjectURL`) quando deixar de o mostrar. */
  url: string;
};

export type PreparacaoDaAssinatura = { ok: true; assinatura: AssinaturaPreparada } | { ok: false; razao: string };

/** A assinatura guardada de um proprietário, como as páginas a recebem. */
export type AssinaturaGuardada = {
  proprietarioId: string;
  /** O dia em que se deu o consentimento, "AAAA-MM-DD". */
  consentidaEm: string;
  /** Quando se guardou, "AAAA-MM-DDTHH:MM". */
  guardadaEm: string;
  largura: number;
  altura: number;
  /** Um endereço `blob:` pronto a pôr num `<img>`. Vale enquanto a página
   *  estiver aberta; não se guarda nem se partilha. */
  url: string;
};

/** O que um ecrã sabe das assinaturas de vários proprietários. */
export type EstadoDasAssinaturas = {
  /** Já se foi ver ao servidor a de todos. Antes disso, um proprietário fora
   *  de `porProprietario` ainda não quer dizer que não a tem. */
  carregadas: boolean;
  /** As que estão guardadas, pelo id do proprietário. */
  porProprietario: ReadonlyMap<string, AssinaturaGuardada>;
  /** O que não se conseguiu ler, por palavras, para a página mostrar numa
   *  nota. */
  erro: string | null;
};

/** O que um ecrã sabe da assinatura de um proprietário. */
export type EstadoDaAssinatura = {
  carregada: boolean;
  assinatura: AssinaturaGuardada | null;
  erro: string | null;
};

/** O que guardar e retirar devolvem: nunca rejeitam, e uma recusa traz a
 *  razão, por palavras, para o pop-up a mostrar. */
export type ResultadoDaAssinatura = { ok: true } | { ok: false; razao: string };

type Registo = {
  /** A chave. */
  proprietarioId: string;
  png: Blob;
  largura: number;
  altura: number;
  consentidaEm: string;
  guardadaEm: string;
  /** A frase que se autorizou, para se saber, um dia, o que se autorizou. */
  autorizacao: string;
};

/* --- Preparar: a leitura e a escrita da imagem pelo canvas ----------------- */

/** Uma fotografia de telemóvel tem doze megapíxeis, e a limpeza percorre-os
 *  várias vezes. A dois mil píxeis no lado maior a assinatura ainda fica com
 *  mais do que os 1200 que se guardam, e a limpeza demora uma fracção. */
const LADO_MAXIMO_DA_LEITURA = 2000;

const TIPOS_ACEITES = ["image/png", "image/jpeg"];

/** PNG ou JPG, pelo tipo, ou pela extensão quando o browser não diz o tipo. */
function eImagemAceite(ficheiro: Blob): boolean {
  if (TIPOS_ACEITES.includes(ficheiro.type)) return true;
  if (ficheiro.type) return false;
  const nome = typeof File !== "undefined" && ficheiro instanceof File ? ficheiro.name.toLowerCase() : "";
  return /\.(png|jpe?g)$/.test(nome);
}

/** Lê a imagem da assinatura, limpa-a (`limparAssinatura`) e devolve-a em PNG,
 *  pronta a mostrar numa linha de assinatura e a guardar. Não guarda nada.
 *  Recusa, com a razão, o que não for PNG nem JPG, o que não se deixe abrir, e
 *  uma imagem onde a limpeza não encontre uma assinatura. A orientação da
 *  câmara aplica-se antes, para uma fotografia tirada ao alto não ficar
 *  deitada. */
export async function prepararAssinatura(ficheiro: Blob): Promise<PreparacaoDaAssinatura> {
  if (!eImagemAceite(ficheiro)) {
    return { ok: false, razao: "A assinatura tem de vir em PNG ou JPG. Fotografe-a ou digitalize-a num desses." };
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(ficheiro, { imageOrientation: "from-image" });
  } catch {
    return { ok: false, razao: "Não foi possível abrir esta imagem. Experimente outra, em PNG ou JPG." };
  }
  const escala = Math.min(1, LADO_MAXIMO_DA_LEITURA / Math.max(bitmap.width, bitmap.height));
  const largura = Math.max(1, Math.round(bitmap.width * escala));
  const altura = Math.max(1, Math.round(bitmap.height * escala));
  const tela = document.createElement("canvas");
  tela.width = largura;
  tela.height = altura;
  const pincel = tela.getContext("2d", { willReadFrequently: true });
  if (!pincel) {
    bitmap.close();
    return { ok: false, razao: "Este browser não deixou preparar a imagem. Experimente noutro." };
  }
  pincel.drawImage(bitmap, 0, 0, largura, altura);
  bitmap.close();

  /* A limpeza só se carrega quando alguém carrega uma assinatura: a ficha da
     casa e a do rascunho, que importam este ficheiro, não precisam dela. */
  let limpeza: typeof import("./limpezaDaAssinatura");
  try {
    limpeza = await import("./limpezaDaAssinatura");
  } catch {
    return { ok: false, razao: "Não foi possível preparar a assinatura. Experimente outra vez." };
  }
  const limpa = limpeza.limparAssinatura(pincel.getImageData(0, 0, largura, altura));
  if (!limpa.ok) return limpa;

  const { data, width, height } = limpa.imagem;
  const saida = document.createElement("canvas");
  saida.width = width;
  saida.height = height;
  const pincelDaSaida = saida.getContext("2d");
  if (!pincelDaSaida) return { ok: false, razao: "Este browser não deixou preparar a imagem. Experimente noutro." };
  pincelDaSaida.putImageData(new ImageData(data, width, height), 0, 0);
  const png = await new Promise<Blob | null>((resolver) => saida.toBlob(resolver, "image/png"));
  if (!png) return { ok: false, razao: "Não foi possível preparar a assinatura. Experimente outra vez." };
  return {
    ok: true,
    assinatura: { png, largura: width, altura: height, aviso: limpa.aviso, url: URL.createObjectURL(png) },
  };
}

/* --- O servidor --------------------------------------------------------------- */

/* O nome do canal entre separadores, o de sempre. */
const BASE = "hooses-assinaturas";
const CONTENTOR = "assinaturas";

/* Sem sessão — e por isso sem organização — não há assinaturas: quem lê recebe
   "não há", e só quem quis guardar ouve o aviso. Como no contrato assinado. */
class SemOndeGuardar extends Error {}

function organizacao(): string {
  const id = lerOrganizacaoAtiva()?.id;
  if (!id || !supabase) throw new SemOndeGuardar("Sem sessão, não há onde guardar assinaturas.");
  return id;
}

/** A linha de um proprietário, ou `undefined` quando não tem assinatura. */
async function linhaDe(proprietarioId: string) {
  const org = organizacao();
  const { data, error } = await supabase!.from("assinaturas").select("*")
    .eq("organizacao_id", org).eq("proprietario_id", proprietarioId).maybeSingle();
  if (error) throw error;
  return data ?? undefined;
}

async function registoDe(proprietarioId: string): Promise<Registo | undefined> {
  const linha = await linhaDe(proprietarioId);
  if (!linha) return undefined;
  const { data: png, error } = await supabase!.storage.from(CONTENTOR).download(linha.caminho);
  if (error) throw error;
  return {
    proprietarioId,
    png,
    largura: linha.largura,
    altura: linha.altura,
    consentidaEm: linha.consentida_em,
    guardadaEm: linha.guardada_em,
    autorizacao: linha.autorizacao,
  };
}

/* --- O que está carregado -------------------------------------------------------
   Uma memória só para todos os proprietários, com uma lista de ouvintes e um
   número que sobe a cada mudança: a ficha do rascunho quer as de todos os
   proprietários da casa de uma vez, e a ficha da casa a de cada um. */

/** O que se sabe de cada proprietário: a assinatura, ou `null` quando se foi
 *  ver e não há. Sem entrada, ainda não se foi ver. */
const conhecidas = new Map<string, AssinaturaGuardada | null>();
const erros = new Map<string, string>();
const aCarregar = new Set<string>();
/** Sobe a cada escrita de um proprietário: uma leitura que começou antes dela
 *  sabe menos do que ela, e não a desfaz. */
const escritas = new Map<string, number>();
const ouvintes = new Set<() => void>();
let versao = 0;

function avisar() {
  versao += 1;
  ouvintes.forEach((f) => f());
}

function definir(proprietarioId: string, assinatura: AssinaturaGuardada | null) {
  /* O endereço antigo liberta-se: segura a imagem em memória. */
  const antes = conhecidas.get(proprietarioId);
  if (antes && antes.url !== assinatura?.url) URL.revokeObjectURL(antes.url);
  conhecidas.set(proprietarioId, assinatura);
}

const paraAsPaginas = (r: Registo): AssinaturaGuardada => ({
  proprietarioId: r.proprietarioId,
  consentidaEm: r.consentidaEm,
  guardadaEm: r.guardadaEm,
  largura: r.largura,
  altura: r.altura,
  url: URL.createObjectURL(r.png),
});

async function carregar(proprietarioId: string) {
  const escrita = escritas.get(proprietarioId) ?? 0;
  try {
    const registo = await registoDe(proprietarioId);
    if ((escritas.get(proprietarioId) ?? 0) !== escrita) return;
    definir(proprietarioId, registo ? paraAsPaginas(registo) : null);
    erros.delete(proprietarioId);
  } catch (erro) {
    if ((escritas.get(proprietarioId) ?? 0) !== escrita) return;
    definir(proprietarioId, null);
    if (erro instanceof SemOndeGuardar) erros.delete(proprietarioId);
    else erros.set(proprietarioId, "Não foi possível ler a assinatura guardada no servidor.");
  }
  avisar();
}

function pedir(ids: readonly string[]) {
  for (const id of ids) {
    if (conhecidas.has(id) || aCarregar.has(id)) continue;
    aCarregar.add(id);
    void carregar(id).finally(() => aCarregar.delete(id));
  }
}

/* O armazenamento não avisa os outros separadores quando muda. Sem isto, a
   ficha do rascunho aberta noutro separador continuava a mandar o email ao
   proprietário que entretanto guardou a assinatura. Noutro aparelho lê-se ao
   abrir a página. Só no browser: num script, o canal prendia o processo
   aberto. */
const canal = typeof window !== "undefined" && typeof BroadcastChannel === "function"
  ? new BroadcastChannel(BASE)
  : null;

if (canal) {
  canal.onmessage = (evento: MessageEvent<unknown>) => {
    const id = evento.data;
    if (typeof id !== "string") return;
    /* Com alguém a ver, lê-se outra vez, e o que se mostra fica até chegar o
       novo. Sem ninguém, esquece-se, e a próxima página que o pedir vai ler. */
    if (ouvintes.size > 0) {
      void carregar(id);
      return;
    }
    escritas.set(id, (escritas.get(id) ?? 0) + 1);
    definir(id, null);
    conhecidas.delete(id);
  };
}

/* --- Guardar e retirar ----------------------------------------------------------- */

function avisoDaFalha(erro: unknown): string {
  const { message = "" } = (erro ?? {}) as { message?: string };
  const porque = erro instanceof SemOndeGuardar
    ? "não há sessão iniciada"
    : /fetch|network|Failed to/i.test(message)
      ? "não foi possível falar com o servidor"
      : /size|large/i.test(message)
        ? "a imagem passa dos 2 MB que se guardam"
        : "o servidor recusou-a";
  return `A assinatura não ficou guardada: ${porque}.`;
}

/** Guarda a assinatura limpa de um proprietário no servidor, por cima da que
 *  lá estivesse, com o dia do consentimento.
 *
 *  **Sem `autorizacao` a `true` não guarda nada**: é a caixa marcada com
 *  `AUTORIZACAO_DA_ASSINATURA`, e o consentimento é expresso ou não é. Recusa
 *  também o que não vier de `prepararAssinatura` (um ficheiro vazio, ou que não
 *  seja PNG). Nunca rejeita. */
export async function guardarAssinatura(
  proprietarioId: string,
  assinatura: Pick<AssinaturaPreparada, "png" | "largura" | "altura">,
  autorizacao: boolean,
  agora = new Date(),
): Promise<ResultadoDaAssinatura> {
  if (autorizacao !== true) {
    return { ok: false, razao: "Sem a autorização marcada, a assinatura não se guarda." };
  }
  if (!proprietarioId.trim()) return { ok: false, razao: "Não se sabe de que proprietário é esta assinatura." };
  const { png, largura, altura } = assinatura;
  if (png.size === 0 || png.type !== "image/png" || !(largura > 0 && altura > 0)) {
    return { ok: false, razao: "A assinatura não ficou bem preparada. Carregue a imagem outra vez." };
  }
  const quando = isoLocal(agora);
  const registo: Registo = {
    proprietarioId,
    png,
    largura,
    altura,
    consentidaEm: quando.slice(0, 10),
    guardadaEm: quando,
    autorizacao: AUTORIZACAO_DA_ASSINATURA,
  };
  try {
    const org = organizacao();
    const antes = await linhaDe(proprietarioId);
    /* Um ficheiro novo de cada vez, com o instante no nome: a linha só passa a
       apontar para ele depois de ele lá estar, e o de antes sai a seguir. */
    const caminho = `${org}/${proprietarioId}/${agora.getTime()}.png`;
    const enviado = await supabase!.storage.from(CONTENTOR).upload(caminho, png, { contentType: "image/png" });
    if (enviado.error) throw enviado.error;
    const { error } = await supabase!.from("assinaturas").upsert({
      proprietario_id: proprietarioId,
      organizacao_id: org,
      caminho,
      largura,
      altura,
      consentida_em: registo.consentidaEm,
      guardada_em: registo.guardadaEm,
      autorizacao: registo.autorizacao,
    });
    if (error) {
      void supabase!.storage.from(CONTENTOR).remove([caminho]);
      throw error;
    }
    if (antes && antes.caminho !== caminho) void supabase!.storage.from(CONTENTOR).remove([antes.caminho]);
  } catch (erro) {
    return { ok: false, razao: avisoDaFalha(erro) };
  }
  escritas.set(proprietarioId, (escritas.get(proprietarioId) ?? 0) + 1);
  definir(proprietarioId, paraAsPaginas(registo));
  erros.delete(proprietarioId);
  avisar();
  canal?.postMessage(proprietarioId);
  return { ok: true };
}

/** Apaga a assinatura de um proprietário do servidor: a linha e a imagem. Os
 *  contratos gerados a seguir voltam a ter a linha do Senhorio em branco; os
 *  que já saíram com ela não mudam. Um proprietário sem assinatura dá certo na
 *  mesma. Nunca rejeita. */
export async function retirarAssinatura(proprietarioId: string): Promise<ResultadoDaAssinatura> {
  try {
    const org = organizacao();
    const antes = await linhaDe(proprietarioId);
    if (antes) {
      const { error } = await supabase!.from("assinaturas").delete()
        .eq("organizacao_id", org).eq("proprietario_id", proprietarioId);
      if (error) throw error;
      void supabase!.storage.from(CONTENTOR).remove([antes.caminho]);
    }
  } catch (erro) {
    /* Sem sessão, não há nada a retirar. */
    if (!(erro instanceof SemOndeGuardar)) {
      return { ok: false, razao: "Não foi possível retirar a assinatura. Experimente outra vez." };
    }
  }
  escritas.set(proprietarioId, (escritas.get(proprietarioId) ?? 0) + 1);
  definir(proprietarioId, null);
  erros.delete(proprietarioId);
  avisar();
  canal?.postMessage(proprietarioId);
  return { ok: true };
}

/* --- Para o contrato ---------------------------------------------------------- */

/** Os bytes de um PNG como `data:image/png;base64,…`, que é como o PDF o
 *  embute. Aos bocados, que um `String.fromCharCode` com os bytes todos de uma
 *  vez estoura a pilha numa imagem grande. */
async function enderecoDeDados(png: Blob): Promise<string> {
  const bytes = new Uint8Array(await png.arrayBuffer());
  let binario = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binario += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:image/png;base64,${btoa(binario)}`;
}

/** As assinaturas guardadas destes proprietários, prontas para o documento
 *  (`dadosDoDocumentoDoRascunho`), pelo id de cada um; quem não a tem não
 *  entra. Lê da base e não da memória, para servir dentro de um clique — o de
 *  "Ver o documento" — com o que está guardado nesse instante: uma assinatura
 *  retirada há um segundo já não vai.
 *
 *  Com `soAsGuardadasEm` (o id de cada proprietário e o `guardadaEm` da
 *  assinatura que tinha), só entra a de quem ainda tem essa mesma: é o PDF de
 *  um contrato já enviado, que leva as assinaturas que levava no envio e não as
 *  que se guardaram, retiraram ou trocaram depois.
 *
 *  Sem sessão dá vazio. Rejeita quando o servidor não se deixa ler: o PDF não
 *  se gera, e o ecrã diz que não foi possível, em vez de sair sem a assinatura
 *  de quem a guardou. */
export async function assinaturasParaOContrato(
  ids: readonly string[],
  soAsGuardadasEm?: ReadonlyMap<string, string>,
): Promise<Map<string, AssinaturaNoContrato>> {
  const saida = new Map<string, AssinaturaNoContrato>();
  for (const id of new Set(ids)) {
    if (soAsGuardadasEm && !soAsGuardadasEm.has(id)) continue;
    let registo: Registo | undefined;
    try {
      registo = await registoDe(id);
    } catch (erro) {
      if (erro instanceof SemOndeGuardar) return saida;
      throw erro;
    }
    if (!registo) continue;
    if (soAsGuardadasEm && registo.guardadaEm !== soAsGuardadasEm.get(id)) continue;
    saida.set(id, { imagem: await enderecoDeDados(registo.png) });
  }
  return saida;
}

/* --- Os hooks ---------------------------------------------------------------- */

const SEPARADOR = "\u0000";

/** O estado de uma lista de proprietários, guardado por lista e pela versão
 *  da memória: o `useSyncExternalStore` quer o mesmo objeto enquanto nada
 *  muda. */
const retratos = new Map<string, { versao: number; estado: EstadoDasAssinaturas }>();

function estadoDe(chave: string, ids: readonly string[]): EstadoDasAssinaturas {
  const guardado = retratos.get(chave);
  if (guardado && guardado.versao === versao) return guardado.estado;
  const porProprietario = new Map<string, AssinaturaGuardada>();
  for (const id of ids) {
    const a = conhecidas.get(id);
    if (a) porProprietario.set(id, a);
  }
  const estado: EstadoDasAssinaturas = {
    carregadas: ids.every((id) => conhecidas.has(id)),
    porProprietario,
    erro: ids.map((id) => erros.get(id)).find(Boolean) ?? null,
  };
  retratos.set(chave, { versao, estado });
  return estado;
}

/** As assinaturas guardadas de vários proprietários, subscritas: mudam quando
 *  se guarda ou retira uma, neste separador ou noutro. A subscrição prende-se
 *  aos ids e não à lista, que as páginas escrevem de novo em cada desenho. */
export function useAssinaturas(ids: readonly string[]): EstadoDasAssinaturas {
  const chave = ids.join(SEPARADOR);
  const lista = useMemo(() => (chave ? chave.split(SEPARADOR) : []), [chave]);
  const subscrito = useCallback((aviso: () => void) => {
    ouvintes.add(aviso);
    pedir(lista);
    return () => { ouvintes.delete(aviso); };
  }, [lista]);
  const ler = useCallback(() => estadoDe(chave, lista), [chave, lista]);
  return useSyncExternalStore(subscrito, ler, ler);
}

/** A assinatura guardada de um proprietário, subscrita: a do componente da
 *  ficha da casa. */
export function useAssinatura(proprietarioId: string): EstadoDaAssinatura {
  const { carregadas, porProprietario, erro } = useAssinaturas([proprietarioId]);
  return { carregada: carregadas, assinatura: porProprietario.get(proprietarioId) ?? null, erro };
}
