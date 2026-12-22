/* A Manutenção da gestão: as ocorrências das casas — problemas e sugestões
   que os residentes levantam —, como a página as lista, as filtra e as
   escreve. Caderno: `docs/cadernos/2026-10-12-manutencao.md`.

   Lê a vista (`useGestao`) e não o seed: as ocorrências já vêm com o que mudou
   nesta visita e com o que a gestão respondeu (`residente/ocorrencias.ts`), e
   **as anónimas já vêm sem autor** (`ocorrenciasDaGestao`). O que se escreve
   aqui é o que o Painel e a ficha da casa também escrevem de uma ocorrência,
   para os três sítios dizerem o mesmo sítio, a mesma pressa e o mesmo quem. */

import type { Casa, EstadoDeOcorrencia, TipoDeOcorrencia, Urgencia } from "../dados/seed";
import { diasEntre } from "./quartos";
import { haQuantosDias } from "./contratos";
import { ondeDaOcorrencia } from "./casas";
import type { OcorrenciaDaGestao, VistaDaGestao } from "./dados";
import { ESTADOS, URGENCIAS, emAberto } from "../residente/ocorrencias";
import { contagem } from "../lib/formato";

/** Uma ocorrência como a Manutenção a mostra: com a casa, o sítio em palavras
 *  e quem a escreveu — o nome e o quarto —, quando se pode dizer. Numa anónima
 *  não há `autor` nem `quarto`: o quarto diria quem. */
export type LinhaDeOcorrencia = {
  ocorrencia: OcorrenciaDaGestao;
  casa: Casa;
  /** "Quarto 3", "Lavandaria", "A casa em geral" (`ondeDaOcorrencia`). */
  onde: string;
  autor?: { id: string; nome: string };
};

/** As ocorrências das casas que se gerem, pela pressa (`pelaPressa`). */
export function linhasDeOcorrencias(
  vista: Pick<VistaDaGestao, "ocorrencias" | "linhasDasCasas" | "inquilinos">,
): LinhaDeOcorrencia[] {
  const linhas: LinhaDeOcorrencia[] = [];
  for (const o of vista.ocorrencias) {
    const daCasa = vista.linhasDasCasas.find((l) => l.casa.id === o.casaId);
    if (!daCasa) continue;
    const pessoa = !o.anonima && o.autorId
      ? vista.inquilinos.find((l) => l.inquilino.id === o.autorId)
      : undefined;
    /* O quarto de quem escreveu só diz o sítio quando a pessoa mora nesta casa
       e num quarto: numa casa inteira não há "o meu quarto". */
    const quarto = pessoa && pessoa.casa.id === o.casaId && pessoa.unidade.tipo === "quarto"
      ? pessoa.unidade.nome
      : null;
    linhas.push({
      ocorrencia: o,
      casa: daCasa.casa,
      onde: ondeDaOcorrencia(o, daCasa.espacosEEquipamentos, quarto),
      autor: pessoa ? { id: pessoa.inquilino.id, nome: pessoa.inquilino.nome } : undefined,
    });
  }
  return linhas.sort(pelaPressa);
}

/* --- A ordem ------------------------------------------------------------------ */

/* A pressa de uma ocorrência, a mesma da ficha da casa: os problemas pela
   urgência, um problema sem urgência a seguir, e as sugestões, que não a têm,
   no fim. */
const PRESSA_DA_URGENCIA: Record<Urgencia, number> = { urgente: 0, incomoda: 1, podeEsperar: 2 };
const pressaDe = (o: Pick<OcorrenciaDaGestao, "tipo" | "urgencia">) =>
  (o.tipo === "sugestao" ? 4 : o.urgencia ? PRESSA_DA_URGENCIA[o.urgencia] : 3);

/** As em aberto primeiro, da pressa maior para a menor e, na mesma pressa, da
 *  mais antiga para a mais recente: é a que espera há mais tempo. As fechadas
 *  depois, da mais recente para trás, porque já não há pressa, e o que se
 *  procura numa fechada é o que se fez há pouco. */
export function pelaPressa(a: LinhaDeOcorrencia, b: LinhaDeOcorrencia): number {
  const x = a.ocorrencia;
  const y = b.ocorrencia;
  const abertaX = emAberto(x);
  const abertaY = emAberto(y);
  if (abertaX !== abertaY) return abertaX ? -1 : 1;
  if (!abertaX) return y.criada.localeCompare(x.criada);
  return pressaDe(x) - pressaDe(y) || x.criada.localeCompare(y.criada);
}

/* --- As palavras ----------------------------------------------------------------- */

/** "Urgente", "Incomoda", "Pode esperar", ou "Sugestão", que não tem pressa. */
export function pressaDaOcorrencia(o: Pick<OcorrenciaDaGestao, "tipo" | "urgencia">): string {
  if (o.tipo === "sugestao") return "Sugestão";
  return URGENCIAS.find((u) => u.id === o.urgencia)?.nome ?? "Problema";
}

/** A linha de baixo de uma ocorrência numa lista: "Urgente · Quarto 4 ·
 *  Lavradio T3 · Nádia Ferreira". A pressa, onde, a casa e quem; de uma
 *  anónima, "Sem nome". Sem a pressa quando a etiqueta ao lado já a diz. */
export function ondeEQuem(linha: LinhaDeOcorrencia, comPressa = true): string {
  const o = linha.ocorrencia;
  return [
    comPressa && pressaDaOcorrencia(o),
    linha.onde,
    linha.casa.nome,
    o.anonima ? "Sem nome" : linha.autor?.nome,
  ].filter(Boolean).join(" · ");
}

/** Há quanto tempo chegou: "hoje", "há 1 dia", "há 12 dias". `hoje` em
 *  "AAAA-MM-DD", o da vista. */
export function haQuantoChegou(o: Pick<OcorrenciaDaGestao, "criada">, hoje: string): string {
  const dias = diasEntre(o.criada.slice(0, 10), hoje);
  return dias <= 0 ? "hoje" : haQuantosDias(dias);
}

/** O endereço de uma ocorrência: a Manutenção, com a ficha dela aberta por
 *  cima. É por aqui que o Painel e a ficha da casa levam a uma. */
export const fichaDaOcorrencia = (id: string) => `/manutencao?ocorrencia=${encodeURIComponent(id)}`;

/** O que se procura numa ocorrência: o assunto, a descrição, o sítio, a casa
 *  e quem escreveu — de uma anónima não, que procurar um nome e encontrá-la
 *  diria de quem é. */
export const textoDaPesquisa = (linha: LinhaDeOcorrencia) => [
  linha.ocorrencia.assunto,
  linha.ocorrencia.descricao,
  linha.onde,
  linha.casa.nome,
  linha.casa.localidade,
  linha.ocorrencia.anonima ? "" : linha.autor?.nome ?? "",
].join(" ");

/** O subtítulo da página: "7 problemas em aberto · 1 urgente · 1 sugestão".
 *  Os problemas primeiro e contados à parte, porque é esse o número do
 *  indicador da Manutenção no Painel, e os dois sítios não podem dizer números
 *  diferentes da mesma coisa. Só o que há: sem urgentes ou sem sugestões, a
 *  parte delas não entra. */
export function subtituloDaManutencao(linhas: readonly LinhaDeOcorrencia[]): string {
  const abertas = linhas.filter((l) => emAberto(l.ocorrencia));
  const problemas = abertas.filter((l) => l.ocorrencia.tipo === "problema");
  const urgentes = problemas.filter((l) => l.ocorrencia.urgencia === "urgente");
  const sugestoes = abertas.length - problemas.length;
  if (linhas.length === 0) return "Ainda sem ocorrências";
  if (abertas.length === 0) return "Nada em aberto";
  return [
    problemas.length > 0 && `${contagem(problemas.length, "problema", "problemas")} em aberto`,
    urgentes.length > 0 && contagem(urgentes.length, "urgente", "urgentes"),
    sugestoes > 0 && (problemas.length > 0
      ? contagem(sugestoes, "sugestão", "sugestões")
      : `${contagem(sugestoes, "sugestão", "sugestões")} em aberto`),
  ].filter(Boolean).join(" · ");
}

/* --- Os filtros -------------------------------------------------------------------- */

/** O que o filtro de estado deixa escolher, pela ordem do percurso. Sem nenhum
 *  escolhido, a lista mostra as em aberto (`FORA_DAS_ABERTAS` de fora), como
 *  os Contratos mostram os ativos. "Em curso" vale também para a sugestão em
 *  análise: é o mesmo estado, com outra palavra. */
export const FILTROS_DE_ESTADO_DA_OCORRENCIA: { id: EstadoDeOcorrencia; nome: string }[] = [
  { id: "recebida", nome: "Recebidas" },
  { id: "emCurso", nome: "Em curso" },
  { id: "concluida", nome: "Resolvidas" },
  { id: "semSeguimento", nome: "Sem seguimento" },
];
export const FORA_DAS_ABERTAS: readonly EstadoDeOcorrencia[] = ["concluida", "semSeguimento"];

export const passaNoEstado = (linha: LinhaDeOcorrencia, estado: EstadoDeOcorrencia) =>
  linha.ocorrencia.estado === estado;

export const FILTROS_DE_TIPO: { id: TipoDeOcorrencia; nome: string }[] = [
  { id: "problema", nome: "Problemas" },
  { id: "sugestao", nome: "Sugestões" },
];

export const passaNoTipo = (linha: LinhaDeOcorrencia, tipo: TipoDeOcorrencia) => linha.ocorrencia.tipo === tipo;

/* --- A resposta -------------------------------------------------------------------- */

/** Até quantos caracteres tem uma resposta. É uma mensagem para quem mora na
 *  casa, e não um relatório: mais do que isto pede uma conversa. */
export const MAXIMO_DA_RESPOSTA = 1000;

/** A razão por que não se guarda, ou `null`. Fechar sem seguimento leva sempre
 *  resposta: é fechar sem mexer em nada, e sem uma palavra quem escreveu fica
 *  sem saber porquê (o seed já o dizia, na ocorrência do bico do fogão). */
export function problemaDaResposta(estado: EstadoDeOcorrencia, texto: string): string | null {
  if (texto.trim().length > MAXIMO_DA_RESPOSTA) {
    return `A resposta tem ${texto.trim().length} caracteres; o máximo é ${MAXIMO_DA_RESPOSTA}.`;
  }
  if (estado === "semSeguimento" && texto.trim() === "") {
    return "Diga porquê: sem uma palavra, quem escreveu fica sem saber o que aconteceu.";
  }
  return null;
}

/** A frase que a ficha diz depois de guardar, por cima do que mudou: o que
 *  se fez, e quem passa a ver. */
export function fraseDoQueSeGuardou(
  antes: Pick<OcorrenciaDaGestao, "estado" | "resposta" | "tipo" | "anonima">,
  depois: { estado: EstadoDeOcorrencia; resposta: string },
  autor: string | undefined,
): string {
  const mudouOEstado = antes.estado !== depois.estado;
  const mudouAResposta = (antes.resposta?.texto ?? "") !== depois.resposta.trim();
  const estado = ESTADOS[antes.tipo][depois.estado];
  const quem = antes.anonima || !autor ? "Quem a escreveu" : autor.split(" ")[0];
  if (mudouOEstado && mudouAResposta && depois.resposta.trim()) {
    return `Marcada como "${estado}", com resposta. ${quem} vê as duas coisas na app.`;
  }
  if (mudouOEstado) return `Marcada como "${estado}". ${quem} vê-o na app.`;
  if (mudouAResposta && depois.resposta.trim()) return `Resposta guardada. ${quem} lê-a na app.`;
  if (mudouAResposta) return "A resposta saiu.";
  return "Nada mudou.";
}
