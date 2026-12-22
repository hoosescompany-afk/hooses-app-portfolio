import type {
  AcertoDoCongelado, Cessacao, ContactoDeEmergencia, Contrato, Dano, Devolucao, Documento, DocumentoDeIdentificacao,
  Inquilino, Liquidacao, OrigemDoDano, Pagamento, PagamentoDeDivida, ParcelaDaCaucao, ReciboDeRenda, Saida,
  TipoDaParcela,
} from "../dados/seed";
import { estadoDoPagamento } from "../dados/seed";
import { isoLocal } from "../lib/formato";
import { json, limpo, numero, numeroOpcional, ouNull } from "../lib/linhas";
import type { Database } from "../lib/tiposDaBase";
import type { MarcaDoPagamento } from "../pagamentos/regra";

/** As pessoas e os contratos na base de dados e na app: as linhas das tabelas
 *  da migração `20261012204304_pessoas_e_contratos.sql` e os objetos que a app
 *  sempre leu (`Inquilino`, `Contrato`, `Pagamento`, `ReciboDeRenda`,
 *  `Documento`, as marcas, a saída e a liquidação da caução). Num sítio só,
 *  nos dois sentidos, como `casas/naBase.ts`. */

type Tabelas = Database["public"]["Tables"];
type Linha<T extends keyof Tabelas> = Tabelas[T]["Row"];
/* Os acertos do congelado e os pagamentos das dívidas lêem-se sem quem os
   registou nem quem os desfez: o inquilino lê estas linhas, e a base só lhe dá
   as outras colunas (`COLUNAS_DOS_ACERTOS`, em `contratos/loja.ts`). */
type LinhaDoAcerto = Omit<Linha<"acertos_do_congelado">, "registado_por" | "desfeito_por">;
type LinhaDoPagamentoDeDivida = Omit<Linha<"pagamentos_de_dividas">, "registado_por" | "desfeito_por">;

/* --- Da base para a app ------------------------------------------------------- */

export function inquilinoDaLinha(l: Linha<"inquilinos">): Inquilino {
  return limpo<Inquilino>({
    id: l.id,
    nome: l.nome,
    email: l.email,
    telemovel: l.telemovel,
    fotografia: l.fotografia ?? undefined,
    nif: l.nif ?? undefined,
    documento: (l.documento ?? undefined) as DocumentoDeIdentificacao | undefined,
    emergencia: (l.emergencia ?? undefined) as ContactoDeEmergencia | undefined,
    estadoCivil: l.estado_civil ?? undefined,
    naturalidade: l.naturalidade ?? undefined,
    dataNascimento: l.data_nascimento ?? undefined,
  });
}

export function contratoDaLinha(l: Linha<"contratos">, titulares: string[], cessacao?: Cessacao): Contrato {
  return limpo<Contrato>({
    id: l.id,
    unidadeId: l.unidade_id,
    titulares,
    inicio: l.inicio,
    fim: l.fim,
    terminaEm: l.termina_em ?? undefined,
    cessacao,
    rendaHabitacional: numero(l.renda_habitacional),
    provisaoDeConsumos: numero(l.provisao_de_consumos),
    taxaDeServicos: numero(l.taxa_de_servicos),
    caucao: numero(l.caucao),
    renovaDe: l.renova_de ?? undefined,
    caucaoRecebidaEm: l.caucao_recebida_em ?? undefined,
    caucaoDevolvida: (l.caucao_devolvida ?? undefined) as Contrato["caucaoDevolvida"],
    comunicadoAsFinancas: l.comunicado_as_financas ?? undefined,
    aditamentoEm: l.aditamento_em ?? undefined,
    renovaAutomaticamente: l.renova_automaticamente ? true : undefined,
    empresa: l.empresa_id ?? undefined,
    retemNaFonte: l.empresa_id && l.retem_na_fonte ? true : undefined,
    origem: (l.origem ?? undefined) as Contrato["origem"],
    celebradoEm: l.celebrado_em ?? undefined,
    importadoEm: l.importado_em ?? undefined,
    ficheiro: (l.ficheiro ?? undefined) as Contrato["ficheiro"],
    /* Só se lê: a base escreve-o quando o contrato entra, e `contratoParaLinha`
       não o manda. */
    criadoEm: l.criado_em,
  });
}

/** A cessação em vigor de um contrato (a loja só lê as que não foram
 *  desfeitas). Quem a registou e quando a desfizeram ficam na base. */
export function cessacaoDaLinha(l: Linha<"cessacoes">): Cessacao {
  return limpo<Cessacao>({
    id: l.id,
    forma: l.forma as Cessacao["forma"],
    comunicadaEm: l.comunicada_em ?? undefined,
    meio: (l.meio ?? undefined) as Cessacao["meio"],
    efeitoEm: l.efeito_em,
    nota: l.nota ?? undefined,
    registadaEm: isoLocal(new Date(l.registada_em)),
    caucaoVoltou: l.caucao_voltou ? true : undefined,
  });
}

/* Os danos e as parcelas vêm em `jsonb`, escritos pela app e conferidos pelas
   funções da base: lêem-se na mesma com desconfiança, e o que não se perceber
   fica de fora, em vez de rebentar a página. */
const objetos = (v: unknown): Record<string, unknown>[] =>
  (Array.isArray(v)
    ? v.filter((x): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x))
    : []);
const texto = (v: unknown) => (typeof v === "string" && v.trim() !== "" ? v : undefined);
const euro = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const ORIGENS: readonly OrigemDoDano[] = ["recheio", "tarifario", "mao"];
const TIPOS: readonly TipoDaParcela[] = ["renda", "preaviso", "penal", "dano", "limpeza", "consumos", "encargos", "outra"];

function danoDoJson(d: Record<string, unknown>, i: number): Dano | null {
  const descricao = texto(d.descricao);
  const valor = euro(d.valor);
  const origem = ORIGENS.find((o) => o === d.origem);
  if (!descricao || valor === undefined || !origem) return null;
  const soma = typeof d.soma === "object" && d.soma !== null ? d.soma as Record<string, unknown> : null;
  const artigo = soma ? texto(soma.artigo) : undefined;
  const valorDoArtigo = soma ? euro(soma.valor) : undefined;
  return limpo<Dano>({
    id: texto(d.id) ?? `d${i + 1}`,
    origem,
    descricao,
    referencia: euro(d.referencia),
    acrescimo: euro(d.acrescimo),
    soma: artigo && valorDoArtigo !== undefined ? { artigo, valor: valorDoArtigo } : undefined,
    valor,
  });
}

function parcelaDoJson(p: Record<string, unknown>, i: number): ParcelaDaCaucao | null {
  const descricao = texto(p.descricao);
  const valor = euro(p.valor);
  const tipo = TIPOS.find((t) => t === p.tipo);
  if (!descricao || valor === undefined || !tipo) return null;
  const mes = texto(p.mes);
  return limpo<ParcelaDaCaucao>({
    id: texto(p.id) ?? `p${i + 1}`,
    tipo,
    descricao,
    valor,
    base: texto(p.base),
    mes: mes && /^\d{4}-\d{2}$/.test(mes) ? mes : undefined,
    motivo: texto(p.motivo),
    lancamentos: Array.isArray(p.lancamentos)
      ? p.lancamentos.map(Number).filter((n) => Number.isInteger(n) && n > 0)
      : undefined,
  });
}

/** A saída em vigor de um contrato (a loja só lê as que não foram desfeitas). */
export function saidaDaLinha(l: Linha<"saidas">): Saida {
  return limpo<Saida>({
    id: l.id,
    chavesEm: l.chaves_em,
    chavesTodas: l.chaves_todas,
    vistoriaEm: l.vistoria_em ?? undefined,
    presentes: l.presentes ?? undefined,
    danos: objetos(l.danos).map(danoDoJson).filter((d): d is Dano => d !== null),
    nota: l.nota ?? undefined,
    registadaEm: isoLocal(new Date(l.mudada_em)),
  });
}

/** A liquidação em vigor da caução de um contrato, com os acertos do valor
 *  congelado que estão em vigor, pela ordem em que se fizeram. As colunas do
 *  acerto e da dívida paga da própria liquidação ficaram sem uso desde as
 *  contas do excedente: o que tinham passou às tabelas novas. */
export function liquidacaoDaLinha(l: Linha<"liquidacoes">, acertos: readonly LinhaDoAcerto[] = []): Liquidacao {
  return limpo<Liquidacao>({
    id: l.id,
    liquidadaEm: l.liquidada_em,
    parcelas: objetos(l.parcelas).map(parcelaDoJson).filter((p): p is ParcelaDaCaucao => p !== null),
    congelado: numero(l.congelado),
    congeladoAte: l.congelado_ate ?? undefined,
    congeladoMotivo: l.congelado_motivo ?? undefined,
    acertos: acertos
      .filter((a) => a.liquidacao_id === l.id)
      .sort((a, b) => a.registado_em.localeCompare(b.registado_em) || a.id - b.id)
      .map(acertoDaLinha),
    devolverAte: l.devolver_ate ?? undefined,
    nota: l.nota ?? undefined,
    registadaEm: isoLocal(new Date(l.registada_em)),
  });
}

/** Um acerto em vigor do valor congelado. */
export function acertoDaLinha(a: LinhaDoAcerto): AcertoDoCongelado {
  return limpo<AcertoDoCongelado>({
    id: a.id, em: a.feito_em, excedente: numero(a.excedente), liberta: a.liberta, nota: a.nota ?? undefined,
  });
}

/** Um pagamento em vigor de uma dívida do contrato. */
export function pagamentoDeDividaDaLinha(d: LinhaDoPagamentoDeDivida): PagamentoDeDivida {
  return limpo<PagamentoDeDivida>({
    id: d.id, origem: d.origem === "consumos" ? "consumos" : "saida", data: d.data, valor: numero(d.valor),
    nota: d.nota ?? undefined, compensa: d.compensa ?? undefined,
  });
}

/** Uma devolução em vigor da caução de um contrato. */
/** O caso de um contrato, como a gestão o deixou (`Contrato.caso`). */
export function casoDaLinha(l: Linha<"casos_dos_contratos">): NonNullable<Contrato["caso"]> {
  return {
    ...(l.encerrado_em ? { encerradoEm: l.encerrado_em } : {}),
    ...(l.motivo ? { motivo: l.motivo } : {}),
    ...(l.nota ? { nota: l.nota } : {}),
    ...(l.sem_consumos ? { semConsumos: true as const } : {}),
  };
}

export function devolucaoDaLinha(l: Linha<"devolucoes_de_caucao">): Devolucao {
  return limpo<Devolucao>({ id: l.id, data: l.data, valor: numero(l.valor), nota: l.nota ?? undefined });
}

/** O estado conta-se para hoje (`estadoDoPagamento`), como no seed; a regra do
 *  dia 8 volta a contá-lo para o dia da vista. */
export function pagamentoDaLinha(l: Linha<"pagamentos">, hoje = new Date()): Pagamento {
  const p = limpo<Omit<Pagamento, "estado">>({
    id: l.id,
    contratoId: l.contrato_id,
    mes: l.mes,
    rendaHabitacional: numero(l.renda_habitacional),
    provisaoDeConsumos: numero(l.provisao_de_consumos),
    taxaDeServicos: numero(l.taxa_de_servicos),
    acertoDeConsumos: numeroOpcional(l.acerto_de_consumos),
    data: l.data ?? undefined,
    referencia: l.referencia ?? undefined,
  });
  return { ...p, estado: estadoDoPagamento(p, hoje) };
}

export function reciboDaLinha(l: Linha<"recibos">): ReciboDeRenda {
  return {
    id: l.id,
    contratoId: l.contrato_id,
    numero: l.numero,
    emitidoEm: l.emitido_em,
    inicio: l.inicio,
    fim: l.fim,
    valor: numero(l.valor),
    ficheiro: l.ficheiro as ReciboDeRenda["ficheiro"],
  };
}

export function documentoDaLinha(l: Linha<"documentos">): Documento {
  return limpo<Documento>({
    id: l.id,
    familia: l.familia as Documento["familia"],
    nome: l.nome,
    clausula: l.clausula ?? undefined,
    descricao: l.descricao,
    emitidoEm: l.emitido_em ?? undefined,
    ficheiro: (l.ficheiro ?? undefined) as Documento["ficheiro"],
    ligacao: l.ligacao ?? undefined,
    campos: (l.campos ?? undefined) as Documento["campos"],
    casaId: l.casa_id ?? undefined,
    contratoId: l.contrato_id ?? undefined,
  });
}

export const marcaDaLinha = (l: Linha<"marcas_de_pagamento">): MarcaDoPagamento =>
  (l.tipo === "recebida" && l.data ? { tipo: "recebida", data: l.data } : { tipo: "atraso" });

/* --- Da app para a base ------------------------------------------------------- */

export const inquilinoParaLinha = (i: Inquilino, organizacaoId: string) => ({
  id: i.id,
  organizacao_id: organizacaoId,
  nome: i.nome,
  email: i.email,
  telemovel: i.telemovel,
  fotografia: ouNull(i.fotografia),
  nif: ouNull(i.nif),
  documento: json(i.documento),
  emergencia: json(i.emergencia),
  estado_civil: ouNull(i.estadoCivil),
  naturalidade: ouNull(i.naturalidade),
  data_nascimento: ouNull(i.dataNascimento),
});

export const contratoParaLinha = (c: Contrato, organizacaoId: string) => ({
  id: c.id,
  organizacao_id: organizacaoId,
  unidade_id: c.unidadeId,
  inicio: c.inicio,
  fim: c.fim,
  renda_habitacional: c.rendaHabitacional,
  provisao_de_consumos: c.provisaoDeConsumos,
  taxa_de_servicos: c.taxaDeServicos,
  caucao: c.caucao,
  renova_de: ouNull(c.renovaDe),
  caucao_recebida_em: ouNull(c.caucaoRecebidaEm),
  caucao_devolvida: json(c.caucaoDevolvida),
  comunicado_as_financas: ouNull(c.comunicadoAsFinancas),
  /* O dia do aditamento só o escreve `registar_renovacao`: aqui vai para a
     demonstração, que escreve as linhas como são. A renovação automática vai
     também na importação (`privado.gravar_contrato`). */
  aditamento_em: ouNull(c.aditamentoEm),
  renova_automaticamente: c.renovaAutomaticamente ?? false,
  empresa_id: ouNull(c.empresa),
  /* A retenção na fonte: sem ela dita, num contrato com empresa, a base põe a
     do contrato que este renova com a mesma empresa, ou a da empresa
     (`privado.gravar_contrato`). */
  retem_na_fonte: c.empresa ? (c.retemNaFonte ? true : undefined) : false,
  origem: ouNull(c.origem),
  celebrado_em: ouNull(c.celebradoEm),
  importado_em: ouNull(c.importadoEm),
  ficheiro: json(c.ficheiro),
});

/** Os titulares de um contrato, um por linha, pela ordem. */
export const titularesParaLinhas = (c: Contrato, organizacaoId: string) =>
  c.titulares.map((inquilinoId, i) => ({
    contrato_id: c.id, inquilino_id: inquilinoId, organizacao_id: organizacaoId, ordem: i + 1,
  }));

export const pagamentoParaLinha = (p: Pagamento, organizacaoId: string) => ({
  id: p.id,
  organizacao_id: organizacaoId,
  contrato_id: p.contratoId,
  mes: p.mes,
  renda_habitacional: p.rendaHabitacional,
  provisao_de_consumos: p.provisaoDeConsumos,
  taxa_de_servicos: p.taxaDeServicos,
  acerto_de_consumos: ouNull(p.acertoDeConsumos),
  data: ouNull(p.data),
  referencia: ouNull(p.referencia),
});

export const reciboParaLinha = (r: ReciboDeRenda, organizacaoId: string) => ({
  id: r.id,
  organizacao_id: organizacaoId,
  contrato_id: r.contratoId,
  numero: r.numero,
  emitido_em: r.emitidoEm,
  inicio: r.inicio,
  fim: r.fim,
  valor: r.valor,
  ficheiro: json(r.ficheiro),
});

export const documentoParaLinha = (d: Documento, organizacaoId: string) => ({
  id: d.id,
  organizacao_id: organizacaoId,
  familia: d.familia,
  nome: d.nome,
  clausula: ouNull(d.clausula),
  descricao: d.descricao,
  emitido_em: ouNull(d.emitidoEm),
  ficheiro: json(d.ficheiro),
  ligacao: ouNull(d.ligacao),
  campos: json(d.campos),
  casa_id: ouNull(d.casaId),
  contrato_id: ouNull(d.contratoId),
});
