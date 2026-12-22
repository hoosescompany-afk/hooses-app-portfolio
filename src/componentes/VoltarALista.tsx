import type { MouseEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Icone } from "../lib/Icone";
import { listaDeOrigem } from "../lib/scroll";

/** O Voltar de uma ficha para a lista de onde se abre: "Inquilinos" na ficha
 *  de uma pessoa, "Contratos" na de um contrato. Vai por cima do título.
 *
 *  Vinda da lista, recua no histórico em vez de abrir a lista de novo: é a
 *  mesma entrada, com os mesmos filtros, e a lista repõe o sítio onde estava
 *  (`useScrollDaLista`). A ligação continua a ter o endereço da lista, para se
 *  poder abrir noutro separador; só o clique simples recua. Sem a lista no
 *  estado — quem entrou pelo endereço ou veio de outro sítio —, é uma ligação
 *  como as outras para a lista sem filtros.
 *
 *  `destino` é o caminho da lista ("/contratos") e `rotulo` o nome dela, que é
 *  o que o Voltar diz: leva-se a um sítio com nome, e não "para trás". */
export function VoltarALista({ destino, rotulo }: { destino: string; rotulo: string }) {
  const { state } = useLocation();
  const navegar = useNavigate();
  const origem = listaDeOrigem(state, destino);

  function aoVoltar(evento: MouseEvent<HTMLAnchorElement>) {
    const simples = evento.button === 0
      && !evento.metaKey && !evento.ctrlKey && !evento.shiftKey && !evento.altKey;
    if (!origem.recua || !simples) return;
    evento.preventDefault();
    navegar(-1);
  }

  return (
    <Link className="o-caption residente__atalho" to={origem.lista} onClick={aoVoltar}>
      <Icone nome="chevronLeft" tamanho={16} />
      {rotulo}
    </Link>
  );
}
