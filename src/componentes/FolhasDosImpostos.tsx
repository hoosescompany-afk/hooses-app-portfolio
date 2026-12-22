import { useId, useState } from "react";
import { Folha } from "./Folha";
import { Nota } from "./Nota";
import { CampoDaPercentagem, Rodape } from "./FolhasDaComissao";
import { percentagemEscrita, taxa } from "../comissao/loja";
import { TAXA_DO_IMPOSTO_DO_SELO } from "../contratacao/impostoDoSelo";
import { definirImpostoSobreRendas, problemaDoImpostoSobreRendas, useImpostos } from "../impostos/loja";
import "../app/folhas-da-casa.css";

/** O pop-up do imposto sobre as rendas, nas Definições (caderno
 *  `docs/cadernos/2026-10-30-impostos-e-media.md`, decisão 2), no molde do da
 *  comissão da organização (`FolhaDaComissao`): abre com o que está guardado,
 *  grava pela loja (`impostos/loja.ts`), que diz a razão quando recusa, e não se
 *  fecha sozinho — chama `aoGuardar` com a frase do que se fez, e a secção
 *  fecha-o e mostra-a. */
export function FolhaDosImpostos({ aberta, aoFechar, aoGuardar }: {
  aberta: boolean;
  aoFechar: () => void;
  aoGuardar: (frase: string) => void;
}) {
  const impostos = useImpostos();
  const id = useId();
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [escrita, setEscrita] = useState("");
  const [tentou, setTentou] = useState(false);
  const [razao, setRazao] = useState<string | null>(null);

  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setEscrita(percentagemEscrita(impostos.sobreRendas));
      setTentou(false);
      setRazao(null);
    }
  }

  async function guardar() {
    setTentou(true);
    /* O que o campo recusa diz-se junto a ele, e só lá: a nota de alerta fica
       para o que a base recusa. */
    if (problemaDoImpostoSobreRendas(escrita) !== null) return;
    const feito = await definirImpostoSobreRendas(escrita);
    if (!feito.ok) {
      setRazao(feito.razao);
      return;
    }
    aoGuardar(feito.frase);
  }

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Impostos do senhorio"
      subtitulo="Os da organização, para todas as casas"
      rodape={<Rodape aoCancelar={aoFechar} aoGuardar={guardar} />}
    >
      <div className="folha-da-casa">
        <CampoDaPercentagem
          id={`${id}-sobre-rendas`}
          rotulo="Imposto sobre as rendas"
          valor={escrita}
          erro={tentou ? problemaDoImpostoSobreRendas(escrita) : null}
          dica="Sobre a renda habitacional que entra e as cauções retidas como renda, como a comissão. A provisão de consumos e a taxa de serviços ficam de fora."
          aoMudar={(texto) => { setEscrita(texto); setRazao(null); }}
        />
        <Nota>
          O imposto do selo de cada contrato novo não se escreve aqui: conta-se sozinho, a {taxa(TAXA_DO_IMPOSTO_DO_SELO)} da
          renda, no mês em que o contrato começa.
        </Nota>
        <Nota>Os relatórios contam os impostos de cada vez: uma mudança aqui vale também para os meses que já passaram.</Nota>
        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
    </Folha>
  );
}
