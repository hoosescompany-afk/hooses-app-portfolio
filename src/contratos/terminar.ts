import type { Contrato, Dano, ParcelaDaCaucao } from "../dados/seed";
import type { Json } from "../lib/tiposDaBase";
import { erroDaBase, ligacao } from "../lib/supabase";
import { recarregarReservas } from "../reservas/loja";
import { idDoRascunhoDoContrato } from "../contratacao/rascunhos";
import type { RascunhoDeContrato } from "../contratacao/rascunhos";
import { eModeloDaHooses } from "../modelos/loja";
import { lugarDoContrato, lugarDoRegulamento } from "../modelos/lugares";
import { lerContratos, recarregarContratos } from "./loja";
import { recarregarMesesDeConsumos } from "../consumos/loja";
import { aoAcaso } from "../lib/nomesDosFicheiros";
import type { CessacaoLida, TextosDoContrato } from "./cessacao";
import { retencaoAntesDoTerco } from "./cessacao";

/** Terminar um contrato e desfazer a cessação, na base (caderno
 *  `docs/cadernos/2026-10-12-terminar-e-renovar.md`, secção 2; migrações
 *  `20261014172623_terminar_2_cessacao.sql` e seguintes). As regras correm
 *  primeiro na folha (`lerCessacao`, em `cessacao.ts`), e a base confere-as
 *  outra vez, com as mesmas palavras: grava a cessação, põe o `termina_em` do
 *  contrato e cancela as reservas que os titulares tinham na casa para depois
 *  do último dia, numa operação só. Depois lêem-se outra vez os contratos e as
 *  reservas, para a página que se abre a seguir já os ter, sem esperar pelo
 *  Realtime. */

export type ResultadoDaCessacao = { ok: true; canceladas: number } | { ok: false; razao: string };

export async function terminarContrato(contratoId: string, cessacao: CessacaoLida): Promise<ResultadoDaCessacao> {
  let canceladas = 0;
  try {
    const { data, error } = await ligacao().rpc("terminar_contrato", {
      cessacao: {
        contrato_id: contratoId,
        forma: cessacao.forma,
        comunicada_em: cessacao.comunicadaEm ?? null,
        meio: cessacao.meio ?? null,
        efeito_em: cessacao.efeitoEm,
        nota: cessacao.nota ?? null,
      },
    });
    if (error) return { ok: false, razao: erroDaBase(error) };
    canceladas = data ?? 0;
  } catch (causa) {
    return { ok: false, razao: erroDaBase(causa) };
  }
  await Promise.all([recarregarContratos(), canceladas > 0 ? recarregarReservas() : Promise.resolve()]);
  return { ok: true, canceladas };
}

/** Desfaz a cessação em vigor de um contrato, até ao dia em que produz efeito.
 *  Fica na base, marcada como desfeita, com quem a desfez; as reservas que
 *  cancelou não voltam, que quem as tinha já foi avisado (como nos fechos). */
export async function desfazerCessacao(contratoId: string): Promise<{ ok: true } | { ok: false; razao: string }> {
  try {
    const { error } = await ligacao().rpc("desfazer_cessacao", { qual: contratoId });
    if (error) return { ok: false, razao: erroDaBase(error) };
  } catch (causa) {
    return { ok: false, razao: erroDaBase(causa) };
  }
  await recarregarContratos();
  return { ok: true };
}

/* --- A saída e a caução --------------------------------------------------------------
   As funções da base de `20261014190036_terminar_8_saida_e_caucao.sql`, uma por
   gesto, cada uma com a recusa em português. Nada se apaga: desfazer marca. Depois
   de cada uma lêem-se outra vez os contratos, que trazem a saída, a liquidação e
   as devoluções na mesma carga. */

export type Feito = { ok: true } | { ok: false; razao: string };

async function chamar(gesto: () => PromiseLike<{ error: unknown }>, comOsConsumos = false): Promise<Feito> {
  try {
    const { error } = await gesto();
    if (error) return { ok: false, razao: erroDaBase(error) };
  } catch (causa) {
    return { ok: false, razao: erroDaBase(causa) };
  }
  /* A liquidação e os acertos mudam também onde entraram os lançamentos dos
     consumos, que vivem na loja dos meses. */
  await Promise.all([recarregarContratos(), ...(comOsConsumos ? [recarregarMesesDeConsumos()] : [])]);
  return { ok: true };
}

/** O dia em que a caução entrou, ou `null` para o tirar (só antes de liquidada). */
export const registarCaucaoRecebida = (contratoId: string, dia: string | null) =>
  chamar(() => ligacao().rpc("registar_caucao_recebida", { qual: contratoId, dia: dia as string }));

/** A saída, como a folha a escreve: regista-a, ou muda a que lá está. */
export type SaidaPedida = {
  chavesEm: string;
  chavesTodas: boolean;
  vistoriaEm?: string;
  presentes?: string;
  danos: Dano[];
  nota?: string;
};

export const registarSaida = (contratoId: string, saida: SaidaPedida) =>
  chamar(() => ligacao().rpc("registar_saida", {
    saida: {
      contrato_id: contratoId,
      chaves_em: saida.chavesEm,
      chaves_todas: saida.chavesTodas,
      vistoria_em: saida.vistoriaEm ?? null,
      presentes: saida.presentes ?? null,
      danos: saida.danos as unknown as Json,
      nota: saida.nota ?? null,
    },
  }));

export const desfazerSaida = (contratoId: string) =>
  chamar(() => ligacao().rpc("desfazer_saida", { qual: contratoId }));

/** A liquidação, como a folha a escreve. */
export type LiquidacaoPedida = {
  liquidadaEm: string;
  parcelas: ParcelaDaCaucao[];
  congelado: number;
  congeladoAte?: string;
  congeladoMotivo?: string;
  devolverAte?: string;
  nota?: string;
};

export const liquidarCaucao = (contratoId: string, l: LiquidacaoPedida) =>
  chamar(() => ligacao().rpc("liquidar_caucao", {
    liquidacao: {
      contrato_id: contratoId,
      liquidada_em: l.liquidadaEm,
      parcelas: l.parcelas as unknown as Json,
      congelado: l.congelado,
      congelado_ate: l.congeladoAte ?? null,
      congelado_motivo: l.congeladoMotivo ?? null,
      devolver_ate: l.devolverAte ?? null,
      nota: l.nota ?? null,
    },
  }), true);

export const desfazerLiquidacao = (contratoId: string) =>
  chamar(() => ligacao().rpc("desfazer_liquidacao", { qual: contratoId }), true);

/** Uma parte da caução com que a gestão ficou, no acerto simples. */
export type ParteRetida = { tipo: ParcelaDaCaucao["tipo"]; valor: number; descricao: string; motivo: string; mes?: string };

/** O acerto simples: o que se devolveu e o que se reteve desta vez. Sem
 *  liquidação, a base fá-la, sem consumos nem congelado; uma caução que entrou já
 *  arrumada refaz-se, e uma por confirmar dá-se por recebida no início do
 *  contrato. O que sobrar fica por devolver, para outra vez. */
export const acertarCaucao = (contratoId: string, a: {
  em: string; devolvido: number; retido: ParteRetida[]; motivo?: string; nota?: string; encerrar: boolean;
}) => chamar(() => ligacao().rpc("acertar_caucao", {
  acerto: {
    contrato_id: contratoId, em: a.em, devolvido: a.devolvido, retido: a.retido as unknown as Json,
    motivo: a.motivo ?? null, nota: a.nota ?? null, encerrar: a.encerrar,
  },
}), true);

/** Desfaz as devoluções, a liquidação e o caso, de uma vez. */
export const recomecarCaucao = (contratoId: string) =>
  chamar(() => ligacao().rpc("recomecar_caucao", { qual: contratoId }), true);

/** Dá o caso por encerrado, ou reabre-o. Não mexe em dinheiro. */
export const encerrarCaso = (contratoId: string, nota: string) =>
  chamar(() => ligacao().rpc("encerrar_caso", { qual: contratoId, escrita: nota }));
export const reabrirCaso = (contratoId: string) =>
  chamar(() => ligacao().rpc("reabrir_caso", { qual: contratoId }));

/** Um acerto do valor congelado (caderno das contas do excedente, decisão 13):
 *  a base soma os consumos que esperam pela caução; `liberta` devolve também o
 *  que sobra do congelado, e a caução deixa de receber excedentes. */
export const fazerAcertoDoCongelado = (contratoId: string, acerto: { em: string; liberta: boolean; nota?: string }) =>
  chamar(() => ligacao().rpc("fazer_acerto_do_congelado", {
    contrato: contratoId,
    acerto: { feito_em: acerto.em, liberta: acerto.liberta, nota: acerto.nota ?? null },
  }), true);

/** Manter o valor congelado depois do prazo, até outro dia, com o motivo. */
export const manterCongelado = (contratoId: string, ate: string, motivo: string) =>
  chamar(() => ligacao().rpc("mudar_congelado", { qual: contratoId, mudanca: { congelado_ate: ate, nota: motivo } }));

/** Desfaz o último acerto do valor congelado. */
export const desfazerAcerto = (contratoId: string) =>
  chamar(() => ligacao().rpc("desfazer_acerto_do_congelado", { contrato: contratoId }), true);

export const registarDevolucao = (contratoId: string, d: { data: string; valor: number; nota?: string }) =>
  chamar(() => ligacao().rpc("registar_devolucao", {
    devolucao: { contrato_id: contratoId, data: d.data, valor: d.valor, nota: d.nota ?? null },
  }));

export const desfazerDevolucao = (devolucaoId: string) =>
  chamar(() => ligacao().rpc("desfazer_devolucao", { qual: devolucaoId }));

/** Um pagamento de uma dívida do contrato fora das rendas (decisão 14): a da
 *  saída (o que a liquidação deixou para lá da caução) ou a de consumos, em
 *  parte ou por inteiro. Numa dívida de consumos a menos, é a devolução, e a base
 *  guarda-a a menos. */
export const registarPagamentoDeDivida = (
  contratoId: string, p: { origem: "saida" | "consumos"; data: string; valor: number; nota?: string },
) => chamar(() => ligacao().rpc("registar_pagamento_de_divida", {
  pagamento: { contrato_id: contratoId, origem: p.origem, data: p.data, valor: p.valor, nota: p.nota ?? null },
}));

/** Acerta a diferença a devolver dos consumos com a dívida da saída, no dia
 *  dado: o menor dos dois fica devolvido de um lado e pago do outro, num par de
 *  registos que se desfaz junto (`desfazerPagamentoDeDivida`). */
export const acertarAsDividas = (contratoId: string, data: string) =>
  chamar(() => ligacao().rpc("acertar_as_dividas", { contrato: contratoId, acerto: { data } }));

export const desfazerPagamentoDeDivida = (pagamentoId: string) =>
  chamar(() => ligacao().rpc("desfazer_pagamento_de_divida", { qual: pagamentoId }));

/* --- A renovação por aditamento e a comunicação às Finanças ----------------------------
   As funções da base de `20261028120105_alertas_legais_1.sql` (caderno
   `docs/cadernos/2026-10-28-alertas-legais.md`, decisões 1, 2 e 6). As regras correm
   primeiro na folha (`problemaDaRenovacao` e `problemaDaComunicacao`, em
   `gestao/alertasLegais.ts`), e a base confere-as outra vez, com as mesmas palavras. */

/** O id de uma renovação por aditamento: "ca-" e dez símbolos ao acaso, como a
 *  base pede. A folha fixa-o ao abrir, para um "Registar" repetido depois de uma
 *  resposta perdida não criar outra renovação: a base aceita a repetição igual. */
export const novoIdDaRenovacao = () => `ca-${aoAcaso(10)}`;

/** Se a renovação já está na loja como se mandou: a mesma que a base aceita
 *  como repetição (`registar_renovacao`). */
/** Se a loja já tem a renovação como se mandou: a folha reconhece por ela a sua
 *  própria renovação, gravada por um "Registar" cuja resposta se perdeu. */
export const renovacaoGravada = (anteriorId: string, novoId: string, aditamento: string, novoFim: string) =>
  lerContratos().contratos.some((c) => c.id === novoId && c.renovaDe === anteriorId
    && c.aditamentoEm === aditamento && c.fim === novoFim);

/** Regista a renovação por aditamento (decisão 2): um contrato novo, `novoId`,
 *  que continua o anterior, com a mesma unidade, os mesmos titulares e as mesmas
 *  condições, do dia a seguir ao prazo até `novoFim`, e a caução a passar pela
 *  regra de sempre. Os consumos lêem-se outra vez, que um mês fechado pode mudar
 *  de renda com o contrato novo.
 *
 *  Uma falha que não é uma recusa da base (a rede, sobretudo) pode ter chegado
 *  depois de a base gravar: lêem-se outra vez os contratos e, se a renovação lá
 *  estiver como se mandou, ficou. Sem ela, o "Registar" pode repetir-se com o
 *  mesmo id. */
export async function registarRenovacao(
  anteriorId: string,
  novoId: string,
  aditamento: string,
  novoFim: string,
): Promise<Feito> {
  let falha: unknown = null;
  try {
    const { error } = await ligacao().rpc("registar_renovacao", {
      anterior: anteriorId, novo: novoId, aditamento, novo_fim: novoFim,
    });
    falha = error;
  } catch (causa) {
    falha = causa ?? {};
  }
  if (falha) {
    const recusa = (falha as { code?: string }).code === "P0001";
    if (!recusa) {
      await recarregarContratos();
      if (renovacaoGravada(anteriorId, novoId, aditamento, novoFim)) {
        await recarregarMesesDeConsumos();
        return { ok: true };
      }
    }
    return { ok: false, razao: erroDaBase(falha) };
  }
  await Promise.all([recarregarContratos(), recarregarMesesDeConsumos()]);
  return { ok: true };
}

/** O dia em que se comunicou o contrato às Finanças (ou, numa renovação por
 *  aditamento, a alteração), ou `null` para o tirar. Fecha os alertas da
 *  comunicação. */
export const registarComunicacaoAsFinancas = (contratoId: string, dia: string | null) =>
  chamar(() => ligacao().rpc("registar_comunicacao_as_financas", { qual: contratoId, dia: dia as string }));

/** Se o contrato se renova sozinho no termo: com ela, calam-se os alertas da
 *  renovação. A app continua a acabar o contrato no termo. */
export const mudarRenovacaoAutomatica = (contratoId: string, sim: boolean) =>
  chamar(() => ligacao().rpc("mudar_renovacao_automatica", { qual: contratoId, sim }));

/** Se a empresa arrendatária retém IRS na fonte neste contrato (a dispensa do
 *  art. 101.º-B é do senhorio). Conta para todos os meses do contrato. */
export const mudarRetencaoDoContrato = (contratoId: string, retem: boolean) =>
  chamar(() => ligacao().rpc("mudar_retencao_do_contrato", { qual: contratoId, retem }));

/** De que textos se lêem as regras do fim de um contrato (`TextosDoContrato`):
 *  os que o documento usou.
 *
 *  - Um contrato que saiu de um rascunho escreveu-se com os modelos que o
 *    rascunho fixou ao gerar-se (`RascunhoDeContrato.modelos`); um gerado antes
 *    de os guardar, com os da Hooses, como o documento o lê.
 *  - Os da demonstração e os importados contam como escritos com os da Hooses,
 *    como o caderno pede (secção 4): nada diz o contrário, e a folha di-lo num
 *    importado.
 *  - O 10.2 do quarto conta-se pelo dia em que o rascunho gerou o documento
 *    (`retencaoAntesDoTerco`): a caução inteira antes do terço só nos gerados
 *    com o modelo da Hooses a partir de 18 de novembro de 2026.
 *
 *  - Uma renovação por aditamento é o mesmo contrato do anterior, com outra data
 *    de termo, e não tem documento seu: lê os textos do contrato de que vem,
 *    subindo pelo `renovaDe` enquanto houver aditamento. Para isso precisa dos
 *    `contratos` (os da organização, ou ao menos os da cadeia); sem eles, lê-se
 *    como um contrato da Hooses, como antes.
 *
 *  O lugar de três ou mais titulares (um importado) é o de dois, como no
 *  documento (`lugarDoContrato`); com uma empresa arrendatária é o da empresa,
 *  seja quantos forem os residentes, e os textos dizem-no (`empresa`), para as
 *  regras do fim lerem as cláusulas desse modelo. */
export function textosDoContrato(
  esteContrato: Pick<Contrato, "id" | "titulares" | "origem" | "renovaDe" | "aditamentoEm" | "empresa">,
  tipo: "quarto" | "casa",
  rascunhos: readonly RascunhoDeContrato[],
  contratos: readonly Pick<Contrato, "id" | "titulares" | "origem" | "renovaDe" | "aditamentoEm" | "empresa">[] = [],
): TextosDoContrato {
  let contrato = esteContrato;
  /* Pela cadeia acima, sem voltar a um contrato já visto. */
  for (const vistos = new Set([contrato.id]); contrato.aditamentoEm && contrato.renovaDe;) {
    const anterior = contratos.find((c) => c.id === contrato.renovaDe);
    if (!anterior || vistos.has(anterior.id)) break;
    vistos.add(anterior.id);
    contrato = anterior;
  }
  const rascunhoId = idDoRascunhoDoContrato(contrato.id);
  const origem = rascunhoId ? rascunhos.find((r) => r.id === rascunhoId) : undefined;
  const fixados = origem?.modelos ?? {};
  const titulares = contrato.titulares.length;
  const importado = contrato.origem === "importado";
  const contratoDaHooses = eModeloDaHooses(lugarDoContrato(tipo, titulares, Boolean(contrato.empresa)), fixados);
  return {
    tipo,
    titulares,
    importado,
    /* Do contrato que tem os textos: um aditamento continua o contrato com a
       mesma empresa. */
    empresa: Boolean(contrato.empresa),
    contratoDaHooses,
    regulamentoDaHooses: eModeloDaHooses(lugarDoRegulamento(tipo), fixados),
    /* O 10.2 que se assinou, pelo dia em que o documento se gerou: um aditamento
       lê o do contrato de que vem, que é o que tem os textos. */
    retencaoAntesDoTerco: retencaoAntesDoTerco({ contratoDaHooses, importado, geradoEm: origem?.geradoEm }),
  };
}
