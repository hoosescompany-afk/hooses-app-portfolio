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
import { FolhaDaReceita } from "../componentes/FolhaDaReceita";
import { FichaDaReceita } from "../componentes/FichaDaReceita";
import { Icone } from "../lib/Icone";
import { ECRA_ESTREITO, useMediaQuery } from "../lib/ecra";
import { contagem, diaEMes, euros, nomeDoMes } from "../lib/formato";
import { useGestao } from "../gestao/dados";
import {
  contarOpcoes, encontraPalavras, ordemDoEndereco, ordemParaOEndereco, palavrasDe, resumoDaEscolha,
  useFiltrosNoEndereco,
} from "../gestao/filtros";
import {
  FILTROS_DE_ESTADO, FILTROS_DE_TIPO, caucoesDoCartao, deQuem, diaDaLinha, emAtrasoDe, legendaDaLinha, passaNoEstado,
  passaNoTipo, receitasDoMes, recebidoDe, retidoNaFonteDe, subtituloDasReceitas, textoDaPesquisa, tituloDaLinha,
} from "../gestao/receitas";
import type { CaucaoDoCartao, FiltroDeEstado, FiltroDeTipo, LinhaDeReceita } from "../gestao/receitas";
import { useReceitas } from "../receitas/loja";
import { categoriaDaReceita } from "../receitas/modelo";
import type { ReceitaAvulsa } from "../receitas/modelo";
import { useMarcasDosPagamentos } from "../pagamentos/loja";
import { mesAoLado } from "../gestao/periodos";
import { CAUCAO_POR_CONFIRMAR, ESTADOS_DO_CONTRATO, fichaDoContrato } from "../gestao/contratos";
import "../app/despesas.css";
import "../app/utilizacao-da-gestao.css";

const ORDEM_DE_ORIGEM: Ordem = { chave: "dia", sentido: "desc" };
const CRITERIOS = ["casa", "tipo", "estado"] as const;
const eMes = (texto: string | null): texto is string => Boolean(texto && /^\d{4}-(0[1-9]|1[0-2])$/.test(texto));

/** As receitas de todas as casas, mês a mês. Caderno
 *  `docs/cadernos/2026-10-12-receitas.md`.
 *
 *  **As mensalidades contam-se sozinhas**, pagas até ao dia de vencimento, pela
 *  regra (`pagamentos/regra.ts`); o gestor marca a excepção — "Em atraso" — e,
 *  quando o atrasado paga, "Recebida", na ficha de cada uma. **As receitas
 *  avulsas** — um reembolso, o estacionamento, a lavandaria, uma multa —
 *  registam-se só aqui ("Nova receita"). **As cauções** vivem num cartão à parte
 *  e não contam, menos a parte que se retém, que entra como receita, numa linha
 *  por espécie: como renda, com comissão, e sem ela (`caucoesRetidasDe`). O
 *  cartão mostra as por confirmar e as por devolver, e as recebidas e
 *  devolvidas no mês, e cada uma leva à ficha do contrato, onde a caução se
 *  regista e se liquida (caderno do terminar e renovar, secção 4).
 *
 *  O molde é o das Despesas: o mês por cima, com as setas, os indicadores, a
 *  pesquisa, a casa, o tipo e o estado em menus, os cartões ou a tabela, e a
 *  ficha por cima (`?receita=`). Abre no mês corrente, que é onde se marcam os
 *  atrasos; um mês por vir não se pede. */
export function Receitas() {
  const gestao = useGestao();
  const filtros = useFiltrosNoEndereco(CRITERIOS);
  const [parametros, setParametros] = useSearchParams();
  const local = useLocation();
  const estreito = useMediaQuery(ECRA_ESTREITO);
  const avulsas = useReceitas();
  const marcas = useMarcasDosPagamentos();
  const [aEditar, setAEditar] = useState<{ receita: ReceitaAvulsa | null } | null>(null);
  const [frase, setFrase] = useState<string | null>(null);
  const [aFiltrar, setAFiltrar] = useState(false);
  const campo = useRef<HTMLInputElement>(null);

  if (!gestao) return null;
  /* Uma receita é sempre de uma casa: sem nenhuma, a "Nova receita" abria uma
     folha que não gravava nem dizia porquê. */
  if (gestao.casas.length === 0) {
    return (
      <Pagina titulo="Receitas" subtitulo="Ainda sem casas">
        <EstadoVazio titulo="As receitas" cena="rendas" ligacao={<Link className="o-btn o-btn--secondary" to="/casas">Ir às Casas</Link>}>
          <p>
            As mensalidades aparecem aqui a partir do primeiro contrato, e contam-se pagas até ao dia 8: marca-se só
            quem se atrasa. Também se registam as receitas avulsas de cada casa, como um reembolso ou a lavandaria.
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

  const { hoje } = gestao;
  const mesDeHoje = hoje.slice(0, 7);
  const pedido = parametros.get("mes");
  const mes = eMes(pedido) && pedido <= mesDeHoje ? pedido : mesDeHoje;
  const linhas = receitasDoMes(gestao, avulsas, marcas, mes)
    .sort((a, b) => diaDaLinha(b).localeCompare(diaDaLinha(a)));

  const casas = gestao.casas.length > 1 ? gestao.casas.map((c) => ({ id: c.id, nome: c.nome })) : [];
  const casasEscolhidas = filtros.escolhidos("casa", casas);
  const tipos = filtros.escolhidos("tipo", FILTROS_DE_TIPO) as FiltroDeTipo[];
  const estados = filtros.escolhidos("estado", FILTROS_DE_ESTADO) as FiltroDeEstado[];
  const procuradas = palavrasDe(filtros.procura);
  const emCartoes = estreito || filtros.ler("vista") !== "tabela";

  const naCasa = (l: LinhaDeReceita) => casasEscolhidas.length === 0 || casasEscolhidas.includes(l.casa.id);
  const noTipo = (l: LinhaDeReceita) => tipos.length === 0 || tipos.some((t) => passaNoTipo(l, t));
  const noEstado = (l: LinhaDeReceita) => estados.length === 0 || estados.some((e) => passaNoEstado(l, e));
  const naPesquisa = (l: LinhaDeReceita) => procuradas.length === 0 || encontraPalavras(textoDaPesquisa(l), procuradas);
  const visiveis = linhas.filter((l) => naCasa(l) && noTipo(l) && noEstado(l) && naPesquisa(l));
  const filtrosActivos = casasEscolhidas.length + tipos.length + estados.length;
  const filtrado = filtrosActivos > 0 || procuradas.length > 0;
  const resultado = filtrado ? `${visiveis.length} de ${contagem(linhas.length, "receita", "receitas")}` : null;

  const semCasa = linhas.filter((l) => noTipo(l) && noEstado(l) && naPesquisa(l));
  const semTipo = linhas.filter((l) => naCasa(l) && noEstado(l) && naPesquisa(l));
  const semEstado = linhas.filter((l) => naCasa(l) && noTipo(l) && naPesquisa(l));
  const listaDasCasas = (
    <ListaDeOpcoes
      rotulo="Casa" opcoes={contarOpcoes(casas, semCasa, (l, id) => l.casa.id === id)} escolhidas={casasEscolhidas}
      aoMudar={(ids) => filtros.escolher("casa", ids)} unidade={["receita", "receitas"]}
      todas={{ nome: "Todas", conta: semCasa.length }}
    />
  );
  const listaDosTipos = (
    <ListaDeOpcoes
      rotulo="Tipo" opcoes={contarOpcoes(FILTROS_DE_TIPO, semTipo, passaNoTipo)} escolhidas={tipos}
      aoMudar={(ids) => filtros.escolher("tipo", ids)} unidade={["receita", "receitas"]}
      todas={{ nome: "Todos", conta: semTipo.length }}
    />
  );
  const listaDosEstados = (
    <ListaDeOpcoes
      rotulo="Estado" opcoes={contarOpcoes(FILTROS_DE_ESTADO, semEstado, passaNoEstado)} escolhidas={estados}
      aoMudar={(ids) => filtros.escolher("estado", ids)} unidade={["receita", "receitas"]}
      todas={{ nome: "Todos", conta: semEstado.length }}
    />
  );
  const etiquetas = [
    ...filtros.etiquetas("casa", casasEscolhidas, casas),
    ...filtros.etiquetas("tipo", tipos, FILTROS_DE_TIPO),
    ...filtros.etiquetas("estado", estados, FILTROS_DE_ESTADO),
  ];

  /* Os números do mês, com os filtros. */
  const mensalidades = visiveis.filter((l) => l.tipo === "mensalidade");
  const recebidas = mensalidades.filter((l) => l.tipo === "mensalidade" && l.estado === "recebida");
  const atrasadas = mensalidades.filter((l) => l.tipo === "mensalidade" && l.estado === "atraso");
  const outras = visiveis.filter((l) => l.tipo !== "mensalidade");
  /* O recebido é o que entrou no banco; o que as empresas retiveram na fonte
     diz-se à parte, na legenda (caderno da empresa arrendatária, decisão 6). */
  const retido = retidoNaFonteDe(visiveis);

  const aberta = linhas.find((l) => l.id === parametros.get("receita")) ?? null;
  const comParametro = (valor: string) => {
    const novos = new URLSearchParams(local.search);
    novos.set("receita", valor);
    return { pathname: local.pathname, search: `?${novos}` };
  };

  const colunas: Coluna<LinhaDeReceita>[] = [
    {
      chave: "dia", titulo: "Dia", numerica: true,
      celula: (l) => (l.tipo === "mensalidade" && !l.pagamento.data ? "—" : diaEMes(diaDaLinha(l))),
      ordenar: (a, b) => diaDaLinha(a).localeCompare(diaDaLinha(b)),
    },
    { chave: "receita", titulo: "Receita", celula: (l) => tituloDaLinha(l, false) },
    { chave: "casa", titulo: "Casa", celula: (l) => l.casa.nome },
    { chave: "de", titulo: "De quem", celula: (l) => (l.tipo === "avulsa" ? (l.contrato ? deQuem(l.contrato) : "—") : deQuem(l.contrato)) },
    { chave: "estado", titulo: "Estado", celula: (l) => <Estado linha={l} /> },
    {
      chave: "valor", titulo: "Valor", numerica: true, celula: (l) => euros(l.valor),
      ordenar: (a, b) => a.valor - b.valor,
    },
  ];
  const ordenaveis = colunas.filter((c) => c.ordenar).map((c) => c.chave);
  const ordem = ordemDoEndereco(filtros.ler("ordem"), ordenaveis) ?? ORDEM_DE_ORIGEM;
  const ordenar = (nova: Ordem) => {
    const deOrigem = nova.chave === ORDEM_DE_ORIGEM.chave && nova.sentido === ORDEM_DE_ORIGEM.sentido;
    filtros.mudar("ordem", deOrigem ? null : ordemParaOEndereco(nova), true);
  };
  const vazia = filtrado ? "Nenhuma receita com estes filtros." : `Nenhuma receita em ${nomeDoMes(mes).toLowerCase()}.`;

  /* As cauções: as por confirmar e as por devolver, de todos os meses, e as
     recebidas e devolvidas neste. Nenhuma conta, menos a parte que se retém. */
  const caucoes = caucoesDoCartao(
    gestao.contratos.filter((c) => casasEscolhidas.length === 0 || casasEscolhidas.includes(c.casa.id)), mes,
  );

  return (
    <Pagina
      titulo="Receitas"
      subtitulo={subtituloDasReceitas(mes, linhas)}
      acoes={(
        <button type="button" className="o-btn o-btn--primary" onClick={() => { setFrase(null); setAEditar({ receita: null }); }}>
          <Icone nome="plus" tamanho={20} />
          Nova receita
        </button>
      )}
    >
      <div className="despesas__mes">
        <button type="button" className="o-cal__nav" aria-label="Mês anterior" onClick={() => mudar({ mes: mesAoLado(mes, -1), receita: null })}>
          <Icone nome="chevronLeft" tamanho={20} />
        </button>
        <h2 className="grafico__titulo" aria-live="polite">{nomeDoMes(mes)} de {mes.slice(0, 4)}</h2>
        <button
          type="button" className="o-cal__nav" aria-label="Mês seguinte" disabled={mes >= mesDeHoje}
          onClick={() => { const m = mesAoLado(mes, 1); mudar({ mes: m === mesDeHoje ? null : m, receita: null }); }}
        >
          <Icone nome="chevronRight" tamanho={20} />
        </button>
        {mes !== mesDeHoje && (
          <button type="button" className="o-btn o-btn--ghost" onClick={() => mudar({ mes: null, receita: null })}>Este mês</button>
        )}
      </div>

      <Indicadores
        itens={[
          {
            icone: "euro", etiqueta: "Recebido no mês", valor: euros(recebidoDe(visiveis)),
            legenda: `${contagem(recebidas.length + outras.length, "receita", "receitas")}${retido > 0 ? ` · ${euros(retido)} retidos na fonte` : ""}`,
          },
          { icone: "contract", etiqueta: "Mensalidades", valor: `${recebidas.length} de ${mensalidades.length}`, legenda: "recebidas" },
          {
            icone: "alertCircle", etiqueta: "Em atraso", valor: euros(emAtrasoDe(visiveis)),
            legenda: atrasadas.length > 0 ? contagem(atrasadas.length, "mensalidade", "mensalidades") : "nenhuma",
          },
          { icone: "plusSquare", etiqueta: "Outras receitas", valor: euros(recebidoDe(outras)), legenda: contagem(outras.length, "receita", "receitas") },
        ]}
      />

      <div className="o-filterbar">
        <div className="o-filterbar__controls">
          <CampoDePesquisa
            campo={campo}
            rotulo="Pesquisar quarto, casa, inquilino, empresa ou descrição"
            valor={filtros.procura}
            aoMudar={filtros.procurar}
          />
          {!estreito && casas.length > 0 && (
            <FiltroEmMenu rotulo="Casa" icone="building" aoAbrir={filtros.novaAbertura} resumo={resumoDaEscolha(casasEscolhidas, casas, ["casa", "casas"])}>
              {listaDasCasas}
            </FiltroEmMenu>
          )}
          {!estreito && (
            <FiltroEmMenu rotulo="Tipo" icone="layers" aoAbrir={filtros.novaAbertura} resumo={resumoDaEscolha(tipos, FILTROS_DE_TIPO, ["tipo", "tipos"])}>
              {listaDosTipos}
            </FiltroEmMenu>
          )}
          {!estreito && (
            <FiltroEmMenu rotulo="Estado" icone="checkCircle" aoAbrir={filtros.novaAbertura} resumo={resumoDaEscolha(estados, FILTROS_DE_ESTADO, ["estado", "estados"])}>
              {listaDosEstados}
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
              <CartaoDaReceita key={l.id} linha={l} comCasa={gestao.casas.length > 1} para={comParametro(l.id)} />
            ))}
          </div>
        )
      ) : (
        <Tabela
          linhas={visiveis}
          colunas={colunas}
          chave={(l) => l.id}
          legenda="Receitas"
          ordem={ordem}
          aoOrdenar={ordenar}
          vazio={<p className="o-caption">{vazia}</p>}
          aoAbrir={(l) => mudar({ receita: l.id })}
          rotuloDaLinha={(l) => `Abrir a receita ${tituloDaLinha(l, true)}`}
        />
      )}

      <section className="o-card">
        <div className="o-card__body painel__cartao">
          <div className="grafico__titulos">
            <h2 className="grafico__titulo">Cauções</h2>
            <p className="o-caption grafico__subtitulo">
              Não são receita: devolvem-se. Só a parte que se retém conta, no mês em que se liquida. Registam-se e
              liquidam-se na ficha do contrato.
            </p>
          </div>
          {caucoes.length === 0 ? (
            <p className="o-caption painel__vazio">
              Nenhuma caução por confirmar ou por devolver, nem recebida ou devolvida neste mês.
            </p>
          ) : (
            <ul className="consumos__conta painel__lista uso__lista">
              {caucoes.map((c) => <CaucaoNoCartao key={`${c.tipo}-${c.contrato.contrato.id}`} caucao={c} />)}
            </ul>
          )}
        </div>
      </section>

      <FolhaDaReceita
        aberta={aEditar !== null}
        aoFechar={() => setAEditar(null)}
        receita={aEditar?.receita ?? null}
        gestao={gestao}
        aoGuardar={({ receita, frase: f }) => {
          setAEditar(null);
          setFrase(f);
          mudar({ receita: receita.id, mes: receita.data.slice(0, 7) === mesDeHoje ? null : receita.data.slice(0, 7) });
        }}
      />

      {/* Os pop-ups não se empilham: a ficha esconde-se enquanto a folha está
          aberta, e volta quando ela fecha, já com o que mudou. */}
      <FichaDaReceita
        linha={aEditar ? null : aberta}
        frase={frase}
        hoje={hoje}
        diaDeVencimento={gestao.diaDeVencimento}
        aoFechar={() => { setFrase(null); mudar({ receita: null }); }}
        aoEditar={(receita) => setAEditar({ receita })}
      />

      <FolhaDeFiltros
        aberta={aFiltrar && estreito}
        aoFechar={() => setAFiltrar(false)}
        resultado={resultado}
        activos={filtrosActivos}
        visiveis={visiveis.length}
        unidade={["receita", "receitas"]}
        aoLimpar={filtros.limparEscolhas}
      >
        {casas.length > 0 && <SeccaoDeFiltro titulo="Casa">{listaDasCasas}</SeccaoDeFiltro>}
        <SeccaoDeFiltro titulo="Tipo">{listaDosTipos}</SeccaoDeFiltro>
        <SeccaoDeFiltro titulo="Estado">{listaDosEstados}</SeccaoDeFiltro>
      </FolhaDeFiltros>
    </Pagina>
  );
}

/** O estado de uma linha, numa etiqueta: a mensalidade recebida — ou paga com a
 *  caução, na liquidação dela —, em atraso ou por vencer; as outras entraram. */
function Estado({ linha }: { linha: LinhaDeReceita }) {
  if (linha.tipo !== "mensalidade") return <span className="o-badge o-badge--success">Recebida</span>;
  if (linha.estado === "recebida" && linha.pagamento.abatidoNaCaucao) {
    return <span className="o-badge o-badge--success">Paga com a caução</span>;
  }
  if (linha.estado === "recebida") return <span className="o-badge o-badge--success">Recebida</span>;
  if (linha.estado === "atraso") return <span className="o-badge o-badge--danger">Em atraso</span>;
  return <span className="o-badge">Por vencer</span>;
}

/** Uma receita na lista: o azulejo, o que é, de quem, e à direita o valor com o
 *  estado. Uma mensalidade recebida diz o dia — e, paga com a caução, que foi
 *  com ela —; as outras, a etiqueta. */
function CartaoDaReceita({ linha, comCasa, para }: {
  linha: LinhaDeReceita;
  comCasa: boolean;
  para: { pathname: string; search: string };
}) {
  const icone = linha.tipo === "mensalidade"
    ? (linha.contrato.unidade.tipo === "casa" ? "home" : "bed")
    : linha.tipo === "avulsa" ? categoriaDaReceita(linha.receita.categoria).icone : "safe";
  const recebidaA = linha.tipo === "mensalidade" ? linha.pagamento.data : diaDaLinha(linha);
  const comACaucao = linha.tipo === "mensalidade" && Boolean(linha.pagamento.abatidoNaCaucao);
  return (
    <Link to={para} className="o-card o-card--interactive residente__alvo">
      <span className="o-card__body residente__item despesa__cartao">
        <span className="residente__icone" aria-hidden="true">
          <Icone nome={icone} tamanho={24} />
        </span>
        <span className="residente__texto">
          <span className="residente__nome">{tituloDaLinha(linha, comCasa)}</span>
          <span className="o-caption">{legendaDaLinha(linha, comCasa)}</span>
        </span>
        <span className="contratos__fase">
          <span className="despesa__valor">{euros(linha.valor)}</span>
          {linha.tipo === "mensalidade" && linha.estado !== "recebida"
            ? <Estado linha={linha} />
            : (
              <span className="o-caption legenda-de-valor">
                {recebidaA ? `${comACaucao ? "paga com a caução a" : "recebida a"} ${diaEMes(recebidaA)}` : ""}
              </span>
            )}
        </span>
        <Icone nome="chevronRight" className="residente__seta" />
      </span>
    </Link>
  );
}

/** Uma caução no cartão, a levar à ficha do contrato, onde se regista e se
 *  liquida: o quarto e a casa, quem e o que falta ou o que aconteceu, e à
 *  direita o valor com a etiqueta das pendências, ou o que foi no mês. */
function CaucaoNoCartao({ caucao }: { caucao: CaucaoDoCartao }) {
  const { contrato: c, tipo } = caucao;
  const etiqueta = tipo === "porConfirmar" ? CAUCAO_POR_CONFIRMAR : tipo === "porDevolver" ? ESTADOS_DO_CONTRATO.caucao : null;
  return (
    <li>
      <Link className="residente__alvo residente__item uso__linha uso__linha--ligacao" to={fichaDoContrato(c.contrato.id)}>
        <span className="residente__icone uso__icone" aria-hidden="true"><Icone nome="safe" tamanho={20} /></span>
        <span className="residente__texto">
          <span className="uso__titulo">{c.unidade.tipo === "casa" ? "Casa inteira" : c.unidade.nome} · {c.casa.nome}</span>
          <span className="o-caption">{deQuem(c)} · {caucao.texto}</span>
        </span>
        <span className="uso__direita">
          <span className="uso__hora">{euros(caucao.valor)}</span>
          {etiqueta
            ? <span className={etiqueta.classe}>{etiqueta.nome}</span>
            : <span className="o-caption legenda-de-valor">{tipo === "recebida" ? "recebida, não conta" : "devolvida"}</span>}
        </span>
        <Icone nome="chevronRight" tamanho={16} className="residente__seta" />
      </Link>
    </li>
  );
}
