/* Os emails da conta, mandados por nós e não pelo Supabase.

   O Supabase chama esta função (o "Send Email Hook", em Authentication →
   Hooks) sempre que tem um email da conta para mandar: confirmar a conta,
   entrar pela ligação, palavra-passe nova, mudar o e-mail e os avisos de
   segurança. A função escreve-o com a moldura da Hooses e os textos de
   `_shared/emails/conta.js`, e manda-o pelo Resend, de no-reply@hooses.com,
   com as respostas para info@hooses.com. Com o gancho ligado, o Supabase já
   não usa os modelos do painel nem o SMTP.

   Não pede sessão: quem a chama prova que é o Supabase pela assinatura do
   pedido (Standard Webhooks), com o segredo que o painel gera ao criar o
   gancho, guardado nos segredos das funções (SEND_EMAIL_HOOK_SECRET). Sem
   assinatura válida, não manda nada. A chave do Resend também está nos
   segredos (RESEND_API_KEY), e nunca no código. O que decidir — a assinatura
   e que emails mandar — está em `_shared/emails/gancho.js`, que se ensaia
   fora do servidor.

   Se o email não sair, a função responde com erro, e o Supabase diz à app
   que não o conseguiu mandar: ninguém fica à espera de um email que não vai
   chegar. */

import { comOsMesesEmMaiuscula, moldura, texto } from "../_shared/emails/moldura.js";
import { assinadoPeloSupabase, emailsPara } from "../_shared/emails/gancho.js";

const REMETENTE = "Hooses <no-reply@hooses.com>";
const RESPONDER_PARA = "info@hooses.com";

type Email = { para: string; conteudo: Parameters<typeof moldura>[0] };

const resposta = (corpo: unknown, estado = 200) =>
  new Response(JSON.stringify(corpo), { status: estado, headers: { "Content-Type": "application/json" } });

/* O erro no formato que o Supabase lê; a mensagem chega à app. */
const recusa = (estado: number, mensagem: string) =>
  resposta({ error: { http_code: estado, message: mensagem } }, estado);

async function mandar(chave: string, email: Email, idempotencia: string) {
  const enviado = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${chave}`,
      "Content-Type": "application/json",
      /* O Supabase pode repetir o pedido; o Resend não manda o mesmo duas vezes. */
      "Idempotency-Key": idempotencia,
    },
    body: JSON.stringify({
      from: REMETENTE,
      to: [email.para],
      reply_to: RESPONDER_PARA,
      subject: comOsMesesEmMaiuscula(email.conteudo.assunto),
      html: moldura(email.conteudo),
      text: texto(email.conteudo),
    }),
  });
  const corpo = await enviado.json().catch(() => ({}));
  return enviado.ok ? { ok: true as const, id: String(corpo.id ?? "") } : { ok: false as const, detalhe: JSON.stringify(corpo) };
}

Deno.serve(async (pedido) => {
  if (pedido.method !== "POST") return recusa(405, "Só por POST.");

  const segredo = Deno.env.get("SEND_EMAIL_HOOK_SECRET");
  const chave = Deno.env.get("RESEND_API_KEY");
  if (!segredo || !chave) {
    console.error("emails-da-conta: falta SEND_EMAIL_HOOK_SECRET ou RESEND_API_KEY nos segredos das funções");
    return recusa(500, "O envio de e-mails não está configurado.");
  }

  const corpo = await pedido.text();
  if (!(await assinadoPeloSupabase(pedido.headers, corpo, segredo))) return recusa(401, "Pedido sem assinatura válida.");

  let utilizador;
  let dados;
  try {
    ({ user: utilizador, email_data: dados } = JSON.parse(corpo));
    if (!utilizador || !dados?.email_action_type) throw new Error("sem user ou email_data");
  } catch {
    return recusa(400, "O pedido não traz o que se esperava.");
  }

  const emails: Email[] = emailsPara(Deno.env.get("SUPABASE_URL") ?? "", utilizador, dados).filter((e: Email) => e.para);
  if (emails.length === 0) {
    console.warn(`emails-da-conta: nada a mandar para o tipo ${dados.email_action_type}`);
    return resposta({});
  }

  const id = pedido.headers.get("webhook-id") ?? crypto.randomUUID();
  for (const [i, email] of emails.entries()) {
    const resultado = await mandar(chave, email, `${id}-${i}`);
    if (!resultado.ok) {
      console.error(`emails-da-conta: o Resend recusou ${dados.email_action_type}: ${resultado.detalhe}`);
      return recusa(502, "Não foi possível enviar o e-mail. Tente outra vez daqui a pouco.");
    }
    console.log(`emails-da-conta: ${dados.email_action_type} enviado (${resultado.id})`);
  }
  return resposta({});
});
