import type { Instrucao, Zona } from "../dados/seed";
import { lerEmbutido } from "../lib/embutir";
import { duracao } from "../lib/formato";
import { tipoDoFicheiro } from "../lib/tiposDeFicheiro";
import { diaCurto } from "./quartos";

/** As instruções de uma casa vistas pela gestão (caderno `2026-10-21-a-vida-da-casa.md`,
 *  decisões 17 a 19): o que se confere ao escrever, com as frases da base
 *  (`privado.gravar_instrucao`), e as palavras da lista e das frases do que se fez.
 *  Funções puras; a escrita e os ficheiros vivem na loja (`instrucoes/loja.ts`). */

export const MAXIMO_DO_TITULO = 200;
export const MAXIMO_DA_DESCRICAO = 2000;
export const MAXIMO_DA_LIGACAO = 2000;
export const MAXIMO_DA_FONTE = 120;
/** Os da base e o do contentor `instrucoes` (52 428 800 bytes). */
export const MAXIMO_DO_VIDEO = 50 * 1024 * 1024;
export const MAXIMO_DO_PDF = 20 * 1024 * 1024;
/** O máximo da duração de um vídeo do YouTube ou do Vimeo, em minutos (a base
 *  aceita até 86 400 segundos). */
export const MAXIMO_DE_MINUTOS = 1440;

/** O que uma instrução leva, pela ordem da folha. */
export const TIPOS_DA_INSTRUCAO: readonly { id: Instrucao["tipo"]; nome: string }[] = [
  { id: "video", nome: "Vídeo" },
  { id: "embutido", nome: "YouTube ou Vimeo" },
  { id: "ligacao", nome: "Ligação" },
  { id: "documento", nome: "PDF" },
];

/** Os vídeos que tocam em todos os browsers, e o PDF: os mesmos da base
 *  (`privado.tipos_de_ficheiro`, "instrucao-video" e "instrucao-documento") e do
 *  contentor. O `.mov` do iPhone (HEVC) não toca em vários browsers, e recusa-se
 *  com a frase de o converter ou de o pôr no YouTube. */
export const VIDEOS_DAS_INSTRUCOES = ["video/mp4", "video/webm"] as const;
export const ACEITA_VIDEOS = VIDEOS_DAS_INSTRUCOES.join(",");
export const ACEITA_PDF = "application/pdf";

/** Um sítio onde uma instrução se usa. */
export type LocalDaInstrucao = { id: string; nome: string };

/** Os sítios de uma instrução, pela ordem da casa: os quartos (numa casa por
 *  quartos), os espaços e equipamentos comuns, e a casa em geral. Os mesmos ids
 *  dos sítios do residente (`locaisDaCasa`, em `residente/ocorrencias.ts`), sem a
 *  gestão, que não é um sítio onde se faça alguma coisa. */
export function locaisDaInstrucao(
  regime: "quartos" | "inteira",
  espacos: readonly Pick<Zona, "id" | "nome">[],
): LocalDaInstrucao[] {
  return [
    ...(regime === "quartos" ? [{ id: "quarto", nome: "Os quartos" }] : []),
    ...espacos.map((z) => ({ id: z.id, nome: z.nome })),
    { id: "casa", nome: "A casa em geral" },
  ];
}

/** O nome de um sítio. Um que já não existe (outro separador apagou o espaço)
 *  lê-se como a casa em geral, que é para onde a base o passa. */
export const nomeDoLocal = (onde: string, locais: readonly LocalDaInstrucao[]) =>
  locais.find((l) => l.id === onde)?.nome ?? "A casa em geral";

/** O ficheiro escolhido na folha: um novo, com as medidas que o browser lhe leu
 *  (num vídeo), ou o que a instrução já tinha. */
export type FicheiroEscolhido =
  | { novo: File; largura?: number; altura?: number; segundos?: number }
  | { mantido: NonNullable<Instrucao["ficheiro"]> };

/** O que está nos campos da folha, como se escreveu. A duração escreve-se em
 *  minutos; `aoAlto` é o vídeo do YouTube ou do Vimeo filmado ao alto (um
 *  Short). */
export type EscritoDaInstrucao = {
  tipo: Instrucao["tipo"];
  titulo: string;
  descricao: string;
  onde: string;
  ligacao: string;
  fonte: string;
  minutos: string;
  aoAlto: boolean;
  ficheiro: FicheiroEscolhido | null;
};
export type CampoDaInstrucao = "tipo" | "titulo" | "descricao" | "onde" | "ligacao" | "fonte" | "minutos" | "ficheiro";

const minutosDe = (segundos: number | undefined) =>
  segundos ? String(Math.max(1, Math.round(segundos / 60))) : "";

/** Um vídeo do YouTube ou do Vimeo ao alto: o que a instrução guardou, ou um
 *  endereço de um Short. */
const eShort = (ligacao: string) => /\/shorts\//i.test(ligacao);

export const escritoDaInstrucao = (i: Instrucao | null): EscritoDaInstrucao => ({
  tipo: i?.tipo ?? "video",
  titulo: i?.titulo ?? "",
  descricao: i?.descricao ?? "",
  onde: i?.onde ?? "casa",
  ligacao: i?.ligacao ?? "",
  /* O nome do sítio que a base tirou do endereço não se escreve no campo: fica
     no lugar dele a sugestão, e trocar a ligação dá o sítio da nova. */
  fonte: i?.tipo === "ligacao" && i.fonte && i.fonte !== sitioDaLigacao(i.ligacao ?? "") ? i.fonte : "",
  minutos: i?.tipo === "embutido" ? minutosDe(i.segundos) : "",
  aoAlto: i?.tipo === "embutido" ? (i.proporcao !== undefined ? i.proporcao < 1 : eShort(i.ligacao ?? "")) : false,
  ficheiro: (i?.tipo === "video" || i?.tipo === "documento") && i.ficheiro ? { mantido: i.ficheiro } : null,
});

/** O nome do sítio de uma ligação, tirado do endereço, como a base o escreve
 *  quando fica por escrever ("cm-barreiro.pt"): do texto como se colou, e não
 *  do `URL`, que passa um sítio com acentos a "xn--…" ("açores.pt" ficaria
 *  diferente do que a base guarda, e o nome tirado do endereço ficava preso no
 *  campo). */
export function sitioDaLigacao(ligacao: string): string {
  const anfitriao = /^https:\/\/([^/?#:]+)/i.exec(ligacao.trim())?.[1];
  return anfitriao ? anfitriao.toLowerCase().replace(/^www\./, "") : "";
}

/** Uma ligação que a base aceita: https, sem espaços, sem nome de utilizador nem
 *  barra invertida antes do sítio, e com um sítio que tenha um ponto. */
const LIGACAO = /^https:\/\/[^/?#@\\\s]+([/?#]\S*)?$/i;
const ligacaoValida = (ligacao: string) =>
  LIGACAO.test(ligacao) && !/[\p{Cc}]/u.test(ligacao)
  && /^[^.]+(\.[^.]+)+$/.test((/^https:\/\/([^/?#:]+)/i.exec(ligacao)?.[1] ?? "").toLowerCase());

/** O que impede um ficheiro de seguir, antes de subir, com as frases da base. */
export function problemaDoFicheiro(ficheiro: File, tipo: "video" | "documento"): string | null {
  const nome = ficheiro.name || "escolhido";
  const doTipo = tipoDoFicheiro(ficheiro);
  if (tipo === "video") {
    if (!(VIDEOS_DAS_INSTRUCOES as readonly string[]).includes(doTipo)) {
      return `O vídeo ${nome} não toca em todos os telemóveis: grave-o ou converta-o em MP4, ou ponha-o no YouTube ou no Vimeo e cole aqui a ligação.`;
    }
  } else if (doTipo !== "application/pdf") {
    return `O ficheiro ${nome} não é um PDF.`;
  }
  if (ficheiro.size === 0) return `O ficheiro ${nome} está vazio.`;
  if (tipo === "video" && ficheiro.size > MAXIMO_DO_VIDEO) {
    return `O vídeo ${nome} passa dos 50 MB: corte-o, ou ponha-o no YouTube ou no Vimeo e cole aqui a ligação.`;
  }
  if (tipo === "documento" && ficheiro.size > MAXIMO_DO_PDF) return `O PDF ${nome} passa dos 20 MB.`;
  return null;
}

/** Se o ficheiro escolhido é do tipo da instrução: um vídeo que se mantém numa
 *  instrução passada a PDF não serve. */
function ficheiroDoTipo(f: FicheiroEscolhido, tipo: "video" | "documento"): boolean {
  if ("novo" in f) return true;
  const nome = f.mantido.nome.toLowerCase();
  return tipo === "documento" ? nome.endsWith(".pdf") : !nome.endsWith(".pdf");
}

/** O que impede de guardar, campo a campo, com as palavras da base. */
export function errosDaInstrucao(
  e: EscritoDaInstrucao,
  locais: readonly LocalDaInstrucao[],
): Partial<Record<CampoDaInstrucao, string>> {
  const erros: Partial<Record<CampoDaInstrucao, string>> = {};
  const titulo = e.titulo.trim();
  if (!titulo) erros.titulo = "A instrução precisa de um título.";
  else if ([...titulo].length > MAXIMO_DO_TITULO) erros.titulo = "O título passa dos 200 caracteres.";
  if ([...e.descricao.trim()].length > MAXIMO_DA_DESCRICAO) erros.descricao = "A descrição passa dos 2 000 caracteres.";
  if (!locais.some((l) => l.id === e.onde)) erros.onde = "Este espaço já não é desta casa. Escolha outra vez onde se usa.";

  if (e.tipo === "ligacao" || e.tipo === "embutido") {
    const ligacao = e.ligacao.trim();
    if (!ligacao) erros.ligacao = "Cole a ligação.";
    else if ([...ligacao].length > MAXIMO_DA_LIGACAO) erros.ligacao = "A ligação passa dos 2 000 caracteres.";
    else if (!ligacaoValida(ligacao)) erros.ligacao = "A ligação tem de começar por https:// e não pode ter espaços.";
    else if (e.tipo === "embutido" && (!lerEmbutido(ligacao) || !videoComoABase(ligacao))) {
      erros.ligacao = "Esta ligação não é de um vídeo do YouTube ou do Vimeo. Cole a ligação do vídeo, ou escolha \"Ligação\".";
    }
  }
  if (e.tipo === "ligacao" && [...e.fonte.trim()].length > MAXIMO_DA_FONTE) {
    erros.fonte = "O nome do sítio passa dos 120 caracteres.";
  }
  if (e.tipo === "embutido" && e.minutos.trim()) {
    const m = Number(e.minutos.trim());
    if (!/^\d{1,4}$/.test(e.minutos.trim()) || m < 1 || m > MAXIMO_DE_MINUTOS) erros.minutos = "A duração do vídeo não se lê.";
  }
  if (e.tipo === "video" || e.tipo === "documento") {
    if (!e.ficheiro || !ficheiroDoTipo(e.ficheiro, e.tipo)) {
      erros.ficheiro = e.tipo === "video" ? "Escolha o vídeo da instrução." : "Escolha o PDF da instrução.";
    } else if ("novo" in e.ficheiro) {
      const problema = problemaDoFicheiro(e.ficheiro.novo, e.tipo);
      if (problema) erros.ficheiro = problema;
    }
  }
  return erros;
}

/** Se a base aceita a ligação de um vídeo do YouTube ou do Vimeo
 *  (`privado.gravar_instrucao`), lida do texto como ela a lê: sem descodificar os
 *  escapes "%" nem arrumar o caminho, que o `URL` da app faz. Uma ligação que a
 *  app sabe mostrar e a base recusa ("watch?%76=…", "/shorts/./…") diz-se aqui, no
 *  campo, e não só ao guardar. */
function videoComoABase(ligacao: string): boolean {
  const anfitriao = sitioDaLigacao(ligacao);
  const resto = /^https:\/\/[^/?#]+(.*)$/i.exec(ligacao)?.[1] ?? "";
  if (anfitriao === "youtu.be") return /^\/[A-Za-z0-9_-]{11}([?#].*)?$/.test(resto);
  if (["youtube.com", "m.youtube.com", "youtube-nocookie.com"].includes(anfitriao)) {
    const parametros = /^[^?#]*\?([^#]*)/.exec(resto)?.[1] ?? "";
    const v = /&v(=[^&]*)?&/.exec(`&${parametros}&`)?.[1]?.slice(1) ?? "";
    return v ? /^[A-Za-z0-9_-]{11}$/.test(v) : /^\/(shorts|embed|live|v)\/[A-Za-z0-9_-]{11}([/?#].*)?$/.test(resto);
  }
  if (anfitriao === "vimeo.com" || anfitriao === "player.vimeo.com") {
    return /^\/([^?#]*\/)?[0-9]+(\/[^?#]*)?([?#].*)?$/.test(resto);
  }
  return false;
}

export const temErros = (erros: Partial<Record<CampoDaInstrucao, string>>) => Object.values(erros).some(Boolean);

/** Os segundos e a proporção que se gravam. A duração e a forma que a instrução
 *  já tinha ficam quando não se mexeu nelas: um vídeo de 3 min 46 s escreve-se "4"
 *  no campo, e gravar sem lhe tocar não o passa a 4 minutos certos. */
export function duracaoEForma(e: EscritoDaInstrucao, antes: Instrucao | null): { segundos?: number; proporcao?: number } {
  if (e.tipo === "video") {
    if (e.ficheiro && "novo" in e.ficheiro) return e.ficheiro.segundos ? { segundos: e.ficheiro.segundos } : {};
    return antes?.tipo === "video" && antes.segundos ? { segundos: antes.segundos } : {};
  }
  if (e.tipo !== "embutido") return {};
  const doEmbutido = antes?.tipo === "embutido" ? antes : null;
  const minutos = e.minutos.trim();
  const segundos = !minutos
    ? undefined
    : doEmbutido?.segundos && minutos === minutosDe(doEmbutido.segundos)
      ? doEmbutido.segundos
      : Number(minutos) * 60;
  const proporcao = e.aoAlto
    ? (doEmbutido?.proporcao !== undefined && doEmbutido.proporcao < 1 ? doEmbutido.proporcao : 9 / 16)
    : (doEmbutido?.proporcao !== undefined && doEmbutido.proporcao >= 1 ? doEmbutido.proporcao : undefined);
  return { ...(segundos ? { segundos } : {}), ...(proporcao !== undefined ? { proporcao } : {}) };
}

/** O que a instrução leva, por extenso, para a lista da gestão. */
export function oQueLeva(i: Instrucao): string {
  switch (i.tipo) {
    case "video":
      return i.segundos ? `Vídeo de ${duracao(Math.max(1, Math.round(i.segundos / 60)))}` : "Vídeo";
    case "embutido":
      return i.segundos
        ? `Vídeo de ${duracao(Math.max(1, Math.round(i.segundos / 60)))} no ${i.fonte ?? "YouTube"}`
        : `Vídeo no ${i.fonte ?? "YouTube"}`;
    case "ligacao":
      return i.fonte ? `Ligação para ${i.fonte}` : "Ligação";
    case "documento":
      return "PDF";
  }
}

/** A legenda de uma instrução na lista da ficha da casa: "Vídeo de 2 minutos ·
 *  A lavandaria · publicada a 12 Jun". */
export function legendaDaInstrucao(i: Instrucao, locais: readonly LocalDaInstrucao[], hoje: string): string {
  return [oQueLeva(i), nomeDoLocal(i.onde, locais), `publicada a ${diaCurto(i.publicada, hoje)}`].join(" · ");
}

/** As instruções de uma casa como a ficha as mostra: da mais recente para trás. */
export const instrucoesDaCasa = (instrucoes: readonly Instrucao[], casaId: string) =>
  instrucoes
    .filter((i) => i.casaId === casaId)
    .sort((a, b) => b.publicada.localeCompare(a.publicada) || a.titulo.localeCompare(b.titulo, "pt"));

/** Quantas instruções se usam num sítio: um espaço apagado, ou os quartos de uma
 *  casa que passa a inteira, passam-nas para a casa em geral (decisão 18). */
export const instrucoesNoSitio = (instrucoes: readonly Instrucao[], casaId: string, onde: string) =>
  instrucoes.filter((i) => i.casaId === casaId && i.onde === onde).length;

/** A frase das folhas da casa que diz quantas instruções passam para a casa em
 *  geral: "As 3 instruções deste espaço passam para a casa em geral." Vazia sem
 *  nenhuma. `passaram` quando já aconteceu. */
export function fraseDasInstrucoesQuePassam(n: number, de: string, passaram = false): string {
  if (n === 0) return "";
  return n === 1
    ? `A instrução ${de} ${passaram ? "passou" : "passa"} para a casa em geral.`
    : `As ${n} instruções ${de} ${passaram ? "passaram" : "passam"} para a casa em geral.`;
}

/** A frase viva por cima da lista, depois de guardar. */
export function fraseDaInstrucaoGuardada(antes: Instrucao | null, escrito: EscritoDaInstrucao): string {
  const titulo = escrito.titulo.trim();
  return antes
    ? `A instrução "${titulo}" ficou mudada. Quem mora na casa vê a versão nova.`
    : `A instrução "${titulo}" está publicada para quem mora na casa.`;
}

export const fraseDaInstrucaoApagada = (i: Instrucao) =>
  `A instrução "${i.titulo}" foi apagada e deixou de aparecer a quem mora na casa.`;

/** O que se diz na secção quando a gravação, ou o apagar, acaba com a folha já
 *  fechada e não correu bem: sem afirmar o que não se sabe (a rede caiu, e a
 *  base pode ter gravado) e sem mandar fechar a folha que já está fechada. */
export function fraseDepoisDeFechada(titulo: string, apagar: boolean, r: { razao: string; incerto?: true }): string {
  if (r.incerto) {
    return apagar
      ? `Não foi possível confirmar se a instrução "${titulo}" se apagou. Veja a lista antes de a apagar outra vez.`
      : `Não foi possível confirmar se a instrução "${titulo}" ficou guardada. Veja a lista antes de a guardar outra vez.`;
  }
  const razao = r.razao.replace(/Feche a folha e abra-a/g, "Abra-a").replace(/\s*Feche a folha\./g, "").trim();
  return `A instrução "${titulo}" ${apagar ? "não se apagou" : "não ficou guardada"}. ${razao}`;
}
