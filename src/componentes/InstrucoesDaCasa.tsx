import { useEffect, useRef, useState } from "react";
import { FolhaDaInstrucao } from "./FolhaDaInstrucao";
import { Seccao } from "./Fichas";
import { Nota } from "./Nota";
import { Icone } from "../lib/Icone";
import type { Casa, Instrucao, Zona } from "../dados/seed";
import { useInstrucoes } from "../instrucoes/loja";
import { instrucoesDaCasa, legendaDaInstrucao, locaisDaInstrucao } from "../gestao/instrucoes";
import { isoEmLisboa } from "../lib/formato";

/** As instruções de uma casa, na ficha da casa (caderno `2026-10-21-a-vida-da-casa.md`,
 *  decisões 1 e 17 a 19): a secção inteira, pronta a pôr num cartão, com a lista,
 *  a folha e a frase do que se fez, no molde dos avisos (`AvisosDaCasa`).
 *
 *  Da mais recente para trás, cada uma com o que leva (o vídeo e quanto dura, o
 *  YouTube ou o Vimeo, a ligação e o sítio, o PDF), onde se usa e o dia em que se
 *  publicou. Carregar numa abre a folha dela (`FolhaDaInstrucao`), onde se muda e
 *  se apaga; "Nova instrução" abre a mesma folha vazia. Numa casa arrendada
 *  inteira também há instruções (a caldeira, o lixo), e os sítios são a casa e
 *  mais nenhum. As linhas são as das outras listas da ficha, num painel branco, e
 *  não se elevam. */
export function InstrucoesDaCasa({ casa, espacos }: {
  casa: Pick<Casa, "id" | "nome" | "regime">;
  /** Os espaços e equipamentos comuns da casa, todos. */
  espacos: readonly Pick<Zona, "id" | "nome">[];
}) {
  const instrucoes = useInstrucoes();
  const hoje = isoEmLisboa(new Date()).slice(0, 10);
  const [aberta, setAberta] = useState(false);
  const [aMudar, setAMudar] = useState<Instrucao | null>(null);
  const [feito, setFeito] = useState<string | null>(null);
  /* A frase é desta casa: andar para a ficha de outra não a leva. */
  const [casaAntes, setCasaAntes] = useState(casa.id);
  /* A casa que se está a ver agora, para uma gravação que acaba depois de a
     folha se fechar dizer a frase só na ficha da casa dela. */
  const casaAgora = useRef(casa.id);
  useEffect(() => {
    casaAgora.current = casa.id;
  }, [casa.id]);
  if (casa.id !== casaAntes) {
    setCasaAntes(casa.id);
    setAberta(false);
    setFeito(null);
  }

  const locais = locaisDaInstrucao(casa.regime, espacos);
  const lista = instrucoesDaCasa(instrucoes, casa.id);

  function abrir(instrucao: Instrucao | null) {
    setAMudar(instrucao);
    setAberta(true);
  }

  return (
    <>
      <Seccao nivel={2} titulo="Instruções">
        {/* Viva desde o princípio, para cada frase se ouvir quando muda. */}
        <div role="status" className="percurso__feito">
          {feito && (
            <p className="percurso__frase">
              <Icone nome="info" tamanho={16} />
              <span>{feito}</span>
            </p>
          )}
        </div>

        {lista.length === 0 ? (
          <p className="o-caption">
            Esta casa ainda não tem instruções. Um vídeo, uma ligação ou um PDF que explique como se faz alguma coisa
            na casa fica nas Instruções de quem lá mora.
          </p>
        ) : (
          <ul className="consumos__conta ficha-da-casa__lista">
            {lista.map((i) => (
              <li key={i.id}>
                <button
                  type="button"
                  className="residente__alvo residente__item ficha-da-casa__linha"
                  aria-haspopup="dialog"
                  onClick={() => abrir(i)}
                >
                  <span className="residente__texto">
                    <span className="ficha-da-casa__nome">{i.titulo}</span>
                    <span className="o-caption">{legendaDaInstrucao(i, locais, hoje)}</span>
                  </span>
                  <Icone nome="chevronRight" tamanho={16} className="residente__seta" />
                </button>
              </li>
            ))}
          </ul>
        )}

        {lista.length > 0 && (
          <Nota>Lêem-nas os residentes com contrato em vigor ou por começar; quem já saiu deixa de as ver.</Nota>
        )}

        <div className="editar-casa__accoes">
          <button type="button" className="o-btn o-btn--secondary o-btn--sm" aria-haspopup="dialog" onClick={() => abrir(null)}>
            <Icone nome="plus" tamanho={16} />
            Nova instrução
          </button>
        </div>
      </Seccao>

      <FolhaDaInstrucao
        aberta={aberta}
        aoFechar={() => setAberta(false)}
        casaId={casa.id}
        casa={casa.nome}
        locais={locais}
        instrucao={aMudar}
        aoFeito={(frase) => {
          setAberta(false);
          setFeito(frase);
        }}
        aoAcabarDepois={(frase, daCasa) => {
          if (daCasa === casaAgora.current) setFeito(frase);
        }}
      />
    </>
  );
}
