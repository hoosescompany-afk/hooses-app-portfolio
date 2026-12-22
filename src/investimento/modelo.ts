import { PERIODO_DO_INE, VALOR_POR_M2_DO_INE } from "./ine";

/** O investimento numa casa e as contas dele (caderno
 *  `docs/cadernos/2026-10-12-rentabilidade.md`): o que se escreve, o que está
 *  mal e o valor estimado. As obras e o equipamento não vivem aqui — são
 *  despesas, da categoria "Obras e equipamento" — e o relatório soma-as
 *  (`gestao/relatorios.ts`). Os créditos também não: desde 30 de outubro de 2026
 *  têm a sua secção na ficha da casa e a sua tabela (`creditos/modelo.ts`,
 *  caderno `2026-10-30-creditos.md`), e a coluna antiga `investimentos.credito`
 *  já não se lê nem se escreve.
 *
 *  Tudo opcional: uma casa pode ter só o preço, ou nada. Em cêntimos inteiros
 *  nas contas, como as despesas. */

/** Os custos de comprar a casa, que não são o preço. */
export type CustosDeAquisicao = {
  imt?: number;
  impostoDoSelo?: number;
  escrituraERegisto?: number;
  mediacao?: number;
  outros?: number;
};

/** Uma avaliação escrita à mão — do banco, de um perito —, que manda sobre a
 *  estimativa do INE. */
export type Avaliacao = { valor: number; data: string; quem?: string };

export type InvestimentoDaCasa = {
  /** O preço da escritura e o dia em que se comprou ("AAAA-MM-DD"). */
  compra?: { valor: number; data: string };
  aquisicao?: CustosDeAquisicao;
  /** A área bruta privativa da caderneta, em m², para a estimativa do valor. */
  area?: number;
  avaliacao?: Avaliacao;
};

export const CUSTOS_DE_AQUISICAO: { campo: keyof CustosDeAquisicao; nome: string }[] = [
  { campo: "imt", nome: "IMT" },
  { campo: "impostoDoSelo", nome: "Imposto do selo" },
  { campo: "escrituraERegisto", nome: "Escritura e registo" },
  { campo: "mediacao", nome: "Comissão da imobiliária" },
  { campo: "outros", nome: "Outros custos" },
];

const cent = (v: number) => Math.round(v * 100);

/** A soma dos custos de aquisição. */
export const totalDaAquisicao = (a: CustosDeAquisicao | undefined) =>
  CUSTOS_DE_AQUISICAO.reduce((s, c) => s + cent(a?.[c.campo] ?? 0), 0) / 100;

/** O investimento sem as obras: o preço e os custos de comprar. */
export const investimentoNaCompra = (i: InvestimentoDaCasa) =>
  (cent(i.compra?.valor ?? 0) + cent(totalDaAquisicao(i.aquisicao))) / 100;

/** Há investimento para contar a rentabilidade: o preço de compra. */
export const temInvestimento = (i: InvestimentoDaCasa | undefined): i is InvestimentoDaCasa & { compra: { valor: number; data: string } } =>
  Boolean(i?.compra && i.compra.valor > 0);

/* --- O valor da casa ---------------------------------------------------------------- */

const semAcentos = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036F]/g, "").toLowerCase().trim();

/** O valor por m² do INE no concelho: o das casas existentes, ou, sem ele, o do
 *  total. `null` quando o concelho não se encontra ou o INE não divulga. */
export function valorPorM2(concelho: string): { valor: number; deQue: "existentes" | "total"; concelho: string } | null {
  const procura = semAcentos(concelho);
  const linha = VALOR_POR_M2_DO_INE.find(([, nome]) => semAcentos(nome) === procura);
  if (!linha) return null;
  const [, nome, existentes, total] = linha;
  if (existentes !== null) return { valor: existentes, deQue: "existentes", concelho: nome };
  if (total !== null) return { valor: total, deQue: "total", concelho: nome };
  return null;
}

export type ValorDaCasa =
  | { origem: "avaliacao"; valor: number; data: string; quem?: string }
  | { origem: "ine"; valor: number; porM2: number; area: number; concelho: string; deQue: "existentes" | "total"; periodo: string };

/** O valor da casa hoje: a avaliação escrita, quando a há; senão, a área vezes
 *  o valor por m² do INE no concelho; `null` sem nenhum dos dois. */
export function valorDaCasa(i: InvestimentoDaCasa | undefined, concelho: string): ValorDaCasa | null {
  if (i?.avaliacao && i.avaliacao.valor > 0) return { origem: "avaliacao", ...i.avaliacao };
  if (!i?.area || i.area <= 0) return null;
  const m2 = valorPorM2(concelho);
  if (!m2) return null;
  return {
    origem: "ine", valor: Math.round(i.area * m2.valor), porM2: m2.valor, area: i.area,
    concelho: m2.concelho, deQue: m2.deQue, periodo: PERIODO_DO_INE,
  };
}

/* Os milhares com espaço fino, como no resto da app: o Intl em pt-PT não agrupa
   quatro algarismos. */
const numero = new Intl.NumberFormat("pt-PT", { maximumFractionDigits: 2, useGrouping: "always" });
const comMilhares = (v: number) => numero.format(v).replace(/\s/g, "\u202F");

/** De onde vem o valor, por extenso. O concelho vai entre parênteses, e não
 *  numa frase: "no Barreiro" e "em Lisboa" não se adivinham pelo nome. */
export function origemDoValor(v: ValorDaCasa): string {
  if (v.origem === "avaliacao") {
    const [ano, mes, dia] = v.data.split("-");
    return `Avaliação a ${Number(dia)}/${Number(mes)}/${ano}${v.quem ? ` · ${v.quem}` : ""}`;
  }
  return `Estimativa do INE: ${comMilhares(v.area)} m² a ${comMilhares(v.porM2)} €/m², o valor mediano das casas `
    + `${v.deQue === "existentes" ? "existentes " : ""}vendidas no concelho nos últimos 12 meses (${v.concelho}, ${v.periodo})`;
}

/* --- Escrever ------------------------------------------------------------------------- */

/** O que se escreve nos campos, tal e qual. */
export type InvestimentoEscrito = {
  preco: string;
  dataDaCompra: string;
  aquisicao: Record<keyof CustosDeAquisicao, string>;
  area: string;
  avaliacao: { valor: string; data: string; quem: string };
};

export type CampoDoInvestimento =
  | "preco" | "dataDaCompra" | keyof CustosDeAquisicao | "area"
  | "valorDaAvaliacao" | "dataDaAvaliacao";

export const INVESTIMENTO_VAZIO: InvestimentoEscrito = {
  preco: "", dataDaCompra: "",
  aquisicao: { imt: "", impostoDoSelo: "", escrituraERegisto: "", mediacao: "", outros: "" },
  area: "",
  avaliacao: { valor: "", data: "", quem: "" },
};

/** Um número escrito à portuguesa: "185 000", "185.000,50", "3,1". `NaN` quando
 *  não é um número; `null` quando está vazio. */
export function lerNumero(texto: string): number | null {
  const limpo = texto.replace(/[€%\s\u00A0\u202F]/g, "");
  if (!limpo) return null;
  /* Um ponto seguido de três algarismos é de milhares; a vírgula é a décima. */
  const semMilhares = /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(limpo) ? limpo.replace(/\./g, "") : limpo;
  const normal = semMilhares.replace(",", ".");
  return /^\d+(\.\d+)?$/.test(normal) ? Number(normal) : Number.NaN;
}

const eDia = (t: string) => /^\d{4}-\d{2}-\d{2}$/.test(t) && !Number.isNaN(new Date(`${t}T12:00`).getTime());
const escreverNumero = (v: number | undefined) =>
  (v === undefined ? "" : v.toLocaleString("pt-PT", { maximumFractionDigits: 2, useGrouping: false }));

/** O investimento guardado, nos campos. */
export function escritaDoInvestimento(i: InvestimentoDaCasa | undefined): InvestimentoEscrito {
  if (!i) return INVESTIMENTO_VAZIO;
  return {
    preco: escreverNumero(i.compra?.valor),
    dataDaCompra: i.compra?.data ?? "",
    aquisicao: {
      imt: escreverNumero(i.aquisicao?.imt),
      impostoDoSelo: escreverNumero(i.aquisicao?.impostoDoSelo),
      escrituraERegisto: escreverNumero(i.aquisicao?.escrituraERegisto),
      mediacao: escreverNumero(i.aquisicao?.mediacao),
      outros: escreverNumero(i.aquisicao?.outros),
    },
    area: escreverNumero(i.area),
    avaliacao: {
      valor: escreverNumero(i.avaliacao?.valor),
      data: i.avaliacao?.data ?? "",
      quem: i.avaliacao?.quem ?? "",
    },
  };
}

const MAXIMO = 100_000_000;

/** Porque é que cada campo não serve, por palavras, para se mostrar junto a
 *  ele. Vazio, está tudo bem. `hoje` em "AAAA-MM-DD". */
export function problemasDoInvestimento(e: InvestimentoEscrito, hoje: string): Partial<Record<CampoDoInvestimento, string>> {
  const p: Partial<Record<CampoDoInvestimento, string>> = {};
  const euros = (texto: string, campo: CampoDoInvestimento, obrigatorio?: string) => {
    const v = lerNumero(texto);
    if (v === null) {
      if (obrigatorio) p[campo] = obrigatorio;
      return;
    }
    if (Number.isNaN(v)) p[campo] = "Escreva só o número, como 185 000 ou 1 250,50.";
    else if (v > MAXIMO) p[campo] = "O valor é alto de mais. Confirme os zeros.";
    else if (Math.abs(cent(v) - v * 100) > 1e-6) p[campo] = "Os cêntimos têm no máximo duas casas.";
  };
  const dia = (texto: string, campo: CampoDoInvestimento, obrigatorio?: string, depoisDeHoje = false) => {
    if (!texto) {
      if (obrigatorio) p[campo] = obrigatorio;
      return;
    }
    if (!eDia(texto)) p[campo] = "Esse dia não existe.";
    else if (!depoisDeHoje && texto > hoje) p[campo] = "Não pode ser depois de hoje.";
  };

  euros(e.preco, "preco", e.dataDaCompra ? "Escreva o preço de compra, ou apague o dia." : undefined);
  const preco = lerNumero(e.preco);
  if (!p.preco && preco === 0) p.preco = "O preço de compra é maior do que zero.";
  dia(e.dataDaCompra, "dataDaCompra", preco ? "Escreva o dia da compra: é dele que se contam os meses." : undefined);
  for (const campo of Object.keys(e.aquisicao) as (keyof CustosDeAquisicao)[]) euros(e.aquisicao[campo], campo);

  const area = lerNumero(e.area);
  if (area !== null && (Number.isNaN(area) || area < 10 || area > 10_000)) p.area = "Escreva a área em m², de 10 a 10 000.";

  const comAvaliacao = Boolean(e.avaliacao.valor || e.avaliacao.data || e.avaliacao.quem.trim());
  if (comAvaliacao) {
    euros(e.avaliacao.valor, "valorDaAvaliacao", "Escreva o valor da avaliação, ou apague os outros campos dela.");
    if (!p.valorDaAvaliacao && lerNumero(e.avaliacao.valor) === 0) p.valorDaAvaliacao = "O valor é maior do que zero.";
    dia(e.avaliacao.data, "dataDaAvaliacao", "Escreva o dia da avaliação.");
  }
  return p;
}

/** O que se escreveu, lido, ou `null` quando algum campo não serve
 *  (`problemasDoInvestimento`). Sem nada escrito, um investimento vazio. */
export function lerInvestimento(e: InvestimentoEscrito, hoje: string): InvestimentoDaCasa | null {
  if (Object.keys(problemasDoInvestimento(e, hoje)).length > 0) return null;
  const n = (t: string) => {
    const v = lerNumero(t);
    return v === null || Number.isNaN(v) ? undefined : v;
  };
  const i: InvestimentoDaCasa = {};
  const preco = n(e.preco);
  if (preco !== undefined) i.compra = { valor: preco, data: e.dataDaCompra };
  const aquisicao: CustosDeAquisicao = {};
  for (const { campo } of CUSTOS_DE_AQUISICAO) {
    const v = n(e.aquisicao[campo]);
    if (v !== undefined && v > 0) aquisicao[campo] = v;
  }
  if (Object.keys(aquisicao).length > 0) i.aquisicao = aquisicao;
  const area = n(e.area);
  if (area !== undefined) i.area = area;
  const valor = n(e.avaliacao.valor);
  if (valor !== undefined) i.avaliacao = { valor, data: e.avaliacao.data, ...(e.avaliacao.quem.trim() ? { quem: e.avaliacao.quem.trim() } : {}) };
  return i;
}

/** Não há nada escrito. */
export const investimentoVazio = (i: InvestimentoDaCasa) => Object.keys(i).length === 0;
