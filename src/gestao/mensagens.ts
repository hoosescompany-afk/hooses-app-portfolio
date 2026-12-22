/* A caixa de entrada da gestão: as conversas dos residentes com a gestão, como a
   página Mensagens as lista, as filtra e as escreve, e como o Painel e o sino as
   contam. Caderno: `docs/cadernos/2026-10-15-caixa-de-entrada.md`, aprovado a 27
   de outubro de 2026.

   Funções puras. Lêem as mensagens que a sessão pode ler (`residente/conversa.ts`),
   as marcas "Não precisa de resposta" (`mensagens/tratadas.ts`) e a vista da
   gestão, e não guardam nada: o estado de uma conversa conta-se das mensagens.

   **Que conversas entram**: as que têm a gestão numa das pontas (à parte, de um
   residente para a gestão ou da gestão para ele) e o grupo de cada casa arrendada
   inteira, que é a conversa dos titulares com a gestão. O grupo de uma casa por
   quartos é de quem lá mora e fica de fora (pergunta 2 do caderno). As conversas
   entre residentes nunca entram: fora da demonstração a base nem as dá à gestão;
   na demonstração dá, para o "Ver a app como", e é este filtro que as deixa de
   fora, também da pesquisa. */

import type { Casa, Inquilino, Mensagem, TipoDeAnexo } from "../dados/seed";
import { AUTOR_GESTAO, chegouAVigorar, fimEfectivo } from "../dados/seed";
import type { LinhaDeContrato, VistaDaGestao } from "./dados";
import type { Etiqueta } from "./quartos";
import { dia } from "./quartos";
import { nomesDosTitulares } from "./contratos";
import type { ConversaTratada } from "../mensagens/tratadas";
import { contagem, data, hora } from "../lib/formato";
import { contratoDoResidente } from "../residente/contratoDoResidente";

export type EstadoDaConversa = "porResponder" | "respondida" | "tratada";

/** Uma conversa com a gestão: uma casa e uma pessoa, ou só a casa no grupo de
 *  uma casa arrendada inteira. */
export type Conversa = {
  /** "c1:i3", ou "c4:grupo". É o que vai no endereço (`fichaDaConversa`). */
  chave: string;
  casa: Casa;
  /** A pessoa, numa conversa à parte. No grupo, nada. */
  pessoa?: Inquilino;
  /** Quem a conversa tem do lado de lá: a pessoa, ou os titulares do contrato
   *  da casa inteira (o de hoje, ou o último). */
  titulares: Inquilino[];
  /** O contrato da pessoa nesta casa, ou o da casa inteira: o de hoje, o
   *  seguinte ou o último (`maisRecente`). É dele que saem a unidade e a
   *  situação. */
  contrato?: LinhaDeContrato;
  /** As mensagens, pela ordem em que a base as dá. */
  mensagens: Mensagem[];
  ultima: Mensagem;
  estado: EstadoDaConversa;
  /** Numa conversa por responder, a primeira mensagem do residente que ficou
   *  sem resposta: quem escreveu três vezes em dois dias espera há dois dias. */
  esperaDesde?: string;
  /** A última mensagem do residente, a que "Não precisa de resposta" marca. */
  ultimaDoResidente?: Mensagem;
  /** Quem escreveu do lado de lá, também quem já não é titular: no grupo de uma
   *  casa inteira, os titulares de um contrato que acabou. É deles o nome na
   *  previsão e na pesquisa. */
  autores: Inquilino[];
};

const GRUPO = "grupo";

export const chaveDaConversa = (casaId: string, inquilinoId?: string) => `${casaId}:${inquilinoId ?? GRUPO}`;

/** O endereço de uma conversa: as Mensagens, com a ficha dela aberta por cima.
 *  É por aqui que o Painel e o sino levam a uma conversa. */
export const fichaDaConversa = (chave: string) => `/mensagens?conversa=${encodeURIComponent(chave)}`;

/** De que conversa é uma mensagem, ou `null` quando não entra na caixa. */
function chaveDaMensagem(m: Mensagem, casa: Casa): string | null {
  if (m.para) {
    if (m.para === AUTOR_GESTAO) return chaveDaConversa(m.casaId, m.autorId);
    if (m.autorId === AUTOR_GESTAO) return chaveDaConversa(m.casaId, m.para);
    return null;
  }
  return casa.regime === "inteira" ? chaveDaConversa(m.casaId) : null;
}

/** A voz com que uma mensagem da gestão se lê: a que se fixou ao escrevê-la, ou,
 *  nas que não a guardaram, a de hoje. */
export const vozDe = (m: Pick<Mensagem, "voz">, vozDeHoje: string) => m.voz ?? vozDeHoje;

/** As conversas das casas que se gerem, pela ordem da caixa (`pelaEspera`).
 *  `marcas` são as em vigor. */
export function conversasDaGestao(
  vista: Pick<VistaDaGestao, "casas" | "contratos" | "inquilinos">,
  mensagens: readonly Mensagem[],
  marcas: readonly ConversaTratada[],
): Conversa[] {
  const casas = new Map(vista.casas.map((c) => [c.id, c]));
  const porChave = new Map<string, Mensagem[]>();
  for (const m of mensagens) {
    const casa = casas.get(m.casaId);
    if (!casa) continue;
    const chave = chaveDaMensagem(m, casa);
    if (!chave) continue;
    const lista = porChave.get(chave);
    if (lista) lista.push(m);
    else porChave.set(chave, [m]);
  }

  const pessoas = new Map(vista.inquilinos.map((l) => [l.inquilino.id, l.inquilino]));
  const conversas: Conversa[] = [];
  for (const [chave, lista] of porChave) {
    const [casaId, quem] = chave.split(":");
    const casa = casas.get(casaId)!;
    const pessoa = quem === GRUPO ? undefined : pessoas.get(quem);
    /* Uma pessoa que já não existe (uma importação desfeita leva quem só ela
       trazia) não tem com quem conversar. */
    if (quem !== GRUPO && !pessoa) continue;
    const contrato = maisRecente(vista.contratos.filter((l) => l.casa.id === casaId
      && (!pessoa || l.titulares.some((t) => t.id === pessoa.id))));
    const titulares = pessoa ? [pessoa] : contrato?.titulares ?? [];
    const marca = marcas.find((x) => x.casaId === casaId && (x.inquilinoId ?? GRUPO) === quem);
    const autores = [...new Set(lista.map((m) => m.autorId))]
      .filter((id) => id !== AUTOR_GESTAO)
      .flatMap((id) => pessoas.get(id) ?? []);
    conversas.push({ chave, casa, pessoa, titulares, contrato, mensagens: lista, autores, ...estadoDe(lista, marca) });
  }
  return conversas.sort(pelaEspera);
}

/** O contrato que diz onde a pessoa está nesta casa, ou quem tem a casa inteira:
 *  o que vale hoje (com dois, numa mudança de quarto, o que começou depois); sem
 *  nenhum, o primeiro que vem a seguir; e, não havendo, o último que acabou, dos
 *  que chegaram a começar. Pelo início só, uma renovação assinada passava à frente
 *  do contrato de hoje, e a ficha dizia que ninguém morava na casa. */
function maisRecente(linhas: readonly LinhaDeContrato[]): LinhaDeContrato | undefined {
  const pelo = (de: (l: LinhaDeContrato) => string, sentido: 1 | -1) =>
    (a: LinhaDeContrato, b: LinhaDeContrato) => sentido * de(a).localeCompare(de(b));
  const inicio = (l: LinhaDeContrato) => l.contrato.inicio;
  const vivos = linhas.filter((l) => l.situacao === "emVigor").sort(pelo(inicio, -1));
  if (vivos.length > 0) return vivos[0];
  const aVir = linhas.filter((l) => l.situacao === "porComecar").sort(pelo(inicio, 1));
  if (aVir.length > 0) return aVir[0];
  const acabados = linhas.filter((l) => l.situacao === "terminado");
  const comecaram = acabados.filter((l) => chegouAVigorar(l.contrato));
  return (comecaram.length > 0 ? comecaram : acabados).sort(pelo((l) => fimEfectivo(l.contrato), -1))[0];
}

/** O estado de uma conversa, contado das mensagens e da marca. */
function estadoDe(
  lista: readonly Mensagem[],
  marca: ConversaTratada | undefined,
): Pick<Conversa, "ultima" | "estado" | "esperaDesde" | "ultimaDoResidente"> {
  const ultima = lista[lista.length - 1];
  const doResidente = lista.filter((m) => m.autorId !== AUTOR_GESTAO);
  const ultimaDoResidente = doResidente[doResidente.length - 1];
  if (ultima.autorId === AUTOR_GESTAO) return { ultima, estado: "respondida", ultimaDoResidente };
  if (marca && marca.ateMensagem === ultima.id) return { ultima, estado: "tratada", ultimaDoResidente };
  /* A espera conta-se da primeira mensagem do residente depois da última
     resposta, ou da última que a marca cobriu. */
  let desde = -1;
  lista.forEach((m, i) => { if (m.autorId === AUTOR_GESTAO || m.id === marca?.ateMensagem) desde = i; });
  return { ultima, estado: "porResponder", esperaDesde: lista[desde + 1].enviada, ultimaDoResidente };
}

/** As por responder primeiro, a que espera há mais tempo à cabeça; depois as
 *  outras, pela última mensagem, a mais recente primeiro. As respondidas e as
 *  tratadas não se escondem, porque uma conversa volta a abrir-se. */
export function pelaEspera(a: Conversa, b: Conversa): number {
  const x = a.estado === "porResponder";
  const y = b.estado === "porResponder";
  if (x !== y) return x ? -1 : 1;
  if (x) return a.esperaDesde!.localeCompare(b.esperaDesde!) || a.chave.localeCompare(b.chave);
  return b.ultima.enviada.localeCompare(a.ultima.enviada) || a.chave.localeCompare(b.chave);
}

/** A seguinte por responder depois da que está aberta, pela ordem da lista que se
 *  vê (a da caixa, ou a da tabela ordenada), e de volta ao princípio no fim. É o
 *  caminho da triagem: responder, abrir a seguinte, responder. Para a frente, e
 *  não a primeira da lista: com duas por responder e nenhuma respondida, a
 *  primeira levava à segunda e a segunda outra vez à primeira.
 *
 *  `lista` são todas as conversas, pela ordem da lista, para a aberta ter lugar
 *  mesmo quando o filtro já a tirou (respondida, com "Por responder" escolhido);
 *  `entra` diz as que a lista mostra. */
export function seguintePorResponder(
  lista: readonly Conversa[],
  aberta: string,
  entra: (c: Conversa) => boolean = () => true,
): Conversa | null {
  const aqui = lista.findIndex((c) => c.chave === aberta);
  for (let passo = 1; passo <= lista.length; passo++) {
    const c = lista[(aqui + passo + lista.length) % lista.length];
    if (c.chave !== aberta && c.estado === "porResponder" && entra(c)) return c;
  }
  return null;
}

/* --- O tempo ------------------------------------------------------------------ */

const HORA_EM_MS = 3_600_000;

/** Horas inteiras entre dois instantes "AAAA-MM-DDTHH:MM". */
const horasEntre = (de: string, ate: string) => Math.floor((new Date(ate).getTime() - new Date(de).getTime()) / HORA_EM_MS);

/** Se a conversa espera há mais de um dia: é o que a leva ao "A completar". */
export const esperaMaisDeUmDia = (c: Conversa, agora: string) =>
  c.estado === "porResponder" && horasEntre(c.esperaDesde!, agora) >= 24;

/** Há quanto tempo: "há menos de uma hora", "há 5 horas", "há 2 dias". */
export function haQuantoTempo(desde: string, agora: string): string {
  const horas = Math.max(0, horasEntre(desde, agora));
  if (horas < 1) return "há menos de uma hora";
  if (horas < 24) return `há ${contagem(horas, "hora", "horas")}`;
  return `há ${contagem(Math.floor(horas / 24), "dia", "dias")}`;
}

/** A legenda de valor de um cartão: há quanto espera, numa por responder; senão,
 *  quando foi a última mensagem, à hora se foi hoje. */
export function quandoDaConversa(c: Conversa, agora: string): string {
  if (c.estado === "porResponder") return haQuantoTempo(c.esperaDesde!, agora);
  return c.ultima.enviada.slice(0, 10) === agora.slice(0, 10) ? hora(c.ultima.enviada) : data(c.ultima.enviada);
}

/* --- As palavras -------------------------------------------------------------- */

export const ESTADOS_DA_CONVERSA: Record<EstadoDaConversa, Etiqueta> = {
  porResponder: { nome: "Por responder", classe: "o-badge o-badge--warning" },
  respondida: { nome: "Respondida", classe: "o-badge o-badge--success" },
  tratada: { nome: "Tratada", classe: "o-badge" },
};

/** Quem: "João Pereira", ou, no grupo de uma casa inteira, os titulares,
 *  "Rita Matos e Nuno Matos". */
export const quemDaConversa = (c: Pick<Conversa, "titulares">) => nomesDosTitulares(c.titulares) || "Grupo da casa";

/** O primeiro nome, para as frases ("João"), ou nada no grupo. Sem artigo: "o
 *  João" ou "a Marta" adivinhava o género pelo nome, e a app não o adivinha (ver o
 *  `tratamento` da gestão, em `dados/seed.ts`). */
export const nomeProprio = (c: Pick<Conversa, "pessoa">) => c.pessoa?.nome.split(" ")[0] ?? null;

/** A situação de quem já não mora lá, ou ainda não entrou, com as palavras das
 *  fichas: "saiu a 31 Ago 2026", "entra a 1 Nov 2026", "sai a 31 Jan 2027",
 *  "não chegou a começar". Nada a quem mora lá sem saída marcada. */
export function situacaoDaConversa(c: Pick<Conversa, "contrato">): string | null {
  const l = c.contrato;
  if (!l) return null;
  if (l.situacao === "porComecar") return `entra a ${dia(l.contrato.inicio)}`;
  if (l.situacao === "terminado") {
    return chegouAVigorar(l.contrato) ? `saiu a ${dia(fimEfectivo(l.contrato))}` : "não chegou a começar";
  }
  return l.contrato.terminaEm ? `sai a ${dia(fimEfectivo(l.contrato))}` : null;
}

/** Onde, numa linha: "Quarto 3 · Barreiro T4", "Grupo da casa · Moita T2", e a
 *  situação no mesmo texto, porque cada item tem um só estado. */
export function ondeDaConversa(c: Pick<Conversa, "casa" | "pessoa" | "contrato">): string {
  const onde = !c.pessoa
    ? `Grupo da casa · ${c.casa.nome}`
    : c.contrato?.unidade.tipo === "quarto" ? `${c.contrato.unidade.nome} · ${c.casa.nome}` : c.casa.nome;
  const situacao = situacaoDaConversa(c);
  return situacao ? `${onde} · ${situacao}` : onde;
}

const DO_ANEXO: Record<TipoDeAnexo, string> = {
  imagem: "Uma imagem", video: "Um vídeo", audio: "Um áudio", documento: "Um documento",
};

/** Até onde vai a previsão: a linha corta-se no ecrã, e uma mensagem de 4 000
 *  caracteres não precisa de ir inteira para a página em cada cartão. */
const TAMANHO_DA_PREVISAO = 160;

/** A última mensagem numa linha, como texto de apoio: a da gestão leva à frente
 *  a voz; sem texto, diz o que se anexou. */
export function previsaoDaUltima(
  c: Pick<Conversa, "ultima" | "titulares" | "pessoa"> & Partial<Pick<Conversa, "autores">>,
  vozDeHoje: string,
): string {
  const m = c.ultima;
  const inteiro = m.texto?.replace(/\s+/g, " ").trim() ?? "";
  /* Pelo que se vê como uma letra, e não por unidades de UTF-16: um emoji ou
     uma bandeira no corte não ficam partidos ao meio. Sem o `Intl.Segmenter`,
     por pontos de código. */
  const letras = typeof Intl.Segmenter === "function"
    ? [...new Intl.Segmenter("pt", { granularity: "grapheme" }).segment(inteiro)].map((x) => x.segment)
    : [...inteiro];
  const cortado = letras.length > TAMANHO_DA_PREVISAO ? `${letras.slice(0, TAMANHO_DA_PREVISAO).join("").trimEnd()}…` : inteiro;
  const texto = cortado || (m.anexos?.[0] ? DO_ANEXO[m.anexos[0].tipo] : "");
  if (m.autorId === AUTOR_GESTAO) return `${vozDe(m, vozDeHoje)}: ${texto}`;
  /* No grupo de uma casa inteira escrevem os dois titulares, ou os de um
     contrato que acabou: diz-se qual. */
  if (!c.pessoa) {
    const autor = c.titulares.find((t) => t.id === m.autorId) ?? c.autores?.find((t) => t.id === m.autorId);
    return autor ? `${autor.nome.split(" ")[0]}: ${texto}` : texto;
  }
  return texto;
}

/** O subtítulo da página, as mesmas palavras do Painel e do sino: "5 por
 *  responder, 3 há mais de um dia · 12 conversas". */
export function subtituloDasMensagens(conversas: readonly Conversa[], agora: string): string {
  if (conversas.length === 0) return "Ainda não há conversas";
  const porResponder = conversas.filter((c) => c.estado === "porResponder");
  const antigas = porResponder.filter((c) => esperaMaisDeUmDia(c, agora)).length;
  const total = contagem(conversas.length, "conversa", "conversas");
  if (porResponder.length === 0) return `Nada por responder · ${total}`;
  const espera = antigas > 0 ? `, ${antigas} há mais de um dia` : "";
  return `${porResponder.length} por responder${espera} · ${total}`;
}

/** O que se procura numa conversa: quem, quem escreveu nela, a casa, a unidade e
 *  o texto das mensagens dela. */
export const textoDaPesquisa = (c: Conversa) => [
  quemDaConversa(c),
  ...c.autores.map((a) => a.nome),
  c.casa.nome,
  c.casa.localidade,
  c.contrato?.unidade.nome ?? "",
  ...c.mensagens.map((m) => m.texto ?? ""),
].join(" ");

/* --- Os filtros --------------------------------------------------------------- */

export const FILTROS_DE_ESTADO_DA_CONVERSA: { id: EstadoDaConversa; nome: string }[] = [
  { id: "porResponder", nome: "Por responder" },
  { id: "respondida", nome: "Respondidas" },
  { id: "tratada", nome: "Tratadas" },
];

export const passaNoEstado = (c: Conversa, estado: EstadoDaConversa) => c.estado === estado;

/* --- A ficha ------------------------------------------------------------------ */

/** O máximo de uma mensagem, como a base o confere. */
export const MAXIMO_DA_MENSAGEM = 4000;

/** Quantos caracteres tem um texto, como a base os conta (`char_length`): um
 *  emoji é um, e não os dois do `length`. */
export const caracteresDe = (texto: string) => [...texto].length;

/** Onde a pessoa lê agora, quando é noutra casa da organização: o residente vê
 *  só as conversas com a gestão da casa do contrato por que vê a app
 *  (`contratoDoResidente`, a mesma regra do lado dele), e uma resposta escrita na
 *  conversa de outra casa não lhe chegava. A casa de lá, a chave da conversa e o
 *  contrato (a situação dele diz a frase: mora lá, vai morar, ou já saiu de todas
 *  e lê a da última), ou `null`. */
export function moraNoutraCasa(
  c: Pick<Conversa, "pessoa" | "casa">,
  vista: Pick<VistaDaGestao, "contratos">,
  agora = new Date(),
): { casa: Casa; chave: string; linha: LinhaDeContrato } | null {
  if (!c.pessoa) return null;
  const pessoa = c.pessoa.id;
  const dela = vista.contratos.filter((l) => l.titulares.some((t) => t.id === pessoa));
  const linhaDe = new Map(dela.map((l) => [l.contrato.id, l]));
  const contrato = contratoDoResidente(pessoa, dela.map((l) => l.contrato), (x) => linhaDe.get(x.id)?.casa.id, agora);
  const linha = contrato && linhaDe.get(contrato.id);
  if (!linha || linha.casa.id === c.casa.id) return null;
  return { casa: linha.casa, chave: chaveDaConversa(linha.casa.id, pessoa), linha };
}

/** A frase da nota de outra casa, pela situação do contrato por que a pessoa vê a
 *  app: mora lá, vai morar a partir de um dia, já saiu de todas e lê a da última,
 *  ou o único contrato que tem não chegou a começar. */
export function fraseDeOutraCasa(nome: string, noutra: { casa: Casa; linha: LinhaDeContrato }): string {
  const { casa, linha } = noutra;
  if (linha.situacao === "porComecar") {
    return `${nome} vai morar noutra casa, ${casa.nome}, a partir de ${dia(linha.contrato.inicio)}, e já só vê a conversa dessa casa. `;
  }
  if (linha.situacao === "terminado") {
    return chegouAVigorar(linha.contrato)
      ? `${nome} já saiu e só vê a conversa com a gestão da última casa onde morou, ${casa.nome}. `
      : `${nome} só vê a conversa com a gestão de ${casa.nome}, a do último contrato, que não chegou a começar. `;
  }
  return `${nome} mora agora noutra casa, ${casa.nome}, e só vê a conversa dessa casa. `;
}

/** No grupo de uma casa inteira, quem escreveu a mensagem por responder e já não
 *  tem o contrato da casa: deixou de ler o grupo, e uma resposta lá não lhe
 *  chegava. A pessoa, ou `null`. */
export function autorQueJaNaoLe(
  c: Pick<Conversa, "pessoa" | "estado" | "ultimaDoResidente" | "titulares">,
  vista: Pick<VistaDaGestao, "inquilinos">,
): Inquilino | null {
  if (c.pessoa || c.estado !== "porResponder" || !c.ultimaDoResidente) return null;
  const autor = c.ultimaDoResidente.autorId;
  if (c.titulares.some((t) => t.id === autor)) return null;
  return vista.inquilinos.find((l) => l.inquilino.id === autor)?.inquilino ?? null;
}

/** A frase de "Não precisa de resposta", depois de marcar. */
export function fraseDaMarca(c: Pick<Conversa, "pessoa">): string {
  const nome = nomeProprio(c);
  return nome
    ? `Marcada como tratada. Volta a ficar por responder se ${nome} escrever outra vez.`
    : "Marcada como tratada. Volta a ficar por responder se os titulares escreverem outra vez.";
}
