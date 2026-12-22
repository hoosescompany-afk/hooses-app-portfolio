import { useMemo } from "react";
import { useGestao } from "../gestao/dados";
import { conversasDaGestao } from "../gestao/mensagens";
import type { Conversa } from "../gestao/mensagens";
import { useMensagens } from "../residente/conversa";
import { useConversasTratadas } from "./tratadas";
import { quemFalaPelaGestao, useGestora } from "../organizacao/gestora";
import { isoLocal } from "../lib/formato";

/** As conversas da caixa de entrada, como a página Mensagens, o Painel e o sino
 *  as lêem, para os três dizerem o mesmo (`gestao/mensagens.ts`). Nulo fora da
 *  gestão.
 *
 *  Contam-se só quando muda o que as faz (a vista, as mensagens, as marcas), e
 *  não a cada desenho: o sino está em todas as páginas, e a caixa escreve-se
 *  letra a letra.
 *
 *  `vozDeHoje` é o "quem fala pela gestão" de agora: o nome com que a resposta
 *  seguinte chega, e o das mensagens antigas que não guardaram o seu. Lê-se da
 *  gestora, e não da vista, que não traz o contacto. `agora` é o instante desta
 *  leitura, em "AAAA-MM-DDTHH:MM", para as esperas. */
export function useConversasDaGestao(): { conversas: Conversa[]; vozDeHoje: string; agora: string } | null {
  const gestao = useGestao();
  const mensagens = useMensagens();
  const marcas = useConversasTratadas();
  const gestora = useGestora();
  const conversas = useMemo(
    () => (gestao ? conversasDaGestao(gestao, mensagens, marcas) : null),
    [gestao, mensagens, marcas],
  );
  if (!conversas) return null;
  return { conversas, vozDeHoje: quemFalaPelaGestao(gestora), agora: isoLocal(new Date()) };
}
