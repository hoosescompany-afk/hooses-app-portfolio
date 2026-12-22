import type { RefObject } from "react";
import { Icone } from "../lib/Icone";

/** O campo de pesquisa das listas da gestão, o mesmo em todas, por decisão do
 *  Bruno a 6 de outubro de 2026.
 *
 *  Diz só "Pesquisar". Esteve "Pesquisar quarto ou inquilino", que no
 *  telemóvel partilhava a linha com os Filtros e tinha de encolher para
 *  "Quarto ou inquilino" ou cair para "Pesquisar" conforme a largura — três
 *  textos para o mesmo campo, a mudarem com um filtro escolhido. Uma palavra
 *  cabe sempre, e a lupa ao lado diz o resto.
 *
 *  Quem ouve tem a frase inteira no rótulo (`rotulo`), que diz o que cada lista
 *  procura — "Pesquisar quarto ou casa" nos Quartos, "Pesquisar
 *  casa, morada, localidade ou proprietário" nas Casas — e começa sempre pela
 *  palavra que se vê: quem dita ao leitor de ecrã o que lê no ecrã continua a
 *  acertar no campo. Era "Pesquisar quarto ou inquilino" em todas, e na
 *  Manutenção ou nas Despesas dizia o que lá não se procura.
 *
 *  A página guarda a referência do campo (`campo`), porque é para ele que o
 *  "Limpar filtros" devolve o foco a quem anda de teclado. */
export function CampoDePesquisa({ campo, rotulo, valor, aoMudar }: {
  campo: RefObject<HTMLInputElement | null>;
  /** O que esta lista procura, para quem ouve: começa por "Pesquisar". */
  rotulo: string;
  valor: string;
  aoMudar: (texto: string) => void;
}) {
  return (
    <div className="o-input-group o-input-group--lead o-filterbar__search">
      <span className="o-input-group__lead">
        <Icone nome="search" tamanho={16} />
      </span>
      <input
        ref={campo}
        className="o-input"
        type="search"
        placeholder="Pesquisar"
        aria-label={rotulo}
        enterKeyHint="search"
        autoComplete="off"
        value={valor}
        onChange={(evento) => aoMudar(evento.target.value)}
      />
    </div>
  );
}
