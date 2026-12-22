import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Pagina } from "./Pagina";
import { EstadoVazio } from "../componentes/EstadoVazio";
import { Tabela } from "../componentes/Tabela";
import type { Coluna, Ordem } from "../componentes/Tabela";
import { Seletor } from "../componentes/Seletor";
import { FiltroEmMenu, ListaDeOpcoes } from "../componentes/FiltroEmMenu";
import { BotaoDosFiltros, FiltrosAplicados, FolhaDeFiltros, SeccaoDeFiltro } from "../componentes/Filtros";
import { Pessoa } from "../componentes/Pessoa";
import { NomeQueCabe } from "../componentes/NomeQueCabe";
import { EtiquetaDoCartao } from "../componentes/EtiquetaDoCartao";
import { CampoDePesquisa } from "../componentes/CampoDePesquisa";
import { Icone } from "../lib/Icone";
import { ECRA_ESTREITO, useMediaQuery } from "../lib/ecra";
import { abreviarApelido, contagem, euros } from "../lib/formato";
import { useGestao } from "../gestao/dados";
import type { LinhaDeInquilino } from "../gestao/dados";
import {
  contarOpcoes, encontraPalavras, ordemDoEndereco, ordemParaOEndereco, palavrasDe, resumoDaEscolha,
  useFiltrosNoEndereco,
} from "../gestao/filtros";
import {
  FILTROS_DE_ESTADO_DO_INQUILINO, contarPorEstado, dataDoContrato, encontraNoTelemovel, estadoDoInquilino,
  fichaDoInquilino, passaNoEstado, textoDoContrato,
} from "../gestao/inquilinos";
import { useAberturaDaLista } from "../lib/scroll";
import { lerEmpresas, useEmpresas } from "../empresas/loja";
import type { Contrato } from "../dados/seed";

/** A firma da empresa que arrenda o contrato de alguém, quando é uma empresa: a
 *  pessoa é então o residente que ela indica. */
const firmaDoContrato = (c: Pick<Contrato, "empresa">) =>
  (c.empresa ? lerEmpresas().find((e) => e.id === c.empresa)?.firma ?? null : null);
import type { LigacaoDaLista } from "../lib/scroll";

/** Os critérios que se escolhem em menus, e que os dois "Limpar" tiram. */
const CRITERIOS = ["casa", "estado"] as const;

/** A ordem com que a tabela abre, e que não se escreve no endereço: a da
 *  camada da gestão, por casa e por unidade, que é a da coluna Quarto. */
const ORDEM_DE_ORIGEM: Ordem = { chave: "quarto", sentido: "asc" };

/** Procura-se na pessoa — nome, email, telemóvel — e em onde mora — unidade e
 *  casa —, com a regra de começo de palavra de `encontraPalavras`.
 *
 *  O telemóvel não entra no texto: compara-se à parte (`encontraNoTelemovel`),
 *  com os algarismos todos seguidos e só com números de três algarismos ou
 *  mais. Escrito como está, partia-se nos espaços: "912" não começava palavra
 *  nenhuma, e cada grupo solto apanhava o que não devia — "quarto 1 seixal"
 *  dava também o Ambrósio, pelo "101" do número dele. Seguido mas dentro do
 *  texto, o "3" de "quarto 3" começava o "351…" de toda a gente. As
 *  `procuradas` chegam com os algarismos juntos (`comAlgarismosJuntos`), e por
 *  isso "91 222", "+351 912" e o número colado de uma chamada encontram-no.
 *
 *  Só a própria pessoa: procurar o Nuno dá o Nuno, e não também a Rita, que
 *  mora com ele. Cada um tem a sua linha. */
function encontra(linha: LinhaDeInquilino, procuradas: string[]) {
  const { inquilino, unidade, casa } = linha;
  return encontraPalavras(
    `${inquilino.nome} ${inquilino.email} ${unidade.nome} ${casa.nome} ${firmaDoContrato(linha.contrato) ?? ""}`,
    procuradas,
    (p) => encontraNoTelemovel(inquilino.telemovel, p),
  );
}

/** As palavras da pesquisa com os grupos de algarismos seguidos juntos num só:
 *  "+351 91 222 22 22" passa a "351912222222", e "91 222" a "91222". Um
 *  número escreve-se e cola-se com os espaços de quem o escreveu, e cada
 *  telemóvel diz-se de outra maneira; junto, compara-se com o número inteiro.
 *  Um algarismo sozinho entre palavras fica como está, e é o de um quarto:
 *  "quarto 1 seixal". */
function comAlgarismosJuntos(procuradas: string[]): string[] {
  const juntas: string[] = [];
  const soAlgarismos = (p: string | undefined) => p !== undefined && /^\d+$/.test(p);
  for (const p of procuradas) {
    if (soAlgarismos(p) && soAlgarismos(juntas[juntas.length - 1])) juntas[juntas.length - 1] += p;
    else juntas.push(p);
  }
  return juntas;
}

/** As pessoas das casas que se gerem: quem lá mora, quem vai entrar e quem já
 *  saiu, e o estado de cada uma.
 *
 *  **O molde é a página Quartos**, peça a peça, e de propósito: a mesma barra
 *  de filtros, os mesmos menus com contagens, a mesma folha no telemóvel, a
 *  mesma tabela e os mesmos cartões. Quem aprendeu uma lista aprendeu as duas.
 *  A mecânica dos filtros no endereço é a partilhada (`useFiltrosNoEndereco`);
 *  aqui ficam os critérios — a casa e o estado da pessoa — e o que se procura.
 *
 *  **Os filtros vivem no endereço** (`casa`, `estado`, `q`, `vista`), como nos
 *  Quartos: é o que deixa outra página mandar para cá já filtrado —
 *  `/inquilinos?estado=atraso` — e o voltar atrás desfazer um filtro.
 *
 *  **A ficha é uma página, e leva a lista consigo.** O cartão e a linha da
 *  tabela abrem `/inquilinos/:id` e deixam no `location.state` o endereço da
 *  lista tal como estava (`VindoDaLista`): filtros, pesquisa, vista e ordem. O
 *  "Inquilinos" da ficha volta a esse endereço, e a lista aparece como se
 *  deixou. Quem entra na ficha por uma ligação não traz nada, e volta à lista
 *  inteira.
 *
 *  **Por isso a ordem da tabela também vive no endereço** (`ordem=contrato`,
 *  `ordem=-contrato`), ao contrário dos Quartos. Lá a ficha abre por cima e a
 *  tabela fica montada, com a ordem que tinha; cá a lista desmonta-se ao abrir
 *  a ficha, e quem ordenou por "Contrato até" para ver quem sai primeiro
 *  voltava a encontrá-la por quarto a cada pessoa que visse. Ordenar
 *  substitui a entrada do histórico em vez de empilhar, como a pesquisa: o
 *  voltar atrás é para desfazer filtros, e não para percorrer as ordens por
 *  que se passou. Não é um filtro, e os "Limpar" não lhe tocam.
 *
 *  **Sem filtro, os atuais.** Quem saiu não aparece na lista de origem, por
 *  decisão do Bruno a 6 de outubro de 2026, e não há separador "Antigos" para
 *  isso: com um quarto por pessoa por ano, daqui a três anos haveria três
 *  antigos por cada atual, e a lista do dia a dia ficava soterrada. Mas o
 *  histórico de uma pessoa não acaba quando ela entrega a chave, e por isso
 *  quem saiu continua a uma distância curta, por três caminhos:
 *  - **a pesquisa encontra toda a gente** — quem procura um nome não tem de
 *    saber se a pessoa ainda lá mora; os que saíram vêm no fim, com "Saiu";
 *  - **o filtro Estado tem "Saíram"**, e a linha de cima diz "Atuais" e não
 *    "Todos", para não mentir na contagem — e, a pesquisar, quando quem saiu
 *    também entra, diz "Todos", pela mesma razão;
 *  - **quem saiu com assuntos por fechar não sai da lista**: a dever, o estado
 *    dele é "Em atraso"; com a caução ainda por devolver, é "Caução por
 *    devolver". Os dois passam à frente de "Saiu", e uma pendência não
 *    desaparece de vista no momento em que é mais fácil esquecê-la — decisão
 *    do Bruno a 6 de outubro de 2026, a do Diogo, que entregou a chave a 31
 *    de agosto e ainda espera a caução.
 *  Ninguém se arquiva à mão: passa a antigo quando o último contrato acaba e
 *  não fica nada por acertar.
 *
 *  **Os cartões são a vista de origem**, por decisão do Bruno a 6 de outubro de
 *  2026, e a tabela pede-se com `vista=tabela`; no telemóvel é sempre cartões.
 *
 *  Sem "Adicionar inquilino" nem "Exportar": ainda não há onde gravar, e um
 *  botão que não faz nada ensina que os botões desta página podem mentir. */
export function Inquilinos() {
  const gestao = useGestao();
  /* As firmas das empresas que arrendam, que os cartões lêem. */
  useEmpresas();
  const filtros = useFiltrosNoEndereco(CRITERIOS);
  const estreito = useMediaQuery(ECRA_ESTREITO);
  const [aFiltrar, setAFiltrar] = useState(false);
  const campo = useRef<HTMLInputElement>(null);
  /* Ao abrir a ficha de alguém leva-se o endereço da lista e guarda-se onde
     ela estava, e o Voltar da ficha — que recua no histórico — encontra-a
     nesse sítio, com os mesmos filtros (`lib/scroll.ts`). */
  const daLista = useAberturaDaLista();

  /* A guarda das rotas já só deixa cá chegar a gestão. */
  if (!gestao) return null;

  const linhas = gestao.inquilinos;
  /* As casas onde há ou houve alguém, pela ordem das casas. Aqui entram as
     arrendadas inteiras — a Rita e o Nuno são inquilinos como os outros —, e
     não entra uma casa sem ninguém: seria uma opção do filtro que dá sempre
     zero, e uma casa a mais no "16 inquilinos em 4 casas". */
  const casas = gestao.casas.filter((c) => linhas.some((l) => l.casa.id === c.id));

  const casasEscolhidas = filtros.escolhidos("casa", casas);
  /* Os estados juntam-se como nos Quartos — `estado=aEntrar,aSair` é quem está
     a mudar —, e uma pessoa entra se estiver em qualquer um. */
  const estados = filtros.escolhidos("estado", FILTROS_DE_ESTADO_DO_INQUILINO);
  const emCartoes = estreito || filtros.ler("vista") !== "tabela";

  const procuradas = comAlgarismosJuntos(palavrasDe(filtros.procura));
  /* Sem estado escolhido, os atuais — e, a pesquisar, toda a gente: um nome
     procurado encontra quem saiu sem se ter de ir ao filtro. Atual é quem não
     está em "Saiu", e não quem tem contrato em vigor: quem saiu a dever ou com
     a caução por devolver tem outro estado, e por isso fica (`chaveDoEstado`,
     em `gestao/inquilinos.ts`). O "Atuais" do filtro deixa de fora o mesmo
     estado, e as duas contas não se podem separar. */
  const atual = (l: LinhaDeInquilino) => !passaNoEstado(l, "saiu");
  const noEstado = (l: LinhaDeInquilino) => estados.length === 0
    ? procuradas.length > 0 || atual(l)
    : estados.some((e) => passaNoEstado(l, e));
  const naCasa = (l: LinhaDeInquilino) => casasEscolhidas.length === 0 || casasEscolhidas.includes(l.casa.id);
  const naPesquisa = (l: LinhaDeInquilino) => procuradas.length === 0 || encontra(l, procuradas);
  const visiveis = linhas.filter((l) => naCasa(l) && noEstado(l) && naPesquisa(l));
  const filtrado = casasEscolhidas.length > 0 || estados.length > 0 || procuradas.length > 0;
  const filtrosActivos = casasEscolhidas.length + estados.length;

  const atuais = linhas.filter(atual);
  const conta = (n: number) => contagem(n, "inquilino", "inquilinos");
  const nenhum = "Nenhum inquilino com estes filtros.";
  /* "3 de 15": o total é o de onde se está a escolher — os atuais, ou toda a
     gente quando os que saíram entram, pela pesquisa ou pelo filtro. */
  const comOsQueSairam = procuradas.length > 0 || estados.includes("saiu");
  const resultado = filtrado
    ? `${visiveis.length} de ${conta(comOsQueSairam ? linhas.length : atuais.length)}`
    : null;

  /* Quanto daria cada opção, com os outros filtros como estão. Aqui cada
     pessoa está num estado só, e por isso as contagens do estado somam o
     "Todos". */
  const semCriterioDeCasa = linhas.filter((l) => noEstado(l) && naPesquisa(l));
  const semCriterioDeEstado = linhas.filter((l) => naCasa(l) && naPesquisa(l));
  const opcoesDeCasa = contarOpcoes(casas, semCriterioDeCasa, (l, id) => l.casa.id === id);
  const opcoesDeEstado = contarOpcoes(FILTROS_DE_ESTADO_DO_INQUILINO, semCriterioDeEstado, passaNoEstado);
  const resumoDasCasas = resumoDaEscolha(casasEscolhidas, casas, ["casa", "casas"]);
  const resumoDosEstados = resumoDaEscolha(estados, FILTROS_DE_ESTADO_DO_INQUILINO, ["estado", "estados"]);
  const etiquetas = [
    ...filtros.etiquetas("casa", casasEscolhidas, casas),
    ...filtros.etiquetas("estado", estados, FILTROS_DE_ESTADO_DO_INQUILINO),
  ];

  const listaDasCasas = (
    <ListaDeOpcoes
      rotulo="Casa"
      opcoes={opcoesDeCasa}
      escolhidas={casasEscolhidas}
      aoMudar={(ids) => filtros.escolher("casa", ids)}
      procuravel={casas.length > 6}
      unidade={["inquilino", "inquilinos"]}
      todas={{ nome: "Todas", conta: semCriterioDeCasa.length }}
    />
  );
  /* A linha de cima do Estado é o que se vê sem estado escolhido, e diz-o,
     como nos Contratos. Sem pesquisa são os atuais, e marcar todos os estados
     menos "Saíram" volta a ela. A pesquisar entra também quem saiu, e passa a
     "Todos", sem nada deixado de fora: "Atuais" a contar quem saiu mentia, e
     marcar de propósito os outros cinco estados voltava a "sem filtro" e
     trazia de novo quem se quis deixar de fora. */
  const listaDosEstados = (
    <ListaDeOpcoes
      rotulo="Estado"
      opcoes={opcoesDeEstado}
      escolhidas={estados}
      aoMudar={(ids) => filtros.escolher("estado", ids)}
      unidade={["inquilino", "inquilinos"]}
      todas={procuradas.length > 0
        ? { nome: "Todos", conta: semCriterioDeEstado.length }
        : { nome: "Atuais", conta: semCriterioDeEstado.filter(atual).length, deixaDeFora: ["saiu"] }}
    />
  );

  /* O subtítulo diz o que pede trabalho, e só o que há, pela ordem da pressa:
     "1 em atraso, 1 caução por devolver, 1 a entrar, 2 a sair". "Saiu" não
     entra — já não há nada a fazer —, nem "Em dia", que é o resto. Sem nada
     disto, fica o total. */
  const porEstado = contarPorEstado(linhas);
  const partes = [
    porEstado.atraso > 0 && `${porEstado.atraso} em atraso`,
    porEstado.caucao > 0 && contagem(porEstado.caucao, "caução por devolver", "cauções por devolver"),
    porEstado.aEntrar > 0 && `${porEstado.aEntrar} a entrar`,
    porEstado.aSair > 0 && `${porEstado.aSair} a sair`,
  ].filter(Boolean).join(", ");
  /* O total é o dos atuais, que é a lista que se vê sem filtro; as casas são as
     deles. */
  const casasDosAtuais = casas.filter((c) => atuais.some((l) => l.casa.id === c.id));
  const subtitulo = atuais.length === 0
    ? gestao.casas.length === 0
      ? "Ainda sem casas nem inquilinos"
      : `${contagem(gestao.casas.length, "casa", "casas")}, ainda sem inquilinos registados`
    : `${conta(atuais.length)} em ${contagem(casasDosAtuais.length, "casa", "casas")}${partes ? ` · ${partes}` : ""}`;

  /* A ordem por que as pessoas chegam — por casa, por unidade, e quem saiu no
     fim — é a da coluna Quarto. Guarda-se a posição de cada uma, como nos
     Quartos: é uma ordem só, escrita na camada da gestão. */
  const posicao = new Map(linhas.map((l, i) => [l.inquilino.id, i]));

  const colunas: Coluna<LinhaDeInquilino>[] = [
    {
      chave: "inquilino",
      titulo: "Inquilino",
      /* É o cabeçalho da linha: quem percorre a tabela célula a célula ouve de
         quem é o telemóvel. Numa casa inteira cada titular tem a sua linha, e
         por isso aqui não há "e Nuno Cardoso". */
      celula: (l) => (
        <span className="tabela__pessoa">
          <Pessoa fotografia={l.inquilino.fotografia} tamanho={30} />
          <span>{l.inquilino.nome}</span>
        </span>
      ),
      ordenar: (a, b) => a.inquilino.nome.localeCompare(b.inquilino.nome, "pt-PT"),
    },
    {
      chave: "quarto",
      titulo: "Quarto",
      /* "Quarto 1" há três; a casa vai junto para o leitor de ecrã, como nos
         Quartos. Na Moita diz "Casa inteira", que é o que lá se arrenda. */
      celula: (l) => <>{l.unidade.nome}<span className="o-sr-only">, {l.casa.nome}</span></>,
      ordenar: (a, b) => (posicao.get(a.inquilino.id) ?? 0) - (posicao.get(b.inquilino.id) ?? 0),
    },
    { chave: "casa", titulo: "Casa", celula: (l) => l.casa.nome },
    {
      chave: "telemovel",
      titulo: "Telemóvel",
      classe: "inquilinos__telemovel",
      celula: (l) => l.inquilino.telemovel,
    },
    {
      chave: "contrato",
      titulo: "Contrato até",
      celula: (l) => textoDoContrato(l),
      ordenar: (a, b) => dataDoContrato(a).localeCompare(dataDoContrato(b)),
    },
    {
      chave: "estado",
      titulo: "Estado",
      celula: (l) => {
        const estado = estadoDoInquilino(l);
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
    <Pagina titulo="Inquilinos" subtitulo={subtitulo}>
      {linhas.length === 0 ? (
        <EstadoVazio
          titulo="Os inquilinos"
          ligacao={<Link className="o-btn o-btn--secondary" to="/contratos">Ir aos Contratos</Link>}
        >
          <p>
            Os inquilinos entram com o contrato assinado: os titulares de um contrato preparado em "Novo contrato",
            quando se marca como assinado, e os de um contrato que se importa em "Importar contrato". Depois, na ficha
            de cada um, prepara-se a ligação para entrar na app.
          </p>
        </EstadoVazio>
      ) : (
        <>
          <div className="o-filterbar">
            <div className="o-filterbar__controls">
              {/* O campo das listas da gestão, o mesmo dos Quartos e dos
                  Contratos, e diz só "Pesquisar", por decisão do Bruno a 6 de
                  outubro de 2026. Esteve aqui um campo próprio que dizia "Nome
                  ou telemóvel" no telemóvel e media se cabia; a pesquisa
                  continua a encontrar pelo telemóvel, e é só o texto que
                  deixou de o anunciar. */}
              <CampoDePesquisa
                campo={campo}
                rotulo="Pesquisar inquilino, email, telemóvel, quarto ou casa"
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
              {/* A vista é a dos Quartos, com a mesma classe: a mesma escolha,
                  no mesmo sítio da barra. */}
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
                  <CartaoDoInquilino
                    key={l.inquilino.id}
                    linha={l}
                    ligacao={daLista.ligacao(fichaDoInquilino(l.inquilino.id))}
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
              chave={(l) => l.inquilino.id}
              legenda="Inquilinos das casas geridas"
              ordem={ordem}
              aoOrdenar={ordenar}
              vazio={<p className="o-caption">{nenhum}</p>}
              aoAbrir={(l) => daLista.abrir(fichaDoInquilino(l.inquilino.id))}
              rotuloDaLinha={(l) => `Abrir a ficha de ${l.inquilino.nome}`}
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
        unidade={["inquilino", "inquilinos"]}
        aoLimpar={filtros.limparEscolhas}
      >
        {casas.length > 1 && <SeccaoDeFiltro titulo="Casa">{listaDasCasas}</SeccaoDeFiltro>}
        <SeccaoDeFiltro titulo="Estado">{listaDosEstados}</SeccaoDeFiltro>
      </FolhaDeFiltros>
    </Pagina>
  );
}

/** Uma pessoa na lista de cartões. A anatomia é a dos cartões dos Quartos com
 *  os papéis trocados: lá o título é a unidade e a linha de baixo diz quem; cá
 *  o título é a pessoa e a linha de baixo diz onde.
 *
 *  É uma ligação, e não um botão: leva a outra página, e assim abre-se noutro
 *  separador como qualquer ligação. O cartão inteiro é o alvo, sem botão
 *  próprio, com a seta à direita.
 *
 *  O nome que não cabe numa linha passa a "Carolina M." (`NomeQueCabe`), em
 *  vez de deixar o apelido sozinho na linha de baixo a parecer outra pessoa. A
 *  unidade vai a acento e a negrito, no papel do quarto nas Reservas, com a
 *  cama ou, numa casa inteira, a casa; a casa vai a seguir, com o prédio. À
 *  direita, a etiqueta e a mensalidade, empilhadas num cartão estreito como
 *  nos Quartos. A quem saiu, a do último contrato: é o que pagava. */
function CartaoDoInquilino({ linha, ligacao }: {
  linha: LinhaDeInquilino;
  /** A ficha da pessoa, com a lista para o Voltar (`useAberturaDaLista`). */
  ligacao: LigacaoDaLista;
}) {
  const { inquilino, unidade, casa } = linha;
  const estado = estadoDoInquilino(linha);
  return (
    <Link {...ligacao} className="o-card o-card--interactive residente__alvo">
      <span className="o-card__body residente__item">
        <Pessoa fotografia={inquilino.fotografia} tamanho={48} />
        <span className="residente__texto">
          <span className="residente__nome">
            <NomeQueCabe
              completo={inquilino.nome}
              curto={abreviarApelido(inquilino.nome)}
              linha=".residente__nome"
            />
          </span>
          <span className="reserva__meta reserva__meta--quem o-caption">
            <span className="reserva__quarto">
              <Icone nome={unidade.tipo === "casa" ? "home" : "bed"} tamanho={16} />
              {unidade.nome}
            </span>
            <span>
              <Icone nome="building" tamanho={16} />
              {casa.nome}
            </span>
            {firmaDoContrato(linha.contrato) && <span>por conta de {firmaDoContrato(linha.contrato)}</span>}
          </span>
        </span>
        <span className="quartos__lado">
          <EtiquetaDoCartao etiqueta={estado} />
          <span className="quartos__valor">{euros(linha.mensalidade)}</span>
        </span>
        <Icone nome="chevronRight" className="residente__seta" />
      </span>
    </Link>
  );
}
