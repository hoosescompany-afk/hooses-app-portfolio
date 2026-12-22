import { chegouAVigorar, estadoDoPagamento, fimEfectivo, retidoSobreARenda } from "../dados/seed";
import type { Contrato, Pagamento } from "../dados/seed";
import { rendasNaLiquidacao } from "../contratos/caucao";

/** A regra do dia 8 (caderno `docs/cadernos/2026-10-12-receitas.md`, pontos 2 e
 *  3). O Bruno: "considera todas as rendas pagas até ao dia 8, pois essa é a
 *  regra. Quando pontualmente alguém se atrasar, o gestor marca como atraso."
 *
 *  **Uma mensalidade cujo dia de pagamento já passou conta como recebida a esse
 *  dia**, sem ninguém a marcar: o dia de vencimento do mês, ou o início do
 *  contrato quando é depois dele (o primeiro mês paga-se na assinatura). O que
 *  já está registado (`registos`: os pagamentos dos dados, com os atrasos e os
 *  dias em que cada um pagou) fica como está. Por cima de tudo, as **marcas** do
 *  gestor: "em atraso", que tira a data, e "recebida", com o dia em que entrou.
 *
 *  Aplica-se na fonte — a da gestão e a do residente —, e por isso o Painel, os
 *  Contratos, os Inquilinos, os Relatórios e as Rendas do residente contam os
 *  mesmos pagamentos. Sem React e sem a loja.
 *
 *  **As mensalidades vão do mês do início ao mês do fim efectivo**
 *  (`fimEfectivo`), e não ao do prazo: quem sai antes deve até ao mês em que
 *  sai, e um contrato que não chegou a vigorar não deve nenhuma. Sem cessação,
 *  o fim efectivo é o prazo e tudo dá o mesmo.
 *
 *  **As rendas que a liquidação da caução pôs na caução** valem o que a
 *  parcela pede (`rendasNaLiquidacao`): a última de uma casa inteira,
 *  proporcional aos dias, ou o valor que o gestor escreveu. Cobertas por
 *  inteiro, ficam pagas no dia da liquidação, com `abatidoNaCaucao`, por cima
 *  da regra e de uma marca "em atraso"; só um pagamento registado, ou marcado
 *  como recebido, fica à frente, como entrou, com `tambemNaCaucao` (então a
 *  liquidação não o devia ter abatido, e a ficha da mensalidade di-lo). Cobertas em parte, ou nada, deve-se o resto, e
 *  mais nenhuma presunção: o mês passa a valer o que falta, com
 *  `cobertoPelaCaucao`, até se marcar recebido; a parte coberta conta como
 *  caução retida. As que a regra dá por pagas sem ninguém as marcar levam
 *  `pelaRegra`, para a liquidação saber que o pagamento é só presumido. */

/** O que o gestor marcou numa mensalidade. */
export type MarcaDoPagamento = { tipo: "atraso" } | { tipo: "recebida"; data: string };

/** As marcas, pela chave do contrato e do mês (`chaveDaMarca`). */
export type MarcasDosPagamentos = Readonly<Record<string, MarcaDoPagamento>>;

export const chaveDaMarca = (contratoId: string, mes: string) => `${contratoId}|${mes}`;

const dois = (n: number) => String(n).padStart(2, "0");
const mesSeguinte = (mes: string) => {
  const d = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 1);
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}`;
};

/** Os pagamentos de todos os contratos até ao mês de hoje, com a regra do dia
 *  8 e as marcas. `hoje` e as datas em "AAAA-MM-DD". O `estado` de cada um
 *  conta-se aqui, para hoje, como nos dados (`estadoDoPagamento`); a vista da
 *  gestão volta a contá-lo para o dia dela. `acertos` é o excedente dos
 *  consumos lançado em cada renda, pela chave do contrato e do mês
 *  (`acertosDasRendas`, em `consumos/modelo.ts`). */
export function comARegraDoDia8(
  contratos: readonly Contrato[],
  registos: readonly Pagamento[],
  marcas: MarcasDosPagamentos,
  hoje: string,
  diaDeVencimento: number,
  acertos: ReadonlyMap<string, number> = new Map(),
): Pagamento[] {
  const mesDeHoje = hoje.slice(0, 7);
  const dia = new Date(`${hoje}T12:00`);
  const porChave = new Map(registos.map((p) => [chaveDaMarca(p.contratoId, p.mes), p]));
  const resultado: Pagamento[] = [];
  const feitos = new Set<string>();

  for (const c of contratos) {
    if (c.inicio > hoje || !chegouAVigorar(c)) continue;
    const naCaucao = rendasNaLiquidacao(c);
    const acaba = fimEfectivo(c).slice(0, 7);
    const ultimo = acaba < mesDeHoje ? acaba : mesDeHoje;
    for (let mes = c.inicio.slice(0, 7); mes <= ultimo; mes = mesSeguinte(mes)) {
      const chave = chaveDaMarca(c.id, mes);
      feitos.add(chave);
      const registo = porChave.get(chave);
      const vencimento = `${mes}-${dois(diaDeVencimento)}`;
      const limite = c.inicio > vencimento ? c.inicio : vencimento;
      /* Sem registo, a regra: pago no último dia em que se pagava a tempo, se
         esse dia já passou. */
      /* O excedente dos consumos que a base lançou nesta renda (caderno das
         contas do excedente, decisão 12): soma-se à mensalidade, e paga-se com
         ela no dia 8. Um registo com o seu acerto fica com o dele. */
      const acerto = acertos.get(chave);
      const comAcerto = acerto ? { acertoDeConsumos: acerto } : {};
      const base: Pagamento = registo
        ? (registo.acertoDeConsumos === undefined ? { ...registo, ...comAcerto } : registo)
        : {
          id: `${c.id}-${mes}`,
          contratoId: c.id,
          mes,
          rendaHabitacional: c.rendaHabitacional,
          provisaoDeConsumos: c.provisaoDeConsumos,
          taxaDeServicos: c.taxaDeServicos,
          ...comAcerto,
          estado: "pendente",
          ...(limite < hoje ? { data: limite, pelaRegra: true as const } : {}),
        };
      const marca = marcas[chave];
      /* Pago à parte: a marca manda sobre o registo, como em `comAMarca`. */
      const pagoAParte = marca ? marca.tipo === "recebida" : Boolean(registo?.data);
      const naLiquidacao = naCaucao.get(mes);
      /* O acerto que a base lançou numa renda que ainda não tinha vencido no dia
         da liquidação fica fora da parcela (`acertoNaParcela`): deve-se com o resto
         dela. Pago por inteiro pela caução, a base já o passou para a caução, e
         aqui não chega. */
      const foraDaParcela = naLiquidacao && limite > naLiquidacao.em ? cent(base.acertoDeConsumos ?? 0) : 0;
      const inteira = naLiquidacao !== undefined && cent(naLiquidacao.coberto) === cent(naLiquidacao.valor)
        && foraDaParcela === 0;
      let marcado: Pagamento;
      if (!naLiquidacao) {
        marcado = comAMarca(base, marca);
      } else if (inteira && !pagoAParte) {
        marcado = {
          ...semPresuncao(comValor(base, naLiquidacao.valor)), data: naLiquidacao.em, abatidoNaCaucao: naLiquidacao.em,
        };
      } else if (inteira) {
        /* Coberta por inteiro e também paga à parte: o pagamento fica como
           entrou, e diz que a caução também a cobriu — a liquidação não a devia
           ter posto lá, e a ficha da mensalidade di-lo. */
        marcado = { ...comAMarca(base, marca), cobertoPelaCaucao: naLiquidacao.coberto, tambemNaCaucao: true };
      } else {
        const resto = Math.max(0, cent(naLiquidacao.valor) - cent(naLiquidacao.coberto)) / 100;
        /* As rubricas acertadas para o resto da parcela, e o acerto de fora dela
           por cima, inteiro. */
        const { acertoDeConsumos: _acerto, ...semAcerto } = base;
        const doResto = foraDaParcela !== 0
          ? { ...comValor(semAcerto, resto), acertoDeConsumos: foraDaParcela / 100 }
          : comValor(base, resto);
        const comResto = {
          ...doResto,
          ...(cent(naLiquidacao.coberto) > 0 ? { cobertoPelaCaucao: naLiquidacao.coberto } : {}),
        };
        marcado = pagoAParte ? comAMarca(comResto, marca) : semPresuncao(comResto);
      }
      const comRetido = comARetencao(c, marcado);
      resultado.push({ ...comRetido, estado: estadoDoPagamento(comRetido, dia, { diaDeVencimento }) });
    }
  }
  /* Os registos que o ciclo não apanhou ficam como estavam: os dos meses por
     vir (um pagamento adiantado), os de contratos que não vieram na lista, e os
     de um mês fora do prazo, que são um erro de dados e quem conta o dinheiro
     já deixa de fora (`rendasDoMes`).
     Menos os que a cessação deixou de fora: depois do mês do fim efectivo, ou
     num contrato que não chegou a vigorar, não há mensalidade, como não há
     marca desses meses, que o ciclo já não lê. Na demonstração, os registos
     escrevem-se até ao prazo, e um "em atraso" depois da saída ficava a contar
     na dívida. Um pagamento que lá esteja, adiantado antes de se saber da
     saída, é dinheiro a devolver ao inquilino, à parte da caução, e não uma
     renda: a folha do terminar avisa antes de gravar (`rendasPagasDepoisDe`). */
  const porId = new Map(contratos.map((c) => [c.id, c]));
  for (const p of registos) {
    if (feitos.has(chaveDaMarca(p.contratoId, p.mes))) continue;
    const c = porId.get(p.contratoId);
    if (c && foraPelaCessacao(c, p.mes)) continue;
    resultado.push(c ? comARetencao(c, p) : p);
  }
  return resultado;
}

/** A retenção na fonte de um mês (caderno da empresa arrendatária, decisão 6):
 *  num contrato que retém, o retido sobre a renda habitacional que a empresa
 *  paga — depois de `comValor`, que numa renda coberta em parte pela caução
 *  deixa só a renda do resto —; numa renda paga por inteiro com a caução, que a
 *  empresa não pagou, nada. A data presumida e a marca "recebida" querem então
 *  dizer que entrou o que vai para o banco (`valorNoBanco`), e o retido não se
 *  deve: a empresa entrega-o às Finanças. */
function comARetencao(c: Pick<Contrato, "retemNaFonte">, p: Pagamento): Pagamento {
  const { retidoNaFonte: _retido, ...sem } = p;
  if (!c.retemNaFonte || p.abatidoNaCaucao) return sem;
  const retido = retidoSobreARenda(p.rendaHabitacional);
  return retido > 0 ? { ...sem, retidoNaFonte: retido } : sem;
}

/** Se a cessação deixou um mês ("AAAA-MM") fora do contrato: um depois do mês
 *  do fim efectivo, ou qualquer um num contrato que não chegou a vigorar. Sem
 *  cessação é sempre falso, e os registos ficam como sempre ficaram. */
const foraPelaCessacao = (c: Pick<Contrato, "inicio" | "fim" | "terminaEm">, mes: string) =>
  c.terminaEm !== undefined && (!chegouAVigorar(c) || mes > fimEfectivo(c).slice(0, 7));

function comAMarca(p: Pagamento, marca: MarcaDoPagamento | undefined): Pagamento {
  if (!marca) return p;
  const { data: _data, pelaRegra: _pelaRegra, ...semData } = p;
  return marca.tipo === "atraso" ? semData : { ...semData, data: marca.data };
}

const cent = (v: number) => Math.round(v * 100);

/** O pagamento com as rubricas acertadas para somarem `valor`, na proporção de
 *  cada uma, em cêntimos, com o arredondamento na renda habitacional. Igual,
 *  fica como estava. */
export function comValor(p: Pagamento, valor: number): Pagamento {
  const alvo = cent(valor);
  const partes = [cent(p.rendaHabitacional), cent(p.provisaoDeConsumos), cent(p.taxaDeServicos), cent(p.acertoDeConsumos ?? 0)];
  const total = partes.reduce((s, x) => s + x, 0);
  if (total === alvo) return p;
  const [, provisao, taxa, acerto] = total > 0 ? partes.map((x) => Math.round((x * alvo) / total)) : [alvo, 0, 0, 0];
  const renda = alvo - provisao - taxa - acerto;
  /* O retido na fonte não é uma parte do valor: sai, e quem conta a retenção
     põe-no outra vez sobre a renda que fica (`comARetencao`). */
  const { acertoDeConsumos: _acerto, retidoNaFonte: _retido, ...sem } = p;
  return {
    ...sem,
    rendaHabitacional: renda / 100,
    provisaoDeConsumos: provisao / 100,
    taxaDeServicos: taxa / 100,
    ...(acerto !== 0 ? { acertoDeConsumos: acerto / 100 } : {}),
  };
}

/** O pagamento sem a data e sem a marca da regra, para lhe pôr outra. */
function semPresuncao(p: Pagamento): Pagamento {
  const { data: _data, pelaRegra: _pelaRegra, ...sem } = p;
  return sem;
}

/** As mensalidades que já entraram de facto — por registo, ou marcadas como
 *  recebidas, e não só presumidas pela regra nem pagas com a caução — de um mês
 *  depois do de `dia` ("AAAA-MM-DD"). Uma cessação que acaba nesse dia
 *  deixa-as fora do contrato: deixam de contar nas receitas, e são dinheiro a
 *  devolver ao inquilino, à parte da caução. */
export const rendasPagasDepoisDe = (pagamentos: readonly Pagamento[], dia: string) =>
  pagamentos
    .filter((p) => p.mes > dia.slice(0, 7) && p.data && !p.pelaRegra && !p.abatidoNaCaucao)
    .sort((a, b) => a.mes.localeCompare(b.mes));

/** As mensalidades que entraram de facto em meses que a cessação deixou fora do
 *  contrato — depois do mês do fim efectivo, ou todas num contrato que não
 *  chegou a vigorar —: por um registo com dia, ou marcadas recebidas (a marca
 *  manda sobre o registo, como em `comAMarca`). Já não são renda: são dinheiro a
 *  devolver ao inquilino, à parte da caução, e a ficha do contrato di-lo, porque
 *  depois de gravada a cessação já não chegam aos pagamentos dele. */
export function pagasForaDoContrato(
  contratos: readonly Contrato[],
  registos: readonly Pagamento[],
  marcas: MarcasDosPagamentos,
): Pagamento[] {
  const porId = new Map(contratos.map((c) => [c.id, c]));
  const porChave = new Map(registos.map((p) => [chaveDaMarca(p.contratoId, p.mes), p]));
  const chaves = new Set([...porChave.keys(), ...Object.keys(marcas)]);
  const fora: Pagamento[] = [];
  for (const chave of chaves) {
    const [contratoId, mes] = chave.split("|");
    const c = porId.get(contratoId);
    if (!c || !mes || !foraPelaCessacao(c, mes)) continue;
    const registo = porChave.get(chave);
    const marca = marcas[chave];
    const data = marca ? (marca.tipo === "recebida" ? marca.data : undefined) : registo?.data;
    if (!data) continue;
    const { pelaRegra: _regra, ...base } = registo ?? {
      id: `${c.id}-${mes}`, contratoId: c.id, mes, estado: "pago" as const,
      rendaHabitacional: c.rendaHabitacional, provisaoDeConsumos: c.provisaoDeConsumos, taxaDeServicos: c.taxaDeServicos,
    };
    /* O retido já foi às Finanças: a empresa corrige-o com o recibo, e o que se
       devolve é o que entrou no banco. */
    fora.push(comARetencao(c, { ...base, data, estado: "pago" }));
  }
  return fora.sort((a, b) => a.mes.localeCompare(b.mes));
}
