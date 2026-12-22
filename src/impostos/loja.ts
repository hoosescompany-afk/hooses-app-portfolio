import { criarLojaDaBase } from "../lib/lojaDaBase";
import { erroDaBase, ligacao } from "../lib/supabase";
import { lerPercentagem, taxa } from "../comissao/loja";

/** Os impostos do senhorio que os Relatórios descontam (caderno
 *  `docs/cadernos/2026-10-30-impostos-e-media.md`, decisões 1 a 3).
 *
 *  **O imposto sobre as rendas é uma percentagem da organização**, 10 % por
 *  omissão, que a gestão muda nas Definições (`SeccaoDosImpostos`). Os Relatórios
 *  contam-no sobre a mesma base da comissão de gestão (as rendas habitacionais
 *  cobradas e as cauções retidas como renda), no mês da renda. O imposto do selo
 *  dos contratos novos não se escreve: é a verba 2, 10 % da renda, e conta-se
 *  sozinho (`gestao/relatorios.ts`).
 *
 *  **Guarda-se na base**, numa coluna da organização (`imposto_sobre_rendas`),
 *  escrita como a percentagem da comissão: o mesmo grant de coluna e a mesma
 *  política de update (migração `20261103152920_imposto_sobre_rendas.sql`).
 *
 *  **Numa loja própria, e não na carga da comissão**, embora seja a mesma linha:
 *  é o imposto do senhorio, e não o que a gestão lhe cobra, e os Relatórios
 *  recebem-no à parte, com o seu tipo; a loja da comissão lê também as próprias
 *  de cada casa e de cada senhorio, e fica com o que é dela. O custo é uma
 *  leitura de uma coluna da mesma linha, ao entrar e quando a linha muda. As
 *  palavras e a leitura do campo são as da comissão (`taxa`, `lerPercentagem`),
 *  para a folha recusar o mesmo. */

export type Impostos = {
  /** O imposto sobre as rendas, de 0 a 100, com duas casas decimais no máximo. */
  sobreRendas: number;
};

/** O que vale sem nada guardado: 10 %, a taxa que o Bruno paga hoje. */
export const IMPOSTOS_POR_OMISSAO: Impostos = { sobreRendas: 10 };

/** Os códigos de uma coluna que não existe: o do Postgres, que o PostgREST
 *  passa numa leitura, e o do PostgREST, quando a coluna não está na cache dele. */
const COLUNA_QUE_NAO_EXISTE = new Set(["42703", "PGRST204"]);

const loja = criarLojaDaBase<Impostos>({
  nome: "impostos",
  vazio: IMPOSTOS_POR_OMISSAO,
  tabelas: [{ tabela: "organizacoes", coluna: "id" }],
  carregar: async (organizacao) => {
    const { data, error } = await ligacao().from("organizacoes").select("imposto_sobre_rendas").eq("id", organizacao).maybeSingle();
    /* Uma base sem a coluna (a migração ainda por aplicar) fica com a de
       omissão: a loja carrega-se em todas as sessões, também nas dos
       inquilinos, e um erro aqui punha a app inteira em "Sem ligação ao
       servidor". A folha das Definições é que não grava, e diz a razão. */
    if (error && COLUNA_QUE_NAO_EXISTE.has(error.code ?? "")) return IMPOSTOS_POR_OMISSAO;
    if (error) throw new Error(erroDaBase(error));
    /* Um inquilino não lê a linha da organização: fica com a de omissão, que
       nenhuma página dele mostra. */
    if (!data) return IMPOSTOS_POR_OMISSAO;
    const valor = Number(data.imposto_sobre_rendas);
    return { sobreRendas: Number.isFinite(valor) && valor >= 0 && valor <= 100 ? valor : IMPOSTOS_POR_OMISSAO.sobreRendas };
  },
});

/** Os impostos, agora. */
export const lerImpostos = () => loja.ler();

/** Os impostos, e um novo render sempre que mudam, neste aparelho ou noutro. */
export function useImpostos(): Impostos {
  return loja.use();
}

/** "Imposto sobre as rendas (10 %)". */
export const rotuloDoImpostoSobreRendas = (i: Impostos) => `Imposto sobre as rendas (${taxa(i.sobreRendas)})`;

/** A razão de o campo não servir, com as palavras da folha; `null` quando
 *  serve. As mesmas regras da comissão: de 0 a 100, duas casas decimais. */
export function problemaDoImpostoSobreRendas(texto: string): string | null {
  if (texto.trim() === "") return "Escreva a percentagem do imposto. Sem imposto, escreva 0.";
  return lerPercentagem(texto) === null ? "Escreva um número de 0 a 100, com duas casas decimais no máximo." : null;
}

export type FeitoNosImpostos = { ok: true; frase: string } | { ok: false; razao: string };

const AINDA_NAO = "Os dados da organização ainda não chegaram. Tente outra vez daqui a pouco.";

/** O imposto sobre as rendas da organização, para todas as casas. */
export async function definirImpostoSobreRendas(texto: string): Promise<FeitoNosImpostos> {
  const percentagem = lerPercentagem(texto);
  if (percentagem === null) return { ok: false, razao: problemaDoImpostoSobreRendas(texto)! };
  const organizacao = loja.organizacao();
  if (!organizacao) return { ok: false, razao: AINDA_NAO };
  if (lerImpostos().sobreRendas === percentagem) return { ok: true, frase: "O imposto ficou como estava." };
  let guardado: number;
  try {
    /* Com o que a base gravou de volta: uma escrita que as regras de acesso não
       deixam passar não dá erro, muda zero linhas, e sem a linha devolvida a
       folha dizia que mudou e a memória ficava com uma taxa que a base não tem. */
    const { data, error } = await ligacao().from("organizacoes")
      .update({ imposto_sobre_rendas: percentagem }).eq("id", organizacao).select("imposto_sobre_rendas");
    if (error) return { ok: false, razao: erroDaBase(error) };
    if (data?.length !== 1) return { ok: false, razao: "Não foi possível mudar o imposto desta organização." };
    guardado = Number(data[0].imposto_sobre_rendas);
  } catch (causa) {
    return { ok: false, razao: erroDaBase(causa) };
  }
  loja.mudar((atual) => ({ ...atual, sobreRendas: Number.isFinite(guardado) ? guardado : percentagem }));
  return { ok: true, frase: "O imposto sobre as rendas mudou. Os relatórios passam a contá-lo assim, também nos meses que já passaram." };
}
