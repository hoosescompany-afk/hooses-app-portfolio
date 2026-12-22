import { useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  Arranque, BotaoGoogle, EscolhaDoPapel, Erro, EXEMPLO_DA_ORGANIZACAO, Ou, ROTULO_DA_ORGANIZACAO,
} from "../auth/Arranque";
import { ENTRAR_COM_GOOGLE, useSessao } from "../auth/sessao";
import { textoDeMandarOutra, useEsperaEntreEmails } from "../auth/ligacaoDoEmail";
import { Nota } from "../componentes/Nota";
import type { PapelDeRegisto } from "../auth/sessao";
import { Icone } from "../lib/Icone";
import { SEM_LIGACAO, supabase } from "../lib/supabase";

/* O email primeiro, e a palavra-passe depois, desde 15 de outubro de 2026: o
   formulário manda uma ligação para o email, e é ao abri-la que se escolhe a
   palavra-passe e nasce a organização (`ConcluirRegisto`, em
   `/criar-conta/continuar`). Pedir a palavra-passe aqui deixava que quem
   registasse primeiro o email de outra pessoa ficasse com a conta.

   O "Continuar com Google" aparece quando o Google está ligado
   (`ENTRAR_COM_GOOGLE`, fase 6 da passagem ao servidor). Quem cria a conta com
   ele não passa por este formulário: volta à app sem organização, e o arranque
   pede-lhe o perfil e o nome dela (`ContaSemOrganizacao`). */
type Pendente = "nenhum" | "email" | "google";

export function CriarConta() {
  const { pedirLigacaoDeRegisto, entrarComGoogle } = useSessao();

  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [papel, setPapel] = useState<PapelDeRegisto>("proprietario");
  const [organizacao, setOrganizacao] = useState("");
  const [aceitaTermos, setAceitaTermos] = useState(false);
  const [pendente, setPendente] = useState<Pendente>("nenhum");
  const [erro, setErro] = useState(supabase ? "" : SEM_LIGACAO);
  /* O correio para onde foi a ligação, no ecrã "Abra o seu email". */
  const [enviada, setEnviada] = useState("");
  /* O último para onde foi, que fica depois de se voltar ao formulário: pedir
     outra para ele antes do minuto dava a recusa do Supabase. */
  const [ultimoEnviado, setUltimoEnviado] = useState("");
  /* "Mandar outra vez": a frase que diz que foi, ou a recusa. */
  const [reenvio, setReenvio] = useState({ aEnviar: false, frase: "", erro: "" });
  const [espera, comecarAEsperar] = useEsperaEntreEmails();

  const ocupado = pendente !== "nenhum" || !supabase;

  async function pedir() {
    setErro("");
    const correio = email.trim().toLowerCase();
    if (espera > 0 && correio === ultimoEnviado) {
      setEnviada(correio);
      return;
    }
    setPendente("email");
    try {
      await pedirLigacaoDeRegisto({ nome, email, papel, organizacao });
      setEnviada(correio);
      setUltimoEnviado(correio);
      comecarAEsperar();
    } catch (causa) {
      setErro(causa instanceof Error ? causa.message : "Não foi possível mandar a ligação.");
    }
    setPendente("nenhum");
  }

  async function mandarOutraVez() {
    if (reenvio.aEnviar || espera > 0) return;
    setReenvio({ aEnviar: true, frase: "", erro: "" });
    try {
      await pedirLigacaoDeRegisto({ nome, email: enviada, papel, organizacao });
      setReenvio({ aEnviar: false, frase: "Mandámos outra ligação: vale a mais recente.", erro: "" });
      comecarAEsperar();
    } catch (causa) {
      setReenvio({ aEnviar: false, frase: "", erro: causa instanceof Error ? causa.message : "Não foi possível mandar outra." });
    }
  }

  /* Sai da app para o Google, e volta com a sessão: não há nada para onde ir
     daqui. Só uma recusa fica no ecrã. */
  async function comGoogle() {
    setErro("");
    setPendente("google");
    try {
      await entrarComGoogle();
    } catch (causa) {
      setErro(causa instanceof Error ? causa.message : "Não foi possível continuar com o Google.");
      setPendente("nenhum");
    }
  }

  function submeter(evento: FormEvent) {
    evento.preventDefault();
    if (!aceitaTermos) {
      setErro("Falta aceitar os termos e a política de privacidade.");
      return;
    }
    void pedir();
  }

  if (enviada) {
    return (
      <Arranque
        titulo="Abra o seu email"
        subtitulo={`Mandámos uma ligação para ${enviada}. Carregue nela, neste aparelho ou noutro, para escolher a `
          + "palavra-passe e entrar. Vale uma hora."}
        rodape={
          <>
            {/* Volta ao formulário, para mandar a ligação para outro email. Um nome
                ou uma organização com um erro corrige-se no passo da ligação, que
                os propõe e deixa mudar: mandar outra vez para o mesmo email não os
                muda, que o Supabase guarda os do primeiro pedido. */}
            <button
              type="button"
              className="o-btn o-btn--ghost"
              onClick={() => { setEnviada(""); setReenvio({ aEnviar: false, frase: "", erro: "" }); }}
            >
              Usar outro email
            </button>
            <Link to="/entrar">Entrar</Link>
          </>
        }
      >
        <div className="arranque__forma">
          {reenvio.erro && <Erro mensagem={reenvio.erro} />}
          <p role="status" className={reenvio.frase ? "o-body-sm o-text-secondary" : "o-sr-only"}>
            {reenvio.frase || `Ligação mandada para ${enviada}.`}
          </p>
          <Nota>Não chegou? Veja na pasta de spam, ou de correio indesejado.</Nota>
          <button
            type="button"
            className={`o-btn o-btn--secondary o-btn--lg o-btn--block${reenvio.aEnviar ? " is-loading" : ""}`}
            disabled={reenvio.aEnviar || espera > 0}
            onClick={() => void mandarOutraVez()}
          >
            {textoDeMandarOutra("Mandar outra vez", espera)}
          </button>
        </div>
      </Arranque>
    );
  }

  return (
    <Arranque
      titulo="Criar conta"
      figuras
      /* A unidade de cobrança é a unidade activa: um quarto com contrato em
         vigor, ou uma casa arrendada inteira, que conta como uma. A contagem
         é `unidadesActivas`, em `gestao/dados.ts`. */
      subtitulo="A cobrança é feita por unidade arrendada ativa, seja ela quarto ou casa."
      destaque="30 dias de utilização gratuita."
      rodape={
        <>
          <span className="o-text-secondary">Já tem conta?</span> <Link to="/entrar">Entrar</Link>
        </>
      }
    >
      {ENTRAR_COM_GOOGLE && (
        <>
          <BotaoGoogle
            aEsperar={pendente === "google"}
            desativado={ocupado}
            onClick={() => void comGoogle()}
            texto="Criar conta com Google"
          />
          <Ou />
        </>
      )}

      <form className="arranque__forma" onSubmit={submeter} noValidate>
        {erro && <Erro mensagem={erro} />}

        <EscolhaDoPapel papel={papel} desativado={ocupado} aoMudar={setPapel} />

        <div className="o-field">
          <label className="o-field__label" htmlFor="nome">Nome</label>
          <input
            id="nome"
            className="o-input"
            autoComplete="name"
            placeholder="O seu nome."
            value={nome}
            disabled={ocupado}
            onChange={(e) => setNome(e.target.value)}
          />
        </div>

        <div className="o-field">
          <label className="o-field__label" htmlFor="organizacao">
            {ROTULO_DA_ORGANIZACAO}
            <span className="o-field__count">opcional</span>
          </label>
          <input
            id="organizacao"
            className="o-input"
            autoComplete="organization"
            placeholder={EXEMPLO_DA_ORGANIZACAO}
            value={organizacao}
            disabled={ocupado}
            onChange={(e) => setOrganizacao(e.target.value)}
          />
        </div>

        <div className="o-field">
          <label className="o-field__label" htmlFor="email-registo">Correio eletrónico</label>
          <div className="o-input-group o-input-group--lead">
            <span className="o-input-group__lead"><Icone nome="mail" /></span>
            <input
              id="email-registo"
              className="o-input"
              type="email"
              autoComplete="email"
              placeholder="seuemail@email.com"
              value={email}
              disabled={ocupado}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <span className="o-field__hint">Mandamos para aqui a ligação com que escolhe a palavra-passe.</span>
        </div>

        <label className="o-choice">
          <input
            type="checkbox"
            checked={aceitaTermos}
            disabled={ocupado}
            onChange={(e) => setAceitaTermos(e.target.checked)}
          />
          <span className="o-choice__box" />
          {/* A frase vai num só elemento: o `.o-choice__text` empilha em coluna
              cada pedaço solto, e a ligação e o ponto final ficavam cada um na
              sua linha. */}
          <span className="o-choice__text">
            <span>
              Aceito os{" "}
              <a href="https://www.hooses.com/termos" target="_blank" rel="noreferrer">termos de utilização</a> e a{" "}
              <a href="https://www.hooses.com/privacidade" target="_blank" rel="noreferrer">política de privacidade</a>.
            </span>
          </span>
        </label>

        <button
          type="submit"
          className={`o-btn o-btn--primary o-btn--lg o-btn--block${pendente === "email" ? " is-loading" : ""}`}
          disabled={ocupado}
        >
          Mandar a ligação
        </button>
      </form>
    </Arranque>
  );
}
