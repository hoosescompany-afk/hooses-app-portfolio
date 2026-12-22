import { Icone } from "../lib/Icone";
import type { Reserva, Zona } from "../dados/seed";
import { quandoDaReserva } from "../dados/zonas";
import { fimDaReserva, type Quem } from "../residente/dados";

/** Uma reserva da casa, minha ou de outra pessoa.
 *
 *  Ícone à esquerda e três linhas à direita, todas alinhadas à esquerda: o
 *  espaço, quando, e quem. A pessoa é uma linha e não um bloco encostado à
 *  direita — assim não transborda em ecrã estreito. O quarto vai com ela
 *  porque, numa casa arrendada por quartos, o quarto é metade de saber quem é.
 *
 *  Sem data: quem a diz é o rótulo do troço — "Hoje", "Amanhã", "Sexta, 25 Set
 *  2026" na página das reservas, "Reservas de hoje" no Início. Repeti-la em
 *  cada cartão era escrever a mesma coisa cinco vezes debaixo do título que já
 *  a tinha dito. Se um dia houver uma lista que misture dias sem os rotular, a
 *  data volta — mas por decisão de quem lista, não por omissão.
 *
 *  **A excepção é a reserva de um dia ou mais** (um estendal por 48 horas):
 *  essa diz o começo e o fim com os dias, "12 Out, 10:00 – 14 Out, 10:00". O
 *  título do troço diz quando começa, e o fim está noutro dia que nenhum título
 *  diz — "10:00 – 10:00" era uma reserva de nada. Ver `quandoDaReserva`.
 *
 *  As minhas saem da fila com o filete de acento à esquerda e o ícone em
 *  acento cheio. A cor não vai sozinha: a linha da pessoa diz "Você".
 *
 *  Com `aoAbrir`, o cartão inteiro passa a ser o alvo e ganha o gesto das
 *  outras listas — eleva-se ao rato, cede ao toque. Sem ele fica artigo, e
 *  parado: um cartão que se mexe ao rato promete que se abre, e uma promessa
 *  dessas sem nada por trás é pior do que cartão nenhum a mexer. */
export function LinhaDeReserva({ reserva, zona, quem, agora, aoAbrir }: {
  reserva: Reserva;
  zona?: Zona;
  quem: Quem;
  agora: Date;
  aoAbrir?: () => void;
}) {
  const inicio = new Date(reserva.inicio).getTime();
  const acabou = fimDaReserva(reserva) <= agora.getTime();
  const aDecorrer = !acabou && inicio <= agora.getTime();
  const classes = ["o-card", "residente__reserva"];
  if (aoAbrir) classes.push("o-card--interactive", "residente__alvo");
  if (quem.eu) classes.push("cartao--filete", "is-minha");
  if (aDecorrer) classes.push("is-a-decorrer");
  if (acabou) classes.push("is-passada");

  const Caixa = aoAbrir ? "button" : "article";
  const Corpo = aoAbrir ? "span" : "div";

  return (
    <Caixa
      className={classes.join(" ")}
      {...(aoAbrir ? { type: "button" as const, onClick: aoAbrir } : {})}
    >
      <Corpo className="o-card__body reserva">
        <span className="residente__icone">
          <Icone nome={zona?.icone ?? "calendarCheck"} tamanho={24} />
        </span>
        <span className="reserva__corpo">
          <span className="residente__nome">{zona?.nome ?? "Espaço"}</span>
          <p className="reserva__meta o-caption">
            <span>
              <Icone nome="clock" tamanho={16} />
              {quandoDaReserva(reserva)}
            </span>
          </p>
          <p className="reserva__meta reserva__meta--quem o-caption">
            <span>
              <Icone nome="user" tamanho={16} />
              {/* O ícone diz "pessoa" a quem vê; quem ouve precisa da palavra. */}
              <span className="o-sr-only">Reservado por&nbsp;</span>
              <span className="reserva__nome">{quem.nome}</span>
            </span>
            {quem.quarto && (
              <span className="reserva__quarto">
                <Icone nome="bed" tamanho={16} />
                {quem.quarto}
              </span>
            )}
          </p>
        </span>
        {/* Irmã do bloco de texto e não filha dele: a fila do cartão está
            centrada, e é por isso que a etiqueta fica no meio da altura em vez
            de colada à primeira linha do título. */}
        {aDecorrer && <span className="o-badge o-badge--success">Atual</span>}
        {acabou && <span className="o-badge o-badge--warning">Passada</span>}
        {aoAbrir && <Icone nome="chevronRight" className="residente__seta" />}
      </Corpo>
    </Caixa>
  );
}
