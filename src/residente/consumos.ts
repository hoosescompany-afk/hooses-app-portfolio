import { chegouAVigorar, fimEfectivo, temProvisaoDeConsumos } from "../dados/seed";
import type { Contrato, Fatura } from "../dados/seed";
import { diasDoMesCalendario } from "../dados/contaDoMes";
import type { DiasEmFalta } from "../dados/contaDoMes";
import type { DadosDosMeses, EstadoDoMes, Lancamento, MesDaCasaLido } from "../consumos/modelo";
import { destinosDe } from "../gestao/mesesDeConsumos";
import type { DestinoDaLinha } from "../gestao/mesesDeConsumos";
import { data, euros, nomeDoMes } from "../lib/formato";

/** Os meses de consumos da casa, como o residente os lê (caderno das contas do
 *  excedente, decisão 16).
 *
 *  **O residente não calcula.** De cada mês da casa recebe o total facturado e o
 *  limite da casa (`meses_das_minhas_casas`), fechado ou não, e, de cada mês
 *  fechado, os lançamentos dos seus contratos: os dias, o custo desses dias, o
 *  limite (a provisão que assinou), o excedente e para onde foi. Num mês por
 *  fechar não há número a pagar: mostra-se o que já se facturou e o que falta.
 *
 *  A parte dos vizinhos nunca chega aqui, e por isso o que a casa passou do
 *  limite não se diz: o excesso conta-se só nos dias com contratos e sem a parte
 *  de quem não paga provisão, que a função não dá. */

/** O que um contrato meu paga a mais num mês fechado, e para onde vai. */
export type ContaNoMes = {
  contratoId: string;
  /** O nome do quarto; e, quando são dois contratos no mesmo quarto (uma
   *  renovação a meio do mês), as datas, que os distinguem. */
  quarto: string;
  quando?: string;
  dias: number;
  /** O custo dos dias do contrato: o de cada dia a dividir por quem cá estava. */
  parte: number;
  /** A provisão que o contrato assinou. */
  limite: number;
  excedente: number;
  destinos: DestinoDaLinha[];
};

export type MesDoResidente = {
  /** "AAAA-MM". */
  mes: string;
  estado: EstadoDoMes;
  /** Se o último dia do mês já passou. */
  acabou: boolean;
  /** O facturado à casa nesse mês (até agora, num mês por fechar), e o limite da
   *  casa: a soma das provisões dos contratos que tocam o mês. */
  total: number;
  limite: number;
  falta: DiasEmFalta[];
  /** Num mês fechado, quando fechou, e quando mudou depois disso (a última
   *  diferença), se mudou. */
  fechadoEm?: string;
  mudouEm?: string;
  /** As facturas que tocam o mês, das que se lêem. */
  faturas: Fatura[];
  /** Se algum contrato meu tocou o mês, e quantos dias dele com provisão. */
  morava: boolean;
  dias: number;
  /** Só num mês fechado: uma por contrato meu com lançamentos nele. */
  contas: ContaNoMes[];
  excedente: number;
  /** Os destinos de todos os meus contratos no mês, juntos. */
  destinos: DestinoDaLinha[];
  /** Num mês que mudou depois de fechado, o que a última vez lançou nos meus
   *  contratos, por destino (vazio quando a mudança não me tocou). */
  diferenca: DestinoDaLinha[];
};

const somar = (valores: readonly number[]) => valores.reduce((s, v) => s + Math.round(v * 100), 0) / 100;

/** Os meses da casa para quem a vê, do mais recente para trás.
 *
 *  `meus` são os contratos da pessoa nesta casa que chegaram a vigorar. Quem já
 *  saiu lê só os meses do seu tempo: a base já o decide para quem entra com a
 *  sua conta, e a regra repete-se aqui para o "Ver a app como", que lê com a
 *  sessão da gestão (`soDoMeuTempo`). */
export function mesesDoResidente({
  casaId, dados, faturas, meus, quartoDe, soDoMeuTempo, hoje, diaDeVencimento,
}: {
  casaId: string;
  dados: DadosDosMeses;
  faturas: readonly Fatura[];
  meus: readonly Contrato[];
  /** O nome do quarto de um contrato meu. */
  quartoDe: (contratoId: string) => string;
  soDoMeuTempo: boolean;
  hoje: string;
  diaDeVencimento: number;
}): MesDoResidente[] {
  const doMeuTempo = (mes: string) => {
    const { inicio, fim } = diasDoMesCalendario(mes);
    return meus.some((c) => c.inicio <= fim && fimEfectivo(c) >= inicio);
  };
  const ids = new Set(meus.map((c) => c.id));
  const inicioDe = (id: string) => meus.find((c) => c.id === id)?.inicio;
  /* Os meses fechados com lançamentos meus, também fora do meu tempo (uma
     revogação registada tarde), como a base os dá. */
  const comLancamentosMeus = new Set(dados.lancamentos.filter((l) => ids.has(l.contratoId)).map((l) => l.mesId));

  const porMes = new Map<string, MesDaCasaLido[]>();
  for (const l of dados.daCasa) {
    if (l.casaId !== casaId) continue;
    if (soDoMeuTempo && !doMeuTempo(l.mes)
      && !dados.daCasa.some((x) => x.casaId === casaId && x.mes === l.mes && x.id !== undefined && comLancamentosMeus.has(x.id))) continue;
    porMes.set(l.mes, [...(porMes.get(l.mes) ?? []), l]);
  }

  const meses: MesDoResidente[] = [];
  for (const [mes, linhas] of porMes) {
    const { inicio, fim } = diasDoMesCalendario(mes);
    const vezes = linhas.filter((l) => l.id !== undefined).sort((a, b) => (a.vez ?? 0) - (b.vez ?? 0));
    const ultima = vezes[vezes.length - 1] ?? linhas[0];
    const doMes = faturas.filter((f) => f.casaId === casaId && f.inicio <= fim && f.fim >= inicio)
      .sort((a, b) => a.inicio.localeCompare(b.inicio) || a.id.localeCompare(b.id));

    /* Os dias do mês em que algum contrato meu com provisão estava vivo, cada um
       uma vez: com dois contratos no mesmo mês (uma mudança de quarto), os dias
       em que se sobrepõem não contam duas vezes. */
    const comProvisao = meus.filter((c) => chegouAVigorar(c) && temProvisaoDeConsumos(c));
    let dias = 0;
    for (let d = new Date(`${inicio}T12:00`); ; d.setDate(d.getDate() + 1)) {
      const dia = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      if (dia > fim) break;
      if (comProvisao.some((c) => c.inicio <= dia && fimEfectivo(c) >= dia)) dias += 1;
    }

    /* Os meus lançamentos nas vezes em vigor; de cada contrato, o último diz o
       excedente de agora (a base escreve um em cada vez para quem paga provisão). */
    const vezDe = new Map(vezes.map((v) => [v.id!, v.vez ?? 0]));
    const meusLancamentos = dados.lancamentos.filter((l) => vezDe.has(l.mesId) && ids.has(l.contratoId));
    const ultimos = new Map<string, Lancamento>();
    for (const l of meusLancamentos) {
      const antes = ultimos.get(l.contratoId);
      if (!antes || (vezDe.get(l.mesId) ?? 0) > (vezDe.get(antes.mesId) ?? 0)) ultimos.set(l.contratoId, l);
    }
    const contas = [...ultimos.values()].map((l): ContaNoMes => {
      const c = meus.find((x) => x.id === l.contratoId)!;
      const mesmoQuarto = [...ultimos.values()].filter((x) => meus.find((y) => y.id === x.contratoId)?.unidadeId === c.unidadeId);
      return {
        contratoId: l.contratoId,
        quarto: quartoDe(l.contratoId),
        ...(mesmoQuarto.length > 1 ? { quando: `${data(c.inicio)} a ${data(fimEfectivo(c))}` } : {}),
        dias: l.dias,
        parte: l.parte,
        limite: l.limite,
        excedente: l.excedente,
        destinos: destinosDe(meusLancamentos.filter((x) => x.contratoId === l.contratoId), inicioDe, diaDeVencimento, hoje),
      };
    }).sort((a, b) => a.quarto.localeCompare(b.quarto, "pt") || (a.quando ?? "").localeCompare(b.quando ?? ""));

    meses.push({
      mes,
      estado: ultima.estado,
      acabou: fim < hoje,
      total: ultima.total,
      limite: ultima.limite,
      falta: ultima.falta,
      ...(vezes[0]?.fechadoEm ? { fechadoEm: vezes[0].fechadoEm } : {}),
      ...(vezes.length > 1 && ultima.fechadoEm ? { mudouEm: ultima.fechadoEm } : {}),
      faturas: doMes,
      morava: meus.some((c) => chegouAVigorar(c) && c.inicio <= fim && fimEfectivo(c) >= inicio),
      dias,
      contas,
      excedente: somar(contas.map((c) => c.excedente)),
      destinos: contas.flatMap((c) => c.destinos),
      diferenca: vezes.length > 1
        ? destinosDe(meusLancamentos.filter((l) => l.mesId === ultima.id), inicioDe, diaDeVencimento, hoje)
        : [],
    });
  }
  return meses.sort((a, b) => b.mes.localeCompare(a.mes));
}

/** O limite da casa em cada mês do ano, para a meta do gráfico: o do próprio
 *  mês, quando a função o deu, e senão o do mês conhecido antes dele (um mês por
 *  vir fica com o de hoje, que conta os contratos que tocam o mês corrente, e não
 *  os que só começam depois). Antes do primeiro que se conhece não há limite: são
 *  meses sem acerto, como os de antes de o acerto começar na app
 *  (`casas.acerto_desde`), e não se inventa um. É uma aproximação, que só se
 *  desenha: as contas lêem o limite de cada mês fechado. */
export function limitesDaCasa(meses: readonly Pick<MesDoResidente, "mes" | "limite">[]): (mes: string) => number {
  const conhecidos = [...meses].sort((a, b) => a.mes.localeCompare(b.mes));
  return (mes) => {
    const exacto = conhecidos.find((m) => m.mes === mes);
    if (exacto) return exacto.limite;
    return conhecidos.filter((m) => m.mes < mes).pop()?.limite ?? 0;
  };
}

/** Para onde foi (ou vai) uma parte do excedente, por palavras, para o
 *  residente: "Entra na renda de novembro", "Entrou na renda de novembro de outro
 *  contrato seu nesta casa", "Acerta-se na caução", "Fica em dívida",
 *  "Devolve-se". Uma parte negativa (o mês mudou depois de fechado, e veio a
 *  menos) diz-se ao contrário: "Desconta-se na renda de dezembro". O que se
 *  devolve vem sempre negativo. `contratoDeHoje` é o contrato da página: a renda
 *  de outro diz-se. `forma`: a frase sozinha ("Entra na renda de novembro"), com
 *  o valor à frente e o verbo no plural ("12,30 € entram na renda de novembro"),
 *  ou a seguir a um valor, no plural ("que entram na renda de novembro", "que se
 *  acertam na caução"). */
export function fraseDoDestinoDoResidente(
  d: DestinoDaLinha, contratoDeHoje: string, forma: "frase" | "comValor" | "plural" = "frase",
): string {
  const menos = d.valor < 0;
  const [singular, plural] = ((): [string, string] => {
    switch (d.destino) {
      case "renda": {
        const renda = ` na renda de ${d.rendaMes ? nomeDoMes(d.rendaMes).toLowerCase() : "um mês seguinte"}`
          + (d.rendaContratoId && d.rendaContratoId !== contratoDeHoje ? " de outro contrato seu nesta casa" : "");
        if (menos) return d.entrou ? [`descontou-se${renda}`, `descontaram-se${renda}`] : [`desconta-se${renda}`, `descontam-se${renda}`];
        return d.entrou ? [`entrou${renda}`, `entraram${renda}`] : [`entra${renda}`, `entram${renda}`];
      }
      case "caucao":
        if (menos) return ["sai do que a caução retém", "saem do que a caução retém"];
        return d.entrou ? ["acertou-se na caução", "acertaram-se na caução"] : ["acerta-se na caução", "acertam-se na caução"];
      case "divida":
        if (menos) return ["sai da dívida", "saem da dívida"];
        return ["fica em dívida, para pagar à parte", "ficam em dívida, para pagar à parte"];
      case "devolver":
        return ["devolve-se", "devolvem-se"];
    }
  })();
  if (forma === "comValor") return `${euros(Math.abs(d.valor))} ${plural}`;
  /* Depois de "que", o pronome vai antes do verbo: "que se acertam na caução". */
  if (forma === "plural") return `que ${plural.replace(/^(\S+)-se\b/, "se $1")}`;
  return singular.charAt(0).toUpperCase() + singular.slice(1);
}

/** Os destinos de vários meses juntos, somados pelo sítio para onde vão (a
 *  mesma renda, a mesma caução): o sino diz numa frase só os meses que fecham no
 *  mesmo dia. */
export function juntarDestinos(destinos: readonly DestinoDaLinha[]): DestinoDaLinha[] {
  const porChave = new Map<string, DestinoDaLinha>();
  for (const d of destinos) {
    const chave = [d.destino, d.rendaContratoId ?? "", d.rendaMes ?? "", d.caucaoContratoId ?? "", d.entrou].join("|");
    const antes = porChave.get(chave);
    porChave.set(chave, antes ? { ...antes, valor: somar([antes.valor, d.valor]) } : d);
  }
  return [...porChave.values()].filter((d) => d.valor !== 0);
}

/** Os destinos de um mês numa frase, com o valor de cada um quando são mais do
 *  que um: "Entra na renda de novembro." ou "12,30 € entram na renda de novembro
 *  e 4,10 € acertam-se na caução." */
export function fraseDosDestinos(destinos: readonly DestinoDaLinha[], contratoDeHoje: string): string {
  /* Juntos pelo sítio para onde vão: dois contratos do mesmo mês (uma renovação a
     meio dele) que mandam para a mesma renda dizem-se numa parte só. */
  const comValor = juntarDestinos(destinos);
  if (comValor.length === 0) return "";
  if (comValor.length === 1 && comValor[0].valor > 0) return `${fraseDoDestinoDoResidente(comValor[0], contratoDeHoje)}.`;
  const partes = comValor.map((d) => fraseDoDestinoDoResidente(d, contratoDeHoje, "comValor"));
  const juntas = partes.length === 1 ? partes[0] : `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}`;
  return `${juntas.charAt(0).toUpperCase()}${juntas.slice(1)}.`;
}
