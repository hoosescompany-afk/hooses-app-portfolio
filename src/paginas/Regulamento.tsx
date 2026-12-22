import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useParams } from "react-router-dom";
import { Nota } from "../componentes/Nota";
import { moradaComLocalidade } from "../dados/seed";
import { Icone } from "../lib/Icone";
import { abrirPdf, descarregarPdf, pdfDoRegulamento } from "../contratacao/pdf";
import { useRegulamentoPelaChave } from "../contratacao/vistaDoRegulamento";
import type { VistaDoRegulamento } from "../contratacao/vistaDoRegulamento";

/** O regulamento de uma casa, em `/regulamento/:chave`.
 *
 *  Pedido pelo Bruno a 11 de outubro de 2026 (caderno
 *  `docs/cadernos/2026-10-07-regulamento-da-casa.md`): "quero poder ter sempre
 *  o regulamento bem presente num link para ser mais fácil de partilhar ou de
 *  referir onde está a quem o precise de ler". É essa ligação: um endereço fixo
 *  por casa, que os Documentos dos dois lados copiam e partilham.
 *
 *  **Fora da área autenticada**, como o formulário do convite: quem a abre é um
 *  futuro inquilino, quem faz a limpeza, um técnico, e nenhum deles tem conta.
 *  A chave é a única porta (`Casa.chaveDoRegulamento`), longa e ao acaso para
 *  que a ligação de uma casa não leve às outras; e a página não se deixa
 *  indexar, porque é de quem tem a ligação e não de quem procura. A casa e os
 *  espaços vêm da base, por uma função pública que só devolve o que o
 *  regulamento escreve (`useRegulamentoPelaChave`), e por isso abre igual em
 *  qualquer aparelho; o recheio-tipo e o tarifário ainda são os deste browser,
 *  até passarem ao servidor.
 *
 *  **O que abre é o PDF**, o mesmo que vai anexo aos contratos da casa, gerado
 *  aqui no browser, dentro de uma moldura que ocupa a página. É a moldura que
 *  deixa a barra de endereço com a ligação para partilhar: abrir o ficheiro
 *  direto punha lá um `blob:`, que não serve a mais ninguém e morre com o
 *  separador. Por cima, uma barra com a marca, de que casa é e "Descarregar
 *  PDF", que guarda o ficheiro com o nome certo — o leitor do browser, com um
 *  `blob:`, propunha um nome feito de letras ao acaso.
 *
 *  **Onde o browser não mostra PDFs dentro da página** — o Chrome do Android —,
 *  a moldura ficava vazia. Decide-se pela capacidade, e não pelo nome do
 *  aparelho (`oBrowserMostraPdfs`), e aí a página diz de que casa é e dá "Abrir
 *  o regulamento", que o entrega ao leitor do aparelho, e "Descarregar PDF". O
 *  ficheiro gera-se antes, nos dois casos: os botões respondem logo, e uma
 *  falha diz-se na página em vez de num separador que se fecha.
 *
 *  Carrega à parte (`lazy`, em `App.tsx`), como o convite: abre-se num
 *  telemóvel que não precisa do resto da app. O motor do PDF vai ainda mais à
 *  parte, e só se pede quando a chave é de uma casa. */
export function Regulamento() {
  const { chave } = useParams<{ chave: string }>();
  const vista = useRegulamentoPelaChave(chave);
  useSemIndexacao();
  useTituloDoSeparador(
    vista === undefined || vista === "erro" ? "Regulamento interno"
      : vista ? `Regulamento interno · ${vista.casa.nome}` : "Ligação não válida",
  );

  /* Enquanto a casa vem da base, fica a barra, sem conteúdo: é um instante. */
  if (vista === undefined) return <div className="regulamento"><Barra /></div>;
  if (vista === "erro") return <SemLigacao />;
  if (!vista) return <NaoValida />;
  /* Com a chave do endereço: outra ligação no mesmo separador é outro
     regulamento, e não pode herdar o ficheiro nem a falha do anterior. */
  return <ORegulamento key={vista.endereco} vista={vista} />;
}

/** A página não entra nos motores de busca: é de quem tem a ligação. Sem
 *  servidor não há cabeçalho que o diga, e por isso diz-se no próprio
 *  documento enquanto a página está aberta — os motores que a lêem correm o
 *  JavaScript. Sai ao sair da página, para não ficar nas outras da app. */
function useSemIndexacao() {
  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex";
    document.head.append(meta);
    return () => meta.remove();
  }, []);
}

/** O título do separador, que é o que se lê na lista de separadores e nos
 *  favoritos de quem guarda a ligação. */
function useTituloDoSeparador(titulo: string) {
  useEffect(() => {
    const antes = document.title;
    document.title = `${titulo} · Hooses`;
    return () => { document.title = antes; };
  }, [titulo]);
}

/** Se o browser mostra um PDF dentro da página. `pdfViewerEnabled` é a
 *  resposta que os browsers dão desde 2022, e é falsa no Chrome do Android. Um
 *  browser de antes dela não diz, e então conta como não mostrando: os botões
 *  servem em todo o lado, e uma moldura vazia não serve a ninguém. */
function oBrowserMostraPdfs(): boolean {
  return typeof navigator !== "undefined" && navigator.pdfViewerEnabled === true;
}

/** O que se diz quando o PDF não se gerou: a biblioteca ou a letra não
 *  carregaram — sem rede, uma construção nova a meio. Tentar outra vez resolve
 *  quase sempre. */
const AVISO_DO_PDF = "Não foi possível preparar o regulamento. Tente outra vez daqui a pouco; se voltar a falhar, "
  + "recarregue a página.";

/** O ficheiro, quando já está: o próprio, para os botões, e o endereço dele,
 *  para a moldura. Fica preso à tentativa que o pediu, para um "Tentar outra
 *  vez" não mostrar o resultado da anterior. */
type OFicheiro = { tentativa: number; ficheiro: Blob; endereco: string } | { tentativa: number; falhou: true };

/** O regulamento de uma casa que existe: gera o PDF e mostra-o. */
function ORegulamento({ vista }: { vista: VistaDoRegulamento }) {
  const [tentativa, setTentativa] = useState(0);
  const [lido, setLido] = useState<OFicheiro | null>(null);
  const [mostra] = useState(oBrowserMostraPdfs);
  const { fonte, nomeDoFicheiro } = vista;

  useEffect(() => {
    let presa = true;
    let endereco: string | null = null;
    pdfDoRegulamento(fonte).then(
      (ficheiro) => {
        if (!presa) return;
        endereco = URL.createObjectURL(ficheiro);
        setLido({ tentativa, ficheiro, endereco });
      },
      () => { if (presa) setLido({ tentativa, falhou: true }); },
    );
    /* O endereço do ficheiro vive enquanto a página o mostra: o leitor do
       browser volta a ele para guardar uma cópia ou imprimir. */
    return () => {
      presa = false;
      if (endereco) URL.revokeObjectURL(endereco);
    };
  }, [fonte, tentativa]);

  const estado = lido && lido.tentativa === tentativa ? lido : null;

  /* O ficheiro já está gerado: os dois chamam-se dentro do clique e não
     esperam por nada, e o `abrirPdf` abre o separador antes de o browser o
     poder bloquear. */
  const comOFicheiro = (ficheiro: Blob) => () => Promise.resolve(ficheiro);
  const descarregar = (ficheiro: Blob) => { void descarregarPdf(comOFicheiro(ficheiro), nomeDoFicheiro); };
  const abrir = (ficheiro: Blob) => { void abrirPdf(comOFicheiro(ficheiro), nomeDoFicheiro, "regulamento"); };

  if (estado && "ficheiro" in estado && mostra) {
    return (
      <div className="regulamento regulamento--com-pdf">
        <Barra vista={vista}>
          <button type="button" className="o-btn o-btn--secondary o-pressable" onClick={() => descarregar(estado.ficheiro)}>
            <Icone nome="download" tamanho={20} />
            Descarregar PDF
          </button>
        </Barra>
        <iframe className="regulamento__moldura" src={estado.endereco} title={nomeDoFicheiro} />
      </div>
    );
  }

  return (
    <div className="regulamento">
      <Barra vista={vista} />
      <main className="regulamento__conteudo">
        {/* Viva desde o princípio, para quem ouve o ecrã saber quando o
            ficheiro chega ou falha. Com o ficheiro pronto deixa de se ver, e
            sai da pilha — os botões, por baixo, são o que se vê —, mas continua
            a dizê-lo. */}
        <div role="status" className={estado && "ficheiro" in estado ? "o-sr-only" : "regulamento__estado"}>
          {!estado ? (
            <p className="regulamento__espera">A preparar o regulamento…</p>
          ) : "falhou" in estado ? (
            <Nota tom="aviso">{AVISO_DO_PDF}</Nota>
          ) : (
            "O regulamento está pronto."
          )}
        </div>

        {estado && "falhou" in estado && (
          <button
            type="button"
            className="o-btn o-btn--secondary o-pressable regulamento__accao"
            onClick={() => setTentativa((t) => t + 1)}
          >
            <Icone nome="refresh" tamanho={20} />
            Tentar outra vez
          </button>
        )}

        {estado && "ficheiro" in estado && (
          <section className="o-card" aria-label="O regulamento em PDF">
            <div className="o-card__body">
              <p className="o-body-sm">
                Este browser não mostra o PDF dentro da página. Abra-o no leitor de PDF do aparelho, ou
                guarde-o para o ler depois.
              </p>
              <div className="regulamento__accoes">
                <button
                  type="button"
                  className="o-btn o-btn--primary o-pressable"
                  onClick={() => abrir(estado.ficheiro)}
                >
                  <Icone nome="fileText" tamanho={20} />
                  Abrir o regulamento
                </button>
                <button
                  type="button"
                  className="o-btn o-btn--secondary o-pressable"
                  onClick={() => descarregar(estado.ficheiro)}
                >
                  <Icone nome="download" tamanho={20} />
                  Descarregar PDF
                </button>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

/** A barra de cima: a marca, que não leva a lado nenhum — quem aqui está não
 *  tem conta onde entrar —, e, quando a chave é de uma casa, de que casa é o
 *  regulamento, com a morada. As ações vêm de quem a usa. */
function Barra({ vista, children }: { vista?: VistaDoRegulamento; children?: ReactNode }) {
  return (
    <header className="regulamento__barra">
      <img className="regulamento__marca" src="/marca/logotipo-indigo.svg" alt="Hooses" />
      {vista && (
        <div className="regulamento__titulo">
          <p className="o-overline">Regulamento interno</p>
          <h1 className="regulamento__casa">{vista.casa.nome}</h1>
          <p className="regulamento__morada">{moradaComLocalidade(vista.casa)}</p>
        </div>
      )}
      {children}
    </header>
  );
}

/** Uma chave que não é de casa nenhuma: copiada a meio, com uma letra trocada,
 *  ou inventada. A página não diz que casas há, nem que alguma existe — diz só
 *  que a ligação não abre nada, e o que fazer. Nunca uma página em branco. */
/** Quando a base não respondeu: a ligação pode estar certa, e não se diz que não
 *  é válida. */
function SemLigacao() {
  return (
    <div className="regulamento">
      <Barra />
      <main className="regulamento__conteudo">
        <h1 className="titulo">Não foi possível abrir o regulamento agora</h1>
        <section className="o-card">
          <div className="o-card__body">
            <p className="o-body-sm">
              Verifique a ligação à internet e abra a ligação outra vez daqui a pouco.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}

function NaoValida() {
  return (
    <div className="regulamento">
      <Barra />
      <main className="regulamento__conteudo">
        <h1 className="titulo">Esta ligação não abre nenhum regulamento</h1>
        <section className="o-card">
          <div className="o-card__body">
            <p className="o-body-sm">
              Pode ter sido copiada só em parte. Peça a ligação outra vez a quem lha enviou.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
