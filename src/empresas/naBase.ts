import type { Database, Json } from "../lib/tiposDaBase";
import type { Empresa, RepresentanteDaEmpresa } from "./modelo";

/** A conversão entre as linhas de `empresas` e a `Empresa` da app, nos dois
 *  sentidos, num sítio só. Uma coluna vazia é um campo que não existe no objeto,
 *  como nas casas: é o que a ficha mostra como "Por preencher". */

type Linha = Database["public"]["Tables"]["empresas"]["Row"];
type LinhaNova = Database["public"]["Tables"]["empresas"]["Insert"];

const texto = (x: string | null | undefined) => (x && x.trim() ? x : undefined);

/** Os representantes como a base os tem, com a desconfiança de sempre: o que
 *  não tiver nome e qualidade não entra. */
function representantesDe(valor: Json): RepresentanteDaEmpresa[] {
  if (!Array.isArray(valor)) return [];
  return valor.flatMap((x) => {
    if (!x || typeof x !== "object" || Array.isArray(x)) return [];
    const nome = typeof x.nome === "string" ? x.nome.trim() : "";
    const qualidade = typeof x.qualidade === "string" ? x.qualidade.trim() : "";
    if (!nome || !qualidade) return [];
    const d = x.documento;
    const documento = d && typeof d === "object" && !Array.isArray(d) && typeof d.numero === "string" && d.numero.trim()
      ? {
        tipo: typeof d.tipo === "string" && d.tipo.trim() ? d.tipo : "Cartão de Cidadão",
        numero: d.numero,
        ...(typeof d.validade === "string" && d.validade ? { validade: d.validade } : {}),
      }
      : undefined;
    return [{ nome, qualidade, ...(documento ? { documento } : {}) }];
  });
}

export function empresaDaLinha(l: Linha): Empresa {
  const e: Empresa = {
    id: l.id,
    firma: l.firma,
    representantes: representantesDe(l.representantes),
    retemNaFonte: l.retem_na_fonte,
    criadaEm: l.criada_em,
  };
  const opcionais: Partial<Empresa> = {
    nipc: texto(l.nipc),
    sede: texto(l.sede),
    codigoPostal: texto(l.codigo_postal),
    localidade: texto(l.localidade),
    certidaoPermanente: texto(l.certidao_permanente),
    contactoNome: texto(l.contacto_nome),
    email: texto(l.email),
    telefone: texto(l.telefone),
    token: texto(l.token),
    ligacaoFeitaEm: texto(l.ligacao_feita_em),
    abertaEm: texto(l.aberta_em),
    preenchidaEm: texto(l.preenchida_em),
  };
  for (const [k, v] of Object.entries(opcionais)) if (v !== undefined) (e as Record<string, unknown>)[k] = v;
  return e;
}

/** Os dados da empresa como a base os escreve: o que não está no objeto vai
 *  vazio, para uma mudança apagar o que se tirou. */
export function dadosParaLinha(e: Omit<Empresa, "id" | "retemNaFonte" | "criadaEm">) {
  return {
    firma: e.firma,
    nipc: e.nipc ?? null,
    sede: e.sede ?? null,
    codigo_postal: e.codigoPostal ?? null,
    localidade: e.localidade ?? null,
    certidao_permanente: e.certidaoPermanente ?? null,
    representantes: e.representantes as unknown as Json,
    contacto_nome: e.contactoNome ?? null,
    email: e.email ?? null,
    telefone: e.telefone ?? null,
  } satisfies Partial<LinhaNova>;
}

export function empresaParaLinha(e: Empresa, organizacao: string): LinhaNova {
  return {
    id: e.id,
    organizacao_id: organizacao,
    ...dadosParaLinha(e),
    retem_na_fonte: e.retemNaFonte,
    token: e.token ?? null,
    ligacao_feita_em: e.ligacaoFeitaEm ?? null,
    aberta_em: e.abertaEm ?? null,
    preenchida_em: e.preenchidaEm ?? null,
    criada_em: e.criadaEm,
  };
}
