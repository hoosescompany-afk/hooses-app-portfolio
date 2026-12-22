import { useState } from "react";
import { Link } from "react-router-dom";
import { Pagina } from "../Pagina";
import { BotaoDePartilha } from "../../componentes/BotaoDePartilha";
import { Icone } from "../../lib/Icone";
import { Carrossel } from "../../componentes/Carrossel";
import { Folha } from "../../componentes/Folha";
import { FolhaDeReserva } from "../../componentes/FolhaDeReserva";
import { Fotografia } from "../../componentes/Fotografia";
import { LinhaDeReserva } from "../../componentes/LinhaDeReserva";
import { LinhaDoFecho } from "../../componentes/LinhaDoFecho";
import { fechosDoDia, fechosPorAcabar } from "../../reservas/fechos";
import { chaveDoDia } from "../../dados/zonas";
import { useFechosDosEspacos } from "../../reservas/loja";
import { FichaDeReserva } from "../../componentes/FichaDeReserva";
import { Desdobramento } from "../../componentes/Desdobramento";
import { acertoDoMesCorrente, fimDaReserva, proximaObrigacao, useResidente } from "../../residente/dados";
import { desmarcar, useReservasDaVisita } from "../../residente/marcadas";
import { chegouAVigorar, fimEfectivo, valorNoBanco } from "../../dados/seed";
import { RetencaoNaFonte } from "../../componentes/FolhaDeRecibo";
import { SairDaCasa } from "../../componentes/SairDaCasa";
import { BoasVindas } from "../../componentes/BoasVindas";
import { textosDoContrato } from "../../contratos/terminar";
import { useContratacao } from "../../contratacao/loja";
import { useGestora } from "../../organizacao/gestora";
import type { EstadoPagamento, Reserva } from "../../dados/seed";
import type { Evento, Receita, SugestaoDoDia, Tempo } from "../../dados/comunidade";
import {
  anoMesDe, contagem, data, dataPorExtenso, diaEMes, diaRelativo, diasAte, euros, hora, isoLocal,
  nomeDoMes, saudacao, semana,
} from "../../lib/formato";
import { domingoDaSemana, segundaDaSemana } from "../../dados/comunidade";

/** Quantos avisos o Início mostra antes do "Mostrar os N restantes". */
const AVISOS_A_VISTA = 3;

/** A página da casa. Em cima o dia — o tempo, a pergunta e o Status de quem
 *  está a ver — e logo a seguir as reservas, que são o que se pode fazer com o
 *  dia. Por baixo o que é da casa e da rua: avisos, o que há para fazer à volta
 *  e o que se pode cozinhar. */
export function Inicio() {
  const r = useResidente();
  /* Para "Sair da casa": de que textos se lêem as regras do contrato (os
     modelos que o rascunho fixou), e o email da gestão. */
  const { rascunhos } = useContratacao();
  const gestora = useGestora();
  const [aMarcar, setAMarcar] = useState(false);
  const [aVerReserva, setAVerReserva] = useState<Reserva | null>(null);
  /* Os avisos aparecem três de cada vez: o Início não cresce sem fim. */
  const [todosOsAvisos, setTodosOsAvisos] = useState(false);
  /* As da casa, com as marcadas nesta visita e sem as desmarcadas: as da lista
     de hoje e as que ocupam horas na folha de marcar são as mesmas. Antes do
     `return`, como todos os ganchos. */
  const daVisita = useReservasDaVisita(r?.reservasDaCasa ?? [], r?.zonas ?? []);
  const fechos = useFechosDosEspacos(r?.zonas ?? []);
  if (!r) return null;

  const agora = new Date();
  const mes = anoMesDe(agora);
  const pagamentoDoMes = r.pagamentos.find((p) => p.mes === mes);
  /* O que está por regularizar, contado como o aviso das Rendas conta: tudo o
     que não está pago. Quando há um mês anterior entre eles, a renda deste mês
     deixa de ser a resposta — do dia 1 ao 8 ela ainda não venceu, e a linha
     dizia "Por pagar" a quem já deve um mês inteiro. É o atraso que passa à
     frente, como na coluna Pagamento da gestão. */
  /* O que se deve a seguir, com as parcelas todas. A conta é a mesma das
     Rendas e dos Consumos: um número só, visto de três sítios. */
  const proximo = proximaObrigacao(r, agora);
  /* A renda deste mês com o acerto de consumos que a base lançou nela: o registo
     já o traz pela regra do dia 8, e sem registo soma-se como o aviso das Rendas
     o soma (`acertoDoMesCorrente`). */
  const acertoDoMes = acertoDoMesCorrente(r, proximo, mes);
  const porRegularizar = r.pagamentos
    .filter((p) => p.estado !== "pago")
    .map((p) => (p.mes === mes && acertoDoMes !== undefined ? { ...p, acertoDeConsumos: acertoDoMes } : p));
  const comAtrasoAnterior = porRegularizar.some((p) => p.mes < mes);
  /* Até ao fim efectivo, o dia em que se sai de facto: com uma denúncia, é
     esse o dia que conta, e não o fim do prazo que se assinou. A linha do
     contrato escreve a mesma data de onde saem os dias. */
  const fimDoContrato = r.contrato ? fimEfectivo(r.contrato) : null;
  const diasDeContrato = fimDoContrato ? diasAte(fimDoContrato, agora) : null;

  /* Pertence a hoje o que se cruza com hoje, e não o que começa hoje: uma
     reserva das 22:00 com quatro horas ainda ocupa a sala às 00:30, e comparar
     datas de início deixava-a de fora da lista com o espaço ocupado. Pela mesma
     conta, a de 48 horas no estendal que começou ontem é de hoje, e a linha
     dela diz o começo e o fim com os dias. */
  const abreODia = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()).getTime();
  const fechaODia = abreODia + 86_400_000;
  const eDeHoje = (x: Reserva) => new Date(x.inicio).getTime() < fechaODia && fimDaReserva(x) > abreODia;

  const reservasDeHoje = daVisita
    .filter(eDeHoje)
    .sort((a, b) => a.inicio.localeCompare(b.inicio));
  /* Os fechos da gestão que ainda tocam hoje, à cabeça da lista: um espaço
     fechado ao jantar é a primeira coisa que quem vem marcar a cozinha precisa
     de saber. */
  const fechosDeHoje = fechosDoDia(fechosPorAcabar(fechos, agora), chaveDoDia(agora));

  return (
    <Pagina
      titulo={`${saudacao(agora)}, ${r.inquilino.nome.split(" ")[0]}`}
      subtitulo={dataPorExtenso(agora)}
    >
      {/* A casa e a rua, antes do que é pessoal: o tempo e a pergunta são o
          que se lê de relance ao abrir, e o Status espera um segundo. Sem o
          tempo da localidade (uma casa criada na app), o cartão fica com a
          pergunta e o Status: o Status é o que a pessoa vem ler — a renda, o
          próximo pagamento, quando sai —, e não pode depender da meteorologia. */}
      <WidgetDoDia
        tempo={r.tempo}
        pergunta={r.pergunta}
        agora={agora}
        status={
          <>
            <h3 id="situacao" className="cartao__titulo">Status</h3>
            <dl className="residente__estado">
              {/* O rótulo diz o que se arrenda: "Quarto" por cima de "Casa
                  inteira · Moita T2" lia-se como um quarto chamado casa. */}
              <div className="residente__linha">
                <dt>{r.eCasaInteira ? "Casa" : "Quarto"}</dt>
                <dd className="residente__destaque">{r.unidade.nome} · {r.casa.nome}</dd>
              </div>
              {/* Só para quem mora lá este mês: a quem ainda não entrou ou já
                  saiu, "Sem registo" lia-se como uma renda em falta. */}
              {r.situacao === "emVigor" && (comAtrasoAnterior ? (
                /* Quantos meses e quanto, ao lado do Próximo pagamento: o
                   número grande de baixo é só o mês que vence a seguir, e sem
                   isto lia-se como tudo o que se deve. */
                <div className="residente__linha">
                  <dt>Rendas</dt>
                  <dd>
                    <span className="residente__valor">
                      <span className="o-badge o-badge--danger">Em atraso</span>
                      <span className="o-caption legenda-de-valor">
                        {contagem(porRegularizar.length, "mês", "meses")} ·{" "}
                        {/* O que falta entrar no banco: o retido na fonte pela
                            empresa não é dívida (`valorNoBanco`). */}
                        {euros(porRegularizar.reduce((soma, p) => soma + Math.round(valorNoBanco(p) * 100), 0) / 100)}
                      </span>
                    </span>
                  </dd>
                </div>
              ) : (
                <div className="residente__linha">
                  <dt>Renda de {nomeDoMes(mes)}</dt>
                  <dd>
                    <EstadoDaRenda estado={pagamentoDoMes?.estado} pagoEm={pagamentoDoMes?.data} />
                  </dd>
                </div>
              ))}
              {r.contrato && fimDoContrato && diasDeContrato !== null && (
                <div className="residente__linha">
                  <dt>Contrato</dt>
                  <dd>
                    <EstadoDoContrato
                      dias={diasDeContrato}
                      fim={fimDoContrato}
                      inicio={r.situacao === "porComecar" ? r.contrato.inicio : undefined}
                      acabou={r.situacao === "terminado"}
                      anulado={!chegouAVigorar(r.contrato)}
                      renovado={r.renovacao ? {
                        ate: fimEfectivo(r.renovacao),
                        sai: Boolean(r.renovacao.cessacao) && r.renovacao.cessacao?.forma !== "caducidade",
                      } : undefined}
                      sai={Boolean(r.contrato.cessacao) && r.contrato.cessacao?.forma !== "caducidade"}
                    />
                  </dd>
                </div>
              )}
            </dl>
            {/* O que se deve a seguir, e de que é feito. As parcelas primeiro e o
                somatório no fim, que é a ordem por que uma conta se lê: as três
                rubricas e o acerto somam-se, e o número grande é o resultado.
                Ao contrário — o total em cima — lia-se como título, e o que
                vinha por baixo parecia explicação e não parcela. */}
            {proximo && (
              <div className="estado__proximo">
                <Desdobramento rubricas={proximo.rubricas} acerto={proximo.acerto} />
                {/* Num contrato com uma empresa que retém IRS na fonte, o retido
                    é mais uma parcela, a menos: o número grande é o que vai para
                    o banco, e não a soma das rubricas. */}
                <RetencaoNaFonte total={proximo.total} retido={proximo.retidoNaFonte} pago={false} comOLiquido={false} />
                <p className="conta__valor"><strong>{euros(proximo.noBanco)}</strong></p>
                {/* O rótulo fecha o bloco, por baixo do número: as parcelas
                    somam-se, sai o total, e só depois se diz o que ele é e até
                    quando. O dia vai mais pequeno do que o rótulo — o assunto é
                    o pagamento, a data é a condição dele. */}
                <h4 className="cartao__titulo">
                  {proximo.pagaPelaEmpresa ? "Próxima renda, paga pela empresa" : "Próximo pagamento"}{" "}
                  <span className="cartao__titulo-nota">
                    · até {diaEMes(proximo.vence)}
                  </span>
                </h4>
              </div>
            )}
          </>
        }
      />

      {/* As reservas de hoje, da casa toda. A minha próxima era um cartão à
          parte no topo da página e é o mesmo objeto que estas: se for de hoje
          está aqui, destacada; se for de outro dia não se mostra, que para isso
          há a página das reservas.
          Sem espaços comuns não há secção, pela regra que tira as Reservas do
          menu: numa casa inteira não há nada a partilhar, e um título por cima
          de "esta casa não tem espaços comuns" ocupava o lugar do que se pode
          fazer com o dia. */}
      {r.zonas.length > 0 && (
        <Seccao
          titulo="Reservas de hoje"
          id="reservas"
          acao={{ para: "/residente/reservas", texto: "Ver todas" }}
        >
          {reservasDeHoje.length === 0 && fechosDeHoje.length === 0 ? (
            <p className="o-caption">Ninguém reservou nada para hoje.</p>
          ) : (
            <div className="residente__lista o-stagger o-stagger--fade">
              {fechosDeHoje.map((f) => <LinhaDoFecho key={f.id} fecho={f} zonas={r.zonas} agora={agora} />)}
              {reservasDeHoje.map((x) => (
                <LinhaDeReserva
                  key={x.id}
                  reserva={x}
                  zona={r.zonas.find((z) => z.id === x.zonaId)}
                  quem={r.vizinho(x.inquilinoId)}
                  agora={agora}
                  aoAbrir={() => setAVerReserva(x)}
                />
              ))}
            </div>
          )}
          {/* Marcar é o que o inquilino vem cá fazer, por isso é a pílula de
              tinta e não mais uma ligação. Fica no fim da lista, que é onde
              nasce a pergunta: vi quem tem o quê, e eu? */}
          {/* Abre a mesma folha da página das reservas, em vez de lá
              navegar: marcar é o que o inquilino vem cá fazer, e uma mudança
              de página no meio disso é uma paragem que não serve para nada.
              --lg dá 46 px, acima dos 44 que um alvo de toque pede.
              Só para quem mora lá hoje: os outros vêem as marcações e não
              marcam. */}
          {r.podeReservar && (
          <button
            type="button"
            /* `residente__accao` e não `reservas__accao`: a segunda não existe
               no CSS. O botão mais carregado da app perdia por causa dela o
               hover de acento, a pressão, o alinhamento à esquerda e a largura
               total abaixo dos 560 — e ninguém dava por isso, porque um nome
               de classe errado não dá erro nenhum. */
            className="o-btn o-btn--primary o-btn--lg residente__accao"
            onClick={() => setAMarcar(true)}
          >
            <Icone nome="plus" tamanho={20} />
            Fazer reserva
          </button>
          )}
        </Seccao>
      )}

      {r.avisos.length > 0 && (
        <Seccao titulo="Avisos da casa" id="avisos">
          <div className="residente__lista o-stagger o-stagger--fade">
            {(todosOsAvisos ? r.avisos : r.avisos.slice(0, AVISOS_A_VISTA)).map((a) => (
              <article key={a.id} className="o-card cartao--filete residente__aviso-cartao">
                <div className="o-card__body residente__aviso">
                  <div className="residente__linha">
                    <h3 className="residente__nome">{a.titulo}</h3>
                    <time className="o-caption" dateTime={a.data}>{data(a.data)}</time>
                  </div>
                  {a.texto && <p className="o-body-sm o-text-secondary residente__aviso-texto">{a.texto}</p>}
                  {a.mudadoEm && (
                    <p className="o-caption">Mudado a {data(a.mudadoEm.slice(0, 10))}</p>
                  )}
                </div>
              </article>
            ))}
          </div>
          {r.avisos.length > AVISOS_A_VISTA && (
            <button
              type="button"
              className="o-btn o-btn--ghost painel__mais"
              aria-expanded={todosOsAvisos}
              onClick={() => setTodosOsAvisos((t) => !t)}
            >
              {todosOsAvisos
                ? "Mostrar menos"
                : r.avisos.length - AVISOS_A_VISTA === 1
                  ? "Mostrar o restante"
                  : `Mostrar os ${r.avisos.length - AVISOS_A_VISTA} restantes`}
              <Icone nome={todosOsAvisos ? "chevronUp" : "chevronDown"} tamanho={16} />
            </button>
          )}
        </Seccao>
      )}

      <BoasVindas key={r.casa.id} r={r} />

      {r.eventos.length > 0 && (
        <Carrossel titulo="Por aqui perto" id="eventos" nota={r.casa.concelho}>
          {r.eventos.map((e) => <CartaoDeEvento key={e.id} evento={e} agora={agora} />)}
        </Carrossel>
      )}

      <SeccaoDeReceitas semana={r.receitas} />

      {/* As duas folhas das reservas só existem onde a secção existe: sem
          espaços comuns não há o que as abra. */}
      {r.zonas.length > 0 && (
        <>
          <FichaDeReserva
            reserva={aVerReserva}
            zona={aVerReserva ? r.zonas.find((z) => z.id === aVerReserva.zonaId) : undefined}
            quem={r.vizinho(aVerReserva?.inquilinoId ?? "")}
            agora={agora}
            aoFechar={() => setAVerReserva(null)}
            aoDesmarcar={async (x) => {
              const feito = await desmarcar(x.id);
              if (!feito.ok) return feito.razao;
              setAVerReserva(null);
              return null;
            }}
          />

          <FolhaDeReserva
            aberta={aMarcar}
            aoFechar={() => setAMarcar(false)}
            zonas={r.zonas}
            reservas={daVisita}
            fechos={fechos}
            inquilinoId={r.inquilino.id}
            vizinho={r.vizinho}
            moraNoDia={r.moraNoDia}
            agora={agora}
          />
        </>
      )}

      {/* Sair da casa, para quem lá mora: as regras do contrato dele, contadas
          para hoje, ou, com a cessação já registada, quando acaba. Com a
          renovação já assinada, as da renovação, que é o contrato que a obriga
          a seguir ao prazo. No fim da página, que é uma pergunta de poucas
          vezes. */}
      {r.situacao === "emVigor" && r.contrato && (
        <SairDaCasa
          contrato={r.contrato}
          renovacao={r.renovacao}
          unidade={r.unidade}
          casa={r.casa}
          textos={textosDoContrato(r.renovacao ?? r.contrato, r.unidade.tipo, rascunhos, r.contratosNaCasa)}
          hoje={isoLocal(agora).slice(0, 10)}
          emailDaGestao={gestora.email}
          telefoneDaGestao={gestora.telefone}
          nome={r.inquilino.nome}
        />
      )}
    </Pagina>
  );
}

function Seccao({ titulo, id, nota, acao, children }: {
  titulo: string; id: string; nota?: string;
  acao?: { para: string; texto: string };
  children: React.ReactNode;
}) {
  return (
    <section className="o-stack" aria-labelledby={id}>
      <div className="comunidade__cabecalho">
        <h2 id={id} className="o-h3">{titulo}</h2>
        {nota && <span className="o-caption">{nota}</span>}
        {acao && <Link className="comunidade__acao" to={acao.para}>{acao.texto}</Link>}
      </div>
      {children}
    </section>
  );
}

/** O dia num cartão só: o tempo e a pergunta.
 *
 *  São duas coisas diferentes e continuam a ler-se como duas — o tempo fica
 *  com a anatomia dos cartões de "Por aqui perto", que é a que já existia, e a
 *  pergunta entra no rodapé, que é a peça da biblioteca para uma zona
 *  secundária dentro do mesmo cartão. Assim combinam-se sem que nenhuma das
 *  duas perca o que tinha, e a ilustração do dia sobrevive como selo.
 *
 *  O tempo não leva ilustração: um ícone diz o mesmo estado e a imagem estava
 *  a ocupar meio ecrã no telemóvel sem acrescentar informação nenhuma. */
function WidgetDoDia({ tempo, pergunta, agora, status }: {
  /** O tempo da localidade, que só as casas do exemplo têm: sem ele, a zona
   *  não aparece e a pergunta fica sozinha no par. */
  tempo: Tempo | undefined;
  pergunta: { texto: string; imagem: string };
  agora: Date;
  status: React.ReactNode;
}) {
  return (
    <section className="o-card widget-dia" aria-labelledby={tempo ? "tempo" : "situacao"}>
      <div className="widget-dia__corpo">
        {/* O tempo e a pergunta andam juntos: no telemóvel são um cartão só, no
            desktop este invólucro desaparece (display: contents) e as duas zonas
            passam a colunas irmãs do Status. */}
        <div className="widget-dia__par">
          {tempo && (
            <div className="o-card__body widget-dia__tempo">
            {/* O ícone substitui a ilustração: diz o mesmo e não come meio ecrã. */}
              <span className="widget-dia__sol">
                <Icone nome={tempo.icone} tamanho={24} />
              </span>
              <div className="widget-dia__leitura">
                <h3 id="tempo" className="comunidade__graus">{tempo.temperatura} °C</h3>
                {/* A leitura é o corpo do cartão, como o texto do aviso: 14 e
                    secundário. Estava em legenda, a 12, e ao lado da pergunta
                    via-se que era o único corpo mais pequeno da fila. */}
                <p className="o-body-sm o-text-secondary comunidade__descricao">
                  Humidade {tempo.humidade} % · Vento {tempo.vento} km/h
                </p>
              </div>
              {/* O estado e o sítio fazem coluna própria à direita: são os dois o
                  enquadramento da leitura — que tempo faz e onde — e a leitura
                  em si, que é o número e a linha por baixo dele, fica sozinha à
                  esquerda. Dois blocos, um de cada lado, em vez de três coisas
                  numa coluna e uma na outra. */}
              <div className="widget-dia__lado">
                <span className="o-badge widget-dia__estado">{tempo.descricao}</span>
                <span className="comunidade__local o-caption">
                  <Icone nome="mapPin" tamanho={16} />
                  {tempo.localidade}
                </span>
              </div>
            </div>
          )}

          <div className="o-card__foot widget-dia__pergunta">
            <Fotografia src={pergunta.imagem} classe="widget-dia__cena" prioritaria />
            {/* A anatomia é a do cartão de aviso, que é a da página: nome à
                esquerda, data à direita, texto por baixo. Era uma sobrelinha em
                caixa alta com a data colada por um ponto, e não havia razão
                para a pergunta se escrever de outra maneira. */}
            {/* A semana fecha o bloco, por extenso e por baixo de um filete. É a
                semana e não o dia: a pergunta muda à segunda e fica até domingo,
                e pôr aqui a data de hoje era dizer que ela é de hoje. */}
            <div className="widget-dia__texto">
              <h3 className="residente__nome">Pergunta da semana</h3>
              <p className="o-body-sm o-text-secondary">{pergunta.texto}</p>
              <time
                className="o-caption widget-dia__data"
                dateTime={segundaDaSemana(agora).toISOString().slice(0, 10)}
              >
                {semana(segundaDaSemana(agora), domingoDaSemana(agora))}
              </time>
            </div>
          </div>
        </div>

        <div className="o-card__body cartao--noite widget-dia__status" aria-labelledby="situacao">
          {status}
        </div>
      </div>
    </section>
  );
}

function CartaoDeEvento({ evento, agora }: { evento: Evento; agora: Date }) {
  return (
    /* O cartão inteiro é a ligação, e não um botão dentro dele: é a regra da casa
       para as listas e é o que lhe dá o gesto — eleva-se ao rato, cede ao toque.
       O "Ver no Viral Agenda" fica, mas como rótulo do que o cartão faz. */
    <div className="o-card o-card--interactive comunidade__cartao residente__cartao">
      {evento.imagem ? (
        /* O cartaz vem do CDN da fonte. `loading` diferido porque a fila tem
           mais cartazes do que os que se veem, e `referrerPolicy` para não
           mandar o caminho interno da app para fora. */
        <Fotografia src={evento.imagem} externa />
      ) : (
        <div className="comunidade__capa" aria-hidden="true">
          <Icone nome="calendarCheck" tamanho={24} />
        </div>
      )}
      <div className="o-card__body comunidade__cartao-corpo">
        <div className="comunidade__quando">
          <span className="o-badge">{diaRelativo(evento.quando, agora)}</span>
          <span className="o-caption legenda-de-valor">{hora(evento.quando)}</span>
          {/* Um evento partilha-se com a página da fonte: abre a toda a gente,
              com app ou sem ela, e é quem tem a informação actualizada se a
              hora mudar. */}
          <BotaoDePartilha
            titulo={evento.titulo}
            texto={`${evento.descricao} · ${evento.localidade}`}
            url={evento.fonte}
          />
        </div>
        <h3 className="residente__nome comunidade__titulo">
          <a
            className="residente__abrir"
            href={evento.fonte}
            target="_blank"
            rel="noreferrer noopener"
          >
            {evento.titulo}
          </a>
        </h3>
        <p className="o-body-sm o-text-secondary comunidade__descricao">{evento.descricao}</p>
        <span className="comunidade__local o-caption">
          <Icone nome="mapPin" tamanho={16} />
          {evento.localidade}{evento.local ? ` · ${evento.local}` : ""}
        </span>
        <span className="o-btn o-btn--secondary o-btn--block comunidade__accao">
          Ver no Viral Agenda
          <Icone nome="externalLink" tamanho={16} />
        </span>
      </div>
    </div>
  );
}

/** Mesma estrutura de "Por aqui perto": carrossel com setas, cartões iguais.
 *  A receita inteira não cabe no cartão, por isso o botão abre-a numa folha. */
function SeccaoDeReceitas({ semana }: { semana: SugestaoDoDia[] }) {
  const [aberta, setAberta] = useState<SugestaoDoDia | null>(null);

  return (
    <>
      <Carrossel titulo="Sugestões da semana" id="receitas">
        {semana.map((s) => (
          <CartaoDeReceita key={s.receita.id} sugestao={s} aoAbrir={() => setAberta(s)} />
        ))}
      </Carrossel>

      <Folha
        aberta={aberta !== null}
        aoFechar={() => setAberta(null)}
        titulo={aberta?.receita.nome ?? ""}
        subtitulo={aberta ? `${aberta.receita.minutosTotal} min · ${aberta.receita.dificuldade} · ${aberta.receita.doses} doses` : undefined}
      >
        {aberta && (
          <div className="comunidade__preparacao">
            {/* Dois blocos e não uma corrida só: o que se junta antes de começar
                e o que se faz depois são informações com propósitos diferentes,
                e a linha entre eles diz isso sem uma palavra. */}
            <section className="receita__bloco">
              <h3 className="o-overline receita__seccao">Ingredientes</h3>
              <ul className="comunidade__ingredientes">
                {aberta.receita.ingredientes.map((i) => (
                  <li key={i}>
                    <Icone nome="check" tamanho={16} />
                    <span>{i}</span>
                  </li>
                ))}
              </ul>
            </section>
            <section className="receita__bloco">
              <h3 className="o-overline receita__seccao">Preparação</h3>
              <ol className="comunidade__passos">
                {aberta.receita.passos.map((passo) => <li key={passo}>{passo}</li>)}
              </ol>
            </section>
            {/* O remate. Uma lista que acaba a meio do ecrã acaba sem acabar.
                Sem linha por cima: a linha é a fronteira entre blocos, e isto
                não é um terceiro bloco, é o fim. */}
            <p className="receita__remate">
              <svg className="o-icon receita__vapor" viewBox="0 0 36 36" aria-hidden="true">
                {/* O prato, parado: é o chão que faz daquilo vapor e não três
                    riscos soltos. Em movimento reduzido é ele que segura a
                    leitura, e a linha do bordo é o que conta que há ali comida. */}
                <g className="receita__vapor-prato">
                  <path d="M5 30.5h26" />
                  <path d="M5 30.5c2.6 2.6 5.8 3.5 13 3.5s10.4-.9 13-3.5" />
                </g>
                {/* Três fios, o do meio mais alto. Só estes é que se mexem, e
                    arrancam logo acima do bordo, que é de onde o vapor sai. */}
                <g className="receita__vapor-fios">
                  <path className="receita__vapor-fio" d="M9 29c-2.2-2.8 2.2-4.6 0-7.4s2.2-4.6 0-7.4" />
                  <path className="receita__vapor-fio receita__vapor-fio--b" d="M18 29c-2.6-3.4 2.6-5.6 0-9s2.6-5.6 0-9" />
                  <path className="receita__vapor-fio receita__vapor-fio--c" d="M27 29c2.2-2.8-2.2-4.6 0-7.4s-2.2-4.6 0-7.4" />
                </g>
              </svg>
              <span className="o-caption">Bom proveito</span>
            </p>
          </div>
        )}
      </Folha>
    </>
  );
}

function CartaoDeReceita({ sugestao, aoAbrir }: { sugestao: SugestaoDoDia; aoAbrir: () => void }) {
  const { receita, dia, eHoje } = sugestao;
  return (
    <div
      className={`o-card o-card--interactive comunidade__cartao residente__cartao${eHoje ? " is-hoje" : ""}`}
    >
      <Fotografia src={receita.imagem} />
      <div className="o-card__body comunidade__cartao-corpo">
        <div className="comunidade__quando">
          {/* O dia é o que orienta a fila: sete sugestões sem dia são sete
              pratos ao acaso. O de hoje leva a pílula cheia. */}
          <span className={`o-badge${eHoje ? " o-badge--accent" : ""}`}>
            {eHoje ? "Hoje" : dia}
          </span>
          <span className="o-caption legenda-de-valor">{receita.minutosTotal} min · {receita.dificuldade}</span>
          {/* A receita não tem endereço nenhum — vive aqui dentro — e por isso
              não se manda uma ligação: manda-se a receita. Escrita por extenso,
              com ingredientes e passos, lê-se na conversa onde chega e não
              obriga ninguém a instalar nada. */}
          <BotaoDePartilha
            titulo={receita.nome}
            texto={receitaEmTexto(receita)}
            nota="Receita copiada"
          />
        </div>
        <h3 className="residente__nome comunidade__titulo">
          <button type="button" className="residente__abrir" onClick={aoAbrir}>
            {receita.nome}
          </button>
        </h3>
        <p className="o-body-sm o-text-secondary comunidade__descricao">{receita.descricao}</p>
        <span className="comunidade__local o-caption">
          <Icone nome="users" tamanho={16} />
          {receita.doses} doses
        </span>
        <span className="o-btn o-btn--secondary o-btn--block comunidade__accao">
          Ver receita
        </span>
      </div>
    </div>
  );
}

/** A receita escrita, para caber numa mensagem.
 *
 *  Sem marcadores nem tabelas: o que se cola numa conversa é texto simples, e
 *  um traço por ingrediente e um número por passo é tudo o que sobrevive à
 *  viagem. No fim vai a origem, para quem recebe saber de onde veio. */
function receitaEmTexto(r: Receita) {
  return [
    r.nome,
    `${r.minutosTotal} min · ${r.dificuldade} · ${r.doses} doses`,
    "",
    "Ingredientes",
    ...r.ingredientes.map((i) => `— ${i}`),
    "",
    "Preparação",
    ...r.passos.map((p, n) => `${n + 1}. ${p}`),
    "",
    "Sugestão da semana, na Hooses.",
  ].join("\n");
}

/* Cor funcional só em componente de estado, e sempre com rótulo. */
function EstadoDaRenda({ estado, pagoEm }: { estado?: EstadoPagamento; pagoEm?: string }) {
  if (estado === "pago") {
    return (
      <span className="residente__valor">
        <span className="o-badge o-badge--success">Paga</span>
        {pagoEm && <span className="o-caption legenda-de-valor">{diaEMes(pagoEm)}</span>}
      </span>
    );
  }
  if (estado === "atraso") return <span className="o-badge o-badge--danger">Em atraso</span>;
  if (estado === "pendente") return <span className="o-badge o-badge--warning">Por pagar</span>;
  return <span className="o-badge">Sem registo</span>;
}

/** `inicio` só quando ainda não começou: aí o que interessa é quando entra, e
 *  "Até 30 Nov 2027" a quem ainda lá não mora era contar o contrato do fim.
 *
 *  `acabou` é a situação do residente, a mesma que fecha o Grupo e as Rendas.
 *  Num contrato que chegou a vigorar vem com os dias, que já passaram; num
 *  revogado antes de começar, acabou já, com a véspera do início ainda por
 *  vir, e "Termina em N dias" dizia aqui o contrário do que as outras páginas
 *  dizem. */
function EstadoDoContrato({ dias, fim: termo, inicio, acabou, anulado, renovado, sai }: {
  dias: number; fim: string; inicio?: string; acabou: boolean;
  /** Revogado antes de começar: o fim efectivo é a véspera do início, que pode
   *  ainda estar por vir, e "Terminou a" um dia que não passou não se lê. */
  anulado?: boolean;
  /** A renovação já assinada: quem lá mora continua nela até `ate` (o fim
   *  efectivo dela), e o fim do prazo deste contrato não é o dia em que sai —
   *  a não ser que a gestão tenha registado a saída na renovação (`sai`). */
  renovado?: { ate: string; sai: boolean };
  /** Com uma denúncia, uma revogação ou uma resolução registada: quem lá mora
   *  sai nesse dia, e o estado diz "Sai a", e não o fim do prazo. */
  sai?: boolean;
}) {
  if (anulado) return <span className="o-badge o-badge--danger">Não chegou a começar</span>;
  if (inicio) return <span className="o-badge o-badge--info">Começa a {data(inicio)}</span>;
  if (acabou || dias < 0) return <span className="o-badge o-badge--danger">Terminou a {data(termo)}</span>;
  if (renovado?.sai) return <span className="o-badge o-badge--warning">Sai a {data(renovado.ate)}</span>;
  if (renovado) return <span className="o-badge">Renovado até {data(renovado.ate)}</span>;
  if (sai && dias > 30) return <span className="o-badge o-badge--warning">Sai a {data(termo)}</span>;
  if (dias === 0) return <span className="o-badge o-badge--warning">Termina hoje</span>;
  if (dias <= 30) {
    return (
      <span className="o-badge o-badge--warning">
        Termina em {dias} {dias === 1 ? "dia" : "dias"}
      </span>
    );
  }
  return <span className="o-badge">Até {data(termo)}</span>;
}
