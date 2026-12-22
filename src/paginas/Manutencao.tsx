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
import { FichaDaOcorrenciaNaGestao } from "../componentes/FichaDaOcorrenciaNaGestao";
import { Icone } from "../lib/Icone";
import { ECRA_ESTREITO, useMediaQuery } from "../lib/ecra";
import { contagem, data } from "../lib/formato";
import { useGestao } from "../gestao/dados";
import { etiquetaDaOcorrencia } from "../gestao/casas";
import {
  contarOpcoes, encontraPalavras, ordemDoEndereco, ordemParaOEndereco, palavrasDe, resumoDaEscolha,
  useFiltrosNoEndereco,
} from "../gestao/filtros";
import {
  FILTROS_DE_ESTADO_DA_OCORRENCIA, FILTROS_DE_TIPO, FORA_DAS_ABERTAS, haQuantoChegou,
  linhasDeOcorrencias, ondeEQuem, passaNoEstado, passaNoTipo, pressaDaOcorrencia, subtituloDaManutencao,
  textoDaPesquisa,
} from "../gestao/manutencao";
import type { LinhaDeOcorrencia } from "../gestao/manutencao";
import { emAberto } from "../residente/ocorrencias";

/** Os critérios que se escolhem em menus, e que os dois "Limpar" tiram. A
 *  ocorrência aberta (`ocorrencia`) não é critério: limpar os filtros não a
 *  fecha. */
const CRITERIOS = ["casa", "tipo", "estado"] as const;

/** A ordem com que a tabela abre, e que não se escreve no endereço: a da
 *  pressa, que é a da lista de cartões. */
const ORDEM_DE_ORIGEM: Ordem = { chave: "pressa", sentido: "asc" };

/** O que os residentes levantam — problemas e sugestões —, de todas as casas,
 *  para a gestão tratar. Caderno: `docs/cadernos/2026-10-12-manutencao.md`.
 *
 *  **O molde é o das outras listas da gestão**, peça a peça: a mesma barra, o
 *  mesmo campo de pesquisa, os mesmos menus com contagens, a mesma folha no
 *  telemóvel, a mesma tabela e os mesmos cartões. Os critérios são a casa (com
 *  mais de uma), o tipo e o estado; procura-se pelo assunto, pela descrição,
 *  pelo sítio, pela casa e por quem escreveu — de uma anónima não, que
 *  encontrá-la pelo nome diria de quem é (`textoDaPesquisa`).
 *
 *  **Sem filtro, as em aberto**, pela pressa: os problemas urgentes à cabeça e,
 *  na mesma pressa, a que espera há mais tempo. As resolvidas e as sem
 *  seguimento estão no filtro Estado, e a pesquisa encontra-as todas, como os
 *  Contratos fazem com os terminados.
 *
 *  **A ficha abre-se por cima da lista** (`FichaDaOcorrenciaNaGestao`), e não
 *  noutra página: é o sítio onde se muda o estado e se responde, e quem trata
 *  uma a seguir à outra não deve perder a lista. Ao contrário da ficha da
 *  unidade, vive no endereço (`?ocorrencia=`): o Painel, a ficha da casa e o
 *  sino levam a uma ocorrência e não à lista, e o voltar atrás fecha-a. */
export function Manutencao() {
  const gestao = useGestao();
  const filtros = useFiltrosNoEndereco(CRITERIOS);
  const estreito = useMediaQuery(ECRA_ESTREITO);
  const local = useLocation();
  const [aFiltrar, setAFiltrar] = useState(false);
  const campo = useRef<HTMLInputElement>(null);

  /* A guarda das rotas já só deixa cá chegar a gestão. */
  if (!gestao) return null;

  const linhas = linhasDeOcorrencias(gestao);
  const hoje = gestao.hoje;

  /* A casa só é critério com mais de uma, como nas outras listas. */
  const casas = gestao.casas.length > 1 ? gestao.casas.map((c) => ({ id: c.id, nome: c.nome })) : [];
  const casasEscolhidas = filtros.escolhidos("casa", casas);
  const tipos = filtros.escolhidos("tipo", FILTROS_DE_TIPO);
  const estados = filtros.escolhidos("estado", FILTROS_DE_ESTADO_DA_OCORRENCIA);
  const emCartoes = estreito || filtros.ler("vista") !== "tabela";

  const procuradas = palavrasDe(filtros.procura);
  const naCasa = (l: LinhaDeOcorrencia) => casasEscolhidas.length === 0 || casasEscolhidas.includes(l.casa.id);
  const noTipo = (l: LinhaDeOcorrencia) => tipos.length === 0 || tipos.some((t) => passaNoTipo(l, t));
  /* Sem estado escolhido, as em aberto — e, a pesquisar, todas: o que se
     procura pelo assunto encontra-se mesmo já resolvido. */
  const noEstado = (l: LinhaDeOcorrencia) => estados.length === 0
    ? procuradas.length > 0 || emAberto(l.ocorrencia)
    : estados.some((e) => passaNoEstado(l, e));
  const naPesquisa = (l: LinhaDeOcorrencia) => procuradas.length === 0 || encontraPalavras(textoDaPesquisa(l), procuradas);
  const visiveis = linhas.filter((l) => naCasa(l) && noTipo(l) && noEstado(l) && naPesquisa(l));
  const filtrado = casasEscolhidas.length > 0 || tipos.length > 0 || estados.length > 0 || procuradas.length > 0;
  const filtrosActivos = casasEscolhidas.length + tipos.length + estados.length;

  /* "3 de 8": o total é o de onde se está a escolher — as em aberto, ou todas
     quando as fechadas entram, pela pesquisa ou pelo filtro —, como nos
     Contratos. Contado das em aberto com as fechadas escolhidas, dava "10 de 8". */
  const abertas = linhas.filter((l) => emAberto(l.ocorrencia));
  const comAsFechadas = procuradas.length > 0 || estados.some((e) => FORA_DAS_ABERTAS.includes(e));
  const resultado = filtrado
    ? `${visiveis.length} de ${contagem(comAsFechadas ? linhas.length : abertas.length, "ocorrência", "ocorrências")}`
    : null;
  /* Sem filtro e sem nada em aberto, a lista vazia não é culpa de filtro
     nenhum: diz-se onde está o resto. */
  const vazia = filtrado
    ? "Nenhuma ocorrência com estes filtros."
    : linhas.length > 0
      ? "Nada em aberto. As resolvidas e as que ficaram sem seguimento estão no filtro Estado."
      : "Ainda não chegou nenhuma ocorrência.";

  /* Quanto daria cada opção, com os outros filtros como estão. */
  const semCriterioDeCasa = linhas.filter((l) => noTipo(l) && noEstado(l) && naPesquisa(l));
  const semCriterioDeTipo = linhas.filter((l) => naCasa(l) && noEstado(l) && naPesquisa(l));
  const semCriterioDeEstado = linhas.filter((l) => naCasa(l) && noTipo(l) && naPesquisa(l));
  const opcoesDeCasa = contarOpcoes(casas, semCriterioDeCasa, (l, id) => l.casa.id === id);
  const opcoesDeTipo = contarOpcoes(FILTROS_DE_TIPO, semCriterioDeTipo, passaNoTipo);
  const opcoesDeEstado = contarOpcoes(FILTROS_DE_ESTADO_DA_OCORRENCIA, semCriterioDeEstado, passaNoEstado);
  const etiquetas = [
    ...filtros.etiquetas("casa", casasEscolhidas, casas),
    ...filtros.etiquetas("tipo", tipos, FILTROS_DE_TIPO),
    ...filtros.etiquetas("estado", estados, FILTROS_DE_ESTADO_DA_OCORRENCIA),
  ];

  const listaDasCasas = (
    <ListaDeOpcoes
      rotulo="Casa"
      opcoes={opcoesDeCasa}
      escolhidas={casasEscolhidas}
      aoMudar={(ids) => filtros.escolher("casa", ids)}
      unidade={["ocorrência", "ocorrências"]}
      todas={{ nome: "Todas", conta: semCriterioDeCasa.length }}
    />
  );
  const listaDosTipos = (
    <ListaDeOpcoes
      rotulo="Tipo"
      opcoes={opcoesDeTipo}
      escolhidas={tipos}
      aoMudar={(ids) => filtros.escolher("tipo", ids)}
      unidade={["ocorrência", "ocorrências"]}
      todas={{ nome: "Todas", conta: semCriterioDeTipo.length }}
    />
  );
  /* A linha de cima do Estado é o que se vê sem estado escolhido, e diz-o:
     "Em aberto", e marcar as duas abertas volta a ela. A pesquisar entram as
     fechadas, e passa a "Todas", pela razão dos Contratos. */
  const listaDosEstados = (
    <ListaDeOpcoes
      rotulo="Estado"
      opcoes={opcoesDeEstado}
      escolhidas={estados}
      aoMudar={(ids) => filtros.escolher("estado", ids)}
      unidade={["ocorrência", "ocorrências"]}
      todas={procuradas.length > 0
        ? { nome: "Todas", conta: semCriterioDeEstado.length }
        : {
          nome: "Em aberto",
          conta: semCriterioDeEstado.filter((l) => emAberto(l.ocorrencia)).length,
          deixaDeFora: [...FORA_DAS_ABERTAS],
        }}
    />
  );

  /* A ordem de origem é a da pressa (`linhasDeOcorrencias`), e é a da coluna
     Pressa: guarda-se a posição de cada uma. */
  const posicao = new Map(linhas.map((l, i) => [l.ocorrencia.id, i]));

  /* Uma linha por célula: o que a ocorrência diz por extenso está na ficha,
     que se abre na própria linha. */
  const colunas: Coluna<LinhaDeOcorrencia>[] = [
    {
      chave: "pressa",
      titulo: "Pressa",
      celula: (l) => pressaDaOcorrencia(l.ocorrencia),
      ordenar: (a, b) => (posicao.get(a.ocorrencia.id) ?? 0) - (posicao.get(b.ocorrencia.id) ?? 0),
    },
    { chave: "assunto", titulo: "Assunto", celula: (l) => l.ocorrencia.assunto },
    { chave: "casa", titulo: "Casa", celula: (l) => l.casa.nome },
    { chave: "onde", titulo: "Onde", celula: (l) => l.onde },
    {
      chave: "quem",
      titulo: "Quem",
      celula: (l) => (l.ocorrencia.anonima ? <span className="o-table__muted">Sem nome</span> : l.autor?.nome ?? "—"),
    },
    {
      chave: "chegou",
      titulo: "Chegou",
      numerica: true,
      celula: (l) => data(l.ocorrencia.criada),
      ordenar: (a, b) => a.ocorrencia.criada.localeCompare(b.ocorrencia.criada),
    },
    {
      chave: "estado",
      titulo: "Estado",
      celula: (l) => {
        const estado = etiquetaDaOcorrencia(l.ocorrencia);
        return <span className={estado.classe}>{estado.nome}</span>;
      },
    },
  ];

  const ordenaveis = colunas.filter((c) => c.ordenar).map((c) => c.chave);
  const ordem = ordemDoEndereco(filtros.ler("ordem"), ordenaveis) ?? ORDEM_DE_ORIGEM;
  const ordenar = (nova: Ordem) => {
    const deOrigem = nova.chave === ORDEM_DE_ORIGEM.chave && nova.sentido === ORDEM_DE_ORIGEM.sentido;
    filtros.mudar("ordem", deOrigem ? null : ordemParaOEndereco(nova), true);
  };

  /* A ficha aberta lê da lista e não de uma cópia: acompanha o que se guarda
     enquanto está aberta. Procura em todas, e não só nas visíveis — mudar o
     estado para "Resolvida" com a lista sem filtro tira-a da lista, e não pode
     fechar a ficha. Um id que não exista não abre nada. */
  const idAberto = filtros.ler("ocorrencia");
  const aberta = idAberto ? linhas.find((l) => l.ocorrencia.id === idAberto) ?? null : null;
  /* O endereço de uma ocorrência sem mexer nos filtros: o cartão é uma
     ligação, e abre-se noutro separador como qualquer outra. */
  const enderecoDa = (id: string) => {
    const parametros = new URLSearchParams(local.search);
    parametros.set("ocorrencia", id);
    return { pathname: local.pathname, search: `?${parametros}` };
  };

  return (
    <Pagina titulo="Manutenção" subtitulo={subtituloDaManutencao(linhas)}>
      {linhas.length === 0 ? (
        <EstadoVazio titulo="A manutenção" cena="manutencao">
          <p>
            Ainda não chegou nenhuma ocorrência. Os residentes levantam-nas na app, com fotografias, e chegam aqui
            pela pressa: a gestão muda o estado e responde, e quem escreveu vê a resposta.
          </p>
        </EstadoVazio>
      ) : (
        <>
          <div className="o-filterbar">
            <div className="o-filterbar__controls">
              <CampoDePesquisa
                campo={campo}
                rotulo="Pesquisar assunto, descrição, sítio, casa ou quem escreveu"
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
                  rotulo="Tipo" icone="wrench" aoAbrir={filtros.novaAbertura}
                  resumo={resumoDaEscolha(tipos, FILTROS_DE_TIPO, ["tipo", "tipos"])}
                >
                  {listaDosTipos}
                </FiltroEmMenu>
              )}
              {!estreito && (
                <FiltroEmMenu
                  rotulo="Estado" icone="filter" aoAbrir={filtros.novaAbertura}
                  resumo={resumoDaEscolha(estados, FILTROS_DE_ESTADO_DA_OCORRENCIA, ["estado", "estados"])}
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
                {visiveis.map((l) => (
                  <CartaoDaOcorrencia key={l.ocorrencia.id} linha={l} hoje={hoje} para={enderecoDa(l.ocorrencia.id)} />
                ))}
              </div>
            )
          ) : (
            <Tabela
              linhas={visiveis}
              colunas={colunas}
              chave={(l) => l.ocorrencia.id}
              legenda="Ocorrências"
              ordem={ordem}
              aoOrdenar={ordenar}
              vazio={<p className="o-caption">{vazia}</p>}
              aoAbrir={(l) => filtros.mudar("ocorrencia", l.ocorrencia.id)}
              rotuloDaLinha={(l) => `Abrir a ocorrência ${l.ocorrencia.assunto}`}
            />
          )}
        </>
      )}

      <FichaDaOcorrenciaNaGestao linha={aberta} aoFechar={() => filtros.mudar("ocorrencia", null)} />

      <FolhaDeFiltros
        aberta={aFiltrar && estreito}
        aoFechar={() => setAFiltrar(false)}
        resultado={resultado}
        activos={filtrosActivos}
        visiveis={visiveis.length}
        unidade={["ocorrência", "ocorrências"]}
        aoLimpar={filtros.limparEscolhas}
      >
        {casas.length > 0 && <SeccaoDeFiltro titulo="Casa">{listaDasCasas}</SeccaoDeFiltro>}
        <SeccaoDeFiltro titulo="Tipo">{listaDosTipos}</SeccaoDeFiltro>
        <SeccaoDeFiltro titulo="Estado">{listaDosEstados}</SeccaoDeFiltro>
      </FolhaDeFiltros>
    </Pagina>
  );
}

/** Uma ocorrência na lista de cartões: o azulejo do tipo — a chave inglesa num
 *  problema, as faíscas numa sugestão, os ícones do residente —, o assunto no
 *  título e, por baixo, a pressa, onde, a casa e quem (`ondeEQuem`). À direita
 *  um estado só, com há quanto tempo chegou por baixo.
 *
 *  É uma ligação para a própria lista com a ficha aberta (`?ocorrencia=`): o
 *  cartão inteiro é o alvo, sem botão próprio, com a seta à direita. */
function CartaoDaOcorrencia({ linha, hoje, para }: {
  linha: LinhaDeOcorrencia;
  hoje: string;
  para: { pathname: string; search: string };
}) {
  const o = linha.ocorrencia;
  return (
    <Link to={para} className="o-card o-card--interactive residente__alvo">
      <span className="o-card__body residente__item manutencao__cartao">
        <span className="residente__icone" aria-hidden="true">
          <Icone nome={o.tipo === "problema" ? "wrench" : "sparkles"} tamanho={24} />
        </span>
        <span className="residente__texto">
          <span className="residente__nome">{o.assunto}</span>
          <span className="o-caption">{ondeEQuem(linha)}</span>
        </span>
        <span className="contratos__fase">
          <EtiquetaDoCartao etiqueta={etiquetaDaOcorrencia(o)} />
          <span className="o-caption legenda-de-valor">{haQuantoChegou(o, hoje)}</span>
        </span>
        <Icone nome="chevronRight" className="residente__seta" />
      </span>
    </Link>
  );
}
