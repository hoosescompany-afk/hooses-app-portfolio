import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { comOsAssinadosDoSeed } from "../contratacao/loja";
import { ligacao, supabase } from "../lib/supabase";
import { definirOrganizacaoAtiva } from "../lib/lojaDaBase";
import { perfisDeDemonstracao } from "./perfis";

/** Os quatro perfis previstos desde o início. O inquilino não cria conta por
 *  iniciativa própria: é convidado pelo gestor quando assina um contrato, de
 *  um quarto ou de uma casa inteira. Por isso o registo só oferece
 *  proprietário e gestão de propriedade.
 *
 *  Desde a fase 6 da passagem ao servidor: o "Esqueci-me da palavra-passe"
 *  (`pedirNovaPalavraPasse`, `definirPalavraPasse`), o "Continuar com Google"
 *  (`entrarComGoogle`, só com `ENTRAR_COM_GOOGLE`), e a conta sem organização,
 *  que deixou de ser posta fora: fica com a sessão, e o ecrã de entrar deixa-a
 *  criar a sua (`contaSemOrganizacao`, `criarOrganizacao`). */
export type Papel = "superadmin" | "proprietario" | "gestor" | "inquilino";

/** Quem a app tem à frente. Na gestão é a conta, na organização em que está;
 *  a ver a app como um residente (só na demonstração), é esse residente. */
export type Utilizador = {
  /** O id da conta no Supabase; a ver como um residente, o id do inquilino. */
  id: string;
  nome: string;
  email: string;
  papel: Papel;
  /** O nome da organização em que se está. */
  organizacao: string;
  organizacaoId: string;
  fotografia?: string;
  origem: "email" | "google";
};

export const NOME_DO_PAPEL: Record<Papel, string> = {
  superadmin: "Administração Hooses",
  proprietario: "Proprietário",
  gestor: "Gestão de propriedade",
  inquilino: "Inquilino",
};

export type PapelDeRegisto = Extract<Papel, "proprietario" | "gestor">;

/** O que o "Criar conta" manda. Sem a palavra-passe, que se escolhe depois,
 *  com a sessão que a ligação do email abre (`concluirRegisto`). */
export type DadosDeRegisto = {
  nome: string;
  email: string;
  papel: PapelDeRegisto;
  organizacao: string;
};

/** O que o fim do formulário do convite manda para criar a conta. Também sem a
 *  palavra-passe, pela mesma razão. */
export type DadosDaContaDoInquilino = {
  token: string;
  nome: string;
  email: string;
};

/** Uma organização a que a conta pertence, como a base a devolve
 *  (`a_minha_conta`). O super admin vê também as outras, sem papel. */
export type OrganizacaoDaConta = {
  id: string;
  nome: string;
  demonstracao: boolean;
  /** Na gestão, como membro; "inquilino" onde a pessoa tem um convite ou um
   *  contrato (fase 3 da passagem ao servidor). */
  papel: PapelDeRegisto | "inquilino" | null;
  nomeDoMembro: string | null;
};

export type Conta = {
  id: string;
  email: string;
  /** O nome que o Google dá, numa conta que entrou com ele. */
  nome?: string;
  /** O que o "Criar conta" escreveu, guardado com a conta quando ela nasceu:
   *  serve só para propor os campos de quem ainda não tem organização. Não se
   *  confia nele para mais nada — quem pediu a ligação pode não ser o dono do
   *  email, e é o dono que confirma. */
  registo?: { nome: string; organizacao: string; papel: PapelDeRegisto };
  /** Se a conta nasceu da ligação do fim do convite da contratação (os
   *  metadados com `tipo: "inquilino"`). Só muda as palavras do ecrã de uma conta
   *  sem organização: os metadados escreve-os quem pediu a primeira ligação, e
   *  nada se decide por eles. */
  doConvite: boolean;
  /** "google" quando a conta tem o Google juntado, seja o primeiro fornecedor ou
   *  não (`app_metadata.providers`): essa entra sem palavra-passe. */
  origem: "email" | "google";
  /** Se a conta já tem palavra-passe (`a_minha_conta`). A de quem só entrou
   *  pela ligação do email ainda não tem: confirmar o email anula a que lá
   *  estivesse, que podia ser de outra pessoa
   *  (`privado.anular_palavra_passe_por_provar`). */
  palavraPasse: boolean;
  superadmin: boolean;
  organizacoes: OrganizacaoDaConta[];
};

type ValorDaSessao = {
  utilizador: Utilizador | null;
  /** A conta, na organização em que está, mesmo a ver a app como outro. */
  utilizadorDaConta: Utilizador | null;
  /** A sessão guardada e a conta ainda a chegar: nada se decide antes. */
  aCarregar: boolean;
  organizacoes: OrganizacaoDaConta[];
  mudarDeOrganizacao: (id: string) => void;
  /** "Ver a app como" existe só na organização de demonstração (caderno
   *  `docs/cadernos/2026-10-12-servidor.md`, decisão 4). */
  podeVerComo: boolean;
  /** Se a conta vê e muda os códigos de acesso da organização em que está: o
   *  gestor, e, na demonstração, quem a vê, como a base decide
   *  (`privado.gere_os_codigos`). Um proprietário não, até "O proprietário só as
   *  dele" estar decidido. */
  gereOsCodigos: boolean;
  /** Ver a app como um residente da demonstração, ou voltar à conta, com o id
   *  dela. */
  simular: (id: string) => Utilizador | null;
  /** A conta que entrou, ou `null` quando ela ainda não pertence a nenhuma
   *  organização: o ecrã de entrar passa então a oferecer criar a sua
   *  (`contaSemOrganizacao`). */
  entrar: (email: string, palavraPasse: string) => Promise<Utilizador | null>;
  /** Entra com o Google: sai da app para o Google e volta a `/entrar`, já com a
   *  sessão. Só aparece quando está ligado (`ENTRAR_COM_GOOGLE`). */
  entrarComGoogle: () => Promise<void>;
  /** Uma conta com sessão que não pertence a nenhuma organização — quem entrou
   *  pela primeira vez com o Google, quem abriu a ligação do "Criar conta" e
   *  ainda não criou a organização, ou um inquilino ainda sem convite nem
   *  contrato —, com o email e o que o "Criar conta" escreveu (`Conta.registo`),
   *  para propor os campos; `null` em todos os outros casos. */
  contaSemOrganizacao: {
    email: string; nome: string; organizacao: string; papel: PapelDeRegisto; doConvite: boolean;
  } | null;
  /** Cria a organização de uma conta que não tem nenhuma, como o registo cria,
   *  e entra nela. */
  criarOrganizacao: (dados: Pick<DadosDeRegisto, "nome" | "papel" | "organizacao">) => Promise<Utilizador>;
  /** Manda o email para criar uma palavra-passe nova. Não diz se a conta existe. */
  pedirNovaPalavraPasse: (email: string) => Promise<void>;
  /** A palavra-passe nova, com a sessão que a ligação do email abriu. A mesma
   *  de antes não é erro: quem já tinha a conta pode escrever a sua. */
  definirPalavraPasse: (palavraPasse: string) => Promise<void>;
  /** O "Criar conta": manda a ligação para o email, e cria a conta se ainda não
   *  houver. A palavra-passe e a organização vêm depois (`concluirRegisto`). */
  pedirLigacaoDeRegisto: (dados: DadosDeRegisto) => Promise<void>;
  /** Com a sessão que a ligação do "Criar conta" abriu: escolhe a palavra-passe
   *  e cria a organização, ou só escolhe a palavra-passe numa conta que já
   *  tinha onde entrar. */
  concluirRegisto: (dados: Pick<DadosDeRegisto, "nome" | "papel" | "organizacao"> & { palavraPasse: string }) => Promise<Utilizador>;
  /** A conta de um futuro inquilino, no fim do formulário do convite: manda a
   *  ligação para o email que a pessoa confirmou, e cria a conta se ainda não
   *  houver. Ao voltar por ela, a conta liga-se ao convite
   *  (`ligarContaAoConvite`) e escolhe-se a palavra-passe. */
  pedirLigacaoDaContaDoInquilino: (dados: DadosDaContaDoInquilino) => Promise<void>;
  /** Liga a conta de agora ao convite da contratação, com o token, e passa para a
   *  organização dele. Com a palavra-passe, como no convite para a app: escolhe-a
   *  e fecha as outras sessões da conta antes de ligar. A base confere que a
   *  sessão se abriu pela ligação de um email, que não há outra aberta, que o
   *  email é o que a pessoa confirmou no convite, e recusa a demonstração e a
   *  conta da gestão (`ligar_conta_ao_convite`). Sem a palavra-passe, só serve
   *  com o convite já desta conta: dá a organização. */
  ligarContaAoConvite: (token: string, palavraPasse?: string) => Promise<void>;
  /** Uma conta de email que ainda não escolheu a palavra-passe: entrou só pela
   *  ligação, e não voltaria a entrar sem ela. As guardas pedem-lha antes de
   *  tudo (`ContaSemPalavraPasse`). */
  precisaDePalavraPasse: boolean;
  /** Se a conta já tem palavra-passe; sem conta, falso. Uma conta com o Google
   *  pode não ter, sem precisar. */
  temPalavraPasse: boolean;
  /** O convite para a app (`/acesso/:token`): manda a ligação de entrada para o
   *  email que a gestão tem da pessoa. Cria a conta, se ainda não houver. */
  pedirLigacaoDeAcesso: (token: string, email: string) => Promise<void>;
  /** Se a sessão de agora se abriu pela ligação de um email, que é a prova de
   *  que a caixa de correio é de quem a tem. */
  entrouPeloEmail: () => Promise<boolean>;
  /** Escolhe a palavra-passe, fecha as outras sessões da conta e aceita o
   *  convite: a conta fica com a casa, e entra nela. */
  aceitarConviteDeAcesso: (token: string, palavraPasse: string) => Promise<Utilizador>;
  sair: () => void;
};

const Contexto = createContext<ValorDaSessao | null>(null);

/* A organização em que se está e o residente que se está a ver guardam-se no
   browser: são preferências de quem usa este aparelho, e não dados. A sessão
   em si guarda-a o Supabase (`hooses-auth`). */
const CHAVE_DA_ORGANIZACAO = "hooses-organizacao-ativa";
const CHAVE_DO_VER_COMO = "hooses-ver-como";
/* A sessão a fingir de antes de 12 de outubro de 2026. */
const CHAVE_ANTIGA = "hooses-sessao";

const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const MINIMO_DA_PALAVRA_PASSE = 8;
/** O Supabase guarda-a com o bcrypt, que só lê os primeiros 72 bytes, e recusa as maiores. */
export const MAXIMO_DA_PALAVRA_PASSE = 72;

const PALAVRA_PASSE_LONGA = "A palavra-passe é longa de mais: tem no máximo 72 caracteres, e menos se levar acentos.";

/** O mínimo e o máximo da palavra-passe, antes de a mandar. O máximo conta-se
 *  em bytes, como o Supabase: uma letra com acento ocupa dois. */
function conferirPalavraPasse(palavraPasse: string) {
  if (palavraPasse.length < MINIMO_DA_PALAVRA_PASSE) {
    throw new Error("A palavra-passe tem pelo menos oito caracteres.");
  }
  if (new TextEncoder().encode(palavraPasse).length > MAXIMO_DA_PALAVRA_PASSE) {
    throw new Error(PALAVRA_PASSE_LONGA);
  }
}

function ler<T>(chave: string): T | null {
  try {
    const cru = window.localStorage.getItem(chave);
    return cru ? (JSON.parse(cru) as T) : null;
  } catch {
    return null;
  }
}

function escrever(chave: string, valor: unknown) {
  try {
    if (valor === null) window.localStorage.removeItem(chave);
    else window.localStorage.setItem(chave, JSON.stringify(valor));
  } catch {
    /* Sem armazenamento, a preferência vive só enquanto a página estiver aberta. */
  }
}

/** O que o Supabase diz, em português e com o que fazer a seguir. */
function emPortugues(erro: unknown): Error {
  const { code, message = "" } = (erro ?? {}) as { code?: string; message?: string };
  switch (code) {
    case "invalid_credentials":
      return new Error("O correio eletrónico ou a palavra-passe não estão certos.");
    case "email_not_confirmed":
      return new Error("Falta confirmar o correio eletrónico: abra a mensagem que recebeu e carregue na ligação.");
    case "user_already_exists":
    case "email_exists":
      return new Error("Já existe uma conta com esse correio eletrónico. Entre com ela.");
    case "weak_password":
      return new Error("A palavra-passe é fraca de mais. Escolha outra, mais longa.");
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return new Error("Houve muitas tentativas seguidas. Espere um pouco e tente outra vez.");
    case "signup_disabled":
      return new Error("O registo de contas novas está desligado.");
    case "email_address_invalid":
      return new Error("Esse correio eletrónico não é aceite.");
    case "same_password":
      return new Error("A palavra-passe nova tem de ser diferente da que tinha.");
    case "session_not_found":
    case "otp_expired":
    case "flow_state_expired":
      return new Error("A ligação do email já não vale. Peça outra.");
    case "provider_disabled":
      return new Error("A entrada com o Google ainda não está ligada.");
    case "validation_failed":
      /* O Supabase dá-o a um email que não aceita (com acentos, por exemplo), a
         uma palavra-passe de mais de 72 bytes ("Password cannot be longer…") e,
         no Google, a um fornecedor por ligar: o do Google traduz-se em
         `entrarComGoogle`. */
      if (/password/i.test(message)) return new Error(PALAVRA_PASSE_LONGA);
      return new Error("O servidor não aceitou o que se escreveu. Confira o correio eletrónico, sem acentos nem espaços.");
    case "otp_disabled":
      return new Error("A entrada pela ligação do email está desligada.");
    case "reauthentication_needed":
    case "reauthentication_not_valid":
      return new Error("Por segurança, abra outra vez a ligação do email e escolha a palavra-passe logo a seguir.");
  }
  if (/fetch|network|Failed to/i.test(message)) {
    return new Error("Não foi possível falar com o servidor. Verifique a ligação à internet.");
  }
  return new Error("Não foi possível concluir. Tente outra vez daqui a pouco.");
}

/** A conta, como a base a devolve: se é super admin e as organizações dela. */
async function lerConta(utilizador: User): Promise<Conta> {
  const { data, error } = await ligacao().rpc("a_minha_conta");
  if (error) throw emPortugues(error);
  const dados = (data ?? {}) as {
    superadmin?: boolean;
    palavra_passe?: boolean;
    organizacoes?: { id: string; nome: string; demonstracao: boolean; papel: string | null; nome_do_membro: string | null }[];
  };
  const meta = (utilizador.user_metadata ?? {}) as Record<string, unknown>;
  const nomeDoGoogle = meta.full_name ?? meta.name;
  const texto = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 120) : "");
  /* A conta que nasceu no fim do convite traz o nome do inquilino: não é o
     registo de quem gere casas, e não propõe o perfil "Proprietário". */
  const doConvite = meta.tipo === "inquilino";
  const registo = !doConvite && (texto(meta.nome) || texto(meta.organizacao))
    ? { nome: texto(meta.nome), organizacao: texto(meta.organizacao), papel: meta.papel === "gestor" ? "gestor" as const : "proprietario" as const }
    : null;
  const fornecedores: unknown[] = Array.isArray(utilizador.app_metadata?.providers)
    ? utilizador.app_metadata.providers
    : [utilizador.app_metadata?.provider];
  return {
    id: utilizador.id,
    email: utilizador.email ?? "",
    ...(typeof nomeDoGoogle === "string" && nomeDoGoogle.trim() ? { nome: nomeDoGoogle.trim() } : {}),
    ...(registo ? { registo } : {}),
    doConvite,
    origem: fornecedores.includes("google") ? "google" : "email",
    /* Sem a resposta, conta como tendo: pedir uma palavra-passe a quem a tem é
       pior do que não a pedir a quem não a tem, que entra pelo "Esqueci-me". */
    palavraPasse: dados.palavra_passe !== false,
    superadmin: dados.superadmin === true,
    organizacoes: (dados.organizacoes ?? []).map((o) => ({
      id: o.id,
      nome: o.nome,
      demonstracao: o.demonstracao,
      papel: o.papel === "gestor" || o.papel === "proprietario" || o.papel === "inquilino" ? o.papel : null,
      nomeDoMembro: o.nome_do_membro,
    })),
  };
}

/** Uma conta que não pertence a organização nenhuma não tem onde entrar: nem é
 *  membro, nem tem um convite ou um contrato. O de um inquilino que a gestão
 *  tirou do contrato antes de o assinar, por exemplo. */
const semOrganizacao = (conta: Conta) => !conta.superadmin && conta.organizacoes.every((o) => o.papel === null);

/** A organização em que se está: a escolhida neste aparelho, se ainda for da
 *  conta; senão, a primeira em que é membro; senão (o super admin), a primeira. */
function organizacaoAtiva(conta: Conta, escolhida: string | null): OrganizacaoDaConta | null {
  return (
    conta.organizacoes.find((o) => o.id === escolhida) ??
    conta.organizacoes.find((o) => o.papel !== null) ??
    conta.organizacoes[0] ??
    null
  );
}

function utilizadorDe(conta: Conta, organizacao: OrganizacaoDaConta | null): Utilizador {
  return {
    id: conta.id,
    nome: organizacao?.nomeDoMembro ?? conta.nome ?? conta.email.split("@")[0],
    email: conta.email,
    papel: conta.superadmin ? "superadmin" : organizacao?.papel ?? "proprietario",
    organizacao: organizacao?.nome ?? "",
    organizacaoId: organizacao?.id ?? "",
    origem: conta.origem,
  };
}

/** Se o Google está ligado: o Bruno liga-o no Supabase e põe
 *  `VITE_ENTRAR_COM_GOOGLE=sim` na Vercel (fase 6 da passagem ao servidor). Até
 *  lá, o botão não aparece. */
export const ENTRAR_COM_GOOGLE = import.meta.env.VITE_ENTRAR_COM_GOOGLE === "sim";

/** Para onde voltam as ligações dos emails e o Google: a mesma app, no
 *  endereço em que está aberta. O Supabase só aceita os que o Bruno lá deixou. */
const enderecoDaApp = (caminho: string) =>
  (typeof window === "undefined" ? caminho : `${window.location.origin}${caminho}`);

/** O utilizador da sessão deste browser, como o Supabase o guardou, sem perguntar
 *  ao servidor: depois de uma escrita que já passou (a palavra-passe, a
 *  organização, a junção ao convite), uma falha de rede no `getUser` dizia que a
 *  sessão tinha terminado, e mandava abrir outra vez uma ligação já gasta. */
async function utilizadorDaSessao(): Promise<User | null> {
  const { data } = await ligacao().auth.getSession();
  return data.session?.user ?? null;
}

/** Os métodos de entrada que provam a caixa de correio: uma sessão aberta pela
 *  ligação de um email (o `amr` do token). São os mesmos que a base aceita em
 *  `aceitar_convite_de_acesso`. */
const PELO_EMAIL = ["otp", "magiclink", "email/signup", "recovery", "invite", "email_change"];

/** O residente que se está a ver, guardado com a conta e a organização em que
 *  se escolheu: noutra conta, ou fora da demonstração, não vale. */
type VerComo = { contaId: string; organizacaoId: string; utilizador: Utilizador };

export function ProvedorDeSessao({ children }: { children: ReactNode }) {
  const [conta, setConta] = useState<Conta | null>(null);
  /* Sem ligação não há sessão a carregar. */
  const [aCarregar, setACarregar] = useState(supabase !== null);
  const [escolhida, setEscolhida] = useState<string | null>(() => ler<string>(CHAVE_DA_ORGANIZACAO));
  const [verComo, setVerComo] = useState<VerComo | null>(() => ler<VerComo>(CHAVE_DO_VER_COMO));
  /* A conta que já se carregou ou está a carregar, para o aviso do Supabase de
     uma entrada que esta página já tratou não a carregar outra vez. */
  const contaPedida = useRef<string | null>(null);
  /* A conta que já se leu. O Supabase dá dois avisos seguidos quando a sessão
     chega pela ligação de um email (a sessão inicial e a entrada), e o segundo
     chegava com a leitura do primeiro ainda a meio: dava o carregamento por
     acabado sem conta, e as páginas mostravam "a ligação já não vale" (ou o ecrã
     de entrar) durante uma fracção de segundo. */
  const contaLida = useRef<string | null>(null);
  /* As leituras numeram-se, e uma resposta só se aplica se for mais nova do que
     a última aplicada: uma antiga (a releitura de um aviso, pedida antes de a
     organização nascer) não pisa a que já se aplicou depois, e a que um gesto
     espera aplica-se quando chega, mesmo com outra pedida a seguir. */
  const leituras = useRef(0);
  const aplicada = useRef(0);

  const limpar = useCallback(() => {
    contaPedida.current = null;
    contaLida.current = null;
    setConta(null);
    setVerComo(null);
    escrever(CHAVE_DO_VER_COMO, null);
  }, []);

  const carregar = useCallback(async (utilizador: User) => {
    contaPedida.current = utilizador.id;
    const numero = ++leituras.current;
    const nova = await lerConta(utilizador);
    if (contaPedida.current !== utilizador.id || numero < aplicada.current) return nova;
    aplicada.current = numero;
    contaLida.current = utilizador.id;
    setConta(nova);
    return nova;
  }, []);

  useEffect(() => {
    if (!supabase) return;
    escrever(CHAVE_ANTIGA, null);
    const { data } = supabase.auth.onAuthStateChange((evento, sessao) => {
      /* O Supabase pede que não se chame a ligação dentro deste aviso: pode
         prender a sessão. Por isso o que se faz vai para a volta seguinte. */
      setTimeout(() => {
        if (evento === "SIGNED_OUT" || !sessao) {
          limpar();
          setACarregar(false);
          return;
        }
        if (contaPedida.current === sessao.user.id) {
          /* A leitura que está a meio acaba o carregamento quando chegar. */
          if (contaLida.current === sessao.user.id) {
            setACarregar(false);
            /* A palavra-passe escolhida noutro separador (o Supabase avisa os
               outros), e a volta a este separador, que o Supabase diz com uma
               entrada: lê-se outra vez, para não ficar com a conta de antes de a
               organização nascer, ou de a conta se juntar ao convite. */
            if (evento === "USER_UPDATED" || evento === "SIGNED_IN") void carregar(sessao.user).catch(() => undefined);
          }
          return;
        }
        /* Uma conta sem organização fica com a sessão: o ecrã de entrar diz-lho e
           deixa criar a sua (`contaSemOrganizacao`). */
        carregar(sessao.user)
          .catch(() => {
            /* Sem conseguir ler a conta (sem rede, por exemplo), não se entra: o
               ecrã de entrar volta a tentar. */
            contaPedida.current = null;
          })
          .finally(() => setACarregar(false));
      }, 0);
    });
    return () => data.subscription.unsubscribe();
  }, [carregar, limpar]);

  const semOrg = conta !== null && semOrganizacao(conta);
  const organizacao = conta && !semOrg ? organizacaoAtiva(conta, escolhida) : null;
  const utilizadorDaConta = useMemo(
    () => (conta && !semOrg ? utilizadorDe(conta, organizacao) : null),
    [conta, semOrg, organizacao],
  );
  const contaSemOrganizacao = useMemo(
    () => (conta && semOrg
      ? {
        email: conta.email,
        nome: conta.registo?.nome || conta.nome || "",
        organizacao: conta.registo?.organizacao ?? "",
        papel: conta.registo?.papel ?? "proprietario" as const,
        doConvite: conta.doConvite,
      }
      : null),
    [conta, semOrg],
  );
  /* Só nas contas de email: a de quem entra pelo Google não tem palavra-passe, nem
     precisa. */
  const precisaDePalavraPasse = conta !== null && conta.origem === "email" && !conta.palavraPasse;
  const temPalavraPasse = conta?.palavraPasse ?? false;
  /* Um inquilino da demonstração não vê a app como os outros. */
  const podeVerComo = organizacao?.demonstracao === true && organizacao.papel !== "inquilino";
  const gereOsCodigos = organizacao?.papel === "gestor" || podeVerComo;

  /* As lojas que lêem da base lêem a organização em que se está: muda com a
     conta e com a escolha no menu, e sai com a sessão. */
  const idDaOrganizacao = organizacao?.id ?? null;
  useEffect(() => {
    definirOrganizacaoAtiva(idDaOrganizacao ? { id: idDaOrganizacao, demonstracao: podeVerComo } : null);
  }, [idDaOrganizacao, podeVerComo]);

  const utilizador = useMemo(() => {
    if (!utilizadorDaConta) return null;
    if (
      podeVerComo &&
      verComo &&
      verComo.contaId === utilizadorDaConta.id &&
      verComo.organizacaoId === utilizadorDaConta.organizacaoId
    ) {
      return verComo.utilizador;
    }
    return utilizadorDaConta;
  }, [utilizadorDaConta, podeVerComo, verComo]);

  const entrar = useCallback(
    async (email: string, palavraPasse: string) => {
      const correio = email.trim().toLowerCase();
      if (!EMAIL_VALIDO.test(correio)) throw new Error("Esse correio eletrónico não parece válido.");
      if (!palavraPasse) throw new Error("Falta a palavra-passe.");
      const { data, error } = await ligacao().auth.signInWithPassword({ email: correio, password: palavraPasse });
      if (error || !data.user) throw emPortugues(error);
      const nova = await carregar(data.user);
      if (semOrganizacao(nova)) return null;
      return utilizadorDe(nova, organizacaoAtiva(nova, escolhida));
    },
    [carregar, escolhida],
  );

  const entrarComGoogle = useCallback(async () => {
    const { error } = await ligacao().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: enderecoDaApp("/entrar") },
    });
    if (error) {
      const { code } = error as { code?: string };
      if (code === "validation_failed") throw new Error("A entrada com o Google ainda não está ligada.");
      throw emPortugues(error);
    }
  }, []);

  const criarOrganizacao = useCallback(
    async (dados: Pick<DadosDeRegisto, "nome" | "papel" | "organizacao">) => {
      const nome = dados.nome.trim();
      if (!nome) throw new Error("Falta o nome.");
      const quem = await utilizadorDaSessao();
      if (!quem) throw new Error("A sessão terminou. Entre outra vez.");
      const { error } = await ligacao().rpc("criar_organizacao", {
        nome, organizacao: dados.organizacao.trim(), papel: dados.papel,
      });
      if (error) {
        /* A organização pode ter nascido noutro separador: lê-se a conta, e com
           ela entra-se, em vez de prender o ecrã na recusa. */
        const relida = await carregar(quem).catch(() => null);
        if (relida && !semOrganizacao(relida)) return utilizadorDe(relida, organizacaoAtiva(relida, escolhida));
        const { code, message = "" } = error as { code?: string; message?: string };
        throw new Error(code === "P0001" && message ? message : "Não foi possível criar a organização. Tente outra vez.");
      }
      const nova = await carregar(quem);
      return utilizadorDe(nova, organizacaoAtiva(nova, null));
    },
    [carregar, escolhida],
  );

  const pedirNovaPalavraPasse = useCallback(async (email: string) => {
    const correio = email.trim().toLowerCase();
    if (!EMAIL_VALIDO.test(correio)) throw new Error("Esse correio eletrónico não parece válido.");
    const { error } = await ligacao().auth.resetPasswordForEmail(correio, {
      redirectTo: enderecoDaApp("/nova-palavra-passe"),
    });
    if (error) throw emPortugues(error);
  }, []);

  const definirPalavraPasse = useCallback(async (palavraPasse: string) => {
    conferirPalavraPasse(palavraPasse);
    const { data, error } = await ligacao().auth.updateUser({ password: palavraPasse });
    if (error && (error as { code?: string }).code !== "same_password") throw emPortugues(error);
    /* A conta passa a ter palavra-passe (ou já a tinha, a mesma): lê-se outra
       vez, para os ecrãs que a pediam deixarem de a pedir. Uma falha diz-se, e
       nenhum ecrã fica preso a pedi-la: tentar outra vez dá a mesma
       palavra-passe, que já não é erro, e relê. O utilizador vem da resposta,
       ou, na mesma de antes, da sessão deste browser. */
    const quem = data?.user ?? await utilizadorDaSessao();
    if (!quem) throw new Error("A sessão terminou. Abra outra vez a ligação do email.");
    await carregar(quem);
  }, [carregar]);

  /* O email primeiro, e a palavra-passe depois. Até 15 de outubro de 2026 o
     "Criar conta" pedia a palavra-passe com o email, e quem registasse primeiro
     o email de outra pessoa ficava com a conta: o Supabase não troca a
     palavra-passe de uma conta por confirmar, e a organização nascia logo presa
     a ela. Agora a ligação cria a conta, se não houver, e a palavra-passe
     escolhe-a quem a abre (`concluirRegisto`). A base anula, ao confirmar o
     email, qualquer palavra-passe escrita antes
     (`privado.anular_palavra_passe_por_provar`), e a organização só nasce com a
     sessão (`criar_organizacao`). A resposta é a mesma, exista a conta ou não:
     não diz a ninguém que emails estão na app. */
  const pedirLigacaoDeRegisto = useCallback(async (dados: DadosDeRegisto) => {
    const correio = dados.email.trim().toLowerCase();
    const nome = dados.nome.trim();
    if (!nome) throw new Error("Falta o nome.");
    if (!EMAIL_VALIDO.test(correio)) throw new Error("Esse correio eletrónico não parece válido.");
    const { error } = await ligacao().auth.signInWithOtp({
      email: correio,
      options: {
        shouldCreateUser: true,
        data: { nome, organizacao: dados.organizacao.trim(), papel: dados.papel },
        emailRedirectTo: enderecoDaApp("/criar-conta/continuar"),
      },
    });
    if (error) throw emPortugues(error);
  }, []);

  const concluirRegisto = useCallback(
    async (dados: Pick<DadosDeRegisto, "nome" | "papel" | "organizacao"> & { palavraPasse: string }) => {
      if (!dados.nome.trim()) throw new Error("Falta o nome.");
      /* A palavra-passe antes da organização: se a organização falhar, tenta-se
         outra vez com a mesma palavra-passe, que já não é erro. */
      await definirPalavraPasse(dados.palavraPasse);
      const quem = await utilizadorDaSessao();
      if (!quem) throw new Error("A sessão terminou. Abra outra vez a ligação do email.");
      const atual = await carregar(quem);
      /* Quem já tinha conta com este email entrou nela pela ligação: escolheu a
         palavra-passe, e a organização já existe. */
      if (!semOrganizacao(atual)) return utilizadorDe(atual, organizacaoAtiva(atual, escolhida));
      return criarOrganizacao(dados);
    },
    [carregar, criarOrganizacao, definirPalavraPasse, escolhida],
  );

  /* Também o email primeiro: quem tivesse a ligação do convite podia criar a
     conta com o email do futuro inquilino e uma palavra-passe sua. A conta não
     se liga ao convite ao nascer (desde a migração 20261015074645): qualquer
     gestão podia prender assim a sua organização a um email que não era seu.
     Liga-se ao voltar pela ligação, com a sessão de quem provou o email
     (`ligarContaAoConvite`). O `tipo` fica nos metadados para o email que se
     manda ser o do inquilino (supabase/functions/emails-da-conta). */
  const pedirLigacaoDaContaDoInquilino = useCallback(async (dados: DadosDaContaDoInquilino) => {
    const correio = dados.email.trim().toLowerCase();
    if (!EMAIL_VALIDO.test(correio)) throw new Error("Esse correio eletrónico não parece válido.");
    const { error } = await ligacao().auth.signInWithOtp({
      email: correio,
      options: {
        shouldCreateUser: true,
        data: { tipo: "inquilino", nome: dados.nome.trim(), convite: dados.token },
        emailRedirectTo: enderecoDaApp(`/convite/${dados.token}`),
      },
    });
    if (error) throw emPortugues(error);
  }, []);

  const ligarContaAoConvite = useCallback(async (token: string, palavraPasse?: string) => {
    const recusaDaBase = (erro: unknown) => {
      const { code, message = "" } = (erro ?? {}) as { code?: string; message?: string };
      return new Error(code === "P0001" && message ? message : "Não foi possível juntar a conta ao convite. Tente outra vez.");
    };
    if (palavraPasse !== undefined) {
      conferirPalavraPasse(palavraPasse);
      /* Primeiro pergunta-se à base se a conta se junta, sem mudar nada, como no
         convite para a app: uma recusa (a conta da gestão, a demonstração, o
         email da pessoa mudado) não deixa a palavra-passe mudada nem as outras
         sessões fechadas à toa. */
      const verificado = await ligacao().rpc("verificar_ligacao_ao_convite", { chave: token });
      if (verificado.error) throw recusaDaBase(verificado.error);
      /* A palavra-passe antes da junção: a conta fica a poder entrar mesmo que a
         base a recuse no fim. A mesma de antes não é erro. */
      const { error: recusa } = await ligacao().auth.updateUser({ password: palavraPasse });
      if (recusa && (recusa as { code?: string }).code !== "same_password") throw emPortugues(recusa);
      /* Como no convite para a app: quem tivesse a conta aberta noutro sítio
         deixa de a ter antes de ela ficar com a casa. A base recusa enquanto
         houver outra sessão. */
      const { error: fecho } = await ligacao().auth.signOut({ scope: "others" });
      if (fecho) throw new Error("Não foi possível fechar as outras sessões da conta. Tente outra vez.");
    }
    const { data, error } = await ligacao().rpc("ligar_conta_ao_convite", { chave: token });
    const quem = await utilizadorDaSessao();
    if (error) {
      /* A palavra-passe pode ter mudado: a conta lê-se na mesma. */
      if (palavraPasse !== undefined && quem) await carregar(quem).catch(() => undefined);
      throw recusaDaBase(error);
    }
    /* A casa do convite passa a ser a organização em que se está, como no
       convite para a app: quem já tinha outra (outra casa, ou a gestão de outra
       organização) ia parar a ela. */
    const organizacao = (data as { organizacao?: string } | null)?.organizacao ?? null;
    if (organizacao) {
      escrever(CHAVE_DA_ORGANIZACAO, organizacao);
      setEscolhida(organizacao);
    }
    if (quem) await carregar(quem);
  }, [carregar]);

  const pedirLigacaoDeAcesso = useCallback(async (token: string, email: string) => {
    /* Uma ligação e não a palavra-passe primeiro: quem tivesse criado antes uma
       conta com este email, com uma palavra-passe sua, ficava com ela, porque o
       Supabase não a troca numa conta por confirmar. Assim, a palavra-passe
       escolhe-se depois, com a sessão que a ligação abriu. Sem `tipo`: a conta
       nasce sem organização, e a casa vem do convite aceite. */
    const { error } = await ligacao().auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      options: { shouldCreateUser: true, emailRedirectTo: enderecoDaApp(`/acesso/${token}`) },
    });
    if (error) throw emPortugues(error);
  }, []);

  const entrouPeloEmail = useCallback(async () => {
    const { data, error } = await ligacao().auth.mfa.getAuthenticatorAssuranceLevel();
    if (error || !data) return false;
    return data.currentAuthenticationMethods.some((m) => {
      const metodo = typeof m === "string" ? m : m.method;
      return PELO_EMAIL.includes(metodo);
    });
  }, []);

  const aceitarConviteDeAcesso = useCallback(
    async (token: string, palavraPasse: string) => {
      conferirPalavraPasse(palavraPasse);
      const recusaDaBase = (erro: unknown) => {
        const { code, message = "" } = (erro ?? {}) as { code?: string; message?: string };
        return new Error(code === "P0001" && message ? message : "Não foi possível juntar a conta à casa. Tente outra vez.");
      };
      /* Primeiro pergunta-se à base se o convite se aceita, sem mudar nada: uma
         recusa (caducou, outro email, a conta da gestão) não deixa a palavra-passe
         mudada à toa. */
      const verificado = await ligacao().rpc("aceitar_convite_de_acesso", { chave: token, so_verificar: true });
      if (verificado.error) throw recusaDaBase(verificado.error);
      const { error: recusa } = await ligacao().auth.updateUser({ password: palavraPasse });
      /* A mesma de antes não é erro: quem já tinha a conta pode escrever a sua. */
      if (recusa && (recusa as { code?: string }).code !== "same_password") throw emPortugues(recusa);
      /* Quem tivesse a conta aberta noutro sítio, com outra palavra-passe, deixa
         de a ter: a partir daqui a conta é só de quem tem a caixa de correio. Sem
         isto não se aceita, e a base também recusa enquanto houver outra sessão. */
      const { error: fecho } = await ligacao().auth.signOut({ scope: "others" });
      if (fecho) throw new Error("Não foi possível fechar as outras sessões da conta. Tente outra vez.");
      const { data, error } = await ligacao().rpc("aceitar_convite_de_acesso", { chave: token });
      if (error) throw recusaDaBase(error);
      const organizacao = (data as { organizacao?: string } | null)?.organizacao ?? null;
      if (organizacao) {
        escrever(CHAVE_DA_ORGANIZACAO, organizacao);
        setEscolhida(organizacao);
      }
      const quem = await utilizadorDaSessao();
      if (!quem) throw new Error("A sessão terminou. Abra outra vez a ligação do email.");
      const nova = await carregar(quem);
      return utilizadorDe(nova, organizacaoAtiva(nova, organizacao));
    },
    [carregar],
  );

  const mudarDeOrganizacao = useCallback((id: string) => {
    escrever(CHAVE_DA_ORGANIZACAO, id);
    setEscolhida(id);
    /* Quem muda de organização volta a ser ele próprio. */
    escrever(CHAVE_DO_VER_COMO, null);
    setVerComo(null);
  }, []);

  /* Os residentes contam-se no momento do clique, com a contratação, os
     importados e a loja das casas como estão (`comOsAssinadosDoSeed` junta as
     três): é a mesma lista que o menu acabou de mostrar
     (`usePerfisDeDemonstracao`). */
  const simular = useCallback(
    (id: string) => {
      if (!utilizadorDaConta || !podeVerComo) return null;
      if (id === utilizadorDaConta.id) {
        escrever(CHAVE_DO_VER_COMO, null);
        setVerComo(null);
        return utilizadorDaConta;
      }
      const perfil = perfisDeDemonstracao(comOsAssinadosDoSeed()).find((x) => x.id === id);
      if (!perfil) return null;
      const novo: Utilizador = {
        ...perfil.utilizador,
        organizacao: utilizadorDaConta.organizacao,
        organizacaoId: utilizadorDaConta.organizacaoId,
      };
      const guardado: VerComo = { contaId: utilizadorDaConta.id, organizacaoId: utilizadorDaConta.organizacaoId, utilizador: novo };
      escrever(CHAVE_DO_VER_COMO, guardado);
      setVerComo(guardado);
      return novo;
    },
    [utilizadorDaConta, podeVerComo],
  );

  const sair = useCallback(() => {
    limpar();
    /* Só neste aparelho: sair no telemóvel não tira a sessão do computador. */
    void supabase?.auth.signOut({ scope: "local" });
  }, [limpar]);

  const valor = useMemo<ValorDaSessao>(
    () => ({
      utilizador,
      utilizadorDaConta,
      aCarregar,
      organizacoes: conta?.organizacoes ?? [],
      mudarDeOrganizacao,
      podeVerComo,
      gereOsCodigos,
      simular,
      entrar,
      entrarComGoogle,
      contaSemOrganizacao,
      criarOrganizacao,
      pedirNovaPalavraPasse,
      definirPalavraPasse,
      pedirLigacaoDeRegisto,
      concluirRegisto,
      pedirLigacaoDaContaDoInquilino,
      ligarContaAoConvite,
      precisaDePalavraPasse,
      temPalavraPasse,
      pedirLigacaoDeAcesso,
      entrouPeloEmail,
      aceitarConviteDeAcesso,
      sair,
    }),
    [
      utilizador, utilizadorDaConta, aCarregar, conta, mudarDeOrganizacao, podeVerComo, gereOsCodigos, simular, entrar,
      entrarComGoogle,
      contaSemOrganizacao, criarOrganizacao, pedirNovaPalavraPasse, definirPalavraPasse, pedirLigacaoDeRegisto,
      concluirRegisto, pedirLigacaoDaContaDoInquilino, ligarContaAoConvite, precisaDePalavraPasse, temPalavraPasse,
      pedirLigacaoDeAcesso,
      entrouPeloEmail, aceitarConviteDeAcesso, sair,
    ],
  );

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useSessao() {
  const valor = useContext(Contexto);
  if (!valor) throw new Error("useSessao tem de estar dentro de ProvedorDeSessao.");
  return valor;
}

/** Onde cada papel começa. O residente vive debaixo de /residente para que
 *  /reservas de um lado e do outro não se atropelem. */
export function inicioDoPapel(papel: Papel) {
  return papel === "inquilino" ? "/residente" : "/";
}

/** O destino guardado pela guarda só serve se for da árvore deste papel. */
export function destinoDepoisDeEntrar(papel: Papel, guardado?: string) {
  const inicio = inicioDoPapel(papel);
  if (!guardado) return inicio;
  const eDoResidente = guardado.startsWith("/residente");
  return eDoResidente === (papel === "inquilino") ? guardado : inicio;
}

/** Iniciais para o avatar: Bruno Ambrósio → BA. */
export function iniciais(nome: string) {
  const partes = nome.trim().split(/\s+/);
  if (partes.length === 0) return "";
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
}
