import { useEffect } from "react";

/** Os termos de utilização vivem no site, em www.hooses.com/termos, desde 23 de novembro de 2026, com o desenho dele
 *  (pedido do Bruno). `/termos` na app manda para lá, com o que vier depois do # (uma secção). O texto é o do site
 *  (`site/termos/index.html`): é aí que se muda. */
export function Termos() {
  useEffect(() => { window.location.replace(`https://www.hooses.com/termos${window.location.hash}`); }, []);
  return null;
}
