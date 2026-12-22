import { Nota } from "./Nota";
import { Folha } from "./Folha";
import { Icone } from "../lib/Icone";
import { Desdobramento } from "./Desdobramento";
import { data, euros, nomeDoMes } from "../lib/formato";
import { ligacaoParaCa } from "../lib/partilhar";
import { BotaoDePartilha } from "./BotaoDePartilha";
import {
  periodoDoRecibo, ROTULO_DO_RETIDO_NA_FONTE, rubricasCobradas, TAXA_DE_RETENCAO_ESCRITA, valorAPagar, valorNoBanco,
} from "../dados/seed";
import type { Pagamento, ReciboDeRenda, Unidade } from "../dados/seed";

/** O que sai da mensalidade antes de chegar ao banco, por baixo das rubricas
 *  (caderno da empresa arrendatária, decisões 6 e 8): o IRS que a empresa retém
 *  sobre a renda habitacional e entrega às Finanças, e o que fica para a conta
 *  do senhorio. As rubricas de cima continuam brutas, que é o que o recibo
 *  declara; esta conta diz porque é que entra menos. O filete do
 *  `conta__rubricas` separa-a delas, como a soma se separa das parcelas.
 *
 *  Serve as Rendas, este recibo e o Início do residente; só o residente a usa. */
export function RetencaoNaFonte({ total, retido, pago, comOLiquido = true }: {
  /** A mensalidade, com o acerto: as rubricas somadas. */
  total: number;
  retido: number;
  /** Se a mensalidade já entrou: "Entrou no banco", ou "A entrar no banco". */
  pago: boolean;
  /** A linha do que vai para o banco. Fora onde o número grande vem logo a
   *  seguir e é ele (o Início), que eram duas vezes o mesmo valor. */
  comOLiquido?: boolean;
}) {
  if (Math.round(retido * 100) <= 0) return null;
  return (
    <dl className="conta__rubricas">
      <div>
        <dt>{ROTULO_DO_RETIDO_NA_FONTE}</dt>
        <dd>−{euros(retido)}</dd>
      </div>
      {comOLiquido && (
        <div>
          <dt>{pago ? "Entrou no banco" : "A entrar no banco"}</dt>
          <dd>{euros((Math.round(total * 100) - Math.round(retido * 100)) / 100)}</dd>
        </div>
      )}
    </dl>
  );
}

/** O que um mês pago deixa por escrito, e são duas coisas diferentes.
 *
 *  **O recibo de renda electrónico** é o documento que vale para a Autoridade
 *  Tributária. A app não o emite, e não é uma limitação técnica: quem o emite é
 *  o senhorio, no Portal das Finanças, e é lá que ele ganha número e fica
 *  comunicado à AT no momento em que se passa. O que a app faz é guardá-lo e
 *  entregá-lo sem ser preciso pedir. Pode cobrir só este mês ou cobrir meio ano
 *  — a linha do período diz qual é o caso, e é por isso que ela existe.
 *
 *  **O comprovativo de pagamento** é da app, e cobre o que o inquilino
 *  transferiu de facto neste mês. Os dois números não são o mesmo: o recibo
 *  leva a Renda Habitacional, e a Provisão para Encargos de Consumo e a Taxa de
 *  Serviços pagam-se com ela mas não são renda. Apresentar um pelo outro seria
 *  declarar a mais de um lado ou deixar o inquilino sem prova do outro.
 *
 *  **Um mês passado por pagar também abre aqui**, e não deixa nenhuma das duas
 *  coisas: não houve transferência para comprovar, e o recibo só se passa
 *  depois de a renda entrar. A folha diz o que está em dívida e de que é
 *  feito — e não o "Transferido" de um dinheiro que não chegou.
 *
 *  **Um mês pago com a caução**, na liquidação dela depois da saída, também não
 *  teve transferência: diz que foi pago com a caução, e em que dia.
 *
 *  **Num contrato com uma empresa arrendatária** (caderno da empresa
 *  arrendatária, decisões 6 e 8), quem transfere é a empresa, e, quando retém
 *  IRS na fonte, transfere a mensalidade menos o que retém sobre a renda: o
 *  número grande é o que entrou no banco (ou o que falta entrar), as rubricas
 *  continuam brutas, que são o recibo, e a linha do retido explica a diferença.
 *  O retido não é dívida: a empresa entrega-o às Finanças. */
export function FolhaDeRecibo({ pagamento, recibo, unidade, casa, rendaMensal, pagaPelaEmpresa = false, aoFechar }: {
  pagamento: Pagamento | null;
  /** Se o contrato deste pagamento é de uma empresa arrendatária: é ela que
   *  transfere. */
  pagaPelaEmpresa?: boolean;
  /** A renda habitacional do contrato, por mês. Num mês que a caução cobriu,
   *  as rubricas do pagamento são o que falta (ou o que a parcela pediu), e não
   *  a renda de cada mês. */
  rendaMensal: number;
  /** O recibo que cobre este mês, quando há um. Pode cobrir mais meses. */
  recibo?: ReciboDeRenda;
  /** O que o contrato arrenda: um quarto, ou a casa inteira. */
  unidade: Pick<Unidade, "tipo" | "nome">;
  casa: string;
  aoFechar: () => void;
}) {
  if (!pagamento) return <Folha aberta={false} aoFechar={aoFechar} titulo="">{null}</Folha>;

  /* Sem data de recebimento, o mês não foi pago: um mês passado por
     regularizar, que a lista das Rendas também deixa abrir. */
  const pago = Boolean(pagamento.data);
  const comACaucao = Boolean(pagamento.abatidoNaCaucao);
  const recebido = comACaucao ? "Pago com a caução a" : pagaPelaEmpresa ? "Pago pela empresa a" : "Recebido a";
  const outras = rubricasCobradas(pagamento).length - 1;
  /* O que entrou no banco, ou o que falta entrar: a mensalidade menos o retido
     na fonte, quando o há. Sem retenção, é a mensalidade. */
  const noBanco = valorNoBanco(pagamento);
  /* O rótulo diz o que se arrenda: "Quarto" por cima de "Casa inteira ·
     Moita T2" lia-se como um quarto chamado casa. */
  const linhas = [
    { rotulo: unidade.tipo === "casa" ? "Casa" : "Quarto", valor: `${unidade.nome} · ${casa}` },
    { rotulo: "Referência", valor: pagamento.referencia ?? "—" },
    ...(pagamento.data
      ? [
          { rotulo: recebido, valor: data(pagamento.data) },
          {
            rotulo: "Meio de pagamento",
            valor: comACaucao ? "Caução, na liquidação dela"
              : pagaPelaEmpresa ? "Transferência bancária, pela empresa" : "Transferência bancária",
          },
        ]
      : []),
  ];

  return (
    <Folha
      aberta
      aoFechar={aoFechar}
      titulo={`${nomeDoMes(pagamento.mes)} de ${pagamento.mes.slice(0, 4)}`}
      subtitulo={
        pagamento.data
          ? `${recebido} ${data(pagamento.data)} · ${euros(noBanco)}`
          : euros(noBanco)
      }
      rodape={
        <>
          {/* Só há o que partilhar quando há recibo. Nos meses ainda não cobertos
              o botão não aparece, em vez de aparecer a não fazer nada — o que se
              mandaria era uma ligação para um ficheiro que não existe. */}
          {recibo && (
            <span className="folha-instrucao__partilhar">
              <BotaoDePartilha
                titulo={`Recibo n.º ${recibo.numero}`}
                texto={`Renda de ${periodoDoRecibo(recibo)} · ${euros(recibo.valor)}`}
                url={ligacaoParaCa(recibo.ficheiro.url)}
                nota="Ligação do recibo copiada"
              />
            </span>
          )}
          <button type="button" className="o-btn o-btn--primary" onClick={aoFechar}>
            Fechar
          </button>
        </>
      }
    >
      <div className="o-stack folha-recibo">
        <section className="o-stack">
          <h3 className="o-overline">Recibo de renda eletrónico</h3>
          {recibo ? (
            <a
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
                  <span className="residente__nome">Recibo n.º {recibo.numero}</span>
                  <span className="o-caption">
                    {periodoDoRecibo(recibo)} · emitido a {data(recibo.emitidoEm)} ·{" "}
                    {euros(recibo.valor)} a título de renda
                  </span>
                  {/* Um recibo que cobre mais do que este mês tem de o dizer
                      aqui: quem o abre a partir de Março precisa de perceber
                      porque é que o valor não é o de Março. */}
                  {recibo.inicio !== recibo.fim && (
                    <span className="o-caption">
                      Um recibo só para o período todo, e não um por mês. O valor é a soma das
                      rendas desses meses.
                    </span>
                  )}
                </span>
                <Icone nome="download" className="residente__seta" />
              </span>
            </a>
          ) : pago ? (
            /* Um mês sem recibo não é um erro nem uma falta do inquilino: é o
               tempo que o senhorio leva a emiti-lo, e há quem só passe um no
               fim do período. Dizê-lo assim evita a chamada a perguntar. */
            <Nota>
              Este mês ainda não está coberto por nenhum recibo, e não é falta sua. O recibo
              passa-se no Portal das Finanças e costuma cobrir um período inteiro — seis meses,
              um ano — de uma vez só; quando for emitido, aparece aqui e nos meses que abranger.
            </Nota>
          ) : (
            /* Num mês por pagar, a falta do recibo é mesmo a falta da renda, e a
               nota de cima — "não é falta sua" — dizia o contrário. A saída é a
               mesma que o aviso das Rendas dá. */
            <Nota tom="aviso">
              Este mês ainda não foi pago, e o recibo só se passa depois de a renda entrar.
              {pagaPelaEmpresa
                ? " Quem a paga é a empresa, e é com ela que a gestão o põe em dia."
                : " Para o pôr em dia, fale com a gestão."}
            </Nota>
          )}
        </section>

        <section className="o-stack">
          <h3 className="o-overline">{pago ? "Comprovativo de pagamento" : "Por regularizar"}</h3>
          <dl className="consumos__conta">
            {linhas.map((l) => (
              <div key={l.rotulo} className="consumos__linha">
                <dt>{l.rotulo}</dt>
                <dd>{l.valor}</dd>
              </div>
            ))}
          </dl>

          <section className="o-card cartao--noite conta__mes">
            <div className="o-card__body o-stack">
              <p className="cartao__titulo">
                {pago
                  ? (comACaucao ? "Pago com a caução" : pagaPelaEmpresa ? "Transferido pela empresa" : "Transferido")
                  : pagaPelaEmpresa ? "Por pagar pela empresa" : "Em dívida"}
              </p>
              <div className="conta__valor">
                <strong>{euros(noBanco)}</strong>
              </div>
              <Desdobramento rubricas={pagamento} acerto={pagamento.acertoDeConsumos} />
              <RetencaoNaFonte total={valorAPagar(pagamento)} retido={pagamento.retidoNaFonte ?? 0} pago={pago} />
            </div>
          </section>
        </section>

        {/* Uma renda que a caução cobriu, na liquidação dela: em parte, o valor
            daqui é o resto; por inteiro e também paga à parte, foi paga duas
            vezes, e a gestão acerta-o. */}
        {!comACaucao && pagamento.cobertoPelaCaucao !== undefined && (
          pagamento.tambemNaCaucao ? (
            <Nota tom="aviso">
              A caução também cobriu esta renda, quando se liquidou, e ela já tinha entrado: a gestão acerta a
              liquidação, e o que estiver a mais devolve-se.
            </Nota>
          ) : (
            <Nota>
              A caução cobriu {euros(pagamento.cobertoPelaCaucao)} desta renda, quando se liquidou. O valor daqui é o
              resto{pago ? ", que já entrou." : ", que falta pagar."}
            </Nota>
          )
        )}

        {/* A última frase conta as rubricas que se cobram: num contrato que só
            cobra a renda, "as outras duas" eram duas que não existem. */}
        <Nota>
          Renda, para a Autoridade Tributária, é só a Renda Habitacional:{" "}
          {euros(rendaMensal)} por mês. É esse o valor que vai no recibo eletrónico.
          {outras === 2 && " As outras duas rubricas pagam-se com ela e não são renda."}
          {outras === 1 && " A outra rubrica paga-se com ela e não é renda."}
          {Math.round((pagamento.retidoNaFonte ?? 0) * 100) > 0
            && ` Sobre ela, a empresa retém ${TAXA_DE_RETENCAO_ESCRITA} na fonte e entrega-os às`
              + " Finanças, por conta do IRS do senhorio: não entram no banco e não são dívida."}
        </Nota>
      </div>
    </Folha>
  );
}
