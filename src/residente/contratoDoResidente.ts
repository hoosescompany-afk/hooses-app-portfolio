import type { Contrato } from "../dados/seed";
import { chegouAVigorar, contratoActualDe, eTitular, vigoraEm } from "../dados/seed";
import { isoEmLisboa, isoLocal } from "../lib/formato";

/** O contrato pelo qual uma pessoa vê a app do residente, e por isso a casa de
 *  que ela lê o grupo, as conversas com a gestão e os vizinhos.
 *
 *  É o de `contratoActualDe`, menos num caso: quem já entregou as chaves dessa
 *  casa e mora noutra, com o contrato antigo ainda a correr até ao dia de efeito,
 *  vê a casa onde mora (o contrato noutra casa, em vigor e sem as chaves
 *  entregues). Na mesma casa, quem muda de quarto fica com o de sempre.
 *
 *  Num sítio só porque o lêem dois lados: o residente, para saber que casa
 *  mostrar, e a caixa de entrada da gestão, para dizer em que casa a pessoa lê
 *  (`moraNoutraCasa`). Com duas regras, a ficha mandava responder numa casa que
 *  o residente já não via.
 *
 *  `casaDe` diz a casa de cada contrato. As chaves contam-se no dia de Lisboa,
 *  como a base as guarda; o contrato em vigor, no dia do aparelho, como o resto
 *  da app. **Não depende da ordem em que os contratos chegam**: o residente
 *  recebe-os pela ordem da base e a gestão pela das listas, e com dois contratos
 *  em vigor em casas diferentes cada lado escolhia o seu primeiro. Lêem-se pelo
 *  início, do mais antigo para o mais novo, e pelo id quando empatam. */
export function contratoDoResidente<C extends Contrato>(
  inquilinoId: string,
  contratos: C[],
  casaDe: (c: C) => string | undefined,
  agora = new Date(),
): C | undefined {
  const hoje = isoLocal(agora).slice(0, 10);
  const hojeEmLisboa = isoEmLisboa(agora).slice(0, 10);
  const pelaOrdem = [...contratos].sort((a, b) => a.inicio.localeCompare(b.inicio) || a.id.localeCompare(b.id));
  const entregouAs = (x: C) => Boolean(x.saida?.chavesEm && x.saida.chavesEm <= hojeEmLisboa);
  const habitual = contratoActualDe(inquilinoId, pelaOrdem, agora) as C | undefined;
  if (!habitual || !entregouAs(habitual)) return habitual;
  return pelaOrdem.find((x) => eTitular(x, inquilinoId) && chegouAVigorar(x) && vigoraEm(x, hoje) && !entregouAs(x)
    && casaDe(x) !== casaDe(habitual)) ?? habitual;
}
