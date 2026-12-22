import { useState } from "react";
import { Nota } from "./Nota";
import { Linhas } from "./Fichas";
import { FolhaDosImpostos } from "./FolhasDosImpostos";
import { Icone } from "../lib/Icone";
import { taxa } from "../comissao/loja";
import { useImpostos } from "../impostos/loja";
import { TAXA_DO_IMPOSTO_DO_SELO } from "../contratacao/impostoDoSelo";
import "../app/editar-casa.css";

/** Os impostos do senhorio nas Definições (caderno
 *  `docs/cadernos/2026-10-30-impostos-e-media.md`, decisão 2), ao lado da
 *  comissão de gestão e no molde dela: o imposto sobre as rendas, que a
 *  organização muda, e o imposto do selo dos contratos novos, que se conta
 *  sozinho. Os Relatórios descontam os dois antes do resultado. O cartão das
 *  outras secções, que não se eleva; o "Editar" abre a folha, e a frase do que
 *  se fez fica por cima das linhas. */
export function SeccaoDosImpostos() {
  const impostos = useImpostos();
  const [aberta, setAberta] = useState(false);
  const [feito, setFeito] = useState<string | null>(null);

  return (
    <section className="o-card definicoes__seccao" id="impostos" aria-labelledby="impostos-titulo">
      <div className="o-card__body">
        <h2 className="o-overline" id="impostos-titulo">Impostos do senhorio</h2>
        <p className="definicoes__explica">
          O que o senhorio paga às Finanças pelas rendas. Os Relatórios descontam-no antes do resultado líquido, no mês
          da renda, e não no dia em que se paga.
        </p>

        {/* Viva desde o princípio, para cada frase se ouvir quando muda. */}
        <div role="status" className="percurso__feito">
          {feito && (
            <p className="percurso__frase">
              <Icone nome="info" tamanho={16} />
              <span>{feito}</span>
            </p>
          )}
        </div>

        <Linhas
          linhas={[
            { rotulo: "Imposto sobre as rendas", valor: taxa(impostos.sobreRendas) },
            { rotulo: "Imposto do selo dos contratos novos", valor: `${taxa(TAXA_DO_IMPOSTO_DO_SELO)} da renda de um mês` },
          ]}
        />
        <Nota>
          O imposto sobre as rendas conta-se sobre a renda habitacional que entra e as cauções retidas como renda, em
          todas as casas. O do selo conta no mês em que cada contrato começa, e, quando o contrato o põe a cargo de quem
          arrenda, conta também o reembolso.
        </Nota>
        <div className="editar-casa__accoes">
          <button
            type="button"
            className="o-btn o-btn--secondary o-btn--sm"
            aria-haspopup="dialog"
            aria-label="Editar os impostos do senhorio"
            onClick={() => { setFeito(null); setAberta(true); }}
          >
            <Icone nome="edit" tamanho={16} />
            Editar
          </button>
        </div>
      </div>

      <FolhaDosImpostos
        aberta={aberta}
        aoFechar={() => setAberta(false)}
        aoGuardar={(frase) => { setAberta(false); setFeito(frase); }}
      />
    </section>
  );
}
