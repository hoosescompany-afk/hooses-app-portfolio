import type { TipoDeAnexo } from "../dados/seed";

/** Os tipos de ficheiro que a app guarda e abre, desde 21 de outubro de 2026
 *  (a segurança das mensagens, terceira parte). Uma lista do que se aceita, e
 *  não do que se recusa: um SVG, um HTML ou um XML abertos num separador correm
 *  script, no domínio do Supabase pela ligação assinada, ou no da app por um
 *  endereço `blob:`, que tem a origem de quem o criou. As mesmas listas estão na
 *  base (`privado.tipos_de_ficheiro`, e os `allowed_mime_types` dos contentores
 *  `anexos`, `contratos`, `ocorrencias` e `instrucoes`): mudar uma é mudar as
 *  duas. Os das instruções (o vídeo em MP4 ou WebM e o PDF) estão em
 *  `gestao/instrucoes.ts`. */

/** Imagens que não correm script: as de mapa de bits, sem o SVG. */
export const IMAGENS = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/heic", "image/heif", "image/avif"] as const;

const TIPOS_DOS_ANEXOS: Record<TipoDeAnexo, readonly string[]> = {
  imagem: IMAGENS,
  video: ["video/mp4", "video/webm", "video/quicktime", "video/3gpp", "video/x-m4v"],
  audio: [
    "audio/webm", "audio/ogg", "audio/mpeg", "audio/mp3", "audio/mp4", "audio/aac", "audio/wav", "audio/x-wav", "audio/x-m4a",
  ],
  documento: [
    "application/pdf",
    "text/plain",
    "text/csv",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.ms-powerpoint",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/vnd.oasis.opendocument.text",
    "application/vnd.oasis.opendocument.spreadsheet",
    "application/vnd.oasis.opendocument.presentation",
    "application/zip",
    "application/x-zip-compressed",
  ],
};

/** O contrato assinado, o importado e o auto da vistoria: um PDF ou uma
 *  fotografia. */
const DE_CONTRATO = ["application/pdf", "image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"] as const;

/** Para o `accept` dos campos de ficheiro, que é só uma dica ao diálogo. */
export const ACEITA_DE_CONTRATO = DE_CONTRATO.join(",");
export const ACEITA_IMAGENS = IMAGENS.join(",");

/** O tipo sem os parâmetros ("audio/webm;codecs=opus" dá "audio/webm"), em
 *  minúsculas: é assim que se guarda, porque o armazenamento compara o tipo
 *  inteiro com a lista do contentor, parâmetros incluídos. */
export function tipoBase(tipo: string | null | undefined): string {
  return (tipo ?? "").split(";")[0].trim().toLowerCase();
}

export const eImagem = (tipo: string | null | undefined) => (IMAGENS as readonly string[]).includes(tipoBase(tipo));

export const eDeContrato = (tipo: string | null | undefined) =>
  (DE_CONTRATO as readonly string[]).includes(tipoBase(tipo));

const PELA_EXTENSAO: Record<string, string> = {
  pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp",
  gif: "image/gif", heic: "image/heic", heif: "image/heif", avif: "image/avif",
  mp4: "video/mp4", m4v: "video/x-m4v", webm: "video/webm", mov: "video/quicktime",
};

/** O tipo de um ficheiro: o que o browser diz, ou, quando não diz (uma
 *  fotografia HEIC do iPhone, às vezes), o da extensão do nome. É o que se
 *  guarda, porque o armazenamento recusa um ficheiro sem tipo. */
export function tipoDoFicheiro(ficheiro: Blob): string {
  const base = tipoBase(ficheiro.type);
  if (base) return base;
  const nome = typeof File !== "undefined" && ficheiro instanceof File ? ficheiro.name.toLowerCase() : "";
  return PELA_EXTENSAO[/\.([a-z0-9]+)$/.exec(nome)?.[1] ?? ""] ?? "";
}

/** O contrato assinado, o importado e o auto da vistoria: um PDF ou uma
 *  fotografia da lista. */
export const eFicheiroDeContrato = (ficheiro: Blob) => eDeContrato(tipoDoFicheiro(ficheiro));

/** O ficheiro pronto a subir, com o tipo de `tipoDoFicheiro`. O `contentType`
 *  do `upload` não serve para isto: com um `Blob` ou um `File`, o storage-js
 *  manda-o num formulário, e o tipo que chega é o do próprio ficheiro (o
 *  "audio/webm;codecs=opus" do gravador, ou nenhum numa fotografia HEIC). */
export function paraSubir(ficheiro: Blob): Blob {
  const tipo = tipoDoFicheiro(ficheiro);
  return ficheiro.type === tipo ? ficheiro : new Blob([ficheiro], { type: tipo });
}

/** O tipo de anexo de um ficheiro, ou `null` quando não se envia nas mensagens. */
export function tipoDoAnexo(tipo: string | null | undefined): TipoDeAnexo | null {
  const base = tipoBase(tipo);
  for (const [anexo, tipos] of Object.entries(TIPOS_DOS_ANEXOS) as [TipoDeAnexo, readonly string[]][]) {
    if (tipos.includes(base)) return anexo;
  }
  return null;
}

/** O que um browser mostra num separador sem correr script: o PDF e as
 *  imagens que todos sabem desenhar (o HEIC só o Safari, e por isso fica de
 *  fora). */
const MOSTRAM_SE = ["application/pdf", "image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"];

export const mostraSe = (ficheiro: Blob | string | null | undefined) =>
  MOSTRAM_SE.includes(tipoBase(typeof ficheiro === "object" && ficheiro ? ficheiro.type : ficheiro));

/** Um ficheiro guardado, pronto a abrir num separador por um endereço `blob:`,
 *  que tem a origem da app. Só o que `mostraSe` se abre; o resto vai como
 *  `application/octet-stream`, que o browser descarrega em vez de mostrar (quem
 *  o abre num separador deve descarregá-lo antes, com o nome dele). */
export function paraAbrir(ficheiro: Blob): Blob {
  const base = tipoBase(ficheiro.type);
  if (mostraSe(base)) return ficheiro.type === base ? ficheiro : new Blob([ficheiro], { type: base });
  return new Blob([ficheiro], { type: "application/octet-stream" });
}
