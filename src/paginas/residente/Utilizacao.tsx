import { Nota } from "../../componentes/Nota";
import { Seletor } from "../../componentes/Seletor";
import { useState } from "react";
import { Pagina } from "../Pagina";
import { Icone } from "../../lib/Icone";
import { Grafico } from "../../componentes/grafico/Grafico";
import { Colunas } from "../../componentes/grafico/Colunas";
import { Pistas } from "../../componentes/grafico/Pistas";
import { useResidente } from "../../residente/dados";
import { aHora, eBlocoDeDias } from "../../dados/zonas";
import { PISO_DA_CASA, pontaECalmo, valorDe } from "../../dados/utilizacao";
import type { ProcuraDaZona, Segmento } from "../../dados/utilizacao";
import type { ConsumoAnual, MesDeConsumo } from "../../dados/consumoAnual";
import { data, euros, nomeDoMes, nomeDoMesCurto, percentagem } from "../../lib/formato";
import { CONSUMOS } from "../../dados/seed";
import type { Consumo } from "../../dados/seed";
import { ECRA_ESTREITO, useMediaQuery } from "../../lib/ecra";

/** A procura dos espaços comuns: onde há mais, e a que horas.
 *
 *  Existe porque marcar um espaço numa casa partilhada é sempre a mesma
 *  negociação às cegas. Quem chegou há um mês não sabe que a cozinha às oito
 *  está sempre tomada e aprende-o a levar com a porta fechada; quem lá está há
 *  um ano sabe-o mas não o consegue dizer com um número.
 *
 *  **Uma medida só, e é esta**: a percentagem dos minutos de um intervalo de
 *  duas horas que ficam reservados, em média por dia. Não é a medida óbvia, e
 *  as duas óbvias mentem — contar marcações põe o chuveiro sempre em primeiro
 *  porque cabe vinte vezes no dia, e medir sobre o dia de abertura inteiro põe
 *  tudo entre 5 % e 20 % num eixo que vai a 100 %. Ver `dados/utilizacao.ts`.
 *
 *  Nasceu como sub-rota das Reservas e subiu a destino próprio ao fim de um
 *  dia: escondida lá dentro, não se encontrava. O momento de a consultar é de
 *  facto o de marcar, mas isso justifica o atalho que a página das Reservas
 *  lhe dá — não justifica ser o único caminho. */
export function Utilizacao() {
  const r = useResidente();
  const [zonaEscolhida, setZonaEscolhida] = useState<string | null>(null);
  const [segmento, setSegmento] = useState<Segmento>("todos");
  const [consumo, setConsumo] = useState<Consumo | "total">("total");
  /* No telemóvel o detalhe vira-se de lado, e passa a ter a forma do ranking
     que está por cima dele. Colunas ao alto a 375 px dão barras de 15 px com a
     hora escrita por baixo de duas em duas; deitadas, a hora fica à esquerda
     com espaço para o intervalo inteiro, a barra ganha a largura toda do ecrã e
     o valor lê-se em todas as linhas em vez de só na de destaque. É a mesma
     lei e o mesmo idioma — hachura atrás, sólido à frente — vista de lado.

     Fica aqui em cima, antes dos `return` antecipados, e não junto ao uso: um
     gancho chamado depois de um `return` é um gancho que deixa de ser chamado
     quando esse `return` acontece, e aí a ordem muda entre renders e o React
     estoira. O `r` começa a null enquanto a sessão carrega, por isso este caso
     não é teórico. */
  const deitado = useMediaQuery(ECRA_ESTREITO);

  if (!r) return null;

  /* Sem espaços comuns, o menu não traz cá ninguém; quem chega pelo endereço
     lê porquê. Numa casa inteira não é "ainda": não há espaços partilhados com
     ninguém, nem vai haver. */
  if (r.zonas.length === 0) {
    return (
      <Pagina titulo="Utilização" subtitulo="Espaços comuns">
        <p className="o-caption">
          {r.eCasaInteira
            ? "Esta casa está arrendada inteira: não tem espaços comuns, e por isso não há procura para medir."
            : "Esta casa ainda não tem espaços comuns para reservar."}
        </p>
      </Pagina>
    );
  }

  const { procura } = r;
  const anual = r.consumoAnual;

  /* Ordenadas pela procura das oito semanas inteiras, **e a ordem não mexe com
     o filtro**. Chegou a reordenar-se, e lia-se pior: as cinco linhas trocavam
     de lugar e obrigavam a reler os nomes todos para perceber o que tinha
     mudado. Fixa, o nome fica onde estava e o que se vê é a barra a crescer ou
     a encolher — uma a ultrapassar a outra em comprimento, no sítio, que é uma
     comparação que se faz com os olhos parados.
     As que ainda não têm marcações que cheguem ficam no fundo, e não a meio da
     ordem a fingir um valor que não têm. */
  const ordenadas = [...procura.zonas].sort(
    (a, b) => (pontaDe(b, "todos", procura.largura)?.valor ?? -1)
      - (pontaDe(a, "todos", procura.largura)?.valor ?? -1),
  );
  const zona = ordenadas.find((z) => z.id === zonaEscolhida) ?? ordenadas[0];
  const marcas = pontaECalmo(zona, segmento, procura.largura);

  const bastante = procura.reservas >= PISO_DA_CASA;

  return (
    <Pagina
      titulo="Utilização"
      /* A página passou a ter dois assuntos e o subtítulo só nomeava um. Cada
         um traz agora o seu período na própria divisória, que é onde se lê. */
      subtitulo="Os espaços comuns e os consumos da casa"
    >
      {/* Um controlo só, e manda nos dois gráficos. Dois iguais na mesma página
          obrigavam a perguntar em qual se toca, e se fossem estados separados
          podiam contradizer-se — o ranking a falar da semana e as horas a falar
          do fim de semana, sem nada a dizer que sim. Sobe para o topo porque
          deixou de ser do gráfico de baixo: é da página. */}
      <p className="divisoria o-overline">
        Espaços comuns · últimas {procura.dias / 7} semanas
      </p>

      {bastante && (
        <Seletor
          rotulo="Que dias contar"
          classe="utilizacao__filtro"
          opcoes={SEGMENTOS}
          escolhida={segmento}
          aoEscolher={setSegmento}
        />
      )}

      {!bastante ? (
        <p className="o-caption">
          Ainda não há marcações que cheguem para falar de padrões. São precisas umas semanas de
          uso; por agora há {procura.reservas} marcações em {procura.dias} dias.
        </p>
      ) : (
        <>
          <section className="o-card">
            <div className="o-card__body">
              <Grafico
                titulo="Pico de utilização"
                subtitulo={`A hora de maior procura de cada espaço · percentagem desse tempo que fica reservada, ${POR_DIA[segmento]}`}
                legenda={[{ marca: "hachura", nome: "Aberto" }, { marca: "solido", nome: "Reservado" }]}
                eixo="pistas"
                rodape={
                  /* Dito por palavras, e não só por um estado de cor. No rato o
                     realce ao passar por cima já sugere que a linha se carrega;
                     num ecrã táctil não há rato e não há sugestão nenhuma, e sem
                     esta linha a ligação entre os dois gráficos só se descobre
                     por acaso. Aponta para baixo, que é para onde o olho vai a
                     seguir. */
                  <Nota comoSpan>
                    Escolha um espaço para ver a distribuição das horas dele, em baixo.
                  </Nota>
                }
              >
                <Pistas
                  itens={ordenadas.map((z) => ({
                    chave: z.id,
                    rotulo: z.nome,
                    nota: pontaDe(z, segmento, procura.largura)
                      ? `${aHora(pontaDe(z, segmento, procura.largura)!.x.inicio)} – ${aHora(pontaDe(z, segmento, procura.largura)!.x.fim)}`
                      : undefined,
                    icone: z.icone,
                    /* A capacidade desta pista é o tempo aberto do seu
                       intervalo de ponta, em fração do intervalo inteiro: uma
                       zona que só abre meia hora dentro dele tem menos tempo
                       para dar, e a hachura encolhe com ela. É isto que a
                       impede de ser uma moldura constante. */
                    meta: pontaDe(z, segmento, procura.largura)
                      ? pontaDe(z, segmento, procura.largura)!.x.aberto / procura.largura
                      : 1,
                    valor: pontaDe(z, segmento, procura.largura)?.valor ?? null,
                  }))}
                  maximo={1}
                  destaque={ordenadas.findIndex((z) => z.id === zona.id)}
                  formato={percentagem}
                  aoEscolher={setZonaEscolhida}
                  semDados="Ainda sem procura"
                />
              </Grafico>
            </div>
          </section>

          <section className="o-card">
            <div className="o-card__body o-stack">
              {zona.ponta === null ? (
                <p className="o-caption">
                  Ainda não há marcações que cheguem neste espaço para falar de horários.
                </p>
              ) : (
                <Grafico
                  titulo="Distribuição horária"
                  /* O nome da zona sai do subtítulo e passa a etiqueta ao lado do
                     título, com o mesmo ícone e o mesmo fundo de acento da linha
                     escolhida lá em cima. Perdido no meio de uma frase de
                     unidade, ninguém percebia que aquele nome era o resultado de
                     ter carregado num sítio; repetido como etiqueta, é a mesma
                     coisa vista duas vezes e a ligação faz-se sozinha. */
                  etiqueta={
                    <span className="grafico__etiqueta">
                      <Icone nome={zona.icone} tamanho={16} />
                      {zona.nome}
                    </span>
                  }
                  subtitulo={`Percentagem de cada hora que fica reservada, ${POR_DIA[segmento]}`}
                  legenda={[{ marca: "hachura", nome: "Aberto" }, { marca: "solido", nome: "Reservado" }]}
                  eixo={deitado ? "pistas" : "colunas"}
                  rodape={
                    /* A frase que dá o número exacto por palavras também é nota:
                       comenta o gráfico que está por cima dela, e o que a
                       distingue de uma nota qualquer — ter números lá dentro —
                       não é razão para ter outro tamanho nem outro símbolo. */
                    <Nota comoSpan>{frase(zona, segmento, procura.largura)}</Nota>
                  }
                >
                  {deitado ? (
                    <Pistas
                      itens={zona.intervalos.map((x) => ({
                        chave: String(x.inicio),
                        rotulo: `${aHora(x.inicio)} – ${aHora(x.fim)}`,
                        meta: x.aberto / procura.largura,
                        valor: valorDe(x, segmento),
                      }))}
                      maximo={1}
                      destaque={marcas.ponta}
                      formato={percentagem}
                    />
                  ) : (
                    <Colunas
                      idioma="meta"
                      itens={zona.intervalos.map((x) => ({
                        chave: String(x.inicio),
                        rotulo: aHora(x.inicio),
                        meta: x.aberto / procura.largura,
                        valor: valorDe(x, segmento),
                      }))}
                      maximo={1}
                      destaque={marcas.ponta}
                      formato={percentagem}
                      rotularDeEm={zona.intervalos.length > 8 ? 2 : 1}
                    />
                  )}
                </Grafico>
              )}
            </div>
          </section>
        </>
      )}

      {/* A divisória não é enfeite: o que vem a seguir mede outra coisa, noutra
          unidade e noutro período — euros por mês ao longo de um ano, contra
          percentagem de tempo ao longo de oito semanas. Dois gráficos seguidos
          sem nada pelo meio convidam a compará-los, e comparar estes dois não
          quer dizer nada.
          Só para quem paga a água e a luz pela gestão: sem provisão não há
          plafond nem facturas da casa do lado de cá, e o gráfico seria uma
          hachura de zero. */}
      {r.pagaConsumos && (
        <>
          <p className="divisoria o-overline">
            Consumos da casa · {anual.ano}
          </p>

          {/* Os consumos da casa, ao longo do ano.
              Vive nesta página e não na dos Consumos porque as duas respondem a
              perguntas diferentes: lá pergunta-se "quanto é que EU pago este mês",
              aqui pergunta-se "como é que esta casa gasta". É a mesma diferença que
              separa a renda do padrão de utilização. */}
          <section className="o-card">
            <div className="o-card__body o-stack">
              <Seletor
                rotulo="Que consumo mostrar"
                opcoes={[
                  { id: "total", nome: "Todos", icone: "layers" },
                  ...CONSUMOS.map((c) => ({ id: c.id, nome: c.nome, icone: c.icone })),
                ]}
                escolhida={consumo}
                aoEscolher={setConsumo}
              />

              <Grafico
                titulo="Consumos da casa"
                etiqueta={consumo === "total" ? undefined : (
                  <span className="grafico__etiqueta">
                    <Icone nome={CONSUMOS.find((c) => c.id === consumo)!.icone} tamanho={16} />
                    {CONSUMOS.find((c) => c.id === consumo)!.nome}
                  </span>
                )}
                subtitulo={`Euros por mês em ${anual.ano}, face ao limite da casa`}
                legenda={[{ marca: "hachura", nome: "Limite" }, { marca: "solido", nome: "Facturado" }]}
                eixo={deitado ? "pistas" : "colunas"}
                rodape={<Nota comoSpan>{fraseDoAno(anual, consumo)}</Nota>}
              >
                {/* A hachura é sempre o limite da casa de cada mês, que a base dá (a
                    soma das provisões dos contratos desse mês), escolha-se o total ou um consumo só.
                    Isso é o que mantém a palavra intacta: aqui, como em toda a app,
                    a hachura é o previsto. Num consumo só, o sólido é a parte dele
                    nesse previsto — vê-se quanto do plafond a luz come sozinha. */}
                {deitado ? (
                  <Pistas
                    itens={anual.meses.map((m) => ({
                      chave: m.mes,
                      rotulo: nomeDoMesCurto(m.indice),
                      /* O limite, e não a pista toda. Cheguei a pôr 1 aqui e a
                         legenda passava a mentir: dizia "Limite" e o que se via era
                         o tecto do eixo. A hachura significa o previsto — tem de o
                         significar também deitada. */
                      meta: m.plafond / tectoDoAno(anual),
                      valor: m.temDados ? valorDoMes(m, consumo) / tectoDoAno(anual) : null,
                    }))}
                    maximo={1}
                    destaque={null}
                    formato={(v) => euros(v * tectoDoAno(anual))}
                    semDados="Sem factura"
                  />
                ) : (
                  <Colunas
                    idioma="meta"
                    itens={anual.meses.map((m) => ({
                      chave: m.mes,
                      rotulo: nomeDoMesCurto(m.indice),
                      meta: m.plafond / tectoDoAno(anual),
                      valor: valorDoMes(m, consumo) / tectoDoAno(anual),
                    }))}
                    maximo={1}
                    destaque={null}
                    formato={(v) => euros(v * tectoDoAno(anual))}
                    rotularDeEm={2}
                  />
                )}
              </Grafico>
            </div>
          </section>
        </>
      )}

      <p className="divisoria o-overline">De onde vêm estes números</p>

      {/* A nota de proveniência. Fica mesmo quando não há gráficos: é ela que
          explica o vazio. */}
      <section className="o-card">
        <div className="o-card__body o-stack utilizacao__fonte">
          {/* Notas seguidas, e todas levam ícone. Antes só a primeira o tinha,
              e as outras liam-se como texto solto por baixo dela em vez de
              factos do mesmo peso. São três, e quatro numa casa com espaços que
              se marcam por dias. */}
          <Nota>
            {procura.reservas} marcações dos espaços comuns, entre {data(`${procura.de}T12:00`)} e{" "}
            {data(`${procura.a}T12:00`)}.
          </Nota>
          <Nota>
            A percentagem mede-se contra o horário que cada espaço declara, e não contra o dia
            inteiro.
          </Nota>
          {/* Só onde há espaços que se marcam por dias, como um estendal por 48
              horas: aí uma marcação põe horas em dois ou três dias, e quem
              conta as marcações e olha para as barras tem de saber porquê. */}
          {r.zonas.some((z) => z.blocos.some(eBlocoDeDias)) && (
            <Nota>
              Uma marcação de mais de um dia conta em cada dia por onde passa, nas horas do horário
              do espaço, e conta uma vez no número de marcações, no dia em que começa.
            </Nota>
          )}
          <Nota>
            Nada nesta página diz quem reservou: os números chegam aqui já somados, sem nome nem
            quarto.
          </Nota>
        </div>
      </section>

    </Pagina>
  );
}

/** O tecto do eixo: o maior limite ou o maior mês, o que for maior.
 *
 *  Nunca só o maior observado — um eixo que se encolhe para as barras ficarem
 *  bonitas mente sobre elas. Mas também não só o plafond: num mês de Inverno o
 *  facturado passa-o, e uma barra que sai da caixa é pior do que um eixo um
 *  pouco mais alto. Com folga de um décimo, para o pico não encostar ao topo.
 *
 *  Nunca zero: tudo o que o gráfico desenha é dividido por isto, e um ano sem
 *  plafond nem facturas dava NaN em cada barra. A página já não desenha o
 *  gráfico a quem não paga consumos, mas a conta não pode depender disso. */
function tectoDoAno(a: ConsumoAnual) {
  const maior = Math.max(...a.meses.map((m) => m.plafond), ...a.meses.map((m) => m.total));
  return maior > 0 ? maior * 1.1 : 1;
}

const valorDoMes = (m: MesDeConsumo, c: Consumo | "total") =>
  c === "total" ? m.total : m.porConsumo[c];

/** A leitura do ano por palavras, que é onde se lê o número exacto.
 *
 *  Diz também que a divisão da luz e do gás é estimada, e só quando há facturas
 *  que os juntam: um número que se estimou tem de se declarar estimado, e um
 *  aviso que se escreve sempre deixa de se ler. */
function fraseDoAno(a: ConsumoAnual, c: Consumo | "total") {
  const comDados = a.meses.filter((m) => m.temDados);
  if (comDados.length === 0) return "Ainda não há facturas carregadas deste ano.";

  const nome = c === "total" ? null : CONSUMOS.find((x) => x.id === c)!.nome.toLowerCase();
  const total = c === "total" ? a.total : a.totalPorConsumo[c];
  const maior = comDados.reduce((p, m) => (valorDoMes(m, c) > valorDoMes(p, c) ? m : p));

  const partes = [
    `${comDados.length} ${comDados.length === 1 ? "mês facturado" : "meses facturados"} até agora,`
    + ` ${euros(total)}${nome ? ` em ${nome}` : ""}.`,
    `O mês mais caro foi ${nomeDoMes(maior.mes)}, com ${euros(valorDoMes(maior, c))}.`,
  ];
  if (a.faturasPartilhadas > 0 && c !== "agua") {
    partes.push(
      "A luz e o gás vêm no mesmo documento em algumas facturas, e aí dividem-se"
      + " meio a meio — o documento traz um total só.",
    );
  }
  return partes.join(" ");
}

const SEGMENTOS: { id: Segmento; nome: string; icone: string }[] = [
  { id: "todos", nome: "Todos", icone: "calendar" },
  { id: "semana", nome: "Dias de semana", icone: "calendarCheck" },
  { id: "fimDeSemana", nome: "Fim de semana", icone: "sun" },
];

/** A hora de ponta desta zona **dentro do filtro escolhido**, e o que lá
 *  acontece. É o que ordena o ranking, e é por construção a coluna mais alta da
 *  zona no segundo gráfico — quem duvidar escolhe a zona e verifica.
 *
 *  `null` quando a zona não tem marcações que cheguem. O piso é sobre a janela
 *  toda e não sobre o segmento, de propósito: uma zona com marcações a sério
 *  que por acaso não é usada ao sábado deve mostrar zero ao sábado, e não
 *  desaparecer como se ninguém a usasse nunca. */
function pontaDe(z: ProcuraDaZona, s: Segmento, largura: number) {
  const { ponta } = pontaECalmo(z, s, largura);
  if (ponta === null) return null;
  const x = z.intervalos[ponta];
  return { i: ponta, x, valor: valorDe(x, s) };
}

/** A unidade muda com o filtro, e o subtítulo tem de a dizer: "em média por dia"
 *  é outra coisa quando só se contam sábados e domingos. */
const POR_DIA: Record<Segmento, string> = {
  todos: "em média por dia",
  semana: "em média por dia de semana",
  fimDeSemana: "em média por dia de fim de semana",
};

/** A frase por baixo do gráfico, onde se lê o número exacto por palavras.
 *
 *  É gerada e não escrita, e muda com a zona e com o segmento. Existe porque
 *  o rótulo directo é um só — a lei — e um número que se quer levar na cabeça
 *  precisa de uma frase e não de uma etiqueta. */
function frase(z: ProcuraDaZona, s: Segmento, largura: number) {
  const { ponta, calmo } = pontaECalmo(z, s, largura);
  if (ponta === null) return null;
  const p = z.intervalos[ponta];
  const partes = [
    `Mais tomado entre as ${aHora(p.inicio)} e as ${aHora(p.fim)}: ${percentagem(valorDe(p, s))} desse tempo, em média.`,
  ];
  if (calmo !== null && calmo !== ponta) {
    const c = z.intervalos[calmo];
    partes.push(
      `A hora mais calma é entre as ${aHora(c.inicio)} e as ${aHora(c.fim)}, com ${percentagem(valorDe(c, s))}.`,
    );
  }
  return partes.join(" ");
}
