import { useEffect, useRef, useState } from "react";
import type { FormEvent, InputHTMLAttributes, ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Erro } from "../auth/Arranque";
import { inicioDoPapel, useSessao } from "../auth/sessao";
import { CampoDaPalavraPasse } from "../auth/PecasDaConta";
import { textoDeMandarOutra, useErroDaLigacao, useEsperaEntreEmails } from "../auth/ligacaoDoEmail";
import { CampoDoFormulario, ErroDoCampo } from "../componentes/CampoDoFormulario";
import { CondicoesDoConvite } from "../componentes/CondicoesDoConvite";
import { Linhas } from "../componentes/Fichas";
import type { Linha } from "../componentes/Fichas";
import { Nota } from "../componentes/Nota";
import {
  CAMPOS_DO_PASSO, ESTADOS_CIVIS, NOMES_DOS_CAMPOS, PASSOS_DO_CONVITE, TIPOS_DE_DOCUMENTO,
  alteracaoDoCampo, anosAntes, camposComValor, comMaiuscula, diaSeguinte, emFrase, errosDoConvite,
  hojeLocal, indiceDoPasso, passoCompleto, passoDoCampo, passoParaContinuar, valorDoCampo,
} from "../contratacao/formularioDoConvite";
import type { CampoDoConvite, PassoDoConvite } from "../contratacao/formularioDoConvite";
import { diaValido, nifEscrito, telemovelEscrito } from "../contratacao/rascunhos";
import type { AlteracaoDosDados, DadosDoConvite } from "../contratacao/rascunhos";
import {
  abrirConvite, guardarConvite, preencherConvite, recarregarConvite, useConvite,
} from "../contratacao/vistaDoConvite";
import type { VistaDoConvite } from "../contratacao/vistaDoConvite";
import { gestoraNaFrase } from "../organizacao/gestora";
import { Icone } from "../lib/Icone";
import { data, isoLocal } from "../lib/formato";

/** O formulário do futuro inquilino, em `/convite/:token`.
 *
 *  **Fora da área autenticada**: quem o abre ainda não tem conta, e a ligação
 *  é a única chave. Por isso não há casca nem menu — só a marca, a atmosfera e
 *  o vidro, para quem chega por uma mensagem de WhatsApp saber de quem é a
 *  página antes de lhe dar o NIF.
 *
 *  **Pensado para o telemóvel primeiro**, que é onde a ligação se abre: uma
 *  coluna só, um passo de cada vez, alvos de 44 px, e o teclado certo em cada
 *  campo (o numérico no NIF, o de telefone no telemóvel). No computador é a
 *  mesma coluna, mais larga.
 *
 *  Pela ordem do caderno de encargos: as condições, só de leitura, antes de
 *  qualquer dado — a pessoa sabe ao que vai antes de dizer quem é —; os dados
 *  pessoais; o documento; o contacto de emergência; e o consentimento, com o
 *  resumo do que se vai confirmar. Depois de confirmado, a mesma ligação
 *  mostra a confirmação e o que acontece a seguir.
 *
 *  **Guarda-se à medida que se escreve**, campo a campo, no servidor
 *  (`guardarConvite`, em `vistaDoConvite.ts`): quem fecha e volta pela mesma
 *  ligação, neste aparelho ou noutro,
 *  continua onde ia, que se conta do que está guardado
 *  (`passoParaContinuar`). Os erros dizem-se por palavras, junto ao campo, e
 *  só depois de a pessoa sair dele ou tentar avançar: quem está a meio de
 *  escrever o NIF não precisa de ouvir que ainda só tem quatro algarismos.
 *  Avançar com erros não avança: leva o foco ao primeiro e anuncia quantos
 *  são. */
export function Convite() {
  const { token } = useParams<{ token: string }>();
  const { vista, erro } = useConvite(token);
  const estado = vista?.convite.estado;
  /* Se a confirmação aparece porque a pessoa acabou de confirmar, ou porque
     abriu uma ligação já confirmada. Só no primeiro caso o foco vai ao título:
     a página mudou-lhe debaixo dos dedos, e quem ouve o ecrã tem de o saber. */
  const [acabouDeConfirmar, setAcabouDeConfirmar] = useState(false);
  /* Quem tem sessão na gestão e abre a ligação está a ver o que o inquilino vê
     — copiou-a e experimentou-a —, e não é o inquilino a abri-la. A conta, e não
     o residente do "Ver a app como"; e não a pessoa do convite, que pode gerir
     outra organização e vem cá juntar a conta (a base recusa a gestão da
     organização do convite). */
  const { utilizadorDaConta, aCarregar } = useSessao();
  const emailDaConta = (utilizadorDaConta?.email ?? "").trim().toLowerCase();
  const emailDoConvite = (vista?.convite.dados.email || vista?.convite.email || "").trim().toLowerCase();
  const daGestao = utilizadorDaConta !== null && utilizadorDaConta.papel !== "inquilino" && emailDaConta !== emailDoConvite;

  /* A ligação abriu-se: o gestor passa a ver "A preencher" em vez de "Por
     abrir". Só da primeira vez, que é a regra da loja; a segunda chamada do
     modo estrito não muda nada. Aberta pela própria gestão não conta: o
     gestor ficava a ler "A preencher" de um convite que ninguém abriu. Se
     escrever alguma coisa, aí sim, que é preencher. */
  useEffect(() => {
    if (token && estado === "porAbrir" && !aCarregar && !daGestao) abrirConvite(token);
  }, [token, estado, aCarregar, daGestao]);

  const confirmado = vista && (vista.convite.estado === "preenchido" || vista.fase === "assinado");
  useTituloDoSeparador(
    vista === undefined ? "Contrato de arrendamento"
      : !vista ? "Convite não encontrado" : confirmado ? "Dados confirmados" : "Contrato de arrendamento",
  );

  /* Ainda a perguntar ao servidor: a moldura, e a razão se ele não respondeu. */
  if (token && vista === undefined) return <Moldura><AAbrir erro={erro} /></Moldura>;
  if (!vista || !token) return <Moldura><NaoEncontrado /></Moldura>;
  if (confirmado) {
    return (
      <Moldura>
        <Confirmacao token={token} vista={vista} focar={acabouDeConfirmar} daGestao={daGestao} />
      </Moldura>
    );
  }
  /* Com a chave do token: outra ligação no mesmo separador é outro formulário,
     e não pode herdar o passo nem os campos tocados da anterior. */
  return (
    <Moldura>
      <Formulario
        key={token}
        token={token}
        vista={vista}
        erroDoServidor={erro}
        daGestao={daGestao}
        aoConfirmar={() => setAcabouDeConfirmar(true)}
      />
    </Moldura>
  );
}

/** O título do separador, que é o que se lê na lista de separadores do
 *  telemóvel quando a ligação fica aberta para acabar mais tarde. */
function useTituloDoSeparador(titulo: string) {
  useEffect(() => {
    const antes = document.title;
    document.title = `${titulo} · Hooses`;
    return () => { document.title = antes; };
  }, [titulo]);
}

/** A moldura das três versões da página: a marca em cima e uma coluna. A
 *  marca não leva a lado nenhum — quem aqui está não tem conta onde entrar. */
function Moldura({ children }: { children: ReactNode }) {
  return (
    <div className="convite">
      <header className="convite__topo">
        <img className="convite__marca" src="/marca/logotipo-indigo.svg" alt="Hooses" />
      </header>
      <main className="convite__conteudo">{children}</main>
    </div>
  );
}

/** O cabeçalho da página: o que é, onde, e uma frase de apoio. */
function Cabecalho({ titulo, children, focar = false }: {
  titulo: string;
  children?: ReactNode;
  /** Leva o foco ao título quando aparece: é o que diz a quem ouve o ecrã que
   *  a página mudou, depois de confirmar. */
  focar?: boolean;
}) {
  const h1 = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focar) h1.current?.focus();
  }, [focar]);
  return (
    <div className="convite__cabecalho">
      <p className="o-overline">Contrato de arrendamento</p>
      <h1 ref={h1} className="titulo" tabIndex={-1}>{titulo}</h1>
      {children && <p className="subtitulo">{children}</p>}
    </div>
  );
}

/** "Quarto 5 · Barreiro T4", como a gestão escreve onde fica um contrato. */
const ondeFica = (vista: VistaDoConvite) => `${vista.unidade.nome} · ${vista.casa.nome}`;

const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0] ?? "";

/* --- A ligação que não abre nada ---------------------------------------------- */

/** Uma ligação que não corresponde a nenhum convite: nunca existiu, foi
 *  copiada a meio, o titular foi tirado ou o rascunho foi apagado. A página
 *  não distingue os casos — não diz a ninguém que um convite existiu — e diz
 *  o que fazer. Nunca uma página em branco. */
function NaoEncontrado() {
  return (
    <>
      <Cabecalho titulo="Esta ligação não abre nenhum convite" />
      <section className="o-card">
        <div className="o-card__body">
          <p className="o-body-sm">
            Pode ter sido copiada só em parte, ou o convite já foi retirado. Peça uma ligação nova a
            quem lha enviou.
          </p>
        </div>
      </section>
    </>
  );
}

/** Enquanto o convite não chega do servidor; e, se ele não responder, porquê. */
function AAbrir({ erro }: { erro: string | null }) {
  return (
    <>
      <Cabecalho titulo={erro ? "O convite não abriu" : "A abrir o convite…"} />
      {erro && (
        <section className="o-card">
          <div className="o-card__body">
            <p className="o-body-sm">{erro}</p>
            <p className="o-body-sm o-text-secondary">
              Verifique a ligação à internet e volte a abrir esta página.
            </p>
          </div>
        </section>
      )}
    </>
  );
}

/* --- A confirmação ------------------------------------------------------------ */

/** O que a ligação mostra depois de a pessoa confirmar os dados: que ficaram
 *  confirmados, o que acontece a seguir e em que ponto está, e as condições à
 *  mão.
 *
 *  Cada ponto do "a seguir" sai da fase do rascunho, e só se dá por feito o
 *  que aconteceu: o contrato só "seguiu por email" depois de o gestor o marcar
 *  como enviado — a app abre-lhe o email, mas não sabe se ele carregou em
 *  enviar. */
function Confirmacao({ token, vista, focar, daGestao }: {
  token: string;
  vista: VistaDoConvite;
  focar: boolean;
  /** Quem vê tem sessão na gestão: não cria a conta de ninguém. */
  daGestao: boolean;
}) {
  const { convite, fase, titulares } = vista;
  const email = convite.dados.email.trim();
  const nome = primeiroNome(convite.dados.nome);
  const assinado = fase === "assinado";
  const enviado = fase === "aEsperaDeAssinaturas" || assinado;
  const gerado = fase === "prontoAEnviar" || enviado;
  const todos = fase !== "aEsperaDosDados";

  const frase = assinado
    ? "O contrato está assinado por todos. Já não há nada a preencher por esta ligação."
    : enviado
      ? `O contrato seguiu por email para ${email}, para o assinar. Se não o encontrar, procure também no correio não desejado.`
      : !todos
        ? `Obrigado, ${nome}. Ainda falta o outro titular confirmar os dados. Depois, o gestor prepara o contrato e envia-o por email para assinar.`
        : `Obrigado, ${nome}. O gestor vai preparar o contrato e enviá-lo por email para ${email}, para o assinar.`;

  /* Duas linhas de baixo possíveis, e não são a mesma coisa. A `legenda` diz
     quando — "Confirmados a 7 Out 2026" — e é legenda de valor, a 12. O
     `apoio` diz para onde — o email —, e é texto de apoio dentro de um
     cartão, a 14 e a 13 (`ESCALA-DE-TEXTO.md`). */
  const etapas: { texto: string; legenda?: string; apoio?: string; feita: boolean }[] = [
    {
      texto: "Os seus dados",
      legenda: convite.preenchidoEm ? `Confirmados a ${data(convite.preenchidoEm)}` : undefined,
      feita: true,
    },
    ...(titulares > 1 ? [{ texto: "Os dados do outro titular", feita: todos }] : []),
    { texto: "O gestor prepara o contrato", feita: gerado },
    { texto: "O contrato segue por email, para assinar", apoio: email, feita: enviado },
    { texto: "Assinado por todos", feita: assinado },
  ];
  const atual = etapas.findIndex((e) => !e.feita);

  return (
    <>
      <Cabecalho titulo={assinado ? "Contrato assinado" : "Dados confirmados"} focar={focar}>
        {ondeFica(vista)}
      </Cabecalho>

      <section className="o-card" aria-labelledby="convite-a-seguir">
        <div className="o-card__body convite__corpo">
          <div className="convite__passo-cabecalho">
            <h2 id="convite-a-seguir" className="o-h3">O que acontece a seguir</h2>
            <p className="o-body-sm o-text-secondary">{frase}</p>
          </div>
          <ol className="convite__etapas">
            {etapas.map((e, i) => (
              <li
                key={e.texto}
                className={`convite__etapa${e.feita ? " is-feita" : ""}${i === atual ? " is-atual" : ""}`}
                aria-current={i === atual ? "step" : undefined}
              >
                <span className="convite__bola" aria-hidden="true">
                  {e.feita ? <Icone nome="check" tamanho={16} /> : i + 1}
                </span>
                <span className="convite__etapa-texto">
                  <span>
                    {e.texto}
                    <span className="o-sr-only">{e.feita ? ", feito" : ", por fazer"}</span>
                  </span>
                  {e.legenda && <span className="o-caption legenda-de-valor">{e.legenda}</span>}
                  {e.apoio && <span className="convite__etapa-apoio">{e.apoio}</span>}
                </span>
              </li>
            ))}
          </ol>
          <Nota>
            {vista.gestora.email ? (
              <>
                Para corrigir algum dado, fale com a gestão:{" "}
                <a href={`mailto:${vista.gestora.email}`}>{vista.gestora.email}</a>.
              </>
            ) : "Para corrigir algum dado, fale com a gestão, que lhe mandou esta ligação."}
          </Nota>
        </div>
      </section>

      {!daGestao && <ContaDoInquilino token={token} vista={vista} />}

      <section className="o-card" aria-labelledby="convite-as-condicoes">
        <div className="o-card__body convite__corpo">
          <h2 id="convite-as-condicoes" className="o-h3">As condições</h2>
          <CondicoesDoConvite vista={vista} />
        </div>
      </section>
    </>
  );
}

/** A conta do inquilino, no fim do convite (caderno da passagem ao servidor,
 *  decisão 3): é o momento em que a app já sabe quem a pessoa é. O email é o que
 *  ela confirmou, e não se escolhe aqui: é por ele que a gestão a reconhece, e a
 *  base só liga ao convite a conta com esse email.
 *
 *  **O email primeiro, e a palavra-passe depois**, desde 15 de outubro de 2026:
 *  "Mandar a ligação" manda a ligação para o email, e cria a conta se ainda não
 *  houver (`pedirLigacaoDaContaDoInquilino`). Ao voltar por ela, com a sessão que
 *  ela abre, a pessoa escolhe a palavra-passe e junta a conta a este convite
 *  (`ligarContaAoConvite`), num gesto só, como no convite para a app: só uma
 *  sessão aberta pela ligação junta a conta, e as outras sessões fecham-se. Uma
 *  sessão de palavra-passe com o mesmo email pede a ligação. Pedi-la antes
 *  deixava que quem tivesse esta ligação criasse a conta com uma palavra-passe
 *  sua; e a conta já não se liga ao convite ao nascer, que deixava qualquer
 *  gestão prender a sua organização a um email que não era seu. Quem já tinha
 *  conta com este email junta-a aqui da mesma maneira.
 *
 *  Antes de o contrato estar assinado, a conta entra e diz que o contrato ainda
 *  está a caminho; depois, é a app do residente. Enquanto a sessão chega, não
 *  mostra nada: um toque em "Mandar outra ligação" nesse instante gastava o
 *  minuto do limite. */
function ContaDoInquilino({ token, vista }: { token: string; vista: VistaDoConvite }) {
  const {
    pedirLigacaoDaContaDoInquilino, utilizadorDaConta, contaSemOrganizacao, aCarregar, precisaDePalavraPasse,
    entrouPeloEmail, ligarContaAoConvite,
  } = useSessao();
  const navegar = useNavigate();
  const email = vista.convite.dados.email.trim().toLowerCase();
  const erroDaLigacao = useErroDaLigacao();
  const [aEnviar, setAEnviar] = useState(false);
  const [enviada, setEnviada] = useState(false);
  const [erro, setErro] = useState("");
  const [espera, comecarAEsperar] = useEsperaEntreEmails();
  /* A sessão aberta neste browser, e se é a da pessoa deste convite: voltou pela
     ligação, ou já tinha entrado. A da conta, e não a do "Ver a app como". */
  const daSessao = (utilizadorDaConta?.email ?? contaSemOrganizacao?.email ?? "").trim().toLowerCase();
  const dentro = daSessao !== "" && daSessao === email;
  /* Para juntar a conta, se a sessão de agora se abriu pela ligação do email: é
     o que a base confere. `null` enquanto se pergunta. */
  const porJuntar = dentro && !vista.temConta;
  const [verificado, setVerificado] = useState<{ email: string; sim: boolean } | null>(null);
  useEffect(() => {
    if (aCarregar || !porJuntar) return;
    let vivo = true;
    entrouPeloEmail()
      .then((sim) => { if (vivo) setVerificado({ email: daSessao, sim }); })
      .catch(() => { if (vivo) setVerificado({ email: daSessao, sim: false }); });
    return () => { vivo = false; };
  }, [aCarregar, porJuntar, daSessao, entrouPeloEmail]);
  const pelaLigacao = !porJuntar ? false : verificado?.email === daSessao ? verificado.sim : null;
  const [aAbrir, setAAbrir] = useState(false);

  if (aCarregar || pelaLigacao === null) return null;

  async function mandar() {
    if (aEnviar || espera > 0) return;
    setErro("");
    setAEnviar(true);
    try {
      await pedirLigacaoDaContaDoInquilino({ token, nome: vista.convite.dados.nome, email });
      setEnviada(true);
      comecarAEsperar();
    } catch (causa) {
      setErro(causa instanceof Error ? causa.message : "Não foi possível mandar a ligação.");
    }
    setAEnviar(false);
  }

  const botaoDeMandar = (texto: string, classe = "o-btn--primary") => (
    <button
      type="button"
      className={`o-btn ${classe}${aEnviar ? " is-loading" : ""}`}
      disabled={aEnviar || espera > 0}
      onClick={() => void mandar()}
    >
      {textoDeMandarOutra(texto, espera)}
    </button>
  );

  const cartao = (titulo: string, corpo: ReactNode, accoes: ReactNode) => (
    <section className="o-card" aria-labelledby="convite-a-conta">
      <div className="o-card__body convite__corpo">
        <div className="convite__passo-cabecalho">
          <h2 id="convite-a-conta" className="o-h3">{titulo}</h2>
          {corpo}
        </div>
        {erro && <Erro mensagem={erro} />}
        {accoes}
      </div>
    </section>
  );

  /* A conta é desta pessoa (o email é o do convite, e uma conta por email):
     junta-se ao convite, pela ligação, ou escolhe a palavra-passe, se ainda não a
     tiver. Ligado a uma conta, o convite está ligado a esta. */
  if ((porJuntar && pelaLigacao) || (dentro && vista.temConta && precisaDePalavraPasse)) {
    return <JuntarAConta token={token} email={email} jaLigada={vista.temConta} />;
  }

  if (dentro && vista.temConta) {
    /* Antes de abrir, a organização do convite passa a ser a escolhida: quem tem
       outra casa, ou gere outra organização, ia parar a ela. */
    const abrirApp = async () => {
      setAAbrir(true);
      try {
        await ligarContaAoConvite(token);
      } catch {
        /* A organização também se escolhe no menu da conta. */
      }
      navegar(inicioDoPapel("inquilino"));
    };
    return cartao(
      "A sua conta",
      <p className="o-body-sm o-text-secondary">
        A sua conta está ligada a este convite, com {email}. Depois de o contrato estar assinado, é por ela que vê o
        contrato, as rendas e os documentos.
      </p>,
      <div>
        <button
          type="button"
          className={`o-btn o-btn--primary${aAbrir ? " is-loading" : ""}`}
          disabled={aAbrir}
          onClick={() => void abrirApp()}
        >
          Abrir a app
        </button>
      </div>,
    );
  }

  if (enviada) {
    return cartao(
      "Abra o seu email",
      <>
        <p className="o-body-sm o-text-secondary">
          Mandámos uma ligação para {email}. Carregue nela, neste aparelho ou noutro, para juntar a conta a este
          contrato e escolher a palavra-passe. Vale uma hora.
        </p>
        <p role="status" className="o-sr-only">Ligação mandada para {email}.</p>
      </>,
      <>
        <Nota>Não chegou? Veja na pasta de spam, ou de correio indesejado.</Nota>
        <div>{botaoDeMandar("Mandar outra vez", "o-btn--secondary")}</div>
      </>,
    );
  }

  /* Com a conta já ligada (noutro aparelho, por exemplo), o cartão de baixo diz
     isso mesmo e deixa entrar: a ligação sem efeito só importa a quem ainda não
     juntou a conta. */
  if (erroDaLigacao && !vista.temConta) {
    return cartao(
      "A ligação já não vale",
      <p className="o-body-sm o-text-secondary">
        A ligação do email foi usada, ou passou mais de uma hora. Peça outra: chega em poucos minutos a {email}.
      </p>,
      <div>{botaoDeMandar("Mandar outra ligação")}</div>,
    );
  }

  const outraSessao = daSessao !== "" && daSessao !== email ? daSessao : null;
  return cartao(
    vista.temConta ? "A sua conta" : porJuntar ? "Junte a conta a este contrato" : "Crie a sua conta",
    <p className="o-body-sm o-text-secondary">
      {vista.temConta
        ? `A sua conta está ligada a este convite, com ${email}. Entre com a palavra-passe que escolheu; se ainda `
          + "não a escolheu, peça outra ligação."
        : porJuntar
          /* A própria pessoa, com uma sessão que não se abriu pela ligação do
             email (a palavra-passe, o Google): a conta junta-se só pela ligação. */
          ? `Entrou na sua conta, ${email}, sem ser pela ligação do email. Para a juntar a este contrato, mandamos-lhe `
            + "uma ligação: é ao abri-la que a junta."
          : "Com ela, depois de o contrato estar assinado, vê o contrato, as rendas e os documentos, e trata do dia a "
            + "dia da casa. Para confirmar que o email é seu, mandamos-lhe uma ligação: carregue nela e escolha a "
            + "palavra-passe."}
    </p>,
    <>
      <Linhas linhas={[{ rotulo: "Email", valor: email }]} />
      {outraSessao && (
        <Nota tom="aviso">
          Está com a sessão de {outraSessao}. A ligação vai para {email}, e é essa a conta que fica com este contrato.
        </Nota>
      )}
      <div className="o-row o-row--wrap">
        {vista.temConta && <Link className="o-btn o-btn--primary" to="/entrar">Entrar</Link>}
        {botaoDeMandar(vista.temConta ? "Mandar outra ligação" : "Mandar a ligação", vista.temConta ? "o-btn--secondary" : "o-btn--primary")}
      </div>
    </>,
  );
}

/** De volta pela ligação: escolhe a palavra-passe e junta a conta a este
 *  convite, como no convite para a app. A palavra-passe pede-se sempre, também a
 *  quem já a tinha (pode escrever a de sempre): é com ela que se fecham as outras
 *  sessões da conta antes de ela ficar com a casa. Com o convite já ligado, é só
 *  a palavra-passe que faltava. A base confere a sessão e o email, e recusa a
 *  demonstração e a conta da gestão. */
function JuntarAConta({ token, email, jaLigada }: { token: string; email: string; jaLigada: boolean }) {
  const { ligarContaAoConvite, temPalavraPasse } = useSessao();
  const navegar = useNavigate();
  /* Fixo à entrada: a conta relê-se a meio do gesto, e o cartão mudava de texto
     antes de a base responder. */
  const [jaTinha] = useState(temPalavraPasse);
  const [palavraPasse, setPalavraPasse] = useState("");
  const [aGuardar, setAGuardar] = useState(false);
  const [erro, setErro] = useState("");

  async function guardar(evento: FormEvent) {
    evento.preventDefault();
    if (aGuardar) return;
    setErro("");
    setAGuardar(true);
    try {
      await ligarContaAoConvite(token, palavraPasse);
      void recarregarConvite(token);
      navegar(inicioDoPapel("inquilino"), { replace: true });
    } catch (causa) {
      setErro(causa instanceof Error ? causa.message : "Não foi possível juntar a conta.");
      setAGuardar(false);
    }
  }

  const titulo = jaTinha ? "Junte a conta a este contrato" : "Escolha a palavra-passe";
  const frase = jaTinha
    ? `Entrou pela ligação na conta que já tinha com ${email}. Para a juntar a este contrato, escreva a palavra-passe `
      + "com que vai entrar, a de sempre ou uma nova: as outras sessões da conta fecham-se."
    : `A sua conta está pronta, com ${email}. Escolha a palavra-passe com que vai entrar`
      + (jaLigada ? "." : ": a conta fica ligada a este contrato.");

  return (
    <section className="o-card" aria-labelledby="convite-a-conta">
      <form className="o-card__body convite__corpo" noValidate onSubmit={guardar}>
        <div className="convite__passo-cabecalho">
          <h2 id="convite-a-conta" className="o-h3">{titulo}</h2>
          <p className="o-body-sm o-text-secondary">{frase}</p>
        </div>
        <CampoDaPalavraPasse id="convite-palavra-passe" email={email} valor={palavraPasse} desativado={aGuardar} aoMudar={setPalavraPasse} />
        {!jaLigada && <Nota>Se não reconhece este contrato, não junte a conta: feche esta página.</Nota>}
        {erro && <Erro mensagem={erro} />}
        <div>
          <button type="submit" className={`o-btn o-btn--primary${aGuardar ? " is-loading" : ""}`} disabled={aGuardar}>
            {jaTinha ? "Juntar à minha conta" : "Guardar e entrar"}
          </button>
        </div>
      </form>
    </section>
  );
}

/* --- O formulário ------------------------------------------------------------- */

/** O id do título de cada passo, que recebe o foco ao mudar de passo. */
const ID_DO_TITULO = "convite-titulo-do-passo";

/** O id do campo, para a etiqueta, para o foco no primeiro erro e para quem
 *  teste. "documento.numero" → "convite-documento-numero". */
const idDoCampo = (campo: CampoDoConvite) => `convite-${campo.replace(".", "-")}`;

/** A frase debaixo do título de cada passo: para que é, e o que não é óbvio. */
const INTRODUCOES: Record<PassoDoConvite, string> = {
  condicoes:
    "O que o gestor preparou para o seu contrato. Leia antes de dar os seus dados: se alguma coisa "
    + "não estiver certa, fale com quem lhe enviou esta ligação.",
  pessoa:
    "Como vão ficar escritos no contrato. O nome e o email vieram do gestor: corrija-os se for preciso.",
  documento: "O documento com que se identifica no contrato.",
  emergencia: "A quem ligar se lhe acontecer alguma coisa. De preferência, alguém que não more na casa.",
  confirmar:
    "Confirme que está tudo certo. Depois de confirmar, o gestor passa a ver os seus dados, e já não "
    + "se mudam por esta ligação.",
};

/** Os campos que se escrevem num `<input>` e se guardam como texto. */
type CampoDeTexto = Exclude<CampoDoConvite, "consentimento" | "documento.tipo">;

/** O que cada passo precisa da página para ligar os seus campos: os dados
 *  guardados, o erro a mostrar em cada campo, como mudar, sair e guardar, e
 *  as duas coisas que só a página faz — dizer uma frase na região que se
 *  anuncia, e levar o foco a um elemento depois de desenhar. */
type Ligacoes = {
  dados: DadosDoConvite;
  erroDe: (campo: CampoDoConvite) => string | null;
  mudar: (campo: CampoDeTexto, valor: string) => void;
  sair: (campo: CampoDoConvite) => void;
  guardar: (alteracao: AlteracaoDosDados) => void;
  anunciar: (texto: string) => void;
  focar: (id: string) => void;
};

const movimentoReduzido = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function Formulario({ token, vista, erroDoServidor, daGestao, aoConfirmar }: {
  token: string;
  vista: VistaDoConvite;
  /** O servidor não guardou o que se escreveu, ou não respondeu. */
  erroDoServidor: string | null;
  /** Quem vê tem sessão na gestão: diz-se-lhe o que está a ver. */
  daGestao: boolean;
  /** Chamado quando a loja aceitou a confirmação, antes de a página mudar. */
  aoConfirmar: () => void;
}) {
  const { convite } = vista;
  const dados = convite.dados;
  const hoje = hojeLocal();
  /* Num contrato com uma empresa, quem abre a ligação é um residente, e não o
     arrendatário: o formulário não lhe pede o que é da empresa. */
  const residente = vista.empresa !== null;
  const erros = errosDoConvite(dados, hoje, residente);

  const [passo, setPasso] = useState<PassoDoConvite>(() => passoParaContinuar(convite, hoje, residente));
  const [sentido, setSentido] = useState<"frente" | "tras">("frente");
  /* O que já mostra o erro: os campos de onde a pessoa saiu, e todos os de um
     passo de onde tentou avançar. Quem volta à ligação vê logo os erros do que
     deixou escrito, porque já não está a meio de o escrever. */
  const [tocados, setTocados] = useState<ReadonlySet<CampoDoConvite>>(() => new Set(camposComValor(convite)));
  const [tentados, setTentados] = useState<ReadonlySet<PassoDoConvite>>(() => new Set());
  const [anuncio, setAnuncio] = useState({ texto: "", vez: 0 });
  const [aFocar, setAFocar] = useState<{ id: string; vez: number } | null>(null);
  const [recusa, setRecusa] = useState("");
  const [aConfirmar, setAConfirmar] = useState(false);
  /* A miniatura da fotografia escolhida, enquanto o separador estiver aberto.
     Fica aqui e não no passo do documento para não se perder ao ir e voltar;
     ao fechar, perde-se, e fica o nome, que é o que a loja guarda. */
  const [miniatura, setMiniatura] = useState<string | null>(null);
  const cartao = useRef<HTMLFormElement>(null);

  useEffect(() => () => { if (miniatura) URL.revokeObjectURL(miniatura); }, [miniatura]);

  /* O foco vai depois de desenhar: o título do passo novo, ou o campo com o
     primeiro erro, só existem — ou só estão marcados em erro — no desenho
     seguinte ao clique. Ao mudar de passo, a página sobe até ao cartão se o
     topo dele tiver ficado para cima do ecrã, e o foco vai sem rolar outra
     vez. */
  useEffect(() => {
    if (!aFocar) return;
    const alvo = document.getElementById(aFocar.id);
    if (!alvo) return;
    if (aFocar.id !== ID_DO_TITULO) { alvo.focus(); return; }
    const forma = cartao.current;
    if (forma && forma.getBoundingClientRect().top < 0) {
      forma.scrollIntoView({ block: "start", behavior: movimentoReduzido() ? "auto" : "smooth" });
    }
    alvo.focus({ preventScroll: true });
  }, [aFocar]);

  const indice = indiceDoPasso(passo);
  const completos = PASSOS_DO_CONVITE.map((p) => passoCompleto(p.id, erros));

  const erroDe = (campo: CampoDoConvite) =>
    tocados.has(campo) || tentados.has(passoDoCampo(campo)) ? erros[campo] ?? null : null;

  /* Uma região só para o que se anuncia, e não `role="alert"` em cada erro:
     ao tentar avançar com três erros, três alertas ao mesmo tempo eram ruído
     que ninguém percebe. O espaço inquebrável alterna para a mesma frase dita
     duas vezes seguidas voltar a ouvir-se. */
  const anunciar = (texto: string) => setAnuncio((a) => ({ texto, vez: a.vez + 1 }));
  const focar = (id: string) => setAFocar((a) => ({ id, vez: (a?.vez ?? 0) + 1 }));

  function guardar(alteracao: AlteracaoDosDados) {
    const feito = guardarConvite(token, alteracao);
    setRecusa(feito.ok ? "" : feito.razao);
  }

  const ligacoes: Ligacoes = {
    dados,
    erroDe,
    mudar: (campo, valor) => guardar(alteracaoDoCampo(campo, valor)),
    /* Ao sair de um campo pela primeira vez, o erro dele aparece e diz-se. Das
       vezes seguintes já estava à vista, e já se ouviu ao entrar no campo. */
    sair: (campo) => {
      if (tocados.has(campo)) return;
      setTocados((t) => new Set(t).add(campo));
      const erro = erros[campo];
      if (erro) anunciar(erro);
    },
    guardar,
    anunciar,
    focar,
  };

  function irPara(destino: PassoDoConvite, focoEm: string = ID_DO_TITULO) {
    setSentido(indiceDoPasso(destino) < indice ? "tras" : "frente");
    setPasso(destino);
    focar(focoEm);
  }

  const porRever = (p: PassoDoConvite) => CAMPOS_DO_PASSO[p].filter((c) => erros[c]);
  const frasePorRever = (campos: readonly CampoDoConvite[]) =>
    `${campos.length === 1 ? "um campo" : `${campos.length} campos`} por rever: `
    + `${emFrase(campos.map((c) => NOMES_DOS_CAMPOS[c]))}.`;

  function avancar(evento: FormEvent) {
    evento.preventDefault();
    if (aConfirmar) return;

    /* Antes de confirmar, tudo o que ficou para trás: quem chega à
       confirmação por um passo saltado na barra não confirma dados com erros.
       Volta ao passo deles, com o foco no primeiro. */
    if (passo === "confirmar") {
      const antes = (["pessoa", "documento", "emergencia"] as const).find((p) => porRever(p).length > 0);
      if (antes) {
        const campos = porRever(antes);
        setTentados((t) => new Set(t).add(antes));
        anunciar(`Antes de confirmar, há ${frasePorRever(campos)}`);
        irPara(antes, idDoCampo(campos[0]));
        return;
      }
    }

    const campos = porRever(passo);
    if (campos.length > 0) {
      setTentados((t) => new Set(t).add(passo));
      anunciar(`Há ${frasePorRever(campos)}`);
      focar(idDoCampo(campos[0]));
      return;
    }

    if (passo !== "confirmar") {
      irPara(PASSOS_DO_CONVITE[indice + 1].id);
      return;
    }

    /* Tudo certo: confirma-se. As regras ainda conferem o que o contrato
       escreve e recusam com a razão; se o servidor aceitar, a ligação passa a
       mostrar a confirmação, porque o convite ficou preenchido. */
    setAConfirmar(true);
    void preencherConvite(token).then((feito) => {
      setAConfirmar(false);
      if (feito.ok) {
        aoConfirmar();
        return;
      }
      setRecusa(feito.razao);
      anunciar(feito.razao);
    });
  }

  const descricao = PASSOS_DO_CONVITE[indice];
  const ultimo = passo === "confirmar";

  return (
    <>
      <Cabecalho titulo={ondeFica(vista)}>
        Olá, {primeiroNome(convite.nome)}. Para preparar o seu contrato, o gestor precisa dos seus
        dados. O que escrever fica guardado: pode fechar e voltar a esta ligação para continuar.
      </Cabecalho>
      {daGestao && (
        <Nota>
          Está a ver o formulário como o futuro inquilino o vê. Abri-lo assim não o marca como
          aberto, mas o que escrever aqui fica nos dados dele.
        </Nota>
      )}

      <form
        ref={cartao}
        className="o-card convite__cartao"
        data-sentido={sentido}
        noValidate
        onSubmit={avancar}
        aria-labelledby={ID_DO_TITULO}
      >
        <BarraDosPassos indice={indice} completos={completos} aoIr={(p) => { if (p !== passo) irPara(p); }} />

        {/* Remontado a cada passo, para entrar a deslizar do lado de onde se
            vem, como os passos da reserva. */}
        <div key={passo} className="convite__passo">
          <div className="convite__passo-cabecalho">
            <h2 id={ID_DO_TITULO} className="o-h3" tabIndex={-1}>
              <span className="o-sr-only">Passo {indice + 1} de {PASSOS_DO_CONVITE.length}: </span>
              {descricao.titulo}
            </h2>
            <p className="o-body-sm o-text-secondary">
              {residente && passo === "pessoa"
                ? "Como a casa o vai conhecer. O nome e o email vieram do gestor: corrija-os se for preciso."
                : INTRODUCOES[passo]}
            </p>
          </div>

          {recusa && <Erro mensagem={recusa} />}
          {!recusa && erroDoServidor && (
            <Nota tom="aviso">
              O que escreveu ainda não ficou guardado. {erroDoServidor} Não feche esta página:
              tenta-se outra vez quando escrever ou confirmar.
            </Nota>
          )}

          {passo === "condicoes" && vista.empresa && (
            <Nota>
              Este contrato é com {vista.empresa.firma || "a empresa onde trabalha"}, que arrenda {vista.unidade.tipo === "casa" ? "a casa" : "o quarto"} para
              si e paga a renda. Os seus dados servem para a casa o conhecer e para entrar na app: o contrato identifica-o
              pelo nome e pelo documento.
            </Nota>
          )}
          {passo === "condicoes" && <CondicoesDoConvite vista={vista} />}
          {passo === "pessoa" && <PassoPessoa l={ligacoes} hoje={hoje} residente={residente} />}
          {passo === "documento" && (
            <PassoDocumento l={ligacoes} hoje={hoje} miniatura={miniatura} aoEscolher={setMiniatura} />
          )}
          {passo === "emergencia" && <PassoEmergencia l={ligacoes} />}
          {passo === "confirmar" && (
            <PassoConfirmar l={ligacoes} gestora={vista.gestora} residente={residente} aoAlterar={(p) => irPara(p)} />
          )}
        </div>

        <div className="o-card__foot convite__acoes">
          {indice > 0 && (
            <button
              type="button"
              className="o-btn o-btn--ghost"
              onClick={() => irPara(PASSOS_DO_CONVITE[indice - 1].id)}
            >
              <Icone nome="chevronLeft" tamanho={16} />
              Voltar
            </button>
          )}
          <button
            type="submit"
            className={`o-btn o-btn--primary convite__seguir${aConfirmar ? " is-loading" : ""}`}
            disabled={aConfirmar}
          >
            {ultimo ? "Confirmar os dados" : "Continuar"}
            {!ultimo && <Icone nome="chevronRight" tamanho={16} />}
          </button>
        </div>

        <p className="o-sr-only" aria-live="polite">
          {anuncio.texto}{anuncio.vez % 2 ? "\u00A0" : ""}
        </p>
      </form>
    </>
  );
}

/** A barra dos passos, a mesma da reserva de um espaço (`.passos`): quantos
 *  são, em qual se está, e quais já estão feitos.
 *
 *  Volta-se a qualquer passo para trás. Para a frente, só até ao primeiro que
 *  falta acabar: saltar um passo com erros deixava-os por ver até ao fim. */
function BarraDosPassos({ indice, completos, aoIr }: {
  indice: number;
  completos: boolean[];
  aoIr: (passo: PassoDoConvite) => void;
}) {
  return (
    <div className="convite__barra">
      <ol className="passos" aria-label="Passos do formulário">
        {PASSOS_DO_CONVITE.map((p, i) => {
          const alcancavel = i <= indice || completos.slice(0, i).every(Boolean);
          const feito = i !== indice && completos[i];
          const estado = i === indice ? " is-atual" : feito ? " is-feito" : "";
          return (
            <li key={p.id} className={`passos__item${estado}`}>
              <button
                type="button"
                className="passos__alvo"
                disabled={!alcancavel}
                aria-current={i === indice ? "step" : undefined}
                onClick={() => aoIr(p.id)}
              >
                <span className="passos__bola" aria-hidden="true">
                  {feito ? <Icone nome="check" tamanho={16} /> : i + 1}
                </span>
                <span className="passos__nome">
                  {p.nome}
                  {feito && <span className="o-sr-only">, feito</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** Um campo de escrever, ligado aos dados: o valor guardado, o erro que se
 *  mostra, guardar a cada letra e marcar ao sair. O resto dos atributos — o
 *  tipo, o teclado, o preenchimento automático — é de cada campo. */
function CampoEscrito({ campo, rotulo, dica, l, ...atributos }: {
  campo: CampoDeTexto;
  rotulo: string;
  dica?: ReactNode;
  l: Ligacoes;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "value" | "onChange" | "onBlur" | "className">) {
  return (
    <CampoDoFormulario id={idDoCampo(campo)} rotulo={rotulo} dica={dica} erro={l.erroDe(campo)}>
      {(ligacao) => (
        <input
          {...atributos}
          {...ligacao}
          className="o-input"
          value={valorDoCampo(l.dados, campo)}
          onChange={(e) => l.mudar(campo, e.target.value)}
          onBlur={() => l.sair(campo)}
        />
      )}
    </CampoDoFormulario>
  );
}

const DICA_DO_TELEMOVEL = "Com o indicativo do país, se não for português.";

/** Os dados pessoais, pela ordem em que o contrato os escreve.
 *
 *  O `autocomplete` é o de cada campo onde o há — nome, aniversário, email,
 *  telefone —, e `off` onde não há nenhum certo: a naturalidade não é a
 *  cidade da morada, e um NIF preenchido com o que o browser guardou de outro
 *  formulário era um erro bem escondido. */
function PassoPessoa({ l, hoje, residente }: { l: Ligacoes; hoje: string; residente: boolean }) {
  const estadoCivil = l.dados.estadoCivil;
  /* Um estado civil que não é da lista — escrito por outra versão da app —
     aparece como opção, em vez de o campo fingir que está vazio. */
  const opcoes = estadoCivil && !ESTADOS_CIVIS.includes(estadoCivil) ? [estadoCivil, ...ESTADOS_CIVIS] : ESTADOS_CIVIS;
  return (
    <div className="convite__campos">
      <CampoEscrito
        l={l} campo="nome" rotulo="Nome completo" dica="Como está no documento de identificação."
        autoComplete="name" autoCapitalize="words" spellCheck={false}
      />
      {!residente && <DadosDoArrendatario l={l} hoje={hoje} estadoCivil={estadoCivil} opcoes={opcoes} />}
      <CampoEscrito
        l={l} campo="email" rotulo="Email"
        dica={residente ? "É com ele que entra na app da casa." : "É para aqui que o contrato segue, para assinar."}
        type="email" autoComplete="email" autoCapitalize="none" spellCheck={false}
      />
      <CampoEscrito
        l={l} campo="telemovel" rotulo="Telemóvel" dica={DICA_DO_TELEMOVEL}
        type="tel" inputMode="tel" autoComplete="tel"
      />
    </div>
  );
}

/** A data de nascimento, a naturalidade, o estado civil e o NIF: o que o
 *  contrato escreve de quem arrenda (DL 160/2006), e que o residente de uma
 *  empresa não preenche. */
function DadosDoArrendatario({ l, hoje, estadoCivil, opcoes }: {
  l: Ligacoes;
  hoje: string;
  estadoCivil: string;
  opcoes: readonly string[];
}) {
  return (
    <>
      {/* O máximo é o dia de quem faz hoje dezoito anos: os calendários do
          telemóvel não deixam escolher depois disso. A regra continua no erro,
          para quem escreve a data à mão. */}
      <CampoEscrito
        l={l} campo="dataNascimento" rotulo="Data de nascimento" type="date" autoComplete="bday"
        min={anosAntes(hoje, 120)} max={anosAntes(hoje, 18)}
      />
      <CampoEscrito
        l={l} campo="naturalidade" rotulo="Naturalidade"
        dica="A freguesia e o concelho onde nasceu, ou a cidade e o país."
        autoComplete="off" autoCapitalize="words"
      />
      <CampoDoFormulario
        id={idDoCampo("estadoCivil")}
        rotulo="Estado civil"
        dica="A união de facto não é estado civil: escolha o que tem no registo."
        erro={l.erroDe("estadoCivil")}
      >
        {(ligacao) => (
          <span className="o-select-wrap">
            <select
              {...ligacao}
              className="o-select"
              autoComplete="off"
              value={estadoCivil}
              onChange={(e) => l.mudar("estadoCivil", e.target.value)}
              onBlur={() => l.sair("estadoCivil")}
            >
              <option value="" disabled>Escolha</option>
              {opcoes.map((o) => <option key={o} value={o}>{comMaiuscula(o)}</option>)}
            </select>
          </span>
        )}
      </CampoDoFormulario>
      <CampoEscrito
        l={l} campo="nif" rotulo="NIF" dica="O número de contribuinte, com nove algarismos."
        inputMode="numeric" autoComplete="off" spellCheck={false}
      />
    </>
  );
}

/** O campo do "Trocar" a fotografia, que recebe o foco depois de se escolher
 *  uma, e o erro dos dois campos de ficheiro. */
const ID_DO_TROCAR = "convite-fotografia-trocar";
const ID_DO_ERRO_DA_FOTOGRAFIA = "convite-fotografia-erro";

/** O documento: o tipo, o número, a validade e uma fotografia.
 *
 *  O tipo é um grupo de opções e não uma lista que abre: são três, e à vista
 *  escolhem-se com um toque. A fotografia é opcional — o contrato escreve-se
 *  sem ela —, e é um `<input type="file">` real, com a câmara de trás por
 *  omissão no telemóvel; ao lado, para quem já tem a fotografia tirada, o
 *  mesmo campo sem câmara. */
function PassoDocumento({ l, hoje, miniatura, aoEscolher }: {
  l: Ligacoes;
  hoje: string;
  miniatura: string | null;
  aoEscolher: (url: string | null) => void;
}) {
  const { documento } = l.dados;
  const erroDoTipo = l.erroDe("documento.tipo");
  const idDoTipo = idDoCampo("documento.tipo");
  const [erroDaFotografia, setErroDaFotografia] = useState("");

  function escolher(ficheiros: FileList | null) {
    const ficheiro = ficheiros?.[0];
    if (!ficheiro) return;
    /* O `accept` pede imagens, mas no computador o diálogo deixa escolher
       "todos os ficheiros". Um PDF aqui guardava um nome que não é de uma
       fotografia. O erro diz-se também na região que se anuncia, como os
       outros: o foco fica no campo, e sem isto a escolha falhava em silêncio
       para quem ouve o ecrã. */
    if (!ficheiro.type.startsWith("image/")) {
      const erro = "Escolha uma imagem: uma fotografia da frente do documento.";
      setErroDaFotografia(erro);
      l.anunciar(erro);
      return;
    }
    setErroDaFotografia("");
    aoEscolher(URL.createObjectURL(ficheiro));
    l.guardar({ documento: { fotografia: { nome: ficheiro.name } } });
    /* A zona onde se escolheu dá lugar à linha do ficheiro, e o campo que
       tinha o foco sai da página com ela: o foco caía no corpo, e quem usa o
       teclado perdia o sítio. Vai para o "Trocar", que é o mesmo gesto na
       linha nova, e diz-se o que ficou escolhido. */
    l.focar(ID_DO_TROCAR);
    l.anunciar(`Fotografia escolhida: ${ficheiro.name}.`);
  }

  /* O nome de cada campo de ficheiro é o texto da etiqueta que o embrulha. Em
     erro, fica marcado e descrito por ele, como os campos de escrever. */
  const campoDeFicheiro = (comCamara: boolean, id?: string) => (
    <input
      type="file"
      accept="image/*"
      id={id}
      {...(comCamara ? { capture: "environment" as const } : {})}
      className="o-sr-only"
      aria-invalid={erroDaFotografia ? true : undefined}
      aria-describedby={erroDaFotografia ? ID_DO_ERRO_DA_FOTOGRAFIA : undefined}
      onChange={(e) => { escolher(e.target.files); e.target.value = ""; }}
    />
  );

  return (
    <div className="convite__campos">
      {/* Sai-se do campo quando o foco sai do grupo, e não de cada opção: com
          as setas, o browser leva o foco à opção seguinte antes de a marcar, e
          o blur da primeira, com o tipo ainda vazio, anunciava "Escolha o tipo
          de documento." a quem estava a escolher. */}
      <fieldset
        className="convite__opcoes"
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) l.sair("documento.tipo");
        }}
      >
        <legend className="o-field__label">Tipo de documento</legend>
        {TIPOS_DE_DOCUMENTO.map((tipo, i) => (
          <label key={tipo} className="o-choice o-choice--radio convite__opcao">
            <input
              type="radio"
              name="convite-documento-tipo"
              /* O primeiro leva o id do campo: é para ele que o foco vai
                 quando falta escolher. */
              id={i === 0 ? idDoTipo : undefined}
              value={tipo}
              checked={documento.tipo === tipo}
              /* O erro descreve cada opção, e não só o grupo: é na opção que
                 o foco está, e os leitores de ecrã lêem a descrição de um
                 fieldset de maneiras diferentes. */
              aria-invalid={erroDoTipo ? true : undefined}
              aria-describedby={erroDoTipo ? `${idDoTipo}-erro` : undefined}
              onChange={() => l.guardar({ documento: { tipo } })}
            />
            <span className="o-choice__box" />
            <span className="o-choice__text">{tipo}</span>
          </label>
        ))}
        {erroDoTipo && <ErroDoCampo id={`${idDoTipo}-erro`}>{erroDoTipo}</ErroDoCampo>}
      </fieldset>

      <CampoEscrito
        l={l} campo="documento.numero" rotulo="Número do documento"
        dica="Como está no documento, com os algarismos e as letras."
        autoComplete="off" autoCapitalize="characters" spellCheck={false}
      />
      <CampoEscrito
        l={l} campo="documento.validade" rotulo="Válido até" type="date" autoComplete="off"
        min={diaSeguinte(hoje)}
      />

      {/* Um grupo com nome: os dois campos de ficheiro têm cada um a sua
          etiqueta, e o título do grupo diz de que fotografia se trata. */}
      <div className="o-field" role="group" aria-labelledby="convite-fotografia-rotulo">
        <span className="o-field__label" id="convite-fotografia-rotulo">
          Fotografia do documento
          <span className="campo__opcional">opcional</span>
        </span>
        {documento.fotografia ? (
          <div className="o-file o-file--imagem convite__ficheiro">
            <span className="o-file__icon">
              {miniatura ? <img src={miniatura} alt="" /> : <Icone nome="image" tamanho={20} />}
            </span>
            <span className="o-file__name o-truncate">{documento.fotografia.nome}</span>
            <label className="o-btn o-btn--ghost o-btn--sm o-file__action convite__trocar">
              Trocar<span className="o-sr-only"> a fotografia do documento</span>
              {/* Sem câmara à força: quem troca pode querer uma fotografia
                  que já tirou, e o telemóvel oferece a câmara na mesma. */}
              {campoDeFicheiro(false, ID_DO_TROCAR)}
            </label>
          </div>
        ) : (
          <>
            <label className="o-dropzone convite__fotografia">
              <span className="o-dropzone__icon"><Icone nome="imagePlus" tamanho={24} /></span>
              {/* As palavras mudam com o aparelho: no telemóvel o campo abre a
                  câmara, no computador abre os ficheiros. */}
              <span className="o-dropzone__title">
                <span className="convite__com-toque">Tirar fotografia ao documento</span>
                <span className="convite__com-rato">Escolher a fotografia do documento</span>
              </span>
              <span className="o-dropzone__hint">
                A frente, com os dados legíveis.
              </span>
              {campoDeFicheiro(true)}
            </label>
            <label className="o-btn o-btn--ghost convite__galeria">
              <Icone nome="image" tamanho={16} />
              Escolher uma fotografia já tirada
              {campoDeFicheiro(false)}
            </label>
          </>
        )}
        {erroDaFotografia && (
          <ErroDoCampo id={ID_DO_ERRO_DA_FOTOGRAFIA}>{erroDaFotografia}</ErroDoCampo>
        )}
        {/* Sem servidor, a imagem não tem para onde ir, e dizê-lo é melhor do
            que deixar pensar que seguiu. Sai quando o Supabase entrar. */}
        <Nota>Nesta versão da app guarda-se só o nome do ficheiro: a imagem fica no seu aparelho.</Nota>
      </div>
    </div>
  );
}

/** O contacto de emergência. O `autocomplete` vai numa secção própria
 *  ("section-emergencia"), que é como se diz ao browser que este nome e este
 *  telefone são de outra pessoa e não de quem está a preencher. */
function PassoEmergencia({ l }: { l: Ligacoes }) {
  return (
    <div className="convite__campos">
      <CampoEscrito
        l={l} campo="emergencia.nome" rotulo="Nome"
        autoComplete="section-emergencia name" autoCapitalize="words" spellCheck={false}
      />
      <CampoEscrito
        l={l} campo="emergencia.relacao" rotulo="Quem é para si" dica="Mãe, irmão, amiga, companheiro."
        autoComplete="off" autoCapitalize="sentences"
      />
      <CampoEscrito
        l={l} campo="emergencia.telemovel" rotulo="Telemóvel" dica={DICA_DO_TELEMOVEL}
        type="tel" inputMode="tel" autoComplete="section-emergencia tel"
      />
    </div>
  );
}

/** Rever e confirmar: o resumo do que se vai confirmar, cada bloco com o seu
 *  "Alterar", e o consentimento.
 *
 *  **O consentimento diz para quê e por quem**, numa frase só, que é a que se
 *  lê ao marcar a caixa: a gestora pelo nome, e o senhorio, para preparar,
 *  assinar e cumprir o contrato. O resto — as Finanças, o contacto de
 *  emergência, a quem pedir os dados — vai na linha de baixo e na nota. A data
 *  em que se marcou é o que fica guardado: o consentimento prova-se pelo
 *  momento em que se deu.
 *
 *  A gestora lê-se do seed, como o dia de pagamento da vista: é da
 *  organização, e não do convite. Quando houver várias, passa a vir na vista
 *  do convite, pela casa. */
function PassoConfirmar({ l, gestora, residente, aoAlterar }: {
  l: Ligacoes;
  gestora: VistaDoConvite["gestora"];
  residente: boolean;
  aoAlterar: (passo: PassoDoConvite) => void;
}) {
  /* "Hooses, Lda.", ou "Ana Silva (Hooses)" num prestador independente: quem
     trata os dados por conta do senhorio. */
  const quemGere = gestoraNaFrase(gestora);
  const { dados } = l;
  const erro = l.erroDe("consentimento");
  const id = idDoCampo("consentimento");
  return (
    <>
      <Resumo dados={dados} residente={residente} aoAlterar={aoAlterar} />
      <div className="convite__autorizacao">
        <label className="o-choice convite__escolha">
          <input
            type="checkbox"
            id={id}
            checked={Boolean(dados.consentimentoEm)}
            aria-invalid={erro ? true : undefined}
            aria-describedby={erro ? `${id}-erro` : undefined}
            onChange={(e) => l.guardar({ consentimentoEm: e.target.checked ? isoLocal(new Date()) : undefined })}
            onBlur={() => l.sair("consentimento")}
          />
          <span className="o-choice__box" />
          <span className="o-choice__text">
            <span>
              Autorizo quem gere a casa{quemGere ? ` (${quemGere})` : ""} e o senhorio a tratarem estes
              dados para preparar, assinar e cumprir este contrato de arrendamento{residente ? ", em que sou o residente" : ""}.
            </span>
            <span className="o-choice__desc">
              Inclui comunicar o contrato às Finanças, como a lei obriga. O contacto de emergência só
              se usa numa urgência.
            </span>
          </span>
        </label>
        {erro && <ErroDoCampo id={`${id}-erro`}>{erro}</ErroDoCampo>}
        <Nota>
          {gestora.email ? (
            <>
              Para ver, corrigir ou apagar os seus dados, escreva a{" "}
              <a href={`mailto:${gestora.email}`}>{gestora.email}</a>.
            </>
          ) : "Para ver, corrigir ou apagar os seus dados, fale com a gestão da casa."}
        </Nota>
      </div>
    </>
  );
}

/** O resumo dos dados, em três blocos, como a ficha do inquilino os mostra: o
 *  NIF e os telemóveis já arrumados como vão ficar escritos. */
function Resumo({ dados, residente, aoAlterar }: {
  dados: DadosDoConvite;
  residente: boolean;
  aoAlterar: (passo: PassoDoConvite) => void;
}) {
  const falta = "Por preencher";
  const texto = (x: string) => x.trim() || falta;
  const dia = (iso: string) => (diaValido(iso) ? data(`${iso}T12:00`) : falta);
  const { documento: doc, emergencia: emg } = dados;

  const blocos: { passo: PassoDoConvite; titulo: string; linhas: Linha[] }[] = [
    {
      passo: "pessoa",
      titulo: "Os seus dados",
      linhas: [
        { rotulo: "Nome", valor: texto(dados.nome) },
        ...(residente ? [] : [
          { rotulo: "Nascimento", valor: dia(dados.dataNascimento) },
          { rotulo: "Naturalidade", valor: texto(dados.naturalidade) },
          { rotulo: "Estado civil", valor: texto(comMaiuscula(dados.estadoCivil)) },
          { rotulo: "NIF", valor: texto(nifEscrito(dados.nif)) },
        ]),
        { rotulo: "Email", valor: texto(dados.email) },
        { rotulo: "Telemóvel", valor: texto(telemovelEscrito(dados.telemovel)) },
      ],
    },
    {
      passo: "documento",
      titulo: "Documento",
      linhas: [
        { rotulo: "Tipo", valor: texto(doc.tipo) },
        { rotulo: "Número", valor: texto(doc.numero) },
        { rotulo: "Válido até", valor: dia(doc.validade) },
        { rotulo: "Fotografia", valor: doc.fotografia?.nome ?? "Sem fotografia" },
      ],
    },
    {
      passo: "emergencia",
      titulo: "Contacto de emergência",
      linhas: [
        { rotulo: "Nome", valor: texto(emg.nome) },
        { rotulo: "Relação", valor: texto(emg.relacao) },
        { rotulo: "Telemóvel", valor: texto(telemovelEscrito(emg.telemovel)) },
      ],
    },
  ];

  return (
    <>
      {blocos.map((b) => (
        <section key={b.passo} className="o-stack">
          <div className="convite__bloco-topo">
            <h3 className="o-overline">{b.titulo}</h3>
            <button type="button" className="o-btn o-btn--ghost o-btn--sm convite__alterar" onClick={() => aoAlterar(b.passo)}>
              Alterar<span className="o-sr-only"> {b.titulo.toLowerCase()}</span>
            </button>
          </div>
          <Linhas linhas={b.linhas} />
        </section>
      ))}
    </>
  );
}
