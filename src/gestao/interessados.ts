import { primeiroNome } from "../contratacao/mensagensDoConvite";
import { fimDoContrato } from "../contratacao/rascunhos";
import { moradaComLocalidade, totalMensal } from "../dados/seed";
import type { Casa } from "../dados/seed";
import {
  enderecoDeSaida, MOTIVOS_DE_DESISTIR, MOTIVOS_DE_NAO_SEGUIR, NOMES_DOS_CANAIS, PROCURA_CURTA, telemovelCanonico,
} from "../interessados/modelo";
import type { EstadoGuardado, Interessado, LigacaoDeInteresse, Movimento } from "../interessados/modelo";
import { comOsMesesEmMaiuscula, data, diaEMes, euros, isoEmLisboa } from "../lib/formato";
import { mailto } from "../lib/partilhar";
import type { LinhaDeContrato, LinhaDeUnidade, VistaDaGestao } from "./dados";

/** As contas dos interessados sobre a vista da gestão (caderno
 *  `docs/cadernos/2026-11-18-interessados.md`): o estado contado, os quartos que
 *  servem, os interessados que servem, as mensagens e as linhas do Painel. Tudo
 *  se conta e nada se guarda; o que a base guarda está em `interessados/`. */

/** Os estados que a lista mostra: os guardados e os contados. */
export type EstadoDoInteressado = EstadoGuardado | "ficou" | "sem_resposta";

export const NOMES_DOS_ESTADOS: Record<EstadoDoInteressado, string> = {
  novo: "Novo",
  contacto: "Em contacto",
  visita: "Visita marcada",
  proposta: "Proposta",
  ficou: "Ficou com um quarto",
  desistiu: "Desistiu",
  nao_seguimos: "Não seguimos",
  sem_resposta: "Sem resposta",
};

/** O tom da etiqueta de cada estado, pelos modificadores da `.o-badge` da
 *  biblioteca (`o-badge--warning`, …); `null` é a etiqueta neutra. Os funcionais
 *  só em estados, sempre com o rótulo. Para a etiqueta inteira, com a classe,
 *  `etiquetaDoInteressado`. */
export const TOM_DO_ESTADO: Record<EstadoDoInteressado, "warning" | "info" | "accent" | "success" | null> = {
  novo: "warning",
  contacto: "info",
  visita: "accent",
  proposta: "accent",
  ficou: "success",
  desistiu: null,
  nao_seguimos: null,
  sem_resposta: null,
};

/** A etiqueta de um estado, como as outras listas a desenham (`{ nome, classe }`). */
export function etiquetaDoInteressado(estado: EstadoDoInteressado): { nome: string; classe: string } {
  const tom = TOM_DO_ESTADO[estado];
  return { nome: NOMES_DOS_ESTADOS[estado], classe: tom ? `o-badge o-badge--${tom}` : "o-badge" };
}

/** Os activos: os que ainda podem ficar com um quarto. */
export const ESTADOS_ACTIVOS: readonly EstadoDoInteressado[] = ["novo", "contacto", "visita", "proposta"];

/** Dias sem resposta a partir dos quais se conta "Sem resposta", e a partir dos
 *  quais a ficha propõe "Desistiu · deixou de responder" (decisão 11). */
export const DIAS_SEM_RESPOSTA = 5;
export const DIAS_PARA_PROPOR_DESISTIR = 14;
/** Dias antes do fim do prazo em que o interessado está "a apagar". */
export const DIAS_A_APAGAR = 30;

const DIA_MS = 86_400_000;
/* Os dias entre dois dias "AAAA-MM-DD". */
const diasEntre = (de: string, ate: string) =>
  Math.floor((Date.parse(ate.slice(0, 10)) - Date.parse(de.slice(0, 10))) / DIA_MS);
/** O dia de Lisboa de um instante que a base guarda com fuso: o `slice(0, 10)`
 *  do texto dava o dia de Greenwich, um dia antes depois da meia-noite no verão. */
const diaEmLisboa = (instante: string | Date) =>
  isoEmLisboa(typeof instante === "string" ? new Date(instante) : instante).slice(0, 10);

/** Desde quando um Novo espera pela gestão: o primeiro pedido depois do último
 *  gesto que o tirou de Novo (um envio, um contacto, uma visita, uma mudança de
 *  estado), ou a mudança que o pôs outra vez em Novo; e não o primeiro pedido de
 *  sempre, que numa pessoa que desistiu e voltou a pedir é de meses antes. */
function esperaDoNovo(movimentos: readonly Movimento[], criadoEm: string): string {
  let desde: string | undefined;
  // Do mais recente para trás: os pedidos seguidos até ao gesto que o pôs em Novo.
  for (const m of movimentos) {
    if (m.tipo === "pedido") { desde = m.quando; continue; }
    // A nota, os dados e o aviso de um quarto ocupado não tiram ninguém de Novo.
    if (m.tipo === "nota" || m.tipo === "dados" || m.tipo === "aviso") continue;
    if (m.tipo === "estado" && m.dados.estado === "novo") desde = m.quando;
    break;
  }
  return desde ?? criadoEm;
}

/** Um contrato que ocupa uma unidade e que o interessado não tem. */
export type QuartoOcupado = { unidade: LinhaDeUnidade; contrato: LinhaDeContrato; desde: string };

export type LinhaDeInteressado = {
  interessado: Interessado;
  estado: EstadoDoInteressado;
  /** Os movimentos, do mais recente para trás. */
  movimentos: Movimento[];
  /** O último movimento, de quem for. */
  ultimo: string;
  /** Desde quando espera pela gestão: um Novo, desde que chegou. */
  esperaDesde?: string;
  /** Dias desde o último gesto da gestão sem resposta da pessoa. */
  diasSemResposta?: number;
  faltas: number;
  /** O contrato com que ficou, quando ficou. */
  contrato?: LinhaDeContrato;
  ligacao?: LigacaoDeInteresse;
  /** Os nomes das casas que escolheu; vazio é qualquer uma. */
  casas: Casa[];
  /** Os quartos que lhe tinham sido propostos e ficaram ocupados por outros, ainda por avisar. */
  quartosOcupados: QuartoOcupado[];
  /** Uma proposta cujo "resposta até" passou. */
  respostaPassou: boolean;
  /** Voltou a pedir depois de a gestão não ter seguido. */
  voltouAPedir: boolean;
  /** Um pedido com contactos novos, à espera de "Usar estes dados". */
  pedidoComContactos?: Movimento;
  /** Entra nos últimos 30 dias antes de se apagar. */
  aApagar: boolean;
};

const dataDoMovimento = (m: Movimento) => m.quando;

/** O contrato com que um interessado ficou: o que saiu de um rascunho preparado
 *  da ficha dele, ou um contrato que entrou na app depois dele com um titular
 *  com o email ou o telemóvel dele. A mesma regra da base
 *  (`privado.contrato_do_interessado`): mudar uma é mudar a outra. */
export function contratoDoInteressado(
  i: Interessado,
  movimentos: readonly Movimento[],
  contratos: readonly LinhaDeContrato[],
): LinhaDeContrato | undefined {
  const dosRascunhos = new Set(movimentos
    .filter((m) => m.tipo === "estado" && typeof m.dados.rascunho === "string")
    .map((m) => `ct-${m.dados.rascunho as string}`));
  const tel = i.telemovelCanonico ?? (i.telemovel ? telemovelCanonico(i.telemovel) : null);
  const candidatos = contratos.filter(({ contrato, titulares }) =>
    dosRascunhos.has(contrato.id)
    || (contrato.criadoEm !== undefined && contrato.criadoEm > i.criadoEm && titulares.some((t) =>
      (i.email && t.email?.trim().toLowerCase() === i.email)
      || (tel && t.telemovel && telemovelCanonico(t.telemovel) === tel))));
  return candidatos.sort((a, b) => (a.contrato.criadoEm ?? "").localeCompare(b.contrato.criadoEm ?? ""))[0];
}

/** As linhas da página, uma por interessado. */
export function linhasDeInteressados(
  vista: VistaDaGestao,
  dados: { interessados: readonly Interessado[]; movimentos: readonly Movimento[]; ligacoes: readonly LigacaoDeInteresse[] },
  agora = new Date(),
): LinhaDeInteressado[] {
  const hoje = vista.hoje;
  const porInteressado = new Map<string, Movimento[]>();
  for (const m of dados.movimentos) {
    const l = porInteressado.get(m.interessadoId) ?? [];
    l.push(m);
    porInteressado.set(m.interessadoId, l);
  }
  return dados.interessados.map((i) => {
    const movimentos = (porInteressado.get(i.id) ?? []).slice().sort((a, b) => dataDoMovimento(b).localeCompare(dataDoMovimento(a)));
    const contrato = contratoDoInteressado(i, movimentos, vista.contratos);
    const significativos = movimentos.filter((m) => m.tipo !== "dados" && m.tipo !== "nota");
    const ultimoSignificativo = significativos[0];
    let estado: EstadoDoInteressado = i.estado;
    let diasSemResposta: number | undefined;
    if (contrato) estado = "ficou";
    else if (i.estado === "contacto" && ultimoSignificativo && ultimoSignificativo.deQuem === "gestao"
      && (ultimoSignificativo.tipo === "envio" || ultimoSignificativo.tipo === "contacto")) {
      const dias = diasEntre(diaEmLisboa(ultimoSignificativo.quando), diaEmLisboa(agora));
      if (dias > DIAS_SEM_RESPOSTA) {
        estado = "sem_resposta";
        diasSemResposta = dias;
      }
    }
    const pedidos = movimentos.filter((m) => m.tipo === "pedido");
    const faltas = movimentos.filter((m) => m.tipo === "resultado" && m.dados.resultado === "faltou").length;
    const voltouAPedir = i.estado === "nao_seguimos" && pedidos.some((m) => m.dados.voltou === true);
    const pedidoComContactos = pedidos.find((m) => {
      const c = m.dados.contactos as Record<string, unknown> | undefined;
      const usado = movimentos.some((x) => x.tipo === "dados" && x.dados.do_pedido === m.id);
      return c && Object.keys(c).length > 0 && !usado;
    });
    const esperaDesde = estado === "novo" ? esperaDoNovo(movimentos, i.criadoEm) : undefined;
    return {
      interessado: i,
      estado,
      movimentos,
      ultimo: movimentos[0]?.quando ?? i.criadoEm,
      esperaDesde,
      diasSemResposta,
      faltas,
      contrato,
      ligacao: dados.ligacoes.find((l) => l.id === i.ligacaoId),
      casas: i.casas.map((id) => vista.casas.find((c) => c.id === id)).filter((c): c is Casa => !!c),
      // O Sem resposta também é activo (decisão 23): o quarto que lhe mostraram pode ficar ocupado.
      quartosOcupados: contrato || !(ESTADOS_ACTIVOS.includes(estado) || estado === "sem_resposta")
        ? [] : quartosOcupadosDe(movimentos, vista),
      respostaPassou: i.estado === "proposta" && !!i.respostaAte && i.respostaAte < hoje,
      voltouAPedir,
      pedidoComContactos,
      aApagar: diasEntre(hoje, i.conservarAte) <= DIAS_A_APAGAR,
    };
  });
}

/* As unidades que a gestão mostrou a este interessado (num envio, numa visita ou
   numa proposta), com o instante em que o fez. */
function unidadesMostradas(movimentos: readonly Movimento[]): Map<string, string> {
  const mostradas = new Map<string, string>();
  for (const m of movimentos) {
    const ids: string[] = [];
    if (m.tipo === "envio" && Array.isArray(m.dados.unidades)) ids.push(...(m.dados.unidades as string[]));
    if ((m.tipo === "visita" || m.tipo === "estado") && typeof m.dados.unidade === "string") ids.push(m.dados.unidade);
    for (const id of ids) {
      const antes = mostradas.get(id);
      if (!antes || m.quando > antes) mostradas.set(id, m.quando);
    }
  }
  return mostradas;
}

/** Os quartos mostrados a um interessado que depois ficaram ocupados por um
 *  contrato de outra pessoa, ainda sem um "Avisei" depois (decisão 23). */
function quartosOcupadosDe(movimentos: readonly Movimento[], vista: VistaDaGestao): QuartoOcupado[] {
  const avisos = movimentos.filter((m) => m.tipo === "aviso");
  const out: QuartoOcupado[] = [];
  for (const [unidadeId, quando] of unidadesMostradas(movimentos)) {
    const contrato = vista.contratos
      .filter((c) => c.unidade.id === unidadeId && (c.contrato.criadoEm ?? "") > quando)
      .sort((a, b) => (a.contrato.criadoEm ?? "").localeCompare(b.contrato.criadoEm ?? ""))[0];
    if (!contrato) continue;
    const desde = contrato.contrato.criadoEm ?? contrato.contrato.inicio;
    if (avisos.some((a) => a.quando > desde && (a.dados.unidade === unidadeId || a.dados.unidade === undefined))) continue;
    const unidade = vista.unidades.find((u) => u.unidade.id === unidadeId);
    if (unidade) out.push({ unidade, contrato, desde });
  }
  return out;
}

/* --- Os quartos que servem ------------------------------------------------------------ */

export type Sugestao = {
  linha: LinhaDeUnidade;
  /** O preço pedido por mês, tudo incluído. */
  total: number;
  /** O dia a partir do qual o quarto está livre para esta pessoa. */
  livreEm: string;
  /** Porque é que só quase serve, por extenso. */
  porque?: string;
  /** Um contrato em preparação, ou a proposta a outro interessado. */
  aviso?: string;
};

export type QuartosQueServem = { servem: Sugestao[]; quase: Sugestao[]; semDados: string[] };

/** Até quantos dias depois do pedido um quarto ainda "quase serve", e até que
 *  percentagem acima do orçamento (decisão 14). */
export const DIAS_DE_FOLGA = 30;
export const FOLGA_NO_ORCAMENTO = 0.1;

const somarDias = (iso: string, dias: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + dias * DIA_MS).toISOString().slice(0, 10);

/** O que serve a um interessado, por doze meses a partir de `max(entrada, hoje)`
 *  (a conta do "Novo contrato"); os que ficam livres até 30 dias depois e os que
 *  passam do orçamento até 10 % "quase servem". Um dado que a pessoa não indicou
 *  não filtra, e diz-se. `propostos` são as unidades propostas a outros
 *  interessados, para a frase do aviso. */
export function quartosQueServem(
  i: Interessado,
  vista: VistaDaGestao,
  propostos: ReadonlyMap<string, string> = new Map(),
): QuartosQueServem {
  const hoje = vista.hoje;
  const inicio = !i.entrada || i.maisCedo || i.entrada < hoje ? hoje : i.entrada;
  // Num registo à mão a procura e a entrada podem vir por dizer (decisão 10): não filtram.
  const procura = i.procura ?? undefined;
  const semDados: string[] = [];
  if (!procura) semDados.push("Não indicou o que procura.");
  if (!i.entrada && !i.maisCedo) semDados.push("Não indicou a partir de quando.");
  if (i.orcamento === undefined) semDados.push("Não indicou o orçamento.");
  if (i.casas.length === 0) semDados.push("Aceita qualquer casa.");
  const servem: Sugestao[] = [];
  const quase: Sugestao[] = [];
  const doTipo = vista.unidades.filter((l) => (!procura || (procura === "casa" ? l.unidade.tipo === "casa" : l.unidade.tipo === "quarto"))
    && (i.casas.length === 0 || i.casas.includes(l.casa.id)));
  const emPreparacao = new Set(vista.rascunhos.map((r) => r.rascunho.unidadeId));
  for (const linha of doTipo) {
    const id = linha.unidade.id;
    const total = totalMensal(linha.unidade);
    let livreEm = inicio;
    let porque: string | undefined;
    const livre = (de: string) => vista.unidadesLivres(de, fimDoContrato(de, 12)).some((u) => u.unidade.id === id);
    if (!livre(inicio)) {
      const depois = vista.livreDesde(id);
      if (depois > inicio && diasEntre(inicio, depois) <= DIAS_DE_FOLGA && livre(depois)) {
        livreEm = depois;
        porque = `Livre a partir de ${diaEMes(depois)}.`;
      } else continue;
    }
    if (i.orcamento !== undefined && total > i.orcamento) {
      if (total > i.orcamento * (1 + FOLGA_NO_ORCAMENTO)) continue;
      porque = [porque, `${euros(total - i.orcamento)} acima do que indicou.`].filter(Boolean).join(" ");
    }
    if (procura === "quarto_casal" && linha.unidade.tipo === "quarto" && linha.unidade.cama !== "casal") {
      if (linha.unidade.cama === "solteiro") continue;
      porque = [porque, "Não se sabe se a cama é de casal."].filter(Boolean).join(" ");
    }
    const aviso = emPreparacao.has(id)
      ? "Há um contrato em preparação para este quarto."
      : propostos.has(id) && propostos.get(id) !== i.id ? "Proposto a outro interessado." : undefined;
    const s: Sugestao = { linha, total, livreEm, porque, aviso };
    (porque ? quase : servem).push(s);
  }
  const ordem = (a: Sugestao, b: Sugestao) => a.livreEm.localeCompare(b.livreEm) || a.total - b.total;
  return { servem: servem.sort(ordem), quase: quase.sort(ordem), semDados };
}

/** As unidades propostas a cada interessado em Proposta, pelo movimento da proposta. */
export function unidadesPropostas(linhas: readonly LinhaDeInteressado[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const l of linhas) {
    if (l.estado !== "proposta") continue;
    const p = l.movimentos.find((x) => x.tipo === "estado" && x.dados.estado === "proposta");
    if (p && typeof p.dados.unidade === "string") m.set(p.dados.unidade, l.interessado.id);
  }
  return m;
}

/** Os interessados activos (sem os "Sem resposta") que uma unidade serve. */
export function interessadosQueServem(
  unidadeId: string,
  linhas: readonly LinhaDeInteressado[],
  vista: VistaDaGestao,
): { linha: LinhaDeInteressado; sugestao: Sugestao; quase: boolean }[] {
  const propostos = unidadesPropostas(linhas);
  const out: { linha: LinhaDeInteressado; sugestao: Sugestao; quase: boolean }[] = [];
  for (const l of linhas) {
    if (!["novo", "contacto", "visita"].includes(l.estado)) continue;
    const q = quartosQueServem(l.interessado, vista, propostos);
    const s = q.servem.find((x) => x.linha.unidade.id === unidadeId);
    const qs = s ? undefined : q.quase.find((x) => x.linha.unidade.id === unidadeId);
    if (s) out.push({ linha: l, sugestao: s, quase: false });
    else if (qs) out.push({ linha: l, sugestao: qs, quase: true });
  }
  return out.sort((a, b) => Number(a.quase) - Number(b.quase) || a.linha.ultimo.localeCompare(b.linha.ultimo));
}

/* --- As mensagens ----------------------------------------------------------------------- */

export type Mensagem = { assunto: string; corpo: string };

/** A frase da saída, com a ligação pessoal, que acaba todas as mensagens
 *  (decisão 19). */
export const fraseDeSaida = (i: Pick<Interessado, "tokenDeSaida">) =>
  `Para deixar de receber estas mensagens e apagar os seus dados: ${enderecoDeSaida(i.tokenDeSaida)}`;

/** Uma mensagem que a gestão escreveu à mão, com a frase da saída no fim
 *  quando a ligação dela já não está no texto: nenhuma sai sem ela. */
export function comASaida(i: Pick<Interessado, "tokenDeSaida">, corpo: string): string {
  if (corpo.includes(enderecoDeSaida(i.tokenDeSaida))) return corpo;
  return `${corpo.replace(/\s+$/, "")}\n\n${fraseDeSaida(i)}`;
}

const fimDaMensagem = (voz: string, i: Interessado) => `\n\nCumprimentos,\n${voz}\n\n${fraseDeSaida(i)}`;

/** O que um quarto escreve numa mensagem: o nome, a casa, a localidade, o preço e
 *  o que inclui, e a partir de quando. */
export function linhaDoQuarto(s: Sugestao): string {
  const u = s.linha.unidade;
  const nome = u.tipo === "casa" ? `${s.linha.casa.nome} (casa inteira)` : `${u.nome} · ${s.linha.casa.nome}`;
  const inclui = u.provisaoDeConsumos > 0 || u.taxaDeServicos > 0 ? ", com as despesas da casa incluídas" : "";
  return `- ${nome}, ${s.linha.casa.localidade}: ${euros(s.total)} por mês${inclui}, livre a partir de ${data(s.livreEm)}.`;
}

/** A mensagem com os quartos disponíveis (decisão 17). */
export function mensagemDaDisponibilidade(i: Interessado, quartos: readonly Sugestao[], voz: string): Mensagem {
  const um = quartos.length === 1;
  const corpo = `Olá ${primeiroNome(i.nome)},\n\n`
    + `${um ? "Tenho este quarto disponível" : "Tenho estes quartos disponíveis"} para as datas que procura:\n\n`
    + quartos.map(linhaDoQuarto).join("\n")
    + `\n\nSe quiser marcar uma visita, responda a esta mensagem com o dia e a hora que lhe dão jeito.`
    + fimDaMensagem(voz, i);
  return { assunto: um ? "Um quarto disponível" : "Quartos disponíveis", corpo };
}

/** Uma mensagem livre: só a saudação e a assinatura. */
export function mensagemLivre(i: Interessado, voz: string): Mensagem {
  return { assunto: "O seu pedido de quarto", corpo: `Olá ${primeiroNome(i.nome)},\n\n${fimDaMensagem(voz, i)}` };
}

/** A mensagem da visita: o dia, a hora, a casa e a morada. */
export function mensagemDaVisita(i: Interessado, quando: string, casa: Casa, quarto: string | null, voz: string): Mensagem {
  const [dia, hora] = quando.split("T");
  const corpo = `Olá ${primeiroNome(i.nome)},\n\n`
    + `Confirmo a visita${quarto ? ` ao ${quarto}` : ""} na casa ${casa.nome}, a ${data(dia)}, às ${hora}.\n`
    + `A morada é ${moradaComLocalidade(casa)}.\n\nSe não puder vir, avise por favor.`
    + fimDaMensagem(voz, i);
  return { assunto: `Visita a ${data(dia)}, às ${hora}`, corpo };
}

/** A mensagem de um quarto que ficou ocupado, com os que ainda servem. */
export function mensagemDoQuartoOcupado(i: Interessado, ocupado: QuartoOcupado, outros: readonly Sugestao[], voz: string): Mensagem {
  const nome = ocupado.unidade.unidade.tipo === "casa" ? ocupado.unidade.casa.nome
    : `${ocupado.unidade.unidade.nome} · ${ocupado.unidade.casa.nome}`;
  const corpo = `Olá ${primeiroNome(i.nome)},\n\nO ${nome} de que lhe falei já não está disponível.`
    + (outros.length > 0
      ? `\n\nContinuam disponíveis para as suas datas:\n\n${outros.map(linhaDoQuarto).join("\n")}\n\nSe algum lhe interessar, diga-me.`
      : "\n\nAssim que houver outro para as suas datas, digo-lhe.")
    + fimDaMensagem(voz, i);
  return { assunto: "O quarto já não está disponível", corpo };
}

/** A ligação do formulário, a quem foi registado à mão sem consentimento: é lá
 *  que consente, e o registo passa ao regime dos 12 meses (decisão 10). */
export function mensagemDoFormulario(i: Interessado, endereco: string, voz: string): Mensagem {
  const corpo = `Olá ${primeiroNome(i.nome)},\n\n`
    + "Para lhe dizer que quartos temos para as suas datas, e, se quiser, avisá-lo de outros nos próximos meses, "
    + `preencha este formulário, que leva um minuto:\n\n${endereco}`
    + fimDaMensagem(voz, i);
  return { assunto: "O seu pedido de quarto", corpo };
}

/* --- Os canais ---------------------------------------------------------------------------- */

/** Por onde se pode escrever a um interessado (decisão 18): o email a quem o
 *  tem; o WhatsApp só a quem o consentiu ou fez o pedido por ele, e sempre para
 *  o número da própria pessoa. */
export function canaisDoInteressado(i: Interessado): { email: boolean; whatsapp: boolean } {
  const numero = i.telemovelCanonico ?? (i.telemovel ? telemovelCanonico(i.telemovel) : null);
  return {
    email: !!i.email,
    whatsapp: !!numero && (i.consentimentoCanais.includes("whatsapp") || i.canal === "whatsapp"),
  };
}

/** A conversa da própria pessoa no WhatsApp, com o texto escrito
 *  (`wa.me/<número>?text=`), com o número na forma canónica. */
export function whatsappDoInteressado(i: Interessado, texto: string): string | null {
  const numero = i.telemovelCanonico ?? (i.telemovel ? telemovelCanonico(i.telemovel) : null);
  if (!numero) return null;
  return `https://wa.me/${numero}?text=${encodeURIComponent(comOsMesesEmMaiuscula(texto))}`;
}

/** O programa de correio com a mensagem escrita, para o email da pessoa. */
export function emailDoInteressado(i: Interessado, m: Mensagem): string | null {
  return i.email ? mailto([i.email], m.assunto, m.corpo) : null;
}

/* --- O histórico --------------------------------------------------------------------------- */

const MEIOS: Record<string, { gestao: string; pessoa: string }> = {
  telefone: { gestao: "A gestão telefonou", pessoa: "Telefonou" },
  whatsapp: { gestao: "A gestão escreveu no WhatsApp", pessoa: "Respondeu no WhatsApp" },
  email: { gestao: "A gestão escreveu por email", pessoa: "Respondeu por email" },
  pessoalmente: { gestao: "A gestão falou com a pessoa", pessoa: "Veio falar com a gestão" },
};
/** Os meios de um contacto registado, pela ordem da folha. */
export const MEIOS_DO_CONTACTO = [
  { id: "telefone", nome: "Telefone" },
  { id: "whatsapp", nome: "WhatsApp" },
  { id: "email", nome: "Email" },
  { id: "pessoalmente", nome: "Pessoalmente" },
] as const;

const OQUE_SE_ENVIOU: Record<string, string> = {
  disponibilidade: "os quartos disponíveis",
  livre: "uma mensagem",
  visita: "a confirmação da visita",
  formulario: "a ligação do formulário",
  ocupado: "o aviso do quarto ocupado",
};

/** O nome de uma unidade numa frase: "Quarto 3 · Barreiro T4", ou a casa. */
export function nomeDaUnidade(vista: Pick<VistaDaGestao, "unidades">, id: unknown): string | null {
  if (typeof id !== "string") return null;
  const u = vista.unidades.find((x) => x.unidade.id === id);
  if (!u) return null;
  return u.unidade.tipo === "casa" ? u.casa.nome : `${u.unidade.nome} · ${u.casa.nome}`;
}

/** O dia e a hora de uma visita, "22 Set 2026, às 18:00", de "AAAA-MM-DDTHH:MM"
 *  na hora de Lisboa, ou de um instante. */
export function quandoDaVisita(quando: string): string {
  // Um instante lê-se na hora de Lisboa, como a lista, e não na do aparelho.
  const emLisboa = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(quando) ? quando : isoEmLisboa(new Date(quando));
  return `${data(emLisboa.slice(0, 10))}, às ${emLisboa.slice(11)}`;
}

/** O que um movimento do histórico diz, numa frase, e a nota, quando a tem
 *  (decisão 12). Quem o fez não se diz. */
export function textoDoMovimento(
  m: Movimento,
  vista: Pick<VistaDaGestao, "unidades" | "casas">,
): { frase: string; nota?: string } {
  const d = m.dados;
  const nota = typeof d.nota === "string" && d.nota.trim() ? d.nota : undefined;
  const unidade = nomeDaUnidade(vista, d.unidade);
  const casa = typeof d.casa === "string" ? vista.casas.find((c) => c.id === d.casa)?.nome : undefined;
  switch (m.tipo) {
    case "pedido": {
      const c = (d.contactos ?? {}) as Record<string, string>;
      if (d.outra_ficha) {
        return {
          frase: `Pediu pelo formulário com o telemóvel desta ficha e outro email${c.email ? ` (${c.email})` : ""}.`,
        };
      }
      const mudou = [c.nome && `o nome ${c.nome}`, c.telemovel && `o telemóvel ${c.telemovel}`, c.email && `o email ${c.email}`]
        .filter(Boolean);
      if (mudou.length > 0) return { frase: `Pediu outra vez pelo formulário, com ${mudou.join(" e ")}.` };
      return { frase: d.voltou ? "Voltou a pedir pelo formulário." : "Pediu pelo formulário." };
    }
    case "envio": {
      const por = d.canal === "whatsapp" ? "no WhatsApp" : "por email";
      const oQue = OQUE_SE_ENVIOU[String(d.mensagem ?? "livre")] ?? "uma mensagem";
      const quartos = Array.isArray(d.unidades)
        ? (d.unidades as unknown[]).map((x) => nomeDaUnidade(vista, x)).filter((x): x is string => !!x)
        : [];
      return { frase: `A gestão enviou ${oQue} ${por}${quartos.length ? `: ${quartos.join(", ")}` : ""}.`, nota };
    }
    case "contacto": {
      const meio = MEIOS[String(d.meio ?? "")];
      return { frase: `${meio ? meio[m.deQuem] : m.deQuem === "gestao" ? "A gestão contactou a pessoa" : "A pessoa contactou a gestão"}.`, nota };
    }
    case "visita":
      return {
        frase: `Visita marcada para ${typeof d.quando === "string" ? quandoDaVisita(d.quando) : "um dia"}`
          + `${unidade ? `, ao ${unidade}` : casa ? `, na casa ${casa}` : ""}.`,
      };
    case "resultado": {
      const qual = d.resultado === "feita" ? "Visita feita" : d.resultado === "faltou" ? "Faltou à visita" : "Visita desmarcada";
      return { frase: `${qual}${typeof d.quando === "string" ? ` (${quandoDaVisita(d.quando)})` : ""}.`, nota };
    }
    case "estado": {
      if (d.estado === "proposta") {
        return { frase: `Contrato em preparação${unidade ? ` para o ${unidade}` : ""}: passou a Proposta.` };
      }
      const estado = NOMES_DOS_ESTADOS[d.estado as EstadoDoInteressado] ?? "outro estado";
      const motivo = d.estado === "desistiu" ? MOTIVOS_DE_DESISTIR[d.motivo as keyof typeof MOTIVOS_DE_DESISTIR]
        : d.estado === "nao_seguimos" ? MOTIVOS_DE_NAO_SEGUIR[d.motivo as keyof typeof MOTIVOS_DE_NAO_SEGUIR] : undefined;
      return { frase: `Passou a ${estado}${motivo ? ` · ${motivo}` : ""}.`, nota };
    }
    case "aviso":
      return { frase: `Avisado de que ${unidade ? `o ${unidade}` : "um quarto"} ficou ocupado.`, nota };
    case "dados":
      if (d.registado) return { frase: "Registado à mão pela gestão." };
      if (d.do_pedido) return { frase: "A gestão passou para a ficha os contactos de um pedido." };
      return { frase: "A gestão mudou os dados." };
    case "nota":
      return { frase: "Nota da gestão.", nota };
    default:
      return { frase: "Movimento.", nota };
  }
}

/* --- As palavras ------------------------------------------------------------------------ */

/** O canal por extenso, ou o da ligação por onde chegou. */
export const textoDoCanal = (l: LinhaDeInteressado) =>
  l.ligacao && l.ligacao.canal ? `${NOMES_DOS_CANAIS[l.ligacao.canal]} · ${l.ligacao.nome}` : NOMES_DOS_CANAIS[l.interessado.canal];

/** O que procura numa linha: "Quarto · até 450,00 € · a partir de 1 Jan". Num
 *  registo à mão, o que a pessoa não disse fica de fora (decisão 10). */
export function resumoDaProcura(i: Interessado): string {
  const partes: string[] = [];
  if (i.procura) partes.push(PROCURA_CURTA[i.procura]);
  if (i.orcamento !== undefined) partes.push(`até ${euros(i.orcamento)}`);
  if (i.maisCedo) partes.push("o mais cedo possível");
  else if (i.entrada) partes.push(`a partir de ${diaEMes(i.entrada)}`);
  return partes.join(" · ") || "Ainda não disse o que procura";
}

/** O motivo de Desistiu ou de Não seguimos, por extenso. */
export function textoDoMotivo(i: Interessado): string | undefined {
  if (!i.motivo) return undefined;
  if (i.estado === "desistiu") return MOTIVOS_DE_DESISTIR[i.motivo as keyof typeof MOTIVOS_DE_DESISTIR];
  if (i.estado === "nao_seguimos") return MOTIVOS_DE_NAO_SEGUIR[i.motivo as keyof typeof MOTIVOS_DE_NAO_SEGUIR];
  return undefined;
}

/** A ordem da lista sem filtro: primeiro o que pede trabalho (os novos, pela
 *  espera; as visitas, pelo dia), depois os outros pelo último movimento. */
export function ordemDaLista(a: LinhaDeInteressado, b: LinhaDeInteressado): number {
  const peso = (l: LinhaDeInteressado) =>
    l.quartosOcupados.length > 0 || l.respostaPassou ? 0
      : l.estado === "novo" ? 1
        : l.estado === "visita" ? 2
          : ESTADOS_ACTIVOS.includes(l.estado) ? 3
            : l.estado === "sem_resposta" ? 4 : 5;
  const pa = peso(a);
  const pb = peso(b);
  if (pa !== pb) return pa - pb;
  if (pa === 1) return (a.esperaDesde ?? "").localeCompare(b.esperaDesde ?? "");
  if (pa === 2) return (a.interessado.visitaEm ?? "").localeCompare(b.interessado.visitaEm ?? "");
  return b.ultimo.localeCompare(a.ultimo);
}

/** O endereço da ficha de um interessado, para o Painel e o sino. */
export const fichaDoInteressado = (id: string) => `/interessados?interessado=${encodeURIComponent(id)}`;

/* --- O Painel ----------------------------------------------------------------------------- */

export type TarefasDosInteressados = {
  porContactar: LinhaDeInteressado[];
  visitasPorRegistar: LinhaDeInteressado[];
  aAvisar: LinhaDeInteressado[];
  quartosLivres: { unidade: LinhaDeUnidade; interessados: number; livreEm: string }[];
};

/** Dias em Novo a partir dos quais um interessado entra no "A completar". */
export const DIAS_POR_CONTACTAR = 1;
/** Até quantos dias um quarto a ficar livre entra em "Quartos livres com interessados". */
export const DIAS_QUARTOS_A_FICAR_LIVRES = 60;

export function tarefasDosInteressados(
  linhas: readonly LinhaDeInteressado[],
  vista: VistaDaGestao,
  agora = new Date(),
): TarefasDosInteressados {
  const porContactar = linhas.filter((l) => l.estado === "novo" && l.esperaDesde
    && agora.getTime() - Date.parse(l.esperaDesde) > DIAS_POR_CONTACTAR * DIA_MS)
    .sort((a, b) => (a.esperaDesde ?? "").localeCompare(b.esperaDesde ?? ""));
  const visitasPorRegistar = linhas.filter((l) => l.estado === "visita" && l.interessado.visitaEm
    && Date.parse(l.interessado.visitaEm) < agora.getTime());
  const aAvisar = linhas.filter((l) => l.quartosOcupados.length > 0 || l.respostaPassou);
  const emPreparacao = new Set(vista.rascunhos.map((r) => r.rascunho.unidadeId));
  const limite = somarDias(vista.hoje, DIAS_QUARTOS_A_FICAR_LIVRES);
  const quartosLivres = vista.unidades
    .filter((u) => !emPreparacao.has(u.unidade.id) && vista.livreDesde(u.unidade.id) <= limite)
    .map((u) => ({ unidade: u, interessados: interessadosQueServem(u.unidade.id, linhas, vista).filter((x) => !x.quase).length,
      livreEm: vista.livreDesde(u.unidade.id) }))
    .filter((x) => x.interessados > 0)
    .sort((a, b) => a.livreEm.localeCompare(b.livreEm));
  return { porContactar, visitasPorRegistar, aAvisar, quartosLivres };
}
