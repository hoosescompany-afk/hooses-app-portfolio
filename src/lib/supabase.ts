import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./tiposDaBase";

/* A ligação ao servidor, num sítio só (caderno
   `docs/cadernos/2026-10-12-servidor.md`). O endereço do projeto e a chave
   pública vêm do `.env.local`, que não vai para o GitHub: a chave pública foi
   feita para estar no browser, e a secreta nunca entra na app.

   Sem o ficheiro, a app não rebenta: o ecrã de entrar diz o que falta, e mais
   nada se tenta. */
const endereco = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const chavePublica = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

export const supabase: SupabaseClient<Database> | null =
  endereco && chavePublica
    ? createClient<Database>(endereco, chavePublica, {
        /* Uma chave com o nome da app, ao lado das outras `hooses-`. */
        auth: { storageKey: "hooses-auth" },
      })
    : null;

export const SEM_LIGACAO =
  "A app não está ligada ao servidor: falta o endereço ou a chave pública do Supabase no ficheiro .env.local.";

/** A ligação, ou o erro que diz porque não há. */
export function ligacao(): SupabaseClient<Database> {
  if (!supabase) throw new Error(SEM_LIGACAO);
  return supabase;
}

/** O que a base recusou, numa frase para o pop-up. As regras da app recusam
 *  primeiro, com a razão de cada campo: o que chega aqui é o que só a base sabe
 *  (outro aparelho mudou entretanto, a rede caiu, uma permissão que falta). */
export function erroDaBase(erro: unknown): string {
  const { code, message = "" } = (erro ?? {}) as { code?: string; message?: string };
  /* As recusas escritas na base (`raise exception`) já vêm em português. */
  if (code === "P0001" && message) return message;
  if (code === "23P01") return "A unidade já tem um contrato que se sobrepõe a estas datas. Mude as datas, ou veja o outro contrato.";
  if (code === "23505") return "Já existe outro com esse nome, ou com esse email. Confirme os dados e tente outra vez.";
  if (code === "23503") return "Não se pode apagar: há outros dados ligados a isto.";
  if (code === "42501") return "Esta conta não pode mudar os dados desta organização.";
  if (/fetch|network|Failed to/i.test(message)) {
    return "Não foi possível falar com o servidor. Verifique a ligação à internet e tente outra vez.";
  }
  return "O servidor não guardou a mudança. Tente outra vez daqui a pouco.";
}
