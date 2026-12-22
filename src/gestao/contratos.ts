import { abreviarApelido, contagem, euros } from "../lib/formato";
import { acabouEm, caucaoPorAcertar, caucaoRetida, chegouAVigorar, fimEfectivo } from "../dados/seed";
import type { Contrato, FormaDaCessacao, Inquilino, MeioDaComunicacao } from "../dados/seed";
import type { EstadoDoConvite, FaseDoRascunho } from "../contratacao/rascunhos";
import {
  caucaoPassouNaRenovacao, contasDaCaucao, deOndeVemADivida, diaDaDividaDaSaida, dividaDaSaidaPorPagar,
} from "../contratos/caucao";
import type { LinhaDeContrato, LinhaDeRascunho, VistaDaGestao } from "./dados";
import { AVISO_DE_FIM_EM_DIAS, ESTADOS_DO_PAGAMENTO, dia, diaCurto, diasEntre, quantoFalta } from "./quartos";
import type { Etiqueta } from "./quartos";

/** O que a lista dos Contratos e a ficha de cada um dizem da mesma maneira.
 *
 *  É o irmão de `gestao/inquilinos.ts` e de `gestao/quartos.ts`, e existe pela
 *  mesma razão: a lista diz "A terminar" e "Abr 2024 – Abr 2027", a ficha
 *  abre-se a partir dela e tem de dizer exactamente o mesmo — e a ficha do
 *  inquilino e a da unidade, que levam ao contrato, também.
 *
 *  Só o que é de contratos — e, desde 7 de outubro de 2026, dos contratos em
 *  preparação, que a lista mostra à cabeça e que a ficha do rascunho escreve
 *  com as mesmas palavras. O que é de datas — `dia`, `diaCurto`, `diasEntre`,
 *  `quantoFalta` — e as etiquetas dos pagamentos vivem em `gestao/quartos.ts`.
 *  Os números vêm todos contados da `LinhaDeContrato` e da `LinhaDeRascunho`:
 *  aqui só se escolhe a palavra.
 *
 *  `gestao/inquilinos.ts` lê daqui — a etiqueta da caução por devolver, o "há
 *  36 dias" e o "Quarto 3 · Barreiro T4" —, e este ficheiro não lê de lá: a ida nos dois sentidos era um
 *  ciclo, e um ciclo entre módulos com constantes rebenta ao carregar
 *  conforme a página que o importar primeiro. */

/* --- O estado ------------------------------------------------------------------ */

/** As sete situações de uma linha da lista dos Contratos, uma de cada vez. São
 *  também as chaves do filtro de estado no endereço (`estado=atraso,aTerminar`).
 *
 *  A sétima, **emPreparacao**, é a de um contrato que ainda não o é: um
 *  rascunho da contratação, entrado a 7 de outubro de 2026. Está na lista, no
 *  filtro e no subtítulo, mas não é um contrato — não ocupa nem reserva a
 *  unidade, e nenhuma outra página o conta. */
export type EstadoDoContrato =
  | "emPreparacao" | "atraso" | "caucao" | "aComecar" | "aTerminar" | "terminado" | "emVigor";

/** Como se escreve cada estado e de que cor vai.
 *
 *  **Em preparação** é neutro, como o Terminado, e pela razão contrária: ainda
 *  não há nada de que se possa dizer bem ou mal — não há renda, não há prazo a
 *  correr. O que distingue um do outro é a legenda, que diz a fase.
 *  **Em atraso** é a etiqueta do pagamento, a mesma e não uma cópia, como nos
 *  Inquilinos: é a mesma dívida, e não pode mudar de palavra ou de cor de uma
 *  página para a outra. **Caução por devolver** vai a âmbar: é dinheiro de
 *  outra pessoa que a gestão tem de devolver, trabalho por fazer e não um
 *  problema de quem pagou; é também a etiqueta dos Inquilinos para o mesmo
 *  facto. **A começar** é o violeta do Reservado e do "A entrar". **A
 *  terminar** é o âmbar do "A sair": anúncio, visitas, vistoria. **Terminado**
 *  é neutro: é registo, e já não há nada a fazer. **Em vigor** é o verde do
 *  Ocupado e do "Em dia", a boa notícia da página. */
export const ESTADOS_DO_CONTRATO: Record<EstadoDoContrato, Etiqueta> = {
  emPreparacao: { nome: "Em preparação", classe: "o-badge" },
  atraso: ESTADOS_DO_PAGAMENTO.atraso,
  caucao: { nome: "Caução por devolver", classe: "o-badge o-badge--warning" },
  aComecar: { nome: "A começar", classe: "o-badge o-badge--reservado" },
  aTerminar: { nome: "A terminar", classe: "o-badge o-badge--warning" },
  terminado: { nome: "Terminado", classe: "o-badge" },
  emVigor: { nome: "Em vigor", classe: "o-badge o-badge--success" },
};

/** O que `chaveDoEstadoDoContrato` lê de uma linha: de um contrato, o que
 *  decide a pressa — a cessação incluída, que o põe a terminar —; de um
 *  rascunho, só que o é — tem fase, e um contrato não. */
type ParaOEstadoDoContrato = Pick<LinhaDeContrato, "emDivida" | "situacao" | "caucao" | "renovadoPor" | "diasAteAoFim">
  & { contrato: Pick<Contrato, "cessacao" | "caucao" | "liquidacao" | "devolucoes" | "caso"> };
type ParaOEstado = ParaOEstadoDoContrato | Pick<LinhaDeRascunho, "fase">;

/** O único estado de uma linha, escolhido pela pressa:
 *    0. **emPreparacao** é um rascunho, e fica à parte da conta: ainda não há
 *                      dinheiro nem prazo de que se possa estar atrasado;
 *    1. **atraso**     tem mensalidades vencidas por pagar — mesmo acabado —,
 *                      ou o que a liquidação da caução deixou em dívida fora
 *                      das rendas, enquanto não se dá por pago;
 *    2. **caucao**     acabou, ou já se liquidou a caução, e ela ainda não
 *                      voltou;
 *    3. **aComecar**   ainda não começou;
 *    4. **aTerminar**  está em vigor e tem uma cessação registada, desde o dia
 *                      em que se registou, por longe que esteja o efeito; ou,
 *                      sem ela, acaba dentro de `AVISO_DE_FIM_EM_DIAS` e não
 *                      há renovação assinada — renovado não termina;
 *    5. **terminado**  acabou, sem nada por resolver;
 *    6. **emVigor**    o resto.
 *  Um contrato acabado com renda em dívida e caução por devolver é um contrato
 *  em atraso: as duas acertam-se uma com a outra (3.5), e é a dívida que manda
 *  na conta.
 *
 *  **Com uma cessação registada, a terminar desde o registo**, como o caderno
 *  do terminar e renovar pede (secção 2): uma denúncia de casa inteira chega
 *  com 120 dias de pré-aviso, e com a janela dos 60 o contrato ficava dois
 *  meses "Em vigor" com a saída já marcada. A janela é o aviso de um prazo que se aproxima sem ninguém ter dito
 *  nada; uma cessação já é o fim dito, e a caducidade (não renovar) conta
 *  igual. Aqui o contrato está em vigor, e por isso o efeito ainda está por
 *  vir. */
export function chaveDoEstadoDoContrato(linha: ParaOEstado): EstadoDoContrato {
  if ("fase" in linha) return "emPreparacao";
  if (linha.emDivida.length > 0 || dividaDaSaidaPorPagar(linha.contrato) > 0) return "atraso";
  /* Liquidada (depois da saída, antes do fim) e por fechar: já há caução a
     devolver, e é isso que espera pela gestão. */
  if (linha.contrato.liquidacao && caucaoPorAcertar(linha.caucao)) return "caucao";
  if (linha.situacao === "terminado") return caucaoPorAcertar(linha.caucao) ? "caucao" : "terminado";
  if (linha.situacao === "porComecar") return "aComecar";
  if (linha.contrato.cessacao) return "aTerminar";
  if (!linha.renovadoPor && linha.diasAteAoFim <= AVISO_DE_FIM_EM_DIAS) return "aTerminar";
  return "emVigor";
}

/** Desde quando a caução de um contrato espera pela gestão: o dia em que ele
 *  acabou (`acabouEm`), ou o da liquidação, quando ela se fez antes do fim (a
 *  "há quantos dias" não fica negativa). */
export const caucaoPorAcertarDesde = (
  c: Pick<Contrato, "inicio" | "fim" | "terminaEm" | "cessacao" | "liquidacao">,
  hoje: string,
) => (c.liquidacao && acabouEm(c) > hoje ? c.liquidacao.liquidadaEm : acabouEm(c));

/** A caução de um contrato acabado que nunca se registou recebida: está no
 *  estado da caução, como a por devolver, e com o mesmo âmbar, mas a palavra é
 *  outra — o que falta é saber se entrou. */
export const CAUCAO_POR_CONFIRMAR: Etiqueta = { nome: "Caução por confirmar", classe: "o-badge o-badge--warning" };

/** A etiqueta do estado de um contrato. É por aqui que a tabela, o cartão, a
 *  ficha do contrato, o Painel e os resumos nas outras fichas a escrevem. */
export function estadoDoContrato(linha: ParaOEstado): Etiqueta {
  const chave = chaveDoEstadoDoContrato(linha);
  if (chave === "caucao" && "caucao" in linha && linha.caucao === "porConfirmar") return CAUCAO_POR_CONFIRMAR;
  return ESTADOS_DO_CONTRATO[chave];
}

/** O que o filtro de estado deixa escolher: os sete, pela ordem da lista — os
 *  em preparação à cabeça, como na lista, e depois os outros seis pela ordem
 *  da pressa. Os nomes estão no plural de quem se escolhe quando o têm
 *  ("Terminados"); nos que já são locuções, a palavra é a mesma. Cada linha
 *  está num estado só, e as contagens das opções somam o total. */
export const FILTROS_DE_ESTADO_DO_CONTRATO: { id: EstadoDoContrato; nome: string }[] = [
  { id: "emPreparacao", nome: "Em preparação" },
  { id: "atraso", nome: "Em atraso" },
  { id: "caucao", nome: "Caução por acertar" },
  { id: "aComecar", nome: "A começar" },
  { id: "aTerminar", nome: "A terminar" },
  { id: "terminado", nome: "Terminados" },
  { id: "emVigor", nome: "Em vigor" },
];

/** Se um contrato passa num dos estados do filtro. */
export const passaNoEstadoDoContrato = (linha: ParaOEstado, filtro: EstadoDoContrato) =>
  chaveDoEstadoDoContrato(linha) === filtro;

/** Os estados que a lista de origem deixa de fora: sem filtro, os Contratos
 *  mostram os ativos, e um terminado encontra-se pela pesquisa ou pelo filtro.
 *  É o `deixaDeFora` da linha "Ativos" do filtro de estado. Um contrato
 *  acabado com dívida ou com a caução por devolver não está aqui: o estado
 *  dele é outro, e fica à vista até se resolver. Um em preparação também não:
 *  é trabalho por fazer, e vê-se sem filtro. */
export const FORA_DOS_ATIVOS: readonly EstadoDoContrato[] = ["terminado"];

/** Se uma linha está na lista de origem. Um rascunho está sempre. */
export const eAtivo = (linha: ParaOEstado) => !FORA_DOS_ATIVOS.includes(chaveDoEstadoDoContrato(linha));

/** Quantas linhas há em cada estado — para o subtítulo da página
 *  (`partesDoSubtitulo`) e para as contagens do filtro. Todos os estados vêm,
 *  os vazios a zero. Com só os contratos, `emPreparacao` dá zero. */
export function contarContratosPorEstado(linhas: readonly ParaOEstado[]): Record<EstadoDoContrato, number> {
  const contas: Record<EstadoDoContrato, number> = {
    emPreparacao: 0, atraso: 0, caucao: 0, aComecar: 0, aTerminar: 0, terminado: 0, emVigor: 0,
  };
  for (const linha of linhas) contas[chaveDoEstadoDoContrato(linha)] += 1;
  return contas;
}

/** O que pede trabalho, para o subtítulo dos Contratos, e só o que há: "2 em
 *  preparação, 1 em atraso, 1 a começar, 2 a terminar, 1 caução por devolver".
 *  Vazio quando não há nada disto.
 *
 *  Pela ordem da lista: os em preparação à cabeça. Depois as três do
 *  subtítulo dos Inquilinos, pela mesma ordem, que se lêem de seguida; a
 *  caução fecha a frase porque conta outra coisa — cauções, e não contratos
 *  num estado —, e leva plural próprio. "Terminado" não entra — já não há nada
 *  a fazer —, nem "Em vigor", que é o resto.
 *
 *  O total que vem antes ("15 contratos ativos em 4 casas") conta só
 *  contratos: um em preparação diz-se aqui, e não lá, que ainda não o é. */
export function partesDoSubtitulo(porEstado: Record<EstadoDoContrato, number>): string {
  return [
    porEstado.emPreparacao > 0 && `${porEstado.emPreparacao} em preparação`,
    porEstado.atraso > 0 && `${porEstado.atraso} em atraso`,
    porEstado.aComecar > 0 && `${porEstado.aComecar} a começar`,
    porEstado.aTerminar > 0 && `${porEstado.aTerminar} a terminar`,
    porEstado.caucao > 0 && contagem(porEstado.caucao, "caução por devolver", "cauções por devolver"),
  ].filter(Boolean).join(", ");
}

/** "há 1 dia", "há 36 dias". */
export const haQuantosDias = (dias: number) => `há ${dias} ${dias === 1 ? "dia" : "dias"}`;

export type { FormaDaCessacao };

/** Como se escreve a forma de uma cessação, na legenda de "A terminar" e onde
 *  mais se disser como acaba um contrato. A caducidade diz-se pelo que a gestão
 *  registou, que o contrato não se renova: "Caducidade" ao lado de uma data
 *  lia-se como termo técnico, e "Sem renovação" é a mesma frase do Painel. */
export const FORMAS_DA_CESSACAO: Record<FormaDaCessacao, string> = {
  denuncia: "Denúncia",
  revogacao: "Revogação por acordo",
  resolucao: "Resolução",
  caducidade: "Sem renovação",
};

/** Como chegou uma comunicação, a meio de uma frase: "por email", "em mão". */
const MEIOS_EM_FRASE: Record<MeioDaComunicacao, string> = {
  email: "por email",
  "carta-registada": "por carta registada",
  "em-mao": "em mão",
  outro: "por outro meio",
};

/** O pormenor de uma cessação, por baixo da forma, na ficha do contrato: quando
 *  e como chegou a comunicação — "Chegou a 14 Out 2026, por email" —, o dia do
 *  acordo numa revogação, ou o dia em que se registou que não se renova, que não
 *  tem comunicação. Num contrato que não chegou a começar, di-lo à frente.
 *  `null` sem cessação. */
export function textoDaCessacao(c: Pick<Contrato, "inicio" | "fim" | "terminaEm" | "cessacao">): string | null {
  const { cessacao } = c;
  if (!cessacao) return null;
  const { forma, comunicadaEm, meio, registadaEm } = cessacao;
  const meioEmFrase = meio ? `, ${MEIOS_EM_FRASE[meio]}` : "";
  const quando = forma === "caducidade" || !comunicadaEm
    ? `Registado a ${dia(registadaEm.slice(0, 10))}`
    : forma === "revogacao"
      ? `Acordo assinado a ${dia(comunicadaEm)}`
      : forma === "resolucao"
        ? `Comunicada a ${dia(comunicadaEm)}${meioEmFrase}`
        : `Chegou a ${dia(comunicadaEm)}${meioEmFrase}`;
  return chegouAVigorar(c) ? quando : `Não chegou a começar · ${quando.charAt(0).toLowerCase()}${quando.slice(1)}`;
}

/** O pormenor que acompanha a etiqueta, numa legenda de valor, lido a seguir
 *  a ela: "Em atraso há 28 dias", "Caução por devolver há 36 dias", "A
 *  começar a 1 Nov", "A terminar faltam 25 dias", "Terminado a 30 Abr 2025".
 *  Em vigor não leva nada. Num rascunho é a fase: "À espera dos dados · 1 de
 *  2" (`legendaDaFase`). Com uma cessação registada, "A terminar" diz como
 *  acaba e o dia da saída: "Denúncia · sai a 31 Jan 2027", que se lê também a
 *  mais de 60 dias, quando o "faltam" ainda não diz nada.
 *
 *  As datas são as do fim efectivo (`fimEfectivo`), o dia em que a pessoa sai,
 *  e não o do prazo assinado. A caução conta-se desse último dia, como a
 *  dívida se conta do vencimento: no dia seguinte já é um dia por devolver.
 *  `hoje` em "AAAA-MM-DD", o da `VistaDaGestao`; o ano só se escreve quando
 *  não é o de hoje. */
export function legendaDoEstadoDoContrato(
  linha: (ParaOEstadoDoContrato & Pick<LinhaDeContrato, "diasDeAtraso" | "contrato">) | ParaALegendaDaFase,
  hoje: string,
): string | null {
  if ("fase" in linha) return legendaDaFase(linha);
  switch (chaveDoEstadoDoContrato(linha)) {
    case "emPreparacao":
      /* Não chega aqui: um rascunho saiu pela fase, logo acima. */
      return null;
    case "atraso": {
      /* Sem mensalidades em dívida, o atraso é o que se deve fora das rendas (o
         que a liquidação da caução deixou, ou a dívida de consumos): conta-se do
         dia em que nasceu. */
      const desde = linha.emDivida.length === 0 ? diaDaDividaDaSaida(linha.contrato) : undefined;
      return desde
        ? `${euros(dividaDaSaidaPorPagar(linha.contrato))} ${deOndeVemADivida(linha.contrato)} · ${haQuantosDias(diasEntre(desde, hoje))}`
        : haQuantosDias(linha.diasDeAtraso);
    }
    case "caucao": {
      const ha = haQuantosDias(diasEntre(caucaoPorAcertarDesde(linha.contrato, hoje), hoje));
      /* Devolvida em parte: a legenda diz o que falta, que é o que a gestão ainda
         tem de pagar. */
      const contas = contasDaCaucao(linha.contrato);
      return contas && contas.devolvido > 0 && contas.falta > 0 ? `faltam ${euros(contas.falta)} · ${ha}` : ha;
    }
    case "aComecar":
      return `a ${diaCurto(linha.contrato.inicio, hoje)}`;
    case "aTerminar": {
      const { cessacao } = linha.contrato;
      return cessacao
        ? `${FORMAS_DA_CESSACAO[cessacao.forma]} · sai a ${diaCurto(fimEfectivo(linha.contrato), hoje)}`
        : quantoFalta(hoje, fimEfectivo(linha.contrato));
    }
    case "terminado":
      /* Um contrato revogado antes de começar acaba na véspera do início, que
         pode estar por vir: "Terminado a 31 Out" lia-se como uma data passada. */
      return chegouAVigorar(linha.contrato) ? `a ${diaCurto(fimEfectivo(linha.contrato), hoje)}` : "não chegou a começar";
    case "emVigor":
      return null;
  }
}

/* --- Em preparação -------------------------------------------------------------- */

/** Como se escreve cada fase de um rascunho (`faseDoRascunho`): na legenda da
 *  lista e na ficha do rascunho.
 *
 *  "Em preparação" é ao mesmo tempo o estado de todos os rascunhos, na lista,
 *  e a primeira fase, a de um rascunho ainda sem titulares. É a mesma
 *  palavra porque é o mesmo momento visto de perto: na lista, a legenda da
 *  primeira fase diz o que falta ("Sem titulares"), e não repete a etiqueta. */
export const FASES_DO_RASCUNHO: Record<FaseDoRascunho, string> = {
  emPreparacao: "Em preparação",
  aEsperaDosDados: "À espera dos dados",
  prontoAGerar: "Pronto a gerar",
  prontoAEnviar: "Pronto a enviar",
  aEsperaDeAssinaturas: "À espera de assinaturas",
  assinado: "Assinado",
};

/** Como se escreve o estado de cada convite, na ficha do rascunho, ao lado de
 *  cada titular. "A preencher" e não "Aberto": ao gestor interessa que a
 *  pessoa já lá chegou e ainda não acabou, e não o que aconteceu à ligação.
 *  Só o preenchido vai a verde; os outros dois esperam pela pessoa, e não pela
 *  gestão, e não pedem cor de aviso. */
export const ESTADOS_DO_CONVITE: Record<EstadoDoConvite, Etiqueta> = {
  porAbrir: { nome: "Por abrir", classe: "o-badge" },
  aberto: { nome: "A preencher", classe: "o-badge o-badge--info" },
  preenchido: { nome: "Preenchido", classe: "o-badge o-badge--success" },
};

/** O que `legendaDaFase` lê de uma linha. */
type ParaALegendaDaFase = Pick<LinhaDeRascunho, "fase" | "preenchidos" | "titulares">;

/** A legenda de um rascunho na lista, por baixo de "Em preparação": "À espera
 *  dos dados · 1 de 2" — quantos titulares já preencheram, de quantos —, "Pronto
 *  a gerar", "À espera de assinaturas". Sem titulares, "Sem titulares". */
export function legendaDaFase(linha: ParaALegendaDaFase): string {
  if (linha.fase === "emPreparacao") return "Sem titulares";
  if (linha.fase === "aEsperaDosDados") {
    return `${FASES_DO_RASCUNHO.aEsperaDosDados} · ${linha.preenchidos} de ${linha.titulares.length}`;
  }
  return FASES_DO_RASCUNHO[linha.fase];
}

/** Uma linha da lista dos Contratos: um contrato, ou um em preparação. */
export type LinhaDaListaDeContratos = LinhaDeContrato | LinhaDeRascunho;

/** Se a linha é um contrato em preparação. É a pergunta a fazer antes de ler
 *  `contrato`, que um rascunho não tem. */
export const eRascunho = (linha: LinhaDaListaDeContratos): linha is LinhaDeRascunho => "rascunho" in linha;

/** A lista dos Contratos: **os em preparação à cabeça**, pela ordem deles, e
 *  depois os contratos, pela da camada da gestão. À cabeça porque é onde está
 *  o trabalho que só a gestão pode fazer andar — mandar um convite, gerar,
 *  enviar, marcar o assinado. */
export const listaDosContratos = (vista: Pick<VistaDaGestao, "rascunhos" | "contratos">): LinhaDaListaDeContratos[] =>
  [...vista.rascunhos, ...vista.contratos];

/** Uma chave única para cada linha, para o React e para a ordem da tabela. Os
 *  ids dos rascunhos e dos contratos vêm de sítios diferentes, e o prefixo
 *  garante que não se encontram. */
export const chaveDaLinha = (linha: LinhaDaListaDeContratos) =>
  (eRascunho(linha) ? `rascunho:${linha.rascunho.id}` : linha.contrato.id);

/** O início e o fim de uma linha, para o período do cartão e as colunas da
 *  tabela: um rascunho tem-nos como um contrato. De um contrato, o período
 *  efectivo (`periodoEfectivo`): a coluna "Fim" e o cartão de um contrato
 *  denunciado dizem o dia da saída, que é o que o estado ao lado conta, e não
 *  o fim do prazo. Um rascunho fica com o prazo que se vai assinar. */
export const periodoDaLinha = (linha: LinhaDaListaDeContratos): Pick<Contrato, "inicio" | "fim"> =>
  (eRascunho(linha) ? linha.rascunho : periodoEfectivo(linha.contrato));

/* --- Quem, onde e quando ------------------------------------------------------- */

/** "Quarto 3 · Barreiro T4", "Casa inteira · Moita T2": onde fica um contrato.
 *  O nome da unidade nunca vai sozinho, que há um Quarto 1 em três casas. É o
 *  mesmo texto do `ondeMora` dos Inquilinos, que o lê daqui, e do título da
 *  ficha do contrato, que o escreve à mão: lá o nome da casa é uma ligação
 *  para a ficha dela (caderno das Casas, secção 5), e uma ligação não cabe
 *  numa cadeia de texto. */
export const ondeFica = (linha: { unidade: { nome: string }; casa: { nome: string } }) =>
  `${linha.unidade.nome} · ${linha.casa.nome}`;

/** Os titulares pelo nome, pela ordem do contrato: "João Pereira", "Rita
 *  Cardoso e Nuno Cardoso", "Ana Lopes, Rui Lopes e Rita Lopes". Com `curto`,
 *  cada apelido passa à inicial — "Rita C. e Nuno C." —, que é o que o
 *  `NomeQueCabe` mostra quando o inteiro não cabe na linha. */
export function nomesDosTitulares(titulares: readonly Pick<Inquilino, "nome">[], curto = false): string {
  const nomes = titulares.map((t) => (curto ? abreviarApelido(t.nome) : t.nome));
  if (nomes.length <= 1) return nomes[0] ?? "";
  return `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`;
}

/** O período de um contrato de facto: do início ao fim efectivo, que é o dia
 *  da cessação quando a há. É o que passam ao `textoDoPeriodo`, ao
 *  `periodoCurto` e ao `periodoPorExtenso` as listas e as fichas que dizem
 *  quando alguém lá morou; o prazo assinado (`c` tal como está) fica para o
 *  documento, os rascunhos e a linha do prazo da ficha. */
export const periodoEfectivo = (c: Pick<Contrato, "inicio" | "fim" | "terminaEm">): Pick<Contrato, "inicio" | "fim"> =>
  ({ inicio: c.inicio, fim: chegouAVigorar(c) ? fimEfectivo(c) : c.fim });

/** "1 Abr 2024 – 30 Abr 2027". Os dois extremos são dias do contrato. */
export const textoDoPeriodo = (c: Pick<Contrato, "inicio" | "fim">) => `${dia(c.inicio)} – ${dia(c.fim)}`;

/** "Abr 2024 – Abr 2027", para a linha de baixo de um cartão, onde o dia não
 *  cabe nem faz falta: os contratos começam a 1 e acabam no último dia do
 *  mês. É o `dia` sem o dia, para o nome do mês sair da mesma lista. */
export const periodoCurto = (c: Pick<Contrato, "inicio" | "fim">) =>
  `${mesEAno(c.inicio)} – ${mesEAno(c.fim)}`;

const mesEAno = (iso: string) => dia(iso).replace(/^\d+ /, "");

/** Os contratos de uma pessoa, do que começou mais tarde para trás: a secção
 *  Contratos da ficha do inquilino. As páginas não lêem o seed, e quem assina
 *  um contrato está nos `titulares` da linha. */
export const contratosDaPessoa = (linhas: readonly LinhaDeContrato[], inquilinoId: string) =>
  linhas
    .filter((l) => l.titulares.some((t) => t.id === inquilinoId))
    .sort((a, b) => b.contrato.inicio.localeCompare(a.contrato.inicio));

/* --- As condições -------------------------------------------------------------- */

/** "Recebida a 1 Abr 2024", "Por receber", "Por devolver", "Devolvida a 15 Set
 *  2026 · 940,00 €" e, com parte retida, "Devolvida a 15 Set 2026 · 800,00 €,
 *  140,00 € retidos". O valor da caução escreve-se à parte, e o motivo de uma
 *  retenção está em `contrato.caucaoDevolvida.motivo`, para a ficha o pôr por
 *  baixo.
 *
 *  **"Sem caução" quando é zero**: na caução, zero é um valor (caderno do
 *  contrato importado, 12 de outubro de 2026), uma resposta inteira, e não há
 *  nada por receber nem por devolver. O estado (`estadoDaCaucao`) não sabe do
 *  valor e dava "Por receber", como se faltasse alguma coisa à gestão; só este
 *  texto o lê, e por isso acerta-se aqui. */
export function textoDaCaucao(
  linha: Pick<LinhaDeContrato, "contrato" | "caucao"> & Partial<Pick<LinhaDeContrato, "renovadoPor" | "renova">>,
): string {
  const { contrato } = linha;
  if (contrato.caucao === 0) return "Sem caução";
  /* Numa renovação, a caução do anterior passou para esta no dia em que
     começa; revogada antes de começar, voltou para ele. */
  const passou = Boolean(linha.renova && caucaoPassouNaRenovacao(linha.renova, contrato));
  switch (linha.caucao) {
    case "porReceber":
      if (passou) return `Passa do contrato anterior a ${dia(contrato.inicio)}`;
      if (contrato.cessacao?.caucaoVoltou) return "Voltou ao contrato anterior";
      return "Por receber";
    case "recebida":
      if (passou && contrato.caucaoRecebidaEm === contrato.inicio) return `Passou do contrato anterior a ${dia(contrato.inicio)}`;
      return contrato.caucaoRecebidaEm ? `Recebida a ${dia(contrato.caucaoRecebidaEm)}` : "Recebida";
    case "porConfirmar":
      return "Por confirmar que entrou";
    case "porDevolver": {
      const contas = contasDaCaucao(contrato);
      if (!contas || !contrato.liquidacao) return "Por devolver";
      if (contas.congeladoPorAcertar && contrato.liquidacao.congeladoAte) {
        return `Liquidada · ${euros(contas.congelado)} congelados até ${dia(contrato.liquidacao.congeladoAte)}`;
      }
      if (contas.falta === 0 && contas.dividaPorPagar > 0) return `Liquidada · ${euros(contas.dividaPorPagar)} em dívida`;
      return `Liquidada · falta devolver ${euros(contas.falta)}`;
    }
    case "devolvida": {
      const devolvida = contrato.caucaoDevolvida;
      if (!devolvida) return contrato.caso?.encerradoEm ? "Caso encerrado" : "Devolvida";
      /* Numa renovação, a caução não voltou: passou para o contrato novo. */
      if (linha.renovadoPor && caucaoPassouNaRenovacao(contrato, linha.renovadoPor)) {
        return `Passou para a renovação a ${dia(devolvida.data)}`;
      }
      if (devolvida.valor === 0) return `Retida por inteiro a ${dia(devolvida.data)}`;
      const retida = caucaoRetida(contrato);
      /* Uma que entrou já arrumada, com o porquê escrito, e sem nada retido: pode
         ter pago uma renda, e "Devolvida" dizia o que não aconteceu. O motivo
         está na secção da caução. */
      if (!contrato.liquidacao && devolvida.motivo && retida === 0) return `Arrumada a ${dia(devolvida.data)}`;
      const quanto = retida > 0
        ? `${euros(devolvida.valor)}, ${euros(retida)} retidos`
        : euros(devolvida.valor);
      return `Devolvida a ${dia(devolvida.data)} · ${quanto}`;
    }
  }
}

/** "Comunicado a 12 Jun 2025", ou "Por comunicar". A obrigação é do senhorio,
 *  e a app só guarda a data. */
export const textoDasFinancas = (c: Pick<Contrato, "comunicadoAsFinancas">) =>
  c.comunicadoAsFinancas ? `Comunicado a ${dia(c.comunicadoAsFinancas)}` : "Por comunicar";

/** "Renova o contrato de 1 Mai 2024": o que se escreve no contrato que renova,
 *  a ligar para o anterior. */
export const textoDaRenovacao = (renova: Pick<Contrato, "inicio">) =>
  `Renova o contrato de ${dia(renova.inicio)}`;

/** "Renovado: o seguinte começa a 1 Mai 2025": o que se escreve no contrato
 *  renovado, a ligar para o seguinte. */
export const textoDoRenovado = (renovadoPor: Pick<Contrato, "inicio">) =>
  `Renovado: o seguinte começa a ${dia(renovadoPor.inicio)}`;

/* --- A origem ------------------------------------------------------------------
   Um contrato importado (caderno `2026-10-11-modelos-e-importar-contrato.md`,
   secção 3) é um contrato como os outros em todas as listas, e só a ficha diz
   de onde veio. As palavras vivem aqui, como as do resto da ficha; os factos —
   o dia em que se celebrou, quando se importou, o ficheiro — vêm do importado
   (`importadoDoContrato`, em `contratacao/importados.ts`). */

/** Se um contrato foi importado. Passa por aqui porque as páginas da gestão
 *  lêem as palavras deste ficheiro, e a pergunta é das que decidem palavras. */
export { eImportado } from "../contratacao/importados";

/** "Importado a 12 Out 2026 · celebrado a 1 Set 2025": a origem, na ficha do
 *  contrato. A celebração vai a seguir porque é a data do papel, e a da
 *  importação diz só quando chegou à app. */
export const textoDaImportacao = (i: { importadoEm: string; celebradoEm: string }) =>
  `Importado a ${dia(i.importadoEm.slice(0, 10))} · celebrado a ${dia(i.celebradoEm)}`;

/** O que a ficha diz em vez dos meses, num contrato importado sem pagamentos:
 *  os pagamentos começam vazios, como os de um contrato assinado pelo percurso,
 *  e a app não inventa meses pagos que não viu. */
export const SEM_PAGAMENTOS_DO_IMPORTADO = "Os pagamentos de um contrato importado começam vazios: a app não "
  + "inventa os meses que não viu pagar.";

/** "Dia 8 de cada mês". O dia é o da organização — `VistaDaGestao.diaDeVencimento`
 *  —, e não do contrato: um só para todos, em `DadosDePagamento`. Vive aqui
 *  porque é uma condição do contrato, e só a ficha do contrato o escreve, nas
 *  Condições: a ficha do inquilino deixou de o repetir a 6 de outubro de
 *  2026. */
export const textoDoDiaDePagamento = (diaDeVencimento: number) => `Dia ${diaDeVencimento} de cada mês`;

/* --- Da lista à ficha ---------------------------------------------------------- */

/** O endereço da ficha de um contrato. */
export const fichaDoContrato = (id: string) => `/contratos/${id}`;

/** O endereço da ficha de um contrato em preparação. Depois de assinado, o
 *  contrato que dele saiu é `idDoContratoDoRascunho(id)`, e a ficha do
 *  rascunho manda para lá quem lá chegar. */
export const fichaDoRascunho = (id: string) => `/contratos/rascunho/${id}`;

/** A ficha de uma linha da lista, seja ela qual for. */
export const fichaDaLinha = (linha: LinhaDaListaDeContratos) =>
  (eRascunho(linha) ? fichaDoRascunho(linha.rascunho.id) : fichaDoContrato(linha.contrato.id));

/* --- Só da ficha ----------------------------------------------------------------
   O que só a ficha do contrato escreve: o período em frase, e os papéis — os
   recibos e os documentos, que só ela mostra. */

/** "1 Abr 2024 a 30 Abr 2027": o período no subtítulo da ficha, lido como
 *  frase a seguir aos titulares — "João Pereira · 1 Abr 2024 a 30 Abr 2027". O
 *  travessão do `textoDoPeriodo` é de coluna e de cartão; numa frase diz-se
 *  "a". */
export const periodoPorExtenso = (c: Pick<Contrato, "inicio" | "fim">) => `${dia(c.inicio)} a ${dia(c.fim)}`;

/** O período de um recibo, que é o título dele na ficha: "Julho de 2026",
 *  "Março a Agosto de 2026", "2025". A função é do modelo — as Rendas do
 *  residente escrevem-no com ela — e passa por aqui porque as páginas da
 *  gestão não lêem o seed. */
export { periodoDoRecibo } from "../dados/seed";

type Recibo = LinhaDeContrato["recibos"][number];
type DocumentoDoContrato = LinhaDeContrato["documentos"][number];

/** "Recibo n.º 2026/1440 · emitido a 12 Set 2026": a linha de baixo de um
 *  recibo, com as palavras das Rendas do residente. É o mesmo papel, e quem o
 *  tem na mão e liga para a gestão tem de ouvir o mesmo número. */
export const textoDoRecibo = (r: Pick<Recibo, "numero" | "emitidoEm">) =>
  `Recibo n.º ${r.numero} · emitido a ${dia(r.emitidoEm)}`;

/** "Cláusula 17 · emitido a 1 Abr 2024": a linha de baixo de um documento do
 *  contrato. A cláusula vai à frente porque é por ela que se discute; a data
 *  diz qual é, quando o mesmo papel se assina em cada renovação. Sem nenhuma
 *  das duas não há linha. */
export function textoDoDocumentoDoContrato(d: Pick<DocumentoDoContrato, "clausula" | "emitidoEm">): string | null {
  const quando = d.emitidoEm ? dia(d.emitidoEm) : null;
  if (!d.clausula) return quando && `Emitido a ${quando}`;
  return quando ? `Cláusula ${d.clausula} · emitido a ${quando}` : `Cláusula ${d.clausula}`;
}

/** Para onde abre um documento: o ficheiro, quando é nosso, ou o endereço onde
 *  vive, quando não é (`externa`, e a seta diz que sai da app). Nenhum do seed
 *  vive fora desde que o Regulamento Interno, que chegou a ser entregue por uma
 *  ligação do Google Docs, passou a ser de cada casa: vai anexo a cada
 *  contrato, no mesmo PDF, e tem endereço próprio na app,
 *  `/regulamento/<chave>`, com cartão seu (`CartaoDoRegulamento`). O caminho
 *  fica para o papel que um dia viva noutro sítio. `null` quando não há nem um
 *  nem outro: o cartão
 *  fica, mas não abre nada — a não ser o contrato assinado pelo percurso da
 *  contratação, cujo ficheiro se guarda no browser onde foi junto e não tem
 *  endereço que dure; esse, o cartão pergunta-o à parte
 *  (`CartaoDoDocumento`, em `componentes/Fichas.tsx`). */
export function enderecoDoDocumento(
  d: Pick<DocumentoDoContrato, "ficheiro" | "ligacao">,
): { url: string; externa: boolean } | null {
  if (d.ficheiro) return { url: d.ficheiro.url, externa: false };
  if (d.ligacao) return { url: d.ligacao, externa: true };
  return null;
}
