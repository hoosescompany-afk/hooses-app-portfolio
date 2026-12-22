import type { LugarDoModelo, ModelosEmUso } from "./lugares";

/** A forma dos modelos próprios da organização, e os que estão em uso agora.
 *
 *  À parte da loja (`loja.ts`) por uma razão só: **os rascunhos perguntam por
 *  aqui que modelos estão em uso** quando se geram (`modelosEmUsoHoje`, a omissão
 *  do `gerar` de `contratacao/rascunhos.ts`), e o regulamento também
 *  (`vistaDoRegulamento.ts`). A loja lê da base e regista aqui quem lhe sabe
 *  responder (`registarLeitorDosModelos`); este ficheiro não importa ninguém, e
 *  quem o importa não arrasta a base. */

/** Um modelo próprio, sem o texto: o que as Definições mostram de cada lugar e
 *  o que os ecrãs perguntam. */
export type ModeloProprio = {
  lugar: LugarDoModelo;
  /** 1, 2, 3… por lugar, e nunca repetida: voltar ao da Hooses e carregar
   *  outro dá uma versão nova, e não a 1 outra vez. É por ela que um rascunho
   *  sabe com que texto foi gerado. */
  versao: number;
  /** O nome do ficheiro que se carregou: "contrato-quarto.docx". */
  ficheiro: string;
  formato: "md" | "docx";
  /** "AAAA-MM-DDTHH:MM", como todas as datas com hora da app. */
  carregadoEm: string;
  /** O tamanho do texto, em caracteres. */
  caracteres: number;
};

/** Uma versão com o texto. */
export type VersaoGuardada = ModeloProprio & { texto: string };

/** Os modelos da organização: as versões em uso em cada lugar, a última dada em
 *  cada lugar e as versões todas, com o texto — não se apagam, que um rascunho
 *  gerado pode estar preso a qualquer uma. */
export type EstadoDosModelosGuardado = {
  emUso: ModelosEmUso;
  ultimas: ModelosEmUso;
  versoes: VersaoGuardada[];
};

export const MODELOS_VAZIOS: EstadoDosModelosGuardado = { emUso: {}, ultimas: {}, versoes: [] };

/* Quem sabe que modelos estão em uso: a loja, quando existe. Num script, ou antes
   de a loja se carregar, nenhum — são os da Hooses. */
let leitor: (() => ModelosEmUso) | null = null;

/** A loja diz aqui como se lêem os modelos em uso, ao carregar o módulo dela. */
export function registarLeitorDosModelos(ler: () => ModelosEmUso): void {
  leitor = ler;
}

/** Os modelos próprios em uso agora, na organização em que se está: o rascunho
 *  que se gera agora fica com eles. Sem loja, os da Hooses. */
export const modelosEmUsoHoje = (): ModelosEmUso => ({ ...(leitor?.() ?? {}) });
