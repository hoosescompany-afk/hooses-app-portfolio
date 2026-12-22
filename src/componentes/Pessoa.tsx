import { Icone } from "../lib/Icone";

/** A cara de uma pessoa: a fotografia, quando a carregou; o ícone de pessoa,
 *  quando não.
 *
 *  Segue as regras dos outros ícones da app, e não as de um avatar à parte: o
 *  azulejo de acento suave com o traço de acento, os tamanhos da casa (48 com o
 *  ícone a 24 nas listas, 38 com 20 na barra, 30 com 16 na linha de uma
 *  tabela), e o desenho do sprite. Esteve com as iniciais num círculo, e era a
 *  única coisa da app que se desenhava com letras em vez de ícone — e numa
 *  casa com duas Martas, ou com a Mónica e o Mário, as iniciais nem sequer
 *  distinguiam. Decisão do Bruno a 6 de outubro de 2026.
 *
 *  Vai sempre escondida do leitor de ecrã: o nome está ao lado, ou no rótulo
 *  do botão onde ela vive. */
export function Pessoa({ fotografia, tamanho = 48, classe }: {
  fotografia?: string;
  tamanho?: 48 | 38 | 30;
  classe?: string;
}) {
  const icone = tamanho === 48 ? 24 : tamanho === 38 ? 20 : 16;
  return (
    <span className={`pessoa pessoa--${tamanho}${classe ? ` ${classe}` : ""}`} aria-hidden="true">
      {fotografia ? <img src={fotografia} alt="" /> : <Icone nome="user" tamanho={icone} />}
    </span>
  );
}
