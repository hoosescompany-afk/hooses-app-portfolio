import type { ReactNode } from "react";
import { Icone } from "../lib/Icone";

/** Uma nota: a frase pequena que explica, avisa ou dá a proveniência do que
 *  está por cima dela.
 *
 *  Existe porque havia seis maneiras de escrever a mesma coisa — `conta__nota`,
 *  `documentos__aviso`, `consumos__regra`, `ficha__aviso`, `levantar__aviso`,
 *  `marcar__nota` — com tamanhos, espaçamentos e ícones diferentes, e metade
 *  delas sem ícone nenhum. Uma nota sem o símbolo à frente não se lê como nota:
 *  lê-se como uma frase que sobrou.
 *
 *  **É o único texto da app que fica nos 12 px.** Tudo o resto dentro de um
 *  cartão ou de um pop-up segue a norma dos 14 no desktop e 13 no telemóvel.
 *  A nota é a excepção porque é a única coisa que é mesmo secundária: quem lê o
 *  ecrã sem a ler não perde nada de essencial, e quem precisa dela vai lá.
 *
 *  **O ícone não se escolhe.** Sai do tom e mais nada: o `i` circunscrito em
 *  todas as notas de informação, sem excepção, e o triângulo nas de aviso e de
 *  alerta. Chegou a haver aqui uma prop para trocar, e o resultado foi o
 *  previsível — relógios, megafones, olhos fechados e vistos espalhados por
 *  ecrãs que diziam todos a mesma coisa. Um símbolo que muda de página para
 *  página deixa de ser símbolo e passa a ser decoração. */
export type TomDaNota = "neutro" | "aviso" | "alerta";

export function Nota({ children, tom = "neutro", comoSpan = false }: {
  children: ReactNode;
  /** `aviso` para o que merece atenção, `alerta` para o que não tem volta.
   *  A cor nunca vai sozinha — o texto diz sempre o que se passa.
   *  Não há prop de ícone, e é de propósito: é o que torna a regra estanque. */
  tom?: TomDaNota;
  /** Quando a nota tem de viver dentro de um parágrafo ou de um rodapé, onde
   *  um `<p>` não é HTML válido. */
  comoSpan?: boolean;
}) {
  const Caixa = comoSpan ? "span" : "p";
  return (
    <Caixa className={tom === "neutro" ? "nota" : `nota nota--${tom}`}>
      <Icone nome={tom === "neutro" ? "info" : "alertTriangle"} tamanho={16} />
      <span className="nota__texto">{children}</span>
    </Caixa>
  );
}
