import type { ArtigoDoRecheio, CategoriaDoRecheio, DadosDaOrganizacao, Intervencao } from "../dados/seed";
import { ALFABETO_DAS_LIGACOES } from "../dados/seed";

/** O recheio-tipo e o tarifário das intervenções da organização: as regras, em
 *  funções puras, como as das casas (`casas/operacoes.ts`) e as da contratação
 *  (`contratacao/rascunhos.ts`). A loja (`loja.ts`) só lhes dá o estado e
 *  guarda o que devolvem.
 *
 *  Decidido com o Bruno (caderno `2026-10-07-regulamento-da-casa.md`, decisão
 *  4, e caderno `2026-10-11-modelos-e-importar-contrato.md`, "O que muda a 12
 *  de outubro de 2026"): o recheio-tipo (11.2 do regulamento de quarto, 8.2 do
 *  de casa inteira) e o tarifário (11.4 e 8.4) são **da organização, e não de
 *  cada casa** — o 11.2 di-lo "comum às casas em que este Regulamento seja
 *  adotado" —, e editam-se nas Definições. O regulamento de todas as casas e o
 *  anexo dos contratos gerados a seguir passam a escrevê-los.
 *
 *  **Uma camada por cima do seed**, como a loja das casas: sem nada guardado
 *  valem os da `gestao` do seed, que são os do Regulamento Interno da Hooses
 *  tal e qual. O que se guarda é a lista inteira de cada uma das duas partes,
 *  e não as diferenças: são poucas dezenas de linhas, e a lista guardada é a
 *  que o regulamento escreve, pela ordem dela, sem contas de junção pelo meio.
 *  Uma parte que se edite até ficar igual à do seed deixa de se guardar.
 *
 *  **Cada linha tem um id**, que o seed não tem: o pop-up que muda o terceiro
 *  artigo de uma categoria tem de mudar esse artigo, e não o que estiver em
 *  terceiro lugar depois de outro separador ter retirado o primeiro. Os do seed
 *  saem da posição (`r2`, `a2.3`, `t9`) e não mudam; os novos são ao acaso. O
 *  regulamento não os vê (`dadosDaOrganizacao`). */

/* --- Os tipos ------------------------------------------------------------------ */

/** Um artigo do recheio-tipo, com o id da loja. */
export type ArtigoDaOrganizacao = ArtigoDoRecheio & { id: string };

/** Uma categoria do recheio-tipo, com os artigos pela ordem do regulamento. */
export type CategoriaDaOrganizacao = { id: string; categoria: string; artigos: ArtigoDaOrganizacao[] };

/** Uma intervenção do tarifário, com o id da loja. `somaAoValor`, quando o há,
 *  diz que `valor` é a mão de obra, e de que artigo é o valor a que se soma
 *  ("da fechadura"), como no seed (`Intervencao`). */
export type IntervencaoDaOrganizacao = Intervencao & { id: string };

/** O que se guarda neste browser: cada parte que se mudou, inteira. Uma parte
 *  ausente é a do seed. */
export type EstadoDaOrganizacao = {
  recheio?: CategoriaDaOrganizacao[];
  tarifario?: IntervencaoDaOrganizacao[];
};

export const ESTADO_VAZIO_DA_ORGANIZACAO: EstadoDaOrganizacao = {};

/** As duas partes como o seed as tem, já com os ids: a base por baixo da
 *  camada, e o que "Voltar aos valores do Regulamento" repõe. */
export type BaseDoRecheio = {
  categorias: CategoriaDaOrganizacao[];
  intervencoes: IntervencaoDaOrganizacao[];
};

/** O recheio-tipo e o tarifário em uso, com os ids, para a secção das
 *  Definições: a base com o que se mudou neste browser por cima. */
export type RecheioDaOrganizacao = BaseDoRecheio & {
  /** Se cada parte escreve outra coisa que não a do Regulamento Interno da
   *  Hooses. Conta-se pelo que o regulamento escreve, e não pelos ids: uma
   *  linha retirada e acrescentada outra vez igual não é uma mudança. */
  mudado: { recheio: boolean; tarifario: boolean };
};

/** O que uma operação devolve: o estado seguinte e o que se fez, ou a razão por
 *  que não se fez. Recusada, não muda nada. */
export type PassoDaOrganizacao<T = object> = ({ ok: true; estado: EstadoDaOrganizacao } & T) | RecusaDaOrganizacao;
export type RecusaDaOrganizacao = { ok: false; razao: string };

const recusa = (razao: string): RecusaDaOrganizacao => ({ ok: false, razao });

/* --- A base ---------------------------------------------------------------------- */

/** O seed com os ids da posição: a categoria `r<n>`, o artigo `a<n>.<m>` e a
 *  intervenção `t<n>`, todos a contar de 1, como as marcas numeradas do
 *  regulamento (`VALOR_DO_ARTIGO@3.5`). */
export function baseDoRecheio(o: Pick<DadosDaOrganizacao, "recheio" | "tarifario">): BaseDoRecheio {
  return {
    categorias: o.recheio.map((c, i) => ({
      id: `r${i + 1}`,
      categoria: c.categoria,
      artigos: c.artigos.map((a, j) => ({ id: `a${i + 1}.${j + 1}`, artigo: a.artigo, valor: a.valor })),
    })),
    intervencoes: o.tarifario.map((t, i) => ({ id: `t${i + 1}`, ...semId(t) })),
  };
}

/* --- Sem os ids: o que o regulamento lê ------------------------------------------ */

/* Os campos pela ordem do seed, e só os que há: um objeto escrito sempre na
   mesma ordem compara-se pelo texto, e o regulamento de uma casa sem mudanças
   fica igual, letra por letra, ao de antes desta loja. */
function semId(i: Intervencao): Intervencao {
  return { intervencao: i.intervencao, valor: i.valor, ...(i.somaAoValor ? { somaAoValor: i.somaAoValor } : {}) };
}
const recheioSemIds = (categorias: readonly CategoriaDaOrganizacao[]): CategoriaDoRecheio[] =>
  categorias.map((c) => ({ categoria: c.categoria, artigos: c.artigos.map((a) => ({ artigo: a.artigo, valor: a.valor })) }));
const tarifarioSemIds = (intervencoes: readonly IntervencaoDaOrganizacao[]): Intervencao[] => intervencoes.map(semId);

const mesmoTexto = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** O recheio-tipo e o tarifário em uso, com os ids. */
export function recheioEmUso(estado: EstadoDaOrganizacao, base: BaseDoRecheio): RecheioDaOrganizacao {
  const categorias = estado.recheio ?? base.categorias;
  const intervencoes = estado.tarifario ?? base.intervencoes;
  return {
    categorias,
    intervencoes,
    mudado: {
      recheio: !mesmoTexto(recheioSemIds(categorias), recheioSemIds(base.categorias)),
      tarifario: !mesmoTexto(tarifarioSemIds(intervencoes), tarifarioSemIds(base.intervencoes)),
    },
  };
}

/** O que o regulamento lê da organização (`DadosDaOrganizacao`): a marca de
 *  quem a dá, e o recheio-tipo e o tarifário em uso, sem os ids. **Uma parte
 *  que não se mudou é a mesma lista** que a base trazia, e não uma cópia: sem
 *  nada guardado, o regulamento é o de antes, objeto a objeto. */
export function dadosDaOrganizacao(estado: EstadoDaOrganizacao, base: DadosDaOrganizacao): DadosDaOrganizacao {
  return {
    marca: base.marca,
    recheio: estado.recheio ? recheioSemIds(estado.recheio) : base.recheio,
    tarifario: estado.tarifario ? tarifarioSemIds(estado.tarifario) : base.tarifario,
  };
}

/** Se o recheio-tipo ou o tarifário que uma fonte do regulamento escreve não
 *  são os de `base` — os do seed, que são o que a ligação do regulamento mostra
 *  noutro aparelho. Pelo conteúdo, como `mudado`. */
export const organizacaoMudada = (
  o: Pick<DadosDaOrganizacao, "recheio" | "tarifario">,
  base: Pick<DadosDaOrganizacao, "recheio" | "tarifario">,
) => !mesmoTexto(o.recheio.map(semIdsDaCategoria), base.recheio.map(semIdsDaCategoria))
  || !mesmoTexto(o.tarifario.map(semId), base.tarifario.map(semId));
function semIdsDaCategoria(c: CategoriaDoRecheio): CategoriaDoRecheio {
  return { categoria: c.categoria, artigos: c.artigos.map((a) => ({ artigo: a.artigo, valor: a.valor })) };
}

/* --- As regras de cada campo -------------------------------------------------------
   Os nomes são linhas de uma tabela do regulamento, e os valores dinheiro: o
   que se pede é o que o regulamento sabe escrever sem falta — um nome com
   letras, um valor acima de zero — e o que evita uma tabela com duas linhas
   iguais, que no dia da vistoria ninguém saberia qual vale. */

/** O nome mais comprido de uma linha: cabe na coluna da tabela do regulamento
 *  em três linhas, no máximo. */
export const MAXIMO_DO_NOME = 120;

/** O maior valor, em euros. Um artigo do recheio de um quarto, ou uma
 *  intervenção, acima disto é um zero a mais. */
export const MAXIMO_DO_VALOR = 99_999.99;

/** O artigo a que se soma a mão de obra, "da fechadura": é meia frase, e não
 *  uma linha. */
export const MAXIMO_DA_SOMA = 80;

/** Os espaços a mais fora, e um só entre as palavras: é como o nome entra na
 *  tabela. */
export const arrumado = (texto: string) => texto.replace(/\s+/g, " ").trim();

/* A mesma palavra com outra caixa ou sem acento é o mesmo nome: «Almofada» e
   «almofada» são a mesma linha. */
const chaveDoNome = (nome: string) =>
  arrumado(nome).toLocaleLowerCase("pt-PT").normalize("NFD").replace(/\p{M}/gu, "");

type QueNome = "categoria" | "artigo" | "intervencao";
const ESCREVA: Record<QueNome, string> = {
  categoria: "Escreva o nome da categoria.",
  artigo: "Escreva o nome do artigo.",
  intervencao: "Escreva o nome da intervenção.",
};

function problemaDoNome(nome: string, que: QueNome): string | null {
  const limpo = arrumado(nome);
  if (!limpo) return ESCREVA[que];
  if (!/\p{L}/u.test(limpo)) return "O nome tem de ter letras.";
  if (limpo.length > MAXIMO_DO_NOME) return `No máximo ${MAXIMO_DO_NOME} caracteres: é uma linha de uma tabela do regulamento.`;
  return null;
}

/** O que está mal num valor em euros, já lido como número. */
export function problemaDoValor(valor: number): string | null {
  if (!Number.isFinite(valor)) return "Escreva o valor em euros: «120» ou «120,50».";
  if (valor <= 0) return "O valor tem de ser maior do que zero.";
  if (valor > MAXIMO_DO_VALOR) return "No máximo 99 999,99 €.";
  /* Com folga: 0,29 em vírgula flutuante vezes cem dá 28,999…, e é 29 cêntimos. */
  if (Math.abs(Math.round(valor * 100) - valor * 100) > 1e-6) return "Até aos cêntimos: duas casas decimais, no máximo.";
  return null;
}

/* «da fechadura», «do cofre», «das chaves», «dos estores», «de cada chave»: o
   artigo definido com que o nome entra na frase do regulamento ("Valor da
   fechadura acrescido de…"), que o "da" e o "do" não se adivinham. */
const COM_O_ARTIGO = /^d(?:[ao]s?|e)\s+\p{L}/iu;

/** O que está mal no artigo a que se soma a mão de obra. */
export function problemaDaSoma(somaAoValor: string): string | null {
  const limpo = arrumado(somaAoValor);
  if (!limpo) return "Escreva de que artigo é o valor a que a mão de obra se soma: «da fechadura».";
  if (!COM_O_ARTIGO.test(limpo)) return "Comece pelo «da» ou pelo «do» com que entra na frase: «da fechadura».";
  if (limpo.length > MAXIMO_DA_SOMA) return `No máximo ${MAXIMO_DA_SOMA} caracteres: é meia frase do regulamento.`;
  return null;
}

/** «Da fechadura» escrito como entra a meio da frase, com o artigo em
 *  minúscula. */
export const somaArrumada = (somaAoValor: string) => {
  const limpo = arrumado(somaAoValor);
  return limpo.charAt(0).toLocaleLowerCase("pt-PT") + limpo.slice(1);
};

/** Os erros de uma categoria, campo a campo: o nome, e já haver outra com ele. */
export function errosDaCategoria(
  pedido: { categoria: string },
  categorias: readonly CategoriaDaOrganizacao[],
  categoriaId?: string,
): { categoria?: string } {
  const problema = problemaDoNome(pedido.categoria, "categoria");
  if (problema) return { categoria: problema };
  const chave = chaveDoNome(pedido.categoria);
  const outra = categorias.find((c) => c.id !== categoriaId && chaveDoNome(c.categoria) === chave);
  return outra ? { categoria: `Já há uma categoria «${outra.categoria}» no recheio-tipo.` } : {};
}

/** Os erros de um artigo dentro da sua categoria, campo a campo. */
export function errosDoArtigo(
  pedido: ArtigoDoRecheio,
  categoria: Pick<CategoriaDaOrganizacao, "categoria" | "artigos">,
  artigoId?: string,
): { artigo?: string; valor?: string } {
  const erros: { artigo?: string; valor?: string } = {};
  const problema = problemaDoNome(pedido.artigo, "artigo");
  if (problema) erros.artigo = problema;
  else {
    const chave = chaveDoNome(pedido.artigo);
    const outro = categoria.artigos.find((a) => a.id !== artigoId && chaveDoNome(a.artigo) === chave);
    if (outro) erros.artigo = `Já há um artigo «${outro.artigo}» em «${categoria.categoria}».`;
  }
  const doValor = problemaDoValor(pedido.valor);
  if (doValor) erros.valor = doValor;
  return erros;
}

/** Os erros de uma intervenção, campo a campo. A soma só se confere quando a
 *  há. */
export function errosDaIntervencao(
  pedido: Intervencao,
  intervencoes: readonly IntervencaoDaOrganizacao[],
  intervencaoId?: string,
): { intervencao?: string; valor?: string; somaAoValor?: string } {
  const erros: { intervencao?: string; valor?: string; somaAoValor?: string } = {};
  const problema = problemaDoNome(pedido.intervencao, "intervencao");
  if (problema) erros.intervencao = problema;
  else {
    const chave = chaveDoNome(pedido.intervencao);
    const outra = intervencoes.find((i) => i.id !== intervencaoId && chaveDoNome(i.intervencao) === chave);
    if (outra) erros.intervencao = `Já há a intervenção «${outra.intervencao}» no tarifário.`;
  }
  const doValor = problemaDoValor(pedido.valor);
  if (doValor) erros.valor = doValor;
  if (pedido.somaAoValor !== undefined) {
    const daSoma = problemaDaSoma(pedido.somaAoValor);
    if (daSoma) erros.somaAoValor = daSoma;
  }
  return erros;
}

const primeiro = (erros: Record<string, string | undefined>) => Object.values(erros).find(Boolean);

/* --- O que trava retirar ------------------------------------------------------------
   Uma lista vazia não deixa a tabela do regulamento sem linhas: deixa a falta
   escrita no lugar dela, e a falta trava o envio de todos os contratos para
   assinatura (`faltasDoContratoComOAnexo`). Por isso nenhuma das três fica
   vazia — e para tirar uma categoria inteira há "Retirar categoria". */

/** Porque não se retira esta categoria, ou `null` quando se pode. */
export function porQueNaoSeRetiraACategoria(r: BaseDoRecheio, categoriaId: string): string | null {
  if (!r.categorias.some((c) => c.id === categoriaId)) return JA_NAO_ESTA.categoria;
  return r.categorias.length <= 1
    ? "O recheio-tipo fica com pelo menos uma categoria: sem nenhuma, o regulamento escreve a falta no lugar da "
      + "tabela, e nenhum contrato segue para assinatura."
    : null;
}

/** Porque não se retira este artigo, ou `null` quando se pode. */
export function porQueNaoSeRetiraOArtigo(r: BaseDoRecheio, artigoId: string): string | null {
  const categoria = r.categorias.find((c) => c.artigos.some((a) => a.id === artigoId));
  if (!categoria) return JA_NAO_ESTA.artigo;
  return categoria.artigos.length <= 1
    ? `É o único artigo de «${categoria.categoria}», e uma categoria não fica vazia: o regulamento escreveria a falta `
      + "no lugar da tabela dela. Para a tirar, retire a categoria."
    : null;
}

/** Porque não se retira esta intervenção, ou `null` quando se pode. */
export function porQueNaoSeRetiraAIntervencao(r: BaseDoRecheio, intervencaoId: string): string | null {
  if (!r.intervencoes.some((i) => i.id === intervencaoId)) return JA_NAO_ESTA.intervencao;
  return r.intervencoes.length <= 1
    ? "O tarifário fica com pelo menos uma intervenção: sem nenhuma, o regulamento escreve a falta no lugar da "
      + "tabela, e nenhum contrato segue para assinatura."
    : null;
}

/* Outro separador pode ter retirado a linha enquanto o pop-up dela estava
   aberto aqui. */
const JA_NAO_ESTA = {
  categoria: "Esta categoria já não está no recheio-tipo: foi retirada entretanto, talvez noutro separador.",
  artigo: "Este artigo já não está no recheio-tipo: foi retirado entretanto, talvez noutro separador.",
  intervencao: "Esta intervenção já não está no tarifário: foi retirada entretanto, talvez noutro separador.",
} as const;

/* --- Os ids ------------------------------------------------------------------------- */

function aoAcaso(tamanho: number): string {
  const bytes = new Uint8Array(tamanho);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
  else for (let i = 0; i < tamanho; i++) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (b) => ALFABETO_DAS_LIGACOES[b % ALFABETO_DAS_LIGACOES.length]).join("");
}

/* Ao acaso e não em sequência, como os da contratação: dois separadores a
   acrescentar ao mesmo tempo, cada um a contar da sua memória, davam o mesmo
   id. O prefixo diz de que lista é. */
function novoId(prefixo: "r" | "a" | "t", usados: ReadonlySet<string>): string {
  for (;;) {
    const id = `${prefixo}-${aoAcaso(8)}`;
    if (!usados.has(id)) return id;
  }
}
const idsDoRecheio = (categorias: readonly CategoriaDaOrganizacao[]) =>
  new Set(categorias.flatMap((c) => [c.id, ...c.artigos.map((a) => a.id)]));

/* --- As operações ----------------------------------------------------------------- */

/* O estado com uma parte nova. Igual à base, com os mesmos ids, deixa de se
   guardar: fica o seed, e um seed que mude um dia chega a este browser. */
function comORecheio(atual: EstadoDaOrganizacao, base: BaseDoRecheio, recheio: CategoriaDaOrganizacao[]): EstadoDaOrganizacao {
  const { recheio: _antes, ...resto } = atual;
  return mesmoTexto(recheio, base.categorias) ? resto : { ...resto, recheio };
}
function comOTarifario(atual: EstadoDaOrganizacao, base: BaseDoRecheio, tarifario: IntervencaoDaOrganizacao[]): EstadoDaOrganizacao {
  const { tarifario: _antes, ...resto } = atual;
  return mesmoTexto(tarifario, base.intervencoes) ? resto : { ...resto, tarifario };
}

const artigoArrumado = (pedido: ArtigoDoRecheio): ArtigoDoRecheio => ({ artigo: arrumado(pedido.artigo), valor: pedido.valor });
const intervencaoArrumada = (pedido: Intervencao): Intervencao => ({
  intervencao: arrumado(pedido.intervencao),
  valor: pedido.valor,
  ...(pedido.somaAoValor !== undefined ? { somaAoValor: somaArrumada(pedido.somaAoValor) } : {}),
});

/** As operações do recheio-tipo e do tarifário. Cada uma recebe o estado
 *  guardado e a base, e devolve o estado seguinte com o que fez — ou a razão
 *  por que não o fez, que é a do primeiro campo que não serve, com as mesmas
 *  palavras que o pop-up mostra junto a ele. */
export const operacoesDaOrganizacao = {
  /** Uma categoria nova, no fim, com o primeiro artigo: uma categoria vazia
   *  deixava a falta no regulamento. */
  acrescentarCategoria(
    atual: EstadoDaOrganizacao,
    base: BaseDoRecheio,
    pedido: { categoria: string; artigo: ArtigoDoRecheio },
  ): PassoDaOrganizacao<{ categoria: CategoriaDaOrganizacao }> {
    const { categorias } = recheioEmUso(atual, base);
    const razao = primeiro(errosDaCategoria(pedido, categorias))
      ?? primeiro(errosDoArtigo(pedido.artigo, { categoria: arrumado(pedido.categoria), artigos: [] }));
    if (razao) return recusa(razao);
    const usados = idsDoRecheio(categorias);
    const categoria: CategoriaDaOrganizacao = {
      id: novoId("r", usados),
      categoria: arrumado(pedido.categoria),
      artigos: [{ id: novoId("a", usados), ...artigoArrumado(pedido.artigo) }],
    };
    return { ok: true, estado: comORecheio(atual, base, [...categorias, categoria]), categoria };
  },

  /** O nome de uma categoria. */
  editarCategoria(
    atual: EstadoDaOrganizacao,
    base: BaseDoRecheio,
    categoriaId: string,
    pedido: { categoria: string },
  ): PassoDaOrganizacao<{ categoria: CategoriaDaOrganizacao; antes: CategoriaDaOrganizacao }> {
    const { categorias } = recheioEmUso(atual, base);
    const antes = categorias.find((c) => c.id === categoriaId);
    if (!antes) return recusa(JA_NAO_ESTA.categoria);
    const razao = primeiro(errosDaCategoria(pedido, categorias, categoriaId));
    if (razao) return recusa(razao);
    const categoria = { ...antes, categoria: arrumado(pedido.categoria) };
    return {
      ok: true,
      estado: comORecheio(atual, base, categorias.map((c) => (c.id === categoriaId ? categoria : c))),
      categoria,
      antes,
    };
  },

  /** Uma categoria inteira, com os artigos dela — nunca a última. */
  retirarCategoria(
    atual: EstadoDaOrganizacao,
    base: BaseDoRecheio,
    categoriaId: string,
  ): PassoDaOrganizacao<{ categoria: CategoriaDaOrganizacao }> {
    const emUso = recheioEmUso(atual, base);
    const razao = porQueNaoSeRetiraACategoria(emUso, categoriaId);
    if (razao) return recusa(razao);
    const categoria = emUso.categorias.find((c) => c.id === categoriaId)!;
    return {
      ok: true,
      estado: comORecheio(atual, base, emUso.categorias.filter((c) => c.id !== categoriaId)),
      categoria,
    };
  },

  /** Um artigo novo, no fim da sua categoria. */
  acrescentarArtigo(
    atual: EstadoDaOrganizacao,
    base: BaseDoRecheio,
    categoriaId: string,
    pedido: ArtigoDoRecheio,
  ): PassoDaOrganizacao<{ categoria: CategoriaDaOrganizacao; artigo: ArtigoDaOrganizacao }> {
    const { categorias } = recheioEmUso(atual, base);
    const naCategoria = categorias.find((c) => c.id === categoriaId);
    if (!naCategoria) return recusa(JA_NAO_ESTA.categoria);
    const razao = primeiro(errosDoArtigo(pedido, naCategoria));
    if (razao) return recusa(razao);
    const artigo: ArtigoDaOrganizacao = { id: novoId("a", idsDoRecheio(categorias)), ...artigoArrumado(pedido) };
    const categoria = { ...naCategoria, artigos: [...naCategoria.artigos, artigo] };
    return {
      ok: true,
      estado: comORecheio(atual, base, categorias.map((c) => (c.id === categoriaId ? categoria : c))),
      categoria,
      artigo,
    };
  },

  /** O nome e o valor de um artigo, no lugar dele. */
  editarArtigo(
    atual: EstadoDaOrganizacao,
    base: BaseDoRecheio,
    artigoId: string,
    pedido: ArtigoDoRecheio,
  ): PassoDaOrganizacao<{ categoria: CategoriaDaOrganizacao; artigo: ArtigoDaOrganizacao; antes: ArtigoDaOrganizacao }> {
    const { categorias } = recheioEmUso(atual, base);
    const naCategoria = categorias.find((c) => c.artigos.some((a) => a.id === artigoId));
    if (!naCategoria) return recusa(JA_NAO_ESTA.artigo);
    const razao = primeiro(errosDoArtigo(pedido, naCategoria, artigoId));
    if (razao) return recusa(razao);
    const antes = naCategoria.artigos.find((a) => a.id === artigoId)!;
    const artigo = { id: artigoId, ...artigoArrumado(pedido) };
    const categoria = { ...naCategoria, artigos: naCategoria.artigos.map((a) => (a.id === artigoId ? artigo : a)) };
    return {
      ok: true,
      estado: comORecheio(atual, base, categorias.map((c) => (c.id === categoria.id ? categoria : c))),
      categoria,
      artigo,
      antes,
    };
  },

  /** Um artigo — nunca o último da sua categoria. */
  retirarArtigo(
    atual: EstadoDaOrganizacao,
    base: BaseDoRecheio,
    artigoId: string,
  ): PassoDaOrganizacao<{ categoria: CategoriaDaOrganizacao; artigo: ArtigoDaOrganizacao }> {
    const emUso = recheioEmUso(atual, base);
    const razao = porQueNaoSeRetiraOArtigo(emUso, artigoId);
    if (razao) return recusa(razao);
    const naCategoria = emUso.categorias.find((c) => c.artigos.some((a) => a.id === artigoId))!;
    const artigo = naCategoria.artigos.find((a) => a.id === artigoId)!;
    const categoria = { ...naCategoria, artigos: naCategoria.artigos.filter((a) => a.id !== artigoId) };
    return {
      ok: true,
      estado: comORecheio(atual, base, emUso.categorias.map((c) => (c.id === categoria.id ? categoria : c))),
      categoria,
      artigo,
    };
  },

  /** Uma intervenção nova, no fim do tarifário. */
  acrescentarIntervencao(
    atual: EstadoDaOrganizacao,
    base: BaseDoRecheio,
    pedido: Intervencao,
  ): PassoDaOrganizacao<{ intervencao: IntervencaoDaOrganizacao }> {
    const { intervencoes } = recheioEmUso(atual, base);
    const razao = primeiro(errosDaIntervencao(pedido, intervencoes));
    if (razao) return recusa(razao);
    const intervencao = { id: novoId("t", new Set(intervencoes.map((i) => i.id))), ...intervencaoArrumada(pedido) };
    return { ok: true, estado: comOTarifario(atual, base, [...intervencoes, intervencao]), intervencao };
  },

  /** O nome, o valor e a soma de uma intervenção, no lugar dela. Sem
   *  `somaAoValor` no pedido, a intervenção passa a ter um valor fixo. */
  editarIntervencao(
    atual: EstadoDaOrganizacao,
    base: BaseDoRecheio,
    intervencaoId: string,
    pedido: Intervencao,
  ): PassoDaOrganizacao<{ intervencao: IntervencaoDaOrganizacao; antes: IntervencaoDaOrganizacao }> {
    const { intervencoes } = recheioEmUso(atual, base);
    const antes = intervencoes.find((i) => i.id === intervencaoId);
    if (!antes) return recusa(JA_NAO_ESTA.intervencao);
    const razao = primeiro(errosDaIntervencao(pedido, intervencoes, intervencaoId));
    if (razao) return recusa(razao);
    const intervencao = { id: intervencaoId, ...intervencaoArrumada(pedido) };
    return {
      ok: true,
      estado: comOTarifario(atual, base, intervencoes.map((i) => (i.id === intervencaoId ? intervencao : i))),
      intervencao,
      antes,
    };
  },

  /** Uma intervenção — nunca a última. */
  retirarIntervencao(
    atual: EstadoDaOrganizacao,
    base: BaseDoRecheio,
    intervencaoId: string,
  ): PassoDaOrganizacao<{ intervencao: IntervencaoDaOrganizacao }> {
    const emUso = recheioEmUso(atual, base);
    const razao = porQueNaoSeRetiraAIntervencao(emUso, intervencaoId);
    if (razao) return recusa(razao);
    const intervencao = emUso.intervencoes.find((i) => i.id === intervencaoId)!;
    return {
      ok: true,
      estado: comOTarifario(atual, base, emUso.intervencoes.filter((i) => i.id !== intervencaoId)),
      intervencao,
    };
  },

  /** O recheio-tipo e o tarifário do Regulamento Interno, os dois, ou só a
   *  parte pedida: deixa de se guardar o que se tinha mudado. */
  voltarAosValoresDoRegulamento(
    atual: EstadoDaOrganizacao,
    parte?: "recheio" | "tarifario",
  ): PassoDaOrganizacao {
    if (!parte) return { ok: true, estado: ESTADO_VAZIO_DA_ORGANIZACAO };
    const { [parte]: _sai, ...resto } = atual;
    return { ok: true, estado: resto };
  },
};

/* --- O que se guarda, e como se lê --------------------------------------------------- */

const VERSAO_GUARDADA = 1;

/** O que se escreve no `localStorage`. */
export const paraGuardarAOrganizacao = (estado: EstadoDaOrganizacao) =>
  JSON.stringify({ versao: VERSAO_GUARDADA, ...estado });

/** O estado de uma linha da tabela `recheios` (as duas colunas, cada uma vazia
 *  quando é a do Regulamento), lido com a mesma desconfiança. */
export const estadoDaLinha = (recheio: unknown, tarifario: unknown): EstadoDaOrganizacao =>
  lerEstadoDaOrganizacao({ versao: VERSAO_GUARDADA, recheio: recheio ?? undefined, tarifario: tarifario ?? undefined });

const eObjeto = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const nomeValido = (x: unknown): x is string => typeof x === "string" && problemaDoNome(x, "artigo") === null;
const valorValido = (x: unknown): x is number => typeof x === "number" && problemaDoValor(x) === null;
const idValido = (x: unknown, usados: Set<string>): x is string =>
  typeof x === "string" && x.length > 0 && x.length <= 40 && !usados.has(x) && Boolean(usados.add(x));

/** O que está guardado, lido com desconfiança, como as outras lojas: o
 *  `localStorage` é de quem usa o browser, e uma linha que não se perceba fica
 *  de fora em vez de chegar ao regulamento. Uma categoria sem nenhum artigo
 *  que se perceba sai com eles; uma parte que fique vazia é a do seed. Uma
 *  versão que não se conheça dá o estado vazio. */
export function lerEstadoDaOrganizacao(guardado: unknown): EstadoDaOrganizacao {
  if (!eObjeto(guardado) || guardado.versao !== VERSAO_GUARDADA) return ESTADO_VAZIO_DA_ORGANIZACAO;
  const estado: EstadoDaOrganizacao = {};

  if (Array.isArray(guardado.recheio)) {
    const usados = new Set<string>();
    const recheio: CategoriaDaOrganizacao[] = [];
    for (const c of guardado.recheio) {
      if (!eObjeto(c) || !nomeValido(c.categoria) || !Array.isArray(c.artigos) || !idValido(c.id, usados)) continue;
      const artigos = c.artigos.flatMap((a): ArtigoDaOrganizacao[] => (
        eObjeto(a) && nomeValido(a.artigo) && valorValido(a.valor) && idValido(a.id, usados)
          ? [{ id: a.id, artigo: arrumado(a.artigo), valor: a.valor }]
          : []));
      if (artigos.length > 0) recheio.push({ id: c.id, categoria: arrumado(c.categoria), artigos });
    }
    if (recheio.length > 0) estado.recheio = recheio;
  }

  if (Array.isArray(guardado.tarifario)) {
    const usados = new Set<string>();
    const tarifario = guardado.tarifario.flatMap((i): IntervencaoDaOrganizacao[] => {
      if (!eObjeto(i) || !nomeValido(i.intervencao) || !valorValido(i.valor) || !idValido(i.id, usados)) return [];
      const soma = typeof i.somaAoValor === "string" && problemaDaSoma(i.somaAoValor) === null
        ? { somaAoValor: somaArrumada(i.somaAoValor) }
        : {};
      return [{ id: i.id, intervencao: arrumado(i.intervencao), valor: i.valor, ...soma }];
    });
    if (tarifario.length > 0) estado.tarifario = tarifario;
  }

  return estado;
}
