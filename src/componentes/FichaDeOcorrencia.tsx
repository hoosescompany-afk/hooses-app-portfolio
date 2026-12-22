import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { Nota } from "./Nota";
import { useState } from "react";
import { Folha } from "./Folha";
import { Icone } from "../lib/Icone";
import { data, hora } from "../lib/formato";
import { ESTADOS, TOM, URGENCIAS, jaMexida, ondeE, type Local } from "../residente/ocorrencias";
import type { Ocorrencia } from "../dados/seed";

/** A ficha de uma ocorrência: o que se escreveu e o que a gestão respondeu.
 *
 *  É daqui que se edita e se elimina, e não da lista: numa fila de cartões,
 *  botões de apagar ao lado uns dos outros são um erro à espera de acontecer,
 *  e a regra da casa já diz que o cartão inteiro é o alvo e não leva botão.
 *
 *  Eliminar confirma-se no próprio rodapé e não noutra caixa por cima desta.
 *  Um diálogo dentro de um diálogo empilha duas camadas de topo e, no
 *  telemóvel, a segunda tapa a primeira sem se perceber de onde veio. */
export function FichaDeOcorrencia({ ocorrencia, locais, aoFechar, aoEditar, aoEliminar }: {
  ocorrencia: Ocorrencia | null;
  locais: Local[];
  aoFechar: () => void;
  aoEditar: (o: Ocorrencia) => void;
  /** Elimina, e devolve a razão por que não se eliminou, ou `null`. */
  aoEliminar: (o: Ocorrencia) => Promise<string | null>;
}) {
  const [aConfirmar, setAConfirmar] = useState(false);
  const [recusa, setRecusa] = useState<string | null>(null);

  function fechar() {
    setAConfirmar(false);
    setRecusa(null);
    aoFechar();
  }

  async function confirmarEliminar(o: Ocorrencia) {
    const razao = await aoEliminar(o);
    if (razao) {
      setRecusa(razao);
      return;
    }
    setAConfirmar(false);
    setRecusa(null);
  }

  /* A folha continua montada com a ocorrência a null para a saída ter o que
     animar; sem conteúdo, não desenha nada. */
  if (!ocorrencia) return <Folha aberta={false} aoFechar={fechar} titulo="">{null}</Folha>;

  const local = ondeE(ocorrencia.onde, locais);
  const tom = TOM[ocorrencia.estado];
  const urgencia = URGENCIAS.find((u) => u.id === ocorrencia.urgencia);
  const mexida = jaMexida(ocorrencia);

  return (
    <Folha
      aberta
      aoFechar={fechar}
      titulo={ocorrencia.assunto}
      subtitulo={ocorrencia.tipo === "problema" ? "Problema" : "Sugestão"}
      rodape={aConfirmar ? (
        <>
          <Nota tom="alerta" comoSpan>
            {recusa ?? (mexida
              ? "A gestão já pegou nesta. Ao eliminar, desaparece para si e deixa de haver conversa."
              : "Eliminar é para sempre.")}
          </Nota>
          <button type="button" className="o-btn" onClick={() => { setAConfirmar(false); setRecusa(null); }}>
            Cancelar
          </button>
          <BotaoDeGuardar className="o-btn o-btn--danger" aoCarregar={() => confirmarEliminar(ocorrencia)}>
            Eliminar
          </BotaoDeGuardar>
        </>
      ) : (
        <>
          <button
            type="button"
            className="o-btn o-btn--danger-quiet ficha__eliminar"
            onClick={() => setAConfirmar(true)}
          >
            {/* 20, como em todos os outros botões com rótulo da app. Os 16 só
                se defendem num `--sm`, e este é de altura normal. */}
            <Icone nome="trash" tamanho={20} />
            Eliminar
          </button>
          <button type="button" className="o-btn" onClick={() => aoEditar(ocorrencia)}>
            Editar
          </button>
          <button type="button" className="o-btn o-btn--primary" onClick={fechar}>
            Fechar
          </button>
        </>
      )}
    >
      <div className="ficha o-stack">
        {/* O onde e o quando à esquerda, o estado encostado à direita da mesma
            linha. A etiqueta estava por cima, sozinha, e uma pastilha de cor a
            ocupar uma linha inteira pesa mais do que aquilo que diz. */}
        <div className="ficha__estado">
          <span className="o-caption ocorrencia__meta">
            <span>
              <Icone nome={local.icone} tamanho={16} />
              {local.nome}
            </span>
            <span>
              <Icone nome="calendar" tamanho={16} />
              {data(ocorrencia.criada)}, {hora(ocorrencia.criada)}
            </span>
            {ocorrencia.editada && (
              <span>
                <Icone nome="edit" tamanho={16} />
                Editada a {data(ocorrencia.editada)}
              </span>
            )}
          </span>
          <span className={`o-badge${tom ? ` ${tom}` : ""}`}>
            {ESTADOS[ocorrencia.tipo][ocorrencia.estado]}
          </span>
        </div>

        {ocorrencia.anonima && (
          <Nota>
            Enviada sem o seu nome. A gestão vê a ocorrência, não vê quem a escreveu.
          </Nota>
        )}

        <p className="o-body-sm ficha__texto">{ocorrencia.descricao}</p>

        {urgencia && (
          <Nota>{urgencia.nome}</Nota>
        )}

        {ocorrencia.fotos && ocorrencia.fotos.length > 0 && (
          <div className="ficha__fotos">
            {ocorrencia.fotos.map((foto) => (
              <img key={foto.url} className="ficha__foto" src={foto.url} alt={foto.nome} />
            ))}
          </div>
        )}

        {ocorrencia.resposta ? (
          <div className="ficha__resposta">
            <p className="o-overline">Resposta da gestão</p>
            <p className="o-body-sm">{ocorrencia.resposta.texto}</p>
            <p className="o-caption">
              {ocorrencia.resposta.autor} · {data(ocorrencia.resposta.data)}
            </p>
          </div>
        ) : (
          <Nota>Ainda sem resposta da gestão.</Nota>
        )}
      </div>
    </Folha>
  );
}
