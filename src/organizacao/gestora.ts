import type { EntidadeGestora, NaturezaDaGestora } from "../dados/seed";
import { nifValido, telemovelValido } from "../contratacao/formularioDoConvite";
import { criarLojaDaBase } from "../lib/lojaDaBase";
import { erroDaBase, ligacao } from "../lib/supabase";

/** A entidade gestora da organização: quem gere as casas por conta dos
 *  proprietários, como os contratos de casa inteira e o regulamento a escrevem,
 *  e quem fala pela gestão aos residentes.
 *
 *  **Pode ser uma sociedade ou uma pessoa em nome próprio** (o Bruno, a 13 de
 *  outubro de 2026: "pode ser um prestador independente ou uma empresa a gerir
 *  as casas"). A minuta do contrato de prestação de serviços da Hooses
 *  (`template_services_agreement/`) tem o Bruno como trabalhador independente,
 *  "em nome próprio, sob a marca comercial Hooses": tem NIF e domicílio, e não
 *  NIPC e sede. Os campos são os mesmos, e as palavras mudam com a natureza
 *  (`rotulosDaGestora`); o contrato de casa inteira da Hooses, que a dava como
 *  pessoa coletiva, escreve-a como pessoa quando o é (`CORRECOES_AOS_MODELOS`).
 *
 *  **Na base de dados**, na tabela `entidades_gestoras`, uma linha por
 *  organização (migração `20261013083213_entidade_gestora.sql`), em memória e com
 *  o Realtime. Escreve-a a gestão, nas Definições; lê-a também quem mora numa casa
 *  da organização. As páginas sem conta — o regulamento e o convite — recebem a
 *  parte que escrevem pelas funções públicas delas. Até aqui era a `gestao` do
 *  seed (a "Hooses, Lda." de exemplo) em todas as organizações; a demonstração
 *  continua com ela. Uma organização nova nasce com o nome comercial e com quem
 *  fala pela gestão; o resto fica por preencher, e enquanto faltar alguma coisa os
 *  documentos dizem-no no sítio dela e o Painel lembra-o. */

export type Gestora = {
  natureza: NaturezaDaGestora | null;
  /** O nome comercial, como abre o regulamento: "Hooses". */
  marca: string;
  /** A firma de uma sociedade, ou o nome completo de uma pessoa. */
  denominacao: string;
  /** O NIPC ou o NIF, "123 456 789". */
  nipc: string;
  /** A sede, ou o domicílio profissional, com o código postal. */
  sede: string;
  email: string;
  telefone: string;
  /** Quem fala pela gestão no grupo da casa e nas conversas à parte. */
  contacto: string;
};

export const GESTORA_VAZIA: Gestora = {
  natureza: null, marca: "", denominacao: "", nipc: "", sede: "", email: "", telefone: "", contacto: "",
};

const eNatureza = (x: unknown): x is NaturezaDaGestora => x === "colectiva" || x === "singular";
const texto = (x: unknown) => (typeof x === "string" ? x : "");

/** Uma linha da base, ou a parte dela que uma função pública manda, como a app a
 *  lê: o que falta fica vazio. */
export function gestoraDaLinha(l: Record<string, unknown> | null | undefined): Gestora {
  if (!l) return GESTORA_VAZIA;
  return {
    natureza: eNatureza(l.natureza) ? l.natureza : null,
    marca: texto(l.marca),
    denominacao: texto(l.denominacao),
    nipc: texto(l.nipc),
    sede: texto(l.sede),
    email: texto(l.email),
    telefone: texto(l.telefone),
    contacto: texto(l.contacto),
  };
}

const loja = criarLojaDaBase<Gestora>({
  nome: "gestora",
  vazio: GESTORA_VAZIA,
  tabelas: [{ tabela: "entidades_gestoras" }],
  carregar: async (organizacao) => {
    const { data, error } = await ligacao().from("entidades_gestoras").select("*")
      .eq("organizacao_id", organizacao).maybeSingle();
    if (error) throw error;
    return gestoraDaLinha(data);
  },
});

/** A gestora da organização em que se está, agora. */
export const lerGestora = () => loja.ler();

/** O mesmo, num componente: muda quando se guarda, aqui ou noutro aparelho. */
export const useGestora = () => loja.use();

/* --- As palavras ------------------------------------------------------------ */

/** O que os documentos lêem da gestora (`EntidadeGestora`). */
export function entidadeDaGestora(g: Gestora): EntidadeGestora {
  return {
    denominacao: g.denominacao, nipc: g.nipc, morada: g.sede, email: g.email, telefone: g.telefone, marca: g.marca,
    ...(g.natureza ? { natureza: g.natureza } : {}),
  };
}

/** O inverso de `entidadeDaGestora`, para contar o que falta a partir da vista
 *  da gestão, que guarda a entidade e não a linha. */
export function gestoraDaEntidade(e: EntidadeGestora): Gestora {
  return {
    natureza: e.natureza ?? null, marca: e.marca ?? "", denominacao: e.denominacao, nipc: e.nipc, sede: e.morada,
    email: e.email, telefone: e.telefone, contacto: "",
  };
}

/** O nome com que a gestora aparece nas páginas, nos relatórios e na assinatura
 *  dos emails: o comercial, ou a firma, ou "A gestora" enquanto não há nenhum. */
export const nomeDaGestora = (g: Pick<EntidadeGestora, "denominacao"> & { marca?: string }) =>
  g.marca?.trim() || g.denominacao.trim() || "A gestora";

/** O nome de quem fala pela gestão aos residentes. */
export const quemFalaPelaGestao = (g: Pick<Gestora, "contacto" | "marca">) =>
  g.contacto.trim() || g.marca.trim() || "A gestão";

/** "Hooses, Lda.", ou "Ana Silva (Hooses)", para uma frase que nomeie quem trata
 *  os dados: a firma de uma sociedade, o nome e a marca de uma pessoa. Vazio
 *  quando não se sabe. */
export function gestoraNaFrase(g: Pick<Gestora, "natureza" | "denominacao" | "marca">): string {
  const nome = g.denominacao.trim();
  const marca = g.marca.trim();
  if (g.natureza === "singular") return nome && marca && marca !== nome ? `${nome} (${marca})` : nome || marca;
  return nome || marca;
}

export type CampoDaGestora = "natureza" | "marca" | "denominacao" | "nipc" | "sede" | "email" | "telefone" | "contacto";

/** Os rótulos de cada campo, com a natureza: uma sociedade tem firma, NIPC e
 *  sede; uma pessoa tem nome, NIF e domicílio. Sem natureza, os dois. */
export function rotulosDaGestora(natureza: NaturezaDaGestora | null): Record<CampoDaGestora, string> {
  const pessoa = natureza === "singular";
  const sociedade = natureza === "colectiva";
  return {
    natureza: "Quem gere",
    marca: "Nome comercial",
    denominacao: pessoa ? "Nome completo" : sociedade ? "Firma" : "Firma ou nome completo",
    nipc: pessoa ? "NIF" : sociedade ? "NIPC" : "NIPC ou NIF",
    sede: pessoa ? "Domicílio profissional" : sociedade ? "Sede" : "Sede ou domicílio",
    email: "Email",
    telefone: "Telefone",
    contacto: "Quem fala pela gestão",
  };
}

export const NATUREZAS: { id: NaturezaDaGestora; nome: string; descricao: string }[] = [
  {
    id: "colectiva",
    nome: "Uma empresa",
    descricao: "Uma sociedade, com firma, NIPC e sede.",
  },
  {
    id: "singular",
    nome: "Um prestador independente",
    descricao: "Uma pessoa, em nome próprio: trabalhador independente ou empresário em nome individual.",
  },
];

/** O que falta, pela ordem dos campos, como se diz numa frase: "o NIF e o
 *  telefone". Quem fala pela gestão não conta: sem ele, fala o nome comercial. */
export function emFaltaNaGestora(g: Gestora): string[] {
  const pessoa = g.natureza === "singular";
  return [
    !g.natureza && "se é uma empresa ou um prestador independente",
    !g.marca.trim() && "o nome comercial",
    !g.denominacao.trim() && (pessoa ? "o nome completo" : "a firma"),
    !g.nipc.trim() && (pessoa ? "o NIF" : "o NIPC"),
    !g.sede.trim() && (pessoa ? "o domicílio profissional" : "a sede"),
    !g.email.trim() && "o email",
    !g.telefone.trim() && "o telefone",
  ].filter((x): x is string => Boolean(x));
}

/* --- A escrita -------------------------------------------------------------- */

export type GestoraEscrita = Gestora;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** "123 456 789", ou o que se escreveu quando não tem nove algarismos. */
export function nipcEscrito(nipc: string): string {
  const a = nipc.replace(/\D/g, "");
  return a.length === 9 ? `${a.slice(0, 3)} ${a.slice(3, 6)} ${a.slice(6)}` : nipc.trim();
}

/** Porque é que cada campo não serve, por palavras. Tudo pode ficar por
 *  preencher; o que se escreve tem de estar certo. O algarismo de controlo do NIF
 *  ou do NIPC confere-se, menos no que já estava guardado: o da demonstração é
 *  inválido de propósito. */
export function problemasDaGestora(e: GestoraEscrita, antes: Gestora): Partial<Record<CampoDaGestora, string>> {
  const p: Partial<Record<CampoDaGestora, string>> = {};
  const r = rotulosDaGestora(e.natureza);
  if (e.marca.trim().length > 80) p.marca = "O nome comercial vai até 80 caracteres.";
  if (e.denominacao.trim().length > 200) p.denominacao = `${r.denominacao} vai até 200 caracteres.`;
  const algarismos = e.nipc.replace(/[\s.-]/g, "");
  if (algarismos) {
    if (/\D/.test(algarismos)) p.nipc = `O ${r.nipc} só tem algarismos.`;
    else if (algarismos.length !== 9) p.nipc = `O ${r.nipc} tem nove algarismos, e este tem ${algarismos.length}.`;
    else if (!nifValido(algarismos) && nipcEscrito(algarismos) !== antes.nipc) {
      p.nipc = `Este ${r.nipc} não é válido: confirme os algarismos.`;
    }
  }
  if (e.sede.trim().length > 300) p.sede = `${r.sede} vai até 300 caracteres.`;
  if (e.email.trim() && !EMAIL.test(e.email.trim())) {
    p.email = "Confirme o email: depois do @ vem o domínio, como em nome@exemplo.pt.";
  }
  if (e.telefone.trim() && !telemovelValido(e.telefone)) {
    p.telefone = "Confirme o telefone: nove algarismos, ou o indicativo do país com +.";
  }
  if (e.contacto.trim().length > 120) p.contacto = "O nome vai até 120 caracteres.";
  return p;
}

/** Guarda a gestora da organização. Nunca rejeita: uma recusa traz a razão. */
export async function definirGestora(
  e: GestoraEscrita,
): Promise<{ ok: true; frase: string } | { ok: false; razao: string }> {
  const organizacao = loja.organizacao();
  if (!organizacao) return { ok: false, razao: "Os dados da organização ainda não chegaram. Tente outra vez daqui a pouco." };
  const antes = loja.ler();
  const problemas = Object.values(problemasDaGestora(e, antes));
  if (problemas.length > 0) return { ok: false, razao: problemas[0]! };
  const arrumado = (x: string) => x.replace(/\s+/g, " ").trim();
  const nova: Gestora = {
    natureza: e.natureza,
    marca: arrumado(e.marca),
    denominacao: arrumado(e.denominacao),
    nipc: e.nipc.trim() ? nipcEscrito(e.nipc) : "",
    sede: arrumado(e.sede),
    email: e.email.trim().toLowerCase(),
    telefone: arrumado(e.telefone),
    contacto: arrumado(e.contacto),
  };
  const ouNada = (x: string) => x || null;
  try {
    const { error } = await ligacao().from("entidades_gestoras").upsert({
      organizacao_id: organizacao,
      natureza: nova.natureza,
      marca: ouNada(nova.marca),
      denominacao: ouNada(nova.denominacao),
      nipc: ouNada(nova.nipc),
      sede: ouNada(nova.sede),
      email: ouNada(nova.email),
      telefone: ouNada(nova.telefone),
      contacto: ouNada(nova.contacto),
      mudado_em: new Date().toISOString(),
    });
    if (error) return { ok: false, razao: erroDaBase(error) };
  } catch (causa) {
    return { ok: false, razao: erroDaBase(causa) };
  }
  loja.mudar(() => nova);
  const faltam = emFaltaNaGestora(nova);
  return {
    ok: true,
    frase: faltam.length === 0
      ? "Guardado. Os contratos e o regulamento de todas as casas escrevem-na assim a partir de agora."
      : `Guardado. Ainda falta ${emFrase(faltam)}.`,
  };
}

/** "a, b e c". */
export const emFrase = (partes: readonly string[]) =>
  (partes.length <= 1 ? partes.join("") : `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}`);
