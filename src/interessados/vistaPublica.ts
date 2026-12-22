import { useEffect, useState } from "react";
import { erroDaBase, ligacao } from "../lib/supabase";
import { CANAIS } from "./modelo";
import type { Canal } from "./modelo";

/** O que as páginas sem conta dos interessados lêem e escrevem: o formulário
 *  (`/interesse/:chave`), a confirmação do email (`/interesse/confirmar/:token`)
 *  e a saída (`/interesse/sair/:token`). Caderno
 *  `docs/cadernos/2026-11-18-interessados.md`, decisões 3 a 9 e 19.
 *
 *  Tudo passa pelas funções públicas da base (migração
 *  `20261118235038_interessados_1.sql`, e a `registar_interesse` da
 *  `20261119091516_interessados_2_resumo.sql`), que só devolvem o que a página
 *  mostra: a gestora, as casas pelo nome e pela localidade, o nome próprio de
 *  quem pediu. Nada mais da organização sai daqui. */

export type GestoraDoFormulario = {
  denominacao: string;
  /** O nome comercial, ou a denominação quando não o há. */
  marca: string;
  natureza?: string;
  email: string;
  telefone?: string;
};

export type CasaDoFormulario = { id: string; nome: string; localidade: string; regime: "quartos" | "inteira" };

/** O formulário de uma ligação: aberta, desligada pela gestão, ou de uma
 *  organização que ainda não tem a gestora pronta (sem ela não há responsável
 *  a dizer, e a ligação não abre). */
export type VistaDoInteresse =
  | { estado: "desligada" }
  | { estado: "sem_gestora" }
  | {
    estado: "aberta";
    /** Vazio na ligação geral: o formulário pergunta como soube. */
    canal?: Canal;
    /** A casa a que a ligação está presa, que vem já escolhida. */
    casaId?: string;
    gestora: GestoraDoFormulario;
    casas: CasaDoFormulario[];
  };

const texto = (v: unknown) => (typeof v === "string" ? v : "");

function vistaDe(r: Record<string, unknown>): VistaDoInteresse | null {
  if (r.estado === "desligada") return { estado: "desligada" };
  if (r.estado === "sem_gestora") return { estado: "sem_gestora" };
  if (r.estado !== "aberta") return null;
  const g = (r.gestora ?? {}) as Record<string, unknown>;
  const canal = texto(r.canal);
  const casas = Array.isArray(r.casas) ? (r.casas as Record<string, unknown>[]) : [];
  return {
    estado: "aberta",
    canal: (CANAIS as readonly string[]).includes(canal) ? (canal as Canal) : undefined,
    casaId: texto(r.casa_id) || undefined,
    gestora: {
      denominacao: texto(g.denominacao),
      marca: texto(g.marca) || texto(g.denominacao),
      natureza: texto(g.natureza) || undefined,
      email: texto(g.email),
      telefone: texto(g.telefone) || undefined,
    },
    casas: casas
      .filter((c) => texto(c.id))
      .map((c) => ({
        id: texto(c.id),
        nome: texto(c.nome),
        localidade: texto(c.localidade),
        regime: c.regime === "inteira" ? "inteira" : "quartos",
      })),
  };
}

/** Uma leitura de uma função pública: ainda a perguntar (`undefined`), sem
 *  nada (`null`), ou o que devolveu; `erro` quando o servidor não respondeu, e
 *  `ler` para perguntar outra vez. */
function useLeituraPublica<T>(
  funcao: "interesse_por_chave" | "pedido_por_token" | "interessado_para_sair",
  argumentos: Record<string, string> | null,
  converter: (r: Record<string, unknown>) => T | null,
) {
  const [valor, setValor] = useState<T | null | undefined>(undefined);
  const [erro, setErro] = useState<string | null>(null);
  const [vez, setVez] = useState(0);
  const chave = argumentos ? JSON.stringify(argumentos) : "";

  useEffect(() => {
    let vivo = true;
    if (!chave) return;
    setValor(undefined);
    (async () => {
      try {
        const { data, error } = await ligacao().rpc(funcao, JSON.parse(chave) as never);
        if (!vivo) return;
        if (error) { setErro(erroDaBase(error)); return; }
        setErro(null);
        setValor(data && typeof data === "object" && !Array.isArray(data)
          ? converter(data as Record<string, unknown>)
          : null);
      } catch (causa) {
        if (vivo) setErro(erroDaBase(causa));
      }
    })();
    return () => { vivo = false; };
    // O conversor é sempre a mesma função de módulo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [funcao, chave, vez]);

  return { valor: chave ? valor : null, erro, ler: () => { setErro(null); setVez((v) => v + 1); } };
}

/** As chaves e os tokens são 24 símbolos: outra coisa nem se pergunta. */
const temForma = (t: string | undefined): t is string => !!t && /^[A-Za-z0-9]{24}$/.test(t);

export const useInteressePelaChave = (chave: string | undefined) =>
  useLeituraPublica("interesse_por_chave", temForma(chave) ? { chave_da_ligacao: chave } : null, vistaDe);

/* --- Enviar o pedido ----------------------------------------------------------- */

/** O que o formulário manda, além dos campos de `pedidoDoEscrito`. */
export type ExtrasDoPedido = {
  maior: boolean;
  consentimento: boolean;
  canais: ("email" | "whatsapp")[];
  /** A frase do consentimento como a caixa a mostrou, que a base guarda tal e
   *  qual (`consentimento_texto`), em vez de a montar outra vez ao confirmar,
   *  com a gestora desse momento. Vazia sem consentimento. */
  consentimentoTexto: string;
  /** O campo escondido, que só um robô preenche. */
  armadilha: string;
  /** Os segundos desde que a página abriu. */
  segundos: number;
};

export type PedidoEnviado =
  | { ok: true; pedido: string }
  /** `daBase`: uma recusa dos campos, com a frase da base; senão, a rede. */
  | { ok: false; razao: string; daBase: boolean };

export async function registarInteresse(
  chave: string,
  pedido: Record<string, unknown>,
  extras: ExtrasDoPedido,
): Promise<PedidoEnviado> {
  try {
    const { data, error } = await ligacao().rpc("registar_interesse", {
      chave_da_ligacao: chave,
      dados: {
        ...pedido,
        maior: extras.maior,
        consentimento: extras.consentimento,
        canais: extras.consentimento ? extras.canais : [],
        consentimento_texto: extras.consentimento ? extras.consentimentoTexto : null,
      } as never,
      armadilha: extras.armadilha,
      segundos: Math.round(extras.segundos * 10) / 10,
      origem: globalThis.location?.origin ?? "",
    });
    if (error) return { ok: false, razao: erroDaBase(error), daBase: error.code === "P0001" };
    const id = data && typeof data === "object" && !Array.isArray(data) ? texto((data as Record<string, unknown>).pedido) : "";
    return { ok: true, pedido: id };
  } catch (causa) {
    return { ok: false, razao: erroDaBase(causa), daBase: false };
  }
}

/** Pede à função Edge que mande o email da confirmação, sem esperar: a página
 *  diz o mesmo quer o email exista, quer não, e quer a função responda, quer
 *  não (decisão 7). */
export function pedirEmailDaConfirmacao(pedido: string) {
  const endereco = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const chavePublica = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
  if (!pedido || !endereco || !chavePublica) return;
  try {
    void fetch(`${endereco}/functions/v1/email-do-interesse`, {
      method: "POST",
      keepalive: true,
      headers: {
        "Content-Type": "application/json",
        apikey: chavePublica,
        Authorization: `Bearer ${chavePublica}`,
      },
      body: JSON.stringify({ pedido }),
    }).catch(() => { /* A página não muda: o email é da base e da função. */ });
  } catch {
    /* Idem. */
  }
}

/* --- Confirmar o email ----------------------------------------------------------- */

export type EstadoDoPedido = "por_confirmar" | "confirmado" | "caducado";
export type PedidoPorConfirmar = { estado: EstadoDoPedido; nome: string; gestora: string };

function pedidoDe(r: Record<string, unknown>): PedidoPorConfirmar | null {
  const estado = r.estado;
  if (estado !== "por_confirmar" && estado !== "confirmado" && estado !== "caducado") return null;
  return { estado, nome: texto(r.nome), gestora: texto(r.gestora) };
}

export const usePedidoPeloToken = (token: string | undefined) =>
  useLeituraPublica("pedido_por_token", temForma(token) ? { token_do_pedido: token } : null, pedidoDe);

export type Confirmacao =
  | { ok: true; estado: "confirmado" | "caducado" | "nao_existe"; gestora: string }
  | { ok: false; razao: string };

export async function confirmarInteresse(token: string): Promise<Confirmacao> {
  try {
    const { data, error } = await ligacao().rpc("confirmar_interesse", { token_do_pedido: token });
    if (error) return { ok: false, razao: erroDaBase(error) };
    const r = (data && typeof data === "object" && !Array.isArray(data) ? data : {}) as Record<string, unknown>;
    const estado = r.estado === "confirmado" || r.estado === "caducado" ? r.estado : "nao_existe";
    return { ok: true, estado, gestora: texto(r.gestora) };
  } catch (causa) {
    return { ok: false, razao: erroDaBase(causa) };
  }
}

/* --- Sair -------------------------------------------------------------------- */

export type QuemSai = { nome: string; gestora: string };

const quemSaiDe = (r: Record<string, unknown>): QuemSai => ({ nome: texto(r.nome), gestora: texto(r.gestora) });

export const useQuemSai = (token: string | undefined) =>
  useLeituraPublica("interessado_para_sair", temForma(token) ? { token } : null, quemSaiDe);

export type Saida = { ok: true; saiu: boolean; gestora: string } | { ok: false; razao: string };

export async function sairDoInteresse(token: string): Promise<Saida> {
  try {
    const { data, error } = await ligacao().rpc("sair_do_interesse", { token });
    if (error) return { ok: false, razao: erroDaBase(error) };
    const r = (data && typeof data === "object" && !Array.isArray(data) ? data : {}) as Record<string, unknown>;
    return { ok: true, saiu: r.estado === "saiu", gestora: texto(r.gestora) };
  } catch (causa) {
    return { ok: false, razao: erroDaBase(causa) };
  }
}
