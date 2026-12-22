import type {
  CamaDoQuarto, Casa, CasaDeBanhoDoQuarto, CertificadoEnergetico, Consumo, DocumentoDeIdentificacao, ExteriorDoQuarto,
  LicencaDeUtilizacao, Proprietario, Regime, RegrasDaCasa, TipoDeEspaco, TipoDeUnidade, Unidade, Zona,
} from "../dados/seed";
import { consumosDaCasa } from "../dados/seed";
import type { InvestimentoDaCasa } from "../investimento/modelo";
import { json, limpo, ouNull } from "../lib/linhas";
import type { Database } from "../lib/tiposDaBase";
import type { Camada, DadosDasCasas, EstadoDasCasas } from "./operacoes";

/** As casas na base de dados e na app: as linhas das tabelas (`casas`,
 *  `unidades`, `zonas`, `proprietarios`, `casa_proprietarios`, `investimentos`,
 *  na migração `20261012201007_casas.sql`) e os objetos que a app sempre leu
 *  (`Casa`, `Unidade`, `Zona`, `Proprietario`, `InvestimentoDaCasa`). Num sítio
 *  só, nos dois sentidos, para a ida e a volta darem o mesmo objeto.
 *
 *  **O que a base guarda vazio não existe no objeto**: uma coluna a `null` é um
 *  campo que não está lá, como sempre foi na app ("Por preencher"), e um campo
 *  que não está lá vai para a base como `null`. */

type Tabelas = Database["public"]["Tables"];
type Linha<T extends keyof Tabelas> = Tabelas[T]["Row"];

/* --- Da base para a app ------------------------------------------------------- */

export function casaDaLinha(l: Linha<"casas">, proprietarios: string[]): Casa {
  return limpo<Casa>({
    id: l.id,
    nome: l.nome,
    morada: l.morada,
    codigoPostal: l.codigo_postal,
    localidade: l.localidade,
    concelho: l.concelho,
    distrito: l.distrito,
    tipologia: l.tipologia,
    regime: l.regime as Regime,
    proprietarios,
    contaDaRenda: { iban: l.conta_iban, titular: l.conta_titular },
    identificacaoPredial: l.identificacao_predial ?? undefined,
    certificadoEnergetico: (l.certificado_energetico ?? undefined) as CertificadoEnergetico | undefined,
    licencaDeUtilizacao: (l.licenca_de_utilizacao ?? undefined) as LicencaDeUtilizacao | undefined,
    chaveDoRegulamento: l.chave_do_regulamento,
    regras: (l.regras ?? undefined) as Partial<RegrasDaCasa> | undefined,
    consumos: l.consumos as Consumo[],
    acertoDesde: l.acerto_desde?.slice(0, 7) ?? undefined,
  });
}

export function unidadeDaLinha(l: Linha<"unidades">): Unidade {
  return limpo<Unidade>({
    id: l.id,
    casaId: l.casa_id,
    tipo: l.tipo as TipoDeUnidade,
    nome: l.nome,
    rendaHabitacional: Number(l.renda_habitacional),
    provisaoDeConsumos: Number(l.provisao_de_consumos),
    taxaDeServicos: Number(l.taxa_de_servicos),
    plafondDeConsumo: Number(l.plafond_de_consumo),
    area: l.area === null ? undefined : Number(l.area),
    casaDeBanho: (l.casa_de_banho ?? undefined) as CasaDeBanhoDoQuarto | undefined,
    cama: (l.cama ?? undefined) as CamaDoQuarto | undefined,
    exterior: (l.exterior ?? undefined) as ExteriorDoQuarto | undefined,
    mobilado: l.mobilado ?? undefined,
  });
}

export function zonaDaLinha(l: Omit<Linha<"zonas">, "organizacao_id">): Zona {
  return limpo<Zona>({
    id: l.id,
    casaId: l.casa_id,
    nome: l.nome,
    icone: l.icone,
    blocos: l.blocos ?? [],
    passo: l.passo ?? undefined,
    abre: l.abre ?? undefined,
    fecha: l.fecha ?? undefined,
    nota: l.nota ?? undefined,
    tipo: l.tipo as Zona["tipo"],
    reservavel: l.reservavel,
    limite: (l.limite ?? undefined) as Zona["limite"],
    antecedenciaMaxima: l.antecedencia_maxima ?? undefined,
    tipoDeEspaco: l.tipo_de_espaco as TipoDeEspaco,
    descricao: l.descricao ?? undefined,
    localizacao: l.localizacao ?? undefined,
    tem: l.tem ?? [],
    capacidade: l.capacidade ?? undefined,
  });
}

export function proprietarioDaLinha(l: Linha<"proprietarios">): Proprietario {
  return limpo<Proprietario>({
    id: l.id,
    nome: l.nome,
    nif: l.nif ?? undefined,
    estadoCivil: l.estado_civil ?? undefined,
    naturalidade: l.naturalidade ?? undefined,
    dataNascimento: l.data_nascimento ?? undefined,
    documento: (l.documento ?? undefined) as DocumentoDeIdentificacao | undefined,
    morada: l.morada ?? undefined,
    email: l.email,
    telemovel: l.telemovel,
    conjuge: (l.conjuge ?? undefined) as Proprietario["conjuge"],
  });
}

/** O investimento de uma casa. A coluna antiga `credito` fica de fora: os créditos
 *  vivem na tabela `creditos` desde 30 de outubro de 2026 (`creditos/naBase.ts`),
 *  e a coluna fica na base, sem uso, até se esvaziar. */
export function investimentoDaLinha(l: Linha<"investimentos">): InvestimentoDaCasa {
  return limpo<InvestimentoDaCasa>({
    compra: (l.compra ?? undefined) as InvestimentoDaCasa["compra"],
    aquisicao: (l.aquisicao ?? undefined) as InvestimentoDaCasa["aquisicao"],
    area: l.area === null ? undefined : Number(l.area),
    avaliacao: (l.avaliacao ?? undefined) as InvestimentoDaCasa["avaliacao"],
  });
}

/** As quatro listas da casa configurável, montadas das linhas como vêm da base,
 *  pela ordem delas. Os donos de cada casa vêm da tabela de ligação, pela ordem
 *  do contrato. */
export function dadosDasLinhas(linhas: {
  casas: Linha<"casas">[];
  unidades: Linha<"unidades">[];
  zonas: Linha<"zonas">[];
  proprietarios: Linha<"proprietarios">[];
  donos: Linha<"casa_proprietarios">[];
}): DadosDasCasas {
  const donosDe = (casaId: string) =>
    linhas.donos.filter((d) => d.casa_id === casaId).sort((a, b) => a.ordem - b.ordem).map((d) => d.proprietario_id);
  return {
    casas: linhas.casas.map((c) => casaDaLinha(c, donosDe(c.id))),
    unidades: linhas.unidades.map(unidadeDaLinha),
    zonas: linhas.zonas.map(zonaDaLinha),
    proprietarios: linhas.proprietarios.map(proprietarioDaLinha),
  };
}

/* --- Da app para a base ------------------------------------------------------- */

/** A ordem de cada objeto na lista dele, pelo id: a das linhas que já estão na
 *  base, para uma mudança não as reordenar, e a seguinte à maior para as novas. */
export type Ordens = Record<keyof DadosDasCasas, Map<string, number>>;

export const ordensVazias = (): Ordens => ({
  casas: new Map(), unidades: new Map(), zonas: new Map(), proprietarios: new Map(),
});

function ordemDe(ordens: Map<string, number>, id: string): number {
  const ja = ordens.get(id);
  if (ja !== undefined) return ja;
  const seguinte = Math.max(0, ...ordens.values()) + 1;
  ordens.set(id, seguinte);
  return seguinte;
}

export const casaParaLinha = (c: Casa, ordem: number) => ({
  id: c.id,
  nome: c.nome,
  morada: c.morada,
  codigo_postal: c.codigoPostal,
  localidade: c.localidade,
  concelho: c.concelho,
  distrito: c.distrito,
  tipologia: c.tipologia,
  regime: c.regime,
  conta_iban: c.contaDaRenda.iban,
  conta_titular: c.contaDaRenda.titular,
  identificacao_predial: ouNull(c.identificacaoPredial),
  certificado_energetico: json(c.certificadoEnergetico),
  licenca_de_utilizacao: json(c.licencaDeUtilizacao),
  chave_do_regulamento: c.chaveDoRegulamento,
  regras: json(c.regras),
  consumos: consumosDaCasa(c),
  ordem,
  /* Não é coluna: a base escreve-os na tabela de ligação, por esta ordem. */
  proprietarios: c.proprietarios,
});

export const unidadeParaLinha = (u: Unidade, ordem: number) => ({
  id: u.id,
  casa_id: u.casaId,
  tipo: u.tipo,
  nome: u.nome,
  renda_habitacional: u.rendaHabitacional,
  provisao_de_consumos: u.provisaoDeConsumos,
  taxa_de_servicos: u.taxaDeServicos,
  plafond_de_consumo: u.plafondDeConsumo,
  area: ouNull(u.area),
  casa_de_banho: ouNull(u.casaDeBanho),
  cama: ouNull(u.cama),
  exterior: ouNull(u.exterior),
  mobilado: ouNull(u.mobilado),
  ordem,
});

export const zonaParaLinha = (z: Zona, ordem: number) => ({
  id: z.id,
  casa_id: z.casaId,
  nome: z.nome,
  icone: z.icone,
  tipo: z.tipo,
  reservavel: z.reservavel,
  blocos: z.blocos,
  passo: ouNull(z.passo),
  abre: ouNull(z.abre),
  fecha: ouNull(z.fecha),
  nota: ouNull(z.nota),
  limite: json(z.limite),
  antecedencia_maxima: ouNull(z.antecedenciaMaxima),
  tipo_de_espaco: z.tipoDeEspaco,
  descricao: ouNull(z.descricao),
  localizacao: ouNull(z.localizacao),
  tem: z.tem,
  capacidade: ouNull(z.capacidade),
  ordem,
});

export const proprietarioParaLinha = (p: Proprietario, ordem: number) => ({
  id: p.id,
  nome: p.nome,
  email: p.email,
  telemovel: p.telemovel,
  nif: ouNull(p.nif),
  estado_civil: ouNull(p.estadoCivil),
  naturalidade: ouNull(p.naturalidade),
  data_nascimento: ouNull(p.dataNascimento),
  documento: json(p.documento),
  morada: ouNull(p.morada),
  conjuge: json(p.conjuge),
  ordem,
});

/** A linha do investimento, sem a coluna antiga `credito`: o `upsert` do PostgREST
 *  só muda as colunas que leva, e a que lá estiver fica como estava. */
export const investimentoParaLinha = (casaId: string, organizacaoId: string, i: InvestimentoDaCasa) => ({
  casa_id: casaId,
  organizacao_id: organizacaoId,
  compra: json(i.compra),
  aquisicao: json(i.aquisicao),
  area: ouNull(i.area),
  avaliacao: json(i.avaliacao),
  atualizado_em: new Date().toISOString(),
});

/** A mudança que uma operação devolveu (a camada sobre o que está na base),
 *  como `gravar_casas_com_consumos` a pede: em cada lista, as linhas guardadas e os ids
 *  apagados. Dá ordem às novas, e regista-a em `ordens`.
 *
 *  **Os consumos de uma casa só vão quando mudam**, face às casas de `antes` (o que
 *  está em memória), ou numa casa nova: a factura de um consumo que a casa não tinha
 *  liga-o na base, e mudar o nome com a memória ainda sem ele desligava-o. */
export function mudancasParaABase(estado: EstadoDasCasas, ordens: Ordens, antes: readonly Casa[] = []) {
  const lista = <T extends { id: string }, L>(
    camada: Camada<T>, mapa: Map<string, number>, paraLinha: (x: T, ordem: number) => L,
  ) => ({
    guardadas: camada.guardadas.map((x) => paraLinha(x, ordemDe(mapa, x.id))),
    apagadas: camada.apagadas,
  });
  const consumosDe = new Map(antes.map((c) => [c.id, consumosDaCasa(c).join()]));
  const casaParaABase = (c: Casa, ordem: number) => {
    const { consumos, ...linha } = casaParaLinha(c, ordem);
    return consumosDe.get(c.id) === consumos.join() ? linha : { ...linha, consumos };
  };
  return {
    casas: lista(estado.casas, ordens.casas, casaParaABase),
    unidades: lista(estado.unidades, ordens.unidades, unidadeParaLinha),
    zonas: lista(estado.zonas, ordens.zonas, zonaParaLinha),
    proprietarios: lista(estado.proprietarios, ordens.proprietarios, proprietarioParaLinha),
  };
}
