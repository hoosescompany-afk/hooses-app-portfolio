import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { Icone } from "../lib/Icone";
import { Pessoa } from "../componentes/Pessoa";
import { Nota } from "../componentes/Nota";
import { inicioDoPapel, NOME_DO_PAPEL, useSessao } from "../auth/sessao";
import { usePerfisDeDemonstracao } from "../auth/perfis";
import type { PerfilDeDemonstracao } from "../auth/perfis";
import { destinosDoResidente } from "./navegacao";
import type { Destino } from "./navegacao";
import { novidadesDe, useResidente } from "../residente/dados";
import { useConversasDaGestao } from "../mensagens/conversas";
import { useInteressadosDaGestao } from "../gestao/interessadosDaGestao";
import { fichaDoInteressado } from "../gestao/interessados";
import { interessadosDoSino, legendaNoSino } from "../gestao/painel";
import { fichaDaConversa, haQuantoTempo, ondeDaConversa, quemDaConversa } from "../gestao/mensagens";
import type { Novidade } from "../residente/dados";
import { novidadesDosFechos } from "../reservas/fechos";
import { useFechos } from "../reservas/loja";
import { usePainelAncorado } from "./painelAncorado";
import { Arranque } from "../auth/Arranque";
import { useContratos } from "../contratos/loja";
import { atualizarTodas } from "../lib/lojaDaBase";
import { useAvisoDeMensagensNovas } from "../residente/conversa";
import { FolhaDeNovidade } from "../componentes/FolhaDeNovidade";
import { FichaDeOcorrencia } from "../componentes/FichaDeOcorrencia";
import { eliminar, locaisDaCasa, pedirCorreccao } from "../residente/ocorrencias";
import type { Ocorrencia } from "../dados/seed";
import { chegouAVigorar } from "../dados/seed";
import { data } from "../lib/formato";

/** A casca serve os dois papéis: muda a lista de destinos, não a mecânica.
 *  A navegação é gaveta no telemóvel, sem barra inferior, como manda o
 *  CLAUDE.md; trocar isso do lado do residente é mexer só aqui. */
export function Casca({ destinos, inicio, nome }: { destinos: Destino[]; inicio: string; /** O nome ao lado do logótipo, fora da app (o Hoob). */ nome?: string }) {
  const [menuAberto, setMenuAberto] = useState(false);

  const [aPesquisar, setAPesquisar] = useState(false);
  const [procura, setProcura] = useState("");
  const campo = useRef<HTMLInputElement>(null);
  const lupa = useRef<HTMLButtonElement>(null);
  const primeiroDesenho = useRef(true);

  /* O foco segue a pesquisa: entra no campo quando abre e volta à lupa quando
     fecha. Sem isto, quem anda de teclado abria um campo que não recebia o que
     escrevia, e fechava-o para lado nenhum.
     Aqui e não dentro do `fecharPesquisa` porque a lupa só volta a existir
     depois do novo desenho: enquanto a pesquisa está aberta as ações ficam em
     `visibility: hidden`, e focar o que está escondido não faz nada. */
  useEffect(() => {
    if (primeiroDesenho.current) { primeiroDesenho.current = false; return; }
    if (aPesquisar) campo.current?.focus();
    else lupa.current?.focus();
  }, [aPesquisar]);

  function fecharPesquisa() {
    setAPesquisar(false);
    setProcura("");
  }

  /* Limpar não é sair: quem apaga o que escreveu quer escrever outra coisa, e
     o foco fica onde estava a escrever. */
  function limparPesquisa() {
    setProcura("");
    campo.current?.focus();
  }

  return (
    <div className="app">
      <header className={`topo${aPesquisar ? " is-a-pesquisar" : ""}`}>
        <button
          type="button"
          className="o-btn o-btn--icon o-btn--ghost o-pressable"
          aria-label="Abrir menu"
          aria-expanded={menuAberto}
          onClick={() => setMenuAberto(true)}
        >
          <Icone nome="menu" tamanho={24} />
        </button>
        {/* `end` porque sem ele o logo casa por prefixo e põe `aria-current="page"`
            em todas as páginas do papel: quem ouve o ecrã ouvia que a marca era
            a página onde está, estivesse onde estivesse. */}
        <NavLink end to={inicio} className="topo__logo o-pressable" aria-label={`${nome ?? "Hooses"}, início`}>
          <img src="/marca/logotipo-indigo.svg" alt="Hooses" />
          {nome && <span className="o-badge o-badge--accent topo__nome">{nome}</span>}
        </NavLink>
        <div className="topo__acoes">
          {/* A procura e o sino são da gestão das casas: no Hoob, a lista tem a sua pesquisa. */}
          {!nome && (<>
          <button
            type="button"
            ref={lupa}
            className="o-btn o-btn--icon o-btn--ghost o-pressable"
            aria-label="Pesquisar"
            aria-expanded={aPesquisar}
            onClick={() => setAPesquisar(true)}
          >
            <Icone nome="search" />
          </button>
          <Notificacoes />
          </>)}
          <MenuDoUtilizador />
        </div>

        {/* O campo da biblioteca, com a lupa à cabeça e o fecho na cauda. Abre
            por cima da barra e a partir da direita, que é de onde a lupa está.
            Fechado fica em display none, fora do foco e do leitor de ecrã. */}
        <div
          className={"topo__pesquisa o-input-group o-input-group--lead "
            + (procura ? "o-input-group--trail2" : "o-input-group--trail")}
        >
          <span className="o-input-group__lead">
            <Icone nome="search" tamanho={16} />
          </span>
          <input
            ref={campo}
            className="o-input"
            type="search"
            placeholder="Procurar"
            aria-label="Procurar"
            value={procura}
            onChange={(evento) => setProcura(evento.target.value)}
            onKeyDown={(evento) => { if (evento.key === "Escape") fecharPesquisa(); }}
          />
          {/* Dois gestos diferentes, e por isso dois botões. O lixo só aparece
              quando há o que deitar fora; o X está sempre, e é o mais à direita
              de propósito — se fosse ele a aparecer e a desaparecer, o alvo de
              fechar mudava de sítio debaixo do dedo. */}
          <span className="o-input-group__trail">
            {procura && (
              <button
                type="button"
                className="o-btn o-btn--icon o-btn--ghost o-pressable topo__limpar"
                aria-label="Limpar a pesquisa"
                onClick={limparPesquisa}
              >
                <Icone nome="trash" tamanho={16} />
              </button>
            )}
            <button
              type="button"
              className="o-btn o-btn--icon o-btn--ghost o-pressable"
              aria-label="Fechar pesquisa"
              onClick={fecharPesquisa}
            >
              <Icone nome="close" tamanho={16} />
            </button>
          </span>
        </div>
      </header>

      {/* Sempre montada: é o que permite animar a saída. Fechada fica em
          `display: none`, por isso não apanha foco nem leitor de ecrã. */}
      <Gaveta
        aberta={menuAberto}
        destinos={destinos}
        inicio={inicio}
        fechar={() => setMenuAberto(false)}
      />

      <main className="conteudo">
        <Outlet />
      </main>
    </div>
  );
}

/** A casca do lado do residente, com o menu cortado pelo que a casa dele tem.
 *
 *  O corte não se escreve em cada página nem na lista de rotas: sai de
 *  `destinosDoResidente`, com o que a camada do residente já sabe — os espaços
 *  comuns e a provisão de consumos. As rotas ficam todas; quem chegar a uma
 *  página cortada pelo endereço encontra o estado vazio dela.
 *
 *  **Sem contrato não há casa**: quem criou a conta no fim do convite, antes
 *  de o contrato estar assinado, entra e lê que ele está a caminho, no ecrã de
 *  arranque, em vez de uma app vazia. Quando o gestor o marcar como assinado, a
 *  casa aparece sozinha: o contrato chega pelo Realtime, e com ele lêem-se outra
 *  vez todas as lojas, porque a casa e os quartos não mudaram — mudou o que a
 *  pessoa pode ver deles (`atualizarTodas`).
 *
 *  **Um contrato que não chegou a começar não está "a caminho"**: revogado
 *  antes do início, a base continua a dar a casa a quem o assinou, e o Início e
 *  as Rendas dizem-no, com a caução. Se mesmo assim a casa não chegar, com só
 *  contratos assim, o ecrã diz que o contrato acabou antes de começar, e não
 *  que espera pela assinatura. */
export function CascaDoResidente() {
  const r = useResidente();
  const { utilizador, sair } = useSessao();
  const { contratos } = useContratos();
  const aEspera = !r && utilizador?.papel === "inquilino";
  /* As mensagens que chegam avisam pelo sistema, com a app aberta. */
  const paraAvisar = useMemo(
    () => (r ? { conversa: r.conversa, diretas: r.diretas, eu: r.inquilino.id } : null),
    [r],
  );
  useAvisoDeMensagensNovas(paraAvisar);
  /* Só quando chega um contrato que não estava: uma releitura que não abrisse a
     casa voltava a pedir outra, sem fim. */
  const idsDosContratos = contratos.map((c) => c.id).sort().join(" ");
  const lidos = useRef("");
  useEffect(() => {
    if (!aEspera || !idsDosContratos || idsDosContratos === lidos.current) return;
    lidos.current = idsDosContratos;
    void atualizarTodas();
  }, [aEspera, idsDosContratos]);
  if (aEspera && contratos.length > 0 && contratos.every((c) => !chegouAVigorar(c))) {
    return (
      <Arranque
        titulo="O seu contrato não chegou a começar"
        subtitulo={"A gestão registou o fim do contrato antes do início. Para saber da caução, se a pagou, fale com a "
          + "gestão."}
        rodape={<button type="button" className="o-btn o-btn--ghost" onClick={sair}>Sair</button>}
      >
        {null}
      </Arranque>
    );
  }
  if (aEspera) {
    return (
      <Arranque
        titulo="O seu contrato está a caminho"
        subtitulo={"A sua conta está criada. Quando o contrato estiver assinado por todos e a gestão o registar, "
          + "a sua casa aparece aqui, com as rendas, os documentos e o dia a dia da casa."}
        rodape={<button type="button" className="o-btn o-btn--ghost" onClick={sair}>Sair</button>}
      >
        {/* As etapas do convite (o contrato gerado, enviado, assinado) não se
            mostram aqui: antes de assinado, a base não dá o rascunho a quem o
            vai assinar. Diz-se o que a pessoa tem de fazer, que é nada. */}
        <Nota>
          Não tem de fazer mais nada aqui. Quando a gestão registar o contrato assinado por todos, a sua casa aparece
          sozinha.
        </Nota>
      </Arranque>
    );
  }
  return <Casca destinos={destinosDoResidente(r)} inicio="/residente" />;
}

/** A gaveta, em todos os tamanhos.
 *
 *  Entra da esquerda com a curva de gaveta a 420 ms e sai a 140 ms com
 *  ease-out: a saída é sempre mais rápida, porque quem fecha já decidiu. Os
 *  destinos entram em cascata de 45 ms, que é decorativo e nunca bloqueia o
 *  clique. Nada disto é keyframe — transições podem ser interrompidas a meio e
 *  redirecionadas, e uma gaveta é coisa que se abre e fecha depressa. */
function Gaveta({ aberta, destinos, inicio, fechar }: {
  aberta: boolean; destinos: Destino[]; inicio: string; fechar: () => void;
}) {
  const painel = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!aberta) return;

    function aoEscape(evento: KeyboardEvent) {
      if (evento.key === "Escape") fechar();
    }
    document.addEventListener("keydown", aoEscape);

    /* O foco entra na gaveta para quem navega por teclado não ficar a percorrer
       a página por baixo. */
    painel.current?.querySelector<HTMLElement>("a, button")?.focus();

    /* Travar a página por trás: uma gaveta aberta sobre conteúdo que ainda
       rola é das coisas que se nota sem se saber porquê. */
    const rolamentoAnterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", aoEscape);
      document.body.style.overflow = rolamentoAnterior;
    };
  }, [aberta, fechar]);

  return (
    <div className={`gaveta${aberta ? " is-open" : ""}`}>
      <button
        type="button"
        className="gaveta__veu"
        aria-label="Fechar menu"
        tabIndex={aberta ? 0 : -1}
        onClick={fechar}
      />
      <aside className="gaveta__painel" ref={painel} aria-label="Navegação" aria-hidden={!aberta}>
        <div className="gaveta__topo">
          <img className="gaveta__logo" src="/marca/logotipo-indigo.svg" alt="Hooses" />
          <button
            type="button"
            className="o-btn o-btn--icon o-btn--ghost o-pressable"
            aria-label="Fechar menu"
            onClick={fechar}
          >
            <Icone nome="close" tamanho={20} />
          </button>
        </div>
        <nav className="gaveta__destinos">
          {destinos.map((d) => (
            <NavLink
              key={d.para}
              to={d.para}
              end={d.para === inicio}
              className="gaveta__item"
              onClick={fechar}
            >
              <Icone nome={d.icone} />
              {d.nome}
            </NavLink>
          ))}
        </nav>
        <RodapeDaGaveta />
      </aside>
    </div>
  );
}

/** O sino e o que ele tem para dizer: o da gestão ou o do residente, pelo papel
 *  de quem vê (no "Ver a app como", o do residente).
 *
 *  O número é o rótulo da cor — a regra da casa — e a bolha vai `aria-hidden`
 *  porque quem ouve já o recebeu no rótulo do botão; duas vezes seria ruído.
 *
 *  Cada linha é um caminho: uma notificação que não leva a lado nenhum é só um
 *  aviso de que se perdeu alguma coisa. */
function Notificacoes() {
  const { utilizador } = useSessao();
  return utilizador?.papel === "inquilino" ? <NotificacoesDoResidente /> : <NotificacoesDaGestao />;
}

/** O sino da gestão: as conversas por responder, todas (caderno da caixa de
 *  entrada, secção 3), e os interessados novos das últimas 48 horas que ainda
 *  estão em Novo (caderno dos interessados, decisão 24), com o desenho do sino
 *  do residente. Cada linha abre a sua
 *  conversa. Uma linha só sai quando a conversa é respondida ou tratada, e não
 *  quando se abre o sino, porque a app não guarda o que se viu. As outras
 *  novidades da gestão (as ocorrências que chegam, os convites preenchidos)
 *  ficam para a obra delas. Até 27 de outubro de 2026 a gestão via o sino do
 *  residente, sempre vazio. */
function NotificacoesDaGestao() {
  const { aberto, setAberto, ancora, botao, painel } = usePainelAncorado();
  const navegar = useNavigate();
  const caixa = useConversasDaGestao();
  const porResponder = caixa ? caixa.conversas.filter((c) => c.estado === "porResponder") : [];
  /* E os interessados novos das últimas 48 horas (caderno dos interessados,
     decisão 24), cada um a abrir a sua ficha. Sem a loja deles, não há linha. */
  const dosInteressados = useInteressadosDaGestao();
  const novos = dosInteressados ? interessadosDoSino(dosInteressados.linhas, dosInteressados.agora) : [];
  const total = porResponder.length + novos.length;
  const rotulo = [
    porResponder.length > 0 ? `${porResponder.length} por responder` : null,
    novos.length > 0 ? `${novos.length} ${novos.length === 1 ? "interessado novo" : "interessados novos"}` : null,
  ].filter(Boolean).join(", ");

  return (
    <>
      <button
        ref={botao}
        type="button"
        className="o-btn o-btn--icon o-btn--ghost o-pressable"
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-label={total > 0 ? `Notificações, ${rotulo}` : "Notificações"}
        onClick={() => setAberto((v) => !v)}
      >
        <Icone nome="bell" />
        {total > 0 && (
          <span className="topo__sinal" aria-hidden="true">
            {total > 9 ? "9+" : total}
          </span>
        )}
      </button>

      {createPortal(
        <div
          ref={painel}
          className={`o-dropdown conta-ancora${aberto ? " is-open" : ""}`}
          style={{ top: ancora.topo, right: ancora.direita }}
        >
          <div className="o-menu o-menu--right sino__menu" role="menu">
            <div className="o-menu__label">Por responder</div>
            {porResponder.length === 0 || !caixa ? (
              <p className="o-caption sino__vazio">Nenhuma conversa à espera da gestão.</p>
            ) : (
              porResponder.map((c) => (
                <button
                  key={c.chave}
                  type="button"
                  className="o-menu__item"
                  role="menuitem"
                  onClick={() => { setAberto(false); navegar(fichaDaConversa(c.chave)); }}
                >
                  <span className="painel__azulejo">
                    <Icone nome="chat" tamanho={20} />
                  </span>
                  <span className="conta__perfil">
                    <span className="o-truncate">{quemDaConversa(c)}</span>
                    <span className="o-caption">{ondeDaConversa(c)} · {haQuantoTempo(c.esperaDesde!, caixa.agora)}</span>
                  </span>
                </button>
              ))
            )}
            {dosInteressados && novos.length > 0 && (
              <>
                <div className="o-menu__label">Interessados novos</div>
                {novos.map((l) => (
                  <button
                    key={l.interessado.id}
                    type="button"
                    className="o-menu__item"
                    role="menuitem"
                    onClick={() => { setAberto(false); navegar(fichaDoInteressado(l.interessado.id)); }}
                  >
                    <span className="painel__azulejo">
                      <Icone nome="userPlus" tamanho={20} />
                    </span>
                    <span className="conta__perfil">
                      <span className="o-truncate">{l.interessado.nome}</span>
                      <span className="o-caption">{legendaNoSino(l, dosInteressados.agora)}</span>
                    </span>
                  </button>
                ))}
              </>
            )}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

function NotificacoesDoResidente() {
  const { aberto, setAberto, ancora, botao, painel } = usePainelAncorado();
  const navegar = useNavigate();
  const r = useResidente();
  const { fechos, canceladas } = useFechos();
  const [aLer, setALer] = useState<Novidade | null>(null);
  const [aVer, setAVer] = useState<string | null>(null);

  /* As ocorrências do residente, da base: a ficha que o sino abre é a mesma
     que a página abre. Guarda-se o número e não a cópia, para a ficha ler a
     versão de agora. */
  const minhas = r ? r.ocorrencias : [];
  const locais = r ? locaisDaCasa(r.unidade, r.espacosEEquipamentos) : [];
  const aberta = minhas.find((o) => o.id === aVer) ?? null;

  /* As respostas contam-se das ocorrências da base, por onde chega a resposta
     que a gestão dá na Manutenção (`mudarPelaGestao`). Uma ocorrência eliminada
     leva a notificação com ela: deixá-la era oferecer um caminho para uma ficha
     que já não existe. */
  const novidades = [
    ...novidadesDe(r)
      .filter((n) => !n.ocorrenciaId || minhas.some((o) => o.id === n.ocorrenciaId)),
    /* E os fechos da gestão nos espaços da casa: a reserva que um cancelou, e o
       que fecha. Das reservas que se marcam, porque são as que um fecho toca. */
    ...(r ? novidadesDosFechos(fechos, canceladas, r.inquilino.id, r.zonas) : []),
  ].sort((a, b) => b.quando.localeCompare(a.quando));

  /* O painel fecha-se quando a folha abre: um pop-up por cima de um menu
     aberto deixa dois níveis abertos e dois sítios por onde sair.

     Uma resposta abre a ocorrência, e não um resumo dela com um botão para a
     ir buscar: o que se veio ver está na ficha — o que se escreveu, o estado,
     as fotografias — e um pop-up que só serve para levar a outro é um degrau
     a mais no caminho. */
  function abrir(n: Novidade) {
    setAberto(false);
    if (n.ocorrenciaId) setAVer(n.ocorrenciaId);
    else setALer(n);
  }

  /* Corrigir sai daqui para a página: o formulário vive lá, e tê-lo também na
     barra eram dois sítios a escrever a mesma ocorrência. Eliminar fica, que
     é uma chamada à mesma loja. */
  function corrigir(o: Ocorrencia) {
    setAVer(null);
    pedirCorreccao(o.id);
    navegar("/residente/ocorrencias");
  }

  async function apagar(o: Ocorrencia): Promise<string | null> {
    const feito = await eliminar(o);
    if (!feito.ok) return feito.razao;
    setAVer(null);
    return null;
  }

  return (
    <>
      <button
        ref={botao}
        type="button"
        className="o-btn o-btn--icon o-btn--ghost o-pressable"
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-label={
          novidades.length > 0
            ? `Notificações, ${novidades.length} recentes`
            : "Notificações"
        }
        onClick={() => setAberto((v) => !v)}
      >
        <Icone nome="bell" />
        {novidades.length > 0 && (
          <span className="topo__sinal" aria-hidden="true">
            {novidades.length > 9 ? "9+" : novidades.length}
          </span>
        )}
      </button>

      {createPortal(
        <div
          ref={painel}
          className={`o-dropdown conta-ancora${aberto ? " is-open" : ""}`}
          style={{ top: ancora.topo, right: ancora.direita }}
        >
          <div className="o-menu o-menu--right sino__menu" role="menu">
            <div className="o-menu__label">Nos últimos sete dias</div>
            {novidades.length === 0 ? (
              /* Um painel vazio tem de dizer que está vazio: senão quem o abre
                 fica sem saber se não há nada ou se a app se enganou. */
              <p className="o-caption sino__vazio">Não há nada de novo.</p>
            ) : (
              novidades.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  className="o-menu__item"
                  role="menuitem"
                  onClick={() => abrir(n)}
                >
                  <span className="painel__azulejo">
                    <Icone nome={n.icone} tamanho={20} />
                  </span>
                  <span className="conta__perfil">
                    <span className="o-truncate">{n.titulo}</span>
                    <span className="o-caption">{n.detalhe} · {data(n.quando)}</span>
                  </span>
                </button>
              ))
            )}
          </div>
        </div>,
        document.body,
      )}

      <FolhaDeNovidade
        novidade={aLer}
        aoFechar={() => setALer(null)}
        aoIr={(para) => { setALer(null); navegar(para); }}
      />
      <FichaDeOcorrencia
        ocorrencia={aberta}
        locais={locais}
        aoFechar={() => setAVer(null)}
        aoEditar={corrigir}
        aoEliminar={apagar}
      />
    </>
  );
}

/** Avatar no canto da barra, com o perfil e a saída.
 *
 *  O painel sai para o fim do documento, por portal. Dentro da barra não
 *  podia ficar: a barra já tem `backdrop-filter`, e um desfoque aninhado só
 *  amostra o que está dentro dela, pelo que o menu perdia o vidro e deixava
 *  ler o conteúdo por baixo. */
function MenuDoUtilizador() {
  const {
    utilizador, utilizadorDaConta, sair, simular, podeVerComo, organizacoes, mudarDeOrganizacao,
  } = useSessao();
  const navegar = useNavigate();
  const { aberto, setAberto, ancora, botao, painel } = usePainelAncorado();
  /* Contados com a contratação como está: quem assina pelo percurso entra
     logo na casa dele, sem recarregar. */
  const { perfis, casas: casasDosPerfis } = usePerfisDeDemonstracao();
  const [casaAberta, setCasaAberta] = useState<string | null>(null);
  const [sentido, setSentido] = useState<"frente" | "tras">("frente");

  if (!utilizador || !utilizadorDaConta) return null;

  /* A própria conta, à cabeça do "Ver a app como": é por ela que se volta. */
  const perfilDaConta: PerfilDeDemonstracao = {
    id: utilizadorDaConta.id,
    nome: utilizadorDaConta.nome,
    papel: utilizadorDaConta.papel,
    /* Todas, e não um número: "As três casas" ficou a mentir no dia em que
       entrou a quarta. */
    nota: "Todas as casas",
    utilizador: utilizadorDaConta,
  };

  /* Trocar de pele não é mudar de assunto: quem está a ver as ocorrências de um
     inquilino e passa para outro quer ver as ocorrências desse, e não o início
     dele. A página fica, os dados é que mudam — e o que estiver aberto por cima
     de alguma coisa que era do anterior fecha-se sozinho, porque deixa de
     existir na lista.
     Só se muda de sítio quando muda o papel: as rotas do gestor não existem do
     lado do residente nem o contrário, e ficar parado dava uma página em
     branco. */
  function escolherPerfil(perfil: PerfilDeDemonstracao, atual: boolean) {
    setAberto(false);
    if (atual) return;
    const papelAnterior = utilizador?.papel;
    const novo = simular(perfil.id);
    if (novo && novo.papel !== papelAnterior) {
      navegar(inicioDoPapel(novo.papel), { replace: true });
    }
  }

  /** A mesma linha nos dois níveis; só muda o que vai escrito por baixo do
   *  nome — dentro de uma casa, dizê-la outra vez era dizer o óbvio. */
  function itemDePerfil(perfil: PerfilDeDemonstracao, nota: string) {
    const atual = perfil.utilizador.id === utilizador?.id;
    return (
      <button
        key={perfil.id}
        type="button"
        className="o-menu__item"
        role="menuitemradio"
        aria-checked={atual}
        onClick={() => escolherPerfil(perfil, atual)}
      >
        <span className="painel__azulejo">
          <Icone nome={perfil.papel === "inquilino" ? "bed" : "key"} tamanho={20} />
        </span>
        <span className="conta__perfil">
          <span>{perfil.nome}</span>
          <span className="o-caption">{nota}</span>
        </span>
      </button>
    );
  }

  return (
    <>
      <button
        ref={botao}
        type="button"
        className="topo__conta o-pressable"
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-label={`Conta de ${utilizador.nome}`}
        onClick={() => {
          if (aberto) { setAberto(false); return; }
          /* Abre na casa de quem está a ver: quem troca de residente troca quase
             sempre por um vizinho, e a casa dele é o sítio onde isso se faz.
             Quem gere não tem casa, e abre na lista delas. */
          const meu = perfis.find((p) => p.utilizador.id === utilizador.id);
          setCasaAberta(meu?.casaId ?? null);
          setSentido("frente");
          setAberto(true);
        }}
      >
        <Pessoa fotografia={utilizador.fotografia} tamanho={38} />
      </button>

      {createPortal(
        <div
          ref={painel}
          className={`o-dropdown conta-ancora${aberto ? " is-open" : ""}`}
          style={{ top: ancora.topo, right: ancora.direita }}
        >
          <div className="o-menu o-menu--right" role="menu">
            <div className="conta">
              <span className="conta__nome">{utilizador.nome}</span>
              <span className="o-caption o-truncate">{utilizador.email}</span>
              <span className="o-badge o-badge--accent">{NOME_DO_PAPEL[utilizador.papel]}</span>
              {utilizador.organizacao && <span className="o-caption o-truncate">{utilizador.organizacao}</span>}
            </div>
            <div className="o-menu__sep" />
            <button type="button" className="o-menu__item" role="menuitem">
              <Icone nome="user" />
              Perfil
            </button>
            {/* As Definições são da organização, e por isso só da gestão: o
                residente não tem a página, e um item que não leva a lado
                nenhum é pior do que não o ter. */}
            {utilizador.papel !== "inquilino" && (
              <button
                type="button"
                className="o-menu__item"
                role="menuitem"
                onClick={() => {
                  setAberto(false);
                  navegar("/definicoes");
                }}
              >
                <Icone nome="settings" />
                Definições
              </button>
            )}
            {/* O backoffice da Hooses, só para a administração. */}
            {utilizadorDaConta.papel === "superadmin" && (
              <button type="button" className="o-menu__item" role="menuitem" onClick={() => { setAberto(false); navegar("/hoob"); }}>
                <Icone nome="grid" />
                Hoob
              </button>
            )}
            {/* Quem pertence a mais do que uma — a sua e a de demonstração, ou o
                super admin, que as vê todas — escolhe aqui em qual está. */}
            {organizacoes.length > 1 && (
              <>
                <div className="o-menu__sep" />
                <div className="o-menu__label">Organização</div>
                {organizacoes.map((o) => {
                  const atual = o.id === utilizadorDaConta.organizacaoId;
                  return (
                    <button
                      key={o.id}
                      type="button"
                      className="o-menu__item"
                      role="menuitemradio"
                      aria-checked={atual}
                      onClick={() => {
                        setAberto(false);
                        if (atual) return;
                        const papelAnterior = utilizador?.papel;
                        mudarDeOrganizacao(o.id);
                        if (papelAnterior === "inquilino") navegar("/", { replace: true });
                      }}
                    >
                      <span className="painel__azulejo">
                        <Icone nome="building" tamanho={20} />
                      </span>
                      <span className="conta__perfil">
                        <span>{o.nome}</span>
                        <span className="o-caption">
                          {o.demonstracao ? "Demonstração" : o.papel ? NOME_DO_PAPEL[o.papel] : "Sem papel"}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </>
            )}
            {podeVerComo && (
              <>
                <div className="o-menu__sep" />
                <div className="o-menu__label">Ver a app como</div>
                {/* Dois níveis: as casas, e os residentes de uma delas. A chave muda
                    com o nível, o bloco é remontado, e é isso que dá a entrada sem uma
                    linha de JavaScript. O `role="none"` deixa os itens a falar
                    directamente com o menu, apesar da caixa que os embrulha. */}
                <div key={casaAberta ?? "casas"} className="conta__nivel" data-sentido={sentido} role="none">
                  {casaAberta === null ? (
                    <>
                      {itemDePerfil(perfilDaConta, perfilDaConta.nota)}
                      {casasDosPerfis.map((casa) => (
                        <button
                          key={casa.id}
                          type="button"
                          className="o-menu__item"
                          role="menuitem"
                          onClick={() => { setSentido("frente"); setCasaAberta(casa.id); }}
                        >
                          <span className="painel__azulejo">
                            <Icone nome="building" tamanho={20} />
                          </span>
                          <span className="conta__perfil">
                            <span>{casa.nome}</span>
                            <span className="o-caption">
                              {casa.residentes.length === 1
                                ? "1 residente"
                                : `${casa.residentes.length} residentes`}
                            </span>
                          </span>
                          <Icone nome="chevronRight" className="conta__seta" />
                        </button>
                      ))}
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="o-menu__item conta__voltar"
                        role="menuitem"
                        onClick={() => { setSentido("tras"); setCasaAberta(null); }}
                      >
                        <Icone nome="arrowLeft" />
                        {casasDosPerfis.find((c) => c.id === casaAberta)?.nome ?? "Casas"}
                      </button>
                      {(casasDosPerfis.find((c) => c.id === casaAberta)?.residentes ?? [])
                        .map((perfil) => itemDePerfil(perfil, perfil.unidade ?? perfil.nota))}
                    </>
                  )}
                </div>
              </>
            )}
            <div className="o-menu__sep" />
            <button type="button" className="o-menu__item o-menu__item--danger" role="menuitem" onClick={sair}>
              <Icone nome="logOut" />
              Sair da app
            </button>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

/** No telemóvel a conta vive no fundo da gaveta: não há canto onde a pôr. */
function RodapeDaGaveta() {
  const { utilizador, sair } = useSessao();
  if (!utilizador) return null;

  return (
    <div className="gaveta__rodape">
      <div className="conta">
        <span className="conta__nome">{utilizador.nome}</span>
        <span className="o-caption o-truncate">{utilizador.email}</span>
      </div>
      <button type="button" className="o-btn o-btn--secondary o-btn--block" onClick={sair}>
        <Icone nome="logOut" />
        Sair da app
      </button>
    </div>
  );
}
