import { useId, useRef, useState } from "react";
import { Folha } from "./Folha";
import { BarraDePassos } from "./BarraDePassos";
import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { CampoDoFormulario } from "./CampoDoFormulario";
import { Linhas, Seccao, devedorDaEmpresa } from "./Fichas";
import type { Linha } from "./Fichas";
import { Nota } from "./Nota";
import { ComSufixo, Pilulas } from "./PecasDosCampos";
import { OQueSeFez } from "./FichaDaUnidade";
import { BotaoDeAcertar, FolhaDoAcertoDaCaucao, podeAcertar } from "./AcertoDaCaucao";
import { PartilhaDaLiquidacao } from "./PartilhaDaLiquidacao";
import { Icone } from "../lib/Icone";
import { euros, nomeDoMes } from "../lib/formato";
import { acabouEm, fimEfectivo, jaAcabou, valorNoBanco } from "../dados/seed";
import type {
  Contrato, Devolucao, Liquidacao, Pagamento, PagamentoDeDivida, ParcelaDaCaucao, TipoDaParcela,
} from "../dados/seed";
import type { LinhaDeContrato, VistaDaGestao } from "../gestao/dados";
import { nomesDosTitulares } from "../gestao/contratos";
import { dia } from "../gestao/quartos";
import { mesesPorFecharDoContrato } from "../gestao/mesesDeConsumos";
import {
  PARCELAS_DE_RENDA, abatimentosDaCaucao, acertoDasDividas, caucaoPassouNaRenovacao, consumosPorAcertar, contasDaCaucao,
  dividaDeConsumos, receitasDaLiquidacao, rendasNaLiquidacao,
} from "../contratos/caucao";
import type { ContasDaCaucao, ParcelaCoberta } from "../contratos/caucao";
import {
  avisoDoCongelado, congeladoPassaO106, congeladoProposto, lerLiquidacao, mesesDosConsumos, parcelaDaRendaQueNaoEntrou,
  propostaDaLiquidacao, rendasPresumidas,
} from "../contratos/liquidacao";
import type { LiquidacaoEscrita, LiquidacaoLida, ParcelaEscrita, PropostaDaLiquidacao } from "../contratos/liquidacao";
import {
  advertenciaDoQuarto, eAdvertenciaDoQuarto, eDia,
} from "../contratos/cessacao";
import type { TextosDoContrato } from "../contratos/cessacao";
import {
  acertarAsDividas, desfazerAcerto, desfazerDevolucao, desfazerPagamentoDeDivida, fazerAcertoDoCongelado,
  liquidarCaucao, manterCongelado, recomecarCaucao, registarCaucaoRecebida, registarDevolucao, registarPagamentoDeDivida,
} from "../contratos/terminar";
import type { Feito } from "../contratos/terminar";
import { eurosParaEscrever, lerEuros } from "../contratacao/preparacao";

/** A caução de um contrato, na ficha dele (caderno
 *  `docs/cadernos/2026-10-12-terminar-e-renovar.md`, secção 4): o dia em que
 *  entrou, a liquidação parcela a parcela, o valor congelado para os consumos e
 *  o acerto dele, e as devoluções. **A liquidação faz-se só aqui.**
 *
 *  As contas são as de `contratos/caucao.ts` (`contasDaCaucao`), em cêntimos
 *  inteiros, e as recusas as da base, que confere tudo outra vez: cada acção
 *  aparece só quando a base a deixa fazer — liquida-se depois da saída
 *  registada, ou de o contrato acabar, e com o dia da caução registado; a
 *  liquidação não se desfaz com devoluções nem com a dívida dada por paga; o
 *  acerto não se desfaz depois de devolvido o que ele libertou; o dia da caução
 *  não muda depois de liquidada.
 *
 *  É uma secção da ficha e não se eleva; as devoluções são itens de uma lista,
 *  e elevam-se (regra 6). O que se fez diz-se numa frase por cima de tudo
 *  (`OQueSeFez`), como no cartão do contrato. */

const cent = (v: number) => Math.round(v * 100);
const emEuros = (c: number) => c / 100;

/** "Setembro de 2026", com a maiúscula da interface (`lib/formato.ts`). */
const mesPorExtenso = (mes: string) => `${nomeDoMes(mes)} de ${mes.slice(0, 4)}`;

/** Uma lista por palavras: "a, b e c". */
const juntar = (partes: readonly string[]) =>
  partes.length <= 1 ? partes.join("") : `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}`;

/** O fundamento de uma parcela por extenso: a cláusula ("13.3 e 15.3" é do
 *  contrato; o que já diz de onde é fica como está), ou o motivo escrito. */
function fundamentoDe(p: Pick<ParcelaDaCaucao, "base" | "motivo">): string {
  if (p.base) return /contrato|regulamento/.test(p.base) ? p.base : `${p.base} do contrato`;
  return p.motivo ? `Motivo: ${p.motivo}` : "";
}

/** De onde vem a regra de que o que passa a caução se paga à parte: o 10.5 do
 *  regulamento de quarto, o 15.4 do contrato de casa inteira; nada com um
 *  modelo próprio, cujas cláusulas a app não conhece. */
function clausulaDaDivida(t: TextosDoContrato): string | null {
  if (t.tipo === "quarto") return t.regulamentoDaHooses ? "10.5 do regulamento" : null;
  return t.contratoDaHooses ? "15.4 do contrato" : null;
}

/** De onde vem o prazo da devolução: o 10.7 do regulamento de quarto, o 15.3 da
 *  casa inteira. */
function clausulaDoPrazo(t: TextosDoContrato): string | null {
  if (t.tipo === "quarto") return t.regulamentoDaHooses ? "10.7 do regulamento" : null;
  return t.contratoDaHooses ? "15.3 do contrato" : null;
}

/** Se o valor congelado tem o 10.6 do regulamento de quarto por trás. */
const temO106 = (t: TextosDoContrato) => t.tipo === "quarto" && t.regulamentoDaHooses;

/** O que as parcelas pedem para lá da caução, em euros, partido: o das rendas
 *  de um mês, que se deve nesse mês e se marca nas Receitas quando entra
 *  (`rendasNaLiquidacao`), e o resto, que se paga à parte e se dá por pago na
 *  ficha (`Liquidacao.dividaPagaEm`). */
type DividasDasParcelas = { rendas: number; fora: number; total: number };

function dividasDasParcelas(cobertas: readonly ParcelaCoberta[]): DividasDasParcelas {
  let rendas = 0;
  let fora = 0;
  for (const { parcela, coberto } of cobertas) {
    const falta = cent(parcela.valor) - cent(coberto);
    if (parcela.tipo === "renda" && parcela.mes) rendas += falta;
    else fora += falta;
  }
  return { rendas: emEuros(rendas), fora: emEuros(fora), total: emEuros(rendas + fora) };
}

function fraseDaDivida(d: DividasDasParcelas, textos: TextosDoContrato) {
  const clausula = clausulaDaDivida(textos);
  const aParte = `à parte${clausula ? ` (${clausula})` : ""}`;
  if (cent(d.rendas) === 0) {
    return `As parcelas passam a caução em ${euros(d.total)}: essa parte fica em dívida e paga-se ${aParte}.`;
  }
  if (cent(d.fora) === 0) {
    return `As parcelas passam a caução em ${euros(d.total)}, nas rendas: o que a caução não cobre de cada renda fica `
      + "em dívida nesse mês, e marca-se nas Receitas quando entrar.";
  }
  return `As parcelas passam a caução em ${euros(d.total)}: ${euros(d.rendas)} das rendas, que ficam em dívida nos `
    + `meses delas e se marcam nas Receitas quando entrarem, e ${euros(d.fora)} que se pagam ${aParte}.`;
}

/** Quanto da parcela a caução cobre, por palavras, quando não a cobre toda. */
function textoDaCobertura(parcela: Pick<ParcelaDaCaucao, "valor">, coberto: number): string | null {
  const falta = cent(parcela.valor) - cent(coberto);
  if (falta <= 0) return null;
  if (cent(coberto) === 0) return "Em dívida";
  return `${euros(coberto)} da caução, ${euros(emEuros(falta))} em dívida`;
}

type QualFolha = "recebida" | "liquidar" | "acerto" | "manter" | "devolucao" | "divida" | "desfazer" | "acertar";

/** A secção "A caução", num cartão da ficha do contrato. Só num contrato com
 *  caução: a ficha não a monta quando a caução é zero. */
export function CaucaoDoContrato({ linha, gestao, textos }: {
  linha: LinhaDeContrato;
  gestao: VistaDaGestao;
  /** De que textos se lêem as regras do fim (`textosDoContrato`). */
  textos: TextosDoContrato;
}) {
  const [aberta, setAberta] = useState<QualFolha | null>(null);
  /* A frase do que se fez e a recusa de um gesto sem folha, deste contrato:
     saltar para a ficha de outro não as leva. */
  const [feito, setFeito] = useState<{ contratoId: string; frase: string } | null>(null);
  const [recusa, setRecusa] = useState<{ contratoId: string; razao: string } | null>(null);

  const { contrato: c, renovadoPor } = linha;
  /* Num contrato com uma empresa arrendatária, a caução pagou-a ela, e é a ela
     que se devolve, como o dinheiro que entrou a mais; o que fica em dívida é
     dela (caderno da empresa arrendatária, decisão 7). */
  const comEmpresa = linha.empresa !== undefined;
  const firma = linha.empresa?.firma ?? "empresa";
  const aQuem = comEmpresa ? "à empresa" : linha.titulares.length > 1 ? "aos inquilinos" : "ao inquilino";
  /* As mensalidades que entraram de meses que a cessação deixou fora do
     contrato não são renda nem caução: devolvem-se à parte, e a liquidação não
     as devolve (`pagasForaDoContrato`). */
  const avisoDasPagasFora = linha.pagasForaDoContrato.length > 0 ? (
    <Nota tom="aviso">{fraseDasPagasFora(linha.pagasForaDoContrato, aQuem)}</Nota>
  ) : null;
  /* A quem é a caução, num contrato com empresa: uma linha no topo da secção,
     pelo estado dela: só se diz que a pagou quando se registou que entrou. */
  const caucaoEntrou = linha.caucao === "recebida" || linha.caucao === "porDevolver" || linha.caucao === "devolvida";
  const linhaDaEmpresa: Linha[] = comEmpresa
    ? [caucaoEntrou
      ? { rotulo: "Pagou-a", valor: `A ${firma}, a quem se ${linha.caucao === "devolvida" ? "devolveu" : "devolve"}` }
      : { rotulo: "Paga-a", valor: `A ${firma}, a quem se devolve` }]
    : [];
  const { hoje } = gestao;
  const l = c.liquidacao;
  const contas = contasDaCaucao(c);
  const frase = feito?.contratoId === c.id ? feito.frase : null;
  const razao = recusa?.contratoId === c.id ? recusa.razao : null;

  const fechar = () => setAberta(null);
  const dizer = (texto: string) => {
    setFeito({ contratoId: c.id, frase: texto });
    setRecusa(null);
  };
  const abrir = (qual: QualFolha) => {
    setRecusa(null);
    setAberta(qual);
  };
  /* Os gestos sem folha — desfazer o acerto, desfazer uma devolução —: a recusa
     da base fica numa nota na secção. */
  async function gesto(fazer: () => Promise<Feito>, texto: string) {
    const r = await fazer();
    if (!r.ok) {
      setRecusa({ contratoId: c.id, razao: r.razao });
      return;
    }
    dizer(texto);
  }

  const recebida = Boolean(c.caucaoRecebidaEm);
  /* Numa renovação a caução passa para o contrato novo, ao assinar, e não se
     liquida (secções 4 e 5). Uma que não passou — já liquidada, ou a nova
     diferente dela — liquida-se como as outras. */
  const passou = Boolean(renovadoPor && caucaoPassouNaRenovacao(c, renovadoPor));
  /* Do lado da renovação: a caução que passou do anterior não entrou à parte, e
     o dia é o do início (a base recusa outro); e numa renovação revogada antes
     de começar, voltou para ele (`Cessacao.caucaoVoltou`), e não há nada a
     registar nem a liquidar aqui. */
  const passouParaEsta = Boolean(linha.renova && caucaoPassouNaRenovacao(linha.renova, c));
  const voltou = Boolean(c.cessacao?.caucaoVoltou) && !recebida;
  /* Um destino escrito sem liquidação — nas Receitas, ou no exemplo —: a caução
     já está arrumada, e liquidá-la por cima era ter duas contas dela. */
  const destinoSemLiquidacao = !l && Boolean(c.caucaoDevolvida);
  /* O acerto simples é a porta principal; a liquidação parcela a parcela fica ao
     lado, para quando se quer a discriminação com as cláusulas. */
  const acertavel = podeAcertar(linha, hoje);
  const notaDaGestao = [c.caso?.motivo, c.caso?.nota].filter(Boolean).join(". ");
  /* Num contrato que não chegou a começar, acabou quando se revogou, e não na
     véspera do início, que pode estar semanas à frente: o mesmo critério do
     estado da caução, que a põe por devolver desde a revogação. */
  const acabou = jaAcabou(c, hoje);
  const podeLiquidar = !l && !passou && !voltou && !destinoSemLiquidacao && (Boolean(c.saida) || acabou);
  /* Os consumos dos meses fechados que esperam pela caução, e os meses do
     contrato ainda por fechar (caderno das contas do excedente, decisão 13). */
  const porAcertar = consumosPorAcertar(c);
  const mesesPorFechar = mesesPorFecharDoContrato(c, gestao.consumosDaCasa(linha.casa.id)?.meses ?? [], linha.casa.acertoDesde);

  /* As folhas vão sempre no mesmo sítio, o primeiro filho da secção, nos dois
     ramos: quando a liquidação chega ou sai — gravada aqui, ou pelo Realtime de
     outro aparelho —, a secção troca de ramo, e uma folha noutro sítio
     desmontava-se a meio, aberta, e montava-se outra do princípio. São modais na
     camada de cima: o sítio no DOM não se vê. */
  const folhas = (
    <>
      <FolhaDaCaucaoRecebida
        aberta={aberta === "recebida"}
        aoFechar={fechar}
        linha={linha}
        hoje={hoje}
        aoFeito={dizer}
      />
      <FolhaDaLiquidacao
        aberta={aberta === "liquidar"}
        aoFechar={fechar}
        linha={linha}
        textos={textos}
        hoje={hoje}
        consumos={{ porAcertar: porAcertar.valor, meses: porAcertar.meses, mesesPorFechar }}
        aoLiquidar={dizer}
      />
      <FolhaDoAcerto
        aberta={aberta === "acerto"}
        aoFechar={fechar}
        linha={linha}
        gestao={gestao}
        aoFeito={dizer}
      />
      <FolhaDeManter
        aberta={aberta === "manter"}
        aoFechar={fechar}
        contrato={c}
        textos={textos}
        hoje={hoje}
        aoFeito={dizer}
      />
      <FolhaDaDevolucao
        aberta={aberta === "devolucao"}
        aoFechar={fechar}
        contrato={c}
        hoje={hoje}
        aoFeito={dizer}
      />
      <FolhaDoPagamentoDaDivida
        aberta={aberta === "divida"}
        aoFechar={fechar}
        linha={linha}
        origem="saida"
        textos={textos}
        hoje={hoje}
        aoFeito={dizer}
      />
      <FolhaDeDesfazerALiquidacao
        aberta={aberta === "desfazer"}
        aoFechar={fechar}
        contratoId={c.id}
        devolucoes={c.devolucoes?.length ?? 0}
        aoDesfazer={dizer}
      />
      <FolhaDoAcertoDaCaucao aberta={aberta === "acertar"} aoFechar={fechar} linha={linha} hoje={hoje} aoFeito={dizer} />
    </>
  );

  /* --- Sem liquidação ------------------------------------------------------------- */
  if (!l || !contas) {
    const devolvida = c.caucaoDevolvida;
    const linhas: Linha[] = [
      { rotulo: "Valor", valor: euros(c.caucao) },
      ...linhaDaEmpresa,
      passouParaEsta
        ? { rotulo: c.inicio > hoje ? "Passa do contrato anterior a" : "Passou do contrato anterior a", valor: dia(c.inicio) }
        : voltou
          ? { rotulo: "Entrou a", valor: "Voltou ao contrato anterior" }
          : { rotulo: "Entrou a", valor: c.caucaoRecebidaEm ? dia(c.caucaoRecebidaEm) : "Por registar" },
      ...(devolvida
        ? [passou
          ? { rotulo: "Passou à renovação a", valor: dia(devolvida.data) }
          : { rotulo: devolvida.motivo ? "Registada a" : "Devolvida a", valor: `${dia(devolvida.data)} · ${euros(devolvida.valor)}` }]
        : []),
    ];
    return (
      <Seccao nivel={2} titulo="A caução" linhas={linhas}>
        {folhas}
        <OQueSeFez frase={frase} />
        {avisoDasPagasFora}
        {voltou && (
          <Nota>
            A renovação não chegou a começar, e a caução, que tinha passado do contrato anterior, voltou para ele: é lá
            que se liquida.
          </Nota>
        )}
        {!recebida && !voltou && (
          linha.caucao === "porConfirmar" ? (
            <Nota tom="aviso">
              O contrato acabou a {dia(acabouEm(c))} e não se registou o dia em que a caução entrou. Ao acertá-la,
              dá-se por recebida no início do contrato.
            </Nota>
          ) : (
            <Nota>Registe o dia em que a caução entrou: sem ele, não se liquida à saída.</Nota>
          )
        )}
        {passou && <Nota>A caução passou para o contrato que renova este, e não se liquida.</Nota>}
        {destinoSemLiquidacao && !passou && devolvida?.motivo && <Nota>{devolvida.motivo}</Nota>}
        {notaDaGestao && <Nota>Só para si: {notaDaGestao}</Nota>}
        {!podeLiquidar && !passou && !voltou && !destinoSemLiquidacao && c.cessacao && !c.saida && (
          <Nota>
            Liquida-se depois de registada a saída, ou quando o contrato acabar, a {dia(fimEfectivo(c))}.
          </Nota>
        )}
        {razao && <Nota tom="alerta">{razao}</Nota>}
        <div className="editar-casa__accoes">
          {acertavel && (
            <BotaoDeAcertar
              aoAbrir={() => abrir("acertar")}
              rotulo={destinoSemLiquidacao ? "Corrigir o acerto" : "Acertar a caução"}
            />
          )}
          {podeLiquidar && recebida && (
            <button type="button" className="o-btn o-btn--secondary o-btn--sm" onClick={() => abrir("liquidar")}>
              Liquidação detalhada
            </button>
          )}
          {!recebida && !voltou && (
            <button type="button" className="o-btn o-btn--secondary o-btn--sm" onClick={() => abrir("recebida")}>
              <Icone nome="check" tamanho={16} />
              Registar a caução recebida
            </button>
          )}
          {recebida && !destinoSemLiquidacao && !passouParaEsta && (
            <button type="button" className="o-btn o-btn--secondary o-btn--sm" onClick={() => abrir("recebida")}>
              <Icone nome="calendar" tamanho={16} />
              Mudar o dia
            </button>
          )}
        </div>
      </Seccao>
    );
  }

  /* --- Com liquidação ------------------------------------------------------------- */
  const linhas: Linha[] = [
    { rotulo: "Valor", valor: euros(c.caucao) },
    ...linhaDaEmpresa,
    ...(c.caucaoRecebidaEm ? [{ rotulo: "Entrou a", valor: dia(c.caucaoRecebidaEm) }] : []),
    { rotulo: "Liquidada a", valor: dia(l.liquidadaEm) },
    ...(contas.fechada && contas.fechadaEm ? [{ rotulo: "Fechada a", valor: dia(contas.fechadaEm) }] : []),
  ];
  const dividas = dividasDasParcelas(contas.cobertas);
  /* O resto de uma renda que a caução não cobriu marca-se nas Receitas quando
     entra: depois de todas pagas, a nota de que ficam em dívida já não diz nada. */
  const rendasPorPagar = [...rendasNaLiquidacao(c)].some(([mes, r]) =>
    cent(r.coberto) < cent(r.valor) && linha.pagamentos.find((p) => p.mes === mes)?.estado !== "pago");
  /* O prazo da devolução (10.7, 15.3) é o da primeira: o resto da caução depois
     das parcelas e do congelado. O que sobra do congelado depois do acerto
     devolve-se à parte, sem esse prazo. */
  const primeira = Math.max(0, cent(contas.caucao) - cent(contas.retido) - cent(contas.congelado));
  const liberta = l.acertos.some((a) => a.liberta);
  const doCongelado = liberta ? Math.max(0, cent(contas.congelado) - cent(contas.excedenteCoberto)) : 0;
  /* Os consumos que os acertos deram a menos: devolvem-se com a caução. */
  const aMenos = Math.max(0, -cent(contas.excedenteDosAcertos));
  const faltaDaPrimeira = Math.max(0, primeira - cent(contas.devolvido));
  const prazoDaDevolucaoPassou = Boolean(l.devolverAte && l.devolverAte < hoje && faltaDaPrimeira > 0);
  const clausulaDoPrazoDaDevolucao = clausulaDoPrazo(textos);
  /* Um pagamento da dívida da saída tranca a liquidação: a base não a desfaz
     sem desfazer primeiro os pagamentos; e o bloco da dívida aparece sempre que
     os há, para se poderem desfazer. */
  const pagosDaSaida = (c.dividasPagas ?? []).filter((d) => d.origem === "saida");
  const dividaPaga = pagosDaSaida.length > 0;
  /* O resto de uma renda coberta em parte, marcado recebido: sem a liquidação,
     a marca contava o mês inteiro (`desfazer_liquidacao` recusa-o). */
  const restoMarcado = linha.pagamentos.find((p) =>
    p.cobertoPelaCaucao !== undefined && !p.tambemNaCaucao && p.data && !p.abatidoNaCaucao);
  /* Sem os acertos do congelado, o que passava dele deixa de ser dívida de
     consumos: um pagamento dela já registado tranca a liquidação, como a base
     recusa (`desfazer_liquidacao`). */
  const consumosPagos = (c.dividasPagas ?? []).some((d) => d.origem === "consumos" && d.valor > 0)
    && cent(dividaDeConsumos({ ...c, liquidacao: { ...l, acertos: [] } }).saldo) < 0;

  return (
    <Seccao nivel={2} titulo="A caução" linhas={linhas}>
      {folhas}
      <OQueSeFez frase={frase} />
      {avisoDasPagasFora}

      <section className="o-stack caucao__bloco">
        <h3 className="o-overline">O que se retém</h3>
        {l.parcelas.length === 0
          ? <p className="o-caption">Não se retém nada da caução.</p>
          : <ContaDasParcelas cobertas={contas.cobertas} retido={contas.retido} divida={dividas.total} />}
        {/* A dívida fora das rendas diz-se no bloco dela, com o que se faz; aqui
            só quando há rendas por explicar. */}
        {dividas.rendas > 0 && rendasPorPagar && <Nota tom="aviso">{fraseDaDivida(dividas, textos)}</Nota>}
      </section>

      {(contas.congelado > 0 || l.acertos.length > 0 || (porAcertar.lancamentos.length > 0 && !c.caso?.semConsumos)) && (
        <OCongelado
          contrato={c}
          contas={contas}
          textos={textos}
          hoje={hoje}
          mesesPorFechar={mesesPorFechar}
          aoAcertar={() => abrir("acerto")}
          aoManter={() => abrir("manter")}
          aoDesfazerOAcerto={() => gesto(
            () => desfazerAcerto(c.id),
            "Acerto desfeito: os consumos dele voltam a esperar pela caução.",
          )}
        />
      )}

      {(contas.dividaForaDasRendas > 0 || dividaPaga) && (
        <ADivida
          contrato={c}
          contas={contas}
          textos={textos}
          devedor={devedorDaEmpresa(linha.empresa)}
          aoRegistar={() => abrir("divida")}
          aoDesfazer={(d) => gesto(
            () => desfazerPagamentoDeDivida(d.id),
            d.compensa
              ? FRASE_DO_ACERTO_DESFEITO(d.valor)
              : `Pagamento de ${euros(d.valor)} desfeito: volta a estar por pagar, e sai das Receitas.`,
          )}
        />
      )}

      <section className="o-stack caucao__bloco">
        <h3 className="o-overline">A devolver</h3>
        <dl className="consumos__conta">
          <div className="consumos__linha caucao__parcela">
            <dt>A devolver</dt>
            <dd>
              {euros(primeira / 100)}
              {l.devolverAte && faltaDaPrimeira > 0 && (
                <span className="o-caption legenda-de-valor">até {dia(l.devolverAte)}</span>
              )}
            </dd>
          </div>
          {doCongelado > 0 && (
            <div className="consumos__linha">
              <dt>A devolver do valor congelado</dt>
              <dd>{euros(doCongelado / 100)}</dd>
            </div>
          )}
          {aMenos > 0 && (
            <div className="consumos__linha">
              <dt>A devolver dos consumos pagos a mais</dt>
              <dd>{euros(aMenos / 100)}</dd>
            </div>
          )}
          <div className="consumos__linha">
            <dt>Devolvido</dt>
            <dd>{euros(contas.devolvido)}</dd>
          </div>
          <div className="consumos__linha is-forte">
            <dt>Falta devolver</dt>
            <dd>{euros(contas.falta)}</dd>
          </div>
        </dl>
        {contas.congeladoPorAcertar && (
          <Nota>Quando se devolver o resto do valor congelado, num acerto, junta-se ao que há a devolver.</Nota>
        )}
        {prazoDaDevolucaoPassou && l.devolverAte && (
          <Nota tom="aviso">
            O prazo da devolução acabou a {dia(l.devolverAte)}
            {clausulaDoPrazoDaDevolucao ? ` (${clausulaDoPrazoDaDevolucao})` : ""}, e faltam
            devolver {euros(faltaDaPrimeira / 100)}.
          </Nota>
        )}
        {(c.devolucoes ?? []).length > 0 && (
          <div className="residente__lista">
            {(c.devolucoes ?? []).map((d) => (
              <CartaoDaDevolucao
                key={d.id}
                devolucao={d}
                aoDesfazer={() => gesto(
                  () => desfazerDevolucao(d.id),
                  `Devolução de ${euros(d.valor)} desfeita: falta devolver outra vez esse valor.`,
                )}
              />
            ))}
          </div>
        )}
        {contas.falta > 0 && (contas.congeladoPorAcertar ? (
          <button
            type="button"
            className="o-btn o-btn--secondary o-btn--sm ficha-do-contrato__accao"
            onClick={() => abrir("devolucao")}
          >
            <Icone nome="euro" tamanho={16} />
            Registar devolução
          </button>
        ) : <BotaoDeAcertar aoAbrir={() => abrir("acertar")} rotulo="Acertar o resto" />)}
      </section>

      {l.nota && <Nota>{l.nota}</Nota>}
      {notaDaGestao && <Nota>Só para si: {notaDaGestao}</Nota>}
      {razao && <Nota tom="alerta">{razao}</Nota>}
      {dividaPaga ? (
        <Nota>
          Com pagamentos da dívida registados, a liquidação não se desfaz: para a desfazer, desfaça primeiro os
          pagamentos.
        </Nota>
      ) : restoMarcado ? (
        <Nota>
          O resto da renda de {mesPorExtenso(restoMarcado.mes)}, que a caução cobriu em parte, foi marcado como recebido:
          para desfazer a liquidação, desfaça primeiro essa marca, nas Receitas.
        </Nota>
      ) : consumosPagos ? (
        <Nota>
          Já se pagou parte da dívida de consumos que os acertos do valor congelado deixaram: para desfazer a liquidação,
          desfaça primeiro esse pagamento.
        </Nota>
      ) : (
        <button
          type="button"
          className="o-btn o-btn--secondary o-btn--sm ficha-do-contrato__accao"
          onClick={() => abrir("desfazer")}
        >
          <Icone nome="refresh" tamanho={16} />
          Enganei-me, recomeçar
        </button>
      )}
      <PartilhaDaLiquidacao linha={linha} />
    </Seccao>
  );
}

/** As parcelas e o que a caução cobre de cada uma, no painel branco, pela ordem
 *  em que a caução as cobre; por baixo, o que se retém e, quando as parcelas
 *  passam a caução, o que fica em dívida. Serve a ficha e o último passo da
 *  folha. */
function ContaDasParcelas({ cobertas, retido, divida, depois = [] }: {
  cobertas: readonly ParcelaCoberta[];
  retido: number;
  divida: number;
  /** Linhas a juntar no fim do mesmo painel: no último passo da folha, o que
   *  fica congelado e o que se devolve. */
  depois?: Linha[];
}) {
  return (
    <dl className="consumos__conta">
      {cobertas.map(({ parcela, coberto }) => {
        const cobertura = textoDaCobertura(parcela, coberto);
        const fundamento = fundamentoDe(parcela);
        return (
          <div key={parcela.id} className="consumos__linha caucao__parcela">
            <dt>
              <span className="caucao__descricao">{parcela.descricao}</span>
              {fundamento && <span>{fundamento}</span>}
            </dt>
            <dd>
              {euros(parcela.valor)}
              {cobertura && <span className="o-caption legenda-de-valor">{cobertura}</span>}
            </dd>
          </div>
        );
      })}
      <div className="consumos__linha is-forte">
        <dt>Retido da caução</dt>
        <dd>{euros(retido)}</dd>
      </div>
      {/* Só "Em dívida": o das rendas deve-se nos meses delas, e só o resto se
          paga à parte. */}
      {divida > 0 && (
        <div className="consumos__linha">
          <dt>Em dívida</dt>
          <dd>{euros(divida)}</dd>
        </div>
      )}
      {depois.map((l) => (
        <div key={l.rotulo} className="consumos__linha">
          <dt>{l.rotulo}</dt>
          <dd>{l.valor}</dd>
        </div>
      ))}
    </dl>
  );
}

/** O valor congelado para os consumos por facturar (10.6 do regulamento de
 *  quarto) e os acertos dele (caderno das contas do excedente, decisão 13): os
 *  meses de consumos que fecham depois da liquidação entram num acerto, que
 *  retém do congelado o que eles pedem; há tantos acertos quantos for preciso, e
 *  o último devolve o que sobra, quando já não há meses por fechar (ou o gestor
 *  decide não esperar). O que passa do congelado fica em dívida de consumos do
 *  contrato. Passado o dia sem acerto, o gestor faz o acerto com o que houver, ou
 *  mantém o valor congelado, com o motivo. */
function OCongelado({ contrato: c, contas, textos, hoje, mesesPorFechar, aoAcertar, aoManter, aoDesfazerOAcerto }: {
  contrato: Contrato;
  contas: ContasDaCaucao;
  textos: TextosDoContrato;
  hoje: string;
  mesesPorFechar: readonly string[];
  aoAcertar: () => void;
  aoManter: () => void;
  aoDesfazerOAcerto: () => Promise<void>;
}) {
  const l = c.liquidacao!;
  const porAcertar = consumosPorAcertar(c);
  const liberta = l.acertos.some((a) => a.liberta);
  const aEspera = contas.congeladoPorAcertar;
  const podeAcertar = !liberta && (aEspera || porAcertar.lancamentos.length > 0);
  const prazoPassou = aEspera && Boolean(l.congeladoAte && l.congeladoAte < hoje);
  const sobra = liberta ? emEuros(Math.max(0, cent(contas.congelado) - cent(contas.excedenteCoberto))) : 0;
  /* Desfazer é do último acerto, e pela ordem inversa: não enquanto uma
     devolução ou um pagamento da dívida de consumos dependerem dele (a base
     recusa da mesma maneira). */
  const ultimo = l.acertos[l.acertos.length - 1];
  const semOUltimo = ultimo ? { ...c, liquidacao: { ...l, acertos: l.acertos.slice(0, -1) } } : null;
  const devolucaoDepende = Boolean(semOUltimo
    && cent(contas.devolvido) > cent(contasDaCaucao(semOUltimo)?.aDevolverPelaLiquidacao ?? 0));
  const pagamentoDepende = Boolean(semOUltimo && cent(dividaDeConsumos(c).saldo) >= 0
    && cent(dividaDeConsumos(semOUltimo).saldo) < 0);
  const podeDesfazer = Boolean(ultimo) && !devolucaoDepende && !pagamentoDepende;

  return (
    <section className="o-stack caucao__bloco">
      <h3 className="o-overline">O valor congelado</h3>
      <dl className="consumos__conta">
        <div className="consumos__linha caucao__parcela">
          <dt>Congelado para os consumos</dt>
          <dd>
            {euros(contas.congelado)}
            <span className="o-caption legenda-de-valor">
              {liberta
                ? "o resto já se devolveu"
                : l.congeladoAte ? `até ${dia(l.congeladoAte)}` : "à espera dos consumos"}
            </span>
          </dd>
        </div>
        {l.acertos.map((a) => (
          <div key={a.id} className="consumos__linha caucao__parcela">
            <dt>
              <span className="caucao__descricao">Acerto de {dia(a.em)}</span>
              <span>
                {a.excedente < 0 ? "Consumos pagos a mais" : "Consumos acima do limite"}
                {a.liberta ? ", e devolveu o resto do valor congelado" : ""}
              </span>
            </dt>
            <dd>{euros(a.excedente)}</dd>
          </div>
        ))}
        {l.acertos.length > 0 && (
          <div className="consumos__linha">
            <dt>Sai do congelado</dt>
            <dd>{euros(contas.excedenteCoberto)}</dd>
          </div>
        )}
        {contas.consumosAcimaDoCongelado > 0 && (
          <div className="consumos__linha">
            <dt>Passa o congelado, em dívida de consumos</dt>
            <dd>{euros(contas.consumosAcimaDoCongelado)}</dd>
          </div>
        )}
        {contas.consumosDevolvidosAMais > 0 && (
          <div className="consumos__linha">
            <dt>Devolvido antes de um acerto a mais, em dívida de consumos</dt>
            <dd>{euros(contas.consumosDevolvidosAMais)}</dd>
          </div>
        )}
        {liberta && (
          <div className="consumos__linha is-forte">
            <dt>Sobra, a devolver</dt>
            <dd>{euros(sobra)}</dd>
          </div>
        )}
      </dl>
      {porAcertar.lancamentos.length > 0 && (
        <Nota>
          {cent(porAcertar.valor) >= 0
            ? `À espera do acerto: ${euros(porAcertar.valor)} acima do limite, de ${mesesDosConsumos(porAcertar.meses)}.`
            : `À espera do acerto: ${euros(-porAcertar.valor)} pagos a mais nos consumos de `
              + `${mesesDosConsumos(porAcertar.meses)}, que se devolvem.`}
        </Nota>
      )}
      {!liberta && mesesPorFechar.length > 0 && (
        <Nota>
          {mesesPorFechar.length === 1 ? "Ainda não fechou" : "Ainda não fecharam"} {mesesDosConsumos(mesesPorFechar)}:
          {" "}{mesesPorFechar.length === 1 ? "quando fechar, entra" : "quando fecharem, entram"} num acerto.
        </Nota>
      )}
      {l.congeladoMotivo && <Nota>{l.congeladoMotivo}</Nota>}
      {l.acertos.filter((a) => a.nota).map((a) => <Nota key={a.id}>{a.nota}</Nota>)}
      {prazoPassou && l.congeladoAte && (
        <Nota tom="aviso">
          O prazo {temO106(textos) ? "do 10.6 do regulamento " : "do valor congelado "}acabou a {dia(l.congeladoAte)}.
          {" "}Faça o acerto com o que houver e devolva o resto, ou mantenha o valor congelado, com o motivo. O que os
          meses por fechar derem depois de devolvido o resto fica em dívida de consumos.
        </Nota>
      )}
      {ultimo && devolucaoDepende && (
        <Nota>
          Já se devolveu parte do que o último acerto deixou a devolver: para o desfazer, desfaça primeiro essas
          devoluções.
        </Nota>
      )}
      {ultimo && !devolucaoDepende && pagamentoDepende && (
        <Nota>
          Já se pagou a dívida de consumos que o último acerto deixou: para o desfazer, desfaça primeiro esse pagamento.
        </Nota>
      )}
      {(podeAcertar || prazoPassou || podeDesfazer) && (
        <div className="editar-casa__accoes">
          {podeAcertar && (
            <button type="button" className="o-btn o-btn--secondary o-btn--sm" onClick={aoAcertar}>
              <Icone nome="zap" tamanho={16} />
              Fazer o acerto
            </button>
          )}
          {prazoPassou && (
            <button type="button" className="o-btn o-btn--secondary o-btn--sm" onClick={aoManter}>
              <Icone nome="clock" tamanho={16} />
              Manter congelado
            </button>
          )}
          {podeDesfazer && (
            <BotaoDeGuardar className="o-btn o-btn--secondary o-btn--sm" aoCarregar={aoDesfazerOAcerto}>
              <Icone nome="refresh" tamanho={16} />
              Desfazer o último acerto
            </BotaoDeGuardar>
          )}
        </div>
      )}
    </section>
  );
}

/** As parcelas que contam como renda (`PARCELAS_DE_RENDA`), por palavras. */
const NOMES_DE_RENDA: Partial<Record<TipoDaParcela, string>> = {
  penal: "a cláusula penal", preaviso: "as rendas do pré-aviso", renda: "as rendas",
};

/** O que a liquidação deixou em dívida fora das rendas — os danos, a cláusula
 *  penal, o pré-aviso, os consumos da parcela —, que se paga à parte (10.5 do
 *  regulamento de quarto, 15.4 da casa inteira), em uma ou mais vezes: cada
 *  pagamento entra nas Receitas no dia dele, como "Dívida da saída paga"
 *  (`receitasDaLiquidacao`), e até tudo pago o contrato fica "Em atraso" e a
 *  caução por arrumar. As rendas de um mês não estão aqui: devem-se nos meses
 *  delas, e marcam-se nas Receitas como as outras. */
function ADivida({ contrato: c, contas, textos, devedor, aoRegistar, aoDesfazer }: {
  contrato: Contrato;
  contas: ContasDaCaucao;
  textos: TextosDoContrato;
  /** Quem deve, num contrato com empresa (`devedorDaEmpresa`): a dívida é dela. */
  devedor?: string;
  aoRegistar: () => void;
  aoDesfazer: (d: PagamentoDeDivida) => Promise<void>;
}) {
  const clausula = clausulaDaDivida(textos);
  const pagos = (c.dividasPagas ?? []).filter((d) => d.origem === "saida");
  const acerto = acertoDasDividas(c);
  return (
    <section className="o-stack caucao__bloco">
      <h3 className="o-overline">Em dívida</h3>
      <dl className="consumos__conta">
        {contas.porCobrir.length > 1 && contas.porCobrir.map(({ parcela, valor }) => (
          <div key={parcela.id} className="consumos__linha caucao__parcela">
            <dt>
              <span className="caucao__descricao">{parcela.descricao}</span>
            </dt>
            <dd>{euros(valor)}</dd>
          </div>
        ))}
        <div className="consumos__linha caucao__parcela is-forte">
          <dt>Fora das rendas</dt>
          <dd>
            {euros(contas.dividaForaDasRendas)}
            <span className="o-caption legenda-de-valor">
              {contas.dividaPorPagar > 0
                ? contas.dividaPaga > 0 ? `${euros(contas.dividaPorPagar)} por pagar` : "por pagar"
                : "paga"}
            </span>
          </dd>
        </div>
      </dl>
      {contas.dividaPorPagar > 0 ? (
        <Nota tom="aviso">
          {devedor
            ? `${devedor} ${contas.dividaPaga > 0 ? "ainda deve" : "deve"} ${euros(contas.dividaPorPagar)}`
            : contas.dividaPaga > 0 ? `Faltam pagar ${euros(contas.dividaPorPagar)}` : `Ficam em dívida ${euros(contas.dividaPorPagar)}`}
          {" "}fora das rendas, que se {devedor ? "cobram à empresa" : "pagam"} à parte{clausula ? ` (${clausula})` : ""}: até se registarem pagos, o
          contrato fica em atraso. Registe cada pagamento aqui, e não como receita avulsa: conta nas Receitas no dia em
          que se pagou, como "Dívida da saída paga".
        </Nota>
      ) : contas.dividaForaDasRendas > 0 ? (
        <Nota>Dívida paga: cada pagamento conta nas Receitas do dia dele, como "Dívida da saída paga".</Nota>
      ) : (
        <Nota>
          Esta liquidação já não deixa nada em dívida fora das rendas: os pagamentos registados não contam nas Receitas,
          e só trancam a liquidação. Desfaça-os.
        </Nota>
      )}
      {acerto && (
        <Nota>
          Este contrato tem também {euros(acerto.consumos)} de consumos pagos a mais por devolver: em vez de
          os devolver e cobrar esta dívida à parte, acerte um com o outro, na Dívida de consumos.
        </Nota>
      )}
      {pagos.length > 0 && (
        <div className="residente__lista">
          {pagos.map((d) => (
            <CartaoDoPagamento key={d.id} pagamento={d} aoDesfazer={() => aoDesfazer(d)} />
          ))}
        </div>
      )}
      {contas.dividaPorPagar > 0 && (
        <div className="editar-casa__accoes">
          <button type="button" className="o-btn o-btn--secondary o-btn--sm" onClick={aoRegistar}>
            <Icone nome="check" tamanho={16} />
            Registar um pagamento
          </button>
        </div>
      )}
    </section>
  );
}

/** Um pagamento de uma dívida (ou, nos consumos, uma devolução): quanto, quando
 *  e a nota, e "Desfazer". É um item de uma lista, e eleva-se (regra 6). */
function CartaoDoPagamento({ pagamento: d, aoDesfazer }: { pagamento: PagamentoDeDivida; aoDesfazer: () => Promise<void> }) {
  const id = useId();
  return (
    <div className="o-card o-lift">
      <div className="o-card__body residente__item" role="group" aria-labelledby={`${id}-valor ${id}-dia`}>
        <span className="residente__icone">
          <Icone nome="euro" tamanho={24} />
        </span>
        <span className="residente__texto">
          <span id={`${id}-valor`} className="residente__nome">
            {d.valor < 0 ? `${euros(-d.valor)} devolvidos` : `${euros(d.valor)} pagos`}
          </span>
          <span id={`${id}-dia`} className="o-caption">{dia(d.data)}{d.nota ? ` · ${d.nota}` : ""}</span>
        </span>
        <BotaoDeGuardar className="o-btn o-btn--ghost o-btn--sm caucao__desfazer" aoCarregar={aoDesfazer}>
          Desfazer
        </BotaoDeGuardar>
      </div>
    </div>
  );
}

/** Uma devolução: quanto, quando e a nota, e "Desfazer". É um item de uma
 *  lista, e eleva-se (regra 6); o alvo é o botão, e não o cartão. O corpo é um
 *  grupo com o nome da devolução, para o "Desfazer" se ouvir com ela — o mesmo
 *  em todas as devoluções, sem isso não dizia qual. */
function CartaoDaDevolucao({ devolucao: d, aoDesfazer }: { devolucao: Devolucao; aoDesfazer: () => Promise<void> }) {
  const id = useId();
  return (
    <div className="o-card o-lift">
      <div className="o-card__body residente__item" role="group" aria-labelledby={`${id}-valor ${id}-dia`}>
        <span className="residente__icone">
          <Icone nome="euro" tamanho={24} />
        </span>
        <span className="residente__texto">
          <span id={`${id}-valor`} className="residente__nome">{euros(d.valor)} devolvidos</span>
          <span id={`${id}-dia`} className="o-caption">{dia(d.data)}{d.nota ? ` · ${d.nota}` : ""}</span>
        </span>
        <BotaoDeGuardar className="o-btn o-btn--ghost o-btn--sm caucao__desfazer" aoCarregar={aoDesfazer}>
          Desfazer
        </BotaoDeGuardar>
      </div>
    </div>
  );
}

/* ================================================================================
   As folhas
   ================================================================================ */

/* Guardar com um campo por acertar não guarda: mostra os erros e leva o foco ao
   primeiro, depois de o React os desenhar. */
function focarOPrimeiroErro(corpo: HTMLElement | null) {
  requestAnimationFrame(() => corpo?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
}

/** O subtítulo das folhas: onde, e com quem. */
const subtituloDe = (linha: LinhaDeContrato) =>
  `${linha.unidade.nome} · ${linha.casa.nome} · ${nomesDosTitulares(linha.titulares)}`;

/** O rodapé de uma folha de um passo só: o Cancelar em madeira e a acção. */
function Rodape({ aoFechar, aoGuardar, rotulo }: {
  aoFechar: () => void;
  aoGuardar: () => Promise<void>;
  rotulo: string;
}) {
  return (
    <>
      <button type="button" className="o-btn marcar__voltar" onClick={aoFechar}>Cancelar</button>
      <BotaoDeGuardar className="o-btn o-btn--primary" aoCarregar={aoGuardar}>{rotulo}</BotaoDeGuardar>
    </>
  );
}

/** Um campo em euros, com o € dentro do campo. */
function CampoEmEuros({ id, rotulo, valor, erro, dica, aoMudar, aoSair }: {
  id: string;
  rotulo: string;
  valor: string;
  erro?: string;
  dica?: string;
  aoMudar: (v: string) => void;
  aoSair: () => void;
}) {
  return (
    <CampoDoFormulario id={id} rotulo={rotulo} erro={erro} dica={dica}>
      {(ligacao) => (
        <ComSufixo sufixo="€">
          <input
            {...ligacao}
            className="o-input"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={valor}
            onChange={(e) => aoMudar(e.target.value)}
            onBlur={aoSair}
          />
        </ComSufixo>
      )}
    </CampoDoFormulario>
  );
}

/** Um campo de data. */
function CampoDeDia({ id, rotulo, valor, erro, dica, min, max, opcional, aoMudar, aoSair }: {
  id: string;
  rotulo: string;
  valor: string;
  erro?: string;
  dica?: string;
  min?: string;
  max?: string;
  opcional?: boolean;
  aoMudar: (v: string) => void;
  aoSair: () => void;
}) {
  return (
    <CampoDoFormulario id={id} rotulo={rotulo} erro={erro} dica={dica} opcional={opcional}>
      {(ligacao) => (
        <input
          {...ligacao}
          className="o-input"
          type="date"
          min={min}
          max={max}
          value={valor}
          onChange={(e) => aoMudar(e.target.value)}
          onBlur={aoSair}
        />
      )}
    </CampoDoFormulario>
  );
}

/** Um campo de texto de várias linhas: a nota, o motivo. */
function CampoDeNota({ id, rotulo, valor, erro, dica, opcional, linhas = 3, aoMudar, aoSair }: {
  id: string;
  rotulo: string;
  valor: string;
  erro?: string;
  dica?: string;
  opcional?: boolean;
  linhas?: number;
  aoMudar: (v: string) => void;
  aoSair: () => void;
}) {
  return (
    <CampoDoFormulario id={id} rotulo={rotulo} erro={erro} dica={dica} opcional={opcional}>
      {(ligacao) => (
        <textarea
          {...ligacao}
          className="o-textarea"
          rows={linhas}
          value={valor}
          onChange={(e) => aoMudar(e.target.value)}
          onBlur={aoSair}
        />
      )}
    </CampoDoFormulario>
  );
}

/** Os erros a mostrar: os de um campo depois de se sair dele, e todos depois de
 *  se tentar guardar. */
function useErros() {
  const [deixados, setDeixados] = useState<ReadonlySet<string>>(new Set());
  const [tentou, setTentou] = useState(false);
  return {
    mostrar: (campo: string, erro: string | undefined | null) =>
      (tentou || deixados.has(campo) ? erro ?? undefined : undefined),
    deixar: (campo: string) => setDeixados((d) => (d.has(campo) ? d : new Set(d).add(campo))),
    tentar: () => setTentou(true),
    recomecar: () => {
      setDeixados(new Set());
      setTentou(false);
    },
  };
}

/* --- O dia em que a caução entrou ------------------------------------------------- */

/** "Registar a caução recebida", ou "Mudar o dia": o dia em que o dinheiro da
 *  caução entrou. Os contratos da contratação e os importados não o tinham, e
 *  sem ele a caução ficava "Por receber" para sempre (secção 4). Proposto: o
 *  que já está, ou o da celebração de um importado, ou o início do contrato,
 *  nunca depois de hoje. Depois de liquidada, o dia não muda (a base recusa), e
 *  a ficha não oferece. */
function FolhaDaCaucaoRecebida({ aberta, aoFechar, linha, hoje, aoFeito }: {
  aberta: boolean;
  aoFechar: () => void;
  linha: LinhaDeContrato;
  hoje: string;
  aoFeito: (frase: string) => void;
}) {
  const id = useId();
  const corpo = useRef<HTMLDivElement>(null);
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [escrito, setEscrito] = useState("");
  const [mudar, setMudar] = useState(false);
  const [razao, setRazao] = useState<string | null>(null);
  const erros = useErros();
  const c = linha.contrato;

  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      const proposto = c.caucaoRecebidaEm ?? c.celebradoEm ?? (c.inicio <= hoje ? c.inicio : hoje);
      setEscrito(proposto > hoje ? hoje : proposto);
      setMudar(Boolean(c.caucaoRecebidaEm));
      setRazao(null);
      erros.recomecar();
    }
  }

  const erro = !eDia(escrito)
    ? "Escreva o dia em que a caução entrou."
    : escrito > hoje ? "A caução não pode ter entrado depois de hoje." : null;

  async function guardar() {
    if (erro) {
      erros.tentar();
      focarOPrimeiroErro(corpo.current);
      return;
    }
    const r = await registarCaucaoRecebida(c.id, escrito);
    if (!r.ok) {
      setRazao(r.razao);
      return;
    }
    aoFechar();
    aoFeito(mudar
      ? `O dia em que a caução entrou passou a ${dia(escrito)}.`
      : `Caução de ${euros(c.caucao)} registada como recebida a ${dia(escrito)}.`);
  }

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo={mudar ? "Mudar o dia da caução" : "Registar a caução recebida"}
      subtitulo={subtituloDe(linha)}
      rodape={<Rodape aoFechar={aoFechar} aoGuardar={guardar} rotulo={mudar ? "Mudar o dia" : "Registar"} />}
    >
      <div ref={corpo} className="liquidacao">
        <Linhas linhas={[{ rotulo: "Caução", valor: euros(c.caucao) }]} />
        <CampoDeDia
          id={`${id}-dia`}
          rotulo="Entrou a"
          dica="O dia em que o dinheiro da caução chegou à conta."
          valor={escrito}
          max={hoje}
          erro={erros.mostrar("dia", erro)}
          aoMudar={(v) => {
            setEscrito(v);
            setRazao(null);
          }}
          aoSair={() => erros.deixar("dia")}
        />
        <Nota>Depois de a caução se liquidar, este dia já não muda.</Nota>
        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
    </Folha>
  );
}

/* --- Liquidar a caução ------------------------------------------------------------ */

type IdDoPasso = "liquidacao" | "rever";
const IDS: IdDoPasso[] = ["liquidacao", "rever"];
const PASSOS: Record<IdDoPasso, { nome: string; dica: string }> = {
  liquidacao: { nome: "Liquidação", dica: "O que se retém" },
  rever: { nome: "Rever", dica: "Confirmar" },
};

/** O que se pode acrescentar à mão: sem cláusula, com o motivo escrito. O
 *  pré-aviso, a cláusula penal e as rendas em atraso vêm da proposta; uma renda
 *  que a regra do dia 8 deu por paga, e não entrou, junta-se pela pílula "Renda
 *  que não entrou" (`rendasPresumidas`), com o mês. */
const TIPOS_A_ACRESCENTAR: readonly { id: TipoDaParcela; nome: string }[] = [
  { id: "dano", nome: "Dano" },
  { id: "limpeza", nome: "Limpeza" },
  { id: "encargos", nome: "Encargos" },
  { id: "outra", nome: "Outra" },
];
const RENDA_QUE_NAO_ENTROU: { id: TipoDaParcela; nome: string } = { id: "renda", nome: "Renda que não entrou" };

/** Uma parcela na folha: a escrita, se foi acrescentada à mão, e se o gestor a
 *  tirou da proposta (fica à vista, para se poder repor). */
type ParcelaNaFolha = { p: ParcelaEscrita; nova: boolean; tirada: boolean };

type Escrita = Omit<LiquidacaoEscrita, "parcelas">;

const VAZIA: Escrita = {
  liquidadaEm: "", congelado: "", congeladoAte: "", congeladoMotivo: "", devolverAte: "", nota: "",
};

/** Os avisos da proposta, cada um no sítio dele: a advertência das notas
 *  jurídicas vai com a retenção da caução, e os outros por cima das parcelas.
 *  O do 10.6 não vem da proposta: escreve-se com o valor congelado que está no
 *  campo (`avisoDoCongelado`). */
function arrumarAvisos(avisos: PropostaDaLiquidacao["avisos"]) {
  /* As formas da advertência: a de pessoas e a de um quarto com empresa, de
     metade e da caução inteira. */
  const daPenal = avisos.filter((a) => eAdvertenciaDoQuarto(a.texto));
  const gerais = avisos.filter((a) => !daPenal.includes(a));
  return { daPenal, gerais };
}

/** As contas de uma liquidação a meio de se escrever, com o que já se lê: um
 *  valor por escrever conta zero. As da ficha, pela mesma função. */
function contasVivas(caucao: number, parcelas: readonly ParcelaEscrita[], congelado: string, liquidadaEm: string) {
  const lidas: ParcelaDaCaucao[] = parcelas.map((p) => ({ ...p, valor: lerEuros(p.valor) ?? 0 }));
  return contasDaCaucao({
    caucao,
    liquidacao: { id: "", liquidadaEm, parcelas: lidas, congelado: lerEuros(congelado) ?? 0, acertos: [], registadaEm: "" },
    devolucoes: [],
  })!;
}

/** O contrato com a liquidação lida, como ficará gravada, para as contas dela,
 *  as rendas que paga e as receitas que dá: o que essas funções lêem dele. */
const comALida = (c: Contrato, lida: LiquidacaoLida) => ({
  id: c.id,
  inicio: c.inicio,
  consumos: c.consumos,
  caucao: c.caucao,
  rendaHabitacional: c.rendaHabitacional,
  provisaoDeConsumos: c.provisaoDeConsumos,
  taxaDeServicos: c.taxaDeServicos,
  liquidacao: {
    id: "", liquidadaEm: lida.liquidadaEm, parcelas: lida.parcelas, congelado: lida.congelado, acertos: [],
    registadaEm: "",
  } satisfies Liquidacao,
  devolucoes: [],
});

const contasDaLida = (c: Contrato, lida: LiquidacaoLida) => contasDaCaucao(comALida(c, lida))!;

/** "Liquidar a caução": o pop-up com **a proposta já escrita**, parcela a
 *  parcela, cada uma com a base, e o gestor tira, muda ou acrescenta
 *  (`propostaDaLiquidacao`, caderno do terminar e renovar, secção 4). Dois
 *  passos, com as peças do "Terminar contrato": a liquidação, com as contas ao
 *  vivo por baixo, e rever, que diz o que fica pago com a caução e o que
 *  acontece a seguir.
 *
 *  No quarto, a retenção da caução (metade, ou a caução inteira antes do terço
 *  no texto de 18 de novembro de 2026) vem proposta, com a advertência das notas
 *  jurídicas à vista; tirá-la é um toque, e repô-la outro (decisão 1). O valor
 *  congelado do 10.6 acompanha as parcelas — nunca mais do que sobra da caução
 *  depois delas — até o gestor escrever outro (`congeladoProposto`), e pode
 *  passar uma mensalidade da provisão, com aviso (`congeladoPassaO106`). As
 *  regras são as de `lerLiquidacao`, com as palavras da base, que as confere
 *  outra vez. */
function FolhaDaLiquidacao({ aberta, aoFechar, linha, textos, hoje, consumos, aoLiquidar }: {
  aberta: boolean;
  aoFechar: () => void;
  linha: LinhaDeContrato;
  textos: TextosDoContrato;
  hoje: string;
  /** O que espera pela caução dos meses de consumos já fechados, e os meses do
   *  contrato ainda por fechar (`propostaDaLiquidacao`). */
  consumos: { porAcertar: number; meses: readonly string[]; mesesPorFechar: readonly string[] };
  /** Gravada: a frase do que se fez. */
  aoLiquidar: (frase: string) => void;
}) {
  const id = useId();
  const painel = useRef<HTMLDivElement>(null);
  const novas = useRef(0);
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [passo, setPasso] = useState(0);
  const [sentido, setSentido] = useState<"frente" | "tras">("frente");
  const [proposta, setProposta] = useState<PropostaDaLiquidacao | null>(null);
  const [parcelas, setParcelas] = useState<ParcelaNaFolha[]>([]);
  const [escrita, setEscrita] = useState<Escrita>(VAZIA);
  /* Se o gestor escreveu o valor congelado: até lá, o campo acompanha o que as
     parcelas deixam da caução (como a caução no "Novo contrato"). */
  const [congeladoMexido, setCongeladoMexido] = useState(false);
  const [razao, setRazao] = useState<string | null>(null);
  const erros = useErros();
  const c = linha.contrato;

  /* Cada abertura começa da proposta, contada nesse instante, e fica com ela
     enquanto a folha estiver aberta: um pagamento que chegue a meio não mexe
     no que o gestor está a ler. */
  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      const nova = propostaDaLiquidacao(
        { contrato: c, pagamentos: linha.pagamentos, emDivida: linha.emDivida, consumos },
        textos,
        { dia, euros },
      );
      setProposta(nova);
      setParcelas(nova.parcelas.map((p) => ({
        p: { ...p, valor: eurosParaEscrever(p.valor) }, nova: false, tirada: false,
      })));
      /* O congelado conta-se ao vivo, com as parcelas, até o gestor o escrever
         (`congeladoProposto`); e um prazo já passado não se propõe como se ainda
         valesse: o do congelado fica por escrever, com a nota a dizer porquê, e
         o da devolução fica hoje, que já devia ter sido. */
      setCongeladoMexido(false);
      setEscrita({
        liquidadaEm: hoje,
        congelado: "",
        congeladoAte: nova.congeladoAte && nova.congeladoAte >= hoje ? nova.congeladoAte : "",
        congeladoMotivo: "",
        devolverAte: nova.devolverAte ? (nova.devolverAte < hoje ? hoje : nova.devolverAte) : "",
        nota: "",
      });
      setPasso(0);
      setSentido("frente");
      setRazao(null);
      erros.recomecar();
    }
  }

  const incluidas = parcelas.filter((x) => !x.tirada).map((x) => x.p);
  /* O valor congelado que está no campo: o que o gestor escreveu, ou, até lá,
     o do 10.6 cortado pelo que as parcelas de agora deixam da caução. */
  const proposto = proposta
    ? congeladoProposto(proposta, c.caucao, incluidas.map((p) => ({ valor: lerEuros(p.valor) ?? 0 })))
    : 0;
  const congeladoEscrito = congeladoMexido ? escrita.congelado : proposto > 0 ? eurosParaEscrever(proposto) : "0";
  const leitura = lerLiquidacao(c, { ...escrita, congelado: congeladoEscrito, parcelas: incluidas }, hoje, dia);
  const { lida } = leitura;
  const vivas = contasVivas(c.caucao, incluidas, congeladoEscrito, escrita.liquidadaEm);
  const congeladoVivo = lerEuros(congeladoEscrito) ?? 0;
  const atual = IDS[passo];
  const avisos = arrumarAvisos(proposta?.avisos ?? []);

  /* --- Escrever -------------------------------------------------------------------- */

  function mudar<K extends keyof Escrita>(campo: K, valor: Escrita[K]) {
    setEscrita({ ...escrita, [campo]: valor });
    setRazao(null);
  }

  function mudarParcela(idDaParcela: string, mudanca: Partial<ParcelaEscrita>) {
    setParcelas(parcelas.map((x) => (x.p.id === idDaParcela ? { ...x, p: { ...x.p, ...mudanca } } : x)));
    setRazao(null);
  }

  /* As rendas que se podem pôr numa parcela nova: menos as das outras parcelas,
     as tiradas incluídas, que se repõem. */
  const rendasPara = (idDaParcela: string) => rendasPresumidas(
    linha.pagamentos,
    new Set(parcelas.flatMap((y) => (y.p.mes && y.p.id !== idDaParcela ? [y.p.mes] : []))),
  );

  function escolherRenda(idDaParcela: string, mes: string) {
    const p = rendasPara(idDaParcela).find((r) => r.mes === mes);
    if (!p) return;
    const nova = parcelaDaRendaQueNaoEntrou(p, textos);
    mudarParcela(idDaParcela, { base: undefined, ...nova, valor: eurosParaEscrever(nova.valor) });
  }

  function escolherTipo(x: ParcelaNaFolha, tipo: TipoDaParcela) {
    if (tipo === x.p.tipo) return;
    if (tipo === "renda") {
      const [maisRecente] = rendasPara(x.p.id);
      if (maisRecente) escolherRenda(x.p.id, maisRecente.mes);
      return;
    }
    /* Deixar de ser uma renda limpa o que ela tinha escrito. */
    mudarParcela(x.p.id, x.p.tipo === "renda"
      ? { tipo, mes: undefined, base: undefined, descricao: "", valor: "", motivo: "" }
      : { tipo });
  }

  /* Uma da proposta fica à vista, tirada, para se poder repor; uma acrescentada
     à mão sai de vez. */
  function tirar(x: ParcelaNaFolha) {
    setParcelas(x.nova
      ? parcelas.filter((y) => y.p.id !== x.p.id)
      : parcelas.map((y) => (y.p.id === x.p.id ? { ...y, tirada: true } : y)));
    setRazao(null);
  }

  function repor(x: ParcelaNaFolha) {
    setParcelas(parcelas.map((y) => (y.p.id === x.p.id ? { ...y, tirada: false } : y)));
    setRazao(null);
  }

  function acrescentar() {
    novas.current += 1;
    const idNovo = `m${novas.current}`;
    setParcelas([...parcelas, {
      p: { id: idNovo, tipo: "dano", descricao: "", valor: "", motivo: "" }, nova: true, tirada: false,
    }]);
    setRazao(null);
    requestAnimationFrame(() => document.getElementById(`${id}-${idNovo}-descricao`)?.focus());
  }

  /* --- Andar entre os passos --------------------------------------------------------- */

  function avancar() {
    if (!lida) {
      erros.tentar();
      focarOPrimeiroErro(painel.current);
      return;
    }
    setSentido("frente");
    setPasso(1);
  }

  function voltar() {
    setRazao(null);
    setSentido("tras");
    setPasso(0);
  }

  function irPara(i: number) {
    if (i < passo) voltar();
    else if (i === passo + 1) avancar();
  }

  async function confirmar() {
    if (!lida) return;
    const feito = await liquidarCaucao(c.id, lida);
    if (!feito.ok) {
      setRazao(feito.razao);
      return;
    }
    aoFechar();
    aoLiquidar(fraseDaLiquidacao(lida, contasDaLida(c, lida)));
  }

  const erroDaParcela = (idDaParcela: string, campo: "descricao" | "valor" | "motivo") =>
    erros.mostrar(`${idDaParcela}.${campo}`, leitura.errosDasParcelas[idDaParcela]?.[campo]);
  const deixarParcela = (idDaParcela: string, campo: "descricao" | "valor" | "motivo") =>
    erros.deixar(`${idDaParcela}.${campo}`);

  /* O que a caução cobre de cada parcela, para a dica do valor. */
  const cobertoDe = new Map(vivas.cobertas.map(({ parcela, coberto }) => [parcela.id, coberto]));
  function dicaDoValor(x: ParcelaNaFolha): string | undefined {
    const valor = lerEuros(x.p.valor);
    if (valor === undefined || valor <= 0) return undefined;
    const coberto = cobertoDe.get(x.p.id) ?? 0;
    const falta = cent(valor) - cent(coberto);
    if (falta <= 0) return x.p.tipo === "renda" && x.p.mes ? "Coberta pela caução: o mês fica pago." : undefined;
    if (cent(coberto) === 0) return "A caução já não chega: fica em dívida.";
    return `A caução cobre ${euros(coberto)}; ${euros(emEuros(falta))} ficam em dívida.`;
  }

  const tiradas = parcelas.filter((x) => x.tirada);
  const naLista = parcelas.filter((x) => !x.tirada);
  const passaO106 = temO106(textos) && congeladoVivo > 0 && congeladoPassaO106(c, congeladoVivo);
  const doRegulamento = proposta?.congeladoDoRegulamento ?? 0;
  const semBaseParaOCongelado = cent(doRegulamento) === 0;
  /* Os 45 dias do 10.6 contam-se da saída, e numa liquidação tardia já
     acabaram. */
  const diaDaLiquidacao = eDia(escrita.liquidadaEm) ? escrita.liquidadaEm : hoje;
  const prazoDoCongeladoPassou = Boolean(proposta?.congeladoAte && proposta.congeladoAte < diaDaLiquidacao);
  const sobraViva = emEuros(Math.max(0, cent(c.caucao) - cent(vivas.pedido)));
  function dicaDoCongelado(): string | undefined {
    if (semBaseParaOCongelado) return "Zero quando não fica nada congelado.";
    if (cent(sobraViva) < cent(doRegulamento)) {
      return sobraViva > 0
        ? `O 10.6 do regulamento prevê ${euros(doRegulamento)}; depois das parcelas, a caução só tem ${euros(sobraViva)} `
          + "para congelar."
        : "As parcelas levam a caução toda: não fica nada para congelar.";
    }
    if (cent(congeladoVivo) < cent(doRegulamento)) return `O 10.6 do regulamento prevê ${euros(doRegulamento)}.`;
    return undefined;
  }
  /* O aviso do 10.6 com o valor que está no campo; quando o valor passa uma
     mensalidade da provisão, ou está errado, quem fala é a nota ou o erro. */
  const avisoDo106 = proposta && !passaO106 && !leitura.erros.congelado
    ? avisoDoCongelado(c, proposta, congeladoVivo, sobraViva, euros)
    : null;
  function dicaDaDevolucao(): string {
    const proposto = proposta?.devolverAte;
    if (!proposto || !clausulaDoPrazoDaDevolucao) return "O prazo que o contrato der, se o der.";
    if (proposto < hoje) return `Pelo ${clausulaDoPrazoDaDevolucao}, era até ${dia(proposto)}, que já passou.`;
    /* Contado de onde a proposta contou (`propostaDaLiquidacao`): sem vistoria,
       da entrega das chaves; sem saída, do fim do contrato. */
    const deOnde = textos.tipo === "quarto"
      ? c.saida?.vistoriaEm ? "da vistoria" : c.saida ? "da entrega das chaves, sem vistoria registada" : "do fim do contrato, sem saída registada"
      : c.saida ? "da restituição da casa" : "do fim do contrato, sem saída registada";
    return `Proposto pelo ${clausulaDoPrazoDaDevolucao}: ${textos.tipo === "quarto" ? "10" : "30"} dias depois ${deOnde}.`;
  }
  const dividas = dividasDasParcelas(vivas.cobertas);
  const clausulaDoPrazoDaDevolucao = clausulaDoPrazo(textos);

  const valores: Record<IdDoPasso, string | null> = {
    liquidacao: passo > 0 && lida ? `Retém ${euros(vivas.retido)}` : null,
    rever: null,
  };

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Liquidar a caução"
      subtitulo={subtituloDe(linha)}
      cabecalho={
        <BarraDePassos
          rotulo="Passos de liquidar a caução"
          passos={IDS.map((p) => ({ ...PASSOS[p], valor: valores[p] }))}
          passo={passo}
          seguinteAlcancavel={Boolean(lida)}
          aoIr={irPara}
        />
      }
      rodape={
        <>
          <button type="button" className="o-btn marcar__voltar" onClick={passo === 0 ? aoFechar : voltar}>
            {passo === 0 ? "Cancelar" : "Voltar"}
          </button>
          {atual === "rever" ? (
            <BotaoDeGuardar className="o-btn o-btn--primary" aoCarregar={confirmar}>Liquidar a caução</BotaoDeGuardar>
          ) : (
            <button type="button" className="o-btn o-btn--primary" onClick={avancar}>Continuar</button>
          )}
        </>
      }
    >
      <div className="marcar novo-contrato" data-sentido={sentido}>
        <div key={atual} ref={painel} className="marcar__ecra novo-contrato__ecra">
          {atual === "liquidacao" && (
            <div className="liquidacao">
              <Linhas
                linhas={[
                  { rotulo: "Caução", valor: euros(c.caucao) },
                  ...(c.caucaoRecebidaEm ? [{ rotulo: "Entrou a", valor: dia(c.caucaoRecebidaEm) }] : []),
                  ...(c.saida
                    ? [{
                        rotulo: "Saída",
                        valor: `${dia(c.saida.chavesEm)}${c.saida.vistoriaEm ? ` · vistoria a ${dia(c.saida.vistoriaEm)}` : ""}`,
                      }]
                    : [{ rotulo: "Acabou a", valor: dia(acabouEm(c)) }]),
                ]}
              />

              <CampoDeDia
                id={`${id}-liquidada`}
                rotulo="Liquidada a"
                valor={escrita.liquidadaEm}
                min={c.caucaoRecebidaEm}
                max={hoje}
                erro={erros.mostrar("liquidadaEm", leitura.erros.liquidadaEm)}
                aoMudar={(v) => mudar("liquidadaEm", v)}
                aoSair={() => erros.deixar("liquidadaEm")}
              />

              {avisos.gerais.map((a) => <Nota key={a.texto} tom={a.tom}>{a.texto}</Nota>)}

              <section className="liquidacao__grupo" aria-labelledby={`${id}-parcelas`}>
                <h3 id={`${id}-parcelas`} className="o-overline">O que se retém</h3>
                {naLista.length === 0 ? (
                  <p className="o-caption">Sem parcelas: a caução devolve-se toda, menos o valor congelado.</p>
                ) : (
                  <ul className="liquidacao__lista">
                    {naLista.map((x) => (
                      <li key={x.p.id} className="o-card o-lift liquidacao__parcela">
                        {/* Um grupo com o nome da parcela: o "Valor", a "Descrição" e o "Motivo"
                            ouvem-se com ela, e o "Tirar" diz qual tira. */}
                        <div
                          className="o-card__body liquidacao__corpo"
                          role="group"
                          aria-labelledby={`${id}-${x.p.id}-nome`}
                        >
                          <div className="liquidacao__cabeca">
                            <span className="residente__texto">
                              <span id={`${id}-${x.p.id}-nome`} className="residente__nome">
                                {x.nova ? x.p.descricao.trim() || "Parcela nova" : x.p.descricao}
                              </span>
                              {(!x.nova || x.p.tipo === "renda") && x.p.base && <span className="o-caption">{fundamentoDe(x.p)}</span>}
                            </span>
                            {x.p.automatica ? (
                              <span className="uso__hora">{euros(lerEuros(x.p.valor) ?? 0)}</span>
                            ) : (
                              <button
                                type="button"
                                className="o-btn o-btn--ghost o-btn--sm caucao__desfazer"
                                aria-label={`Tirar ${x.p.descricao.trim() || "a parcela nova"}`}
                                onClick={() => tirar(x)}
                              >
                                Tirar
                              </button>
                            )}
                          </div>
                          {x.p.automatica && (
                            <Nota>
                              O excedente que a conta de cada mês já apurou, e não se muda aqui. A liquidação liga-o aos
                              meses fechados, e junta-lhe um que feche até se gravar.
                            </Nota>
                          )}
                          {x.p.tipo === "penal" && avisos.daPenal.map((a) => (
                            <Nota key={a.texto} tom="aviso">{a.texto}</Nota>
                          ))}
                          {x.nova && (
                            <>
                              <Pilulas
                                rotulo="O que é"
                                opcoes={x.p.tipo === "renda" || rendasPara(x.p.id).length > 0
                                  ? [RENDA_QUE_NAO_ENTROU, ...TIPOS_A_ACRESCENTAR] : TIPOS_A_ACRESCENTAR}
                                escolhidas={[x.p.tipo]}
                                aoAlternar={(t) => escolherTipo(x, t)}
                              />
                              {x.p.tipo === "renda" ? (
                                <CampoDoFormulario
                                  id={`${id}-${x.p.id}-descricao`}
                                  rotulo="Mês"
                                  dica="A regra do dia 8 dava-a por paga. Com a caução, fica paga com ela."
                                >
                                  {(ligacao) => (
                                    <span className="o-select-wrap">
                                      <select
                                        {...ligacao}
                                        className="o-select"
                                        value={x.p.mes}
                                        onChange={(e) => escolherRenda(x.p.id, e.target.value)}
                                      >
                                        {rendasPara(x.p.id).map((r) => (
                                          <option key={r.mes} value={r.mes}>{mesPorExtenso(r.mes)}</option>
                                        ))}
                                      </select>
                                    </span>
                                  )}
                                </CampoDoFormulario>
                              ) : (
                                <CampoDoFormulario
                                  id={`${id}-${x.p.id}-descricao`}
                                  rotulo="Descrição"
                                  erro={erroDaParcela(x.p.id, "descricao")}
                                >
                                  {(ligacao) => (
                                    <input
                                      {...ligacao}
                                      className="o-input"
                                      type="text"
                                      autoComplete="off"
                                      value={x.p.descricao}
                                      onChange={(e) => mudarParcela(x.p.id, { descricao: e.target.value })}
                                      onBlur={() => deixarParcela(x.p.id, "descricao")}
                                    />
                                  )}
                                </CampoDoFormulario>
                              )}
                            </>
                          )}
                          {!x.p.automatica && (
                            <CampoEmEuros
                              id={`${id}-${x.p.id}-valor`}
                              rotulo="Valor"
                              valor={x.p.valor}
                              dica={dicaDoValor(x)}
                              erro={erroDaParcela(x.p.id, "valor")}
                              aoMudar={(v) => mudarParcela(x.p.id, { valor: v })}
                              aoSair={() => deixarParcela(x.p.id, "valor")}
                            />
                          )}
                          {!x.p.base && (
                            <CampoDeNota
                              id={`${id}-${x.p.id}-motivo`}
                              rotulo="Motivo"
                              dica="Sem cláusula que a funde, o motivo vai escrito na liquidação."
                              linhas={2}
                              valor={x.p.motivo ?? ""}
                              erro={erroDaParcela(x.p.id, "motivo")}
                              aoMudar={(v) => mudarParcela(x.p.id, { motivo: v })}
                              aoSair={() => deixarParcela(x.p.id, "motivo")}
                            />
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                {erros.mostrar("parcelas", leitura.erros.parcelas) && (
                  <Nota tom="alerta">{leitura.erros.parcelas}</Nota>
                )}
                {tiradas.length > 0 && (
                  <ul className="liquidacao__tiradas" aria-label="Tiradas da proposta">
                    {tiradas.map((x) => (
                      <li key={x.p.id} className="liquidacao__tirada">
                        <span>Tirada: {x.p.descricao}</span>
                        <button
                          type="button"
                          className="o-btn o-btn--ghost o-btn--sm"
                          aria-label={`Repor ${x.p.descricao}`}
                          onClick={() => repor(x)}
                        >
                          Repor
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <button
                  type="button"
                  className="o-btn o-btn--secondary o-btn--sm liquidacao__acrescentar"
                  onClick={acrescentar}
                >
                  <Icone nome="plus" tamanho={16} />
                  Acrescentar parcela
                </button>
              </section>

              <section className="liquidacao__grupo" aria-labelledby={`${id}-congelado-titulo`}>
                <h3 id={`${id}-congelado-titulo`} className="o-overline">Valor congelado</h3>
                {avisoDo106 && <Nota>{avisoDo106}</Nota>}
                <div className="condicoes__par">
                  <CampoEmEuros
                    id={`${id}-congelado`}
                    rotulo="Valor"
                    valor={congeladoEscrito}
                    dica={dicaDoCongelado()}
                    erro={erros.mostrar("congelado", leitura.erros.congelado)}
                    aoMudar={(v) => {
                      setCongeladoMexido(true);
                      mudar("congelado", v);
                    }}
                    aoSair={() => erros.deixar("congelado")}
                  />
                  {congeladoVivo > 0 && (
                    <CampoDeDia
                      id={`${id}-congelado-ate`}
                      rotulo="Até"
                      valor={escrita.congeladoAte}
                      min={eDia(escrita.liquidadaEm) ? escrita.liquidadaEm : undefined}
                      erro={erros.mostrar("congeladoAte", leitura.erros.congeladoAte)}
                      aoMudar={(v) => mudar("congeladoAte", v)}
                      aoSair={() => erros.deixar("congeladoAte")}
                    />
                  )}
                </div>
                {passaO106 && (
                  <Nota tom="aviso">
                    O valor passa uma mensalidade da provisão de consumos, {euros(c.provisaoDeConsumos)}, que é o que o
                    10.6 do regulamento prevê. Pode congelar mais: diga porquê no motivo.
                  </Nota>
                )}
                {prazoDoCongeladoPassou && proposta?.congeladoAte && congeladoVivo > 0 && (
                  <Nota tom="aviso">
                    Os 45 dias do 10.6 do regulamento acabaram a {dia(proposta.congeladoAte)}. Se a factura já chegou,
                    congele até ao dia da liquidação e faça o acerto logo a seguir; se ainda falta, escreva até quando
                    fica o valor congelado, e porquê.
                  </Nota>
                )}
                {/* O motivo fica à vista sempre que conta: com valor congelado e uma
                    razão para o escrever, ou já escrito — guarda-se, e o erro dele
                    nunca fica num campo escondido. */}
                {congeladoVivo > 0
                  && (passaO106 || semBaseParaOCongelado || prazoDoCongeladoPassou || escrita.congeladoMotivo.trim() !== "")
                  && (
                    <CampoDeNota
                      id={`${id}-congelado-motivo`}
                      rotulo="Motivo"
                      opcional
                      linhas={2}
                      valor={escrita.congeladoMotivo}
                      erro={erros.mostrar("congeladoMotivo", leitura.erros.congeladoMotivo)}
                      aoMudar={(v) => mudar("congeladoMotivo", v)}
                      aoSair={() => erros.deixar("congeladoMotivo")}
                    />
                  )}
              </section>

              <CampoDeDia
                id={`${id}-devolver`}
                rotulo="Devolver até"
                opcional
                dica={dicaDaDevolucao()}
                valor={escrita.devolverAte}
                min={eDia(escrita.liquidadaEm) ? escrita.liquidadaEm : undefined}
                erro={erros.mostrar("devolverAte", leitura.erros.devolverAte)}
                aoMudar={(v) => mudar("devolverAte", v)}
                aoSair={() => erros.deixar("devolverAte")}
              />

              <CampoDeNota
                id={`${id}-nota`}
                rotulo="Nota"
                opcional
                dica={`Vai escrita no PDF da liquidação, que ${textos.empresa ? "a empresa" : "o inquilino"} recebe.`}
                valor={escrita.nota}
                erro={erros.mostrar("nota", leitura.erros.nota)}
                aoMudar={(v) => mudar("nota", v)}
                aoSair={() => erros.deixar("nota")}
              />

              <section className="liquidacao__grupo" aria-labelledby={`${id}-contas`}>
                <h3 id={`${id}-contas`} className="o-overline">As contas</h3>
                <dl className="consumos__conta">
                  <div className="consumos__linha">
                    <dt>Caução</dt>
                    <dd>{euros(c.caucao)}</dd>
                  </div>
                  <div className="consumos__linha">
                    <dt>Retém-se</dt>
                    <dd>{euros(vivas.retido)}</dd>
                  </div>
                  {vivas.congelado > 0 && (
                    <div className="consumos__linha">
                      <dt>Fica congelado</dt>
                      <dd>{euros(vivas.congelado)}</dd>
                    </div>
                  )}
                  <div className="consumos__linha is-forte">
                    <dt>Devolve-se agora</dt>
                    <dd>{euros(vivas.aDevolver)}</dd>
                  </div>
                  {dividas.total > 0 && (
                    <div className="consumos__linha">
                      <dt>Fica em dívida</dt>
                      <dd>{euros(dividas.total)}</dd>
                    </div>
                  )}
                </dl>
                {dividas.total > 0 && <Nota tom="aviso">{fraseDaDivida(dividas, textos)}</Nota>}
              </section>
            </div>
          )}

          {atual === "rever" && lida && (
            <Rever
              contrato={c}
              lida={lida}
              textos={textos}
              penal={avisos.daPenal.length > 0 && lida.parcelas.some((p) => p.tipo === "penal")}
              razao={razao}
            />
          )}
        </div>
      </div>
    </Folha>
  );
}

/** O último passo da liquidação: o que fica, as parcelas com o que a caução
 *  cobre de cada uma, as rendas que ficam pagas com ela ("Paga com a caução",
 *  nas Receitas) e as que ela só cobre em parte, e o que acontece a seguir — com as
 *  contas das Receitas: as rendas pagas contam nos meses delas, e só o resto do
 *  que se retém conta no dia da liquidação (`receitasDaLiquidacao`). */
function Rever({ contrato: c, lida, textos, penal, razao }: {
  contrato: Contrato;
  lida: LiquidacaoLida;
  textos: TextosDoContrato;
  /** Se a retenção da caução vai, para a advertência ir com ela. */
  penal: boolean;
  razao: string | null;
}) {
  const comA = comALida(c, lida);
  const contas = contasDaCaucao(comA)!;
  const abatidos = abatimentosDaCaucao(comA);
  const dividas = dividasDasParcelas(contas.cobertas);
  /* As rendas que a caução só cobre em parte: deve-se o resto, que se marca nas
     Receitas quando entrar, e a parte coberta conta como caução retida
     (`rendasNaLiquidacao`, como a regra do dia 8 as lê). */
  const emParte = [...rendasNaLiquidacao(comA)]
    .filter(([, r]) => cent(r.coberto) > 0 && cent(r.coberto) < cent(r.valor))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([mes, r]) => ({ mes: mesPorExtenso(mes), resto: emEuros(cent(r.valor) - cent(r.coberto)), coberto: r.coberto }));
  const pagas = [...abatidos.keys()].sort().map(mesPorExtenso);
  /* A frase da dívida, só quando diz mais do que a nota das rendas em parte: há
     dívida fora das rendas, ou uma renda que a caução já não cobre nada. */
  const semCobertura = [...rendasNaLiquidacao(comA).values()].some((r) => cent(r.coberto) === 0);
  const dizADivida = dividas.fora > 0 || semCobertura;
  const prazo = lida.devolverAte ? ` até ${dia(lida.devolverAte)}` : "";
  /* O que entra nas Receitas no dia da liquidação: o que se retém, menos as
     rendas pagas por inteiro, que contam nos meses delas. Sem acerto nem dívida
     paga, todas as linhas são desse dia. */
  const receitas = receitasDaLiquidacao(comA);
  const comoRenda = emEuros(receitas.filter((r) => r.comoRenda).reduce((t, r) => t + cent(r.valor), 0));
  const semComissao = emEuros(receitas.filter((r) => !r.comoRenda).reduce((t, r) => t + cent(r.valor), 0));
  const noDia = emEuros(cent(comoRenda) + cent(semComissao));

  /* O que fica depois das parcelas, no mesmo painel delas: a conta lê-se de
     cima para baixo, da caução ao que se devolve. */
  const depois: Linha[] = [
    ...(contas.congelado > 0
      ? [{
          rotulo: "Fica congelado",
          valor: `${euros(contas.congelado)}${lida.congeladoAte ? ` até ${dia(lida.congeladoAte)}` : ""}`,
        }]
      : []),
    { rotulo: "Devolve-se agora", valor: `${euros(contas.aDevolver)}${contas.aDevolver > 0 ? prazo : ""}` },
  ];

  return (
    <div className="o-stack novo-contrato__rever">
      <Linhas
        linhas={[
          { rotulo: "Liquidada a", valor: dia(lida.liquidadaEm) },
          { rotulo: "Caução", valor: euros(c.caucao) },
        ]}
      />
      <ContaDasParcelas cobertas={contas.cobertas} retido={contas.retido} divida={dividas.total} depois={depois} />
      {pagas.length > 0 && (
        <Nota>
          {pagas.length === 1 ? `A renda de ${pagas[0]} fica paga` : `As rendas de ${juntar(pagas)} ficam pagas`} com a
          caução, a {dia(lida.liquidadaEm)}: nas Receitas, {pagas.length === 1 ? "o mês passa" : "os meses passam"} a
          {" "}"Paga com a caução", e {pagas.length === 1 ? "sai" : "saem"} da dívida.
        </Nota>
      )}
      {emParte.length === 1 && (
        <Nota tom="aviso">
          Da renda de {emParte[0].mes}, a caução cobre {euros(emParte[0].coberto)}: fica em dívida o resto,
          {" "}{euros(emParte[0].resto)}, que se marca nas Receitas quando entrar. A parte coberta conta como caução
          retida.
        </Nota>
      )}
      {emParte.length > 1 && (
        <Nota tom="aviso">
          Das rendas que a caução só cobre em parte, fica em dívida o resto:
          {" "}{juntar(emParte.map((r) => `${euros(r.resto)} de ${r.mes}`))}. Marca-se nas Receitas quando entrar, e a
          parte coberta conta como caução retida.
        </Nota>
      )}
      {dizADivida && <Nota tom="aviso">{fraseDaDivida(dividas, textos)}</Nota>}
      {penal && <Nota tom="aviso">{advertenciaDoQuarto(textos)}</Nota>}
      {lida.nota && <Nota>{lida.nota}</Nota>}
      <section className="o-stack">
        <h3 className="o-overline">A seguir</h3>
        <ol className="novo-contrato__seguir">
          {/* Não "e não como receita do mês da liquidação": a renda desse mês
              também pode ser das pagas, e conta mesmo nele. */}
          {pagas.length > 0 && (
            <li>
              {pagas.length === 1
                ? `A renda de ${pagas[0]}, paga com a caução, conta como renda cobrada desse mês`
                : `As rendas de ${juntar(pagas)}, pagas com a caução, contam como rendas cobradas desses meses`}, com a
              comissão de gestão, e não como caução retida.
            </li>
          )}
          {noDia > 0 && (
            <li>
              {pagas.length > 0 ? "Fora das rendas que ficam pagas, o que se retém" : "O que se retém"}, {euros(noDia)},
              conta como receita a {dia(lida.liquidadaEm)}
              {cent(comoRenda) > 0 && cent(semComissao) > 0
                ? `: ${euros(comoRenda)} como renda, com a comissão de gestão, e ${euros(semComissao)} sem ela.`
                : cent(comoRenda) > 0 ? ", como renda, com a comissão de gestão." : ", sem a comissão de gestão."}
            </li>
          )}
          {dividas.fora > 0 && (
            <li>
              Quando se pagar o que fica em dívida fora das rendas, {euros(dividas.fora)}, regista-se na ficha do
              contrato, e conta como receita nesse dia; até lá, o contrato fica em atraso.
            </li>
          )}
          {contas.congelado > 0 && (
            <li>
              Ficam congelados {euros(contas.congelado)}
              {lida.congeladoAte ? ` até ${dia(lida.congeladoAte)}` : ""}: quando os meses de consumos que faltam
              fecharem, faz-se o acerto na ficha do contrato, e o que sobrar devolve-se.
            </li>
          )}
          <li>
            {contas.aDevolver > 0
              ? `Devolvem-se ${euros(contas.aDevolver)}${prazo}: registe a devolução na ficha do contrato quando a fizer.`
              : contas.congelado > 0
                ? "Agora não há nada a devolver: o que houver sai do acerto."
                : "Não há nada a devolver."}
          </li>
          <li>
            A liquidação desfaz-se na ficha do contrato enquanto não houver devoluções registadas
            {dividas.fora > 0 ? ", nem pagamentos da dívida" : ""}.
          </li>
        </ol>
      </section>
      <Nota>
        A app não avisa {textos.empresa ? "a empresa, que pagou a caução" : "o inquilino"}. Depois de liquidada, a
        ficha do contrato dá o PDF da liquidação, com cada parcela discriminada, para lhe enviar.
      </Nota>
      {razao && <Nota tom="alerta">{razao}</Nota>}
    </div>
  );
}

/** A frase que a ficha mostra depois de liquidar. */
function fraseDaLiquidacao(lida: LiquidacaoLida, contas: ContasDaCaucao): string {
  const partes = [
    contas.retido > 0 ? `retêm-se ${euros(contas.retido)}` : "não se retém nada",
    ...(contas.congelado > 0
      ? [`ficam congelados ${euros(contas.congelado)}${lida.congeladoAte ? ` até ${dia(lida.congeladoAte)}` : ""}`]
      : []),
    contas.aDevolver > 0 ? `devolvem-se ${euros(contas.aDevolver)}` : "não há nada a devolver agora",
  ];
  const divida = dividasDasParcelas(contas.cobertas).total;
  return `Caução liquidada: ${juntar(partes)}.${divida > 0 ? ` Ficam ${euros(divida)} em dívida.` : ""}`;
}

/* --- O acerto dos consumos ---------------------------------------------------------- */

/** "Fazer o acerto" (caderno das contas do excedente, decisão 13): os meses de
 *  consumos fechados depois da liquidação, que esperam pela caução, saem do
 *  valor congelado; o que o passa fica em dívida de consumos, e uma diferença a
 *  menos devolve-se. A base soma os lançamentos no instante em que grava, e a
 *  folha mostra-os antes. **Devolver o resto** do congelado é a escolha de não
 *  esperar mais: vem marcada quando já não há meses do contrato por fechar, e o
 *  que esses meses derem depois fica em dívida de consumos. */
function FolhaDoAcerto({ aberta, aoFechar, linha, gestao, aoFeito }: {
  aberta: boolean;
  aoFechar: () => void;
  linha: LinhaDeContrato;
  gestao: VistaDaGestao;
  aoFeito: (frase: string) => void;
}) {
  const id = useId();
  const corpo = useRef<HTMLDivElement>(null);
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [em, setEm] = useState("");
  const [liberta, setLiberta] = useState(false);
  const [nota, setNota] = useState("");
  const [razao, setRazao] = useState<string | null>(null);
  const erros = useErros();
  const { hoje } = gestao;
  const c = linha.contrato;
  const l = c.liquidacao;
  const contas = contasDaCaucao(c);
  const porAcertar = consumosPorAcertar(c);
  const mesesPorFechar = mesesPorFecharDoContrato(c, gestao.consumosDaCasa(linha.casa.id)?.meses ?? [], linha.casa.acertoDesde);

  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setEm(hoje);
      setLiberta(mesesPorFechar.length === 0);
      setNota("");
      setRazao(null);
      erros.recomecar();
    }
  }

  if (!l || !contas) return <Folha aberta={false} aoFechar={aoFechar} titulo="Fazer o acerto">{null}</Folha>;

  const erroDoDia = !eDia(em)
    ? "Escreva o dia do acerto."
    : em > hoje ? "O acerto não pode ser depois de hoje."
      : em < l.liquidadaEm ? `O acerto não pode ser antes da liquidação, a ${dia(l.liquidadaEm)}.` : null;
  const erroDaNota = nota.trim().length > 1000 ? "A nota vai até 1000 caracteres." : null;
  const semNada = porAcertar.lancamentos.length === 0 && !liberta;
  /* As contas com este acerto, como a base as vai fazer. */
  const depois = contasDaCaucao({
    ...c,
    liquidacao: { ...l, acertos: [...l.acertos, { id: -1, em, excedente: porAcertar.valor, liberta }] },
  })!;
  const sai = emEuros(cent(depois.excedenteCoberto) - cent(contas.excedenteCoberto));
  const emDividaDe = (x: typeof contas) => cent(x.consumosAcimaDoCongelado) + cent(x.consumosDevolvidosAMais);
  const passa = emEuros(emDividaDe(depois) - emDividaDe(contas));
  const devolve = emEuros(cent(depois.aDevolver) - cent(contas.aDevolver));

  async function guardar() {
    if (erroDoDia || erroDaNota) {
      erros.tentar();
      focarOPrimeiroErro(corpo.current);
      return;
    }
    if (semNada) {
      setRazao("Não há consumos por acertar. Para devolver o que sobra do valor congelado, escolha devolvê-lo.");
      return;
    }
    const r = await fazerAcertoDoCongelado(c.id, { em, liberta, ...(nota.trim() ? { nota: nota.trim() } : {}) });
    if (!r.ok) {
      setRazao(r.razao);
      return;
    }
    aoFechar();
    const partes = [
      sai !== 0 ? `${sai > 0 ? "saem" : "voltam"} ${euros(Math.abs(sai))} ${sai > 0 ? "do" : "ao"} valor congelado` : null,
      passa > 0 ? `${euros(passa)} ficam em dívida de consumos` : null,
      devolve > 0 ? `ficam mais ${euros(devolve)} a devolver` : null,
    ].filter((x): x is string => Boolean(x));
    aoFeito(`Acerto feito${partes.length > 0 ? `: ${juntar(partes)}` : ""}.`);
  }

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Fazer o acerto"
      subtitulo={subtituloDe(linha)}
      rodape={<Rodape aoFechar={aoFechar} aoGuardar={guardar} rotulo="Fazer o acerto" />}
    >
      <div ref={corpo} className="liquidacao">
        <Linhas
          linhas={[
            { rotulo: "Congelado", valor: euros(contas.congelado) },
            ...(l.acertos.length > 0 ? [{ rotulo: "Já saiu dele", valor: euros(contas.excedenteCoberto) }] : []),
            { rotulo: fimEfectivo(c) < hoje ? "O contrato acabou a" : "O contrato acaba a", valor: dia(fimEfectivo(c)) },
          ]}
        />
        {porAcertar.lancamentos.length > 0 ? (
          <section className="liquidacao__grupo" aria-labelledby={`${id}-meses`}>
            <h3 id={`${id}-meses`} className="o-overline">Os meses de consumos</h3>
            <dl className="consumos__conta">
              {porAcertar.lancamentos.map((x) => (
                <div key={x.id} className="consumos__linha caucao__parcela">
                  <dt>
                    <span className="caucao__descricao">{mesPorExtenso(x.mes)}</span>
                    <span>
                      {x.contratoId === c.id ? "deste contrato" : "do contrato anterior, cuja caução passou para este"}
                      {" "}· fechado a {dia(x.em)}
                    </span>
                  </dt>
                  <dd>{euros(x.lancado)}</dd>
                </div>
              ))}
              <div className="consumos__linha is-forte">
                <dt>{cent(porAcertar.valor) >= 0 ? "Acima do limite" : "Pagos a mais"}</dt>
                <dd>{euros(Math.abs(porAcertar.valor))}</dd>
              </div>
            </dl>
          </section>
        ) : (
          <Nota>
            Não há meses fechados à espera da caução: o acerto só pode devolver o que sobra do valor congelado.
          </Nota>
        )}
        {mesesPorFechar.length > 0 && (
          <Nota tom="aviso">
            {mesesPorFechar.length === 1 ? "Ainda não fechou" : "Ainda não fecharam"} {mesesDosConsumos(mesesPorFechar)}.
            {" "}Se devolver já o resto do valor congelado, o que {mesesPorFechar.length === 1 ? "esse mês der" : "esses meses derem"}
            {" "}fica em dívida de consumos.
          </Nota>
        )}
        <label className="o-choice">
          <input type="checkbox" checked={liberta} onChange={(e) => { setLiberta(e.target.checked); setRazao(null); }} />
          <span className="o-choice__box" />
          <span className="o-choice__text">
            <span>Devolver o resto do valor congelado</span>
            <span className="o-choice__desc">
              A caução deixa de esperar pelos consumos: o que sobrar do congelado junta-se ao que há a devolver.
            </span>
          </span>
        </label>
        <CampoDeDia
          id={`${id}-dia`}
          rotulo="Dia do acerto"
          valor={em}
          min={l.liquidadaEm}
          max={hoje}
          erro={erros.mostrar("dia", erroDoDia)}
          aoMudar={(v) => {
            setEm(v);
            setRazao(null);
          }}
          aoSair={() => erros.deixar("dia")}
        />
        {!semNada && (
          <dl className="consumos__conta">
            <div className="consumos__linha">
              <dt>{sai >= 0 ? "Sai do congelado" : "Volta ao congelado"}</dt>
              <dd>{euros(Math.abs(sai))}</dd>
            </div>
            {passa > 0 && (
              <div className="consumos__linha">
                <dt>Passa o congelado, em dívida de consumos</dt>
                <dd>{euros(passa)}</dd>
              </div>
            )}
            <div className="consumos__linha is-forte">
              <dt>Fica a devolver</dt>
              <dd>{euros(Math.max(0, devolve))}</dd>
            </div>
          </dl>
        )}
        <CampoDeNota
          id={`${id}-nota`}
          rotulo="Nota"
          opcional
          dica="Vai escrita no PDF da liquidação."
          valor={nota}
          erro={erros.mostrar("nota", erroDaNota)}
          aoMudar={(v) => {
            setNota(v);
            setRazao(null);
          }}
          aoSair={() => erros.deixar("nota")}
        />
        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
    </Folha>
  );
}

/* --- Manter congelado ------------------------------------------------------------- */

/** "Manter congelado": passado o prazo do valor congelado sem factura, o gestor
 *  mantém-no até outro dia, com o motivo, que fica escrito na liquidação
 *  (decisão 3 do caderno). */
function FolhaDeManter({ aberta, aoFechar, contrato: c, textos, hoje, aoFeito }: {
  aberta: boolean;
  aoFechar: () => void;
  contrato: Contrato;
  textos: TextosDoContrato;
  hoje: string;
  aoFeito: (frase: string) => void;
}) {
  const id = useId();
  const corpo = useRef<HTMLDivElement>(null);
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [ate, setAte] = useState("");
  const [motivo, setMotivo] = useState("");
  const [razao, setRazao] = useState<string | null>(null);
  const erros = useErros();
  const l = c.liquidacao;
  const contas = contasDaCaucao(c);

  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setAte("");
      setMotivo(l?.congeladoMotivo ?? "");
      setRazao(null);
      erros.recomecar();
    }
  }

  if (!l || !contas) return <Folha aberta={false} aoFechar={aoFechar} titulo="Manter congelado">{null}</Folha>;

  const erroDoDia = !eDia(ate)
    ? "Escreva até quando fica o valor congelado."
    : ate < hoje ? "O valor congelado não pode ficar até um dia que já passou." : null;
  const erroDoMotivo = !motivo.trim()
    ? "Para manter o valor congelado, escreva o motivo."
    : motivo.trim().length > 1000 ? "O motivo vai até 1000 caracteres." : null;

  async function guardar() {
    if (erroDoDia || erroDoMotivo) {
      erros.tentar();
      focarOPrimeiroErro(corpo.current);
      return;
    }
    const r = await manterCongelado(c.id, ate, motivo.trim());
    if (!r.ok) {
      setRazao(r.razao);
      return;
    }
    aoFechar();
    aoFeito(`O valor congelado, ${euros(contas!.congelado)}, fica até ${dia(ate)}.`);
  }

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Manter congelado"
      rodape={<Rodape aoFechar={aoFechar} aoGuardar={guardar} rotulo="Manter congelado" />}
    >
      <div ref={corpo} className="liquidacao">
        <p className="o-body">
          {l.congeladoAte
            ? `O prazo ${temO106(textos) ? "do 10.6 do regulamento " : ""}acabou a ${dia(l.congeladoAte)}. `
            : ""}
          Escreva até quando ficam congelados {euros(contas.congelado)}, e porquê: o motivo fica escrito na liquidação.
        </p>
        <CampoDeDia
          id={`${id}-ate`}
          rotulo="Até"
          valor={ate}
          min={hoje}
          erro={erros.mostrar("ate", erroDoDia)}
          aoMudar={(v) => {
            setAte(v);
            setRazao(null);
          }}
          aoSair={() => erros.deixar("ate")}
        />
        <CampoDeNota
          id={`${id}-motivo`}
          rotulo="Motivo"
          dica="Por exemplo, que a factura da luz ainda não chegou."
          valor={motivo}
          erro={erros.mostrar("motivo", erroDoMotivo)}
          aoMudar={(v) => {
            setMotivo(v);
            setRazao(null);
          }}
          aoSair={() => erros.deixar("motivo")}
        />
        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
    </Folha>
  );
}

/* --- Registar devolução ------------------------------------------------------------ */

/** "Registar devolução": cada vez que se devolve dinheiro da caução, o dia e o
 *  valor. Propõe o que falta devolver; devolver mais do que isso avisa, e a
 *  base só recusa o que passe a caução. */
function FolhaDaDevolucao({ aberta, aoFechar, contrato: c, hoje, aoFeito }: {
  aberta: boolean;
  aoFechar: () => void;
  contrato: Contrato;
  hoje: string;
  aoFeito: (frase: string) => void;
}) {
  const id = useId();
  const corpo = useRef<HTMLDivElement>(null);
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [data, setData] = useState("");
  const [valor, setValor] = useState("");
  const [nota, setNota] = useState("");
  const [razao, setRazao] = useState<string | null>(null);
  const erros = useErros();
  const contas = contasDaCaucao(c);

  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setData(hoje);
      setValor(contas && contas.falta > 0 ? eurosParaEscrever(contas.falta) : "");
      setNota("");
      setRazao(null);
      erros.recomecar();
    }
  }

  if (!contas || !c.liquidacao) {
    return <Folha aberta={false} aoFechar={aoFechar} titulo="Registar devolução">{null}</Folha>;
  }

  const lido = lerEuros(valor);
  const erroDoDia = !eDia(data)
    ? "Escreva o dia da devolução."
    : data > hoje ? "A devolução não pode ser depois de hoje."
      : c.caucaoRecebidaEm && data < c.caucaoRecebidaEm
        ? `A devolução não pode ser antes de a caução ter entrado, a ${dia(c.caucaoRecebidaEm)}.`
        : null;
  /* Só se devolve o que a liquidação diz que sobra (`registar_devolucao`, com
     as mesmas palavras): devolver mais é mudar o que se retém, e isso faz-se
     desfazendo a liquidação. */
  const erroDoValor = lido === undefined || lido <= 0 || lido > 99_999.99
    ? "O valor devolvido vai de 0,01 € a 99 999,99 €, com cêntimos no máximo."
    : cent(lido) > cent(contas.falta)
      ? `O que se devolve não pode passar o que a liquidação deixa devolver, ${euros(contas.falta)}. Para devolver `
        + "mais, desfaça a liquidação e faça-a outra vez."
      : null;
  const erroDaNota = nota.trim().length > 1000 ? "A nota vai até 1000 caracteres." : null;
  const resta = lido !== undefined ? emEuros(Math.max(0, cent(contas.falta) - cent(lido))) : contas.falta;

  async function guardar() {
    if (erroDoDia || erroDoValor || erroDaNota || lido === undefined) {
      erros.tentar();
      focarOPrimeiroErro(corpo.current);
      return;
    }
    const r = await registarDevolucao(c.id, { data, valor: lido, ...(nota.trim() ? { nota: nota.trim() } : {}) });
    if (!r.ok) {
      setRazao(r.razao);
      return;
    }
    aoFechar();
    aoFeito(`Devolução registada: ${euros(lido)} a ${dia(data)}.${resta > 0
      ? ` Falta devolver ${euros(resta)}.`
      : contas!.congeladoPorAcertar ? " O valor congelado continua à espera do acerto."
        : contas!.dividaPorPagar > 0
          ? ` Ficam ${euros(contas!.dividaPorPagar)} em dívida fora das rendas: a caução fecha quando se registarem pagos.`
          : " A caução fica fechada."}`);
  }

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Registar devolução"
      rodape={<Rodape aoFechar={aoFechar} aoGuardar={guardar} rotulo="Registar" />}
    >
      <div ref={corpo} className="liquidacao">
        <Linhas
          linhas={[
            { rotulo: "Falta devolver", valor: euros(contas.falta) },
            ...(c.liquidacao.devolverAte ? [{ rotulo: "Devolver até", valor: dia(c.liquidacao.devolverAte) }] : []),
          ]}
        />
        <CampoDeDia
          id={`${id}-dia`}
          rotulo="Devolvida a"
          valor={data}
          min={c.caucaoRecebidaEm}
          max={hoje}
          erro={erros.mostrar("dia", erroDoDia)}
          aoMudar={(v) => {
            setData(v);
            setRazao(null);
          }}
          aoSair={() => erros.deixar("dia")}
        />
        <CampoEmEuros
          id={`${id}-valor`}
          rotulo="Valor"
          valor={valor}
          dica={!erroDoValor && resta > 0
            ? `Ficam ${euros(resta)} por devolver, que se registam quando os pagar.`
            : "Se devolver só uma parte, escreva o valor dela: o resto fica por devolver."}
          erro={erros.mostrar("valor", erroDoValor)}
          aoMudar={(v) => {
            setValor(v);
            setRazao(null);
          }}
          aoSair={() => erros.deixar("valor")}
        />
        <CampoDeNota
          id={`${id}-nota`}
          rotulo="Nota"
          opcional
          dica="Por exemplo, a conta para onde se transferiu."
          linhas={2}
          valor={nota}
          erro={erros.mostrar("nota", erroDaNota)}
          aoMudar={(v) => {
            setNota(v);
            setRazao(null);
          }}
          aoSair={() => erros.deixar("nota")}
        />
        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
    </Folha>
  );
}

/* --- Registar um pagamento da dívida ------------------------------------------------- */

/** "Registar um pagamento": o que entrou de uma dívida do contrato fora das
 *  rendas, em parte ou por inteiro (caderno das contas do excedente, decisão 14).
 *  Da **saída**, o que a liquidação deixou para lá da caução (10.5 do regulamento
 *  de quarto, 15.4 da casa inteira): entra nas Receitas nesse dia, como "Dívida
 *  da saída paga" — o pré-aviso e a cláusula penal como renda, com a comissão —.
 *  Dos **consumos**, o excedente sem renda nem caução e o que passou do valor
 *  congelado: entra sem comissão; e, quando é o contrato que pagou a mais, o
 *  registo é a devolução. Nunca à parte como receita avulsa, que contava duas
 *  vezes. As rendas em dívida não entram aqui: marcam-se nas Receitas, mês a mês. */
function FolhaDoPagamentoDaDivida({ aberta, aoFechar, linha, origem, textos, hoje, aoFeito }: {
  aberta: boolean;
  aoFechar: () => void;
  linha: LinhaDeContrato;
  origem: "saida" | "consumos";
  textos: TextosDoContrato | null;
  hoje: string;
  aoFeito: (frase: string) => void;
}) {
  const id = useId();
  const corpo = useRef<HTMLDivElement>(null);
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [em, setEm] = useState("");
  const [valor, setValor] = useState("");
  const [nota, setNota] = useState("");
  const [razao, setRazao] = useState<string | null>(null);
  const erros = useErros();
  const c = linha.contrato;
  const l = c.liquidacao;
  const contas = contasDaCaucao(c);
  const consumos = dividaDeConsumos(c);
  /* O que falta: da saída, o que a liquidação deixou por pagar; dos consumos, o
     saldo, a pagar (positivo) ou a devolver (negativo). */
  const falta = origem === "saida" ? contas?.dividaPorPagar ?? 0 : Math.abs(consumos.saldo);
  const devolucao = origem === "consumos" && consumos.saldo < 0;
  const desde = origem === "saida" ? l?.liquidadaEm : c.inicio;

  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setEm(hoje);
      setValor(falta > 0 ? eurosParaEscrever(falta) : "");
      setNota("");
      setRazao(null);
      erros.recomecar();
    }
  }

  const titulo = devolucao ? "Registar a devolução" : "Registar um pagamento";
  if (!desde || falta <= 0) return <Folha aberta={false} aoFechar={aoFechar} titulo={titulo}>{null}</Folha>;

  const clausula = textos ? clausulaDaDivida(textos) : null;
  /* A cláusula penal e o pré-aviso contam como renda, com a comissão; o resto
     não (`receitasDaLiquidacao`). */
  const porCobrir = origem === "saida" ? contas?.porCobrir ?? [] : [];
  const deRenda = [...new Set(porCobrir.flatMap(({ parcela }) =>
    (PARCELAS_DE_RENDA.has(parcela.tipo) ? [NOMES_DE_RENDA[parcela.tipo] ?? "as rendas"] : [])))];
  const semRenda = porCobrir.some(({ parcela }) => !PARCELAS_DE_RENDA.has(parcela.tipo));
  const comoSeConta = deRenda.length > 0 && semRenda
    ? `: ${juntar(deRenda)} como renda, na base da comissão de gestão, e o resto sem ela`
    : deRenda.length > 0 ? ", como renda, na base da comissão de gestão" : ", sem a comissão de gestão";
  const lido = lerEuros(valor);
  const erroDoDia = !eDia(em)
    ? `Escreva o dia ${devolucao ? "da devolução" : "do pagamento"}.`
    : em > hoje ? `${devolucao ? "A devolução" : "O pagamento"} não pode ser depois de hoje.`
      : em < desde
        ? `${devolucao ? "A devolução" : "O pagamento"} não pode ser antes ${origem === "saida" ? "da liquidação" : "de o contrato começar"}, a ${dia(desde)}.`
        : null;
  const erroDoValor = lido === undefined || lido <= 0 || lido > 99_999.99
    ? "O valor vai de 0,01 € a 99 999,99 €, com cêntimos no máximo."
    : cent(lido) > cent(falta) ? `${devolucao ? "A devolução" : "O pagamento"} não pode passar ${euros(falta)}.` : null;
  const erroDaNota = nota.trim().length > 1000 ? "A nota vai até 1000 caracteres." : null;
  const resta = lido !== undefined ? emEuros(Math.max(0, cent(falta) - cent(lido))) : falta;

  async function guardar() {
    if (erroDoDia || erroDoValor || erroDaNota || lido === undefined) {
      erros.tentar();
      focarOPrimeiroErro(corpo.current);
      return;
    }
    const r = await registarPagamentoDeDivida(c.id, { origem, data: em, valor: lido, ...(nota.trim() ? { nota: nota.trim() } : {}) });
    if (!r.ok) {
      setRazao(r.razao);
      return;
    }
    aoFechar();
    aoFeito(devolucao
      ? `Devolução de ${euros(lido)} registada a ${dia(em)}.${resta > 0 ? ` Falta devolver ${euros(resta)}.` : ""}`
      : `Pagamento de ${euros(lido)} registado a ${dia(em)}: entra nas Receitas nesse dia.${resta > 0 ? ` Falta pagar ${euros(resta)}.` : ""}`);
  }

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo={titulo}
      subtitulo={subtituloDe(linha)}
      rodape={<Rodape aoFechar={aoFechar} aoGuardar={guardar} rotulo="Registar" />}
    >
      <div ref={corpo} className="liquidacao">
        {/* Não pelas `Linhas`, que levam a chave pelo rótulo: duas parcelas
            podem ter a mesma descrição. */}
        <dl className="consumos__conta">
          {porCobrir.length > 1 && porCobrir.map(({ parcela, valor: v }) => (
            <div key={parcela.id} className="consumos__linha">
              <dt>{parcela.descricao}</dt>
              <dd>{euros(v)}</dd>
            </div>
          ))}
          <div className="consumos__linha is-forte">
            <dt>{devolucao ? "A devolver dos consumos" : origem === "consumos" ? "Dívida de consumos por pagar" : "Por pagar fora das rendas"}</dt>
            <dd>{euros(falta)}</dd>
          </div>
        </dl>
        <p className="o-body">
          {devolucao
            ? "O que o contrato pagou a mais nos consumos e já não tem renda nem caução onde o receber. Registe o que devolveu."
            : origem === "consumos"
              ? "O excedente dos consumos que não coube numa renda nem na caução. Registe o que entrou, de uma vez ou em parte."
              : `O que a caução não cobriu e se paga à parte${clausula ? ` (${clausula})` : ""}. Registe o que entrou, de uma vez ou em parte.`}
        </p>
        <CampoDeDia
          id={`${id}-dia`}
          rotulo={devolucao ? "Devolvida a" : "Paga a"}
          valor={em}
          min={desde}
          max={hoje}
          erro={erros.mostrar("dia", erroDoDia)}
          aoMudar={(v) => {
            setEm(v);
            setRazao(null);
          }}
          aoSair={() => erros.deixar("dia")}
        />
        <CampoEmEuros
          id={`${id}-valor`}
          rotulo="Valor"
          valor={valor}
          erro={erros.mostrar("valor", erroDoValor)}
          aoMudar={(v) => {
            setValor(v);
            setRazao(null);
          }}
          aoSair={() => erros.deixar("valor")}
        />
        <CampoDeNota
          id={`${id}-nota`}
          rotulo="Nota"
          opcional
          linhas={2}
          valor={nota}
          erro={erros.mostrar("nota", erroDaNota)}
          aoMudar={(v) => {
            setNota(v);
            setRazao(null);
          }}
          aoSair={() => erros.deixar("nota")}
        />
        {!devolucao && (
          <Nota>
            Entra nas Receitas nesse dia, como "{origem === "saida" ? "Dívida da saída paga" : "Dívida de consumos paga"}"
            {origem === "saida" ? comoSeConta : ", sem a comissão de gestão"}. Não a registe também como receita avulsa,
            que contava duas vezes.
          </Nota>
        )}
        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
    </Folha>
  );
}

/* --- O acerto entre as duas dívidas ------------------------------------------------- */

/** A frase de um acerto desfeito, dos dois lados: desfazer um registo desfaz o
 *  outro (`desfazer_pagamento_de_divida`). */
const FRASE_DO_ACERTO_DESFEITO = (valor: number) =>
  `Acerto de ${euros(Math.abs(valor))} desfeito: a dívida da saída e a devolução dos consumos voltam a estar por fazer.`;

/** "Acertar com a dívida da saída" (decidido a 27 de outubro de 2026): um
 *  contrato que pagou consumos a mais, sem renda nem caução onde os receber, e
 *  que ainda deve parte da saída, não precisa de receber de um lado e pagar do
 *  outro. O menor dos dois fica devolvido dos consumos e pago da dívida da saída,
 *  no mesmo dia, num par de registos que se desfaz junto. Nas Receitas, um entra
 *  e o outro sai. */
function FolhaDoAcertoDasDividas({ aberta, aoFechar, linha, hoje, aoFeito }: {
  aberta: boolean;
  aoFechar: () => void;
  linha: LinhaDeContrato;
  hoje: string;
  aoFeito: (frase: string) => void;
}) {
  const id = useId();
  const corpo = useRef<HTMLDivElement>(null);
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [em, setEm] = useState("");
  const [razao, setRazao] = useState<string | null>(null);
  const erros = useErros();
  const c = linha.contrato;
  const acerto = acertoDasDividas(c);
  const desde = c.liquidacao?.liquidadaEm;

  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setEm(hoje);
      setRazao(null);
      erros.recomecar();
    }
  }

  const titulo = "Acertar com a dívida da saída";
  if (!acerto || !desde) return <Folha aberta={false} aoFechar={aoFechar} titulo={titulo}>{null}</Folha>;

  const erroDoDia = !eDia(em)
    ? "Escreva o dia do acerto."
    : em > hoje ? "O acerto não pode ser depois de hoje."
      : em < desde ? `O acerto não pode ser antes da liquidação, a ${dia(desde)}.` : null;
  const ficaDaSaida = emEuros(cent(acerto.saida) - cent(acerto.valor));
  const ficaDosConsumos = emEuros(cent(acerto.consumos) - cent(acerto.valor));

  async function guardar() {
    if (erroDoDia) {
      erros.tentar();
      focarOPrimeiroErro(corpo.current);
      return;
    }
    const r = await acertarAsDividas(c.id, em);
    if (!r.ok) {
      setRazao(r.razao);
      return;
    }
    aoFechar();
    aoFeito(`Acertados ${euros(acerto!.valor)} a ${dia(em)}: ficam devolvidos dos consumos e pagos da dívida da saída.${
      ficaDaSaida > 0 ? ` Faltam pagar ${euros(ficaDaSaida)} da saída.` : ""}${
      ficaDosConsumos > 0 ? ` Faltam devolver ${euros(ficaDosConsumos)} dos consumos.` : ""}`);
  }

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo={titulo}
      subtitulo={subtituloDe(linha)}
      rodape={<Rodape aoFechar={aoFechar} aoGuardar={guardar} rotulo="Acertar" />}
    >
      <div ref={corpo} className="liquidacao">
        <dl className="consumos__conta">
          <div className="consumos__linha">
            <dt>A devolver dos consumos</dt>
            <dd>{euros(acerto.consumos)}</dd>
          </div>
          <div className="consumos__linha">
            <dt>Por pagar da dívida da saída</dt>
            <dd>{euros(acerto.saida)}</dd>
          </div>
          <div className="consumos__linha is-forte">
            <dt>Acerta-se</dt>
            <dd>{euros(acerto.valor)}</dd>
          </div>
        </dl>
        <p className="o-body">
          {ficaDaSaida > 0
            ? `Os consumos pagos a mais abatem à dívida da saída, que fica com ${euros(ficaDaSaida)} por pagar.`
            : ficaDosConsumos > 0
              ? `A dívida da saída fica paga, e ficam ${euros(ficaDosConsumos)} dos consumos por devolver.`
              : "A dívida da saída fica paga, e não fica nada dos consumos por devolver."}
        </p>
        <CampoDeDia
          id={`${id}-dia`}
          rotulo="Acertado a"
          valor={em}
          min={desde}
          max={hoje}
          erro={erros.mostrar("dia", erroDoDia)}
          aoMudar={(v) => {
            setEm(v);
            setRazao(null);
          }}
          aoSair={() => erros.deixar("dia")}
        />
        <Nota>
          Fica um registo de cada lado, no mesmo dia: a devolução dos consumos e o pagamento da dívida da saída. Nas
          Receitas, um entra e o outro sai, e nenhum dinheiro se mexe. Desfazer um desfaz os dois.
        </Nota>
        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
    </Folha>
  );
}

/* --- A dívida de consumos ------------------------------------------------------------ */

/** A secção "Dívida de consumos" da ficha do contrato (caderno das contas do
 *  excedente, decisão 14): o excedente dos consumos que não coube numa renda nem
 *  na caução — o contrato já tinha acabado, sem caução, ou com ela já devolvida —
 *  e o que os acertos do valor congelado deixaram para lá dele. É do contrato, e
 *  aparece mesmo sem caução. Paga-se por registos, como a dívida da saída, e põe
 *  o contrato e a pessoa "Em atraso" até estar paga. A menos, é dinheiro a
 *  devolver, e regista-se a devolução. */
export function DividaDeConsumosDoContrato({ linha, gestao }: { linha: LinhaDeContrato; gestao: VistaDaGestao }) {
  const [aberta, setAberta] = useState(false);
  const [aAcertar, setAAcertar] = useState(false);
  const [feito, setFeito] = useState<{ contratoId: string; frase: string } | null>(null);
  const [recusa, setRecusa] = useState<{ contratoId: string; razao: string } | null>(null);
  const c = linha.contrato;
  const d = dividaDeConsumos(c);
  const pagos = (c.dividasPagas ?? []).filter((x) => x.origem === "consumos");
  const lancamentos = (c.consumos ?? []).filter((x) => x.contratoId === c.id
    && (x.destino === "divida" || x.destino === "devolver"));
  const contasDela = contasDaCaucao(c);
  const doCongelado = contasDela ? emEuros(cent(contasDela.consumosAcimaDoCongelado) + cent(contasDela.consumosDevolvidosAMais)) : 0;
  if (cent(d.devido) === 0 && pagos.length === 0) return null;

  const frase = feito?.contratoId === c.id ? feito.frase : null;
  const razao = recusa?.contratoId === c.id ? recusa.razao : null;
  const devolver = cent(d.saldo) < 0;
  const acerto = acertoDasDividas(c);

  return (
    <Seccao
      nivel={2}
      titulo="Dívida de consumos"
      linhas={[
        { rotulo: devolver ? "A devolver" : "Por pagar", valor: euros(Math.abs(d.saldo)) },
        ...(cent(d.pago) !== 0 ? [{ rotulo: d.pago > 0 ? "Pago" : "Devolvido", valor: euros(Math.abs(d.pago)) }] : []),
      ]}
    >
      <FolhaDoPagamentoDaDivida
        aberta={aberta}
        aoFechar={() => setAberta(false)}
        linha={linha}
        origem="consumos"
        textos={null}
        hoje={gestao.hoje}
        aoFeito={(texto) => { setFeito({ contratoId: c.id, frase: texto }); setRecusa(null); }}
      />
      <FolhaDoAcertoDasDividas
        aberta={aAcertar}
        aoFechar={() => setAAcertar(false)}
        linha={linha}
        hoje={gestao.hoje}
        aoFeito={(texto) => { setFeito({ contratoId: c.id, frase: texto }); setRecusa(null); }}
      />
      <OQueSeFez frase={frase} />
      <dl className="consumos__conta">
        {lancamentos.map((x) => (
          <div key={x.id} className="consumos__linha caucao__parcela">
            <dt>
              <span className="caucao__descricao">Consumos de {mesPorExtenso(x.mes).replace(/^./, (l) => l.toLowerCase())}</span>
              <span>{x.lancado < 0 ? "pagos a mais, sem renda nem caução" : "sem renda nem caução"} · a {dia(x.em)}</span>
            </dt>
            <dd>{euros(x.lancado)}</dd>
          </div>
        ))}
        {doCongelado > 0 && (
          <div className="consumos__linha caucao__parcela">
            <dt>
              <span className="caucao__descricao">Acima do valor congelado</span>
              <span>nos acertos da caução</span>
            </dt>
            <dd>{euros(doCongelado)}</dd>
          </div>
        )}
      </dl>
      {cent(d.saldo) > 0 ? (
        <Nota tom="aviso">
          {linha.empresa !== undefined && `${devedorDaEmpresa(linha.empresa)} deve-a, e cobra-se à empresa. `}
          O contrato fica em atraso até se registar pago. Conta nas Receitas no dia em que se pagar, sem a comissão de
          gestão: registe-o aqui, e não como receita avulsa.
        </Nota>
      ) : devolver && acerto ? (
        <Nota tom="aviso">
          Este contrato pagou a mais nos consumos e já não tem renda nem caução onde o receber, mas ainda deve{" "}
          {euros(acerto.saida)} da saída: acerte um com o outro, em vez de devolver de um lado e cobrar do outro.
        </Nota>
      ) : devolver ? (
        <Nota tom="aviso">
          Este contrato pagou a mais nos consumos e já não tem renda nem caução onde o receber: devolve-se
          {linha.empresa !== undefined ? " à empresa" : ""}.
        </Nota>
      ) : null}
      {pagos.length > 0 && (
        <div className="residente__lista">
          {pagos.map((x) => (
            <CartaoDoPagamento
              key={x.id}
              pagamento={x}
              aoDesfazer={async () => {
                const r = await desfazerPagamentoDeDivida(x.id);
                if (!r.ok) setRecusa({ contratoId: c.id, razao: r.razao });
                else {
                  setFeito({
                    contratoId: c.id,
                    frase: x.compensa
                      ? FRASE_DO_ACERTO_DESFEITO(x.valor)
                      : `${x.valor < 0 ? "Devolução" : "Pagamento"} de ${euros(Math.abs(x.valor))} desfeito${x.valor < 0 ? "a" : ""}.`,
                  });
                  setRecusa(null);
                }
              }}
            />
          ))}
        </div>
      )}
      {razao && <Nota tom="alerta">{razao}</Nota>}
      {cent(d.saldo) !== 0 && (
        <div className="editar-casa__accoes">
          {devolver && acerto && (
            <button type="button" className="o-btn o-btn--secondary o-btn--sm" onClick={() => { setRecusa(null); setAAcertar(true); }}>
              <Icone nome="check" tamanho={16} />
              Acertar com a dívida da saída
            </button>
          )}
          <button type="button" className="o-btn o-btn--secondary o-btn--sm" onClick={() => { setRecusa(null); setAberta(true); }}>
            <Icone nome={devolver ? "euro" : "check"} tamanho={16} />
            {devolver ? "Registar a devolução" : "Registar um pagamento"}
          </button>
        </div>
      )}
    </Seccao>
  );
}

/* --- Desfazer a liquidação ---------------------------------------------------------- */

/** "Desfazer a liquidação": a pergunta antes de a caução voltar a estar por
 *  liquidar. Fica na base, marcada como desfeita. Com devoluções registadas a
 *  base recusa, e a folha di-lo antes de se carregar. */
function FolhaDeDesfazerALiquidacao({ aberta, aoFechar, contratoId, devolucoes, aoDesfazer }: {
  aberta: boolean;
  aoFechar: () => void;
  contratoId: string;
  devolucoes: number;
  aoDesfazer: (frase: string) => void;
}) {
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [razao, setRazao] = useState<string | null>(null);

  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) setRazao(null);
  }

  async function desfazer() {
    const r = await recomecarCaucao(contratoId);
    if (!r.ok) {
      setRazao(r.razao);
      return;
    }
    aoFechar();
    aoDesfazer("Desfeito: a caução volta a estar toda por acertar.");
  }

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Recomeçar o acerto da caução?"
      rodape={
        <>
          <button type="button" className="o-btn marcar__voltar" onClick={aoFechar}>Cancelar</button>
          <BotaoDeGuardar className="o-btn o-btn--danger" aoCarregar={desfazer}>Recomeçar</BotaoDeGuardar>
        </>
      }
    >
      <div className="o-stack">
        <p className="o-body">
          A caução volta a estar toda por acertar: sai o que se reteve e o que se registou como devolvido, e as rendas
          que ela pagava voltam a contar-se como antes.
        </p>
        {devolucoes > 0 && (
          <Nota tom="aviso">
            {devolucoes === 1 ? "Sai também a devolução registada" : `Saem também as ${devolucoes} devoluções registadas`}:
            se o dinheiro foi mesmo devolvido, registe-o outra vez.
          </Nota>
        )}
        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
    </Folha>
  );
}

/** "A mensalidade de novembro de 2026 (490,00 €, a 3 Nov 2026) entrou depois de
 *  o contrato acabar: é dinheiro a devolver ao inquilino, à parte da caução."
 *  O valor é o que entrou no banco (`valorNoBanco`): o retido na fonte por uma
 *  empresa foi para as Finanças, e não se devolve. `aQuem`: "ao inquilino",
 *  "aos inquilinos" ou "à empresa". */
function fraseDasPagasFora(pagas: readonly Pagamento[], aQuem: string): string {
  const cada = pagas.map((p) => `de ${nomeDoMes(p.mes).toLowerCase()} de ${p.mes.slice(0, 4)} `
    + `(${euros(valorNoBanco(p))}, a ${dia(p.data ?? "")})`);
  const lista = cada.length === 1 ? cada[0] : `${cada.slice(0, -1).join(", ")} e ${cada[cada.length - 1]}`;
  const total = pagas.reduce((s, p) => s + cent(valorNoBanco(p)), 0) / 100;
  return cada.length === 1
    ? `A mensalidade ${lista} é de um mês em que o contrato já tinha acabado: não conta nas Receitas, e é dinheiro a `
      + `devolver ${aQuem}, à parte da caução.`
    : `As mensalidades ${lista} são de meses em que o contrato já tinha acabado: não contam nas Receitas, e são `
      + `dinheiro a devolver ${aQuem}, à parte da caução, ${euros(total)} ao todo.`;
}
