import { isoLocal } from "../lib/formato";
import { criarLojaDaBase, lerTodas } from "../lib/lojaDaBase";
import { erroDaBase, ligacao } from "../lib/supabase";
import { lerEmpresaEscrita, novoTokenDaEmpresa, problemasDaEmpresa, temProblemas } from "./modelo";
import type { Empresa, EmpresaEscrita } from "./modelo";
import { dadosParaLinha, empresaDaLinha, empresaParaLinha } from "./naBase";

/** Onde vivem as empresas que arrendam: na base, na tabela `empresas`, uma linha
 *  por empresa da organização (caderno `docs/cadernos/2026-11-11-empresa-arrendataria.md`;
 *  migração `20261111173357_empresa_arrendataria_1.sql`). Só a gestão as lê.
 *
 *  A organização inteira em memória (`lib/lojaDaBase.ts`), com o Realtime a trazer
 *  o que outro aparelho mudou — e o que a empresa confirmou pela ligação, que a
 *  ficha do rascunho passa a mostrar sem recarregar.
 *
 *  **Cada acção escreve uma linha**, pela API, com as regras de `modelo.ts` antes
 *  e as mesmas palavras dos campos; a memória fica com a linha que a base
 *  devolve, e uma recusa vem com a razão. */

const loja = criarLojaDaBase<Empresa[]>({
  nome: "empresas",
  vazio: [],
  tabelas: [{ tabela: "empresas" }],
  carregar: async (organizacao) => {
    const linhas = await lerTodas((de, ate) => ligacao().from("empresas").select("*").eq("organizacao_id", organizacao)
      .order("firma").order("id").range(de, ate));
    return linhas.map(empresaDaLinha);
  },
});

/** As empresas da organização, agora. */
export const lerEmpresas = () => loja.ler();

/** O mesmo, num componente. */
export const useEmpresas = () => loja.use();

/** Uma empresa pelo id, ou `undefined`. */
export const empresaPorId = (empresas: readonly Empresa[], id: string | undefined) =>
  id ? empresas.find((e) => e.id === id) : undefined;

export type FeitoNaEmpresa = { ok: true; empresa: Empresa; frase: string } | { ok: false; razao: string };

const SEM_ORGANIZACAO = "Os dados da organização ainda não chegaram. Tente outra vez daqui a pouco.";
const JA_NAO_EXISTE = "Esta empresa já não existe: outra pessoa pode tê-la apagado.";

/** O primeiro problema da escrita, por palavras, para a recusa da loja. */
function primeiroProblema(e: EmpresaEscrita, completa: boolean, antes?: Empresa): string | null {
  const p = problemasDaEmpresa(e, { completa, antes, outras: lerEmpresas() });
  if (!temProblemas(p)) return null;
  const rep = p.porRepresentante?.find((r) => r.nome || r.qualidade);
  return p.firma ?? p.nipc ?? p.sede ?? p.codigoPostal ?? p.localidade ?? p.certidaoPermanente ?? p.representantes
    ?? rep?.nome ?? rep?.qualidade ?? p.contactoNome ?? p.email ?? p.telefone ?? "Confirme os dados da empresa.";
}

/** A linha que a base tem com este id: `null` quando não está, `undefined`
 *  quando não se sabe (a rede). */
async function naBase(id: string) {
  try {
    const { data, error } = await ligacao().from("empresas").select("*").eq("id", id).maybeSingle();
    return error ? undefined : data;
  } catch {
    return undefined;
  }
}

/** Acrescenta uma empresa, com o id que a folha fixou ao abrir, e já com a
 *  ligação feita: é por ela que a empresa preenche o que falta. Depois de uma
 *  falha de rede, ou de uma recusa pelo id repetido, pergunta à base se a linha
 *  com esse id é esta (a mesma firma): sendo, a criação está feita. */
export async function criarEmpresa(escrita: EmpresaEscrita, id: string, agora = new Date()): Promise<FeitoNaEmpresa> {
  const razao = primeiroProblema(escrita, false);
  if (razao) return { ok: false, razao };
  const organizacao = loja.organizacao();
  if (!organizacao) return { ok: false, razao: SEM_ORGANIZACAO };
  const quando = isoLocal(agora);
  const empresa: Empresa = {
    ...lerEmpresaEscrita(escrita),
    id,
    retemNaFonte: true,
    token: novoTokenDaEmpresa(),
    ligacaoFeitaEm: quando,
    criadaEm: quando,
  };
  const feito = (e: Empresa): FeitoNaEmpresa => {
    loja.mudar((atual) => [...atual.filter((x) => x.id !== e.id), e].sort((a, b) => a.firma.localeCompare(b.firma, "pt")));
    return { ok: true, empresa: e, frase: `${e.firma} ficou entre as empresas da organização.` };
  };
  const conferir = async (recusa: string): Promise<FeitoNaEmpresa> => {
    const linha = await naBase(id);
    if (linha && linha.firma === empresa.firma) return feito(empresaDaLinha(linha));
    return { ok: false, razao: linha === undefined ? "Não foi possível confirmar se a empresa ficou guardada. Veja a lista antes de a acrescentar outra vez." : recusa };
  };
  try {
    const { data, error } = await ligacao().from("empresas").insert(empresaParaLinha(empresa, organizacao)).select("*").single();
    if (error) {
      if (error.code === "23505" && /nipc/.test(error.message)) {
        return { ok: false, razao: "Já há outra empresa com este NIPC. Escolha-a na lista, em vez de a acrescentar outra vez." };
      }
      return error.code === "23505" ? conferir(erroDaBase(error)) : { ok: false, razao: erroDaBase(error) };
    }
    return feito(empresaDaLinha(data));
  } catch {
    return conferir("Não foi possível guardar a empresa. Tente outra vez.");
  }
}

/** Muda os dados de uma empresa. A gestão pode escrevê-los todos, também depois
 *  de a empresa os ter confirmado pela ligação: é ela quem confere. */
export async function mudarEmpresa(id: string, escrita: EmpresaEscrita): Promise<FeitoNaEmpresa> {
  const antes = lerEmpresas().find((e) => e.id === id);
  if (!antes) return { ok: false, razao: JA_NAO_EXISTE };
  const razao = primeiroProblema(escrita, false, antes);
  if (razao) return { ok: false, razao };
  try {
    const { data, error } = await ligacao().from("empresas").update(dadosParaLinha(lerEmpresaEscrita(escrita)))
      .eq("id", id).select("*").maybeSingle();
    if (error) {
      if (error.code === "23505") return { ok: false, razao: "Já há outra empresa com este NIPC." };
      return { ok: false, razao: erroDaBase(error) };
    }
    if (!data) return { ok: false, razao: JA_NAO_EXISTE };
    const e = empresaDaLinha(data);
    loja.mudar((atual) => atual.map((x) => (x.id === id ? e : x)));
    return { ok: true, empresa: e, frase: "Os dados da empresa ficaram guardados." };
  } catch (causa) {
    return { ok: false, razao: erroDaBase(causa) };
  }
}

/** Uma ligação nova: a de antes deixa de abrir, e a empresa pode escrever outra
 *  vez os seus dados, também depois de os ter confirmado. */
export async function novaLigacaoDaEmpresa(id: string, agora = new Date()): Promise<FeitoNaEmpresa> {
  try {
    const { data, error } = await ligacao().from("empresas").update({
      token: novoTokenDaEmpresa(), ligacao_feita_em: isoLocal(agora), aberta_em: null, preenchida_em: null,
    }).eq("id", id).select("*").maybeSingle();
    if (error) return { ok: false, razao: erroDaBase(error) };
    if (!data) return { ok: false, razao: JA_NAO_EXISTE };
    const e = empresaDaLinha(data);
    loja.mudar((atual) => atual.map((x) => (x.id === id ? e : x)));
    return { ok: true, empresa: e, frase: "Fez-se uma ligação nova. A de antes já não abre." };
  } catch (causa) {
    return { ok: false, razao: erroDaBase(causa) };
  }
}

/** Se a empresa retém IRS na fonte sobre a renda. */
export async function mudarRetencao(id: string, retem: boolean): Promise<FeitoNaEmpresa> {
  try {
    const { data, error } = await ligacao().from("empresas").update({ retem_na_fonte: retem })
      .eq("id", id).select("*").maybeSingle();
    if (error) return { ok: false, razao: erroDaBase(error) };
    if (!data) return { ok: false, razao: JA_NAO_EXISTE };
    const e = empresaDaLinha(data);
    loja.mudar((atual) => atual.map((x) => (x.id === id ? e : x)));
    return {
      ok: true, empresa: e,
      frase: retem ? "A empresa retém IRS na fonte sobre a renda." : "A empresa não retém IRS na fonte.",
    };
  } catch (causa) {
    return { ok: false, razao: erroDaBase(causa) };
  }
}
