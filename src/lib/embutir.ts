/** Vídeos que vivem no YouTube ou no Vimeo e se veem aqui dentro.
 *
 *  A gestão não filma tudo. Metade das explicações de uma casa já estão feitas
 *  e bem feitas — o fabricante, um canal de bricolage, o vídeo que o senhorio
 *  gravou e pôs no YouTube para não andar a mandar ficheiros de 200 MB por
 *  correio. Obrigar a carregar o ficheiro para cá era pedir trabalho e ocupar
 *  espaço para ter pior.
 *
 *  Quem publica cola o endereço como o copiou, e é aqui que se traduz. Todas as
 *  formas que o botão de partilha de cada sítio produz estão contempladas,
 *  porque é dessas que as pessoas dispõem: o `watch?v=`, o `youtu.be`, o
 *  `shorts`, o `player.vimeo.com`.
 *
 *  Duas escolhas de privacidade, e são de propósito. O YouTube vai por
 *  `youtube-nocookie.com`, que não escreve cookies de seguimento enquanto
 *  ninguém carregar em reproduzir; o Vimeo leva `dnt=1`, que é o equivalente
 *  de lá. Nenhuma das duas impede o pedido ao servidor deles quando a folha
 *  abre — impedir isso obrigava a uma imagem falsa com um botão por cima, e
 *  isso rouba os controlos, as legendas e a velocidade a quem precisa deles.
 *  A lista não carrega nada: só quem abre a folha é que contacta o YouTube. */
export type Plataforma = "YouTube" | "Vimeo";

export type Embutido = {
  plataforma: Plataforma;
  /** O que vai no `src` da `iframe`. */
  paraEmbutir: string;
  /** O endereço público, para quem preferir ver onde aquilo vive — e é o que
   *  se manda a alguém, porque abre a toda a gente, com app ou sem ela. */
  paraAPagina: string;
};

export function lerEmbutido(endereco: string | undefined): Embutido | null {
  if (!endereco) return null;

  let u: URL;
  try {
    u = new URL(endereco);
  } catch {
    return null;
  }

  const anfitriao = u.hostname.replace(/^www\./, "");

  /* --- YouTube ---------------------------------------------------------- */
  if (anfitriao === "youtu.be") {
    return doYouTube(u.pathname.slice(1));
  }
  if (anfitriao === "youtube.com" || anfitriao === "m.youtube.com"
    || anfitriao === "youtube-nocookie.com") {
    const doParametro = u.searchParams.get("v");
    if (doParametro) return doYouTube(doParametro);
    /* /shorts/ID, /embed/ID, /live/ID — todos com o id no fim. */
    const partes = u.pathname.split("/").filter(Boolean);
    if (partes.length >= 2 && ["shorts", "embed", "live", "v"].includes(partes[0])) {
      return doYouTube(partes[1]);
    }
    return null;
  }

  /* --- Vimeo ------------------------------------------------------------ */
  if (anfitriao === "vimeo.com" || anfitriao === "player.vimeo.com") {
    /* O id é o último troço só de dígitos. Apanha vimeo.com/123456789,
       vimeo.com/channels/staffpicks/123456789 e player.vimeo.com/video/123. */
    const id = u.pathname.split("/").filter((p) => /^\d+$/.test(p)).pop();
    if (!id) return null;
    /* Os vídeos privados do Vimeo levam uma chave, e sem ela a `iframe` mostra
       "vídeo privado" a quem tem todo o direito de o ver: a seguir ao id, no
       endereço da página (vimeo.com/123/abc), ou no `h` do leitor
       (player.vimeo.com/video/123?h=abc). */
    const ultimo = u.pathname.split("/").filter(Boolean).pop();
    const chave = ultimo && ultimo !== id ? ultimo : u.searchParams.get("h");
    const comChave = chave ? `&h=${encodeURIComponent(chave)}` : "";
    return {
      plataforma: "Vimeo",
      paraEmbutir: `https://player.vimeo.com/video/${id}?dnt=1${comChave}`,
      paraAPagina: chave ? `https://vimeo.com/${id}/${encodeURIComponent(chave)}` : `https://vimeo.com/${id}`,
    };
  }

  return null;
}

function doYouTube(id: string): Embutido | null {
  /* Um id do YouTube tem 11 caracteres do alfabeto de URL. A verificação é
     para não montar uma `iframe` a partir de um endereço mal colado. */
  if (!/^[\w-]{11}$/.test(id)) return null;
  return {
    plataforma: "YouTube",
    /* `rel=0` deixou de desligar as sugestões do fim — hoje só as limita ao
       mesmo canal — mas continua a ser o melhor que há, e é melhor do que a
       grelha de vídeos alheios que aparece sem ele. */
    paraEmbutir: `https://www.youtube-nocookie.com/embed/${id}?rel=0`,
    paraAPagina: `https://www.youtube.com/watch?v=${id}`,
  };
}
