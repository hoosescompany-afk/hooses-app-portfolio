import { useState } from "react";
import { Icone } from "../lib/Icone";
import { partilhar, type ResultadoDaPartilha } from "../lib/partilhar";

/** Mandar uma coisa desta app a alguém.
 *
 *  Um botão só, e o que ele faz depende do dispositivo: no telemóvel abre a folha
 *  do sistema — com o WhatsApp, as mensagens e o correio já lá, pela ordem em
 *  que a pessoa os usa —, no desktop copia a ligação. Copiar sem dizer nada
 *  parecia um botão avariado, por isso o ícone troca para um visto e, onde há
 *  largura, uma nota diz o que aconteceu. Volta ao normal sozinho: não se pede
 *  a ninguém que feche um aviso de que uma cópia correu bem.
 *
 *  Vive dentro de um cartão que é todo ele um alvo, e por isso tem de ficar por
 *  cima da camada que estica o alvo principal — é o que a classe faz. */
export function BotaoDePartilha({ titulo, texto, url, nota }: {
  titulo: string;
  texto?: string;
  /** Falta quando o que se partilha não vive em endereço nenhum — uma receita,
   *  por exemplo. Aí vai o texto. */
  url?: string;
  /** O que se lê ao lado do visto quando a ligação foi copiada. Muda com o que
   *  se partilhou: uma instrução copia uma ligação, um documento copia a
   *  ligação do próprio ficheiro, e dizer "ligação" às duas escondia a
   *  diferença que interessa. */
  nota?: string;
}) {
  const [estado, setEstado] = useState<ResultadoDaPartilha | null>(null);

  async function mandar() {
    const resultado = await partilhar({ titulo, texto, url });
    /* Partilhado pelo sistema não precisa de resposta nossa: a folha do
       dispositivo já foi a confirmação, e quem desistiu sabe que desistiu. */
    if (resultado === "partilhado" || resultado === "desistiu") return;
    setEstado(resultado);
    setTimeout(() => setEstado(null), 2400);
  }

  return (
    <span className="residente__partilha">
      {estado && (
        <span className="o-caption residente__partilha-nota" role="status">
          {estado === "copiado" ? (nota ?? (url ? "Ligação copiada" : "Copiado")) : "Não deu para copiar"}
        </span>
      )}
      <button
        type="button"
        className="o-btn o-btn--icon o-btn--ghost o-pressable"
        aria-label={`Partilhar: ${titulo}`}
        onClick={mandar}
      >
        <Icone nome={estado === "copiado" ? "check" : "share"} tamanho={20} />
      </button>
    </span>
  );
}
