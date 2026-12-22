/* O Painel da gestão: o que ele conta além dos quatro números do topo.

   Três leituras do que a vista já tem (`useGestao`), e nenhuma conta nova
   sobre os dados: o gráfico de rendas pede `rendasPorMes`, o "A completar"
   corta as linhas dos contratos, dos rascunhos e das casas pelos estados que
   as listas já escrevem, e a atividade recente ordena pela data o que já tem
   data — os pagamentos, as ocorrências, os contratos que começaram ou
   acabaram e os convites preenchidos. Caderno: `docs/cadernos/2026-10-12-painel.md`.

   Vive à parte do `gestao/dados.ts` por duas razões: é só do Painel, e o
   `dados.ts` já é a vista de todas as páginas; e assim o Painel cresce sem
   mexer no ficheiro que todas as outras obras tocam. As palavras são as das
   listas — os estados dos contratos, as fases dos rascunhos, as ocorrências
   como a ficha da casa as escreve —, para o Painel não dizer de outra maneira
   o que as páginas para onde leva dizem de uma. */

import type { Etiqueta } from "./quartos";
import { AVISO_DE_FIM_EM_DIAS, diaCurto, diasEntre } from "./quartos";
import {
  ESTADOS_DO_CONTRATO, caucaoPorAcertarDesde, chaveDoEstadoDoContrato, estadoDoContrato, fichaDoContrato,
  fichaDoRascunho, haQuantosDias, legendaDaFase, legendaDoEstadoDoContrato, nomesDosTitulares, ondeFica,
} from "./contratos";
import { NOMES_DOS_DADOS_LEGAIS, estadoDoCertificado, etiquetaDaOcorrencia, fichaDaCasa } from "./casas";
import {
  fichaDaOcorrencia, haQuantoChegou, linhasDeOcorrencias, ondeEQuem, pressaDaOcorrencia,
} from "./manutencao";
import type { LinhaDeCasa, LinhaDeContrato, LinhaDeRascunho, VistaDaGestao } from "./dados";
import { emAberto } from "../residente/ocorrencias";
import { chegouAVigorar, fimEfectivo, valorNoBanco } from "../dados/seed";
import { data, euros, nomeDoMes, nomeDoMesCurto } from "../lib/formato";
import { diasDoMesCalendario } from "../dados/contaDoMes";
import { fraseDaFalta } from "./mesesDeConsumos";
import { emFaltaNaGestora, emFrase, gestoraDaEntidade } from "../organizacao/gestora";
import { diaDaDividaDaSaida, dividaDaSaidaPorPagar } from "../contratos/caucao";
import { codigosPorMudar } from "./codigos";
import type { CodigoDaGestao } from "../codigos/loja";
import { esperaMaisDeUmDia, fichaDaConversa, haQuantoTempo, ondeDaConversa, quemDaConversa } from "./mensagens";
import type { Conversa } from "./mensagens";
import { alertasLegais } from "./alertasLegais";
import { etiquetaDoInteressado, fichaDoInteressado, resumoDaProcura, textoDoCanal } from "./interessados";
import type { LinhaDeInteressado, TarefasDosInteressados } from "./interessados";
import type { Canal } from "../interessados/modelo";
import { contagem, isoEmLisboa } from "../lib/formato";

/* --- O gráfico das rendas -------------------------------------------------------- */

/** Que meses o gráfico mostra. Seis por omissão: é o que cabe no telemóvel sem
 *  rotular de dois em dois, e é o tempo em que um atraso ainda se lembra.
 *  "ano" é o civil, de janeiro a dezembro: os meses que ainda não chegaram
 *  ficam só com a hachura do previsto, que é o que ela quer dizer em toda a
 *  app. */
export type PeriodoDasRendas = "seis" | "doze" | "ano";

export const PERIODOS_DAS_RENDAS: { id: PeriodoDasRendas; nome: string }[] = [
  { id: "seis", nome: "6 meses" },
  { id: "doze", nome: "12 meses" },
  { id: "ano", nome: "Ano" },
];

/** Os meses do período, "AAAA-MM", do mais antigo ao mais recente. `hoje` em
 *  "AAAA-MM-DD", o da vista. Os dois primeiros acabam no mês corrente. */
export function mesesDoPeriodo(periodo: PeriodoDasRendas, hoje: string): string[] {
  const ano = Number(hoje.slice(0, 4));
  const mes = Number(hoje.slice(5, 7));
  const doisDigitos = (n: number) => String(n).padStart(2, "0");
  if (periodo === "ano") return Array.from({ length: 12 }, (_, i) => `${ano}-${doisDigitos(i + 1)}`);
  const quantos = periodo === "seis" ? 6 : 12;
  return Array.from({ length: quantos }, (_, i) => {
    const d = new Date(ano, mes - 1 - (quantos - 1 - i), 1);
    return `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}`;
  });
}

/** O rótulo de um mês no eixo: "Out". */
export const rotuloDoMes = (anoMes: string) => nomeDoMesCurto(Number(anoMes.slice(5, 7)) - 1);

/** O topo da escala: quatro vezes o primeiro passo redondo (1; 1,5; 2; 2,5; 3;
 *  4; 5; 6 ou 8 vezes uma potência de dez) que deixa as quatro divisões da
 *  grelha acima de tudo o que se desenha. Nunca o maior valor: um eixo que se
 *  encolhe para as barras ficarem bonitas mente sobre elas (`Colunas`). Os
 *  passos são miúdos para a barra mais alta ficar perto do topo: com 1, 2 e 5,
 *  5 820 € pedia uma escala de 8 000 e as barras ficavam a dois terços. */
export function topoDaEscala(valores: readonly number[]): number {
  const maior = Math.max(0, ...valores);
  if (maior === 0) return 1;
  const passoBruto = maior / 4;
  const potencia = 10 ** Math.floor(Math.log10(passoBruto));
  const passo = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((m) => m * potencia).find((p) => p >= passoBruto)!;
  return passo * 4;
}

/** A frase por baixo do gráfico, com o mês corrente por extenso: é onde se lê
 *  o número exacto, e é a única coisa que o gráfico diz por palavras. */
export function fraseDoMes(rendas: { mes: string; previsto: number; cobrado: number }): string {
  const mes = nomeDoMes(rendas.mes).toLowerCase();
  if (rendas.previsto === 0) return `Em ${mes} não há rendas previstas.`;
  if (rendas.cobrado >= rendas.previsto) return `Em ${mes} está tudo cobrado: ${euros(rendas.cobrado)}.`;
  return `Em ${mes}, ${euros(rendas.cobrado)} cobrados de ${euros(rendas.previsto)} previstos. `
    + `Faltam ${euros(rendas.previsto - rendas.cobrado)}.`;
}

/* --- Uma linha do Painel ------------------------------------------------------- */

/** Uma linha do "A completar" ou da atividade: o mesmo desenho nas duas, para
 *  o olho ler as duas listas da mesma maneira.
 *    `titulo`   o que é, ou o que aconteceu;
 *    `apoio`    quem e onde, numa linha;
 *    `etiqueta` o estado, com a palavra das listas — um só;
 *    `valor`    um montante, quando o que aconteceu tem um;
 *    `quando`   a legenda de valor por baixo da etiqueta ou do montante:
 *               "há 12 dias", "faltam 19 dias", "ontem";
 *    `para`     a ficha onde isto se resolve. Todas levam a uma. */
export type LinhaDoPainel = {
  chave: string;
  icone: string;
  titulo: string;
  apoio: string;
  etiqueta?: Etiqueta;
  valor?: string;
  quando?: string;
  para: string;
};

/** A pessoa ou as pessoas de um contrato, como as listas as dizem: "Marta
 *  Silva", ou "Rita e Paulo Matos". */
const quem = (titulares: readonly { nome: string }[]) => nomesDosTitulares(titulares, true);

/** Quem paga um contrato: a firma da empresa arrendatária, num contrato com
 *  empresa ("Empresa arrendatária" quando ela já não está na loja), ou as
 *  pessoas que o assinam. A dívida, a caução e as rendas de um contrato com
 *  empresa são dela (caderno da empresa arrendatária, decisão 7). */
const quemPaga = (l: Pick<LinhaDeContrato, "titulares" | "empresa">) =>
  l.empresa === undefined ? quem(l.titulares) : l.empresa?.firma ?? "Empresa arrendatária";

/* --- A completar --------------------------------------------------------------- */

/** O que espera pela gestão, da pressa maior para a menor. Só o que é da
 *  gestão fazer, e não o que espera por outra pessoa: um rascunho à espera dos
 *  dados de quem vai entrar, ou das assinaturas, não está aqui, e um à espera
 *  de que se gere ou se envie está.
 *
 *  A ordem é a da pressa, e dentro de cada uma a do atraso:
 *    1. **um problema urgente** em aberto — os outros contam-se no indicador da
 *       Manutenção, e listados aqui afogavam o resto;
 *    1-A. **as mensagens por responder há mais de um dia**, numa linha só, com
 *       quantas são e a mais antiga (caderno da caixa de entrada, pergunta 5):
 *       uma pessoa à espera há um dia é a coisa seguinte que só a gestão
 *       resolve, e responder leva um minuto. Uma linha por conversa enchia as
 *       cinco à vista numa organização grande, pela razão da primeira pressa;
 *    2. **renda em atraso**, do atraso mais antigo para o mais recente;
 *    2-A. **os códigos por mudar depois de uma saída**: as portas e o cacifo do
 *       quarto que quem saiu ainda sabe, dos últimos trinta dias
 *       (`codigosPorMudar`), só a quem gere os códigos;
 *    3. **caução por devolver**, da mais antiga, contada da saída;
 *    4. **um contrato a terminar com a cessação registada**, do que acaba
 *       primeiro, dentro do aviso. O que acaba sem cessação nem renovação é o
 *       alerta "Decidir a renovação", na secção dos alertas legais
 *       (`linhasDosAlertasLegais`), desde 28 de outubro de 2026;
 *    5. **um contrato em preparação** que espera pela gestão;
 *    5-A. **os meses de consumos por completar** há mais de
 *       `DIAS_PARA_COMPLETAR_UM_MES`, um por casa;
 *    6. **o certificado energético** caducado, e a seguir o que caduca dentro
 *       do aviso (noventa dias, `AVISO_DO_CERTIFICADO_EM_DIAS`);
 *    7. **os dados da entidade gestora em falta**, nas Definições: o
 *       regulamento de todas as casas escreve-os, e enquanto faltarem nenhum
 *       contrato segue para assinatura;
 *    8. **os dados legais em falta** de uma casa, sem os quais não se gera um
 *       contrato dela.
 *  Os contratos por comunicar às Finanças, que aqui estavam depois dos
 *  certificados caducados, passaram também aos alertas legais, com o prazo da
 *  lei ("Comunicar o contrato à AT").
 *  Cada linha leva à ficha onde se resolve. */
/** Quanto tempo um mês de consumos espera pelas facturas antes de ir para o "A
 *  completar": 75 dias depois de acabar, que chega para a água bimestral
 *  (decisão 7 do caderno das contas do excedente). */
export const DIAS_PARA_COMPLETAR_UM_MES = 75;

export function tarefasDoPainel(
  vista: Pick<
    VistaDaGestao, "hoje" | "contratos" | "rascunhos" | "linhasDasCasas" | "ocorrencias" | "inquilinos" | "entidadeGestora"
    | "consumosDaCasa"
  >,
  /** Os códigos de acesso da organização, sem valores (`useCodigosDaGestao`);
   *  vazios para quem não os gere. */
  codigos: readonly CodigoDaGestao[] = [],
  /** As conversas da caixa de entrada e o instante a que se contam
   *  (`useConversasDaGestao`). */
  caixa: { conversas: readonly Conversa[]; agora: string } = { conversas: [], agora: "" },
  /** As tarefas dos interessados e o instante a que se contam
   *  (`useInteressadosDaGestao`); sem elas, as linhas deles não aparecem. */
  interessados?: { tarefas: TarefasDosInteressados; agora: Date; recusas?: number },
): LinhaDoPainel[] {
  const { hoje } = vista;
  const porEstado = (estado: ReturnType<typeof chaveDoEstadoDoContrato>) =>
    vista.contratos.filter((l) => chaveDoEstadoDoContrato(l) === estado);
  /* `deQuemPaga`: a linha é de dinheiro (um atraso, uma caução), e num contrato
     com empresa diz a firma, que é a quem se cobra e se devolve. */
  const doContrato = (l: LinhaDeContrato, icone: string, apoio: string, deQuemPaga = false): LinhaDoPainel => ({
    chave: `${chaveDoEstadoDoContrato(l)}-${l.contrato.id}`,
    icone,
    titulo: deQuemPaga ? quemPaga(l) : quem(l.titulares),
    apoio,
    etiqueta: estadoDoContrato(l),
    quando: legendaDoEstadoDoContrato(l, hoje) ?? undefined,
    para: fichaDoContrato(l.contrato.id),
  });

  const urgentes = linhasDeOcorrencias(vista)
    .filter(({ ocorrencia: o }) => o.tipo === "problema" && o.urgencia === "urgente" && emAberto(o))
    .map((l): LinhaDoPainel => ({
      chave: `urgente-${l.ocorrencia.id}`,
      icone: "wrench",
      titulo: l.ocorrencia.assunto,
      /* Sem a pressa: a etiqueta já diz "Urgente". */
      apoio: ondeEQuem(l, false),
      etiqueta: { nome: pressaDaOcorrencia(l.ocorrencia), classe: "o-badge o-badge--danger" },
      quando: haQuantoChegou(l.ocorrencia, hoje),
      para: fichaDaOcorrencia(l.ocorrencia.id),
    }));

  /* As conversas à espera há mais de um dia, já pela espera (`pelaEspera`): a
     primeira é a mais antiga. Com uma, a linha leva à ficha dela; com várias, à
     lista no estado "Por responder". */
  const aEsperar = caixa.conversas.filter((c) => esperaMaisDeUmDia(c, caixa.agora));
  const maisAntiga = aEsperar[0];
  const mensagens: LinhaDoPainel[] = !maisAntiga ? [] : [{
    chave: "mensagens",
    icone: "chat",
    titulo: aEsperar.length === 1 ? "Mensagem por responder" : "Mensagens por responder",
    apoio: aEsperar.length === 1
      ? `${quemDaConversa(maisAntiga)} · ${ondeDaConversa(maisAntiga)}`
      : `${aEsperar.length} conversas à espera há mais de um dia · a mais antiga ${haQuantoTempo(maisAntiga.esperaDesde!, caixa.agora)}: `
        + `${quemDaConversa(maisAntiga)}, ${maisAntiga.casa.nome}`,
    etiqueta: { nome: "Por responder", classe: "o-badge o-badge--warning" },
    quando: haQuantoTempo(maisAntiga.esperaDesde!, caixa.agora),
    para: aEsperar.length === 1 ? fichaDaConversa(maisAntiga.chave) : "/mensagens?estado=porResponder",
  }];

  /* O que está por pagar: as mensalidades em dívida e o que a liquidação da
     caução deixou fora das rendas (`dividaDaSaidaPorPagar`), que também põe o
     contrato em atraso. As mensalidades pelo que entra no banco
     (`valorNoBanco`): o retido na fonte pela empresa nunca é dívida. */
  const porPagar = (l: LinhaDeContrato) =>
    (l.emDivida.reduce((s, p) => s + Math.round(valorNoBanco(p) * 100), 0)
      + Math.round(dividaDaSaidaPorPagar(l.contrato) * 100)) / 100;
  /* Há quantos dias, contando também a dívida da saída, desde o dia em que
     nasceu. */
  const diasEmAtraso = (l: LinhaDeContrato) => {
    const desde = diaDaDividaDaSaida(l.contrato);
    return Math.max(l.diasDeAtraso, desde ? diasEntre(desde, hoje) : 0);
  };
  const atrasos = porEstado("atraso")
    .sort((a, b) => diasEmAtraso(b) - diasEmAtraso(a))
    .map((l) => doContrato(l, "euro", [ondeFica(l), `${euros(porPagar(l))} por pagar`].join(" · "), true));

  const nomeDaCasa = (id: string) => vista.linhasDasCasas.find((l) => l.casa.id === id)?.casa.nome ?? "";
  const titularesDe = (id: string) => vista.contratos.find((l) => l.contrato.id === id)?.titulares ?? [];
  const porMudar = codigosPorMudar(vista.contratos, vista.contratos.map((l) => l.contrato), codigos, hoje)
    .map((m): LinhaDoPainel => {
      /* Só quem saiu de facto: num contrato de dois em que um fica, o outro. */
      const pessoas = (x: (typeof m.saidas)[number], ids: readonly string[]) =>
        titularesDe(x.contrato.id).filter((t) => ids.includes(t.id));
      const quemSaiu = m.saidas.filter((x) => !x.mudouDeQuarto).flatMap((x) => pessoas(x, x.sairam));
      const quemMudou = m.saidas.filter((x) => x.mudouDeQuarto).flatMap((x) => pessoas(x, x.contrato.titulares));
      const sairam = quemSaiu.length > 0 ? [quem(quemSaiu)] : [];
      const mudaram = quemMudou.length > 0 ? [quem(quemMudou)] : [];
      return {
        chave: `codigos-${m.casaId}`,
        icone: "key",
        titulo: nomeDaCasa(m.casaId),
        apoio: [
          `Mudar ${emFrase(m.codigos.map((c) => c.nome))}`,
          sairam.length > 0 ? `${quemSaiu.length > 1 ? "saíram" : "saiu"} ${sairam[0]}` : null,
          mudaram.length > 0 ? `${mudaram[0]} ${quemMudou.length > 1 ? "mudaram" : "mudou"} de quarto` : null,
        ].filter(Boolean).join(" · "),
        etiqueta: { nome: "Por mudar", classe: "o-badge o-badge--warning" },
        quando: `desde ${diaCurto(m.desde, hoje)}`,
        para: fichaDaCasa(m.casaId),
      };
    });

  const caucoes = porEstado("caucao")
    .sort((a, b) => caucaoPorAcertarDesde(a.contrato, hoje).localeCompare(caucaoPorAcertarDesde(b.contrato, hoje)))
    .map((l) => doContrato(l, "safe", [ondeFica(l), `${euros(l.contrato.caucao)} de caução`].join(" · "), true));

  /* Só os que têm a cessação registada: os que acabam sem ela nem renovação
     são o alerta "Decidir a renovação" (`linhasDosAlertasLegais`). A legenda já
     diz como acaba e o dia da saída (`legendaDoEstadoDoContrato`), e o apoio
     fica só com o sítio.
     E só os que acabam dentro de AVISO_DE_FIM_EM_DIAS: um contrato com a
     cessação registada está "A terminar" na lista desde o registo, mas uma
     denúncia de casa inteira a 120 dias, ou uma caducidade registada com um
     ano de avanço, ainda não espera pela gestão. */
  const aTerminar = porEstado("aTerminar")
    .filter((l) => l.contrato.cessacao && l.diasAteAoFim <= AVISO_DE_FIM_EM_DIAS)
    .sort((a, b) => a.diasAteAoFim - b.diasAteAoFim)
    .map((l) => doContrato(l, "contract", ondeFica(l)));

  const rascunhos = vista.rascunhos
    .filter(esperaPelaGestao)
    .map((r): LinhaDoPainel => ({
      chave: `rascunho-${r.rascunho.id}`,
      icone: "contract",
      titulo: ondeFica(r),
      apoio: r.titulares.length > 0 ? `Contrato de ${quem(r.titulares)}` : "Contrato sem titulares",
      etiqueta: ESTADOS_DO_CONTRATO.emPreparacao,
      quando: legendaDaFase(r),
      para: fichaDoRascunho(r.rascunho.id),
    }));

  /* Os meses de consumos que acabaram há mais de DIAS_PARA_COMPLETAR_UM_MES e
     ainda esperam por uma factura (caderno das contas do excedente, decisões 6 e
     7): o excedente deles não se cobra até fecharem. Uma linha por casa, a do
     mês mais antigo, que leva ao acerto dele na Utilização. */
  const porCompletar = vista.linhasDasCasas
    .map((l) => ({
      casa: l.casa,
      meses: (vista.consumosDaCasa(l.casa.id)?.meses ?? [])
        .filter((m) => m.estado === "provisorio" && m.acabou
          && diasEntre(diasDoMesCalendario(m.mes).fim, hoje) > DIAS_PARA_COMPLETAR_UM_MES)
        .sort((a, b) => a.mes.localeCompare(b.mes)),
    }))
    .filter((c) => c.meses.length > 0)
    .map(({ casa, meses }): LinhaDoPainel => ({
      chave: `consumos-${casa.id}`,
      icone: "droplet",
      titulo: casa.nome,
      apoio: meses.length === 1
        ? `${nomeDoMes(meses[0].mes)} de ${meses[0].mes.slice(0, 4)}: ${fraseDaFalta(meses[0].falta, data).replace(/^./, (c) => c.toLowerCase())}`
        : `${meses.length} meses de consumos à espera de facturas, desde ${nomeDoMes(meses[0].mes).toLowerCase()} de ${meses[0].mes.slice(0, 4)}`,
      etiqueta: { nome: "Por completar", classe: "o-badge o-badge--warning" },
      quando: haQuantosDias(diasEntre(diasDoMesCalendario(meses[0].mes).fim, hoje)),
      para: `/utilizacao?casa=${encodeURIComponent(casa.id)}&separador=consumos&acerto=${meses[0].mes}`,
    }));

  const certificados = vista.linhasDasCasas
    .map((l) => ({ linha: l, estado: estadoDoCertificado(l) }))
    .filter((c) => c.estado === "caducado" || c.estado === "aCaducar")
    .sort((a, b) => (a.linha.diasAteCaducar ?? 0) - (b.linha.diasAteCaducar ?? 0))
    .map(({ linha, estado }): LinhaDoPainel => ({
      chave: `certificado-${linha.casa.id}`,
      icone: "zap",
      titulo: linha.casa.nome,
      apoio: estado === "caducado" ? "Renovar o certificado energético" : "O certificado energético está a caducar",
      etiqueta: estado === "caducado"
        ? { nome: "Caducado", classe: "o-badge o-badge--danger" }
        : { nome: "A caducar", classe: "o-badge o-badge--warning" },
      quando: linha.diasAteCaducar === null ? undefined
        : linha.diasAteCaducar < 0 ? haQuantosDias(-linha.diasAteCaducar)
          : faltam(linha.diasAteCaducar),
      para: fichaDaCasa(linha.casa.id),
    }));
  const caducados = certificados.filter((c) => c.etiqueta?.nome === "Caducado");
  const aCaducar = certificados.filter((c) => c.etiqueta?.nome !== "Caducado");

  const faltaNaGestora = emFaltaNaGestora(gestoraDaEntidade(vista.entidadeGestora));
  const gestora: LinhaDoPainel[] = faltaNaGestora.length === 0 ? [] : [{
    chave: "gestora",
    icone: "building",
    titulo: "A entidade gestora",
    apoio: `Falta ${emFrase(faltaNaGestora)}`,
    etiqueta: { nome: "Por preencher", classe: "o-badge o-badge--warning" },
    para: "/definicoes#gestora",
  }];

  const legais = vista.linhasDasCasas
    .filter((l) => l.dadosLegaisEmFalta.length > 0)
    .map((l): LinhaDoPainel => ({
      chave: `legais-${l.casa.id}`,
      icone: "fileText",
      titulo: l.casa.nome,
      apoio: `Falta ${listaDosDadosEmFalta(l)}`,
      etiqueta: { nome: "Por preencher", classe: "o-badge o-badge--warning" },
      para: fichaDaCasa(l.casa.id),
    }));

  const dosInteressados = interessados
    ? linhasDosInteressadosNoPainel(interessados.tarefas, hoje, interessados.agora, vista.linhasDasCasas)
    : { porContactar: [], aAvisar: [], visitas: [], quartosLivres: [] };
  const recusas = linhaDasRecusas(interessados?.recusas ?? 0);

  return [
    ...urgentes, ...mensagens, ...dosInteressados.porContactar, ...atrasos, ...porMudar, ...caucoes, ...aTerminar,
    ...dosInteressados.aAvisar, ...dosInteressados.visitas, ...rascunhos, ...dosInteressados.quartosLivres,
    ...recusas, ...porCompletar, ...caducados, ...aCaducar, ...gestora, ...legais,
  ];
}

/* --- Os interessados --------------------------------------------------------------- */

/** As quatro linhas dos interessados no "A completar" (caderno
 *  `docs/cadernos/2026-11-18-interessados.md`, decisão 24), cada uma só quando há
 *  alguma coisa, e agregadas como a das mensagens: com um, a linha leva à ficha
 *  dele; com vários, à lista. Entram na pressa ao lado das outras:
 *    1-B. **os interessados por contactar**, em Novo há mais de um dia, logo a
 *       seguir às mensagens: é outra pessoa à espera de uma resposta, e quem
 *       pede um quarto e não ouve nada em dois dias foi procurar outro;
 *    4-A. **os interessados a avisar de um quarto ocupado** (também uma proposta
 *       cujo "resposta até" passou), depois dos contratos a terminar;
 *    4-B. **as visitas por registar**, a seguir: a visita já passou, e o que se
 *       viu nela esquece-se;
 *    5-B. **os quartos livres com interessados**, depois dos contratos em
 *       preparação: um quarto vago, ou a ficar livre nos próximos 60 dias, sem
 *       contrato a caminho, que serve alguém que já pediu.
 *  As listas vêm de `tarefasDosInteressados`, já pela ordem: o primeiro de cada
 *  uma é o que espera há mais tempo. */
export function linhasDosInteressadosNoPainel(
  tarefas: TarefasDosInteressados,
  hoje: string,
  agora: Date,
  /** As casas da organização, para dizer onde é uma visita. */
  casas: readonly { casa: { id: string; nome: string } }[] = [],
): { porContactar: LinhaDoPainel[]; aAvisar: LinhaDoPainel[]; visitas: LinhaDoPainel[]; quartosLivres: LinhaDoPainel[] } {
  /* As horas lêem-se como em Lisboa, que é o dia da base, e não o do aparelho;
     um dia sem hora fica como está. */
  const agoraLocal = isoEmLisboa(agora);
  const local = (instante: string) => (instante.length === 10 ? instante : isoEmLisboa(new Date(instante)));
  const nome = (l: LinhaDeInteressado) => l.interessado.nome;

  const porContactar: LinhaDoPainel[] = [];
  const primeiro = tarefas.porContactar[0];
  if (primeiro) {
    const n = tarefas.porContactar.length;
    const ha = haQuantoTempo(local(primeiro.esperaDesde ?? primeiro.interessado.criadoEm), agoraLocal);
    porContactar.push({
      chave: "interessados-por-contactar",
      icone: "userPlus",
      titulo: n === 1 ? "Interessado por contactar" : "Interessados por contactar",
      apoio: n === 1
        ? `${nome(primeiro)} · ${textoDoCanal(primeiro)}`
        : `${n} interessados à espera há mais de um dia · o mais antigo ${ha}: ${nome(primeiro)}`,
      etiqueta: etiquetaDoInteressado("novo"),
      quando: ha,
      para: n === 1 ? fichaDoInteressado(primeiro.interessado.id) : "/interessados?estado=novo",
    });
  }

  const aAvisar: LinhaDoPainel[] = [];
  const avisar = tarefas.aAvisar[0];
  if (avisar) {
    const n = tarefas.aAvisar.length;
    aAvisar.push({
      chave: "interessados-a-avisar",
      icone: "megaphone",
      titulo: n === 1 ? "Interessado a avisar de um quarto ocupado" : "Interessados a avisar de um quarto ocupado",
      apoio: n === 1
        ? `${nome(avisar)} · ${porqueAvisar(avisar)}`
        : `${n} interessados · o primeiro: ${nome(avisar)}, ${porqueAvisar(avisar).replace(/^./, (c) => c.toLowerCase())}`,
      etiqueta: { nome: "Por avisar", classe: "o-badge o-badge--warning" },
      quando: avisar.quartosOcupados[0]
        ? `desde ${diaCurto(local(avisar.quartosOcupados[0].desde).slice(0, 10), hoje)}`
        : avisar.interessado.respostaAte ? `desde ${diaCurto(avisar.interessado.respostaAte, hoje)}` : undefined,
      /* Sem filtro, a lista põe à cabeça os que há a avisar (`ordemDaLista`). */
      para: n === 1 ? fichaDoInteressado(avisar.interessado.id) : "/interessados",
    });
  }

  const visitas: LinhaDoPainel[] = [];
  const visita = tarefas.visitasPorRegistar[0];
  if (visita) {
    const n = tarefas.visitasPorRegistar.length;
    const quando = visita.interessado.visitaEm ? local(visita.interessado.visitaEm) : undefined;
    const casa = casas.find((c) => c.casa.id === visita.interessado.visitaCasaId)?.casa.nome;
    visitas.push({
      chave: "interessados-visitas",
      icone: "calendarCheck",
      titulo: n === 1 ? "Visita por registar" : "Visitas por registar",
      apoio: n === 1
        ? [nome(visita), casa, quando ? `a ${data(quando.slice(0, 10))}, às ${quando.slice(11, 16)}` : null]
          .filter(Boolean).join(" · ")
        : `${n} visitas que já passaram sem o que se passou nelas · a primeira: ${nome(visita)}`,
      etiqueta: { nome: "Por registar", classe: "o-badge o-badge--warning" },
      quando: quando ? quandoFoi(quando.slice(0, 10), hoje) : undefined,
      para: n === 1 ? fichaDoInteressado(visita.interessado.id) : "/interessados?estado=visita",
    });
  }

  const quartosLivres: LinhaDoPainel[] = [];
  const livre = tarefas.quartosLivres[0];
  if (livre) {
    const n = tarefas.quartosLivres.length;
    const servidos = (k: number) => `serve ${k === 1 ? "1 interessado" : `${k} interessados`}`;
    const quandoLivre = (dia: string) => (dia <= hoje ? "livre" : `livre a ${diaCurto(dia, hoje)}`);
    quartosLivres.push({
      chave: "interessados-quartos-livres",
      icone: "bed",
      titulo: n === 1 ? "Quarto livre com interessados" : "Quartos livres com interessados",
      apoio: n === 1
        ? `${nomeDaUnidade(livre.unidade)} · ${servidos(livre.interessados)}`
        : `${n} quartos livres ou a ficar livres que servem quem já pediu · o primeiro: ${nomeDaUnidade(livre.unidade)}`,
      etiqueta: { nome: "Com interessados", classe: "o-badge o-badge--info" },
      quando: quandoLivre(livre.livreEm),
      /* A ficha da unidade não tem endereço (é uma folha dos Quartos e da ficha
         da casa): com um quarto, leva à lista dos interessados que ele serve;
         com vários, à lista filtrada pelas casas desses quartos. */
      para: n === 1
        ? interessadosDaUnidade(livre.unidade.unidade.id)
        : interessadosDasCasas(tarefas.quartosLivres.map((q) => q.unidade.casa.id)),
    });
  }

  return { porContactar, aAvisar, visitas, quartosLivres };
}

/** A lista dos interessados filtrada por casas (o filtro "casa" da página, que
 *  deixa passar quem as escolheu e quem quer qualquer uma). */
export function interessadosDasCasas(casaIds: readonly string[]): string {
  const ids = [...new Set(casaIds)];
  return ids.length === 0 ? "/interessados" : `/interessados?casa=${ids.map(encodeURIComponent).join(",")}`;
}

/** A lista dos interessados que uma unidade serve (o filtro "unidade" da
 *  página, pela regra de `interessadosQueServem`). */
export function interessadosDaUnidade(unidadeId: string): string {
  return `/interessados?unidade=${encodeURIComponent(unidadeId)}`;
}

/** A linha das entradas do formulário recusadas nas últimas 24 horas (decisão 9):
 *  o campo escondido, o tempo mínimo e os limites da base. Quem esgota os limites
 *  tapa a ligação durante uma hora, e por isso a linha leva às Definições, onde
 *  está "Fazer uma ligação nova". */
export function linhaDasRecusas(recusas: number): LinhaDoPainel[] {
  if (recusas <= 0) return [];
  return [{
    chave: "interessados-recusas",
    icone: "shield",
    titulo: "Pedidos recusados pelo formulário",
    apoio: `${contagem(recusas, "pedido recusado", "pedidos recusados")} nas últimas 24 horas · se forem muitos, faça uma ligação nova`,
    etiqueta: { nome: "A ver", classe: "o-badge o-badge--warning" },
    para: "/definicoes#formulario-de-interesse",
  }];
}

/** "Quarto 3 · Barreiro T4", ou só a casa numa casa arrendada inteira. */
const nomeDaUnidade = (u: { unidade: { tipo: string; nome: string }; casa: { nome: string } }) =>
  u.unidade.tipo === "casa" ? u.casa.nome : `${u.unidade.nome} · ${u.casa.nome}`;

/** Porque é que um interessado é para avisar: o quarto que ficou ocupado, ou a
 *  proposta cujo prazo passou. */
function porqueAvisar(l: LinhaDeInteressado): string {
  const ocupado = l.quartosOcupados[0];
  if (ocupado) {
    return `${nomeDaUnidade(ocupado.unidade)} ${ocupado.unidade.unidade.tipo === "casa" ? "ficou ocupada" : "ficou ocupado"}`;
  }
  return l.interessado.respostaAte
    ? `A resposta à proposta era até ${data(l.interessado.respostaAte)}`
    : "A resposta à proposta passou do prazo";
}

/** Por onde chegou, a seguir a "Chegou um interessado": "pelo Idealista". */
const POR_ONDE: Record<Canal, string> = {
  idealista: "pelo Idealista",
  olx: "pelo OLX",
  uniplaces: "pela Uniplaces",
  spotahome: "pela Spotahome",
  facebook: "pelo Facebook",
  instagram: "pelo Instagram",
  whatsapp: "pelo WhatsApp",
  telefone: "por telefone",
  recomendacao: "por recomendação",
  site: "pelo site",
  outro: "",
};

/** "pelo Idealista", ou, sem canal que se diga, pelo formulário: o nome da ligação
 *  ("Ligação geral") lia-se mal na frase e não diz nada a mais a quem gere. */
function porOnde(l: LinhaDeInteressado): string {
  const canal = l.ligacao?.canal ?? l.interessado.canal;
  if (POR_ONDE[canal]) return POR_ONDE[canal];
  return l.ligacao ? "pelo formulário" : "";
}

/** As horas do sino: os interessados novos que chegaram há menos disto. */
export const HORAS_DO_SINO = 48;

/** Os interessados do sino da gestão (decisão 24): os que chegaram nas últimas
 *  `HORAS_DO_SINO` horas e ainda estão em Novo, do mais recente para trás. Um
 *  interessado já contactado sai: o sino diz o que espera pela gestão. */
export function interessadosDoSino(linhas: readonly LinhaDeInteressado[], agora: Date): LinhaDeInteressado[] {
  const limite = agora.getTime() - HORAS_DO_SINO * 3_600_000;
  return linhas
    .filter((l) => l.estado === "novo" && Date.parse(l.interessado.criadoEm) >= limite)
    .sort((a, b) => Date.parse(b.interessado.criadoEm) - Date.parse(a.interessado.criadoEm));
}

/** A legenda de um interessado no sino: por onde chegou e há quanto tempo. */
export const legendaNoSino = (l: LinhaDeInteressado, agora: Date) =>
  `${textoDoCanal(l)} · ${haQuantoTempo(isoEmLisboa(new Date(l.interessado.criadoEm)), isoEmLisboa(agora))}`;

/* --- Os alertas legais ------------------------------------------------------------ */

/** Os alertas legais como linhas do Painel, à cabeça do que há para fazer
 *  (caderno `docs/cadernos/2026-10-28-alertas-legais.md`, decisão 5): a renovação
 *  por decidir, o contrato expirado sem decisão e as comunicações à AT, pela
 *  ordem do prazo (`alertasLegais`). O título é quem assina, como nas outras
 *  linhas; o apoio, o alerta e o sítio; a legenda, o prazo em dias. Cada uma leva
 *  à ficha do contrato, que é onde o alerta tem as acções. */
export function linhasDosAlertasLegais(vista: Pick<VistaDaGestao, "contratos">): LinhaDoPainel[] {
  return alertasLegais(vista).map((a): LinhaDoPainel => ({
    chave: `alerta-${a.chave}`,
    icone: a.icone,
    titulo: a.quem,
    apoio: a.apoio,
    etiqueta: a.etiqueta,
    quando: a.quando,
    para: fichaDoContrato(a.contratoId),
  }));
}

/** Um contrato em preparação cujo passo seguinte é da gestão: sem titulares
 *  (escrevê-los), pronto a gerar ou pronto a enviar. À espera dos dados ou das
 *  assinaturas, quem tem de fazer alguma coisa é outra pessoa. */
const esperaPelaGestao = (r: Pick<LinhaDeRascunho, "fase">) =>
  r.fase === "emPreparacao" || r.fase === "prontoAGerar" || r.fase === "prontoAEnviar";

/** "a identificação predial e o certificado energético". */
function listaDosDadosEmFalta(linha: Pick<LinhaDeCasa, "dadosLegaisEmFalta">): string {
  const nomes = linha.dadosLegaisEmFalta.map((d) => NOMES_DOS_DADOS_LEGAIS[d]);
  return nomes.length === 1 ? nomes[0] : `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`;
}

/* --- A atividade recente ------------------------------------------------------- */

/** Até quantos dias para trás a atividade vai buscar. Um mês chega para ver
 *  as rendas do mês a entrar e o que se passou desde a última visita; o
 *  histórico de cada coisa está na ficha dela. */
export const DIAS_DA_ATIVIDADE = 30;

/** O que aconteceu nos últimos `DIAS_DA_ATIVIDADE` dias, do mais recente para
 *  trás. Só o que tem data no modelo, e por isso só o que aconteceu de facto:
 *    - **uma renda paga**, pelo dia em que entrou, com o mês a que diz
 *      respeito — "Renda de setembro paga" a 2 de outubro diz que veio tarde;
 *    - **uma ocorrência** que chegou, problema ou sugestão, com o estado de
 *      hoje; de uma anónima não se diz quem, nem o quarto;
 *    - **um contrato que começou**, ou uma renovação que começou;
 *    - **um contrato que acabou**, pelo dia em que acabou de facto — o da
 *      cessação, quando a há —, menos o que foi renovado, que não é uma
 *      saída: a pessoa continua lá. Um contrato revogado antes de começar não
 *      começou nem acabou, e não entra;
 *    - **os dados de um convite**, quando o futuro inquilino os preencheu;
 *    - **um interessado que chegou**, por onde e para que casa, com o estado de
 *      hoje (caderno dos interessados, decisão 24).
 *  As reservas não entram: têm o dia em que se usam, e não o dia em que se
 *  marcaram. As mensagens também não, desde que a gestão as lê (a caixa de
 *  entrada, a 27 de outubro de 2026): cada uma seria uma linha, e uma conversa
 *  animada enchia os trinta dias; o que espera pela gestão já está no "A
 *  completar", no subtítulo das Mensagens e no sino. */
export function atividadeRecente(
  vista: Pick<VistaDaGestao, "hoje" | "contratos" | "rascunhos" | "ocorrencias" | "inquilinos" | "linhasDasCasas">,
  /** Os interessados (`useInteressadosDaGestao`): cada um que chegou é uma linha,
   *  "Chegou um interessado pelo Idealista, Barreiro T4". */
  interessados: readonly LinhaDeInteressado[] = [],
): LinhaDoPainel[] {
  const { hoje } = vista;
  const dentro = (dia: string) => {
    const dias = diasEntre(dia, hoje);
    return dias >= 0 && dias <= DIAS_DA_ATIVIDADE;
  };
  const eventos: (LinhaDoPainel & { em: string; ordem: number })[] = [];

  for (const l of vista.contratos) {
    const vigorou = chegouAVigorar(l.contrato);
    const fim = fimEfectivo(l.contrato);
    for (const p of l.pagamentos) {
      if (!p.data || !dentro(p.data)) continue;
      eventos.push({
        chave: `pagamento-${p.id}`,
        em: p.data,
        ordem: 0,
        icone: "euro",
        titulo: `Renda de ${nomeDoMes(p.mes).toLowerCase()} paga`,
        /* Num contrato com empresa, quem pagou foi ela; e o valor é o que
           entrou no banco, sem o retido na fonte. */
        apoio: [quemPaga(l), ondeFica(l)].join(" · "),
        valor: euros(valorNoBanco(p)),
        quando: quandoFoi(p.data, hoje),
        para: fichaDoContrato(l.contrato.id),
      });
    }
    if (vigorou && dentro(l.contrato.inicio)) {
      eventos.push({
        chave: `inicio-${l.contrato.id}`,
        em: l.contrato.inicio,
        ordem: 1,
        icone: "key",
        titulo: l.renova ? "Começou a renovação" : "Começou o contrato",
        apoio: [quem(l.titulares), ondeFica(l)].join(" · "),
        quando: quandoFoi(l.contrato.inicio, hoje),
        para: fichaDoContrato(l.contrato.id),
      });
    }
    /* O fim é o último dia em que lá se mora: a saída só aconteceu depois
       dele, e um contrato que acaba hoje ainda não acabou. */
    if (vigorou && !l.renovadoPor && fim < hoje && dentro(fim)) {
      eventos.push({
        chave: `fim-${l.contrato.id}`,
        em: fim,
        ordem: 2,
        icone: "door",
        titulo: "Acabou o contrato",
        apoio: [quem(l.titulares), ondeFica(l)].join(" · "),
        etiqueta: estadoDoContrato(l),
        quando: quandoFoi(fim, hoje),
        para: fichaDoContrato(l.contrato.id),
      });
    }
  }

  for (const l of linhasDeOcorrencias(vista)) {
    const o = l.ocorrencia;
    const dia = o.criada.slice(0, 10);
    if (!dentro(dia)) continue;
    eventos.push({
      chave: `ocorrencia-${o.id}`,
      em: o.criada,
      ordem: 3,
      icone: o.tipo === "problema" ? "wrench" : "sparkles",
      titulo: o.assunto,
      apoio: ondeEQuem(l),
      etiqueta: etiquetaDaOcorrencia(o),
      quando: quandoFoi(dia, hoje),
      para: fichaDaOcorrencia(o.id),
    });
  }

  for (const r of vista.rascunhos) {
    r.rascunho.convites.forEach((c, i) => {
      if (!c.preenchidoEm || !dentro(c.preenchidoEm.slice(0, 10))) return;
      eventos.push({
        chave: `convite-${r.rascunho.id}-${i}`,
        em: c.preenchidoEm,
        ordem: 4,
        icone: "userPlus",
        titulo: "Dados do contrato preenchidos",
        apoio: [r.titulares[i]?.nome ?? c.nome, ondeFica(r)].join(" · "),
        etiqueta: ESTADOS_DO_CONTRATO.emPreparacao,
        quando: quandoFoi(c.preenchidoEm.slice(0, 10), hoje),
        para: fichaDoRascunho(r.rascunho.id),
      });
    });
  }

  /* Os interessados que chegaram, pelo instante em que entraram, na hora de
     Lisboa (a base guarda-o com fuso). A casa é a da ligação por onde vieram,
     ou a única que escolheram; com várias, ou qualquer uma, não se diz. */
  for (const l of interessados) {
    const i = l.interessado;
    const em = isoEmLisboa(new Date(i.criadoEm));
    const dia = em.slice(0, 10);
    if (!dentro(dia)) continue;
    const casaId = l.ligacao?.casaId ?? (i.casas.length === 1 ? i.casas[0] : undefined);
    const casa = casaId ? vista.linhasDasCasas.find((c) => c.casa.id === casaId)?.casa.nome : undefined;
    const por = porOnde(l);
    eventos.push({
      chave: `interessado-${i.id}`,
      em,
      ordem: 5,
      icone: "userPlus",
      titulo: ["Chegou um interessado", por].filter(Boolean).join(" ") + (casa ? `, ${casa}` : ""),
      apoio: [i.nome, resumoDaProcura(i)].join(" · "),
      etiqueta: etiquetaDoInteressado(l.estado),
      quando: quandoFoi(dia, hoje),
      para: fichaDoInteressado(i.id),
    });
  }

  /* Do mais recente para trás. Num mesmo dia, o que tem hora vai pela hora e
     o que só tem dia fica antes dele, pela ordem dos tipos: um dia sem hora
     ordena como a meia-noite, e no mesmo instante decide a `ordem`. */
  return eventos
    .sort((a, b) => b.em.localeCompare(a.em) || a.ordem - b.ordem)
    .map(({ em: _em, ordem: _ordem, ...linha }) => linha);
}

/* --- As palavras ----------------------------------------------------------------- */

/** "hoje", "ontem", "11 Out", ou "11 Out 2025" quando não é deste ano. */
export function quandoFoi(dia: string, hoje: string): string {
  const dias = diasEntre(dia, hoje);
  if (dias === 0) return "hoje";
  if (dias === 1) return "ontem";
  return diaCurto(dia, hoje);
}

const faltam = (dias: number) => (dias === 0 ? "caduca hoje" : dias === 1 ? "falta 1 dia" : `faltam ${dias} dias`);
