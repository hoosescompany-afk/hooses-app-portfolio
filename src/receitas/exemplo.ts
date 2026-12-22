import type { ReceitaAvulsa } from "./modelo";

/** As receitas avulsas de exemplo, que o `scripts/demonstracao.mjs` escreve na
 *  organização de demonstração, contadas a partir do dia em que corre, como as
 *  despesas: o reembolso da chave suplente
 *  que o Alberto perdeu (a despesa dele, nas Despesas, é de há seis dias), e as
 *  fichas da máquina de lavar do Barreiro, no mês passado. */

const dois = (n: number) => String(n).padStart(2, "0");
const chave = (d: Date) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
function haDias(dias: number) {
  const d = new Date();
  d.setDate(d.getDate() - dias);
  return chave(d);
}
function diaDoMesHa(meses: number, dia: number) {
  const d = new Date();
  return chave(new Date(d.getFullYear(), d.getMonth() - meses, dia, 12));
}

const DE_EXEMPLO = { autor: "Bruno Ambrósio", criadaEm: `${haDias(30)}T10:00` };

export const RECEITAS_DE_EXEMPLO: ReceitaAvulsa[] = [
  {
    ...DE_EXEMPLO,
    id: "r-chave-q6", casaId: "c2", categoria: "reembolso", descricao: "Reembolso da chave suplente",
    valor: 25, contratoId: "ct6", data: haDias(3),
  },
  {
    ...DE_EXEMPLO,
    id: "r-lavandaria-c1", casaId: "c1", categoria: "lavandaria", descricao: "Fichas da máquina de lavar",
    valor: 18, data: diaDoMesHa(1, 28),
  },
];
