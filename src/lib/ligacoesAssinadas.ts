import { ligacao } from "./supabase";

/** As ligações assinadas dos ficheiros de um contentor privado, guardadas de uma
 *  leitura para a seguinte, e o endereço de um ficheiro da própria app. Nasceram
 *  nas mensagens (`residente/conversa.ts`, a segurança das mensagens, a 21 de
 *  outubro de 2026) e servem também as instruções (`instrucoes/loja.ts`).
 *
 *  Cada leitura (um aviso do Realtime, uma gravação, o regresso ao separador)
 *  dava ligações novas, o browser descarregava tudo outra vez, e um leitor de
 *  áudio ou de vídeo parava a meio. Uma ligação já assinada serve enquanto lhe
 *  faltar mais de metade da validade. Guardam-se por organização: outra
 *  organização começa sem nenhuma (outra conta na mesma organização e no mesmo
 *  separador fica com elas, e só lhe servem as dos ficheiros que ela pode ler).
 *  Um ficheiro apagado depois de assinado mostra a ligação guardada, que já não
 *  abre, até ela passar a metade da validade. */

const VALIDADE_DAS_LIGACOES = 12 * 60 * 60;
const MARGEM_DAS_LIGACOES = (VALIDADE_DAS_LIGACOES / 2) * 1000;
/** Quantos caminhos se assinam num pedido, como em `lib/fotografias.ts`. */
const LOTE_DAS_LIGACOES = 200;

export type LigacoesAssinadas = { ligacoes: Map<string, string>; falhados: Set<string> };

/** O assinador de um contentor, com a sua memória. Devolve as ligações dos
 *  caminhos, e os caminhos dos lotes que falharam por inteiro: um lote que falha
 *  (a rede, o armazenamento em baixo) não estraga a leitura, e os ficheiros
 *  desse lote dizem que não abriram agora. Um ficheiro apagado vem com o erro
 *  dele, um a um, e fica sem endereço. `esquecer` tira da memória a ligação de
 *  um caminho que não abriu (um vídeo que deu erro), para a leitura seguinte a
 *  pedir outra vez. */
export function criarAssinador(contentor: string) {
  const guardadas = new Map<string, { url: string; ate: number }>();
  let organizacaoDasLigacoes: string | null = null;

  async function assinar(organizacao: string, caminhos: readonly string[]): Promise<LigacoesAssinadas> {
    if (organizacaoDasLigacoes !== organizacao) {
      guardadas.clear();
      organizacaoDasLigacoes = organizacao;
    }
    const agora = Date.now();
    const ligacoes = new Map<string, string>();
    const porAssinar: string[] = [];
    for (const caminho of new Set(caminhos)) {
      const guardada = guardadas.get(caminho);
      if (guardada && guardada.ate - agora > MARGEM_DAS_LIGACOES) ligacoes.set(caminho, guardada.url);
      else porAssinar.push(caminho);
    }
    const falhados = new Set<string>();
    const ate = agora + VALIDADE_DAS_LIGACOES * 1000;
    for (let i = 0; i < porAssinar.length; i += LOTE_DAS_LIGACOES) {
      const lote = porAssinar.slice(i, i + LOTE_DAS_LIGACOES);
      const { data, error } = await ligacao().storage.from(contentor).createSignedUrls(lote, VALIDADE_DAS_LIGACOES);
      /* Entretanto mudou a organização: esta leitura vai ser deitada fora, e a
         memória já é de outra. */
      if (organizacaoDasLigacoes !== organizacao) break;
      if (error) {
        for (const caminho of lote) {
          /* Uma guardada que ainda vale serve melhor do que nenhuma. */
          const guardada = guardadas.get(caminho);
          if (guardada && guardada.ate > agora) ligacoes.set(caminho, guardada.url);
          else falhados.add(caminho);
        }
        continue;
      }
      for (const d of data ?? []) {
        if (!d.path) continue;
        if (d.signedUrl) {
          ligacoes.set(d.path, d.signedUrl);
          guardadas.set(d.path, { url: d.signedUrl, ate });
        } else {
          guardadas.delete(d.path);
        }
      }
    }
    return { ligacoes, falhados };
  }

  return Object.assign(assinar, { esquecer: (caminho: string) => { guardadas.delete(caminho); } });
}

/** Uma ligação nova para abrir agora um ficheiro guardado (o PDF de uma
 *  instrução, uma factura), num separador: a guardada pode ter caducado numa
 *  página aberta há horas, e o ficheiro pode ter saído entretanto (o Realtime
 *  não avisa do que deixa de se poder ver). `"em falta"` quando o ficheiro já não
 *  está (ou já não se pode ler); `null` quando não houve resposta. */
export async function ligacaoAgora(contentor: string, caminho: string): Promise<string | "em falta" | null> {
  const { data, error } = await ligacao().storage.from(contentor).createSignedUrl(caminho, VALIDADE_DAS_LIGACOES);
  if (data?.signedUrl) return data.signedUrl;
  const { status, statusCode, message = "" } = (error ?? {}) as { status?: number; statusCode?: string; message?: string };
  if (String(statusCode ?? status ?? "") === "404" || /not found/i.test(message)) return "em falta";
  return null;
}

const ESPERAS_DE_NOVA_TENTATIVA = [30_000, 60_000, 120_000, 300_000];

/** As novas tentativas de uma loja cujos ficheiros não abriram: uma leitura
 *  silenciosa, de cada vez mais espaçada (30 segundos, 1, 2 e 5 minutos); uma
 *  leitura que os abre volta ao princípio. Chama-se no fim de cada leitura, com
 *  o número de ficheiros que não abriram, e com 1 quando a leitura falha. A que
 *  estava marcada fica: uma leitura antiga, que a loja deita fora, não a
 *  desmarca, e uma a mais é só uma leitura silenciosa. */
export function criarNovasTentativas(recarregar: () => Promise<unknown>) {
  let tentativasFalhadas = 0;
  let novaTentativa: ReturnType<typeof setTimeout> | undefined;
  return (falhados: number) => {
    if (falhados > 0) {
      const espera = ESPERAS_DE_NOVA_TENTATIVA[Math.min(tentativasFalhadas, ESPERAS_DE_NOVA_TENTATIVA.length - 1)];
      tentativasFalhadas += 1;
      clearTimeout(novaTentativa);
      novaTentativa = setTimeout(() => { void recarregar(); }, espera);
    } else {
      tentativasFalhadas = 0;
    }
  };
}

/** O endereço de um ficheiro sem caminho, que só os do exemplo têm: um ficheiro
 *  da própria app ("/documentos/…", "/instrucoes/…"). Um endereço de fora não
 *  chega ao `<img>`, ao `<video>`, ao `fetch` do leitor de áudio nem a um `<a>`,
 *  onde serviria de pixel de seguimento. Decide-o o próprio `URL` do browser, e
 *  não uma expressão: "//", "/\" e "/<tab>/" à cabeça são de outro sítio, e só
 *  ele os lê como os lê o `<img>`. Devolve o endereço inteiro, já resolvido: um
 *  caminho relativo podia voltar a começar por "//" depois de o browser tirar os
 *  ".." ("/..//x.com"). A base já não aceita um ficheiro assim; a
 *  Content-Security-Policy do `vercel.json` trava as imagens e os vídeos, mas não
 *  o `fetch` nem as ligações. */
export function enderecoDaApp(url: string | undefined): string {
  if (typeof url !== "string" || !url.startsWith("/")) return "";
  try {
    const lido = new URL(url, window.location.origin);
    return lido.origin === window.location.origin ? lido.href : "";
  } catch {
    return "";
  }
}
