/* Os primeiros passos de uma organização nova, no Painel (caderno
   `docs/cadernos/2026-10-28-primeiro-uso-e-imagens.md`): da conta acabada de
   criar ao primeiro contrato.

   Contam-se dos dados, como o "A completar", e nada se guarda: um passo está
   feito quando o que ele pede já existe, e o cartão sai sozinho com o primeiro
   contrato, assinado pelo percurso ou importado. Não há "Esconder": numa
   organização sem casas, o cartão é o conteúdo do Painel, e o que ficava sem ele
   eram quatro zeros. */
import type { Etiqueta } from "./quartos";
import type { VistaDaGestao } from "./dados";
import { fichaDaCasa } from "./casas";
import { fichaDoRascunho } from "./contratos";
import { contagem } from "../lib/formato";
import { emFaltaNaGestora, emFrase, gestoraDaEntidade } from "../organizacao/gestora";
import { emFaltaNoProprietario } from "../componentes/escritaDaCasa";

/** Onde um passo se dá: uma página, ou o pop-up da "Nova casa", que o Painel
 *  abre no sítio. */
export type DestinoDoPasso = { pagina: string } | { novaCasa: true };

export type PrimeiroPasso = {
  chave: "gestora" | "casa" | "papeis" | "contrato";
  icone: string;
  titulo: string;
  apoio: string;
  feito: boolean;
  /** "Feito" num passo feito, e o âmbar só na gestora por preencher, que é o
   *  que o "A completar" também diz dela. Os outros passos por fazer não são um
   *  problema, e não o levam. */
  etiqueta?: Etiqueta;
  destino: DestinoDoPasso;
};

const FEITO: Etiqueta = { nome: "Feito", classe: "o-badge o-badge--success" };

/** Os quatro passos, ou nada quando a organização já tem um contrato. */
export function primeirosPassos(
  vista: Pick<VistaDaGestao, "casas" | "contratos" | "rascunhos" | "linhasDasCasas" | "entidadeGestora">,
): PrimeiroPasso[] | null {
  if (vista.contratos.length > 0) return null;

  const faltaNaGestora = emFaltaNaGestora(gestoraDaEntidade(vista.entidadeGestora));
  const gestora: PrimeiroPasso = {
    chave: "gestora",
    icone: "building",
    titulo: "A entidade gestora",
    apoio: faltaNaGestora.length === 0
      ? "Completa: os contratos e o regulamento das casas escrevem-na"
      : `Falta ${emFrase(faltaNaGestora)}, que os contratos e o regulamento das casas escrevem`,
    feito: faltaNaGestora.length === 0,
    etiqueta: faltaNaGestora.length === 0 ? FEITO : { nome: "Por preencher", classe: "o-badge o-badge--warning" },
    destino: { pagina: "/definicoes#gestora" },
  };

  const nCasas = vista.casas.length;
  const casa: PrimeiroPasso = {
    chave: "casa",
    icone: "home",
    titulo: "A primeira casa",
    apoio: nCasas > 0
      ? `${contagem(nCasas, "casa registada", "casas registadas")}`
      : "Por quartos ou inteira: os quartos, o senhorio, a conta da renda e os espaços comuns",
    feito: nCasas > 0,
    etiqueta: nCasas > 0 ? FEITO : undefined,
    destino: nCasas > 0 ? { pagina: "/casas" } : { novaCasa: true },
  };

  /* Os papéis de que um contrato precisa e que o "Nova casa" deixa para a
     ficha: os dados legais e o que falta a cada proprietário. A conta da renda
     já vem do "Nova casa". */
  const porCompletar = vista.linhasDasCasas.filter((l) =>
    l.dadosLegaisEmFalta.length > 0 || l.proprietarios.some((p) => emFaltaNoProprietario(p).length > 0));
  const papeisFeitos = nCasas > 0 && porCompletar.length === 0;
  const papeis: PrimeiroPasso = {
    chave: "papeis",
    icone: "fileText",
    titulo: "Os papéis da casa",
    apoio: nCasas === 0
      ? "A caderneta, o certificado energético, a licença e os dados dos proprietários, que o contrato escreve"
      : papeisFeitos
        ? "Os dados legais e os proprietários estão completos"
        : `${nomesDasCasas(porCompletar.map((l) => l.casa.nome))}: faltam dados legais ou dos proprietários, que o contrato escreve`,
    feito: papeisFeitos,
    etiqueta: papeisFeitos ? FEITO : undefined,
    /* À ficha da primeira casa por completar: acabada essa, o passo leva à
       seguinte. É por isso que o "A completar" não repete os dados legais
       enquanto os passos estão à vista. */
    destino: porCompletar.length > 0 ? { pagina: fichaDaCasa(porCompletar[0].casa.id) } : { pagina: "/casas" },
  };

  const rascunhos = vista.rascunhos;
  const contrato: PrimeiroPasso = {
    chave: "contrato",
    icone: "contract",
    titulo: "O primeiro contrato",
    apoio: rascunhos.length === 1
      ? `Em preparação: ${rascunhos[0].unidade.tipo === "casa" ? rascunhos[0].casa.nome : `${rascunhos[0].unidade.nome} · ${rascunhos[0].casa.nome}`}`
      : rascunhos.length > 1
        ? `${contagem(rascunhos.length, "contrato", "contratos")} em preparação`
        : nCasas === 0
          ? "Depois da primeira casa: prepara-se em \"Novo contrato\", ou traz-se um já assinado em \"Importar contrato\""
          : "Prepare-o em \"Novo contrato\", ou traga um já assinado em \"Importar contrato\"",
    feito: false,
    /* Sem casas, o contrato começa pela casa: um contrato é de uma unidade. */
    destino: rascunhos.length === 1
      ? { pagina: fichaDoRascunho(rascunhos[0].rascunho.id) }
      : nCasas === 0 ? { novaCasa: true } : { pagina: "/contratos" },
  };

  return [gestora, casa, papeis, contrato];
}

/** "Barreiro T4", "Barreiro T4 e Lavradio T3", "Barreiro T4, Lavradio T3 e mais
 *  2": as três primeiras pelo nome, e o resto contado. */
function nomesDasCasas(nomes: string[]): string {
  if (nomes.length <= 2) return nomes.join(" e ");
  if (nomes.length === 3) return `${nomes[0]}, ${nomes[1]} e ${nomes[2]}`;
  return `${nomes.slice(0, 3).join(", ")} e mais ${nomes.length - 3}`;
}
