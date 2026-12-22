import { ALFABETO_DAS_LIGACOES } from "../dados/seed";
import { telemovelCanonico, telemovelValido } from "../contratacao/formularioDoConvite";

/** Os interessados: quem quer um quarto, do primeiro contacto ao contrato
 *  (caderno `docs/cadernos/2026-11-18-interessados.md`, aprovado pelo Bruno a 18
 *  de novembro de 2026). A forma, as palavras e as regras dos campos; as contas
 *  sobre a vista da gestão estão em `gestao/interessados.ts`, e a escrita em
 *  `interessados/loja.ts`. As frases das recusas são as da base
 *  (`privado.pedido_arrumado` e as funções da gestão, migração
 *  `20261118235038_interessados_1.sql`): mudar uma é mudar a outra. */

export const CANAIS = [
  "idealista", "olx", "uniplaces", "spotahome", "facebook", "instagram", "whatsapp", "telefone", "recomendacao",
  "site", "outro",
] as const;
export type Canal = (typeof CANAIS)[number];

export const NOMES_DOS_CANAIS: Record<Canal, string> = {
  idealista: "Idealista",
  olx: "OLX",
  uniplaces: "Uniplaces",
  spotahome: "Spotahome",
  facebook: "Facebook",
  instagram: "Instagram",
  whatsapp: "WhatsApp",
  telefone: "Telefone",
  recomendacao: "Recomendação",
  site: "Site",
  outro: "Outro",
};

export type Procura = "quarto" | "quarto_casal" | "casa";
export const NOMES_DA_PROCURA: Record<Procura, string> = {
  quarto: "Um quarto para uma pessoa",
  quarto_casal: "Um quarto para um casal",
  casa: "Uma casa inteira",
};
export const PROCURA_CURTA: Record<Procura, string> = {
  quarto: "Quarto",
  quarto_casal: "Quarto para casal",
  casa: "Casa inteira",
};

export type Duracao = "curta" | "media" | "ano";
export const NOMES_DA_DURACAO: Record<Duracao, string> = {
  curta: "Menos de 6 meses",
  media: "6 a 11 meses",
  ano: "Um ano ou mais",
};

export type Ocupacao = "estudo" | "trabalho" | "outro";
export const NOMES_DA_OCUPACAO: Record<Ocupacao, string> = { estudo: "Estudo", trabalho: "Trabalho", outro: "Outro" };

/** Os estados guardados. "Ficou com um quarto", "Sem resposta" e "A apagar"
 *  contam-se (`estadoDoInteressado`). */
export type EstadoGuardado = "novo" | "contacto" | "visita" | "proposta" | "desistiu" | "nao_seguimos";

export const MOTIVOS_DE_DESISTIR = {
  preco: "O preço",
  datas: "As datas",
  localizacao: "A localização",
  outro_sitio: "Encontrou outro sítio",
  sem_resposta: "Deixou de responder",
  outro: "Outro",
} as const;
export type MotivoDeDesistir = keyof typeof MOTIVOS_DE_DESISTIR;

/** Os motivos da gestão, fechados e objectivos (decisão 11): nenhum "não serve",
 *  que é onde a discriminação no acesso à habitação se escreveria. */
export const MOTIVOS_DE_NAO_SEGUIR = {
  orcamento: "Fora do orçamento",
  datas: "Datas ou duração que não batem",
  tipo: "Procura outro tipo de casa",
  sem_quarto: "Já não há quarto livre",
  outro: "Outro",
} as const;
export type MotivoDeNaoSeguir = keyof typeof MOTIVOS_DE_NAO_SEGUIR;

export type Acompanhante = { nome?: string; email?: string; telemovel?: string };

export type Interessado = {
  id: string;
  nome: string;
  email?: string;
  telemovel?: string;
  telemovelCanonico?: string;
  acompanhante?: Acompanhante;
  /** "AAAA-MM-DD", ou nada com `maisCedo`. */
  entrada?: string;
  maisCedo: boolean;
  duracao?: Duracao;
  /** Num registo da gestão pode ficar por dizer (decisão 10, migração 4). */
  procura?: Procura;
  orcamento?: number;
  /** Os ids das casas; vazio é qualquer uma. */
  casas: string[];
  ocupacao?: Ocupacao;
  mensagem?: string;
  canal: Canal;
  ligacaoId?: string;
  origem: "formulario" | "gestao";
  estado: EstadoGuardado;
  motivo?: string;
  notaDoEstado?: string;
  respostaAte?: string;
  /** O instante da visita marcada, e onde. */
  visitaEm?: string;
  visitaCasaId?: string;
  visitaUnidadeId?: string;
  consentimentoEm?: string;
  consentimentoTexto?: string;
  consentimentoCanais: ("email" | "whatsapp")[];
  tokenDeSaida: string;
  conservarAte: string;
  criadoEm: string;
  versao: number;
};

export type TipoDeMovimento = "pedido" | "envio" | "contacto" | "visita" | "resultado" | "estado" | "nota" | "aviso"
  | "dados";

export type Movimento = {
  id: string;
  interessadoId: string;
  tipo: TipoDeMovimento;
  deQuem: "gestao" | "pessoa";
  quando: string;
  dados: Record<string, unknown>;
};

export type LigacaoDeInteresse = {
  id: string;
  chave: string;
  nome: string;
  /** Vazio na ligação geral: quem chega diz como soube. */
  canal?: Canal;
  casaId?: string;
  desligadaEm?: string;
  criadaEm: string;
  versao: number;
};

/** O que a folha e o formulário escrevem, em texto, como os campos o têm. */
export type InteressadoEscrito = {
  nome: string;
  email: string;
  telemovel: string;
  entrada: string;
  maisCedo: boolean;
  duracao: "" | Duracao;
  procura: "" | Procura;
  orcamento: string;
  casas: string[];
  ocupacao: "" | Ocupacao;
  mensagem: string;
  acompanhante: { nome: string; email: string; telemovel: string };
  canal: "" | Canal;
};

export const ESCRITO_VAZIO: InteressadoEscrito = {
  nome: "", email: "", telemovel: "", entrada: "", maisCedo: false, duracao: "", procura: "", orcamento: "",
  casas: [], ocupacao: "", mensagem: "", acompanhante: { nome: "", email: "", telemovel: "" }, canal: "",
};

export type ProblemasDoInteressado = Partial<Record<
  "nome" | "email" | "telemovel" | "entrada" | "procura" | "orcamento" | "mensagem" | "acompanhante" | "canal", string>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const emailValido = (e: string) => EMAIL.test(e) && e.length <= 254;

/** O valor escrito com vírgula ou ponto, em euros. */
export function valorEscrito(texto: string): number | null {
  const t = texto.trim().replace(/\s| |€/g, "").replace(",", ".");
  if (t === "" || !/^\d+(\.\d+)?$/.test(t)) return null;
  return Number(t);
}

/** Os erros dos campos, com as frases da base. `doFormulario` pede os dois
 *  contactos, a entrada e a procura (o formulário público); na gestão basta o
 *  nome, um contacto e o canal (decisão 10). */
export function problemasDoInteressado(
  e: InteressadoEscrito,
  hoje: string,
  { doFormulario }: { doFormulario: boolean },
): ProblemasDoInteressado {
  const p: ProblemasDoInteressado = {};
  const nome = e.nome.trim();
  const email = e.email.trim();
  const telemovel = e.telemovel.trim();
  if (!nome) p.nome = "Escreva o nome.";
  else if (nome.length > 120) p.nome = "O nome passa dos 120 caracteres.";
  if (doFormulario && !email) p.email = "Escreva o email.";
  else if (email && !emailValido(email)) p.email = "Este email não parece completo: confirme o que vem antes e depois do @.";
  if (doFormulario && !telemovel) p.telemovel = "Escreva o telemóvel.";
  else if (telemovel && !telemovelValido(telemovel)) {
    p.telemovel = "Este telemóvel não parece completo. Um número estrangeiro começa por + e o indicativo do país.";
  }
  if (!doFormulario && !email && !telemovel) p.telemovel = "Escreva o telemóvel ou o email.";
  // Na gestão, a entrada e a procura podem ficar por dizer (decisão 10); ditas, conferem-se.
  if (!e.maisCedo && (doFormulario || e.entrada.trim() !== "")) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(e.entrada)) p.entrada = 'Diga a partir de quando, ou escolha "O mais cedo possível".';
    else if (Number.isNaN(Date.parse(`${e.entrada}T00:00:00Z`))) p.entrada = "Este dia não existe.";
    else if (e.entrada < hoje) p.entrada = "Este dia já passou.";
    else if (e.entrada > somarAnos(hoje, 2)) p.entrada = "Este dia é daqui a mais de dois anos.";
  }
  if (doFormulario && !e.procura) p.procura = "Diga o que procura.";
  if (e.orcamento.trim()) {
    const v = valorEscrito(e.orcamento);
    if (v === null) p.orcamento = "O valor não se lê.";
    else if (v <= 0) p.orcamento = "O valor tem de ser maior do que zero.";
    else if (v > 99999.99) p.orcamento = "O valor passa dos 99 999,99 €.";
    else if (Math.round(v * 100) !== v * 100) p.orcamento = "O valor vai até aos cêntimos.";
  }
  if (e.mensagem.trim().length > 2000) p.mensagem = "A mensagem passa dos 2 000 caracteres.";
  if (e.procura && e.procura !== "quarto") {
    const a = e.acompanhante;
    if (a.email.trim() && !emailValido(a.email.trim())) p.acompanhante = "O email de quem vem consigo não parece completo.";
    else if (a.telemovel.trim() && !telemovelValido(a.telemovel.trim())) {
      p.acompanhante = "O telemóvel de quem vem consigo não parece completo.";
    } else if (a.nome.trim().length > 120) p.acompanhante = "O nome de quem vem consigo passa dos 120 caracteres.";
  }
  if (!doFormulario && !e.canal) p.canal = "Diga por onde chegou.";
  return p;
}

function somarAnos(iso: string, anos: number) {
  return `${Number(iso.slice(0, 4)) + anos}${iso.slice(4)}`;
}

/** O pedido como as funções da base o recebem. */
export function pedidoDoEscrito(e: InteressadoEscrito): Record<string, unknown> {
  const v = valorEscrito(e.orcamento);
  const a = e.acompanhante;
  const comAcompanhante = e.procura && e.procura !== "quarto" && (a.nome.trim() || a.email.trim() || a.telemovel.trim());
  return {
    nome: e.nome.trim(),
    email: e.email.trim().toLowerCase() || null,
    telemovel: e.telemovel.trim() || null,
    entrada: e.maisCedo ? null : e.entrada,
    mais_cedo: e.maisCedo,
    duracao: e.duracao || null,
    procura: e.procura || null,
    orcamento: v,
    casas: e.casas,
    ocupacao: e.ocupacao || null,
    mensagem: e.mensagem.trim() || null,
    acompanhante: comAcompanhante
      ? { nome: a.nome.trim() || null, email: a.email.trim().toLowerCase() || null, telemovel: a.telemovel.trim() || null }
      : null,
    canal: e.canal || null,
  };
}

/** O escrito de um interessado que já existe, para a folha de o mudar. */
export function escritoDoInteressado(i: Interessado): InteressadoEscrito {
  return {
    nome: i.nome,
    email: i.email ?? "",
    telemovel: i.telemovel ?? "",
    entrada: i.entrada ?? "",
    maisCedo: i.maisCedo,
    duracao: i.duracao ?? "",
    procura: i.procura ?? "",
    orcamento: i.orcamento === undefined ? "" : String(i.orcamento).replace(".", ","),
    casas: i.casas,
    ocupacao: i.ocupacao ?? "",
    mensagem: i.mensagem ?? "",
    acompanhante: {
      nome: i.acompanhante?.nome ?? "", email: i.acompanhante?.email ?? "", telemovel: i.acompanhante?.telemovel ?? "",
    },
    canal: i.canal,
  };
}

/** A frase do consentimento, igual à da base (`privado.frase_do_consentimento`). */
export function fraseDoConsentimento(denominacao: string, canais: readonly string[]): string {
  const por = canais.includes("email") && canais.includes("whatsapp")
    ? "email e WhatsApp"
    : canais.includes("whatsapp") ? "WhatsApp" : "email";
  return `Aceito que ${denominacao} me envie outros quartos disponíveis durante 12 meses, por ${por}.`;
}

function aoAcaso(n: number) {
  const bytes = new Uint8Array(n);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => ALFABETO_DAS_LIGACOES[b % ALFABETO_DAS_LIGACOES.length]).join("");
}

/** `it-` e dez símbolos: a folha de um interessado novo fixa um ao abrir. */
export const novoIdDoInteressado = () => `it-${aoAcaso(10)}`;
/** `mi-` e dez símbolos: um envio ou um contacto fixa o seu ao abrir. */
export const novoIdDoMovimento = () => `mi-${aoAcaso(10)}`;
/** `li-` e oito símbolos: uma ligação nova do formulário. */
export const novoIdDaLigacao = () => `li-${aoAcaso(8)}`;

/** O endereço do formulário de uma ligação, escrito por inteiro. */
export const enderecoDoFormulario = (chave: string, origem = globalThis.location?.origin ?? "") =>
  `${origem}/interesse/${chave}`;
/** O endereço de saída de um interessado, que vai no fim de todas as mensagens. */
export const enderecoDeSaida = (token: string, origem = globalThis.location?.origin ?? "") =>
  `${origem}/interesse/sair/${token}`;

export { telemovelCanonico };
