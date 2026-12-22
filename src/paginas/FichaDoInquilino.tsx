import { useId, useState } from "react";
import type { ReactNode } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { Pagina } from "./Pagina";
import { Pessoa } from "../componentes/Pessoa";
import { VoltarALista } from "../componentes/VoltarALista";
import { BotaoDeGuardar } from "../componentes/BotaoDeGuardar";
import { Nota } from "../componentes/Nota";
import { AvisoDaDivida, ComFalta, Email, OuPorPreencher, Seccao, Telemovel, somaNoBanco } from "../componentes/Fichas";
import { dividaDaSaidaPorPagar } from "../contratos/caucao";
import type { Linha } from "../componentes/Fichas";
import { Icone } from "../lib/Icone";
import { euros } from "../lib/formato";
import { useGestao } from "../gestao/dados";
import type { LinhaDeContrato, LinhaDeInquilino } from "../gestao/dados";
import { fichaDaCasa } from "../gestao/casas";
import {
  FORMAS_DA_CESSACAO, contratosDaPessoa, estadoDoContrato, fichaDoContrato, ondeFica, periodoEfectivo,
  textoDoPeriodo,
} from "../gestao/contratos";
import { acabouEm, caucaoPorAcertar, chegouAVigorar, fimEfectivo } from "../dados/seed";
import {
  estadoDoInquilino, fichaDoInquilino, legendaDoEstado, ondeMora, textoDaEmergencia, textoDasOcorrencias,
  textoDasReservas, textoDoDocumento, textoDosPagamentosATempo,
} from "../gestao/inquilinos";
import { dia, quantoFalta } from "../gestao/quartos";
import { paraOutraFicha, useTopoDaFicha } from "../lib/scroll";
import type { VindoDaLista } from "../lib/scroll";
import { useSessao } from "../auth/sessao";
import { enderecoDoAcesso, prepararConviteDeAcesso, useAcesso } from "../acesso/loja";
import { contaNaApp, emailDoAcesso, linhasDaConta, textoDaConta } from "../gestao/acesso";
import { isoLocal } from "../lib/formato";
import { empresaPorId, useEmpresas } from "../empresas/loja";
import { copiar, ligacaoParaCa, mailto } from "../lib/partilhar";
import { nomeDaGestora } from "../organizacao/gestora";

/** A lista de onde a ficha se abre, e para onde o Voltar leva. */
const LISTA = "/inquilinos";

/** A ficha de um inquilino, em `/inquilinos/:id`: quem é, onde mora e até
 *  quando, quanto paga e se paga a tempo, o que pede à casa e os contratos que
 *  assinou.
 *
 *  **Página própria, e não folha.** É a primeira página-filha da app, e é-o
 *  por duas razões: nasceu como a ficha mais longa que havia — cinco blocos e
 *  o histórico de pagamentos de todos os contratos, que numa folha de
 *  telemóvel eram um extracto a rolar dentro de outro —, e tem endereço, que é
 *  o que deixa a ficha da unidade, nos Quartos, e a do contrato ligarem a ela
 *  pelo nome de quem lá mora. A lista abre-a e o Voltar devolve a lista como
 *  estava.
 *
 *  **Os pagamentos já não vivem aqui**, desde 6 de outubro de 2026: a ficha
 *  do contrato é o sítio único do dinheiro e dos papéis, e esta mostra o
 *  essencial do contrato de agora com "Ver contrato" e a lista dos contratos
 *  da pessoa, cada um a levar à sua ficha. Repetidos aqui, o ano a ano da
 *  pessoa e o do contrato eram duas contas da mesma coisa à espera de
 *  discordarem. O que é da pessoa fica: o aviso da dívida, que soma todos os
 *  contratos dela, e os "Pagamentos a tempo" do resumo.
 *
 *  Duas colunas no computador, a pessoa à esquerda e o resto à direita, como o
 *  desenho; uma só no telemóvel, pela mesma ordem: a pessoa, o resumo, o
 *  contrato e a renda, os contratos e os dados pessoais. As secções são
 *  superfícies e não itens, e não se elevam (regra 6).
 *
 *  Só de leitura. Editar os dados, renovar e terminar o contrato ficam para
 *  quando houver onde gravar: um botão desenhado à espera do fluxo dele ensina
 *  que os botões desta página podem mentir. Os que há fazem o que dizem: Ligar e
 *  Email, e, desde 14 de outubro de 2026, os do cartão "Conta na app", que
 *  prepara a ligação com que a pessoa entra na app (`ContaNaApp`). São todos
 *  secundários: a página continua sem acção principal.
 *
 *  As palavras da pessoa vêm de `gestao/inquilinos.ts`, as mesmas da lista —
 *  a etiqueta, "Começa a", "Saiu a", "Por preencher" —, e as do contrato de
 *  `gestao/contratos.ts`, as mesmas da lista e da ficha dos Contratos. */
export function FichaDoInquilino() {
  const gestao = useGestao();
  const empresas = useEmpresas();
  const { id } = useParams();
  const { state } = useLocation();
  useTopoDaFicha(id);

  /* A guarda das rotas já só deixa cá chegar a gestão; isto é o que fica se
     um dia alguém montar a página noutro sítio. */
  if (!gestao) return null;

  /* O Voltar e o que se passa à ficha do outro titular são os partilhados com
     as outras fichas que se abrem de uma lista (`lib/scroll.ts`). */
  const voltar = <VoltarALista destino={LISTA} rotulo="Inquilinos" />;
  const vindo = paraOutraFicha(state, LISTA);
  const linha = gestao.inquilinos.find((l) => l.inquilino.id === id);

  /* Um id que não está na lista: não existe, ou é de uma casa que este
     utilizador não gere — e a página não distingue as duas, para não dizer a
     ninguém que a pessoa existe noutra organização. Nunca uma página em
     branco: diz o que se passa e dá o caminho de volta. */
  if (!linha) {
    return (
      <div className="ficha-do-inquilino__topo">
        {voltar}
        <Pagina
          titulo="Inquilino não encontrado"
          subtitulo="Este inquilino não existe ou não é de uma casa que gere."
        />
      </div>
    );
  }

  const { hoje } = gestao;
  /* Pela camada da gestão, como tudo o resto: os contratos que a pessoa
     assinou nas casas que se gerem, do mais recente para trás. */
  const contratos = contratosDaPessoa(gestao.contratos, linha.inquilino.id);
  /* A empresa que arrenda o contrato de agora, quando é uma empresa: a pessoa
     é o residente que ela indica (caderno da empresa arrendatária). */
  const empresa = empresaPorId(empresas, linha.contrato.empresa);

  return (
    <>
      {/* O Voltar por cima do título, colado a ele: é do cabeçalho e não do
          conteúdo, e com o vão da página entre os dois lia-se como um bloco
          solto. O subtítulo diz onde mora — a lista só tem quem é ou foi
          titular de um contrato, e por isso há sempre unidade e casa. */}
      <div className="ficha-do-inquilino__topo">
        {voltar}
        <Pagina
          titulo={linha.inquilino.nome}
          subtitulo={empresa ? `${ondeMora(linha)} · por conta de ${empresa.firma}` : ondeMora(linha)}
        />
      </div>

      <div className="ficha-do-inquilino">
        <div className="ficha-do-inquilino__coluna">
          <CartaoDaPessoa linha={linha} hoje={hoje} vindo={vindo} />
          <Cartao>
            <Seccao nivel={2} titulo="Resumo" linhas={linhasDoResumo(linha, hoje)} />
          </Cartao>
          <ContaNaApp linha={linha} gestora={nomeDaGestora(gestao.entidadeGestora)} />
        </div>

        <div className="ficha-do-inquilino__coluna">
          <Cartao>
            <Seccao nivel={2} titulo="Contrato e renda" linhas={linhasDoContrato(linha, hoje)}>
              {/* Sem estado de lista: a ficha do contrato é de outra lista, e o
                  Voltar de lá leva aos Contratos (`lib/scroll.ts`). */}
              <Link className="residente__atalho" to={fichaDoContrato(linha.contrato.id)}>
                Ver contrato
                <Icone nome="chevronRight" tamanho={16} />
              </Link>
            </Seccao>
          </Cartao>

          {/* Logo a seguir ao contrato de agora, e não no fim onde estavam os
              pagamentos: é aqui que vai o aviso da dívida, e uma dívida não
              espera pelo fundo da página. */}
          <Cartao>
            <ContratosDaPessoa linha={linha} contratos={contratos} />
          </Cartao>

          <Cartao>
            <Seccao nivel={2} titulo="Dados pessoais" linhas={linhasDosDados(linha, hoje)} />
          </Cartao>
        </div>
      </div>
    </>
  );
}

/** Uma superfície da ficha: o cartão de vidro da biblioteca, sem elevação — é
 *  secção e não item de uma lista. */
function Cartao({ children }: { children: ReactNode }) {
  return (
    <div className="o-card">
      <div className="o-card__body">{children}</div>
    </div>
  );
}

/** Quem é: a cara, o nome, o estado com o seu pormenor, os dois botões que
 *  servem para lhe chegar e, numa casa inteira, quem mais assinou o contrato.
 *
 *  Ligar e Email são ligações com cara de botão, e são secundários: a pílula
 *  de tinta é para a acção da página, e esta página ainda não tem nenhuma. */
function CartaoDaPessoa({ linha, hoje, vindo }: {
  linha: LinhaDeInquilino;
  hoje: string;
  /** O que se passa às fichas dos outros titulares, para o Voltar de lá
   *  continuar a levar à lista de onde se veio. */
  vindo: VindoDaLista;
}) {
  const { inquilino, outrosTitulares } = linha;
  const estado = estadoDoInquilino(linha);
  const legenda = legendaDoEstado(linha, hoje);

  return (
    <Cartao>
      <div className="residente__item">
        <Pessoa fotografia={inquilino.fotografia} />
        <span className="residente__texto">
          <span className="residente__nome">{inquilino.nome}</span>
          <span className="residente__valor">
            <span className={estado.classe}>{estado.nome}</span>
            {legenda && <span className="o-caption legenda-de-valor">{legenda}</span>}
          </span>
        </span>
      </div>

      <div className="ficha-do-inquilino__contactos">
        <Telemovel numero={inquilino.telemovel} classe="o-btn o-btn--secondary">
          <Icone nome="phone" tamanho={20} />
          Ligar
        </Telemovel>
        <Email endereco={inquilino.email} classe="o-btn o-btn--secondary">
          <Icone nome="mail" tamanho={20} />
          Email
        </Email>
      </div>

      {/* Numa casa inteira, o resto do casal ou da família, cada um a levar à
          sua ficha. Logo aqui, e não no fim, porque é a primeira coisa que se
          quer saber de quem arrenda uma casa a meias: com quem. */}
      {outrosTitulares.length > 0 && (
        <Seccao nivel={2} titulo={outrosTitulares.length > 1 ? "Outros titulares" : "Outro titular"}>
          {outrosTitulares.map((outro) => (
            <Link
              key={outro.id}
              className="residente__atalho"
              to={fichaDoInquilino(outro.id)}
              state={vindo}
            >
              <Pessoa tamanho={30} fotografia={outro.fotografia} />
              {outro.nome}
              <Icone nome="chevronRight" tamanho={16} />
            </Link>
          ))}
        </Seccao>
      )}
    </Cartao>
  );
}

/** O resumo: desde quando, se paga a tempo, se usa a casa e o que lhe pede.
 *
 *  "Inquilino desde" é o início do primeiro contrato da pessoa, e não o deste:
 *  quem renova ou muda de quarto não passa a ser novo. A quem ainda não entrou
 *  é "Entra a", e a quem já saiu é "Entrou a", que faz par com o "Saiu a" do
 *  contrato. As reservas só aparecem onde há espaços comuns: noutra casa a
 *  linha não tem o que dizer. */
function linhasDoResumo(linha: LinhaDeInquilino, hoje: string): Linha[] {
  const reservas = textoDasReservas(linha);
  const desde = linha.desde > hoje ? "Entra a"
    : linha.situacao === "terminado" ? "Entrou a"
      : "Inquilino desde";
  /* Quem só tem um contrato revogado antes de começar nunca entrou, nem vai
     entrar: "Entra a" ou "Entrou a" eram falsos. O contrato de agora só não
     chegou a vigorar quando a pessoa não tem nenhum que tenha
     (`contratoActualDe`), e então a data é a desse. */
  const entrou = chegouAVigorar(linha.contrato);
  return [
    ...(entrou ? [{ rotulo: desde, valor: dia(linha.desde) }] : []),
    { rotulo: "Pagamentos a tempo", valor: textoDosPagamentosATempo(linha) },
    ...(reservas === null ? [] : [{ rotulo: "Reservas", valor: reservas }]),
    { rotulo: "Ocorrências", valor: textoDasOcorrencias(linha) },
  ];
}

/** O essencial do contrato de agora: onde, até quando e quanto. A quem já
 *  saiu, o último que teve, com "Saiu a" em vez de "Fim"; a quem vai entrar,
 *  também o dia em que começa, que é o que se quer saber dele. O que falta
 *  para o fim só aparece quando está perto (`quantoFalta`), como na ficha da
 *  unidade.
 *
 *  O fim, e o "Saiu a", são o efectivo (`fimEfectivo`): o dia em que a pessoa
 *  sai, ou saiu, de facto. Sem cessação é o fim do prazo; com ela, o prazo
 *  assinado está na ficha do contrato. Num contrato revogado antes de começar
 *  a pessoa não saiu, porque não chegou a entrar: a linha diz "Terminou a" com
 *  o dia em que se revogou (`acabouEm`), que já passou, e não o fim efectivo,
 *  que é a véspera do início e pode estar por vir. Com a cessação registada, a
 *  linha seguinte diz como acaba ("Denúncia", "Sem renovação"), e quem está de
 *  saída lê "Sai a" em vez de "Fim".
 *
 *  O resto — o início, a caução e o seu estado, o dia de pagamento, a conta
 *  da mensalidade rubrica a rubrica, as Finanças — é do contrato, e está na
 *  ficha dele, a um toque. A mensalidade fica pelo total: é o número que se
 *  procura numa pessoa. */
function linhasDoContrato(linha: LinhaDeInquilino, hoje: string): Linha[] {
  const { contrato, situacao } = linha;
  const fim = fimEfectivo(contrato);
  return [
    { rotulo: "Unidade", valor: linha.unidade.nome },
    /* A casa leva à ficha dela, sem estado de lista: é de outra lista, e o
       Voltar de lá leva às Casas. */
    { rotulo: "Casa", valor: <Link to={fichaDaCasa(linha.casa.id)}>{linha.casa.nome}</Link> },
    ...(situacao === "porComecar" ? [{ rotulo: "Começa a", valor: dia(contrato.inicio) }] : []),
    situacao === "terminado"
      ? { rotulo: chegouAVigorar(contrato) ? "Saiu a" : "Terminou a", valor: dia(acabouEm(contrato)) }
      : {
          rotulo: contrato.cessacao && contrato.cessacao.forma !== "caducidade" ? "Sai a" : "Fim",
          valor: <ComFalta data={dia(fim)} falta={quantoFalta(hoje, fim)} />,
        },
    /* Como acaba, quando a gestão o registou: a forma, que é a pergunta que se
       faz a seguir ao dia. */
    ...(contrato.cessacao ? [{ rotulo: "Como acaba", valor: FORMAS_DA_CESSACAO[contrato.cessacao.forma] }] : []),
    { rotulo: "Mensalidade", valor: euros(linha.mensalidade) },
  ];
}

/** Os dados da pessoa. O que falta não esconde a linha: diz "Por preencher",
 *  em texto terciário, porque é a gestão que o tem de ir buscar, e uma linha
 *  que não está não lembra ninguém. É o `OuPorPreencher` das fichas, o mesmo
 *  dos dados legais da ficha da casa. */
function linhasDosDados(linha: LinhaDeInquilino, hoje: string): Linha[] {
  const { inquilino } = linha;
  const emergencia = inquilino.emergencia;
  return [
    { rotulo: "Telemóvel", valor: <Telemovel numero={inquilino.telemovel} /> },
    { rotulo: "Email", valor: <Email endereco={inquilino.email} /> },
    { rotulo: "Documento", valor: <OuPorPreencher valor={textoDoDocumento(inquilino.documento, hoje)} /> },
    { rotulo: "NIF", valor: <OuPorPreencher valor={inquilino.nif} /> },
    { rotulo: "Contacto de emergência", valor: <OuPorPreencher valor={textoDaEmergencia(emergencia)} /> },
    {
      rotulo: "Telemóvel de emergência",
      valor: <OuPorPreencher valor={emergencia && <Telemovel numero={emergencia.telemovel} />} />,
    },
  ];
}

/** Os contratos da pessoa, do mais recente para trás, cada um numa linha que
 *  leva à ficha dele: o período, a unidade e a casa, e a etiqueta do estado,
 *  a mesma da lista dos Contratos. É por aqui que se chega ao dinheiro e aos
 *  papéis de cada contrato, que vivem só lá. O período é o que a pessoa lá
 *  morou (`periodoEfectivo`), para acabar no mesmo dia do "Saiu a".
 *
 *  Todos, e não só o de agora: quem renovou tem dois — o Alberto, o primeiro
 *  já "Terminado" e o seguinte "Em vigor" —, e quem saiu com a caução por
 *  devolver tem aqui o contrato onde ela se acerta. "Contratos" no plural
 *  mesmo quando há um só: é o nome da secção, ao lado do "Contrato e renda",
 *  e no singular as duas liam-se como a mesma coisa duas vezes.
 *
 *  O aviso da dívida vai por cima, e é o da pessoa: soma os meses por pagar de
 *  todos os contratos dela, porque a dívida de quem saiu continua a ser dele
 *  até se acertar com a caução (3.5). A linha do contrato em dívida diz "Em
 *  atraso", e é nela que se carrega para ver que meses são.
 *
 *  Cada linha é uma ligação inteira, e não um botão: leva a outra página e
 *  abre-se noutro separador como qualquer ligação. Vai sem o estado da lista
 *  (`lib/scroll.ts`): a ficha do contrato é de outra lista, e o Voltar de lá
 *  leva aos Contratos. São linhas de um painel e não cartões, e por isso não
 *  se elevam: o que diz que se carregam é o período a acento e a seta. */
function ContratosDaPessoa({ linha, contratos }: {
  linha: LinhaDeInquilino;
  /** De `contratosDaPessoa`: do que começou mais tarde para trás. */
  contratos: LinhaDeContrato[];
}) {
  /* Os contratos com uma empresa arrendatária que devem alguma coisa, ou têm a
     caução por acertar: são da empresa, e não desta pessoa (caderno da empresa
     arrendatária, decisão 7), e por isso não entram no aviso dela. Diz-se numa
     nota neutra, a levar ao contrato, onde se cobra e se devolve. */
  const daEmpresa = contratos.flatMap((c) => {
    if (c.empresa === undefined) return [];
    const deve = Math.round(somaNoBanco(c.emDivida) * 100) + Math.round(dividaDaSaidaPorPagar(c.contrato) * 100);
    const caucao = caucaoPorAcertar(c.caucao);
    if (deve <= 0 && !caucao) return [];
    return [{ linha: c, deve: deve / 100, caucao, firma: c.empresa?.firma ?? "empresa" }];
  });

  return (
    <Seccao nivel={2} titulo="Contratos">
      <AvisoDaDivida emDivida={linha.emDivida} diasDeAtraso={linha.diasDeAtraso} />
      {daEmpresa.map(({ linha: c, deve, caucao, firma }) => (
        <Nota key={c.contrato.id}>
          {deve > 0 && <>A {firma} tem {euros(deve)} em atraso neste contrato ({ondeFica(c)}): cobra-se à empresa. </>}
          {/* Pelo estado da caução: só se diz que a pagou quando se registou que entrou. */}
          {caucao && (c.caucao === "porConfirmar"
            ? <>A caução de {euros(c.contrato.caucao)}, a pagar pela {firma}, nunca se registou como recebida: acerta-se com a empresa. </>
            : <>A caução de {euros(c.contrato.caucao)} pagou-a a {firma}, e acerta-se com a empresa. </>)}
          <Link to={fichaDoContrato(c.contrato.id)}>Ver contrato</Link>
        </Nota>
      ))}
      {contratos.length > 0 && (
        <ul className="consumos__conta ficha-do-inquilino__contratos">
          {contratos.map((c) => {
            const estado = estadoDoContrato(c);
            return (
              <li key={c.contrato.id}>
                <Link
                  className="residente__alvo residente__item ficha-do-inquilino__contrato"
                  to={fichaDoContrato(c.contrato.id)}
                >
                  <span className="residente__texto">
                    <span className="ficha-do-inquilino__periodo">{textoDoPeriodo(periodoEfectivo(c.contrato))}</span>
                    <span className="o-caption">{ondeFica(c)}</span>
                  </span>
                  <span className={estado.classe}>{estado.nome}</span>
                  <Icone nome="chevronRight" tamanho={16} className="residente__seta" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Seccao>
  );
}

/** A conta da pessoa na app, e o convite para entrar, desde 14 de outubro de
 *  2026 (`acesso/loja.ts`, `gestao/acesso.ts`). Logo a seguir ao resumo, porque é
 *  da pessoa, como os contactos.
 *
 *  Sem conta, ou com uma por confirmar, "Preparar a ligação" pede à base uma
 *  ligação só desta pessoa, que vale 30 dias; com ela, "Copiar ligação" e
 *  "Enviar por email" (o programa de correio da gestão, como no convite da
 *  contratação: nada diz "enviado"), e "Fazer uma ligação nova", que faz a
 *  anterior deixar de abrir. Quando a pessoa aceita, o cartão passa a "Criada"
 *  sozinho, pelo Realtime. Na demonstração, as pessoas são de exemplo e não têm
 *  conta: uma nota diz como se vê o lado delas. */
function ContaNaApp({ linha, gestora }: { linha: LinhaDeInquilino; gestora: string }) {
  const { podeVerComo } = useSessao();
  const dados = useAcesso();
  const [frase, setFrase] = useState<string | null>(null);
  const [recusa, setRecusa] = useState<string | null>(null);
  /* A ligação que não deu para copiar, mostrada para se copiar à mão. */
  const [aMostrar, setAMostrar] = useState(false);
  const id = useId();
  const { inquilino } = linha;

  if (podeVerComo) {
    return (
      <Cartao>
        <Seccao nivel={2} titulo="Conta na app">
          <Nota>
            Na demonstração, os inquilinos são de exemplo e não têm conta própria: o lado deles vê-se por «Ver a app
            como», no menu da conta.
          </Nota>
        </Seccao>
      </Cartao>
    );
  }

  if (dados.falhou) {
    return (
      <Cartao>
        <Seccao nivel={2} titulo="Conta na app">
          <Nota tom="aviso">Não foi possível ler se esta pessoa tem conta na app. Recarregue a página daqui a pouco.</Nota>
        </Seccao>
      </Cartao>
    );
  }

  const conta = contaNaApp(inquilino.id, inquilino.email, dados, isoLocal(new Date()));
  const convite = conta.conta === "criada" ? null : conta.convite;
  const ligacao = convite ? ligacaoParaCa(enderecoDoAcesso(convite.token)) : null;
  const primeiro = inquilino.nome.trim().split(/\s+/)[0] ?? "";

  async function preparar(outra: boolean) {
    setRecusa(null);
    setFrase(null);
    setAMostrar(false);
    const feito = await prepararConviteDeAcesso(inquilino.id, outra);
    if (feito.ok) setFrase(feito.frase);
    else setRecusa(feito.razao);
  }

  async function copiarLigacao() {
    if (!ligacao) return;
    setRecusa(null);
    if (await copiar(ligacao) === "copiado") {
      setAMostrar(false);
      setFrase(`Ligação de ${primeiro} copiada. Cole-a na conversa com ${primeiro}: abre a página onde entra na app.`);
    } else {
      setAMostrar(true);
      setFrase("Não deu para copiar sozinho. A ligação está por cima dos botões, selecionada: copie-a à mão.");
    }
  }

  const email = convite && ligacao ? emailDoAcesso(linha, convite, ligacao, gestora) : null;

  return (
    <Cartao>
      <Seccao nivel={2} titulo="Conta na app" linhas={linhasDaConta(conta)}>
        <p className="percurso__texto">{textoDaConta(conta, inquilino.email)}</p>
        <div role="status" className="percurso__feito">
          {frase && (
            <p className="percurso__frase">
              <Icone nome="info" tamanho={16} />
              <span>{frase}</span>
            </p>
          )}
        </div>
        {recusa && <Nota tom="alerta">{recusa}</Nota>}
        {conta.conta !== "criada" && (
          <>
            {aMostrar && ligacao && (
              <div className="o-field">
                <label className="o-field__label" htmlFor={id}>A ligação de {primeiro}</label>
                <input
                  id={id}
                  className="o-input"
                  readOnly
                  value={ligacao}
                  autoFocus
                  onFocus={(e) => e.currentTarget.select()}
                />
              </div>
            )}
            <div className="percurso__accoes">
              {convite && email ? (
                <>
                  <button type="button" className="o-btn o-btn--secondary" onClick={() => void copiarLigacao()}>
                    <Icone nome="copy" tamanho={20} />
                    Copiar ligação
                  </button>
                  <a
                    className="o-btn o-btn--secondary"
                    href={mailto([inquilino.email.trim()], email.assunto, email.corpo)}
                    onClick={() => setFrase(
                      `Se o programa de correio abriu, a mensagem para ${primeiro} já vai escrita. O cartão muda `
                      + "sozinho quando a conta ficar com a casa.",
                    )}
                  >
                    <Icone nome="mail" tamanho={20} />
                    Enviar por email
                  </a>
                  <BotaoDeGuardar className="o-btn o-btn--ghost o-btn--sm" aoCarregar={() => preparar(true)}>
                    Fazer uma ligação nova
                  </BotaoDeGuardar>
                </>
              ) : (
                <BotaoDeGuardar
                  className="o-btn o-btn--secondary percurso__acrescentar"
                  aoCarregar={() => preparar(conta.antigo !== null)}
                >
                  <Icone nome="userPlus" tamanho={20} />
                  {conta.antigo ? "Fazer uma ligação nova" : "Preparar a ligação"}
                </BotaoDeGuardar>
              )}
            </div>
          </>
        )}
      </Seccao>
    </Cartao>
  );
}
