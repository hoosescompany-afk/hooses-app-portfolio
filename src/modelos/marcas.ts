import type { EntidadeGestora, FonteDoRegulamento } from "../dados/seed";
import { casas, dadosDePagamento, fonteDoRegulamento, gestao, maximoDeTitulares, reservaveis, zonas } from "../dados/seed";
import { BLOCOS, MARCAS, MARCAS_DO_CODIGO, MODELOS, textoDoDocumento } from "../contratacao/documento";
import type {
  ContextoDoPreenchimento, DadosDoDocumento, DefinicaoDeMarca, EmpresaNoContrato, PessoaNoContrato, ProprietarioNoContrato,
} from "../contratacao/documento";
import {
  LEVA_DA_FICHA, LISTAS_DO_REGULAMENTO, MARCA_DA_FICHA, MARCAS_DO_REGULAMENTO, MODELOS_DO_REGULAMENTO, fichaDaCasa,
} from "../contratacao/regulamento";
import type { ContextoDoRegulamento, DefinicaoDaMarcaDoRegulamento } from "../contratacao/regulamento";
import type { DefinicaoDoLugar, LugarDoModelo } from "./lugares";
import { definicaoDoLugar } from "./lugares";

/** A lista das marcas de cada lugar, para quem escreve um modelo próprio — no
 *  Word dele, ou em Markdown (caderno de 11 de outubro de 2026, secção 1).
 *
 *  **Sai do código, e não se escreve à mão**: as marcas, o que escreve cada uma
 *  e os blocos são os das tabelas que preenchem os documentos (`MARCAS`,
 *  `MARCAS_DO_CODIGO` e `BLOCOS`, em `contratacao/documento.ts`;
 *  `MARCAS_DO_REGULAMENTO`, `LISTAS_DO_REGULAMENTO` e a ficha da casa, em
 *  `contratacao/regulamento.ts`), e **o exemplo de cada uma é o que o documento
 *  escreveria** com os dados de exemplo (`dadosDeExemplo`,
 *  `regulamentoDeExemplo`) — com as mesmas funções, as datas por extenso, os
 *  euros com o extenso. Uma marca nova numa tabela aparece aqui no mesmo dia;
 *  uma que mude de forma, também. Os blocos levam como exemplo o sítio onde o
 *  modelo da Hooses os usa.
 *
 *  As marcas que só servem de aviso nos modelos da Hooses (`soAviso`) não
 *  aparecem: num modelo próprio ficavam sempre por preencher. **E cada lugar só
 *  mostra as do seu arrendatário** (`arrendatario`, desde 11 de novembro de
 *  2026): as da empresa e dos residentes só nos dois lugares de empresa, e as da
 *  pessoa que arrenda (o estado civil, o NIF…) só nos quatro de pessoas.
 *
 *  **Pesado**, como a verificação: traz as tabelas e os modelos da Hooses.
 *  Carrega-se com a página das Definições. */

export type MarcaNaLista = {
  /** Como se escreve no modelo, pronta a copiar: `{{NOME_INQUILINO_1}}`; num
   *  bloco, a abertura e o fecho: `{{#COM_CONJUGE}} … {{/COM_CONJUGE}}`. */
  marca: string;
  /** O que escreve, e como. */
  escreve: string;
  /** O que o documento escreveria com os dados de exemplo; num bloco, o sítio
   *  onde o modelo da Hooses o usa, encurtado. Pode ter quebras de linha (as
   *  linhas de uma tabela). */
  exemplo: string;
  /** Um bloco, e não uma marca de um valor. */
  bloco?: true;
};

export type GrupoDeMarcas = {
  /** "O senhorio", "Os titulares", "O locado"… */
  nome: string;
  /** O que vale para o grupo todo, quando há. */
  nota?: string;
  marcas: MarcaNaLista[];
};

const comChavetas = (nome: string) => `{{${nome}}}`;
const SEM_EXEMPLO = "—";

/* --- Os dados de exemplo ------------------------------------------------------------
   Inventados, como os do seed, e com os NIF inválidos de propósito (o algarismo
   de controlo errado), para nunca serem os de uma pessoa. Completos: com eles,
   um modelo da Hooses não tem falta nenhuma, e um modelo próprio só tem as que
   forem dele. */

const PROPRIETARIA: ProprietarioNoContrato = {
  nome: "Helena Marques Duarte",
  estadoCivil: "casada sob o regime da comunhão de adquiridos",
  naturalidade: "Almada",
  dataNascimento: "1968-05-14",
  documento: { tipo: "Cartão de Cidadão", numero: "09876543" },
  nif: "187 654 320",
  morada: "Rua de exemplo 21, 2800-000 Almada",
  email: "helena.duarte@exemplo.pt",
  telemovel: "+351 91 000 00 01",
  conjuge: { nome: "Rui Duarte Pereira", documento: { tipo: "Cartão de Cidadão", numero: "08765432" }, nif: "176 543 219" },
};

const TITULARES: PessoaNoContrato[] = [
  {
    nome: "Inês Sousa Ferreira", estadoCivil: "solteira", naturalidade: "Setúbal", dataNascimento: "1996-02-11",
    documento: { tipo: "Cartão de Cidadão", numero: "15234876", validade: "2031-02-11" }, nif: "245 678 910",
    email: "ines.ferreira@exemplo.pt", telemovel: "+351 91 000 00 02",
  },
  {
    nome: "Tiago Lopes Matias", estadoCivil: "solteiro", naturalidade: "Brasil", dataNascimento: "1993-09-30",
    documento: { tipo: "Título de residência", numero: "TR7654321", validade: "2030-09-30" }, nif: "256 789 120",
    email: "tiago.matias@exemplo.pt", telemovel: "+351 93 000 00 03",
  },
];

/** A empresa arrendatária de exemplo, com o NIPC inválido de propósito (o
 *  algarismo de controlo errado), como os NIF. */
const EMPRESA_DE_EXEMPLO: EmpresaNoContrato = {
  firma: "Obras Exemplo & Filhos, Lda.",
  nipc: "509 876 540",
  sede: "Rua de exemplo 40, 2900-000 Setúbal",
  representantes: [{ nome: "Rui Carvalho Exemplo", qualidade: "gerente" }],
  email: "pessoal@exemplo.pt",
  telefone: "+351 265 000 000",
};

/** Os residentes que a empresa indica. O contrato identifica-os pelo nome e
 *  pelo documento, e não pede mais nada deles: sem estado civil, naturalidade,
 *  nascimento nem NIF. Três, para o exemplo da casa inteira mostrar o bloco que
 *  se repete. */
const RESIDENTES: PessoaNoContrato[] = [
  { nome: "Alexandre Costa Ramos", documento: { tipo: "Cartão de Cidadão", numero: "14325876", validade: "2031-05-20" } },
  { nome: "Bruno Lima Neves", documento: { tipo: "Passaporte", numero: "CA123456", validade: "2029-11-02" } },
  { nome: "Carlos Duarte Pinto", documento: { tipo: "Título de residência", numero: "TR1234567", validade: "2030-03-15" } },
];

const GESTORA_DE_EXEMPLO: NonNullable<DadosDoDocumento["entidadeGestora"]> = {
  denominacao: "Gestão Exemplo, Lda.",
  nipc: "500 000 001",
  morada: "Avenida de exemplo 1, 1000-000 Lisboa",
  email: "geral@exemplo.pt",
  telefone: "+351 21 000 00 00",
  marca: "Gestão Exemplo",
};

/** Os dados de exemplo de um lugar de contrato: uma casa, uma proprietária
 *  casada com cônjuge que consente (para o bloco dele se ver), os titulares do
 *  lugar — num lugar de empresa, a empresa e os residentes, um no quarto e três
 *  na casa inteira — e as condições de um contrato de um ano. São os do exemplo de cada
 *  marca e os do "Ver o modelo" das Definições, que os passa ao PDF com o
 *  modelo a mostrar em `modelos` — `{ [lugar]: versao }` para um próprio, `{}`
 *  para o da Hooses:
 *
 *      pdfDoContrato({ dados: { ...dadosDeExemplo(lugar), modelos: { [lugar]: versao } }, nome })
 *
 *  `entidadeGestora` troca a gestora de exemplo pela da organização. */
export function dadosDeExemplo(lugar: LugarDoModelo, entidadeGestora?: EntidadeGestora): DadosDoDocumento {
  const def = definicaoDoLugar(lugar);
  const quarto = def.unidade === "quarto";
  const rubricas = quarto
    ? { rendaHabitacional: 450, provisaoDeConsumos: 40, taxaDeServicos: 30 }
    : { rendaHabitacional: 950, provisaoDeConsumos: 0, taxaDeServicos: 0 };
  const localidade = quarto ? "Barreiro" : "Moita";
  return {
    unidade: quarto ? { tipo: "quarto", nome: "Quarto 3" } : { tipo: "casa", nome: "Casa inteira" },
    casa: {
      morada: quarto ? "Rua de exemplo 12, 2830-000 Barreiro" : "Rua de exemplo 3, 2860-000 Moita",
      tipologia: quarto ? "T4" : "T2",
      identificacaoPredial: `inscrito na matriz predial urbana da freguesia de ${localidade} sob o artigo 1234, e descrito `
        + `na Conservatória do Registo Predial de ${localidade} sob o n.º 567`,
      certificadoEnergetico: { numero: "SCE0000000000", validade: "2032-04-18" },
      licenca: {
        situacao: "emitida", numero: "123/1998", data: "1998-06-15",
        camara: quarto ? "Câmara Municipal do Barreiro" : "Câmara Municipal da Moita",
      },
      contaDaRenda: { iban: "PT50000000000000000000000", titular: PROPRIETARIA.nome },
    },
    proprietarios: [PROPRIETARIA],
    titulares: def.empresa ? RESIDENTES.slice(0, quarto ? 1 : 3) : TITULARES.slice(0, def.titulares ?? 1),
    ...(def.empresa ? { empresa: EMPRESA_DE_EXEMPLO } : {}),
    contrato: {
      inicio: "2026-11-01",
      duracaoMeses: 12,
      rubricas,
      caucao: 2 * (rubricas.rendaHabitacional + rubricas.provisaoDeConsumos + rubricas.taxaDeServicos),
      localidade,
      data: "2026-10-20",
    },
    entidadeGestora: entidadeGestora ?? GESTORA_DE_EXEMPLO,
  };
}

/** O regulamento de exemplo de um lugar do regulamento: o de uma casa do seed
 *  com esse regime — por quartos, uma com espaços que se reservam —, e o
 *  recheio, o tarifário e os canais da organização. Para o "Ver o modelo":
 *
 *      pdfDoRegulamento({ ...regulamentoDeExemplo(lugar), modelos: { [lugar]: versao } })
 *
 *  `null` só se o seed não tiver casa nenhuma desse regime. */
export function regulamentoDeExemplo(lugar: LugarDoModelo): FonteDoRegulamento | null {
  const quarto = definicaoDoLugar(lugar).unidade === "quarto";
  const casa = quarto
    ? casas.find((c) => c.regime === "quartos" && zonas.some((z) => z.casaId === c.id && z.reservavel))
      ?? casas.find((c) => c.regime === "quartos")
    : casas.find((c) => c.regime === "inteira");
  return casa ? fonteDoRegulamento(casa, zonas, gestao, gestao, dadosDePagamento.diaDeVencimento) : null;
}

/* --- Os blocos, como a Hooses os usa ------------------------------------------------ */

/** O primeiro sítio onde um bloco aparece num dos textos, das marcas de abrir e
 *  de fechar, sem os escapes nem os negritos do Markdown e encurtado ao meio
 *  quando é comprido. Numa linha de tabela fica com as linhas, que é como se
 *  escreve. */
function usoDoBloco(nome: string, textos: readonly string[]): string {
  for (const texto of textos) {
    const limpo = texto.replace(/\r\n?/g, "\n")
      .replace(/\{\{([^{}]*)\}\}/g, (_, dentro: string) => comChavetas(dentro.replace(/\\(.)/g, "$1").trim()));
    const de = limpo.indexOf(comChavetas(`#${nome}`));
    const fecho = comChavetas(`/${nome}`);
    const ate = de >= 0 ? limpo.indexOf(fecho, de) : -1;
    if (ate < 0) continue;
    const dentro = limpo.slice(de + nome.length + 5, ate).replace(/\*\*/g, "").replace(/\\(.)/g, "$1");
    const linhas = dentro.split("\n").map((l) => l.trim()).filter(Boolean);
    const tabela = linhas.length > 0 && linhas.every((l) => l.startsWith("|") || /^\{\{[#/]/.test(l));
    const corpo = tabela ? linhas.join("\n") : linhas.join(" ").replace(/\s+/g, " ");
    const curto = !tabela && corpo.length > 140 ? `${corpo.slice(0, 110).trim()} … ${corpo.slice(-20).trim()}` : corpo;
    return tabela ? `${comChavetas(`#${nome}`)}\n${curto}\n${fecho}` : `${comChavetas(`#${nome}`)} ${curto} ${fecho}`;
  }
  return `${comChavetas(`#${nome}`)} … ${comChavetas(`/${nome}`)}`;
}

/* --- O contrato ------------------------------------------------------------------- */

type GrupoDoContrato = "senhorio" | "titulares" | "empresa" | "residentes" | "locado" | "condicoes" | "gestora";

const GRUPOS_DO_CONTRATO: Record<GrupoDoContrato, { nome: string; nota?: (def: DefinicaoDoLugar) => string | undefined }> = {
  senhorio: {
    nome: "O senhorio",
    nota: () => "Sem número: são as do proprietário. Com dois ou mais, o primeiro parágrafo onde está o nome dele "
      + "repete-se por cada um, ligados por \"e\", e todos assinam.",
  },
  titulares: {
    nome: "Os titulares",
    nota: (def) => ((def.titulares ?? 1) > 1 ? "O 1 é o titular principal, a quem vão as comunicações." : undefined),
  },
  empresa: {
    nome: "A empresa arrendatária",
    nota: () => "É ela a arrendatária e quem assina, pelos representantes. Quem mora são os residentes que ela indica.",
  },
  residentes: {
    nome: "Os residentes",
    nota: (def) => (def.unidade === "quarto"
      ? `Quem a empresa indica para morar no quarto, até ${maximoDeTitulares("quarto", true)}: com o número, pela ordem `
        + "em que ela os indica (o 2 só se preenche quando ela indica dois), ou sem ele dentro do bloco "
        + "{{#CADA_RESIDENTE}}, que escreve os que houver."
      : `Quem a empresa indica para morar na casa, até ${maximoDeTitulares("casa", true)}: escrevem-se sem número `
        + "dentro do bloco {{#CADA_RESIDENTE}}, que se repete por cada um."),
  },
  locado: { nome: "O locado" },
  condicoes: { nome: "As condições" },
  gestora: { nome: "A entidade gestora" },
};

/** O grupo de uma marca, pelo sítio de onde vem (`vemDe`): é o que diz de quem
 *  é o dado. A conta da renda é da casa, mas lê-se com o pagamento. */
function grupoDoContrato(d: DefinicaoDeMarca): GrupoDoContrato {
  if (d.vemDe.startsWith("proprietarios")) return "senhorio";
  if (d.vemDe.startsWith("empresa")) return "empresa";
  if (d.vemDe.startsWith("residentes")) return "residentes";
  if (d.vemDe.startsWith("titulares")) return "titulares";
  if (d.vemDe.startsWith("entidadeGestora")) return "gestora";
  if (d.vemDe.startsWith("casa.contaDaRenda")) return "condicoes";
  if (d.vemDe.startsWith("casa") || d.vemDe.startsWith("unidade")) return "locado";
  return "condicoes";
}

/** Se uma marca ou um bloco se escreve num lugar, pelo arrendatário: os da
 *  empresa e dos residentes só nos lugares de empresa, e os da pessoa que
 *  arrenda só nos de pessoas. Os outros, em todos. A verificação usa a mesma
 *  regra. */
export const doArrendatarioDoLugar = (arrendatario: "pessoas" | "empresa" | undefined, def: DefinicaoDoLugar) =>
  arrendatario === undefined || (arrendatario === "empresa") === !!def.empresa;

/** Até que número se escreve uma marca `_n` num lugar: os titulares do lugar;
 *  num quarto com empresa, os residentes que lá cabem; numa casa inteira com
 *  empresa, nenhum — escrevem-se sem número, dentro do {{#CADA_RESIDENTE}}. */
export const numeradasNoLugar = (def: DefinicaoDoLugar) =>
  (!def.empresa ? def.titulares ?? 1 : def.unidade === "quarto" ? maximoDeTitulares("quarto", true) : 0);

function marcasDoContrato(lugar: LugarDoModelo): GrupoDeMarcas[] {
  const def = definicaoDoLugar(lugar);
  const numeradas = numeradasNoLugar(def);
  const modelo = MODELOS.find((m) => m.id === lugar) ?? MODELOS[0];
  const dados = dadosDeExemplo(lugar);
  /* A licença dos dados de exemplo está emitida, e a data do pedido só existe
     numa requerida: o exemplo dela sai de uma casa assim. */
  const contextos: ContextoDoPreenchimento[] = [
    { dados, modelo },
    {
      dados: { ...dados, casa: { ...dados.casa, licenca: { situacao: "requerida", dataDoPedido: "2026-03-02", camara: "Câmara Municipal da Moita" } } },
      modelo,
    },
    /* O prazo abaixo de um ano só existe num contrato com empresa, e o motivo
       só se escreve nele: o exemplo dele sai de um contrato de seis meses. */
    {
      dados: {
        ...dados,
        contrato: { ...dados.contrato, duracaoMeses: 6, motivoDoPrazo: "a deslocação profissional dos residentes para uma obra no Barreiro" },
      },
      modelo,
    },
    /* O exemplo do quarto tem um residente só, e o segundo também se escreve:
       sai de um contrato com os residentes todos. */
    ...(def.empresa ? [{ dados: { ...dados, titulares: RESIDENTES }, modelo }] : []),
  ];
  const exemplo = (d: DefinicaoDeMarca, n: number) =>
    contextos.map((c) => d.valor(c, n)).find((v) => v !== undefined) ?? SEM_EXEMPLO;
  const porGrupo = new Map<GrupoDoContrato, MarcaNaLista[]>();
  const juntar = (grupo: GrupoDoContrato, m: MarcaNaLista) => porGrupo.set(grupo, [...(porGrupo.get(grupo) ?? []), m]);

  /* Não se filtra pelo `modelos` da tabela: diz em que modelos **da Hooses** a
     marca aparece, e não onde se preenche. O documento preenche-as em
     qualquer modelo — a entidade gestora, o cônjuge, a naturalidade, a
     duração, a licença requerida —, a verificação aceita-as em qualquer
     lugar, e um modelo de quarto próprio pode querer escrevê-las. Só ficam de
     fora, num lugar de casa inteira, as do quarto, que lá não têm valor: o
     nome do quarto, a provisão de consumos e a taxa de serviços. E, pelo
     arrendatário, as que lá não têm valor (`doArrendatarioDoLugar`). */
  for (const [nome, d] of Object.entries({ ...MARCAS, ...MARCAS_DO_CODIGO })) {
    if (d.soAviso || (def.unidade === "casa" && d.modelos === "quarto") || !doArrendatarioDoLugar(d.arrendatario, def)) continue;
    const grupo = grupoDoContrato(d);
    if (nome.endsWith("_n") && numeradas === 0) {
      juntar(grupo, {
        marca: comChavetas(nome.slice(0, -2)),
        escreve: `${d.leva} Sem número, dentro do bloco {{#CADA_RESIDENTE}}.`,
        exemplo: exemplo(d, 1),
      });
    } else if (nome.endsWith("_n")) {
      for (let n = 1; n <= numeradas; n++) {
        juntar(grupo, { marca: comChavetas(`${nome.slice(0, -2)}_${n}`), escreve: d.leva, exemplo: exemplo(d, n) });
      }
    } else {
      juntar(grupo, { marca: comChavetas(nome), escreve: d.leva, exemplo: exemplo(d, 1) });
    }
  }

  const grupos: GrupoDeMarcas[] = (Object.keys(GRUPOS_DO_CONTRATO) as GrupoDoContrato[])
    .filter((g) => porGrupo.has(g))
    .map((g) => {
      const nota = GRUPOS_DO_CONTRATO[g].nota?.(def);
      return { nome: GRUPOS_DO_CONTRATO[g].nome, ...(nota ? { nota } : {}), marcas: porGrupo.get(g)! };
    });
  const textos = MODELOS.map((m) => m.texto);
  grupos.push({
    nome: "Os blocos",
    nota: "O que fica entre a abertura e o fecho só se escreve quando a condição se verifica. Cada marcador num "
      + "parágrafo só dele, e nenhum bloco dentro de outro.",
    marcas: Object.entries(BLOCOS).filter(([, b]) => doArrendatarioDoLugar(b.arrendatario, def)).map(([nome, b]) => ({
      marca: `${comChavetas(`#${nome}`)} … ${comChavetas(`/${nome}`)}`,
      escreve: b.leva,
      exemplo: usoDoBloco(nome, textos),
      bloco: true,
    })),
  });
  return grupos;
}

/* --- O regulamento ------------------------------------------------------------------- */

/** O grupo de uma lista do regulamento, e de cada marca que só existe dentro
 *  dela. */
const GRUPO_DA_LISTA: Record<string, string> = {
  CADA_ZONA_RESERVAVEL: "Os espaços que se reservam",
  CADA_CATEGORIA_DO_RECHEIO: "O recheio-tipo",
  CADA_ARTIGO_DO_RECHEIO: "O recheio-tipo",
  CADA_INTERVENCAO: "As intervenções",
};

function grupoDoRegulamento(d: DefinicaoDaMarcaDoRegulamento): string {
  if (d.lista) return GRUPO_DA_LISTA[d.lista] ?? "As listas";
  if (d.vemDe.startsWith("espacos") || d.vemDe.startsWith("regras")) return "A casa";
  return "A organização";
}

function marcasDoRegulamento(lugar: LugarDoModelo): GrupoDeMarcas[] {
  const unidade = definicaoDoLugar(lugar).unidade;
  const fonte = regulamentoDeExemplo(lugar);
  const modelo = MODELOS_DO_REGULAMENTO.find((m) => m.lugar === lugar) ?? MODELOS_DO_REGULAMENTO[0];
  const c: ContextoDoRegulamento | null = fonte ? { fonte, modelo, reservaveis: reservaveis(fonte.espacos) } : null;
  /* O primeiro item de cada lista: o primeiro espaço, a primeira categoria e o
     primeiro artigo dela, a primeira intervenção. */
  const caminho = (d: DefinicaoDaMarcaDoRegulamento) =>
    (!d.lista ? [] : d.lista === "CADA_ARTIGO_DO_RECHEIO" ? [1, 1] : [1]);
  const valeAqui = (d: DefinicaoDaMarcaDoRegulamento) => unidade === "quarto" || d.modelos === "todos";

  const grupos = new Map<string, MarcaNaLista[]>([["A organização", []], ["A casa", []]]);
  const juntar = (grupo: string, m: MarcaNaLista) => grupos.set(grupo, [...(grupos.get(grupo) ?? []), m]);

  const ficha = c ? textoDoDocumento({ blocos: fichaDaCasa(c, []) }).split("\n").filter(Boolean).slice(1, 3).join(" · ") : "";
  juntar("A casa", { marca: comChavetas(MARCA_DA_FICHA), escreve: LEVA_DA_FICHA, exemplo: ficha || SEM_EXEMPLO });

  /* Cada lista à cabeça do seu grupo, antes das marcas que vivem dentro dela. */
  const textos = MODELOS_DO_REGULAMENTO.map((m) => m.texto);
  for (const [nome, lista] of Object.entries(LISTAS_DO_REGULAMENTO)) {
    const dela = Object.values(MARCAS_DO_REGULAMENTO).filter((d) => d.lista === nome);
    if (dela.length > 0 && !dela.some(valeAqui)) continue;
    juntar(GRUPO_DA_LISTA[nome] ?? "As listas", {
      marca: `${comChavetas(`#${nome}`)} … ${comChavetas(`/${nome}`)}`,
      escreve: `${lista.leva} Cada marcador numa linha só dele.`,
      exemplo: usoDoBloco(nome, textos),
      bloco: true,
    });
  }
  for (const [nome, d] of Object.entries(MARCAS_DO_REGULAMENTO)) {
    if (!valeAqui(d)) continue;
    juntar(grupoDoRegulamento(d), {
      marca: comChavetas(nome),
      escreve: d.leva,
      exemplo: (c ? d.valor(c, caminho(d)) : undefined) ?? SEM_EXEMPLO,
    });
  }
  return [...grupos].filter(([, marcas]) => marcas.length > 0).map(([nome, marcas]) => ({ nome, marcas }));
}

/* --- A lista ------------------------------------------------------------------------- */

/** As marcas de um lugar, agrupadas: no contrato, o senhorio, os titulares (os
 *  do lugar, numerados) ou, num lugar de empresa, a empresa e os residentes, o
 *  locado, as condições, a entidade gestora e os
 *  blocos; no regulamento, a organização, a casa e cada lista com as marcas que
 *  vivem dentro dela. Só as que se preenchem nesse lugar: no contrato, todas
 *  as que o documento escreve, menos as do quarto num de casa inteira (que lá
 *  não têm valor); no regulamento, as dos espaços comuns não aparecem num de
 *  casa inteira. */
export function marcasDoLugar(lugar: LugarDoModelo): GrupoDeMarcas[] {
  return definicaoDoLugar(lugar).documento === "contrato" ? marcasDoContrato(lugar) : marcasDoRegulamento(lugar);
}
