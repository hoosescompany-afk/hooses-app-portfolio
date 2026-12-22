import type {
  AtributosDoQuarto, Casa, CertificadoEnergetico, Consumo, ContaDaRenda, Contrato, DocumentoDeIdentificacao, EspacoSemCasa,
  LicencaDeUtilizacao, PeriodoDoDia, Proprietario, Regime, RegrasDaCasa, Reserva, Rubricas, Unidade, Zona,
} from "../dados/seed";
import {
  ALFABETO_DAS_LIGACOES, BLOCOS_DE_RESERVA, CONJUNTO_TIPICO_DE_ESPACOS, CONSUMOS, DIAS_DA_SEMANA, NOME_DA_CASA_INTEIRA,
  REGRAS_DO_REGULAMENTO, SERVICOS_DA_TAXA, TAMANHO_DA_CHAVE_DO_REGULAMENTO, TIPOS_DE_ESPACO, UM_DIA_EM_MINUTOS,
  chegouAVigorar, fimEfectivo, novaChaveDoRegulamento, quartosDaTipologia,
} from "../dados/seed";
import { diaValido, nifEscrito, telemovelEscrito } from "../contratacao/rascunhos";
import { dia } from "../gestao/quartos";
import { isoLocal } from "../lib/formato";

/** A casa configurável: o que se cria e muda nas casas, e as regras de cada
 *  mudança (caderno `2026-10-07-casa-configuravel.md`, secção 1).
 *
 *  Este ficheiro diz como se cria e se muda uma casa, e não guarda nada: as
 *  operações são funções que recebem o estado e devolvem o seguinte, ou a razão
 *  por que não o fazem, escrita para quem a vai ler no pop-up. Quem guarda é
 *  `loja.ts`. Separados, como a contratação (`rascunhos.ts` e `loja.ts`), para
 *  as regras se provarem num script, sem `localStorage` e sem React.
 *
 *  **O que se guarda é uma camada por cima do seed**, e não uma cópia dele: as
 *  casas, as unidades, as zonas e os proprietários escritos neste browser — os
 *  criados aqui e as versões novas dos do seed que se mudaram — e os ids dos do
 *  seed que se apagaram (`Camada`). Quem lê, lê a junção (`comAsCasas`), e não
 *  sabe de onde veio cada coisa. Uma cópia inteira do seed escondia, no dia em
 *  que o seed mudasse, tudo o que não se tinha mexido aqui. A conta da renda, as
 *  regras e os dados legais vivem dentro da casa, e mudam com ela.
 *
 *  **Os ids novos não colidem com os do seed**: levam um hífen e oito símbolos ao
 *  acaso ("c-k4p2bd8c"), que os do seed (c1, q14, z16, p6) nunca têm, e ao acaso
 *  e não em sequência pela razão dos rascunhos — outro separador do mesmo
 *  browser conta pela sua memória. A chave do regulamento de uma casa nova tira-se
 *  como as do seed (`novaChaveDoRegulamento`), sem repetir nenhuma, e nunca muda:
 *  é o endereço que já se partilhou.
 *
 *  **O que se recusa recusa-se aqui**, com as datas e os nomes: mudar o regime de
 *  uma casa com contratos, retirar um quarto com contratos ou com histórico,
 *  retirar o último proprietário. As que precisam dos contratos recebem-nos no
 *  `ContextoDasCasas`: os do seed e os que a contratação já assinou, e os
 *  rascunhos por assinar. */

/* --- O estado ------------------------------------------------------------------ */

/** O que se escreveu neste browser sobre uma lista do seed:
 *    `guardadas`  os objetos inteiros, novos ou versões novas dos do seed, pela
 *                 ordem em que se escreveram pela primeira vez;
 *    `apagadas`   os ids dos do seed que se apagaram. Um objeto criado aqui que
 *                 se apaga sai de `guardadas`, e não deixa rasto.
 *  Um do seed que se muda e volta a ficar igual sai de `guardadas`: "mudada
 *  neste browser" quer dizer diferente, e não tocada. */
export type Camada<T> = { guardadas: T[]; apagadas: string[] };

export type EstadoDasCasas = {
  casas: Camada<Casa>;
  unidades: Camada<Unidade>;
  zonas: Camada<Zona>;
  proprietarios: Camada<Proprietario>;
};

const camadaVazia = <T>(): Camada<T> => ({ guardadas: [], apagadas: [] });

export const ESTADO_VAZIO: EstadoDasCasas = {
  casas: camadaVazia(), unidades: camadaVazia(), zonas: camadaVazia(), proprietarios: camadaVazia(),
};

/** As quatro listas que a casa configurável escreve. Na app são as do seed, a
 *  base por baixo da camada; num script, as que se quiser. */
export type DadosDasCasas = {
  casas: Casa[];
  unidades: Unidade[];
  zonas: Zona[];
  proprietarios: Proprietario[];
};

type Itens = { casas: Casa; unidades: Unidade; zonas: Zona; proprietarios: Proprietario };
type Lista = keyof Itens;
const LISTAS: readonly Lista[] = ["casas", "unidades", "zonas", "proprietarios"];

/** Se não há nada escrito neste browser. */
export const estadoVazio = (estado: EstadoDasCasas) =>
  LISTAS.every((l) => estado[l].guardadas.length === 0 && estado[l].apagadas.length === 0);

/* Uma lista do seed com a camada por cima: os do seed pela ordem deles, menos
   os apagados e com os mudados no lugar, e os novos no fim, pela ordem em que
   nasceram. */
function juntar<T extends { id: string }>(base: readonly T[], camada: Camada<T>): T[] {
  const guardada = new Map(camada.guardadas.map((x) => [x.id, x]));
  const apagadas = new Set(camada.apagadas);
  const doSeed = new Set(base.map((x) => x.id));
  return [
    ...base.flatMap((x) => (apagadas.has(x.id) ? [] : [guardada.get(x.id) ?? x])),
    ...camada.guardadas.filter((x) => !doSeed.has(x.id)),
  ];
}

/** A base com o que se escreveu neste browser: **a junção**, que todos os
 *  leitores lêem — a gestão, o residente, a contratação, "Ver a app como" e o
 *  regulamento —, para todos verem o mesmo. As outras listas da base passam como
 *  estão. Sem nada escrito, devolve a própria base: as contas dão exactamente o
 *  que davam antes de a loja existir. */
export function comAsCasas<B extends DadosDasCasas>(base: B, estado: EstadoDasCasas): B {
  if (estadoVazio(estado)) return base;
  return {
    ...base,
    casas: juntar(base.casas, estado.casas),
    unidades: juntar(base.unidades, estado.unidades),
    zonas: juntar(base.zonas, estado.zonas),
    proprietarios: juntar(base.proprietarios, estado.proprietarios),
  };
}

/** Se dois valores dizem o mesmo: os objetos campo a campo, sem olhar à ordem
 *  das chaves, e uma chave a `undefined` como uma que não está lá. É o que o
 *  `JSON.stringify` não faz, e um objeto que voltou do `localStorage` tem as
 *  chaves pela ordem em que se escreveram. */
export function iguais(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => iguais(x, b[i]));
  }
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  const definidas = (o: object) => Object.entries(o).filter(([, v]) => v !== undefined);
  const da = definidas(a);
  const db = new Map(definidas(b));
  return da.length === db.size && da.every(([k, v]) => db.has(k) && iguais(v, db.get(k)));
}

/* Escrever um objeto na camada da sua lista: substitui o que lá estava no
   mesmo lugar, ou entra no fim; e, sendo do seed e igual ao do seed, sai. */
function gravar<L extends Lista>(estado: EstadoDasCasas, base: DadosDasCasas, lista: L, item: Itens[L]): EstadoDasCasas {
  const camada = estado[lista] as Camada<Itens[L]>;
  const doSeed = (base[lista] as Itens[L][]).find((x) => x.id === item.id);
  const resto = camada.guardadas.filter((x) => x.id !== item.id);
  let guardadas: Itens[L][];
  if (doSeed && iguais(doSeed, item)) guardadas = resto;
  else if (resto.length === camada.guardadas.length) guardadas = [...camada.guardadas, item];
  else guardadas = camada.guardadas.map((x) => (x.id === item.id ? item : x));
  return { ...estado, [lista]: { ...camada, guardadas } };
}

/* Apagar um objeto: sai da camada e, sendo do seed, fica nos apagados. */
function apagar(estado: EstadoDasCasas, base: DadosDasCasas, lista: Lista, id: string): EstadoDasCasas {
  const camada = estado[lista] as Camada<{ id: string }>;
  const doSeed = (base[lista] as { id: string }[]).some((x) => x.id === id);
  return {
    ...estado,
    [lista]: {
      guardadas: camada.guardadas.filter((x) => x.id !== id),
      apagadas: doSeed && !camada.apagadas.includes(id) ? [...camada.apagadas, id] : camada.apagadas,
    },
  };
}

/** Se uma casa foi criada neste browser, ou mudada nele — a casa, os quartos,
 *  os espaços —, ou `null` quando é a do seed tal e qual. Os proprietários não
 *  contam: são pessoas e não a casa, e um deles pode ser de várias. */
export function casaNesteBrowser(
  estado: EstadoDasCasas,
  base: Pick<DadosDasCasas, "casas" | "unidades" | "zonas">,
  casaId: string,
): "criada" | "mudada" | null {
  const doSeed = base.casas.some((c) => c.id === casaId);
  if (!doSeed) return estado.casas.guardadas.some((c) => c.id === casaId) ? "criada" : null;
  const daCasa = (lista: readonly { id: string; casaId: string }[], camada: Camada<{ id: string; casaId: string }>) =>
    camada.guardadas.some((x) => x.casaId === casaId)
    || camada.apagadas.some((id) => lista.find((x) => x.id === id)?.casaId === casaId);
  return estado.casas.guardadas.some((c) => c.id === casaId) || estado.casas.apagadas.includes(casaId)
    || daCasa(base.unidades, estado.unidades) || daCasa(base.zonas, estado.zonas)
    ? "mudada"
    : null;
}

/* --- O que as recusas precisam de saber ------------------------------------------ */

/** O que as operações precisam de saber do resto da app para recusar:
 *    `contratos`  todos, os do seed e os que a contratação já assinou — os
 *                 terminados também, que são o histórico de uma unidade;
 *    `rascunhos`  os contratos em preparação, que não reservam nada mas também
 *                 não se deixam órfãos; os assinados que venham aqui não contam;
 *    `reservas`   as marcadas, para dizer quantas se perdem ao apagar um espaço;
 *    `agora`      o instante, para separar o terminado do em vigor e o que já
 *                 passou do que vem. */
export type ContextoDasCasas = {
  contratos: readonly Pick<Contrato, "id" | "unidadeId" | "inicio" | "fim" | "terminaEm">[];
  rascunhos: readonly { unidadeId: string; assinadoEm?: string }[];
  reservas: readonly Pick<Reserva, "zonaId" | "inicio" | "minutos">[];
  agora: Date;
};

/** O que cada operação devolve: o estado seguinte e o que se fez, ou a razão
 *  por que não se fez. Uma recusa não muda nada. */
export type Passo<T = object> = ({ ok: true; estado: EstadoDasCasas } & T) | Recusa;
export type Recusa = { ok: false; razao: string };

const recusa = (razao: string): Recusa => ({ ok: false, razao });
const recusada = (x: unknown): x is Recusa =>
  typeof x === "object" && x !== null && "ok" in x && (x as Recusa).ok === false;

const hojeDe = (agora: Date) => isoLocal(agora).slice(0, 10);

/** Os contratos de uma unidade, arrumados pela pergunta que as recusas fazem:
 *  os que ainda não acabaram (em vigor ou por começar), os que já acabaram, e
 *  quantos se estão a preparar.
 *
 *  Pelo fim efectivo: um contrato que acabou antes do prazo já não prende a
 *  unidade. Um revogado antes de começar não está por começar, que nunca vai
 *  começar, mas fica nos terminados: é histórico da unidade, e a base não a
 *  deixa apagar enquanto ele existir. */
function contratosDaUnidade(unidadeId: string, contexto: ContextoDasCasas) {
  const hoje = hojeDe(contexto.agora);
  const dela = contexto.contratos
    .filter((c) => c.unidadeId === unidadeId)
    .sort((a, b) => a.inicio.localeCompare(b.inicio));
  const vivo = (c: (typeof dela)[number]) => chegouAVigorar(c) && fimEfectivo(c) >= hoje;
  const terminados = dela.filter((c) => !vivo(c));
  return {
    vivos: dela.filter(vivo),
    terminados,
    /* Se algum dos terminados chegou a ter um dia. Sem nenhum, o histórico é só
       de contratos revogados antes de começar: ninguém lá morou nem pagou, e a
       recusa não o pode dizer. */
    alguemMorou: terminados.some(chegouAVigorar),
    emPreparacao: contexto.rascunhos.filter((r) => r.unidadeId === unidadeId && !r.assinadoEm).length,
    hoje,
  };
}

/* "O Quarto 2", "A casa": como uma unidade começa uma frase. */
const aUnidade = (u: Pick<Unidade, "nome" | "tipo">) => (u.tipo === "casa" ? "A casa" : `O ${u.nome}`);

/* Um contrato que ainda não acabou, dito pelo que importa: até quando, ou a
   partir de quando. */
const oContrato = (c: Pick<Contrato, "inicio" | "fim" | "terminaEm">, hoje: string) =>
  (c.inicio > hoje ? `um contrato que começa a ${dia(c.inicio)}` : `um contrato em vigor até ${dia(fimEfectivo(c))}`);

/* --- Os ids -------------------------------------------------------------------- */

function aoAcaso(tamanho: number): string {
  const bytes = new Uint8Array(tamanho);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
  else for (let i = 0; i < tamanho; i++) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (b) => ALFABETO_DAS_LIGACOES[b % ALFABETO_DAS_LIGACOES.length]).join("");
}

/** Um id novo, com o prefixo da lista — `c` casa, `q` quarto, `u` casa inteira,
 *  `z` espaço, `p` proprietário —, que nenhum objeto da junção ainda tem. */
function novoId(prefixo: string, usados: ReadonlySet<string>): string {
  for (;;) {
    const id = `${prefixo}-${aoAcaso(8)}`;
    if (!usados.has(id)) return id;
  }
}

const idsDe = (...listas: readonly { id: string }[][]) => new Set(listas.flatMap((l) => l.map((x) => x.id)));

/** Uma chave do regulamento que nenhuma casa da junção tem. */
function chaveNova(casas: readonly Casa[]): string {
  const usadas = new Set(casas.map((c) => c.chaveDoRegulamento));
  for (;;) {
    const chave = novaChaveDoRegulamento();
    if (!usadas.has(chave) && chave.length === TAMANHO_DA_CHAVE_DO_REGULAMENTO) return chave;
  }
}

/* --- Ler o que se pede ------------------------------------------------------------
   Cada pedido lê-se campo a campo e devolve o objeto arrumado — os espaços a
   mais cortados, o NIF e o telemóvel escritos como a app os escreve, o que
   ficou em branco a não existir — ou a recusa do primeiro campo que não serve. */

const texto = (x: string | undefined | null) => (x ?? "").trim();
const comprimento = (x: string | undefined | null) => texto(x).length > 0;
const centimos = (euros: number) => Math.round(euros * 100) / 100;
const eInteiro = (n: unknown, de: number, ate: number): n is number =>
  typeof n === "number" && Number.isInteger(n) && n >= de && n <= ate;

/** Os dados da casa que se escrevem no passo "A casa" e no "Editar" da secção:
 *  o nome, a morada e o código postal, a localidade, o concelho e o distrito, e
 *  a tipologia. O regime muda-se à parte (`mudarRegime`): muda o que a casa
 *  arrenda, e não só uma palavra. */
export type DadosDaCasa = Pick<
  Casa, "nome" | "morada" | "codigoPostal" | "localidade" | "concelho" | "distrito" | "tipologia"
>;

/** "2830-000", de "2830000", "2830 000" ou "2830-000". `undefined` quando não
 *  tem sete algarismos. */
export function codigoPostalEscrito(codigo: string): string | undefined {
  const algarismos = codigo.replace(/[\s-]/g, "");
  return /^\d{7}$/.test(algarismos) ? `${algarismos.slice(0, 4)}-${algarismos.slice(4)}` : undefined;
}

function lerDadosDaCasa(d: DadosDaCasa, outras: readonly Casa[]): DadosDaCasa | Recusa {
  const nome = texto(d.nome);
  if (!nome) return recusa("Falta o nome da casa, que é o que aparece em todo o lado, como \"Barreiro T4\".");
  if (outras.some((c) => c.nome.trim().toLocaleLowerCase("pt-PT") === nome.toLocaleLowerCase("pt-PT"))) {
    return recusa(`Já há uma casa chamada ${nome}. O nome é o que distingue as casas em toda a app.`);
  }
  if (!comprimento(d.morada)) return recusa("Falta a morada: a rua, o número e o andar ou a fração.");
  const codigoPostal = codigoPostalEscrito(texto(d.codigoPostal));
  if (!codigoPostal) return recusa("O código postal tem sete algarismos, escritos como 2830-000.");
  if (!comprimento(d.localidade)) return recusa("Falta a localidade.");
  if (!comprimento(d.concelho)) return recusa("Falta o concelho.");
  if (!comprimento(d.distrito)) return recusa("Falta o distrito.");
  const tipologia = texto(d.tipologia).toUpperCase();
  if (quartosDaTipologia(tipologia) === undefined) {
    return recusa("A tipologia escreve-se como na caderneta: T2, T3, ou T3+1.");
  }
  return {
    nome, morada: texto(d.morada), codigoPostal, localidade: texto(d.localidade), concelho: texto(d.concelho),
    distrito: texto(d.distrito), tipologia,
  };
}

/** O preço que se pede por uma unidade: as três rubricas. O plafond da unidade
 *  é a provisão, desde 25 de outubro de 2026 (caderno das contas do excedente,
 *  decisão 1): o limite de cada contrato é a provisão que ele assinou, e a
 *  coluna da base, que é obrigatória, recebe a provisão até se apagar. */
export type PrecoDaUnidade = Rubricas;

function lerPreco(p: PrecoDaUnidade): (Rubricas & { plafondDeConsumo: number }) | Recusa {
  const valores = [p.rendaHabitacional, p.provisaoDeConsumos, p.taxaDeServicos];
  if (valores.some((v) => typeof v !== "number" || !Number.isFinite(v) || v < 0)) {
    return recusa("A renda, a provisão de consumos e a taxa de serviços são valores em euros, de zero para cima.");
  }
  if (p.rendaHabitacional <= 0) return recusa("A renda habitacional tem de ser maior do que zero.");
  return {
    rendaHabitacional: centimos(p.rendaHabitacional),
    provisaoDeConsumos: centimos(p.provisaoDeConsumos),
    taxaDeServicos: centimos(p.taxaDeServicos),
    plafondDeConsumo: centimos(p.provisaoDeConsumos),
  };
}

/** Os atributos de um quarto como se mudam: `null` apaga o que lá estava, e o
 *  campo volta a "Por preencher". */
export type MudancaDosAtributos = { [K in keyof AtributosDoQuarto]?: AtributosDoQuarto[K] | null };

function lerAtributos(a: MudancaDosAtributos, antes: AtributosDoQuarto = {}): AtributosDoQuarto | Recusa {
  const r: AtributosDoQuarto = { ...antes };
  const mudar = <K extends keyof AtributosDoQuarto>(k: K) => {
    if (!(k in a) || a[k] === undefined) return;
    if (a[k] === null) delete r[k];
    else r[k] = a[k] as AtributosDoQuarto[K];
  };
  (["area", "casaDeBanho", "cama", "exterior", "mobilado"] as const).forEach(mudar);
  if (r.area !== undefined) {
    if (typeof r.area !== "number" || !Number.isFinite(r.area) || r.area <= 0 || r.area > 500) {
      return recusa("A área do quarto escreve-se em metros quadrados, maior do que zero.");
    }
    r.area = Math.round(r.area * 100) / 100;
  }
  if (r.casaDeBanho !== undefined && r.casaDeBanho !== "privativa" && r.casaDeBanho !== "partilhada") {
    return recusa("A casa de banho do quarto é privativa ou partilhada.");
  }
  if (r.cama !== undefined && r.cama !== "solteiro" && r.cama !== "casal") {
    return recusa("A cama é de solteiro ou de casal.");
  }
  if (r.exterior !== undefined && r.exterior !== "varanda" && r.exterior !== "janela" && r.exterior !== "nenhum") {
    return recusa("O quarto tem varanda, janela para a rua, ou nenhuma das duas.");
  }
  if (r.mobilado !== undefined && typeof r.mobilado !== "boolean") return recusa("O quarto é mobilado ou não é.");
  return r;
}

/** Um quarto como se pede: o nome — que por omissão é "Quarto N", o número a
 *  seguir ao maior que a casa já tem —, o preço e os atributos, que podem
 *  ficar para a ficha. */
export type PedidoDeQuarto = { nome?: string } & PrecoDaUnidade & AtributosDoQuarto;

/* O nome que se propõe ao quarto seguinte de uma casa. */
function proximoNomeDeQuarto(nomes: readonly string[]): string {
  const numeros = nomes.map((n) => /^Quarto (\d+)$/i.exec(n.trim())?.[1]).filter(Boolean).map(Number);
  return `Quarto ${Math.max(nomes.length, ...numeros) + 1}`;
}

/** O nome que o quarto seguinte de uma casa leva por omissão: "Quarto 6" numa
 *  casa com cinco. Para o campo do pop-up o propor. */
export function nomeDoProximoQuarto(casaId: string, unidades: readonly Unidade[]): string {
  return proximoNomeDeQuarto(unidades.filter((u) => u.casaId === casaId).map((u) => u.nome));
}

const mesmoNome = (a: string, b: string) => a.trim().toLocaleLowerCase("pt-PT") === b.trim().toLocaleLowerCase("pt-PT");

function lerQuarto(
  pedido: PedidoDeQuarto, casaId: string, nomesDaCasa: string[], usados: Set<string>,
): Unidade | Recusa {
  const nome = texto(pedido.nome) || proximoNomeDeQuarto(nomesDaCasa);
  if (mesmoNome(nome, NOME_DA_CASA_INTEIRA)) return recusa(`"${NOME_DA_CASA_INTEIRA}" é o nome da unidade de uma casa arrendada inteira.`);
  if (nomesDaCasa.some((n) => mesmoNome(n, nome))) return recusa(`Já há um ${nome} nesta casa. Cada quarto tem o seu nome.`);
  const preco = lerPreco(pedido);
  if (recusada(preco)) return preco;
  const atributos = lerAtributos(pedido);
  if (recusada(atributos)) return atributos;
  const id = novoId("q", usados);
  usados.add(id);
  nomesDaCasa.push(nome);
  return { id, casaId, tipo: "quarto", nome, ...preco, ...atributos };
}

/** Um proprietário como se acrescenta: o nome, o email e o telemóvel sempre, e
 *  o resto quando se souber — o que faltar fica "Por preencher". */
export type DadosDoProprietario = Omit<Proprietario, "id">;

/** Os dados de um proprietário como se mudam: `null` apaga o campo. O nome, o
 *  email e o telemóvel não se apagam. */
export type MudancaDoProprietario = Partial<Pick<DadosDoProprietario, "nome" | "email" | "telemovel">> & {
  [K in "nif" | "estadoCivil" | "naturalidade" | "dataNascimento" | "documento" | "morada" | "conjuge"]?:
    DadosDoProprietario[K] | null;
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const TIPOS_DE_DOCUMENTO: readonly DocumentoDeIdentificacao["tipo"][] = [
  "Cartão de Cidadão", "Passaporte", "Título de residência",
];

function lerDocumento(d: DocumentoDeIdentificacao | undefined, de: string): DocumentoDeIdentificacao | undefined | Recusa {
  if (d === undefined) return undefined;
  if (!TIPOS_DE_DOCUMENTO.includes(d.tipo) || !comprimento(d.numero) || !diaValido(texto(d.validade))) {
    return recusa(`O documento ${de} leva o tipo, o número e a validade.`);
  }
  return { tipo: d.tipo, numero: texto(d.numero), validade: texto(d.validade) };
}

function lerProprietario(d: DadosDoProprietario, id: string): Proprietario | Recusa {
  const nome = texto(d.nome);
  if (!nome) return recusa("Falta o nome do proprietário.");
  const email = texto(d.email).toLowerCase();
  if (!EMAIL.test(email)) return recusa("O email do proprietário não parece válido.");
  if (!comprimento(d.telemovel)) return recusa("Falta o telemóvel do proprietário.");
  const nif = texto(d.nif);
  if (nif && nif.replace(/\D/g, "").length !== 9) return recusa("O NIF tem nove algarismos.");
  const nascimento = texto(d.dataNascimento);
  if (nascimento && !diaValido(nascimento)) return recusa("A data de nascimento não é um dia que exista.");
  const documento = lerDocumento(d.documento, "do proprietário");
  if (recusada(documento)) return documento;
  let conjuge: Proprietario["conjuge"];
  if (d.conjuge) {
    const doc = lerDocumento(d.conjuge.documento, "do cônjuge");
    const nifDoConjuge = texto(d.conjuge.nif);
    if (recusada(doc) || !doc || !comprimento(d.conjuge.nome) || nifDoConjuge.replace(/\D/g, "").length !== 9) {
      return recusa("O cônjuge que consente leva o nome, o NIF e o documento, que o contrato escreve.");
    }
    conjuge = { nome: texto(d.conjuge.nome), nif: nifEscrito(nifDoConjuge), documento: doc };
  }
  const opcional = (k: "estadoCivil" | "naturalidade" | "morada") => (comprimento(d[k]) ? { [k]: texto(d[k]) } : {});
  return {
    id, nome,
    ...(nif ? { nif: nifEscrito(nif) } : {}),
    ...opcional("estadoCivil"),
    ...opcional("naturalidade"),
    ...(nascimento ? { dataNascimento: nascimento } : {}),
    ...(documento ? { documento } : {}),
    ...opcional("morada"),
    email,
    telemovel: telemovelEscrito(texto(d.telemovel)),
    ...(conjuge ? { conjuge } : {}),
  };
}

/** "PT50 0000 0001 1111 1111 1111 1", de como se escreveu. `undefined` quando
 *  não tem a forma de um IBAN: duas letras, dois algarismos e onze a trinta
 *  letras ou algarismos. O algarismo de controlo não se confere — os IBAN do
 *  seed são inválidos de propósito, e quem confere é o banco. */
export function ibanEscrito(iban: string): string | undefined {
  const cru = iban.replace(/\s/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(cru)) return undefined;
  return cru.match(/.{1,4}/g)?.join(" ");
}

function lerConta(c: ContaDaRenda): ContaDaRenda | Recusa {
  const iban = ibanEscrito(texto(c.iban));
  if (!iban) return recusa("O IBAN começa por duas letras e dois algarismos, como PT50, e tem pelo menos quinze caracteres.");
  const titular = texto(c.titular);
  if (!titular) return recusa("Falta o titular da conta, com o nome que o banco mostra a quem transfere.");
  return { iban, titular };
}

/* O cônjuge de um dono que também é dono da mesma casa: assina como Senhorio,
   e não consente ao lado (`proprietariosCoerentes`). */
function conjugeQueEDono(donos: readonly Proprietario[]): string | null {
  const nifDe = (nif: string | undefined) => (nif ?? "").replace(/\D/g, "");
  for (const p of donos) {
    const dele = nifDe(p.conjuge?.nif);
    const outro = dele ? donos.find((x) => x !== p && nifDe(x.nif) === dele) : undefined;
    if (outro) {
      return `${outro.nome} está como cônjuge de ${p.nome}, que consente sem ser dono. Sendo também proprietário `
        + `desta casa, assina como Senhorio: tire-o primeiro de cônjuge de ${p.nome}.`;
    }
  }
  return null;
}

/** Um espaço ou equipamento como se pede na folha do espaço. O ícone, por
 *  omissão, é o do tipo de espaço; o que tem, por omissão, nada; e os blocos só
 *  num que se reserva. */
export type PedidoDeZona = Omit<EspacoSemCasa, "icone" | "tem" | "blocos"> & {
  icone?: string;
  tem?: string[];
  blocos?: number[];
};

/** O mesmo, para mudar: só o que vier muda, e `null` apaga um campo opcional. */
export type MudancaDaZona = { [K in keyof PedidoDeZona]?: PedidoDeZona[K] | null };

/* "HH:MM" de um dia; "24:00" só para fechar. */
const eHora = (hhmm: string | undefined, podeSer24 = false) =>
  hhmm !== undefined && /^\d\d:\d\d$/.test(hhmm)
  && (Number(hhmm.slice(0, 2)) < 24 ? Number(hhmm.slice(3)) < 60 : podeSer24 && hhmm === "24:00");
const minutosDe = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));

/** O que um espaço tem, arrumado como o tipo `Zona` o quer: primeiro os da
 *  lista do tipo de espaço, pela ordem dela e com as palavras dela, depois os
 *  escritos à mão, pela ordem em que vieram; sem repetidos nem vazios. */
export function temArrumado(tipoDeEspaco: Zona["tipoDeEspaco"], tem: readonly string[]): string[] {
  const lista = TIPOS_DE_ESPACO.find((t) => t.id === tipoDeEspaco)?.tem ?? [];
  const chave = (s: string) => s.trim().toLocaleLowerCase("pt-PT");
  const escritos = [...new Map(tem.filter((t) => t.trim()).map((t) => [chave(t), t.trim()])).values()];
  const daLista = lista.filter((t) => escritos.some((e) => chave(e) === chave(t)));
  const livres = escritos.filter((e) => !lista.some((t) => chave(t) === chave(e)));
  return [...daLista, ...livres];
}

/** Os blocos em palavras, para as recusas: "240 min", "48 horas". */
const bloco = (minutos: number) =>
  (minutos >= UM_DIA_EM_MINUTOS ? `${minutos / 60} horas` : `${minutos} min`);

function lerZona(p: PedidoDeZona, id: string, casaId: string, outrasDaCasa: readonly Zona[]): Zona | Recusa {
  const nome = texto(p.nome);
  if (!nome) return recusa("Falta o nome do espaço, como \"Cozinha\" ou \"Máquina de lavar roupa\".");
  if (outrasDaCasa.some((z) => z.id !== id && mesmoNome(z.nome, nome))) {
    return recusa(`Já há um espaço chamado ${nome} nesta casa.`);
  }
  const tipoDeEspaco = TIPOS_DE_ESPACO.find((t) => t.id === p.tipoDeEspaco);
  if (!tipoDeEspaco) return recusa("Escolha o tipo de espaço.");
  if (p.tipo !== "espaco" && p.tipo !== "equipamento") return recusa("Diga se é um espaço ou um equipamento.");
  if (p.capacidade !== undefined && !eInteiro(p.capacidade, 1, 200)) {
    return recusa("A capacidade é um número de pessoas, de uma para cima.");
  }
  const opcional = (k: "descricao" | "localizacao" | "nota") => (comprimento(p[k]) ? { [k]: texto(p[k]) } : {});
  const zona: Zona = {
    id, casaId, nome,
    icone: texto(p.icone) || tipoDeEspaco.icone,
    blocos: [],
    tipo: p.tipo,
    reservavel: Boolean(p.reservavel),
    tipoDeEspaco: tipoDeEspaco.id,
    ...opcional("descricao"),
    ...opcional("localizacao"),
    tem: temArrumado(tipoDeEspaco.id, p.tem ?? []),
    ...(p.capacidade !== undefined ? { capacidade: p.capacidade } : {}),
  };
  if (!zona.reservavel) return { ...zona, ...opcional("nota") };

  const blocos = [...new Set(p.blocos ?? [])].sort((a, b) => a - b);
  if (blocos.length === 0) return recusa("Um espaço que se reserva tem pelo menos um bloco de duração.");
  if (blocos.some((b) => !BLOCOS_DE_RESERVA.includes(b))) {
    return recusa("Os blocos escolhem-se da lista, de 10 minutos a 48 horas.");
  }
  if (p.passo !== undefined && !eInteiro(p.passo, 1, 240)) {
    return recusa("O passo é de quantos em quantos minutos começa uma reserva, de 1 a 240.");
  }
  if (p.abre !== undefined && !eHora(p.abre)) return recusa("A hora de abrir escreve-se HH:MM, como 08:00.");
  if (p.fecha !== undefined && !eHora(p.fecha, true)) return recusa("A hora de fechar escreve-se HH:MM, como 22:00, ou 24:00.");
  const abre = p.abre ?? "07:00";
  const fecha = p.fecha ?? "23:00";
  if (minutosDe(abre) >= minutosDe(fecha)) return recusa(`O espaço fecha antes de abrir: das ${abre} às ${fecha}.`);
  const maior = Math.max(0, ...blocos.filter((b) => b < UM_DIA_EM_MINUTOS));
  if (minutosDe(abre) + maior > minutosDe(fecha)) {
    return recusa(`Um bloco de ${bloco(maior)} não cabe entre as ${abre} e as ${fecha}: ninguém o conseguia marcar.`);
  }
  if (p.limite !== undefined && (!eInteiro(p.limite.vezes, 1, 20) || (p.limite.por !== "dia" && p.limite.por !== "semana"))) {
    return recusa("O limite é um número de vezes por dia ou por semana, por quarto.");
  }
  if (p.antecedenciaMaxima !== undefined && !eInteiro(p.antecedenciaMaxima, 1, 365)) {
    return recusa("A antecedência é um número de dias, de um para cima.");
  }
  return {
    ...zona,
    blocos,
    ...(p.passo !== undefined ? { passo: p.passo } : {}),
    ...(p.abre !== undefined ? { abre: p.abre } : {}),
    ...(p.fecha !== undefined ? { fecha: p.fecha } : {}),
    ...opcional("nota"),
    ...(p.limite !== undefined ? { limite: { vezes: p.limite.vezes, por: p.limite.por } } : {}),
    ...(p.antecedenciaMaxima !== undefined ? { antecedenciaMaxima: p.antecedenciaMaxima } : {}),
  };
}

/** As regras como se mudam: só as que vierem mudam, e `null` devolve uma ao que
 *  o Regulamento Interno diz. */
export type MudancaDasRegras = { [K in keyof RegrasDaCasa]?: RegrasDaCasa[K] | null };

const ePeriodo = (p: PeriodoDoDia | undefined) =>
  p !== undefined && eHora(p.das) && eHora(p.as) && p.das !== p.as;

function lerRegra<K extends keyof RegrasDaCasa>(k: K, v: RegrasDaCasa[K]): RegrasDaCasa[K] | Recusa {
  switch (k) {
    case "silencio": {
      const s = v as RegrasDaCasa["silencio"];
      if (!s || !ePeriodo(s.diasUteis) || !ePeriodo(s.fimDeSemana)) {
        return recusa("O silêncio vai de uma hora a outra, nos dias úteis e ao fim de semana, como das 23:00 às 08:00.");
      }
      return { diasUteis: { ...s.diasUteis }, fimDeSemana: { ...s.fimDeSemana } } as RegrasDaCasa[K];
    }
    case "pernoitas": {
      const n = v as RegrasDaCasa["pernoitas"];
      if (!n || !eInteiro(n.emDias, 1, 365) || !eInteiro(n.noites, 1, n.emDias)) {
        return recusa("As pernoitas contam-se em noites inteiras, nunca mais do que os dias do período.");
      }
      return { noites: n.noites, emDias: n.emDias } as RegrasDaCasa[K];
    }
    case "aguaQuente":
      return v === "acumulacao" || v === "instantanea" ? v : recusa("A água quente é por acumulação ou instantânea.");
    case "videovigilancia": {
      const c = v as RegrasDaCasa["videovigilancia"];
      if (!c || typeof c.existe !== "boolean") return recusa("Diga se há videovigilância nas zonas comuns de acesso.");
      if (!c.existe) return { existe: false } as RegrasDaCasa[K];
      if (!comprimento(c.onde)) {
        return recusa("Diga onde estão as câmaras: só nas zonas comuns de acesso, nunca nos quartos nem nas casas de banho (8.4).");
      }
      return { existe: true, onde: texto(c.onde) } as RegrasDaCasa[K];
    }
    case "servicos": {
      const lista = v as RegrasDaCasa["servicos"];
      if (!Array.isArray(lista) || lista.some((s) => !SERVICOS_DA_TAXA.some((x) => x.id === s))) {
        return recusa("Os serviços da taxa escolhem-se da lista do Regulamento.");
      }
      return SERVICOS_DA_TAXA.map((s) => s.id).filter((s) => lista.includes(s)) as RegrasDaCasa[K];
    }
    case "diaDaLimpeza":
      return DIAS_DA_SEMANA.some((d) => d.id === v) ? v : recusa("O dia da limpeza é um dia da semana.");
    case "grupoDeResidentes":
      return comprimento(v as string) ? (texto(v as string) as RegrasDaCasa[K]) : recusa("Diga onde se trata a convivência do dia a dia, como \"grupo de WhatsApp da casa\".");
  }
  return recusa("Essa regra não existe.");
}

/** As regras de uma casa com uma mudança por cima, guardadas como o tipo `Casa`
 *  as quer: só as que diferem do Regulamento, e nenhumas quando são todas as
 *  dele. */
function regrasMudadas(antes: Partial<RegrasDaCasa> | undefined, mudanca: MudancaDasRegras): Partial<RegrasDaCasa> | undefined | Recusa {
  const r: Partial<Record<keyof RegrasDaCasa, unknown>> = { ...(antes ?? {}) };
  for (const k of Object.keys(mudanca) as (keyof RegrasDaCasa)[]) {
    const v = mudanca[k];
    if (v === undefined) continue;
    if (v === null) {
      delete r[k];
      continue;
    }
    const lida = lerRegra(k, v as never);
    if (recusada(lida)) return lida;
    r[k] = lida;
  }
  for (const k of Object.keys(r) as (keyof RegrasDaCasa)[]) {
    if (iguais(r[k], REGRAS_DO_REGULAMENTO[k])) delete r[k];
  }
  return Object.keys(r).length > 0 ? (r as Partial<RegrasDaCasa>) : undefined;
}

/* A casa sem as regras, quando já não as tem: a chave sai, em vez de ficar a
   `undefined`, que é como o tipo diz e como chegam da base. */
function comRegras(casa: Casa, regras: Partial<RegrasDaCasa> | undefined): Casa {
  const { regras: _antes, ...sem } = casa;
  return regras ? { ...sem, regras } : sem;
}

/* --- As operações ----------------------------------------------------------------
   Todas com a mesma forma: o estado, a base por baixo dele, o contexto e o
   pedido; e devolvem `{ ok: true, estado, … }` ou `{ ok: false, razao }`. */

type Base = DadosDasCasas;

function aCasa(atual: DadosDasCasas, casaId: string): Casa | Recusa {
  return atual.casas.find((c) => c.id === casaId) ?? recusa("Essa casa já não existe.");
}

const porQuartos = (casa: Casa, oQue: string): Recusa | null =>
  (casa.regime === "quartos" ? null : recusa(`${casa.nome} arrenda-se inteira, e uma casa inteira não tem ${oQue}.`));

/** O que se pede para criar uma casa: os dados do passo "A casa" e o regime;
 *  os quartos (por quartos, pelo menos um) ou o preço da casa (inteira); os
 *  proprietários, cada um escolhido pelo id ou acrescentado com os dados; a
 *  conta da renda; e, numa casa por quartos, os espaços e equipamentos — o
 *  conjunto típico, ou outros, ou nenhum — e as regras que difiram do
 *  Regulamento. Os dados legais não entram: completam-se na ficha. */
export type PedidoDeCasa = DadosDaCasa & {
  regime: Regime;
  quartos?: PedidoDeQuarto[];
  casaInteira?: PrecoDaUnidade;
  proprietarios: ({ id: string } | { novo: DadosDoProprietario })[];
  contaDaRenda: ContaDaRenda;
  espacos?: PedidoDeZona[];
  regras?: MudancaDasRegras;
};

function criarCasa(
  estado: EstadoDasCasas, base: Base, _contexto: ContextoDasCasas, pedido: PedidoDeCasa,
): Passo<{ casa: Casa; unidades: Unidade[]; zonas: Zona[]; proprietariosNovos: Proprietario[] }> {
  const atual = comAsCasas(base, estado);
  const dados = lerDadosDaCasa(pedido, atual.casas);
  if (recusada(dados)) return dados;
  if (pedido.regime !== "quartos" && pedido.regime !== "inteira") return recusa("Escolha se a casa se arrenda por quartos ou inteira.");
  const usados = idsDe(atual.casas, atual.unidades, atual.zonas, atual.proprietarios);
  const casaId = novoId("c", usados);
  usados.add(casaId);

  /* O que a casa arrenda. */
  const unidades: Unidade[] = [];
  if (pedido.regime === "quartos") {
    if (!pedido.quartos?.length) return recusa("Uma casa por quartos tem pelo menos um quarto.");
    if (pedido.casaInteira) return recusa("Uma casa por quartos não tem o preço da casa inteira: cada quarto tem o seu.");
    const nomes: string[] = [];
    for (const q of pedido.quartos) {
      const quarto = lerQuarto(q, casaId, nomes, usados);
      if (recusada(quarto)) return quarto;
      unidades.push(quarto);
    }
  } else {
    if (pedido.quartos?.length) return recusa("Uma casa arrendada inteira não tem quartos para arrendar: tem o preço da casa.");
    if (!pedido.casaInteira) return recusa("Falta o preço da casa inteira.");
    const preco = lerPreco(pedido.casaInteira);
    if (recusada(preco)) return preco;
    const id = novoId("u", usados);
    usados.add(id);
    unidades.push({ id, casaId, tipo: "casa", nome: NOME_DA_CASA_INTEIRA, ...preco });
  }

  /* Quem é dono. */
  if (pedido.proprietarios.length === 0) return recusa("Uma casa tem pelo menos um proprietário: é quem assina os contratos como Senhorio.");
  const donos: Proprietario[] = [];
  const proprietariosNovos: Proprietario[] = [];
  for (const p of pedido.proprietarios) {
    let dono: Proprietario | Recusa;
    if ("id" in p) {
      dono = atual.proprietarios.find((x) => x.id === p.id) ?? recusa("Um dos proprietários escolhidos já não existe.");
    } else {
      const id = novoId("p", usados);
      usados.add(id);
      dono = lerProprietario(p.novo, id);
      if (!recusada(dono)) proprietariosNovos.push(dono);
    }
    if (recusada(dono)) return dono;
    if (donos.some((x) => x.id === dono.id)) return recusa(`${dono.nome} está escolhido duas vezes.`);
    donos.push(dono);
  }
  const conjuge = conjugeQueEDono(donos);
  if (conjuge) return recusa(conjuge);
  const conta = lerConta(pedido.contaDaRenda);
  if (recusada(conta)) return conta;

  /* O que se partilha, e as regras. */
  const zonas: Zona[] = [];
  let regras: Partial<RegrasDaCasa> | undefined;
  if (pedido.regime === "inteira") {
    if (pedido.espacos?.length) return recusa("Uma casa arrendada inteira não tem espaços comuns: é toda de quem a arrenda.");
    if (pedido.regras && Object.keys(pedido.regras).length) {
      return recusa("Uma casa arrendada inteira não tem regras da casa: não há convivência entre arrendatários a regular.");
    }
  } else {
    for (const e of pedido.espacos ?? []) {
      const id = novoId("z", usados);
      usados.add(id);
      const zona = lerZona(e, id, casaId, zonas);
      if (recusada(zona)) return zona;
      zonas.push(zona);
    }
    const lidas = regrasMudadas(undefined, pedido.regras ?? {});
    if (recusada(lidas)) return lidas;
    regras = lidas;
  }

  const casa: Casa = comRegras({
    id: casaId, ...dados, regime: pedido.regime,
    proprietarios: donos.map((d) => d.id),
    contaDaRenda: conta,
    chaveDoRegulamento: chaveNova(atual.casas),
  }, regras);

  let proximo = gravar(estado, base, "casas", casa);
  for (const u of unidades) proximo = gravar(proximo, base, "unidades", u);
  for (const z of zonas) proximo = gravar(proximo, base, "zonas", z);
  for (const p of proprietariosNovos) proximo = gravar(proximo, base, "proprietarios", p);
  return { ok: true, estado: proximo, casa, unidades, zonas, proprietariosNovos };
}

/** Os dados da casa como se mudam: só os que vierem mudam, e com eles os
 *  consumos que a casa tem (`Casa.consumos`), que não se escrevem no "Nova
 *  casa". A chave do regulamento não está aqui, e não é esquecimento: nunca
 *  muda. */
export type MudancaDaCasa = Partial<DadosDaCasa> & { consumos?: Consumo[] };

/** Os consumos de uma casa, pela ordem de `CONSUMOS`, sem repetidos: pelo menos
 *  um, que são as facturas que a casa recebe e que a provisão paga. */
function lerConsumos(consumos: readonly unknown[]): Consumo[] | Recusa {
  if (consumos.some((c) => !CONSUMOS.some((x) => x.id === c))) {
    return recusa("Os consumos de uma casa são a água, a eletricidade e o gás.");
  }
  const lidos = CONSUMOS.map((c) => c.id).filter((id) => consumos.includes(id));
  if (lidos.length === 0) {
    return recusa("Escolha pelo menos um consumo: são as facturas que a casa recebe e que a provisão de consumos paga.");
  }
  return lidos;
}

function editarCasa(
  estado: EstadoDasCasas, base: Base, _contexto: ContextoDasCasas, casaId: string, mudanca: MudancaDaCasa,
): Passo<{ casa: Casa }> {
  const atual = comAsCasas(base, estado);
  const casa = aCasa(atual, casaId);
  if (recusada(casa)) return casa;
  const dados = lerDadosDaCasa(
    {
      nome: mudanca.nome ?? casa.nome, morada: mudanca.morada ?? casa.morada,
      codigoPostal: mudanca.codigoPostal ?? casa.codigoPostal, localidade: mudanca.localidade ?? casa.localidade,
      concelho: mudanca.concelho ?? casa.concelho, distrito: mudanca.distrito ?? casa.distrito,
      tipologia: mudanca.tipologia ?? casa.tipologia,
    },
    atual.casas.filter((c) => c.id !== casaId),
  );
  if (recusada(dados)) return dados;
  const consumos = mudanca.consumos === undefined ? undefined : lerConsumos(mudanca.consumos);
  if (consumos && recusada(consumos)) return consumos;
  const nova: Casa = { ...casa, ...dados, ...(consumos ? { consumos } : {}) };
  return { ok: true, estado: gravar(estado, base, "casas", nova), casa: nova };
}

/** O que acontece se o regime de uma casa mudar, para o pop-up o dizer antes de
 *  se confirmar: as unidades que saem, os espaços e as reservas que se perdem e
 *  se as regras da casa vão com eles — ou a razão por que o regime não muda.
 *
 *  **O regime só muda sem contratos em vigor, por começar ou em preparação**:
 *  muda o que a casa arrenda, e um contrato é de uma unidade que deixava de
 *  existir. **E sem histórico**: mudar o regime é trocar as unidades todas, e
 *  uma unidade com contratos terminados guarda quem lá morou e o que pagou, e
 *  não se apaga — como um quarto (`retirarQuarto`). */
export type ConsequenciasDoRegime = {
  ok: true;
  unidadesQueSaem: Unidade[];
  espacosQueSaem: Zona[];
  reservasQueSePerdem: number;
  regrasQueSaem: boolean;
} | Recusa;

function consequenciasDoRegime(
  estado: EstadoDasCasas, base: Base, contexto: ContextoDasCasas, casaId: string,
): ConsequenciasDoRegime {
  const atual = comAsCasas(base, estado);
  const casa = aCasa(atual, casaId);
  if (recusada(casa)) return casa;
  const unidades = atual.unidades.filter((u) => u.casaId === casaId);
  for (const u of unidades) {
    const { vivos, emPreparacao, hoje } = contratosDaUnidade(u.id, contexto);
    if (vivos.length) {
      return recusa(`O regime só muda sem contratos em vigor, por começar ou em preparação, porque muda o que a casa `
        + `arrenda. ${aUnidade(u)} tem ${oContrato(vivos[0], hoje)}.`);
    }
    if (emPreparacao) {
      return recusa(`O regime só muda sem contratos em vigor, por começar ou em preparação, porque muda o que a casa `
        + `arrenda. Há um contrato em preparação para ${u.tipo === "casa" ? "a casa inteira" : `o ${u.nome}`}; apague-o `
        + "primeiro, nos Contratos.");
    }
  }
  const historicos = unidades
    .map((u) => ({ u, ...contratosDaUnidade(u.id, contexto) }))
    .filter((x) => x.terminados.length > 0);
  const comHistorico = historicos.map((x) => x.u);
  if (comHistorico.length) {
    const quais = casa.regime === "inteira" ? "A casa inteira" : comHistorico.map((u) => u.nome).join(", ");
    const porque = historicos.some((x) => x.alguemMorou)
      ? "que guardam quem lá morou e o que pagou"
      : "revogados antes de começar, que ficam no histórico";
    return recusa(`${quais} já ${casa.regime === "inteira" || comHistorico.length === 1 ? "teve" : "tiveram"} contratos, `
      + `${porque}. Mudar o regime é trocar as unidades todas, e uma unidade com `
      + "histórico não se apaga: o regime desta casa já não muda.");
  }
  const espacos = atual.zonas.filter((z) => z.casaId === casaId);
  const idsDosEspacos = new Set(espacos.map((z) => z.id));
  return {
    ok: true,
    unidadesQueSaem: unidades,
    espacosQueSaem: casa.regime === "quartos" ? espacos : [],
    reservasQueSePerdem: casa.regime === "quartos"
      ? contexto.reservas.filter((r) => idsDosEspacos.has(r.zonaId) && fimDe(r) > contexto.agora.getTime()).length
      : 0,
    regrasQueSaem: casa.regime === "quartos" && casa.regras !== undefined,
  };
}

/** O regime novo e o que a casa passa a arrendar: o preço da casa inteira, ou
 *  os quartos (pelo menos um). */
export type PedidoDoRegime =
  | { regime: "inteira"; casaInteira: PrecoDaUnidade }
  | { regime: "quartos"; quartos: PedidoDeQuarto[] };

/** Muda o regime: as unidades de agora saem e entram as do regime novo. Numa
 *  casa que passa a inteira saem também os espaços comuns e as regras, que uma
 *  casa inteira não tem; numa que passa a quartos começa-se sem espaços — o
 *  conjunto típico oferece-se na ficha. Recusa o que `consequenciasDoRegime`
 *  recusa. */
function mudarRegime(
  estado: EstadoDasCasas, base: Base, contexto: ContextoDasCasas, casaId: string, pedido: PedidoDoRegime,
): Passo<{ casa: Casa; unidades: Unidade[]; espacosRetirados: number }> {
  const atual = comAsCasas(base, estado);
  const casa = aCasa(atual, casaId);
  if (recusada(casa)) return casa;
  if (pedido.regime === casa.regime) {
    return recusa(casa.regime === "quartos" ? "A casa já se arrenda por quartos." : "A casa já se arrenda inteira.");
  }
  const consequencias = consequenciasDoRegime(estado, base, contexto, casaId);
  if (!consequencias.ok) return consequencias;

  const usados = idsDe(atual.casas, atual.unidades, atual.zonas, atual.proprietarios);
  const unidades: Unidade[] = [];
  if (pedido.regime === "inteira") {
    if (quartosDaTipologia(casa.tipologia) === undefined) {
      return recusa("A tipologia desta casa não diz quantos quartos tem. Corrija-a antes de a arrendar inteira.");
    }
    const preco = lerPreco(pedido.casaInteira);
    if (recusada(preco)) return preco;
    unidades.push({ id: novoId("u", usados), casaId, tipo: "casa", nome: NOME_DA_CASA_INTEIRA, ...preco });
  } else {
    if (!pedido.quartos.length) return recusa("Uma casa por quartos tem pelo menos um quarto.");
    const nomes: string[] = [];
    for (const q of pedido.quartos) {
      const quarto = lerQuarto(q, casaId, nomes, usados);
      if (recusada(quarto)) return quarto;
      unidades.push(quarto);
    }
  }

  const nova = comRegras({ ...casa, regime: pedido.regime }, undefined);
  let proximo = gravar(estado, base, "casas", nova);
  for (const u of consequencias.unidadesQueSaem) proximo = apagar(proximo, base, "unidades", u.id);
  for (const z of consequencias.espacosQueSaem) proximo = apagar(proximo, base, "zonas", z.id);
  for (const u of unidades) proximo = gravar(proximo, base, "unidades", u);
  return { ok: true, estado: proximo, casa: nova, unidades, espacosRetirados: consequencias.espacosQueSaem.length };
}

function acrescentarQuarto(
  estado: EstadoDasCasas, base: Base, _contexto: ContextoDasCasas, casaId: string, pedido: PedidoDeQuarto,
): Passo<{ unidade: Unidade }> {
  const atual = comAsCasas(base, estado);
  const casa = aCasa(atual, casaId);
  if (recusada(casa)) return casa;
  if (casa.regime !== "quartos") {
    return recusa(`${casa.nome} arrenda-se inteira e não tem quartos para acrescentar. Para a arrendar por quartos, mude o regime.`);
  }
  const usados = idsDe(atual.casas, atual.unidades, atual.zonas, atual.proprietarios);
  const nomes = atual.unidades.filter((u) => u.casaId === casaId).map((u) => u.nome);
  const quarto = lerQuarto(pedido, casaId, nomes, usados);
  if (recusada(quarto)) return quarto;
  return { ok: true, estado: gravar(estado, base, "unidades", quarto), unidade: quarto };
}

/** O que se muda numa unidade: o nome e o preço pedido, e, num quarto, os
 *  atributos. Os contratos não mudam com ela — copiaram o preço quando se
 *  assinaram, que é o acordado, e a unidade é só o pedido. */
export type MudancaDaUnidade = { nome?: string } & Partial<PrecoDaUnidade> & MudancaDosAtributos;

function editarUnidade(
  estado: EstadoDasCasas, base: Base, _contexto: ContextoDasCasas, unidadeId: string, mudanca: MudancaDaUnidade,
): Passo<{ unidade: Unidade }> {
  const atual = comAsCasas(base, estado);
  const unidade = atual.unidades.find((u) => u.id === unidadeId);
  if (!unidade) return recusa("Esse quarto já não existe.");
  const { nome: nomePedido, rendaHabitacional, provisaoDeConsumos, taxaDeServicos, ...atributos } = mudanca;
  let nome = unidade.nome;
  if (nomePedido !== undefined) {
    nome = texto(nomePedido);
    if (unidade.tipo === "casa" && nome !== NOME_DA_CASA_INTEIRA) {
      return recusa(`A unidade de uma casa arrendada inteira chama-se sempre "${NOME_DA_CASA_INTEIRA}".`);
    }
    if (!nome) return recusa("Falta o nome do quarto.");
    if (unidade.tipo === "quarto" && mesmoNome(nome, NOME_DA_CASA_INTEIRA)) {
      return recusa(`"${NOME_DA_CASA_INTEIRA}" é o nome da unidade de uma casa arrendada inteira.`);
    }
    if (atual.unidades.some((u) => u.casaId === unidade.casaId && u.id !== unidadeId && mesmoNome(u.nome, nome))) {
      return recusa(`Já há um ${nome} nesta casa. Cada quarto tem o seu nome.`);
    }
  }
  if (unidade.tipo === "casa" && Object.values(atributos).some((v) => v !== undefined && v !== null)) {
    return recusa("A área, a casa de banho, a cama, o exterior e a mobília são de um quarto, e uma casa inteira não os tem.");
  }
  const preco = lerPreco({
    rendaHabitacional: rendaHabitacional ?? unidade.rendaHabitacional,
    provisaoDeConsumos: provisaoDeConsumos ?? unidade.provisaoDeConsumos,
    taxaDeServicos: taxaDeServicos ?? unidade.taxaDeServicos,
  });
  if (recusada(preco)) return preco;
  const { area, casaDeBanho, cama, exterior, mobilado } = unidade;
  const antes: AtributosDoQuarto = Object.fromEntries(
    Object.entries({ area, casaDeBanho, cama, exterior, mobilado }).filter(([, v]) => v !== undefined),
  );
  const lidos = unidade.tipo === "quarto" ? lerAtributos(atributos, antes) : {};
  if (recusada(lidos)) return lidos;
  const nova: Unidade = {
    id: unidade.id, casaId: unidade.casaId, tipo: unidade.tipo, nome, ...preco, ...lidos,
  };
  return { ok: true, estado: gravar(estado, base, "unidades", nova), unidade: nova };
}

/** Retira um quarto. **Só sem contratos**: nem em vigor, nem por começar, nem
 *  em preparação — um contrato é desse quarto, e ficava a apontar para nada. **E
 *  com histórico não se apaga**: os contratos terminados guardam quem lá morou e
 *  o que pagou, e são a resposta a "quem estava no quarto 5 em março?". Nunca o
 *  último quarto de uma casa por quartos, nem a unidade de uma casa inteira —
 *  para isso muda-se o regime. */
function retirarQuarto(
  estado: EstadoDasCasas, base: Base, contexto: ContextoDasCasas, unidadeId: string,
): Passo<{ unidade: Unidade }> {
  const atual = comAsCasas(base, estado);
  const unidade = atual.unidades.find((u) => u.id === unidadeId);
  if (!unidade) return recusa("Esse quarto já não existe.");
  if (unidade.tipo === "casa") {
    return recusa("A casa inteira não se retira: é a única unidade de uma casa arrendada inteira. Para a arrendar por quartos, mude o regime.");
  }
  const { vivos, terminados, alguemMorou, emPreparacao, hoje } = contratosDaUnidade(unidadeId, contexto);
  if (vivos.length) return recusa(`${aUnidade(unidade)} tem ${oContrato(vivos[0], hoje)}, e não se retira enquanto o tiver.`);
  if (emPreparacao) {
    return recusa(`${aUnidade(unidade)} tem um contrato em preparação. Se o quarto deixou de se arrendar, apague-o `
      + "primeiro, nos Contratos.");
  }
  if (terminados.length) {
    return recusa(alguemMorou
      ? `${aUnidade(unidade)} já teve contratos, que guardam quem lá morou e o que pagou. Com histórico, um `
        + "quarto não se apaga."
      : `${aUnidade(unidade)} tem `
        + (terminados.length === 1
          ? "um contrato revogado antes de começar, que fica"
          : "contratos revogados antes de começar, que ficam")
        + " no histórico do quarto. Com histórico, um quarto não se apaga.");
  }
  if (atual.unidades.filter((u) => u.casaId === unidade.casaId).length <= 1) {
    return recusa("É o único quarto da casa, e uma casa por quartos tem pelo menos um. Para a arrendar inteira, mude o regime.");
  }
  return { ok: true, estado: apagar(estado, base, "unidades", unidadeId), unidade };
}

/* --- Proprietários e conta da renda ----------------------------------------------- */

function comDonos(
  estado: EstadoDasCasas, base: Base, casa: Casa, ids: string[], todos: readonly Proprietario[],
): Passo<{ casa: Casa }> {
  const donos = ids.map((id) => todos.find((p) => p.id === id)).filter((p): p is Proprietario => Boolean(p));
  const conjuge = conjugeQueEDono(donos);
  if (conjuge) return recusa(conjuge);
  const nova: Casa = { ...casa, proprietarios: ids };
  return { ok: true, estado: gravar(estado, base, "casas", nova), casa: nova };
}

/** Junta à casa um proprietário que a organização já tem, no fim da ordem. */
function escolherProprietario(
  estado: EstadoDasCasas, base: Base, _contexto: ContextoDasCasas, casaId: string, proprietarioId: string,
): Passo<{ casa: Casa }> {
  const atual = comAsCasas(base, estado);
  const casa = aCasa(atual, casaId);
  if (recusada(casa)) return casa;
  const p = atual.proprietarios.find((x) => x.id === proprietarioId);
  if (!p) return recusa("Esse proprietário já não existe.");
  if (casa.proprietarios.includes(proprietarioId)) return recusa(`${p.nome} já é proprietário desta casa.`);
  return comDonos(estado, base, casa, [...casa.proprietarios, proprietarioId], atual.proprietarios);
}

/** Acrescenta um proprietário novo e junta-o à casa, no fim da ordem. */
function acrescentarProprietario(
  estado: EstadoDasCasas, base: Base, contexto: ContextoDasCasas, casaId: string, dados: DadosDoProprietario,
): Passo<{ casa: Casa; proprietario: Proprietario }> {
  const atual = comAsCasas(base, estado);
  const casa = aCasa(atual, casaId);
  if (recusada(casa)) return casa;
  const proprietario = lerProprietario(dados, novoId("p", idsDe(atual.casas, atual.unidades, atual.zonas, atual.proprietarios)));
  if (recusada(proprietario)) return proprietario;
  const comEle = gravar(estado, base, "proprietarios", proprietario);
  const feito = escolherProprietario(comEle, base, contexto, casaId, proprietario.id);
  return feito.ok ? { ...feito, proprietario } : feito;
}

/** Muda os dados de um proprietário. É a mesma pessoa em todas as casas de que
 *  é dono, e muda em todas. */
function editarProprietario(
  estado: EstadoDasCasas, base: Base, _contexto: ContextoDasCasas, proprietarioId: string, mudanca: MudancaDoProprietario,
): Passo<{ proprietario: Proprietario }> {
  const atual = comAsCasas(base, estado);
  const antes = atual.proprietarios.find((p) => p.id === proprietarioId);
  if (!antes) return recusa("Esse proprietário já não existe.");
  const juntos: Record<string, unknown> = { ...antes };
  for (const [k, v] of Object.entries(mudanca)) {
    if (v === undefined) continue;
    if (v === null) delete juntos[k];
    else juntos[k] = v;
  }
  const { id: _id, ...dados } = juntos as Proprietario;
  const proprietario = lerProprietario(dados, proprietarioId);
  if (recusada(proprietario)) return proprietario;
  const todos = atual.proprietarios.map((p) => (p.id === proprietarioId ? proprietario : p));
  for (const casa of atual.casas.filter((c) => c.proprietarios.includes(proprietarioId))) {
    const conjuge = conjugeQueEDono(casa.proprietarios.map((id) => todos.find((p) => p.id === id)).filter((p): p is Proprietario => Boolean(p)));
    if (conjuge) return recusa(conjuge);
  }
  return { ok: true, estado: gravar(estado, base, "proprietarios", proprietario), proprietario };
}

/** Muda a ordem dos proprietários, que é a ordem por que aparecem no contrato. */
function reordenarProprietarios(
  estado: EstadoDasCasas, base: Base, _contexto: ContextoDasCasas, casaId: string, ids: string[],
): Passo<{ casa: Casa }> {
  const atual = comAsCasas(base, estado);
  const casa = aCasa(atual, casaId);
  if (recusada(casa)) return casa;
  if (ids.length !== casa.proprietarios.length || new Set(ids).size !== ids.length
    || ids.some((id) => !casa.proprietarios.includes(id))) {
    return recusa("A ordem nova tem de ter os mesmos proprietários da casa, cada um uma vez.");
  }
  return comDonos(estado, base, casa, ids, atual.proprietarios);
}

/** Tira um proprietário da casa — nunca o último, que é quem assina os
 *  contratos. A pessoa fica entre os proprietários da organização, para se
 *  voltar a escolher. */
function retirarProprietario(
  estado: EstadoDasCasas, base: Base, _contexto: ContextoDasCasas, casaId: string, proprietarioId: string,
): Passo<{ casa: Casa }> {
  const atual = comAsCasas(base, estado);
  const casa = aCasa(atual, casaId);
  if (recusada(casa)) return casa;
  if (!casa.proprietarios.includes(proprietarioId)) return recusa("Esse proprietário já não é desta casa.");
  if (casa.proprietarios.length === 1) {
    return recusa("Uma casa tem sempre pelo menos um proprietário: é quem assina os contratos como Senhorio. "
      + "Acrescente o novo antes de retirar este.");
  }
  return comDonos(estado, base, casa, casa.proprietarios.filter((id) => id !== proprietarioId), atual.proprietarios);
}

/** A conta para onde a renda se transfere: uma por casa, a do senhorio. */
function definirContaDaRenda(
  estado: EstadoDasCasas, base: Base, _contexto: ContextoDasCasas, casaId: string, conta: ContaDaRenda,
): Passo<{ casa: Casa }> {
  const atual = comAsCasas(base, estado);
  const casa = aCasa(atual, casaId);
  if (recusada(casa)) return casa;
  const lida = lerConta(conta);
  if (recusada(lida)) return lida;
  const nova: Casa = { ...casa, contaDaRenda: lida };
  return { ok: true, estado: gravar(estado, base, "casas", nova), casa: nova };
}

/* --- Dados legais ---------------------------------------------------------------- */

/** Os dados legais como se mudam: só os que vierem, e `null` apaga — a ficha
 *  volta a dizer "Por preencher". Podem ficar a meio (um certificado sem
 *  validade, uma licença sem número): a ficha e o documento dizem o que falta.
 *  O que se escreve tem de ser verdade possível — uma data que não existe, ou
 *  uma situação da licença que os modelos não conhecem, recusa-se. */
export type MudancaDosDadosLegais = {
  identificacaoPredial?: string | null;
  certificadoEnergetico?: CertificadoEnergetico | null;
  licencaDeUtilizacao?: LicencaDeUtilizacao | null;
};

const dataOuVazio = (x: string | undefined) => !texto(x) || diaValido(texto(x));

function definirDadosLegais(
  estado: EstadoDasCasas, base: Base, _contexto: ContextoDasCasas, casaId: string, mudanca: MudancaDosDadosLegais,
): Passo<{ casa: Casa }> {
  const atual = comAsCasas(base, estado);
  const casa = aCasa(atual, casaId);
  if (recusada(casa)) return casa;
  const nova: Casa = { ...casa };

  if (mudanca.identificacaoPredial !== undefined) {
    const frase = texto(mudanca.identificacaoPredial);
    if (frase) nova.identificacaoPredial = frase;
    else delete nova.identificacaoPredial;
  }
  if (mudanca.certificadoEnergetico !== undefined) {
    const c = mudanca.certificadoEnergetico;
    if (c && !dataOuVazio(c.validade)) return recusa("A validade do certificado energético não é um dia que exista.");
    if (c && (comprimento(c.numero) || comprimento(c.validade))) {
      nova.certificadoEnergetico = { numero: texto(c.numero), validade: texto(c.validade) };
    } else {
      delete nova.certificadoEnergetico;
    }
  }
  if (mudanca.licencaDeUtilizacao !== undefined) {
    const l = mudanca.licencaDeUtilizacao;
    if (!l) delete nova.licencaDeUtilizacao;
    else if (l.situacao === "emitida") {
      if (!dataOuVazio(l.emitidaEm)) return recusa("A data em que a licença foi emitida não é um dia que exista.");
      nova.licencaDeUtilizacao = { situacao: "emitida", numero: texto(l.numero), emitidaEm: texto(l.emitidaEm), camara: texto(l.camara) };
    } else if (l.situacao === "requerida") {
      if (!dataOuVazio(l.pedidaEm)) return recusa("A data em que a licença foi pedida não é um dia que exista.");
      nova.licencaDeUtilizacao = { situacao: "requerida", pedidaEm: texto(l.pedidaEm), camara: texto(l.camara) };
    } else if (l.situacao === "dispensada") {
      nova.licencaDeUtilizacao = { situacao: "dispensada" };
    } else {
      return recusa("A licença de utilização está emitida, dispensada (prédio anterior a 1951) ou requerida.");
    }
  }
  return { ok: true, estado: gravar(estado, base, "casas", nova), casa: nova };
}

/* --- Espaços e equipamentos --------------------------------------------------- */

const fimDe = (r: Pick<Reserva, "inicio" | "minutos">) => new Date(r.inicio).getTime() + r.minutos * 60_000;

/** Quantas reservas de um espaço ainda não acabaram — as que estão a decorrer e
 *  as que vêm —, que é o que se perde ao apagá-lo e o que a confirmação diz. */
export function reservasFuturasDaZona(
  zonaId: string, reservas: readonly Pick<Reserva, "zonaId" | "inicio" | "minutos">[], agora = new Date(),
): number {
  return reservas.filter((r) => r.zonaId === zonaId && fimDe(r) > agora.getTime()).length;
}

function criarZona(
  estado: EstadoDasCasas, base: Base, _contexto: ContextoDasCasas, casaId: string, pedido: PedidoDeZona,
): Passo<{ zona: Zona }> {
  const atual = comAsCasas(base, estado);
  const casa = aCasa(atual, casaId);
  if (recusada(casa)) return casa;
  const inteira = porQuartos(casa, "espaços comuns: é toda de quem a arrenda");
  if (inteira) return inteira;
  const zona = lerZona(pedido, novoId("z", idsDe(atual.casas, atual.unidades, atual.zonas, atual.proprietarios)),
    casaId, atual.zonas.filter((z) => z.casaId === casaId));
  if (recusada(zona)) return zona;
  return { ok: true, estado: gravar(estado, base, "zonas", zona), zona };
}

/* Um espaço como pedido, para se lhe pôr uma mudança por cima. */
const pedidoDaZona = ({ id: _id, casaId: _casa, ...resto }: Zona): PedidoDeZona => resto;

function editarZona(
  estado: EstadoDasCasas, base: Base, _contexto: ContextoDasCasas, zonaId: string, mudanca: MudancaDaZona,
): Passo<{ zona: Zona }> {
  const atual = comAsCasas(base, estado);
  const antes = atual.zonas.find((z) => z.id === zonaId);
  if (!antes) return recusa("Esse espaço já não existe.");
  const juntos: Record<string, unknown> = { ...pedidoDaZona(antes) };
  for (const [k, v] of Object.entries(mudanca)) {
    if (v === undefined) continue;
    if (v === null) delete juntos[k];
    else juntos[k] = v;
  }
  /* O ícone acompanha o tipo de espaço enquanto for o que o tipo propunha: quem
     muda uma "Outro" para "Cozinha" quer a panela, e quem escolheu outro ícone
     à mão fica com ele. */
  const iconeDoTipo = (id: unknown) => TIPOS_DE_ESPACO.find((t) => t.id === id)?.icone;
  if (mudanca.tipoDeEspaco && mudanca.icone === undefined && antes.icone === iconeDoTipo(antes.tipoDeEspaco)) {
    delete juntos.icone;
  }
  const zona = lerZona(juntos as PedidoDeZona, zonaId, antes.casaId, atual.zonas.filter((z) => z.casaId === antes.casaId));
  if (recusada(zona)) return zona;
  return { ok: true, estado: gravar(estado, base, "zonas", zona), zona };
}

/** Apaga um espaço e diz quantas reservas tinha por acabar. As reservas não se
 *  apagam — as do seed não são nossas —, e quem as lê deixa-as de fora: uma
 *  reserva de um espaço que já não existe não aparece em lado nenhum, e uma
 *  ocorrência que o nomeava passa a dizer "Na casa". As instruções dele passam
 *  para a casa em geral na base, por um gatilho
 *  (`privado.instrucoes_do_espaco_apagado`), e a folha diz quantas. */
function apagarZona(
  estado: EstadoDasCasas, base: Base, contexto: ContextoDasCasas, zonaId: string,
): Passo<{ zona: Zona; reservasFuturas: number }> {
  const atual = comAsCasas(base, estado);
  const zona = atual.zonas.find((z) => z.id === zonaId);
  if (!zona) return recusa("Esse espaço já não existe.");
  return {
    ok: true,
    estado: apagar(estado, base, "zonas", zonaId),
    zona,
    reservasFuturas: reservasFuturasDaZona(zonaId, contexto.reservas, contexto.agora),
  };
}

/** "Começar pelo conjunto típico": os espaços da tabela 5.2, numa casa por
 *  quartos que ainda não tem nenhum. */
function comecarPeloConjuntoTipico(
  estado: EstadoDasCasas, base: Base, _contexto: ContextoDasCasas, casaId: string,
): Passo<{ zonas: Zona[] }> {
  const atual = comAsCasas(base, estado);
  const casa = aCasa(atual, casaId);
  if (recusada(casa)) return casa;
  const inteira = porQuartos(casa, "espaços comuns: é toda de quem a arrenda");
  if (inteira) return inteira;
  if (atual.zonas.some((z) => z.casaId === casaId)) {
    return recusa("Esta casa já tem espaços. O conjunto típico é para começar uma casa que não tem nenhum.");
  }
  const usados = idsDe(atual.casas, atual.unidades, atual.zonas, atual.proprietarios);
  const zonas: Zona[] = [];
  let proximo = estado;
  for (const e of CONJUNTO_TIPICO_DE_ESPACOS) {
    const id = novoId("z", usados);
    usados.add(id);
    const zona = lerZona(e, id, casaId, zonas);
    if (recusada(zona)) return zona;
    zonas.push(zona);
    proximo = gravar(proximo, base, "zonas", zona);
  }
  return { ok: true, estado: proximo, zonas };
}

/* --- As regras da casa ------------------------------------------------------------- */

/** Muda as regras de uma casa por quartos. Só as que vierem mudam; `null`
 *  devolve uma ao Regulamento Interno, e uma igual à dele deixa de se guardar. */
function definirRegras(
  estado: EstadoDasCasas, base: Base, _contexto: ContextoDasCasas, casaId: string, mudanca: MudancaDasRegras,
): Passo<{ casa: Casa }> {
  const atual = comAsCasas(base, estado);
  const casa = aCasa(atual, casaId);
  if (recusada(casa)) return casa;
  if (casa.regime !== "quartos") {
    return recusa(`${casa.nome} arrenda-se inteira, e uma casa inteira não tem regras da casa: não há convivência entre arrendatários a regular.`);
  }
  const regras = regrasMudadas(casa.regras, mudanca);
  if (recusada(regras)) return regras;
  const nova = comRegras(casa, regras);
  return { ok: true, estado: gravar(estado, base, "casas", nova), casa: nova };
}

/* --- O que está mal num passo, antes de o confirmar ---------------------------------
   As mesmas leituras das operações, para um pop-up por passos dizer o que está
   mal junto ao "Continuar", e não só no fim, quando a operação recusa: a razão
   é a mesma, palavra por palavra. `null` quando está bem. */

const problema = (x: unknown) => (recusada(x) ? x.razao : null);

/** Os dados do passo "A casa". `outras` são as casas com que o nome não pode
 *  coincidir — todas, ao criar; todas menos ela, ao editar. */
export const problemaDosDadosDaCasa = (dados: DadosDaCasa, outras: readonly Casa[]) =>
  problema(lerDadosDaCasa(dados, outras));

/** Os consumos que a casa tem. */
export const problemaDosConsumos = (consumos: readonly Consumo[]) => problema(lerConsumos(consumos));

/** O preço de um quarto ou da casa inteira. */
export const problemaDoPreco = (preco: PrecoDaUnidade) => problema(lerPreco(preco));

/** Os atributos de um quarto. */
export const problemaDosAtributos = (atributos: MudancaDosAtributos) => problema(lerAtributos(atributos));

/** Um proprietário que se acrescenta. */
export const problemaDoProprietario = (dados: DadosDoProprietario) => problema(lerProprietario(dados, "p-novo"));

/** A conta da renda. */
export const problemaDaConta = (conta: ContaDaRenda) => problema(lerConta(conta));

/** Um espaço ou equipamento. `outrasDaCasa` são os espaços da casa, com que o
 *  nome não pode coincidir; `zonaId`, ao editar, o do próprio. */
export const problemaDaZona = (pedido: PedidoDeZona, outrasDaCasa: readonly Zona[], zonaId = "z-novo") =>
  problema(lerZona(pedido, zonaId, "", outrasDaCasa));

/** Uma mudança das regras da casa. */
export const problemaDasRegras = (mudanca: MudancaDasRegras) => problema(regrasMudadas(undefined, mudanca));

/** As operações, juntas. A loja aplica-as ao que tem guardado; um script
 *  aplica-as a um estado qualquer. `consequenciasDoRegime` não muda nada: diz o
 *  que `mudarRegime` faria, ou porque não o faz. */
export const operacoes = {
  criarCasa, editarCasa, consequenciasDoRegime, mudarRegime,
  acrescentarQuarto, editarUnidade, retirarQuarto,
  escolherProprietario, acrescentarProprietario, editarProprietario, reordenarProprietarios, retirarProprietario,
  definirContaDaRenda, definirDadosLegais,
  criarZona, editarZona, apagarZona, comecarPeloConjuntoTipico,
  definirRegras,
};

/* --- Ler o que estava guardado ---------------------------------------------------
   O que vem do `localStorage` não é de confiança: pode ser de outra versão da
   app, mexido à mão, ou cortado a meio. Lê-se peça a peça; um objeto que não se
   perceba fica de fora, e os outros ficam. Um campo opcional estragado cai
   sozinho, sem levar o objeto. */

const eTexto = (x: unknown): x is string => typeof x === "string";
const eNumero = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const eObjeto = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const eListaDeTextos = (x: unknown): x is string[] => Array.isArray(x) && x.every(eTexto);
const seTexto = (o: Record<string, unknown>, k: string) => (eTexto(o[k]) ? { [k]: o[k] as string } : {});

function lerDocumentoGuardado(x: unknown): DocumentoDeIdentificacao | undefined {
  if (!eObjeto(x) || !TIPOS_DE_DOCUMENTO.includes(x.tipo as DocumentoDeIdentificacao["tipo"])) return undefined;
  if (!eTexto(x.numero) || !eTexto(x.validade)) return undefined;
  return { tipo: x.tipo as DocumentoDeIdentificacao["tipo"], numero: x.numero, validade: x.validade };
}

function lerLicencaGuardada(x: unknown): LicencaDeUtilizacao | undefined {
  if (!eObjeto(x)) return undefined;
  if (x.situacao === "dispensada") return { situacao: "dispensada" };
  if (x.situacao === "emitida" && eTexto(x.numero) && eTexto(x.emitidaEm) && eTexto(x.camara)) {
    return { situacao: "emitida", numero: x.numero, emitidaEm: x.emitidaEm, camara: x.camara };
  }
  if (x.situacao === "requerida" && eTexto(x.pedidaEm) && eTexto(x.camara)) {
    return { situacao: "requerida", pedidaEm: x.pedidaEm, camara: x.camara };
  }
  return undefined;
}

function lerCasaGuardada(x: unknown): Casa | null {
  if (!eObjeto(x)) return null;
  const textos = ["id", "nome", "morada", "codigoPostal", "localidade", "concelho", "distrito", "tipologia", "chaveDoRegulamento"];
  if (!textos.every((k) => eTexto(x[k])) || !x.id) return null;
  if (x.regime !== "quartos" && x.regime !== "inteira") return null;
  if (!eListaDeTextos(x.proprietarios) || !eObjeto(x.contaDaRenda)) return null;
  if (!eTexto(x.contaDaRenda.iban) || !eTexto(x.contaDaRenda.titular)) return null;
  const chave = x.chaveDoRegulamento as string;
  const doAlfabeto = new RegExp(`^[${ALFABETO_DAS_LIGACOES}]{${TAMANHO_DA_CHAVE_DO_REGULAMENTO}}$`);
  if (!doAlfabeto.test(chave)) return null;
  const certificado = eObjeto(x.certificadoEnergetico) && eTexto(x.certificadoEnergetico.numero)
    && eTexto(x.certificadoEnergetico.validade)
    ? { numero: x.certificadoEnergetico.numero, validade: x.certificadoEnergetico.validade }
    : undefined;
  const licenca = lerLicencaGuardada(x.licencaDeUtilizacao);
  /* As regras uma a uma, pelas mesmas regras de quem as escreve: uma estragada
     cai, e as outras ficam. */
  let regras: Partial<RegrasDaCasa> | undefined;
  if (x.regime === "quartos" && eObjeto(x.regras)) {
    const lidas: Partial<Record<keyof RegrasDaCasa, unknown>> = {};
    for (const k of Object.keys(REGRAS_DO_REGULAMENTO).concat("diaDaLimpeza") as (keyof RegrasDaCasa)[]) {
      if (x.regras[k] === undefined) continue;
      const lida = lerRegra(k, x.regras[k] as never);
      if (!recusada(lida)) lidas[k] = lida;
    }
    if (Object.keys(lidas).length) regras = lidas as Partial<RegrasDaCasa>;
  }
  return {
    id: x.id as string, nome: x.nome as string, morada: x.morada as string, codigoPostal: x.codigoPostal as string,
    localidade: x.localidade as string, concelho: x.concelho as string, distrito: x.distrito as string,
    tipologia: x.tipologia as string, regime: x.regime,
    proprietarios: x.proprietarios,
    contaDaRenda: { iban: x.contaDaRenda.iban, titular: x.contaDaRenda.titular },
    ...seTexto(x, "identificacaoPredial"),
    ...(certificado ? { certificadoEnergetico: certificado } : {}),
    ...(licenca ? { licencaDeUtilizacao: licenca } : {}),
    chaveDoRegulamento: chave,
    ...(regras ? { regras } : {}),
    ...(Array.isArray(x.consumos) && !recusada(lerConsumos(x.consumos)) ? { consumos: lerConsumos(x.consumos) as Consumo[] } : {}),
  };
}

function lerUnidadeGuardada(x: unknown): Unidade | null {
  if (!eObjeto(x) || !eTexto(x.id) || !x.id || !eTexto(x.casaId) || !eTexto(x.nome)) return null;
  if (x.tipo !== "quarto" && x.tipo !== "casa") return null;
  const valores = ["rendaHabitacional", "provisaoDeConsumos", "taxaDeServicos", "plafondDeConsumo"];
  if (!valores.every((k) => eNumero(x[k]) && (x[k] as number) >= 0)) return null;
  const unidade: Unidade = {
    id: x.id, casaId: x.casaId, tipo: x.tipo, nome: x.nome,
    rendaHabitacional: x.rendaHabitacional as number, provisaoDeConsumos: x.provisaoDeConsumos as number,
    taxaDeServicos: x.taxaDeServicos as number, plafondDeConsumo: x.plafondDeConsumo as number,
  };
  if (x.tipo !== "quarto") return unidade;
  const atributos = lerAtributos({
    ...(eNumero(x.area) ? { area: x.area } : {}),
    ...(x.casaDeBanho === "privativa" || x.casaDeBanho === "partilhada" ? { casaDeBanho: x.casaDeBanho } : {}),
    ...(x.cama === "solteiro" || x.cama === "casal" ? { cama: x.cama } : {}),
    ...(x.exterior === "varanda" || x.exterior === "janela" || x.exterior === "nenhum" ? { exterior: x.exterior } : {}),
    ...(typeof x.mobilado === "boolean" ? { mobilado: x.mobilado } : {}),
  });
  return recusada(atributos) ? unidade : { ...unidade, ...atributos };
}

function lerZonaGuardada(x: unknown): Zona | null {
  if (!eObjeto(x) || !eTexto(x.id) || !x.id || !eTexto(x.casaId) || !eTexto(x.nome) || !eTexto(x.icone)) return null;
  if (!Array.isArray(x.blocos) || !x.blocos.every(eNumero)) return null;
  if ((x.tipo !== "espaco" && x.tipo !== "equipamento") || typeof x.reservavel !== "boolean") return null;
  if (!TIPOS_DE_ESPACO.some((t) => t.id === x.tipoDeEspaco) || !eListaDeTextos(x.tem)) return null;
  const limite = eObjeto(x.limite) && eNumero(x.limite.vezes) && (x.limite.por === "dia" || x.limite.por === "semana")
    ? { vezes: x.limite.vezes, por: x.limite.por as "dia" | "semana" }
    : undefined;
  return {
    id: x.id, casaId: x.casaId, nome: x.nome, icone: x.icone, blocos: x.blocos,
    ...(eNumero(x.passo) ? { passo: x.passo } : {}),
    ...seTexto(x, "abre"),
    ...seTexto(x, "fecha"),
    ...seTexto(x, "nota"),
    tipo: x.tipo, reservavel: x.reservavel,
    ...(limite ? { limite } : {}),
    ...(eNumero(x.antecedenciaMaxima) ? { antecedenciaMaxima: x.antecedenciaMaxima } : {}),
    tipoDeEspaco: x.tipoDeEspaco as Zona["tipoDeEspaco"],
    ...seTexto(x, "descricao"),
    ...seTexto(x, "localizacao"),
    tem: x.tem,
    ...(eNumero(x.capacidade) ? { capacidade: x.capacidade } : {}),
  };
}

function lerProprietarioGuardado(x: unknown): Proprietario | null {
  if (!eObjeto(x) || !eTexto(x.id) || !x.id || !eTexto(x.nome) || !eTexto(x.email) || !eTexto(x.telemovel)) return null;
  const documento = lerDocumentoGuardado(x.documento);
  const conjugeDoc = eObjeto(x.conjuge) ? lerDocumentoGuardado(x.conjuge.documento) : undefined;
  const conjuge = eObjeto(x.conjuge) && eTexto(x.conjuge.nome) && eTexto(x.conjuge.nif) && conjugeDoc
    ? { nome: x.conjuge.nome, nif: x.conjuge.nif, documento: conjugeDoc }
    : undefined;
  return {
    id: x.id, nome: x.nome,
    ...seTexto(x, "nif"),
    ...seTexto(x, "estadoCivil"),
    ...seTexto(x, "naturalidade"),
    ...seTexto(x, "dataNascimento"),
    ...(documento ? { documento } : {}),
    ...seTexto(x, "morada"),
    email: x.email, telemovel: x.telemovel,
    ...(conjuge ? { conjuge } : {}),
  };
}

function lerCamada<T extends { id: string }>(x: unknown, lerItem: (y: unknown) => T | null): Camada<T> {
  if (!eObjeto(x)) return camadaVazia();
  const vistos = new Set<string>();
  const guardadas = (Array.isArray(x.guardadas) ? x.guardadas : [])
    .map(lerItem)
    .filter((i): i is T => i !== null && !vistos.has(i.id) && Boolean(vistos.add(i.id)));
  const apagadas = eListaDeTextos(x.apagadas) ? [...new Set(x.apagadas)] : [];
  return { guardadas, apagadas };
}

/** A versão da forma guardada. Muda no dia em que a forma mudar de maneira que
 *  a leitura de baixo não saiba acompanhar. */
export const VERSAO_GUARDADA = 1;

/** O estado a partir do que estava guardado, já interpretado. Uma forma que não
 *  se perceba dá o estado vazio. Duas casas com a mesma chave do regulamento —
 *  só de mão humana — ficam pela primeira. */
export function lerEstadoGuardado(guardado: unknown): EstadoDasCasas {
  if (!eObjeto(guardado) || guardado.versao !== VERSAO_GUARDADA) return ESTADO_VAZIO;
  const casas = lerCamada(guardado.casas, lerCasaGuardada);
  const chaves = new Set<string>();
  return {
    casas: {
      ...casas,
      guardadas: casas.guardadas.filter((c) => !chaves.has(c.chaveDoRegulamento) && Boolean(chaves.add(c.chaveDoRegulamento))),
    },
    unidades: lerCamada(guardado.unidades, lerUnidadeGuardada),
    zonas: lerCamada(guardado.zonas, lerZonaGuardada),
    proprietarios: lerCamada(guardado.proprietarios, lerProprietarioGuardado),
  };
}

/** O que se escreve no `localStorage`. */
export const paraGuardar = (estado: EstadoDasCasas) => JSON.stringify({ versao: VERSAO_GUARDADA, ...estado });
