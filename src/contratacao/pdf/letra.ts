/** A Exo do PDF: os ficheiros que o Vite serve, e só no pedaço que carrega à
 *  parte (este módulo só se importa dentro de `pdfDoContrato`).
 *
 *  São os **estáticos** de `fonts/static/`, que o Bruno pôs na raiz do
 *  projecto a 7 de outubro de 2026 com a licença (`fonts/OFL.txt`), lidos de
 *  onde estão e não copiados. Os variáveis da raiz da pasta não servem: as
 *  bibliotecas de PDF ficam com a instância por omissão, e não com o peso
 *  pedido. No ecrã a Exo vem do Google Fonts; no PDF tem de ir dentro do
 *  ficheiro, e a biblioteca embute só os glifos que o documento usa.
 *
 *  Só os seis que o documento pode pedir. A biblioteca só vai buscar o ficheiro
 *  de um peso quando o texto o usa, e os outros ficam por descarregar. */
import regular from "../../../fonts/static/Exo-Regular.ttf?url";
import medio from "../../../fonts/static/Exo-Medium.ttf?url";
import seminegrito from "../../../fonts/static/Exo-SemiBold.ttf?url";
import negrito from "../../../fonts/static/Exo-Bold.ttf?url";
import italico from "../../../fonts/static/Exo-Italic.ttf?url";
import seminegritoItalico from "../../../fonts/static/Exo-SemiBoldItalic.ttf?url";
import type { LetraDoPdf } from "./motor";

export const LETRA: LetraDoPdf = { regular, medio, seminegrito, negrito, italico, seminegritoItalico };
