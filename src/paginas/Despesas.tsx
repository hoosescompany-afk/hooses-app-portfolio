import { useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { Pagina } from "./Pagina";
import { EstadoVazio } from "../componentes/EstadoVazio";
import { Tabela } from "../componentes/Tabela";
import type { Coluna, Ordem } from "../componentes/Tabela";
import { Seletor } from "../componentes/Seletor";
import { FiltroEmMenu, ListaDeOpcoes } from "../componentes/FiltroEmMenu";
import { BotaoDosFiltros, FiltrosAplicados, FolhaDeFiltros, SeccaoDeFiltro } from "../componentes/Filtros";
import { CampoDePesquisa } from "../componentes/CampoDePesquisa";
import { Indicadores } from "../componentes/Indicadores";
import { FolhaDaDespesa } from "../componentes/FolhaDaDespesa";
import type { ModoDaFolhaDaDespesa } from "../componentes/FolhaDaDespesa";
import { FichaDaDespesa } from "../componentes/FichaDaDespesa";
import type { AbertaNaFicha } from "../componentes/FichaDaDespesa";
import { Icone } from "../lib/Icone";
import { ECRA_ESTREITO, useMediaQuery } from "../lib/ecra";
import { contagem, data, diaEMes, euros, nomeDoMes, percentagem } from "../lib/formato";
import { useGestao } from "../gestao/dados";
import {
  contarOpcoes, encontraPalavras, ordemDoEndereco, ordemParaOEndereco, palavrasDe, resumoDaEscolha,
  useFiltrosNoEndereco,
} from "../gestao/filtros";
import {
  FILTROS_DE_CATEGORIA, FILTROS_DE_QUEM_PAGA, despesasEPrestacoesDoMes, eRegular, linhasDeDespesas, ondeDaDespesa,
  passaEmQuemPaga, passaNaCategoria, prestacaoPeloId, quemPagaPorExtenso, subtituloDasDespesas, textoDaPesquisa, totalDe,
  vezesNoMes,
} from "../gestao/despesas";
import type { LinhaDeDespesa } from "../gestao/despesas";
import { creditosDaCasa } from "../gestao/casas";
import { lerDespesas, useDespesas } from "../despesas/loja";
import { categoriaDe, lancamentos, resumoDaRegular } from "../despesas/modelo";
import { useCreditos } from "../creditos/loja";
import { estadoDoCredito, prestacaoNoMes, resumoDoCredito, semAsQuePassaram, terminouAte } from "../creditos/modelo";
import type { CategoriaDeDespesa, QuemPaga } from "../despesas/modelo";
import "../app/despesas.css";
import "../app/utilizacao-da-gestao.css";
import { nomeDaGestora } from "../organizacao/gestora";

/** A ordem com que a tabela abre, e que não se escreve no endereço: do dia mais
 *  recente para trás, a da lista de cartões. */
const ORDEM_DE_ORIGEM: Ordem = { chave: "dia", sentido: "desc" };

const CRITERIOS = ["casa", "categoria", "quem"] as const;

const eMes = (texto: string | null): texto is string => Boolean(texto && /^\d{4}-(0[1-9]|1[0-2])$/.test(texto));
const mesAoLado = (mes: string, meses: number) => {
  const d = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)) - 1 + meses, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

/** As despesas de todas as casas, mês a mês. Caderno:
 *  `docs/cadernos/2026-10-12-despesas.md`.
 *
 *  **O sítio central das despesas**, como o Bruno pediu, e o único onde se
 *  guardam: o custo registado numa ocorrência é uma linha desta lista, e a
 *  Utilização lê daqui a manutenção e a limpeza. **O mês é o período**, por
 *  cima, e anda com as setas; os números de cima são os do mês, com os filtros.
 *
 *  **O molde é o das outras listas da gestão**: a pesquisa, a casa, a categoria
 *  e quem paga em menus com contagens, a folha de filtros no telemóvel, cartões
 *  por omissão e tabela com `vista=tabela`. Cada linha é uma avulsa ou uma vez
 *  de uma regular — que a app conta sozinha —, e abre a ficha por cima
 *  (`?despesa=`). As regulares, as regras, vivem num cartão por baixo, cada uma
 *  com a sua ficha (`?regular=`). "Nova despesa" pergunta se se repete.
 *
 *  **As prestações dos créditos de cada casa** entram na lista como linhas
 *  calculadas (caderno `2026-10-30-creditos.md`, decisão 6), da categoria
 *  Créditos, do senhorio: somam nos totais e filtram-se como as outras, e a ficha
 *  delas é só de leitura (`?despesa=credito:<crédito>@<mês>`, que abre também de
 *  outro mês). Os créditos escrevem-se na ficha da casa, e o cartão das regulares
 *  lista-os à parte, cada um a levar lá. As regulares que passaram para um
 *  crédito escondem-se das linhas e dos totais (`semAsQuePassaram`), como nos
 *  Relatórios, e o cartão lista-as no fim, "Já não conta", com a ficha delas só
 *  para as apagar. */
export function Despesas() {
  const gestao = useGestao();
  const filtros = useFiltrosNoEndereco(CRITERIOS);
  const [parametros, setParametros] = useSearchParams();
  const local = useLocation();
  const estreito = useMediaQuery(ECRA_ESTREITO);
  const creditos = useCreditos();
  const todas = useDespesas();
  /* As regulares que passaram para um crédito deixam de contar aqui, como nos
     Relatórios: contava-se a mesma prestação duas vezes. Continuam a abrir-se
     (`todas`), à parte, para se poderem apagar. */
  const juncao = semAsQuePassaram(todas, creditos);
  const [aEditar, setAEditar] = useState<ModoDaFolhaDaDespesa | null>(null);
  const [frase, setFrase] = useState<string | null>(null);
  const [aFiltrar, setAFiltrar] = useState(false);
  const campo = useRef<HTMLInputElement>(null);

  if (!gestao) return null;
  /* Uma despesa é sempre de uma casa: sem nenhuma, a "Nova despesa" abria uma
     folha que não gravava nem dizia porquê. */
  if (gestao.casas.length === 0) {
    return (
      <Pagina titulo="Despesas" subtitulo="Ainda sem casas">
        <EstadoVazio titulo="As despesas" ligacao={<Link className="o-btn o-btn--secondary" to="/casas">Ir às Casas</Link>}>
          <p>
            Uma despesa é de uma casa: a limpeza, as reparações, os seguros e as obras. Registam-se aqui, avulsas ou
            regulares, e quem paga é o senhorio por omissão. Começa com a primeira casa.
          </p>
        </EstadoVazio>
      </Pagina>
    );
  }

  function mudar(mudancas: Record<string, string | null>, substituir = false) {
    setParametros((actuais) => {
      const novos = new URLSearchParams(actuais);
      for (const [chave, valor] of Object.entries(mudancas)) {
        if (valor) novos.set(chave, valor);
        else novos.delete(chave);
      }
      return novos;
    }, { replace: substituir });
  }

  const hoje = gestao.hoje;
  const mesDeHoje = hoje.slice(0, 7);
  const mes = eMes(parametros.get("mes")) ? parametros.get("mes")! : mesDeHoje;
  const linhas = despesasEPrestacoesDoMes(juncao, creditos, mes, hoje, gestao);

  /* Os critérios: a casa só com mais de uma, como nas outras listas. */
  const casas = gestao.casas.length > 1 ? gestao.casas.map((c) => ({ id: c.id, nome: c.nome })) : [];
  const casasEscolhidas = filtros.escolhidos("casa", casas);
  const categorias = filtros.escolhidos("categoria", FILTROS_DE_CATEGORIA) as CategoriaDeDespesa[];
  const quem = filtros.escolhidos("quem", FILTROS_DE_QUEM_PAGA) as QuemPaga[];
  const procuradas = palavrasDe(filtros.procura);
  const emCartoes = estreito || filtros.ler("vista") !== "tabela";

  const naCasa = (l: LinhaDeDespesa) => casasEscolhidas.length === 0 || casasEscolhidas.includes(l.casa.id);
  const naCategoria = (l: LinhaDeDespesa) => categorias.length === 0 || categorias.some((c) => passaNaCategoria(l, c));
  const emQuem = (l: LinhaDeDespesa) => quem.length === 0 || quem.some((q) => passaEmQuemPaga(l, q));
  const naPesquisa = (l: LinhaDeDespesa) => procuradas.length === 0 || encontraPalavras(textoDaPesquisa(l), procuradas);
  const visiveis = linhas.filter((l) => naCasa(l) && naCategoria(l) && emQuem(l) && naPesquisa(l));
  const filtrado = casasEscolhidas.length + categorias.length + quem.length > 0 || procuradas.length > 0;
  const filtrosActivos = casasEscolhidas.length + categorias.length + quem.length;
  const resultado = filtrado ? `${visiveis.length} de ${contagem(linhas.length, "despesa", "despesas")}` : null;

  const semCasa = linhas.filter((l) => naCategoria(l) && emQuem(l) && naPesquisa(l));
  const semCategoria = linhas.filter((l) => naCasa(l) && emQuem(l) && naPesquisa(l));
  const semQuem = linhas.filter((l) => naCasa(l) && naCategoria(l) && naPesquisa(l));
  const listaDasCasas = (
    <ListaDeOpcoes
      rotulo="Casa" opcoes={contarOpcoes(casas, semCasa, (l, id) => l.casa.id === id)} escolhidas={casasEscolhidas}
      aoMudar={(ids) => filtros.escolher("casa", ids)} unidade={["despesa", "despesas"]}
      todas={{ nome: "Todas", conta: semCasa.length }}
    />
  );
  const listaDasCategorias = (
    <ListaDeOpcoes
      rotulo="Categoria" opcoes={contarOpcoes(FILTROS_DE_CATEGORIA, semCategoria, passaNaCategoria)} escolhidas={categorias}
      aoMudar={(ids) => filtros.escolher("categoria", ids)} unidade={["despesa", "despesas"]}
      todas={{ nome: "Todas", conta: semCategoria.length }}
    />
  );
  const listaDeQuem = (
    <ListaDeOpcoes
      rotulo="Quem paga" opcoes={contarOpcoes(FILTROS_DE_QUEM_PAGA, semQuem, passaEmQuemPaga)} escolhidas={quem}
      aoMudar={(ids) => filtros.escolher("quem", ids)} unidade={["despesa", "despesas"]}
      todas={{ nome: "Todos", conta: semQuem.length }}
    />
  );
  const etiquetas = [
    ...filtros.etiquetas("casa", casasEscolhidas, casas),
    ...filtros.etiquetas("categoria", categorias, FILTROS_DE_CATEGORIA),
    ...filtros.etiquetas("quem", quem, FILTROS_DE_QUEM_PAGA),
  ];

  /* Os números do mês, com os filtros. */
  const doMes = totalDe(visiveis);
  const doSenhorio = totalDe(visiveis, (l) => l.lancamento.quemPaga === "senhorio");
  const dosInquilinos = totalDe(visiveis, (l) => l.lancamento.quemPaga === "inquilino");
  const regulares = totalDe(visiveis, eRegular);

  /* As regulares das casas desta gestão, com o filtro da casa: as que ainda
     contam primeiro, e as terminadas no fim. */
  const regras = juncao.regulares
    .filter((r) => gestao.casas.some((c) => c.id === r.casaId) && (casasEscolhidas.length === 0 || casasEscolhidas.includes(r.casaId)))
    .sort((a, b) => Number(Boolean(a.ate && a.ate < hoje)) - Number(Boolean(b.ate && b.ate < hoje)) || a.descricao.localeCompare(b.descricao));
  /* As regulares que passaram para um crédito, com o mesmo filtro da casa: não
     contam nem somam, e listam-se à parte para se apagarem na ficha de cada uma,
     que é onde as regulares se apagam. */
  const passaram = todas.regulares
    .flatMap((r) => {
      const credito = creditos.find((c) => c.deRegular === r.id);
      return credito ? [{ regular: r, credito }] : [];
    })
    .filter(({ regular: r }) => gestao.casas.some((c) => c.id === r.casaId) && (casasEscolhidas.length === 0 || casasEscolhidas.includes(r.casaId)))
    .sort((a, b) => a.regular.descricao.localeCompare(b.regular.descricao, "pt-PT"));
  /* Os créditos das casas desta gestão, à parte das regras, com o mesmo filtro da
     casa: os que ainda contam primeiro, e os acabados no fim. */
  const creditosDaLista = creditos
    .filter((c) => gestao.casas.some((x) => x.id === c.casaId) && (casasEscolhidas.length === 0 || casasEscolhidas.includes(c.casaId)))
    .sort((a, b) => Number(terminouAte(a, hoje)) - Number(terminouAte(b, hoje)) || a.nome.localeCompare(b.nome, "pt-PT"));

  /* O que a ficha mostra, pelo endereço. Uma despesa de outro mês procura-se
     em todas as avulsas, que uma ligação de uma ocorrência leva-a sem o mês. */
  const idDaDespesa = parametros.get("despesa");
  const idDaRegular = parametros.get("regular");
  let aberta: AbertaNaFicha | null = null;
  if (idDaDespesa) {
    const linha = linhas.find((l) => l.lancamento.id === idDaDespesa)
      ?? prestacaoPeloId(idDaDespesa, creditos, hoje, gestao)
      ?? linhasDeDespesas(
        lancamentos(juncao.despesas.filter((d) => d.id === idDaDespesa), [], "0000-01-01", "9999-12-31", hoje),
        juncao.regulares,
        gestao,
      )[0];
    if (linha) aberta = { tipo: "linha", linha, despesa: juncao.despesas.find((d) => d.id === linha.lancamento.id) };
  } else if (idDaRegular) {
    /* Em todas, e não só nas que contam: uma que passou para um crédito abre-se
       para se apagar, e a ficha diz que já não conta. */
    const regular = todas.regulares.find((r) => r.id === idDaRegular);
    const casa = regular && gestao.casas.find((c) => c.id === regular.casaId);
    if (regular && casa) {
      const contrato = regular.contratoId ? gestao.contratos.find((c) => c.contrato.id === regular.contratoId) : undefined;
      const passouPara = creditos.find((c) => c.deRegular === regular.id);
      aberta = {
        tipo: "regular",
        regular,
        casa: casa.nome,
        onde: ondeDaDespesa(regular, gestao),
        quem: quemPagaPorExtenso(regular.quemPaga, contrato && { nomes: contrato.titulares.map((t) => t.nome) }, nomeDaGestora(gestao.entidadeGestora)),
        ...(passouPara ? { passouPara: passouPara.nome } : {}),
      };
    }
  }
  const comParametro = (chave: string, valor: string) => {
    const novos = new URLSearchParams(local.search);
    novos.delete("despesa");
    novos.delete("regular");
    novos.set(chave, valor);
    return { pathname: local.pathname, search: `?${novos}` };
  };

  const colunas: Coluna<LinhaDeDespesa>[] = [
    {
      chave: "dia", titulo: "Dia", numerica: true, celula: (l) => diaEMes(l.lancamento.data),
      ordenar: (a, b) => a.lancamento.data.localeCompare(b.lancamento.data),
    },
    {
      chave: "despesa", titulo: "Despesa",
      celula: (l) => (l.lancamento.naoFeita ? <s>{l.lancamento.descricao}</s> : l.lancamento.descricao),
    },
    { chave: "categoria", titulo: "Categoria", celula: (l) => categoriaDe(l.lancamento.categoria).nome },
    { chave: "casa", titulo: "Casa", celula: (l) => l.casa.nome },
    { chave: "onde", titulo: "Onde", celula: (l) => l.onde },
    { chave: "quem", titulo: "Quem paga", celula: (l) => l.quem },
    {
      chave: "valor", titulo: "Valor", numerica: true,
      celula: (l) => (l.lancamento.naoFeita ? <span className="o-table__muted">Não feita</span> : euros(l.lancamento.valor)),
      ordenar: (a, b) => a.lancamento.valor - b.lancamento.valor,
    },
  ];

  const ordenaveis = colunas.filter((c) => c.ordenar).map((c) => c.chave);
  const ordem = ordemDoEndereco(filtros.ler("ordem"), ordenaveis) ?? ORDEM_DE_ORIGEM;
  const ordenar = (nova: Ordem) => {
    const deOrigem = nova.chave === ORDEM_DE_ORIGEM.chave && nova.sentido === ORDEM_DE_ORIGEM.sentido;
    filtros.mudar("ordem", deOrigem ? null : ordemParaOEndereco(nova), true);
  };

  const vazia = filtrado ? "Nenhuma despesa com estes filtros." : `Nenhuma despesa em ${nomeDoMes(mes).toLowerCase()}.`;

  return (
    <Pagina
      titulo="Despesas"
      subtitulo={subtituloDasDespesas(mes, linhas)}
      acoes={(
        <button type="button" className="o-btn o-btn--primary" onClick={() => setAEditar({ tipo: "nova" })}>
          <Icone nome="plus" tamanho={20} />
          Nova despesa
        </button>
      )}
    >
      <div className="despesas__mes">
        <button type="button" className="o-cal__nav" aria-label="Mês anterior" onClick={() => mudar({ mes: mesAoLado(mes, -1) })}>
          <Icone nome="chevronLeft" tamanho={20} />
        </button>
        <h2 className="grafico__titulo" aria-live="polite">{nomeDoMes(mes)} de {mes.slice(0, 4)}</h2>
        <button
          type="button" className="o-cal__nav" aria-label="Mês seguinte"
          onClick={() => { const m = mesAoLado(mes, 1); mudar({ mes: m === mesDeHoje ? null : m }); }}
        >
          <Icone nome="chevronRight" tamanho={20} />
        </button>
        {mes !== mesDeHoje && (
          <button type="button" className="o-btn o-btn--ghost" onClick={() => mudar({ mes: null })}>Este mês</button>
        )}
      </div>

      <Indicadores
        itens={[
          { icone: "receipt", etiqueta: "Total do mês", valor: euros(doMes), legenda: contagem(visiveis.filter((l) => !l.lancamento.naoFeita).length, "despesa", "despesas") },
          { icone: "key", etiqueta: "Do senhorio", valor: euros(doSenhorio), legenda: doMes > 0 ? `${percentagem(doSenhorio / doMes)} do total` : null },
          { icone: "user", etiqueta: "Dos inquilinos", valor: euros(dosInquilinos), legenda: doMes > 0 ? `${percentagem(dosInquilinos / doMes)} do total` : null },
          { icone: "refresh", etiqueta: "Regulares", valor: euros(regulares), legenda: doMes > 0 ? `${percentagem(regulares / doMes)} do total` : null },
        ]}
      />

      <div className="o-filterbar">
        <div className="o-filterbar__controls">
          <CampoDePesquisa
            campo={campo}
            rotulo="Pesquisar descrição, fornecedor, sítio, casa ou categoria"
            valor={filtros.procura}
            aoMudar={filtros.procurar}
          />
          {!estreito && casas.length > 0 && (
            <FiltroEmMenu rotulo="Casa" icone="building" aoAbrir={filtros.novaAbertura} resumo={resumoDaEscolha(casasEscolhidas, casas, ["casa", "casas"])}>
              {listaDasCasas}
            </FiltroEmMenu>
          )}
          {!estreito && (
            <FiltroEmMenu rotulo="Categoria" icone="layers" aoAbrir={filtros.novaAbertura} resumo={resumoDaEscolha(categorias, FILTROS_DE_CATEGORIA, ["categoria", "categorias"])}>
              {listaDasCategorias}
            </FiltroEmMenu>
          )}
          {!estreito && (
            <FiltroEmMenu rotulo="Quem paga" icone="euro" aoAbrir={filtros.novaAbertura} resumo={resumoDaEscolha(quem, FILTROS_DE_QUEM_PAGA, ["pagador", "pagadores"])}>
              {listaDeQuem}
            </FiltroEmMenu>
          )}
          {estreito && (
            <BotaoDosFiltros activos={filtrosActivos} aoAbrir={() => { filtros.novaAbertura(); setAFiltrar(true); }} />
          )}
          {!estreito && (
            <Seletor
              rotulo="Vista"
              classe="quartos__vista"
              opcoes={[{ id: null, nome: "Cartões" }, { id: "tabela", nome: "Tabela" }]}
              escolhida={emCartoes ? null : "tabela"}
              aoEscolher={(id, pelasSetas) => filtros.mudar("vista", id, pelasSetas)}
            />
          )}
        </div>
        <FiltrosAplicados resultado={resultado} etiquetas={etiquetas} aoLimpar={filtros.limparFiltros} campo={campo} />
      </div>

      {emCartoes ? (
        visiveis.length === 0 ? (
          <p className="o-caption">{vazia}</p>
        ) : (
          <div className="residente__lista quartos__cartoes o-stagger o-stagger--fade">
            {visiveis.map((l) => (
              <CartaoDaDespesa
                key={l.lancamento.id}
                linha={l}
                comCasa={gestao.casas.length > 1}
                para={comParametro("despesa", l.lancamento.id)}
              />
            ))}
          </div>
        )
      ) : (
        <Tabela
          linhas={visiveis}
          colunas={colunas}
          chave={(l) => l.lancamento.id}
          legenda="Despesas"
          ordem={ordem}
          aoOrdenar={ordenar}
          vazio={<p className="o-caption">{vazia}</p>}
          aoAbrir={(l) => mudar({ despesa: l.lancamento.id, regular: null })}
          rotuloDaLinha={(l) => `Abrir a despesa ${l.lancamento.descricao}`}
        />
      )}

      <section className="o-card">
        <div className="o-card__body painel__cartao">
          <div className="grafico__titulos">
            <h2 className="grafico__titulo">Despesas regulares</h2>
            <p className="o-caption grafico__subtitulo">
              Contam-se sozinhas, vez a vez. Uma vez que não aconteça marca-se na lista; os créditos mudam-se na ficha da casa.
            </p>
          </div>
          {regras.length === 0 && creditosDaLista.length === 0 ? (
            <p className="o-caption painel__vazio">Nenhuma. Uma despesa nova que se repete aparece aqui.</p>
          ) : regras.length === 0 ? null : (
            <ul className="consumos__conta painel__lista uso__lista">
              {regras.map((r) => {
                const terminada = Boolean(r.ate && r.ate < hoje);
                const noMes = vezesNoMes(r, mes, hoje);
                const casa = gestao.casas.find((c) => c.id === r.casaId);
                return (
                  <li key={r.id}>
                    <Link className="residente__alvo residente__item uso__linha uso__linha--ligacao" to={comParametro("regular", r.id)}>
                      <span className="residente__icone uso__icone" aria-hidden="true">
                        <Icone nome={categoriaDe(r.categoria).icone} tamanho={20} />
                      </span>
                      <span className="residente__texto">
                        <span className="uso__titulo">{r.descricao}</span>
                        <span className="o-caption">{[resumoDaRegular(r), casa?.nome].filter(Boolean).join(" · ")}</span>
                      </span>
                      <span className="uso__direita">
                        {terminada ? (
                          <span className="o-badge">Terminada</span>
                        ) : (
                          <>
                            <span className="uso__hora">{noMes.feitas} de {noMes.previstas}</span>
                            <span className="o-caption legenda-de-valor">em {nomeDoMes(mes).toLowerCase()}</span>
                          </>
                        )}
                      </span>
                      <Icone nome="chevronRight" tamanho={16} className="residente__seta" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          {/* Os créditos à parte: as prestações deles contam-se sozinhas, e
              escrevem-se, terminam-se e apagam-se na ficha da casa. */}
          {creditosDaLista.length > 0 && (
            <>
              <h3 className="o-overline">Créditos</h3>
              <ul className="consumos__conta painel__lista uso__lista">
                {creditosDaLista.map((c) => {
                  const estado = estadoDoCredito(c, hoje);
                  /* A deste mês, mesmo que o dia dela ainda não tenha chegado:
                     então diz que está por chegar, e a lista ainda não a conta. */
                  const noMes = prestacaoNoMes(c, mes);
                  const casa = gestao.casas.find((x) => x.id === c.casaId);
                  return (
                    <li key={c.id}>
                      <Link className="residente__alvo residente__item uso__linha uso__linha--ligacao" to={creditosDaCasa(c.casaId)}>
                        <span className="residente__icone uso__icone" aria-hidden="true">
                          <Icone nome="creditCard" tamanho={20} />
                        </span>
                        <span className="residente__texto">
                          <span className="uso__titulo">{c.nome}</span>
                          <span className="o-caption">{[resumoDoCredito(c), casa?.nome].filter(Boolean).join(" · ")}</span>
                        </span>
                        <span className="uso__direita">
                          {estado ? (
                            <span className="o-badge">{estado}</span>
                          ) : noMes ? (
                            <>
                              <span className="uso__hora">{euros(noMes.valor)}</span>
                              <span className="o-caption legenda-de-valor">
                                a {diaEMes(noMes.dia)}{noMes.dia > hoje ? ", por chegar" : ""}
                              </span>
                            </>
                          ) : (
                            /* Uma frase sozinha, sem valor por cima: é texto
                               de apoio, e não uma legenda de valor. */
                            <span className="o-caption">Sem prestação em {nomeDoMes(mes).toLowerCase()}</span>
                          )}
                        </span>
                        <Icone nome="chevronRight" tamanho={16} className="residente__seta" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          {/* As regulares que passaram para um crédito: já não contam, que a
              prestação se conta do crédito, e apagam-se na ficha de cada uma. */}
          {passaram.length > 0 && (
            <>
              <h3 className="o-overline">Passaram para os créditos</h3>
              <ul className="consumos__conta painel__lista uso__lista">
                {passaram.map(({ regular: r, credito }) => {
                  const casa = gestao.casas.find((c) => c.id === r.casaId);
                  return (
                    <li key={r.id}>
                      <Link className="residente__alvo residente__item uso__linha uso__linha--ligacao" to={comParametro("regular", r.id)}>
                        <span className="residente__icone uso__icone" aria-hidden="true">
                          <Icone nome={categoriaDe(r.categoria).icone} tamanho={20} />
                        </span>
                        <span className="residente__texto">
                          <span className="uso__titulo">{r.descricao}</span>
                          <span className="o-caption">{[`No crédito ${credito.nome}`, casa?.nome].filter(Boolean).join(" · ")}</span>
                        </span>
                        <span className="uso__direita">
                          <span className="o-badge">Já não conta</span>
                        </span>
                        <Icone nome="chevronRight" tamanho={16} className="residente__seta" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      </section>

      <FolhaDaDespesa
        aberta={aEditar !== null}
        aoFechar={() => setAEditar(null)}
        modo={aEditar ?? { tipo: "nova" }}
        gestao={gestao}
        aoGuardar={(feito) => {
          setAEditar(null);
          setFrase(feito.frase);
          if (feito.regularId) {
            mudar({ regular: feito.regularId, despesa: null });
          } else if (feito.despesaId) {
            /* Da loja, e não da junção deste render, que ainda não a tem. */
            const d = lerDespesas().despesas.find((x) => x.id === feito.despesaId);
            mudar({ despesa: feito.despesaId, regular: null, ...(d ? { mes: d.data.slice(0, 7) === mesDeHoje ? null : d.data.slice(0, 7) } : {}) });
          }
        }}
      />

      {/* Os pop-ups não se empilham: a ficha esconde-se enquanto a folha está
          aberta, e volta quando ela fecha, já com o que mudou. */}
      <FichaDaDespesa
        aberta={aEditar ? null : aberta}
        frase={frase}
        hoje={hoje}
        aoFechar={() => { setFrase(null); mudar({ despesa: null, regular: null }); }}
        aoEditar={(o) => setAEditar("despesa" in o ? { tipo: "despesa", despesa: o.despesa } : { tipo: "regular", regular: o.regular })}
        aoVerRegra={(id) => { setFrase(null); mudar({ regular: id, despesa: null }); }}
      />

      <FolhaDeFiltros
        aberta={aFiltrar && estreito}
        aoFechar={() => setAFiltrar(false)}
        resultado={resultado}
        activos={filtrosActivos}
        visiveis={visiveis.length}
        unidade={["despesa", "despesas"]}
        aoLimpar={filtros.limparEscolhas}
      >
        {casas.length > 0 && <SeccaoDeFiltro titulo="Casa">{listaDasCasas}</SeccaoDeFiltro>}
        <SeccaoDeFiltro titulo="Categoria">{listaDasCategorias}</SeccaoDeFiltro>
        <SeccaoDeFiltro titulo="Quem paga">{listaDeQuem}</SeccaoDeFiltro>
      </FolhaDeFiltros>
    </Pagina>
  );
}

/** Uma despesa na lista: o azulejo da categoria, o que foi, onde e quem paga
 *  quando não é o senhorio, e à direita o valor com o dia por baixo. Uma vez
 *  não feita fica riscada, com a etiqueta. */
function CartaoDaDespesa({ linha, comCasa, para }: {
  linha: LinhaDeDespesa;
  comCasa: boolean;
  para: { pathname: string; search: string };
}) {
  const l = linha.lancamento;
  const partes = [
    linha.onde,
    comCasa ? linha.casa.nome : null,
    l.regularId ? "Regular" : null,
    linha.doCredito ? (linha.doCredito.de ? `Prestação ${linha.doCredito.numero} de ${linha.doCredito.de}` : "Prestação") : null,
    l.quemPaga !== "senhorio" ? `Paga ${linha.quem}` : null,
  ].filter(Boolean);
  return (
    <Link to={para} className={`o-card o-card--interactive residente__alvo${l.naoFeita ? " despesa--nao-feita" : ""}`}>
      <span className="o-card__body residente__item despesa__cartao">
        <span className="residente__icone" aria-hidden="true">
          <Icone nome={categoriaDe(l.categoria).icone} tamanho={24} />
        </span>
        <span className="residente__texto">
          <span className="residente__nome">{l.descricao}</span>
          <span className="o-caption">{partes.join(" · ")}</span>
        </span>
        <span className="contratos__fase">
          {l.naoFeita ? <span className="o-badge">Não feita</span> : <span className="despesa__valor">{euros(l.valor)}</span>}
          <span className="o-caption legenda-de-valor">{data(l.data)}</span>
        </span>
        <Icone nome="chevronRight" className="residente__seta" />
      </span>
    </Link>
  );
}
