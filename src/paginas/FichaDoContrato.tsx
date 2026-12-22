import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { Pagina } from "./Pagina";
import { Folha } from "../componentes/Folha";
import { Nota } from "../componentes/Nota";
import { Pessoa } from "../componentes/Pessoa";
import { VoltarALista } from "../componentes/VoltarALista";
import { FaltasDoDocumento } from "../componentes/FaltasDoDocumento";
import { FolhaDeTerminar } from "../componentes/FolhaDeTerminar";
import { FolhaDoNovoContrato } from "../componentes/FolhaDoNovoContrato";
import { CaucaoDoContrato, DividaDeConsumosDoContrato } from "../componentes/CaucaoDoContrato";
import {
  FolhaDaComunicacaoAsFinancas, FolhaDaRenovacaoAutomatica, FolhaDaRenovacaoPorAditamento, FolhaDoContratoCessado,
} from "../componentes/FolhasDosAlertas";
import { consumosJaEntraram, dividaDaSaidaPorPagar, dividaDeConsumos } from "../contratos/caucao";
import { SaidaDoContrato } from "../componentes/SaidaDoContrato";
import {
  BotaoDeAcertar, FolhaDeEncerrar, FolhaDoAcertoDaCaucao, podeAcertar, podeEncerrar,
} from "../componentes/AcertoDaCaucao";
import { BotaoDeGuardar as BotaoQueGrava } from "../componentes/BotaoDeGuardar";
import { reabrirCaso } from "../contratos/terminar";
import { mostraASaida } from "../componentes/escritaDaSaida";
import { OQueSeFez } from "../componentes/FichaDaUnidade";
import {
  BotaoDoPdf, CartaoDoDocumento, ComFalta, Contactos, Email, Linhas, Mensalidade, OuPorPreencher, PagamentosPorAno,
  Seccao, Telemovel, devedorDaEmpresa, somaNoBanco,
} from "../componentes/Fichas";
import { FolhaDaRetencao, textoDaRetencao } from "../componentes/FolhaDaRetencao";
import { empresaPorId, useEmpresas } from "../empresas/loja";
import { fichaDaEmpresa, nipcEscrito, representantesEmFrase, sedeCompleta } from "../empresas/modelo";
import type { Empresa } from "../empresas/modelo";
import type { Linha } from "../componentes/Fichas";
import { Icone } from "../lib/Icone";
import { euros } from "../lib/formato";
import { assinadoOuGerado, ficheiroDoContratoImportado, useAssinadoDoContrato } from "../lib/documentos";
import type { EstadoDoAssinado } from "../lib/documentos";
import { useGestao } from "../gestao/dados";
import type { LinhaDeContrato, VistaDaGestao } from "../gestao/dados";
import { fichaDaCasa } from "../gestao/casas";
import {
  FORMAS_DA_CESSACAO, SEM_PAGAMENTOS_DO_IMPORTADO, chaveDoEstadoDoContrato, eImportado, estadoDoContrato,
  fichaDoContrato, legendaDoEstadoDoContrato, nomesDosTitulares, periodoDoRecibo, periodoEfectivo,
  periodoPorExtenso, textoDaCaucao, textoDaCessacao, textoDaImportacao, textoDaRenovacao, textoDasFinancas,
  textoDoDiaDePagamento, textoDoRecibo, textoDoRenovado,
} from "../gestao/contratos";
import { fichaDoInquilino } from "../gestao/inquilinos";
import {
  alertasDoContrato, eRenovacaoAutomatica, eRenovacaoPorAditamento, hojeEmLisboa, podeRegistarRenovacao,
  textoDaRenovacaoRegistada,
} from "../gestao/alertasLegais";
import type { AlertaLegal } from "../gestao/alertasLegais";
import { dia, quantoFalta } from "../gestao/quartos";
import { caucaoRetida, chegouAVigorar, fimEfectivo, maximoDeTitulares } from "../dados/seed";
import type { FormaDaCessacao } from "../dados/seed";
import { AVISO_DO_TERMO_EM_DIAS, diasDe, somarDias } from "../contratos/cessacao";
import { desfazerCessacao, textosDoContrato } from "../contratos/terminar";
import { listaDeOrigem, paraOutraFicha, useTopoDaFicha } from "../lib/scroll";
import type { VindoDaLista } from "../lib/scroll";
import { useContratacao } from "../contratacao/loja";
import { desfazerImportacao } from "../contratacao/lojaDosImportados";
import { BotaoDeGuardar } from "../componentes/BotaoDeGuardar";
import { useModelosDaOrganizacao } from "../modelos/loja";
import { seloACargoDeQuemArrenda } from "../gestao/impostoDoSelo";
import { textoDoImpostoDoSelo } from "../contratacao/impostoDoSelo";
import { idDoRascunhoDoContrato } from "../contratacao/rascunhos";
import type { RascunhoDeContrato } from "../contratacao/rascunhos";
import { dadosDoDocumentoDoContrato, dadosDoDocumentoDoRascunho } from "../contratacao/dadosDoDocumento";
import type { Falta } from "../contratacao/documento";
import { faltasDoContratoComOAnexo } from "../contratacao/regulamento";
import { nomeDoFicheiroDoContrato, pdfDoContrato } from "../contratacao/pdf";
import type { ContratoParaPdf } from "../contratacao/pdf";

/** A lista de onde a ficha se abre, e para onde o Voltar leva. */
const LISTA = "/contratos";

/** Onde a ficha diz o que se acabou de fazer: no cartão do contrato (o fim, a
 *  renovação e o que se fez a partir de um alerta, que fica logo por cima dele),
 *  ou nas condições, quando a folha se abriu de lá. */
type OndeDoFeito = "contrato" | "condicoes" | "arrendataria";
/** A ligação que acompanha a frase do que se fez: "Ver os 2 interessados". */
type LigacaoDoFeito = { para: string; rotulo: string };

/** As folhas dos alertas legais (`FolhasDosAlertas.tsx`). */
type FolhaDoAlerta = "renovacao" | "comunicacao" | "automatica" | "cessado";

/** O que se diz por baixo do que falta ao documento de um contrato que já
 *  existe. Não é a nota da ficha do rascunho, que diz que o contrato não segue
 *  para assinatura: este já se assinou, e o que falta é ao texto que a app
 *  escreve hoje, e não ao papel. */
const NOTA_DAS_FALTAS = "São do documento que a app escreve hoje, com os modelos e os dados que tem, e é assim que "
  + "\"Ver contrato\" o abre, com cada um assinalado no sítio dele. O contrato assinado não muda por isso.";

/** O que se diz em vez de "Ver contrato" num contrato importado cujo ficheiro
 *  não está no servidor. Não há texto dos modelos que o substitua: o contrato
 *  não foi escrito por eles, e um PDF gerado a fazer de assinado era pior do
 *  que nada (`ficheiroDoContratoImportado`). */
const SEM_O_FICHEIRO_IMPORTADO = "O ficheiro deste contrato não se encontrou no servidor: foi importado num browser "
  + "antes de a app ter servidor, e ficou lá. O original fica com os papéis da casa.";

/** O contrato em PDF: o que se abre em "Ver contrato" quando não há assinado
 *  guardado neste browser, e de onde se contam as faltas.
 *
 *  Um contrato que saiu do percurso tem o documento que se gerou e se assinou:
 *  é esse que se escreve, com os dados que cada titular confirmou no
 *  formulário, e não um escrito de novo com os de hoje. Os do seed escrevem-se
 *  com o que a app sabe deles (`dadosDoDocumentoDoContrato`).
 *
 *  Leva o regulamento da casa, que vai anexo a todos os contratos (caderno do
 *  regulamento, decisão 2): o texto do contrato diz que o leva, e sem ele o
 *  anexo dizia só que falta. É o de hoje, como o resto do que a app escreve.
 *
 *  Com uma empresa arrendatária (a do rascunho de onde saiu, ou a do contrato),
 *  leva a empresa como está hoje na loja, como as pessoas; uma que já lá não
 *  está vai vazia (`null`), para o documento escrever as faltas no modelo da
 *  empresa em vez de cair no de pessoas. */
function contratoParaPdf(
  gestao: VistaDaGestao,
  rascunhos: readonly RascunhoDeContrato[],
  linha: LinhaDeContrato,
  empresas: readonly Empresa[],
): ContratoParaPdf {
  const proprietarios = gestao.proprietariosDaCasa(linha.casa.id);
  const rascunhoId = idDoRascunhoDoContrato(linha.contrato.id);
  const origem = rascunhoId ? rascunhos.find((r) => r.id === rascunhoId && r.assinadoEm) : undefined;
  const empresaId = origem ? origem.empresaId : linha.contrato.empresa;
  const empresa = empresaId ? empresaPorId(empresas, empresaId) ?? null : undefined;
  return {
    dados: origem
      ? dadosDoDocumentoDoRascunho(
        { rascunho: origem, unidade: linha.unidade, casa: linha.casa, proprietarios },
        gestao.entidadeGestora,
        undefined,
        empresa,
      )
      : dadosDoDocumentoDoContrato(linha, proprietarios, gestao.entidadeGestora, empresa),
    nome: nomeDoFicheiroDoContrato(linha, empresa?.firma),
    regulamento: gestao.regulamentoDaCasa(linha.casa.id) ?? undefined,
  };
}

/** A ficha de um contrato, em `/contratos/:id`: entre quem, de quê, em que
 *  ponto está, em que condições, se tem sido pago, e os papéis.
 *
 *  **É o sítio único do dinheiro e dos papéis** (decisão de 6 de outubro de
 *  2026): os pagamentos todos, ano a ano, os recibos e os documentos vivem
 *  aqui e só aqui. As fichas da unidade e do inquilino mostram um resumo e
 *  trazem cá quem precisar do pormenor; o contrato é que não manda ninguém
 *  para lá à procura de dinheiro.
 *
 *  Duas colunas no computador, como a ficha do inquilino: à esquerda o
 *  contrato e quem o assinou, que se lê de relance; à direita as condições,
 *  os pagamentos e os papéis, que são o que se vem consultar. Uma só no
 *  telemóvel, pela mesma ordem. As secções são superfícies e não itens, e não
 *  se elevam (regra 6); os recibos e os documentos são itens de uma lista, e
 *  elevam-se.
 *
 *  **Termina-se aqui**, desde 14 de outubro de 2026 (caderno
 *  `docs/cadernos/2026-10-12-terminar-e-renovar.md`, secção 2): "Terminar
 *  contrato", num contrato em vigor ou por começar, abre a folha em passos
 *  (`FolhaDeTerminar`); com a cessação registada, o cartão do contrato diz
 *  como acaba e, até ao dia de efeito, "Desfazer a cessação"; e, a partir de
 *  120 dias antes do fim do prazo, um aviso pergunta se se renova ou se deixa
 *  acabar, com "Não renovar". O que se fez diz-se numa frase no cartão do
 *  contrato. O resto da página continua só de leitura: um botão desenhado à
 *  espera do seu fluxo é uma promessa que a página não cumpre.
 *
 *  **Os alertas legais**, desde 28 de outubro de 2026 (caderno
 *  `docs/cadernos/2026-10-28-alertas-legais.md`): a renovação por decidir, o
 *  contrato expirado sem decisão e a comunicação às Finanças, cada um com a
 *  frase inteira e as acções, num cartão à cabeça da coluna do contrato
 *  (`AlertasLegais`), que numa coluna só fica logo a seguir ao cabeçalho. As
 *  folhas (`FolhasDosAlertas.tsx`) registam a renovação por aditamento, a
 *  comunicação às Finanças, a renovação automática e o contrato cessado; a
 *  comunicação e a renovação automática mudam-se também nas condições.
 *
 *  **"Ver contrato" abre o PDF**, sem página pelo meio (caderno de 7 de
 *  outubro de 2026, "O contrato abre em PDF", e o nome pedido pelo Bruno a 11
 *  de outubro): o assinado que o gestor juntou, se estiver guardado neste
 *  browser; senão, o PDF que a app gera dos dados do contrato. Nas fichas da
 *  unidade e do inquilino, "Ver contrato" continua a trazer cá: lá fora o
 *  contrato é a ficha; aqui dentro, é o documento. Quando o gerado tem
 *  faltas — os contratos do seed que os modelos não sabem escrever, como um
 *  quarto que não dura um ano —, o cartão diz quantas e quais.
 *
 *  **Um contrato importado** (caderno `2026-10-11-modelos-e-importar-
 *  contrato.md`, secção 3) é um contrato como os outros, e a ficha é a mesma,
 *  com quatro diferenças: diz a origem, por baixo das datas; "Ver contrato"
 *  abre o ficheiro que se importou, e só ele — nunca o PDF dos modelos, e por
 *  isso também não há faltas do documento a dizer —, e, quando o ficheiro não
 *  está neste browser, uma nota diz porquê em vez do botão; os pagamentos
 *  vazios dizem que começam vazios; e há "Desfazer importação", com
 *  confirmação, que é a única maneira de o corrigir: um importado não se edita.
 *
 *  Carrega à parte (`App.tsx`), como a ficha do rascunho: contar as faltas é
 *  preencher os modelos, o do contrato e o do regulamento anexo, e eles vêm
 *  com o documento, que pesa.
 *
 *  As palavras vêm de `gestao/contratos.ts`, as mesmas da lista: a etiqueta e
 *  a sua legenda, o período, a caução, as Finanças. */
export function FichaDoContrato() {
  const gestao = useGestao();
  const { rascunhos } = useContratacao();
  const empresas = useEmpresas();
  /* Os modelos da organização, para recontar as faltas quando um texto guardado
     no IndexedDB chega, ou quando outro separador troca um modelo: o documento
     de um contrato do seed escreve-se com o modelo em uso hoje. */
  const modelos = useModelosDaOrganizacao();
  const { id } = useParams();
  const { state } = useLocation();
  const navegar = useNavigate();
  useTopoDaFicha(id);
  const [saiu, setSaiu] = useState(false);
  /* A folha de terminar, aberta com a forma que já vem escolhida ("Não
     renovar" abre-a na caducidade), e a frase do que se fez, deste contrato:
     saltar para a ficha de outro não a leva. */
  const [aTerminar, setATerminar] = useState<{ forma?: FormaDaCessacao } | null>(null);
  /* "Renovar" abre o "Novo contrato" com tudo proposto deste contrato. */
  const [aRenovar, setARenovar] = useState(false);
  /* A ligação vem com a frase de terminar quando a unidade serve interessados
     ("Ver os 2 interessados"), e mostra-se a seguir a ela. */
  const [feito, setFeito] = useState<{
    contratoId: string; frase: string; onde: OndeDoFeito; ligacao?: LigacaoDoFeito;
  } | null>(null);
  /* A folha dos alertas legais que está aberta, e de onde se abriu, que é onde
     a frase do que se fez aparece. */
  const [folha, setFolha] = useState<{ qual: FolhaDoAlerta; onde: OndeDoFeito } | null>(null);
  /* A folha da retenção na fonte, do cartão da arrendatária. */
  const [aMudarARetencao, setAMudarARetencao] = useState(false);

  const linha = gestao?.contratos.find((l) => l.contrato.id === id);
  const deFora = linha ? eImportado(linha.contrato) : false;
  /* O documento lê-se de cada vez que o contrato muda, e não a cada desenho:
     preenchê-lo é ler sessenta e tal mil caracteres de Markdown. Num importado
     não se lê: o documento é o ficheiro, e não há texto dos modelos. Numa
     renovação por aditamento também não: o documento é o contrato anterior e o
     aditamento, assinado fora da app, e um PDF dos modelos com as datas da
     renovação era um contrato que ninguém assinou. */
  const porAditamento = linha ? eRenovacaoPorAditamento(linha.contrato) : false;
  const pdf = useMemo(
    () => (gestao && linha && !eImportado(linha.contrato) && !eRenovacaoPorAditamento(linha.contrato)
      ? contratoParaPdf(gestao, rascunhos, linha, empresas)
      : null),
    [gestao, rascunhos, linha, empresas],
  );
  /* As do PDF inteiro, o contrato e o regulamento anexo: é o que "Ver
     contrato" abre, e a lista diz o que lá está assinalado. Os modelos entram
     na conta só para a refazer quando mudam — o texto que o documento lê vem da
     loja deles, e não do `pdf`. */
  const faltas = useMemo(
    () => (pdf && modelos ? faltasDoContratoComOAnexo(pdf) : []),
    [pdf, modelos],
  );
  const assinado = useAssinadoDoContrato(linha?.contrato.id);

  /* A guarda das rotas já só deixa cá chegar a gestão; isto é o que fica se
     um dia alguém montar a página noutro sítio. */
  if (!gestao) return null;

  const voltar = <VoltarALista destino={LISTA} rotulo="Contratos" />;

  /* Desfeita a importação, o contrato sai da lista antes de a página sair: não
     se mostra "não encontrado" a quem o acabou de desfazer. */
  if (!linha && saiu) return null;

  /* Um id que não está na lista: não existe, ou é de uma casa que este
     utilizador não gere — e a página não distingue as duas, como a ficha do
     inquilino, para não dizer a ninguém que o contrato existe noutra
     organização. Nunca uma página em branco. */
  if (!linha || (!pdf && !deFora && !porAditamento)) {
    return (
      <div className="ficha-do-contrato__topo">
        {voltar}
        <Pagina
          titulo="Contrato não encontrado"
          subtitulo="Este contrato não existe ou não é de uma casa que gere."
        />
      </div>
    );
  }

  const { hoje, diaDeVencimento } = gestao;
  const { contrato, titulares } = linha;
  /* De que textos se lêem as regras do fim: numa renovação por aditamento, os
     do contrato de que vem, que é o mesmo contrato. */
  const contratos = gestao.contratos.map((l) => l.contrato);
  const textos = textosDoContrato(contrato, linha.unidade.tipo, rascunhos, contratos);
  /* Uma renovação registada na ficha que foi a automática do anterior: sem
     aditamento nem alteração a comunicar às Finanças (`eRenovacaoAutomatica`). */
  const automatica = eRenovacaoAutomatica(contrato, contratos);
  const origemDaRenovacao = textoDaRenovacaoRegistada(contrato, contratos);
  /* Os alertas legais deste contrato, contados para hoje pela regra da base
     (`alertasDoContrato`). Com um alerta da renovação à vista (o de decidir, ou o
     do contrato expirado), o aviso do termo do cartão do contrato, e os botões
     dele, ficam no alerta. O alerta conta com o dia de Lisboa e o cartão com o do
     aparelho: num aparelho atrás de Lisboa, na última hora do dia do termo, o
     cartão ainda dizia "acaba hoje" por baixo do alerta do expirado. */
  const alertas = alertasDoContrato(gestao, contrato.id);
  /* As folhas dos alertas propõem e conferem o dia com o de Lisboa, que é o da
     base, e não com o do aparelho (`hojeEmLisboa`). */
  const hojeDaBase = hojeEmLisboa();
  const comDecisaoNoAlerta = alertas.some((a) => a.tipo === "decidir" || a.tipo === "expirado");
  const dizer = (onde: OndeDoFeito) => (frase: string, ligacao?: LigacaoDoFeito) =>
    setFeito({ contratoId: contrato.id, frase, onde, ligacao });
  const feitoEm = (onde: OndeDoFeito) => (feito?.contratoId === contrato.id && feito.onde === onde ? feito.frase : null);
  const abrir = (qual: FolhaDoAlerta, onde: OndeDoFeito) => setFolha({ qual, onde });
  const fecharAFolha = () => setFolha(null);
  const dizerDaFolha = (frase: string) => dizer(folha?.onde ?? "contrato")(frase);
  const ligacaoDoFeito = feito?.contratoId === contrato.id && feito.onde === "contrato" ? feito.ligacao ?? null : null;
  /* A renovação e o contrato renovado são da mesma lista: quem salta de um
     para o outro continua a ter o Voltar para os Contratos como os deixou. */
  const vindo = paraOutraFicha(state, LISTA);
  /* De onde veio um importado, que o contrato guarda desde a fase 3 da passagem
     ao servidor. */
  const importado = deFora
    ? (contrato.importadoEm && contrato.celebradoEm
      ? { importadoEm: contrato.importadoEm, celebradoEm: contrato.celebradoEm }
      : null)
    : undefined;

  /* Desfeita a importação, volta-se à lista como estava, pelo mesmo caminho do
     Voltar: recua no histórico quando se veio dela, e abre-a quando não. */
  function aoDesfazer() {
    setSaiu(true);
    const origem = listaDeOrigem(state, LISTA);
    if (origem.recua) navegar(-1);
    else navegar(origem.lista, { replace: true });
  }

  return (
    <>
      {/* O título é onde, que é como a gestão conhece um contrato — "o do
          Quarto 3 do Barreiro" —, e o subtítulo diz entre quem e por quanto
          tempo. O nome da unidade nunca vai sozinho: há um Quarto 1 em três
          casas.

          O nome da casa leva à ficha dela (caderno das Casas, secção 5), como
          na ficha do inquilino. É o único sítio da página onde está, e por isso
          é ele que liga, em vez de uma linha "Casa" que repetia o título. Sem
          estado de lista: a ficha da casa é de outra lista, e o Voltar de lá
          leva às Casas.

          O período é o de facto (`periodoEfectivo`), como na lista de onde se
          veio: um contrato denunciado acaba no dia da saída, e o prazo que se
          assinou fica na linha "Prazo" do cartão do contrato. */}
      <div className="ficha-do-contrato__topo">
        {voltar}
        <Pagina
          titulo={<>{linha.unidade.nome} · <Link to={fichaDaCasa(linha.casa.id)}>{linha.casa.nome}</Link></>}
          subtitulo={`${nomesDosTitulares(titulares)} · ${periodoPorExtenso(periodoEfectivo(contrato))}`}
        />
      </div>

      <div className="ficha-do-contrato">
        <div className="ficha-do-contrato__coluna">
          {/* Os alertas legais, à cabeça da coluna do contrato, que numa coluna
              só fica logo a seguir ao cabeçalho: são o que tem prazo na lei, e
              é a primeira coisa que se vem cá fazer quando se chega pelo Painel
              ou pelo email. Só quando há algum. As acções abrem as folhas; o
              que se fez diz-se no cartão do contrato, logo por baixo, que é o
              que fica quando o alerta sai. */}
          {alertas.length > 0 && (
            <Cartao>
              <AlertasLegais
                alertas={alertas}
                linha={linha}
                aoRegistarRenovacao={() => abrir("renovacao", "contrato")}
                aoNaoRenovar={() => setATerminar({ forma: "caducidade" })}
                aoRenovar={() => setARenovar(true)}
                aoCessado={() => abrir("cessado", "contrato")}
                aoMarcarComunicado={() => abrir("comunicacao", "contrato")}
              />
            </Cartao>
          )}
          <Cartao>
            <OContrato
              linha={linha}
              hoje={hoje}
              vindo={vindo}
              pdf={pdf}
              faltas={faltas}
              assinado={assinado}
              importado={deFora ? importado ?? null : undefined}
              aoDesfazer={aoDesfazer}
              feito={feitoEm("contrato")}
              ligacaoDoFeito={ligacaoDoFeito}
              comDecisaoNoAlerta={comDecisaoNoAlerta}
              origemDaRenovacao={origemDaRenovacao}
              renovacaoAutomatica={automatica}
              aoTerminar={(forma) => setATerminar({ forma })}
              aoRenovar={() => setARenovar(true)}
              aoRegistarRenovacao={() => abrir("renovacao", "contrato")}
              aoMudarACessacao={dizer("contrato")}
              aoMudarOCaso={dizer("contrato")}
            />
          </Cartao>
          {/* A saída e a vistoria, logo a seguir ao contrato, só quando há o que
              mostrar: uma saída registada, ou um contrato perto do fim, ou que
              acabou, cuja saída se pode registar (`mostraASaida`). */}
          {mostraASaida(linha, hoje) && (
            <Cartao>
              <SaidaDoContrato
                linha={linha}
                textos={textos}
                hoje={hoje}
              />
            </Cartao>
          )}
          {/* A empresa que arrenda, quando é uma empresa (caderno da empresa
              arrendatária): antes dos titulares, que são então os residentes
              que ela indica. */}
          {contrato.empresa && (
            <Cartao>
              <Arrendataria
                empresa={empresaPorId(empresas, contrato.empresa)}
                linha={linha}
                feito={feitoEm("arrendataria")}
                aoMudarARetencao={() => setAMudarARetencao(true)}
              />
            </Cartao>
          )}
          <Cartao>
            <Titulares titulares={titulares} residentes={Boolean(contrato.empresa)} />
          </Cartao>
          <Cartao>
            <Senhorio proprietarios={gestao.proprietariosDaCasa(linha.casa.id)} />
          </Cartao>
        </div>

        <div className="ficha-do-contrato__coluna">
          <Cartao>
            <Condicoes
              linha={linha}
              diaDeVencimento={diaDeVencimento}
              rascunhos={rascunhos}
              feito={feitoEm("condicoes")}
              renovacaoAutomatica={automatica}
              aoMudarAComunicacao={() => abrir("comunicacao", "condicoes")}
              aoMudarARenovacao={() => abrir("automatica", "condicoes")}
            />
          </Cartao>

          {/* A caução, as acções dela e a liquidação, logo a seguir às
              condições que a acordaram (caderno do terminar e renovar, secção
              4). Só num contrato com caução. */}
          {contrato.caucao > 0 && (
            <Cartao>
              <CaucaoDoContrato
                linha={linha}
                gestao={gestao}
                textos={textos}
              />
            </Cartao>
          )}

          {/* A dívida de consumos é do contrato, e aparece mesmo sem caução
              (caderno das contas do excedente, decisão 14). */}
          {(Math.round(dividaDeConsumos(contrato).devido * 100) !== 0
            || (contrato.dividasPagas ?? []).some((d) => d.origem === "consumos")) && (
            <Cartao>
              <DividaDeConsumosDoContrato linha={linha} gestao={gestao} />
            </Cartao>
          )}

          <Cartao>
            {/* Com a chave do contrato, para o ano escolhido não passar para o
                da renovação quando se salta de um para o outro. */}
            <PagamentosPorAno
              key={contrato.id}
              linha={linha}
              diaDeVencimento={diaDeVencimento}
              devedor={devedorDaEmpresa(linha.empresa)}
              vazio={deFora
                ? SEM_PAGAMENTOS_DO_IMPORTADO
                : linha.situacao === "porComecar"
                  ? `Ainda sem pagamentos: o contrato começa a ${dia(contrato.inicio)}.`
                  : "Ainda não há meses registados neste contrato."}
            />
          </Cartao>

          <Cartao>
            <Recibos recibos={linha.recibos} />
          </Cartao>

          <Cartao>
            <Documentos
              documentos={linha.documentos}
              vazio={porAditamento
                ? automatica
                  ? "Sem documentos seus: os papéis são os do contrato que esta renovação continua, que se renovou "
                    + "pela cláusula dele."
                  : "Sem documentos seus: os papéis são os do contrato que esta renovação continua, e o aditamento "
                    + "assinou-se fora da app."
                : "Ainda sem documentos carregados."}
            />
          </Cartao>
        </div>
      </div>

      <FolhaDeTerminar
        aberta={aTerminar !== null}
        aoFechar={() => setATerminar(null)}
        linha={linha}
        textos={textos}
        hoje={hoje}
        forma={aTerminar?.forma}
        aoTerminar={dizer("contrato")}
      />
      <FolhaDoNovoContrato aberta={aRenovar} aoFechar={() => setARenovar(false)} renova={contrato.id} />
      <FolhaDaRenovacaoPorAditamento
        aberta={folha?.qual === "renovacao"}
        aoFechar={fecharAFolha}
        linha={linha}
        contratos={contratos}
        hoje={hojeDaBase}
        aoRegistar={dizerDaFolha}
      />
      <FolhaDaComunicacaoAsFinancas
        aberta={folha?.qual === "comunicacao"}
        aoFechar={fecharAFolha}
        linha={linha}
        hoje={hojeDaBase}
        aoGuardar={dizerDaFolha}
      />
      <FolhaDaRenovacaoAutomatica
        aberta={folha?.qual === "automatica"}
        aoFechar={fecharAFolha}
        linha={linha}
        textos={textos}
        aoGuardar={dizerDaFolha}
      />
      <FolhaDoContratoCessado
        aberta={folha?.qual === "cessado"}
        aoFechar={fecharAFolha}
        linha={linha}
        aoRegistar={dizerDaFolha}
      />
      {contrato.empresa && (
        <FolhaDaRetencao
          aberta={aMudarARetencao}
          aoFechar={() => setAMudarARetencao(false)}
          linha={linha}
          aoGuardar={dizer("arrendataria")}
        />
      )}
    </>
  );
}

/** Uma superfície da ficha: o cartão de vidro da biblioteca, sem elevação — é
 *  secção e não item de uma lista. É o mesmo da ficha do inquilino. */
function Cartao({ children }: { children: ReactNode }) {
  return (
    <div className="o-card">
      <div className="o-card__body">{children}</div>
    </div>
  );
}

/** Em que ponto está o contrato: a etiqueta, a mesma da lista, e as duas
 *  datas, com os rótulos do ponto em que está — "Começa a" num contrato que
 *  ainda não começou, "Terminou a" num que acabou —, e o que falta para o fim
 *  quando já está perto (`ComFalta`), como nas outras fichas.
 *
 *  O fim é o efectivo (`fimEfectivo`), o dia em que o contrato acaba de facto,
 *  que é o que a etiqueta ao lado conta. Com uma cessação registada, a linha
 *  diz "Termina a", e, quando a cessação o pôs antes do fim do prazo, o prazo
 *  que se assinou vem na linha a seguir, "Prazo": esta ficha é o sítio dos
 *  papéis, e o prazo é o que o documento diz. Duas linhas "Fim" e "Prazo"
 *  liam-se como dois fins. Sem cessação fica "Fim", como sempre, e a linha do
 *  prazo não aparece, que as duas datas são a mesma.
 *
 *  A etiqueta só leva legenda quando ela diz o que mais nenhuma linha diz: há
 *  quantos dias está em atraso, ou há quantos dias a caução está por
 *  devolver. Nos outros estados a legenda era a data da linha de baixo —
 *  "Terminado a 30 Abr 2025" por cima de "Terminou a 30 Abr 2025", "A começar
 *  a 1 Nov" por cima de "Começa a 1 Nov 2026" — e duas linhas a dizer a mesma
 *  coisa lêem-se como duas coisas. O caderno pedia-a sempre; o Claude tirou-a
 *  a 6 de outubro de 2026, depois de a ver no ecrã.
 *
 *  A renovação nos dois sentidos, cada uma a levar ao outro contrato: é a
 *  mesma unidade e são os mesmos titulares, e é daqui que se percorre o
 *  histórico de quem renova.
 *
 *  "Ver contrato" abre o PDF: o assinado guardado neste browser, ou o gerado.
 *  Enquanto o assinado que se acabou de juntar ainda se está a guardar, o
 *  botão espera por ele — abrir antes dava o gerado. Um assinado que não ficou
 *  guardado, ou que não se deixa ler, diz-se por baixo, com o que isso muda.
 *
 *  O que falta ao gerado só se mostra quando é ele que abre: com o assinado
 *  guardado, a lista falava de um texto que ninguém vai ver. Espera-se por
 *  saber se o há, para a lista não aparecer e desaparecer a seguir.
 *
 *  **Num contrato importado**, a origem vai numa linha por baixo das datas —
 *  quando se importou e quando se celebrou —, "Ver contrato" abre o ficheiro
 *  importado e nada mais, e no fim da secção fica "Desfazer importação", que
 *  pergunta antes (com consumos já cobrados numa renda, na caução ou numa
 *  dívida, uma nota diz que já não se desfaz). Sem o ficheiro neste browser, uma nota diz porquê em vez de
 *  um botão que só ia falhar: a página sabe-o antes (`assinado.carregado` sem
 *  `assinado`).
 *
 *  **O fim do contrato**, desde 14 de outubro de 2026. Com uma cessação
 *  registada, a linha "Como acaba" diz a forma e, por baixo, quando e como
 *  chegou a comunicação (`textoDaCessacao`), e a nota dela vem a seguir às
 *  linhas; um contrato revogado antes de começar diz "Começava a" e o prazo, e
 *  não um fim que nunca houve. As acções vêm no fim, depois dos atalhos, do
 *  tamanho do rótulo: "Terminar contrato" (`podeTerminar`); "Desfazer a
 *  cessação", até ao dia de efeito, sem a saída registada nem a caução
 *  liquidada (com uma delas, uma nota diz o que se desfaz primeiro) e, numa
 *  renovação revogada, enquanto o contrato anterior a continuar; e, a partir de
 *  120 dias antes do fim do prazo, o aviso do termo, à cabeça, com "Renovar" e "Não
 *  renovar", que abre a folha na caducidade. Num importado com mais de dois
 *  titulares não há "Renovar": o aviso diz que a renovação, assinada fora, se
 *  importa. A frase do que se fez fica por cima de tudo (`OQueSeFez`).
 *
 *  **Os alertas legais**, desde 28 de outubro de 2026 (caderno
 *  `docs/cadernos/2026-10-28-alertas-legais.md`): com o aviso do termo à vista,
 *  "Registar renovação" regista a renovação por aditamento, que se pode ter
 *  assinado antes de o alerta aparecer; a 60 dias do termo, o alerta "Decidir a
 *  renovação" (e, passado o termo, o do contrato expirado) fica por cima deste
 *  cartão com as mesmas acções, e o aviso do termo, o "Renovar" e o "Não
 *  renovar" saem daqui (`comDecisaoNoAlerta`), para não se dizerem duas vezes.
 *
 *  **Uma renovação por aditamento** diz a origem ("Renovação por aditamento,
 *  assinado a …") e não tem documento: no lugar de "Ver contrato", uma nota diz
 *  que o contrato é o anterior com a nova data de termo, e a ligação ao anterior,
 *  logo a seguir, leva aos papéis. Sem PDF, não há faltas do documento. */
function OContrato({
  linha, hoje, vindo, pdf, faltas, assinado, importado, aoDesfazer, feito, ligacaoDoFeito, comDecisaoNoAlerta,
  origemDaRenovacao,
  renovacaoAutomatica, aoTerminar, aoRenovar, aoRegistarRenovacao, aoMudarACessacao, aoMudarOCaso,
}: {
  linha: LinhaDeContrato;
  hoje: string;
  /** O que se passa à ficha do outro contrato, para o Voltar de lá continuar a
   *  levar à lista de onde se veio. */
  vindo: VindoDaLista;
  /** O documento gerado dos dados do contrato; `null` num importado e numa
   *  renovação por aditamento, que não o têm. */
  pdf: ContratoParaPdf | null;
  faltas: readonly Falta[];
  assinado: EstadoDoAssinado;
  /** Quando se importou e quando se celebrou, num contrato importado — `null`
   *  num importado antes de o contrato o guardar —; `undefined` nos outros. */
  importado?: { importadoEm: string; celebradoEm: string } | null;
  /** Depois de desfeita a importação: a página sai para a lista. */
  aoDesfazer: () => void;
  /** A frase do que se acabou de fazer neste contrato, ou nada. */
  feito: string | null;
  /** Para onde ir a seguir à frase, quando ela o diz (a de terminar, com os
   *  interessados que a unidade serve). */
  ligacaoDoFeito?: LigacaoDoFeito | null;
  /** Se um alerta da renovação ("Decidir a renovação" ou o do contrato
   *  expirado) está à vista, por cima: o aviso do termo e os botões dele não se
   *  repetem aqui. */
  comDecisaoNoAlerta: boolean;
  /** Numa renovação registada na ficha, de onde vem, por extenso
   *  (`textoDaRenovacaoRegistada`): por aditamento, ou automática. Vazio nos
   *  outros. */
  origemDaRenovacao: string;
  /** Se é uma renovação automática do anterior (`eRenovacaoAutomatica`). */
  renovacaoAutomatica: boolean;
  /** Abre a folha de terminar, com a forma já escolhida ou não. */
  aoTerminar: (forma?: FormaDaCessacao) => void;
  /** Abre o "Novo contrato" para renovar este. */
  aoRenovar: () => void;
  /** Abre a folha da renovação por aditamento. */
  aoRegistarRenovacao: () => void;
  /** Desfeita a cessação: a frase do que se fez. */
  aoMudarACessacao: (frase: string) => void;
  /** Acertada a caução, encerrado ou reaberto o caso: a frase do que se fez. */
  aoMudarOCaso: (frase: string) => void;
}) {
  const [doCaso, setDoCaso] = useState<"acertar" | "encerrar" | null>(null);
  const [recusaDoCaso, setRecusaDoCaso] = useState<string | null>(null);
  const [aDesfazer, setADesfazer] = useState(false);
  const [aDesfazerACessacao, setADesfazerACessacao] = useState(false);
  /* Só para o nome do ficheiro de um importado com empresa, que não tem `pdf`:
     com a firma, como os outros contratos com empresa. */
  const empresas = useEmpresas();
  const deFora = importado !== undefined;
  const { contrato, situacao, renova, renovadoPor } = linha;
  const porAditamento = eRenovacaoPorAditamento(contrato);
  /* Com consumos já cobrados numa renda, na caução ou numa dívida, a base
     recusa apagar o contrato: diz-se antes, em vez de um botão que só ia falhar. */
  const consumosEntraram = deFora && consumosJaEntraram(contrato, hoje);
  const { cessacao } = contrato;
  const fim = fimEfectivo(contrato);
  /* Revogado antes de começar: não há fim de facto a dizer, só o que se assinou
     e que não chegou a vigorar. */
  const anulado = !chegouAVigorar(contrato);
  const estado = estadoDoContrato(linha);
  const chave = chaveDoEstadoDoContrato(linha);
  const legenda = chave === "atraso" || chave === "caucao" ? legendaDoEstadoDoContrato(linha, hoje) : null;
  /* Terminar é de um contrato em vigor ou por começar, sem cessação e sem
     renovação assinada: a base recusa terminar um contrato que outro renova, e
     o caminho é terminar primeiro a renovação. */
  const podeTerminar = !cessacao && !renovadoPor && (situacao === "emVigor" || situacao === "porComecar");
  /* O aviso do termo: a partir de 120 dias antes do fim do prazo, num contrato
     em vigor que ninguém terminou nem renovou (notas para revisão jurídica,
     §5; caderno, secção 2). */
  const diasAteAoTermo = diasDe(hoje, contrato.fim);
  /* Num contrato que se renova automaticamente não há decisão a tomar no termo:
     os alertas calam-se, e o aviso também. */
  const avisoDoTermo = podeTerminar && situacao === "emVigor" && diasAteAoTermo <= AVISO_DO_TERMO_EM_DIAS
    && !comDecisaoNoAlerta && !contrato.renovaAutomaticamente;
  /* A renovação por aditamento regista-se em qualquer altura da vida do
     contrato, como o "Renovar": o aditamento pode assinar-se meses antes do
     termo, e o prazo da comunicação à AT conta-se dele. Com um alerta de decidir
     o botão está no alerta, e com o de expirado também (o contrato já não está
     em vigor). Num contrato que se renova automaticamente e já passou o termo,
     sem alerta, fica aqui, que é onde as folhas dizem que se regista. */
  const podeRegistar = podeRegistarRenovacao(linha) && !comDecisaoNoAlerta
    && ((podeTerminar && situacao === "emVigor")
      || (situacao === "terminado" && Boolean(contrato.renovaAutomaticamente)));
  /* Renova-se um contrato em vigor que ninguém terminou nem renovou, pelo
     percurso da contratação, que é de um ou dois titulares, ou, numa casa
     inteira arrendada a uma empresa, de até oito residentes
     (`maximoDeTitulares`): um importado com mais não se renova por aqui, e o
     aviso do termo diz porquê e que a renovação, assinada fora, se importa. Com
     o aviso à vista, são só os titulares que tiram o "Renovar"; com o alerta de
     decidir, o "Renovar" fica nele. */
  const podeRenovar = podeTerminar && situacao === "emVigor"
    && contrato.titulares.length <= maximoDeTitulares(linha.unidade.tipo, Boolean(contrato.empresa))
    && !comDecisaoNoAlerta;
  /* Desfaz-se até ao dia de efeito e sem saída registada, como na base
     (`privado.desfazer_cessacao`). Numa renovação revogada, só com o contrato
     anterior ainda a acabar na véspera dela e sem cessação: um que passou a
     acabar mais cedo voltava a renovar-se com um vazio entre os dois, e um com
     a decisão de não renovar ficava terminado e renovado. Nesses casos, e com a
     saída registada, o botão dá lugar a uma nota que diz porquê, ou o que se
     desfaz primeiro: a base recusava-o só depois de se confirmar. */
  const noPrazo = Boolean(cessacao && cessacao.efeitoEm >= hoje);
  const travadaPeloAnterior = !noPrazo || !renova || renova.terminaEm === undefined
    ? null
    : somarDias(fimEfectivo(renova), 1) !== contrato.inicio
      ? `O contrato que este renovava passou a acabar a ${dia(fimEfectivo(renova))}: a renovação já não o `
        + "continua, e a cessação não se desfaz."
      : "O contrato que este renovava tem a cessação registada: para desfazer esta, desfaça primeiro a dele.";
  const desfazivel = noPrazo && !travadaPeloAnterior;
  /* Uma caução liquidada também trava, mesmo sem saída (a de um contrato
     revogado antes de começar): desfeita a cessação, o contrato voltava a
     valer com a caução já liquidada. Menos a de não renovar, que não mudou o
     último dia (`desfazer_cessacao`). */
  const desfazPrimeiro = !desfazivel
    ? null
    : contrato.saida
      ? "a saída"
      : contrato.liquidacao && cessacao?.forma !== "caducidade" ? "a liquidação da caução" : null;
  const podeDesfazer = desfazivel && !desfazPrimeiro;

  const linhas: Linha[] = [
    {
      rotulo: "Estado",
      valor: (
        <span className="residente__valor">
          <span className={estado.classe}>{estado.nome}</span>
          {legenda && <span className="o-caption legenda-de-valor">{legenda}</span>}
        </span>
      ),
    },
    { rotulo: anulado ? "Começava a" : situacao === "porComecar" ? "Começa a" : "Início", valor: dia(contrato.inicio) },
    anulado
      ? { rotulo: "Prazo", valor: dia(contrato.fim) }
      : situacao === "terminado"
        ? { rotulo: "Terminou a", valor: dia(fim) }
        : {
            rotulo: contrato.terminaEm ? "Termina a" : "Fim",
            valor: <ComFalta data={dia(fim)} falta={quantoFalta(hoje, fim)} />,
          },
    ...(!anulado && contrato.terminaEm && contrato.terminaEm !== contrato.fim
      ? [{ rotulo: "Prazo", valor: dia(contrato.fim) }]
      : []),
    ...(cessacao
      ? [{
          rotulo: "Como acaba",
          valor: (
            <span className="residente__valor">
              {FORMAS_DA_CESSACAO[cessacao.forma]}
              <span className="o-caption legenda-de-valor">{textoDaCessacao(contrato)}</span>
            </span>
          ),
        }]
      : []),
    ...(deFora ? [{ rotulo: "Origem", valor: importado ? textoDaImportacao(importado) : "Importado" }] : []),
    ...(origemDaRenovacao ? [{ rotulo: "Origem", valor: origemDaRenovacao }] : []),
  ];
  /* O nome do separador e do ficheiro descarregado: o mesmo dos outros
     contratos, e não o do ficheiro importado, que é o que a máquina de
     digitalizar lhe deu. */
  const nome = pdf?.nome ?? nomeDoFicheiroDoContrato(linha, empresaPorId(empresas, contrato.empresa)?.firma);
  const semOFicheiro = deFora && assinado.carregado && !assinado.assinado && !assinado.aGuardar;

  return (
    <Seccao nivel={2} titulo="O contrato" linhas={linhas}>
      <OQueSeFez frase={feito} />
      {feito && ligacaoDoFeito && (
        <Link className="residente__atalho" to={ligacaoDoFeito.para}>
          {ligacaoDoFeito.rotulo}
          <Icone nome="chevronRight" tamanho={16} />
        </Link>
      )}
      {cessacao?.nota && <Nota>{cessacao.nota}</Nota>}
      {/* Um contrato que acabou com alguma coisa por resolver: as duas coisas que
          a gestão lá vem fazer, à cabeça da ficha. Encerrado, diz-se desde quando
          e reabre-se. */}
      {(chave === "caucao" || chave === "atraso") && podeEncerrar(linha, hoje) && (
        <>
          {podeAcertar(linha, hoje) && !contrato.caucaoDevolvida && (
            <BotaoDeAcertar
              aoAbrir={() => setDoCaso("acertar")}
              rotulo={contrato.liquidacao ? "Acertar o resto da caução" : "Acertar a caução"}
            />
          )}
          <button
            type="button"
            className="o-btn o-btn--secondary o-btn--sm ficha-do-contrato__accao"
            aria-haspopup="dialog"
            onClick={() => setDoCaso("encerrar")}
          >
            <Icone nome="check" tamanho={16} />
            Dar o caso por encerrado
          </button>
        </>
      )}
      <FolhaDoAcertoDaCaucao
        aberta={doCaso === "acertar"} aoFechar={() => setDoCaso(null)} linha={linha} hoje={hoje} aoFeito={aoMudarOCaso}
      />
      <FolhaDeEncerrar
        aberta={doCaso === "encerrar"} aoFechar={() => setDoCaso(null)} linha={linha} aoFeito={aoMudarOCaso}
      />
      {contrato.caso?.encerradoEm && (
        <>
          <Nota>
            Caso encerrado a {dia(contrato.caso.encerradoEm)}.
            {contrato.caucao === 0 && contrato.caso.nota ? ` Só para si: ${contrato.caso.nota}` : ""}
          </Nota>
          <BotaoQueGrava
            className="o-btn o-btn--secondary o-btn--sm ficha-do-contrato__accao"
            aoCarregar={async () => {
              const r = await reabrirCaso(contrato.id);
              setRecusaDoCaso(r.ok ? null : r.razao);
              if (r.ok) aoMudarOCaso("Caso reaberto.");
            }}
          >
            Reabrir o caso
          </BotaoQueGrava>
        </>
      )}
      {recusaDoCaso && <Nota tom="alerta">{recusaDoCaso}</Nota>}
      {avisoDoTermo && (
        <Nota tom="aviso">
          O prazo acaba a {dia(contrato.fim)}, {diasAteAoTermo === 0 ? "hoje" : diasAteAoTermo === 1
            ? "amanhã"
            : `daqui a ${diasAteAoTermo} dias`}: {podeRenovar
            ? "renove-o, por aditamento (Registar renovação) ou com um contrato novo (Renovar), ou registe que não "
              + "se renova."
            : "um aditamento de renovação regista-se aqui (Registar renovação). Um contrato novo, a app só o "
              + (contrato.empresa && linha.unidade.tipo === "casa"
                ? `escreve com até ${maximoDeTitulares("casa", true)} residentes, e este tem ${contrato.titulares.length}: `
                : `escreve com um ou dois titulares, que é o que os modelos preveem, e este tem ${contrato.titulares.length}: `)
              + `assinado fora, importa-se nos Contratos, com o início a ${dia(somarDias(contrato.fim, 1))} e os `
              + "mesmos titulares, e fica ligado a este. Ou registe que não se renova."}
        </Nota>
      )}
      {porAditamento ? (
        <Nota>
          {renovacaoAutomatica
            ? "Não há documento a gerar: o contrato é o anterior, que se renovou sozinho pela cláusula dele. "
            : "Não há documento a gerar: o contrato é o anterior, com a nova data de termo que o aditamento de "
              + "renovação escreveu, assinado fora da app. "}
          Os papéis estão na ficha do contrato de que esta renovação vem.
        </Nota>
      ) : semOFicheiro ? (
        <Nota tom="aviso">{SEM_O_FICHEIRO_IMPORTADO}</Nota>
      ) : (
        <BotaoDoPdf
          className="residente__atalho"
          gerar={() => (pdf
            ? assinadoOuGerado(contrato.id, () => pdfDoContrato(pdf))
            : ficheiroDoContratoImportado(contrato.id))}
          nome={nome}
          rotulo="Ver contrato"
          depois={<Icone nome="chevronRight" tamanho={16} />}
          ocupado={assinado.aGuardar}
        />
      )}
      {assinado.erro && <Nota tom="aviso">{assinado.erro}</Nota>}
      {renova && (
        <Link className="residente__atalho" to={fichaDoContrato(renova.id)} state={vindo}>
          {textoDaRenovacao(renova)}
          <Icone nome="chevronRight" tamanho={16} />
        </Link>
      )}
      {renovadoPor && (
        <Link className="residente__atalho" to={fichaDoContrato(renovadoPor.id)} state={vindo}>
          {textoDoRenovado(renovadoPor)}
          <Icone nome="chevronRight" tamanho={16} />
        </Link>
      )}
      {!deFora && !porAditamento && assinado.carregado && !assinado.assinado && (
        <FaltasDoDocumento faltas={faltas} nota={NOTA_DAS_FALTAS} />
      )}
      {podeRegistar && (
        <button
          type="button"
          className="o-btn o-btn--secondary o-btn--sm ficha-do-contrato__accao"
          aria-haspopup="dialog"
          onClick={aoRegistarRenovacao}
        >
          <Icone nome="calendarCheck" tamanho={16} />
          Registar renovação
        </button>
      )}
      {podeRenovar && (
        <button
          type="button"
          className="o-btn o-btn--secondary o-btn--sm ficha-do-contrato__accao"
          onClick={aoRenovar}
        >
          <Icone nome="refresh" tamanho={16} />
          Renovar
        </button>
      )}
      {avisoDoTermo && (
        <button
          type="button"
          className="o-btn o-btn--secondary o-btn--sm ficha-do-contrato__accao"
          onClick={() => aoTerminar("caducidade")}
        >
          Não renovar
        </button>
      )}
      {podeTerminar && (
        <button
          type="button"
          className="o-btn o-btn--secondary o-btn--sm ficha-do-contrato__accao"
          onClick={() => aoTerminar()}
        >
          <Icone nome="logOut" tamanho={16} />
          Terminar contrato
        </button>
      )}
      {podeDesfazer && (
        <button
          type="button"
          className="o-btn o-btn--secondary o-btn--sm ficha-do-contrato__accao"
          onClick={() => setADesfazerACessacao(true)}
        >
          <Icone nome="close" tamanho={16} />
          Desfazer a cessação
        </button>
      )}
      {desfazPrimeiro && (
        <Nota>
          Com {desfazPrimeiro === "a saída" ? "a saída registada" : "a caução liquidada"}, a cessação já não se desfaz:
          para a desfazer, desfaça primeiro {desfazPrimeiro}.
        </Nota>
      )}
      {travadaPeloAnterior && <Nota>{travadaPeloAnterior}</Nota>}
      {/* Sempre montada: desfeita a cessação, o botão sai, e a folha tem de
          poder fechar-se com a animação dela e devolver o foco. */}
      <FolhaDeDesfazerACessacao
        aberta={aDesfazerACessacao}
        aoFechar={() => setADesfazerACessacao(false)}
        contratoId={contrato.id}
        fim={contrato.fim}
        caducidade={cessacao?.forma === "caducidade"}
        aoDesfazer={aoMudarACessacao}
      />
      {deFora && !consumosEntraram && (
        <button
          type="button"
          className="o-btn o-btn--secondary o-btn--sm ficha-do-contrato__desfazer"
          onClick={() => setADesfazer(true)}
        >
          <Icone nome="trash" tamanho={16} />
          Desfazer importação
        </button>
      )}
      {deFora && consumosEntraram && (
        <Nota>
          Os consumos deste contrato já entraram numa renda vencida, na caução ou numa dívida: a importação já não se
          desfaz.
        </Nota>
      )}
      {deFora && !consumosEntraram && (
        <FolhaDeDesfazer
          aberta={aDesfazer}
          aoFechar={() => setADesfazer(false)}
          contratoId={contrato.id}
          titulares={linha.titulares}
          aoDesfazer={aoDesfazer}
        />
      )}
    </Seccao>
  );
}

/** Os alertas legais deste contrato (caderno
 *  `docs/cadernos/2026-10-28-alertas-legais.md`, decisões 3 a 6), pela ordem do
 *  prazo: cada um com o nome e a etiqueta, o prazo em dias por baixo dela (como o
 *  estado no cartão do contrato), a frase inteira numa nota, que é a mesma do
 *  email, e as acções.
 *
 *  A nota é de aviso, e de alerta quando o alerta é urgente: a comunicação a 7
 *  dias do prazo ou depois dele, e o contrato expirado, que é crítico.
 *
 *  As acções, pela ordem dos botões:
 *    - **decidir**: "Registar renovação" (o aditamento), "Renovar" (um contrato
 *      novo escrito, só de um ou dois titulares, que é o que os modelos preveem)
 *      e "Não renovar" (a caducidade, pela folha de terminar, que o aviso do
 *      termo já abria assim);
 *    - **expirado**: "Registar renovação" e "Contrato cessado", a mesma
 *      caducidade numa folha curta, que o termo já passou;
 *    - **comunicar** (a renovação ou o contrato): "Marcar como comunicado à AT".
 *  O que se fez diz-se no cartão do contrato, logo por baixo: é o que fica à
 *  vista quando o alerta sai. */
function AlertasLegais({
  alertas, linha, aoRegistarRenovacao, aoNaoRenovar, aoRenovar, aoCessado, aoMarcarComunicado,
}: {
  alertas: readonly AlertaLegal[];
  linha: LinhaDeContrato;
  aoRegistarRenovacao: () => void;
  aoNaoRenovar: () => void;
  aoRenovar: () => void;
  aoCessado: () => void;
  aoMarcarComunicado: () => void;
}) {
  const { contrato, situacao, renovadoPor } = linha;
  /* As mesmas condições do "Renovar" do cartão do contrato. */
  const podeRenovar = !contrato.cessacao && !renovadoPor && situacao === "emVigor"
    && contrato.titulares.length <= maximoDeTitulares(linha.unidade.tipo, Boolean(contrato.empresa));
  const podeRegistar = podeRegistarRenovacao(linha);
  return (
    <Seccao nivel={2} titulo="Alertas legais">
      {alertas.map((a) => (
        <div key={a.chave} className="o-stack ficha-do-contrato__alerta">
          <Linhas
            linhas={[{
              rotulo: a.titulo,
              valor: (
                <span className="residente__valor">
                  <span className={a.etiqueta.classe}>{a.etiqueta.nome}</span>
                  <span className="o-caption legenda-de-valor">{a.quando}</span>
                </span>
              ),
            }]}
          />
          <Nota tom={a.urgente ? "alerta" : "aviso"}>{a.frase}</Nota>
          <div className="editar-casa__accoes">
            {a.accoes.includes("registarRenovacao") && podeRegistar && (
              <button
                type="button"
                className="o-btn o-btn--secondary o-btn--sm"
                aria-haspopup="dialog"
                onClick={aoRegistarRenovacao}
              >
                <Icone nome="calendarCheck" tamanho={16} />
                Registar renovação
              </button>
            )}
            {a.tipo === "decidir" && podeRenovar && (
              <button type="button" className="o-btn o-btn--secondary o-btn--sm" aria-haspopup="dialog" onClick={aoRenovar}>
                <Icone nome="refresh" tamanho={16} />
                Renovar
              </button>
            )}
            {a.accoes.includes("contratoCessado") && (
              <button
                type="button"
                className="o-btn o-btn--secondary o-btn--sm"
                aria-haspopup="dialog"
                onClick={a.tipo === "decidir" ? aoNaoRenovar : aoCessado}
              >
                {a.tipo === "decidir" ? "Não renovar" : "Contrato cessado"}
              </button>
            )}
            {a.accoes.includes("marcarComunicado") && (
              <button
                type="button"
                className="o-btn o-btn--secondary o-btn--sm"
                aria-haspopup="dialog"
                onClick={aoMarcarComunicado}
              >
                <Icone nome="check" tamanho={16} />
                Marcar como comunicado à AT
              </button>
            )}
          </div>
        </div>
      ))}
    </Seccao>
  );
}

/** "Desfazer a cessação": a pergunta antes de o contrato voltar a acabar no fim
 *  do prazo, até ao dia em que a cessação produz efeito (o inquilino mudou de
 *  ideias). A cessação fica na base, marcada como desfeita; as reservas que
 *  cancelou não voltam, que quem as tinha já foi avisado, e o texto di-lo. A
 *  base recusa, com a razão, quando a unidade já tem outro contrato a começar
 *  no dia de efeito ou depois (o dia de efeito pode ser o da troca), e a razão
 *  aparece aqui. */
function FolhaDeDesfazerACessacao({ aberta, aoFechar, contratoId, fim, caducidade, aoDesfazer }: {
  aberta: boolean;
  aoFechar: () => void;
  contratoId: string;
  fim: string;
  /** Se o que se desfaz é a decisão de não renovar: o fim não muda. */
  caducidade: boolean;
  aoDesfazer: (frase: string) => void;
}) {
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [razao, setRazao] = useState<string | null>(null);

  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) setRazao(null);
  }

  async function desfazer() {
    const feito = await desfazerCessacao(contratoId);
    if (!feito.ok) {
      setRazao(feito.razao);
      return;
    }
    aoFechar();
    aoDesfazer(caducidade
      ? `Cessação desfeita: fica por decidir se o contrato se renova no fim do prazo, a ${dia(fim)}.`
      : `Cessação desfeita: o contrato volta a acabar no fim do prazo, a ${dia(fim)}.`);
  }

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Desfazer a cessação?"
      rodape={
        <>
          <button type="button" className="o-btn marcar__voltar" onClick={aoFechar}>Cancelar</button>
          <BotaoDeGuardar className="o-btn o-btn--primary" aoCarregar={desfazer}>Desfazer a cessação</BotaoDeGuardar>
        </>
      }
    >
      <div className="o-stack">
        <p className="o-body">
          {caducidade
            ? `Fica por decidir se o contrato se renova: o prazo acaba a ${dia(fim)}, como antes. `
            : `O contrato volta a acabar no fim do prazo, a ${dia(fim)}, e a unidade deixa de estar livre antes disso. `}
          As reservas que a cessação cancelou não voltam: quem as tinha já foi avisado.
        </p>
        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
    </Folha>
  );
}

/** "Desfazer importação": a pergunta antes do que não tem volta. O contrato
 *  sai de todo o lado — dos Contratos, da ficha da unidade, dos Inquilinos e do
 *  residente —, as pessoas que só ele trazia saem com ele, e o ficheiro apaga-se
 *  do servidor (`desfazerImportacao`). É também a maneira de corrigir um
 *  importado, que não se edita: desfaz-se e importa-se de novo, e o texto di-lo.
 *
 *  A loja recusa, com a razão, quando outro contrato renova este — esse ficava
 *  a renovar um contrato que não existe —, e a razão aparece aqui, com a folha
 *  aberta. Cancelar é o Voltar em madeira de todas as folhas. */
function FolhaDeDesfazer({ aberta, aoFechar, contratoId, titulares, aoDesfazer }: {
  aberta: boolean;
  aoFechar: () => void;
  contratoId: string;
  titulares: LinhaDeContrato["titulares"];
  aoDesfazer: () => void;
}) {
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [razao, setRazao] = useState<string | null>(null);

  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) setRazao(null);
  }

  async function desfazer() {
    const feito = await desfazerImportacao(contratoId);
    if (!feito.ok) {
      setRazao(feito.razao);
      return;
    }
    aoFechar();
    aoDesfazer();
  }

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Desfazer a importação?"
      rodape={
        <>
          <button type="button" className="o-btn marcar__voltar" onClick={aoFechar}>Cancelar</button>
          <BotaoDeGuardar className="o-btn o-btn--danger" aoCarregar={desfazer}>Desfazer importação</BotaoDeGuardar>
        </>
      }
    >
      <div className="o-stack">
        <p className="o-body">
          O contrato de {nomesDosTitulares(titulares)} sai dos Contratos, da ficha da unidade e dos Inquilinos, e o
          ficheiro importado apaga-se. Para corrigir alguma coisa, importa-se de novo.
        </p>
        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
    </Folha>
  );
}

/** Quem assinou, pela ordem do contrato — o principal primeiro —, cada um com
 *  a cara, o nome a levar à sua ficha e os dois contactos que ligam e
 *  escrevem. Numa casa inteira a gestão liga a quem estiver, e não só ao
 *  principal.
 *
 *  "Titulares" e não "Partes", como o caderno de 6 de outubro pedia: as partes
 *  são os dois lados, e o senhorio ainda não estava no modelo. Entrou a 7 de
 *  outubro de 2026, com a contratação, e ficou num cartão seu, o `Senhorio`,
 *  por baixo deste: os titulares têm ficha e cara, e os proprietários não são
 *  pessoas da app — são contactos —, e juntos num cartão só "Partes" pedia
 *  dois níveis de título dentro de uma secção.
 *
 *  A ligação para a pessoa não leva a lista: é de outra lista, e o Voltar de
 *  lá leva aos Inquilinos. */
function Titulares({ titulares, residentes = false }: {
  titulares: LinhaDeContrato["titulares"];
  /** Num contrato com uma empresa, os titulares são os residentes que ela indica. */
  residentes?: boolean;
}) {
  const titulo = residentes
    ? (titulares.length > 1 ? "Residentes" : "Residente")
    : titulares.length > 1 ? "Titulares" : "Titular";
  return (
    <Seccao nivel={2} titulo={titulo}>
      {titulares.map((pessoa) => (
        <div key={pessoa.id} className="ficha-do-contrato__titular">
          <Link className="residente__atalho" to={fichaDoInquilino(pessoa.id)}>
            <Pessoa tamanho={30} fotografia={pessoa.fotografia} />
            {pessoa.nome}
            <Icone nome="chevronRight" tamanho={16} />
          </Link>
          <Linhas
            linhas={[
              { rotulo: "Telemóvel", valor: <Telemovel numero={pessoa.telemovel} /> },
              { rotulo: "Email", valor: <Email endereco={pessoa.email} /> },
            ]}
          />
        </div>
      ))}
    </Seccao>
  );
}

/** A empresa que arrenda: a firma, a ligar à ficha dela, o NIPC, a sede, quem
 *  assina e o contacto para a renda. O que falta diz-se, como nos titulares.
 *
 *  Desde a fase 3 do caderno da empresa arrendatária (decisões 6 e 7), também o
 *  dinheiro: a linha "Retenção na fonte", que é deste contrato e se muda aqui
 *  ("Mudar", `FolhaDaRetencao`), e, quando o contrato deve alguma coisa, o total
 *  que a empresa deve — as mensalidades pelo que entra no banco, sem o retido na
 *  fonte, e o que ficou fora das rendas (a saída, os consumos) — com o contacto
 *  dela, que é a quem se cobra. Os residentes não devem nada. */
function Arrendataria({ empresa, linha, feito, aoMudarARetencao }: {
  empresa: Empresa | undefined;
  linha: LinhaDeContrato;
  feito: string | null;
  aoMudarARetencao: () => void;
}) {
  const { contrato } = linha;
  const deve = Math.round(somaNoBanco(linha.emDivida) * 100) + Math.round(dividaDaSaidaPorPagar(contrato) * 100);
  const contacto = empresa
    ? [empresa.contactoNome, empresa.email, empresa.telefone].filter(Boolean).join(" · ")
    : "";

  const retencao = (
    <>
      <Linhas linhas={[{ rotulo: "Retenção na fonte", valor: textoDaRetencao(Boolean(contrato.retemNaFonte)) }]} />
      <OQueSeFez frase={feito} />
      {deve > 0 && (
        <Nota tom="aviso">
          {devedorDaEmpresa(empresa ?? null)} deve {euros(deve / 100)} neste contrato, e cobra-se à empresa
          {contacto ? `: ${contacto}` : ", que não tem contacto registado"}.
          {linha.emDivida.some((p) => p.retidoNaFonte) && " O retido na fonte não conta: vai da empresa para as Finanças."}
        </Nota>
      )}
      <div className="editar-casa__accoes">
        <button
          type="button"
          className="o-btn o-btn--secondary o-btn--sm"
          aria-haspopup="dialog"
          onClick={aoMudarARetencao}
        >
          <Icone nome="edit" tamanho={16} />
          Mudar a retenção na fonte
        </button>
      </div>
    </>
  );

  if (!empresa) {
    return (
      <Seccao nivel={2} titulo="Arrendatária">
        <Nota tom="aviso">A empresa deste contrato já não está entre as da organização.</Nota>
        {retencao}
      </Seccao>
    );
  }
  return (
    <Seccao nivel={2} titulo="Arrendatária">
      <Link className="residente__atalho" to={fichaDaEmpresa(empresa.id)}>
        <Icone nome="building" tamanho={20} />
        {empresa.firma}
        <Icone nome="chevronRight" tamanho={16} />
      </Link>
      <Linhas
        linhas={[
          { rotulo: "NIPC", valor: <OuPorPreencher valor={empresa.nipc ? nipcEscrito(empresa.nipc) : null} /> },
          { rotulo: "Sede", valor: <OuPorPreencher valor={sedeCompleta(empresa)} /> },
          { rotulo: "Assina", valor: <OuPorPreencher valor={representantesEmFrase(empresa)} /> },
          { rotulo: "Contacto", valor: <OuPorPreencher valor={empresa.contactoNome ?? null} /> },
          { rotulo: "Email", valor: empresa.email ? <Email endereco={empresa.email} /> : <OuPorPreencher valor={null} /> },
          {
            rotulo: "Telefone",
            valor: empresa.telefone ? <Telemovel numero={empresa.telefone} /> : <OuPorPreencher valor={null} />,
          },
        ]}
      />
      {retencao}
    </Seccao>
  );
}

/** O outro lado do contrato: os proprietários da casa, pela ordem dela, que são
 *  o Senhorio — todos assinam, desde 7 de outubro de 2026. O nome e os
 *  contactos, que ligam e escrevem; não têm ficha, porque não são pessoas da
 *  app. */
function Senhorio({ proprietarios }: { proprietarios: VistaDaGestao["proprietarios"] }) {
  return (
    <Seccao nivel={2} titulo="Senhorio">
      {proprietarios.length === 0
        ? <p className="o-caption">Sem proprietário registado nesta casa.</p>
        : proprietarios.map((p) => <Contactos key={p.id} pessoa={p} />)}
    </Seccao>
  );
}

/** O que se acordou: a caução e onde ela está, o dia de pagamento, a
 *  comunicação às Finanças, a renovação automática e, por baixo, a mensalidade
 *  desdobrada.
 *
 *  A caução diz o valor e, por baixo dele, onde está — recebida, por
 *  devolver, devolvida e com quanto retido. O motivo de uma retenção vai numa
 *  nota: é o que se vai perguntar quando a pessoa ligar.
 *
 *  O dia de pagamento vai sempre, também num contrato que acabou: é uma
 *  condição do que se assinou, e é por ele que se contaram os atrasos que o
 *  contrato teve. É o da organização e não do contrato, e esta é a única
 *  ficha que o escreve.
 *
 *  **A comunicação às Finanças e a renovação automática mudam-se aqui**, desde
 *  28 de outubro de 2026 (caderno dos alertas legais, decisão 6): os dois botões
 *  no fim da secção abrem as folhas, e a frase do que se fez fica por cima das
 *  linhas. Numa renovação por aditamento, o que se comunica é a alteração da
 *  data de termo, e a linha di-lo por baixo do estado. Um contrato importado
 *  não se edita, mas estes dois mudam-se: são factos que vêm depois do papel.
 *
 *  A mensalidade vem depois, e não antes, porque é uma secção dentro desta —
 *  o título dela é de nível 3, como na ficha do inquilino, e fica a seguir ao
 *  de nível 2 que a abre. */
function Condicoes({
  linha, diaDeVencimento, rascunhos, feito, renovacaoAutomatica, aoMudarAComunicacao, aoMudarARenovacao,
}: {
  linha: LinhaDeContrato;
  diaDeVencimento: number;
  rascunhos: readonly RascunhoDeContrato[];
  /** A frase do que se acabou de fazer nas condições, ou nada. */
  feito: string | null;
  /** Se é uma renovação automática do anterior (`eRenovacaoAutomatica`): não há
   *  alteração a comunicar às Finanças. */
  renovacaoAutomatica: boolean;
  /** Abre a folha da comunicação às Finanças. */
  aoMudarAComunicacao: () => void;
  /** Abre a folha da renovação automática. */
  aoMudarARenovacao: () => void;
}) {
  const { contrato } = linha;
  /* O imposto do selo a cargo de quem arrenda, quando o contrato o escreveu: só
     num contrato que saiu de um rascunho, com os modelos que ele fixou e o dia
     em que se gerou (os do exemplo, os importados e os gerados antes de 28 de
     outubro de 2026 não têm a cláusula). Paga-se com a caução, que é registada
     aqui, e por isso a ficha o diz. A regra é a dos Relatórios, que contam o
     reembolso (`seloACargoDeQuemArrenda`). */
  const selo = seloACargoDeQuemArrenda(contrato.id, linha.unidade.tipo, rascunhos);
  /* Só quando se reteve alguma coisa, e não numa caução liquidada: o motivo
     dela é o dia da liquidação, e o que se reteve, parcela a parcela, está no
     cartão da caução. Uma caução que passou para a renovação não reteve nada. */
  const motivo = !contrato.liquidacao && caucaoRetida(contrato) > 0 ? contrato.caucaoDevolvida?.motivo : undefined;

  const linhas: Linha[] = [
    {
      rotulo: "Caução",
      valor: (
        <>
          {euros(contrato.caucao)}
          <span className="o-caption legenda-de-valor ficha-do-contrato__por-baixo">
            {textoDaCaucao(linha)}
          </span>
        </>
      ),
    },
    ...(selo
      ? [{
          rotulo: "Imposto do selo",
          valor: textoDoImpostoDoSelo(
            selo.origem.rubricas, linha.unidade.tipo, selo.origem.convites.length, Boolean(selo.origem.empresaId),
          ),
        }]
      : []),
    { rotulo: "Dia de pagamento", valor: textoDoDiaDePagamento(diaDeVencimento) },
    {
      rotulo: "Finanças",
      valor: renovacaoAutomatica && !contrato.comunicadoAsFinancas ? (
        <>
          Nada a comunicar
          <span className="o-caption legenda-de-valor ficha-do-contrato__por-baixo">
            Renovou-se pela cláusula do contrato, sem alteração
          </span>
        </>
      ) : contrato.aditamentoEm ? (
        <>
          {textoDasFinancas(contrato)}
          <span className="o-caption legenda-de-valor ficha-do-contrato__por-baixo">A alteração da data de termo</span>
        </>
      ) : textoDasFinancas(contrato),
    },
    { rotulo: "Renovação automática", valor: contrato.renovaAutomaticamente ? "Sim" : "Não" },
  ];

  return (
    <>
      <Seccao nivel={2} titulo="Condições" linhas={linhas}>
        <OQueSeFez frase={feito} />
        {motivo && <Nota>Motivo da retenção: {motivo}</Nota>}
        <div className="editar-casa__accoes">
          {/* Uma renovação automática não tem nada a comunicar: só se muda uma
              comunicação que já se marcou. */}
          {(!renovacaoAutomatica || contrato.comunicadoAsFinancas) && (
            <button
              type="button"
              className="o-btn o-btn--secondary o-btn--sm"
              aria-haspopup="dialog"
              onClick={aoMudarAComunicacao}
            >
              <Icone nome={contrato.comunicadoAsFinancas ? "edit" : "check"} tamanho={16} />
              {contrato.comunicadoAsFinancas ? "Mudar a comunicação à AT" : "Marcar como comunicado à AT"}
            </button>
          )}
          <button
            type="button"
            className="o-btn o-btn--secondary o-btn--sm"
            aria-haspopup="dialog"
            onClick={aoMudarARenovacao}
          >
            <Icone nome="edit" tamanho={16} />
            Mudar a renovação automática
          </button>
        </div>
      </Seccao>
      {/* A conta é a mesma da ficha da unidade e das Rendas do residente: é lá
          que se vê se há consumos e serviços incluídos, e numa casa inteira só
          a renda. As rubricas são as do contrato, que são o preço acordado. */}
      <Mensalidade
        titulo="Mensalidade"
        rubricas={linha.rubricas}
        total={linha.mensalidade}
      />
    </>
  );
}

/** Os recibos de renda deste contrato, do que acaba mais tarde para trás, cada
 *  um a abrir o PDF que saiu do Portal das Finanças.
 *
 *  A mesma anatomia dos recibos nas Rendas do residente — o período por
 *  título, o número e o dia de emissão por baixo, o valor e a seta de
 *  descarregar —, porque é o mesmo papel visto dos dois lados. O título é o
 *  período e não o número: é pelo período que se procura ("o recibo de
 *  2025"), e um recibo pode cobrir um ano inteiro.
 *
 *  O valor é o declarado como renda no período, e não o que entrou: a
 *  provisão e a taxa pagam-se com a renda mas não são renda. */
function Recibos({ recibos }: { recibos: LinhaDeContrato["recibos"] }) {
  return (
    <Seccao nivel={2} titulo="Recibos">
      {recibos.length === 0 ? (
        <p className="o-caption">Ainda sem recibos emitidos.</p>
      ) : (
        <div className="residente__lista">
          {recibos.map((recibo) => (
            <a
              key={recibo.id}
              className="o-card o-card--interactive residente__alvo"
              href={recibo.ficheiro.url}
              target="_blank"
              rel="noreferrer"
            >
              <span className="o-card__body residente__item">
                <span className="residente__icone">
                  <Icone nome="receipt" tamanho={24} />
                </span>
                <span className="residente__texto">
                  <span className="residente__nome">{periodoDoRecibo(recibo)}</span>
                  <span className="o-caption">{textoDoRecibo(recibo)}</span>
                </span>
                <span className="quartos__valor">{euros(recibo.valor)}</span>
                <Icone nome="download" className="residente__seta" />
              </span>
            </a>
          ))}
        </div>
      )}
    </Seccao>
  );
}

/** Os documentos deste contrato — o contrato assinado e os anexos —, cada um a
 *  abrir o seu ficheiro. Os da casa não estão aqui: são de quem lá mora, e não
 *  de um contrato. O que ainda não aconteceu não aparece: o auto de vistoria e
 *  o acordo de renovação nascem no seu dia, e uma lista com lugares vazios à
 *  espera seria uma lista de dívidas. */
function Documentos({ documentos, vazio }: {
  documentos: LinhaDeContrato["documentos"];
  /** O que se diz sem nenhum: numa renovação por aditamento, onde estão os
   *  papéis. */
  vazio: string;
}) {
  return (
    <Seccao nivel={2} titulo="Documentos">
      {documentos.length === 0 ? (
        <p className="o-caption">{vazio}</p>
      ) : (
        <div className="residente__lista">
          {documentos.map((documento) => (
            <CartaoDoDocumento key={documento.id} documento={documento} />
          ))}
        </div>
      )}
    </Seccao>
  );
}
