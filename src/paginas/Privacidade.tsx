import { useEffect } from "react";

/** A política de privacidade vive no site, em www.hooses.com/privacidade, desde 23 de novembro de 2026, com o desenho
 *  dele (pedido do Bruno). `/privacidade` na app manda para lá, com o que vier depois do # (`#site`, `#cookies`): é o
 *  endereço que a Google e os emails já conhecem. O texto é o do site (`site/privacidade/index.html`): é aí que se muda. */
export function Privacidade() {
  useEffect(() => { window.location.replace(`https://www.hooses.com/privacidade${window.location.hash}`); }, []);
  return null;
}
