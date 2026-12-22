import type { ConviteDeAcesso, DadosDoAcesso } from "../acesso/loja";
import type { Linha } from "../componentes/Fichas";
import type { LinhaDeInquilino } from "./dados";
import { dia } from "./quartos";

/** As palavras do cartão "Conta na app" da ficha do inquilino: em que ponto
 *  está a conta da pessoa, o convite que a gestão lhe fez e o email que o leva.
 *  Contam-se dos factos — a conta, se está confirmada, o convite e as datas
 *  dele — e nada se guarda; e nada diz "enviado", que a app não sabe se o email
 *  saiu. Funções puras: a ficha só as mostra. */

export type ContaNaApp =
  /** Tem conta ligada, e já confirmou o email: entra na app. */
  | { conta: "criada" }
  /** Criou a conta no fim do formulário da contratação e não confirmou o email,
   *  ou ainda não tem conta. Em qualquer dos dois, a ligação serve. */
  | {
      conta: "porConfirmar" | "porCriar";
      /** O convite que ainda vale, e que se copia ou manda. */
      convite: ConviteDeAcesso | null;
      /** Porque é que o convite que há já não vale. */
      antigo: { convite: ConviteDeAcesso; porque: "caducou" | "outroEmail" } | null;
    };

const normal = (email: string) => email.trim().toLowerCase();

/** Em que ponto está a conta de uma pessoa. `agora` em "AAAA-MM-DDTHH:MM". */
export function contaNaApp(inquilinoId: string, email: string, dados: DadosDoAcesso, agora: string): ContaNaApp {
  const conta = dados.contas.find((c) => c.inquilinoId === inquilinoId);
  if (conta?.confirmada) return { conta: "criada" };
  const estado = conta ? "porConfirmar" : "porCriar";
  const feito = dados.convites.find((c) => c.inquilinoId === inquilinoId);
  /* Um convite já aceite sem conta ligada é de uma conta que se apagou: como se
     não houvesse. */
  if (!feito || feito.aceiteEm) return { conta: estado, convite: null, antigo: null };
  if (feito.email !== normal(email)) return { conta: estado, convite: null, antigo: { convite: feito, porque: "outroEmail" } };
  if (feito.expiraEm <= agora) return { conta: estado, convite: null, antigo: { convite: feito, porque: "caducou" } };
  return { conta: estado, convite: feito, antigo: null };
}

const diaDe = (instante: string) => dia(instante.slice(0, 10));

/** As linhas do cartão: a conta e, quando há, a ligação. */
export function linhasDaConta(c: ContaNaApp): Linha[] {
  if (c.conta === "criada") return [{ rotulo: "Conta", valor: "Criada" }];
  const linhas: Linha[] = [
    { rotulo: "Conta", valor: c.conta === "porConfirmar" ? "Por confirmar o email" : "Ainda não tem" },
  ];
  if (c.convite) {
    linhas.push({ rotulo: "Ligação", valor: `Feita a ${diaDe(c.convite.criadoEm)} · vale até ${diaDe(c.convite.expiraEm)}` });
  } else if (c.antigo) {
    linhas.push({
      rotulo: "Ligação",
      valor: c.antigo.porque === "caducou" ? `Caducou a ${diaDe(c.antigo.convite.expiraEm)}` : "Feita para outro email",
    });
  }
  return linhas;
}

/** A frase de apoio do cartão. */
export function textoDaConta(c: ContaNaApp, email: string): string {
  if (c.conta === "criada") return `Entra na app com ${email}.`;
  if (c.conta === "porConfirmar") {
    return "Criou a conta no fim do formulário do convite e ainda não confirmou o email. Mande-lhe a ligação "
      + "para entrar: confirma o email e escolhe a palavra-passe.";
  }
  return `Mande-lhe a ligação para entrar na app com ${email}. É só desta pessoa, e a conta só fica com a casa `
    + "depois de ela confirmar o email.";
}

/** O email do convite, para o programa de correio da gestão: o assunto e o
 *  texto, com a ligação inteira e até quando vale. */
export function emailDoAcesso(linha: LinhaDeInquilino, convite: ConviteDeAcesso, ligacao: string, gestora: string) {
  const primeiro = linha.inquilino.nome.trim().split(/\s+/)[0] ?? "";
  const casa = linha.casa.nome;
  return {
    assunto: `A app da casa · ${casa}`,
    corpo: [
      `Olá ${primeiro},`,
      "",
      `Já pode entrar na app da casa ${casa}, onde vê o contrato, as rendas e os documentos, e trata do dia a dia `
        + "da casa. Entre por esta ligação, que é só sua:",
      "",
      ligacao,
      "",
      `Vai receber um email da Hooses para confirmar o endereço ${normal(linha.inquilino.email)}; depois escolhe `
        + `a palavra-passe. A ligação vale até ${diaDe(convite.expiraEm)}.`,
      "",
      "Com os melhores cumprimentos,",
      gestora,
    ].join("\n"),
  };
}
