/** Mandar uma coisa desta app para fora dela.
 *
 *  O sítio onde isto se usa é o telemóvel, e no telemóvel a partilha do
 *  sistema é a resposta certa: abre a folha do próprio dispositivo, com o WhatsApp,
 *  as mensagens e o correio já lá, pela ordem em que a pessoa os usa. A única
 *  excepção é a ligação do convite da contratação, que a gestão manda do
 *  computador e quase sempre por WhatsApp (`whatsapp`, mais abaixo).
 *
 *  Quando não há partilha do sistema — e no desktop muitas vezes não há —, a
 *  ligação vai para a área de transferência. Não é a mesma coisa, e por isso o
 *  que volta diz qual das duas aconteceu: quem chamou tem de o poder dizer a
 *  quem carregou, senão parece que não aconteceu nada.
 *
 *  Desistir não é falhar. Fechar a folha do sistema atira `AbortError`, e isso
 *  é a pessoa a mudar de ideias, não um erro para reportar. */
import { comOsMesesEmMaiuscula } from "./formato";

export type ResultadoDaPartilha = "partilhado" | "copiado" | "desistiu" | "falhou";

/** Nem tudo o que se partilha tem endereco. Uma receita vive dentro da app e
 *  não tem página própria — e mandar a receita escrita é melhor do que mandar
 *  uma ligação que obriga quem recebe a instalar seja o que for. Quando não há
 *  `url`, o que vai para a área de transferência é o texto. */
export async function partilhar(
  { titulo, texto, url }: { titulo: string; texto?: string; url?: string },
): Promise<ResultadoDaPartilha> {
  if (typeof navigator !== "undefined" && navigator.share) {
    try {
      await navigator.share({ title: titulo, text: texto, url });
      return "partilhado";
    } catch (erro) {
      if (erro instanceof DOMException && erro.name === "AbortError") return "desistiu";
      /* Qualquer outra coisa — sem permissão, sem gesto do utilizador,
         navegador que anuncia `share` e não o cumpre — cai na cópia, que é o
         que funciona em todo o lado. */
    }
  }

  return copiar(url ?? [titulo, texto].filter(Boolean).join("\n\n"));
}

/** Copiar, por duas vias.
 *
 *  A primeira é a moderna e é a que se quer. A segunda é a de 1997 — uma caixa
 *  de texto escondida, seleccionar tudo, `execCommand` — e existe porque a
 *  primeira pede uma permissão que é negada mais vezes do que se pensa: dentro
 *  de uma `iframe` sem `clipboard-write`, em alguns browsers por omissão, e em
 *  qualquer página fora de contexto seguro. A velha não pede permissão
 *  nenhuma; basta-lhe o gesto de quem carregou no botão.
 *
 *  `execCommand` está marcado como obsoleto e continua a funcionar em todo o
 *  lado. No dia em que deixar de funcionar, o que se perde é o recurso e não
 *  o botão. */
export async function copiar(texto: string): Promise<ResultadoDaPartilha> {
  try {
    await navigator.clipboard.writeText(texto);
    return "copiado";
  } catch {
    /* Segue para a via antiga. */
  }

  try {
    const caixa = document.createElement("textarea");
    caixa.value = texto;
    /* Fora de vista, mas dentro do documento e seleccionável: uma caixa com
       `display: none` não se selecciona, e uma que role a página dá um salto
       visível no momento de copiar. */
    caixa.setAttribute("readonly", "");
    caixa.style.position = "fixed";
    caixa.style.top = "0";
    caixa.style.left = "0";
    caixa.style.opacity = "0";
    caixa.style.pointerEvents = "none";
    document.body.appendChild(caixa);
    caixa.select();
    const foi = document.execCommand("copy");
    caixa.remove();
    return foi ? "copiado" : "falhou";
  } catch {
    return "falhou";
  }
}

/** O endereço que leva alguém a esta instrução, escrito por inteiro.
 *
 *  Por inteiro de propósito: um caminho relativo não se cola numa conversa.
 *  Fora do browser não há `location`, e aí não há nada de útil a devolver. */
export function ligacaoParaCa(caminho: string) {
  if (typeof location === "undefined") return caminho;
  return new URL(caminho, location.origin).toString();
}

/** Um `mailto:` com os destinatários, o assunto e o texto, para o programa de
 *  correio de quem carrega: a app não manda emails, e por isso nunca diz que um
 *  foi enviado. As quebras de linha vão como o correio as quer (CRLF), e os
 *  endereços com a arroba à vista, que há programas que não a lêem codificada. Os
 *  meses levam maiúscula, como em todos os emails (`comOsMesesEmMaiuscula`). */
export function mailto(para: readonly string[], assunto: string, corpo: string): string {
  const codificar = (s: string) => encodeURIComponent(comOsMesesEmMaiuscula(s).replace(/\r?\n/g, "\r\n"));
  const enderecos = para.map((e) => encodeURIComponent(e).replace(/%40/g, "@")).join(",");
  return `mailto:${enderecos}?subject=${codificar(assunto)}&body=${codificar(corpo)}`;
}

/** Uma ligação do WhatsApp com o texto já escrito (`wa.me`), para quem carrega
 *  escolher a quem o manda: no telemóvel abre a aplicação, no computador o
 *  WhatsApp Web. A app não sabe se a mensagem seguiu, como com o email. Pedido
 *  do Bruno a 11 de novembro de 2026 para a ligação do convite, ao lado do
 *  "Enviar por email": a partilha do sistema, que tem o WhatsApp, quase não
 *  existe no computador. Os meses levam maiúscula, como nos emails. */
export function whatsapp(texto: string): string {
  return `https://wa.me/?text=${encodeURIComponent(comOsMesesEmMaiuscula(texto))}`;
}
