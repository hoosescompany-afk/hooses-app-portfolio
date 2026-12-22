import type { Casa, Unidade } from "../dados/seed";
import { mailto, whatsapp } from "../lib/partilhar";
import { ligacaoDoConvite } from "./rascunhos";
import type { Convite } from "./rascunhos";

/** As palavras com que se manda a cada titular a ligação do convite: o email e
 *  a mensagem do WhatsApp já escritos, e as frases do que a cópia fez. Servem a
 *  ficha do rascunho (o passo "Os dados dos titulares") e o último ecrã do
 *  "Novo contrato" ("Enviar o convite"), que dizem o mesmo à mesma pessoa: um
 *  sítio só, para os dois nunca mandarem textos diferentes. Saíram da ficha a 11
 *  de novembro de 2026, sem mudar uma palavra, quando o "Novo contrato" passou a
 *  acabar no envio do convite (o Bruno: "em nenhuma altura me apareceu um botão
 *  ou ação para enviar o convite"). */

/** De que se fala num email: a unidade e a casa, e mais nada. */
export type OndeSeArrenda = { unidade: Pick<Unidade, "tipo" | "nome">; casa: Pick<Casa, "nome"> };

/** O nome e o email de quem um convite é: os que a pessoa confirmou, ou os
 *  que o gestor escreveu enquanto ela não o fez — a regra da
 *  `LinhaDeRascunho.titulares`. O formulário guarda a cada letra, e um email a
 *  meio de se corrigir ("rita.c") não é para onde mandar a ligação. */
export const nomeDoConvite = (c: Convite) => (c.estado === "preenchido" && c.dados.nome.trim()) || c.nome;
export const emailDoConvite = (c: Convite) => (c.estado === "preenchido" && c.dados.email.trim()) || c.email;
export const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0] ?? nome;

/** "do Quarto 3 (Barreiro T4)", "da casa Moita T2": de que se arrenda, numa
 *  frase de email. */
export const doQueSeArrenda = (l: OndeSeArrenda) =>
  (l.unidade.tipo === "casa" ? `da casa ${l.casa.nome}` : `do ${l.unidade.nome} (${l.casa.nome})`);

/** O email do convite, para o programa de correio de quem carrega
 *  (`mailto:`). `denominacao` é o nome da gestora (`nomeDaGestora`), que
 *  assina. */
export const emailDoConviteDe = (l: OndeSeArrenda, c: Convite, denominacao: string) => mailto(
  [emailDoConvite(c)],
  `Dados para o contrato de arrendamento · ${l.unidade.nome}, ${l.casa.nome}`,
  [
    `Olá ${primeiroNome(nomeDoConvite(c))},`,
    "",
    `Para prepararmos o contrato de arrendamento ${doQueSeArrenda(l)}, precisamos dos seus dados. `
      + "Preencha-os nesta ligação, que é só sua:",
    "",
    ligacaoDoConvite(c.token),
    "",
    "Começa pelas condições — as datas, a mensalidade e a caução. Se parar a meio, continua onde ia "
      + "pela mesma ligação.",
    "",
    "Obrigado,",
    denominacao,
  ].join("\n"),
);

/** A mesma mensagem pelo WhatsApp (`wa.me`), mais curta, que uma conversa não
 *  tem assunto. */
export const whatsappDoConviteDe = (l: OndeSeArrenda, c: Convite, denominacao: string) => whatsapp([
  `Olá ${primeiroNome(nomeDoConvite(c))},`,
  "",
  `Para prepararmos o contrato de arrendamento ${doQueSeArrenda(l)}, precisamos dos seus dados. `
    + "Preencha-os nesta ligação, que é só sua:",
  "",
  ligacaoDoConvite(c.token),
  "",
  denominacao,
].join("\n"));

/** O que "Copiar ligação" fez, quando copiou. */
export const fraseDaLigacaoCopiada = (c: Convite) =>
  `Ligação de ${primeiroNome(nomeDoConvite(c))} copiada. Cole-a na conversa com ${
    primeiroNome(nomeDoConvite(c))}: abre o formulário dos dados.`;

/** E quando o browser recusou a cópia: a ligação fica à vista, para se copiar
 *  à mão, em vez de se fingir que copiou. */
export const FRASE_DA_LIGACAO_POR_COPIAR =
  "Não deu para copiar sozinho. A ligação está por baixo do nome, selecionada: copie-a à mão.";
