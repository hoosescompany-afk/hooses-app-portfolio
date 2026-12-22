/* O email que confirma um pedido do formulário de interesse (caderno
   `docs/cadernos/2026-11-18-interessados.md`, decisão 7): quem pede um quarto
   recebe uma ligação de uso único, e só ao abri-la o pedido chega à gestão.

   Sai de no-reply@hooses.com, em nome da gestora da organização (a marca, ou a
   denominação quando não há marca), com as respostas para o email dela. Os
   nomes e os contactos vêm da base: a moldura escapa-os. Serve a função
   `email-do-interesse` e a de teste (`email-de-teste`), para o teste ser o que
   sai. */

import { negrito } from "./moldura.js";

/** Os dias que a ligação vale: os mesmos da base (`pedido_por_token`,
 *  `confirmar_interesse` e o apagar de madrugada). */
export const DIAS_DA_LIGACAO = 7;

const primeiroNome = (nome) => String(nome ?? "").trim().split(/\s+/)[0] ?? "";
const ola = (nome) => (primeiroNome(nome) ? `Olá, ${primeiroNome(nome)},` : "Olá,");

/** Em nome de quem: a marca da gestora, ou a denominação. */
export const nomeDaGestora = (gestora) =>
  String(gestora?.marca ?? "").trim() || String(gestora?.denominacao ?? "").trim();

/**
 * Confirmar o pedido.
 *
 * `nome`: o nome que a pessoa escreveu no formulário.
 * `url`: a ligação de confirmação (`<origem>/interesse/confirmar/<token>`).
 * `gestora`: `{ marca, denominacao, email }`, como `email_do_pedido` a dá.
 */
export function confirmarInteresse({ nome, url, gestora }) {
  const marca = nomeDaGestora(gestora);
  const denominacao = String(gestora?.denominacao ?? "").trim() || marca;
  return {
    assunto: "Confirme o seu pedido",
    preVisualizacao: `Falta carregar em "Confirmar o pedido" para o seu pedido seguir para ${marca}.`,
    etiqueta: "O seu pedido",
    titulo: "Confirme o seu pedido.",
    blocos: [
      { p: ola(nome) },
      {
        p: [
          negrito(marca),
          " recebeu o seu pedido pelo formulário de interesse. Para ele seguir, confirme que este e-mail é seu.",
        ],
      },
      { botao: "Confirmar o pedido", url },
      {
        p: `A ligação abre uma página onde carrega outra vez em "Confirmar o pedido": só aí o pedido segue, e a gestão recebe-o e responde-lhe. Vale ${DIAS_DA_LIGACAO} dias e só se usa uma vez.`,
      },
      { recurso: url },
    ],
    notas: [
      `Se não foi você a fazer este pedido, pode ignorar este e-mail: sem a confirmação, o pedido não segue e apaga-se ao fim de ${DIAS_DA_LIGACAO} dias.`,
    ],
    rodape: [
      `Enviado pela app Hooses em nome de ${denominacao}, que recebeu o seu pedido. Para falar com a gestão, responda a este e-mail.`,
    ],
  };
}
