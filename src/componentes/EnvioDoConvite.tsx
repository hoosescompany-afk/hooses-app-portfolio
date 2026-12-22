import { useId, useState } from "react";
import { Nota } from "./Nota";
import { Icone } from "../lib/Icone";
import { ESTADOS_DO_CONVITE } from "../gestao/contratos";
import { diaCurto } from "../gestao/quartos";
import { ligacaoDoConvite } from "../contratacao/rascunhos";
import type { Convite, RascunhoDeContrato } from "../contratacao/rascunhos";
import type { OndeSeArrenda } from "../contratacao/mensagensDoConvite";
import {
  FRASE_DA_LIGACAO_POR_COPIAR, emailDoConvite, emailDoConviteDe, fraseDaLigacaoCopiada, nomeDoConvite, primeiroNome,
  whatsappDoConviteDe,
} from "../contratacao/mensagensDoConvite";

/* A app a correr só neste computador, antes de estar publicada: uma ligação de
   convite escreve este endereço, que nenhum telemóvel alcança. */
const SO_NESTE_COMPUTADOR = typeof location !== "undefined"
  && ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);

/** Copiar a ligação. Pela área de transferência do browser; quando ela recusa
 *  — sem permissão, fora de contexto seguro —, quem chama mostra a ligação
 *  selecionada para se copiar à mão, em vez de fingir que copiou. */
async function copiar(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    return false;
  }
}

/** Os titulares de um contrato em preparação e as três maneiras de mandar a
 *  cada um a ligação do convite: copiada, para a colar onde se fala com a
 *  pessoa; numa mensagem do WhatsApp já escrita; ou num email já escrito. Quem
 *  já preencheu não precisa de mais nada, e fica sem os botões.
 *
 *  É a mesma peça em dois sítios (11 de novembro de 2026): o primeiro passo do
 *  percurso, na ficha do rascunho, com o estado de cada convite e "Tirar"
 *  (`aoTirar`); e o último ecrã do "Novo contrato", "Enviar o convite", logo a
 *  seguir a preparar, só com quem é e os três botões. Lá o estado não se diz
 *  enquanto o convite está por abrir, que é como todos nascem, e a ficha é que
 *  o acompanha; se a pessoa o abrir com o pop-up ainda aberto, aparece, como na
 *  ficha, para os botões que somem quando ela confirma não sumirem sem razão.
 *
 *  Cada cartão é superfície e não ligação — o que se carrega vive lá dentro —,
 *  e eleva-se sem a mão (`o-lift`, regra 6). O que cada botão fez diz-se por
 *  `aoDizer`, numa frase que quem chama mostra numa região viva. */
export function ConvitesDosTitulares({ linha, denominacao, hoje, aoDizer, aoTirar, comEstado = true }: {
  /** De que se fala (a unidade e a casa) e os convites do rascunho: uma
   *  `LinhaDeRascunho` da vista da gestão, na ficha; no "Novo contrato", o
   *  rascunho que "Preparar" devolveu, enquanto a loja não o mostra. */
  linha: OndeSeArrenda & { rascunho: Pick<RascunhoDeContrato, "convites"> };
  /** O nome da gestora (`nomeDaGestora`), que assina o email e a mensagem. */
  denominacao: string;
  hoje: string;
  aoDizer: (frase: string) => void;
  /** "Tirar" um titular do contrato: só na ficha do rascunho. */
  aoTirar?: (convite: Convite) => void;
  /** O estado de cada convite, mesmo por abrir: a ficha di-lo sempre. */
  comEstado?: boolean;
}) {
  const convites = linha.rascunho.convites;
  /* A ligação que não deu para copiar, mostrada para se copiar à mão. Uma de
     cada vez: a de outro titular que se copie a seguir toma-lhe o lugar. */
  const [aMostrar, setAMostrar] = useState<string | null>(null);
  const id = useId();

  async function copiarLigacao(c: Convite) {
    if (await copiar(ligacaoDoConvite(c.token))) {
      setAMostrar(null);
      aoDizer(fraseDaLigacaoCopiada(c));
    } else {
      setAMostrar(c.token);
      aoDizer(FRASE_DA_LIGACAO_POR_COPIAR);
    }
  }

  if (convites.length === 0) return null;

  return (
    <ul className="percurso__titulares">
      {convites.map((c) => {
        const etiqueta = ESTADOS_DO_CONVITE[c.estado];
        const quando = c.estado === "preenchido" ? c.preenchidoEm : c.estado === "aberto" ? c.abertoEm : undefined;
        return (
          <li key={c.token} className="o-card o-lift percurso__titular">
            <div className="o-card__body percurso__titular-corpo">
              <div className="percurso__quem">
                <span className="residente__texto">
                  <span className="residente__nome">{nomeDoConvite(c)}</span>
                  <span className="o-caption">{emailDoConvite(c)}</span>
                </span>
                {(comEstado || c.estado !== "porAbrir") && (
                  <span className="residente__valor">
                    <span className={etiqueta.classe}>{etiqueta.nome}</span>
                    {quando && (
                      <span className="o-caption legenda-de-valor">
                        {c.estado === "aberto" ? "desde" : "a"} {diaCurto(quando.slice(0, 10), hoje)}
                      </span>
                    )}
                  </span>
                )}
              </div>
              {aMostrar === c.token && (
                <div className="o-field">
                  <label className="o-field__label" htmlFor={`${id}-${c.token}`}>
                    A ligação de {primeiroNome(nomeDoConvite(c))}
                  </label>
                  <input
                    id={`${id}-${c.token}`}
                    className="o-input"
                    readOnly
                    value={ligacaoDoConvite(c.token)}
                    autoFocus
                    onFocus={(e) => e.currentTarget.select()}
                  />
                </div>
              )}
              {(c.estado !== "preenchido" || aoTirar) && (
                <div className="percurso__accoes">
                  {c.estado !== "preenchido" && (
                    <>
                      <button type="button" className="o-btn o-btn--secondary" onClick={() => copiarLigacao(c)}>
                        <Icone nome="copy" tamanho={20} />
                        Copiar ligação
                      </button>
                      <a className="o-btn o-btn--secondary" href={emailDoConviteDe(linha, c, denominacao)}>
                        <Icone nome="mail" tamanho={20} />
                        Enviar por email
                      </a>
                      <a
                        className="o-btn o-btn--secondary"
                        href={whatsappDoConviteDe(linha, c, denominacao)}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Icone nome="chat" tamanho={20} />
                        Enviar por WhatsApp
                      </a>
                    </>
                  )}
                  {aoTirar && (
                    <button
                      type="button"
                      className="o-btn o-btn--ghost o-btn--sm"
                      aria-label={`Tirar ${nomeDoConvite(c)} do contrato`}
                      onClick={() => aoTirar(c)}
                    >
                      <Icone nome="trash" tamanho={16} />
                      Tirar
                    </button>
                  )}
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Enquanto a app só corre no computador do Bruno, a ligação escreve um
 *  endereço que nenhum telemóvel alcança, e diz-se, ao lado dos botões que a
 *  mandam. Publicada, não aparece. */
export function NotaDaLigacaoNesteComputador() {
  if (!SO_NESTE_COMPUTADOR) return null;
  return (
    <Nota>
      A app ainda corre só neste computador: a ligação abre aqui, em qualquer browser, mas ainda não no
      telemóvel de quem a recebe. Quando a app estiver publicada, abre em qualquer lado.
    </Nota>
  );
}
