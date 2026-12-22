import { useEffect, useState } from "react";
import { Pagina } from "../Pagina";
import { Icone } from "../../lib/Icone";
import { FichaDeOcorrencia } from "../../componentes/FichaDeOcorrencia";
import { Seletor } from "../../componentes/Seletor";
import { FolhaDeOcorrencia } from "../../componentes/FolhaDeOcorrencia";
import { LinhaDeOcorrencia } from "../../componentes/LinhaDeOcorrencia";
import { useResidente } from "../../residente/dados";
import { eliminar, emAberto, locaisDaCasa, recolherCorreccao } from "../../residente/ocorrencias";
import type { Ocorrencia } from "../../dados/seed";

/** As ocorrências: o que o residente levanta à gestão e o que lhe respondem.
 *
 *  Problemas e sugestões na mesma lista, e não em duas. É o mesmo percurso —
 *  escrever, esperar, ler a resposta — e separá-las obrigava a escolher um
 *  separador antes de saber o que se ia lá encontrar. O tipo distingue-se pelo
 *  ícone e a lista ordena-se pelo que é mais recente, que é o que se veio ver.
 *
 *  Só as minhas. Uma ocorrência nomeia vizinhos e diz o que está dentro de um
 *  quarto, e isso é entre quem a escreve e quem gere a casa. */
export function Ocorrencias() {
  const r = useResidente();
  const [aLevantar, setALevantar] = useState(false);
  const [aCorrigir, setACorrigir] = useState<Ocorrencia | null>(null);
  const [aVer, setAVer] = useState<Ocorrencia | null>(null);
  const [soEmAberto, setSoEmAberto] = useState(true);

  /* Uma correcção pedida de fora — da ficha que o sino abre — chega por
     aqui. Lê-se uma vez, ao montar, e o pedido consome-se na leitura. */
  useEffect(() => {
    const pedido = recolherCorreccao();
    if (!pedido || !r) return;
    const alvo = r.ocorrencias.find((o) => o.id === pedido);
    if (alvo) setACorrigir(alvo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!r) return null;

  const locais = locaisDaCasa(r.unidade, r.espacosEEquipamentos);
  /* Só as desta pessoa, que é o que o hook dá. */
  const todas = r.ocorrencias.filter((o) => o.autorId === r.inquilino.id);
  const lista = soEmAberto ? todas.filter(emAberto) : todas;

  /* A ficha lê da lista e não da cópia que guardou ao abrir: depois de uma
     correção, o que está em `aVer` é a versão velha. */
  const aberta = aVer && todas.find((o) => o.id === aVer.id);

  function corrigir(o: Ocorrencia) {
    setAVer(null);
    setACorrigir(o);
  }

  async function apagar(o: Ocorrencia): Promise<string | null> {
    const feito = await eliminar(o);
    if (!feito.ok) return feito.razao;
    setAVer(null);
    return null;
  }

  return (
    <Pagina
      titulo="Ocorrências"
      subtitulo="Problemas e sugestões sobre a casa e a gestão"
      acoes={
        <button
          type="button"
          className="o-btn o-btn--primary o-btn--lg residente__accao"
          onClick={() => setALevantar(true)}
        >
          <Icone nome="plus" tamanho={20} />
          Levantar ocorrência
        </button>
      }
    >
      {todas.length > 0 && (
        <Seletor
          rotulo="Que ocorrências mostrar"
          classe="residente__filtro"
          opcoes={[
            { id: "abertas", nome: "Em aberto", icone: "inbox" },
            { id: "todas", nome: "Todas", icone: "layers" },
          ]}
          escolhida={soEmAberto ? "abertas" : "todas"}
          aoEscolher={(id) => setSoEmAberto(id === "abertas")}
        />
      )}

      {lista.length === 0 ? (
        <p className="o-caption">
          {todas.length === 0
            ? "Ainda não levantou nada. O que estiver avariado, ou o que achar que podia ser melhor, escreve-se aqui."
            : "Não tem nada em aberto. Está tudo respondido."}
        </p>
      ) : (
        <div className="residente__lista o-stagger o-stagger--fade">
          {lista.map((o) => (
            <LinhaDeOcorrencia
              key={o.id}
              ocorrencia={o}
              locais={locais}
              aoAbrir={() => setAVer(o)}
            />
          ))}
        </div>
      )}

      {/* A chave troca quando se passa de escrever para corrigir: o formulário
          lê os valores de partida uma vez, ao montar, e sem isto abria com o
          que lá estava da vez anterior. */}
      <FolhaDeOcorrencia
        key={aCorrigir ? `corrigir-${aCorrigir.id}` : "nova"}
        aberta={aLevantar || aCorrigir !== null}
        aoFechar={() => { setALevantar(false); setACorrigir(null); }}
        casaId={r.casa.id}
        autorId={r.inquilino.id}
        locais={locais}
        ocorrencia={aCorrigir}
      />
      <FichaDeOcorrencia
        ocorrencia={aberta ?? null}
        locais={locais}
        aoFechar={() => setAVer(null)}
        aoEditar={corrigir}
        aoEliminar={apagar}
      />
    </Pagina>
  );
}
