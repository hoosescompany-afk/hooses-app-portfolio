import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Icone } from "../lib/Icone";
import { LeitorDeAudio } from "./LeitorDeAudio";
import { data, hora } from "../lib/formato";
import type { Anexo, Mensagem } from "../dados/seed";
import { ICONES_DOS_ANEXOS } from "./iconesDosAnexos";

/** A conversa vista por dentro: os balões, os anexos neles e a rolagem colada ao
 *  fundo. Nasceu no Grupo do residente e saiu de lá com a caixa de entrada da
 *  gestão (caderno `docs/cadernos/2026-10-15-caixa-de-entrada.md`), que mostra a
 *  mesma conversa do outro lado: as mesmas peças, para os dois lados a lerem da
 *  mesma maneira. */

/** As mensagens de uma conversa, com o nome só quando muda o autor, o dia só
 *  quando muda o dia, e a entrada animada só das que chegam com ela aberta.
 *
 *  `conversa` diz qual é: trocá-la volta a contar o que já cá estava e rola sem
 *  animação. `antes` vai antes da primeira mensagem (a nota de quem lê). */
export function ListaDaConversa({ conversa, mensagens, eMinha, quem, antes, nomeNasMinhas = false }: {
  conversa: string;
  mensagens: readonly Mensagem[];
  eMinha: (m: Mensagem) => boolean;
  quem: (m: Mensagem) => string;
  antes?: ReactNode;
  /** O nome também nas mensagens de quem lê. Na ficha da gestão, as dela levam a
   *  voz com que se escreveram, que pode ter mudado de uma para a outra; no Grupo
   *  do residente, as dele são dele e não precisam de nome. */
  nomeNasMinhas?: boolean;
}) {
  const painel = useRef<HTMLDivElement>(null);

  /* Os ids que já cá estavam quando esta conversa abriu. O que chegar depois é
     novo e entra a mexer; o histórico aparece feito.
     Decide-se no render e não num efeito: o balão tem de nascer já com a marca,
     senão o `@starting-style` perde a primeira pintura e não há entrada nenhuma
     para animar. E com estado, e não com uma referência: ler ou escrever uma
     referência durante o render é o que o compilador do React proibe, e isto é o
     padrão que a documentação dá para o caso — ajustar estado quando uma entrada
     muda. O React reinicia o render sem pintar pelo meio. */
  const [loteDe, setLoteDe] = useState<string | undefined>(undefined);
  const [jaCaEstavam, setJaCaEstavam] = useState<ReadonlySet<string>>(new Set());
  if (loteDe !== conversa) {
    setLoteDe(conversa);
    setJaCaEstavam(new Set(mensagens.map((m) => m.id)));
  }

  /* Rola até ao fim, e quem rola é o painel da conversa — a página não rola.
   *
   *  Instantâneo ao abrir e ao trocar de conversa: uma rolagem animada desde o
   *  topo é meio segundo a dizer que há coisas que já se perderam. Suave só
   *  quando chega uma mensagem à conversa que já se está a ver, que é o único
   *  caso em que o movimento diz alguma coisa.
   *
   *  **E volta a colar quando um anexo cresce.** Um vídeo e uma fotografia só
   *  ocupam altura quando chegam, e chegam depois disto: sem o observador, uma
   *  conversa que acaba num vídeo fica sempre duzentos píxeis acima do fim.
   *  Ouvir o `load` não chega — um `<video>` não o dispara, dispara
   *  `loadedmetadata` — e o observador de tamanho apanha os dois, mais o texto
   *  que reparte ao mudar a largura da janela.
   *
   *  Só cola se já estava colado. Quem subiu para reler uma coisa não quer ser
   *  atirado para baixo porque uma imagem lá em cima acabou de carregar. */
  const conversaAnterior = useRef<string | undefined>(undefined);
  useEffect(() => {
    const el = painel.current;
    if (!el) return;

    const trocou = conversaAnterior.current !== conversa;
    conversaAnterior.current = conversa;

    const irAoFundo = (suave: boolean) =>
      el.scrollTo({ top: el.scrollHeight, behavior: suave ? "smooth" : "auto" });
    irAoFundo(!trocou);

    /* Quarenta píxeis de tolerância: uma rolagem suave a meio caminho e meio
       píxel de arredondamento não podem contar como "saiu do fim". */
    let colado = true;
    const aoRolar = () => {
      colado = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
    };
    el.addEventListener("scroll", aoRolar, { passive: true });

    const observador = new ResizeObserver(() => { if (colado) irAoFundo(false); });
    /* Os filhos, para os anexos que crescem — e o próprio painel, para quando é
       ele que encolhe: o teclado do telemóvel a subir tira-lhe metade da altura,
       e sem isto a última mensagem ficava escondida por baixo da caixa. */
    observador.observe(el);
    for (const filho of el.children) observador.observe(filho);

    /* E os eventos dos próprios anexos, em captura porque nenhum deles borbulha.
       É cinto e suspensórios de propósito: o observador de tamanho é o mecanismo
       certo, mas não corre quando o separador não está a pintar, e uma conversa
       aberta em segundo plano tem de estar no fim quando se volta a ela. */
    const aoChegar = () => { if (colado) irAoFundo(false); };
    for (const evento of ["load", "loadedmetadata"]) {
      el.addEventListener(evento, aoChegar, true);
    }

    return () => {
      el.removeEventListener("scroll", aoRolar);
      for (const evento of ["load", "loadedmetadata"]) {
        el.removeEventListener(evento, aoChegar, true);
      }
      observador.disconnect();
    };
  }, [mensagens.length, conversa]);

  return (
    <div className="conversa" ref={painel}>
      {antes}
      {mensagens.map((m, i) => (
        <Balao
          key={m.id}
          mensagem={m}
          eu={eMinha(m)}
          quem={quem(m)}
          /* O nome só aparece quando muda de pessoa, ou de voz da gestão: numa
             sequência do mesmo autor, repeti-lo em cada balão é ruído. */
          mostraNome={(i === 0 || mensagens[i - 1].autorId !== m.autorId || quem(mensagens[i - 1]) !== quem(m))
            && (nomeNasMinhas || !eMinha(m))}
          /* E o dia só aparece quando muda de dia. */
          dia={i === 0 || mensagens[i - 1].enviada.slice(0, 10) !== m.enviada.slice(0, 10)
            ? m.enviada : null}
          nova={!jaCaEstavam.has(m.id)}
        />
      ))}
    </div>
  );
}

function Balao({ mensagem, eu, quem, mostraNome, dia, nova }: {
  mensagem: Mensagem;
  eu: boolean;
  quem: string;
  mostraNome: boolean;
  dia: string | null;
  /** Chegou depois de a conversa estar aberta. Só estas entram a mexer. */
  nova: boolean;
}) {
  return (
    <>
      {dia && <p className="conversa__dia o-overline">{data(dia)}</p>}
      <div
        className="conversa__linha"
        data-eu={eu ? "" : undefined}
        data-nova={nova ? "" : undefined}
      >
        <div className="conversa__balao">
          {mostraNome && <p className="conversa__quem">{quem}</p>}
          {mensagem.anexos?.map((a, i) => <AnexoNoBalao key={a.caminho ?? `${i}-${a.url}`} anexo={a} />)}
          {mensagem.texto && <p className="conversa__texto">{mensagem.texto}</p>}
          <span className="conversa__hora">{hora(mensagem.enviada)}</span>
        </div>
      </div>
    </>
  );
}

/** Cada tipo mostra-se como o que é. Um documento não se pré-visualiza — abre-se
 *  ou descarrega-se — e um áudio não tem imagem nenhuma para mostrar. */
function AnexoNoBalao({ anexo }: { anexo: Anexo }) {
  /* Sem endereço: o ficheiro foi apagado por quem o mandou (a base só deixa ler
     o que a mensagem guardou), ou o pedido das ligações falhou agora e a leitura
     seguinte tenta outra vez (`naoAbriu`). Uma ligação vazia abria esta mesma
     página. */
  if (!anexo.url) {
    return (
      <div className="conversa__anexo conversa__documento conversa__indisponivel">
        <Icone nome={ICONES_DOS_ANEXOS[anexo.tipo]} tamanho={20} />
        <span className="conversa__indisponivel-texto">
          <span className="conversa__documento-nome" title={anexo.nome}>{anexo.nome}</span>
          <span className="o-caption">{anexo.naoAbriu ? "Não abriu agora. A app tenta outra vez daqui a pouco." : "Já não está disponível"}</span>
        </span>
      </div>
    );
  }

  if (anexo.tipo === "imagem") {
    return (
      <a className="conversa__anexo conversa__imagem" href={anexo.url} target="_blank" rel="noreferrer">
        <img src={anexo.url} alt={anexo.nome} loading="lazy" />
      </a>
    );
  }

  if (anexo.tipo === "video") {
    // eslint-disable-next-line jsx-a11y/media-has-caption
    return (
      <video
        className="conversa__anexo conversa__video"
        src={anexo.url}
        controls
        preload="metadata"
        playsInline
      />
    );
  }

  /* O áudio é o único que **não** vai de bordo a bordo: é um controlo, com a sua
     pílula e os seus cantos, e encostado à borda do balão parecia mal cortado. */
  if (anexo.tipo === "audio") {
    return <LeitorDeAudio url={anexo.url} nome={anexo.nome} />;
  }

  return (
    <a className="conversa__anexo conversa__documento" href={anexo.url} target="_blank" rel="noreferrer">
      <Icone nome="fileText" tamanho={20} />
      <span className="conversa__documento-nome">{anexo.nome}</span>
      {anexo.bytes && <span className="o-caption">{Math.round(anexo.bytes / 1024)} KB</span>}
      <Icone nome="download" tamanho={16} />
    </a>
  );
}
