/* O que a função do gancho (`emails-da-conta`) decide, sem a rede: se o
   pedido vem do Supabase, e que emails mandar para cada pedido. JavaScript sem
   dependências, com o `crypto` que o Deno e o Node têm, para se poder ensaiar
   fora do servidor. */

import * as conta from "./conta.js";

/* Um pedido assinado há mais de cinco minutos não se aceita: seria um pedido
   antigo a ser repetido. */
export const TOLERANCIA_EM_SEGUNDOS = 5 * 60;

function base64ParaBytes(texto) {
  const binario = atob(texto);
  return Uint8Array.from(binario, (c) => c.charCodeAt(0));
}

function bytesParaBase64(bytes) {
  let binario = "";
  for (const b of bytes) binario += String.fromCharCode(b);
  return btoa(binario);
}

/* Comparar sem dizer, pelo tempo que leva, onde as duas diferem. */
function iguais(a, b) {
  if (a.length !== b.length) return false;
  let diferenca = 0;
  for (let i = 0; i < a.length; i++) diferenca |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diferenca === 0;
}

/** A assinatura do Standard Webhooks, em base64: HMAC-SHA256 de
 *  "id.instante.corpo", com o segredo em base64 depois de "v1,whsec_". */
export async function assinatura(segredo, id, instante, corpo) {
  const chave = await crypto.subtle.importKey(
    "raw",
    base64ParaBytes(String(segredo).replace(/^v1,whsec_/, "").replace(/^whsec_/, "")),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const assinada = await crypto.subtle.sign("HMAC", chave, new TextEncoder().encode(`${id}.${instante}.${corpo}`));
  return bytesParaBase64(new Uint8Array(assinada));
}

/**
 * Se o pedido vem do Supabase: os cabeçalhos `webhook-id`,
 * `webhook-timestamp` e `webhook-signature` (várias, separadas por espaços,
 * cada uma "v1,<assinatura>"), a assinatura certa e o instante dentro da
 * tolerância. `cabecalhos` é um `Headers` ou qualquer coisa com `get`.
 */
export async function assinadoPeloSupabase(cabecalhos, corpo, segredo, agora = Math.floor(Date.now() / 1000)) {
  const id = cabecalhos.get("webhook-id");
  const instante = cabecalhos.get("webhook-timestamp");
  const assinaturas = cabecalhos.get("webhook-signature");
  if (!id || !instante || !assinaturas || !segredo) return false;
  if (!/^\d+$/.test(instante) || Math.abs(agora - Number(instante)) > TOLERANCIA_EM_SEGUNDOS) return false;
  const esperada = await assinatura(segredo, id, instante, corpo);
  return assinaturas.split(" ").some((a) => {
    const [versao, valor] = a.split(",");
    return versao === "v1" && typeof valor === "string" && iguais(valor, esperada);
  });
}

/** A ligação que o Supabase escreveria em {{ .ConfirmationURL }}. */
export function ligacaoDeConfirmacao(base, hash, tipo, dados) {
  const regresso = dados.redirect_to || dados.site_url || "https://app.hooses.com";
  return `${String(base).replace(/\/$/, "")}/auth/v1/verify?token=${encodeURIComponent(hash)}&type=${encodeURIComponent(tipo)}&redirect_to=${encodeURIComponent(regresso)}`;
}

function nomeDe(utilizador) {
  const m = utilizador.user_metadata ?? {};
  for (const campo of ["nome", "full_name", "name"]) {
    const valor = m[campo];
    if (typeof valor === "string" && valor.trim()) return valor.trim();
  }
  return "";
}

/* Quem mora numa casa: o convite da contratação marca-o na conta
   (`tipo: "inquilino"`), e o convite para a app volta a /acesso/. */
function eInquilino(utilizador, dados) {
  if (utilizador.user_metadata?.tipo === "inquilino") return true;
  return /\/(convite|acesso)\//.test(dados.redirect_to ?? "");
}

/**
 * O que o Supabase pede, em emails para mandar: `[{ para, conteudo }]`, um,
 * ou dois na mudança de e-mail com a confirmação nos dois endereços. Um tipo
 * que não se conhece não manda nada.
 *
 * `base`: o endereço do projeto (SUPABASE_URL), para as ligações.
 */
export function emailsPara(base, utilizador, dados) {
  const email = utilizador.email ?? "";
  const tipo = dados.email_action_type;
  const hash = dados.token_hash ?? "";
  const ligacao = (h, t) => ligacaoDeConfirmacao(base, h, t, dados);

  switch (tipo) {
    case "signup":
      return [{
        para: email,
        conteudo: conta.confirmarConta({ nome: nomeDe(utilizador), url: ligacao(hash, "signup"), inquilino: eInquilino(utilizador, dados) }),
      }];
    case "magiclink":
      return [{ para: email, conteudo: conta.entrar({ email, url: ligacao(hash, "magiclink") }) }];
    case "invite":
      return [{ para: email, conteudo: conta.entrar({ email, url: ligacao(hash, "invite") }) }];
    case "recovery":
      return [{ para: email, conteudo: conta.palavraPasse({ email, url: ligacao(hash, "recovery") }) }];
    case "email_change": {
      /* Os nomes dos campos estão trocados, pela documentação do Supabase:
         `token_hash_new` vai para o endereço de agora, e `token_hash` para o
         novo. */
      const novo = utilizador.new_email ?? "";
      if (dados.token_hash && dados.token_hash_new) {
        return [
          { para: email, conteudo: conta.emailNovo({ atual: email, novo, url: ligacao(dados.token_hash_new, "email_change") }) },
          { para: novo, conteudo: conta.emailNovo({ atual: email, novo, url: ligacao(dados.token_hash, "email_change") }) },
        ];
      }
      const unico = dados.token_hash || dados.token_hash_new || "";
      return [{
        para: novo || email,
        conteudo: conta.emailNovo({ atual: email, novo, url: ligacao(unico, "email_change"), paraOsDois: false }),
      }];
    }
    case "password_changed_notification":
      return [{ para: email, conteudo: conta.avisoPalavraPasse() }];
    case "email_changed_notification": {
      /* O aviso vai para o endereço de antes: é a ele que interessa saber. */
      const antes = dados.old_email || email;
      return [{ para: antes, conteudo: conta.avisoEmail({ antes, agora: email }) }];
    }
    case "identity_linked_notification":
      return [{ para: email, conteudo: conta.avisoNovaFormaDeEntrar({ fornecedor: dados.provider }) }];
    case "reauthentication":
    case "email":
      return [{ para: email, conteudo: conta.codigo({ codigo: dados.token ?? "" }) }];
    default:
      if (String(tipo).endsWith("_notification")) return [{ para: email, conteudo: conta.avisoDaConta() }];
      return [];
  }
}
