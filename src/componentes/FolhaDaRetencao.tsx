import { useId, useState } from "react";
import { Folha } from "./Folha";
import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { Nota } from "./Nota";
import { TAXA_DE_RETENCAO_ESCRITA, retidoSobreARenda } from "../dados/seed";
import type { LinhaDeContrato } from "../gestao/dados";
import { nomesDosTitulares } from "../gestao/contratos";
import { euros } from "../lib/formato";
import { mudarRetencaoDoContrato } from "../contratos/terminar";

/** A retenção na fonte de um contrato com uma empresa arrendatária (caderno da
 *  empresa arrendatária, decisão 6): a empresa retém IRS sobre a renda
 *  habitacional, à taxa de `TAXA_DE_RETENCAO_DAS_RENDAS`, e entrega-o às
 *  Finanças por conta do senhorio (art. 101.º do CIRS); ou está dispensada,
 *  quando o senhorio prevê receber no ano menos do que o limite do art. 53.º do
 *  CIVA (art. 101.º-B). A dispensa é do senhorio, e não da empresa: por isso a
 *  escolha é de cada contrato, que nasce com a da empresa, ou, numa renovação
 *  (registada na ficha, "Renovar" ou importada a renovar outro), com a do
 *  contrato que renova (`privado.gravar_contrato` e `privado.empresa_da_renovacao`).
 *
 *  Conta para todos os meses do contrato, os que já passaram incluídos: o que
 *  entrou no banco e o que se deve recontam-se, e a folha di-lo antes de se
 *  gravar. Grava pela função da base (`mudarRetencaoDoContrato`), e a recusa
 *  fica dentro da folha, numa nota de alerta. */

type Retem = "sim" | "nao";

/** A linha da ficha do contrato: "Sim, 25 % da renda habitacional", ou "Não,
 *  dispensada". A taxa vem sempre da constante. */
export const textoDaRetencao = (retem: boolean) =>
  retem ? `Sim, ${TAXA_DE_RETENCAO_ESCRITA} da renda habitacional` : "Não, dispensada";

export function FolhaDaRetencao({ aberta, aoFechar, linha, aoGuardar }: {
  aberta: boolean;
  aoFechar: () => void;
  linha: LinhaDeContrato;
  /** Gravado: a frase do que se fez, que a ficha mostra. */
  aoGuardar: (frase: string) => void;
}) {
  const id = useId();
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [escolha, setEscolha] = useState<Retem>("sim");
  const [razao, setRazao] = useState<string | null>(null);
  const { contrato } = linha;
  const agora: Retem = contrato.retemNaFonte ? "sim" : "nao";

  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setEscolha(agora);
      setRazao(null);
    }
  }

  async function guardar() {
    if (escolha === agora) {
      aoFechar();
      return;
    }
    const feito = await mudarRetencaoDoContrato(contrato.id, escolha === "sim");
    if (!feito.ok) {
      setRazao(feito.razao);
      return;
    }
    aoFechar();
    aoGuardar(escolha === "sim"
      ? `A empresa passou a reter na fonte ${TAXA_DE_RETENCAO_ESCRITA} da renda, em todos os meses do contrato.`
      : "A empresa deixou de reter na fonte: todos os meses do contrato contam a mensalidade inteira.");
  }

  const retido = retidoSobreARenda(contrato.rendaHabitacional);
  const opcoes: { id: Retem; nome: string; descricao: string }[] = [
    {
      id: "sim",
      nome: `Retém ${TAXA_DE_RETENCAO_ESCRITA} da renda`,
      descricao: `A empresa paga a mensalidade sem ${euros(retido)} da renda habitacional, que entrega às Finanças `
        + "por conta do senhorio. O recibo é da renda inteira, com a retenção.",
    },
    {
      id: "nao",
      nome: "Dispensada",
      descricao: "O senhorio prevê receber no ano, de rendas de todas as casas dele, menos do que o limite do "
        + "art. 53.º do CIVA, e a empresa paga a mensalidade inteira. O recibo diz a dispensa (art. 101.º-B do CIRS).",
    },
  ];

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Retenção na fonte"
      subtitulo={`${linha.unidade.nome} · ${linha.casa.nome} · ${nomesDosTitulares(linha.titulares)}`}
      rodape={
        <>
          <button type="button" className="o-btn marcar__voltar" onClick={aoFechar}>Cancelar</button>
          <BotaoDeGuardar className="o-btn o-btn--primary" aoCarregar={guardar}>Guardar</BotaoDeGuardar>
        </>
      }
    >
      <div className="terminar">
        <fieldset className="folha-da-casa__opcoes">
          <legend className="o-field__label">Neste contrato, a empresa</legend>
          {opcoes.map((o) => (
            <label key={o.id} className="o-choice o-choice--radio folha-da-casa__opcao">
              <input
                type="radio"
                name={`${id}-retem`}
                checked={escolha === o.id}
                onChange={() => {
                  setEscolha(o.id);
                  setRazao(null);
                }}
              />
              <span className="o-choice__box" />
              <span className="o-choice__text">
                <span>{o.nome}</span>
                <span className="o-choice__desc">{o.descricao}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <Nota>
          A escolha conta para todos os meses do contrato, também os que já passaram: o que entrou no banco, o que
          está em atraso e os relatórios recontam-se. Uma renda paga com a caução não tem retenção.
        </Nota>
        {escolha === "nao" && agora === "sim" && (
          <Nota tom="aviso">
            A dispensa é facultativa e acaba no mês a seguir ao de o senhorio passar o limite. Confirme-a com o
            contabilista antes de mudar.
          </Nota>
        )}
        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
    </Folha>
  );
}
