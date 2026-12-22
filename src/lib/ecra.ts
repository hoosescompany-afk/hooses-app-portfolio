import { useCallback, useSyncExternalStore } from "react";

const CONSULTAS = new Map<string, MediaQueryList>();

/** Uma `MediaQueryList` por consulta, guardada. Duas razões: o objecto tem de
 *  ficar vivo enquanto alguém o ouve — uma `MediaQueryList` sem referência pode
 *  ser recolhida e levar os ouvintes com ela — e assim `subscrever` e ler dão
 *  sempre sobre o mesmo objecto. */
function lista(consulta: string) {
  let mq = CONSULTAS.get(consulta);
  if (!mq) {
    mq = window.matchMedia(consulta);
    CONSULTAS.set(consulta, mq);
  }
  return mq;
}

/** Saber se uma media query está a valer, e voltar a saber quando deixa de
 *  estar.
 *
 *  Existe porque há decisões que o CSS não consegue tomar sozinho. Esconder
 *  colunas com um `@media` é fácil; mudar a **resolução dos dados** — passar de
 *  intervalos de duas horas para intervalos de uma — ou **trocar a forma do
 *  gráfico** — colunas ao alto no desktop, pistas ao baixo no telemóvel — são
 *  escolhas de conteúdo, e o conteúdo escreve-se em JavaScript.
 *
 *  Com `useSyncExternalStore` e não com um `useEffect` que guarda estado: a
 *  subscrição é a do próprio browser e não há um primeiro render com o valor
 *  errado a corrigir-se logo a seguir. */
export function useMediaQuery(consulta: string) {
  const subscrever = useCallback((avisar: () => void) => {
    const mq = lista(consulta);
    mq.addEventListener("change", avisar);
    /* E também ao `resize`, que é cinto e suspensórios de propósito. O `change`
       de uma media query é o sinal certo e chega em quase todo o lado, mas não
       chega em todos — num painel com viewport emulado, por exemplo, muda a
       largura e o evento não vem, e o que se vê é um gráfico preso na resolução
       anterior. O `resize` vem sempre, e como o que se lê é um booleano, o React
       desiste sozinho quando não mudou nada. */
    window.addEventListener("resize", avisar);
    return () => {
      mq.removeEventListener("change", avisar);
      window.removeEventListener("resize", avisar);
    };
  }, [consulta]);

  return useSyncExternalStore(
    subscrever,
    () => lista(consulta).matches,
    /* No servidor não há ecrã. Assume-se o estreito, que é o que não parte
       nada: um gráfico com metade das colunas cabe em qualquer lado. */
    () => false,
  );
}

/** O telemóvel, e é o mesmo número que o `grafico.css` usa: uma página não pode
 *  ter dois limiares de telemóvel, um em CSS e outro em JavaScript, a
 *  discordarem trinta píxeis a meio. */
export const ECRA_ESTREITO = "(max-width: 640px)";

/** O limiar do Grupo, que é outro e tem de ser.
 *
 *  A conversa tem duas colunas — 264 píxeis de contactos mais a conversa — e
 *  abaixo dos 860 não sobra largura para a segunda ser legível. Não é o telemóvel
 *  do `ECRA_ESTREITO`: é o ponto em que **esta** página deixa de caber, e um
 *  portátil estreito também o atinge. O número está escrito duas vezes, aqui e no
 *  `casca.css`, e os dois sítios apontam um para o outro. */
export const ECRA_SEM_DUAS_COLUNAS = "(max-width: 860px)";
