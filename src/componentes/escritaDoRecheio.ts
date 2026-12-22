import type { ArtigoDoRecheio, Intervencao } from "../dados/seed";
import type {
  ArtigoDaOrganizacao, BaseDoRecheio, CategoriaDaOrganizacao, IntervencaoDaOrganizacao, RecheioDaOrganizacao,
} from "../organizacao/recheio";
import {
  arrumado, errosDaCategoria, errosDaIntervencao, errosDoArtigo, problemaDaSoma, somaArrumada,
} from "../organizacao/recheio";
import { eurosParaEscrever, lerEuros } from "../contratacao/preparacao";
import { contagem, euros } from "../lib/formato";

/** O que os pop-ups do recheio-tipo e do tarifário escrevem e lêem
 *  (`FolhasDoRecheio.tsx`, `SeccaoDoRecheio.tsx`): os campos como texto, lidos
 *  para o pedido da loja, e as frases do que se fez.
 *
 *  **As regras de cada campo são da loja** (`organizacao/recheio.ts`), e o erro
 *  junto ao campo é a razão dela, palavra por palavra, como nas folhas da casa
 *  (`escritaDaCasa.ts`). O que fica aqui é só o que a loja não pode saber,
 *  porque recebe números e não texto: que "120,50" são euros e "cento e vinte"
 *  não são. */

/* --- O valor em euros ----------------------------------------------------------- */

/** Um valor como a pessoa o escreve, lido para número, ou o erro de não ser um
 *  valor. O resto — acima de zero, até aos cêntimos, o máximo — é da loja. */
function lerValor(texto: string): { valor?: number; erro?: string } {
  if (!texto.trim()) return { erro: "Escreva o valor, em euros: «120» ou «120,50»." };
  const valor = lerEuros(texto);
  return valor === undefined ? { erro: "Não é um valor em euros. Escreva-o assim: «120» ou «120,50»." } : { valor };
}

/* Um valor que se sabe bom, para conferir os outros campos enquanto o do valor
   ainda não se lê: o erro do valor é o da leitura, e não um segundo. */
const VALOR_QUE_SERVE = 1;

const semErros = (erros: Record<string, string | undefined>) => !Object.values(erros).some(Boolean);

/* --- Um artigo ------------------------------------------------------------------- */

export type ArtigoEscrito = { artigo: string; valor: string };
export const ARTIGO_VAZIO: ArtigoEscrito = { artigo: "", valor: "" };

/** Um artigo guardado, escrito para editar. */
export const artigoEscrito = (a: ArtigoDoRecheio | null | undefined): ArtigoEscrito =>
  (a ? { artigo: a.artigo, valor: eurosParaEscrever(a.valor) } : ARTIGO_VAZIO);

export type ErrosDoArtigo = { artigo?: string; valor?: string };

/** O artigo escrito, lido contra a sua categoria: o pedido quando tudo serve,
 *  e o erro de cada campo. */
export function lerArtigoEscrito(
  e: ArtigoEscrito,
  categoria: Pick<CategoriaDaOrganizacao, "categoria" | "artigos">,
  artigoId?: string,
): { pedido?: ArtigoDoRecheio; erros: ErrosDoArtigo } {
  const lido = lerValor(e.valor);
  const erros: ErrosDoArtigo = errosDoArtigo({ artigo: e.artigo, valor: lido.valor ?? VALOR_QUE_SERVE }, categoria, artigoId);
  if (lido.erro) erros.valor = lido.erro;
  return semErros(erros) && lido.valor !== undefined
    ? { pedido: { artigo: e.artigo, valor: lido.valor }, erros }
    : { erros };
}

/* --- Uma categoria ------------------------------------------------------------------ */

/** O nome da categoria e, numa nova, o primeiro artigo. */
export type CategoriaEscrita = { categoria: string; primeiro: ArtigoEscrito };
export const CATEGORIA_VAZIA: CategoriaEscrita = { categoria: "", primeiro: ARTIGO_VAZIO };

export type ErrosDaCategoria = { categoria?: string; artigo?: string; valor?: string };

/** A categoria escrita, lida contra as outras. Numa que já existe
 *  (`categoriaId`) só o nome conta; numa nova, também o primeiro artigo. */
export function lerCategoriaEscrita(
  e: CategoriaEscrita,
  categorias: readonly CategoriaDaOrganizacao[],
  categoriaId?: string,
): { pedido?: { categoria: string; artigo?: ArtigoDoRecheio }; erros: ErrosDaCategoria } {
  const erros: ErrosDaCategoria = errosDaCategoria(e, categorias, categoriaId);
  if (categoriaId) return semErros(erros) ? { pedido: { categoria: e.categoria }, erros } : { erros };
  const primeiro = lerArtigoEscrito(e.primeiro, { categoria: arrumado(e.categoria), artigos: [] });
  Object.assign(erros, primeiro.erros);
  return semErros(erros) && primeiro.pedido ? { pedido: { categoria: e.categoria, artigo: primeiro.pedido }, erros } : { erros };
}

/* --- Uma intervenção ----------------------------------------------------------------- */

/** Uma intervenção escrita: o nome, o valor, e se o valor é a mão de obra que
 *  se soma ao de um artigo — e, então, de que artigo. */
export type IntervencaoEscrita = { intervencao: string; valor: string; soma: boolean; somaAoValor: string };
export const INTERVENCAO_VAZIA: IntervencaoEscrita = { intervencao: "", valor: "", soma: false, somaAoValor: "" };

/** Uma intervenção guardada, escrita para editar. */
export const intervencaoEscrita = (i: Intervencao | null | undefined): IntervencaoEscrita => (i
  ? { intervencao: i.intervencao, valor: eurosParaEscrever(i.valor), soma: Boolean(i.somaAoValor), somaAoValor: i.somaAoValor ?? "" }
  : INTERVENCAO_VAZIA);

export type ErrosDaIntervencao = { intervencao?: string; valor?: string; somaAoValor?: string };

/** A intervenção escrita, lida contra as outras. A soma só conta quando se
 *  escolheu; sem ela, a intervenção tem um valor fixo, e o que estivesse
 *  escrito no artigo não vai. */
export function lerIntervencaoEscrita(
  e: IntervencaoEscrita,
  intervencoes: readonly IntervencaoDaOrganizacao[],
  intervencaoId?: string,
): { pedido?: Intervencao; erros: ErrosDaIntervencao } {
  const lido = lerValor(e.valor);
  const pedido: Intervencao = {
    intervencao: e.intervencao,
    valor: lido.valor ?? VALOR_QUE_SERVE,
    ...(e.soma ? { somaAoValor: e.somaAoValor } : {}),
  };
  const erros: ErrosDaIntervencao = errosDaIntervencao(pedido, intervencoes, intervencaoId);
  if (lido.erro) erros.valor = lido.erro;
  return semErros(erros) && lido.valor !== undefined ? { pedido, erros } : { erros };
}

/* --- Como o regulamento o escreve ----------------------------------------------------- */

const inteiroPT = new Intl.NumberFormat("pt-PT", { maximumFractionDigits: 0, useGrouping: "always" });
const decimalPT = new Intl.NumberFormat("pt-PT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" });

/** "25€", "1 200€", "12,50€": um valor como as tabelas do regulamento o
 *  escrevem. É o `eurosNoRegulamento` de `contratacao/regulamento.ts`, que vive
 *  num módulo pesado — traz os modelos inteiros — e por isso não se importa
 *  daqui; o script de verificação confere que os dois escrevem o mesmo. */
export function valorNoRegulamento(valor: number): string {
  const numero = Number.isInteger(valor) ? inteiroPT.format(valor) : decimalPT.format(valor);
  return `${numero.replace(/\s/g, " ")}€`;
}

/** "Valor da fechadura acrescido de 25€ de mão de obra": a linha que o
 *  regulamento escreve para uma intervenção cuja mão de obra se soma ao valor
 *  de um artigo, para o pop-up a mostrar enquanto se escreve. `null` enquanto
 *  o artigo ou o valor não servem. */
export function fraseDaSoma(e: Pick<IntervencaoEscrita, "valor" | "somaAoValor">): string | null {
  const valor = lerEuros(e.valor);
  if (valor === undefined || valor <= 0 || problemaDaSoma(e.somaAoValor)) return null;
  return `Valor ${somaArrumada(e.somaAoValor)} acrescido de ${valorNoRegulamento(valor)} de mão de obra`;
}

/* --- O que a secção mostra ------------------------------------------------------------ */

/** "6 categorias · 33 artigos". */
export const legendaDoRecheio = (r: Pick<BaseDoRecheio, "categorias">) =>
  `${contagem(r.categorias.length, "categoria", "categorias")} · ${
    contagem(r.categorias.reduce((n, c) => n + c.artigos.length, 0), "artigo", "artigos")}`;

/** "10 intervenções". */
export const legendaDoTarifario = (r: Pick<BaseDoRecheio, "intervencoes">) =>
  contagem(r.intervencoes.length, "intervenção", "intervenções");

/** O que se diz por baixo do nome de uma intervenção cuja mão de obra se soma
 *  ao valor de um artigo: "Mão de obra, somada ao valor da fechadura". `null`
 *  numa de valor fixo, que não precisa de explicação. */
export const legendaDaIntervencao = (i: Intervencao) =>
  (i.somaAoValor ? `Mão de obra, somada ao valor ${i.somaAoValor}` : null);

/* --- As frases do que se fez ----------------------------------------------------------- */

export const fraseDoArtigoAcrescentado = (categoria: CategoriaDaOrganizacao, artigo: ArtigoDaOrganizacao) =>
  `Artigo acrescentado a «${categoria.categoria}»: ${artigo.artigo}, a ${euros(artigo.valor)}.`;

export function fraseDoArtigoGuardado(antes: ArtigoDoRecheio, depois: ArtigoDoRecheio): string {
  const outroNome = antes.artigo !== depois.artigo;
  const outroValor = antes.valor !== depois.valor;
  if (outroNome && outroValor) return `«${antes.artigo}» passa a chamar-se «${depois.artigo}» e a valer ${euros(depois.valor)}.`;
  if (outroNome) return `«${antes.artigo}» passa a chamar-se «${depois.artigo}».`;
  if (outroValor) return `«${depois.artigo}» passa a valer ${euros(depois.valor)}, em vez de ${euros(antes.valor)}.`;
  return `«${depois.artigo}» ficou como estava.`;
}

export const fraseDoArtigoRetirado = (categoria: CategoriaDaOrganizacao, artigo: ArtigoDaOrganizacao) =>
  `Artigo retirado de «${categoria.categoria}»: ${artigo.artigo}.`;

export const fraseDaCategoriaAcrescentada = (c: CategoriaDaOrganizacao) =>
  `Categoria acrescentada ao recheio-tipo: ${c.categoria}, com ${c.artigos[0].artigo} a ${euros(c.artigos[0].valor)}.`;

export const fraseDaCategoriaGuardada = (antes: CategoriaDaOrganizacao, depois: CategoriaDaOrganizacao) =>
  (antes.categoria === depois.categoria
    ? `A categoria «${depois.categoria}» ficou como estava.`
    : `A categoria «${antes.categoria}» passa a chamar-se «${depois.categoria}».`);

export const fraseDaCategoriaRetirada = (c: CategoriaDaOrganizacao) =>
  `Categoria retirada do recheio-tipo: ${c.categoria}, com ${contagem(c.artigos.length, "artigo", "artigos")}.`;

/** O que se pergunta antes de retirar uma categoria. */
export const fraseDeRetirarACategoria = (c: CategoriaDaOrganizacao) =>
  `«${c.categoria}» sai do recheio-tipo com ${c.artigos.length === 1 ? "o artigo que tem" : `os ${c.artigos.length} artigos`}, `
  + "e deixa de aparecer no regulamento de todas as casas.";

/** O valor de uma intervenção numa frase: "60,00 €", ou "25,00 € de mão de
 *  obra, somados ao valor da fechadura". */
const valorDaIntervencao = (i: Intervencao) =>
  (i.somaAoValor ? `${euros(i.valor)} de mão de obra, somados ao valor ${i.somaAoValor}` : euros(i.valor));

export const fraseDaIntervencaoAcrescentada = (i: Intervencao) =>
  `Intervenção acrescentada ao tarifário: ${i.intervencao}, ${valorDaIntervencao(i)}.`;

export function fraseDaIntervencaoGuardada(antes: Intervencao, depois: Intervencao): string {
  const outroNome = antes.intervencao !== depois.intervencao;
  const outroValor = antes.valor !== depois.valor || (antes.somaAoValor ?? "") !== (depois.somaAoValor ?? "");
  const nome = outroNome ? `«${antes.intervencao}» passa a chamar-se «${depois.intervencao}»` : `«${depois.intervencao}»`;
  if (outroValor) return `${nome}${outroNome ? " e a custar" : " passa a custar"} ${valorDaIntervencao(depois)}.`;
  return outroNome ? `${nome}.` : `${nome} ficou como estava.`;
}

export const fraseDaIntervencaoRetirada = (i: Intervencao) => `Intervenção retirada do tarifário: ${i.intervencao}.`;

/** O que volta, numa frase, para a confirmação de "Voltar aos valores do
 *  Regulamento": só as partes que se mudaram. */
export function fraseDoQueVolta(emUso: RecheioDaOrganizacao, doRegulamento: BaseDoRecheio): string {
  const artigos = doRegulamento.categorias.reduce((n, c) => n + c.artigos.length, 0);
  const doRecheio = `${contagem(doRegulamento.categorias.length, "categoria", "categorias")} com ${
    contagem(artigos, "artigo", "artigos")}`;
  const doTarifario = legendaDoTarifario(doRegulamento);
  const { recheio, tarifario } = emUso.mudado;
  const oQue = recheio && tarifario ? `O recheio-tipo e o tarifário voltam aos do Regulamento Interno da Hooses: ${doRecheio}, e ${doTarifario}`
    : recheio ? `O recheio-tipo volta ao do Regulamento Interno da Hooses: ${doRecheio}`
      : `O tarifário volta ao do Regulamento Interno da Hooses: ${doTarifario}`;
  return `${oQue}, com os valores de lá. O que se mudou aqui perde-se.`;
}

/** O que se fez ao voltar aos valores do Regulamento. */
export function fraseDaVolta(antes: RecheioDaOrganizacao["mudado"]): string {
  if (antes.recheio && antes.tarifario) return "O recheio-tipo e o tarifário voltaram aos valores do Regulamento Interno.";
  return antes.recheio
    ? "O recheio-tipo voltou aos valores do Regulamento Interno."
    : "O tarifário voltou aos valores do Regulamento Interno.";
}
