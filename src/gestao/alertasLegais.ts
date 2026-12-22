/* Os alertas legais: a renovação dos contratos e a comunicação à Autoridade
   Tributária (caderno `docs/cadernos/2026-10-28-alertas-legais.md`, pedido do
   Bruno a 28 de outubro de 2026).

   Quatro alertas, contados para um dia e nunca guardados (decisões 3 e 4):
     - **decidir**: um contrato em vigor a 60 dias ou menos do termo, sem
       renovação automática, sem cessação e sem renovação; o prazo é o termo;
     - **expirado** (crítico): o mesmo, com o termo já passado, sem a saída
       registada e com a caução por acertar, e sem outro contrato da unidade
       depois dele — sem esta última, os contratos antigos do histórico, que
       acabaram sem nada registado, davam todos um alerta crítico;
     - **comunicarRenovacao**: uma renovação por aditamento sem o dia da
       comunicação; o prazo é o último dia do mês seguinte ao do aditamento;
     - **comunicarContrato**: um contrato em vigor que não nasceu de um
       aditamento, sem o dia da comunicação; o prazo é o último dia do mês
       seguinte ao do início (art. 60.º do Código do Imposto do Selo).
   Os dois últimos passam a urgentes a 7 dias do prazo, e ficam urgentes depois
   dele, até se marcar a comunicação.

   **A mesma regra está na base** (`privado.alertas_legais`, migração
   `20261028120105_alertas_legais_1.sql`), que é quem manda o email de cada
   manhã: mudar uma é mudar as duas. Conferiram-se a 28 de outubro de 2026, na
   demonstração e com vinte e cinco contratos inventados contra uma cópia só de
   leitura do corpo da função, e deram o mesmo (`contarAlertas`; na base, os tipos
   escrevem-se `comunicar_renovacao` e `comunicar_contrato`). Por isso a regra lê só o que a
   base também lê: o prazo (`fim`), o fim efectivo, a renovação, a saída e a
   liquidação em vigor, e a caução devolvida crua — que na app, com uma
   liquidação, se conta dela (`comACaucaoLiquidada`), e por isso a pergunta é
   "sem liquidação e sem devolução".

   Aqui vivem também as regras das três folhas (registar a renovação, marcar a
   comunicação e, nos alertas, o contrato cessado, que é a caducidade de sempre),
   com as frases da base, ditas antes junto ao campo. */

import type { Contrato } from "../dados/seed";
import { chegouAVigorar, fimEfectivo } from "../dados/seed";
import { diasDe, somarDias, somarMeses, ultimoDiaDoMes } from "../contratos/cessacao";
import { haQuantosDias, nomesDosTitulares, ondeFica } from "./contratos";
import { dia } from "./quartos";
import { isoEmLisboa } from "../lib/formato";
import type { Etiqueta } from "./quartos";
import type { LinhaDeContrato, VistaDaGestao } from "./dados";

/* --- A regra ------------------------------------------------------------------- */

export type TipoDoAlerta = "decidir" | "expirado" | "comunicarRenovacao" | "comunicarContrato";

/** A quantos dias do termo um contrato sem decisão passa a alerta. Os mesmos
 *  sessenta do "A terminar" da lista (`AVISO_DE_FIM_EM_DIAS`), e os da base. */
export const DIAS_PARA_DECIDIR = 60;

/** A quantos dias do prazo uma comunicação passa a urgente. */
export const DIAS_PARA_URGENTE = 7;

/** O que a regra lê de um contrato: o que a base também tem. */
export type ContratoDoAlerta = Pick<
  Contrato,
  "id" | "unidadeId" | "inicio" | "fim" | "terminaEm" | "renovaDe" | "renovaAutomaticamente" | "aditamentoEm"
  | "comunicadoAsFinancas" | "saida" | "liquidacao" | "caucaoDevolvida"
>;

/** Um alerta contado, sem palavras: o que a base também devolve. */
export type AlertaContado = {
  contratoId: string;
  tipo: TipoDoAlerta;
  /** "AAAA-MM-DD". */
  prazo: string;
  urgente: boolean;
};

/** O prazo da comunicação às Finanças de um contrato que começou, ou de uma
 *  alteração assinada, num dia: o último dia do mês seguinte. De 14 de outubro,
 *  30 de novembro. */
export const prazoDaComunicacao = (desde: string) => ultimoDiaDoMes(somarMeses(`${desde.slice(0, 7)}-01`, 1));

/** Se um contrato nasceu de um aditamento de renovação (`registar_renovacao`):
 *  é o mesmo contrato do anterior, com outra data de termo, e nas Finanças uma
 *  alteração. */
export const eRenovacaoPorAditamento = (c: Pick<Contrato, "aditamentoEm">) => c.aditamentoEm !== undefined;

/** Se uma renovação registada na ficha (`registar_renovacao`) foi a renovação
 *  automática do contrato anterior, e não um aditamento assinado: o anterior
 *  renovava-se sozinho (`renovaAutomaticamente`). Renova-se pela cláusula do
 *  próprio contrato, e por isso não há alteração a comunicar às Finanças; o dia
 *  que a base guarda (`aditamentoEm`) é o dia em que se renovou. Conta-se do
 *  anterior, e não da própria renovação, que pode ou não renovar-se sozinha no
 *  termo dela. Igual na base (`privado.alertas_legais`). */
export function eRenovacaoAutomatica(
  c: Pick<Contrato, "aditamentoEm" | "renovaDe">,
  contratos: readonly Pick<Contrato, "id" | "renovaAutomaticamente">[],
): boolean {
  if (c.aditamentoEm === undefined || !c.renovaDe) return false;
  return Boolean(contratos.find((x) => x.id === c.renovaDe)?.renovaAutomaticamente);
}

/** A origem de uma renovação registada na ficha, como as fichas a escrevem:
 *  "Renovação por aditamento, assinado a 14 Out 2026", ou "Renovou-se
 *  automaticamente a 1 Set 2026". */
export function textoDaRenovacaoRegistada(
  c: Pick<Contrato, "aditamentoEm" | "renovaDe">,
  contratos: readonly Pick<Contrato, "id" | "renovaAutomaticamente">[],
): string {
  if (!c.aditamentoEm) return "";
  return eRenovacaoAutomatica(c, contratos)
    ? `Renovou-se automaticamente a ${dia(c.aditamentoEm)}`
    : `Renovação por aditamento, assinado a ${dia(c.aditamentoEm)}`;
}

/** Os alertas de um conjunto de contratos num dia (`hoje`, o de Lisboa), pela
 *  ordem do prazo, e no mesmo prazo pelo contrato e pela ordem dos tipos. É a
 *  regra da base, linha a linha (`privado.alertas_legais`). `contratos` são os
 *  da organização: é contra eles que se procura a renovação e o contrato
 *  seguinte da mesma unidade. */
export function contarAlertas(contratos: readonly ContratoDoAlerta[], hoje: string): AlertaContado[] {
  /* Só os que chegaram a vigorar: um revogado antes de começar não renova nem
     segue ninguém, e não tem nada a comunicar. */
  const vigoraram = contratos.filter(chegouAVigorar);
  const alertas: AlertaContado[] = [];
  for (const c of vigoraram) {
    const renovado = vigoraram.some((r) => r.renovaDe === c.id);
    /* Depois do prazo, e não do fim efectivo: a regra só vale sem cessação. A
       partir do último dia, que pode ser o primeiro de quem entra (o dia da
       troca, `contratosQueSobrepoem`). */
    const seguido = vigoraram.some((d) => d.unidadeId === c.unidadeId && d.id !== c.id && d.inicio >= c.fim);
    const semDecisao = !c.renovaAutomaticamente && !c.terminaEm && !renovado && !seguido;
    if (semDecisao && c.inicio <= hoje && hoje <= c.fim && diasDe(hoje, c.fim) <= DIAS_PARA_DECIDIR) {
      alertas.push({ contratoId: c.id, tipo: "decidir", prazo: c.fim, urgente: false });
    }
    if (semDecisao && c.fim < hoje && !c.saida && !c.liquidacao && !c.caucaoDevolvida) {
      alertas.push({ contratoId: c.id, tipo: "expirado", prazo: c.fim, urgente: true });
    }
    /* Uma renovação automática não é uma alteração do contrato: não se comunica. */
    if (c.aditamentoEm && !c.comunicadoAsFinancas && !eRenovacaoAutomatica(c, contratos)) {
      const prazo = prazoDaComunicacao(c.aditamentoEm);
      alertas.push({ contratoId: c.id, tipo: "comunicarRenovacao", prazo, urgente: diasDe(hoje, prazo) <= DIAS_PARA_URGENTE });
    }
    if (!c.aditamentoEm && !c.comunicadoAsFinancas && c.inicio <= hoje && hoje <= fimEfectivo(c)) {
      const prazo = prazoDaComunicacao(c.inicio);
      alertas.push({ contratoId: c.id, tipo: "comunicarContrato", prazo, urgente: diasDe(hoje, prazo) <= DIAS_PARA_URGENTE });
    }
  }
  return alertas.sort(pelaOrdem);
}

const ORDEM_DOS_TIPOS: TipoDoAlerta[] = ["expirado", "decidir", "comunicarRenovacao", "comunicarContrato"];
const pelaOrdem = (a: AlertaContado, b: AlertaContado) =>
  a.prazo.localeCompare(b.prazo) || a.contratoId.localeCompare(b.contratoId)
  || ORDEM_DOS_TIPOS.indexOf(a.tipo) - ORDEM_DOS_TIPOS.indexOf(b.tipo);

/* --- O alerta com as palavras ------------------------------------------------------ */

/** O que se pode fazer a partir de um alerta (decisão 6): registar a renovação
 *  por aditamento, registar que o contrato cessou (a caducidade, o "não renovar"
 *  de sempre, com o efeito no termo) e marcar a comunicação às Finanças. */
export type AccaoDoAlerta = "registarRenovacao" | "contratoCessado" | "marcarComunicado";

const ACCOES: Record<TipoDoAlerta, AccaoDoAlerta[]> = {
  decidir: ["registarRenovacao", "contratoCessado"],
  expirado: ["registarRenovacao", "contratoCessado"],
  comunicarRenovacao: ["marcarComunicado"],
  comunicarContrato: ["marcarComunicado"],
};

/** O nome curto de cada alerta: o título na ficha do contrato, e o começo do
 *  apoio nas listas. */
export const TITULOS_DOS_ALERTAS: Record<TipoDoAlerta, string> = {
  decidir: "Decidir a renovação",
  expirado: "Contrato expirado sem decisão",
  comunicarRenovacao: "Comunicar a renovação à AT",
  comunicarContrato: "Comunicar o contrato à AT",
};

/** O ícone de cada alerta, nas listas: o contrato na renovação, o triângulo no
 *  expirado, e o recibo na comunicação, que é o que ela destrava. */
export const ICONES_DOS_ALERTAS: Record<TipoDoAlerta, string> = {
  decidir: "contract",
  expirado: "alertTriangle",
  comunicarRenovacao: "receipt",
  comunicarContrato: "receipt",
};

const A_DECIDIR: Etiqueta = { nome: "A decidir", classe: "o-badge o-badge--warning" };
const POR_COMUNICAR: Etiqueta = { nome: "Por comunicar", classe: "o-badge o-badge--warning" };
const URGENTE: Etiqueta = { nome: "Urgente", classe: "o-badge o-badge--danger" };
const CRITICO: Etiqueta = { nome: "Crítico", classe: "o-badge o-badge--danger" };

/** Um alerta como as páginas o mostram:
 *    `frase`     o que o alerta diz por inteiro, com o que fazer (a ficha e o
 *                email dizem-na assim);
 *    `titulo`    o nome curto do alerta (`TITULOS_DOS_ALERTAS`);
 *    `icone`     o do sprite (`ICONES_DOS_ALERTAS`);
 *    `quem`      os titulares, com os apelidos pela inicial, como o Painel os
 *                escreve;
 *    `apoio`     a linha de baixo numa lista: o nome do alerta e onde fica;
 *    `quando`    o prazo em dias: "faltam 12 dias", "hoje", "há 3 dias";
 *    `accoes`    o que se pode fazer a partir dele, pela ordem dos botões. */
export type AlertaLegal = AlertaContado & {
  chave: string;
  linha: LinhaDeContrato;
  contrato: Contrato;
  frase: string;
  etiqueta: Etiqueta;
  titulo: string;
  icone: string;
  quem: string;
  apoio: string;
  quando: string;
  /** Dias de hoje ao prazo: negativo quando já passou. */
  diasAteAoPrazo: number;
  accoes: AccaoDoAlerta[];
};

/** "Quarto 2 em Lavradio T3", ou só "Moita T2" numa casa arrendada inteira: o
 *  sítio a meio de uma frase. */
export const ondeNaFrase = (linha: Pick<LinhaDeContrato, "unidade" | "casa">) =>
  (linha.unidade.tipo === "quarto" ? `${linha.unidade.nome} em ${linha.casa.nome}` : linha.casa.nome);

/** O prazo em dias, a legenda de valor por baixo da etiqueta: "faltam 12 dias",
 *  "falta 1 dia", "hoje", "há 3 dias". */
export function quandoDoPrazo(prazo: string, hoje: string): string {
  const dias = diasDe(hoje, prazo);
  if (dias === 0) return "hoje";
  if (dias < 0) return haQuantosDias(-dias);
  return dias === 1 ? "falta 1 dia" : `faltam ${dias} dias`;
}

/** A frase de um alerta, nas palavras do pedido do Bruno. */
export function fraseDoAlerta(
  tipo: TipoDoAlerta,
  linha: Pick<LinhaDeContrato, "unidade" | "casa" | "titulares" | "contrato">,
  prazo: string,
): string {
  const quem = nomesDosTitulares(linha.titulares);
  const onde = ondeNaFrase(linha);
  const termo = dia(linha.contrato.fim);
  switch (tipo) {
    case "decidir":
      return `O contrato de ${quem}, ${onde}, termina a ${termo}. Decida se renova. Se sim, assine o aditamento de `
        + "renovação antes desta data.";
    case "expirado":
      return `O contrato de ${quem} terminou a ${termo} e não há renovação registada. Se o inquilino continua na casa, `
        + "formalize já a renovação ou a saída: sem isso, o contrato pode considerar-se renovado por lei e os recibos "
        + "ficam bloqueados na AT.";
    case "comunicarRenovacao":
      return `Renovação do contrato de ${quem} por comunicar à AT. Prazo: ${dia(prazo)}. Portal das Finanças > `
        + `Contratos > Comunicar Alteração > nova data de termo ${termo}.`;
    case "comunicarContrato":
      return `Contrato de ${quem}, ${onde}, por comunicar à AT. Prazo: ${dia(prazo)}. Portal das Finanças > Contratos > `
        + "Registar Contrato.";
  }
}

/** A etiqueta de um alerta: "A decidir", "Por comunicar" ou, a 7 dias do prazo e
 *  depois dele, "Urgente", e "Crítico" num contrato expirado. */
export function etiquetaDoAlerta(a: Pick<AlertaContado, "tipo" | "urgente">): Etiqueta {
  if (a.tipo === "expirado") return CRITICO;
  if (a.tipo === "decidir") return A_DECIDIR;
  return a.urgente ? URGENTE : POR_COMUNICAR;
}

/** O dia de hoje em Lisboa, que é o da base (`now() at time zone
 *  'Europe/Lisbon'`, em `privado.alertas_legais` e nas recusas das funções). O
 *  `hoje` da vista é o dia do aparelho: num aparelho a leste de Lisboa, perto da
 *  meia-noite, a folha propunha um dia que a base recusava como "depois de hoje".
 *  Os alertas e as folhas deles contam com este. */
export const hojeEmLisboa = () => isoEmLisboa(new Date()).slice(0, 10);

/** Os alertas da organização, para hoje, pela ordem do prazo (e, no mesmo prazo,
 *  pelo contrato). Um contrato que não está na vista (de uma casa que não se
 *  gere) não tem alerta. `hoje` é o de Lisboa (`hojeEmLisboa`), como na base. */
export function alertasLegais(
  vista: Pick<VistaDaGestao, "contratos">,
  hoje: string = hojeEmLisboa(),
): AlertaLegal[] {
  const linhas = new Map(vista.contratos.map((l) => [l.contrato.id, l]));
  return contarAlertas(vista.contratos.map((l) => l.contrato), hoje).flatMap((a): AlertaLegal[] => {
    const linha = linhas.get(a.contratoId);
    if (!linha) return [];
    const titulo = TITULOS_DOS_ALERTAS[a.tipo];
    return [{
      ...a,
      chave: `${a.tipo}-${a.contratoId}`,
      linha,
      contrato: linha.contrato,
      frase: fraseDoAlerta(a.tipo, linha, a.prazo),
      etiqueta: etiquetaDoAlerta(a),
      titulo,
      icone: ICONES_DOS_ALERTAS[a.tipo],
      quem: nomesDosTitulares(linha.titulares, true),
      apoio: `${titulo} · ${ondeFica(linha)}`,
      quando: quandoDoPrazo(a.prazo, hoje),
      diasAteAoPrazo: diasDe(hoje, a.prazo),
      accoes: ACCOES[a.tipo],
    }];
  });
}

/** Os alertas de um contrato, para a ficha dele, pela ordem do prazo. */
export const alertasDoContrato = (
  vista: Pick<VistaDaGestao, "contratos">,
  contratoId: string,
  hoje: string = hojeEmLisboa(),
) => alertasLegais(vista, hoje).filter((a) => a.contratoId === contratoId);

/* --- As folhas ------------------------------------------------------------------- */

/* Um dia que existe, em "AAAA-MM-DD": o 31 de abril não passa. */
const DIA = /^(\d{4})-(\d{2})-(\d{2})$/;
function diaQueExiste(iso: string): boolean {
  const m = DIA.exec(iso);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toISOString().slice(0, 10) === iso;
}

/** Se um contrato se pode renovar por aditamento: chegou a vigorar, já começou
 *  (o aditamento não é anterior ao início nem posterior a hoje), não tem a
 *  cessação nem a saída registadas e não tem renovação. Com as chaves entregues
 *  não se renova: a caução passava para a renovação e a pendência dela sumia
 *  (o `registar_saida` recusa o caminho contrário). Um com outro contrato da
 *  unidade depois dele pode, mas a base recusa a sobreposição, e a folha di-lo
 *  (`problemaDaRenovacao`). */
export const podeRegistarRenovacao = (linha: Pick<LinhaDeContrato, "contrato" | "situacao" | "renovadoPor">) =>
  chegouAVigorar(linha.contrato) && linha.situacao !== "porComecar" && !linha.contrato.terminaEm
  && !linha.contrato.saida && !linha.renovadoPor;

/** A nova data de termo que a folha propõe: um ano a partir do dia a seguir ao
 *  prazo. Num contrato que acaba no fim de um mês é o último dia do mesmo mês,
 *  um ano depois (31 Ago 2026, 31 Ago 2027; 28 Fev 2027, 29 Fev 2028). */
export const novoTermoProposto = (anterior: Pick<Contrato, "fim">) =>
  somarDias(somarMeses(somarDias(anterior.fim, 1), 12), -1);

export type CampoDaRenovacao = "contrato" | "aditamento" | "novoFim";

/** O que impede registar a renovação, campo a campo, com as frases da base
 *  (`registar_renovacao`): `contrato` é o que não depende do que se escreveu.
 *  `contratos` são os da organização: é contra eles que se procura a renovação
 *  que já houver e a sobreposição a outro contrato da unidade. `hoje` é o dia de
 *  Lisboa. */
export function errosDaRenovacao(
  anterior: Contrato,
  aditamento: string,
  novoFim: string,
  hoje: string,
  contratos: readonly Contrato[],
): Partial<Record<CampoDaRenovacao, string>> {
  const erros: Partial<Record<CampoDaRenovacao, string>> = {};
  const vigoraram = contratos.filter(chegouAVigorar);
  const renovacao = vigoraram.find((x) => x.renovaDe === anterior.id);
  if (!chegouAVigorar(anterior)) erros.contrato = "Este contrato não chegou a começar: não se renova.";
  else if (anterior.terminaEm) {
    erros.contrato = `Este contrato tem a cessação registada, a acabar a ${dia(anterior.terminaEm)}. Para o renovar, `
      + "desfaça primeiro a cessação.";
  } else if (anterior.saida) {
    erros.contrato = `Este contrato tem a saída registada, com as chaves entregues a ${dia(anterior.saida.chavesEm)}: `
      + "já não se renova. Para o renovar, desfaça primeiro a saída.";
  } else if (renovacao) {
    erros.contrato = `Este contrato já tem uma renovação registada, a começar a ${dia(renovacao.inicio)}.`;
  }

  /* Num contrato que se renova sozinho não há aditamento: o dia é o em que se
     renovou, e as frases dizem-no (as da base, pela mesma escolha). */
  const sozinho = Boolean(anterior.renovaAutomaticamente);
  if (!aditamento) {
    erros.aditamento = sozinho
      ? "Escreva o dia em que o contrato se renovou."
      : "Escreva o dia em que se assinou o aditamento.";
  } else if (!diaQueExiste(aditamento)) {
    erros.aditamento = sozinho ? "O dia da renovação não se lê." : "O dia do aditamento não se lê.";
  } else if (aditamento > hoje) {
    erros.aditamento = sozinho
      ? "A renovação não pode ter acontecido depois de hoje."
      : "O aditamento não pode ter sido assinado depois de hoje.";
  } else if (aditamento < anterior.inicio) {
    erros.aditamento = sozinho
      ? `A renovação não pode ser anterior ao início do contrato, a ${dia(anterior.inicio)}.`
      : `O aditamento não pode ser anterior ao início do contrato, a ${dia(anterior.inicio)}.`;
  }

  const comeca = somarDias(anterior.fim, 1);
  if (!novoFim) erros.novoFim = "Escreva a nova data de termo.";
  else if (!diaQueExiste(novoFim)) erros.novoFim = "A nova data de termo não se lê.";
  else if (novoFim <= anterior.fim) {
    erros.novoFim = `A nova data de termo tem de ser depois do prazo de agora, a ${dia(anterior.fim)}.`;
  } else if (novoFim > somarMeses(comeca, 360)) erros.novoFim = "A renovação vai até 30 anos.";
  else {
    /* A regra da sobreposição de sempre (`contratosQueSobrepoem`): o último dia
       de um contrato pode ser o primeiro do seguinte, que é o dia da troca. */
    const outro = vigoraram
      .filter((x) => x.unidadeId === anterior.unidadeId && x.id !== anterior.id
        && x.inicio < novoFim && comeca < (fimEfectivo(x) > x.inicio ? fimEfectivo(x) : somarDias(x.inicio, 1)))
      .sort((a, b) => a.inicio.localeCompare(b.inicio))[0];
    if (outro) {
      erros.novoFim = `A unidade já tem outro contrato de ${dia(outro.inicio)} a ${dia(fimEfectivo(outro))}: a `
        + "renovação sobrepunha-se.";
    }
  }
  return erros;
}

/** A primeira razão por que a renovação não se regista, pela ordem da base, ou
 *  `null` quando se regista. */
export function problemaDaRenovacao(
  anterior: Contrato,
  aditamento: string,
  novoFim: string,
  hoje: string,
  contratos: readonly Contrato[],
): string | null {
  const erros = errosDaRenovacao(anterior, aditamento, novoFim, hoje, contratos);
  return erros.contrato ?? erros.aditamento ?? erros.novoFim ?? null;
}

/** O que impede marcar a comunicação às Finanças num dia, com as frases da base
 *  (`registar_comunicacao_as_financas`), ou `null` quando se marca. Numa
 *  renovação por aditamento, a comunicação é a da alteração, que não vem antes do
 *  aditamento; num importado, não vem antes de se celebrar. Para a tirar não há
 *  dia: `registarComunicacaoAsFinancas(id, null)`. */
export function problemaDaComunicacao(
  contrato: Pick<Contrato, "aditamentoEm" | "celebradoEm">,
  diaEscrito: string,
  hoje: string,
): string | null {
  if (!diaEscrito) return "Escreva o dia em que se comunicou às Finanças.";
  if (!diaQueExiste(diaEscrito)) return "O dia da comunicação não se lê.";
  if (diaEscrito > hoje) return "A comunicação não pode ter sido feita depois de hoje.";
  if (contrato.aditamentoEm && diaEscrito < contrato.aditamentoEm) {
    return `A alteração não pode ter sido comunicada antes de se assinar o aditamento, a ${dia(contrato.aditamentoEm)}.`;
  }
  if (contrato.celebradoEm && diaEscrito < contrato.celebradoEm) {
    return `O contrato não pode ter sido comunicado antes de se celebrar, a ${dia(contrato.celebradoEm)}.`;
  }
  return null;
}
