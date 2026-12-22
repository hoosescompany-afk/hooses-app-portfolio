import { useId, useState } from "react";
import type { ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { Pagina } from "./Pagina";
import { Nota } from "../componentes/Nota";
import { VoltarALista } from "../componentes/VoltarALista";
import { FichaDaUnidade } from "../componentes/FichaDaUnidade";
import { FolhaDoNovoContrato } from "../componentes/FolhaDoNovoContrato";
import { FotografiasDaUnidade } from "../componentes/FotografiasDaUnidade";
import { FaltasDoDocumento } from "../componentes/FaltasDoDocumento";
import { CartaoDoDocumento, CartaoDoRegulamento, Contactos, Linhas, OuPorPreencher, Seccao } from "../componentes/Fichas";
import type { Linha } from "../componentes/Fichas";
import {
  FolhaDaCasa, FolhaDaContaDaRenda, FolhaDoQuarto, FolhaDosDadosLegais, FolhaDosProprietarios,
} from "../componentes/FolhasDaCasa";
import { ListaDeEspacos } from "../componentes/ListaDeEspacos";
import { AvisosDaCasa } from "../componentes/AvisosDaCasa";
import { AcessosDaCasa } from "../componentes/AcessosDaCasa";
import { InstrucoesDaCasa } from "../componentes/InstrucoesDaCasa";
import { SeccaoDasRegras } from "../componentes/FolhaDasRegras";
import { AssinaturaDoProprietario } from "../componentes/AssinaturaDoProprietario";
import { emFaltaNoProprietario } from "../componentes/escritaDaCasa";
import { emFrase } from "../casas/novaCasa";
import { Icone } from "../lib/Icone";
import { contagem, data, euros, nomeDoMes } from "../lib/formato";
import { useFotografias } from "../lib/fotografias";
import { consumosDaCasa, moradaCompleta, nomeDosConsumos } from "../dados/seed";
import type { ContaDaRenda } from "../dados/seed";
import { useGestao } from "../gestao/dados";
import type { LinhaDeCasa, LinhaDeInquilino, LinhaDeUnidade } from "../gestao/dados";
import { fichaDoContrato, fichaDoRascunho, periodoEfectivo, textoDoPeriodo } from "../gestao/contratos";
import { estadoDoCartao } from "../gestao/quartos";
import {
  ANCORA_DOS_CREDITOS, avisoDaLicenca, avisoDoCertificado, avisoDosDadosLegais, donoDasFotografiasDaCasa, estadoDaCasa,
  etiquetaDaOcorrencia, legendaDaOcorrencia, legendaDaOcupacao, legendaDaUnidade, ligacoesDosRascunhos,
  ondeDaOcorrencia, quartosDaCasa,
  textoDaIdentificacaoPredial, textoDaLicenca, textoDaOcupacao, textoDoCertificado, textoDoRegime,
} from "../gestao/casas";
import { fichaDaOcorrencia } from "../gestao/manutencao";
import { useTopoDaFicha } from "../lib/scroll";
import { useFaltasDoRegulamento, vistaDoRegulamentoDaCasa } from "../contratacao/vistaDoRegulamento";
import type { VistaDoRegulamento } from "../contratacao/vistaDoRegulamento";
import { useModelosDaOrganizacao } from "../modelos/loja";
import { FolhaDaComissaoDaCasa } from "../componentes/FolhasDaComissao";
import { comissaoDaCasa, senhoriosEmDesacordo, taxa, useComissao } from "../comissao/loja";
import { FolhaDoInvestimento } from "../componentes/FolhaDoInvestimento";
import { useInvestimentos } from "../investimento/loja";
import { investimentoNaCompra, origemDoValor, temInvestimento, totalDaAquisicao, valorDaCasa } from "../investimento/modelo";
import { CreditosDaCasa } from "../componentes/CreditosDaCasa";
import { useDespesas } from "../despesas/loja";
import { eInvestimento, lancamentos } from "../despesas/modelo";

/** A lista de onde a ficha se abre, e para onde o Voltar leva. */
const LISTA = "/casas";

/** As secções que se editam por uma folha aberta daqui. Os quartos editam-se
 *  na ficha de cada um, e os espaços e as regras trazem as suas folhas. */
type FolhaDaFicha = "casa" | "proprietarios" | "conta" | "comissao" | "investimento" | "legais";

/** Onde se diz o que se acabou de fazer: na secção que mudou, por cima do que
 *  mudou. Os proprietários dizem-no dentro da folha deles, que fica aberta; os
 *  espaços e as regras, na secção deles. */
type OndeSeFez = "casa" | "quartos" | "conta" | "comissao" | "investimento" | "legais";

/** A ficha de uma casa, em `/casas/:id`: o que é, de quem é, para onde vai a
 *  renda, os papéis que a contratação pede, o que se arrenda nela e como está,
 *  os espaços comuns, o que pede manutenção, os documentos e as fotografias.
 *
 *  **É a casa como coisa**, e junta para ela o que as outras páginas lêem por
 *  objeto: os quartos são os dos Quartos, os contratos os dos Contratos, as
 *  pessoas as dos Inquilinos, e daqui leva-se a cada um. Nada se conta aqui —
 *  vem tudo contado da `LinhaDeCasa` (`gestao/dados.ts`) e escrito pelas
 *  palavras de `gestao/casas.ts`, as mesmas da lista.
 *
 *  **É aqui que vive a casa arrendada inteira**, que saiu dos Quartos por
 *  decisão do Bruno a 6 de outubro de 2026: no lugar dos quartos, a secção "A
 *  casa inteira", com o contrato e quem o assinou, ou o "Preparar contrato"
 *  quando está vaga. A Moita T2 volta a ter porta.
 *
 *  **Os quartos abrem a ficha da unidade por cima desta página**, a mesma
 *  folha dos Quartos, e não levam para lá: quem está a ver uma casa quer
 *  espreitar um quarto e continuar na casa. A folha traz o seu "Preparar
 *  contrato" num quarto vago, e as ligações dela fecham-na ao navegar.
 *
 *  Duas colunas no computador, como as outras fichas: à esquerda a casa, os
 *  donos, a conta e os papéis, que mudam pouco e se lêem de relance; à direita
 *  o que se arrenda nela e o que lá se passa. Numa coluna só a ordem é a da
 *  pressa e não a das colunas (`ficha-da-casa.css`). As secções são superfícies
 *  e não itens, e não se elevam (regra 6); os documentos são itens, e elevam-se.
 *  O primeiro dos documentos é sempre o regulamento interno da casa, que cada
 *  casa tem por ser casa, com a ligação para o partilhar.
 *
 *  **Edita-se secção a secção**, desde 12 de outubro de 2026 (caderno
 *  `docs/cadernos/2026-10-07-casa-configuravel.md`, secção 3): cada uma tem o
 *  seu "Editar", que abre o pop-up dela — a casa, os proprietários, a conta da
 *  renda e os dados legais (`FolhasDaCasa.tsx`), os espaços e as regras, que
 *  trazem a secção inteira (`ListaDeEspacos`, `SeccaoDasRegras`) —, e cada
 *  pop-up grava pela loja das casas (`casas/loja.ts`), que é quem diz o que se
 *  pode mudar e porquê. A recusa fica dentro do pop-up, que não fecha; o que se
 *  fez diz-se na secção que mudou, numa frase viva por cima do que mudou. Os
 *  quartos editam-se na ficha de cada um, por cima desta página, e aqui
 *  acrescentam-se. Uma casa arrendada inteira não tem quartos, espaços comuns
 *  nem regras de convivência, e não os mostra. A casa, os quartos, os espaços,
 *  os proprietários, o investimento e a comissão estão na base desde 12 de
 *  outubro de 2026, e o que o regulamento escreve da organização (o recheio, o
 *  tarifário, o modelo próprio) também. */
export function FichaDaCasa() {
  const gestao = useGestao();
  /* Os modelos da organização, subscritos: um modelo próprio do regulamento
     carregado nas Definições, aqui ou noutro aparelho, muda o que falta ao
     regulamento. */
  useModelosDaOrganizacao();
  const { id } = useParams();
  /* A unidade aberta na folha, e a do "Preparar contrato" da casa inteira.
     Antes de qualquer return, como todos os hooks. */
  const [abertaId, setAbertaId] = useState<string | null>(null);
  const [aPreparar, setAPreparar] = useState<string | null>(null);
  /* A folha de edição aberta, o "Acrescentar quarto", e a frase do que se fez
     e em que secção. As folhas ficam montadas e só mudam de `aberta`, para
     saírem com a animação delas. */
  const [aEditar, setAEditar] = useState<FolhaDaFicha | null>(null);
  const [aAcrescentar, setAAcrescentar] = useState(false);
  const [feito, setFeito] = useState<{ onde: OndeSeFez; frase: string } | null>(null);
  /* O que se fez é desta casa: andar para a ficha de outra não leva a frase
     nem uma folha aberta. */
  const [casaAntes, setCasaAntes] = useState(id);
  if (id !== casaAntes) {
    setCasaAntes(id);
    setAEditar(null);
    setAAcrescentar(false);
    setFeito(null);
  }
  useTopoDaFicha(id);

  /* A guarda das rotas já só deixa cá chegar a gestão; isto é o que fica se
     um dia alguém montar a página noutro sítio. */
  if (!gestao) return null;

  /* O Voltar é o partilhado com as outras fichas que se abrem de uma lista
     (`lib/scroll.ts`): vinda da lista, recua para ela como estava. */
  const voltar = <VoltarALista destino={LISTA} rotulo="Casas" />;
  const linha = gestao.linhasDasCasas.find((l) => l.casa.id === id);

  /* Um id que não está na lista: não existe, ou é de uma casa que este
     utilizador não gere — e a página não distingue as duas, como as outras
     fichas, para não dizer a ninguém que a casa existe noutra organização.
     Nunca uma página em branco. */
  if (!linha) {
    return (
      <div className="ficha-da-casa__topo">
        {voltar}
        <Pagina titulo="Casa não encontrada" subtitulo="Esta casa não existe ou não é uma das casas que gere." />
      </div>
    );
  }

  const { hoje } = gestao;
  const { casa } = linha;
  /* A folha lê da linha e não de uma cópia guardada ao abrir, para acompanhar
     o que mudar enquanto está aberta — como nos Quartos. */
  const aberta = abertaId ? linha.unidades.find((l) => l.unidade.id === abertaId) : undefined;
  const emPreparacao = new Set(linha.rascunhos.map((r) => r.unidade.id));
  const regulamento = vistaDoRegulamentoDaCasa(gestao, casa.id);
  const porQuartos = casa.regime === "quartos";
  const fraseDe = (onde: OndeSeFez) => (feito?.onde === onde ? feito.frase : null);
  /* Guardado: a folha fecha-se, e a frase fica na secção que mudou. Quem a
     abriu fecha-a, e não ela, para a página saber o que dizer. */
  const guardado = (onde: OndeSeFez) => (frase: string) => {
    setAEditar(null);
    setAAcrescentar(false);
    setFeito({ onde, frase });
  };
  const fecharAFolha = () => setAEditar(null);

  return (
    <>
      {/* O Voltar por cima do título, colado a ele, como nas outras fichas. O
          subtítulo diz onde fica e o que é, com a morada por inteiro: a de
          uma casa criada na app não traz a localidade, e a do seed traz. */}
      <div className="ficha-da-casa__topo">
        {voltar}
        <Pagina titulo={casa.nome} subtitulo={`${moradaCompleta(casa)} · ${casa.tipologia}`} />
      </div>

      <div className="ficha-da-casa">
        <div className="ficha-da-casa__coluna">
          <ACasa linha={linha} feito={fraseDe("casa")} aoEditar={() => setAEditar("casa")} />
          <Cartao classe="ficha-da-casa__proprietarios">
            <Proprietarios proprietarios={linha.proprietarios} aoEditar={() => setAEditar("proprietarios")} />
          </Cartao>
          <Cartao classe="ficha-da-casa__conta">
            {/* Com a chave da casa, para o "IBAN copiado" de uma casa não
                passar para a seguinte quando se anda para trás e para a
                frente entre fichas. */}
            <ContaDaRendaDaCasa
              key={casa.id}
              conta={casa.contaDaRenda}
              inteira={casa.regime === "inteira"}
              diaDeVencimento={gestao.diaDeVencimento}
              feito={fraseDe("conta")}
              aoEditar={() => setAEditar("conta")}
            />
          </Cartao>
          <Cartao classe="ficha-da-casa__comissao">
            <ComissaoDaCasa
              casaId={casa.id}
              senhorios={linha.proprietarios}
              feito={fraseDe("comissao")}
              aoEditar={() => setAEditar("comissao")}
            />
          </Cartao>
          <Cartao classe="ficha-da-casa__investimento">
            <InvestimentoNaFicha
              casaId={casa.id}
              concelho={casa.concelho}
              hoje={hoje}
              feito={fraseDe("investimento")}
              aoEditar={() => setAEditar("investimento")}
            />
          </Cartao>
          {/* Todos os créditos da casa num sítio só, com a mesma regra (caderno
              `2026-10-30-creditos.md`, decisão 2): o da compra e os das obras. */}
          <Cartao classe="ficha-da-casa__creditos" id={ANCORA_DOS_CREDITOS}>
            <CreditosDaCasa key={casa.id} casaId={casa.id} casa={casa.nome} hoje={hoje} />
          </Cartao>
          <Cartao classe="ficha-da-casa__legais">
            <DadosLegais linha={linha} feito={fraseDe("legais")} aoEditar={() => setAEditar("legais")} />
          </Cartao>
        </div>

        <div className="ficha-da-casa__coluna">
          <Cartao classe="ficha-da-casa__unidades">
            {linha.inteira ? (
              <ACasaInteira
                inteira={linha.inteira}
                rascunhos={linha.rascunhos}
                hoje={hoje}
                aoAbrir={setAbertaId}
                aoPreparar={setAPreparar}
              />
            ) : (
              <Quartos
                linha={linha}
                hoje={hoje}
                emPreparacao={emPreparacao}
                feito={fraseDe("quartos")}
                aoAbrir={setAbertaId}
                aoAcrescentar={() => setAAcrescentar(true)}
              />
            )}
          </Cartao>
          {/* Os espaços e as regras são de quem partilha a casa: numa casa
              arrendada inteira não há, e não fica um cartão vazio à espera. */}
          {porQuartos && (
            <Cartao classe="ficha-da-casa__espacos">
              <ListaDeEspacos casa={casa} espacos={linha.espacosEEquipamentos} />
            </Cartao>
          )}
          {porQuartos && (
            <Cartao classe="ficha-da-casa__regras">
              <SeccaoDasRegras casa={casa} />
            </Cartao>
          )}
          <Cartao classe="ficha-da-casa__avisos">
            <AvisosDaCasa casaId={casa.id} casa={casa.nome} />
          </Cartao>
          <Cartao classe="ficha-da-casa__acessos">
            <AcessosDaCasa
              casaId={casa.id}
              casa={casa.nome}
              quartos={linha.unidades.map((l) => l.unidade).filter((u) => u.tipo === "quarto")}
              hoje={hoje}
            />
          </Cartao>
          <Cartao classe="ficha-da-casa__instrucoes">
            <InstrucoesDaCasa casa={casa} espacos={linha.espacosEEquipamentos} />
          </Cartao>
          <Cartao classe="ficha-da-casa__manutencao">
            <Manutencao linha={linha} inquilinos={gestao.inquilinos} hoje={hoje} />
          </Cartao>
          <Cartao classe="ficha-da-casa__documentos">
            {/* Com a chave da casa, como a conta: o "Ligação copiada" e a
                ligação à mostra de uma casa não passam para a seguinte. */}
            <DocumentosDaCasa key={casa.id} documentos={linha.documentos} regulamento={regulamento} />
          </Cartao>
          <Cartao classe="ficha-da-casa__fotografias">
            <FotografiasDaUnidade casa={linha} />
          </Cartao>
        </div>
      </div>

      {/* Um quarto que sai da casa pela ficha dele fecha-a, e a frase fica nos
          Quartos, onde ele estava. */}
      <FichaDaUnidade
        linha={aberta ?? null}
        hoje={hoje}
        aoFechar={() => setAbertaId(null)}
        aoRetirar={guardado("quartos")}
      />
      <FolhaDoNovoContrato aberta={aPreparar !== null} aoFechar={() => setAPreparar(null)} unidadeId={aPreparar} />
      <FolhaDaCasa aberta={aEditar === "casa"} aoFechar={fecharAFolha} casaId={casa.id} aoGuardar={guardado("casa")} />
      <FolhaDosProprietarios aberta={aEditar === "proprietarios"} aoFechar={fecharAFolha} casaId={casa.id} />
      <FolhaDaContaDaRenda
        aberta={aEditar === "conta"}
        aoFechar={fecharAFolha}
        casaId={casa.id}
        aoGuardar={guardado("conta")}
      />
      <FolhaDaComissaoDaCasa
        aberta={aEditar === "comissao"}
        aoFechar={fecharAFolha}
        casaId={casa.id}
        casa={casa.nome}
        senhorios={linha.proprietarios.map((p) => ({
          id: p.id,
          nome: p.nome,
          outrasCasas: gestao.linhasDasCasas.filter((l) => l.casa.id !== casa.id && l.proprietarios.some((q) => q.id === p.id)).length,
        }))}
        aoGuardar={guardado("comissao")}
      />
      <FolhaDoInvestimento
        aberta={aEditar === "investimento"}
        aoFechar={fecharAFolha}
        casaId={casa.id}
        casa={casa.nome}
        hoje={hoje}
        aoGuardar={guardado("investimento")}
      />
      <FolhaDosDadosLegais
        aberta={aEditar === "legais"}
        aoFechar={fecharAFolha}
        casaId={casa.id}
        aoGuardar={guardado("legais")}
      />
      {/* Só para acrescentar, e só numa casa por quartos: o quarto que já
          existe edita-se na ficha dele, e uma casa inteira não ganha quartos —
          muda de regime. */}
      {porQuartos && (
        <FolhaDoQuarto
          aberta={aAcrescentar}
          aoFechar={() => setAAcrescentar(false)}
          casaId={casa.id}
          unidadeId={null}
          aoGuardar={guardado("quartos")}
        />
      )}
    </>
  );
}

/** A frase do que se acabou de fazer numa secção, por cima do que mudou — a
 *  do percurso do rascunho, a dos espaços e a das regras. Viva desde o
 *  princípio, para cada frase se ouvir quando muda; vazia, não ocupa o vão da
 *  pilha (`.percurso__feito`). */
function OQueSeFez({ frase }: { frase: string | null }) {
  return (
    <div role="status" className="percurso__feito">
      {frase && (
        <p className="percurso__frase">
          <Icone nome="info" tamanho={16} />
          <span>{frase}</span>
        </p>
      )}
    </div>
  );
}

/** O "Editar" de uma secção, no fim dela, como o das regras e o "Mudar
 *  condições" do rascunho: do tamanho do rótulo e à esquerda, numa linha com as
 *  outras ações da secção (`.editar-casa__accoes`). O que se vê é "Editar"; o
 *  que se ouve diz o quê, porque há um em cada secção. */
function Editar({ rotulo, aoCarregar }: { rotulo: string; aoCarregar: () => void }) {
  return (
    <button
      type="button"
      className="o-btn o-btn--secondary o-btn--sm"
      aria-haspopup="dialog"
      aria-label={rotulo}
      onClick={aoCarregar}
    >
      <Icone nome="edit" tamanho={16} />
      Editar
    </button>
  );
}

/** Uma superfície da ficha: o cartão de vidro da biblioteca, sem elevação — é
 *  secção e não item de uma lista. É o mesmo das outras fichas, com a classe
 *  que o põe no sítio dele quando a página tem uma coluna só. */
function Cartao({ classe, id, children }: { classe: string; id?: string; children: ReactNode }) {
  return (
    <div id={id} className={`o-card ${classe}`}>
      <div className="o-card__body">{children}</div>
    </div>
  );
}

/** A casa: a fotografia de capa, quando a há, e o que a casa é e como está —
 *  o estado da lista, a morada, a tipologia, o regime, a ocupação e as rendas
 *  do mês.
 *
 *  A capa é a primeira das fotografias da casa (`donoDasFotografiasDaCasa`; numa
 *  casa inteira, as da unidade dela), em largura inteira e por cima do corpo,
 *  como o cartaz dos cartões da comunidade. Vai a imagem grande e não a
 *  miniatura: a de 320 píxeis, esticada à coluna, desfazia-se num ecrã de
 *  densidade dupla. Sem fotografias não há lugar vazio à espera: a secção das
 *  fotografias, mais abaixo, é que diz que ainda não as há.
 *
 *  O estado leva por legenda quanto está em atraso e em quantos quartos, que é
 *  o que mais nenhuma linha diz; a ocupação leva o que fica de fora das
 *  ocupadas, que é o que explica uma casa Completa com "5 / 6".
 *
 *  A morada vai por inteiro, com o código postal, como o contrato a escreve
 *  (`moradaCompleta`), e o concelho e o distrito por baixo: são os dados do
 *  "Editar" desta secção (`FolhaDaCasa`), e o que se edita tem de se ver. */
function ACasa({ linha, feito, aoEditar }: {
  linha: LinhaDeCasa;
  feito: string | null;
  aoEditar: () => void;
}) {
  const { fotografias } = useFotografias(donoDasFotografiasDaCasa(linha));
  const capa = fotografias[0];
  const { casa, ocupacao, rendas, emAtraso } = linha;
  const estado = estadoDaCasa(linha);
  const atraso = emAtraso.unidades === 0 ? null
    : casa.regime === "inteira" ? euros(emAtraso.valor)
      : `${euros(emAtraso.valor)} · ${contagem(emAtraso.unidades, "quarto", "quartos")}`;
  const foraDasOcupadas = legendaDaOcupacao(linha);

  const linhas: Linha[] = [
    {
      rotulo: "Estado",
      valor: (
        <span className="residente__valor">
          <span className={estado.classe}>{estado.nome}</span>
          {atraso && <span className="o-caption legenda-de-valor">{atraso}</span>}
        </span>
      ),
    },
    { rotulo: "Morada", valor: moradaCompleta(casa) },
    { rotulo: "Concelho", valor: `${casa.concelho}, distrito de ${casa.distrito}` },
    { rotulo: "Tipologia", valor: casa.tipologia },
    { rotulo: "Regime", valor: textoDoRegime(linha) },
    /* Os consumos que a provisão paga e que um mês tem de ter facturados: só
       numa casa por quartos (caderno das contas do excedente, decisão 3). */
    ...(casa.regime === "quartos" ? [{ rotulo: "Consumos", valor: nomeDosConsumos(consumosDaCasa(casa)) }] : []),
    {
      rotulo: "Ocupação",
      /* "4 / 5" lido em voz alta é "quatro barra cinco": ao leitor de ecrã
         diz-se por palavras, como na tabela da lista. */
      valor: (
        <>
          <span aria-hidden="true">{textoDaOcupacao(linha)}</span>
          <span className="o-sr-only">{ocupacao.ocupadas} de {ocupacao.unidades} ocupadas</span>
          {foraDasOcupadas && <>{" "}<span className="o-caption legenda-de-valor">· {foraDasOcupadas}</span></>}
        </>
      ),
    },
    {
      rotulo: `Rendas de ${nomeDoMes(rendas.mes).toLowerCase()}`,
      /* O cobrado sobre o previsto, como na lista e no Painel. Sem nada
         previsto, sem contrato nenhum a correr, "0,00 € / 0,00 €" lia-se como
         uma casa que não pagou. */
      valor: rendas.previsto === 0 ? "Sem rendas previstas" : (
        <>
          <span aria-hidden="true">{euros(rendas.cobrado)} / {euros(rendas.previsto)}</span>
          <span className="o-sr-only">{euros(rendas.cobrado)} cobrados de {euros(rendas.previsto)}</span>
        </>
      ),
    },
  ];

  return (
    <div className="o-card ficha-da-casa__a-casa">
      {capa && <img className="ficha-da-casa__capa" src={capa.url} alt={`${casa.nome}, a fotografia de capa`} />}
      <div className="o-card__body">
        <Seccao nivel={2} titulo="A casa">
          <OQueSeFez frase={feito} />
          <Linhas linhas={linhas} />
          <div className="editar-casa__accoes">
            <Editar rotulo="Editar a casa" aoCarregar={aoEditar} />
          </div>
        </Seccao>
      </div>
    </div>
  );
}

/** Os donos da casa, pela ordem dela, que são o Senhorio dos contratos: o
 *  nome e os contactos, que ligam e escrevem, e o cônjuge quando é ele que tem
 *  de consentir (CC, art. 1682.º-A) — o que não é dono e por isso não assina
 *  como Senhorio, mas entra no contrato. Não têm ficha: não são pessoas da app.
 *
 *  Com mais do que um, a nota diz o que isso quer dizer para a contratação:
 *  todos assinam, cada um com o seu parágrafo (decisão do Bruno a 7 de outubro
 *  de 2026).
 *
 *  Desde 12 de outubro de 2026 (caderno da casa configurável):
 *    - **a assinatura guardada** de cada um, na linha "Assinatura" do painel
 *      dele (`AssinaturaDoProprietario`, secção 3-A), que vai na linha do
 *      Senhorio dos contratos gerados a seguir. É da pessoa e não da casa: a
 *      mesma aparece em todas as casas dela;
 *    - **o que lhe falta** para o contrato o escrever — um proprietário novo
 *      só tem de trazer o nome, o email e o telemóvel —, numa linha "Por
 *      preencher" e numa nota que diz o que isso trava, como os dados legais;
 *    - **"Editar"**, que abre a folha onde se escolhem, acrescentam, ordenam,
 *      editam e retiram (`FolhaDosProprietarios`). */
function Proprietarios({ proprietarios, aoEditar }: {
  proprietarios: LinhaDeCasa["proprietarios"];
  aoEditar: () => void;
}) {
  const emFalta = proprietarios.map((p) => emFaltaNoProprietario(p));
  return (
    <Seccao nivel={2} titulo={proprietarios.length > 1 ? "Proprietários" : "Proprietário"}>
      {proprietarios.length === 0 ? (
        <p className="o-caption">Sem proprietário registado nesta casa.</p>
      ) : proprietarios.map((p, i) => {
        const falta = emFrase(emFalta[i]);
        return (
          <Contactos
            key={p.id}
            pessoa={p}
            mais={[
              ...(p.conjuge ? [{ rotulo: "Cônjuge que consente", valor: p.conjuge.nome }] : []),
              ...(falta
                ? [{
                    rotulo: "Por preencher",
                    valor: <span className="o-text-tertiary">{falta.charAt(0).toUpperCase() + falta.slice(1)}</span>,
                  }]
                : []),
              { rotulo: "Assinatura", valor: <AssinaturaDoProprietario proprietario={p} /> },
            ]}
          />
        );
      })}
      {proprietarios.length > 1 && (
        <Nota>Todos assinam os contratos desta casa como Senhorio.</Nota>
      )}
      {emFalta.some((f) => f.length > 0) && (
        <Nota tom="aviso">
          O que falta a um proprietário fica escrito no contrato, no sítio dele, e o contrato desta casa não segue
          para assinatura até se preencher.
        </Nota>
      )}
      <div className="editar-casa__accoes">
        <Editar rotulo={proprietarios.length > 1 ? "Editar os proprietários" : "Editar o proprietário"} aoCarregar={aoEditar} />
      </div>
    </Seccao>
  );
}

/** Para onde vai a renda: o titular, como o banco o mostra, e o IBAN, com
 *  "Copiar IBAN". É uma conta por casa, a do senhorio e nunca a da gestão, e a
 *  nota diz quem paga para ela e até quando.
 *
 *  Uma linha por baixo da outra, e não rótulo e valor lado a lado: um IBAN e um
 *  titular de dois nomes não cabem ao lado do rótulo na coluna de 360.
 *
 *  Copia mesmo. Quando o browser recusa — sem permissão, fora de contexto
 *  seguro —, di-lo, em vez de fingir que copiou: o IBAN está à vista, e
 *  copia-se à mão.
 *
 *  "Copiar IBAN" e "Editar" vão na mesma linha, no fim, do mesmo tamanho dos
 *  botões das outras secções: são as duas ações da conta, e um botão grande
 *  a meio da secção e outro pequeno no fim liam-se como coisas de peso
 *  diferente. */
function ContaDaRendaDaCasa({ conta, inteira, diaDeVencimento, feito, aoEditar }: {
  conta: ContaDaRenda;
  /** Numa casa inteira não há residentes: há quem a arrenda. */
  inteira: boolean;
  diaDeVencimento: number;
  feito: string | null;
  aoEditar: () => void;
}) {
  const [copia, setCopia] = useState<"copiado" | "recusado" | null>(null);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(conta.iban);
      setCopia("copiado");
    } catch {
      setCopia("recusado");
    }
  }

  return (
    <Seccao nivel={2} titulo="Conta da renda">
      <OQueSeFez frase={feito} />
      <div className="ficha-da-casa__empilhadas">
        <Linhas
          linhas={[
            { rotulo: "Titular", valor: conta.titular },
            { rotulo: "IBAN", valor: conta.iban },
          ]}
        />
      </div>
      <Nota>
        {inteira ? "Quem arrenda esta casa paga" : "Os residentes desta casa pagam"} a renda para esta conta,
        até ao dia {diaDeVencimento} de cada mês. É a que os contratos escrevem e a que se vê na app.
      </Nota>
      <div className="editar-casa__accoes">
        <button type="button" className="o-btn o-btn--secondary o-btn--sm" onClick={copiar}>
          <Icone nome={copia === "copiado" ? "check" : "copy"} tamanho={16} />
          {copia === "copiado" ? "IBAN copiado" : "Copiar IBAN"}
        </button>
        <Editar rotulo="Editar a conta da renda" aoCarregar={aoEditar} />
      </div>
      {/* Viva desde o princípio, para a mudança se ouvir. */}
      <span className="o-sr-only" role="status">{copia === "copiado" ? "IBAN copiado." : ""}</span>
      {copia === "recusado" && (
        <Nota tom="aviso">O browser não deixou copiar. O IBAN está escrito por cima: selecione-o e copie-o à mão.</Nota>
      )}
    </Seccao>
  );
}

/** A comissão de gestão desta casa (caderno `2026-10-12-relatorios.md`, ponto
 *  3): a percentagem das rendas que vale nela — a dela, a do senhorio ou a da
 *  organização, e a nota diz qual — e o IVA, que é sempre o da organização.
 *  "Ver relatório" leva ao relatório da casa, que é onde a comissão se conta. */
function ComissaoDaCasa({ casaId, senhorios, feito, aoEditar }: {
  casaId: string;
  senhorios: readonly { id: string; nome: string }[];
  feito: string | null;
  aoEditar: () => void;
}) {
  const comissao = useComissao();
  const ids = senhorios.map((s) => s.id);
  const { percentagem, origem } = comissaoDaCasa(comissao, casaId, ids);
  const deQuem = origem.de === "senhorio" ? senhorios.find((s) => s.id === origem.proprietarioId)?.nome : undefined;
  return (
    <Seccao nivel={2} titulo="Comissão de gestão">
      <OQueSeFez frase={feito} />
      <div className="ficha-da-casa__empilhadas">
        <Linhas
          linhas={[
            { rotulo: "Percentagem das rendas", valor: taxa(percentagem) },
            { rotulo: "IVA da comissão", valor: taxa(comissao.iva) },
          ]}
        />
      </div>
      <Nota>
        {origem.de === "casa" && `É a desta casa; a da organização é de ${taxa(comissao.percentagem)}.`}
        {origem.de === "senhorio" && `É a de ${deQuem ?? "um senhorio"}, em todas as casas dele que não têm a sua.`}
        {origem.de === "organizacao" && "É a da organização, que muda nas Definições."}
        {origem.de !== "casa" && senhoriosEmDesacordo(comissao, ids) && " Os senhorios desta casa têm comissões diferentes: vale a do primeiro no contrato."}{" "}
        Conta-se sobre a renda habitacional que entra, e os Relatórios descontam-na ao senhorio.
      </Nota>
      <div className="editar-casa__accoes">
        <Link className="o-btn o-btn--secondary o-btn--sm" to={`/relatorios?casa=${casaId}`}>
          <Icone nome="chart" tamanho={16} />
          Ver relatório
        </Link>
        <Editar rotulo="Editar a comissão de gestão" aoCarregar={aoEditar} />
      </div>
    </Seccao>
  );
}

/** O investimento desta casa (caderno `2026-10-12-rentabilidade.md`): o que
 *  custou e quanto vale hoje. As obras somam-se das Despesas, onde se registam,
 *  e os créditos estão na secção deles, a seguir (`CreditosDaCasa`). Tudo
 *  opcional: sem o preço de compra, a secção diz para que serve, e os Relatórios
 *  não mostram a rentabilidade desta casa. */
function InvestimentoNaFicha({ casaId, concelho, hoje, feito, aoEditar }: {
  casaId: string;
  concelho: string;
  hoje: string;
  feito: string | null;
  aoEditar: () => void;
}) {
  const investimentos = useInvestimentos();
  const { despesas, regulares } = useDespesas();
  const inv = investimentos[casaId];
  const obras = lancamentos(despesas, regulares, "0000-01-01", hoje, hoje)
    .filter((l) => l.casaId === casaId && eInvestimento(l.categoria) && l.quemPaga === "senhorio" && !l.naoFeita)
    .reduce((s, l) => s + Math.round(l.valor * 100), 0) / 100;
  const valor = valorDaCasa(inv, concelho);

  const linhas: Linha[] = [];
  if (temInvestimento(inv)) {
    linhas.push(
      { rotulo: "Preço de compra", valor: `${euros(inv.compra.valor)} · ${data(inv.compra.data)}` },
      { rotulo: "Custos de aquisição", valor: euros(totalDaAquisicao(inv.aquisicao)) },
      { rotulo: "Obras e equipamento", valor: euros(obras) },
      { rotulo: "Investimento total", valor: euros(investimentoNaCompra(inv) + obras) },
    );
  }
  if (inv?.area) linhas.push({ rotulo: "Área", valor: `${inv.area.toLocaleString("pt-PT")} m²` });
  if (valor) linhas.push({ rotulo: "Valor hoje", valor: euros(valor.valor) });

  return (
    <Seccao nivel={2} titulo="Investimento">
      <OQueSeFez frase={feito} />
      {linhas.length > 0 && (
        <div className="ficha-da-casa__empilhadas">
          <Linhas linhas={linhas} />
        </div>
      )}
      {valor && <Nota>{origemDoValor(valor)}.</Nota>}
      {!temInvestimento(inv) && (
        <Nota>
          Com o preço e o dia da compra, os Relatórios mostram a rentabilidade desta casa. As obras registam-se nas
          Despesas{obras > 0 ? `, e já há ${euros(obras)} delas` : ""}.
        </Nota>
      )}
      {temInvestimento(inv) && obras === 0 && (
        <Nota>As obras e o equipamento registam-se nas Despesas, como "Obras e equipamento", e somam aqui.</Nota>
      )}
      <div className="editar-casa__accoes">
        <Editar rotulo="Editar o investimento" aoCarregar={aoEditar} />
      </div>
    </Seccao>
  );
}

/** Os dados legais que a contratação pede para gerar um contrato desta casa:
 *  a identificação predial, o certificado energético e a licença de utilização,
 *  nas três situações que os modelos conhecem.
 *
 *  O que falta não esconde a linha: diz "Por preencher", e uma nota diz o que
 *  isso trava — sem estes dados não se gera um contrato desta casa. O
 *  certificado avisa antes de caducar, e não só depois, e a licença que os
 *  modelos de quarto não sabem escrever também se diz. As frases são as de
 *  `gestao/casas.ts`.
 *
 *  Uma linha por baixo da outra, como a conta: a identificação predial é uma
 *  frase inteira da caderneta. Completam-se em "Editar" (`FolhaDosDadosLegais`),
 *  e podem ficar a meio: chegam aos poucos. */
function DadosLegais({ linha, feito, aoEditar }: {
  linha: LinhaDeCasa;
  feito: string | null;
  aoEditar: () => void;
}) {
  const doCertificado = avisoDoCertificado(linha);
  const daLicenca = avisoDaLicenca(linha);
  const emFalta = avisoDosDadosLegais(linha);
  return (
    <Seccao nivel={2} titulo="Dados legais">
      <OQueSeFez frase={feito} />
      <div className="ficha-da-casa__empilhadas">
        <Linhas
          linhas={[
            { rotulo: "Identificação predial", valor: <OuPorPreencher valor={textoDaIdentificacaoPredial(linha)} /> },
            { rotulo: "Certificado energético", valor: <OuPorPreencher valor={textoDoCertificado(linha)} /> },
            { rotulo: "Licença de utilização", valor: <OuPorPreencher valor={textoDaLicenca(linha)} /> },
          ]}
        />
      </div>
      {doCertificado && <Nota tom="aviso">{doCertificado}</Nota>}
      {daLicenca && <Nota tom="aviso">{daLicenca}</Nota>}
      {emFalta && <Nota tom="aviso">{emFalta}</Nota>}
      <div className="editar-casa__accoes">
        <Editar rotulo="Editar os dados legais" aoCarregar={aoEditar} />
      </div>
    </Seccao>
  );
}

/** Os quartos da casa, cada um com o estado e quem lá mora, a abrir a ficha
 *  dele por cima desta página. O caminho para a página dos Quartos já filtrada
 *  por esta casa vai no fim, para quem quiser a tabela.
 *
 *  Cada quarto edita-se — e retira-se — na ficha dele, que é onde se vê o que
 *  tem; aqui acrescenta-se ("Acrescentar quarto", `FolhaDoQuarto`). A frase
 *  do que se fez fica por cima da lista: o quarto que entrou, ou o que saiu
 *  pela ficha dele. */
function Quartos({ linha, hoje, emPreparacao, feito, aoAbrir, aoAcrescentar }: {
  linha: LinhaDeCasa;
  hoje: string;
  /** As unidades com um contrato em preparação. */
  emPreparacao: ReadonlySet<string>;
  feito: string | null;
  aoAbrir: (unidadeId: string) => void;
  aoAcrescentar: () => void;
}) {
  return (
    <Seccao nivel={2} titulo="Quartos">
      <OQueSeFez frase={feito} />
      {linha.unidades.length === 0 ? (
        <p className="o-caption">Esta casa ainda não tem quartos registados.</p>
      ) : (
        <ListaDeUnidades unidades={linha.unidades} hoje={hoje} emPreparacao={emPreparacao} aoAbrir={aoAbrir} />
      )}
      <Link className="residente__atalho" to={quartosDaCasa(linha.casa.id)}>
        Ver nos Quartos
        <Icone nome="chevronRight" tamanho={16} />
      </Link>
      <div className="editar-casa__accoes">
        <button type="button" className="o-btn o-btn--secondary o-btn--sm" aria-haspopup="dialog" onClick={aoAcrescentar}>
          <Icone nome="plus" tamanho={16} />
          Acrescentar quarto
        </button>
      </div>
    </Seccao>
  );
}

/** A casa arrendada inteira, no lugar dos quartos: a unidade numa linha como
 *  as dos quartos — o estado e quem lá mora, a abrir a ficha dela —, e por
 *  baixo o período e a mensalidade do contrato em vigor ou do próximo, com
 *  "Ver contrato". O período é o de facto (`periodoEfectivo`): com o contrato
 *  denunciado, a casa fica livre no dia da saída, e não no fim do prazo. Sem contrato, o preço pedido e "Preparar contrato", que
 *  abre o "Novo contrato" com a casa já escolhida; e, quando já há um em
 *  preparação, o caminho para ele, porque é provável que seja esse que se
 *  procura. Dois podem preparar-se ao mesmo tempo (`RascunhoDeContrato`), e
 *  por isso o botão não desaparece — e, havendo mais do que um, cada caminho
 *  diz de quem é (`ligacoesDosRascunhos`). */
function ACasaInteira({ inteira, rascunhos, hoje, aoAbrir, aoPreparar }: {
  inteira: LinhaDeUnidade;
  rascunhos: LinhaDeCasa["rascunhos"];
  hoje: string;
  aoAbrir: (unidadeId: string) => void;
  aoPreparar: (unidadeId: string) => void;
}) {
  const contrato = inteira.contrato ?? inteira.proximo;
  const emPreparacao = new Set(rascunhos.map((r) => r.unidade.id));
  const paraOsRascunhos = ligacoesDosRascunhos(rascunhos);
  const linhas: Linha[] = contrato
    ? [
        { rotulo: "Período", valor: textoDoPeriodo(periodoEfectivo(contrato)) },
        { rotulo: "Mensalidade", valor: euros(inteira.mensalidade) },
      ]
    : [{ rotulo: "Preço pedido", valor: euros(inteira.mensalidade) }];

  return (
    <Seccao nivel={2} titulo="A casa inteira">
      <ListaDeUnidades unidades={[inteira]} hoje={hoje} emPreparacao={emPreparacao} aoAbrir={aoAbrir} />
      <Linhas linhas={linhas} />
      {contrato ? (
        /* Sem estado de lista: a ficha do contrato é de outra lista, e o
           Voltar de lá leva aos Contratos (`lib/scroll.ts`). */
        <Link className="residente__atalho" to={fichaDoContrato(contrato.id)}>
          Ver contrato
          <Icone nome="chevronRight" tamanho={16} />
        </Link>
      ) : (
        <>
          {rascunhos.map((r, i) => (
            <Link key={r.rascunho.id} className="residente__atalho" to={fichaDoRascunho(r.rascunho.id)}>
              {paraOsRascunhos[i]}
              <Icone nome="chevronRight" tamanho={16} />
            </Link>
          ))}
          <button
            type="button"
            className="o-btn o-btn--primary ficha-da-casa__accao"
            onClick={() => aoPreparar(inteira.unidade.id)}
          >
            <Icone nome="contract" tamanho={20} />
            Preparar contrato
          </button>
        </>
      )}
    </Seccao>
  );
}

/** As unidades numa lista dentro do painel branco: o nome, por baixo quem lá
 *  mora ou desde quando está vaga (`legendaDaUnidade`), à direita a etiqueta —
 *  a dos cartões dos Quartos, com o atraso à frente do estado — e a seta.
 *
 *  Cada linha é um botão e abre a folha da unidade; são linhas de um painel e
 *  não cartões, como os contratos na ficha do inquilino, e por isso não se
 *  elevam: o que diz que se carregam é o nome a acento e a seta. */
function ListaDeUnidades({ unidades, hoje, emPreparacao, aoAbrir }: {
  unidades: readonly LinhaDeUnidade[];
  hoje: string;
  emPreparacao: ReadonlySet<string>;
  aoAbrir: (unidadeId: string) => void;
}) {
  return (
    <ul className="consumos__conta ficha-da-casa__lista">
      {unidades.map((l) => {
        const estado = estadoDoCartao(l);
        return (
          <li key={l.unidade.id}>
            <button
              type="button"
              className="residente__alvo residente__item ficha-da-casa__linha"
              aria-haspopup="dialog"
              onClick={() => aoAbrir(l.unidade.id)}
            >
              <span className="residente__texto">
                <span className="ficha-da-casa__nome">{l.unidade.nome}</span>
                <span className="o-caption">{legendaDaUnidade(l, hoje, emPreparacao.has(l.unidade.id))}</span>
              </span>
              <span className={estado.classe}>{estado.nome}</span>
              <Icone nome="chevronRight" tamanho={16} className="residente__seta" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** O que está em aberto na casa — problemas e sugestões que ainda esperam
 *  alguma coisa da gestão —, pela ordem da `LinhaDeCasa`: os problemas do
 *  urgente ao que pode esperar, as sugestões no fim, e na mesma pressa a mais
 *  antiga primeiro.
 *
 *  Cada uma com o assunto e, por baixo, a pressa, onde, quem e quando
 *  (`legendaDaOcorrencia`); à direita a etiqueta do estado, a mesma que o
 *  residente vê. As anónimas entram, sem autor e sem o quarto, que diria quem.
 *
 *  Linhas de um painel e não cartões, como os quartos: cada uma leva à
 *  Manutenção com a ficha dela aberta (`fichaDaOcorrencia`), que é onde se
 *  muda o estado e se responde, desde 12 de outubro de 2026. Aqui só se lê. */
function Manutencao({ linha, inquilinos, hoje }: {
  linha: LinhaDeCasa;
  /** Para o nome e o quarto de quem escreveu. */
  inquilinos: readonly LinhaDeInquilino[];
  hoje: string;
}) {
  /* Todos os espaços, e não só os que se reservam: uma ocorrência pode ter
     sido no estendal ou na casa de banho de serviço. */
  const { ocorrencias, espacosEEquipamentos, casa } = linha;
  return (
    <Seccao nivel={2} titulo="Manutenção">
      {ocorrencias.length === 0 ? (
        <p className="o-caption">Nada em aberto nesta casa.</p>
      ) : (
        <ul className="consumos__conta ficha-da-casa__lista">
          {ocorrencias.map((o) => {
            /* A gestão recebe as anónimas já sem autor; a guarda do `anonima`
               é para o dia em que um engano nos dados o deixasse passar. */
            const autor = !o.anonima && o.autorId
              ? inquilinos.find((l) => l.inquilino.id === o.autorId)
              : undefined;
            const quarto = autor && autor.casa.id === casa.id && autor.unidade.tipo === "quarto"
              ? autor.unidade.nome
              : null;
            const etiqueta = etiquetaDaOcorrencia(o);
            return (
              <li key={o.id}>
                <Link className="residente__alvo residente__item ficha-da-casa__linha" to={fichaDaOcorrencia(o.id)}>
                  <span className="residente__texto">
                    <span className="ficha-da-casa__nome">{o.assunto}</span>
                    <span className="o-caption">
                      {legendaDaOcorrencia(
                        o, ondeDaOcorrencia(o, espacosEEquipamentos, quarto), autor?.inquilino.nome ?? null, hoje,
                      )}
                    </span>
                  </span>
                  <span className={etiqueta.classe}>{etiqueta.nome}</span>
                  <Icone nome="chevronRight" tamanho={16} className="residente__seta" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Seccao>
  );
}

/** Os documentos da própria casa — os que existiam antes de qualquer contrato
 *  e valem para quem lá mora —, cada um a abrir o seu ficheiro. Os de cada
 *  contrato estão na ficha dele.
 *
 *  **O primeiro é o regulamento interno**, desde 11 de outubro de 2026 (caderno
 *  `docs/cadernos/2026-10-07-regulamento-da-casa.md`): a gestão não tem página
 *  de documentos, e é esta secção que o é, para o gestor e para o proprietário.
 *  Não é um ficheiro que alguém tenha de juntar — cada casa tem o seu, gerado
 *  dos dados dela —, e por isso a secção existe sempre, mesmo numa casa sem
 *  outros documentos. Por baixo dele, o que lhe falta, quando falta alguma
 *  coisa (`FaltasDoDocumento`), com a frase de cada falta por extenso. */
function DocumentosDaCasa({ documentos, regulamento }: {
  documentos: LinhaDeCasa["documentos"];
  /** `null` só se a vista não desse o regulamento de uma casa que mostra, o
   *  que não acontece: a ficha só se abre para as casas que a gestão gere. */
  regulamento: VistaDoRegulamento | null;
}) {
  return (
    <Seccao nivel={2} titulo="Documentos da casa">
      {!regulamento && documentos.length === 0 ? (
        <p className="o-caption">Ainda sem documentos desta casa.</p>
      ) : (
        /* Uma lista só, com o regulamento à cabeça: o mesmo vão entre todos os
           cartões, e o que falta ao regulamento logo por baixo dele. */
        <div className="residente__lista">
          {regulamento && <RegulamentoDaCasa regulamento={regulamento} />}
          {documentos.map((documento) => <CartaoDoDocumento key={documento.id} documento={documento} />)}
        </div>
      )}
    </Seccao>
  );
}

/** O que se diz por baixo da lista do que falta ao regulamento. A nota por
 *  omissão da lista fala do contrato em preparação; aqui importa onde cada
 *  falta aparece e o que ela trava: o regulamento vai no PDF de cada contrato
 *  da casa, e as faltas dele travam o envio para assinatura como as do
 *  contrato (`faltasDoContratoComOAnexo`). */
const NOTA_DAS_FALTAS = "Enquanto faltar algum, o regulamento abre com a falta escrita no sítio dela, por extenso, e "
  + "nenhum contrato desta casa segue para assinatura: é o mesmo texto que vai anexo a todos eles.";

/** O cartão do regulamento, com "Copiar ligação", e o que lhe falta por baixo.
 *
 *  Copia mesmo, como a ligação do convite na ficha do rascunho. Quando o
 *  browser recusa — sem permissão, fora de contexto seguro —, di-lo, e mostra
 *  a ligação por baixo do cartão, já selecionada, para se copiar à mão: o que
 *  se copia é a ligação inteira, com a origem, e essa não está escrita em
 *  sítio nenhum da página. Copiada, o visto e "Ligação copiada" ficam um
 *  instante e voltam ao normal sozinhos, como no botão de partilha: não se
 *  pede a ninguém que feche um aviso de que uma cópia correu bem.
 *
 *  A lista do que falta conta-se à parte (`useFaltasDoRegulamento`), porque lê
 *  os modelos do regulamento; enquanto carregam, não aparece nada. Tudo o que o
 *  regulamento escreve está na base, desde a fase 5 da passagem ao servidor, e a
 *  ligação mostra o mesmo em qualquer aparelho. */
function RegulamentoDaCasa({ regulamento }: { regulamento: VistaDoRegulamento }) {
  const [copia, setCopia] = useState<"copiado" | "recusado" | null>(null);
  const faltas = useFaltasDoRegulamento(regulamento.fonte);
  const id = useId();

  async function copiar() {
    try {
      await navigator.clipboard.writeText(regulamento.ligacao);
      setCopia("copiado");
      window.setTimeout(() => setCopia((c) => (c === "copiado" ? null : c)), 2400);
    } catch {
      setCopia("recusado");
    }
  }

  return (
    <>
      <div className="o-stack">
        <CartaoDoRegulamento
          endereco={regulamento.endereco}
          legenda="Vai anexo a todos os contratos desta casa. A ligação abre sem conta, para quem o precise de ler."
          accao={(
            <span className="residente__partilha">
              {/* Só para quem vê: quem ouve o ecrã ouve a linha viva de baixo. */}
              {copia === "copiado" && (
                <span className="o-caption residente__partilha-nota" aria-hidden="true">Ligação copiada</span>
              )}
              <button
                type="button"
                className="o-btn o-btn--icon o-btn--ghost o-pressable"
                aria-label="Copiar ligação do regulamento"
                title="Copiar ligação"
                onClick={copiar}
              >
                <Icone nome={copia === "copiado" ? "check" : "copy"} tamanho={20} />
              </button>
            </span>
          )}
        />
      </div>
      {/* Viva desde o princípio, para a mudança se ouvir. */}
      <span className="o-sr-only" role="status">{copia === "copiado" ? "Ligação do regulamento copiada." : ""}</span>
      {copia === "recusado" && (
        /* Numa pilha própria, para a nota ficar à distância de sempre do
           campo que explica, e não à do vão da lista. */
        <div className="o-stack">
          <div className="o-field">
            <label className="o-field__label" htmlFor={`${id}-ligacao`}>A ligação do regulamento</label>
            <input
              id={`${id}-ligacao`}
              className="o-input"
              readOnly
              value={regulamento.ligacao}
              autoFocus
              onFocus={(e) => e.currentTarget.select()}
            />
          </div>
          <Nota tom="aviso">O browser não deixou copiar. A ligação está por cima, selecionada: copie-a à mão.</Nota>
        </div>
      )}
      {faltas && <FaltasDoDocumento faltas={faltas} nota={NOTA_DAS_FALTAS} />}
    </>
  );
}
