import { useEffect, useState } from "react";
import { isoLocal } from "../lib/formato";
import { erroDaBase, ligacao } from "../lib/supabase";
import { gestoraDaLinha } from "../organizacao/gestora";
import type { Gestora } from "../organizacao/gestora";
import { problemasDaEmpresa, temProblemas } from "./modelo";
import type { EmpresaEscrita, RepresentanteDaEmpresa } from "./modelo";

/** O que a ligação de uma empresa pode ver, e nada mais (caderno
 *  `docs/cadernos/2026-11-11-empresa-arrendataria.md`, decisão 4).
 *
 *  O par do `vistaDoConvite.ts` para a empresa: quem tem a ligação vê os dados
 *  da própria empresa, os arrendamentos que ela tem por assinar (o quarto, a casa
 *  e o início) e a gestora, pelas funções públicas da base (`empresa_por_token`,
 *  `abrir_empresa`, `preencher_empresa`), que abrem sem sessão. Não vê os
 *  residentes, nem as condições: são dos convites deles. */

export type VistaDaEmpresa = {
  dados: {
    firma: string;
    nipc: string;
    sede: string;
    codigoPostal: string;
    localidade: string;
    certidaoPermanente: string;
    representantes: RepresentanteDaEmpresa[];
    contactoNome: string;
    email: string;
    telefone: string;
  };
  abertaEm?: string;
  preenchidaEm?: string;
  arrendamentos: { unidade: string; tipo: "quarto" | "casa"; casa: string; localidade: string; inicio: string }[];
  gestora: Pick<Gestora, "natureza" | "marca" | "denominacao" | "email">;
};

type Resposta = {
  empresa: {
    firma: string; nipc: string | null; sede: string | null; codigo_postal: string | null; localidade: string | null;
    certidao_permanente: string | null; representantes: unknown; contacto_nome: string | null; email: string | null;
    telefone: string | null; aberta_em: string | null; preenchida_em: string | null;
  };
  arrendamentos: unknown;
  gestora?: Record<string, unknown> | null;
};

const texto = (x: unknown) => (typeof x === "string" ? x : "");

function representantesDe(x: unknown): RepresentanteDaEmpresa[] {
  if (!Array.isArray(x)) return [];
  return x.flatMap((r) => {
    if (!r || typeof r !== "object") return [];
    const o = r as Record<string, unknown>;
    const nome = texto(o.nome).trim();
    const qualidade = texto(o.qualidade).trim();
    if (!nome && !qualidade) return [];
    const d = o.documento && typeof o.documento === "object" ? o.documento as Record<string, unknown> : null;
    return [{
      nome, qualidade,
      ...(d && texto(d.numero) ? { documento: { tipo: texto(d.tipo), numero: texto(d.numero), validade: texto(d.validade) || undefined } } : {}),
    }];
  });
}

function vistaDe(r: Resposta): VistaDaEmpresa {
  const e = r.empresa;
  const arrendamentos = Array.isArray(r.arrendamentos)
    ? r.arrendamentos.flatMap((a) => {
      if (!a || typeof a !== "object") return [];
      const o = a as Record<string, unknown>;
      return [{
        unidade: texto(o.unidade), tipo: o.tipo === "casa" ? "casa" as const : "quarto" as const,
        casa: texto(o.casa), localidade: texto(o.localidade), inicio: texto(o.inicio),
      }];
    })
    : [];
  return {
    dados: {
      firma: e.firma ?? "",
      nipc: e.nipc ?? "",
      sede: e.sede ?? "",
      codigoPostal: e.codigo_postal ?? "",
      localidade: e.localidade ?? "",
      certidaoPermanente: e.certidao_permanente ?? "",
      representantes: representantesDe(e.representantes),
      contactoNome: e.contacto_nome ?? "",
      email: e.email ?? "",
      telefone: e.telefone ?? "",
    },
    ...(e.aberta_em ? { abertaEm: e.aberta_em } : {}),
    ...(e.preenchida_em ? { preenchidaEm: e.preenchida_em } : {}),
    arrendamentos,
    gestora: gestoraDaLinha(r.gestora ?? null),
  };
}

/** A vista de uma ligação: ainda a perguntar (`undefined`), sem empresa
 *  (`null`), ou a vista; `erro` quando o servidor não respondeu. `ler` pergunta
 *  outra vez, depois de confirmar. */
export function useEmpresaPelaLigacao(token: string | undefined) {
  const [vista, setVista] = useState<VistaDaEmpresa | null | undefined>(undefined);
  const [erro, setErro] = useState<string | null>(null);
  const [vez, setVez] = useState(0);

  useEffect(() => {
    let vivo = true;
    if (!token) return;
    (async () => {
      try {
        const { data, error } = await ligacao().rpc("empresa_por_token", { chave_da_empresa: token });
        if (!vivo) return;
        if (error) { setErro(erroDaBase(error)); return; }
        setErro(null);
        setVista(data && typeof data === "object" ? vistaDe(data as unknown as Resposta) : null);
      } catch (causa) {
        if (vivo) setErro(erroDaBase(causa));
      }
    })();
    return () => { vivo = false; };
  }, [token, vez]);

  return { vista: token ? vista : null, erro, ler: () => setVez((v) => v + 1) };
}

/** A ligação abriu-se: a gestão passa a ver "A preencher". Só da primeira vez,
 *  e sem esperar pela resposta. */
export function abrirEmpresa(token: string, agora = new Date()) {
  void (async () => {
    try {
      await ligacao().rpc("abrir_empresa", { chave_da_empresa: token, quando: isoLocal(agora) });
    } catch {
      /* Não abrir não impede nada: é só uma data para a gestão. */
    }
  })();
}

/** A empresa confirma os dados. As regras de `modelo.ts` correm antes, com as
 *  mesmas palavras da base; a base confere outra vez e grava uma vez só. */
export async function preencherEmpresa(
  token: string,
  escrita: EmpresaEscrita,
  agora = new Date(),
): Promise<{ ok: true } | { ok: false; razao: string }> {
  const p = problemasDaEmpresa(escrita, { completa: true });
  if (temProblemas(p)) return { ok: false, razao: "Há campos por rever. Veja as notas junto de cada um." };
  const so = (x: string) => x.trim();
  const dados = {
    firma: so(escrita.firma),
    nipc: escrita.nipc.replace(/[\s.-]/g, ""),
    sede: so(escrita.sede),
    codigo_postal: so(escrita.codigoPostal),
    localidade: so(escrita.localidade),
    certidao_permanente: so(escrita.certidaoPermanente),
    representantes: escrita.representantes.map((r) => ({
      nome: so(r.nome),
      qualidade: so(r.qualidade),
      ...(so(r.documentoNumero)
        ? { documento: { tipo: so(r.documentoTipo) || "Cartão de Cidadão", numero: so(r.documentoNumero), ...(so(r.documentoValidade) ? { validade: so(r.documentoValidade) } : {}) } }
        : {}),
    })),
    contacto_nome: so(escrita.contactoNome),
    email: so(escrita.email),
    telefone: so(escrita.telefone),
  };
  try {
    const { error } = await ligacao().rpc("preencher_empresa", {
      chave_da_empresa: token, dados: dados as never, quando: isoLocal(agora),
    });
    if (error) return { ok: false, razao: erroDaBase(error) };
    return { ok: true };
  } catch (causa) {
    return { ok: false, razao: erroDaBase(causa) };
  }
}
