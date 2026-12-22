import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Arranque, Erro } from "../auth/Arranque";
import { MINIMO_DA_PALAVRA_PASSE, inicioDoPapel, useSessao } from "../auth/sessao";
import { useConviteDeAcesso } from "../acesso/vista";
import { Linhas } from "../componentes/Fichas";
import { Nota } from "../componentes/Nota";
import { Icone } from "../lib/Icone";

/** O que se escreve na barra de endereço quando a ligação do email volta com um
 *  erro (já usada, ou passou a hora): o Supabase põe-no no fragmento. */
const ERRO_NO_ENDERECO = /(?:^|[#&])error(?:_code)?=/;

/** Quanto tempo o Supabase pede entre dois emails para o mesmo endereço. */
const ESPERA_ENTRE_EMAILS = 60;

/** A página do convite para a app, em `/acesso/:token`, desde 14 de outubro de
 *  2026: a ligação que a gestão manda, da ficha do inquilino, a quem não veio por
 *  um convite da contratação (`acesso/loja.ts`).
 *
 *  Fora das guardas e do arranque das contas, como a do convite da contratação:
 *  quem a abre ainda não tem conta, ou tem uma sem casa. **A palavra-passe vem
 *  depois do email**, e não antes, de propósito: quem tivesse criado antes uma
 *  conta com o email da pessoa, com uma palavra-passe sua, ficava com ela,
 *  porque o Supabase não a troca numa conta por confirmar. Por isso:
 *
 *  1. "Mandar a ligação" manda um email para o endereço que a gestão tem da
 *     pessoa (`pedirLigacaoDeAcesso`), que cria a conta se ainda não houver;
 *  2. a ligação do email volta a esta página, com a sessão aberta por ela;
 *  3. a pessoa escolhe a palavra-passe, as outras sessões da conta fecham-se, e
 *     o convite aceita-se (`aceitarConviteDeAcesso`): a conta fica com a casa.
 *
 *  A base recusa aceitar com uma sessão que não se abriu pela ligação de um
 *  email, com outro email, depois do prazo ou na demonstração, e as recusas
 *  dizem-se como vêm. Uma ligação que não existe, ou da demonstração, diz só que
 *  não abre, sem dizer de quem é. */
export function Acesso() {
  const { token = "" } = useParams();
  const navegar = useNavigate();
  const {
    utilizadorDaConta, contaSemOrganizacao, aCarregar, pedirLigacaoDeAcesso, entrouPeloEmail, aceitarConviteDeAcesso,
  } = useSessao();
  const { vista, erro: erroDaLeitura, recarregar } = useConviteDeAcesso(token);
  const emailDaSessao = (utilizadorDaConta?.email ?? contaSemOrganizacao?.email ?? "").trim().toLowerCase();
  const doConvite = vista?.estado === "valido" ? vista.email : null;
  const mesmaPessoa = !!doConvite && emailDaSessao === doConvite;

  /* Se a sessão de agora se abriu pela ligação do email: só então se escolhe a
     palavra-passe. Pergunta-se pela sessão desse email, e é `null` enquanto se
     pergunta. A ligação do email abre esta página de novo, e por isso a
     resposta não muda enquanto ela estiver aberta. */
  const [verificado, setVerificado] = useState<{ email: string; sim: boolean } | null>(null);
  useEffect(() => {
    if (aCarregar || !mesmaPessoa) return;
    let vivo = true;
    entrouPeloEmail()
      .then((sim) => { if (vivo) setVerificado({ email: emailDaSessao, sim }); })
      .catch(() => { if (vivo) setVerificado({ email: emailDaSessao, sim: false }); });
    return () => { vivo = false; };
  }, [aCarregar, mesmaPessoa, emailDaSessao, entrouPeloEmail]);
  const pelaLigacao = !mesmaPessoa ? false : verificado?.email === emailDaSessao ? verificado.sim : null;

  /* A ligação do email que voltou com erro: diz-se uma vez, e limpa-se da barra
     para não voltar a aparecer ao recarregar. */
  const [erroDaLigacao] = useState(() => {
    if (typeof window === "undefined" || !ERRO_NO_ENDERECO.test(window.location.hash)) return "";
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    return "A ligação do email já não vale: já foi usada, ou passou mais de uma hora. Peça outra.";
  });

  if (aCarregar || (vista === undefined && !erroDaLeitura)) return null;

  if (vista === undefined) {
    return (
      <Arranque
        titulo="Sem ligação ao servidor"
        subtitulo={erroDaLeitura ?? undefined}
        rodape={<Link to="/entrar">Entrar</Link>}
      >
        <button type="button" className="o-btn o-btn--primary o-btn--lg o-btn--block" onClick={() => void recarregar()}>
          Tentar outra vez
        </button>
      </Arranque>
    );
  }

  if (vista === null) {
    return (
      <Arranque
        titulo="Esta ligação não abre nenhum convite"
        subtitulo={"Confirme que a abriu por inteiro, tal como a recebeu. Se continuar sem abrir, peça outra à "
          + "gestão da sua casa: uma ligação nova faz a anterior deixar de abrir."}
        rodape={<Link to="/entrar">Entrar</Link>}
      >
        {null}
      </Arranque>
    );
  }

  if (vista.estado === "aceite") {
    const dentro = utilizadorDaConta?.papel === "inquilino";
    return (
      <Arranque
        titulo="Este convite já foi usado"
        subtitulo="A conta já está ligada à casa: entre com ela."
        rodape={<Link to="/recuperar">Esqueci-me da palavra-passe</Link>}
      >
        <Link to={dentro ? inicioDoPapel("inquilino") : "/entrar"} className="o-btn o-btn--primary o-btn--lg o-btn--block">
          {dentro ? "Abrir a app" : "Entrar"}
        </Link>
      </Arranque>
    );
  }

  if (vista.estado === "caducado") {
    return (
      <Arranque
        titulo="Este convite já não vale"
        subtitulo={`Passou o prazo da ligação, ou o seu email mudou entretanto. Peça outra a ${
          vista.gestora ?? "quem gere a sua casa"}.`}
        rodape={<Link to="/entrar">Entrar</Link>}
      >
        {null}
      </Arranque>
    );
  }

  if (mesmaPessoa && pelaLigacao === null) return null;

  if (mesmaPessoa && pelaLigacao) {
    return (
      <EscolherPalavraPasse
        email={vista.email}
        aoGuardar={async (palavraPasse) => {
          const utilizador = await aceitarConviteDeAcesso(token, palavraPasse);
          navegar(inicioDoPapel(utilizador.papel), { replace: true });
        }}
      />
    );
  }

  return (
    <PedirLigacao
      nome={vista.nome}
      email={vista.email}
      casa={vista.casa}
      outraSessao={emailDaSessao && emailDaSessao !== vista.email ? emailDaSessao : null}
      erroInicial={erroDaLigacao}
      aoPedir={() => pedirLigacaoDeAcesso(token, vista.email)}
    />
  );
}

/** O primeiro passo: dizer para onde vai a ligação e mandá-la. Depois de
 *  mandada, a página diz para abrir o email, e deixa mandar outra vez ao fim do
 *  minuto que o Supabase pede. */
function PedirLigacao({ nome, email, casa, outraSessao, erroInicial, aoPedir }: {
  nome: string;
  email: string;
  casa: string | null;
  /** O email de uma sessão aberta que não é a desta pessoa. */
  outraSessao: string | null;
  erroInicial: string;
  aoPedir: () => Promise<void>;
}) {
  const [aMandar, setAMandar] = useState(false);
  const [mandada, setMandada] = useState(false);
  const [espera, setEspera] = useState(0);
  const [erro, setErro] = useState(erroInicial);

  useEffect(() => {
    if (espera <= 0) return;
    const relogio = setTimeout(() => setEspera((s) => s - 1), 1000);
    return () => clearTimeout(relogio);
  }, [espera]);

  async function mandar() {
    if (aMandar || espera > 0) return;
    setErro("");
    setAMandar(true);
    try {
      await aoPedir();
      setMandada(true);
      setEspera(ESPERA_ENTRE_EMAILS);
    } catch (causa) {
      setErro(causa instanceof Error ? causa.message : "Não foi possível mandar a ligação.");
    } finally {
      setAMandar(false);
    }
  }

  const rodape = <Link to="/privacidade">Política de privacidade</Link>;

  if (mandada) {
    return (
      <Arranque
        titulo="Abra o seu email"
        subtitulo={`Mandámos uma ligação para ${email}. Carregue nela, neste aparelho ou noutro, para escolher a `
          + "palavra-passe. Vale uma hora."}
        rodape={rodape}
      >
        <div className="arranque__forma">
          {erro && <Erro mensagem={erro} />}
          <p role="status" className="o-sr-only">Ligação mandada para {email}.</p>
          <Nota>Não chegou? Veja na pasta de spam, ou de correio indesejado.</Nota>
          <button
            type="button"
            className={`o-btn o-btn--secondary o-btn--lg o-btn--block${aMandar ? " is-loading" : ""}`}
            disabled={aMandar || espera > 0}
            onClick={() => void mandar()}
          >
            {espera > 0 ? `Mandar outra vez (daqui a ${espera} s)` : "Mandar outra vez"}
          </button>
        </div>
      </Arranque>
    );
  }

  return (
    <Arranque
      titulo="Entrar na app da casa"
      subtitulo={`Olá${nome ? `, ${nome}` : ""}. Na app${casa ? ` da casa ${casa}` : ""} vê o contrato, as rendas e `
        + "os documentos, e trata do dia a dia da casa."}
      rodape={rodape}
    >
      <div className="arranque__forma">
        {erro && <Erro mensagem={erro} />}
        <Linhas linhas={[{ rotulo: "Email", valor: email }]} />
        <p className="o-body-sm o-text-secondary">
          Para confirmar que este email é seu, mandamos-lhe uma ligação. Carregue nela e escolha a palavra-passe: é
          com ela que entra daqui em diante.
        </p>
        {outraSessao
          ? (
              <Nota tom="aviso">
                Está com a sessão de {outraSessao}. A ligação vai para {email}, e é essa a conta que fica com a casa.
              </Nota>
            )
          : <Nota>Não é o seu email? Peça à gestão que o corrija antes de continuar.</Nota>}
        <button
          type="button"
          className={`o-btn o-btn--primary o-btn--lg o-btn--block${aMandar ? " is-loading" : ""}`}
          disabled={aMandar}
          onClick={() => void mandar()}
        >
          Mandar a ligação
        </button>
      </div>
    </Arranque>
  );
}

/** O segundo passo, com a sessão que a ligação do email abriu: a palavra-passe,
 *  e a conta fica com a casa. */
function EscolherPalavraPasse({ email, aoGuardar }: {
  email: string;
  aoGuardar: (palavraPasse: string) => Promise<void>;
}) {
  const [palavraPasse, setPalavraPasse] = useState("");
  const [aMostrar, setAMostrar] = useState(false);
  const [aGuardar, setAGuardar] = useState(false);
  const [erro, setErro] = useState("");

  async function submeter(evento: FormEvent) {
    evento.preventDefault();
    if (aGuardar) return;
    setErro("");
    setAGuardar(true);
    try {
      await aoGuardar(palavraPasse);
    } catch (causa) {
      setErro(causa instanceof Error ? causa.message : "Não foi possível guardar a palavra-passe.");
      setAGuardar(false);
    }
  }

  return (
    <Arranque
      titulo="Escolha a palavra-passe"
      subtitulo={`Para a conta ${email}. É com ela que entra na app daqui em diante; se já tinha uma, pode escrever a mesma.`}
      rodape={<Link to="/privacidade">Política de privacidade</Link>}
    >
      <form className="arranque__forma" onSubmit={submeter} noValidate>
        {erro && <Erro mensagem={erro} />}
        <input type="email" className="o-sr-only" autoComplete="username" value={email} readOnly tabIndex={-1} aria-hidden="true" />
        <div className="o-field">
          <label className="o-field__label" htmlFor="palavra-passe-do-acesso">Palavra-passe</label>
          <div className="o-input-group o-input-group--lead o-input-group--trail">
            <span className="o-input-group__lead"><Icone nome="lock" /></span>
            <input
              id="palavra-passe-do-acesso"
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
