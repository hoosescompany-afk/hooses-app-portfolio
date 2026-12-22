import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Arranque, Erro } from "../auth/Arranque";
import { MINIMO_DA_PALAVRA_PASSE, inicioDoPapel, useSessao } from "../auth/sessao";
import { useErroDaLigacao } from "../auth/ligacaoDoEmail";
import { Icone } from "../lib/Icone";

/** Onde a ligação do email de "Esqueci-me da palavra-passe" leva, desde a fase
 *  6 da passagem ao servidor: o Supabase abre a sessão pela ligação, e aqui
 *  escreve-se a palavra-passe nova. Fora das guardas, porque quem chega tem
 *  sessão mas ainda não escolheu a palavra-passe. Sem sessão — a ligação já foi
 *  usada, ou passou a hora —, diz que é preciso pedir outra.
 *
 *  Uma ligação que voltou com erro diz o mesmo, mesmo com outra sessão aberta
 *  neste browser: sem isso, a palavra-passe que se escrevesse era a dessa outra
 *  conta. A conta é sempre a da sessão (`utilizadorDaConta`), e não a do "Ver a
 *  app como". */
export function NovaPalavraPasse() {
  const { utilizadorDaConta: utilizador, contaSemOrganizacao, aCarregar, definirPalavraPasse, sair } = useSessao();
  const navegar = useNavigate();
  const erroDaLigacao = useErroDaLigacao();
  const [palavraPasse, setPalavraPasse] = useState("");
  const [aMostrar, setAMostrar] = useState(false);
  const [aGuardar, setAGuardar] = useState(false);
  const [erro, setErro] = useState("");

  if (aCarregar) return null;

  if (erroDaLigacao || (!utilizador && !contaSemOrganizacao)) {
    /* Com outra conta aberta, o "Esqueci-me" (`SoVisitantes`) levava para o início
       dela: "Sair e pedir outra ligação" sai dela primeiro, só neste aparelho. E
       "Continuar como" deixa quem é o dono dela continuar nela, também sem
       organização ou sem palavra-passe: "/" está debaixo da `Guarda`. */
    const contaAberta = utilizador?.email ?? contaSemOrganizacao?.email ?? null;
    return (
      <Arranque
        titulo="A ligação já não vale"
        subtitulo={"Foi usada, ou passou mais de uma hora desde que se pediu. Peça outra: chega em poucos minutos."
          + (contaAberta ? ` Este browser tem aberta a conta ${contaAberta}.` : "")}
        rodape={contaAberta
          ? <Link to={utilizador ? inicioDoPapel(utilizador.papel) : "/"}>Continuar como {contaAberta}</Link>
          : <Link to="/entrar">Voltar a entrar</Link>}
      >
        <button
          type="button"
          className="o-btn o-btn--primary o-btn--lg o-btn--block"
          onClick={() => {
            if (contaAberta) sair();
            navegar("/recuperar", { replace: true });
          }}
        >
          {contaAberta ? "Sair e pedir outra ligação" : "Pedir outra ligação"}
        </button>
      </Arranque>
    );
  }

  async function submeter(evento: FormEvent) {
    evento.preventDefault();
    setErro("");
    setAGuardar(true);
    try {
      await definirPalavraPasse(palavraPasse);
      navegar(utilizador ? inicioDoPapel(utilizador.papel) : "/entrar", { replace: true });
    } catch (causa) {
      setErro(causa instanceof Error ? causa.message : "Não foi possível guardar a palavra-passe.");
      setAGuardar(false);
    }
  }

  return (
    <Arranque
      titulo="Palavra-passe nova"
      subtitulo={`Para a conta ${utilizador?.email ?? contaSemOrganizacao?.email ?? ""}.`}
      rodape={<Link to="/entrar">Voltar a entrar</Link>}
    >
      <form className="arranque__forma" onSubmit={submeter} noValidate>
        {erro && <Erro mensagem={erro} />}
        <div className="o-field">
          <label className="o-field__label" htmlFor="palavra-passe-recuperada">Palavra-passe nova</label>
          <div className="o-input-group o-input-group--lead o-input-group--trail">
            <span className="o-input-group__lead"><Icone nome="lock" /></span>
            <input
              id="palavra-passe-recuperada"
              className="o-input"
              type={aMostrar ? "text" : "password"}
              autoComplete="new-password"
              value={palavraPasse}
              disabled={aGuardar}
              onChange={(e) => setPalavraPasse(e.target.value)}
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
        <button
          type="submit"
          className={`o-btn o-btn--primary o-btn--lg o-btn--block${aGuardar ? " is-loading" : ""}`}
          disabled={aGuardar}
        >
          Guardar e entrar
        </button>
      </form>
    </Arranque>
  );
}
