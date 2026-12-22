import { useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Pagina } from "./Pagina";
import { EstadoVazio } from "../componentes/EstadoVazio";
import { Tabela } from "../componentes/Tabela";
import type { Coluna, Ordem } from "../componentes/Tabela";
import { Seletor } from "../componentes/Seletor";
import { FiltroEmMenu, ListaDeOpcoes } from "../componentes/FiltroEmMenu";
import { BotaoDosFiltros, FiltrosAplicados, FolhaDeFiltros, SeccaoDeFiltro } from "../componentes/Filtros";
import { CampoDePesquisa } from "../componentes/CampoDePesquisa";
import { EtiquetaDoCartao } from "../componentes/EtiquetaDoCartao";
import { FichaDaConversa } from "../componentes/FichaDaConversa";
import { Pessoa } from "../componentes/Pessoa";
import { Icone } from "../lib/Icone";
import { ECRA_ESTREITO, useMediaQuery } from "../lib/ecra";
import { contagem } from "../lib/formato";
import { useGestao } from "../gestao/dados";
import {
  contarOpcoes, encontraPalavras, ordemDoEndereco, ordemParaOEndereco, palavrasDe, resumoDaEscolha,
  useFiltrosNoEndereco,
} from "../gestao/filtros";
import {
  ESTADOS_DA_CONVERSA, FILTROS_DE_ESTADO_DA_CONVERSA, ondeDaConversa, passaNoEstado, previsaoDaUltima,
  quandoDaConversa, quemDaConversa, seguintePorResponder, subtituloDasMensagens, textoDaPesquisa,
} from "../gestao/mensagens";
import type { Conversa } from "../gestao/mensagens";
import { useConversasDaGestao } from "../mensagens/conversas";
import "../app/mensagens.css";

/** Os critérios que se escolhem em menus, e que os dois "Limpar" tiram. A
 *  conversa aberta (`conversa`) não é critério: limpar os filtros não a fecha. */
const CRITERIOS = ["casa", "estado"] as const;

/** A ordem com que a tabela abre, e que não se escreve no endereço: a da
 *  espera, que é a da lista de cartões. */
const ORDEM_DE_ORIGEM: Ordem = { chave: "espera", sentido: "asc" };

/** A caixa de entrada da gestão: as conversas dos residentes com a gestão, de
 *  todas as casas, para lhes responder. Caderno
 *  `docs/cadernos/2026-10-15-caixa-de-entrada.md`, aprovado a 27 de outubro de
 *  2026.
 *
 *  **O molde é o das outras listas da gestão**, e o da Manutenção em particular:
 *  a mesma barra, o mesmo campo de pesquisa, os mesmos menus com contagens, a
 *  mesma folha no telemóvel, a mesma tabela e os mesmos cartões. Procura-se pelo
 *  nome, pela casa, pela unidade e pelo texto das mensagens de cada conversa.
 *
 *  **Sem filtro, todas**: primeiro as por responder, a que espera há mais tempo à
 *  cabeça; depois as outras, pela última mensagem. As respondidas e as tratadas
 *  não se escondem atrás de um filtro, ao contrário das ocorrências resolvidas,
 *  porque uma conversa volta a abrir-se.
 *
 *  **A ficha abre-se por cima da lista** (`FichaDaConversa`) e vive no endereço
 *  (`?conversa=`), como a de uma ocorrência. A página não tem acção: nesta obra
 *  a gestão responde, e não começa conversas. */
export function Mensagens() {
  const gestao = useGestao();
  const caixa = useConversasDaGestao();
  const filtros = useFiltrosNoEndereco(CRITERIOS);
  const estreito = useMediaQuery(ECRA_ESTREITO);
  const local = useLocation();
  const [aFiltrar, setAFiltrar] = useState(false);
  const campo = useRef<HTMLInputElement>(null);

  /* A guarda das rotas já só deixa cá chegar a gestão. */
  if (!gestao || !caixa) return null;
  const { conversas, vozDeHoje, agora } = caixa;

  const casas = gestao.casas.length > 1 ? gestao.casas.map((c) => ({ id: c.id, nome: c.nome })) : [];
  const casasEscolhidas = filtros.escolhidos("casa", casas);
  const estados = filtros.escolhidos("estado", FILTROS_DE_ESTADO_DA_CONVERSA);
  const emCartoes = estreito || filtros.ler("vista") !== "tabela";

  const procuradas = palavrasDe(filtros.procura);
  const naCasa = (c: Conversa) => casasEscolhidas.length === 0 || casasEscolhidas.includes(c.casa.id);
  const noEstado = (c: Conversa) => estados.length === 0 || estados.some((e) => passaNoEstado(c, e));
  const naPesquisa = (c: Conversa) => procuradas.length === 0 || encontraPalavras(textoDaPesquisa(c), procuradas);
  const visiveis = conversas.filter((c) => naCasa(c) && noEstado(c) && naPesquisa(c));
  const filtrado = casasEscolhidas.length > 0 || estados.length > 0 || procuradas.length > 0;
  const filtrosActivos = casasEscolhidas.length + estados.length;
  const resultado = filtrado ? `${visiveis.length} de ${contagem(conversas.length, "conversa", "conversas")}` : null;
  const vazia = filtrado
    ? "Nenhuma conversa com estes filtros."
    : "É aqui que aparecem as mensagens que os residentes escrevem à gestão, para lhes responder.";

  /* Quanto daria cada opção, com os outros filtros como estão. */
  const semCriterioDeCasa = conversas.filter((c) => noEstado(c) && naPesquisa(c));
  const semCriterioDeEstado = conversas.filter((c) => naCasa(c) && naPesquisa(c));
  const opcoesDeCasa = contarOpcoes(casas, semCriterioDeCasa, (c, id) => c.casa.id === id);
  const opcoesDeEstado = contarOpcoes(FILTROS_DE_ESTADO_DA_CONVERSA, semCriterioDeEstado, passaNoEstado);
  const etiquetas = [
    ...filtros.etiquetas("casa", casasEscolhidas, casas),
    ...filtros.etiquetas("estado", estados, FILTROS_DE_ESTADO_DA_CONVERSA),
  ];

  const listaDasCasas = (
    <ListaDeOpcoes
      rotulo="Casa"
      opcoes={opcoesDeCasa}
      escolhidas={casasEscolhidas}
      aoMudar={(ids) => filtros.escolher("casa", ids)}
      unidade={["conversa", "conversas"]}
      todas={{ nome: "Todas", conta: semCriterioDeCasa.length }}
    />
  );
  const listaDosEstados = (
    <ListaDeOpcoes
      rotulo="Estado"
      opcoes={opcoesDeEstado}
      escolhidas={estados}
      aoMudar={(ids) => filtros.escolher("estado", ids)}
      unidade={["conversa", "conversas"]}
      todas={{ nome: "Todas", conta: semCriterioDeEstado.length }}
    />
  );

  /* A ordem de origem é a da espera (`conversasDaGestao`): guarda-se a posição
     de cada uma. */
  const posicao = new Map(conversas.map((c, i) => [c.chave, i]));

  /* Uma linha por célula: o que a conversa diz está na ficha, que se abre na
     própria linha. */
  const colunas: Coluna<Conversa>[] = [
    {
      chave: "quem",
      titulo: "Quem",
      celula: (c) => (
        <span className="mensagens__quem">
          <Pessoa fotografia={c.titulares[0]?.fotografia} tamanho={30} />
          {quemDaConversa(c)}
        </span>
      ),
      ordenar: (a, b) => quemDaConversa(a).localeCompare(quemDaConversa(b), "pt"),
    },
    { chave: "casa", titulo: "Casa", celula: (c) => c.casa.nome },
    {
      chave: "unidade",
      titulo: "Unidade",
      celula: (c) => (!c.pessoa ? "Grupo da casa" : c.contrato?.unidade.nome ?? "—"),
    },
    {
      chave: "ultima",
      titulo: "Última mensagem",
      celula: (c) => <span className="mensagens__previsao">{previsaoDaUltima(c, vozDeHoje)}</span>,
    },
    {
      chave: "espera",
      titulo: "Quando",
      numerica: true,
      celula: (c) => quandoDaConversa(c, agora),
      ordenar: (a, b) => (posicao.get(a.chave) ?? 0) - (posicao.get(b.chave) ?? 0),
    },
    {
      chave: "estado",
      titulo: "Estado",
      celula: (c) => {
        const e = ESTADOS_DA_CONVERSA[c.estado];
        return <span className={e.classe}>{e.nome}</span>;
      },
    },
  ];

  const ordenaveis = colunas.filter((c) => c.ordenar).map((c) => c.chave);
  const ordem = ordemDoEndereco(filtros.ler("ordem"), ordenaveis) ?? ORDEM_DE_ORIGEM;
  const ordenar = (nova: Ordem) => {
    const deOrigem = nova.chave === ORDEM_DE_ORIGEM.chave && nova.sentido === ORDEM_DE_ORIGEM.sentido;
    filtros.mudar("ordem", deOrigem ? null : ordemParaOEndereco(nova), true);
  };

  /* A ordem em que a lista se vê, para "Abrir a seguinte" ir pela mesma: a da
     caixa nos cartões, e a da tabela ordenada como se pediu. Todas as conversas,
     e não só as visíveis, para a aberta ter lugar mesmo depois de o filtro a
     tirar. */
  const ordenarPor = emCartoes ? undefined : colunas.find((c) => c.chave === ordem.chave)?.ordenar;
  const pelaOrdemDaLista = ordenarPor
    ? [...conversas].sort((a, b) => (ordem.sentido === "asc" ? ordenarPor(a, b) : ordenarPor(b, a)))
    : conversas;
  const chavesVisiveis = new Set(visiveis.map((c) => c.chave));

  /* A ficha aberta lê da lista e não de uma cópia, e procura em todas, e não só
     nas visíveis: responder a uma com o filtro "Por responder" tira-a da lista,
     e não pode fechar a ficha. Uma chave que não exista não abre nada. */
  const chaveAberta = filtros.ler("conversa");
  const aberta = chaveAberta ? conversas.find((c) => c.chave === chaveAberta) ?? null : null;
  /* O endereço de uma conversa sem mexer nos filtros: o cartão é uma ligação, e
     abre-se noutro separador como qualquer outra. */
  const enderecoDa = (chave: string) => {
    const parametros = new URLSearchParams(local.search);
    parametros.set("conversa", chave);
    return { pathname: local.pathname, search: `?${parametros}` };
  };

  return (
    <Pagina titulo="Mensagens" subtitulo={subtituloDasMensagens(conversas, agora)}>
      {conversas.length === 0 ? (
        <EstadoVazio titulo="As mensagens">
          <p>
            É aqui que aparecem as mensagens que os residentes escrevem à gestão, para lhes responder. Escrevem
            depois de entrarem na app, pela ligação do contrato ou pela que se prepara na ficha de cada inquilino.
          </p>
        </EstadoVazio>
      ) : (
        <>
          <div className="o-filterbar">
            <div className="o-filterbar__controls">
              <CampoDePesquisa
                campo={campo}
                rotulo="Pesquisar conversa ou residente"
                valor={filtros.procura}
                aoMudar={filtros.procurar}
              />
              {!estreito && casas.length > 0 && (
                <FiltroEmMenu
                  rotulo="Casa" icone="building" aoAbrir={filtros.novaAbertura}
                  resumo={resumoDaEscolha(casasEscolhidas, casas, ["casa", "casas"])}
                >
                  {listaDasCasas}
                </FiltroEmMenu>
              )}
              {!estreito && (
                <FiltroEmMenu
                  rotulo="Estado" icone="filter" aoAbrir={filtros.novaAbertura}
                  resumo={resumoDaEscolha(estados, FILTROS_DE_ESTADO_DA_CONVERSA, ["estado", "estados"])}
                >
                  {listaDosEstados}
                </FiltroEmMenu>
              )}
              {estreito && (
                <BotaoDosFiltros
                  activos={filtrosActivos}
                  aoAbrir={() => { filtros.novaAbertura(); setAFiltrar(true); }}
                />
              )}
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
              <p className="o-caption">{vazia}</p>
            ) : (
              <div className="residente__lista quartos__cartoes o-stagger o-stagger--fade">
                {visiveis.map((c) => (
                  <CartaoDaConversa
                    key={c.chave}
                    conversa={c}
                    vozDeHoje={vozDeHoje}
                    agora={agora}
                    para={enderecoDa(c.chave)}
                  />
                ))}
              </div>
            )
          ) : (
            <Tabela
              linhas={visiveis}
              colunas={colunas}
              chave={(c) => c.chave}
              legenda="Conversas"
              ordem={ordem}
              aoOrdenar={ordenar}
              vazio={<p className="o-caption">{vazia}</p>}
              aoAbrir={(c) => filtros.mudar("conversa", c.chave)}
              rotuloDaLinha={(c) => `Abrir a conversa com ${quemDaConversa(c)}`}
            />
          )}
        </>
      )}

      <FichaDaConversa
        conversa={aberta}
        vista={gestao}
        vozDeHoje={vozDeHoje}
        seguinte={aberta ? seguintePorResponder(pelaOrdemDaLista, aberta.chave, (c) => chavesVisiveis.has(c.chave)) : null}
        existe={(chave) => conversas.some((c) => c.chave === chave)}
        aoFechar={() => filtros.mudar("conversa", null)}
        aoAbrir={(chave) => filtros.mudar("conversa", chave, true)}
        enderecoDa={enderecoDa}
      />

      <FolhaDeFiltros
        aberta={aFiltrar && estreito}
        aoFechar={() => setAFiltrar(false)}
        resultado={resultado}
        activos={filtrosActivos}
        visiveis={visiveis.length}
        unidade={["conversa", "conversas"]}
        aoLimpar={filtros.limparEscolhas}
      >
        {casas.length > 0 && <SeccaoDeFiltro titulo="Casa">{listaDasCasas}</SeccaoDeFiltro>}
        <SeccaoDeFiltro titulo="Estado">{listaDosEstados}</SeccaoDeFiltro>
      </FolhaDeFiltros>
    </Pagina>
  );
}

/** Uma conversa na lista de cartões: a pessoa (no grupo de uma casa inteira, o
 *  primeiro titular), quem, onde e a última mensagem numa linha cortada; à
 *  direita um estado só, com há quanto espera ou quando foi a última por baixo.
 *  É uma ligação para a própria lista com a ficha aberta (`?conversa=`): o
 *  cartão inteiro é o alvo, com a seta à direita. */
function CartaoDaConversa({ conversa: c, vozDeHoje, agora, para }: {
  conversa: Conversa;
  vozDeHoje: string;
  agora: string;
  para: { pathname: string; search: string };
}) {
  return (
    <Link to={para} className="o-card o-card--interactive residente__alvo">
      <span className="o-card__body residente__item mensagens__cartao">
        <Pessoa fotografia={c.titulares[0]?.fotografia} />
        <span className="residente__texto">
          <span className="residente__nome">{quemDaConversa(c)}</span>
          <span className="o-caption">{ondeDaConversa(c)}</span>
          <span className="o-caption mensagens__previsao">{previsaoDaUltima(c, vozDeHoje)}</span>
        </span>
        <span className="contratos__fase">
          <EtiquetaDoCartao etiqueta={ESTADOS_DA_CONVERSA[c.estado]} />
          <span className="o-caption legenda-de-valor">{quandoDaConversa(c, agora)}</span>
        </span>
        <Icone nome="chevronRight" className="residente__seta" />
      </span>
    </Link>
  );
}
