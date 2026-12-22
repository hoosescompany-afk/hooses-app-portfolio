import type { ReactNode } from "react";

/** A moldura de um gráfico: cabeçalho, legenda, grelha, linha de base.
 *
 *  É o primeiro gráfico da app e o que ficar escrito aqui é a lei, porque o
 *  lado da gestão vai reutilizar isto nos relatórios. O CLAUDE.md fixa o
 *  essencial — cabeçalho comum, grelha recessiva de quatro divisões com a
 *  linha de base mais firme, eixos a 11 px, rótulo directo só na coluna
 *  corrente, hachura atrás de todas as barras — e aqui ficam as duas coisas
 *  que a lei não podia prever.
 *
 *  **A transposição da grelha.** A lei está escrita para colunas. Um ranking
 *  em pistas horizontais também é um gráfico deste sistema, e a regra geral,
 *  que vale para toda a app, é esta:
 *
 *  > A grelha é sempre perpendicular às barras, com quatro divisões. A linha
 *  > de base é a linha de onde as barras nascem, e é a mais firme das cinco.
 *
 *  Em colunas, a grelha é horizontal e a base fica em baixo. Em pistas, a
 *  grelha é vertical e a base fica à esquerda.
 *
 *  **O rótulo directo, num eixo que não é de tempo.** A lei diz "só na coluna
 *  corrente" e isso pressupõe um eixo de tempo. `destaque` aponta uma barra e
 *  nunca mais do que uma: num eixo de tempo é a que contém o agora, e se o
 *  agora cair fora do eixo — fora do horário da zona, ou no segmento do fim de
 *  semana visto a uma terça — é `null` e nenhuma barra leva rótulo. Num eixo
 *  que não é de tempo, é a barra que o leitor escolheu. O que a lei protege é
 *  haver um rótulo só, e isso cumpre-se nos dois casos.
 *
 *  A moldura não sabe nada de dados: recebe as barras já desenhadas. */
export type MarcaDeLegenda = "hachura" | "solido" | "solido-madeira";

export function Grafico({
  titulo, subtitulo, legenda, eixo, children, rodape, etiqueta, controlo, nivel = 2,
}: {
  titulo: string;
  /** O nível do título: 2 numa página, 3 dentro de uma folha, cujo título já é
   *  de nível 2 (o gráfico da ficha da unidade). */
  nivel?: 2 | 3;
  /** Do que este gráfico está a falar, quando isso muda com o que se escolheu
   *  noutro sítio. Vai ao lado do título e não dentro do subtítulo, porque o
   *  subtítulo diz a unidade e essa não muda. */
  etiqueta?: ReactNode;
  /** Diz sempre a unidade. Não é opcional: a lei exige-o, porque uma barra sem
   *  unidade é uma forma bonita e mais nada. */
  subtitulo: string;
  legenda: { marca: MarcaDeLegenda; nome: string }[];
  eixo: "colunas" | "pistas";
  children: ReactNode;
  /** A frase que diz o número exacto por palavras. É onde se lê o valor
   *  quando nenhuma barra leva rótulo directo. */
  rodape?: ReactNode;
  /** O que muda as barras sem mudar o gráfico — o período das rendas no
   *  Painel —, entre o cabeçalho e a grelha. Não vai no cabeçalho: ao lado da
   *  legenda, duas filas de pílulas liam-se como uma só, e a legenda diz o que
   *  as marcas são, não o que se pode escolher. */
  controlo?: ReactNode;
}) {
  const Titulo = nivel === 3 ? "h3" : "h2";
  return (
    <figure className="grafico" data-eixo={eixo}>
      <figcaption className="grafico__cabeca">
        <div className="grafico__titulos">
          <Titulo className="grafico__titulo">
            {titulo}
            {etiqueta}
          </Titulo>
          <p className="o-caption grafico__subtitulo">{subtitulo}</p>
        </div>
        <ul className="grafico__legenda">
          {legenda.map((l) => (
            <li key={l.nome} className="grafico__legenda-item">
              <span className="grafico__marca" data-marca={l.marca} aria-hidden="true" />
              {l.nome}
            </li>
          ))}
        </ul>
      </figcaption>

      {controlo && <div className="grafico__controlo">{controlo}</div>}

      <div className="grafico__area">
        {/* Quatro divisões, recessivas, e a linha de base mais firme. São
            decoração e não estrutura: quem ouve o ecrã ouve os valores nos
            rótulos das barras, não quatro linhas a dizer "linha". */}
        <div className="grafico__grelha" aria-hidden="true">
          <span /><span /><span /><span />
        </div>
        {children}
      </div>

      {rodape && <p className="o-caption grafico__rodape">{rodape}</p>}
    </figure>
  );
}
