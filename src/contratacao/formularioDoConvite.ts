import type { AlteracaoDosDados, Convite, DadosDoConvite } from "./rascunhos";
import { diaValido } from "./rascunhos";
import { isoLocal } from "../lib/formato";

/** O formulário do convite sem React: os passos, os campos de cada um, e o que
 *  cada campo tem de trazer para o contrato se escrever.
 *
 *  Vive à parte da página por duas razões. As regras provam-se num script, sem
 *  browser — o NIF, a maioridade, onde continua quem volta. E a gestão vai
 *  querer as mesmas: um NIF que o formulário aceita e a ficha do inquilino
 *  recusa, ou ao contrário, eram duas leis para o mesmo número.
 *
 *  **A loja não confere nada disto, e é de propósito** (`dadosEmFalta`, em
 *  `rascunhos.ts`): exige só o que o contrato escreve e o consentimento. O
 *  formato do NIF, a idade, a validade do documento e o contacto de emergência
 *  dizem-se aqui, junto ao campo, a quem está a escrever — que é quem os pode
 *  corrigir. */

/* --- Os passos ----------------------------------------------------------------- */

/** Os passos, pela ordem do caderno de encargos: primeiro o que se vai assinar,
 *  e só depois os dados de quem assina. A confirmação final não é um passo: é
 *  o que o convite passa a mostrar depois de confirmado. */
export type PassoDoConvite = "condicoes" | "pessoa" | "documento" | "emergencia" | "confirmar";

export type DescricaoDoPasso = {
  id: PassoDoConvite;
  /** Curto, para a barra dos passos: cinco colunas num telemóvel são sessenta
   *  e poucos píxeis cada uma. */
  nome: string;
  /** O título do passo, por cima dos campos. */
  titulo: string;
};

export const PASSOS_DO_CONVITE: readonly DescricaoDoPasso[] = [
  { id: "condicoes", nome: "Condições", titulo: "As condições do contrato" },
  { id: "pessoa", nome: "Dados", titulo: "Os seus dados" },
  { id: "documento", nome: "Documento", titulo: "Documento de identificação" },
  { id: "emergencia", nome: "Emergência", titulo: "Contacto de emergência" },
  { id: "confirmar", nome: "Confirmar", titulo: "Rever e confirmar" },
];

export const indiceDoPasso = (passo: PassoDoConvite) => PASSOS_DO_CONVITE.findIndex((p) => p.id === passo);

/* --- Os campos ------------------------------------------------------------------ */

/** Cada coisa que se escreve ou escolhe, pelo caminho dela nos dados. A
 *  fotografia do documento não está aqui: é opcional e não tem erro que se
 *  diga junto dela, a não ser o de não ser imagem, que é da página. */
export type CampoDoConvite =
  | "nome" | "dataNascimento" | "naturalidade" | "estadoCivil" | "nif" | "email" | "telemovel"
  | "documento.tipo" | "documento.numero" | "documento.validade"
  | "emergencia.nome" | "emergencia.relacao" | "emergencia.telemovel"
  | "consentimento";

/** Os campos que o residente de uma empresa não preenche: são do arrendatário. */
export const SO_DO_ARRENDATARIO: readonly CampoDoConvite[] = ["dataNascimento", "naturalidade", "estadoCivil", "nif"];

/** Os campos de cada passo, pela ordem em que aparecem: é por esta ordem que
 *  se procura o primeiro erro, para lhe levar o foco. */
export const CAMPOS_DO_PASSO: Record<PassoDoConvite, readonly CampoDoConvite[]> = {
  condicoes: [],
  pessoa: ["nome", "dataNascimento", "naturalidade", "estadoCivil", "nif", "email", "telemovel"],
  documento: ["documento.tipo", "documento.numero", "documento.validade"],
  emergencia: ["emergencia.nome", "emergencia.relacao", "emergencia.telemovel"],
  confirmar: ["consentimento"],
};

/** O passo de um campo. */
export const passoDoCampo = (campo: CampoDoConvite): PassoDoConvite =>
  (Object.keys(CAMPOS_DO_PASSO) as PassoDoConvite[]).find((p) => CAMPOS_DO_PASSO[p].includes(campo)) ?? "pessoa";

/** Os campos por palavras, com o artigo, para as frases que os juntam: "Falta
 *  corrigir o NIF e o telemóvel." */
export const NOMES_DOS_CAMPOS: Record<CampoDoConvite, string> = {
  nome: "o nome completo",
  dataNascimento: "a data de nascimento",
  naturalidade: "a naturalidade",
  estadoCivil: "o estado civil",
  nif: "o NIF",
  email: "o email",
  telemovel: "o telemóvel",
  "documento.tipo": "o tipo de documento",
  "documento.numero": "o número do documento",
  "documento.validade": "a validade do documento",
  "emergencia.nome": "o nome do contacto de emergência",
  "emergencia.relacao": "a relação com o contacto de emergência",
  "emergencia.telemovel": "o telemóvel do contacto de emergência",
  consentimento: "a autorização para o tratamento dos dados",
};

/** O valor de um campo, como texto. O consentimento é a data em que se deu, ou
 *  nada. */
export function valorDoCampo(d: DadosDoConvite, campo: CampoDoConvite): string {
  switch (campo) {
    case "documento.tipo": return d.documento.tipo;
    case "documento.numero": return d.documento.numero;
    case "documento.validade": return d.documento.validade;
    case "emergencia.nome": return d.emergencia.nome;
    case "emergencia.relacao": return d.emergencia.relacao;
    case "emergencia.telemovel": return d.emergencia.telemovel;
    case "consentimento": return d.consentimentoEm ?? "";
    default: return d[campo];
  }
}

/** O que se manda à loja quando um campo muda. O documento e o contacto de
 *  emergência vão campo a campo, que a loja os junta ao que lá está. */
export function alteracaoDoCampo(
  campo: Exclude<CampoDoConvite, "consentimento" | "documento.tipo">,
  valor: string,
): AlteracaoDosDados {
  switch (campo) {
    case "documento.numero": return { documento: { numero: valor } };
    case "documento.validade": return { documento: { validade: valor } };
    case "emergencia.nome": return { emergencia: { nome: valor } };
    case "emergencia.relacao": return { emergencia: { relacao: valor } };
    case "emergencia.telemovel": return { emergencia: { telemovel: valor } };
    case "nome": return { nome: valor };
    case "dataNascimento": return { dataNascimento: valor };
    case "naturalidade": return { naturalidade: valor };
    case "estadoCivil": return { estadoCivil: valor };
    case "nif": return { nif: valor };
    case "email": return { email: valor };
    case "telemovel": return { telemovel: valor };
  }
}

/* --- As opções ------------------------------------------------------------------ */

/** Os estados civis, no género de quem preenche, como entram no contrato. A
 *  união de facto não está, porque não é estado civil: quem vive nela escolhe
 *  o que tem no registo, e o formulário di-lo junto ao campo.
 *
 *  Sem o regime de bens, ao contrário do do proprietário: no contrato o regime
 *  só pesa do lado de quem dá de arrendamento (é o que decide se o cônjuge
 *  consente), e pedi-lo a quem arrenda era uma pergunta a mais que ninguém lê. */
export const ESTADOS_CIVIS: readonly string[] = [
  "solteira", "solteiro",
  "casada", "casado",
  "divorciada", "divorciado",
  "viúva", "viúvo",
  "separada judicialmente de pessoas e bens", "separado judicialmente de pessoas e bens",
];

/** "solteira" → "Solteira", para uma opção ou uma linha de resumo. O contrato
 *  escreve-o em minúscula, a meio de uma frase. */
export const comMaiuscula = (texto: string) => (texto ? texto[0].toUpperCase() + texto.slice(1) : texto);

/** Os três documentos que o contrato aceita, pela ordem em que mais aparecem. */
export const TIPOS_DE_DOCUMENTO = ["Cartão de Cidadão", "Passaporte", "Título de residência"] as const;

/* --- As regras ------------------------------------------------------------------ */

/** Hoje, "AAAA-MM-DD", no dia de quem está a preencher. */
export const hojeLocal = (agora = new Date()) => isoLocal(agora).slice(0, 10);

/** O mesmo dia `anos` anos antes, e o último do mês quando esse dia não
 *  existe: 29 de fevereiro menos um ano dá 28. Em texto, para se comparar com
 *  outras datas "AAAA-MM-DD" sem passar por fusos. */
export function anosAntes(iso: string, anos: number): string {
  const ano = Number(iso.slice(0, 4)) - anos;
  const mes = Number(iso.slice(5, 7));
  const ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  const dia = Math.min(Number(iso.slice(8, 10)), ultimo);
  return `${String(ano).padStart(4, "0")}-${iso.slice(5, 7)}-${String(dia).padStart(2, "0")}`;
}

/** O dia seguinte, "AAAA-MM-DD". */
export function diaSeguinte(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** A idade mínima para assinar um contrato: a maioridade (CC, art. 130.º). */
export const IDADE_MINIMA = 18;

/** Mais do que isto, é o ano que vem mal escrito — 1889 em vez de 1989. */
const IDADE_MAXIMA = 120;

/** Os algarismos de um número escrito com espaços, pontos ou traços. */
const soAlgarismos = (texto: string) => texto.replace(/[\s.-]/g, "");

/** Se um NIF é válido: nove algarismos, com o último a bater com os outros
 *  oito pela conta das Finanças (módulo 11).
 *
 *  Pesos de 9 a 2 nos oito primeiros; o resto da soma por 11 dá o controlo,
 *  que é 11 menos o resto, ou 0 quando o resto é 0 ou 1. Vale para qualquer
 *  número de contribuinte, pessoa ou empresa: se é de uma pessoa diz-o
 *  `problemaDoNif`. Os NIF do seed falham aqui de propósito. */
export function nifValido(nif: string): boolean {
  const a = soAlgarismos(nif);
  if (!/^\d{9}$/.test(a)) return false;
  let soma = 0;
  for (let i = 0; i < 8; i++) soma += Number(a[i]) * (9 - i);
  const resto = soma % 11;
  const controlo = resto < 2 ? 0 : 11 - resto;
  return controlo === Number(a[8]);
}

/** O que está mal num NIF, por palavras, ou `null`.
 *
 *  Além da conta, confere que é de uma pessoa singular: começa por 1, 2 ou 3,
 *  ou por 45 nos não residentes. Um NIF que comece por 5 é de uma sociedade, e
 *  quem arrenda um quarto é uma pessoa — é o engano de quem copia o número da
 *  empresa onde trabalha. */
export function problemaDoNif(nif: string): string | null {
  const a = soAlgarismos(nif);
  if (!a) return "Escreva o NIF.";
  if (/\D/.test(a)) return "O NIF só tem algarismos.";
  if (a.length !== 9) return `O NIF tem nove algarismos, e este tem ${a.length}.`;
  if (!nifValido(a)) return "Este NIF não é válido: confirme os algarismos no seu cartão ou numa declaração das Finanças.";
  if (!/^(?:[123]|45)/.test(a)) return "Este NIF não é de uma pessoa. Escreva o seu NIF pessoal.";
  return null;
}

/** Um telemóvel aceitável: português, com nove algarismos e com ou sem o
 *  indicativo, ou estrangeiro, com + (ou 00) e o indicativo do país. O fixo
 *  português passa também — o contacto de emergência pode ser a casa de
 *  alguém. É a mesma regra do `telemovelEscrito`, que o arruma ao assinar. */
export function telemovelValido(telemovel: string): boolean {
  const t = telemovel.replace(/[\s.()-]/g, "");
  return /^(?:\+351|00351)?[239]\d{8}$/.test(t) || /^(?:\+|00)(?!351)[1-9]\d{6,14}$/.test(t);
}

/** O telemóvel numa forma só, para comparar e para o `wa.me`: só algarismos,
 *  sem + nem 00, com 351 à frente de um número português de nove algarismos (2,
 *  3 ou 9); `null` quando não se lê. A base repete a regra
 *  (`privado.telemovel_canonico`, caderno dos interessados): 912345678, +351 912
 *  345 678 e 00351912345678 dão 351912345678; 0044 7700 900123 e +44 7700 900123
 *  dão 447700900123. */
export function telemovelCanonico(telemovel: string): string | null {
  const t = telemovel.replace(/[\s.()-]/g, "");
  if (/^(?:\+351|00351)?[239]\d{8}$/.test(t)) return `351${t.slice(-9)}`;
  if (/^(?:\+|00)[1-9]\d{6,14}$/.test(t)) return t.replace(/^(?:\+|00)/, "");
  return null;
}

/** Dois telemóveis são o mesmo, escritos de maneiras diferentes. */
function mesmoTelemovel(a: string, b: string): boolean {
  const ca = telemovelCanonico(a);
  return ca !== null && ca === telemovelCanonico(b);
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Os erros dos dados, campo a campo, por palavras e a dizer o que fazer. Um
 *  campo sem erro não aparece. `hoje` em "AAAA-MM-DD", passado de fora para a
 *  regra se provar num dia qualquer.
 *
 *  Conta tudo, vazio incluído: é a página que decide quando o mostra — depois
 *  de a pessoa sair do campo, ou ao tentar avançar —, para não acusar de erro
 *  quem ainda está a meio de escrever. */
export function errosDoConvite(d: DadosDoConvite, hoje: string, residente = false): Partial<Record<CampoDoConvite, string>> {
  const erros: Partial<Record<CampoDoConvite, string>> = {};
  const vazio = (x: string) => !x.trim();

  /* Só o vazio é erro. Um nome de uma palavra não se recusa: há passaportes
     com um nome só (na Indonésia, em Myanmar, e na Índia com o apelido em
     branco), e quem escreve exatamente o que lá está ficava sem poder
     avançar. A dica do campo já pede o nome como está no documento. */
  if (vazio(d.nome)) erros.nome = "Escreva o seu nome completo.";

  /* O residente que uma empresa indica não é parte do contrato: a data de
     nascimento, a naturalidade, o estado civil e o NIF são do arrendatário, e o
     formulário não os pede (caderno da empresa arrendatária, decisão 4). */
  if (!residente) {
    if (vazio(d.dataNascimento)) erros.dataNascimento = "Escreva a data de nascimento.";
    else if (!diaValido(d.dataNascimento)) erros.dataNascimento = "Esta data não existe. Confirme o dia, o mês e o ano.";
    else if (d.dataNascimento > hoje) erros.dataNascimento = "A data de nascimento não pode ser depois de hoje.";
    else if (d.dataNascimento > anosAntes(hoje, IDADE_MINIMA)) {
      erros.dataNascimento = `O contrato só se pode fazer com quem tem pelo menos ${IDADE_MINIMA} anos.`;
    } else if (d.dataNascimento < anosAntes(hoje, IDADE_MAXIMA)) {
      erros.dataNascimento = "Confirme o ano: esta data dá mais de 120 anos.";
    }
  }

  if (!residente && vazio(d.naturalidade)) erros.naturalidade = "Escreva onde nasceu.";
  if (!residente && vazio(d.estadoCivil)) erros.estadoCivil = "Escolha o estado civil.";

  const nif = residente ? null : problemaDoNif(d.nif);
  if (nif) erros.nif = nif;

  const email = d.email.trim();
  if (!email) erros.email = "Escreva o seu email.";
  else if (!email.includes("@")) erros.email = "Falta o @ no email.";
  else if (!EMAIL.test(email)) erros.email = "Confirme o email: depois do @ vem o domínio, como em nome@exemplo.pt.";

  if (vazio(d.telemovel)) erros.telemovel = "Escreva o número de telemóvel.";
  else if (!telemovelValido(d.telemovel)) {
    erros.telemovel = "Um número português tem nove algarismos. Um estrangeiro começa por + e o indicativo do país.";
  }

  if (!d.documento.tipo) erros["documento.tipo"] = "Escolha o tipo de documento.";
  if (vazio(d.documento.numero)) erros["documento.numero"] = "Escreva o número do documento.";
  if (vazio(d.documento.validade)) erros["documento.validade"] = "Escreva a validade do documento.";
  else if (!diaValido(d.documento.validade)) {
    erros["documento.validade"] = "Esta data não existe. Confirme o dia, o mês e o ano.";
  } else if (d.documento.validade <= hoje) {
    erros["documento.validade"] = "Este documento já não está válido. Use um que esteja dentro da validade.";
  }

  if (vazio(d.emergencia.nome)) erros["emergencia.nome"] = "Escreva o nome de quem contactar.";
  if (vazio(d.emergencia.relacao)) erros["emergencia.relacao"] = "Diga quem é esta pessoa para si.";
  if (vazio(d.emergencia.telemovel)) erros["emergencia.telemovel"] = "Escreva o telemóvel desta pessoa.";
  else if (!telemovelValido(d.emergencia.telemovel)) {
    erros["emergencia.telemovel"] = "Um número português tem nove algarismos. Um estrangeiro começa por + e o indicativo do país.";
  } else if (mesmoTelemovel(d.emergencia.telemovel, d.telemovel)) {
    erros["emergencia.telemovel"] = "Este é o seu número. O contacto de emergência é outra pessoa.";
  }

  if (!d.consentimentoEm) {
    erros.consentimento = "Para confirmar, marque a autorização: sem ela os dados não podem entrar no contrato.";
  }
  return erros;
}

/** Se um passo está feito: nenhum dos seus campos tem erro. */
export const passoCompleto = (passo: PassoDoConvite, erros: Partial<Record<CampoDoConvite, string>>) =>
  CAMPOS_DO_PASSO[passo].every((c) => !erros[c]);

/** Os campos que já trazem alguma coisa escrita. Quem volta à ligação vê logo
 *  os erros do que deixou escrito — já não está a meio de o escrever. O nome e
 *  o email contam só se a pessoa os mudou: os que o gestor escreveu ainda não
 *  são dela. */
export function camposComValor(convite: Pick<Convite, "nome" | "email" | "dados">): CampoDoConvite[] {
  const { dados } = convite;
  return (Object.values(CAMPOS_DO_PASSO).flat() as CampoDoConvite[]).filter((campo) => {
    const valor = valorDoCampo(dados, campo).trim();
    if (!valor) return false;
    if (campo === "nome") return valor !== convite.nome.trim();
    if (campo === "email") return valor.toLowerCase() !== convite.email.trim().toLowerCase();
    return true;
  });
}

/** Onde continua quem volta pela mesma ligação.
 *
 *  Conta-se do que está guardado, e não se guarda à parte: quem ainda não
 *  escreveu nada começa pelas condições; quem já escreveu volta ao primeiro
 *  passo que ficou por acabar, que é onde estava — não se avança com erros —,
 *  ou à confirmação, se não falta nada. */
export function passoParaContinuar(
  convite: Pick<Convite, "nome" | "email" | "dados">,
  hoje: string,
  residente = false,
): PassoDoConvite {
  if (camposComValor(convite).length === 0 && !convite.dados.documento.fotografia) return "condicoes";
  const erros = errosDoConvite(convite.dados, hoje, residente);
  const passos: PassoDoConvite[] = ["pessoa", "documento", "emergencia"];
  return passos.find((p) => !passoCompleto(p, erros)) ?? "confirmar";
}

/** Uma lista em frase: "o NIF", "o NIF e o email", "o NIF, o email e o
 *  telemóvel". */
export function emFrase(partes: readonly string[]): string {
  if (partes.length <= 1) return partes[0] ?? "";
  return `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}`;
}
