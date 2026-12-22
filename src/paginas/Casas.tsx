import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Pagina } from "./Pagina";
import { EstadoVazio } from "../componentes/EstadoVazio";
import { Tabela } from "../componentes/Tabela";
import type { Coluna, Ordem } from "../componentes/Tabela";
import { Seletor } from "../componentes/Seletor";
import { FiltroEmMenu, ListaDeOpcoes } from "../componentes/FiltroEmMenu";
import { BotaoDosFiltros, FiltrosAplicados, FolhaDeFiltros, SeccaoDeFiltro } from "../componentes/Filtros";
import { CampoDePesquisa } from "../componentes/CampoDePesquisa";
import { NomeQueCabe } from "../componentes/NomeQueCabe";
import { EtiquetaDoCartao } from "../componentes/EtiquetaDoCartao";
import { AzulejoDaUnidade } from "../componentes/AzulejoDaUnidade";
import { FolhaDaNovaCasa } from "../componentes/FolhaDaNovaCasa";
import { Icone } from "../lib/Icone";
import { ECRA_ESTREITO, useMediaQuery } from "../lib/ecra";
import { contagem, euros } from "../lib/formato";
import { useGestao } from "../gestao/dados";
import type { LinhaDeCasa } from "../gestao/dados";
import {
  contarOpcoes, encontraPalavras, ordemDoEndereco, ordemParaOEndereco, palavrasDe, resumoDaEscolha,
  useFiltrosNoEndereco,
} from "../gestao/filtros";
import {
  FILTROS_DE_ESTADO_DA_CASA, FILTROS_DE_REGIME, estadoDaCasa, fichaDaCasa, oQueACasaE, passaNoEstadoDaCasa,
  passaNoRegime, proporcaoDaOcupacao, proporcaoDasRendas, subtituloDasCasas, textoDaOcupacao, textoDaPesquisa,
  unidadesNaTabela,
} from "../gestao/casas";
import { useAberturaDaLista } from "../lib/scroll";
import type { LigacaoDaLista } from "../lib/scroll";

/** Os critérios que se escolhem em menus, e que os dois "Limpar" tiram. */
const CRITERIOS = ["regime", "estado"] as const;

/** A ordem com que a tabela abre, e que não se escreve no endereço: a das
 *  casas, que é a da coluna Casa. */
const ORDEM_DE_ORIGEM: Ordem = { chave: "casa", sentido: "asc" };

/** As casas que se gerem, como coisas: onde ficam, o que se arrenda nelas,
 *  como estão ocupadas, quanto rendem este mês e o que pedem.
 *
 *  **O molde é a página Contratos**, peça a peça, e de propósito: a mesma
 *  barra, o mesmo campo de pesquisa, os mesmos menus com contagens, a mesma
 *  folha no telemóvel, a mesma tabela e os mesmos cartões. Quem aprendeu uma
 *  lista da gestão aprendeu as quatro. Aqui ficam só os critérios — o regime e
 *  o estado da casa — e o que se procura: o nome, a morada, a localidade e os
 *  proprietários (`textoDaPesquisa`), porque é por quem é o dono que muitas
 *  vezes se chega a uma casa.
 *
 *  **É aqui que vive a casa arrendada inteira.** Saiu dos Quartos por decisão
 *  do Bruno a 6 de outubro de 2026 — o quarto é parte de uma casa e não o
 *  contrário —, e a Moita volta a ter porta: na lista, entre as outras, a
 *  dizer "Arrendada inteira" onde as outras dizem quantos quartos têm.
 *
 *  **Os filtros vivem no endereço** (`regime`, `estado`, `q`, `vista`,
 *  `ordem`), pela razão das outras listas: outra página manda para cá já
 *  filtrado — `/casas?estado=comVagas` — e o voltar atrás desfaz um filtro. A
 *  ordem da tabela também lá vive, porque a ficha da casa é outra página e a
 *  lista desmonta-se ao abri-la. O regime só aparece quando há casas dos dois:
 *  com um só, é um filtro que não filtra.
 *
 *  **Sem filtro, todas.** Uma casa não acaba como um contrato: enquanto se
 *  gere, está na lista, e não há "ativas" a separar de "terminadas".
 *
 *  **A ficha leva a lista consigo.** O cartão e a linha da tabela abrem
 *  `/casas/:id` pelo caminho partilhado (`useAberturaDaLista`), e o "Casas" da
 *  ficha volta a ela, no mesmo sítio e com os mesmos filtros.
 *
 *  **Os cartões são a vista de origem**, e a tabela pede-se com `vista=tabela`;
 *  no telemóvel é sempre cartões.
 *
 *  **"Nova casa" é a ação da página**, desde a casa configurável (12 de outubro
 *  de 2026): o pop-up em passos (`FolhaDaNovaCasa`), que cria a casa na loja
 *  das casas e abre a ficha dela pelo caminho das fichas da lista — o Voltar
 *  da ficha nova volta aqui, como estava. Exportar ainda não existe, e não há
 *  botão para isso: um botão que não faz nada ensina que os botões desta
 *  página podem mentir. */
export function Casas() {
  const gestao = useGestao();
  const filtros = useFiltrosNoEndereco(CRITERIOS);
  const estreito = useMediaQuery(ECRA_ESTREITO);
  const [aFiltrar, setAFiltrar] = useState(false);
  const [aCriar, setACriar] = useState(false);
  const campo = useRef<HTMLInputElement>(null);
  /* Ao abrir uma casa leva-se o endereço da lista e guarda-se onde ela
     estava (`lib/scroll.ts`). Antes de qualquer return, como todos os hooks. */
  const daLista = useAberturaDaLista();

  /* A guarda das rotas já só deixa cá chegar a gestão. */
  if (!gestao) return null;

  const linhas = gestao.linhasDasCasas;

  /* O regime só é critério quando há casas dos dois. Sem isso as opções vão
     vazias, e um `regime=inteira` que venha no endereço deixa de filtrar —
     como uma casa que já não se gere nas outras listas —, em vez de esvaziar
     a lista sem menu nenhum onde se veja porquê. */
  const regimesQueHa = FILTROS_DE_REGIME.filter((r) => linhas.some((l) => passaNoRegime(l, r.id)));
  const regimes = regimesQueHa.length > 1 ? regimesQueHa : [];
  const regimesEscolhidos = filtros.escolhidos("regime", regimes);
  /* Os estados juntam-se como nas outras listas — `estado=atraso,comVagas` é
     o que pede trabalho —, e uma casa entra se estiver em qualquer um. */
  const estados = filtros.escolhidos("estado", FILTROS_DE_ESTADO_DA_CASA);
  const emCartoes = estreito || filtros.ler("vista") !== "tabela";

  const procuradas = palavrasDe(filtros.procura);
  const noRegime = (l: LinhaDeCasa) =>
    regimesEscolhidos.length === 0 || regimesEscolhidos.some((r) => passaNoRegime(l, r));
  const noEstado = (l: LinhaDeCasa) => estados.length === 0 || estados.some((e) => passaNoEstadoDaCasa(l, e));
  const naPesquisa = (l: LinhaDeCasa) => procuradas.length === 0 || encontraPalavras(textoDaPesquisa(l), procuradas);
  const visiveis = linhas.filter((l) => noRegime(l) && noEstado(l) && naPesquisa(l));
  const filtrado = regimesEscolhidos.length > 0 || estados.length > 0 || procuradas.length > 0;
  const filtrosActivos = regimesEscolhidos.length + estados.length;

  const conta = (n: number) => contagem(n, "casa", "casas");
  const nenhuma = "Nenhuma casa com estes filtros.";
  const resultado = filtrado ? `${visiveis.length} de ${conta(linhas.length)}` : null;

  /* Quanto daria cada opção, com os outros filtros como estão. Cada casa está
     num regime e num estado só, e por isso as contagens de cada critério somam
     o "Todas". */
  const semCriterioDeRegime = linhas.filter((l) => noEstado(l) && naPesquisa(l));
  const semCriterioDeEstado = linhas.filter((l) => noRegime(l) && naPesquisa(l));
  const opcoesDeRegime = contarOpcoes(regimes, semCriterioDeRegime, passaNoRegime);
  const opcoesDeEstado = contarOpcoes(FILTROS_DE_ESTADO_DA_CASA, semCriterioDeEstado, passaNoEstadoDaCasa);
  const resumoDosRegimes = resumoDaEscolha(regimesEscolhidos, regimes, ["regime", "regimes"]);
  const resumoDosEstados = resumoDaEscolha(estados, FILTROS_DE_ESTADO_DA_CASA, ["estado", "estados"]);
  const etiquetas = [
    ...filtros.etiquetas("regime", regimesEscolhidos, regimes),
    ...filtros.etiquetas("estado", estados, FILTROS_DE_ESTADO_DA_CASA),
  ];

  /* "Todas" nas duas, e não "Todos": o que se conta são casas, e as opções
     concordam com elas — "Completas", "Inteira". */
  const listaDosRegimes = (
    <ListaDeOpcoes
      rotulo="Regime"
      opcoes={opcoesDeRegime}
      escolhidas={regimesEscolhidos}
      aoMudar={(ids) => filtros.escolher("regime", ids)}
      unidade={["casa", "casas"]}
      todas={{ nome: "Todas", conta: semCriterioDeRegime.length }}
    />
  );
  const listaDosEstados = (
    <ListaDeOpcoes
      rotulo="Estado"
      opcoes={opcoesDeEstado}
      escolhidas={estados}
      aoMudar={(ids) => filtros.escolher("estado", ids)}
      unidade={["casa", "casas"]}
      todas={{ nome: "Todas", conta: semCriterioDeEstado.length }}
    />
  );

  /* O total, os regimes quando há dos dois, e o que pede trabalho, pela ordem
     da pressa: "4 casas · 3 por quartos, 1 arrendada inteira · 1 em atraso"
     (`subtituloDasCasas`). */
  const subtitulo = linhas.length === 0 ? "Ainda sem casas registadas" : subtituloDasCasas(linhas);

  /* A ordem por que as casas chegam é a das casas em toda a app — a dos
     filtros Casa das outras listas — e é a da coluna Casa. Guarda-se a posição
     de cada uma, como nas outras listas: é uma ordem só, escrita na camada da
     gestão. */
  const posicao = new Map(linhas.map((l, i) => [l.casa.id, i]));

  /* Uma linha por célula, sem legendas de valor: o que está em atraso, as
     vagas e os avisos dos dados legais vivem na ficha, que se abre na própria
     linha. */
  const colunas: Coluna<LinhaDeCasa>[] = [
    {
      chave: "casa",
      titulo: "Casa",
      /* É o cabeçalho da linha. Ordena-se pela ordem de origem, e não pelo
         alfabeto, pela razão da coluna Quarto das outras listas: a tabela não
         tem terceiro estado "sem ordem", e é por este cabeçalho que se volta à
         ordem com que a página abre. */
      celula: (l) => l.casa.nome,
      ordenar: (a, b) => (posicao.get(a.casa.id) ?? 0) - (posicao.get(b.casa.id) ?? 0),
    },
    { chave: "localidade", titulo: "Localidade", celula: (l) => l.casa.localidade },
    { chave: "tipologia", titulo: "Tipologia", celula: (l) => l.casa.tipologia },
    { chave: "unidades", titulo: "Unidades", celula: (l) => unidadesNaTabela(l) },
    {
      chave: "ocupacao",
      titulo: "Ocupação",
      numerica: true,
      celula: (l) => <CelulaDaOcupacao linha={l} />,
      /* Pela proporção, e não pelo número de ocupadas: ver
         `proporcaoDaOcupacao`. */
      ordenar: (a, b) => proporcaoDaOcupacao(a) - proporcaoDaOcupacao(b),
    },
    {
      chave: "rendas",
      titulo: "Rendas do mês",
      numerica: true,
      celula: (l) => <CelulaDasRendas linha={l} />,
      ordenar: (a, b) => proporcaoDasRendas(a) - proporcaoDasRendas(b),
    },
    {
      chave: "estado",
      titulo: "Estado",
      celula: (l) => {
        const estado = estadoDaCasa(l);
        return <span className={estado.classe}>{estado.nome}</span>;
      },
    },
  ];

  /* A ordem vem do endereço, cruzada com as colunas que se ordenam; a de
     origem não leva parâmetro, e voltar a ela tira-o. */
  const ordenaveis = colunas.filter((c) => c.ordenar).map((c) => c.chave);
  const ordem = ordemDoEndereco(filtros.ler("ordem"), ordenaveis) ?? ORDEM_DE_ORIGEM;
  const ordenar = (nova: Ordem) => {
    const deOrigem = nova.chave === ORDEM_DE_ORIGEM.chave && nova.sentido === ORDEM_DE_ORIGEM.sentido;
    filtros.mudar("ordem", deOrigem ? null : ordemParaOEndereco(nova), true);
  };

  return (
    <Pagina
      titulo="Casas"
      subtitulo={subtitulo}
      acoes={
        <button type="button" className="o-btn o-btn--primary" onClick={() => setACriar(true)}>
          <Icone nome="plus" tamanho={20} />
          Nova casa
        </button>
      }
    >
      {linhas.length === 0 ? (
        <EstadoVazio titulo="A primeira casa" cena="casas">
          <p>
            Regista-se em "Nova casa", por quartos ou arrendada inteira: o nome e a morada, os quartos e o preço de
            cada um, o senhorio e a conta para onde vai a renda, e os espaços comuns. Os dados legais completam-se
            depois, na ficha dela.
          </p>
        </EstadoVazio>
      ) : (
        <>
          <div className="o-filterbar">
            <div className="o-filterbar__controls">
              <CampoDePesquisa
                campo={campo}
                rotulo="Pesquisar casa, morada, localidade ou proprietário"
                valor={filtros.procura}
                aoMudar={filtros.procurar}
              />

              {/* O regime vem antes do estado, no lugar que a Casa tem nas
                  outras listas: é o critério que só existe às vezes, e o
                  Estado fica sempre no mesmo sítio, ao lado da vista. A chave,
                  porque é de como a casa se arrenda que se fala. */}
              {!estreito && regimes.length > 0 && (
                <FiltroEmMenu rotulo="Regime" icone="key" resumo={resumoDosRegimes} aoAbrir={filtros.novaAbertura}>
                  {listaDosRegimes}
                </FiltroEmMenu>
              )}
              {!estreito && (
                <FiltroEmMenu rotulo="Estado" icone="filter" resumo={resumoDosEstados} aoAbrir={filtros.novaAbertura}>
                  {listaDosEstados}
                </FiltroEmMenu>
              )}
              {estreito && (
                <BotaoDosFiltros
                  activos={filtrosActivos}
                  aoAbrir={() => { filtros.novaAbertura(); setAFiltrar(true); }}
                />
              )}
              {/* A vista é a das outras listas, com a mesma classe: a mesma
                  escolha, no mesmo sítio da barra. */}
              {!estreito && (
                <Seletor
                  rotulo="Vista"
                  classe="quartos__vista"
                  opcoes={[
                    { id: null, nome: "Cartões" },
                    { id: "tabela", nome: "Tabela" },
                  ]}
                  escolhida={emCartoes ? null : "tabela"}
                  aoEscolher={(id, pelasSetas) => filtros.mudar("vista", id, pelasSetas)}
                />
              )}
            </div>

            <FiltrosAplicados
              resultado={resultado}
              etiquetas={etiquetas}
              aoLimpar={filtros.limparFiltros}
              campo={campo}
            />
          </div>

          {emCartoes ? (
            visiveis.length === 0 ? (
              <p className="o-caption">{nenhuma}</p>
            ) : (
              <div className="residente__lista quartos__cartoes o-stagger o-stagger--fade">
                {visiveis.map((l) => (
                  <CartaoDaCasa key={l.casa.id} linha={l} ligacao={daLista.ligacao(fichaDaCasa(l.casa.id))} />
                ))}
              </div>
            )
          ) : (
            /* Montada mesmo sem linhas: os cabeçalhos ficam, com a ordem
               escolhida à vista, e o vazio diz-se dentro da tabela. */
            <Tabela
              linhas={visiveis}
              colunas={colunas}
              chave={(l) => l.casa.id}
              legenda="Casas geridas"
              ordem={ordem}
              aoOrdenar={ordenar}
              vazio={<p className="o-caption">{nenhuma}</p>}
              aoAbrir={(l) => daLista.abrir(fichaDaCasa(l.casa.id))}
              rotuloDaLinha={(l) => `Abrir a ficha de ${l.casa.nome}`}
            />
          )}
        </>
      )}

      <FolhaDeFiltros
        aberta={aFiltrar && estreito}
        aoFechar={() => setAFiltrar(false)}
        resultado={resultado}
        activos={filtrosActivos}
        visiveis={visiveis.length}
        unidade={["casa", "casas"]}
        aoLimpar={filtros.limparEscolhas}
      >
        {regimes.length > 0 && <SeccaoDeFiltro titulo="Regime">{listaDosRegimes}</SeccaoDeFiltro>}
        <SeccaoDeFiltro titulo="Estado">{listaDosEstados}</SeccaoDeFiltro>
      </FolhaDeFiltros>

      <FolhaDaNovaCasa
        aberta={aCriar}
        aoFechar={() => setACriar(false)}
        aoCriar={(casaId) => daLista.abrir(fichaDaCasa(casaId))}
      />
    </Pagina>
  );
}

/** "4 / 5", como no cartão e no Painel. Quem ouve não ouve uma barra: ouve
 *  "4 de 5". */
function CelulaDaOcupacao({ linha }: { linha: LinhaDeCasa }) {
  return (
    <>
      <span aria-hidden="true">{textoDaOcupacao(linha)}</span>
      <span className="o-sr-only">{linha.ocupacao.ocupadas} de {linha.ocupacao.unidades}</span>
    </>
  );
}

/** O cobrado sobre o previsto do mês — "860,00 € / 1 670,00 €" —, como o
 *  indicador das Rendas no Painel. Uma casa sem nada previsto este mês, sem
 *  contrato nenhum a correr, não tem "0,00 € / 0,00 €", que se lia como uma
 *  casa que não pagou: tem o traço, e ao leitor de ecrã diz-se por palavras,
 *  como no Pagamento dos Quartos. */
function CelulaDasRendas({ linha }: { linha: LinhaDeCasa }) {
  const { cobrado, previsto } = linha.rendas;
  if (previsto === 0) {
    return (
      <span className="o-table__muted">
        <span aria-hidden="true">—</span>
        <span className="o-sr-only">Sem rendas previstas este mês</span>
      </span>
    );
  }
  return (
    <>
      <span aria-hidden="true">{euros(cobrado)} / {euros(previsto)}</span>
      <span className="o-sr-only">{euros(cobrado)} cobrados de {euros(previsto)}</span>
    </>
  );
}

/** Uma casa na lista de cartões. A anatomia é a dos cartões dos Quartos, com
 *  a casa no lugar do quarto: o azulejo com a capa das fotografias da casa —
 *  numa casa arrendada inteira, as da unidade dela — ou o prédio, o nome no
 *  título, e na linha de baixo onde fica e o que é.
 *
 *  É uma ligação, e não um botão: leva a outra página, e assim abre-se noutro
 *  separador como qualquer ligação. O cartão inteiro é o alvo, sem botão
 *  próprio, com a seta à direita.
 *
 *  A linha de baixo são dois dados, a localidade com o alfinete e o que se
 *  arrenda — "5 quartos" com a cama, "Arrendada inteira" com a casa —, os dois
 *  em texto de apoio. Nenhum vai a acento: nas outras listas o acento marca a
 *  outra metade de "onde" (o quarto de uma pessoa, a casa de um quarto), e
 *  aqui essa resposta já é o título. Num cartão estreito os dois partem para
 *  linhas próprias, como em todas as metas; se nem sozinho "Arrendada inteira"
 *  cabe, passa a "Inteira", a palavra da tabela (`NomeQueCabe`).
 *
 *  À direita, um estado só, o que tem mais pressa (`estadoDaCasa`), e a
 *  ocupação, empilhados num cartão estreito como nas outras listas. */
function CartaoDaCasa({ linha, ligacao }: {
  linha: LinhaDeCasa;
  /** A ficha da casa, com a lista para o Voltar (`useAberturaDaLista`). */
  ligacao: LigacaoDaLista;
}) {
  const { casa, ocupacao } = linha;
  const estado = estadoDaCasa(linha);
  const oQue = oQueACasaE(linha);
  return (
    <Link {...ligacao} className="o-card o-card--interactive residente__alvo">
      <span className="o-card__body residente__item">
        <AzulejoDaUnidade casa={linha} />
        <span className="residente__texto">
          <span className="residente__nome">{casa.nome}</span>
          <span className="reserva__meta o-caption">
            <span>
              <Icone nome="mapPin" tamanho={16} />
              {casa.localidade}
            </span>
            {/* O que a casa é vai a negrito, no acento, como a casa nos
                cartões dos Quartos: é o que distingue uma casa da outra, mais
                do que a localidade. Pedido do Bruno a 11 de outubro de 2026. */}
            <span className="reserva__quarto">
              <Icone nome={oQue.icone} tamanho={16} />
              <NomeQueCabe completo={oQue.texto} curto={unidadesNaTabela(linha)} linha=".reserva__meta" />
            </span>
          </span>
        </span>
        <span className="quartos__lado">
          <EtiquetaDoCartao etiqueta={estado} />
          <span className="quartos__valor">
            <span aria-hidden="true">{textoDaOcupacao(linha)}</span>
            <span className="o-sr-only">Ocupação: {ocupacao.ocupadas} de {ocupacao.unidades}</span>
          </span>
        </span>
        <Icone nome="chevronRight" className="residente__seta" />
      </span>
    </Link>
  );
}
