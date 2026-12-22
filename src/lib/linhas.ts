import type { Json } from "./tiposDaBase";

/* Peças das conversões entre as linhas da base e os objetos da app
   (`casas/naBase.ts`, `contratos/naBase.ts`): **o que a base guarda vazio não
   existe no objeto**, e um campo que não está no objeto vai para a base como
   `null`. */

/** O objeto sem as chaves vazias: as opcionais da app não existem quando não há
 *  valor, e não ficam a `undefined` nem a `null`. */
export function limpo<T extends object>(objeto: T): T {
  return Object.fromEntries(Object.entries(objeto).filter(([, v]) => v !== null && v !== undefined)) as T;
}

export const ouNull = <T>(v: T | undefined): T | null => (v === undefined ? null : v);

export const json = (v: unknown): Json | null => (v === undefined ? null : (v as Json));

/** Um número da base: o `numeric` pode chegar como texto. */
export const numero = (v: number | string) => Number(v);

/** Um número opcional da base. */
export const numeroOpcional = (v: number | string | null) => (v === null ? undefined : Number(v));
