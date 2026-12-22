import { useState } from "react";
import { FolhaDoCredito } from "./FolhaDoCredito";
import { Linhas, Seccao } from "./Fichas";
import { Nota } from "./Nota";
import { Icone } from "../lib/Icone";
import { euros } from "../lib/formato";
import { useCreditos } from "../creditos/loja";
import {
  emDividaEm, estadoDoCredito, nomesDosCreditos, planoDoCredito, prestacaoNoMes, resumoDoCredito, semPlanoPeloQueFalta,
  terminouAte,
} from "../creditos/modelo";
import type { Credito } from "../creditos/modelo";

/** Os créditos de uma casa, na ficha dela (caderno `2026-10-30-creditos.md`,
 *  decisão 2): todos num sítio só, o que pagou a compra e os que pagaram as obras,
 *  com a mesma regra. A secção inteira, pronta a pôr num cartão, com a lista, a
 *  folha (`FolhaDoCredito`) e a frase do que se fez, no molde dos avisos.
 *
 *  Cada crédito numa linha do painel branco: o nome, o que se sabe dele
 *  (`resumoDoCredito`) e o que fica em dívida hoje, ou, sem plano, que a prestação
 *  conta inteira; à direita, a prestação deste mês, ou o estado quando acabou.
 *  Carregar abre a folha, onde se muda, se dá por terminado e se apaga;
 *  "Acrescentar crédito" abre a mesma folha vazia. As linhas não se elevam:
 *  são de um painel. */
export function CreditosDaCasa({ casaId, casa, hoje }: { casaId: string; casa: string; hoje: string }) {
  const todos = useCreditos();
  const [aberta, setAberta] = useState(false);
  const [aMudar, setAMudar] = useState<Credito | null>(null);
  const [feito, setFeito] = useState<string | null>(null);
  /* A frase é desta casa: andar para a ficha de outra não a leva. */
  const [casaAntes, setCasaAntes] = useState(casaId);
  if (casaId !== casaAntes) {
    setCasaAntes(casaId);
    setAberta(false);
    setFeito(null);
  }

  /* Os que ainda contam primeiro, pela primeira prestação; os acabados no fim. */
  const creditos = todos
    .filter((c) => c.casaId === casaId)
    .sort((a, b) => Number(terminouAte(a, hoje)) - Number(terminouAte(b, hoje))
      || a.primeiraPrestacao.localeCompare(b.primeiraPrestacao) || a.nome.localeCompare(b.nome, "pt-PT"));
  const mes = hoje.slice(0, 7);
  const emCurso = creditos.filter((c) => !terminouAte(c, hoje));
  const semPlano = emCurso.filter((c) => !planoDoCredito(c));
  const dividas = emCurso.map((c) => emDividaEm(c, hoje)).filter((v): v is number => v !== null);
  /* As prestações do mês somam-se em todos, e não só nos em curso: um crédito que
     acabou este mês (a última prestação a 12, ou dado por terminado a 20) teve a
     deste mês, e as Despesas contam-na. */
  const prestacoes = creditos.map((c) => prestacaoNoMes(c, mes)?.valor ?? 0);

  function abrir(c: Credito | null) {
    setAMudar(c);
    setAberta(true);
  }

  return (
    <>
      <Seccao nivel={2} titulo="Créditos">
        {/* Viva desde o princípio, para cada frase se ouvir quando muda. */}
        <div role="status" className="percurso__feito">
          {feito && (
            <p className="percurso__frase">
              <Icone nome="info" tamanho={16} />
              <span>{feito}</span>
            </p>
          )}
        </div>

        {creditos.length === 0 ? (
          <p className="o-caption">
            Esta casa ainda não tem créditos. Um crédito acrescentado aqui conta nas Despesas e nos Relatórios, desde a
            primeira prestação.
          </p>
        ) : (
          <ul className="consumos__conta ficha-da-casa__lista">
            {creditos.map((c) => {
              const estado = estadoDoCredito(c, hoje);
              const divida = emDividaEm(c, hoje);
              const noMes = prestacaoNoMes(c, mes);
              const legenda = [
                resumoDoCredito(c),
                estado ? null : divida !== null ? `${euros(divida)} em dívida` : "Sem plano: a prestação conta inteira",
              ].filter(Boolean).join(" · ");
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    className="residente__alvo residente__item ficha-da-casa__linha"
                    aria-haspopup="dialog"
                    onClick={() => abrir(c)}
                  >
                    <span className="residente__texto">
                      <span className="ficha-da-casa__nome">{c.nome}</span>
                      <span className="o-caption">{legenda}</span>
                    </span>
                    {estado ? (
                      <span className="o-badge">{estado}</span>
                    ) : noMes ? (
                      <span className="ficha-da-casa__valor">{euros(noMes.valor)}</span>
                    ) : null}
                    <Icone nome="chevronRight" tamanho={16} className="residente__seta" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {emCurso.length > 1 && (
          <Linhas
            linhas={[
              { rotulo: "Prestações deste mês", valor: euros(prestacoes.reduce((s, v) => s + Math.round(v * 100), 0) / 100) },
              ...(dividas.length > 0
                ? [{
                  rotulo: dividas.length === emCurso.length ? "Em dívida hoje" : "Em dívida hoje, nos que têm plano",
                  valor: euros(dividas.reduce((s, v) => s + Math.round(v * 100), 0) / 100),
                }]
                : []),
            ]}
          />
        )}

        {/* A cada um o que lhe falta: um crédito sem o prazo não ouve que lhe
            falta a TAN. */}
        {semPlanoPeloQueFalta(semPlano).map((g) => {
          const um = g.creditos.length === 1;
          return (
            <Nota key={g.sem}>
              {g.sem}, {um ? "a prestação" : "as prestações"} de {nomesDosCreditos(g.creditos)} {um ? "conta inteira" : "contam inteiras"},
              como custo, com o capital, que não se separa dos juros. Escrevendo {g.escrever}, {um ? "parte-se sozinha" : "partem-se sozinhas"},
              também nos meses que já passaram.
            </Nota>
          );
        })}
        {creditos.length > 0 && (
          <Nota>
            Os juros contam como custo nos Relatórios, e o capital, que só desce a dívida, sai do fluxo de caixa. As
            prestações aparecem nas Despesas, calculadas daqui; os seguros que o banco junta registam-se lá, à parte.
          </Nota>
        )}

        <div className="editar-casa__accoes">
          <button type="button" className="o-btn o-btn--secondary o-btn--sm" aria-haspopup="dialog" onClick={() => abrir(null)}>
            <Icone nome="plus" tamanho={16} />
            Acrescentar crédito
          </button>
        </div>
      </Seccao>

      <FolhaDoCredito
        aberta={aberta}
        aoFechar={() => setAberta(false)}
        casaId={casaId}
        casa={casa}
        credito={aMudar}
        hoje={hoje}
        aoFeito={(frase) => {
          setAberta(false);
          setFeito(frase);
        }}
      />
    </>
  );
}
