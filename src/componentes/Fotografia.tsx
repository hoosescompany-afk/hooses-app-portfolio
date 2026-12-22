import { useLayoutEffect, useRef, useState } from "react";

/** Fotografia que se esbate ao chegar, em vez de estalar no sítio.
 *
 *  Doze cartazes e pratos a aparecerem de repente, cada um ao seu tempo de
 *  rede, é a coisa menos acabada desta página. Só opacidade: isto é conteúdo,
 *  e conteúdo não se desloca por estética.
 *
 *  O marcador vive na moldura e não na imagem. Se pusesse o fundo na própria
 *  `img`, uma imagem que não chegasse — diferida fora do ecrã, rede em baixo,
 *  ficheiro em falta — deixava o lugar vazio, porque a opacidade zero apaga o
 *  fundo com ela. Assim o buraco nunca aparece. */
export function Fotografia({ src, externa = false, prioritaria = false, classe = "comunidade__capa comunidade__capa--foto" }: {
  src: string;
  externa?: boolean;
  /** Para a imagem que já está no ecrã quando a página abre. O `lazy` é bom
   *  para uma fila de cartazes que ainda vem longe e é mau para a cena que
   *  ocupa meio Painel inicial: aí só atrasa o único elemento que decide se a
   *  página parece pronta. */
  prioritaria?: boolean;
  classe?: string;
}) {
  const [carregada, setCarregada] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const elemento = useRef<HTMLImageElement>(null);

  /* Uma imagem em cache pode ficar pronta antes de o `onLoad` estar ligado.
     Ler `complete` antes de pintar apanha esse caso sem piscar. */
  useLayoutEffect(() => {
    if (elemento.current?.complete) setCarregada(true);
  }, []);

  return (
    <span className={classe} aria-hidden="true">
      <img
        ref={elemento}
        className="comunidade__capa-imagem"
        src={src}
        alt=""
        loading={prioritaria ? "eager" : "lazy"}
        decoding="async"
        fetchPriority={prioritaria ? "high" : undefined}
        /* Não mandar o caminho interno da app para um servidor de imagens alheio. */
        referrerPolicy={externa ? "no-referrer" : undefined}
        data-carregada={carregada || undefined}
        hidden={falhou}
        onLoad={() => setCarregada(true)}
        /* Falhar esconde a imagem e deixa o marcador à vista. Revelá-la, como
           fazia antes, punha no cartão o ícone de imagem partida do navegador,
           que é pior do que um lugar assumidamente vazio. */
        onError={() => setFalhou(true)}
      />
    </span>
  );
}
