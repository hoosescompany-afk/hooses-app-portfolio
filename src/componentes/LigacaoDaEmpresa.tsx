import { useId, useState } from "react";
import { Icone } from "../lib/Icone";
import { copiar, ligacaoParaCa, mailto, whatsapp } from "../lib/partilhar";
import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { Nota } from "./Nota";
import { ESTADO_DA_LIGACAO, empresaCompleta, emFaltaNaEmpresa, estadoDaLigacao } from "../empresas/modelo";
import type { Empresa } from "../empresas/modelo";
import { novaLigacaoDaEmpresa } from "../empresas/loja";
import "../app/empresa.css";

/** A ligação dos dados de uma empresa (`/empresa/:token`), na ficha dela e no
 *  passo dos dados da ficha do rascunho: o estado, e as três maneiras de a
 *  mandar — copiada, num email já escrito ou numa mensagem do WhatsApp —, como
 *  a de um convite. Os envios são honestos: a app não sabe se o email saiu, e
 *  nada diz "enviado". "Fazer uma ligação nova" faz a de antes deixar de abrir.
 *
 *  Com os dados completos, a ligação já não é precisa, e o cartão di-lo. */
export function LigacaoDaEmpresa({ empresa, assinatura, aoDizer, para }: {
  empresa: Empresa;
  /** Quem assina a mensagem: o nome da gestora. */
  assinatura: string;
  aoDizer: (frase: string) => void;
  /** "para o contrato do Quarto 4 do Barreiro T4": de onde se fala. */
  para?: string;
}) {
  const id = useId();
  const [aMostrar, setAMostrar] = useState(false);
  const [razao, setRazao] = useState<string | null>(null);
  const estado = estadoDaLigacao(empresa);
  const completa = empresaCompleta(empresa);
  const falta = emFaltaNaEmpresa(empresa);
  const endereco = empresa.token ? ligacaoParaCa(`/empresa/${empresa.token}`) : null;
  const ola = empresa.contactoNome ? `Olá ${empresa.contactoNome.trim().split(/\s+/)[0]},` : "Olá,";
  const corpo = endereco
    ? [
      ola,
      "",
      `Para prepararmos o contrato de arrendamento${para ? ` ${para}` : ""} com a ${empresa.firma}, precisamos dos `
        + "dados da empresa: o NIPC, a sede e quem assina por ela. Preencha-os nesta ligação:",
      "",
      endereco,
      "",
      "Quem lá vai morar recebe a sua própria ligação, para os dados dele.",
      "",
      "Obrigado,",
      assinatura,
    ].join("\n")
    : "";

  async function copiarLigacao() {
    if (!endereco) return;
    if (await copiar(endereco)) {
      setAMostrar(false);
      aoDizer(`Ligação da ${empresa.firma} copiada. Cole-a na conversa com quem trata do arrendamento na empresa.`);
    } else {
      setAMostrar(true);
      aoDizer("Não deu para copiar sozinho. A ligação está por baixo, selecionada: copie-a à mão.");
    }
  }

  async function ligacaoNova() {
    setRazao(null);
    const feito = await novaLigacaoDaEmpresa(empresa.id);
    if (!feito.ok) { setRazao(feito.razao); return; }
    aoDizer(feito.frase);
  }

  const etiqueta = completa
    ? { nome: "Dados completos", classe: "o-badge o-badge--success" }
    : {
      nome: ESTADO_DA_LIGACAO[estado],
      classe: estado === "preenchida" ? "o-badge o-badge--success" : estado === "aberta" ? "o-badge o-badge--info" : "o-badge",
    };

  return (
    <div className="ficha-da-empresa__ligacao">
      <p className="percurso__texto">
        <span className={etiqueta.classe}>{etiqueta.nome}</span>{" "}
        {completa
          ? "A empresa tem os dados que o contrato escreve."
          : estado === "preenchida"
            ? `A empresa confirmou os dados, mas falta ${falta.join(", ")}: escreva-o na ficha dela, ou faça uma ligação nova.`
            : `Falta ${falta.join(", ")}. Mande a ligação a quem trata do arrendamento: o estado muda sozinho quando a empresa a abre, e quando confirma os dados.`}
      </p>
      {aMostrar && endereco && (
        <div className="o-field">
          <label className="o-field__label" htmlFor={`${id}-ligacao`}>A ligação da empresa</label>
          <input
            id={`${id}-ligacao`} className="o-input" readOnly value={endereco} autoFocus
            onFocus={(e) => e.currentTarget.select()}
          />
        </div>
      )}
      {!completa && (
        <div className="ficha-da-empresa__accoes">
          {endereco && estado !== "preenchida" && (
            <>
              <button type="button" className="o-btn o-btn--secondary" onClick={copiarLigacao}>
                <Icone nome="copy" tamanho={20} />
                Copiar ligação
              </button>
              {empresa.email && (
                <a className="o-btn o-btn--secondary" href={mailto([empresa.email], `Dados da empresa para o contrato de arrendamento`, corpo)}>
                  <Icone nome="mail" tamanho={20} />
                  Enviar por email
                </a>
              )}
              <a className="o-btn o-btn--secondary" href={whatsapp(corpo)} target="_blank" rel="noopener noreferrer">
                <Icone nome="chat" tamanho={20} />
                Enviar por WhatsApp
              </a>
            </>
          )}
          <BotaoDeGuardar className="o-btn o-btn--ghost o-btn--sm" aoCarregar={ligacaoNova}>
            Fazer uma ligação nova
          </BotaoDeGuardar>
        </div>
      )}
      {razao && <Nota tom="alerta">{razao}</Nota>}
    </div>
  );
}
