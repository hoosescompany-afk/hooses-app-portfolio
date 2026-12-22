import { useMemo, useState } from "react";
import type { DragEvent as EventoDeArrasto, ReactNode } from "react";
import { Folha } from "./Folha";
import { Nota } from "./Nota";
import {
  comoSeEscreveu, depoisDeGuardar, nomeCompleto, ondeNoFicheiro, veredictoDaVerificacao,
} from "./escritaDosModelos";
import { Icone } from "../lib/Icone";
import { contagem } from "../lib/formato";
import type { DefinicaoDoLugar, LugarDoModelo } from "../modelos/lugares";
import { definicaoDoLugar } from "../modelos/lugares";
import { guardarModeloProprio } from "../modelos/loja";
import { verificarModelo } from "../modelos/verificar";
import type { VerificacaoDoModelo } from "../modelos/verificar";
import { marcasDoLugar } from "../modelos/marcas";
import { FORMATACAO_DO_WORD, lerFicheiroDoModelo } from "../modelos/word";
import type { FicheiroDoModelo } from "../modelos/word";

/** Os ficheiros que o campo oferece: o Word e o Markdown, como `lerFicheiroDoModelo`
 *  os lê. Pelas extensões e pelos tipos, que nem todos os sistemas dão os dois. */
const ACEITA = ".docx,.md,.markdown,.txt,application/vnd.openxmlformats-officedocument.wordprocessingml.document,"
  + "text/markdown,text/plain";

/** Onde vai a leitura do ficheiro escolhido. */
type Leitura =
  | { estado: "vazio" }
  | { estado: "aLer"; ficheiro: File }
  | { estado: "recusado"; ficheiro: File; razao: string }
  | { estado: "lido"; ficheiro: File; lido: FicheiroDoModelo; verificacao: VerificacaoDoModelo };

const VAZIO: Leitura = { estado: "vazio" };

/** As marcas que o texto de cima dá como exemplo: as que qualquer pessoa
 *  reconhece num contrato e num regulamento. Num contrato com uma empresa, o
 *  nome dela, que é quem arrenda: o nome de um titular pessoa lá não existe. */
const MARCAS_DE_EXEMPLO = {
  contrato: ["{{NOME_INQUILINO_1}}", "{{VALOR_RENDA}}"],
  contratoComEmpresa: ["{{NOME_EMPRESA}}", "{{VALOR_RENDA}}"],
  regulamento: ["{{FICHA_DA_CASA}}", "{{NOME_COMERCIAL}}"],
} as const;

const marcasDeExemplo = (def: DefinicaoDoLugar): readonly string[] =>
  MARCAS_DE_EXEMPLO[def.documento === "regulamento" ? "regulamento" : def.empresa ? "contratoComEmpresa" : "contrato"];

/** "Carregar modelo próprio": o pop-up que põe o modelo da organização num
 *  lugar (caderno `docs/cadernos/2026-10-11-modelos-e-importar-contrato.md`,
 *  secções 1 e 2).
 *
 *  **Pela ordem do caderno**: o ficheiro (`.docx` ou `.md`), a conversão
 *  (`lerFicheiroDoModelo`, que no Word carrega o `mammoth` à parte, só agora),
 *  o resultado da verificação (`verificarModelo`) — o erro que impede, as
 *  marcas que a app não conhece e as essenciais que faltam, que só avisam, e o
 *  que o Word perdeu —, e só então "Guardar". O botão fica apagado enquanto
 *  não houver um ficheiro que se possa guardar, e quem o carrega com avisos
 *  guarda na mesma: o texto é da organização.
 *
 *  **Guarda pela loja dos modelos** (`guardarModeloProprio`), e só por ela: a
 *  recusa dela aparece aqui, numa nota de alerta, sem fechar. Guardado, chama
 *  `aoGuardar` com a frase do que se fez, e quem a abriu fecha-a e mostra a
 *  frase — como as folhas da ficha da casa.
 *
 *  **Abre sempre vazia**, e arruma-se ao abrir e não ao fechar, para sair com o
 *  que mostrava em vez de se esvaziar a meio da animação. Uma leitura que acabe
 *  depois de se fechar, de se tirar o ficheiro ou de se escolher outro, não
 *  conta. */
export function FolhaDoModeloProprio({ aberta, aoFechar, lugar, aoGuardar }: {
  aberta: boolean;
  aoFechar: () => void;
  lugar: LugarDoModelo;
  /** Depois de guardar, com a frase do que se fez. A folha não se fecha
   *  sozinha. */
  aoGuardar: (frase: string) => void;
}) {
  const def = definicaoDoLugar(lugar);
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [leitura, setLeitura] = useState<Leitura>(VAZIO);
  const [aArrastar, setAArrastar] = useState(false);
  const [aGuardar, setAGuardar] = useState(false);
  const [razao, setRazao] = useState<string | null>(null);

  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setLeitura(VAZIO);
      setAArrastar(false);
      setAGuardar(false);
      setRazao(null);
    }
  }

  /* Duas marcas do lugar, para o texto de cima dizer como são: as que mais se
     reconhecem, se o lugar as tiver, e senão as duas primeiras da lista — nunca
     uma que este lugar não tenha. */
  const exemplos = useMemo(() => {
    const todas = marcasDoLugar(lugar).flatMap((g) => g.marcas).filter((m) => !m.bloco).map((m) => m.marca);
    const deste = marcasDeExemplo(def);
    const preferidas = deste.filter((m) => todas.includes(m));
    return preferidas.length === deste.length ? preferidas : todas.slice(0, 2);
  }, [lugar, def]);

  function receber(lista: FileList | readonly File[] | null) {
    const ficheiro = lista?.[0];
    if (!ficheiro) return;
    setLeitura({ estado: "aLer", ficheiro });
    setRazao(null);
    /* A leitura só conta se a folha ainda estiver à espera deste ficheiro:
       fechada e aberta outra vez, com outro escolhido entretanto, ou com este
       tirado, o resultado já não é de ninguém. */
    const deste = (proxima: Leitura) => (atual: Leitura) =>
      (atual.estado === "aLer" && atual.ficheiro === ficheiro ? proxima : atual);
    lerFicheiroDoModelo(ficheiro)
      .then((lido) => {
        setLeitura(deste({ estado: "lido", ficheiro, lido, verificacao: verificarModelo(lugar, lido.texto) }));
      })
      .catch((erro: unknown) => {
        setLeitura(deste({
          estado: "recusado",
          ficheiro,
          razao: erro instanceof Error && erro.message ? erro.message : "Não foi possível ler este ficheiro.",
        }));
      });
  }

  function largar(evento: EventoDeArrasto<HTMLLabelElement>) {
    evento.preventDefault();
    setAArrastar(false);
    receber(evento.dataTransfer.files);
  }

  function tirar() {
    setLeitura(VAZIO);
    setRazao(null);
  }

  async function guardar() {
    if (leitura.estado !== "lido" || !leitura.verificacao.podeGuardar || aGuardar) return;
    const { lido } = leitura;
    setAGuardar(true);
    setRazao(null);
    const r = await guardarModeloProprio({ lugar, ficheiro: lido.ficheiro, formato: lido.formato, texto: lido.texto });
    setAGuardar(false);
    if (!r.ok) {
      setRazao(r.razao);
      return;
    }
    aoGuardar(`${nomeCompleto(def)}: está em uso o modelo próprio ${r.modelo.ficheiro}.`);
  }

  const podeGuardar = leitura.estado === "lido" && leitura.verificacao.podeGuardar && !aGuardar;

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Carregar modelo próprio"
      subtitulo={nomeCompleto(def)}
      rodape={(
        <>
          <button type="button" className="o-btn marcar__voltar" onClick={aoFechar}>Cancelar</button>
          <button
            type="button"
            className="o-btn o-btn--primary"
            disabled={!podeGuardar}
            onClick={() => { void guardar(); }}
          >
            {aGuardar ? "A guardar…" : "Guardar"}
          </button>
        </>
      )}
    >
      <div className="modelo-proprio">
        <p className="o-body">
          {paraQue(def)}, em Word (.docx) ou em Markdown (.md). Os dados escrevem-se com as marcas da app
          {exemplos.length > 0 && <> — {exemplos.join(", ")} —</>}, que estão na lista das marcas desta secção.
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
              {leitura.estado === "vazio"
                ? "Largue aqui o modelo ou toque para o escolher"
                : "Escolher outro ficheiro"}
            </span>
            <span className="o-dropzone__hint">Word (.docx) ou Markdown (.md)</span>
            <input
              className="o-sr-only"
              type="file"
              accept={ACEITA}
              onChange={(e) => { receber(e.target.files); e.target.value = ""; }}
            />
          </label>
          {leitura.estado !== "vazio" && (
            <div className="o-filelist">
              <div className="o-file modelo-proprio__ficheiro">
                <span className="o-file__icon">
                  <Icone nome="fileText" tamanho={20} />
                </span>
                <span className="o-file__name o-truncate">{leitura.ficheiro.name}</span>
                <button
                  type="button"
                  className="o-btn o-btn--icon o-btn--sm o-btn--ghost o-pressable o-file__action"
                  aria-label={`Tirar ${leitura.ficheiro.name}`}
                  onClick={tirar}
                >
                  <Icone nome="trash" tamanho={16} />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Vivo desde o princípio, para quem ouve o ecrã ouvir o resultado
            quando a leitura acaba. */}
        <div className="modelo-proprio__resultado" aria-live="polite">
          {leitura.estado === "aLer" && <p className="o-body">A ler o ficheiro…</p>}
          {leitura.estado === "recusado" && <Nota tom="alerta">{leitura.razao}</Nota>}
          {leitura.estado === "lido" && (
            <Resultado def={def} lido={leitura.lido} verificacao={leitura.verificacao} />
          )}
        </div>

        {leitura.estado === "lido" && leitura.verificacao.podeGuardar && <Nota>{depoisDeGuardar(def)}</Nota>}
        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
    </Folha>
  );
}

/** "O contrato da organização para um quarto com dois arrendatários", "O
 *  contrato da organização para uma casa inteira arrendada a uma empresa", "O
 *  regulamento interno da organização para as casas arrendadas inteiras". */
function paraQue(def: DefinicaoDoLugar): string {
  if (def.documento === "regulamento") {
    return `O regulamento interno da organização para as casas ${def.unidade === "quarto" ? "arrendadas por quartos" : "arrendadas inteiras"}`;
  }
  const oQue = def.unidade === "quarto" ? "um quarto" : "uma casa inteira";
  if (def.empresa) return `O contrato da organização para ${oQue} ${def.unidade === "quarto" ? "arrendado" : "arrendada"} a uma empresa`;
  return `O contrato da organização para ${oQue} com ${def.titulares === 2 ? "dois arrendatários" : "um arrendatário"}`;
}

const ICONE_DO_TOM = { danger: "alertCircle", warning: "alertTriangle", success: "checkCircle" } as const;

/** O resultado da verificação: o veredicto por cima — se se guarda, e com quê
 *  —, e por baixo os pormenores, cada grupo com o seu título e cada coisa onde
 *  está no ficheiro. O que o Word perdeu vem no fim, com a frase da formatação,
 *  que se diz sempre que o ficheiro é um Word. */
function Resultado({ def, lido, verificacao: v }: {
  def: DefinicaoDoLugar;
  lido: FicheiroDoModelo;
  verificacao: VerificacaoDoModelo;
}) {
  const veredicto = veredictoDaVerificacao(def, v);
  const onde = (o: { linha: number; trecho: string }) => ondeNoFicheiro(lido.formato, o);
  return (
    <div className="modelo-proprio__pormenores">
      <div className={`o-alert o-alert--${veredicto.tom} modelo-proprio__veredicto`}>
        <Icone nome={ICONE_DO_TOM[veredicto.tom]} tamanho={20} className="o-alert__icon" />
        <div className="o-alert__body">
          <p className="o-alert__title">{veredicto.titulo}</p>
          <p className="o-alert__text">{veredicto.texto}</p>
        </div>
      </div>

      {v.erros.length > 0 && (
        <Grupo titulo={contagem(v.erros.length, "bloco que não se lê", "blocos que não se lêem")} tom="erros">
          {v.erros.map((e) => (
            <li key={`${e.linha}-${e.frase}`}>
              {e.frase}
              <span className="modelo-proprio__onde">{onde(e)}</span>
            </li>
          ))}
        </Grupo>
      )}

      {v.desconhecidas.length > 0 && (
        <Grupo
          titulo={contagem(v.desconhecidas.length, "marca que a app não conhece", "marcas que a app não conhece")}
          tom="avisos"
        >
          {v.desconhecidas.map((m, i) => (
            <li key={`${m.linha}-${m.nome}-${i}`}>
              <strong className="modelo-proprio__marca">{comoSeEscreveu(m)}</strong> {m.porque}
              <span className="modelo-proprio__onde">{onde(m)}</span>
            </li>
          ))}
        </Grupo>
      )}

      {v.essenciaisEmFalta.length > 0 && (
        <Grupo
          titulo={contagem(v.essenciaisEmFalta.length, "dado essencial que não escreve", "dados essenciais que não escreve")}
          tom="avisos"
        >
          {v.essenciaisEmFalta.map((e) => <li key={e.diz}>{e.frase}</li>)}
        </Grupo>
      )}

      {lido.formato === "docx" && (
        <section className="modelo-proprio__grupo">
          <h3 className="o-overline">O que não passou do Word</h3>
          {lido.perdas.length > 0
            ? <ul className="modelo-proprio__lista">{lido.perdas.map((p) => <li key={p}>{p}</li>)}</ul>
            : (
              <p className="modelo-proprio__texto">
                Passou tudo o que a app sabe escrever: os títulos, os parágrafos, o negrito, o itálico, as listas, as
                ligações e as tabelas.
              </p>
            )}
          <Nota>{FORMATACAO_DO_WORD}</Nota>
        </section>
      )}
    </div>
  );
}

/** Um grupo de pormenores: o título com a contagem, e a lista, com o marcador
 *  na cor do que é — vermelho no que impede, âmbar no que avisa — e o título a
 *  dizê-lo por palavras. */
function Grupo({ titulo, tom, children }: { titulo: string; tom: "erros" | "avisos"; children: ReactNode }) {
  return (
    <section className="modelo-proprio__grupo">
      <h3 className="o-overline">{titulo}</h3>
      <ul className={`modelo-proprio__lista modelo-proprio__lista--${tom}`}>{children}</ul>
    </section>
  );
}
