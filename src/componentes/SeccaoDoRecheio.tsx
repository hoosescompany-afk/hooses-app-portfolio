import { useId, useState } from "react";
import { Seccao } from "./Fichas";
import { Nota } from "./Nota";
import { FolhaDaCategoria, FolhaDaIntervencao, FolhaDoArtigo, FolhaDosValoresDoRegulamento } from "./FolhasDoRecheio";
import { legendaDaIntervencao, legendaDoRecheio, legendaDoTarifario } from "./escritaDoRecheio";
import { Icone } from "../lib/Icone";
import { euros } from "../lib/formato";
import { useRecheioDaOrganizacao } from "../organizacao/loja";
import type { ArtigoDaOrganizacao, CategoriaDaOrganizacao, IntervencaoDaOrganizacao } from "../organizacao/recheio";

/** O que se diz em toda a secção: onde vale o que se muda aqui. É a frase que
 *  o caderno pede, e o resto — que um contrato assinado fica com o que se
 *  assinou — é o que quem muda um valor pergunta a seguir. */
const ONDE_VALE = "Vale para o regulamento de todas as casas e para os contratos gerados a partir de agora. "
  + "Os contratos já assinados ficam com o que se assinou.";

/* A folha aberta, e a linha de que partiu, como estava ao abrir. */
type Aberta = "artigo" | "categoria" | "intervencao" | "valores";

/** O recheio-tipo e o tarifário das intervenções da organização, a terceira
 *  secção das Definições (caderno `2026-10-11-modelos-e-importar-contrato.md`,
 *  "O que muda a 12 de outubro de 2026"): a secção inteira, pronta a pôr num
 *  cartão da página, com as listas, os pop-ups e a frase do que se fez.
 *
 *  **O que se vê é o que o regulamento escreve**, pela ordem dele: cada
 *  categoria do recheio-tipo com o nome em caixa alta por cima — como o título
 *  da tabela dela no regulamento — e os artigos com o valor de referência à
 *  direita; e as intervenções com o valor, ou a mão de obra e o artigo a cujo
 *  valor se soma ("Mão de obra, somada ao valor da fechadura").
 *
 *  **Edita-se linha a linha, por pop-up** (`FolhasDoRecheio.tsx`): carregar num
 *  artigo ou numa intervenção abre a folha dela, onde se muda e se retira; a
 *  última linha de cada lista acrescenta; o lápis de uma categoria muda-lhe o
 *  nome ou retira-a com os artigos; "Acrescentar categoria" abre uma nova, com
 *  o primeiro artigo. As linhas são de um painel branco, como as listas da
 *  ficha da casa, e não cartões: não se elevam, e o que diz que se carregam é o
 *  nome a acento e a seta.
 *
 *  **"Voltar aos valores do Regulamento"** só aparece quando há alguma coisa
 *  mudada, e pergunta antes; sem nada mudado, a secção diz de onde vêm os
 *  valores. A nota do princípio diz onde vale o que aqui se muda.
 *
 *  Grava pela loja da organização (`organizacao/loja.ts`), na base, por cima dos
 *  valores do Regulamento. Quem pode mexer — os três papéis da gestão — é da
 *  página. */
export function SeccaoDoRecheio({ nivel = 2 }: {
  /** O nível do título da secção: 2 numa página, 3 dentro de uma secção maior.
   *  As listas levam os dois seguintes. */
  nivel?: 2 | 3;
}) {
  const emUso = useRecheioDaOrganizacao();
  const idDoRecheio = useId();
  const idDoTarifario = useId();
  const [aberta, setAberta] = useState<Aberta | null>(null);
  const [categoria, setCategoria] = useState<CategoriaDaOrganizacao | null>(null);
  const [artigo, setArtigo] = useState<ArtigoDaOrganizacao | null>(null);
  const [intervencao, setIntervencao] = useState<IntervencaoDaOrganizacao | null>(null);
  const [feito, setFeito] = useState<string | null>(null);

  const Parte = nivel === 2 ? "h3" : "h4";
  const DaCategoria = nivel === 2 ? "h4" : "h5";
  const mudado = emUso.mudado.recheio || emUso.mudado.tarifario;

  function abrirArtigo(c: CategoriaDaOrganizacao, a: ArtigoDaOrganizacao | null) {
    setCategoria(c);
    setArtigo(a);
    setAberta("artigo");
  }
  function abrirCategoria(c: CategoriaDaOrganizacao | null) {
    setCategoria(c);
    setAberta("categoria");
  }
  function abrirIntervencao(i: IntervencaoDaOrganizacao | null) {
    setIntervencao(i);
    setAberta("intervencao");
  }
  const fechar = () => setAberta(null);
  const aoFeito = (frase: string) => {
    setAberta(null);
    setFeito(frase);
  };

  return (
    <>
      <Seccao nivel={nivel} titulo="Recheio e intervenções">
        <p className="recheio__intro">
          O recheio-tipo, com o que vale cada artigo, e o que custa cada intervenção: são as tabelas do regulamento por
          onde se valoriza o que falte, se estrague ou precise de limpeza na vistoria de saída. São da organização, e
          iguais em todas as casas.
        </p>
        <Nota>{ONDE_VALE}</Nota>

        {/* Viva desde o princípio, para cada frase se ouvir quando muda. */}
        <div role="status" className="percurso__feito">
          {feito && (
            <p className="percurso__frase">
              <Icone nome="info" tamanho={16} />
              <span>{feito}</span>
            </p>
          )}
        </div>

        <section className="recheio__parte" aria-labelledby={idDoRecheio}>
          <div className="recheio__cabeca-da-parte">
            <Parte id={idDoRecheio} className="recheio__titulo">Recheio-tipo</Parte>
            <span className="recheio__legenda">{legendaDoRecheio(emUso)}</span>
          </div>

          {emUso.categorias.map((c) => (
            <div key={c.id} className="recheio__categoria">
              <div className="recheio__cabeca">
                <DaCategoria className="o-overline recheio__nome-da-categoria">{c.categoria}</DaCategoria>
                <button
                  type="button"
                  className="o-btn o-btn--icon o-btn--ghost o-btn--sm o-pressable"
                  aria-haspopup="dialog"
                  aria-label={`Editar a categoria ${c.categoria}`}
                  title="Editar a categoria"
                  onClick={() => abrirCategoria(c)}
                >
                  <Icone nome="edit" tamanho={16} />
                </button>
              </div>
              <ul className="consumos__conta ficha-da-casa__lista">
                {c.artigos.map((a) => (
                  <li key={a.id}>
                    <button
                      type="button"
                      className="residente__alvo residente__item ficha-da-casa__linha recheio__linha"
                      aria-haspopup="dialog"
                      onClick={() => abrirArtigo(c, a)}
                    >
                      <span className="residente__texto">
                        <span className="ficha-da-casa__nome">{a.artigo}</span>
                      </span>
                      <span className="recheio__valor">{euros(a.valor)}</span>
                      <Icone nome="chevronRight" tamanho={16} className="residente__seta" />
                    </button>
                  </li>
                ))}
                <li>
                  <button
                    type="button"
                    className="residente__alvo residente__item ficha-da-casa__linha recheio__acrescentar"
                    aria-haspopup="dialog"
                    aria-label={`Acrescentar artigo a ${c.categoria}`}
                    onClick={() => abrirArtigo(c, null)}
                  >
                    <Icone nome="plus" tamanho={16} />
                    <span className="ficha-da-casa__nome">Acrescentar artigo</span>
                  </button>
                </li>
              </ul>
            </div>
          ))}

          <div className="editar-casa__accoes">
            <button
              type="button"
              className="o-btn o-btn--secondary o-btn--sm"
              aria-haspopup="dialog"
              onClick={() => abrirCategoria(null)}
            >
              <Icone nome="plus" tamanho={16} />
              Acrescentar categoria
            </button>
          </div>
        </section>

        <section className="recheio__parte" aria-labelledby={idDoTarifario}>
          <div className="recheio__cabeca-da-parte">
            <Parte id={idDoTarifario} className="recheio__titulo">Intervenções</Parte>
            <span className="recheio__legenda">{legendaDoTarifario(emUso)}</span>
          </div>
          <ul className="consumos__conta ficha-da-casa__lista">
            {emUso.intervencoes.map((i) => {
              const legenda = legendaDaIntervencao(i);
              return (
                <li key={i.id}>
                  <button
                    type="button"
                    className="residente__alvo residente__item ficha-da-casa__linha recheio__linha"
                    aria-haspopup="dialog"
                    onClick={() => abrirIntervencao(i)}
                  >
                    <span className="residente__texto">
                      <span className="ficha-da-casa__nome">{i.intervencao}</span>
                      {legenda && <span className="o-caption">{legenda}</span>}
                    </span>
                    <span className="recheio__valor">{euros(i.valor)}</span>
                    <Icone nome="chevronRight" tamanho={16} className="residente__seta" />
                  </button>
                </li>
              );
            })}
            <li>
              <button
                type="button"
                className="residente__alvo residente__item ficha-da-casa__linha recheio__acrescentar"
                aria-haspopup="dialog"
                onClick={() => abrirIntervencao(null)}
              >
                <Icone nome="plus" tamanho={16} />
                <span className="ficha-da-casa__nome">Acrescentar intervenção</span>
              </button>
            </li>
          </ul>
        </section>

        <div className="editar-casa__accoes recheio__origem">
          {mudado ? (
            <button
              type="button"
              className="o-btn o-btn--secondary o-btn--sm"
              aria-haspopup="dialog"
              onClick={() => setAberta("valores")}
            >
              <Icone nome="refresh" tamanho={16} />
              Voltar aos valores do Regulamento
            </button>
          ) : (
            <p className="recheio__legenda">São os valores do Regulamento Interno da Hooses.</p>
          )}
        </div>
      </Seccao>

      <FolhaDoArtigo
        aberta={aberta === "artigo"}
        aoFechar={fechar}
        categoria={categoria}
        artigo={artigo}
        aoFeito={aoFeito}
      />
      <FolhaDaCategoria aberta={aberta === "categoria"} aoFechar={fechar} categoria={categoria} aoFeito={aoFeito} />
      <FolhaDaIntervencao aberta={aberta === "intervencao"} aoFechar={fechar} intervencao={intervencao} aoFeito={aoFeito} />
      <FolhaDosValoresDoRegulamento aberta={aberta === "valores"} aoFechar={fechar} aoFeito={aoFeito} />
    </>
  );
}
