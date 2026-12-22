/* O email diário dos alertas legais (caderno
   `docs/cadernos/2026-10-28-alertas-legais.md`, decisão 7).

   O pg_cron chama esta função todas as manhãs, pelo pg_net. A função pede à base
   os alertas por mandar hoje (`alertas_legais_por_enviar`: os que nasceram e os
   que passaram a urgentes, por organização, com os membros da gestão que os
   recebem, e nunca a demonstração), escreve um email por organização com a
   moldura da Hooses e os textos de `_shared/emails/alertas.js`, manda-o pelo
   Resend, de no-reply@hooses.com, com as respostas para info@hooses.com, e só
   depois de o Resend o aceitar regista o que mandou
   (`registar_alertas_enviados`). Uma organização sem ninguém a quem mandar não
   regista nada: os alertas dela vão no primeiro dia em que houver.

   Não pede sessão (vai com o verify_jwt desligado, que o pg_cron não a tem), e
   por isso pede uma chave que só a base conhece: nasce no Vault do Supabase
   (migração `alertas_legais_2`), o pg_cron põe-na no cabeçalho `x-hooses-chave`,
   e a função pergunta à base se confere (`chave_dos_alertas_legais_confere`).
   Sem ela, responde 401 e não lê nada. Chamá-la outra vez não repete nada: o que
   já se registou não volta a sair, e duas chamadas ao mesmo tempo levam a mesma
   chave de idempotência ao Resend, que só manda uma.

   As chaves estão nos segredos das funções, e nunca no código: a do Resend
   (RESEND_API_KEY) e a de serviço do Supabase (SUPABASE_SERVICE_ROLE_KEY, com o
   SUPABASE_URL, que o Supabase põe sozinho). Responde só com contagens, sem
   nomes nem endereços. */

import { comOsMesesEmMaiuscula, moldura, texto } from "../_shared/emails/moldura.js";
import { emailDosAlertas, TIPOS_DE_ALERTA } from "../_shared/emails/alertas.js";

const REMETENTE = "Hooses <no-reply@hooses.com>";
const RESPONDER_PARA = "info@hooses.com";

/* O Resend aceita até 100 emails num pedido em lote, e por omissão dois pedidos
   por segundo: entre pedidos espera-se um pouco, e um 429 espera o que ele diz. */
const POR_LOTE = 100;
const ENTRE_PEDIDOS_EM_MS = 600;
const TENTATIVAS = 3;

type Alerta = {
  contrato_id: string;
  tipo: string;
  urgente: boolean;
  novo: boolean;
  prazo: string;
  [campo: string]: unknown;
};
type Organizacao = { organizacao_id: string; organizacao: string; destinatarios: string[]; alertas: Alerta[] };
/* O que a moldura recebe. O Deno infere-o do JavaScript, e mal (`blocos = []`
   dá `never[]`, e o resto deixa de servir): aqui diz-se o que é. */
type Conteudo = { assunto: string; [campo: string]: unknown };
const emHtml = moldura as unknown as (conteudo: Conteudo) => string;
const emTexto = texto as unknown as (conteudo: Conteudo) => string;

const resposta = (corpo: unknown, estado = 200) =>
  new Response(JSON.stringify(corpo), { status: estado, headers: { "Content-Type": "application/json" } });

const esperar = (ms: number) => new Promise((feito) => setTimeout(feito, ms));

/* O dia de Lisboa, que é o da base: entra na chave de idempotência. */
const hojeEmLisboa = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Lisbon" }).format(new Date());

/* Uma impressão curta do que vai num lote, para a chave de idempotência: o
   mesmo dia, a mesma organização e os mesmos emails dão a mesma chave; um email
   que mude (um nome corrigido a meio do dia) dá outra, porque o Resend recusa a
   mesma chave com outro conteúdo. */
async function impressao(partes: unknown): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(partes))));
  return Array.from(bytes.slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
}

/* Quanto se espera por uma resposta: um pedido pendurado gastava o tempo da
   função, e as organizações que vinham a seguir ficavam para o dia seguinte. */
const ESPERA_EM_MS = 15_000;

/* Uma função da base pela API REST, com a chave de serviço. */
async function rpc(base: string, chave: string, nome: string, argumentos: Record<string, unknown>) {
  const pedido = await fetch(`${base}/rest/v1/rpc/${nome}`, {
    method: "POST",
    headers: { apikey: chave, Authorization: `Bearer ${chave}`, "Content-Type": "application/json" },
    body: JSON.stringify(argumentos),
    signal: AbortSignal.timeout(ESPERA_EM_MS),
  });
  const corpo = await pedido.text();
  if (!pedido.ok) throw new Error(`${nome} respondeu ${pedido.status}: ${corpo.slice(0, 300)}`);
  return corpo ? JSON.parse(corpo) : null;
}

/* Um lote de emails pelo Resend: aceite inteiro ou recusado inteiro (a validação
   do lote é estrita por omissão), o que deixa registar a organização só quando
   todos os seus emails saíram. */
async function mandarLote(chave: string, emails: unknown[], idempotencia: string) {
  for (let tentativa = 1; ; tentativa++) {
    let enviado: Response;
    try {
      enviado = await fetch("https://api.resend.com/emails/batch", {
        method: "POST",
        headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/json", "Idempotency-Key": idempotencia },
        body: JSON.stringify(emails),
        signal: AbortSignal.timeout(ESPERA_EM_MS),
      });
    } catch (erro) {
      /* A rede, ou o tempo: tenta-se outra vez com a mesma chave de
         idempotência, que é segura (se o Resend já o tinha aceitado, não repete). */
      if (tentativa < TENTATIVAS) {
        await esperar(1000 * tentativa);
        continue;
      }
      return { ok: false as const, detalhe: `sem resposta: ${erro instanceof Error ? erro.message : erro}` };
    }
    if (enviado.ok) return { ok: true as const };
    const detalhe = (await enviado.text().catch(() => "")).slice(0, 300);
    /* Um 409 `concurrent_idempotent_requests` é o pedido de antes, com a mesma
       chave, ainda a ser tratado (o caso de uma nova tentativa depois de um tempo
       esgotado): espera-se mais e pergunta-se outra vez. O 409
       `invalid_idempotent_request` (outro conteúdo com a mesma chave) é recusa. */
    const ainda = enviado.status === 409 && detalhe.includes("concurrent_idempotent_requests");
    if ((enviado.status === 429 || enviado.status >= 500 || ainda) && tentativa < TENTATIVAS) {
      const pede = Number(enviado.headers.get("retry-after"));
      await esperar(Number.isFinite(pede) && pede > 0 ? Math.min(pede, 10) * 1000 : (ainda ? 2000 : 1000) * tentativa);
      continue;
    }
    return { ok: false as const, detalhe: `${enviado.status} ${detalhe}` };
  }
}

Deno.serve(async (pedido) => {
  if (pedido.method !== "POST" && pedido.method !== "GET") return resposta({ erro: "Só por POST ou GET." }, 405);

  const base = Deno.env.get("SUPABASE_URL");
  const servico = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const chave = Deno.env.get("RESEND_API_KEY");
  if (!base || !servico || !chave) {
    console.error("alertas-legais: falta SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY ou RESEND_API_KEY nos segredos das funções");
    return resposta({ erro: "O envio dos alertas não está configurado." }, 503);
  }

  /* A chave da chamada, que só a base e o pg_cron conhecem. */
  try {
    const confere = await rpc(base, servico, "chave_dos_alertas_legais_confere", {
      chave: pedido.headers.get("x-hooses-chave") ?? "",
    });
    if (confere !== true) return resposta({ erro: "Sem autorização." }, 401);
  } catch (erro) {
    console.error(`alertas-legais: não se conferiu a chave: ${erro instanceof Error ? erro.message : erro}`);
    return resposta({ erro: "Não se conferiu a chamada." }, 502);
  }

  let organizacoes: Organizacao[];
  try {
    organizacoes = (await rpc(base, servico, "alertas_legais_por_enviar", {})) ?? [];
  } catch (erro) {
    console.error(`alertas-legais: não se leram os alertas: ${erro instanceof Error ? erro.message : erro}`);
    return resposta({ erro: "Não se leram os alertas por mandar." }, 502);
  }

  const dia = hojeEmLisboa();
  const contagem = { organizacoes: organizacoes.length, emails: 0, alertas: 0, semDestinatarios: 0, falhas: 0, porRegistar: 0 };

  /* Uma organização: os emails dela e, depois de saírem, o registo. */
  const tratarOrganizacao = async (i: number, org: Organizacao) => {
    const alertas = (org.alertas ?? []).filter((a) => TIPOS_DE_ALERTA.includes(a.tipo));
    const destinatarios = [...new Set((org.destinatarios ?? []).map((e) => String(e).trim()).filter(Boolean))].sort();
    if (alertas.length === 0) return;
    if (destinatarios.length === 0) {
      contagem.semDestinatarios++;
      return;
    }

    /* Um email por destinatário, cada um só com o seu endereço: os membros da
       gestão de uma organização (um gestor, um ou vários proprietários) não têm
       de ficar a saber o endereço uns dos outros, nem responder a todos. */
    const conteudo = emailDosAlertas({ organizacao: org.organizacao, alertas }) as unknown as Conteudo;
    const comum = {
      from: REMETENTE,
      reply_to: RESPONDER_PARA,
      subject: comOsMesesEmMaiuscula(conteudo.assunto).replace(/[\r\n\t]+/g, " "),
      html: emHtml(conteudo),
      text: emTexto(conteudo),
    };

    let saiu = true;
    for (let inicio = 0; inicio < destinatarios.length; inicio += POR_LOTE) {
      const lote = destinatarios.slice(inicio, inicio + POR_LOTE);
      if (i > 0 || inicio > 0) await esperar(ENTRE_PEDIDOS_EM_MS);
      const idempotencia = `alertas-legais/${dia}/${org.organizacao_id}/${await impressao([lote, comum])}`;
      const resultado = await mandarLote(chave, lote.map((para) => ({ ...comum, to: [para] })), idempotencia);
      if (!resultado.ok) {
        console.error(`alertas-legais: o Resend recusou os emails de ${org.organizacao_id}: ${resultado.detalhe}`);
        saiu = false;
        break;
      }
      contagem.emails += lote.length;
    }
    if (!saiu) {
      /* Nada se regista: amanhã, ou numa chamada a seguir, os alertas vão outra
         vez, e os lotes que já tinham saído hoje o Resend não repete. */
      contagem.falhas++;
      return;
    }

    const enviados = alertas.map((a) => ({
      organizacao_id: org.organizacao_id,
      contrato_id: a.contrato_id,
      tipo: a.tipo,
      prazo: a.prazo,
      urgente: Boolean(a.urgente),
    }));
    let registado = false;
    for (let tentativa = 1; tentativa <= TENTATIVAS && !registado; tentativa++) {
      try {
        await rpc(base, servico, "registar_alertas_enviados", { alertas: enviados });
        registado = true;
      } catch (erro) {
        console.error(`alertas-legais: não se registaram os alertas de ${org.organizacao_id} (tentativa ${tentativa}): ${erro instanceof Error ? erro.message : erro}`);
        if (tentativa < TENTATIVAS) await esperar(1000 * tentativa);
      }
    }
    if (registado) contagem.alertas += enviados.length;
    /* O email saiu e o registo não: amanhã os mesmos alertas vão outra vez. */
    else contagem.porRegistar++;
  };

  for (const [i, org] of organizacoes.entries()) {
    /* Uma organização que corre mal não pára as outras. */
    try {
      await tratarOrganizacao(i, org);
    } catch (erro) {
      console.error(`alertas-legais: falhou ${org.organizacao_id}: ${erro instanceof Error ? erro.message : erro}`);
      contagem.falhas++;
    }
  }

  console.log(`alertas-legais: ${JSON.stringify(contagem)}`);
  return resposta(contagem, contagem.falhas > 0 || contagem.porRegistar > 0 ? 502 : 200);
});
