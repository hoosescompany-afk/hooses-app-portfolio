/* A leitura de uma factura de consumos pela IA (caderno
   `docs/cadernos/2026-12-08-facturas-lidas-pela-ia.md`).

   A folha "Carregar factura" da Utilização manda o ficheiro escolhido (o PDF, ou a
   fotografia já reduzida no browser), em base64, com a organização em que se está.
   A função confere na base que quem pede é da gestão dessa organização e que ela
   não passou das 200 leituras em 24 horas (`registar_leitura_de_fatura`, com a
   sessão de quem pede), e pede ao Claude o que a factura diz: a morada do local de
   consumo, o que cobre, o período, o fornecedor e o total a pagar. Devolve-o tal
   como veio, em texto, e a folha passa-o pelas regras de sempre.

   Não guarda a factura nem o que leu, e os registos não levam o conteúdo dela.

   Vai com o verify_jwt ligado: a app chama-a com a sessão de quem está na gestão.
   A chave da Anthropic está nos segredos das funções (ANTHROPIC_API_KEY), e nunca
   no código; sem ela, a função diz que a leitura não está ligada, e a folha
   continua à mão. */

import Anthropic from "npm:@anthropic-ai/sdk";

const ORIGENS = ["https://app.hooses.com", "https://hooses-app.vercel.app"];
const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1):[0-9]{2,5}$/;
const origemDaApp = (origem: string | null) => !!origem && (ORIGENS.includes(origem) || LOCAL.test(origem));

const TIPOS = ["application/pdf", "image/jpeg", "image/png", "image/webp"] as const;
type Tipo = (typeof TIPOS)[number];
/* 10 MB de PDF dão uns 13,4 MB em base64; as fotografias chegam reduzidas. */
const MAXIMO_EM_BASE64 = 14 * 1024 * 1024;
const ORGANIZACAO = /^[A-Za-z0-9_-]{1,64}$/;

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

const INSTRUCOES = `És um leitor de facturas de consumos domésticos em Portugal: água, eletricidade e gás.
Recebes uma factura (PDF ou fotografia) e devolves só o que ela diz, sem inventar nada.

- eFatura: true se o documento é uma factura (ou factura-recibo) de água, eletricidade ou gás de um local de consumo; false se não é.
- morada: a morada do local de consumo (instalação), com o código postal e a localidade, como está escrita. Se só houver a morada do titular, usa essa. "" se não houver.
- consumos: o que a factura cobra: "agua", "eletricidade", "gas". Uma factura dual de luz e gás leva os dois. A água inclui o saneamento e os resíduos quando vêm na mesma factura.
- inicio e fim: o primeiro e o último dia do período de faturação (do consumo), em AAAA-MM-DD. Se a factura tiver períodos diferentes por consumo, usa o mais largo. "" se não houver.
- fornecedor: o nome comercial do fornecedor (por exemplo "EDP Comercial", "Galp", "SMAS de Sintra", "EPAL"). "" se não houver.
- valor: o total a pagar desta factura, com IVA, em euros, com ponto decimal e dois decimais (por exemplo "48.37"). Não somes dívidas anteriores nem tires créditos de outras facturas, se a factura os mostrar à parte; usa o total desta factura. "" se não houver.

O que não estiver escrito na factura fica "". Não adivinhes.`;

const ESQUEMA = {
  type: "object",
  properties: {
    eFatura: { type: "boolean" },
    morada: { type: "string" },
    consumos: { type: "array", items: { type: "string", enum: ["agua", "eletricidade", "gas"] } },
    inicio: { type: "string" },
    fim: { type: "string" },
    fornecedor: { type: "string" },
    valor: { type: "string" },
  },
  required: ["eFatura", "morada", "consumos", "inicio", "fim", "fornecedor", "valor"],
  additionalProperties: false,
};

/* Pergunta à base, com a sessão de quem pede, se a leitura pode seguir. Devolve
   null quando pode, ou a frase da recusa. */
async function recusaDaBase(autorizacao: string, organizacao: string): Promise<string | null> {
  const base = Deno.env.get("SUPABASE_URL")!;
  const anonima = Deno.env.get("SUPABASE_ANON_KEY")!;
  const resposta = await fetch(`${base}/rest/v1/rpc/registar_leitura_de_fatura`, {
    method: "POST",
    headers: { apikey: anonima, Authorization: autorizacao, "Content-Type": "application/json" },
    body: JSON.stringify({ organizacao }),
  });
  if (!resposta.ok) return "Não foi possível confirmar a sessão. Volte a entrar e tente outra vez.";
  return (await resposta.json()) as string | null;
}

Deno.serve(async (pedido) => {
  const origem = pedido.headers.get("Origin");
  if (pedido.method === "OPTIONS") return new Response(null, { status: 204, headers: cabecalhos(origem) });
  if (pedido.method !== "POST") return responder(origem, 405, { ok: false, razao: "Pedido sem efeito." });

  const chave = Deno.env.get("ANTHROPIC_API_KEY");
  if (!chave) {
    return responder(origem, 503, {
      ok: false,
      razao: "A leitura das facturas ainda não está ligada. Preencha os campos à mão.",
    });
  }

  let corpo: { organizacao?: unknown; tipo?: unknown; dados?: unknown };
  try {
    corpo = await pedido.json();
  } catch {
    return responder(origem, 400, { ok: false, razao: "O pedido não se lê." });
  }
  const { organizacao, tipo, dados } = corpo;
  if (typeof organizacao !== "string" || !ORGANIZACAO.test(organizacao)
    || typeof tipo !== "string" || !(TIPOS as readonly string[]).includes(tipo)
    || typeof dados !== "string" || dados.length === 0 || dados.length > MAXIMO_EM_BASE64) {
    return responder(origem, 400, { ok: false, razao: "A factura tem de ser um PDF, ou uma fotografia em JPEG, PNG ou WebP, até 10 MB." });
  }

  const recusa = await recusaDaBase(pedido.headers.get("Authorization") ?? "", organizacao);
  if (recusa) return responder(origem, 403, { ok: false, razao: recusa });

  const ficheiro = tipo === "application/pdf"
    ? { type: "document" as const, source: { type: "base64" as const, media_type: "application/pdf" as const, data: dados } }
    : { type: "image" as const, source: { type: "base64" as const, media_type: tipo as Exclude<Tipo, "application/pdf">, data: dados } };

  const cliente = new Anthropic({ apiKey: chave, maxRetries: 2, timeout: 90_000 });
  try {
    const resposta = await cliente.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: INSTRUCOES,
      output_config: { effort: "low", format: { type: "json_schema", schema: ESQUEMA } },
      messages: [{ role: "user", content: [ficheiro, { type: "text", text: "Lê esta factura." }] }],
    // deno-lint-ignore no-explicit-any
    } as any);
    if (resposta.stop_reason === "refusal") {
      return responder(origem, 200, { ok: false, razao: "A IA não leu esta factura. Preencha os campos à mão." });
    }
    const texto = resposta.content.find((b: { type: string }) => b.type === "text") as { text: string } | undefined;
    if (!texto) return responder(origem, 200, { ok: false, razao: "A IA não devolveu nada desta factura. Preencha os campos à mão." });
    const lido = JSON.parse(texto.text);
    return responder(origem, 200, { ok: true, leitura: lido });
  } catch (erro) {
    if (erro instanceof Anthropic.BadRequestError) {
      console.error("ler-fatura: pedido recusado", erro.status);
      return responder(origem, 200, { ok: false, razao: "A IA não conseguiu abrir este ficheiro. Preencha os campos à mão." });
    }
    if (erro instanceof Anthropic.RateLimitError) {
      return responder(origem, 200, { ok: false, razao: "A IA tem muitos pedidos agora. Tente daqui a um minuto, ou preencha os campos à mão." });
    }
    if (erro instanceof Anthropic.APIError) {
      console.error("ler-fatura: erro da API", erro.status);
    } else {
      console.error("ler-fatura: falha", erro instanceof Error ? erro.name : "desconhecida");
    }
    return responder(origem, 200, { ok: false, razao: "A leitura da factura falhou. Tente outra vez, ou preencha os campos à mão." });
  }
});
