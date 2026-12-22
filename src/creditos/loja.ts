import { ALFABETO_DAS_LIGACOES } from "../dados/seed";
import { lerDespesas } from "../despesas/loja";
import { data, diaEMes } from "../lib/formato";
import { criarLojaDaBase, lerTodas } from "../lib/lojaDaBase";
import { erroDaBase, ligacao } from "../lib/supabase";
import type { Database } from "../lib/tiposDaBase";
import { lerCredito, problemaDoFim, problemasDoCredito } from "./modelo";
import type { Credito, CreditoEscrito } from "./modelo";
import { creditoDaLinha, creditoParaLinha, mudancaDoCredito } from "./naBase";

/** Onde vivem os créditos de cada casa: na base, na tabela `creditos`, uma linha
 *  por crédito (caderno `docs/cadernos/2026-10-30-creditos.md`, decisão 8). É o
 *  dinheiro do senhorio, e só a gestão da organização o lê, como o investimento.
 *
 *  A organização inteira em memória (`lib/lojaDaBase.ts`), com o Realtime a trazer
 *  o que outro aparelho mudou. **Todos lêem daqui** (`lerCreditos`,
 *  `useCreditos`): a ficha da casa, as Despesas (as prestações calculadas) e os
 *  Relatórios, que nunca os lêem das Despesas.
 *
 *  **Cada acção escreve uma linha**, pela API, e por isso dois separadores a mexer
 *  em créditos diferentes não se pisam; e cada uma escreve só as colunas que muda
 *  ("Dar por terminado" só o fim), e a memória fica com a linha que a base
 *  devolve. As regras de `modelo.ts` correm antes, com as mesmas palavras dos
 *  campos, e a memória só muda depois de a base aceitar; nenhuma acção rejeita:
 *  uma recusa vem com a razão, por palavras.
 *
 *  **Um crédito novo traz o id da folha**, fixado ao abri-la (`novoIdDoCredito`),
 *  como os avisos e as facturas: carregar outra vez em "Acrescentar" depois de
 *  uma resposta perdida não o duplica. */

const loja = criarLojaDaBase<Credito[]>({
  nome: "creditos",
  vazio: [],
  tabelas: [{ tabela: "creditos" }],
  carregar: async (organizacao) => {
    const linhas = await lerTodas((de, ate) => ligacao().from("creditos").select("*").eq("organizacao_id", organizacao)
      .order("criado_em").order("id").range(de, ate));
    return linhas.map(creditoDaLinha);
  },
});

/** Os créditos de todas as casas da organização, agora. */
export const lerCreditos = () => loja.ler();

/** O mesmo, num componente, a desenhar outra vez quando muda. */
export const useCreditos = () => loja.use();

/* --- As acções ------------------------------------------------------------------------ */

export type Recusa = { ok: false; razao: string };
export type FeitoNoCredito = { ok: true; credito: Credito; frase: string } | Recusa;

const SEM_ORGANIZACAO = "Os dados da organização ainda não chegaram. Tente outra vez daqui a pouco.";
const JA_NAO_EXISTE = "Esse crédito já não existe: outra pessoa pode tê-lo apagado. Feche e abra a ficha da casa outra vez.";

/** `cr-` e oito símbolos ao acaso, do alfabeto das ligações (o da base). A
 *  folha fixa um ao abrir, e passa-o a `criarCredito`. */
export function novoIdDoCredito(): string {
  const bytes = new Uint8Array(8);
  globalThis.crypto.getRandomValues(bytes);
  return `cr-${Array.from(bytes, (b) => ALFABETO_DAS_LIGACOES[b % ALFABETO_DAS_LIGACOES.length]).join("")}`;
}

/** O primeiro problema da escrita, pela ordem dos campos. */
function primeiroProblema(e: CreditoEscrito, hoje: string): string | null {
  const p = problemasDoCredito(e, hoje);
  return p.nome ?? p.primeiraPrestacao ?? p.montante ?? p.prestacao ?? p.prazoEmMeses ?? p.taxaAnual ?? p.terminadoEm ?? null;
}

const JA_GUARDADO_DE_OUTRA_MANEIRA =
  "Este crédito já ficou guardado, com o que se escreveu da primeira vez. Feche a folha e mude-o na lista.";
const SEM_CONFIRMACAO =
  "Não foi possível confirmar se o crédito ficou guardado. Veja a lista dos créditos antes de o acrescentar outra vez.";

/** Se a linha da base é o crédito que se mandou: o que se escreve na folha e a
 *  casa. O dia em que nasceu não conta, que a base o devolve noutra escrita. */
const igualAoQueSeMandou = (l: Database["public"]["Tables"]["creditos"]["Row"], c: Credito) => {
  const b = creditoDaLinha(l);
  return b.casaId === c.casaId && b.nome === c.nome && b.primeiraPrestacao === c.primeiraPrestacao
    && b.montante === c.montante && b.prestacao === c.prestacao && b.prazoEmMeses === c.prazoEmMeses
    && b.taxaAnual === c.taxaAnual && b.terminadoEm === c.terminadoEm;
};

/** O crédito com este id, como a base o tem; `null` quando não está lá, e
 *  `undefined` quando não se sabe (a rede outra vez). */
async function naBase(id: string) {
  try {
    const { data: linha, error } = await ligacao().from("creditos").select("*").eq("id", id).maybeSingle();
    return error ? undefined : linha;
  } catch {
    return undefined;
  }
}

/** Acrescenta um crédito a uma casa, com o id que a folha fixou ao abrir
 *  (`novoIdDoCredito`). Uma recusa porque o id já existe, ou uma falha de rede
 *  depois de mandar, pergunta à base se a linha com esse id é a que se mandou:
 *  sendo, a criação está feita (a primeira chegou, e a resposta perdeu-se). */
export async function criarCredito(casaId: string, e: CreditoEscrito, hoje: string, id: string): Promise<FeitoNoCredito> {
  const razao = primeiroProblema(e, hoje);
  if (razao) return { ok: false, razao };
  const lido = lerCredito(e, hoje)!;
  const organizacao = loja.organizacao();
  if (!organizacao) return { ok: false, razao: SEM_ORGANIZACAO };
  const credito: Credito = { ...lido, id, casaId, criadoEm: new Date().toISOString() };
  const feito = (c: Credito): FeitoNoCredito => {
    loja.mudar((atual) => [...atual.filter((x) => x.id !== c.id), c]);
    return {
      ok: true,
      credito: c,
      frase: `${c.nome} entrou nos créditos da casa. As Despesas e os Relatórios contam-no desde a primeira prestação, a ${data(c.primeiraPrestacao)}.`,
    };
  };
  /* Depois de uma recusa pelo id repetido, ou de uma falha de rede: a linha que
     lá está diz se foi esta folha que a escreveu. */
  const conferir = async (recusa: string): Promise<FeitoNoCredito> => {
    const linha = await naBase(id);
    if (linha) return igualAoQueSeMandou(linha, credito) ? feito(creditoDaLinha(linha)) : { ok: false, razao: JA_GUARDADO_DE_OUTRA_MANEIRA };
    return { ok: false, razao: linha === undefined ? SEM_CONFIRMACAO : recusa };
  };
  try {
    const { error } = await ligacao().from("creditos").insert(creditoParaLinha(credito, organizacao));
    if (error) {
      const { code } = error as { code?: string };
      /* Sem código, a resposta não chegou: a base pode tê-la gravado. */
      if (code === "23505" || !code) return await conferir(erroDaBase(error));
      return { ok: false, razao: erroDaBase(error) };
    }
  } catch (causa) {
    return conferir(erroDaBase(causa));
  }
  return feito(credito);
}

/* Escreve uma mudança num crédito que já existe — só as colunas que se mandam —,
   e confere que a linha ainda lá estava: uma mudança numa linha que outro
   separador apagou não muda nada, e o Supabase não o diz. A memória fica com a
   linha que a base devolve. */
async function escrever(
  id: string,
  mudanca: Database["public"]["Tables"]["creditos"]["Update"],
  razaoDe: (erro: unknown) => string = erroDaBase,
): Promise<{ ok: true; credito: Credito } | Recusa> {
  try {
    const { data: linhas, error } = await ligacao().from("creditos").update(mudanca).eq("id", id).select("*");
    if (error) return { ok: false, razao: razaoDe(error) };
    if (!linhas || linhas.length === 0) return { ok: false, razao: JA_NAO_EXISTE };
    const credito = creditoDaLinha(linhas[0]);
    loja.mudar((atual) => atual.map((c) => (c.id === id ? credito : c)));
    return { ok: true, credito };
  } catch (causa) {
    return { ok: false, razao: razaoDe(causa) };
  }
}

/** Muda um crédito: o que se escreve vale também para os meses que já passaram,
 *  que as prestações contam-se e não se guardam. */
export async function mudarCredito(id: string, e: CreditoEscrito, hoje: string): Promise<FeitoNoCredito> {
  const razao = primeiroProblema(e, hoje);
  if (razao) return { ok: false, razao };
  const antes = loja.ler().find((c) => c.id === id);
  if (!antes) return { ok: false, razao: JA_NAO_EXISTE };
  const escrito = await escrever(id, mudancaDoCredito(lerCredito(e, hoje)!));
  if (!escrito.ok) return escrito;
  const { credito } = escrito;
  return { ok: true, credito, frase: `${credito.nome}: guardado. As Despesas e os Relatórios contam-no assim, também nos meses que já passaram.` };
}

/** Dá um crédito por terminado num dia — quem o acabou de pagar antes do prazo —,
 *  ou, com `null`, desfaz o fim. As prestações até esse dia ficam. */
export async function terminarCredito(id: string, dia: string | null, hoje: string): Promise<FeitoNoCredito> {
  const antes = loja.ler().find((c) => c.id === id);
  if (!antes) return { ok: false, razao: JA_NAO_EXISTE };
  const fim = dia ? problemaDoFim(dia, antes.primeiraPrestacao, hoje) : null;
  if (fim) return { ok: false, razao: fim };
  /* Só o fim: o resto do crédito fica como a base o tem, e uma mudança feita
     noutro aparelho (a TAN, o prazo) não volta atrás por esta memória estar
     atrasada. A restrição da base confere o fim contra a primeira prestação de
     lá; a recusa diz-se com a frase do campo, e a memória relê-se. */
  const escrito = await escrever(id, { terminado_em: dia }, (erro) => {
    if ((erro as { code?: string } | null)?.code !== "23514") return erroDaBase(erro);
    void loja.recarregar();
    return "Acaba no dia da primeira prestação, ou depois. A primeira prestação pode ter mudado noutro sítio: feche e abra a folha outra vez.";
  });
  if (!escrito.ok) return escrito;
  const { credito } = escrito;
  return {
    ok: true,
    credito,
    frase: dia
      ? `${credito.nome} terminou a ${diaEMes(dia)}: as prestações depois desse dia deixam de contar.`
      : `${credito.nome} voltou a estar em curso: as prestações contam outra vez até ao fim do prazo.`,
  };
}

/** Apaga um crédito: as prestações dele deixam de contar, também nos meses que
 *  já passaram. Um que veio de uma despesa regular devolve-a às Despesas. */
export async function apagarCredito(id: string): Promise<{ ok: true; frase: string } | Recusa> {
  const antes = loja.ler().find((c) => c.id === id);
  if (!antes) return { ok: false, razao: JA_NAO_EXISTE };
  try {
    const { data: linhas, error } = await ligacao().from("creditos").delete().eq("id", id).select("id");
    if (error) return { ok: false, razao: erroDaBase(error) };
    if (!linhas || linhas.length === 0) return { ok: false, razao: JA_NAO_EXISTE };
  } catch (causa) {
    return { ok: false, razao: erroDaBase(causa) };
  }
  loja.mudar((atual) => atual.filter((c) => c.id !== id));
  return {
    ok: true,
    frase: `${antes.nome} saiu dos créditos da casa: as prestações dele deixam de contar, também nos meses que já passaram.`
      + (regularDeOndeVeioExiste(antes) ? " A despesa regular de onde veio volta a contar nas Despesas: apague-a lá, se já não é para contar." : ""),
  };
}

/** Se a despesa regular de onde o crédito veio, na passagem, ainda está nas
 *  Despesas: apagar o crédito devolve-a às contas; já apagada, não há o que
 *  volte. */
export const regularDeOndeVeioExiste = (c: Pick<Credito, "deRegular">) =>
  Boolean(c.deRegular && lerDespesas().regulares.some((r) => r.id === c.deRegular));
