import { useMemo } from "react";
import type { Reserva, Zona } from "../dados/seed";
import { apagarReserva, gravarReserva } from "../reservas/loja";

/** Marcar e desmarcar uma reserva.
 *
 *  Desde a fase 4 da passagem ao servidor, as reservas vivem na base (a loja de
 *  `reservas/loja.ts`), e marcar e desmarcar passam por funções dela, que repetem
 *  as regras de `dados/zonas.ts` com as mesmas palavras: o que o residente marca
 *  fica guardado, e os vizinhos vêem-no. Marcam-se de dois sítios — do Início e
 *  da página das reservas — e o que se marca num vê-se no outro, porque os dois
 *  lêem a mesma loja.
 *
 *  O número de uma reserva leva o espaço, o dia, a hora e o instante em que se
 *  marcou (`FolhaDeReserva`): a mesma hora marcada outra vez, depois de
 *  desmarcada ou cancelada por um fecho, é outra reserva. Nunca rejeitam: uma
 *  recusa vem com a razão, por palavras. */
export const marcar = (reserva: Reserva) => gravarReserva(reserva);

export const desmarcar = (id: string) => apagarReserva(id);

/** As reservas de uma casa como quem a vê agora as tem: as que vêm do
 *  residente (`reservasDaCasa`, já sem as que um fecho cancelou), nos espaços
 *  dela. Uma lista só para as duas páginas que marcam, e para tudo o que elas
 *  fazem com ela — mostrar, ocupar horas, contar o limite do quarto. */
export function useReservasDaVisita(daCasa: readonly Reserva[], zonas: readonly Pick<Zona, "id">[]) {
  return useMemo(() => {
    const ids = new Set(zonas.map((z) => z.id));
    return daCasa.filter((x) => ids.has(x.zonaId));
  }, [daCasa, zonas]);
}
