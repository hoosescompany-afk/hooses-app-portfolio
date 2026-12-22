/** Abrir e descarregar um PDF a partir de quem o sabe fazer: uma função que
 *  devolve o ficheiro. Serve o PDF que a app gera (`pdfDoContrato`,
 *  `pdfDoRegulamento`) e o contrato assinado que o gestor juntou, que não se
 *  gera, e pode ser um PDF ou uma fotografia.
 *
 *  Sem a biblioteca, e sem nada que pese: vive no bundle principal. */

import { mostraSe, paraAbrir } from "../../lib/tiposDeFicheiro";

/** As extensões de cada tipo de ficheiro que aqui passa: a primeira é a que se
 *  acrescenta a um nome que não traga nenhuma delas. */
const EXTENSOES: Record<string, readonly string[]> = {
  "application/pdf": [".pdf"],
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
  "image/heic": [".heic"],
  "image/heif": [".heif"],
  "image/gif": [".gif"],
  "image/avif": [".avif"],
};

/** O nome com a extensão do tipo do ficheiro, se ainda não a tiver: o
 *  "Contrato de arrendamento - …" passa a ".pdf", e a fotografia do assinado
 *  guarda o nome com que entrou. */
function comExtensao(nome: string, tipo: string): string {
  const extensoes = EXTENSOES[tipo];
  if (!extensoes || extensoes.some((e) => nome.toLowerCase().endsWith(e))) return nome;
  return `${nome}${extensoes[0]}`;
}

/** O que se abre, para as linhas do separador dizerem o que é: o contrato, ou
 *  o regulamento de uma casa (no endereço do regulamento, onde o browser não
 *  mostra PDFs dentro da página). */
export type OQueSeAbre = "contrato" | "regulamento" | "relatorio" | "liquidacao" | "instrucao" | "fatura";

const LINHAS: Record<OQueSeAbre, { aPreparar: string; pronto: string }> = {
  contrato: {
    aPreparar: "A preparar o contrato…",
    pronto: "O contrato está pronto. Se não abrir neste separador, está nas transferências.",
  },
  regulamento: {
    aPreparar: "A preparar o regulamento…",
    pronto: "O regulamento está pronto. Se não abrir neste separador, está nas transferências.",
  },
  relatorio: {
    aPreparar: "A preparar o relatório…",
    pronto: "O relatório está pronto. Se não abrir neste separador, está nas transferências.",
  },
  liquidacao: {
    aPreparar: "A preparar a liquidação da caução…",
    pronto: "A liquidação da caução está pronta. Se não abrir neste separador, está nas transferências.",
  },
  instrucao: {
    aPreparar: "A abrir o PDF…",
    pronto: "O PDF está a abrir. Se não abrir neste separador, está nas transferências.",
  },
  fatura: {
    aPreparar: "A abrir a factura…",
    pronto: "A factura está a abrir. Se não abrir neste separador, está nas transferências.",
  },
};

/** Enquanto o ficheiro se prepara, o separador novo mostra uma linha na letra
 *  e nas cores da app, e não uma página branca. As cores e as medidas são as da
 *  página de onde se abriu, lidas dos tokens no momento — o tema incluído, que
 *  esta página ainda é da app. A Exo vem da mesma folha do Google Fonts que a
 *  app carrega.
 *
 *  Escrito com o DOM, e nunca com HTML: o nome do ficheiro traz os nomes dos
 *  titulares, que vieram de um formulário. */
function prepararAEspera(separador: Window, nome: string, oQue: OQueSeAbre) {
  const doc = separador.document;
  const raiz = getComputedStyle(document.documentElement);
  const token = (nomeDoToken: string) => raiz.getPropertyValue(nomeDoToken).trim();

  doc.title = nome;
  doc.documentElement.lang = document.documentElement.lang || "pt-PT";
  doc.documentElement.style.colorScheme = raiz.colorScheme;
  for (const folha of document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"][href*="fonts.googleapis.com"]')) {
    const copia = doc.createElement("link");
    copia.rel = "stylesheet";
    copia.href = folha.href;
    doc.head.append(copia);
  }
  Object.assign(doc.body.style, {
    margin: "0",
    padding: token("--o-space-8"),
    background: token("--o-bg-canvas"),
    color: token("--o-text-secondary"),
    fontFamily: token("--o-font-sans"),
    fontSize: token("--o-texto-apoio"),
    lineHeight: token("--o-leading-normal"),
    letterSpacing: token("--o-tracking-snug"),
  });
  const linha = doc.createElement("p");
  linha.style.margin = "0";
  linha.textContent = LINHAS[oQue].aPreparar;
  doc.body.replaceChildren(linha);
  return linha;
}

/** Abre o PDF num separador novo. Chamar dentro do clique: abre o separador
 *  logo, para o browser não o bloquear — um separador aberto depois de uma
 *  espera já não conta como vindo do clique —, e só depois o preenche. Se o
 *  browser recusar o separador, abre no mesmo.
 *
 *  Se a geração falhar, o separador fecha-se e o erro segue para quem chamou,
 *  que diz que não foi possível gerar o PDF. Se a pessoa fechar o separador
 *  antes de o ficheiro estar pronto, não se abre nada noutro lado.
 *
 *  No Android o Chrome não mostra PDFs no browser: o ficheiro vai para o
 *  visualizador do sistema, e o separador fica para trás. Por isso a linha
 *  muda antes de se abrir o ficheiro, para não ficar a dizer que ainda se está
 *  a preparar. */
export async function abrirPdf(
  gerar: () => Promise<Blob>,
  nome: string,
  oQue: OQueSeAbre = "contrato",
): Promise<void> {
  /* Antes de qualquer espera: é isto que tem de acontecer dentro do clique. */
  const separador = window.open("", "_blank");
  let linha: HTMLParagraphElement | null = null;
  if (separador) {
    /* O separador não precisa de mexer na app que o abriu. */
    separador.opener = null;
    try {
      linha = prepararAEspera(separador, nome, oQue);
    } catch {
      /* Sem a linha, o separador fica em branco até o ficheiro chegar, e
         abre-se na mesma. */
    }
  }

  let ficheiro: Blob;
  try {
    ficheiro = await gerar();
  } catch (erro) {
    separador?.close();
    throw erro;
  }

  /* O separador fica com a origem da app: só se mostra um PDF ou uma imagem que
     todos os browsers desenham sem correr script. O resto (um contrato em HEIC,
     que só o Safari mostra) descarrega-se com o nome dele, e o separador fecha:
     navegado para um tipo que não sabe mostrar, descarregava um ficheiro sem
     nome nem extensão e ficava em branco. */
  if (!mostraSe(ficheiro)) {
    /* Fechado pela pessoa antes de o ficheiro chegar, não se abre nada noutro
       lado, como no PDF. */
    if (separador?.closed) return;
    separador?.close();
    descarregar(ficheiro, nome);
    return;
  }
  const endereco = URL.createObjectURL(paraAbrir(ficheiro));
  if (!separador) {
    window.location.assign(endereco);
    return;
  }
  if (separador.closed) {
    URL.revokeObjectURL(endereco);
    return;
  }
  if (linha) linha.textContent = LINHAS[oQue].pronto;
  separador.location.replace(endereco);

  /* O endereço do ficheiro vive enquanto o separador estiver aberto: o leitor
     de PDF volta a ele para guardar uma cópia ou ao recarregar. Fechado o
     separador, liberta-se. */
  const vigia = window.setInterval(() => {
    if (!separador.closed) return;
    window.clearInterval(vigia);
    URL.revokeObjectURL(endereco);
  }, 10_000);
}

/** Abre num separador novo um ficheiro guardado, cujo endereço se pede no
 *  clique (a ligação assinada do PDF de uma instrução ou de uma factura, que a
 *  da última leitura pode ter caducado). Como o `abrirPdf`: o separador abre-se logo, com a linha
 *  de espera, e só depois vai ao endereço. Se o endereço não vier, o separador
 *  fecha-se e o erro segue para quem chamou. */
export async function abrirEndereco(obter: () => Promise<string>, nome: string, oQue: OQueSeAbre): Promise<void> {
  const separador = window.open("", "_blank");
  let linha: HTMLParagraphElement | null = null;
  if (separador) {
    separador.opener = null;
    try {
      linha = prepararAEspera(separador, nome, oQue);
    } catch {
      /* Sem a linha, o separador fica em branco até o endereço chegar. */
    }
  }
  let endereco: string;
  try {
    endereco = await obter();
  } catch (erro) {
    separador?.close();
    throw erro;
  }
  if (!separador) {
    window.location.assign(endereco);
    return;
  }
  if (separador.closed) return;
  if (linha) linha.textContent = LINHAS[oQue].pronto;
  separador.location.replace(endereco);
}

/** Descarrega o PDF com o nome dado (um `<a download>`), com a extensão do
 *  tipo do ficheiro acrescentada se o nome não a trouxer. */
export async function descarregarPdf(gerar: () => Promise<Blob>, nome: string): Promise<void> {
  descarregar(await gerar(), nome);
}

function descarregar(ficheiro: Blob, nome: string) {
  const endereco = URL.createObjectURL(ficheiro);
  const a = document.createElement("a");
  a.href = endereco;
  a.download = comExtensao(nome, ficheiro.type);
  a.hidden = true;
  document.body.append(a);
  a.click();
  a.remove();
  /* O browser lê o endereço depois do clique, e não no clique: um minuto chega
     para a transferência começar. */
  window.setTimeout(() => URL.revokeObjectURL(endereco), 60_000);
}
