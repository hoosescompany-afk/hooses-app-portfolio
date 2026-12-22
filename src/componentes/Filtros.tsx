import type { ReactNode, RefObject } from "react";
import { Folha } from "./Folha";
import { Icone } from "../lib/Icone";
import { contagem } from "../lib/formato";
import type { EtiquetaDeFiltro } from "../gestao/filtros";

/** As peças da barra de filtros que são iguais em todas as listas da gestão:
 *  o botão do telemóvel, o que está aplicado por baixo da barra e a folha.
 *  Os menus de cada critério são o `FiltroEmMenu` e a `ListaDeOpcoes`; a
 *  mecânica do endereço é o `useFiltrosNoEndereco`. Uma página só diz que
 *  critérios tem e o que conta. */

/** No telemóvel os menus não cabem na linha da pesquisa, e os filtros são um
 *  botão só, com quantos estão a filtrar. Abre a `FolhaDeFiltros`. */
export function BotaoDosFiltros({ activos, aoAbrir }: {
  /** Quantas opções estão escolhidas, somando todos os critérios. A pesquisa
   *  não conta: está no campo ao lado, à vista. */
  activos: number;
  aoAbrir: () => void;
}) {
  return (
    <button
      type="button"
      className="o-btn o-btn--secondary o-pressable filtro__gatilho"
      data-activo={activos > 0 ? "" : undefined}
      aria-haspopup="dialog"
      onClick={() => aoAbrir()}
    >
      <Icone nome="filter" tamanho={16} />
      Filtros
      {activos > 0 && (
        <span className="filtro__quantos">
          {activos}
          <span className="o-sr-only"> {activos === 1 ? "activo" : "activos"}</span>
        </span>
      )}
    </button>
  );
}

/** O que está aplicado, por baixo da barra: quantas linhas ficam, uma
 *  etiqueta por filtro activo e o "Limpar filtros". Vai dentro da
 *  `.o-filterbar`, a seguir aos controlos. */
export function FiltrosAplicados({ resultado, etiquetas, aoLimpar, campo }: {
  /** "3 de 15 quartos", ou `null` quando nada filtra — nem critério nem
   *  pesquisa —, e então não aparece nada. */
  resultado: string | null;
  etiquetas: readonly EtiquetaDeFiltro[];
  aoLimpar: () => void;
  /** O campo da pesquisa, para onde vai o foco depois de limpar pelo teclado. */
  campo?: RefObject<HTMLInputElement | null>;
}) {
  return (
    <>
      {/* A região viva está sempre montada, e só o texto muda. Uma região que
          entra no documento já preenchida não se anuncia, e era o que
          acontecia ao primeiro filtro; ao limpar, saía sem dizer nada. Fica
          fora do bloco de baixo, que se esconde por `:empty`. */}
      <span className="o-sr-only" role="status">
        {resultado ?? ""}
      </span>
      {resultado !== null && (
        <div className="o-filterbar__applied">
          {/* A mesma contagem, para quem vê; quem ouve tem-na em cima. */}
          <span className="o-filterbar__count" aria-hidden="true">
            {resultado}
          </span>
          {/* Cada filtro activo é uma etiqueta que se tira sozinha, sem abrir
              o menu outra vez. A pesquisa não: está escrita no campo, à vista,
              e tira-se lá. */}
          {etiquetas.map((e) => (
            <span key={e.chave} className="o-tag">
              {e.nome}
              <button
                type="button"
                className="o-tag__remove"
                aria-label={`Tirar o filtro ${e.nome}`}
                onClick={() => e.aoTirar()}
              >
                <Icone nome="close" tamanho={16} />
              </button>
            </span>
          ))}
          <button
            type="button"
            className="o-btn o-btn--ghost o-pressable o-filterbar__clear"
            onClick={(evento) => {
              aoLimpar();
              /* O botão sai com o foco dentro, e o foco caía no <body>. Vai
                 para a pesquisa — só quando veio do teclado, que ao toque
                 abria o teclado do telemóvel sem ninguém pedir. */
              if (evento.detail === 0) campo?.current?.focus();
            }}
          >
            Limpar filtros
          </button>
        </div>
      )}
    </>
  );
}

/** No telemóvel os filtros vivem numa folha, como tudo o que se escolhe na
 *  app. Aplicam-se ao tocar — a lista por trás já está filtrada quando a
 *  folha desce — e o botão do fundo diz quantas linhas vai mostrar antes de
 *  se carregar nele. Os critérios vão dentro, cada um numa `SeccaoDeFiltro`,
 *  com a mesma `ListaDeOpcoes` dos menus do computador. */
export function FolhaDeFiltros({
  aberta, aoFechar, resultado, activos, visiveis, unidade, aoLimpar, children,
}: {
  aberta: boolean;
  aoFechar: () => void;
  /** O mesmo da `FiltrosAplicados`: vai para o subtítulo da folha. */
  resultado: string | null;
  /** Quantas opções estão escolhidas: sem nenhuma, não há "Limpar". */
  activos: number;
  /** Quantas linhas a lista mostra, para o botão do fundo. */
  visiveis: number;
  /** O que se conta, "quarto" e "quartos": "Mostrar 3 quartos". */
  unidade: [singular: string, plural: string];
  /** Tira os critérios e deixa a pesquisa: é o `limparEscolhas` do hook. */
  aoLimpar: () => void;
  children: ReactNode;
}) {
  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Filtros"
      subtitulo={resultado ?? undefined}
      rodape={
        <>
          {activos > 0 && (
            <button type="button" className="o-btn o-btn--ghost o-pressable" onClick={() => aoLimpar()}>
              Limpar
            </button>
          )}
          {/* Sem resultados não há o que mostrar, e o botão diz o que faz. */}
          <button type="button" className="o-btn o-btn--primary o-pressable" onClick={() => aoFechar()}>
            {visiveis === 0 ? "Fechar" : `Mostrar ${contagem(visiveis, ...unidade)}`}
          </button>
        </>
      }
    >
      <div className="o-stack filtro__folha">{children}</div>
    </Folha>
  );
}

/** Um critério dentro da `FolhaDeFiltros`: o nome dele por cima e a lista. */
export function SeccaoDeFiltro({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="o-stack">
      <h3 className="o-overline">{titulo}</h3>
      {children}
    </section>
  );
}
