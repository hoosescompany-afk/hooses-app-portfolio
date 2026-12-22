/* A moldura dos emails da Hooses: a mesma para todos, desenhada na tela
   "Hooses · Emails do sistema" (14 Out 2026). Muda a etiqueta, o texto, a
   ficha e o botão; o resto é sempre igual.

   Um email não lê o CSS da app, e por isso as cores são as dos tokens
   escritas por extenso, e o desenho é feito de tabelas, com os estilos no
   próprio elemento: é o que o Gmail, o Outlook e o Mail do iPhone entendem
   todos da mesma maneira. A Exo carrega onde o programa de correio a deixa
   (o Mail do iPhone e do Mac); nos outros fica a letra de sistema, com o
   mesmo tamanho e o mesmo peso.

   JavaScript sem dependências, para o servirem as funções do servidor (Deno)
   e os ensaios fora dele (Node). */

/** As cores, todas dos tokens (`src/styles/tokens.css`). */
export const COR = {
  tinta: "#131032", // --o-ink-900: o texto e o botão
  acaoAoPassar: "#4C40B8", // --o-accent: o botão com o rato por cima, como na app (casca.css)
  apoio: "#3D3960", // --o-text-secondary
  terciario: "#6E6A8C", // --o-text-tertiary: rótulos e rodapé
  acento: "#4C40B8", // --o-accent: as ligações
  acentoTexto: "#3B3190", // --o-accent-text
  madeira: "#8A5E33", // --o-lime-700: a única madeira que passa em texto
  perola: "#F2F1FA", // --o-atm-pearl: o fundo
  branco: "#FFFFFF", // --o-white: o cartão, levantado acima do fundo
  brancoDaMarca: "#F9F9FD", // --o-ink-025: a ficha e a letra do botão
  filete: "#E0DEF2", // --o-ink-050
  borda: "#D9D7EA", // --o-ink-100
  filetForte: "#C5C1E6", // --o-ink-150
  lilas: "#DDD9F4", // --o-atm-blush: o lilás institucional
  whatsapp: "#25D366", // o verde do WhatsApp, só no botão que abre o grupo; a letra vai a tinta, que a branca não se lê
  whatsappAoPassar: "#1FBF5B",
  /* As etiquetas de estado, cheias e com o texto a tinta, como as da app
     (`.o-badge--warning` e `.o-badge--danger`, em `components.css`): o branco
     não passa o contraste sobre o âmbar nem sobre o vermelho. */
  aviso: "#E3AC4E", // --o-amber-300
  perigo: "#F2758C", // --o-red-300
};

export const LETRA = "Exo, 'Segoe UI', Helvetica, Arial, sans-serif";

/** Onde a app vive, e o logótipo em PNG: o Gmail não mostra SVG. */
export const APP = "https://app.hooses.com";
export const LOGOTIPO = `${APP}/marca/logotipo-email.png`;
/** O fim de cada email: a app e a política, ou, a quem leu o site noutra língua, o site e a política nessa língua. */
const FIM = {
  pt: [APP, `${APP}/privacidade`, "Política de privacidade"],
  en: ["https://www.hooses.com/en", "https://www.hooses.com/en/privacy", "Privacy policy"],
  es: ["https://www.hooses.com/es", "https://www.hooses.com/es/privacidad", "Política de privacidad"],
  fr: ["https://www.hooses.com/fr", "https://www.hooses.com/fr/confidentialite", "Politique de confidentialité"],
  de: ["https://www.hooses.com/de", "https://www.hooses.com/de/datenschutz", "Datenschutzerklärung"],
};
export const CONTACTO = "info@hooses.com";
/** O símbolo do WhatsApp do botão verde, em PNG pela mesma razão. Vive no site (`site/imagens/whatsapp-email-2.png`).
 *  O espaço até ao texto vai dentro da própria imagem, que o Gmail deita fora as margens negativas e as que vêm com elas. */
export const WHATSAPP_EM_IMAGEM = "https://www.hooses.com/imagens/whatsapp-email-2.png";

/** O texto escrito por alguém nunca passa por HTML. */
export function escapar(texto) {
  return String(texto)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/* Um mês escrito em minúscula, como palavra inteira: "maio" sim, "maior" não. */
const MES_EM_MINUSCULA = new RegExp(
  `(?<!\\p{L})(${["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"].join("|")})(?!\\p{L})`,
  "gu",
);

/** Nos emails, os meses levam maiúscula também a meio de uma frase ("o relatório
 *  de Setembro de 2026"), decidido pelo Bruno a 21 de outubro de 2026, como a
 *  interface os escreve (`comOsMesesEmMaiuscula`, em `src/lib/formato.ts`). A
 *  moldura aplica-a a todo o texto, e não às ligações nem aos nomes dos ficheiros,
 *  que são o que são; o assunto aplica-a quem manda o email. */
export const comOsMesesEmMaiuscula = (texto) =>
  String(texto ?? "").replace(MES_EM_MINUSCULA, (m) => m[0].toUpperCase() + m.slice(1));

/* O texto de um email: com os meses em maiúscula, e escapado. */
const palavras = (texto) => escapar(comOsMesesEmMaiuscula(texto));

/* Um pedaço de texto: uma string, que se escapa, ou `{ html }`, que é das
   nossas mãos (as marcas do Supabase, uma ligação, um negrito). */
const peca = (p) => (p && typeof p === "object" && "html" in p ? p.html : palavras(p ?? ""));
const pecas = (ps) => (Array.isArray(ps) ? ps.map(peca).join("") : peca(ps));

/** Negrito a 600, como a ênfase da app, na cor do parágrafo onde está (a "Nota:"
 *  de uma nota fica na cor da nota, como na tela). */
export const negrito = (texto) => ({ html: `<strong style="font-weight:600;">${palavras(texto)}</strong>` });
/** Uma ligação no acento, que parte onde for preciso. */
export const ligacao = (texto, url) => ({
  html: `<a href="${escapar(url)}" style="color:${COR.acento};text-decoration:underline;word-break:break-all;">${escapar(texto)}</a>`,
});
/** HTML nosso, tal e qual. */
export const cru = (html) => ({ html });

/* O texto corrido leva a classe `texto`, que no telemóvel desce a 15 px. */
const paragrafo = (conteudo, { tamanho = 16, cor = COR.tinta, margem = "0 0 16px", classe = tamanho === 16 ? "texto" : "" } = {}) =>
  `<p${classe ? ` class="${classe}"` : ""} style="margin:${margem};font-family:${LETRA};font-size:${tamanho}px;line-height:1.55;color:${cor};">${conteudo}</p>`;

function ficha(linhas, { montantes = false, margem = 24 } = {}) {
  const corpo = linhas.map((l, i) => {
    const topo = i === 0 ? "" : `border-top:1px solid ${l.total ? COR.filetForte : COR.filete};`;
    const tamanho = l.total ? 17 : 15;
    const classeDoTotal = l.total ? " ficha-total" : "";
    const acima = l.total ? 14 : 12;
    const rotulo = `<td class="ficha-rotulo${classeDoTotal}"${montantes ? "" : ` width="110"`} valign="top" style="${topo}padding:${acima}px 16px 12px 0;font-family:${LETRA};font-size:${tamanho}px;line-height:1.4;color:${l.total ? COR.tinta : montantes ? COR.apoio : COR.terciario};${l.total ? "font-weight:600;" : ""}${montantes ? "" : "width:110px;"}">${peca(l.rotulo)}</td>`;
    const valor = `<td class="ficha-valor${classeDoTotal}" valign="top" align="${montantes ? "right" : "left"}" style="${topo}padding:${acima}px 0 12px;font-family:${LETRA};font-size:${tamanho}px;line-height:1.4;font-weight:600;color:${COR.tinta};text-align:${montantes ? "right" : "left"};${montantes ? "white-space:nowrap;font-variant-numeric:tabular-nums;" : "word-break:break-word;"}">${peca(l.valor)}</td>`;
    return `<tr>${rotulo}${valor}</tr>`;
  }).join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="${montantes ? "ficha ficha--montantes" : "ficha"}" style="margin:0 0 ${margem}px;background:${COR.brancoDaMarca};border:1px solid ${COR.filete};border-radius:10px;border-collapse:separate;">
<tr><td class="ficha-caixa" style="padding:4px 20px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${corpo}</table></td></tr>
</table>`;
}

/* Um botão que aguenta o Outlook: a cor na célula, a ligação por cima. Com o
   rato por cima, a célula e a ligação abrem para o índigo da marca e ganham a
   sombra média, como os botões principais da app (`.botao:hover`, no <style>);
   onde o programa de correio não lê o <style>, fica como está. */
const TRANSICAO = "transition:background-color 120ms cubic-bezier(0.23,1,0.32,1),box-shadow 120ms cubic-bezier(0.23,1,0.32,1);";
/* O símbolo é um enfeite do texto: com as imagens desligadas, o botão diz o mesmo. */
const simboloDoWhatsapp = `<img src="${WHATSAPP_EM_IMAGEM}" width="34" height="26" alt="" style="width:34px;height:26px;border:0;vertical-align:middle;">`;
const botao = (texto, url, verde) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 28px;">
<tr><td class="botao-celula${verde ? " verde" : ""}" bgcolor="${verde ? COR.whatsapp : COR.tinta}" style="background:${verde ? COR.whatsapp : COR.tinta};border-radius:10px;${TRANSICAO}">
<a class="botao${verde ? " verde" : ""}" href="${escapar(url)}" style="display:inline-block;padding:${verde ? "10px 24px" : "15px 24px"};font-family:${LETRA};font-size:16px;font-weight:600;line-height:${verde ? "26px" : "1"};color:${verde ? COR.tinta : COR.brancoDaMarca};background:${verde ? COR.whatsapp : COR.tinta};text-decoration:none;border-radius:10px;${TRANSICAO}">${verde ? simboloDoWhatsapp : ""}${palavras(texto)}</a>
</td></tr>
</table>`;

/* O título de uma parte do corpo ("Passaram a urgentes", nos alertas legais):
   a etiqueta em caixa alta da app (`.o-overline`), a 11, no terciário. */
const seccao = (titulo) =>
  `<p style="margin:0 0 10px;font-family:${LETRA};font-size:11px;font-weight:600;letter-spacing:0.09em;text-transform:uppercase;line-height:1.4;color:${COR.terciario};">${palavras(titulo)}</p>`;

/* Uma etiqueta de estado, sempre com o rótulo, que a cor sozinha não diz nada.
   Sem tom, fica no filete, como uma etiqueta neutra. */
const TONS = { aviso: COR.aviso, perigo: COR.perigo };
const etiquetaDeEstado = (rotulo, tom) =>
  `<span style="display:inline-block;padding:4px 10px;border-radius:10px;background:${TONS[tom] ?? COR.filete};font-family:${LETRA};font-size:12px;font-weight:600;line-height:16px;color:${COR.tinta};white-space:nowrap;">${palavras(rotulo)}</span>`;

/* Uma lista de coisas a tratar, na caixa da ficha, com um filete entre elas:
   cada uma com a etiqueta de estado e a legenda (onde fica), o texto e uma
   ligação. É a lista dos alertas legais (`alertas.js`). */
function itens(lista, { margem = 24 } = {}) {
  const corpo = lista.map((item, i) => {
    const topo = i === 0 ? "" : `border-top:1px solid ${COR.filete};`;
    const cabeca = [
      item.etiqueta ? etiquetaDeEstado(item.etiqueta, item.tom) : "",
      item.legenda
        ? `<span class="apoio" style="font-family:${LETRA};font-size:14px;line-height:24px;color:${COR.apoio};">${palavras(item.legenda)}</span>`
        : "",
    ].filter(Boolean).join("&nbsp;&nbsp;");
    const comLigacao = Boolean(item.url);
    return `<tr><td valign="top" style="${topo}padding:16px 0;font-family:${LETRA};">
${cabeca ? `<p style="margin:0 0 8px;font-family:${LETRA};font-size:14px;line-height:24px;">${cabeca}</p>` : ""}
<p style="margin:0 0 ${comLigacao ? 8 : 0}px;font-family:${LETRA};font-size:15px;line-height:1.5;color:${COR.tinta};">${pecas(item.texto)}</p>
${comLigacao ? `<p class="apoio" style="margin:0;font-family:${LETRA};font-size:14px;line-height:1.4;"><a href="${escapar(item.url)}" style="color:${COR.acento};text-decoration:underline;">${palavras(item.ligacao ?? item.url)}</a></p>` : ""}
</td></tr>`;
  }).join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="itens" style="margin:0 0 ${margem}px;background:${COR.brancoDaMarca};border:1px solid ${COR.filete};border-radius:10px;border-collapse:separate;">
<tr><td class="ficha-caixa" style="padding:0 20px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${corpo}</table></td></tr>
</table>`;
}

/* O anexo dito no corpo, para quem não vê a lista de anexos do programa: o
   azulejo lilás com o documento, como na tela, em PNG (o Gmail não mostra SVG),
   e o que é e o nome do ficheiro ao lado. */
export const ICONE_DO_ANEXO = `${APP}/marca/email-anexo.png`;
const anexo = (titulo, nome) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px;border:1px solid ${COR.borda};border-radius:10px;border-collapse:separate;">
<tr>
<td width="40" valign="middle" style="width:40px;padding:14px 0 14px 16px;"><img src="${ICONE_DO_ANEXO}" width="40" height="40" alt="" style="display:block;border:0;outline:none;width:40px;height:40px;"></td>
<td valign="middle" style="padding:14px 16px 14px 14px;font-family:${LETRA};">
<p style="margin:0 0 2px;font-family:${LETRA};font-size:15px;line-height:1.35;font-weight:600;color:${COR.tinta};">${palavras(titulo)}</p>
<p style="margin:0;font-family:${LETRA};font-size:14px;line-height:1.4;color:${COR.apoio};word-break:break-word;">${escapar(nome)}</p>
</td>
</tr>
</table>`;

/**
 * O email inteiro.
 *
 * - `assunto`, `preVisualizacao`: a linha que a caixa de entrada mostra
 *   depois do assunto; escreve-se escondida no início do corpo.
 * - `etiqueta`, `titulo`, `subtitulo`.
 * - `blocos`: por ordem, `{ p }` (um parágrafo), `{ ficha, montantes? }`,
 *   `{ html, texto }` (um bloco desenhado à parte, com o seu texto simples),
 *   `{ botao, url }`, `{ recurso: url }` (a ligação por extenso),
 *   `{ anexo, nome }` e `{ resumo }` (uma linha de apoio a seguir a uma ficha
 *   de montantes, como o "Face a Agosto:" do relatório). O espaço entre blocos
 *   é o da tela, e depende do que vem a seguir: 28 px antes do botão e depois
 *   dele, 24 antes da ligação por extenso, 20 antes de uma ficha, 16 entre
 *   parágrafos.
 *   E, desde os alertas legais (28 Out 2026), `{ seccao }` (o título de uma
 *   parte do corpo) e `{ itens: [{ etiqueta, tom, legenda, texto, ligacao,
 *   url }] }` (uma lista de coisas a tratar, cada uma com a etiqueta de estado,
 *   no tom "aviso" ou "perigo"); 24 px antes de uma secção, e 28 depois de uma
 *   lista que acaba antes de outra.
 * - `notas`: os parágrafos de apoio, por baixo de um filete.
 * - `assinatura`: só nos emails da organização (`["Obrigado,", "Hooses, Lda."]`).
 * - `rodape`: o porquê e a quem responder.
 * - `logotipo`: o endereço da imagem (por omissão, o da app).
 * - `fundoDoCabecalho`: a cor da faixa do logótipo (por omissão, o branco da
 *   marca).
 */
export function moldura({
  lingua = "pt",
  assunto,
  preVisualizacao = "",
  etiqueta,
  titulo,
  subtitulo,
  blocos = [],
  notas = [],
  assinatura,
  rodape = [],
  logotipo = LOGOTIPO,
  fundoDoCabecalho = COR.brancoDaMarca,
}) {
  /* O espaço por baixo de um parágrafo ou de uma ficha é o que a tela põe antes
     do bloco seguinte; o botão e o anexo trazem o seu por baixo. */
  const tipo = (b) => (b ? ["p", "ficha", "botao", "recurso", "anexo", "resumo", "seccao", "itens", "html"].find((t) => t in b) : undefined);
  const corpo = blocos.map((b, i) => {
    const seguinte = tipo(blocos[i + 1]);
    if ("p" in b) {
      const espaco = { botao: 28, recurso: 24, ficha: 20, itens: 20, seccao: 24 }[seguinte] ?? 16;
      return paragrafo(pecas(b.p), { margem: `0 0 ${espaco}px` });
    }
    if ("ficha" in b) {
      const espaco = seguinte === "botao" ? 28 : seguinte === "resumo" ? 20 : 24;
      return ficha(b.ficha, { montantes: Boolean(b.montantes), margem: espaco });
    }
    if ("seccao" in b) return seccao(b.seccao);
    if ("itens" in b) return itens(b.itens, { margem: seguinte === "botao" || seguinte === "seccao" ? 28 : 24 });
    if ("botao" in b) return botao(b.botao, b.url, b.verde);
    if ("recurso" in b) {
      return paragrafo(
        `Se o botão não abrir, copie para o seu browser, o link seguinte:<br>${ligacao(b.recurso, b.recurso).html}`,
        { tamanho: 14, cor: COR.apoio, margem: "0", classe: "apoio" },
      );
    }
    if ("anexo" in b) return anexo(b.anexo, b.nome);
    /* Um bloco desenhado por quem manda o email (os cenários do relatório da calculadora), com o
       espaço por baixo já dentro dele, e o seu texto simples em `texto`. */
    if ("html" in b) return b.html;
    if ("resumo" in b) {
      return paragrafo(pecas(b.resumo), { tamanho: 15, cor: COR.apoio, margem: `0 0 ${seguinte === "resumo" ? 6 : 24}px`, classe: "" });
    }
    return "";
  }).join("\n");

  const blocoDasNotas = notas.length === 0 ? "" : `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:28px 0 0;">
<tr><td style="border-top:1px solid ${COR.filete};padding:20px 0 0;">
${notas.map((n, i) => paragrafo(pecas(n), { tamanho: 14, cor: COR.apoio, margem: i === notas.length - 1 ? "0" : "0 0 10px", classe: "apoio" })).join("\n")}
</td></tr>
</table>`;

  const blocoDaAssinatura = !assinatura ? "" : paragrafo(
    `${palavras(assinatura[0])}<br><strong style="font-weight:600;">${palavras(assinatura[1])}</strong>`,
    { margem: "24px 0 0" },
  );

  /* A pré-visualização leva espaços invisíveis atrás, para o programa de
     correio não ir buscar o resto do corpo para a linha. */
  const enchimento = "&#8199;&#65279;&#847; ".repeat(60);

  return `<!doctype html>
<html lang="${lingua === "pt" ? "pt-PT" : lingua}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light">
<title>${palavras(assunto)}</title>
<link href="https://fonts.googleapis.com/css2?family=Exo:wght@400;600&amp;display=swap" rel="stylesheet">
<style>
body{margin:0;padding:0;background:${COR.perola};-webkit-text-size-adjust:100%;}
a{color:${COR.acento};}
.botao-celula:hover,.botao:hover{background:${COR.acaoAoPassar} !important;}
.botao-celula.verde:hover,.botao.verde:hover{background:${COR.whatsappAoPassar} !important;}
.botao-celula:hover{box-shadow:0 12px 28px -10px rgba(19,16,50,0.18),0 2px 6px -2px rgba(19,16,50,0.06);}
@media (prefers-reduced-motion:reduce){.botao-celula,.botao{transition:none !important;}}
/* No telemóvel: menos margem à volta, para a linha não partir a cada cinco
   palavras, e a letra um passo abaixo, como o texto de apoio da app (14 no
   computador, 13 no telemóvel). O computador fica como está. */
@media (max-width:600px){
  .envelope{padding:16px 8px 28px !important;}
  .cabecalho{padding:34px 18px !important;}
  .cartao{padding:24px 18px !important;}
  .titulo{font-size:20px !important;}
  .texto{font-size:15px !important;line-height:1.5 !important;}
  .ficha-caixa{padding:2px 14px !important;}
  .ficha .ficha-rotulo{width:96px !important;padding:10px 10px 10px 0 !important;font-size:13px !important;}
  .ficha .ficha-valor{padding:10px 0 !important;font-size:15px !important;}
  .ficha--montantes .ficha-rotulo{width:auto !important;padding:10px 12px 10px 0 !important;font-size:14px !important;}
  .ficha--montantes .ficha-valor{font-size:14px !important;}
  .ficha--montantes .ficha-total{font-size:16px !important;}
  .botao{font-size:15px !important;padding:14px 20px !important;}
  .botao.verde{padding:10px 20px !important;}
  .apoio{font-size:13px !important;}
  .rodape{padding:20px 6px 0 !important;}
}
</style>
</head>
<body style="margin:0;padding:0;background:${COR.perola};">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:${COR.perola};">${palavras(preVisualizacao)}${enchimento}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${COR.perola}" style="background:${COR.perola};">
<tr><td align="center" class="envelope" style="padding:40px 8px 48px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
<tr><td align="left" class="cabecalho" bgcolor="${fundoDoCabecalho}" style="background:${fundoDoCabecalho};border:1px solid ${COR.borda};border-bottom:1px solid ${COR.filete};border-radius:14px 14px 0 0;padding:38px 40px;">
<img src="${escapar(logotipo)}" width="92" height="36" alt="Hooses" style="display:block;border:0;outline:none;width:92px;height:36px;font-family:${LETRA};font-size:22px;font-weight:600;color:${COR.tinta};">
</td></tr>
<tr><td class="cartao" align="left" bgcolor="${COR.branco}" style="background:${COR.branco};border:1px solid ${COR.borda};border-top:0;border-radius:0 0 14px 14px;padding:36px 40px;">
<p style="margin:0 0 10px;font-family:${LETRA};font-size:11px;font-weight:600;letter-spacing:0.09em;text-transform:uppercase;color:${COR.madeira};">${palavras(etiqueta)}</p>
<h1 class="titulo" style="margin:0 0 ${subtitulo ? "4px" : "20px"};font-family:${LETRA};font-size:22px;font-weight:600;line-height:1.25;color:${COR.tinta};">${palavras(titulo)}</h1>
${subtitulo ? paragrafo(palavras(subtitulo), { cor: COR.apoio, margem: "0 0 20px" }) : ""}
${corpo}
${blocoDasNotas}
${blocoDaAssinatura}
</td></tr>
<tr><td align="left" class="rodape" style="padding:24px 4px 0;font-family:${LETRA};font-size:12px;line-height:1.6;color:${COR.terciario};">
${rodape.map((r) => `<p style="margin:0 0 8px;font-family:${LETRA};font-size:12px;line-height:1.6;color:${COR.terciario};">${pecas(r)}</p>`).join("\n")}
<p style="margin:0;font-family:${LETRA};font-size:12px;line-height:1.6;color:${COR.terciario};"><a href="${FIM[lingua][0]}" style="color:${COR.acentoTexto};">${FIM[lingua][0].replace("https://", "")}</a> · <a href="${FIM[lingua][1]}" style="color:${COR.acentoTexto};">${FIM[lingua][2]}</a></p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
`;
}

/** O mesmo email em texto simples, para os programas que não lêem HTML. */
export function texto({ lingua = "pt", titulo, blocos = [], notas = [], assinatura, rodape = [] }) {
  const simples = (ps) => (Array.isArray(ps) ? ps : [ps])
    .map((p) => (p && typeof p === "object" && "html" in p ? p.html.replace(/<br\s*\/?>/g, "\n").replace(/<[^>]+>/g, "") : comOsMesesEmMaiuscula(p)))
    .join("");
  const linhas = [comOsMesesEmMaiuscula(titulo), ""];
  for (const b of blocos) {
    if ("p" in b) linhas.push(simples(b.p), "");
    if ("resumo" in b) linhas.push(simples(b.resumo), "");
    if ("ficha" in b) {
      for (const l of b.ficha) linhas.push(`${simples(l.rotulo)}: ${simples(l.valor)}`);
      linhas.push("");
    }
    if ("botao" in b) linhas.push(`${comOsMesesEmMaiuscula(b.botao)}: ${b.url}`, "");
    if ("anexo" in b) linhas.push(`${comOsMesesEmMaiuscula(b.anexo)}: ${b.nome}`, "");
    if ("html" in b && b.texto) linhas.push(b.texto, "");
    if ("seccao" in b) linhas.push(comOsMesesEmMaiuscula(b.seccao).toUpperCase(), "");
    if ("itens" in b) {
      for (const item of b.itens) {
        const cabeca = [item.etiqueta, item.legenda].filter(Boolean).map(comOsMesesEmMaiuscula).join(" · ");
        if (cabeca) linhas.push(cabeca);
        linhas.push(simples(item.texto));
        if (item.url) linhas.push(`${comOsMesesEmMaiuscula(item.ligacao ?? item.url)}: ${item.url}`);
        linhas.push("");
      }
    }
  }
  for (const n of notas) linhas.push(simples(n), "");
  if (assinatura) linhas.push(comOsMesesEmMaiuscula(assinatura[0]), comOsMesesEmMaiuscula(assinatura[1]), "");
  linhas.push("--", ...rodape.map(simples), FIM[lingua][0].replace("https://", ""));
  return linhas.join("\n");
}
