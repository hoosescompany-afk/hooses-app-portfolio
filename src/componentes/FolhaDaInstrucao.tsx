import { useEffect, useRef, useState } from "react";
import type { DragEvent as EventoDeArrasto } from "react";
import { Folha } from "./Folha";
import { Nota } from "./Nota";
import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { CampoDoFormulario, ErroDoCampo } from "./CampoDoFormulario";
import { Pilulas } from "./PecasDosCampos";
import { Icone } from "../lib/Icone";
import { tamanhoDeFicheiro } from "../lib/formato";
import type { Instrucao } from "../dados/seed";
import { apagarInstrucao, gravarInstrucao, novoIdDaInstrucao } from "../instrucoes/loja";
import {
  ACEITA_PDF, ACEITA_VIDEOS, MAXIMO_DA_DESCRICAO, MAXIMO_DA_FONTE, MAXIMO_DA_LIGACAO, MAXIMO_DO_TITULO,
  TIPOS_DA_INSTRUCAO, duracaoEForma, errosDaInstrucao, escritoDaInstrucao, fraseDaInstrucaoApagada,
  fraseDaInstrucaoGuardada, fraseDepoisDeFechada, sitioDaLigacao, temErros,
} from "../gestao/instrucoes";
import type { CampoDaInstrucao, EscritoDaInstrucao, FicheiroEscolhido, LocalDaInstrucao } from "../gestao/instrucoes";

/** A folha de uma instrução: publicá-la numa casa, ou mudá-la e apagá-la (caderno
 *  `2026-10-21-a-vida-da-casa.md`, decisões 17 a 19). Abre-se da secção Instruções
 *  da ficha da casa (`InstrucoesDaCasa`).
 *
 *  **O que leva**, em pílulas: um vídeo carregado (MP4 ou WebM, até 50 MB), um
 *  vídeo do YouTube ou do Vimeo (a ligação, a duração opcional e se foi filmado ao
 *  alto), uma ligação (com o nome do sítio, que sem ele é o do endereço) ou o
 *  manual em PDF (até 20 MB). Depois o título, onde se usa e a descrição. O dia
 *  da publicação e quem assina põe-nos a base.
 *
 *  **O vídeo mede-se ao escolher**: a duração e a forma, que o browser lê do
 *  ficheiro (`loadedmetadata`), para o residente saber quanto tempo leva e o
 *  leitor nascer com a forma certa. Enquanto mede, "Publicar" espera. O ficheiro
 *  sobe só ao guardar, para a pasta da instrução, e a base confere-o.
 *
 *  Os erros junto aos campos são os da base, palavra por palavra
 *  (`errosDaInstrucao`), e aparecem ao tentar guardar; a recusa da base, se ainda
 *  assim vier, diz-se no fim. Nenhuma folha se fecha sozinha: diz o que fez, e
 *  quem a abriu fecha-a e mostra a frase. Cada abertura fixa o id de uma
 *  instrução nova e a versão da que se muda: uma mudança feita noutro separador
 *  entretanto recusa-se, em vez de se escrever por cima. */
export function FolhaDaInstrucao({ aberta, aoFechar, casaId, casa, locais, instrucao, aoFeito, aoAcabarDepois }: {
  aberta: boolean;
  aoFechar: () => void;
  casaId: string;
  /** O nome da casa, para o subtítulo. */
  casa: string;
  /** Os sítios onde se pode usar, pela ordem da casa (`locaisDaInstrucao`). */
  locais: readonly LocalDaInstrucao[];
  /** A instrução a mudar, ou `null` para uma nova. */
  instrucao: Instrucao | null;
  aoFeito: (frase: string) => void;
  /** O que diz uma gravação que acabou depois de a folha se fechar (um vídeo
   *  grande a subir): a frase do que se fez, ou a recusa, com a casa da
   *  instrução. Não fecha nada. */
  aoAcabarDepois: (frase: string, casaId: string) => void;
}) {
  const painel = useRef<HTMLDivElement>(null);
  const aRazao = useRef<HTMLDivElement>(null);
  const oApagar = useRef<HTMLButtonElement>(null);
  const oDesistir = useRef<HTMLButtonElement>(null);
  const pediuAConfirmacao = useRef(false);
  /* Cada abertura tem o seu número: o resultado de uma gravação, ou de uma
     medição, que acaba depois de a folha se fechar não cai na seguinte. */
  const abertura = useRef(0);

  const [abertaAntes, setAbertaAntes] = useState(false);
  const [escrito, setEscrito] = useState<EscritoDaInstrucao>(() => escritoDaInstrucao(instrucao));
  const [tentou, setTentou] = useState(false);
  const [razao, setRazao] = useState<string | null>(null);
  const [aConfirmar, setAConfirmar] = useState(false);
  /* O ficheiro que se está a medir: só esse prende o "Publicar". */
  const [aMedir, setAMedir] = useState<File | null>(null);
  const [aArrastar, setAArrastar] = useState(false);
  /* O erro do ficheiro diz-se ao escolhê-lo; os dos outros campos só ao tentar
     guardar. */
  const [ficheiroVisto, setFicheiroVisto] = useState(false);
  /* Numa instrução nova, o "Filmado ao alto" acompanha o endereço (um Short) até
     se mexer na caixa. */
  const [aoAltoMexido, setAoAltoMexido] = useState(false);
  /* Conta as aberturas, para o botão que grava começar solto numa abertura nova:
     uma gravação da anterior pode ainda ir a caminho. Dentro da mesma abertura, o
     "Guardar" e o "Apagar instrução" da confirmação são o mesmo botão (a mesma
     chave, no mesmo lugar do rodapé), e o "a guardar" passa de um para o outro:
     com uma gravação a caminho, não se apaga nem se grava outra vez. */
  const [aberturas, setAberturas] = useState(0);
  /* O que vai a caminho nesta abertura: com uma gravação, não se pede para
     apagar; com um apagar, não se sai da confirmação (o botão partilhado diria a
     acção que não é). */
  const [aCaminho, setACaminho] = useState<"guardar" | "apagar" | null>(null);
  const [id, setId] = useState(() => instrucao?.id ?? novoIdDaInstrucao());
  const [versao, setVersao] = useState(() => instrucao?.versao ?? 0);

  /* Cada abertura começa da instrução como está agora. Arruma-se ao abrir, e não
     ao fechar, para a folha sair com o que mostrava. */
  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setEscrito(escritoDaInstrucao(instrucao));
      setId(instrucao?.id ?? novoIdDaInstrucao());
      setVersao(instrucao?.versao ?? 0);
      setTentou(false);
      setRazao(null);
      setAConfirmar(false);
      setAMedir(null);
      setAArrastar(false);
      setFicheiroVisto(false);
      setAoAltoMexido(false);
      setACaminho(null);
      setAberturas((n) => n + 1);
    }
  }

  useEffect(() => {
    abertura.current += 1;
  }, [aberta]);

  useEffect(() => {
    if (!razao) return;
    const suave = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    aRazao.current?.scrollIntoView({ block: "nearest", behavior: suave ? "smooth" : "auto" });
  }, [razao]);

  /* O rodapé troca de botões ao pedir a confirmação: o foco passa ao "Cancelar"
     dela, e volta ao "Apagar" quando se desiste. */
  useEffect(() => {
    if (!pediuAConfirmacao.current) return;
    pediuAConfirmacao.current = false;
    (aConfirmar ? oDesistir : oApagar).current?.focus();
  }, [aConfirmar]);

  function confirmarApagar(sim: boolean) {
    pediuAConfirmacao.current = true;
    setAConfirmar(sim);
  }

  const erros = errosDaInstrucao(escrito, locais);
  const erroDe = (campo: CampoDaInstrucao) =>
    (tentou || (campo === "ficheiro" && ficheiroVisto) ? erros[campo] ?? null : null);
  /* A medição só prende o botão quando é do ficheiro que está escolhido. */
  const medindo = aMedir !== null && escrito.ficheiro !== null && "novo" in escrito.ficheiro
    && escrito.ficheiro.novo === aMedir;

  function mudar(parte: Partial<EscritoDaInstrucao>) {
    setEscrito((e) => ({ ...e, ...parte }));
    setRazao(null);
  }

  /* Trocar de tipo larga o ficheiro escolhido para o outro tipo (um vídeo não é
     um PDF); o que a instrução já tinha volta quando se volta ao tipo dela. */
  function escolherTipo(tipo: Instrucao["tipo"]) {
    const original = escritoDaInstrucao(instrucao);
    setAMedir(null);
    setFicheiroVisto(false);
    mudar({
      tipo,
      ficheiro: tipo === original.tipo ? original.ficheiro : null,
      ...(tipo === "embutido" && !instrucao && !aoAltoMexido ? { aoAlto: /\/shorts\//i.test(escrito.ligacao) } : {}),
    });
  }

  function receberFicheiro(lista: FileList | null) {
    const ficheiro = lista?.[0];
    if (!ficheiro || (escrito.tipo !== "video" && escrito.tipo !== "documento")) return;
    mudar({ ficheiro: { novo: ficheiro } });
    /* Um ficheiro que não serve diz-se logo, e não só ao guardar. */
    setFicheiroVisto(true);
    if (escrito.tipo !== "video") return;
    const esta = abertura.current;
    setAMedir(ficheiro);
    void medirVideo(ficheiro).then((medidas) => {
      if (esta !== abertura.current) return;
      setAMedir((m) => (m === ficheiro ? null : m));
      setEscrito((e) => (e.ficheiro && "novo" in e.ficheiro && e.ficheiro.novo === ficheiro
        ? { ...e, ficheiro: { novo: ficheiro, ...medidas } }
        : e));
    });
  }

  function largarFicheiro(evento: EventoDeArrasto<HTMLLabelElement>) {
    evento.preventDefault();
    setAArrastar(false);
    receberFicheiro(evento.dataTransfer.files);
  }

  async function guardar() {
    if (temErros(erros)) {
      setTentou(true);
      requestAnimationFrame(() => painel.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    const esta = abertura.current;
    const ligacao = escrito.ligacao.trim();
    setACaminho("guardar");
    const r = await gravarInstrucao({
      id,
      casaId,
      versao,
      titulo: escrito.titulo.trim(),
      descricao: escrito.descricao.trim(),
      onde: escrito.onde,
      tipo: escrito.tipo,
      ...(escrito.tipo === "ligacao" || escrito.tipo === "embutido" ? { ligacao } : {}),
      ...(escrito.tipo === "ligacao" && escrito.fonte.trim() ? { fonte: escrito.fonte.trim() } : {}),
      ...duracaoEForma(escrito, instrucao),
      ...((escrito.tipo === "video" || escrito.tipo === "documento") && escrito.ficheiro ? { ficheiro: escrito.ficheiro } : {}),
      ...(instrucao?.ficheiro?.caminho ? { caminhoAntes: instrucao.ficheiro.caminho } : {}),
    });
    if (esta === abertura.current) setACaminho(null);
    /* A folha fechou-se entretanto (um vídeo grande a subir): o que aconteceu
       diz-se na secção, sem fechar a folha que estiver aberta agora. */
    if (esta !== abertura.current) {
      aoAcabarDepois(r.ok
        ? fraseDaInstrucaoGuardada(instrucao, escrito)
        : fraseDepoisDeFechada(escrito.titulo.trim(), false, r), casaId);
      return;
    }
    if (!r.ok) {
      setRazao(r.razao);
      return;
    }
    aoFeito(fraseDaInstrucaoGuardada(instrucao, escrito));
  }

  async function apagar() {
    if (!instrucao) return;
    const esta = abertura.current;
    setACaminho("apagar");
    const r = await apagarInstrucao(instrucao.id, versao, instrucao.ficheiro?.caminho);
    if (esta === abertura.current) setACaminho(null);
    if (esta !== abertura.current) {
      aoAcabarDepois(r.ok ? fraseDaInstrucaoApagada(instrucao) : fraseDepoisDeFechada(instrucao.titulo, true, r), casaId);
      return;
    }
    setAConfirmar(false);
    if (!r.ok) {
      setRazao(r.razao);
      return;
    }
    aoFeito(fraseDaInstrucaoApagada(instrucao));
  }

  const rodape = aConfirmar && instrucao ? (
    <>
      <span className="editar-casa__confirmacao">
        <Nota tom="alerta" comoSpan>
          {instrucao.ficheiro?.caminho
            ? "A instrução deixa de aparecer a quem mora na casa, e o ficheiro dela apaga-se."
            : "A instrução deixa de aparecer a quem mora na casa."}
        </Nota>
      </span>
      <button
        ref={oDesistir}
        type="button"
        className="o-btn"
        disabled={aCaminho === "apagar"}
        onClick={() => confirmarApagar(false)}
      >
        Cancelar
      </button>
      <BotaoDeGuardar key={`accao-${aberturas}`} className="o-btn o-btn--danger" aoCarregar={apagar}>
        <Icone nome="trash" tamanho={20} />
        Apagar instrução
      </BotaoDeGuardar>
    </>
  ) : (
    <>
      {instrucao && (
        <button
          ref={oApagar}
          type="button"
          className="o-btn o-btn--danger-quiet ficha__eliminar"
          disabled={aCaminho === "guardar"}
          onClick={() => confirmarApagar(true)}
        >
          <Icone nome="trash" tamanho={20} />
          Apagar
        </button>
      )}
      <button type="button" className="o-btn marcar__voltar" onClick={aoFechar}>Cancelar</button>
      <BotaoDeGuardar key={`accao-${aberturas}`} className="o-btn o-btn--primary" aoCarregar={guardar} desligado={medindo}>
        {instrucao ? "Guardar" : "Publicar"}
      </BotaoDeGuardar>
    </>
  );

  const comFicheiro = escrito.tipo === "video" || escrito.tipo === "documento" ? escrito.tipo : null;
  const sitio = sitioDaLigacao(escrito.ligacao);

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo={instrucao ? instrucao.titulo : "Nova instrução"}
      subtitulo={casa}
      rodape={rodape}
    >
      <div ref={painel} className="editar-casa__ecra">
        <Pilulas
          rotulo="O que leva"
          opcoes={TIPOS_DA_INSTRUCAO}
          escolhidas={[escrito.tipo]}
          aoAlternar={escolherTipo}
        />

        {comFicheiro && (
          <CampoDoFicheiro
            id={`instrucao-${id}-ficheiro`}
            tipo={comFicheiro}
            ficheiro={escrito.ficheiro}
            erro={erroDe("ficheiro")}
            aMedir={medindo}
            aArrastar={aArrastar}
            aoArrastar={setAArrastar}
            aoReceber={receberFicheiro}
            aoLargar={largarFicheiro}
            aoTirar={() => {
              setAMedir(null);
              setFicheiroVisto(false);
              mudar({ ficheiro: null });
            }}
          />
        )}

        {(escrito.tipo === "ligacao" || escrito.tipo === "embutido") && (
          <CampoDoFormulario
            id="instrucao-ligacao"
            rotulo={escrito.tipo === "embutido" ? "Ligação do vídeo" : "Ligação"}
            erro={erroDe("ligacao")}
            dica={escrito.tipo === "embutido"
              ? "Cole o endereço como o copiou do YouTube ou do Vimeo. O vídeo vê-se dentro da app."
              : "A página abre num separador novo, fora da app."}
          >
            {(ligacao) => (
              <input
                {...ligacao}
                className="o-input"
                type="url"
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
                maxLength={MAXIMO_DA_LIGACAO}
                placeholder="https://"
                value={escrito.ligacao}
                onChange={(e) => {
                  const ligacaoNova = e.target.value;
                  /* Um Short ao alto propõe-se pelo endereço, nos dois sentidos, até
                     se mexer na caixa. */
                  mudar({
                    ligacao: ligacaoNova,
                    ...(escrito.tipo === "embutido" && !instrucao && !aoAltoMexido
                      ? { aoAlto: /\/shorts\//i.test(ligacaoNova) }
                      : {}),
                  });
                }}
              />
            )}
          </CampoDoFormulario>
        )}

        {escrito.tipo === "ligacao" && (
          <CampoDoFormulario
            id="instrucao-fonte"
            rotulo="Nome do sítio"
            opcional
            erro={erroDe("fonte")}
            dica="Vai à vista antes de se abrir, para quem lê saber para onde vai."
          >
            {(ligacao) => (
              <input
                {...ligacao}
                className="o-input"
                type="text"
                maxLength={MAXIMO_DA_FONTE}
                placeholder={sitio || "Câmara Municipal do Barreiro"}
                value={escrito.fonte}
                onChange={(e) => mudar({ fonte: e.target.value })}
              />
            )}
          </CampoDoFormulario>
        )}

        {escrito.tipo === "embutido" && (
          <>
            <CampoDoFormulario
              id="instrucao-minutos"
              rotulo="Duração, em minutos"
              opcional
              erro={erroDe("minutos")}
              dica="Diz-se na lista, antes de se abrir. Sem ela, a lista diz só que é um vídeo."
            >
              {(ligacao) => (
                <input
                  {...ligacao}
                  className="o-input"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={escrito.minutos}
                  onChange={(e) => mudar({ minutos: e.target.value })}
                />
              )}
            </CampoDoFormulario>
            <label className="o-choice">
              <input
                type="checkbox"
                checked={escrito.aoAlto}
                onChange={(e) => {
                  setAoAltoMexido(true);
                  mudar({ aoAlto: e.target.checked });
                }}
              />
              <span className="o-choice__box" />
              <span className="o-choice__text">
                <span>Filmado ao alto</span>
                <span className="o-choice__desc">Um Short do YouTube, ou um vídeo gravado com o telemóvel de pé.</span>
              </span>
            </label>
          </>
        )}

        <CampoDoFormulario id="instrucao-titulo" rotulo="Título" erro={erroDe("titulo")}>
          {(ligacao) => (
            <input
              {...ligacao}
              className="o-input"
              type="text"
              maxLength={MAXIMO_DO_TITULO}
              placeholder="Pôr a máquina de lavar a trabalhar"
              value={escrito.titulo}
              onChange={(e) => mudar({ titulo: e.target.value })}
            />
          )}
        </CampoDoFormulario>

        <CampoDoFormulario
          id="instrucao-onde"
          rotulo="Onde se usa"
          erro={erroDe("onde")}
          dica="Os residentes encontram as instruções arrumadas por sítio."
        >
          {(ligacao) => (
            <select
              {...ligacao}
              className="o-select"
              value={escrito.onde}
              onChange={(e) => mudar({ onde: e.target.value })}
            >
              {!locais.some((l) => l.id === escrito.onde) && <option value={escrito.onde}>Escolha onde se usa</option>}
              {locais.map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}
            </select>
          )}
        </CampoDoFormulario>

        <CampoDoFormulario
          id="instrucao-descricao"
          rotulo="Descrição"
          opcional
          erro={erroDe("descricao")}
          dica="O que muda nesta casa: onde está a chave, qual é o botão, a que horas."
        >
          {(ligacao) => (
            <textarea
              {...ligacao}
              className="o-textarea"
              rows={4}
              maxLength={MAXIMO_DA_DESCRICAO}
              value={escrito.descricao}
              onChange={(e) => mudar({ descricao: e.target.value })}
            />
          )}
        </CampoDoFormulario>

        <Nota>
          {instrucao
            ? "Quem mora na casa vê logo a versão nova."
            : "Aparece nas Instruções de quem mora na casa, em nome de quem fala pela gestão nas Definições."}
        </Nota>

        <div ref={aRazao}>{razao && <Nota tom="alerta">{razao}</Nota>}</div>
      </div>
    </Folha>
  );
}

/** O ficheiro de um vídeo ou de um PDF: a zona de largar do "Marcar como
 *  assinado", e o ficheiro escolhido, ou o que a instrução já tinha, com a ligação
 *  para o abrir. */
function CampoDoFicheiro({ id, tipo, ficheiro, erro, aMedir, aArrastar, aoArrastar, aoReceber, aoLargar, aoTirar }: {
  id: string;
  tipo: "video" | "documento";
  ficheiro: FicheiroEscolhido | null;
  erro: string | null;
  aMedir: boolean;
  aArrastar: boolean;
  aoArrastar: (sim: boolean) => void;
  aoReceber: (lista: FileList | null) => void;
  aoLargar: (evento: EventoDeArrasto<HTMLLabelElement>) => void;
  aoTirar: () => void;
}) {
  const idDoErro = `${id}-erro`;
  const nome = ficheiro ? ("novo" in ficheiro ? ficheiro.novo.name || "Ficheiro escolhido" : ficheiro.mantido.nome) : null;
  const bytes = ficheiro ? ("novo" in ficheiro ? ficheiro.novo.size : ficheiro.mantido.bytes) : undefined;
  const segundos = ficheiro && "novo" in ficheiro ? ficheiro.segundos : undefined;
  const abrir = ficheiro && "mantido" in ficheiro && ficheiro.mantido.url ? ficheiro.mantido.url : null;
  const legenda = [
    bytes !== undefined ? tamanhoDeFicheiro(bytes) : null,
    aMedir ? "a medir o vídeo…" : segundos ? `${Math.max(1, Math.round(segundos / 60))} min` : null,
  ].filter(Boolean).join(" · ");
  /* Quem ouve recebe com o campo os formatos, o limite e a dica do .mov, e o erro
     primeiro, que é o que importa. */
  const descrito = [erro ? idDoErro : null, `${id}-formatos`, tipo === "video" ? `${id}-dica` : null]
    .filter(Boolean).join(" ");
  return (
    <div className="o-field">
      <span className="o-field__label" id={`${id}-rotulo`}>{tipo === "video" ? "Vídeo" : "PDF"}</span>
      <div className="o-upload assinado">
        <label
          className={`o-dropzone${aArrastar ? " is-dragover" : ""}`}
          onDragOver={(e) => { e.preventDefault(); aoArrastar(true); }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) aoArrastar(false);
          }}
          onDrop={aoLargar}
        >
          <span className="o-dropzone__icon">
            <Icone nome="uploadCloud" tamanho={24} />
          </span>
          <span className="o-dropzone__title">
            {ficheiro
              ? (tipo === "video" ? "Escolher outro vídeo" : "Escolher outro PDF")
              : (tipo === "video" ? "Largue aqui o vídeo ou toque para o escolher" : "Largue aqui o PDF ou toque para o escolher")}
          </span>
          <span className="o-dropzone__hint" id={`${id}-formatos`}>
            {tipo === "video" ? "MP4 ou WebM, até 50 MB" : "PDF, até 20 MB"}
          </span>
          <input
            className="o-sr-only"
            type="file"
            accept={tipo === "video" ? ACEITA_VIDEOS : ACEITA_PDF}
            aria-labelledby={`${id}-rotulo`}
            aria-invalid={erro ? true : undefined}
            aria-describedby={descrito}
            onChange={(e) => { aoReceber(e.target.files); e.target.value = ""; }}
          />
        </label>
        {ficheiro && nome && (
          <div className="o-filelist">
            <div className="o-file assinado__ficheiro">
              <span className="o-file__icon">
                <Icone nome={tipo === "video" ? "play" : "fileText"} tamanho={20} />
              </span>
              <span className="o-file__name o-truncate">
                {abrir ? (
                  <a href={abrir} target="_blank" rel="noreferrer noopener">{nome}</a>
                ) : nome}
              </span>
              {legenda && <span className="o-file__meta">{legenda}</span>}
              <button
                type="button"
                className="o-btn o-btn--icon o-btn--sm o-btn--ghost o-pressable o-file__action"
                aria-label={`Tirar ${nome}`}
                onClick={aoTirar}
              >
                <Icone nome="trash" tamanho={16} />
              </button>
            </div>
          </div>
        )}
      </div>
      {/* O ficheiro escolhido, e a medição, dizem-se a quem ouve quando mudam. */}
      <span className="o-sr-only" aria-live="polite">{ficheiro && nome ? [nome, legenda].filter(Boolean).join(", ") : ""}</span>
      {erro && <ErroDoCampo id={idDoErro}>{erro}</ErroDoCampo>}
      {tipo === "video" && (
        <span className="o-field__hint" id={`${id}-dica`}>
          Um vídeo .mov do iPhone não toca em vários browsers: converta-o em MP4, ou ponha-o no YouTube ou no Vimeo e
          escolha "YouTube ou Vimeo".
        </span>
      )}
    </div>
  );
}

/** A duração e as medidas de um vídeo, como o browser as lê do ficheiro. Um WebM
 *  gravado no browser chega muitas vezes com `Infinity` na duração, porque o
 *  contentor não a tem escrita; lê-se então depois de saltar para o fim, como no
 *  leitor de áudio (`LeitorDeAudio`). Um vídeo que o browser não lê, ou que não
 *  responde em dez segundos, fica sem medidas: são opcionais. */
function medirVideo(ficheiro: File): Promise<{ largura?: number; altura?: number; segundos?: number }> {
  return new Promise((resolver) => {
    const url = URL.createObjectURL(ficheiro);
    const video = document.createElement("video");
    let medidas: { largura?: number; altura?: number } = {};
    let feito = false;
    const acabar = (duracao?: number) => {
      if (feito) return;
      feito = true;
      clearTimeout(limite);
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
      resolver({
        ...medidas,
        ...(duracao !== undefined && Number.isFinite(duracao) && duracao >= 1
          ? { segundos: Math.min(86400, Math.round(duracao)) }
          : {}),
      });
    };
    const limite = setTimeout(() => acabar(), 10_000);
    video.preload = "metadata";
    video.muted = true;
    video.onloadedmetadata = () => {
      if (video.videoWidth && video.videoHeight) medidas = { largura: video.videoWidth, altura: video.videoHeight };
      if (Number.isFinite(video.duration)) {
        acabar(video.duration);
        return;
      }
      video.ondurationchange = () => {
        if (Number.isFinite(video.duration)) acabar(video.duration);
      };
      video.currentTime = 1e7;
    };
    video.onerror = () => acabar();
    video.src = url;
  });
}
