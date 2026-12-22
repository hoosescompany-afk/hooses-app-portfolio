/** Os lugares dos modelos de uma organização: onde cada uma pode pôr o seu
 *  modelo no sítio do da Hooses (caderno `docs/cadernos/2026-10-11-modelos-e-
 *  importar-contrato.md`, secção 1 e "O que muda a 12 de outubro de 2026").
 *
 *  **Oito lugares**: os seis de contrato — quarto com um e com dois
 *  titulares, casa inteira com um e com dois, e o quarto e a casa inteira com
 *  uma empresa arrendatária, os mesmos seis modelos da Hooses (`MODELOS`, em
 *  `contratacao/documento.ts`) — e os dois do
 *  regulamento, o de quarto e o de casa inteira (`MODELOS_DO_REGULAMENTO`, em
 *  `contratacao/regulamento.ts`). Cada lugar tem o modelo próprio da
 *  organização, ou nenhum, e então fica o da Hooses.
 *
 *  **Leve, e sem nada à volta**: só nomes e contas, para o importarem o
 *  documento, o regulamento, os rascunhos e a loja dos modelos sem que nenhum
 *  traga os outros. */

/** Os lugares de contrato têm os ids dos modelos da Hooses (`IdDoModelo`), que
 *  é o que eles são: o sítio de cada um. */
export type LugarDoContrato = "quarto-1" | "quarto-2" | "casa-1" | "casa-2" | "quarto-empresa" | "casa-empresa";
export type LugarDoRegulamento = "regulamento-quarto" | "regulamento-casa";
export type LugarDoModelo = LugarDoContrato | LugarDoRegulamento;

export type DefinicaoDoLugar = {
  lugar: LugarDoModelo;
  /** Como se diz numa frase, e como as Definições o escrevem: "Quarto, 1
   *  arrendatário", "Regulamento, casa inteira". */
  nome: string;
  documento: "contrato" | "regulamento";
  unidade: "quarto" | "casa";
  /** Só nos de contrato de pessoas: um ou dois arrendatários. */
  titulares?: 1 | 2;
  /** Só nos de contrato com uma empresa arrendatária (caderno
   *  `docs/cadernos/2026-11-11-empresa-arrendataria.md`): a empresa assina, e os
   *  titulares são os residentes que ela indica. */
  empresa?: true;
};

/** Pela ordem das Definições: os de contrato primeiro, os do regulamento a
 *  seguir, e em cada um o quarto antes da casa inteira. */
export const LUGARES: readonly DefinicaoDoLugar[] = [
  { lugar: "quarto-1", nome: "Quarto, 1 arrendatário", documento: "contrato", unidade: "quarto", titulares: 1 },
  { lugar: "quarto-2", nome: "Quarto, 2 arrendatários", documento: "contrato", unidade: "quarto", titulares: 2 },
  { lugar: "casa-1", nome: "Casa inteira, 1 arrendatário", documento: "contrato", unidade: "casa", titulares: 1 },
  { lugar: "casa-2", nome: "Casa inteira, 2 arrendatários", documento: "contrato", unidade: "casa", titulares: 2 },
  { lugar: "quarto-empresa", nome: "Quarto, empresa arrendatária", documento: "contrato", unidade: "quarto", empresa: true },
  { lugar: "casa-empresa", nome: "Casa inteira, empresa arrendatária", documento: "contrato", unidade: "casa", empresa: true },
  { lugar: "regulamento-quarto", nome: "Regulamento, quarto", documento: "regulamento", unidade: "quarto" },
  { lugar: "regulamento-casa", nome: "Regulamento, casa inteira", documento: "regulamento", unidade: "casa" },
];

export const LUGARES_DO_CONTRATO = LUGARES.filter((l) => l.documento === "contrato").map((l) => l.lugar) as LugarDoContrato[];
export const LUGARES_DO_REGULAMENTO = LUGARES.filter((l) => l.documento === "regulamento")
  .map((l) => l.lugar) as LugarDoRegulamento[];

export const eLugar = (x: unknown): x is LugarDoModelo => LUGARES.some((l) => l.lugar === x);

export const definicaoDoLugar = (lugar: LugarDoModelo): DefinicaoDoLugar => LUGARES.find((l) => l.lugar === lugar)!;

/** O lugar do contrato de uma unidade com tantos titulares: com mais de dois
 *  fica o de dois, como o documento sempre fez, e o documento diz que falta um
 *  modelo para os outros. Com uma empresa arrendatária, o lugar é o da empresa,
 *  tenha os residentes que tiver. */
export function lugarDoContrato(unidade: "quarto" | "casa", titulares: number, empresa = false): LugarDoContrato {
  if (empresa) return `${unidade}-empresa`;
  return `${unidade}-${titulares >= 2 ? 2 : 1}` as LugarDoContrato;
}

/** O lugar do regulamento que vai anexo a um contrato de uma unidade deste tipo,
 *  ou que se escreve para uma casa deste regime. */
export function lugarDoRegulamento(unidadeOuRegime: "quarto" | "casa" | "quartos" | "inteira"): LugarDoRegulamento {
  return unidadeOuRegime === "casa" || unidadeOuRegime === "inteira" ? "regulamento-casa" : "regulamento-quarto";
}

/** Os modelos próprios que estão em uso num momento: a versão do de cada lugar
 *  que o tem. **Um lugar que não está cá é o da Hooses.**
 *
 *  É também o que um rascunho fixa ao ser gerado (`RascunhoDeContrato.modelos`):
 *  a fotografia dos modelos da organização nesse instante, e não só os dois que
 *  ele usa, porque o rascunho não sabe de que tipo é a unidade dele — quem
 *  escolhe o lugar é o documento, pela unidade e pelos titulares. Presente e
 *  vazio quer dizer "gerado com os da Hooses"; ausente, "ainda não gerado", e
 *  então valem os de hoje. */
export type ModelosEmUso = Partial<Record<LugarDoModelo, number>>;

/** Lido do que veio de fora (o armazenamento, um rascunho guardado): só os
 *  lugares que existem e as versões que são inteiros positivos. O que não se
 *  perceber fica de fora, e esse lugar volta a ser o da Hooses. */
export function lerModelosEmUso(x: unknown): ModelosEmUso {
  if (typeof x !== "object" || x === null || Array.isArray(x)) return {};
  const saida: ModelosEmUso = {};
  for (const [lugar, versao] of Object.entries(x)) {
    if (eLugar(lugar) && typeof versao === "number" && Number.isInteger(versao) && versao > 0) saida[lugar] = versao;
  }
  return saida;
}
