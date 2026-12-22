import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { Nota } from "./Nota";
import { Desdobramento } from "./Desdobramento";
import { Seletor } from "./Seletor";
import { Icone } from "../lib/Icone";
import { contagem, euros, nomeDoMes } from "../lib/formato";
import { useAssinadoDoDocumento } from "../lib/documentos";
import { abrirPdf, descarregarPdf } from "../contratacao/pdf";
import type { OQueSeAbre } from "../contratacao/pdf";
import { ROTULO_DO_RETIDO_NA_FONTE, valorNoBanco, vencimentoDe } from "../dados/seed";
import type { Documento, Inquilino, Pagamento, Rubricas } from "../dados/seed";
import type { LinhaDeContrato } from "../gestao/dados";
import type { Empresa } from "../empresas/modelo";
import { enderecoDoDocumento, textoDoDocumentoDoContrato } from "../gestao/contratos";
import { POR_PREENCHER } from "../gestao/inquilinos";
import { ESTADOS_DO_PAGAMENTO, diaCurto } from "../gestao/quartos";
import { mostraSe } from "../lib/tiposDeFicheiro";

/** As peças das fichas da gestão: a da unidade, que abre numa folha por cima
 *  dos Quartos e da ficha da casa, e a do inquilino, a do contrato e a da
 *  casa, que são páginas próprias.
 *
 *  Nasceram dentro da `FichaDaUnidade` e saíram de lá quando a ficha de
 *  inquilino as quis, e a do contrato veio depois buscá-las: o mesmo painel de
 *  rótulo e valor, os mesmos contactos que ligam, a mesma conta da
 *  mensalidade, o mesmo aviso de dívida e os mesmos meses. Copiadas, a
 *  primeira mudança a uma das cópias punha as fichas a dizer coisas diferentes
 *  sobre a mesma pessoa e o mesmo contrato.
 *
 *  Os pagamentos por inteiro vivem só na ficha do contrato (`PagamentosPorAno`),
 *  por decisão de 6 de outubro de 2026. A do inquilino mostra só a dívida, e leva
 *  ao contrato; a da unidade, desde 11 de novembro de 2026, nenhum dinheiro de
 *  contrato além da mensalidade acordada de cada um no histórico (caderno
 *  `docs/cadernos/2026-11-11-quartos.md`).
 *
 *  O botão que gera o PDF do contrato (`BotaoDoPdf`) vive aqui pela mesma
 *  razão, e serve também os Documentos do residente: abrir o contrato tem de
 *  se comportar da mesma maneira dos dois lados. O cartão do regulamento da
 *  casa (`CartaoDoRegulamento`) também, que é o primeiro dos documentos da casa
 *  nos dois lados.
 *
 *  Só peças: o que cada ficha mostra, e por que ordem, continua a ser dela.
 *  São todas componentes, mesmo as que eram funções — `contactosDe` passou a
 *  `Contactos` e `comFalta` a `ComFalta` —, porque um ficheiro de componentes
 *  que exporte funções soltas perde o recarregamento rápido do Vite. */

/** Uma linha de um painel: o rótulo à esquerda, o valor à direita. */
export type Linha = { rotulo: string; valor: ReactNode };

/** Uma secção de ficha: a etiqueta e, por baixo, um painel branco de rótulo e
 *  valor, o que vier dentro dela, ou os dois.
 *
 *  `nivel` é o do título. Numa folha é 3, porque o título da folha já é de
 *  nível 2; numa página é 2, logo abaixo do `h1` com o nome. */
export function Seccao({ titulo, linhas, nivel = 3, children }: {
  titulo: string;
  linhas?: Linha[];
  nivel?: 2 | 3;
  children?: ReactNode;
}) {
  const Titulo = nivel === 2 ? "h2" : "h3";
  return (
    <section className="o-stack">
      <Titulo className="o-overline">{titulo}</Titulo>
      {linhas && <Linhas linhas={linhas} />}
      {children}
    </section>
  );
}

/** O painel branco de rótulo e valor, sozinho, para uma secção que junta mais
 *  do que ele: a do quarto, na ficha da unidade, com o botão por baixo, e as das
 *  fichas da casa e do contrato. */
export function Linhas({ linhas }: { linhas: Linha[] }) {
  return (
    <dl className="consumos__conta">
      {/* A chave leva a posição: duas linhas podem ter o mesmo rótulo (duas
          parcelas com a mesma descrição, dois danos iguais). */}
      {linhas.map((l, i) => (
        <div key={`${i}-${l.rotulo}`} className="consumos__linha">
          <dt>{l.rotulo}</dt>
          <dd>{l.valor}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Um telemóvel como ligação que liga. O número vai sem espaços, que é como o
 *  telefone o marca. Por omissão mostra o número; o botão Ligar da ficha de
 *  inquilino é esta mesma ligação, com a sua classe e o seu rótulo. */
export function Telemovel({ numero, classe, children }: {
  numero: string;
  classe?: string;
  children?: ReactNode;
}) {
  return <a className={classe} href={`tel:${numero.replace(/\s/g, "")}`}>{children ?? numero}</a>;
}

/** Um email como ligação que abre o correio. Como o `Telemovel`, serve a linha
 *  de um painel e o botão. */
export function Email({ endereco, classe, children }: {
  endereco: string;
  classe?: string;
  children?: ReactNode;
}) {
  return <a className={classe} href={`mailto:${endereco}`}>{children ?? endereco}</a>;
}

/** O painel de uma pessoa: o nome e os contactos, já como ligações — o email
 *  abre o correio e o telemóvel liga, que é o que se faz com eles a partir
 *  daqui.
 *    `nome`  o que vai no lugar do nome em texto, quando não é só o nome
 *            (hoje nenhuma ficha o usa: era a ligação da ficha da unidade, que
 *            deixou de mostrar contactos a 11 de novembro de 2026);
 *    `mais`  linhas a juntar no fim do mesmo painel, como o "Inquilino desde"
 *            do principal. */
export function Contactos({ pessoa, nome, mais = [] }: {
  pessoa: Inquilino;
  nome?: ReactNode;
  mais?: Linha[];
}) {
  return (
    <Linhas
      linhas={[
        { rotulo: "Nome", valor: nome ?? pessoa.nome },
        { rotulo: "Email", valor: <Email endereco={pessoa.email} /> },
        { rotulo: "Telemóvel", valor: <Telemovel numero={pessoa.telemovel} /> },
        ...mais,
      ]}
    />
  );
}

/** A data do fim e, quando já está perto, quanto falta para ele — numa
 *  legenda de valor, a 12. As tabelas mostram só a data: o que falta é
 *  pormenor, e o pormenor é das fichas. */
export function ComFalta({ data, falta }: { data: string; falta: string | null }) {
  if (!falta) return data;
  return <>{data} <span className="o-caption legenda-de-valor">· {falta}</span></>;
}

/** A mensalidade como conta: as rubricas que se cobram e o total, e o plafond
 *  por baixo quando o há, que é a provisão de consumos (caderno das contas do
 *  excedente, decisão 1). O `titulo` é da ficha que a mostra — "Mensalidade"
 *  nas fichas do contrato e do rascunho, "Preço pedido" na da unidade. */
export function Mensalidade({ titulo, rubricas, total, antes, children }: {
  titulo: string;
  rubricas: Rubricas;
  total: number;
  /** O que vai logo por baixo da etiqueta, antes da conta: na ficha da unidade,
   *  a frase do que se acabou de mudar no preço, no sítio onde as outras
   *  secções a dizem. */
  antes?: ReactNode;
  /** O que vai no fim da mesma secção, por baixo da conta: na ficha da unidade,
   *  desde quando vale o preço pedido, as mudanças dele e "Mudar o preço
   *  pedido". */
  children?: ReactNode;
}) {
  const plafond = rubricas.provisaoDeConsumos;
  return (
    <Seccao titulo={titulo}>
      {antes}
      {/* As rubricas que se cobram e o total, num painel só: é uma conta, e lê-se
          de cima para baixo até ao resultado. O desdobramento é o mesmo
          componente que o inquilino vê nas Rendas, e é de propósito — se
          os dois lados lessem o mesmo quarto de maneiras diferentes, um
          deles estava a contar mal. */}
      <div className="consumos__conta">
        <Desdobramento rubricas={rubricas} />
        <dl>
          <div className="consumos__linha is-forte">
            <dt>Total mensal</dt>
            <dd>{euros(total)}</dd>
          </div>
        </dl>
      </div>
      {/* O plafond não entra na soma: é o limite do que a provisão cobre.
          Por isso fica por baixo da conta e não dentro dela, como na
          página dos Consumos do residente. Sem plafond não há nota: numa
          casa inteira com a água e a luz em nome de quem lá mora, "plafond
          de 0,00 €" era um limite a explicar uma coisa que não existe. */}
      {plafond > 0 && (
        <Nota>
          A provisão de consumos, {euros(plafond)} por mês, é o plafond. O que a casa
          gastar acima da soma das provisões de quem lá mora reparte-se por todos, e
          acerta-se à parte.
        </Nota>
      )}
      {children}
    </Seccao>
  );
}

/** Quem deve num contrato com empresa: "A Rodrigues da Silva, Lda.", ou "A
 *  empresa" quando ela já não está na loja (`LinhaDeContrato.empresa` a
 *  `null`). Sem empresa, nada: a dívida é de quem assina. */
export function devedorDaEmpresa(empresa: Empresa | null | undefined): string | undefined {
  if (empresa === undefined) return undefined;
  return empresa ? `A ${empresa.firma}` : "A empresa";
}

/** O que uns meses somam no banco, ao cêntimo (`valorNoBanco`): o que se deve
 *  ou o que entrou, sem o retido na fonte. */
export const somaNoBanco = (pagamentos: readonly Pagamento[]) =>
  pagamentos.reduce((soma, p) => soma + Math.round(valorNoBanco(p) * 100), 0) / 100;

/** O aviso da dívida: quantos meses, quanto somam e há quanto tempo vem o mais
 *  antigo. Nada quando não há dívida.
 *
 *  Vai por cima dos meses porque é o que muda o que se faz a seguir; a lista é
 *  o que o confirma. Conta a dívida que lhe dão: a da unidade é a do contrato
 *  em vigor, a do contrato é a dele, a da pessoa é a de todos os contratos
 *  dela.
 *
 *  Soma o que se deve de facto (`valorNoBanco`): num contrato com uma empresa
 *  que retém na fonte, a parte da renda que ela entrega às Finanças nunca é
 *  dívida. Com `devedor`, diz quem deve: "A Rodrigues da Silva, Lda. deve um
 *  mês…" (caderno da empresa arrendatária, decisão 7). */
export function AvisoDaDivida({ emDivida, diasDeAtraso, devedor }: {
  /** Do mais antigo ao mais recente. */
  emDivida: Pagamento[];
  diasDeAtraso: number;
  /** Quem deve, num contrato com empresa (`devedorDaEmpresa`). */
  devedor?: string;
}) {
  if (emDivida.length === 0) return null;
  const total = somaNoBanco(emDivida);
  const ha = contagem(diasDeAtraso, "dia", "dias");
  return (
    <p className="o-banner o-banner--warning conta__aviso">
      <Icone nome="alertTriangle" tamanho={20} className="o-banner__icon" />
      <span className="o-banner__text">
        {devedor ? (
          emDivida.length === 1 ? (
            <>{devedor} deve um mês, de <strong>{euros(total)}</strong>, em atraso há {ha}.</>
          ) : (
            <>
              {devedor} deve {emDivida.length} meses, num total de <strong>{euros(total)}</strong>.
              O mais antigo está em atraso há {ha}.
            </>
          )
        ) : emDivida.length === 1 ? (
          <>
            Um mês por regularizar, de <strong>{euros(total)}</strong>, em atraso há{" "}
            {ha}.
          </>
        ) : (
          <>
            {emDivida.length} meses por regularizar, num total de <strong>{euros(total)}</strong>.
            O mais antigo está em atraso há {ha}.
          </>
        )}
      </span>
    </p>
  );
}

/** Os meses, um por linha e pela ordem em que chegam: o mês, a etiqueta do
 *  estado e o valor.
 *
 *  `comData` junta por baixo do mês, numa legenda de valor, o dia que conta
 *  para o estado dele: o dia em que o dinheiro entrou — "Pago a 2 Out" —, ou o
 *  dia em que a mensalidade se venceu ou se vence — "Venceu a 8 Out", "Vence a
 *  8 Nov". É o que a ficha do contrato pede, porque é lá que se vem ver se o
 *  contrato se paga a tempo; o mês corrente da ficha da unidade fica só com a
 *  etiqueta. Todos os meses levam a segunda linha, e não só os pagos, desde 11
 *  de outubro de 2026, a pedido do Bruno: com ela só nalguns, as linhas das
 *  etiquetas ficavam com alturas diferentes, e a lista perdia o compasso. O ano
 *  do dia só se escreve quando não é o do mês: Dezembro pago a 2 Jan diz "2 Jan
 *  2026". */
export function MesesPagos({ pagamentos, comData = false, diaDeVencimento }: {
  pagamentos: Pagamento[];
  comData?: boolean;
  /** O dia da organização (`VistaDaGestao.diaDeVencimento`), para a legenda
   *  dos meses que não estão pagos. Sem ele, só os pagos levam legenda. */
  diaDeVencimento?: number;
}) {
  const legenda = (p: Pagamento) => {
    if (p.estado === "pago") return p.data ? `Pago a ${diaCurto(p.data, p.mes)}` : null;
    if (diaDeVencimento === undefined) return null;
    const vencimento = diaCurto(vencimentoDe(p.mes, diaDeVencimento), p.mes);
    return p.estado === "atraso" ? `Venceu a ${vencimento}` : `Vence a ${vencimento}`;
  };

  return (
    <dl className="consumos__conta">
      {pagamentos.map((p) => {
        const etiqueta = ESTADOS_DO_PAGAMENTO[p.estado];
        const porBaixo = comData ? legenda(p) : null;
        return (
          <div key={p.id} className="consumos__linha">
            <dt>
              {nomeDoMes(p.mes)} de {p.mes.slice(0, 4)}
              {porBaixo && <span className="o-caption legenda-de-valor">{porBaixo}</span>}
            </dt>
            {/* A etiqueta antes do valor, e não depois: "Pago" e "Em
                atraso" não têm a mesma largura, e com a etiqueta no fim
                os valores deixavam de ficar uns por baixo dos outros. */}
            <dd className="ficha__pagamento">
              <span className={etiqueta.classe}>{etiqueta.nome}</span>
              {euros(valorNoBanco(p))}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

/** Os pagamentos por inteiro, um ano de cada vez, e o aviso da dívida por
 *  cima quando a há. É a peça da ficha do contrato, que é o único sítio onde
 *  eles vivem por inteiro (decisão de 6 de outubro de 2026); a ficha da
 *  unidade fica com a dívida e o mês corrente, e a do inquilino só com a
 *  dívida.
 *
 *  Nasceu na ficha do inquilino, com os pagamentos de todos os contratos da
 *  pessoa, e veio para aqui com o mesmo comportamento quando o contrato os
 *  herdou: conta o que lhe derem, e a dívida também.
 *
 *  Ano a ano, e não os últimos meses: um contrato de três anos são trinta e
 *  tal linhas. Abre no ano mais recente, e os outros escolhem-se por
 *  separadores — só quando há mais do que um, porque um separador sozinho não
 *  separa nada. Cada mês diz o dia em que o dinheiro entrou, que é o que se
 *  vem cá ver.
 *
 *  Guarda o ano escolhido: quem a usa dá-lhe a `key` do que mostra, para o ano
 *  não passar de uma ficha para a seguinte. É peça de página e não de folha,
 *  e por isso o título é de nível 2. */
export function PagamentosPorAno({ linha, vazio, diaDeVencimento, devedor }: {
  /** Do mais recente para trás, e a dívida do mais antigo ao mais recente. A
   *  `LinhaDeInquilino` tem estes três campos com a mesma forma. */
  linha: Pick<LinhaDeContrato, "pagamentos" | "emDivida" | "diasDeAtraso">;
  /** Quem deve, num contrato com empresa (`devedorDaEmpresa`). */
  devedor?: string;
  /** O que se diz quando ainda não há meses. É de quem a usa, que é quem sabe
   *  porquê: um contrato que ainda não começou não é um contrato sem registo. */
  vazio: string;
  /** O dia da organização, para a legenda dos meses por pagar e em atraso. */
  diaDeVencimento: number;
}) {
  const [escolhido, setEscolhido] = useState<string | null>(null);
  /* Os pagamentos vêm do mais recente para trás, e os anos saem pela mesma
     ordem. Um ano escolhido que deixe de existir cai no mais recente. */
  const anos = [...new Set(linha.pagamentos.map((p) => p.mes.slice(0, 4)))];
  const ano = escolhido !== null && anos.includes(escolhido) ? escolhido : anos[0];
  const doAno = linha.pagamentos.filter((p) => p.mes.slice(0, 4) === ano);
  const separados = anos.length > 1;
  /* Os meses de um contrato com uma empresa que retém na fonte dizem o que entra
     no banco, e a nota diz porquê: o retido de cada mês é o mesmo, e repeti-lo
     em cada linha não acrescentava nada. */
  const comRetencao = linha.pagamentos.find((p) => p.retidoNaFonte);

  return (
    <Seccao nivel={2} titulo="Pagamentos">
      <AvisoDaDivida emDivida={linha.emDivida} diasDeAtraso={linha.diasDeAtraso} devedor={devedor} />

      {comRetencao && (
        <Nota>
          Cada mês diz o que entra no banco. {ROTULO_DO_RETIDO_NA_FONTE}: {euros(comRetencao.retidoNaFonte!)} no mês
          mais recente, que ela entrega às Finanças por conta do senhorio e não se deve. O recibo é da renda
          inteira, com a retenção.
        </Nota>
      )}

      {anos.length === 0 ? (
        <p className="o-caption">{vazio}</p>
      ) : (
        <>
          {separados && (
            <Seletor
              modo="separadores"
              rotulo="Ano dos pagamentos"
              opcoes={anos.map((a) => ({ id: a, nome: a }))}
              escolhida={ano}
              aoEscolher={(a) => setEscolhido(a)}
            />
          )}
          <div
            role={separados ? "tabpanel" : undefined}
            aria-label={separados ? `Pagamentos de ${ano}` : undefined}
          >
            <MesesPagos pagamentos={doAno} comData diaDeVencimento={diaDeVencimento} />
          </div>
        </>
      )}
    </Seccao>
  );
}

/** O valor de uma linha, ou "Por preencher" a cinzento quando não o há.
 *
 *  O que falta não esconde a linha: diz-se, em texto terciário, porque é a
 *  gestão que o tem de ir buscar, e uma linha que não está não lembra ninguém.
 *  Nasceu dentro da ficha do inquilino, para os dados pessoais, e veio para
 *  aqui com a ficha da casa, que diz o mesmo dos dados legais. */
export function OuPorPreencher({ valor }: { valor: ReactNode }) {
  return valor ?? <span className="o-text-tertiary">{POR_PREENCHER}</span>;
}

/** Um documento numa lista: o nome por que o contrato lhe chama, a cláusula e
 *  o dia por baixo, e a seta de descarregar — ou a de sair da app, quando o
 *  documento vive num endereço de fora. Um documento sem ficheiro nem endereço
 *  continua na lista, porque existe, mas não promete abrir: fica uma
 *  superfície (`o-lift`), sem seta e sem mão.
 *
 *  É o cartão dos documentos da ficha do contrato, trazido para aqui quando a
 *  ficha da casa quis mostrar os da casa da mesma maneira. A cláusula é a do
 *  contrato que o invoca, também num documento da casa: é por ela que se sabe
 *  para que serve.
 *
 *  **O contrato assinado pelo percurso da contratação** não tem endereço que
 *  dure: o ficheiro que o gestor juntou guarda-se no IndexedDB deste browser
 *  (`lib/documentos.ts`, desde 11 de outubro de 2026), e só dá um endereço
 *  `blob:` enquanto a página está aberta. Quando lá está, o cartão abre-o como
 *  abre os outros ficheiros; quando não está — outro browser, um assinado de
 *  antes dessa data —, continua a não abrir nada, que é a verdade. Só se
 *  pergunta por ele quando o documento não tem endereço próprio: os da casa e
 *  os do seed nem chegam a ir ao IndexedDB. */
export function CartaoDoDocumento({ documento }: { documento: Documento }) {
  const proprio = enderecoDoDocumento(documento);
  const guardado = useAssinadoDoDocumento(proprio ? null : documento.id).assinado;
  const endereco = proprio ?? (guardado ? { url: guardado.url, externa: false } : null);
  const sobre = textoDoDocumentoDoContrato(documento);

  const corpo = (
    <span className="o-card__body residente__item">
      <span className="residente__icone">
        <Icone nome="contract" tamanho={24} />
      </span>
      <span className="residente__texto">
        <span className="residente__nome">{documento.nome}</span>
        {sobre && <span className="o-caption">{sobre}</span>}
      </span>
      {endereco && (
        <Icone nome={endereco.externa ? "externalLink" : "download"} className="residente__seta" />
      )}
    </span>
  );

  if (!endereco) return <div className="o-card o-lift">{corpo}</div>;
  /* Um assinado que o browser não mostra (um HEIC) descarrega-se com o nome
     dele, e não num separador com um nome de código. */
  const descarregaSe = !proprio && guardado && !mostraSe(guardado.tipo) ? guardado.nome : undefined;
  return (
    <a
      className="o-card o-card--interactive residente__alvo"
      href={endereco.url}
      target="_blank"
      rel="noreferrer"
      download={descarregaSe}
    >
      {corpo}
    </a>
  );
}

/** O regulamento interno da casa, num cartão de documento: o primeiro dos
 *  documentos da casa, dos dois lados — na ficha da casa, na gestão, e nos
 *  Documentos do residente —, e que ninguém tem de juntar: cada casa tem o
 *  seu, gerado dos dados dela (caderno
 *  `docs/cadernos/2026-10-07-regulamento-da-casa.md`, a 11 de outubro de 2026).
 *
 *  **Abre a ligação do regulamento**, `/regulamento/<chave>`, num separador
 *  novo: a página pública, que mostra o PDF e deixa na barra de endereço a
 *  ligação para partilhar. Não gera o PDF aqui, como o `BotaoDoPdf` faz ao
 *  contrato, e é de propósito: assim o que se abre é o que se partilha, e quem
 *  abre o regulamento a partir da app fica com a mesma ligação que manda a
 *  alguém.
 *
 *  A anatomia é a dos outros cartões de documento — o azulejo, o nome, a
 *  legenda e a seta, que é a de sair, porque abre noutro separador —, com o
 *  nome como ligação esticada por cima do cartão todo (`residente__abrir`) e
 *  uma ação pequena por cima dela, ao lado da seta: na gestão, copiar a
 *  ligação; no residente, partilhá-la (`BotaoDePartilha`). A ação é de quem o
 *  usa, porque é o que muda de um lado para o outro; a legenda também, porque
 *  o que se diz a quem gere não é o que se diz a quem lá mora. O cartão inteiro
 *  leva a algum lado, e por isso é `o-card--interactive` (regra 6). */
export function CartaoDoRegulamento({ endereco, legenda, accao }: {
  /** O caminho da página do regulamento, `VistaDoRegulamento.endereco`. */
  endereco: string;
  legenda: string;
  /** O botão que fica ao lado da seta, por cima da ligação. */
  accao: ReactNode;
}) {
  return (
    <div className="o-card o-card--interactive residente__alvo residente__cartao">
      <span className="o-card__body residente__item">
        <span className="residente__icone">
          <Icone nome="book" tamanho={24} />
        </span>
        <span className="residente__texto">
          <a className="residente__nome residente__abrir" href={endereco} target="_blank" rel="noreferrer">
            Regulamento interno
          </a>
          <span className="o-caption">{legenda}</span>
        </span>
        {accao}
        <Icone nome="externalLink" className="residente__seta" />
      </span>
    </div>
  );
}

/** O que se diz quando o PDF não se conseguiu gerar: a biblioteca ou a letra
 *  não carregaram — sem rede, uma construção nova a meio — ou o browser
 *  recusou o ficheiro. Tentar outra vez resolve quase sempre o primeiro caso.
 *  Diz o que se estava a gerar, como o separador (`OQueSeAbre`). */
const AVISO_DO_PDF: Record<OQueSeAbre, string> = {
  contrato: "Não foi possível gerar o PDF do contrato. Tente outra vez daqui a pouco; se voltar a falhar, "
    + "recarregue a página.",
  regulamento: "Não foi possível gerar o PDF do regulamento. Tente outra vez daqui a pouco; se voltar a falhar, "
    + "recarregue a página.",
  relatorio: "Não foi possível gerar o PDF do relatório. Tente outra vez daqui a pouco; se voltar a falhar, "
    + "recarregue a página.",
  liquidacao: "Não foi possível gerar o PDF da liquidação da caução. Tente outra vez daqui a pouco; se voltar a "
    + "falhar, recarregue a página.",
  instrucao: "Não foi possível abrir o PDF. Tente outra vez daqui a pouco.",
  fatura: "Não foi possível abrir a factura. Tente outra vez daqui a pouco.",
};

/** Um botão que gera o PDF do contrato e o abre num separador novo
 *  (`abrirPdf`), ou o descarrega com o nome certo (`descarregarPdf`).
 *
 *  Desde 11 de outubro de 2026 o documento do contrato é o PDF, e não há
 *  página pelo meio (caderno `docs/cadernos/2026-10-07-documento-em-pdf.md`):
 *  "Ver contrato" na ficha do contrato, "Ver o documento" e "Descarregar PDF"
 *  na do rascunho, e o contrato do residente. São botões e não ligações,
 *  porque não levam a um endereço — geram um ficheiro —, e cada um tem a
 *  classe do sítio onde vive: o atalho das fichas, um `o-btn`, o título de um
 *  cartão.
 *
 *  O que todos partilham, e é por isso que é um componente e não uma regra
 *  repetida em cada ecrã:
 *    **chama-se dentro do clique, sem nenhuma espera antes**. O `abrirPdf`
 *    abre o separador logo, e um separador aberto depois de um `await` já não
 *    conta como vindo do clique e o browser bloqueia-o;
 *    **"A preparar…" enquanto gera**, e não se carrega duas vezes: a primeira
 *    vez carrega a biblioteca e a letra, e demora. O botão fica com
 *    `aria-disabled`, e não `disabled`, para o foco não lhe fugir a meio;
 *    **uma falha diz-se numa nota de aviso**, logo a seguir ao botão, e a
 *    página continua a funcionar. Numa fila de botões a nota não cabe ao lado
 *    deles: quem a quiser noutro sítio recebe o aviso em `aoFalhar`, e o
 *    `null` quando se tenta outra vez, e mostra-a onde ela faz sentido.
 *
 *  `gerar` é de quem chama, porque é quem sabe o que se abre: o PDF gerado dos
 *  dados (`pdfDoContrato`), ou o assinado guardado neste browser quando o há
 *  (`assinadoOuGerado`, em `lib/documentos.ts`). E `oQue`, que é o contrato
 *  por omissão: o "Ver o modelo" de um regulamento, nas Definições, passa
 *  `"regulamento"`, e o separador diz "A preparar o regulamento…" e não o
 *  contrato. */
export function BotaoDoPdf({
  gerar, nome, oQue = "contrato", descarregar = false, className, rotulo, antes, depois, ocupado = false, aoFalhar,
}: {
  gerar: () => Promise<Blob>;
  /** O que se gera, para a linha do separador enquanto se prepara e para o
   *  aviso de uma falha. */
  oQue?: OQueSeAbre;
  /** O nome do ficheiro, sem a extensão (`nomeDoFicheiroDoContrato`): é o
   *  título do separador e o nome com que se descarrega. */
  nome: string;
  /** Descarregar em vez de abrir. */
  descarregar?: boolean;
  className: string;
  rotulo: string;
  /** O ícone à frente do rótulo, num `o-btn`. */
  antes?: ReactNode;
  /** A seta depois do rótulo, num atalho. */
  depois?: ReactNode;
  /** Ocupado por outra razão que não a de gerar — o assinado que ainda se
   *  está a guardar —, e com o mesmo efeito: "A preparar…", e não se carrega. */
  ocupado?: boolean;
  aoFalhar?: (aviso: string | null) => void;
}) {
  const [aPreparar, setAPreparar] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  /* O estado só se vê no desenho seguinte; dois cliques no mesmo instante
     passavam os dois. A referência trava logo. */
  const emCurso = useRef(false);
  const preso = aPreparar || ocupado;

  function carregar() {
    if (preso || emCurso.current) return;
    emCurso.current = true;
    /* Primeiro o pedido, e só depois o estado: é a chamada que tem de
       acontecer dentro do clique. */
    const pedido = descarregar ? descarregarPdf(gerar, nome) : abrirPdf(gerar, nome, oQue);
    setAPreparar(true);
    setErro(null);
    aoFalhar?.(null);
    pedido
      .catch(() => {
        setErro(AVISO_DO_PDF[oQue]);
        aoFalhar?.(AVISO_DO_PDF[oQue]);
      })
      .finally(() => {
        emCurso.current = false;
        setAPreparar(false);
      });
  }

  return (
    <>
      <button type="button" className={className} aria-disabled={preso || undefined} onClick={carregar}>
        {antes}
        {preso ? "A preparar…" : rotulo}
        {depois}
      </button>
      {erro && !aoFalhar && <Nota tom="aviso">{erro}</Nota>}
    </>
  );
}
