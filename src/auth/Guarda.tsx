import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useDadosDaOrganizacao } from "../lib/lojaDaBase";
import { Arranque } from "./Arranque";
import { ContaSemOrganizacao } from "./ContaSemOrganizacao";
import { ContaSemPalavraPasse } from "./ContaSemPalavraPasse";
import { inicioDoPapel, destinoDepoisDeEntrar, useSessao } from "./sessao";
import type { Papel } from "./sessao";

/** Deixa passar quem tem sessão e o papel certo. Sem sessão, vai ao arranque,
 *  que guarda o destino. Com o papel errado, vai ao início do seu papel: um
 *  inquilino não entra na gestão nem por engano, nem por ligação direta.
 *  Enquanto a sessão guardada e a conta chegam do servidor não se decide nada:
 *  fica a atmosfera do fundo, um instante, em vez de um salto ao arranque. O
 *  mesmo enquanto os dados da organização chegam: uma página desenhada com as
 *  listas vazias dizia "não encontrado" a uma casa que está a caminho. */
export function Guarda({ papeis }: { papeis: Papel[] }) {
  const { utilizador, aCarregar, contaSemOrganizacao, precisaDePalavraPasse } = useSessao();
  const dados = useDadosDaOrganizacao(utilizador?.organizacaoId ?? null);
  const local = useLocation();

  if (aCarregar) return null;
  /* Uma conta que entrou só pela ligação do email escolhe primeiro a
     palavra-passe: sem ela não volta a entrar. */
  if (precisaDePalavraPasse) return <ContaSemPalavraPasse />;
  /* Com sessão e sem organização, o ecrã de a criar, no lugar da página. */
  if (!utilizador && contaSemOrganizacao) return <ContaSemOrganizacao />;
  if (!utilizador) return <Navigate to="/entrar" replace state={{ de: local.pathname }} />;
  if (!papeis.includes(utilizador.papel)) return <Navigate to={inicioDoPapel(utilizador.papel)} replace />;
  if (dados.erro) {
    return (
      <Arranque
        titulo="Sem ligação ao servidor"
        subtitulo={dados.erro}
        rodape={<span className="o-text-secondary">Os dados ficam onde estavam.</span>}
      >
        <button type="button" className="o-btn o-btn--primary o-btn--lg o-btn--block" onClick={dados.tentarOutraVez}>
          Tentar outra vez
        </button>
      </Arranque>
    );
  }
  if (!dados.pronta) return null;
  return <Outlet />;
}

/** O inverso: quem já entrou não volta a ver o arranque. Uma conta com sessão
 *  e sem organização vê o ecrã de a criar (`ContaSemOrganizacao`). */
export function SoVisitantes() {
  const { utilizador, aCarregar, contaSemOrganizacao, precisaDePalavraPasse } = useSessao();
  const local = useLocation() as { state?: { de?: string } };

  if (aCarregar) return null;
  if (utilizador) return <Navigate to={destinoDepoisDeEntrar(utilizador.papel, local.state?.de)} replace />;
  if (contaSemOrganizacao) return precisaDePalavraPasse ? <ContaSemPalavraPasse /> : <ContaSemOrganizacao />;
  return <Outlet />;
}
