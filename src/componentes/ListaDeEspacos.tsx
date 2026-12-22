import { useRef, useState } from "react";
import { FolhaDoEspaco } from "./FolhaDoEspaco";
import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { Seccao } from "./Fichas";
import { Nota } from "./Nota";
import { Icone } from "../lib/Icone";
import type { Casa, Zona } from "../dados/seed";
import { comecarPeloConjuntoTipico } from "../casas/loja";
import { TEXTO_DO_CONJUNTO_TIPICO, fraseDoConjuntoTipico, legendaDoEspaco } from "./escritaDoEspaco";

/** Os espaços e equipamentos comuns de uma casa por quartos, na ficha da casa,
 *  e o que neles se muda (caderno `2026-10-07-casa-configuravel.md`, secção 3):
 *  a secção inteira, pronta a pôr num cartão, com a lista, as folhas e a frase
 *  do que se fez.
 *
 *  **Todos, e não só os que se reservam**: o hall e a casa de banho de serviço
 *  também são da casa, e o regulamento nomeia-os. Cada linha diz o nome e, por
 *  baixo, se é espaço ou equipamento e como se reserva — "Espaço · 60, 90 ou 120
 *  min", "Equipamento · 120 min, uma utilização por semana por quarto", "Espaço
 *  · Usa-se sem reserva" —, pela ordem da casa, que é a do regulamento.
 *
 *  Carregar numa linha abre a folha do espaço (`FolhaDoEspaco`), onde se muda e
 *  se apaga; "Acrescentar espaço ou equipamento" abre a mesma folha vazia. Uma
 *  casa sem nenhum oferece também "Começar pelo conjunto típico", os quatro da
 *  tabela 5.2 do Regulamento Interno, para ajustar a seguir.
 *
 *  As linhas são as das outras listas da ficha da casa — as unidades e as
 *  ocorrências —, linhas de um painel branco e não cartões, e por isso não se
 *  elevam: o que diz que se carregam é o nome a acento e a seta.
 *
 *  Numa casa arrendada inteira não desenha nada: não há espaços a partilhar com
 *  ninguém, e a loja recusava-os na mesma. */
export function ListaDeEspacos({ casa, espacos, nivel = 2 }: {
  casa: Pick<Casa, "id" | "regime">;
  /** Os espaços e equipamentos da casa, todos, pela ordem dela: o
   *  `espacosEEquipamentos` da `LinhaDeCasa`. */
  espacos: readonly Zona[];
  /** O nível do título: 2 numa página, 3 dentro de uma folha. */
  nivel?: 2 | 3;
}) {
  const [aberta, setAberta] = useState(false);
  const acrescentar = useRef<HTMLButtonElement>(null);
  /* O espaço como estava ao abrir a folha: é dele que a folha parte, e o título
     fica o mesmo enquanto ela sai, mesmo depois de o apagar. */
  const [aMudar, setAMudar] = useState<Zona | null>(null);
  const [feito, setFeito] = useState<string | null>(null);
  const [razao, setRazao] = useState<string | null>(null);
  /* A frase é desta casa: andar para a ficha de outra não a leva. */
  const [casaAntes, setCasaAntes] = useState(casa.id);
  if (casa.id !== casaAntes) {
    setCasaAntes(casa.id);
    setAberta(false);
    setFeito(null);
    setRazao(null);
  }

  if (casa.regime !== "quartos") return null;

  function abrir(zona: Zona | null) {
    setAMudar(zona);
    setAberta(true);
  }

  async function comecar() {
    const r = await comecarPeloConjuntoTipico(casa.id);
    if (!r.ok) {
      setRazao(r.razao);
      setFeito(null);
      return;
    }
    setRazao(null);
    setFeito(fraseDoConjuntoTipico(r.zonas));
    /* O botão carregado desaparece com a lista vazia; o foco fica no que
       continua lá, o "Acrescentar". */
    acrescentar.current?.focus();
  }

  return (
    <>
      <Seccao nivel={nivel} titulo="Espaços e equipamentos">
        {/* Viva desde o princípio, para cada frase se ouvir quando muda. */}
        <div role="status" className="percurso__feito">
          {feito && (
            <p className="percurso__frase">
              <Icone nome="info" tamanho={16} />
              <span>{feito}</span>
            </p>
          )}
        </div>

        {espacos.length === 0 ? (
          <>
            <p className="o-caption">
              Esta casa ainda não tem espaços nem equipamentos comuns. Sem eles os residentes não têm Reservas, e o
              regulamento da casa fica com a falta escrita.
            </p>
            <Nota>
              O conjunto típico é o da tabela 5.2 do Regulamento Interno: {TEXTO_DO_CONJUNTO_TIPICO}. Ajusta-se
              depois, um a um.
            </Nota>
          </>
        ) : (
          <>
            <ul className="consumos__conta ficha-da-casa__lista">
              {espacos.map((z) => (
                <li key={z.id}>
                  <button
                    type="button"
                    className="residente__alvo residente__item ficha-da-casa__linha"
                    aria-haspopup="dialog"
                    onClick={() => abrir(z)}
                  >
                    <span className="residente__texto">
                      <span className="ficha-da-casa__nome">{z.nome}</span>
                      <span className="o-caption">{legendaDoEspaco(z)}</span>
                    </span>
                    <Icone nome="chevronRight" tamanho={16} className="residente__seta" />
                  </button>
                </li>
              ))}
            </ul>
            <Nota>Os que se reservam aparecem nas Reservas dos residentes. Todos entram no regulamento da casa.</Nota>
          </>
        )}

        {razao && <Nota tom="alerta">{razao}</Nota>}

        <div className="editar-casa__accoes">
          {espacos.length === 0 && (
            <BotaoDeGuardar className="o-btn o-btn--secondary o-btn--sm" aoCarregar={comecar}>
              <Icone nome="layers" tamanho={16} />
              Começar pelo conjunto típico
            </BotaoDeGuardar>
          )}
          <button
            ref={acrescentar}
            type="button"
            className="o-btn o-btn--secondary o-btn--sm"
            aria-haspopup="dialog"
            onClick={() => abrir(null)}
          >
            <Icone nome="plus" tamanho={16} />
            Acrescentar espaço ou equipamento
          </button>
        </div>
      </Seccao>

      <FolhaDoEspaco
        aberta={aberta}
        aoFechar={() => setAberta(false)}
        casaId={casa.id}
        zona={aMudar}
        aoFeito={(frase) => {
          setAberta(false);
          setRazao(null);
          setFeito(frase);
        }}
      />
    </>
  );
}
