import { useMemo } from "react";
import { chegouAVigorar, contratoActualDe, eTitular, fimEfectivo } from "../dados/seed";
import type { Casa, Contrato, Inquilino, Unidade } from "../dados/seed";
import { comOsAssinadosDoSeed } from "../contratacao/loja";
import { useCasas } from "../casas/loja";
import { useContratos } from "../contratos/loja";
import { isoLocal } from "../lib/formato";
import type { Papel, Utilizador } from "./sessao";

/* --- Perfis de demonstração ------------------------------------------------
   Dá para vestir a pele de um residente e ver a app pelos olhos dele. Desde 12
   de outubro de 2026, com as contas a sério, só na organização de
   demonstração (caderno `docs/cadernos/2026-10-12-servidor.md`, decisão 4):
   numa organização a sério, um gestor não entra na conta de um inquilino. A
   gestão deixou de ser um perfil desta lista: é a própria conta, que a sessão
   dá (`utilizadorDaConta`).

   Vive à parte da sessão desde 7 de outubro de 2026, quando passou a contar-se
   dos contratos da contratação e não só do seed: a sessão só o usa no
   `simular`, e funções soltas num ficheiro de componentes tiram ao Vite o
   recarregamento rápido. */
export type PerfilDeDemonstracao = {
  id: string;
  nome: string;
  papel: Papel;
  nota: string;
  /** A casa onde mora, quando mora nalguma. É por aqui que o menu os agrupa. */
  casaId?: string;
  /** Só o nome da unidade — "Quarto 3", "Casa inteira" —, para quando a casa
   *  já está dita pelo grupo. */
  unidade?: string;
  utilizador: Utilizador;
};

/** Quem mora numa das casas, ou vai morar: tem um contrato em vigor ou por
 *  começar.
 *
 *  O menu é "ver a app como" um residente, e quem já saiu deixou de o ser.
 *  Continua a ter conta — entra pelo correio, e vê as rendas que pagou e os
 *  recibos, que são dele —, mas pô-lo nesta lista era sentá-lo entre os
 *  vizinhos de uma casa que já não é a sua, com o nome de um quarto que hoje
 *  está vago. Conta-se pelos contratos, como tudo o que diz quem mora onde, e
 *  pelo fim efectivo: quem denunciou o contrato sai do menu no dia a seguir à
 *  saída, e não no fim do prazo; um contrato revogado antes de começar não dá
 *  casa a ninguém. */
const temCasa = (inquilinoId: string, contratos: readonly Contrato[], hoje: string) =>
  contratos.some((c) => eTitular(c, inquilinoId) && chegouAVigorar(c) && fimEfectivo(c) >= hoje);

/** Os residentes de "Ver a app como".
 *
 *  **Conta-se de cada vez, e não ao carregar a página.** Os residentes saem
 *  das pessoas e dos contratos da junção (`comOsAssinadosDoSeed`): quem
 *  assina pelo percurso da contratação, ou está num contrato importado,
 *  aparece aqui como os outros, e no dia em que o assinou ou se importou — uma
 *  lista contada uma vez, do seed, deixava-o de fora até à próxima recarga, ou
 *  para sempre se fosse uma pessoa nova. As casas e as unidades são as da
 *  mesma junção, com a loja das casas por cima: quem assinou numa casa criada
 *  neste browser aparece nela, com o nome dela. Quem lê do React usa
 *  `usePerfisDeDemonstracao`, que volta a contar quando os contratos ou as
 *  casas mudam. */
export function perfisDeDemonstracao(
  base: { contratos: Contrato[]; inquilinos: Inquilino[]; casas: Casa[]; unidades: Unidade[] },
  agora = new Date(),
): PerfilDeDemonstracao[] {
  const { contratos, inquilinos, casas, unidades } = base;
  const hoje = isoLocal(agora).slice(0, 10);
  return [
    /* A unidade e a casa de cada um saem do contrato dele, como no lado do
       residente: a pessoa não guarda onde mora. Os dois titulares de uma casa
       inteira aparecem os dois, na casa deles, cada um com a sua conta. */
    ...inquilinos.filter((i) => temCasa(i.id, contratos, hoje)).map((i) => {
      const contrato = contratoActualDe(i.id, contratos, agora);
      const unidade = contrato && unidades.find((u) => u.id === contrato.unidadeId);
      const casa = unidade && casas.find((c) => c.id === unidade.casaId);
      return {
        id: i.id,
        nome: i.nome,
        papel: "inquilino" as Papel,
        nota: unidade && casa ? `${unidade.nome} · ${casa.nome}` : "Sem casa atribuída",
        casaId: casa?.id,
        unidade: unidade?.nome,
        utilizador: {
          id: i.id, nome: i.nome, email: i.email,
          papel: "inquilino" as Papel, origem: "email" as const,
          /* A organização é a da conta que está a ver, e põe-na a sessão. */
          organizacao: "", organizacaoId: "",
        },
      };
    }),
  ];
}

/** Os residentes agrupados por casa, que é como quem gere os tem na cabeça.
 *
 *  Uma lista corrida serve três casas e não serve trinta: com cem residentes o
 *  menu passa a ser um rolo, e escolher alguém obriga a percorrê-lo todo. A
 *  casa é o primeiro corte que toda a gente faz e é o que cabe num ecrã.
 *  Casas sem ninguém não aparecem: um grupo vazio é um toque que não dá nada. */
export type CasaDeDemonstracao = { id: string; nome: string; residentes: PerfilDeDemonstracao[] };

export function casasDeDemonstracao(
  perfis: readonly PerfilDeDemonstracao[],
  casas: readonly Pick<Casa, "id" | "nome">[],
): CasaDeDemonstracao[] {
  return [
    ...casas.map((c) => ({
      id: c.id,
      nome: c.nome,
      residentes: perfis.filter((p) => p.casaId === c.id),
    })),
    /* Quem ficou sem casa não desaparece do menu: junta-se no fim, com o nome
       do que lhe falta. */
    {
      id: "sem-casa",
      nome: "Sem casa atribuída",
      residentes: perfis.filter((p) => p.papel === "inquilino" && !p.casaId),
    },
  ].filter((c) => c.residentes.length > 0);
}

/** Os perfis e as casas do menu "Ver a app como", com os contratos e as casas
 *  como estão: um contrato marcado como assinado ou
 *  importado, aqui ou noutro separador, junta logo o residente novo à casa
 *  dele, e uma casa renomeada muda logo de nome no menu. */
export function usePerfisDeDemonstracao() {
  const dasCasas = useCasas();
  const dosContratos = useContratos();
  return useMemo(() => {
    const base = comOsAssinadosDoSeed(dasCasas, dosContratos);
    const perfis = perfisDeDemonstracao(base);
    return { perfis, casas: casasDeDemonstracao(perfis, base.casas) };
  }, [dasCasas, dosContratos]);
}
