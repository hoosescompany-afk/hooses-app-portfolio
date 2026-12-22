import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useLocation } from "react-router-dom";
import { Arranque, Erro } from "../auth/Arranque";
import { useSessao } from "../auth/sessao";
import { Icone } from "../lib/Icone";
import { SEM_LIGACAO, supabase } from "../lib/supabase";

/** "Esqueci-me da palavra-passe", desde a fase 6 da passagem ao servidor: pede
 *  o email e manda uma ligação para criar uma palavra-passe nova
 *  (`NovaPalavraPasse`). **Não diz se há conta com esse email**: a mesma frase
 *  em todos os casos, para ninguém usar este ecrã para saber quem tem conta. O
 *  email sai pelo serviço de email que o Bruno liga ao Supabase (o Resend). */
export function RecuperarPalavraPasse() {
  const { pedirNovaPalavraPasse } = useSessao();
  const local = useLocation() as { state?: { email?: string } };
  const [email, setEmail] = useState(local.state?.email ?? "");
  const [aEnviar, setAEnviar] = useState(false);
  const [enviado, setEnviado] = useState("");
  const [erro, setErro] = useState(supabase ? "" : SEM_LIGACAO);

  async function submeter(evento: FormEvent) {
    evento.preventDefault();
    setErro("");
    setAEnviar(true);
    try {
      await pedirNovaPalavraPasse(email);
      setEnviado(email.trim().toLowerCase());
    } catch (causa) {
      setErro(causa instanceof Error ? causa.message : "Não foi possível enviar o email.");
    } finally {
      setAEnviar(false);
    }
  }

  if (enviado) {
    return (
      <Arranque
        titulo="Veja o seu correio"
        subtitulo={`Se houver uma conta com ${enviado}, chega-lhe daqui a pouco um email com uma ligação para criar `
          + "uma palavra-passe nova. A ligação vale uma hora. Não chegou? Veja no lixo eletrónico."}
        rodape={<Link to="/entrar">Voltar a entrar</Link>}
      >
        {null}
      </Arranque>
    );
  }

  return (
    <Arranque
      titulo="Esqueci-me da palavra-passe"
      subtitulo="Escreva o correio eletrónico da sua conta. Mandamos-lhe uma ligação para criar uma palavra-passe nova."
      rodape={<Link to="/entrar">Voltar a entrar</Link>}
    >
      <form className="arranque__forma" onSubmit={submeter} noValidate>
        {erro && <Erro mensagem={erro} />}
        <div className="o-field">
          <label className="o-field__label" htmlFor="email-recuperar">Correio eletrónico</label>
          <div className="o-input-group o-input-group--lead">
            <span className="o-input-group__lead"><Icone nome="mail" /></span>
            <input
              id="email-recuperar"
              className="o-input"
              type="email"
              autoComplete="email"
              placeholder="nome@exemplo.pt"
              value={email}
              disabled={aEnviar || !supabase}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
        </div>
        <button
          type="submit"
          className={`o-btn o-btn--primary o-btn--lg o-btn--block${aEnviar ? " is-loading" : ""}`}
          disabled={aEnviar || !supabase}
        >
          Enviar a ligação
        </button>
      </form>
    </Arranque>
  );
}
