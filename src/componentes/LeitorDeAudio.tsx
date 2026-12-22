import { useEffect, useRef, useState } from "react";
import { Icone } from "../lib/Icone";

/** Ouvir uma mensagem de voz, com o `.o-audio` da biblioteca.
 *
 *  Era um `<audio controls>` — o leitor do browser, com o desenho do browser,
 *  diferente em cada um deles e sem nada a ver com a casa. Passa a ser o
 *  componente da biblioteca: botão de tocar, barras e tempo.
 *
 *  **As barras são a onda verdadeira**, decodificada do próprio ficheiro, e não
 *  um enfeite com alturas ao acaso. A diferença importa: uma onda inventada
 *  parece dizer onde está a fala e onde está o silêncio, e não diz — é um
 *  gráfico a mentir. Ler os picos a sério custa uma passagem pelo
 *  `decodeAudioData` e resolve-o.
 *
 *  Enquanto não decodifica, as barras ficam todas à mesma altura: é uma pista
 *  de progresso honesta, que é o que uma barra sem informação deve ser. */

/** Trinta e duas barras: chega para se ver onde há fala numa mensagem de meio
 *  minuto, e não tanto que cada uma fique com menos de dois píxeis num balão
 *  estreito. */
const BARRAS = 32;

export function LeitorDeAudio({ url, nome }: { url: string; nome: string }) {
  const [aTocar, setATocar] = useState(false);
  const [posicao, setPosicao] = useState(0);
  const [duracao, setDuracao] = useState(0);
  const [picos, setPicos] = useState<number[] | null>(null);
  const som = useRef<HTMLAudioElement>(null);

  /* A onda lê-se uma vez, do ficheiro que já está em memória. Se falhar — um
     formato que este browser não decodifica — fica-se pela pista lisa, que
     continua a servir de barra de progresso. */
  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const bytes = await (await fetch(url)).arrayBuffer();
        const contexto = new AudioContext();
        const audio = await contexto.decodeAudioData(bytes);
        void contexto.close();
        if (!vivo) return;

        const canal = audio.getChannelData(0);
        const porBarra = Math.floor(canal.length / BARRAS) || 1;
        const lidos = Array.from({ length: BARRAS }, (_, i) => {
          let maior = 0;
          for (let j = i * porBarra; j < (i + 1) * porBarra && j < canal.length; j += 1) {
            const v = Math.abs(canal[j]);
            if (v > maior) maior = v;
          }
          return maior;
        });
        /* Normaliza-se pelo pico da própria mensagem: uma gravação baixinha
           tem de se ver tanto como uma alta, porque o que a onda mostra é o
           ritmo da fala e não o volume a que se gravou. */
        const tecto = Math.max(...lidos) || 1;
        setPicos(lidos.map((v) => Math.max(0.12, v / tecto)));
      } catch { /* fica a pista lisa */ }
    })();
    return () => { vivo = false; };
  }, [url]);

  const fraccao = duracao > 0 ? posicao / duracao : 0;

  return (
    <span className="o-audio conversa__audio">
      <button
        type="button"
        className="o-audio__play o-pressable"
        aria-label={aTocar ? `Pausar ${nome}` : `Reproduzir ${nome}`}
        onClick={() => {
          const el = som.current;
          if (!el) return;
          if (el.paused) void el.play(); else el.pause();
        }}
      >
        <Icone nome={aTocar ? "pause" : "play"} tamanho={16} />
      </button>

      {/* A onda é também a barra de arrastar: carrega-se onde se quer ouvir.
          É um `<input type=range>` por baixo, invisível, para o teclado e o
          leitor de ecrã terem um controlo a sério em vez de um `div` com
          eventos de rato. */}
      <span className="o-audio__wave conversa__onda">
        {(picos ?? Array.from({ length: BARRAS }, () => 0.45)).map((altura, i) => (
          <span
            key={i}
            className={`o-audio__bar${i / BARRAS < fraccao ? " is-played" : ""}`}
            style={{ height: `${Math.round(altura * 100)}%` }}
          />
        ))}
        <input
          className="conversa__onda-alvo"
          type="range"
          min={0}
          max={duracao || 0}
          step={0.1}
          value={posicao}
          aria-label={`Avançar em ${nome}`}
          onChange={(e) => {
            const t = Number(e.target.value);
            setPosicao(t);
            if (som.current) som.current.currentTime = t;
          }}
        />
      </span>

      <span className="o-audio__time">{cronometro(duracao ? duracao - posicao : 0)}</span>

      <audio
        ref={som}
        src={url}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          /* Um WebM gravado no browser chega muitas vezes com `Infinity` na
             duração, porque o contentor não tem o comprimento escrito. Lê-se
             então no fim, quando o tempo corrente passa a ser a duração. */
          setDuracao(Number.isFinite(d) ? d : 0);
        }}
        onDurationChange={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d)) setDuracao(d);
        }}
        onTimeUpdate={(e) => setPosicao(e.currentTarget.currentTime)}
        onPlay={() => setATocar(true)}
        onPause={() => setATocar(false)}
        onEnded={() => { setATocar(false); setPosicao(0); }}
        /* Um endereço novo esvazia o elemento sem dar "pause": sem isto, o botão
           ficava a dizer "Pausar" parado. */
        onEmptied={() => { setATocar(false); setPosicao(0); }}
      />
    </span>
  );
}

const cronometro = (s: number) =>
  `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
