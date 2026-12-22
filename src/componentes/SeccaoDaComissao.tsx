import { useState } from "react";
import { Nota } from "./Nota";
import { Linhas } from "./Fichas";
import { FolhaDaComissao } from "./FolhasDaComissao";
import { Icone } from "../lib/Icone";
import { taxa, useComissao } from "../comissao/loja";
import "../app/editar-casa.css";

/** A comissão de gestão nas Definições (caderno
 *  `docs/cadernos/2026-10-12-relatorios.md`, ponto 3): a percentagem da
 *  organização e o IVA, que os Relatórios descontam à conta de cada casa, e
 *  quantas casas têm a sua. O cartão das outras secções, que não se eleva; o
 *  "Editar" abre a folha, e a frase do que se fez fica por cima das linhas. */
export function SeccaoDaComissao() {
  const comissao = useComissao();
  const [aberta, setAberta] = useState(false);
  const [feito, setFeito] = useState<string | null>(null);
  const casas = Object.keys(comissao.porCasa).length;
  const senhorios = Object.keys(comissao.porProprietario).length;
  const quantos = (n: number, um: string, varios: string) => (n === 1 ? um : `${n} ${varios}`);
  const comAsua = [
    senhorios > 0 && quantos(senhorios, "um senhorio", "senhorios"),
    casas > 0 && quantos(casas, "uma casa", "casas"),
  ].filter(Boolean).join(" e ");

  return (
    <section className="o-card definicoes__seccao" id="comissao" aria-labelledby="comissao-titulo">
      <div className="o-card__body">
        <h2 className="o-overline" id="comissao-titulo">Comissão de gestão</h2>
        <p className="definicoes__explica">
          O que a gestão cobra ao senhorio: uma percentagem da renda habitacional que entra, com IVA. Os Relatórios
          descontam-na à conta de cada casa, com o nome da gestora.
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
            { rotulo: "Percentagem das rendas", valor: taxa(comissao.percentagem) },
            { rotulo: "IVA da comissão", valor: taxa(comissao.iva) },
          ]}
        />
        <Nota>
          {comAsua
            ? `Vale onde não há outra: ${comAsua} ${senhorios + casas === 1 ? "tem" : "têm"} percentagem própria.`
            : "Vale em todas as casas."}
          {" "}Cada senhorio e cada casa pode ter a sua, na ficha da casa. O IVA é sempre este.
        </Nota>
        <div className="editar-casa__accoes">
          <button
            type="button"
            className="o-btn o-btn--secondary o-btn--sm"
            aria-haspopup="dialog"
            aria-label="Editar a comissão de gestão"
            onClick={() => { setFeito(null); setAberta(true); }}
          >
            <Icone nome="edit" tamanho={16} />
            Editar
          </button>
        </div>
      </div>

      <FolhaDaComissao
        aberta={aberta}
        aoFechar={() => setAberta(false)}
        aoGuardar={(frase) => { setAberta(false); setFeito(frase); }}
      />
    </section>
  );
}
