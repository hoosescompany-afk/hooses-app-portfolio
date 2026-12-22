import type { Consumo, Fatura } from "../dados/seed";
import { CONSUMOS, nomeDosConsumos } from "../dados/seed";
import { eurosParaEscrever, lerEuros } from "../contratacao/preparacao";
import { data, euros } from "../lib/formato";
import { tipoDoFicheiro } from "../lib/tiposDeFicheiro";

/** As facturas da água, da luz e do gás, carregadas pela gestão (caderno
 *  `2026-10-21-a-vida-da-casa.md`, decisões 1, 20 a 24; migração
 *  `20261021201918_vida_da_casa_14_faturas.sql`): o que a folha escreve, as regras
 *  com as frases da base, e as palavras da lista e da ficha. A base confere tudo
 *  outra vez (`privado.gravar_fatura`); o que aqui se diz é o que lá se recusa,
 *  dito antes, junto ao campo. */

export const MAXIMO_DO_FORNECEDOR = 200;
export const MAXIMO_DO_VALOR = 99_999.99;
/** 10 MB: uma factura em PDF, ou a fotografia dela (decisão 21). */
export const MAXIMO_DA_FATURA = 10 * 1024 * 1024;

/** O PDF e as fotografias que todos os browsers desenham: os mesmos do
 *  contentor `faturas` e de `privado.tipos_de_ficheiro('fatura')`; mudar um é
 *  mudar os três. Sem o HEIC, que só o Safari mostra, nem o SVG, que corre
 *  script. */
export const TIPOS_DA_FATURA = ["application/pdf", "image/jpeg", "image/png", "image/webp"] as const;
export const ACEITA_FATURAS = [...TIPOS_DA_FATURA, ".pdf", ".jpg", ".jpeg", ".png", ".webp"].join(",");

/** O ficheiro escolhido na folha: um novo, ou o que a factura já tinha. */
export type FicheiroDaFatura = { novo: File } | { mantido: Fatura["ficheiro"] };

/** O que a folha escreve, como se escreveu. */
export type EscritoDaFatura = {
  casaId: string;
  abrange: Consumo[];
  inicio: string;
  fim: string;
  fornecedor: string;
  valor: string;
  ficheiro: FicheiroDaFatura | null;
};

export type CampoDaFatura = "casa" | "abrange" | "inicio" | "fim" | "periodo" | "fornecedor" | "valor" | "ficheiro";

/** A folha abre com a factura como está, ou vazia, com a casa da página. */
export const escritoDaFatura = (f: Fatura | null, casaId: string): EscritoDaFatura => ({
  casaId: f?.casaId ?? casaId,
  abrange: f ? [...f.abrange] : [],
  inicio: f?.inicio ?? "",
  fim: f?.fim ?? "",
  fornecedor: f?.fornecedor ?? "",
  valor: f ? eurosParaEscrever(f.valor) : "",
  /* Uma factura que entrou sem ficheiro (as do Base44 sem PDF, 30 Out 2026) não
     tem o que manter: a folha pede-o. */
  ficheiro: f && temFicheiro(f) ? { mantido: f.ficheiro } : null,
});

/** Se a factura tem ficheiro: guardado no contentor, ou da app. As que entraram
 *  sem ele não têm nem um nem outro. */
export const temFicheiro = (f: Fatura) => Boolean(f.ficheiro.caminho || f.ficheiro.original || f.ficheiro.url);

/** Uma data "AAAA-MM-DD" que existe no calendário. */
export function dataValida(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const [ano, mes, dia] = iso.split("-").map(Number);
  const d = new Date(ano, mes - 1, dia);
  return d.getFullYear() === ano && d.getMonth() === mes - 1 && d.getDate() === dia;
}

/** "A água", "A eletricidade", "O gás": o sujeito das frases da sobreposição. */
const oConsumo = (c: Consumo) => (c === "agua" ? "A água" : c === "eletricidade" ? "A eletricidade" : "O gás");

/** O que impede um ficheiro, como a base o diz; `null` quando serve. */
export function problemaDoFicheiroDaFatura(ficheiro: File): string | null {
  const nome = ficheiro.name || "escolhido";
  const tipo = tipoDoFicheiro(ficheiro);
  if (!(TIPOS_DA_FATURA as readonly string[]).includes(tipo)) {
    if (tipo === "image/heic" || tipo === "image/heif") {
      return "Esta fotografia está em HEIC, que nem todos os browsers mostram: tire-a em JPEG, ou guarde a factura em PDF.";
    }
    return `O ficheiro ${nome} não é um PDF nem uma fotografia em JPEG, PNG ou WebP.`;
  }
  if (ficheiro.size === 0) return `O ficheiro ${nome} está vazio.`;
  if (ficheiro.size > MAXIMO_DA_FATURA) return `O ficheiro ${nome} passa dos 10 MB.`;
  return null;
}

/** A outra factura da casa com que esta choca: o mesmo consumo num dia comum.
 *  `outras` são as da organização que não se apagaram; a própria não conta. */
export function faturaQueSobrepoe(
  e: Pick<EscritoDaFatura, "casaId" | "abrange" | "inicio" | "fim">,
  outras: readonly Fatura[],
  propria?: string,
): Fatura | null {
  return [...outras]
    .filter((f) => f.casaId === e.casaId && f.id !== propria && f.abrange.some((c) => e.abrange.includes(c))
      && f.inicio <= e.fim && f.fim >= e.inicio)
    .sort((a, b) => a.inicio.localeCompare(b.inicio))[0] ?? null;
}

/** O que falta ou não serve, campo a campo, com as frases da base. `hoje` é o
 *  dia de Lisboa. */
export function errosDaFatura(
  e: EscritoDaFatura,
  outras: readonly Fatura[],
  hoje: string,
  propria?: string,
): Partial<Record<CampoDaFatura, string>> {
  const erros: Partial<Record<CampoDaFatura, string>> = {};
  if (!e.casaId) erros.casa = "Escolha a casa.";
  if (e.abrange.length === 0) erros.abrange = "Escolha o que a factura cobre: a água, a eletricidade ou o gás.";

  const inicioBom = dataValida(e.inicio);
  const fimBom = dataValida(e.fim);
  if (!inicioBom) erros.inicio = e.inicio ? "O primeiro dia não se lê." : "Escreva o primeiro dia da factura.";
  if (!fimBom) erros.fim = e.fim ? "O último dia não se lê." : "Escreva o último dia da factura.";
  else if (e.fim > hoje) erros.fim = "A factura não pode acabar depois de hoje.";
  if (inicioBom && fimBom && e.fim < e.inicio) erros.periodo = "A factura acaba antes de começar.";

  if (!erros.periodo && !erros.inicio && !erros.fim && e.abrange.length > 0 && e.casaId) {
    const outra = faturaQueSobrepoe(e, outras, propria);
    if (outra) {
      const comum = CONSUMOS.map((c) => c.id).find((c) => outra.abrange.includes(c) && e.abrange.includes(c)) ?? "agua";
      erros.periodo = `${oConsumo(comum)} desta casa já tem uma factura de ${data(outra.inicio)} a ${data(outra.fim)}`
        + ` (${outra.fornecedor}). Uma factura não se sobrepõe a outra do mesmo consumo: acerte o período, ou mude a outra.`;
    }
  }

  const fornecedor = e.fornecedor.trim();
  if (!fornecedor) erros.fornecedor = "Escreva o fornecedor.";
  else if ([...fornecedor].length > MAXIMO_DO_FORNECEDOR) erros.fornecedor = "O fornecedor passa dos 200 caracteres.";

  const valor = lerEuros(e.valor);
  if (!e.valor.trim()) erros.valor = "Escreva o valor da factura.";
  else if (valor === undefined) erros.valor = "O valor não se lê: escreva-o como 47,83, com cêntimos no máximo.";
  else if (valor <= 0) erros.valor = "O valor tem de ser maior do que zero.";
  else if (valor > MAXIMO_DO_VALOR) erros.valor = `O valor passa dos ${euros(MAXIMO_DO_VALOR)}.`;

  if (!e.ficheiro) erros.ficheiro = "Escolha o ficheiro da factura: o PDF, ou uma fotografia dela.";
  else if ("novo" in e.ficheiro) {
    const problema = problemaDoFicheiroDaFatura(e.ficheiro.novo);
    if (problema) erros.ficheiro = problema;
  }
  return erros;
}

export const temErros = (erros: Partial<Record<CampoDaFatura, string>>) => Object.values(erros).some(Boolean);

/** O que cobre, pela ordem da casa (água, luz, gás), sem repetir. */
export const abrangePorOrdem = (abrange: readonly Consumo[]) =>
  CONSUMOS.map((c) => c.id).filter((c) => abrange.includes(c));

/** "Água", "Eletricidade e gás": o título de uma factura. */
export const tituloDaFatura = (f: Pick<Fatura, "abrange">) => nomeDosConsumos([...f.abrange]);

/** A linha de uma factura numa lista: o fornecedor, o período e o valor. */
export const legendaDaFatura = (f: Pick<Fatura, "fornecedor" | "inicio" | "fim" | "valor">) =>
  `${f.fornecedor} · ${data(f.inicio)} a ${data(f.fim)} · ${euros(f.valor)}`;

/** "A factura da água de 6 Set 2026 a 5 Out 2026". */
const aFatura = (f: Pick<Fatura, "abrange" | "inicio" | "fim">) =>
  `A factura ${deQue(f.abrange)} de ${data(f.inicio)} a ${data(f.fim)}`;

/** "da água", "da eletricidade e do gás". */
export function deQue(abrange: readonly Consumo[]): string {
  const partes = abrangePorOrdem(abrange).map((c) => (c === "gas" ? "do gás" : c === "agua" ? "da água" : "da eletricidade"));
  if (partes.length <= 1) return partes.join("");
  return `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}`;
}

/** O que se fez, dito na ficha ou na página. O acerto é do mês do calendário
 *  (caderno das contas do excedente, decisão 2): a factura conta em todos os
 *  meses que cobre, pelos dias de cada um. */
export function fraseDaFaturaGuardada(antes: Fatura | null, f: Pick<Fatura, "abrange" | "inicio" | "fim">): string {
  return antes
    ? `${aFatura(f)} ficou mudada, e os acertos dos meses que cobre contam-se outra vez com ela.`
    : `${aFatura(f)} ficou carregada, e conta nos acertos dos meses que cobre.`;
}

export const fraseDaFaturaApagada = (f: Fatura) =>
  `${aFatura(f)} foi apagada e saiu dos acertos dos meses que cobria.`;

/** O que se diz quando a gravação, ou o apagar, acaba com a folha já fechada e
 *  não correu bem: sem afirmar o que não se sabe (a rede caiu, e a base pode ter
 *  gravado) e sem mandar fechar a folha que já está fechada. */
export function fraseDepoisDeFechada(f: Pick<Fatura, "abrange" | "inicio" | "fim">, apagar: boolean, r: { razao: string; incerto?: true }): string {
  if (r.incerto) {
    return apagar
      ? `Não foi possível confirmar se ${aFatura(f).replace(/^A /, "a ")} se apagou. Veja a lista antes de a apagar outra vez.`
      : `Não foi possível confirmar se ${aFatura(f).replace(/^A /, "a ")} ficou guardada. Veja a lista antes de a guardar outra vez.`;
  }
  const razao = r.razao.replace(/Feche a folha e abra-a/g, "Abra-a").replace(/\s*Feche a folha\./g, "").trim();
  return `${aFatura(f)} ${apagar ? "não se apagou" : "não ficou guardada"}. ${razao}`;
}

/** A recusa de passar a inteira uma casa com facturas, igual à da base
 *  (`privado.faturas_da_casa_inteira`). */
export const RECUSA_DO_REGIME = "Esta casa tem facturas da água, da luz ou do gás carregadas, que uma casa arrendada "
  + "inteira não tem pela gestão: apague-as primeiro na Utilização, separador Consumos.";
