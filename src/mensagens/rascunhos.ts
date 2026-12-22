import { useSyncExternalStore } from "react";
import type { Anexo } from "../dados/seed";

/** O que a gestão tem por enviar em cada conversa da caixa de entrada: o texto,
 *  os ficheiros, a última recusa e se está a enviar. Pela chave da conversa
 *  ("casa:pessoa"), e só na memória desta página.
 *
 *  Vive fora da ficha porque a ficha fecha-se sem pedir licença (o Escape, o
 *  fundo, a pega, o voltar atrás do telemóvel, que tira a conversa do endereço) e
 *  passa a outra conversa com "Abrir a seguinte" ou pelo sino. Com o estado
 *  dentro dela, uma recusa que chegasse depois perdia-se com o texto; aqui fica
 *  guardada, e a ficha reaberta mostra o texto, os ficheiros e a razão. O que se
 *  escreve numa conversa continua a não passar para a seguinte. */

export type Rascunho = {
  texto: string;
  anexos: Anexo[];
  /** A última recusa da base, a enviar ou a marcar, até à acção seguinte. */
  recusa: string | null;
  aEnviar: boolean;
};

const VAZIO: Rascunho = { texto: "", anexos: [], recusa: null, aEnviar: false };
const rascunhos = new Map<string, Rascunho>();
const ouvintes = new Set<() => void>();

export const lerRascunho = (chave: string): Rascunho => rascunhos.get(chave) ?? VAZIO;

export function mudarRascunho(chave: string, mudar: (r: Rascunho) => Rascunho) {
  rascunhos.set(chave, mudar(lerRascunho(chave)));
  for (const ouvinte of ouvintes) ouvinte();
}

function ouvir(ouvinte: () => void) {
  ouvintes.add(ouvinte);
  return () => { ouvintes.delete(ouvinte); };
}

/** O rascunho de uma conversa, que muda quando se escreve, se envia ou se recusa,
 *  esteja a ficha aberta ou não. */
export const useRascunho = (chave: string) => useSyncExternalStore(ouvir, () => lerRascunho(chave));
