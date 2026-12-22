import { useState } from "react";
import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Pagina } from "./Pagina";
import { Icone } from "../lib/Icone";
import { contagem, euros, nomeDoMes, saudacao } from "../lib/formato";
import { ECRA_ESTREITO, useMediaQuery } from "../lib/ecra";
import { useSessao } from "../auth/sessao";
import { useGestao } from "../gestao/dados";
import type { VistaDaGestao } from "../gestao/dados";
import { fichaDaCasa } from "../gestao/casas";
import {
  DIAS_DA_ATIVIDADE, PERIODOS_DAS_RENDAS, atividadeRecente, fraseDoMes, linhasDosAlertasLegais, mesesDoPeriodo,
  rotuloDoMes, tarefasDoPainel, topoDaEscala,
} from "../gestao/painel";
import type { LinhaDoPainel, PeriodoDasRendas } from "../gestao/painel";
import { Grafico } from "../componentes/grafico/Grafico";
import { Colunas } from "../componentes/grafico/Colunas";
import { Seletor } from "../componentes/Seletor";
import { Nota } from "../componentes/Nota";
import { FolhaDaNovaCasa } from "../componentes/FolhaDaNovaCasa";
import { FolhaDoNovoContrato } from "../componentes/FolhaDoNovoContrato";
import { useCodigosDaGestao } from "../codigos/loja";
import { useConversasDaGestao } from "../mensagens/conversas";
import { useInteressadosDaGestao } from "../gestao/interessadosDaGestao";
import { primeirosPassos } from "../gestao/primeirosPassos";
import type { PrimeiroPasso } from "../gestao/primeirosPassos";
import { Fotografia } from "../componentes/Fotografia";

/* O Painel é a primeira página da gestão, e responde a três perguntas pela
   ordem em que se fazem ao abrir a app: como estão as coisas (os quatro
   números), o que tenho de fazer (os alertas legais, desde 28 de outubro de
   2026, e o A completar) e o que se passou (a atividade e as rendas mês a
   mês). Caderno: `docs/cadernos/2026-10-12-painel.md`.

   Nada se conta na página: os números saem de `useGestao`, e as tarefas, a
   atividade e os meses do gráfico de `gestao/painel.ts`, que lê a mesma vista
   com as palavras das listas. Um número escrito à mão é a primeira coisa a
   ficar velha — "90 % do previsto" esteve aqui escrito enquanto as contas davam
   outra coisa.

   Os indicadores não levam legenda por baixo, por decisão do Bruno a 6 de
   outubro de 2026: a das casas enumerava as localidades, e com trinta casas
   não acabava; as outras diziam em palavras o que o número e o denominador já
   dizem. O pormenor vive nas páginas para onde cada indicador leva.

   A ocupação conta unidades, e não quartos: uma casa arrendada inteira é uma,
   como no SaaS, que cobra por unidade activa. Chamou-se "Quartos ocupados", e
   com a Moita inteira no meio o denominador passava a contar uma coisa que o
   rótulo não dizia.

   As ações da página são só as que já gravam alguma coisa — "Novo contrato" e
   "Nova casa", os mesmos pop-ups dos Contratos e das Casas. Registar um
   pagamento ou uma despesa entram quando houver onde os guardar: um botão que
   não faz nada ensina que os botões desta página podem mentir.

   Numa organização nova, desde 28 de outubro de 2026 (caderno
   `docs/cadernos/2026-10-28-primeiro-uso-e-imagens.md`), o Painel começa pelos
   primeiros passos (`primeirosPassos`), contados dos dados: sem casas, são o
   Painel inteiro, com a cena ao lado, em vez de quatro zeros, de um gráfico a
   zero e de um "A completar" que dizia que as rendas estavam em dia sem haver
   rendas; e a acção é só "Nova casa", que um contrato precisa de uma casa. Com a
   primeira casa voltam os números e o resto, e os passos ficam à cabeça da
   coluna do que há para fazer até ao primeiro contrato. */
export function Painel() {
  const { utilizador } = useSessao();
  const gestao = useGestao();
  const navegar = useNavigate();
  const [aCriarCasa, setACriarCasa] = useState(false);
  const [aPrepararContrato, setAPrepararContrato] = useState(false);
  /* A guarda das rotas já só deixa cá chegar a gestão; isto é o que fica se
     um dia alguém montar a página noutro sítio. */
  if (!gestao) return null;

  const { casas, resumo, unidades } = gestao;
  const primeiroNome = utilizador?.nome.split(" ")[0] ?? "";
  const nomeDoMesCorrente = nomeDoMes(resumo.mes);
  const passos = primeirosPassos(gestao);
  const semCasas = casas.length === 0;

  /* Cada indicador leva à lista onde o número se desfaz, já filtrada no que
     interessa quando há alguma coisa a ver, e sem filtro quando não há: uma
     ligação para uma lista vazia diz "não há nada" depois de um clique, e o
     número já o dizia. A ocupação leva aos Quartos disponíveis — uma casa
     inteira vaga está nas Casas, que é onde ela vive —, e as rendas aos
     Contratos em atraso. A manutenção leva à Manutenção, que sem filtro já
     mostra as em aberto, que são as que o número conta — e as sugestões, que
     ele não conta, mas que lá estão a seguir aos problemas. */
  const quartosDisponiveis = unidades.filter((l) => l.unidade.tipo === "quarto" && l.estado === "disponivel").length;

  return (
    <Pagina
      titulo={`${saudacao()}, ${primeiroNome}`}
      /* De que é feita a carteira, e só o que há: sem casas inteiras, a parte
         delas não entra, e sem quartos a dos quartos também não. "0 quartos"
         é uma parte da frase a dizer que aquela parte não existe — a regra do
         subtítulo dos Quartos, que conta a mesma carteira. */
      subtitulo={[
        semCasas ? "Ainda sem casas" : contagem(casas.length, "casa", "casas"),
        resumo.quartos > 0 && contagem(resumo.quartos, "quarto", "quartos"),
        resumo.casasInteiras > 0 && contagem(resumo.casasInteiras, "casa inteira", "casas inteiras"),
        `${nomeDoMesCorrente} de ${resumo.mes.slice(0, 4)}`,
      ].filter(Boolean).join(" · ")}
      acoes={
        <div className="painel__accoes">
          {/* Sem casas, um contrato não tem onde ser: a acção é a casa. */}
          <button
            type="button"
            className={`o-btn ${semCasas ? "o-btn--primary" : "o-btn--secondary"}`}
            onClick={() => setACriarCasa(true)}
          >
            <Icone nome="building" tamanho={20} />
            Nova casa
          </button>
          {!semCasas && (
            <button type="button" className="o-btn o-btn--primary" onClick={() => setAPrepararContrato(true)}>
              <Icone nome="plus" tamanho={20} />
              Novo contrato
            </button>
          )}
        </div>
      }
    >
      {semCasas && passos ? (
        <PrimeirosPassos passos={passos} comCena aoCriarCasa={() => setACriarCasa(true)} />
      ) : (
        <>
      <div className="painel__indicadores o-stagger o-stagger--fade">
        <Indicador
          cena="casas" icone="building" etiqueta="Casas geridas" valor={String(casas.length)}
          para="/casas"
        />
        <Indicador
          cena="quartos" icone="bed" etiqueta="Ocupação"
          valor={String(resumo.ocupadas)} denominador={String(resumo.unidades)}
          para={quartosDisponiveis > 0 ? "/quartos?estado=disponivel" : "/quartos"}
        />
        <Indicador
          cena="rendas" icone="euro" etiqueta="Rendas cobradas"
          valor={euros(resumo.cobrado)} denominador={euros(resumo.previsto)}
          para={resumo.unidadesEmAtraso > 0 ? "/contratos?estado=atraso" : "/contratos"}
        />
        <Indicador
          cena="manutencao" icone="wrench" etiqueta="Manutenção"
          valor={String(resumo.problemasEmAberto)}
          para="/manutencao"
        />
      </div>

      <div className="painel__corpo">
        {/* O que há para fazer numa coluna só: os alertas legais à cabeça, que
            têm prazo na lei, e o "A completar" por baixo. */}
        <div className="painel__afazer">
          {passos && <PrimeirosPassos passos={passos} aoCriarCasa={() => setACriarCasa(true)} />}
          <AlertasLegais gestao={gestao} />
          <ACompletar gestao={gestao} comPassos={passos !== null} />
        </div>
        <RendasPorMes gestao={gestao} />
        <Atividade gestao={gestao} />
      </div>
        </>
      )}

      <FolhaDaNovaCasa
        aberta={aCriarCasa}
        aoFechar={() => setACriarCasa(false)}
        aoCriar={(casaId) => navegar(fichaDaCasa(casaId))}
      />
      <FolhaDoNovoContrato aberta={aPrepararContrato} aoFechar={() => setAPrepararContrato(false)} />
    </Pagina>
  );
}

/* --- As rendas mês a mês ---------------------------------------------------------- */

/** Cobrado face ao previsto, o primeiro dos dois idiomas da lei dos gráficos:
 *  o previsto em hachura atrás, o cobrado sólido à frente. O mês corrente é a
 *  única coluna com rótulo directo, e a frase de baixo di-lo por inteiro.
 *
 *  O previsto conta as três rubricas, como o indicador das Rendas: é o total
 *  que se espera ver entrar na conta (`rendasDoMes`). No ano, os meses que
 *  ainda não chegaram ficam só com a hachura, que é o que ela quer dizer.
 *
 *  O período é da visita e não do endereço: é uma maneira de olhar, e não um
 *  filtro de uma lista a que se volte. */
function RendasPorMes({ gestao }: { gestao: VistaDaGestao }) {
  const [periodo, setPeriodo] = useState<PeriodoDasRendas>("seis");
  const estreito = useMediaQuery(ECRA_ESTREITO);
  const meses = mesesDoPeriodo(periodo, gestao.hoje);
  const rendas = gestao.rendasPorMes(meses);
  const corrente = meses.indexOf(gestao.hoje.slice(0, 7));
  const subtitulo = periodo === "ano"
    ? `Cobrado face ao previsto em ${gestao.hoje.slice(0, 4)}, em euros`
    : `Cobrado face ao previsto nos últimos ${meses.length} meses, em euros`;

  /* Sem contratos não há previsto nem cobrado: uma grelha a zero dizia o que
     esta frase diz, com mais ruído. */
  if (gestao.contratos.length === 0) {
    return (
      <section className="o-card painel__rendas">
        <div className="o-card__body painel__cartao">
          <div className="grafico__titulos">
            <h2 className="grafico__titulo">Rendas por mês</h2>
            <p className="o-caption grafico__subtitulo">Cobrado face ao previsto, em euros</p>
          </div>
          <p className="o-caption painel__vazio">As rendas aparecem aqui mês a mês a partir do primeiro contrato.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="o-card painel__rendas">
      <div className="o-card__body">
        <Grafico
          titulo="Rendas por mês"
          subtitulo={subtitulo}
          legenda={[{ marca: "hachura", nome: "Previsto" }, { marca: "solido", nome: "Cobrado" }]}
          eixo="colunas"
          controlo={
            <Seletor
              rotulo="Que meses mostrar"
              opcoes={PERIODOS_DAS_RENDAS}
              escolhida={periodo}
              aoEscolher={setPeriodo}
            />
          }
          rodape={corrente >= 0 ? <Nota comoSpan>{fraseDoMes(rendas[corrente])}</Nota> : undefined}
        >
          <Colunas
            idioma="meta"
            itens={rendas.map((r) => ({ chave: r.mes, rotulo: rotuloDoMes(r.mes), meta: r.previsto, valor: r.cobrado }))}
            maximo={topoDaEscala(rendas.flatMap((r) => [r.previsto, r.cobrado]))}
            destaque={corrente >= 0 ? corrente : null}
            formato={euros}
            /* Doze colunas num telemóvel têm 26 px cada, e "Out" já lá não
               cabe ao lado de "Set": rotula-se de dois em dois, a acertar
               pelo mês corrente. */
            rotularDeEm={estreito && meses.length > 6 ? 2 : 1}
          />
        </Grafico>
      </div>
    </section>
  );
}

/* --- O que espera pela gestão ------------------------------------------------------ */

/** Quantas linhas se vêem antes do "Mostrar". Cinco cabem ao lado do gráfico
 *  no computador sem o cartão passar muito do gráfico, e no telemóvel cabem num
 *  ecrã. */
const LINHAS_A_VISTA = 5;

/** Os alertas legais (caderno `docs/cadernos/2026-10-28-alertas-legais.md`,
 *  decisão 5): a renovação por decidir, o contrato expirado sem decisão e as
 *  comunicações à AT, pelo prazo (`linhasDosAlertasLegais`), à cabeça do que há
 *  para fazer. Com as peças do "A completar", as mesmas cinco à vista e o mesmo
 *  "Mostrar", e cada linha a levar à ficha do contrato, onde o alerta tem as
 *  acções. Só quando há algum: um cartão vazio de alertas era ruído por cima da
 *  lista que importa. */
function AlertasLegais({ gestao }: { gestao: VistaDaGestao }) {
  const alertas = linhasDosAlertasLegais(gestao);
  if (alertas.length === 0) return null;
  return (
    <CartaoDoPainel
      classe="painel__alertas"
      titulo="Alertas legais"
      contagem={alertas.length}
      subtitulo="A renovação dos contratos e a comunicação à AT, pelo prazo"
      linhas={alertas}
      vazio=""
    />
  );
}

/** O que espera pela gestão, do mais urgente para o menos (`tarefasDoPainel`):
 *  cada linha diz o quê e onde, o estado com a palavra das listas, há quanto
 *  tempo ou quanto falta, e leva à ficha onde se resolve. No telemóvel vem logo
 *  a seguir aos números, antes do gráfico: é a pergunta que se faz primeiro. */
function ACompletar({ gestao, comPassos }: {
  gestao: VistaDaGestao;
  /** Com os primeiros passos à vista, o que é um deles não se repete aqui: a
   *  gestora, os dados legais das casas (o passo dos papéis leva a cada casa
   *  por completar, uma de cada vez) e os contratos em preparação (o passo do
   *  primeiro contrato leva a eles). */
  comPassos: boolean;
}) {
  const codigos = useCodigosDaGestao();
  const caixa = useConversasDaGestao();
  /* Os interessados não prendem a página: sem eles, as linhas deles não
     aparecem (caderno dos interessados, decisão 24). */
  const interessados = useInteressadosDaGestao();
  const tarefas = tarefasDoPainel(gestao, codigos, caixa ?? undefined, interessados ?? undefined)
    .filter((t) => !(comPassos && (t.chave === "gestora" || t.chave.startsWith("legais-") || t.chave.startsWith("rascunho-"))));
  /* Os contratos sem renovação passaram aos alertas legais: com algum à vista,
     o vazio daqui não diz que todos têm quem os renove. E sem contratos não diz
     nada das rendas nem dos contratos, que não existem. */
  const comAlertas = linhasDosAlertasLegais(gestao).length > 0;
  const semContratos = gestao.contratos.length === 0;
  return (
    <CartaoDoPainel
      classe="painel__tarefas"
      titulo="A completar"
      contagem={tarefas.length}
      subtitulo="O que espera pela gestão, do mais urgente para o menos"
      linhas={tarefas}
      vazio={semContratos
        ? "Nada à espera da gestão."
        : comAlertas
          ? "Fora os alertas legais, nada à espera da gestão. As rendas estão em dia e as casas têm os papéis em ordem."
          : "Nada à espera da gestão. As rendas estão em dia, os contratos têm quem os renove e as casas têm os papéis em ordem."}
    />
  );
}

/* --- O que se passou ----------------------------------------------------------- */

/** O que aconteceu nos últimos trinta dias, do mais recente para trás
 *  (`atividadeRecente`): rendas que entraram, ocorrências que chegaram,
 *  contratos que começaram ou acabaram, convites preenchidos, interessados que
 *  chegaram. */
function Atividade({ gestao }: { gestao: VistaDaGestao }) {
  const interessados = useInteressadosDaGestao();
  const atividade = atividadeRecente(gestao, interessados?.linhas);
  return (
    <CartaoDoPainel
      classe="painel__atividade"
      titulo="Atividade recente"
      subtitulo={`Os últimos ${DIAS_DA_ATIVIDADE} dias, do mais recente para trás`}
      linhas={atividade}
      vazio={gestao.contratos.length === 0
        ? "A atividade começa com o primeiro contrato: as rendas que entram, as ocorrências, os contratos que começam e acabam."
        : `Nada aconteceu nos últimos ${DIAS_DA_ATIVIDADE} dias.`}
    />
  );
}

/* --- Os primeiros passos ---------------------------------------------------------- */

/** Os primeiros passos de uma organização nova (`primeirosPassos`), no molde do
 *  "A completar": as linhas num painel branco, sem se elevarem, com a seta e o
 *  sublinhado a dizer que se carregam. Um passo feito leva o visto no azulejo e
 *  "Feito", e continua a levar ao sítio; o da primeira casa, por fazer, abre a
 *  "Nova casa" aqui mesmo.
 *
 *  Sem casas é o Painel inteiro, e leva a cena ao lado: por agora a das rendas
 *  (alguém a escrever à mesa), das quatro do Painel a que fala de começar, até
 *  haver a cena própria. No telemóvel não vai, como nos indicadores. */
function PrimeirosPassos({ passos, comCena = false, aoCriarCasa }: {
  passos: PrimeiroPasso[];
  comCena?: boolean;
  aoCriarCasa: () => void;
}) {
  const semCena = useMediaQuery(INDICADORES_SEM_CENA);
  const mostraCena = comCena && !semCena;
  const feitos = passos.filter((p) => p.feito).length;
  return (
    <section className={`o-card primeiros-passos o-enter o-enter--fade${mostraCena ? " primeiros-passos--com-cena" : ""}`}>
      <div className="o-card__body primeiros-passos__corpo">
        <div className="primeiros-passos__lista painel__cartao">
          <div className="grafico__titulos">
            <h2 className="grafico__titulo">Primeiros passos</h2>
            <p className="o-caption grafico__subtitulo">
              {`${feitos} de ${passos.length} feitos, até ao primeiro contrato`}
            </p>
          </div>
          <ul className="consumos__conta painel__lista o-stagger o-stagger--fade">
            {passos.map((p) => <LinhaDoPasso key={p.chave} passo={p} aoCriarCasa={aoCriarCasa} />)}
          </ul>
        </div>
        {mostraCena && <Fotografia src="/painel/rendas.webp" prioritaria classe="estado-vazio__cena comunidade__capa--foto" />}
      </div>
    </section>
  );
}

function LinhaDoPasso({ passo, aoCriarCasa }: { passo: PrimeiroPasso; aoCriarCasa: () => void }) {
  const conteudo = (
    <>
      <span className="residente__icone painel__icone" aria-hidden="true">
        <Icone nome={passo.feito ? "check" : passo.icone} tamanho={20} />
      </span>
      <span className="residente__texto">
        <span className="painel__titulo">{passo.titulo}</span>
        <span className="o-caption">{passo.apoio}</span>
      </span>
      {passo.etiqueta && (
        <span className="painel__direita">
          <span className={passo.etiqueta.classe}>{passo.etiqueta.nome}</span>
        </span>
      )}
      <Icone nome="chevronRight" tamanho={16} className="residente__seta" />
    </>
  );
  const classe = `residente__alvo residente__item painel__linha${passo.feito ? " primeiros-passos__feito" : ""}`;
  return (
    <li>
      {"novaCasa" in passo.destino ? (
        <button type="button" className={classe} onClick={aoCriarCasa}>{conteudo}</button>
      ) : (
        <Link className={classe} to={passo.destino.pagina}>{conteudo}</Link>
      )}
    </li>
  );
}

/* --- As peças ---------------------------------------------------------------- */

/** Um cartão do Painel com uma lista: o título e o subtítulo como os de um
 *  gráfico, e as linhas num painel branco, como as das fichas. É uma secção da
 *  página e não um item de lista, e por isso não se eleva; as linhas também
 *  não, que são linhas de um painel e não cartões — o que diz que se carregam
 *  é a seta e o sublinhado do título ao passar o rato. */
function CartaoDoPainel({ classe, titulo, contagem: quantas, subtitulo, linhas, vazio }: {
  classe: string;
  titulo: string;
  /** Quantas são, ao lado do título, quando o número diz alguma coisa por si. */
  contagem?: number;
  subtitulo: string;
  linhas: LinhaDoPainel[];
  vazio: string;
}) {
  const [todas, setTodas] = useState(false);
  const aVista = todas ? linhas : linhas.slice(0, LINHAS_A_VISTA);
  const escondidas = linhas.length - LINHAS_A_VISTA;

  return (
    <section className={`o-card ${classe}`}>
      <div className="o-card__body painel__cartao">
        <div className="grafico__titulos">
          <h2 className="grafico__titulo">
            {titulo}
            {quantas !== undefined && quantas > 0 && <span className="o-badge">{quantas}</span>}
          </h2>
          <p className="o-caption grafico__subtitulo">{subtitulo}</p>
        </div>
        {linhas.length === 0 ? (
          <p className="o-caption painel__vazio">{vazio}</p>
        ) : (
          <ul className="consumos__conta painel__lista">
            {aVista.map((l) => <LinhaDoPainelVista key={l.chave} linha={l} />)}
          </ul>
        )}
        {escondidas > 0 && (
          <button
            type="button"
            className="o-btn o-btn--ghost painel__mais"
            aria-expanded={todas}
            onClick={() => setTodas((t) => !t)}
          >
            {todas ? "Mostrar menos" : escondidas === 1 ? "Mostrar a restante" : `Mostrar as ${escondidas} restantes`}
            <Icone nome={todas ? "chevronUp" : "chevronDown"} tamanho={16} />
          </button>
        )}
      </div>
    </section>
  );
}

/** Uma linha, a ligação inteira: o azulejo do ícone, o quê e, por baixo, quem e
 *  onde; à direita o montante ou a etiqueta, e a legenda de valor por baixo
 *  dela. Uma ligação e não um botão, para se poder abrir noutro separador. */
function LinhaDoPainelVista({ linha }: { linha: LinhaDoPainel }) {
  return (
    <li>
      <Link className="residente__alvo residente__item painel__linha" to={linha.para}>
        <span className="residente__icone painel__icone" aria-hidden="true">
          <Icone nome={linha.icone} tamanho={20} />
        </span>
        <span className="residente__texto">
          <span className="painel__titulo">{linha.titulo}</span>
          <span className="o-caption">{linha.apoio}</span>
        </span>
        {(linha.valor || linha.etiqueta || linha.quando) && (
          <span className="painel__direita">
            {linha.valor && <span className="painel__valor">{linha.valor}</span>}
            {linha.etiqueta && <span className={linha.etiqueta.classe}>{linha.etiqueta.nome}</span>}
            {linha.quando && <span className="o-caption legenda-de-valor">{linha.quando}</span>}
          </span>
        )}
        <Icone nome="chevronRight" tamanho={16} className="residente__seta" />
      </Link>
    </li>
  );
}

/** Até onde os indicadores vão dois a dois sem cena: o corte do `painel.css`. */
const INDICADORES_SEM_CENA = "(max-width: 599px)";

/** Um indicador do topo, com a peça do residente e uma cena por trás.
 *
 *  A anatomia é a do cartão de Status do lado do inquilino: a etiqueta em
 *  sobrelinha, o número pela `.conta__valor` — 22 px, o tecto de todos os
 *  números da app, e algarismos tabulares. Estava escrito à mão, com o número a
 *  36 px.
 *
 *  A cena é uma ilustração do sistema Madeira & Índigo, uma por tema, com o
 *  assunto no terço da direita. Esbate-se para o vidro por máscara e não por
 *  uma camada de cor por cima: assim a atmosfera continua a passar e não há cor
 *  inventada. E esbate-se desfocada: o pormenor só ganha nitidez já dentro da
 *  cena, em vez de aparecer meio transparente por cima do vidro branco.
 *
 *  O azulejo do ícone fica, por cima da etiqueta, e é o do residente
 *  (`.residente__icone`): a cena dá o tema de longe e o ícone dá-o de perto, e
 *  os dois juntos dão ao cartão um ponto de partida à esquerda que equilibra a
 *  cena à direita.
 *
 *  Sem `para`, é uma secção e não um item de lista: não leva a lado nenhum, e
 *  por isso não se eleva ao passar o rato (regra 6 do CLAUDE.md). Com `para`,
 *  o cartão inteiro passa a ser a ligação para a página que o número resume, e
 *  ganha o gesto dos cartões das listas e só ele — `o-card--interactive`, que
 *  se eleva, traz a mão e cede ao toque —, sem seta nem mais nada que o
 *  distinga dos vizinhos: a cena, o ícone, a etiqueta e o número ficam como
 *  estavam. Uma ligação e não um botão, para se poder abrir noutro separador. */
function Indicador({ cena, icone, etiqueta, valor, denominador, para }: {
  cena: "casas" | "quartos" | "rendas" | "manutencao";
  icone: string; etiqueta: string; valor: string; denominador?: string;
  /** A página para onde o indicador leva, quando já há uma que diga o
   *  pormenor. */
  para?: string;
}) {
  const semCena = useMediaQuery(INDICADORES_SEM_CENA);
  const conteudo: ReactNode = (
    <>
      {/* A mesma cena duas vezes: desfocada por baixo, nítida por cima. A
          razão está no painel.css, ao lado da máscara. O browser pede o
          ficheiro uma vez só. No telemóvel não vai: o cartão é estreito de
          mais para ela (painel.css, no fim dos indicadores). */}
      {!semCena && (
        <>
          <img className="indicador__cena indicador__cena--desfocada" src={`/painel/${cena}.webp`} alt="" decoding="async" />
          <img className="indicador__cena indicador__cena--nitida" src={`/painel/${cena}.webp`} alt="" decoding="async" />
        </>
      )}
      <div className="o-card__body indicador__corpo">
        <span className="residente__icone indicador__icone" aria-hidden="true">
          <Icone nome={icone} tamanho={semCena ? 20 : 24} />
        </span>
        <h2 className="o-overline">{etiqueta}</h2>
        <p className="conta__valor indicador__valor">
          <strong>{valor}</strong>
          {denominador && <span className="indicador__de">/ {denominador}</span>}
        </p>
      </div>
    </>
  );
  /* A cor herdada e sem sublinhado vêm do `residente__alvo`, a classe dos
     cartões que são ligação: sem ela, a ligação punha o texto todo em acento
     e sublinhava-o ao passar o rato. */
  return para ? (
    <Link to={para} className="o-card o-card--interactive residente__alvo indicador">{conteudo}</Link>
  ) : (
    <section className="o-card indicador">{conteudo}</section>
  );
}
