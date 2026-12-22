import { useState } from "react";
import { FolhaDoAviso } from "./FolhaDoAviso";
import { Seccao } from "./Fichas";
import { Nota } from "./Nota";
import { Icone } from "../lib/Icone";
import type { Aviso } from "../dados/seed";
import { useDaCasa } from "../residente/daCasa";
import { avisosDaCasa, legendaDoAviso } from "../gestao/avisos";
import { isoEmLisboa } from "../lib/formato";

/** Os avisos de uma casa, na ficha da casa (caderno `2026-10-21-a-vida-da-casa.md`,
 *  decisão 1): a secção inteira, pronta a pôr num cartão, com a lista, a folha
 *  e a frase do que se fez, no molde dos espaços (`ListaDeEspacos`).
 *
 *  À cabeça os que estão em vigor, do mais recente para trás, cada um com o dia
 *  em que se publicou, até quando aparece e quando mudou; os que já saíram do
 *  Início ficam por baixo, escondidos até se pedirem (o botão fica, com
 *  `aria-expanded`, e volta a escondê-los). Carregar num aviso abre a
 *  folha dele (`FolhaDoAviso`), onde se muda e se apaga; "Novo aviso" abre a
 *  mesma folha vazia.
 *
 *  Numa casa arrendada inteira também há avisos: uma obra no prédio, um corte de
 *  água. As linhas são as das outras listas da ficha, num painel branco, e não
 *  se elevam.
 *
 *  O dia é o de Lisboa (`isoEmLisboa`), e não o do aparelho: é o que a base
 *  conta, e a lista, a folha e o Início do residente contam o mesmo. */
export function AvisosDaCasa({ casaId, casa }: { casaId: string; casa: string }) {
  const { avisos } = useDaCasa();
  const hoje = isoEmLisboa(new Date()).slice(0, 10);
  const [aberta, setAberta] = useState(false);
  const [aMudar, setAMudar] = useState<Aviso | null>(null);
  const [feito, setFeito] = useState<string | null>(null);
  const [verPassados, setVerPassados] = useState(false);
  /* A frase é desta casa: andar para a ficha de outra não a leva. */
  const [casaAntes, setCasaAntes] = useState(casaId);
  if (casaId !== casaAntes) {
    setCasaAntes(casaId);
    setAberta(false);
    setFeito(null);
    setVerPassados(false);
  }

  const { emVigor, passados } = avisosDaCasa(avisos, casaId, hoje);

  function abrir(aviso: Aviso | null) {
    setAMudar(aviso);
    setAberta(true);
  }

  const linha = (a: Aviso) => (
    <li key={a.id}>
      <button
        type="button"
        className="residente__alvo residente__item ficha-da-casa__linha"
        aria-haspopup="dialog"
        onClick={() => abrir(a)}
      >
        <span className="residente__texto">
          <span className="ficha-da-casa__nome">{a.titulo}</span>
          <span className="o-caption">{legendaDoAviso(a, hoje)}</span>
        </span>
        <Icone nome="chevronRight" tamanho={16} className="residente__seta" />
      </button>
    </li>
  );

  return (
    <>
      <Seccao nivel={2} titulo="Avisos">
        {/* Viva desde o princípio, para cada frase se ouvir quando muda. */}
        <div role="status" className="percurso__feito">
          {feito && (
            <p className="percurso__frase">
              <Icone nome="info" tamanho={16} />
              <span>{feito}</span>
            </p>
          )}
        </div>

        {emVigor.length === 0 ? (
          <p className="o-caption">
            {passados.length === 0
              ? "Esta casa ainda não tem avisos. Um aviso aparece no Início e no sino de quem lá mora."
              : "Nenhum aviso está no Início dos residentes agora."}
          </p>
        ) : (
          <ul className="consumos__conta ficha-da-casa__lista">{emVigor.map(linha)}</ul>
        )}

        {passados.length > 0 && (
          <>
            <button
              type="button"
              className="o-btn o-btn--ghost o-btn--sm painel__mais"
              aria-expanded={verPassados}
              aria-controls={`avisos-passados-${casaId}`}
              onClick={() => setVerPassados((v) => !v)}
            >
              {verPassados
                ? "Esconder os que já saíram do Início"
                : passados.length === 1
                  ? "Mostrar o que já saiu do Início"
                  : `Mostrar os ${passados.length} que já saíram do Início`}
              <Icone nome={verPassados ? "chevronUp" : "chevronDown"} tamanho={16} />
            </button>
            <div id={`avisos-passados-${casaId}`} className="o-stack" hidden={!verPassados}>
              <h3 className="o-overline">Já saíram do Início</h3>
              <ul className="consumos__conta ficha-da-casa__lista">{passados.map(linha)}</ul>
            </div>
          </>
        )}

        {emVigor.length > 0 && (
          <Nota>Quem já saiu da casa lê só os avisos do tempo em que lá morou.</Nota>
        )}

        <div className="editar-casa__accoes">
          <button type="button" className="o-btn o-btn--secondary o-btn--sm" aria-haspopup="dialog" onClick={() => abrir(null)}>
            <Icone nome="plus" tamanho={16} />
            Novo aviso
          </button>
        </div>
      </Seccao>

      <FolhaDoAviso
        aberta={aberta}
        aoFechar={() => setAberta(false)}
        casaId={casaId}
        casa={casa}
        aviso={aMudar}
        hoje={hoje}
        aoFeito={(frase) => {
          setAberta(false);
          setFeito(frase);
        }}
      />
    </>
  );
}
