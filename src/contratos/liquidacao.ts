import { totalMensal, valorAPagar, chegouAVigorar, acabouEm, fimEfectivo } from "../dados/seed";
import type { Contrato, Pagamento, ParcelaDaCaucao, TipoDaParcela } from "../dados/seed";
import { lerEuros } from "../contratacao/preparacao";
import { euros, nomeDoMes } from "../lib/formato";
import {
  advertenciaDoQuarto, antecedenciaDaCasa, conhecemosAsRegras, diaDeEfeitoProposto, diasDe, eDia, fimDoTerco,
  fimDosQuatroMesesDe, reteATotalidade, somarDias, ultimoDiaDoMes,
} from "./cessacao";
import type { TextosDoContrato } from "./cessacao";
import { baseDoDano } from "./saida";

/** A liquidação da caução, proposta parcela a parcela (caderno
 *  `docs/cadernos/2026-10-12-terminar-e-renovar.md`, secção 4, e a
 *  transcrição das cláusulas, secção 8). **A app propõe o que os textos dizem,
 *  cada parcela com a base, e o gestor tira, muda ou acrescenta**: uma parcela
 *  que não se funde num texto leva o motivo escrito. Funções puras, sem React
 *  e sem a loja; a folha "Liquidar a caução" lê-as, e a base confere o que se
 *  grava (`privado.liquidar_caucao`).
 *
 *  Pela ordem em que a caução as cobre:
 *  1. **as rendas em dívida** — os meses vencidos por pagar (10.7 do
 *     regulamento de quarto; 15.3 da casa inteira);
 *  2. **as rendas até ao dia de efeito**, dos meses depois da entrega das
 *     chaves, quando a app só presume que entraram (a regra do dia 8) ou ainda
 *     não venceram: no quarto, a renda é devida até o aviso produzir efeito
 *     (10.4 do regulamento); na casa inteira são rendas do contrato (15.3), e a
 *     do último mês, proporcional aos dias quando o efeito não é o fim dele;
 *  3. **na casa inteira, as rendas do pré-aviso em falta** (13.3), por leitura
 *     das "rendas em dívida" do 15.3 (decisão 4);
 *  4. **no quarto, a retenção da caução**, como cláusula penal, quando a saída
 *     não cumpriu o pré-aviso ou o terço do prazo — uma só vez, com a
 *     advertência das notas jurídicas (10.2 do contrato; 10.3 do regulamento):
 *     metade, no texto de antes de 18 de novembro de 2026; no de depois, a
 *     caução inteira numa saída antes do terço, e metade só sem o pré-aviso
 *     depois dele (`TextosDoContrato.retencaoAntesDoTerco`). Com a caução toda
 *     retida não sobra nada para congelar, e o congelado proposto é zero
 *     (`congeladoProposto`) até se tirar a retenção;
 *  5. **os danos da vistoria**, cada um com a base do regulamento.
 *  E, à parte, **o valor congelado** (10.6 do regulamento de quarto): uma
 *  mensalidade da provisão de consumos, por 45 dias contados da saída, a quem
 *  lá chegou a morar, e nunca mais do que as parcelas deixam da caução
 *  (`congeladoProposto`, que a folha conta ao vivo); e **o
 *  prazo da devolução**: 10 dias depois da vistoria no quarto (10.7), 30 depois
 *  da restituição na casa inteira (15.3).
 *
 *  Com um modelo próprio da organização não se propõe a retenção, nem o
 *  congelado, nem prazos, nem cláusulas: só as rendas e os danos, com o
 *  motivo escrito. */

const cent = (v: number) => Math.round(v * 100);

/* "Setembro de 2026", com o mês como o resto da interface o escreve (`nomeDoMes`). */
const mesPorExtenso = (mes: string) => `${nomeDoMes(mes)} de ${mes.slice(0, 4)}`;
const mesSeguinte = (mes: string) => somarDias(`${mes}-01`, 32).slice(0, 7);

export type PropostaDaLiquidacao = {
  parcelas: ParcelaDaCaucao[];
  /** O valor congelado que o 10.6 do regulamento de quarto prevê — uma
   *  mensalidade da provisão de consumos —, sem o corte pelo que sobra da
   *  caução depois das parcelas: a folha corta-o ao vivo, que as parcelas
   *  mudam (`congeladoProposto`). Zero sem o 10.6 por trás. */
  congeladoDoRegulamento: number;
  /** Até quando, pelo 10.6: 45 dias contados da saída. */
  congeladoAte?: string;
  devolverAte?: string;
  /** O que se diz por cima das parcelas: a regra que se aplicou, a advertência
   *  das notas jurídicas, o que a app presume. */
  avisos: { tom: "neutro" | "aviso"; texto: string }[];
};

/** O que a proposta precisa do contrato: o contrato (com a cessação e a
 *  saída), os pagamentos dele com a regra do dia 8 e os em dívida, como a
 *  vista da gestão os conta. */
export type ContratoParaALiquidacao = {
  contrato: Contrato;
  pagamentos: readonly Pagamento[];
  emDivida: readonly Pagamento[];
  /** Os consumos do contrato (caderno das contas do excedente, decisão 13): o
   *  que espera pela caução dos meses já fechados (`consumosPorAcertar`), e os
   *  meses do tempo do contrato que ainda não fecharam ("AAAA-MM"). Sem eles,
   *  nem parcela de consumos nem corte do congelado. */
  consumos?: { porAcertar: number; meses: readonly string[]; mesesPorFechar: readonly string[] };
};

/** A cláusula que deixa abater à caução uma renda em dívida: o 10.7 do
 *  regulamento de quarto, o 15.3 da casa inteira; nada com um modelo próprio. */
export const clausulaDaRendaEmDivida = (t: TextosDoContrato): string | null =>
  t.tipo === "quarto" ? (t.regulamentoDaHooses ? "10.7 do regulamento" : null) : (t.contratoDaHooses ? "15.3" : null);

/** As rendas que a gestão pode pôr na caução por não terem entrado: as que só a
 *  regra do dia 8 dá por pagas, da mais recente para trás, menos as que já estão
 *  na liquidação. As marcadas em atraso já vêm na proposta, e as registadas como
 *  recebidas entraram mesmo. */
export const rendasPresumidas = (pagamentos: readonly Pagamento[], jaNaLiquidacao: ReadonlySet<string>): Pagamento[] =>
  pagamentos.filter((p) => p.pelaRegra && !jaNaLiquidacao.has(p.mes)).sort((a, b) => b.mes.localeCompare(a.mes));

/** A parcela de uma renda que não entrou: paga-a a caução, e o mês fica "Paga
 *  com a caução" nas Receitas. */
export function parcelaDaRendaQueNaoEntrou(p: Pagamento, textos: TextosDoContrato): Omit<ParcelaDaCaucao, "id"> {
  const base = clausulaDaRendaEmDivida(textos);
  return {
    tipo: "renda", descricao: `Renda de ${mesPorExtenso(p.mes)}, em dívida`, valor: valorAPagar(p), mes: p.mes,
    ...(base ? { base } : {}), motivo: "Mensalidade vencida e por pagar.",
  };
}

export function propostaDaLiquidacao(
  { contrato: c, pagamentos, emDivida, consumos }: ContratoParaALiquidacao,
  textos: TextosDoContrato,
  escrever: { dia: (iso: string) => string; euros: (v: number) => string },
): PropostaDaLiquidacao {
  const { dia } = escrever;
  const regras = conhecemosAsRegras(textos);
  const doRegulamento = textos.regulamentoDaHooses;
  const quarto = textos.tipo === "quarto";
  const parcelas: ParcelaDaCaucao[] = [];
  const avisos: PropostaDaLiquidacao["avisos"] = [];
  let n = 0;
  const id = () => `p${++n}`;
  const nova = (tipo: TipoDaParcela, descricao: string, valor: number, base: string | null, extra: Partial<ParcelaDaCaucao> = {}) => {
    if (cent(valor) <= 0) return;
    parcelas.push({
      id: id(), tipo, descricao, valor: cent(valor) / 100,
      ...(base ? { base } : { motivo: extra.motivo ?? descricao }),
      ...extra,
    });
  };

  if (textos.importado) {
    avisos.push({
      tom: "neutro",
      texto: "Este contrato foi importado: a proposta segue os modelos da Hooses. Confira-a com o contrato assinado.",
    });
  }
  if (!textos.contratoDaHooses || !doRegulamento) {
    avisos.push({
      tom: "neutro",
      texto: "O contrato ou o regulamento deste contrato são modelos próprios da organização: a app não conhece as "
        + "cláusulas deles, e por isso só propõe as rendas e os danos, sem cláusulas nem prazos. Cada parcela leva o "
        + "motivo escrito.",
    });
  }

  /* 1. As rendas em dívida. */
  const baseDaDivida = clausulaDaRendaEmDivida(textos);
  const emDividaPorMes = [...emDivida].sort((a, b) => a.mes.localeCompare(b.mes));
  for (const p of emDividaPorMes) {
    nova("renda", `Renda de ${mesPorExtenso(p.mes)}, em dívida`, valorAPagar(p), baseDaDivida, {
      mes: p.mes, motivo: "Mensalidade vencida e por pagar.",
    });
  }

  /* 2. As rendas até ao dia de efeito, depois da entrega das chaves. */
  const fim = fimEfectivo(c);
  if (chegouAVigorar(c) && c.saida) {
    const jaPropostos = new Set(emDividaPorMes.map((p) => p.mes));
    const presumidos: string[] = [];
    for (let mes = mesSeguinte(c.saida.chavesEm.slice(0, 7)); mes <= fim.slice(0, 7); mes = mesSeguinte(mes)) {
      if (jaPropostos.has(mes)) continue;
      const p = pagamentos.find((x) => x.mes === mes);
      /* Pago de facto (um registo, ou marcado como recebido): não se propõe. */
      if (p?.data && !p.pelaRegra && !p.abatidoNaCaucao) continue;
      /* Uma renda já vencida leva o acerto de consumos que a base lançou nela, que
         entrou e faz parte do que se deve; uma por vencer leva só a mensalidade,
         e o acerto segue à parte (paga por inteiro pela caução, a base passa-o para
         a parcela "Consumos"; paga em parte, fica na renda, com o resto dela). */
      let valor = p?.data ? valorAPagar(p) : totalMensal(p ?? c);
      const ultimoDia = ultimoDiaDoMes(`${mes}-01`);
      let descricao = `Renda de ${mesPorExtenso(mes)}, até ao dia de efeito`;
      if (!quarto && mes === fim.slice(0, 7) && fim !== ultimoDia) {
        const dias = Number(fim.slice(8, 10));
        const doMes = Number(ultimoDia.slice(8, 10));
        valor = (c.rendaHabitacional * dias) / doMes;
        descricao = `Renda de ${mesPorExtenso(mes)}, ${dias} dias, até ao dia de efeito`;
      }
      if (p?.pelaRegra) presumidos.push(mesPorExtenso(mes));
      const base = quarto ? (doRegulamento ? "10.4 do regulamento" : null) : (textos.contratoDaHooses ? "15.3" : null);
      nova("renda", descricao, valor, base, { mes, motivo: "Renda devida até ao dia em que o contrato acaba." });
    }
    if (presumidos.length > 0) {
      avisos.push({
        tom: "aviso",
        texto: presumidos.length === 1
          ? `A renda de ${presumidos[0]} conta-se paga pela regra do dia 8. Se não entrou, fica paga com a caução; `
            + "se entrou, tire-a da liquidação."
          : `As rendas de ${presumidos.join(" e ")} contam-se pagas pela regra do dia 8. Se não entraram, ficam pagas `
            + "com a caução; se entraram, tire-as da liquidação.",
      });
    }
  }

  /* 2-A. Os consumos dos meses já fechados que esperam pela caução (2.3 e 10.6
     do regulamento de quarto): o lugar da parcela, que a base preenche ao
     liquidar com os lançamentos desse instante, ligada a eles. Não se muda nem
     se tira: é o excedente que a conta de cada mês já apurou. A menos,
     devolve-se com a caução. */
  if (consumos && cent(consumos.porAcertar) > 0) {
    parcelas.push({
      id: "consumos", tipo: "consumos", descricao: `Consumos acima do limite (${mesesDosConsumos(consumos.meses)})`,
      valor: cent(consumos.porAcertar) / 100,
      /* A cláusula só com o regulamento de quarto da Hooses; senão, o motivo
         (a base escreve o mesmo que aqui se propõe). */
      ...(quarto && doRegulamento
        ? { base: "2.3 e 10.6 do regulamento" }
        : { motivo: "O excedente dos consumos acima do limite, que a conta de cada mês apurou." }),
      automatica: true,
    });
  } else if (consumos && cent(consumos.porAcertar) < 0) {
    avisos.push({
      tom: "neutro",
      texto: `Nos consumos (${mesesDosConsumos(consumos.meses)}), este contrato pagou ${escrever.euros(-consumos.porAcertar)} `
        + "a mais, e já não tem renda onde os receber: devolvem-se com a caução.",
    });
  }

  const cessacao = c.cessacao;
  /* 3. Casa inteira: as rendas do pré-aviso em falta (13.3). */
  if (!quarto && regras && cessacao?.forma === "denuncia" && cessacao.comunicadaEm) {
    const terco = fimDoTerco(c);
    if (cessacao.comunicadaEm >= terco) {
      const antecedencia = antecedenciaDaCasa(c);
      const semCorte = somarDias(cessacao.comunicadaEm, antecedencia);
      const limite = semCorte > c.fim ? c.fim : semCorte;
      const emFalta = diasDe(cessacao.efeitoEm, limite);
      if (emFalta > 0) {
        nova(
          "preaviso",
          `Rendas do pré-aviso em falta, ${emFalta} ${emFalta === 1 ? "dia" : "dias"}, até ${dia(limite)}`,
          (c.rendaHabitacional * 12 / 365) * emFalta,
          "13.3 e 15.3",
        );
        avisos.push({
          tom: "neutro",
          /* O 13.3 do modelo com empresa não tem as excepções do de pessoas. */
          texto: textos.empresa
            ? "As rendas do pré-aviso em falta entram na caução como rendas em dívida do 15.3, por leitura, e não por "
              + "texto expresso."
            : "As rendas do pré-aviso em falta não se devem quando a saída resulta de desemprego involuntário, "
              + "incapacidade permanente ou morte (13.3). Entram na caução como rendas em dívida do 15.3, por leitura, e "
              + "não por texto expresso.",
        });
      }
    }
  }

  /* 4. Quarto: a retenção da caução, como cláusula penal (10.2): metade, ou,
     no texto de 18 de novembro de 2026, a caução inteira antes do terço. */
  let retemTudo = false;
  if (quarto && regras && cessacao?.forma === "denuncia" && cessacao.comunicadaEm && c.caucao > 0) {
    const sai = c.saida?.chavesEm ?? acabouEm(c);
    const proposto = diaDeEfeitoProposto(c, textos, "denuncia", cessacao.comunicadaEm);
    const terco = fimDoTerco(c);
    /* Com empresa, e no texto novo, o 10.2 só conta o terço: os dois dão o
       mesmo, e nunca há divergência (`fimDosQuatroMesesDe`). */
    const quatro = fimDosQuatroMesesDe(c, textos);
    const semPreAviso = proposto !== null && sai < proposto;
    const antesDoTerco = sai < terco && sai < quatro;
    const divergem = (sai < terco) !== (sai < quatro);
    if (semPreAviso || antesDoTerco || divergem) {
      const porque = [
        semPreAviso ? `sem os 30 dias de pré-aviso (o aviso só produzia efeito a ${dia(proposto!)})` : null,
        antesDoTerco ? `antes de cumprido um terço do prazo, a ${dia(terco)}` : null,
      ].filter(Boolean).join(", e ");
      /* A caução inteira só pelo terço (10.3 do regulamento); sem o pré-aviso
         depois dele, metade (10.4). Uma só vez, nunca as duas. */
      retemTudo = reteATotalidade(textos) && antesDoTerco;
      nova(
        "penal",
        retemTudo
          ? `Retenção da totalidade da caução, como cláusula penal: saída ${porque}`
          : `Retenção de metade da caução, como cláusula penal${porque ? `: saída ${porque}` : ""}`,
        retemTudo ? c.caucao : c.caucao / 2,
        /* No texto novo, a metade pelo pré-aviso está no 10.4 do regulamento. */
        !retemTudo && reteATotalidade(textos)
          ? "10.2 do contrato; 10.4 do regulamento"
          : "10.2 do contrato; 10.3 do regulamento",
      );
      if (divergem && !semPreAviso && !antesDoTerco) {
        avisos.push({
          tom: "aviso",
          texto: `O 10.2 diz 4 meses (até ${dia(quatro)}) e o 10.1 e o 10.3 do regulamento um terço do prazo, que acaba `
            + `a ${dia(terco)}: os textos não concordam sobre esta saída. A retenção vem proposta; tire-a se não a quiser.`,
        });
      }
      avisos.push({ tom: "aviso", texto: advertenciaDoQuarto(textos) });
    }
  }

  /* 5. Os danos da vistoria. */
  for (const d of c.saida?.danos ?? []) {
    const limpeza = /limpeza|odor|tabaco/i.test(d.descricao);
    nova(limpeza ? "limpeza" : "dano", d.descricao, d.valor, baseDoDano(d, textos), {
      motivo: "Encontrado na vistoria de saída.",
    });
  }
  if (c.saida && c.saida.danos.some((d) => d.origem === "recheio") && c.saida.danos.some((d) => d.origem === "tarifario")
    && doRegulamento) {
    avisos.push({
      tom: "neutro",
      texto: `Quando o mesmo dano pede limpeza ou reparação e substituição, conta só o valor mais alto (${quarto ? "11.6" : "8.6"} do regulamento).`,
    });
  }

  /* O valor congelado para os consumos por facturar (10.6), só no quarto, e só
     a quem lá morou: quem não chegou a começar não tem consumos. Vai sem o
     corte pela sobra da caução, e sem o aviso, que dependem das parcelas, e o
     gestor tira-as e repõe-as: a folha conta-os ao vivo. E só se algum mês do
     tempo do contrato ainda não fechou (decisão 13): com todos fechados, o
     excedente já está na parcela dos consumos, e não se congela nada. */
  const saiu = c.saida?.chavesEm ?? acabouEm(c);
  let congeladoDoRegulamento = 0;
  let congeladoAte: string | undefined;
  if (quarto && doRegulamento && c.provisaoDeConsumos > 0 && chegouAVigorar(c)) {
    if (!consumos || consumos.mesesPorFechar.length > 0) {
      congeladoDoRegulamento = c.provisaoDeConsumos;
      congeladoAte = somarDias(saiu, 45);
      if (consumos) {
        const um = consumos.mesesPorFechar.length === 1;
        avisos.push({
          tom: "neutro",
          texto: `${um ? "Ainda não fechou" : "Ainda não fecharam"} `
            + `${mesesDosConsumos(consumos.mesesPorFechar)}: o valor congelado espera por ${um ? "ele" : "eles"}, `
            + "e faz-se um acerto quando fecharem."
            /* Com a caução toda retida não sobra nada para congelar: o que vier
               desses meses fica em dívida, como num congelado a zero. */
            + (retemTudo
              ? ` Com a caução toda retida, não sobra nada para congelar, e o que ${um ? "esse mês" : "esses meses"} `
                + "der a mais fica em dívida, a não ser que se tire a retenção."
              : ""),
        });
      }
    } else {
      avisos.push({
        tom: "neutro",
        texto: "Os meses de consumos deste contrato já estão todos fechados: não se congela nada (10.6 do regulamento).",
      });
    }
  }

  /* O prazo da devolução. */
  let devolverAte: string | undefined;
  if (quarto && doRegulamento) devolverAte = somarDias(c.saida?.vistoriaEm ?? saiu, 10);
  else if (!quarto && textos.contratoDaHooses) devolverAte = somarDias(saiu, 30);

  /* O que não se pode propor: os encargos que o Senhorio pagou (casa inteira)
     não estão na app. */
  if (!quarto && textos.contratoDaHooses) {
    avisos.push({
      tom: "neutro",
      texto: "Os encargos da cláusula 5.ª que o Senhorio tenha pago (água, luz, gás) também se descontam, com a factura "
        + "(15.3): acrescente-os à mão.",
    });
  }
  return {
    parcelas, congeladoDoRegulamento, ...(congeladoAte ? { congeladoAte } : {}), ...(devolverAte ? { devolverAte } : {}), avisos,
  };
}

/** "agosto de 2026", ou "julho e agosto de 2026", ou "3 meses, de junho a
 *  agosto de 2026". */
export function mesesDosConsumos(meses: readonly string[]): string {
  const m = [...meses].sort();
  const extenso = (x: string) => `${nomeDoMes(x).toLowerCase()} de ${x.slice(0, 4)}`;
  if (m.length === 0) return "";
  if (m.length === 1) return extenso(m[0]);
  if (m.length === 2) {
    return m[0].slice(0, 4) === m[1].slice(0, 4)
      ? `${nomeDoMes(m[0]).toLowerCase()} e ${extenso(m[1])}` : `${extenso(m[0])} e ${extenso(m[1])}`;
  }
  return `${m.length} meses, de ${extenso(m[0])} a ${extenso(m[m.length - 1])}`;
}

/** O valor congelado que se propõe com as parcelas de agora: o do 10.6, nunca
 *  mais do que sobra da caução depois delas — congelar o que já está retido não
 *  se pode, e a leitura recusava-o. Acompanha as parcelas enquanto o gestor não
 *  escrever outro: tirar a retenção da caução volta a deixar com que congelar. */
export function congeladoProposto(
  proposta: Pick<PropostaDaLiquidacao, "congeladoDoRegulamento">,
  caucao: number,
  parcelas: readonly Pick<ParcelaDaCaucao, "valor">[],
): number {
  const sobra = Math.max(0, cent(caucao) - parcelas.reduce((s, p) => s + cent(p.valor), 0));
  return Math.min(cent(proposta.congeladoDoRegulamento), sobra) / 100;
}

/** O aviso do 10.6 do regulamento de quarto, com o valor que está escrito: uma
 *  mensalidade da provisão, o que sobra da caução quando é menos, ou outro valor
 *  que o gestor escreveu. `null` sem nada congelado, ou sem o 10.6 por trás. */
export function avisoDoCongelado(
  c: Pick<Contrato, "provisaoDeConsumos">,
  proposta: Pick<PropostaDaLiquidacao, "congeladoDoRegulamento">,
  congelado: number,
  sobra: number,
  euros: (v: number) => string,
): string | null {
  if (cent(proposta.congeladoDoRegulamento) <= 0 || cent(congelado) <= 0) return null;
  const quanto = cent(congelado) === cent(c.provisaoDeConsumos)
    ? `Fica congelada uma mensalidade da provisão de consumos, ${euros(congelado)}, `
    : cent(congelado) < cent(c.provisaoDeConsumos) && cent(congelado) === cent(sobra)
      ? `Fica congelado o que sobra da caução, ${euros(congelado)}, menos do que uma mensalidade da provisão de consumos, `
      : `${cent(congelado) === 100 ? "Fica congelado" : "Ficam congelados"} ${euros(congelado)}, `;
  return `${quanto}enquanto houver consumos por facturar, por 45 dias no máximo, contados da saída (10.6 do `
    + "regulamento). O que sobrar devolve-se 10 dias depois de apurada a factura.";
}

/* --- O que a folha escreve ----------------------------------------------------------- */

/** Uma parcela como a folha a tem escrita: o valor em texto. */
export type ParcelaEscrita = Omit<ParcelaDaCaucao, "valor"> & { valor: string };

export type LiquidacaoEscrita = {
  liquidadaEm: string;
  parcelas: ParcelaEscrita[];
  congelado: string;
  congeladoAte: string;
  congeladoMotivo: string;
  devolverAte: string;
  nota: string;
};

export type CampoDaLiquidacao =
  | "liquidadaEm" | "parcelas" | "congelado" | "congeladoAte" | "congeladoMotivo" | "devolverAte" | "nota";

export type LiquidacaoLida = {
  liquidadaEm: string;
  parcelas: ParcelaDaCaucao[];
  congelado: number;
  congeladoAte?: string;
  congeladoMotivo?: string;
  devolverAte?: string;
  nota?: string;
};

/** A leitura do que se escreveu, com as palavras da base. `congeladoMaximo` é o
 *  que sobra da caução depois das parcelas: congelar mais não se pode. */
export function lerLiquidacao(
  c: Pick<Contrato, "caucao" | "caucaoRecebidaEm">,
  e: LiquidacaoEscrita,
  hoje: string,
  dia: (iso: string) => string,
): {
  lida?: LiquidacaoLida;
  erros: Partial<Record<CampoDaLiquidacao, string>>;
  errosDasParcelas: Record<string, { descricao?: string; valor?: string; motivo?: string }>;
} {
  const erros: Partial<Record<CampoDaLiquidacao, string>> = {};
  if (!eDia(e.liquidadaEm)) erros.liquidadaEm = "Escreva o dia da liquidação.";
  else if (e.liquidadaEm > hoje) erros.liquidadaEm = "A liquidação não pode ser depois de hoje.";
  else if (c.caucaoRecebidaEm && e.liquidadaEm < c.caucaoRecebidaEm) {
    erros.liquidadaEm = `A liquidação não pode ser antes de a caução ter entrado, a ${dia(c.caucaoRecebidaEm)}.`;
  }
  if (e.parcelas.length > 100) erros.parcelas = "Uma liquidação leva até 100 parcelas.";

  const errosDasParcelas: Record<string, { descricao?: string; valor?: string; motivo?: string }> = {};
  const parcelas: ParcelaDaCaucao[] = [];
  for (const p of e.parcelas) {
    const problemas: { descricao?: string; valor?: string; motivo?: string } = {};
    const descricao = p.descricao.trim();
    if (!descricao) problemas.descricao = "Escreva o que é a parcela.";
    else if (descricao.length > 200) problemas.descricao = "O que é a parcela vai até 200 caracteres.";
    const valor = lerEuros(p.valor);
    if (valor === undefined) problemas.valor = "Escreva o valor em euros, com cêntimos no máximo.";
    else if (valor <= 0 || valor > 99_999.99) problemas.valor = "O valor de cada parcela vai de 0,01 € a 99 999,99 €.";
    const motivo = p.motivo?.trim() ?? "";
    if (!p.base?.trim() && !motivo) problemas.motivo = "Sem cláusula que a funde, escreva o motivo.";
    else if (motivo.length > 500) problemas.motivo = "O motivo vai até 500 caracteres.";
    if (problemas.descricao || problemas.valor || problemas.motivo) errosDasParcelas[p.id] = problemas;
    else {
      parcelas.push({
        id: p.id, tipo: p.tipo, descricao, valor: valor!,
        ...(p.base?.trim() ? { base: p.base.trim() } : {}),
        ...(p.mes ? { mes: p.mes } : {}),
        ...(motivo ? { motivo } : {}),
        /* O lugar dos consumos dos meses fechados, que a base preenche. */
        ...(p.automatica ? { automatica: true as const } : {}),
      });
    }
  }

  const pedido = parcelas.reduce((s, p) => s + cent(p.valor), 0);
  const sobra = Math.max(0, cent(c.caucao) - pedido) / 100;
  const congelado = e.congelado.trim() ? lerEuros(e.congelado) : 0;
  if (congelado === undefined) erros.congelado = "Escreva o valor em euros, com cêntimos no máximo, ou zero.";
  else if (congelado < 0) erros.congelado = "O valor congelado não pode ser negativo.";
  else if (cent(congelado) > cent(sobra)) {
    erros.congelado = sobra > 0
      ? `Depois das parcelas, a caução só tem ${euros(sobra)} para congelar.`
      : "As parcelas já levam a caução toda: não há nada para congelar.";
  }
  if (congelado && congelado > 0) {
    if (!eDia(e.congeladoAte)) erros.congeladoAte = "Escreva até quando fica o valor congelado.";
    else if (eDia(e.liquidadaEm) && e.congeladoAte < e.liquidadaEm) {
      erros.congeladoAte = "O valor congelado não pode acabar antes da liquidação.";
    }
  }
  if (e.devolverAte && !eDia(e.devolverAte)) erros.devolverAte = "Escreva o dia, ou deixe-o em branco.";
  else if (e.devolverAte && eDia(e.liquidadaEm) && e.devolverAte < e.liquidadaEm) {
    erros.devolverAte = "O prazo da devolução não pode ser antes da liquidação.";
  }
  const nota = e.nota.trim();
  if (nota.length > 1000) erros.nota = "A nota vai até 1000 caracteres.";
  /* O motivo só se guarda com valor congelado, e só então se confere: com o
     erro na chave dele, para não tapar o do valor. */
  const motivo = e.congeladoMotivo.trim();
  if ((congelado ?? 0) > 0 && motivo.length > 1000) erros.congeladoMotivo = "O motivo vai até 1000 caracteres.";

  if (Object.keys(erros).length > 0 || Object.keys(errosDasParcelas).length > 0) return { erros, errosDasParcelas };
  const comCongelado = Boolean(congelado && congelado > 0);
  return {
    erros,
    errosDasParcelas,
    lida: {
      liquidadaEm: e.liquidadaEm,
      parcelas,
      congelado: comCongelado ? congelado! : 0,
      ...(comCongelado ? { congeladoAte: e.congeladoAte } : {}),
      ...(comCongelado && motivo ? { congeladoMotivo: motivo } : {}),
      ...(e.devolverAte ? { devolverAte: e.devolverAte } : {}),
      ...(nota ? { nota } : {}),
    },
  };
}

/** Se o valor congelado passa o que o 10.6 do regulamento de quarto prevê (uma
 *  mensalidade da provisão de consumos): a folha di-lo, e não o impede. */
export const congeladoPassaO106 = (c: Pick<Contrato, "provisaoDeConsumos">, congelado: number) =>
  c.provisaoDeConsumos > 0 && cent(congelado) > cent(c.provisaoDeConsumos);
