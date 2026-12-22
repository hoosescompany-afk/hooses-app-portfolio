import type { Anexo } from "../dados/seed";

/** O ícone de cada tipo de anexo, o mesmo no balão, na fila dos que esperam pelo
 *  envio e nas duas pontas da conversa (o Grupo do residente e a ficha da
 *  conversa da gestão). */
export const ICONES_DOS_ANEXOS: Record<Anexo["tipo"], string> = {
  imagem: "image",
  video: "play",
  audio: "mic",
  documento: "fileText",
};
