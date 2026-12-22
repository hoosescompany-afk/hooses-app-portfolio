import { useRef, useState } from "react";
import type { DragEvent as EventoDeArrasto } from "react";
import { Folha } from "./Folha";
import { Icone } from "../lib/Icone";
import { anexoDe } from "../residente/conversa";
import { tamanhoDeFicheiro } from "../lib/formato";
import type { Anexo } from "../dados/seed";

/** Juntar ficheiros a uma mensagem, com o desenho da casa.
 *
 *  **A janela do sistema não se pode vestir.** Nenhum browser deixa mudar o
 *  aspecto do selector de ficheiros do sistema operativo, e é de propósito: uma
 *  página que o pudesse desenhar podia desenhar um que parecesse outra coisa.
 *  O que se faz aqui é o que dá: tirá-la do caminho na maior parte das vezes, e
 *  vestir tudo o que está à volta.
 *
 *  Três caminhos, e só o último abre a janela do sistema:
 *
 *  - **largar em cima da zona** — no computador é o gesto mais curto;
 *  - **colar** uma imagem da área de transferência, que é como metade das
 *    capturas de ecrã chegam a uma conversa. Isso trata-se na caixa de
 *    escrever, e não aqui;
 *  - **procurar no dispositivo**, e aí a janela do sistema aparece. No telemóvel é
 *    também por aí que se chega à câmara: o selector do sistema oferece-a ao
 *    lado da galeria, e faz melhor esse trabalho do que uma câmara desenhada
 *    dentro da app — tem foco, flash, zoom e o aspecto que a pessoa conhece.
 *    Houve aqui uma, com `getUserMedia`, e saiu a 24 de setembro de 2026 por
 *    esta razão.
 *
 *  Não envia: devolve o que se escolheu a quem a abriu, e é a barra de escrever
 *  que envia. Uma folha que enviasse sozinha tirava a hipótese de escrever uma
 *  linha por cima da fotografia, que é o que quase sempre se quer fazer. */

/** A porta para a galeria.
 *
 *  É uma só, e é a que se procura: o resto — documentos, seja o que for — entra
 *  pela zona de largar lá de cima, que não filtra nada. */
const CAMINHOS = [
  {
    id: "galeria",
    nome: "Galeria",
    abaixo: "Fotografias e vídeos do dispositivo",
    icone: "image",
    /* Filtra a imagens e vídeos, e **não** leva `capture`. O `accept` encurta a
       lista que o sistema mostra sem lhe tirar a câmara — continua a oferecê-la
       ao lado da galeria, para quem quiser tirar a fotografia ali mesmo. O
       `capture` é que a forçaria e fechava as outras portas; por isso não está
       cá. */
    aceita: "image/*,video/*",
  },
] as const;

export function FolhaDeAnexo({ aberta, aoFechar, aoJuntar }: {
  aberta: boolean;
  aoFechar: () => void;
  aoJuntar: (anexos: Anexo[]) => void;
}) {
  const [escolhidos, setEscolhidos] = useState<Anexo[]>([]);
  const [aArrastar, setAArrastar] = useState(false);
  const campo = useRef<HTMLInputElement>(null);

  function receber(lista: FileList | null) {
    if (!lista || lista.length === 0) return;
    setEscolhidos((x) => [...x, ...[...lista].map((f) => anexoDe(f))]);
  }

  function largar(evento: EventoDeArrasto<HTMLLabelElement>) {
    evento.preventDefault();
    setAArrastar(false);
    receber(evento.dataTransfer.files);
  }

  function procurarNoDispositivo(aceita: string) {
    /* O `accept` tem de estar posto antes do clique, e o React só o escreve no
       render seguinte — daí ir directo ao elemento. */
    if (campo.current) {
      campo.current.accept = aceita;
      campo.current.click();
    }

  }

  function fechar() {
    setEscolhidos([]);
    setAArrastar(false);
    aoFechar();
  }

  function juntar() {
    aoJuntar(escolhidos);
    setEscolhidos([]);
    aoFechar();
  }

  return (
    <Folha
      aberta={aberta}
      aoFechar={fechar}
      titulo="Adicionar à conversa"
      subtitulo="Fotografias, vídeos e documentos"
      rodape={(
        <>
          <button type="button" className="o-btn o-btn--ghost o-pressable" onClick={fechar}>
            Cancelar
          </button>
          <button
            type="button"
            className="o-btn o-btn--primary o-pressable"
            disabled={escolhidos.length === 0}
            onClick={juntar}
          >
            {escolhidos.length <= 1 ? "Adicionar" : `Adicionar ${escolhidos.length} ficheiros`}
          </button>
        </>
      )}
    >
      <div className="o-upload">
        <label
          className={`o-dropzone${aArrastar ? " is-dragover" : ""}`}
          onDragOver={(e) => { e.preventDefault(); setAArrastar(true); }}
          onDragLeave={() => setAArrastar(false)}
          onDrop={largar}
        >
          <span className="o-dropzone__icon">
            <Icone nome="uploadCloud" tamanho={24} />
          </span>
          <span className="o-dropzone__title">
            Largue ficheiros aqui ou clique para escolher
          </span>
          <span className="o-dropzone__hint">
            Fotografias, vídeos e documentos
          </span>
          <input
            ref={campo}
            className="o-sr-only"
            type="file"
            multiple
            onChange={(e) => { receber(e.target.files); e.target.value = ""; }}
          />
        </label>

        <div className="anexo__caminhos">
          {CAMINHOS.map((c) => (
            <button
              key={c.id}
              type="button"
              className="o-card o-card--interactive residente__alvo escolha o-pressable"
              onClick={() => procurarNoDispositivo(c.aceita)}
            >
              <span className="o-card__body residente__item">
                <span className="residente__icone">
                  <Icone nome={c.icone} tamanho={24} />
                </span>
                <span className="residente__texto">
                  <span className="residente__nome">{c.nome}</span>
                  <span className="o-caption">{c.abaixo}</span>
                </span>
              </span>
            </button>
          ))}
        </div>

        {escolhidos.length > 0 && (
          <div className="o-filelist">
            {escolhidos.map((a) => (
              <div
                key={a.url}
                className={`o-file${a.tipo === "imagem" ? " o-file--imagem" : ""}`}
              >
                <span className="o-file__icon">
                  {a.tipo === "imagem"
                    ? <img src={a.url} alt="" />
                    : <Icone nome={ICONES[a.tipo]} tamanho={20} />}
                </span>
                <span className="o-file__name o-truncate">{a.nome}</span>
                <span className="o-file__meta">
                  <span className="o-file__size">{tamanhoDeFicheiro(a.bytes ?? 0)}</span>
                </span>
                <button
                  type="button"
                  className="o-btn o-btn--icon o-btn--sm o-btn--ghost o-pressable o-file__action"
                  aria-label={`Tirar ${a.nome}`}
                  onClick={() => setEscolhidos((x) => x.filter((y) => y.url !== a.url))}
                >
                  <Icone nome="trash" tamanho={16} />
                </button>
              </div>
            ))}
          </div>
        )}

      </div>
    </Folha>
  );
}

const ICONES: Record<Anexo["tipo"], string> = {
  imagem: "image",
  video: "play",
  audio: "mic",
  documento: "fileText",
};
