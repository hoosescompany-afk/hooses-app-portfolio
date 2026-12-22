import { useState } from "react";
import type {
  AtributosDoQuarto, CamaDoQuarto, Casa, CasaDeBanhoDoQuarto, ContaDaRenda, DocumentoDeIdentificacao,
  ExteriorDoQuarto, LicencaDeUtilizacao, Proprietario, Regime, Rubricas, Unidade,
} from "../dados/seed";
import { quartosDaTipologia } from "../dados/seed";
import {
  ESTADO_VAZIO, operacoes, problemaDaConta, problemaDoPreco, problemaDoProprietario, problemaDosAtributos,
  problemaDosDadosDaCasa,
} from "../casas/operacoes";
import type {
  ConsequenciasDoRegime, DadosDaCasa, DadosDoProprietario, MudancaDoProprietario, MudancaDosAtributos,
  MudancaDosDadosLegais, PedidoDoRegime, PrecoDaUnidade,
} from "../casas/operacoes";
import { eurosParaEscrever, lerEuros } from "../contratacao/preparacao";
import { diaValido } from "../contratacao/rascunhos";
import { ESTADOS_CIVIS, TIPOS_DE_DOCUMENTO, emFrase } from "../contratacao/formularioDoConvite";
import type { VistaDaGestao } from "../gestao/dados";
import { contagem } from "../lib/formato";

/** O que as folhas de edição da casa escrevem e lêem: os campos como se
 *  escrevem, a passagem do que se escreveu para o que a loja das casas pede, e
 *  o erro de cada campo (caderno `2026-10-07-casa-configuravel.md`, secção 3).
 *
 *  Fora dos componentes, num ficheiro sem JSX, por duas razões: um ficheiro de
 *  componentes que exporte funções soltas perde o recarregamento rápido do Vite;
 *  e estas passagens provam-se num script, sem browser.
 *
 *  **As regras não são daqui.** Quem decide se uma casa, um preço ou um
 *  proprietário servem é a loja (`casas/operacoes.ts`), e o erro de cada campo
 *  é a razão dela, palavra por palavra: cada campo lê-se sozinho, com os outros
 *  no valor de uma base que se sabe boa (`erroPorCampo`). O que fica aqui é só o
 *  que a loja não pode saber, porque recebe números e não texto — que "12,5" é
 *  uma área e "doze" não é, que "350,50" são euros. Assim a mensagem junto ao
 *  campo e a recusa da loja, se ela recusar na mesma, dizem a mesma coisa.
 *
 *  Os campos de escolha que podem ficar por responder — a casa de banho, a
 *  cama, uma licença — escrevem-se com a cadeia vazia, que é "Por preencher". */

/* --- Os erros que se mostram -------------------------------------------------- */

/** Quando se mostra o erro de um campo: depois de se sair dele, ou de se tentar
 *  guardar — como nas condições do contrato (`CamposDasCondicoes`). Um campo a
 *  meio não é um erro, e quem está a escrever o código postal não precisa de
 *  ouvir que ainda só tem três algarismos.
 *
 *  Os campos dizem-se pelo nome, e os de um grupo pelo grupo e pelo nome
 *  ("documento.tipo", "conjuge.nif"), para dois campos com o mesmo nome não se
 *  confundirem. */
export function useErrosAMostrar() {
  const [deixados, setDeixados] = useState<ReadonlySet<string>>(new Set());
  const [tentou, setTentou] = useState(false);
  return {
    tentou,
    /** O erro deste campo, se for de mostrar. */
    erroDe: (erros: Readonly<Record<string, string | undefined>>, campo: string) =>
      (tentou || deixados.has(campo) ? erros[campo] : undefined),
    /** Saiu-se do campo: daqui em diante o erro dele mostra-se. */
    deixar: (campo: string) => setDeixados((d) => (d.has(campo) ? d : new Set(d).add(campo))),
    /** Tentou-se guardar: mostram-se os de todos. */
    tentar: () => setTentou(true),
    /** Cada abertura começa sem erros à vista. */
    recomecar: () => {
      setDeixados(new Set());
      setTentou(false);
    },
  };
}

/** O erro de cada campo, pela leitura da loja: cada campo lê-se sozinho, com
 *  os outros no valor de `base`, que se sabe boa, e a razão que a leitura der é
 *  a desse campo.
 *
 *  A loja lê os campos por ordem e devolve só a razão do primeiro que não serve
 *  — que é o que um pop-up de um passo só precisa —, e um formulário de sete
 *  campos quer o erro de cada um junto a ele. Lidos um a um, sem os outros a
 *  interferir, cada razão fica no campo dela, e com as palavras da loja. */
export function erroPorCampo<T extends object, K extends keyof T>(
  escritos: T, base: T, campos: readonly K[], problema: (x: T) => string | null,
): Partial<Record<K, string>> {
  const erros: Partial<Record<K, string>> = {};
  for (const campo of campos) {
    const razao = problema({ ...base, [campo]: escritos[campo] });
    if (razao) erros[campo] = razao;
  }
  return erros;
}

const preenchido = (x: string) => x.trim().length > 0;

/* --- A casa ------------------------------------------------------------------- */

/** Os campos dos dados da casa, pela ordem por que se escrevem: o nome, a
 *  morada, o código postal, a localidade, o concelho, o distrito e a
 *  tipologia. São os do passo "A casa" do "Nova casa" e os do "Editar" da
 *  secção (`DadosDaCasa`, da loja). */
export const CAMPOS_DA_CASA = [
  "nome", "morada", "codigoPostal", "localidade", "concelho", "distrito", "tipologia",
] as const satisfies readonly (keyof DadosDaCasa)[];

/** Os dados de uma casa, prontos a editar. */
export const dadosDaCasaEscritos = (casa: DadosDaCasa): DadosDaCasa => ({
  nome: casa.nome, morada: casa.morada, codigoPostal: casa.codigoPostal, localidade: casa.localidade,
  concelho: casa.concelho, distrito: casa.distrito, tipologia: casa.tipologia,
});

/** Uma casa por escrever, para o "Nova casa". */
export const DADOS_DA_CASA_VAZIOS: DadosDaCasa = {
  nome: "", morada: "", codigoPostal: "", localidade: "", concelho: "", distrito: "", tipologia: "",
};

/* Uma casa que a loja aceita, para ler os campos um a um. O nome é um carácter
   que ninguém escreve num nome — o nulo —, para nunca coincidir com o de uma
   casa que já exista. */
const CASA_BOA: DadosDaCasa = {
  nome: "\u0000", morada: "-", codigoPostal: "0000-000", localidade: "-", concelho: "-", distrito: "-", tipologia: "T1",
};

/** O erro de cada campo dos dados da casa. `outras` são as casas com que o
 *  nome não pode coincidir: todas, ao criar; todas menos ela, ao editar. */
export const errosDosDadosDaCasa = (escritos: DadosDaCasa, outras: readonly Casa[]) =>
  erroPorCampo(escritos, CASA_BOA, CAMPOS_DA_CASA, (x) => problemaDosDadosDaCasa(x, outras));

/** Os campos que mudaram, só esses: o que vai para `editarCasa`. Vazio quando
 *  nada mudou. Compara-se o que se escreveu sem os espaços das pontas, que a
 *  loja tira na mesma. */
export function mudancaDaCasa(escritos: DadosDaCasa, casa: DadosDaCasa): Partial<DadosDaCasa> {
  const mudanca: Partial<DadosDaCasa> = {};
  for (const campo of CAMPOS_DA_CASA) {
    if (escritos[campo].trim() !== casa[campo]) mudanca[campo] = escritos[campo];
  }
  return mudanca;
}

/* --- O preço ------------------------------------------------------------------ */

/** O preço que se pede por uma unidade, como se escreve: as três rubricas, em
 *  texto. O plafond não se escreve: é a provisão (caderno das contas do
 *  excedente, decisão 1), e a loja escreve-o. */
export type PrecoEscrito = {
  rendaHabitacional: string;
  provisaoDeConsumos: string;
  taxaDeServicos: string;
};
export type CampoDoPreco = keyof PrecoEscrito;

const CAMPOS_DO_PRECO = [
  "rendaHabitacional", "provisaoDeConsumos", "taxaDeServicos",
] as const satisfies readonly CampoDoPreco[];

/** O preço de uma unidade, pronto a editar. */
export const precoEscrito = (u: Rubricas): PrecoEscrito => ({
  rendaHabitacional: eurosParaEscrever(u.rendaHabitacional),
  provisaoDeConsumos: eurosParaEscrever(u.provisaoDeConsumos),
  taxaDeServicos: eurosParaEscrever(u.taxaDeServicos),
});

/** O preço de uma casa inteira por escrever: só a renda se escreve, e o resto
 *  fica a zero — numa casa arrendada inteira a água e a luz estão em nome de
 *  quem lá mora, e os modelos de casa inteira não escrevem a provisão nem a
 *  taxa (`CamposDasCondicoes`). */
export const PRECO_DA_CASA_INTEIRA_VAZIO: PrecoEscrito = {
  rendaHabitacional: "", provisaoDeConsumos: "0", taxaDeServicos: "0",
};

/** O preço de um quarto por escrever. */
export const PRECO_DO_QUARTO_VAZIO: PrecoEscrito = {
  rendaHabitacional: "", provisaoDeConsumos: "", taxaDeServicos: "",
};

const PRECO_BOM: PrecoDaUnidade = { rendaHabitacional: 1, provisaoDeConsumos: 0, taxaDeServicos: 0 };

const NAO_SAO_EUROS = "Escreva um valor em euros, como 350 ou 350,50.";

/** O preço escrito, lido: o que vai para a loja, ou o erro de cada campo. */
export function lerPrecoEscrito(e: PrecoEscrito): { preco?: PrecoDaUnidade; erros: Partial<Record<CampoDoPreco, string>> } {
  const erros: Partial<Record<CampoDoPreco, string>> = {};
  const numeros: Partial<Record<CampoDoPreco, number>> = {};
  for (const campo of CAMPOS_DO_PRECO) {
    if (campo === "rendaHabitacional" && !preenchido(e[campo])) {
      erros[campo] = "Escreva a renda que se pede.";
      continue;
    }
    /* Uma rubrica em branco que não seja a renda é zero: não se cobra. */
    const valor = preenchido(e[campo]) ? lerEuros(e[campo]) : 0;
    if (valor === undefined) erros[campo] = NAO_SAO_EUROS;
    else numeros[campo] = valor;
  }
  const preco: PrecoDaUnidade = {
    rendaHabitacional: numeros.rendaHabitacional ?? PRECO_BOM.rendaHabitacional,
    provisaoDeConsumos: numeros.provisaoDeConsumos ?? 0,
    taxaDeServicos: numeros.taxaDeServicos ?? 0,
  };
  /* O que se lê como número pode ainda não servir: uma renda de zero. */
  Object.assign(erros, {
    ...erroPorCampo(preco, PRECO_BOM, CAMPOS_DO_PRECO.filter((c) => numeros[c] !== undefined), problemaDoPreco),
    ...erros,
  });
  return Object.keys(erros).length > 0 ? { erros } : { preco, erros };
}

/** O total mensal do que se escreveu, ou `undefined` enquanto alguma rubrica
 *  não se lê. É o que o pop-up mostra por baixo das rubricas. */
export function totalDoPrecoEscrito(e: PrecoEscrito): number | undefined {
  const valores = (["rendaHabitacional", "provisaoDeConsumos", "taxaDeServicos"] as const)
    .map((c) => (preenchido(e[c]) ? lerEuros(e[c]) : 0));
  if (valores.some((v) => v === undefined) || !preenchido(e.rendaHabitacional)) return undefined;
  return Math.round((valores as number[]).reduce((a, b) => a + b, 0) * 100) / 100;
}

/* --- Os atributos do quarto ------------------------------------------------- */

/** Os atributos do quarto como se escrevem: a área em texto e as escolhas, com
 *  a cadeia vazia por "Por preencher". */
export type AtributosEscritos = {
  area: string;
  casaDeBanho: CasaDeBanhoDoQuarto | "";
  cama: CamaDoQuarto | "";
  exterior: ExteriorDoQuarto | "";
  mobilado: "sim" | "nao" | "";
};

export const ATRIBUTOS_VAZIOS: AtributosEscritos = { area: "", casaDeBanho: "", cama: "", exterior: "", mobilado: "" };

/** Os atributos de um quarto, prontos a editar. A área com a vírgula decimal. */
export const atributosEscritos = (q: AtributosDoQuarto): AtributosEscritos => ({
  area: q.area === undefined ? "" : String(q.area).replace(".", ","),
  casaDeBanho: q.casaDeBanho ?? "",
  cama: q.cama ?? "",
  exterior: q.exterior ?? "",
  mobilado: q.mobilado === undefined ? "" : q.mobilado ? "sim" : "nao",
});

/** "12", "12,5", "12.5", "12 m²": em metros quadrados. `undefined` quando não
 *  é um número. */
function lerArea(texto: string): number | undefined {
  const t = texto.replace(/m(²|2)/gi, "").replace(/\s/g, "").replace(",", ".");
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : undefined;
}

/** Os atributos escritos, lidos: a mudança para a loja, com `null` no que
 *  ficou por preencher — que apaga o que lá estava —, ou o erro da área. */
export function lerAtributosEscritos(e: AtributosEscritos): { atributos?: MudancaDosAtributos; erros: { area?: string } } {
  let area: number | null = null;
  if (preenchido(e.area)) {
    const lida = lerArea(e.area);
    if (lida === undefined) return { erros: { area: "Escreva a área em metros quadrados, como 12 ou 12,5." } };
    const razao = problemaDosAtributos({ area: lida });
    if (razao) return { erros: { area: razao } };
    area = lida;
  }
  return {
    atributos: {
      area,
      casaDeBanho: e.casaDeBanho || null,
      cama: e.cama || null,
      exterior: e.exterior || null,
      mobilado: e.mobilado === "" ? null : e.mobilado === "sim",
    },
    erros: {},
  };
}

/** Os atributos sem os que ficaram por preencher: o que um quarto novo leva
 *  (`PedidoDeQuarto`, que não aceita `null`). */
export const semOsPorPreencher = (a: MudancaDosAtributos): AtributosDoQuarto =>
  Object.fromEntries(Object.entries(a).filter(([, v]) => v !== null && v !== undefined)) as AtributosDoQuarto;

/* --- O regime ----------------------------------------------------------------- */

/** Até quantos quartos se criam de uma vez ao passar uma casa a quartos. Não é
 *  regra da loja — é o tamanho de um campo, para um engano de um zero a mais
 *  não criar duzentos quartos. Mais do que isto acrescentam-se um a um. */
export const MAXIMO_DE_QUARTOS_DE_UMA_VEZ = 20;

/** O que se escreve para mudar o regime: o preço da casa inteira, ou quantos
 *  quartos e o preço que todos começam por pedir. */
export type RegimeEscrito = { quantosQuartos: string; preco: PrecoEscrito };

/** Quantos quartos se propõem a uma casa que passa a quartos: os da
 *  tipologia, e pelo menos um. */
export const quartosPropostos = (tipologia: string) => String(Math.max(1, quartosDaTipologia(tipologia) ?? 1));

/** O pedido do regime novo, ou o erro de cada campo. Os quartos nascem todos
 *  com o mesmo preço e os nomes "Quarto 1" a "Quarto N", que a loja dá; cada
 *  um muda-se depois na sua ficha. */
export function lerRegimeEscrito(
  regime: Regime, e: RegimeEscrito,
): { pedido?: PedidoDoRegime; erros: Partial<Record<CampoDoPreco | "quantosQuartos", string>> } {
  const { preco, erros } = lerPrecoEscrito(e.preco);
  const todos: Partial<Record<CampoDoPreco | "quantosQuartos", string>> = { ...erros };
  let quantos = 0;
  if (regime === "quartos") {
    const t = e.quantosQuartos.trim();
    quantos = /^\d{1,3}$/.test(t) ? Number(t) : 0;
    if (quantos < 1 || quantos > MAXIMO_DE_QUARTOS_DE_UMA_VEZ) {
      todos.quantosQuartos = `Escreva quantos quartos a casa vai ter, de 1 a ${MAXIMO_DE_QUARTOS_DE_UMA_VEZ}.`;
    }
  }
  if (!preco || todos.quantosQuartos) return { erros: todos };
  return regime === "inteira"
    ? { pedido: { regime, casaInteira: preco }, erros: todos }
    : { pedido: { regime, quartos: Array.from({ length: quantos }, () => ({ ...preco })) }, erros: todos };
}

/** O que mudar o regime faz, numa frase, para a nota antes de se confirmar:
 *  "Saem o Quarto 1, o Quarto 2 e o Quarto 3, os 4 espaços e equipamentos
 *  comuns, as 2 reservas que ainda não acabaram e as regras da casa." */
export function fraseDasConsequencias(c: Extract<ConsequenciasDoRegime, { ok: true }>): string {
  /* Cada unidade é uma parte da lista, e não uma lista dentro dela: "o Quarto
     1, o Quarto 2 e os espaços", e não "o Quarto 1 e o Quarto 2 e os
     espaços". */
  const partes = [
    ...c.unidadesQueSaem.map((u) => (u.tipo === "casa" ? "a unidade da casa inteira" : `o ${u.nome}`)),
    ...(c.espacosQueSaem.length > 0
      ? [c.espacosQueSaem.length === 1 ? "o espaço comum" : `os ${c.espacosQueSaem.length} espaços e equipamentos comuns`]
      : []),
    ...(c.reservasQueSePerdem > 0
      ? [c.reservasQueSePerdem === 1 ? "a reserva que ainda não acabou" : `as ${c.reservasQueSePerdem} reservas que ainda não acabaram`]
      : []),
    ...(c.regrasQueSaem ? ["as regras da casa"] : []),
  ];
  if (partes.length === 0) return "";
  const sai = c.unidadesQueSaem.length + c.espacosQueSaem.length + c.reservasQueSePerdem + (c.regrasQueSaem ? 1 : 0) > 1;
  return `${sai ? "Saem" : "Sai"} ${emFrase(partes)}.`;
}

/* --- Retirar um quarto -------------------------------------------------------- */

/** Porque é que um quarto não se pode retirar, ou `null` quando pode — para o
 *  pop-up do quarto o dizer antes de se carregar em "Retirar", e não como erro
 *  no fim.
 *
 *  **É a própria regra da loja** (`operacoes.retirarQuarto`), corrida sobre a
 *  vista da gestão sem guardar nada: as casas, as unidades, os contratos (os
 *  terminados também) e os contratos em preparação que a página já tem. A
 *  frase é, por isso, a da recusa, palavra por palavra. Quem decide continua a
 *  ser a loja, quando se carrega: se entretanto outro separador assinou um
 *  contrato para o quarto, a recusa dela aparece na mesma. */
export function porQueNaoSeRetira(
  gestao: Pick<VistaDaGestao, "casas" | "unidades" | "contratos" | "rascunhos">,
  unidadeId: string,
  agora = new Date(),
): string | null {
  const feito = operacoes.retirarQuarto(
    ESTADO_VAZIO,
    { casas: gestao.casas, unidades: gestao.unidades.map((l) => l.unidade), zonas: [], proprietarios: [] },
    {
      contratos: gestao.contratos.map((l) => l.contrato),
      rascunhos: gestao.rascunhos.map((l) => l.rascunho),
      reservas: [],
      agora,
    },
    unidadeId,
  );
  return feito.ok ? null : feito.razao;
}

/** O que está mal no nome de um quarto, ou `null` — com as palavras da loja,
 *  pela regra dela corrida sobre a vista da gestão, sem guardar nada, como
 *  `porQueNaoSeRetira`: um nome repetido na casa, o "Casa inteira", ou, ao
 *  editar, um nome em branco. Ao acrescentar, o nome em branco não é erro: a
 *  loja dá ao quarto o nome seguinte ("Quarto 6"). `unidadeId` é o do quarto
 *  que se edita, ou `null` ao acrescentar. */
export function problemaDoNomeDoQuarto(
  gestao: Pick<VistaDaGestao, "casas" | "unidades">, casaId: string, unidadeId: string | null, nome: string,
): string | null {
  const base = { casas: gestao.casas, unidades: gestao.unidades.map((l) => l.unidade), zonas: [], proprietarios: [] };
  const contexto = { contratos: [], rascunhos: [], reservas: [], agora: new Date() };
  const feito = unidadeId
    ? operacoes.editarUnidade(ESTADO_VAZIO, base, contexto, unidadeId, { nome })
    : operacoes.acrescentarQuarto(ESTADO_VAZIO, base, contexto, casaId, { nome, ...PRECO_BOM });
  return feito.ok ? null : feito.razao;
}

/** O preço que se propõe a um quarto novo: o do último quarto da casa, que é
 *  quase sempre parecido, e se muda. Sem quartos, por escrever. */
export function precoProposto(casaId: string, unidades: readonly Unidade[]): { preco: PrecoEscrito; de?: string } {
  const ultimo = [...unidades].reverse().find((u) => u.casaId === casaId && u.tipo === "quarto");
  return ultimo ? { preco: precoEscrito(ultimo), de: ultimo.nome } : { preco: PRECO_DO_QUARTO_VAZIO };
}

/* --- O proprietário ----------------------------------------------------------- */

/** Os regimes de bens, como o estado civil de um proprietário casado os
 *  escreve: "casado sob o regime da comunhão de adquiridos". É o regime que
 *  decide se o cônjuge tem de consentir (CC, art. 1682.º-A): na separação de
 *  bens, não. */
export const REGIMES_DE_BENS = ["comunhão de adquiridos", "comunhão geral de bens", "separação de bens"] as const;
export type RegimeDeBens = (typeof REGIMES_DE_BENS)[number];

const SOB_O_REGIME = " sob o regime da ";

export type DocumentoEscrito = { tipo: DocumentoDeIdentificacao["tipo"] | ""; numero: string; validade: string };

/** Um proprietário como se escreve. O estado civil parte-se em dois — o estado
 *  e, sendo casado, o regime de bens —, que o contrato junta numa frase. */
export type ProprietarioEscrito = {
  nome: string;
  email: string;
  telemovel: string;
  nif: string;
  /** Um de `ESTADOS_CIVIS`, a cadeia vazia, ou o que estava guardado e a lista
   *  não tem — que fica como opção, em vez de o campo fingir que está vazio. */
  estadoCivil: string;
  regimeDeBens: RegimeDeBens | "";
  naturalidade: string;
  dataNascimento: string;
  morada: string;
  documento: DocumentoEscrito;
  /** Se o cônjuge, que não é dono, entra a consentir. */
  temConjuge: boolean;
  conjuge: { nome: string; nif: string; documento: DocumentoEscrito };
};

const DOCUMENTO_VAZIO: DocumentoEscrito = { tipo: "", numero: "", validade: "" };

export const PROPRIETARIO_VAZIO: ProprietarioEscrito = {
  nome: "", email: "", telemovel: "", nif: "", estadoCivil: "", regimeDeBens: "", naturalidade: "",
  dataNascimento: "", morada: "", documento: DOCUMENTO_VAZIO, temConjuge: false,
  conjuge: { nome: "", nif: "", documento: DOCUMENTO_VAZIO },
};

const documentoEscrito = (d: DocumentoDeIdentificacao | undefined): DocumentoEscrito =>
  (d ? { tipo: d.tipo, numero: d.numero, validade: d.validade } : DOCUMENTO_VAZIO);

/** Um proprietário, pronto a editar. "casada sob o regime da separação de
 *  bens" parte-se no estado e no regime; um estado que não se parta assim
 *  fica inteiro, como estava.
 *
 *  Lê-se sem olhar às maiúsculas — "Casado sob o regime da comunhão de
 *  adquiridos", como um telemóvel o escreve —, e um estado da lista volta em
 *  minúscula, que é como o contrato o escreve a meio da frase. Sem isso um
 *  estado com maiúscula ficava fora da lista, a folha não perguntava pelo
 *  cônjuge, e o cônjuge guardado ficava escondido. */
export function proprietarioEscrito(p: Proprietario): ProprietarioEscrito {
  let estadoCivil = (p.estadoCivil ?? "").trim();
  let regimeDeBens: RegimeDeBens | "" = "";
  const minusculo = estadoCivil.toLocaleLowerCase("pt-PT");
  const [estado, regime] = minusculo.split(SOB_O_REGIME);
  if (regime === undefined && ESTADOS_CIVIS.includes(minusculo)) {
    estadoCivil = minusculo;
  } else if (regime !== undefined && ESTADOS_CIVIS.includes(estado) && (REGIMES_DE_BENS as readonly string[]).includes(regime)) {
    estadoCivil = estado;
    regimeDeBens = regime as RegimeDeBens;
  }
  return {
    nome: p.nome, email: p.email, telemovel: p.telemovel, nif: p.nif ?? "",
    estadoCivil, regimeDeBens,
    naturalidade: p.naturalidade ?? "", dataNascimento: p.dataNascimento ?? "", morada: p.morada ?? "",
    documento: documentoEscrito(p.documento),
    temConjuge: Boolean(p.conjuge),
    conjuge: p.conjuge
      ? { nome: p.conjuge.nome, nif: p.conjuge.nif, documento: documentoEscrito(p.conjuge.documento) }
      : PROPRIETARIO_VAZIO.conjuge,
  };
}

/** Se o estado civil é de casado, da lista. Um que veio de fora da lista fica
 *  como se escreveu, e não pede regime: o regime já lá vai, ou não vai. */
export const eCasado = (estadoCivil: string) => estadoCivil === "casado" || estadoCivil === "casada";

/** Se o pop-up pergunta pelo cônjuge que consente: casado num regime que não a
 *  separação de bens. Quando o cônjuge também é dono, não consente — é
 *  proprietário e assina como Senhorio —, e a caixa fica por marcar. */
export const perguntaPeloConjuge = (e: Pick<ProprietarioEscrito, "estadoCivil" | "regimeDeBens">) =>
  eCasado(e.estadoCivil) && e.regimeDeBens !== "separação de bens";

/** Se o bloco do cônjuge se mostra: quando o pop-up pergunta por ele, e também
 *  quando já há um cônjuge escrito, mesmo que o estado civil já não o peça.
 *  **Um cônjuge que consente nunca desaparece sem se ver**: escondido, guardar
 *  apagava-o — e com ele o consentimento no contrato. À vista, com a caixa
 *  marcada, o estado civil diz o que está mal, e quem o quiser tirar desmarca
 *  a caixa. */
export const mostraOConjuge = (e: Pick<ProprietarioEscrito, "estadoCivil" | "regimeDeBens" | "temConjuge">) =>
  perguntaPeloConjuge(e) || e.temConjuge;

/** Os campos de um proprietário que podem ter erro, com os do documento e os
 *  do cônjuge pelo grupo. */
export type CampoDoProprietario =
  | "nome" | "email" | "telemovel" | "nif" | "estadoCivil" | "regimeDeBens" | "dataNascimento"
  | "documento.tipo" | "documento.numero" | "documento.validade"
  | "conjuge.nome" | "conjuge.nif" | "conjuge.documento.tipo" | "conjuge.documento.numero"
  | "conjuge.documento.validade";

/* O documento escrito, lido: nada quando está todo em branco, o documento
   quando está todo, e os erros do que falta quando está a meio. */
function lerDocumentoEscrito(
  d: DocumentoEscrito, prefixo: string, obrigatorio: boolean,
): { documento?: DocumentoDeIdentificacao; erros: Record<string, string> } {
  const algum = Boolean(d.tipo) || preenchido(d.numero) || preenchido(d.validade);
  if (!algum && !obrigatorio) return { erros: {} };
  const erros: Record<string, string> = {};
  if (!d.tipo || !TIPOS_DE_DOCUMENTO.includes(d.tipo)) erros[`${prefixo}.tipo`] = "Escolha o tipo de documento.";
  if (!preenchido(d.numero)) erros[`${prefixo}.numero`] = "Escreva o número do documento.";
  if (!diaValido(d.validade.trim())) erros[`${prefixo}.validade`] = "Escreva até quando o documento é válido.";
  if (Object.keys(erros).length > 0) return { erros };
  return { documento: { tipo: d.tipo as DocumentoDeIdentificacao["tipo"], numero: d.numero.trim(), validade: d.validade.trim() }, erros };
}

/* Um proprietário que a loja aceita, para ler os campos um a um. */
const PROPRIETARIO_BOM: DadosDoProprietario = { nome: "-", email: "a@b.pt", telemovel: "-" };

/** O proprietário escrito, lido: os dados para a loja, ou o erro de cada
 *  campo. O nome, o email e o telemóvel são obrigatórios; o resto, se vier,
 *  tem de estar inteiro — um documento sem validade não é um documento —, e o
 *  que ficar em branco fica "Por preencher". */
export function lerProprietarioEscrito(
  e: ProprietarioEscrito,
): { dados?: DadosDoProprietario; erros: Partial<Record<CampoDoProprietario, string>> } {
  const erros: Record<string, string> = {};

  /* O estado civil, com o regime quando é casado e o estado é da lista. */
  let estadoCivil = e.estadoCivil.trim();
  if (eCasado(estadoCivil)) {
    if (!e.regimeDeBens) erros.regimeDeBens = "Escolha o regime de bens: é ele que diz se o cônjuge tem de consentir.";
    else estadoCivil = `${estadoCivil}${SOB_O_REGIME}${e.regimeDeBens}`;
  }

  const documento = lerDocumentoEscrito(e.documento, "documento", false);
  Object.assign(erros, documento.erros);

  /* O cônjuge que consente, quando a caixa está marcada — e não só quando o
     estado civil o pede: um cônjuge escrito não se deita fora em silêncio
     (`mostraOConjuge`). Com a caixa marcada e um estado civil que não o pede,
     não se guarda: o erro vai para o estado civil ou para o regime, que é o
     que se tem de acertar, e a caixa desmarca-se para o tirar. */
  let conjuge: Proprietario["conjuge"];
  if (e.temConjuge) {
    const estado = e.estadoCivil.trim();
    if (!eCasado(estado)) {
      erros.estadoCivil = "Com um cônjuge que consente, o estado civil é casado ou casada. Se o cônjuge não consente, desmarque a caixa do cônjuge.";
    } else if (e.regimeDeBens === "separação de bens") {
      erros.regimeDeBens = "Na separação de bens o cônjuge não consente. Mude o regime, ou desmarque a caixa do cônjuge.";
    }
    if (!preenchido(e.conjuge.nome)) erros["conjuge.nome"] = "Escreva o nome do cônjuge, que o contrato escreve.";
    if (e.conjuge.nif.replace(/\D/g, "").length !== 9) erros["conjuge.nif"] = "O NIF do cônjuge tem nove algarismos.";
    const doConjuge = lerDocumentoEscrito(e.conjuge.documento, "conjuge.documento", true);
    Object.assign(erros, doConjuge.erros);
    if (doConjuge.documento && !erros["conjuge.nome"] && !erros["conjuge.nif"]) {
      conjuge = { nome: e.conjuge.nome.trim(), nif: e.conjuge.nif.trim(), documento: doConjuge.documento };
    }
  }

  const dados: DadosDoProprietario = {
    nome: e.nome.trim(), email: e.email.trim(), telemovel: e.telemovel.trim(),
    ...(preenchido(e.nif) ? { nif: e.nif } : {}),
    ...(estadoCivil ? { estadoCivil } : {}),
    ...(preenchido(e.naturalidade) ? { naturalidade: e.naturalidade } : {}),
    ...(preenchido(e.dataNascimento) ? { dataNascimento: e.dataNascimento.trim() } : {}),
    ...(documento.documento ? { documento: documento.documento } : {}),
    ...(preenchido(e.morada) ? { morada: e.morada } : {}),
    ...(conjuge ? { conjuge } : {}),
  };
  /* O que a loja lê sozinha — o nome, o email, o telemóvel, o NIF e a data —,
     com as palavras dela. */
  Object.assign(erros, erroPorCampo(
    dados, PROPRIETARIO_BOM, ["nome", "email", "telemovel", "nif", "dataNascimento"], problemaDoProprietario,
  ));
  return Object.keys(erros).length > 0 ? { erros } : { dados, erros };
}

/** Os dados lidos como mudança de um proprietário que já existe: o que ficou
 *  em branco vai a `null`, que o apaga — volta a "Por preencher". */
export function mudancaDoProprietario(dados: DadosDoProprietario): MudancaDoProprietario {
  return {
    nome: dados.nome, email: dados.email, telemovel: dados.telemovel,
    nif: dados.nif ?? null,
    estadoCivil: dados.estadoCivil ?? null,
    naturalidade: dados.naturalidade ?? null,
    dataNascimento: dados.dataNascimento ?? null,
    documento: dados.documento ?? null,
    morada: dados.morada ?? null,
    conjuge: dados.conjuge ?? null,
  };
}

/** O que falta a um proprietário para o contrato o escrever, por palavras e
 *  pela ordem do contrato: "o NIF", "o documento", "a morada". Vazio quando
 *  está completo. Serve também um que ainda não existe (o "Nova casa"). */
export function emFaltaNoProprietario(
  p: Pick<Proprietario, "nif" | "estadoCivil" | "naturalidade" | "dataNascimento" | "documento" | "morada">,
): string[] {
  return [
    !p.nif && "o NIF",
    !p.estadoCivil && "o estado civil",
    !p.naturalidade && "a naturalidade",
    !p.dataNascimento && "a data de nascimento",
    !p.documento && "o documento",
    !p.morada && "a morada",
  ].filter((x): x is string => Boolean(x));
}

/** A linha de baixo de um proprietário na lista: o que lhe falta, quando falta
 *  — "Falta o NIF", "Faltam o NIF e a morada" —, ou o email. */
export function legendaDoProprietario(p: Proprietario): string {
  const falta = emFaltaNoProprietario(p);
  if (falta.length === 0) return p.email;
  return `${falta.length === 1 ? "Falta" : "Faltam"} ${emFrase(falta)}`;
}

/* --- A conta da renda --------------------------------------------------------- */

const CONTA_BOA: ContaDaRenda = { iban: "PT50 0000 0000 0000 0000 0000 0", titular: "-" };

/** O erro de cada campo da conta da renda, com as palavras da loja. */
export const errosDaConta = (escrita: ContaDaRenda) =>
  erroPorCampo(escrita, CONTA_BOA, ["iban", "titular"] as const, problemaDaConta);

/* --- Os dados legais ---------------------------------------------------------- */

/** Os dados legais como se escrevem: a frase da caderneta, o certificado em
 *  dois campos, e a licença pela situação, com os campos da situação
 *  escolhida. A câmara é a mesma caixa na emitida e na requerida: é a mesma
 *  câmara, e mudar a situação não a apaga. */
export type DadosLegaisEscritos = {
  identificacaoPredial: string;
  certificadoNumero: string;
  certificadoValidade: string;
  licenca: LicencaDeUtilizacao["situacao"] | "";
  licencaNumero: string;
  licencaEmitidaEm: string;
  licencaPedidaEm: string;
  licencaCamara: string;
};
export type CampoDosDadosLegais = keyof DadosLegaisEscritos;

/** Os dados legais de uma casa, prontos a editar. */
export function dadosLegaisEscritos(
  casa: Pick<Casa, "identificacaoPredial" | "certificadoEnergetico" | "licencaDeUtilizacao">,
): DadosLegaisEscritos {
  const l = casa.licencaDeUtilizacao;
  return {
    identificacaoPredial: casa.identificacaoPredial ?? "",
    certificadoNumero: casa.certificadoEnergetico?.numero ?? "",
    certificadoValidade: casa.certificadoEnergetico?.validade ?? "",
    licenca: l?.situacao ?? "",
    licencaNumero: l?.situacao === "emitida" ? l.numero : "",
    licencaEmitidaEm: l?.situacao === "emitida" ? l.emitidaEm : "",
    licencaPedidaEm: l?.situacao === "requerida" ? l.pedidaEm : "",
    licencaCamara: l && l.situacao !== "dispensada" ? l.camara : "",
  };
}

const ESSE_DIA_NAO_EXISTE = "Esse dia não existe. Escolha-o no calendário.";

/** Os dados legais escritos, lidos: a mudança para a loja, com `null` no que
 *  ficou em branco, ou o erro das datas. **Podem ficar a meio**, como a loja
 *  deixa — um certificado sem validade, uma licença sem número —, porque
 *  chegam aos poucos: a ficha e o documento do contrato dizem o que falta. */
export function lerDadosLegaisEscritos(
  e: DadosLegaisEscritos,
): { mudanca?: MudancaDosDadosLegais; erros: Partial<Record<CampoDosDadosLegais, string>> } {
  const erros: Partial<Record<CampoDosDadosLegais, string>> = {};
  const data = (campo: "certificadoValidade" | "licencaEmitidaEm" | "licencaPedidaEm") => {
    const t = e[campo].trim();
    if (t && !diaValido(t)) erros[campo] = ESSE_DIA_NAO_EXISTE;
    return t;
  };
  const validade = data("certificadoValidade");
  const emitidaEm = e.licenca === "emitida" ? data("licencaEmitidaEm") : "";
  const pedidaEm = e.licenca === "requerida" ? data("licencaPedidaEm") : "";
  if (Object.keys(erros).length > 0) return { erros };

  const numero = e.certificadoNumero.trim();
  const camara = e.licencaCamara.trim();
  let licencaDeUtilizacao: LicencaDeUtilizacao | null = null;
  if (e.licenca === "emitida") licencaDeUtilizacao = { situacao: "emitida", numero: e.licencaNumero.trim(), emitidaEm, camara };
  else if (e.licenca === "requerida") licencaDeUtilizacao = { situacao: "requerida", pedidaEm, camara };
  else if (e.licenca === "dispensada") licencaDeUtilizacao = { situacao: "dispensada" };
  return {
    mudanca: {
      identificacaoPredial: e.identificacaoPredial.trim() || null,
      certificadoEnergetico: numero || validade ? { numero, validade } : null,
      licencaDeUtilizacao,
    },
    erros,
  };
}

/* --- Frases ------------------------------------------------------------------- */

/** "3 quartos", para as frases do que se fez. */
export const quantosQuartos = (n: number) => contagem(n, "quarto", "quartos");
