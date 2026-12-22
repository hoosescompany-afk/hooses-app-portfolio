/* O Hoob, o backoffice da Hooses (caderno `docs/cadernos/2026-12-17-hoob.md`): as pessoas que falam com a Hooses,
   numa lista só, venham do site, do WhatsApp ou de um telefonema. Aqui estão a forma, as palavras e as regras; a base
   repete as que contam (migrações `hoob_1_pessoas` e `hoob_3_areas`). As quatro áreas estão em `areas.ts`. */

import { AREAS, CASAS, ESTADOS, LINGUAS } from "./areas";
import type { Area, Estado } from "./areas";
export * from "./areas";

export const ORIGENS = [
  { id: "questionario", nome: "Questionário do site" },
  { id: "calculadora", nome: "Calculadora do site" },
  { id: "formulario", nome: "Formulário do site" },
  { id: "whatsapp", nome: "WhatsApp" },
  { id: "telefone", nome: "Telefone" },
  { id: "email", nome: "Email" },
  { id: "recomendacao", nome: "Recomendação" },
  { id: "outro", nome: "Outra" },
] as const;
export type Origem = (typeof ORIGENS)[number]["id"];
/** As que se escolhem à mão: os formulários do site entram sozinhos. */
export const ORIGENS_A_MAO = ORIGENS.filter((o) => !["questionario", "calculadora", "formulario"].includes(o.id));

export const nomeDe = (lista: readonly { id: string; nome: string }[], id: string) => lista.find((x) => x.id === id)?.nome ?? id;

/** Uma pessoa **num interesse**: os contactos e as autorizações são dela, e a área, o estado e as respostas do interesse.
 *  Quem se interessa por duas áreas são duas linhas, com o mesmo `id` e `interesse` diferente. */
export type Pessoa = {
  id: string;
  interesse: string;
  area: Area;
  casa: string | null;
  criadoEm: string;
  nome: string;
  email: string | null;
  telefone: string | null;
  origem: Origem;
  estado: Estado;
  estadoEm: string;
  visitaEm: string | null;
  nota: string;
  respostas: Record<string, unknown>;
  /** Quando aceitou receber avisos e novidades, e onde o disse. */
  avisosEm: string | null;
  avisosComo: string | null;
  naoContactarEm: string | null;
  ultimoContactoEm: string;
  conservarAte: string | null;
  /** As fichas que se juntaram a esta (`repetidos.ts`), cada uma com o email, o telemóvel e a autorização que eram dela. */
  outros: OutroContacto[];
};
export type OutroContacto = { id: string; nome: string; email: string | null; telefone: string | null; avisosEm: string | null; juntaEm: string };

export type Canal = "questionario" | "calculadora" | "formulario" | "whatsapp" | "telefone" | "email" | "pessoalmente";
export type Movimento = {
  id: string;
  pessoaId: string;
  quando: string;
  tipo: "pedido" | "contacto" | "recebida" | "estado" | "envio" | "avisos" | "saida";
  canal: Canal | null;
  area: Area | null;
  texto: string;
  dados: Record<string, unknown>;
};

export const CANAIS_DE_CONTACTO = [
  { id: "whatsapp", nome: "WhatsApp" },
  { id: "telefone", nome: "Telefone" },
  { id: "email", nome: "Email" },
  { id: "pessoalmente", nome: "Pessoalmente" },
] as const;

/* --- Os contactos --- */

/** O número como o WhatsApp o quer: só algarismos, com o indicativo. Nove algarismos são de Portugal. */
export function numeroDoWhatsApp(telefone: string | null): string | null {
  const cru = (telefone ?? "").trim();
  const algarismos = cru.replace(/\D/g, "").replace(/^00/, "");
  if (/^[239]\d{8}$/.test(algarismos)) return `351${algarismos}`;
  return (cru.startsWith("+") || cru.startsWith("00") || algarismos.startsWith("351")) && algarismos.length >= 8 ? algarismos : null;
}
export const ligacaoDoWhatsApp = (telefone: string | null, texto = "") => {
  const n = numeroDoWhatsApp(telefone);
  return n ? `https://wa.me/${n}${texto ? `?text=${encodeURIComponent(texto)}` : ""}` : null;
};
export const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0] ?? "";
/** `{nome}` passa a ser o primeiro nome de quem recebe. */
export const comONome = (texto: string, nome: string) => texto.replace(/\{\s*nome\s*\}/gi, primeiroNome(nome));

/* --- A quem se pode escrever --- */

export type Natureza = "pedido" | "novidades";
/** Porque é que esta pessoa não recebe, ou nada quando recebe. As novidades são só para quem as autorizou (Lei 41/2004,
 *  art. 13.º-A); sobre o que a pessoa pediu, pode-se escrever a quem está no caminho. A função `hoob-enviar` repete-o. */
export function porqueNaoRecebe(p: Pessoa, canal: "email" | "whatsapp", natureza: Natureza): string | null {
  if (p.naoContactarEm) return "pediu para não receber";
  if (canal === "email" && !p.email) return "sem email";
  if (canal === "whatsapp" && !numeroDoWhatsApp(p.telefone)) return "sem telemóvel";
  if (natureza === "novidades" && !p.avisosEm) return "não autorizou novidades";
  if (natureza === "pedido" && p.estado === "fora") return "sem seguimento";
  return null;
}

/* --- O que a pessoa respondeu --- */

const RESPOSTAS: Record<string, [string, Record<string, string>?]> = {
  lingua: ["Língua do site", Object.fromEntries(LINGUAS.map((l) => [l.id, l.nome]))],
  perfil: ["Quem é", { proprietario: "Proprietário", gestor: "Gestor de casas", ambos: "Proprietário e gestor" }],
  quartos_hoje: ["Quartos que arrenda", { "1a3": "1 a 3 quartos", "4a6": "4 a 6 quartos", "7a15": "7 a 15 quartos", mais15: "Mais de 15 quartos" }],
  melhorar: ["Quer melhorar"],
  quem: ["Para quem", { so: "Só para si", casal: "Casal", filho: "Com um filho ou filha" }],
  quando: ["Entrada", { ja: "Já", proximo: "No próximo mês", dois_tres: "Daqui a 2 ou 3 meses", sem_pressa: "Sem pressa" }],
  tempo: ["Duração", { ate3: "Até 3 meses", "4a6": "4 a 6 meses", "7a12": "7 a 12 meses", mais12: "Mais de um ano" }],
  rendimento: ["Rendimento mensal", { menos1000: "Menos de 1 000 €", "1000a1500": "1 000 a 1 500 €", "1500a2000": "1 500 a 2 000 €", mais2000: "Mais de 2 000 €" }],
  fuma: ["Fuma", { sim: "Sim", nao: "Não" }],
  visitas: ["Visitas no quarto", { semana: "Todas as semanas", quinzena: "De 15 em 15 dias", mes: "Uma vez por mês", nao: "Não conta receber" }],
  organizacao: ["Organização"], limpeza: ["Limpeza"], respeito: ["Respeito pelos outros"],
  objetivo: ["Para quê", { investir: "Para investir", viver: "Para viver", a_ver: "Ainda está a ver" }],
  compra: ["Quando pensa comprar", { ja: "Já, se for a casa certa", tres_meses: "Nos próximos 3 meses", seis_meses: "Daqui a 3 a 6 meses", mais_tarde: "Mais tarde" }],
  credito: ["Crédito", { nao: "Sem crédito", aprovado: "Crédito aprovado", por_tratar: "Crédito por tratar", nao_sei: "Ainda não sabe" }],
  seguinte: ["O que quer a seguir", { visitar: "Visitar a casa", contas: "Receber as contas e os documentos", as_duas: "Visitar e receber os documentos" }],
  concelho: ["Concelho"], tipologia: ["Tipologia"], quartos: ["Quartos"], area: ["Área (m²)"], renda_de_hoje: ["Renda de hoje (€)"], inteira: ["Casa inteira (€)"],
};
const ESCALAS = ["organizacao", "limpeza", "respeito"];
export function respostasPorExtenso(r: Record<string, unknown>): { rotulo: string; valor: string }[] {
  return Object.entries(RESPOSTAS).flatMap(([chave, [rotulo, opcoes]]) => {
    const v = r[chave];
    if (v === undefined || v === null || v === "") return [];
    return [{ rotulo, valor: opcoes?.[String(v)] ?? (ESCALAS.includes(chave) ? `${String(v)} em 10` : String(v)) }];
  });
}
/** O essencial, numa linha, para a lista: "Casal · no próximo mês · 4 a 6 meses", ou "T3 · Barreiro". */
export function resumoDoPedido(p: Pessoa): string {
  const de = (chave: string) => {
    const v = p.respostas[chave];
    return v === undefined || v === null || v === "" ? null : RESPOSTAS[chave]?.[1]?.[String(v)] ?? String(v);
  };
  const CHAVES: Partial<Record<Area, string[]>> = { arrendamento: ["quem", "quando", "tempo"], venda: ["objetivo", "compra", "credito"], consultoria: ["perfil", "quartos_hoje", "tipologia", "concelho"] };
  return (CHAVES[p.area] ?? ["perfil", "tipologia", "concelho"]).map(de).filter(Boolean).join(" · ");
}
/** A língua em que a pessoa leu o site; quem chegou antes de se guardar, ou por outro lado, não a tem. */
export const linguaDe = (p: Pick<Pessoa, "respostas">) => LINGUAS.find((l) => l.id === p.respostas.lingua) ?? null;
/** A casa do portefólio por que a pessoa se interessa, ou nada nas áreas que não são de uma casa. */
export const casaDe = (p: Pick<Pessoa, "area" | "casa">) => (p.casa ? nomeDe(CASAS, p.casa) : null);
/** Cada pessoa uma vez, para os envios: quem está em duas áreas recebe uma mensagem, e não duas. */
export function semRepetidas(pessoas: Pessoa[]): Pessoa[] {
  const uma = new Map<string, Pessoa>();
  for (const p of pessoas) if (!uma.has(p.id) || uma.get(p.id)!.estado === "fora") uma.set(p.id, p);
  return [...uma.values()];
}
/** Quantas pessoas há de cada área, pela ordem das áreas, só as que têm alguém. */
export const porArea = (pessoas: Pessoa[]) => AREAS.map((a) => ({ ...a, conta: pessoas.filter((p) => p.area === a.id).length })).filter((a) => a.conta);

/* --- A lista --- */

const semAcentos = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export function encontra(p: Pessoa, procura: string): boolean {
  const palavras = semAcentos(procura).split(/\s+/).filter(Boolean);
  const texto = semAcentos(`${p.nome} ${p.email ?? ""} ${p.outros.map((o) => o.email ?? "").join(" ")} ${p.nota}`);
  const numero = [p.telefone, ...p.outros.map((o) => o.telefone)].map((t) => (t ?? "").replace(/\D/g, "")).join(" ");
  const algarismos = procura.replace(/\D/g, "");
  return palavras.every((x) => texto.includes(x)) || (algarismos.length >= 3 && /^[\d\s+().-]+$/.test(procura.trim()) && numero.includes(algarismos.replace(/^351(?=\d{3})/, "")));
}
/** Primeiro quem espera: os novos, do mais antigo; as visitas, pela hora; e os outros pelo último contacto. */
export function ordenar(a: Pessoa, b: Pessoa): number {
  const ordem = (p: Pessoa) => ESTADOS.findIndex((e) => e.id === p.estado);
  if (a.estado !== b.estado) return ordem(a) - ordem(b);
  if (a.estado === "novo") return a.estadoEm.localeCompare(b.estadoEm);
  if (a.estado === "visita") return (a.visitaEm ?? "9").localeCompare(b.visitaEm ?? "9");
  return b.ultimoContactoEm.localeCompare(a.ultimoContactoEm);
}

/* --- A escrita --- */

export type PessoaEscrita = { nome: string; email: string; telefone: string; area: Area; casa: string | null; origem: Origem; avisos: boolean; nota: string };
export function problemasDaPessoa(e: Pick<PessoaEscrita, "nome" | "email" | "telefone">): Partial<Record<"nome" | "email" | "telefone", string>> {
  const p: Partial<Record<"nome" | "email" | "telefone", string>> = {};
  if (!e.nome.trim()) p.nome = "Falta o nome.";
  if (e.email.trim() && !/^[^\s@,;<>"'()]+@[^\s@,;<>"'()]+\.[^\s@,;<>"'()]+$/.test(e.email.trim())) p.email = "Este email não parece certo.";
  if (e.telefone.trim() && e.telefone.replace(/\D/g, "").length < 9) p.telefone = "Faltam algarismos neste número.";
  if (!e.email.trim() && !e.telefone.trim()) p.telefone = "Falta um contacto: o telemóvel ou o email.";
  return p;
}
