import type { LugarDoModelo } from "./lugares";
import { definicaoDoLugar } from "./lugares";

/** A estrutura de um modelo: onde estão as marcas e se os blocos abrem e fecham
 *  como o documento os sabe ler.
 *
 *  **Sem as tabelas das marcas**, de propósito: é o que a loja confere antes de
 *  guardar (`guardarModeloProprio`), e a loja não pode trazer o `documento.ts`,
 *  que traz os quatro modelos da Hooses inteiros. Que marcas a app conhece e
 *  quais faltam diz-o `verificar.ts`, que as lê.
 *
 *  **Um bloco que não se lê é um erro, e o modelo não se guarda** (caderno de 11
 *  de outubro de 2026, secção 1): o documento deixava o marcador por preencher
 *  em todos os contratos gerados com ele, e nenhum seguia para assinatura. As
 *  regras são as de quem os lê:
 *    nos contratos (`prepararTexto`, em `contratacao/documento.ts`), um bloco
 *    `{{#NOME}}…{{/NOME}}` abre e fecha onde se quiser, mas **não há blocos
 *    dentro de blocos** — o de dentro ficava por ler;
 *    no regulamento (`repetir`, em `contratacao/regulamento.ts`), **cada
 *    marcador vive numa linha só dele**, e uma lista pode ir dentro de outra,
 *    com outro nome. */

/** Uma marca do texto, onde está. */
export type MarcaNoTexto = {
  /** O nome, sem escapes nem espaços: `{{NOME\_INQUILINO\_1}}` dá
   *  `NOME_INQUILINO_1`, e os marcadores de bloco vêm com o `#` ou a `/`. */
  nome: string;
  /** A linha do texto, a contar de 1. Num Word, a do Markdown em que se
   *  converteu — o `trecho` é que o diz a quem lê. */
  linha: number;
  /** A linha à volta da marca, cortada quando é comprida, para se reconhecer o
   *  sítio sem o número da linha. */
  trecho: string;
};

/** Um problema da estrutura, para mostrar a quem carregou. */
export type ProblemaNoModelo = { frase: string; linha: number; trecho: string };

const MARCA = /\{\{([^{}\n]*)\}\}/g;

/** O nome de uma marca como o documento o lê: sem escapes, sem espaços nas
 *  pontas e sem o espaço que fique a seguir ao `#` ou à `/` de um marcador de
 *  bloco — `{{# COM_CONJUGE }}` é `#COM_CONJUGE`. **É a mesma leitura nos dois
 *  lados**: a verificação usa-a, e o `prepararTexto` do contrato e o do
 *  regulamento também; se a verificação aparasse mais do que o documento,
 *  guardava-se um bloco que nenhum contrato sabia ler. */
export const nomeDaMarca = (dentro: string) => dentro.replace(/\\(.)/g, "$1").trim().replace(/^([#/])\s+/, "$1");

const linhasDe = (texto: string) => texto.replace(/\r\n?/g, "\n").split("\n");

/** A linha à volta de uma posição, com reticências quando passa de 90
 *  caracteres. */
function trechoDe(linha: string, de: number, ate: number): string {
  if (linha.trim().length <= 90) return linha.trim().replace(/\s+/g, " ");
  const inicio = Math.max(0, de - 35);
  const fim = Math.min(linha.length, ate + 35);
  return `${inicio > 0 ? "…" : ""}${linha.slice(inicio, fim).trim()}${fim < linha.length ? "…" : ""}`.replace(/\s+/g, " ");
}

/** Todas as marcas do texto, pela ordem, cada uma com a linha e o trecho. */
export function marcasNoTexto(texto: string): MarcaNoTexto[] {
  const saida: MarcaNoTexto[] = [];
  linhasDe(texto).forEach((linha, i) => {
    for (const m of linha.matchAll(MARCA)) {
      const em = m.index ?? 0;
      saida.push({ nome: nomeDaMarca(m[1]), linha: i + 1, trecho: trechoDe(linha, em, em + m[0].length) });
    }
  });
  return saida;
}

/** As chavetas que não fazem uma marca: um `{{` sem `}}` na mesma linha, ou um
 *  `}}` sem `{{`. O documento escrevia-as tal e qual, e o cliente via
 *  "{{NOME_INQUILINO_1}" no contrato em vez do nome. */
export function marcasPorFechar(texto: string): MarcaNoTexto[] {
  const saida: MarcaNoTexto[] = [];
  linhasDe(texto).forEach((linha, i) => {
    const sem = linha.replace(MARCA, (todo) => " ".repeat(todo.length));
    for (const m of sem.matchAll(/\{\{|\}\}/g)) {
      const em = m.index ?? 0;
      saida.push({ nome: linha.slice(em, em + 40).trim(), linha: i + 1, trecho: trechoDe(linha, em, em + 2) });
    }
  });
  return saida;
}

/** O que impede um modelo de se guardar: os blocos que o documento não sabe
 *  ler. Vazia, o modelo guarda-se — com os avisos de `verificar.ts`, que não
 *  impedem. */
export function errosDaEstrutura(lugar: LugarDoModelo, texto: string): ProblemaNoModelo[] {
  return definicaoDoLugar(lugar).documento === "regulamento" ? errosDoRegulamento(texto) : errosDoContrato(texto);
}

type Aberto = { nome: string; linha: number; trecho: string };

const porFechar = (a: Aberto): ProblemaNoModelo => ({
  frase: `O bloco {{#${a.nome}}} abre e não fecha: falta {{/${a.nome}}} depois dele.`,
  linha: a.linha, trecho: a.trecho,
});

function errosDoContrato(texto: string): ProblemaNoModelo[] {
  const erros: ProblemaNoModelo[] = [];
  let aberto: Aberto | null = null;
  /* Os de dentro, já ditos: o fecho deles não é outro erro. */
  const deDentro: string[] = [];
  for (const m of marcasNoTexto(texto)) {
    const nome = m.nome.slice(1).trim();
    if (m.nome.startsWith("#")) {
      if (aberto) {
        erros.push({
          frase: `O bloco {{#${nome}}} está dentro do bloco {{#${aberto.nome}}}, e os contratos não têm blocos dentro de `
            + `blocos: feche o {{#${aberto.nome}}} antes de abrir o outro.`,
          linha: m.linha, trecho: m.trecho,
        });
        deDentro.push(nome);
        continue;
      }
      aberto = { nome, linha: m.linha, trecho: m.trecho };
    } else if (m.nome.startsWith("/")) {
      if (aberto && aberto.nome === nome) aberto = null;
      else if (deDentro.includes(nome)) deDentro.splice(deDentro.indexOf(nome), 1);
      else {
        erros.push({
          frase: aberto
            ? `{{/${nome}}} fecha um bloco que não é o que está aberto ({{#${aberto.nome}}}).`
            : `{{/${nome}}} fecha um bloco que não foi aberto: falta {{#${nome}}} antes dele.`,
          linha: m.linha, trecho: m.trecho,
        });
      }
    }
  }
  if (aberto) erros.push(porFechar(aberto));
  return erros;
}

function errosDoRegulamento(texto: string): ProblemaNoModelo[] {
  const erros: ProblemaNoModelo[] = [];
  const abertos: Aberto[] = [];
  const linhas = linhasDe(texto);
  for (const m of marcasNoTexto(texto)) {
    if (!m.nome.startsWith("#") && !m.nome.startsWith("/")) continue;
    const nome = m.nome.slice(1).trim();
    const sozinho = linhas[m.linha - 1].replace(MARCA, "").trim() === ""
      && (linhas[m.linha - 1].match(MARCA) ?? []).length === 1;
    if (!sozinho) {
      erros.push({
        frase: `O marcador {{${m.nome}}} tem de estar numa linha só dele, sem mais nada: é assim que o regulamento sabe `
          + "o que se repete.",
        linha: m.linha, trecho: m.trecho,
      });
      continue;
    }
    if (m.nome.startsWith("#")) {
      const mesmo = abertos.find((a) => a.nome === nome);
      if (mesmo) {
        erros.push({
          frase: `O bloco {{#${nome}}} abre outra vez antes de fechar o primeiro: uma lista só vai dentro de outra com `
            + "outro nome.",
          linha: m.linha, trecho: m.trecho,
        });
        continue;
      }
      abertos.push({ nome, linha: m.linha, trecho: m.trecho });
      continue;
    }
    const topo = abertos[abertos.length - 1];
    if (topo && topo.nome === nome) {
      abertos.pop();
    } else if (abertos.some((a) => a.nome === nome)) {
      erros.push({
        frase: `{{/${nome}}} fecha antes de {{/${topo!.nome}}}, que abriu depois dele: os blocos fecham pela ordem `
          + "contrária à que abriram.",
        linha: m.linha, trecho: m.trecho,
      });
      abertos.splice(abertos.findIndex((a) => a.nome === nome));
    } else {
      erros.push({
        frase: `{{/${nome}}} fecha um bloco que não foi aberto: falta {{#${nome}}} antes dele.`,
        linha: m.linha, trecho: m.trecho,
      });
    }
  }
  for (const a of abertos) erros.push(porFechar(a));
  return erros.sort((a, b) => a.linha - b.linha);
}
