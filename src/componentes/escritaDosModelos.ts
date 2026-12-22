import type { DefinicaoDoLugar, LugarDoModelo, ModelosEmUso } from "../modelos/lugares";
import { LUGARES, definicaoDoLugar, lugarDoRegulamento } from "../modelos/lugares";
import type { ModeloProprio } from "../modelos/loja";
import { textoDaVersao } from "../modelos/loja";
import type { MarcaNoTexto } from "../modelos/estrutura";
import { verificarModelo } from "../modelos/verificar";
import type { VerificacaoDoModelo } from "../modelos/verificar";
import { dadosDeExemplo, regulamentoDeExemplo } from "../modelos/marcas";
import type { MarcaNaLista } from "../modelos/marcas";
import type { ContratoParaPdf } from "../contratacao/pdf";
import { pdfDoContrato, pdfDoRegulamento } from "../contratacao/pdf";
import type { FonteComModelos } from "../contratacao/regulamento";
import type { DadosDaOrganizacao, EntidadeGestora } from "../dados/seed";
import { contagem } from "../lib/formato";

/** As palavras e as contas das Definições, nas secções dos modelos (caderno
 *  `docs/cadernos/2026-10-11-modelos-e-importar-contrato.md`, secção 2, e "O
 *  que muda a 12 de outubro de 2026"): os nomes dos lugares como a página os
 *  diz, o que se avisa de um modelo em uso, e o exemplo que "Ver o modelo"
 *  passa ao motor do PDF.
 *
 *  À parte dos componentes pela razão do `escritaDaCasa.ts`: um ficheiro de
 *  componentes que exporte funções soltas perde o recarregamento rápido do
 *  Vite; e assim o script de verificação monta o exemplo de cada lugar sem
 *  desenhar nada.
 *
 *  **Pesado**, como a verificação e a lista das marcas de que lê: traz as
 *  tabelas das marcas e os modelos da Hooses inteiros. Só a página das
 *  Definições o importa, e ela carrega à parte. */

export type DocumentoDosModelos = DefinicaoDoLugar["documento"];

/** O que cada secção diz de si, pela ordem da página. */
export const SECCOES_DOS_MODELOS: Record<DocumentoDosModelos, { id: string; titulo: string; explica: string }> = {
  contrato: {
    id: "modelos-de-contrato",
    titulo: "Modelos de contrato",
    explica: "Os seis contratos que a app gera, um por cada caso: um quarto ou uma casa inteira, arrendados a uma ou a "
      + "duas pessoas, ou a uma empresa. Cada lugar escreve-se com o modelo da Hooses até a "
      + "organização carregar o seu, e um contrato já gerado fica com o texto com que se gerou.",
  },
  regulamento: {
    id: "modelos-do-regulamento",
    titulo: "Modelos do regulamento",
    explica: "O regulamento interno de cada casa, que vai anexo a todos os contratos dela e se partilha pela ligação da "
      + "casa. Um para as casas arrendadas por quartos, e outro para as arrendadas inteiras.",
  },
};

export const lugaresDaSeccao = (documento: DocumentoDosModelos): DefinicaoDoLugar[] =>
  LUGARES.filter((l) => l.documento === documento);

/** O nome de um lugar dentro da sua secção: "Quarto, 1 arrendatário"; no
 *  regulamento, "Casa por quartos" ou "Casa inteira" — a secção já diz que é o
 *  regulamento, e "Regulamento, quarto" repetia-o e dizia mal de quem é: o
 *  regulamento é da casa, e não do quarto. */
export function nomeNaSeccao(def: DefinicaoDoLugar): string {
  if (def.documento === "contrato") return def.nome;
  return def.unidade === "quarto" ? "Casa por quartos" : "Casa inteira";
}

/** O nome de um lugar fora da página, num pop-up: "Contrato · Quarto, 1
 *  arrendatário", "Regulamento · Casa inteira". */
export const nomeCompleto = (def: DefinicaoDoLugar) =>
  `${def.documento === "contrato" ? "Contrato" : "Regulamento"} · ${nomeNaSeccao(def)}`;

/** Os modelos em uso hoje, como o motor do PDF os pede: a versão de cada lugar
 *  com modelo próprio, e nada nos da Hooses. Presente e vazio quer dizer "os da
 *  Hooses" (`ModelosEmUso`). */
export function modelosEmUsoDe(emUso: Record<LugarDoModelo, ModeloProprio | null>): ModelosEmUso {
  const modelos: ModelosEmUso = {};
  for (const { lugar } of LUGARES) {
    const modelo = emUso[lugar];
    if (modelo) modelos[lugar] = modelo.versao;
  }
  return modelos;
}

/** O resto do subtítulo da página: quantos modelos próprios estão em uso. */
export function resumoDosModelos(emUso: Record<LugarDoModelo, ModeloProprio | null>): string {
  const proprios = LUGARES.filter(({ lugar }) => emUso[lugar]).length;
  return proprios === 0
    ? "Os modelos são todos os da Hooses"
    : `${contagem(proprios, "modelo próprio", "modelos próprios")} em uso`;
}

/* --- "Ver o modelo" ------------------------------------------------------------ */

/** O que a organização escreve nos documentos, da vista da gestão: a entidade
 *  gestora, que os contratos de casa inteira identificam, e o recheio, o
 *  tarifário e a marca, que o regulamento escreve. */
export type DaOrganizacao = { entidadeGestora: EntidadeGestora; organizacao: DadosDaOrganizacao };

/** O regulamento de exemplo de um lugar do regulamento, com o que é da
 *  organização tirado da vista da gestão e não do seed: o recheio e as
 *  intervenções que a terceira secção destas Definições edita entram no
 *  exemplo, como entram no regulamento das casas. */
function regulamentoDaOrganizacao(lugar: LugarDoModelo, org: DaOrganizacao): FonteComModelos | null {
  const fonte = regulamentoDeExemplo(lugar);
  return fonte ? { ...fonte, organizacao: org.organizacao, entidadeGestora: org.entidadeGestora } : null;
}

/** O que "Ver o modelo" põe no PDF de um lugar: os dados de exemplo
 *  (`dadosDeExemplo`, `regulamentoDeExemplo`) escritos com os modelos em uso
 *  hoje (`modelos`).
 *
 *  **Um contrato leva o regulamento anexo**, como os contratos de verdade: o
 *  de uma casa de exemplo do mesmo tipo, com o modelo do regulamento em uso.
 *  Sem ele o anexo dizia que falta, e quem vem ver o seu modelo ficava a achar
 *  que o modelo é que tinha a falta. A entidade gestora é a da organização, e
 *  não a de exemplo: é assim que os contratos dela vão sair.
 *
 *  `null` só num lugar do regulamento sem casa de exemplo desse regime no seed,
 *  e então não há nada para mostrar. */
export type ExemploDoModelo =
  | { documento: "contrato"; contrato: ContratoParaPdf }
  | { documento: "regulamento"; fonte: FonteComModelos };

export function exemploDoModelo(lugar: LugarDoModelo, modelos: ModelosEmUso, org: DaOrganizacao): ExemploDoModelo | null {
  const def = definicaoDoLugar(lugar);
  const nome = nomeDoPdfDoExemplo(def);
  if (def.documento === "regulamento") {
    const fonte = regulamentoDaOrganizacao(lugar, org);
    return fonte ? { documento: "regulamento", fonte: { ...fonte, modelos } } : null;
  }
  const regulamento = regulamentoDaOrganizacao(lugarDoRegulamento(def.unidade), org) ?? undefined;
  return {
    documento: "contrato",
    contrato: { dados: { ...dadosDeExemplo(lugar, org.entidadeGestora), modelos }, nome, regulamento },
  };
}

/** Quem gera o PDF do exemplo, para o `BotaoDoPdf`. */
export function gerarExemplo(exemplo: ExemploDoModelo): () => Promise<Blob> {
  return exemplo.documento === "contrato" ? () => pdfDoContrato(exemplo.contrato) : () => pdfDoRegulamento(exemplo.fonte);
}

/** "Modelo de contrato - Quarto, 1 arrendatário", "Modelo do regulamento -
 *  Casa inteira": o nome do ficheiro e o título do separador. Com hífen, pela
 *  razão do `nomeDoFicheiroDoContrato`. */
export const nomeDoPdfDoExemplo = (def: DefinicaoDoLugar) =>
  `${def.documento === "contrato" ? "Modelo de contrato" : "Modelo do regulamento"} - ${nomeNaSeccao(def)}`;

/* --- O modelo em uso ------------------------------------------------------------- */

/** A verificação do modelo próprio em uso num lugar, para a linha dele dizer o
 *  que os documentos gerados com ele vão ter por preencher. O texto pode ainda
 *  estar a chegar da base. */
export type VerificacaoDoEmUso =
  | { estado: "pronto"; verificacao: VerificacaoDoModelo }
  | { estado: "aCarregar" }
  | { estado: "perdido" };

export function verificacaoDoEmUso(lugar: LugarDoModelo, modelo: ModeloProprio): VerificacaoDoEmUso {
  const texto = textoDaVersao(lugar, modelo.versao);
  if (texto.estado === "pronto") return { estado: "pronto", verificacao: verificarModelo(lugar, texto.texto) };
  return { estado: texto.estado };
}

/** "a renda, o NIF do senhorio e a caução". */
const juntarComE = (partes: readonly string[]) =>
  (partes.length <= 1 ? partes.join("") : `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}`);

/** O aviso da linha de um modelo próprio em uso, ou `null` quando o modelo se
 *  lê sem avisos. Ao carregar disse-se tudo, uma marca de cada vez; aqui fica o
 *  que não deixa de ser verdade enquanto o modelo estiver em uso — as marcas
 *  que ficam por preencher travam os contratos, e o que ele não escreve não se
 *  escreve —, para não se esquecer depois de fechado o pop-up. */
export function avisoDoModeloEmUso(def: DefinicaoDoLugar, v: VerificacaoDoModelo): string | null {
  const partes: string[] = [];
  const n = v.desconhecidas.length;
  if (n > 0) {
    const quais = n === 1 ? "Uma marca que a app não conhece fica" : `${n} marcas que a app não conhece ficam`;
    partes.push(def.documento === "contrato"
      ? `${quais} por preencher, e os contratos gerados com este modelo não seguem para assinatura.`
      : `${quais} por preencher no regulamento de todas as casas, e os contratos a que ele vai anexo não seguem `
        + "para assinatura.");
  }
  if (v.essenciaisEmFalta.length > 0) {
    partes.push(`Não escreve ${juntarComE(v.essenciaisEmFalta.map((e) => e.diz))}.`);
  }
  return partes.length > 0 ? partes.join(" ") : null;
}

/* --- Ao carregar ------------------------------------------------------------------ */

/** Uma marca do texto como lá estava escrita: com as chavetas, e as que não
 *  fecham tal e qual (`marcasPorFechar` já as dá com elas). */
export const comoSeEscreveu = (m: Pick<MarcaNoTexto, "nome">) =>
  (m.nome.startsWith("{{") || m.nome.startsWith("}}") ? m.nome : `{{${m.nome}}}`);

/** Onde está um problema, para quem o vai procurar no ficheiro. Num Markdown, a
 *  linha, que é a do ficheiro; num Word, só o trecho: a linha é a do Markdown
 *  em que ele se converteu, que o Word não mostra, e um número que não se
 *  encontra é pior do que nenhum. */
export const ondeNoFicheiro = (formato: "md" | "docx", onde: { linha: number; trecho: string }) =>
  (formato === "md" ? `Linha ${onde.linha}: ${onde.trecho}` : `No texto: ${onde.trecho}`);

/** O veredicto da verificação, por cima dos pormenores: se se guarda, e com
 *  quê. O tom é o de um componente de estado, e o título di-lo por palavras. */
export type Veredicto = { tom: "danger" | "warning" | "success"; titulo: string; texto: string };

export function veredictoDaVerificacao(def: DefinicaoDoLugar, v: VerificacaoDoModelo): Veredicto {
  const documentos = def.documento === "contrato" ? "contrato gerado" : "regulamento escrito";
  if (!v.podeGuardar) {
    const um = v.erros.length === 1;
    return {
      tom: "danger",
      titulo: "Não se pode guardar",
      texto: `${um ? "O bloco de baixo não se lê" : `Os ${v.erros.length} blocos de baixo não se lêem`}, e cada `
        + `${documentos} com este modelo ficava com o marcador à vista. ${um ? "Corrija-o" : "Corrija-os"} no ficheiro `
        + "e carregue-o outra vez.",
    };
  }
  const marcas = contagem(v.conhecidas.length, "marca", "marcas");
  const avisos = v.desconhecidas.length + v.essenciaisEmFalta.length;
  if (avisos > 0) {
    return {
      tom: "warning",
      titulo: `Pode guardar-se, com ${contagem(avisos, "aviso", "avisos")}`,
      texto: `A app preenche ${v.conhecidas.length === 1 ? "uma marca" : marcas} deste modelo. O que está em baixo fica `
        + "por preencher ou não se escreve: confira antes de guardar.",
    };
  }
  return {
    tom: "success",
    titulo: "Pronto a guardar",
    texto: `A app preenche ${v.conhecidas.length === 1 ? "a única marca" : `as ${marcas}`} deste modelo, e ele escreve `
      + "tudo o que é essencial.",
  };
}

/** O que acontece depois de guardar, dito antes de se carregar no botão. */
export function depoisDeGuardar(def: DefinicaoDoLugar): string {
  return def.documento === "contrato"
    ? "Guardado, passa a ser o modelo deste lugar: os contratos gerados a partir de agora escrevem-se com ele. Os que "
      + "já foram gerados continuam com o texto com que se geraram."
    : `Guardado, passa a ser o regulamento de todas as casas ${def.unidade === "quarto" ? "arrendadas por quartos" : "arrendadas inteiras"}: `
      + "a ligação de cada uma mostra-o logo, e os contratos gerados a partir de agora levam-no anexo. Os que já foram "
      + "gerados continuam com o texto com que se geraram.";
}

/* --- A lista das marcas -------------------------------------------------------------- */

/** O que um "Copiar" põe na área de transferência: a marca tal como se escreve.
 *  Num bloco, a abertura e o fecho em linhas próprias, que é como os dois
 *  documentos os lêem — cada marcador num parágrafo só dele —, e colado no
 *  Word ficam já em dois parágrafos, com o conteúdo a escrever entre eles. */
export const paraCopiar = (m: MarcaNaLista) => (m.bloco ? m.marca.replace(/\s*…\s*/, "\n") : m.marca);
