import { useCallback, useSyncExternalStore } from "react";
import { idDoRascunhoDoContrato, idDoRascunhoDoDocumento } from "../contratacao/rascunhos";
import { idDoImportadoDoContrato, idDoImportadoDoDocumento } from "../contratacao/importados";
import { isoLocal } from "./formato";
import { lerOrganizacaoAtiva } from "./lojaDaBase";
import { supabase } from "./supabase";
import { paraAbrir, paraSubir } from "./tiposDeFicheiro";

/* ---------------------------------------------------------------------------
   O contrato assinado, no armazenamento de ficheiros
   ----------------------------------------------------------------------------
   Ver docs/cadernos/2026-10-07-documento-em-pdf.md, secção 2, e o caderno da
   passagem ao servidor (2026-10-12-servidor.md), fase 3.

   O contrato de um inquilino é o que ele assinou, e não o que a app gera dos
   modelos. Quando o gestor junta o assinado ("Marcar como assinado", na ficha
   do rascunho), os bytes guardam-se aqui, pela chave do rascunho de onde o
   contrato saiu; e "Ver contrato" abre-o, em vez do PDF gerado.

   **Desde a fase 3 da passagem ao servidor, no armazenamento de ficheiros do
   Supabase** (o contentor `contratos`, privado), em
   `<organização>/<chave>/<nome>`, e não no IndexedDB do browser: abre em
   qualquer aparelho de quem gere a organização. O nome do ficheiro vai no
   caminho em base64url, para os acentos e os espaços passarem. Os que se
   guardaram antes, num browser, ficaram lá, e esses contratos abrem o gerado.

   **Os bytes ficam como vieram**, PDF ou fotografia, sem os reduzir como as
   fotografias dos quartos: é um papel assinado, e o que se guarda é o papel.

   A chave é o id do rascunho, e não o do contrato, porque o contrato se chama
   pelo rascunho (`ct-<rascunho>`). Quem parte de um contrato ou de um documento
   chega ao rascunho por `idDoRascunhoDoContrato` e `idDoRascunhoDoDocumento`, e
   as funções "DoContrato" e "DoDocumento" daqui já o fazem: nenhum ecrã escreve
   a chave à mão.

   **O contrato importado guarda aqui o ficheiro também**, desde 12 de outubro
   de 2026 (caderno `2026-10-11-modelos-e-importar-contrato.md`, secção 3): é o
   mesmo papel — o contrato assinado por todos —, e "Ver contrato" abre-o da
   mesma maneira. Com uma chave própria, `importado:<id do importado>`, que não
   se confunde com a de um rascunho: os ids dos rascunhos são do alfabeto das
   ligações, que não tem os dois pontos. As funções "DoContrato" e
   "DoDocumento" chegam a ela por `idDoImportadoDoContrato` e
   `idDoImportadoDoDocumento`, como chegam ao rascunho. **A diferença é a
   ordem**: o assinado de um rascunho guarda-se depois de o contrato estar
   marcado, e uma escrita falhada não o desfaz; o ficheiro de um importado
   guarda-se antes, e sem ele o contrato não se importa — o documento de um
   contrato importado é o ficheiro, e não há texto dos modelos para o
   substituir (`contratacao/lojaDosImportados.ts`).
   ------------------------------------------------------------------------ */

/** O assinado que está guardado, como as páginas o recebem. */
export type AssinadoGuardado = {
  /** O nome do ficheiro que o gestor juntou, o mesmo do `ficheiroAssinado`. */
  nome: string;
  /** "application/pdf", "image/jpeg"; vazio quando o browser não o soube
   *  dizer. Uma fotografia não é um PDF, e quem o descarrega precisa de saber. */
  tipo: string;
  bytes: number;
  /** Quando se guardou, "AAAA-MM-DDTHH:MM". */
  guardadoEm: string;
  /** Um endereço `blob:` pronto a pôr num `<a href>`. Vale enquanto a página
   *  estiver aberta; não se guarda nem se partilha. */
  url: string;
};

/** O que um ecrã sabe do assinado de um rascunho, a cada momento. */
export type EstadoDoAssinado = {
  /** Já se foi ver ao armazenamento. Antes disso, `assinado` a `null` ainda não
   *  quer dizer que não há. */
  carregado: boolean;
  /** Entre o "Marcar como assinado" e o fim da escrita: dura o que leva a
   *  guardar o ficheiro, e a ficha do contrato já está aberta. */
  aGuardar: boolean;
  assinado: AssinadoGuardado | null;
  /** O que correu mal, por palavras, para a página mostrar numa nota: o
   *  ficheiro que não ficou guardado ao marcar, ou o que não se conseguiu ler. */
  erro: string | null;
};

/** O que `guardarAssinado` devolve. Nunca rejeita: o contrato já está marcado
 *  como assinado quando se guarda, e uma escrita falhada não o desfaz. */
export type GuardaDoAssinado = { guardado: true } | { guardado: false; aviso: string };

type Registo = {
  /** A chave: o id do rascunho de onde o contrato saiu, ou `importado:<id>`
   *  para o ficheiro de um contrato importado. Chama-se assim porque foi o
   *  primeiro, e o nome é o `keyPath` da loja: mudá-lo era uma versão nova da
   *  base, para nada. */
  rascunhoId: string;
  nome: string;
  tipo: string;
  bytes: number;
  guardadoEm: string;
  ficheiro: Blob;
};

/* --- O armazenamento ----------------------------------------------------- */

const CONTENTOR = "contratos";
/* O nome do canal entre separadores, o de sempre. */
const BASE = "hooses-documentos";

/* Sem sessão — e por isso sem organização — não há onde ir buscar nem guardar
   nada: quem lê recebe "não há", e só quem quis guardar ouve o aviso. Uma
   classe própria para o separar das falhas a sério. */
class SemOndeGuardar extends Error {}

/* O nome do ficheiro no caminho, em base64url: os acentos e os espaços de "Contrato
   assinado — Ana.pdf" não passam num caminho, e assim voltam iguais. */
function paraOCaminho(nome: string): string {
  let binario = "";
  for (const byte of new TextEncoder().encode(nome)) binario += String.fromCharCode(byte);
  return btoa(binario).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function doCaminho(parte: string): string {
  try {
    const binario = atob(parte.replace(/-/g, "+").replace(/_/g, "/"));
    return new TextDecoder().decode(Uint8Array.from(binario, (c) => c.charCodeAt(0)));
  } catch {
    return parte;
  }
}

/* A pasta de uma chave: a organização em que se está, e a chave sem os dois
   pontos do importado. */
function pastaDe(chave: string): string {
  const organizacao = lerOrganizacaoAtiva()?.id;
  if (!organizacao || !supabase) throw new SemOndeGuardar("Sem sessão, não há onde guardar ficheiros.");
  return `${organizacao}/${chave.replace(/:/g, "-")}`;
}

/* Os ficheiros que estão na pasta de uma chave: normalmente um, o mais recente
   primeiro. As pastas dentro dela, que não há, não contam. */
async function naPasta(pasta: string) {
  const { data, error } = await supabase!.storage.from(CONTENTOR)
    .list(pasta, { limit: 20, sortBy: { column: "created_at", order: "desc" } });
  if (error) throw error;
  return (data ?? []).filter((o) => o.id);
}

async function registoDe(chave: string): Promise<Registo | undefined> {
  const pasta = pastaDe(chave);
  const [objeto] = await naPasta(pasta);
  if (!objeto) return undefined;
  const { data, error } = await supabase!.storage.from(CONTENTOR).download(`${pasta}/${objeto.name}`);
  if (error) throw error;
  const metadados = (objeto.metadata ?? {}) as { mimetype?: string; size?: number };
  return {
    rascunhoId: chave,
    nome: doCaminho(objeto.name),
    tipo: metadados.mimetype ?? data.type,
    bytes: metadados.size ?? data.size,
    guardadoEm: isoLocal(new Date(objeto.created_at ?? Date.now())),
    ficheiro: data,
  };
}

/* --- O que está carregado, por rascunho ---------------------------------- */

const VAZIO: EstadoDoAssinado = { carregado: false, aGuardar: false, assinado: null, erro: null };
/* O de um contrato que não saiu de nenhum rascunho, como os do seed: não tem
   assinado guardado, e sabe-se sem ir ver. */
const SEM_RASCUNHO: EstadoDoAssinado = { carregado: true, aGuardar: false, assinado: null, erro: null };

const estados = new Map<string, EstadoDoAssinado>();
const ouvintes = new Map<string, Set<() => void>>();

function avisar(chave: string) {
  ouvintes.get(chave)?.forEach((f) => f());
}

function definir(chave: string, estado: EstadoDoAssinado) {
  /* O endereço antigo liberta-se quando deixa de ser o de agora: segura o
     ficheiro em memória. */
  const antes = estados.get(chave)?.assinado;
  if (antes && antes.url !== estado.assinado?.url) URL.revokeObjectURL(antes.url);
  estados.set(chave, estado);
  avisar(chave);
}

const paraAsPaginas = (r: Registo): AssinadoGuardado => ({
  nome: r.nome,
  tipo: r.tipo,
  bytes: r.bytes,
  guardadoEm: r.guardadoEm,
  /* Abre-se num separador, com a origem da app: só um PDF ou uma imagem que não
     corre script (`paraAbrir`); um SVG guardado antes de os contentores o
     recusarem descarrega-se. */
  url: URL.createObjectURL(paraAbrir(r.ficheiro)),
});

async function recarregar(chave: string) {
  try {
    const registo = await registoDe(chave);
    /* Uma escrita que começou entretanto sabe mais do que esta leitura, e é
       ela que diz como fica. */
    if (estados.get(chave)?.aGuardar) return;
    definir(chave, { carregado: true, aGuardar: false, erro: null, assinado: registo ? paraAsPaginas(registo) : null });
  } catch (erro) {
    if (estados.get(chave)?.aGuardar) return;
    definir(chave, {
      carregado: true,
      aGuardar: false,
      assinado: null,
      erro: erro instanceof SemOndeGuardar
        ? null
        : chave.startsWith(PREFIXO_DO_AUTO)
          ? "Não foi possível abrir o auto da vistoria guardado no servidor."
          : "Não foi possível abrir o contrato assinado guardado no servidor.",
    });
  }
}

const aCarregar = new Set<string>();

function subscrever(chave: string, aviso: () => void) {
  let lista = ouvintes.get(chave);
  if (!lista) ouvintes.set(chave, (lista = new Set()));
  lista.add(aviso);
  if (!estados.has(chave) && !aCarregar.has(chave)) {
    aCarregar.add(chave);
    recarregar(chave).finally(() => aCarregar.delete(chave));
  }
  return () => { lista.delete(aviso); };
}

/* O armazenamento de ficheiros não avisa os outros separadores quando muda.
   Sem isto, quem tivesse a ficha do contrato aberta noutro separador — o
   próprio gestor, ou "Ver a app como" — ficava com o "não há" que leu antes de
   a escrita acabar. Noutro aparelho lê-se ao abrir a ficha. Só no browser: num
   script, o canal prendia o processo aberto. */
const canal = typeof window !== "undefined" && typeof BroadcastChannel === "function"
  ? new BroadcastChannel(BASE)
  : null;

if (canal) {
  canal.onmessage = (evento: MessageEvent<unknown>) => {
    const chave = evento.data;
    if (typeof chave !== "string") return;
    if (ouvintes.get(chave)?.size) void recarregar(chave);
    else {
      /* Ninguém está a ver: esquece-se o que se sabia, e a próxima página que
         o pedir vai ler outra vez. */
      const antes = estados.get(chave)?.assinado;
      if (antes) URL.revokeObjectURL(antes.url);
      estados.delete(chave);
    }
  };
}

/* --- As chaves ------------------------------------------------------------ */

const PREFIXO_DO_IMPORTADO = "importado:";

/* O auto da vistoria de saída de um contrato, desde 14 de outubro de 2026: na
   pasta `saida-<contrato>`, que o inquilino do contrato também lê
   (`privado.pastas_do_inquilino`). */
const PREFIXO_DO_AUTO = "saida:";
const chaveDoAuto = (contratoId: string) => `${PREFIXO_DO_AUTO}${contratoId}`;

/* A chave do ficheiro de um contrato importado. Só este ficheiro a escreve. */
const chaveDoImportado = (importadoId: string) => `${PREFIXO_DO_IMPORTADO}${importadoId}`;

/* A chave de um contrato: o rascunho de onde saiu, ou o importado. `null` num
   contrato do seed, que não tem ficheiro guardado aqui. */
function chaveDoContrato(contratoId: string): string | null {
  const rascunho = idDoRascunhoDoContrato(contratoId);
  if (rascunho) return rascunho;
  const importado = idDoImportadoDoContrato(contratoId);
  return importado ? chaveDoImportado(importado) : null;
}

/* O mesmo, a partir do documento do contrato. */
function chaveDoDocumento(documentoId: string): string | null {
  const rascunho = idDoRascunhoDoDocumento(documentoId);
  if (rascunho) return rascunho;
  const importado = idDoImportadoDoDocumento(documentoId);
  return importado ? chaveDoImportado(importado) : null;
}

/* --- Guardar --------------------------------------------------------------- */

/* O nome que um `File` traz; um `Blob` solto não tem nenhum. */
const nomeDe = (ficheiro: Blob) =>
  (typeof File !== "undefined" && ficheiro instanceof File && ficheiro.name.trim()) || "Contrato assinado";

/* Porque é que o servidor não guardou, por palavras. */
function porqueNaoGuardou(erro: unknown): string {
  if (erro instanceof SemOndeGuardar) return "não há sessão iniciada";
  const { message = "", statusCode } = (erro ?? {}) as { message?: string; statusCode?: string | number };
  if (String(statusCode) === "413" || /size|large|grande/i.test(message)) return "é maior do que os 25 MB que se guardam";
  if (/mime|type/i.test(message)) return "só se guardam PDF e fotografias";
  if (/fetch|network|Failed to/i.test(message)) return "não foi possível falar com o servidor";
  return "o servidor recusou-o";
}

function avisoDaFalha(erro: unknown): string {
  /* Sem "junte-o outra vez": um contrato assinado já não se marca de novo, e
     a app não tem ainda onde trocar o ficheiro. */
  return "O contrato ficou marcado como assinado, mas o ficheiro não ficou guardado: "
    + `${porqueNaoGuardou(erro)}. `
    + "\"Ver contrato\" abre o contrato gerado pela app. Guarde o original com os papéis da casa.";
}

/* No importado é ao contrário: o ficheiro guarda-se antes, e sem ele não há
   contrato. É a razão da recusa do "Importar". */
const avisoDaFalhaDoImportado = (erro: unknown) =>
  `O ficheiro não ficou guardado: ${porqueNaoGuardou(erro)}. Sem ele o contrato não se importa: `
  + "o documento de um contrato importado é o ficheiro.";

/* Escreve o registo de uma chave e põe o estado dela em dia, com o aviso de
   cada caso quando falha. Nunca rejeita. */
async function guardarNaChave(
  chave: string,
  ficheiro: Blob,
  agora: Date,
  aviso: (erro: unknown) => string,
): Promise<GuardaDoAssinado> {
  const antes = estados.get(chave) ?? VAZIO;
  definir(chave, { ...antes, aGuardar: true, erro: null });
  const registo: Registo = {
    rascunhoId: chave,
    nome: nomeDe(ficheiro),
    tipo: ficheiro.type,
    bytes: ficheiro.size,
    guardadoEm: isoLocal(agora),
    ficheiro,
  };
  try {
    const pasta = pastaDe(chave);
    /* Um só ficheiro por chave: o que lá estivesse sai antes. */
    const antigos = await naPasta(pasta);
    if (antigos.length > 0) {
      await supabase!.storage.from(CONTENTOR).remove(antigos.map((o) => `${pasta}/${o.name}`));
    }
    const { error } = await supabase!.storage.from(CONTENTOR)
      .upload(`${pasta}/${paraOCaminho(registo.nome)}`, paraSubir(ficheiro), { upsert: true });
    if (error) throw error;
  } catch (erro) {
    const texto = aviso(erro);
    definir(chave, { carregado: true, aGuardar: false, assinado: antes.assinado, erro: texto });
    return { guardado: false, aviso: texto };
  }
  definir(chave, { carregado: true, aGuardar: false, erro: null, assinado: paraAsPaginas(registo) });
  canal?.postMessage(chave);
  return { guardado: true };
}

/** Guarda os bytes do contrato assinado de um rascunho, por cima do que lá
 *  estivesse.
 *
 *  **Chama-se depois de o `marcarAssinado` da loja dar certo, e nunca antes**
 *  — `marcarAssinadoComFicheiro`, em `contratacao/loja.ts`, faz as duas coisas
 *  por essa ordem. Antes, um rascunho que outro separador já tivesse assinado
 *  ficava com o ficheiro trocado por este, e a loja recusava-o a seguir.
 *
 *  O estado passa a `aGuardar` logo, antes de a escrita começar: a ficha do
 *  contrato abre-se enquanto o ficheiro se guarda, e não pode ler "não há".
 *  Se a escrita falhar, o contrato continua assinado — a loja já o marcou —, o
 *  estado fica com o aviso em `erro`, para a ficha do contrato o mostrar, e o
 *  mesmo aviso vem no que se devolve. Nunca rejeita. */
export function guardarAssinado(
  rascunhoId: string,
  ficheiro: Blob,
  agora = new Date(),
): Promise<GuardaDoAssinado> {
  return guardarNaChave(rascunhoId, ficheiro, agora, avisoDaFalha);
}

/** Guarda o ficheiro de um contrato importado, pela chave do importado.
 *
 *  **Chama-se antes de o importado entrar na loja**, ao contrário do assinado
 *  de um rascunho — `importarContrato`, em `contratacao/lojaDosImportados.ts`,
 *  faz as duas coisas por essa ordem: o ficheiro é o documento do contrato, e
 *  um contrato importado sem ele não abria nada. Um importado novo tem um id
 *  novo, e por isso guardar antes não passa por cima do ficheiro de outro; se a
 *  loja o recusar a seguir, a loja apaga o que aqui ficou
 *  (`apagarFicheiroImportado`).
 *
 *  Nunca rejeita: um `{ guardado: false }` traz a razão, escrita para a recusa
 *  do "Importar". */
export function guardarFicheiroImportado(
  importadoId: string,
  ficheiro: Blob,
  agora = new Date(),
): Promise<GuardaDoAssinado> {
  return guardarNaChave(chaveDoImportado(importadoId), ficheiro, agora, avisoDaFalhaDoImportado);
}

/** Apaga o ficheiro de um contrato importado: o de uma importação desfeita, ou
 *  o que ficou de uma que a loja recusou depois de o ficheiro se guardar.
 *  Nunca rejeita — um ficheiro que não se deixou apagar fica sem contrato que o
 *  abra, e não se vê em lado nenhum —, e quem tiver a ficha aberta, aqui ou
 *  noutro separador, passa a ler "não há". */
export async function apagarFicheiroImportado(importadoId: string): Promise<void> {
  const chave = chaveDoImportado(importadoId);
  try {
    const pasta = pastaDe(chave);
    const objetos = await naPasta(pasta);
    if (objetos.length > 0) await supabase!.storage.from(CONTENTOR).remove(objetos.map((o) => `${pasta}/${o.name}`));
  } catch {
    /* Fica órfão, e invisível: nenhum contrato tem já esta chave. */
  }
  definir(chave, { carregado: true, aGuardar: false, assinado: null, erro: null });
  canal?.postMessage(chave);
}

/** Guarda o auto da vistoria de saída de um contrato, por cima do que lá
 *  estivesse. **Chama-se depois de a saída ficar registada**: o auto é
 *  opcional, e uma escrita que falhe não desfaz a saída — o aviso vem no que se
 *  devolve, para a folha o dizer. Nunca rejeita. */
export function guardarAutoDaVistoria(
  contratoId: string,
  ficheiro: Blob,
  agora = new Date(),
): Promise<GuardaDoAssinado> {
  return guardarNaChave(chaveDoAuto(contratoId), ficheiro, agora, (erro) =>
    `A saída ficou registada, mas o auto não ficou guardado: ${porqueNaoGuardou(erro)}. Pode juntá-lo outra vez.`);
}

/** Tira o auto da vistoria de um contrato. Nunca rejeita: um ficheiro que não
 *  se deixou apagar fica invisível, e a ficha passa a ler "não há". */
export async function apagarAutoDaVistoria(contratoId: string): Promise<void> {
  const chave = chaveDoAuto(contratoId);
  try {
    const pasta = pastaDe(chave);
    const objetos = await naPasta(pasta);
    if (objetos.length > 0) await supabase!.storage.from(CONTENTOR).remove(objetos.map((o) => `${pasta}/${o.name}`));
  } catch {
    /* Fica órfão: nenhuma ficha o mostra sem a saída. */
  }
  definir(chave, { carregado: true, aGuardar: false, assinado: null, erro: null });
  canal?.postMessage(chave);
}

/* --- Ler ------------------------------------------------------------------- */

/** Os bytes do assinado de um rascunho, ou `null` quando não estão guardados —
 *  um rascunho assinado num browser antes da fase 3, ou sem sessão. Lê do
 *  armazenamento e não da memória, para servir dentro de um clique sem depender
 *  de um hook. Rejeita só quando o armazenamento não se deixa ler. */
export async function lerAssinado(rascunhoId: string): Promise<Blob | null> {
  try {
    return (await registoDe(rascunhoId))?.ficheiro ?? null;
  } catch (erro) {
    if (erro instanceof SemOndeGuardar) return null;
    throw erro;
  }
}

/** O mesmo, a partir de um contrato — de um rascunho assinado, ou importado:
 *  `null` também num contrato do seed. */
export function lerAssinadoDoContrato(contratoId: string): Promise<Blob | null> {
  const chave = chaveDoContrato(contratoId);
  return chave ? lerAssinado(chave) : Promise.resolve(null);
}

/** O ficheiro de um contrato importado não está no servidor, ou não se deixou
 *  ler. */
export class FicheiroImportadoEmFalta extends Error {}

/** O que "Ver contrato" abre num contrato importado: o ficheiro, e só ele.
 *  **Nunca gera o PDF dos modelos** — o contrato não foi escrito por eles, e um
 *  texto gerado a fingir de contrato assinado era pior do que nada —, e por
 *  isso rejeita com `FicheiroImportadoEmFalta` quando o ficheiro não está aqui.
 *  A página sabe-o antes, pelo `useAssinadoDoContrato` (`carregado` e sem
 *  `assinado`), e pode dizê-lo em vez de oferecer o botão. Para passar ao
 *  `abrirPdf` tal e qual. */
export async function ficheiroDoContratoImportado(contratoId: string): Promise<Blob> {
  const importado = idDoImportadoDoContrato(contratoId);
  const ficheiro = importado ? await lerAssinado(chaveDoImportado(importado)).catch(() => null) : null;
  if (!ficheiro) {
    throw new FicheiroImportadoEmFalta("O ficheiro deste contrato importado não se encontrou no servidor.");
  }
  return ficheiro;
}

/** O que se abre de um contrato ("Ver contrato", na ficha dele, e o contrato
 *  nos Documentos do residente): o assinado, se estiver guardado; senão, o que
 *  `gerar` der — o PDF gerado dos dados do
 *  contrato. Um importado não tem o que gerar, e abre-se por
 *  `ficheiroDoContratoImportado`. Para passar ao `abrirPdf` tal e qual:
 *
 *      abrirPdf(() => assinadoOuGerado(contrato.id, () => pdfDoContrato(c)), c.nome)
 *
 *  Um assinado guardado que não se deixe ler também dá o gerado, em vez de não
 *  abrir nada: o texto é o mesmo, e a página diz o que se passou pelo `erro` do
 *  `useAssinadoDoContrato`. O assinado pode ser uma fotografia, e não um PDF:
 *  o separador mostra-a na mesma. */
export async function assinadoOuGerado(contratoId: string, gerar: () => Promise<Blob>): Promise<Blob> {
  const assinado = await lerAssinadoDoContrato(contratoId).catch(() => null);
  return assinado ?? gerar();
}

/* --- Os hooks ---------------------------------------------------------------- */

/** O assinado de um rascunho — ou o ficheiro de um importado, pela chave dele
 *  —, subscrito: muda quando se guarda, neste separador ou noutro. Com `null`
 *  — um contrato do seed — fica "carregado, sem assinado", sem ir à base. A
 *  subscrição prende-se à chave, e não a um objecto que a página escreva de
 *  novo em cada desenho. */
export function useAssinado(rascunhoId: string | null | undefined): EstadoDoAssinado {
  const chave = rascunhoId ?? null;
  const subscrito = useCallback(
    (aviso: () => void) => (chave ? subscrever(chave, aviso) : () => {}),
    [chave],
  );
  const ler = () => (chave ? estados.get(chave) ?? VAZIO : SEM_RASCUNHO);
  return useSyncExternalStore(subscrito, ler, ler);
}

/** O assinado de um contrato, para a ficha do contrato ("Ver contrato" e o
 *  aviso de um ficheiro que não ficou guardado) e para o residente. Num
 *  contrato importado, o ficheiro importado. */
export function useAssinadoDoContrato(contratoId: string | null | undefined): EstadoDoAssinado {
  return useAssinado(contratoId ? chaveDoContrato(contratoId) : null);
}

/** O auto da vistoria de saída de um contrato, subscrito, como o assinado: o
 *  `assinado` do estado é o ficheiro do auto, quando o há. */
export function useAutoDaVistoria(contratoId: string | null | undefined): EstadoDoAssinado {
  return useAssinado(contratoId ? chaveDoAuto(contratoId) : null);
}

/** O assinado de um documento: só o "Contrato de arrendamento" que sai de um
 *  rascunho assinado (`comOsAssinados`) ou de um importado (`comOsImportados`)
 *  o tem. É o que o cartão do documento, na secção "Documentos" da ficha do
 *  contrato e no residente, abre pelo `url`; sem ele, continua a não abrir
 *  nada. */
export function useAssinadoDoDocumento(documentoId: string | null | undefined): EstadoDoAssinado {
  return useAssinado(documentoId ? chaveDoDocumento(documentoId) : null);
}
