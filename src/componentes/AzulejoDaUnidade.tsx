import { Icone } from "../lib/Icone";
import { useCapa } from "../lib/fotografias";
import type { TipoDeUnidade } from "../dados/seed";
import { donoDasFotografiasDaCasa } from "../gestao/casas";
import type { ParaAsFotografiasDaCasa } from "../gestao/casas";

/** De quem é o azulejo: de uma unidade, nos Quartos, ou de uma casa, nas
 *  Casas — a `LinhaDeCasa` serve. */
type Props =
  | { unidade: { id: string; tipo: TipoDeUnidade }; casa?: undefined }
  | { casa: ParaAsFotografiasDaCasa; unidade?: undefined };

/** O azulejo de um quarto — ou de uma casa inteira — nos cartões da lista, e,
 *  desde 7 de outubro de 2026, o de uma casa nos cartões das Casas.
 *
 *  É o quarto que lá está, e não quem lá mora: por decisão do Bruno a 7 de
 *  outubro de 2026, a página Quartos fala de quartos, e a pessoa tem a sua
 *  linha por baixo do nome. Com fotografias, o azulejo mostra a capa — a
 *  primeira —, recortada ao quadrado; sem elas, a cama (ou a casa, numa casa
 *  inteira), no azulejo de acento suave de todas as listas. Uma casa mostra a
 *  capa das fotografias dela — numa casa arrendada inteira, as da unidade
 *  (`donoDasFotografiasDaCasa`) — e, sem nenhuma, o prédio.
 *
 *  A imagem vai escondida do leitor de ecrã: o nome está ao lado. */
export function AzulejoDaUnidade(props: Props) {
  const capa = useCapa(props.casa ? donoDasFotografiasDaCasa(props.casa) : { unidadeId: props.unidade.id });
  const icone = props.casa ? "building" : props.unidade.tipo === "casa" ? "home" : "bed";
  return (
    <span className="residente__icone azulejo-da-unidade" aria-hidden="true">
      {capa ? <img src={capa} alt="" /> : <Icone nome={icone} tamanho={24} />}
    </span>
  );
}
