import { contagem } from "../lib/formato";
import type { DonoDasFotografias } from "../lib/fotografias";
import type { Casa, Regime, Unidade, Zona } from "../dados/seed";
import { UM_DIA_EM_MINUTOS, fimEfectivo } from "../dados/seed";
import { ESTADOS, TOM, URGENCIAS } from "../residente/ocorrencias";
import type { DadoLegal, LinhaDeCasa, LinhaDeRascunho, LinhaDeUnidade, OcorrenciaDaGestao } from "./dados";
import { nomesDosTitulares, textoDoPeriodo } from "./contratos";
import { ESTADOS_DO_PAGAMENTO, dia, diaCurto, diaSeguinte, eOsOutros, vagoDesde } from "./quartos";
import type { Etiqueta } from "./quartos";

/** O que a lista das Casas e a ficha de cada casa dizem da mesma maneira.
 *
 *  É o irmão de `gestao/quartos.ts`, `gestao/inquilinos.ts` e
 *  `gestao/contratos.ts`, e existe pela mesma razão: a lista diz "Com vagas" e
 *  "4 / 5", a ficha abre-se a partir dela e tem de dizer exactamente o mesmo.
 *
 *  Só o que é da casa. O que é de datas e as etiquetas dos pagamentos vivem em
 *  `gestao/quartos.ts`; os números vêm todos contados da `LinhaDeCasa`, e aqui
 *  só se escolhe a palavra. */

/* --- O estado ------------------------------------------------------------------ */

/** Os quatro estados de uma casa na lista, um de cada vez. São também as chaves
 *  do filtro de estado no endereço (`estado=atraso,comVagas`). */
export type EstadoDaCasa = "atraso" | "comVagas" | "aPreparar" | "entradaMarcada" | "completa";

/** Como se escreve cada estado e de que cor vai, com as cores que os mesmos
 *  factos já têm nas outras páginas.
 *
 *  **Em atraso** é a etiqueta do pagamento, a mesma e não uma cópia: é a mesma
 *  dívida que a coluna Pagamento dos Quartos mostra. **Com vagas** é o acento
 *  do Disponível, porque é isso que diz: há unidades para arrendar. **A
 *  preparar** é a etiqueta sem cor do "Em preparação" dos Contratos: a vaga tem
 *  um contrato a caminho, ainda por assinar. **Entrada marcada** é o violeta do
 *  Reservado, do "A começar" e do "A entrar": já não há vaga, e alguém tem dia
 *  para entrar. **Completa** é o verde do Ocupado e do "Em vigor", a boa notícia
 *  da página.
 *
 *  "Entrada marcada" entrou a 11 de outubro de 2026, por decisão do Claude a
 *  pedido do Bruno: uma casa sem vagas com um quarto reservado dizia "Completa ·
 *  5 / 6", e o número desmentia a etiqueta. Até lá "A preparar" ia no violeta,
 *  que passou a ser de quem tem entrada marcada. */
export const ESTADOS_DA_CASA: Record<EstadoDaCasa, Etiqueta> = {
  atraso: ESTADOS_DO_PAGAMENTO.atraso,
  comVagas: { nome: "Com vagas", classe: "o-badge o-badge--accent" },
  aPreparar: { nome: "A preparar", classe: "o-badge" },
  entradaMarcada: { nome: "Entrada marcada", classe: "o-badge o-badge--reservado" },
  completa: { nome: "Completa", classe: "o-badge o-badge--success" },
};

/** O que `chaveDoEstadoDaCasa` lê de uma linha. */
type ParaOEstado = {
  unidades: readonly Pick<LinhaDeCasa["unidades"][number], "unidade" | "estado" | "emDivida">[];
  rascunhos: readonly Pick<LinhaDeCasa["rascunhos"][number], "unidade">[];
};

/** O único estado de uma casa, escolhido pela pressa, como o dos cartões dos
 *  Quartos:
 *    1. **atraso**     alguma unidade tem mensalidades vencidas por pagar;
 *    2. **comVagas**   alguma unidade está disponível — um quarto, ou a casa
 *                      inteira — sem nenhum contrato em preparação para ela;
 *    3. **aPreparar**  há unidades disponíveis, e todas têm um contrato em
 *                      preparação;
 *    4. **entradaMarcada**  nenhuma está disponível, e alguma está reservada
 *                      — um contrato assinado que ainda não começou;
 *    5. **completa**   todas estão ocupadas.
 *  Uma casa com uma renda em atraso e um quarto vago é, para quem gere, uma
 *  casa em atraso: a vaga espera, a dívida cresce.
 *
 *  Um contrato em preparação para uma unidade ocupada — uma renovação, um dia
 *  — não conta: não há vaga que ele preencha, e a casa continua completa. E
 *  um rascunho não reserva nada (`RascunhoDeContrato`): a unidade dele conta
 *  como disponível nas outras páginas; aqui só muda a palavra, de "vaga" para
 *  "a preparar". */
export function chaveDoEstadoDaCasa(linha: ParaOEstado): EstadoDaCasa {
  if (linha.unidades.some((l) => l.emDivida.length > 0)) return "atraso";
  const vagas = linha.unidades.filter((l) => l.estado === "disponivel");
  const aPreparar = new Set(linha.rascunhos.map((r) => r.unidade.id));
  if (vagas.some((l) => !aPreparar.has(l.unidade.id))) return "comVagas";
  if (vagas.length > 0) return "aPreparar";
  if (linha.unidades.some((l) => l.estado === "reservado")) return "entradaMarcada";
  return "completa";
}

/** A etiqueta do estado de uma casa. É por aqui que a tabela, o cartão e a
 *  ficha a escrevem. */
export const estadoDaCasa = (linha: ParaOEstado): Etiqueta => ESTADOS_DA_CASA[chaveDoEstadoDaCasa(linha)];

/** O que o filtro de estado deixa escolher: os cinco, pela ordem da pressa.
 *  "Completas" no plural de quem se escolhe, como os "Ocupados" dos Quartos;
 *  os outros já são locuções e ficam. Cada casa está num estado só, e as
 *  contagens das opções somam o total. */
export const FILTROS_DE_ESTADO_DA_CASA: { id: EstadoDaCasa; nome: string }[] = [
  { id: "atraso", nome: "Em atraso" },
  { id: "comVagas", nome: "Com vagas" },
  { id: "aPreparar", nome: "A preparar" },
  { id: "entradaMarcada", nome: "Entrada marcada" },
  { id: "completa", nome: "Completas" },
];

/** Se uma casa passa num dos estados do filtro. */
export const passaNoEstadoDaCasa = (linha: ParaOEstado, filtro: EstadoDaCasa) =>
  chaveDoEstadoDaCasa(linha) === filtro;

/** Quantas casas há em cada estado — para o subtítulo e para as contagens do
 *  filtro. Todos os estados vêm, os vazios a zero. */
export function contarCasasPorEstado(linhas: readonly ParaOEstado[]): Record<EstadoDaCasa, number> {
  const contas: Record<EstadoDaCasa, number> = { atraso: 0, comVagas: 0, aPreparar: 0, entradaMarcada: 0, completa: 0 };
  for (const linha of linhas) contas[chaveDoEstadoDaCasa(linha)] += 1;
  return contas;
}

/* --- O regime ------------------------------------------------------------------ */

/** O que o filtro do regime deixa escolher (`regime=quartos`). A lista só o
 *  mostra quando há casas dos dois: com um só, é um filtro que não filtra. */
export const FILTROS_DE_REGIME: { id: Regime; nome: string }[] = [
  { id: "quartos", nome: "Por quartos" },
  { id: "inteira", nome: "Inteira" },
];

/** Se uma casa passa num dos regimes do filtro. */
export const passaNoRegime = (linha: Pick<LinhaDeCasa, "casa">, regime: Regime) => linha.casa.regime === regime;

/* --- O que se escreve na lista ------------------------------------------------- */

/** O subtítulo da lista: "4 casas · 3 por quartos, 1 arrendada inteira · 1 em
 *  atraso, 2 com vagas". Três partes, e só as que há:
 *    o total;
 *    de que regimes, só quando há dos dois — com um só, a primeira parte já
 *    o diz, e "4 por quartos" seria repeti-la;
 *    o que pede trabalho, pela ordem da pressa. "Completa" e "Entrada
 *    marcada" não entram: não pedem nada, é só esperar o dia. */
export function subtituloDasCasas(linhas: readonly (ParaOEstado & Pick<LinhaDeCasa, "casa">)[]): string {
  const porQuartos = linhas.filter((l) => l.casa.regime === "quartos").length;
  const inteiras = linhas.length - porQuartos;
  const porEstado = contarCasasPorEstado(linhas);
  const trabalho = [
    porEstado.atraso > 0 && `${porEstado.atraso} em atraso`,
    porEstado.comVagas > 0 && `${porEstado.comVagas} com vagas`,
    porEstado.aPreparar > 0 && `${porEstado.aPreparar} a preparar`,
  ].filter(Boolean).join(", ");
  return [
    contagem(linhas.length, "casa", "casas"),
    porQuartos > 0 && inteiras > 0
      && `${porQuartos} por quartos, ${contagem(inteiras, "arrendada inteira", "arrendadas inteiras")}`,
    trabalho,
  ].filter(Boolean).join(" · ");
}

/** O que a casa é, na linha de baixo do cartão: "5 quartos", com a cama, ou
 *  "Arrendada inteira", com a casa. Os quartos contam-se pelas unidades — os
 *  que se arrendam —, e não pela tipologia: é o mesmo número da ocupação que
 *  vai ao lado. */
export function oQueACasaE(linha: Pick<LinhaDeCasa, "casa" | "unidades">): { texto: string; icone: "bed" | "home" } {
  return linha.casa.regime === "inteira"
    ? { texto: "Arrendada inteira", icone: "home" }
    : { texto: contagem(linha.unidades.length, "quarto", "quartos"), icone: "bed" };
}

/** A coluna Unidades da tabela: "5 quartos", ou "Inteira", que a coluna já diz
 *  de que se fala. */
export const unidadesNaTabela = (linha: Pick<LinhaDeCasa, "casa" | "unidades">) =>
  (linha.casa.regime === "inteira" ? "Inteira" : contagem(linha.unidades.length, "quarto", "quartos"));

/** O regime na ficha: "Por quartos · 5 quartos", ou "Arrendada inteira". */
export const textoDoRegime = (linha: Pick<LinhaDeCasa, "casa" | "unidades">) =>
  (linha.casa.regime === "inteira"
    ? "Arrendada inteira"
    : `Por quartos · ${contagem(linha.unidades.length, "quarto", "quartos")}`);

/** "4 / 5": as ocupadas sobre as unidades, como o Painel as escreve. */
export const textoDaOcupacao = (linha: Pick<LinhaDeCasa, "ocupacao">) =>
  `${linha.ocupacao.ocupadas} / ${linha.ocupacao.unidades}`;

/** As palavras por que a pesquisa da lista encontra uma casa: o nome, a
 *  morada, a localidade e os nomes dos proprietários. Vão para o
 *  `encontraPalavras` de `gestao/filtros.ts`, como nas outras listas. */
export const textoDaPesquisa = (linha: Pick<LinhaDeCasa, "casa" | "proprietarios">) =>
  [linha.casa.nome, linha.casa.morada, linha.casa.localidade, ...linha.proprietarios.map((p) => p.nome)].join(" ");

/** Os blocos de duração de um espaço comum: "60, 90 ou 120 min", "90 min". Em
 *  minutos, todos, e não "1 h 30": é uma lista para comparar, e numa lista as
 *  unidades não mudam a meio. Os de um dia ou mais dizem-se em horas, como o
 *  regulamento os escreve — "48 horas", "24 ou 48 horas" —, e ao lado dos
 *  outros cada um leva a sua: "120 min ou 24 horas". */
export function textoDosBlocos(blocos: readonly number[]): string {
  if (blocos.length === 0) return "";
  const emDias = (b: number) => b >= UM_DIA_EM_MINUTOS;
  const juntar = (partes: string[]) =>
    (partes.length === 1 ? partes[0] : `${partes.slice(0, -1).join(", ")} ou ${partes[partes.length - 1]}`);
  if (blocos.every(emDias)) return `${juntar(blocos.map((b) => String(b / 60)))} horas`;
  if (!blocos.some(emDias)) return `${juntar(blocos.map(String))} min`;
  const curtos = blocos.filter((b) => !emDias(b));
  return juntar([
    ...curtos.slice(0, -1).map(String),
    `${curtos[curtos.length - 1]} min`,
    ...blocos.filter(emDias).map((b) => `${b / 60} horas`),
  ]);
}

/** O nome de um bloco na lista por onde se escolhe: "10 min", "24 horas". */
export const nomeDoBloco = (minutos: number) =>
  (minutos >= UM_DIA_EM_MINUTOS ? `${minutos / 60} horas` : `${minutos} min`);

/* O que a folha do espaço, a das regras e o "Nova casa" oferecem para
   escolher. Passa por aqui porque as páginas não lêem o seed: os tipos de
   espaço e o que cada um pode ter, os blocos de duração, o conjunto típico da
   tabela 5.2, os serviços da taxa, os dias da semana e as regras do
   Regulamento Interno, que são o valor de cada regra quando a casa não diz
   outro. */
export {
  BLOCOS_DE_RESERVA, CONJUNTO_TIPICO_DE_ESPACOS, DIAS_DA_SEMANA, REGRAS_DO_REGULAMENTO, SERVICOS_DA_TAXA,
  TIPOS_DE_ESPACO, UM_DIA_EM_MINUTOS,
} from "../dados/seed";

/* --- Os dados legais ----------------------------------------------------------- */

/** A partir de quantos dias o certificado energético passa a avisar. Noventa
 *  é o tempo de pedir um novo — marcar o perito, a visita, a emissão — antes
 *  de ele fazer falta a um contrato. */
export const AVISO_DO_CERTIFICADO_EM_DIAS = 90;

/** Em que ponto está o certificado energético hoje. "emFalta" quando não o há,
 *  ou falta o número ou a validade — e então é `dadosLegaisEmFalta` que o
 *  diz. */
export type EstadoDoCertificado = "emFalta" | "caducado" | "aCaducar" | "valido";

export function estadoDoCertificado(
  linha: Pick<LinhaDeCasa, "diasAteCaducar" | "dadosLegaisEmFalta">,
): EstadoDoCertificado {
  if (linha.diasAteCaducar === null || linha.dadosLegaisEmFalta.includes("certificadoEnergetico")) return "emFalta";
  if (linha.diasAteCaducar < 0) return "caducado";
  return linha.diasAteCaducar <= AVISO_DO_CERTIFICADO_EM_DIAS ? "aCaducar" : "valido";
}

/** Os dados legais pelo nome, com o artigo: é como entram na frase do aviso. */
export const NOMES_DOS_DADOS_LEGAIS: Record<DadoLegal, string> = {
  identificacaoPredial: "a identificação predial",
  certificadoEnergetico: "o certificado energético",
  licencaDeUtilizacao: "a licença de utilização",
};

type ParaOsDadosLegais = Pick<LinhaDeCasa, "casa" | "diasAteCaducar" | "dadosLegaisEmFalta">;

/** "SCE1249873021 · válido até 18 Abr 2032", ou "· caducou a 18 Abr 2032". `null`
 *  quando falta, para a ficha escrever `POR_PREENCHER` (`gestao/inquilinos.ts`). */
export function textoDoCertificado(linha: ParaOsDadosLegais): string | null {
  const certificado = linha.casa.certificadoEnergetico;
  const estado = estadoDoCertificado(linha);
  if (!certificado || estado === "emFalta") return null;
  const prazo = estado === "caducado" ? `caducou a ${dia(certificado.validade)}` : `válido até ${dia(certificado.validade)}`;
  return `${certificado.numero} · ${prazo}`;
}

/** A licença de utilização nas três situações: "N.º 148/2019 · emitida a 2 Jul
 *  2019 · Câmara Municipal do Barreiro", "Dispensada · prédio anterior a 1951",
 *  "Requerida a 3 Mar 2026 · Câmara Municipal do Seixal". `null` quando falta
 *  ou está por acabar, para a ficha escrever `POR_PREENCHER`. */
export function textoDaLicenca(linha: ParaOsDadosLegais): string | null {
  const licenca = linha.casa.licencaDeUtilizacao;
  if (!licenca || linha.dadosLegaisEmFalta.includes("licencaDeUtilizacao")) return null;
  switch (licenca.situacao) {
    case "emitida":
      return `N.º ${licenca.numero} · emitida a ${dia(licenca.emitidaEm)} · ${licenca.camara}`;
    case "dispensada":
      return "Dispensada · prédio anterior a 1951";
    case "requerida":
      return `Requerida a ${dia(licenca.pedidaEm)} · ${licenca.camara}`;
  }
}

/** O aviso do certificado, para uma `Nota tom="aviso"` por baixo dele na
 *  ficha: caducado, ou a caducar nos próximos `AVISO_DO_CERTIFICADO_EM_DIAS`.
 *  `null` quando é válido por mais tempo, ou quando falta, que é o aviso dos
 *  dados legais que o diz.
 *
 *  O certificado tem de ser válido no dia em que o contrato se celebra, e o
 *  número dele entra no contrato (1.2 dos modelos): é por isso que avisa
 *  antes de caducar, e não só depois. */
export function avisoDoCertificado(linha: ParaOsDadosLegais): string | null {
  const certificado = linha.casa.certificadoEnergetico;
  const dias = linha.diasAteCaducar;
  if (!certificado || dias === null) return null;
  switch (estadoDoCertificado(linha)) {
    case "caducado":
      return `O certificado energético caducou a ${dia(certificado.validade)}. `
        + "Um contrato novo desta casa precisa de um certificado válido.";
    case "aCaducar": {
      const falta = dias === 0 ? "hoje é o último dia" : dias === 1 ? "falta 1 dia" : `faltam ${dias} dias`;
      return `O certificado energético vale até ${dia(certificado.validade)}, ${falta}. `
        + "Um contrato assinado depois disso precisa de um certificado novo.";
    }
    case "emFalta":
    case "valido":
      return null;
  }
}

/** O aviso dos dados legais em falta, para a nota da secção: "Sem a
 *  identificação predial e o certificado energético não se gera um contrato
 *  desta casa." `null` quando estão todos.
 *
 *  Diz-se pela consequência, e não como lista de erros: a casa vive bem sem
 *  eles, e o que não anda é a contratação — o documento do contrato escreve
 *  "Falta…" no sítio de cada um e não segue para assinatura. */
export function avisoDosDadosLegais(linha: Pick<LinhaDeCasa, "dadosLegaisEmFalta">): string | null {
  const nomes = linha.dadosLegaisEmFalta.map((d) => NOMES_DOS_DADOS_LEGAIS[d]);
  if (nomes.length === 0) return null;
  const lista = nomes.length === 1 ? nomes[0] : `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`;
  return `Sem ${lista} não se gera um contrato desta casa.`;
}

/** O aviso de uma licença que os modelos de quarto não sabem escrever: numa
 *  casa por quartos, dispensada ou requerida. Não é um dado em falta — está
 *  preenchido, e é verdade —, e por isso tem frase própria. `null` nos outros
 *  casos. */
export function avisoDaLicenca(linha: Pick<LinhaDeCasa, "casa" | "licencaForaDoModelo">): string | null {
  const licenca = linha.casa.licencaDeUtilizacao;
  if (!linha.licencaForaDoModelo || !licenca) return null;
  return `O modelo de contrato de quarto só prevê a licença de utilização emitida, e a desta casa está ${licenca.situacao}. `
    + "Até o modelo a prever, não se gera um contrato de quarto desta casa.";
}

/* --- As fotografias ------------------------------------------------------------ */

/** O que `donoDasFotografiasDaCasa` lê: a `LinhaDeCasa` serve. */
export type ParaAsFotografiasDaCasa = {
  casa: Pick<Casa, "id" | "nome">;
  inteira?: { unidade: Pick<Unidade, "id"> };
};

/** De quem são as fotografias de uma casa (`lib/fotografias.ts`).
 *
 *  **Numa casa arrendada inteira, são as da unidade dela.** A casa inteira é a
 *  unidade, e duas galerias da mesma casa — uma na ficha da casa, outra na da
 *  unidade — eram duas listas a discordar ao primeiro "Tornar capa". Assim as
 *  que já se tinham posto na ficha da unidade aparecem na da casa, e o
 *  contrário também. Numa casa por quartos, são as da própria casa — a
 *  fachada, a sala, a cozinha —, à parte das de cada quarto. */
export const donoDasFotografiasDaCasa = (linha: ParaAsFotografiasDaCasa): DonoDasFotografias =>
  (linha.inteira ? { unidadeId: linha.inteira.unidade.id } : { casaId: linha.casa.id });

/* --- Da lista à ficha ---------------------------------------------------------- */

/** O endereço da ficha de uma casa. */
export const fichaDaCasa = (id: string) => `/casas/${id}`;

/** O fragmento da secção Créditos na ficha da casa, que o "Ver os créditos" das
 *  Despesas leva no endereço (`creditosDaCasa`): a ficha abre nela, e não no
 *  topo (`useTopoDaFicha`). */
export const ANCORA_DOS_CREDITOS = "creditos";

/** A ficha da casa, aberta na secção Créditos. */
export const creditosDaCasa = (id: string) => `${fichaDaCasa(id)}#${ANCORA_DOS_CREDITOS}`;

/** Os quartos de uma casa, na página dos Quartos: o "Ver nos Quartos" da
 *  ficha. */
export const quartosDaCasa = (id: string) => `/quartos?casa=${id}`;

/* --- A ordem da tabela da lista ------------------------------------------------- */

/** Quanto da meta se cumpriu, de 0 a 1, pela qual a tabela das Casas ordena a
 *  Ocupação e as Rendas do mês.
 *
 *  As duas colunas são o idioma "realizado face a meta" do `CLAUDE.md` — as
 *  ocupadas face às unidades, o cobrado face ao previsto —, e comparar casas de
 *  tamanhos diferentes só se faz pela proporção: pelo número, os 3 / 3 do
 *  Lavradio vinham antes dos 4 / 5 do Barreiro, e a casa completa passava à
 *  frente da que tem uma vaga. Ascendente, a que está mais longe da meta vem
 *  primeiro, que é a que se quer ver.
 *
 *  Sem meta — uma casa sem unidades, um mês sem nada previsto — conta como
 *  cumprida: não falta nada, e não é por aí que a casa pede atenção. Os
 *  empates ficam pela ordem das casas, que é a que a tabela recebe. */
export const proporcaoDaOcupacao = (linha: Pick<LinhaDeCasa, "ocupacao">) =>
  (linha.ocupacao.unidades === 0 ? 1 : linha.ocupacao.ocupadas / linha.ocupacao.unidades);

/** O cobrado sobre o previsto do mês, de 0 a 1. Ver `proporcaoDaOcupacao`. */
export const proporcaoDasRendas = (linha: Pick<LinhaDeCasa, "rendas">) =>
  (linha.rendas.previsto === 0 ? 1 : linha.rendas.cobrado / linha.rendas.previsto);

/* --- O que só a ficha escreve -------------------------------------------------- */

/** O que fica de fora das ocupadas, para a legenda da ocupação na ficha: "4 / 5
 *  · 1 disponível", "5 / 6 · 1 reservado". É o que explica uma casa Completa
 *  sem as unidades todas ocupadas: uma reservada ainda não paga renda, mas
 *  também já não está por arrendar. Numa casa inteira a unidade é uma só, e
 *  diz-se no feminino dela: "0 / 1 · reservada". `null` quando estão todas
 *  ocupadas. */
export function legendaDaOcupacao(linha: Pick<LinhaDeCasa, "casa" | "ocupacao">): string | null {
  const { reservadas, disponiveis } = linha.ocupacao;
  const inteira = linha.casa.regime === "inteira";
  const partes = [
    reservadas > 0 && (inteira ? "reservada" : contagem(reservadas, "reservado", "reservados")),
    disponiveis > 0 && (inteira ? "disponível" : contagem(disponiveis, "disponível", "disponíveis")),
  ].filter(Boolean);
  return partes.length > 0 ? partes.join(", ") : null;
}

/** A linha de baixo de cada unidade na ficha da casa — um quarto na secção
 *  Quartos, ou a casa inteira na dela —, pela pergunta que o estado faz:
 *    ocupada     quem lá mora: "Marta Silva", "Rita Costa e Nuno Cardoso";
 *    reservada   quem vai entrar, e a partir de quando;
 *    disponível  se já há um contrato a caminho, ou desde quando está vaga:
 *                "Contrato em preparação", "Vago desde 1 Out", "Sem inquilino".
 *                Vaga desde o dia a seguir à saída de facto (`fimEfectivo`),
 *                e não ao fim do prazo de quem saiu.
 *  Os nomes juntam-se como nos cartões dos Quartos (`eOsOutros`). O preço, o
 *  contrato e os pagamentos são da ficha da unidade, que a linha abre. */
export function legendaDaUnidade(
  linha: Pick<LinhaDeUnidade, "unidade" | "estado" | "inquilino" | "titulares" | "proximo" | "anterior">,
  hoje: string,
  emPreparacao: boolean,
): string {
  const { inquilino, titulares, proximo, anterior } = linha;
  const quem = inquilino ? [inquilino.nome, eOsOutros(titulares)].filter(Boolean).join(" ") : null;
  if (linha.estado === "reservado" && quem && proximo) return `${quem} · a partir de ${diaCurto(proximo.inicio, hoje)}`;
  if (linha.estado !== "disponivel" && quem) return quem;
  if (emPreparacao) return "Contrato em preparação";
  if (anterior) return `${vagoDesde(linha)} ${diaCurto(diaSeguinte(fimEfectivo(anterior)), hoje)}`;
  return "Sem inquilino";
}

/** O texto de cada ligação para um contrato em preparação, na secção da casa
 *  inteira vaga, pela ordem dos rascunhos. Com um só, "Ver o contrato em
 *  preparação" chega. Com mais — dois casais interessados na mesma casa, que a
 *  contratação deixa preparar ao mesmo tempo —, cada ligação diz de quem é,
 *  para não se lerem iguais e o leitor de ecrã não ouvir duas com o mesmo nome
 *  a levar a sítios diferentes: "Ver o contrato em preparação · Rita Cardoso e
 *  Nuno Cardoso". Sem ninguém indicado ainda, ou com as mesmas pessoas em dois,
 *  vai também o período: "· 1 Nov 2026 – 31 Out 2027". E se ainda assim dois
 *  se lerem iguais — em branco e com as mesmas datas —, o dia e a hora em que
 *  cada um se preparou, que é o "Preparado a" da ficha do rascunho. */
export function ligacoesDosRascunhos(
  rascunhos: readonly Pick<LinhaDeRascunho, "rascunho" | "titulares">[],
): string[] {
  const base = "Ver o contrato em preparação";
  if (rascunhos.length < 2) return rascunhos.map(() => base);
  const juntar = (...partes: string[]) => partes.filter(Boolean).join(", ");
  const repetido = (textos: readonly string[], i: number) =>
    textos[i] === "" || textos.some((t, j) => j !== i && t === textos[i]);
  const quem = rascunhos.map((r) => nomesDosTitulares(r.titulares));
  const comPeriodo = quem.map((q, i) => (repetido(quem, i) ? juntar(q, textoDoPeriodo(rascunhos[i].rascunho)) : q));
  return comPeriodo.map((q, i) => {
    const { criadoEm } = rascunhos[i].rascunho;
    const qual = repetido(comPeriodo, i)
      ? juntar(q, `preparado a ${dia(criadoEm.slice(0, 10))}, ${criadoEm.slice(11, 16)}`)
      : q;
    return `${base} · ${qual}`;
  });
}

/** A identificação predial como se lê na ficha: a frase da caderneta, com a
 *  maiúscula que no contrato não leva — lá entra a meio da frase, a seguir à
 *  morada, e aqui está sozinha. `null` quando falta, para a ficha escrever
 *  `POR_PREENCHER`. */
export function textoDaIdentificacaoPredial(linha: Pick<LinhaDeCasa, "casa" | "dadosLegaisEmFalta">): string | null {
  const frase = linha.casa.identificacaoPredial?.trim();
  if (!frase || linha.dadosLegaisEmFalta.includes("identificacaoPredial")) return null;
  return frase.charAt(0).toUpperCase() + frase.slice(1);
}

/** Onde é uma ocorrência, dito a quem gere. Os sítios são os do formulário do
 *  residente (`locaisDaCasa`), com as palavras de lá — "A casa em geral", "A
 *  gestão" —, menos um: o "O meu quarto" de quem a escreveu passa a ser o nome
 *  do quarto. Numa anónima não se diz qual, porque dizer o quarto era dizer
 *  quem: fica "Um quarto". Um espaço comum que entretanto se apagou cai em "Na
 *  casa", como do lado do residente. */
export function ondeDaOcorrencia(
  ocorrencia: Pick<OcorrenciaDaGestao, "onde">,
  zonas: readonly Pick<Zona, "id" | "nome">[],
  quartoDoAutor: string | null,
): string {
  switch (ocorrencia.onde) {
    case "quarto":
      return quartoDoAutor ?? "Um quarto";
    case "casa":
      return "A casa em geral";
    case "gestao":
      return "A gestão";
    default:
      return zonas.find((z) => z.id === ocorrencia.onde)?.nome ?? "Na casa";
  }
}

/** A etiqueta do estado de uma ocorrência, com as palavras e as cores do lado
 *  do residente (`ESTADOS`, `TOM`): é a mesma ocorrência vista dos dois lados,
 *  e o que lá se lê "Em curso" não pode ser outra coisa aqui. */
export function etiquetaDaOcorrencia(ocorrencia: Pick<OcorrenciaDaGestao, "tipo" | "estado">): Etiqueta {
  const tom = TOM[ocorrencia.estado];
  return { nome: ESTADOS[ocorrencia.tipo][ocorrencia.estado], classe: tom ? `o-badge ${tom}` : "o-badge" };
}

/** A linha de baixo de uma ocorrência na ficha da casa: a pressa, onde, quem e
 *  quando — "Incomoda · Lavandaria · Nádia Ferreira · 4 Out". A pressa vem
 *  primeiro porque é por ela que a lista está ordenada; numa sugestão, que não
 *  tem pressa, diz-se o que é. De uma anónima não se diz quem, nem por outras
 *  palavras: "Sem nome", como o residente a vê marcada. */
export function legendaDaOcorrencia(
  ocorrencia: Pick<OcorrenciaDaGestao, "tipo" | "urgencia" | "anonima" | "criada">,
  onde: string,
  autor: string | null,
  hoje: string,
): string {
  const pressa = ocorrencia.tipo === "sugestao"
    ? "Sugestão"
    : URGENCIAS.find((u) => u.id === ocorrencia.urgencia)?.nome ?? "Problema";
  const quem = ocorrencia.anonima ? "Sem nome" : autor;
  return [pressa, onde, quem, diaCurto(ocorrencia.criada.slice(0, 10), hoje)].filter(Boolean).join(" · ");
}
