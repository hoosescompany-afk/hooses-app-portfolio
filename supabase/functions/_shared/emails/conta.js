/* Os emails da conta: os que o Supabase pede para mandar (confirmar a conta,
   entrar pela ligação, palavra-passe nova, mudar o e-mail) e os avisos de
   segurança. Os textos são os da tela "Hooses · Emails do sistema", revistos
   pelo Bruno a 15 de outubro de 2026, à letra (o Bruno, a 22: "não estão em
   conformidade com o que está no artefacto"). Três exceções, cada uma dita onde
   está: "e-mail" em todos, que a tela escreve ora "email" ora "e-mail"; a
   gralha "Para a ativar a sua conta"; e a "password", que não é português.

   Cada função devolve os campos da moldura (`moldura.js`): o assunto, a
   pré-visualização, a etiqueta, o título, os blocos, as notas e o rodapé. Os
   da conta não assinam: quem os manda é a Hooses, e não uma organização.

   Servem a função que o Supabase chama para mandar os emails
   (`emails-da-conta`) e a de teste (`email-de-teste`), para o teste ser
   exatamente o que sai. */

import { APP, CONTACTO, cru, ligacao, negrito } from "./moldura.js";

const PARA_A_HOOSES = ligacao(CONTACTO, `mailto:${CONTACTO}`);

/* O mesmo rodapé em todos, como o Bruno o escreveu. */
const RODAPE = [
  [
    "Recebeu este e-mail porque foi criada uma conta na Hooses com este endereço. Este é um e-mail automático: para falar connosco, escreva para ",
    PARA_A_HOOSES,
    ".",
  ],
];

const CONTACTE_NOS = ["Para informações adicionais, poderá contactar-nos para ", PARA_A_HOOSES, "."];
const SE_NAO_FOI =
  "Se foi você que solicitou a mudança, não tem de fazer nada. Se não foi, crie já uma palavra-passe nova, por motivos de segurança.";

const ola = (nome) => (nome ? `Olá, ${nome},` : "Olá,");

/**
 * Confirmar a conta, ao criá-la (o "Criar conta" da gestão, o fim do
 * formulário do convite e o convite para a app).
 *
 * `inquilino`: quem mora numa casa (o convite da contratação ou o convite
 * para a app); sem ele, quem gere.
 */
export function confirmarConta({ nome, url, inquilino = false }) {
  const comum = {
    assunto: "Confirme a sua conta na Hooses",
    etiqueta: "A sua conta",
    titulo: "Confirme o seu e-mail.",
    notas: ["Se não criou esta conta, ignore este e-mail: sem a confirmação, a conta não se ativa."],
    rodape: RODAPE,
  };
  if (inquilino) {
    return {
      ...comum,
      preVisualizacao: "Falta confirmar que este e-mail é seu para entrar na app da sua casa.",
      blocos: [
        { p: ola(nome) },
        /* A tela diz "Para a ativar a sua conta", que é gralha. */
        { p: "Para ativar a sua conta na Hooses, confirme que o e-mail é seu." },
        { botao: "Confirmar e-mail", url },
        {
          p: "Com esta conta na aplicação, poderá reservar espaços comuns, gerir as suas rendas, consumos, pagamentos, assim como receber os seus recibos de arrendamento.",
        },
        { recurso: url },
      ],
    };
  }
  return {
    ...comum,
    preVisualizacao: "Falta confirmar que este e-mail é seu para começar a gerir as casas.",
    blocos: [
      { p: ola(nome) },
      { p: ["Criou uma conta na Hooses com este endereço.", cru("<br>"), "Para a ativar, confirme que o e-mail é seu."] },
      { botao: "Confirmar e-mail", url },
      { p: "A ligação abre a app com a sua sessão iniciada." },
      { recurso: url },
    ],
  };
}

/**
 * Entrar pela ligação: quem já tem conta e pede uma ligação (o "Criar conta"
 * ou um convite com um e-mail que já tem conta). A tela não o tinha; segue o
 * da palavra-passe nova.
 */
export function entrar({ email, url }) {
  return {
    assunto: "A sua ligação para entrar na Hooses",
    preVisualizacao: "A ligação deste e-mail vale uma hora e só se usa uma vez.",
    etiqueta: "A sua conta",
    titulo: "Entre na sua conta.",
    blocos: [
      { p: ["Recebemos um pedido para entrar na conta ", negrito(email), "."] },
      { p: "Carregue no botão para entrar na app." },
      { botao: "Entrar na Hooses", url },
      { recurso: url },
    ],
    notas: [
      "Esta ligação só estará disponível durante uma hora e só se usa uma vez.",
      "Se não fez este pedido, ignore este e-mail: sem esta ligação, ninguém entra na sua conta.",
    ],
    rodape: RODAPE,
  };
}

/** A palavra-passe nova, pedida em "Esqueci-me da palavra-passe". */
export function palavraPasse({ email, url }) {
  return {
    assunto: "Crie uma palavra-passe nova na Hooses",
    preVisualizacao: "A ligação deste e-mail vale uma hora e só se usa uma vez.",
    etiqueta: "A sua conta",
    titulo: "Crie uma palavra-passe nova.",
    blocos: [
      { p: ["Recebemos um pedido para criar uma palavra-passe nova para a conta ", negrito(email), "."] },
      { p: "Carregue no botão e defina uma nova." },
      { botao: "Criar palavra-passe nova", url },
      { recurso: url },
    ],
    notas: [
      /* A tela diz "nova password"; "password" não é português. */
      "Esta ligação só estará disponível durante uma hora. Se não a ativar terá de solicitar nova palavra-passe em \"Esqueci-me da palavra-passe\".",
      "Se não fez este pedido, ignore este e-mail: a palavra-passe atual continua em vigor.",
    ],
    rodape: RODAPE,
  };
}

/**
 * Confirmar a mudança de e-mail. Com a mudança segura do Supabase ligada, o
 * mesmo e-mail vai para os dois endereços, cada um com a sua ligação
 * (`paraOsDois`); sem ela, só para o novo, e a nota não fala dos dois.
 */
export function emailNovo({ atual, novo, url, paraOsDois = true }) {
  return {
    assunto: "Confirme o seu e-mail novo na Hooses",
    preVisualizacao: `A conta passa a usar ${novo} quando confirmar.`,
    etiqueta: "A sua conta",
    titulo: "Confirme a mudança de e-mail.",
    blocos: [
      { p: "Recebemos um pedido de mudança de e-mail. Para o mesmo se efetivar, confirme-o no botão." },
      {
        ficha: [
          { rotulo: "Atual", valor: atual },
          { rotulo: "Novo", valor: novo },
        ],
      },
      { botao: "Confirmar e-mail novo", url },
      { recurso: url },
    ],
    notas: [
      paraOsDois
        ? "Este e-mail será enviado para os dois endereços, e a mudança só se concretizará se for confirmada em ambos. Até lá, a conta continua com o e-mail atual."
        : "A mudança só se concretizará quando a confirmar. Até lá, a conta continua com o e-mail atual.",
      "Se não pediu esta mudança, não carregue no botão e crie uma palavra-passe nova: alguém pode ter entrado na sua conta.",
    ],
    rodape: RODAPE,
  };
}

/** Aviso: a palavra-passe mudou. */
export function avisoPalavraPasse() {
  return {
    assunto: "A palavra-passe da sua conta na Hooses mudou",
    preVisualizacao: "Se foi você, não tem de fazer nada.",
    etiqueta: "Segurança da conta",
    titulo: "A palavra-passe mudou.",
    blocos: [
      { p: ["A palavra-passe da conta na Hooses mudou.", cru("<br><br>"), SE_NAO_FOI] },
      { botao: "Criar palavra-passe nova", url: `${APP}/recuperar` },
    ],
    notas: [CONTACTE_NOS],
    rodape: RODAPE,
  };
}

/** Aviso, para o endereço de antes: o e-mail da conta mudou. */
export function avisoEmail({ antes, agora }) {
  return {
    assunto: "O e-mail da sua conta na Hooses mudou",
    preVisualizacao: `A conta passou a usar ${agora}. Se foi você, não tem de fazer nada.`,
    etiqueta: "Segurança da conta",
    titulo: "O e-mail da conta mudou.",
    blocos: [
      { p: ["O e-mail da conta na Hooses mudou.", cru("<br><br>"), SE_NAO_FOI] },
      {
        ficha: [
          { rotulo: "Antes", valor: antes },
          { rotulo: "Agora", valor: agora },
        ],
      },
    ],
    notas: [CONTACTE_NOS],
    rodape: RODAPE,
  };
}

/** Aviso: a conta passou a entrar também com o Google (ou outro serviço). */
export function avisoNovaFormaDeEntrar({ fornecedor }) {
  const google = String(fornecedor ?? "").toLowerCase() === "google";
  return {
    assunto: google ? "A sua conta na Hooses passou a entrar com o Google" : "A sua conta na Hooses tem uma forma nova de entrar",
    preVisualizacao: "Se foi você, não tem de fazer nada.",
    etiqueta: "Segurança da conta",
    titulo: "Nova forma de entrar.",
    blocos: [
      {
        p: google
          ? "A conta na Hooses, além do e-mail e da palavra-passe passou a poder ser acedida com as suas credenciais da Google."
          : "A conta na Hooses, além do e-mail e da palavra-passe passou a poder ser acedida de outra forma.",
      },
      /* "esta ação", e não "a mudança" dos outros avisos (o Bruno, na tela, a 22 de outubro de 2026). */
      { p: "Se foi você que solicitou esta ação, não tem de fazer nada. Se não foi, crie já uma palavra-passe nova, por motivos de segurança." },
    ],
    notas: [CONTACTE_NOS],
    rodape: RODAPE,
  };
}

/** Os outros avisos de segurança, que a app ainda não usa. */
export function avisoDaConta() {
  return {
    assunto: "A sua conta na Hooses mudou",
    preVisualizacao: "Se foi você, não tem de fazer nada.",
    etiqueta: "Segurança da conta",
    titulo: "A sua conta mudou.",
    blocos: [{ p: "Houve uma mudança na segurança da sua conta na Hooses." }, { p: SE_NAO_FOI }],
    notas: [CONTACTE_NOS],
    rodape: RODAPE,
  };
}

/** Um código, para os pedidos que o pedem (a app ainda não os usa). */
export function codigo({ codigo }) {
  return {
    assunto: "O seu código da Hooses",
    preVisualizacao: "O código deste e-mail vale uma hora.",
    etiqueta: "A sua conta",
    titulo: "O seu código.",
    blocos: [{ p: "Escreva este código na app, para confirmar que é você:" }, { ficha: [{ rotulo: "Código", valor: codigo }] }],
    notas: ["Se não fez este pedido, ignore este e-mail."],
    rodape: RODAPE,
  };
}
