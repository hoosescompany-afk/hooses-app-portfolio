import { Nota } from "./Nota";
import { useState } from "react";
import type { ChangeEvent, DragEvent as EventoDeArrasto } from "react";
import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { Folha } from "./Folha";
import { Icone } from "../lib/Icone";
import { data, isoLocal, tamanhoDeFicheiro } from "../lib/formato";
import { TIPOS, URGENCIAS, alterar, jaMexida, registar, type Local } from "../residente/ocorrencias";
import type { Foto, Ocorrencia, TipoDeOcorrencia, Urgencia } from "../dados/seed";
import { ACEITA_IMAGENS, eImagem, tipoDoFicheiro } from "../lib/tiposDeFicheiro";

/** Levantar uma ocorrência, ou corrigir uma que já se levantou.
 *
 *  Num só ecrã e não em passos, ao contrário da reserva: ali cada resposta
 *  mudava as opções seguintes — as horas livres dependem da duração escolhida
 *  —, aqui os campos são independentes e mostrá-los de uma vez diz logo o que
 *  vai ser preciso escrever. O único que aparece e desaparece é a urgência,
 *  porque uma sugestão não tem pressa.
 *
 *  A urgência é obrigatória nos problemas e não traz valor por omissão: é o
 *  campo por onde a gestão ordena o trabalho, e um meio-termo escolhido pela
 *  app seria a resposta de quem não foi perguntado.
 *
 *  O mesmo formulário serve para escrever e para corrigir. São o mesmo
 *  conjunto de campos e as mesmas regras; dois ecrãs quase iguais seriam duas
 *  coisas a divergir com o tempo. */
const MAX_ASSUNTO = 70;
const MAX_DESCRICAO = 600;
const MAX_FOTOS = 3;
/** O máximo do contentor `ocorrencias` (10 485 760 bytes). */
const MAXIMO_DA_FOTOGRAFIA = 10 * 1024 * 1024;

export function FolhaDeOcorrencia({ aberta, aoFechar, casaId, autorId, locais, ocorrencia }: {
  aberta: boolean;
  aoFechar: () => void;
  casaId: string;
  autorId: string;
  locais: Local[];
  /** A que se está a corrigir. Ausente, escreve-se uma nova. */
  ocorrencia?: Ocorrencia | null;
}) {
  const aCorrigir = ocorrencia ?? null;
  const [tipo, setTipo] = useState<TipoDeOcorrencia>(aCorrigir?.tipo ?? "problema");
  const [onde, setOnde] = useState(aCorrigir?.onde ?? "");
  const [assunto, setAssunto] = useState(aCorrigir?.assunto ?? "");
  const [descricao, setDescricao] = useState(aCorrigir?.descricao ?? "");
  const [urgencia, setUrgencia] = useState<Urgencia | null>(aCorrigir?.urgencia ?? null);
  const [anonima, setAnonima] = useState(Boolean(aCorrigir?.anonima));
  const [fotos, setFotos] = useState<Foto[]>(aCorrigir?.fotos ?? []);
  const [aArrastar, setAArrastar] = useState(false);
  const [recusa, setRecusa] = useState<string | null>(null);

  /* As que já lá estavam não se revogam ao desistir, que continuam a ser da
     ocorrência; as que se juntaram agora, sim. */
  const originais = new Set((aCorrigir?.fotos ?? []).map((f) => f.url));

  const pronta = Boolean(
    onde && assunto.trim() && descricao.trim() && (tipo === "sugestao" || urgencia),
  );

  /* Ao desistir, as fotografias escolhidas nesta passagem deixam de ter dono:
     sem isto, cada pop-up aberto e fechado deixava atrás de si os ficheiros
     que se chegou a abrir. */
  function fechar() {
    for (const foto of fotos) {
      if (!originais.has(foto.url)) URL.revokeObjectURL(foto.url);
    }
    setAArrastar(false);
    setRecusa(null);
    aoFechar();
  }

  async function guardar() {
    if (!pronta) return;
    setRecusa(null);
    const comum = {
      tipo,
      onde,
      assunto: assunto.trim(),
      descricao: descricao.trim(),
      ...(tipo === "problema" && urgencia ? { urgencia } : {}),
      ...(fotos.length > 0 ? { fotos } : {}),
      ...(anonima ? { anonima: true } : {}),
    };

    /* `urgencia`, `fotos` e `anonima` reescrevem-se a partir do zero e não por
       cima: espalhar a ocorrência antiga deixava lá a urgência de um problema
       que entretanto passou a sugestão. As fotografias novas vão com o
       ficheiro, que a loja guarda antes da ocorrência. */
    const feito = aCorrigir
      ? await alterar({
        id: aCorrigir.id,
        casaId: aCorrigir.casaId,
        autorId: aCorrigir.autorId,
        criada: aCorrigir.criada,
        estado: aCorrigir.estado,
        ...(aCorrigir.resposta ? { resposta: aCorrigir.resposta } : {}),
        ...comum,
        editada: isoLocal(new Date()),
      }, aCorrigir)
      : await registar({ casaId, autorId, criada: isoLocal(new Date()), estado: "recebida", ...comum });
    if (!feito.ok) {
      setRecusa(feito.razao);
      return;
    }
    /* Guardadas, as fotografias passam a vir do armazenamento: as URLs de objeto
       das que se escolheram agora já não fazem falta. */
    for (const foto of fotos) {
      if (foto.ficheiro) URL.revokeObjectURL(foto.url);
    }
    setAArrastar(false);
    aoFechar();
  }

  /* Vem do campo de ficheiro e vem da largada, e é a mesma coisa nos dois
     casos. Só imagens: numa largada entra o que calhar, e um PDF escolhido
     por engano dava uma miniatura em branco sem dizer porquê. */
  function receber(ficheiros: FileList | null) {
    const todas = [...(ficheiros ?? [])].filter((f) => eImagem(tipoDoFicheiro(f)));
    /* Uma fotografia maior do que o contentor aceita não entra: dita aqui, com o
       nome, e não no fim, numa recusa que mandava tentar outra vez. */
    const grandes = todas.filter((f) => f.size > MAXIMO_DA_FOTOGRAFIA);
    setRecusa(grandes.length > 0
      ? `${grandes.length === 1 ? `A fotografia ${grandes[0].name} passa` : "Há fotografias que passam"} dos 10 MB, o máximo de uma fotografia.`
      : null);
    const imagens = todas.filter((f) => f.size <= MAXIMO_DA_FOTOGRAFIA).slice(0, MAX_FOTOS - fotos.length);
    if (imagens.length === 0) return;
    setFotos([
      ...fotos,
      ...imagens.map((f) => ({ url: URL.createObjectURL(f), nome: f.name, bytes: f.size, ficheiro: f })),
    ]);
  }

  function juntarFotos(evento: ChangeEvent<HTMLInputElement>) {
    receber(evento.target.files);
    /* Limpar o campo deixa voltar a escolher o mesmo ficheiro: sem isto o
       `change` não dispara segunda vez com o mesmo nome. */
    evento.target.value = "";
  }

  function largar(evento: EventoDeArrasto<HTMLLabelElement>) {
    evento.preventDefault();
    setAArrastar(false);
    receber(evento.dataTransfer.files);
  }

  /* O `dragleave` também dispara ao passar por cima do que está lá dentro.
     Sem esta conta, a zona apagava-se a meio de um arrasto que continuava. */
  function sair(evento: EventoDeArrasto<HTMLLabelElement>) {
    if (evento.currentTarget.contains(evento.relatedTarget as Node | null)) return;
    setAArrastar(false);
  }

  /** Tira a fotografia da lista. Só se revoga no fim, que até lá pode ser
   *  preciso voltar a mostrá-la se a correção for abandonada. */
  function tirarFoto(foto: Foto) {
    if (!originais.has(foto.url)) URL.revokeObjectURL(foto.url);
    setFotos(fotos.filter((f) => f.url !== foto.url));
  }

  return (
    <Folha
      aberta={aberta}
      aoFechar={fechar}
      titulo={aCorrigir ? "Corrigir a ocorrência" : "Levantar ocorrência"}
      subtitulo={aCorrigir ? `Enviada a ${data(aCorrigir.criada)}` : "Vai para a gestão da casa"}
      rodape={
        <>
          <button type="button" className="o-btn marcar__voltar" onClick={fechar}>
            Cancelar
          </button>
          <BotaoDeGuardar className="o-btn o-btn--primary" desligado={!pronta} aoCarregar={guardar}>
            {aCorrigir ? "Guardar" : "Enviar"}
          </BotaoDeGuardar>
        </>
      }
    >
      <div className="levantar o-stack">
        {recusa && <Nota tom="alerta">{recusa}</Nota>}
        {aCorrigir && jaMexida(aCorrigir) && (
          <Nota tom="aviso">
            {aCorrigir.resposta
              ? "A gestão já respondeu a esta. Se mudar o texto, a resposta que está lá em baixo passa a responder a outra coisa."
              : "A gestão já pegou nesta. O que estiver a ser tratado pode não ser o que ficar escrito."}
          </Nota>
        )}

        <div className="o-field">
          <span className="o-field__label" id="rot-tipo">O que quer levantar</span>
          <div className="levantar__tipos" role="radiogroup" aria-labelledby="rot-tipo">
            {TIPOS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="radio"
                aria-checked={t.id === tipo}
                className={"o-card o-card--interactive residente__alvo escolha"
                  + (t.id === tipo ? " is-escolhida" : "")}
                onClick={() => {
                  setTipo(t.id);
                  if (t.id === "sugestao") setUrgencia(null);
                }}
              >
                <span className="o-card__body residente__item">
                  <span className="residente__icone">
                    <Icone nome={t.icone} tamanho={24} />
                  </span>
                  <span className="residente__texto">
                    <span className="residente__nome">{t.nome}</span>
                    <span className="o-caption">{t.dica}</span>
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="o-field">
          <span className="o-field__label" id="rot-onde">
            Onde <span className="o-field__required" aria-hidden="true">*</span>
          </span>
          <div className="levantar__pilulas" role="radiogroup" aria-labelledby="rot-onde">
            {locais.map((l) => (
              <button
                key={l.id}
                type="button"
                role="radio"
                aria-checked={l.id === onde}
                className="o-segment__item marcar__duracao"
                onClick={() => setOnde(l.id)}
              >
                <Icone nome={l.icone} tamanho={16} />
                {l.nome}
              </button>
            ))}
          </div>
        </div>

        <div className="o-field">
          <label className="o-field__label" htmlFor="assunto">
            Assunto <span className="o-field__required" aria-hidden="true">*</span>
            <span className="o-field__count">{assunto.length}/{MAX_ASSUNTO}</span>
          </label>
          <input
            id="assunto"
            className="o-input"
            type="text"
            maxLength={MAX_ASSUNTO}
            placeholder="Numa linha, o que se passa"
            value={assunto}
            onChange={(e) => setAssunto(e.target.value)}
          />
        </div>

        <div className="o-field">
          <label className="o-field__label" htmlFor="descricao">
            Descrição <span className="o-field__required" aria-hidden="true">*</span>
            <span className="o-field__count">{descricao.length}/{MAX_DESCRICAO}</span>
          </label>
          <textarea
            id="descricao"
            className="o-textarea"
            maxLength={MAX_DESCRICAO}
            placeholder={tipo === "problema"
              ? "O que acontece, desde quando, e o que já tentou"
              : "O que sugere e o que resolveria"}
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
          />
        </div>

        {tipo === "problema" && (
          <div className="o-field">
            <span className="o-field__label" id="rot-urgencia">
              Urgência <span className="o-field__required" aria-hidden="true">*</span>
            </span>
            <div className="levantar__pilulas" role="radiogroup" aria-labelledby="rot-urgencia">
              {URGENCIAS.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  role="radio"
                  aria-checked={u.id === urgencia}
                  className="o-segment__item marcar__duracao"
                  onClick={() => setUrgencia(u.id)}
                >
                  {u.nome}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* A área de envio é a da biblioteca: zona de largada e lista de
            ficheiros por baixo. A miniatura entra no lugar do ícone de tipo,
            que é o `.o-file--imagem` — numa lista de fotografias o que
            identifica cada uma é o que se vê nela. */}
        <div className="o-field">
          <span className="o-field__label">
            Fotografias
            <span className="o-field__hint">até {MAX_FOTOS}, se ajudarem a perceber</span>
          </span>
          <div className="o-upload">
            {fotos.length < MAX_FOTOS && (
              <label
                className={`o-dropzone${aArrastar ? " is-dragover" : ""}`}
                onDragOver={(e) => { e.preventDefault(); setAArrastar(true); }}
                onDragLeave={sair}
                onDrop={largar}
              >
                <span className="o-dropzone__icon">
                  <Icone nome="uploadCloud" tamanho={24} />
                </span>
                <span className="o-dropzone__title">
                  Largue fotografias aqui ou toque para escolher
                </span>
                <span className="o-dropzone__hint">
                  {fotos.length === 0
                    ? `Imagens · até ${MAX_FOTOS}`
                    : `Imagens · faltam ${MAX_FOTOS - fotos.length}`}
                </span>
                <input
                  className="o-sr-only"
                  type="file"
                  accept={ACEITA_IMAGENS}
                  multiple
                  onChange={juntarFotos}
                />
              </label>
            )}
            {fotos.length > 0 && (
              <div className="o-filelist">
                {fotos.map((foto) => (
                  <div key={foto.url} className="o-file o-file--imagem">
                    <span className="o-file__icon">
                      <img src={foto.url} alt="" />
                    </span>
                    <span className="o-file__name o-truncate">{foto.nome}</span>
                    <span className="o-file__meta">
                      <span className="o-file__size">{tamanhoDeFicheiro(foto.bytes)}</span>
                    </span>
                    <button
                      type="button"
                      className="o-btn o-btn--icon o-btn--sm o-btn--ghost o-pressable o-file__action"
                      aria-label={`Remover ${foto.nome}`}
                      onClick={() => tirarFoto(foto)}
                    >
                      <Icone nome="trash" tamanho={16} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Sem nome é decisão de quem escreve, e por isso fica no fim, ao pé do
            botão que envia: é a última coisa que se pensa antes de mandar, não
            a primeira. */}
        <label className="o-choice levantar__anonima">
          <input
            type="checkbox"
            checked={anonima}
            onChange={(e) => setAnonima(e.target.checked)}
          />
          <span className="o-choice__box" />
          <span className="o-choice__text">
            <span>Enviar de forma anónima</span>
            <span className="o-choice__desc">
              A gestão vê a ocorrência, não vê quem a escreveu. Na sua lista continua a aparecer.
            </span>
          </span>
        </label>
      </div>
    </Folha>
  );
}
