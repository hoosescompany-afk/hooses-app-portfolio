import type { Aviso } from "../dados/seed";
import { dia, diaCurto } from "./quartos";

/** Os avisos de uma casa vistos pela gestão (caderno `2026-10-21-a-vida-da-casa.md`):
 *  o que se confere ao escrever, com as frases da base (`privado.gravar_aviso`),
 *  e as palavras da lista e das frases do que se fez. Funções puras; a escrita
 *  vive na loja (`residente/daCasa.ts`). */

export const MAXIMO_DO_TITULO = 200;
export const MAXIMO_DO_TEXTO = 4000;

/** O que está nos campos da folha do aviso, como se escreveu. */
export type EscritoDoAviso = { titulo: string; texto: string; ate: string };
export type CampoDoAviso = keyof EscritoDoAviso;

export const escritoDoAviso = (a: Aviso | null): EscritoDoAviso => ({
  titulo: a?.titulo ?? "",
  texto: a?.texto ?? "",
  ate: a?.ate ?? "",
});

/** O que impede de guardar, campo a campo, com as palavras da base. `hoje` é o
 *  dia de Lisboa, que é o da base (`isoEmLisboa`); `publicado` é o dia em que o
 *  aviso se publicou, num que já existe. */
export function errosDoAviso(e: EscritoDoAviso, hoje: string, publicado?: string): Partial<Record<CampoDoAviso, string>> {
  const erros: Partial<Record<CampoDoAviso, string>> = {};
  const titulo = e.titulo.trim();
  if (!titulo) erros.titulo = "O aviso precisa de um título.";
  else if ([...titulo].length > MAXIMO_DO_TITULO) erros.titulo = "O título passa dos 200 caracteres.";
  if ([...e.texto.trim()].length > MAXIMO_DO_TEXTO) erros.texto = "O texto passa dos 4 000 caracteres.";
  if (e.ate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(e.ate)) erros.ate = "O dia até quando se mostra não se lê.";
    else if (publicado && e.ate < publicado) {
      erros.ate = `O aviso não pode sair do Início antes do dia em que se publicou (${dia(publicado)}).`;
    } else if (!publicado && e.ate < hoje) erros.ate = "O aviso não pode sair do Início antes de hoje.";
  }
  return erros;
}

/** Se o aviso ainda aparece no Início dos residentes. */
export const emVigor = (a: Pick<Aviso, "ate">, hoje: string) => !a.ate || a.ate >= hoje;

/** Do mais recente para trás: pelo dia e, no mesmo dia, pelo instante da
 *  publicação (`publicadoEm`, que a base escreve com os microssegundos). O
 *  residente ordena igual. */
const instante = (a: Aviso) => (a.publicadoEm ? Date.parse(a.publicadoEm) || 0 : 0);
export const doMaisRecente = (a: Aviso, b: Aviso) =>
  b.data.localeCompare(a.data)
  || instante(b) - instante(a)
  || (b.publicadoEm ?? "").localeCompare(a.publicadoEm ?? "")
  || b.id.localeCompare(a.id);

/** Os avisos de uma casa como a ficha os mostra: os em vigor, do mais recente
 *  para trás, e depois os que já saíram do Início. */
export function avisosDaCasa(avisos: readonly Aviso[], casaId: string, hoje: string) {
  const daCasa = avisos.filter((a) => a.casaId === casaId).sort(doMaisRecente);
  return {
    emVigor: daCasa.filter((a) => emVigor(a, hoje)),
    passados: daCasa.filter((a) => !emVigor(a, hoje)),
  };
}

/** A legenda de um aviso na lista: "Publicado a 21 Out · até 30 Out", "Publicado a
 *  21 Out · mudado a 22 Out", "Esteve no Início até 30 Out" (o "mostrar até" é o
 *  último dia em que aparece). */
export function legendaDoAviso(a: Aviso, hoje: string): string {
  if (!emVigor(a, hoje)) return `Esteve no Início até ${diaCurto(a.ate!, hoje)}`;
  const partes = [`Publicado a ${diaCurto(a.data, hoje)}`];
  if (a.ate) partes.push(`até ${diaCurto(a.ate, hoje)}`);
  if (a.mudadoEm) partes.push(`mudado a ${diaCurto(a.mudadoEm.slice(0, 10), hoje)}`);
  return partes.join(" · ");
}

/** A frase viva por cima da lista, depois de guardar. Um aviso que fica fora do
 *  Início (o "mostrar até" já passou) não promete que alguém o vê. */
export function fraseDoAvisoGuardado(antes: Aviso | null, escrito: EscritoDoAviso, hoje: string): string {
  const titulo = escrito.titulo.trim();
  if (!antes) return `O aviso "${titulo}" está publicado no Início de quem mora na casa.`;
  if (!emVigor({ ate: escrito.ate || undefined }, hoje)) {
    return `O aviso "${titulo}" ficou guardado e não aparece no Início dos residentes.`;
  }
  return `O aviso "${titulo}" ficou mudado. Quem mora na casa vê a versão nova.`;
}

export const fraseDoAvisoApagado = (a: Aviso, hoje: string) => emVigor(a, hoje)
  ? `O aviso "${a.titulo}" foi apagado e saiu do Início dos residentes.`
  : `O aviso "${a.titulo}" foi apagado.`;
