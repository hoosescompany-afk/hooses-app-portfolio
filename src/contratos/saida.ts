import type { ArtigoDoRecheio, Contrato, Dano, Intervencao, Saida } from "../dados/seed";
import { lerEuros } from "../contratacao/preparacao";
import { eDia, somarDias } from "./cessacao";
import type { TextosDoContrato } from "./cessacao";

/** A saída e a vistoria (caderno `docs/cadernos/2026-10-12-terminar-e-renovar.md`,
 *  secção 3): o valor de cada dano, pelas regras do regulamento, e a leitura do
 *  que a folha "Registar a saída" escreve, com as palavras da base
 *  (`privado.registar_saida`), que as confere outra vez. Funções puras.
 *
 *  **Os danos valem pelas regras do regulamento da casa**:
 *  - no quarto, o recheio-tipo pelo valor de referência mais 20 % (10.5 e 11.1),
 *    o tarifário sem acréscimo (11.4) e o que não está previsto pela factura
 *    (11.8);
 *  - na casa inteira, o mesmo sem os 20 % (7.4 e 8.2), o tarifário (8.4) e o não
 *    previsto pela factura (8.7);
 *  - com um regulamento próprio da organização, a app não conhece as regras:
 *    propõe o valor de referência, sem acréscimo, e não cita cláusulas.
 *  A inflação desde a aquisição (10.5, 7.4) não se calcula: a app não sabe quando
 *  se comprou cada artigo, e a folha di-lo. */

const cent = (v: number) => Math.round(v * 100);

/** A percentagem que se acresce ao valor de referência do recheio. */
export const acrescimoDoRecheio = (t: Pick<TextosDoContrato, "tipo" | "regulamentoDaHooses">) =>
  (t.tipo === "quarto" && t.regulamentoDaHooses ? 20 : 0);

/** Um dano a partir de um artigo do recheio-tipo. */
export function danoDoRecheio(artigo: ArtigoDoRecheio, textos: TextosDoContrato, id: string): Dano {
  const acrescimo = acrescimoDoRecheio(textos);
  return {
    id,
    origem: "recheio",
    descricao: artigo.artigo,
    referencia: artigo.valor,
    acrescimo,
    valor: Math.round(artigo.valor * (100 + acrescimo)) / 100,
  };
}

/** Um dano a partir de uma intervenção do tarifário. Numa intervenção que soma
 *  o valor de um artigo ("Mão de obra, somada ao valor da fechadura"), o
 *  artigo escolhe-se do recheio, e o valor dele entra sem acréscimo: o 11.4 dá
 *  o valor da intervenção, e o 10.5 fala só da substituição. */
export function danoDoTarifario(
  intervencao: Intervencao,
  artigo: ArtigoDoRecheio | null,
  id: string,
): Dano {
  const soma = intervencao.somaAoValor && artigo ? { artigo: artigo.artigo, valor: artigo.valor } : undefined;
  return {
    id,
    origem: "tarifario",
    descricao: intervencao.intervencao,
    referencia: intervencao.valor,
    acrescimo: 0,
    ...(soma ? { soma } : {}),
    valor: (cent(intervencao.valor) + cent(soma?.valor ?? 0)) / 100,
  };
}

/** O artigo do recheio que uma intervenção soma, pelo nome ("da fechadura" →
 *  "Fechadura de quarto"): o primeiro cujo nome tenha a palavra principal, sem
 *  contar maiúsculas nem acentos. `null` quando nenhum a tem; o gestor escolhe
 *  outro. */
export function artigoDaSoma(
  somaAoValor: string,
  artigos: readonly ArtigoDoRecheio[],
): ArtigoDoRecheio | null {
  const sem = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const palavra = sem(somaAoValor).replace(/^(da|do|das|dos|de)\s+/, "").split(/\s+/)[0];
  if (!palavra) return null;
  return artigos.find((a) => sem(a.artigo).includes(palavra)) ?? null;
}

/** De onde vem o valor de um dano, para a folha e para a liquidação: a
 *  cláusula do regulamento da Hooses, ou `null` com um regulamento próprio. */
export function baseDoDano(d: Pick<Dano, "origem">, textos: TextosDoContrato): string | null {
  if (!textos.regulamentoDaHooses) return null;
  if (textos.tipo === "quarto") {
    return d.origem === "recheio" ? "10.5 e 11.1 do regulamento" : d.origem === "tarifario" ? "11.4 do regulamento" : "11.8 do regulamento";
  }
  return d.origem === "recheio" ? "7.4 e 8.2 do regulamento" : d.origem === "tarifario" ? "8.4 do regulamento" : "8.7 do regulamento";
}

/** A soma dos danos, em euros. */
export const totalDosDanos = (danos: readonly Pick<Dano, "valor">[]) =>
  danos.reduce((s, d) => s + cent(d.valor), 0) / 100;

/* --- O que a folha escreve ----------------------------------------------------------- */

export const MAXIMO_DE_DANOS = 100;
export const MAXIMO_DO_VALOR_DE_UM_DANO = 99_999.99;

/** Um dano como a folha o tem escrito: o valor em texto, como o campo o dá. */
export type DanoEscrito = Omit<Dano, "valor"> & { valor: string };

export type SaidaEscrita = {
  chavesEm: string;
  chavesTodas: boolean;
  vistoriaEm: string;
  presentes: string;
  danos: DanoEscrito[];
  nota: string;
};

export type CampoDaSaida = "chavesEm" | "vistoriaEm" | "presentes" | "nota" | "danos";

/** O valor de um dano, ou porque não serve. */
export function problemaDoValorDoDano(texto: string): string | null {
  const v = lerEuros(texto);
  if (v === undefined) return "Escreva o valor em euros, com cêntimos no máximo.";
  if (v <= 0 || v > MAXIMO_DO_VALOR_DE_UM_DANO) return "O valor de cada dano vai de 0,01 € a 99 999,99 €.";
  return null;
}

/** A leitura da saída escrita, com a razão de cada campo que não passa; os erros
 *  dos danos vêm por id. Só há `lida` sem erros. */
export function lerSaida(
  c: Pick<Contrato, "inicio">,
  e: SaidaEscrita,
  hoje: string,
  dia: (iso: string) => string,
): {
  lida?: Omit<Saida, "id" | "registadaEm">;
  erros: Partial<Record<CampoDaSaida, string>>;
  errosDosDanos: Record<string, { descricao?: string; valor?: string }>;
} {
  const erros: Partial<Record<CampoDaSaida, string>> = {};
  if (!eDia(e.chavesEm)) erros.chavesEm = "Escreva o dia em que as chaves foram entregues.";
  else if (e.chavesEm > hoje) erros.chavesEm = "As chaves não podem ter sido entregues depois de hoje.";
  else if (e.chavesEm < c.inicio) {
    erros.chavesEm = `As chaves não podem ter sido entregues antes de o contrato começar, a ${dia(c.inicio)}.`;
  }
  if (e.vistoriaEm) {
    if (!eDia(e.vistoriaEm)) erros.vistoriaEm = "Escreva o dia da vistoria, ou deixe-o em branco.";
    else if (e.vistoriaEm > hoje) erros.vistoriaEm = "A vistoria não pode ter sido depois de hoje.";
    else if (e.vistoriaEm < c.inicio) {
      erros.vistoriaEm = `A vistoria não pode ter sido antes de o contrato começar, a ${dia(c.inicio)}.`;
    }
  }
  const presentes = e.presentes.trim();
  if (presentes.length > 300) erros.presentes = "Quem esteve na vistoria vai até 300 caracteres.";
  const nota = e.nota.trim();
  if (nota.length > 1000) erros.nota = "A nota vai até 1000 caracteres.";
  if (e.danos.length > MAXIMO_DE_DANOS) erros.danos = `Uma vistoria leva até ${MAXIMO_DE_DANOS} danos.`;

  const errosDosDanos: Record<string, { descricao?: string; valor?: string }> = {};
  const danos: Dano[] = [];
  for (const d of e.danos) {
    const descricao = d.descricao.trim();
    const problemas: { descricao?: string; valor?: string } = {};
    if (!descricao) problemas.descricao = "Escreva o que é o dano.";
    else if (descricao.length > 200) problemas.descricao = "O que é o dano vai até 200 caracteres.";
    const valor = problemaDoValorDoDano(d.valor);
    if (valor) problemas.valor = valor;
    if (problemas.descricao || problemas.valor) errosDosDanos[d.id] = problemas;
    else danos.push({ ...d, descricao, valor: lerEuros(d.valor)! });
  }

  if (Object.keys(erros).length > 0 || Object.keys(errosDosDanos).length > 0) return { erros, errosDosDanos };
  return {
    erros,
    errosDosDanos,
    lida: {
      chavesEm: e.chavesEm,
      chavesTodas: e.chavesTodas,
      ...(e.vistoriaEm ? { vistoriaEm: e.vistoriaEm } : {}),
      ...(presentes ? { presentes } : {}),
      danos,
      ...(nota ? { nota } : {}),
    },
  };
}

/** Quando se pode registar a saída: num contrato que vigorou, com a cessação
 *  registada, ou a 30 dias do fim do prazo, como a base
 *  (`privado.registar_saida`). */
export function podeRegistarASaida(
  c: Pick<Contrato, "inicio" | "fim" | "terminaEm" | "cessacao">,
  hoje: string,
): boolean {
  const fim = c.terminaEm ?? c.fim;
  if (fim < c.inicio) return false;
  return Boolean(c.cessacao) || fim <= somarDias(hoje, 30);
}
