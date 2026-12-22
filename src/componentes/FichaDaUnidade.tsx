import { Fragment, useEffect, useRef, useState } from "react";
import type { MouseEvent, ReactNode, RefObject } from "react";
import { Link, useLocation } from "react-router-dom";
import { Folha } from "./Folha";
import { Linhas, Mensalidade, OuPorPreencher, Seccao } from "./Fichas";
import { FotografiasDaUnidade } from "./FotografiasDaUnidade";
import { FolhaDoNovoContrato } from "./FolhaDoNovoContrato";
import { FolhaDoQuarto } from "./FolhasDaCasa";
import { Nota } from "./Nota";
import { Grafico } from "./grafico/Grafico";
import { Colunas } from "./grafico/Colunas";
import { Icone } from "../lib/Icone";
import { euros, nomeDoMesCurto } from "../lib/formato";
import { ECRA_ESTREITO, useMediaQuery } from "../lib/ecra";
import type { Inquilino } from "../dados/seed";
import type { LinhaDeUnidade } from "../gestao/dados";
import { fichaDaCasa } from "../gestao/casas";
import { fichaDoContrato, periodoEfectivo, textoDoPeriodo } from "../gestao/contratos";
import { fichaDoInquilino } from "../gestao/inquilinos";
import { topoDaEscala } from "../gestao/painel";
import {
  dia, disponibilidadeDe, etiquetaDoEstado, fraseDaOcupacao, fraseDoPrecoGuardado, historicoDaUnidade,
  linhasDosAtributos, mudancasDoPreco, ocupacaoDosUltimos12Meses, pedidoEAcordado, precoDeAgora,
  textoDaMudanca, textoDaVariacao, textoDoDesde, totalDe,
} from "../gestao/quartos";
import type { ContratoNoHistorico, OcupacaoNoHistorico } from "../gestao/quartos";
import { recarregarPrecosPedidos } from "../precos/loja";
import { empresaPorId, useEmpresas } from "../empresas/loja";
import { useGestao } from "../gestao/dados";
import {
  DIAS_QUARTOS_A_FICAR_LIVRES, etiquetaDoInteressado, fichaDoInteressado, interessadosQueServem,
  linhasDeInteressados, resumoDaProcura,
} from "../gestao/interessados";
import { useInteressados } from "../interessados/loja";

/** Uma unidade por inteiro — um quarto, ou uma casa arrendada inteira —, vista
 *  por quem a gere, **como coisa**: o que é, quanto se pede por ela, quando está
 *  livre e quem lá morou por quanto (caderno `docs/cadernos/2026-11-11-quartos.md`,
 *  decisão 4, aprovado pelo Bruno a 11 de novembro de 2026).
 *
 *  Chamou-se FichaDoQuarto até haver casas inteiras. A página que a abre
 *  continua a chamar-se Quartos, que é o negócio; a ficha é de qualquer
 *  unidade, e o título diz qual: "Quarto 3 · Barreiro T4", "Casa inteira ·
 *  Moita T2". A ficha da casa abre-a também, por cima dela.
 *
 *  Por esta ordem:
 *    - **Situação**: o estado, a disponibilidade e a ocupação dos últimos doze
 *      meses (`gestao/quartos.ts`);
 *    - **O quarto**: os atributos e as fotografias, com "Editar quarto", como até
 *      aqui. Numa casa inteira, só as fotografias;
 *    - **Preço pedido**: as rubricas, o total e desde quando vale, as mudanças
 *      anteriores com a variação de cada uma, e "Mudar o preço pedido";
 *    - **Histórico**: os contratos da unidade, do mais recente para trás, com a
 *      mensalidade acordada em destaque, a variação face ao anterior e o que se
 *      pedia quando se fez, quando o histórico do preço o sabe; uma renovação
 *      lê-se logo por baixo do contrato que renova;
 *    - **o gráfico** do pedido face ao acordado, só com os contratos de que se
 *      sabe o pedido.
 *  **Saíram** a 11 de novembro de 2026 a secção de quem lá mora com os
 *  contactos, a do contrato, a dívida, o mês corrente e os pagamentos: são dos
 *  Contratos e dos Inquilinos, que os dizem por inteiro, e aqui eram redundantes
 *  (o pedido do Bruno).
 *
 *  Dois botões que fazem:
 *    - **Preparar contrato**, numa unidade disponível (7 de outubro de 2026):
 *      fecha a ficha e abre o "Novo contrato" com a unidade já escolhida;
 *    - **Editar quarto** e **Mudar o preço pedido** (12 de outubro e 11 de
 *      novembro de 2026): a folha do quarto (`FolhaDoQuarto`), inteira ou só com
 *      o preço; numa casa inteira só há o segundo. Os pop-ups não se empilham: a
 *      ficha esconde-se enquanto a folha está aberta e volta quando ela fecha,
 *      já com o que mudou e a frase do que se fez, por cima da secção que mudou.
 *      Um quarto retirado não tem para onde voltar: a ficha fecha-se, e quem a
 *      abriu pode dizer a frase (`aoRetirar`).
 *
 *  Fala de pessoas, de contratos e da casa sem ser a ficha deles, e leva a
 *  elas: o nome da casa, no título, à ficha da casa (e, aberta a folha na
 *  própria ficha dessa casa, só a fecha); cada nome do histórico à ficha da
 *  pessoa; e cada "Ver contrato" à ficha do contrato, que é o sítio do dinheiro
 *  e dos papéis. As peças são as mesmas das outras fichas, e vivem em
 *  `Fichas.tsx`. */
export function FichaDaUnidade({ linha, hoje, aoFechar, aoRetirar }: {
  linha: LinhaDeUnidade | null;
  /** O dia das contas, "AAAA-MM-DD": o mesmo de onde saíram os estados. */
  hoje: string;
  aoFechar: () => void;
  /** Quando o quarto sai da casa pela folha dele: a ficha já se fechou (por
   *  `aoFechar`), e quem a abriu diz a frase onde o quarto estava. Sem isto, o
   *  quarto sai da lista em silêncio. */
  aoRetirar?: (frase: string) => void;
}) {
  const estreito = useMediaQuery(ECRA_ESTREITO);
  /* A folha continua montada com a linha a null, e com o conteúdo da última
     que mostrou, para a saída ter o que animar. A linha passa a null no mesmo
     render que a manda fechar: desenhada com ela, a caixa encolhia ao cabeçalho
     vazio antes de desvanecer. Enquanto está aberta, desenha-se sempre a linha
     que chega, para acompanhar o que mudar. */
  const [ultima, setUltima] = useState(linha);
  /* A unidade do "Preparar contrato", enquanto o pop-up dele está aberto. Vive
     aqui, e não nos Quartos, porque é desta ficha que ele se abre; a ficha
     fecha-se primeiro, e os dois pop-ups não se empilham. */
  const [aPreparar, setAPreparar] = useState<string | null>(null);
  /* A folha do quarto aberta — inteira, pelo "Editar quarto", ou só com o
     preço —, e a unidade dela, que fica depois de fechar para a saída ter o
     que mostrar. Vive aqui pela razão do "Preparar contrato", e por isso os
     Quartos e a ficha da casa o têm sem fazer nada. */
  const [aEditar, setAEditar] = useState<"quarto" | "preco" | null>(null);
  const [editada, setEditada] = useState<string | null>(null);
  /* Enquanto a folha do quarto está aberta, a ficha esconde-se sem se dar por
     fechada: o `<dialog>` avisa `aoFechar` quando fecha, por qualquer caminho,
     e quem abriu a ficha largava a unidade. Uma referência, e não estado,
     porque o aviso chega depois do desenho que a escondeu e tem de ler o que
     vale nesse instante. */
  const aEsconderParaEditar = useRef(false);
  /* A frase do que se fez na folha do quarto, de que unidade é e em que secção
     se diz: a do quarto, ou a do preço. Sai quando a ficha se abre outra vez,
     de qualquer unidade. */
  const [feito, setFeito] = useState<{ unidadeId: string; frase: string; seccao: "quarto" | "preco" } | null>(null);
  const idDaAberta = linha?.unidade.id ?? null;
  const [idAntes, setIdAntes] = useState(idDaAberta);
  if (idDaAberta !== idAntes) {
    setIdAntes(idDaAberta);
    if (idDaAberta !== null && feito) setFeito(null);
  }
  /* De volta da folha do quarto, a ficha abre-se do princípio — o `<dialog>`
     fechado perde o que se rolou —, e o que mudou, com a frase, pode ficar
     abaixo da dobra num telemóvel: leva-se à vista. Depois de a ficha se
     abrir, que é um efeito da `Folha`, filha desta, e corre antes. */
  const feitoAgora = feito && feito.unidadeId === idDaAberta ? feito : null;
  const oQueMudou = useRef<HTMLDivElement>(null);
  /* O botão que abriu a folha do quarto ("Editar quarto" ou "Mudar o preço
     pedido"): fechada a folha, por Escape ou depois de guardar, o foco volta a
     ele, como nas folhas dos créditos. Sem isto, o `<dialog>` da ficha, aberto
     outra vez, punha-o no primeiro que o aceita, o nome da casa no título, e
     quem anda de teclado voltava ao topo de uma folha comprida. Depois de a
     ficha se abrir, que é um efeito da `Folha`, filha desta, e corre antes. */
  const botaoDoQuarto = useRef<HTMLButtonElement>(null);
  const botaoDoPreco = useRef<HTMLButtonElement>(null);
  const abriuAFolha = useRef<"quarto" | "preco" | null>(null);
  const abertaAgora = linha !== null;
  useEffect(() => {
    if (aEditar !== null || !abriuAFolha.current) return;
    const botao = abriuAFolha.current === "quarto" ? botaoDoQuarto.current : botaoDoPreco.current;
    abriuAFolha.current = null;
    if (abertaAgora) botao?.focus({ preventScroll: true });
  }, [aEditar, abertaAgora]);
  useEffect(() => {
    if (feitoAgora && !aEditar) oQueMudou.current?.scrollIntoView({ block: "nearest" });
  }, [feitoAgora, aEditar]);
  if (linha && linha !== ultima) setUltima(linha);
  const mostrada = linha ?? ultima;
  if (!mostrada) return <Folha aberta={false} aoFechar={aoFechar} titulo="">{null}</Folha>;

  const { unidade, casa, estado } = mostrada;
  const daCasa = unidade.tipo === "casa";
  const contratos = mostrada.contratosDaUnidade.map((x) => x.contrato);
  const disponibilidade = disponibilidadeDe(mostrada);
  const ocupacao = ocupacaoDosUltimos12Meses(contratos, hoje);
  const historico = historicoDaUnidade(mostrada.contratosDaUnidade, mostrada.precosPedidos);
  const colunas = pedidoEAcordado(historico);
  const pedido = totalDe(unidade);
  const fraseDe = (seccao: "quarto" | "preco") => (feitoAgora?.seccao === seccao ? feitoAgora.frase : null);

  /* O aviso de fecho do `<dialog>` da ficha: chega também quando ela se
     esconde para a folha do quarto, e então não é um fecho. */
  function fecharAFicha() {
    if (!aEsconderParaEditar.current) aoFechar();
  }
  function editar(oQue: "quarto" | "preco") {
    aEsconderParaEditar.current = true;
    abriuAFolha.current = oQue;
    setEditada(unidade.id);
    setAEditar(oQue);
  }
  /* A folha do quarto fechou: a ficha volta. Pode chegar duas vezes — depois
     de guardar, e com o aviso de fecho da própria folha —, e a segunda não
     muda nada. */
  function voltarDaFolha() {
    aEsconderParaEditar.current = false;
    setAEditar(null);
  }

  /* Numa unidade disponível, a ação da ficha é preparar-lhe um contrato, e o
     Fechar passa a ser o Voltar em madeira das outras folhas com duas ações. */
  const rodape = estado === "disponivel" ? (
    <>
      <button type="button" className="o-btn marcar__voltar" onClick={aoFechar}>Fechar</button>
      <button
        type="button"
        className="o-btn o-btn--primary"
        onClick={() => { setAPreparar(unidade.id); aoFechar(); }}
      >
        <Icone nome="contract" tamanho={20} />
        Preparar contrato
      </button>
    </>
  ) : (
    <button type="button" className="o-btn o-btn--primary" onClick={aoFechar}>
      Fechar
    </button>
  );

  const etiqueta = etiquetaDoEstado(mostrada);

  return (
    <>
      <Folha
        aberta={linha !== null && aEditar === null}
        aoFechar={fecharAFicha}
        titulo={
          <>
            {unidade.nome} ·{" "}
            <ParaAFicha para={fichaDaCasa(casa.id)} aoFechar={aoFechar}>{casa.nome}</ParaAFicha>
          </>
        }
        subtitulo={`Pede-se ${euros(pedido)} por mês`}
        rodape={rodape}
      >
        <div className="o-stack ficha-da-unidade">
          {/* O estado, quando está livre e quanto esteve ocupado. Sem contratos
              não se diz ocupação nenhuma; num quarto cujo primeiro contrato
              começou há menos de um ano, conta-se desde esse dia, e a nota di-lo. */}
          <Seccao
            titulo="Situação"
            linhas={[
              { rotulo: "Estado", valor: <span className={etiqueta.classe}>{etiqueta.nome}</span> },
              { rotulo: "Disponibilidade", valor: disponibilidade.frase },
              ...(ocupacao
                ? [{
                    rotulo: ocupacao.peloPrimeiro ? `Desde ${dia(ocupacao.desde)}` : "Últimos 12 meses",
                    valor: fraseDaOcupacao(ocupacao, unidade),
                  }]
                : []),
            ]}
          >
            {ocupacao?.peloPrimeiro && (
              <Nota>
                A ocupação conta-se desde {dia(ocupacao.desde)}, quando começou o primeiro contrato{" "}
                {daCasa ? "desta casa" : "deste quarto"}: ainda não passou um ano.
              </Nota>
            )}
          </Seccao>

          {/* Quem procura uma unidade como esta, numa disponível ou a ficar
              livre: a conta dos quartos que servem ao contrário (caderno dos
              interessados, decisão 16). */}
          {(estado === "disponivel" || aFicarLivre(disponibilidade.livreEm, hoje)) && (
            <InteressadosQueServem unidadeId={unidade.id} daCasa={daCasa} aoFechar={aoFechar} />
          )}

          {/* O que o quarto é: é o que o "Editar quarto" muda, com o nome e o
              preço. O que falta diz "Por preencher" — é a gestão que o tem de ir
              ver —, e "Sem varanda nem janela" é uma resposta, e não a falta
              dela. Numa casa inteira não há atributos de quarto. */}
          {!daCasa && (
            <div ref={feitoAgora?.seccao === "quarto" ? oQueMudou : undefined}>
              <Seccao titulo="O quarto">
                <OQueSeFez frase={fraseDe("quarto")} />
                <Linhas
                  linhas={linhasDosAtributos(unidade).map((l) => ({
                    rotulo: l.rotulo,
                    valor: <OuPorPreencher valor={l.valor} />,
                  }))}
                />
                <div className="editar-casa__accoes">
                  <button
                    ref={botaoDoQuarto}
                    type="button"
                    className="o-btn o-btn--secondary o-btn--sm"
                    aria-haspopup="dialog"
                    onClick={() => editar("quarto")}
                  >
                    <Icone nome="edit" tamanho={16} />
                    Editar quarto
                  </button>
                </div>
              </Seccao>
            </div>
          )}

          <FotografiasDaUnidade unidade={unidade} />

          <div ref={feitoAgora?.seccao === "preco" ? oQueMudou : undefined}>
            <PrecoPedido
              linha={mostrada}
              semGrafico={colunas.length === 0}
              frase={fraseDe("preco")}
              aoMudar={() => editar("preco")}
              botao={botaoDoPreco}
            />
          </div>

          <Seccao titulo="Histórico">
            {historico.length === 0 ? (
              <p className="o-caption">
                {daCasa ? "Esta casa ainda não foi arrendada inteira." : "Este quarto ainda não teve contratos."}
              </p>
            ) : (
              <HistoricoDosContratos historico={historico} aoFechar={aoFechar} />
            )}
          </Seccao>

          {/* O pedido em hachura, atrás, e o acordado sólido à frente, um
              contrato por coluna: o idioma "realizado face a meta". Só os de
              pedido conhecido, e sem nenhum não aparece (a nota do Preço pedido
              diz desde quando a app o guarda). */}
          {colunas.length > 0 && (
            <div className="ficha-da-unidade__grafico">
              <Grafico
                nivel={3}
                titulo="Preço pedido e mensalidade acordada"
                subtitulo="Por contrato, em euros por mês"
                legenda={[{ marca: "hachura", nome: "Pedido" }, { marca: "solido", nome: "Acordado" }]}
                eixo="colunas"
                rodape={<Nota comoSpan>{fraseDoGrafico(colunas[colunas.length - 1])}</Nota>}
              >
                <Colunas
                  idioma="meta"
                  itens={colunas.map((c) => ({
                    chave: c.contrato.id,
                    rotulo: rotuloDoContrato(c.contrato.inicio),
                    meta: c.pedido,
                    valor: c.acordado,
                  }))}
                  maximo={topoDaEscala(colunas.flatMap((c) => [c.pedido, c.acordado]))}
                  destaque={colunas.length - 1}
                  formato={euros}
                  rotularDeEm={estreito && colunas.length > 4 ? 2 : 1}
                />
              </Grafico>
            </div>
          )}
        </div>
      </Folha>
      <FolhaDoNovoContrato aberta={aPreparar !== null} aoFechar={() => setAPreparar(null)} unidadeId={aPreparar} />
      <FolhaDoQuarto
        aberta={aEditar !== null}
        aoFechar={voltarDaFolha}
        casaId={casa.id}
        unidadeId={editada}
        soOPreco={aEditar === "preco"}
        aoGuardar={(frase, { unidadeId, retirado, precoMudou }) => {
          if (retirado) {
            /* Já não há quarto a que voltar: a ficha, escondida, fica fechada,
               e quem a abriu larga a unidade e diz a frase. */
            aEsconderParaEditar.current = false;
            setAEditar(null);
            aoFechar();
            aoRetirar?.(frase);
            return;
          }
          /* O preço pode ter mudado, e a linha nova do histórico escreve-a a
             base: lê-se já, para a ficha dizer desde quando vale sem esperar
             pelo aviso do Realtime. */
          void recarregarPrecosPedidos();
          /* A frase vai para a secção do que mudou: o Preço pedido, quando o
             preço mudou (também pelo "Editar quarto", que tem as rubricas), ou
             numa casa inteira, que só tem o preço; O quarto, quando só mudaram o
             nome ou os atributos. */
          setFeito({ unidadeId, frase, seccao: aEditar === "preco" || daCasa || precoMudou ? "preco" : "quarto" });
          voltarDaFolha();
        }}
      />
    </>
  );
}

/* Uma unidade ocupada ou reservada que fica livre nos próximos dias do Painel
   (`DIAS_QUARTOS_A_FICAR_LIVRES`). */
function aFicarLivre(livreEm: string | null, hoje: string): boolean {
  if (!livreEm) return false;
  const dias = (Date.parse(`${livreEm}T00:00:00Z`) - Date.parse(`${hoje}T00:00:00Z`)) / 86_400_000;
  return dias <= DIAS_QUARTOS_A_FICAR_LIVRES;
}

/* As frases do núcleo acabam em ponto ("Livre a partir de 15 Jan. 50,00 € acima
   do que indicou."): numa legenda de uma linha, partem-se pelo ponto médio. */
const emPartes = (t: string) => t.replace(/\.\s+/g, " · ").replace(/\.$/, "");

/** Os interessados activos que esta unidade serve, menos os Sem resposta
 *  (`interessadosQueServem`), os que servem primeiro e depois os que quase
 *  servem, ditos como tal. Cada um leva à ficha dele, nos Interessados. Só a
 *  gestão abre esta ficha, e só ela lê os interessados. */
function InteressadosQueServem({ unidadeId, daCasa, aoFechar }: {
  unidadeId: string;
  daCasa: boolean;
  aoFechar: () => void;
}) {
  const gestao = useGestao();
  const dados = useInteressados();
  if (!gestao) return null;
  const lista = interessadosQueServem(unidadeId, linhasDeInteressados(gestao, dados), gestao);
  return (
    <Seccao titulo="Interessados que servem">
      {lista.length === 0 ? (
        <p className="o-caption">
          {daCasa
            ? "Nenhum interessado activo procura uma casa como esta, nas datas e no preço."
            : "Nenhum interessado activo procura um quarto como este, nas datas e no preço."}
        </p>
      ) : (
        <ul className="consumos__conta ficha-da-casa__lista">
          {lista.map(({ linha, sugestao, quase }) => {
            const etiqueta = etiquetaDoInteressado(linha.estado);
            const detalhe = [
              quase ? "Quase serve" : undefined,
              resumoDaProcura(linha.interessado),
              quase ? sugestao.porque : undefined,
              sugestao.aviso,
            ].filter(Boolean).map((t) => emPartes(t as string)).join(" · ");
            return (
              <li key={linha.interessado.id}>
                <ParaAFicha
                  para={fichaDoInteressado(linha.interessado.id)}
                  aoFechar={aoFechar}
                  classe="residente__alvo residente__item ficha-da-casa__linha"
                >
                  <span className="residente__texto">
                    <span className="ficha-da-casa__nome">{linha.interessado.nome}</span>
                    <span className="o-caption">{detalhe}</span>
                  </span>
                  <span className={etiqueta.classe}>{etiqueta.nome}</span>
                  <Icone nome="chevronRight" tamanho={16} className="residente__seta" />
                </ParaAFicha>
              </li>
            );
          })}
        </ul>
      )}
    </Seccao>
  );
}

/** "Set 2025": o mês e o ano em que o contrato começou, no eixo do gráfico. */
const rotuloDoContrato = (inicio: string) => `${nomeDoMesCurto(Number(inicio.slice(5, 7)) - 1)} ${inicio.slice(0, 4)}`;

/** O número exacto por palavras, por baixo do gráfico: o do contrato mais
 *  recente, que é o da única coluna com rótulo directo. */
function fraseDoGrafico(c: { contrato: { inicio: string }; pedido: number; acordado: number }): string {
  const diferenca = Math.round(c.acordado * 100) - Math.round(c.pedido * 100);
  const comparado = diferenca === 0
    ? "o mesmo que se pedia"
    : `${euros(Math.abs(diferenca) / 100)} ${diferenca > 0 ? "acima" : "abaixo"} dos ${euros(c.pedido)} que se pediam`;
  return `No contrato de ${dia(c.contrato.inicio)} acordaram-se ${euros(c.acordado)} por mês, ${comparado}.`;
}

/** O preço pedido: as rubricas e o total (a conta da `Mensalidade`) e, por
 *  baixo, as mudanças do preço, da mais recente para trás — a primeira diz desde
 *  quando vale o de agora —, cada uma com a variação face à de antes, e "Mudar o
 *  preço pedido". A frase do que se fez fica logo por baixo da etiqueta, antes da
 *  conta, como em O quarto. Sem contratos com que o comparar, uma nota diz desde
 *  quando a app guarda o preço pedido (decisão 4).
 *
 *  Logo a seguir a uma mudança, a linha nova do histórico ainda não chegou (é a
 *  base que a escreve, e a loja relê-se): enquanto a última mudança não é o
 *  preço de agora, as mudanças não se mostram, para nenhuma dizer que o preço
 *  de antes ainda vale. */
function PrecoPedido({ linha, semGrafico, frase, aoMudar, botao }: {
  linha: LinhaDeUnidade;
  semGrafico: boolean;
  frase: string | null;
  aoMudar: () => void;
  /** O "Mudar o preço pedido", para a ficha lhe devolver o foco. */
  botao: RefObject<HTMLButtonElement | null>;
}) {
  const { unidade, precosPedidos } = linha;
  /* Enquanto a linha de um preço acabado de mudar não chega, a de cima é a do
     preço de antes, e não se mostra como a de agora: as mudanças esperam por
     ela, um instante, sem dizer desde quando vale o que já não vale. */
  const mudancas = precoDeAgora(unidade, precosPedidos) ? mudancasDoPreco(precosPedidos) : [];
  return (
    <Mensalidade
      titulo="Preço pedido"
      rubricas={unidade}
      total={totalDe(unidade)}
      antes={<OQueSeFez frase={frase} />}
    >
      {mudancas.length > 0 && (
        <dl className="consumos__conta" aria-label="Mudanças do preço pedido">
          {mudancas.map((m) => (
            <div key={m.preco.id} className="consumos__linha">
              <dt>{textoDoDesde(m)}</dt>
              <dd>
                {euros(m.total)}
                {textoDaMudanca(m) && (
                  <span className="o-caption legenda-de-valor ficha-da-unidade__variacao">
                    {textoDaMudanca(m)}
                  </span>
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {semGrafico && <Nota>{fraseDoPrecoGuardado(unidade, precosPedidos)}</Nota>}
      <div className="editar-casa__accoes">
        <button
          ref={botao}
          type="button"
          className="o-btn o-btn--secondary o-btn--sm"
          aria-haspopup="dialog"
          onClick={aoMudar}
        >
          <Icone nome="edit" tamanho={16} />
          Mudar o preço pedido
        </button>
      </div>
    </Mensalidade>
  );
}

/** Os contratos da unidade, das ocupações mais recentes para trás, e dentro de
 *  cada uma pela ordem em que se fizeram: a renovação logo por baixo do contrato
 *  que renova, como a continuação da mesma pessoa, sem o filete que separa as
 *  ocupações. Cada linha diz o período em que lá se morou (`periodoEfectivo`,
 *  que acaba no dia da saída), a renda à parte, a variação face ao anterior e o
 *  que se pedia quando se fez, quando se sabe; à direita, a mensalidade
 *  acordada em destaque e "Ver contrato". O nome de cada pessoa leva à ficha
 *  dela. */
function HistoricoDosContratos({ historico, aoFechar }: {
  historico: OcupacaoNoHistorico[];
  aoFechar: () => void;
}) {
  return (
    <ol className="consumos__conta ficha-da-unidade__historico">
      {historico.map((o) => (
        <li key={o.contratos[0].contrato.id} className="ficha-da-unidade__ocupacao">
          {o.contratos.map((c) => (
            <ContratoDoHistorico key={c.contrato.id} c={c} aoFechar={aoFechar} />
          ))}
        </li>
      ))}
    </ol>
  );
}

function ContratoDoHistorico({ c, aoFechar }: { c: ContratoNoHistorico; aoFechar: () => void }) {
  const periodo = textoDoPeriodo(periodoEfectivo(c.contrato));
  /* Com uma empresa arrendatária, os titulares são os residentes, e é ela quem
     arrenda: diz-se como nos Inquilinos ("por conta de"). */
  const firma = empresaPorId(useEmpresas(), c.contrato.empresa)?.firma;
  const detalhes = [
    firma && `Por conta de ${firma}`,
    c.variacao && (c.variacao.sentido === "igual" ? "Igual ao anterior" : `${textoDaVariacao(c.variacao)} face ao anterior`),
    c.pedido !== null && `Pedia-se ${euros(c.pedido)}`,
  ].filter(Boolean).join(" · ");
  return (
    <div className="ficha-da-unidade__contrato" data-renovacao={c.renovacao ? "" : undefined}>
      <div className="ficha-da-unidade__texto">
        <span className="ficha-da-unidade__quem">
          {c.renovacao ? "Renovação" : <Nomes pessoas={c.titulares} aoFechar={aoFechar} />}
        </span>
        <span className="ficha-da-unidade__detalhe">
          {periodo} · Renda {euros(c.renda)}
        </span>
        {detalhes && <span className="ficha-da-unidade__detalhe">{detalhes}</span>}
      </div>
      <div className="ficha-da-unidade__lado">
        <span className="ficha-da-unidade__valor">
          {euros(c.mensalidade)}
          <span className="o-sr-only"> por mês</span>
        </span>
        <ParaAFicha para={fichaDoContrato(c.contrato.id)} aoFechar={aoFechar} classe="residente__atalho">
          Ver contrato
          {/* Para quem percorre as ligações da folha: três "Ver contrato" iguais
              não diziam qual era qual. */}
          <span className="o-sr-only">
            {" "}{c.renovacao ? "da renovação" : `de ${nomesPorExtenso(c.titulares)}`}
            {firma ? `, por conta de ${firma}` : ""}, {periodo}
          </span>
          <Icone nome="chevronRight" tamanho={16} />
        </ParaAFicha>
      </div>
    </div>
  );
}

/** "Ana", "Ana e Rui", "Ana, Rui e Eva", em texto: o que a ligação "Ver
 *  contrato" diz a quem ouve. */
const nomesPorExtenso = (pessoas: Inquilino[]) => {
  const nomes = pessoas.map((p) => p.nome);
  return nomes.length <= 1 ? (nomes[0] ?? "") : `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`;
};

/** Os nomes de quem assina, cada um a levar à sua ficha: "Ana", "Ana e Rui",
 *  "Ana, Rui e Eva". Sem nomes (pessoas que a vista não tem), um traço. */
function Nomes({ pessoas, aoFechar }: { pessoas: Inquilino[]; aoFechar: () => void }) {
  if (pessoas.length === 0) return <>—</>;
  return (
    <>
      {pessoas.map((p, i) => (
        <Fragment key={p.id}>
          {i > 0 && (i === pessoas.length - 1 ? " e " : ", ")}
          <ParaAFicha para={fichaDoInquilino(p.id)} aoFechar={aoFechar}>{p.nome}</ParaAFicha>
        </Fragment>
      ))}
    </>
  );
}

/** A frase do que se acabou de fazer na folha do quarto, por cima do que
 *  mudou, como nas secções da ficha da casa. Viva desde o princípio, para se
 *  ouvir quando muda; vazia, não ocupa o vão da pilha (`.percurso__feito`). */
export function OQueSeFez({ frase }: { frase: string | null }) {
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

/** Uma ligação da folha para outra página — a ficha de uma pessoa, a de um
 *  contrato ou a da casa. Vale para os nomes e os contratos do histórico e para
 *  o nome da casa no título. Quem saiu sem nada por acertar já não está na
 *  lista de origem dos Inquilinos, e daqui chega-se à ficha dele.
 *
 *  Uma ligação dentro do diálogo é HTML válido, e fecha a folha ao navegar. A
 *  navegação desmontava os Quartos de qualquer maneira, mas a folha não fica a
 *  contar com isso: fechada pelo seu próprio caminho, sai como sai sempre. Só
 *  no clique simples — com Ctrl, Cmd ou Shift, ou com o botão do meio, a ficha
 *  abre noutro separador e esta fica onde estava.
 *
 *  Quando a folha está aberta na própria página para onde a ligação leva — a
 *  do Quarto 3 aberta na ficha do Barreiro, e o nome do Barreiro no título —,
 *  fechar a folha é chegar lá, e não se navega: a ligação para o mesmo
 *  endereço substituía a entrada do histórico, e com ela ia o estado de que o
 *  Voltar da ficha precisa para recuar à lista como estava.
 *
 *  Sem o estado de uma lista (`lib/scroll.ts`): não se vem de nenhuma, e o
 *  Voltar da ficha leva à lista dela sem filtros. */
function ParaAFicha({ para, aoFechar, classe, children }: {
  para: string;
  aoFechar: () => void;
  classe?: string;
  children: ReactNode;
}) {
  const { pathname } = useLocation();
  function aoCarregar(evento: MouseEvent<HTMLAnchorElement>) {
    const simples = evento.button === 0
      && !evento.metaKey && !evento.ctrlKey && !evento.shiftKey && !evento.altKey;
    if (!simples) return;
    /* Sem a barra do fim: o router responde a "/casas/c1/" como a "/casas/c1". */
    if (pathname.replace(/\/+$/, "") === para) evento.preventDefault();
    aoFechar();
  }
  return <Link to={para} className={classe} onClick={aoCarregar}>{children}</Link>;
}
