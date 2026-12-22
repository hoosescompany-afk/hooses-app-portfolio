import type { Casa, DocumentoDeIdentificacao, Inquilino, TipoDeUnidade, Unidade } from "../dados/seed";
import { eurosParaEscrever, lerEuros } from "../contratacao/preparacao";
import { ESTADOS_CIVIS, nifValido } from "../contratacao/formularioDoConvite";
import { fimDoPrazo } from "../contratacao/importados";
import { semAcentos } from "../contratacao/leituraDoContrato";
import type { ContratoLido, TitularLido } from "../contratacao/leituraDoContrato";
import type { PassoDaImportacao, PedidoDeImportacao, ProblemaDaImportacao } from "../contratacao/importados";

/** O "Importar contrato" como está escrito nos campos, e a leitura dele para o
 *  pedido que a loja confere (`PedidoDeImportacao`, em
 *  `contratacao/importados.ts`). É o par de `FolhaDeImportar.tsx`, como o
 *  `escritaDaCasa.ts` é da nova casa: fica fora do componente para se provar
 *  num script sem browser, e porque um ficheiro de componentes que exporte
 *  funções soltas perde o recarregamento rápido do Vite.
 *
 *  **As regras não vivem aqui.** O que falta, o que está mal escrito, a
 *  sobreposição e o email de outra pessoa dizem-se em `importados.ts`, com as
 *  frases de lá; aqui só se passa do texto dos campos aos valores do pedido,
 *  de maneira que essas frases sirvam. Um campo vazio é `null` — "Falta a
 *  renda" —, e um que não se lê é `NaN`, que as regras recusam como valor mal
 *  escrito: "1.2.3" na renda não é a falta dela.
 *
 *  A única regra que é só do formulário é o algarismo de controlo do NIF
 *  (`problemasDoFormulario`), que a loja deixa ao campo de propósito. */

/* --- O que se escreve ------------------------------------------------------------------ */

/** Um titular como está nos campos. Tudo texto, e os opcionais sempre lá, em
 *  branco enquanto não se escrevem: é o `TitularDaImportacao` com os opcionais
 *  todos presentes, e passa-se à loja tal e qual. `chave` é só da folha — a
 *  `key` da linha e o que se lembra de cada campo deixado —, para tirar um
 *  titular do meio não passar os erros dele ao de baixo. */
export type TitularEscrito = {
  chave: number;
  nome: string;
  nif: string;
  email: string;
  telemovel: string;
  documento: { tipo: DocumentoDeIdentificacao["tipo"] | ""; numero: string; validade: string };
  estadoCivil: string;
  naturalidade: string;
  /** "AAAA-MM-DD", do campo de data. */
  dataNascimento: string;
  emergencia: { nome: string; relacao: string; telemovel: string };
};

/** Como se escreve o prazo: em meses, ou pelo dia em que o contrato acaba. Um
 *  contrato diz uma das duas, e o gestor copia a que lá está. */
export type PrazoPor = "duracao" | "fim";

/** Os campos todos da folha. As datas em "AAAA-MM-DD", dos campos de data; os
 *  valores em euros e os meses em texto, como se escrevem ("950", "1 200,50").
 *
 *  A devolução da caução só conta com `devolvida` ligada e quando pode ter
 *  acontecido — o contrato já acabou e a caução não é zero
 *  (`devolucaoPossivel`) —, e por isso desligar a caixa não apaga o que se
 *  escreveu nela. */
export type ImportacaoEscrita = {
  ficheiro: File | null;
  unidadeId: string;
  celebradoEm: string;
  inicio: string;
  prazoPor: PrazoPor;
  duracaoMeses: string;
  fim: string;
  rendaHabitacional: string;
  provisaoDeConsumos: string;
  taxaDeServicos: string;
  caucao: string;
  /** "A caução não foi cobrada" (pedido do Bruno a 11 de novembro de 2026):
   *  sobrepõe-se ao que o contrato escreve. Ligada, o contrato entra sem
   *  caução — zero, sem dia em que se recebeu nem devolução —, e o valor que
   *  está no campo fica só para se ver o que o papel dizia. */
  caucaoNaoCobrada: boolean;
  caucaoRecebidaEm: string;
  devolvida: boolean;
  devolvidaEm: string;
  valorDevolvido: string;
  motivoDaRetencao: string;
  comunicadoAsFinancas: string;
  /** Se o contrato diz que se renova sozinho no termo. Desligada por omissão:
   *  os modelos da Hooses afastam-no, e um contrato de fora só o tem quando o
   *  escreve. */
  renovaAutomaticamente: boolean;
  titulares: TitularEscrito[];
};

/** Um titular em branco. A chave é de quem o acrescenta, que sabe as que já
 *  há. */
export const titularEmBranco = (chave: number): TitularEscrito => ({
  chave,
  nome: "",
  nif: "",
  email: "",
  telemovel: "",
  documento: { tipo: "", numero: "", validade: "" },
  estadoCivil: "",
  naturalidade: "",
  dataNascimento: "",
  emergencia: { nome: "", relacao: "", telemovel: "" },
});

/** A folha ao abrir: tudo em branco e um titular, que é o mínimo. Sem nada
 *  proposto — nem a renda que a unidade pede, nem doze meses —, ao contrário do
 *  "Novo contrato": aqui os valores são os de um papel que já está assinado, e
 *  um valor proposto que se deixasse ficar por engano era um contrato falso. */
export const importacaoEmBranco = (): ImportacaoEscrita => ({
  ficheiro: null,
  unidadeId: "",
  celebradoEm: "",
  inicio: "",
  prazoPor: "duracao",
  duracaoMeses: "",
  fim: "",
  rendaHabitacional: "",
  provisaoDeConsumos: "",
  taxaDeServicos: "",
  caucao: "",
  caucaoNaoCobrada: false,
  caucaoRecebidaEm: "",
  devolvida: false,
  devolvidaEm: "",
  valorDevolvido: "",
  motivoDaRetencao: "",
  comunicadoAsFinancas: "",
  renovaAutomaticamente: false,
  titulares: [titularEmBranco(0)],
});

/* --- Ler os campos ------------------------------------------------------------------- */

/** Um valor em euros como se escreveu: `null` em branco, `NaN` quando não se
 *  lê (`lerEuros` é a mesma leitura do "Novo contrato"). */
export function lerValor(texto: string): number | null {
  if (!texto.trim()) return null;
  return lerEuros(texto) ?? Number.NaN;
}

/** Meses inteiros, como se escreveram: `null` em branco, `NaN` quando não são
 *  um número inteiro. Até três algarismos, que os trinta anos são 360. */
export function lerMeses(texto: string): number | null {
  const t = texto.trim();
  if (!t) return null;
  return /^\d{1,3}$/.test(t) ? Number(t) : Number.NaN;
}

/** O prazo que os campos dizem, pela forma escolhida. */
const prazoEscrito = (e: ImportacaoEscrita): PedidoDeImportacao["prazo"] =>
  (e.prazoPor === "fim" ? { fim: e.fim } : { duracaoMeses: lerMeses(e.duracaoMeses) });

/** O último dia do contrato, quando o início e o prazo já se lêem; "" quando
 *  não. É o "Termina a" da dica da duração e o que decide se a devolução da
 *  caução se pode registar. */
export const fimEscrito = (e: ImportacaoEscrita) => fimDoPrazo(e.inicio, prazoEscrito(e));

/** Se a caução pode já ter sido devolvida: há caução (o que se escreveu não é
 *  zero, e foi cobrada) e o contrato já acabou. É quando a caixa da devolução aparece. Antes
 *  disso, uma devolução seria recusada pelas regras ("só se devolve depois de o
 *  contrato acabar"), num campo que a pessoa não tinha por que ver. */
export function devolucaoPossivel(e: ImportacaoEscrita, hoje: string): boolean {
  if (e.caucaoNaoCobrada) return false;
  const caucao = lerValor(e.caucao);
  const fim = fimEscrito(e);
  return caucao !== null && !Number.isNaN(caucao) && caucao > 0 && fim !== "" && fim <= hoje;
}

/** Se o contrato entra sem caução: a caução é zero, como se escreveu, ou não foi
 *  cobrada. Sem caução não há dia em que tenha sido recebida, e o campo desse
 *  dia sai. */
export const semCaucao = (e: ImportacaoEscrita) => e.caucaoNaoCobrada || lerValor(e.caucao) === 0;

/** O pedido que os campos dizem, para a loja conferir e importar.
 *
 *  `tipo` é o da unidade escolhida: **numa casa inteira só há a renda**, como no
 *  "Novo contrato" — a água e a luz estão em nome de quem arrenda, e os campos
 *  das outras rubricas nem aparecem —, e o que lá ficou escrito de um quarto
 *  escolhido antes não conta. Num quarto, uma rubrica em branco é zero: o
 *  contrato não a tem. */
export function pedidoDaImportacao(
  e: ImportacaoEscrita,
  tipo: TipoDeUnidade | undefined,
  hoje: string,
): PedidoDeImportacao {
  const casa = tipo === "casa";
  return {
    ficheiro: e.ficheiro,
    unidadeId: e.unidadeId,
    celebradoEm: e.celebradoEm,
    inicio: e.inicio,
    prazo: prazoEscrito(e),
    rendaHabitacional: lerValor(e.rendaHabitacional),
    provisaoDeConsumos: casa ? 0 : lerValor(e.provisaoDeConsumos),
    taxaDeServicos: casa ? 0 : lerValor(e.taxaDeServicos),
    caucao: e.caucaoNaoCobrada ? 0 : lerValor(e.caucao),
    caucaoRecebidaEm: semCaucao(e) ? "" : e.caucaoRecebidaEm,
    ...(e.devolvida && devolucaoPossivel(e, hoje)
      ? { caucaoDevolvida: { data: e.devolvidaEm, valor: lerValor(e.valorDevolvido), motivo: e.motivoDaRetencao } }
      : {}),
    comunicadoAsFinancas: e.comunicadoAsFinancas,
    ...(e.renovaAutomaticamente ? { renovaAutomaticamente: true } : {}),
    /* Sem a chave, que é só da folha. */
    titulares: e.titulares.map(({ chave: _chave, ...t }) => t),
  };
}

/* --- O que só o formulário diz --------------------------------------------------------- */

const algarismos = (texto: string) => texto.replace(/\D/g, "");
const arrumado = (email: string) => email.trim().toLowerCase();

/** O que o formulário acrescenta às regras da loja: o algarismo de controlo do
 *  NIF, que a loja deixa ao campo (`nifValido`, a regra do convite).
 *
 *  Só num NIF que as regras já aceitam — nove algarismos —, para não dizer duas
 *  coisas do mesmo campo. **E não no de quem já está nos Inquilinos com esse
 *  mesmo NIF**, reconhecido pelo email: esse a app já o tem, e recusá-lo aqui
 *  impedia de importar o contrato de uma pessoa que já lá está. Os NIF do seed
 *  são inválidos de propósito (`seed.ts`), e são esses os casos. */
export function problemasDoFormulario(
  pedido: Pick<PedidoDeImportacao, "titulares">,
  daLoja: readonly ProblemaDaImportacao[],
  pessoas: readonly Pick<Inquilino, "email" | "nif">[],
): ProblemaDaImportacao[] {
  const problemas: ProblemaDaImportacao[] = [];
  pedido.titulares.forEach((t, i) => {
    const nif = algarismos(t.nif);
    if (nif.length !== 9 || nifValido(nif)) return;
    if (daLoja.some((p) => p.passo === "titulares" && p.titular === i && p.campo === "nif")) return;
    const jaEsta = pessoas.some((p) => arrumado(p.email) === arrumado(t.email) && algarismos(p.nif ?? "") === nif);
    if (jaEsta) return;
    const de = t.nome.trim() ? `de ${t.nome.trim()}` : `do ${i + 1}.º titular`;
    problemas.push({
      passo: "titulares",
      campo: "nif",
      titular: i,
      frase: `O NIF ${de} não confere com o algarismo de controlo. Confirme os nove algarismos no contrato.`,
    });
  });
  return problemas;
}

/** Os problemas todos, pela ordem dos passos e, em cada passo, com os do
 *  formulário a seguir aos da loja. */
export function juntarProblemas(
  daLoja: readonly ProblemaDaImportacao[],
  doFormulario: readonly ProblemaDaImportacao[],
): ProblemaDaImportacao[] {
  const ordem: PassoDaImportacao[] = ["ficheiro", "unidade", "condicoes", "titulares"];
  return ordem.flatMap((passo) => [
    ...daLoja.filter((p) => p.passo === passo),
    ...doFormulario.filter((p) => p.passo === passo),
  ]);
}

/* --- Onde se diz cada problema ------------------------------------------------------- */

/** O campo de cada problema, como a folha o lembra: o do pedido, e nos
 *  titulares a chave da linha à frente ("3:email"). É o que se marca quando se
 *  sai de um campo, para o erro dele aparecer, e o que se procura para o
 *  mostrar junto ao campo. */
export const chaveDoCampo = (campo: string, titular?: TitularEscrito) =>
  (titular ? `${titular.chave}:${campo}` : campo);

/** A frase de um campo, a primeira, ou `undefined` quando o campo está certo. */
export function fraseDoCampo(
  problemas: readonly ProblemaDaImportacao[],
  campo: string,
  titular?: number,
): string | undefined {
  return problemas.find((p) => p.campo === campo && p.titular === titular)?.frase;
}

/** Os campos que cada passo mostra, com o que aparece e desaparece: um
 *  problema de um campo que não está à vista diz-se numa nota no fim do passo,
 *  para nenhum ficar por dizer — um passo que não deixa seguir sem dizer porquê
 *  é um beco. */
export function camposAVista(
  passo: PassoDaImportacao,
  e: ImportacaoEscrita,
  tipo: TipoDeUnidade | undefined,
  hoje: string,
): readonly string[] {
  switch (passo) {
    case "ficheiro": return ["ficheiro"];
    case "unidade": return ["unidadeId"];
    case "condicoes": return [
      "celebradoEm", "inicio", "prazo", "rendaHabitacional",
      ...(tipo === "casa" ? [] : ["provisaoDeConsumos", "taxaDeServicos"]),
      "caucao",
      ...(semCaucao(e) ? [] : ["caucaoRecebidaEm"]),
      ...(devolucaoPossivel(e, hoje) ? ["caucaoDevolvida"] : []),
      "comunicadoAsFinancas",
    ];
    case "titulares": return [
      "nome", "nif", "email", "telemovel", "documento", "estadoCivil", "naturalidade", "dataNascimento", "emergencia",
      "empresa",
    ];
  }
}

/** Os problemas de um passo que não têm campo à vista onde se dizerem. */
export const problemasSemCampo = (
  problemas: readonly ProblemaDaImportacao[],
  passo: PassoDaImportacao,
  e: ImportacaoEscrita,
  tipo: TipoDeUnidade | undefined,
  hoje: string,
) => {
  const campos = camposAVista(passo, e, tipo, hoje);
  return problemas.filter((p) => p.passo === passo && !campos.includes(p.campo));
};

/** Se os opcionais de um titular têm alguma coisa escrita: quando têm, ficam à
 *  vista, mesmo que se tenha fechado a caixa — o que está escrito vai no
 *  contrato, e um erro neles tem de se ver. */
export function temOpcionais(t: TitularEscrito): boolean {
  return [
    t.documento.tipo, t.documento.numero, t.documento.validade, t.estadoCivil, t.naturalidade, t.dataNascimento,
    t.emergencia.nome, t.emergencia.relacao, t.emergencia.telemovel,
  ].some((v) => v.trim() !== "");
}

/** Se o ficheiro escolhido é uma fotografia, e não um PDF: pelo tipo que o
 *  browser diz ou, quando não diz — uma fotografia HEIC do iPhone, às vezes —,
 *  pela extensão. É o que a barra dos passos e o ícone do ficheiro escrevem. */
export const eImagem = (f: File) =>
  f.type.startsWith("image/") || (!f.type && /\.(jpe?g|png|heic|heif|webp)$/i.test(f.name));

/** "1 mês", "6 meses", "24 meses": a duração de um importado pode ser de um
 *  mês, ao contrário da do "Novo contrato", que começa nos doze. */
export const textoDaDuracao = (meses: number) => (meses === 1 ? "1 mês" : `${meses} meses`);

/* --- O que se leu do contrato ---------------------------------------------------------- */

/** Uma unidade como a leitura precisa dela: a casa, para a achar pela morada,
 *  e o nome, para achar o quarto. É a `LinhaDeUnidade` da gestão. */
export type UnidadeParaLer = {
  casa: Pick<Casa, "id" | "nome" | "morada" | "codigoPostal" | "localidade">;
  unidade: Pick<Unidade, "id" | "nome" | "tipo">;
};

/** O que a leitura do PDF põe na folha, e o que diz dela no passo do ficheiro.
 *  `lidos` são as linhas do resumo (o que se leu, por extenso); `porLer` o que
 *  o contrato não disse e a importação pede; `avisos` o que se leu e não se
 *  usou, com a razão. */
export type LeituraNaFolha = {
  escrita: Partial<ImportacaoEscrita>;
  titulares: Omit<TitularEscrito, "chave">[];
  porLer: string[];
  avisos: string[];
  /** As chaves que os titulares lidos ganharam na folha, pela ordem deles: é
   *  por elas que a leitura seguinte sabe quais limpar. Põe-nas o
   *  `aplicarLeitura`. */
  chaves?: number[];
};

const soLetrasEAlgarismos = (texto: string) => semAcentos(texto).replace(/[^a-z0-9]+/g, " ").trim();

/** A casa de que o contrato fala, pela morada do locado: o código postal e a
 *  rua com o número. Só uma, e só quando uma delas bate; duas casas com o mesmo
 *  peso não se distinguem, e a unidade escolhe-se à mão. O código postal
 *  compara-se inteiro com os que a morada escreve ("2830-326", "2830 - 326"), e
 *  não nos algarismos todos da morada colados, onde a porta e o código davam
 *  outro ("28, 3000-123" tem "2830001"). */
function casaDoContrato(morada: string | undefined, linhas: readonly UnidadeParaLer[]) {
  return casaPelaMorada(morada, [...new Map(linhas.map((l) => [l.casa.id, l.casa])).values()]);
}

/** A regra de `casaDoContrato` para qualquer lista de casas: serve também a
 *  factura lida pela IA (`faturas/leitura.ts`). */
export function casaPelaMorada<C extends { id: string; morada: string; codigoPostal: string }>(
  morada: string | undefined,
  casas: readonly C[],
): C | undefined {
  if (!morada) return undefined;
  const lida = soLetrasEAlgarismos(morada);
  const codigosLidos = new Set([...morada.matchAll(/(?<!\d)(\d{4})\s?-\s?(\d{3})(?!\d)/g)].map((m) => `${m[1]}${m[2]}`));
  const pesos = casas.map((casa) => {
    let peso = 0;
    const codigo = casa.codigoPostal.replace(/\D/g, "");
    if (codigo.length === 7 && codigosLidos.has(codigo)) peso += 3;
    const rua = soLetrasEAlgarismos(casa.morada.split(",")[0] ?? "");
    if (rua.length >= 6 && ` ${lida} `.includes(` ${rua} `)) peso += 3;
    return { casa, peso };
  });
  const maior = Math.max(0, ...pesos.map((p) => p.peso));
  const comOMaior = pesos.filter((p) => p.peso === maior);
  return maior >= 3 && comOMaior.length === 1 ? comOMaior[0].casa : undefined;
}

/** O número de um quarto, como se escreve: "Q1", "Quarto 1", "quarto n.º 1". */
const numeroDoQuarto = (nome: string) => /(\d+)/.exec(nome)?.[1];

/** A unidade do contrato: a casa pela morada e, nela, o quarto pelo nome (ou
 *  pelo número, "Q1" é o "Quarto 1"), ou a casa inteira. */
export function unidadeDoContrato(lido: ContratoLido, linhas: readonly UnidadeParaLer[]): UnidadeParaLer | undefined {
  const casa = casaDoContrato(lido.morada, linhas);
  if (!casa) return undefined;
  const daCasa = linhas.filter((l) => l.casa.id === casa.id);
  const inteira = daCasa.find((l) => l.unidade.tipo === "casa");
  if (inteira) return lido.tipo === "quarto" ? undefined : inteira;
  if (!lido.quarto) return undefined;
  const nome = soLetrasEAlgarismos(lido.quarto).replace(/ /g, "");
  const peloNome = daCasa.filter((l) => soLetrasEAlgarismos(l.unidade.nome).replace(/ /g, "") === nome);
  if (peloNome.length === 1) return peloNome[0];
  const numero = numeroDoQuarto(lido.quarto);
  const peloNumero = numero ? daCasa.filter((l) => numeroDoQuarto(l.unidade.nome) === numero) : [];
  return peloNumero.length === 1 ? peloNumero[0] : undefined;
}

/** "123456789" → "123 456 789", como a app escreve um NIF. */
const nifEscrito = (nif: string) => `${nif.slice(0, 3)} ${nif.slice(3, 6)} ${nif.slice(6)}`;

/** Um titular lido, nos campos da folha. O documento só vai com o tipo, o
 *  número e a validade, que a ficha guarda juntos: a meio, a importação
 *  recusava-o, e o que se leu diz-se num aviso. */
function titularDaLeitura(t: TitularLido, i: number, avisos: string[]): Omit<TitularEscrito, "chave"> {
  const quem = t.nome ?? `o ${i + 1}.º titular`;
  const doc = t.documento;
  const docInteiro = doc?.tipo && doc.numero && doc.validade;
  if (doc?.tipo && doc.numero && !doc.validade) {
    avisos.push(`O contrato diz o ${doc.tipo.toLowerCase()} de ${quem} (n.º ${doc.numero}), mas não a validade, que a ficha `
      + "guarda com o documento. Ficou de fora: escreva-o nos dados opcionais do titular, se souber a validade.");
  }
  if (t.estadoCivilPorEscolher) {
    avisos.push(`O contrato diz "${t.estadoCivilPorEscolher}" no estado civil de ${quem}: escolha-o nos dados opcionais, se o souber.`);
  }
  return {
    nome: t.nome ?? "",
    nif: t.nif ? nifEscrito(t.nif) : "",
    email: t.email ?? "",
    telemovel: t.telemovel ?? "",
    documento: docInteiro
      ? { tipo: doc.tipo!, numero: doc.numero!, validade: doc.validade! }
      : { tipo: "", numero: "", validade: "" },
    estadoCivil: t.estadoCivil && ESTADOS_CIVIS.includes(t.estadoCivil) ? t.estadoCivil : "",
    naturalidade: t.naturalidade ?? "",
    dataNascimento: t.dataNascimento ?? "",
    emergencia: { nome: "", relacao: "", telemovel: "" },
  };
}

/** O que se leu do contrato, nos campos da folha: a unidade achada entre as da
 *  organização, as datas (o prazo pelo último dia que o contrato escreve, ou em
 *  meses quando só diz a duração), os valores, a caução (recebida
 *  no dia da assinatura quando o contrato o diz) e os titulares. */
export function escritaDoContratoLido(lido: ContratoLido, linhas: readonly UnidadeParaLer[]): LeituraNaFolha {
  const escrita: Partial<ImportacaoEscrita> = {};
  const porLer: string[] = [];
  const avisos: string[] = [];

  const unidade = unidadeDoContrato(lido, linhas);
  if (unidade) escrita.unidadeId = unidade.unidade.id;
  else {
    porLer.push("a unidade");
    if (lido.morada) {
      avisos.push(`O contrato fala de ${lido.morada}${lido.quarto ? `, ${lido.quarto}` : ""}, e não se achou a unidade `
        + "entre as das suas casas: escolha-a no passo seguinte.");
    }
  }
  const casaInteira = (unidade?.unidade.tipo ?? (lido.tipo === "casa" ? "casa" : "quarto")) === "casa";

  if (lido.celebradoEm) escrita.celebradoEm = lido.celebradoEm;
  else porLer.push("o dia em que se celebrou");
  if (lido.inicio) escrita.inicio = lido.inicio;
  else porLer.push("o início");

  /* O prazo pelo último dia, quando o contrato o escreve: é o que está no
     papel, e fica igual se a gestão mexer no início (um inquilino que entra
     uns dias depois do que o contrato diz). */
  if (lido.fim) {
    Object.assign(escrita, { prazoPor: "fim", fim: lido.fim, duracaoMeses: "" });
  } else if (lido.duracaoMeses) {
    Object.assign(escrita, { prazoPor: "duracao", duracaoMeses: String(lido.duracaoMeses), fim: "" });
  } else porLer.push("o prazo");

  if (lido.rendaHabitacional !== undefined) escrita.rendaHabitacional = eurosParaEscrever(lido.rendaHabitacional);
  else porLer.push("a renda");
  if (!casaInteira) {
    if (lido.provisaoDeConsumos !== undefined) escrita.provisaoDeConsumos = eurosParaEscrever(lido.provisaoDeConsumos);
    if (lido.taxaDeServicos !== undefined) escrita.taxaDeServicos = eurosParaEscrever(lido.taxaDeServicos);
  }
  if (lido.caucao !== undefined) {
    escrita.caucao = eurosParaEscrever(lido.caucao);
    if (lido.caucao > 0 && lido.caucaoNaAssinatura && lido.celebradoEm) escrita.caucaoRecebidaEm = lido.celebradoEm;
  } else porLer.push("a caução");
  if (lido.renovaAutomaticamente) escrita.renovaAutomaticamente = true;

  const titulares = lido.titulares.map((t, i) => titularDaLeitura(t, i, avisos));
  if (titulares.length === 0) porLer.push("os titulares");
  titulares.forEach((t, i) => {
    const de = t.nome ? `de ${t.nome}` : `do ${i + 1}.º titular`;
    if (!t.nome) porLer.push(`o nome do ${i + 1}.º titular`);
    if (!t.nif) porLer.push(`o NIF ${de}`);
    if (!t.email) porLer.push(`o email ${de}`);
    if (!t.telemovel) porLer.push(`o telemóvel ${de}`);
  });
  return { escrita, titulares, porLer, avisos: [...avisos, ...lido.avisos] };
}

/** Os campos que uma leitura escreveu, para a seguinte os poder limpar sem
 *  tocar no que a gestão escreveu entretanto. */
const CAMPOS_DA_LEITURA = [
  "unidadeId", "celebradoEm", "inicio", "prazoPor", "duracaoMeses", "fim", "rendaHabitacional",
  "provisaoDeConsumos", "taxaDeServicos", "caucao", "caucaoRecebidaEm", "renovaAutomaticamente",
] as const;

const semChave = ({ chave: _chave, ...t }: TitularEscrito) => t;
const iguais = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Os campos de um titular que a leitura escreve, para os limpar um a um. */
const CAMPOS_DO_TITULAR = [
  "nome", "nif", "email", "telemovel", "documento", "estadoCivil", "naturalidade", "dataNascimento", "emergencia",
] as const;

/** Um titular só com o que a gestão escreveu por cima da leitura: cada campo
 *  igual ao lido volta a branco. `undefined` quando fica todo em branco, que é
 *  um titular que só a leitura pôs lá. */
function semOQueSeLeu(t: TitularEscrito, lido: Omit<TitularEscrito, "chave">): TitularEscrito | undefined {
  const branco = titularEmBranco(t.chave);
  const limpo: TitularEscrito = { ...t };
  for (const campo of CAMPOS_DO_TITULAR) {
    if (iguais(t[campo], lido[campo])) Object.assign(limpo, { [campo]: branco[campo] });
  }
  return iguais(semChave(limpo), semChave(branco)) ? undefined : limpo;
}

/** A folha com a leitura de um ficheiro novo: o que a leitura anterior tinha
 *  escrito e ninguém mudou volta a branco, campo a campo, também nos titulares
 *  (um titular lido de que a gestão não mudou nada sai; um em que escreveu
 *  alguma coisa fica só com o que ela escreveu), e por cima vai o que se leu
 *  agora. Os titulares lidos substituem os que lá estão; sem titulares lidos,
 *  ficam os que sobram, ou um em branco. `chave` é a primeira chave livre para
 *  os titulares, e volta a seguinte, com a leitura aplicada (com as chaves que
 *  os titulares dela ganharam), que é a que se guarda para a vez seguinte. */
export function aplicarLeitura(
  e: ImportacaoEscrita,
  anterior: LeituraNaFolha | null,
  nova: LeituraNaFolha,
  chave: number,
): { escrita: ImportacaoEscrita; proximaChave: number; leitura: LeituraNaFolha } {
  const branco = importacaoEmBranco();
  const limpa: ImportacaoEscrita = { ...e };
  /* As chaves dos titulares nunca se repetem: os erros e a caixa dos opcionais
     da folha são por chave, e um titular novo não herda os de outro. */
  let proxima = chave;
  if (anterior) {
    for (const campo of CAMPOS_DA_LEITURA) {
      if (campo in anterior.escrita && iguais(limpa[campo], anterior.escrita[campo])) {
        Object.assign(limpa, { [campo]: branco[campo] });
      }
    }
    const chaves = anterior.chaves ?? [];
    const ficam = limpa.titulares.flatMap((t) => {
      const j = chaves.indexOf(t.chave);
      if (j < 0 || !anterior.titulares[j]) return [t];
      const limpo = semOQueSeLeu(t, anterior.titulares[j]);
      return limpo ? [limpo] : [];
    });
    limpa.titulares = ficam.length > 0 ? ficam : [titularEmBranco(proxima++)];
  }
  const chaves = nova.titulares.map(() => proxima++);
  const titulares = nova.titulares.length > 0
    ? nova.titulares.map((t, i) => ({ ...t, chave: chaves[i] }))
    : limpa.titulares;
  return {
    escrita: { ...limpa, ...nova.escrita, titulares },
    proximaChave: proxima,
    leitura: { ...nova, chaves },
  };
}
