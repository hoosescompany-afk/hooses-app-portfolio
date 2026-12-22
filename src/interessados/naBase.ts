import type { Database } from "../lib/tiposDaBase";
import type {
  Acompanhante, Canal, Duracao, EstadoGuardado, Interessado, LigacaoDeInteresse, Movimento, Ocupacao, Procura,
  TipoDeMovimento,
} from "./modelo";

/** A conversão das linhas da base para os objectos da app, num sítio só. Uma
 *  coluna vazia é um campo que não existe. */

type Tabelas = Database["public"]["Tables"];
type Linha<T extends keyof Tabelas> = Tabelas[T]["Row"];

const opcional = <T>(v: T | null | undefined) => (v === null || v === undefined ? undefined : v);

export function interessadoDaLinha(l: Linha<"interessados">): Interessado {
  const i: Interessado = {
    id: l.id,
    nome: l.nome,
    email: opcional(l.email),
    telemovel: opcional(l.telemovel),
    telemovelCanonico: opcional(l.telemovel_canonico),
    acompanhante: opcional(l.acompanhante as Acompanhante | null),
    entrada: opcional(l.entrada),
    maisCedo: l.mais_cedo,
    duracao: opcional(l.duracao as Duracao | null),
    procura: opcional(l.procura as Procura | null),
    orcamento: l.orcamento === null ? undefined : Number(l.orcamento),
    casas: l.casas ?? [],
    ocupacao: opcional(l.ocupacao as Ocupacao | null),
    mensagem: opcional(l.mensagem),
    canal: l.canal as Canal,
    ligacaoId: opcional(l.ligacao_id),
    origem: l.origem as Interessado["origem"],
    estado: l.estado as EstadoGuardado,
    motivo: opcional(l.motivo),
    notaDoEstado: opcional(l.nota_do_estado),
    respostaAte: opcional(l.resposta_ate),
    visitaEm: opcional(l.visita_em),
    visitaCasaId: opcional(l.visita_casa_id),
    visitaUnidadeId: opcional(l.visita_unidade_id),
    consentimentoEm: opcional(l.consentimento_em),
    consentimentoTexto: opcional(l.consentimento_texto),
    consentimentoCanais: (l.consentimento_canais ?? []) as Interessado["consentimentoCanais"],
    tokenDeSaida: l.token_de_saida,
    conservarAte: l.conservar_ate,
    criadoEm: l.criado_em,
    versao: l.versao,
  };
  for (const k of Object.keys(i) as (keyof Interessado)[]) if (i[k] === undefined) delete i[k];
  return i;
}

export function movimentoDaLinha(l: Linha<"movimentos_de_interessados">): Movimento {
  return {
    id: l.id,
    interessadoId: l.interessado_id,
    tipo: l.tipo as TipoDeMovimento,
    deQuem: l.de_quem as Movimento["deQuem"],
    quando: l.quando,
    dados: (l.dados ?? {}) as Record<string, unknown>,
  };
}

export function ligacaoDaLinha(l: Linha<"ligacoes_de_interesse">): LigacaoDeInteresse {
  const x: LigacaoDeInteresse = {
    id: l.id,
    chave: l.chave,
    nome: l.nome,
    canal: opcional(l.canal as Canal | null),
    casaId: opcional(l.casa_id),
    desligadaEm: opcional(l.desligada_em),
    criadaEm: l.criada_em,
    versao: l.versao,
  };
  for (const k of Object.keys(x) as (keyof LigacaoDeInteresse)[]) if (x[k] === undefined) delete x[k];
  return x;
}
