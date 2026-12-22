import { useMemo, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { Pagina } from "./Pagina";
import { EstadoVazio } from "../componentes/EstadoVazio";
import { Seletor } from "../componentes/Seletor";
import { FiltroEmMenu, ListaDeEscolhaUnica } from "../componentes/FiltroEmMenu";
import { Indicadores } from "../componentes/Indicadores";
import { Nota } from "../componentes/Nota";
import { BotaoDoPdf } from "../componentes/Fichas";
import { Grafico } from "../componentes/grafico/Grafico";
import { Colunas } from "../componentes/grafico/Colunas";
import { Icone } from "../lib/Icone";
import { contagem, diaEMes, euros, percentagem } from "../lib/formato";
import { useGestao } from "../gestao/dados";
import { topoDaEscala } from "../gestao/painel";
import {
  arvoreDoRelatorio, blocosDaRentabilidade, colunasDaConta, comSinal, despesasNoPeriodo, emailDoRelatorio, estadoDaRenda,
  fimDaRentabilidade, fraseDaRentabilidade, fraseDoRelatorio, impostosDe, linhasDaConta, mailto, mesesDaMedia,
  nomeDoFicheiroDoRelatorio, notasDaRentabilidade, legendaDoCreditoNoPeriodo, notasDoRelatorio, ocupacaoDaCasa, opcoesDoAmbito, oQueSaiDoFluxo,
  primeiroAnoDasCasas, quemArrendaNoRelatorio, relatorioDoPeriodo, taxa, valorDaConta, variacao, variacaoDaLinha,
} from "../gestao/relatorios";
import type { Ambito, MediaPorMes, ModoDeComparar, Relatorio } from "../gestao/relatorios";
import {
  TIPOS_DE_PERIODO, aoPeriodo, doPeriodo, homologo, lerPeriodo, mesAoLado, mesesDoPeriodo, noPeriodo, nomeDoPeriodo,
  periodoAoLado, periodoDoMes, periodoParaOEndereco, periodoPorFechar, primeiroMes, rotuloCurto, tituloDoPeriodo,
  ultimoMes, ultimosPeriodos,
} from "../gestao/periodos";
import type { Periodo, TipoDePeriodo } from "../gestao/periodos";
import { useDespesas } from "../despesas/loja";
import { categoriaDe, eInvestimento } from "../despesas/modelo";
import { useComissao } from "../comissao/loja";
import { useImpostos } from "../impostos/loja";
import { useContratacao } from "../contratacao/loja";
import { useModelosDaOrganizacao } from "../modelos/loja";
import { reembolsosDoSelo } from "../gestao/impostoDoSelo";
import { useInvestimentos } from "../investimento/loja";
import { useCreditos } from "../creditos/loja";
import { idDaPrestacao } from "../gestao/despesas";
import { useReceitas } from "../receitas/loja";
import { iconeDosConsumos, nomeDosConsumos } from "../dados/seed";
import { pdfDoRelatorio } from "../contratacao/pdf";
import "../app/despesas.css";
import "../app/utilizacao-da-gestao.css";
import "../app/editar-casa.css";
import "../app/relatorios.css";
import { nomeDaGestora } from "../organizacao/gestora";

const ESTE: Record<TipoDePeriodo, string> = { mes: "Este mês", trimestre: "Este trimestre", semestre: "Este semestre", ano: "Este ano" };
const NOME_DO_PERIODO_ANTERIOR: Record<TipoDePeriodo, string> = {
  mes: "O mês anterior", trimestre: "O trimestre anterior", semestre: "O semestre anterior", ano: "O ano anterior",
};
/** A variação de um indicador, em percentagem; sem comparado, em euros. */
const legendaDaVariacao = (valor: number, comparado: number) => {
  const d = variacao(valor, comparado);
  return d.percentagem === "—" ? d.euros : d.percentagem;
};
const igual = (a: Periodo, b: Periodo) => a.tipo === b.tipo && a.ano === b.ano && a.numero === b.numero;

/** Os relatórios da gestão: a conta do senhorio num período, para partilhar
 *  com os proprietários. Cadernos `docs/cadernos/2026-10-12-relatorios.md` e
 *  `2026-10-12-rentabilidade.md`.
 *
 *  **De quem**: uma casa, um proprietário (as casas dele, somadas, e cada uma
 *  por baixo), ou todas as casas — a vista do gestor, que não se envia. Fica
 *  no endereço (`casa`, `proprietario`).
 *
 *  **O período** é o mês, o trimestre, o semestre ou o ano (`periodo`, em
 *  `gestao/periodos.ts`), com as setas de período em período e o menu dos anos
 *  que a app conhece; abre no último mês fechado, que é o que se envia. **A
 *  comparação** (`comparar`) é com o período anterior ou com o mesmo do ano
 *  anterior, e dá à conta as colunas do comparado e da variação.
 *
 *  **O que se lê**, de cima para baixo: os quatro números; a conta, com a
 *  frase; os últimos períodos, receitas e custos lado a lado; a rentabilidade
 *  do investimento; as casas, quando são várias; as rendas, contrato a
 *  contrato; e as despesas e os consumos. O PDF diz o mesmo, pelas mesmas
 *  palavras (`arvoreDoRelatorio`), e o email leva o resumo.
 *
 *  **Os impostos do senhorio** entram na conta antes do resultado (caderno
 *  `2026-10-30-impostos-e-media.md`): a taxa do imposto sobre as rendas vem da
 *  loja da organização (`impostos/loja.ts`), e o reembolso do imposto do selo
 *  dos contratos que o põem a cargo de quem arrenda conta-se aqui, com os
 *  rascunhos e os modelos que eles fixaram (`reembolsosDoSelo`), pela regra da
 *  ficha do contrato. */
export function Relatorios() {
  const gestao = useGestao();
  const juncao = useDespesas();
  const comissao = useComissao();
  const investimentos = useInvestimentos();
  const creditos = useCreditos();
  const avulsas = useReceitas();
  const impostos = useImpostos();
  const { rascunhos } = useContratacao();
  /* Volta a contar quando um modelo próprio muda: é o texto dele que diz se um
     contrato escreve o imposto do selo. */
  const modelos = useModelosDaOrganizacao();
  const [parametros, setParametros] = useSearchParams();
  const [abriuOEmail, setAbriuOEmail] = useState(false);

  const hoje = gestao?.hoje ?? "2000-01-01";
  const mesDeHoje = hoje.slice(0, 7);
  const periodoPadrao = periodoDoMes("mes", mesAoLado(mesDeHoje, -1));
  const pedido = lerPeriodo(parametros.get("periodo"));
  const periodo = pedido && primeiroMes(pedido) <= mesDeHoje ? pedido : periodoPadrao;
  const pedidoComparar = parametros.get("comparar");
  const comparar: ModoDeComparar | null = pedidoComparar === "anterior" || pedidoComparar === "homologo" ? pedidoComparar : null;

  const opcoes = gestao ? opcoesDoAmbito(gestao) : { casas: [], proprietarios: [] };
  const idDoProprietario = parametros.get("proprietario");
  const idDaCasa = parametros.get("casa");
  const ambito: Ambito = idDoProprietario && opcoes.proprietarios.some((p) => p.id === idDoProprietario)
    ? { tipo: "proprietario", id: idDoProprietario }
    : idDaCasa && opcoes.casas.some((c) => c.id === idDaCasa)
      ? { tipo: "casa", id: idDaCasa }
      : { tipo: "todas" };
  const chave = `${ambito.tipo === "todas" ? "todas" : `${ambito.tipo}:${ambito.id}`}|${periodoParaOEndereco(periodo)}|${comparar ?? ""}`;

  const reembolsos = useMemo(
    () => (gestao ? reembolsosDoSelo(gestao.contratos, rascunhos) : new Map<string, number>()),
    // Os modelos não se lêem aqui, mas o texto deles decide o que a função devolve.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gestao, rascunhos, modelos],
  );
  const relatorio = useMemo(
    () => (gestao
      ? relatorioDoPeriodo(
        gestao, { ...juncao, receitas: avulsas }, comissao, investimentos, creditos,
        { ...impostos, reembolsosDoSelo: reembolsos }, ambito, periodo, comparar,
      )
      : null),
    // O âmbito e o período contam-se pela chave: são objetos novos a cada desenho.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gestao, juncao, avulsas, comissao, investimentos, creditos, impostos, reembolsos, chave],
  );

  if (!gestao || !relatorio) return null;
  /* Sem casas, o relatório saía a zeros, com o PDF e o email de uma conta que
     não existe. */
  if (gestao.casas.length === 0) {
    return (
      <Pagina titulo="Relatórios" subtitulo="Ainda sem casas">
        <EstadoVazio titulo="Os relatórios" ligacao={<Link className="o-btn o-btn--secondary" to="/casas">Ir às Casas</Link>}>
          <p>
            A conta do senhorio num mês, num trimestre ou num ano: as rendas cobradas, as despesas e os consumos, a
            comissão de gestão e o resultado, com a rentabilidade do investimento, para enviar ao proprietário em PDF.
            Começa com a primeira casa.
          </p>
        </EstadoVazio>
      </Pagina>
    );
  }

  function mudar(mudancas: Record<string, string | null>, substituir = false) {
    setAbriuOEmail(false);
    setParametros((actuais) => {
      const novos = new URLSearchParams(actuais);
      for (const [nome, valor] of Object.entries(mudancas)) {
        if (valor) novos.set(nome, valor);
        else novos.delete(nome);
      }
      return novos;
    }, { replace: substituir });
  }
  /* Um período que ainda não começou não se pede: fica o que contém hoje. */
  const limitar = (p: Periodo) => (primeiroMes(p) > mesDeHoje ? periodoDoMes(p.tipo, mesDeHoje) : p);
  const irPara = (p: Periodo, substituir = false) =>
    mudar({ periodo: igual(p, periodoPadrao) ? null : periodoParaOEndereco(limitar(p)) }, substituir);

  const gestora = nomeDaGestora(gestao.entidadeGestora);
  const { conta } = relatorio;
  const nomeDoFicheiro = nomeDoFicheiroDoRelatorio(relatorio);
  const email = emailDoRelatorio(relatorio, gestora);
  const porProprietario = ambito.tipo === "proprietario";
  const varias = relatorio.casas.length > 1;
  /* Os custos da casa — os consumos, as despesas, os créditos (os juros e as
     prestações sem plano, caderno `2026-10-30-creditos.md`, decisão 7) e os
     impostos, líquidos do reembolso (caderno `2026-10-30-impostos-e-media.md`) —
     são o terceiro indicador: receitas menos ele e a comissão dá o resultado. */
  const cent = (v: number) => Math.round(v * 100);
  const creditosDe = (c: typeof conta) => (cent(c.juros) + cent(c.semPlano)) / 100;
  const custosDaCasaDe = (c: typeof conta) =>
    (cent(c.consumos) + cent(c.totalDeDespesas) + cent(c.juros) + cent(c.semPlano) + cent(impostosDe(c))) / 100;
  const custosDaCasa = custosDaCasaDe(conta);
  const comCreditos = creditosDe(conta) !== 0 || (relatorio.comparacao ? creditosDe(relatorio.comparacao.conta) !== 0 : false);
  /* De que são feitos, por palavras, e quanto foram os impostos. */
  const legendaDosCustos = [
    comCreditos ? "Despesas, consumos e créditos" : "Despesas e consumos",
    cent(impostosDe(conta)) !== 0 ? `com ${comSinal(impostosDe(conta))} de impostos` : null,
  ].filter(Boolean).join(", ");
  /* O fluxo de caixa da operação, quando difere do resultado (o capital dos
     créditos e o IRS retido na fonte por uma empresa arrendatária; as obras
     ficam à parte): no lugar da comissão quando ela é zero, e na legenda do
     resultado quando não é. */
  const fluxoDiferente = cent(conta.saldo) !== cent(conta.resultado);
  const mostraOFluxo = fluxoDiferente && cent(conta.comissao + conta.iva) === 0;
  /* A média por mês, nos períodos de mais de um mês com meses fechados: na
     legenda do resultado (e do fluxo, quando ele tem indicador), sem
     comparação, que então é a variação que lá vai. */
  const legendaDaMedia = (m: MediaPorMes, valor: number) => `média de ${comSinal(valor)} por mês em ${mesesDaMedia(m)}`;
  const quantasDespesas = relatorio.casas.reduce((s, c) => s + c.despesas.length, 0);
  const quantasFaturas = relatorio.casas.reduce((s, c) => s + c.faturas.length, 0);
  const comp = relatorio.comparacao;
  const face = comp ? `face ${aoPeriodo(comp.periodo)}` : "";
  const anterior = periodoAoLado(periodo, -1);
  const doAnoAntes = homologo(periodo);
  const primeiroAno = primeiroAnoDasCasas(gestao, gestao.casas.map((c) => c.id), hoje);
  const anos = Array.from({ length: Number(mesDeHoje.slice(0, 4)) - primeiroAno + 1 }, (_, i) => String(Number(mesDeHoje.slice(0, 4)) - i));

  const listaDoAmbito = porProprietario ? (
    <ListaDeEscolhaUnica
      rotulo="Proprietário"
      opcoes={opcoes.proprietarios}
      escolhida={ambito.id}
      aoEscolher={(id, pelasSetas) => mudar({ proprietario: id, casa: null }, pelasSetas)}
      procuravel={opcoes.proprietarios.length > 6}
    />
  ) : (
    <ListaDeEscolhaUnica
      rotulo="Casa"
      opcoes={[{ id: "todas", nome: "Todas as casas" }, ...opcoes.casas]}
      escolhida={ambito.tipo === "casa" ? ambito.id : "todas"}
      aoEscolher={(id, pelasSetas) => mudar({ casa: id === "todas" ? null : id, proprietario: null }, pelasSetas)}
      procuravel={opcoes.casas.length > 6}
    />
  );

  return (
    <Pagina
      titulo="Relatórios"
      subtitulo={`${relatorio.nome} · ${nomeDoPeriodo(periodo)}${comp ? ` face ${aoPeriodo(comp.periodo)}` : ""}`}
      acoes={(
        <div className="relatorio__accoes">
          <BotaoDoPdf
            gerar={() => pdfDoRelatorio(arvoreDoRelatorio(relatorio, gestora, hoje), nomeDoFicheiro, gestora)}
            nome={nomeDoFicheiro}
            oQue="relatorio"
            descarregar
            className="o-btn o-btn--secondary"
            rotulo="Descarregar PDF"
            antes={<Icone nome="download" tamanho={20} />}
          />
          {relatorio.destinatarios.length > 0 && (
            <a className="o-btn o-btn--primary" href={mailto(email.para, email.assunto, email.corpo)} onClick={() => setAbriuOEmail(true)}>
              <Icone nome="mail" tamanho={20} />
              {relatorio.destinatarios.length > 1 ? "Enviar aos proprietários" : "Enviar ao proprietário"}
            </a>
          )}
        </div>
      )}
    >
      {abriuOEmail && (
        <div role="status">
          <Nota>
            O programa de correio abriu com o resumo para {relatorio.destinatarios.map((p) => p.nome).join(" e ")}. O PDF
            não vai junto, que o browser não o pode juntar: descarregue-o e junte-o à mensagem antes de enviar.
          </Nota>
        </div>
      )}

      <div className="uso__barra">
        {opcoes.proprietarios.length > 0 && (
          <Seletor
            rotulo="Relatório de"
            opcoes={[{ id: null, nome: "Casa" }, { id: "proprietario", nome: "Proprietário" }]}
            escolhida={porProprietario ? "proprietario" : null}
            aoEscolher={(id) => mudar(id === "proprietario"
              ? { proprietario: opcoes.proprietarios[0].id, casa: null }
              : { proprietario: null, casa: null })}
          />
        )}
        <FiltroEmMenu rotulo={porProprietario ? "Proprietário" : "Casa"} icone={porProprietario ? "user" : "building"} resumo={relatorio.nome}>
          {listaDoAmbito}
        </FiltroEmMenu>
      </div>

      {/* O período: o tipo em pílulas, que são quatro e não crescem; o ano e a
          comparação nos menus dos filtros; e, por baixo, as setas. */}
      <div className="uso__barra">
        <Seletor
          rotulo="Período"
          opcoes={TIPOS_DE_PERIODO}
          escolhida={periodo.tipo}
          aoEscolher={(tipo, pelasSetas) => irPara(periodoDoMes(tipo, ultimoMes(periodo) > mesDeHoje ? mesDeHoje : ultimoMes(periodo)), pelasSetas)}
        />
        <FiltroEmMenu rotulo="Ano" icone="calendar" resumo={String(periodo.ano)}>
          <ListaDeEscolhaUnica
            rotulo="Ano"
            opcoes={anos.map((a) => ({ id: a, nome: a }))}
            escolhida={String(periodo.ano)}
            aoEscolher={(ano, pelasSetas) => irPara({ ...periodo, ano: Number(ano) }, pelasSetas)}
          />
        </FiltroEmMenu>
        <FiltroEmMenu
          rotulo="Comparar com"
          icone="sort"
          resumo={comparar === "anterior" ? nomeDoPeriodo(anterior) : comparar === "homologo" ? nomeDoPeriodo(doAnoAntes) : null}
        >
          <ListaDeEscolhaUnica
            rotulo="Comparar com"
            opcoes={[
              { id: "nada", nome: "Sem comparação" },
              { id: "anterior", nome: `${NOME_DO_PERIODO_ANTERIOR[periodo.tipo]} · ${nomeDoPeriodo(anterior)}` },
              ...(periodo.tipo === "ano" ? [] : [{ id: "homologo", nome: `O mesmo do ano anterior · ${nomeDoPeriodo(doAnoAntes)}` }]),
            ]}
            escolhida={comparar ?? "nada"}
            aoEscolher={(id, pelasSetas) => mudar({ comparar: id === "nada" ? null : id }, pelasSetas)}
          />
        </FiltroEmMenu>
      </div>

      <div className="despesas__mes">
        <button type="button" className="o-cal__nav" aria-label="Período anterior" onClick={() => irPara(periodoAoLado(periodo, -1))}>
          <Icone nome="chevronLeft" tamanho={20} />
        </button>
        <h2 className="grafico__titulo" aria-live="polite">{tituloDoPeriodo(periodo)}</h2>
        <button
          type="button" className="o-cal__nav" aria-label="Período seguinte" disabled={ultimoMes(periodo) >= mesDeHoje}
          onClick={() => irPara(periodoAoLado(periodo, 1))}
        >
          <Icone nome="chevronRight" tamanho={20} />
        </button>
        {!igual(periodo, periodoPadrao) && (
          <button type="button" className="o-btn o-btn--ghost" onClick={() => mudar({ periodo: null })}>Último mês fechado</button>
        )}
      </div>

      {periodoPorFechar(periodo, hoje) && (
        <Nota tom="aviso">
          {ESTE[periodo.tipo]} ainda não acabou: as rendas por vencer, as despesas e as facturas que faltam ainda mudam os números.
        </Nota>
      )}

      <Indicadores
        itens={[
          {
            icone: "trendingUp", etiqueta: "Resultado líquido", valor: comSinal(conta.resultado),
            legenda: comp
              ? `${variacao(conta.resultado, comp.conta.resultado).euros} ${face}`
              : relatorio.media ? legendaDaMedia(relatorio.media, relatorio.media.resultado)
              : fluxoDiferente && !mostraOFluxo ? `Fluxo de caixa da operação: ${comSinal(conta.saldo)}`
              : conta.receitas.total > 0 && conta.resultado > 0 ? `${percentagem(conta.resultado / conta.receitas.total)} das receitas` : null,
          },
          {
            icone: "euro", etiqueta: "Receitas cobradas", valor: euros(conta.receitas.total),
            legenda: comp
              ? `${legendaDaVariacao(conta.receitas.total, comp.conta.receitas.total)} ${face}`
              : conta.previsto > 0 ? `${percentagem(Math.min(1, conta.receitas.total / conta.previsto))} do previsto` : null,
          },
          {
            icone: "receipt", etiqueta: "Custos da casa", valor: comSinal(custosDaCasa),
            legenda: comp
              ? `${legendaDaVariacao(custosDaCasa, custosDaCasaDe(comp.conta))} ${face}`
              : cent(impostosDe(conta)) !== 0 || comCreditos ? legendaDosCustos
              : [
                quantasDespesas > 0 ? contagem(quantasDespesas, "despesa", "despesas") : null,
                quantasFaturas > 0 ? contagem(quantasFaturas, "factura", "facturas") : null,
              ].filter(Boolean).join(" e ") || null,
          },
          mostraOFluxo ? {
            icone: "chart", etiqueta: "Fluxo de caixa", valor: comSinal(conta.saldo),
            legenda: comp
              ? `${variacao(conta.saldo, comp.conta.saldo).euros} ${face}`
              : relatorio.media ? legendaDaMedia(relatorio.media, relatorio.media.fluxo)
              : `Da operação: depois ${oQueSaiDoFluxo(conta) ?? "do capital dos créditos"}, sem as obras`,
          } : {
            icone: "percent", etiqueta: "Comissão de gestão", valor: euros(conta.comissao + conta.iva),
            legenda: comp
              ? `${legendaDaVariacao(conta.comissao + conta.iva, comp.conta.comissao + comp.conta.iva)} ${face}`
              : `${relatorio.percentagens.length === 1
                ? taxa(relatorio.percentagens[0])
                : `De ${taxa(relatorio.percentagens[0])} a ${taxa(relatorio.percentagens[relatorio.percentagens.length - 1])}`} das rendas${relatorio.iva > 0 ? ", com IVA" : ""}`,
          },
        ]}
      />

      <div className="relatorio__grelha">
        <ContaDoPeriodo relatorio={relatorio} gestora={gestora} hoje={hoje} />
        <UltimosPeriodos relatorio={relatorio} />
      </div>

      <RentabilidadeDoInvestimento relatorio={relatorio} />

      {varias && <PorCasa relatorio={relatorio} />}

      <div className="relatorio__grelha">
        <Rendas relatorio={relatorio} />
        <Gastos relatorio={relatorio} />
      </div>
    </Pagina>
  );
}

/* --- A conta ------------------------------------------------------------------------ */

/** A conta do período, como uma demonstração de resultados: os grupos a cheio
 *  e as linhas recuadas, e o resultado no fim. Ao lado do período, o comparado
 *  com a variação, ou o acumulado do ano. A frase por cima, as notas por
 *  baixo. Num ecrã estreito, a tabela rola de lado dentro do cartão. */
function ContaDoPeriodo({ relatorio, gestora, hoje }: { relatorio: Relatorio; gestora: string; hoje: string }) {
  const colunas = colunasDaConta(relatorio);
  const comp = relatorio.comparacao;
  return (
    <section className="o-card relatorio__cartao">
      <div className="o-card__body painel__cartao">
        <div className="grafico__titulos">
          <h2 className="grafico__titulo">A conta {doPeriodo(relatorio.periodo)}</h2>
          <p className="o-caption grafico__subtitulo">
            {comp
              ? `Em euros, face ${aoPeriodo(comp.periodo)}: a variação conta como mexe no resultado`
              : relatorio.acumulado ? "Em euros, o período e o acumulado desde janeiro" : "Em euros"}
          </p>
        </div>
        <p className="relatorio__frase">{fraseDoRelatorio(relatorio, hoje)}</p>
        <div className="relatorio__tabela">
          <table className="relatorio__conta">
            <thead>
              <tr>
                <th scope="col"><span className="o-sr-only">Rubrica</span></th>
                {colunas.titulos.map((t) => <th key={t} scope="col" className="o-overline">{t}</th>)}
              </tr>
            </thead>
            <tbody>
              {linhasDaConta(relatorio, gestora).map((l) => {
                const d = colunas.variacao ? variacaoDaLinha(l) : null;
                return (
                  <tr key={l.rotulo} data-nivel={l.nivel}>
                    <th scope="row">{l.rotulo}</th>
                    {l.valores.map((v, i) => <td key={i}>{valorDaConta(v)}</td>)}
                    {d && <td>{d.euros}</td>}
                    {d && <td>{d.percentagem}</td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="relatorio__notas">
          {notasDoRelatorio(relatorio).map((n) => <Nota key={n}>{n}</Nota>)}
        </div>
      </div>
    </section>
  );
}

/** Os últimos períodos do mesmo tipo, a acabar no do relatório: receitas e
 *  custos lado a lado, índigo e madeira, com a comissão nos custos. O do
 *  relatório, por palavras, no rodapé. */
function UltimosPeriodos({ relatorio }: { relatorio: Relatorio }) {
  const { serie } = relatorio;
  const ultimo = serie[serie.length - 1];
  return (
    <section className="o-card relatorio__cartao">
      <div className="o-card__body">
        <Grafico
          titulo={ultimosPeriodos(relatorio.periodo.tipo, serie.length)}
          subtitulo="Receitas cobradas e custos, em euros"
          legenda={[{ marca: "solido", nome: "Receitas" }, { marca: "solido-madeira", nome: "Custos" }]}
          eixo="colunas"
          rodape={(
            <Nota comoSpan>
              {noPeriodo(ultimo.periodo).replace(/^./, (l) => l.toUpperCase())}, {euros(ultimo.conta.receitas.total)} de receitas
              e {euros(ultimo.conta.custos)} de custos: {comSinal(ultimo.conta.resultado)} de resultado.
            </Nota>
          )}
        >
          <Colunas
            idioma="lado-a-lado"
            series={["Receitas", "Custos"]}
            itens={serie.map(({ periodo, conta }) => ({
              chave: periodoParaOEndereco(periodo), rotulo: rotuloCurto(periodo), a: conta.receitas.total, b: conta.custos,
            }))}
            maximo={topoDaEscala(serie.flatMap(({ conta }) => [conta.receitas.total, conta.custos]))}
            destaque={serie.length - 1}
            formato={euros}
          />
        </Grafico>
      </div>
    </section>
  );
}

/* --- A rentabilidade do investimento ------------------------------------------------ */

/** O que o senhorio ganha face ao que investiu (caderno
 *  `2026-10-12-rentabilidade.md`): a frase, e os blocos do investimento, do
 *  ano, do valor da casa e da recuperação, lado a lado no computador. Sem
 *  preço de compra em casa nenhuma, diz onde se escreve — numa casa só, com a
 *  ligação para a ficha dela. */
function RentabilidadeDoInvestimento({ relatorio }: { relatorio: Relatorio }) {
  const frase = fraseDaRentabilidade(relatorio);
  const umaCasa = relatorio.ambito.tipo === "casa" ? relatorio.casas[0]?.casa : undefined;
  return (
    <section className="o-card">
      <div className="o-card__body painel__cartao">
        <div className="grafico__titulos">
          <h2 className="grafico__titulo">Rentabilidade do investimento</h2>
          <p className="o-caption grafico__subtitulo">
            O que as casas rendem face ao que custaram, nos 12 meses que acabam no fim {fimDaRentabilidade(relatorio)}
          </p>
        </div>
        {!frase ? (
          <>
            <p className="relatorio__frase">
              {umaCasa
                ? "Para mostrar a rentabilidade, escreva o preço e o dia da compra na ficha da casa. O resto — os custos de comprar, a área, os créditos — é opcional."
                : "Nenhuma destas casas tem o preço de compra escrito. Escreve-se na ficha de cada casa, na secção Investimento."}
            </p>
            {umaCasa && (
              <div className="editar-casa__accoes">
                <Link className="o-btn o-btn--secondary o-btn--sm" to={`/casas/${umaCasa.id}`}>
                  <Icone nome="building" tamanho={16} />
                  Abrir a ficha da casa
                </Link>
              </div>
            )}
          </>
        ) : (
          <>
            <p className="relatorio__frase">{frase}</p>
            <div className="relatorio__blocos">
              {blocosDaRentabilidade(relatorio).map((b) => (
                <table key={b.titulo} className="relatorio__conta">
                  <thead>
                    <tr>
                      <th scope="col" className="o-overline">{b.titulo}</th>
                      <th scope="col"><span className="o-sr-only">Valor</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {b.linhas.map((l) => (
                      <tr key={l.rotulo} data-nivel={l.forte ? "resultado" : "linha-plana"}>
                        <th scope="row">{l.rotulo}</th>
                        <td>{l.valor}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ))}
            </div>
            <div className="relatorio__notas">
              {notasDaRentabilidade(relatorio).map((n) => <Nota key={n}>{n}</Nota>)}
            </div>
          </>
        )}
      </div>
    </section>
  );
}

/* --- As casas, as rendas e os gastos ------------------------------------------------- */

/** Cada casa do âmbito, quando são várias: o resultado de cada uma no período,
 *  a levar ao relatório dela, com o mesmo período e a mesma comparação. */
function PorCasa({ relatorio }: { relatorio: Relatorio }) {
  const local = useLocation();
  const meses = mesesDoPeriodo(relatorio.periodo).length;
  const paraACasa = (casaId: string) => {
    const novos = new URLSearchParams(local.search);
    novos.set("casa", casaId);
    novos.delete("proprietario");
    return { search: `?${novos}` };
  };
  return (
    <section className="o-card">
      <div className="o-card__body painel__cartao">
        <div className="grafico__titulos">
          <h2 className="grafico__titulo">Por casa</h2>
          <p className="o-caption grafico__subtitulo">O resultado de cada casa no período. Cada uma abre o relatório dela.</p>
        </div>
        <ul className="consumos__conta painel__lista uso__lista">
          {relatorio.casas.map((c) => (
            <li key={c.casa.id}>
              <Link className="residente__alvo residente__item uso__linha uso__linha--ligacao" to={paraACasa(c.casa.id)}>
                <span className="residente__icone uso__icone" aria-hidden="true">
                  <Icone nome="building" tamanho={20} />
                </span>
                <span className="residente__texto">
                  <span className="uso__titulo">{c.casa.nome}</span>
                  <span className="o-caption">
                    {ocupacaoDaCasa(c, meses)} · {euros(c.conta.receitas.total)} de receitas · {euros(c.conta.custos)} de custos
                  </span>
                </span>
                <span className="uso__direita">
                  <span className="uso__hora">{comSinal(c.conta.resultado)}</span>
                  <span className="o-caption legenda-de-valor">resultado</span>
                </span>
                <Icone nome="chevronRight" tamanho={16} className="residente__seta" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const CLASSE_DO_TOM = { perigo: "o-badge--danger", aviso: "o-badge--warning", neutro: "" } as const;

/** As rendas do período, contrato a contrato, com o estado das mensalidades, e
 *  as unidades vagas o período inteiro. Cada contrato abre a ficha dele. */
function Rendas({ relatorio }: { relatorio: Relatorio }) {
  const meses = mesesDoPeriodo(relatorio.periodo).length;
  const varias = relatorio.casas.length > 1;
  const ocupacao = relatorio.casas.length === 1 ? ocupacaoDaCasa(relatorio.casas[0], meses) : null;
  const vazio = relatorio.casas.every((c) => c.rendas.length === 0 && c.vagas.length === 0 && c.outrasReceitas.length === 0);
  return (
    <section className="o-card relatorio__cartao">
      <div className="o-card__body painel__cartao">
        <div className="grafico__titulos">
          <h2 className="grafico__titulo">Rendas {doPeriodo(relatorio.periodo)}</h2>
          <p className="o-caption grafico__subtitulo">
            {ocupacao ? `${ocupacao} · ` : ""}
            {meses === 1 ? "a mensalidade inteira de cada contrato, e quando entrou" : "as mensalidades de cada contrato no período, somadas"}
          </p>
        </div>
        {vazio ? (
          <p className="o-caption painel__vazio">Nenhuma unidade nestas casas.</p>
        ) : (
          <ul className="consumos__conta painel__lista uso__lista">
            {relatorio.casas.flatMap((c) => [
              ...c.rendas.map((x) => {
                const estado = estadoDaRenda(x);
                return (
                  <li key={x.contrato.contrato.id}>
                    <Link className="residente__alvo residente__item uso__linha uso__linha--ligacao" to={`/contratos/${x.contrato.contrato.id}`}>
                      <span className="residente__icone uso__icone" aria-hidden="true">
                        <Icone nome={x.contrato.unidade.tipo === "casa" ? "home" : "bed"} tamanho={20} />
                      </span>
                      <span className="residente__texto">
                        <span className="uso__titulo">{varias ? `${x.contrato.unidade.nome} · ${c.casa.nome}` : x.contrato.unidade.nome}</span>
                        <span className="o-caption">
                          {quemArrendaNoRelatorio(x.contrato)}
                          {meses > 1 ? ` · ${contagem(x.meses.length, "mensalidade", "mensalidades")}` : ""}
                          {/* O retido na fonte diz-se, e não se desconta da mensalidade, que é a
                              do recibo (caderno da empresa arrendatária, decisão 6). */}
                          {Math.round(x.retidoNaFonte * 100) !== 0 ? ` · ${euros(x.retidoNaFonte)} retidos na fonte pela empresa` : ""}
                        </span>
                      </span>
                      <span className="uso__direita">
                        <span className="uso__hora">{euros(x.devido)}</span>
                        {estado.tom === null ? (
                          <span className="o-caption legenda-de-valor">{estado.texto.replace(/^./, (l) => l.toLowerCase())}</span>
                        ) : (
                          <span className={`o-badge ${CLASSE_DO_TOM[estado.tom]}`.trim()}>{estado.texto}</span>
                        )}
                      </span>
                      <Icone nome="chevronRight" tamanho={16} className="residente__seta" />
                    </Link>
                  </li>
                );
              }),
              ...c.outrasReceitas.map((o) => (
                <li key={o.id}>
                  <Link
                    className="residente__alvo residente__item uso__linha uso__linha--ligacao"
                    to={{ pathname: "/receitas", search: `?${new URLSearchParams({ mes: o.data.slice(0, 7), receita: o.id })}` }}
                  >
                    <span className="residente__icone uso__icone" aria-hidden="true">
                      <Icone nome={o.tipo === "caucao" ? "safe" : "plusSquare"} tamanho={20} />
                    </span>
                    <span className="residente__texto">
                      <span className="uso__titulo">{o.descricao}</span>
                      <span className="o-caption">{[o.legenda, varias ? c.casa.nome : null].filter(Boolean).join(" · ")}</span>
                    </span>
                    <span className="uso__direita">
                      <span className="uso__hora">{euros(o.valor)}</span>
                      <span className="o-caption legenda-de-valor">{diaEMes(o.data)}</span>
                    </span>
                    <Icone nome="chevronRight" tamanho={16} className="residente__seta" />
                  </Link>
                </li>
              )),
              ...c.vagas.map((v) => (
                <li key={v.unidade.id} className="residente__item uso__linha">
                  <span className="residente__icone uso__icone" aria-hidden="true">
                    <Icone nome="door" tamanho={20} />
                  </span>
                  <span className="residente__texto">
                    <span className="uso__titulo">{varias ? `${v.unidade.nome} · ${c.casa.nome}` : v.unidade.nome}</span>
                    <span className="o-caption">{meses === 1 ? "Sem contrato neste mês" : "Sem contrato em todo o período"}</span>
                  </span>
                  <span className="uso__direita">
                    <span className="o-badge">Vago</span>
                  </span>
                </li>
              )),
            ])}
          </ul>
        )}
      </div>
    </section>
  );
}

/** As facturas dos consumos dos fechos do período, as despesas do senhorio, as
 *  obras e as prestações dos créditos, estas lidas da lista deles. Num período de
 *  vários meses, cada regular e cada crédito vêm uma vez, com as vezes somadas.
 *  As facturas abrem a ficha delas; as despesas e as prestações, a ficha nas
 *  Despesas (a de uma prestação, no mês da última do período). */
function Gastos({ relatorio }: { relatorio: Relatorio }) {
  const meses = mesesDoPeriodo(relatorio.periodo).length;
  const varias = relatorio.casas.length > 1;
  const vazio = relatorio.casas.every((c) => c.faturas.length === 0 && c.despesas.length === 0 && c.obras.length === 0
    && c.creditos.length === 0);
  return (
    <section className="o-card relatorio__cartao">
      <div className="o-card__body painel__cartao">
        <div className="grafico__titulos">
          <h2 className="grafico__titulo">Despesas e consumos {doPeriodo(relatorio.periodo)}</h2>
          <p className="o-caption grafico__subtitulo">
            As facturas da água, da luz e do gás, as despesas que o senhorio paga, as obras e as prestações dos créditos
          </p>
        </div>
        {vazio ? (
          <p className="o-caption painel__vazio">Nenhuma despesa do senhorio neste período.</p>
        ) : (
          <ul className="consumos__conta painel__lista uso__lista">
            {relatorio.casas.flatMap((c) => [
              ...c.faturas.map((f) => {
                /* O que coube ao período, pelos dias; com o valor da factura por
                   baixo quando ela o atravessa. */
                const direita = (
                  <span className="uso__direita">
                    <span className="uso__hora">{euros(f.noPeriodo)}</span>
                    <span className="o-caption legenda-de-valor">
                      {Math.round(f.noPeriodo * 100) === Math.round(f.valor * 100) ? "factura" : `de ${euros(f.valor)}`}
                    </span>
                  </span>
                );
                const quando = `${diaEMes(f.inicio)} a ${diaEMes(f.fim)}`;
                /* Uma factura apagada depois de o mês fechar continua na conta
                   dele, e já não tem ficha nem ficheiro. */
                if (!f.fatura) {
                  return (
                    <li key={f.id}>
                      <span className="residente__item uso__linha">
                        <span className="residente__icone uso__icone" aria-hidden="true">
                          <Icone nome="receipt" tamanho={20} />
                        </span>
                        <span className="residente__texto">
                          <span className="uso__titulo">Factura apagada</span>
                          <span className="o-caption">{[quando, varias ? c.casa.nome : null].filter(Boolean).join(" · ")}</span>
                        </span>
                        {direita}
                      </span>
                    </li>
                  );
                }
                const fatura = f.fatura;
                return (
                  <li key={f.id}>
                    {/* A ficha da factura, na Utilização, onde se abre o ficheiro:
                        como as despesas, que levam à ficha delas. */}
                    <Link
                      className="residente__alvo residente__item uso__linha uso__linha--ligacao"
                      to={{
                        pathname: "/utilizacao",
                        search: `?${new URLSearchParams({ casa: c.casa.id, separador: "consumos", acerto: f.mes, fatura: f.id })}`,
                      }}
                    >
                      <span className="residente__icone uso__icone" aria-hidden="true">
                        <Icone nome={iconeDosConsumos(fatura.abrange)} tamanho={20} />
                      </span>
                      <span className="residente__texto">
                        <span className="uso__titulo">{nomeDosConsumos(fatura.abrange)}</span>
                        <span className="o-caption">
                          {[fatura.fornecedor, quando, varias ? c.casa.nome : null].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      {direita}
                      <Icone nome="chevronRight" tamanho={16} className="residente__seta" />
                    </Link>
                  </li>
                );
              }),
              ...despesasNoPeriodo(c, meses).map((d) => {
                const l = d.linha.lancamento;
                /* Uma regular somada abre a regra; uma despesa sozinha, a ficha
                   dela, no mês dela. */
                const para = d.vezes > 1 && l.regularId
                  ? `?${new URLSearchParams({ regular: l.regularId })}`
                  : `?${new URLSearchParams({ mes: l.data.slice(0, 7), despesa: l.id })}`;
                return (
                  <li key={d.chave}>
                    <Link className="residente__alvo residente__item uso__linha uso__linha--ligacao" to={{ pathname: "/despesas", search: para }}>
                      <span className="residente__icone uso__icone" aria-hidden="true">
                        <Icone nome={categoriaDe(l.categoria).icone} tamanho={20} />
                      </span>
                      <span className="residente__texto">
                        <span className="uso__titulo">{l.descricao}</span>
                        <span className="o-caption">
                          {[categoriaDe(l.categoria).nome, d.linha.onde, varias ? c.casa.nome : null].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      <span className="uso__direita">
                        <span className="uso__hora">{euros(d.total)}</span>
                        <span className="o-caption legenda-de-valor">
                          {d.vezes > 1 ? `${d.vezes} vezes` : diaEMes(l.data)}{eInvestimento(l.categoria) ? " · investimento" : ""}
                        </span>
                      </span>
                      <Icone nome="chevronRight" tamanho={16} className="residente__seta" />
                    </Link>
                  </li>
                );
              }),
              ...c.creditos.map((x) => (
                <li key={x.credito.id}>
                  <Link
                    className="residente__alvo residente__item uso__linha uso__linha--ligacao"
                    to={{
                      pathname: "/despesas",
                      search: `?${new URLSearchParams({ mes: x.ultima.mes, despesa: idDaPrestacao(x.credito.id, x.ultima.mes) })}`,
                    }}
                  >
                    <span className="residente__icone uso__icone" aria-hidden="true">
                      <Icone nome="creditCard" tamanho={20} />
                    </span>
                    <span className="residente__texto">
                      <span className="uso__titulo">{x.credito.nome}</span>
                      <span className="o-caption">
                        {[legendaDoCreditoNoPeriodo(x), varias ? c.casa.nome : null].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <span className="uso__direita">
                      <span className="uso__hora">{euros(x.total)}</span>
                      <span className="o-caption legenda-de-valor">
                        {x.vezes > 1 ? `${x.vezes} prestações` : diaEMes(x.ultima.dia)}
                      </span>
                    </span>
                    <Icone nome="chevronRight" tamanho={16} className="residente__seta" />
                  </Link>
                </li>
              )),
            ])}
          </ul>
        )}
      </div>
    </section>
  );
}
