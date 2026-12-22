import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Arranque, EscolhaDoPapel, Erro, EXEMPLO_DA_ORGANIZACAO, ROTULO_DA_ORGANIZACAO } from "../auth/Arranque";
import { CampoDaPalavraPasse } from "../auth/PecasDaConta";
import { useErroDaLigacao } from "../auth/ligacaoDoEmail";
import { destinoDepoisDeEntrar, inicioDoPapel, useSessao } from "../auth/sessao";
import type { PapelDeRegisto } from "../auth/sessao";
import { supabase } from "../lib/supabase";

/** Onde a ligação do "Criar conta" leva, desde 15 de outubro de 2026: o
 *  Supabase abre a sessão pela ligação, e aqui escolhe-se a palavra-passe e
 *  nasce a organização (`concluirRegisto`). É o segundo passo do email primeiro:
 *  quem chega aqui provou que a caixa de correio é sua, e por isso é aqui, e não
 *  no formulário, que a palavra-passe se escolhe.
 *
 *  Fora das guardas, como a "Palavra-passe nova": quem chega tem sessão mas
 *  ainda não tem palavra-passe nem organização. Os campos vêm propostos do que o
 *  formulário escreveu, e a pessoa confirma-os: foram guardados quando a conta
 *  nasceu, e quem pediu a ligação pode não ter sido o dono do email.
 *
 *  Quem já tinha conta com este email entrou nela pela ligação: escolhe a
 *  palavra-passe, se a conta ainda não tem, ou pode mudá-la e seguir. Uma ligação
 *  que voltou com erro diz que já não vale, mesmo com outra sessão aberta neste
 *  browser; sem sessão, também. A conta lê-se sempre a da sessão
 *  (`utilizadorDaConta`), e não a do "Ver a app como". */
export function ConcluirRegisto() {
  const { utilizadorDaConta, contaSemOrganizacao, aCarregar, sair } = useSessao();
  const navegar = useNavigate();
  const erroDaLigacao = useErroDaLigacao();
  /* Sem conta lida, se há sessão: então foi a leitura da conta que falhou (sem
     rede, por exemplo), e não a ligação. `null` enquanto se pergunta. */
  const [haSessao, setHaSessao] = useState<boolean | null>(null);
  const semConta = !utilizadorDaConta && !contaSemOrganizacao;
  useEffect(() => {
    if (aCarregar || !semConta || !supabase) return;
    let vivo = true;
    void supabase.auth.getSession().then(({ data }) => { if (vivo) setHaSessao(data.session !== null); });
    return () => { vivo = false; };
  }, [aCarregar, semConta]);

  if (aCarregar) return null;

  if (erroDaLigacao || (semConta && haSessao === false)) {
    /* Com outra conta aberta neste browser, o "Criar conta" levava para o início
       dela (`SoVisitantes`): "Sair e pedir outra ligação" sai dela primeiro, só
       neste aparelho, como no "Não sou eu: sair". E "Continuar como" deixa quem é
       o dono dela continuar nela, também sem organização ou sem palavra-passe:
       "/" está debaixo da `Guarda`, que mostra o ecrã que lhe falta. */
    const contaAberta = utilizadorDaConta?.email ?? contaSemOrganizacao?.email ?? null;
    const pedirOutra = () => {
      if (contaAberta) sair();
      navegar("/criar-conta", { replace: true });
    };
    return (
      <Arranque
        titulo="A ligação já não vale"
        subtitulo={"Foi usada, ou passou mais de uma hora desde que se pediu. Peça outra: chega em poucos minutos."
          + (contaAberta ? ` Este browser tem aberta a conta ${contaAberta}.` : "")}
        rodape={contaAberta
          ? <Link to={utilizadorDaConta ? inicioDoPapel(utilizadorDaConta.papel) : "/"}>Continuar como {contaAberta}</Link>
          : <Link to="/entrar">Entrar</Link>}
      >
        <button type="button" className="o-btn o-btn--primary o-btn--lg o-btn--block" onClick={pedirOutra}>
          {contaAberta ? "Sair e pedir outra ligação" : "Pedir outra ligação"}
        </button>
      </Arranque>
    );
  }

  if (semConta) {
    if (haSessao === null) return null;
    return (
      <Arranque
        titulo="Sem ligação ao servidor"
        subtitulo="Entrou pela ligação, mas não foi possível ler a conta. Verifique a ligação à internet."
        rodape={<Link to="/entrar">Entrar</Link>}
      >
        <button type="button" className="o-btn o-btn--primary o-btn--lg o-btn--block" onClick={() => window.location.reload()}>
          Tentar outra vez
        </button>
      </Arranque>
    );
  }

  if (contaSemOrganizacao) return <ContaNova conta={contaSemOrganizacao} />;
  return <JaTinhaConta />;
}

/** A conta acabada de nascer pela ligação: a palavra-passe e a organização. */
function ContaNova({ conta }: {
  conta: { email: string; nome: string; organizacao: string; papel: PapelDeRegisto };
}) {
  const { concluirRegisto, sair } = useSessao();
  const navegar = useNavigate();
  const [palavraPasse, setPalavraPasse] = useState("");
  const [papel, setPapel] = useState<PapelDeRegisto>(conta.papel);
  const [nome, setNome] = useState(conta.nome);
  const [organizacao, setOrganizacao] = useState(conta.organizacao);
  const [aGuardar, setAGuardar] = useState(false);
  const [erro, setErro] = useState("");

  async function submeter(evento: FormEvent) {
    evento.preventDefault();
    if (aGuardar) return;
    setErro("");
    setAGuardar(true);
    try {
      const utilizador = await concluirRegisto({ palavraPasse, nome, papel, organizacao });
      navegar(destinoDepoisDeEntrar(utilizador.papel), { replace: true });
    } catch (causa) {
      setErro(causa instanceof Error ? causa.message : "Não foi possível criar a conta.");
      setAGuardar(false);
    }
  }

  return (
    <Arranque
      titulo="Escolha a palavra-passe"
      subtitulo={`Para a conta ${conta.email}. Confirme também os seus dados: é com eles que nasce a sua organização.`}
      rodape={
        <button
          type="button"
          className="o-btn o-btn--ghost"
          onClick={() => { sair(); navegar("/criar-conta", { replace: true }); }}
        >
          Não sou eu: sair
        </button>
      }
    >
      <form className="arranque__forma" onSubmit={submeter} noValidate>
        {erro && <Erro mensagem={erro} />}
        <CampoDaPalavraPasse
          id="palavra-passe-do-registo"
          email={conta.email}
          valor={palavraPasse}
          desativado={aGuardar}
          aoMudar={setPalavraPasse}
        />

        <EscolhaDoPapel papel={papel} desativado={aGuardar} aoMudar={setPapel} />

        <div className="o-field">
          <label className="o-field__label" htmlFor="nome-do-registo">Nome</label>
          <input
            id="nome-do-registo"
            className="o-input"
            autoComplete="name"
            placeholder="O seu nome."
            value={nome}
            disabled={aGuardar}
            onChange={(e) => setNome(e.target.value)}
          />
        </div>

        <div className="o-field">
          <label className="o-field__label" htmlFor="organizacao-do-registo">
            {ROTULO_DA_ORGANIZACAO}
            <span className="o-field__count">opcional</span>
          </label>
          <input
            id="organizacao-do-registo"
            className="o-input"
            autoComplete="organization"
            placeholder={EXEMPLO_DA_ORGANIZACAO}
            value={organizacao}
            disabled={aGuardar}
            onChange={(e) => setOrganizacao(e.target.value)}
          />
        </div>

        <button
          type="submit"
          className={`o-btn o-btn--primary o-btn--lg o-btn--block${aGuardar ? " is-loading" : ""}`}
          disabled={aGuardar}
        >
          Criar conta e entrar
        </button>
      </form>
    </Arranque>
  );
}

/** Quem já tinha conta com este email e entrou nela pela ligação do "Criar
 *  conta". Sem palavra-passe (a conta estava por confirmar, e confirmar
 *  anulou-a), escolhe-a, e não há "seguir" sem ela; com uma, pode mudá-la ou
 *  seguir com a de sempre. */
function JaTinhaConta() {
  const { utilizadorDaConta, definirPalavraPasse, precisaDePalavraPasse, temPalavraPasse } = useSessao();
  const navegar = useNavigate();
  /* Fixos à entrada: a conta relê-se ao guardar, antes de se sair daqui. */
  const [obrigatoria] = useState(precisaDePalavraPasse);
  const [jaTinha] = useState(temPalavraPasse);
  const [palavraPasse, setPalavraPasse] = useState("");
  const [aGuardar, setAGuardar] = useState(false);
  const [erro, setErro] = useState("");
  const email = utilizadorDaConta?.email ?? "";
  const inicio = utilizadorDaConta ? inicioDoPapel(utilizadorDaConta.papel) : "/";

  async function submeter(evento: FormEvent) {
    evento.preventDefault();
    if (aGuardar) return;
    setErro("");
    setAGuardar(true);
    try {
      await definirPalavraPasse(palavraPasse);
      navegar(inicio, { replace: true });
    } catch (causa) {
      setErro(causa instanceof Error ? causa.message : "Não foi possível guardar a palavra-passe.");
      setAGuardar(false);
    }
  }

  return (
    <Arranque
      titulo="Já tem conta na Hooses"
      subtitulo={obrigatoria
        ? `Entrou pela ligação na conta ${email}, que já existia e ainda não tem palavra-passe. Escolha-a agora: é `
          + "com ela que volta a entrar."
        : jaTinha
          ? `Entrou pela ligação na conta ${email}, que já existia. Pode escolher uma palavra-passe nova, ou seguir `
            + "com a de sempre."
          : `Entrou pela ligação na conta ${email}, que já existia e entra pelo Google. Pode escolher também uma `
            + "palavra-passe, ou seguir sem ela."}
      rodape={obrigatoria
        ? <Link to="/privacidade">Política de privacidade</Link>
        : <Link to={inicio}>{jaTinha ? "Seguir sem mudar" : "Seguir sem palavra-passe"}</Link>}
    >
      <form className="arranque__forma" onSubmit={submeter} noValidate>
        {erro && <Erro mensagem={erro} />}
        <CampoDaPalavraPasse
          id="palavra-passe-de-quem-ja-tinha"
          email={email}
          valor={palavraPasse}
          desativado={aGuardar}
          aoMudar={setPalavraPasse}
        />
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
