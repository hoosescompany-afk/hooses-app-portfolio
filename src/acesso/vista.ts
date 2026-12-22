import { useCallback, useEffect, useState } from "react";
import { erroDaBase, ligacao } from "../lib/supabase";

/** O que a página do convite para a app (`/acesso/:token`) sabe do convite,
 *  pela função pública `convite_de_acesso`, que abre sem conta e devolve só o
 *  que a página mostra: o nome próprio, o email para que se fez, a casa e a
 *  gestora. Leve: a página carrega à parte, e isto não regista loja nenhuma.
 *
 *  - `valido`: abre-se, e a pessoa entra por ele;
 *  - `caducado`: passaram os 30 dias, ou o email da pessoa mudou depois;
 *  - `aceite`: já serviu, ou a pessoa já tem a conta ligada e confirmada.
 *  Uma chave que não existe, ou da demonstração, não devolve nada (`null`). */
export type VistaDoAcesso =
  | { estado: "valido"; nome: string; email: string; casa: string | null; gestora: string | null; expiraEm: string }
  | { estado: "caducado"; gestora: string | null }
  | { estado: "aceite" };

/** O formato do token: 24 símbolos do alfabeto das ligações. Uma ligação
 *  copiada só em parte nem chega a perguntar à base. */
const FORMATO = /^[a-km-np-z2-9]{24}$/;

const texto = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

/** Lido com desconfiança: o que não tiver a forma esperada é uma ligação que
 *  não abre. */
function lerVista(dados: unknown): VistaDoAcesso | null {
  if (!dados || typeof dados !== "object") return null;
  const d = dados as Record<string, unknown>;
  if (d.estado === "aceite") return { estado: "aceite" };
  if (d.estado === "caducado") return { estado: "caducado", gestora: texto(d.gestora) };
  if (d.estado === "valido") {
    const email = texto(d.email);
    const expiraEm = texto(d.expira_em);
    if (!email || !expiraEm) return null;
    return {
      estado: "valido",
      nome: texto(d.nome) ?? "",
      email,
      casa: texto(d.casa),
      gestora: texto(d.gestora),
      expiraEm,
    };
  }
  return null;
}

/** O convite pelo token: `undefined` enquanto chega, `null` quando não abre. A
 *  página pergunta outra vez quando volta a estar à vista, porque a pessoa pode
 *  ter aceitado noutro separador. */
export function useConviteDeAcesso(token: string) {
  const [vista, setVista] = useState<VistaDoAcesso | null | undefined>(undefined);
  const [erro, setErro] = useState<string | null>(null);

  const valido = FORMATO.test(token);

  const ler = useCallback(async () => {
    if (!FORMATO.test(token)) return;
    try {
      const { data, error } = await ligacao().rpc("convite_de_acesso", { chave: token });
      if (error) throw error;
      setVista(lerVista(data));
      setErro(null);
    } catch (causa) {
      setErro(erroDaBase(causa));
    }
  }, [token]);

  useEffect(() => {
    if (!valido) return;
    const aoVoltar = () => { if (document.visibilityState === "visible") void ler(); };
    const primeira = setTimeout(() => void ler(), 0);
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      clearTimeout(primeira);
      document.removeEventListener("visibilitychange", aoVoltar);
    };
  }, [ler, valido]);

  return { vista: valido ? vista : null, erro: valido ? erro : null, recarregar: ler };
}
