import type { BlocoDoDocumento, Peca } from "../contratacao/documento";
import type { Casa, Contrato, EntidadeGestora, Inquilino, MeioDaComunicacao, Pagamento, Proprietario, Unidade } from "../dados/seed";
import { acabouEm, chegouAVigorar, moradaComLocalidade, moradaCompleta } from "../dados/seed";
import { nomesDosTitulares } from "../gestao/contratos";
import type { Empresa } from "../empresas/modelo";
import { dia } from "../gestao/quartos";
import { euros } from "../lib/formato";
import { abatimentosDaCaucao, contasDaCaucao, rendasNaLiquidacao } from "./caucao";
import type { TextosDoContrato } from "./cessacao";

/** A liquidação da caução por escrito, para o inquilino (caderno
 *  `docs/cadernos/2026-10-12-terminar-e-renovar.md`, secção 4): o PDF e o
 *  email. **É a discriminação escrita e fundamentada de cada dedução** que o
 *  10.7 do regulamento de quarto pede, e a justificação por escrito do 15.3 da
 *  casa inteira: as partes, o contrato e a saída, cada parcela com o que a
 *  funda e o valor, o que a caução cobre, o valor congelado e até quando, o que
 *  se devolve, até quando e para que conta, o que fica em dívida — o resto das
 *  rendas que a caução só cobre em parte, e o que não é renda, com o dia em que
 *  se pagou, quando já se pagou —, as devoluções já feitas e o acerto dos
 *  consumos.
 *
 *  Funções puras, sem React e sem a loja: as contas são as de
 *  `contasDaCaucao`, e aqui só se escrevem. **As cláusulas só se citam quando
 *  o texto é o da Hooses** (`TextosDoContrato`): o 10.5, o 10.6 e o 10.7 com o
 *  regulamento de quarto da Hooses, o 15.3 e o 15.4 com o contrato de casa
 *  inteira da Hooses. As bases das parcelas são as que o gestor gravou, e
 *  escrevem-se como vieram.
 *
 *  A app não tem a conta do inquilino: a devolução vai "para a conta que o
 *  Arrendatário indicar", que é a frase do 15.3, e o email pede-lha. O que fica
 *  em dívida paga-se para a conta da renda da casa, que é a do Senhorio. */

const cent = (v: number) => Math.round(v * 100);
const emEuros = (c: number) => euros(c / 100);

/** "retém-se 1,00 €", e "retêm-se" com qualquer outro valor: um euro é o único
 *  singular. */
const conforme = (c: number, singular: string, plural: string) => (c === 100 ? singular : plural);

/** "a, b e c". */
const juntar = (partes: readonly string[]) =>
  (partes.length <= 1 ? partes[0] ?? "" : `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}`);

/** "a, NIF 1, e b, NIF 2": quando cada parte já leva vírgulas, o "e" também. */
const juntarComVirgulas = (partes: readonly string[]) =>
  (partes.length <= 1 ? partes[0] ?? "" : `${partes.slice(0, -1).join(", ")}, e ${partes[partes.length - 1]}`);

/** Um número que não parte ao fim da linha, no PDF: o NIF e o telefone, que
 *  partidos a meio deixavam de se ler como um número. O PDF só parte nos
 *  espaços (`contratacao/pdf/motor.tsx`). O IBAN parte, que é mais comprido. */
const semPartir = (t: string) => t.trim().replace(/ /g, "\u00A0");

const comMaiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const comPonto = (t: string) => (/[.!?…]$/.test(t.trim()) ? t.trim() : `${t.trim()}.`);
const semPonto = (t: string) => t.trim().replace(/\.$/, "");

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro",
  "novembro", "dezembro"];
const mesPorExtenso = (mes: string) => `${MESES[Number(mes.slice(5, 7)) - 1]} de ${mes.slice(0, 4)}`;

const MEIOS_EM_FRASE: Record<MeioDaComunicacao, string> = {
  email: "por email",
  "carta-registada": "por carta registada",
  "em-mao": "em mão",
  outro: "por outro meio",
};

/** Uma base só de números ("15.3", "13.3 e 15.3") é do contrato, que é o que
 *  as cláusulas de casa inteira citam sem mais nada; num PDF lido fora da app,
 *  diz-se de quê. Uma base escrita à mão, ou que já diz de onde é, fica como
 *  veio. */
const SO_NUMEROS = /^\d+(\.\d+)*(\s*(,|;|e)\s*\d+(\.\d+)*)*$/;
const baseEscrita = (base: string) => (SO_NUMEROS.test(base.trim()) ? `${base.trim()} do contrato` : base.trim());

/* --- O que entra --------------------------------------------------------------------- */

/** O que a liquidação escrita lê: a linha do contrato da vista da gestão (o
 *  contrato, com a liquidação, a saída, a cessação e as devoluções; a unidade,
 *  a casa e os titulares), os proprietários da casa, a entidade gestora, o nome
 *  com que a gestão assina (`nomeDaGestora`) e de que textos é o contrato
 *  (`textosDoContrato`). */
export type ContratoParaALiquidacaoEscrita = {
  contrato: Contrato;
  unidade: Pick<Unidade, "nome" | "tipo">;
  casa: Pick<Casa, "nome" | "morada" | "codigoPostal" | "localidade" | "contaDaRenda">;
  titulares: readonly Pick<Inquilino, "nome" | "email" | "nif">[];
  proprietarios: readonly Pick<Proprietario, "nome" | "nif">[];
  entidadeGestora: EntidadeGestora;
  gestora: string;
  textos: TextosDoContrato;
  /** Os pagamentos do contrato, com a regra do dia 8 e as marcas, para dizer o
   *  resto de uma renda coberta em parte que já se pagou; sem eles, conta-se
   *  todo por pagar. */
  pagamentos?: readonly Pagamento[];
  /** A empresa arrendatária, num contrato com empresa (`LinhaDeContrato.empresa`):
   *  `null` quando ela já não está na loja. Sem empresa, não existe. A caução
   *  pagou-a ela, e é a ela que a liquidação se escreve e se manda (caderno da
   *  empresa arrendatária, decisão 7): a Arrendatária é a empresa, os titulares
   *  são os residentes, e o email vai para o contacto dela, e nunca para eles.
   *  Uma empresa que já não está na loja escreve-se como uma falta, e o email
   *  fica sem destinatário. */
  empresa?: Pick<Empresa, "firma" | "nipc" | "sede" | "codigoPostal" | "localidade" | "contactoNome" | "email"> | null;
};

/** "Liquidação da caução - Quarto 3 - Barreiro T4 - Rita Cardoso": o nome do
 *  ficheiro, sem a extensão, e o título do PDF. Com hífens, como o do
 *  contrato. Num contrato com empresa, a firma no lugar dos residentes, como o
 *  nome do ficheiro do contrato. */
export function nomeDoFicheiroDaLiquidacao(dados: {
  unidade: { nome: string };
  casa: { nome: string };
  titulares: readonly { nome: string }[];
  empresa?: { firma: string } | null;
}): string {
  const partes = ["Liquidação da caução", dados.unidade.nome, dados.casa.nome];
  if (dados.empresa) partes.push(dados.empresa.firma);
  else if (dados.empresa === undefined && dados.titulares.length > 0) partes.push(nomesDosTitulares(dados.titulares));
  return partes.join(" - ");
}

/** A frase que escreve a falta da empresa que já não está na loja, no lugar da
 *  identificação dela. */
const FALTA_A_EMPRESA = "Falta a identificação da empresa arrendatária, que já não está entre as da organização.";

/* --- O que sai ----------------------------------------------------------------------- */

/** Uma linha das contas, com o valor já escrito; `forte` no que se devolve e
 *  no que fica em dívida. */
export type LinhaDasContas = { rotulo: string; valor: string; forte: boolean };

export type ParcelaEscritaNoDocumento = {
  descricao: string;
  /** A base e o motivo: "Renda devida até ao dia em que o contrato acaba (10.4
   *  do regulamento)." */
  fundamento: string;
  valor: string;
  /** O que a caução cobre dela; só se escreve quando alguma não fica coberta
   *  por inteiro. */
  coberto: string;
};

export type DocumentoDaLiquidacao = {
  /** O nome do ficheiro e o título do PDF. */
  nome: string;
  /** O autor do PDF, e quem assina o email: o nome da gestora. */
  autor: string;
  /** O nome da unidade e o da casa, para o assunto do email. */
  unidade: string;
  casa: string;
  /** "Quarto 3 · Barreiro T4 · Rua …, Barreiro", por baixo do título. */
  deQue: string;
  liquidadaEm: string;
  /** A frase do essencial: o que se retém, o que fica congelado e o que se
   *  devolve. */
  essencial: string;
  /** De que é este documento, com a cláusula que o pede. */
  porque: string;
  partes: { rotulo: string; texto: string }[];
  contrato: { rotulo: string; texto: string }[];
  parcelas: ParcelaEscritaNoDocumento[];
  /** Se alguma parcela fica por cobrir: então há a coluna do que a caução
   *  cobre. */
  porCobrir: boolean;
  totalDasParcelas: string;
  totalCoberto: string;
  contas: LinhaDasContas[];
  /** A devolução, o valor congelado e o acerto, cada um numa frase. */
  devolucao: string[];
  /** O que fica em dívida, com a conta para onde se paga; `null` sem dívida. */
  divida: string | null;
  devolucoes: { dia: string; valor: string; nota: string }[];
  /** O que falta devolver depois das devoluções, ou que está acertada. */
  depoisDasDevolucoes: string | null;
  notas: string[];
  /** Para o email. */
  destinatarios: { nome: string; email: string }[];
  /** "do Quarto 3 (Barreiro T4)", "da casa Moita T2". */
  doQueSeArrenda: string;
  acabouEm: string;
  /** O que o email pede ou diz no fim, antes dos cumprimentos. */
  paraOEmail: string[];
};

/** A liquidação escrita de um contrato liquidado; `null` sem liquidação. */
export function documentoDaLiquidacao(e: ContratoParaALiquidacaoEscrita): DocumentoDaLiquidacao | null {
  const { contrato: c, unidade, casa, titulares, proprietarios, entidadeGestora: g, gestora, textos } = e;
  const l = c.liquidacao;
  const contas = contasDaCaucao(c);
  if (!l || !contas) return null;

  const quarto = textos.tipo === "quarto";
  const doRegulamento = quarto && textos.regulamentoDaHooses;
  const doContrato = !quarto && textos.contratoDaHooses;
  /* Num contrato com empresa, a Arrendatária é ela, uma só, e os verbos vão no
     singular, por muitos residentes que haja. */
  const comEmpresa = e.empresa !== undefined;
  const varios = !comEmpresa && titulares.length > 1;
  const oArrendatario = comEmpresa ? "a Arrendatária" : varios ? "os Arrendatários" : "o Arrendatário";

  /* As contas em cêntimos, como as de `contasDaCaucao`. */
  const caucao = cent(contas.caucao);
  const pedido = cent(contas.pedido);
  const retido = cent(contas.retido);
  const congelado = cent(contas.congelado);
  /* Os acertos do valor congelado (caderno das contas do excedente, decisão
     13): o excedente líquido deles, se já se devolveu o resto do congelado, e o
     que passou dele, que é dívida de consumos. */
  const excedente = cent(contas.excedenteDosAcertos);
  const liberta = l.acertos.some((a) => a.liberta);
  const excedenteCoberto = cent(contas.excedenteCoberto);
  const agora = caucao - retido - congelado;
  const doCongelado = liberta ? congelado - excedenteCoberto : 0;
  const aMenos = Math.max(0, -excedente);
  const dividaDasParcelas = Math.max(0, pedido - caucao);
  const dividaDoAcerto = cent(contas.consumosAcimaDoCongelado) + cent(contas.consumosDevolvidosAMais);
  const emDivida = cent(contas.emDivida) + dividaDoAcerto;
  /* A dívida das rendas de um mês deve-se nesse mês, como as outras rendas; a
     de fora delas paga-se à parte, por registos (`Contrato.dividasPagas`). */
  const dividaFora = cent(contas.dividaForaDasRendas);
  /* O resto das rendas cobertas em parte que já se pagou, mês a mês: deixa de se
     pedir. */
  const restoPagoEm = new Map<string, string>();
  for (const [mes, r] of rendasNaLiquidacao(c)) {
    const p = e.pagamentos?.find((x) => x.mes === mes);
    if (cent(r.valor) > cent(r.coberto) && p?.data && p.estado === "pago" && !p.abatidoNaCaucao) restoPagoEm.set(mes, p.data);
  }
  const restoPago = [...rendasNaLiquidacao(c)].reduce(
    (soma, [mes, r]) => soma + (restoPagoEm.has(mes) ? Math.max(0, cent(r.valor) - cent(r.coberto)) : 0), 0);
  const dividaDasRendas = cent(contas.emDivida) - dividaFora;
  /* O que já se pagou da dívida fora das rendas, e quando. */
  const pagosDaSaida = (c.dividasPagas ?? []).filter((d) => d.origem === "saida").sort((a, b) => a.data.localeCompare(b.data));
  const pagoDaSaida = dividaFora > 0 ? Math.min(dividaFora, cent(contas.dividaPaga)) : 0;
  const pagosDosConsumos = (c.dividasPagas ?? []).filter((d) => d.origem === "consumos" && d.valor > 0);
  const pagoDosConsumos = Math.min(dividaDoAcerto, pagosDosConsumos.reduce((t, d) => t + cent(d.valor), 0));
  const devolvido = cent(contas.devolvido);
  const falta = cent(contas.falta);

  const deQue = [unidade.nome, casa.nome, moradaComLocalidade(casa)].filter(Boolean).join(" · ");
  const doQueSeArrenda = unidade.tipo === "casa" ? `da casa ${casa.nome}` : `do ${unidade.nome} (${casa.nome})`;
  const ultimoDia = acabouEm(c);

  /* O essencial. */
  const oQueSeFaz = [
    retido > 0 ? `${conforme(retido, "retém-se", "retêm-se")} ${emEuros(retido)}` : null,
    congelado > 0
      ? `${conforme(congelado, "fica congelado", "ficam congelados")} ${emEuros(congelado)} para os consumos por facturar`
      : null,
    agora > 0 ? `${conforme(agora, "devolve-se", "devolvem-se")} ${emEuros(agora)}` : null,
  ].filter((x): x is string => x !== null);
  let essencial = caucao > 0 && retido === caucao
    ? `A caução de ${emEuros(caucao)} fica retida por inteiro.`
    : oQueSeFaz.length > 0
      ? `Da caução de ${emEuros(caucao)}, ${juntar(oQueSeFaz)}.`
      : `A caução era de ${emEuros(caucao)}.`;
  if (dividaDasParcelas > 0) {
    essencial += ` As deduções passam a caução em ${emEuros(dividaDasParcelas)}, que ${
      conforme(dividaDasParcelas, "fica", "ficam")} em dívida.`;
  }

  const porque = doRegulamento
    ? "Cada dedução vai abaixo com a razão e o ponto que a funda: é a discriminação escrita e fundamentada que o "
      + "10.7 do regulamento pede."
    : doContrato
      ? "Cada dedução vai abaixo com a razão e a cláusula que a funda: é a justificação por escrito que o 15.3 do "
        + "contrato pede."
      : "Cada dedução vai abaixo com a razão que a funda.";

  /* As partes. */
  const comNif = (p: { nome: string; nif?: string }) => (p.nif?.trim() ? `${p.nome}, ${semPartir(`NIF ${p.nif}`)}` : p.nome);
  const nomes = (lista: readonly { nome: string; nif?: string }[]) =>
    comPonto((lista.some((p) => p.nif?.trim()) ? juntarComVirgulas : juntar)(lista.map(comNif)));
  const partes: DocumentoDaLiquidacao["partes"] = [];
  if (proprietarios.length > 0) partes.push({ rotulo: "Senhorio", texto: nomes(proprietarios) });
  if (comEmpresa) {
    const em = e.empresa;
    const sede = em ? [em.sede?.trim(), [em.codigoPostal?.trim(), em.localidade?.trim()].filter(Boolean).join(" ")]
      .filter(Boolean).join(", ") : "";
    partes.push({
      rotulo: "Arrendatária",
      texto: em
        ? comPonto([
          em.firma,
          em.nipc?.trim() ? semPartir(`NIPC ${em.nipc}`) : null,
          sede ? `com sede em ${sede}` : null,
        ].filter((x): x is string => Boolean(x)).join(", "))
        : FALTA_A_EMPRESA,
    });
    if (titulares.length > 0) {
      partes.push({
        rotulo: titulares.length > 1 ? "Residentes" : "Residente",
        texto: comPonto(juntar(titulares.map((t) => t.nome))),
      });
    }
  } else if (titulares.length > 0) {
    partes.push({ rotulo: varios ? "Arrendatários" : "Arrendatário", texto: nomes(titulares) });
  }
  const daGestora = textoDaGestora(g);
  if (daGestora) partes.push({ rotulo: "Entidade gestora", texto: daGestora });

  /* O contrato e a saída. */
  const locado = unidade.tipo === "casa"
    ? `Casa ${casa.nome}, arrendada inteira, ${moradaCompleta(casa)}.`
    : `${unidade.nome} da casa ${casa.nome}, ${moradaCompleta(casa)}.`;
  const linhasDoContrato: DocumentoDaLiquidacao["contrato"] = [
    { rotulo: "Locado", texto: locado },
    { rotulo: "Prazo", texto: `De ${dia(c.inicio)} a ${dia(c.fim)}.` },
    { rotulo: "Como acabou", texto: comoAcabou(c, comEmpresa ? "pela Arrendatária" : varios ? "pelos Arrendatários" : "pelo Arrendatário", ultimoDia) },
    {
      rotulo: "Caução",
      texto: `${emEuros(caucao)}${c.caucaoRecebidaEm ? `, recebida a ${dia(c.caucaoRecebidaEm)}` : ""}.`,
    },
  ];
  const s = c.saida;
  if (s) {
    const chaves = `Chaves entregues a ${dia(s.chavesEm)}${s.chavesTodas
      ? ", todas, com as cópias"
      : ", faltando algumas das que foram entregues no início"}.`;
    const vistoria = s.vistoriaEm
      ? ` Vistoria de saída a ${dia(s.vistoriaEm)}${s.presentes?.trim() ? `, com a presença de ${semPonto(s.presentes)}` : ""}.`
      : " Sem vistoria de saída registada.";
    linhasDoContrato.push({ rotulo: "Saída", texto: chaves + vistoria });
  }

  /* As parcelas, pela ordem em que a caução as cobre. */
  const parcelas = contas.cobertas.map(({ parcela: p, coberto }): ParcelaEscritaNoDocumento => {
    const base = p.base?.trim() ? baseEscrita(p.base) : null;
    const motivo = p.motivo?.trim() && p.motivo.trim() !== p.descricao.trim() ? p.motivo.trim() : null;
    const fundamento = motivo && base
      ? `${semPonto(motivo)} (${base}).`
      : motivo
        ? comPonto(motivo)
        : base
          ? `${comMaiuscula(base)}.`
          : "";
    return { descricao: p.descricao, fundamento, valor: euros(p.valor), coberto: euros(coberto) };
  });
  const porCobrir = contas.cobertas.some(({ parcela, coberto }) => cent(coberto) < cent(parcela.valor));

  /* As contas. */
  const linhasDasContas: LinhaDasContas[] = [{ rotulo: "Caução", valor: emEuros(caucao), forte: false }];
  if (dividaDasParcelas > 0) {
    linhasDasContas.push(
      { rotulo: "Deduções, somadas", valor: emEuros(pedido), forte: false },
      { rotulo: "Retido da caução", valor: emEuros(retido), forte: false },
    );
  } else {
    linhasDasContas.push({ rotulo: "Retido pelas deduções", valor: emEuros(retido), forte: false });
  }
  if (congelado > 0) {
    linhasDasContas.push({
      rotulo: `Congelado para os consumos por facturar${l.congeladoAte ? `, até ${dia(l.congeladoAte)}` : ""}`,
      valor: emEuros(congelado),
      forte: false,
    });
  }
  linhasDasContas.push({
    rotulo: `A devolver${l.devolverAte && agora > 0 ? `, até ${dia(l.devolverAte)}` : ""}`,
    valor: emEuros(agora),
    forte: true,
  });
  for (const a of l.acertos) {
    linhasDasContas.push({
      rotulo: `Consumos ${a.excedente < 0 ? "pagos a mais" : "acima do limite"}, no acerto de ${dia(a.em)}`,
      valor: emEuros(cent(a.excedente)),
      forte: false,
    });
  }
  if (liberta && congelado > 0) {
    linhasDasContas.push({ rotulo: "A devolver do valor congelado", valor: emEuros(doCongelado), forte: true });
  }
  if (aMenos > 0) {
    linhasDasContas.push({ rotulo: "A devolver dos consumos pagos a mais", valor: emEuros(aMenos), forte: true });
  }
  if (emDivida > 0) linhasDasContas.push({ rotulo: "Em dívida, a pagar à parte", valor: emEuros(emDivida), forte: true });
  if (pagoDaSaida + pagoDosConsumos > 0) {
    const ultimo = [...pagosDaSaida, ...pagosDosConsumos].map((d) => d.data).sort().pop();
    linhasDasContas.push({
      rotulo: `Já pago${ultimo ? `, até ${dia(ultimo)}` : ""}${dividaDasRendas > 0 ? ", fora das rendas" : ""}`,
      valor: emEuros(pagoDaSaida + pagoDosConsumos),
      forte: false,
    });
  }
  if (restoPago > 0) linhasDasContas.push({ rotulo: "Já pago, das rendas", valor: emEuros(restoPago), forte: false });
  if (devolvido > 0) {
    linhasDasContas.push({ rotulo: "Já devolvido", valor: emEuros(devolvido), forte: false });
    if (falta > 0) linhasDasContas.push({ rotulo: "Falta devolver", valor: emEuros(falta), forte: true });
  }

  /* A devolução, o valor congelado e o acerto. */
  const indicar = varios ? "indicarem" : "indicar";
  const devolucao: string[] = [];
  if (agora > 0) {
    devolucao.push(`${comMaiuscula(conforme(agora, "devolve-se", "devolvem-se"))} ${emEuros(agora)} por transferência `
      + `bancária, para a conta que ${oArrendatario} ${indicar}${l.devolverAte ? `, até ${dia(l.devolverAte)}` : ""}${
        doRegulamento ? " (10.7 do regulamento)" : doContrato ? " (15.3 do contrato)" : ""}.`);
  } else if (congelado > 0) {
    devolucao.push("Por agora não se devolve nada: o que as deduções deixam da caução fica congelado para os consumos "
      + "por facturar.");
  } else {
    devolucao.push("Não há nada a devolver: as deduções levam a caução inteira.");
  }
  if (congelado > 0) {
    const umaProvisao = cent(c.provisaoDeConsumos) === congelado;
    let frase = `${comMaiuscula(conforme(congelado, "fica congelado", "ficam congelados"))} ${emEuros(congelado)}${
      umaProvisao ? ", uma mensalidade da provisão de consumos," : ""} ${doRegulamento
      ? "para cobrir o consumo acima do plafond que se facture depois da saída"
      : "para os consumos por facturar"}${l.congeladoAte ? `, até ${dia(l.congeladoAte)} no máximo` : ""}${
      doRegulamento ? " (10.6 do regulamento)" : ""}.`;
    if (l.congeladoMotivo?.trim()) frase += ` ${comPonto(l.congeladoMotivo)}`;
    if (!liberta) {
      frase += ` Quando os meses de consumos por fechar fecharem, faz-se o acerto, e o que sobrar devolve-se${
        doRegulamento ? " em 10 dias" : ""}, para a mesma conta.`;
    }
    devolucao.push(frase);
  }
  if (l.acertos.length > 0) {
    /* Os acertos, um a um, com o que cada um apurou dos meses que fecharam
       depois da liquidação (2.3 do regulamento: a discriminação). */
    const cada = l.acertos.map((a) => `a ${dia(a.em)}, com ${emEuros(Math.abs(cent(a.excedente)))} ${
      a.excedente < 0 ? "pagos a mais" : "acima do limite"}`);
    let frase = `${l.acertos.length === 1 ? "O acerto dos consumos fez-se" : "Os acertos dos consumos fizeram-se"} ${
      juntar(cada)}, na parte deste contrato.`;
    if (excedente > 0 && excedente <= congelado) {
      frase += ` ${comMaiuscula(conforme(excedente, "retém-se", "retêm-se"))} ${emEuros(excedente)} do valor congelado`
        + (liberta
          ? (doCongelado > 0 ? `; ${conforme(doCongelado, "devolve-se", "devolvem-se")} ${emEuros(doCongelado)}, o que sobra.`
            : ", que o leva inteiro.")
          : "; o resto continua congelado.");
    } else if (excedente > congelado) {
      frase += congelado > 0
        ? ` O valor congelado cobre ${emEuros(congelado)}, e ${emEuros(dividaDoAcerto)} ${
          conforme(dividaDoAcerto, "fica", "ficam")} em dívida.`
        : ` ${comMaiuscula(conforme(dividaDoAcerto, "fica", "ficam"))} ${emEuros(dividaDoAcerto)} em dívida.`;
    } else if (excedente < 0) {
      frase += ` ${comMaiuscula(conforme(aMenos, "devolve-se", "devolvem-se"))} ${emEuros(aMenos)}, que se pagaram a mais.`;
    }
    if (excedente === 0 && liberta && congelado > 0) {
      frase += ` ${comMaiuscula(conforme(congelado, "devolve-se", "devolvem-se"))} o valor congelado por inteiro, ${emEuros(congelado)}.`;
    }
    for (const a of l.acertos) if (a.nota?.trim()) frase += ` ${comPonto(a.nota)}`;
    devolucao.push(frase);
  }

  /* O que fica em dívida. */
  let divida: string | null = null;
  if (emDivida > 0) {
    const causa = juntar([
      dividaDasParcelas > 0 ? "o que as deduções pedem para lá da caução" : null,
      dividaDoAcerto > 0 ? "o excedente dos consumos que o valor congelado não cobre" : null,
    ].filter((x): x is string => x !== null));
    const conta = casa.contaDaRenda.iban.trim()
      ? `, por transferência para a conta da renda, IBAN ${casa.contaDaRenda.iban.trim()}${
        casa.contaDaRenda.titular.trim() ? `, em nome de ${casa.contaDaRenda.titular.trim()}` : ""}`
      : "";
    const os = conforme(emDivida, "o", "os");
    divida = `${comMaiuscula(conforme(emDivida, "fica", "ficam"))} em dívida ${emEuros(emDivida)}: ${causa}. ${
      comMaiuscula(oArrendatario)} ${varios ? `pagam-n${os}` : `paga-${os}`} à parte${
      doRegulamento ? " (10.5 do regulamento)" : doContrato ? " (15.4 do contrato)" : ""}${conta}.`;
    if (dividaDasRendas > 0 && dividaFora > 0) {
      divida += ` Desse valor, ${emEuros(dividaDasRendas)} ${conforme(dividaDasRendas, "é", "são")} de rendas, que se `
        + `pagam como rendas desses meses, e ${emEuros(dividaFora)} do que não é renda.`;
    }
    const pago = pagoDaSaida + pagoDosConsumos;
    if (pago > 0) {
      const dias = juntar([...pagosDaSaida, ...pagosDosConsumos].map((d) =>
        `${emEuros(cent(d.valor))} a ${dia(d.data)}${d.compensa ? ", acertados com os consumos pagos a mais" : ""}`));
      divida += ` ${dividaDasRendas > 0 ? "Do que não é renda, já" : "Já"} ${conforme(pago, "foi pago", "foram pagos")} `
        + `${emEuros(pago)} (${dias}).`;
    }
    if (restoPago > 0) {
      divida += ` Das rendas, ${emEuros(restoPago)} já ${conforme(restoPago, "foi pago", "foram pagos")}`
        + `${restoPago < dividaDasRendas ? `, e ${conforme(dividaDasRendas - restoPago, "falta", "faltam")} ${emEuros(dividaDasRendas - restoPago)}` : ""}.`;
    }
  }

  /* As devoluções já feitas. */
  const devolucoes = [...(c.devolucoes ?? [])]
    .sort((a, b) => a.data.localeCompare(b.data))
    .map((d) => ({ dia: dia(d.data), valor: euros(d.valor), nota: d.nota?.trim() ?? "" }));
  const depoisDasDevolucoes = devolucoes.length === 0
    ? null
    : falta > 0
      ? `Falta devolver ${emEuros(falta)}.`
      : contas.fechada
        ? `A caução está acertada${contas.fechadaEm ? ` desde ${dia(contas.fechadaEm)}` : ""}.`
        : contas.congeladoPorAcertar
          ? "O que havia a devolver já se devolveu; falta o acerto do valor congelado."
          : emDivida - pagoDaSaida - pagoDosConsumos - restoPago > 0
            ? "O que havia a devolver já se devolveu; falta pagar o que fica em dívida."
            : "O que havia a devolver já se devolveu, e o que ficou em dívida já se pagou.";

  /* As notas. */
  const notas: string[] = [];
  /* As rendas pelo mês, como os pagamentos as lêem (`rendasNaLiquidacao`): as
     que a caução paga por inteiro, e as outras, com o resto em dívida. */
  const pagas = [...abatimentosDaCaucao(c).keys()].sort();
  if (pagas.length > 0) {
    notas.push(pagas.length === 1
      ? `A renda de ${mesPorExtenso(pagas[0])} fica paga com a caução.`
      : `As rendas de ${juntar(pagas.map(mesPorExtenso))} ficam pagas com a caução.`);
  }
  for (const [mes, r] of [...rendasNaLiquidacao(c)].sort(([a], [b]) => a.localeCompare(b))) {
    const resto = cent(r.valor) - cent(r.coberto);
    if (resto <= 0) continue;
    const pagoA = restoPagoEm.get(mes);
    notas.push(pagoA
      ? cent(r.coberto) > 0
        ? `Da renda de ${mesPorExtenso(mes)}, ${euros(r.valor)}, a caução cobre ${euros(r.coberto)}, e o resto, `
          + `${emEuros(resto)}, foi pago a ${dia(pagoA)}.`
        : `A renda de ${mesPorExtenso(mes)}, ${euros(r.valor)}, que a caução já não cobria, foi paga a ${dia(pagoA)}.`
      : cent(r.coberto) > 0
        ? `Da renda de ${mesPorExtenso(mes)}, ${euros(r.valor)}, a caução cobre ${euros(r.coberto)}: ${
          conforme(resto, "fica", "ficam")} em dívida ${emEuros(resto)}, como renda desse mês.`
        : `A renda de ${mesPorExtenso(mes)}, ${euros(r.valor)}, fica em dívida por inteiro: a caução já não a cobre.`);
  }
  if (l.nota?.trim()) notas.push(comPonto(l.nota));

  /* O que o email pede ou diz no fim. */
  const paraOEmail: string[] = [];
  if (devolvido === 0 && (falta > 0 || contas.congeladoPorAcertar)) {
    paraOEmail.push(varios
      ? "Para a devolução, digam-nos, em resposta a este email, o IBAN da conta para onde a querem receber."
      : "Para a devolução, diga-nos, em resposta a este email, o IBAN da conta para onde a quer receber.");
  } else if (devolvido > 0 && falta > 0) {
    paraOEmail.push(`${comMaiuscula(conforme(falta, "o", "os"))} ${emEuros(falta)} que ${
      conforme(falta, "falta", "faltam")} devolver ${conforme(falta, "segue", "seguem")} para a mesma conta.`);
  }
  if (contas.congeladoPorAcertar) {
    paraOEmail.push(`Quando fecharem os meses de consumos que faltam, devolve-se o que sobrar do valor congelado${
      doRegulamento ? ", em 10 dias" : ""}.`);
  }
  /* O que ainda se pode dever: o que falta pagar fora das rendas, e o resto
     das rendas. */
  const foraPorPagar = emDivida - dividaDasRendas - pagoDaSaida - pagoDosConsumos;
  const porPagar = foraPorPagar + dividaDasRendas - restoPago;
  if (porPagar > 0) {
    const oQue = foraPorPagar <= 0 ? "O que fica em dívida das rendas" : "O que fica em dívida";
    paraOEmail.push(casa.contaDaRenda.iban.trim()
      ? `${oQue} paga-se por transferência para a conta da renda, IBAN ${casa.contaDaRenda.iban.trim()}${
        casa.contaDaRenda.titular.trim() ? `, em nome de ${casa.contaDaRenda.titular.trim()}` : ""}.`
      : `${oQue} paga-se à parte.`);
  }

  return {
    nome: nomeDoFicheiroDaLiquidacao(e),
    autor: gestora,
    unidade: unidade.nome,
    casa: casa.nome,
    deQue,
    liquidadaEm: l.liquidadaEm,
    essencial,
    porque,
    partes,
    contrato: linhasDoContrato,
    parcelas,
    porCobrir,
    totalDasParcelas: emEuros(pedido),
    totalCoberto: emEuros(retido),
    contas: linhasDasContas,
    devolucao,
    divida,
    devolucoes,
    depoisDasDevolucoes,
    notas,
    /* Num contrato com empresa, o contacto dela, e nunca os residentes: a
       caução é da empresa. O nome é o de quem lá trata da renda, e sem ele
       fica vazio, para o email não cumprimentar uma firma pelo nome próprio. */
    destinatarios: comEmpresa
      ? (e.empresa?.email?.trim() ? [{ nome: e.empresa.contactoNome?.trim() ?? "", email: e.empresa.email.trim() }] : [])
      : titulares
        .filter((t) => t.email.trim())
        .map((t) => ({ nome: t.nome, email: t.email.trim() })),
    doQueSeArrenda,
    acabouEm: ultimoDia,
    paraOEmail,
  };
}

/** A entidade gestora numa frase: a firma ou o nome, o NIPC ou o NIF, a sede ou
 *  o domicílio, a marca de uma pessoa, e os contactos. Sem natureza, as
 *  palavras que servem às duas. Vazio quando não se sabe nada. */
function textoDaGestora(g: EntidadeGestora): string {
  const pessoa = g.natureza === "singular";
  const sociedade = g.natureza === "colectiva";
  const nome = g.denominacao.trim() || g.marca?.trim() || "";
  const marca = g.marca?.trim() ?? "";
  const identificacao = [
    nome,
    g.nipc.trim() ? semPartir(`${pessoa ? "NIF" : sociedade ? "NIPC" : "contribuinte n.º"} ${g.nipc}`) : null,
    g.morada.trim()
      ? `${pessoa ? "com domicílio profissional" : sociedade ? "com sede" : "com morada"} em ${g.morada.trim()}`
      : null,
    pessoa && marca && marca !== nome ? `sob a marca ${marca}` : null,
  ].filter((x): x is string => Boolean(x)).join(", ");
  const contactos = [
    g.email.trim() ? `email ${g.email.trim()}` : null,
    g.telefone.trim() ? semPartir(`telefone ${g.telefone}`) : null,
  ].filter((x): x is string => x !== null);
  return [
    identificacao ? comPonto(identificacao) : null,
    contactos.length > 0 ? comPonto(comMaiuscula(juntar(contactos))) : null,
  ].filter(Boolean).join(" ");
}

/** "Denúncia pelo Arrendatário, recebida a 14 Set 2026, por email. Último dia
 *  do contrato: 31 Out 2026." `pelo`: "pelo Arrendatário", "pelos
 *  Arrendatários" ou, num contrato com empresa, "pela Arrendatária". */
function comoAcabou(c: Contrato, pelo: string, ultimoDia: string): string {
  const k = c.cessacao;
  const ultimo = ` Último dia do contrato: ${dia(ultimoDia)}.`;
  if (!k) return `No fim do prazo, a ${dia(ultimoDia)}.`;
  const meio = k.meio ? `, ${MEIOS_EM_FRASE[k.meio]}` : "";
  const forma = k.forma === "denuncia"
    ? `Denúncia ${pelo}${
      k.comunicadaEm ? `, recebida a ${dia(k.comunicadaEm)}${meio}` : ""}`
    : k.forma === "revogacao"
      ? `Revogação por acordo${k.comunicadaEm ? `, assinada a ${dia(k.comunicadaEm)}` : ""}`
      : k.forma === "resolucao"
        ? `Resolução pelo Senhorio${k.comunicadaEm ? `, comunicada a ${dia(k.comunicadaEm)}${meio}` : ""}`
        : "No fim do prazo, sem renovação";
  return chegouAVigorar(c) ? `${forma}.${ultimo}` : `${forma}, antes de o contrato começar.`;
}

/* --- O PDF --------------------------------------------------------------------------- */

const texto = (t: string): Peca => ({ tipo: "texto", texto: t });
const forte = (t: string): Peca => ({ tipo: "forte", filhos: [texto(t)] });
const paragrafo = (...conteudo: Peca[]): BlocoDoDocumento => ({ tipo: "paragrafo", conteudo, alinea: false });
const seccao = (t: string): BlocoDoDocumento => ({ tipo: "titulo", papel: "seccao", conteudo: [texto(t)] });
const comRotulo = (rotulo: string, t: string) => paragrafo(forte(`${rotulo}: `), texto(t));

/** A liquidação como o motor do PDF a lê (`contratacao/pdf`, `pdfDaLiquidacao`):
 *  o título, de que contrato é, o dia e quem a preparou, o essencial, as
 *  partes, o contrato e a saída, as deduções numa tabela, as contas, a
 *  devolução, a dívida, as devoluções feitas e as notas. `hoje` em
 *  "AAAA-MM-DD". */
export function arvoreDaLiquidacao(d: DocumentoDaLiquidacao, hoje: string): BlocoDoDocumento[] {
  const blocos: BlocoDoDocumento[] = [
    { tipo: "titulo", papel: "documento", conteudo: [texto("Liquidação da caução")] },
    { tipo: "titulo", papel: "subtitulo", conteudo: [texto(d.deQue)] },
    paragrafo(texto(`Liquidação feita a ${dia(d.liquidadaEm)}, preparada por ${d.autor}${
      hoje !== d.liquidadaEm ? ` a ${dia(hoje)}` : ""}. ${d.porque}`)),
    paragrafo(texto(d.essencial)),
  ];

  if (d.partes.length > 0) {
    blocos.push(seccao("As partes"), ...d.partes.map((p) => comRotulo(p.rotulo, p.texto)));
  }
  blocos.push(seccao("O contrato"), ...d.contrato.map((l) => comRotulo(l.rotulo, l.texto)));

  blocos.push(seccao("As deduções"));
  if (d.parcelas.length === 0) {
    blocos.push(paragrafo(texto("Não há deduções.")));
  } else {
    blocos.push({
      tipo: "tabela",
      alinhamentos: d.porCobrir ? ["esquerda", "esquerda", "direita", "direita"] : ["esquerda", "esquerda", "direita"],
      cabecalho: [
        [texto("Dedução")], [texto("Fundamento")], [texto("Valor")],
        ...(d.porCobrir ? [[texto("Pela caução")]] : []),
      ],
      corpo: [
        ...d.parcelas.map((p) => [
          [texto(p.descricao)], [texto(p.fundamento)], [texto(p.valor)],
          ...(d.porCobrir ? [[texto(p.coberto)]] : []),
        ]),
        [
          [forte("Total")], [texto("")], [forte(d.totalDasParcelas)],
          ...(d.porCobrir ? [[forte(d.totalCoberto)]] : []),
        ],
      ],
    });
  }

  blocos.push(seccao("As contas"), {
    tipo: "tabela",
    alinhamentos: ["esquerda", "direita"],
    cabecalho: [[texto("")], [texto("Valor")]],
    corpo: d.contas.map((l) => (l.forte ? [[forte(l.rotulo)], [forte(l.valor)]] : [[texto(l.rotulo)], [texto(l.valor)]])),
  });

  blocos.push(seccao("A devolução"), ...d.devolucao.map((f) => paragrafo(texto(f))));
  if (d.divida) blocos.push(seccao("O que fica em dívida"), paragrafo(texto(d.divida)));

  if (d.devolucoes.length > 0) {
    const comNota = d.devolucoes.some((x) => x.nota);
    blocos.push(seccao("Devoluções feitas"), {
      tipo: "tabela",
      alinhamentos: comNota ? ["esquerda", "direita", "esquerda"] : ["esquerda", "direita"],
      cabecalho: comNota ? [[texto("Dia")], [texto("Valor")], [texto("Nota")]] : [[texto("Dia")], [texto("Valor")]],
      corpo: d.devolucoes.map((x) => (comNota
        ? [[texto(x.dia)], [texto(x.valor)], [texto(x.nota)]]
        : [[texto(x.dia)], [texto(x.valor)]])),
    });
    if (d.depoisDasDevolucoes) blocos.push(paragrafo(texto(d.depoisDasDevolucoes)));
  }

  if (d.notas.length > 0) {
    blocos.push(seccao("Notas"), { tipo: "lista", ordenada: false, itens: d.notas.map((n) => [texto(n)]) });
  }
  return blocos;
}

/* --- O email ------------------------------------------------------------------------- */

/** O email aos titulares: os destinatários, o assunto e o resumo, com o que se
 *  retém, o que fica congelado, o que se devolve e até quando, e o que fica em
 *  dívida. O PDF não vai junto — o browser não o pode juntar —, e o ecrã di-lo;
 *  o texto diz que segue em anexo, que é o que acontece quando a gestão o junta.
 *  Assina a gestão, com o nome comercial (`nomeDaGestora`). */
export function emailDaLiquidacao(d: DocumentoDaLiquidacao): { para: string[]; assunto: string; corpo: string } {
  const primeiros = d.destinatarios.map((t) => t.nome.trim().split(/\s+/)[0]).filter(Boolean);
  const linhas = [
    primeiros.length > 0 ? `Olá, ${juntar(primeiros)},` : "Olá,",
    "",
    `Segue em anexo, em PDF, a liquidação da caução do contrato de arrendamento ${d.doQueSeArrenda}, que acabou a ${
      dia(d.acabouEm)}: cada dedução, com a razão que a funda, e as contas.`,
    "",
    ...d.contas.map((l) => `${l.rotulo}: ${l.valor}`),
  ];
  if (d.paraOEmail.length > 0) linhas.push("", ...d.paraOEmail);
  linhas.push("", "Com os melhores cumprimentos,", d.autor);
  return {
    para: d.destinatarios.map((t) => t.email),
    assunto: `Liquidação da caução · ${d.unidade} · ${d.casa}`,
    corpo: linhas.join("\n"),
  };
}
