import { useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { contagem } from "../lib/formato";
import type { OpcaoDeFiltro } from "../componentes/FiltroEmMenu";
import type { Ordem } from "../componentes/Tabela";

/** Os filtros das listas da gestão, que vivem no endereço.
 *
 *  Os Quartos tiveram-nos primeiro, escritos dentro da página; os Inquilinos
 *  pedem a mesma mecânica, e duas cópias dela eram duas listas a discordar,
 *  ao primeiro acerto, sobre o que faz o "voltar" ou o "Limpar". Fica aqui a
 *  mecânica — ler, escrever, procurar, limpar — e ficam nas páginas os
 *  critérios, que são de cada uma: que opções há, que linha passa em qual.
 *
 *  **Porquê no endereço, e não no estado da página.** É o que deixa outra
 *  página mandar para cá já filtrado — `/contratos?estado=atraso` — e o que faz
 *  o voltar atrás do browser desfazer um filtro em vez de sair da página.
 *
 *  **O histórico tem duas regras.** A pesquisa substitui a entrada em vez de
 *  empilhar uma por letra: ninguém quer carregar dez vezes em voltar para
 *  desfazer uma palavra. E as escolhas feitas numa mesma abertura de um menu,
 *  ou da folha, são um só passo: a primeira empilha e as seguintes
 *  substituem. Marcar três casas e carregar em voltar desfaz as três, que é o
 *  que se espera de "voltar", e não três voltas para o mesmo gesto. */

/** Para procurar sem acentos nem caixa: "monica" encontra a Mónica e "AMBR"
 *  encontra o Ambrósio. Quem escreve num telemóvel não põe acentos, e quem
 *  procura um nome não sabe sempre como ele se escreve. É o mesmo para a
 *  pesquisa das páginas e para a das listas de opções, e por isso é um só. */
export const semAcentos = (texto: string) => texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** As palavras de um texto, sem acentos nem caixa: o que se procura e onde
 *  se procura partem-se da mesma maneira. */
export const palavrasDe = (texto: string) => semAcentos(texto).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Se cada palavra procurada começa uma palavra do texto. Por palavras, e não
 *  pela frase inteira, para "quarto 1 seixal" encontrar o Quarto 1 do Seixal;
 *  pelo começo, e não por qualquer pedaço, para "ma" dar a Marta e o Mário e
 *  não também o Ambrósio Neto. O que entra no texto é a página que decide.
 *
 *  `tambem` é outro sítio onde uma palavra procurada pode estar, com regra
 *  própria — o telemóvel nos Inquilinos, que só se compara com números de três
 *  algarismos ou mais. Não entra no texto porque lá valia o começo de qualquer
 *  palavra, e um "3" sozinho começava o telemóvel de toda a gente. */
export function encontraPalavras(
  texto: string,
  procuradas: readonly string[],
  tambem?: (procurada: string) => boolean,
) {
  const palavras = palavrasDe(texto);
  return procuradas.every((p) => palavras.some((w) => w.startsWith(p)) || (tambem?.(p) ?? false));
}

/** Os ids de uma lista do endereço, separada por vírgulas (`casa=c1,c3`), que
 *  são opções que existem, pela ordem das opções e não pela do endereço.
 *
 *  O que vem no endereço só vale se for uma das opções: uma ligação velha
 *  para uma casa que já não se gere mostra todas, e não uma lista vazia sem
 *  explicação. Uma ligação com um id só continua a ser isto mesmo. */
export function lerLista<T extends string>(valor: string | null, opcoes: readonly { id: T }[]): T[] {
  const doEndereco = (valor ?? "").split(",");
  return opcoes.filter((o) => doEndereco.includes(o.id)).map((o) => o.id);
}

/** A ordem de uma tabela como se escreve no endereço: a chave da coluna, com
 *  um "-" à frente quando é descendente — `ordem=contrato`, `ordem=-contrato`.
 *  A ordem de origem não se escreve: quem a quer não leva parâmetro. */
export const ordemParaOEndereco = (ordem: Ordem) => `${ordem.sentido === "desc" ? "-" : ""}${ordem.chave}`;

/** A ordem que vem no endereço, se for de uma das `colunas` que se podem
 *  ordenar; senão `null`, e a página usa a de origem. Como nas listas de ids,
 *  uma ligação velha para uma coluna que já não existe dá a tabela como abre,
 *  e não uma ordem que não se vê em cabeçalho nenhum. */
export function ordemDoEndereco(valor: string | null, colunas: readonly string[]): Ordem | null {
  if (!valor) return null;
  const descendente = valor.startsWith("-");
  const chave = descendente ? valor.slice(1) : valor;
  return colunas.includes(chave) ? { chave, sentido: descendente ? "desc" : "asc" } : null;
}

/** Quanto daria cada opção de um critério, com os outros filtros como estão.
 *  `linhas` chega já passada por todos os outros critérios e pela pesquisa, e
 *  é também o total da linha "Todas" — `linhas.length`.
 *
 *  Contar contra o total enganava: o Lavradio tem três quartos, mas nenhum
 *  reservado, e "Reservados 1" com o Lavradio escolhido levava a um zero. */
export function contarOpcoes<L, T extends string>(
  opcoes: readonly { id: T; nome: string }[],
  linhas: readonly L[],
  passa: (linha: L, id: T) => boolean,
): (OpcaoDeFiltro & { id: T })[] {
  return opcoes.map((o) => ({ id: o.id, nome: o.nome, conta: linhas.filter((l) => passa(l, o.id)).length }));
}

/** O nome de uma opção, ou o próprio id se ela já não existir. */
const nomeEm = (opcoes: readonly { id: string; nome: string }[], id: string) =>
  opcoes.find((o) => o.id === id)?.nome ?? id;

/** O que o botão de um filtro diz do que está escolhido: nada sem escolha, o
 *  nome com uma ("Barreiro T4"), e quantas com mais ("2 casas"). */
export function resumoDaEscolha(
  escolhidos: readonly string[],
  opcoes: readonly { id: string; nome: string }[],
  [singular, plural]: [singular: string, plural: string],
): string | null {
  if (escolhidos.length === 0) return null;
  if (escolhidos.length === 1) return nomeEm(opcoes, escolhidos[0]);
  return contagem(escolhidos.length, singular, plural);
}

/** Um filtro activo, como etiqueta que se tira sozinha. `chave` é única na
 *  barra inteira, e não só no critério. */
export type EtiquetaDeFiltro = { chave: string; nome: string; aoTirar: () => void };

/** O parâmetro da pesquisa, o mesmo em todas as listas. */
const PESQUISA = "q";

export type FiltrosNoEndereco<C extends string> = {
  /** O valor de um parâmetro do endereço, tal como lá está, ou `null`. Para o
   *  que não é critério, como a `vista`. */
  ler: (chave: string) => string | null;
  /** O que está escolhido num critério, já cruzado com as opções que existem. */
  escolhidos: <T extends string>(criterio: C, opcoes: readonly { id: T }[]) => T[];
  /** Muda um parâmetro e deixa os outros como estavam. Sem valor, o parâmetro
   *  sai. Empilha uma entrada no histórico, ou substitui a de agora. */
  mudar: (chave: string, valor: string | null, substituir?: boolean) => void;
  /** Uma escolha feita num menu ou na folha. A primeira de uma abertura
   *  empilha, as seguintes substituem. */
  escolher: (criterio: C, ids: readonly string[]) => void;
  /** Avisa de que um menu ou a folha acabou de abrir: a próxima escolha
   *  empilha. Vai no `aoAbrir` do `FiltroEmMenu` e no botão da folha. */
  novaAbertura: () => void;
  /** As etiquetas dos filtros activos de um critério; tirar uma empilha. */
  etiquetas: (criterio: C, escolhidos: readonly string[], opcoes: readonly { id: string; nome: string }[]) =>
    EtiquetaDeFiltro[];
  /** O texto da pesquisa, para o campo e para filtrar. Vai à frente do
   *  endereço (ver o hook). */
  procura: string;
  /** Escreve a pesquisa no campo e no endereço, a substituir a entrada. */
  procurar: (texto: string) => void;
  /** O "Limpar filtros" da barra: tira os critérios e a pesquisa, e empilha.
   *  O resto do endereço fica. */
  limparFiltros: () => void;
  /** O "Limpar" da folha: tira os critérios e deixa a pesquisa, que está no
   *  campo, à vista, fora da folha. Conta como uma escolha da abertura. */
  limparEscolhas: () => void;
};

/** Os filtros no endereço de uma lista. `criterios` são os parâmetros que se
 *  escolhem em menus — `["casa", "estado"]` — e são os que os dois
 *  "Limpar" tiram; tudo o que não estiver lá, como a `vista`, fica. A
 *  pesquisa é sempre o `q`. */
export function useFiltrosNoEndereco<C extends string>(criterios: readonly C[]): FiltrosNoEndereco<C> {
  const [parametros, setParametros] = useSearchParams();
  const jaEmpilhou = useRef(false);

  /* O texto da pesquisa tem estado próprio, além do endereço. O router muda o
     endereço dentro de uma transição, que o React deixa para depois do que é
     urgente; um campo que lesse só do endereço ficava uma letra atrás de quem
     escreve, e o cursor saltava para o fim. O campo e a lista lêem daqui, na
     hora; o endereço vai atrás.
     Quando o endereço muda por outra via — voltar atrás no browser, uma
     ligação de outra página — o campo apanha-o. */
  const qDoEndereco = parametros.get(PESQUISA) ?? "";
  const [procura, setProcura] = useState(qDoEndereco);
  const [qVisto, setQVisto] = useState(qDoEndereco);
  if (qDoEndereco !== qVisto) {
    setQVisto(qDoEndereco);
    setProcura(qDoEndereco);
  }

  /* "Todas" e "todos" são a ausência de filtro, e não um filtro com esse
     nome: sem valor, o parâmetro sai. */
  function mudar(chave: string, valor: string | null, substituir = false) {
    setParametros((actuais) => {
      const novos = new URLSearchParams(actuais);
      if (valor) novos.set(chave, valor);
      else novos.delete(chave);
      return novos;
    }, { replace: substituir });
  }

  function escolher(criterio: C, ids: readonly string[]) {
    mudar(criterio, ids.length > 0 ? ids.join(",") : null, jaEmpilhou.current);
    jaEmpilhou.current = true;
  }

  /* Tirar uma etiqueta reescreve o critério a partir do que está escolhido de
     facto, e não do que está no endereço: um id velho que lá estivesse sai
     com ela, em vez de ficar escondido à espera de voltar a valer. */
  function etiquetas(criterio: C, escolhidos: readonly string[], opcoes: readonly { id: string; nome: string }[]) {
    return escolhidos.map((id) => ({
      chave: `${criterio}=${id}`,
      nome: nomeEm(opcoes, id),
      aoTirar: () => mudar(criterio, escolhidos.filter((x) => x !== id).join(",") || null),
    }));
  }

  function procurar(texto: string) {
    setProcura(texto);
    mudar(PESQUISA, texto, true);
  }

  /* A vista não é um filtro, e fica: quem escolheu cartões e limpa os filtros
     continua a querer cartões. */
  function limparFiltros() {
    setProcura("");
    setParametros((actuais) => {
      const novos = new URLSearchParams(actuais);
      for (const chave of [...criterios, PESQUISA]) novos.delete(chave);
      return novos;
    });
  }

  function limparEscolhas() {
    setParametros((actuais) => {
      const novos = new URLSearchParams(actuais);
      for (const chave of criterios) novos.delete(chave);
      return novos;
    }, { replace: jaEmpilhou.current });
    jaEmpilhou.current = true;
  }

  return {
    ler: (chave) => parametros.get(chave),
    escolhidos: (criterio, opcoes) => lerLista(parametros.get(criterio), opcoes),
    mudar,
    escolher,
    novaAbertura: () => { jaEmpilhou.current = false; },
    etiquetas,
    procura,
    procurar,
    limparFiltros,
    limparEscolhas,
  };
}
