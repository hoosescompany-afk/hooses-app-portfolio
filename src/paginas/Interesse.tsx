import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { CampoDoFormulario, ErroDoCampo } from "../componentes/CampoDoFormulario";
import { Nota } from "../componentes/Nota";
import {
  CANAIS, ESCRITO_VAZIO, NOMES_DA_DURACAO, NOMES_DA_OCUPACAO, NOMES_DA_PROCURA, NOMES_DOS_CANAIS,
  fraseDoConsentimento, pedidoDoEscrito, problemasDoInteressado,
} from "../interessados/modelo";
import type { Duracao, InteressadoEscrito, Ocupacao, Procura, ProblemasDoInteressado } from "../interessados/modelo";
import {
  confirmarInteresse, pedirEmailDaConfirmacao, registarInteresse, sairDoInteresse, useInteressePelaChave,
  usePedidoPeloToken, useQuemSai,
} from "../interessados/vistaPublica";
import type { CasaDoFormulario, GestoraDoFormulario, VistaDoInteresse } from "../interessados/vistaPublica";
import { isoEmLisboa } from "../lib/formato";
import "../app/formulario.css";
import "../app/interesse.css";

/** As páginas sem conta dos interessados (caderno
 *  `docs/cadernos/2026-11-18-interessados.md`, decisões 3 a 9 e 19), com a
 *  moldura do convite e da empresa: o formulário de uma ligação
 *  (`/interesse/:chave`), a confirmação do email (`/interesse/confirmar/:token`)
 *  e a saída (`/interesse/sair/:token`). Carregam à parte, fora das guardas, e
 *  não se indexam (o `vercel.json` di-lo a todas). */

const hojeEmLisboa = () => isoEmLisboa(new Date()).slice(0, 10);

function Moldura({ children }: { children: ReactNode }) {
  return (
    <div className="convite">
      <header className="convite__topo">
        <img className="convite__marca" src="/marca/logotipo-indigo.svg" alt="Hooses" />
      </header>
      <main className="convite__conteudo">{children}</main>
    </div>
  );
}

function Cabecalho({ titulo, children, focar = false, etiqueta = "O seu pedido" }: {
  titulo: string;
  children?: ReactNode;
  focar?: boolean;
  etiqueta?: string;
}) {
  const h1 = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (focar) h1.current?.focus(); }, [focar]);
  return (
    <div className="convite__cabecalho">
      <p className="o-overline">{etiqueta}</p>
      <h1 ref={h1} className="titulo" tabIndex={-1}>{titulo}</h1>
      {children && <p className="subtitulo">{children}</p>}
    </div>
  );
}

function useTitulo(titulo: string) {
  useEffect(() => {
    const antes = document.title;
    document.title = `${titulo} · Hooses`;
    return () => { document.title = antes; };
  }, [titulo]);
}

/** Enquanto se pergunta à base, ou quando ela não respondeu. */
function AAbrir({ erro, ler }: { erro: string | null; ler: () => void }) {
  return (
    <Moldura>
      <Cabecalho titulo={erro ? "A ligação não abriu" : "A abrir"}>
        {erro ? `${erro}` : "Um momento."}
      </Cabecalho>
      {erro && (
        <div className="convite__acoes">
          <button type="button" className="o-btn o-btn--secondary" onClick={ler}>Tentar outra vez</button>
        </div>
      )}
    </Moldura>
  );
}

/* --- 1. O formulário ------------------------------------------------------------ */

export function Interesse() {
  const { chave } = useParams<{ chave: string }>();
  const { valor: vista, erro, ler } = useInteressePelaChave(chave);
  const [enviado, setEnviado] = useState(false);
  useTitulo(enviado ? "Abra o seu email" : "Pedir um quarto");

  if (vista === undefined) return <AAbrir erro={erro} ler={ler} />;
  if (!vista) {
    return (
      <Moldura>
        <Cabecalho titulo="Esta ligação não abre nenhum formulário">
          Confirme se a copiou inteira, ou peça a quem lha deu a ligação certa.
        </Cabecalho>
      </Moldura>
    );
  }
  if (vista.estado === "desligada") {
    return (
      <Moldura>
        <Cabecalho titulo="Este formulário já não recebe pedidos">
          Quem gere as casas desligou esta ligação. Peça-lhe a ligação mais recente.
        </Cabecalho>
      </Moldura>
    );
  }
  if (vista.estado === "sem_gestora") {
    return (
      <Moldura>
        <Cabecalho titulo="Este formulário ainda não está pronto">
          Falta a quem gere as casas dizer quem é o responsável pelos seus dados. Fale com quem lhe deu a ligação.
        </Cabecalho>
      </Moldura>
    );
  }
  if (vista.casas.length === 0) {
    return (
      <Moldura>
        <Cabecalho titulo="Ainda não há casas neste formulário">
          Fale com quem lhe deu a ligação.
        </Cabecalho>
      </Moldura>
    );
  }
  if (enviado) {
    return (
      <Moldura>
        <Cabecalho titulo="Abra o seu email" focar>
          Mandámos-lhe um email: abra a ligação para o pedido seguir. Se não o vir daqui a uns minutos, procure no
          correio não desejado. A ligação vale 7 dias.
        </Cabecalho>
      </Moldura>
    );
  }
  return (
    <Moldura>
      <Formulario chave={chave ?? ""} vista={vista} aoEnviar={() => setEnviado(true)} />
    </Moldura>
  );
}

type Aberta = Extract<VistaDoInteresse, { estado: "aberta" }>;
/** Os erros de quem vem consigo dizem-se junto do campo de cada um: o modelo
 *  junta-os numa chave só (`acompanhante`), e a página separa-os. */
type CampoDoAcompanhante = "acompanhanteNome" | "acompanhanteEmail" | "acompanhanteTelemovel";
type CampoComErro =
  | Exclude<keyof ProblemasDoInteressado, "acompanhante" | "canal">
  | CampoDoAcompanhante
  | "maior"
  | "canais";

const TODOS: CampoComErro[] = [
  "nome", "email", "telemovel", "entrada", "procura", "orcamento", "mensagem",
  "acompanhanteNome", "acompanhanteEmail", "acompanhanteTelemovel", "maior", "canais",
];

const PARTES_DO_ACOMPANHANTE = [
  ["acompanhanteNome", "nome"],
  ["acompanhanteEmail", "email"],
  ["acompanhanteTelemovel", "telemovel"],
] as const;

/** A que campo de quem vem consigo pertence uma frase do modelo ou da base. */
function campoDoAcompanhante(frase: string): CampoDoAcompanhante {
  if (/email/i.test(frase)) return "acompanhanteEmail";
  if (/telemóvel/i.test(frase)) return "acompanhanteTelemovel";
  return "acompanhanteNome";
}

const FALTA_A_IDADE = "Para pedir um quarto tem de ter 18 anos ou mais.";
const FALTAM_OS_CANAIS = "Escolha por onde quer receber os outros quartos.";

/** A que campo pertence uma recusa da base (as frases de
 *  `privado.pedido_arrumado` e da `registar_interesse`), para a dizer junto
 *  dele. As outras vão numa nota. */
function campoDaRecusa(frase: string): CampoComErro | null {
  if (/de quem vem consigo/.test(frase)) return campoDoAcompanhante(frase);
  if (/nome/i.test(frase)) return "nome";
  if (/email/i.test(frase)) return "email";
  if (/telemóvel/i.test(frase)) return "telemovel";
  if (/a partir de quando|Este dia/.test(frase)) return "entrada";
  if (/procura|não arrenda o que escolheu/.test(frase)) return "procura";
  if (/^O valor/.test(frase)) return "orcamento";
  if (/mensagem/i.test(frase)) return "mensagem";
  if (/18 anos/.test(frase)) return "maior";
  if (/por onde quer receber/.test(frase)) return "canais";
  return null;
}

const regimeDaProcura = (p: Procura) => (p === "casa" ? "inteira" : "quartos");

function Formulario({ chave, vista, aoEnviar }: { chave: string; vista: Aberta; aoEnviar: () => void }) {
  const id = useId();
  const forma = useRef<HTMLFormElement>(null);
  const abertoEm = useRef(Date.now());
  const hoje = hojeEmLisboa();
  const { gestora, casas } = vista;

  /* O que esta organização arrenda: as opções da procura saem das casas. */
  const procuras = useMemo<Procura[]>(() => {
    const quartos = casas.some((c) => c.regime === "quartos");
    const inteiras = casas.some((c) => c.regime === "inteira");
    return [...(quartos ? ["quarto", "quarto_casal"] as const : []), ...(inteiras ? ["casa"] as const : [])];
  }, [casas]);

  const [escrito, setEscrito] = useState<InteressadoEscrito>(() => {
    const presa = casas.find((c) => c.id === vista.casaId);
    const procura: "" | Procura = procuras.length === 1 ? procuras[0] : presa?.regime === "inteira" ? "casa" : "";
    return { ...ESCRITO_VAZIO, procura, casas: presa ? [presa.id] : [] };
  });
  const [naoSabeOOrcamento, setNaoSabeOOrcamento] = useState(false);
  const [maior, setMaior] = useState(false);
  const [quer, setQuer] = useState(false);
  const [canais, setCanais] = useState<("email" | "whatsapp")[]>([]);
  const [armadilha, setArmadilha] = useState("");
  const [vistos, setVistos] = useState<ReadonlySet<CampoComErro>>(new Set());
  const [tentou, setTentou] = useState(false);
  const [recusaDaBase, setRecusaDaBase] = useState<{ campo: CampoComErro | null; frase: string } | null>(null);
  const [aEnviar, setAEnviar] = useState(false);
  const [avisoAberto, setAvisoAberto] = useState(false);

  const escritoParaEnviar: InteressadoEscrito = {
    ...escrito,
    orcamento: naoSabeOOrcamento ? "" : escrito.orcamento,
    canal: vista.canal ? "" : escrito.canal,
  };
  const {
    acompanhante: _doAcompanhante, canal: _canal, ...doModelo
  } = problemasDoInteressado(escritoParaEnviar, hoje, { doFormulario: true });
  const problemas: Partial<Record<CampoComErro, string>> = { ...doModelo };
  /* Cada campo de quem vem consigo confere-se sozinho, pelas regras do modelo,
     para o erro de um não esconder o de outro nem cair no campo errado. */
  for (const [campo, parte] of PARTES_DO_ACOMPANHANTE) {
    const so = { nome: "", email: "", telemovel: "", [parte]: escritoParaEnviar.acompanhante[parte] };
    const frase = problemasDoInteressado({ ...escritoParaEnviar, acompanhante: so }, hoje, { doFormulario: true })
      .acompanhante;
    if (frase) problemas[campo] = frase;
  }
  if (!maior) problemas.maior = FALTA_A_IDADE;
  if (quer && canais.length === 0) problemas.canais = FALTAM_OS_CANAIS;
  const temProblemas = Object.keys(problemas).length > 0;

  const erroDe = (campo: CampoComErro): string | null => {
    if (recusaDaBase?.campo === campo) return recusaDaBase.frase;
    return tentou || vistos.has(campo) ? problemas[campo] ?? null : null;
  };
  const ver = (campo: CampoComErro) => setVistos((v) => (v.has(campo) ? v : new Set(v).add(campo)));
  const mudar = (parte: Partial<InteressadoEscrito>) => {
    setEscrito((e) => ({ ...e, ...parte }));
    setRecusaDaBase(null);
  };
  const idDe = (campo: string) => `${id}-${campo}`;

  const comAcompanhante = escrito.procura === "quarto_casal" || escrito.procura === "casa";
  const casasDaProcura = escrito.procura
    ? casas.filter((c) => c.regime === regimeDaProcura(escrito.procura as Procura))
    : casas;
  const presa = casas.find((c) => c.id === vista.casaId);

  function escolherProcura(p: Procura) {
    const regime = regimeDaProcura(p);
    mudar({ procura: p, casas: escrito.casas.filter((c) => casas.find((x) => x.id === c)?.regime === regime) });
  }
  function alternarCasa(c: CasaDoFormulario, marcada: boolean) {
    mudar({ casas: marcada ? [...escrito.casas, c.id] : escrito.casas.filter((x) => x !== c.id) });
  }
  function alternarCanal(canal: "email" | "whatsapp", marcado: boolean) {
    setCanais((cs) => (marcado ? [...cs.filter((c) => c !== canal), canal] : cs.filter((c) => c !== canal)));
    setRecusaDaBase(null);
  }

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (aEnviar) return;
    setTentou(true);
    setVistos(new Set(TODOS));
    if (temProblemas) {
      requestAnimationFrame(() => forma.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    setAEnviar(true);
    const feito = await registarInteresse(chave, pedidoDoEscrito(escritoParaEnviar), {
      maior,
      consentimento: quer,
      canais,
      // A frase que a pessoa leu na caixa, tal e qual: é ela que a base guarda (decisão 5).
      consentimentoTexto: quer ? fraseDoConsentimento(gestora.denominacao, canais) : "",
      armadilha,
      segundos: (Date.now() - abertoEm.current) / 1000,
    });
    setAEnviar(false);
    if (!feito.ok) {
      const campo = feito.daBase ? campoDaRecusa(feito.razao) : null;
      setRecusaDaBase({ campo, frase: feito.razao });
      if (campo) {
        requestAnimationFrame(() => forma.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      }
      return;
    }
    pedirEmailDaConfirmacao(feito.pedido);
    aoEnviar();
  }

  const erroDaProcura = erroDe("procura");
  const erroDaIdade = erroDe("maior");
  const erroDosCanais = erroDe("canais");

  return (
    <>
      <Cabecalho
        etiqueta={gestora.marca}
        titulo={procuras.length === 1 && procuras[0] === "casa" ? "Pedir uma casa" : "Pedir um quarto"}
      >
        {presa
          ? `Diga-nos o que procura em ${presa.nome}. Respondemos pelo email ou pelo telemóvel que escrever.`
          : "Diga-nos o que procura. Respondemos pelo email ou pelo telemóvel que escrever."}
      </Cabecalho>

      <form ref={forma} className="o-card convite__cartao" noValidate onSubmit={enviar}>
        <div className="o-card__body convite__campos">
          <Nota>Os campos sem "opcional" são obrigatórios: sem eles o pedido não segue.</Nota>

          {/* Quem é. */}
          <CampoDoFormulario id={idDe("nome")} rotulo="Nome" erro={erroDe("nome")}>
            {(l) => (
              <input
                {...l} className="o-input" autoComplete="name" autoCapitalize="words" spellCheck={false}
                value={escrito.nome} onChange={(e) => mudar({ nome: e.target.value })} onBlur={() => ver("nome")}
              />
            )}
          </CampoDoFormulario>
          <CampoDoFormulario
            id={idDe("email")} rotulo="Email" erro={erroDe("email")}
            dica="Mandamos-lhe uma ligação para confirmar o pedido."
          >
            {(l) => (
              <input
                {...l} className="o-input" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false}
                value={escrito.email} onChange={(e) => mudar({ email: e.target.value })} onBlur={() => ver("email")}
              />
            )}
          </CampoDoFormulario>
          <CampoDoFormulario
            id={idDe("telemovel")} rotulo="Telemóvel" erro={erroDe("telemovel")}
            dica="Com o indicativo do país, se não for português."
          >
            {(l) => (
              <input
                {...l} className="o-input" type="tel" inputMode="tel" autoComplete="tel"
                value={escrito.telemovel} onChange={(e) => mudar({ telemovel: e.target.value })}
                onBlur={() => ver("telemovel")}
              />
            )}
          </CampoDoFormulario>

          {/* O que procura. */}
          <fieldset className="convite__opcoes">
            <legend className="o-field__label">O que procura</legend>
            {procuras.map((p, i) => (
              <label key={p} className="o-choice o-choice--radio convite__opcao">
                <input
                  type="radio" name={idDe("procura")} id={i === 0 ? idDe("procura") : undefined} value={p}
                  checked={escrito.procura === p}
                  aria-invalid={erroDaProcura ? true : undefined}
                  aria-describedby={erroDaProcura ? `${idDe("procura")}-erro` : undefined}
                  onChange={() => escolherProcura(p)}
                />
                <span className="o-choice__box" />
                <span className="o-choice__text">{NOMES_DA_PROCURA[p]}</span>
              </label>
            ))}
            {erroDaProcura && <ErroDoCampo id={`${idDe("procura")}-erro`}>{erroDaProcura}</ErroDoCampo>}
          </fieldset>

          {comAcompanhante && (
            <div className="interesse__grupo" role="group" aria-labelledby={idDe("acompanhante-titulo")}>
              <p className="o-overline" id={idDe("acompanhante-titulo")}>Quem vem consigo</p>
              <CampoDoFormulario
                id={idDe("acompanhante-nome")} rotulo="Nome" opcional erro={erroDe("acompanhanteNome")}
              >
                {(l) => (
                  <input
                    {...l} className="o-input" autoComplete="off" autoCapitalize="words" spellCheck={false}
                    value={escrito.acompanhante.nome}
                    onChange={(e) => mudar({ acompanhante: { ...escrito.acompanhante, nome: e.target.value } })}
                    onBlur={() => ver("acompanhanteNome")}
                  />
                )}
              </CampoDoFormulario>
              <CampoDoFormulario
                id={idDe("acompanhante-email")} rotulo="Email" opcional erro={erroDe("acompanhanteEmail")}
              >
                {(l) => (
                  <input
                    {...l} className="o-input" type="email" autoComplete="off" autoCapitalize="none" spellCheck={false}
                    value={escrito.acompanhante.email}
                    onChange={(e) => mudar({ acompanhante: { ...escrito.acompanhante, email: e.target.value } })}
                    onBlur={() => ver("acompanhanteEmail")}
                  />
                )}
              </CampoDoFormulario>
              <CampoDoFormulario
                id={idDe("acompanhante-telemovel")} rotulo="Telemóvel" opcional erro={erroDe("acompanhanteTelemovel")}
              >
                {(l) => (
                  <input
                    {...l} className="o-input" type="tel" inputMode="tel" autoComplete="off"
                    value={escrito.acompanhante.telemovel}
                    onChange={(e) => mudar({ acompanhante: { ...escrito.acompanhante, telemovel: e.target.value } })}
                    onBlur={() => ver("acompanhanteTelemovel")}
                  />
                )}
              </CampoDoFormulario>
            </div>
          )}

          {/* Quando e por quanto tempo. */}
          <div>
            <CampoDoFormulario id={idDe("entrada")} rotulo="A partir de quando" erro={erroDe("entrada")}>
              {(l) => (
                <input
                  {...l} className="o-input" type="date" autoComplete="off" min={hoje}
                  disabled={escrito.maisCedo}
                  value={escrito.maisCedo ? "" : escrito.entrada}
                  onChange={(e) => mudar({ entrada: e.target.value })} onBlur={() => ver("entrada")}
                />
              )}
            </CampoDoFormulario>
            <label className="o-choice interesse__alternativa">
              <input
                type="checkbox" checked={escrito.maisCedo}
                onChange={(e) => { mudar({ maisCedo: e.target.checked }); ver("entrada"); }}
              />
              <span className="o-choice__box" />
              <span className="o-choice__text">O mais cedo possível</span>
            </label>
          </div>

          <OpcoesCurtas
            legenda="Por quanto tempo, mais ou menos" nome={idDe("duracao")}
            opcoes={Object.entries(NOMES_DA_DURACAO) as [Duracao, string][]}
            valor={escrito.duracao} aoEscolher={(duracao) => mudar({ duracao })}
          />

          {/* O dinheiro e as casas. */}
          <div>
            <CampoDoFormulario
              id={idDe("orcamento")} rotulo="Até quanto pode pagar por mês, tudo incluído" opcional
              erro={naoSabeOOrcamento ? null : erroDe("orcamento")} dica="Em euros."
            >
              {(l) => (
                <input
                  {...l} className="o-input" inputMode="decimal" autoComplete="off"
                  disabled={naoSabeOOrcamento}
                  value={naoSabeOOrcamento ? "" : escrito.orcamento}
                  onChange={(e) => mudar({ orcamento: e.target.value })} onBlur={() => ver("orcamento")}
                />
              )}
            </CampoDoFormulario>
            <label className="o-choice interesse__alternativa">
              <input
                type="checkbox" checked={naoSabeOOrcamento}
                onChange={(e) => { setNaoSabeOOrcamento(e.target.checked); setRecusaDaBase(null); }}
              />
              <span className="o-choice__box" />
              <span className="o-choice__text">Ainda não sei</span>
            </label>
          </div>

          <fieldset className="convite__opcoes">
            <legend className="o-field__label">
              As casas que lhe interessam<span className="campo__opcional">opcional</span>
            </legend>
            <label className="o-choice convite__opcao">
              <input
                type="checkbox" checked={escrito.casas.length === 0}
                onChange={(e) => { if (e.target.checked) mudar({ casas: [] }); }}
              />
              <span className="o-choice__box" />
              <span className="o-choice__text">Qualquer uma</span>
            </label>
            {casasDaProcura.map((c) => (
              <label key={c.id} className="o-choice convite__opcao">
                <input
                  type="checkbox" checked={escrito.casas.includes(c.id)}
                  onChange={(e) => alternarCasa(c, e.target.checked)}
                />
                <span className="o-choice__box" />
                <span className="o-choice__text">
                  <span>{c.nome}</span>
                  {c.localidade && <span className="o-choice__desc">{c.localidade}</span>}
                </span>
              </label>
            ))}
          </fieldset>

          {/* Quem é, mais um pouco. */}
          <OpcoesCurtas
            legenda="Estuda ou trabalha" nome={idDe("ocupacao")}
            opcoes={Object.entries(NOMES_DA_OCUPACAO) as [Ocupacao, string][]}
            valor={escrito.ocupacao} aoEscolher={(ocupacao) => mudar({ ocupacao })}
          />

          {!vista.canal && (
            <CampoDoFormulario id={idDe("canal")} rotulo="Como soube de nós" opcional>
              {(l) => (
                <span className="o-select-wrap">
                  <select
                    {...l} className="o-select" autoComplete="off" value={escrito.canal}
                    onChange={(e) => mudar({ canal: e.target.value as InteressadoEscrito["canal"] })}
                  >
                    <option value="">Escolha</option>
                    {CANAIS.map((c) => <option key={c} value={c}>{NOMES_DOS_CANAIS[c]}</option>)}
                  </select>
                </span>
              )}
            </CampoDoFormulario>
          )}

          <CampoDoFormulario
            id={idDe("mensagem")} rotulo="Uma mensagem" opcional erro={erroDe("mensagem")}
            dica="Não escreva dados de saúde, religião ou origem: não são precisos para lhe arranjar um quarto."
          >
            {(l) => (
              <textarea
                {...l} className="o-textarea" rows={4} maxLength={2000}
                value={escrito.mensagem} onChange={(e) => mudar({ mensagem: e.target.value })}
                onBlur={() => ver("mensagem")}
              />
            )}
          </CampoDoFormulario>

          {/* O campo que só um robô preenche. */}
          <div className="interesse__armadilha" aria-hidden="true">
            <label htmlFor={idDe("sitio")}>Sítio na internet</label>
            <input
              id={idDe("sitio")} name="sitio" type="text" tabIndex={-1} autoComplete="off"
              value={armadilha} onChange={(e) => setArmadilha(e.target.value)}
            />
          </div>

          {/* A idade e o consentimento. */}
          <div className="convite__autorizacao">
            <div>
              <label className="o-choice convite__escolha">
                <input
                  type="checkbox" id={idDe("maior")} checked={maior}
                  aria-invalid={erroDaIdade ? true : undefined}
                  aria-describedby={erroDaIdade ? `${idDe("maior")}-erro` : undefined}
                  onChange={(e) => { setMaior(e.target.checked); setRecusaDaBase(null); }}
                />
                <span className="o-choice__box" />
                <span className="o-choice__text">Tenho 18 anos ou mais.</span>
              </label>
              {erroDaIdade && <ErroDoCampo id={`${idDe("maior")}-erro`}>{erroDaIdade}</ErroDoCampo>}
            </div>

            <label className="o-choice convite__escolha">
              <input
                type="checkbox" checked={quer}
                onChange={(e) => { setQuer(e.target.checked); setRecusaDaBase(null); }}
              />
              <span className="o-choice__box" />
              <span className="o-choice__text">
                <span>
                  {canais.length > 0
                    ? fraseDoConsentimento(gestora.denominacao, canais)
                    : `Aceito que ${gestora.denominacao} me envie outros quartos disponíveis durante 12 meses.`}
                </span>
                <span className="o-choice__desc">
                  Opcional. Pode retirar este consentimento quando quiser. Se antes pediu para deixar de receber
                  mensagens, só com ela volta a receber outros quartos.
                </span>
              </span>
            </label>
            {quer && (
              <fieldset className="convite__opcoes interesse__grupo">
                <legend className="o-field__label">Por onde</legend>
                {(["email", "whatsapp"] as const).map((c, i) => (
                  <label key={c} className="o-choice convite__opcao">
                    <input
                      type="checkbox" id={i === 0 ? idDe("canais") : undefined} checked={canais.includes(c)}
                      aria-invalid={erroDosCanais ? true : undefined}
                      aria-describedby={erroDosCanais ? `${idDe("canais")}-erro` : undefined}
                      onChange={(e) => alternarCanal(c, e.target.checked)}
                    />
                    <span className="o-choice__box" />
                    <span className="o-choice__text">{c === "email" ? "Por email" : "Por WhatsApp"}</span>
                  </label>
                ))}
                {erroDosCanais && <ErroDoCampo id={`${idDe("canais")}-erro`}>{erroDosCanais}</ErroDoCampo>}
              </fieldset>
            )}
          </div>

          <Informacao
            gestora={gestora} aberto={avisoAberto} alternar={() => setAvisoAberto((a) => !a)}
            idDoAviso={idDe("aviso")}
          />

          {recusaDaBase && !recusaDaBase.campo && <Nota tom="alerta">{recusaDaBase.frase}</Nota>}
        </div>
        <div className="o-card__foot convite__acoes">
          <button type="submit" className="o-btn o-btn--primary" disabled={aEnviar}>
            {aEnviar ? "A enviar…" : "Enviar o pedido"}
          </button>
        </div>
      </form>
    </>
  );
}

/** Um grupo de opções curtas e opcionais, que se pode deixar por escolher. */
function OpcoesCurtas<T extends string>({ legenda, nome, opcoes, valor, aoEscolher }: {
  legenda: string;
  nome: string;
  opcoes: [T, string][];
  valor: "" | T;
  aoEscolher: (v: "" | T) => void;
}) {
  return (
    <fieldset className="convite__opcoes interesse__opcoes-curtas">
      <legend className="o-field__label">{legenda}<span className="campo__opcional">opcional</span></legend>
      {opcoes.map(([v, rotulo]) => (
        <label key={v} className="o-choice o-choice--radio convite__opcao">
          <input
            type="radio" name={nome} value={v} checked={valor === v}
            onChange={() => aoEscolher(v)}
            /* Carregar outra vez na escolhida tira-a: o campo é opcional. */
            onClick={() => { if (valor === v) aoEscolher(""); }}
          />
          <span className="o-choice__box" />
          <span className="o-choice__text">{rotulo}</span>
        </label>
      ))}
    </fieldset>
  );
}

/** A informação do art. 13.º do RGPD, curta, antes do botão (decisão 6), e o
 *  aviso completo na mesma página, montados dos dados da gestora. Os prazos são
 *  os da decisão 26. */
function Informacao({ gestora, aberto, alternar, idDoAviso }: {
  gestora: GestoraDoFormulario;
  aberto: boolean;
  alternar: () => void;
  idDoAviso: string;
}) {
  const contactos = [gestora.email, gestora.telefone].filter(Boolean).join(", ");
  const quem = gestora.marca && gestora.marca !== gestora.denominacao
    ? `${gestora.denominacao} (${gestora.marca})`
    : gestora.denominacao;
  return (
    <section className="interesse__informacao" aria-label="Os seus dados">
      <p>
        Quem trata os seus dados é {quem}, que pode contactar por {contactos}. Servem para responder a este pedido —
        dizer que quartos há e marcar uma visita —, porque é a pessoa que o pede; e, só se marcar a caixa de cima,
        para lhe enviar outros quartos durante 12 meses. Guardam-se 90 dias desde o seu último contacto, ou 12 meses
        se marcar essa caixa; um pedido que não confirme pelo email apaga-se ao fim de 7 dias. A Hooses, que faz esta
        app, e os fornecedores dela tratam-nos por conta de {gestora.marca}; e, quando lhe escrevem por WhatsApp, a
        Meta, que o faz chegar. Alguns destes fornecedores são dos Estados Unidos. Pode pedir para os ver, corrigir ou
        apagar, retirar o consentimento e queixar-se à CNPD.
      </p>
      <button
        type="button" className="o-btn o-btn--ghost o-btn--sm interesse__abrir-aviso"
        aria-expanded={aberto} aria-controls={idDoAviso} onClick={alternar}
      >
        {aberto ? "Esconder o aviso completo" : "Ler o aviso completo"}
      </button>
      {aberto && (
        <div className="interesse__aviso" id={idDoAviso}>
          <h2>Quem é o responsável</h2>
          <p>
            {quem}, que gere as casas. Para qualquer pedido sobre os seus dados: {contactos}.
          </p>
          <h2>Que dados e para quê</h2>
          <p>
            Os que escreve neste formulário: o nome, o email, o telemóvel, o que procura, a partir de quando e por
            quanto tempo, até quanto pode pagar, as casas que lhe interessam, se estuda ou trabalha, a mensagem e,
            se a der, a pessoa que vem consigo. Servem para lhe responder, dizer que quartos há, marcar uma visita e,
            se ficar com um, preparar o contrato.
          </p>
          <h2>Com que fundamento</h2>
          <ul>
            <li>
              Responder ao seu pedido é uma diligência antes de um contrato, feita a seu pedido (art. 6.º, n.º 1, al.
              b), do RGPD).
            </li>
            <li>
              Enviar-lhe outros quartos nos 12 meses seguintes só com o seu consentimento (art. 6.º, n.º 1, al. a)),
              pelos canais que escolher. Pode retirá-lo quando quiser, sem que isso afecte o que já se fez.
            </li>
          </ul>
          <h2>Quanto tempo</h2>
          <ul>
            <li>Um pedido que não confirme pelo email apaga-se ao fim de 7 dias.</li>
            <li>Com o consentimento, 12 meses desde o último contacto que partiu de si; sem ele, 90 dias.</li>
            <li>Se desistir, 30 dias depois; se ficar com um quarto, 30 dias depois de o contrato começar.</li>
            <li>Se pedir para sair, no momento.</li>
          </ul>
          <h2>Quem mais os trata</h2>
          <p>
            A Hooses, que faz esta app, trata-os por conta de {gestora.marca}, com os seus fornecedores: o Supabase,
            onde se guardam, em Frankfurt; a Resend, que manda os emails da app; e a Vercel, que serve a app.
          </p>
          <p>
            Quem gere as casas responde-lhe pelo seu próprio correio, e o fornecedor desse correio trata o seu email
            e as mensagens. Se escolher o WhatsApp, ou se lhe escreverem por ele, a Meta, que o gere, trata o seu
            número e os dados de cada mensagem (quando e a quem); o que se escreve vai cifrado, e a Meta não o lê.
            Fora destes, só quem gere as casas os lê.
          </p>
          <h2>Fora da União Europeia</h2>
          <p>
            A Resend, a Vercel e a Meta são empresas dos Estados Unidos, e podem tratar os seus dados lá. Fazem-no ao
            abrigo de uma decisão de adequação da Comissão Europeia (o Quadro de Privacidade de Dados UE-EUA) ou das
            cláusulas contratuais-tipo da Comissão. Para saber o que vale para o correio de quem gere as casas,
            escreva a {gestora.email}.
          </p>
          <h2>Os seus direitos</h2>
          <p>
            Pode pedir para ver os seus dados, corrigi-los, apagá-los, limitar ou opor-se ao que se faz com eles e
            levá-los consigo, escrevendo a {gestora.email}. Todas as mensagens que receber acabam com uma ligação para
            deixar de as receber e apagar os seus dados. Pode também queixar-se à Comissão Nacional de Protecção de
            Dados (CNPD, www.cnpd.pt).
          </p>
          <p>
            Sobre a app em si, leia a <Link to="/privacidade#interessados">política de privacidade da Hooses</Link>.
          </p>
        </div>
      )}
    </section>
  );
}

/* --- 2. A confirmação do email ----------------------------------------------------- */

/** Confirma-se com um botão, e não ao abrir: os leitores de ligações do correio
 *  abrem-nas sozinhos, e confirmavam pedidos que ninguém confirmou. */
export function ConfirmarInteresse() {
  const { token } = useParams<{ token: string }>();
  const { valor: pedido, erro, ler } = usePedidoPeloToken(token);
  const [resultado, setResultado] = useState<{ estado: "confirmado" | "caducado" | "nao_existe"; gestora: string } | null>(null);
  const [recusa, setRecusa] = useState("");
  const [aConfirmar, setAConfirmar] = useState(false);
  const estado = resultado?.estado ?? pedido?.estado;
  useTitulo(estado === "confirmado" ? "Pedido confirmado" : "Confirmar o pedido");

  if (!resultado && pedido === undefined) return <AAbrir erro={erro} ler={ler} />;
  if (!estado || estado === "nao_existe") {
    return (
      <Moldura>
        <Cabecalho titulo="Esta ligação não confirma nenhum pedido">
          Confirme se a copiou inteira do email. Se o pedido tem mais de 7 dias, apagou-se: faça-o outra vez pela
          ligação que lhe deram.
        </Cabecalho>
      </Moldura>
    );
  }
  if (estado === "caducado") {
    return (
      <Moldura>
        <Cabecalho titulo="A ligação já não vale">
          Os pedidos por confirmar apagam-se ao fim de 7 dias. Faça o pedido outra vez pela ligação que lhe deram.
        </Cabecalho>
      </Moldura>
    );
  }
  const gestora = resultado?.gestora || pedido?.gestora || "";
  if (estado === "confirmado") {
    return (
      <Moldura>
        <Cabecalho titulo="O pedido seguiu" focar={!!resultado}>
          {gestora ? `${gestora} já o tem` : "Quem gere as casas já o tem"}, e responde-lhe pelo email ou pelo
          telemóvel que escreveu.
        </Cabecalho>
      </Moldura>
    );
  }

  async function confirmar() {
    if (!token || aConfirmar) return;
    setAConfirmar(true);
    setRecusa("");
    const feito = await confirmarInteresse(token);
    setAConfirmar(false);
    if (!feito.ok) { setRecusa(feito.razao); return; }
    setResultado({ estado: feito.estado, gestora: feito.gestora });
  }

  return (
    <Moldura>
      <Cabecalho titulo={pedido?.nome ? `${pedido.nome}, falta um passo` : "Falta um passo"}>
        {`Confirme o pedido para ${gestora || "quem gere as casas"} o receber.`}
      </Cabecalho>
      {recusa && <Nota tom="alerta">{recusa}</Nota>}
      <div className="convite__acoes">
        <button type="button" className="o-btn o-btn--primary" disabled={aConfirmar} onClick={confirmar}>
          {aConfirmar ? "A confirmar…" : "Confirmar o pedido"}
        </button>
      </div>
    </Moldura>
  );
}

/* --- 3. A saída ------------------------------------------------------------- */

/** Como se volta depois de sair (decisão 19): o resumo do email e do telemóvel
 *  fica na lista de não contactar. Um pedido novo, confirmado pelo email, segue
 *  sempre (a base, `registar_interesse`, achado 8 da revisão); só com a caixa
 *  dos outros quartos marcada a pessoa sai da lista. */
const PARA_VOLTAR =
  "Se um dia quiser outro quarto, basta fazer um pedido novo pelo formulário e confirmá-lo no email.";

/** A ligação que acaba todas as mensagens (decisão 19): apaga o interessado e o
 *  histórico com um botão, e não ao abrir, pela mesma razão da confirmação. */
export function SairDoInteresse() {
  const { token } = useParams<{ token: string }>();
  const { valor: quem, erro, ler } = useQuemSai(token);
  const [saiu, setSaiu] = useState<{ gestora: string } | null>(null);
  const [recusa, setRecusa] = useState("");
  const [aApagar, setAApagar] = useState(false);
  useTitulo(saiu ? "Dados apagados" : "Deixar de receber mensagens");

  if (saiu) {
    return (
      <Moldura>
        <Cabecalho titulo="Os seus dados foram apagados" focar>
          {`${saiu.gestora || "Quem gere as casas"} já não tem o seu pedido nem o que se passou com ele, e não lhe volta a escrever pela app.`}
        </Cabecalho>
        <Nota>
          A app não apaga o que está fora dela: os emails que já recebeu, as conversas de WhatsApp e o contacto que
          alguém tenha guardado no telemóvel. Para esses, escreva a quem gere as casas.
        </Nota>
        <Nota>{PARA_VOLTAR}</Nota>
      </Moldura>
    );
  }
  if (quem === undefined) return <AAbrir erro={erro} ler={ler} />;
  if (!quem) {
    return (
      <Moldura>
        <Cabecalho titulo="Esta ligação já não tem dados">
          Os seus dados já não estão na app, ou a ligação não está inteira. Confirme se a copiou toda da mensagem.
        </Cabecalho>
      </Moldura>
    );
  }

  async function apagar() {
    if (!token || aApagar) return;
    setAApagar(true);
    setRecusa("");
    const feito = await sairDoInteresse(token);
    setAApagar(false);
    if (!feito.ok) { setRecusa(feito.razao); return; }
    if (!feito.saiu) { ler(); return; }
    setSaiu({ gestora: feito.gestora || quem?.gestora || "" });
  }

  const gestora = quem.gestora || "quem gere as casas";
  return (
    <Moldura>
      <Cabecalho titulo={quem.nome ? `${quem.nome}, quer deixar de receber mensagens?` : "Deixar de receber mensagens"}>
        {`Apaga o seu pedido a ${gestora} e tudo o que se passou com ele. Fica só um resumo do seu email e do seu telemóvel, que não se lê, para não lhe voltarem a escrever.`}
      </Cabecalho>
      <Nota>
        A app não apaga o que está fora dela: os emails que já recebeu, as conversas de WhatsApp e o contacto que alguém
        tenha guardado no telemóvel.
      </Nota>
      <Nota>{PARA_VOLTAR}</Nota>
      {recusa && <Nota tom="alerta">{recusa}</Nota>}
      <div className="convite__acoes">
        <button type="button" className="o-btn o-btn--primary" disabled={aApagar} onClick={apagar}>
          {aApagar ? "A apagar…" : "Apagar os meus dados"}
        </button>
      </div>
    </Moldura>
  );
}
