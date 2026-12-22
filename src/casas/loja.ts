import type { ContaDaRenda } from "../dados/seed";
import { lerReservas } from "../reservas/loja";
import { comOsAssinadosDoSeed, lerContratacao } from "../contratacao/loja";
import { apagarFicheirosDasFotografias, ficheirosDasFotografiasDe } from "../lib/fotografias";
import { criarLojaDaBase, lerTodas } from "../lib/lojaDaBase";
import { erroDaBase, ligacao } from "../lib/supabase";
import { dadosDasLinhas, mudancasParaABase, ordensVazias } from "./naBase";
import type { Ordens } from "./naBase";
import { ESTADO_VAZIO, comAsCasas, estadoVazio, operacoes, reservasFuturasDaZona } from "./operacoes";
import type {
  ConsequenciasDoRegime, ContextoDasCasas, DadosDasCasas, DadosDoProprietario, EstadoDasCasas, MudancaDaCasa,
  MudancaDaUnidade, MudancaDaZona, MudancaDasRegras, MudancaDoProprietario, MudancaDosDadosLegais, Passo,
  PedidoDeCasa, PedidoDeQuarto, PedidoDeZona, PedidoDoRegime, Recusa,
} from "./operacoes";

/** Onde vivem as casas, as unidades, os espaços e os proprietários: na base de
 *  dados, desde a fase 1 da passagem ao servidor (caderno
 *  `docs/cadernos/2026-10-12-servidor.md`, 12 de outubro de 2026), em tabelas
 *  com a organização em cada linha (migração `20261012201007_casas.sql`).
 *
 *  **A organização inteira em memória** (`lib/lojaDaBase.ts`): lê-se ao entrar e
 *  ao mudar de organização, e outra vez quando a base avisa que outro aparelho
 *  mudou alguma coisa. **Todos lêem daqui** (`lerCasas`, `useCasas`), como
 *  sempre leram: a vista da gestão, o residente, a contratação, "Ver a app como"
 *  e as fichas. Uma casa criada no computador aparece no telemóvel.
 *
 *  **As regras continuam em `operacoes.ts`**, com as recusas em português, e
 *  correm aqui, sobre o que está em memória, antes de se escrever: a operação
 *  devolve a mudança (a camada sobre a base), e é essa mudança que vai para a
 *  base, numa chamada só (`gravar_casas_com_consumos`), que grava tudo junto ou nada. Só
 *  depois de a base a aceitar é que a memória muda e as páginas a vêem; uma
 *  recusa da base volta como recusa, com a frase de `erroDaBase`. Por isso as
 *  ações devolvem uma promessa, e os pop-ups esperam por ela.
 *
 *  **Ciclo com a contratação**: esta loja pergunta à contratação pelos
 *  contratos (para recusar retirar um quarto com contratos), e a contratação
 *  pergunta a esta pelas unidades. Cada uma só chama a outra de dentro de uma
 *  função, nunca ao carregar o módulo. */

type EmMemoria = { dados: DadosDasCasas; ordens: Ordens };

const VAZIO: EmMemoria = {
  dados: { casas: [], unidades: [], zonas: [], proprietarios: [] },
  ordens: ordensVazias(),
};

const loja = criarLojaDaBase<EmMemoria>({
  nome: "casas",
  vazio: VAZIO,
  tabelas: [
    { tabela: "casas" }, { tabela: "unidades" }, { tabela: "zonas" }, { tabela: "proprietarios" },
    { tabela: "casa_proprietarios" },
  ],
  carregar: async (organizacao) => {
    const base = ligacao();
    const [casas, unidades, zonas, proprietarios, donos] = await Promise.all([
      lerTodas((de, ate) => base.from("casas").select("*").eq("organizacao_id", organizacao)
        .order("ordem").order("id").range(de, ate)),
      lerTodas((de, ate) => base.from("unidades").select("*").eq("organizacao_id", organizacao)
        .order("ordem").order("id").range(de, ate)),
      lerTodas((de, ate) => base.from("zonas").select("*").eq("organizacao_id", organizacao)
        .order("ordem").order("id").range(de, ate)),
      lerTodas((de, ate) => base.from("proprietarios").select("*").eq("organizacao_id", organizacao)
        .order("ordem").order("id").range(de, ate)),
      lerTodas((de, ate) => base.from("casa_proprietarios").select("*").eq("organizacao_id", organizacao)
        .order("casa_id").order("ordem").range(de, ate)),
    ]);
    const linhas = { casas, unidades, zonas, proprietarios, donos };
    const ordens: Ordens = {
      casas: new Map(linhas.casas.map((l) => [l.id, l.ordem])),
      unidades: new Map(linhas.unidades.map((l) => [l.id, l.ordem])),
      zonas: new Map(linhas.zonas.map((l) => [l.id, l.ordem])),
      proprietarios: new Map(linhas.proprietarios.map((l) => [l.id, l.ordem])),
    };
    return { dados: dadosDasLinhas(linhas), ordens };
  },
});

/* --- Ler ----------------------------------------------------------------------- */

/** As casas, as unidades, as zonas e os proprietários da organização em que se
 *  está. O mesmo objeto enquanto nada mudar. Para o que se conta no momento de
 *  um clique ou fora de um componente. */
export const lerCasas = (): DadosDasCasas => loja.ler().dados;

/** O mesmo, num componente: volta a desenhar quem o usa sempre que algo muda,
 *  neste aparelho ou noutro. */
export function useCasas(): DadosDasCasas {
  return loja.use().dados;
}

/** Quantas reservas de um espaço ainda não acabaram: o que a confirmação de
 *  "Apagar" diz antes de se apagar. */
export const reservasFuturas = (zonaId: string, agora = new Date()) =>
  reservasFuturasDaZona(zonaId, lerReservas().reservas, agora);

/* --- As ações -------------------------------------------------------------------- */

/** O que cada ação devolve: o que se fez, ou a razão por que não se fez. */
export type Resultado<T = object> = ({ ok: true } & T) | Recusa;

/** O que as recusas lêem do resto da app, contado no momento: os contratos do
 *  seed e os que a contratação assinou, os rascunhos por assinar e as reservas
 *  da base. */
function contexto(agora: Date): ContextoDasCasas {
  return {
    contratos: comOsAssinadosDoSeed().contratos,
    rascunhos: lerContratacao().rascunhos.filter((r) => !r.assinadoEm),
    reservas: lerReservas().reservas,
    agora,
  };
}

/* Aplica uma operação ao que está em memória e grava a mudança que ela devolve.
   A memória só muda depois de a base aceitar. */
async function aplicar<T>(
  operacao: (atual: EstadoDasCasas, base: DadosDasCasas, c: ContextoDasCasas) => Passo<T>,
  agora: Date,
): Promise<Resultado<T>> {
  const organizacao = loja.organizacao();
  if (!organizacao) return { ok: false, razao: "Os dados da organização ainda não chegaram. Tente outra vez daqui a pouco." };
  const { dados, ordens } = loja.ler();
  const feito = operacao(ESTADO_VAZIO, dados, contexto(agora));
  if (!feito.ok) return feito;
  const { estado: mudanca, ...resto } = feito;
  if (!estadoVazio(mudanca)) {
    /* As fotografias das unidades que saem (um quarto retirado, o regime mudado)
       saem com elas, pela base; os ficheiros apagam-se daqui, depois. */
    const ficheiros = ficheirosDasFotografiasDe(mudanca.unidades.apagadas);
    let mudancas: ReturnType<typeof mudancasParaABase>;
    try {
      mudancas = mudancasParaABase(mudanca, ordens, dados.casas);
      const { error } = await ligacao().rpc("gravar_casas_com_consumos", { organizacao, mudancas: mudancas as never });
      if (error) return { ok: false, razao: erroDaBase(error) };
    } catch (causa) {
      return { ok: false, razao: erroDaBase(causa) };
    }
    /* Por cima do que estiver em memória agora: outro aparelho pode ter mudado
       outra coisa entretanto, e a leitura que o aviso dele traz chega a seguir. */
    loja.mudar((atual) => ({ ...atual, dados: comAsCasas(atual.dados, mudanca) }));
    apagarFicheirosDasFotografias(ficheiros);
  }
  return resto as Resultado<T>;
}

/** Cria uma casa — por quartos, com os quartos, ou inteira, com o preço —, com
 *  os proprietários (escolhidos ou novos), a conta da renda e, por quartos, os
 *  espaços e as regras. Ganha a sua chave do regulamento. Devolve a casa, para
 *  a página abrir a ficha dela. */
export const criarCasa = (pedido: PedidoDeCasa, agora = new Date()) =>
  aplicar((atual, base, c) => operacoes.criarCasa(atual, base, c, pedido), agora);

/** Muda os dados da casa (o nome, a morada, o código postal, a localidade, o
 *  concelho, o distrito e a tipologia). A chave do regulamento nunca muda. */
export const editarCasa = (casaId: string, mudanca: MudancaDaCasa, agora = new Date()) =>
  aplicar((atual, base, c) => operacoes.editarCasa(atual, base, c, casaId, mudanca), agora);

/** O que mudar o regime faria, sem mudar nada: as unidades, os espaços e as
 *  reservas que saem — ou a razão por que não se pode. Para o pop-up o dizer
 *  antes de se confirmar. */
export const consequenciasDoRegime = (casaId: string, agora = new Date()): ConsequenciasDoRegime =>
  operacoes.consequenciasDoRegime(ESTADO_VAZIO, loja.ler().dados, contexto(agora), casaId);

/** Muda o regime: só sem contratos em vigor, por começar ou em preparação, e
 *  sem histórico. */
export const mudarRegime = (casaId: string, pedido: PedidoDoRegime, agora = new Date()) =>
  aplicar((atual, base, c) => operacoes.mudarRegime(atual, base, c, casaId, pedido), agora);

/** Acrescenta um quarto a uma casa por quartos. */
export const acrescentarQuarto = (casaId: string, pedido: PedidoDeQuarto, agora = new Date()) =>
  aplicar((atual, base, c) => operacoes.acrescentarQuarto(atual, base, c, casaId, pedido), agora);

/** Muda o nome, o preço pedido ou os atributos de um quarto, ou o preço da casa
 *  inteira. Os contratos não mudam. */
export const editarUnidade = (unidadeId: string, mudanca: MudancaDaUnidade, agora = new Date()) =>
  aplicar((atual, base, c) => operacoes.editarUnidade(atual, base, c, unidadeId, mudanca), agora);

/** Retira um quarto: só sem contratos e sem histórico, e nunca o último. */
export const retirarQuarto = (unidadeId: string, agora = new Date()) =>
  aplicar((atual, base, c) => operacoes.retirarQuarto(atual, base, c, unidadeId), agora);

/** Junta à casa um proprietário que a organização já tem. */
export const escolherProprietario = (casaId: string, proprietarioId: string, agora = new Date()) =>
  aplicar((atual, base, c) => operacoes.escolherProprietario(atual, base, c, casaId, proprietarioId), agora);

/** Acrescenta um proprietário novo à casa. */
export const acrescentarProprietario = (casaId: string, dados: DadosDoProprietario, agora = new Date()) =>
  aplicar((atual, base, c) => operacoes.acrescentarProprietario(atual, base, c, casaId, dados), agora);

/** Muda os dados de um proprietário, em todas as casas dele. */
export const editarProprietario = (proprietarioId: string, mudanca: MudancaDoProprietario, agora = new Date()) =>
  aplicar((atual, base, c) => operacoes.editarProprietario(atual, base, c, proprietarioId, mudanca), agora);

/** Muda a ordem dos proprietários, que é a do contrato. */
export const reordenarProprietarios = (casaId: string, ids: string[], agora = new Date()) =>
  aplicar((atual, base, c) => operacoes.reordenarProprietarios(atual, base, c, casaId, ids), agora);

/** Tira um proprietário da casa, nunca o último. */
export const retirarProprietario = (casaId: string, proprietarioId: string, agora = new Date()) =>
  aplicar((atual, base, c) => operacoes.retirarProprietario(atual, base, c, casaId, proprietarioId), agora);

/** A conta para onde a renda se transfere. */
export const definirContaDaRenda = (casaId: string, conta: ContaDaRenda, agora = new Date()) =>
  aplicar((atual, base, c) => operacoes.definirContaDaRenda(atual, base, c, casaId, conta), agora);

/** A identificação predial, o certificado energético e a licença de utilização. */
export const definirDadosLegais = (casaId: string, mudanca: MudancaDosDadosLegais, agora = new Date()) =>
  aplicar((atual, base, c) => operacoes.definirDadosLegais(atual, base, c, casaId, mudanca), agora);

/** Cria um espaço ou equipamento numa casa por quartos. */
export const criarZona = (casaId: string, pedido: PedidoDeZona, agora = new Date()) =>
  aplicar((atual, base, c) => operacoes.criarZona(atual, base, c, casaId, pedido), agora);

/** Muda um espaço ou equipamento. */
export const editarZona = (zonaId: string, mudanca: MudancaDaZona, agora = new Date()) =>
  aplicar((atual, base, c) => operacoes.editarZona(atual, base, c, zonaId, mudanca), agora);

/** Apaga um espaço ou equipamento, e diz quantas reservas tinha por acabar. */
export const apagarZona = (zonaId: string, agora = new Date()) =>
  aplicar((atual, base, c) => operacoes.apagarZona(atual, base, c, zonaId), agora);

/** Os espaços da tabela 5.2, numa casa por quartos sem nenhum. */
export const comecarPeloConjuntoTipico = (casaId: string, agora = new Date()) =>
  aplicar((atual, base, c) => operacoes.comecarPeloConjuntoTipico(atual, base, c, casaId), agora);

/** As regras da casa: só as que vierem mudam, e `null` devolve uma ao
 *  Regulamento Interno. */
export const definirRegras = (casaId: string, mudanca: MudancaDasRegras, agora = new Date()) =>
  aplicar((atual, base, c) => operacoes.definirRegras(atual, base, c, casaId, mudanca), agora);
