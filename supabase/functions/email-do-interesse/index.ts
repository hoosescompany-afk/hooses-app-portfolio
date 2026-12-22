/* O email que confirma um pedido do formulário de interesse (caderno
   `docs/cadernos/2026-11-18-interessados.md`, decisão 7).

   A página pública `/interesse/:chave` grava o pedido por confirmar
   (`registar_interesse`, que devolve o id dele) e chama esta função com esse id,
   sem esperar pela resposta. A função pede à base o que o email leva
   (`email_do_pedido`, com a chave de serviço: o email, o nome, o token, a origem
   da app e a gestora), e manda-o pelo Resend, de no-reply@hooses.com, com as
   respostas para o email da gestora.

   Responde sempre o mesmo (200, `{ ok: true }`), mande ou não: a base só dá um
   pedido uma vez, na primeira hora, e só quando a gestora tem a denominação e o
   email, e devolve nada para um id que não existe ou que uma defesa do
   formulário recusou (o id falso que `registar_interesse` dá). Quem chama não
   aprende nada, e chamar outra vez não manda outro email.

   Vai com o verify_jwt ligado: a página chama-a com a chave pública da app (a
   "publishable key", nos cabeçalhos `apikey` e `Authorization`), que o
   Supabase aceita à porta, e quem não a traz fica lá. Ensaiado a 25 de
   novembro de 2026 por um pedido verdadeiro com um id que não existe: 200, sem
   email.

   As chaves estão nos segredos das funções, e nunca no código: a do Resend
   (RESEND_API_KEY) e a de serviço do Supabase (SUPABASE_SERVICE_ROLE_KEY, com o
   SUPABASE_URL). Os registos não levam nomes nem endereços. */

import { APP, comOsMesesEmMaiuscula, moldura, texto } from "../_shared/emails/moldura.js";
import { confirmarInteresse } from "../_shared/emails/interesse.js";

const REMETENTE = "Hooses <no-reply@hooses.com>";

/* As origens da app, as mesmas que `registar_interesse` aceita. */
const ORIGENS = ["https://app.hooses.com", "https://hooses-app.vercel.app"];
const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1):[0-9]{2,5}$/;
const origemDaApp = (origem: string | null | undefined) =>
  !!origem && (ORIGENS.includes(origem) || LOCAL.test(origem));

const ID_DO_PEDIDO = /^pc-[a-km-np-z2-9]{10}$/;
const TOKEN = /^[a-km-np-z2-9]{24}$/;

const ESPERA_EM_MS = 15_000;
const TENTATIVAS = 3;

type Conteudo = { assunto: string; [campo: string]: unknown };
const emHtml = moldura as unknown as (conteudo: Conteudo) => string;
const emTexto = texto as unknown as (conteudo: Conteudo) => string;
const comoEmail = confirmarInteresse as unknown as (dados: {
  nome: string;
  url: string;
  gestora: Gestora;
}) => Conteudo;

type Gestora = { marca?: string; denominacao?: string; email?: string; telefone?: string | null };
type DoPedido = { email: string; nome: string; token: string; origem: string; gestora: Gestora | null };

const cabecalhos = (origem: string | null) => ({
  "Access-Control-Allow-Origin": origemDaApp(origem) ? origem! : ORIGENS[0],
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Max-Age": "86400",
  Vary: "Origin",
  "Content-Type": "application/json",
});
const responder = (origem: string | null, estado: number, corpo: unknown) =>
  new Response(JSON.stringify(corpo), { status: estado, headers: cabecalhos(origem) });

const esperar = (ms: number) => new Promise((feito) => setTimeout(feito, ms));

async function emailDoPedido(base: string, chave: string, pedido: string): Promise<DoPedido | null> {
  const resposta = await fetch(`${base}/rest/v1/rpc/email_do_pedido`, {
    method: "POST",
    headers: { apikey: chave, Authorization: `Bearer ${chave}`, "Content-Type": "application/json" },
    body: JSON.stringify({ qual: pedido }),
    signal: AbortSignal.timeout(ESPERA_EM_MS),
  });
  const corpo = await resposta.text();
  if (!resposta.ok) throw new Error(`email_do_pedido respondeu ${resposta.status}: ${corpo.slice(0, 200)}`);
  const lido = corpo ? JSON.parse(corpo) : null;
  return lido && typeof lido === "object" ? (lido as DoPedido) : null;
}

/* Um email pelo Resend, com a chave de idempotência do pedido: tentar outra vez
   depois de uma falha de rede não manda dois. */
async function mandar(chave: string, email: Record<string, unknown>, idempotencia: string) {
  for (let tentativa = 1; ; tentativa++) {
    let enviado: Response;
    try {
      enviado = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/json", "Idempotency-Key": idempotencia },
        body: JSON.stringify(email),
        signal: AbortSignal.timeout(ESPERA_EM_MS),
      });
    } catch (erro) {
      if (tentativa < TENTATIVAS) {
        await esperar(1000 * tentativa);
        continue;
      }
      return { ok: false as const, detalhe: `sem resposta: ${erro instanceof Error ? erro.message : erro}` };
    }
    if (enviado.ok) return { ok: true as const };
    const detalhe = (await enviado.text().catch(() => "")).slice(0, 300);
    const ainda = enviado.status === 409 && detalhe.includes("concurrent_idempotent_requests");
    if ((enviado.status === 429 || enviado.status >= 500 || ainda) && tentativa < TENTATIVAS) {
      await esperar(1000 * tentativa);
      continue;
    }
    return { ok: false as const, detalhe: `${enviado.status}: ${detalhe}` };
  }
}

Deno.serve(async (req) => {
  const origem = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cabecalhos(origem) });
  if (req.method !== "POST") return responder(origem, 405, { erro: "Só por POST." });

  let pedido = "";
  try {
    const corpo = await req.json();
    pedido = typeof corpo?.pedido === "string" ? corpo.pedido : "";
  } catch {
    return responder(origem, 400, { erro: "O pedido não é JSON." });
  }
  /* Um id que não tem a forma da app não chega à base, e a resposta é a mesma. */
  if (!ID_DO_PEDIDO.test(pedido)) return responder(origem, 200, { ok: true });

  const base = Deno.env.get("SUPABASE_URL");
  const chaveDeServico = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const chaveDoResend = Deno.env.get("RESEND_API_KEY");
  if (!base || !chaveDeServico || !chaveDoResend) {
    console.error("email-do-interesse: faltam segredos (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY ou RESEND_API_KEY)");
    return responder(origem, 200, { ok: true });
  }

  let dados: DoPedido | null;
  try {
    dados = await emailDoPedido(base, chaveDeServico, pedido);
  } catch (erro) {
    console.error("email-do-interesse: a base não respondeu", erro instanceof Error ? erro.message : String(erro));
    return responder(origem, 200, { ok: true });
  }
  /* Nada a mandar: um id que não existe, um que já recebeu o email, um com mais
     de uma hora, ou uma gestora sem a denominação ou o email. */
  if (!dados || !dados.gestora || !dados.email || !TOKEN.test(dados.token ?? "")) {
    return responder(origem, 200, { ok: true });
  }

  /* A ligação volta à app de onde se fez o pedido (a base só aceita as da app);
     uma origem que não é dela leva à app no ar. */
  const raiz = origemDaApp(dados.origem) ? dados.origem : APP;
  const url = `${raiz}/interesse/confirmar/${dados.token}`;
  const conteudo = comoEmail({ nome: dados.nome ?? "", url, gestora: dados.gestora });

  const enviado = await mandar(chaveDoResend, {
    from: REMETENTE,
    to: [dados.email],
    subject: comOsMesesEmMaiuscula(conteudo.assunto),
    html: emHtml(conteudo),
    text: emTexto(conteudo),
    ...(dados.gestora.email ? { reply_to: dados.gestora.email } : {}),
  }, `interesse-${pedido}`);
  if (!enviado.ok) console.error("email-do-interesse: o Resend não aceitou o email", enviado.detalhe);
  return responder(origem, 200, { ok: true });
});
