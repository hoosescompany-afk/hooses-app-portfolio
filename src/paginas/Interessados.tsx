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
import { Pessoa } from "../componentes/Pessoa";
import { Nota } from "../componentes/Nota";
import { FichaDoInteressado } from "../componentes/FichaDoInteressado";
import { FolhaDoNovoInteressado } from "../componentes/FolhaDoNovoInteressado";
import { Icone } from "../lib/Icone";
import { ECRA_ESTREITO, useMediaQuery } from "../lib/ecra";
import { contagem, data, diaEMes, euros, isoEmLisboa } from "../lib/formato";
import { copiar } from "../lib/partilhar";
import { useGestao } from "../gestao/dados";
import type { VistaDaGestao } from "../gestao/dados";
import {
  contarOpcoes, encontraPalavras, ordemDoEndereco, ordemParaOEndereco, palavrasDe, resumoDaEscolha,
  useFiltrosNoEndereco,
} from "../gestao/filtros";
import { encontraNoTelemovel } from "../gestao/inquilinos";
import {
  NOMES_DOS_ESTADOS, etiquetaDoInteressado, interessadosQueServem, linhasDeInteressados, nomeDaUnidade, ordemDaLista,
  resumoDaProcura, textoDoCanal,
} from "../gestao/interessados";
import type { EstadoDoInteressado, LinhaDeInteressado } from "../gestao/interessados";
import { useInteressados } from "../interessados/loja";
import type { LigacaoDeInteresse } from "../interessados/modelo";
import { CANAIS, NOMES_DOS_CANAIS, PROCURA_CURTA, enderecoDoFormulario } from "../interessados/modelo";
import type { Canal } from "../interessados/modelo";
import "../app/contratacao.css";
import "../app/interessados.css";

/** Os critérios que se escolhem em menus, e que os dois "Limpar" tiram. O
 *  interessado aberto (`interessado`) não é critério: limpar os filtros não o
 *  fecha. A `unidade` não tem menu: chega pelo endereço (o Painel, a frase de
 *  terminar um contrato) e tira-se pela etiqueta, ou com os "Limpar". */
const CRITERIOS = ["estado", "canal", "casa", "unidade"] as const;

/** A ordem com que a tabela abre, e que não se escreve no endereço: a da
 *  lista de cartões, que é a da coluna Estado. */
const ORDEM_DE_ORIGEM: Ordem = { chave: "estado", sentido: "asc" };

/** Os estados pela ordem do caminho de uma pessoa, os contados incluídos
 *  ("Sem resposta" e "Ficou com um quarto" são filtros como os outros). */
const ORDEM_DOS_ESTADOS: readonly EstadoDoInteressado[] = [
  "novo", "contacto", "visita", "proposta", "sem_resposta", "ficou", "desistiu", "nao_seguimos",
];
const FILTROS_DE_ESTADO = ORDEM_DOS_ESTADOS.map((id) => ({ id, nome: NOMES_DOS_ESTADOS[id] }));
/** O que fica fora da lista sem filtro: quem já ficou com um quarto (decisão
 *  22) e quem saiu do caminho, pela pessoa ou pela gestão. A pesquisa
 *  encontra-os, como os Contratos fazem com os terminados. */
const FORA_DA_LISTA: readonly EstadoDoInteressado[] = ["ficou", "desistiu", "nao_seguimos"];
const FILTROS_DE_CANAL = CANAIS.map((id) => ({ id, nome: NOMES_DOS_CANAIS[id] }));

const etiquetaDe = etiquetaDoInteressado;

const naListaSemFiltro = (l: LinhaDeInteressado) => !FORA_DA_LISTA.includes(l.estado);

/** A casa passa no filtro quando a pessoa a escolheu, quando quer qualquer uma
 *  (a quem tanto faz, esta casa também lhe serve) ou quando tem a visita nela. */
const passaNaCasa = (l: LinhaDeInteressado, casaId: string) =>
  l.interessado.casas.length === 0 || l.interessado.casas.includes(casaId) || l.interessado.visitaCasaId === casaId;

/** A visita na hora de Lisboa, que é a da casa: "AAAA-MM-DDTHH:MM". */
const visitaEmLisboa = (l: LinhaDeInteressado) =>
  l.interessado.visitaEm ? isoEmLisboa(new Date(l.interessado.visitaEm)) : null;

/** A agenda das visitas (com o filtro "Visita marcada"): as de hoje à cabeça,
 *  depois as que vêm, pelo dia e pela hora, e no fim as que passaram sem
 *  resultado, a mais antiga primeiro, que são as que falta registar. */
function ordemDaAgenda(hoje: string) {
  const grupo = (l: LinhaDeInteressado) => {
    const v = visitaEmLisboa(l);
    if (!v) return 3;
    const dia = v.slice(0, 10);
    return dia === hoje ? 0 : dia > hoje ? 1 : 2;
  };
  return (a: LinhaDeInteressado, b: LinhaDeInteressado) => {
    const ga = grupo(a);
    const gb = grupo(b);
    if (ga !== gb) return ga - gb;
    return (visitaEmLisboa(a) ?? "").localeCompare(visitaEmLisboa(b) ?? "");
  };
}

/** A visita por extenso: "hoje às 18:30", "amanhã às 10:00", "22 Set às 18:30". */
function quandoDaVisita(l: LinhaDeInteressado, hoje: string): string | null {
  const v = visitaEmLisboa(l);
  if (!v) return null;
  const dia = v.slice(0, 10);
  const amanha = new Date(Date.parse(`${hoje}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const nome = dia === hoje ? "hoje" : dia === amanha ? "amanhã" : diaEMes(dia);
  return `${nome} às ${v.slice(11, 16)}`;
}

/** Onde é a visita: o quarto e a casa, ou só a casa. */
function ondeDaVisita(l: LinhaDeInteressado, gestao: VistaDaGestao): string | null {
  const i = l.interessado;
  const unidade = i.visitaUnidadeId ? gestao.unidades.find((u) => u.unidade.id === i.visitaUnidadeId) : undefined;
  if (unidade) return unidade.unidade.tipo === "casa" ? unidade.casa.nome : `${unidade.unidade.nome} · ${unidade.casa.nome}`;
  const casa = i.visitaCasaId ? gestao.casas.find((c) => c.id === i.visitaCasaId) : undefined;
  return casa?.nome ?? null;
}

/** Há quanto tempo, para a legenda do cartão: "hoje", "ontem", "há 3 dias", ou o dia. */
function haQuanto(iso: string, hoje: string): string {
  const dia = isoEmLisboa(new Date(iso)).slice(0, 10);
  const dias = Math.round((Date.parse(`${hoje}T12:00:00Z`) - Date.parse(`${dia}T12:00:00Z`)) / 86_400_000);
  if (dias <= 0) return "hoje";
  if (dias === 1) return "ontem";
  if (dias <= 30) return `há ${dias} dias`;
  return data(dia);
}

/** As palavras da pesquisa com os grupos de algarismos seguidos juntos num só,
 *  como nos Inquilinos: "+351 91 222 22 22" passa a "351912222222", e assim o
 *  número colado de uma chamada encontra a pessoa. */
function comAlgarismosJuntos(procuradas: string[]): string[] {
  const juntas: string[] = [];
  const soAlgarismos = (p: string | undefined) => p !== undefined && /^\d+$/.test(p);
  for (const p of procuradas) {
    if (soAlgarismos(p) && soAlgarismos(juntas[juntas.length - 1])) juntas[juntas.length - 1] += p;
    else juntas.push(p);
  }
  return juntas;
}

/** O que a pesquisa procura: o nome, o email, as casas que escolheu e a da
 *  visita; e o telemóvel, pela regra dos Inquilinos (`encontraNoTelemovel`). */
function encontra(l: LinhaDeInteressado, procuradas: string[], gestao: VistaDaGestao) {
  const i = l.interessado;
  const casaDaVisita = i.visitaCasaId ? gestao.casas.find((c) => c.id === i.visitaCasaId)?.nome ?? "" : "";
  return encontraPalavras(
    `${i.nome} ${i.email ?? ""} ${l.casas.map((c) => c.nome).join(" ")} ${casaDaVisita}`,
    procuradas,
    (p) => !!i.telemovel && encontraNoTelemovel(i.telemovel, p),
  );
}

/** A ligação do formulário que a página mostra quando ainda não há ninguém: a
 *  geral da organização (sem canal e sem casa), a mais antiga das que estão
 *  ligadas. */
function ligacaoGeral(ligacoes: readonly LigacaoDeInteresse[]): LigacaoDeInteresse | undefined {
  return ligacoes
    .filter((l) => !l.canal && !l.casaId && !l.desligadaEm)
    .sort((a, b) => a.criadaEm.localeCompare(b.criadaEm))[0];
}

/** "2 por contactar, 1 visita hoje · 14 interessados em curso". */
function subtituloDosInteressados(linhas: readonly LinhaDeInteressado[], hoje: string): string | undefined {
  if (linhas.length === 0) return undefined;
  const emCurso = linhas.filter(naListaSemFiltro).length;
  const novos = linhas.filter((l) => l.estado === "novo").length;
  const visitasHoje = linhas.filter((l) => l.estado === "visita" && visitaEmLisboa(l)?.slice(0, 10) === hoje).length;
  const trabalho = [
    novos > 0 ? `${novos} por contactar` : null,
    visitasHoje > 0 ? `${contagem(visitasHoje, "visita", "visitas")} hoje` : null,
  ].filter(Boolean).join(", ");
  const total = `${contagem(emCurso, "interessado", "interessados")} em curso`;
  return trabalho ? `${trabalho} · ${total}` : total;
}

/** Quem quer um quarto, do primeiro contacto ao contrato (caderno
 *  `docs/cadernos/2026-11-18-interessados.md`, decisões 1, 2, 9, 10 e 11).
 *
 *  **O molde é o da Manutenção e das Mensagens**, peça a peça: a mesma barra, o
 *  mesmo campo de pesquisa, os mesmos menus com contagens, a mesma folha no
 *  telemóvel, a mesma tabela e os mesmos cartões. Os critérios são o estado, o
 *  canal e a casa; procura-se pelo nome, pelo email, pelo telemóvel e pelas
 *  casas.
 *
 *  **Sem filtro, os que estão em curso**, pela ordem do núcleo (`ordemDaLista`):
 *  primeiro o que pede trabalho (um quarto ocupado por avisar, os novos pela
 *  espera, as visitas pelo dia), depois os outros pelo último movimento, e os
 *  "Sem resposta" no fim. Quem ficou com um quarto, desistiu ou a gestão não
 *  seguiu está no filtro Estado, e a pesquisa encontra-os. **Com o filtro
 *  "Visita marcada"**, a lista é a agenda das visitas: as de hoje à cabeça, e o
 *  cartão diz o dia, a hora e o quarto.
 *
 *  **A ficha abre-se por cima da lista** e vive no endereço (`?interessado=`):
 *  o Painel, o sino e a ficha de um quarto levam a um interessado e não à
 *  lista, e o voltar atrás fecha-a. A acção da página é "Novo interessado", e
 *  o registado abre-se logo na ficha. */
export function Interessados() {
  const gestao = useGestao();
  const dados = useInteressados();
  const filtros = useFiltrosNoEndereco(CRITERIOS);
  const estreito = useMediaQuery(ECRA_ESTREITO);
  const local = useLocation();
  const [aFiltrar, setAFiltrar] = useState(false);
  const [aRegistar, setARegistar] = useState(false);
  const campo = useRef<HTMLInputElement>(null);

  /* A guarda das rotas já só deixa cá chegar a gestão. */
  if (!gestao) return null;

  const hoje = gestao.hoje;
  const linhas = linhasDeInteressados(gestao, dados);

  const casas = gestao.casas.length > 1 ? gestao.casas.map((c) => ({ id: c.id, nome: c.nome })) : [];
  const casasEscolhidas = filtros.escolhidos("casa", casas);
  const estados = filtros.escolhidos("estado", FILTROS_DE_ESTADO);
  const canais = filtros.escolhidos("canal", FILTROS_DE_CANAL);
  /* Os interessados que uma unidade serve (`?unidade=`), pela regra do Painel e
     da frase de terminar um contrato: os que ela serve, sem os "quase", para a
     lista ter o número que lá se leu. */
  const opcoesDeUnidade = gestao.unidades.map((u) => ({
    id: u.unidade.id,
    nome: `Serve-lhes: ${nomeDaUnidade(gestao, u.unidade.id) ?? u.unidade.nome}`,
  }));
  const unidades = filtros.escolhidos("unidade", opcoesDeUnidade);
  const servidos = new Set(unidades.flatMap((id) => interessadosQueServem(id, linhas, gestao)
    .filter((x) => !x.quase)
    .map((x) => x.linha.interessado.id)));
  const emCartoes = estreito || filtros.ler("vista") !== "tabela";
  /* A agenda das visitas: só com "Visita marcada" escolhido, e sozinho. */
  const agenda = estados.length === 1 && estados[0] === "visita";

  const procuradas = comAlgarismosJuntos(palavrasDe(filtros.procura));
  const naCasa = (l: LinhaDeInteressado) => casasEscolhidas.length === 0 || casasEscolhidas.some((id) => passaNaCasa(l, id));
  const naUnidade = (l: LinhaDeInteressado) => unidades.length === 0 || servidos.has(l.interessado.id);
  const noCanal = (l: LinhaDeInteressado) => canais.length === 0 || canais.includes(l.interessado.canal);
  /* Sem estado escolhido, os em curso — e, a pesquisar, todos. */
  const noEstado = (l: LinhaDeInteressado) => estados.length === 0
    ? procuradas.length > 0 || naListaSemFiltro(l)
    : estados.includes(l.estado);
  const naPesquisa = (l: LinhaDeInteressado) => procuradas.length === 0 || encontra(l, procuradas, gestao);
  const visiveis = linhas
    .filter((l) => naUnidade(l) && naCasa(l) && noCanal(l) && noEstado(l) && naPesquisa(l))
    .sort(agenda ? ordemDaAgenda(hoje) : ordemDaLista);
  const filtrado = unidades.length > 0 || casasEscolhidas.length > 0 || canais.length > 0 || estados.length > 0
    || procuradas.length > 0;
  const filtrosActivos = unidades.length + casasEscolhidas.length + canais.length + estados.length;

  /* "3 de 8": o total é o de onde se está a escolher — os em curso, ou todos
     quando os de fora entram, pela pesquisa ou pelo filtro. */
  const comOsDeFora = procuradas.length > 0 || estados.some((e) => FORA_DA_LISTA.includes(e));
  const resultado = filtrado
    ? `${visiveis.length} de ${contagem(comOsDeFora ? linhas.length : linhas.filter(naListaSemFiltro).length, "interessado", "interessados")}`
    : null;
  const vazia = filtrado
    ? "Nenhum interessado com estes filtros."
    : "Ninguém em curso. Quem ficou com um quarto, desistiu ou não seguiu está no filtro Estado.";

  /* Quanto daria cada opção, com os outros filtros como estão. */
  const semCriterioDeCasa = linhas.filter((l) => naUnidade(l) && noCanal(l) && noEstado(l) && naPesquisa(l));
  const semCriterioDeCanal = linhas.filter((l) => naUnidade(l) && naCasa(l) && noEstado(l) && naPesquisa(l));
  const semCriterioDeEstado = linhas.filter((l) => naUnidade(l) && naCasa(l) && noCanal(l) && naPesquisa(l));
  const opcoesDeCasa = contarOpcoes(casas, semCriterioDeCasa, passaNaCasa);
  const opcoesDeCanal = contarOpcoes(FILTROS_DE_CANAL, semCriterioDeCanal, (l, id: Canal) => l.interessado.canal === id);
  const opcoesDeEstado = contarOpcoes(FILTROS_DE_ESTADO, semCriterioDeEstado, (l, id: EstadoDoInteressado) => l.estado === id);
  const etiquetas = [
    ...filtros.etiquetas("unidade", unidades, opcoesDeUnidade),
    ...filtros.etiquetas("estado", estados, FILTROS_DE_ESTADO),
    ...filtros.etiquetas("canal", canais, FILTROS_DE_CANAL),
    ...filtros.etiquetas("casa", casasEscolhidas, casas),
  ];

  const listaDosEstados = (
    <ListaDeOpcoes
      rotulo="Estado"
      opcoes={opcoesDeEstado}
      escolhidas={estados}
      aoMudar={(ids) => filtros.escolher("estado", ids)}
      unidade={["interessado", "interessados"]}
      todas={procuradas.length > 0
        ? { nome: "Todos", conta: semCriterioDeEstado.length }
        : {
          nome: "Em curso",
          conta: semCriterioDeEstado.filter(naListaSemFiltro).length,
          deixaDeFora: [...FORA_DA_LISTA],
        }}
    />
  );
  const listaDosCanais = (
    <ListaDeOpcoes
      rotulo="Canal"
      opcoes={opcoesDeCanal}
      escolhidas={canais}
      aoMudar={(ids) => filtros.escolher("canal", ids)}
      unidade={["interessado", "interessados"]}
      todas={{ nome: "Todos", conta: semCriterioDeCanal.length }}
    />
  );
  const listaDasCasas = (
    <ListaDeOpcoes
      rotulo="Casa"
      opcoes={opcoesDeCasa}
      escolhidas={casasEscolhidas}
      aoMudar={(ids) => filtros.escolher("casa", ids)}
      unidade={["interessado", "interessados"]}
      todas={{ nome: "Todas", conta: semCriterioDeCasa.length }}
    />
  );

  /* A ordem de origem é a da lista (`visiveis`), e é a da coluna Estado:
     guarda-se a posição de cada um. */
  const posicao = new Map(visiveis.map((l, i) => [l.interessado.id, i]));

  /* Uma linha por célula: o resto está na ficha, que se abre na própria linha. */
  const colunas: Coluna<LinhaDeInteressado>[] = [
    {
      chave: "nome",
      titulo: "Nome",
      celula: (l) => l.interessado.nome,
      ordenar: (a, b) => a.interessado.nome.localeCompare(b.interessado.nome, "pt"),
    },
    {
      chave: "procura",
      titulo: "Procura",
      // Num registo da gestão pode ficar por dizer (decisão 10).
      celula: (l) => (l.interessado.procura
        ? PROCURA_CURTA[l.interessado.procura]
        : <span className="o-table__muted">Não indicou</span>),
    },
    {
      chave: "orcamento",
      titulo: "Até",
      rotulo: "Até quanto pode pagar",
      numerica: true,
      celula: (l) => (l.interessado.orcamento === undefined
        ? <span className="o-table__muted">Não indicou</span>
        : euros(l.interessado.orcamento)),
      ordenar: (a, b) => (a.interessado.orcamento ?? Infinity) - (b.interessado.orcamento ?? Infinity),
    },
    {
      chave: "entrada",
      titulo: "A partir de",
      numerica: true,
      celula: (l) => (l.interessado.maisCedo ? "O mais cedo possível"
        : l.interessado.entrada ? data(l.interessado.entrada)
          : <span className="o-table__muted">Não indicou</span>),
      ordenar: (a, b) => (a.interessado.maisCedo ? "" : a.interessado.entrada ?? "")
        .localeCompare(b.interessado.maisCedo ? "" : b.interessado.entrada ?? ""),
    },
    {
      chave: "casas",
      titulo: "Casas",
      celula: (l) => (l.casas.length === 0 ? <span className="o-table__muted">Qualquer uma</span> : l.casas.map((c) => c.nome).join(", ")),
    },
    { chave: "canal", titulo: "Canal", celula: textoDoCanal },
    ...(agenda
      ? [{
        chave: "visita",
        titulo: "Visita",
        numerica: true,
        celula: (l: LinhaDeInteressado) => {
          const v = visitaEmLisboa(l);
          return v ? `${data(v.slice(0, 10))}, ${v.slice(11, 16)}` : "—";
        },
        ordenar: (a: LinhaDeInteressado, b: LinhaDeInteressado) => (visitaEmLisboa(a) ?? "").localeCompare(visitaEmLisboa(b) ?? ""),
      }]
      : [{
        chave: "ultimo",
        titulo: "Último movimento",
        numerica: true,
        celula: (l: LinhaDeInteressado) => data(isoEmLisboa(new Date(l.ultimo)).slice(0, 10)),
        ordenar: (a: LinhaDeInteressado, b: LinhaDeInteressado) => a.ultimo.localeCompare(b.ultimo),
      }]),
    {
      chave: "estado",
      titulo: "Estado",
      celula: (l) => {
        const e = etiquetaDe(l.estado);
        return <span className={e.classe}>{e.nome}</span>;
      },
      ordenar: (a, b) => (posicao.get(a.interessado.id) ?? 0) - (posicao.get(b.interessado.id) ?? 0),
    },
  ];

  const ordenaveis = colunas.filter((c) => c.ordenar).map((c) => c.chave);
  const ordem = ordemDoEndereco(filtros.ler("ordem"), ordenaveis) ?? ORDEM_DE_ORIGEM;
  const ordenar = (nova: Ordem) => {
    const deOrigem = nova.chave === ORDEM_DE_ORIGEM.chave && nova.sentido === ORDEM_DE_ORIGEM.sentido;
    filtros.mudar("ordem", deOrigem ? null : ordemParaOEndereco(nova), true);
  };

  /* O endereço de um interessado sem mexer nos filtros: o cartão é uma
     ligação, e abre-se noutro separador como qualquer outra. */
  const enderecoDo = (id: string) => {
    const parametros = new URLSearchParams(local.search);
    parametros.set("interessado", id);
    return { pathname: local.pathname, search: `?${parametros}` };
  };
  const idAberto = filtros.ler("interessado");

  /* As entradas recusadas pelas defesas do formulário (decisão 9), sem dados
     pessoais: quem as esgota tapa a ligação durante uma hora. */
  const recusas = Object.values(dados.recusas).reduce((soma, n) => soma + n, 0);
  const avisoDasRecusas = recusas > 0 && (
    <Nota tom="aviso">
      {contagem(recusas, "pedido recusado", "pedidos recusados")} nas últimas 24 horas, pelos limites do formulário. Se
      uma ligação está a ser abusada, quem a usa de boa-fé também fica de fora durante uma hora:{" "}
      <Link to="/definicoes">faça uma ligação nova nas Definições</Link>.
    </Nota>
  );

  return (
    <Pagina
      titulo="Interessados"
      subtitulo={subtituloDosInteressados(linhas, hoje)}
      acoes={(
        <button type="button" className="o-btn o-btn--primary" onClick={() => setARegistar(true)}>
          <Icone nome="plus" tamanho={20} />
          Novo interessado
        </button>
      )}
    >
      {linhas.length === 0 ? (
        <>
          <EstadoVazio titulo="Os interessados">
            <p>
              Ainda não há ninguém. Quem quer um quarto chega aqui pelo formulário, depois de confirmar o email, ou
              registado à mão com "Novo interessado". Daqui envia-se a disponibilidade, marca-se a visita e prepara-se
              o contrato.
            </p>
            <LigacaoDoFormulario
              ligacao={ligacaoGeral(dados.ligacoes)}
              gestoraCompleta={!!gestao.entidadeGestora.denominacao?.trim() && !!gestao.entidadeGestora.email?.trim()}
            />
          </EstadoVazio>
          {avisoDasRecusas}
        </>
      ) : (
        <>
          <div className="o-filterbar">
            <div className="o-filterbar__controls">
              <CampoDePesquisa
                campo={campo}
                rotulo="Pesquisar nome, email, telemóvel ou casa"
                valor={filtros.procura}
                aoMudar={filtros.procurar}
              />
              {!estreito && (
                <FiltroEmMenu
                  rotulo="Estado" icone="filter" aoAbrir={filtros.novaAbertura}
                  resumo={resumoDaEscolha(estados, FILTROS_DE_ESTADO, ["estado", "estados"])}
                >
                  {listaDosEstados}
                </FiltroEmMenu>
              )}
              {!estreito && (
                <FiltroEmMenu
                  rotulo="Canal" icone="megaphone" aoAbrir={filtros.novaAbertura}
                  resumo={resumoDaEscolha(canais, FILTROS_DE_CANAL, ["canal", "canais"])}
                >
                  {listaDosCanais}
                </FiltroEmMenu>
              )}
              {!estreito && casas.length > 0 && (
                <FiltroEmMenu
                  rotulo="Casa" icone="building" aoAbrir={filtros.novaAbertura}
                  resumo={resumoDaEscolha(casasEscolhidas, casas, ["casa", "casas"])}
                >
                  {listaDasCasas}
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

          {avisoDasRecusas && <div className="interessados-lista__recusas">{avisoDasRecusas}</div>}

          {emCartoes ? (
            visiveis.length === 0 ? (
              <p className="o-caption">{vazia}</p>
            ) : (
              <div className="residente__lista quartos__cartoes o-stagger o-stagger--fade">
                {visiveis.map((l) => (
                  <CartaoDoInteressado
                    key={l.interessado.id}
                    linha={l}
                    gestao={gestao}
                    agenda={agenda}
                    para={enderecoDo(l.interessado.id)}
                  />
                ))}
              </div>
            )
          ) : (
            <Tabela
              linhas={visiveis}
              colunas={colunas}
              chave={(l) => l.interessado.id}
              legenda="Interessados"
              ordem={ordem}
              aoOrdenar={ordenar}
              vazio={<p className="o-caption">{vazia}</p>}
              aoAbrir={(l) => filtros.mudar("interessado", l.interessado.id)}
              rotuloDaLinha={(l) => `Abrir a ficha de ${l.interessado.nome}`}
            />
          )}
        </>
      )}

      {/* Sempre montada, como a da Manutenção: sem id, é uma folha fechada, e
          a saída tem o que animar. */}
      <FichaDoInteressado id={idAberto ?? ""} aoFechar={() => filtros.mudar("interessado", null)} />

      <FolhaDoNovoInteressado
        aberta={aRegistar}
        aoFechar={() => setARegistar(false)}
        aoRegistado={(id) => {
          setARegistar(false);
          filtros.mudar("interessado", id);
        }}
        aoAbrirExistente={(id) => {
          setARegistar(false);
          filtros.mudar("interessado", id);
        }}
      />

      <FolhaDeFiltros
        aberta={aFiltrar && estreito}
        aoFechar={() => setAFiltrar(false)}
        resultado={resultado}
        activos={filtrosActivos}
        visiveis={visiveis.length}
        unidade={["interessado", "interessados"]}
        aoLimpar={filtros.limparEscolhas}
      >
        <SeccaoDeFiltro titulo="Estado">{listaDosEstados}</SeccaoDeFiltro>
        <SeccaoDeFiltro titulo="Canal">{listaDosCanais}</SeccaoDeFiltro>
        {casas.length > 0 && <SeccaoDeFiltro titulo="Casa">{listaDasCasas}</SeccaoDeFiltro>}
      </FolhaDeFiltros>
    </Pagina>
  );
}

/** Um interessado na lista de cartões: a pessoa, o nome no título e, por
 *  baixo, o que procura ("Quarto · até 450,00 € · a partir de 1 Jan") e por
 *  onde chegou — ou, numa visita marcada, quando e onde ("Visita hoje às 18:30
 *  · Quarto 3 · Barreiro T4"). À direita um estado só, com há quanto tempo foi
 *  o último movimento por baixo (num Novo, há quanto tempo espera).
 *
 *  É uma ligação para a própria lista com a ficha aberta (`?interessado=`): o
 *  cartão inteiro é o alvo, sem botão próprio, com a seta à direita. */
function CartaoDoInteressado({ linha, gestao, agenda, para }: {
  linha: LinhaDeInteressado;
  gestao: VistaDaGestao;
  /** Na agenda das visitas, a visita vem primeiro. */
  agenda: boolean;
  para: { pathname: string; search: string };
}) {
  const i = linha.interessado;
  const hoje = gestao.hoje;
  const visita = linha.estado === "visita" ? quandoDaVisita(linha, hoje) : null;
  const ondeVisita = visita ? ondeDaVisita(linha, gestao) : null;
  const linhaDaVisita = visita ? [`Visita ${visita}`, ondeVisita].filter(Boolean).join(" · ") : null;
  /* O que pede atenção antes de tudo, numa palavra à cabeça da legenda. */
  const atencao = linha.quartosOcupados.length > 0 ? "Avisar de um quarto ocupado"
    : linha.respostaPassou ? "O prazo da resposta passou"
      : linha.voltouAPedir ? "Voltou a pedir"
        : null;
  const procura = [atencao, resumoDaProcura(i), textoDoCanal(linha)].filter(Boolean).join(" · ");
  const espera = linha.estado === "novo" && linha.esperaDesde ? haQuanto(linha.esperaDesde, hoje) : null;
  const desde = espera === null ? haQuanto(linha.ultimo, hoje)
    : espera.startsWith("há") ? `espera ${espera}` : `espera desde ${espera}`;
  return (
    <Link to={para} className="o-card o-card--interactive residente__alvo">
      <span className="o-card__body residente__item interessados-lista__cartao">
        <Pessoa tamanho={48} />
        <span className="residente__texto">
          <span className="residente__nome">{i.nome}</span>
          {agenda && linhaDaVisita && <span className="o-caption">{linhaDaVisita}</span>}
          <span className="o-caption">{procura}</span>
          {!agenda && linhaDaVisita && <span className="o-caption">{linhaDaVisita}</span>}
        </span>
        <span className="contratos__fase">
          <EtiquetaDoCartao etiqueta={etiquetaDe(linha.estado)} />
          <span className="o-caption legenda-de-valor">{desde}</span>
        </span>
        <Icone nome="chevronRight" className="residente__seta" />
      </span>
    </Link>
  );
}

/** A ligação do formulário no estado vazio: o endereço à vista, para se colar
 *  no anúncio, e "Copiar ligação", que copia mesmo e, quando o browser recusa,
 *  deixa o endereço seleccionado para se copiar à mão. Sem a denominação e o
 *  email da gestora, a ligação não abre (decisão 3), e diz-se porquê. */
function LigacaoDoFormulario({ ligacao, gestoraCompleta }: {
  ligacao: LigacaoDeInteresse | undefined;
  gestoraCompleta: boolean;
}) {
  const campo = useRef<HTMLInputElement>(null);
  const [frase, setFrase] = useState<string | null>(null);
  if (!ligacao) {
    return (
      <Nota>
        A organização ainda não tem uma ligação do formulário ligada. <Link to="/definicoes">Faça uma nas Definições</Link>.
      </Nota>
    );
  }
  const endereco = enderecoDoFormulario(ligacao.chave);

  async function copiarLigacao() {
    if (await copiar(endereco) === "copiado") {
      setFrase("Ligação copiada. Cole-a no anúncio, na bio do Instagram ou na resposta automática do WhatsApp.");
    } else {
      campo.current?.focus();
      campo.current?.select();
      setFrase("Não deu para copiar sozinho. A ligação está seleccionada: copie-a à mão.");
    }
  }

  return (
    <div className="interessados-lista__ligacao">
      <div className="o-field">
        <label className="o-field__label" htmlFor="interessados-ligacao">A ligação do formulário</label>
        <input
          ref={campo}
          id="interessados-ligacao"
          className="o-input"
          readOnly
          value={endereco}
          onFocus={(e) => e.currentTarget.select()}
        />
      </div>
      <div className="estado-vazio__ligacao">
        <button type="button" className="o-btn o-btn--secondary" onClick={() => void copiarLigacao()}>
          <Icone nome="copy" tamanho={20} />
          Copiar ligação
        </button>
        <Link to="/definicoes" className="o-btn o-btn--ghost">
          Ligações por canal
        </Link>
      </div>
      <p className="o-caption" role="status">{frase}</p>
      {!gestoraCompleta && (
        <Nota tom="aviso">
          A ligação só abre quando a entidade gestora tiver a denominação e o email: são eles que o formulário dá como
          responsável pelos dados. <Link to="/definicoes">Escreva-os nas Definições</Link>.
        </Nota>
      )}
    </div>
  );
}
