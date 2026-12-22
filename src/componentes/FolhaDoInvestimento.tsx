import { useId, useRef, useState } from "react";
import { Folha } from "./Folha";
import { Nota } from "./Nota";
import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { CamposDoInvestimento } from "./CamposDoInvestimento";
import { escritaDoInvestimento, lerInvestimento, problemasDoInvestimento } from "../investimento/modelo";
import type { CampoDoInvestimento, InvestimentoEscrito } from "../investimento/modelo";
import { definirInvestimento, useInvestimentos } from "../investimento/loja";
import { INVESTIMENTO_VAZIO } from "../investimento/modelo";

/** "Editar" do investimento, na ficha da casa (caderno
 *  `2026-10-12-rentabilidade.md`, ponto 2): os campos de `CamposDoInvestimento`,
 *  com a avaliação. Como as folhas da casa: abre com o que está guardado, mostra
 *  o erro de um campo ao sair dele ou ao tentar guardar, e não se fecha
 *  sozinha — chama `aoGuardar` com a frase do que se fez. Apagar tudo e guardar
 *  tira o investimento da casa. */
export function FolhaDoInvestimento({ aberta, aoFechar, casaId, casa, hoje, aoGuardar }: {
  aberta: boolean;
  aoFechar: () => void;
  casaId: string;
  /** O nome, para o subtítulo. */
  casa: string;
  hoje: string;
  aoGuardar: (frase: string) => void;
}) {
  const investimentos = useInvestimentos();
  const id = useId();
  const corpo = useRef<HTMLDivElement>(null);
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [escrita, setEscrita] = useState<InvestimentoEscrito>(INVESTIMENTO_VAZIO);
  const [tentou, setTentou] = useState(false);
  const [deixados, setDeixados] = useState<ReadonlySet<CampoDoInvestimento>>(new Set());
  /* A recusa da base, quando não guardou. */
  const [razao, setRazao] = useState<string | null>(null);

  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setEscrita(escritaDoInvestimento(investimentos[casaId]));
      setTentou(false);
      setDeixados(new Set());
      setRazao(null);
    }
  }

  const problemas = problemasDoInvestimento(escrita, hoje);

  async function guardar() {
    setRazao(null);
    const lido = lerInvestimento(escrita, hoje);
    if (!lido) {
      setTentou(true);
      requestAnimationFrame(() => corpo.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    const feito = await definirInvestimento(casaId, lido);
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
      titulo="Investimento"
      subtitulo={casa}
      rodape={(
        <>
          <button type="button" className="o-btn marcar__voltar" onClick={aoFechar}>Cancelar</button>
          <BotaoDeGuardar className="o-btn o-btn--primary" aoCarregar={guardar}>Guardar</BotaoDeGuardar>
        </>
      )}
    >
      <div ref={corpo} className="folha-da-casa">
        <CamposDoInvestimento
          id={id}
          escrita={escrita}
          aoMudar={setEscrita}
          erroDe={(campo) => (tentou || deixados.has(campo) ? problemas[campo] : undefined)}
          aoSair={(campo) => setDeixados((d) => (d.has(campo) ? d : new Set(d).add(campo)))}
        />
        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
    </Folha>
  );
}
