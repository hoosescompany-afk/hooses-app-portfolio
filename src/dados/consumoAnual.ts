import { CONSUMOS } from "./seed";
import type { Consumo, Contrato, Fatura, Unidade } from "./seed";
import { acertoDoMes, custoDoMes } from "./contaDoMes";

/** O que a casa gastou em água, eletricidade e gás, mês a mês, no ano corrente.
 *
 *  **Reparte-se por dias e não pelo rótulo da factura**, com a conta do mês do
 *  acerto (`custoDoMes`, em `contaDoMes.ts`), ao cêntimo: uma conta da luz que corre de 1 de agosto a 5 de
 *  setembro não é "a de agosto". Arrumá-la em agosto punha cinco dias de
 *  setembro na coluna errada, e num gráfico de doze colunas esse erro repete-se
 *  doze vezes e passa a parecer uma forma.
 *
 *  **Uma factura que cobre dois consumos reparte-se por eles em partes iguais.**
 *  A luz e o gás vêm quase sempre no mesmo documento e o documento traz um
 *  total só — não há como saber quanto foi de cada. Meio a meio é a única
 *  divisão defensável, e é dita na nota por baixo do gráfico: um número que se
 *  estimou tem de se declarar estimado.
 *
 *  **A meta é o limite da casa**: o da conta do mês (`acertoDoMes`), a provisão de
 *  cada contrato que toca o mês pelos dias em que lá morou, desde 8 de Dezembro
 *  de 2026 (até aí, cada provisão inteira). A gestão conta-o dos contratos; o residente, que recebe os vizinhos sem a provisão, lê-o
 *  da base, mês a mês (`meses_das_minhas_casas`, decisão 16). É o que a hachura desenha, aqui e em
 *  toda a app: o previsto. Um mês em que o sólido passa a hachura é um mês com
 *  acerto de contas, e vê-se sem se ler número nenhum.
 *
 *  **Pode ser zero**, numa casa inteira com a água e a luz em nome de quem lá
 *  mora: não há plafond nem facturas, e os doze meses saem vazios. Quem
 *  desenhar isto não pode dividir por ele sem perguntar primeiro. */

export type MesDeConsumo = {
  /** "AAAA-MM". */
  mes: string;
  /** Um índice de 0 a 11, que é também a posição na coluna. */
  indice: number;
  /** O que se gastou nesse mês, por consumo e no total, em euros. */
  porConsumo: Record<Consumo, number>;
  total: number;
  /** O plafond da casa nesse mês. Existe em todos os doze, mesmo nos que ainda
   *  não aconteceram: é uma provisão e não uma previsão (pelos contratos que já
   *  estão assinados para esse mês). */
  plafond: number;
  /** Falso quando o mês ainda não tem factura nenhuma — ou porque está por
   *  vir, ou porque a gestão ainda não a carregou. Não é zero: é vazio, e as
   *  duas coisas não se desenham da mesma maneira. */
  temDados: boolean;
};

export type ConsumoAnual = {
  ano: number;
  meses: MesDeConsumo[];
  /** O plafond da casa no mês de hoje, o que o indicador mostra. */
  plafondAgora: number;
  /** O total do ano por consumo, para a leitura por palavras. */
  totalPorConsumo: Record<Consumo, number>;
  total: number;
  /** Quantas facturas juntam mais do que um consumo. Se for zero, a nota da
   *  divisão meio a meio não se escreve — não há nada a declarar. */
  faturasPartilhadas: number;
};

const cent = (euros: number) => Math.round(euros * 100);
const doisDigitos = (n: number) => String(n).padStart(2, "0");

export function consumoAnualDaCasa(
  casaId: string,
  faturas: Fatura[],
  unidades: Unidade[],
  hoje = new Date(),
  contratos: readonly Contrato[] = [],
  /** De onde vem a meta: das provisões dos contratos (a gestão), ou o limite
   *  da casa de cada mês ("AAAA-MM") que a base deu (o residente, que não recebe
   *  a provisão dos vizinhos). */
  meta: "contratos" | ((mes: string) => number) = "contratos",
): ConsumoAnual {
  const ano = hoje.getFullYear();

  const vazio = () => CONSUMOS.reduce(
    (o, c) => ({ ...o, [c.id]: 0 }), {} as Record<Consumo, number>,
  );

  /* Pelos contratos: o limite da conta do mês, cada provisão pelos dias em que
     se morou na casa. Um quarto vago não traz plafond, como o 2.3 conta ("o
     somatório das provisões dos quartos ocupados"). */
  const plafondDoMes = (i: number) => {
    const mes = `${ano}-${doisDigitos(i + 1)}`;
    if (typeof meta === "function") return meta(mes);
    return acertoDoMes(casaId, mes, faturas, unidades, contratos).limite;
  };

  const meses: MesDeConsumo[] = Array.from({ length: 12 }, (_, i) => ({
    mes: `${ano}-${doisDigitos(i + 1)}`,
    indice: i,
    porConsumo: vazio(),
    total: 0,
    plafond: plafondDoMes(i),
    temDados: false,
  }));

  /* Cada mês pela conta do mês (`custoDoMes`): o mesmo total que o acerto, ao
     cêntimo, com a mesma regra de arredondamento (decisão 2 do caderno das contas
     do excedente). */
  const totalPorConsumo = vazio();
  for (const m of meses) {
    const custo = custoDoMes(casaId, m.mes, faturas);
    for (const c of CONSUMOS) {
      m.porConsumo[c.id] = custo.porConsumo[c.id];
      totalPorConsumo[c.id] = (cent(totalPorConsumo[c.id]) + cent(custo.porConsumo[c.id])) / 100;
    }
    m.total = custo.total;
    m.temDados = custo.temFaturas && m.total > 0;
  }
  const partilhadas = faturas.filter((f) => f.casaId === casaId && f.abrange.length > 1
    && f.inicio <= `${ano}-12-31` && f.fim >= `${ano}-01-01`).length;

  return {
    ano,
    meses,
    plafondAgora: meses[hoje.getMonth()].plafond,
    totalPorConsumo,
    total: CONSUMOS.reduce((s, c) => s + cent(totalPorConsumo[c.id]), 0) / 100,
    faturasPartilhadas: partilhadas,
  };
}
