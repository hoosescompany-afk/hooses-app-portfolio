import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Pagina } from "./Pagina";
import { EstadoVazio } from "../componentes/EstadoVazio";
import { Tabela } from "../componentes/Tabela";
import type { Coluna } from "../componentes/Tabela";
import { FichaDaUnidade, OQueSeFez } from "../componentes/FichaDaUnidade";
import { Seletor } from "../componentes/Seletor";
import { FiltroEmMenu, ListaDeOpcoes } from "../componentes/FiltroEmMenu";
import { BotaoDosFiltros, FiltrosAplicados, FolhaDeFiltros, SeccaoDeFiltro } from "../componentes/Filtros";
import { Icone } from "../lib/Icone";
import { ECRA_ESTREITO, useMediaQuery } from "../lib/ecra";
import { contagem, euros } from "../lib/formato";
import { CampoDePesquisa } from "../componentes/CampoDePesquisa";
import { AzulejoDaUnidade } from "../componentes/AzulejoDaUnidade";
import { useGestao } from "../gestao/dados";
import type { EstadoDaUnidade, LinhaDeUnidade } from "../gestao/dados";
import {
  contarOpcoes, encontraPalavras, palavrasDe, resumoDaEscolha, useFiltrosNoEndereco,
} from "../gestao/filtros";
import {
  atributosCurtos, diaCurto, disponibilidadeDe, etiquetaDoEstado, ocupacaoDosUltimos12Meses,
  percentagemDaOcupacao, textoDaArea, totalDe,
} from "../gestao/quartos";
import type { Disponibilidade } from "../gestao/quartos";

/** O que o filtro de estado deixa escolher: os três estados do quarto. O "Em
 *  atraso" saiu a 11 de novembro de 2026 (caderno
 *  `docs/cadernos/2026-11-11-quartos.md`, decisão 2): é do contrato e da pessoa,
 *  e o indicador das Rendas do Painel já leva aos Contratos em atraso. Um
 *  endereço antigo com `estado=atraso` abre a lista sem filtro, que o
 *  `useFiltrosNoEndereco` só lê os estados que existem. */
const FILTROS_DE_ESTADO: { id: EstadoDaUnidade; nome: string }[] = [
  { id: "ocupado", nome: "Ocupados" },
  { id: "reservado", nome: "Reservados" },
  { id: "disponivel", nome: "Disponíveis" },
];

const passaNoEstado = (linha: LinhaDeUnidade, filtro: EstadoDaUnidade) => linha.estado === filtro;

/** Os critérios que se escolhem em menus, e que os dois "Limpar" tiram. */
const CRITERIOS = ["casa", "estado"] as const;

/** Procura-se no quarto e na casa, com a regra de começo de palavra de
 *  `encontraPalavras`. Já não em quem lá mora (decisão 3): o cartão não o
 *  mostra, e um nome que se encontrasse num cartão sem ele era uma pergunta sem
 *  resposta à vista. Quem procura uma pessoa procura-a nos Inquilinos. */
function encontra(linha: LinhaDeUnidade, procuradas: string[]) {
  return encontraPalavras(`${linha.unidade.nome} ${linha.casa.nome}`, procuradas);
}

/** O que a lista e a tabela dizem de cada quarto além do que a linha já traz,
 *  contado uma vez por desenho: a disponibilidade, a ocupação dos últimos doze
 *  meses em percentagem (`null` sem contratos), o dia desde quando ela se conta
 *  quando o primeiro contrato começou há menos de um ano (`ocupacaoDesde`, nulo
 *  numa janela inteira) e o preço pedido. */
type Leitura = {
  disponibilidade: Disponibilidade;
  ocupacao: number | null;
  ocupacaoDesde: string | null;
  pedido: number;
};

function leituraDe(linha: LinhaDeUnidade, hoje: string): Leitura {
  const ocupacao = ocupacaoDosUltimos12Meses(linha.contratosDaUnidade.map((x) => x.contrato), hoje);
  return {
    disponibilidade: disponibilidadeDe(linha),
    ocupacao: ocupacao ? percentagemDaOcupacao(ocupacao) : null,
    ocupacaoDesde: ocupacao?.peloPrimeiro ? ocupacao.desde : null,
    pedido: totalDe(linha.unidade),
  };
}

/** Os quartos de todas as casas que se gerem, como coisas: o que são, quanto se
 *  pede por eles, quando estão livres e quanto estiveram ocupados.
 *
 *  **O quarto como coisa**, desde 11 de novembro de 2026 (caderno
 *  `docs/cadernos/2026-11-11-quartos.md`, aprovado pelo Bruno: "nos quartos a
 *  informação parece-me redundante com a que está existente nos contratos").
 *  Até aí os Quartos diziam quem lá morava, quanto pagava, se tinha pago e até
 *  quando, que é o que os Contratos e os Inquilinos dizem por inteiro. Agora o
 *  cartão diz o quarto, a casa, até três atributos, **o preço pedido** e, no
 *  lugar de quem lá mora, **a disponibilidade**; a tabela junta a área e **a
 *  ocupação dos últimos doze meses**, que é o que se quer comparar entre
 *  quartos. O atraso saiu da lista e dos filtros.
 *
 *  **Os filtros são menus, e não filas de pílulas.** Um botão por critério,
 *  que diz o que está escolhido e abre a lista inteira — com pesquisa quando
 *  as casas forem muitas, com escolha múltipla e com a contagem do que cada
 *  opção daria. As pílulas servem para duas ou três opções que nunca crescem;
 *  as casas crescem com o negócio, e com trinta a fila não acabava. No
 *  telemóvel é um botão só, "Filtros", que abre a mesma lista numa folha.
 *
 *  **Os filtros vivem no endereço** (`casa`, `estado`, `q`, `vista`), e não no
 *  estado da página. É o que deixa o Painel mandar para cá já filtrado —
 *  `/quartos?estado=disponivel` — e o que faz o voltar atrás do browser desfazer
 *  um filtro em vez de sair da página. A mecânica — o histórico, a pesquisa,
 *  os dois "Limpar" — é a de todas as listas da gestão e está no
 *  `useFiltrosNoEndereco` (`gestao/filtros.ts`); aqui ficam os critérios.
 *
 *  **Só quartos.** Uma casa arrendada inteira não é um quarto e não entra aqui,
 *  nem como linha nem como opção de um filtro Tipo: por decisão do Bruno a 6 de
 *  outubro de 2026, o quarto é parte de uma casa e não o contrário, e uma casa
 *  inteira gere-se como casa, na página Casas. Quem lá mora está nos
 *  Inquilinos. A "unidade" continua a existir no modelo — é o que o SaaS
 *  cobra e o que a Ocupação do Painel conta —, mas não se mostra como um tipo
 *  de quarto. Pela mesma razão, o filtro Casa só lista as casas arrendadas por
 *  quartos.
 *
 *  **Duas vistas da mesma lista, e os cartões primeiro.** Os cartões lêem-se de
 *  cima para baixo; a tabela compara — catorze quartos lado a lado,
 *  ordenáveis. Os cartões são a vista de origem, por decisão do Bruno a 6 de
 *  outubro de 2026, e a tabela pede-se com `vista=tabela`; um endereço antigo
 *  com `vista=cartoes` continua a dar cartões. No telemóvel é sempre cartões:
 *  sete colunas não cabem em 375 píxeis sem rolar para o lado, e uma tabela
 *  que rola para o lado esconde metade de cada linha.
 *
 *  Sem "Exportar" nem "Adicionar quarto" por agora. Estão no desenho e não
 *  estão aqui porque ainda não fazem nada, e um botão que não faz nada é pior
 *  do que nenhum: ensina que os botões desta página podem mentir. */
export function Quartos() {
  const gestao = useGestao();
  const filtros = useFiltrosNoEndereco(CRITERIOS);
  const estreito = useMediaQuery(ECRA_ESTREITO);
  const [abertoId, setAbertoId] = useState<string | null>(null);
  /* A frase de um quarto retirado pela ficha dele, que a fecha: fica por cima
     da lista, onde ele estava, como na ficha da casa (`aoRetirar`). Sai quando
     se abre outra ficha. */
  const [retirado, setRetirado] = useState<string | null>(null);
  const abrir = (id: string) => { setRetirado(null); setAbertoId(id); };
  const [aFiltrar, setAFiltrar] = useState(false);
  const campo = useRef<HTMLInputElement>(null);

  /* A guarda das rotas já só deixa cá chegar a gestão; isto é o que fica se
     um dia alguém montar a página noutro sítio. */
  if (!gestao) return null;

  /* Só os quartos, e só as casas que se arrendam por quartos. A camada da
     gestão dá todas as unidades, casas inteiras incluídas, porque é delas que
     se conta a cobrança e a ocupação; a página escolhe o que é seu. */
  const { hoje } = gestao;
  const quartos = gestao.unidades.filter((l) => l.unidade.tipo === "quarto");
  const casas = gestao.casas.filter((c) => c.regime === "quartos");

  /* As casas vão separadas por vírgulas, pela ordem das casas: `casa=c1,c3`. */
  const casasEscolhidas = filtros.escolhidos("casa", casas);
  /* Os estados também se juntam, separados por vírgulas, e um quarto entra se
     estiver em qualquer um deles: `estado=reservado,disponivel` é o que está
     por ocupar. */
  const estados = filtros.escolhidos("estado", FILTROS_DE_ESTADO);
  /* O que cada quarto diz além da linha, contado uma vez para os cartões e a
     tabela. */
  const leituras = new Map(quartos.map((l) => [l.unidade.id, leituraDe(l, hoje)]));
  const ler = (l: LinhaDeUnidade) => leituras.get(l.unidade.id) ?? leituraDe(l, hoje);
  const noEstado = (l: LinhaDeUnidade) => estados.length === 0 || estados.some((e) => passaNoEstado(l, e));
  const emCartoes = estreito || filtros.ler("vista") !== "tabela";

  const procuradas = palavrasDe(filtros.procura);
  const naCasa = (l: LinhaDeUnidade) => casasEscolhidas.length === 0 || casasEscolhidas.includes(l.casa.id);
  const naPesquisa = (l: LinhaDeUnidade) => procuradas.length === 0 || encontra(l, procuradas);
  const visiveis = quartos.filter((l) => naCasa(l) && noEstado(l) && naPesquisa(l));
  const filtrado = casasEscolhidas.length > 0 || estados.length > 0 || procuradas.length > 0;
  const filtrosActivos = casasEscolhidas.length + estados.length;

  const conta = (n: number) => contagem(n, "quarto", "quartos");
  const nenhuma = "Nenhum quarto com estes filtros.";
  const resultado = filtrado ? `${visiveis.length} de ${conta(quartos.length)}` : null;

  /* Quanto daria cada opção, com os outros filtros como estão: a contagem de
     uma casa respeita o estado e a pesquisa, e a de um estado respeita as
     casas e a pesquisa. A linha "Todas" conta o mesmo sem escolha nenhuma no
     critério. */
  const semCriterioDeCasa = quartos.filter((l) => noEstado(l) && naPesquisa(l));
  const semCriterioDeEstado = quartos.filter((l) => naCasa(l) && naPesquisa(l));
  const opcoesDeCasa = contarOpcoes(casas, semCriterioDeCasa, (l, id) => l.casa.id === id);
  const opcoesDeEstado = contarOpcoes(FILTROS_DE_ESTADO, semCriterioDeEstado, passaNoEstado);
  const resumoDasCasas = resumoDaEscolha(casasEscolhidas, casas, ["casa", "casas"]);
  const resumoDosEstados = resumoDaEscolha(estados, FILTROS_DE_ESTADO, ["estado", "estados"]);
  const etiquetas = [
    ...filtros.etiquetas("casa", casasEscolhidas, casas),
    ...filtros.etiquetas("estado", estados, FILTROS_DE_ESTADO),
  ];

  /* Cada lista de opções é a mesma no menu do computador e na folha do
     telemóvel: escreve-se uma vez e põe-se nos dois sítios. */
  const listaDasCasas = (
    <ListaDeOpcoes
      rotulo="Casa"
      opcoes={opcoesDeCasa}
      escolhidas={casasEscolhidas}
      aoMudar={(ids) => filtros.escolher("casa", ids)}
      procuravel={casas.length > 6}
      unidade={["quarto", "quartos"]}
      todas={{ nome: "Todas", conta: semCriterioDeCasa.length }}
    />
  );
  const listaDosEstados = (
    <ListaDeOpcoes
      rotulo="Estado"
      opcoes={opcoesDeEstado}
      escolhidas={estados}
      aoMudar={(ids) => filtros.escolher("estado", ids)}
      unidade={["quarto", "quartos"]}
      todas={{ nome: "Todos", conta: semCriterioDeEstado.length }}
    />
  );

  /* O subtítulo diz o que há, e só o que há: "1 reservado" quando há um, nada
     quando não há nenhum. "0 disponíveis" é uma parte da frase a dizer que
     aquela parte não existe. Conta-se aqui, sobre os quartos, e não no resumo
     da gestão, que conta as unidades todas e meteria a casa inteira nos
     ocupados. */
  const quantos = (estado: EstadoDaUnidade) => quartos.filter((l) => l.estado === estado).length;
  const partes = [
    quantos("ocupado") > 0 && contagem(quantos("ocupado"), "ocupado", "ocupados"),
    quantos("reservado") > 0 && contagem(quantos("reservado"), "reservado", "reservados"),
    quantos("disponivel") > 0 && contagem(quantos("disponivel"), "disponível", "disponíveis"),
  ].filter(Boolean).join(", ");
  const subtitulo = quartos.length === 0
    ? gestao.casas.length === 0
      ? "Ainda sem casas nem quartos"
      : casas.length === 0
        ? "As casas que gere estão arrendadas inteiras"
        : `${contagem(casas.length, "casa", "casas")}, ainda sem quartos registados`
    : `${conta(quartos.length)} em ${contagem(casas.length, "casa", "casas")} · ${partes}`;

  /* A ordem por que os quartos chegam — por casa, na ordem das casas, e por
     nome dentro de cada uma — é a da coluna Quarto. Guarda-se a posição de
     cada um em vez de voltar a comparar casas e nomes: é uma ordem só, escrita
     num sítio só, na camada da gestão. */
  const posicao = new Map(quartos.map((l, i) => [l.unidade.id, i]));

  const colunas: Coluna<LinhaDeUnidade>[] = [
    {
      chave: "quarto",
      titulo: "Quarto",
      /* É o cabeçalho da linha, e "Quarto 1" há três. A casa vai junto para o
         leitor de ecrã, que a ouve em cada célula da linha; quem vê tem-na na
         coluna ao lado. */
      celula: (l) => <>{l.unidade.nome}<span className="o-sr-only">, {l.casa.nome}</span></>,
      ordenar: (a, b) => (posicao.get(a.unidade.id) ?? 0) - (posicao.get(b.unidade.id) ?? 0),
    },
    { chave: "casa", titulo: "Casa", celula: (l) => l.casa.nome },
    {
      chave: "area",
      titulo: "Área",
      numerica: true,
      celula: (l) => (l.unidade.area !== undefined ? textoDaArea(l.unidade.area) : <SemValor dito="Área por preencher" />),
      /* Sem área conta como zero: na ordem ascendente fica à frente, à vista de
         quem a vai preencher. */
      ordenar: (a, b) => (a.unidade.area ?? 0) - (b.unidade.area ?? 0),
    },
    {
      chave: "pedido",
      titulo: "Preço pedido",
      numerica: true,
      celula: (l) => euros(ler(l).pedido),
      ordenar: (a, b) => ler(a).pedido - ler(b).pedido,
    },
    {
      chave: "estado",
      titulo: "Estado",
      celula: (l) => <span className={etiquetaDoEstado(l).classe}>{etiquetaDoEstado(l).nome}</span>,
    },
    {
      chave: "disponibilidade",
      titulo: "Disponibilidade",
      celula: (l) => ler(l).disponibilidade.frase,
      /* Pelo dia em que o quarto fica livre sem mais nada marcado (decisão 3):
         os que nunca tiveram contrato à frente, que estão livres desde sempre,
         depois os livres há mais tempo, e por fim os que vagam a seguir. */
      ordenar: (a, b) => (ler(a).disponibilidade.livreEm ?? "").localeCompare(ler(b).disponibilidade.livreEm ?? ""),
    },
    {
      chave: "ocupacao",
      titulo: "Ocupação (12 meses)",
      numerica: true,
      /* Num quarto cujo primeiro contrato começou há menos de um ano a janela é
         mais curta, e a célula di-lo na mesma linha ("100 % desde 12 Out"): ao
         lado de um quarto com o ano inteiro, os dois números não são da mesma
         janela, e a coluna é para comparar (decisões 3 e 4). */
      celula: (l) => {
        const { ocupacao: p, ocupacaoDesde } = ler(l);
        if (p === null) return <SemValor dito="Sem contratos" />;
        return (
          <span className="quartos__ocupacao">
            {`${p}\u202F%`}
            {ocupacaoDesde && <span className="quartos__desde"> desde {diaCurto(ocupacaoDesde, hoje)}</span>}
          </span>
        );
      },
      /* Sem contratos não há ocupação, e não é zero: fica abaixo do zero. Na
         mesma percentagem, a de um ano inteiro vem primeiro na ordem
         decrescente: diz mais do que a de uma janela curta. */
      ordenar: (a, b) => (ler(a).ocupacao ?? -1) - (ler(b).ocupacao ?? -1)
        || Number(ler(a).ocupacaoDesde === null) - Number(ler(b).ocupacaoDesde === null),
    },
  ];

  /* A ficha lê da lista e não de uma cópia guardada ao abrir: assim acompanha
     o que mudar enquanto está aberta. Procura em todos os quartos, e não só
     nos visíveis — mudar um filtro com a ficha aberta não a fecha. */
  const aberta = abertoId ? quartos.find((l) => l.unidade.id === abertoId) : undefined;

  return (
    <Pagina titulo="Quartos" subtitulo={subtitulo}>
      <OQueSeFez frase={retirado} />
      {quartos.length === 0 ? (
        gestao.casas.length > 0 && casas.length === 0 ? (
          <EstadoVazio
            titulo="Só casas inteiras"
            ligacao={<Link className="o-btn o-btn--secondary" to="/casas">Ir às Casas</Link>}
          >
            <p>
              As casas que gere estão arrendadas inteiras, e uma casa inteira vive na página Casas. Os quartos
              aparecem aqui quando houver uma casa arrendada por quartos.
            </p>
          </EstadoVazio>
        ) : (
          <EstadoVazio
            titulo="Os quartos"
            cena="quartos"
            ligacao={<Link className="o-btn o-btn--secondary" to="/casas">Ir às Casas</Link>}
          >
            <p>
              Os quartos nascem com a casa, no "Nova casa", e acrescentam-se depois na ficha dela. Aqui vêem-se todos,
              de todas as casas, com o preço pedido, quando ficam livres e quanto estiveram ocupados.
            </p>
          </EstadoVazio>
        )
      ) : (
        <>
          <div className="o-filterbar">
            <div className="o-filterbar__controls">
              <CampoDePesquisa
                campo={campo}
                rotulo="Pesquisar quarto ou casa"
                valor={filtros.procura}
                aoMudar={filtros.procurar}
              />

              {/* No computador, um menu por critério. Com uma casa só não há o
                  que escolher, e o menu da casa não aparece. */}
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
              {/* A vista não é um filtro: é a forma de ver o que os filtros
                  deixam. Vai para o fim da barra e só existe onde há escolha —
                  abaixo dos 641 píxeis é sempre cartões. São duas opções que
                  nunca crescem, e por isso ficam pílulas; por extenso, porque o
                  sprite não tem um desenho que diga "tabela" sem hesitação. */}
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

          {/* O "Limpar filtros" está logo acima, ao lado da contagem: um
              segundo botão igual no vazio eram dois caminhos para o mesmo gesto
              a trinta píxeis um do outro. */}
          {emCartoes ? (
            visiveis.length === 0 ? (
              <p className="o-caption">{nenhuma}</p>
            ) : (
              <div className="residente__lista quartos__cartoes o-stagger o-stagger--fade">
                {visiveis.map((l) => (
                  <CartaoDaUnidade key={l.unidade.id} linha={l} leitura={ler(l)} aoAbrir={() => abrir(l.unidade.id)} />
                ))}
              </div>
            )
          ) : (
            /* Sem resultados, a tabela fica montada com a linha vazia dela: a
               ordem escolhida vive lá dentro, e uma pesquisa que passasse por
               zero linhas desmontava-a e devolvia-a à ordem de origem. */
            <Tabela
              linhas={visiveis}
              colunas={colunas}
              chave={(l) => l.unidade.id}
              legenda="Quartos das casas geridas"
              ordemInicial={{ chave: "quarto", sentido: "asc" }}
              vazio={<p className="o-caption">{nenhuma}</p>}
              aoAbrir={(l) => abrir(l.unidade.id)}
              rotuloDaLinha={(l) => `Abrir ${l.unidade.nome}, ${l.casa.nome}`}
            />
          )}
        </>
      )}

      <FichaDaUnidade
        linha={aberta ?? null}
        hoje={hoje}
        aoFechar={() => setAbertoId(null)}
        aoRetirar={setRetirado}
      />

      <FolhaDeFiltros
        aberta={aFiltrar && estreito}
        aoFechar={() => setAFiltrar(false)}
        resultado={resultado}
        activos={filtrosActivos}
        visiveis={visiveis.length}
        unidade={["quarto", "quartos"]}
        aoLimpar={filtros.limparEscolhas}
      >
        {casas.length > 1 && <SeccaoDeFiltro titulo="Casa">{listaDasCasas}</SeccaoDeFiltro>}
        <SeccaoDeFiltro titulo="Estado">{listaDosEstados}</SeccaoDeFiltro>
      </FolhaDeFiltros>
    </Pagina>
  );
}

/* As células da tabela têm uma linha só, por decisão do Bruno a 6 de outubro
   de 2026. Sem legendas de valor por baixo: a tabela é para percorrer e
   comparar, e o pormenor de cada quarto vive na ficha, que se abre na própria
   linha e diz tudo isso. */

/** Uma célula sem valor: o traço a quem vê, e a palavra a quem ouve, que um
 *  traço lido em voz alta não diz nada. */
function SemValor({ dito }: { dito: string }) {
  return (
    <span className="o-table__muted">
      <span aria-hidden="true">—</span>
      <span className="o-sr-only">{dito}</span>
    </span>
  );
}

/** Um quarto na lista de cartões. O cartão inteiro é o alvo e não leva botão
 *  próprio: a seta à direita e a ficha abre por cima.
 *
 *  O essencial e só ele (caderno `docs/cadernos/2026-11-11-quartos.md`, decisão
 *  2): que quarto, de que casa, o que tem de seu — até três atributos curtos,
 *  só os preenchidos —, **o preço pedido** à direita e um estado só, o do
 *  quarto. No lugar de quem lá mora, que é dos Contratos e dos Inquilinos, **a
 *  disponibilidade**: "Ocupado até 15 Nov 2026", "Livre desde 16 Ago 2026".
 *
 *  A etiqueta vai do lado direito, junto ao valor, como nas Reservas do
 *  residente, por decisão do Bruno a 6 de outubro de 2026: colada ao nome,
 *  ficava ao lado dele num cartão e partia para a linha de baixo no vizinho, e
 *  o olho não a encontrava duas vezes no mesmo sítio. Num cartão estreito a
 *  etiqueta e o valor empilham-se (`.quartos__lado`, no gestao.css).
 *
 *  A disponibilidade e a casa vão na linha de baixo com a anatomia da linha
 *  "quem" dos cartões das Reservas: cada dado com o seu ícone a 16, a
 *  disponibilidade em tinta e com peso, a casa em acento e a negrito. Os
 *  atributos vão numa linha à parte, de texto de apoio, porque não são um dado
 *  com ícone: são o quarto descrito. As classes são as das Reservas
 *  (`reserva__*`), e não cópias delas. */
function CartaoDaUnidade({ linha, leitura, aoAbrir }: {
  linha: LinhaDeUnidade;
  leitura: Leitura;
  aoAbrir: () => void;
}) {
  const { unidade, casa } = linha;
  const estado = etiquetaDoEstado(linha);
  const atributos = atributosCurtos(unidade);
  return (
    <button type="button" className="o-card o-card--interactive residente__alvo" onClick={aoAbrir}>
      <span className="o-card__body residente__item">
        {/* O quarto: a capa das fotografias dele, ou a cama. */}
        <AzulejoDaUnidade unidade={unidade} />
        <span className="residente__texto">
          <span className="residente__nome">{unidade.nome}</span>
          <span className="reserva__meta reserva__meta--quem o-caption">
            <span>
              <Icone nome="calendar" tamanho={16} />
              {/* O ícone diz "quando" a quem vê; quem ouve precisa da palavra. */}
              <span className="o-sr-only">Disponibilidade:&nbsp;</span>
              <span className="reserva__nome">{leitura.disponibilidade.frase}</span>
            </span>
            <span className="reserva__quarto">
              <Icone nome="building" tamanho={16} />
              {casa.nome}
            </span>
          </span>
          {atributos.length > 0 && (
            <span className="o-caption quartos__atributos">{atributos.join(" · ")}</span>
          )}
        </span>
        {/* Irmão do bloco de texto e não filho dele, como a etiqueta das
            Reservas: a fila do cartão está centrada, e o estado e o valor
            ficam no meio da altura em vez de colados ao nome. */}
        <span className="quartos__lado">
          <span className={estado.classe}>{estado.nome}</span>
          <span className="quartos__valor">
            {euros(leitura.pedido)}
            <span className="o-sr-only"> pedidos por mês</span>
          </span>
        </span>
        <Icone nome="chevronRight" className="residente__seta" />
      </span>
    </button>
  );
}
