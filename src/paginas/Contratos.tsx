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
import { FolhaDoNovoContrato } from "../componentes/FolhaDoNovoContrato";
import { FolhaDeImportar } from "../componentes/FolhaDeImportar";
import { Icone } from "../lib/Icone";
import { ECRA_ESTREITO, useMediaQuery } from "../lib/ecra";
import { contagem, euros } from "../lib/formato";
import { useGestao } from "../gestao/dados";
import { dia } from "../gestao/quartos";
import {
  contarOpcoes, encontraPalavras, ordemDoEndereco, ordemParaOEndereco, palavrasDe, resumoDaEscolha,
  useFiltrosNoEndereco,
} from "../gestao/filtros";
import {
  FILTROS_DE_ESTADO_DO_CONTRATO, FORA_DOS_ATIVOS, chaveDaLinha, contarContratosPorEstado, eAtivo, eRascunho,
  estadoDoContrato, fichaDaLinha, legendaDaFase, listaDosContratos, nomesDosTitulares, partesDoSubtitulo,
  passaNoEstadoDoContrato, periodoCurto, periodoDaLinha,
} from "../gestao/contratos";
import type { LinhaDaListaDeContratos } from "../gestao/contratos";
import { useAberturaDaLista } from "../lib/scroll";
import { lerEmpresas, useEmpresas } from "../empresas/loja";
import type { LigacaoDaLista } from "../lib/scroll";

/** Os critérios que se escolhem em menus, e que os dois "Limpar" tiram. */
const CRITERIOS = ["casa", "estado"] as const;

/** A ordem com que a tabela abre, e que não se escreve no endereço: a da
 *  camada da gestão — por casa, por unidade, e na mesma unidade do contrato
 *  mais recente para trás —, que é a da coluna Quarto. */
const ORDEM_DE_ORIGEM: Ordem = { chave: "quarto", sentido: "asc" };

/** Os titulares de uma linha, seja contrato ou em preparação: das duas, só o
 *  nome interessa à lista. */
const titularesDe = (linha: LinhaDaListaDeContratos): readonly { nome: string }[] => linha.titulares;

/** A firma da empresa que arrenda, quando é uma empresa (caderno da empresa
 *  arrendatária): os titulares são então os residentes que ela indica. Lida da
 *  loja no momento; a página subscreve-a (`useEmpresas`). */
function firmaDe(linha: LinhaDaListaDeContratos): string | null {
  const id = "contrato" in linha ? linha.contrato.empresa : linha.rascunho.empresaId;
  return id ? lerEmpresas().find((e) => e.id === id)?.firma ?? null : null;
}

/** Procura-se em quem assina e em onde fica — os titulares, a unidade e a
 *  casa —, com a regra de começo de palavra de `encontraPalavras`.
 *
 *  Os nomes vão soltos, e não pelo `nomesDosTitulares`: o "e" de "Rita
 *  Cardoso e Nuno Cardoso" passava a palavra do texto, e um "e" escrito na
 *  pesquisa encontrava todos os contratos de casal. Procurar o Nuno dá o
 *  contrato dele, que é também o da Rita: aqui a linha é o contrato, e não a
 *  pessoa. Um contrato em preparação encontra-se pelos nomes que o gestor
 *  escreveu, ou pelos que cada pessoa já confirmou. */
function encontra(linha: LinhaDaListaDeContratos, procuradas: string[]) {
  const { unidade, casa } = linha;
  return encontraPalavras(
    `${titularesDe(linha).map((t) => t.nome).join(" ")} ${firmaDe(linha) ?? ""} ${unidade.nome} ${casa.nome}`,
    procuradas,
  );
}

/** "Rita Cardoso e Nuno Cardoso", ou, num contrato em preparação ainda sem
 *  ninguém, que estão por indicar. */
const quemAssina = (linha: LinhaDaListaDeContratos, curto = false) => {
  const firma = firmaDe(linha);
  const nomes = nomesDosTitulares(titularesDe(linha), curto);
  if (firma) return `${firma} · ${nomes || "residente por indicar"}`;
  return nomes || "Titulares por indicar";
};

/** Os contratos das casas que se gerem, pelo ciclo de vida: o que está por
 *  começar, o que corre, o que está a acabar e o que acabou com assuntos por
 *  fechar.
 *
 *  **O molde é a página Inquilinos**, peça a peça, e de propósito: a mesma
 *  barra, o mesmo campo de pesquisa, os mesmos menus com contagens, a mesma
 *  folha no telemóvel, a mesma tabela e os mesmos cartões. Quem aprendeu uma
 *  lista da gestão aprendeu as três. Aqui ficam só os critérios — a casa e o
 *  estado do contrato — e o que se procura.
 *
 *  **Os filtros vivem no endereço** (`casa`, `estado`, `q`, `vista`, `ordem`):
 *  é o que deixa outra página mandar para cá já filtrado —
 *  `/contratos?estado=caucao` — e o voltar atrás desfazer um filtro. A ordem
 *  da tabela também lá vive, pela razão dos Inquilinos: a ficha do contrato é
 *  outra página, a lista desmonta-se ao abri-la, e quem ordenou pelo Fim para
 *  ver o que acaba primeiro reencontrava-a por quarto a cada contrato que
 *  visse.
 *
 *  **A ficha leva a lista consigo.** O cartão e a linha da tabela abrem
 *  `/contratos/:id` pelo caminho partilhado (`useAberturaDaLista`), que deixa
 *  no estado da navegação o endereço da lista tal como está e guarda onde a
 *  janela estava; o "Contratos" da ficha volta a ela, no mesmo sítio.
 *
 *  **Sem filtro, os ativos.** Um contrato terminado é registo, e com um por
 *  quarto por ano a lista do dia a dia ficava soterrada em três anos. Mas o
 *  passado fica a uma distância curta, pelos caminhos dos Inquilinos:
 *  - **a pesquisa encontra todos** — quem procura um nome não tem de saber se
 *    o contrato ainda corre; os terminados vêm no fim, que é onde a camada da
 *    gestão os põe;
 *  - **o filtro Estado tem "Terminados"**, e a linha de cima diz "Ativos" e
 *    não "Todos", para não mentir na contagem — e, a pesquisar, quando os
 *    terminados também entram, diz "Todos", pela mesma razão;
 *  - **um contrato acabado com assuntos por fechar não é terminado**: com renda
 *    em dívida é "Em atraso", com a caução por devolver é "Caução por
 *    devolver", e fica à vista até se resolver.
 *
 *  **Os cartões são a vista de origem**, e a tabela pede-se com `vista=tabela`;
 *  no telemóvel é sempre cartões.
 *
 *  **Os contratos em preparação vêm à cabeça** (`listaDosContratos`), desde 7
 *  de outubro de 2026: são o trabalho que só a gestão pode fazer andar. Têm o
 *  sétimo estado, "Em preparação", com a fase por baixo no cartão, e opção no
 *  filtro; contam no subtítulo à parte, porque ainda não são contratos — o
 *  total diz só os contratos ativos. Abrem a ficha do rascunho, e não a do
 *  contrato.
 *
 *  **"Novo contrato" é a ação da página**: o pop-up dos quatro passos
 *  (`FolhaDoNovoContrato`), que cria o rascunho e acaba no envio do convite a
 *  cada titular (com uma empresa, a ligação dela e o convite de cada
 *  residente; sem ninguém, abre a ficha dele). Ao lado,
 *  desde 12 de outubro de 2026, **"Importar contrato"**, para quem já tem
 *  contratos assinados fora da app (caderno
 *  `docs/cadernos/2026-10-11-modelos-e-importar-contrato.md`, secção 3): o
 *  pop-up dos cinco passos (`FolhaDeImportar`), que traz o contrato com o
 *  ficheiro e abre a ficha dele. Um importado é um contrato como os outros, e
 *  esta lista não o distingue: só a ficha diz de onde veio. Renovar e exportar
 *  ainda não existem, e não há botão para eles: um botão que não faz nada
 *  ensina que os botões desta página podem mentir. */
export function Contratos() {
  const gestao = useGestao();
  /* As firmas das empresas que arrendam, que os nomes da lista lêem. */
  useEmpresas();
  const filtros = useFiltrosNoEndereco(CRITERIOS);
  const estreito = useMediaQuery(ECRA_ESTREITO);
  const [aFiltrar, setAFiltrar] = useState(false);
  const [aPreparar, setAPreparar] = useState(false);
  const [aImportar, setAImportar] = useState(false);
  const campo = useRef<HTMLInputElement>(null);
  /* Ao abrir um contrato leva-se o endereço da lista e guarda-se onde ela
     estava, e o Voltar da ficha encontra-a nesse sítio, com os mesmos filtros
     (`lib/scroll.ts`). Antes de qualquer return, como todos os hooks. */
  const daLista = useAberturaDaLista();

  /* A guarda das rotas já só deixa cá chegar a gestão. */
  if (!gestao) return null;

  const linhas = listaDosContratos(gestao);
  /* As casas com algum contrato, ou em preparação, pela ordem das casas. Uma
     casa sem nenhum seria uma opção do filtro que dá sempre zero. */
  const casas = gestao.casas.filter((c) => linhas.some((l) => l.casa.id === c.id));

  const casasEscolhidas = filtros.escolhidos("casa", casas);
  /* Os estados juntam-se como nos Quartos e nos Inquilinos —
     `estado=aComecar,aTerminar` é o que está a mudar de mãos —, e um contrato
     entra se estiver em qualquer um. */
  const estados = filtros.escolhidos("estado", FILTROS_DE_ESTADO_DO_CONTRATO);
  const emCartoes = estreito || filtros.ler("vista") !== "tabela";

  const procuradas = palavrasDe(filtros.procura);
  /* Sem estado escolhido, os ativos — e, a pesquisar, todos: um nome
     procurado encontra o contrato que acabou sem se ter de ir ao filtro. */
  const noEstado = (l: LinhaDaListaDeContratos) => estados.length === 0
    ? procuradas.length > 0 || eAtivo(l)
    : estados.some((e) => passaNoEstadoDoContrato(l, e));
  const naCasa = (l: LinhaDaListaDeContratos) =>
    casasEscolhidas.length === 0 || casasEscolhidas.includes(l.casa.id);
  const naPesquisa = (l: LinhaDaListaDeContratos) => procuradas.length === 0 || encontra(l, procuradas);
  const visiveis = linhas.filter((l) => naCasa(l) && noEstado(l) && naPesquisa(l));
  const filtrado = casasEscolhidas.length > 0 || estados.length > 0 || procuradas.length > 0;
  const filtrosActivos = casasEscolhidas.length + estados.length;

  /* Os ativos da lista: os contratos que não terminaram, e os em preparação,
     que estão sempre. É a lista de origem, e o total do "3 de 15". */
  const ativos = linhas.filter(eAtivo);
  const conta = (n: number) => contagem(n, "contrato", "contratos");
  /* Sem filtro nenhum e sem nada ativo, a lista vazia não é culpa de filtro
     nenhum: diz-se onde está o resto. */
  const nenhum = filtrado
    ? "Nenhum contrato com estes filtros."
    : "Nenhum contrato ativo. Os terminados encontram-se pela pesquisa ou pelo filtro Estado.";
  /* "3 de 15": o total é o de onde se está a escolher — os ativos, ou todos
     quando os terminados entram, pela pesquisa ou pelo filtro. */
  const comOsTerminados = procuradas.length > 0 || estados.includes("terminado");
  const resultado = filtrado
    ? `${visiveis.length} de ${conta(comOsTerminados ? linhas.length : ativos.length)}`
    : null;

  /* Quanto daria cada opção, com os outros filtros como estão. Cada contrato
     está num estado só, e por isso as contagens do estado somam o total. */
  const semCriterioDeCasa = linhas.filter((l) => noEstado(l) && naPesquisa(l));
  const semCriterioDeEstado = linhas.filter((l) => naCasa(l) && naPesquisa(l));
  const opcoesDeCasa = contarOpcoes(casas, semCriterioDeCasa, (l, id) => l.casa.id === id);
  const opcoesDeEstado = contarOpcoes(FILTROS_DE_ESTADO_DO_CONTRATO, semCriterioDeEstado, passaNoEstadoDoContrato);
  const resumoDasCasas = resumoDaEscolha(casasEscolhidas, casas, ["casa", "casas"]);
  const resumoDosEstados = resumoDaEscolha(estados, FILTROS_DE_ESTADO_DO_CONTRATO, ["estado", "estados"]);
  const etiquetas = [
    ...filtros.etiquetas("casa", casasEscolhidas, casas),
    ...filtros.etiquetas("estado", estados, FILTROS_DE_ESTADO_DO_CONTRATO),
  ];

  const listaDasCasas = (
    <ListaDeOpcoes
      rotulo="Casa"
      opcoes={opcoesDeCasa}
      escolhidas={casasEscolhidas}
      aoMudar={(ids) => filtros.escolher("casa", ids)}
      procuravel={casas.length > 6}
      unidade={["contrato", "contratos"]}
      todas={{ nome: "Todas", conta: semCriterioDeCasa.length }}
    />
  );
  /* A linha de cima do Estado é o que se vê sem estado escolhido, e diz-o.
     Sem pesquisa são os ativos, e marcar todos os estados menos "Terminados"
     volta a ela. A pesquisar entram também os terminados, e passa a "Todos",
     sem nada deixado de fora: "Ativos" a contar um terminado mentia, e marcar
     de propósito os cinco estados ativos voltava a "sem filtro" e trazia de
     novo o terminado que se quis deixar de fora. */
  const listaDosEstados = (
    <ListaDeOpcoes
      rotulo="Estado"
      opcoes={opcoesDeEstado}
      escolhidas={estados}
      aoMudar={(ids) => filtros.escolher("estado", ids)}
      unidade={["contrato", "contratos"]}
      todas={procuradas.length > 0
        ? { nome: "Todos", conta: semCriterioDeEstado.length }
        : {
          nome: "Ativos",
          conta: semCriterioDeEstado.filter(eAtivo).length,
          deixaDeFora: [...FORA_DOS_ATIVOS],
        }}
    />
  );

  /* O subtítulo diz o total e o que pede trabalho, e só o que há: "15
     contratos ativos em 4 casas · 2 em preparação, 1 em atraso, 1 a começar,
     2 a terminar, 1 caução por devolver" (`partesDoSubtitulo`). O total conta
     só contratos — os ativos, que é a lista que se vê sem filtro, e as casas
     deles —: um em preparação diz-se na frase do trabalho, e não lá, porque
     ainda não o é. */
  const contratos = gestao.contratos;
  const contratosAtivos = contratos.filter(eAtivo);
  const partes = partesDoSubtitulo(contarContratosPorEstado(linhas));
  const casasDosAtivos = casas.filter((c) => contratosAtivos.some((l) => l.casa.id === c.id));
  const semCasas = gestao.unidades.length === 0;
  const total = contratos.length === 0
    ? semCasas ? "Ainda sem casas nem contratos" : `${contagem(gestao.casas.length, "casa", "casas")}, ainda sem contratos registados`
    : contratosAtivos.length === 0
      ? `Sem contratos ativos · ${contagem(contratos.length, "terminado", "terminados")}`
      : `${contagem(contratosAtivos.length, "contrato ativo", "contratos ativos")} em ${
        contagem(casasDosAtivos.length, "casa", "casas")}`;
  const subtitulo = partes ? `${total} · ${partes}` : total;

  /* A ordem por que as linhas chegam — os em preparação à cabeça, e depois
     por casa, por unidade, o mais recente primeiro, e os terminados sem
     pendências no fim — é a da coluna Quarto. Guarda-se a posição de cada
     uma, como nos Inquilinos: é uma ordem só, escrita na camada da gestão. */
  const posicao = new Map(linhas.map((l, i) => [chaveDaLinha(l), i]));

  /* Uma linha por célula, sem legendas de valor: o "há 36 dias" da caução, o
     "faltam 25 dias" do fim e a fase de um contrato em preparação vivem na
     ficha, que se abre na própria linha. */
  const colunas: Coluna<LinhaDaListaDeContratos>[] = [
    {
      chave: "titulares",
      titulo: "Titulares",
      /* É o cabeçalho da linha. Sem cara, como no cartão: a pessoa tem a sua
         lista, e esta é a dos contratos. */
      celula: (l) => quemAssina(l),
      ordenar: (a, b) => quemAssina(a).localeCompare(quemAssina(b), "pt-PT"),
    },
    {
      chave: "quarto",
      titulo: "Quarto",
      /* "Quarto 1" há três; a casa vai junto para o leitor de ecrã, como nos
         Quartos e nos Inquilinos. Na Moita diz "Casa inteira".
         Ordena-se, embora seja só a ordem de origem: a tabela não tem
         terceiro estado "sem ordem", e sem esta coluna quem ordenasse pelos
         Titulares não tinha cabeçalho por onde voltar à ordem com que a
         página abre. */
      celula: (l) => <>{l.unidade.nome}<span className="o-sr-only">, {l.casa.nome}</span></>,
      ordenar: (a, b) => (posicao.get(chaveDaLinha(a)) ?? 0) - (posicao.get(chaveDaLinha(b)) ?? 0),
    },
    { chave: "casa", titulo: "Casa", celula: (l) => l.casa.nome },
    {
      chave: "inicio",
      titulo: "Início",
      celula: (l) => dia(periodoDaLinha(l).inicio),
      ordenar: (a, b) => periodoDaLinha(a).inicio.localeCompare(periodoDaLinha(b).inicio),
    },
    {
      chave: "fim",
      titulo: "Fim",
      celula: (l) => dia(periodoDaLinha(l).fim),
      ordenar: (a, b) => periodoDaLinha(a).fim.localeCompare(periodoDaLinha(b).fim),
    },
    {
      chave: "mensalidade",
      titulo: "Mensalidade",
      numerica: true,
      celula: (l) => euros(l.mensalidade),
      ordenar: (a, b) => a.mensalidade - b.mensalidade,
    },
    {
      chave: "estado",
      titulo: "Estado",
      celula: (l) => {
        const estado = estadoDoContrato(l);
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
      titulo="Contratos"
      subtitulo={subtitulo}
      /* Sem nenhuma unidade, as duas acções abriam um passo sem nada para
         escolher: saem, e o vazio diz onde se começa. */
      acoes={semCasas ? undefined : (
        <div className="contratos__accoes">
          <button type="button" className="o-btn o-btn--primary" onClick={() => setAPreparar(true)}>
            <Icone nome="plus" tamanho={20} />
            Novo contrato
          </button>
          <button type="button" className="o-btn o-btn--secondary" onClick={() => setAImportar(true)}>
            <Icone nome="upload" tamanho={20} />
            Importar contrato
          </button>
        </div>
      )}
    >
      {linhas.length === 0 ? (
        semCasas ? (
          <EstadoVazio
            titulo="Primeiro a casa"
            ligacao={<Link className="o-btn o-btn--secondary" to="/casas">Ir às Casas</Link>}
          >
            <p>
              Um contrato é de um quarto ou de uma casa inteira, e a casa regista-se primeiro, nas Casas. Depois,
              prepara-se aqui em "Novo contrato", ou, se já está assinado, traz-se em "Importar contrato".
            </p>
          </EstadoVazio>
        ) : (
          <EstadoVazio titulo="O primeiro contrato">
            <p>
              Prepara-se em "Novo contrato": cada futuro inquilino recebe uma ligação para dar os seus dados, e a app
              gera o contrato em PDF para se assinar. Se já está assinado, traz-se em "Importar contrato", com o ficheiro.
            </p>
          </EstadoVazio>
        )
      ) : (
        <>
          <div className="o-filterbar">
            <div className="o-filterbar__controls">
              <CampoDePesquisa
                campo={campo}
                rotulo="Pesquisar titular, quarto ou casa"
                valor={filtros.procura}
                aoMudar={filtros.procurar}
              />

              {!estreito && casas.length > 1 && (
                <FiltroEmMenu rotulo="Casa" icone="building" resumo={resumoDasCasas} aoAbrir={filtros.novaAbertura}>
                  {listaDasCasas}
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
              {/* A vista é a dos Quartos e dos Inquilinos, com a mesma classe:
                  a mesma escolha, no mesmo sítio da barra. */}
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
              <p className="o-caption">{nenhum}</p>
            ) : (
              <div className="residente__lista quartos__cartoes o-stagger o-stagger--fade">
                {visiveis.map((l) => (
                  <CartaoDoContrato
                    key={chaveDaLinha(l)}
                    linha={l}
                    ligacao={daLista.ligacao(fichaDaLinha(l))}
                  />
                ))}
              </div>
            )
          ) : (
            /* Montada mesmo sem linhas: os cabeçalhos ficam, com a ordem
               escolhida à vista, e o vazio diz-se dentro da tabela. */
            <Tabela
              linhas={visiveis}
              colunas={colunas}
              chave={chaveDaLinha}
              legenda="Contratos das casas geridas"
              ordem={ordem}
              aoOrdenar={ordenar}
              vazio={<p className="o-caption">{nenhum}</p>}
              aoAbrir={(l) => daLista.abrir(fichaDaLinha(l))}
              rotuloDaLinha={rotuloDoContrato}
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
        unidade={["contrato", "contratos"]}
        aoLimpar={filtros.limparEscolhas}
      >
        {casas.length > 1 && <SeccaoDeFiltro titulo="Casa">{listaDasCasas}</SeccaoDeFiltro>}
        <SeccaoDeFiltro titulo="Estado">{listaDosEstados}</SeccaoDeFiltro>
      </FolhaDeFiltros>

      <FolhaDoNovoContrato aberta={aPreparar} aoFechar={() => setAPreparar(false)} />
      <FolhaDeImportar aberta={aImportar} aoFechar={() => setAImportar(false)} />
    </Pagina>
  );
}

/** O nome do botão da seta de cada linha, para quem ouve: "Abrir o contrato
 *  de João Pereira, Quarto 3, Barreiro T4, de 1 Abr 2024 a 30 Abr 2027". O
 *  período vai também porque a mesma pessoa pode ter dois contratos no mesmo
 *  quarto — uma renovação e o que ela renova —, e sem ele eram dois botões
 *  com o mesmo nome. Um em preparação diz que o é. */
const rotuloDoContrato = (l: LinhaDaListaDeContratos) => {
  const { inicio, fim } = periodoDaLinha(l);
  const qual = eRascunho(l) ? "o contrato em preparação" : "o contrato";
  const quem = titularesDe(l).length > 0 ? ` de ${quemAssina(l)}` : "";
  return `Abrir ${qual}${quem}, ${l.unidade.nome}, ${l.casa.nome}, de ${dia(inicio)} a ${dia(fim)}`;
};

/** O início e o fim de uma linha, contrato ou em preparação. */
type Periodo = ReturnType<typeof periodoDaLinha>;

/** "Abr 2024 – Abr 2027", que só parte depois do traço: "Abr 2024 –" numa
 *  linha e "Abr 2027" na seguinte. Num cartão estreito de telemóvel o período
 *  não cabe inteiro ao lado do ícone, e com os espaços comuns o browser partia
 *  onde calhasse — o ano sozinho na linha de baixo, a parecer outra data. */
const periodoQueParteNoTraco = (contrato: Periodo) =>
  periodoCurto(contrato)
    .split(" – ")
    .map((extremo) => extremo.replace(/ /g, " "))
    .join(" – ");

/** O mesmo com o ano em dois algarismos — "Set 25 – Ago 26" —, para quando o
 *  inteiro não cabe numa linha ao lado do ícone. Partido depois do traço, o
 *  período ficava em duas linhas num cartão de telemóvel ou ao lado de uma
 *  etiqueta comprida como "Caução por devolver", e um período lê-se de uma vez.
 *  Quem escolhe entre os dois é o `NomeQueCabe`, que mede. */
const periodoComAnoCurto = (contrato: Periodo) =>
  periodoQueParteNoTraco(contrato).replace(/\b(\d{2})(\d{2})\b/g, "$2");

/** Só o fim — "até Ago 26" —, o último recurso de um cartão de telemóvel ao
 *  lado de uma etiqueta: no ciclo de vida de um contrato é a data que conta, e
 *  o início está na ficha. Quem ouve continua a ter o período inteiro. */
const ateAoFim = (contrato: Periodo) =>
  `até ${dia(contrato.fim).replace(/^\d+ /, "").replace(/ \d{2}(\d{2})$/, " $1")}`;

/** Um contrato na lista de cartões. A anatomia é a dos cartões dos Inquilinos,
 *  com o azulejo no lugar da cara: o ícone do contrato, e não a pessoa, é o que
 *  diz de relance que esta lista é outra — a das pessoas tem as caras.
 *
 *  É uma ligação, e não um botão: leva a outra página, e assim abre-se noutro
 *  separador como qualquer ligação. O cartão inteiro é o alvo, sem botão
 *  próprio, com a seta à direita.
 *
 *  No título, quem assina, pela ordem do contrato. Os nomes que não cabem numa
 *  linha passam ao curto — "Rita C. e Nuno C." — pelo `NomeQueCabe`, em vez de
 *  deixar um apelido sozinho na linha de baixo a parecer outra pessoa.
 *
 *  Na linha de baixo, onde e quando. A unidade vai a acento e a negrito, no
 *  papel do quarto nas Reservas, com a cama ou, numa casa inteira, a casa; a
 *  casa vai a seguir, com o prédio, mais perto da unidade do que do resto,
 *  porque as duas são a mesma resposta (`contratos__onde`, no
 *  `contratos.css`); o período vai depois, com o calendário, na forma curta —
 *  os contratos começam a 1 e acabam no último dia do mês, e o dia não faz
 *  falta aqui. À direita, a etiqueta e a mensalidade, empilhadas num cartão
 *  estreito, como nos Quartos e nos Inquilinos.
 *
 *  Um contrato em preparação é o mesmo cartão: quem vai assinar, onde e
 *  quando, a mensalidade acordada, e a etiqueta "Em preparação" com a fase por
 *  baixo — "À espera dos dados · 1 de 2" —, que é o que diz o que falta. Sem
 *  titulares ainda, o título di-lo. */
function CartaoDoContrato({ linha, ligacao }: {
  linha: LinhaDaListaDeContratos;
  /** A ficha do contrato, ou a do rascunho, com a lista para o Voltar
   *  (`useAberturaDaLista`). */
  ligacao: LigacaoDaLista;
}) {
  const { unidade, casa } = linha;
  const periodo = periodoDaLinha(linha);
  const estado = estadoDoContrato(linha);
  return (
    <Link {...ligacao} className="o-card o-card--interactive residente__alvo">
      <span className="o-card__body residente__item">
        <span className="residente__icone">
          <Icone nome="contract" tamanho={24} />
        </span>
        <span className="residente__texto">
          <span className="residente__nome">
            <NomeQueCabe
              completo={quemAssina(linha)}
              curto={quemAssina(linha, true)}
              linha=".residente__nome"
            />
          </span>
          <span className="reserva__meta o-caption">
            <span className="reserva__meta reserva__meta--quem contratos__onde">
              <span className="reserva__quarto">
                <Icone nome={unidade.tipo === "casa" ? "home" : "bed"} tamanho={16} />
                {unidade.nome}
              </span>
              <span>
                <Icone nome="building" tamanho={16} />
                {casa.nome}
              </span>
            </span>
            <span>
              <Icone nome="calendar" tamanho={16} />
              <NomeQueCabe
                completo={periodoQueParteNoTraco(periodo)}
                curto={periodoComAnoCurto(periodo)}
                maisCurto={ateAoFim(periodo)}
                linha=".reserva__meta"
              />

            </span>
          </span>
        </span>
        <span className="quartos__lado">
          {eRascunho(linha) ? (
            <span className="contratos__fase">
              <EtiquetaDoCartao etiqueta={estado} />
              <span className="o-caption legenda-de-valor">{legendaDaFase(linha)}</span>
            </span>
          ) : (
            <EtiquetaDoCartao etiqueta={estado} />
          )}
          <span className="quartos__valor">{euros(linha.mensalidade)}</span>
        </span>
        <Icone nome="chevronRight" className="residente__seta" />
      </span>
    </Link>
  );
}
