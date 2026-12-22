import { useId, useMemo, useState } from "react";
import type { DragEvent as EventoDeArrasto, ReactNode } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { Pagina } from "./Pagina";
import { BotaoDeGuardar } from "../componentes/BotaoDeGuardar";
import { Folha } from "../componentes/Folha";
import { Nota } from "../componentes/Nota";
import { VoltarALista } from "../componentes/VoltarALista";
import { CamposDasCondicoes } from "../componentes/CamposDasCondicoes";
import { CampoDoTitular } from "../componentes/FolhaDoNovoContrato";
import { ConvitesDosTitulares, NotaDaLigacaoNesteComputador } from "../componentes/EnvioDoConvite";
import { FaltasDoDocumento } from "../componentes/FaltasDoDocumento";
import { BotaoDoPdf, Contactos, Mensalidade, Seccao } from "../componentes/Fichas";
import type { Linha } from "../componentes/Fichas";
import { Icone } from "../lib/Icone";
import { contagem, euros } from "../lib/formato";
import { useGestao } from "../gestao/dados";
import type { LinhaDeRascunho, VistaDaGestao } from "../gestao/dados";
import {
  estadoDoContrato, fichaDoContrato, legendaDaFase,
  nomesDosTitulares, ondeFica, periodoPorExtenso, textoDoDiaDePagamento,
} from "../gestao/contratos";
import { dia, diaCurto } from "../gestao/quartos";
import { useTopoDaFicha } from "../lib/scroll";
import {
  acrescentarTitular, apagarRascunho, gerarContrato, marcarAssinadoComFicheiro, marcarEnviado, mudarCondicoes,
  tirarTitular, useContratacao,
} from "../contratacao/loja";
import { SAIDA_DO_EMAIL_DE_OUTRA_PESSOA, idDoContratoDoRascunho } from "../contratacao/rascunhos";
import type { Convite } from "../contratacao/rascunhos";
import { doQueSeArrenda, nomeDoConvite } from "../contratacao/mensagensDoConvite";
import { dataNoContrato } from "../contratacao/documento";
import type { Falta } from "../contratacao/documento";
import { faltasDoContratoComOAnexo } from "../contratacao/regulamento";
import { dadosDoDocumentoDoRascunho } from "../contratacao/dadosDoDocumento";
import { nomeDoFicheiroDoContrato, pdfDoContrato } from "../contratacao/pdf";
import type { ContratoParaPdf } from "../contratacao/pdf";
import { assinaturasParaOContrato, useAssinaturas } from "../lib/assinaturas";
import type { EstadoDasAssinaturas } from "../lib/assinaturas";
import { contratoComModeloDaHooses, contratoEscreveOImpostoDoSelo, useModelosDaOrganizacao } from "../modelos/loja";
import { textoDoImpostoDoSelo } from "../contratacao/impostoDoSelo";
import type { Proprietario } from "../dados/seed";
import { maximoDeTitulares } from "../dados/seed";
import {
  caucaoSugerida, condicoesEscritas, eurosParaEscrever, lerCondicoes, lerTitulares,
  sobreposicaoDasDatas, textoDaCopiaDoCertificado, textoDosMeses,
} from "../contratacao/preparacao";
import type { CampoDasCondicoes, CondicoesEscritas, TitularEscrito } from "../contratacao/preparacao";
import { nomeDaGestora } from "../organizacao/gestora";
import { mailto } from "../lib/partilhar";
import { ACEITA_DE_CONTRATO, eFicheiroDeContrato } from "../lib/tiposDeFicheiro";
import { LigacaoDaEmpresa } from "../componentes/LigacaoDaEmpresa";
import { empresaPorId, useEmpresas } from "../empresas/loja";
import { fichaDaEmpresa } from "../empresas/modelo";
import type { Empresa } from "../empresas/modelo";

/** A lista de onde a ficha se abre, e para onde o Voltar leva. */
const LISTA = "/contratos";

/** A ficha de um contrato em preparação, em `/contratos/rascunho/:id`: o que
 *  se vai assinar, entre quem, e o **percurso** até à assinatura — os
 *  convites, o documento, o envio, o assinado.
 *
 *  É a irmã da ficha do contrato, e começa como ela: o Voltar partilhado para
 *  os Contratos, o título pelo sítio ("Quarto 3 · Barreiro T4"), e as condições
 *  com as mesmas peças. O que é só dela é o percurso, que é o trabalho: quatro
 *  passos pela ordem em que acontecem, cada um a dizer o que já se fez, o que
 *  falta, e com as ações que o fazem andar — e só essas.
 *
 *  **Os envios são reais e honestos.** "Enviar por email" e "Enviar para
 *  assinatura" abrem o programa de correio do gestor com tudo escrito
 *  (`mailto:`); "Enviar por WhatsApp" abre o WhatsApp com a mensagem escrita
 *  (`wa.me`); "Copiar ligação" copia mesmo. A app não sabe se o email saiu,
 *  e por isso **nada diz "enviado" antes de o gestor o marcar**: o convite
 *  passa a "A preencher" quando a pessoa abre a ligação, e o contrato a "À
 *  espera de assinaturas" quando o gestor diz que o enviou.
 *
 *  Cada ação diz o que fez e o que falta, numa frase por cima do percurso.
 *  Quando o rascunho é marcado como assinado, deixa de ser rascunho, e quem
 *  chegar a este endereço é levado à ficha do contrato que dele saiu.
 *
 *  **O documento é o PDF**, desde 11 de outubro de 2026 (caderno de 7 de
 *  outubro, "O contrato abre em PDF"): "Ver o documento" e "Pré-visualizar o
 *  documento" abrem-no num separador novo, "Descarregar PDF" descarrega-o com
 *  o nome do contrato, e "Gerar contrato" fixa a data e fica aqui. Não há
 *  página do documento pelo meio, e por isso o que lhe falta lê-se aqui, no
 *  passo do envio, cada falta por extenso (`FaltasDoDocumento`).
 *
 *  **O proprietário que guardou a assinatura já assina no documento** (caderno
 *  da casa configurável, secção 3-A): o PDF gerado aqui leva-a na linha do
 *  Senhorio, o "Enviar para assinatura" já não lhe escreve, o passo do envio
 *  di-lo e o cartão do senhorio diz quem assina assim. Quando todos a têm,
 *  basta recolher a dos titulares.
 *
 *  Carrega à parte das outras páginas (`App.tsx`): lê o documento para saber
 *  se ele tem faltas, e o documento traz os quatro modelos inteiros, e o
 *  regulamento anexo os dois dele. */
export function FichaDoRascunho() {
  const gestao = useGestao();
  const { rascunhos } = useContratacao();
  const empresas = useEmpresas();
  const { id } = useParams();
  const navegar = useNavigate();
  useTopoDaFicha(id);

  const [feito, setFeito] = useState<string | null>(null);
  const [aMudar, setAMudar] = useState(false);
  const [aAcrescentar, setAAcrescentar] = useState(false);
  const [aTirar, setATirar] = useState<Convite | null>(null);
  const [tirarAberta, setTirarAberta] = useState(false);
  const [aApagar, setAApagar] = useState(false);
  const [aAssinar, setAAssinar] = useState(false);

  const linha = gestao?.rascunhos.find((l) => l.rascunho.id === id);
  /* As assinaturas guardadas dos proprietários da casa, neste browser: quem
     já assina no documento, e a quem o envio já não escreve. */
  const assinaturas = useAssinaturas(linha?.proprietarios.map((p) => p.id) ?? []);
  /* O documento lê-se de cada vez que o rascunho muda, e não a cada desenho:
     preenchê-lo é ler sessenta e tal mil caracteres de Markdown. É o mesmo
     objeto que vai para o PDF, com o nome do ficheiro ao lado e o regulamento
     da casa, que vai anexo a todos os contratos (caderno do regulamento,
     decisão 2) e que o texto do contrato diz que leva.

     Com uma empresa arrendatária, a empresa como está na loja: é ela o Segundo
     Outorgante, e o documento escreve-se com o modelo da empresa. Uma que já lá
     não está vai vazia (`null`), para o documento dizer o que falta em vez de
     cair no modelo de pessoas. */
  const empresaDoRascunho = linha?.rascunho.empresaId
    ? empresaPorId(empresas, linha.rascunho.empresaId) ?? null
    : undefined;
  const pdf = useMemo<ContratoParaPdf | null>(
    () => (linha && gestao
      ? {
        dados: dadosDoDocumentoDoRascunho(linha, gestao.entidadeGestora, undefined, empresaDoRascunho),
        nome: nomeDoFicheiroDoContrato(linha, empresaDoRascunho?.firma),
        regulamento: gestao.regulamentoDaCasa(linha.casa.id) ?? undefined,
      }
      : null),
    [linha, gestao, empresaDoRascunho],
  );
  /* Os modelos da organização: o documento escreve-se com o que o rascunho
     fixou ao gerar-se, ou com o de hoje, e um texto guardado no IndexedDB chega
     depois de a página abrir. Subscritos, as faltas recontam-se quando ele
     chega e quando outro separador troca um modelo; a caixa da cópia do
     certificado também (`comACopiaDoCertificado`). */
  const modelos = useModelosDaOrganizacao();
  /* As faltas do ficheiro inteiro que se manda assinar: as do contrato e as do
     regulamento anexo, ou o regulamento que não veio. Qualquer uma trava o
     envio, como manda a regra da contratação. Os modelos entram na conta só
     para a refazer quando mudam — o texto vem da loja deles, e não do `pdf`. */
  const faltas = useMemo(() => (pdf && modelos ? faltasDoContratoComOAnexo(pdf) : []), [pdf, modelos]);

  /* A guarda das rotas já só deixa cá chegar a gestão. */
  if (!gestao) return null;

  const voltar = <VoltarALista destino={LISTA} rotulo="Contratos" />;

  if (!linha || !pdf) {
    /* Assinado, já não é rascunho: é o contrato que dele saiu. */
    const assinado = rascunhos.find((r) => r.id === id && r.assinadoEm);
    if (assinado) return <Navigate to={fichaDoContrato(idDoContratoDoRascunho(assinado.id))} replace />;
    /* Apagado, nunca existiu, ou de uma casa que não se gere — e a página não
       distingue, como as outras fichas. Nunca uma página em branco. */
    return (
      <div className="ficha-do-contrato__topo">
        {voltar}
        <Pagina
          titulo="Contrato em preparação não encontrado"
          subtitulo="Foi apagado, já não existe, ou não é de uma casa que gere."
        />
      </div>
    );
  }

  const { rascunho } = linha;
  const rascunhoId = rascunho.id;
  /* O PDF gerado dos dados que já houver, para os botões que o abrem e o
     descarregam. Lê o `pdf` deste desenho: depois de "Gerar contrato", o
     documento já traz a data. As assinaturas guardadas dos proprietários
     lêem-se no clique, da base, e não do que este desenho sabia: uma retirada
     há um segundo já não vai. Não mudam o texto nem as faltas, e por isso o
     `pdf` de cima, que as conta, não as leva.

     **Depois de enviado, leva as que levava no envio** (`assinaturasNoEnvio`),
     e só se ainda forem as mesmas: uma guardada depois não entra, e uma
     retirada ou trocada depois fica em branco, e o passo do envio di-lo. O PDF
     que se abre daqui não passa por ser o que se enviou quando já não é. */
  const noEnvio = rascunho.enviadoParaAssinaturaEm ? (rascunho.assinaturasNoEnvio ?? []) : null;
  const gerarOPdf = async () => pdfDoContrato({
    ...pdf,
    dados: dadosDoDocumentoDoRascunho(
      linha,
      gestao.entidadeGestora,
      await assinaturasParaOContrato(
        linha.proprietarios.map((p) => p.id),
        noEnvio ? new Map(noEnvio.map((a) => [a.proprietarioId, a.guardadaEm])) : undefined,
      ),
      empresaDoRascunho,
    ),
  });

  /* --- As ações ---------------------------------------------------------------- */

  /* Gerar fixa a data do contrato e fica na ficha: o passo passa a feito, com
     "Ver o documento", e o do envio diz o que falta, se faltar alguma coisa.
     Já não abre o documento sozinho — abri-lo é um separador novo, e quem
     gera nem sempre o quer rever logo. */
  async function gerar() {
    const r = await gerarContrato(rascunhoId);
    if (!r.ok) {
      setFeito(r.razao);
      return;
    }
    const quando = r.rascunho.geradoEm ? ` a ${dia(r.rascunho.geradoEm.slice(0, 10))}` : "";
    setFeito(`Contrato gerado${quando}. Reveja-o em "Ver o documento" antes de o enviar para assinatura.`);
  }

  /* Quem assinava pela imagem ao enviar fica fixo com o envio, e com a
     assinatura que era: é o que o email disse e o PDF levou. */
  const assinamPelaImagem = quemAssina(linha, assinaturas).jaAssinam.flatMap((p) => {
    const guardada = assinaturas.porProprietario.get(p.id);
    return guardada ? [{ proprietarioId: p.id, guardadaEm: guardada.guardadaEm }] : [];
  });
  async function enviado() {
    const r = await marcarEnviado(rascunhoId, new Date(), assinamPelaImagem);
    setFeito(r.ok
      ? "Marcado como enviado para assinatura. Falta voltar assinado por todos, para o juntar aqui."
      : r.razao);
  }

  async function tirar() {
    if (!aTirar) return;
    const r = await tirarTitular(rascunhoId, aTirar.token);
    setTirarAberta(false);
    setFeito(r.ok
      ? `${nomeDoConvite(aTirar)} saiu do contrato. A ligação que tinha deixou de abrir.`
      : r.razao);
  }

  async function apagar() {
    const r = await apagarRascunho(rascunhoId);
    if (!r.ok) {
      setAApagar(false);
      setFeito(r.razao);
      return;
    }
    navegar(LISTA, { replace: true });
  }

  const titulares = linha.titulares;
  /* Com uma empresa, quem se indica são os residentes, e o título do que se tira diz isso. */
  const oTitular = rascunho.empresaId ? "residente" : "titular";
  const subtitulo = `${titulares.length > 0
    ? nomesDosTitulares(titulares)
    : rascunho.empresaId ? "Residentes por indicar" : "Titulares por indicar"} · ${periodoPorExtenso(rascunho)}`;

  return (
    <>
      <div className="ficha-do-contrato__topo">
        {voltar}
        <Pagina titulo={ondeFica(linha)} subtitulo={subtitulo} />
      </div>

      <div className="ficha-do-contrato ficha-do-rascunho">
        <div className="ficha-do-contrato__coluna">
          <Cartao classe="ficha-do-rascunho__contrato">
            <OContrato linha={linha} hoje={gestao.hoje} gerarOPdf={gerarOPdf} nome={pdf.nome} />
          </Cartao>
          <Cartao classe="ficha-do-rascunho__condicoes">
            <Condicoes linha={linha} diaDeVencimento={gestao.diaDeVencimento} aoMudar={() => setAMudar(true)} />
          </Cartao>
        </div>

        <div className="ficha-do-contrato__coluna">
          <Cartao classe="ficha-do-rascunho__percurso">
            <Seccao nivel={2} titulo="Percurso">
              {/* Viva desde o princípio, para cada frase se ouvir quando muda. */}
              <div role="status" className="percurso__feito">
                {feito && (
                  <p className="percurso__frase">
                    <Icone nome="info" tamanho={16} />
                    <span>{feito}</span>
                  </p>
                )}
              </div>
              {linha.sobreposicoes.length > 0 && (
                <Nota tom="alerta">
                  {sobreposicaoDasDatas(
                    linha.sobreposicoes, linha.unidade, rascunho.inicio, rascunho.fim, gestao.livreDesde(linha.unidade.id),
                  )?.frase} Assim não se pode marcar como assinado: mude as datas nas condições.
                </Nota>
              )}
              {/* Diz-se assim que o convite fica preenchido, e não só ao
                  assinar: antes de gerar e de enviar, corrigir é só um
                  convite novo. */}
              {linha.emailsDeOutraPessoa.map((frase) => (
                <Nota key={frase} tom="alerta">{frase} {SAIDA_DO_EMAIL_DE_OUTRA_PESSOA}</Nota>
              ))}
              <ol className="percurso">
                <PassoDosDados
                  linha={linha}
                  hoje={gestao.hoje}
                  aoAcrescentar={() => setAAcrescentar(true)}
                  aoTirar={(c) => { setATirar(c); setTirarAberta(true); }}
                  aoDizer={setFeito}
                  denominacao={nomeDaGestora(gestao.entidadeGestora)}
                  empresa={empresaPorId(empresas, rascunho.empresaId)}
                />
                <PassoDoDocumento linha={linha} aoGerar={gerar} gerarOPdf={gerarOPdf} nome={pdf.nome} />
                <PassoDoEnvio
                  linha={linha}
                  assinaturas={assinaturas}
                  faltas={faltas}
                  denominacao={nomeDaGestora(gestao.entidadeGestora)}
                  gerarOPdf={gerarOPdf}
                  nome={pdf.nome}
                  aoMarcarEnviado={enviado}
                  empresa={empresaDoRascunho}
                />
                <PassoDaAssinatura linha={linha} hoje={gestao.hoje} aoAssinar={() => setAAssinar(true)} />
              </ol>
            </Seccao>
          </Cartao>
          <Cartao classe="ficha-do-rascunho__senhorio">
            <Senhorio linha={linha} assinaturas={assinaturas} />
          </Cartao>
        </div>
      </div>

      {/* O que não tem volta fica no fim, longe do que se carrega todos os
          dias, e pede confirmação. */}
      <div className="ficha-do-rascunho__fim">
        <button type="button" className="o-btn o-btn--danger-quiet" onClick={() => setAApagar(true)}>
          <Icone nome="trash" tamanho={20} />
          Apagar contrato em preparação
        </button>
      </div>

      <FolhaDasCondicoes
        aberta={aMudar}
        aoFechar={() => setAMudar(false)}
        linha={linha}
        gestao={gestao}
        aoMudar={(frase) => { setAMudar(false); setFeito(frase); }}
      />
      <FolhaDoTitular
        aberta={aAcrescentar}
        aoFechar={() => setAAcrescentar(false)}
        linha={linha}
        comEmpresa={Boolean(rascunho.empresaId)}
        aoAcrescentar={(frase) => { setAAcrescentar(false); setFeito(frase); }}
      />
      <FolhaDoAssinado
        aberta={aAssinar}
        aoFechar={() => setAAssinar(false)}
        linha={linha}
        empresa={empresaDoRascunho}
        aoAssinar={(contratoId) => navegar(fichaDoContrato(contratoId), { replace: true })}
      />
      <Confirmacao
        aberta={tirarAberta}
        aoFechar={() => setTirarAberta(false)}
        titulo={aTirar ? `Tirar ${nomeDoConvite(aTirar)}?` : `Tirar o ${oTitular}?`}
        botao="Tirar do contrato"
        aoConfirmar={tirar}
      >
        A ligação deste {oTitular} deixa de abrir, e o que já tiver preenchido perde-se.
        {rascunho.geradoEm && " O documento gerado deixa de valer e tem de se gerar outra vez."}
      </Confirmacao>
      <Confirmacao
        aberta={aApagar}
        aoFechar={() => setAApagar(false)}
        titulo="Apagar este contrato em preparação?"
        botao="Apagar"
        aoConfirmar={apagar}
      >
        As ligações dos convites deixam de abrir, e o que os titulares já preencheram perde-se. Não se desfaz.
      </Confirmacao>
    </>
  );
}

/* --- As peças da página ------------------------------------------------------- */

/** Uma superfície da ficha: o cartão de vidro, sem elevação — é secção e não
 *  item de uma lista. A classe dá a ordem dos cartões numa coluna só
 *  (`contratacao.css`). */
function Cartao({ classe, children }: { classe: string; children: ReactNode }) {
  return (
    <div className={`o-card ${classe}`}>
      <div className="o-card__body">{children}</div>
    </div>
  );
}

/** Em que ponto está o contrato: a etiqueta da lista com a fase por baixo, as
 *  datas e a duração, e o documento em PDF — que se pode ver a qualquer
 *  momento, com o que já houver. Antes de gerado é uma pré-visualização: o
 *  que falta, a data incluída, vem assinalado no sítio dele. */
function OContrato({ linha, hoje, gerarOPdf, nome }: {
  linha: LinhaDeRascunho;
  hoje: string;
  gerarOPdf: () => Promise<Blob>;
  /** O nome do ficheiro do contrato (`nomeDoFicheiroDoContrato`). */
  nome: string;
}) {
  const { rascunho } = linha;
  const estado = estadoDoContrato(linha);
  const linhas: Linha[] = [
    {
      rotulo: "Estado",
      valor: (
        <span className="residente__valor">
          <span className={estado.classe}>{estado.nome}</span>
          <span className="o-caption legenda-de-valor">{legendaDaFase(linha)}</span>
        </span>
      ),
    },
    { rotulo: "Início", valor: dia(rascunho.inicio) },
    { rotulo: "Fim", valor: dia(rascunho.fim) },
    { rotulo: "Duração", valor: textoDosMeses(rascunho.duracaoMeses) },
    /* Um contrato com empresa abaixo de um ano diz porquê (art. 1095.º, n.º 3,
       do CC): é a frase que o contrato escreve. */
    ...(rascunho.motivoDoPrazo ? [{ rotulo: "Motivo do prazo", valor: rascunho.motivoDoPrazo }] : []),
    { rotulo: "Preparado a", valor: diaCurto(rascunho.criadoEm.slice(0, 10), hoje) },
  ];
  return (
    <Seccao nivel={2} titulo="O contrato" linhas={linhas}>
      <BotaoDoPdf
        className="residente__atalho"
        gerar={gerarOPdf}
        nome={nome}
        rotulo={rascunho.geradoEm ? "Ver o documento" : "Pré-visualizar o documento"}
        depois={<Icone nome="chevronRight" tamanho={16} />}
      />
    </Seccao>
  );
}

/** Se a escolha da cópia do certificado energético no Anexo II vale para este
 *  rascunho: numa casa inteira, e só quando o contrato se escreve com o modelo
 *  da Hooses, que é o que tem essa alínea (caderno
 *  `docs/cadernos/2026-10-11-modelos-e-importar-contrato.md`, "O que muda a 12
 *  de outubro"). Com os modelos que o rascunho fixou ao gerar-se, quando já se
 *  gerou — é com eles que o documento se escreve —, e com os de hoje quando
 *  não. Num modelo próprio a escolha guarda-se na mesma, sem se mostrar: se a
 *  organização voltar ao da Hooses, ela volta. Com uma empresa, o lugar é o da
 *  empresa, seja quantos forem os residentes. */
const comACopiaDoCertificado = (linha: LinhaDeRascunho) => linha.unidade.tipo === "casa"
  && contratoComModeloDaHooses(
    "casa", linha.rascunho.convites.length, linha.rascunho.modelos, Boolean(linha.rascunho.empresaId),
  );

/** O que se vai assinar: a caução, o dia de pagamento e a conta do senhorio,
 *  para onde a renda vai, e a mensalidade desdobrada — as peças da ficha do
 *  contrato —, e numa casa inteira se a cópia do certificado energético vai no
 *  Anexo II, que é escolha deste contrato, quando o modelo a tem. "Mudar
 *  condições" abre os mesmos campos do "Novo contrato". */
function Condicoes({ linha, diaDeVencimento, aoMudar }: {
  linha: LinhaDeRascunho;
  diaDeVencimento: number;
  aoMudar: () => void;
}) {
  const { rascunho, casa } = linha;
  const comEmpresa = Boolean(rascunho.empresaId);
  const titulares = rascunho.convites.length;
  return (
    <>
      <Seccao
        nivel={2}
        titulo="Condições"
        linhas={[
          { rotulo: "Caução", valor: euros(rascunho.caucao) },
          ...(contratoEscreveOImpostoDoSelo(linha.unidade.tipo, titulares, rascunho.modelos, rascunho.geradoEm, comEmpresa)
            ? [{
              rotulo: "Imposto do selo",
              valor: textoDoImpostoDoSelo(linha.rubricas, linha.unidade.tipo, titulares, comEmpresa),
            }]
            : []),
          { rotulo: "Dia de pagamento", valor: textoDoDiaDePagamento(diaDeVencimento) },
          { rotulo: "Conta da renda", valor: casa.contaDaRenda.iban },
          { rotulo: "Titular da conta", valor: casa.contaDaRenda.titular },
          ...(comACopiaDoCertificado(linha)
            ? [{ rotulo: "Cópia do certificado", valor: textoDaCopiaDoCertificado(rascunho.anexarCertificadoEnergetico) }]
            : []),
        ]}
      />
      <Mensalidade
        titulo="Mensalidade"
        rubricas={linha.rubricas}
        total={linha.mensalidade}
      />
      <button type="button" className="o-btn o-btn--secondary o-btn--sm ficha-do-rascunho__mudar" onClick={aoMudar}>
        <Icone nome="edit" tamanho={16} />
        Mudar condições
      </button>
    </>
  );
}

/** Quem assina do lado do Senhorio, e como, cada grupo pela ordem da casa:
 *    `jaAssinam`      os proprietários que já assinam no documento, pela
 *                     assinatura guardada neste browser — e, depois de
 *                     enviado, os que assinavam no envio
 *                     (`assinaturasNoEnvio`): o que se enviou não muda com uma
 *                     assinatura guardada, retirada ou trocada depois;
 *    `porAssinar`     os que o assinam quando o receberem;
 *    `comConjuge`     numa casa inteira, os que têm cônjuge que consente. Os
 *                     modelos de casa inteira dão ao cônjuge uma linha de
 *                     assinatura (`{{#COM_CONJUGE}}`), que se assina à mão — a
 *                     imagem é só do proprietário —, e o cônjuge não tem email
 *                     na app. Os modelos de quarto não o preveem;
 *    `paraOEmail`     os proprietários a quem o envio escreve: os que assinam
 *                     quando o receberem e, mesmo com a assinatura guardada,
 *                     os que têm cônjuge por assinar, porque é por eles que o
 *                     pedido chega ao cônjuge (CC, art. 1682.º-A: sem a
 *                     assinatura dele, o consentimento não está dado);
 *    `soPeloConjuge`  os de `paraOEmail` que já assinam pela imagem, e só
 *                     recebem o email pelo cônjuge. */
function quemAssina(linha: LinhaDeRascunho, assinaturas: EstadoDasAssinaturas) {
  const { rascunho } = linha;
  const noEnvio = rascunho.enviadoParaAssinaturaEm
    ? new Set((rascunho.assinaturasNoEnvio ?? []).map((a) => a.proprietarioId))
    : null;
  const pelaImagem = (p: Proprietario) => (noEnvio ? noEnvio.has(p.id) : assinaturas.porProprietario.has(p.id));
  const jaAssinam = linha.proprietarios.filter(pelaImagem);
  const porAssinar = linha.proprietarios.filter((p) => !pelaImagem(p));
  const comConjuge = linha.unidade.tipo === "casa" ? linha.proprietarios.filter((p) => p.conjuge) : [];
  const soPeloConjuge = comConjuge.filter(pelaImagem);
  const paraOEmail = linha.proprietarios.filter((p) => !pelaImagem(p) || soPeloConjuge.includes(p));
  return { jaAssinam, porAssinar, comConjuge, paraOEmail, soPeloConjuge };
}

/** Os nomes dos cônjuges que consentem destes proprietários, numa frase. */
const nomesDosConjuges = (ps: readonly Proprietario[]) =>
  nomesDosTitulares(ps.flatMap((p) => (p.conjuge ? [{ nome: p.conjuge.nome }] : [])));

/** Depois de enviado, os proprietários cuja assinatura neste browser já não é
 *  a que ia no envio — retirada, ou trocada por outra —: o PDF que se abre
 *  desta ficha já não a leva, e não é o que se enviou. Vazio antes do envio, e
 *  enquanto as assinaturas não se leram. */
function mudaramDepoisDoEnvio(linha: LinhaDeRascunho, assinaturas: EstadoDasAssinaturas): Proprietario[] {
  const { rascunho } = linha;
  if (!rascunho.enviadoParaAssinaturaEm || !assinaturas.carregadas) return [];
  const mudadas = new Set((rascunho.assinaturasNoEnvio ?? [])
    .filter((a) => assinaturas.porProprietario.get(a.proprietarioId)?.guardadaEm !== a.guardadaEm)
    .map((a) => a.proprietarioId));
  return linha.proprietarios.filter((p) => mudadas.has(p.id));
}

/** "assina" ou "assinam", pelo número de quem. */
const assina = (quem: readonly unknown[]) => (quem.length > 1 ? "assinam" : "assina");

/** Os proprietários, pela ordem da casa: são o Senhorio do contrato, e
 *  assinam-no também. O "Enviar para assinatura" escreve-lhes — menos aos que
 *  guardaram a assinatura, que já vai no documento, e o cartão diz quem são
 *  (caderno da casa configurável, secção 3-A). */
function Senhorio({ linha, assinaturas }: { linha: LinhaDeRascunho; assinaturas: EstadoDasAssinaturas }) {
  const { jaAssinam, porAssinar, comConjuge } = quemAssina(linha, assinaturas);
  const mudaram = mudaramDepoisDoEnvio(linha, assinaturas);
  const enviado = Boolean(linha.rascunho.enviadoParaAssinaturaEm);
  const varios = linha.proprietarios.length > 1;
  /* O cônjuge que consente assina à mão, mesmo quando o proprietário já assina
     pela imagem: dizê-lo aqui é o que impede o cartão de dar o senhorio por
     todo assinado. */
  const doConjuge = comConjuge.length === 0
    ? ""
    : ` ${nomesDosConjuges(comConjuge)} ${assina(comConjuge)} à mão, na linha do consentimento, como ${
      comConjuge.length > 1 ? "cônjuges" : "cônjuge"} do Senhorio.`;
  /* A linha "Assinatura" de cada um: antes do envio, a que está guardada;
     depois, a que foi no documento enviado, e se ainda é a mesma. */
  const assinatura = (p: Proprietario) => {
    if (!enviado) return assinaturas.porProprietario.has(p.id) ? "Guardada, vai no documento" : "Por recolher";
    if (!jaAssinam.includes(p)) return "Por recolher";
    return mudaram.includes(p) ? "Foi no documento enviado, e mudou depois" : "Foi no documento enviado";
  };
  return (
    <Seccao nivel={2} titulo="Senhorio">
      <p className="o-caption">
        {jaAssinam.length === 0
          ? (varios ? "Os proprietários assinam todos, como Senhorio." : "O proprietário assina como Senhorio.")
          : porAssinar.length === 0
            ? (varios
              ? "Os proprietários assinam todos, como Senhorio, e já assinam no documento, com as assinaturas "
                + "guardadas."
              : "O proprietário assina como Senhorio, e já assina no documento, com a assinatura guardada.")
            : `Os proprietários assinam todos, como Senhorio. ${nomesDosTitulares(jaAssinam)} já ${
              assina(jaAssinam)} no documento, com a assinatura guardada; ${
              nomesDosTitulares(porAssinar)} ${assina(porAssinar)} quando o receber${porAssinar.length > 1 ? "em" : ""}.`}
        {doConjuge}
      </p>
      {linha.proprietarios.map((p) => (
        <Contactos
          key={p.id}
          pessoa={p}
          mais={jaAssinam.length > 0 ? [{ rotulo: "Assinatura", valor: assinatura(p) }] : []}
        />
      ))}
      {assinaturas.erro && <Nota tom="aviso">{assinaturas.erro}</Nota>}
    </Seccao>
  );
}

/* --- O percurso ----------------------------------------------------------------
   Quatro passos, pela ordem em que acontecem. Cada um diz o que já se fez ou o
   que falta, e só o de agora traz as ações que o fazem andar: um passo por vir
   com os botões à mostra convidava a carregar fora de ordem. */

type EstadoDoPasso = "feito" | "atual" | "porVir";

function Passo({ numero, titulo, estado, children }: {
  numero: number;
  titulo: string;
  estado: EstadoDoPasso;
  children: ReactNode;
}) {
  return (
    <li className={`percurso__passo is-${estado === "porVir" ? "por-vir" : estado}`}>
      <span className="percurso__bola" aria-hidden="true">
        {estado === "feito" ? <Icone nome="check" tamanho={16} /> : numero}
      </span>
      <div className="percurso__corpo">
        <h3 className="percurso__titulo">
          {titulo}
          <span className="o-sr-only">
            {estado === "feito" ? " (feito)" : estado === "atual" ? " (agora)" : " (a seguir)"}
          </span>
        </h3>
        {children}
      </div>
    </li>
  );
}

/** Em que passo está cada fase. */
const ORDEM_DAS_FASES = {
  emPreparacao: 1, aEsperaDosDados: 1, prontoAGerar: 2, prontoAEnviar: 3, aEsperaDeAssinaturas: 4, assinado: 5,
} as const;

function estadoDoPasso(numero: number, linha: LinhaDeRascunho): EstadoDoPasso {
  const agora = ORDEM_DAS_FASES[linha.fase];
  return numero < agora ? "feito" : numero === agora ? "atual" : "porVir";
}

/** O primeiro passo: os dados de cada titular, pela ligação do convite dele.
 *
 *  Cada titular com o estado do convite e as três maneiras de lhe mandar a
 *  ligação: copiada, para a colar onde se fala com a pessoa; numa mensagem do
 *  WhatsApp já escrita; ou num email já escrito (`ConvitesDosTitulares`, a mesma
 *  peça do último ecrã do "Novo contrato"). Quem já preencheu não precisa de
 *  mais nada. Acrescenta-se até dois (numa casa inteira arrendada a uma
 *  empresa, até oito residentes), e tira-se quem já não vai assinar. */
function PassoDosDados({ linha, hoje, aoAcrescentar, aoTirar, aoDizer, denominacao, empresa }: {
  /** A empresa que arrenda, quando é uma empresa: os convites são então dos
   *  residentes que ela indica. */
  empresa?: Empresa;
  linha: LinhaDeRascunho;
  hoje: string;
  aoAcrescentar: () => void;
  aoTirar: (convite: Convite) => void;
  aoDizer: (frase: string) => void;
  denominacao: string;
}) {
  const { rascunho } = linha;
  const convites = rascunho.convites;
  const estado = estadoDoPasso(1, linha);
  const porPreencher = convites.length - linha.preenchidos;

  return (
    <Passo numero={1} titulo={empresa ? "Os dados da empresa e do residente" : "Os dados dos titulares"} estado={estado}>
      {empresa && (
        <div className="percurso__empresa">
          <p className="percurso__texto">
            <strong>Arrenda: </strong>
            <Link to={fichaDaEmpresa(empresa.id)}>{empresa.firma}</Link>
          </p>
          <LigacaoDaEmpresa
            empresa={empresa}
            assinatura={denominacao}
            aoDizer={aoDizer}
            para={doQueSeArrenda(linha)}
          />
        </div>
      )}
      {linha.rascunho.empresaId && !empresa && (
        <Nota tom="aviso">A empresa deste contrato já não está entre as da organização.</Nota>
      )}
      <p className="percurso__texto">
        {empresa && convites.length === 0
          ? "Ainda sem residente. Acrescente quem vai morar, indicado pela empresa: recebe uma ligação para dar os seus dados."
          : convites.length === 0
          ? "Ainda sem titulares. Acrescente quem vai assinar: cada um recebe uma ligação para dar os seus dados."
          : porPreencher > 0
            ? `${linha.preenchidos} de ${convites.length} preenchidos. Mande a ligação a quem falta: o estado muda `
              + "sozinho quando a pessoa a abre, e quando confirma os dados."
            : convites.length === 1
              ? (empresa ? "O residente preencheu os dados." : "O titular preencheu os dados.")
              : `Os ${convites.length} ${empresa ? "residentes" : "titulares"} preencheram os dados.`}
      </p>

      <ConvitesDosTitulares linha={linha} denominacao={denominacao} hoje={hoje} aoDizer={aoDizer} aoTirar={aoTirar} />

      {/* Dois, que é o que os modelos preveem; numa casa inteira arrendada a uma
          empresa, até oito residentes (`maximoDeTitulares`). */}
      {convites.length < maximoDeTitulares(linha.unidade.tipo, Boolean(rascunho.empresaId)) && (
        <button type="button" className="o-btn o-btn--secondary percurso__acrescentar" onClick={aoAcrescentar}>
          <Icone nome="userPlus" tamanho={20} />
          {empresa
            ? (convites.length === 0 ? "Acrescentar residente" : "Acrescentar outro residente")
            : convites.length === 0 ? "Acrescentar titular" : "Acrescentar outro titular"}
        </button>
      )}
      {porPreencher > 0 && <NotaDaLigacaoNesteComputador />}
    </Passo>
  );
}

/** O segundo: gerar o documento, quando todos preencheram. Gerar fixa a data
 *  do contrato e fica na ficha; o passo passa a feito, com o documento em PDF
 *  para o rever antes de o enviar. */
function PassoDoDocumento({ linha, aoGerar, gerarOPdf, nome }: {
  linha: LinhaDeRascunho;
  aoGerar: () => Promise<void>;
  gerarOPdf: () => Promise<Blob>;
  nome: string;
}) {
  const { rascunho } = linha;
  const estado = estadoDoPasso(2, linha);
  return (
    <Passo numero={2} titulo="Gerar o contrato" estado={estado}>
      {estado === "feito" && rascunho.geradoEm ? (
        <>
          <p className="percurso__texto">Gerado a {dia(rascunho.geradoEm.slice(0, 10))}, com os modelos de contrato.</p>
          <BotaoDoPdf
            className="residente__atalho"
            gerar={gerarOPdf}
            nome={nome}
            rotulo="Ver o documento"
            depois={<Icone nome="chevronRight" tamanho={16} />}
          />
        </>
      ) : estado === "atual" ? (
        <>
          <p className="percurso__texto">
            Os dados estão todos. Gerar fixa a data do contrato; depois, reveja o documento antes de o enviar.
          </p>
          <BotaoDeGuardar className="o-btn o-btn--primary percurso__principal" aoCarregar={aoGerar}>
            <Icone nome="fileText" tamanho={20} />
            Gerar contrato
          </BotaoDeGuardar>
        </>
      ) : (
        <p className="percurso__texto">
          Gera-se quando todos os {rascunho.empresaId ? "residentes" : "titulares"} tiverem preenchido os dados.
        </p>
      )}
    </Passo>
  );
}

/** O terceiro: enviar para assinatura, a todos os que assinam — os titulares e
 *  os proprietários. O email abre-se já escrito, sem o anexo, que o browser não
 *  pode juntar: o PDF descarrega-se à parte e junta-se à mão. Depois o gestor
 *  marca-o como enviado.
 *
 *  Um proprietário com a assinatura guardada neste browser já assina no PDF, e
 *  o email não lhe escreve: com todos assim, vai só para os titulares, e o
 *  passo diz que o senhorio já assina no documento; com alguns, vai também
 *  para os que faltam (caderno da casa configurável, secção 3-A). **Menos a
 *  quem tem cônjuge que consente, numa casa inteira**: a linha do
 *  consentimento assina-se à mão, o cônjuge não tem email na app, e o
 *  proprietário recebe-o para a recolher — o email e o passo dizem que falta.
 *
 *  Marcado o envio, quem assinava pela imagem fica fixo no rascunho
 *  (`assinaturasNoEnvio`): o registo "a N pessoas", o email reaberto e o PDF
 *  são os do envio, e uma assinatura que mudou depois diz-se.
 *
 *  Com faltas no documento não se envia — as do contrato e as do regulamento
 *  anexo, que vai no mesmo ficheiro —: diz-se quantas e, por baixo, quais,
 *  cada uma por extenso — a lista que vivia por cima da folha, na página do
 *  documento, e que veio para aqui quando o documento passou a ser o PDF. O
 *  documento abre-se daqui na mesma, para as ver no sítio delas.
 *
 *  **Com uma empresa arrendatária** (caderno da empresa arrendatária, decisão
 *  5), é ela que assina o contrato, pelos representantes: o email vai para o
 *  email dela (o contacto para a renda), para os residentes, que assinam a
 *  declaração do regulamento interno no fim do contrato, e para os
 *  proprietários sem assinatura guardada; e as frases dizem "a empresa X,
 *  representada por …" no lugar dos titulares. Sem o email da empresa (ou com a
 *  empresa fora da loja) o contrato não tem a quem ir, e o passo di-lo em vez
 *  de o enviar. */
function PassoDoEnvio({ linha, assinaturas, faltas, denominacao, gerarOPdf, nome, aoMarcarEnviado, empresa }: {
  linha: LinhaDeRascunho;
  /** A empresa que arrenda: `undefined` sem empresa, `null` quando o rascunho a
   *  tem mas ela já não está na loja. */
  empresa?: Empresa | null;
  assinaturas: EstadoDasAssinaturas;
  faltas: readonly Falta[];
  denominacao: string;
  gerarOPdf: () => Promise<Blob>;
  nome: string;
  aoMarcarEnviado: () => Promise<void>;
}) {
  /* O aviso de um PDF que não se descarregou: numa fila de botões a nota não
     cabe ao lado deles, e vai por baixo da fila. */
  const [avisoDoPdf, setAvisoDoPdf] = useState<string | null>(null);
  const { rascunho } = linha;
  const estado = estadoDoPasso(3, linha);
  const { jaAssinam, porAssinar, comConjuge, paraOEmail, soPeloConjuge } = quemAssina(linha, assinaturas);
  const mudaram = mudaramDepoisDoEnvio(linha, assinaturas);
  const comEmpresa = empresa !== undefined;
  /* Com empresa, o contrato vai primeiro para ela, pelo contacto que deu para a
     renda e as comunicações; sem email não vai, e o passo di-lo. */
  const emailDaEmpresa = empresa?.email?.trim() ?? "";
  const semEmailDaEmpresa = comEmpresa && !emailDaEmpresa;
  const pessoas = [
    ...(empresa && emailDaEmpresa ? [{ nome: empresa.contactoNome ?? empresa.firma, email: emailDaEmpresa }] : []),
    ...linha.titulares,
    ...paraOEmail.map((p) => ({ nome: p.nome, email: p.email })),
  ];
  const enderecos = [...new Set(pessoas.map((p) => p.email.trim().toLowerCase()).filter(Boolean))];
  const umTitular = linha.titulares.length === 1;
  const osTitulares = umTitular ? "o titular" : "os titulares";
  /* Quem arrenda, nas frases do email e do passo: os titulares, pelos nomes, ou
     a empresa, com quem a representa na assinatura. Os residentes que a
     empresa indica assinam só a declaração do regulamento, e diz-se à parte. */
  const representada = empresa && empresa.representantes.length > 0
    ? `, representada por ${nomesDosTitulares(empresa.representantes)}`
    : "";
  const aEmpresa = `a empresa ${empresa ? empresa.firma : "arrendatária"}${representada}`;
  const aArrendataria = comEmpresa ? aEmpresa : `${osTitulares}, ${nomesDosTitulares(linha.titulares)}`;
  const daArrendataria = comEmpresa
    ? `d${aEmpresa}`
    : `${umTitular ? "do titular" : "dos titulares"}, ${nomesDosTitulares(linha.titulares)}`;
  const osResidentes = comEmpresa && linha.titulares.length > 0
    ? ` ${umTitular ? "O residente" : "Os residentes"}, ${nomesDosTitulares(linha.titulares)}, ${
      umTitular ? "assina" : "assinam"} a declaração do regulamento interno, no fim do contrato.`
    : "";
  /* A quem se pede que assine e devolva. */
  const pedimosAQuemArrenda = comEmpresa
    ? `à empresa e ${umTitular ? "ao residente" : "a cada residente"} que o assinem e o devolvam`
    : `${umTitular ? "ao titular" : "a cada titular"} que o assine e o devolva`;
  /* Para onde vai, nas frases do passo: "aos titulares", ou "à empresa, aos
     residentes". */
  const aosQueArrendam = comEmpresa ? `à empresa, ${umTitular ? "ao residente" : "aos residentes"}` : "aos titulares";
  const soParaQuemArrenda = comEmpresa ? `a empresa e ${umTitular ? "o residente" : "os residentes"}` : osTitulares;
  const quemArrendaAssina = comEmpresa || !umTitular ? "assinam" : "assina";
  /* A linha do consentimento, na frase do email: o cônjuge assina-a à mão, e
     pede-se a quem é casado com ele que a recolha. */
  const varios = comConjuge.length > 1;
  const recolher = `a ${nomesDosTitulares(comConjuge)} que ${varios ? "recolham" : "recolha"} ${
    varios ? "essas assinaturas" : "essa assinatura"}.`;
  const doConjuge = comConjuge.length === 0
    ? ""
    : ` ${varios ? "Assinam" : "Assina"} também, na linha do consentimento, ${
      varios ? "os cônjuges do Senhorio" : "o cônjuge do Senhorio"}, ${nomesDosConjuges(comConjuge)}: pedimos ${recolher}`;
  /* Quem assina, na frase do email. */
  const assinam = jaAssinam.length === 0
    ? `Assinam ${linha.proprietarios.length > 1 ? "os proprietários" : "o proprietário"}, ${
      nomesDosTitulares(linha.proprietarios)}, e ${aArrendataria}.${osResidentes} `
      + `Pedimos a cada um que o assine e o devolva em resposta a este email.${doConjuge}`
    : porAssinar.length === 0 && comConjuge.length > 0
      ? `O contrato já leva a assinatura ${linha.proprietarios.length > 1 ? "dos proprietários" : "do proprietário"}, ${
        nomesDosTitulares(jaAssinam)}. Faltam a ${daArrendataria}, e a ${
        varios ? "dos cônjuges do Senhorio" : "do cônjuge do Senhorio"}, ${
        nomesDosConjuges(comConjuge)}, na linha do consentimento.${osResidentes} Pedimos ${pedimosAQuemArrenda} `
        + `em resposta a este email, e ${recolher}`
      : porAssinar.length === 0
        ? `O contrato já leva a assinatura ${linha.proprietarios.length > 1 ? "dos proprietários" : "do proprietário"}, ${
          nomesDosTitulares(jaAssinam)}. Falta a ${daArrendataria}`
          + (comEmpresa
            ? `.${osResidentes} Pedimos ${pedimosAQuemArrenda} em resposta a este email.`
            : `: ${umTitular ? "pedimos-lhe" : "pedimos a cada um"} que o assine e o devolva em resposta a este email.`)
        : `O contrato já leva a assinatura de ${nomesDosTitulares(jaAssinam)}. Assinam também ${
          porAssinar.length > 1 ? "os proprietários" : "o proprietário"}, ${nomesDosTitulares(porAssinar)}, e ${
          aArrendataria}.${osResidentes} Pedimos a cada um que o assine e o devolva em resposta `
          + `a este email.${doConjuge}`;
  /* O que o passo diz do senhorio, quando algum já assina no documento. Um
     proprietário que já assina pela imagem mas tem cônjuge que consente
     continua a receber o email, para recolher a assinatura dele, e o passo
     diz porquê: sem isso, "o email vai só para o titular" dava o senhorio por
     assinado com uma linha em branco. */
  const peloConjuge = soPeloConjuge.length === 0
    ? ""
    : ` ${nomesDosTitulares(soPeloConjuge)} ${soPeloConjuge.length > 1 ? "recebem-no" : "recebe-o"} para recolher a `
      + `assinatura ${soPeloConjuge.length > 1 ? "dos cônjuges que consentem" : "do cônjuge que consente"}, ${
        nomesDosConjuges(soPeloConjuge)}, que não tem email na app.`;
  const doSenhorio = jaAssinam.length === 0
    ? null
    : porAssinar.length === 0 && soPeloConjuge.length > 0
      ? `O senhorio já assina no documento, com ${jaAssinam.length > 1 ? "as assinaturas guardadas" : "a assinatura guardada"}`
        + `, mas falta a linha do consentimento: o email vai também para ${
          nomesDosTitulares(soPeloConjuge)}.${peloConjuge}`
      : porAssinar.length === 0
        ? `O senhorio já assina no documento, com ${jaAssinam.length > 1 ? "as assinaturas guardadas" : "a assinatura guardada"}`
          + `: o email vai só para ${soParaQuemArrenda}.`
        : `${nomesDosTitulares(jaAssinam)} já ${assina(jaAssinam)} no documento, com a assinatura guardada; `
          + `o email vai também para ${nomesDosTitulares(paraOEmail)}.${peloConjuge}`;
  /* Com a cópia do certificado no Anexo II, o contrato diz que ela vai: o
     email também, e o gestor junta-a com o PDF, que não a traz. Num modelo
     próprio o contrato não o diz, e o email também não. */
  const comACopia = comACopiaDoCertificado(linha) && Boolean(rascunho.anexarCertificadoEnergetico);

  const email = mailto(
    enderecos,
    `Contrato de arrendamento para assinar · ${linha.unidade.nome}, ${linha.casa.nome}`,
    [
      "Bom dia,",
      "",
      `Segue em anexo, em PDF, o contrato de arrendamento ${doQueSeArrenda(linha)}, de ${
        dataNoContrato(rascunho.inicio)} a ${dataNoContrato(rascunho.fim)}, para assinar.`
        + (comACopia ? " Segue também a cópia do certificado energético, que integra o Anexo II." : ""),
      "",
      assinam,
      "",
      "Obrigado,",
      denominacao,
    ].join("\n"),
  );
  const descarregar = (
    <BotaoDoPdf
      descarregar
      className="o-btn o-btn--secondary"
      gerar={gerarOPdf}
      nome={nome}
      rotulo="Descarregar PDF"
      antes={<Icone nome="download" tamanho={20} />}
      aoFalhar={setAvisoDoPdf}
    />
  );

  if (estado === "porVir") {
    return (
      <Passo numero={3} titulo="Enviar para assinatura" estado={estado}>
        <p className="percurso__texto">
          {jaAssinam.length === 0
            ? `Depois de gerado, vai por email ${aosQueArrendam} e aos proprietários, que assinam fora da app.`
            : porAssinar.length === 0 && soPeloConjuge.length > 0
              ? `Depois de gerado, vai por email ${aosQueArrendam} e a ${nomesDosTitulares(soPeloConjuge)}, para recolher a `
                + `assinatura ${soPeloConjuge.length > 1 ? "dos cônjuges que consentem" : "do cônjuge que consente"}: o `
                + "senhorio já assina no documento, com a assinatura guardada."
              : porAssinar.length === 0
                ? `Depois de gerado, vai por email só para ${soParaQuemArrenda}, que ${quemArrendaAssina} fora `
                  + "da app: o senhorio já assina no documento, com a assinatura guardada."
                : `Depois de gerado, vai por email ${aosQueArrendam} e a ${nomesDosTitulares(paraOEmail)}, que assinam fora `
                  + `da app: ${nomesDosTitulares(jaAssinam)} já ${assina(jaAssinam)} no documento.`}
        </p>
        {comEmpresa && (
          <p className="percurso__texto">
            A empresa assina o contrato pelos seus representantes; {umTitular ? "o residente assina" : "os residentes assinam"}{" "}
            a declaração do regulamento interno, no fim dele.
          </p>
        )}
      </Passo>
    );
  }

  if (estado === "feito" && rascunho.enviadoParaAssinaturaEm) {
    return (
      <Passo numero={3} titulo="Enviar para assinatura" estado={estado}>
        <p className="percurso__texto">
          Marcado como enviado a {dia(rascunho.enviadoParaAssinaturaEm.slice(0, 10))}, a {
            contagem(enderecos.length, "pessoa", "pessoas")}.
        </p>
        {/* O registo do envio é o de quem assinava nesse dia, e não muda; o
            que mudou depois diz-se, para o PDF que se abre daqui não passar
            pelo que se enviou. */}
        {mudaram.length > 0 && (
          <Nota tom="aviso">
            {mudaram.length > 1 ? "As assinaturas de " : "A assinatura de "}{nomesDosTitulares(mudaram)}{" "}
            {mudaram.length > 1 ? "mudaram" : "mudou"} depois do envio: o PDF que se abre desta ficha já
            não {mudaram.length > 1 ? "as leva" : "a leva"}, e não é igual ao que se enviou.
          </Nota>
        )}
        <div className="percurso__accoes">
          <a className="o-btn o-btn--ghost o-btn--sm" href={email}>
            <Icone nome="mail" tamanho={16} />
            Abrir o email outra vez
          </a>
        </div>
      </Passo>
    );
  }

  return (
    <Passo numero={3} titulo="Enviar para assinatura" estado={estado}>
      {faltas.length > 0 ? (
        <>
          <Nota tom="aviso">
            O documento tem {contagem(faltas.length, "dado por preencher", "dados por preencher")}, e assim não segue
            para assinatura.
          </Nota>
          {/* A nota de cima já diz o que as faltas travam: a da lista ficava a
              repeti-la logo por baixo. */}
          <FaltasDoDocumento faltas={faltas} nota={null} nivel={4} />
          <BotaoDoPdf
            className="residente__atalho"
            gerar={gerarOPdf}
            nome={nome}
            rotulo="Ver o documento"
            depois={<Icone nome="chevronRight" tamanho={16} />}
          />
        </>
      ) : semEmailDaEmpresa ? (
        /* O documento pode não ter falta nenhuma (um modelo próprio que não
           escreve o email da empresa), e mesmo assim o envio não tem a quem ir:
           é a empresa que assina. */
        <Nota tom="aviso">
          {empresa ? (
            <>
              Falta o email de <Link to={fichaDaEmpresa(empresa.id)}>{empresa.firma}</Link>: é por ele que o
              contrato chega à empresa para o assinar, e sem ele não segue para assinatura. Escreva-o na ficha da
              empresa, ou peça-o pela ligação dos dados dela.
            </>
          ) : (
            "A empresa deste contrato já não está entre as da organização, e o contrato não tem a quem ir para "
              + "assinatura."
          )}
        </Nota>
      ) : (
        <>
          {doSenhorio && <p className="percurso__texto">{doSenhorio}</p>}
          <p className="percurso__texto">
            O email abre-se no seu programa de correio, já escrito para {enderecos.length === 1
              ? "a pessoa que assina"
              : `as ${enderecos.length} pessoas que assinam`}, mas sem o anexo: descarregue o PDF e junte-o
            {comACopia ? ", com a cópia do certificado energético," : ""} antes de enviar. Depois, marque-o como
            enviado.
          </p>
          <div className="percurso__accoes">
            <a className="o-btn o-btn--primary" href={email}>
              <Icone nome="mail" tamanho={20} />
              Enviar para assinatura
            </a>
            {descarregar}
          </div>
          {avisoDoPdf && <Nota tom="aviso">{avisoDoPdf}</Nota>}
          <BotaoDeGuardar className="o-btn o-btn--secondary percurso__marcar" aoCarregar={aoMarcarEnviado}>
            <Icone nome="check" tamanho={20} />
            Marcar como enviado
          </BotaoDeGuardar>
        </>
      )}
    </Passo>
  );
}

/** O quarto: o contrato voltou assinado por todos. Junta-se o ficheiro, e o
 *  rascunho passa a contrato — com a unidade reservada, ou ocupada se já
 *  começou.
 *
 *  Com um contrato da mesma unidade nas mesmas datas, ou com um titular que
 *  confirmou o email de outra pessoa, a loja recusa-o, e por isso o botão não
 *  aparece: a nota do percurso diz porquê e o que fazer. */
function PassoDaAssinatura({ linha, hoje, aoAssinar }: {
  linha: LinhaDeRascunho;
  hoje: string;
  aoAssinar: () => void;
}) {
  const estado = estadoDoPasso(4, linha);
  const ficaComo = linha.rascunho.inicio > hoje ? "reservada até começar" : "ocupada, que já começou";
  return (
    <Passo numero={4} titulo="Juntar o contrato assinado" estado={estado}>
      {estado === "atual" && linha.sobreposicoes.length > 0 ? (
        <p className="percurso__texto">
          Com outro contrato nas mesmas datas, este não se pode marcar como assinado. Mude as datas nas condições.
        </p>
      ) : estado === "atual" && linha.emailsDeOutraPessoa.length > 0 ? (
        <p className="percurso__texto">
          Com o email de outra pessoa num dos titulares, este não se pode marcar como assinado. A nota por cima
          diz qual, e o que fazer.
        </p>
      ) : estado === "atual" ? (
        <>
          <p className="percurso__texto">
            Quando voltar assinado por todos, junte o ficheiro. A partir daí é um contrato como os outros, e a
            unidade fica {ficaComo}.
          </p>
          <button type="button" className="o-btn o-btn--primary percurso__principal" onClick={aoAssinar}>
            <Icone nome="contract" tamanho={20} />
            Marcar como assinado
          </button>
        </>
      ) : (
        <p className="percurso__texto">
          Quando voltar assinado, junta-se aqui e passa a contrato. Até lá, a unidade não fica reservada.
        </p>
      )}
    </Passo>
  );
}

/* --- Os pop-ups ---------------------------------------------------------------- */

/** "Mudar condições": os campos do "Novo contrato", com as do rascunho.
 *
 *  Mudar alguma coisa apaga o documento gerado e o envio — o que se enviou já
 *  não é o que se vai assinar —, e diz-se antes de guardar. Os convites ficam
 *  como estão: quem já preencheu vê as condições novas no contrato que assina. */
function FolhaDasCondicoes({ aberta, aoFechar, linha, gestao, aoMudar }: {
  aberta: boolean;
  aoFechar: () => void;
  linha: LinhaDeRascunho;
  gestao: VistaDaGestao;
  aoMudar: (frase: string) => void;
}) {
  const { rascunho, unidade } = linha;
  /* Com uma empresa arrendatária, o contrato pode durar menos de um ano, com o
     motivo escrito (art. 1095.º, n.º 3, do CC), e o lugar do modelo é o dela. */
  const empresa = Boolean(rascunho.empresaId);
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [escritas, setEscritas] = useState<CondicoesEscritas>(() => condicoesEscritas(rascunho));
  const [caucaoMexida, setCaucaoMexida] = useState(true);
  const [tentou, setTentou] = useState(false);
  const [razao, setRazao] = useState<string | null>(null);

  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setEscritas(condicoesEscritas(rascunho));
      /* A caução acompanha as rubricas só se ainda era a proposta. */
      setCaucaoMexida(rascunho.caucao !== caucaoSugerida(unidade.tipo, rascunho.rubricas));
      setTentou(false);
      setRazao(null);
    }
  }

  const leitura = lerCondicoes(escritas, { empresa });
  const lidas = leitura.lidas;
  /* Contra os contratos que há, como ao preparar. */
  const sobre = lidas
    ? sobreposicaoDasDatas(
      gestao.contratos.map((l) => l.contrato), unidade, lidas.inicio, lidas.fim, gestao.livreDesde(unidade.id),
    )
    : undefined;

  function mudar(campo: CampoDasCondicoes, valor: string) {
    const novas = { ...escritas, [campo]: valor };
    if (campo === "caucao") setCaucaoMexida(true);
    else if (!caucaoMexida) {
      const rubricas = lerCondicoes(novas, { empresa }).rubricas;
      if (rubricas) novas.caucao = eurosParaEscrever(caucaoSugerida(unidade.tipo, rubricas));
    }
    setEscritas(novas);
  }

  async function guardar() {
    if (!lidas || sobre) {
      setTentou(true);
      return;
    }
    /* A cópia do certificado conta como as outras condições: mudá-la muda o
       documento, e o que se gerou deixa de valer. Num quarto não há escolha. */
    const r = await mudarCondicoes(rascunho.id, {
      inicio: lidas.inicio, duracaoMeses: lidas.duracaoMeses, rubricas: lidas.rubricas, caucao: lidas.caucao,
      anexarCertificadoEnergetico: unidade.tipo === "casa" && lidas.anexarCertificadoEnergetico,
      /* Só com empresa e abaixo de um ano; noutro caso a loja tira-o. */
      motivoDoPrazo: lidas.motivoDoPrazo,
    });
    if (!r.ok) {
      setRazao(r.razao);
      return;
    }
    /* A loja é que sabe se mudou: o rascunho que devolve é sempre outro
       objeto. */
    aoMudar(!r.mudou
      ? "As condições ficaram como estavam."
      : rascunho.enviadoParaAssinaturaEm
        ? "Condições mudadas. O documento tem de se gerar outra vez, e de se enviar de novo."
        : rascunho.geradoEm
          ? "Condições mudadas. O documento tem de se gerar outra vez."
          : "Condições mudadas.");
  }

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Mudar condições"
      subtitulo={ondeFica(linha)}
      rodape={
        <>
          <button type="button" className="o-btn marcar__voltar" onClick={aoFechar}>Cancelar</button>
          <BotaoDeGuardar className="o-btn o-btn--primary" aoCarregar={guardar}>Guardar</BotaoDeGuardar>
        </>
      }
    >
      <div className="o-stack">
        {rascunho.geradoEm && (
          <Nota tom="aviso">
            {rascunho.enviadoParaAssinaturaEm
              ? "O contrato já foi gerado e enviado. Mudar as condições apaga os dois: tem de se gerar e enviar outra vez."
              : "O contrato já foi gerado. Mudar as condições apaga-o: tem de se gerar outra vez."}
          </Nota>
        )}
        {/* Com os titulares do rascunho, que escolhem o modelo. Sem os modelos
            fixados: mudar as condições larga-os, e o documento volta a
            escrever-se com os de hoje. */}
        <CamposDasCondicoes
          escritas={escritas}
          aoMudar={mudar}
          aoEscolherACopia={(anexar) => setEscritas({ ...escritas, anexarCertificadoEnergetico: anexar })}
          tipo={unidade.tipo}
          titulares={rascunho.convites.length}
          empresa={empresa}
          mostrarErros={tentou}
          sobreAsDatas={sobre && (
            <div className="condicoes__choque">
              <Nota tom="alerta">{sobre.frase}</Nota>
              <button type="button" className="o-btn o-btn--secondary o-btn--sm" onClick={() => mudar("inicio", sobre.livreDesde)}>
                Começar a {dia(sobre.livreDesde)}
              </button>
            </div>
          )}
        />
        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
    </Folha>
  );
}

/** "Acrescentar titular": o nome e o email, como no "Novo contrato". Nasce o
 *  convite dele, por abrir, e a ficha diz que falta mandar-lhe a ligação. Com
 *  uma empresa arrendatária é um residente que ela indica, e as palavras dizem
 *  isso: quem assina o contrato é a empresa. */
function FolhaDoTitular({ aberta, aoFechar, linha, comEmpresa, aoAcrescentar }: {
  aberta: boolean;
  aoFechar: () => void;
  linha: LinhaDeRascunho;
  comEmpresa: boolean;
  aoAcrescentar: (frase: string) => void;
}) {
  const quem = comEmpresa ? "residente" : "titular";
  const id = useId();
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [titular, setTitular] = useState<TitularEscrito>({ nome: "", email: "" });
  const [deixados, setDeixados] = useState<ReadonlySet<string>>(new Set());
  const [tentou, setTentou] = useState(false);
  const [razao, setRazao] = useState<string | null>(null);

  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setTitular({ nome: "", email: "" });
      setDeixados(new Set());
      setTentou(false);
      setRazao(null);
    }
  }

  /* Uma linha vazia não é erro na leitura dos titulares — é o lugar de quem
     ainda não se sabe. Aqui pede-se um titular, e o vazio é que falta. */
  const leitura = lerTitulares([titular]);
  const vazio = !titular.nome.trim() && !titular.email.trim();
  const erros = vazio
    ? {
      nome: comEmpresa ? "Escreva o nome de quem vai morar." : "Escreva o nome de quem vai assinar.",
      email: "Escreva o email: é para lá que vai a ligação.",
    }
    : leitura.erros[0] ?? {};
  const erroDe = (campo: keyof TitularEscrito) => (tentou || deixados.has(campo) ? erros[campo] : undefined);

  async function acrescentar() {
    if (vazio || leitura.comErros || leitura.titulares.length === 0) {
      setTentou(true);
      return;
    }
    const r = await acrescentarTitular(linha.rascunho.id, leitura.titulares[0]);
    if (!r.ok) {
      setRazao(r.razao);
      return;
    }
    aoAcrescentar(`${r.convite.nome} entrou como ${quem}, com o convite por abrir. Falta mandar-lhe a ligação.`);
  }

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo={`Acrescentar ${quem}`}
      subtitulo={ondeFica(linha)}
      rodape={
        <>
          <button type="button" className="o-btn marcar__voltar" onClick={aoFechar}>Cancelar</button>
          <BotaoDeGuardar className="o-btn o-btn--primary" aoCarregar={acrescentar}>Acrescentar</BotaoDeGuardar>
        </>
      }
    >
      <div className="o-stack">
        <CampoDoTitular
          id={`${id}-nome`}
          rotulo="Nome"
          valor={titular.nome}
          erro={erroDe("nome")}
          aoMudar={(v) => setTitular({ ...titular, nome: v })}
          aoSair={() => setDeixados(new Set(deixados).add("nome"))}
        />
        <CampoDoTitular
          id={`${id}-email`}
          rotulo="Email"
          tipoDoCampo="email"
          valor={titular.email}
          erro={erroDe("email")}
          aoMudar={(v) => setTitular({ ...titular, email: v })}
          aoSair={() => setDeixados(new Set(deixados).add("email"))}
        />
        {linha.rascunho.geradoEm && (
          <Nota tom="aviso">O documento já gerado deixa de valer: tem de se gerar outra vez, com o novo {quem}.</Nota>
        )}
        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
    </Folha>
  );
}

/** "Marcar como assinado": o ficheiro do contrato assinado por todos, num
 *  campo de ficheiro real. Desde 11 de outubro de 2026 a app guarda o próprio
 *  ficheiro, e não só o nome: desde a fase 3 da passagem ao servidor, no
 *  armazenamento de ficheiros, pela chave do rascunho
 *  (`marcarAssinadoComFicheiro`, que marca primeiro e só depois guarda os
 *  bytes). É ele que "Ver contrato" abre, na ficha do contrato.
 *
 *  Não se espera pela escrita do ficheiro: a ficha do contrato abre logo, e é
 *  ela que diz, numa nota, se o ficheiro não ficou guardado.
 *
 *  A loja recusa, com a razão, um contrato que se sobreponha a outro da mesma
 *  unidade: a razão aparece aqui, e o pop-up fica aberto.
 *
 *  Com uma empresa arrendatária, "assinado por todos" diz a firma entre os
 *  proprietários e os residentes: é ela que assina o contrato. */
function FolhaDoAssinado({ aberta, aoFechar, linha, empresa, aoAssinar }: {
  aberta: boolean;
  aoFechar: () => void;
  linha: LinhaDeRascunho;
  /** `undefined` sem empresa; `null` quando o rascunho a tem e ela já não está
   *  na loja, e então não se nomeia. */
  empresa?: Empresa | null;
  aoAssinar: (contratoId: string) => void;
}) {
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [ficheiro, setFicheiro] = useState<File | null>(null);
  const [aArrastar, setAArrastar] = useState(false);
  const [razao, setRazao] = useState<string | null>(null);

  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setFicheiro(null);
      setAArrastar(false);
      setRazao(null);
    }
  }

  function receber(lista: FileList | null) {
    const primeiro = lista?.[0];
    if (!primeiro) return;
    /* O `accept` é só uma dica ao diálogo, e numa largada entra o que calhar:
       um ficheiro que não é um PDF nem uma fotografia da lista não se guarda
       (um SVG abria-se depois com a origem da app). */
    /* Uma escolha recusada tira a anterior: com o alerta à vista, o botão não
       pode ficar a marcar com outro ficheiro. */
    if (!eFicheiroDeContrato(primeiro)) {
      setFicheiro(null);
      setRazao("O contrato assinado tem de ser um PDF, ou uma fotografia em JPEG, PNG, WebP ou HEIC.");
      return;
    }
    /* O que se guarda vai até 25 MB (`lib/documentos.ts`): maior, marcava-se e
       ficava sem o ficheiro. */
    if (primeiro.size > 25 * 1024 * 1024) {
      setFicheiro(null);
      setRazao("O contrato assinado vai até 25 MB. Digitalize-o com menos resolução, ou guarde-o em PDF.");
      return;
    }
    setFicheiro(primeiro);
    setRazao(null);
  }

  function largar(evento: EventoDeArrasto<HTMLLabelElement>) {
    evento.preventDefault();
    setAArrastar(false);
    receber(evento.dataTransfer.files);
  }

  async function assinar() {
    if (!ficheiro) return;
    const r = await marcarAssinadoComFicheiro(linha.rascunho.id, ficheiro);
    if (!r.ok) {
      setRazao(r.razao);
      return;
    }
    aoFechar();
    aoAssinar(r.contrato.id);
  }

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Marcar como assinado"
      subtitulo={ondeFica(linha)}
      rodape={
        <>
          <button type="button" className="o-btn marcar__voltar" onClick={aoFechar}>Cancelar</button>
          <BotaoDeGuardar className="o-btn o-btn--primary" desligado={!ficheiro} aoCarregar={assinar}>
            Marcar como assinado
          </BotaoDeGuardar>
        </>
      }
    >
      <div className="o-stack assinado">
        <p className="o-body">
          O contrato assinado por todos — {nomesDosTitulares([
            ...linha.proprietarios,
            ...(empresa ? [{ nome: empresa.firma }] : []),
            ...linha.titulares,
          ])} —, em PDF
          ou em fotografia.
        </p>
        <div className="o-upload">
          <label
            className={`o-dropzone${aArrastar ? " is-dragover" : ""}`}
            onDragOver={(e) => { e.preventDefault(); setAArrastar(true); }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setAArrastar(false);
            }}
            onDrop={largar}
          >
            <span className="o-dropzone__icon">
              <Icone nome="uploadCloud" tamanho={24} />
            </span>
            <span className="o-dropzone__title">
              {ficheiro ? "Escolher outro ficheiro" : "Largue aqui o contrato assinado ou toque para o escolher"}
            </span>
            <span className="o-dropzone__hint">PDF ou imagem</span>
            <input
              className="o-sr-only"
              type="file"
              accept={ACEITA_DE_CONTRATO}
              onChange={(e) => { receber(e.target.files); e.target.value = ""; }}
            />
          </label>
          {ficheiro && (
            <div className="o-filelist">
              <div className="o-file assinado__ficheiro">
                <span className="o-file__icon">
                  <Icone nome="fileText" tamanho={20} />
                </span>
                <span className="o-file__name o-truncate">{ficheiro.name}</span>
                <button
                  type="button"
                  className="o-btn o-btn--icon o-btn--sm o-btn--ghost o-pressable o-file__action"
                  aria-label={`Tirar ${ficheiro.name}`}
                  onClick={() => setFicheiro(null)}
                >
                  <Icone nome="trash" tamanho={16} />
                </button>
              </div>
            </div>
          )}
        </div>
        <Nota>
          O ficheiro fica guardado no servidor, e é ele que abre em "Ver contrato". Guarde também o original com os
          papéis da casa.
        </Nota>
        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
    </Folha>
  );
}

/** Uma pergunta antes do que não tem volta: o título diz o quê, o texto diz o
 *  que se perde, e o botão vermelho diz o verbo. Cancelar é o Voltar em
 *  madeira de todas as folhas. */
function Confirmacao({ aberta, aoFechar, titulo, botao, aoConfirmar, children }: {
  aberta: boolean;
  aoFechar: () => void;
  titulo: string;
  botao: string;
  aoConfirmar: () => Promise<void>;
  children: ReactNode;
}) {
  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo={titulo}
      rodape={
        <>
          <button type="button" className="o-btn marcar__voltar" onClick={aoFechar}>Cancelar</button>
          <BotaoDeGuardar className="o-btn o-btn--danger" aoCarregar={aoConfirmar}>{botao}</BotaoDeGuardar>
        </>
      }
    >
      <p className="o-body">{children}</p>
    </Folha>
  );
}
