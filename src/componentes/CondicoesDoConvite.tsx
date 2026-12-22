import { Desdobramento } from "./Desdobramento";
import { Seccao } from "./Fichas";
import type { Linha } from "./Fichas";
import { Nota } from "./Nota";
import type { VistaDoConvite } from "../contratacao/vistaDoConvite";
import { TAXA_DO_IMPOSTO_DO_SELO, impostoDoSeloDe } from "../contratacao/impostoDoSelo";
import { moradaComLocalidade } from "../dados/seed";
import { contagem, data, euros, percentagem } from "../lib/formato";

/** As condições de um contrato em preparação, como as lê quem foi convidado a
 *  assiná-lo: o que arrenda, por quanto tempo, quanto paga e para onde.
 *
 *  É o primeiro passo do formulário do convite, só de leitura — a pessoa sabe
 *  ao que vai antes de dar os seus dados —, e volta na confirmação, para ficar
 *  à mão de quem regressa à ligação.
 *
 *  Feita com as peças das fichas da gestão (`Seccao`, os painéis brancos de
 *  rótulo e valor, o `Desdobramento` das Rendas), de propósito: a mensalidade
 *  que o futuro inquilino aqui lê tem de ser a mesma conta que vai ler nas
 *  Rendas depois de assinar, e a mesma que o gestor lê na ficha. */
export function CondicoesDoConvite({ vista, nivel = 3 }: {
  vista: VistaDoConvite;
  /** O nível dos títulos das secções: 3 dentro de um passo com título de
   *  nível 2. */
  nivel?: 2 | 3;
}) {
  const { casa, unidade, inicio, fim, duracaoMeses, rubricas, mensalidade, caucao, diaDeVencimento, contaDaRenda } = vista;
  const inteira = unidade.tipo === "casa";

  const oQue: Linha[] = [
    { rotulo: "Arrenda", valor: inteira ? "A casa inteira" : `${unidade.nome}, em casa partilhada` },
    { rotulo: "Casa", valor: casa.nome },
    { rotulo: "Morada", valor: moradaComLocalidade(casa) },
  ];

  const prazo: Linha[] = [
    { rotulo: "Início", valor: dia(inicio) },
    { rotulo: "Fim", valor: dia(fim) },
    { rotulo: "Duração", valor: duracaoEmMeses(duracaoMeses) },
  ];

  /* Quando se paga a caução é o que cada modelo de contrato diz: no de quarto,
     na própria assinatura (3.4); no de casa inteira, por transferência até ao
     início, antes de se entregarem as chaves (3.5). As duas com a primeira
     mensalidade. Quem vai assinar tem de ter o dinheiro pronto nesse dia, e é
     aqui que o fica a saber. */
  const quandoACaucao = inteira
    ? "Até ao início do contrato, com o primeiro mês"
    : "Na assinatura, com o primeiro mês";

  const pagamento: Linha[] = [
    { rotulo: "Dia de pagamento", valor: `Até ao dia ${diaDeVencimento} de cada mês` },
    {
      rotulo: "Caução",
      valor: (
        <>
          {euros(caucao)}
          <span className="o-caption legenda-de-valor convite__por-baixo">{quandoACaucao}</span>
        </>
      ),
    },
    /* O imposto do selo do arrendamento, a cargo de quem arrenda, como os modelos
       da Hooses o escrevem (3.8 no quarto, 17.3 na casa inteira): paga-se com o
       primeiro mês e a caução. Só quando o contrato o vai escrever: um modelo
       próprio da organização sem a marca não o escreve, e esta página não promete
       o que o contrato não diz (`escreveImpostoDoSelo`, contado pela base). */
    ...(vista.escreveImpostoDoSelo
      ? [{
          rotulo: "Imposto do selo",
          valor: (
            <>
              {euros(impostoDoSeloDe(rubricas, unidade.tipo))}
              <span className="o-caption legenda-de-valor convite__por-baixo">{quandoACaucao}</span>
            </>
          ),
        }]
      : []),
    { rotulo: "Titular da conta", valor: contaDaRenda.titular },
    { rotulo: "IBAN", valor: <span className="convite__iban">{contaDaRenda.iban}</span> },
  ];

  return (
    <>
      <Seccao nivel={nivel} titulo="O que arrenda" linhas={oQue}>
        {vista.titulares > 1 && (
          <Nota>
            Este contrato tem {vista.titulares} titulares. Cada um preenche os seus dados pela
            ligação que recebeu, e ninguém vê os dos outros.
          </Nota>
        )}
      </Seccao>

      <Seccao nivel={nivel} titulo="Prazo" linhas={prazo} />

      {/* A conta é a mesma das Rendas e das fichas da gestão: as rubricas que se
          cobram, e o total por baixo. Numa casa inteira, quase sempre só a
          renda. */}
      <Seccao nivel={nivel} titulo="Mensalidade">
        <div className="consumos__conta">
          <Desdobramento rubricas={rubricas} />
          <dl>
            <div className="consumos__linha is-forte">
              <dt>Total mensal</dt>
              <dd>{euros(mensalidade)}</dd>
            </div>
          </dl>
        </div>
      </Seccao>

      {/* A conta é a do senhorio, e não a da gestão: é a que o contrato escreve
          (decisão de 7 de outubro de 2026). A nota é a defesa contra o falso
          pedido de mudança de IBAN, a mesma da folha "Como pagar" do
          residente, dita antes de haver dinheiro a mexer-se. */}
      <Seccao nivel={nivel} titulo="Pagamento" linhas={pagamento}>
        {/* O que o contrato diz, com as palavras desta página: a base é uma regra
            do contrato da Hooses, e não da lei (ver `contratacao/impostoDoSelo.ts`). */}
        {vista.escreveImpostoDoSelo && (
          <Nota>
            O contrato conta o imposto do selo como {percentagem(TAXA_DO_IMPOSTO_DO_SELO / 100)}{" "}
            {inteira ? "da renda de um mês" : "do total mensal"}. O senhorio paga-o às Finanças quando comunica o
            contrato, e o contrato põe-no a cargo de quem arrenda.
          </Nota>
        )}
        <Nota>
          A renda paga-se por transferência, só para esta conta, que é a do senhorio e a que fica
          escrita no contrato. Se alguém lhe pedir para pagar noutra, confirme com a gestão antes
          de transferir.
        </Nota>
      </Seccao>
    </>
  );
}

/** "1 Nov 2026", como a interface escreve um dia. */
const dia = (iso: string) => data(`${iso}T12:00`);

/** "12 meses", "2 anos", "2 anos e 6 meses": o prazo como se diz. Os anos só
 *  quando são inteiros ou quase — "30 meses" lê-se pior do que "2 anos e 6
 *  meses", mas "13 meses" lê-se melhor do que "1 ano e 1 mês". */
function duracaoEmMeses(meses: number): string {
  if (meses < 24) return contagem(meses, "mês", "meses");
  const anos = Math.floor(meses / 12);
  const resto = meses % 12;
  const emAnos = contagem(anos, "ano", "anos");
  return resto === 0 ? emAnos : `${emAnos} e ${contagem(resto, "mês", "meses")}`;
}
