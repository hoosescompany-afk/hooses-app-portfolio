/* O email diário dos alertas legais (caderno
   `docs/cadernos/2026-10-28-alertas-legais.md`, decisão 7): um por organização e
   por dia, aos membros da gestão, com os alertas que nasceram hoje e os que
   passaram hoje a urgentes, cada um a levar à ficha do contrato.

   As frases e as etiquetas são as da app (`src/gestao/alertasLegais.ts`), palavra
   por palavra: o que o email diz é o que o Painel e a ficha dizem. Os alertas
   chegam da base (`alertas_legais_por_enviar`), com as datas já escritas como a
   app as escreve ("31 Out 2026", pela `privado.dia`).

   Tudo o que vem da base entra nos blocos como texto, e a moldura escapa-o
   (`moldura.js`). Serve a função `alertas-legais` e a de teste
   (`email-de-teste`), para o teste ser o que sai. */

import { APP, CONTACTO, ligacao } from "./moldura.js";

/** Os quatro tipos que a base conta (`privado.alertas_legais`). */
export const TIPOS_DE_ALERTA = ["decidir", "expirado", "comunicar_renovacao", "comunicar_contrato"];

/** Os nomes juntos como a app os diz (`nomesDosTitulares`, em
 *  `src/gestao/contratos.ts`): "João Pereira", "Rita Cardoso e Nuno Cardoso",
 *  "Ana Lopes, Rui Lopes e Rita Lopes". */
export function nomesDosTitulares(nomes) {
  const limpos = (nomes ?? []).map((n) => String(n ?? "").trim()).filter(Boolean);
  if (limpos.length <= 1) return limpos[0] ?? "";
  return `${limpos.slice(0, -1).join(", ")} e ${limpos[limpos.length - 1]}`;
}

/* "Quarto 2 em Lavradio T3" num quarto, e só "Moita T2" numa casa inteira, como
   as frases da app; e "Quarto 2 · Lavradio T3" na legenda, como o `ondeFica`. */
const onde = (a) => (a.tipo_da_unidade === "casa" ? a.casa : `${a.unidade} em ${a.casa}`);
const legenda = (a) => `${a.unidade} · ${a.casa}`;

/* "contrato de Marta Silva"; sem titulares, que a base não deixa, só "contrato". */
const contratoDe = (a) => {
  const quem = nomesDosTitulares(a.titulares);
  return quem ? `contrato de ${quem}` : "contrato";
};
const comMaiuscula = (texto) => texto.charAt(0).toUpperCase() + texto.slice(1);

/** A frase de um alerta, a da app. Na renovação por aditamento, o termo é o da
 *  própria renovação, que é a nova data de termo que se comunica. */
export function fraseDoAlerta(a) {
  switch (a.tipo) {
    case "decidir":
      return `O ${contratoDe(a)}, ${onde(a)}, termina a ${a.termo_texto}. Decida se renova. Se sim, assine o aditamento de renovação antes desta data.`;
    case "comunicar_renovacao":
      return `Renovação do ${contratoDe(a)} por comunicar à AT. Prazo: ${a.prazo_texto}. Portal das Finanças > Contratos > Comunicar Alteração > nova data de termo ${a.termo_texto}.`;
    case "expirado":
      return `O ${contratoDe(a)} terminou a ${a.termo_texto} e não há renovação registada. Se o inquilino continua na casa, formalize já a renovação ou a saída: sem isso, o contrato pode considerar-se renovado por lei e os recibos ficam bloqueados na AT.`;
    case "comunicar_contrato":
      return `${comMaiuscula(contratoDe(a))}, ${onde(a)}, por comunicar à AT. Prazo: ${a.prazo_texto}. Portal das Finanças > Contratos > Registar Contrato.`;
    default:
      return "";
  }
}

/** A etiqueta de um alerta, a da app, com o tom: "A decidir" e "Por comunicar"
 *  no aviso, "Urgente" e "Crítico" no perigo. */
export function etiquetaDoAlerta(a) {
  if (a.tipo === "expirado") return { etiqueta: "Crítico", tom: "perigo" };
  if (a.tipo === "decidir") return { etiqueta: "A decidir", tom: "aviso" };
  return a.urgente ? { etiqueta: "Urgente", tom: "perigo" } : { etiqueta: "Por comunicar", tom: "aviso" };
}

/* O assunto de um email com um alerta só: o que é, e de quem. */
function assuntoDeUm(a) {
  const de = contratoDe(a);
  switch (a.tipo) {
    case "decidir":
      return `Decidir a renovação: ${de}`;
    case "expirado":
      return `${comMaiuscula(de)} terminou sem decisão`;
    case "comunicar_renovacao":
      return a.urgente ? `Urgente: renovação do ${de} por comunicar à AT` : `Por comunicar à AT: renovação do ${de}`;
    default:
      return a.urgente ? `Urgente: ${de} por comunicar à AT` : `Por comunicar à AT: ${de}`;
  }
}

/* O título de um email com um alerta só. */
const TITULO_DE_UM = {
  decidir: "Decida se renova este contrato.",
  expirado: "Um contrato terminou sem decisão.",
  comunicar_renovacao: "Uma renovação por comunicar à AT.",
  comunicar_contrato: "Um contrato por comunicar à AT.",
};

/* "um alerta legal", "3 alertas legais". */
const alertas = (n) => (n === 1 ? "um alerta legal" : `${n} alertas legais`);

/* O que aconteceu hoje, numa frase: a abertura do email e a pré-visualização. */
function oQueAconteceu(novos, urgentes) {
  const apareceram = novos === 1 ? "apareceu um alerta legal" : `apareceram ${alertas(novos)}`;
  if (urgentes === 0) return `Hoje ${apareceram}.`;
  const passaram = urgentes === 1 ? "passou a urgente" : "passaram a urgentes";
  if (novos === 0) return `Hoje ${urgentes === 1 ? "um alerta legal" : alertas(urgentes)} ${passaram}.`;
  /* "outro": os que passaram a urgentes não são dos que apareceram. */
  return `Hoje ${apareceram}, e ${urgentes === 1 ? "outro" : `outros ${urgentes}`} ${passaram}.`;
}

/* Como se fecha cada alerta na ficha do contrato, só para os tipos que o email
   traz: as acções da ficha (decisão 6 do caderno). */
function comoSeFecham(lista) {
  const decidir = lista.some((a) => a.tipo === "decidir");
  const expirado = lista.some((a) => a.tipo === "expirado");
  const daComunicacao = lista.some((a) => a.tipo === "comunicar_renovacao" || a.tipo === "comunicar_contrato");
  /* Os botões de cada alerta, como a ficha os tem: "Não renovar" antes do
     termo, e "Contrato cessado" depois dele. */
  const daRenovacao = decidir && expirado
    ? "a renovação com \"Registar renovação\", ou com \"Não renovar\" antes do termo e \"Contrato cessado\" depois dele"
    : decidir
      ? "a renovação com \"Registar renovação\" ou \"Não renovar\""
      : expirado
        ? "um contrato expirado com \"Registar renovação\" ou \"Contrato cessado\""
        : "";
  const partes = [
    daRenovacao,
    daComunicacao ? "a comunicação com \"Marcar como comunicado à AT\", depois de a fazer no Portal das Finanças" : "",
  ].filter(Boolean);
  return `${lista.length === 1 ? "O alerta fecha-se" : "Os alertas fecham-se"} na ficha do contrato: ${partes.join(", e ")}.`;
}

const item = (a) => ({
  ...etiquetaDoAlerta(a),
  legenda: legenda(a),
  texto: fraseDoAlerta(a),
  ligacao: "Abrir o contrato",
  url: `${APP}/contratos/${encodeURIComponent(a.contrato_id)}`,
});

/**
 * O email dos alertas de uma organização, nos campos da moldura (`moldura.js`):
 * o assunto, a pré-visualização, a etiqueta, o título, o nome da organização por
 * baixo, os blocos, as notas e o rodapé. Não assina: quem o manda é a Hooses.
 *
 * `alertas`: os de `alertas_legais_por_enviar`, pela ordem da base (o prazo). Os
 * que ainda não tinham ido por email são os novos, mesmo que já nasçam urgentes
 * (um contrato expirado, uma comunicação com o prazo passado); os outros são os
 * que passaram hoje a urgentes. Um tipo que a app não conhece fica de fora.
 */
export function emailDosAlertas({ organizacao, alertas: todos }) {
  const nome = String(organizacao ?? "").trim();
  const lista = (todos ?? []).filter((a) => TIPOS_DE_ALERTA.includes(a.tipo));
  const passaram = lista.filter((a) => !a.novo);
  const novos = lista.filter((a) => a.novo);
  const contratos = new Set(lista.map((a) => a.contrato_id)).size;
  const urgentes = lista.filter((a) => a.urgente).length;
  const umSo = lista.length === 1 ? lista[0] : null;

  const assunto = umSo
    ? assuntoDeUm(umSo)
    : `Alertas legais: ${contratos === 1 ? contratoDe(lista[0]) : `${contratos} contratos`}${urgentes === 0 ? "" : ` · ${urgentes} ${urgentes === 1 ? "urgente" : "urgentes"}`}`;
  const titulo = umSo
    ? TITULO_DE_UM[umSo.tipo]
    : contratos === 1
      ? `Um contrato com ${alertas(lista.length)}.`
      : `Há ${contratos} contratos com alertas legais.`;
  const abertura = oQueAconteceu(novos.length, passaram.length);

  const blocos = [{ p: `${abertura} ${lista.length === 1 ? "Resolve-se" : "Cada um resolve-se"} na ficha do contrato.` }];
  if (passaram.length > 0) blocos.push({ seccao: "Passaram a urgentes" }, { itens: passaram.map(item) });
  if (novos.length > 0) blocos.push({ seccao: "Novos" }, { itens: novos.map(item) });

  return {
    assunto,
    preVisualizacao: umSo ? fraseDoAlerta(umSo) : abertura,
    etiqueta: "Alertas legais",
    titulo,
    subtitulo: nome || undefined,
    blocos,
    notas: [
      comoSeFecham(lista),
      [
        "Este e-mail só diz os alertas que apareceram hoje e os que passaram a urgentes. Os que estão por tratar estão todos no ",
        ligacao("Painel", APP),
        " da app.",
      ],
    ],
    rodape: [
      [
        `Recebeu este e-mail porque faz parte da gestão ${nome ? `da organização ${nome}` : "de uma organização"}, na app da Hooses. É um e-mail automático, que sai nas manhãs em que há alertas legais novos ou que passaram a urgentes: para falar connosco, escreva para `,
        ligacao(CONTACTO, `mailto:${CONTACTO}`),
        ".",
      ],
    ],
  };
}
