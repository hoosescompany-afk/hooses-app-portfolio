/** As receitas avulsas: o que entra numa casa fora das mensalidades (caderno
 *  `docs/cadernos/2026-10-12-receitas.md`, ponto 4) — o reembolso de uma
 *  despesa, o estacionamento, a lavandaria, uma multa ou penalização. Registam-se
 *  só na página das Receitas, como as despesas nas Despesas, e contam nos
 *  Relatórios em "Outras receitas". Sem React e sem a loja. */

export type CategoriaDeReceita = "reembolso" | "estacionamento" | "lavandaria" | "multa" | "outra";

export const CATEGORIAS_DE_RECEITA: { id: CategoriaDeReceita; nome: string; icone: string }[] = [
  { id: "reembolso", nome: "Reembolso de despesa", icone: "refresh" },
  { id: "estacionamento", nome: "Estacionamento", icone: "mapPin" },
  { id: "lavandaria", nome: "Lavandaria", icone: "droplet" },
  { id: "multa", nome: "Multa ou penalização", icone: "alertCircle" },
  { id: "outra", nome: "Outra", icone: "fileText" },
];
export const categoriaDaReceita = (id: CategoriaDeReceita) => CATEGORIAS_DE_RECEITA.find((c) => c.id === id)!;

export type ReceitaAvulsa = {
  id: string;
  casaId: string;
  categoria: CategoriaDeReceita;
  descricao: string;
  valor: number;
  /** "AAAA-MM-DD" em que entrou. */
  data: string;
  /** O contrato de quem pagou, quando foi um inquilino. */
  contratoId?: string;
  autor: string;
  criadaEm: string;
};

/** O que se escreve na folha, tal e qual. */
export type ReceitaEscrita = {
  casaId: string;
  categoria: CategoriaDeReceita | "";
  descricao: string;
  valor: string;
  data: string;
  contratoId: string;
};

export type CampoDaReceita = "casa" | "categoria" | "descricao" | "valor" | "data";

export const MAXIMO_DA_DESCRICAO = 120;

/** "25", "25,50", "1 250": o valor em euros, ou `NaN`. */
export function lerValorDaReceita(texto: string): number {
  const limpo = texto.replace(/[€\s  ]/g, "").replace(",", ".");
  return limpo && /^\d+(\.\d{1,2})?$/.test(limpo) ? Number(limpo) : Number.NaN;
}

/** Porque é que cada campo não serve, por palavras; vazio, serve. */
export function problemasDaReceita(e: ReceitaEscrita, hoje: string): Partial<Record<CampoDaReceita, string>> {
  const p: Partial<Record<CampoDaReceita, string>> = {};
  if (!e.casaId) p.casa = "Escolha a casa.";
  if (!e.categoria) p.categoria = "Escolha o que é.";
  const descricao = e.descricao.trim();
  if (!descricao) p.descricao = "Escreva o que foi: \"Reembolso da chave suplente\", \"Lugar de garagem de outubro\".";
  else if (descricao.length > MAXIMO_DA_DESCRICAO) p.descricao = `No máximo ${MAXIMO_DA_DESCRICAO} caracteres.`;
  const valor = lerValorDaReceita(e.valor);
  if (!e.valor.trim()) p.valor = "Escreva o valor.";
  else if (Number.isNaN(valor)) p.valor = "Escreva só o número, como 25 ou 25,50.";
  else if (valor <= 0) p.valor = "O valor é maior do que zero.";
  else if (valor > 99_999.99) p.valor = "O valor é alto de mais. Confirme os zeros.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(e.data)) p.data = "Escreva o dia em que entrou.";
  else if (e.data > hoje) p.data = "Não pode ser depois de hoje: regista-se o que já entrou.";
  return p;
}

/** A receita guardada, nos campos. */
export const escritaDaReceita = (r: ReceitaAvulsa): ReceitaEscrita => ({
  casaId: r.casaId,
  categoria: r.categoria,
  descricao: r.descricao,
  valor: r.valor.toLocaleString("pt-PT", { minimumFractionDigits: 0, maximumFractionDigits: 2, useGrouping: false }),
  data: r.data,
  contratoId: r.contratoId ?? "",
});
