import type { Evento } from "./comunidade";

/** Leitura da agenda do Viral Agenda.
 *
 *  ONDE ISTO PODE CORRER: num servidor, não no browser. O viralagenda.com não
 *  manda cabeçalhos de CORS, por isso um `fetch` a partir da app é bloqueado
 *  pelo navegador. Quando o Supabase entrar, isto vive numa função agendada
 *  que corre uma vez por dia e escreve na tabela de eventos. As imagens, essas,
 *  podem ser mostradas diretamente do CDN deles: o CORS trava a leitura do
 *  HTML, não a apresentação de uma imagem.
 *
 *  O QUE A FONTE DÁ, verificado a 22 de setembro de 2026:
 *   · a agenda é por CONCELHO, debaixo do distrito: /pt/setubal/barreiro, que a
 *     22 de setembro dava 29 eventos. /pt/barreiro sozinho dá 404, e há ainda
 *     sub-páginas por categoria, como /pt/setubal/barreiro/concerts;
 *   · a lista vem no HTML do servidor, sem precisar de JavaScript;
 *   · cada evento é um <li class="viral-event"> com data-id, data-url e
 *     data-date-start em ISO com fuso;
 *   · o cartaz não está na lista, só na página do evento, em og:image;
 *   · a página do evento traz ainda JSON-LD com o local e o concelho;
 *   · o robots.txt deles permite /*\/events/* a qualquer agente.
 */

export const URL_BASE = "https://www.viralagenda.com";

/** "Setúbal" → "setubal". A fonte usa minúsculas e sem acentos no caminho. */
const paraUrl = (nome: string) =>
  nome.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, "-");

/** Um evento ainda por completar: falta-lhe o cartaz e o local certo. */
type EventoEmBruto = {
  id: string;
  caminho: string;
  titulo: string;
  quando: string;
};

/** Lê a lista de uma página de concelho. Recebe o HTML já obtido, para não fixar aqui a
 *  maneira de o ir buscar: no servidor é um fetch, num teste é um ficheiro. */
export function lerListaDoConcelho(html: string): EventoEmBruto[] {
  const documento = new DOMParser().parseFromString(html, "text/html");
  return [...documento.querySelectorAll("li.viral-event[data-id]")]
    .map((item) => ({
      id: item.getAttribute("data-id") ?? "",
      caminho: item.getAttribute("data-url") ?? "",
      quando: item.getAttribute("data-date-start") ?? "",
      titulo: item.querySelector("a.viral-linked[title]")?.getAttribute("title") ?? "",
    }))
    .filter((e) => e.id && e.caminho && e.quando && e.titulo);
}

/** Completa um evento com o que só existe na página dele. */
export function lerPaginaDoEvento(
  html: string,
  bruto: EventoEmBruto,
  concelho: string,
): Evento | null {
  const documento = new DOMParser().parseFromString(html, "text/html");
  const imagem = documento
    .querySelector('meta[property="og:image"]')
    ?.getAttribute("content") ?? undefined;

  let dados: Record<string, unknown> | null = null;
  try {
    const cru = documento.querySelector('script[type="application/ld+json"]')?.textContent;
    dados = cru ? JSON.parse(cru) : null;
  } catch {
    /* Sem JSON-LD dá-se pelo que há: a lista já traz título e data. */
  }

  const local = dados as { location?: { name?: string; address?: { addressLocality?: string } } } | null;
  const descricao = String((dados as { description?: string } | null)?.description ?? "")
    .replace(/\s+/g, " ")
    .trim();

  return {
    id: bruto.id,
    concelho,
    localidade: local?.location?.address?.addressLocality ?? concelho,
    titulo: bruto.titulo,
    descricao: descricao.slice(0, 160),
    quando: bruto.quando,
    local: local?.location?.name ?? "",
    imagem,
    fonte: URL_BASE + bruto.caminho,
  };
}

/** O trajeto completo, para quando houver servidor onde o correr.
 *  `obterHtml` é injetado de propósito: aqui não se decide como se faz rede. */
export async function colherConcelho(
  distrito: string,
  concelho: string,
  obterHtml: (url: string) => Promise<string>,
): Promise<Evento[]> {
  const url = `${URL_BASE}/pt/${paraUrl(distrito)}/${paraUrl(concelho)}`;
  const lista = lerListaDoConcelho(await obterHtml(url));

  const eventos: Evento[] = [];
  for (const bruto of lista) {
    /* Um pedido por evento. É pesado para um browser e irrelevante para um
       trabalho noturno, que é onde isto vai correr. */
    const completo = lerPaginaDoEvento(await obterHtml(URL_BASE + bruto.caminho), bruto, concelho);
    if (completo) eventos.push(completo);
  }
  return eventos.sort((a, b) => a.quando.localeCompare(b.quando));
}
