import { Nota } from "./Nota";
import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { Folha } from "./Folha";
import { BotaoDePartilha } from "./BotaoDePartilha";
import { Icone } from "../lib/Icone";
import { data, duracao } from "../lib/formato";
import { ligacaoParaCa } from "../lib/partilhar";
import { lerEmbutido } from "../lib/embutir";
import { ondeE, type Local } from "../residente/ocorrencias";
import type { Instrucao } from "../dados/seed";
import { ligacaoParaAbrir, pedirOutraVez } from "../instrucoes/loja";
import { abrirEndereco } from "../contratacao/pdf/separador";

/** Quanto se espera pela ligação do PDF antes de dizer que não abriu: numa rede
 *  parada, o pedido não acaba sozinho. */
const ESPERA_DO_PDF = 15_000;

/** A ligação do PDF, ou `null` quando não chega a tempo. */
const aTempo = (pedido: Promise<string | "em falta" | null>) => Promise.race([
  pedido.catch(() => null),
  new Promise<null>((resolver) => { setTimeout(() => resolver(null), ESPERA_DO_PDF); }),
]);

/** Uma instrução por inteiro: o vídeo a tocar, o manual em PDF, ou o caminho
 *  para fora.
 *
 *  Abrem aqui três coisas: o vídeo que é nosso, o que está no YouTube ou no
 *  Vimeo, e o PDF, desde 21 de outubro de 2026, que daqui se abre num separador
 *  (o browser mostra-o melhor do que uma folha). O segundo continua a ser deles — o leitor é o deles, as legendas são
 *  as deles — e por isso o rodapé tem sempre o caminho para o ver lá, para
 *  quem prefira, para quem queira a lista do canal ou para quando a `iframe`
 *  não carrega.
 *
 *  A ligação não abre aqui. Uma página de terceiros não se mete dentro de um
 *  leitor nem dentro de uma folha, e fingir que é nossa era prometer que
 *  funciona como o resto da app. Essa vai-se ver onde vive, num separador
 *  novo, e o cartão da lista já o diz antes de se tocar.
 *
 *  O leitor é o do próprio browser, sem reprodução automática: quem abre isto
 *  está normalmente de pé à frente de uma máquina, e um vídeo a começar
 *  sozinho com som é a última coisa que se quer numa casa partilhada. */
export function FolhaDeInstrucao({ instrucao, locais, aoFechar }: {
  instrucao: Instrucao | null;
  locais: Local[];
  aoFechar: () => void;
}) {
  /* O que o ficheiro diz de si próprio quando o seed não o disse. Fica por
     instrução e não por folha: trocar de vídeo tem de esquecer a medida do
     anterior, senão o segundo abre com a caixa do primeiro. */
  const [medido, setMedido] = useState<{ id: string; proporcao: number } | null>(null);
  /* A ligação do vídeo que não abriu (caducou, o ficheiro saiu). Fica pela
     ligação: quando a loja traz outra, o leitor tenta essa. */
  const [falhou, setFalhou] = useState<string | null>(null);
  /* Quantas vezes o vídeo deu erro nesta abertura: à primeira pede-se outra
     ligação, uma vez só (um formato que este browser não toca daria erro sempre,
     e não se fica a pedir para sempre). */
  const [falhas, setFalhas] = useState(0);
  /* O PDF pede uma ligação nova no clique: o que aconteceu, pelo ficheiro que se
     pediu (a loja pode trazer outro, e então começa do princípio). Os pedidos
     numeram-se, e só o último muda o que a folha diz; fechar a folha esquece-os. */
  const [pdf, setPdf] = useState<{ caminho: string; estado: "a abrir" | "nao abriu" | "em falta" } | null>(null);
  const pedidoDoPdf = useRef(0);
  useEffect(() => {
    if (!instrucao) pedidoDoPdf.current += 1;
  }, [instrucao]);

  /* Fechar a folha esquece o vídeo que não abriu: abri-la outra vez tenta de novo. */
  if (!instrucao && (falhou !== null || falhas > 0 || pdf !== null)) {
    setFalhou(null);
    setFalhas(0);
    setPdf(null);
  }

  if (!instrucao) return <Folha aberta={false} aoFechar={aoFechar} titulo="">{null}</Folha>;

  const local = ondeE(instrucao.onde, locais);
  const f = instrucao.ficheiro;
  const ePdf = instrucao.tipo === "documento";
  const daqui = f && f.url && !f.naoAbriu ? f.url : null;
  /* Um ficheiro que a leitura já sabe que não está: a ligação veio vazia sem o
     lote ter falhado (apagado do contentor), ou um endereço que não é da app. */
  const emFalta = !!f && !f.naoAbriu && !f.url;
  const doPdf = pdf && f?.caminho === pdf.caminho ? pdf.estado : null;
  const embutido = lerEmbutido(instrucao.tipo === "embutido" ? instrucao.ligacao : undefined);

  /* A forma da caixa, por esta ordem: o que o seed guardou, o que o ficheiro
     disse ao carregar, e 16:9 enquanto não se sabe. A primeira é a que
     interessa — com ela a caixa nasce certa e não há salto quando o vídeo
     chega. */
  const proporcao = f?.largura && f?.altura
    ? f.largura / f.altura
    : instrucao.proporcao
      ?? (medido?.id === instrucao.id ? medido.proporcao : 16 / 9);

  /* Ao alto é tudo o que não é ao baixo, quadrado incluído: um quadrado também
     não quer a largura toda da folha. */
  const aoAlto = proporcao < 1;

  /* O PDF abre-se com uma ligação assinada agora, e não com a da última leitura,
     que numa página aberta há horas pode já ter caducado. O separador abre-se
     dentro do clique, para o browser não o bloquear, com a linha de espera, e só
     depois vai ao PDF (`abrirEndereco`). */
  async function abrirOPdf() {
    if (!f) return;
    if (!f.caminho) {
      if (daqui) window.open(daqui, "_blank", "noopener,noreferrer");
      return;
    }
    const caminho = f.caminho;
    const este = ++pedidoDoPdf.current;
    setPdf({ caminho, estado: "a abrir" });
    let porque: "nao abriu" | "em falta" = "nao abriu";
    try {
      await abrirEndereco(async () => {
        const endereco = await aTempo(ligacaoParaAbrir(caminho));
        if (endereco === "em falta") porque = "em falta";
        if (endereco === null || endereco === "em falta") throw new Error(porque);
        return endereco;
      }, f.nome, "instrucao");
      if (este === pedidoDoPdf.current) setPdf(null);
    } catch {
      if (este === pedidoDoPdf.current) setPdf({ caminho, estado: porque });
    }
  }

  return (
    <Folha
      aberta
      aoFechar={aoFechar}
      /* Ao alto, a folha encolhe à largura do vídeo mais as margens do costume.
         A proporção vai na folha e não no palco porque agora manda nas duas
         coisas — na largura do diálogo e na caixa do leitor — e as variáveis
         de CSS descem sozinhas até lá abaixo. */
      classe={aoAlto ? "folha--retrato" : undefined}
      estilo={{ "--proporcao": String(proporcao) } as CSSProperties}
      titulo={instrucao.titulo}
      subtitulo={`${local.nome} · ${ePdf ? "PDF" : instrucao.segundos ? duracao(Math.round(instrucao.segundos / 60) || 1) : "vídeo"}`}
      rodape={
        <>
          {/* Partilhar também aqui, e não só na lista: quem chega a esta folha
              costuma chegar depois de a procurar, e é a ver o vídeo que se
              lembra de quem mais precisava de o ver. Obrigar a fechar e a
              encontrar outra vez o cartão era pôr trabalho no meio. */}
          {/* O `BotaoDePartilha` e não um botão escrito à mão. Era à mão, e era o
              único: os outros seis sítios da app que partilham — documentos,
              início, instruções, rendas, recibo — usam todos o componente, que é
              fantasma e só ícone. Este era secundário com rótulo, e tinha a sua
              própria cópia da lógica de copiar e do "Ligação copiada". */}
          <span className="folha-instrucao__partilhar">
            <BotaoDePartilha
              titulo={instrucao.titulo}
              texto={instrucao.descricao}
              /* De um vídeo de fora manda-se o endereço de fora: abre a qualquer
                 pessoa, e quem recebe não precisa de conta nenhuma nesta app. */
              url={embutido?.paraAPagina ?? ligacaoParaCa(`/residente/instrucoes/${instrucao.id}`)}
              nota="Ligação da instrução copiada"
            />
          </span>
          {embutido && (
            <a
              className="o-btn o-btn--ghost o-pressable"
              href={embutido.paraAPagina}
              target="_blank"
              rel="noreferrer noopener"
            >
              Ver no {embutido.plataforma}
              <Icone nome="externalLink" tamanho={16} />
            </a>
          )}
          {ePdf && f && !emFalta && doPdf !== "em falta" ? (
            <>
              <button type="button" className="o-btn" onClick={aoFechar}>
                Fechar
              </button>
              <button
                type="button"
                className={`o-btn o-btn--primary${doPdf === "a abrir" ? " is-loading" : ""}`}
                disabled={doPdf === "a abrir"}
                onClick={() => void abrirOPdf()}
              >
                Abrir o PDF
                <Icone nome="externalLink" tamanho={16} />
              </button>
            </>
          ) : (
            <button type="button" className="o-btn o-btn--primary" onClick={aoFechar}>
              Fechar
            </button>
          )}
        </>
      }
    >
      <div className="o-stack">
        {embutido && (
          <div className="instrucao__palco" data-ao-alto={aoAlto ? "" : undefined}>
            {/* `allow` sem `autoplay`, como o nosso leitor: quem abre isto
                está muitas vezes de pé numa casa partilhada, e som a começar
                sozinho é a última coisa que se quer. O `referrerPolicy` manda a
                origem e não o caminho — o YouTube precisa de saber de que sítio
                vem para permitir o embutido, e não precisa de saber que
                instrução é. */}
            <iframe
              className="instrucao__embutido"
              src={embutido.paraEmbutir}
              title={instrucao.titulo}
              loading="lazy"
              referrerPolicy="strict-origin"
              allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowFullScreen
            />
          </div>
        )}

        {/* O que não abre diz-se, em vez de um leitor ou de um botão que não abrem,
            e só promete outra tentativa quando a há: sem ligação agora (o
            armazenamento não respondeu, e a loja tenta sozinha), um vídeo que deu
            erro (a loja pede outra ligação), ou um ficheiro que já não está. O
            PDF diz-se quando se tenta abrir, que é quando se pede a ligação. */}
        {f && instrucao.tipo === "video" && f.naoAbriu && (
          <Nota tom="aviso">O vídeo não abriu agora. A app tenta outra vez daqui a pouco.</Nota>
        )}
        {f && (instrucao.tipo === "video" || ePdf) && (emFalta || (ePdf && doPdf === "em falta")) && (
          <Nota tom="aviso">{ePdf ? "O PDF já não está disponível." : "O vídeo já não está disponível."}</Nota>
        )}
        {ePdf && doPdf === "nao abriu" && (
          <Nota tom="aviso">O PDF não abriu agora. Tente outra vez daqui a pouco.</Nota>
        )}
        {f && instrucao.tipo === "video" && daqui && falhou === daqui && (
          <Nota tom="aviso">
            {falhas === 1 && f.caminho
              ? "O vídeo não abriu. A app está a pedi-lo outra vez; se não aparecer, feche a instrução e abra-a outra vez."
              : "O vídeo não abriu neste aparelho. Feche a instrução e abra-a daqui a pouco, ou veja-a noutro aparelho."}
          </Nota>
        )}

        {f && instrucao.tipo === "video" && daqui && falhou !== daqui && (
          /* O palco é que vai de bordo a bordo, e não o vídeo — quando vai. Ao
             baixo sangra, porque a largura toda é exactamente o que ele quer.
             Ao alto não quer, e então volta às margens do costume e é a folha
             que encolhe até à largura dele. */
          <div className="instrucao__palco" data-ao-alto={aoAlto ? "" : undefined}>
            {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
            <video
              className="instrucao__video"
              src={daqui}
              controls
              preload="metadata"
              playsInline
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                if (f.largura && f.altura) return;
                if (!v.videoWidth || !v.videoHeight) return;
                setMedido({ id: instrucao.id, proporcao: v.videoWidth / v.videoHeight });
              }}
              onError={() => {
                setFalhou(daqui);
                setFalhas((n) => n + 1);
                if (falhas === 0 && f.caminho) pedirOutraVez(f.caminho);
              }}
            />
          </div>
        )}

        <p className="o-body-sm ficha__texto">{instrucao.descricao}</p>

        <Nota>
          Publicada por {instrucao.autor} a {data(instrucao.publicada)}.
        </Nota>
      </div>
    </Folha>
  );
}
