import { useMemo } from "react";
import type {
  Casa, Contrato, DadosDaOrganizacao, DadosDePagamento, Documento, EntidadeGestora, EstadoDaCaucao,
  FonteDoRegulamento, Inquilino, Ocorrencia, Pagamento, Proprietario, ReciboDeRenda, RegrasDaCasa, Reserva,
  Rubricas, SituacaoDoContrato, Unidade, Urgencia, Zona,
} from "../dados/seed";
import {
  acabouEm, chegouAVigorar, contratoActualDe, contratoRenovado, dadosDePagamento, diasDeAtraso,
  caucaoPorAcertar, eTitular, entidadeDe, estadoDaCaucao, estadoDoPagamento, fimEfectivo, fonteDoRegulamento, numeroDeQuartos,
  proprietariosDe, regrasDe, renovacaoDe,
  reservaveis, retidoSobreARenda, situacaoDoContrato, totalMensal, valorNoBanco, vencimentoDe, vigoraEm,
} from "../dados/seed";
import { SEMANAS, historicoDeReservas } from "../dados/historico";
import { consumosDaCasa as consumosDeUmaCasa, temProvisaoDeConsumos } from "../dados/seed";
import { useFaturas } from "../faturas/loja";
import type { Fatura } from "../dados/seed";
import type { Empresa } from "../empresas/modelo";
import { useEmpresas } from "../empresas/loja";
import { dividaDaSaidaPorPagar } from "../contratos/caucao";
import { efeitosDaFatura, mesesDaCasa } from "./mesesDeConsumos";
import type { EfeitoNaConta, FaturaEscrita, MesDaCasa, NomesDosContratos } from "./mesesDeConsumos";
import { SEM_MESES, acertosDasRendas, comOsConsumos, lancamentosEmVigor } from "../consumos/modelo";
import type { DadosDosMeses } from "../consumos/modelo";
import { useMesesDeConsumos } from "../consumos/loja";
import { consumoAnualDaCasa } from "../dados/consumoAnual";
import type { ConsumoAnual } from "../dados/consumoAnual";
import { anoMesDe, isoLocal } from "../lib/formato";
import { diaSeguinte, diasEntre } from "./quartos";
import { useSessao } from "../auth/sessao";
import type { Papel, Utilizador } from "../auth/sessao";
import { emAberto, useOcorrencias } from "../residente/ocorrencias";
import { useReservas } from "../reservas/loja";
import { useContratacao } from "../contratacao/loja";
import { useCasas } from "../casas/loja";
import { useContratos } from "../contratos/loja";
import type { DadosDosContratos } from "../contratos/loja";
import type { DadosDasCasas } from "../casas/operacoes";
import { useOrganizacao } from "../organizacao/loja";
import { entidadeDaGestora, useGestora } from "../organizacao/gestora";
import { comARegraDoDia8, pagasForaDoContrato } from "../pagamentos/regra";
import type { MarcasDosPagamentos } from "../pagamentos/regra";
import { useMarcasDosPagamentos } from "../pagamentos/loja";
import {
  contratosQueSobrepoem, convitesPreenchidos, emailsDeOutraPessoa, faseDoRascunho,
  fraseDoEmailDeOutraPessoa, idDoContratoDoRascunho,
} from "../contratacao/rascunhos";
import type { FaseDoRascunho, RascunhoDeContrato } from "../contratacao/rascunhos";
import { usePrecosPedidos } from "../precos/loja";
import type { PrecoPedido } from "../precos/naBase";

/** O que quem gere pode ver, já contado.
 *
 *  É o par de `useResidente`, e pela mesma razão: **as páginas da gestão nunca
 *  importam o seed.** Lêem daqui, e daqui só sai o que é das casas que este
 *  utilizador gere. Hoje são todas; no dia em que houver organizações, o corte
 *  faz-se num sítio só — `casasVisiveis` — e nenhuma página tem de mudar.
 *
 *  **O que se pode contar não se guarda.** Uma unidade não diz se está
 *  ocupada: conta-se pelos contratos. Uma renda não diz se está em atraso:
 *  conta-se pelo mês, pela data em que entrou e pelo dia de hoje. Um estado
 *  guardado ao lado dos factos que o determinam acaba sempre por os contradizer
 *  — foi o que aconteceu ao `estado` dos quartos, que chegou a dizer "ocupado"
 *  em quatro quartos sem contrato nenhum.
 *
 *  **A unidade é o quarto ou a casa inteira.** Tudo o que aqui se conta,
 *  conta-se por unidade: uma casa arrendada inteira é uma linha, um estado, um
 *  contrato e uma mensalidade, tenha os titulares que tiver.
 *
 *  As contas são funções puras que recebem as listas e o dia de hoje, como
 *  `dados/consumos.ts` e `dados/utilizacao.ts` fazem: é o que deixa prová-las
 *  fora do browser no dia 1, no dia 9 e no dia 31 sem esperar pelo calendário.
 *  O hook, no fim do ficheiro, só junta o seed, a sessão, o que mudou nesta
 *  visita, a contratação — os contratos em preparação; os que de lá saíram
 *  assinados e os importados já são contratos da base, desde a fase 3 da
 *  passagem ao servidor — e a loja das casas: as
 *  casas, os quartos, os espaços e os proprietários da organização em que se
 *  está, lidos da base (`casas/loja.ts`). Daqui para baixo, nenhuma conta sabe
 *  de onde veio uma casa. Os contratos e o resto do seed ainda vêm dele, até à
 *  fase 2 da passagem ao servidor: numa organização sem as casas do exemplo,
 *  ficam de fora sozinhos, porque tudo desce das casas (`vistaDaGestao`). */

/* O dia de hoje em cadeia local, "AAAA-MM-DD". Pelo `toISOString()` era o de
   Greenwich, e entre a meia-noite e a uma da manhã de Lisboa ainda era ontem. */
const diaDe = (hoje: Date) => isoLocal(hoje).slice(0, 10);

/* O dinheiro soma-se em cêntimos inteiros, como em `dados/consumos.ts`: as
   rubricas de hoje são euros redondos, mas um acerto de consumos não é, e
   0,1 + 0,2 em vírgula flutuante não dá 0,3. */
const emCentimos = (euros: number) => Math.round(euros * 100);
const somar = (valores: number[]) => valores.reduce((s, v) => s + emCentimos(v), 0) / 100;

/* As três rubricas e mais nada. Um contrato ou uma unidade trazem muito mais
   consigo, e uma linha que levasse o objecto inteiro no lugar das rubricas
   convidava a ler dali o que não é preço. */
const rubricasDe = (r: Rubricas): Rubricas => ({
  rendaHabitacional: r.rendaHabitacional,
  provisaoDeConsumos: r.provisaoDeConsumos,
  taxaDeServicos: r.taxaDeServicos,
});

/* --- Contratos e unidades ---------------------------------------------------- */

/** O contrato em vigor hoje numa unidade: já começou e ainda não acabou.
 *
 *  As datas comparam-se como cadeias "AAAA-MM-DD", que ordenam como os dias.
 *  Os dois extremos contam: no primeiro dia já se mora lá, e no último ainda.
 *  Por isso há um dia, e só um, com dois contratos em vigor na mesma unidade:
 *  o dia da troca, em que o último dia de quem sai é o primeiro de quem entra
 *  (`contratosQueSobrepoem`). **Nesse dia, o da unidade é o de quem entra**, o
 *  que começou depois: é quem lá fica, e é dele a unidade na lista, na ficha e
 *  na ocupação. Quem sai conta-se entre os anteriores
 *  (`LinhaDeUnidade.anteriores`). Mais do que isso a mesma unidade não tem —
 *  seria arrendada duas vezes, e `casasCoerentes` não o deixa.
 *
 *  O último dia é o fim efectivo (`vigoraEm`): um contrato denunciado deixa de
 *  contar no dia a seguir ao efeito, e não no fim do prazo que se assinou. Um
 *  revogado antes de começar não tem dia nenhum, e fica de fora sozinho. */
export function contratoEmVigor(unidadeId: string, lista: Contrato[], hoje = new Date()) {
  const dia = diaDe(hoje);
  return lista
    .filter((c) => c.unidadeId === unidadeId && vigoraEm(c, dia))
    .sort((a, b) => b.inicio.localeCompare(a.inicio))[0];
}

/** O próximo contrato assinado de uma unidade que ainda não começou. Há-o
 *  numa unidade reservada e, um dia, numa ocupada cuja renovação já se
 *  assinou. Um revogado antes de começar não conta: ninguém vai entrar por
 *  ele, e a unidade não fica reservada. */
export function proximoContrato(unidadeId: string, lista: Contrato[], hoje = new Date()) {
  const dia = diaDe(hoje);
  return lista
    .filter((c) => c.unidadeId === unidadeId && c.inicio > dia && chegouAVigorar(c))
    .sort((a, b) => a.inicio.localeCompare(b.inicio))[0];
}

/** O último contrato de uma unidade que já acabou: é dele que sai o "vago
 *  desde" e o nome de quem lá esteve. Acabou pelo fim efectivo, que é o dia em
 *  que a pessoa saiu; um revogado antes de começar não pôs ninguém lá, e não
 *  conta. */
export function contratoAnterior(unidadeId: string, lista: Contrato[], hoje = new Date()) {
  const dia = diaDe(hoje);
  return lista
    .filter((c) => c.unidadeId === unidadeId && chegouAVigorar(c) && fimEfectivo(c) < dia)
    .sort((a, b) => fimEfectivo(b).localeCompare(fimEfectivo(a)))[0];
}

/** Três estados, contados e nunca guardados:
 *    `ocupado`     há um contrato em vigor hoje;
 *    `reservado`   não há, mas há um assinado que ainda não começou;
 *    `disponivel`  nem um nem outro.
 *  Uma unidade ocupada com a renovação já assinada continua ocupada: quem lá
 *  mora é o que conta, e o contrato seguinte não muda isso.
 *  Os nomes ficam no masculino do quarto, que é o caso de quase todas; como
 *  se escrevem é com `ESTADOS_DA_UNIDADE`. */
export type EstadoDaUnidade = "ocupado" | "reservado" | "disponivel";

export function estadoDaUnidade(unidadeId: string, lista: Contrato[], hoje = new Date()): EstadoDaUnidade {
  if (contratoEmVigor(unidadeId, lista, hoje)) return "ocupado";
  if (proximoContrato(unidadeId, lista, hoje)) return "reservado";
  return "disponivel";
}

/** As unidades activas num dia: as que têm um contrato em vigor.
 *
 *  **É a contagem por que o SaaS cobra**, e é a única. A organização paga por
 *  unidade activa: um quarto com contrato em vigor é uma, e uma casa arrendada
 *  inteira é uma também, tenha dois quartos ou cinco e um titular ou quatro.
 *  Uma unidade reservada ainda não conta — o contrato ainda não começou, e
 *  ninguém paga renda por ela —, e uma vaga não conta nunca.
 *
 *  É a mesma regra do estado "ocupado", e não por acaso: o que se cobra à
 *  organização é o que ela está a cobrar a alguém. Quando houver faturação,
 *  é esta função que o plano lê, e mais nenhuma. */
export function unidadesActivas(todas: Unidade[], lista: Contrato[], hoje = new Date()): Unidade[] {
  return todas.filter((u) => contratoEmVigor(u.id, lista, hoje));
}

/** Uma unidade vista pela gestão: o estado, quem lá mora, quanto paga e se
 *  pagou.
 *
 *  É a linha da tabela dos Quartos e o conteúdo da ficha, e por isso traz já
 *  tudo o que as duas precisam. Nenhuma página volta aos contratos ou aos
 *  pagamentos para completar uma linha. */
export type LinhaDeUnidade = {
  unidade: Unidade;
  casa: Casa;
  estado: EstadoDaUnidade;
  /** O contrato em vigor hoje. */
  contrato?: Contrato;
  /** O próximo assinado que ainda não começou. */
  proximo?: Contrato;
  /** O último que acabou, para o "vago desde". */
  anterior?: Contrato;
  /** Quem lá mora, pelo `contrato`; numa unidade reservada, quem vai entrar,
   *  pelo `proximo`. É o titular principal, o primeiro do contrato: o nome que
   *  aparece sozinho onde só cabe um. Numa unidade disponível não há ninguém. */
  inquilino?: Inquilino;
  /** Todos os titulares desse mesmo contrato, o principal primeiro. Um num
   *  quarto; o casal ou a família numa casa inteira. Vazio numa unidade
   *  disponível. */
  titulares: Inquilino[];
  /** Desde quando o `inquilino` é inquilino: o início do primeiro contrato
   *  dessa pessoa, e não o deste, porque quem renova ou muda de quarto não
   *  passa a ser novo na casa. Num reservado é uma data por vir. */
  inquilinoDesde?: string;
  /** Todos os contratos da unidade que já acabaram, do mais recente para trás,
   *  cada um com os seus titulares: os "Inquilinos anteriores" da ficha, que é
   *  onde se responde a "quem estava no quarto 5 em março?". Um contrato
   *  renovado também acabou, e entra: o primeiro do Alberto está aqui, com ele
   *  ainda a morar no quarto (o seguinte diz `renovaDe`). E, no dia da troca, o
   *  de quem sai, que acaba nesse dia: a unidade já é de quem entra
   *  (`contratoEmVigor`). */
  anteriores: { contrato: Contrato; titulares: Inquilino[] }[];
  /** Todos os contratos da unidade que chegaram, ou vão chegar, a ter um dia — os
   *  acabados, o de agora e os por começar —, pelo início, do mais antigo para o
   *  mais recente, cada um com os seus titulares. Um revogado antes de começar
   *  fica de fora: não pôs ninguém a morar lá. É de onde a ficha da unidade
   *  conta a disponibilidade, a ocupação dos últimos doze meses e o histórico
   *  (`gestao/quartos.ts`, caderno `docs/cadernos/2026-11-11-quartos.md`): o
   *  `contrato`, o `proximo` e os `anteriores` não chegam, que o `proximo` é só o
   *  primeiro dos que vêm. */
  contratosDaUnidade: { contrato: Contrato; titulares: Inquilino[] }[];
  /** O histórico do preço pedido da unidade (`precos/loja.ts`), do mais antigo
   *  para o mais recente: uma linha de cada vez que a renda, a provisão ou a taxa
   *  mudaram, desde 11 de novembro de 2026. Vazio enquanto não chega, ou sem a
   *  loja. */
  precosPedidos: PrecoPedido[];
  /** O preço da unidade, por esta ordem: o do contrato em vigor; numa
   *  reservada, o que o próximo assinou, que já é um facto e já não um
   *  pedido; numa disponível, o preço pedido da própria unidade. */
  rubricas: Rubricas;
  /** `totalMensal(rubricas)`: as três rubricas somadas. */
  mensalidade: number;
  /** O pagamento do mês corrente do contrato em vigor, quando há registo. */
  doMes?: Pagamento;
  /** Do contrato em vigor, sem data e já vencidos, do mais antigo ao mais
   *  recente. O mês corrente só entra a partir do dia seguinte ao vencimento:
   *  até lá está por pagar, e não em dívida. */
  emDivida: Pagamento[];
  /** Há quantos dias está em atraso o mais antigo em dívida; zero quando não
   *  há nenhum. */
  diasDeAtraso: number;
  /** Os do contrato em vigor, do mais recente para o mais antigo. */
  pagamentos: Pagamento[];
};

/** As listas de onde as contas saem. Chegam já cortadas pelo que o
 *  utilizador pode ver: estas funções não decidem acessos, contam. */
export type FonteDaGestao = {
  casas: Casa[];
  unidades: Unidade[];
  contratos: Contrato[];
  inquilinos: Inquilino[];
  pagamentos: Pagamento[];
  /** As mensalidades que entraram em meses que a cessação deixou fora do
   *  contrato (`pagasForaDoContrato`): dinheiro a devolver, que a ficha do
   *  contrato diz. Sem elas, nenhuma. */
  pagasForaDoContrato?: Pagamento[];
  ocorrencias: Ocorrencia[];
  /** Os espaços e equipamentos comuns das casas, os que se reservam e os que
   *  não (`Zona.reservavel`). As contas das reservas lêem só os reserváveis:
   *  numa casa sem nenhum não há o que reservar, e a ficha de inquilino deixa
   *  de contar reservas. A Moita, arrendada inteira, não tem nenhum. */
  zonas: Zona[];
  /** As reservas marcadas, e só essas. O histórico das oito semanas não vem
   *  aqui: gera-se a partir do dia de hoje, dentro de `vistaDaGestao`, como o
   *  residente faz — guardado no módulo, envelhecia com a página aberta. */
  reservas: Reserva[];
  /** Os recibos de renda que o senhorio passou no Portal, dos contratos
   *  destas casas. Vivem na ficha do contrato, que é o sítio dos papéis. */
  recibos: ReciboDeRenda[];
  /** Os documentos das duas famílias: os de cada contrato destas casas e os
   *  das próprias casas. */
  documentos: Documento[];
  /** As facturas de água, luz e gás das casas, que a gestão carrega e de onde
   *  saem os consumos e o acerto do excedente (`dados/consumos.ts`). Opcional,
   *  como os importados: quem monta uma fonte sem elas conta o que contava, e
   *  as casas ficam sem consumos. */
  faturas?: Fatura[];
  /** Os meses de consumos que a base fechou e os lançamentos do excedente
   *  (`consumos/loja.ts`): o que a regra do dia 8 soma às rendas e o que a
   *  Utilização mostra. Opcional, como as facturas. */
  mesesDeConsumos?: DadosDosMeses;
  /** Os donos das casas. Chegam todos; a vista corta-os pelas casas, como
   *  corta os inquilinos pelos contratos. */
  proprietarios: Proprietario[];
  /** A empresa que gere as casas por conta dos proprietários, como os
   *  contratos a identificam. Uma só, por agora: é a da organização. */
  entidadeGestora: EntidadeGestora;
  /** O que é da organização e vale para todas as casas: a marca, o
   *  recheio-tipo (11.2) e o tarifário (11.4) do Regulamento Interno, com o
   *  que se mudou nas Definições (`organizacao/loja.ts`, na base). */
  organizacao: DadosDaOrganizacao;
  /** O histórico do preço pedido das unidades (`precos/loja.ts`), que a ficha da
   *  unidade lê. Opcional, como as facturas: sem ele, as unidades ficam sem
   *  histórico, e nada mais muda. */
  precosPedidos?: PrecoPedido[];
  /** Os contratos em preparação, por assinar. **Não são contratos**: não
   *  entram em `contratos`, não ocupam nem reservam nada, e só a lista dos
   *  Contratos os mostra. Os que já se assinaram não vêm aqui — já são
   *  contratos da base, e chegam em `contratos`, `inquilinos` e `documentos`
   *  como os outros. */
  rascunhos: RascunhoDeContrato[];
  /** As empresas arrendatárias da organização (`empresas/loja.ts`): quem deve e
   *  a quem se escreve num contrato com empresa. Opcional, como as facturas: sem
   *  elas, um contrato com empresa diz só "a empresa". */
  empresas?: readonly Empresa[];
};

/** O que a fonte recebe da vida da casa, lido da base desde a fase 4 da passagem
 *  ao servidor: as ocorrências, as reservas e as facturas. */
export type DadosDaVidaDaCasa = Pick<FonteDaGestao, "ocorrencias" | "reservas" | "faturas" | "mesesDeConsumos">;

type Regras = Pick<DadosDePagamento, "diaDeVencimento">;

/** Um pagamento com o estado contado para o dia pedido.
 *
 *  O seed escreve o estado no momento em que se monta, porque o lado do
 *  residente o lê de lá. Aqui conta-se outra vez: estas contas correm com
 *  qualquer `hoje`, e um estado de outro dia ao lado de uma conta deste era a
 *  contradição que este ficheiro existe para impedir. */
const comEstado = (p: Pagamento, hoje: Date, regras: Regras): Pagamento => ({
  ...p,
  estado: estadoDoPagamento(p, hoje, regras),
});

/* --- O que as três linhas contam da mesma maneira -------------------------------
   As unidades, os inquilinos e os contratos são três leituras do mesmo
   conjunto, e as contas de dinheiro e de pessoas que partilham vivem aqui uma
   vez. Escritas em cada uma, a primeira correcção a uma das cópias punha a
   ficha do contrato e a do inquilino a discordar sobre a mesma dívida. */

/** Os titulares de um contrato, pela ordem dele: o principal primeiro. Quem
 *  não estiver na lista de pessoas não aparece — chegam já cortadas pelo que o
 *  utilizador pode ver. */
const titularesDe = (c: Pick<Contrato, "titulares">, pessoas: readonly Inquilino[]): Inquilino[] =>
  c.titulares
    .map((id) => pessoas.find((i) => i.id === id))
    .filter((i): i is Inquilino => Boolean(i));

/** "Inquilino desde": o início do primeiro contrato da pessoa, e não o do
 *  contrato de agora — quem renova ou muda de quarto não passa a ser novo na
 *  casa. Dos que chegaram a vigorar: um revogado antes de começar não a pôs a
 *  morar em lado nenhum. Só quando é o único que tem é que conta, como em
 *  `contratoActualDe`, para a linha não ficar sem data. */
function inquilinoDesde(inquilinoId: string, lista: readonly Contrato[]): string {
  const dela = lista.filter((c) => eTitular(c, inquilinoId));
  const vigoraram = dela.filter(chegouAVigorar);
  return (vigoraram.length > 0 ? vigoraram : dela).map((c) => c.inicio).sort()[0];
}

/** O que os pagamentos de um ou mais contratos dizem num dia. É o dinheiro
 *  das três linhas: o de um contrato, o da unidade — que é o do contrato em
 *  vigor nela — e o de uma pessoa, que é o de todos os contratos dela. */
type ContasDosPagamentos = {
  /** Com o estado contado para o dia, do mais recente para o mais antigo. */
  pagamentos: Pagamento[];
  /** Os vencidos e por pagar, do mais antigo ao mais recente. */
  emDivida: Pagamento[];
  /** Há quantos dias está em atraso o mais antigo em dívida; zero sem dívida. */
  diasDeAtraso: number;
  /** Quantos já venceram, pagos ou não. */
  vencidos: number;
  /** Desses, quantos entraram até ao último dia em que se pagavam a tempo. */
  pagosATempo: number;
};

function contasDosPagamentos(
  dosContratos: readonly Contrato[],
  registos: readonly Pagamento[],
  hoje: Date,
  regras: Regras,
): ContasDosPagamentos {
  const dia = diaDe(hoje);
  const inicioDe = new Map(dosContratos.map((c) => [c.id, c.inicio]));
  const lista = registos
    .filter((p) => inicioDe.has(p.contratoId))
    .map((p) => comEstado(p, hoje, regras))
    .sort((a, b) => b.mes.localeCompare(a.mes));
  /* Os de um caso encerrado pela gestão não são dívida que se peça: ficam nos
     pagamentos, por pagar, e não põem ninguém "Em atraso". */
  const encerrados = new Set(dosContratos.filter((c) => c.caso?.encerradoEm).map((c) => c.id));
  const emDivida = lista.filter((p) => p.estado === "atraso" && !encerrados.has(p.contratoId)).reverse();

  /* O último dia em que um mês se paga a tempo: o vencimento, ou o dia em que
     o contrato começou quando é depois dele. O primeiro mês paga-se na
     assinatura (3.4), e um contrato que comece a 15 não pode ter pago tarde
     um mês que se venceu antes de existir. */
  const limiteDe = (p: Pagamento) => {
    const vencimento = vencimentoDe(p.mes, regras.diaDeVencimento);
    const inicio = inicioDe.get(p.contratoId) ?? vencimento;
    return inicio > vencimento ? inicio : vencimento;
  };
  const vencidos = lista.filter((p) => limiteDe(p) < dia);

  return {
    pagamentos: lista,
    emDivida,
    diasDeAtraso: emDivida.length ? diasDeAtraso(emDivida[0], hoje, regras) : 0,
    vencidos: vencidos.length,
    pagosATempo: vencidos.filter((p) => p.data !== undefined && p.data <= limiteDe(p)).length,
  };
}

/** A ordem das listas da gestão: por casa, na ordem em que as casas chegam, e
 *  dentro de cada casa pelo nome da unidade, com os algarismos como números —
 *  o Quarto 10 depois do Quarto 9 e não depois do Quarto 1. As três listas
 *  começam por aqui e desempatam cada uma à sua maneira. */
function porCasaEUnidade(casasPelaOrdem: readonly Casa[]) {
  const ordemDaCasa = new Map(casasPelaOrdem.map((c, i) => [c.id, i]));
  return (a: { casa: Casa; unidade: Unidade }, b: { casa: Casa; unidade: Unidade }) =>
    (ordemDaCasa.get(a.casa.id) ?? 0) - (ordemDaCasa.get(b.casa.id) ?? 0)
    || a.unidade.nome.localeCompare(b.unidade.nome, "pt-PT", { numeric: true });
}

/** As unidades, uma por linha, ordenadas por casa — na ordem em que as casas
 *  chegam — e, dentro de cada casa, pelo nome. O nome compara-se com os
 *  algarismos como números, para o Quarto 10 vir depois do Quarto 9 e não
 *  depois do Quarto 1. Uma unidade de uma casa que não está na lista não sai.
 *  Uma casa inteira é uma linha só, com o nome "Casa inteira". */
export function linhasDeUnidades(
  fonte: Omit<
    FonteDaGestao,
    "ocorrencias" | "zonas" | "reservas" | "recibos" | "documentos" | "proprietarios" | "entidadeGestora"
    | "rascunhos" | "organizacao"
  >,
  hoje = new Date(),
  regras: Regras = dadosDePagamento,
): LinhaDeUnidade[] {
  const mes = anoMesDe(hoje);

  const linhas = fonte.unidades.flatMap((unidade): LinhaDeUnidade[] => {
    const casa = fonte.casas.find((c) => c.id === unidade.casaId);
    if (!casa) return [];

    const estado = estadoDaUnidade(unidade.id, fonte.contratos, hoje);
    const contrato = contratoEmVigor(unidade.id, fonte.contratos, hoje);
    const proximo = proximoContrato(unidade.id, fonte.contratos, hoje);
    const anterior = contratoAnterior(unidade.id, fonte.contratos, hoje);
    /* Os titulares de quem lá mora, ou de quem vai entrar, pela ordem do
       contrato. O principal é o primeiro, e é ele o `inquilino` da linha. */
    const vivo = contrato ?? proximo;
    const titulares = vivo ? titularesDe(vivo, fonte.inquilinos) : [];
    const inquilino = titulares[0];
    const rubricas = rubricasDe(contrato ?? proximo ?? unidade);

    /* O dinheiro é só o do contrato em vigor: o de quem já saiu é dessa
       pessoa, e vê-se na ficha dela e na do contrato. */
    const contas = contrato
      ? contasDosPagamentos([contrato], fonte.pagamentos, hoje, regras)
      : { pagamentos: [], emDivida: [], diasDeAtraso: 0 };
    /* Pelo dia em que cada um saiu de facto, e só os que lá puseram alguém. No
       dia da troca, quem sai acaba hoje e já não é o da unidade: entra aqui. */
    const anteriores = fonte.contratos
      .filter((c) => c.unidadeId === unidade.id && chegouAVigorar(c) && c.id !== contrato?.id
        && fimEfectivo(c) <= diaDe(hoje))
      .sort((a, b) => fimEfectivo(b).localeCompare(fimEfectivo(a)))
      .map((c) => ({ contrato: c, titulares: titularesDe(c, fonte.inquilinos) }));
    /* Todos os que chegaram a ter um dia, pelo início: no mesmo início (um dia
       só, o da troca, não deixa dois), pelo fim. */
    const contratosDaUnidade = fonte.contratos
      .filter((c) => c.unidadeId === unidade.id && chegouAVigorar(c))
      .sort((a, b) => a.inicio.localeCompare(b.inicio) || fimEfectivo(a).localeCompare(fimEfectivo(b)))
      .map((c) => ({ contrato: c, titulares: titularesDe(c, fonte.inquilinos) }));
    /* Pelo instante, e no mesmo instante pelo número da base. */
    const precosPedidos = (fonte.precosPedidos ?? [])
      .filter((p) => p.unidadeId === unidade.id)
      .sort((a, b) => Date.parse(a.desde) - Date.parse(b.desde) || a.id - b.id);

    return [{
      unidade,
      casa,
      estado,
      contrato,
      proximo,
      anterior,
      inquilino,
      titulares,
      inquilinoDesde: inquilino ? inquilinoDesde(inquilino.id, fonte.contratos) : undefined,
      anteriores,
      contratosDaUnidade,
      precosPedidos,
      rubricas,
      mensalidade: totalMensal(rubricas),
      doMes: contas.pagamentos.find((p) => p.mes === mes),
      emDivida: contas.emDivida,
      diasDeAtraso: contas.diasDeAtraso,
      pagamentos: contas.pagamentos,
    }];
  });

  return linhas.sort(porCasaEUnidade(fonte.casas));
}

/* --- Dinheiro ---------------------------------------------------------------- */

/** O que um mês devia render e o que já rendeu.
 *    `previsto`  o que cada contrato em vigor nesse mês deve: o `valorAPagar`
 *                do registo do mês quando existe — que leva o acerto de
 *                consumos, se o houver —, e as rubricas do contrato quando
 *                ainda não há registo, que é o caso de um mês por vir;
 *    `cobrado`   o que desses registos já tem data de entrada.
 *
 *  Contam as três rubricas e não só a renda habitacional: a provisão de
 *  consumos e a taxa de serviços também são cobradas ao inquilino, e é o
 *  total que se espera ver entrar na conta. Por isso, num contrato com uma
 *  empresa que retém na fonte, conta o que entra no banco (`valorNoBanco`): o
 *  retido vai da empresa para as Finanças, e não entra nem se deve. O que disso é margem e o que é
 *  provisão para pagar contas é outra conta, e faz-se quando o relatório
 *  financeiro existir.
 *
 *  Um contrato está em vigor num mês quando o intervalo dele toca o mês: o
 *  que começa a 1 conta, e o que acaba a 31 também. O intervalo acaba no fim
 *  efectivo: quem sai a meio do prazo não deve os meses que o prazo ainda
 *  tinha, e o mês da saída conta inteiro (2.7 do regulamento de quarto). Um
 *  revogado antes de começar não deve nenhum, mesmo quando o início e a véspera
 *  dele caem no mesmo mês. */
export type RendasDoMes = { mes: string; previsto: number; cobrado: number };

export function rendasDoMes(mes: string, lista: Contrato[], registos: Pagamento[]): RendasDoMes {
  const vivos = lista.filter((c) =>
    chegouAVigorar(c) && c.inicio.slice(0, 7) <= mes && mes <= fimEfectivo(c).slice(0, 7));
  const doMes = vivos.map((c) => ({
    contrato: c,
    registo: registos.find((p) => p.contratoId === c.id && p.mes === mes),
  }));
  return {
    mes,
    previsto: somar(doMes.map(({ contrato, registo }) =>
      registo ? valorNoBanco(registo) : semORetido(contrato))),
    /* Só os registos dos contratos que entram no previsto. Um pagamento
       perdido fora do intervalo de um contrato é um erro de dados, e contado
       aqui punha o cobrado acima do previsto sem ninguém perceber porquê. */
    cobrado: somar(doMes.flatMap(({ registo }) =>
      registo?.data ? [valorNoBanco(registo)] : [])),
  };
}

/** A mensalidade de um contrato que vai para o banco, num mês ainda sem
 *  registo: as rubricas menos o que a empresa retém, quando retém. */
const semORetido = (c: Contrato) =>
  (Math.round(totalMensal(c) * 100) - Math.round((c.retemNaFonte ? retidoSobreARenda(c.rendaHabitacional) : 0) * 100)) / 100;

/* --- Ocorrências --------------------------------------------------------------- */

/** Uma ocorrência como a gestão a vê: igual à do residente, com o autor
 *  opcional. Falta quando foi enviada sem nome. */
export type OcorrenciaDaGestao = Omit<Ocorrencia, "autorId"> & { autorId?: string };

/** As ocorrências, com o que mudou nesta visita por cima e **sem o autor nas
 *  anónimas**.
 *
 *  É a promessa escrita no campo `anonima` do seed: o `autorId` fica guardado
 *  para o próprio saber quais são as suas, mas o lado da gestão não mostra
 *  quem escreveu. Tirado aqui, à saída da camada, e não escondido na página:
 *  um nome que chega à página é um nome que um dia alguém mostra. O campo não
 *  fica a `undefined`, deixa de existir — nem um `JSON.stringify` o encontra.
 *  Quando o Supabase entrar, isto passa a ser uma política de acesso; até lá,
 *  é este o sítio.
 *
 *  Desde a fase 4 da passagem ao servidor, a base já as dá sem autor (a linha de
 *  uma anónima não o guarda); isto continua a tirar o campo, para uma lista
 *  montada à mão num script dizer o mesmo. */
export function ocorrenciasDaGestao(lista: readonly Ocorrencia[]): OcorrenciaDaGestao[] {
  return lista.map((o) => {
    if (!o.anonima) return o;
    const { autorId: _autor, ...semAutor } = o;
    return semAutor;
  });
}

/* --- Reservas ------------------------------------------------------------------ */

/** Quantas semanas de reservas há para contar: as do histórico gerado. É a
 *  janela que a ficha de inquilino escreve — "18 nas últimas 8 semanas" — e
 *  vem daqui para o número e as palavras nunca discordarem. */
export const SEMANAS_DE_RESERVAS = SEMANAS;

/** As reservas das casas, as marcadas e as das últimas oito semanas.
 *
 *  O histórico gera-se **casa a casa, e só com os contratos dessa casa**: com
 *  os de todas, o Barreiro ganhava as marcações de quem mora no Lavradio e no
 *  Seixal. As marcadas entram no histórico para os dois conjuntos não se
 *  sobreporem, como no residente — e por isso as contas da gestão e as da
 *  utilização do residente dão o mesmo.
 *
 *  Uma casa sem espaços comuns que se reservem não tem reservas, e nem se gera
 *  nada. As de uma zona que deixou de se reservar deixam de contar. */
export function reservasDasCasas(
  fonte: Pick<FonteDaGestao, "casas" | "unidades" | "contratos" | "zonas" | "reservas">,
  hoje = new Date(),
): Reserva[] {
  return fonte.casas.flatMap((casa) => {
    const zonasDaCasa = reservaveis(fonte.zonas).filter((z) => z.casaId === casa.id);
    if (zonasDaCasa.length === 0) return [];
    const idsDasZonas = new Set(zonasDaCasa.map((z) => z.id));
    const idsDasUnidades = new Set(fonte.unidades.filter((u) => u.casaId === casa.id).map((u) => u.id));
    const contratosDaCasa = fonte.contratos.filter((c) => idsDasUnidades.has(c.unidadeId));
    const marcadas = fonte.reservas.filter((r) => idsDasZonas.has(r.zonaId));
    return [...historicoDeReservas(zonasDaCasa, contratosDaCasa, marcadas, hoje), ...marcadas];
  });
}

/* --- Inquilinos ---------------------------------------------------------------- */

export type { SituacaoDoContrato };

/** Uma pessoa vista pela gestão: onde mora, até quando, quanto paga, se paga a
 *  tempo e o que pede à casa.
 *
 *  É a linha da lista dos Inquilinos e o conteúdo da ficha, e traz já tudo o
 *  que as duas precisam, como a `LinhaDeUnidade` faz pelos Quartos: nenhuma
 *  página volta aos contratos, aos pagamentos ou às reservas para a completar.
 *
 *  **Uma linha por pessoa, e não por contrato.** Numa casa inteira, cada
 *  titular tem a sua: a Rita e o Nuno são dois inquilinos, com o mesmo
 *  contrato e os mesmos pagamentos. Quem já saiu continua cá — é ou foi
 *  titular de um contrato numa casa que se gere —, e quem nunca assinou nada
 *  não está: sem contrato não há casa, e sem casa não é inquilino de ninguém.
 *  É por isso que o contrato, a unidade e a casa nunca faltam. */
export type LinhaDeInquilino = {
  inquilino: Inquilino;
  /** O contrato desta pessoa, por `contratoActualDe`: o que está em vigor;
   *  não havendo, o próximo que vai começar; não havendo também, o último que
   *  teve. É dele que saem a unidade, a casa, a situação e a mensalidade. */
  contrato: Contrato;
  /** Em que ponto está o `contrato` hoje. A mesma palavra e o mesmo critério
   *  do residente (`situacaoDoContrato`). */
  situacao: SituacaoDoContrato;
  unidade: Unidade;
  casa: Casa;
  /** O contrato seguinte da mesma pessoa, já assinado, que começa depois de
   *  este acabar: uma renovação ou uma mudança de quarto. Quem o tem não está
   *  de saída, por perto que esteja o fim deste. */
  proximo?: Contrato;
  /** Se é o primeiro titular do `contrato`, por quem a gestão o conhece. Num
   *  quarto é sempre. */
  principal: boolean;
  /** Os outros titulares do mesmo contrato, pela ordem dele e sem a própria
   *  pessoa. Vazio num quarto; o resto do casal ou da família numa casa
   *  inteira. */
  outrosTitulares: Inquilino[];
  /** "Inquilino desde": o início do primeiro contrato da pessoa, e não o
   *  deste, como na `LinhaDeUnidade` — quem renova ou muda de quarto não passa
   *  a ser novo na casa. A quem ainda não entrou, é uma data por vir. */
  desde: string;
  /** As rubricas do `contrato`. A quem já saiu, as do último que teve. */
  rubricas: Rubricas;
  /** `totalMensal(rubricas)`. */
  mensalidade: number;
  /** Dias de hoje ao último dia do `contrato`, que ainda conta como dia dele:
   *  zero no próprio dia, negativo quando já passou. O último dia é o efectivo
   *  (`fimEfectivo`), o da saída quando há cessação. Está aqui pela mesma
   *  razão do `diasDeAtraso` — conta-se do mesmo `hoje` que a situação. */
  diasAteAoFim: number;
  /** Os pagamentos de **todos** os contratos da pessoa, do mais recente para o
   *  mais antigo, com o estado contado para hoje. Numa casa inteira são os do
   *  contrato, e os titulares vêem os mesmos. */
  pagamentos: Pagamento[];
  /** O do mês corrente, do `contrato`, quando há registo. Não há a quem ainda
   *  não entrou, nem a quem já saiu. */
  doMes?: Pagamento;
  /** Os vencidos e por pagar, do mais antigo ao mais recente — de todos os
   *  contratos, e não só do actual: a dívida de quem saiu continua a ser dele
   *  até se acertar com a caução (3.5), e a lista tem de a mostrar. */
  emDivida: Pagamento[];
  /** Há quantos dias está em atraso o mais antigo em dívida; zero sem dívida. */
  diasDeAtraso: number;
  /** Os contratos da pessoa que acabaram com a caução por devolver, do que
   *  acabou primeiro ao último. É a outra pendência, além da dívida: quem
   *  saiu com a caução por acertar continua à vista da gestão até ela se
   *  resolver, e não passa a "Saiu" no dia em que entrega a chave. */
  caucoesPorDevolver: Contrato[];
  /** Os contratos da pessoa que devem alguma coisa fora das rendas: o que a
   *  liquidação da caução deixou, ou a dívida de consumos (caderno das contas do
   *  excedente, decisão 14). Põem a pessoa "Em atraso", como uma renda vencida. */
  comDividaForaDasRendas: Contrato[];
  /** Dos `vencidos`, quantos entraram até ao vencimento — o "Pagamentos a
   *  tempo: 11 de 12" da ficha. Um pago depois do vencimento não conta, por
   *  pouco que seja: é a mesma fronteira do "Em atraso". */
  pagosATempo: number;
  /** Quantos pagamentos já venceram, pagos ou não. O do mês corrente só conta
   *  a partir do dia seguinte ao vencimento; até lá ainda está a tempo. Zero a
   *  quem acabou de entrar. */
  vencidos: number;
  /** Quantas reservas de espaços comuns começaram nas últimas
   *  `SEMANAS_DE_RESERVAS` semanas, até agora; as marcadas para mais logo ou
   *  para amanhã ainda não se fizeram. `null` quando a casa dele não tem
   *  espaços comuns: zero diria que não reserva, e ali não há o que reservar. */
  reservas: number | null;
  /** As ocorrências que a gestão lhe pode atribuir. **As anónimas não
   *  contam**: a gestão não sabe de quem são, e contá-las aqui era dizê-lo. */
  ocorrencias: number;
  /** Destas, as que ainda não se fecharam (`emAberto`). */
  ocorrenciasEmAberto: number;
};

/** O que `linhasDeInquilinos` lê. É a fonte da gestão com duas diferenças, e
 *  as duas são o que torna a conta honesta:
 *    `reservas`     todas as que contam, já com o histórico
 *                   (`reservasDasCasas`), e não só as marcadas;
 *    `ocorrencias`  as da gestão (`ocorrenciasDaGestao`), já sem o autor nas
 *                   anónimas — é isso que as deixa fora das contas de cada
 *                   pessoa. */
export type FonteDosInquilinos = Omit<
  FonteDaGestao, "ocorrencias" | "recibos" | "documentos" | "proprietarios" | "entidadeGestora" | "rascunhos"
  | "organizacao"
> & {
  ocorrencias: OcorrenciaDaGestao[];
};

/** Os inquilinos, um por linha: quem é ou foi titular de um contrato das
 *  casas da fonte.
 *
 *  Ordenados como as unidades — por casa, na ordem em que as casas chegam, e
 *  dentro de cada casa pelo nome da unidade, com os algarismos como números —,
 *  e **os que já saíram no fim**, pela mesma ordem entre eles. Numa casa
 *  inteira, os titulares vêm pela ordem do contrato, o principal primeiro.
 *  Duas pessoas na mesma unidade — quem sai e quem entra — vêm pela ordem em
 *  que lá moram. */
export function linhasDeInquilinos(
  fonte: FonteDosInquilinos,
  hoje = new Date(),
  regras: Regras = dadosDePagamento,
): LinhaDeInquilino[] {
  const dia = diaDe(hoje);
  const mes = anoMesDe(hoje);
  /* A janela das reservas é a do histórico: do primeiro dia que ele gera até
     agora, ao minuto. As reservas guardam "AAAA-MM-DDTHH:MM" em hora local,
     e cadeias nesse formato comparam-se como os instantes que dizem. */
  const agora = isoLocal(hoje);
  const primeiroDia = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - SEMANAS * 7);
  const desdeAJanela = `${diaDe(primeiroDia)}T00:00`;
  /* Uma casa só com espaços que não se reservam — uma sala, um estendal — não
     tem o que reservar, e "0 reservas" diria que quem lá mora não reserva. */
  const casasComEspacos = new Set(reservaveis(fonte.zonas).map((z) => z.casaId));

  const linhas = fonte.inquilinos.flatMap((inquilino): LinhaDeInquilino[] => {
    const contrato = contratoActualDe(inquilino.id, fonte.contratos, hoje);
    if (!contrato) return [];
    const unidade = fonte.unidades.find((u) => u.id === contrato.unidadeId);
    const casa = unidade && fonte.casas.find((c) => c.id === unidade.casaId);
    if (!unidade || !casa) return [];

    const dela = fonte.contratos.filter((c) => eTitular(c, inquilino.id));
    const contas = contasDosPagamentos(dela, fonte.pagamentos, hoje, regras);
    /* A dívida e a caução de um contrato com uma empresa arrendatária são da
       empresa, que é quem paga (caderno da empresa arrendatária, decisão 7): o
       residente não fica "Em atraso" nem com a caução por acertar por elas. */
    const comoArrendatario = dela.filter((c) => !c.empresa);
    const dividas = comoArrendatario.length === dela.length
      ? contas
      : contasDosPagamentos(comoArrendatario, fonte.pagamentos, hoje, regras);
    const rubricas = rubricasDe(contrato);
    const suas = fonte.ocorrencias.filter((o) => o.autorId === inquilino.id);

    return [{
      inquilino,
      contrato,
      situacao: situacaoDoContrato(contrato, hoje),
      unidade,
      casa,
      /* No dia em que este acaba de facto, ou depois: quem sai a 30 de novembro
         e entra noutro quarto a 1 de dezembro, ou no próprio dia 30 (o dia da
         troca, `contratosQueSobrepoem`), não está de saída. */
      proximo: dela
        .filter((c) => c.id !== contrato.id && chegouAVigorar(c) && c.inicio >= fimEfectivo(contrato))
        .sort((a, b) => a.inicio.localeCompare(b.inicio))[0],
      principal: contrato.titulares[0] === inquilino.id,
      outrosTitulares: titularesDe(contrato, fonte.inquilinos).filter((i) => i.id !== inquilino.id),
      desde: inquilinoDesde(inquilino.id, fonte.contratos),
      rubricas,
      mensalidade: totalMensal(rubricas),
      diasAteAoFim: diasEntre(dia, fimEfectivo(contrato)),
      pagamentos: contas.pagamentos,
      doMes: contas.pagamentos.find((p) => p.contratoId === contrato.id && p.mes === mes),
      emDivida: dividas.emDivida,
      diasDeAtraso: dividas.diasDeAtraso,
      caucoesPorDevolver: comoArrendatario
        .filter((c) => caucaoPorAcertar(estadoDaCaucao(c, hoje)))
        .sort((a, b) => acabouEm(a).localeCompare(acabouEm(b))),
      comDividaForaDasRendas: comoArrendatario.filter((c) => dividaDaSaidaPorPagar(c) > 0),
      pagosATempo: contas.pagosATempo,
      vencidos: contas.vencidos,
      reservas: casasComEspacos.has(casa.id)
        ? fonte.reservas.filter((r) =>
          r.inquilinoId === inquilino.id && desdeAJanela <= r.inicio && r.inicio <= agora).length
        : null,
      ocorrencias: suas.length,
      ocorrenciasEmAberto: suas.filter(emAberto).length,
    }];
  });

  const saiu = (l: LinhaDeInquilino) => (l.situacao === "terminado" ? 1 : 0);
  const pelaUnidade = porCasaEUnidade(fonte.casas);
  return linhas.sort((a, b) =>
    saiu(a) - saiu(b)
    || pelaUnidade(a, b)
    /* Na mesma unidade: entre os que lá moram ou vão morar, quem entrou
       primeiro; entre os que já saíram, quem saiu por último. */
    || (saiu(a)
      ? fimEfectivo(b.contrato).localeCompare(fimEfectivo(a.contrato))
      : a.contrato.inicio.localeCompare(b.contrato.inicio))
    || a.contrato.titulares.indexOf(a.inquilino.id) - b.contrato.titulares.indexOf(b.inquilino.id));
}

/* --- Contratos ----------------------------------------------------------------- */

export type { EstadoDaCaucao };

/** Um contrato visto pela gestão: entre quem, de quê, por quanto, se está a
 *  ser pago e o que tem de papéis.
 *
 *  É a linha da lista dos Contratos e o conteúdo da ficha do contrato, e traz
 *  já tudo o que as duas precisam, como as outras duas linhas.
 *
 *  **A ficha do contrato é o sítio único do dinheiro e dos papéis.** As
 *  unidades e as pessoas continuam a ser leituras do mesmo conjunto, e o
 *  dinheiro delas conta-se com as mesmas funções (`contasDosPagamentos`), mas
 *  os pagamentos por inteiro, os recibos e os documentos vivem aqui. Daí que
 *  esta linha seja a única que os traz.
 *
 *  **Uma linha por contrato**, os que acabaram incluídos: um contrato acabado
 *  continua a ser o registo do que se pagou e do que se assinou. */
export type LinhaDeContrato = {
  contrato: Contrato;
  /** Em que ponto está hoje: a mesma palavra e o mesmo critério das pessoas
   *  e do residente (`situacaoDoContrato`). */
  situacao: SituacaoDoContrato;
  unidade: Unidade;
  casa: Casa;
  /** Quem assina, pela ordem do contrato: o principal primeiro. */
  titulares: Inquilino[];
  /** As do contrato, que são o preço acordado — não o pedido da unidade. */
  rubricas: Rubricas;
  /** `totalMensal(rubricas)`. */
  mensalidade: number;
  /** Os deste contrato, e só deste, do mais recente para o mais antigo, com o
   *  estado contado para hoje. Vazio num contrato que ainda não começou. */
  pagamentos: Pagamento[];
  /** O do mês corrente, quando há registo. Só um contrato em vigor o tem. */
  doMes?: Pagamento;
  /** Os vencidos e por pagar deste contrato, do mais antigo ao mais recente.
   *  Num contrato que acabou continuam aqui até se acertarem com a caução
   *  (3.5). */
  emDivida: Pagamento[];
  /** Há quantos dias está em atraso o mais antigo em dívida; zero sem dívida. */
  diasDeAtraso: number;
  /** Dos `vencidos`, quantos entraram até ao vencimento. */
  pagosATempo: number;
  /** Quantos pagamentos deste contrato já venceram, pagos ou não. */
  vencidos: number;
  /** Onde está a caução hoje (`estadoDaCaucao`). */
  caucao: EstadoDaCaucao;
  /** O contrato que este renova, quando renova. */
  renova?: Contrato;
  /** O contrato que renova este, quando já se assinou. Quem o tem não está a
   *  terminar, por perto que esteja o fim, a não ser que se tenha registado a
   *  cessação deste, que diz o contrário. Uma renovação revogada antes de
   *  começar não conta. */
  renovadoPor?: Contrato;
  /** Os recibos de renda deste contrato, do que acaba mais tarde para trás.
   *  São do contrato e não do mês: um deles pode cobrir meio ano. */
  recibos: ReciboDeRenda[];
  /** Os documentos da família "contrato" deste contrato, pela ordem em que
   *  chegam. Os da casa não entram: são de quem lá mora, e não de um contrato. */
  documentos: Documento[];
  /** Dias de hoje ao último dia do contrato, que ainda conta como dia dele:
   *  zero no próprio dia, negativo quando já passou. O último dia é o efectivo
   *  (`fimEfectivo`), o da saída quando há cessação; quem quiser o prazo
   *  assinado lê o `fim` do contrato. */
  diasAteAoFim: number;
  /** As mensalidades deste contrato que entraram em meses que a cessação
   *  deixou de fora (`pagasForaDoContrato`): dinheiro a devolver ao inquilino,
   *  à parte da caução. */
  pagasForaDoContrato: Pagamento[];
  /** A empresa arrendatária, num contrato com empresa: `null` quando o contrato
   *  tem uma e ela já não está na loja (então diz-se "a empresa"). Sem empresa,
   *  não existe. É a quem se cobra a dívida e se devolve a caução. */
  empresa?: Empresa | null;
};

/** O que `linhasDeContratos` lê da fonte. */
export type FonteDosContratos = Pick<
  FonteDaGestao, "casas" | "unidades" | "contratos" | "inquilinos" | "pagamentos" | "recibos" | "documentos"
  | "pagasForaDoContrato" | "empresas"
>;

/** Os contratos, um por linha: todos os das casas da fonte.
 *
 *  Ordenados como as unidades — por casa, na ordem em que as casas chegam, e
 *  dentro de cada casa pelo nome da unidade, com os algarismos como números
 *  —, e na mesma unidade **do que começou mais tarde para trás**: a renovação
 *  antes do contrato que renova, quem vai entrar antes de quem lá está.
 *
 *  **Os acabados sem pendências vão para o fim**, pela mesma ordem entre eles.
 *  Pendência é dívida ou caução por devolver: um contrato acabado com uma
 *  delas ainda é trabalho, e fica no meio dos outros, no lugar da sua
 *  unidade. Um acabado sem nenhuma é só registo. */
export function linhasDeContratos(
  fonte: FonteDosContratos,
  hoje = new Date(),
  regras: Regras = dadosDePagamento,
): LinhaDeContrato[] {
  const dia = diaDe(hoje);
  const mes = anoMesDe(hoje);

  const linhas = fonte.contratos.flatMap((contrato): LinhaDeContrato[] => {
    const unidade = fonte.unidades.find((u) => u.id === contrato.unidadeId);
    const casa = unidade && fonte.casas.find((c) => c.id === unidade.casaId);
    if (!unidade || !casa) return [];

    const contas = contasDosPagamentos([contrato], fonte.pagamentos, hoje, regras);
    const rubricas = rubricasDe(contrato);

    return [{
      contrato,
      situacao: situacaoDoContrato(contrato, hoje),
      unidade,
      casa,
      titulares: titularesDe(contrato, fonte.inquilinos),
      rubricas,
      mensalidade: totalMensal(rubricas),
      pagamentos: contas.pagamentos,
      doMes: contas.pagamentos.find((p) => p.mes === mes),
      emDivida: contas.emDivida,
      diasDeAtraso: contas.diasDeAtraso,
      pagosATempo: contas.pagosATempo,
      vencidos: contas.vencidos,
      caucao: estadoDaCaucao(contrato, hoje),
      renova: contratoRenovado(contrato, fonte.contratos),
      /* Uma renovação revogada antes de começar não renova nada: o contrato
         acaba, e tem de se ver a terminar. */
      renovadoPor: renovacaoDe(contrato, fonte.contratos.filter(chegouAVigorar)),
      recibos: fonte.recibos
        .filter((r) => r.contratoId === contrato.id)
        .sort((a, b) => b.fim.localeCompare(a.fim)),
      documentos: fonte.documentos.filter((d) => d.familia === "contrato" && d.contratoId === contrato.id),
      diasAteAoFim: diasEntre(dia, fimEfectivo(contrato)),
      pagasForaDoContrato: (fonte.pagasForaDoContrato ?? []).filter((p) => p.contratoId === contrato.id),
      ...(contrato.empresa
        ? { empresa: (fonte.empresas ?? []).find((e) => e.id === contrato.empresa) ?? null }
        : {}),
    }];
  });

  const paraOFim = (l: LinhaDeContrato) => (arrumado(l) ? 1 : 0);
  const pelaUnidade = porCasaEUnidade(fonte.casas);
  return linhas.sort((a, b) =>
    paraOFim(a) - paraOFim(b)
    || pelaUnidade(a, b)
    || b.contrato.inicio.localeCompare(a.contrato.inicio));
}

/** Um contrato que já é só registo: acabou, sem dívida e com a caução
 *  devolvida. É o "Terminado" da lista dos Contratos, contado aqui pelos
 *  factos: os Contratos põem-nos no fim, e a linha da casa deixa-os de fora. */
const arrumado = (l: Pick<LinhaDeContrato, "situacao" | "emDivida" | "caucao">) =>
  l.situacao === "terminado" && l.emDivida.length === 0 && !caucaoPorAcertar(l.caucao);

/* --- Contratos em preparação --------------------------------------------------- */

/** Um contrato em preparação visto pela gestão: de quê, entre quem, por quanto
 *  e em que ponto do percurso está.
 *
 *  É a linha da lista dos Contratos — à cabeça, com o estado "Em preparação"
 *  (`gestao/contratos.ts`) — e o conteúdo da ficha do rascunho, e traz o que as
 *  duas precisam, como as outras linhas: a página não volta à loja.
 *
 *  Tem os nomes das outras linhas onde quer dizer o mesmo — `unidade`, `casa`,
 *  `titulares`, `rubricas`, `mensalidade` —, para a pesquisa, o filtro da casa
 *  e o cartão da lista dos Contratos servirem as duas sem perguntar qual é. O
 *  que a distingue é ter `rascunho` e `fase` e não ter `contrato`
 *  (`eRascunho`). */
export type LinhaDeRascunho = {
  rascunho: RascunhoDeContrato;
  /** Em que ponto do percurso está (`faseDoRascunho`): nunca "assinado", que
   *  um assinado já é contrato e não vem aqui. */
  fase: FaseDoRascunho;
  unidade: Unidade;
  casa: Casa;
  /** Quem vai assinar, pela ordem dos convites, o principal primeiro: o nome e
   *  o email que a pessoa confirmou, quando já confirmou, e os que o gestor
   *  escreveu, enquanto não. O estado de cada convite está em
   *  `rascunho.convites`, pela mesma ordem. */
  titulares: { nome: string; email: string }[];
  /** Quantos convites estão preenchidos: o "1 de 2" da legenda. */
  preenchidos: number;
  /** As do rascunho, que são o preço que se vai assinar. */
  rubricas: Rubricas;
  /** `totalMensal(rubricas)`. */
  mensalidade: number;
  /** Os donos da casa, pela ordem dela: também assinam, e o "Enviar para
   *  assinatura" escreve-lhes. */
  proprietarios: Proprietario[];
  /** Os contratos da mesma unidade que tocam as datas do rascunho, do que
   *  começa primeiro ao último. Com algum, marcar como assinado é recusado; a
   *  ficha pode dizê-lo antes de lá se chegar. Vazio quase sempre. */
  sobreposicoes: Contrato[];
  /** Os titulares que confirmaram o email de alguém que já está nos
   *  Inquilinos, sem o NIF nem o nome dessa pessoa (`emailsDeOutraPessoa`),
   *  cada um já na frase que o diz. Com algum, marcar como assinado é
   *  recusado, como com uma sobreposição, e a ficha di-lo assim que o convite
   *  fica preenchido: é aí que ainda se corrige sem reenviar nada. Vazio quase
   *  sempre. */
  emailsDeOutraPessoa: string[];
};

/** O que `linhasDeRascunhos` lê da fonte. */
export type FonteDosRascunhos = Pick<
  FonteDaGestao, "casas" | "unidades" | "contratos" | "inquilinos" | "proprietarios" | "rascunhos"
>;

/** Os contratos em preparação, um por linha: os por assinar, de unidades das
 *  casas da fonte.
 *
 *  Ordenados como os contratos — por casa, na ordem em que as casas chegam, e
 *  dentro de cada casa pelo nome da unidade —, e na mesma unidade pelo início,
 *  e depois pelo que se criou primeiro. */
export function linhasDeRascunhos(fonte: FonteDosRascunhos): LinhaDeRascunho[] {
  const linhas = fonte.rascunhos.flatMap((rascunho): LinhaDeRascunho[] => {
    if (rascunho.assinadoEm) return [];
    const unidade = fonte.unidades.find((u) => u.id === rascunho.unidadeId);
    const casa = unidade && fonte.casas.find((c) => c.id === unidade.casaId);
    if (!unidade || !casa) return [];
    const rubricas = rubricasDe(rascunho.rubricas);
    return [{
      rascunho,
      fase: faseDoRascunho(rascunho),
      unidade,
      casa,
      titulares: rascunho.convites.map((c) => (c.estado === "preenchido"
        ? { nome: c.dados.nome.trim() || c.nome, email: c.dados.email.trim() || c.email }
        : { nome: c.nome, email: c.email })),
      preenchidos: convitesPreenchidos(rascunho),
      rubricas,
      mensalidade: totalMensal(rubricas),
      proprietarios: proprietariosDe(casa, fonte.proprietarios),
      sobreposicoes: contratosQueSobrepoem(fonte.contratos, unidade.id, rascunho.inicio, rascunho.fim)
        .sort((a, b) => a.inicio.localeCompare(b.inicio)),
      emailsDeOutraPessoa: emailsDeOutraPessoa(rascunho, fonte.inquilinos).map(fraseDoEmailDeOutraPessoa),
    }];
  });

  const pelaUnidade = porCasaEUnidade(fonte.casas);
  return linhas.sort((a, b) =>
    pelaUnidade(a, b)
    || a.rascunho.inicio.localeCompare(b.rascunho.inicio)
    || a.rascunho.criadoEm.localeCompare(b.rascunho.criadoEm));
}

/** O dia a partir do qual uma unidade fica livre e sem mais nada marcado: o dia
 *  a seguir ao fim do último contrato dela que ainda não acabou — o em vigor,
 *  ou o assinado que vem a seguir —, ou hoje, se não tem nenhum. É a data com
 *  que faz sentido propor o início de um contrato novo.
 *
 *  O dia da troca (o último dia de quem sai, em que quem entra pode entrar à
 *  tarde, `contratosQueSobrepoem`) aceita-se, mas não se propõe nem se diz
 *  aqui: os contratos da casa acabam no último dia de um mês, e propor esse dia
 *  dava um contrato novo a começar a 31 e uma mensalidade a mais. Quem entra no
 *  dia da troca escreve-o.
 *
 *  Um quarto reservado a partir do mês que vem está sem contrato hoje, mas não
 *  está livre: o intervalo até lá não leva um contrato de doze meses. Por isso
 *  conta o último fim, e não o primeiro buraco. Quem quiser outras datas
 *  pergunta a `unidadesLivres`, que confere o intervalo inteiro.
 *
 *  O fim é o efectivo: um quarto denunciado para 30 de novembro fica livre a 1
 *  de dezembro, e não no fim do prazo. Numa renovação dá o mesmo, que um
 *  contrato sem cessação acaba no prazo. */
export function livreDesde(unidadeId: string, lista: readonly Contrato[], hoje = new Date()): string {
  const dia = diaDe(hoje);
  const ultimoFim = lista
    .filter((c) => c.unidadeId === unidadeId && chegouAVigorar(c) && fimEfectivo(c) >= dia)
    .map((c) => fimEfectivo(c))
    .sort()
    .pop();
  return ultimoFim ? diaSeguinte(ultimoFim) : dia;
}

/* --- O resumo ------------------------------------------------------------------ */

/** Os números do Painel, todos contados.
 *    `unidades`, `ocupadas`, `reservadas`, `disponiveis`  pelos contratos,
 *                                        uma casa inteira a contar como uma;
 *    `quartos`, `casasInteiras`          de que são feitas as unidades, para
 *                                        os textos ("14 quartos e 1 casa
 *                                        inteira"). Somam `unidades`;
 *    `mes`, `previsto`, `cobrado`        as rendas do mês corrente;
 *    `unidadesEmAtraso`, `valorEmAtraso` unidades com mensalidades vencidas e
 *                                        por pagar, e quanto somam;
 *    `problemasEmAberto`, `urgentes`     a manutenção.
 *
 *  `ocupadas` é, por definição, o número de `unidadesActivas` — as que o SaaS
 *  cobra. Conta-se aqui pelas linhas para o Painel não refazer a conta, mas a
 *  regra é a mesma, e a fonte da cobrança é aquela função.
 *
 *  A manutenção conta só problemas: uma sugestão não é manutenção, e um cesto
 *  para o vidro não pode aparecer ao lado de um esquentador avariado. "Em
 *  aberto" é o `emAberto` do lado do residente, para os dois lados contarem o
 *  mesmo.
 *
 *  O atraso conta só o dos contratos em vigor, que são os das linhas. A dívida
 *  de quem já saiu acerta-se com a caução (3.5), e esse passo ainda não
 *  existe. */
export type ResumoDaGestao = {
  unidades: number;
  quartos: number;
  casasInteiras: number;
  ocupadas: number;
  reservadas: number;
  disponiveis: number;
  mes: string;
  previsto: number;
  cobrado: number;
  unidadesEmAtraso: number;
  valorEmAtraso: number;
  problemasEmAberto: number;
  urgentes: number;
};

export function resumoDaGestao(
  linhas: LinhaDeUnidade[],
  rendas: RendasDoMes,
  lista: OcorrenciaDaGestao[],
): ResumoDaGestao {
  const emEstado = (e: EstadoDaUnidade) => linhas.filter((l) => l.estado === e).length;
  const emAtraso = linhas.filter((l) => l.emDivida.length > 0);
  const problemas = lista.filter((o) => o.tipo === "problema" && emAberto(o));
  return {
    unidades: linhas.length,
    quartos: linhas.filter((l) => l.unidade.tipo === "quarto").length,
    casasInteiras: linhas.filter((l) => l.unidade.tipo === "casa").length,
    ocupadas: emEstado("ocupado"),
    reservadas: emEstado("reservado"),
    disponiveis: emEstado("disponivel"),
    mes: rendas.mes,
    previsto: rendas.previsto,
    cobrado: rendas.cobrado,
    unidadesEmAtraso: emAtraso.length,
    valorEmAtraso: somar(emAtraso.flatMap((l) => l.emDivida.map(valorNoBanco))),
    problemasEmAberto: problemas.length,
    urgentes: problemas.filter((o) => o.urgencia === "urgente").length,
  };
}

/* --- Casas --------------------------------------------------------------------- */

/** Os dados legais da casa que a contratação pede para gerar um contrato, pela
 *  ordem em que os modelos os escrevem. São os três opcionais da `Casa`: a
 *  conta da renda e os proprietários são obrigatórios no modelo, e uma casa não
 *  entra sem eles. */
export type DadoLegal = "identificacaoPredial" | "certificadoEnergetico" | "licencaDeUtilizacao";

/** Uma casa vista pela gestão: o que é, de quem é, como está ocupada, quanto
 *  rende este mês, o que pede atenção e o que lhe falta para se contratar.
 *
 *  É a linha da lista das Casas e o conteúdo da ficha da casa, e traz já tudo o
 *  que as duas precisam, como as outras linhas. **Não é uma leitura nova**: as
 *  unidades, os contratos, os rascunhos e as ocorrências são as mesmas linhas
 *  da vista, cortadas pela casa, e o dinheiro conta-se com as funções do
 *  Painel. Somadas as casas, dá o Painel — e é por isso que nenhuma conta aqui
 *  se refaz à sua maneira.
 *
 *  O estado da casa e as palavras dos avisos vivem em `gestao/casas.ts`; aqui
 *  só se conta. */
export type LinhaDeCasa = {
  casa: Casa;
  /** Quantos quartos a casa tem, contados (`numeroDeQuartos`): numa casa por
   *  quartos, os quartos dela; numa inteira, os da tipologia — a Moita T2 tem
   *  dois, e uma unidade só. */
  quartos: number;
  /** Os donos, pela ordem da casa: os Senhorios dos contratos. */
  proprietarios: Proprietario[];
  /** As unidades da casa, as mesmas linhas de `VistaDaGestao.unidades` e pela
   *  mesma ordem: os quartos pelo nome, ou a casa inteira sozinha. */
  unidades: LinhaDeUnidade[];
  /** Numa casa arrendada inteira, a linha da única unidade dela: o contrato em
   *  vigor ou o próximo, os titulares, o estado e a ficha da unidade saem
   *  daqui, e as fotografias da casa são as dela. Numa casa por quartos não
   *  há. */
  inteira?: LinhaDeUnidade;
  /** As unidades em cada estado, e quantas são. A ocupação é `ocupadas` sobre
   *  `unidades` — "4 / 5" —, contada como a do Painel: uma reservada ainda não
   *  está ocupada, e ninguém lá paga renda. */
  ocupacao: { unidades: number; ocupadas: number; reservadas: number; disponiveis: number };
  /** As rendas do mês corrente, só dos contratos desta casa (`rendasDoMes`). */
  rendas: RendasDoMes;
  /** As unidades com mensalidades vencidas e por pagar, e quanto somam. Só as
   *  dos contratos em vigor, como no Painel: a dívida de quem já saiu vê-se na
   *  ficha do contrato e na da pessoa, e acerta-se com a caução (3.5). */
  emAtraso: { unidades: number; valor: number };
  /** Os contratos da casa que ainda não são só registo — em vigor, por
   *  começar, e os acabados com dívida ou caução por devolver —, que é o corte
   *  dos "Ativos" da lista dos Contratos, e pela ordem dela. */
  contratos: LinhaDeContrato[];
  /** Os contratos em preparação para unidades desta casa. Não ocupam nem
   *  reservam nada; é deles que sai o "A preparar" do estado da casa. */
  rascunhos: LinhaDeRascunho[];
  /** As ocorrências em aberto (`emAberto`), problemas e sugestões, e as
   *  anónimas também, já sem autor (`ocorrenciasDaGestao`). Pela pressa: os
   *  problemas do urgente ao que pode esperar, e as sugestões no fim; na mesma
   *  urgência, a que espera há mais tempo primeiro, que é a que alguém já
   *  devia ter visto. */
  ocorrencias: OcorrenciaDaGestao[];
  /** Os espaços comuns que se reservam, com os blocos de duração de cada um.
   *  Vazio numa casa sem nada para reservar. */
  zonas: Zona[];
  /** Os espaços e equipamentos comuns todos, os que se reservam e os que não,
   *  pela ordem da casa, com o que cada um é e tem: os que o regulamento
   *  nomeia e descreve na ficha da casa, e onde uma ocorrência pode ter sido.
   *  Vazio numa casa inteira. */
  espacosEEquipamentos: Zona[];
  /** As regras da casa, já com as do Regulamento Interno no que ela não
   *  disser (`regrasDe`). `null` numa casa arrendada inteira, que não as tem. */
  regras: RegrasDaCasa | null;
  /** Os documentos da própria casa (`familia: "casa"`), pela ordem em que
   *  chegam. Os de cada contrato vivem na ficha do contrato. */
  documentos: Documento[];
  /** Dias de hoje à validade do certificado energético, que ainda vale nesse
   *  dia: zero no próprio dia, negativo quando já caducou. `null` quando não
   *  há certificado, ou não tem validade — e então está em
   *  `dadosLegaisEmFalta`. Está aqui pela razão do `diasAteAoFim` dos
   *  contratos: conta-se do mesmo `hoje` que o resto da linha. */
  diasAteCaducar: number | null;
  /** Os dados legais que faltam, ou estão por acabar, para gerar um contrato
   *  desta casa, pela ordem de `DadoLegal`. Vazio quando estão todos. */
  dadosLegaisEmFalta: DadoLegal[];
  /** Numa casa por quartos, a licença está dispensada ou requerida. Não falta
   *  — está preenchida, e é verdade —, mas os modelos de quarto só sabem
   *  escrever a emitida, e o documento de um contrato de quarto desta casa
   *  sai com essa falta e não segue para assinatura. */
  licencaForaDoModelo: boolean;
};

/** O que `linhasDeCasas` lê da fonte. */
export type FonteDasCasas = Pick<
  FonteDaGestao, "casas" | "contratos" | "pagamentos" | "proprietarios" | "zonas" | "documentos"
>;

/** As linhas da vista que a casa junta, já contadas: a casa corta-as, e não as
 *  conta outra vez. */
export type LinhasParaAsCasas = {
  unidades: readonly LinhaDeUnidade[];
  contratos: readonly LinhaDeContrato[];
  rascunhos: readonly LinhaDeRascunho[];
  ocorrencias: readonly OcorrenciaDaGestao[];
};

/** Um dado escrito, e não só presente: um campo em branco num formulário, um
 *  dia, ainda não é um dado. */
const preenchido = (texto: string | undefined): texto is string => Boolean(texto?.trim());

/** O que falta a uma casa, dos três dados legais, para a contratação gerar um
 *  contrato. A licença conta como preenchida quando a situação dela tem o que
 *  essa situação pede: o número, a data e a câmara numa emitida; a data do
 *  pedido e a câmara numa requerida; nada numa dispensada. */
export function dadosLegaisEmFalta(
  casa: Pick<Casa, "identificacaoPredial" | "certificadoEnergetico" | "licencaDeUtilizacao">,
): DadoLegal[] {
  const certificado = casa.certificadoEnergetico;
  const licenca = casa.licencaDeUtilizacao;
  const licencaCompleta = licenca !== undefined && (
    licenca.situacao === "dispensada"
    || (licenca.situacao === "emitida"
      ? preenchido(licenca.numero) && preenchido(licenca.emitidaEm) && preenchido(licenca.camara)
      : preenchido(licenca.pedidaEm) && preenchido(licenca.camara)));
  const falta: DadoLegal[] = [];
  if (!preenchido(casa.identificacaoPredial)) falta.push("identificacaoPredial");
  if (!preenchido(certificado?.numero) || !preenchido(certificado?.validade)) falta.push("certificadoEnergetico");
  if (!licencaCompleta) falta.push("licencaDeUtilizacao");
  return falta;
}

/* A ordem das ocorrências da casa: os problemas pela urgência, e as sugestões,
   que não a têm, depois de todos. Um problema sem urgência — não devia haver,
   o formulário pede-a — fica entre os problemas e as sugestões. */
const PRESSA_DA_URGENCIA: Record<Urgencia, number> = { urgente: 0, incomoda: 1, podeEsperar: 2 };
const pressaDe = (o: OcorrenciaDaGestao) =>
  (o.tipo === "sugestao" ? 4 : o.urgencia ? PRESSA_DA_URGENCIA[o.urgencia] : 3);

/** As casas, uma por linha, pela ordem em que chegam: a mesma das listas das
 *  unidades, dos inquilinos e dos contratos. */
export function linhasDeCasas(
  fonte: FonteDasCasas,
  linhas: LinhasParaAsCasas,
  hoje = new Date(),
): LinhaDeCasa[] {
  const dia = diaDe(hoje);
  const mes = anoMesDe(hoje);

  return fonte.casas.map((casa): LinhaDeCasa => {
    const daCasa = <T extends { casa: Casa }>(lista: readonly T[]) => lista.filter((l) => l.casa.id === casa.id);
    const unidades = daCasa(linhas.unidades);
    const idsDasUnidades = new Set(unidades.map((l) => l.unidade.id));
    const emEstado = (e: EstadoDaUnidade) => unidades.filter((l) => l.estado === e).length;
    const emAtraso = unidades.filter((l) => l.emDivida.length > 0);
    const inteira = unidades.find((l) => l.unidade.tipo === "casa");
    const validade = casa.certificadoEnergetico?.validade;

    return {
      casa,
      quartos: numeroDeQuartos(casa, unidades.map((l) => l.unidade)),
      proprietarios: proprietariosDe(casa, fonte.proprietarios),
      unidades,
      ...(inteira ? { inteira } : {}),
      ocupacao: {
        unidades: unidades.length,
        ocupadas: emEstado("ocupado"),
        reservadas: emEstado("reservado"),
        disponiveis: emEstado("disponivel"),
      },
      rendas: rendasDoMes(mes, fonte.contratos.filter((c) => idsDasUnidades.has(c.unidadeId)), fonte.pagamentos),
      emAtraso: {
        unidades: emAtraso.length,
        valor: somar(emAtraso.flatMap((l) => l.emDivida.map(valorNoBanco))),
      },
      contratos: daCasa(linhas.contratos).filter((l) => !arrumado(l)),
      rascunhos: daCasa(linhas.rascunhos),
      ocorrencias: linhas.ocorrencias
        .filter((o) => o.casaId === casa.id && emAberto(o))
        .sort((a, b) => pressaDe(a) - pressaDe(b) || a.criada.localeCompare(b.criada)),
      zonas: reservaveis(fonte.zonas).filter((z) => z.casaId === casa.id),
      espacosEEquipamentos: fonte.zonas.filter((z) => z.casaId === casa.id),
      regras: regrasDe(casa),
      documentos: fonte.documentos.filter((d) => d.familia === "casa" && d.casaId === casa.id),
      diasAteCaducar: preenchido(validade) ? diasEntre(dia, validade) : null,
      dadosLegaisEmFalta: dadosLegaisEmFalta(casa),
      licencaForaDoModelo: casa.regime === "quartos"
        && casa.licencaDeUtilizacao !== undefined && casa.licencaDeUtilizacao.situacao !== "emitida",
    };
  });
}

/* --- Quem vê o quê ----------------------------------------------------------- */

/** Os papéis do lado da gestão. O inquilino é o único que fica de fora. */
export const PAPEIS_DA_GESTAO: readonly Papel[] = ["superadmin", "proprietario", "gestor"];

/** As casas que este utilizador gere. **O ponto único de acesso.**
 *
 *  Hoje devolve todas a quem é da gestão, porque a `Casa` ainda não tem
 *  organização e todos os perfis de gestão são a mesma empresa. Tem
 *  proprietários desde 7 de outubro de 2026, mas são os Senhorios dos
 *  contratos e não contas da app: um proprietário que entre a ver só as suas
 *  casas é um corte que se faz aqui, pelo `Casa.proprietarios`. No dia em
 *  que a app for vendida a mais do que uma, é aqui — e só aqui — que se corta
 *  por organização ou por atribuição: tudo o resto da camada parte desta
 *  lista. Com o Supabase, o corte passa para a política de acesso por linha, e
 *  esta função fica a repetir o que a base já garante. */
export function casasVisiveis(utilizador: Utilizador, todas: Casa[]): Casa[] {
  if (!PAPEIS_DA_GESTAO.includes(utilizador.papel)) return [];
  return todas;
}

/** Tudo o que o `useGestao` devolve. */
export type VistaDaGestao = {
  /** O dia a que as contas se referem, "AAAA-MM-DD". As páginas usam-no para
   *  o "faltam N dias" e o "há N dias", e assim contam do mesmo instante que
   *  os estados. */
  hoje: string;
  /** Cada casa traz consigo a conta da renda, os ids dos proprietários e os
   *  dados legais que os contratos pedem (identificação predial, certificado
   *  energético, licença de utilização), estes três quando já os há. */
  casas: Casa[];
  /** Os proprietários destas casas, e só destes. Os de uma casa, pela ordem
   *  dela, saem de `proprietariosDaCasa`. */
  proprietarios: Proprietario[];
  /** Os proprietários de uma casa, pela ordem dela: os Senhorios do contrato,
   *  para o documento e para o "Enviar para assinatura". Vazio para uma casa
   *  que não se gere. Está aqui porque as páginas não lêem o seed, onde vive
   *  `proprietariosDe`. */
  proprietariosDaCasa: (casaId: string) => Proprietario[];
  /** Os proprietários que se podem escolher para uma casa ("escolher entre os
   *  que a organização já tem"): os destas casas e os que não são de casa
   *  nenhuma — acrescentados neste browser e depois retirados da casa onde
   *  entraram. Os de casas de outra organização, um dia, não. Pela ordem em
   *  que chegam. */
  proprietariosParaEscolher: Proprietario[];
  /** Quem gere as casas por conta dos proprietários: o que os contratos de
   *  casa inteira escrevem da gestora. */
  entidadeGestora: EntidadeGestora;
  /** A marca, o recheio-tipo (11.2) e o tarifário (11.4) da organização: o
   *  que o regulamento de todas as casas escreve igual. O recheio e o
   *  tarifário editam-se nas Definições (`SeccaoDoRecheio`, pela loja da
   *  organização), e chegam aqui por `fonteDaGestao`. */
  organizacao: DadosDaOrganizacao;
  /** Tudo o que o regulamento de uma casa lê (`FonteDoRegulamento`): a casa,
   *  os espaços e equipamentos dela, as regras, a organização, a gestora e o
   *  dia de vencimento. `null` para uma casa que não se gere. É o mesmo que a
   *  página pública lê pela chave (`regulamentoPelaChave`, no seed), montado
   *  pela mesma função. */
  regulamentoDaCasa: (casaId: string) => FonteDoRegulamento | null;
  /** Uma linha por unidade — cada quarto, e cada casa inteira como uma só. */
  unidades: LinhaDeUnidade[];
  resumo: ResumoDaGestao;
  /** As rendas de cada mês pedido ("AAAA-MM"), pela ordem pedida. */
  rendasPorMes: (meses: string[]) => RendasDoMes[];
  ocorrencias: OcorrenciaDaGestao[];
  /** Os consumos de uma casa: o ano mês a mês face ao limite da casa
   *  (`consumoAnualDaCasa`) e os meses, do mais recente para trás, fechados pela
   *  base ou por fechar (`mesesDaCasa`), com a parte de cada contrato.
   *  `null` numa casa sem provisão de consumos, onde a água e a luz estão em
   *  nome de quem lá mora: não há plafond, facturas nem acerto do lado de cá;
   *  a não ser que ainda tenha facturas de quando a tinha, que se mostram para se
   *  lerem e apagarem. */
  /** Se a casa tem consumos pela gestão (facturas, plafond e acerto): alguma
   *  unidade pede provisão de consumos, ou algum contrato da casa a paga (o preço
   *  pedido muda daqui em diante, e os contratos ficam com o que se acordou). É a
   *  regra da base (`privado.gravar_fatura`, decisão 22 do caderno da vida da
   *  casa). */
  temConsumos: (casaId: string) => boolean;
  /** O quarto e quem assina um contrato desta vista, para as linhas dos meses de
   *  consumos. */
  nomesDosContratos: NomesDosContratos;
  /** O que gravar ou apagar uma factura vai fazer aos meses de consumos da casa
   *  (`efeitosDaFatura`): os avisos da folha e da ficha da factura. */
  efeitosDaFatura: (casaId: string, antes: Fatura | null, depois: FaturaEscrita | null) => EfeitoNaConta[];
  consumosDaCasa: (casaId: string) => { anual: ConsumoAnual; meses: MesDaCasa[] } | null;
  /** As reservas dos espaços destas casas: as marcadas e as das últimas oito
   *  semanas (`reservasDasCasas`). Sem as marcadas nesta visita nem os fechos
   *  da gestão, que a página das Reservas junta (`gestao/reservas.ts`). */
  reservas: Reserva[];
  /** Uma linha por pessoa que é ou foi titular de um contrato destas casas,
   *  com os que já saíram no fim. Ver `LinhaDeInquilino`. */
  inquilinos: LinhaDeInquilino[];
  /** Uma linha por contrato destas casas, os acabados incluídos, com os
   *  acabados sem pendências no fim. Ver `LinhaDeContrato`. Os assinados pelo
   *  percurso da contratação estão aqui, como os outros; os por assinar não. */
  contratos: LinhaDeContrato[];
  /** Uma linha por contrato em preparação nestas casas. Ver `LinhaDeRascunho`;
   *  a lista dos Contratos põe-nos à cabeça (`listaDosContratos`, em
   *  `gestao/contratos.ts`). */
  rascunhos: LinhaDeRascunho[];
  /** Uma linha por casa, pela ordem de `casas`. Ver `LinhaDeCasa`; o estado e
   *  os avisos escrevem-se com `gestao/casas.ts`. Não se chama `casas` porque
   *  esse nome já é a lista simples, que os filtros das outras páginas lêem. */
  linhasDasCasas: LinhaDeCasa[];
  /** As unidades que não têm contrato nenhum que toque o intervalo pedido, os
   *  dois em "AAAA-MM-DD": as que se podem propor no "Novo contrato". Pela
   *  ordem das unidades, a casa inteira incluída. Um rascunho não tira uma
   *  unidade daqui — não reserva nada —, um contrato assinado tira. */
  unidadesLivres: (inicio: string, fim: string) => LinhaDeUnidade[];
  /** O dia a partir do qual uma unidade fica livre e sem mais nada marcado
   *  (`livreDesde`): o início que se propõe ao preparar um contrato. */
  livreDesde: (unidadeId: string) => string;
  /** O dia do mês em que as mensalidades se vencem. É da organização e não do
   *  contrato — um só para todos, em `DadosDePagamento` —, e é o que a ficha
   *  do contrato escreve como dia de pagamento, nas Condições. Vem por aqui
   *  porque as páginas não lêem o seed. */
  diaDeVencimento: number;
};

/** A vista inteira, para um utilizador e um dia. É o corpo do hook, fora dele:
 *  o hook só lhe passa a fonte e a sessão, e um script passa-lhe o que quiser.
 *  Devolve `null` a quem não é da gestão. */
export function vistaDaGestao(
  utilizador: Utilizador | null,
  fonte: FonteDaGestao,
  hoje = new Date(),
  regras: Regras = dadosDePagamento,
): VistaDaGestao | null {
  if (!utilizador || !PAPEIS_DA_GESTAO.includes(utilizador.papel)) return null;

  /* Tudo desce da lista de casas: as unidades dessas casas, os contratos
     dessas unidades, os pagamentos desses contratos e as pessoas que os
     assinaram — todos os titulares, e não só o principal. Uma lista que não
     passe por aqui é uma lista que um dia mostra a casa de outra
     organização. */
  const casasDele = casasVisiveis(utilizador, fonte.casas);
  const idsDasCasas = new Set(casasDele.map((c) => c.id));
  const unidadesDele = fonte.unidades.filter((u) => idsDasCasas.has(u.casaId));
  const idsDasUnidades = new Set(unidadesDele.map((u) => u.id));
  const contratosDele = fonte.contratos.filter((c) => idsDasUnidades.has(c.unidadeId));
  const idsDosContratos = new Set(contratosDele.map((c) => c.id));
  const pagamentosDele = fonte.pagamentos.filter((p) => idsDosContratos.has(p.contratoId));
  const recibosDele = fonte.recibos.filter((r) => idsDosContratos.has(r.contratoId));
  /* Cada família pelo que a prende: os do contrato pelo contrato, os da casa
     pela casa. Um documento de contrato que dissesse também uma casa não
     passava por ela. */
  const documentosDele = fonte.documentos.filter((d) => (d.familia === "contrato"
    ? d.contratoId !== undefined && idsDosContratos.has(d.contratoId)
    : d.casaId !== undefined && idsDasCasas.has(d.casaId)));
  const idsDasPessoas = new Set(contratosDele.flatMap((c) => c.titulares));
  const inquilinosDele = fonte.inquilinos.filter((i) => idsDasPessoas.has(i.id));
  /* Os rascunhos pela unidade, como os contratos: um rascunho de uma casa que
     não se gere é trabalho de outra organização. */
  const rascunhosDele = fonte.rascunhos.filter((r) => idsDasUnidades.has(r.unidadeId));
  /* Os donos destas casas, e mais nenhum: um proprietário de uma casa que não
     se gere é um contacto de outra organização. */
  const idsDosDonos = new Set(casasDele.flatMap((c) => c.proprietarios));
  const proprietariosDele = fonte.proprietarios.filter((p) => idsDosDonos.has(p.id));
  const deAlgumaCasa = new Set(fonte.casas.flatMap((c) => c.proprietarios));
  const proprietariosParaEscolher = fonte.proprietarios.filter((p) => idsDosDonos.has(p.id) || !deAlgumaCasa.has(p.id));
  const zonasDele = fonte.zonas.filter((z) => idsDasCasas.has(z.casaId));
  /* As reservas destas casas, com o histórico gerado para o `hoje` desta
     vista. As marcadas de outra casa não passam: `reservasDasCasas` lê-as pelas
     zonas, e as zonas já estão cortadas. */
  const reservasDele = reservasDasCasas(
    {
      casas: casasDele, unidades: unidadesDele, contratos: contratosDele,
      zonas: zonasDele, reservas: fonte.reservas,
    },
    hoje,
  );

  const linhas = linhasDeUnidades(
    {
      casas: casasDele, unidades: unidadesDele, contratos: contratosDele,
      inquilinos: inquilinosDele, pagamentos: pagamentosDele,
      precosPedidos: fonte.precosPedidos?.filter((p) => idsDasUnidades.has(p.unidadeId)),
    },
    hoje,
    regras,
  );
  const lista = ocorrenciasDaGestao(fonte.ocorrencias)
    .filter((o) => idsDasCasas.has(o.casaId));
  const linhasDosContratos = linhasDeContratos(
    {
      casas: casasDele, unidades: unidadesDele, contratos: contratosDele,
      inquilinos: inquilinosDele, pagamentos: pagamentosDele,
      recibos: recibosDele, documentos: documentosDele, empresas: fonte.empresas,
      pagasForaDoContrato: (fonte.pagasForaDoContrato ?? []).filter((p) => idsDosContratos.has(p.contratoId)),
    },
    hoje,
    regras,
  );
  /* As pessoas que se conferem com os emails dos titulares são as destas
     casas, pelo corte de sempre: o nome de um inquilino de outra
     organização não sai daqui. A loja confere com todas ao assinar. */
  const linhasDosRascunhos = linhasDeRascunhos({
    casas: casasDele, unidades: unidadesDele, contratos: contratosDele, inquilinos: inquilinosDele,
    proprietarios: proprietariosDele, rascunhos: rascunhosDele,
  });

  /* Só o que é da gestora, com o nome comercial e a natureza: a fonte pode
     trazer a pessoa que gere, e o nome e o tratamento dela não são de contrato
     nenhum. */
  const entidadeGestora: EntidadeGestora = entidadeDe(fonte.entidadeGestora);
  /* Tal como chega, sem a copiar campo a campo como a entidade: é da
     organização inteira, e não há nela pessoa nenhuma a tirar. */
  const { organizacao } = fonte;

  const temConsumos = (casaId: string) => {
    const daCasa = new Set(unidadesDele.filter((u) => u.casaId === casaId).map((u) => u.id));
    return unidadesDele.some((u) => daCasa.has(u.id) && temProvisaoDeConsumos(u))
      || contratosDele.some((c) => daCasa.has(c.unidadeId) && temProvisaoDeConsumos(c) && chegouAVigorar(c));
  };
  /* O quarto e quem assina cada contrato, para as linhas dos meses de consumos. */
  const unidadePorId = new Map(unidadesDele.map((u) => [u.id, u]));
  const pessoaPorId = new Map(inquilinosDele.map((i) => [i.id, i]));
  const contratoPorId = new Map(contratosDele.map((c) => [c.id, c]));
  const nomesDosContratos: NomesDosContratos = (contratoId) => {
    const c = contratoPorId.get(contratoId);
    return {
      quarto: (c && unidadePorId.get(c.unidadeId)?.nome) ?? "",
      titulares: (c?.titulares ?? []).map((id) => pessoaPorId.get(id)?.nome ?? "").filter(Boolean),
    };
  };
  return {
    hoje: diaDe(hoje),
    casas: casasDele,
    proprietarios: proprietariosDele,
    proprietariosDaCasa: (casaId) => {
      const casa = casasDele.find((c) => c.id === casaId);
      return casa ? proprietariosDe(casa, proprietariosDele) : [];
    },
    proprietariosParaEscolher,
    entidadeGestora,
    organizacao,
    regulamentoDaCasa: (casaId) => {
      const casa = casasDele.find((c) => c.id === casaId);
      return casa ? fonteDoRegulamento(casa, zonasDele, organizacao, entidadeGestora, regras.diaDeVencimento) : null;
    },
    unidades: linhas,
    resumo: resumoDaGestao(linhas, rendasDoMes(anoMesDe(hoje), contratosDele, pagamentosDele), lista),
    rendasPorMes: (meses) => meses.map((m) => rendasDoMes(m, contratosDele, pagamentosDele)),
    ocorrencias: lista,
    temConsumos: (casaId) => temConsumos(casaId),
    nomesDosContratos,
    efeitosDaFatura: (casaId, antes, depois) => {
      const casa = casasDele.find((c) => c.id === casaId);
      if (!casa) return [];
      const faturasDaCasa = (fonte.faturas ?? []).filter((f) => f.casaId === casaId);
      const pagamentoPorChave = new Map(pagamentosDele.map((p) => [`${p.contratoId}|${p.mes}`, p]));
      return efeitosDaFatura({
        casaId,
        consumos: consumosDeUmaCasa(casa),
        faturas: faturasDaCasa,
        unidades: unidadesDele,
        contratos: contratosDele,
        meses: mesesDaCasa(casaId, consumosDeUmaCasa(casa), faturasDaCasa, unidadesDele, contratosDele,
          fonte.mesesDeConsumos ?? SEM_MESES, nomesDosContratos, diaDe(hoje), regras.diaDeVencimento, casa.acertoDesde),
        nomes: nomesDosContratos,
        pagamentoDe: (contratoId, mes) => pagamentoPorChave.get(`${contratoId}|${mes}`),
        hoje: diaDe(hoje),
        antes,
        depois,
        acertoDesde: casa.acertoDesde,
      });
    },
    consumosDaCasa: (casaId) => {
      const faturasDaCasa = (fonte.faturas ?? []).filter((f) => f.casaId === casaId && idsDasCasas.has(f.casaId));
      /* Uma casa que deixou de ter provisão (os quartos a zero, sem contratos que
         a paguem) mas ainda tem facturas continua a mostrá-las, para se lerem e
         apagarem; carregar outras é que já não (`temConsumos`). */
      if (!temConsumos(casaId) && faturasDaCasa.length === 0) return null;
      return {
        anual: consumoAnualDaCasa(casaId, faturasDaCasa, unidadesDele, hoje, contratosDele, "contratos"),
        meses: mesesDaCasa(
          casaId, consumosDeUmaCasa(casasDele.find((c) => c.id === casaId) ?? {}), faturasDaCasa, unidadesDele,
          contratosDele, fonte.mesesDeConsumos ?? SEM_MESES, nomesDosContratos, diaDe(hoje), regras.diaDeVencimento,
          casasDele.find((c) => c.id === casaId)?.acertoDesde,
        ),
      };
    },
    reservas: reservasDele,
    inquilinos: linhasDeInquilinos(
      {
        casas: casasDele, unidades: unidadesDele, contratos: contratosDele,
        inquilinos: inquilinosDele, pagamentos: pagamentosDele,
        zonas: zonasDele, reservas: reservasDele, ocorrencias: lista,
      },
      hoje,
      regras,
    ),
    contratos: linhasDosContratos,
    rascunhos: linhasDosRascunhos,
    linhasDasCasas: linhasDeCasas(
      {
        casas: casasDele, contratos: contratosDele, pagamentos: pagamentosDele,
        proprietarios: proprietariosDele, zonas: zonasDele, documentos: documentosDele,
      },
      { unidades: linhas, contratos: linhasDosContratos, rascunhos: linhasDosRascunhos, ocorrencias: lista },
      hoje,
    ),
    unidadesLivres: (inicio, fim) =>
      linhas.filter((l) => contratosQueSobrepoem(contratosDele, l.unidade.id, inicio, fim).length === 0),
    livreDesde: (unidadeId) => livreDesde(unidadeId, contratosDele, hoje),
    diaDeVencimento: regras.diaDeVencimento,
  };
}

/** A fonte com a contratação: os rascunhos por assinar à parte. Os que se
 *  assinaram, e os contratos importados, já são contratos da base desde a fase
 *  3 da passagem ao servidor — com as pessoas e o documento, gravados ao
 *  assinar ou ao importar —, e chegam na loja dos contratos como os outros.
 *  Daqui para baixo, nenhuma conta sabe de onde veio um contrato — só a ficha,
 *  que pergunta à origem (`Contrato.origem`). */
export function comAContratacao(
  base: Omit<FonteDaGestao, "rascunhos">,
  rascunhos: readonly RascunhoDeContrato[],
): FonteDaGestao {
  return { ...base, rascunhos: rascunhos.filter((r) => !r.assinadoEm) };
}

/** O que é da organização e não de uma casa: o recheio e o tarifário, com o nome
 *  comercial (`organizacao/loja.ts`), e a entidade gestora
 *  (`organizacao/gestora.ts`), as duas da base. */
export type DaOrganizacao = Pick<FonteDaGestao, "organizacao" | "entidadeGestora">;

/** A fonte de que o `useGestao` conta a vista: as casas, com o histórico do preço
 *  pedido delas, e os contratos da base (as lojas das casas, dos preços e dos
 *  contratos), a vida da casa, os rascunhos da
 *  contratação, e o que é da organização — o recheio, o tarifário e a gestora.
 *  Fora do hook para um script a montar igual, com o que tiver nas lojas. É da
 *  organização que o regulamento de cada casa e o anexo dos contratos lêem o
 *  recheio, o tarifário e a gestora (`regulamentoDaCasa`). */
export function fonteDaGestao(
  dasCasas: DadosDasCasas & Pick<FonteDaGestao, "precosPedidos">,
  dosContratos: DadosDosContratos,
  daVidaDaCasa: DadosDaVidaDaCasa,
  rascunhos: readonly RascunhoDeContrato[],
  daOrganizacao: DaOrganizacao,
  dasReceitas: { marcas: MarcasDosPagamentos } = { marcas: {} },
  hoje = new Date(),
  empresas: readonly Empresa[] = [],
): FonteDaGestao {
  /* Um contrato que saiu de um rascunho leva o instante em que o rascunho se
     preparou, que é quando as condições se propuseram do preço pedido: é o que
     os Quartos comparam com o histórico do preço (`pedidoADataDoContrato`). */
  const preparados = new Map(rascunhos.map((r) => [idDoContratoDoRascunho(r.id), r.criadoEm]));
  const comOPreparo = preparados.size === 0 ? dosContratos : {
    ...dosContratos,
    contratos: dosContratos.contratos.map((c) => {
      const preparadoEm = preparados.get(c.id);
      return preparadoEm ? { ...c, preparadoEm } : c;
    }),
  };
  const juntos = comAContratacao(
    { ...dasCasas, ...comOPreparo, ...daVidaDaCasa, ...daOrganizacao }, rascunhos,
  );
  /* Cada contrato com os lançamentos do excedente dos consumos (a dívida de
     consumos, o que espera pela caução), da loja dos meses. */
  const fonte = { ...juntos, contratos: comOsConsumos(juntos.contratos, daVidaDaCasa.mesesDeConsumos ?? SEM_MESES) };
  /* Os pagamentos pela regra do dia 8, com as marcas do gestor (caderno
     `2026-10-12-receitas.md`) e as rendas abatidas na caução: todos os
     contratos, também os assinados pelo percurso e os importados, que não
     traziam linhas de pagamento. O destino da caução já vem nos contratos, da
     liquidação (`contratos/caucao.ts`, pela loja dos contratos). */
  return {
    ...fonte,
    pagamentos: comARegraDoDia8(
      fonte.contratos, fonte.pagamentos, dasReceitas.marcas, diaDe(hoje), dadosDePagamento.diaDeVencimento,
      acertosDasRendas(lancamentosEmVigor(daVidaDaCasa.mesesDeConsumos ?? SEM_MESES)),
    ),
    pagasForaDoContrato: pagasForaDoContrato(fonte.contratos, fonte.pagamentos, dasReceitas.marcas),
    empresas,
  };
}

/** Tudo o que as páginas da gestão podem ver, contado para hoje.
 *
 *  Devolve `null` a quem não é superadmin, proprietário nem gestor, como o
 *  `useResidente` devolve `null` a quem não é inquilino.
 *
 *  Subscreve as ocorrências da base: uma avaria que um residente levanta, ou
 *  que a gestão fecha, aqui ou noutro aparelho, muda logo o número da
 *  manutenção. Subscreve também a contratação: um convite preenchido noutro
 *  separador, ou um contrato marcado como assinado, muda logo a lista dos
 *  Contratos e, no segundo caso, os Quartos, os Inquilinos e o Painel. E a
 *  loja dos contratos, que muda as mesmas páginas quando se importa ou se
 *  desfaz uma importação. E a loja das casas: uma casa criada, um preço mudado
 *  ou um espaço apagado, aqui ou noutro separador, chega a todas as páginas. E
 *  a da organização: um valor do recheio ou do tarifário mudado nas Definições
 *  chega ao regulamento de cada casa e ao anexo dos contratos. E o histórico do
 *  preço pedido (`precos/loja.ts`): um preço mudado, aqui ou noutro aparelho,
 *  escreve uma linha na base, e a ficha da unidade diz desde quando vale. O dia de
 *  hoje conta-se de cada vez que a vista se recalcula. */
export function useGestao() {
  const { utilizador } = useSessao();
  const ocorrenciasDaBase = useOcorrencias();
  const reservasDaBase = useReservas();
  const faturas = useFaturas();
  const mesesDeConsumos = useMesesDeConsumos();
  const contratacao = useContratacao();
  const dasCasas = useCasas();
  const dosContratos = useContratos();
  const organizacao = useOrganizacao();
  const gestora = useGestora();
  const marcas = useMarcasDosPagamentos();
  const precosPedidos = usePrecosPedidos();
  const empresas = useEmpresas();
  return useMemo(
    () => vistaDaGestao(
      utilizador,
      fonteDaGestao(
        { ...dasCasas, precosPedidos }, dosContratos, { ocorrencias: ocorrenciasDaBase, reservas: reservasDaBase, faturas, mesesDeConsumos },
        contratacao.rascunhos,
        { organizacao, entidadeGestora: entidadeDaGestora(gestora) },
        { marcas },
        new Date(),
        empresas,
      ),
      new Date(),
    ),
    [
      utilizador, ocorrenciasDaBase, reservasDaBase, faturas, mesesDeConsumos, contratacao, dasCasas, dosContratos,
      organizacao, gestora, marcas, precosPedidos, empresas,
    ],
  );
}
