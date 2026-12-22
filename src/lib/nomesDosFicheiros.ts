import { ALFABETO_DAS_LIGACOES } from "../dados/seed";

/** Os nomes dos ficheiros que a gestão guarda nos contentores da vida da casa:
 *  as instruções (`instrucoes/loja.ts`) e as facturas (`faturas/loja.ts`). */

/** Símbolos ao acaso do alfabeto das ligações: os ids da app ("in-", "ft-") e o
 *  começo do nome no caminho, que não deixa dois ficheiros com o mesmo nome
 *  pisarem-se. */
export function aoAcaso(tamanho: number): string {
  const bytes = new Uint8Array(tamanho);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => ALFABETO_DAS_LIGACOES[b % ALFABETO_DAS_LIGACOES.length]).join("");
}

/** O nome no caminho do ficheiro: o dele, sem acentos e só com letras,
 *  algarismos, ponto, hífen e sublinhado, até 120 caracteres com a extensão. É o
 *  nome que o browser dá ao ficheiro quando o abre ou descarrega pela ligação
 *  assinada; o nome por inteiro fica na linha. A extensão tira-se primeiro, para
 *  um nome sem letras latinas ("说明书.pdf") ficar "ficheiro.pdf". */
export function paraOCaminho(nome: string): string {
  const latino = nome.normalize("NFKD").replace(/[̀-ͯ]/g, "");
  const extensao = /\.[A-Za-z0-9]{1,10}$/.exec(latino)?.[0] ?? "";
  const corpo = latino.slice(0, latino.length - extensao.length).replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/-{2,}/g, "-").replace(/^[-.]+|[-.]+$/g, "").slice(0, 120 - extensao.length).replace(/[-.]+$/, "");
  return (corpo || "ficheiro") + extensao;
}

/** O nome com que o ficheiro se guarda: o dele, até 255 caracteres, como a
 *  base, a guardar a extensão; sem nome, o que se dá. */
export function nomeParaGuardar(ficheiro: File, semNome: string): string {
  const limpo = ficheiro.name.trim() || semNome;
  const letras = [...limpo];
  if (letras.length <= 255) return limpo;
  const extensao = [.../\.[^.]{1,10}$/.exec(limpo)?.[0] ?? ""];
  return letras.slice(0, 255 - extensao.length).join("") + extensao.join("");
}
