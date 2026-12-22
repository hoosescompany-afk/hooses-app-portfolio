import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { Pagina } from "./Pagina";
import { EstadoVazio } from "../componentes/EstadoVazio";
import { Seletor } from "../componentes/Seletor";
import { Nota } from "../componentes/Nota";
import { Grafico } from "../componentes/grafico/Grafico";
import { Colunas } from "../componentes/grafico/Colunas";
import { Pistas } from "../componentes/grafico/Pistas";
import { MapaDeCalor } from "../componentes/grafico/MapaDeCalor";
import { Indicadores } from "../componentes/Indicadores";
import { FiltroEmMenu, ListaDeEscolhaUnica } from "../componentes/FiltroEmMenu";
import { FolhaDoFecho } from "../componentes/FolhaDoFecho";
import { FichaDoFecho } from "../componentes/FichaDoFecho";
import { FolhaDaFatura } from "../componentes/FolhaDaFatura";
import { FichaDaFatura } from "../componentes/FichaDaFatura";
import { AcertoDoMes, FolhaDeFecharComFalta, ListaDosMeses } from "../componentes/MesesDeConsumos";
import { dosMeses, excedentePorCobrar } from "../gestao/mesesDeConsumos";
import { OQueSeFez } from "../componentes/FichaDaUnidade";
import { Icone } from "../lib/Icone";
import { ECRA_ESTREITO, useMediaQuery } from "../lib/ecra";
import { contagem, data, diaEMes, euros, isoEmLisboa, nomeDoMesCurto, percentagem } from "../lib/formato";
import { CONSUMOS } from "../dados/seed";
import type { Consumo, Fatura } from "../dados/seed";
import { useFaturas } from "../faturas/loja";
import { aHora } from "../dados/zonas";
import { DUAS_HORAS, UMA_HORA } from "../dados/utilizacao";
import type { Segmento } from "../dados/utilizacao";
import type { ConsumoAnual } from "../dados/consumoAnual";
import { useGestao } from "../gestao/dados";
import type { VistaDaGestao } from "../gestao/dados";
import {
  PERIODOS, SEGMENTOS, comparacao, ePeriodo, eSegmento, espacosDaGestao, fraseDaSemana, fraseDoAno, fraseDosPicos,
  fraseDosQuartos, horas, intervalo, mapaDosEspacos, notaDoEspaco, quemReservou,
  reservasDaGestao, umDecimal, usoDaCasa,
} from "../gestao/utilizacao";
import type { EspacoDaGestao, Periodo, UsoDaCasa } from "../gestao/utilizacao";
import { useFechos } from "../reservas/loja";
import { aDecorrer, espacosDoFecho, fechosPorAcabar, fraseDoFechoCriado, quandoDoFecho, semAsCanceladas } from "../reservas/fechos";
import type { FechoDeEspaco } from "../reservas/fechos";
import { useDespesas } from "../despesas/loja";
import { proximaVez } from "../despesas/modelo";
import { despesasDaCasa, limpezasPorMes, porSitio, totalDe, ultimosMeses } from "../gestao/despesas";
import type { LinhaDeDespesa } from "../gestao/despesas";
import "../app/utilizacao-da-gestao.css";

type Separador = "espacos" | "consumos" | "manutencao" | "limpeza";
const SEPARADORES: { id: Separador; nome: string; icone: string }[] = [
  { id: "espacos", nome: "Espaços comuns", icone: "calendarCheck" },
  { id: "consumos", nome: "Consumos", icone: "zap" },
  { id: "manutencao", nome: "Manutenção", icone: "wrench" },
  { id: "limpeza", nome: "Limpeza", icone: "sparkles" },
];

/** A manutenção e a limpeza contam-se nos últimos seis meses: as despesas são
 *  mensais, e meio ano chega para ver uma forma sem a afogar no histórico. */
const MESES_DAS_DESPESAS = 6;

/** Como cada casa usa os espaços comuns e o que gasta em água, luz e gás.
 *  Caderno: `docs/cadernos/2026-10-12-utilizacao.md`.
 *
 *  Até 12 de outubro de 2026 chamava-se Reservas e era um calendário das
 *  marcações; o Bruno achou que não acrescentava grande valor, e pediu que a
 *  página mostrasse a dinâmica de utilização da casa e mudasse de nome.
 *
 *  **Uma casa de cada vez**, escolhida por cima, que a dinâmica de uma casa não
 *  se soma com a de outra; abre na que tem mais marcações no período. **Quatro
 *  separadores**: os espaços comuns — as reservas, os espaços mais utilizados,
 *  os picos por espaço e hora, a semana da casa, quem reserva por quarto e os
 *  fechos —; os consumos — o ano face ao plafond e o acerto do excedente de
 *  cada fecho, com o que cada inquilino paga e em que renda —; e, desde as
 *  despesas (caderno `2026-10-12-despesas.md`), a manutenção — o que custou e
 *  onde — e a limpeza — as feitas face às previstas pelas regulares, o custo e
 *  as avulsas —, que lêem da lista das Despesas e não guardam nada seu.
 *
 *  A casa, o separador, o período, os dias, o consumo, o fecho de consumos
 *  escolhido (`acerto`), o fecho de espaços aberto (`fecho`) e a factura aberta
 *  (`fatura`) vivem no endereço. As facturas carregam-se aqui, no separador dos
 *  consumos ("Carregar factura", caderno `2026-10-21-a-vida-da-casa.md`), e
 *  mudam-se e apagam-se na ficha de cada uma. */
export function Utilizacao() {
  const gestao = useGestao();
  const [parametros, setParametros] = useSearchParams();
  const estreito = useMediaQuery(ECRA_ESTREITO);
  const { fechos, canceladas } = useFechos();
  const [aFechar, setAFechar] = useState(false);
  const [frase, setFrase] = useState<string | null>(null);
  const juncao = useDespesas();
  const faturas = useFaturas();
  /* A folha das facturas, aberta para uma nova ou para mudar uma: a que se muda
     fica guardada à parte, para a folha sair com o que mostrava. E a frase do
     que se fez, na ficha ou, sem ficha, nos consumos. */
  const [aCarregar, setACarregar] = useState(false);
  const [aMudar, setAMudar] = useState<Fatura | null>(null);
  /* A frase leva a factura de que fala: só a ficha dessa factura a mostra, e os
     consumos só quando não há ficha aberta. */
  const [fraseDaFatura, setFraseDaFatura] = useState<{ texto: string; faturaId: string } | null>(null);
  /* A casa e a ficha de agora, para uma gravação ou um apagar que acaba depois
     de a folha ou a ficha se fecharem só dizer a frase onde ainda faz sentido. */
  const casaAgora = useRef<string | null>(null);
  const fichaAgora = useRef<string | null>(null);
  /* E a factura do endereço de agora e o `mudar` do último desenho, para um
     apagar que acaba com a ficha já fechada só a tirar do endereço se ela ainda
     lá estiver, e com o endereço de agora (o `setParametros` de um desenho
     antigo navegava com os parâmetros de então, e desfazia o que o gestor
     mudou entretanto). Nulos com a página desmontada. */
  const faturaAgora = useRef<string | null>(null);
  const mudarAgora = useRef<((mudancas: Record<string, string | null>, substituir?: boolean) => void) | null>(null);

  /* A guarda das rotas já só deixa cá chegar a gestão. */
  if (!gestao) return null;

  /* Muda vários parâmetros de uma vez: dois seguidos ao router liam o mesmo
     endereço velho. Sem valor, o parâmetro sai. */
  function mudar(mudancas: Record<string, string | null>, substituir = false) {
    setParametros((actuais) => {
      const novos = new URLSearchParams(actuais);
      for (const [chave, valor] of Object.entries(mudancas)) {
        if (valor) novos.set(chave, valor);
        else novos.delete(chave);
      }
      return novos;
    }, { replace: substituir });
  }

  const agora = new Date();
  const espacos = espacosDaGestao(gestao);
  const quem = quemReservou(gestao);
  const semanas: Periodo = ePeriodo(parametros.get("semanas")) ?? 8;
  const segmento: Segmento = eSegmento(parametros.get("dias")) ?? "todos";

  /* As reservas como a gestão as vê: as da vista — as da base e o histórico da
     demonstração —, sem as que um fecho cancelou. */
  const reservas = semAsCanceladas(gestao.reservas, canceladas);

  /* As casas todas: uma casa arrendada inteira não tem espaços comuns nem
     consumos pela gestão, mas tem manutenção e limpeza, e cada separador diz o
     que não tem. */
  const casas = gestao.casas;
  /* Sem casa no endereço, a que tem mais marcações no período. */
  const desde = new Date(agora);
  desde.setDate(desde.getDate() - semanas * 7);
  const marcacoesDe = (casaId: string) => {
    const ids = new Set(espacos.filter((e) => e.casa.id === casaId).map((e) => e.zona.id));
    return reservas.filter((r) => ids.has(r.zonaId) && new Date(r.inicio) >= desde).length;
  };
  const pedida = casas.find((c) => c.id === parametros.get("casa"));
  const casa = pedida ?? [...casas].sort((a, b) => marcacoesDe(b.id) - marcacoesDe(a.id))[0];
  const separador: Separador = SEPARADORES.find((s) => s.id === parametros.get("separador"))?.id ?? "espacos";

  const idDoFecho = parametros.get("fecho");
  const fechosDaGestao = fechos.filter((f) => gestao.casas.some((c) => c.id === f.casaId));
  const fechoAberto = idDoFecho ? fechosDaGestao.find((f) => f.id === idDoFecho) ?? null : null;
  const espacosDaCasa = casa ? espacos.filter((e) => e.casa.id === casa.id) : [];
  /* As casas com provisão de consumos, as únicas com facturas pela gestão
     (decisão 22 do caderno). */
  const casasComConsumos = casas.filter((c) => gestao.temConsumos(c.id));
  const faturasDaGestao = faturas.filter((f) => casas.some((c) => c.id === f.casaId));
  const idDaFatura = parametros.get("fatura");
  const faturaAberta = idDaFatura ? faturasDaGestao.find((f) => f.id === idDaFatura) ?? null : null;
  const casaDeAgora = separador === "consumos" ? casa?.id ?? null : null;
  const fichaDeAgora = aCarregar ? null : faturaAberta?.id ?? null;
  /* O dia de Lisboa, que é o da base: nenhuma factura acaba depois dele. */
  const hojeEmLisboa = isoEmLisboa(new Date()).slice(0, 10);
  /* O que uma gravação ou um apagar que acabou depois de a folha ou a ficha se
     fecharem fez, dito nos consumos da casa dela, e só se não houver outra ficha
     aberta (ou se a aberta for a mesma factura). */
  const dizerDepois = (fraseFeita: string, casaId: string, faturaId: string) => {
    if (casaAgora.current !== casaId) return;
    if (fichaAgora.current !== null && fichaAgora.current !== faturaId) return;
    setFraseDaFatura({ texto: fraseFeita, faturaId });
  };

  return (
    <Pagina
      titulo="Utilização"
      subtitulo="Como cada casa usa os espaços comuns, e o que gasta em água, luz e gás"
      /* Na manutenção e na limpeza não há ação: as despesas registam-se só nas
         Despesas (o Bruno, para não haver duas entradas), e aqui lêem-se. */
      acoes={separador === "espacos" && espacosDaCasa.length > 0 ? (
        <button type="button" className="o-btn o-btn--primary" onClick={() => setAFechar(true)}>
          <Icone nome="lock" tamanho={20} />
          Fechar um espaço
        </button>
      ) : separador === "consumos" && casa && casasComConsumos.some((c) => c.id === casa.id) ? (
        <button
          type="button"
          className="o-btn o-btn--primary"
          onClick={() => { setFraseDaFatura(null); setAMudar(null); setACarregar(true); }}
        >
          <Icone nome="uploadCloud" tamanho={20} />
          Carregar factura
        </button>
      ) : null}
    >
      {!casa && gestao.casas.length === 0 ? (
        <EstadoVazio titulo="A utilização das casas" ligacao={<Link className="o-btn o-btn--secondary" to="/casas">Ir às Casas</Link>}>
          <p>
            Casa a casa, como se usam os espaços comuns e o que se gasta em água, luz e gás, na manutenção e na
            limpeza. Começa com a primeira casa.
          </p>
        </EstadoVazio>
      ) : !casa ? (
        <p className="o-caption">
          Nenhuma casa tem espaços que se reservem nem consumos pela gestão. Os espaços configuram-se na ficha de
          cada casa.
        </p>
      ) : (
        <>
          <div className="uso__barra">
            {/* A casa num menu, e não em pílulas, que as casas crescem; e o
                menu dos filtros das outras páginas, com uma escolha só
                (`ListaDeEscolhaUnica`), para os menus da gestão serem um. */}
            {casas.length > 1 && (
              <FiltroEmMenu rotulo="Casa" icone="building" resumo={casa.nome}>
                <ListaDeEscolhaUnica
                  rotulo="Casa"
                  opcoes={casas}
                  escolhida={casa.id}
                  aoEscolher={(id, pelasSetas) => { setFraseDaFatura(null); mudar({ casa: id, acerto: null, fatura: null }, pelasSetas); }}
                  procuravel={casas.length > 6}
                />
              </FiltroEmMenu>
            )}
            <Seletor
              rotulo="O que ver"
              modo="separadores"
              opcoes={SEPARADORES}
              escolhida={separador}
              aoEscolher={(id, pelasSetas) => { setFraseDaFatura(null); mudar({ separador: id === "espacos" ? null : id, fatura: null }, pelasSetas); }}
            />
          </div>

          {separador === "espacos" ? (
            <SeparadorDosEspacos
              gestao={gestao}
              casaId={casa.id}
              espacos={espacosDaCasa}
              reservas={reservas}
              quem={quem}
              semanas={semanas}
              segmento={segmento}
              largura={estreito ? DUAS_HORAS : UMA_HORA}
              fechos={fechosDaGestao.filter((f) => f.casaId === casa.id)}
              agora={agora}
              aoMudar={mudar}
            />
          ) : separador === "consumos" ? (
            <SeparadorDosConsumos
              /* Uma casa nova começa sem a frase do que se fez na outra. */
              key={casa.id}
              gestao={gestao}
              casaId={casa.id}
              frase={faturaAberta || aCarregar ? null : fraseDaFatura?.texto ?? null}
              acertoPedido={parametros.get("acerto")}
              consumo={(CONSUMOS.find((c) => c.id === parametros.get("consumo"))?.id ?? "total") as Consumo | "total"}
              estreito={estreito}
              aoMudar={mudar}
            />
          ) : separador === "manutencao" ? (
            <SeparadorDaManutencao gestao={gestao} casaId={casa.id} juncao={juncao} />
          ) : (
            <SeparadorDaLimpeza gestao={gestao} casaId={casa.id} juncao={juncao} estreito={estreito} />
          )}
        </>
      )}

      <FolhaDoFecho
        aberta={aFechar}
        aoFechar={() => setAFechar(false)}
        espacos={espacos}
        reservas={reservasDaGestao(reservas, espacos, quem)}
        fechos={fechosDaGestao}
        casaInicial={casa?.id}
        aoFecharEspacos={(fecho, quantas) => {
          setAFechar(false);
          setFrase(fraseDoFechoCriado(quantas.length));
          mudar({ fecho: fecho.id });
        }}
      />

      <Agora
        aoDesenhar={() => {
          casaAgora.current = casaDeAgora;
          fichaAgora.current = fichaDeAgora;
          faturaAgora.current = idDaFatura;
          mudarAgora.current = mudar;
        }}
        aoDesmontar={() => {
          casaAgora.current = null;
          fichaAgora.current = null;
          faturaAgora.current = null;
          mudarAgora.current = null;
        }}
      />

      <FolhaDaFatura
        aberta={aCarregar}
        aoFechar={() => setACarregar(false)}
        casas={casasComConsumos}
        casaInicial={casa?.id}
        fatura={aMudar}
        faturas={faturasDaGestao}
        hoje={hojeEmLisboa}
        efeitos={gestao.efeitosDaFatura}
        aoFeito={(fraseFeita, f) => {
          setACarregar(false);
          setFraseDaFatura({ texto: fraseFeita, faturaId: f.id });
          mudar({ casa: f.casaId, separador: "consumos", acerto: f.inicio.slice(0, 7), fatura: f.id });
        }}
        aoAcabarDepois={dizerDepois}
      />

      <FichaDaFatura
        fatura={aCarregar ? null : faturaAberta}
        casa={faturaAberta ? casas.find((c) => c.id === faturaAberta.casaId) ?? null : null}
        meses={faturaAberta
          ? (gestao.consumosDaCasa(faturaAberta.casaId)?.meses ?? [])
            .filter((m) => m.mes >= faturaAberta.inicio.slice(0, 7) && m.mes <= faturaAberta.fim.slice(0, 7))
            .reverse()
          : []}
        efeitosAoApagar={faturaAberta ? gestao.efeitosDaFatura(faturaAberta.casaId, faturaAberta, null) : []}
        frase={faturaAberta && fraseDaFatura?.faturaId === faturaAberta.id ? fraseDaFatura.texto : null}
        podeMudar={faturaAberta ? gestao.temConsumos(faturaAberta.casaId) : false}
        aoFechar={() => { setFraseDaFatura(null); mudar({ fatura: null }); }}
        aoMudar={(f) => { setFraseDaFatura(null); setAMudar(f); setACarregar(true); }}
        aoApagada={(fraseFeita, id, casaId) => {
          /* Diz-se nos consumos da casa dela, se ainda estão à vista; e a ficha
             sai do endereço, se ainda é a dela (a loja já a tirou da lista, e a
             ficha desmontou-se antes de a resposta chegar aqui). */
          dizerDepois(fraseFeita, casaId, id);
          if (faturaAgora.current === id) mudarAgora.current?.({ fatura: null }, true);
        }}
        aoAcabarDepois={dizerDepois}
      />

      <FichaDoFecho
        fecho={fechoAberto}
        espacos={espacos}
        canceladas={fechoAberto ? canceladas.filter((c) => c.fechoId === fechoAberto.id) : []}
        quem={quem}
        frase={frase}
        aoFechar={() => { setFrase(null); mudar({ fecho: null }); }}
      />
    </Pagina>
  );
}

/* --- Os espaços comuns ------------------------------------------------------------ */

function SeparadorDosEspacos({
  gestao, casaId, espacos, reservas, quem, semanas, segmento, largura, fechos, agora, aoMudar,
}: {
  gestao: VistaDaGestao;
  casaId: string;
  espacos: readonly EspacoDaGestao[];
  reservas: Parameters<typeof usoDaCasa>[1];
  quem: Parameters<typeof usoDaCasa>[2];
  semanas: Periodo;
  segmento: Segmento;
  largura: number;
  fechos: readonly FechoDeEspaco[];
  agora: Date;
  aoMudar: (mudancas: Record<string, string | null>, substituir?: boolean) => void;
}) {
  const local = useLocation();
  if (espacos.length === 0) {
    const casaInteira = gestao.linhasDasCasas.find((l) => l.casa.id === casaId)?.casa.regime === "inteira";
    return (
      <p className="o-caption">
        {casaInteira
          ? "Esta casa está arrendada inteira: não tem espaços comuns, e por isso não há reservas para medir."
          : "Esta casa ainda não tem espaços que se reservem. Configuram-se na ficha da casa, em Espaços e equipamentos."}
      </p>
    );
  }

  const uso = usoDaCasa(espacos.map((e) => e.zona), reservas, quem, agora, semanas, largura);
  const mapa = mapaDosEspacos(uso, segmento);
  const porSemana = (minutos: number) => minutos / uso.semanas / 60;
  /* Abaixo do piso não há padrão: o "mais utilizado" de uma marcação só e a
     hora de ponta de uma ida ao chuveiro diziam uma coisa que não é. */
  const maisUsado = uso.bastante ? uso.espacos[0] : undefined;
  const ponta = uso.bastante ? uso.ponta : null;
  const enderecoDoFecho = (id: string) => {
    const novos = new URLSearchParams(local.search);
    novos.set("fecho", id);
    return { pathname: local.pathname, search: `?${novos}` };
  };
  const zonas = espacos.map((e) => e.zona);

  return (
    <>
      <div className="uso__periodo">
        <Seletor
          rotulo="Período"
          opcoes={PERIODOS.map((p) => ({ id: String(p), nome: `Últimas ${p} semanas` }))}
          escolhida={String(semanas)}
          aoEscolher={(id, pelasSetas) => aoMudar({ semanas: id === "8" ? null : id }, pelasSetas)}
        />
      </div>

      <Indicadores
        itens={[
          {
            icone: "calendarCheck",
            etiqueta: "Reservas",
            valor: String(uso.reservas),
            legenda: comparacao(uso) ?? `em ${uso.dias} dias`,
          },
          {
            icone: "clock",
            etiqueta: "Horas reservadas",
            valor: horas(uso.minutos),
            legenda: `${horas(uso.minutos / uso.semanas)} por semana`,
          },
          {
            icone: maisUsado?.zona.icone ?? "home",
            etiqueta: "Mais utilizado",
            valor: maisUsado && maisUsado.minutos > 0 ? maisUsado.zona.nome : "—",
            legenda: maisUsado && maisUsado.minutos > 0 ? `${umDecimal(porSemana(maisUsado.minutos))} h por semana` : "poucas marcações",
          },
          {
            icone: "trendingUp",
            etiqueta: "Hora de ponta",
            valor: ponta ? intervalo(ponta.inicio, largura) : "—",
            legenda: ponta ? `${umDecimal(ponta.emUso)} espaços em uso, em média` : "poucas marcações",
          },
        ]}
      />

      {!uso.bastante ? (
        <Nota>
          Ainda não há marcações que cheguem para falar de padrões nesta casa: {uso.procura.reservas} em{" "}
          {uso.dias} dias. São precisas umas semanas de uso.
        </Nota>
      ) : (
        <>
          <section className="o-card">
            <div className="o-card__body">
              <Grafico
                titulo="Espaços mais utilizados"
                subtitulo={`Horas reservadas por semana, em média, nas últimas ${uso.semanas} semanas`}
                legenda={[{ marca: "solido", nome: "Horas por semana" }]}
                eixo="pistas"
                rodape={(
                  <Nota comoSpan>
                    A percentagem é a parte do horário de cada espaço que esteve reservada: um chuveiro de vinte
                    minutos e uma sala de quatro horas medem-se pela mesma régua.
                  </Nota>
                )}
              >
                <Pistas
                  itens={uso.espacos.map((e) => ({
                    chave: e.zona.id,
                    rotulo: e.zona.nome,
                    nota: notaDoEspaco(e, "todos"),
                    icone: e.zona.icone,
                    meta: porSemana(uso.espacos[0].minutos),
                    valor: porSemana(e.minutos),
                  }))}
                  maximo={Math.max(porSemana(uso.espacos[0].minutos), 0.1)}
                  destaque={0}
                  formato={(v) => `${umDecimal(v)} h`}
                />
              </Grafico>
            </div>
          </section>

          <section className="o-card">
            <div className="o-card__body">
              <MapaDeCalor
                titulo="Picos por espaço e hora"
                subtitulo={`Parte de cada ${largura === UMA_HORA ? "hora" : "duas horas"} que esteve reservada, em média por dia`}
                controlo={(
                  <Seletor
                    rotulo="Que dias contar"
                    opcoes={SEGMENTOS}
                    escolhida={segmento}
                    aoEscolher={(id, pelasSetas) => aoMudar({ dias: id === "todos" ? null : id }, pelasSetas)}
                  />
                )}
                colunas={mapa.colunas.map((c) => aHora(c))}
                linhas={mapa.linhas}
                maximo={mapa.maximo}
                rotularDeEm={2}
                descrever={(linha, c, v) =>
                  `${linha.rotulo}, ${intervalo(mapa.colunas[c], largura)}: ${v === null ? "fechado" : percentagem(v)}`}
                rodape={<Nota comoSpan>{fraseDosPicos(mapa, segmento)}</Nota>}
              />
            </div>
          </section>

          <section className="o-card">
            <div className="o-card__body">
              <MapaDeCalor
                titulo="A semana da casa"
                subtitulo={`Espaços em uso a cada ${largura === UMA_HORA ? "hora" : "duas horas"}, em média, por dia da semana`}
                colunas={uso.semana.colunas.map((c) => aHora(c))}
                linhas={uso.semana.linhas}
                maximo={uso.semana.maximo}
                rotularDeEm={2}
                descrever={(linha, c, v) =>
                  `${linha.rotulo}, ${intervalo(uso.semana.colunas[c], largura)}: ${umDecimal(v ?? 0)} espaços em uso`}
                rodape={<Nota comoSpan>{fraseDaSemana(uso.semana)}</Nota>}
              />
            </div>
          </section>

          {uso.quartos.length > 0 && (
            <section className="o-card">
              <div className="o-card__body">
                <Grafico
                  titulo="Quem reserva, por quarto"
                  subtitulo={`Horas reservadas por semana, em média, nas últimas ${uso.semanas} semanas`}
                  legenda={[{ marca: "solido", nome: "Horas por semana" }]}
                  eixo="pistas"
                  rodape={<Nota comoSpan>{fraseDosQuartos(uso.quartos)}</Nota>}
                >
                  <Pistas
                    itens={uso.quartos.map((q) => ({
                      chave: q.chave,
                      rotulo: q.quarto,
                      nota: [q.nomes.join(" e "), contagem(q.reservas, "reserva", "reservas")].filter(Boolean).join(" · "),
                      icone: "bed",
                      meta: porSemana(uso.quartos[0].minutos),
                      valor: porSemana(q.minutos),
                    }))}
                    maximo={Math.max(porSemana(uso.quartos[0].minutos), 0.1)}
                    destaque={0}
                    formato={(v) => `${umDecimal(v)} h`}
                  />
                </Grafico>
              </div>
            </section>
          )}
        </>
      )}

      <Fechos fechos={fechosPorAcabar(fechos, agora)} zonas={zonas} agora={agora} enderecoDoFecho={enderecoDoFecho} />

      <FonteDosEspacos uso={uso} />
    </>
  );
}

/** Os fechos a decorrer e por vir desta casa, cada um a abrir a sua ficha. */
function Fechos({ fechos, zonas, agora, enderecoDoFecho }: {
  fechos: readonly FechoDeEspaco[];
  zonas: Parameters<typeof espacosDoFecho>[1];
  agora: Date;
  enderecoDoFecho: (id: string) => { pathname: string; search: string };
}) {
  return (
    <section className="o-card">
      <div className="o-card__body painel__cartao">
        <div className="grafico__titulos">
          <h2 className="grafico__titulo">Espaços fechados</h2>
          <p className="o-caption grafico__subtitulo">A decorrer e por vir, nesta casa</p>
        </div>
        {fechos.length === 0 ? (
          <p className="o-caption painel__vazio">
            Nenhum. Feche um espaço para uma limpeza, uma reparação ou um corte, e quem lá mora deixa de o poder
            reservar nessas horas.
          </p>
        ) : (
          <ul className="consumos__conta painel__lista uso__lista">
            {fechos.map((f) => (
              <li key={f.id}>
                <Link className="residente__alvo residente__item uso__linha uso__linha--ligacao" to={enderecoDoFecho(f.id)}>
                  <span className="residente__icone uso__icone" aria-hidden="true">
                    <Icone nome="lock" tamanho={20} />
                  </span>
                  <span className="residente__texto">
                    <span className="uso__titulo">{espacosDoFecho(f, zonas)}</span>
                    <span className="o-caption">{quandoDoFecho(f)} · {f.motivo}</span>
                  </span>
                  <span className="uso__direita">
                    <span className="o-badge o-badge--warning">{aDecorrer(f, agora) ? "Fechado agora" : "Por começar"}</span>
                  </span>
                  <Icone nome="chevronRight" tamanho={16} className="residente__seta" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

/** De onde vêm os números dos espaços, como na Utilização do residente. */
function FonteDosEspacos({ uso }: { uso: UsoDaCasa }) {
  return (
    <section className="o-card">
      <div className="o-card__body o-stack utilizacao__fonte">
        <Nota>
          {contagem(uso.reservas, "marcação", "marcações")} dos espaços comuns desta casa, entre{" "}
          {data(`${uso.de}T12:00`)} e {data(`${uso.a}T12:00`)}. Hoje fica de fora, que ainda não acabou.
        </Nota>
        <Nota>
          As reservas que um fecho da gestão cancelou não contam, e as horas fechadas contam como abertas.
        </Nota>
      </div>
    </section>
  );
}

/* --- Os consumos ------------------------------------------------------------------ */

function SeparadorDosConsumos({ gestao, casaId, frase, acertoPedido, consumo, estreito, aoMudar }: {
  gestao: VistaDaGestao;
  casaId: string;
  /** O que se fez a uma factura, quando não há ficha aberta (uma apagada, ou
   *  uma gravação que acabou com a folha fechada). */
  frase: string | null;
  acertoPedido: string | null;
  consumo: Consumo | "total";
  estreito: boolean;
  aoMudar: (mudancas: Record<string, string | null>, substituir?: boolean) => void;
}) {
  const local = useLocation();
  const faturas = useFaturas();
  const [aFechar, setAFechar] = useState(false);
  const [fraseDoFecho, setFraseDoFecho] = useState<string | null>(null);
  const oAcerto = useRef<HTMLDivElement>(null);
  /* Escolher um mês na lista leva ao acerto dele, por baixo: no telemóvel fica
     fora do ecrã. */
  const escolheu = useRef(false);
  const consumos = gestao.consumosDaCasa(casaId);
  useEffect(() => {
    if (!escolheu.current) return;
    escolheu.current = false;
    const suave = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    oAcerto.current?.scrollIntoView({ block: "start", behavior: suave ? "smooth" : "auto" });
  }, [acertoPedido]);
  /* Muda o endereço de agora, para as ligações da lista e das facturas. */
  const endereco = (mudancas: Record<string, string | null>) => {
    const novos = new URLSearchParams(local.search);
    for (const [chave, valor] of Object.entries(mudancas)) {
      if (valor) novos.set(chave, valor);
      else novos.delete(chave);
    }
    return { pathname: local.pathname, search: `?${novos}` };
  };
  const faturasDaCasa = faturas.filter((f) => f.casaId === casaId);
  if (!consumos) {
    return (
      <p className="o-caption">
        Nesta casa a água, a luz e o gás estão em nome de quem lá mora: não há plafond nem facturas do lado da gestão.
      </p>
    );
  }
  const { anual, meses } = consumos;
  const comDados = anual.meses.filter((m) => m.temDados);
  const plafond = anual.plafondAgora;
  /* Sem mês no endereço, o mais recente que já acabou: o do mês corrente é
     sempre provisório. */
  const mes = meses.find((m) => m.mes === acertoPedido) ?? meses.find((m) => m.acabou) ?? meses[0];
  const porCompletar = meses.filter((m) => m.estado === "provisorio" && m.acabou);
  const { nasRendas, mesesDasRendas, naCaucao } = excedentePorCobrar(meses);
  /* Uma casa que deixou de ter provisão (as facturas que ficaram, para se lerem
     e apagarem): nenhum contrato tem plafond, e não se fala dele. */
  const semProvisao = !gestao.temConsumos(casaId);
  const casa = gestao.casas.find((c) => c.id === casaId);

  return (
    <>
      {/* Viva desde o princípio, para cada frase se ouvir quando muda. */}
      <OQueSeFez frase={frase ?? fraseDoFecho} />

      {semProvisao && (
        <Nota tom="aviso">
          Esta casa deixou de pedir provisão de consumos, e nenhum contrato dela a paga: as facturas que ficaram
          mostram-se para se lerem e apagarem, e não se carregam outras.
        </Nota>
      )}

      <Indicadores
        itens={[
          {
            icone: "receipt",
            etiqueta: `Consumos em ${anual.ano}`,
            valor: euros(anual.total),
            legenda: comDados.length > 0 ? `${euros(anual.total / comDados.length)} por mês, em média` : "Sem facturas",
          },
          {
            icone: "droplet",
            etiqueta: "Plafond da casa",
            valor: semProvisao ? "Sem plafond" : euros(plafond),
            legenda: semProvisao
              ? "nenhum contrato paga provisão"
              : comDados.length > 0
                ? `por mês · acima em ${comDados.filter((m) => m.total > m.plafond).length} de ${contagem(comDados.length, "mês", "meses")}`
                : "por mês",
          },
          {
            icone: "calendar",
            etiqueta: "Por completar",
            valor: String(porCompletar.length),
            legenda: porCompletar.length > 0
              ? `${porCompletar.length === 1 ? "mês acabado" : "meses acabados"} à espera de facturas`
              : meses.length > 0 ? "nenhum mês acabado à espera de facturas" : "sem facturas",
          },
          {
            icone: "euro",
            etiqueta: "Excedente a cobrar",
            valor: euros(nasRendas),
            legenda: nasRendas > 0
              ? `${mesesDasRendas.length === 1 ? "na renda" : "nas rendas"} ${dosMeses(mesesDasRendas)}${naCaucao > 0 ? ` · ${euros(naCaucao)} na caução` : ""}`
              : naCaucao > 0
                ? `nada nas rendas · ${euros(naCaucao)} na caução`
                : semProvisao ? "sem plafond, não há excedente" : "nada por cobrar nos meses fechados",
          },
        ]}
      />

      <section className="o-card">
        <div className="o-card__body">
          <Grafico
            titulo="Consumos da casa"
            subtitulo={semProvisao ? `Euros por mês em ${anual.ano}` : `Euros por mês em ${anual.ano}, face ao plafond da casa`}
            legenda={semProvisao
              ? [{ marca: "solido", nome: "Facturado" }]
              : [{ marca: "hachura", nome: "Plafond" }, { marca: "solido", nome: "Facturado" }]}
            eixo={estreito ? "pistas" : "colunas"}
            controlo={(
              <Seletor
                rotulo="Que consumo mostrar"
                opcoes={[
                  { id: "total", nome: "Todos", icone: "layers" },
                  ...CONSUMOS.map((c) => ({ id: c.id, nome: c.nome, icone: c.icone })),
                ]}
                escolhida={consumo}
                aoEscolher={(id, pelasSetas) => aoMudar({ consumo: id === "total" ? null : id }, pelasSetas)}
              />
            )}
            rodape={(
              <Nota comoSpan>
                {fraseDoAno(anual, consumo, semProvisao)}
                {anual.faturasPartilhadas > 0 && " A luz e o gás que vêm na mesma factura repartem-se a meias, que a factura não diz quanto é de cada."}
              </Nota>
            )}
          >
            {/* Sem provisão, a hachura do plafond não corresponde a nada: nenhum
                contrato traz plafond. */}
            <GraficoDoAno
              anual={semProvisao ? { ...anual, meses: anual.meses.map((m) => ({ ...m, plafond: 0 })) } : anual}
              consumo={consumo}
              estreito={estreito}
            />
          </Grafico>
        </div>
      </section>

      {mes ? (
        <>
          <ListaDosMeses
            meses={meses}
            escolhido={mes.mes}
            enderecoDoMes={(m) => endereco({ acerto: m, fatura: null })}
            aoEscolher={() => { escolheu.current = true; }}
          />
          <div ref={oAcerto} className="uso__acerto">
            <AcertoDoMes
              mes={mes}
              faturas={faturasDaCasa}
              nomes={gestao.nomesDosContratos}
              enderecoDaFatura={(id) => endereco({ fatura: id })}
              aoFecharComFalta={() => { setFraseDoFecho(null); setAFechar(true); }}
            />
          </div>
        </>
      ) : (
        <p className="o-caption">
          Ainda não há facturas desta casa, e por isso não há acerto nenhum. Carregue a primeira em "Carregar factura":
          o PDF da água, da luz ou do gás, ou uma fotografia dele.
        </p>
      )}

      <FolhaDeFecharComFalta
        aberta={aFechar}
        aoFechar={() => setAFechar(false)}
        casaId={casaId}
        casa={casa?.nome ?? ""}
        mes={mes ?? null}
        aoFeito={(fraseFeita) => { setAFechar(false); setFraseDoFecho(fraseFeita); }}
      />
    </>
  );
}

/** O tecto do eixo: o plafond ou o maior mês, o que for maior, com folga de um
 *  décimo, como na Utilização do residente. Nunca zero. */
function tectoDoAno(a: ConsumoAnual) {
  const maior = Math.max(...a.meses.map((m) => Math.max(m.total, m.plafond)));
  return maior > 0 ? maior * 1.1 : 1;
}

const valorDoMes = (m: ConsumoAnual["meses"][number], c: Consumo | "total") => (c === "total" ? m.total : m.porConsumo[c]);

/** O ano mês a mês, face ao plafond da casa: colunas no computador, pistas no
 *  telemóvel, a hachura sempre o plafond. */
function GraficoDoAno({ anual, consumo, estreito }: { anual: ConsumoAnual; consumo: Consumo | "total"; estreito: boolean }) {
  const tecto = tectoDoAno(anual);
  return estreito ? (
    <Pistas
      itens={anual.meses.map((m) => ({
        chave: m.mes,
        rotulo: nomeDoMesCurto(m.indice),
        meta: m.plafond / tecto,
        valor: m.temDados ? valorDoMes(m, consumo) / tecto : null,
      }))}
      maximo={1}
      destaque={null}
      formato={(v) => euros(v * tecto)}
      semDados="Sem factura"
    />
  ) : (
    <Colunas
      idioma="meta"
      itens={anual.meses.map((m) => ({
        chave: m.mes,
        rotulo: nomeDoMesCurto(m.indice),
        meta: m.plafond / tecto,
        valor: valorDoMes(m, consumo) / tecto,
      }))}
      maximo={1}
      destaque={null}
      formato={(v) => euros(v * tecto)}
      rotularDeEm={2}
    />
  );
}

/* --- A manutenção e a limpeza ------------------------------------------------------ */

/** Uma despesa numa lista dos separadores: o ícone, o que foi, onde e quando,
 *  e o valor; leva à ficha dela, nas Despesas. */
function LinhaDaDespesa({ linha, extra }: { linha: LinhaDeDespesa; extra?: string | null }) {
  const l = linha.lancamento;
  return (
    <li>
      <Link
        className="residente__alvo residente__item uso__linha uso__linha--ligacao"
        to={`/despesas?mes=${l.data.slice(0, 7)}&${l.regularId ? `regular=${l.regularId}` : `despesa=${l.id}`}`}
      >
        <span className="residente__icone uso__icone" aria-hidden="true">
          <Icone nome={l.categoria === "limpeza" ? "sparkles" : "wrench"} tamanho={20} />
        </span>
        <span className="residente__texto">
          <span className="uso__titulo">{l.descricao}</span>
          <span className="o-caption">
            {[diaEMes(l.data), linha.onde, extra, l.quemPaga !== "senhorio" ? `paga ${linha.quem}` : null].filter(Boolean).join(" · ")}
          </span>
        </span>
        <span className="uso__direita">
          {l.naoFeita ? <span className="o-badge">Não feita</span> : <span className="uso__hora">{euros(l.valor)}</span>}
        </span>
        <Icone nome="chevronRight" tamanho={16} className="residente__seta" />
      </Link>
    </li>
  );
}

/** O que a manutenção da casa custou nos últimos seis meses, onde, e de que
 *  ocorrências. Lê das Despesas, categoria Manutenção. */
function SeparadorDaManutencao({ gestao, casaId, juncao }: {
  gestao: VistaDaGestao;
  casaId: string;
  juncao: Parameters<typeof despesasDaCasa>[0];
}) {
  const meses = ultimosMeses(gestao.hoje, MESES_DAS_DESPESAS);
  const linhas = despesasDaCasa(juncao, casaId, meses[0], gestao.hoje, gestao)
    .filter((l) => l.lancamento.categoria === "manutencao");
  const custo = totalDe(linhas);
  const doSenhorio = totalDe(linhas, (l) => l.lancamento.quemPaga === "senhorio");
  const comCusto = new Set(linhas.map((l) => l.lancamento.ocorrenciaId).filter(Boolean)).size;
  const problemas = gestao.ocorrencias.filter((o) => o.casaId === casaId && o.tipo === "problema" && o.criada >= `${meses[0]}-01`).length;
  const sitios = porSitio(linhas);

  return (
    <>
      <Indicadores
        itens={[
          { icone: "wrench", etiqueta: "Manutenção", valor: euros(custo), legenda: `nos últimos ${MESES_DAS_DESPESAS} meses` },
          { icone: "calendar", etiqueta: "Por mês", valor: euros(custo / MESES_DAS_DESPESAS), legenda: "em média" },
          {
            icone: "flag", etiqueta: "Ocorrências com custo", valor: String(comCusto),
            legenda: `de ${contagem(problemas, "problema", "problemas")} no período`,
          },
          { icone: "key", etiqueta: "Do senhorio", valor: euros(doSenhorio), legenda: custo > 0 ? `${percentagem(doSenhorio / custo)} do total` : null },
        ]}
      />

      {linhas.length === 0 ? (
        <p className="o-caption">
          Nenhuma despesa de manutenção nesta casa nos últimos {MESES_DAS_DESPESAS} meses. As despesas registam-se
          nas <Link to="/despesas">Despesas</Link>, e o custo de uma reparação liga-se lá à ocorrência.
        </p>
      ) : (
        <>
          <section className="o-card">
            <div className="o-card__body">
              <Grafico
                titulo="Onde se gasta"
                subtitulo={`Euros de manutenção por sítio, nos últimos ${MESES_DAS_DESPESAS} meses`}
                legenda={[{ marca: "solido", nome: "Gasto" }]}
                eixo="pistas"
              >
                <Pistas
                  itens={sitios.map((s) => ({
                    chave: s.onde,
                    rotulo: s.onde,
                    nota: contagem(s.vezes, "despesa", "despesas"),
                    meta: sitios[0].total,
                    valor: s.total,
                  }))}
                  maximo={Math.max(sitios[0].total, 1)}
                  destaque={0}
                  formato={euros}
                />
              </Grafico>
            </div>
          </section>

          <section className="o-card">
            <div className="o-card__body painel__cartao">
              <div className="grafico__titulos">
                <h2 className="grafico__titulo">As despesas de manutenção</h2>
                <p className="o-caption grafico__subtitulo">Da mais recente para trás, cada uma a abrir nas Despesas</p>
              </div>
              <ul className="consumos__conta painel__lista uso__lista">
                {linhas.map((l) => (
                  <LinhaDaDespesa key={l.lancamento.id} linha={l} extra={l.ocorrencia ? `ocorrência: ${l.ocorrencia.assunto}` : null} />
                ))}
              </ul>
            </div>
          </section>
        </>
      )}
    </>
  );
}

/** A limpeza da casa nos últimos seis meses: as feitas face às previstas pelas
 *  regulares, mês a mês, o custo, as avulsas e a próxima. Lê das Despesas,
 *  categoria Limpeza. */
function SeparadorDaLimpeza({ gestao, casaId, juncao, estreito }: {
  gestao: VistaDaGestao;
  casaId: string;
  juncao: Parameters<typeof despesasDaCasa>[0];
  estreito: boolean;
}) {
  const meses = ultimosMeses(gestao.hoje, MESES_DAS_DESPESAS);
  const linhas = despesasDaCasa(juncao, casaId, meses[0], gestao.hoje, gestao)
    .filter((l) => l.lancamento.categoria === "limpeza");
  const regras = juncao.regulares.filter((r) => r.casaId === casaId && r.categoria === "limpeza");
  const porMes = limpezasPorMes(regras, meses, gestao.hoje);
  const previstas = porMes.reduce((s, m) => s + m.previstas, 0);
  const feitas = porMes.reduce((s, m) => s + m.feitas, 0);
  const avulsas = linhas.filter((l) => !l.lancamento.regularId);
  const naoFeitas = linhas.filter((l) => l.lancamento.naoFeita);
  const proxima = regras.map((r) => ({ r, dia: proximaVez(r, gestao.hoje) }))
    .filter((x): x is { r: typeof regras[number]; dia: string } => x.dia !== null)
    .sort((a, b) => a.dia.localeCompare(b.dia))[0];
  const maximo = Math.max(1, ...porMes.map((m) => m.previstas));

  if (regras.length === 0 && linhas.length === 0) {
    return (
      <p className="o-caption">
        Ainda não há limpezas desta casa nas <Link to="/despesas">Despesas</Link>. Uma limpeza regular regista-se lá
        uma vez, com a frequência, e conta-se sozinha; uma avulsa, como a de um quarto quando alguém sai, regista-se no
        dia.
      </p>
    );
  }

  return (
    <>
      <Indicadores
        itens={[
          {
            icone: "sparkles", etiqueta: "Limpezas feitas", valor: previstas > 0 ? `${feitas} de ${previstas}` : "—",
            legenda: previstas > 0 ? `previstas nos últimos ${MESES_DAS_DESPESAS} meses` : "sem limpeza regular",
          },
          { icone: "receipt", etiqueta: "Custo da limpeza", valor: euros(totalDe(linhas)), legenda: `nos últimos ${MESES_DAS_DESPESAS} meses` },
          { icone: "door", etiqueta: "Avulsas", valor: String(avulsas.length), legenda: avulsas.length > 0 ? euros(totalDe(avulsas)) : null },
          { icone: "calendar", etiqueta: "Próxima", valor: proxima ? diaEMes(proxima.dia) : "—", legenda: proxima?.r.fornecedor ?? null },
        ]}
      />

      {previstas > 0 && (
        <section className="o-card">
          <div className="o-card__body">
            <Grafico
              titulo="Limpezas por mês"
              subtitulo="Feitas face às previstas pelas limpezas regulares, em número de limpezas"
              legenda={[{ marca: "hachura", nome: "Previstas" }, { marca: "solido", nome: "Feitas" }]}
              eixo={estreito ? "pistas" : "colunas"}
              rodape={(
                <Nota comoSpan>
                  {naoFeitas.length === 0
                    ? `Fizeram-se todas as ${previstas} limpezas previstas nos últimos ${MESES_DAS_DESPESAS} meses.`
                    : `Das ${previstas} previstas, ${contagem(naoFeitas.length, "não se fez", "não se fizeram")}: estão marcadas na lista das Despesas.`}
                </Nota>
              )}
            >
              {estreito ? (
                <Pistas
                  itens={porMes.map((m) => ({ chave: m.mes, rotulo: nomeDoMesCurto(Number(m.mes.slice(5, 7)) - 1), meta: m.previstas, valor: m.feitas }))}
                  maximo={maximo}
                  destaque={porMes.length - 1}
                  formato={(v) => String(Math.round(v))}
                />
              ) : (
                <Colunas
                  idioma="meta"
                  itens={porMes.map((m) => ({ chave: m.mes, rotulo: nomeDoMesCurto(Number(m.mes.slice(5, 7)) - 1), meta: m.previstas, valor: m.feitas }))}
                  maximo={maximo}
                  destaque={porMes.length - 1}
                  formato={(v) => String(Math.round(v))}
                />
              )}
            </Grafico>
          </div>
        </section>
      )}

      {(avulsas.length > 0 || naoFeitas.length > 0) && (
        <section className="o-card">
          <div className="o-card__body painel__cartao">
            <div className="grafico__titulos">
              <h2 className="grafico__titulo">Avulsas e não feitas</h2>
              <p className="o-caption grafico__subtitulo">As limpezas fora das regulares, e as regulares que não se fizeram</p>
            </div>
            <ul className="consumos__conta painel__lista uso__lista">
              {[...avulsas, ...naoFeitas]
                .sort((a, b) => b.lancamento.data.localeCompare(a.lancamento.data))
                .map((l) => (
                  <LinhaDaDespesa
                    key={l.lancamento.id}
                    linha={l}
                    extra={l.contrato && !l.lancamento.regularId ? `saída de ${l.contrato.nomes.join(" e ")}` : null}
                  />
                ))}
            </ul>
          </div>
        </section>
      )}
    </>
  );
}

/** Guarda, depois de cada desenho, o que é de agora (a casa, a ficha, a factura
 *  do endereço e o `mudar`), que uma gravação ou um apagar que acaba depois de a
 *  folha ou a ficha se fecharem lê para saber se a frase ainda se diz
 *  (`dizerDepois`) e se o endereço ainda se muda; e esquece-o quando a página
 *  sai. */
function Agora({ aoDesenhar, aoDesmontar }: { aoDesenhar: () => void; aoDesmontar: () => void }) {
  /* A limpeza corre antes de cada desenho novo e logo a seguir guarda-se o novo,
     no mesmo passo do React: só fica esquecido quando a página sai. */
  useEffect(() => {
    aoDesenhar();
    return aoDesmontar;
  });
  return null;
}
