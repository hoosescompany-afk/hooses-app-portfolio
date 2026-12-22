import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Arranque, BotaoGoogle, Erro, Ou } from "../auth/Arranque";
import { ENTRAR_COM_GOOGLE, destinoDepoisDeEntrar, useSessao } from "../auth/sessao";
import type { Utilizador } from "../auth/sessao";
import { Icone } from "../lib/Icone";
import { SEM_LIGACAO, supabase } from "../lib/supabase";

/* Desde 12 de outubro de 2026 entra-se a sério, com email e palavra-passe
   (caderno `docs/cadernos/2026-10-12-servidor.md`, decisão 3). Desde a fase 6,
   o "Esqueci-me da palavra-passe" leva a `/recuperar`, e o "Continuar com
   Google" aparece quando o Google está ligado (`ENTRAR_COM_GOOGLE`). Uma conta
   que entra sem organização não volta para aqui: o arranque mostra-lhe o ecrã
   de a criar (`ContaSemOrganizacao`). */
type Pendente = "nenhum" | "email" | "google";

export function Entrar() {
  const { entrar, entrarComGoogle } = useSessao();
  const navegar = useNavigate();
  const local = useLocation() as { state?: { de?: string } };

  const [email, setEmail] = useState("");
  const [palavraPasse, setPalavraPasse] = useState("");
  const [aMostrarPalavraPasse, setAMostrarPalavraPasse] = useState(false);
  const [pendente, setPendente] = useState<Pendente>("nenhum");
  const [erro, setErro] = useState(supabase ? "" : SEM_LIGACAO);

  const ocupado = pendente !== "nenhum" || !supabase;

  async function submeter(evento: FormEvent) {
    evento.preventDefault();
    setErro("");
    setPendente("email");
    try {
      const utilizador: Utilizador | null = await entrar(email, palavraPasse);
      /* Sem organização, o arranque passa a mostrar o ecrã de a criar. */
      if (utilizador) navegar(destinoDepoisDeEntrar(utilizador.papel, local.state?.de), { replace: true });
      else setPendente("nenhum");
    } catch (causa) {
      setErro(causa instanceof Error ? causa.message : "Não foi possível entrar.");
      setPendente("nenhum");
    }
  }

  async function comGoogle() {
    setErro("");
    setPendente("google");
    try {
      /* Sai da app para o Google; volta com a sessão. */
      await entrarComGoogle();
    } catch (causa) {
      setErro(causa instanceof Error ? causa.message : "Não foi possível entrar com o Google.");
      setPendente("nenhum");
    }
  }

  return (
    <Arranque
      titulo="Entrar"
      figuras
      rodape={
        <>
          <span className="o-text-secondary">Ainda não tem conta?</span>{" "}
          <Link to="/criar-conta">Criar conta</Link>
        </>
      }
    >
      {ENTRAR_COM_GOOGLE && (
        <>
          <BotaoGoogle
            aEsperar={pendente === "google"}
            desativado={ocupado}
            onClick={() => void comGoogle()}
            texto="Continuar com Google"
          />
          <Ou />
        </>
      )}

      <form className="arranque__forma" onSubmit={submeter} noValidate>
        {erro && <Erro mensagem={erro} />}

        <div className="o-field">
          <label className="o-field__label" htmlFor="email">Correio eletrónico</label>
          <div className="o-input-group o-input-group--lead">
            <span className="o-input-group__lead"><Icone nome="mail" /></span>
            <input
              id="email"
              className="o-input"
              type="email"
              autoComplete="email"
              placeholder="nome@exemplo.pt"
              value={email}
              disabled={ocupado}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
        </div>

        <div className="o-field">
          <label className="o-field__label" htmlFor="palavra-passe">Palavra-passe</label>
          <div className="o-input-group o-input-group--lead o-input-group--trail">
            <span className="o-input-group__lead"><Icone nome="lock" /></span>
            <input
              id="palavra-passe"
              className="o-input"
              type={aMostrarPalavraPasse ? "text" : "password"}
              autoComplete="current-password"
              value={palavraPasse}
              disabled={ocupado}
              onChange={(e) => setPalavraPasse(e.target.value)}
            />
            <span className="o-input-group__trail">
              <button
                type="button"
                className="o-btn o-btn--icon o-btn--ghost"
                aria-label={aMostrarPalavraPasse ? "Esconder a palavra-passe" : "Mostrar a palavra-passe"}
                aria-pressed={aMostrarPalavraPasse}
                onClick={() => setAMostrarPalavraPasse((v) => !v)}
              >
                <Icone nome={aMostrarPalavraPasse ? "eyeOff" : "eye"} tamanho={16} />
              </button>
            </span>
          </div>
          <span className="o-field__hint">
            <Link to="/recuperar" state={{ email }}>Esqueci-me da palavra-passe</Link>
          </span>
        </div>

        <button
          type="submit"
          className={`o-btn o-btn--primary o-btn--lg o-btn--block${pendente === "email" ? " is-loading" : ""}`}
          disabled={ocupado}
        >
          Entrar
        </button>
      </form>
    </Arranque>
  );
}
