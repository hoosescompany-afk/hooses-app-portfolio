import { useEffect, useSyncExternalStore } from "react";
import type { Casa, ContaDaRenda, Rubricas, Unidade } from "../dados/seed";
import { dadosDePagamento, totalMensal } from "../dados/seed";
import { isoLocal } from "../lib/formato";
import { json } from "../lib/linhas";
import { erroDaBase, ligacao } from "../lib/supabase";
import type { Database } from "../lib/tiposDaBase";
import { gestoraDaLinha } from "../organizacao/gestora";
import type { Gestora } from "../organizacao/gestora";
import { estadoDasLinhas } from "./naBase";
import { conviteDe, percurso } from "./rascunhos";
import type { AlteracaoDosDados, Convite, EstadoDaContratacao, FaseDoRascunho } from "./rascunhos";

/** O que a ligação de um convite pode ver, e nada mais.
 *
 *  É o par de `useResidente` e de `useGestao` para quem ainda não tem conta: o
 *  formulário lê daqui, e não da loja inteira. Quem tem a ligação vê as
 *  condições do contrato a que vai — a casa, a unidade, as datas, o dinheiro e a
 *  conta para onde paga — e os seus próprios dados. **Não vê os dos outros
 *  titulares**, nem o nome: uma ligação reencaminhada por engano não pode levar
 *  consigo os dados de outra pessoa.
 *
 *  **Desde a fase 3 da passagem ao servidor, é a resposta de uma função da base**
 *  (`convite_por_token`), que recebe o token e devolve só isto, e abre sem sessão
 *  em qualquer aparelho. O que a pessoa escreve volta pela mesma porta
 *  (`guardar_convite`, `preencher_convite`, `abrir_convite`), e nunca pelas
 *  tabelas, que só a gestão lê. As regras de sempre (`percurso`, em
 *  `rascunhos.ts`) correm antes, aqui, sobre o convite dela. */
export type VistaDoConvite = {
  convite: Convite;
  /** Em que ponto está o contrato. Num convite já preenchido, o formulário
   *  mostra a confirmação; num contrato já assinado, também. */
  fase: FaseDoRascunho;
  casa: Pick<Casa, "nome" | "morada" | "localidade" | "tipologia" | "regime">;
  unidade: Pick<Unidade, "nome" | "tipo">;
  inicio: string;
  fim: string;
  duracaoMeses: number;
  /** As três da cláusula terceira, como se vão assinar. As que são zero não
   *  se cobram (`rubricasCobradas`). */
  rubricas: Rubricas;
  /** `totalMensal(rubricas)`. */
  mensalidade: number;
  caucao: number;
  /** O dia do próprio mês até ao qual se paga: o da organização. */
  diaDeVencimento: number;
  /** A conta do senhorio, a da casa, que é para onde a renda vai. */
  contaDaRenda: ContaDaRenda;
  /** Quantos titulares o contrato tem, a própria pessoa incluída. O número e
   *  não os nomes, pela razão de cima. */
  titulares: number;
  /** A pessoa já criou a sua conta, no fim deste formulário. */
  temConta: boolean;
  /** Se o contrato vai escrever o imposto do selo a cargo de quem arrenda: o
   *  modelo da Hooses escreve-o sempre, um modelo próprio só com a marca. Conta-o
   *  a base (`convite_por_token`), com os modelos fixados no rascunho ou os de
   *  hoje; sem a resposta dizer, não se promete. */
  escreveImpostoDoSelo: boolean;
  /** A gestora da organização da casa, o que o formulário diz dela: o nome na
   *  autorização do tratamento dos dados, e o email para os corrigir. Vazia no
   *  que não se sabe. */
  gestora: Pick<Gestora, "natureza" | "marca" | "denominacao" | "email">;
  /** A empresa que arrenda, quando é uma empresa (caderno
   *  `docs/cadernos/2026-11-11-empresa-arrendataria.md`): então quem abre esta
   *  ligação é um **residente**, e o formulário pede-lhe só o que é de quem mora.
   *  A base dá só a firma. */
  empresa: { firma: string } | null;
};

/** O que um ecrã sabe de uma ligação, a cada momento: ainda a perguntar
 *  (`vista` por definir), sem convite (`null`), ou o convite. `erro` diz que o
 *  servidor não respondeu, ou que não guardou o que se escreveu. */
export type EstadoDaLigacao = {
  vista: VistaDoConvite | null | undefined;
  erro: string | null;
};

/* --- A resposta da base ------------------------------------------------------ */

type Tabelas = Database["public"]["Tables"];

type Resposta = {
  convite: {
    token: string; nome: string; email: string; criado_em: string; aberto_em: string | null;
    preenchido_em: string | null; dados: unknown; tem_conta?: boolean;
  };
  rascunho: {
    id: string; unidade_id: string; inicio: string; duracao_meses: number; fim: string;
    renda_habitacional: number | string; provisao_de_consumos: number | string; taxa_de_servicos: number | string;
    caucao: number | string; criado_em: string; gerado_em: string | null; enviado_para_assinatura_em: string | null;
    assinado_em: string | null; titulares: number; preenchidos: number;
    escreve_imposto_do_selo?: boolean;
    empresa?: { firma?: string | null } | null;
  };
  unidade: { nome: string; tipo: Unidade["tipo"] };
  casa: {
    nome: string; morada: string; localidade: string; tipologia: string; regime: Casa["regime"];
    conta_iban: string; conta_titular: string;
  };
  gestora?: { marca?: string | null; denominacao?: string | null; email?: string | null } | null;
};

/** O que a ligação guarda de cada convite: a resposta, e o estado da
 *  contratação só com ele, que é onde as regras de sempre correm. */
type Carregado = {
  resposta: Resposta;
  estado: EstadoDaContratacao;
};

/* O estado da contratação com um rascunho e um só convite, o desta ligação,
   pela leitura de sempre (`estadoDasLinhas`): o estado do convite conta-se das
   datas, e os dados conferem-se peça a peça. A assinatura junta-se depois: a
   leitura só aceita um assinado com o ficheiro e as pessoas que dele saíram, e
   a ligação, de propósito, não os recebe. */
function estadoDaResposta(r: Resposta): EstadoDaContratacao {
  const rascunho = {
    ...r.rascunho,
    assinado_em: null,
    organizacao_id: "",
    anexar_certificado_energetico: null,
    modelos: null,
    assinaturas_no_envio: null,
    ficheiro_assinado: null,
    renova_de: null,
    /* O id da empresa não chega à ligação, só a firma: para as regras basta saber
       que há uma (`dadosEmFalta` com `residente`). */
    empresa_id: r.rascunho.empresa ? "empresa" : null,
  } as unknown as Tabelas["rascunhos"]["Row"];
  const convite = {
    ...r.convite,
    rascunho_id: r.rascunho.id,
    organizacao_id: "",
    ordem: 1,
    inquilino_id: null,
    user_id: null,
  } as unknown as Tabelas["convites"]["Row"];
  const estado = estadoDasLinhas([rascunho], [convite]);
  const assinadoEm = r.rascunho.assinado_em;
  return assinadoEm
    ? { ...estado, rascunhos: estado.rascunhos.map((x) => ({ ...x, assinadoEm })) }
    : estado;
}

/* A fase conta-se como `faseDoRascunho`, mas com os números da base: a ligação
   não vê os convites dos outros titulares, só quantos são e quantos já
   confirmaram. */
function faseDaResposta(r: Resposta["rascunho"], preenchidoAqui: boolean): FaseDoRascunho {
  if (r.assinado_em) return "assinado";
  if (r.titulares === 0) return "emPreparacao";
  if (r.preenchidos < r.titulares && !(preenchidoAqui && r.preenchidos + 1 >= r.titulares)) return "aEsperaDosDados";
  if (!r.gerado_em) return "prontoAGerar";
  if (!r.enviado_para_assinatura_em) return "prontoAEnviar";
  return "aEsperaDeAssinaturas";
}

function vistaDe(token: string, { resposta, estado }: Carregado): VistaDoConvite | null {
  const achado = conviteDe(estado, token);
  if (!achado) return null;
  const { rascunho, convite } = achado;
  const { casa, unidade } = resposta;
  /* Confirmado aqui e ainda não contado na resposta: o "preenchidos" é o da
     última leitura. */
  const preenchidoAqui = convite.estado === "preenchido" && !resposta.convite.preenchido_em;
  return {
    convite,
    fase: faseDaResposta(resposta.rascunho, preenchidoAqui),
    casa: {
      nome: casa.nome, morada: casa.morada, localidade: casa.localidade, tipologia: casa.tipologia,
      regime: casa.regime,
    },
    unidade: { nome: unidade.nome, tipo: unidade.tipo },
    inicio: rascunho.inicio,
    fim: rascunho.fim,
    duracaoMeses: rascunho.duracaoMeses,
    rubricas: rascunho.rubricas,
    mensalidade: totalMensal(rascunho.rubricas),
    caucao: rascunho.caucao,
    diaDeVencimento: dadosDePagamento.diaDeVencimento,
    contaDaRenda: { iban: casa.conta_iban, titular: casa.conta_titular },
    titulares: resposta.rascunho.titulares,
    temConta: resposta.convite.tem_conta === true,
    escreveImpostoDoSelo: resposta.rascunho.escreve_imposto_do_selo === true,
    gestora: gestoraDaLinha(resposta.gestora ?? null),
    empresa: resposta.rascunho.empresa
      ? { firma: typeof resposta.rascunho.empresa.firma === "string" ? resposta.rascunho.empresa.firma : "" }
      : null,
  };
}

/* --- A memória da ligação ---------------------------------------------------- */

type Entrada = {
  carregado: Carregado | null | undefined;
  estadoDaLigacao: EstadoDaLigacao;
  /** O que ainda não chegou ao servidor: os dados escritos, à espera do fim da
   *  escrita. */
  porGuardar: ReturnType<typeof setTimeout> | null;
  aGuardar: Promise<void> | null;
};

const entradas = new Map<string, Entrada>();
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((o) => o());

const SEM_RESPOSTA: EstadoDaLigacao = { vista: undefined, erro: null };

function entradaDe(token: string): Entrada {
  let e = entradas.get(token);
  if (!e) {
    e = { carregado: undefined, estadoDaLigacao: SEM_RESPOSTA, porGuardar: null, aGuardar: null };
    entradas.set(token, e);
  }
  return e;
}

function pousar(token: string, mudanca: { carregado?: Carregado | null; erro?: string | null }) {
  const e = entradaDe(token);
  if ("carregado" in mudanca) e.carregado = mudanca.carregado;
  const erro = "erro" in mudanca ? mudanca.erro ?? null : e.estadoDaLigacao.erro;
  const vista = e.carregado === undefined ? undefined : e.carregado === null ? null : vistaDe(token, e.carregado);
  e.estadoDaLigacao = { vista, erro };
  avisar();
}

const aCarregar = new Map<string, Promise<void>>();

/** Pergunta outra vez ao servidor. Com escritas a caminho não pergunta: a
 *  resposta podia chegar sem elas e desfazer o que a pessoa acabou de
 *  escrever. */
function carregar(token: string): Promise<void> {
  const emCurso = aCarregar.get(token);
  if (emCurso) return emCurso;
  const e = entradaDe(token);
  if (e.porGuardar || e.aGuardar) return Promise.resolve();
  const pedido = (async () => {
    try {
      const { data, error } = await ligacao().rpc("convite_por_token", { chave_do_convite: token });
      if (error) throw error;
      const resposta = data as unknown as Resposta | null;
      if (!resposta || !resposta.convite) {
        pousar(token, { carregado: null, erro: null });
        return;
      }
      pousar(token, { carregado: { resposta, estado: estadoDaResposta(resposta) }, erro: null });
    } catch (causa) {
      pousar(token, { erro: erroDaBase(causa) });
    } finally {
      aCarregar.delete(token);
    }
  })();
  aCarregar.set(token, pedido);
  return pedido;
}

/* --- O que a página faz ------------------------------------------------------ */

type Resultado = { ok: true } | { ok: false; razao: string };

/** A pessoa abriu a ligação: o gestor passa a ver "A preencher" em vez de "Por
 *  abrir". Só conta a primeira vez, que é a regra de sempre e a da base. */
export function abrirConvite(token: string, agora = new Date()): void {
  const e = entradaDe(token);
  if (!e.carregado) return;
  const feito = percurso.abrirConvite(e.carregado.estado, token, agora);
  if (!feito.ok || feito.estado === e.carregado.estado) return;
  pousar(token, { carregado: { ...e.carregado, estado: feito.estado } });
  void ligacao().rpc("abrir_convite", { chave_do_convite: token, quando: isoLocal(agora) })
    .then(({ error }) => { if (error) pousar(token, { erro: erroDaBase(error) }); });
}

/* Quanto se espera depois da última tecla antes de mandar os dados: quem escreve
   o nome não manda doze pedidos. */
const ESPERA_DA_ESCRITA = 600;

/** Guarda o que a pessoa escreveu, a meio. Muda logo no ecrã, pelas regras de
 *  sempre, e chega ao servidor um pouco depois, de uma vez. Recusa-se com a
 *  razão quando as regras recusam (os dados já confirmados, o contrato já
 *  assinado); uma falha do servidor fica no `erro` da ligação. */
export function guardarConvite(token: string, alteracao: AlteracaoDosDados, agora = new Date()): Resultado {
  const e = entradaDe(token);
  if (!e.carregado) return { ok: false, razao: "O convite ainda não chegou. Tente outra vez daqui a pouco." };
  const feito = percurso.guardarConvite(e.carregado.estado, token, alteracao, agora);
  if (!feito.ok) return feito;
  pousar(token, { carregado: { ...e.carregado, estado: feito.estado } });
  if (e.porGuardar) clearTimeout(e.porGuardar);
  e.porGuardar = setTimeout(() => { void mandarOsDados(token, agora); }, ESPERA_DA_ESCRITA);
  return { ok: true };
}

/* Manda os dados que estão no ecrã. Uma escrita de cada vez, pela ordem. */
async function mandarOsDados(token: string, agora: Date): Promise<void> {
  const e = entradaDe(token);
  if (e.porGuardar) { clearTimeout(e.porGuardar); e.porGuardar = null; }
  const anterior = e.aGuardar;
  const escrita = (async () => {
    if (anterior) await anterior;
    const convite = e.carregado && conviteDe(e.carregado.estado, token)?.convite;
    if (!convite) return;
    try {
      const { error } = await ligacao().rpc("guardar_convite", {
        chave_do_convite: token, novos_dados: json(convite.dados) as never, quando: isoLocal(agora),
      });
      pousar(token, { erro: error ? erroDaBase(error) : null });
    } catch (causa) {
      pousar(token, { erro: erroDaBase(causa) });
    }
  })();
  e.aGuardar = escrita;
  await escrita;
  if (e.aGuardar === escrita) e.aGuardar = null;
}

/** A pessoa confirma os dados. As regras de sempre conferem antes o que o
 *  contrato escreve (`dadosEmFalta`) e recusam com a razão; aceite, manda os
 *  dados e a confirmação ao servidor e lê outra vez o convite, que é o que diz
 *  se ficou mesmo confirmado. Nunca rejeita. */
export async function preencherConvite(token: string, agora = new Date()): Promise<Resultado> {
  const e = entradaDe(token);
  if (!e.carregado) return { ok: false, razao: "O convite ainda não chegou. Tente outra vez daqui a pouco." };
  const feito = percurso.preencherConvite(e.carregado.estado, token, agora);
  if (!feito.ok) return feito;
  if (e.porGuardar) { clearTimeout(e.porGuardar); e.porGuardar = null; }
  if (e.aGuardar) await e.aGuardar;
  try {
    const { error } = await ligacao().rpc("preencher_convite", {
      chave_do_convite: token, novos_dados: json(feito.convite.dados) as never, quando: isoLocal(agora),
    });
    if (error) return { ok: false, razao: erroDaBase(error) };
  } catch (causa) {
    return { ok: false, razao: erroDaBase(causa) };
  }
  await carregar(token);
  const depois = entradaDe(token).estadoDaLigacao.vista;
  if (depois && depois.convite.estado !== "preenchido" && depois.fase !== "assinado") {
    return { ok: false, razao: "Os dados não ficaram confirmados. Tente outra vez daqui a pouco." };
  }
  return { ok: true };
}

/** Pergunta outra vez ao servidor pelo convite: depois de criar a conta, para a
 *  página dizer que já a tem. */
export const recarregarConvite = (token: string) => carregar(token);

/** A vista do convite da ligação aberta. Pergunta ao servidor ao abrir e cada
 *  vez que o separador volta a estar à vista — o gestor pode ter mudado as
 *  condições, ou assinado o contrato, entretanto. */
export function useConvite(token: string | undefined): EstadoDaLigacao {
  useEffect(() => {
    if (!token) return;
    void carregar(token);
    const voltou = () => { if (document.visibilityState === "visible") void carregar(token); };
    document.addEventListener("visibilitychange", voltou);
    return () => document.removeEventListener("visibilitychange", voltou);
  }, [token]);
  return useSyncExternalStore(
    (ouvir) => { ouvintes.add(ouvir); return () => { ouvintes.delete(ouvir); }; },
    () => (token ? entradaDe(token).estadoDaLigacao : NENHUMA),
  );
}

const NENHUMA: EstadoDaLigacao = { vista: null, erro: null };
