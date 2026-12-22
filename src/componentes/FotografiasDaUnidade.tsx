import { useRef, useState } from "react";
import { Seccao } from "./Fichas";
import { Nota } from "./Nota";
import { Icone } from "../lib/Icone";
import { MAX_FOTOGRAFIAS, useFotografias } from "../lib/fotografias";
import type { DonoDasFotografias } from "../lib/fotografias";
import type { TipoDeUnidade } from "../dados/seed";
import { donoDasFotografiasDaCasa } from "../gestao/casas";
import type { ParaAsFotografiasDaCasa } from "../gestao/casas";

/** De quem são, para a secção: de uma unidade, na ficha dela — como sempre —,
 *  ou de uma casa, na ficha da casa. `nivel` é o do título, como na `Seccao`:
 *  por omissão 3 na unidade, que vive numa folha, e 2 na casa, que é uma
 *  página. */
type Props =
  | { unidade: { id: string; nome: string; tipo?: TipoDeUnidade }; casa?: undefined; nivel?: 2 | 3 }
  | { casa: ParaAsFotografiasDaCasa; unidade?: undefined; nivel?: 2 | 3 };

/** O que muda de um caso para o outro: a quem pedir as fotografias, o nome que
 *  as descreve e as palavras. Uma casa arrendada inteira, vista como unidade,
 *  diz "desta casa", que é o que ela é. */
function oQueSeMostra(props: Props): {
  dono: DonoDasFotografias; nome: string; daCasa: boolean; titulo: string; nivel: 2 | 3;
} {
  if (props.casa) {
    return {
      dono: donoDasFotografiasDaCasa(props.casa),
      nome: props.casa.casa.nome,
      daCasa: true,
      titulo: "Fotografias da casa",
      nivel: props.nivel ?? 2,
    };
  }
  return {
    dono: { unidadeId: props.unidade.id },
    nome: props.unidade.nome,
    daCasa: props.unidade.tipo === "casa",
    titulo: "Fotografias",
    nivel: props.nivel ?? 3,
  };
}

/** As fotografias de um quarto, na sua ficha, por pedido do Bruno a 7 de
 *  outubro de 2026: para mostrar o quarto a quem o vai arrendar, e para
 *  lembrar como estava. E, desde o mesmo dia, as de uma casa, na ficha da
 *  casa: a mesma secção, com "desta casa" no lugar de "deste quarto". Numa
 *  casa arrendada inteira são as da unidade dela (`donoDasFotografiasDaCasa`),
 *  e as duas fichas mostram as mesmas.
 *
 *  Uma grelha de miniaturas, a primeira com a marca de capa — é a que aparece
 *  no azulejo do cartão. Tocar numa abre-a em grande por cima da grelha, com
 *  "Tornar capa" e "Apagar"; apagar pede confirmação, que não há como voltar
 *  atrás. "Acrescentar fotografias" abre o seletor do sistema, que no
 *  telemóvel deixa escolher entre tirar uma agora e ir à galeria: por isso o
 *  campo não leva `capture`, que mandaria sempre para a câmara.
 *
 *  As fotografias guardam-se no servidor (`lib/fotografias.ts`), desde a fase 4
 *  da passagem ao servidor, e abrem em qualquer aparelho da gestão. */
export function FotografiasDaUnidade(props: Props) {
  const { dono, nome, daCasa, titulo, nivel } = oQueSeMostra(props);
  const { carregada, fotografias, erro, acrescentar, apagar, tornarCapa } = useFotografias(dono);
  const campo = useRef<HTMLInputElement>(null);
  const [aGuardar, setAGuardar] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [abertaId, setAbertaId] = useState<string | null>(null);
  const [aApagar, setAApagar] = useState(false);

  const aberta = fotografias.find((f) => f.id === abertaId);
  const posicao = aberta ? fotografias.indexOf(aberta) : -1;
  const cheio = fotografias.length >= MAX_FOTOGRAFIAS;

  async function escolher(ficheiros: FileList | null) {
    if (!ficheiros || ficheiros.length === 0) return;
    setAGuardar(true);
    setAviso(null);
    try {
      const { aviso: texto } = await acrescentar(ficheiros);
      setAviso(texto);
    } catch {
      setAviso("Não foi possível guardar as fotografias no servidor.");
    } finally {
      setAGuardar(false);
      /* O mesmo ficheiro escolhido duas vezes seguidas tem de voltar a contar. */
      if (campo.current) campo.current.value = "";
    }
  }

  function abrir(id: string) {
    setAbertaId(id);
    setAApagar(false);
  }

  async function confirmarApagar() {
    if (!aberta) return;
    const razao = await apagar(aberta.id);
    setAviso(razao);
    if (razao) return;
    setAbertaId(null);
    setAApagar(false);
  }

  async function passarACapa(id: string) {
    setAviso(await tornarCapa(id));
  }

  return (
    <Seccao titulo={titulo} nivel={nivel}>
      <div className="o-stack fotografias">
        {erro && <Nota tom="aviso">{erro}</Nota>}

        {aberta && (
          <figure className="fotografias__aberta">
            <img src={aberta.url} alt={`${nome}, fotografia ${posicao + 1} de ${fotografias.length}`} />
            <figcaption className="fotografias__acoes">
              {aApagar ? (
                <>
                  <span className="o-caption">Apagar esta fotografia?</span>
                  <button type="button" className="o-btn o-btn--danger o-btn--sm o-pressable" onClick={confirmarApagar}>
                    Apagar
                  </button>
                  <button type="button" className="o-btn o-btn--ghost o-btn--sm o-pressable" onClick={() => setAApagar(false)}>
                    Cancelar
                  </button>
                </>
              ) : (
                <>
                  {posicao > 0 && (
                    <button type="button" className="o-btn o-btn--secondary o-btn--sm o-pressable" onClick={() => passarACapa(aberta.id)}>
                      Tornar capa
                    </button>
                  )}
                  <button type="button" className="o-btn o-btn--ghost o-btn--sm o-pressable" onClick={() => setAApagar(true)}>
                    Apagar
                  </button>
                  <button type="button" className="o-btn o-btn--ghost o-btn--sm o-pressable" onClick={() => setAbertaId(null)}>
                    Fechar
                  </button>
                </>
              )}
            </figcaption>
          </figure>
        )}

        {carregada && fotografias.length === 0 && !erro && (
          <p className="o-caption">Ainda sem fotografias {daCasa ? "desta casa" : "deste quarto"}.</p>
        )}

        {fotografias.length > 0 && (
          <ul className="fotografias__grelha">
            {fotografias.map((f, i) => (
              <li key={f.id}>
                <button
                  type="button"
                  className="fotografias__miniatura o-pressable"
                  aria-pressed={f.id === abertaId}
                  aria-label={`Abrir a fotografia ${i + 1} de ${fotografias.length}${i === 0 ? ", a capa" : ""}`}
                  onClick={() => abrir(f.id)}
                >
                  <img src={f.miniatura} alt="" />
                  {i === 0 && <span className="o-badge fotografias__capa">Capa</span>}
                </button>
              </li>
            ))}
          </ul>
        )}

        {!cheio && !erro && (
          <>
            <input
              ref={campo}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(evento) => escolher(evento.target.files)}
            />
            <button
              type="button"
              className="o-btn o-btn--secondary o-pressable fotografias__acrescentar"
              disabled={aGuardar}
              onClick={() => campo.current?.click()}
            >
              <Icone nome="imagePlus" tamanho={20} />
              {aGuardar ? "A guardar…" : "Acrescentar fotografias"}
            </button>
          </>
        )}
        {cheio && (
          <Nota>{daCasa ? "Esta casa" : "Este quarto"} já tem as {MAX_FOTOGRAFIAS} fotografias que cabem.</Nota>
        )}
        {aviso && <Nota tom="aviso">{aviso}</Nota>}
      </div>
    </Seccao>
  );
}
