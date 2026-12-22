import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { useParams } from "react-router-dom";
import { CamposDaEmpresa } from "../componentes/CamposDaEmpresa";
import { Linhas, OuPorPreencher } from "../componentes/Fichas";
import { Nota } from "../componentes/Nota";
import {
  EMPRESA_VAZIA, REPRESENTANTE_VAZIO, nipcEscrito, problemasDaEmpresa, representantesEmFrase, sedeCompleta,
  temProblemas,
} from "../empresas/modelo";
import type { EmpresaEscrita } from "../empresas/modelo";
import { abrirEmpresa, preencherEmpresa, useEmpresaPelaLigacao } from "../empresas/vistaDaEmpresa";
import type { VistaDaEmpresa } from "../empresas/vistaDaEmpresa";
import { Icone } from "../lib/Icone";
import { data } from "../lib/formato";
import { gestoraNaFrase } from "../organizacao/gestora";
import "../app/formulario.css";
import "../app/empresa.css";

/** A ligação dos dados de uma empresa que arrenda (`/empresa/:token`; caderno
 *  `docs/cadernos/2026-11-11-empresa-arrendataria.md`, decisão 4).
 *
 *  Abre sem conta, como a do convite, e com a moldura dela: quem a recebe é
 *  quem trata do arrendamento na empresa. Um formulário só, com os três grupos
 *  do contrato (a empresa, quem assina por ela e o contacto para a renda), e
 *  "Confirmar", que grava pela função pública da base e uma vez só. Depois,
 *  mostra o que ficou, e a gestão é que muda o que for preciso. */
export function Empresa() {
  const { token } = useParams<{ token: string }>();
  const { vista, erro, ler } = useEmpresaPelaLigacao(token);
  const [acabouDeConfirmar, setAcabouDeConfirmar] = useState(false);

  useEffect(() => {
    if (token && vista && !vista.abertaEm && !vista.preenchidaEm) abrirEmpresa(token);
  }, [token, vista]);

  useEffect(() => {
    const antes = document.title;
    document.title = `${vista?.preenchidaEm ? "Dados confirmados" : "Dados da empresa"} · Hooses`;
    return () => { document.title = antes; };
  }, [vista?.preenchidaEm]);

  if (token && vista === undefined) {
    return (
      <Moldura>
        <Cabecalho titulo={erro ? "A ligação não abriu" : "A abrir"}>
          {erro ? `${erro} Tente outra vez daqui a pouco.` : "Um momento."}
        </Cabecalho>
      </Moldura>
    );
  }
  if (!vista || !token) {
    return (
      <Moldura>
        <Cabecalho titulo="Esta ligação não abre nada">
          Pode ter sido trocada por uma nova. Peça à gestão a ligação mais recente.
        </Cabecalho>
      </Moldura>
    );
  }
  if (vista.preenchidaEm) {
    return <Moldura><Confirmacao vista={vista} focar={acabouDeConfirmar} /></Moldura>;
  }
  return (
    <Moldura>
      <Formulario
        key={token}
        token={token}
        vista={vista}
        aoConfirmar={() => { setAcabouDeConfirmar(true); ler(); }}
      />
    </Moldura>
  );
}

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

function Cabecalho({ titulo, children, focar = false }: { titulo: string; children?: ReactNode; focar?: boolean }) {
  const h1 = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (focar) h1.current?.focus(); }, [focar]);
  return (
    <div className="convite__cabecalho">
      <p className="o-overline">Arrendamento pela empresa</p>
      <h1 ref={h1} className="titulo" tabIndex={-1}>{titulo}</h1>
      {children && <p className="subtitulo">{children}</p>}
    </div>
  );
}

/** "o Quarto 4 do Barreiro T4, a partir de 1 Dez 2026": os arrendamentos que a
 *  empresa tem por assinar, numa frase. */
function arrendamentosEmFrase(v: VistaDaEmpresa): string | null {
  if (v.arrendamentos.length === 0) return null;
  const partes = v.arrendamentos.map((a) => {
    const onde = a.tipo === "casa" ? `a casa ${a.casa}` : `o ${a.unidade} da ${a.casa}`;
    return a.inicio ? `${onde}, a partir de ${data(`${a.inicio}T12:00`)}` : onde;
  });
  return partes.length === 1 ? partes[0] : `${partes.slice(0, -1).join("; ")} e ${partes[partes.length - 1]}`;
}

function escritaDaVista(v: VistaDaEmpresa): EmpresaEscrita {
  const d = v.dados;
  return {
    ...EMPRESA_VAZIA,
    firma: d.firma,
    nipc: d.nipc ? nipcEscrito(d.nipc) : "",
    sede: d.sede,
    codigoPostal: d.codigoPostal,
    localidade: d.localidade,
    certidaoPermanente: d.certidaoPermanente,
    representantes: d.representantes.length > 0
      ? d.representantes.map((r) => ({
        nome: r.nome, qualidade: r.qualidade, documentoTipo: r.documento?.tipo ?? "",
        documentoNumero: r.documento?.numero ?? "", documentoValidade: r.documento?.validade ?? "",
      }))
      : [REPRESENTANTE_VAZIO],
    contactoNome: d.contactoNome,
    email: d.email,
    telefone: d.telefone,
  };
}

const TODOS = ["firma", "nipc", "sede", "codigoPostal", "localidade", "certidaoPermanente", "representantes",
  "contactoNome", "email", "telefone"];

function Formulario({ token, vista, aoConfirmar }: { token: string; vista: VistaDaEmpresa; aoConfirmar: () => void }) {
  const id = useId();
  const forma = useRef<HTMLFormElement>(null);
  const [escrita, setEscrita] = useState<EmpresaEscrita>(() => escritaDaVista(vista));
  const [vistos, setVistos] = useState<ReadonlySet<string>>(new Set());
  const [autorizo, setAutorizo] = useState(false);
  const [tentou, setTentou] = useState(false);
  const [recusa, setRecusa] = useState("");
  const [aConfirmar, setAConfirmar] = useState(false);

  const problemas = problemasDaEmpresa(escrita, { completa: true });
  const quemGere = gestoraNaFrase(vista.gestora);
  const onde = arrendamentosEmFrase(vista);

  const ver = (campo: string) => setVistos((v) => (v.has(campo) ? v : new Set(v).add(campo)));
  const mudar = (parte: Partial<EmpresaEscrita>) => { setEscrita((e) => ({ ...e, ...parte })); setRecusa(""); };

  async function confirmar(evento: FormEvent) {
    evento.preventDefault();
    if (aConfirmar) return;
    setTentou(true);
    setVistos(new Set([...TODOS, ...escrita.representantes.map((_, i) => `representante-${i}`)]));
    if (temProblemas(problemas) || !autorizo) {
      requestAnimationFrame(() => forma.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    setAConfirmar(true);
    const feito = await preencherEmpresa(token, escrita);
    setAConfirmar(false);
    if (!feito.ok) { setRecusa(feito.razao); return; }
    aoConfirmar();
  }

  return (
    <>
      <Cabecalho titulo={`Os dados de ${vista.dados.firma || "a empresa"}`}>
        {onde
          ? `Para o contrato de arrendamento de ${onde}. A empresa é a arrendatária, e quem lá vai morar recebe a sua própria ligação.`
          : "Para os contratos de arrendamento que a empresa vai assinar. Quem lá vai morar recebe a sua própria ligação."}
      </Cabecalho>

      <form ref={forma} className="o-card convite__cartao" noValidate onSubmit={confirmar}>
        <div className="o-card__body convite__campos">
          <Nota>
            Escreva os dados como estão na certidão permanente: são os que o contrato escreve. Os documentos dos
            representantes são opcionais.
          </Nota>
          <CamposDaEmpresa
            id={id}
            escrita={escrita}
            problemas={problemas}
            vistos={vistos}
            completa
            mudar={mudar}
            ver={ver}
          />
          <div className="convite__autorizacao">
            <label className="o-choice convite__escolha">
              <input
                type="checkbox"
                checked={autorizo}
                aria-invalid={tentou && !autorizo ? true : undefined}
                onChange={(e) => setAutorizo(e.target.checked)}
              />
              <span className="o-choice__box" />
              <span className="o-choice__text">
                <span>
                  Confirmo que estes dados estão certos e que quem assina pela empresa sabe que os seus dados entram no
                  contrato, tratados por quem gere a casa{quemGere ? ` (${quemGere})` : ""} e pelo senhorio.
                </span>
              </span>
            </label>
            {tentou && !autorizo && (
              <p className="o-field__error">
                <Icone nome="alertCircle" tamanho={16} />
                <span>Para confirmar, marque a declaração.</span>
              </p>
            )}
          </div>
          {recusa && <Nota tom="alerta">{recusa}</Nota>}
        </div>
        <div className="o-card__foot convite__acoes">
          <button type="submit" className="o-btn o-btn--primary" disabled={aConfirmar}>
            {aConfirmar ? "A confirmar…" : "Confirmar os dados"}
          </button>
        </div>
      </form>
    </>
  );
}

function Confirmacao({ vista, focar }: { vista: VistaDaEmpresa; focar: boolean }) {
  const d = vista.dados;
  const { gestora } = vista;
  return (
    <>
      <Cabecalho titulo="Os dados chegaram à gestão" focar={focar}>
        A gestão prepara o contrato com eles e manda-o para assinar. Para mudar alguma coisa, fale com ela.
      </Cabecalho>
      <section className="o-card convite__cartao" aria-label="Os dados confirmados">
        <div className="o-card__body">
          <Linhas
            linhas={[
              { rotulo: "Firma", valor: d.firma },
              { rotulo: "NIPC", valor: <OuPorPreencher valor={d.nipc ? nipcEscrito(d.nipc) : null} /> },
              { rotulo: "Sede", valor: <OuPorPreencher valor={sedeCompleta({ sede: d.sede, codigoPostal: d.codigoPostal, localidade: d.localidade })} /> },
              { rotulo: "Assina", valor: <OuPorPreencher valor={representantesEmFrase(d)} /> },
              { rotulo: "Contacto", valor: [d.contactoNome, d.email, d.telefone].filter(Boolean).join(" · ") },
            ]}
          />
          {gestora.email && (
            <Nota>
              Para corrigir os dados, escreva a <a href={`mailto:${gestora.email}`}>{gestora.email}</a>.
            </Nota>
          )}
        </div>
      </section>
    </>
  );
}
