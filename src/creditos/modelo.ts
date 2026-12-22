import { contagem, data, diaEMes, euros } from "../lib/formato";
import { lerNumero } from "../investimento/modelo";

/** Os créditos de uma casa, com uma regra só para todos (caderno
 *  `docs/cadernos/2026-10-30-creditos.md`): a forma, as contas e as palavras.
 *  Sem React e sem a loja: a loja (`creditos/loja.ts`) guarda, as páginas
 *  mostram, e aqui conta-se.
 *
 *  **O dinheiro emprestado não é receita nem custo: é financiamento.** Cada
 *  prestação parte-se em juros, que são custo e entram no resultado, e capital
 *  amortizado, que só desce a dívida e sai do fluxo de caixa. Para a partir, é
 *  preciso o plano do crédito (`planoDoCredito`): o prazo e duas de três coisas,
 *  o montante, a prestação ou a TAN. Sem plano, a prestação tem de estar escrita,
 *  e conta inteira como custo: é a mesma regra com menos dados, e escrever os que
 *  faltam parte-a sozinha, também nos meses que já passaram.
 *
 *  **A primeira prestação é a do mês escrito**, no dia escrito, e todas as outras
 *  caem no mesmo dia do mês (no último, quando o mês não o tem). **Um mês conta a
 *  prestação quando o dia dela já chegou** (`prestacaoNoMes`, com `hoje`), como
 *  as vezes de uma despesa regular, e o mês do "Terminado em" conta-a se o dia
 *  dela não passar desse dia.
 *
 *  Em cêntimos inteiros nas somas, como as despesas. */

export type Credito = {
  /** `cr-` e oito símbolos. */
  id: string;
  casaId: string;
  /** "BPI", "Cetelem": como se lê no extracto. */
  nome: string;
  /** "AAAA-MM-DD": o dia da primeira prestação, e o dia do mês de todas. */
  primeiraPrestacao: string;
  montante?: number;
  /** A prestação escrita: num crédito com montante, prazo e TAN, calcula-se, e
   *  não se guarda. */
  prestacao?: number;
  prazoEmMeses?: number;
  /** A TAN, em percentagem (3,85 para 3,85 %). */
  taxaAnual?: number;
  /** O dia em que se acabou de pagar, antes do prazo. */
  terminadoEm?: string;
  /** A despesa regular da categoria Créditos de onde veio, na passagem: a app
   *  esconde-a nas Despesas e nos Relatórios (`semAsQuePassaram`). */
  deRegular?: string;
  criadoEm: string;
};

const cent = (v: number) => Math.round(v * 100);
const arredondar = (v: number) => Math.round(v * 100) / 100;
const doisDigitos = (n: number) => String(n).padStart(2, "0");

/* --- O plano ------------------------------------------------------------------------ */

/** Os quatro números de um crédito, que o plano lê. */
export type NumerosDoCredito = Pick<Credito, "montante" | "prestacao" | "prazoEmMeses" | "taxaAnual">;

/** O plano de um crédito: os quatro números, um deles calculado, e a taxa mensal
 *  exacta com que se contam os juros. */
export type Plano = {
  montante: number;
  prestacao: number;
  prazoEmMeses: number;
  taxaAnual: number;
  /** O que não se escreveu e saiu dos outros três. */
  calculado: "prestacao" | "montante" | "taxa";
  /** A taxa de cada mês, sem arredondar: com a TAN calculada, é ela que faz o
   *  plano acabar a zero. */
  taxaMensal: number;
};

/** A prestação pelo método francês: a mesma todos os meses. Sem juros, o
 *  montante a dividir pelos meses. Arredondada ao cêntimo, como a do banco. */
export function prestacaoFrancesa(montante: number, taxaMensal: number, meses: number): number {
  if (meses <= 0) return 0;
  return arredondar(taxaMensal === 0 ? montante / meses : (montante * taxaMensal) / (1 - (1 + taxaMensal) ** -meses));
}

/** A TAN (em percentagem) que faz o montante dar aquela prestação naquele prazo,
 *  por aproximação (bissecção, até à fracção de cêntimo). `null` quando a
 *  prestação vezes o prazo não chega ao montante, que não há taxa que o faça. */
export function taxaPorAproximacao(montante: number, prestacao: number, meses: number): number | null {
  if (meses <= 0 || montante <= 0 || prestacao <= 0) return null;
  if (cent(prestacao) * meses < cent(montante)) return null;
  const exacta = (i: number) => (i === 0 ? montante / meses : (montante * i) / (1 - (1 + i) ** -meses));
  if (Math.abs(exacta(0) - prestacao) < 0.005) return 0;
  let baixo = 0;
  let alto = 0.01;
  while (exacta(alto) < prestacao && alto < 10) alto *= 2;
  for (let n = 0; n < 200; n++) {
    const meio = (baixo + alto) / 2;
    if (exacta(meio) < prestacao) baixo = meio;
    else alto = meio;
  }
  return ((baixo + alto) / 2) * 1200;
}

/** O plano do crédito, quando se sabem o prazo e duas de três coisas: o montante,
 *  a prestação e a TAN.
 *    - montante, prazo e TAN: a prestação sai do método francês;
 *    - prestação, prazo e TAN: o montante sai da mesma fórmula, ao contrário;
 *    - montante, prestação e prazo: a TAN sai por aproximação.
 *  Com os quatro escritos, a prestação calcula-se e a escrita não conta. `null`
 *  sem plano. */
export function planoDoCredito(c: NumerosDoCredito): Plano | null {
  const n = c.prazoEmMeses;
  if (!n || n <= 0) return null;
  if (c.montante !== undefined && c.taxaAnual !== undefined) {
    const i = c.taxaAnual / 1200;
    return {
      montante: c.montante, prestacao: prestacaoFrancesa(c.montante, i, n), prazoEmMeses: n, taxaAnual: c.taxaAnual,
      calculado: "prestacao", taxaMensal: i,
    };
  }
  if (c.prestacao !== undefined && c.taxaAnual !== undefined) {
    const i = c.taxaAnual / 1200;
    const montante = arredondar(i === 0 ? c.prestacao * n : (c.prestacao * (1 - (1 + i) ** -n)) / i);
    return { montante, prestacao: c.prestacao, prazoEmMeses: n, taxaAnual: c.taxaAnual, calculado: "montante", taxaMensal: i };
  }
  if (c.montante !== undefined && c.prestacao !== undefined) {
    const taxa = taxaPorAproximacao(c.montante, c.prestacao, n);
    if (taxa === null) return null;
    return {
      montante: c.montante, prestacao: c.prestacao, prazoEmMeses: n, taxaAnual: taxa, calculado: "taxa", taxaMensal: taxa / 1200,
    };
  }
  return null;
}

/** O que fica em dívida depois de `k` prestações. */
function emDividaDepoisDe(p: Plano, k: number): number {
  const pagas = Math.max(0, Math.min(k, p.prazoEmMeses));
  if (pagas >= p.prazoEmMeses) return 0;
  const i = p.taxaMensal;
  const divida = i === 0
    ? p.montante - p.prestacao * pagas
    : p.montante * (1 + i) ** pagas - (p.prestacao * ((1 + i) ** pagas - 1)) / i;
  return Math.max(0, arredondar(divida));
}

/** A prestação número `k` (a primeira é a 1): o valor, os juros, o capital e o
 *  que fica em dívida depois dela. **O capital é o que a dívida desceu** (a de
 *  antes menos a de depois, as duas arredondadas ao cêntimo), e os juros o resto
 *  da prestação: assim a dívida de um mês menos o capital do seguinte dá a dívida
 *  que fica, e o capital do prazo inteiro soma o montante. A última acerta o que
 *  sobra. */
export function parcelaDoPlano(p: Plano, k: number): { prestacao: number; juros: number; capital: number; emDivida: number } {
  if (k < 1 || k > p.prazoEmMeses) return { prestacao: 0, juros: 0, capital: 0, emDivida: k < 1 ? p.montante : 0 };
  const antes = emDividaDepoisDe(p, k - 1);
  if (k === p.prazoEmMeses) {
    const juros = arredondar(antes * p.taxaMensal);
    return { prestacao: arredondar(antes + juros), juros, capital: antes, emDivida: 0 };
  }
  const emDivida = emDividaDepoisDe(p, k);
  const capital = (cent(antes) - cent(emDivida)) / 100;
  return { prestacao: p.prestacao, juros: (cent(p.prestacao) - cent(capital)) / 100, capital, emDivida };
}

/* --- As prestações no calendário --------------------------------------------------- */

const mesesEntre = (de: string, a: string) =>
  (Number(a.slice(0, 4)) - Number(de.slice(0, 4))) * 12 + Number(a.slice(5, 7)) - Number(de.slice(5, 7));

const mesAoLado = (mes: string, n: number) => {
  const d = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)) - 1 + n, 1);
  return `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}`;
};

/** O dia da prestação num mês ("AAAA-MM"): o dia da primeira, ou o último do mês
 *  quando ele não o tem, como as vezes de uma despesa regular mensal. */
export function diaDaPrestacao(c: Pick<Credito, "primeiraPrestacao">, mes: string): string {
  const ultimo = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0).getDate();
  return `${mes}-${doisDigitos(Math.min(Number(c.primeiraPrestacao.slice(8, 10)), ultimo))}`;
}

/** O número da prestação de um mês: 1 no mês da primeira. */
export const numeroDaPrestacao = (c: Pick<Credito, "primeiraPrestacao">, mes: string) =>
  mesesEntre(c.primeiraPrestacao.slice(0, 7), mes) + 1;

/** A prestação de um crédito num mês. Com o plano, partida; sem ele, inteira. */
export type PrestacaoDoMes = {
  dia: string;
  /** 1 na primeira. */
  numero: number;
  /** Quantas são, quando se sabe o prazo. */
  de?: number;
  valor: number;
  /** Só com o plano. */
  juros?: number;
  capital?: number;
  emDivida?: number;
};

/** A prestação de um mês ("AAAA-MM"), ou `null` quando o mês não tem: antes da
 *  primeira, depois do prazo, depois do "Terminado em", ou — com `hoje` — quando
 *  o dia dela ainda não chegou. Sem plano e sem prestação escrita, nenhuma. */
export function prestacaoNoMes(c: Credito, mes: string, hoje?: string): PrestacaoDoMes | null {
  const numero = numeroDaPrestacao(c, mes);
  if (numero < 1) return null;
  if (c.prazoEmMeses && numero > c.prazoEmMeses) return null;
  const dia = diaDaPrestacao(c, mes);
  if (c.terminadoEm && dia > c.terminadoEm) return null;
  if (hoje && dia > hoje) return null;
  const plano = planoDoCredito(c);
  if (plano) {
    const p = parcelaDoPlano(plano, numero);
    if (cent(p.prestacao) <= 0) return null;
    return { dia, numero, de: plano.prazoEmMeses, valor: p.prestacao, juros: p.juros, capital: p.capital, emDivida: p.emDivida };
  }
  if (!c.prestacao || cent(c.prestacao) <= 0) return null;
  return { dia, numero, ...(c.prazoEmMeses ? { de: c.prazoEmMeses } : {}), valor: c.prestacao };
}

/** O que fica em dívida num dia, depois das prestações que já caíram até ele;
 *  zero depois do "Terminado em" ou da última. `null` sem plano, que sem ele não
 *  se sabe. */
export function emDividaEm(c: Credito, dia: string): number | null {
  const plano = planoDoCredito(c);
  if (!plano) return null;
  if (c.terminadoEm && c.terminadoEm <= dia) return 0;
  const mes = dia.slice(0, 7);
  const pagas = numeroDaPrestacao(c, mes) - (diaDaPrestacao(c, mes) > dia ? 1 : 0);
  if (pagas < 1) return plano.montante;
  return emDividaDepoisDe(plano, pagas);
}

/** O dia da última prestação: a do prazo, ou a última antes do "Terminado em".
 *  `null` sem prazo nem "Terminado em", que então não se sabe. */
export function ultimaPrestacao(c: Credito): string | null {
  const doPrazo = c.prazoEmMeses ? diaDaPrestacao(c, mesAoLado(c.primeiraPrestacao.slice(0, 7), c.prazoEmMeses - 1)) : null;
  if (!c.terminadoEm) return doPrazo;
  const mes = c.terminadoEm.slice(0, 7);
  const noMes = diaDaPrestacao(c, mes);
  const ate = noMes <= c.terminadoEm ? noMes : diaDaPrestacao(c, mesAoLado(mes, -1));
  if (ate < c.primeiraPrestacao) return null;
  return doPrazo && doPrazo < ate ? doPrazo : ate;
}

/** Se o crédito já acabou num dia: deu-se por terminado até lá, ou a última
 *  prestação do prazo já caiu. */
export function terminouAte(c: Credito, dia: string): boolean {
  if (c.terminadoEm && c.terminadoEm <= dia) return true;
  const ultima = c.prazoEmMeses ? ultimaPrestacao({ ...c, terminadoEm: undefined }) : null;
  return Boolean(ultima && ultima < dia);
}

/** O montante que se sabe: o escrito, ou o que o plano calcula. É o que desce o
 *  capital próprio. */
export const montanteConhecido = (c: Credito): number | null =>
  c.montante ?? planoDoCredito(c)?.montante ?? null;

/** A prestação de agora: a do plano, ou a escrita. */
export const prestacaoDoCredito = (c: Credito): number | null => planoDoCredito(c)?.prestacao ?? c.prestacao ?? null;

/* --- As despesas regulares que passaram para um crédito ---------------------------- */

/** As despesas regulares de onde vieram créditos, na passagem (`deRegular`): uma
 *  função só para as Despesas e para os Relatórios as esconderem. Deixam de
 *  contar no mesmo instante em que o crédito começa a contar, e ficam na base até
 *  alguém as apagar. */
export function semAsQuePassaram<T extends { regulares: readonly { id: string }[] }>(juncao: T, creditos: readonly Credito[]): T {
  const passaram = new Set(creditos.map((c) => c.deRegular).filter((id): id is string => Boolean(id)));
  if (passaram.size === 0) return juncao;
  return { ...juncao, regulares: juncao.regulares.filter((r) => !passaram.has(r.id)) };
}

/* --- As palavras --------------------------------------------------------------------- */

/** "Cetelem", "Cetelem e Cofidis", "Cetelem, Cofidis e Oney": os nomes, sem
 *  repetir, para as notas da ficha da casa e dos Relatórios. Um verbo que tenha
 *  os nomes por sujeito concorda com `quantosNomes`, e não com o número de
 *  créditos: dois "Cetelem" escrevem-se uma vez. */
export function nomesDosCreditos(cs: readonly Pick<Credito, "nome">[]): string {
  const nomes = [...new Set(cs.map((c) => c.nome))];
  return nomes.length < 2 ? nomes.join("") : `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`;
}

/** Quantos nomes `nomesDosCreditos` escreve. */
export const quantosNomes = (cs: readonly Pick<Credito, "nome">[]) => new Set(cs.map((c) => c.nome)).size;

/** "3,85 %", com as casas que a taxa tiver, até três. */
export const taxaEscrita = (v: number) => `${v.toLocaleString("pt-PT", { maximumFractionDigits: 3 })} %`;

/* O que falta para o plano: o prazo, e duas de três coisas (a prestação, que
   sem plano está sempre escrita, e o montante ou a TAN). `"numeros"` quando está
   tudo escrito e o plano não fecha (a prestação vezes o prazo não chega ao
   montante), que só a escrita pela API deixaria acontecer. */
function faltaAoPlano(c: NumerosDoCredito): "tudo" | "prazo" | "taxa" | "numeros" | null {
  if (planoDoCredito(c)) return null;
  const semPrazo = !c.prazoEmMeses;
  const semTaxaNemMontante = c.taxaAnual === undefined && c.montante === undefined;
  if (semPrazo && semTaxaNemMontante) return "tudo";
  if (semPrazo) return "prazo";
  if (semTaxaNemMontante) return "taxa";
  return "numeros";
}

/** O que falta para o plano, no princípio de uma frase: "sem o prazo", "sem a TAN
 *  e o prazo", "sem a TAN nem o montante", ou "com números que não fecham o
 *  plano". `null` com o plano. */
export function semOQueFalta(c: NumerosDoCredito): string | null {
  const falta = faltaAoPlano(c);
  if (!falta) return null;
  return {
    tudo: "sem a TAN e o prazo", prazo: "sem o prazo", taxa: "sem a TAN nem o montante",
    numeros: "com números que não fecham o plano",
  }[falta];
}

const comMaiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** O que falta para o plano, numa frase: "Sem a TAN e o prazo, a prestação conta
 *  inteira…". `null` com o plano. */
export function fraseSemPlano(c: NumerosDoCredito): string | null {
  const falta = faltaAoPlano(c);
  if (!falta) return null;
  if (falta === "numeros") return "Com estes números o plano não fecha, e a prestação conta inteira como custo, com o capital.";
  return `${comMaiuscula(semOQueFalta(c)!)}, a prestação conta inteira como custo, com o capital, que não se separa dos juros.`;
}

/** O que se escreve para o plano partir a prestação. `null` com o plano. */
export function oQueFaltaAoPlano(c: NumerosDoCredito): string | null {
  const falta = faltaAoPlano(c);
  if (!falta) return null;
  return {
    tudo: "o prazo e a TAN (ou o montante)", prazo: "o prazo", taxa: "a TAN ou o montante",
    numeros: "o montante, a prestação e o prazo certos",
  }[falta];
}

/** Os créditos sem plano, juntos pelo que lhes falta, para as notas da ficha da
 *  casa e dos Relatórios dizerem a cada um o que é dele (um sem o prazo não ouve
 *  que lhe falta a TAN): o princípio da frase ("Sem o prazo"), o que se escreve
 *  para o partir, e os créditos, pela ordem em que vieram. */
export function semPlanoPeloQueFalta(cs: readonly Credito[]): { sem: string; escrever: string; creditos: Credito[] }[] {
  const grupos = new Map<string, { sem: string; escrever: string; creditos: Credito[] }>();
  for (const c of cs) {
    const sem = semOQueFalta(c);
    if (!sem) continue;
    const grupo = grupos.get(sem) ?? { sem: comMaiuscula(sem), escrever: oQueFaltaAoPlano(c)!, creditos: [] };
    grupo.creditos.push(c);
    grupos.set(sem, grupo);
  }
  return [...grupos.values()];
}

/** Uma linha que diz o crédito: "870,99 € por mês · 408 meses · 3,85 %", e, sem
 *  plano, só o que se sabe. */
export function resumoDoCredito(c: Credito): string {
  const plano = planoDoCredito(c);
  const prestacao = plano?.prestacao ?? c.prestacao;
  return [
    prestacao !== undefined ? `${euros(prestacao)} por mês` : null,
    c.prazoEmMeses ? contagem(c.prazoEmMeses, "mês", "meses") : null,
    plano ? `${taxaEscrita(Math.round(plano.taxaAnual * 1000) / 1000)}${plano.calculado === "taxa" ? " (calculada)" : ""}` : c.taxaAnual !== undefined ? taxaEscrita(c.taxaAnual) : null,
    `desde ${data(c.primeiraPrestacao)}`,
  ].filter(Boolean).join(" · ");
}

/** 3 Set, ou 3 Set 2025 quando não é do ano de `hoje`, como o `diaCurto` dos
 *  contratos (`gestao/quartos.ts`): o ano só se escreve quando desfaz uma dúvida. */
const diaCurto = (iso: string, hoje: string) => (iso.slice(0, 4) === hoje.slice(0, 4) ? diaEMes(iso) : data(iso));

/** O estado do crédito num dia, para a etiqueta: "Terminado a 3 Set" quando se
 *  deu por terminado (com o ano, quando não é o de hoje), "Pago" quando a última
 *  prestação do prazo já caiu, "A começar a 12 Jul" antes da primeira. `null` em
 *  curso. */
export function estadoDoCredito(c: Credito, hoje: string): string | null {
  if (c.terminadoEm && c.terminadoEm <= hoje) return `Terminado a ${diaCurto(c.terminadoEm, hoje)}`;
  if (terminouAte(c, hoje)) return "Pago";
  if (c.primeiraPrestacao > hoje) return `A começar a ${diaCurto(c.primeiraPrestacao, hoje)}`;
  return null;
}

/* --- O que se escreve na folha -------------------------------------------------------- */

/** O que a folha tem escrito, tal como está nos campos. */
export type CreditoEscrito = {
  nome: string;
  primeiraPrestacao: string;
  montante: string;
  prestacao: string;
  prazoEmMeses: string;
  taxaAnual: string;
  terminadoEm: string;
};

export type CampoDoCredito = keyof CreditoEscrito;

export const MAXIMO_DO_NOME = 120;
const MAXIMO_EM_EUROS = 100_000_000;
const MAXIMO_DE_MESES = 600;
const MAXIMO_DA_TAXA = 20;

export const CREDITO_VAZIO: CreditoEscrito = {
  nome: "", primeiraPrestacao: "", montante: "", prestacao: "", prazoEmMeses: "", taxaAnual: "", terminadoEm: "",
};

const escreverNumero = (v: number | undefined, casas = 2) =>
  (v === undefined ? "" : v.toLocaleString("pt-PT", { maximumFractionDigits: casas, useGrouping: false }));

/** O crédito guardado, nos campos. */
export function escritaDoCredito(c: Credito | null | undefined): CreditoEscrito {
  if (!c) return CREDITO_VAZIO;
  return {
    nome: c.nome,
    primeiraPrestacao: c.primeiraPrestacao,
    montante: escreverNumero(c.montante),
    prestacao: escreverNumero(c.prestacao),
    prazoEmMeses: c.prazoEmMeses === undefined ? "" : String(c.prazoEmMeses),
    taxaAnual: escreverNumero(c.taxaAnual, 3),
    terminadoEm: c.terminadoEm ?? "",
  };
}

/** Um dia que existe no calendário: "2026-02-30" não. */
const eDia = (t: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return false;
  const [a, m, d] = t.split("-").map(Number);
  const dia = new Date(a, m - 1, d, 12);
  return dia.getFullYear() === a && dia.getMonth() === m - 1 && dia.getDate() === d;
};

/** Os números que se escreveram, lidos, ou `undefined` quando o campo está vazio
 *  ou não serve. */
function lidos(e: CreditoEscrito) {
  const n = (t: string) => {
    const v = lerNumero(t);
    return v === null || Number.isNaN(v) ? undefined : v;
  };
  return { montante: n(e.montante), prestacao: n(e.prestacao), prazoEmMeses: n(e.prazoEmMeses), taxaAnual: n(e.taxaAnual) };
}

/** Os números escritos que servem, para a folha mostrar o plano enquanto se
 *  escreve: um campo com erro conta como vazio, e a prestação não conta quando se
 *  calcula do montante, do prazo e da TAN. */
export function numerosDaEscrita(e: CreditoEscrito, hoje: string): NumerosDoCredito {
  const p = problemasDoCredito(e, hoje);
  const { montante, prestacao, prazoEmMeses, taxaAnual } = lidos(e);
  const n: NumerosDoCredito = {
    ...(montante !== undefined && !p.montante ? { montante } : {}),
    ...(prazoEmMeses !== undefined && !p.prazoEmMeses ? { prazoEmMeses } : {}),
    ...(taxaAnual !== undefined && !p.taxaAnual ? { taxaAnual } : {}),
  };
  const calcula = n.montante !== undefined && n.prazoEmMeses !== undefined && n.taxaAnual !== undefined;
  return { ...n, ...(prestacao !== undefined && !p.prestacao && !calcula ? { prestacao } : {}) };
}

/** Se a prestação se calcula do montante, do prazo e da TAN: então não se
 *  escreve, e a folha mostra-a. */
export function prestacaoCalculada(e: CreditoEscrito, hoje: string): number | null {
  const p = problemasDoCredito(e, hoje);
  if (p.montante || p.prazoEmMeses || p.taxaAnual) return null;
  const { montante, prazoEmMeses, taxaAnual } = lidos(e);
  if (montante === undefined || prazoEmMeses === undefined || taxaAnual === undefined) return null;
  return prestacaoFrancesa(montante, taxaAnual / 1200, prazoEmMeses);
}

/** Porque é que cada campo não serve, por palavras, para se mostrar junto a ele.
 *  Vazio, está tudo bem. `hoje` em "AAAA-MM-DD". */
export function problemasDoCredito(e: CreditoEscrito, hoje: string): Partial<Record<CampoDoCredito, string>> {
  const p: Partial<Record<CampoDoCredito, string>> = {};

  const nome = e.nome.trim();
  if (!nome) p.nome = "Escreva o nome do crédito, como se lê no extracto: \"BPI\", \"Cetelem\".";
  else if ([...nome].length > MAXIMO_DO_NOME) p.nome = `No máximo ${MAXIMO_DO_NOME} caracteres.`;

  if (!e.primeiraPrestacao) p.primeiraPrestacao = "Escreva o dia da primeira prestação, como está no extracto.";
  else if (!eDia(e.primeiraPrestacao)) p.primeiraPrestacao = "Esse dia não existe.";

  const euros = (campo: "montante" | "prestacao", nomeDoValor: string) => {
    const v = lerNumero(e[campo]);
    if (v === null) return;
    if (Number.isNaN(v)) p[campo] = "Escreva só o número, como 185 000 ou 870,99.";
    else if (v > MAXIMO_EM_EUROS) p[campo] = "O valor é alto de mais. Confirme os zeros.";
    else if (Math.abs(cent(v) - v * 100) > 1e-6) p[campo] = "Os cêntimos têm no máximo duas casas.";
    else if (v === 0) p[campo] = `${nomeDoValor} é maior do que zero.`;
  };
  euros("montante", "O montante");

  const meses = lerNumero(e.prazoEmMeses);
  if (meses !== null && (Number.isNaN(meses) || !Number.isInteger(meses) || meses < 1 || meses > MAXIMO_DE_MESES)) {
    p.prazoEmMeses = `Escreva o prazo em meses, de 1 a ${MAXIMO_DE_MESES}: 30 anos são 360.`;
  }

  const taxa = lerNumero(e.taxaAnual);
  if (taxa !== null) {
    if (Number.isNaN(taxa) || taxa > MAXIMO_DA_TAXA) p.taxaAnual = "Escreva a TAN em percentagem, de 0 a 20, como 3,85.";
    else if (Math.abs(Math.round(taxa * 1000) - taxa * 1000) > 1e-6) p.taxaAnual = "A TAN leva no máximo três casas decimais.";
  }

  const { montante, prazoEmMeses, taxaAnual } = lidos(e);
  const temMontante = montante !== undefined && !p.montante;
  const temPrazo = prazoEmMeses !== undefined && !p.prazoEmMeses;
  const temTaxa = taxaAnual !== undefined && !p.taxaAnual;
  /* Com o montante, o prazo e a TAN, a prestação calcula-se: o que estiver
     escrito nela não conta, e não se confere. */
  if (!(temMontante && temPrazo && temTaxa)) {
    euros("prestacao", "A prestação");
    const prestacao = lidos(e).prestacao;
    const temPrestacao = prestacao !== undefined && !p.prestacao;
    const comPlano = temPrazo && temPrestacao && (temMontante || temTaxa);
    if (!temPrestacao && !p.prestacao) {
      p.prestacao = "Escreva a prestação de cada mês: sem o plano do crédito, é ela que conta.";
    } else if (comPlano && temMontante && !temTaxa) {
      const calculada = taxaPorAproximacao(montante!, prestacao!, prazoEmMeses!);
      if (calculada === null) p.prestacao = "A prestação vezes o prazo não chega ao montante: confira os três.";
      else if (calculada > MAXIMO_DA_TAXA) p.prestacao = "Com estes números, a TAN passa de 20 %: confira o montante, a prestação e o prazo.";
    }
  }

  if (e.terminadoEm) {
    const fim = problemaDoFim(e.terminadoEm, p.primeiraPrestacao ? "" : e.primeiraPrestacao, hoje);
    if (fim) p.terminadoEm = fim;
  }
  return p;
}

/** Porque é que um "Terminado em" não serve: um dia que não existe, depois de
 *  hoje, ou antes da primeira prestação. `null` quando serve. */
export function problemaDoFim(dia: string, primeiraPrestacao: string, hoje: string): string | null {
  if (!eDia(dia)) return "Esse dia não existe.";
  if (dia > hoje) return "Não pode ser depois de hoje.";
  if (primeiraPrestacao && dia < primeiraPrestacao) return "Acaba no dia da primeira prestação, ou depois.";
  return null;
}

/** O que se escreveu, lido, sem o id, a casa e o dia em que se criou; ou `null`
 *  quando algum campo não serve (`problemasDoCredito`). Com o montante, o prazo e
 *  a TAN, a prestação não se guarda: calcula-se. */
export function lerCredito(e: CreditoEscrito, hoje: string): Omit<Credito, "id" | "casaId" | "criadoEm" | "deRegular"> | null {
  if (Object.keys(problemasDoCredito(e, hoje)).length > 0) return null;
  const { montante, prestacao, prazoEmMeses, taxaAnual } = lidos(e);
  const calculaAPrestacao = montante !== undefined && prazoEmMeses !== undefined && taxaAnual !== undefined;
  return {
    nome: e.nome.trim(),
    primeiraPrestacao: e.primeiraPrestacao,
    ...(montante !== undefined ? { montante } : {}),
    ...(prestacao !== undefined && !calculaAPrestacao ? { prestacao } : {}),
    ...(prazoEmMeses !== undefined ? { prazoEmMeses } : {}),
    ...(taxaAnual !== undefined ? { taxaAnual } : {}),
    ...(e.terminadoEm ? { terminadoEm: e.terminadoEm } : {}),
  };
}
