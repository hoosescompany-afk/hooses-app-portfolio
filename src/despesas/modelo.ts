import { contagem, diaEMes, euros } from "../lib/formato";

/** As despesas das casas: a forma, as contas e as palavras.
 *
 *  Caderno `docs/cadernos/2026-10-12-despesas.md`. Uma lista só de despesas,
 *  que a página Despesas mostra e de que a ficha de uma ocorrência e a
 *  Utilização lêem: registar um custo numa ocorrência é criar uma despesa
 *  desta lista, e não uma segunda coisa a manter igual à primeira.
 *
 *  **Uma despesa é avulsa ou regular.** A avulsa aconteceu num dia. A regular
 *  define-se uma vez — "todas as semanas, à segunda, 45 €" — e a app conta-a
 *  sozinha, vez a vez, até hoje (`vezesDaRegular`): cada vez é uma linha da
 *  lista como as outras (`Lancamento`), e uma que não aconteceu marca-se como
 *  não feita, em vez de se apagar a regra.
 *
 *  Sem React e sem a loja: a loja (`despesas/loja.ts`) guarda, as páginas
 *  mostram, e aqui conta-se. */

export type CategoriaDeDespesa =
  | "manutencao" | "limpeza" | "condominio" | "servicos" | "seguros" | "impostos" | "obras" | "creditos" | "outra";

/** As categorias, pela ordem em que se escolhem e se somam. */
export const CATEGORIAS: { id: CategoriaDeDespesa; nome: string; icone: string }[] = [
  { id: "manutencao", nome: "Manutenção", icone: "wrench" },
  { id: "limpeza", nome: "Limpeza", icone: "sparkles" },
  { id: "condominio", nome: "Condomínio", icone: "building" },
  { id: "servicos", nome: "Internet e serviços", icone: "wifi" },
  { id: "seguros", nome: "Seguros", icone: "shield" },
  { id: "impostos", nome: "Impostos e taxas", icone: "receipt" },
  /* As obras e o equipamento são investimento, e não custo de exploração
     (caderno `2026-10-12-rentabilidade.md`, ponto 2): pagos pelo senhorio,
     somam ao que a casa custou e ficam fora do resultado do mês. */
  { id: "obras", nome: "Obras e equipamento", icone: "layers" },
  /* As prestações dos créditos, desde 30 de outubro de 2026 (caderno
     `2026-10-30-creditos.md`, decisão 6): as linhas que a página calcula da lista
     dos créditos de cada casa (`prestacoesDoMes`), que não se guardam. **Não se
     escolhe numa despesa nova** (`CATEGORIAS_DE_ESCOLHA`): os créditos escrevem-se
     na ficha da casa. Continua a existir para essas linhas, para os filtros e para
     as despesas antigas que um separador com a app de antes ainda crie, que
     contam como até aqui e cuja ficha diz para as passar para os créditos. */
  { id: "creditos", nome: "Créditos", icone: "creditCard" },
  { id: "outra", nome: "Outra", icone: "fileText" },
];
export const categoriaDe = (id: CategoriaDeDespesa) => CATEGORIAS.find((c) => c.id === id)!;

/** As categorias que se escolhem numa despesa nova: todas menos os Créditos. */
export const CATEGORIAS_DE_ESCOLHA = CATEGORIAS.filter((c) => c.id !== "creditos");

/** A frase de uma despesa antiga da categoria Créditos, para a folha e a ficha. */
export const PASSAR_PARA_OS_CREDITOS =
  "Os créditos escrevem-se agora na ficha da casa, na secção Créditos, onde a prestação se parte em juros e capital. "
  + "Acrescente lá este crédito, com a primeira prestação, e apague esta despesa: as duas juntas contavam duas vezes.";

/** As categorias que são investimento na casa, e não custo do mês. */
export const eInvestimento = (categoria: CategoriaDeDespesa) => categoria === "obras";

/** Quem paga. O senhorio, quase sempre — é o que se propõe —, e muda-se em
 *  cada despesa (o Bruno: "geralmente são pagas pelo senhorio, mas é bom
 *  deixarmos essa opção mais flexível"). Como se cobra a um inquilino fica para
 *  as rendas e para o fim do contrato. */
export type QuemPaga = "senhorio" | "inquilino" | "gestora";
export const QUEM_PAGA: { id: QuemPaga; nome: string; icone: string }[] = [
  { id: "senhorio", nome: "Senhorio", icone: "key" },
  { id: "inquilino", nome: "Inquilino", icone: "user" },
  { id: "gestora", nome: "Gestora", icone: "hooses" },
];

export type Frequencia = "semanal" | "quinzenal" | "mensal";
export const FREQUENCIAS: { id: Frequencia; nome: string }[] = [
  { id: "semanal", nome: "Todas as semanas" },
  { id: "quinzenal", nome: "De 15 em 15 dias" },
  { id: "mensal", nome: "Todos os meses" },
];

/** O que uma avulsa e uma regular têm igual. */
type Comum = {
  casaId: string;
  categoria: CategoriaDeDespesa;
  /** O que foi, numa linha: "Limpeza das zonas comuns". */
  descricao: string;
  /** Em euros. */
  valor: number;
  quemPaga: QuemPaga;
  /** O contrato de quem paga, quando é o inquilino; ou o contrato que acabou,
   *  numa limpeza de saída. */
  contratoId?: string;
  /** Onde, quando é num sítio: um espaço comum ou um quarto. Sem nenhum, é a
   *  casa em geral. */
  zonaId?: string;
  unidadeId?: string;
  fornecedor?: string;
  autor: string;
  criadaEm: string;
};

/** Uma despesa que aconteceu num dia. */
export type Despesa = Comum & {
  id: string;
  /** "AAAA-MM-DD". */
  data: string;
  /** A ocorrência a que é o custo, quando se registou a partir dela. */
  ocorrenciaId?: string;
};

/** Uma despesa que se repete. O dia da semana (ou do mês) é o de `desde`, que
 *  é a primeira vez; `ate`, quando a há, é o último dia em que ainda conta. */
export type DespesaRegular = Comum & {
  id: string;
  frequencia: Frequencia;
  desde: string;
  ate?: string;
  /** As vezes que não aconteceram, pelo dia. */
  naoFeitas: string[];
};

/** Uma linha da lista: uma avulsa, ou uma vez de uma regular. */
export type Lancamento = Comum & {
  /** O da avulsa, ou `<id da regular>@<dia>`. */
  id: string;
  data: string;
  ocorrenciaId?: string;
  regularId?: string;
  /** Uma vez de uma regular que se marcou como não feita: fica à vista, riscada,
   *  e não soma. */
  naoFeita: boolean;
};

/* --- As contas --------------------------------------------------------------- */

const lerDia = (chave: string) => new Date(`${chave}T12:00`);
const doisDigitos = (n: number) => String(n).padStart(2, "0");
const chaveDe = (d: Date) => `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}`;

/** O dia da n-ésima vez de uma regular. No mensal, o dia do mês de `desde`, ou o
 *  último do mês quando ele não o tem (31 em fevereiro é 28 ou 29). */
function vez(regular: Pick<DespesaRegular, "frequencia" | "desde">, n: number): string {
  const d = lerDia(regular.desde);
  if (regular.frequencia === "mensal") {
    const dia = d.getDate();
    const mes = new Date(d.getFullYear(), d.getMonth() + n, 1, 12);
    const ultimo = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate();
    mes.setDate(Math.min(dia, ultimo));
    return chaveDe(mes);
  }
  d.setDate(d.getDate() + n * (regular.frequencia === "semanal" ? 7 : 14));
  return chaveDe(d);
}

/** As vezes de uma regular entre dois dias, inclusive, que já aconteceram — até
 *  `hoje` —, e dentro de `desde` e `ate`. A regular "assume já", como o Bruno
 *  pediu: não se confirma vez a vez, e a que não aconteceu marca-se. */
export function vezesDaRegular(regular: DespesaRegular, de: string, a: string, hoje: string): string[] {
  const fim = [a, hoje, regular.ate ?? a].sort()[0];
  const vezes: string[] = [];
  for (let n = 0; n < 2000; n++) {
    const dia = vez(regular, n);
    if (dia > fim) break;
    if (dia >= de) vezes.push(dia);
  }
  return vezes;
}

/** A próxima vez de uma regular depois de hoje, ou nenhuma quando já terminou. */
export function proximaVez(regular: DespesaRegular, hoje: string): string | null {
  for (let n = 0; n < 2000; n++) {
    const dia = vez(regular, n);
    if (regular.ate && dia > regular.ate) return null;
    if (dia > hoje) return dia;
  }
  return null;
}

/** As linhas de um período: as avulsas desses dias e as vezes das regulares, do
 *  dia mais recente para trás. */
export function lancamentos(
  despesas: readonly Despesa[],
  regulares: readonly DespesaRegular[],
  de: string,
  a: string,
  hoje: string,
): Lancamento[] {
  const avulsas: Lancamento[] = despesas
    .filter((d) => d.data >= de && d.data <= a)
    .map(({ id, data, ocorrenciaId, ...resto }) => ({ ...resto, id, data, ocorrenciaId, naoFeita: false }));
  const dasRegulares: Lancamento[] = regulares.flatMap((r) => {
    const { id, frequencia: _f, desde: _d, ate: _a, naoFeitas, ...resto } = r;
    return vezesDaRegular(r, de, a, hoje).map((dia) => ({
      ...resto, id: `${id}@${dia}`, data: dia, regularId: id, naoFeita: naoFeitas.includes(dia),
    }));
  });
  return [...avulsas, ...dasRegulares].sort((x, y) => y.data.localeCompare(x.data) || x.descricao.localeCompare(y.descricao));
}

/** O que soma: sem as vezes não feitas. Em cêntimos inteiros até ao fim. */
export const total = (linhas: readonly Pick<Lancamento, "valor" | "naoFeita">[]) =>
  linhas.reduce((s, l) => s + (l.naoFeita ? 0 : Math.round(l.valor * 100)), 0) / 100;

/** O primeiro e o último dia de um mês "AAAA-MM". */
export function diasDoMes(mes: string) {
  const ultimo = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0).getDate();
  return { de: `${mes}-01`, a: `${mes}-${doisDigitos(ultimo)}` };
}

/* --- O que se escreve no pop-up ------------------------------------------------ */

/** O que a folha tem escrito, tal como está nos campos. */
export type DespesaEscrita = {
  casaId: string;
  categoria: CategoriaDeDespesa | "";
  descricao: string;
  /** Como se escreve: "45", "45,90". */
  valor: string;
  quemPaga: QuemPaga;
  contratoId: string;
  /** "espaco:<id>", "quarto:<id>" ou "" para a casa em geral. */
  onde: string;
  fornecedor: string;
  /** "" numa avulsa. */
  repete: Frequencia | "";
  /** O dia de uma avulsa, ou a primeira vez de uma regular. */
  data: string;
  /** O último dia de uma regular, opcional. */
  ate: string;
  ocorrenciaId: string;
};

export type CampoDaDespesa = "casa" | "categoria" | "descricao" | "valor" | "contrato" | "data" | "ate";

export const MAXIMO_DA_DESCRICAO = 120;

/** "45,90" → 45.9; `NaN` quando não se percebe. Aceita o ponto e a vírgula, os
 *  espaços dos milhares e o "€". */
export function lerValor(texto: string) {
  const limpo = texto.replace(/[€\s  ]/g, "").replace(",", ".");
  return limpo && /^\d+(\.\d{1,2})?$/.test(limpo) ? Number(limpo) : Number.NaN;
}

/** Porque é que cada campo não serve, por palavras. As mesmas junto ao campo e
 *  na recusa da loja. */
export function problemasDaDespesa(e: DespesaEscrita): Partial<Record<CampoDaDespesa, string>> {
  const p: Partial<Record<CampoDaDespesa, string>> = {};
  if (!e.casaId) p.casa = "Escolha a casa.";
  if (!e.categoria) p.categoria = "Escolha a categoria.";
  const descricao = e.descricao.trim();
  if (!descricao) p.descricao = "Escreva o que foi: \"Limpeza das zonas comuns\", \"Reparação da máquina\".";
  else if (descricao.length > MAXIMO_DA_DESCRICAO) p.descricao = `No máximo ${MAXIMO_DA_DESCRICAO} caracteres.`;
  const valor = lerValor(e.valor);
  if (!e.valor.trim()) p.valor = "Escreva o valor.";
  else if (Number.isNaN(valor)) p.valor = "Escreva o valor em euros, com vírgula nos cêntimos: 45,90.";
  else if (valor <= 0) p.valor = "O valor tem de ser mais do que zero.";
  if (e.quemPaga === "inquilino" && !e.contratoId) p.contrato = "Escolha de que inquilino é.";
  if (!e.data || Number.isNaN(lerDia(e.data).getTime())) {
    p.data = e.repete ? "Escreva o dia da primeira vez." : "Escreva o dia.";
  }
  if (e.repete && e.ate && e.data && e.ate < e.data) p.ate = "O fim vem depois da primeira vez.";
  return p;
}

/** O que a escrita dá, já lido: a parte comum, sem o id, o autor e a hora. */
export function lerEscrita(e: DespesaEscrita) {
  const [tipo, id] = e.onde.split(":");
  return {
    casaId: e.casaId,
    categoria: e.categoria as CategoriaDeDespesa,
    descricao: e.descricao.trim(),
    valor: lerValor(e.valor),
    quemPaga: e.quemPaga,
    ...(e.contratoId ? { contratoId: e.contratoId } : {}),
    ...(tipo === "espaco" && id ? { zonaId: id } : {}),
    ...(tipo === "quarto" && id ? { unidadeId: id } : {}),
    ...(e.fornecedor.trim() ? { fornecedor: e.fornecedor.trim() } : {}),
  };
}

/** A escrita de uma despesa que já existe, para a folha a editar. */
export function escritaDe(d: Despesa | DespesaRegular): DespesaEscrita {
  const regular = "frequencia" in d;
  return {
    casaId: d.casaId,
    categoria: d.categoria,
    descricao: d.descricao,
    valor: d.valor.toFixed(2).replace(".", ","),
    quemPaga: d.quemPaga,
    contratoId: d.contratoId ?? "",
    onde: d.zonaId ? `espaco:${d.zonaId}` : d.unidadeId ? `quarto:${d.unidadeId}` : "",
    fornecedor: d.fornecedor ?? "",
    repete: regular ? d.frequencia : "",
    data: regular ? d.desde : d.data,
    ate: regular ? d.ate ?? "" : "",
    ocorrenciaId: regular ? "" : d.ocorrenciaId ?? "",
  };
}

/* --- As palavras --------------------------------------------------------------- */

const NO_DIA = ["ao domingo", "à segunda", "à terça", "à quarta", "à quinta", "à sexta", "ao sábado"];

/** "Todas as semanas, à segunda", "De 15 em 15 dias, à quinta", "Todos os
 *  meses, ao dia 7". */
export function regraEmPalavras(r: Pick<DespesaRegular, "frequencia" | "desde">) {
  const d = lerDia(r.desde);
  const nome = FREQUENCIAS.find((f) => f.id === r.frequencia)!.nome;
  return r.frequencia === "mensal" ? `${nome}, ao dia ${d.getDate()}` : `${nome}, ${NO_DIA[d.getDay()]}`;
}

/** "45,00 € · todas as semanas, à segunda · desde 7 Set" e, terminada, "até 30
 *  Set". */
export function resumoDaRegular(r: DespesaRegular) {
  const regra = regraEmPalavras(r);
  return [euros(r.valor), regra[0].toLowerCase() + regra.slice(1), `desde ${diaEMes(r.desde)}`, ...(r.ate ? [`até ${diaEMes(r.ate)}`] : [])]
    .join(" · ");
}

/** "3 vezes · 135,00 €". */
export const vezesEmPalavras = (vezes: number, valor: number) => `${contagem(vezes, "vez", "vezes")} · ${euros(valor)}`;
