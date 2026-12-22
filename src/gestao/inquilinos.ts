import { chegouAVigorar, fimEfectivo } from "../dados/seed";
import type { Contrato, ContactoDeEmergencia, DocumentoDeIdentificacao } from "../dados/seed";
import { SEMANAS_DE_RESERVAS } from "./dados";
import type { LinhaDeInquilino } from "./dados";
import { AVISO_DE_FIM_EM_DIAS, ESTADOS_DO_PAGAMENTO, dia, diaCurto, diasEntre, quantoFalta } from "./quartos";
import type { Etiqueta } from "./quartos";
import { CAUCAO_POR_CONFIRMAR, ESTADOS_DO_CONTRATO, caucaoPorAcertarDesde, haQuantosDias, ondeFica } from "./contratos";
import { deOndeVemADivida, diaDaDividaDaSaida, dividaDaSaidaPorPagar } from "../contratos/caucao";
import { euros } from "../lib/formato";

/** O que a lista dos Inquilinos e a ficha de cada um dizem da mesma maneira.
 *
 *  É o irmão de `gestao/quartos.ts`, e existe pela mesma razão: a lista diz
 *  "A sair" e "Saiu a 31 Ago 2026", a ficha abre-se a partir dela e tem de
 *  dizer exactamente o mesmo. Escrito em cada página, o primeiro ajuste a uma
 *  das cópias punha as duas a discordar sobre a mesma pessoa.
 *
 *  Só o que é de pessoas. O que é de datas — `dia`, `diaCurto`, `diasEntre`,
 *  `quantoFalta` — e as etiquetas dos pagamentos vivem em `gestao/quartos.ts`
 *  e importam-se de lá; o que é do contrato — a etiqueta da caução por
 *  devolver, o "há 36 dias" e o "Quarto 3 · Barreiro T4" — vive em
 *  `gestao/contratos.ts`, que não lê daqui. Os números vêm todos contados da `LinhaDeInquilino`: aqui só se
 *  escolhe a palavra. */

/* --- O estado ------------------------------------------------------------------ */

/** As seis situações de uma pessoa na lista, uma de cada vez. São também as
 *  chaves do filtro de estado no endereço (`estado=atraso,aSair`). */
export type EstadoDoInquilino = "atraso" | "caucao" | "aEntrar" | "aSair" | "saiu" | "emDia";

/** Como se escreve cada estado e de que cor vai.
 *
 *  **Em atraso** é a etiqueta do pagamento, a mesma e não uma cópia: é a
 *  mesma dívida que a coluna Pagamento dos Quartos mostra, e não pode mudar de
 *  palavra ou de cor de uma página para a outra. **Caução por devolver** é a
 *  etiqueta do contrato, pela mesma razão: é a caução daquele contrato, vista
 *  do lado de quem o assinou. **A entrar** é o violeta do
 *  Reservado dos Quartos, porque é o mesmo facto visto do lado da pessoa: o
 *  quarto está reservado para quem vai entrar. **A sair** vai a âmbar: não é
 *  um problema, é trabalho que vem aí — anúncio, visitas, vistoria. **Saiu** é
 *  neutro: já não há nada a fazer, e a etiqueta só diz porque está na lista.
 *  **Em dia** é o verde do Ocupado e do Pago, a boa notícia da página. */
export const ESTADOS_DO_INQUILINO: Record<EstadoDoInquilino, Etiqueta> = {
  atraso: ESTADOS_DO_PAGAMENTO.atraso,
  caucao: ESTADOS_DO_CONTRATO.caucao,
  aEntrar: { nome: "A entrar", classe: "o-badge o-badge--reservado" },
  aSair: { nome: "A sair", classe: "o-badge o-badge--warning" },
  saiu: { nome: "Saiu", classe: "o-badge" },
  emDia: { nome: "Em dia", classe: "o-badge o-badge--success" },
};

/** O que `chaveDoEstado` lê de uma linha: a cessação do contrato também, que
 *  põe quem o assina de saída. */
type ParaOEstado = Pick<
  LinhaDeInquilino, "emDivida" | "caucoesPorDevolver" | "comDividaForaDasRendas" | "situacao" | "proximo" | "diasAteAoFim"
> & { contrato: Pick<Contrato, "cessacao"> };

/** O único estado de uma pessoa, escolhido pela pressa, como o dos cartões
 *  dos Quartos:
 *    1. **atraso**   tem mensalidades vencidas por pagar, de qualquer
 *                    contrato — mesmo quem já saiu ou ainda vai entrar —, ou
 *                    deve o que a liquidação da caução deixou fora das rendas;
 *    2. **caucao**   um contrato dela acabou e a caução ainda não voltou;
 *    3. **aEntrar**  o contrato ainda não começou;
 *    4. **aSair**    o contrato está em vigor, tem uma cessação registada ou
 *                    acaba dentro de `AVISO_DE_FIM_EM_DIAS`, e não há outro
 *                    assinado a seguir — quem renovou, ou muda de quarto,
 *                    não está de saída. Com a cessação, desde o registo, como
 *                    o "A terminar" do contrato (`chaveDoEstadoDoContrato`);
 *    5. **saiu**     o contrato já acabou, sem nada por resolver;
 *    6. **emDia**    o resto.
 *  Uma pessoa com a renda em atraso e o contrato a acabar é, para quem gere,
 *  uma pessoa em atraso: a saída resolve-se com tempo, a dívida não. E quem
 *  saiu com a caução por devolver ainda não "Saiu", por decisão do Bruno a 6
 *  de outubro de 2026: quem sai com assuntos por fechar fica na lista
 *  principal até estarem resolvidos, como quem sai a dever. */
export function chaveDoEstado(linha: ParaOEstado): EstadoDoInquilino {
  if (linha.emDivida.length > 0 || linha.comDividaForaDasRendas.length > 0) return "atraso";
  if (linha.caucoesPorDevolver.length > 0) return "caucao";
  if (linha.situacao === "porComecar") return "aEntrar";
  if (linha.situacao === "terminado") return "saiu";
  if (!linha.proximo && (linha.contrato.cessacao || linha.diasAteAoFim <= AVISO_DE_FIM_EM_DIAS)) return "aSair";
  return "emDia";
}

/** A etiqueta do estado de uma pessoa. É por aqui que a tabela, o cartão e a
 *  ficha a escrevem. Quando todas as cauções por acertar dela são de contratos
 *  em que nunca se registou que a caução entrou, "Caução por confirmar", como
 *  no contrato (`CAUCAO_POR_CONFIRMAR`). */
export function estadoDoInquilino(linha: ParaOEstado): Etiqueta {
  const chave = chaveDoEstado(linha);
  if (chave === "caucao" && linha.caucoesPorDevolver.every((c) => !c.caucaoRecebidaEm)) return CAUCAO_POR_CONFIRMAR;
  return ESTADOS_DO_INQUILINO[chave];
}

/** O que o filtro de estado deixa escolher: os seis estados, pela ordem da
 *  pressa, que é a do `chaveDoEstado` — o que mais se procura fica à mão. Os
 *  nomes estão no plural de quem se escolhe ("Saíram", e não "Saiu"), como os
 *  "Ocupados" dos Quartos; nos que já são locuções, a palavra é a mesma.
 *
 *  Ao contrário dos Quartos, onde o atraso se sobrepõe a "Ocupado", aqui cada
 *  pessoa está num estado só, e as contagens das opções somam o total. */
export const FILTROS_DE_ESTADO_DO_INQUILINO: { id: EstadoDoInquilino; nome: string }[] = [
  { id: "atraso", nome: "Em atraso" },
  { id: "caucao", nome: "Caução por acertar" },
  { id: "aEntrar", nome: "A entrar" },
  { id: "aSair", nome: "A sair" },
  { id: "saiu", nome: "Saíram" },
  { id: "emDia", nome: "Em dia" },
];

/** Se uma pessoa passa num dos estados do filtro. */
export const passaNoEstado = (linha: ParaOEstado, filtro: EstadoDoInquilino) =>
  chaveDoEstado(linha) === filtro;

/** Quantas pessoas há em cada estado — para o subtítulo da página ("1 em
 *  atraso, 1 caução por devolver, 1 a entrar, 2 a sair") e para as contagens
 *  do filtro. Todos os estados vêm, os vazios a zero. */
export function contarPorEstado(linhas: readonly ParaOEstado[]): Record<EstadoDoInquilino, number> {
  const contas: Record<EstadoDoInquilino, number> = {
    atraso: 0, caucao: 0, aEntrar: 0, aSair: 0, saiu: 0, emDia: 0,
  };
  for (const linha of linhas) contas[chaveDoEstado(linha)] += 1;
  return contas;
}

/* --- Onde e até quando --------------------------------------------------------- */

/** "Quarto 3 · Barreiro T4", "Casa inteira · Moita T2". O nome da unidade
 *  nunca vai sozinho: há um Quarto 1 em três casas. É o subtítulo da ficha, e
 *  o mesmo texto do título da ficha do contrato (`ondeFica`), que é de onde
 *  sai. */
export const ondeMora = (linha: Pick<LinhaDeInquilino, "unidade" | "casa">) => ondeFica(linha);

/** A data que a coluna "Contrato até" mostra, e pela qual se ordena: o dia em
 *  que começa, a quem ainda não entrou; o último dia, a quem lá mora e a quem
 *  já saiu. O último dia é o efectivo (`fimEfectivo`): com uma cessação, o da
 *  saída, e não o fim do prazo.
 *
 *  Ordena-se pela data que se vê, como nos Quartos: a Carolina diz "Começa a 1
 *  Nov 2026", e ordenada pelo fim do contrato, daqui a um ano, ficava no meio
 *  dos de 2027 a mostrar uma data de 2026. Assim a coluna lê-se por ordem de
 *  quando a situação de cada pessoa muda, e quem já saiu vem à frente. */
export function dataDoContrato(linha: Pick<LinhaDeInquilino, "situacao" | "contrato">): string {
  return linha.situacao === "porComecar" ? linha.contrato.inicio : fimEfectivo(linha.contrato);
}

/** O texto dessa coluna: "31 Dez 2026", "Começa a 1 Nov 2026", "Saiu a 31 Ago
 *  2026". O fim do contrato é o último dia em que lá se morou, e é esse o dia
 *  em que se saiu. Sempre com o ano: é uma coluna para comparar. */
export function textoDoContrato(linha: Pick<LinhaDeInquilino, "situacao" | "contrato">): string {
  if (linha.situacao === "porComecar") return `Começa a ${dia(linha.contrato.inicio)}`;
  if (linha.situacao === "terminado") {
    return chegouAVigorar(linha.contrato) ? `Saiu a ${dia(fimEfectivo(linha.contrato))}` : "Não chegou a entrar";
  }
  return dia(fimEfectivo(linha.contrato));
}

/* --- O resumo da ficha --------------------------------------------------------- */

/** "11 de 12", ou "Ainda sem pagamentos vencidos" a quem entrou este mês e
 *  ainda não chegou ao primeiro vencimento — "0 de 0" lia-se como falha. */
export const textoDosPagamentosATempo = (linha: Pick<LinhaDeInquilino, "pagosATempo" | "vencidos">) =>
  linha.vencidos === 0 ? "Ainda sem pagamentos vencidos" : `${linha.pagosATempo} de ${linha.vencidos}`;

/** "18 nas últimas 8 semanas", "Nenhuma nas últimas 8 semanas". `null` numa
 *  casa sem espaços comuns, onde a linha não se mostra: não há o que reservar.
 *  A janela diz-se tal como é, e não "este ano": o histórico tem oito
 *  semanas. */
export function textoDasReservas(linha: Pick<LinhaDeInquilino, "reservas">): string | null {
  if (linha.reservas === null) return null;
  const janela = `nas últimas ${SEMANAS_DE_RESERVAS} semanas`;
  return linha.reservas === 0 ? `Nenhuma ${janela}` : `${linha.reservas} ${janela}`;
}

/** "5, 2 em aberto", "3, nenhuma em aberto", "1, em aberto", ou "Nenhuma".
 *  Só as que a gestão lhe pode atribuir: as anónimas não entram. */
export function textoDasOcorrencias(
  linha: Pick<LinhaDeInquilino, "ocorrencias" | "ocorrenciasEmAberto">,
): string {
  const { ocorrencias: todas, ocorrenciasEmAberto: abertas } = linha;
  if (todas === 0) return "Nenhuma";
  if (abertas === 0) return `${todas}, nenhuma em aberto`;
  if (todas === 1) return "1, em aberto";
  return `${todas}, ${abertas} em aberto`;
}

/* --- Dados pessoais ------------------------------------------------------------ */

/** O que a ficha escreve no lugar de um dado que falta. A linha não se
 *  esconde: é a gestão que o tem de ir buscar, e uma linha que não está não
 *  lembra ninguém. Vai em texto terciário. */
export const POR_PREENCHER = "Por preencher";

/** "Cartão de Cidadão · 12345678 · válido até 3 Mar 2031". Um documento já
 *  caducado diz "caducou a", que é o que a gestão precisa de ler para pedir o
 *  novo. `null` quando falta, para a ficha escrever `POR_PREENCHER`. `hoje`
 *  em "AAAA-MM-DD", o da `VistaDaGestao`. */
export function textoDoDocumento(documento: DocumentoDeIdentificacao | undefined, hoje: string): string | null {
  if (!documento) return null;
  const prazo = documento.validade < hoje
    ? `caducou a ${dia(documento.validade)}`
    : `válido até ${dia(documento.validade)}`;
  return `${documento.tipo} · ${documento.numero} · ${prazo}`;
}

/** "Ana Silva · Mãe". `null` quando falta. O telemóvel vai na linha de baixo
 *  da ficha, por ser o que se usa. */
export const textoDaEmergencia = (emergencia: ContactoDeEmergencia | undefined): string | null =>
  emergencia ? `${emergencia.nome} · ${emergencia.relacao}` : null;

/** As formas de um telemóvel por que a pesquisa o encontra, com os algarismos
 *  todos seguidos: o número nacional, e o mesmo com o indicativo à frente,
 *  como se escreve com o "+" — que a pesquisa perde — e com o "00".
 *  "+351 91 222 22 22" dá "912222222", "351912222222" e "00351912222222", e
 *  assim "912", "+351 912" e "00351 912" encontram-no, como quem o lê no ecrã
 *  ou o cola de uma chamada o escreve. O indicativo é o primeiro grupo, quando
 *  começa por "+"; sem ele, o número fica só como está. */
export function telemovelParaPesquisa(telemovel: string): string[] {
  const grupos = telemovel.trim().split(/\s+/);
  const algarismos = (texto: string) => texto.replace(/\D/g, "");
  if (!grupos[0]?.startsWith("+") || grupos.length < 2) return [algarismos(grupos.join(""))];
  const indicativo = algarismos(grupos[0]);
  const nacional = algarismos(grupos.slice(1).join(""));
  return [nacional, `${indicativo}${nacional}`, `00${indicativo}${nacional}`];
}

/** Os algarismos que um número procurado tem de ter para se comparar com o
 *  telemóvel. Abaixo disto é o número de um quarto, e procura-se só no nome da
 *  unidade. */
const ALGARISMOS_PARA_O_TELEMOVEL = 3;

/** Se um número procurado — só algarismos, já juntos — começa uma das formas
 *  do telemóvel (`telemovelParaPesquisa`).
 *
 *  **Um ou dois algarismos não chegam ao telemóvel.** Sozinhos, são o número
 *  de um quarto, e o telemóvel apanhava toda a gente: os números nacionais
 *  começam todos por 9 e, com o indicativo, por 351, e o "3" de "quarto 3
 *  seixal" dava seis pessoas do Seixal em vez da Inês, como o "9" de um Quarto
 *  9 daria a lista inteira. Três algarismos já são o começo de um número — a
 *  rede, "912" —, e o número de um quarto, quando os tem, raramente começa
 *  assim.
 *
 *  O indicativo compara-se com o da própria pessoa, e não com o 351 escrito à
 *  mão: um estudante com um número brasileiro encontra-se por "+55 21" como
 *  os outros por "+351 91". */
export function encontraNoTelemovel(telemovel: string, procurada: string): boolean {
  if (procurada.length < ALGARISMOS_PARA_O_TELEMOVEL || !/^\d+$/.test(procurada)) return false;
  return telemovelParaPesquisa(telemovel).some((forma) => forma.startsWith(procurada));
}

/* --- Da lista à ficha ---------------------------------------------------------- */

/** O endereço da ficha de uma pessoa. */
export const fichaDoInquilino = (id: string) => `/inquilinos/${id}`;

/* --- A ficha ------------------------------------------------------------------- */

/** O pormenor que acompanha a etiqueta do estado no cartão da pessoa, numa
 *  legenda de valor: "há 28 dias" a quem está em atraso, "há 36 dias" a quem
 *  tem a caução por devolver — contados do último dia do contrato, como nos
 *  Contratos —, "a 1 Nov" a quem vai entrar, "faltam 25 dias" a quem está de
 *  saída, "a 31 Ago" a quem saiu — lidos a seguir à etiqueta, "Saiu a 31
 *  Ago". Quem está de saída com uma cessação ainda a mais de 60 dias, onde o
 *  "faltam" não diz nada, leva o dia: "A sair a 31 Jan 2027". As datas são as
 *  do fim efectivo, o dia em que a pessoa sai. Em dia não leva nada: a
 *  etiqueta já diz tudo. `hoje` em "AAAA-MM-DD"; o ano só se escreve quando
 *  não é o de hoje. */
export function legendaDoEstado(
  linha: ParaOEstado & Pick<LinhaDeInquilino, "diasDeAtraso" | "contrato">,
  hoje: string,
): string | null {
  switch (chaveDoEstado(linha)) {
    case "atraso": {
      /* Sem mensalidades em dívida, o atraso é o que se deve fora das rendas
         (o que a liquidação da caução deixou, ou a dívida de consumos): conta-se
         do dia em que nasceu. */
      const daSaida = linha.emDivida.length === 0 ? linha.comDividaForaDasRendas[0] : undefined;
      const desde = daSaida ? diaDaDividaDaSaida(daSaida) : undefined;
      return daSaida && desde
        ? `${euros(dividaDaSaidaPorPagar(daSaida))} ${deOndeVemADivida(daSaida)} · ${haQuantosDias(diasEntre(desde, hoje))}`
        : haQuantosDias(linha.diasDeAtraso);
    }
    case "caucao":
      return haQuantosDias(diasEntre(caucaoPorAcertarDesde(linha.caucoesPorDevolver[0], hoje), hoje));
    case "aEntrar":
      return `a ${diaCurto(linha.contrato.inicio, hoje)}`;
    case "aSair": {
      const fim = fimEfectivo(linha.contrato);
      return quantoFalta(hoje, fim) ?? `a ${diaCurto(fim, hoje)}`;
    }
    case "saiu":
      return chegouAVigorar(linha.contrato) ? `a ${diaCurto(fimEfectivo(linha.contrato), hoje)}` : "não chegou a entrar";
    case "emDia":
      return null;
  }
}
