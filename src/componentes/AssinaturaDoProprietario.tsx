import { useEffect, useId, useRef, useState } from "react";
import type { DragEvent as EventoDeArrasto } from "react";
import { createPortal } from "react-dom";
import { Folha } from "./Folha";
import { Nota } from "./Nota";
import { ErroDoCampo } from "./CampoDoFormulario";
import { Icone } from "../lib/Icone";
import {
  AUTORIZACAO_DA_ASSINATURA, guardarAssinatura, prepararAssinatura, retirarAssinatura, useAssinatura,
} from "../lib/assinaturas";
import type { AssinaturaPreparada } from "../lib/assinaturas";
import { dia } from "../gestao/quartos";
import type { Proprietario } from "../dados/seed";

/** A assinatura guardada de um proprietário, na secção Proprietários da ficha
 *  da casa (caderno da casa configurável, secção 3-A).
 *
 *  **É o valor de uma linha "Assinatura" do painel do proprietário**, ao lado
 *  do nome, do email e do telemóvel:
 *
 *      <Contactos pessoa={p} mais={[{ rotulo: "Assinatura", valor: <AssinaturaDoProprietario proprietario={p} /> }]} />
 *
 *  Sem assinatura, o valor é "Carregar assinatura", que abre o pop-up onde se
 *  escolhe a imagem, se vê como fica numa linha de assinatura — já sem o papel,
 *  recortada rente ao traço — e se guarda com a caixa do consentimento
 *  marcada. Com ela, o valor é a própria assinatura, pequena, o dia em que se
 *  autorizou e "Retirar assinatura", que pede confirmação.
 *
 *  A assinatura é da pessoa, e não da casa: a mesma aparece na ficha de cada
 *  casa de que ela é dona, e guardá-la ou retirá-la numa muda-a em todas. Vive
 *  no servidor (`lib/assinaturas.ts`), e só a gestão da organização lhe chega. */
export function AssinaturaDoProprietario({ proprietario }: { proprietario: Pick<Proprietario, "id" | "nome"> }) {
  const { carregada, assinatura, erro } = useAssinatura(proprietario.id);
  const [aCarregar, setACarregar] = useState(false);
  const [aRetirar, setARetirar] = useState(false);
  const [feito, setFeito] = useState("");

  return (
    <div className="assinatura">
      {!carregada ? null : assinatura ? (
        <>
          <img className="assinatura__miniatura" src={assinatura.url} alt={`Assinatura de ${proprietario.nome}`} />
          <span className="o-caption legenda-de-valor">Autorizada a {dia(assinatura.consentidaEm)}</span>
          <button type="button" className="o-btn o-btn--ghost o-btn--sm" onClick={() => setARetirar(true)}>
            <Icone nome="trash" tamanho={16} />
            Retirar assinatura
          </button>
        </>
      ) : (
        <>
          <button type="button" className="o-btn o-btn--secondary o-btn--sm" onClick={() => setACarregar(true)}>
            <Icone nome="upload" tamanho={16} />
            Carregar assinatura
          </button>
          {erro && <Nota tom="aviso">{erro}</Nota>}
        </>
      )}
      {/* Viva desde o princípio, para a mudança se ouvir: quem vê já vê a
          assinatura aparecer ou sair da linha. */}
      <span className="o-sr-only" role="status">{feito}</span>

      {/* Os pop-ups vão para o fim da página, e não ficam dentro da linha do
          painel: herdavam dela o alinhamento à direita e o tamanho do valor,
          que o `<dialog>` herda de quem o tem dentro, mesmo na camada de
          topo. */}
      {createPortal(
        <>
          <FolhaDaAssinatura
            aberta={aCarregar}
            aoFechar={() => setACarregar(false)}
            proprietario={proprietario}
            aoGuardar={() => {
              setACarregar(false);
              setFeito(`Assinatura de ${proprietario.nome} guardada. Vai nos contratos gerados a seguir.`);
            }}
          />
          <FolhaDeRetirar
            aberta={aRetirar}
            aoFechar={() => setARetirar(false)}
            proprietario={proprietario}
            aoRetirar={() => {
              setARetirar(false);
              setFeito(`Assinatura de ${proprietario.nome} retirada. Os contratos gerados a seguir têm a linha em branco.`);
            }}
          />
        </>,
        document.body,
      )}
    </div>
  );
}

/** A assinatura numa linha de assinatura, com o nome por baixo, como fica no
 *  contrato: no papel branco, com a linha e o nome na tinta da folha, que é a
 *  do PDF — em modo claro e em modo escuro, porque é o papel que se mostra. */
function NaLinha({ url, nome }: { url: string; nome: string }) {
  return (
    <div className="consumos__conta assinatura__papel">
      <div className="assinatura__linha">
        <img src={url} alt={`A assinatura de ${nome}, sem o papel`} />
      </div>
      <span className="assinatura__nome">{nome}</span>
    </div>
  );
}

/** "Carregar assinatura": escolher a imagem, ver como fica, autorizar e
 *  guardar.
 *
 *  A imagem limpa-se mal se escolhe (`prepararAssinatura`), e só a limpa se
 *  mostra e se guarda: a fotografia que se carregou não fica em lado nenhum.
 *  "Guardar assinatura" sem a caixa marcada não guarda — diz, por baixo da
 *  caixa, que falta a autorização; a loja recusa-o também. */
function FolhaDaAssinatura({ aberta, aoFechar, proprietario, aoGuardar }: {
  aberta: boolean;
  aoFechar: () => void;
  proprietario: Pick<Proprietario, "id" | "nome">;
  aoGuardar: () => void;
}) {
  const id = useId();
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [preparada, setPreparada] = useState<AssinaturaPreparada | null>(null);
  const [aPreparar, setAPreparar] = useState(false);
  const [aArrastar, setAArrastar] = useState(false);
  const [razao, setRazao] = useState<string | null>(null);
  const [autorizada, setAutorizada] = useState(false);
  const [tentou, setTentou] = useState(false);
  const [aGuardar, setAGuardar] = useState(false);
  /* A imagem que se está a limpar: uma escolhida a seguir, ou a folha
     fechada, deixam a de antes sem efeito quando ela acabar. */
  const pedido = useRef(0);

  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setPreparada(null);
      setAPreparar(false);
      setAArrastar(false);
      setRazao(null);
      setAutorizada(false);
      setTentou(false);
      setAGuardar(false);
    }
  }

  /* O endereço da pré-visualização segura a imagem em memória: liberta-se
     quando deixa de ser o de agora. */
  useEffect(() => () => {
    if (preparada) URL.revokeObjectURL(preparada.url);
  }, [preparada]);

  async function receber(lista: FileList | null) {
    const ficheiro = lista?.[0];
    if (!ficheiro) return;
    const este = ++pedido.current;
    setPreparada(null);
    setRazao(null);
    setAPreparar(true);
    /* Um desenho antes de começar: a limpeza ocupa o browser uma fracção de
       segundo, e o "A limpar o fundo…" tem de aparecer antes. Num separador
       escondido o browser não desenha, e o `requestAnimationFrame` só volta
       quando o separador volta: sem o prazo, a folha ficava presa no "A limpar
       o fundo…" (visto a 12 de outubro de 2026, com o separador atrás). */
    await new Promise((resolver) => {
      requestAnimationFrame(() => setTimeout(resolver, 0));
      setTimeout(resolver, 50);
    });
    /* Uma falha que não é recusa — o browser sem memória para a imagem — diz-se
       como as outras, em vez de deixar o pop-up preso em "A limpar o fundo…". */
    const r = await prepararAssinatura(ficheiro).catch(() => ({
      ok: false as const, razao: "Não foi possível preparar a assinatura. Experimente outra vez, ou outra imagem.",
    }));
    if (este !== pedido.current) {
      if (r.ok) URL.revokeObjectURL(r.assinatura.url);
      return;
    }
    setAPreparar(false);
    if (r.ok) setPreparada(r.assinatura);
    else setRazao(r.razao);
  }

  function largar(evento: EventoDeArrasto<HTMLLabelElement>) {
    evento.preventDefault();
    setAArrastar(false);
    void receber(evento.dataTransfer.files);
  }

  function fechar() {
    pedido.current += 1;
    aoFechar();
  }

  async function guardar() {
    if (!preparada || aGuardar) return;
    if (!autorizada) {
      setTentou(true);
      return;
    }
    setAGuardar(true);
    const r = await guardarAssinatura(proprietario.id, preparada, autorizada);
    setAGuardar(false);
    if (!r.ok) {
      setRazao(r.razao);
      return;
    }
    aoGuardar();
  }

  const idDaCaixa = `${id}-autorizacao`;
  const semAutorizacao = tentou && !autorizada;

  return (
    <Folha
      aberta={aberta}
      aoFechar={fechar}
      titulo="Carregar assinatura"
      subtitulo={proprietario.nome}
      rodape={
        <>
          <button type="button" className="o-btn marcar__voltar" onClick={fechar}>Cancelar</button>
          <button type="button" className="o-btn o-btn--primary" disabled={!preparada || aGuardar} onClick={guardar}>
            {aGuardar ? "A guardar…" : "Guardar assinatura"}
          </button>
        </>
      }
    >
      <div className="o-stack assinatura__folha">
        <p className="o-body">
          Uma fotografia ou digitalização da assinatura, em papel branco, em PNG ou JPG. A app tira o papel e
          recorta-a rente ao traço, e mostra aqui como fica antes de a guardar.
        </p>
        <div className="o-upload">
          <label
            className={`o-dropzone${aArrastar ? " is-dragover" : ""}`}
            onDragOver={(e) => { e.preventDefault(); setAArrastar(true); }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setAArrastar(false);
            }}
            onDrop={largar}
          >
            <span className="o-dropzone__icon">
              <Icone nome="uploadCloud" tamanho={24} />
            </span>
            <span className="o-dropzone__title">
              {preparada ? "Escolher outra imagem" : "Largue aqui a imagem da assinatura ou toque para a escolher"}
            </span>
            <span className="o-dropzone__hint">PNG ou JPG</span>
            <input
              className="o-sr-only"
              type="file"
              accept="image/png,image/jpeg"
              onChange={(e) => { void receber(e.target.files); e.target.value = ""; }}
            />
          </label>
        </div>
        {/* Viva desde o princípio, para se ouvir quando começa e quando
            acaba; vazia, não ocupa o vão da pilha. */}
        <p className="assinatura__estado" role="status">
          {aPreparar ? "A limpar o fundo…" : preparada ? "Pronta. Veja como fica, e autorize para a guardar." : ""}
        </p>
        {razao && <Nota tom="alerta">{razao}</Nota>}

        {preparada && (
          <>
            <section className="o-stack">
              <h3 className="o-overline">Como fica no contrato</h3>
              <NaLinha url={preparada.url} nome={proprietario.nome} />
              {preparada.aviso && <Nota tom="aviso">{preparada.aviso}</Nota>}
            </section>
            <div className="assinatura__autorizacao">
              <label className="o-choice">
                <input
                  type="checkbox"
                  id={idDaCaixa}
                  checked={autorizada}
                  aria-invalid={semAutorizacao ? true : undefined}
                  aria-describedby={semAutorizacao ? `${idDaCaixa}-erro` : undefined}
                  onChange={(e) => setAutorizada(e.target.checked)}
                />
                <span className="o-choice__box" />
                <span className="o-choice__text">
                  <span>{AUTORIZACAO_DA_ASSINATURA}</span>
                  <span className="o-choice__desc">
                    Fica registado o dia de hoje. Retirada mais tarde, os contratos gerados a seguir voltam a ter a
                    linha em branco.
                  </span>
                </span>
              </label>
              {semAutorizacao && (
                <ErroDoCampo id={`${idDaCaixa}-erro`}>Marque a autorização: sem ela, a assinatura não se guarda.</ErroDoCampo>
              )}
            </div>
          </>
        )}
        <Nota>
          Fica guardada no servidor, onde só a gestão desta organização lhe chega, e vai nos contratos que a app gerar
          a partir de agora; os já enviados ou assinados não mudam.
        </Nota>
      </div>
    </Folha>
  );
}

/** "Retirar assinatura": pergunta antes, e diz o que muda e o que não muda. */
function FolhaDeRetirar({ aberta, aoFechar, proprietario, aoRetirar }: {
  aberta: boolean;
  aoFechar: () => void;
  proprietario: Pick<Proprietario, "id" | "nome">;
  aoRetirar: () => void;
}) {
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [razao, setRazao] = useState<string | null>(null);
  const [aRetirar, setARetirar] = useState(false);

  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setRazao(null);
      setARetirar(false);
    }
  }

  async function retirar() {
    if (aRetirar) return;
    setARetirar(true);
    const r = await retirarAssinatura(proprietario.id);
    setARetirar(false);
    if (!r.ok) {
      setRazao(r.razao);
      return;
    }
    aoRetirar();
  }

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo={`Retirar a assinatura de ${proprietario.nome}?`}
      rodape={
        <>
          <button type="button" className="o-btn marcar__voltar" onClick={aoFechar}>Cancelar</button>
          <button type="button" className="o-btn o-btn--danger" disabled={aRetirar} onClick={retirar}>
            Retirar assinatura
          </button>
        </>
      }
    >
      <div className="o-stack">
        <p className="o-body">
          Sai do servidor. Os contratos gerados a seguir voltam a ter a linha do Senhorio em branco, e o
          proprietário assina-os quando os receber. Os que já saíram com ela não mudam.
        </p>
        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
    </Folha>
  );
}
