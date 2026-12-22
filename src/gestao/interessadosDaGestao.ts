import { useEffect, useMemo, useState } from "react";
import { useGestao } from "./dados";
import { linhasDeInteressados, tarefasDosInteressados } from "./interessados";
import type { LinhaDeInteressado, TarefasDosInteressados } from "./interessados";
import { useInteressados } from "../interessados/loja";

/** Os interessados contados sobre a vista da gestão, como o Painel, o sino e a
 *  folha de terminar os lêem (caderno `docs/cadernos/2026-11-18-interessados.md`,
 *  decisão 24), no molde de `useConversasDaGestao`: nulo fora da gestão, e
 *  contados só quando muda o que os faz (a vista ou a loja), e não a cada
 *  desenho, que o sino está em todas as páginas.
 *
 *  Não espera pela loja: enquanto ela não chega, as listas vêm vazias, e as
 *  linhas do Painel e do sino não aparecem, sem prender a página. `agora` é o
 *  instante desta leitura, para as esperas e as 48 horas do sino; `recusas`, as
 *  entradas do formulário recusadas nas últimas 24 horas, somadas por todas as
 *  ligações (decisão 9).
 *
 *  O instante avança de minuto a minuto (`MINUTO`), também sem nada mudar na
 *  loja: sem isso, o sino, que não se desmonta, ficava preso na hora em que a
 *  loja chegou, e dizia "novo" depois das 48 horas, ou não contava o Sem
 *  resposta, ao mesmo tempo que a página Interessados já o contava. */
export function useInteressadosDaGestao(): {
  linhas: LinhaDeInteressado[];
  tarefas: TarefasDosInteressados;
  agora: Date;
  recusas: number;
} | null {
  const gestao = useGestao();
  const dados = useInteressados();
  const minuto = useMinuto();
  return useMemo(() => {
    if (!gestao) return null;
    const agora = new Date(Math.max(Date.now(), minuto));
    const linhas = linhasDeInteressados(gestao, dados, agora);
    const recusas = Object.values(dados.recusas).reduce((soma, n) => soma + n, 0);
    return { linhas, tarefas: tarefasDosInteressados(linhas, gestao, agora), agora, recusas };
  }, [gestao, dados, minuto]);
}

const MINUTO = 60_000;

/* Um relógio que muda a cada minuto, só para refazer a conta. */
function useMinuto(): number {
  const [instante, setInstante] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setInstante(Date.now()), MINUTO);
    return () => window.clearInterval(id);
  }, []);
  return instante;
}
