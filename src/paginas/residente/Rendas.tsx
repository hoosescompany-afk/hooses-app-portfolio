import { BotaoDePartilha } from "../../componentes/BotaoDePartilha";
import { ligacaoParaCa } from "../../lib/partilhar";
import { Nota } from "../../componentes/Nota";
import { useState } from "react";
import { Pagina } from "../Pagina";
import { Icone } from "../../lib/Icone";
import { FolhaDePagamento } from "../../componentes/FolhaDePagamento";
import { FolhaDeRecibo, RetencaoNaFonte } from "../../componentes/FolhaDeRecibo";
import { Desdobramento } from "../../componentes/Desdobramento";
import { Seccao } from "../../componentes/Fichas";
import { acertoDoMesCorrente, proximaObrigacao, useResidente } from "../../residente/dados";
import { anoMesDe, contagem, data, euros, nomeDoMes } from "../../lib/formato";
import {
  acabouEm, caucaoRetida, chegouAVigorar, fimEfectivo, periodoDoRecibo, reciboDoMes, retidoSobreARenda, totalMensal,
  valorAPagar, valorNoBanco, vencimentoDe,
} from "../../dados/seed";
import { comValor } from "../../pagamentos/regra";
import type { Contrato, EstadoDaCaucao, EstadoPagamento, Pagamento } from "../../dados/seed";
import { dividaDeConsumos, rendasNaLiquidacao } from "../../contratos/caucao";
import type { ContasDaCaucao } from "../../contratos/caucao";
import { dia } from "../../gestao/quartos";

/** Os pagamentos: o que se deve, o que já se pagou e o que diz o contrato.
 *
 *  Chamou-se Conta e depois Pagamentos, e é Rendas. "Conta" colidia com a conta
 *  de utilizador, que vive no menu do avatar ao lado do Perfil e das
 *  Definições; "Rendas" é como se lhe chama em português corrente e faz par com
 *  os Consumos, que é a outra metade do que se paga.
 *
 *  Uma ressalva que o título não pode desfazer: dentro da página, o que se paga
 *  todos os meses continua a chamar-se **total mensal** e nunca renda. A Renda
 *  Habitacional é uma das três rubricas e é a única que conta como renda para a
 *  Autoridade Tributária — confundi-la com o total é declarar a mais.
 *
 *  Dois blocos e uma ordem que não é arbitrária. O mês corrente primeiro,
 *  porque é a única coisa desta página sobre a qual ainda se pode agir. O
 *  histórico a seguir, que é o que se vem cá confirmar, e onde cada mês abre o
 *  seu comprovativo.
 *
 *  A ficha do contrato esteve aqui e saiu. O que ela tinha — as três rubricas
 *  pelo nome por extenso da cláusula terceira, as datas, a caução — é do
 *  contrato e não do mês, e uma página que se abre para saber o que se deve
 *  não tem de repetir o que se assinou. Saíram com ela as notas do rodapé.
 *
 *  **A caução voltou**, numa secção só dela (caderno do terminar e renovar,
 *  secção 6): é dinheiro do inquilino que está com outra pessoa, e não estava
 *  escrita em ecrã nenhum. O valor e quando entrou — ou "Por confirmar", quando
 *  a gestão ainda não o registou —, e, depois da saída, a liquidação: o que se
 *  reteve, parcela a parcela, o congelado para os consumos e até quando, o que
 *  se devolve e o que já se devolveu, e o que fica em dívida. Quem mora fica com
 *  ela no fim da página; quem já saiu, logo a seguir ao que deve, que é o que
 *  lhe falta saber. As rendas que a caução pagou dizem "paga com a caução".
 *
 *  O acerto dos consumos não se explica aqui: nasce de facturas, muda de mês
 *  para mês e explica-se com uma conta, nos Consumos. Mas entra no que se paga
 *  no mês em que se cobra, e por isso o cartão do mês soma-o, numa linha do
 *  desdobramento ("Consumos adicionais"), com o mesmo número do Início e dos
 *  Consumos (a regra única, `proximaObrigacao`, caderno da vida da casa, decisão
 *  24). A **Provisão para Encargos de Consumo** é rubrica do contrato e faz parte
 *  do total mensal.
 *
 *  Os consumos saíram daqui para página própria: têm artefactos que mais nada
 *  nesta app tem — facturas que se abrem — e uma conta que se explica, e como
 *  quarto bloco desta página ficavam a disputar atenção com a mensalidade. */
export function Rendas() {
  const r = useResidente();
  const [aPagar, setAPagar] = useState<Pagamento | null>(null);
  const [aVer, setAVer] = useState<Pagamento | null>(null);
  /* Que anos estão abertos. `null` é o estado de chegada e quer dizer "só o
     mais recente": um contrato de cinco anos abria com sessenta linhas, e
     ninguém vem cá ver sessenta. Ao primeiro toque passa a lista explícita. */
  const [anosAbertos, setAnosAbertos] = useState<string[] | null>(null);
  /* Os recibos por período abrem-se de chegada: são poucos e são o que se vem
     cá buscar. A seta serve para os arrumar depois de os ver, não para os
     esconder de quem chega. */
  const [recibosAbertos, setRecibosAbertos] = useState(true);

  if (!r) return null;

  const agora = new Date();
  const mes = anoMesDe(agora);
  const doMes = r.pagamentos.find((p) => p.mes === mes);
  /* O cartão do mês só existe para quem mora lá este mês. A quem ainda não
     entrou ou já saiu, "Outubro, sem registo, vence-se a 8" dizia que deve uma
     renda que não deve. */
  const comMesCorrente = r.situacao === "emVigor";
  /* O acerto dos consumos que a base lançou nesta mensalidade, quando ela ainda
     não tem registo (com registo, a regra do dia 8 já o somou): o mesmo do
     Início e dos Consumos. */
  const acertoDoMes = comMesCorrente ? acertoDoMesCorrente(r, proximaObrigacao(r, agora), mes) : undefined;
  const doMesComAcerto = doMes && acertoDoMes !== undefined ? { ...doMes, acertoDeConsumos: acertoDoMes } : doMes;
  /* Num contrato com uma empresa arrendatária, é ela que paga (caderno da
     empresa arrendatária, decisão 8): quem mora vê as rendas e o estado delas,
     sem "Como pagar". O residente não lê as empresas, e por isso "a empresa",
     sem a firma. */
  const daEmpresa = Boolean(r.contrato.empresa);
  /* O retido na fonte deste mês: o do registo, que a regra do dia 8 lá pôs; sem
     registo, o que a regra lhe porá sobre a renda do contrato. A mensalidade é
     bruta, que é o recibo; o que entra no banco é ela menos o retido. */
  const mensalidadeDoMes = doMesComAcerto ? valorAPagar(doMesComAcerto) : totalMensal(r.contrato) + (acertoDoMes ?? 0);
  const retidoDoMes = doMes
    ? doMes.retidoNaFonte ?? 0
    : r.contrato.retemNaFonte ? retidoSobreARenda(r.contrato.rendaHabitacional) : 0;
  const noBancoDoMes = (Math.round(mensalidadeDoMes * 100) - Math.round(retidoDoMes * 100)) / 100;
  /* O mês corrente sai da lista só quando tem o cartão dele: a quem saiu este
     mês, a última renda — paga, em dívida, ou coberta em parte pela caução —
     ficava fora da página. */
  const anteriores = r.pagamentos.filter((p) => !comMesCorrente || p.mes !== mes);

  /* Um grupo por ano, do mais recente para trás. O total do ano vai no
     cabeçalho porque é o número que se procura quando se vem cá por causa do
     IRS: quanto é que isto me custou nesse ano. É o que entrou no banco, como
     cada linha (`valorNoBanco`): sem retenção na fonte, é a mensalidade; com
     ela, o contrato é de uma empresa, e quem mora não declara nada. */
  const porAno = (() => {
    const mapa = new Map<string, Pagamento[]>();
    for (const p of anteriores) {
      const ano = p.mes.slice(0, 4);
      const lista = mapa.get(ano);
      if (lista) lista.push(p);
      else mapa.set(ano, [p]);
    }
    return [...mapa.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  })();
  /* Os recibos que cobrem mais do que um mês. Só esses: um recibo mensal já
     tem casa — abre-se no mês dele — e listá-lo aqui era escrever a lista dos
     meses duas vezes na mesma página. */
  const recibosDePeriodo = r.recibos.filter((rec) => rec.inicio !== rec.fim);

  const anoAberto = (ano: string, i: number) =>
    anosAbertos ? anosAbertos.includes(ano) : i === 0;
  const alternarAno = (ano: string, i: number) => {
    const base = anosAbertos ?? porAno.filter((_, n) => n === 0).map(([a]) => a);
    setAnosAbertos(base.includes(ano) ? base.filter((a) => a !== ano) : [...base, ano]);
    void i;
  };
  /* O mês corrente com o acerto que lhe vem agarrado, como o cartão de cima o
     mostra: o total do aviso e o do cartão têm de bater. */
  const emDivida = r.pagamentos
    .filter((p) => p.estado !== "pago")
    .map((p) => (doMesComAcerto && p.mes === mes ? doMesComAcerto : p));
  const total = totalMensal(r.contrato);
  /* Revogado antes de começar: não há mês nenhum, nem renda a pagar, e o que
     fica é a caução, que se pagou na assinatura e se devolve. */
  const anulado = !chegouAVigorar(r.contrato);
  /* As rendas que a liquidação pôs na caução e ainda não estão pagas: as que
     ela não cobriu, ou só cobriu em parte (`rendasNaLiquidacao`). */
  const naCaucao = rendasNaLiquidacao(r.contrato);
  /* Um mês que ainda não chegou à lista (a renda até ao dia de efeito, depois
     das chaves) conta pelo que a caução não cobriu dele. */
  const rendasPorPagar = [...naCaucao].reduce((soma, [mes]) => {
    const p = r.pagamentos.find((x) => x.mes === mes);
    return p && p.estado !== "pago" ? soma + Math.round(valorNoBanco(p) * 100) : soma;
  }, 0) / 100;
  /* O resto que a caução não cobriu, menos o retido na fonte que a regra do dia 8
     lhe porá sobre a renda desse resto (`comValor`, `pagamentos/regra.ts`): o
     retido nunca é dívida. */
  const contrato = r.contrato;
  const restoNoBanco = (mes: string, resto: number) => {
    if (!contrato.retemNaFonte || resto <= 0) return resto;
    const doResto = comValor({ ...contrato, id: "", contratoId: contrato.id, mes, estado: "pendente" }, resto);
    return (Math.round(resto * 100) - Math.round(retidoSobreARenda(doResto.rendaHabitacional) * 100)) / 100;
  };
  const rendasPorVir = [...naCaucao]
    .filter(([mes]) => !r.pagamentos.some((x) => x.mes === mes))
    .map(([mes, renda]) => ({
      mes,
      valor: restoNoBanco(mes, Math.max(0, Math.round(renda.valor * 100) - Math.round(renda.coberto * 100)) / 100),
    }))
    .filter((x) => x.valor > 0);
  /* A dívida de consumos dos contratos desta pessoa na casa (caderno das contas
     do excedente, decisão 14): o excedente de um mês que já não tinha renda nem
     caução onde entrar, e o que passou do valor congelado, menos o que se pagou.
     Também a do quarto antigo de quem mudou, que se cobra nesse contrato
     (decisão 8). Negativa, é dinheiro a devolver-lhe. */
  const consumosPorAcertar = r.contratosNaCasa
    .reduce((soma, c) => soma + Math.round(dividaDeConsumos(c).saldo * 100), 0) / 100;

  return (
    <Pagina
      titulo="Rendas"
      subtitulo={daEmpresa ? `Pagas pela empresa · total mensal de ${euros(total)}` : `Total mensal de ${euros(total)}`}
    >
      {!comMesCorrente && (
        <p className="o-caption">
          {anulado
            ? `O contrato não chegou a começar: a gestão registou o fim dele a ${data(acabouEm(r.contrato))}, antes do `
              + `início, marcado para ${data(r.contrato.inicio)}. Não há rendas a pagar; fica aqui a caução, se ${daEmpresa ? "a empresa a pagou" : "a pagou"}.`
            : r.situacao === "porComecar"
            ? `O contrato começa a ${data(r.contrato.inicio)}. A partir daí, as rendas e os `
              + "recibos aparecem aqui."
            : `O contrato terminou a ${data(fimEfectivo(r.contrato))}. Ficam aqui as rendas `
              + `${daEmpresa ? "do contrato, pagas pela empresa," : "que pagou"} e os recibos que lhe foram passados.`}
        </p>
      )}

      {/* O mês corrente, no cartão de tinta: é o número que se vem cá ver, e
          o único que ainda pode mudar. */}
      {comMesCorrente && (
      <section className="o-card cartao--noite conta__mes">
        <div className="o-card__body o-stack">
          <p className="cartao__titulo">{nomeDoMes(mes)} de {agora.getFullYear()}</p>
          <div className="conta__valor">
            {/* O que entra no banco: sem retenção na fonte, a mensalidade; com
                ela, as rubricas de baixo menos o retido. */}
            <strong>{euros(noBancoDoMes)}</strong>
            <EstadoDaRenda pagamento={doMes} />
          </div>
          <p className="o-caption conta__quando">
            {doMes?.estado === "pago" && doMes.data
              ? `${doMes.abatidoNaCaucao ? "Paga com a caução" : daEmpresa ? "Paga pela empresa" : "Recebida"} a ${data(doMes.data)}`
              /* A data por extenso e não "dia 8" solto: a data sai toda de
                 `vencimentoDe`, e assim a página nunca constrói a sua. */
              : `Vence-se a ${data(vencimentoDe(mes, r.regrasDePagamento.diaDeVencimento))}`}
          </p>
          {/* Coberta em parte pela caução, na liquidação: o número de cima é o
              resto, que é o que falta. */}
          {doMes?.cobertoPelaCaucao !== undefined && (
            <p className="o-caption conta__quando">
              A caução cobriu {euros(doMes.cobertoPelaCaucao)} desta mensalidade
              {doMes.estado === "pago" ? "." : `: falta ${euros(valorNoBanco(doMesComAcerto ?? doMes))}.`}
            </p>
          )}
          {/* O desdobramento, com os nomes curtos: no cartão o que interessa
              é ver que o total é a soma de três coisas. Os nomes por extenso
              do contrato estão na ficha, mais abaixo. */}
          <Desdobramento rubricas={doMes ?? r.contrato} acerto={doMesComAcerto?.acertoDeConsumos ?? acertoDoMes} />
          {/* O retido na fonte pela empresa, por baixo das rubricas brutas: é o
              que explica que o número de cima seja menor do que elas. */}
          <RetencaoNaFonte total={mensalidadeDoMes} retido={retidoDoMes} pago={doMes?.estado === "pago"} />
          {/* Secundário e não primário: a pílula de tinta sobre o cartão de
              tinta não se veria. O lilás institucional é o que a biblioteca
              já usa para o botão que acende ao tocar. Num contrato com empresa
              não há: quem paga é a empresa. */}
          {doMes && doMes.estado !== "pago" && !daEmpresa && (
            <button
              type="button"
              className="o-btn o-btn--secondary conta__accao"
              onClick={() => setAPagar(doMesComAcerto ?? null)}
            >
              <Icone nome="euro" tamanho={20} />
              Como pagar
            </button>
          )}
        </div>
      </section>
      )}

      {/* Só aparece quando há mais do que o mês corrente por resolver: uma
          linha a dizer "tem uma renda em atraso" quando a de cima já o diz
          é ruído. Sem o cartão de cima — quem já saiu —, basta uma. */}
      {emDivida.length > (comMesCorrente ? 1 : 0) && (
        <p className="o-banner o-banner--warning conta__aviso">
          <Icone nome="alertTriangle" tamanho={20} className="o-banner__icon" />
          <span className="o-banner__text">
            {daEmpresa ? "A empresa tem" : "Há"} {contagem(emDivida.length, "mês", "meses")} por regularizar, num
            total de{" "}
            <strong>{euros(emDivida.reduce((soma, p) => soma + Math.round(valorNoBanco(p) * 100), 0) / 100)}</strong>.
            {daEmpresa
              ? " É ela que paga as rendas, e é com ela que a gestão as põe em dia."
              : " Fale com a gestão para combinar como os pôr em dia."}
          </span>
        </p>
      )}

      {consumosPorAcertar !== 0 && (
        <p className={`o-banner ${consumosPorAcertar > 0 ? "o-banner--warning" : "o-banner--info"} conta__aviso`}>
          <Icone nome={consumosPorAcertar > 0 ? "alertTriangle" : "info"} tamanho={20} className="o-banner__icon" />
          <span className="o-banner__text">
            {consumosPorAcertar > 0 ? (
              <>
                Há <strong>{euros(consumosPorAcertar)}</strong> de consumos por pagar à parte: o excedente de
                meses que já não tinham renda onde entrar, ou o que passou do valor que a caução guardou para os
                consumos. {daEmpresa
                  ? "Cobram-se à empresa, que é quem paga o contrato."
                  : "Fale com a gestão para combinar como os pagar."}
              </>
            ) : (
              <>
                Há <strong>{euros(-consumosPorAcertar)}</strong> de consumos a devolver{daEmpresa ? "" : "-lhe"}: a
                conta de um mês mudou depois de o acertar, e veio a menos. A gestão devolve-os por transferência
                {daEmpresa ? ", à empresa." : "."}
              </>
            )}
          </span>
        </p>
      )}

      {/* Quem já saiu vem cá saber da caução: logo a seguir ao que deve. */}
      {r.situacao === "terminado" && (
        <CaucaoDoResidente contrato={r.contrato} daEmpresa={daEmpresa} anulado={anulado} rendasPorPagar={rendasPorPagar} rendasPorVir={rendasPorVir} {...r.caucao} />
      )}

      {/* Um recibo de vários meses não pertence a mês nenhum, e sem secção
          própria só se chegava a ele abrindo um mês qualquer dos que cobre —
          o que é um desvio, e um desvio que ninguém adivinha. Fica antes dos
          meses porque é o documento que os resume. */}
      {recibosDePeriodo.length > 0 && (
        <section className="o-stack">
          <button
            type="button"
            className="conta__ano-cabeca conta__seccao-cabeca"
            aria-expanded={recibosAbertos}
            onClick={() => setRecibosAbertos((v) => !v)}
          >
            <span className="o-overline">Recibos por período</span>
            <span className="o-caption legenda-de-valor">
              {recibosDePeriodo.length}{" "}
              {recibosDePeriodo.length === 1 ? "recibo" : "recibos"} ·{" "}
              {euros(recibosDePeriodo.reduce((soma, rec) => soma + rec.valor, 0))}
            </span>
            <Icone
              nome={recibosAbertos ? "chevronUp" : "chevronDown"}
              className="residente__seta"
            />
          </button>
          {recibosAbertos && (
          <Nota>
            Cada um destes recibos cobre vários meses de uma vez. Os que são de um único
            mês estão refletidos e anexados ao próximo mês, na listagem seguinte.
          </Nota>
          )}
          {recibosAbertos && (
          <div className="residente__lista o-stagger o-stagger--fade">
            {/* O cartão é uma caixa e o período é que é a ligação, esticada por
                cima dela toda. É a mesma forma dos documentos e das
                instruções, e pela mesma razão: um botão dentro de uma âncora
                não é HTML válido. */}
            {recibosDePeriodo.map((rec) => (
              <div
                key={rec.id}
                className="o-card o-card--interactive residente__alvo residente__cartao"
              >
                <span className="o-card__body residente__item">
                  <span className="residente__icone">
                    <Icone nome="receipt" tamanho={24} />
                  </span>
                  <span className="residente__texto">
                    <a
                      className="residente__nome residente__abrir"
                      href={rec.ficheiro.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {periodoDoRecibo(rec)}
                    </a>
                    <span className="o-caption">
                      Recibo n.º {rec.numero} · emitido a {data(rec.emitidoEm)}
                    </span>
                  </span>
                  <span className="conta__montante">{euros(rec.valor)}</span>
                  {/* O que se manda é o próprio recibo, como nos documentos:
                      quem recebe é a contabilidade ou as Finanças, e uma
                      ligação para dentro desta app não lhes serve de nada. */}
                  <BotaoDePartilha
                    titulo={`Recibo n.º ${rec.numero}`}
                    texto={`Renda de ${periodoDoRecibo(rec)} · ${euros(rec.valor)}`}
                    url={ligacaoParaCa(rec.ficheiro.url)}
                    nota="Ligação do recibo copiada"
                  />
                  <Icone nome="download" className="residente__seta" />
                </span>
              </div>
            ))}
          </div>
          )}
        </section>
      )}

      {/* Quem ainda não entrou não tem meses, e o vazio de baixo — "este é o
          primeiro mês de contrato" — não lhe é verdade; nem a quem tem o
          contrato revogado antes de começar, que nunca os teve. */}
      {r.situacao !== "porComecar" && !anulado && (
      <section className="o-stack">
        <h2 className="o-overline">Meses individualizados</h2>
        {anteriores.length === 0 ? (
          <p className="o-caption">Este é o primeiro mês de contrato.</p>
        ) : (
          porAno.map(([ano, meses], i) => (
            <div key={ano} className="conta__ano o-stack">
              {/* O cabeçalho do ano só existe quando há mais do que um: num
                  contrato de seis meses, um título "2026" por cima de seis
                  linhas todas de 2026 é ruído. */}
              {porAno.length > 1 && (
                <button
                  type="button"
                  className="conta__ano-cabeca"
                  aria-expanded={anoAberto(ano, i)}
                  onClick={() => alternarAno(ano, i)}
                >
                  <span className="conta__ano-nome">{ano}</span>
                  <span className="o-caption legenda-de-valor">
                    {meses.length} {meses.length === 1 ? "mês" : "meses"} ·{" "}
                    {euros(meses.reduce((soma, p) => soma + Math.round(valorNoBanco(p) * 100), 0) / 100)}
                  </span>
                  <Icone
                    nome={anoAberto(ano, i) ? "chevronUp" : "chevronDown"}
                    className="residente__seta"
                  />
                </button>
              )}
              {(porAno.length === 1 || anoAberto(ano, i)) && (
                <div className="residente__lista o-stagger o-stagger--fade">
                  {/* O cartão inteiro é o alvo, como em todas as listas da app:
                      abre o comprovativo do mês e, quando já exista, o recibo
                      de renda que o cobre. */}
                {meses.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="o-card o-card--interactive residente__alvo conta__linha"
                    onClick={() => setAVer(p)}
                  >
                    <span className="o-card__body residente__item">
                      <span className="residente__icone">
                        <Icone nome="receipt" tamanho={24} />
                      </span>
                      <span className="residente__texto">
                        <span className="residente__nome">
                          {nomeDoMes(p.mes)} de {p.mes.slice(0, 4)}
                        </span>
                        {/* O valor vai na linha de baixo, com a data, e não numa
                            coluna à direita: numa lista de rendas o número é
                            sempre o mesmo, e a coluna só servia para espremer o
                            nome do mês em ecrã estreito. */}
                        <span className="o-caption">
                          <span className="conta__montante">{euros(valorNoBanco(p))}</span>
                          {/* O que entrou no banco, ou o que falta entrar; o retido na
                              fonte pela empresa diz-se ao lado, que não é dívida; num mês por
                              pagar ainda não se reteve, e diz-se "a reter". */}
                          {p.retidoNaFonte
                            ? ` · ${euros(p.retidoNaFonte)} ${p.estado === "pago" ? "retidos" : "a reter"} na fonte`
                            : ""}
                          {/* Coberta em parte pela caução: o valor é o resto, que
                              é o que falta (o "por regularizar" do fim). */}
                          {p.cobertoPelaCaucao !== undefined ? ` · a caução cobriu ${euros(p.cobertoPelaCaucao)}` : ""}
                          {p.acertoDeConsumos ? " · com acerto de consumos" : ""}
                          {/* A data sai no telemóvel: numa linha estreita é o que
                              menos se procura — quem abre a lista quer o mês, o
                              valor e o documento — e está no comprovativo, a um
                              toque. "Por regularizar" fica sempre: não é detalhe,
                              é o estado. */}
                          {p.estado === "pago" && p.data
                            ? (
                              <span className="conta__data">
                                {" · "}{p.abatidoNaCaucao ? "paga com a caução" : daEmpresa ? "paga pela empresa" : "recebida"} a {data(p.data)}
                              </span>
                            )
                            : " · por regularizar"}
                        </span>
                      </span>
                      <EstadoDaRenda pagamento={p} />
                      {/* A seta sozinha dizia que se abria alguma coisa, não dizia
                          o quê. A palavra diz, e diz a verdade de cada mês: só há
                          recibo onde o senhorio já o emitiu, e num mês por pagar
                          não há comprovativo nenhum. */}
                      <span className="conta__ver">
                        {reciboDoMes(p.mes, r.recibos)
                          ? "Ver recibo"
                          : p.estado === "pago" ? "Ver comprovativo" : "Ver detalhe"}
                        <Icone nome="chevronRight" tamanho={16} />
                      </span>
                    </span>
                  </button>
                ))}
                </div>
              )}
            </div>
          ))
        )}
      </section>
      )}

      {r.situacao !== "terminado" && (
        <CaucaoDoResidente contrato={r.contrato} daEmpresa={daEmpresa} anulado={anulado} rendasPorPagar={rendasPorPagar} rendasPorVir={rendasPorVir} {...r.caucao} />
      )}

      {aPagar && (
        <FolhaDePagamento
          aberta
          aoFechar={() => setAPagar(null)}
          pagamento={aPagar}
          conta={r.contaDaRenda}
          diaDeVencimento={r.regrasDePagamento.diaDeVencimento}
          unidade={r.unidade}
          casa={r.casa.nome}
          pagaPelaEmpresa={daEmpresa}
        />
      )}

      <FolhaDeRecibo
        pagamento={aVer}
        recibo={aVer ? reciboDoMes(aVer.mes, r.recibos) : undefined}
        unidade={r.unidade}
        casa={r.casa.nome}
        rendaMensal={r.contrato.rendaHabitacional}
        pagaPelaEmpresa={daEmpresa}
        aoFechar={() => setAVer(null)}
      />
    </Pagina>
  );
}


/** O estado de uma renda, sempre com a palavra: a cor sozinha não diz nada a
 *  quem não a distingue, e aqui o que está em causa é dinheiro. */
function EstadoDaRenda({ pagamento }: { pagamento?: { estado: EstadoPagamento } }) {
  if (!pagamento) return <span className="o-badge">Sem registo</span>;
  if (pagamento.estado === "pago") return <span className="o-badge o-badge--success">Paga</span>;
  if (pagamento.estado === "atraso") return <span className="o-badge o-badge--danger">Em atraso</span>;
  return <span className="o-badge o-badge--warning">Por pagar</span>;
}

/** A caução, por escrito: o valor, quando entrou, e, depois da saída, a
 *  liquidação — cada parcela com o que a caução cobriu dela, o congelado para
 *  os consumos e até quando, o acerto, o que se devolve e o que já voltou, e o
 *  que fica em dívida. As contas são as da gestão (`contasDaCaucao`), e esta
 *  página só as escreve. Nada aqui se muda: a caução regista-a e liquida-a a
 *  gestão, e quem a vê fala com ela.
 *
 *  **Duas devoluções, cada uma com o seu prazo**, como o PDF da liquidação: o
 *  resto da caução depois das parcelas e do congelado, até ao dia da
 *  liquidação (10.7 do regulamento de quarto, 15.3 da casa inteira); e, feito o
 *  acerto, o que sobrou do congelado, que só se deve depois de apurada a
 *  factura (10.6) — e por isso não leva o prazo da primeira.
 *
 *  **A dívida que fica fora das rendas** (os danos, a cláusula penal, o
 *  pré-aviso, os consumos acima do congelado) diz-se aqui, e, paga, o dia; as
 *  rendas que a caução não cobriu ficam nos meses delas, por pagar. */
function CaucaoDoResidente({
  contrato, daEmpresa, anulado, rendasPorPagar, rendasPorVir, estado, contas, passouEm, passaEm,
}: {
  contrato: Contrato;
  /** Num contrato com uma empresa arrendatária, a caução pagou-a a empresa, e é
   *  a ela que se devolve (caderno da empresa arrendatária, decisões 7 e 8);
   *  o que fica em dívida é dela. */
  daEmpresa: boolean;
  /** Revogado antes de começar: não houve saída nem vistoria. */
  anulado: boolean;
  /** Das rendas que a liquidação pôs na caução, o que ainda está por pagar. */
  rendasPorPagar: number;
  /** As rendas da liquidação de meses que ainda não chegaram à lista (a renda até
   *  ao dia de efeito, depois das chaves), com o que a caução não cobriu. */
  rendasPorVir: { mes: string; valor: number }[];
  estado: EstadoDaCaucao;
  contas: ContasDaCaucao | null;
  passouEm: string | null;
  /** Com a renovação já assinada, o dia em que a caução passa para ela. */
  passaEm: string | null;
}) {
  const cent = (v: number) => Math.round(v * 100);
  if (cent(contrato.caucao) <= 0) {
    return <Seccao titulo="Caução" nivel={2} linhas={[{ rotulo: "Valor", valor: "Sem caução" }]} />;
  }
  /* Os rótulos são a chave das linhas, e não se repetem: uma parcela com o
     nome de outra, ou duas devoluções no mesmo dia, levam o número. */
  const linhas: { rotulo: string; valor: string }[] = [];
  const vistos = new Map<string, number>();
  const juntar = (rotulo: string, valor: string) => {
    const n = (vistos.get(rotulo) ?? 0) + 1;
    vistos.set(rotulo, n);
    linhas.push({ rotulo: n > 1 ? `${rotulo} (${n})` : rotulo, valor });
  };
  juntar("Valor", euros(contrato.caucao));
  if (daEmpresa) juntar("Quem a pagou", "A empresa, a quem se devolve");
  /* Numa renovação, a do contrato anterior passou no dia em que esta começou;
     revogada antes de começar, voltou para ele. */
  const voltou = Boolean(contrato.cessacao?.caucaoVoltou);
  juntar("Entrou", passouEm
    ? `Passou do contrato anterior a ${dia(passouEm)}`
    : voltou ? "Voltou ao contrato anterior"
      : contrato.caucaoRecebidaEm ? dia(contrato.caucaoRecebidaEm) : "Por confirmar");
  const l = contrato.liquidacao;
  if (voltou && !l) {
    return (
      <Seccao titulo="Caução" nivel={2} linhas={linhas}>
        <Nota>
          A renovação não chegou a começar, e a caução, que tinha passado do contrato anterior, voltou para ele: é por
          ele que se devolve, no fim.
        </Nota>
      </Seccao>
    );
  }

  /* Sem liquidação: antes da saída, o que acontece a ela; depois, ou já voltou
     (como se registava antes da liquidação), ou está à espera dela. */
  if (!contas || !l) {
    /* Com a renovação já assinada, a caução não volta: passa para o contrato
       renovado no dia em que ele começa, e é a dele que se devolve no fim. */
    if (passaEm && estado !== "devolvida") {
      juntar("Passa para a renovação", dia(passaEm));
      return (
        <Seccao titulo="Caução" nivel={2} linhas={linhas}>
          <Nota>
            {daEmpresa ? "A empresa assinou" : "Assinou"} a renovação do contrato: a caução passa para ela
            a {dia(passaEm)}, e não se devolve agora. Devolve-se{daEmpresa ? " à empresa" : ""} no fim do contrato
            renovado, depois da saída e da vistoria.
          </Nota>
        </Seccao>
      );
    }
    const devolvida = contrato.caucaoDevolvida;
    if (devolvida && estado === "devolvida") {
      const retida = caucaoRetida(contrato);
      juntar(`Devolvida a ${dia(devolvida.data)}`, euros(devolvida.valor));
      if (retida > 0) juntar("Retida", euros(retida));
      if (retida > 0 && devolvida.motivo) juntar("Motivo", devolvida.motivo);
    }
    const porConfirmar = !contrato.caucaoRecebidaEm && (estado === "porConfirmar" || estado === "porReceber");
    const nota = estado === "devolvida"
      ? null
      : [
        porConfirmar
          ? daEmpresa
            ? "A gestão ainda não registou que a caução entrou. Quem a paga é a empresa, e é ela que mostra o "
              + "comprovativo da transferência."
            : "A gestão ainda não registou que a caução entrou. Se já a pagou, mostre-lhe o comprovativo da transferência."
          : null,
        anulado
          ? `O contrato não chegou a começar, e a caução devolve-se${daEmpresa ? " à empresa" : ""}: a gestão faz a `
            + "conta, e o que se retiver vem discriminado por escrito."
          : estado === "porDevolver" || estado === "porConfirmar"
          ? "O contrato acabou e a caução está por liquidar: a gestão faz a conta depois da vistoria de saída, e o "
            + `que se retiver vem discriminado por escrito${daEmpresa ? " à empresa, a quem se devolve o resto" : ""}.`
          : `Devolve-se${daEmpresa ? " à empresa" : ""} depois da saída e da vistoria, menos o que houver a acertar, `
            + "com cada valor retido discriminado por escrito.",
      ].filter(Boolean).join(" ");
    return (
      <Seccao titulo="Caução" nivel={2} linhas={linhas}>
        {nota && <Nota>{nota}</Nota>}
      </Seccao>
    );
  }

  /* A liquidação, pela ordem em que se lê: quando, o que se reteve — cada
     parcela com o que a caução cobriu dela —, o congelado e o acerto dele, o
     que se devolve e o que já voltou, e o que fica em dívida. */
  juntar("Liquidada a", dia(l.liquidadaEm));
  for (const { parcela, coberto } of contas.cobertas) {
    juntar(parcela.descricao, cent(coberto) < cent(parcela.valor)
      ? `${euros(coberto)} de ${euros(parcela.valor)}`
      : euros(coberto));
  }
  if (cent(contas.congelado) > 0) {
    juntar("Congelado para os consumos", l.congeladoAte && contas.congeladoPorAcertar
      ? `${euros(contas.congelado)} até ${dia(l.congeladoAte)}`
      : euros(contas.congelado));
  }
  for (const a of l.acertos) juntar(`Consumos no acerto de ${dia(a.em)}`, euros(a.excedente));
  /* A primeira devolução, com o prazo dela enquanto não estiver feita; e o que
     sobrou do congelado depois do acerto, sem esse prazo. As devoluções contam
     pela ordem: primeiro esta, depois a do congelado. */
  const agora = cent(contas.caucao) - cent(contas.retido) - cent(contas.congelado);
  const doCongelado = l.acertos.some((a) => a.liberta) ? cent(contas.congelado) - cent(contas.excedenteCoberto) : 0;
  const aMenos = Math.max(0, -cent(contas.excedenteDosAcertos));
  juntar("A devolver", l.devolverAte && agora > 0 && cent(contas.devolvido) < agora
    ? `${euros(agora / 100)} até ${dia(l.devolverAte)}`
    : euros(agora / 100));
  if (doCongelado > 0) juntar("A devolver do valor congelado", euros(doCongelado / 100));
  if (aMenos > 0) juntar("A devolver dos consumos pagos a mais", euros(aMenos / 100));
  for (const d of contrato.devolucoes ?? []) juntar(`Devolvido a ${dia(d.data)}`, euros(d.valor));
  if (cent(contas.falta) > 0 && (contrato.devolucoes ?? []).length > 0) juntar("Falta devolver", euros(contas.falta));
  /* O que fica em dívida: fora das rendas, aqui, com o dia em que se pagou; as
     rendas que a caução não cobriu, à parte, que se pagam nos meses delas. */
  const dividaDasRendas = cent(contas.emDivida) - cent(contas.dividaForaDasRendas);
  if (cent(contas.dividaForaDasRendas) > 0) {
    for (const d of (contrato.dividasPagas ?? []).filter((x) => x.origem === "saida")) {
      /* Um acerto com os consumos pagos a mais não é dinheiro que entrou: diz-se. */
      juntar(d.compensa ? `Acertada com os consumos a ${dia(d.data)}` : `Dívida paga a ${dia(d.data)}`, euros(d.valor));
    }
    if (cent(contas.dividaPorPagar) > 0) juntar("Fica em dívida", euros(contas.dividaPorPagar));
  }
  if (dividaDasRendas > 0) juntar("Rendas que a caução não cobriu", euros(dividaDasRendas / 100));

  return (
    <Seccao titulo="Caução" nivel={2} linhas={linhas}>
      {contas.congeladoPorAcertar && (
        <Nota>
          {euros(contas.congelado)} ficam congelados para os consumos que ainda não foram facturados
          {l.congeladoAte ? `, até ${dia(l.congeladoAte)}` : ""}. Quando os meses que faltam fecharem, a gestão faz o
          acerto e devolve o que sobrar{daEmpresa ? " à empresa" : ""}.
        </Nota>
      )}
      {(cent(contas.dividaPorPagar) > 0 || cent(rendasPorPagar) > 0 || rendasPorVir.length > 0) && (
        <Nota tom="aviso">
          {`A caução não chegou para tudo: ${juntarFrases([
            cent(contas.dividaPorPagar) > 0 ? `ficam ${euros(contas.dividaPorPagar)} em dívida, que se pagam à parte` : null,
            cent(rendasPorPagar) > 0
              ? `${euros(rendasPorPagar)} de rendas estão por pagar, nos meses delas, na lista das rendas`
              : null,
            rendasPorVir.length > 0
              ? `${rendasPorVir.map((x) => `${euros(x.valor)} da renda de ${nomeDoMes(x.mes).toLowerCase()}`).join(" e ")}, `
                + `que ${rendasPorVir.length === 1 ? "se paga quando o mês chegar" : "se pagam quando os meses chegarem"}`
              : null,
          ])}. ${daEmpresa ? "É a empresa que os paga, e é com ela que a gestão o combina." : "Fale com a gestão para combinar como."}`}
        </Nota>
      )}
      {/* Acertada, e sem rendas da liquidação por pagar: com elas, a nota de
          cima diz o que falta, e "nada a pagar" contradizia-a. */}
      {contas.fechada && cent(rendasPorPagar) === 0 && rendasPorVir.length === 0 && (
        <Nota>A caução está acertada: não há mais nada a devolver nem a pagar dela.</Nota>
      )}
    </Seccao>
  );
}

/** "a, b e c", sem as que faltam. */
function juntarFrases(partes: (string | null)[]): string {
  const ha = partes.filter((p): p is string => Boolean(p));
  return ha.length <= 1 ? (ha[0] ?? "") : `${ha.slice(0, -1).join(", ")} e ${ha[ha.length - 1]}`;
}
