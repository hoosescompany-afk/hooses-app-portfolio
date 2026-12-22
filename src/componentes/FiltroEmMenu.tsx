import { createContext, useContext, useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Icone } from "../lib/Icone";
import { semAcentos } from "../gestao/filtros";

/** Uma opção de um filtro, com quantos resultados dá. */
export type OpcaoDeFiltro = { id: string; nome: string; conta: number };

/** As opções de um filtro, em caixas de escolha, cada uma com a contagem do
 *  que daria.
 *
 *  **Sempre caixas, e todas iguais.** Esteve o estado em rádios redondos ao lado
 *  das casas em caixas quadradas, e eram dois desenhos para o mesmo gesto — e o
 *  rádio não deixava ver dois estados juntos, como os reservados e os
 *  disponíveis, que são o que está por ocupar. Decisão do Bruno a 6 de outubro
 *  de 2026: toda a lista de escolha deste género é de caixas, com a mesma
 *  linha "Todas" ou "Todos" à cabeça.
 *
 *  **A contagem é o que evita o beco sem saída.** Sem ela, escolhia-se o
 *  Lavradio e depois "Reservados" e caía-se num "0 de 14 quartos" sem saber
 *  porquê. Com ela, a opção que daria zero aparece apagada antes de se lhe
 *  tocar — continua a poder escolher-se, que esconder opções faz parecer que
 *  deixaram de existir, mas já não engana ninguém.
 *
 *  É a mesma lista no menu do computador e na folha do telemóvel: o que muda
 *  entre os dois é onde ela vive, e não o que lá está.
 *
 *  Caixas nativas, dentro de um `fieldset`: o teclado e o leitor de ecrã já
 *  sabem tudo o que há a saber sobre elas — Tab entre caixas, espaço para
 *  marcar. */
export function ListaDeOpcoes({ rotulo, opcoes, escolhidas, aoMudar, procuravel, unidade, todas }: {
  rotulo: string;
  opcoes: OpcaoDeFiltro[];
  escolhidas: string[];
  aoMudar: (escolhidas: string[]) => void;
  /** Mostra um campo para procurar na lista. Faz falta a partir de meia dúzia
   *  de opções, e é por isso que é a página que decide. */
  procuravel?: boolean;
  /** O que a contagem conta, para quem ouve: "3 quartos". */
  unidade: [singular: string, plural: string];
  /** A linha "Todas" ou "Todos" à cabeça, com o total. Marcada quando não há
   *  escolha nenhuma — que é o estado sem filtro —, a meio quando há algumas,
   *  e carregar nela volta a mostrar tudo.
   *
   *  `deixaDeFora` é para quando o estado sem filtro não é tudo: nos
   *  Inquilinos, a linha de cima é "Atuais" e não inclui quem saiu. Aí marcar
   *  todas as outras é o mesmo que a linha de cima, e marcar também as de fora
   *  é mesmo tudo — e não volta a ser "Atuais". */
  todas?: { nome: string; conta: number; deixaDeFora?: string[] };
}) {
  const [procura, setProcura] = useState("");
  const visiveis = procuravel && procura.trim()
    ? opcoes.filter((o) => semAcentos(o.nome).includes(semAcentos(procura.trim())))
    : opcoes;

  function alternar(id: string) {
    const proximas = escolhidas.includes(id) ? escolhidas.filter((x) => x !== id) : [...escolhidas, id];
    /* Marcar uma a uma até estarem todas é o mesmo que "Todas", e volta a sê-lo:
       um filtro que deixa passar tudo ficava no botão e no endereço a dizer que
       filtra, e a etiqueta de cada casa por baixo era ruído. */
    const semFiltro = opcoes.map((o) => o.id).filter((id) => !todas?.deixaDeFora?.includes(id));
    if (todas && proximas.length === semFiltro.length && semFiltro.every((id) => proximas.includes(id))) {
      aoMudar([]);
      return;
    }
    /* Pela ordem das opções, e não pela ordem em que se marcaram: é a ordem por
       que as etiquetas aparecem por baixo, e a do endereço. */
    aoMudar(opcoes.map((o) => o.id).filter((x) => proximas.includes(x)));
  }

  const parcial = escolhidas.length > 0;

  return (
    <fieldset className="filtro__lista">
      <legend className="o-sr-only">{rotulo}</legend>
      {procuravel && (
        <div className="o-input-group o-input-group--lead filtro__procura">
          <span className="o-input-group__lead"><Icone nome="search" tamanho={16} /></span>
          <input
            className="o-input"
            type="search"
            placeholder={`Procurar ${rotulo.toLowerCase()}`}
            aria-label={`Procurar ${rotulo.toLowerCase()}`}
            autoComplete="off"
            value={procura}
            onChange={(evento) => setProcura(evento.target.value)}
          />
        </div>
      )}
      <div className="filtro__opcoes">
        {todas && !procura.trim() && (
          <label className="o-choice filtro__opcao filtro__opcao--todas">
            <input
              type="checkbox"
              checked={!parcial}
              /* A meio quando há algumas escolhidas: diz que nem todas estão,
                 sem dizer que nenhuma está. */
              ref={(el) => { if (el) el.indeterminate = parcial; }}
              onChange={() => { if (parcial) aoMudar([]); }}
            />
            <span className="o-choice__box" aria-hidden="true" />
            <span className="filtro__nome">{todas.nome}</span>
            <span className="filtro__conta">
              <span className="o-sr-only">, </span>
              {todas.conta}
              <span className="o-sr-only"> {todas.conta === 1 ? unidade[0] : unidade[1]}</span>
            </span>
          </label>
        )}
        {visiveis.map((o) => {
          const sim = escolhidas.includes(o.id);
          return (
            <label
              key={o.id}
              className="o-choice filtro__opcao"
              data-vazia={o.conta === 0 && !sim ? "" : undefined}
            >
              <input type="checkbox" checked={sim} onChange={() => alternar(o.id)} />
              <span className="o-choice__box" aria-hidden="true" />
              <span className="filtro__nome">{o.nome}</span>
              <span className="filtro__conta">
                <span className="o-sr-only">, </span>
                {o.conta}
                <span className="o-sr-only"> {o.conta === 1 ? unidade[0] : unidade[1]}</span>
              </span>
            </label>
          );
        })}
        {visiveis.length === 0 && <p className="o-caption filtro__nada">Nada com esse nome.</p>}
      </div>
    </fieldset>
  );
}

/** Uma escolha só, no mesmo menu dos filtros: a casa de que uma página fala.
 *
 *  Nasceu a 12 de outubro de 2026, quando o Bruno pediu que a casa da
 *  Utilização, que tinha passado a um menu, fosse "coerente graficamente com os
 *  menus dropdown das outras páginas": é o mesmo botão (`FiltroEmMenu`), o mesmo
 *  painel e as mesmas linhas da `ListaDeOpcoes`, com o campo de procurar quando
 *  são muitas. O que muda é o que a escolha quer dizer: uma casa e só uma, e por
 *  isso o rádio redondo da biblioteca (`o-choice--radio`) e não a caixa — uma
 *  caixa promete que se marcam várias —, e o menu fecha ao escolher.
 *
 *  Rádios nativos, num `fieldset`: as setas andam de casa em casa e escolhem,
 *  como num grupo de rádio, e aí o menu fica aberto — fechá-lo a cada seta era
 *  perder o sítio —; o Enter e o clique escolhem e fecham. `pelasSetas` diz
 *  quem escolheu, para o endereço substituir a entrada em vez de empilhar uma
 *  por seta. */
export function ListaDeEscolhaUnica({ rotulo, opcoes, escolhida, aoEscolher, procuravel }: {
  rotulo: string;
  opcoes: readonly { id: string; nome: string; conta?: number }[];
  escolhida: string;
  aoEscolher: (id: string, pelasSetas: boolean) => void;
  procuravel?: boolean;
}) {
  const [procura, setProcura] = useState("");
  const nome = useId();
  const peloTeclado = useRef(false);
  const fechar = useContext(FecharOMenu);
  const visiveis = procuravel && procura.trim()
    ? opcoes.filter((o) => semAcentos(o.nome).includes(semAcentos(procura.trim())))
    : opcoes;

  return (
    <fieldset
      className="filtro__lista"
      onKeyDown={(evento) => {
        if (evento.key.startsWith("Arrow")) peloTeclado.current = true;
        /* O Enter fecha e devolve o foco ao botão; sem o `preventDefault`, o
           resto da mesma tecla carregava no botão e o menu voltava a abrir. */
        if (evento.key === "Enter" && (evento.target as HTMLElement).matches("input[type=radio]")) {
          evento.preventDefault();
          fechar();
        }
      }}
    >
      <legend className="o-sr-only">{rotulo}</legend>
      {procuravel && (
        <div className="o-input-group o-input-group--lead filtro__procura">
          <span className="o-input-group__lead"><Icone nome="search" tamanho={16} /></span>
          <input
            className="o-input"
            type="search"
            placeholder={`Procurar ${rotulo.toLowerCase()}`}
            aria-label={`Procurar ${rotulo.toLowerCase()}`}
            autoComplete="off"
            value={procura}
            onChange={(evento) => setProcura(evento.target.value)}
          />
        </div>
      )}
      <div className="filtro__opcoes">
        {visiveis.map((o) => (
          <label key={o.id} className="o-choice o-choice--radio filtro__opcao">
            <input
              type="radio"
              name={nome}
              checked={o.id === escolhida}
              onChange={() => {
                const pelasSetas = peloTeclado.current;
                peloTeclado.current = false;
                aoEscolher(o.id, pelasSetas);
                if (!pelasSetas) fechar();
              }}
            />
            <span className="o-choice__box" aria-hidden="true" />
            <span className="filtro__nome">{o.nome}</span>
            {o.conta !== undefined && <span className="filtro__conta">{o.conta}</span>}
          </label>
        ))}
        {visiveis.length === 0 && <p className="o-caption filtro__nada">Nada com esse nome.</p>}
      </div>
    </fieldset>
  );
}

/** Fecha o menu de onde se é filho: é por aqui que uma escolha única o fecha. */
const FecharOMenu = createContext<() => void>(() => undefined);

/** Um filtro num botão: diz o que está escolhido e abre a lista por baixo.
 *
 *  É o `.o-dropdown` da biblioteca, com o `.o-menu` pendurado no próprio botão e
 *  não num portal: está no meio da página e rola com ela, e a barra de filtros
 *  não tem vidro próprio que lhe estrague o desfoque. Fecha ao carregar fora,
 *  ao sair dele pelo Tab e no Escape, que devolve o foco ao botão; ao abrir, o
 *  foco entra no primeiro campo da lista. */
export function FiltroEmMenu({ rotulo, icone, resumo, aoAbrir, children }: {
  rotulo: string;
  icone: string;
  /** O que está escolhido, em poucas palavras ("Lavradio T3", "2 casas"), ou
   *  nada quando o filtro não está a filtrar. */
  resumo: string | null;
  /** Avisa a página de que uma nova abertura começou: as escolhas de uma
   *  abertura contam como um só passo no histórico do browser. */
  aoAbrir?: () => void;
  children: ReactNode;
}) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const idDoPainel = useId();

  useEffect(() => {
    if (!aberto) return;
    /* Numa escolha única, o foco entra na escolhida, que é por onde as setas
       continuam; numa lista de caixas, no primeiro campo. */
    (caixa.current?.querySelector<HTMLElement>(".filtro__painel input[type=radio]:checked")
      ?? caixa.current?.querySelector<HTMLElement>(".filtro__painel input"))?.focus();
    function fora(evento: PointerEvent) {
      if (!caixa.current?.contains(evento.target as Node)) setAberto(false);
    }
    function aoEscape(evento: KeyboardEvent) {
      if (evento.key !== "Escape") return;
      setAberto(false);
      botao.current?.focus();
    }
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", aoEscape);
    return () => {
      document.removeEventListener("pointerdown", fora);
      document.removeEventListener("keydown", aoEscape);
    };
  }, [aberto]);

  return (
    <div
      ref={caixa}
      className={`o-dropdown filtro${aberto ? " is-open" : ""}`}
      /* Sair pelo Tab fecha. Só quando o foco foi mesmo para fora: um clique
         numa zona sem foco dentro do painel não tem destino, e esse não fecha. */
      onBlur={(evento) => {
        const destino = evento.relatedTarget as Node | null;
        if (destino && !evento.currentTarget.contains(destino)) setAberto(false);
      }}
    >
      <button
        ref={botao}
        type="button"
        className="o-btn o-btn--secondary o-pressable filtro__gatilho"
        data-activo={resumo ? "" : undefined}
        aria-expanded={aberto}
        aria-controls={idDoPainel}
        onClick={() => {
          if (!aberto) aoAbrir?.();
          setAberto((v) => !v);
        }}
      >
        <Icone nome={icone} tamanho={16} />
        <span className="filtro__rotulo">
          {rotulo}
          {resumo && <>: <span className="filtro__resumo">{resumo}</span></>}
        </span>
        <Icone nome="chevronDown" tamanho={16} className="filtro__seta" />
      </button>
      <div id={idDoPainel} className="o-menu filtro__painel">
        <FecharOMenu.Provider value={() => { setAberto(false); botao.current?.focus(); }}>
          {children}
        </FecharOMenu.Provider>
      </div>
    </div>
  );
}
