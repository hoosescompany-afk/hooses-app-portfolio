import { useSyncExternalStore } from "react";
import { erroDaBase, supabase } from "./supabase";

/** Todas as linhas de um pedido, página a página: o Supabase devolve no máximo
 *  mil de cada vez, e os pagamentos de uma organização passam disso em poucos
 *  anos. O pedido recebe o intervalo (`range`) e tem de ter uma ordem estável. */
export async function lerTodas<T>(
  pedido: (de: number, ate: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const PAGINA = 1000;
  const todas: T[] = [];
  for (let de = 0; ; de += PAGINA) {
    const { data, error } = await pedido(de, de + PAGINA - 1);
    if (error) throw new Error(erroDaBase(error));
    todas.push(...(data ?? []));
    if (!data || data.length < PAGINA) return todas;
  }
}

/* --- A organização em que se está -------------------------------------------------
   As lojas que lêem da base lêem a organização em que a conta está. A sessão diz
   qual é (`definirOrganizacaoAtiva`), e cada loja carrega a sua parte quando ela
   muda. Sem sessão, não há organização, e as lojas ficam vazias. */

export type OrganizacaoAtiva = { id: string; demonstracao: boolean };

let organizacaoAtiva: OrganizacaoAtiva | null = null;
const aoMudar = new Set<(o: OrganizacaoAtiva | null) => void>();

export const lerOrganizacaoAtiva = () => organizacaoAtiva;

export function definirOrganizacaoAtiva(proxima: OrganizacaoAtiva | null) {
  if (proxima?.id === organizacaoAtiva?.id && proxima?.demonstracao === organizacaoAtiva?.demonstracao) return;
  organizacaoAtiva = proxima;
  for (const f of aoMudar) f(proxima);
}

/* --- As lojas ---------------------------------------------------------------------
   O molde de uma loja que lê da base (caderno `docs/cadernos/2026-10-12-servidor.md`,
   anexo A): **a organização inteira em memória**, lida ao entrar e sempre que se
   muda de organização, e lida outra vez quando a base avisa que alguém mudou uma
   das tabelas dela (o Supabase Realtime, que respeita as políticas de acesso). As
   páginas lêem da memória, sem esperas, como sempre leram das lojas do browser;
   quem escreve escreve na base primeiro e só depois muda a memória (`mudar`). */

export type EstadoDaLoja = { pronta: boolean; erro: string | null };

/** O estado de todas as lojas juntas, e de que organização são os dados. */
export type EstadoDosDados = EstadoDaLoja & { organizacao: string | null };

type Loja<T> = {
  /** O que está em memória: o mesmo objeto enquanto nada mudar. */
  ler: () => T;
  /** O mesmo, num componente, a desenhar outra vez quando muda. */
  use: () => T;
  /** A organização de que são os dados em memória. */
  organizacao: () => string | null;
  /** Depois de uma escrita aceite pela base: muda a memória sem a ler outra vez. */
  mudar: (f: (atual: T) => T) => void;
  recarregar: () => Promise<void>;
};

/** Uma tabela que a loja ouve, e a coluna que diz a organização. */
type TabelaOuvida = { tabela: string; coluna?: string };

type Registada = {
  estado: () => EstadoDaLoja;
  recarregar: () => Promise<void>;
  /** Lê outra vez sem deixar de mostrar o que tem, como o aviso do Realtime. */
  atualizar: () => Promise<void>;
};
const registadas = new Set<Registada>();
let canais = 0;

/* Quando o separador volta a estar à vista, as lojas lêem-se outra vez, sem
   deixarem de mostrar o que têm: o Realtime não avisa do que deixou de se poder
   ver (uma reserva de um vizinho que o fim do contrato dele cancelou, que a base
   já não mostra a quem mora na casa), nem do que se perdeu com o canal em baixo
   (um portátil a dormir). No máximo uma vez a cada 30 segundos. */
let ultimaReleitura = 0;
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || !organizacaoAtiva) return;
    const agora = Date.now();
    if (agora - ultimaReleitura < 30_000) return;
    ultimaReleitura = agora;
    void atualizarTodas();
  });
}
const aoMudarAlgumaLoja = new Set<() => void>();
const avisarProntidao = () => { for (const f of aoMudarAlgumaLoja) f(); };

export function criarLojaDaBase<T>(opcoes: {
  /** Para o nome do canal do Realtime. */
  nome: string;
  vazio: T;
  carregar: (organizacao: string) => Promise<T>;
  tabelas: TabelaOuvida[];
}): Loja<T> {
  let valor: T = opcoes.vazio;
  let de: string | null = null;
  let estado: EstadoDaLoja = { pronta: true, erro: null };
  let pedido = 0;
  let canal: ReturnType<NonNullable<typeof supabase>["channel"]> | null = null;
  let agendada: ReturnType<typeof setTimeout> | null = null;
  const ouvintes = new Set<() => void>();
  const avisar = () => { for (const f of ouvintes) f(); };

  const definirEstado = (proximo: EstadoDaLoja) => {
    estado = proximo;
    avisarProntidao();
  };

  async function carregar(organizacao: string, emSilencio: boolean) {
    const este = ++pedido;
    if (!emSilencio) definirEstado({ pronta: false, erro: null });
    try {
      const lido = await opcoes.carregar(organizacao);
      if (este !== pedido || organizacaoAtiva?.id !== organizacao) return;
      valor = lido;
      de = organizacao;
      avisar();
      definirEstado({ pronta: true, erro: null });
    } catch (causa) {
      if (este !== pedido) return;
      /* Uma leitura de fundo que falha deixa ficar o que já se tinha. */
      if (!emSilencio) {
        definirEstado({ pronta: false, erro: causa instanceof Error ? causa.message : "Não foi possível ler os dados." });
      }
    }
  }

  function ouvir(organizacao: string | null) {
    if (canal) void supabase?.removeChannel(canal);
    canal = null;
    if (!supabase || !organizacao) return;
    const agendar = () => {
      if (agendada) clearTimeout(agendada);
      agendada = setTimeout(() => {
        agendada = null;
        if (organizacaoAtiva?.id === organizacao) void carregar(organizacao, true);
      }, 300);
    };
    /* Um nome novo de cada vez: o Supabase devolve o canal que já existe com o
       mesmo nome, e o de antes pode ainda não ter saído quando se volta à mesma
       organização. */
    canal = supabase.channel(`loja-${opcoes.nome}-${organizacao}-${++canais}`);
    for (const { tabela, coluna = "organizacao_id" } of opcoes.tabelas) {
      canal.on("postgres_changes", { event: "*", schema: "public", table: tabela, filter: `${coluna}=eq.${organizacao}` }, agendar);
      /* O que se apaga não passa pelo filtro: chega só o id, e serve só para se ler
         outra vez. */
      canal.on("postgres_changes", { event: "DELETE", schema: "public", table: tabela }, agendar);
    }
    canal.subscribe();
  }

  function aoMudarDeOrganizacao(o: OrganizacaoAtiva | null) {
    pedido++;
    valor = opcoes.vazio;
    de = null;
    avisar();
    ouvir(o?.id ?? null);
    if (o) void carregar(o.id, false);
    else definirEstado({ pronta: true, erro: null });
  }

  aoMudar.add(aoMudarDeOrganizacao);
  if (organizacaoAtiva) aoMudarDeOrganizacao(organizacaoAtiva);

  const subscrever = (f: () => void) => {
    ouvintes.add(f);
    return () => { ouvintes.delete(f); };
  };
  const ler = () => valor;

  registadas.add({
    estado: () => estado,
    recarregar: () => (organizacaoAtiva ? carregar(organizacaoAtiva.id, false) : Promise.resolve()),
    atualizar: () => (organizacaoAtiva ? carregar(organizacaoAtiva.id, true) : Promise.resolve()),
  });

  return {
    ler,
    use: () => useSyncExternalStore(subscrever, ler, ler),
    organizacao: () => de,
    mudar: (f) => {
      valor = f(valor);
      avisar();
    },
    recarregar: () => (organizacaoAtiva ? carregar(organizacaoAtiva.id, true) : Promise.resolve()),
  };
}

/** Lê outra vez todas as lojas, sem deixar de mostrar o que têm. É para quando
 *  muda o que se pode ver, e não as linhas: um contrato assinado abre a um
 *  inquilino a casa dele, cujas linhas não mudaram — e o Realtime só avisa do que
 *  muda. */
export async function atualizarTodas(): Promise<void> {
  await Promise.all([...registadas].map((r) => r.atualizar()));
}

/* --- Se os dados já chegaram ----------------------------------------------------- */

function estadoDeTodas(): EstadoDosDados {
  let pronta = true;
  let erro: string | null = null;
  for (const r of registadas) {
    const e = r.estado();
    if (!e.pronta) pronta = false;
    if (e.erro && !erro) erro = e.erro;
  }
  return { pronta, erro, organizacao: organizacaoAtiva?.id ?? null };
}

/* O mesmo objeto enquanto nada mudar, para o `useSyncExternalStore`. */
let ultimo: EstadoDosDados = { pronta: true, erro: null, organizacao: null };
function instantaneo(): EstadoDosDados {
  const agora = estadoDeTodas();
  if (agora.pronta !== ultimo.pronta || agora.erro !== ultimo.erro || agora.organizacao !== ultimo.organizacao) {
    ultimo = agora;
  }
  return ultimo;
}

/* A organização a mudar também se avisa: entre a sessão a dizer qual é e as
   lojas a começarem a ler, as guardas não podem deixar passar. */
aoMudar.add(avisarProntidao);

/** Se as lojas da base já têm os dados da organização `organizacao`, ou o erro
 *  da primeira que não os conseguiu ler. As guardas das rotas esperam por isto,
 *  para nenhuma página se desenhar com as listas ainda vazias, ou com as de
 *  outra organização. */
export function useDadosDaOrganizacao(organizacao: string | null): EstadoDaLoja & { tentarOutraVez: () => void } {
  const estado = useSyncExternalStore(
    (f) => {
      aoMudarAlgumaLoja.add(f);
      return () => { aoMudarAlgumaLoja.delete(f); };
    },
    instantaneo,
    instantaneo,
  );
  const desta = estado.organizacao === organizacao;
  return {
    pronta: desta && estado.pronta,
    erro: desta ? estado.erro : null,
    tentarOutraVez: () => { for (const r of registadas) if (r.estado().erro) void r.recarregar(); },
  };
}
