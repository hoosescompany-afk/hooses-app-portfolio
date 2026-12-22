import { isoLocal } from "../lib/formato";
import { criarLojaDaBase, lerTodas } from "../lib/lojaDaBase";
import { erroDaBase, ligacao } from "../lib/supabase";

/** O convite para a app, do lado da gestão, desde 14 de outubro de 2026
 *  (migrações `…_inquilinos_sem_ligacao_automatica.sql` e `…_convites_de_acesso.sql`).
 *
 *  Um inquilino que não veio por um convite da contratação — o de um contrato
 *  importado, ou quem não criou a conta no fim do formulário — entra na app por
 *  uma ligação que a gestão lhe manda (`/acesso/:token`). A pessoa prova pelo
 *  email que o endereço é dela, escolhe a palavra-passe e aceita, e só então a
 *  conta fica com a casa. A ligação vale 30 dias, serve uma vez, e uma nova
 *  substitui a anterior.
 *
 *  A loja lê duas coisas da organização em que se está: os convites
 *  (`convites_de_acesso`) e quem já tem conta e se a confirmou
 *  (`contas_dos_inquilinos`, que nunca diz o id nem o email da conta). A um
 *  inquilino as duas devolvem nada. Uma leitura que falhe não trava a app, como
 *  trava a das casas: o convite é um pormenor da ficha do inquilino, e a ficha
 *  diz que não conseguiu ler (`falhou`). */

export type ConviteDeAcesso = {
  token: string;
  inquilinoId: string;
  /** O email para que se fez: se o da pessoa mudar, o convite deixa de valer. */
  email: string;
  /** "AAAA-MM-DDTHH:MM", na hora de Lisboa, como o resto da app. */
  criadoEm: string;
  expiraEm: string;
  aceiteEm?: string;
};

/** Quem já tem conta na app, e se já confirmou o email. */
export type ContaDoInquilino = { inquilinoId: string; confirmada: boolean };

export type DadosDoAcesso = {
  convites: ConviteDeAcesso[];
  contas: ContaDoInquilino[];
  falhou: boolean;
};

const VAZIO: DadosDoAcesso = { convites: [], contas: [], falhou: false };

const local = (instante: string) => isoLocal(new Date(instante));

/* A última leitura que deu certo, e de que organização: uma leitura de fundo que
   falhe (o aviso do Realtime, ou a que vem depois de preparar uma ligação) fica
   com ela, em vez de apagar o que o cartão mostrava. */
let ultima: { organizacao: string; dados: DadosDoAcesso } | null = null;

const loja = criarLojaDaBase<DadosDoAcesso>({
  nome: "acesso",
  vazio: VAZIO,
  /* O aceite muda o convite e a pessoa (o `user_id`): ouvem-se as duas. */
  tabelas: [{ tabela: "convites_de_acesso" }, { tabela: "inquilinos" }],
  carregar: async (organizacao) => {
    try {
      const [convites, contas] = await Promise.all([
        lerTodas((de, ate) => ligacao().from("convites_de_acesso")
          .select("token, inquilino_id, email, criado_em, expira_em, aceite_em")
          .eq("organizacao_id", organizacao).order("criado_em").order("token").range(de, ate)),
        lerTodas((de, ate) => ligacao().rpc("contas_dos_inquilinos", { organizacao })
          .order("inquilino_id").range(de, ate)),
      ]);
      const dados: DadosDoAcesso = {
        convites: convites.map((c) => ({
          token: c.token,
          inquilinoId: c.inquilino_id,
          email: c.email,
          criadoEm: local(c.criado_em),
          expiraEm: local(c.expira_em),
          ...(c.aceite_em ? { aceiteEm: local(c.aceite_em) } : {}),
        })),
        contas: contas.map((c) => ({ inquilinoId: c.inquilino_id, confirmada: c.confirmada })),
        falhou: false,
      };
      ultima = { organizacao, dados };
      return dados;
    } catch {
      return ultima?.organizacao === organizacao ? ultima.dados : { ...VAZIO, falhou: true };
    }
  },
});

export const useAcesso = (): DadosDoAcesso => loja.use();

export const enderecoDoAcesso = (token: string) => `/acesso/${token}`;

export type FeitoNoAcesso = { ok: true; frase: string } | { ok: false; razao: string };

/** A ligação de uma pessoa: a que ainda vale, ou uma nova quando se pede
 *  (`outra`), que faz a anterior deixar de abrir. Nunca rejeita. */
export async function prepararConviteDeAcesso(inquilinoId: string, outra = false): Promise<FeitoNoAcesso> {
  try {
    const { error } = await ligacao().rpc("preparar_convite_de_acesso", { inquilino: inquilinoId, outro: outra });
    if (error) return { ok: false, razao: erroDaBase(error) };
  } catch (causa) {
    return { ok: false, razao: erroDaBase(causa) };
  }
  await loja.recarregar();
  return {
    ok: true,
    frase: outra
      ? "Ligação nova feita. A de antes deixou de abrir."
      : "A ligação está pronta. Copie-a, ou mande-a por email.",
  };
}
