import type {
  Contrato, Documento, DocumentoDeIdentificacao, Inquilino, Rubricas, Unidade,
} from "../dados/seed";
import {
  ALFABETO_DAS_LIGACOES, MAXIMO_DE_RESIDENTES_NUMA_CASA, MAXIMO_DE_TITULARES, chegouAVigorar, fimEfectivo,
  maximoDeTitulares, totalMensal,
} from "../dados/seed";
import { caucaoPassaParaARenovacao } from "../contratos/caucao";
import { data, isoLocal } from "../lib/formato";
import { ligacaoParaCa } from "../lib/partilhar";
import { modelosEmUsoHoje } from "../modelos/guardados";
import type { ModelosEmUso } from "../modelos/lugares";
import { lerModelosEmUso } from "../modelos/lugares";

/** O contrato antes de ser contrato: o que o gestor prepara, o que cada futuro
 *  inquilino preenche pela ligação do convite, e o caminho até à assinatura.
 *
 *  Este ficheiro diz o que é um rascunho e como anda, e não guarda nada: as
 *  regras são funções puras, que recebem o estado e devolvem o seguinte. Quem
 *  guarda é `loja.ts`. Separados para as regras se provarem fora do browser,
 *  num script, sem `localStorage` e sem React.
 *
 *  **Um rascunho não é um contrato, e não reserva a unidade** (decisão de 7 de
 *  outubro de 2026). Não entra nos contratos, não conta como ocupado nem como
 *  reservado, e duas pessoas podem estar a preparar dois para o mesmo quarto.
 *  Só ao marcar como assinado passa a contrato — e é aí que se recusa um que se
 *  sobreponha a outro da mesma unidade, com a razão.
 *
 *  **O contrato que sai de um rascunho assinado não se guarda: conta-se.** O
 *  rascunho assinado fica na loja, com a data e o nome do ficheiro, e o
 *  `Contrato`, os `Inquilino` e o `Documento` saem dele de cada vez que se
 *  pedem (`comOsAssinados`). Guardados ao lado, eram duas versões do mesmo
 *  contrato à espera de discordarem. Só se fixam ao assinar as duas coisas que
 *  dependem do que já existia nesse dia: quem cada titular passou a ser
 *  (`Convite.inquilinoId`) e o contrato que este renova (`renovaDe`). */

/* --- Os tipos ------------------------------------------------------------------ */

/** Em que ponto está um convite:
 *    `porAbrir`    a ligação ainda não foi aberta;
 *    `aberto`      foi, e a pessoa ainda não acabou — pode estar a meio, e
 *                  continua onde ia quando voltar pela mesma ligação;
 *    `preenchido`  a pessoa confirmou os dados, e já não os muda pela ligação.
 *  É o resumo das datas do convite (`abertoEm`, `preenchidoEm`), e são elas os
 *  factos: ao ler o que estava guardado, o estado volta a contar-se delas. */
export type EstadoDoConvite = "porAbrir" | "aberto" | "preenchido";

/** O que a pessoa escreve no formulário do convite, pela ordem dele.
 *
 *  **Tudo em texto, vazio enquanto não se preencheu**, e não campos opcionais:
 *  o formulário guarda à medida que se escreve, e um campo a meio é um texto a
 *  meio, não a ausência de um. O que falta para se poder confirmar diz-o
 *  `dadosEmFalta`.
 *
 *  As datas em "AAAA-MM-DD". O NIF e os telemóveis como a pessoa os escreveu:
 *  arrumam-se em grupos (`nifEscrito`, `telemovelEscrito`) quando passam a
 *  `Inquilino`, ao assinar. O nome e o email chegam preenchidos com o que o
 *  gestor escreveu, e a pessoa pode corrigi-los: o nome completo do documento
 *  de identificação é ela quem o sabe. */
export type DadosDoConvite = {
  nome: string;
  dataNascimento: string;
  naturalidade: string;
  /** No género que a pessoa escolhe, como entra no contrato: "solteira",
   *  "casado". */
  estadoCivil: string;
  nif: string;
  email: string;
  telemovel: string;
  documento: {
    /** Vazio enquanto não se escolheu. */
    tipo: DocumentoDeIdentificacao["tipo"] | "";
    numero: string;
    validade: string;
    /** A fotografia do documento: só o nome do ficheiro. Sem servidor não há
     *  onde guardar a imagem, e fingir que se guardou seria pior do que dizê-lo. */
    fotografia?: { nome: string };
  };
  emergencia: { nome: string; relacao: string; telemovel: string };
  /** Quando a pessoa deu o consentimento para o tratamento dos dados,
   *  "AAAA-MM-DDTHH:MM". Sem ele não se confirma nada. Uma data, e não um
   *  sim: o consentimento prova-se pelo momento em que se deu. */
  consentimentoEm?: string;
};

/** O convite a um titular: a ligação que o gestor manda e o que a pessoa
 *  preenche por ela. Um por titular.
 *    `token`        o que vai na ligação (`/convite/:token`). Longo e ao acaso:
 *                   é a única coisa que separa os dados de uma pessoa de quem
 *                   adivinhar a ligação;
 *    `nome`/`email` como o gestor os escreveu ao preparar. O que vale para o
 *                   contrato é o que a pessoa confirmou, em `dados`;
 *    `inquilinoId`  quem a pessoa passou a ser ao assinar: uma pessoa que já era
 *                   inquilina — quem renova ou muda de quarto — continua a ser
 *                   a mesma, reconhecida pelo email (e conferida pelo NIF ou
 *                   pelo nome, `emailsDeOutraPessoa`); quem é nova ganha um id.
 *                   Só existe num rascunho assinado. */
export type Convite = {
  token: string;
  nome: string;
  email: string;
  estado: EstadoDoConvite;
  /** "AAAA-MM-DDTHH:MM", como todas as datas com hora da app. */
  criadoEm: string;
  abertoEm?: string;
  preenchidoEm?: string;
  dados: DadosDoConvite;
  inquilinoId?: string;
};

/** Um proprietário que assinava pela imagem quando o contrato se enviou, e
 *  qual era a assinatura: o `guardadaEm` dela, "AAAA-MM-DDTHH:MM". */
export type AssinaturaNoEnvio = { proprietarioId: string; guardadaEm: string };

/** Um contrato em preparação.
 *    `inicio`        "AAAA-MM-DD", o primeiro dia;
 *    `duracaoMeses`  inteiro, de 12 a 360: o art. 1095.º, n.º 2, do Código
 *                    Civil não deixa um prazo certo abaixo de um ano nem acima
 *                    de trinta. **Com uma empresa arrendatária, de 1 a 360**,
 *                    e abaixo de 12 com o motivo escrito (`motivoDoPrazo`): o
 *                    n.º 3 do mesmo artigo afasta o mínimo para uma necessidade
 *                    passageira, como a deslocação profissional de quem a
 *                    empresa aloja;
 *    `fim`           o último dia, que sai dos dois: o mesmo dia `duracaoMeses`
 *                    meses depois, menos um (`fimDoContrato`). Está aqui porque
 *                    é o que toda a gente lê, mas só a loja o escreve, e volta a
 *                    contar-se ao ler o que estava guardado: nunca contradiz o
 *                    início e a duração;
 *    `rubricas`      as três da cláusula terceira. Vêm da unidade, que é o
 *                    preço pedido, e o gestor pode mudá-las: o que se assina é o
 *                    preço acordado;
 *    `caucao`        duas mensalidades por omissão (3.4, `caucaoPorOmissao`);
 *    `convites`      um por titular, o principal primeiro. No máximo
 *                    `MAXIMO_DE_TITULARES`, menos numa casa inteira com
 *                    empresa, onde são os residentes, até
 *                    `MAXIMO_DE_RESIDENTES_NUMA_CASA` (`maximoDeTitulares`);
 *  e as datas das fases, "AAAA-MM-DDTHH:MM", cada uma posta pela ação que a
 *  marca e por mais nenhuma. A fase conta-se delas (`faseDoRascunho`). */
export type RascunhoDeContrato = {
  id: string;
  unidadeId: string;
  inicio: string;
  duracaoMeses: number;
  fim: string;
  rubricas: Rubricas;
  caucao: number;
  /** Se a cópia do certificado energético vai no Anexo II do contrato. **Só
   *  numa casa inteira**, que é o único modelo com Anexo II, e **desligada por
   *  omissão**: o Bruno, a 11 de outubro de 2026, a ver um PDF, "não me parece
   *  que seja necessária a cópia do certificado energético como anexo II, só de
   *  forma opcional". Sem ela, o contrato identifica o certificado pelo número
   *  e pela validade (1.2) e o Anexo II não o lista (`CORRECOES_AOS_MODELOS`,
   *  em `documento.ts`). Só existe quando é `true`, como as outras escolhas que
   *  se guardam; num quarto não se guarda. É uma condição como as outras: mudá-la
   *  muda o documento, que tem de se gerar outra vez. */
  anexarCertificadoEnergetico?: boolean;
  /** A empresa que arrenda, quando é uma empresa (caderno
   *  `docs/cadernos/2026-11-11-empresa-arrendataria.md`): o id dela, na loja das
   *  empresas (`empresas/loja.ts`). Então os convites são dos **residentes** que
   *  ela indica, e o formulário pede-lhes só o que é de quem mora
   *  (`dadosEmFalta` com `residente`). Só existe quando há empresa. */
  empresaId?: string;
  /** Porque é que o contrato dura menos de um ano, como o contrato o escreve
   *  (a marca `MOTIVO_DO_PRAZO`): a necessidade passageira do art. 1095.º, n.º
   *  3, do Código Civil. **Só existe com `empresaId` e `duracaoMeses` abaixo de
   *  12**, e então é obrigatório; voltar a um ano ou mais tira-o, para não
   *  ficar guardado um motivo que nenhum contrato escreve (`motivoGuardado`). */
  motivoDoPrazo?: string;
  criadoEm: string;
  convites: Convite[];
  /** Quando o documento foi gerado. É a data do contrato que o documento
   *  escreve, e por isso fixa-se: gerar outra vez não a muda. Uma mudança às
   *  condições ou aos titulares apaga-a, e o documento tem de se gerar de novo. */
  geradoEm?: string;
  /** Os modelos próprios que a organização tinha em uso quando o documento se
   *  gerou, por lugar (`modelos/lugares.ts`); um lugar que não está cá era o da
   *  Hooses. Fixa-se com o `geradoEm` e cai com ele (decidido a 12 de outubro
   *  de 2026, caderno dos modelos): **um contrato gerado não muda de texto
   *  quando a organização troca um modelo** — nem o do contrato, nem o do
   *  regulamento que vai anexo —, e o texto da versão guarda-se enquanto houver
   *  um rascunho que a use (`modelos/loja.ts`). Guarda-se a fotografia dos seis
   *  lugares, e não só os dois que o rascunho usa, porque o rascunho não sabe de
   *  que tipo é a unidade: quem escolhe o lugar é o documento. Existe sempre
   *  que há `geradoEm`: um rascunho gerado antes de 12 de outubro de 2026, que
   *  não o guardou, foi gerado com os da Hooses — não havia outros —, e a
   *  leitura dá-lhe `{}` (`lerRascunho`); sem ele escrevia-se com os de hoje,
   *  e mudava de texto assim que a organização carregasse um modelo seu. */
  modelos?: ModelosEmUso;
  /** Quando o gestor disse que o enviou para assinatura. A app abre o email
   *  dele com tudo preenchido, mas não sabe se carregou em enviar: é ele que o
   *  marca, e nada diz "enviado" antes disso. */
  enviadoParaAssinaturaEm?: string;
  /** Os proprietários que já assinavam no documento pela assinatura guardada
   *  neste browser no instante em que se marcou o envio, cada um com o
   *  `guardadaEm` dessa assinatura (`lib/assinaturas.ts`). Fixa-se ao marcar,
   *  como a data, porque o que se enviou não muda: uma assinatura guardada,
   *  retirada ou trocada depois não muda a quem se escreveu, nem o PDF que se
   *  abre deste rascunho, que leva só estas e só se forem as mesmas. Só existe
   *  com `enviadoParaAssinaturaEm` e quando algum assinava assim; sem ele —
   *  também num rascunho enviado antes de 12 de outubro de 2026, quando não
   *  havia assinaturas guardadas — ninguém assinava pela imagem. */
  assinaturasNoEnvio?: AssinaturaNoEnvio[];
  assinadoEm?: string;
  /** O contrato assinado que voltou: aqui, só o nome do ficheiro. Os bytes
   *  guardam-se à parte, no IndexedDB deste browser e pela chave do rascunho
   *  (`lib/documentos.ts`, desde 11 de outubro de 2026), porque um PDF não se
   *  mete no `localStorage`. Um rascunho assinado antes disso tem o nome e não
   *  tem os bytes, e continua válido: "Ver contrato" abre o PDF gerado. */
  ficheiroAssinado?: { nome: string };
  /** O contrato que este renova, com o sentido do `Contrato.renovaDe`: a mesma
   *  unidade e os mesmos titulares, a começar no dia a seguir a ele acabar
   *  (`contratoQueRenova`). Fixa-se ao marcar como assinado, como o
   *  `inquilinoId` — depende dos contratos que havia nesse dia —, e só existe
   *  num rascunho assinado. Sem ele, quem renovava pelo percurso ficava com o
   *  contrato antigo "A terminar" nos Contratos e com os dois por ligar. */
  renovaDe?: string;
};

/** O que a loja guarda. Um objeto, e não a lista solta, para poder crescer sem
 *  mudar de forma. */
export type EstadoDaContratacao = { rascunhos: RascunhoDeContrato[] };

export const ESTADO_VAZIO: EstadoDaContratacao = { rascunhos: [] };

/** O que as regras precisam de saber do resto da app: as unidades que existem,
 *  os contratos que já há, as pessoas que já são inquilinas e os documentos.
 *  Na app é o seed; num script, o que se quiser. */
export type BaseDaContratacao = {
  unidades: Unidade[];
  contratos: Contrato[];
  inquilinos: Inquilino[];
  documentos: Documento[];
};

/* --- A fase -------------------------------------------------------------------- */

/** Em que ponto está um rascunho. **Conta-se e não se guarda**, das datas e dos
 *  convites:
 *    `emPreparacao`          ainda sem titulares, e portanto sem convites;
 *    `aEsperaDosDados`       há convites por preencher;
 *    `prontoAGerar`          todos preenchidos, e o documento ainda não se gerou;
 *    `prontoAEnviar`         gerado, e ainda não enviado;
 *    `aEsperaDeAssinaturas`  enviado, à espera de que o assinado volte;
 *    `assinado`              voltou, e deixou de ser rascunho: é um contrato.
 *  Uma fase guardada ao lado das datas ficava a dizer "pronto a enviar" de um
 *  rascunho a que alguém acabou de acrescentar um titular. */
export type FaseDoRascunho =
  | "emPreparacao" | "aEsperaDosDados" | "prontoAGerar" | "prontoAEnviar" | "aEsperaDeAssinaturas" | "assinado";

export function faseDoRascunho(r: Pick<RascunhoDeContrato, "convites" | "geradoEm" | "enviadoParaAssinaturaEm" | "assinadoEm">): FaseDoRascunho {
  if (r.assinadoEm) return "assinado";
  if (r.convites.length === 0) return "emPreparacao";
  if (r.convites.some((c) => c.estado !== "preenchido")) return "aEsperaDosDados";
  if (!r.geradoEm) return "prontoAGerar";
  if (!r.enviadoParaAssinaturaEm) return "prontoAEnviar";
  return "aEsperaDeAssinaturas";
}

/** Quantos convites já estão preenchidos: o "1 de 2" da lista dos Contratos. */
export const convitesPreenchidos = (r: Pick<RascunhoDeContrato, "convites">) =>
  r.convites.filter((c) => c.estado === "preenchido").length;

/* --- Datas e valores ------------------------------------------------------------ */

/** Os limites do prazo certo, em meses: art. 1095.º, n.º 2, do Código Civil. */
export const DURACAO_MINIMA_EM_MESES = 12;
export const DURACAO_MAXIMA_EM_MESES = 360;

/** O mínimo com uma empresa arrendatária, que arrenda para uma necessidade
 *  passageira (art. 1095.º, n.º 3, do Código Civil): um mês, com o motivo
 *  escrito. A app só o deixa com empresa, e não a pessoas (caderno
 *  `docs/cadernos/2026-11-11-empresa-arrendataria.md`): é o caso que os modelos
 *  com empresa escrevem. */
export const DURACAO_MINIMA_COM_EMPRESA = 1;

/** Até quantos caracteres vai o motivo do prazo: uma frase ou duas no contrato,
 *  e não um anexo. */
export const MAXIMO_DO_MOTIVO_DO_PRAZO = 500;

/** A duração mínima de um contrato, pela forma de quem arrenda. */
export const duracaoMinima = (comEmpresa: boolean) =>
  (comEmpresa ? DURACAO_MINIMA_COM_EMPRESA : DURACAO_MINIMA_EM_MESES);

/** Se um contrato com esta duração precisa do motivo do prazo: só com uma
 *  empresa e abaixo de um ano. Sem empresa não se chega lá, que a duração se
 *  recusa antes. */
export const pedeMotivoDoPrazo = (duracaoMeses: number, comEmpresa: boolean) =>
  comEmpresa && duracaoMeses < DURACAO_MINIMA_EM_MESES;

/** O motivo como se guarda: aparado, e só quando o contrato o pede. Um motivo
 *  que sobrou de quando a duração era outra, ou de quando arrendava uma
 *  empresa, cai. */
export function motivoGuardado(motivo: string | undefined, duracaoMeses: number, comEmpresa: boolean): string | undefined {
  const aparado = motivo?.trim();
  return aparado && pedeMotivoDoPrazo(duracaoMeses, comEmpresa) ? aparado : undefined;
}

const DIA = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Se é um dia que existe, em "AAAA-MM-DD". O 31 de abril não passa. */
export function diaValido(iso: string): boolean {
  const m = DIA.exec(iso);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toISOString().slice(0, 10) === iso;
}

/** O último dia de um contrato de `meses` meses que começa em `inicio`: o mesmo
 *  dia, `meses` meses depois, menos um. De 1 de novembro, doze meses dão 31 de
 *  outubro do ano seguinte. Um início a 31 num mês de destino que acaba a 30
 *  fica no último dia desse mês antes de se tirar o dia.
 *
 *  É a regra das notas para a revisão jurídica ("início + duração − 1 dia"), e
 *  a mesma do documento do contrato: o prazo que a lista mostra é o que o
 *  contrato escreve. As contas em UTC, que não tem hora de verão. */
export function fimDoContrato(inicio: string, meses: number): string {
  const m = DIA.exec(inicio);
  if (!m) return "";
  const ano = Number(m[1]);
  const mes = Number(m[2]) - 1 + meses;
  const ultimoDoMes = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
  const dia = Math.min(Number(m[3]), ultimoDoMes);
  return new Date(Date.UTC(ano, mes, dia - 1)).toISOString().slice(0, 10);
}

/** Duas mensalidades, as três rubricas somadas (3.4). Em cêntimos inteiros,
 *  como todo o dinheiro que se multiplica. */
export const caucaoPorOmissao = (rubricas: Rubricas) => (2 * Math.round(totalMensal(rubricas) * 100)) / 100;

/** As três rubricas e mais nada: uma unidade traz muito mais consigo. */
const soAsRubricas = (r: Rubricas): Rubricas => ({
  rendaHabitacional: r.rendaHabitacional,
  provisaoDeConsumos: r.provisaoDeConsumos,
  taxaDeServicos: r.taxaDeServicos,
});

/** Os contratos de uma unidade que tocam um intervalo de dias. Os extremos são
 *  dias dos contratos, mas **o último dia de um pode ser o primeiro do
 *  seguinte**: é o dia da troca, em que quem sai sai de manhã e quem entra
 *  entra à tarde (o Bruno, a 11 de novembro de 2026: "O [inquilino] vai sair
 *  no dia 15 de manhã e o [seguinte] entra à tarde. Não existe
 *  sobreposição."). Só esse dia:
 *  um contrato que acaba a 15 e outro que começa a 15 não se sobrepõem; um que
 *  acaba a 16 e outro que começa a 15, sim.
 *
 *  Os que já existem contam pelo fim efectivo, como a restrição da base
 *  (`contratos_sem_sobreposicao`, desde a migração da troca no mesmo dia): um
 *  contrato que acabou antes do prazo deixa a unidade livre no dia em que
 *  acaba, para quem entra nesse dia, e um revogado antes de começar não ocupa
 *  nada. O intervalo pedido é o prazo do contrato que vai nascer, que ainda não
 *  tem cessação. */
export function contratosQueSobrepoem(
  contratos: readonly Contrato[],
  unidadeId: string,
  inicio: string,
  fim: string,
): Contrato[] {
  return contratos.filter((c) =>
    c.unidadeId === unidadeId && chegouAVigorar(c)
    && c.inicio < ocupaAte(inicio, fim) && inicio < ocupaAte(c.inicio, fimEfectivo(c)));
}

/** Até onde um contrato ocupa a unidade, para a sobreposição: o último dia, que
 *  fica livre para quem entra nele (o dia da troca), e, num contrato de um dia
 *  só, o dia seguinte, para esse dia não deixar de contar. É a mesma conta da
 *  restrição da base (`contratos_sem_sobreposicao`, migração da troca no mesmo
 *  dia). */
export const ocupaAte = (inicio: string, fim: string) => (fim > inicio ? fim : diaSeguinte(inicio));

/** O dia seguinte, "AAAA-MM-DD". Em UTC, como o `fimDoContrato`. */
function diaSeguinte(iso: string): string {
  const m = DIA.exec(iso);
  if (!m) return "";
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + 1)).toISOString().slice(0, 10);
}

/** O contrato que um contrato novo renova, se renova algum: o último da mesma
 *  unidade antes dele, **com os mesmos titulares** (pela ordem que for), a
 *  acabar na véspera do início do novo, e que nenhum outro ainda renove. É a
 *  definição do `Contrato.renovaDe` e as regras que o `casasCoerentes` confere,
 *  mais a de não haver dias pelo meio, que é como a renovação do seed se faz
 *  (o Alberto, sem um dia de quarto vazio). Quem volta ao mesmo quarto depois de
 *  um intervalo, ou com outra pessoa ao lado, assina um contrato novo e não uma
 *  renovação.
 *
 *  **Um contrato com cessação registada não se renova**: acabou, ou vai
 *  acabar, por uma denúncia, uma revogação, uma resolução ou a decisão de não o
 *  renovar, e quem volta assina um contrato novo. Fica de fora dos candidatos,
 *  e o anterior escolhe-se pelo fim efectivo entre os que sobram: sem isso, as
 *  mesmas pessoas a voltar ao quarto de que saíram cedo, no dia a seguir ao
 *  prazo que lá deixaram, passavam por renovação de um contrato acabado meses
 *  antes. A véspera conta-se do prazo (`anterior.fim`), que é o que o "Renovar"
 *  propõe e o que o `casasCoerentes` confere.
 *
 *  `titulares` são os ids já resolvidos (`idsDosTitulares`): uma pessoa nova
 *  tem um id que nenhum contrato tem, e não renova nada. */
export function contratoQueRenova(
  contratos: readonly Contrato[],
  unidadeId: string,
  inicio: string,
  titulares: readonly string[],
  /** A empresa que arrenda o contrato novo, quando é uma empresa. Com outra
   *  arrendatária não é renovação: a caução foi paga por outra parte, e é a ela
   *  que se devolve (caderno da empresa arrendatária). */
  empresa?: string,
): Contrato | undefined {
  const anterior = contratos
    .filter((c) => c.unidadeId === unidadeId && c.terminaEm === undefined && fimEfectivo(c) < inicio)
    .sort((a, b) => fimEfectivo(b).localeCompare(fimEfectivo(a)))[0];
  if (!anterior || diaSeguinte(anterior.fim) !== inicio) return undefined;
  const mesmos = anterior.titulares.length === titulares.length
    && [...anterior.titulares].sort().join() === [...titulares].sort().join()
    && (anterior.empresa ?? null) === (empresa ?? null);
  /* Uma renovação revogada antes de começar não ocupa o lugar: a seguinte
     renova o mesmo contrato. */
  if (!mesmos || contratos.some((c) => c.renovaDe === anterior.id && chegouAVigorar(c))) return undefined;
  return anterior;
}

/* --- As ligações ---------------------------------------------------------------- */

/** O caminho do formulário de um convite, dentro da app. */
export const enderecoDoConvite = (token: string) => `/convite/${token}`;

/** A ligação inteira, a que se copia e se manda por email ou por WhatsApp:
 *  um caminho relativo não se cola numa conversa. */
export const ligacaoDoConvite = (token: string) => ligacaoParaCa(enderecoDoConvite(token));

/* O prefixo dos contratos que saem de um rascunho. Os do seed não o têm ("ct2",
   "ct6a"), e é por isso que o id chega para dizer de onde veio um contrato. */
const PREFIXO_DO_CONTRATO = "ct-";
/* O do documento do contrato assinado, à frente do id do contrato. O do seed
   ("doc-contrato-ct3") tem o mesmo, mas o contrato dele não tem o de cima. */
const PREFIXO_DO_DOCUMENTO = "doc-contrato-";

/** O id do contrato que sai de um rascunho assinado. Conta-se, e não se
 *  guarda: é sempre o mesmo para o mesmo rascunho, e a ficha do rascunho sabe
 *  para onde mandar quem lá chegar depois de assinado. */
export const idDoContratoDoRascunho = (rascunhoId: string) => `${PREFIXO_DO_CONTRATO}${rascunhoId}`;

/** O caminho de volta: o rascunho de onde saiu um contrato, ou `null` quando o
 *  contrato não saiu de nenhum — os do seed.
 *
 *  É por aqui que a ficha do contrato e o residente chegam ao contrato
 *  assinado guardado neste browser, que se guarda pela chave do rascunho
 *  (`lib/documentos.ts`), sem cada ecrã saber como o id se escreve. Não confere
 *  se o rascunho existe nem se está assinado: só um assinado tem contrato, e só
 *  um assinado tem ficheiro guardado. */
export function idDoRascunhoDoContrato(contratoId: string): string | null {
  if (!contratoId.startsWith(PREFIXO_DO_CONTRATO)) return null;
  return contratoId.slice(PREFIXO_DO_CONTRATO.length) || null;
}

/** O id do documento do contrato assinado de um rascunho: o "Contrato de
 *  arrendamento" que entra nos documentos do contrato (`comOsAssinados`). */
export const idDoDocumentoDoRascunho = (rascunhoId: string) =>
  `${PREFIXO_DO_DOCUMENTO}${idDoContratoDoRascunho(rascunhoId)}`;

/** O caminho de volta: o rascunho de onde saiu um documento, ou `null` quando
 *  o documento não é o contrato assinado de um rascunho — os do seed, os da
 *  casa, e os que um dia se juntem a um contrato destes, que não são o
 *  assinado. É o que diz ao cartão de um documento que há um ficheiro guardado
 *  neste browser para abrir. */
export function idDoRascunhoDoDocumento(documentoId: string): string | null {
  if (!documentoId.startsWith(PREFIXO_DO_DOCUMENTO)) return null;
  return idDoRascunhoDoContrato(documentoId.slice(PREFIXO_DO_DOCUMENTO.length));
}

/* --- Escrever como a app escreve ------------------------------------------------- */

const emailArrumado = (email: string) => email.trim().toLowerCase();

/** "123 456 789", como os NIF do seed. O que não tiver nove algarismos fica
 *  como foi escrito: arrumar um NIF errado escondia o erro. */
export function nifEscrito(nif: string): string {
  const algarismos = nif.replace(/\D/g, "");
  if (algarismos.length !== 9) return nif.trim();
  return `${algarismos.slice(0, 3)} ${algarismos.slice(3, 6)} ${algarismos.slice(6)}`;
}

/** "+351 91 234 56 78", como os telemóveis do seed. Só os números portugueses,
 *  com ou sem o indicativo; um estrangeiro fica como foi escrito, que o
 *  agrupamento de cada país é outro. */
export function telemovelEscrito(telemovel: string): string {
  const m = /^(?:\+351|00351)?([239]\d{8})$/.exec(telemovel.replace(/[\s.-]/g, ""));
  if (!m) return telemovel.trim();
  const n = m[1];
  return `+351 ${n.slice(0, 2)} ${n.slice(2, 5)} ${n.slice(5, 7)} ${n.slice(7)}`;
}

/** Uma lista em frase: "o NIF", "o NIF e a naturalidade", "o NIF, a
 *  naturalidade e o telemóvel". */
function emFrase(partes: string[]): string {
  if (partes.length <= 1) return partes[0] ?? "";
  return `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}`;
}

/** "1 Nov 2026", como a interface escreve um dia. */
const dia = (iso: string) => data(`${iso}T12:00`);

/* --- O que falta a um convite --------------------------------------------------- */

/** Os dados com que um convite começa: o nome e o email que o gestor escreveu,
 *  e o resto por preencher. */
export function dadosIniciais(nome: string, email: string): DadosDoConvite {
  return {
    nome, dataNascimento: "", naturalidade: "", estadoCivil: "", nif: "", email, telemovel: "",
    documento: { tipo: "", numero: "", validade: "" },
    emergencia: { nome: "", relacao: "", telemovel: "" },
  };
}

/** O formulário de quem já é inquilino, com o que a ficha dele tem, **menos o
 *  NIF**: é a prova que `emailsDeOutraPessoa` usa para saber que quem preenche
 *  é a pessoa do email, e vindo preenchido provava-se sozinho. */
export function dadosDaPessoa(i: Inquilino, nome: string, email: string): DadosDoConvite {
  return {
    nome,
    dataNascimento: i.dataNascimento ?? "",
    naturalidade: i.naturalidade ?? "",
    estadoCivil: i.estadoCivil ?? "",
    nif: "",
    email,
    telemovel: i.telemovel,
    documento: i.documento
      ? { tipo: i.documento.tipo, numero: i.documento.numero, validade: i.documento.validade }
      : { tipo: "", numero: "", validade: "" },
    emergencia: i.emergencia
      ? { nome: i.emergencia.nome, relacao: i.emergencia.relacao, telemovel: i.emergencia.telemovel }
      : { nome: "", relacao: "", telemovel: "" },
  };
}

/** O que ainda falta para um convite se poder confirmar, por palavras e pela
 *  ordem do formulário: "a data de nascimento", "o NIF". Vazio quando não falta
 *  nada.
 *
 *  **São os dados que o contrato escreve, mais o consentimento**, e só esses:
 *  é o que deixaria uma marca do documento por preencher. O contacto de
 *  emergência e a fotografia do documento o formulário pede-os, mas a loja não
 *  os exige — sem eles o contrato escreve-se na mesma. Também não confere se o
 *  NIF tem o algarismo de controlo certo ou se a pessoa é maior de idade: isso
 *  diz-se junto ao campo, no formulário, a quem está a escrever. */
export function dadosEmFalta(d: DadosDoConvite, residente = false): string[] {
  const vazio = (x: string | undefined) => !x || !x.trim();
  /* O residente de uma empresa não é parte do contrato: a data de nascimento, a
     naturalidade, o estado civil e o NIF são do arrendatário, que é a empresa. O
     contrato identifica quem mora pelo nome e pelo documento. */
  const doArrendatario = !residente;
  return [
    vazio(d.nome) && "o nome completo",
    doArrendatario && vazio(d.dataNascimento) && "a data de nascimento",
    doArrendatario && vazio(d.naturalidade) && "a naturalidade",
    doArrendatario && vazio(d.estadoCivil) && "o estado civil",
    doArrendatario && vazio(d.nif) && "o NIF",
    vazio(d.email) && "o email",
    vazio(d.telemovel) && "o telemóvel",
    vazio(d.documento.tipo) && "o tipo de documento",
    vazio(d.documento.numero) && "o número do documento",
    vazio(d.documento.validade) && "a validade do documento",
    vazio(d.consentimentoEm) && "o consentimento para o tratamento dos dados",
  ].filter((x): x is string => Boolean(x));
}

/* --- Os passos do percurso ------------------------------------------------------
   Cada passo recebe o estado e devolve o seguinte, ou a razão por que não pode
   ser. As razões são frases para mostrar a quem carregou, e dizem o que fazer.
   Nenhum passo muda o estado que recebe. */

/** O que um passo devolve: o estado seguinte e o que se fez, ou a recusa. */
export type Passo<T = object> = ({ ok: true; estado: EstadoDaContratacao } & T) | Recusa;
export type Recusa = { ok: false; razao: string };

const recusa = (razao: string): Recusa => ({ ok: false, razao });

/** Um titular como o gestor o escreve ao preparar. O telemóvel só vem quando
 *  o contrato se prepara da ficha de um interessado (caderno
 *  `docs/cadernos/2026-11-18-interessados.md`, decisão 21): o convite novo de
 *  quem ainda não é inquilino parte dele. Nunca o NIF, que é a prova de quem
 *  preenche. */
export type TitularPedido = { nome: string; email: string; telemovel?: string };

/** O que se pede para criar um rascunho. As rubricas e a caução têm omissão: o
 *  preço pedido da unidade e duas mensalidades dele. */
export type PedidoDeRascunho = {
  unidadeId: string;
  inicio: string;
  duracaoMeses: number;
  rubricas?: Rubricas;
  caucao?: number;
  /** A cópia do certificado energético no Anexo II. Por omissão não vai, e numa
   *  unidade que não é a casa inteira não conta. */
  anexarCertificadoEnergetico?: boolean;
  /** Nenhum, um ou dois, o principal primeiro. Com uma empresa, os residentes. */
  titulares?: TitularPedido[];
  /** A empresa que arrenda, quando é uma empresa. */
  empresaId?: string;
  /** Porque dura menos de um ano. Só se guarda com empresa e abaixo de 12
   *  meses, e então é obrigatório. */
  motivoDoPrazo?: string;
};

/** O que se pode mudar nas condições. A unidade não: outra unidade é outro
 *  rascunho. O motivo do prazo só fica quando o contrato o pede
 *  (`motivoGuardado`); noutro caso cai, venha ou não. */
export type MudancaDasCondicoes = Partial<Pick<
  RascunhoDeContrato, "inicio" | "duracaoMeses" | "rubricas" | "caucao" | "anexarCertificadoEnergetico" | "motivoDoPrazo"
>>;

/** Um bocado de dados de um convite, como o formulário os guarda à medida que
 *  se escreve. O documento e o contacto de emergência juntam-se campo a campo:
 *  mandar só o número do documento não apaga o tipo. */
export type AlteracaoDosDados = Partial<Omit<DadosDoConvite, "documento" | "emergencia">> & {
  documento?: Partial<DadosDoConvite["documento"]>;
  emergencia?: Partial<DadosDoConvite["emergencia"]>;
};

/* Os ids e os tokens escrevem-se no alfabeto das ligações do seed
   (`ALFABETO_DAS_LIGACOES`), que é o da chave do regulamento: um alfabeto só
   para todas as ligações da app, e não duas cópias à espera de discordarem —
   o `casasCoerentes` confere as chaves por ele. */
function aoAcaso(tamanho: number): string {
  const bytes = new Uint8Array(tamanho);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
  else for (let i = 0; i < tamanho; i++) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (b) => ALFABETO_DAS_LIGACOES[b % ALFABETO_DAS_LIGACOES.length]).join("");
}

/* Ao acaso e não em sequência: a ligação abre noutro separador, que tem a sua
   própria memória, e dois separadores a contar do mesmo número davam o mesmo
   id. Vinte e quatro símbolos no token são 120 bits, que ninguém adivinha. */
const novoIdDeRascunho = () => aoAcaso(8);
const novoToken = () => aoAcaso(24);
const novoIdDeInquilino = () => `i-${aoAcaso(8)}`;

/** O que está mal nas condições, numa frase, ou nada.
 *
 *  O prazo depende de quem arrenda (`comEmpresa`): a pessoas, de 12 a 360
 *  meses; a uma empresa, de 1 a 360, e abaixo de 12 com o motivo. Ao ler o que
 *  estava guardado não se exige o motivo (`exigirMotivo` falso): a base já não
 *  deixa gravar um rascunho curto sem ele, e um que lá estivesse assim sairia
 *  com a falta escrita no documento, em vez de desaparecer em silêncio. */
function condicoesRecusadas(
  c: Pick<RascunhoDeContrato, "inicio" | "duracaoMeses" | "rubricas" | "caucao" | "motivoDoPrazo">,
  comEmpresa: boolean,
  exigirMotivo = true,
): string | null {
  if (!diaValido(c.inicio)) return "A data de início não é um dia válido.";
  if (!Number.isInteger(c.duracaoMeses)
    || c.duracaoMeses < duracaoMinima(comEmpresa) || c.duracaoMeses > DURACAO_MAXIMA_EM_MESES) {
    if (!comEmpresa && Number.isInteger(c.duracaoMeses)
      && c.duracaoMeses >= DURACAO_MINIMA_COM_EMPRESA && c.duracaoMeses < DURACAO_MINIMA_EM_MESES) {
      return "Um contrato de menos de um ano só se faz com uma empresa arrendatária, com o motivo do prazo "
        + "(art. 1095.º, n.º 3, do Código Civil).";
    }
    return comEmpresa
      ? "O contrato dura de 1 mês a 30 anos, em meses inteiros (art. 1095.º do Código Civil)."
      : "O contrato dura de 12 meses a 30 anos, em meses inteiros (art. 1095.º do Código Civil).";
  }
  if (pedeMotivoDoPrazo(c.duracaoMeses, comEmpresa)) {
    const motivo = c.motivoDoPrazo?.trim() ?? "";
    if (exigirMotivo && !motivo) {
      return "Falta o motivo do prazo: um contrato de menos de um ano diz porque dura menos "
        + "(art. 1095.º, n.º 3, do Código Civil).";
    }
    if ([...motivo].length > MAXIMO_DO_MOTIVO_DO_PRAZO) {
      return `O motivo do prazo vai até ${MAXIMO_DO_MOTIVO_DO_PRAZO} caracteres.`;
    }
  }
  const valores = [c.rubricas.rendaHabitacional, c.rubricas.provisaoDeConsumos, c.rubricas.taxaDeServicos, c.caucao];
  if (valores.some((v) => typeof v !== "number" || !Number.isFinite(v) || v < 0)) {
    return "As rubricas e a caução são valores em euros, de zero para cima.";
  }
  if (c.rubricas.rendaHabitacional <= 0) return "A renda habitacional tem de ser maior do que zero.";
  return null;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** O que impede acrescentar este titular, ou nada. `maximo` é quantos cabem
 *  (`maximoDeTitulares`, pela unidade e pela empresa), e `residente` chama-lhes
 *  residentes, que é o que são quando arrenda uma empresa. */
function titularRecusado(
  t: TitularPedido,
  jaLa: readonly Convite[],
  maximo = MAXIMO_DE_TITULARES,
  residente = false,
): string | null {
  const quem = residente ? "residente" : "titular";
  if (!t.nome.trim()) return `Falta o nome do ${quem}.`;
  if (!EMAIL.test(emailArrumado(t.email))) return "Esse email não parece válido.";
  if (jaLa.some((c) => emailArrumado(c.email) === emailArrumado(t.email))) {
    return `Já há um ${quem} com esse email. Cada ${quem} recebe a sua ligação.`;
  }
  if (jaLa.length >= maximo) {
    return `Os modelos de contrato preveem no máximo ${maximo} ${quem}s.`;
  }
  return null;
}

/** O convite de um titular. **Quem já é inquilino** — reconhecido pelo email,
 *  como ao assinar — recebe o formulário preenchido com o que a ficha dele já
 *  tem (o NIF, o documento, o estado civil, a naturalidade, a data de
 *  nascimento, o telemóvel e o contacto de emergência), para só confirmar e
 *  completar, em vez de escrever tudo outra vez (caderno do terminar e renovar,
 *  secção 5). O nome e o email são os que o gestor escreveu. O consentimento
 *  não vem: dá-se de cada vez. */
function novoConvite(t: TitularPedido, agora: Date, inquilinos: readonly Inquilino[] = []): Convite {
  const nome = t.nome.trim();
  const email = emailArrumado(t.email);
  /* Só vem preenchido quando o nome que a gestão escreveu é o da pessoa desse
     email: um email trocado não mostra, a quem tiver a ligação, os dados de
     outro inquilino. */
  const pessoa = inquilinos.find((i) => emailArrumado(i.email) === email && mesmoNome(nome, i.nome));
  return {
    token: novoToken(), nome, email, estado: "porAbrir", criadoEm: isoLocal(agora),
    dados: pessoa ? dadosDaPessoa(pessoa, nome, email) : comOTelemovel(dadosIniciais(nome, email), t.telemovel),
  };
}

/* O telemóvel que um interessado deu, no convite novo de quem ainda não é
   inquilino: a pessoa confirma-o ou corrige-o no formulário. */
const comOTelemovel = (d: DadosDoConvite, telemovel: string | undefined): DadosDoConvite =>
  telemovel?.trim() ? { ...d, telemovel: telemovelEscrito(telemovel) } : d;

/** O rascunho com as condições ou os titulares mudados já não é o documento
 *  que se gerou nem o que se enviou: as duas datas caem, com quem assinava pela
 *  imagem no envio e com os modelos que se fixaram ao gerar — o documento que
 *  se gerar de novo escreve-se com os de então —, e a fase volta atrás. */
function semDocumento(r: RascunhoDeContrato): RascunhoDeContrato {
  const {
    geradoEm: _gerado, modelos: _modelos, enviadoParaAssinaturaEm: _enviado, assinaturasNoEnvio: _assinaturas, ...resto
  } = r;
  return resto;
}

/** O estado com um rascunho trocado pela versão nova. */
const comRascunho = (estado: EstadoDaContratacao, novo: RascunhoDeContrato): EstadoDaContratacao => ({
  ...estado,
  rascunhos: estado.rascunhos.map((r) => (r.id === novo.id ? novo : r)),
});

/** Procura um rascunho que ainda se possa mexer. */
function emPreparacao(estado: EstadoDaContratacao, id: string): RascunhoDeContrato | Recusa {
  const r = estado.rascunhos.find((x) => x.id === id);
  if (!r) return recusa("Este contrato em preparação já não existe.");
  if (r.assinadoEm) return recusa("Este contrato já foi assinado, e já não se muda por aqui.");
  return r;
}

/** O convite de uma ligação, e o rascunho a que pertence. */
export function conviteDe(
  estado: EstadoDaContratacao,
  token: string,
): { rascunho: RascunhoDeContrato; convite: Convite } | undefined {
  for (const rascunho of estado.rascunhos) {
    const convite = rascunho.convites.find((c) => c.token === token);
    if (convite) return { rascunho, convite };
  }
  return undefined;
}

const comConvite = (r: RascunhoDeContrato, novo: Convite): RascunhoDeContrato => ({
  ...r,
  convites: r.convites.map((c) => (c.token === novo.token ? novo : c)),
});

/** Criar: a unidade, as condições e, se já os houver, os titulares. */
function criar(
  estado: EstadoDaContratacao,
  pedido: PedidoDeRascunho,
  base: Pick<BaseDaContratacao, "unidades"> & Partial<Pick<BaseDaContratacao, "inquilinos">>,
  agora = new Date(),
): Passo<{ rascunho: RascunhoDeContrato }> {
  const unidade = base.unidades.find((u) => u.id === pedido.unidadeId);
  if (!unidade) return recusa("Essa unidade não existe.");
  const rubricas = soAsRubricas(pedido.rubricas ?? unidade);
  const comEmpresa = Boolean(pedido.empresaId);
  const condicoes = {
    inicio: pedido.inicio,
    duracaoMeses: pedido.duracaoMeses,
    rubricas,
    caucao: pedido.caucao ?? caucaoPorOmissao(rubricas),
  };
  const recusada = condicoesRecusadas({ ...condicoes, motivoDoPrazo: pedido.motivoDoPrazo }, comEmpresa);
  if (recusada) return recusa(recusada);
  const motivoDoPrazo = motivoGuardado(pedido.motivoDoPrazo, condicoes.duracaoMeses, comEmpresa);

  const convites: Convite[] = [];
  const maximo = maximoDeTitulares(unidade.tipo, comEmpresa);
  for (const t of pedido.titulares ?? []) {
    const razao = titularRecusado(t, convites, maximo, comEmpresa);
    if (razao) return recusa(razao);
    convites.push(novoConvite(t, agora, base.inquilinos));
  }

  const rascunho: RascunhoDeContrato = {
    id: novoIdDeRascunho(),
    unidadeId: unidade.id,
    ...condicoes,
    fim: fimDoContrato(condicoes.inicio, condicoes.duracaoMeses),
    /* Num quarto não há Anexo II, e um `true` vindo de lá ficava guardado a
       dizer uma coisa que nenhum documento escreve. */
    ...(pedido.anexarCertificadoEnergetico && unidade.tipo === "casa" ? { anexarCertificadoEnergetico: true } : {}),
    ...(pedido.empresaId ? { empresaId: pedido.empresaId } : {}),
    ...(motivoDoPrazo ? { motivoDoPrazo } : {}),
    criadoEm: isoLocal(agora),
    convites,
  };
  return { ok: true, estado: { ...estado, rascunhos: [...estado.rascunhos, rascunho] }, rascunho };
}

/** Mudar o início, a duração, as rubricas, a caução ou a cópia do certificado
 *  no Anexo II. Só o que vier muda; se nada mudar de facto, o documento gerado
 *  continua a valer.
 *
 *  A cópia do certificado não se confere contra a unidade, que este passo não
 *  conhece: a ficha só a oferece numa casa inteira, e num quarto o documento
 *  não a lê (as correções do certificado são só dos modelos de casa).
 *
 *  Diz se mudou (`mudou`), e quem chama pergunta-lho a ele: comparar o
 *  rascunho de antes com o de depois não serve, porque a loja relê o
 *  armazenamento antes de cada passo e o que devolve é sempre outro objeto,
 *  mesmo igual. A ficha dizia "Condições mudadas" de um Guardar que não mudou
 *  nada. */
function mudarCondicoes(
  estado: EstadoDaContratacao,
  id: string,
  mudanca: MudancaDasCondicoes,
): Passo<{ rascunho: RascunhoDeContrato; mudou: boolean }> {
  const r = emPreparacao(estado, id);
  if ("ok" in r) return r;
  const comEmpresa = Boolean(r.empresaId);
  const condicoes = {
    inicio: mudanca.inicio ?? r.inicio,
    duracaoMeses: mudanca.duracaoMeses ?? r.duracaoMeses,
    rubricas: soAsRubricas(mudanca.rubricas ?? r.rubricas),
    caucao: mudanca.caucao ?? r.caucao,
  };
  /* Um motivo que não venha fica o de antes: mudar só a renda de um contrato
     de seis meses não o apaga. */
  const motivoPedido = "motivoDoPrazo" in mudanca ? mudanca.motivoDoPrazo : r.motivoDoPrazo;
  const recusada = condicoesRecusadas({ ...condicoes, motivoDoPrazo: motivoPedido }, comEmpresa);
  if (recusada) return recusa(recusada);
  const anexar = mudanca.anexarCertificadoEnergetico ?? Boolean(r.anexarCertificadoEnergetico);
  const motivo = motivoGuardado(motivoPedido, condicoes.duracaoMeses, comEmpresa);

  const igual = condicoes.inicio === r.inicio && condicoes.duracaoMeses === r.duracaoMeses
    && condicoes.caucao === r.caucao
    && JSON.stringify(condicoes.rubricas) === JSON.stringify(soAsRubricas(r.rubricas))
    && anexar === Boolean(r.anexarCertificadoEnergetico)
    && motivo === r.motivoDoPrazo;
  if (igual) return { ok: true, estado, rascunho: r, mudou: false };

  /* Desligada, a escolha sai do rascunho, em vez de ficar guardada a `false`:
     só existe quando é verdade. O motivo, do mesmo modo, só quando se pede. */
  const { anexarCertificadoEnergetico: _antes, motivoDoPrazo: _motivo, ...semAEscolha } = r;
  const novo = semDocumento({
    ...semAEscolha,
    ...condicoes,
    fim: fimDoContrato(condicoes.inicio, condicoes.duracaoMeses),
    ...(anexar ? { anexarCertificadoEnergetico: true } : {}),
    ...(motivo ? { motivoDoPrazo: motivo } : {}),
  });
  return { ok: true, estado: comRascunho(estado, novo), rascunho: novo, mudou: true };
}

/** Acrescentar um titular, até `maximo`. Nasce o convite dele, por abrir.
 *
 *  O máximo vem de quem chama (`maximoDeTitulares`), porque depende do tipo da
 *  unidade — numa casa inteira com empresa cabem mais residentes — e o rascunho
 *  só guarda o id dela: a loja sabe-o pelas casas. Por omissão, os dois dos
 *  modelos de pessoas. */
function acrescentarTitular(
  estado: EstadoDaContratacao,
  id: string,
  titular: TitularPedido,
  agora = new Date(),
  inquilinos: readonly Inquilino[] = [],
  maximo = MAXIMO_DE_TITULARES,
): Passo<{ rascunho: RascunhoDeContrato; convite: Convite }> {
  const r = emPreparacao(estado, id);
  if ("ok" in r) return r;
  const razao = titularRecusado(titular, r.convites, maximo, Boolean(r.empresaId));
  if (razao) return recusa(razao);
  const convite = novoConvite(titular, agora, inquilinos);
  const novo = semDocumento({ ...r, convites: [...r.convites, convite] });
  return { ok: true, estado: comRascunho(estado, novo), rascunho: novo, convite };
}

/** Tirar um titular, e com ele o convite e o que a pessoa já tivesse
 *  preenchido. A ligação dele deixa de abrir. */
function tirarTitular(
  estado: EstadoDaContratacao,
  id: string,
  token: string,
): Passo<{ rascunho: RascunhoDeContrato }> {
  const r = emPreparacao(estado, id);
  if ("ok" in r) return r;
  if (!r.convites.some((c) => c.token === token)) return recusa("Esse titular já não está neste contrato.");
  const novo = semDocumento({ ...r, convites: r.convites.filter((c) => c.token !== token) });
  return { ok: true, estado: comRascunho(estado, novo), rascunho: novo };
}

/** A pessoa abriu a ligação. Só conta a primeira vez: voltar não muda nada. */
function abrirConvite(
  estado: EstadoDaContratacao,
  token: string,
  agora = new Date(),
): Passo<{ convite: Convite }> {
  const achado = conviteDe(estado, token);
  if (!achado) return recusa("Esta ligação não corresponde a nenhum convite.");
  const { rascunho, convite } = achado;
  if (convite.estado !== "porAbrir") return { ok: true, estado, convite };
  const novo: Convite = { ...convite, estado: "aberto", abertoEm: isoLocal(agora) };
  return { ok: true, estado: comRascunho(estado, comConvite(rascunho, novo)), convite: novo };
}

/** Guardar o que a pessoa já escreveu, a meio. Abre o convite, se ainda não
 *  estava aberto. Depois de confirmado já não se muda pela ligação: o que a
 *  pessoa confirmou é o que o gestor leu. */
function guardarConvite(
  estado: EstadoDaContratacao,
  token: string,
  alteracao: AlteracaoDosDados,
  agora = new Date(),
): Passo<{ convite: Convite }> {
  const achado = conviteDe(estado, token);
  if (!achado) return recusa("Esta ligação não corresponde a nenhum convite.");
  const { rascunho, convite } = achado;
  if (rascunho.assinadoEm) return recusa("Este contrato já foi assinado.");
  if (convite.estado === "preenchido") return recusa("Estes dados já foram confirmados.");
  const { documento, emergencia, ...simples } = alteracao;
  const dados: DadosDoConvite = {
    ...convite.dados,
    ...semIndefinidos(simples),
    documento: { ...convite.dados.documento, ...semIndefinidos(documento ?? {}) },
    emergencia: { ...convite.dados.emergencia, ...semIndefinidos(emergencia ?? {}) },
  };
  /* O consentimento é o único que se tira: desmarcar a caixa manda-o vazio. */
  if ("consentimentoEm" in alteracao && !alteracao.consentimentoEm) delete dados.consentimentoEm;
  const novo: Convite = {
    ...convite,
    estado: "aberto",
    abertoEm: convite.abertoEm ?? isoLocal(agora),
    dados,
  };
  return { ok: true, estado: comRascunho(estado, comConvite(rascunho, novo)), convite: novo };
}

/* Um campo mandado sem valor não apaga o que lá estava: um `{ nome: undefined }`
   vindo de um formulário a meio deixava o nome por escrever e partia o resto. */
function semIndefinidos<T extends object>(parcial: T): Partial<T> {
  return Object.fromEntries(Object.entries(parcial).filter(([, v]) => v !== undefined)) as Partial<T>;
}

/** A pessoa confirma os dados. Recusa-se enquanto faltar alguma coisa que o
 *  contrato escreva (`dadosEmFalta`), e diz o quê. */
function preencherConvite(
  estado: EstadoDaContratacao,
  token: string,
  agora = new Date(),
): Passo<{ convite: Convite }> {
  const achado = conviteDe(estado, token);
  if (!achado) return recusa("Esta ligação não corresponde a nenhum convite.");
  const { rascunho, convite } = achado;
  if (convite.estado === "preenchido") return { ok: true, estado, convite };
  if (rascunho.assinadoEm) return recusa("Este contrato já foi assinado.");
  const falta = dadosEmFalta(convite.dados, Boolean(rascunho.empresaId));
  if (falta.length) return recusa(`${falta.length === 1 ? "Falta" : "Faltam"} ${emFrase(falta)}.`);
  const quando = isoLocal(agora);
  const novo: Convite = { ...convite, estado: "preenchido", abertoEm: convite.abertoEm ?? quando, preenchidoEm: quando };
  return { ok: true, estado: comRascunho(estado, comConvite(rascunho, novo)), convite: novo };
}

/** Gerar o documento: só com todos os convites preenchidos. Gerar outra vez
 *  não muda nada — a data do contrato é a da primeira vez, e o que se enviou
 *  continua a ser o mesmo documento.
 *
 *  Fixa, com a data, os modelos que a organização tem em uso (`emUso`, por
 *  omissão os deste browser, lidos no instante — `modelosEmUsoHoje`): o
 *  contrato e o regulamento anexo deste rascunho escrevem-se com eles daqui
 *  para a frente, troque a organização o modelo ou não. Num script passa-se o
 *  que se quiser, como o `agora`. */
function gerar(
  estado: EstadoDaContratacao,
  id: string,
  agora = new Date(),
  emUso: ModelosEmUso = modelosEmUsoHoje(),
): Passo<{ rascunho: RascunhoDeContrato }> {
  const r = emPreparacao(estado, id);
  if ("ok" in r) return r;
  const fase = faseDoRascunho(r);
  if (fase === "emPreparacao") return recusa("Acrescente pelo menos um titular antes de gerar o contrato.");
  if (fase === "aEsperaDosDados") {
    return recusa("Ainda há titulares por preencher os dados. O contrato gera-se quando todos o tiverem feito.");
  }
  if (r.geradoEm) return { ok: true, estado, rascunho: r };
  const novo = { ...r, geradoEm: isoLocal(agora), modelos: lerModelosEmUso(emUso) };
  return { ok: true, estado: comRascunho(estado, novo), rascunho: novo };
}

/** O gestor diz que enviou o contrato para assinatura. Só depois de gerado.
 *  `assinaturas` são os proprietários que, nesse instante, assinavam no
 *  documento pela assinatura guardada neste browser (a página sabe-o, a loja
 *  não): fixam-se com a data, porque o que se enviou não muda depois. */
function marcarEnviado(
  estado: EstadoDaContratacao,
  id: string,
  agora = new Date(),
  assinaturas: readonly AssinaturaNoEnvio[] = [],
): Passo<{ rascunho: RascunhoDeContrato }> {
  const r = emPreparacao(estado, id);
  if ("ok" in r) return r;
  if (r.enviadoParaAssinaturaEm) return { ok: true, estado, rascunho: r };
  if (faseDoRascunho(r) !== "prontoAEnviar") return recusa("Gere o contrato antes de o enviar para assinatura.");
  const noEnvio = assinaturasNoEnvioLidas(assinaturas);
  const novo: RascunhoDeContrato = {
    ...r,
    enviadoParaAssinaturaEm: isoLocal(agora),
    ...(noEnvio.length > 0 ? { assinaturasNoEnvio: noEnvio } : {}),
  };
  return { ok: true, estado: comRascunho(estado, novo), rascunho: novo };
}

/** Quem cada titular passa a ser: a pessoa que já era inquilina com esse
 *  email, ou uma pessoa nova. Pelo email porque é por ele que a pessoa entra na
 *  app — dois inquilinos com o mesmo email eram duas contas para a mesma
 *  entrada. Que o email é mesmo dela confere-o antes `emailsDeOutraPessoa`. */
function idsDosTitulares(r: RascunhoDeContrato, pessoas: readonly Inquilino[]): string[] {
  return r.convites.map((c) => {
    const email = emailArrumado(c.dados.email);
    return pessoas.find((i) => emailArrumado(i.email) === email)?.id ?? novoIdDeInquilino();
  });
}

/* As palavras de um nome, para comparar dois: sem acentos, em minúsculas, e
   sem as partículas, que umas vezes se escrevem e outras não. */
const PARTICULAS = new Set(["de", "da", "do", "das", "dos", "e"]);
const palavrasDoNome = (nome: string) => nome
  .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .toLowerCase()
  .split(/[\s-]+/)
  .filter((p) => p && !PARTICULAS.has(p));

/** Se dois nomes podem ser da mesma pessoa: as palavras do mais curto estão
 *  todas no mais comprido. "Mónica Reis" e "Monica Andreia Reis" sim; "Marta
 *  Silva" e "Joana Nova" não. Largo de propósito: quem renova escreve o nome
 *  como está no documento, que é muitas vezes mais comprido do que o que a
 *  gestão tinha. */
function mesmoNome(a: string, b: string): boolean {
  const [curto, comprido] = [palavrasDoNome(a), palavrasDoNome(b)].sort((x, y) => x.length - y.length);
  return curto.length > 0 && curto.every((p) => comprido.includes(p));
}

/** Um titular que confirmou o email de outra pessoa: o email é de alguém que
 *  já é inquilino, e nem o NIF nem o nome que escreveu são os dessa pessoa. */
export type EmailDeOutraPessoa = { convite: Convite; pessoa: Inquilino };

/** Os titulares cujo email já é de outra pessoa, nos convites preenchidos.
 *
 *  O email reconhece quem renova ou muda de quarto (`idsDosTitulares`), mas
 *  quem abre a ligação pode corrigi-lo — e enganar-se, ou receber a ligação
 *  pelo email de uma amiga. Sem esta conferência, ao assinar, essa pessoa
 *  passava a ser a outra: a ficha da outra ficava com o nome e o NIF de quem
 *  preencheu, e os contratos dela também.
 *
 *  **É a mesma pessoa se o NIF bater ou se o nome bater** (`mesmoNome`), e não
 *  só pelo NIF: os NIF do seed são inválidos de propósito e o formulário só
 *  aceita válidos, por isso nenhum inquilino do seed que renove escreveria o
 *  mesmo; e um NIF que a gestão tinha mal escrito corrige-se assim. Só o
 *  email, o NIF e o nome todos a apontarem para pessoas diferentes é que é
 *  outra pessoa. */
export function emailsDeOutraPessoa(
  r: Pick<RascunhoDeContrato, "convites">,
  pessoas: readonly Inquilino[],
): EmailDeOutraPessoa[] {
  return r.convites.flatMap((convite) => {
    if (convite.estado !== "preenchido") return [];
    const email = emailArrumado(convite.dados.email);
    const pessoa = pessoas.find((i) => emailArrumado(i.email) === email);
    if (!pessoa) return [];
    const nif = convite.dados.nif.replace(/\D/g, "");
    const mesmoNif = Boolean(nif) && nif === (pessoa.nif ?? "").replace(/\D/g, "");
    return mesmoNif || mesmoNome(convite.dados.nome, pessoa.nome) ? [] : [{ convite, pessoa }];
  });
}

/** A frase que o diz, ao gestor: de quem é o email, e quem o escreveu. */
export const fraseDoEmailDeOutraPessoa = ({ convite, pessoa }: EmailDeOutraPessoa) =>
  `O email ${emailArrumado(convite.dados.email)}, que ${convite.dados.nome.trim() || convite.nome} confirmou, `
  + `é de ${pessoa.nome}, que já está nos Inquilinos, e o nome e o NIF não são os dessa pessoa.`;

/** O que fazer, que é sempre o mesmo: os dados confirmados já não se mudam
 *  pela ligação, e por isso um email errado corrige-se com um convite novo. */
export const SAIDA_DO_EMAIL_DE_OUTRA_PESSOA = "Assim não se pode marcar como assinado. Confirme o email com quem "
  + "preencheu: se estiver errado, tire este titular e acrescente-o outra vez com o email certo, para preencher "
  + "os dados de novo.";

/** O contrato assinado voltou: o rascunho passa a contrato.
 *
 *  Recusa-se, com a razão, quando:
 *  - ainda não foi enviado para assinatura — o que volta assinado é o que se
 *    enviou;
 *  - falta o ficheiro;
 *  - dois titulares acabam por ser a mesma pessoa (o mesmo email);
 *  - um titular confirmou o email de outra pessoa que já é inquilina
 *    (`emailsDeOutraPessoa`): assinado assim, passava a ser ela;
 *  - **a unidade já tem um contrato que se sobrepõe a estas datas**. Um rascunho
 *    não reserva nada, e outro pode ter sido assinado entretanto para a mesma
 *    unidade: o primeiro a voltar assinado fica com ela, e este tem de mudar de
 *    datas antes de se marcar.
 *  Os contratos e as pessoas com que se confere são todos — os da base e os
 *  que já saíram de outros rascunhos —, e não só os que a página mostra.
 *
 *  Fixa quem cada titular passou a ser e, quando é uma renovação, o contrato
 *  que renova (`contratoQueRenova`). */
function marcarAssinado(
  estado: EstadoDaContratacao,
  id: string,
  ficheiro: { nome: string },
  base: BaseDaContratacao,
  agora = new Date(),
): Passo<{ rascunho: RascunhoDeContrato; contrato: Contrato }> {
  const r = emPreparacao(estado, id);
  if ("ok" in r) return r;
  if (faseDoRascunho(r) !== "aEsperaDeAssinaturas") {
    return recusa("Este contrato ainda não foi enviado para assinatura.");
  }
  const nome = ficheiro.nome.trim();
  if (!nome) return recusa("Junte o ficheiro do contrato assinado.");

  const unidade = base.unidades.find((u) => u.id === r.unidadeId);
  if (!unidade) return recusa("A unidade deste contrato já não existe.");

  /* Pelo email que a pessoa confirmou, e não pelo do convite: pode tê-lo
     corrigido para o do outro titular. */
  const emails = r.convites.map((c) => emailArrumado(c.dados.email));
  if (new Set(emails).size !== emails.length) {
    return recusa("Dois titulares têm o mesmo email. Cada titular tem de ser uma pessoa diferente, com o seu email.");
  }
  /* Os contratos dos rascunhos assinados já vêm da base, com a cessação que
     tiverem; juntá-los outra vez dava a cada um uma cópia sem ela, que
     continuava a ocupar a unidade até ao prazo. Só se juntam os que a base
     ainda não trouxe (um assinado noutro aparelho que ainda não chegou, ou um
     script com o seed por base). */
  const porChegar = estado.rascunhos.filter((x) =>
    !base.contratos.some((c) => c.id === idDoContratoDoRascunho(x.id)));
  const todos = comOsAssinados(base, porChegar);
  const deOutra = emailsDeOutraPessoa(r, todos.inquilinos)[0];
  if (deOutra) {
    return recusa(`${fraseDoEmailDeOutraPessoa(deOutra)} ${SAIDA_DO_EMAIL_DE_OUTRA_PESSOA}`);
  }
  const ids = idsDosTitulares(r, todos.inquilinos);

  const outro = contratosQueSobrepoem(todos.contratos, r.unidadeId, r.inicio, r.fim)
    .sort((a, b) => a.inicio.localeCompare(b.inicio))[0];
  if (outro) {
    const qual = unidade.tipo === "casa" ? "A casa" : `O ${unidade.nome}`;
    return recusa(
      `${qual} já tem um contrato de ${dia(outro.inicio)} a ${dia(fimEfectivo(outro))}, que se sobrepõe a este. `
      + "Mude as datas antes de o marcar como assinado.",
    );
  }
  const renova = contratoQueRenova(todos.contratos, r.unidadeId, r.inicio, ids, r.empresaId);

  const novo: RascunhoDeContrato = {
    ...r,
    assinadoEm: isoLocal(agora),
    ficheiroAssinado: { nome },
    convites: r.convites.map((c, i) => ({ ...c, inquilinoId: ids[i] })),
    ...(renova ? { renovaDe: renova.id } : {}),
  };
  /* A caução do contrato que se renova passa para este, no dia em que começa:
     não se devolve uma para se receber a outra (caderno do terminar e renovar,
     secção 5), quando é a mesma. A base decide outra vez e escreve a outra
     metade, no contrato renovado (`privado.passar_caucao_na_renovacao`). */
  const contrato = contratoDoRascunho(novo);
  const passa = renova && caucaoPassaParaARenovacao(renova, novo.caucao);
  return {
    ok: true, estado: comRascunho(estado, novo), rascunho: novo,
    contrato: passa ? { ...contrato, caucaoRecebidaEm: novo.inicio } : contrato,
  };
}

/** Apagar um rascunho, enquanto não estiver assinado. As ligações dos convites
 *  deixam de abrir. */
function apagar(estado: EstadoDaContratacao, id: string): Passo {
  const r = emPreparacao(estado, id);
  if ("ok" in r) return r;
  return { ok: true, estado: { ...estado, rascunhos: estado.rascunhos.filter((x) => x.id !== r.id) } };
}

/** Os passos, juntos. A loja aplica-os ao que tem guardado; um script aplica-os
 *  a um estado qualquer. */
export const percurso = {
  criar, mudarCondicoes, acrescentarTitular, tirarTitular, abrirConvite, guardarConvite, preencherConvite,
  gerar, marcarEnviado, marcarAssinado, apagar,
};

/* --- De rascunho assinado a contrato ------------------------------------------- */

/** O contrato de um rascunho assinado: as condições do rascunho, os titulares
 *  em que os convites se tornaram e, numa renovação, o contrato que renova. A
 *  caução está por receber e o contrato por comunicar às Finanças: os campos
 *  não existem, como num contrato do seed a que isso ainda não aconteceu. */
export function contratoDoRascunho(r: RascunhoDeContrato): Contrato {
  return {
    id: idDoContratoDoRascunho(r.id),
    unidadeId: r.unidadeId,
    titulares: r.convites.map((c) => c.inquilinoId ?? ""),
    inicio: r.inicio,
    fim: r.fim,
    ...soAsRubricas(r.rubricas),
    caucao: r.caucao,
    ...(r.renovaDe ? { renovaDe: r.renovaDe } : {}),
    ...(r.empresaId ? { empresa: r.empresaId } : {}),
  };
}

/** A pessoa que um convite assinado passou a ser, com os dados que ela
 *  confirmou. Quem já era inquilino fica com estes dados, que são os mais
 *  recentes, e com a fotografia que tinha; o contacto de emergência só se troca
 *  quando o formulário o traz inteiro. */
function inquilinoDoConvite(c: Convite, anterior?: Inquilino): Inquilino {
  const d = c.dados;
  const e = d.emergencia;
  const emergencia = e.nome.trim() && e.relacao.trim() && e.telemovel.trim()
    ? { nome: e.nome.trim(), relacao: e.relacao.trim(), telemovel: telemovelEscrito(e.telemovel) }
    : anterior?.emergencia;
  return {
    id: c.inquilinoId ?? "",
    nome: d.nome.trim(),
    email: emailArrumado(d.email),
    telemovel: telemovelEscrito(d.telemovel),
    ...(anterior?.fotografia ? { fotografia: anterior.fotografia } : {}),
    nif: nifEscrito(d.nif),
    ...(d.documento.tipo
      ? { documento: { tipo: d.documento.tipo, numero: d.documento.numero.trim(), validade: d.documento.validade } }
      : {}),
    ...(emergencia ? { emergencia } : {}),
    estadoCivil: d.estadoCivil.trim(),
    naturalidade: d.naturalidade.trim(),
    dataNascimento: d.dataNascimento,
  };
}

/** O contrato assinado, como documento do contrato. O número da cláusula é o
 *  dos modelos: a 17.ª nos de quarto e a 19.ª nos de casa inteira dizem que o
 *  ficheiro com todas as assinaturas é o original.
 *
 *  Sem `ficheiro`: o tipo pede um endereço que dure, e o assinado, guardado no
 *  IndexedDB deste browser (`lib/documentos.ts`), só dá um endereço `blob:`
 *  enquanto a página está aberta — e esta função é pura, não vai lá. Quem
 *  mostra o cartão pergunta-lhe pelo id (`useAssinadoDoDocumento`, que passa
 *  por `idDoRascunhoDoDocumento`): abre o assinado quando está guardado, e não
 *  abre nada quando não está — que é a verdade. */
function documentoDoRascunho(r: RascunhoDeContrato, unidade: Unidade | undefined): Documento {
  const contratoId = idDoContratoDoRascunho(r.id);
  return {
    id: idDoDocumentoDoRascunho(r.id),
    familia: "contrato",
    contratoId,
    nome: "Contrato de arrendamento",
    clausula: unidade?.tipo === "casa" ? "19" : "17",
    descricao:
      "O exemplar assinado por todos os outorgantes, junto pela gestão.",
    emitidoEm: (r.assinadoEm ?? "").slice(0, 10),
    campos: [{ rotulo: "Ficheiro", valor: r.ficheiroAssinado?.nome ?? "" }],
  };
}

/** A base com o que os rascunhos assinados trouxeram: os contratos, as pessoas
 *  e os documentos. É **a junção** — como as ocorrências juntam as alterações
 *  da visita —, e quem a lê não sabe de onde veio cada contrato: a gestão, o
 *  residente e "Ver a app como" contam com a lista que daqui sai como contavam
 *  com a do seed.
 *
 *  Os contratos e os documentos novos vêm a seguir aos da base. As pessoas que
 *  já existiam ficam no mesmo lugar, com os dados novos; as novas vêm no fim,
 *  pela ordem em que assinaram. Os rascunhos por assinar não trazem nada.
 *
 *  Um contrato daqui pode, num dia futuro, sobrepor-se a um da base que ele não
 *  apanhou ao assinar: os contratos do seed contam-se a partir de hoje e andam
 *  com o calendário, e os da loja têm datas fixas. É um efeito dos dados de
 *  exemplo, que acaba com o Supabase; até lá, um script com `casasCoerentes`
 *  sobre esta lista apanha-o. */
export function comOsAssinados<B extends BaseDaContratacao>(base: B, rascunhos: readonly RascunhoDeContrato[]): B {
  const assinados = rascunhos
    .filter((r) => r.assinadoEm && r.convites.every((c) => c.inquilinoId))
    .sort((a, b) => (a.assinadoEm ?? "").localeCompare(b.assinadoEm ?? ""));
  if (assinados.length === 0) return base;

  const pessoas = [...base.inquilinos];
  for (const r of assinados) {
    for (const c of r.convites) {
      const onde = pessoas.findIndex((i) => i.id === c.inquilinoId);
      if (onde >= 0) pessoas[onde] = inquilinoDoConvite(c, pessoas[onde]);
      else pessoas.push(inquilinoDoConvite(c));
    }
  }
  return {
    ...base,
    contratos: [...base.contratos, ...assinados.map(contratoDoRascunho)],
    inquilinos: pessoas,
    documentos: [
      ...base.documentos,
      ...assinados.map((r) => documentoDoRascunho(r, base.unidades.find((u) => u.id === r.unidadeId))),
    ],
  };
}

/* --- Ler o que estava guardado ---------------------------------------------------
   O que vem do `localStorage` não é de confiança: pode ser de uma versão
   anterior da app, pode ter sido mexido à mão, pode estar cortado a meio. Lê-se
   peça a peça, e o que não se perceber fica de fora — um rascunho estragado não
   leva os outros consigo. */

const eTexto = (x: unknown): x is string => typeof x === "string";
const eNumero = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const eObjeto = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const textoOuNada = (x: unknown) => x === undefined || eTexto(x);
const texto = (x: unknown) => (eTexto(x) ? x : "");

const TIPOS_DE_DOCUMENTO: readonly DadosDoConvite["documento"]["tipo"][] = [
  "", "Cartão de Cidadão", "Passaporte", "Título de residência",
];

/* Os dados de um convite, campo a campo. Um campo que falte ou venha com outro
   tipo fica vazio, como se ainda não se tivesse escrito: perde-se um campo, e
   não o convite. */
function lerDados(x: unknown, nome: string, email: string): DadosDoConvite {
  const d = eObjeto(x) ? x : {};
  const doc = eObjeto(d.documento) ? d.documento : {};
  const emg = eObjeto(d.emergencia) ? d.emergencia : {};
  const tipo = TIPOS_DE_DOCUMENTO.find((t) => t === doc.tipo) ?? "";
  const fotografia = eObjeto(doc.fotografia) && eTexto(doc.fotografia.nome) ? { nome: doc.fotografia.nome } : undefined;
  return {
    nome: eTexto(d.nome) ? d.nome : nome,
    dataNascimento: texto(d.dataNascimento),
    naturalidade: texto(d.naturalidade),
    estadoCivil: texto(d.estadoCivil),
    nif: texto(d.nif),
    email: eTexto(d.email) ? d.email : email,
    telemovel: texto(d.telemovel),
    documento: {
      tipo, numero: texto(doc.numero), validade: texto(doc.validade),
      ...(fotografia ? { fotografia } : {}),
    },
    emergencia: { nome: texto(emg.nome), relacao: texto(emg.relacao), telemovel: texto(emg.telemovel) },
    ...(eTexto(d.consentimentoEm) && d.consentimentoEm ? { consentimentoEm: d.consentimentoEm } : {}),
  };
}

function lerConvite(x: unknown): Convite | null {
  if (!eObjeto(x)) return null;
  const { token, nome, email, criadoEm, abertoEm, preenchidoEm, inquilinoId } = x;
  if (!eTexto(token) || !token || !eTexto(nome) || !eTexto(email) || !eTexto(criadoEm)) return null;
  if (!textoOuNada(abertoEm) || !textoOuNada(preenchidoEm) || !textoOuNada(inquilinoId)) return null;
  /* O estado conta-se das datas, que são os factos. */
  const estado: EstadoDoConvite = preenchidoEm ? "preenchido" : abertoEm ? "aberto" : "porAbrir";
  return {
    token, nome, email, estado, criadoEm,
    ...(abertoEm ? { abertoEm } : {}),
    ...(preenchidoEm ? { preenchidoEm } : {}),
    dados: lerDados(x.dados, nome, email),
    ...(inquilinoId ? { inquilinoId } : {}),
  };
}

/** Quem assinava pela imagem no envio, lido do que veio: as entradas que se
 *  percebem, uma por proprietário. Serve também o que a página passa ao marcar,
 *  que se arruma da mesma maneira. */
function assinaturasNoEnvioLidas(x: unknown): AssinaturaNoEnvio[] {
  if (!Array.isArray(x)) return [];
  const vistos = new Set<string>();
  const saida: AssinaturaNoEnvio[] = [];
  for (const a of x) {
    if (!eObjeto(a) || !eTexto(a.proprietarioId) || !a.proprietarioId || !eTexto(a.guardadaEm)) continue;
    if (vistos.has(a.proprietarioId)) continue;
    vistos.add(a.proprietarioId);
    saida.push({ proprietarioId: a.proprietarioId, guardadaEm: a.guardadaEm });
  }
  return saida;
}

export function lerRascunho(x: unknown): RascunhoDeContrato | null {
  if (!eObjeto(x)) return null;
  const { id, unidadeId, inicio, duracaoMeses, rubricas, caucao, criadoEm, convites } = x;
  if (!eTexto(id) || !id || !eTexto(unidadeId) || !eTexto(inicio) || !eTexto(criadoEm)) return null;
  if (!eNumero(duracaoMeses) || !eNumero(caucao) || !Array.isArray(convites) || !eObjeto(rubricas)) return null;
  const { rendaHabitacional, provisaoDeConsumos, taxaDeServicos } = rubricas;
  if (!eNumero(rendaHabitacional) || !eNumero(provisaoDeConsumos) || !eNumero(taxaDeServicos)) return null;
  const {
    geradoEm, enviadoParaAssinaturaEm, assinadoEm, ficheiroAssinado, renovaDe, anexarCertificadoEnergetico, empresaId,
    motivoDoPrazo,
  } = x;
  const assinaturasNoEnvio = assinaturasNoEnvioLidas(x.assinaturasNoEnvio);
  if (!textoOuNada(geradoEm) || !textoOuNada(enviadoParaAssinaturaEm) || !textoOuNada(assinadoEm)) return null;
  if (!textoOuNada(renovaDe) || !textoOuNada(empresaId) || !textoOuNada(motivoDoPrazo)) return null;
  const ficheiro = eObjeto(ficheiroAssinado) && eTexto(ficheiroAssinado.nome) ? { nome: ficheiroAssinado.nome } : undefined;
  const comEmpresa = Boolean(empresaId);

  /* As regras do percurso valem também para o que se lê: no máximo
     `MAXIMO_DE_TITULARES` convites — com empresa, os residentes de uma casa
     inteira, até `MAXIMO_DE_RESIDENTES_NUMA_CASA`: o tipo da unidade não se sabe
     aqui, e um quarto com empresa e mais de dois residentes não se deita fora,
     que o documento escreve a falta —, e cada um com o seu token. Dois convites com
     o mesmo token eram uma ligação a escrever nos dois ao mesmo tempo
     (`comConvite` troca todos os que o têm). */
  if (convites.length > (comEmpresa ? MAXIMO_DE_RESIDENTES_NUMA_CASA : MAXIMO_DE_TITULARES)) return null;
  const lidos = convites.map(lerConvite);
  if (lidos.some((c) => c === null)) return null;
  const osConvites = lidos as Convite[];
  if (new Set(osConvites.map((c) => c.token)).size !== osConvites.length) return null;
  const condicoes = { inicio, duracaoMeses, rubricas: { rendaHabitacional, provisaoDeConsumos, taxaDeServicos }, caucao };
  if (condicoesRecusadas({ ...condicoes, motivoDoPrazo }, comEmpresa, false)) return null;
  const motivo = motivoGuardado(motivoDoPrazo, duracaoMeses, comEmpresa);

  const rascunho: RascunhoDeContrato = {
    id, unidadeId, ...condicoes,
    fim: fimDoContrato(inicio, duracaoMeses),
    /* Só um `true` liga a cópia: qualquer outra coisa — a falta dela, um
       rascunho de antes de 12 de outubro de 2026, ou mão humana — é a omissão,
       que é não a juntar. */
    ...(anexarCertificadoEnergetico === true ? { anexarCertificadoEnergetico: true } : {}),
    ...(empresaId ? { empresaId } : {}),
    ...(motivo ? { motivoDoPrazo: motivo } : {}),
    criadoEm,
    convites: osConvites,
    ...(geradoEm ? { geradoEm } : {}),
    /* Só com a data: sem ela, é resto de outra versão ou de mão humana. Um
       lugar ou uma versão que não se perceba fica de fora, e esse lugar volta
       ao da Hooses (`lerModelosEmUso`). Gerado e sem a chave, é de antes de 12
       de outubro de 2026, quando só havia os modelos da Hooses: fixa-se `{}`,
       que são esses. O `gerar` escreve sempre a chave, mesmo vazia, e por isso
       não se confunde com nenhum gerado depois. */
    ...(geradoEm ? { modelos: x.modelos !== undefined ? lerModelosEmUso(x.modelos) : {} } : {}),
    ...(enviadoParaAssinaturaEm ? { enviadoParaAssinaturaEm } : {}),
    /* Só com o envio: sem ele, é resto de outra versão ou de mão humana. */
    ...(enviadoParaAssinaturaEm && assinaturasNoEnvio.length > 0 ? { assinaturasNoEnvio } : {}),
    ...(assinadoEm ? { assinadoEm } : {}),
    ...(ficheiro ? { ficheiroAssinado: ficheiro } : {}),
    /* Só um assinado renova alguma coisa: num por assinar, é resto de outra
       versão ou de mão humana, e cai. */
    ...(assinadoEm && renovaDe ? { renovaDe } : {}),
  };
  /* Um assinado tem de ter de onde sair o contrato, e de ser um contrato que o
     percurso deixasse assinar: o ficheiro, cada titular preenchido e já com
     quem passou a ser, e cada um uma pessoa diferente. Sem isso não é um
     contrato — o `casasCoerentes` recusava-o —, e não se inventa. */
  if (assinadoEm) {
    const pessoas = rascunho.convites.map((c) => c.inquilinoId);
    if (!ficheiro || pessoas.length === 0 || pessoas.some((p) => !p) || new Set(pessoas).size !== pessoas.length
      || rascunho.convites.some((c) => c.estado !== "preenchido")) {
      return null;
    }
  }
  return rascunho;
}

/** A versão da forma guardada. Muda no dia em que a forma mudar de maneira
 *  que a leitura de cima não saiba acompanhar. */
export const VERSAO_GUARDADA = 1;

/** O estado a partir do que estava guardado, já interpretado. Uma forma que não
 *  se perceba dá o estado vazio; um rascunho que não se perceba fica de fora,
 *  e os outros ficam. */
export function lerEstadoGuardado(guardado: unknown): EstadoDaContratacao {
  if (!eObjeto(guardado) || guardado.versao !== VERSAO_GUARDADA || !Array.isArray(guardado.rascunhos)) {
    return ESTADO_VAZIO;
  }
  const rascunhos = guardado.rascunhos.map(lerRascunho).filter((r): r is RascunhoDeContrato => r !== null);
  /* Dois com o mesmo id, ou o mesmo token em convites de dois rascunhos, só de
     mão humana: fica o primeiro. O mesmo token dentro do mesmo rascunho já o
     recusou `lerRascunho`. */
  const ids = new Set<string>();
  const tokens = new Set<string>();
  return {
    rascunhos: rascunhos.filter((r) => {
      if (ids.has(r.id) || r.convites.some((c) => tokens.has(c.token))) return false;
      ids.add(r.id);
      for (const c of r.convites) tokens.add(c.token);
      return true;
    }),
  };
}

/** O que se escreve no `localStorage`. */
export const paraGuardar = (estado: EstadoDaContratacao) =>
  JSON.stringify({ versao: VERSAO_GUARDADA, rascunhos: estado.rascunhos });
