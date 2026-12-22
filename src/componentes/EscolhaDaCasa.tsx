import { useId } from "react";
import { CampoDoFormulario } from "./CampoDoFormulario";

/** A escolha de uma casa num formulário, dentro de um pop-up: o `select` da
 *  biblioteca, como os outros campos de escolher. Na barra de uma página, a
 *  casa é o menu dos filtros com uma escolha só (`ListaDeEscolhaUnica`), para
 *  ser igual aos menus das outras páginas.
 *
 *  **Uma casa escolhe-se sempre num menu, e nunca em pílulas**, decidido pelo
 *  Bruno a 12 de outubro de 2026, ao ver a Utilização: "este tipo de menu faz
 *  sempre mais sentido um dropdown, pois é possível que existam muitas casas
 *  para gerir". Uma fila de pílulas serve três ou quatro opções que não crescem
 *  — os dias, um período —; as casas de uma organização crescem, e trinta
 *  pílulas não se lêem. O menu nativo cabe quantas houver, e no telemóvel abre
 *  a lista do sistema. Nos filtros das listas, onde se escolhem várias, a casa
 *  já era um menu (`FiltroEmMenu`).
 *
 *  O rótulo por cima, como os outros campos, e `vazio` para quando ainda não
 *  há escolha. */
export function EscolhaDaCasa({ casas, escolhida, aoEscolher, rotulo = "Casa", vazio, erro, classe }: {
  casas: readonly { id: string; nome: string }[];
  escolhida: string;
  aoEscolher: (id: string) => void;
  rotulo?: string;
  /** A primeira linha quando ainda não há casa escolhida: "Escolha a casa". */
  vazio?: string;
  erro?: string | null;
  classe?: string;
}) {
  const id = useId();
  return (
    <div className={classe}>
      <CampoDoFormulario id={`${id}-casa`} rotulo={rotulo} erro={erro}>
        {(ligacao) => (
          <span className="o-select-wrap">
            <select
              {...ligacao}
              className="o-select"
              value={escolhida}
              onChange={(e) => aoEscolher(e.target.value)}
            >
              {(vazio || !escolhida) && <option value="" disabled={Boolean(escolhida)}>{vazio ?? "Escolha a casa"}</option>}
              {casas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </span>
        )}
      </CampoDoFormulario>
    </div>
  );
}
