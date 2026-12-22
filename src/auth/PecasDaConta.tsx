import { useState } from "react";
import { Icone } from "../lib/Icone";
import { MINIMO_DA_PALAVRA_PASSE } from "./sessao";

/** O campo da palavra-passe dos ecrãs que a escolhem depois da ligação do email:
 *  o passo do "Criar conta" (`ConcluirRegisto`), o fim do convite da contratação
 *  e a conta que ainda não a tem (`ContaSemPalavraPasse`). Os ganchos da ligação
 *  estão em `ligacaoDoEmail.ts`. O convite para a app (`paginas/Acesso.tsx`) tem
 *  as suas peças, que foram o modelo. */

/** O campo da palavra-passe, com o olho para a mostrar. Leva escondido o campo
 *  do email (`autoComplete="username"`), para o gestor de palavras-passe do
 *  browser a guardar com a conta certa e a propor depois no ecrã de entrar. */
export function CampoDaPalavraPasse({ id, email, valor, desativado, aoMudar }: {
  id: string;
  email: string;
  valor: string;
  desativado: boolean;
  aoMudar: (valor: string) => void;
}) {
  const [aMostrar, setAMostrar] = useState(false);
  return (
    <>
      <input type="email" className="o-sr-only" autoComplete="username" value={email} readOnly tabIndex={-1} aria-hidden="true" />
      <div className="o-field">
        <label className="o-field__label" htmlFor={id}>Palavra-passe</label>
        <div className="o-input-group o-input-group--lead o-input-group--trail">
          <span className="o-input-group__lead"><Icone nome="lock" /></span>
          <input
            id={id}
            className="o-input"
            type={aMostrar ? "text" : "password"}
            autoComplete="new-password"
            value={valor}
            disabled={desativado}
            onChange={(e) => aoMudar(e.target.value)}
          />
          <span className="o-input-group__trail">
            <button
              type="button"
              className="o-btn o-btn--icon o-btn--ghost"
              aria-label={aMostrar ? "Esconder a palavra-passe" : "Mostrar a palavra-passe"}
              aria-pressed={aMostrar}
              onClick={() => setAMostrar((v) => !v)}
            >
              <Icone nome={aMostrar ? "eyeOff" : "eye"} tamanho={16} />
            </button>
          </span>
        </div>
        <span className="o-field__hint">Pelo menos {MINIMO_DA_PALAVRA_PASSE} caracteres.</span>
      </div>
    </>
  );
}
