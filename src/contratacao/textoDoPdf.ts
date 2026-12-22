/** O texto de um PDF, para o "Importar contrato" ler o contrato que se largou
 *  (`leituraDoContrato.ts`). Corre no browser, com o pdf.js, e o ficheiro nunca
 *  sai daqui: não há serviço de fora a ler os dados de ninguém.
 *
 *  **O pdf.js carrega-se só quando se larga um PDF**, como o motor do PDF do
 *  contrato e a leitura do Word: são uns 400 KB e o trabalhador mais 1,4 MB, que
 *  quem nunca importa um contrato não descarrega. A versão "legacy", que traz o
 *  que falta aos browsers mais antigos e corre também no Node, onde se ensaia.
 *
 *  Um PDF que é uma fotografia (digitalizado, ou tirado com o telemóvel) não tem
 *  texto: devolve quase nada, e quem chama diz que não há o que ler. */

/** O que o pdf.js dá de cada pedaço de texto, só o que aqui se usa. */
type PedacoDeTexto = { str: string; hasEOL?: boolean; transform?: number[]; width?: number; height?: number };

/** O pdf.js como se usa aqui: abrir um documento e ler o texto de cada página.
 *  Passa-se por argumento para o ensaio, no Node, lhe dar o seu. O `destroy` é
 *  o da tarefa de abrir, que acaba também com o documento e com o trabalhador. */
export type PdfJs = {
  getDocument: (opcoes: Record<string, unknown>) => {
    promise: Promise<{
      numPages: number;
      getPage: (n: number) => Promise<{ getTextContent: () => Promise<{ items: unknown[] }> }>;
    }>;
    destroy: () => Promise<void>;
  };
};

/** O texto do PDF, página a página, numa só cadeia. */
export async function textoDoPdf(dados: ArrayBuffer): Promise<string> {
  const [pdfjs, trabalhador] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = trabalhador.default;
  return textoComOPdfJs(pdfjs as unknown as PdfJs, dados);
}

/** O mesmo, com o pdf.js que se der. Sem letras do sistema nem `eval`: só se
 *  quer o texto, e um PDF de fora não corre nada aqui.
 *
 *  **A tarefa de abrir destrói-se sempre**, também quando o PDF não abre (um
 *  ficheiro estragado, um com palavra-passe): é ela a dona do trabalhador do
 *  pdf.js, e destruir só o documento deixava um trabalhador vivo, com os 1,4 MB
 *  dele, por cada PDF que falhava, até se fechar o separador. */
export async function textoComOPdfJs(pdfjs: PdfJs, dados: ArrayBuffer): Promise<string> {
  const tarefa = pdfjs.getDocument({
    data: new Uint8Array(dados),
    isEvalSupported: false,
    disableFontFace: true,
    useSystemFonts: false,
    stopAtErrors: false,
  });
  try {
    const documento = await tarefa.promise;
    const paginas: string[] = [];
    /* Um contrato tem umas dez a vinte páginas; um ficheiro com centenas não é um
       contrato, e não se lê para lá das cem. */
    const ate = Math.min(documento.numPages, 100);
    for (let n = 1; n <= ate; n += 1) {
      const pagina = await documento.getPage(n);
      const { items } = await pagina.getTextContent();
      paginas.push(juntarPedacos(items as PedacoDeTexto[]));
    }
    return paginas.join("\n");
  } finally {
    await tarefa.destroy();
  }
}

/** Os pedaços de uma página por ordem, com um espaço entre dois que estão
 *  afastados e uma quebra no fim de cada linha. O pdf.js parte as linhas em
 *  pedaços onde a letra muda (o negrito de um valor), e às vezes a meio de uma
 *  palavra: só se põe o espaço quando há distância entre eles, para duas palavras
 *  de um nome ficarem separadas e uma palavra partida em dois pedaços não. */
function juntarPedacos(pedacos: readonly PedacoDeTexto[]): string {
  let texto = "";
  let fimDoAnterior: number | null = null;
  let linhaDoAnterior: number | null = null;
  for (const p of pedacos) {
    if (typeof p.str !== "string") continue;
    const x = p.transform?.[4];
    const y = p.transform?.[5];
    const tamanho = Math.abs(p.transform?.[0] ?? p.height ?? 10) || 10;
    if (texto && !/\s$/.test(texto) && p.str && !/^\s/.test(p.str)) {
      const outraLinha = linhaDoAnterior !== null && y !== undefined && Math.abs(y - linhaDoAnterior) > tamanho * 0.5;
      const afastado = fimDoAnterior !== null && x !== undefined && x - fimDoAnterior > tamanho * 0.15;
      if (outraLinha) texto += "\n";
      else if (afastado || x === undefined) texto += " ";
    }
    texto += p.str;
    if (p.hasEOL) texto += "\n";
    if (x !== undefined) fimDoAnterior = x + (p.width ?? 0);
    if (y !== undefined) linhaDoAnterior = y;
  }
  return texto;
}
