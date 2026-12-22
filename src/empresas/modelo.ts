import { ALFABETO_DAS_LIGACOES } from "../dados/seed";
import { nifValido, telemovelValido } from "../contratacao/formularioDoConvite";

/** A empresa que arrenda (caderno `docs/cadernos/2026-11-11-empresa-arrendataria.md`).
 *
 *  Um contrato pode ter uma arrendatária que é uma empresa: é ela que assina,
 *  paga e recebe os recibos em seu nome, e os titulares do contrato são os
 *  residentes que ela indica. A empresa é um registo da organização, que serve
 *  vários contratos — uma empresa de obras que aloja três trabalhadores arrenda
 *  três quartos.
 *
 *  **Preenche os seus dados por uma ligação** (decisão 4), como o convite de um
 *  titular: a gestão cria-a com a firma e o contacto, e a empresa escreve o
 *  resto (`paginas/Empresa.tsx`, pelas funções públicas da base). A gestão pode
 *  também escrevê-los ela mesma, na ficha da empresa, com as mesmas regras.
 *
 *  Funções puras, sem React nem base: as regras e as frases dos campos são as
 *  mesmas da folha, do formulário da ligação e da importação, e iguais às da
 *  função `preencher_empresa` da base. */

/** Quem representa a empresa na assinatura: um gerente, um administrador, um
 *  procurador. O documento é opcional: o contrato identifica-o pelo nome e pela
 *  qualidade, e a certidão permanente diz se pode obrigar a empresa. */
export type RepresentanteDaEmpresa = {
  nome: string;
  qualidade: string;
  documento?: { tipo: string; numero: string; validade?: string };
};

export type Empresa = {
  /** `em-` e oito símbolos ao acaso (`novoIdDaEmpresa`). */
  id: string;
  firma: string;
  /** Nove algarismos, sem espaços. Escreve-se com `nipcEscrito`. */
  nipc?: string;
  /** A morada da sede, sem o código postal e a localidade, que têm campo seu. */
  sede?: string;
  codigoPostal?: string;
  localidade?: string;
  /** O código de acesso à certidão permanente, opcional: é por ela que se
   *  confere quem obriga a empresa. */
  certidaoPermanente?: string;
  representantes: RepresentanteDaEmpresa[];
  /** Quem trata do arrendamento na empresa, e o contacto para a renda: é a quem
   *  se escreve sobre pagamentos, a caução e a saída. */
  contactoNome?: string;
  email?: string;
  telefone?: string;
  /** Se a empresa retém IRS na fonte sobre a renda (art. 101.º do CIRS). Sim por
   *  omissão: uma sociedade tem sempre contabilidade organizada. Conta-se nas
   *  Receitas e nos Relatórios a partir da fase 3 do caderno. */
  retemNaFonte: boolean;
  /** A ligação dos dados, `/empresa/:token`, e as datas dela, "AAAA-MM-DDTHH:MM". */
  token?: string;
  ligacaoFeitaEm?: string;
  abertaEm?: string;
  preenchidaEm?: string;
  criadaEm: string;
};

/* --- Ids e ligações ------------------------------------------------------------- */

const aoAcaso = (quantos: number) => {
  const bytes = new Uint8Array(quantos);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => ALFABETO_DAS_LIGACOES[b % ALFABETO_DAS_LIGACOES.length]).join("");
};

/** `em-` e oito símbolos. A folha fixa um ao abrir, para um "Acrescentar" depois
 *  de uma resposta perdida não a duplicar. */
export const novoIdDaEmpresa = () => `em-${aoAcaso(8)}`;

/** O token da ligação: 24 símbolos, como o dos convites. É a única coisa que
 *  separa os dados da empresa de quem adivinhar a ligação. */
export const novoTokenDaEmpresa = () => aoAcaso(24);

/** O endereço da ficha de uma empresa, na gestão. */
export const fichaDaEmpresa = (id: string) => `/empresas/${id}`;

/** O endereço inteiro da ligação, com a origem, para se copiar e mandar. */
export const enderecoDaEmpresa = (token: string, origem = globalThis.location?.origin ?? "") =>
  `${origem}/empresa/${token}`;

export type EstadoDaLigacaoDaEmpresa = "semLigacao" | "porAbrir" | "aberta" | "preenchida";

export function estadoDaLigacao(e: Pick<Empresa, "token" | "abertaEm" | "preenchidaEm">): EstadoDaLigacaoDaEmpresa {
  if (e.preenchidaEm) return "preenchida";
  if (!e.token) return "semLigacao";
  return e.abertaEm ? "aberta" : "porAbrir";
}

export const ESTADO_DA_LIGACAO: Record<EstadoDaLigacaoDaEmpresa, string> = {
  semLigacao: "Sem ligação",
  porAbrir: "Ligação por abrir",
  aberta: "A preencher",
  preenchida: "Dados confirmados",
};

/* --- O que o contrato precisa ---------------------------------------------------- */

/** O que falta à empresa para o contrato a identificar, por palavras e pela
 *  ordem do formulário: "o NIPC", "a sede". Vazio quando não falta nada. O
 *  documento do representante e a certidão não contam: são opcionais. */
export function emFaltaNaEmpresa(e: Empresa): string[] {
  const vazio = (x: string | undefined) => !x || !x.trim();
  return [
    vazio(e.nipc) && "o NIPC",
    vazio(e.sede) && "a morada da sede",
    vazio(e.codigoPostal) && "o código postal",
    vazio(e.localidade) && "a localidade",
    e.representantes.length === 0 && "quem a representa na assinatura",
    vazio(e.email) && "o email",
    vazio(e.telefone) && "o telefone",
  ].filter((x): x is string => Boolean(x));
}

export const empresaCompleta = (e: Empresa) => emFaltaNaEmpresa(e).length === 0;

/** A sede numa linha: "Rua do Sol, 12, 2830-000 Barreiro". */
export function sedeCompleta(e: Pick<Empresa, "sede" | "codigoPostal" | "localidade">): string | null {
  if (!e.sede) return null;
  const terra = [e.codigoPostal, e.localidade].filter(Boolean).join(" ");
  return terra ? `${e.sede}, ${terra}` : e.sede;
}

/** "Maria Silva, gerente" e "Rui Costa, procurador": os representantes numa frase. */
export function representantesEmFrase(e: Pick<Empresa, "representantes">): string | null {
  if (e.representantes.length === 0) return null;
  const partes = e.representantes.map((r) => `${r.nome}, ${r.qualidade}`);
  return partes.length === 1 ? partes[0] : `${partes.slice(0, -1).join("; ")} e ${partes[partes.length - 1]}`;
}

/** "123 456 789": o NIPC em três grupos, como se lê num documento. */
export function nipcEscrito(nipc: string): string {
  const a = nipc.replace(/\D/g, "");
  return a.length === 9 ? `${a.slice(0, 3)} ${a.slice(3, 6)} ${a.slice(6)}` : nipc;
}

/* --- A escrita ------------------------------------------------------------------ */

/** O que se escreve no formulário: tudo texto, como está nos campos. */
export type RepresentanteEscrito = {
  nome: string;
  qualidade: string;
  documentoTipo: string;
  documentoNumero: string;
  documentoValidade: string;
};

export type EmpresaEscrita = {
  firma: string;
  nipc: string;
  sede: string;
  codigoPostal: string;
  localidade: string;
  certidaoPermanente: string;
  representantes: RepresentanteEscrito[];
  contactoNome: string;
  email: string;
  telefone: string;
};

export const REPRESENTANTE_VAZIO: RepresentanteEscrito = {
  nome: "", qualidade: "", documentoTipo: "", documentoNumero: "", documentoValidade: "",
};

export const EMPRESA_VAZIA: EmpresaEscrita = {
  firma: "", nipc: "", sede: "", codigoPostal: "", localidade: "", certidaoPermanente: "",
  representantes: [], contactoNome: "", email: "", telefone: "",
};

/** No máximo quatro representantes, como a base. */
export const MAXIMO_DE_REPRESENTANTES = 4;

/** As qualidades mais comuns, para a lista do campo. Escreve-se outra à mão. */
export const QUALIDADES = ["gerente", "administrador", "administradora", "procurador", "procuradora"] as const;

export function escritaDaEmpresa(e: Empresa): EmpresaEscrita {
  return {
    firma: e.firma,
    nipc: e.nipc ? nipcEscrito(e.nipc) : "",
    sede: e.sede ?? "",
    codigoPostal: e.codigoPostal ?? "",
    localidade: e.localidade ?? "",
    certidaoPermanente: e.certidaoPermanente ?? "",
    representantes: e.representantes.map((r) => ({
      nome: r.nome,
      qualidade: r.qualidade,
      documentoTipo: r.documento?.tipo ?? "",
      documentoNumero: r.documento?.numero ?? "",
      documentoValidade: r.documento?.validade ?? "",
    })),
    contactoNome: e.contactoNome ?? "",
    email: e.email ?? "",
    telefone: e.telefone ?? "",
  };
}

export type CampoDaEmpresa =
  | "firma" | "nipc" | "sede" | "codigoPostal" | "localidade" | "certidaoPermanente" | "representantes"
  | "contactoNome" | "email" | "telefone";

export type ProblemasDaEmpresa = Partial<Record<CampoDaEmpresa, string>> & {
  /** Os de cada representante, pela ordem: o nome e a qualidade. */
  porRepresentante?: { nome?: string; qualidade?: string }[];
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const so = (texto: string) => texto.replace(/[\s.-]/g, "");

/** O que está mal num NIPC, por palavras, ou `null`. Nove algarismos, com o
 *  algarismo de controlo certo (a conta das Finanças, a mesma do NIF), e de uma
 *  pessoa coletiva: começa por 5, 6, 7, 8 ou 9. Um NIF de uma pessoa (1, 2 ou 3)
 *  é o engano de quem escreve o do gerente. `antes` é o que já estava guardado,
 *  que não se recusa por nada além do formato: os de exemplo são inventados. */
export function problemaDoNipc(nipc: string, antes?: string): string | null {
  const a = so(nipc);
  if (!a) return "Escreva o NIPC da empresa.";
  if (/\D/.test(a)) return "O NIPC só tem algarismos.";
  if (a.length !== 9) return `O NIPC tem nove algarismos, e este tem ${a.length}.`;
  if (antes && a === antes) return null;
  if (!nifValido(a)) return "Este NIPC não é válido: confirme os algarismos na certidão permanente.";
  if (!/^[5-9]/.test(a)) return "Este número é de uma pessoa, e não de uma empresa. Escreva o NIPC da empresa.";
  return null;
}

/** Os erros da escrita, campo a campo, por palavras.
 *
 *  `completa`: o formulário da ligação e a importação de um contrato pedem tudo
 *  o que o contrato escreve; a gestão, ao acrescentar uma empresa, só a firma e
 *  um email para onde mandar a ligação — o resto confere-se se estiver escrito.
 *  `antes` é a empresa como estava guardada, para o NIPC dela não se recusar. */
export function problemasDaEmpresa(
  e: EmpresaEscrita,
  opcoes: { completa: boolean; antes?: Empresa; outras?: readonly Empresa[] } = { completa: false },
): ProblemasDaEmpresa {
  const p: ProblemasDaEmpresa = {};
  const vazio = (x: string) => !x.trim();
  const { completa, antes, outras = [] } = opcoes;

  if (vazio(e.firma)) p.firma = "Escreva a firma da empresa, como está na certidão permanente.";
  else if (e.firma.trim().length > 200) p.firma = "A firma vai até 200 caracteres.";

  if (completa || !vazio(e.nipc)) {
    const n = problemaDoNipc(e.nipc, antes?.nipc);
    if (n) p.nipc = n;
    else if (outras.some((o) => o.id !== antes?.id && o.nipc === so(e.nipc))) {
      p.nipc = "Já há outra empresa com este NIPC. Escolha-a na lista, em vez de a acrescentar outra vez.";
    }
  }

  if (completa && vazio(e.sede)) p.sede = "Escreva a morada da sede.";
  else if (e.sede.trim().length > 300) p.sede = "A morada vai até 300 caracteres.";

  if (completa || !vazio(e.codigoPostal)) {
    if (!/^\d{4}-\d{3}$/.test(e.codigoPostal.trim())) {
      p.codigoPostal = "Escreva-o como 2830-000.";
    }
  }
  if (completa && vazio(e.localidade)) p.localidade = "Escreva a localidade da sede.";

  if (e.certidaoPermanente.trim().length > 40) p.certidaoPermanente = "O código da certidão vai até 40 caracteres.";

  if (completa && e.representantes.length === 0) {
    p.representantes = "Diga quem representa a empresa na assinatura.";
  }
  if (e.representantes.length > MAXIMO_DE_REPRESENTANTES) {
    p.representantes = `No máximo ${MAXIMO_DE_REPRESENTANTES} representantes.`;
  }
  const porRepresentante = e.representantes.map((r) => ({
    nome: vazio(r.nome) ? "Escreva o nome de quem assina." : undefined,
    qualidade: vazio(r.qualidade) ? "Diga em que qualidade assina: gerente, administrador, procurador." : undefined,
  }));
  if (porRepresentante.some((r) => r.nome || r.qualidade)) p.porRepresentante = porRepresentante;

  if (completa && vazio(e.contactoNome)) p.contactoNome = "Diga quem trata do arrendamento na empresa.";

  const email = e.email.trim();
  if (!email) p.email = "Escreva o email para onde vão a ligação e os assuntos da renda.";
  else if (!EMAIL.test(email)) p.email = "Confirme o email: depois do @ vem o domínio, como em nome@empresa.pt.";

  if (completa && vazio(e.telefone)) p.telefone = "Escreva um telefone para a renda.";
  else if (!vazio(e.telefone) && !telemovelValido(e.telefone)) {
    p.telefone = "Um número português tem nove algarismos. Um estrangeiro começa por + e o indicativo do país.";
  }
  return p;
}

/** Se a escrita tem algum problema. */
export const temProblemas = (p: ProblemasDaEmpresa) =>
  Object.entries(p).some(([k, v]) => (k === "porRepresentante" ? Array.isArray(v) && v.length > 0 : Boolean(v)));

/** A escrita passada à forma guardada, sem o que fica por escrever. */
export function lerEmpresaEscrita(e: EmpresaEscrita): Omit<Empresa, "id" | "retemNaFonte" | "criadaEm"> {
  const t = (x: string) => x.trim() || undefined;
  return {
    firma: e.firma.trim(),
    nipc: t(so(e.nipc)),
    sede: t(e.sede),
    codigoPostal: t(e.codigoPostal),
    localidade: t(e.localidade),
    certidaoPermanente: t(e.certidaoPermanente),
    representantes: e.representantes
      .filter((r) => r.nome.trim() || r.qualidade.trim())
      .map((r) => ({
        nome: r.nome.trim(),
        qualidade: r.qualidade.trim(),
        ...(r.documentoNumero.trim()
          ? {
            documento: {
              tipo: r.documentoTipo.trim() || "Cartão de Cidadão",
              numero: r.documentoNumero.trim(),
              ...(r.documentoValidade.trim() ? { validade: r.documentoValidade.trim() } : {}),
            },
          }
          : {}),
      })),
    contactoNome: t(e.contactoNome),
    email: t(e.email),
    telefone: t(e.telefone),
  };
}
