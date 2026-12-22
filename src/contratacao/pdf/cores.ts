/** As cores do contrato em PDF, lidas dos tokens.
 *
 *  **Só tokens de paleta**, os primitivos do `tokens.css` que nenhum tema
 *  redefine: um gestor com o computador em modo escuro tem de receber o mesmo
 *  PDF que um em modo claro, e os semânticos (`--o-border`, `--o-warning-soft`,
 *  `--o-warning-text`…) mudam de valor no tema escuro.
 *
 *  Dois papéis da folha do ecrã não têm token de paleta fixo, porque no ecrã são
 *  transparências sobre o vidro: o filete do cabeçalho e dos separadores
 *  (`--o-border`, a tinta a 10 %) e o fundo das faltas (`--o-warning-soft`, o
 *  âmbar a 13 %). Aqui são essas mesmas cores, nas mesmas proporções do tema
 *  claro, já misturadas com o branco do papel: no PDF não há nada por trás da
 *  folha, e uma cor opaca não depende de o leitor de PDF saber compor
 *  transparências.
 *
 *  Sem a biblioteca: o índice dos ecrãs lê-as no browser, e o script de
 *  verificação lê-as do `tokens.css`, em Node. */

export type CoresDoPdf = {
  /** O texto corrido e as linhas de assinatura: `--o-ink-900`. */
  tinta: string;
  /** O título do contrato e as secções: `--o-violet-700`. */
  titulo: string;
  /** A linha que acompanha o título, o "Hooses" dos modelos de quarto:
   *  `--o-violet-500`. */
  subtitulo: string;
  /** Os títulos das cláusulas e as ligações: `--o-violet-600`. */
  clausula: string;
  /** O filete por baixo do logótipo e os separadores: `--o-ink-900` a 10 %
   *  sobre `--o-white`, o `--o-border` do tema claro. */
  filete: string;
  /** O texto de uma falta: `--o-amber-700`, o `--o-warning-text` do tema
   *  claro. */
  falta: string;
  /** O fundo de uma falta: `--o-amber-500` a 13 % sobre `--o-white`, o
   *  `--o-warning-soft` do tema claro. */
  fundoDaFalta: string;
  /** "Página N de M": `--o-ink-300`, a tinta clara do rodapé da folha. */
  rodape: string;
};

/** Os tokens que o PDF lê, para quem os quiser ir buscar a outro lado. */
export const TOKENS_DO_PDF = [
  "--o-ink-900", "--o-ink-300", "--o-violet-500", "--o-violet-600", "--o-violet-700",
  "--o-amber-500", "--o-amber-700", "--o-white",
] as const;

export type TokenDoPdf = (typeof TOKENS_DO_PDF)[number];

/* As proporções das duas transparências do tema claro, no `tokens.css`:
   `--o-border: rgba(19, 16, 50, 0.10)`, que é a `--o-ink-900`, e
   `--o-warning-soft: rgba(176, 122, 34, 0.13)`, que é o `--o-amber-500`. */
const OPACIDADE_DO_FILETE = 0.1;
const OPACIDADE_DO_FUNDO_DA_FALTA = 0.13;

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

function canais(hex: string): [number, number, number] {
  const h = hex.slice(1);
  const completo = h.length === 3 ? [...h].map((c) => c + c).join("") : h;
  return [0, 2, 4].map((i) => parseInt(completo.slice(i, i + 2), 16)) as [number, number, number];
}

/** `cor` com a opacidade dada, pousada sobre `fundo`, já opaca. */
function sobre(cor: string, fundo: string, opacidade: number): string {
  const [a, b] = [canais(cor), canais(fundo)];
  return `#${a.map((c, i) => Math.round(c * opacidade + b[i] * (1 - opacidade)).toString(16).padStart(2, "0")).join("")}`;
}

/** As cores do PDF, a partir de quem sabe ler um token: no browser, o
 *  `getComputedStyle` da raiz; no script, o `tokens.css`.
 *
 *  Um token que não venha, ou que não seja uma cor, é um erro, e o PDF não se
 *  gera: um contrato com cores inventadas por omissão era pior do que um aviso
 *  de que não foi possível gerá-lo. */
export function coresDoPdf(ler: (token: TokenDoPdf) => string): CoresDoPdf {
  const cor = (token: TokenDoPdf) => {
    const valor = ler(token).trim();
    if (!HEX.test(valor)) {
      throw new Error(`O token ${token} não traz uma cor (${valor || "vazio"}), e o PDF não se gera sem ela.`);
    }
    return valor.toLowerCase();
  };
  const papel = cor("--o-white");
  return {
    tinta: cor("--o-ink-900"),
    titulo: cor("--o-violet-700"),
    subtitulo: cor("--o-violet-500"),
    clausula: cor("--o-violet-600"),
    filete: sobre(cor("--o-ink-900"), papel, OPACIDADE_DO_FILETE),
    falta: cor("--o-amber-700"),
    fundoDaFalta: sobre(cor("--o-amber-500"), papel, OPACIDADE_DO_FUNDO_DA_FALTA),
    rodape: cor("--o-ink-300"),
  };
}
