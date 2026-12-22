import { useEffect, useRef, useState } from "react";
import { Icone } from "../lib/Icone";
import { Folha } from "./Folha";

/** Gravar uma mensagem de voz.
 *
 *  Usa a `MediaRecorder` do próprio browser, que existe em todo o lado onde
 *  esta app corre. Não há biblioteca, não há conversão: o que sai é o formato
 *  nativo do browser — WebM no Chrome e no Firefox, MP4 no Safari — e o leitor
 *  do mesmo browser toca-o. Converter para um formato só exigiria processamento
 *  no servidor, e não há servidor.
 *
 *  **O microfone só se liga quando se carrega para gravar**, e desliga-se
 *  quando se acaba. Uma app que pede o microfone ao abrir uma página é uma app
 *  que ninguém autoriza duas vezes — e uma que o deixa ligado depois de gravar
 *  é pior do que isso: o ponto vermelho do sistema fica aceso e a pessoa não
 *  percebe porquê.
 *
 *  **Enquanto grava mostram-se as barras de nível da biblioteca** (`.o-levels`),
 *  e elas mexem-se com o som que entra e não com um relógio. É a diferença
 *  entre dizer "estou a gravar" e mostrar que se está a ouvir: se o microfone
 *  estiver tapado, as barras ficam quietas e vê-se logo, em vez de se descobrir
 *  na mensagem enviada. */

/** Doze, que é o número que a biblioteca desenha nas referências. */
const BARRAS = 12;

/** Porque é que o microfone não está disponível. São coisas diferentes com
 *  respostas diferentes, e dizer "não deu acesso" quando o problema é o
 *  endereço manda a pessoa às definições do browser à procura de uma permissão
 *  que não existe. */
type Impedimento =
  /** `http://` que não é `localhost`. O browser esconde o `mediaDevices` por
   *  inteiro — não há pedido, não há caixa de permissão, não há nada. É o que
   *  acontece a abrir a app pelo IP da rede local, que é como se testa num
   *  telemóvel. */
  | "inseguro"
  /** O browser não tem a API, ou não há entrada de som nenhuma no sistema. */
  | "indisponivel"
  /** Houve pedido e a resposta foi não. */
  | "recusado";

export function Gravador({ aoGravar }: { aoGravar: (ficheiro: File, segundos: number) => void }) {
  const [aGravar, setAGravar] = useState(false);
  const [segundos, setSegundos] = useState(0);
  const [impedimento, setImpedimento] = useState<Impedimento | null>(null);

  const gravador = useRef<MediaRecorder | null>(null);
  const relogio = useRef<number | null>(null);
  const segundosRef = useRef(0);
  const barras = useRef<HTMLSpanElement>(null);
  const escuta = useRef<{ contexto: AudioContext; quadro: number } | null>(null);

  useEffect(() => () => pararEscuta(), []);

  function pararEscuta() {
    if (!escuta.current) return;
    cancelAnimationFrame(escuta.current.quadro);
    void escuta.current.contexto.close();
    escuta.current = null;
  }

  /** As barras mexem-se com o som que entra. O `transform` é escrito em cada
   *  barra e não numa variável do contentor: uma variável no pai obriga o
   *  browser a recalcular o estilo de todos os filhos a cada quadro. */
  function escutar(entrada: MediaStream) {
    const contexto = new AudioContext();
    const analisador = contexto.createAnalyser();
    analisador.fftSize = 64;
    contexto.createMediaStreamSource(entrada).connect(analisador);
    const leitura = new Uint8Array(analisador.frequencyBinCount);

    const desenhar = () => {
      analisador.getByteFrequencyData(leitura);
      const filhos = barras.current?.children;
      if (filhos) {
        for (let i = 0; i < filhos.length; i += 1) {
          const valor = leitura[Math.floor((i / filhos.length) * leitura.length)] / 255;
          /* Mínimo de 0,2: uma barra a zero desaparece, e uma fila com buracos
             lê-se como avaria e não como silêncio. */
          const altura = Math.max(0.2, Math.min(1, valor * 1.6));
          (filhos[i] as HTMLElement).style.transform = `scaleY(${altura})`;
        }
      }
      if (escuta.current) escuta.current.quadro = requestAnimationFrame(desenhar);
    };

    escuta.current = { contexto, quadro: requestAnimationFrame(desenhar) };
  }

  async function comecar() {
    /* A verificação vem antes do pedido, e é o que distingue "não há microfone
       aqui" de "disseram que não". Num `http://` de rede local o
       `navigator.mediaDevices` nem sequer existe. */
    if (!window.isSecureContext) { setImpedimento("inseguro"); return; }
    if (!navigator.mediaDevices?.getUserMedia) { setImpedimento("indisponivel"); return; }

    setImpedimento(null);
    let entrada: MediaStream;
    try {
      entrada = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      /* Recusado, ou sem microfone ligado. Não se insiste: pedir outra vez a
         uma pessoa que disse que não é a forma mais rápida de ela desligar o
         pedido para sempre nas definições do browser. */
      setImpedimento("recusado");
      return;
    }

    const partes: Blob[] = [];
    const mr = new MediaRecorder(entrada);
    gravador.current = mr;

    mr.ondataavailable = (e) => { if (e.data.size > 0) partes.push(e.data); };
    mr.onstop = () => {
      /* O microfone desliga-se aqui e não depois: é o que apaga o ponto
         vermelho do sistema no momento em que a gravação acaba. */
      for (const faixa of entrada.getTracks()) faixa.stop();
      if (relogio.current) { clearInterval(relogio.current); relogio.current = null; }
      pararEscuta();

      const bruto = new Blob(partes, { type: mr.mimeType });
      const extensao = mr.mimeType.includes("mp4") ? "m4a" : "webm";
      const ficheiro = new File([bruto], `mensagem-de-voz.${extensao}`, { type: mr.mimeType });
      aoGravar(ficheiro, Math.max(1, Math.round(segundosRef.current)));

      setAGravar(false);
      setSegundos(0);
      segundosRef.current = 0;
    };

    mr.start();
    setAGravar(true);
    escutar(entrada);
    relogio.current = window.setInterval(() => {
      segundosRef.current += 1;
      setSegundos(segundosRef.current);
    }, 1000);
  }

  function parar() {
    gravador.current?.stop();
    gravador.current = null;
  }

  /* O impedimento diz-se num pop-up, e não numa linha dentro da barra de
     escrever. Esteve lá: a barra tem três controlos e um campo, e o que sobrava
     para o texto era uma coluna de dez carácteres — lia-se uma palavra por
     linha. É também o que a app faz com tudo o resto que é preciso ler e
     decidir. */
  const aviso = impedimento && (
    <Folha
      aberta
      aoFechar={() => setImpedimento(null)}
      titulo={impedimento === "recusado"
        ? "O microfone está bloqueado"
        : "O microfone não está disponível aqui"}
      rodape={(
        <button
          type="button"
          className="o-btn o-btn--primary o-pressable"
          onClick={() => setImpedimento(null)}
        >
          Entendido
        </button>
      )}
    >
      {impedimento === "inseguro" ? (
        <div className="o-stack">
          <p className="o-body">
            O browser só dá o microfone a páginas em <strong>https</strong> ou em{" "}
            <strong>localhost</strong>. Esta está aberta num endereço da rede local
            em http, e aí o pedido nem chega a ser feito — não há permissão para
            dar nem para negar.
          </p>
          <p className="o-body">
            No computador, abra por <strong>localhost</strong>. No telemóvel, é
            preciso servir a app em https. Enquanto isso não existir, pode escrever
            ou juntar um ficheiro de voz já gravado.
          </p>
        </div>
      ) : impedimento === "indisponivel" ? (
        <p className="o-body">
          Este browser não dá acesso ao microfone, ou não há nenhum ligado.
        </p>
      ) : (
        <div className="o-stack">
          <p className="o-body">
            O acesso ao microfone foi negado para este site. A app não volta a
            pedir sozinha — insistir num pedido que já levou não é o caminho.
          </p>
          <p className="o-body">
            Para o mudar: carregue no cadeado ao lado do endereço, procure o
            microfone e ponha-o em <strong>Permitir</strong>. Depois volte a tocar
            no ícone.
          </p>
        </div>
      )}
    </Folha>
  );

  if (!aGravar) {
    return (
      <>
        <button
          type="button"
          className="o-btn o-btn--icon o-btn--ghost o-pressable"
          aria-label="Gravar uma mensagem de voz"
          onClick={comecar}
        >
          <Icone nome="mic" tamanho={20} />
        </button>
        {aviso}
      </>
    );
  }

  return (
    <span className="o-voice is-recording gravador">
      <button
        type="button"
        className="o-btn o-btn--icon conversa__gravar o-pressable"
        aria-label={`Parar a gravação, ${cronometro(segundos)}`}
        onClick={parar}
      >
        <Icone nome="stop" tamanho={20} />
      </button>
      <span ref={barras} className="o-levels" aria-hidden="true">
        {Array.from({ length: BARRAS }, (_, i) => <span key={i} className="o-levels__bar" />)}
      </span>
      <span className="o-voice__time gravador__tempo">{cronometro(segundos)}</span>
    </span>
  );
}

const cronometro = (s: number) =>
  `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
