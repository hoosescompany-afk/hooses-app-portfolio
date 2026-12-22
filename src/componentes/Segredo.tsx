import { useEffect, useRef, useState } from "react";
import { Icone } from "../lib/Icone";

/** Uma chave de acesso: tapada por omissão, revelada por um gesto, tapada
 *  outra vez sozinha.
 *
 *  **O que isto faz e o que não faz, dito antes de se ler o código.**
 *
 *  Não existe maneira de impedir uma captura de ecrã numa aplicação web. Não há
 *  API para isso em browser nenhum — nem no Safari do iPhone, nem no Chrome do
 *  Android, nem em desktop. Só um invólucro nativo o consegue, e mesmo esse só
 *  em Android, com `FLAG_SECURE`; no iOS nem nativamente se impede, apenas se
 *  deteta depois de ter acontecido. Quem prometer o contrário está a prometer
 *  uma coisa que o browser não sabe fazer.
 *
 *  O que se faz aqui é reduzir a janela e o proveito:
 *
 *  - **tapado por omissão.** Uma captura feita sem pensar apanha pontos. Quem
 *    quiser o código tem de o pedir, e pedir deixa rasto na cabeça de quem
 *    pede;
 *  - **um de cada vez, e volta a tapar-se** ao fim de quinze segundos. Nunca
 *    há um ecrã com a casa toda aberta para fotografar de uma vez;
 *  - **tapa quando a janela perde o foco ou fica escondida.** É o que apanha a
 *    partilha de ecrã, o mudar de aplicação e boa parte das ferramentas de
 *    captura, que tiram o foco à janela antes de disparar;
 *  - **não se seleciona nem se copia.** Escrever à mão um código de quatro
 *    dígitos custa nada; reencaminhá-lo por engano custa a casa inteira;
 *  - **não sai na impressão**, o que fecha a via do imprimir para PDF.
 *
 *  Nada disto trava alguém decidido com um telemóvel apontado ao ecrã. Trava o
 *  descuido, que é o que na prática espalha um código. */

/** Quinze segundos: chega para marcar quatro dígitos num teclado ou escrever
 *  uma palavra-passe noutro dispositivo, e não chega para deixar o ecrã aberto e
 *  ir buscar café. */
const SEGUNDOS = 15;

export function Segredo({ rotulo, valor, secreto, de }: {
  rotulo: string;
  valor: string;
  /** Falso num nome de rede ou num endereço de conta: não é segredo, e tapá-lo
   *  só obrigava a um gesto sem ganho nenhum. */
  secreto: boolean;
  /** O nome do código, para quem ouve: numa lista com vários, "Mostrar Código"
   *  sozinho não diz de que porta é. */
  de?: string;
}) {
  const nome = de ? `${rotulo}, ${de}` : rotulo;
  const [aberto, setAberto] = useState(false);
  const temporizador = useRef<number | null>(null);

  /* Tapa sozinho, e tapa também quando a janela deixa de estar à frente. */
  useEffect(() => {
    if (!aberto) return;

    temporizador.current = window.setTimeout(() => setAberto(false), SEGUNDOS * 1000);
    const tapar = () => setAberto(false);
    window.addEventListener("blur", tapar);
    document.addEventListener("visibilitychange", tapar);

    return () => {
      if (temporizador.current) clearTimeout(temporizador.current);
      window.removeEventListener("blur", tapar);
      document.removeEventListener("visibilitychange", tapar);
    };
  }, [aberto]);

  if (!secreto) {
    return (
      <div className="acesso__campo">
        <span className="o-caption acesso__rotulo">{rotulo}</span>
        <span className="acesso__valor">{valor}</span>
      </div>
    );
  }

  return (
    <div className="acesso__campo">
      <span className="o-caption acesso__rotulo">{rotulo}</span>
      <button
        type="button"
        className="acesso__valor acesso__valor--secreto o-pressable"
        aria-label={aberto ? `Tapar ${nome}` : `Mostrar ${nome}`}
        aria-live="polite"
        onClick={() => setAberto((x) => !x)}
        /* A cópia bloqueia-se no próprio elemento e não na página: uma página
           inteira sem cópia impede quem lê o ecrã de fazer o seu trabalho. */
        onCopy={(e) => e.preventDefault()}
        onCut={(e) => e.preventDefault()}
        onContextMenu={(e) => e.preventDefault()}
      >
        <span className="acesso__chave" data-aberto={aberto ? "" : undefined}>
          {aberto ? valor : "•".repeat(Math.min(valor.length, 12))}
        </span>
        <Icone nome={aberto ? "eyeOff" : "eye"} tamanho={16} />
      </button>
    </div>
  );
}
