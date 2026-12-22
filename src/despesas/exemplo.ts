import type { Despesa, DespesaRegular } from "./modelo";

/** As despesas de exemplo, que o `scripts/demonstracao.mjs` escreve na
 *  organização de demonstração, como faz ao seed (desde a fase 5 da passagem ao
 *  servidor; até lá, ficavam por baixo da loja do browser).
 *
 *  Vivem aqui e não no `seed.ts`, que a outra janela estava a mexer quando esta
 *  obra se fez (caderno `2026-10-12-despesas.md`, ponto 9). **Contam-se a partir
 *  de hoje**, como as reservas e as ocorrências do seed: com datas fixas, a
 *  demonstração envelhecia e o mês corrente abria vazio.
 *
 *  As regulares são as de uma casa assim: a limpeza das zonas comuns, semanal
 *  no Barreiro e no Seixal e quinzenal no Lavradio; o condomínio e a internet,
 *  mensais. As avulsas mostram as três formas que a página tem de saber dizer: o
 *  custo de uma ocorrência (a máquina de lavar), uma limpeza de saída ligada ao
 *  quarto e ao contrato que acabou (o Quarto 5 do Barreiro, quando o Diogo
 *  saiu), e uma despesa que é do inquilino (a chave que o Alberto perdeu). */

const doisDigitos = (n: number) => String(n).padStart(2, "0");
const chave = (d: Date) => `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}`;

/** O dia de há `dias` dias. */
function haDias(dias: number) {
  const d = new Date();
  d.setDate(d.getDate() - dias);
  return chave(d);
}

/** O dia da semana (0 domingo … 6 sábado) de há `semanas` semanas. */
function diaDaSemanaHa(semanas: number, diaDaSemana: number) {
  const d = new Date();
  d.setDate(d.getDate() - ((d.getDay() - diaDaSemana + 7) % 7) - semanas * 7);
  return chave(d);
}

/** O dia `dia` do mês de há `meses` meses. */
function diaDoMesHa(meses: number, dia: number) {
  const d = new Date();
  return chave(new Date(d.getFullYear(), d.getMonth() - meses, dia, 12));
}

/** O último dia do mês de há `meses` meses, mais `dias`. */
function depoisDoFimDoMes(meses: number, dias: number) {
  const d = new Date();
  return chave(new Date(d.getFullYear(), d.getMonth() - meses + 1, dias, 12));
}

const DE_EXEMPLO = { autor: "Bruno Ambrósio", criadaEm: `${haDias(90)}T10:00` };

export const REGULARES_DE_EXEMPLO: DespesaRegular[] = [
  {
    ...DE_EXEMPLO,
    id: "dr-limpeza-c1", casaId: "c1", categoria: "limpeza", descricao: "Limpeza das zonas comuns",
    valor: 45, quemPaga: "senhorio", fornecedor: "Limpezas Brilho", frequencia: "semanal",
    desde: diaDaSemanaHa(12, 1), naoFeitas: [diaDaSemanaHa(3, 1)],
  },
  {
    ...DE_EXEMPLO,
    id: "dr-condominio-c1", casaId: "c1", categoria: "condominio", descricao: "Quota do condomínio",
    valor: 38, quemPaga: "senhorio", frequencia: "mensal", desde: diaDoMesHa(6, 1), naoFeitas: [],
  },
  {
    ...DE_EXEMPLO,
    id: "dr-internet-c1", casaId: "c1", categoria: "servicos", descricao: "Internet e televisão",
    valor: 32.9, quemPaga: "senhorio", fornecedor: "Operador de telecomunicações", frequencia: "mensal",
    desde: diaDoMesHa(6, 5), naoFeitas: [],
  },
  {
    ...DE_EXEMPLO,
    id: "dr-limpeza-c2", casaId: "c2", categoria: "limpeza", descricao: "Limpeza das zonas comuns",
    valor: 40, quemPaga: "senhorio", fornecedor: "Limpezas Brilho", frequencia: "quinzenal",
    desde: diaDaSemanaHa(10, 3), naoFeitas: [],
  },
  {
    ...DE_EXEMPLO,
    id: "dr-limpeza-c3", casaId: "c3", categoria: "limpeza", descricao: "Limpeza das zonas comuns",
    valor: 50, quemPaga: "senhorio", fornecedor: "Limpezas Brilho", frequencia: "semanal",
    desde: diaDaSemanaHa(8, 5), naoFeitas: [],
  },
];

export const DESPESAS_DE_EXEMPLO: Despesa[] = [
  {
    ...DE_EXEMPLO,
    id: "d-maquina-c1", casaId: "c1", categoria: "manutencao", descricao: "Reparação da máquina de lavar",
    valor: 85, quemPaga: "senhorio", zonaId: "z3", fornecedor: "Técnico de electrodomésticos",
    data: haDias(1), ocorrenciaId: "oc1",
  },
  {
    ...DE_EXEMPLO,
    id: "d-saida-q5", casaId: "c1", categoria: "limpeza", descricao: "Limpeza de saída do Quarto 5",
    valor: 60, quemPaga: "senhorio", unidadeId: "q5", contratoId: "ct5", fornecedor: "Limpezas Brilho",
    data: depoisDoFimDoMes(2, 2),
  },
  {
    ...DE_EXEMPLO,
    id: "d-chave-q6", casaId: "c2", categoria: "outra", descricao: "Chave suplente da porta da rua",
    valor: 25, quemPaga: "inquilino", contratoId: "ct6", unidadeId: "q6", data: haDias(6),
  },
  {
    ...DE_EXEMPLO,
    id: "d-lampadas-c1", casaId: "c1", categoria: "manutencao", descricao: "Lâmpadas da sala comum",
    valor: 18.4, quemPaga: "senhorio", zonaId: "z2", data: haDias(20),
  },
  {
    ...DE_EXEMPLO,
    id: "d-seguro-c3", casaId: "c3", categoria: "seguros", descricao: "Seguro multirriscos, prestação",
    valor: 64.5, quemPaga: "senhorio", data: diaDoMesHa(1, 15),
  },
  /* As obras e o equipamento, que são investimento: as do Barreiro de quando
     se comprou, com as datas de então, e a cozinha nova do Seixal, no mês
     passado, para o relatório desse mês as mostrar fora do resultado. */
  {
    ...DE_EXEMPLO,
    id: "d-obras-c1", casaId: "c1", categoria: "obras", descricao: "Remodelação para arrendar por quartos",
    valor: 24_500, quemPaga: "senhorio", fornecedor: "Construções Tejo", data: "2019-05-20",
  },
  {
    ...DE_EXEMPLO,
    id: "d-mobilia-c1", casaId: "c1", categoria: "obras", descricao: "Mobília dos cinco quartos",
    valor: 6_800, quemPaga: "senhorio", data: "2019-06-10",
  },
  {
    ...DE_EXEMPLO,
    id: "d-cozinha-c3", casaId: "c3", categoria: "obras", descricao: "Cozinha nova",
    valor: 4_800, quemPaga: "senhorio", zonaId: "z12", fornecedor: "Cozinhas do Sul", data: diaDoMesHa(1, 9),
  },
];
