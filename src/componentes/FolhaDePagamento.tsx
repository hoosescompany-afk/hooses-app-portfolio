import { Nota } from "./Nota";
import { useState } from "react";
import { Folha } from "./Folha";
import { Icone } from "../lib/Icone";
import { euros, nomeDoMes } from "../lib/formato";
import { valorNoBanco } from "../dados/seed";
import { ROTULO_DO_RETIDO_NA_FONTE } from "../dados/seed";
import type { ContaDaRenda, Pagamento, Unidade } from "../dados/seed";

/** Como se paga a renda.
 *
 *  Não há aqui pagamento nenhum a acontecer, e é de propósito: o que uma casa
 *  arrendada por quartos, ou inteira, faz é transferência com referência, e o que falta a
 *  quem vai pagar são três coisas — para quem, quanto, e o que escrever para o
 *  dinheiro ser reconhecido. É isso que está aqui, com um botão para copiar
 *  cada uma, que ninguém transcreve um IBAN à mão sem enganar um dígito.
 *
 *  **Para quem é o senhorio da casa**, e não a gestão: a conta é a do
 *  proprietário, a que está no contrato, e muda de casa para casa. Até 7 de
 *  outubro de 2026 esta folha mostrava o IBAN da Hooses, Lda., que era mandar
 *  pagar a quem não pode receber — o pagamento a terceiro não libera o
 *  inquilino (3.4 dos modelos de casa inteira). O titular vai escrito como o
 *  banco o mostra, para quem transfere poder confirmar o nome antes de
 *  carregar no botão do banco.
 *
 *  O dia em que houver débito directo ou Multibanco, esta folha ganha um passo
 *  antes destes dados; o que está aqui não deixa de ser preciso, porque há
 *  sempre quem prefira transferir.
 *
 *  **Numa mensalidade de uma empresa arrendatária** (caderno da empresa
 *  arrendatária, decisões 6 e 8) quem transfere é a empresa, e a folha di-lo: o
 *  valor é o que vai para o banco — a mensalidade menos o que ela retém na fonte
 *  sobre a renda, quando retém —, e os dados ficam para quem mora os poder
 *  passar à empresa, se ela lhos pedir. As Rendas já não abrem esta folha num
 *  contrato com empresa; a folha fica certa para quem a abrir. */
export function FolhaDePagamento({
  aberta, aoFechar, pagamento, conta, diaDeVencimento, unidade, casa, pagaPelaEmpresa = false,
}: {
  aberta: boolean;
  /** Se o contrato deste pagamento é de uma empresa arrendatária: é ela que
   *  transfere. */
  pagaPelaEmpresa?: boolean;
  aoFechar: () => void;
  pagamento: Pagamento;
  /** A conta da renda da casa: a do senhorio. */
  conta: ContaDaRenda;
  /** O dia do mês em que a renda vence, que é da organização. */
  diaDeVencimento: number;
  /** O que o contrato arrenda, e o nome da casa. Servem a referência quando o
   *  registo não a traz, e a frase que explica para que ela serve. */
  unidade: Pick<Unidade, "tipo" | "nome">;
  casa: string;
}) {
  const [copiado, setCopiado] = useState<string | null>(null);

  /* A área de transferência pode não existir — fora de HTTPS, ou com a
     permissão negada. Sem isto, o botão falhava calado e quem lá tocasse
     ficava a achar que tinha copiado. */
  async function copiar(o_que: string, valor: string) {
    try {
      await navigator.clipboard.writeText(valor);
      setCopiado(o_que);
    } catch {
      setCopiado(null);
    }
  }

  /* A referência diz a que mês e a que unidade pertence o dinheiro: o nome do
     quarto, ou o da casa quando se arrenda inteira — "Casa inteira" não
     distingue uma transferência de outra. É a regra com que o seed a escreve,
     e serve aqui só quando o registo não a traz. */
  const eCasaInteira = unidade.tipo === "casa";
  const linhas = [
    { chave: "titular", rotulo: "Titular", valor: conta.titular },
    { chave: "iban", rotulo: "IBAN", valor: conta.iban },
    {
      chave: "referencia",
      rotulo: "Referência",
      valor: pagamento.referencia ?? `${pagamento.mes} · ${eCasaInteira ? casa : unidade.nome}`,
    },
    /* O que vai para o banco: sem retenção, a mensalidade. O retido na fonte não
       se transfere ao senhorio, que a empresa o entrega às Finanças. */
    { chave: "valor", rotulo: "Valor", valor: euros(valorNoBanco(pagamento)) },
  ];
  const retido = pagamento.retidoNaFonte ?? 0;

  return (
    <Folha
      aberta={aberta}
      aoFechar={() => { setCopiado(null); aoFechar(); }}
      titulo="Como pagar"
      subtitulo={`Renda de ${nomeDoMes(pagamento.mes)}`}
      rodape={
        <button type="button" className="o-btn o-btn--primary" onClick={() => { setCopiado(null); aoFechar(); }}>
          Fechar
        </button>
      }
    >
      <div className="pagar o-stack">
        <p className="o-body-sm pagar__intro">
          {pagaPelaEmpresa
            ? "Esta renda transfere-a a empresa que arrenda, para a conta do senhorio, a que está no contrato. "
            : "Transferência para a conta do senhorio, a que está no seu contrato. "}
          A referência é o que diz de que mês e de que {eCasaInteira ? "casa" : "quarto"} é o dinheiro
          — sem ela, a renda entra sem dono.
        </p>
        {pagaPelaEmpresa && Math.round(retido * 100) > 0 && (
          <Nota>
            O valor é o que vai para o banco: a mensalidade menos {euros(retido)}, o{" "}
            {ROTULO_DO_RETIDO_NA_FONTE.charAt(0).toLowerCase() + ROTULO_DO_RETIDO_NA_FONTE.slice(1)}, que ela
            entrega às Finanças.
          </Nota>
        )}

        <dl className="pagar__dados">
          {linhas.map((l) => (
            <div key={l.chave} className="pagar__linha">
              <dt className="o-caption">{l.rotulo}</dt>
              <dd>
                <span className="pagar__valor">{l.valor}</span>
                <button
                  type="button"
                  className="o-btn o-btn--sm o-btn--ghost o-pressable pagar__copiar"
                  onClick={() => copiar(l.chave, l.valor)}
                >
                  <Icone nome={copiado === l.chave ? "check" : "copy"} tamanho={16} />
                  {copiado === l.chave ? "Copiado" : "Copiar"}
                </button>
              </dd>
            </div>
          ))}
        </dl>

        {/* A segunda frase é a defesa contra a fraude mais comum no
            arrendamento: o falso pedido de mudança de IBAN, por email ou
            mensagem, em nome do senhorio ou da gestão. Os modelos de casa
            inteira dizem que uma mudança assim não produz efeito (3.4); aqui
            diz-se o que fazer, que vale para todos os contratos. */}
        <Nota>
          A renda vence no dia {diaDeVencimento} de cada mês e paga-se só para esta conta. Se lhe
          pedirem para pagar noutra, por email ou mensagem, confirme com a gestão antes de
          transferir.
        </Nota>
      </div>
    </Folha>
  );
}
