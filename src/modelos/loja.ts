import { data, isoLocal } from "../lib/formato";
import { criarLojaDaBase, lerOrganizacaoAtiva, lerTodas } from "../lib/lojaDaBase";
import { erroDaBase, ligacao } from "../lib/supabase";
import { DESDE_O_IMPOSTO_DO_SELO, MARCA_DO_IMPOSTO_DO_SELO } from "../contratacao/impostoDoSelo";
import type { ProblemaNoModelo } from "./estrutura";
import { errosDaEstrutura, marcasNoTexto } from "./estrutura";
import type { EstadoDosModelosGuardado, ModeloProprio, VersaoGuardada } from "./guardados";
import { MODELOS_VAZIOS, registarLeitorDosModelos } from "./guardados";
import type { LugarDoModelo, ModelosEmUso } from "./lugares";
import { LUGARES, eLugar, lugarDoContrato, lugarDoRegulamento } from "./lugares";

export type { ModeloProprio } from "./guardados";

/** Os modelos próprios da organização: onde se guardam e como se lêem.
 *
 *  Decidido pelo Bruno a 11 de outubro de 2026 (caderno
 *  `docs/cadernos/2026-10-11-modelos-e-importar-contrato.md`): cada organização
 *  pode pôr o seu modelo em cada um dos oito lugares (`lugares.ts`) — os seis
 *  de contrato (os quatro de pessoas e, desde 11 de novembro de 2026, os dois de
 *  uma empresa arrendatária) e os dois do regulamento —, e o que não trocar fica
 *  com o da Hooses. O documento e o regulamento perguntam aqui primeiro
 *  (`escolherModelo`, em `contratacao/documento.ts`, e `modeloDoRegulamento`,
 *  em `contratacao/regulamento.ts`).
 *
 *  **Versões, e não um texto por lugar.** Cada modelo carregado é uma versão
 *  nova do seu lugar, com número próprio, e um rascunho gerado fixa as que
 *  estavam em uso nesse instante (`RascunhoDeContrato.modelos`): um contrato
 *  gerado não muda de texto quando a organização troca o modelo. As versões não
 *  mudam de texto nem se apagam: a que se carregar a seguir é outra.
 *
 *  **Onde se guarda: na base de dados**, desde a fase 3 da passagem ao servidor
 *  (migração `20261012214624_modelos_e_assinaturas.sql`): as versões, com o
 *  texto, em `modelos_proprios`, e a de cada lugar em uso em `modelos_em_uso`, da
 *  organização em que se está, em memória (`lib/lojaDaBase.ts`). Guardar é uma
 *  chamada só (`guardar_modelo_proprio`), que dá o número seguinte do lugar e põe
 *  a versão em uso. Um inquilino lê os modelos da organização onde mora, que
 *  escrevem o regulamento da casa dele; a ligação pública do regulamento recebe o
 *  da casa com ela (`regulamento_da_casa`). As formas e os modelos em uso hoje
 *  vivem em `guardados.ts`, que os rascunhos importam sem arrastar a base. */

const chaveDaVersao = (lugar: LugarDoModelo, versao: number) => `${lugar}@${versao}`;

const metadados = ({ texto: _texto, ...modelo }: VersaoGuardada): ModeloProprio => modelo;

const loja = criarLojaDaBase<EstadoDosModelosGuardado>({
  nome: "modelos",
  vazio: MODELOS_VAZIOS,
  tabelas: [{ tabela: "modelos_proprios" }, { tabela: "modelos_em_uso" }],
  carregar: async (organizacao) => {
    const base = ligacao();
    const [linhas, emUsoLidas] = await Promise.all([
      lerTodas((de, ate) => base.from("modelos_proprios").select("*").eq("organizacao_id", organizacao)
        .order("lugar").order("versao").range(de, ate)),
      lerTodas((de, ate) => base.from("modelos_em_uso").select("*").eq("organizacao_id", organizacao)
        .order("lugar").range(de, ate)),
    ]);
    const versoes: VersaoGuardada[] = [];
    const ultimas: ModelosEmUso = {};
    for (const l of linhas) {
      if (!eLugar(l.lugar) || (l.formato !== "md" && l.formato !== "docx")) continue;
      versoes.push({
        lugar: l.lugar, versao: l.versao, ficheiro: l.ficheiro, formato: l.formato, carregadoEm: l.carregado_em,
        caracteres: l.caracteres, texto: l.texto,
      });
      ultimas[l.lugar] = Math.max(ultimas[l.lugar] ?? 0, l.versao);
    }
    const emUso: ModelosEmUso = {};
    for (const e of emUsoLidas) if (eLugar(e.lugar)) emUso[e.lugar] = e.versao;
    return { emUso, ultimas, versoes };
  },
});

registarLeitorDosModelos(() => loja.ler().emUso);

/** O que os ecrãs lêem: o modelo em uso em cada lugar, e se os textos já estão
 *  todos à mão. Um objeto novo de cada vez que algo muda, para o
 *  `useSyncExternalStore`. */
export type EstadoDosModelos = {
  /** O modelo próprio em uso em cada lugar, ou `null`: fica o da Hooses. */
  emUso: Record<LugarDoModelo, ModeloProprio | null>;
  /** Se os textos estão à mão. Chegam com a organização, todos de uma vez: é
   *  `true` assim que a loja os leu. */
  textosProntos: boolean;
};

let lido: EstadoDosModelosGuardado | null = null;
let instantaneo: EstadoDosModelos = contar(MODELOS_VAZIOS);

function contar(estado: EstadoDosModelosGuardado): EstadoDosModelos {
  const emUso = Object.fromEntries(LUGARES.map(({ lugar }) => {
    const versao = estado.emUso[lugar];
    const v = versao ? estado.versoes.find((x) => x.lugar === lugar && x.versao === versao) : undefined;
    return [lugar, v ? metadados(v) : null];
  })) as Record<LugarDoModelo, ModeloProprio | null>;
  return { emUso, textosProntos: true };
}

/* O instantâneo acompanha a loja: o mesmo objeto enquanto ela não mudar. */
function atual(): EstadoDosModelos {
  const estado = loja.ler();
  if (estado !== lido) {
    lido = estado;
    instantaneo = contar(estado);
  }
  return instantaneo;
}

/** Os textos já chegam com a organização. Fica para quem gera um PDF esperar
 *  por eles como antes (`pdf/index.ts`): resolve logo. */
export function carregarTextos(): Promise<void> {
  return Promise.resolve();
}

/* --- Ler ------------------------------------------------------------------------ */

/** Os modelos em uso em cada lugar, num componente: volta a desenhar quem o usa
 *  quando um modelo se troca, aqui ou noutro aparelho. **Quem conta as faltas de
 *  um documento num `useMemo` (`faltasDoContratoComOAnexo`) põe isto nas
 *  dependências.** */
export function useModelosDaOrganizacao(): EstadoDosModelos {
  loja.use();
  return atual();
}

/** O mesmo, fora de um componente. */
export const lerModelosDaOrganizacao = (): EstadoDosModelos => atual();

/** Os modelos em uso agora, na organização em que se está: o que um rascunho
 *  fixa ao gerar-se. */
export const modelosEmUsoAgora = (): ModelosEmUso => ({ ...loja.ler().emUso });

/** O modelo próprio em uso num lugar, ou `null` quando o lugar tem o da Hooses. */
export const modeloProprioEmUso = (lugar: LugarDoModelo): ModeloProprio | null => atual().emUso[lugar];

/** Se o lugar escreve com o modelo da Hooses — hoje, ou, com `fixados`, no
 *  rascunho que os fixou ao gerar-se. É o que os ecrãs perguntam antes de
 *  mostrar o que só o texto da Hooses tem: a caixa "Juntar ao Anexo II a cópia
 *  do certificado energético" e os avisos do prazo e da caução dos modelos
 *  (`avisosDoModelo`, em `contratacao/preparacao.ts`). */
export function eModeloDaHooses(lugar: LugarDoModelo, fixados?: ModelosEmUso): boolean {
  return (fixados ?? loja.ler().emUso)[lugar] === undefined;
}

/** O mesmo, para o contrato de uma unidade. **Sem `titulares`** — no "Novo
 *  contrato", antes do passo deles —, se algum dos dois lugares desse tipo é o
 *  da Hooses: a caixa do certificado aparece, e só conta se o contrato acabar
 *  por se escrever com ele. **Com `empresa`**, o lugar é um só, o da empresa
 *  arrendatária desse tipo, saibam-se ou não os residentes: o número deles não
 *  escolhe o modelo. */
export function contratoComModeloDaHooses(
  unidade: "quarto" | "casa",
  titulares?: number,
  fixados?: ModelosEmUso,
  empresa = false,
): boolean {
  return lugaresDoContrato(unidade, titulares, empresa).some((lugar) => eModeloDaHooses(lugar, fixados));
}

/* Os lugares de contrato onde uma unidade se pode escrever: com uma empresa, o
   dela; com os titulares sabidos, o do número deles; sem eles, os dois. */
function lugaresDoContrato(unidade: "quarto" | "casa", titulares: number | undefined, empresa: boolean): LugarDoModelo[] {
  if (empresa) return [lugarDoContrato(unidade, 0, true)];
  if (titulares !== undefined && titulares > 0) return [lugarDoContrato(unidade, titulares)];
  return [lugarDoContrato(unidade, 1), lugarDoContrato(unidade, 2)];
}

/** Se o contrato de uma unidade escreve o imposto do selo a cargo do
 *  arrendatário (`contratacao/impostoDoSelo.ts`): os seis modelos da Hooses
 *  escrevem-no (3.8 no quarto, 17.3 na casa inteira, e os dois da empresa
 *  arrendatária a cargo dela); um modelo próprio, se o texto tiver a marca
 *  `{{IMPOSTO_DO_SELO}}`. É o que os ecrãs das condições
 *  perguntam antes de mostrar o valor: um contrato que não o refere não o cobra.
 *  Sem `titulares`, como o `contratoComModeloDaHooses`, basta um dos dois
 *  lugares do tipo, e com `empresa` o lugar dela; com `fixados`, os modelos que
 *  o rascunho fixou ao gerar-se.
 *  Com `geradoEm`, um rascunho gerado antes de os modelos da Hooses o
 *  escreverem (`DESDE_O_IMPOSTO_DO_SELO`) enviou um contrato sem ele. */
export function contratoEscreveOImpostoDoSelo(
  unidade: "quarto" | "casa",
  titulares?: number,
  fixados?: ModelosEmUso,
  geradoEm?: string,
  empresa = false,
): boolean {
  return lugaresDoContrato(unidade, titulares, empresa).some((lugar) => {
    const versao = (fixados ?? loja.ler().emUso)[lugar];
    if (versao === undefined) return !geradoEm || geradoEm >= DESDE_O_IMPOSTO_DO_SELO;
    const texto = textoDaVersao(lugar, versao);
    return texto.estado === "pronto" && marcasNoTexto(texto.texto).some((m) => m.nome.split("@")[0] === MARCA_DO_IMPOSTO_DO_SELO);
  });
}

/** O mesmo, para o regulamento de uma casa deste regime, ou do contrato de uma
 *  unidade deste tipo. */
export const regulamentoComModeloDaHooses = (
  unidadeOuRegime: "quarto" | "casa" | "quartos" | "inteira",
  fixados?: ModelosEmUso,
) => eModeloDaHooses(lugarDoRegulamento(unidadeOuRegime), fixados);

/** "Modelo da Hooses", ou "Modelo próprio · contrato-quarto.docx · carregado a
 *  11 Out 2026": o que as Definições escrevem de cada lugar. */
export function descricaoDoLugar(lugar: LugarDoModelo): string {
  const modelo = modeloProprioEmUso(lugar);
  return modelo ? `Modelo próprio · ${modelo.ficheiro} · carregado a ${data(modelo.carregadoEm)}` : "Modelo da Hooses";
}

/** O texto de uma versão, como o documento o pede:
 *    `pronto`     o texto está aqui;
 *    `aCarregar`  a organização ainda não chegou da base;
 *    `perdido`    a versão não é desta organização — um rascunho que a fixou
 *                 numa organização e se abre noutra não acontece, mas não se
 *                 escreve com outro texto.
 *  `modelo` é a descrição da versão, quando está cá. */
export type TextoDaVersao =
  | { estado: "pronto"; texto: string; modelo: ModeloProprio }
  | { estado: "aCarregar"; modelo: ModeloProprio }
  | { estado: "perdido"; modelo?: ModeloProprio };

export function textoDaVersao(lugar: LugarDoModelo, versao: number): TextoDaVersao {
  const v = loja.ler().versoes.find((x) => x.lugar === lugar && x.versao === versao);
  if (!v) return { estado: "perdido" };
  return { estado: "pronto", texto: v.texto, modelo: metadados(v) };
}

/* --- Guardar -------------------------------------------------------------------- */

/** O que se guarda: o lugar, o nome do ficheiro e o texto já em Markdown — o de
 *  um `.md` tal como veio, o de um `.docx` depois de convertido
 *  (`converterWord`, em `word.ts`). Quem carrega mostra antes os avisos da
 *  verificação (`verificarModelo`, em `verificar.ts`), que não impedem. */
export type PedidoDeModelo = {
  lugar: LugarDoModelo;
  ficheiro: string;
  formato: "md" | "docx";
  texto: string;
};

export type GuardaDoModelo =
  | { ok: true; modelo: ModeloProprio }
  /** `erros` quando a recusa é da estrutura do modelo: os blocos que não se
   *  lêem, um a um, com a linha. */
  | { ok: false; razao: string; erros?: ProblemaNoModelo[] };

/** O maior texto que a base aceita, em caracteres: um contrato que veio de um
 *  Word tem de trinta a sessenta mil. */
const MAXIMO_DE_CARACTERES = 500_000;

const SEM_ORGANIZACAO = "Os dados da organização ainda não chegaram. Tente outra vez daqui a pouco.";

/** Guarda um modelo próprio num lugar, como versão nova, e põe-no em uso: os
 *  contratos e os regulamentos que se gerarem a seguir escrevem-se com ele; os
 *  rascunhos já gerados continuam com o que fixaram.
 *
 *  **Recusa-se um modelo cujos blocos não se leiam** (`errosDaEstrutura`), com
 *  os erros um a um: guardado, deixava por preencher o marcador em todos os
 *  contratos gerados com ele. As marcas que a app não conhece e as essenciais
 *  que faltam não impedem — o texto é do cliente —, e quem carrega já as mostrou
 *  (`verificarModelo`).
 *
 *  Nunca rejeita: a recusa vem com a razão, por palavras. */
export async function guardarModeloProprio(pedido: PedidoDeModelo, agora = new Date()): Promise<GuardaDoModelo> {
  const texto = pedido.texto.replace(/\r\n?/g, "\n");
  if (!texto.trim()) return { ok: false, razao: "O ficheiro não tem texto nenhum." };
  if (texto.length > MAXIMO_DE_CARACTERES) {
    return { ok: false, razao: "O modelo é grande de mais: passa dos quinhentos mil caracteres." };
  }
  const erros = errosDaEstrutura(pedido.lugar, texto);
  if (erros.length > 0) {
    return {
      ok: false,
      razao: erros.length === 1
        ? `O modelo não se guardou: ${erros[0].frase}`
        : `O modelo não se guardou: há ${erros.length} blocos que não se lêem. O primeiro: ${erros[0].frase}`,
      erros,
    };
  }
  const organizacao = lerOrganizacaoAtiva()?.id;
  if (!organizacao) return { ok: false, razao: SEM_ORGANIZACAO };
  const modelo: Omit<ModeloProprio, "versao"> = {
    lugar: pedido.lugar,
    ficheiro: (pedido.ficheiro.trim() || "Modelo próprio").slice(0, 300),
    formato: pedido.formato,
    carregadoEm: isoLocal(agora),
    caracteres: texto.length,
  };
  try {
    const { data: versao, error } = await ligacao().rpc("guardar_modelo_proprio", {
      organizacao,
      lugar_do_modelo: modelo.lugar,
      nome_do_ficheiro: modelo.ficheiro,
      formato_do_ficheiro: modelo.formato,
      texto_do_modelo: texto,
      quando: modelo.carregadoEm,
    });
    if (error || typeof versao !== "number") return { ok: false, razao: erroDaBase(error) };
    const guardado: ModeloProprio = { ...modelo, versao };
    loja.mudar((estado) => ({
      emUso: { ...estado.emUso, [modelo.lugar]: versao },
      ultimas: { ...estado.ultimas, [modelo.lugar]: Math.max(estado.ultimas[modelo.lugar] ?? 0, versao) },
      versoes: [...estado.versoes.filter((v) => chaveDaVersao(v.lugar, v.versao) !== chaveDaVersao(modelo.lugar, versao)),
        { ...guardado, texto }],
    }));
    return { ok: true, modelo: guardado };
  } catch (causa) {
    return { ok: false, razao: erroDaBase(causa) };
  }
}

/** O lugar volta ao modelo da Hooses. A versão própria que lá estava fica
 *  guardada: os rascunhos que a fixaram continuam a escrever-se com ela. */
export async function voltarAoModeloDaHooses(lugar: LugarDoModelo): Promise<{ ok: true } | { ok: false; razao: string }> {
  const organizacao = lerOrganizacaoAtiva()?.id;
  if (!organizacao) return { ok: false, razao: SEM_ORGANIZACAO };
  if (loja.ler().emUso[lugar] === undefined) return { ok: true };
  try {
    const { error } = await ligacao().from("modelos_em_uso").delete()
      .eq("organizacao_id", organizacao).eq("lugar", lugar);
    if (error) return { ok: false, razao: erroDaBase(error) };
  } catch (causa) {
    return { ok: false, razao: erroDaBase(causa) };
  }
  loja.mudar((estado) => {
    const emUso = { ...estado.emUso };
    delete emUso[lugar];
    return { ...estado, emUso };
  });
  return { ok: true };
}
