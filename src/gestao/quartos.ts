import { data, diaEMes, euros, isoEmLisboa } from "../lib/formato";
import { chegouAVigorar, fimEfectivo } from "../dados/seed";
import type {
  AtributosDoQuarto, CamaDoQuarto, CasaDeBanhoDoQuarto, Contrato, EstadoPagamento, ExteriorDoQuarto, Inquilino,
  Rubricas,
} from "../dados/seed";
import type { PrecoPedido } from "../precos/naBase";
import type { EstadoDaUnidade, LinhaDeUnidade } from "./dados";

/** O que a página dos Quartos e a ficha da unidade dizem da mesma maneira.
 *
 *  Vive à parte das duas porque são duas vistas do mesmo quarto: a tabela diz
 *  "Ocupado" e "faltam 20 dias", a ficha abre-se por cima dela e tem de dizer
 *  exactamente o mesmo. Escrito duas vezes, o primeiro ajuste a uma das cópias
 *  punha a linha e a ficha a discordar sobre o mesmo quarto. */

/** Uma etiqueta: a palavra e a classe da `.o-badge`. A cor nunca vai sozinha. */
export type Etiqueta = { nome: string; classe: string };

/** Os três estados de uma unidade, como se escrevem e de que cor vão. Os
 *  nomes estão no masculino do quarto, que é o caso de quase todas; numa casa
 *  inteira escrevem-se com `etiquetaDoEstado`.
 *
 *  **Ocupado vai a verde**, por decisão do Bruno a 6 de outubro de 2026. Esteve
 *  neutro, com o argumento de que o normal não chama; mas neutro lia-se como
 *  estado nenhum, ao lado de duas etiquetas cheias, e um quarto ocupado é a
 *  boa notícia da página. É o verde do "Pago", que diz a mesma coisa noutra
 *  coluna: está tudo bem aqui.
 *
 *  **Reservado vai em violeta 400 com letra branca**, também a pedido. O
 *  lilás de antes (violeta 300) não aguentava letra branca (2,6:1); o violeta
 *  600 aguentava (8,9:1) mas ficava quase do tom do Disponível, que é o 500, e
 *  as duas etiquetas confundiam-se. O 400 fica a 4,3:1 — um pouco abaixo dos
 *  4,5 recomendados para letra de 12 — e é o único da escala que se lê a
 *  branco e se distingue do Disponível. A regra está no gestao.css. */
export const ESTADOS_DA_UNIDADE: Record<EstadoDaUnidade, Etiqueta> = {
  ocupado: { nome: "Ocupado", classe: "o-badge o-badge--success" },
  reservado: { nome: "Reservado", classe: "o-badge o-badge--reservado" },
  disponivel: { nome: "Disponível", classe: "o-badge o-badge--accent" },
};

/** Os mesmos três, no feminino, para uma casa arrendada inteira: a etiqueta
 *  lê-se colada a "Casa inteira", e "Casa inteira · Ocupado" soava a erro.
 *  As cores são as mesmas, porque o estado é o mesmo. Os filtros e os resumos
 *  ficam no masculino plural, que em português junta os dois. */
const ESTADOS_DA_CASA_INTEIRA: Record<EstadoDaUnidade, Etiqueta> = {
  ocupado: { ...ESTADOS_DA_UNIDADE.ocupado, nome: "Ocupada" },
  reservado: { ...ESTADOS_DA_UNIDADE.reservado, nome: "Reservada" },
  disponivel: ESTADOS_DA_UNIDADE.disponivel,
};

/** A etiqueta do estado de uma linha, a concordar com o que ela arrenda. É por
 *  aqui que a tabela, o cartão e a ficha a escrevem. */
export const etiquetaDoEstado = (linha: Pick<LinhaDeUnidade, "unidade" | "estado">): Etiqueta =>
  (linha.unidade.tipo === "casa" ? ESTADOS_DA_CASA_INTEIRA : ESTADOS_DA_UNIDADE)[linha.estado];

/** "Vago desde" num quarto, "Vaga desde" numa casa inteira. */
export const vagoDesde = (linha: Pick<LinhaDeUnidade, "unidade">) =>
  linha.unidade.tipo === "casa" ? "Vaga desde" : "Vago desde";

/** Quem mais assina, dito por baixo do principal: "e Nuno Cardoso" quando é
 *  um, "e mais 2" quando são mais. `null` num contrato de um titular só, que é
 *  o de todos os quartos.
 *
 *  O principal vai sozinho na linha de cima porque é por ele que a gestão
 *  conhece o contrato; os outros não se escondem, mas também não disputam a
 *  coluna com ele. A partir de três nomes, a legenda passava a ser a linha
 *  mais comprida da tabela, e o nome inteiro de cada um está na ficha. */
export function eOsOutros(titulares: Pick<Inquilino, "nome">[]): string | null {
  const outros = titulares.slice(1);
  if (outros.length === 0) return null;
  return outros.length === 1 ? `e ${outros[0].nome}` : `e mais ${outros.length}`;
}

/** O estado de uma mensalidade, do lado de quem a recebe. "Pago" e não
 *  "Paga", como nas Rendas do residente: aqui a coluna chama-se Pagamento, e
 *  é ele que está pago ou por pagar. */
export const ESTADOS_DO_PAGAMENTO: Record<EstadoPagamento, Etiqueta> = {
  pago: { nome: "Pago", classe: "o-badge o-badge--success" },
  pendente: { nome: "Por pagar", classe: "o-badge o-badge--warning" },
  atraso: { nome: "Em atraso", classe: "o-badge o-badge--danger" },
};

/** O único estado de uma unidade na lista dos quartos da ficha da casa.
 *
 *  A regra das listas é um estado por item, e uma unidade tem dois — o dela e o
 *  da renda. Escolhe-se pela pressa: em atraso, depois reservado, depois
 *  disponível, e só no fim ocupado. Um quarto ocupado com a renda em atraso é,
 *  para quem olha para a casa, um quarto em atraso.
 *
 *  Os Quartos deixaram de o usar a 11 de novembro de 2026 (caderno
 *  `docs/cadernos/2026-11-11-quartos.md`, decisão 2): o atraso é do contrato e
 *  da pessoa, e a lista dos Quartos diz só o estado do quarto
 *  (`etiquetaDoEstado`). A ficha da casa continua a olhar para os seus quartos
 *  com quem lá mora e o atraso (decisão 7). */
export function estadoDoCartao(linha: LinhaDeUnidade): Etiqueta {
  if (linha.emDivida.length > 0) return ESTADOS_DO_PAGAMENTO.atraso;
  return etiquetaDoEstado(linha);
}

/* --- Datas ------------------------------------------------------------------
   As datas dos contratos são dias, "AAAA-MM-DD", sem hora. Um `new Date()`
   sobre uma cadeia dessas lê-a como meia-noite de Greenwich, e a oeste de
   Greenwich isso já é o dia anterior. Lidas ao meio-dia local, ficam no dia
   que dizem em qualquer fuso, e as contas de dias não perdem um à conta da
   hora de verão. */
const aoMeioDia = (iso: string) => new Date(`${iso}T12:00`);

/** 31 Out 2026. */
export const dia = (iso: string) => data(`${iso}T12:00`);

/** 31 Out, ou 31 Out 2025 quando não é do ano de `hoje`. O ano só se escreve
 *  quando desfaz uma dúvida. */
export const diaCurto = (iso: string, hoje: string) =>
  iso.slice(0, 4) === hoje.slice(0, 4) ? diaEMes(`${iso}T12:00`) : dia(iso);

/** Dias inteiros de um dia a outro, os dois em "AAAA-MM-DD". Negativo quando o
 *  segundo já passou. */
export function diasEntre(de: string, ate: string) {
  return Math.round((aoMeioDia(ate).getTime() - aoMeioDia(de).getTime()) / 86_400_000);
}

/** O dia a seguir a outro, em "AAAA-MM-DD".
 *
 *  É o "vago desde": o fim de um contrato é o último dia em que lá se mora —
 *  a camada da gestão conta os dois extremos —, e por isso o quarto só fica
 *  vago no dia seguinte. */
export function diaSeguinte(iso: string) {
  const d = aoMeioDia(iso);
  d.setDate(d.getDate() + 1);
  const dois = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
}

/** A partir de quantos dias o fim de um contrato passa a dizer quanto falta.
 *  Sessenta é o tempo de pôr o anúncio e fazer visitas antes de o quarto
 *  vagar; mais cedo, "faltam 140 dias" é só ruído ao lado da data. */
export const AVISO_DE_FIM_EM_DIAS = 60;

/** "faltam 20 dias", "falta 1 dia", "acaba hoje"; nada quando ainda falta
 *  muito ou quando já passou. */
export function quantoFalta(hoje: string, fim: string): string | null {
  const dias = diasEntre(hoje, fim);
  if (dias < 0 || dias > AVISO_DE_FIM_EM_DIAS) return null;
  if (dias === 0) return "acaba hoje";
  return dias === 1 ? "falta 1 dia" : `faltam ${dias} dias`;
}

/* --- Os atributos do quarto ---------------------------------------------------
   A área, a casa de banho, a cama, o exterior e a mobília (`AtributosDoQuarto`,
   da casa configurável), com as palavras por que se escolhem num pop-up e se
   lêem na ficha. Vivem aqui, e não nas páginas, pela razão do resto deste
   ficheiro: o pop-up que os escreve e a ficha que os mostra têm de dizer o
   mesmo. */

/** As opções de cada atributo, pela ordem por que se oferecem. */
export const CASAS_DE_BANHO_DO_QUARTO: { id: CasaDeBanhoDoQuarto; nome: string }[] = [
  { id: "privativa", nome: "Privativa" },
  { id: "partilhada", nome: "Partilhada" },
];

export const CAMAS_DO_QUARTO: { id: CamaDoQuarto; nome: string }[] = [
  { id: "solteiro", nome: "De solteiro" },
  { id: "casal", nome: "De casal" },
];

/** "Nenhum" diz-se por extenso: é uma resposta — um quarto interior —, e não a
 *  falta dela, que é "Por preencher". */
export const EXTERIORES_DO_QUARTO: { id: ExteriorDoQuarto; nome: string }[] = [
  { id: "varanda", nome: "Varanda" },
  { id: "janela", nome: "Janela para a rua" },
  { id: "nenhum", nome: "Sem varanda nem janela para a rua" },
];

/** "13 m²", "12,5 m²": a vírgula decimal, e um espaço que não parte entre o
 *  número e a unidade. */
export const textoDaArea = (area: number) => `${String(Math.round(area * 100) / 100).replace(".", ",")}\u00A0m²`;

/** Os atributos de um quarto como linhas da ficha: o rótulo e o valor, e o
 *  valor `null` quando falta, para a ficha escrever "Por preencher"
 *  (`POR_PREENCHER`, em `gestao/inquilinos.ts`), como o NIF de um inquilino. */
export function linhasDosAtributos(q: AtributosDoQuarto): { rotulo: string; valor: string | null }[] {
  const nomeDe = <T extends string>(lista: { id: T; nome: string }[], id: T | undefined) =>
    lista.find((x) => x.id === id)?.nome ?? null;
  return [
    { rotulo: "Área", valor: q.area !== undefined ? textoDaArea(q.area) : null },
    { rotulo: "Casa de banho", valor: nomeDe(CASAS_DE_BANHO_DO_QUARTO, q.casaDeBanho) },
    { rotulo: "Cama", valor: nomeDe(CAMAS_DO_QUARTO, q.cama) },
    { rotulo: "Exterior", valor: nomeDe(EXTERIORES_DO_QUARTO, q.exterior) },
    { rotulo: "Mobília", valor: q.mobilado === undefined ? null : q.mobilado ? "Mobilado" : "Sem mobília" },
  ];
}

/** Os atributos que cabem num cartão, por esta ordem e só os preenchidos: a
 *  área, a casa de banho quando é privativa e a varanda ou a janela para a rua.
 *  Três no máximo, e são os que distinguem um quarto do vizinho; uma casa de
 *  banho partilhada, a cama e a mobília ficam para a ficha (caderno
 *  `docs/cadernos/2026-11-11-quartos.md`, decisão 2). */
export function atributosCurtos(q: AtributosDoQuarto): string[] {
  const curtos: string[] = [];
  if (q.area !== undefined) curtos.push(textoDaArea(q.area));
  if (q.casaDeBanho === "privativa") curtos.push("Casa de banho privativa");
  if (q.exterior === "varanda") curtos.push("Varanda");
  else if (q.exterior === "janela") curtos.push("Janela para a rua");
  return curtos;
}

/* --- O quarto como coisa ------------------------------------------------------
   Caderno `docs/cadernos/2026-11-11-quartos.md`, aprovado pelo Bruno a 11 de
   novembro de 2026: os Quartos dizem o que o quarto é, quanto se pede por ele,
   quando está livre e quem lá morou por quanto. O dinheiro dos contratos e os
   contactos de quem lá mora vivem nos Contratos e nos Inquilinos.

   Tudo se conta de `LinhaDeUnidade.contratosDaUnidade` (os contratos que
   chegaram, ou vão chegar, a ter um dia) e de `LinhaDeUnidade.precosPedidos` (o
   histórico do preço pedido, do mais antigo para o mais recente), e nada se
   guarda. O dinheiro conta-se em cêntimos inteiros, como no resto da app. */

const emCentimos = (v: number) => Math.round(v * 100);

/** O total das três rubricas, em cêntimos: a renda, a provisão e a taxa. */
const centimosDe = (r: Rubricas) =>
  emCentimos(r.rendaHabitacional) + emCentimos(r.provisaoDeConsumos) + emCentimos(r.taxaDeServicos);

/** O total das três rubricas, em euros, somado em cêntimos. */
export const totalDe = (r: Rubricas) => centimosDe(r) / 100;

/** O dia de Lisboa de um instante que a base guarda com o fuso. É o dia em que se
 *  lê um preço que mudou ou um contrato que entrou, seja qual for o fuso do
 *  aparelho. */
const diaEmLisboa = (instante: string) => isoEmLisboa(new Date(instante)).slice(0, 10);

/** Um dia somado de `n` dias, em "AAAA-MM-DD"; `n` negativo recua. */
function somarDias(iso: string, n: number) {
  const d = aoMeioDia(iso);
  d.setDate(d.getDate() + n);
  const dois = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
}

/** Se a unidade é a casa arrendada inteira: as frases concordam com ela
 *  ("Ocupada", "vaga") onde o quarto diz "Ocupado" e "vago". */
const eCasa = (u: { tipo: string }) => u.tipo === "casa";

/* --- A variação -------------------------------------------------------------- */

/** Quanto um valor mudou face a outro: em euros e em percentagem, com o sinal
 *  ("+50,00 €", "+10 %"; "−30,00 €", "−6 %"), e para que lado. Uma percentagem
 *  que arredonda a zero sem o ser leva uma casa decimal, como nos Relatórios,
 *  para "0 %" não dizer que mudou e que não mudou; e abaixo de 0,05 %, em que a
 *  casa decimal também é zero, diz-se "menos de 0,1 %" (uns cêntimos num preço
 *  corrigido), sem sinal, que os euros já o dizem. Sem valor anterior (zero), a
 *  percentagem é `null`. */
export type Variacao = { sentido: "subiu" | "desceu" | "igual"; euros: string; percentagem: string | null };

export function variacaoDe(valor: number, anterior: number): Variacao {
  const diferenca = emCentimos(valor) - emCentimos(anterior);
  const sentido = diferenca > 0 ? "subiu" : diferenca < 0 ? "desceu" : "igual";
  const sinal = diferenca > 0 ? "+" : diferenca < 0 ? "−" : "";
  const base = emCentimos(anterior);
  let percentagem: string | null = null;
  if (base !== 0) {
    const fraccao = Math.abs(diferenca) / Math.abs(base);
    const inteira = Math.round(fraccao * 100);
    const decimas = Math.round(fraccao * 1000);
    if (inteira === 0 && fraccao > 0 && decimas === 0) percentagem = "menos de 0,1 %";
    else {
      const texto = inteira === 0 && fraccao > 0 ? (decimas / 10).toFixed(1).replace(".", ",") : String(inteira);
      percentagem = `${sinal}${texto} %`;
    }
  }
  return { sentido, euros: `${sinal}${euros(Math.abs(diferenca) / 100)}`, percentagem };
}

/** "+50,00 € · +10 %", ou "Igual ao anterior" quando não mudou. */
export const textoDaVariacao = (v: Variacao) =>
  v.sentido === "igual" ? "Igual ao anterior" : [v.euros, v.percentagem].filter(Boolean).join(" · ");

/* --- A disponibilidade ----------------------------------------------------------- */

/** O último dia da ocupação que começa num contrato: o fim efectivo dele e,
 *  enquanto houver outro a começar sem dia livre pelo meio, o desse. Uma
 *  renovação, outra pessoa a entrar no dia a seguir, ou a entrar no próprio
 *  último dia de quem sai (o dia da troca, `contratosQueSobrepoem`), tudo conta
 *  como uma ocupação só, até ao fim do último (decisão 2). Um revogado antes de
 *  começar não ocupa nada, e não liga ninguém. */
export function fimDaOcupacao(primeiro: Contrato, contratos: readonly Contrato[]): string {
  let fim = fimEfectivo(primeiro);
  /* A guarda das voltas é contra dados que se contradigam; cada volta avança o
     fim, e uma unidade não tem tantos contratos. */
  for (let voltas = 0; voltas <= contratos.length; voltas++) {
    const seguinte = diaSeguinte(fim);
    const continuam = contratos
      .filter((c) => c.unidadeId === primeiro.unidadeId && chegouAVigorar(c) && c.inicio <= seguinte
        && fimEfectivo(c) > fim)
      .map(fimEfectivo)
      .sort();
    if (continuam.length === 0) return fim;
    fim = continuam[continuam.length - 1];
  }
  return fim;
}

/** Quando o quarto está livre, por palavras, e o dia por que a tabela o ordena:
 *    ocupado     "Ocupado até 15 Nov 2026", o fim da ocupação de agora
 *                (`fimDaOcupacao`), e fica livre no dia seguinte;
 *    reservado   "Reservado a partir de 15 Nov 2026", e fica livre no dia a
 *                seguir ao fim da ocupação que aí começa;
 *    disponível  "Livre desde 16 Ago 2026", o dia a seguir ao fim efectivo do
 *                último; ou só "Livre", num quarto que nunca teve contrato, e
 *                então não há dia (`livreEm` nulo, que ordena à frente de
 *                todos: está livre desde sempre).
 *  A ordem da tabela é a do dia em que o quarto fica livre sem mais nada
 *  marcado (decisão 3): os livres há mais tempo primeiro, os que vagam a seguir
 *  depois. Numa casa inteira, "Ocupada" e "Reservada". */
export type Disponibilidade = { frase: string; livreEm: string | null };

export function disponibilidadeDe(
  linha: Pick<LinhaDeUnidade, "unidade" | "contrato" | "proximo" | "anterior" | "contratosDaUnidade">,
): Disponibilidade {
  const casa = eCasa(linha.unidade);
  const contratos = linha.contratosDaUnidade.map((x) => x.contrato);
  if (linha.contrato) {
    const fim = fimDaOcupacao(linha.contrato, contratos);
    return { frase: `${casa ? "Ocupada" : "Ocupado"} até ${dia(fim)}`, livreEm: diaSeguinte(fim) };
  }
  if (linha.proximo) {
    return {
      frase: `${casa ? "Reservada" : "Reservado"} a partir de ${dia(linha.proximo.inicio)}`,
      livreEm: diaSeguinte(fimDaOcupacao(linha.proximo, contratos)),
    };
  }
  if (linha.anterior) {
    const desde = diaSeguinte(fimEfectivo(linha.anterior));
    return { frase: `Livre desde ${dia(desde)}`, livreEm: desde };
  }
  return { frase: "Livre", livreEm: null };
}

/* --- A ocupação dos últimos doze meses ---------------------------------------- */

/** Os dias de uma janela que estiveram ocupados (decisão 4):
 *    `desde`         o primeiro dia da janela: 364 dias antes de hoje, para a
 *                    janela ter 365 com hoje; ou, num quarto cujo primeiro
 *                    contrato começou depois disso, o dia em que começou;
 *    `peloPrimeiro`  se a janela começou nesse contrato, e a frase o diz;
 *    `dias`          quantos dias tem a janela, hoje incluído;
 *    `ocupados`      quantos tiveram um contrato em vigor, cada um uma vez — no
 *                    dia da troca há dois, e o dia conta um;
 *    `vagos`         os outros. */
export type Ocupacao = { desde: string; peloPrimeiro: boolean; dias: number; ocupados: number; vagos: number };

/** Quantos dias tem a janela da ocupação, hoje incluído. */
export const DIAS_DA_OCUPACAO = 365;

/** A ocupação dos últimos doze meses, contada dos contratos que chegaram a
 *  vigorar, do início ao fim efectivo (o dia da saída, e não o fim do prazo de
 *  um contrato denunciado), até hoje. `null` sem nenhum contrato que já tenha
 *  começado: não se diz ocupação nenhuma, nem a de um quarto só reservado. */
export function ocupacaoDosUltimos12Meses(contratos: readonly Contrato[], hoje: string): Ocupacao | null {
  const vigoraram = contratos.filter((c) => chegouAVigorar(c) && c.inicio <= hoje);
  if (vigoraram.length === 0) return null;
  const inicioDaJanela = somarDias(hoje, -(DIAS_DA_OCUPACAO - 1));
  const primeiro = vigoraram.map((c) => c.inicio).sort()[0];
  const peloPrimeiro = primeiro > inicioDaJanela;
  const desde = peloPrimeiro ? primeiro : inicioDaJanela;

  /* Cada contrato cortado pela janela, e os troços juntos por ordem: um dia já
     contado (o da troca, ou um sobreposto por erro) não conta outra vez. */
  const trocos = vigoraram
    .map((c) => [c.inicio > desde ? c.inicio : desde, fimEfectivo(c) < hoje ? fimEfectivo(c) : hoje] as const)
    .filter(([de, ate]) => de <= ate)
    .sort((a, b) => a[0].localeCompare(b[0]));
  let ocupados = 0;
  let contadoAte: string | null = null;
  for (const [de, ate] of trocos) {
    const comeca = contadoAte && de <= contadoAte ? diaSeguinte(contadoAte) : de;
    if (comeca <= ate) ocupados += diasEntre(comeca, ate) + 1;
    if (!contadoAte || ate > contadoAte) contadoAte = ate;
  }
  const dias = diasEntre(desde, hoje) + 1;
  return { desde, peloPrimeiro, dias, ocupados, vagos: dias - ocupados };
}

/** A ocupação em percentagem inteira, de 0 a 100, para a tabela a ordenar e a
 *  frase a dizer. Só é 100 sem nenhum dia vago, e só é 0 sem nenhum ocupado:
 *  "100 %, 1 dia vago" dizia duas coisas. */
export function percentagemDaOcupacao(o: Ocupacao): number {
  const p = Math.round((o.ocupados / o.dias) * 100);
  if (o.vagos > 0 && p >= 100) return 99;
  if (o.ocupados > 0 && p <= 0) return 1;
  return p;
}

/** "Ocupado 92 % do tempo, 29 dias vago", "Ocupado todo o tempo", "Vago todo o
 *  tempo". Numa casa inteira, "Ocupada" e "vaga". O período diz-se à parte:
 *  "nos últimos 12 meses", ou desde o primeiro contrato. */
export function fraseDaOcupacao(o: Ocupacao, unidade: { tipo: string }): string {
  const casa = eCasa(unidade);
  const ocupado = casa ? "Ocupada" : "Ocupado";
  const vago = casa ? "vaga" : "vago";
  if (o.vagos === 0) return `${ocupado} todo o tempo`;
  if (o.ocupados === 0) return `${casa ? "Vaga" : "Vago"} todo o tempo`;
  const dias = o.vagos === 1 ? `1 dia ${vago}` : `${o.vagos} dias ${vago}`;
  return `${ocupado} ${percentagemDaOcupacao(o)} % do tempo, ${dias}`;
}

/* --- O preço pedido --------------------------------------------------------------- */

/** O dia em que o histórico do preço pedido começou: a passagem da migração
 *  `20261111170915_precos_pedidos.sql`. Antes dele a app não sabe o que se pedia. */
export const INICIO_DO_PRECO_PEDIDO = "2026-11-11";

/** Uma mudança do preço pedido, como a ficha a lê: o preço, o total, o dia de
 *  Lisboa em que passou a valer, se é a linha da passagem ("pelo menos desde"), e
 *  a variação do total face ao preço de antes, quando o houve. `rubricas` diz o
 *  que mudou em cada rubrica ("Renda +20,00 €, provisão −20,00 €") quando o total
 *  ficou igual: a base só escreve uma linha quando alguma rubrica muda, e uma
 *  linha que dissesse "Igual ao anterior" contradizia-se (`textoDaMudanca`). */
export type MudancaDoPreco = {
  preco: PrecoPedido;
  total: number;
  dia: string;
  inicial: boolean;
  variacao: Variacao | null;
  rubricas: string | null;
};

/** As rubricas do preço, pela ordem da conta, e como se nomeiam a meio de uma
 *  frase. */
const RUBRICAS_DO_PRECO: { chave: keyof Rubricas; nome: string }[] = [
  { chave: "rendaHabitacional", nome: "renda" },
  { chave: "provisaoDeConsumos", nome: "provisão" },
  { chave: "taxaDeServicos", nome: "taxa" },
];

/** "Renda +20,00 €, provisão −20,00 €": o que mudou em cada rubrica de um preço
 *  face a outro, só as que mudaram. `null` quando nenhuma mudou. */
export function mudancaDasRubricas(r: Rubricas, anterior: Rubricas): string | null {
  const partes = RUBRICAS_DO_PRECO.flatMap(({ chave, nome }) => {
    const v = variacaoDe(r[chave], anterior[chave]);
    return v.sentido === "igual" ? [] : [`${nome} ${v.euros}`];
  });
  if (partes.length === 0) return null;
  const frase = partes.join(", ");
  return frase.charAt(0).toUpperCase() + frase.slice(1);
}

/** O que a linha de uma mudança diz por baixo do valor: a variação do total, ou,
 *  com o total igual, o que mudou nas rubricas. `null` na primeira, que não tem
 *  com que se comparar. */
export const textoDaMudanca = (m: Pick<MudancaDoPreco, "variacao" | "rubricas">): string | null =>
  !m.variacao ? null : m.variacao.sentido === "igual" && m.rubricas ? m.rubricas : textoDaVariacao(m.variacao);

/** As mudanças do preço pedido de uma unidade, da mais recente para trás, cada
 *  uma com a variação face à de antes. `precos` é o histórico dela, do mais
 *  antigo para o mais recente (`LinhaDeUnidade.precosPedidos`). */
export function mudancasDoPreco(precos: readonly PrecoPedido[]): MudancaDoPreco[] {
  return precos
    .map((p, i): MudancaDoPreco => ({
      preco: p,
      total: totalDe(p),
      dia: diaEmLisboa(p.desde),
      inicial: p.inicial,
      variacao: i > 0 ? variacaoDe(totalDe(p), totalDe(precos[i - 1])) : null,
      rubricas: i > 0 && centimosDe(p) === centimosDe(precos[i - 1]) ? mudancaDasRubricas(p, precos[i - 1]) : null,
    }))
    .reverse();
}

/** "Desde 3 Dez 2026", ou "Pelo menos desde 11 Nov 2026" na linha da passagem:
 *  o preço já valia antes, e a app não sabe desde quando. */
export const textoDoDesde = (m: Pick<MudancaDoPreco, "dia" | "inicial">) =>
  `${m.inicial ? "Pelo menos desde" : "Desde"} ${dia(m.dia)}`;

/** Desde quando vale o preço pedido de agora: a última mudança, quando é este
 *  preço. `null` quando o histórico ainda não o tem — a linha nova chega pelo
 *  Realtime, um instante depois de se gravar —, e então não se diz desde quando. */
export function precoDeAgora(unidade: Rubricas, precos: readonly PrecoPedido[]): MudancaDoPreco | null {
  const [ultima] = mudancasDoPreco(precos);
  if (!ultima) return null;
  const igual = emCentimos(ultima.preco.rendaHabitacional) === emCentimos(unidade.rendaHabitacional)
    && emCentimos(ultima.preco.provisaoDeConsumos) === emCentimos(unidade.provisaoDeConsumos)
    && emCentimos(ultima.preco.taxaDeServicos) === emCentimos(unidade.taxaDeServicos);
  return igual ? ultima : null;
}

/** O preço que se pedia pela unidade quando o contrato se fez (decisão 6), ou
 *  `null` quando não se sabe:
 *    - **o momento em que se fez** é, num importado, o dia da celebração
 *      (`celebradoEm`); num contrato que saiu de um rascunho, o instante em que
 *      o rascunho se preparou (`preparadoEm`), que é quando as condições se
 *      propuseram do preço pedido — a assinatura chega dias ou semanas depois, e
 *      um preço subido entretanto, a pensar no inquilino seguinte, não era o que
 *      se pedia a este; nos outros, o instante em que entrou na app (`criadoEm`);
 *    - vale o último preço que já valia nesse momento. Num importado, o último
 *      do dia da celebração **que já existia quando o contrato entrou na app**:
 *      um preço mudado depois de se importar, no mesmo dia, é para o inquilino
 *      seguinte. Num instante, o último até ele. A linha da passagem vale desde o
 *      princípio do dia dela, que é o que "pelo menos desde 11 Nov 2026" quer
 *      dizer;
 *    - um contrato de antes do histórico não tem pedido conhecido, e nada se
 *      inventa para ele;
 *    - **uma renovação não tem pedido**: as condições vêm do contrato que renova.
 *  `precos` é o histórico da unidade do contrato, do mais antigo para o mais
 *  recente. */
export function pedidoADataDoContrato(
  c: Pick<Contrato, "renovaDe" | "origem" | "celebradoEm" | "criadoEm" | "preparadoEm">,
  precos: readonly PrecoPedido[],
): PrecoPedido | null {
  if (c.renovaDe) return null;
  let vale: (p: PrecoPedido) => boolean;
  if (c.origem === "importado" && c.celebradoEm) {
    const celebrado = c.celebradoEm;
    const entrou = c.criadoEm ? Date.parse(c.criadoEm) : null;
    vale = (p) => diaEmLisboa(p.desde) <= celebrado
      && (p.inicial || entrou === null || Date.parse(p.desde) <= entrou);
  } else if (c.preparadoEm) {
    /* O rascunho guarda a hora de Lisboa sem o fuso ("AAAA-MM-DDTHH:MM"): o
       instante de cada linha lê-se também em Lisboa, ao minuto, e comparam-se as
       cadeias. */
    const preparado = c.preparadoEm.slice(0, 16);
    vale = (p) => (p.inicial
      ? diaEmLisboa(p.desde) <= preparado.slice(0, 10)
      : isoEmLisboa(new Date(p.desde)) <= preparado);
  } else if (c.criadoEm) {
    const instante = Date.parse(c.criadoEm);
    const diaDoContrato = diaEmLisboa(c.criadoEm);
    vale = (p) => (p.inicial ? diaEmLisboa(p.desde) <= diaDoContrato : Date.parse(p.desde) <= instante);
  } else {
    return null;
  }
  let achado: PrecoPedido | null = null;
  for (const p of precos) if (vale(p)) achado = p;
  return achado;
}

/** A frase de desde quando a app guarda o preço pedido de uma unidade, para
 *  quando ainda não há contrato com que o comparar: o dia da primeira linha do
 *  histórico dela, ou o do começo do histórico, quando ainda não chegou. */
export function fraseDoPrecoGuardado(unidade: { tipo: string }, precos: readonly PrecoPedido[]): string {
  const desde = precos.length > 0 ? diaEmLisboa(precos[0].desde) : INICIO_DO_PRECO_PEDIDO;
  const deste = eCasa(unidade) ? "desta casa" : "deste quarto";
  return `A app guarda o preço pedido ${deste} desde ${dia(desde)}. Os contratos feitos a partir daí dizem o que `
    + "se pedia quando se fizeram, e o gráfico compara-o com o que se acordou.";
}

/* --- O histórico ------------------------------------------------------------------ */

/** Um contrato no histórico da unidade (decisão 4):
 *    `renovacao`   renova o contrato que vem logo antes dele na mesma ocupação: a
 *                  mesma pessoa, que continua;
 *    `mensalidade` o total acordado, em destaque, e `renda` a renda habitacional,
 *                  à parte;
 *    `variacao`    do total, face ao contrato anterior: o que renova, numa
 *                  renovação; o que o antecedeu na unidade, nos outros; nada no
 *                  primeiro;
 *    `pedido`      o total que se pedia quando se fez (`pedidoADataDoContrato`),
 *                  ou `null`. */
export type ContratoNoHistorico = {
  contrato: Contrato;
  titulares: Inquilino[];
  renovacao: boolean;
  mensalidade: number;
  renda: number;
  variacao: Variacao | null;
  pedido: number | null;
};

/** Uma ocupação: os contratos de uma pessoa (ou de um casal) que se renovam uns
 *  aos outros, do primeiro à última renovação. Os titulares são os do primeiro. */
export type OcupacaoNoHistorico = { titulares: Inquilino[]; contratos: ContratoNoHistorico[] };

/** O histórico de uma unidade, das ocupações mais recentes para trás — a que vai
 *  começar à cabeça —, e dentro de cada uma os contratos pela ordem em que se
 *  fizeram: **uma renovação lê-se logo por baixo do contrato que renova**, como
 *  a continuação da mesma pessoa. `contratos` são os da unidade
 *  (`LinhaDeUnidade.contratosDaUnidade`, pelo início), e `precos` o histórico do
 *  preço pedido dela. */
export function historicoDaUnidade(
  contratos: readonly { contrato: Contrato; titulares: Inquilino[] }[],
  precos: readonly PrecoPedido[],
): OcupacaoNoHistorico[] {
  const pelaOrdem = [...contratos].sort((a, b) => a.contrato.inicio.localeCompare(b.contrato.inicio));
  const ocupacoes: OcupacaoNoHistorico[] = [];
  const ocupacaoDe = new Map<string, OcupacaoNoHistorico>();
  pelaOrdem.forEach(({ contrato, titulares }, i) => {
    const renovado = contrato.renovaDe ? pelaOrdem.find((x) => x.contrato.id === contrato.renovaDe) : undefined;
    const anterior = renovado ?? (i > 0 ? pelaOrdem[i - 1] : undefined);
    const pedido = pedidoADataDoContrato(contrato, precos);
    const linha: ContratoNoHistorico = {
      contrato,
      titulares,
      renovacao: Boolean(renovado),
      mensalidade: totalDe(contrato),
      renda: contrato.rendaHabitacional,
      variacao: anterior ? variacaoDe(totalDe(contrato), totalDe(anterior.contrato)) : null,
      pedido: pedido ? totalDe(pedido) : null,
    };
    const continua = renovado ? ocupacaoDe.get(renovado.contrato.id) : undefined;
    const ocupacao = continua ?? { titulares, contratos: [] };
    if (!continua) ocupacoes.push(ocupacao);
    ocupacao.contratos.push(linha);
    ocupacaoDe.set(contrato.id, ocupacao);
  });
  /* A mais recente é a que tem o contrato que começou por último. */
  const ultimoInicio = (o: OcupacaoNoHistorico) => o.contratos[o.contratos.length - 1].contrato.inicio;
  return ocupacoes.sort((a, b) => ultimoInicio(b).localeCompare(ultimoInicio(a)));
}

/** Os contratos de que se sabe o pedido, do mais antigo para o mais recente: as
 *  colunas do gráfico "Preço pedido e mensalidade acordada". Vazio até haver
 *  algum, e então o gráfico não aparece. */
export function pedidoEAcordado(historico: readonly OcupacaoNoHistorico[]): { contrato: Contrato; pedido: number; acordado: number }[] {
  return historico
    .flatMap((o) => o.contratos)
    .filter((c): c is ContratoNoHistorico & { pedido: number } => c.pedido !== null)
    .map((c) => ({ contrato: c.contrato, pedido: c.pedido, acordado: c.mensalidade }))
    .sort((a, b) => a.contrato.inicio.localeCompare(b.contrato.inicio));
}
