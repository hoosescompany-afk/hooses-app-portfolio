/** O documento do contrato: os modelos do Bruno, preenchidos com os dados de
 *  um contrato.
 *
 *  **A app lê os modelos originais**, da pasta `templates_agreements/`, com o
 *  `?raw` do Vite, e não guarda cópia nenhuma: uma correção do Bruno num modelo
 *  passa a valer na próxima construção, sem ninguém ter de se lembrar de a
 *  trazer para aqui. Pela mesma razão, o que o código tem de mudar no texto
 *  muda-o ao preencher, e diz porquê (`CORRECOES_AOS_MODELOS` e os vários
 *  proprietários, mais abaixo).
 *
 *  **Cada organização pode pôr o seu modelo no lugar de cada um dos quatro**
 *  (caderno `docs/cadernos/2026-10-11-modelos-e-importar-contrato.md`, secção
 *  1), e `escolherModelo` pergunta primeiro pelo dela (`modelos/loja.ts`). O
 *  caminho é o mesmo, com as mesmas marcas; só as `CORRECOES_AOS_MODELOS` ficam
 *  de fora, porque corrigem frases do texto do Bruno.
 *
 *  O caminho é sempre o mesmo, e por esta ordem:
 *  1. **escolher o modelo** pela unidade e pelo número de titulares — o da
 *     organização, se o tiver nesse lugar, ou o da Hooses;
 *  2. **preparar o texto**: as correções, a conta da renda, os blocos
 *     condicionais e o Senhorio repetido por cada proprietário — tudo isto é
 *     estrutura, e faz-se no Markdown antes de o ler;
 *  3. **ler o Markdown** (`markdown.ts`), com as marcas `{{ASSIM}}` como peças
 *     próprias;
 *  4. **preencher as marcas** com os dados, já depois de o Markdown estar lido.
 *     É o que faz com que nada do que uma pessoa escreveu num formulário seja
 *     lido como Markdown, e o componente que o mostra escapa-o como texto:
 *     um nome com `<b>` ou com asteriscos aparece tal e qual.
 *
 *  **Nenhuma marca fica por preencher.** A que não tem dado vira uma `falta`,
 *  com a frase do que falta ("Falta a identificação predial da casa"), que o
 *  documento mostra em destaque no sítio dela e que entra na lista `faltas`.
 *  Enquanto essa lista não estiver vazia — ela e a do regulamento que vai
 *  anexo, que se juntam em `faltasDoContratoComOAnexo` (`regulamento.ts`) —,
 *  o contrato não segue para assinatura. */
import { euros, nomeDoMes } from "../lib/formato";
import { nomeDaMarca } from "../modelos/estrutura";
import { modeloProprioEmUso, textoDaVersao } from "../modelos/loja";
import type { LugarDoContrato, ModelosEmUso } from "../modelos/lugares";
import { lugarDoContrato } from "../modelos/lugares";
import { impostoDoSeloDe } from "./impostoDoSelo";
import { lerMarkdown, textoSimples } from "./markdown";
import type { Alinhamento, Bloco, Linha } from "./markdown";
import modeloQuarto1 from "../../templates_agreements/Contrato de arrendamento (Hooses) _ 1 Arrendatário - Template.md?raw";
import modeloQuarto2 from "../../templates_agreements/Contrato de arrendamento (Hooses) _ 2 Arrendatários - Template.md?raw";
import modeloCasa1 from "../../templates_agreements/Contrato de arrendamento (Hooses) _ Casa inteira _ 1 Arrendatário - Template.md?raw";
import modeloCasa2 from "../../templates_agreements/Contrato de arrendamento (Hooses) _ Casa inteira _ 2 Arrendatários - Template.md?raw";
import modeloQuartoEmpresa from "../../templates_agreements/Contrato de arrendamento (Hooses) _ Empresa - Template.md?raw";
import modeloCasaEmpresa from "../../templates_agreements/Contrato de arrendamento (Hooses) _ Casa inteira _ Empresa - Template.md?raw";

/* ==========================================================================
   OS DADOS DE ENTRADA
   ==========================================================================
   Um objeto só, independente do seed e do rascunho: quem o monta (a camada da
   gestão, a partir de um `RascunhoDeContrato` ou de um `Contrato` do seed) diz
   de onde vem cada coisa, e este módulo não sabe nada disso. Assim o mesmo
   documento serve o rascunho que ainda espera pelos dados de um titular e o
   contrato de há um ano.

   **Quase tudo é opcional**, e é de propósito. Um rascunho a meio tem buracos,
   e um buraco não pode partir o documento: tem de aparecer nele, dito por
   palavras. Só a unidade (com o tipo), a casa, os proprietários, os titulares
   e o contrato (com as rubricas) têm de vir, mesmo que vazios.

   Os nomes dos campos são os do modelo de dados da app, sempre que lá existem
   (`nif`, `telemovel`, `dataNascimento`, `documento`, `rendaHabitacional`…),
   para que montar isto seja quase sempre copiar.

   **As datas vêm em "AAAA-MM-DD"** (ou com hora a seguir, que se ignora) e o
   documento escreve-as por extenso. Os valores vêm em euros, como números. */

/** O documento de identificação, como o contrato o escreve. */
export type DocumentoDaPessoa = {
  /** "Cartão de Cidadão", "Passaporte" ou "Título de residência", tal como
   *  aparece depois de "titular do" ou "detentor de". */
  tipo?: string;
  numero?: string;
  /** "AAAA-MM-DD". Só os modelos de casa inteira a escrevem, e só a dos
   *  titulares. */
  validade?: string;
};

/** Quem assina: um titular, ou um proprietário. */
export type PessoaNoContrato = {
  /** O nome completo, como no documento de identificação. */
  nome?: string;
  /** No género da pessoa e como ela o escolheu: "solteira", "casado". Num
   *  proprietário casado, com o regime de bens, que é o que as notas para
   *  revisão jurídica pedem: "casada sob o regime da comunhão de adquiridos".
   *  Escreve-se a meio de uma frase, e por isso a primeira letra vai sempre
   *  em minúscula, venha como vier. */
  estadoCivil?: string;
  /** Freguesia e concelho, ou o país: "Barreiro", "Brasil". Só nos modelos de
   *  casa inteira, que a pedem pelo DL 160/2006. */
  naturalidade?: string;
  /** "AAAA-MM-DD". Só nos modelos de casa inteira. */
  dataNascimento?: string;
  documento?: DocumentoDaPessoa;
  /** Com ou sem espaços: o contrato escreve os nove algarismos seguidos. */
  nif?: string;
  /** Dos titulares, para o domicílio convencionado (15.5 nos quartos, 16.5 na
   *  casa inteira). O dos proprietários não entra no texto. */
  email?: string;
  telemovel?: string;
};

/** O cônjuge de um proprietário, quando tem de dar consentimento. */
export type ConjugeNoContrato = {
  nome?: string;
  documento?: Pick<DocumentoDaPessoa, "tipo" | "numero">;
  nif?: string;
};

/** A assinatura que um proprietário guardou neste browser, com o
 *  consentimento dele (`lib/assinaturas.ts`, caderno da casa configurável,
 *  secção 3-A): a imagem que o PDF põe na linha de assinatura do Senhorio. */
export type AssinaturaNoContrato = {
  /** O traço com o fundo transparente, em PNG, como
   *  `data:image/png;base64,…`: o PDF embute-o tal e qual, sem o ir buscar a
   *  sítio nenhum. */
  imagem: string;
};

export type ProprietarioNoContrato = PessoaNoContrato & {
  /** A morada completa, com o código postal. É o domicílio convencionado do
   *  Senhorio (16.1 na casa inteira). */
  morada?: string;
  /** A assinatura guardada, quando o proprietário a guardou. **Só a trazem os
   *  contratos gerados para assinar** — a ficha do rascunho passa-a
   *  (`dadosDoDocumentoDoRascunho`) —, e nunca o PDF de um contrato que já se
   *  assinou: esse é o que se assinou, e não se lhe junta uma assinatura que
   *  lá não estava. Não muda o texto nem as faltas: é o PDF que a desenha
   *  (`pdf/assinaturas.ts`). */
  assinatura?: AssinaturaNoContrato;
  /** Só quando o proprietário é casado num regime que não é a separação de
   *  bens, e o cônjuge não é também proprietário (se for, entra como outro
   *  proprietário e assina como Senhorio). Com ele, os modelos de casa inteira
   *  mostram o bloco do interveniente e a linha de assinatura dele
   *  (`{{#COM_CONJUGE}}`). Os modelos de quarto não preveem cônjuge, e aí isto
   *  não aparece. */
  conjuge?: ConjugeNoContrato;
};

/** As três variantes do ponto 1.3 dos modelos de casa inteira, e só uma é
 *  verdadeira (DL 160/2006, art. 5.º). */
export type SituacaoDaLicenca =
  /** Com o número, a data e a entidade — "Câmara Municipal do Barreiro", o
   *  nome inteiro, porque o modelo já não escreve o "de". */
  | { situacao: "emitida"; numero?: string; data?: string; camara?: string }
  /** Prédio anterior ao RGEU, de 7 de agosto de 1951. */
  | { situacao: "dispensada" }
  /** Pedida e ainda não emitida. **Também precisa da câmara**: o texto diz "foi
   *  requerida à {{CAMARA_MUNICIPAL}}". */
  | { situacao: "requerida"; dataDoPedido?: string; camara?: string };

/** As rubricas da cláusula terceira, com os nomes de `Rubricas` no seed. */
export type RubricasNoContrato = {
  rendaHabitacional?: number;
  /** Só nos modelos de quarto (3.2). Zero é um valor, e escreve-se. */
  provisaoDeConsumos?: number;
  /** Só nos modelos de quarto (3.3). */
  taxaDeServicos?: number;
};

export type DadosDoDocumento = {
  /** O que se arrenda. Com 1 ou 2 titulares, escolhe um dos quatro modelos. */
  unidade: {
    tipo: "quarto" | "casa";
    /** "Quarto 3". É o `{{IDENTIFICACAO_QUARTO}}` dos modelos de quarto; na
     *  casa inteira não se usa. */
    nome?: string;
  };
  casa: {
    /** Rua, número, andar ou fração, código postal e localidade. */
    morada?: string;
    /** "T2". Só nos modelos de casa inteira. */
    tipologia?: string;
    /** A frase inteira, como vai no 1.1: "inscrito na matriz predial urbana da
     *  freguesia de … sob o artigo …, e descrito na Conservatória do Registo
     *  Predial de … sob o n.º …". */
    identificacaoPredial?: string;
    certificadoEnergetico?: { numero?: string; validade?: string };
    licenca?: SituacaoDaLicenca;
    /** A conta para onde se paga a renda: a da casa, que é a do proprietário,
     *  mesmo quando há vários (decisão de 7 de outubro de 2026). O titular é o
     *  nome que o banco tem, e pode ser só um dos proprietários. */
    contaDaRenda?: { iban?: string; titular?: string };
  };
  /** Pelo menos um. Com dois ou mais, o parágrafo do Senhorio repete-se por
   *  cada um, ligados por "e", e todos assinam. O primeiro é o que aparece
   *  quando só cabe um. */
  proprietarios: ProprietarioNoContrato[];
  /** Um ou dois, o principal primeiro (é a ele que vão as comunicações, 16.7).
   *  Mais de dois não há modelo, e o documento di-lo. **Com uma empresa
   *  arrendatária, são os residentes** que ela indica (caderno da empresa
   *  arrendatária): o contrato identifica-os pelo nome e pelo documento, e numa
   *  casa inteira podem ser mais de dois. */
  titulares: PessoaNoContrato[];
  /** A empresa que arrenda, quando é uma empresa: é ela o Segundo Outorgante, e
   *  o lugar do modelo passa a ser o da empresa (`lugarDoContrato`). Presente e
   *  vazia quando a empresa já não está na loja: o documento escreve as faltas,
   *  em vez de cair no modelo de pessoas. */
  empresa?: EmpresaNoContrato;
  contrato: {
    inicio?: string;
    /** O último dia: início + duração − 1 dia. Se faltar, conta-se assim. */
    fim?: string;
    /** Inteiros, pelo menos 12 (art. 1095.º do CC), ou menos num contrato com
     *  empresa para fins especiais transitórios (n.º 3, com o `motivoDoPrazo`).
     *  Se faltar, conta-se das datas, quando o fim é a véspera do mesmo dia N
     *  meses depois. */
    duracaoMeses?: number;
    /** Porque é que o contrato dura menos de um ano: "a deslocação profissional
     *  do residente para uma obra". Só com empresa e abaixo de doze meses
     *  (`{{#PRAZO_TRANSITORIO}}`). */
    motivoDoPrazo?: string;
    rubricas: RubricasNoContrato;
    caucao?: number;
    /** Onde se celebra: o `{{LOCALIDADE_CONTRATO}}` antes da data, por cima das
     *  assinaturas. A localidade da casa é uma boa omissão. */
    localidade?: string;
    /** O dia em que o documento sai para assinatura, que é a data de
     *  celebração que o modelo escreve (`{{DATA_CONTRATO}}`): o `geradoEm` de
     *  um rascunho. */
    data?: string;
    /** Se a cópia do certificado energético vai no Anexo II, como o modelo de
     *  casa inteira escreve. **Por omissão não vai** (decisão do Bruno a 11 de
     *  outubro de 2026): o 1.2 identifica o certificado pelo número e pela
     *  validade, e o Anexo II não o lista (`CORRECOES_AOS_MODELOS`). Os modelos
     *  de quarto não têm Anexo II, e não a lêem. */
    anexarCertificadoEnergetico?: boolean;
  };
  /** Quem gere a casa por conta do proprietário. Só os modelos de casa inteira
   *  a identificam; os de quarto escrevem os contactos da Hooses à mão. */
  entidadeGestora?: {
    /** "Hooses, Lda.", ou o nome completo de um prestador independente. */
    denominacao?: string;
    /** O NIPC, ou o NIF de um prestador independente. */
    nipc?: string;
    /** A sede, ou o domicílio profissional. */
    morada?: string;
    email?: string;
    telefone?: string;
    /** O nome comercial: "Hooses". */
    marca?: string;
    /** Uma empresa ou um prestador independente: o modelo de casa inteira da
     *  Hooses escreve-a como pessoa coletiva, e numa pessoa em nome próprio essa
     *  frase muda (`CORRECOES_AOS_MODELOS`). */
    natureza?: "colectiva" | "singular";
  };
  /** Os modelos com que se escreve: os que um rascunho fixou ao ser gerado
   *  (`RascunhoDeContrato.modelos`) — o do contrato e o do regulamento que vai
   *  anexo saem daqui, pelo lugar de cada um —, para um contrato gerado não
   *  mudar de texto quando a organização troca um modelo. **Sem isto, os de
   *  hoje**: um rascunho por gerar, um contrato que não saiu do percurso.
   *  Presente e sem o lugar, é o da Hooses. */
  modelos?: ModelosEmUso;
};

/** A empresa arrendatária, como o contrato a escreve (`empresas/modelo.ts`,
 *  passada por `dadosDoDocumento.ts`). Tudo opcional: o que falta diz-se. */
export type EmpresaNoContrato = {
  firma?: string;
  /** Nove algarismos. */
  nipc?: string;
  /** A sede numa frase, com o código postal e a localidade (`sedeCompleta`). */
  sede?: string;
  /** Quem a representa na assinatura, pela ordem. */
  representantes?: { nome?: string; qualidade?: string }[];
  email?: string;
  telefone?: string;
};

/* ==========================================================================
   OS MODELOS
   ========================================================================== */

/** O id de cada modelo é o lugar dele (`modelos/lugares.ts`): o modelo próprio
 *  de uma organização ocupa o lugar do da Hooses, e fica com o id dele. */
export type IdDoModelo = LugarDoContrato;

export type ModeloDeContrato = {
  id: IdDoModelo;
  /** Como se diz numa frase: "Quarto, 1 arrendatário". */
  nome: string;
  /** O nome do ficheiro: o da pasta dos modelos, ou o que a organização
   *  carregou. */
  ficheiro: string;
  unidade: "quarto" | "casa";
  titulares: 1 | 2;
  /** Os de uma empresa arrendatária: os titulares são os residentes. */
  empresa?: true;
  /** O Markdown do modelo, tal como está no ficheiro — o de um Word, já
   *  convertido (`modelos/word.ts`). */
  texto: string;
  /** De quem é o texto. **As `CORRECOES_AOS_MODELOS` só se aplicam ao da
   *  Hooses**: corrigem frases do texto do Bruno, e num modelo de outra
   *  organização seriam mexidas no texto dela. */
  origem: "hooses" | "organizacao";
  /** Num modelo próprio, a versão e o dia em que se carregou. */
  versao?: number;
  carregadoEm?: string;
  /** Num modelo próprio cujo texto não está à mão: a organização ainda a chegar
   *  da base, ou uma versão que não é dela (`textoDaVersao`). O documento sai só
   *  com essa falta, e nunca com o texto de outro modelo. */
  indisponivel?: "aCarregar" | "perdido";
};

/** Os seis modelos da Hooses, que são o que cada lugar tem quando a
 *  organização não pôs lá o seu: os quatro de pessoas e os dois com uma empresa
 *  arrendatária (caderno `docs/cadernos/2026-11-11-empresa-arrendataria.md`). */
export const MODELOS: ModeloDeContrato[] = [
  {
    id: "quarto-1", nome: "Quarto, 1 arrendatário", unidade: "quarto", titulares: 1, origem: "hooses",
    ficheiro: "Contrato de arrendamento (Hooses) _ 1 Arrendatário - Template.md", texto: modeloQuarto1,
  },
  {
    id: "quarto-2", nome: "Quarto, 2 arrendatários", unidade: "quarto", titulares: 2, origem: "hooses",
    ficheiro: "Contrato de arrendamento (Hooses) _ 2 Arrendatários - Template.md", texto: modeloQuarto2,
  },
  {
    id: "casa-1", nome: "Casa inteira, 1 arrendatário", unidade: "casa", titulares: 1, origem: "hooses",
    ficheiro: "Contrato de arrendamento (Hooses) _ Casa inteira _ 1 Arrendatário - Template.md",
    texto: modeloCasa1,
  },
  {
    id: "casa-2", nome: "Casa inteira, 2 arrendatários", unidade: "casa", titulares: 2, origem: "hooses",
    ficheiro: "Contrato de arrendamento (Hooses) _ Casa inteira _ 2 Arrendatários - Template.md",
    texto: modeloCasa2,
  },
  {
    id: "quarto-empresa", nome: "Quarto, empresa arrendatária", unidade: "quarto", titulares: 2, empresa: true,
    origem: "hooses", ficheiro: "Contrato de arrendamento (Hooses) _ Empresa - Template.md", texto: modeloQuartoEmpresa,
  },
  {
    id: "casa-empresa", nome: "Casa inteira, empresa arrendatária", unidade: "casa", titulares: 2, empresa: true,
    origem: "hooses", ficheiro: "Contrato de arrendamento (Hooses) _ Casa inteira _ Empresa - Template.md",
    texto: modeloCasaEmpresa,
  },
];

/** O lugar sai da unidade e do número de titulares: quarto com 1 ou 2 → os
 *  dois de quarto; casa inteira com 1 ou 2 → os dois de casa inteira. Com mais
 *  de dois fica o de dois, e o documento diz que falta um modelo para os
 *  outros.
 *
 *  **Depois, o modelo do lugar**: o que os dados fixaram (`dados.modelos`, o
 *  que um rascunho gerado guardou), ou, sem isso, o que a organização tem hoje
 *  em uso; e o da Hooses quando nenhum dos dois diz um modelo próprio. Do da
 *  Hooses devolve-se o próprio objeto de `MODELOS`, e não uma cópia. */
export function escolherModelo(
  dados: Pick<DadosDoDocumento, "unidade" | "titulares" | "modelos" | "empresa">,
): ModeloDeContrato {
  const lugar = lugarDoContrato(dados.unidade.tipo, dados.titulares.length, dados.empresa !== undefined);
  const daHooses = MODELOS.find((m) => m.id === lugar) ?? MODELOS[0];
  const versao = dados.modelos ? dados.modelos[lugar] : modeloProprioEmUso(lugar)?.versao;
  if (versao === undefined) return daHooses;
  const lido = textoDaVersao(lugar, versao);
  const proprio: ModeloDeContrato = {
    ...daHooses,
    origem: "organizacao",
    ficheiro: lido.modelo?.ficheiro ?? "Modelo próprio",
    versao,
    ...(lido.modelo ? { carregadoEm: lido.modelo.carregadoEm } : {}),
    texto: "",
  };
  return lido.estado === "pronto" ? { ...proprio, texto: lido.texto } : { ...proprio, indisponivel: lido.estado };
}

/** A frase de um modelo próprio cujo texto não está à mão. */
function fraseDoModeloIndisponivel(modelo: Pick<ModeloDeContrato, "ficheiro" | "versao" | "indisponivel">): string {
  const qual = `${modelo.ficheiro}, versão ${modelo.versao}`;
  return modelo.indisponivel === "aCarregar"
    ? `O modelo próprio deste documento (${qual}) ainda está a carregar`
    : `O texto do modelo próprio deste documento (${qual}) não se encontrou na organização`;
}

/** O documento de um modelo cujo texto não está à mão: a falta, e mais nada. É
 *  também o do regulamento (`regulamento.ts`). */
export function documentoIndisponivel<Modelo extends Pick<ModeloDeContrato, "ficheiro" | "versao" | "indisponivel">>(
  modelo: Modelo,
  titulo: string,
): DocumentoPreenchido<Modelo> {
  const frase = fraseDoModeloIndisponivel(modelo);
  return {
    modelo,
    titulo,
    blocos: [{ tipo: "paragrafo", alinea: false, conteudo: [{ tipo: "falta", frase, marca: "MODELO" }] }],
    faltas: [{ frase, marca: "MODELO" }],
  };
}

/* ==========================================================================
   O QUE SAI
   ========================================================================== */

/** Uma peça de texto do documento já preenchido. */
export type Peca =
  | { tipo: "texto"; texto: string }
  | { tipo: "forte"; filhos: Peca[] }
  | { tipo: "enfase"; filhos: Peca[] }
  | { tipo: "ligacao"; endereco: string; filhos: Peca[] }
  | { tipo: "imagem"; endereco: string; alt: string; referencia?: string }
  /** Um valor que veio dos dados. É sempre texto: mostra-se escapado. */
  | { tipo: "valor"; texto: string; marca: string }
  /** Uma marca sem dado, com a frase do que falta. */
  | { tipo: "falta"; frase: string; marca: string };

/** O papel de um título no documento, decidido pelo conteúdo e não pelo número
 *  de cardinais: os quatro modelos não são coerentes entre si (o título é `#`
 *  num, `##` noutro e um parágrafo em negrito nos de quarto, e as cláusulas dos
 *  modelos de quarto são parágrafos em negrito). */
export type PapelDoTitulo =
  /** O título do contrato, o primeiro. */
  | "documento"
  /** O que vem logo a seguir ao título e não está em caixa alta: o "Hooses" em
   *  itálico dos modelos de quarto. */
  | "subtitulo"
  /** Outorgantes, Cláusulas, Assinaturas, os anexos. */
  | "seccao"
  /** "1. CLÁUSULA PRIMEIRA | OBJETO DO CONTRATO". */
  | "clausula";

export type BlocoDoDocumento =
  | { tipo: "titulo"; papel: PapelDoTitulo; conteudo: Peca[] }
  /** `alinea` quando abre com "a)", "b)"…: lê-se recuado. `comOSeguinte`
   *  quando o parágrafo é o título do que vem logo a seguir, sem o ser: no
   *  papel vai com o princípio do bloco seguinte, como um título, e não fica
   *  sozinho no fundo de uma página. Nenhum contrato o usa; no regulamento é a
   *  categoria do recheio, que leva uma marca e por isso não é título. */
  | { tipo: "paragrafo"; conteudo: Peca[]; alinea: boolean; comOSeguinte?: true }
  | { tipo: "lista"; ordenada: boolean; itens: Peca[][] }
  | { tipo: "separador" }
  /** As linhas de traços para assinar, dos modelos de quarto, lado a lado. As
   *  de cima de "Senhorio" são uma por proprietário, pela ordem do contrato, e
   *  é nelas que o PDF põe as assinaturas guardadas (`pdf/assinaturas.ts`). */
  | { tipo: "assinatura"; linhas: number }
  /** Um parágrafo só de imagens: a assinatura "Uma casa: Hooses" do fim dos
   *  modelos de quarto. Os códigos QR do Regulamento Interno, que lá estavam
   *  também, saem pelas `CORRECOES_AOS_MODELOS`. */
  | { tipo: "figura"; imagens: { endereco: string; alt: string; referencia?: string }[] }
  /** Uma tabela do modelo, já preenchida: cada célula é uma sequência de peças
   *  como a de um parágrafo, com os valores e as faltas no sítio das marcas.
   *  `cabecalho` tem uma célula por coluna; `corpo`, uma fila por linha da
   *  tabela, todas com tantas células como o cabeçalho. Nenhum modelo de
   *  contrato tem tabelas; as do Regulamento Interno (os limites das reservas,
   *  o recheio, as intervenções, os canais, o quadro de correspondência) são
   *  estas. */
  | { tipo: "tabela"; alinhamentos: Alinhamento[]; cabecalho: Peca[][]; corpo: Peca[][][] };

export type { Alinhamento };

export type Falta = {
  /** Por extenso, para se ler sem mais nada à volta: "Falta o NIF de Rita
   *  Cardoso". */
  frase: string;
  /** A marca que a pediu, quando a falta é de uma marca. */
  marca?: string;
};

/** O documento já preenchido: o de um contrato e, com o seu modelo no lugar do
 *  de contrato, o Regulamento Interno de uma casa (`regulamento.ts`), que sai
 *  com a mesma árvore e as faltas da mesma maneira. */
export type DocumentoPreenchido<Modelo = ModeloDeContrato> = {
  modelo: Modelo;
  /** O texto do título do documento, para o nome do ficheiro ou do separador. */
  titulo: string;
  blocos: BlocoDoDocumento[];
  /** O que falta, sem repetições, pela ordem em que aparece. Vazia, o contrato
   *  pode seguir para assinatura. */
  faltas: Falta[];
};

/* ==========================================================================
   ESCREVER À MANEIRA DE UM CONTRATO
   ==========================================================================
   No contrato, as datas e os valores não se escrevem como na interface. As
   notas para revisão jurídica (secção 4) fixam a forma: "6 de outubro de 2026",
   "950,00 € (novecentos e cinquenta euros)", o NIF em nove algarismos
   seguidos e o IBAN em grupos de quatro. */

const ISO = /^(\d{4})-(\d{2})-(\d{2})/;

/** "2026-11-01" → "1 de novembro de 2026".
 *
 *  O mês sai da mesma lista da interface (`nomeDoMes`), que é a fonte única
 *  dos nomes dos meses, mas em minúscula: a maiúscula da interface é decisão
 *  de marca, e um contrato segue a norma ortográfica. */
export function dataNoContrato(iso: string | undefined): string | undefined {
  const m = iso ? ISO.exec(iso.trim()) : null;
  if (!m) return undefined;
  const mes = Number(m[2]);
  const dia = Number(m[3]);
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return undefined;
  return `${dia} de ${nomeDoMes(`${m[1]}-${m[2]}`).toLowerCase()} de ${m[1]}`;
}

const UNIDADES = [
  "zero", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez",
  "onze", "doze", "treze", "catorze", "quinze", "dezasseis", "dezassete", "dezoito", "dezanove",
];
const DEZENAS = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const CENTENAS = [
  "", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos",
  "seiscentos", "setecentos", "oitocentos", "novecentos",
];

/* De 1 a 999. O "cem" é só o cem redondo: 101 já é "cento e um". */
function centenaPorExtenso(n: number): string {
  if (n === 100) return "cem";
  const partes: string[] = [];
  const centenas = Math.floor(n / 100);
  const resto = n % 100;
  if (centenas) partes.push(CENTENAS[centenas]);
  if (resto) {
    partes.push(resto < 20
      ? UNIDADES[resto]
      : DEZENAS[Math.floor(resto / 10)] + (resto % 10 ? ` e ${UNIDADES[resto % 10]}` : ""));
  }
  return partes.join(" e ");
}

/** Um inteiro por extenso, em português europeu: "mil seiscentos e quarenta",
 *  "dois mil e quinhentos", "um milhão e quinhentos mil".
 *
 *  O "e" entre grupos só entra antes do último, e só quando esse é menor do
 *  que cem ou é uma centena redonda — "mil e cem", mas "mil duzentos e
 *  cinquenta". É a regra da língua, e é a que um jurista lê sem tropeçar. */
export function numeroPorExtenso(n: number): string {
  if (!Number.isInteger(n) || n < 0) return String(n);
  if (n === 0) return UNIDADES[0];
  const grupos: number[] = [];
  for (let resto = n; resto > 0; resto = Math.floor(resto / 1000)) grupos.push(resto % 1000);

  const pecas: { texto: string; valor: number }[] = [];
  for (let i = grupos.length - 1; i >= 0; i--) {
    const g = grupos[i];
    if (!g) continue;
    const nome = i === 0
      ? centenaPorExtenso(g)
      : i === 1
        ? (g === 1 ? "mil" : `${centenaPorExtenso(g)} mil`)
        : i === 2
          ? (g === 1 ? "um milhão" : `${centenaPorExtenso(g)} milhões`)
          : (g === 1 ? "mil milhões" : `${centenaPorExtenso(g)} mil milhões`);
    pecas.push({ texto: nome, valor: g });
  }
  if (pecas.length === 1) return pecas[0].texto;
  const ultima = pecas[pecas.length - 1];
  const antes = pecas.slice(0, -1).map((p) => p.texto).join(" ");
  const comE = ultima.valor < 100 || ultima.valor % 100 === 0;
  return `${antes}${comE ? " e " : " "}${ultima.texto}`;
}

/** 950 → "novecentos e cinquenta euros"; 1,5 → "um euro e cinquenta
 *  cêntimos"; 2 000 000 → "dois milhões de euros". */
export function eurosPorExtenso(valor: number): string {
  const centimos = Math.round(valor * 100);
  const inteiros = Math.floor(centimos / 100);
  const resto = centimos % 100;
  const partes: string[] = [];
  if (inteiros > 0 || resto === 0) {
    const de = inteiros >= 1_000_000 && inteiros % 1_000_000 === 0 ? " de" : "";
    partes.push(`${numeroPorExtenso(inteiros)}${de} ${inteiros === 1 ? "euro" : "euros"}`);
  }
  if (resto > 0) partes.push(`${numeroPorExtenso(resto)} ${resto === 1 ? "cêntimo" : "cêntimos"}`);
  return partes.join(" e ");
}

/** "950,00 € (novecentos e cinquenta euros)". O número escreve-se como na
 *  app, com o espaço fino nos milhares; o extenso vai entre parênteses, como as
 *  notas para revisão jurídica pedem. */
export const valorNoContrato = (valor: number) => `${euros(valor)} (${eurosPorExtenso(valor)})`;

/** 12 → "1 (um) ano"; 24 → "2 (dois) anos"; 18 → "18 (dezoito) meses". */
export function duracaoNoContrato(meses: number): string {
  if (meses % 12 === 0) {
    const anos = meses / 12;
    return `${anos} (${numeroPorExtenso(anos)}) ${anos === 1 ? "ano" : "anos"}`;
  }
  return `${meses} (${numeroPorExtenso(meses)}) ${meses === 1 ? "mês" : "meses"}`;
}

/** Nove algarismos seguidos, sem os espaços com que a app os mostra. Um
 *  número que não tenha nove algarismos escreve-se como veio: validá-lo é do
 *  formulário, e escondê-lo aqui escondia o erro. */
export function nifNoContrato(nif: string): string {
  const algarismos = nif.replace(/\s/g, "");
  return /^\d{9}$/.test(algarismos) ? algarismos : nif.trim();
}

/** Em grupos de quatro, em maiúsculas: "PT50 0002 0123 1234 5678 9015 4". */
export const ibanNoContrato = (iban: string) =>
  iban.replace(/\s/g, "").toUpperCase().replace(/(.{4})(?=.)/g, "$1 ");

/** O último dia de um contrato de `meses` meses que começa em `inicio`: o
 *  mesmo dia, `meses` meses depois, menos um dia ("início + duração − 1 dia",
 *  nas notas para revisão jurídica). Um início a 31 num mês que acaba a 30 fica
 *  no último dia desse mês antes de se tirar o dia. */
export function fimDoPrazo(inicio: string, meses: number): string | undefined {
  const m = ISO.exec(inicio);
  if (!m) return undefined;
  const ano = Number(m[1]);
  const mes = Number(m[2]) - 1 + meses;
  const diasDoMes = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
  const dia = Math.min(Number(m[3]), diasDoMes);
  const fim = new Date(Date.UTC(ano, mes, dia - 1));
  return fim.toISOString().slice(0, 10);
}

/* ==========================================================================
   AS MARCAS
   ==========================================================================
   Todas as marcas dos quatro modelos, e de onde vem cada uma. É ao mesmo
   tempo a documentação e o código que as preenche: uma marca nova num modelo
   que não esteja aqui aparece no documento como falta ("O modelo pede um dado
   que a app não conhece"), e não como "{{" esquecido.

   Nos modelos, as marcas vêm com o traço baixo escapado, `{{NOME\_INQUILINO\_1}}`,
   porque o texto saiu do Google Docs; aqui escrevem-se sem a barra.

   **Três âmbitos.**
   - As **do proprietário** (`NOME_PROPRIETARIO`, `ESTADO_CIVIL`, …, e as do
     cônjuge) não têm número nos modelos, que têm um Senhorio só. Quando há
     vários, o parágrafo repete-se e cada cópia leva `@1`, `@2`… a seguir ao
     nome (`NOME_PROPRIETARIO@2`). Sem `@`, é o primeiro.
   - As **dos titulares** acabam em `_1` ou `_2` nos modelos, e aqui escrevem-se
     com `_n`.
   - As **outras** são uma só por contrato.

   Quarto = os dois modelos de quarto; casa = os dois de casa inteira. */

/** O que cada marca vê ao preencher-se: os dados e o modelo escolhido (o mesmo
 *  dado escreve-se de outra maneira num modelo de quarto e num de casa). */
export type ContextoDoPreenchimento = { dados: DadosDoDocumento; modelo: ModeloDeContrato };

export type DefinicaoDeMarca = {
  /** O que leva, e como se escreve. */
  leva: string;
  /** De onde vem, em `DadosDoDocumento`. */
  vemDe: string;
  /** Em que modelos **da Hooses** aparece — e não onde se preenche: o
   *  documento preenche-a em qualquer modelo, e um próprio pode usá-la onde
   *  quiser (a lista das marcas, `modelos/marcas.ts`, só deixa de fora as do
   *  quarto num lugar de casa inteira, onde não têm valor). */
  modelos: "todos" | "quarto" | "casa";
  /** O valor já escrito para o contrato, ou nada se faltar. `n` é o índice do
   *  proprietário ou do titular, a contar de 1. */
  valor: (c: ContextoDoPreenchimento, n: number) => string | undefined;
  /** A frase do que falta. */
  falta: (c: ContextoDoPreenchimento, n: number) => string;
  /** De que arrendatário é a marca: as da pessoa que arrenda (o estado civil, o
   *  NIF…) não têm valor num contrato com empresa, e as da empresa e dos
   *  residentes não têm num de pessoas. Sem isto, é das duas. A lista das marcas
   *  e a verificação lêem-no (`modelos/marcas.ts`, `modelos/verificar.ts`). */
  arrendatario?: "pessoas" | "empresa";
  /** Uma marca que só existe para pôr uma falta no texto dos modelos da Hooses
   *  (as `CORRECOES_AOS_MODELOS` é que a escrevem): num modelo próprio ficava
   *  sempre por preencher, e por isso a lista das marcas não a mostra e a
   *  verificação a diz (`modelos/marcas.ts`, `modelos/verificar.ts`). */
  soAviso?: true;
};

/** Texto de uma pessoa, limpo: espaços seguidos (e quebras de linha de um campo
 *  de várias linhas) passam a um, e vazio é nada. */
const limpo = (v: string | undefined) => {
  const t = v?.replace(/\s+/g, " ").trim();
  return t ? t : undefined;
};
const comMinuscula = (v: string | undefined) => {
  const t = limpo(v);
  return t ? t[0].toLocaleLowerCase("pt-PT") + t.slice(1) : undefined;
};
const numero = (v: number | undefined) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const positivo = (v: number | undefined) => { const x = numero(v); return x !== undefined && x > 0 ? x : undefined; };
const naoNegativo = (v: number | undefined) => { const x = numero(v); return x !== undefined && x >= 0 ? x : undefined; };
const seHouver = <T, R>(v: T | undefined, f: (x: T) => R) => (v === undefined ? undefined : f(v));

const ORDINAIS = ["primeiro", "segundo", "terceiro", "quarto", "quinto"];
const ordinal = (n: number) => ORDINAIS[n - 1] ?? `${n}.º`;

const proprietario = (c: ContextoDoPreenchimento, n: number): ProprietarioNoContrato => c.dados.proprietarios[n - 1] ?? {};
const titular = (c: ContextoDoPreenchimento, n: number): PessoaNoContrato => c.dados.titulares[n - 1] ?? {};

/** "de Ana Costa", ou "do proprietário" quando ainda não há nome. */
function doProprietario(c: ContextoDoPreenchimento, n: number) {
  const nome = limpo(proprietario(c, n).nome);
  if (nome) return `de ${nome}`;
  return c.dados.proprietarios.length > 1 ? `do ${ordinal(n)} proprietário` : "do proprietário";
}
/** "do cônjuge de Ana Costa", ou "do cônjuge do proprietário". */
const doConjuge = (c: ContextoDoPreenchimento, n: number) => `do cônjuge ${doProprietario(c, n)}`;
function doTitular(c: ContextoDoPreenchimento, n: number) {
  const nome = limpo(titular(c, n).nome);
  return nome ? `de ${nome}` : `do ${ordinal(n)} titular`;
}
/** "de Alexandre Costa", ou "do primeiro residente". */
function doResidente(c: ContextoDoPreenchimento, n: number) {
  const nome = limpo(titular(c, n).nome);
  return nome ? `de ${nome}` : `do ${ordinal(n)} residente`;
}
const empresa = (c: ContextoDoPreenchimento): EmpresaNoContrato => c.dados.empresa ?? {};
/** "Rui Silva, na qualidade de gerente, e Ana Costa, na qualidade de gerente". */
function representantesNoContrato(c: ContextoDoPreenchimento): string | undefined {
  const partes = (empresa(c).representantes ?? []).flatMap((r) => {
    const nome = limpo(r.nome);
    const qualidade = comMinuscula(r.qualidade);
    return nome && qualidade ? [`${nome}, na qualidade de ${qualidade}`] : [];
  });
  if (partes.length === 0) return undefined;
  return partes.length === 1 ? partes[0] : `${partes.slice(0, -1).join(", ")}, e ${partes[partes.length - 1]}`;
}

/** A duração em meses: a que vem, ou a que as datas dizem quando o fim é a
 *  véspera do mesmo dia N meses depois. */
function duracaoEmMeses(c: ContextoDoPreenchimento): number | undefined {
  const { duracaoMeses, inicio, fim } = c.dados.contrato;
  if (positivo(duracaoMeses) !== undefined && Number.isInteger(duracaoMeses)) return duracaoMeses;
  if (!inicio || !fim || !ISO.test(inicio) || !ISO.test(fim)) return undefined;
  const a = ISO.exec(inicio)!;
  const b = ISO.exec(fim)!;
  const aproximado = (Number(b[1]) - Number(a[1])) * 12 + (Number(b[2]) - Number(a[2])) + 1;
  for (const meses of [aproximado - 1, aproximado, aproximado + 1]) {
    if (meses > 0 && fimDoPrazo(inicio, meses) === fim.slice(0, 10)) return meses;
  }
  return undefined;
}
const fimDoContrato = (c: ContextoDoPreenchimento) => {
  const { inicio, fim } = c.dados.contrato;
  if (fim) return fim;
  const meses = duracaoEmMeses(c);
  return inicio && meses ? fimDoPrazo(inicio, meses) : undefined;
};

/** O valor do primeiro mês (3.4 nos quartos, 3.5 na casa inteira).
 *
 *  **Na casa inteira, proporcional aos dias**: o modelo di-lo ("Quando o
 *  contrato se inicie depois do primeiro dia do mês, a renda desse primeiro mês
 *  é proporcional aos dias de vigência"), e as notas fixam a conta — renda ×
 *  dias de vigência ÷ dias do mês, ao cêntimo.
 *
 *  **No quarto, a mensalidade inteira** — as três rubricas, porque o 3.4 fala
 *  "dos valores referidos nos pontos anteriores" —, que é o que o modelo
 *  escreve e o que a app cobra no primeiro mês (`gerarPagamentos` não faz
 *  proporção). Se o Bruno quiser proporção também nos quartos, é aqui. */
function valorDoPrimeiroMes(c: ContextoDoPreenchimento): number | undefined {
  const { inicio, rubricas } = c.dados.contrato;
  const renda = positivo(rubricas.rendaHabitacional);
  const m = inicio ? ISO.exec(inicio) : null;
  if (renda === undefined || !m) return undefined;
  if (c.modelo.unidade === "quarto") {
    const consumos = naoNegativo(rubricas.provisaoDeConsumos);
    const servicos = naoNegativo(rubricas.taxaDeServicos);
    if (consumos === undefined || servicos === undefined) return undefined;
    return renda + consumos + servicos;
  }
  const diasDoMes = new Date(Date.UTC(Number(m[1]), Number(m[2]), 0)).getUTCDate();
  const dias = diasDoMes - Number(m[3]) + 1;
  return Math.round((renda * dias * 100) / diasDoMes) / 100;
}

/** A frase de uma marca da licença. Nos modelos de quarto da Hooses o 1.3 só
 *  sabe dizer "foi emitida a licença", e uma casa com a licença dispensada ou
 *  requerida não cabe lá: diz-se isso, em vez de pedir um número que não
 *  existe. Um modelo próprio que peça o número fora do bloco da licença
 *  emitida (`{{#LICENCA_EMITIDA}}`) está na mesma, e di-lo com as palavras
 *  dele. */
function faltaDaLicenca(c: ContextoDoPreenchimento, especifica: string) {
  const licenca = c.dados.casa.licenca;
  if (c.modelo.origem === "organizacao" && licenca && licenca.situacao !== "emitida") {
    return `Este modelo pede a licença de utilização emitida, e a desta casa está ${licenca.situacao}`;
  }
  if (c.modelo.unidade === "quarto" && licenca && licenca.situacao !== "emitida") {
    return `O modelo de quarto só prevê a licença de utilização emitida, e a desta casa está ${licenca.situacao}`;
  }
  if (!licenca) return "Falta a situação da licença de utilização da casa: emitida, dispensada ou requerida";
  return especifica;
}

export const MARCAS: Record<string, DefinicaoDeMarca> = {
  /* --- O proprietário (um por cada, com @n) ---------------------------- */
  NOME_PROPRIETARIO: {
    leva: "O nome completo do proprietário. No parágrafo do IBAN não é ele: é o titular da conta ({{TITULAR_DA_CONTA}}).",
    vemDe: "proprietarios[n].nome",
    modelos: "todos",
    valor: (c, n) => limpo(proprietario(c, n).nome),
    falta: (c, n) => (c.dados.proprietarios.length > 1 ? `Falta o nome do ${ordinal(n)} proprietário` : "Falta o nome do proprietário"),
  },
  ESTADO_CIVIL: {
    leva: "O estado civil do proprietário, em minúscula e no género dele; casado, com o regime de bens.",
    vemDe: "proprietarios[n].estadoCivil",
    modelos: "todos",
    valor: (c, n) => comMinuscula(proprietario(c, n).estadoCivil),
    falta: (c, n) => `Falta o estado civil ${doProprietario(c, n)}`,
  },
  NATURALIDADE_PROPRIETARIO: {
    leva: "Freguesia e concelho, ou o país.",
    vemDe: "proprietarios[n].naturalidade",
    modelos: "casa",
    valor: (c, n) => limpo(proprietario(c, n).naturalidade),
    falta: (c, n) => `Falta a naturalidade ${doProprietario(c, n)}`,
  },
  DATA_NASCIMENTO_PROPRIETARIO: {
    leva: "A data de nascimento, por extenso.",
    vemDe: "proprietarios[n].dataNascimento",
    modelos: "casa",
    valor: (c, n) => dataNoContrato(proprietario(c, n).dataNascimento),
    falta: (c, n) => `Falta a data de nascimento ${doProprietario(c, n)}`,
  },
  TIPO_DOCUMENTO: {
    leva: "\"Cartão de Cidadão\", \"Passaporte\" ou \"Título de residência\".",
    vemDe: "proprietarios[n].documento.tipo",
    modelos: "todos",
    valor: (c, n) => limpo(proprietario(c, n).documento?.tipo),
    falta: (c, n) => `Falta o tipo de documento de identificação ${doProprietario(c, n)}`,
  },
  NUM_DOCUMENTO: {
    leva: "O número do documento de identificação.",
    vemDe: "proprietarios[n].documento.numero",
    modelos: "todos",
    valor: (c, n) => limpo(proprietario(c, n).documento?.numero),
    falta: (c, n) => `Falta o número do documento de identificação ${doProprietario(c, n)}`,
  },
  NIF_PROPRIETARIO: {
    leva: "O NIF, em nove algarismos seguidos.",
    vemDe: "proprietarios[n].nif",
    modelos: "todos",
    valor: (c, n) => seHouver(limpo(proprietario(c, n).nif), nifNoContrato),
    falta: (c, n) => `Falta o NIF ${doProprietario(c, n)}`,
  },
  MORADA_PROPRIETARIO: {
    leva: "A morada completa, com código postal. É o domicílio convencionado do Senhorio.",
    vemDe: "proprietarios[n].morada",
    modelos: "todos",
    valor: (c, n) => limpo(proprietario(c, n).morada),
    falta: (c, n) => `Falta a morada ${doProprietario(c, n)}`,
  },

  /* --- O cônjuge do proprietário, dentro de {{#COM_CONJUGE}} ------------ */
  NOME_CONJUGE: {
    leva: "O nome completo do cônjuge que dá consentimento.",
    vemDe: "proprietarios[n].conjuge.nome",
    modelos: "casa",
    valor: (c, n) => limpo(proprietario(c, n).conjuge?.nome),
    falta: (c, n) => `Falta o nome ${doConjuge(c, n)}`,
  },
  TIPO_DOCUMENTO_CONJUGE: {
    leva: "O tipo de documento de identificação do cônjuge.",
    vemDe: "proprietarios[n].conjuge.documento.tipo",
    modelos: "casa",
    valor: (c, n) => limpo(proprietario(c, n).conjuge?.documento?.tipo),
    falta: (c, n) => `Falta o tipo de documento ${doConjuge(c, n)}`,
  },
  NUM_DOCUMENTO_CONJUGE: {
    leva: "O número do documento de identificação do cônjuge.",
    vemDe: "proprietarios[n].conjuge.documento.numero",
    modelos: "casa",
    valor: (c, n) => limpo(proprietario(c, n).conjuge?.documento?.numero),
    falta: (c, n) => `Falta o número do documento ${doConjuge(c, n)}`,
  },
  NIF_CONJUGE: {
    leva: "O NIF do cônjuge, em nove algarismos seguidos.",
    vemDe: "proprietarios[n].conjuge.nif",
    modelos: "casa",
    valor: (c, n) => seHouver(limpo(proprietario(c, n).conjuge?.nif), nifNoContrato),
    falta: (c, n) => `Falta o NIF ${doConjuge(c, n)}`,
  },

  /* --- A conta da renda --------------------------------------------------- */
  IBAN_PROPRIETARIO: {
    leva: "O IBAN da conta da renda, em grupos de quatro (3.6 no quarto, 3.3 na casa inteira).",
    vemDe: "casa.contaDaRenda.iban",
    modelos: "todos",
    valor: (c) => seHouver(limpo(c.dados.casa.contaDaRenda?.iban), ibanNoContrato),
    falta: () => "Falta o IBAN da conta da renda",
  },

  /* --- Os titulares (_1 e _2 nos modelos) --------------------------------- */
  NOME_INQUILINO_n: {
    leva: "O nome completo do titular. O 1 é o principal, a quem vão as comunicações.",
    vemDe: "titulares[n].nome",
    modelos: "todos",
    arrendatario: "pessoas",
    valor: (c, n) => limpo(titular(c, n).nome),
    falta: (_, n) => `Falta o nome do ${ordinal(n)} titular`,
  },
  ESTADO_CIVIL_n: {
    leva: "O estado civil, em minúscula e no género que a pessoa escolheu.",
    vemDe: "titulares[n].estadoCivil",
    modelos: "todos",
    arrendatario: "pessoas",
    valor: (c, n) => comMinuscula(titular(c, n).estadoCivil),
    falta: (c, n) => `Falta o estado civil ${doTitular(c, n)}`,
  },
  NATURALIDADE_n: {
    leva: "Freguesia e concelho, ou o país.",
    vemDe: "titulares[n].naturalidade",
    modelos: "casa",
    arrendatario: "pessoas",
    valor: (c, n) => limpo(titular(c, n).naturalidade),
    falta: (c, n) => `Falta a naturalidade ${doTitular(c, n)}`,
  },
  DATA_NASCIMENTO_n: {
    leva: "A data de nascimento, por extenso.",
    vemDe: "titulares[n].dataNascimento",
    modelos: "casa",
    arrendatario: "pessoas",
    valor: (c, n) => dataNoContrato(titular(c, n).dataNascimento),
    falta: (c, n) => `Falta a data de nascimento ${doTitular(c, n)}`,
  },
  TIPO_DOCUMENTO_n: {
    leva: "\"Cartão de Cidadão\", \"Passaporte\" ou \"Título de residência\".",
    vemDe: "titulares[n].documento.tipo",
    modelos: "todos",
    arrendatario: "pessoas",
    valor: (c, n) => limpo(titular(c, n).documento?.tipo),
    falta: (c, n) => `Falta o tipo de documento de identificação ${doTitular(c, n)}`,
  },
  N_DOCUMENTO_n: {
    leva: "O número do documento de identificação.",
    vemDe: "titulares[n].documento.numero",
    modelos: "todos",
    arrendatario: "pessoas",
    valor: (c, n) => limpo(titular(c, n).documento?.numero),
    falta: (c, n) => `Falta o número do documento de identificação ${doTitular(c, n)}`,
  },
  VALIDADE_DOCUMENTO_n: {
    leva: "A validade do documento, por extenso.",
    vemDe: "titulares[n].documento.validade",
    modelos: "casa",
    arrendatario: "pessoas",
    valor: (c, n) => dataNoContrato(titular(c, n).documento?.validade),
    falta: (c, n) => `Falta a validade do documento de identificação ${doTitular(c, n)}`,
  },
  NIF_n: {
    leva: "O NIF, em nove algarismos seguidos.",
    vemDe: "titulares[n].nif",
    modelos: "todos",
    arrendatario: "pessoas",
    valor: (c, n) => seHouver(limpo(titular(c, n).nif), nifNoContrato),
    falta: (c, n) => `Falta o NIF ${doTitular(c, n)}`,
  },
  EMAIL_INQUILINO_n: {
    leva: "O email, para as comunicações do dia a dia.",
    vemDe: "titulares[n].email",
    modelos: "todos",
    arrendatario: "pessoas",
    valor: (c, n) => limpo(titular(c, n).email),
    falta: (c, n) => `Falta o email ${doTitular(c, n)}`,
  },
  TELEFONE_INQUILINO_n: {
    leva: "O telemóvel, como a app o escreve.",
    vemDe: "titulares[n].telemovel",
    modelos: "todos",
    arrendatario: "pessoas",
    valor: (c, n) => limpo(titular(c, n).telemovel),
    falta: (c, n) => `Falta o telemóvel ${doTitular(c, n)}`,
  },

  /* --- A empresa arrendatária (caderno da empresa arrendatária) ----------- */
  NOME_EMPRESA: {
    leva: "A firma da empresa que arrenda, como está na certidão permanente.",
    vemDe: "empresa.firma",
    modelos: "todos",
    arrendatario: "empresa",
    valor: (c) => limpo(empresa(c).firma),
    falta: () => "Falta a firma da empresa arrendatária",
  },
  NIPC_EMPRESA: {
    leva: "O NIPC da empresa, em nove algarismos seguidos.",
    vemDe: "empresa.nipc",
    modelos: "todos",
    arrendatario: "empresa",
    valor: (c) => seHouver(limpo(empresa(c).nipc), nifNoContrato),
    falta: () => "Falta o NIPC da empresa arrendatária",
  },
  SEDE_EMPRESA: {
    leva: "A sede da empresa, com o código postal e a localidade.",
    vemDe: "empresa.sede",
    modelos: "todos",
    arrendatario: "empresa",
    valor: (c) => limpo(empresa(c).sede),
    falta: () => "Falta a sede da empresa arrendatária",
  },
  REPRESENTANTES_EMPRESA: {
    leva: "Quem assina pela empresa, com a qualidade: \"Rui Silva, na qualidade de gerente\". Com vários, ligados por \"e\".",
    vemDe: "empresa.representantes",
    modelos: "todos",
    arrendatario: "empresa",
    valor: (c) => representantesNoContrato(c),
    falta: () => "Falta quem representa a empresa arrendatária na assinatura",
  },
  EMAIL_EMPRESA: {
    leva: "O email da empresa para a renda e as comunicações.",
    vemDe: "empresa.email",
    modelos: "todos",
    arrendatario: "empresa",
    valor: (c) => limpo(empresa(c).email),
    falta: () => "Falta o email da empresa arrendatária",
  },
  TELEFONE_EMPRESA: {
    leva: "O telefone da empresa para a renda e as comunicações.",
    vemDe: "empresa.telefone",
    modelos: "todos",
    arrendatario: "empresa",
    valor: (c) => limpo(empresa(c).telefone),
    falta: () => "Falta o telefone da empresa arrendatária",
  },

  /* --- Os residentes que a empresa indica ---------------------------------
     Dentro do bloco {{#CADA_RESIDENTE}} escrevem-se sem número, e o bloco
     numera-os (`numerarDoResidente`); fora dele, com _1, _2. */
  NOMES_DOS_RESIDENTES: {
    leva: "Os nomes de todos os residentes, numa frase: \"Alexandre Costa e Bruno Lima\".",
    vemDe: "residentes",
    modelos: "todos",
    arrendatario: "empresa",
    valor: (c) => {
      const nomes = c.dados.titulares.map((t) => limpo(t.nome));
      if (nomes.length === 0 || nomes.some((x) => !x)) return undefined;
      return nomes.length === 1 ? nomes[0] : `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`;
    },
    falta: (c) => (c.dados.titulares.length === 0
      ? "Faltam os residentes que a empresa indica"
      : "Falta o nome de um dos residentes"),
  },
  NOME_RESIDENTE_n: {
    leva: "O nome completo do residente, como está no documento de identificação.",
    vemDe: "residentes[n].nome",
    modelos: "todos",
    arrendatario: "empresa",
    valor: (c, n) => limpo(titular(c, n).nome),
    falta: (_, n) => `Falta o nome do ${ordinal(n)} residente`,
  },
  TIPO_DOCUMENTO_RESIDENTE_n: {
    leva: "\"Cartão de Cidadão\", \"Passaporte\" ou \"Título de residência\".",
    vemDe: "residentes[n].documento.tipo",
    modelos: "todos",
    arrendatario: "empresa",
    valor: (c, n) => limpo(titular(c, n).documento?.tipo),
    falta: (c, n) => `Falta o tipo de documento de identificação ${doResidente(c, n)}`,
  },
  N_DOCUMENTO_RESIDENTE_n: {
    leva: "O número do documento de identificação do residente.",
    vemDe: "residentes[n].documento.numero",
    modelos: "todos",
    arrendatario: "empresa",
    valor: (c, n) => limpo(titular(c, n).documento?.numero),
    falta: (c, n) => `Falta o número do documento de identificação ${doResidente(c, n)}`,
  },

  /* --- A entidade gestora ------------------------------------------------- */
  NOME_GESTORA: {
    leva: "A denominação: \"Hooses, Lda.\".",
    vemDe: "entidadeGestora.denominacao",
    modelos: "casa",
    valor: (c) => limpo(c.dados.entidadeGestora?.denominacao),
    falta: () => "Falta a denominação da entidade gestora",
  },
  NIPC_GESTORA: {
    leva: "O NIPC, em nove algarismos seguidos.",
    vemDe: "entidadeGestora.nipc",
    modelos: "casa",
    valor: (c) => seHouver(limpo(c.dados.entidadeGestora?.nipc), nifNoContrato),
    falta: () => "Falta o NIPC da entidade gestora",
  },
  MORADA_GESTORA: {
    leva: "A sede.",
    vemDe: "entidadeGestora.morada",
    modelos: "casa",
    valor: (c) => limpo(c.dados.entidadeGestora?.morada),
    falta: () => "Falta a sede da entidade gestora",
  },
  EMAIL_GESTORA: {
    leva: "O email oficial da gestora (16.5).",
    vemDe: "entidadeGestora.email",
    modelos: "casa",
    valor: (c) => limpo(c.dados.entidadeGestora?.email),
    falta: () => "Falta o email da entidade gestora",
  },
  TELEFONE_GESTORA: {
    leva: "O telefone oficial da gestora (16.5).",
    vemDe: "entidadeGestora.telefone",
    modelos: "casa",
    valor: (c) => limpo(c.dados.entidadeGestora?.telefone),
    falta: () => "Falta o telefone da entidade gestora",
  },
  MARCA_GESTORA: {
    leva: "O nome comercial da gestora: \"Hooses\". O modelo da Hooses escreve-o no 1.2 quando a gestora é um "
      + "prestador independente, em nome próprio.",
    vemDe: "entidadeGestora.marca",
    modelos: "casa",
    valor: (c) => limpo(c.dados.entidadeGestora?.marca),
    falta: () => "Falta o nome comercial da entidade gestora",
  },

  /* --- A casa e a unidade ------------------------------------------------- */
  MORADA_IMOVEL: {
    leva: "Rua, número, andar ou fração, código postal e localidade.",
    vemDe: "casa.morada",
    modelos: "todos",
    valor: (c) => limpo(c.dados.casa.morada),
    falta: () => "Falta a morada da casa",
  },
  TIPOLOGIA: {
    leva: "\"T2\".",
    vemDe: "casa.tipologia",
    modelos: "casa",
    valor: (c) => limpo(c.dados.casa.tipologia),
    falta: () => "Falta a tipologia da casa",
  },
  IDENTIFICACAO_PREDIAL: {
    leva: "A frase da matriz e da conservatória, inteira.",
    vemDe: "casa.identificacaoPredial",
    modelos: "todos",
    valor: (c) => limpo(c.dados.casa.identificacaoPredial),
    falta: () => "Falta a identificação predial da casa",
  },
  CERTIFICADO_ENERGETICO: {
    leva: "O número do certificado de desempenho energético.",
    vemDe: "casa.certificadoEnergetico.numero",
    modelos: "todos",
    valor: (c) => limpo(c.dados.casa.certificadoEnergetico?.numero),
    falta: () => "Falta o número do certificado energético da casa",
  },
  VALIDADE_CERTIFICADO: {
    leva: "A validade do certificado, por extenso.",
    vemDe: "casa.certificadoEnergetico.validade",
    modelos: "todos",
    valor: (c) => dataNoContrato(c.dados.casa.certificadoEnergetico?.validade),
    falta: () => "Falta a validade do certificado energético da casa",
  },
  LICENCA_UTILIZACAO: {
    leva: "O número da licença de utilização emitida.",
    vemDe: "casa.licenca.numero, com situacao \"emitida\"",
    modelos: "todos",
    valor: (c) => {
      const l = c.dados.casa.licenca;
      return l?.situacao === "emitida" ? limpo(l.numero) : undefined;
    },
    falta: (c) => faltaDaLicenca(c, "Falta o número da licença de utilização"),
  },
  DATA_LICENCA: {
    leva: "A data da licença, por extenso.",
    vemDe: "casa.licenca.data, com situacao \"emitida\"",
    modelos: "todos",
    valor: (c) => {
      const l = c.dados.casa.licenca;
      return l?.situacao === "emitida" ? dataNoContrato(l.data) : undefined;
    },
    falta: (c) => faltaDaLicenca(c, "Falta a data da licença de utilização"),
  },
  CAMARA_MUNICIPAL: {
    leva: "A entidade, com o nome inteiro: \"Câmara Municipal do Barreiro\". Não se escreve \"Câmara Municipal de\" antes dela: já vem no nome.",
    vemDe: "casa.licenca.camara, emitida ou requerida",
    modelos: "todos",
    valor: (c) => {
      const l = c.dados.casa.licenca;
      return l && l.situacao !== "dispensada" ? limpo(l.camara) : undefined;
    },
    falta: (c) => faltaDaLicenca(c, c.dados.casa.licenca?.situacao === "requerida"
      ? "Falta a câmara municipal a que a licença de utilização foi requerida"
      : "Falta a câmara municipal que emitiu a licença de utilização"),
  },
  DATA_PEDIDO_LICENCA: {
    leva: "A data em que a licença foi pedida, por extenso.",
    vemDe: "casa.licenca.dataDoPedido, com situacao \"requerida\"",
    modelos: "casa",
    valor: (c) => {
      const l = c.dados.casa.licenca;
      return l?.situacao === "requerida" ? dataNoContrato(l.dataDoPedido) : undefined;
    },
    falta: (c) => faltaDaLicenca(c, "Falta a data do pedido da licença de utilização"),
  },
  IDENTIFICACAO_QUARTO: {
    leva: "O nome do quarto: \"Quarto 3\".",
    vemDe: "unidade.nome",
    modelos: "quarto",
    valor: (c) => limpo(c.dados.unidade.nome),
    falta: () => "Falta a identificação do quarto",
  },

  /* --- O contrato ---------------------------------------------------------- */
  MOTIVO_DO_PRAZO: {
    leva: "Porque é que o contrato dura menos de um ano, como a gestão o escreveu: \"a deslocação profissional do residente para uma obra\". Só dentro do bloco {{#PRAZO_TRANSITORIO}}.",
    vemDe: "contrato.motivoDoPrazo",
    modelos: "todos",
    arrendatario: "empresa",
    /* Vem a meio de uma frase, a seguir a dois pontos e antes do ponto do
       modelo: sem a pontuação do fim, que dava "obra no Barreiro.." */
    valor: (c) => limpo(limpo(c.dados.contrato.motivoDoPrazo)?.replace(/[\s.;,:]+$/u, "")),
    falta: () => "Falta o motivo do prazo abaixo de um ano (art. 1095.º, n.º 3, do Código Civil)",
  },
  DURACAO_CONTRATO: {
    leva: "\"2 (dois) anos\", ou \"18 (dezoito) meses\" quando não são anos inteiros.",
    vemDe: "contrato.duracaoMeses, ou contada das datas",
    modelos: "todos",
    valor: (c) => seHouver(duracaoEmMeses(c), duracaoNoContrato),
    falta: () => "Falta a duração do contrato",
  },
  DATA_INICIO: {
    leva: "O primeiro dia, por extenso.",
    vemDe: "contrato.inicio",
    modelos: "todos",
    valor: (c) => dataNoContrato(c.dados.contrato.inicio),
    falta: () => "Falta a data de início do contrato",
  },
  DATA_FIM: {
    leva: "O último dia, por extenso: início + duração − 1 dia.",
    vemDe: "contrato.fim, ou contada do início e da duração",
    modelos: "todos",
    valor: (c) => dataNoContrato(fimDoContrato(c)),
    falta: () => "Falta a data de fim do contrato",
  },
  VALOR_RENDA: {
    leva: "A renda habitacional mensal, com o extenso.",
    vemDe: "contrato.rubricas.rendaHabitacional",
    modelos: "todos",
    valor: (c) => seHouver(positivo(c.dados.contrato.rubricas.rendaHabitacional), valorNoContrato),
    falta: () => "Falta o valor da renda",
  },
  VALOR_CONSUMOS: {
    leva: "A provisão para encargos de consumo (3.2), com o extenso.",
    vemDe: "contrato.rubricas.provisaoDeConsumos",
    modelos: "quarto",
    valor: (c) => seHouver(naoNegativo(c.dados.contrato.rubricas.provisaoDeConsumos), valorNoContrato),
    falta: () => "Falta o valor da provisão para encargos de consumo",
  },
  VALOR_MANUTENCAO: {
    leva: "A taxa de serviços e manutenção (3.3), com o extenso.",
    vemDe: "contrato.rubricas.taxaDeServicos",
    modelos: "quarto",
    valor: (c) => seHouver(naoNegativo(c.dados.contrato.rubricas.taxaDeServicos), valorNoContrato),
    falta: () => "Falta o valor da taxa de serviços e manutenção",
  },
  VALOR_INICIAL: {
    leva: "O que se paga pelo primeiro mês: no quarto a mensalidade inteira, na casa a renda proporcional aos dias.",
    vemDe: "contada de contrato.inicio e das rubricas",
    modelos: "todos",
    valor: (c) => seHouver(valorDoPrimeiroMes(c), valorNoContrato),
    falta: () => "Falta o valor do primeiro mês, que se conta da data de início e das rubricas",
  },
  PRIMEIRO_MES: {
    leva: "O mês do início, por extenso e em minúscula: \"novembro\".",
    vemDe: "contrato.inicio",
    modelos: "todos",
    valor: (c) => dataNoContrato(c.dados.contrato.inicio)?.split(" de ")[1],
    falta: () => "Falta a data de início do contrato",
  },
  PRIMEIRO_ANO: {
    leva: "O ano do início: \"2026\".",
    vemDe: "contrato.inicio",
    modelos: "todos",
    valor: (c) => {
      const inicio = c.dados.contrato.inicio;
      return inicio && dataNoContrato(inicio) ? inicio.slice(0, 4) : undefined;
    },
    falta: () => "Falta a data de início do contrato",
  },
  /* Zero não é o mesmo que nada. Sem número, falta o valor. Com zero, o valor
     está escrito e os modelos é que não o sabem dizer: o de quarto cobra a
     caução no 3.4 e retém-na no 10.2, e "acrescido de 0,00 € a título
     de caução" não é uma cláusula. Fica por preencher, com a razão certa, e o
     contrato não segue — o "Novo contrato" já o avisou (`avisosDoModelo`). Na
     casa inteira escreve-se o zero no 3.5, e quem o recusa é o 3.6, que pede
     duas rendas (`CAUCAO_DO_MODELO_DE_CASA`): uma falta só, no sítio da
     regra. As duas regras são do texto da Hooses: num modelo próprio a caução
     escreve-se como vier, zero incluído, que é um valor. */
  VALOR_CAUCAO: {
    leva: "A caução, com o extenso. Nos modelos de quarto da Hooses tem de ser maior do que zero; na casa inteira, o 3.6 confere-a.",
    vemDe: "contrato.caucao",
    modelos: "todos",
    valor: (c) => seHouver(
      c.modelo.unidade === "casa" || c.modelo.origem === "organizacao"
        ? naoNegativo(c.dados.contrato.caucao)
        : positivo(c.dados.contrato.caucao),
      valorNoContrato,
    ),
    falta: (c) => (numero(c.dados.contrato.caucao) === 0
      ? `O modelo de quarto prevê uma caução (ponto 3.4), e a deste contrato é de ${euros(0)}`
      : "Falta o valor da caução"),
  },
  /* O imposto do selo do arrendamento, a cargo do arrendatário (decisões do Bruno a
     28 de outubro de 2026): num quarto, 10 % do valor mensal global, a renda e as
     despesas somadas; numa casa inteira, 10 % da renda, que é o único valor que o
     contrato escreve (`impostoDoSeloDe`). Sem a renda não se conta: é ela que faz
     o contrato. Os quatro modelos da Hooses escrevem-no no 3.8 (quarto) e no 17.3
     (casa inteira). */
  IMPOSTO_DO_SELO: {
    leva: "O imposto do selo do arrendamento, a cargo do arrendatário, com o extenso: num quarto, 10 % do valor mensal global (a renda, a provisão de consumos e a taxa de serviços, somadas); numa casa inteira, 10 % da renda.",
    vemDe: "contado de contrato.rubricas e do tipo da unidade",
    modelos: "todos",
    valor: (c) => seHouver(
      positivo(c.dados.contrato.rubricas.rendaHabitacional),
      () => valorNoContrato(impostoDoSeloDe(c.dados.contrato.rubricas, c.dados.unidade.tipo)),
    ),
    falta: () => "Falta o valor da renda, de que se conta o imposto do selo",
  },
  LOCALIDADE_CONTRATO: {
    leva: "Onde o contrato se celebra.",
    vemDe: "contrato.localidade",
    modelos: "todos",
    valor: (c) => limpo(c.dados.contrato.localidade),
    falta: () => "Falta a localidade onde o contrato é celebrado",
  },
  DATA_CONTRATO: {
    leva: "O dia em que o documento sai para assinatura, por extenso.",
    vemDe: "contrato.data",
    modelos: "todos",
    valor: (c) => dataNoContrato(c.dados.contrato.data),
    falta: () => "Falta a data do contrato, que é o dia em que sai para assinatura",
  },
};

/** As marcas que o código põe no texto, e que não estão em nenhum modelo. */
export const MARCAS_DO_CODIGO: Record<string, DefinicaoDeMarca> = {
  /* O que fica no lugar do bloco {{#CADA_RESIDENTE}} quando ainda não há
     residentes: sem isto, o bloco desaparecia sem ninguém dar pela falta. */
  SEM_RESIDENTES: {
    leva: "O aviso de que a empresa ainda não indicou quem vai morar.",
    vemDe: "residentes",
    modelos: "todos",
    arrendatario: "empresa",
    soAviso: true,
    valor: () => undefined,
    falta: () => "Faltam os residentes que a empresa indica",
  },
  /** O `{{NOME_PROPRIETARIO}}` do parágrafo do IBAN (3.6 no quarto, 3.3 na
   *  casa inteira) é o titular da conta e não o Senhorio: com dois
   *  proprietários e uma conta só, o nome do banco é um e o Senhorio são dois. */
  TITULAR_DA_CONTA: {
    leva: "O titular da conta da renda, como o banco o tem. Pode ser só um dos proprietários. Um {{NOME_PROPRIETARIO}} no mesmo parágrafo do IBAN lê-se também assim.",
    vemDe: "casa.contaDaRenda.titular",
    modelos: "todos",
    valor: (c) => limpo(c.dados.casa.contaDaRenda?.titular),
    falta: () => "Falta o titular da conta da renda",
  },
  /** No lugar dos três blocos da licença, quando a casa não diz qual é. */
  SITUACAO_DA_LICENCA: {
    leva: "Nada: é só o aviso.",
    vemDe: "casa.licenca, quando falta",
    modelos: "casa",
    soAviso: true,
    valor: () => undefined,
    falta: (c) => faltaDaLicenca(c, ""),
  },
  /** No 2.2 dos modelos de quarto, quando o contrato não dura doze meses. */
  PRAZO_DO_MODELO_DE_QUARTO: {
    leva: "Nada: é só o aviso.",
    vemDe: "contrato.duracaoMeses",
    modelos: "quarto",
    soAviso: true,
    valor: () => undefined,
    falta: (c) => {
      const meses = duracaoEmMeses(c);
      return "O modelo de quarto fixa o prazo em um ano (ponto 2.2), "
        + (meses ? `e este contrato tem ${duracaoNoContrato(meses)}` : "e as datas deste contrato não fazem um ano");
    },
  },
  /** No 3.6 dos modelos de casa inteira, quando a caução não é de duas rendas. */
  CAUCAO_DO_MODELO_DE_CASA: {
    leva: "Nada: é só o aviso.",
    vemDe: "contrato.caucao e contrato.rubricas.rendaHabitacional",
    modelos: "casa",
    soAviso: true,
    valor: () => undefined,
    falta: (c) => {
      const renda = c.dados.contrato.rubricas.rendaHabitacional ?? 0;
      return `O modelo de casa inteira fixa a caução em duas rendas (ponto 3.6), que são ${euros(2 * renda)}, `
        + `e a deste contrato é de ${euros(c.dados.contrato.caucao ?? 0)}`;
    },
  },
};

/** As marcas do residente, que dentro do bloco {{#CADA_RESIDENTE}} se escrevem
 *  sem número e o bloco numera (`_1`, `_2`…). */
const DO_RESIDENTE = new Set(["NOME_RESIDENTE", "TIPO_DOCUMENTO_RESIDENTE", "N_DOCUMENTO_RESIDENTE"]);

/** As marcas do proprietário, que se numeram com `@n` quando há vários. */
const DO_PROPRIETARIO = new Set([
  "NOME_PROPRIETARIO", "ESTADO_CIVIL", "NATURALIDADE_PROPRIETARIO", "DATA_NASCIMENTO_PROPRIETARIO",
  "TIPO_DOCUMENTO", "NUM_DOCUMENTO", "NIF_PROPRIETARIO", "MORADA_PROPRIETARIO",
  "NOME_CONJUGE", "TIPO_DOCUMENTO_CONJUGE", "NUM_DOCUMENTO_CONJUGE", "NIF_CONJUGE",
]);

/** Os blocos condicionais `{{#NOME}}…{{/NOME}}` dos modelos de casa inteira, e
 *  quantas vezes cada um aparece: nenhuma, uma, ou — no do cônjuge — uma por
 *  cada proprietário que tenha cônjuge a dar consentimento. Cada vez é o
 *  índice do proprietário (0 quando o bloco não é de ninguém). `leva` é o que
 *  a lista das marcas diz de cada um a quem escreve um modelo
 *  (`modelos/marcas.ts`). */
export const BLOCOS: Record<string, {
  leva: string;
  mostraQuando: string;
  vezes: (c: ContextoDoPreenchimento) => number[];
  /** O que se numera em cada cópia: as marcas do proprietário (`@n`, o de
   *  sempre) ou as do residente (`_n`, no {{#CADA_RESIDENTE}}). */
  numera?: "residente";
  /** De que arrendatário é o bloco, como nas marcas. */
  arrendatario?: "pessoas" | "empresa";
}> = {
  CADA_RESIDENTE: {
    leva: "Repete-se por cada residente que a empresa indica, com {{NOME_RESIDENTE}}, {{TIPO_DOCUMENTO_RESIDENTE}} e {{N_DOCUMENTO_RESIDENTE}} lá dentro, sem número. As cópias juntam-se com uma linha em branco: um item de lista, um parágrafo, ou uma linha de assinatura.",
    mostraQuando: "uma vez por residente; sem nenhum, a falta",
    vezes: (c) => c.dados.titulares.map((_, i) => i + 1),
    numera: "residente",
    arrendatario: "empresa",
  },
  PRAZO_TRANSITORIO: {
    leva: "O que só se escreve num contrato com menos de um ano, para fins especiais transitórios (art. 1095.º, n.º 3, do Código Civil): o motivo vai lá dentro, em {{MOTIVO_DO_PRAZO}}.",
    mostraQuando: "a duração é abaixo de doze meses",
    vezes: (c) => { const meses = duracaoEmMeses(c); return meses !== undefined && meses < 12 ? [0] : []; },
    arrendatario: "empresa",
  },
  COM_CONJUGE: {
    leva: "O que só se escreve quando um proprietário casado tem cônjuge que dá consentimento (art. 1682.º-A do Código Civil). Repete-se por cada um, e as marcas do cônjuge vão lá dentro.",
    mostraQuando: "um proprietário tem `conjuge`; repete-se por cada um que tenha",
    vezes: (c) => c.dados.proprietarios.flatMap((p, i) => (p.conjuge ? [i + 1] : [])),
  },
  LICENCA_EMITIDA: {
    leva: "O que se escreve quando a licença de utilização da casa está emitida: o número, a data e a câmara vão lá dentro.",
    mostraQuando: "casa.licenca.situacao é \"emitida\"",
    vezes: (c) => (c.dados.casa.licenca?.situacao === "emitida" ? [0] : []),
  },
  LICENCA_DISPENSADA: {
    leva: "O que se escreve quando a casa está dispensada de licença de utilização, por ser anterior a 7 de agosto de 1951.",
    mostraQuando: "casa.licenca.situacao é \"dispensada\"",
    vezes: (c) => (c.dados.casa.licenca?.situacao === "dispensada" ? [0] : []),
  },
  LICENCA_REQUERIDA: {
    leva: "O que se escreve quando a licença de utilização foi pedida e ainda não está emitida: a data do pedido e a câmara vão lá dentro.",
    mostraQuando: "casa.licenca.situacao é \"requerida\"",
    vezes: (c) => (c.dados.casa.licenca?.situacao === "requerida" ? [0] : []),
  },
};

/* ==========================================================================
   O QUE O CÓDIGO MUDA NO TEXTO
   ==========================================================================
   Os modelos não se alteram nem se copiam. Há sítios onde o texto de um
   modelo não bate com os dados, e resolvem-se ao preencher, à vista e com a
   razão escrita: a câmara municipal reescreve-se, que é gramática; o prazo dos
   quartos e a caução da casa inteira marcam-se como falta, porque mudá-los era
   mudar texto jurídico que depende de cada contrato.

   E há as que vêm de uma decisão do Bruno que os modelos ainda não dizem: o
   Regulamento Interno passou a ir **dentro do PDF do contrato**, como anexo, e
   **sem QR codes** (caderno `docs/cadernos/2026-10-07-regulamento-da-casa.md`,
   decisões 1 a 3, de 11 de outubro de 2026). Nos de quarto, as frases que o
   davam por QR code ou por uma ligação do Google Docs passam a dizer que vai
   anexo, as imagens dos códigos saem, e o 6.2 b) deixa de remeter para um
   "sistema QrCode" que não existe; nos de casa inteira, que não falavam de
   regulamento nenhum, entra a remissão para ele como Anexo III. São texto
   jurídico mudado, e ficam aqui até o Bruno (ou o jurista) as ler e as passar
   para os ficheiros dos modelos; as notas do regulamento
   (`template_regulation/Notas do modelo.md`, secção 5) têm o antes e o depois
   de cada uma.

   E a cópia do certificado energético no Anexo II dos de casa inteira, que
   passou a ser escolha de cada contrato, desligada por omissão (11 de outubro
   de 2026): sem ela, o 1.2 e o Anexo II escrevem-se sem a cópia.

   Procuram texto exato: quando o Bruno corrigir o modelo, deixam de encontrar
   o que procuram e não fazem nada.

   **Só nos modelos da Hooses** (caderno de 11 de outubro de 2026, secção 1, e
   "O que muda a 12 de outubro"): todas, as condicionais incluídas — o prazo dos
   quartos, a caução da casa inteira, o 6.2 b) sem QR e a cópia do certificado.
   São frases do texto do Bruno, e num modelo próprio seriam mexidas no texto de
   outra organização; uma que por acaso encontrasse lá a mesma frase mudava-a
   sem ninguém o ter decidido. Por isso a caixa da cópia do certificado não
   aparece com um modelo próprio (`contratoComModeloDaHooses`, em
   `modelos/loja.ts`).

   Os vários proprietários fazem-se também aqui, mais abaixo
   (`repetirOSenhorio`), porque os modelos têm um Senhorio só — e esses valem
   para todos os modelos, como a conta da renda e os blocos: não mudam frase
   nenhuma, dão a cada marca o seu dono. */

export type CorrecaoAoModelo = {
  modelos: IdDoModelo[];
  procura: string;
  troca: string;
  /** Quando só se aplica nalguns contratos. */
  quando?: (c: ContextoDoPreenchimento) => boolean;
  porque: string;
};

/* As duas frases que dão a cópia do certificado energético como parte do Anexo
   II, tal como estão nos dois modelos de casa inteira (iguais nos dois,
   conferidas a 12 de outubro de 2026): o fim do 1.2, e as alíneas do Anexo II
   da a) até ao princípio da c). As alíneas vão inteiras, numa procura só, e não
   letra a letra: tirar a a) e mudar a letra às outras por partes deixava duas
   alíneas a) se o Bruno mexesse numa delas. */
const CERTIFICADO_NO_1_2 = ", cuja cópia integra o Anexo II.";
const DO_CONDOMINIO = "Sendo o locado fração autónoma de prédio em propriedade horizontal, o regulamento do condomínio, "
  + "quando exista;";
const DA_LICENCA = "Nos casos em que o ponto 1.3 o preveja,";
const ALINEAS_COM_O_CERTIFICADO = "**a)** A cópia do certificado de desempenho energético referido no ponto 1.2;\n\n"
  + `**b)** ${DO_CONDOMINIO}\n\n**c)** ${DA_LICENCA}`;
const ALINEAS_SEM_O_CERTIFICADO = `**a)** ${DO_CONDOMINIO}\n\n**b)** ${DA_LICENCA}`;

/** Se o contrato se escreve sem a cópia do certificado: sem a escolha
 *  (`anexarCertificadoEnergetico`), e só enquanto o modelo tiver as duas frases.
 *  **Mudam as duas ou nenhuma**: um 1.2 a dizer que a cópia integra o Anexo II
 *  ao lado de um Anexo II que não a lista — ou o contrário — contradizia-se, e
 *  era o que ficava se o Bruno mexesse numa frase e não na outra. Então fica o
 *  texto do modelo, com a cópia, que é o que os contratos diziam antes de a
 *  escolha existir. */
function semACopiaDoCertificado(c: ContextoDoPreenchimento): boolean {
  if (c.dados.contrato.anexarCertificadoEnergetico) return false;
  const texto = c.modelo.texto.replace(/\r\n?/g, "\n");
  return texto.includes(CERTIFICADO_NO_1_2) && texto.includes(ALINEAS_COM_O_CERTIFICADO);
}

/* A frase do 1.2 dos dois modelos de casa inteira que identifica a gestora,
   com as marcas já sem os escapes (`prepararTexto`). */
const FRASE_DA_GESTORA_COLECTIVA = "{{NOME_GESTORA}}, pessoa coletiva n.º {{NIPC_GESTORA}}, com sede em "
  + "{{MORADA_GESTORA}}, adiante designada como Entidade Gestora";
const PORQUE_DA_GESTORA_SINGULAR = "O 1.2 dos modelos de casa inteira identifica a Entidade Gestora como pessoa "
  + "coletiva, com sede. Quem gere as casas pode ser um prestador independente, em nome próprio (o Bruno, a 13 de "
  + "outubro de 2026; é o que a minuta do contrato de prestação de serviços da Hooses faz, com o Bruno como "
  + "trabalhador independente sob a marca comercial Hooses), e esse não tem NIPC nem sede: tem NIF e domicílio "
  + "profissional. A frase passa a dizê-lo, com o nome comercial quando o há. O jurista confirma a redação.";

export const CORRECOES_AOS_MODELOS: CorrecaoAoModelo[] = [
  {
    modelos: ["quarto-1", "quarto-2"],
    procura: "Câmara Municipal de {{CAMARA_MUNICIPAL}}",
    troca: "{{CAMARA_MUNICIPAL}}",
    porque: "A marca leva o nome inteiro da entidade (\"Câmara Municipal do Barreiro\"), como as notas "
      + "para revisão jurídica fixam e como os modelos de casa inteira já escrevem, e o 1.3 dos modelos "
      + "de quarto põe \"Câmara Municipal de\" antes dela: dava \"pela Câmara Municipal de Câmara "
      + "Municipal do Barreiro\". As notas mandam corrigir o modelo para \"pela {{CAMARA_MUNICIPAL}}\".",
  },
  {
    modelos: ["quarto-1", "quarto-2"],
    procura: "pelo prazo de um ano,",
    troca: "pelo prazo de um ano {{PRAZO_DO_MODELO_DE_QUARTO}},",
    quando: (c) => {
      const meses = duracaoEmMeses(c);
      const temDatas = Boolean(c.dados.contrato.inicio && c.dados.contrato.fim);
      return meses !== undefined ? meses !== 12 : temDatas;
    },
    porque: "O 2.2 dos modelos de quarto escreve \"um ano\" à mão, e a app deixa escolher a duração. Um "
      + "contrato de outra duração dizia um prazo e umas datas que não batem. Não se reescreve o prazo "
      + "(é texto jurídico): marca-se como falta, e o contrato não segue até o modelo passar a "
      + "{{DURACAO_CONTRATO}}, como as notas pedem, ou a duração ser de doze meses.",
  },
  {
    modelos: ["casa-1", "casa-2", "casa-empresa"],
    procura: "A caução, correspondente a duas rendas,",
    troca: "A caução, correspondente a duas rendas {{CAUCAO_DO_MODELO_DE_CASA}},",
    /* Zero é uma caução diferente de duas rendas, e é aqui que se diz: com
       `positivo`, a de zero escapava a esta regra e ficava só o "Falta" do
       3.5, que não era verdade. */
    quando: (c) => {
      const caucao = naoNegativo(c.dados.contrato.caucao);
      const renda = positivo(c.dados.contrato.rubricas.rendaHabitacional);
      return caucao !== undefined && renda !== undefined && Math.abs(caucao - 2 * renda) >= 0.005;
    },
    porque: "O 3.6 dos modelos de casa inteira diz que a caução corresponde a duas rendas, que é também o "
      + "máximo da lei (art. 1076.º, n.º 2, do CC), e a app deixa mudar a caução de um rascunho. Uma caução "
      + "de outro valor dizia uma coisa no 3.5 e outra no 3.6: marca-se como falta.",
  },

  /* --- A gestora em nome próprio ------------------------------------------ */
  /* O 1.2 dos modelos de casa inteira dá a gestora como "pessoa coletiva n.º",
     "com sede em". Um prestador independente não tem NIPC nem sede: tem NIF e
     domicílio. Duas correções, uma com o nome comercial e outra sem ele, para a
     frase nunca ficar com a falta do nome comercial no meio. */
  {
    modelos: ["casa-1", "casa-2", "casa-empresa"],
    procura: FRASE_DA_GESTORA_COLECTIVA,
    troca: "{{NOME_GESTORA}}, contribuinte n.º {{NIPC_GESTORA}}, com domicílio profissional em {{MORADA_GESTORA}}, "
      + "que presta este serviço em nome próprio, sob a marca comercial {{MARCA_GESTORA}}, adiante designada como "
      + "Entidade Gestora",
    quando: (c) => c.dados.entidadeGestora?.natureza === "singular" && Boolean(limpo(c.dados.entidadeGestora.marca)),
    porque: PORQUE_DA_GESTORA_SINGULAR,
  },
  {
    modelos: ["casa-1", "casa-2", "casa-empresa"],
    procura: FRASE_DA_GESTORA_COLECTIVA,
    troca: "{{NOME_GESTORA}}, contribuinte n.º {{NIPC_GESTORA}}, com domicílio profissional em {{MORADA_GESTORA}}, "
      + "que presta este serviço em nome próprio, adiante designada como Entidade Gestora",
    quando: (c) => c.dados.entidadeGestora?.natureza === "singular" && !limpo(c.dados.entidadeGestora.marca),
    porque: PORQUE_DA_GESTORA_SINGULAR,
  },

  /* --- O Regulamento Interno, anexo e sem QR codes ------------------------ */
  {
    modelos: ["quarto-1", "quarto-2"],
    procura: "Regulamento Interno (QrCode no Anexo I)",
    troca: "Regulamento Interno (Anexo I)",
    porque: "A declaração por baixo das assinaturas diz que o Arrendatário recebeu o Regulamento Interno pelo QR "
      + "code do Anexo I. O regulamento passou a ir dentro do PDF do contrato, a seguir à última página, e os QR "
      + "codes saíram (decisões 1 e 3 do caderno do regulamento, 11 de outubro de 2026): recebe-o no próprio "
      + "documento que assina.",
  },
  /* A mesma frase acaba em `/view` num modelo e em `/viewaaos` no outro (a
     ligação partida que o "Por decidir" já aponta). Uma correção por modelo,
     com o texto inteiro de cada um: procurar só até `/view` deixava o "aaos"
     pendurado no fim da frase nova. */
  {
    modelos: ["quarto-1"],
    procura: "Regulamento Interno, parte integrante deste contrato nos termos do ponto 16.3: "
      + "https\\://docs.google.com/document/d/1DNpbHySbQJk\\_Gz8K3Wv4RoSXmIHHVKgiDFYJCve7bCc/view",
    troca: "Regulamento Interno, parte integrante deste contrato nos termos do ponto 16.3, anexo a este documento.",
    porque: "O Anexo I dava o Regulamento Interno por uma ligação para um documento do Google Docs, que não é o "
      + "regulamento de casa nenhuma em particular e que se pode mudar sem o contrato saber. O regulamento de "
      + "cada casa vai agora anexo ao contrato, no mesmo PDF, e é esse que se assina.",
  },
  {
    modelos: ["quarto-2"],
    procura: "Regulamento Interno, parte integrante deste contrato nos termos do ponto 16.3: "
      + "https\\://docs.google.com/document/d/1DNpbHySbQJk\\_Gz8K3Wv4RoSXmIHHVKgiDFYJCve7bCc/viewaaos",
    troca: "Regulamento Interno, parte integrante deste contrato nos termos do ponto 16.3, anexo a este documento.",
    porque: "A mesma frase do modelo de um arrendatário, com a ligação partida em \"/viewaaos\": o regulamento vai "
      + "anexo, no mesmo PDF.",
  },
  {
    modelos: ["quarto-1", "quarto-2"],
    procura: "![][image1]",
    troca: "",
    porque: "A imagem com os dois QR codes do regulamento, em português e em inglês, no fim do Anexo I. Sem QR codes "
      + "(decisão 3): o regulamento vai a seguir, no mesmo PDF. A assinatura \"Uma casa: Hooses\" (`image2`) fica.",
  },
  {
    modelos: ["quarto-1", "quarto-2"],
    procura: "(sistema QrCode)",
    troca: "(aplicação de reservas)",
    porque: "O 6.2 b) dá como fundamento de resolução o desrespeito reiterado pelos horários e métodos de reserva dos "
      + "equipamentos \"(sistema QrCode)\". Não há QR codes: o Bruno decidiu a 11 de outubro de 2026 (decisão 3 do "
      + "caderno do regulamento) que \"por fins de escalabilidade penso que não será necessário ter os QR codes\", e as "
      + "reservas fazem-se na aplicação, como diz o 5.1 do regulamento. Um fundamento de resolução que remete para um "
      + "sistema que não existe está errado. Uma revisão anterior tinha tirado esta correção por não estar na lista do "
      + "caderno (secção 4), mas a lista estava incompleta: é a mesma decisão que tira os outros QR codes. É texto de "
      + "um fundamento de resolução, e o jurista confirma a redação (secção 5 das notas do regulamento).",
  },
  {
    modelos: ["casa-1", "casa-2"],
    procura: "as regras de higiene, de sossego e de boa vizinhança e, quando existam, o regulamento do condomínio",
    troca: "as regras de higiene, de sossego e de boa vizinhança, o Regulamento Interno (Anexo III) e, quando "
      + "existam, o regulamento do condomínio",
    porque: "Os modelos de casa inteira não falavam de regulamento nenhum, e todos os contratos o levam desde 11 de "
      + "outubro de 2026 (decisão 2): o de casa inteira, como Anexo III, a seguir ao I (auto de entrega) e ao II "
      + "(documentos do imóvel). O 6.3, que é onde o contrato diz as regras que o Arrendatário cumpre, passa a "
      + "dizer também esta.",
  },
  {
    modelos: ["casa-1", "casa-2"],
    procura: "o Anexo II, juntamente com o contrato;",
    troca: "o Anexo II e o Anexo III, juntamente com o contrato;",
    porque: "O 19.3 diz quando se assina cada anexo. O Anexo III, o regulamento, vai no mesmo PDF e assina-se com o "
      + "contrato, como o II.",
  },

  /* --- A cópia do certificado energético no Anexo II, por escolha ---------- */
  {
    modelos: ["casa-1", "casa-2", "casa-empresa"],
    procura: CERTIFICADO_NO_1_2,
    troca: ".",
    quando: semACopiaDoCertificado,
    porque: "O 1.2 identifica o certificado de desempenho energético pelo número e pela validade, e diz que a cópia "
      + "integra o Anexo II. O Bruno, a 11 de outubro de 2026, a ver um PDF: \"não me parece que seja necessária a "
      + "cópia do certificado energético como anexo II, só de forma opcional\". Passou a ser uma escolha de cada "
      + "contrato, desligada por omissão (`anexarCertificadoEnergetico`, nas condições do rascunho). Sem ela, o 1.2 "
      + "fica com a identificação do certificado e deixa de dizer que a cópia vai anexa; com ela, fica como o modelo. "
      + "Que a cópia anexa pode ser facultativa é o jurista que o confirma.",
  },
  {
    modelos: ["casa-1", "casa-2", "casa-empresa"],
    procura: ALINEAS_COM_O_CERTIFICADO,
    troca: ALINEAS_SEM_O_CERTIFICADO,
    quando: semACopiaDoCertificado,
    porque: "A mesma escolha, no Anexo II: sem a cópia, sai a alínea a), que a lista, e a b) e a c) passam a a) e b). "
      + "Nenhuma frase dos modelos de casa inteira cita as alíneas do Anexo II pela letra — o 1.3 e o 1.5 remetem "
      + "para o anexo inteiro, e a \"alínea d)\" da f) do Anexo I é a do Anexo I —, e por isso mudar-lhes a letra não "
      + "parte remissão nenhuma.",
  },
];

/* ==========================================================================
   PREENCHER
   ========================================================================== */

/** Lê o documento de um contrato. Não falha com dados incompletos: o que
 *  falta vem em `faltas` e aparece no texto. */
export function preencherDocumento(dados: DadosDoDocumento): DocumentoPreenchido {
  const modelo = escolherModelo(dados);
  if (modelo.indisponivel) return documentoIndisponivel(modelo, "Contrato de arrendamento");
  const c: ContextoDoPreenchimento = {
    modelo,
    dados: {
      ...dados,
      /* Sem proprietário nenhum, o parágrafo do Senhorio fica com um vazio, e
         cada buraco dele aparece como falta. */
      proprietarios: dados.proprietarios.length > 0 ? dados.proprietarios : [{}],
    },
  };

  const faltas: Falta[] = [];
  /* Os modelos de pessoas e o do quarto com empresa são de um ou dois; o da
     casa inteira com empresa repete os residentes, quantos forem. */
  if (dados.empresa === undefined && dados.titulares.length > 2) {
    faltas.push({
      frase: `Os modelos preveem no máximo dois titulares, e este contrato tem ${dados.titulares.length}`,
    });
  } else if (dados.empresa !== undefined && dados.unidade.tipo === "quarto" && dados.titulares.length > 2) {
    faltas.push({
      frase: `O modelo de quarto com empresa prevê no máximo dois residentes, e este contrato tem ${dados.titulares.length}`,
    });
  }

  const fonte = prepararTexto(c, faltas);
  /* Um contrato com empresa abaixo de um ano tem de exarar o motivo (art.
     1095.º, n.º 3, do CC). Um modelo próprio que não escreve a marca deixava o
     motivo guardado no rascunho e fora do papel: fica a falta, que trava o envio. */
  if (dados.empresa !== undefined && !fonte.includes("{{MOTIVO_DO_PRAZO}}")) {
    const meses = duracaoEmMeses(c);
    if (meses !== undefined && meses < 12) {
      faltas.push({
        frase: "Este modelo não escreve o motivo do prazo abaixo de um ano, que a lei manda escrever no contrato "
          + "(art. 1095.º, n.º 3, do Código Civil)",
      });
    }
  }
  const blocos = arrumar(lerMarkdown(fonte), (linhas) => preencherLinhas(linhas, c, faltas));

  const vistas = new Set<string>();
  const unicas = faltas.filter((f) => (vistas.has(f.frase) ? false : (vistas.add(f.frase), true)));
  const titulo = blocos.find((b) => b.tipo === "titulo" && b.papel === "documento");

  return {
    modelo,
    titulo: titulo && titulo.tipo === "titulo" ? textoDasPecas(titulo.conteudo) : "Contrato de arrendamento",
    blocos,
    faltas: unicas,
  };
}

/** O que falta ao texto do contrato, sem o regulamento que vai anexo. O que
 *  trava o "Enviar para assinatura" é o ficheiro inteiro, o contrato e o
 *  anexo: `faltasDoContratoComOAnexo`, em `regulamento.ts`. */
export const faltasDoDocumento = (dados: DadosDoDocumento) => preencherDocumento(dados).faltas;

/* --------------------------------------------------------------------------
   Preparar o texto, antes de o ler
   ------------------------------------------------------------------------ */

function prepararTexto(c: ContextoDoPreenchimento, faltas: Falta[]): string {
  /* As marcas sem escapes e sem espaços: "{{NOME\_X}}" passa a "{{NOME_X}}" e
     "{{# BLOCO }}" a "{{#BLOCO}}", e o resto do caminho só tem de procurar uma
     forma. É a leitura da verificação (`nomeDaMarca`): um modelo que ela
     deixou guardar lê-se aqui da mesma maneira. */
  let fonte = c.modelo.texto
    .replace(/\r\n?/g, "\n")
    .replace(/\{\{([^{}]*)\}\}/g, (_, dentro: string) => "{{" + nomeDaMarca(dentro) + "}}");

  for (const correcao of c.modelo.origem === "hooses" ? CORRECOES_AOS_MODELOS : []) {
    if (!correcao.modelos.includes(c.modelo.id)) continue;
    if (correcao.quando && !correcao.quando(c)) continue;
    fonte = fonte.split(correcao.procura).join(correcao.troca);
  }

  /* A conta da renda: o nome que está ao lado do IBAN é o do titular da
     conta, que pode não ser o do Senhorio. */
  fonte = porParagrafos(fonte, (p) => (p.includes("{{IBAN_PROPRIETARIO}}")
    ? p.split("{{NOME_PROPRIETARIO}}").join("{{TITULAR_DA_CONTA}}")
    : p));

  /* Os blocos condicionais. Cada marcador vive num parágrafo próprio e não há
     blocos dentro de blocos (notas para revisão jurídica, secção 4). */
  let licencaJaDita = false;
  fonte = fonte.replace(/\{\{#([A-Z0-9_]+)\}\}([\s\S]*?)\{\{\/\1\}\}/g, (_, nome: string, dentro: string) => {
    const bloco = BLOCOS[nome];
    if (!bloco) {
      faltas.push({ frase: `O modelo tem um bloco que a app não sabe quando mostrar: ${nome}` });
      return dentro;
    }
    /* Sem licença nenhuma, os três blocos do 1.3 desaparecem, e o ponto
       ficava em falta sem ninguém dar por isso. Fica um aviso no lugar do
       primeiro. */
    if (nome.startsWith("LICENCA_") && !c.dados.casa.licenca) {
      if (licencaJaDita) return "";
      licencaJaDita = true;
      return "{{SITUACAO_DA_LICENCA}}";
    }
    const vezes = bloco.vezes(c);
    if (bloco.numera === "residente") {
      if (vezes.length === 0) return "{{SEM_RESIDENTES}}";
      return vezes.map((n) => numerarDoResidente(dentro, n)).join("\n\n");
    }
    return vezes.map((n) => (n > 0 ? numerarDoProprietario(dentro, n) : dentro)).join("\n\n");
  });

  if (c.dados.proprietarios.length > 1) fonte = repetirOSenhorio(fonte, c.dados.proprietarios.length);
  return fonte;
}

function porParagrafos(fonte: string, f: (p: string) => string) {
  return fonte.split(/\n[ \t]*\n/).map(f).join("\n\n");
}

const numerarDoProprietario = (texto: string, n: number) =>
  texto.replace(/\{\{([A-Z0-9_]+)\}\}/g, (todo, nome: string) => (DO_PROPRIETARIO.has(nome) ? `{{${nome}@${n}}}` : todo));

/** {{NOME_RESIDENTE}} passa a {{NOME_RESIDENTE_2}} na segunda cópia: resolve-se
 *  depois pela regra dos `_n`, como os titulares. */
const numerarDoResidente = (texto: string, n: number) =>
  texto.replace(/\{\{([A-Z0-9_]+)\}\}/g, (todo, nome: string) => (DO_RESIDENTE.has(nome) ? `{{${nome}_${n}}}` : todo));

/* Como acaba o parágrafo do Senhorio em cada família de modelos, e como passa
   a acabar quando são vários. O "conjuntamente" é o do caderno de 7 de outubro;
   o "em conjunto" é o que o modelo de dois titulares de casa inteira já diz
   dos Arrendatários. */
const FECHOS_DO_SENHORIO = [
  { procura: /,\s*adiante designado como \*\*Senhorio\*\*\.\s*$/, juntos: ", adiante designados, conjuntamente, como **Senhorio**." },
  { procura: /,\s*que intervém como Senhorio\.\s*$/, juntos: ", que intervêm em conjunto como Senhorio." },
];

/** Os vários proprietários, que os modelos não preveem (decisão do Bruno a 7
 *  de outubro de 2026: todos assinam).
 *
 *  - **O parágrafo do Senhorio** nos Outorgantes — o primeiro que tem o nome do
 *    proprietário — repete-se por cada um, ligados por um "e" num parágrafo
 *    próprio, como os modelos de dois titulares fazem com os Arrendatários. Os
 *    primeiros acabam em ponto e vírgula, e só o último diz a designação, no
 *    plural: "adiante designados, conjuntamente, como **Senhorio**".
 *  - **As linhas de assinatura** também: "Senhorio: {{NOME_PROPRIETARIO}}"
 *    repete-se na casa inteira, e a linha de traços por cima de "Senhorio"
 *    repete-se nos quartos, com "e" entre elas, como o modelo de dois
 *    titulares faz com os Arrendatários.
 *
 *  O resto do texto continua a dizer "o Senhorio": é a designação conjunta, e
 *  é assim que os contratos com vários senhorios se escrevem. */
function repetirOSenhorio(fonte: string, quantos: number): string {
  const paragrafos = fonte.split(/\n[ \t]*\n/);
  const marca = "{{NOME_PROPRIETARIO}}";
  const cada = (p: string) => Array.from({ length: quantos }, (_, i) => numerarDoProprietario(p, i + 1));

  const primeiro = paragrafos.findIndex((p) => p.includes(marca));
  if (primeiro >= 0) {
    const fecho = FECHOS_DO_SENHORIO.find((f) => f.procura.test(paragrafos[primeiro]));
    const copias = cada(paragrafos[primeiro]).map((p, i) =>
      fecho ? p.replace(fecho.procura, i === quantos - 1 ? fecho.juntos : ";") : p);
    paragrafos[primeiro] = copias.join("\n\ne\n\n");
  }

  for (let i = primeiro + 1; i < paragrafos.length; i++) {
    if (paragrafos[i].includes(marca)) paragrafos[i] = cada(paragrafos[i]).join("\n\n");
  }

  for (let i = 1; i < paragrafos.length; i++) {
    const linha = paragrafos[i - 1].trim();
    if (paragrafos[i].trim() === "Senhorio" && /^(\\_)+$/.test(linha)) {
      paragrafos[i - 1] = Array.from({ length: quantos }, () => linha).join(" e ");
    }
  }
  return paragrafos.join("\n\n");
}

/* --------------------------------------------------------------------------
   Arrumar e preencher, depois de ler
   ------------------------------------------------------------------------ */

const CLAUSULA = /^\d+\s*\.\s*CL[ÁA]USULA\b/i;
const ANEXO = /^ANEXO\s+[IVXLC]+\b/;
const ALINEA = /^[a-z]\)$/;
const TRACOS = /^_+(\s+e\s+_+)*$/;
/* Uma linha de traços com isto ou mais não é para assinar: é o filete que os
   modelos de quarto põem entre as duas imagens do fim. */
const TRACOS_DE_SEPARADOR = 60;

const semVazios = (linhas: Linha[]) => linhas.filter((l) => !(l.tipo === "texto" && !l.texto.trim()));
const temMarcas = (linhas: Linha[]): boolean =>
  linhas.some((l) => l.tipo === "marca" || ("filhos" in l && temMarcas(l.filhos)));

/** Um parágrafo que é um título disfarçado, como os modelos de quarto os
 *  escrevem: todo em negrito e em caixa alta, sem dois pontos no fim
 *  ("**OUTORGANTES**", "**1\. CLÁUSULA PRIMEIRA | …**"), ou o "**ANEXO** I". Os
 *  dois pontos deixam de fora as etiquetas como "**ARRENDATÁRIO/S:**". */
function eTituloEmNegrito(conteudo: Linha[]): boolean {
  if (temMarcas(conteudo)) return false;
  const nos = semVazios(conteudo);
  const texto = textoSimples(conteudo).trim();
  if (nos[0]?.tipo === "forte" && ANEXO.test(texto) && texto.length < 80) return true;
  if (nos.length !== 1 || nos[0].tipo !== "forte") return false;
  return /\p{L}/u.test(texto) && texto === texto.toLocaleUpperCase("pt-PT") && !texto.endsWith(":");
}

/** Dá a cada bloco o seu papel no documento e preenche-lhe as marcas.
 *
 *  `preencher` é quem troca as marcas por valores ou por faltas; o contrato
 *  passa o seu (`preencherLinhas`, com as `MARCAS`), e quem preenche outro
 *  modelo com outras marcas — o Regulamento Interno — passa o dele, e fica com
 *  a mesma árvore, as tabelas incluídas. Chama-se pela ordem do texto, célula a
 *  célula nas tabelas (o cabeçalho e depois as filas, da esquerda para a
 *  direita), para as faltas virem pela ordem em que se lêem. */
export function arrumar(blocos: Bloco[], preencher: (linhas: Linha[]) => Peca[]): BlocoDoDocumento[] {
  const saida: BlocoDoDocumento[] = [];
  let jaHaTitulo = false;
  let logoAposOTitulo = false;

  for (const b of blocos) {
    if (b.tipo === "separador") {
      saida.push(b);
      continue;
    }
    if (b.tipo === "lista") {
      saida.push({ tipo: "lista", ordenada: b.ordenada, itens: b.itens.map(preencher) });
      logoAposOTitulo = false;
      continue;
    }
    /* As marcas das células preenchem-se como as de um parágrafo, e o que
       falta numa célula aparece nela, por extenso. Uma célula nunca é título
       nem alínea, mesmo toda em negrito: é a tabela que a arruma. */
    if (b.tipo === "tabela") {
      const cabecalho = b.cabecalho.map(preencher);
      const corpo = b.corpo.map((fila) => fila.map(preencher));
      saida.push({ tipo: "tabela", alinhamentos: b.alinhamentos, cabecalho, corpo });
      logoAposOTitulo = false;
      continue;
    }

    if (b.tipo === "titulo" || eTituloEmNegrito(b.conteudo)) {
      const nos = semVazios(b.conteudo);
      /* O negrito de um título é redundante: o título já é negrito. */
      const conteudo = nos.length === 1 && nos[0].tipo === "forte" ? nos[0].filhos : b.conteudo;
      const texto = textoSimples(conteudo).trim();
      let papel: PapelDoTitulo;
      if (CLAUSULA.test(texto)) papel = "clausula";
      else if (!jaHaTitulo) papel = "documento";
      else if (logoAposOTitulo && texto !== texto.toLocaleUpperCase("pt-PT")) papel = "subtitulo";
      else papel = "seccao";
      jaHaTitulo = true;
      logoAposOTitulo = papel === "documento";
      saida.push({ tipo: "titulo", papel, conteudo: preencher(conteudo) });
      continue;
    }
    logoAposOTitulo = false;

    const nos = semVazios(b.conteudo);
    const texto = textoSimples(b.conteudo).trim();
    if (!temMarcas(b.conteudo) && TRACOS.test(texto)) {
      const grupos = texto.split(/\s+e\s+/);
      saida.push(grupos.some((g) => g.length >= TRACOS_DE_SEPARADOR)
        ? { tipo: "separador" }
        : { tipo: "assinatura", linhas: grupos.length });
      continue;
    }
    if (nos.length > 0 && nos.every((l) => l.tipo === "imagem")) {
      saida.push({
        tipo: "figura",
        imagens: nos.flatMap((l) => (l.tipo === "imagem"
          ? [{ endereco: l.endereco, alt: l.alt, ...(l.referencia ? { referencia: l.referencia } : {}) }]
          : [])),
      });
      continue;
    }
    const primeiro = nos[0];
    const alinea = primeiro?.tipo === "forte" && ALINEA.test(textoSimples(primeiro.filhos).trim());
    saida.push({ tipo: "paragrafo", conteudo: preencher(b.conteudo), alinea });
  }
  return saida;
}

function preencherLinhas(linhas: Linha[], c: ContextoDoPreenchimento, faltas: Falta[]): Peca[] {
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

function resolverMarca(nome: string, c: ContextoDoPreenchimento, faltas: Falta[]): Peca {
  const faltar = (frase: string): Peca => {
    faltas.push({ frase, marca: nome });
    return { tipo: "falta", frase, marca: nome };
  };
  if (nome.startsWith("#") || nome.startsWith("/")) {
    return faltar(`O modelo tem um bloco por abrir ou por fechar: ${nome.slice(1)}`);
  }

  const [base, indiceEscrito] = nome.split("@");
  let definicao = MARCAS[base] ?? MARCAS_DO_CODIGO[base];
  let indice = indiceEscrito ? Number(indiceEscrito) : 1;
  if (!definicao) {
    const doTitularN = /^(.+)_(\d+)$/.exec(base);
    if (doTitularN && MARCAS[`${doTitularN[1]}_n`]) {
      definicao = MARCAS[`${doTitularN[1]}_n`];
      indice = Number(doTitularN[2]);
    }
  }
  if (!definicao) return faltar(`O modelo pede um dado que a app não conhece: ${base}`);

  const valor = definicao.valor(c, indice);
  return valor ? { tipo: "valor", texto: valor, marca: nome } : faltar(definicao.falta(c, indice));
}

/* --------------------------------------------------------------------------
   O documento em texto corrido
   ------------------------------------------------------------------------ */

export function textoDasPecas(pecas: Peca[]): string {
  return pecas.map((p) => {
    switch (p.tipo) {
      case "texto":
      case "valor": return p.texto;
      case "forte":
      case "enfase":
      case "ligacao": return textoDasPecas(p.filhos);
      case "imagem": return "";
      case "falta": return `[${p.frase}]`;
    }
  }).join("");
}

/** O documento todo em texto, um bloco por parágrafo, com as faltas entre
 *  parênteses rectos. Serve para verificar e para procurar; quem o mostra é o
 *  PDF, pelo `gerarPdf` de `contratacao/pdf/motor.tsx`, que escreve a mesma
 *  árvore (`preencherDocumento`) em papel. Serve também o regulamento de uma
 *  casa (`preencherRegulamento`), que tem a mesma árvore. */
export function textoDoDocumento(documento: Pick<DocumentoPreenchido<unknown>, "blocos">): string {
  return documento.blocos.map((b) => {
    switch (b.tipo) {
      case "titulo": return textoDasPecas(b.conteudo);
      case "paragrafo": return textoDasPecas(b.conteudo);
      case "lista": return b.itens.map((item) => `- ${textoDasPecas(item)}`).join("\n");
      case "separador": return "—";
      case "assinatura": return Array.from({ length: b.linhas }, () => "______________").join(" e ");
      case "figura": return "[imagem]";
      /* Uma fila por linha, as células separadas por barras, como no
         modelo. */
      case "tabela":
        return [b.cabecalho, ...b.corpo].map((fila) => fila.map(textoDasPecas).join(" | ")).join("\n");
    }
  }).join("\n\n");
}

/** Os nomes das marcas que um modelo usa, sem escapes, pela ordem em que
 *  aparecem e sem repetições. Os blocos vêm com o `#`. */
export function marcasDoModelo(modelo: ModeloDeContrato): string[] {
  const nomes = [...modelo.texto.matchAll(/\{\{([^{}]*)\}\}/g)]
    .map((m) => m[1].replace(/\\(.)/g, "$1").trim())
    .filter((n) => !n.startsWith("/"));
  return [...new Set(nomes)];
}
