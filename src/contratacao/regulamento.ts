/** O Regulamento Interno de cada casa: o modelo da organização preenchido com
 *  os dados da casa e da organização.
 *
 *  Decidido com o Bruno a 7 e a 11 de outubro de 2026 (caderno
 *  `docs/cadernos/2026-10-07-regulamento-da-casa.md`): o regulamento vai
 *  **dentro do PDF de todos os contratos**, como anexo, e tem **um endereço
 *  próprio por casa**, que abre o mesmo PDF sem o contrato. Dois modelos, os
 *  dois em `template_regulation/` e com as notas ao lado (`Notas do modelo.md`):
 *  o de quarto, que é o Regulamento Interno de sempre com marcas no que muda de
 *  casa para casa, e o de casa inteira, mais curto, sem o que é partilhado.
 *
 *  **O caminho é o do contrato** (`documento.ts`), pela mesma razão — nada do
 *  que vem dos dados é lido como Markdown:
 *  1. **escolher o modelo** pelo regime da casa (`modeloDoRegulamento`): o da
 *     organização, se ela tiver posto o seu nesse lugar nas Definições
 *     (`modelos/loja.ts`, desde 12 de outubro de 2026), ou o da Hooses;
 *  2. **preparar o texto**: as repetições (`{{#CADA_…}}`), que são estrutura e
 *     se fazem no Markdown antes de o ler, cada cópia com as suas marcas
 *     numeradas (`NOME_DA_ZONA@2`, `VALOR_DO_ARTIGO@3.5`);
 *  3. **ler o Markdown**, tabelas incluídas (`markdown.ts`);
 *  4. **arrumar e preencher** com o `arrumar` do contrato, que dá a cada bloco o
 *     seu papel, e as marcas daqui (`MARCAS_DO_REGULAMENTO`);
 *  5. **pôr a ficha da casa** no parágrafo da marca `{{FICHA_DA_CASA}}`: blocos
 *     montados a partir dos dados, e nunca Markdown.
 *
 *  **Nenhuma marca fica por preencher**, como no contrato: a que não tem dado
 *  sai como `falta`, com a frase do que falta no sítio dela, e entra nas
 *  `faltas`. A árvore é a do contrato (`DocumentoPreenchido`), e o mesmo motor
 *  a escreve em papel (`pdf/motor.tsx`).
 *
 *  **É um módulo pesado**: traz os dois modelos inteiros e o `documento.ts`,
 *  que traz os quatro de contrato. Só o importam directamente as páginas que
 *  já carregam à parte e já trazem o `documento.ts` — as fichas do contrato e
 *  do rascunho, que contam as faltas do PDF inteiro com
 *  `faltasDoContratoComOAnexo` — e o motor do PDF; os outros ecrãs pedem o PDF
 *  e as faltas pelo `pdf/index.ts` e pelo `vistaDoRegulamento.ts`, que são
 *  leves e o carregam por `import()`. */
import type { FonteDoRegulamento, Zona } from "../dados/seed";
import {
  ANTECEDENCIA_POR_OMISSAO, DIAS_DA_SEMANA, SERVICOS_DA_TAXA, antecedenciaDe, moradaComLocalidade, reservaveis,
} from "../dados/seed";
import { aHora, regimeDaZona } from "../dados/zonas";
import { nomeDaMarca } from "../modelos/estrutura";
import type { VersaoGuardada } from "../modelos/guardados";
import { modeloProprioEmUso, textoDaVersao } from "../modelos/loja";
import type { LugarDoRegulamento, ModelosEmUso } from "../modelos/lugares";
import { lugarDoRegulamento } from "../modelos/lugares";
import { arrumar, documentoIndisponivel, numeroPorExtenso, preencherDocumento, textoDasPecas } from "./documento";
import type { BlocoDoDocumento, DadosDoDocumento, DocumentoPreenchido, Falta, Peca } from "./documento";
import { lerMarkdown } from "./markdown";
import type { Bloco, Linha } from "./markdown";
import modeloDeQuarto from "../../template_regulation/Regulamento Interno (Hooses) _ Modelo.md?raw";
import modeloDeCasaInteira from "../../template_regulation/Regulamento da casa inteira (Hooses) _ Modelo.md?raw";

/* ==========================================================================
   OS MODELOS
   ========================================================================== */

export type IdDoModeloDoRegulamento = "quarto" | "casa";

export type ModeloDoRegulamento = {
  id: IdDoModeloDoRegulamento;
  /** O lugar dele nas Definições (`modelos/lugares.ts`). */
  lugar: LugarDoRegulamento;
  /** Como se diz numa frase. */
  nome: string;
  /** O nome do ficheiro: o de `template_regulation/`, ou o que a organização
   *  carregou. */
  ficheiro: string;
  /** O regime das casas a que serve. */
  regime: "quartos" | "inteira";
  /** O número do anexo, em romanos, se o texto do modelo não o disser
   *  (`numeroDoAnexo`): o I dos contratos de quarto, o III dos de casa inteira,
   *  que já têm o I (auto de entrega) e o II (documentos do imóvel). Um modelo
   *  próprio que não o diga fica com o do lugar. */
  anexo: string;
  /** O Markdown do modelo, tal como está no ficheiro. */
  texto: string;
  /** De quem é o texto: o da Hooses, ou o modelo próprio da organização. */
  origem: "hooses" | "organizacao";
  /** Num modelo próprio, a versão e o dia em que se carregou. */
  versao?: number;
  carregadoEm?: string;
  /** Num modelo próprio cujo texto não está à mão, como no contrato
   *  (`ModeloDeContrato.indisponivel`): o regulamento sai só com essa falta. */
  indisponivel?: "aCarregar" | "perdido";
};

/** Os dois modelos da Hooses, que são o que cada lugar tem quando a organização
 *  não pôs lá o seu. */
export const MODELOS_DO_REGULAMENTO: ModeloDoRegulamento[] = [
  {
    id: "quarto", lugar: "regulamento-quarto", nome: "Regulamento Interno, quarto", regime: "quartos", anexo: "I",
    ficheiro: "Regulamento Interno (Hooses) _ Modelo.md", texto: modeloDeQuarto, origem: "hooses",
  },
  {
    id: "casa", lugar: "regulamento-casa", nome: "Regulamento Interno, casa inteira", regime: "inteira", anexo: "III",
    ficheiro: "Regulamento da casa inteira (Hooses) _ Modelo.md", texto: modeloDeCasaInteira, origem: "hooses",
  },
];

/** O modelo do regulamento de uma casa, pelo regime dela.
 *
 *  **É o único sítio que sabe de onde vem o modelo.** Primeiro o da organização
 *  (`modelos/loja.ts`): o que `fixados` disser — os modelos que um rascunho
 *  fixou ao gerar-se, para o anexo de um contrato gerado não mudar de texto —
 *  ou, sem eles, o que a organização tem hoje em uso, que é o que a ligação
 *  pública do regulamento mostra. Sem modelo próprio, o da Hooses, de
 *  `template_regulation/`, lido com o `?raw` do Vite e sem cópia: uma correção
 *  do Bruno num modelo passa a valer na construção seguinte. Do da Hooses
 *  devolve-se o próprio objeto de `MODELOS_DO_REGULAMENTO`. */
export function modeloDoRegulamento(
  regime: "quartos" | "inteira",
  fixados?: ModelosEmUso,
  daLigacao?: VersaoGuardada | null,
): ModeloDoRegulamento {
  const daHooses = MODELOS_DO_REGULAMENTO.find((m) => m.regime === regime) ?? MODELOS_DO_REGULAMENTO[0];
  const lugar = lugarDoRegulamento(regime);
  /* A ligação pública traz o modelo com a casa: é esse, e não o da loja. */
  if (daLigacao !== undefined && !fixados) {
    if (!daLigacao || daLigacao.lugar !== lugar) return daHooses;
    return {
      ...daHooses,
      origem: "organizacao",
      ficheiro: daLigacao.ficheiro,
      versao: daLigacao.versao,
      carregadoEm: daLigacao.carregadoEm,
      texto: daLigacao.texto,
    };
  }
  const versao = fixados ? fixados[lugar] : modeloProprioEmUso(lugar)?.versao;
  if (versao === undefined) return daHooses;
  const lido = textoDaVersao(lugar, versao);
  const proprio: ModeloDoRegulamento = {
    ...daHooses,
    origem: "organizacao",
    ficheiro: lido.modelo?.ficheiro ?? "Modelo próprio",
    versao,
    ...(lido.modelo ? { carregadoEm: lido.modelo.carregadoEm } : {}),
    texto: "",
  };
  return lido.estado === "pronto" ? { ...proprio, texto: lido.texto } : { ...proprio, indisponivel: lido.estado };
}

/** O número do anexo que o modelo diz ser, no subtítulo ("Anexo I do
 *  Contrato…"), e, se não o disser, o que está escrito em `anexo`. Lido do
 *  texto para um modelo de outra organização que seja outro anexo não ficar
 *  com o número da Hooses à cabeça. */
export function numeroDoAnexo(modelo: ModeloDoRegulamento): string {
  return /\bAnexo\s+([IVXLC]+)\s+do\s+Contrato\b/.exec(modelo.texto)?.[1] ?? modelo.anexo;
}

/* ==========================================================================
   O QUE SAI
   ========================================================================== */

/** O regulamento preenchido: a árvore do contrato, com o modelo do regulamento
 *  no lugar do de contrato, e o número do anexo que ele é. */
export type RegulamentoPreenchido = DocumentoPreenchido<ModeloDoRegulamento> & {
  /** "I" ou "III": o que vai à cabeça do anexo, no PDF do contrato. */
  anexo: string;
};

/* ==========================================================================
   ESCREVER À MANEIRA DO REGULAMENTO
   ==========================================================================
   Como o original escreve: as horas "23h00", os valores "120€", as contagens
   "3 (três) noites". O original é o texto do Bruno, e o modelo de quarto é ele
   palavra por palavra; os valores entram como ele os escrevia. */

/** Texto de um dado, limpo: espaços seguidos passam a um, e vazio é nada. */
const limpo = (v: string | undefined) => {
  const t = v?.replace(/\s+/g, " ").trim();
  return t ? t : undefined;
};

const inteiroPositivo = (n: number | undefined): n is number => n !== undefined && Number.isInteger(n) && n > 0;

/** "a, b e c" com a conjunção, ou "a, b, c" sem ela — o 1.4 e) continua com
 *  "e os demais espaços", e um "e" antes do último dava dois. */
function listaEmTexto(itens: readonly string[], conjuncao: "e" | "ou" | null): string {
  if (!conjuncao || itens.length < 2) return itens.join(", ");
  return `${itens.slice(0, -1).join(", ")} ${conjuncao} ${itens[itens.length - 1]}`;
}

/** Um número por extenso no feminino, para as noites: "uma", "duas",
 *  "vinte e duas", "duzentas". O "um milhão" fica, que milhão é masculino. */
function numeroNoFeminino(n: number): string {
  const masculino = numeroPorExtenso(n);
  if (n >= 1_000_000) return masculino;
  return masculino.split(" ").map((palavra) => {
    if (palavra === "um") return "uma";
    if (palavra === "dois") return "duas";
    return /^(duzentos|trezentos|quatrocentos|quinhentos|seiscentos|setecentos|oitocentos|novecentos)$/.test(palavra)
      ? `${palavra.slice(0, -2)}as`
      : palavra;
  }).join(" ");
}

/** "3 (três) noites", "1 (uma) noite". */
const noitesEmTexto = (n: number) => `${n} (${numeroNoFeminino(n)}) ${n === 1 ? "noite" : "noites"}`;

/** "30 (trinta) dias", "1 (um) dia". */
const diasEmTexto = (n: number) => `${n} (${numeroPorExtenso(n)}) ${n === 1 ? "dia" : "dias"}`;

/** "23:00" → "23h00", como o 12.7 do original. Uma hora que não o seja não se
 *  escreve. */
function horaEmTexto(hhmm: string | undefined): string | undefined {
  const m = hhmm ? /^(\d{2}):(\d{2})$/.exec(hhmm.trim()) : null;
  if (!m || Number(m[1]) > 24 || Number(m[2]) > 59) return undefined;
  return `${m[1]}h${m[2]}`;
}

/** Uma duração como o 5.2 a escreve: em minutos, e em horas a partir das
 *  vinte e quatro ("48 horas"). */
function duracaoEmTexto(minutos: number): string {
  if (minutos >= 24 * 60 && minutos % 60 === 0) {
    const horas = minutos / 60;
    return `${horas} ${horas === 1 ? "hora" : "horas"}`;
  }
  return `${minutos} ${minutos === 1 ? "minuto" : "minutos"}`;
}

/** Os blocos de uma zona, do mais curto ao mais longo: "60, 90 ou 120
 *  minutos". Com a unidade uma vez só quando é a mesma em todos. */
function blocosEmTexto(blocos: readonly number[]): string {
  const ordenados = [...new Set(blocos)].sort((a, b) => a - b);
  const emHoras = (m: number) => m >= 24 * 60 && m % 60 === 0;
  if (ordenados.every((m) => !emHoras(m))) {
    const unidade = ordenados.length === 1 && ordenados[0] === 1 ? "minuto" : "minutos";
    return `${listaEmTexto(ordenados.map(String), "ou")} ${unidade}`;
  }
  if (ordenados.every(emHoras)) {
    const horas = ordenados.map((m) => m / 60);
    return `${listaEmTexto(horas.map(String), "ou")} ${horas.length === 1 && horas[0] === 1 ? "hora" : "horas"}`;
  }
  return listaEmTexto(ordenados.map(duracaoEmTexto), "ou");
}

/** "sem limite", ou "1 utilização por semana por quarto": o quarto, e não a
 *  pessoa, que dois titulares do mesmo quarto contam como um (4.6). */
function limiteEmTexto(limite: Zona["limite"]): string | undefined {
  if (!limite) return "sem limite";
  if (!inteiroPositivo(limite.vezes) || (limite.por !== "dia" && limite.por !== "semana")) return undefined;
  return `${limite.vezes} ${limite.vezes === 1 ? "utilização" : "utilizações"} por ${limite.por} por quarto`;
}

/* O número como a app o escreve, com o espaço fino nos milhares (o motor do
   PDF troca-o pelo que a Exo tem), e sem as casas decimais quando é redondo. */
const inteiroPT = new Intl.NumberFormat("pt-PT", { maximumFractionDigits: 0, useGrouping: "always" });
const decimalPT = new Intl.NumberFormat("pt-PT", {
  minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always",
});

/** "120€", como o 11.2 e o 11.4 do original escrevem os valores. A app escreve
 *  dinheiro "120,00 €"; qual vale no regulamento é pergunta das notas para o
 *  Bruno (secção 7), e até lá fica a do texto dele. */
function eurosNoRegulamento(valor: number): string | undefined {
  if (!Number.isFinite(valor) || valor < 0) return undefined;
  const numero = Number.isInteger(valor) ? inteiroPT.format(valor) : decimalPT.format(valor);
  return `${numero.replace(/\s/g, " ")}€`;
}

/* --- Os nomes das zonas a meio de uma frase ---------------------------------- */

/* O artigo de um espaço, pela primeira palavra do nome. Os nomes são da casa,
   escritos à mão ("Sala comum", "Casa de banho do piso 1", "Terraço"), e o
   género não se guarda: lê-se das palavras que uma casa costuma ter, e, das
   outras, pela terminação. */
const FEMININAS = new Set([
  "cozinha", "kitchenette", "copa", "casa", "sala", "lavandaria", "varanda", "marquise", "despensa", "arrecadação",
  "arrumação", "garagem", "entrada", "máquina", "área", "zona", "piscina", "horta", "churrasqueira", "sauna",
  "cave", "televisão", "mesa", "secadora", "banheira", "biblioteca", "galeria", "lavanderia",
]);
const MASCULINAS = new Set([
  "terraço", "estendal", "estendedor", "chuveiro", "duche", "quintal", "jardim", "hall", "corredor", "átrio",
  "sótão", "escritório", "ginásio", "pátio", "logradouro", "alpendre", "telheiro", "anexo", "patamar", "wc",
  "lavabo", "forno", "frigorífico", "congelador", "micro-ondas", "ferro", "secador", "espaço", "quarto", "salão",
  "aquecedor", "esquentador", "termoacumulador",
]);

function artigoDe(nome: string): "a" | "o" | "as" | "os" {
  const palavra = (nome.trim().split(/\s+/)[0] ?? "").toLocaleLowerCase("pt-PT");
  if (FEMININAS.has(palavra)) return "a";
  if (MASCULINAS.has(palavra)) return "o";
  const singular = palavra.endsWith("s") && palavra.length > 3 ? palavra.slice(0, -1) : null;
  if (singular && (FEMININAS.has(singular) || singular.endsWith("a"))) return "as";
  if (singular && (MASCULINAS.has(singular) || /[oe]$/.test(singular))) return "os";
  return /(a|ã|agem|ade|ção|são|ise|ie)$/.test(palavra) ? "a" : "o";
}

/** O nome com a primeira letra em minúscula, como entra a meio de uma frase,
 *  menos quando a primeira palavra é uma sigla ("WC de serviço"). */
function aMeioDaFrase(nome: string): string {
  const primeira = nome.split(/\s+/)[0] ?? "";
  if (/^[A-ZÀ-Ý]{2,}$/u.test(primeira)) return nome;
  return nome.charAt(0).toLocaleLowerCase("pt-PT") + nome.slice(1);
}

/** "a cozinha", "o terraço". */
const comArtigo = (nome: string) => `${artigoDe(nome)} ${aMeioDaFrase(nome)}`;

/** "da cozinha", "do terraço". */
const doNome = (nome: string) => `d${artigoDe(nome)} ${aMeioDaFrase(nome)}`;

/* ==========================================================================
   AS MARCAS
   ==========================================================================
   Todas as marcas dos dois modelos, e de onde vem cada uma: a documentação e o
   código que as preenche, como as `MARCAS` do contrato. As notas do modelo
   (secção 2) dizem o mesmo para o Bruno e para o jurista; uma marca nova num
   modelo que não esteja aqui sai como falta ("O modelo pede um dado que a app
   não conhece").

   As **de uma lista** só existem dentro do bloco dela (`{{#CADA_…}}`), e cada
   cópia leva o seu número a seguir ao nome: `NOME_DA_ZONA@2` é o nome do
   segundo espaço que se reserva, `VALOR_DO_ARTIGO@3.5` o valor do quinto artigo
   da terceira categoria do recheio. As outras são uma por regulamento. */

export type ContextoDoRegulamento = {
  fonte: FonteDoRegulamento;
  modelo: ModeloDoRegulamento;
  /** Os espaços e equipamentos que se reservam, pela ordem da casa: os do 5.1
   *  e as linhas da tabela do 5.2. */
  reservaveis: Zona[];
};

/** O número de cada lista a que a marca pertence, de fora para dentro. */
type Caminho = readonly number[];

export type DefinicaoDaMarcaDoRegulamento = {
  /** O que leva, e como se escreve. */
  leva: string;
  /** De onde vem, em `FonteDoRegulamento`. */
  vemDe: string;
  /** Em que modelos aparece. */
  modelos: "todos" | "quarto";
  /** A lista a que pertence, quando é de uma (`LISTAS_DO_REGULAMENTO`). */
  lista?: string;
  /** O valor já escrito, ou nada se faltar. */
  valor: (c: ContextoDoRegulamento, caminho: Caminho) => string | undefined;
  /** A frase do que falta. */
  falta: (c: ContextoDoRegulamento, caminho: Caminho) => string;
};

const zonaDa = (c: ContextoDoRegulamento, caminho: Caminho) =>
  (caminho.length === 1 ? c.reservaveis[caminho[0] - 1] : undefined);
const categoriaDa = (c: ContextoDoRegulamento, caminho: Caminho) =>
  (caminho.length >= 1 ? c.fonte.organizacao.recheio[caminho[0] - 1] : undefined);
const artigoDa = (c: ContextoDoRegulamento, caminho: Caminho) =>
  (caminho.length === 2 ? categoriaDa(c, caminho)?.artigos[caminho[1] - 1] : undefined);
const intervencaoDa = (c: ContextoDoRegulamento, caminho: Caminho) =>
  (caminho.length === 1 ? c.fonte.organizacao.tarifario[caminho[0] - 1] : undefined);

/** "da cozinha", ou "de um espaço" quando nem o nome há. */
const daZona = (zona: Zona | undefined) => (limpo(zona?.nome) ? doNome(limpo(zona?.nome)!) : "de um espaço");

const doSilencio = (c: ContextoDoRegulamento, quando: "diasUteis" | "fimDeSemana", ponta: "das" | "as") =>
  horaEmTexto(c.fonte.regras?.silencio[quando][ponta]);

export const MARCAS_DO_REGULAMENTO: Record<string, DefinicaoDaMarcaDoRegulamento> = {
  /* --- Da organização ------------------------------------------------------ */
  NOME_COMERCIAL: {
    leva: "O nome comercial da organização, em caixa alta: \"HOOSES\".",
    vemDe: "organizacao.marca",
    modelos: "todos",
    valor: (c) => limpo(c.fonte.organizacao.marca)?.toLocaleUpperCase("pt-PT"),
    falta: () => "Falta o nome comercial da organização",
  },
  DIA_DE_PAGAMENTO: {
    leva: "O dia do próprio mês até ao qual se paga, em algarismos: \"8\".",
    vemDe: "diaDeVencimento",
    modelos: "todos",
    valor: (c) => {
      const dia = c.fonte.diaDeVencimento;
      return inteiroPositivo(dia) && dia <= 31 ? String(dia) : undefined;
    },
    falta: () => "Falta o dia do mês até ao qual se paga a renda",
  },
  EMAIL_GESTORA: {
    leva: "O email da entidade gestora, numa célula da tabela dos canais. A mesma marca dos contratos de casa inteira.",
    vemDe: "entidadeGestora.email",
    modelos: "todos",
    valor: (c) => limpo(c.fonte.entidadeGestora.email),
    falta: () => "Falta o email da entidade gestora",
  },
  TELEFONE_GESTORA: {
    leva: "O telefone da entidade gestora, como a app o escreve.",
    vemDe: "entidadeGestora.telefone",
    modelos: "todos",
    valor: (c) => limpo(c.fonte.entidadeGestora.telefone),
    falta: () => "Falta o telefone da entidade gestora",
  },

  /* --- Da casa --------------------------------------------------------------- */
  ZONAS_COMUNS: {
    leva: "Os espaços comuns — os sítios da casa, como a cozinha, as casas de banho ou o estendal, e não os equipamentos, como a máquina de lavar —, reserváveis ou não, com o artigo e em minúscula, separados por vírgulas e sem \"e\" no fim: o 1.4 e) continua com \"e os demais espaços\".",
    vemDe: "espacos com tipo \"espaco\"",
    modelos: "quarto",
    valor: (c) => {
      const nomes = c.fonte.espacos.filter((z) => z.tipo === "espaco").flatMap((z) => limpo(z.nome) ?? []);
      return nomes.length > 0 ? listaEmTexto(nomes.map(comArtigo), null) : undefined;
    },
    falta: () => "Faltam os espaços comuns da casa",
  },
  ZONAS_RESERVAVEIS: {
    leva: "Os espaços e equipamentos que se reservam, com o artigo e em minúscula, com \"e\" antes do último.",
    vemDe: "espacos com reservavel",
    modelos: "quarto",
    valor: (c) => {
      const nomes = c.reservaveis.flatMap((z) => limpo(z.nome) ?? []);
      return nomes.length > 0 ? listaEmTexto(nomes.map(comArtigo), "e") : undefined;
    },
    falta: () => "Faltam os espaços e equipamentos que se reservam nesta casa",
  },
  SERVICOS_INCLUIDOS: {
    leva: "Os serviços que a taxa compreende nesta casa, com as palavras do 2.4 do original e \"e\" antes do último, pela ordem do 2.4.",
    vemDe: "regras.servicos, pelo noRegulamento de SERVICOS_DA_TAXA",
    modelos: "quarto",
    valor: (c) => {
      const daCasa = new Set(c.fonte.regras?.servicos ?? []);
      const nomes = SERVICOS_DA_TAXA.filter((s) => daCasa.has(s.id)).map((s) => s.noRegulamento);
      return nomes.length > 0 ? listaEmTexto(nomes, "e") : undefined;
    },
    falta: () => "Faltam os serviços incluídos na taxa de serviços e manutenção",
  },
  PERNOITAS: {
    leva: "Quantas noites uma visita pode ficar sem autorização, no feminino: \"3 (três) noites\".",
    vemDe: "regras.pernoitas.noites",
    modelos: "quarto",
    valor: (c) => {
      const noites = c.fonte.regras?.pernoitas.noites;
      return inteiroPositivo(noites) ? noitesEmTexto(noites) : undefined;
    },
    falta: () => "Faltam as pernoitas de visitas desta casa",
  },
  PERIODO_DAS_PERNOITAS: {
    leva: "Em cada período de quantos dias: \"30 (trinta) dias\".",
    vemDe: "regras.pernoitas.emDias",
    modelos: "quarto",
    valor: (c) => {
      const dias = c.fonte.regras?.pernoitas.emDias;
      return inteiroPositivo(dias) ? diasEmTexto(dias) : undefined;
    },
    falta: () => "Faltam as pernoitas de visitas desta casa",
  },
  SILENCIO_DIAS_UTEIS_INICIO: {
    leva: "O princípio do silêncio nos dias úteis: \"23h00\".",
    vemDe: "regras.silencio.diasUteis.das",
    modelos: "quarto",
    valor: (c) => doSilencio(c, "diasUteis", "das"),
    falta: () => "Falta o horário de silêncio da casa",
  },
  SILENCIO_DIAS_UTEIS_FIM: {
    leva: "O fim do silêncio nos dias úteis: \"08h00\".",
    vemDe: "regras.silencio.diasUteis.as",
    modelos: "quarto",
    valor: (c) => doSilencio(c, "diasUteis", "as"),
    falta: () => "Falta o horário de silêncio da casa",
  },
  SILENCIO_FIM_DE_SEMANA_INICIO: {
    leva: "O princípio do silêncio aos sábados, domingos e feriados: \"00h00\".",
    vemDe: "regras.silencio.fimDeSemana.das",
    modelos: "quarto",
    valor: (c) => doSilencio(c, "fimDeSemana", "das"),
    falta: () => "Falta o horário de silêncio da casa",
  },
  SILENCIO_FIM_DE_SEMANA_FIM: {
    leva: "O fim do silêncio aos sábados, domingos e feriados: \"09h00\".",
    vemDe: "regras.silencio.fimDeSemana.as",
    modelos: "quarto",
    valor: (c) => doSilencio(c, "fimDeSemana", "as"),
    falta: () => "Falta o horário de silêncio da casa",
  },
  GRUPO_DE_RESIDENTES: {
    leva: "Onde está o grupo de residentes da casa, numa célula da tabela dos canais.",
    vemDe: "regras.grupoDeResidentes",
    modelos: "quarto",
    valor: (c) => limpo(c.fonte.regras?.grupoDeResidentes),
    falta: () => "Falta o grupo de residentes da casa",
  },

  /* --- Os espaços que se reservam, na tabela do 5.2 ------------------------- */
  NOME_DA_ZONA: {
    leva: "O nome do espaço como a casa o escreve: \"Cozinha\".",
    vemDe: "espacos[n].nome, dos que se reservam",
    modelos: "quarto",
    lista: "CADA_ZONA_RESERVAVEL",
    valor: (c, caminho) => limpo(zonaDa(c, caminho)?.nome),
    falta: () => "Falta o nome de um espaço que se reserva",
  },
  TEMPO_MAXIMO_DA_ZONA: {
    leva: "O bloco mais longo do espaço: \"120 minutos\", e em horas a partir das 24 (\"48 horas\").",
    vemDe: "espacos[n].blocos, o maior",
    modelos: "quarto",
    lista: "CADA_ZONA_RESERVAVEL",
    valor: (c, caminho) => {
      const blocos = (zonaDa(c, caminho)?.blocos ?? []).filter(inteiroPositivo);
      return blocos.length > 0 ? duracaoEmTexto(Math.max(...blocos)) : undefined;
    },
    falta: (c, caminho) => `Falta o tempo máximo de uma reserva ${daZona(zonaDa(c, caminho))}`,
  },
  LIMITE_DA_ZONA: {
    leva: "\"sem limite\", ou \"1 utilização por semana por quarto\".",
    vemDe: "espacos[n].limite",
    modelos: "quarto",
    lista: "CADA_ZONA_RESERVAVEL",
    valor: (c, caminho) => {
      const zona = zonaDa(c, caminho);
      return zona ? limiteEmTexto(zona.limite) : undefined;
    },
    falta: (c, caminho) => `O limite de utilizações ${daZona(zonaDa(c, caminho))} não se conta assim`,
  },

  /* --- O recheio-tipo (11.2 no de quarto, 8.2 no de casa inteira) ---------- */
  CATEGORIA_DO_RECHEIO: {
    leva: "O nome da categoria em caixa alta, como título da tabela dela: \"DESCANSO\".",
    vemDe: "organizacao.recheio[n].categoria",
    modelos: "todos",
    lista: "CADA_CATEGORIA_DO_RECHEIO",
    valor: (c, caminho) => (caminho.length === 1 ? limpo(categoriaDa(c, caminho)?.categoria)?.toLocaleUpperCase("pt-PT") : undefined),
    falta: () => "Falta o nome de uma categoria do recheio-tipo da organização",
  },
  NOME_DO_ARTIGO: {
    leva: "O artigo, como a organização o escreve: \"Cama de solteiro, estrutura\".",
    vemDe: "organizacao.recheio[n].artigos[m].artigo",
    modelos: "todos",
    lista: "CADA_ARTIGO_DO_RECHEIO",
    valor: (c, caminho) => limpo(artigoDa(c, caminho)?.artigo),
    falta: (c, caminho) => {
      const categoria = limpo(categoriaDa(c, caminho)?.categoria);
      return categoria ? `Falta o nome de um artigo de «${categoria}» no recheio-tipo da organização`
        : "Falta o nome de um artigo do recheio-tipo da organização";
    },
  },
  VALOR_DO_ARTIGO: {
    leva: "O valor de referência do artigo, como o original o escreve: \"120€\".",
    vemDe: "organizacao.recheio[n].artigos[m].valor",
    modelos: "todos",
    lista: "CADA_ARTIGO_DO_RECHEIO",
    valor: (c, caminho) => {
      const artigo = artigoDa(c, caminho);
      return artigo ? eurosNoRegulamento(artigo.valor) : undefined;
    },
    falta: (c, caminho) => {
      const artigo = limpo(artigoDa(c, caminho)?.artigo);
      return artigo ? `Falta o valor de «${artigo}» no recheio-tipo da organização`
        : "Falta o valor de um artigo do recheio-tipo da organização";
    },
  },

  /* --- O tarifário das intervenções (11.4 no de quarto, 8.4 no de casa) ----- */
  NOME_DA_INTERVENCAO: {
    leva: "A intervenção, como a organização a escreve.",
    vemDe: "organizacao.tarifario[n].intervencao",
    modelos: "todos",
    lista: "CADA_INTERVENCAO",
    valor: (c, caminho) => limpo(intervencaoDa(c, caminho)?.intervencao),
    falta: () => "Falta o nome de uma intervenção do tarifário da organização",
  },
  VALOR_DA_INTERVENCAO: {
    leva: "\"60€\"; e, quando o valor se soma ao de um artigo, a frase do original: \"Valor da fechadura acrescido de 25€ de mão de obra\".",
    vemDe: "organizacao.tarifario[n].valor e somaAoValor",
    modelos: "todos",
    lista: "CADA_INTERVENCAO",
    valor: (c, caminho) => {
      const intervencao = intervencaoDa(c, caminho);
      const valor = intervencao ? eurosNoRegulamento(intervencao.valor) : undefined;
      if (!intervencao || !valor) return undefined;
      const artigo = limpo(intervencao.somaAoValor);
      return artigo ? `Valor ${artigo} acrescido de ${valor} de mão de obra` : valor;
    },
    falta: (c, caminho) => {
      const nome = limpo(intervencaoDa(c, caminho)?.intervencao);
      return nome ? `Falta o valor de «${nome}» no tarifário da organização`
        : "Falta o valor de uma intervenção do tarifário da organização";
    },
  },
};

/* --- As listas ----------------------------------------------------------------- */

export type DefinicaoDaListaDoRegulamento = {
  /** O que se repete. */
  leva: string;
  /** De onde vêm os itens. */
  vemDe: string;
  /** Quantos itens tem, dentro dos itens das listas de fora (`caminho`). */
  vezes: (c: ContextoDoRegulamento, caminho: Caminho) => number;
  /** O que se diz no sítio da lista quando não tem itens. */
  vazia: (c: ContextoDoRegulamento, caminho: Caminho) => string;
};

/** Os blocos que se repetem, um por item: os `{{#CADA_…}}` dos modelos. **Uma
 *  lista vazia não deixa uma tabela só com o cabeçalho** (notas do modelo, 2.2):
 *  no sítio dela fica a falta, por extenso, e o cabeçalho sai. */
export const LISTAS_DO_REGULAMENTO: Record<string, DefinicaoDaListaDoRegulamento> = {
  CADA_ZONA_RESERVAVEL: {
    leva: "Uma linha da tabela do 5.2 por espaço ou equipamento que se reserva.",
    vemDe: "espacos com reservavel, pela ordem da casa",
    vezes: (c) => c.reservaveis.length,
    vazia: () => "Faltam os espaços e equipamentos que se reservam nesta casa",
  },
  CADA_CATEGORIA_DO_RECHEIO: {
    leva: "O título e a tabela de cada categoria do recheio-tipo.",
    vemDe: "organizacao.recheio",
    vezes: (c) => c.fonte.organizacao.recheio.length,
    vazia: () => "Falta o recheio-tipo da organização",
  },
  CADA_ARTIGO_DO_RECHEIO: {
    leva: "Uma linha por artigo da categoria, dentro do bloco de cada categoria ({{#CADA_CATEGORIA_DO_RECHEIO}}).",
    vemDe: "organizacao.recheio[n].artigos",
    vezes: (c, caminho) => (caminho.length === 1 ? categoriaDa(c, caminho)?.artigos.length ?? 0 : 0),
    vazia: (c, caminho) => {
      const categoria = caminho.length === 1 ? limpo(categoriaDa(c, caminho)?.categoria) : undefined;
      return categoria ? `Faltam os artigos de «${categoria}» no recheio-tipo da organização`
        : "O modelo repete os artigos do recheio fora de uma categoria";
    },
  },
  CADA_INTERVENCAO: {
    leva: "Uma linha por intervenção do tarifário.",
    vemDe: "organizacao.tarifario",
    vezes: (c) => c.fonte.organizacao.tarifario.length,
    vazia: () => "Falta o tarifário das intervenções da organização",
  },
};

/** A marca da ficha da casa: o parágrafo dela troca-se pelos blocos de
 *  `fichaDaCasa`. */
export const MARCA_DA_FICHA = "FICHA_DA_CASA";

/** O que a lista das marcas diz da ficha da casa a quem escreve um modelo
 *  (`modelos/marcas.ts`): não é uma marca das tabelas, porque não escreve um
 *  valor, escreve uma secção. */
export const LEVA_DA_FICHA = "A ficha da casa, inteira: o nome, a morada e, numa casa por quartos, a água quente, a "
  + "limpeza, o grupo de residentes e cada espaço comum, com o que tem e como se reserva. Vai num parágrafo só dela.";

/* ==========================================================================
   PREENCHER
   ========================================================================== */

/** O que o regulamento lê, com os modelos com que se escreve, quando não são os
 *  de hoje: os que um rascunho fixou, ou o que as Definições pedem para "Ver o
 *  modelo" (`{ [lugar]: versao }` para um modelo próprio, `{}` para o da
 *  Hooses). Vai assim, colado à fonte, por o motor do PDF a passar inteira até
 *  aqui (`gerarPdfDoRegulamento`), sem saber dos modelos. */
export type FonteComModelos = FonteDoRegulamento & {
  modelos?: ModelosEmUso;
  /** O modelo do regulamento que a ligação pública recebeu com a casa
   *  (`regulamento_da_casa`): o próprio em uso na organização dela, ou `null`
   *  quando é o da Hooses. Quem abre a ligação não tem sessão, e por isso não
   *  tem a loja dos modelos; sem isto, pergunta-se à loja. */
  modeloDaLigacao?: VersaoGuardada | null;
};

/** O regulamento de uma casa, a partir do que ele lê (`FonteDoRegulamento`,
 *  que se monta sempre pela `fonteDoRegulamento` do seed). Não falha com dados
 *  incompletos: o que falta vem em `faltas` e aparece no texto.
 *
 *  O modelo é o que `fixados` disser (por omissão, os `modelos` colados à
 *  fonte), ou, sem eles, o que a organização tem hoje em uso
 *  (`modeloDoRegulamento`). */
export function preencherRegulamento(
  fonte: FonteComModelos,
  fixados: ModelosEmUso | undefined = fonte.modelos,
): RegulamentoPreenchido {
  const modelo = modeloDoRegulamento(fonte.casa.regime, fixados, fonte.modeloDaLigacao);
  if (modelo.indisponivel) return { ...documentoIndisponivel(modelo, "Regulamento Interno"), anexo: numeroDoAnexo(modelo) };
  const c: ContextoDoRegulamento = { fonte, modelo, reservaveis: reservaveis(fonte.espacos) };
  const faltas: Falta[] = [];

  const texto = prepararTexto(c, faltas);

  /* A ficha da casa monta-se quando o preenchimento chega à marca dela, para
     as faltas virem pela ordem do texto; o parágrafo fica com um marcador, que
     se troca pelos blocos depois de arrumado. */
  const fichas: { marcador: Peca; blocos: BlocoDoDocumento[] }[] = [];
  const preencher = (linhas: Linha[]): Peca[] => {
    if (eSoAFicha(linhas)) {
      const marcador: Peca = { tipo: "valor", texto: "", marca: MARCA_DA_FICHA };
      fichas.push({ marcador, blocos: fichaDaCasa(c, faltas) });
      return [marcador];
    }
    return preencherLinhas(linhas, c, faltas);
  };
  const arrumados = arrumar(comOTitulo(lerMarkdown(texto)), preencher);
  const blocos = arrumados.flatMap((b): BlocoDoDocumento[] => {
    if (b.tipo !== "paragrafo") return [b];
    if (todoEmNegrito(b.conteudo)) return [{ ...b, comOSeguinte: true }];
    if (b.conteudo.length !== 1) return [b];
    return fichas.find((f) => f.marcador === b.conteudo[0])?.blocos ?? [b];
  });

  const vistas = new Set<string>();
  const unicas = faltas.filter((f) => (vistas.has(f.frase) ? false : (vistas.add(f.frase), true)));
  const titulo = blocos.find((b) => b.tipo === "titulo" && b.papel === "documento");
  return {
    modelo,
    titulo: titulo && titulo.tipo === "titulo" ? textoDasPecas(titulo.conteudo) : "Regulamento Interno",
    blocos,
    faltas: unicas,
    anexo: numeroDoAnexo(modelo),
  };
}

/** Se um parágrafo é só a marca da ficha da casa. O negrito ou o itálico à
 *  volta dela não contam: a ficha é uma secção inteira, com os seus títulos, e
 *  num Word é natural carregar-lhe no negrito (`modelos/word.ts` deixa-o ficar,
 *  que nas outras marcas quer dizer alguma coisa). */
function eSoAFicha(linhas: readonly Linha[]): boolean {
  const nos = linhas.filter((l) => !(l.tipo === "texto" && !l.texto.trim()));
  if (nos.length !== 1) return false;
  const [no] = nos;
  if (no.tipo === "forte" || no.tipo === "enfase") return eSoAFicha(no.filhos);
  return no.tipo === "marca" && no.nome.split("@")[0] === MARCA_DA_FICHA;
}

/** O que falta ao regulamento de uma casa. Para a lista do que falta
 *  (`FaltasDoDocumento`) num ecrã que já carregou este módulo; os outros
 *  pedem-nas por `carregarFaltasDoRegulamento` (`pdf/index.ts`). */
export const faltasDoRegulamento = (fonte: FonteComModelos) => preencherRegulamento(fonte).faltas;

/* --------------------------------------------------------------------------
   Preparar o texto, antes de o ler
   ------------------------------------------------------------------------ */

const ABRE_BLOCO = /^\s*\{\{#([A-Z0-9_]+)\}\}\s*$/;
const fechaBloco = (nome: string) => new RegExp(`^\\s*\\{\\{/${nome}\\}\\}\\s*$`);

function prepararTexto(c: ContextoDoRegulamento, faltas: Falta[]): string {
  /* As marcas sem escapes e sem espaços, como no contrato: "{{NOME\_X}}" passa
     a "{{NOME_X}}" e "{{# CADA_ZONA }}" a "{{#CADA_ZONA}}", pela leitura da
     verificação (`nomeDaMarca`). Os modelos do regulamento já as escrevem
     assim; um que saia do Google Docs ou do Word, como os de contrato, não. */
  const fonte = c.modelo.texto
    .replace(/\r\n?/g, "\n")
    .replace(/\{\{([^{}]*)\}\}/g, (_, dentro: string) => "{{" + nomeDaMarca(dentro) + "}}");
  return repetir(fonte.split("\n"), c, [], faltas).join("\n");
}

/** As linhas de um conteúdo sem as linhas em branco das pontas. */
function aparar(linhas: string[]): string[] {
  let de = 0;
  let ate = linhas.length;
  while (de < ate && !linhas[de].trim()) de += 1;
  while (ate > de && !linhas[ate - 1].trim()) ate -= 1;
  return linhas.slice(de, ate);
}

const sufixo = (caminho: Caminho) => (caminho.length > 0 ? `@${caminho.join(".")}` : "");

/** As marcas de uma cópia com o número dela: `{{NOME_DA_ZONA}}` passa a
 *  `{{NOME_DA_ZONA@2}}`. As que já têm número são de uma lista de dentro, e
 *  ficam com o seu. */
const numerar = (linhas: string[], caminho: Caminho) =>
  linhas.map((l) => l.replace(/\{\{([A-Z0-9_]+)\}\}/g, (_, nome: string) => `{{${nome}${sufixo(caminho)}}}`));

/** As repetições (notas do modelo, 2.2):
 *    os marcadores vivem em linhas próprias, e saem com a linha;
 *    um conteúdo de uma linha só — a linha-modelo de uma tabela — repete-se sem
 *    linhas em branco entre as cópias, e a tabela continua inteira; um de
 *    várias linhas, separado por uma linha em branco;
 *    pode haver uma lista dentro de outra, com outro nome;
 *    uma lista vazia deixa no sítio dela uma marca `SEM_…`, que se preenche
 *    com a falta, e leva consigo o cabeçalho da tabela que ficaria sem filas.
 *  Um marcador sem par fica no texto, e o preenchimento di-lo por extenso. */
function repetir(linhas: string[], c: ContextoDoRegulamento, caminho: Caminho, faltas: Falta[]): string[] {
  const saida: string[] = [];
  for (let i = 0; i < linhas.length; i += 1) {
    const abre = ABRE_BLOCO.exec(linhas[i]);
    const fecho = abre ? linhas.findIndex((l, j) => j > i && fechaBloco(abre[1]).test(l)) : -1;
    if (!abre || fecho < 0) {
      saida.push(linhas[i]);
      continue;
    }
    const nome = abre[1];
    const dentro = aparar(linhas.slice(i + 1, fecho));
    i = fecho;

    const lista = LISTAS_DO_REGULAMENTO[nome];
    if (!lista) {
      faltas.push({ frase: `O modelo tem um bloco que a app não sabe repetir: ${nome}` });
      saida.push(...repetir(dentro, c, caminho, faltas));
      continue;
    }
    const vezes = lista.vezes(c, caminho);
    if (vezes === 0) {
      /* A linha-modelo de uma tabela sem itens: o cabeçalho e a linha de
         alinhamento, que estão logo por cima, saem com ela. */
      if (dentro.length === 1 && dentro[0].trim().startsWith("|")) {
        while (saida.length > 0 && saida[saida.length - 1].trim().startsWith("|")) saida.pop();
      }
      saida.push("", `{{SEM_${nome}${sufixo(caminho)}}}`, "");
      continue;
    }
    for (let n = 1; n <= vezes; n += 1) {
      const doItem = [...caminho, n];
      if (dentro.length > 1 && n > 1) saida.push("");
      saida.push(...numerar(repetir(dentro, c, doItem, faltas), doItem));
    }
  }
  return saida;
}

/* --------------------------------------------------------------------------
   Arrumar e preencher, depois de ler
   ------------------------------------------------------------------------ */

const semVazios = (linhas: Linha[]) => linhas.filter((l) => !(l.tipo === "texto" && !l.texto.trim()));
const soUm = (linhas: Linha[], tipo: "forte" | "enfase") => {
  const nos = semVazios(linhas);
  return nos.length === 1 && nos[0].tipo === tipo;
};

/** O título do regulamento é o primeiro parágrafo, todo em negrito, com o nome
 *  comercial lá dentro (`**{{NOME_COMERCIAL}} | REGULAMENTO INTERNO**`), e o
 *  `arrumar` do contrato não faz título de um parágrafo com marcas — nos
 *  contratos, um negrito com marcas é o nome de uma pessoa. Aqui passa a título
 *  antes de se arrumar, e fica com o papel do título do documento; a linha em
 *  itálico logo a seguir, o "Anexo I do Contrato…", fica com o do subtítulo,
 *  como o "Hooses" dos contratos de quarto. */
function comOTitulo(blocos: Bloco[]): Bloco[] {
  const [primeiro, segundo] = blocos;
  if (primeiro?.tipo !== "paragrafo" || !soUm(primeiro.conteudo, "forte")) return blocos;
  const saida = [...blocos];
  saida[0] = { tipo: "titulo", nivel: 1, conteudo: primeiro.conteudo };
  if (segundo?.tipo === "paragrafo" && soUm(segundo.conteudo, "enfase")) {
    saida[1] = { tipo: "titulo", nivel: 2, conteudo: segundo.conteudo };
  }
  return saida;
}

function preencherLinhas(linhas: Linha[], c: ContextoDoRegulamento, faltas: Falta[]): Peca[] {
  return linhas.map((l): Peca => {
    switch (l.tipo) {
      case "texto":
      case "imagem":
        return l;
      case "forte":
      case "enfase":
        return { tipo: l.tipo, filhos: preencherLinhas(l.filhos, c, faltas) };
      case "ligacao":
        return { tipo: "ligacao", endereco: l.endereco, filhos: preencherLinhas(l.filhos, c, faltas) };
      case "marca":
        return resolverMarca(l.nome, c, faltas);
    }
  });
}

function resolverMarca(nome: string, c: ContextoDoRegulamento, faltas: Falta[]): Peca {
  const faltar = (frase: string): Peca => {
    faltas.push({ frase, marca: nome });
    return { tipo: "falta", frase, marca: nome };
  };
  if (nome.startsWith("#") || nome.startsWith("/")) {
    return faltar(`O modelo tem um bloco por abrir ou por fechar: ${nome.slice(1)}`);
  }
  const [base, numeros] = nome.split("@");
  const caminho = numeros ? numeros.split(".").map(Number) : [];

  if (base.startsWith("SEM_") && LISTAS_DO_REGULAMENTO[base.slice(4)]) {
    return faltar(LISTAS_DO_REGULAMENTO[base.slice(4)].vazia(c, caminho));
  }
  if (base === MARCA_DA_FICHA) {
    return faltar("A ficha da casa vai num parágrafo só dela, e o modelo põe-na a meio de outro texto");
  }
  const definicao = MARCAS_DO_REGULAMENTO[base];
  if (!definicao) return faltar(`O modelo pede um dado que a app não conhece: ${base}`);
  /* Uma marca de uma lista fora do bloco dela não tem item de onde vir. As
     outras não querem número, e o que trouxerem de um bloco ignora-se. */
  if (definicao.lista && caminho.length === 0) {
    return faltar(`O modelo usa ${base} fora da lista ${definicao.lista}`);
  }
  const valor = definicao.valor(c, definicao.lista ? caminho : []);
  return valor ? { tipo: "valor", texto: valor, marca: nome } : faltar(definicao.falta(c, caminho));
}

/** Um parágrafo todo em negrito, que no regulamento é o título do que vem logo
 *  a seguir e que o `arrumar` não fez título por ter uma marca lá dentro: a
 *  categoria do recheio (`**{{CATEGORIA_DO_RECHEIO}}**`), por cima da tabela
 *  dela, ou da falta quando a categoria não tem artigos. Os títulos das
 *  secções, sem marcas, já o `arrumar` os faz títulos; e o do documento, que
 *  tem uma, passou a título antes (`comOTitulo`). Vai com o princípio do bloco
 *  seguinte (`comOSeguinte`), e não fica sozinho no fundo de uma página. */
function todoEmNegrito(conteudo: Peca[]): boolean {
  const nos = conteudo.filter((p) => !(p.tipo === "texto" && !p.texto.trim()));
  return nos.length === 1 && nos[0].tipo === "forte";
}

/* --------------------------------------------------------------------------
   A ficha da casa
   ------------------------------------------------------------------------ */

/** A "Ficha da casa", no sítio da marca `{{FICHA_DA_CASA}}`, antes do quadro
 *  de correspondência: o que o ponto 1.8 diz que se apresenta ao Arrendatário
 *  "no momento da entrada", escrito casa a casa. **Gerada a partir dos dados, e
 *  não do modelo**: nenhum texto dela é lido como Markdown.
 *
 *  - **Numa casa por quartos**: a casa (o nome, a morada, a água quente, que é o
 *    que decide qual das regras do 6.1 vale, o dia da limpeza, o grupo de
 *    residentes e, quando a há, a videovigilância, que o 8.4 manda indicar à
 *    entrada); e cada espaço ou equipamento comum, pela ordem da casa, com um
 *    título seu e o que dele se sabe — o que é, onde fica, o que tem, a
 *    capacidade, como se reserva (os blocos, o horário, o limite e a
 *    antecedência quando não é a semana do 5.4) e a nota.
 *  - **Numa casa inteira**: o nome, a morada e a tipologia.
 *
 *  A morada vai com a localidade e sem o código postal (`moradaComLocalidade`):
 *  as casas do seed já a escrevem com a terra no fim, e as criadas no "Nova
 *  casa" têm-na num campo à parte.
 *
 *  **O que é opcional e não está preenchido não se escreve, e não é falta**
 *  (notas do modelo, 2.3). Falta é o que a ficha tem de dizer: o nome e a
 *  morada da casa; a tipologia, numa casa inteira; o dia da limpeza, quando a
 *  limpeza semanal é um dos serviços da taxa — o 13.2 deixa-o para a entrada,
 *  e é aqui que a entrada o diz —; o grupo de residentes; o nome de cada
 *  espaço; e, num espaço que se reserva, os blocos, e um limite que se
 *  consiga escrever. A lista está nas notas do modelo, com as frases.
 *
 *  À vista para o exemplo da ficha na lista das marcas (`modelos/marcas.ts`). */
export function fichaDaCasa(c: ContextoDoRegulamento, faltas: Falta[]): BlocoDoDocumento[] {
  const { casa, regras, espacos } = c.fonte;
  const texto = (t: string): Peca => ({ tipo: "texto", texto: t });
  const marca = (campo: string) => `${MARCA_DA_FICHA}.${campo}`;
  const valor = (t: string, campo: string): Peca => ({ tipo: "valor", texto: t, marca: marca(campo) });
  const faltar = (frase: string, campo: string): Peca => {
    faltas.push({ frase, marca: marca(campo) });
    return { tipo: "falta", frase, marca: marca(campo) };
  };
  const ouFalta = (t: string | undefined, campo: string, frase: string) => (t ? valor(t, campo) : faltar(frase, campo));
  /* Uma linha da ficha: o rótulo em negrito e o valor. */
  const linha = (rotulo: string, conteudo: Peca): Peca[] => [{ tipo: "forte", filhos: [texto(`${rotulo}:`)] }, texto(" "), conteudo];
  const lista = (itens: Peca[][]): BlocoDoDocumento => ({ tipo: "lista", ordenada: false, itens });

  const saida: BlocoDoDocumento[] = [{ tipo: "titulo", papel: "seccao", conteudo: [texto("FICHA DA CASA")] }];
  const daCasa: Peca[][] = [
    linha("Casa", ouFalta(limpo(casa.nome), "nome", "Falta o nome da casa")),
    linha("Morada", ouFalta(limpo(moradaComLocalidade(casa)), "morada", "Falta a morada da casa")),
  ];

  if (casa.regime === "inteira" || !regras) {
    daCasa.push(linha("Tipologia", ouFalta(limpo(casa.tipologia), "tipologia", "Falta a tipologia da casa")));
    return [...saida, lista(daCasa)];
  }

  daCasa.push(linha("Água quente", valor(regras.aguaQuente === "instantanea"
    ? "por sistema instantâneo ou individual"
    : "por acumulação, com termoacumulador partilhado por toda a casa", "aguaQuente")));
  if (regras.servicos.includes("limpeza")) {
    const dia = DIAS_DA_SEMANA.find((d) => d.id === regras.diaDaLimpeza);
    const quando = dia ? `semanal, ${/-feira$/.test(dia.nome) ? "à" : "ao"} ${dia.nome}` : undefined;
    daCasa.push(linha("Limpeza das zonas comuns",
      ouFalta(quando, "diaDaLimpeza", "Falta o dia da limpeza semanal das zonas comuns")));
  }
  daCasa.push(linha("Grupo de residentes",
    ouFalta(limpo(regras.grupoDeResidentes), "grupoDeResidentes", "Falta o grupo de residentes da casa")));
  if (regras.videovigilancia.existe && limpo(regras.videovigilancia.onde)) {
    daCasa.push(linha("Videovigilância", valor(limpo(regras.videovigilancia.onde)!, "videovigilancia")));
  }
  saida.push({ tipo: "titulo", papel: "clausula", conteudo: [texto("A casa")] }, lista(daCasa));

  espacos.forEach((zona, i) => {
    const campo = (nome: string) => `espacos.${i + 1}.${nome}`;
    const nome = limpo(zona.nome);
    saida.push({
      tipo: "titulo",
      papel: "clausula",
      conteudo: [nome ? valor(nome, campo("nome")) : faltar("Falta o nome de um espaço comum", campo("nome"))],
    });
    const itens: Peca[][] = [];
    const descricao = limpo(zona.descricao);
    if (descricao) itens.push([valor(descricao, campo("descricao"))]);
    const onde = limpo(zona.localizacao);
    if (onde) itens.push(linha("Onde", valor(onde, campo("localizacao"))));
    const tem = zona.tem.flatMap((t) => limpo(t) ?? []);
    if (tem.length > 0) itens.push(linha("Tem", valor(listaEmTexto(tem, "e"), campo("tem"))));
    if (inteiroPositivo(zona.capacidade)) {
      itens.push(linha("Capacidade", valor(`${zona.capacidade} ${zona.capacidade === 1 ? "pessoa" : "pessoas"}`, campo("capacidade"))));
    }
    itens.push(linha("Reserva", comoSeReserva(zona, nome, campo, valor, faltar)));
    const nota = limpo(zona.nota);
    if (nota) itens.push(linha("Nota", valor(nota, campo("nota"))));
    saida.push(lista(itens));
  });
  return saida;
}

/** "na aplicação, por 60, 90 ou 120 minutos, das 07h00 às 23h00", com o limite
 *  e a antecedência quando os há; ou "usa-se sem reserva". */
function comoSeReserva(
  zona: Zona,
  nome: string | undefined,
  campo: (nome: string) => string,
  valor: (t: string, campo: string) => Peca,
  faltar: (frase: string, campo: string) => Peca,
): Peca {
  if (!zona.reservavel) return valor("usa-se sem reserva", campo("reservavel"));
  const blocos = zona.blocos.filter(inteiroPositivo);
  const daZona = nome ? doNome(nome) : "de um espaço";
  if (blocos.length === 0) return faltar(`Faltam os blocos de reserva ${daZona}`, campo("blocos"));
  const { abre, fecha } = regimeDaZona(zona);
  const hora = (minutos: number) => horaEmTexto(aHora(minutos)) ?? aHora(minutos);
  const partes = [`na aplicação, por ${blocosEmTexto(blocos)}, das ${hora(abre)} às ${hora(fecha)}`];
  if (zona.limite) {
    const limite = limiteEmTexto(zona.limite);
    if (!limite) return faltar(`O limite de utilizações ${daZona} não se conta assim`, campo("limite"));
    partes.push(limite);
  }
  const antecedencia = antecedenciaDe(zona);
  if (antecedencia !== ANTECEDENCIA_POR_OMISSAO && inteiroPositivo(antecedencia)) {
    partes.push(`com até ${antecedencia} ${antecedencia === 1 ? "dia" : "dias"} de antecedência`);
  }
  return valor(partes.join(", "), campo("reserva"));
}

/* ==========================================================================
   O ANEXO DO CONTRATO
   ========================================================================== */

/** O que o contrato leva no fim, no PDF: o regulamento da casa, a começar numa
 *  página nova, com o número do anexo à cabeça: só "ANEXO I" ou "ANEXO III", e
 *  não "ANEXO III | REGULAMENTO INTERNO", à maneira dos outros anexos dos
 *  modelos de casa inteira, porque o título do regulamento vem logo a seguir e
 *  ficava escrito duas vezes. A cabeça é um título de secção, e o resto é o
 *  regulamento tal como sai sozinho no endereço da casa (notas do modelo,
 *  secção 5).
 *
 *  **Sem `regulamento`, o anexo diz que falta**, no sítio dele e nas faltas: é
 *  um contrato que diz que o regulamento vai anexo (decisão 2: todos o levam),
 *  e um PDF que acabasse no contrato escondia que não foi. O número do anexo
 *  sai do modelo que o contrato pede — o de quarto para um quarto, o de casa
 *  inteira para a casa.
 *
 *  **O modelo do regulamento é o que o contrato fixou** ao ser gerado
 *  (`dados.modelos`, o mesmo de onde sai o do contrato), e não o de hoje: o
 *  anexo é parte do contrato, e não muda de texto quando a organização troca o
 *  modelo. Os dados da casa e da organização são os de hoje, como sempre foram. */
export type AnexoDoContrato = {
  anexo: string;
  blocos: BlocoDoDocumento[];
  faltas: Falta[];
};

/** A frase do anexo que não veio. */
export const FALTA_O_REGULAMENTO = "Falta o regulamento interno da casa, que vai anexo a este contrato";

export function anexoDoContrato(c: {
  dados: Pick<DadosDoDocumento, "unidade" | "modelos">;
  regulamento?: FonteDoRegulamento;
}): AnexoDoContrato {
  const cabeca = (anexo: string): BlocoDoDocumento => ({
    tipo: "titulo", papel: "seccao", conteudo: [{ tipo: "texto", texto: `ANEXO ${anexo}` }],
  });
  if (c.regulamento) {
    const r = preencherRegulamento(c.regulamento, c.dados.modelos);
    return { anexo: r.anexo, blocos: [cabeca(r.anexo), ...r.blocos], faltas: r.faltas };
  }
  const regime = c.dados.unidade.tipo === "casa" ? "inteira" : "quartos";
  const anexo = numeroDoAnexo(modeloDoRegulamento(regime, c.dados.modelos));
  const falta: Falta = { frase: FALTA_O_REGULAMENTO, marca: "REGULAMENTO" };
  return {
    anexo,
    blocos: [
      cabeca(anexo),
      { tipo: "paragrafo", alinea: false, conteudo: [{ tipo: "falta", frase: falta.frase, marca: "REGULAMENTO" }] },
    ],
    faltas: [falta],
  };
}

/** O que falta ao contrato e ao regulamento que vai anexo, sem repetições e
 *  pela ordem do PDF: é o que trava o "Enviar para assinatura", que manda o
 *  ficheiro inteiro. Põe no lugar do `faltasDoDocumento` quem tiver o
 *  regulamento da casa. */
export function faltasDoContratoComOAnexo(c: { dados: DadosDoDocumento; regulamento?: FonteDoRegulamento }): Falta[] {
  const todas = [...preencherDocumento(c.dados).faltas, ...anexoDoContrato(c).faltas];
  const vistas = new Set<string>();
  return todas.filter((f) => (vistas.has(f.frase) ? false : (vistas.add(f.frase), true)));
}
