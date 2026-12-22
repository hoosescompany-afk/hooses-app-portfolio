import { Icone } from "../lib/Icone";
import { estadoDe, estadosDe } from "./modelo";
import type { Area, Estado } from "./modelo";

/** A etiqueta colorida do estado, com as palavras da área, que também o muda: por cima dela está um `select` do sistema,
 *  invisível, e por isso abre com o dedo, com o rato e com o teclado, e no telemóvel é a roda de sempre. */
export function EtiquetaDoEstado({ estado, area, nome, aoMudar, soOIcone = false }: {
  estado: Estado; area: Area; nome: string; aoMudar: (e: Estado) => void; soOIcone?: boolean;
}) {
  const e = estadoDe(estado, area);
  return (
    <span className={`hoob-etiqueta o-pressable${soOIcone ? " hoob-etiqueta--icone" : ""}`} data-estado={estado}>
      <Icone nome={soOIcone ? "moreVertical" : e.icone} tamanho={16} />
      {!soOIcone && <>{e.nome}<Icone nome="chevronDown" tamanho={16} /></>}
      <select aria-label={`Estado de ${nome}`} title="Mudar o estado" value={estado} onChange={(ev) => aoMudar(ev.target.value as Estado)}>
        {estadosDe(area).map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
      </select>
    </span>
  );
}
