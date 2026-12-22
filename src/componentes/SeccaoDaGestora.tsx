import { useId, useRef, useState } from "react";
import { Folha } from "./Folha";
import { Nota } from "./Nota";
import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { CampoDoFormulario } from "./CampoDoFormulario";
import { Linhas, OuPorPreencher } from "./Fichas";
import { Icone } from "../lib/Icone";
import {
  NATUREZAS, definirGestora, emFaltaNaGestora, emFrase, problemasDaGestora, rotulosDaGestora, useGestora,
} from "../organizacao/gestora";
import type { CampoDaGestora, Gestora, GestoraEscrita } from "../organizacao/gestora";
import "../app/editar-casa.css";
import "../app/folhas-da-casa.css";

/** A entidade gestora nas Definições: quem gere as casas por conta dos
 *  proprietários — uma empresa ou um prestador independente —, como os contratos
 *  de casa inteira e o regulamento a escrevem, e quem fala pela gestão aos
 *  residentes (`organizacao/gestora.ts`). À cabeça da página: é a identidade da
 *  organização, e sem ela nenhum contrato segue para assinatura.
 *
 *  O cartão das outras secções, que não se eleva: as linhas, com "Por
 *  preencher" no que falta, uma nota que diz onde cada coisa aparece e o que
 *  falta, e o "Editar", que abre a folha; a frase do que se fez fica por cima. */
export function SeccaoDaGestora() {
  const gestora = useGestora();
  const [aberta, setAberta] = useState(false);
  const [feito, setFeito] = useState<string | null>(null);
  const r = rotulosDaGestora(gestora.natureza);
  const faltam = emFaltaNaGestora(gestora);
  const natureza = NATUREZAS.find((n) => n.id === gestora.natureza)?.nome ?? null;

  return (
    <section className="o-card definicoes__seccao" id="gestora" aria-labelledby="gestora-titulo">
      <div className="o-card__body">
        <h2 className="o-overline" id="gestora-titulo">Entidade gestora</h2>
        <p className="definicoes__explica">
          Quem gere as casas por conta dos proprietários: uma empresa ou um prestador independente. Os contratos de casa
          inteira identificam-na, o regulamento de todas as casas escreve o nome comercial e os contactos, e os
          residentes vêem quem fala pela gestão no grupo da casa.
        </p>

        {/* Viva desde o princípio, para cada frase se ouvir quando muda. */}
        <div role="status" className="percurso__feito">
          {feito && (
            <p className="percurso__frase">
              <Icone nome="info" tamanho={16} />
              <span>{feito}</span>
            </p>
          )}
        </div>

        <Linhas
          linhas={[
            { rotulo: r.natureza, valor: <OuPorPreencher valor={natureza} /> },
            { rotulo: r.marca, valor: <OuPorPreencher valor={gestora.marca || null} /> },
            { rotulo: r.denominacao, valor: <OuPorPreencher valor={gestora.denominacao || null} /> },
            { rotulo: r.nipc, valor: <OuPorPreencher valor={gestora.nipc || null} /> },
            { rotulo: r.sede, valor: <OuPorPreencher valor={gestora.sede || null} /> },
            { rotulo: r.email, valor: <OuPorPreencher valor={gestora.email || null} /> },
            { rotulo: r.telefone, valor: <OuPorPreencher valor={gestora.telefone || null} /> },
            { rotulo: r.contacto, valor: gestora.contacto || <span className="o-text-tertiary">O nome comercial</span> },
          ]}
        />
        {faltam.length > 0 ? (
          <Nota tom="aviso">
            Falta {emFrase(faltam)}. Enquanto faltar, o regulamento e os contratos de casa inteira saem com a falta escrita
            no sítio dela, e nenhum contrato segue para assinatura.
          </Nota>
        ) : (
          <Nota>Vale para os contratos e para o regulamento de todas as casas gerados a partir de agora.</Nota>
        )}
        <div className="editar-casa__accoes">
          <button
            type="button"
            className="o-btn o-btn--secondary o-btn--sm"
            aria-haspopup="dialog"
            aria-label="Editar a entidade gestora"
            onClick={() => { setFeito(null); setAberta(true); }}
          >
            <Icone nome="edit" tamanho={16} />
            Editar
          </button>
        </div>
      </div>

      <FolhaDaGestora
        aberta={aberta}
        gestora={gestora}
        aoFechar={() => setAberta(false)}
        aoGuardar={(frase) => { setAberta(false); setFeito(frase); }}
      />
    </section>
  );
}

const ORDEM: CampoDaGestora[] = ["marca", "denominacao", "nipc", "sede", "email", "telefone", "contacto"];

/** A folha da gestora: a natureza e os sete campos, todos opcionais — o que
 *  falta diz-se na secção e nos documentos —, e o que se escreve conferido. Abre
 *  com o que está guardado, grava pela loja e não se fecha sozinha. */
function FolhaDaGestora({ aberta, gestora, aoFechar, aoGuardar }: {
  aberta: boolean;
  gestora: Gestora;
  aoFechar: () => void;
  aoGuardar: (frase: string) => void;
}) {
  const id = useId();
  const corpo = useRef<HTMLDivElement>(null);
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [escrita, setEscrita] = useState<GestoraEscrita>(gestora);
  const [vistos, setVistos] = useState<ReadonlySet<CampoDaGestora>>(new Set());
  const [razao, setRazao] = useState<string | null>(null);

  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setEscrita(gestora);
      setVistos(new Set());
      setRazao(null);
    }
  }

  const r = rotulosDaGestora(escrita.natureza);
  const problemas = problemasDaGestora(escrita, gestora);
  const erroDe = (campo: CampoDaGestora) => (vistos.has(campo) ? problemas[campo] ?? null : null);
  const mudar = (parte: Partial<GestoraEscrita>) => { setEscrita((e) => ({ ...e, ...parte })); setRazao(null); };
  const ver = (campo: CampoDaGestora) => setVistos((v) => (v.has(campo) ? v : new Set(v).add(campo)));
  const pessoa = escrita.natureza === "singular";

  async function guardar() {
    setVistos(new Set(ORDEM));
    if (Object.keys(problemas).length > 0) {
      requestAnimationFrame(() => corpo.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    const feito = await definirGestora(escrita);
    if (!feito.ok) { setRazao(feito.razao); return; }
    aoGuardar(feito.frase);
  }

  const dicas: Record<CampoDaGestora, string> = {
    natureza: "",
    marca: "Como abre o regulamento e como a gestão assina os emails: «Hooses».",
    denominacao: pessoa ? "Como está no cartão de cidadão." : "Como está na certidão permanente: «Hooses, Lda.».",
    nipc: pessoa ? "O seu número de contribuinte, nove algarismos." : "O número de pessoa coletiva, nove algarismos.",
    sede: pessoa ? "A morada profissional, com o código postal." : "A sede, com o código postal.",
    email: "O email oficial, que os contratos e o regulamento dão aos inquilinos.",
    telefone: "O telefone oficial, com o indicativo se não for português.",
    contacto: "O nome que os residentes vêem no grupo da casa e nas conversas à parte. Sem ele, aparece o nome comercial.",
  };

  const campo = (c: Exclude<CampoDaGestora, "natureza">, atributos: { tipo?: string; modo?: "email" | "tel" | "numeric"; completar?: string } = {}) => (
    <CampoDoFormulario key={c} id={`${id}-${c}`} rotulo={r[c]} dica={dicas[c]} erro={erroDe(c)} opcional>
      {(ligacao) => (
        <input
          {...ligacao}
          className="o-input"
          type={atributos.tipo ?? "text"}
          inputMode={atributos.modo}
          autoComplete={atributos.completar ?? "off"}
          value={escrita[c]}
          onChange={(e) => mudar({ [c]: e.target.value })}
          onBlur={() => ver(c)}
        />
      )}
    </CampoDoFormulario>
  );

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Entidade gestora"
      subtitulo="Quem gere as casas por conta dos proprietários"
      rodape={(
        <>
          <button type="button" className="o-btn marcar__voltar" onClick={aoFechar}>Cancelar</button>
          <BotaoDeGuardar className="o-btn o-btn--primary" aoCarregar={guardar}>Guardar</BotaoDeGuardar>
        </>
      )}
    >
      <div ref={corpo} className="folha-da-casa">
        <fieldset className="folha-da-casa__opcoes">
          <legend className="o-field__label">{r.natureza}</legend>
          {NATUREZAS.map((n) => (
            <label key={n.id} className="o-choice o-choice--radio folha-da-casa__opcao">
              <input
                type="radio"
                name={`${id}-natureza`}
                checked={escrita.natureza === n.id}
                onChange={() => mudar({ natureza: n.id })}
              />
              <span className="o-choice__box" />
              <span className="o-choice__text">
                <span>{n.nome}</span>
                <span className="o-choice__desc">{n.descricao}</span>
              </span>
            </label>
          ))}
        </fieldset>
        {campo("marca")}
        {campo("denominacao", { completar: pessoa ? "name" : "organization" })}
        {campo("nipc", { modo: "numeric" })}
        {campo("sede", { completar: "street-address" })}
        {campo("email", { tipo: "email", modo: "email", completar: "email" })}
        {campo("telefone", { tipo: "tel", modo: "tel", completar: "tel" })}
        {campo("contacto")}
        <Nota>
          Os contratos já assinados ficam como se assinaram. Os que se gerarem a partir de agora, e o regulamento de todas
          as casas, escrevem o que aqui ficar.
        </Nota>
        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
    </Folha>
  );
}
