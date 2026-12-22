import { useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Arranque, EscolhaDoPapel, Erro, EXEMPLO_DA_ORGANIZACAO, ROTULO_DA_ORGANIZACAO } from "./Arranque";
import { destinoDepoisDeEntrar, useSessao } from "./sessao";
import type { PapelDeRegisto } from "./sessao";

/** O ecrã de uma conta com sessão que não pertence a nenhuma organização, desde
 *  a fase 6 da passagem ao servidor. Acontece a quem cria a conta com o Google,
 *  que não passa pelo formulário de registo da app, a quem abriu a ligação do
 *  "Criar conta" e saiu do passo dela antes de criar a organização (os campos vêm
 *  propostos do que escreveu), e a um inquilino cuja conta ainda não está ligada
 *  a nenhuma casa. Uma conta sem palavra-passe vê antes o ecrã de a escolher
 *  (`ContaSemPalavraPasse`).
 *
 *  Até aí a app punha a conta fora, com uma frase no ecrã de entrar; agora
 *  fica, e o ecrã diz as duas saídas: quem gere casas cria a sua organização
 *  aqui, como o registo a criaria (`criarOrganizacao`, a função
 *  `criar_organizacao` da base); quem é inquilino abre a ligação que a gestão
 *  lhe mandou, que é o que liga a conta à casa: a do convite da contratação
 *  (`/convite/:token`), antes de o contrato estar assinado, ou a do convite para a
 *  app (`/acesso/:token`). E "Sair", para entrar com outra conta.
 *
 *  Uma conta que nasceu no fim do convite (`doConvite`) e saiu antes de se juntar
 *  ao contrato lê primeiro que abra outra vez a ligação do convite, e o formulário
 *  da organização fica por trás de um botão, sem o perfil proposto. Não há botão
 *  para o convite: o token dos metadados escreve-o quem pediu a primeira ligação,
 *  e podia ser o convite de outra gestão. */
export function ContaSemOrganizacao() {
  const { contaSemOrganizacao, criarOrganizacao, sair } = useSessao();
  const navegar = useNavigate();
  const doConvite = contaSemOrganizacao?.doConvite === true;
  const [comFormulario, setComFormulario] = useState(!doConvite);
  /* Propostos do que o "Criar conta" escreveu, quando a conta nasceu por ele. */
  const [papel, setPapel] = useState<PapelDeRegisto>(contaSemOrganizacao?.papel ?? "proprietario");
  const [nome, setNome] = useState(contaSemOrganizacao?.nome ?? "");
  const [organizacao, setOrganizacao] = useState(contaSemOrganizacao?.organizacao ?? "");
  const [aCriar, setACriar] = useState(false);
  const [erro, setErro] = useState("");

  async function submeter(evento: FormEvent) {
    evento.preventDefault();
    setErro("");
    setACriar(true);
    try {
      const utilizador = await criarOrganizacao({ nome, papel, organizacao });
      navegar(destinoDepoisDeEntrar(utilizador.papel), { replace: true });
    } catch (causa) {
      setErro(causa instanceof Error ? causa.message : "Não foi possível criar a organização.");
      setACriar(false);
    }
  }

  return (
    <Arranque
      titulo="A conta ainda não tem onde entrar"
      subtitulo={doConvite
        ? `Entrou como ${contaSemOrganizacao?.email ?? ""}, e a conta ainda não está junta ao seu contrato. Abra outra `
          + "vez a ligação do convite que a gestão da sua casa lhe mandou: é lá que a junta."
        : `Entrou como ${contaSemOrganizacao?.email ?? ""}. Se é inquilino, abra a ligação que a gestão da sua casa lhe `
          + "mandou: a do convite, para juntar a conta ao contrato, ou a de entrar na app, com o contrato assinado. Se "
          + "gere casas, crie aqui a sua organização."}
      rodape={
        <button type="button" className="o-btn o-btn--ghost" onClick={sair}>
          Sair e entrar com outra conta
        </button>
      }
    >
      {!comFormulario ? (
        <button type="button" className="o-btn o-btn--secondary o-btn--lg o-btn--block" onClick={() => setComFormulario(true)}>
          Gere casas? Crie a sua organização
        </button>
      ) : (
        <form className="arranque__forma" onSubmit={submeter} noValidate>
          {erro && <Erro mensagem={erro} />}

          <EscolhaDoPapel papel={papel} desativado={aCriar} aoMudar={setPapel} />

          <div className="o-field">
            <label className="o-field__label" htmlFor="nome-da-conta">Nome</label>
            <input
              id="nome-da-conta"
              className="o-input"
              autoComplete="name"
              placeholder="O seu nome"
              value={nome}
              disabled={aCriar}
              onChange={(e) => setNome(e.target.value)}
            />
          </div>

          <div className="o-field">
            <label className="o-field__label" htmlFor="organizacao-da-conta">
              {ROTULO_DA_ORGANIZACAO}
              <span className="o-field__count">opcional</span>
            </label>
            <input
              id="organizacao-da-conta"
              className="o-input"
              autoComplete="organization"
              placeholder={EXEMPLO_DA_ORGANIZACAO}
              value={organizacao}
              disabled={aCriar}
              onChange={(e) => setOrganizacao(e.target.value)}
            />
          </div>

          <button
            type="submit"
            className={`o-btn o-btn--primary o-btn--lg o-btn--block${aCriar ? " is-loading" : ""}`}
            disabled={aCriar}
          >
            Criar a minha organização
          </button>
        </form>
      )}
    </Arranque>
  );
}
