import { useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Folha } from "./Folha";
import { Nota } from "./Nota";
import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { CampoDoFormulario } from "./CampoDoFormulario";
import { ComSufixo } from "./PecasDosCampos";
import { EscolhaDaCasa } from "./EscolhaDaCasa";
import { Seletor } from "./Seletor";
import { Icone } from "../lib/Icone";
import { data, euros } from "../lib/formato";
import type { Casa } from "../dados/seed";
import type { VistaDaGestao } from "../gestao/dados";
import {
  CANAIS, ESCRITO_VAZIO, MOTIVOS_DE_DESISTIR, MOTIVOS_DE_NAO_SEGUIR, NOMES_DA_DURACAO, NOMES_DA_OCUPACAO,
  NOMES_DA_PROCURA, NOMES_DOS_CANAIS, emailValido, escritoDoInteressado, novoIdDoInteressado, novoIdDoMovimento,
  problemasDoInteressado,
} from "../interessados/modelo";
import type {
  Canal, Duracao, Interessado, InteressadoEscrito, MotivoDeDesistir, MotivoDeNaoSeguir, Ocupacao, Procura,
  ProblemasDoInteressado,
} from "../interessados/modelo";
import {
  apagarInteressado, gravarInteressado, marcarVisita, mudarEstado, registarMovimento, resultadoDaVisita,
} from "../interessados/loja";
import type { Feito } from "../interessados/loja";
import {
  MEIOS_DO_CONTACTO, canaisDoInteressado, comASaida, emailDoInteressado, mensagemDaVisita, quandoDaVisita,
  whatsappDoInteressado,
} from "../gestao/interessados";
import type { Mensagem, Sugestao } from "../gestao/interessados";
import "../app/contratacao.css";
import "../app/folhas-da-casa.css";
import "../app/editar-casa.css";
import "../app/fichaDoInteressado.css";

/** As folhas da ficha de um interessado (caderno
 *  `docs/cadernos/2026-11-18-interessados.md`): registar e mudar, um contacto,
 *  a visita e o resultado dela, o estado, as mensagens, "Preparar contrato" e
 *  apagar. Todas no molde da folha de um crédito: os erros junto ao campo, com
 *  as frases da base; a recusa da base dentro da folha; nenhuma se fecha
 *  sozinha, e quem a abriu fecha-a com a frase do que se fez (`aoFeito`).
 *
 *  **Cada abertura começa do princípio**: a folha monta-se outra vez com uma
 *  chave nova (`useAberturas`), e o resultado de uma gravação que acaba depois
 *  de ela se fechar não cai na seguinte.
 *
 *  **As mensagens não dizem "enviado"**: o email abre o programa de correio e o
 *  WhatsApp a conversa da própria pessoa, e quem abriu a folha recebe o envio
 *  aberto (`aoAbrir`), para a ficha perguntar "Enviou?" e só o "Sim" o
 *  registar (decisão 18). */

/** Um envio que a gestão abriu no correio ou no WhatsApp, à espera do "Enviou?". */
export type EnvioAberto = {
  /** Fixado ao abrir: um "Sim" repetido não duplica o registo. */
  id: string;
  canal: "email" | "whatsapp";
  tipo: "envio" | "aviso";
  dados: Record<string, unknown>;
  /** O que se abriu, numa frase: "os quartos disponíveis, no WhatsApp". */
  resumo: string;
};

/* Conta as aberturas: a chave do conteúdo muda de cada vez que a folha abre,
   e o que se escreveu numa não passa para a seguinte. */
function useAberturas(aberta: boolean): number {
  const [n, setN] = useState(0);
  const [antes, setAntes] = useState(aberta);
  if (aberta !== antes) {
    setAntes(aberta);
    if (aberta) setN((x) => x + 1);
  }
  return n;
}

/* Diz se o componente ainda está montado: o resultado de uma gravação que
   acaba com a folha já fechada e montada outra vez é ignorado. */
function useVivo() {
  const vivo = useRef(true);
  useEffect(() => {
    vivo.current = true;
    return () => { vivo.current = false; };
  }, []);
  return vivo;
}

/* A recusa da base, dentro da folha, a rolar até à vista. */
function Recusa({ razao }: { razao: string | null }) {
  const aqui = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!razao) return;
    const suave = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    aqui.current?.scrollIntoView({ block: "nearest", behavior: suave ? "smooth" : "auto" });
  }, [razao]);
  return <div ref={aqui} role="status">{razao && <Nota tom="alerta">{razao}</Nota>}</div>;
}

/** O aviso das notas livres (decisão 12), igual em todas. */
export const AVISO_DAS_NOTAS = "Não escreva nada sobre origem, nacionalidade, religião, saúde, sexo ou deficiência: a pessoa "
  + "pode pedir para ler esta ficha.";

function CampoDaNota({ id, valor, aoMudar, rotulo = "Nota" }: {
  id: string;
  valor: string;
  aoMudar: (v: string) => void;
  rotulo?: string;
}) {
  return (
    <CampoDoFormulario
      id={id}
      rotulo={rotulo}
      opcional
      dica={AVISO_DAS_NOTAS}
      erro={valor.trim().length > 1000 ? "A nota passa dos 1 000 caracteres." : null}
    >
      {(ligacao) => (
        <textarea {...ligacao} className="o-textarea" rows={3} value={valor} onChange={(e) => aoMudar(e.target.value)} />
      )}
    </CampoDoFormulario>
  );
}

/* O rodapé de quase todas: Cancelar e a acção. */
function Rodape({ aoFechar, acao, rotulo, perigo = false }: {
  aoFechar: () => void;
  acao: () => Promise<void>;
  rotulo: ReactNode;
  perigo?: boolean;
}) {
  return (
    <>
      <button type="button" className="o-btn marcar__voltar" onClick={aoFechar}>Cancelar</button>
      <BotaoDeGuardar className={`o-btn ${perigo ? "o-btn--danger" : "o-btn--primary"}`} aoCarregar={acao}>
        {rotulo}
      </BotaoDeGuardar>
    </>
  );
}

/* ----------------------------------------------------------------------------------------------
   Registar e mudar
   ---------------------------------------------------------------------------------------------- */

type CampoDoInteressado = keyof ProblemasDoInteressado;

/** "Novo interessado" e "Editar" (decisão 10): os campos do formulário, com
 *  obrigatórios só o nome, o canal e um contacto. Num novo, a gestão confirma
 *  que a pessoa pediu para ser contactada, que é o fundamento do registo à
 *  mão. O id de um novo fixa-se ao abrir: "Registar" outra vez depois de uma
 *  resposta perdida não o duplica. */
export function FolhaDoInteressado(props: {
  aberta: boolean;
  aoFechar: () => void;
  /** O interessado a mudar, ou `null` para um novo. */
  interessado: Interessado | null;
  casas: readonly Casa[];
  hoje: string;
  /** A frase do que se fez, e o id (o do novo, para a página o abrir). */
  aoFeito: (frase: string, id: string) => void;
}) {
  const n = useAberturas(props.aberta);
  return <CorpoDoInteressado key={n} {...props} />;
}

function CorpoDoInteressado({ aberta, aoFechar, interessado, casas, hoje, aoFeito }: {
  aberta: boolean;
  aoFechar: () => void;
  interessado: Interessado | null;
  casas: readonly Casa[];
  hoje: string;
  aoFeito: (frase: string, id: string) => void;
}) {
  const id = useId();
  const vivo = useVivo();
  const painel = useRef<HTMLDivElement>(null);
  const [idNovo] = useState(() => novoIdDoInteressado());
  const [escrito, setEscrito] = useState<InteressadoEscrito>(() =>
    interessado ? escritoDoInteressado(interessado) : { ...ESCRITO_VAZIO });
  const [pediuContacto, setPediuContacto] = useState(false);
  const [tentou, setTentou] = useState(false);
  const [deixados, setDeixados] = useState<ReadonlySet<CampoDoInteressado>>(new Set());
  const [razao, setRazao] = useState<string | null>(null);

  const problemas = problemasDoInteressado(escrito, hoje, { doFormulario: false });
  const erroDe = (c: CampoDoInteressado) => (tentou || deixados.has(c) ? problemas[c] ?? null : null);
  const sair = (c: CampoDoInteressado) => setDeixados((d) => (d.has(c) ? d : new Set(d).add(c)));
  const mudar = (parte: Partial<InteressadoEscrito>) => {
    setEscrito((e) => ({ ...e, ...parte }));
    setRazao(null);
  };
  const entradaPassou = !!interessado?.entrada && !interessado.maisCedo && interessado.entrada < hoje;
  const semConfirmar = !interessado && !pediuContacto;

  async function guardar() {
    if (Object.keys(problemas).length > 0 || semConfirmar) {
      setTentou(true);
      requestAnimationFrame(() => painel.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    const qual = interessado?.id ?? idNovo;
    const feito = await gravarInteressado(qual, interessado?.versao ?? 0, escrito, !interessado);
    if (!vivo.current) return;
    if (!feito.ok) {
      setRazao(feito.razao);
      return;
    }
    aoFeito(interessado ? "Guardámos os dados." : `Registámos ${escrito.nome.trim()}.`, qual);
  }

  const texto = (campo: "nome" | "email" | "telemovel", rotulo: string, tipo: string, opcional = false, dica?: string) => (
    <CampoDoFormulario id={`${id}-${campo}`} rotulo={rotulo} opcional={opcional} dica={dica} erro={erroDe(campo)}>
      {(ligacao) => (
        <input
          {...ligacao}
          className="o-input"
          type={tipo}
          autoComplete="off"
          value={escrito[campo]}
          onChange={(e) => mudar({ [campo]: e.target.value })}
          onBlur={() => sair(campo)}
        />
      )}
    </CampoDoFormulario>
  );

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo={interessado ? interessado.nome : "Novo interessado"}
      subtitulo={interessado ? "Mudar os dados" : "Quem pediu um quarto por outro caminho"}
      rodape={<Rodape aoFechar={aoFechar} acao={guardar} rotulo={interessado ? "Guardar" : "Registar"} />}
    >
      <div ref={painel} className="folha-da-casa">
        {texto("nome", "Nome", "text")}
        <div className="condicoes__par">
          {texto("telemovel", "Telemóvel", "tel", true, "Basta um dos dois: o telemóvel ou o email.")}
          {texto("email", "Email", "email", true)}
        </div>

        <CampoDoFormulario id={`${id}-canal`} rotulo="Por onde chegou" erro={erroDe("canal")}>
          {(ligacao) => (
            <span className="o-select-wrap">
              <select
                {...ligacao}
                className="o-select"
                value={escrito.canal}
                onChange={(e) => mudar({ canal: e.target.value as Canal })}
                onBlur={() => sair("canal")}
              >
                {!escrito.canal && <option value="" disabled>Escolha o canal</option>}
                {CANAIS.map((c) => <option key={c} value={c}>{NOMES_DOS_CANAIS[c]}</option>)}
              </select>
            </span>
          )}
        </CampoDoFormulario>

        <div className={`o-field${erroDe("procura") ? " is-error" : ""}`}>
          <span className="o-field__label" aria-hidden="true">
            O que procura
            <span className="campo__opcional">opcional</span>
          </span>
          <Seletor<"" | Procura>
            rotulo="O que procura"
            opcoes={(Object.keys(NOMES_DA_PROCURA) as Procura[]).map((p) => ({ id: p, nome: NOMES_DA_PROCURA[p] }))}
            escolhida={escrito.procura}
            aoEscolher={(p) => mudar({ procura: p })}
          />
          {erroDe("procura") && <span className="o-field__error">{erroDe("procura")}</span>}
        </div>

        {escrito.procura && escrito.procura !== "quarto" && (
          <fieldset className="folha-da-casa__grupo">
            <legend className="o-overline">Com quem vem</legend>
            {erroDe("acompanhante") && <Nota tom="aviso">{erroDe("acompanhante")}</Nota>}
            <CampoDoFormulario id={`${id}-a-nome`} rotulo="Nome" opcional>
              {(ligacao) => (
                <input
                  {...ligacao}
                  className="o-input"
                  type="text"
                  autoComplete="off"
                  value={escrito.acompanhante.nome}
                  onChange={(e) => mudar({ acompanhante: { ...escrito.acompanhante, nome: e.target.value } })}
                />
              )}
            </CampoDoFormulario>
            <div className="condicoes__par">
              <CampoDoFormulario id={`${id}-a-tel`} rotulo="Telemóvel" opcional>
                {(ligacao) => (
                  <input
                    {...ligacao}
                    className="o-input"
                    type="tel"
                    autoComplete="off"
                    value={escrito.acompanhante.telemovel}
                    onChange={(e) => mudar({ acompanhante: { ...escrito.acompanhante, telemovel: e.target.value } })}
                    onBlur={() => sair("acompanhante")}
                  />
                )}
              </CampoDoFormulario>
              <CampoDoFormulario id={`${id}-a-email`} rotulo="Email" opcional>
                {(ligacao) => (
                  <input
                    {...ligacao}
                    className="o-input"
                    type="email"
                    autoComplete="off"
                    value={escrito.acompanhante.email}
                    onChange={(e) => mudar({ acompanhante: { ...escrito.acompanhante, email: e.target.value } })}
                    onBlur={() => sair("acompanhante")}
                  />
                )}
              </CampoDoFormulario>
            </div>
          </fieldset>
        )}

        <fieldset className="folha-da-casa__grupo">
          <legend className="o-overline">Quando</legend>
          {entradaPassou && (
            <Nota tom="aviso">
              O dia que tinha indicado, {data(interessado!.entrada!)}, já passou: escolha outro, ou "O mais cedo possível".
            </Nota>
          )}
          <label className="o-choice">
            <input type="checkbox" checked={escrito.maisCedo} onChange={(e) => mudar({ maisCedo: e.target.checked })} />
            <span className="o-choice__box" />
            <span className="o-choice__text"><span>O mais cedo possível</span></span>
          </label>
          {!escrito.maisCedo && (
            <CampoDoFormulario id={`${id}-entrada`} rotulo="A partir de" opcional erro={erroDe("entrada")}>
              {(ligacao) => (
                <input
                  {...ligacao}
                  className="o-input"
                  type="date"
                  min={hoje}
                  value={escrito.entrada}
                  onChange={(e) => mudar({ entrada: e.target.value })}
                  onBlur={() => sair("entrada")}
                />
              )}
            </CampoDoFormulario>
          )}
          <div className="o-field">
            <span className="o-field__label" aria-hidden="true">
              Por quanto tempo<span className="campo__opcional">opcional</span>
            </span>
            <Seletor<"" | Duracao>
              rotulo="Por quanto tempo"
              opcoes={[
                { id: "", nome: "Não disse" },
                ...(Object.keys(NOMES_DA_DURACAO) as Duracao[]).map((d) => ({ id: d, nome: NOMES_DA_DURACAO[d] })),
              ]}
              escolhida={escrito.duracao}
              aoEscolher={(d) => mudar({ duracao: d })}
            />
          </div>
        </fieldset>

        <CampoDoFormulario id={`${id}-orcamento`} rotulo="Até quanto pode pagar por mês" opcional erro={erroDe("orcamento")}
          dica="Tudo incluído.">
          {(ligacao) => (
            <ComSufixo sufixo="€">
              <input
                {...ligacao}
                className="o-input"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={escrito.orcamento}
                onChange={(e) => mudar({ orcamento: e.target.value })}
                onBlur={() => sair("orcamento")}
              />
            </ComSufixo>
          )}
        </CampoDoFormulario>

        {casas.length > 0 && (
          <fieldset className="folha-da-casa__grupo">
            <legend className="o-overline">As casas que lhe interessam</legend>
            <p className="o-caption interessado__dica">Nenhuma escolhida é qualquer uma.</p>
            <div className="interessado__escolhas">
              {casas.map((c) => (
                <label key={c.id} className="o-choice">
                  <input
                    type="checkbox"
                    checked={escrito.casas.includes(c.id)}
                    onChange={(e) => mudar({
                      casas: e.target.checked ? [...escrito.casas, c.id] : escrito.casas.filter((x) => x !== c.id),
                    })}
                  />
                  <span className="o-choice__box" />
                  <span className="o-choice__text">
                    <span>{c.nome}</span>
                    <span className="o-choice__desc">{c.localidade}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <div className="o-field">
          <span className="o-field__label" aria-hidden="true">
            Estuda ou trabalha<span className="campo__opcional">opcional</span>
          </span>
          <Seletor<"" | Ocupacao>
            rotulo="Estuda ou trabalha"
            opcoes={[
              { id: "", nome: "Não disse" },
              ...(Object.keys(NOMES_DA_OCUPACAO) as Ocupacao[]).map((o) => ({ id: o, nome: NOMES_DA_OCUPACAO[o] })),
            ]}
            escolhida={escrito.ocupacao}
            aoEscolher={(o) => mudar({ ocupacao: o })}
          />
        </div>

        <CampoDoFormulario id={`${id}-mensagem`} rotulo="O que disse" opcional erro={erroDe("mensagem")} dica={AVISO_DAS_NOTAS}>
          {(ligacao) => (
            <textarea
              {...ligacao}
              className="o-textarea"
              rows={3}
              value={escrito.mensagem}
              onChange={(e) => mudar({ mensagem: e.target.value })}
              onBlur={() => sair("mensagem")}
            />
          )}
        </CampoDoFormulario>

        {!interessado && (
          <label className="o-choice">
            <input
              type="checkbox"
              checked={pediuContacto}
              aria-invalid={tentou && semConfirmar ? true : undefined}
              onChange={(e) => { setPediuContacto(e.target.checked); setRazao(null); }}
            />
            <span className="o-choice__box" />
            <span className="o-choice__text">
              <span>A pessoa pediu para ser contactada</span>
              <span className="o-choice__desc">
                É o que permite guardar estes dados, por 90 dias. Para lhe enviar outros quartos durante 12 meses, a
                pessoa consente no formulário, e a ficha oferece a ligação dele.
              </span>
            </span>
          </label>
        )}
        {!interessado && tentou && semConfirmar && (
          <Nota tom="aviso">Confirme que a pessoa pediu para ser contactada.</Nota>
        )}

        <Recusa razao={razao} />
      </div>
    </Folha>
  );
}

/* ----------------------------------------------------------------------------------------------
   Um contacto
   ---------------------------------------------------------------------------------------------- */

/** "Registar contacto" (decisão 12): de quem partiu, por onde, e uma nota. O
 *  primeiro passa um Novo a Em contacto; um que parte da pessoa estica o prazo
 *  de conservação. */
export function FolhaDoContacto(props: {
  aberta: boolean;
  aoFechar: () => void;
  interessado: Interessado;
  aoFeito: (frase: string) => void;
}) {
  const n = useAberturas(props.aberta);
  return <CorpoDoContacto key={n} {...props} />;
}

function CorpoDoContacto({ aberta, aoFechar, interessado, aoFeito }: {
  aberta: boolean;
  aoFechar: () => void;
  interessado: Interessado;
  aoFeito: (frase: string) => void;
}) {
  const id = useId();
  const vivo = useVivo();
  const [idDoMovimento] = useState(() => novoIdDoMovimento());
  /* "Da gestão" por omissão: é o caso do botão principal, depois de a gestão
     telefonar, e um contacto da pessoa estica o prazo dos dados (decisão 26),
     que não se deve esticar por não se ter mexido no seletor. */
  const [deQuem, setDeQuem] = useState<"gestao" | "pessoa">("gestao");
  const [meio, setMeio] = useState<string>(interessado.canal === "whatsapp" ? "whatsapp" : "telefone");
  const [nota, setNota] = useState("");
  const [razao, setRazao] = useState<string | null>(null);

  async function guardar() {
    if (nota.trim().length > 1000) return;
    const feito = await registarMovimento({
      id: idDoMovimento, interessadoId: interessado.id, tipo: "contacto", deQuem,
      dados: { meio, ...(nota.trim() ? { nota: nota.trim() } : {}) },
    });
    if (!vivo.current) return;
    if (!feito.ok) {
      setRazao(feito.razao);
      return;
    }
    aoFeito("Registámos o contacto.");
  }

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Registar contacto"
      subtitulo={interessado.nome}
      rodape={<Rodape aoFechar={aoFechar} acao={guardar} rotulo="Registar" />}
    >
      <div className="folha-da-casa">
        <div className="o-field">
          <span className="o-field__label" aria-hidden="true">De quem partiu</span>
          <Seletor<"gestao" | "pessoa">
            rotulo="De quem partiu"
            opcoes={[{ id: "gestao", nome: "Da gestão" }, { id: "pessoa", nome: "Da pessoa" }]}
            escolhida={deQuem}
            aoEscolher={(x) => { setDeQuem(x); setRazao(null); }}
          />
        </div>
        <div className="o-field">
          <span className="o-field__label" aria-hidden="true">Por onde</span>
          <Seletor<string>
            rotulo="Por onde"
            opcoes={MEIOS_DO_CONTACTO.map((m) => ({ id: m.id, nome: m.nome }))}
            escolhida={meio}
            aoEscolher={(x) => { setMeio(x); setRazao(null); }}
          />
        </div>
        <CampoDaNota id={`${id}-nota`} valor={nota} aoMudar={(v) => { setNota(v); setRazao(null); }} />
        <Recusa razao={razao} />
      </div>
    </Folha>
  );
}

/* ----------------------------------------------------------------------------------------------
   A visita
   ---------------------------------------------------------------------------------------------- */

/** "Marcar visita" (decisões 11 e 17): o dia, a hora, a casa e, se quiser, o
 *  quarto. Marcada, a folha oferece a mensagem da visita, por email ou pelo
 *  WhatsApp da pessoa, e fecha-se com "Fechar". */
export function FolhaDaVisita(props: {
  aberta: boolean;
  aoFechar: () => void;
  interessado: Interessado;
  vista: VistaDaGestao;
  voz: string;
  /** Um quarto proposto (o primeiro que lhe serve). */
  proposta?: { casaId: string; unidadeId: string | null };
  aoFeito: (frase: string) => void;
  aoAbrir: (envio: EnvioAberto) => void;
}) {
  const n = useAberturas(props.aberta);
  return <CorpoDaVisita key={n} {...props} />;
}

function CorpoDaVisita({ aberta, aoFechar, interessado, vista, voz, proposta, aoFeito, aoAbrir }: {
  aberta: boolean;
  aoFechar: () => void;
  interessado: Interessado;
  vista: VistaDaGestao;
  voz: string;
  proposta?: { casaId: string; unidadeId: string | null };
  aoFeito: (frase: string) => void;
  aoAbrir: (envio: EnvioAberto) => void;
}) {
  const id = useId();
  const vivo = useVivo();
  const [dia, setDia] = useState("");
  const [hora, setHora] = useState("");
  const [casaId, setCasaId] = useState(interessado.visitaCasaId ?? proposta?.casaId ?? "");
  const [unidadeId, setUnidadeId] = useState<string>(interessado.visitaUnidadeId ?? proposta?.unidadeId ?? "");
  const [tentou, setTentou] = useState(false);
  const [razao, setRazao] = useState<string | null>(null);
  const [marcada, setMarcada] = useState<string | null>(null);

  const casa = vista.casas.find((c) => c.id === casaId);
  const quartos = vista.unidades.filter((u) => u.casa.id === casaId && u.unidade.tipo === "quarto");
  const erroDoDia = !/^\d{4}-\d{2}-\d{2}$/.test(dia) ? "Diga o dia da visita."
    : dia < vista.hoje ? "Este dia já passou." : null;
  const erroDaHora = !/^\d{2}:\d{2}$/.test(hora) ? "Diga a hora da visita." : null;
  const erroDaCasa = !casa ? "Escolha a casa da visita." : null;

  async function guardar() {
    if (erroDoDia || erroDaHora || erroDaCasa) {
      setTentou(true);
      return;
    }
    const quando = `${dia}T${hora}`;
    const feito = await marcarVisita(interessado.id, interessado.versao, quando, casaId, unidadeId || null);
    if (!vivo.current) return;
    if (!feito.ok) {
      setRazao(feito.razao);
      return;
    }
    setMarcada(quando);
  }

  if (marcada && casa) {
    const quarto = unidadeId ? quartos.find((q) => q.unidade.id === unidadeId)?.unidade.nome ?? null : null;
    const mensagem = mensagemDaVisita(interessado, marcada, casa, quarto, voz);
    return (
      <Folha
        aberta={aberta}
        aoFechar={() => aoFeito(`Marcámos a visita para ${quandoDaVisita(marcada)}.`)}
        titulo="Visita marcada"
        subtitulo={interessado.nome}
        rodape={(
          <button type="button" className="o-btn o-btn--primary" onClick={() => aoFeito(`Marcámos a visita para ${quandoDaVisita(marcada)}.`)}>
            Fechar
          </button>
        )}
      >
        <div className="folha-da-casa">
          <p className="o-body-sm">
            {quandoDaVisita(marcada)}, na casa {casa.nome}{quarto ? `, ao ${quarto}` : ""}. Pode mandar a confirmação à pessoa,
            com a morada.
          </p>
          <EnviarMensagem
            interessado={interessado}
            mensagem={mensagem}
            resumo="a confirmação da visita"
            dados={{ mensagem: "visita", ...(unidadeId ? { unidades: [unidadeId] } : {}) }}
            aoAbrir={aoAbrir}
          />
        </div>
      </Folha>
    );
  }

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo={interessado.visitaEm ? "Mudar a visita" : "Marcar visita"}
      subtitulo={interessado.nome}
      rodape={<Rodape aoFechar={aoFechar} acao={guardar} rotulo="Marcar visita" />}
    >
      <div className="folha-da-casa">
        {interessado.visitaEm && (
          <Nota>Está marcada para {quandoDaVisita(interessado.visitaEm)}. Marcar outra troca-a por esta.</Nota>
        )}
        <div className="condicoes__par">
          <CampoDoFormulario id={`${id}-dia`} rotulo="Dia" erro={tentou ? erroDoDia : null}>
            {(ligacao) => (
              <input {...ligacao} className="o-input" type="date" min={vista.hoje} value={dia}
                onChange={(e) => { setDia(e.target.value); setRazao(null); }} />
            )}
          </CampoDoFormulario>
          <CampoDoFormulario id={`${id}-hora`} rotulo="Hora" erro={tentou ? erroDaHora : null}>
            {(ligacao) => (
              <input {...ligacao} className="o-input" type="time" step={900} value={hora}
                onChange={(e) => { setHora(e.target.value); setRazao(null); }} />
            )}
          </CampoDoFormulario>
        </div>
        <EscolhaDaCasa
          casas={vista.casas}
          escolhida={casaId}
          aoEscolher={(c) => { setCasaId(c); setUnidadeId(""); setRazao(null); }}
          erro={tentou ? erroDaCasa : null}
        />
        {quartos.length > 0 && (
          <CampoDoFormulario id={`${id}-quarto`} rotulo="Quarto" opcional>
            {(ligacao) => (
              <span className="o-select-wrap">
                <select {...ligacao} className="o-select" value={unidadeId}
                  onChange={(e) => { setUnidadeId(e.target.value); setRazao(null); }}>
                  <option value="">A casa, sem um quarto</option>
                  {quartos.map((q) => <option key={q.unidade.id} value={q.unidade.id}>{q.unidade.nome}</option>)}
                </select>
              </span>
            )}
          </CampoDoFormulario>
        )}
        <Recusa razao={razao} />
      </div>
    </Folha>
  );
}

/** "Registar o resultado" de uma visita (decisão 13): feita, faltou ou
 *  desmarcada, com uma nota. A pessoa volta a Em contacto. */
export function FolhaDoResultado(props: {
  aberta: boolean;
  aoFechar: () => void;
  interessado: Interessado;
  aoFeito: (frase: string) => void;
}) {
  const n = useAberturas(props.aberta);
  return <CorpoDoResultado key={n} {...props} />;
}

const RESULTADOS = [
  { id: "feita", nome: "Feita" },
  { id: "faltou", nome: "Faltou" },
  { id: "desmarcada", nome: "Desmarcada" },
] as const;

function CorpoDoResultado({ aberta, aoFechar, interessado, aoFeito }: {
  aberta: boolean;
  aoFechar: () => void;
  interessado: Interessado;
  aoFeito: (frase: string) => void;
}) {
  const id = useId();
  const vivo = useVivo();
  const [resultado, setResultado] = useState<"feita" | "faltou" | "desmarcada">("feita");
  const [nota, setNota] = useState("");
  const [razao, setRazao] = useState<string | null>(null);

  async function guardar() {
    if (nota.trim().length > 1000) return;
    const feito = await resultadoDaVisita(interessado.id, interessado.versao, resultado, nota.trim());
    if (!vivo.current) return;
    if (!feito.ok) {
      setRazao(feito.razao);
      return;
    }
    aoFeito(resultado === "feita" ? "Registámos a visita." : resultado === "faltou" ? "Registámos que faltou."
      : "Registámos que a visita se desmarcou.");
  }

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Como correu a visita"
      subtitulo={interessado.visitaEm ? `${interessado.nome} · ${quandoDaVisita(interessado.visitaEm)}` : interessado.nome}
      rodape={<Rodape aoFechar={aoFechar} acao={guardar} rotulo="Guardar" />}
    >
      <div className="folha-da-casa">
        <div className="o-field">
          <span className="o-field__label" aria-hidden="true">A visita</span>
          <Seletor<"feita" | "faltou" | "desmarcada">
            rotulo="Como correu a visita"
            opcoes={RESULTADOS}
            escolhida={resultado}
            aoEscolher={(x) => { setResultado(x); setRazao(null); }}
          />
        </div>
        <Nota>Com o resultado, a pessoa volta a Em contacto.</Nota>
        <CampoDaNota id={`${id}-nota`} valor={nota} aoMudar={(v) => { setNota(v); setRazao(null); }} />
        <Recusa razao={razao} />
      </div>
    </Folha>
  );
}

/* ----------------------------------------------------------------------------------------------
   O estado
   ---------------------------------------------------------------------------------------------- */

type EstadoEscolhido = "novo" | "contacto" | "desistiu" | "nao_seguimos";

/** "Mudar estado" (decisão 11): Novo, Em contacto, Desistiu ou Não seguimos,
 *  com os motivos fechados. Nenhum "não serve": é onde a discriminação no acesso
 *  à habitação se escreveria. A visita e a proposta têm os seus gestos. */
export function FolhaDoEstado(props: {
  aberta: boolean;
  aoFechar: () => void;
  interessado: Interessado;
  aoFeito: (frase: string) => void;
}) {
  const n = useAberturas(props.aberta);
  return <CorpoDoEstado key={n} {...props} />;
}

function CorpoDoEstado({ aberta, aoFechar, interessado, aoFeito }: {
  aberta: boolean;
  aoFechar: () => void;
  interessado: Interessado;
  aoFeito: (frase: string) => void;
}) {
  const id = useId();
  const vivo = useVivo();
  const inicial: EstadoEscolhido = ["novo", "contacto", "desistiu", "nao_seguimos"].includes(interessado.estado)
    ? interessado.estado as EstadoEscolhido : "contacto";
  const [estado, setEstado] = useState<EstadoEscolhido>(inicial);
  const [motivo, setMotivo] = useState<string>(interessado.motivo ?? "");
  const [nota, setNota] = useState("");
  const [tentou, setTentou] = useState(false);
  const [razao, setRazao] = useState<string | null>(null);

  const motivos = estado === "desistiu"
    ? (Object.keys(MOTIVOS_DE_DESISTIR) as MotivoDeDesistir[]).map((m) => ({ id: m as string, nome: MOTIVOS_DE_DESISTIR[m] }))
    : estado === "nao_seguimos"
      ? (Object.keys(MOTIVOS_DE_NAO_SEGUIR) as MotivoDeNaoSeguir[]).map((m) => ({ id: m as string, nome: MOTIVOS_DE_NAO_SEGUIR[m] }))
      : [];
  const semMotivo = motivos.length > 0 && !motivos.some((m) => m.id === motivo);
  const perdeAVisita = interessado.estado === "visita" || interessado.estado === "proposta";

  async function guardar() {
    if (semMotivo || nota.trim().length > 1000) {
      setTentou(true);
      return;
    }
    const feito = await mudarEstado(interessado.id, interessado.versao, estado, motivos.length ? motivo : null, nota.trim());
    if (!vivo.current) return;
    if (!feito.ok) {
      setRazao(feito.razao);
      return;
    }
    aoFeito("Mudámos o estado.");
  }

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Mudar estado"
      subtitulo={interessado.nome}
      rodape={<Rodape aoFechar={aoFechar} acao={guardar} rotulo="Guardar" />}
    >
      <div className="folha-da-casa">
        <div className="o-field">
          <span className="o-field__label" aria-hidden="true">Estado</span>
          <Seletor<EstadoEscolhido>
            rotulo="Estado do interessado"
            opcoes={[
              { id: "novo", nome: "Novo" },
              { id: "contacto", nome: "Em contacto" },
              { id: "desistiu", nome: "Desistiu" },
              { id: "nao_seguimos", nome: "Não seguimos" },
            ]}
            escolhida={estado}
            aoEscolher={(x) => { setEstado(x); setMotivo(""); setRazao(null); }}
          />
        </div>
        {estado === "desistiu" && <Nota>Foi a pessoa que decidiu. Os dados apagam-se 30 dias depois.</Nota>}
        {estado === "nao_seguimos" && (
          <Nota>Foi a gestão que decidiu, por um motivo objectivo, ligado ao que a pessoa procura.</Nota>
        )}
        {motivos.length > 0 && (
          <div className={`o-field${tentou && semMotivo ? " is-error" : ""}`}>
            <span className="o-field__label" aria-hidden="true">Porquê</span>
            <Seletor<string>
              rotulo="Porquê"
              opcoes={motivos}
              escolhida={motivo}
              aoEscolher={(x) => { setMotivo(x); setRazao(null); }}
            />
            {tentou && semMotivo && (
              <span className="o-field__error">
                {estado === "desistiu" ? "Diga porque desistiu." : "Diga porque não seguiram."}
              </span>
            )}
          </div>
        )}
        {perdeAVisita && estado !== interessado.estado && (
          <Nota tom="aviso">
            {interessado.estado === "visita" ? "A visita marcada deixa de estar marcada." : "O prazo de resposta da proposta cai."}
          </Nota>
        )}
        <CampoDaNota id={`${id}-nota`} valor={nota} aoMudar={(v) => { setNota(v); setRazao(null); }} />
        <Recusa razao={razao} />
      </div>
    </Folha>
  );
}

/* ----------------------------------------------------------------------------------------------
   As mensagens
   ---------------------------------------------------------------------------------------------- */

/** Os dois botões de uma mensagem: o email abre o programa de correio, e o
 *  WhatsApp a conversa da própria pessoa, só a quem o consentiu ou pediu por
 *  ele. Nada diz "enviado": quem abriu a folha pergunta "Enviou?". */
export function EnviarMensagem({ interessado, mensagem, resumo, dados, aoAbrir, tipo = "envio", so }: {
  interessado: Interessado;
  mensagem: Mensagem;
  /** O que se manda, numa frase: "os quartos disponíveis". */
  resumo: string;
  dados: Record<string, unknown>;
  aoAbrir: (envio: EnvioAberto) => void;
  tipo?: "envio" | "aviso";
  /** Só um dos dois botões ("Escrever por email", "Escrever por WhatsApp"). */
  so?: "email" | "whatsapp";
}) {
  const canais = canaisDoInteressado(interessado);
  const email = canais.email && so !== "whatsapp" ? emailDoInteressado(interessado, mensagem) : null;
  const zap = canais.whatsapp && so !== "email" ? whatsappDoInteressado(interessado, mensagem.corpo) : null;
  /* Depois de o browser seguir a ligação: a folha fecha-se e a ficha pergunta. */
  const abrir = (canal: "email" | "whatsapp") => () => {
    const envio: EnvioAberto = {
      id: novoIdDoMovimento(), canal, tipo, dados: { ...dados, canal },
      resumo: `${resumo}, ${canal === "email" ? "por email" : "no WhatsApp"}`,
    };
    window.setTimeout(() => aoAbrir(envio), 0);
  };
  return (
    <div className="o-stack interessado__enviar">
      {!email && !zap && (
        <Nota tom="aviso">
          {interessado.telemovel
            ? "Sem email, e a pessoa não pediu nem consentiu o WhatsApp: telefone-lhe, e registe o contacto."
            : "Esta ficha não tem por onde escrever à pessoa."}
        </Nota>
      )}
      {email || zap ? (
        <div className="percurso__accoes">
          {email && (
            <a className="o-btn o-btn--secondary" href={email} onClick={abrir("email")}>
              <Icone nome="mail" tamanho={20} />
              Abrir no email
            </a>
          )}
          {zap && (
            <a className="o-btn o-btn--secondary" href={zap} target="_blank" rel="noopener noreferrer" onClick={abrir("whatsapp")}>
              <Icone nome="chat" tamanho={20} />
              Abrir no WhatsApp
            </a>
          )}
        </div>
      ) : null}
      {(email || zap) && !so && !canais.whatsapp && interessado.telemovel && (
        <p className="o-caption">O WhatsApp só a quem o consentiu ou fez o pedido por ele.</p>
      )}
    </div>
  );
}

/** Uma mensagem já escrita (a livre, a ligação do formulário, o aviso de um
 *  quarto ocupado), que se lê antes de abrir. A livre escreve-se aqui. */
export function FolhaDaMensagem(props: {
  aberta: boolean;
  aoFechar: () => void;
  interessado: Interessado;
  titulo: string;
  mensagem: Mensagem;
  /** Escreve-se na folha (a mensagem livre), ou lê-se só. */
  escreve?: boolean;
  resumo: string;
  dados: Record<string, unknown>;
  tipo?: "envio" | "aviso";
  so?: "email" | "whatsapp";
  aoAbrir: (envio: EnvioAberto) => void;
}) {
  const n = useAberturas(props.aberta);
  return <CorpoDaMensagem key={n} {...props} />;
}

function CorpoDaMensagem({
  aberta, aoFechar, interessado, titulo, mensagem, escreve = false, resumo, dados, tipo, so, aoAbrir,
}: {
  aberta: boolean;
  aoFechar: () => void;
  interessado: Interessado;
  titulo: string;
  mensagem: Mensagem;
  escreve?: boolean;
  resumo: string;
  dados: Record<string, unknown>;
  tipo?: "envio" | "aviso";
  so?: "email" | "whatsapp";
  aoAbrir: (envio: EnvioAberto) => void;
}) {
  const id = useId();
  const [assunto, setAssunto] = useState(mensagem.assunto);
  const [corpo, setCorpo] = useState(mensagem.corpo);
  /* O que se escreveu à mão leva sempre a saída no fim, mesmo que a frase dela
     se tenha apagado do texto (decisão 19). */
  const escrita = { assunto: assunto.trim() || mensagem.assunto, corpo: comASaida(interessado, corpo) };
  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo={titulo}
      subtitulo={interessado.nome}
      rodape={<button type="button" className="o-btn marcar__voltar" onClick={aoFechar}>Cancelar</button>}
    >
      <div className="folha-da-casa">
        {escreve && interessado.email && so !== "whatsapp" && (
          <CampoDoFormulario id={`${id}-assunto`} rotulo="Assunto do email">
            {(ligacao) => (
              <input {...ligacao} className="o-input" type="text" value={assunto} onChange={(e) => setAssunto(e.target.value)} />
            )}
          </CampoDoFormulario>
        )}
        <CampoDoFormulario
          id={`${id}-corpo`}
          rotulo="A mensagem"
          dica={escreve ? "Termina sempre com a ligação para deixar de receber mensagens e apagar os dados." : undefined}
        >
          {(ligacao) => (
            <textarea
              {...ligacao}
              className="o-textarea interessado__mensagem"
              rows={escreve ? 10 : 12}
              readOnly={!escreve}
              value={corpo}
              onChange={(e) => setCorpo(e.target.value)}
            />
          )}
        </CampoDoFormulario>
        <EnviarMensagem
          interessado={interessado}
          mensagem={escreve ? escrita : mensagem}
          resumo={resumo}
          dados={dados}
          tipo={tipo}
          so={so}
          aoAbrir={aoAbrir}
        />
      </div>
    </Folha>
  );
}

/** "Enviar disponibilidade" (decisão 17): a gestão escolhe os quartos,
 *  propostos os que lhe servem, e a app escreve a mensagem. */
export function FolhaDaDisponibilidade(props: {
  aberta: boolean;
  aoFechar: () => void;
  interessado: Interessado;
  servem: readonly Sugestao[];
  quase: readonly Sugestao[];
  escrever: (quartos: readonly Sugestao[]) => Mensagem;
  aoAbrir: (envio: EnvioAberto) => void;
}) {
  const n = useAberturas(props.aberta);
  return <CorpoDaDisponibilidade key={n} {...props} />;
}

function CorpoDaDisponibilidade({ aberta, aoFechar, interessado, servem, quase, escrever, aoAbrir }: {
  aberta: boolean;
  aoFechar: () => void;
  interessado: Interessado;
  servem: readonly Sugestao[];
  quase: readonly Sugestao[];
  escrever: (quartos: readonly Sugestao[]) => Mensagem;
  aoAbrir: (envio: EnvioAberto) => void;
}) {
  const id = useId();
  const todas = [...servem, ...quase];
  const [escolhidas, setEscolhidas] = useState<ReadonlySet<string>>(() => new Set(servem.map((s) => s.linha.unidade.id)));
  const quartos = todas.filter((s) => escolhidas.has(s.linha.unidade.id));
  const mensagem = escrever(quartos);
  const linha = (s: Sugestao, eQuase: boolean) => {
    const u = s.linha.unidade;
    return (
      <label key={u.id} className="o-choice">
        <input
          type="checkbox"
          checked={escolhidas.has(u.id)}
          onChange={(e) => setEscolhidas((x) => {
            const novo = new Set(x);
            if (e.target.checked) novo.add(u.id);
            else novo.delete(u.id);
            return novo;
          })}
        />
        <span className="o-choice__box" />
        <span className="o-choice__text">
          <span>{u.tipo === "casa" ? s.linha.casa.nome : `${u.nome} · ${s.linha.casa.nome}`} · {euros(s.total)}</span>
          <span className="o-choice__desc">
            {[eQuase ? s.porque : `Livre a partir de ${data(s.livreEm)}.`, s.aviso].filter(Boolean).join(" ")}
          </span>
        </span>
      </label>
    );
  };
  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Enviar disponibilidade"
      subtitulo={interessado.nome}
      rodape={<button type="button" className="o-btn marcar__voltar" onClick={aoFechar}>Cancelar</button>}
    >
      <div className="folha-da-casa">
        {todas.length === 0 ? (
          <Nota>Agora não há quartos que lhe sirvam. A ficha diz quando houver.</Nota>
        ) : (
          <fieldset className="folha-da-casa__grupo">
            <legend className="o-overline">Os quartos</legend>
            <div className="interessado__escolhas">
              {servem.map((s) => linha(s, false))}
              {quase.length > 0 && <p className="o-caption interessado__dica">Quase servem</p>}
              {quase.map((s) => linha(s, true))}
            </div>
          </fieldset>
        )}
        {quartos.length > 0 && (
          <>
            <CampoDoFormulario id={`${id}-corpo`} rotulo="A mensagem">
              {(ligacao) => (
                <textarea {...ligacao} className="o-textarea interessado__mensagem" rows={12} readOnly value={mensagem.corpo} />
              )}
            </CampoDoFormulario>
            <EnviarMensagem
              interessado={interessado}
              mensagem={mensagem}
              resumo="os quartos disponíveis"
              dados={{ mensagem: "disponibilidade", unidades: quartos.map((s) => s.linha.unidade.id) }}
              aoAbrir={aoAbrir}
            />
          </>
        )}
        {todas.length > 0 && quartos.length === 0 && <Nota>Escolha pelo menos um quarto.</Nota>}
      </div>
    </Folha>
  );
}

/* ----------------------------------------------------------------------------------------------
   Preparar contrato
   ---------------------------------------------------------------------------------------------- */

/** O que a ficha passa ao "Novo contrato" (decisão 21). */
export type InteressadoNoContrato = {
  id: string;
  titulares: { nome: string; email: string; telemovel?: string }[];
  unidadeId?: string;
  inicio?: string;
};

/** Antes do "Novo contrato": o quarto, entre os que lhe servem (ou nenhum, para
 *  o escolher lá), e o email, quando o interessado não o tem, que o convite
 *  pede e com que o interessado fica. */
export function FolhaDePrepararContrato(props: {
  aberta: boolean;
  aoFechar: () => void;
  interessado: Interessado;
  servem: readonly Sugestao[];
  hoje: string;
  aoContinuar: (pedido: InteressadoNoContrato) => void;
}) {
  const n = useAberturas(props.aberta);
  return <CorpoDePrepararContrato key={n} {...props} />;
}

function CorpoDePrepararContrato({ aberta, aoFechar, interessado, servem, hoje, aoContinuar }: {
  aberta: boolean;
  aoFechar: () => void;
  interessado: Interessado;
  servem: readonly Sugestao[];
  hoje: string;
  aoContinuar: (pedido: InteressadoNoContrato) => void;
}) {
  const id = useId();
  const [unidade, setUnidade] = useState<string>(servem[0]?.linha.unidade.id ?? "");
  const [email, setEmail] = useState(interessado.email ?? "");
  const [tentou, setTentou] = useState(false);
  const erroDoEmail = interessado.email ? null
    : !email.trim() ? "Escreva o email: é por ele que a pessoa recebe o convite."
      : !emailValido(email.trim().toLowerCase()) ? "Este email não parece completo: confirme o que vem antes e depois do @." : null;

  function continuar() {
    if (erroDoEmail) {
      setTentou(true);
      return;
    }
    const escolhida = servem.find((s) => s.linha.unidade.id === unidade);
    const entrada = !interessado.entrada || interessado.maisCedo || interessado.entrada < hoje ? hoje : interessado.entrada;
    const a = interessado.acompanhante;
    const titulares: InteressadoNoContrato["titulares"] = [{
      nome: interessado.nome, email: (interessado.email ?? email).trim().toLowerCase(),
      ...(interessado.telemovel ? { telemovel: interessado.telemovel } : {}),
    }];
    if (interessado.procura && interessado.procura !== "quarto" && a?.nome) {
      titulares.push({ nome: a.nome, email: a.email ?? "", ...(a.telemovel ? { telemovel: a.telemovel } : {}) });
    }
    aoContinuar({
      id: interessado.id,
      titulares,
      ...(escolhida ? { unidadeId: escolhida.linha.unidade.id, inicio: escolhida.livreEm > entrada ? escolhida.livreEm : entrada } : {}),
    });
  }

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Preparar contrato"
      subtitulo={interessado.nome}
      rodape={(
        <>
          <button type="button" className="o-btn marcar__voltar" onClick={aoFechar}>Cancelar</button>
          <button type="button" className="o-btn o-btn--primary" onClick={continuar}>
            <Icone nome="contract" tamanho={20} />
            Continuar
          </button>
        </>
      )}
    >
      <div className="folha-da-casa">
        {servem.length > 0 && (
          <fieldset className="folha-da-casa__grupo">
            <legend className="o-overline">O quarto</legend>
            <div className="interessado__escolhas">
              {servem.map((s) => (
                <label key={s.linha.unidade.id} className="o-choice o-choice--radio">
                  <input type="radio" name={`${id}-quarto`} checked={unidade === s.linha.unidade.id}
                    onChange={() => setUnidade(s.linha.unidade.id)} />
                  <span className="o-choice__box" />
                  <span className="o-choice__text">
                    <span>
                      {s.linha.unidade.tipo === "casa" ? s.linha.casa.nome : `${s.linha.unidade.nome} · ${s.linha.casa.nome}`}
                    </span>
                    <span className="o-choice__desc">{euros(s.total)} por mês, livre a partir de {data(s.livreEm)}.</span>
                  </span>
                </label>
              ))}
              <label className="o-choice o-choice--radio">
                <input type="radio" name={`${id}-quarto`} checked={unidade === ""} onChange={() => setUnidade("")} />
                <span className="o-choice__box" />
                <span className="o-choice__text"><span>Escolher no contrato</span></span>
              </label>
            </div>
          </fieldset>
        )}
        {!interessado.email && (
          <CampoDoFormulario
            id={`${id}-email`}
            rotulo="Email"
            erro={tentou ? erroDoEmail : null}
            dica="O convite do contrato vai para este email, e o interessado fica com ele."
          >
            {(ligacao) => (
              <input {...ligacao} className="o-input" type="email" autoComplete="off" value={email}
                onChange={(e) => setEmail(e.target.value)} />
            )}
          </CampoDoFormulario>
        )}
        {interessado.procura && interessado.procura !== "quarto" && interessado.acompanhante?.nome && !interessado.acompanhante.email && (
          <Nota>
            {interessado.acompanhante.nome} vem como segundo titular, sem email: escreva-o no passo dos titulares.
          </Nota>
        )}
        <Nota>
          O convite leva o nome e o telemóvel que a pessoa deu, e nunca o NIF, que é ela que o escreve. Com o contrato em
          preparação, o interessado passa a Proposta.
        </Nota>
      </div>
    </Folha>
  );
}

/* ----------------------------------------------------------------------------------------------
   Apagar
   ---------------------------------------------------------------------------------------------- */

/** "Apagar" e "Pediu para não ser contactado" (decisões 19 e 26): os dois
 *  apagam o interessado e o histórico, e perguntam antes. O segundo põe o
 *  resumo dos contactos na lista de não contactar. A app não apaga o que está
 *  fora dela, e a folha di-lo. */
export function FolhaDeApagar(props: {
  aberta: boolean;
  aoFechar: () => void;
  interessado: Interessado;
  naoContactar: boolean;
  aoFeito: (frase: string) => void;
}) {
  const n = useAberturas(props.aberta);
  return <CorpoDeApagar key={n} {...props} />;
}

function CorpoDeApagar({ aberta, aoFechar, interessado, naoContactar, aoFeito }: {
  aberta: boolean;
  aoFechar: () => void;
  interessado: Interessado;
  naoContactar: boolean;
  aoFeito: (frase: string) => void;
}) {
  const vivo = useVivo();
  const [razao, setRazao] = useState<string | null>(null);

  async function apagar() {
    const feito: Feito = await apagarInteressado(interessado.id, interessado.versao, naoContactar);
    if (!vivo.current) return;
    if (!feito.ok) {
      setRazao(feito.razao);
      return;
    }
    aoFeito(`Apagámos ${interessado.nome}.`);
  }

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo={naoContactar ? "Pediu para não ser contactado" : "Apagar interessado"}
      subtitulo={interessado.nome}
      rodape={(
        <Rodape
          aoFechar={aoFechar}
          acao={apagar}
          perigo
          rotulo={(
            <>
              <Icone nome="trash" tamanho={20} />
              Apagar
            </>
          )}
        />
      )}
    >
      <div className="folha-da-casa">
        <Nota tom="alerta">
          {naoContactar
            ? "A ficha e o histórico apagam-se, e o email e o telemóvel ficam numa lista de não contactar, só como um resumo. A app recusa registá-la à mão; só um pedido dela pelo formulário a traz de volta."
            : "A ficha e o histórico apagam-se, e não há como os recuperar."}
        </Nota>
        <Nota>
          A app não apaga o que está fora dela: os emails enviados, as conversas de WhatsApp e o contacto guardado no
          telemóvel apagam-se à mão.
        </Nota>
        <Recusa razao={razao} />
      </div>
    </Folha>
  );
}
