import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Folha } from "./Folha";
import { Nota } from "./Nota";
import { Pessoa } from "./Pessoa";
import { ListaDaConversa } from "./Conversa";
import { ICONES_DOS_ANEXOS } from "./iconesDosAnexos";
import { Icone } from "../lib/Icone";
import { contagem } from "../lib/formato";
import { useSessao } from "../auth/sessao";
import { useAcesso } from "../acesso/loja";
import { AUTOR_GESTAO } from "../dados/seed";
import type { Mensagem } from "../dados/seed";
import { anexoDe, escreverComoGestao } from "../residente/conversa";
import { darPorTratada, desfazerTratada } from "../mensagens/tratadas";
import { lerRascunho, mudarRascunho, useRascunho } from "../mensagens/rascunhos";
import { fichaDaCasa } from "../gestao/casas";
import { fichaDoContrato } from "../gestao/contratos";
import { fichaDoInquilino } from "../gestao/inquilinos";
import type { VistaDaGestao } from "../gestao/dados";
import {
  ESTADOS_DA_CONVERSA, MAXIMO_DA_MENSAGEM, autorQueJaNaoLe, caracteresDe, chaveDaConversa, fraseDaMarca,
  fraseDeOutraCasa, moraNoutraCasa, nomeProprio, ondeDaConversa, quemDaConversa, vozDe,
} from "../gestao/mensagens";
import type { Conversa } from "../gestao/mensagens";
import "../app/mensagens.css";

/** A ficha de uma conversa, do lado da gestão: o que o residente escreveu, e a
 *  caixa para lhe responder. Caderno `docs/cadernos/2026-10-15-caixa-de-entrada.md`,
 *  secção 2.
 *
 *  **Abre-se por cima da lista e vive no endereço** (`?conversa=`), como a ficha
 *  de uma ocorrência: o Painel e o sino levam a uma conversa por ele, e o voltar
 *  atrás fecha-a. Recebe a conversa da lista, e não uma cópia, para acompanhar o
 *  que chega enquanto está aberta. **É sempre a mesma folha**: passar a outra
 *  conversa troca o que tem dentro, sem fechar e abrir (o fundo não pisca e o
 *  foco fica onde estava), e fechar anima a saída com a última conversa.
 *
 *  **O que se escreve vive fora da ficha** (`mensagens/rascunhos.ts`), por
 *  conversa: fechar a meio do envio, ou passar a outra, não perde o texto nem a
 *  recusa, que a ficha reaberta mostra.
 *
 *  **Enviar é honesto**: a caixa esvazia-se ao carregar, e a mensagem só entra na
 *  conversa quando a base a aceitou; recusada, o texto e os ficheiros voltam à
 *  caixa, com a razão, dita a quem ouve. Enquanto envia ou marca, a caixa não se
 *  escreve e as ligações e "Abrir a seguinte" esperam. Enviar não fecha a ficha, e "Abrir a seguinte"
 *  passa à conversa seguinte por responder, para a frente pela ordem da lista e
 *  com os filtros dela.
 *
 *  **"Não precisa de resposta"** tira a conversa da espera sem lhe escrever (um
 *  "obrigado"), diz o que fez e oferece "Desfazer". Não pergunta antes, porque se
 *  desfaz. Cobre a mensagem que a ficha mostra, e a base recusa quando chegou
 *  outra depois dela.
 *
 *  **Responde com a voz da gestão**, o "quem fala pela gestão" das Definições, e a
 *  caixa diz com que nome a resposta chega. Só os membros da organização
 *  escrevem; o super admin, numa organização de que não é membro, lê sem a caixa. */
export function FichaDaConversa({ conversa, vista, vozDeHoje, seguinte, aoFechar, aoAbrir, enderecoDa, existe }: {
  conversa: Conversa | null;
  vista: Pick<VistaDaGestao, "inquilinos" | "contratos">;
  vozDeHoje: string;
  /** A conversa seguinte por responder, pela ordem da lista. */
  seguinte: Conversa | null;
  aoFechar: () => void;
  /** Abre a seguinte no lugar desta, sem empilhar no histórico. */
  aoAbrir: (chave: string) => void;
  /** O endereço de outra conversa com os filtros da lista (a da casa onde a
   *  pessoa mora agora). */
  enderecoDa: (chave: string) => { pathname: string; search: string };
  /** Se há uma conversa com esta chave: só se leva a uma que existe. */
  existe: (chave: string) => boolean;
}) {
  /* A última conversa aberta, para a folha ter o que mostrar enquanto sai. */
  const [ultima, setUltima] = useState(conversa);
  if (conversa && conversa !== ultima) setUltima(conversa);
  const mostrada = conversa ?? ultima;
  if (!mostrada) return <Folha aberta={false} aoFechar={aoFechar} titulo="">{null}</Folha>;
  return (
    <Ficha
      aberta={conversa !== null}
      conversa={mostrada}
      vista={vista}
      vozDeHoje={vozDeHoje}
      seguinte={seguinte}
      aoFechar={aoFechar}
      aoAbrir={aoAbrir}
      enderecoDa={enderecoDa}
      existe={existe}
    />
  );
}

function Ficha({ aberta, conversa: c, vista, vozDeHoje, seguinte, aoFechar, aoAbrir, enderecoDa, existe }: {
  aberta: boolean;
  conversa: Conversa;
  vista: Pick<VistaDaGestao, "inquilinos" | "contratos">;
  vozDeHoje: string;
  seguinte: Conversa | null;
  aoFechar: () => void;
  aoAbrir: (chave: string) => void;
  enderecoDa: (chave: string) => { pathname: string; search: string };
  existe: (chave: string) => boolean;
}) {
  const { organizacoes, utilizadorDaConta, podeVerComo } = useSessao();
  const acesso = useAcesso();
  const { texto, anexos: porEnviar, recusa, aEnviar } = useRascunho(c.chave);
  const [aMarcar, setAMarcar] = useState(false);
  /* O que se fez, numa frase por cima da caixa: a marca, com "Desfazer", e a
     mensagem que ela cobriu. */
  const [feito, setFeito] = useState<{ frase: string; ate: string } | null>(null);
  /* A mesma folha para todas as conversas: o que é só desta acaba quando ela
     muda. */
  const [chaveDoEstado, setChaveDoEstado] = useState(c.chave);
  if (chaveDoEstado !== c.chave) {
    setChaveDoEstado(c.chave);
    setFeito(null);
    setAMarcar(false);
  }
  const caixa = useRef<HTMLTextAreaElement>(null);
  const escolha = useRef<HTMLInputElement>(null);
  const botaoDeMarcar = useRef<HTMLButtonElement>(null);
  const botaoDeDesfazer = useRef<HTMLButtonElement>(null);
  /* A conversa desta folha agora, e se está aberta, para o que acaba depois de
     um `await` saber se ainda é a mesma. Fechada e reaberta na mesma conversa, a
     folha é a mesma, e o fim de uma marca tem de soltar os botões. */
  const conversaAgora = useRef(c.chave);
  const abertaAgora = useRef(aberta);
  useEffect(() => {
    conversaAgora.current = c.chave;
    abertaAgora.current = aberta;
  });
  const focarDepois = (el: { current: HTMLElement | null }, chave: string) =>
    requestAnimationFrame(() => { if (conversaAgora.current === chave && abertaAgora.current) el.current?.focus(); });

  /* A caixa cresce com o que se escreve, como a do Grupo. */
  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [texto]);

  const papel = organizacoes.find((o) => o.id === utilizadorDaConta?.organizacaoId)?.papel;
  const podeResponder = papel === "gestor" || papel === "proprietario";
  const nome = nomeProprio(c);
  /* No grupo de uma casa inteira só se escreve com alguém a morar lá hoje: sem
     isso a mensagem não chegava a ninguém (a base recusa-o com a mesma frase). */
  const grupoSemNinguem = !c.pessoa && c.contrato?.situacao !== "emVigor";
  const podeEscrever = podeResponder && !grupoSemNinguem;
  const noutraCasa = moraNoutraCasa(c, vista);
  /* No grupo, quem escreveu a última e já não tem o contrato da casa. */
  const jaNaoLe = grupoSemNinguem ? null : autorQueJaNaoLe(c, vista);
  const pessoas = useMemo(() => new Map(vista.inquilinos.map((l) => [l.inquilino.id, l.inquilino])), [vista.inquilinos]);
  /* Quem não entra na app lê quando entrar. Fora da demonstração, onde as pessoas
     são de exemplo, e só quando a leitura das contas deu certo. */
  const semConta = c.pessoa && !podeVerComo && !acesso.falhou
    && !acesso.contas.some((x) => x.inquilinoId === c.pessoa!.id && x.confirmada);
  const longo = caracteresDe(texto.trim()) > MAXIMO_DA_MENSAGEM;
  const podeEnviar = (texto.trim().length > 0 || porEnviar.length > 0) && !longo;
  const etiqueta = ESTADOS_DA_CONVERSA[c.estado];

  const juntar = (ficheiros: readonly File[]) => {
    if (ficheiros.length === 0) return;
    mudarRascunho(c.chave, (r) => ({ ...r, anexos: [...r.anexos, ...ficheiros.map((f) => anexoDe(f))] }));
  };

  /* O que acaba depois de um `await` escreve no rascunho da conversa de onde
     partiu, e não na que estiver aberta: a ficha pode ter fechado ou mudado. */
  async function enviar() {
    const chave = c.chave;
    const antes = lerRascunho(chave);
    if (!podeEnviar || antes.aEnviar || aMarcar || !podeEscrever) return;
    mudarRascunho(chave, () => ({ texto: "", anexos: [], recusa: null, aEnviar: true }));
    setFeito(null);
    const razao = await escreverComoGestao({
      casaId: c.casa.id,
      para: c.pessoa?.id,
      texto: antes.texto.trim() || undefined,
      anexos: antes.anexos.length > 0 ? antes.anexos : undefined,
    });
    if (razao) {
      /* O texto volta, e os ficheiros juntam-se aos que se colaram entretanto. */
      mudarRascunho(chave, (r) => ({ texto: antes.texto, anexos: [...antes.anexos, ...r.anexos], recusa: razao, aEnviar: false }));
      /* De volta à caixa, com o texto, para corrigir e mandar outra vez. */
      focarDepois(caixa, chave);
      return;
    }
    mudarRascunho(chave, (r) => ({ ...r, aEnviar: false }));
    for (const a of antes.anexos) if (a.ficheiro) URL.revokeObjectURL(a.url);
    focarDepois(caixa, chave);
  }

  async function marcar() {
    const chave = c.chave;
    const ate = c.ultimaDoResidente?.id;
    if (!ate) return;
    setAMarcar(true);
    mudarRascunho(chave, (r) => ({ ...r, recusa: null }));
    const razao = await darPorTratada(c.casa.id, c.pessoa?.id, ate);
    if (conversaAgora.current === chave) setAMarcar(false);
    if (razao) {
      mudarRascunho(chave, (r) => ({ ...r, recusa: razao }));
      return;
    }
    if (conversaAgora.current !== chave) return;
    setFeito({ frase: fraseDaMarca(c), ate });
    focarDepois(botaoDeDesfazer, chave);
  }

  async function desfazer() {
    const chave = c.chave;
    setAMarcar(true);
    mudarRascunho(chave, (r) => ({ ...r, recusa: null }));
    const razao = await desfazerTratada(c.casa.id, c.pessoa?.id);
    if (conversaAgora.current === chave) setAMarcar(false);
    if (razao) {
      mudarRascunho(chave, (r) => ({ ...r, recusa: razao }));
      return;
    }
    if (conversaAgora.current !== chave) return;
    setFeito(null);
    focarDepois(botaoDeMarcar, chave);
  }

  const ocupada = aEnviar || aMarcar;
  /* A frase da marca só enquanto a conversa está tratada até à mensagem que se
     marcou aqui: se o residente escreveu depois e outra pessoa marcou, o
     "Desfazer" já não é desta marca. */
  const feitoVisivel = feito && c.estado === "tratada" && c.ultimaDoResidente?.id === feito.ate ? feito : null;

  /* Quem escreveu cada uma: a voz da gestão, ou a pessoa pelo nome, também quem
     já não tem o contrato da casa inteira e escreveu no grupo do tempo dela. */
  const quem = (m: Mensagem) => {
    if (m.autorId === AUTOR_GESTAO) return vozDe(m, vozDeHoje);
    return pessoas.get(m.autorId)?.nome ?? "Residente";
  };

  const cabecalho = (
    <div className="ficha-da-conversa__quem">
      <Pessoa fotografia={c.titulares[0]?.fotografia} tamanho={38} />
      <div className="ficha-da-conversa__ligacoes">
        <span className="o-caption">{ondeDaConversa(c)}</span>
        <span className="ficha-da-conversa__acoes-de-ligacao">
          {c.pessoa && <Ligacao espera={ocupada} para={fichaDoInquilino(c.pessoa.id)}>Ficha do inquilino</Ligacao>}
          <Ligacao espera={ocupada} para={fichaDaCasa(c.casa.id)}>{c.casa.nome}</Ligacao>
          {c.contrato && <Ligacao espera={ocupada} para={fichaDoContrato(c.contrato.contrato.id)}>Ver contrato</Ligacao>}
        </span>
      </div>
      <span className={etiqueta.classe}>{etiqueta.nome}</span>
    </div>
  );

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo={quemDaConversa(c)}
      classe="folha--conversa"
      cabecalho={cabecalho}
      largarFicheiros={{ aceita: podeEscrever && !aEnviar, aoLargar: juntar }}
      rodape={(
        <div className="ficha-da-conversa__rodape">
          {/* As duas regiões vivas estão sempre montadas, e vazias saem do
              fluxo: uma região que nasce já com o texto nem sempre se lê. */}
          <p className="o-caption ficha-da-conversa__feito ficha-da-conversa__viva" role="status">
            {feitoVisivel && (
              <>
                {feitoVisivel.frase}{" "}
                <button
                  ref={botaoDeDesfazer}
                  type="button"
                  className="o-btn o-btn--ghost o-btn--sm"
                  disabled={ocupada}
                  onClick={() => void desfazer()}
                >
                  Desfazer
                </button>
              </>
            )}
          </p>
          <div className="ficha-da-conversa__viva" role="alert">{recusa && <Nota tom="alerta">{recusa}</Nota>}</div>
          {!podeResponder ? (
            <Nota>Só a gestão desta organização responde aos residentes dela.</Nota>
          ) : grupoSemNinguem ? (
            <Nota>Ninguém mora nesta casa hoje. Escreva à parte a quem lá morou.</Nota>
          ) : (
            <>
              <p className="o-caption">Escrever como {vozDeHoje}</p>
              {porEnviar.length > 0 && (
                <ul className="conversa__espera">
                  {porEnviar.map((a) => (
                    <li key={a.url} className="conversa__espera-item">
                      <Icone nome={ICONES_DOS_ANEXOS[a.tipo]} tamanho={16} />
                      <span className="conversa__espera-nome">{a.nome}</span>
                      <button
                        type="button"
                        className="o-btn o-btn--icon o-btn--ghost o-pressable"
                        aria-label={`Tirar ${a.nome}`}
                        onClick={() => mudarRascunho(c.chave, (r) => ({ ...r, anexos: r.anexos.filter((y) => y.url !== a.url) }))}
                      >
                        <Icone nome="close" tamanho={16} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="conversa__barra">
                {/* O clipe abre logo a escolha de ficheiros do sistema: a folha
                    dos anexos do Grupo é ela própria um pop-up, e os pop-ups não
                    se empilham. Também se largam e se colam. */}
                <button
                  type="button"
                  className="o-btn o-btn--icon o-btn--ghost o-pressable"
                  aria-label="Juntar ficheiros"
                  disabled={aEnviar}
                  onClick={() => escolha.current?.click()}
                >
                  <Icone nome="attach" tamanho={20} />
                </button>
                <input
                  ref={escolha}
                  type="file"
                  multiple
                  hidden
                  onChange={(e) => { juntar([...(e.target.files ?? [])]); e.target.value = ""; }}
                />
                <textarea
                  ref={caixa}
                  className="o-textarea conversa__campo"
                  value={texto}
                  readOnly={aEnviar}
                  rows={1}
                  placeholder={c.pessoa ? `Responder a ${nome}` : "Responder aos titulares"}
                  aria-label={c.pessoa ? `Responder a ${nome}` : "Responder aos titulares"}
                  onChange={(e) => { const v = e.target.value; mudarRascunho(c.chave, (r) => ({ ...r, texto: v })); }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void enviar(); }
                  }}
                  onPaste={(e) => {
                    const colados = [...e.clipboardData.files];
                    if (colados.length === 0) return;
                    e.preventDefault();
                    juntar(colados);
                  }}
                />
                <button
                  type="button"
                  className={`o-btn o-btn--primary o-pressable${aEnviar ? " is-loading" : ""}`}
                  disabled={!podeEnviar || ocupada}
                  onClick={() => void enviar()}
                >
                  Enviar
                </button>
              </div>
              {longo && (
                <Nota tom="aviso">
                  {`A mensagem tem ${contagem(caracteresDe(texto.trim()), "caractere", "caracteres")}; o máximo é 4 000.`}
                </Nota>
              )}
            </>
          )}
          {(c.estado === "porResponder" && podeResponder) || seguinte ? (
            <div className="ficha-da-conversa__seguinte">
              {c.estado === "porResponder" && podeResponder && (
                <button
                  ref={botaoDeMarcar}
                  type="button"
                  className={`o-btn o-btn--secondary o-btn--sm${aMarcar ? " is-loading" : ""}`}
                  disabled={ocupada}
                  onClick={() => void marcar()}
                >
                  Não precisa de resposta
                </button>
              )}
              {seguinte && (
                <button
                  type="button"
                  className="o-btn o-btn--secondary o-btn--sm"
                  disabled={ocupada}
                  onClick={() => aoAbrir(seguinte.chave)}
                >
                  Abrir a seguinte
                </button>
              )}
            </div>
          ) : null}
        </div>
      )}
    >
      <div className="ficha-da-conversa">
        {noutraCasa && (
          <Nota>
            {fraseDeOutraCasa(nome ?? "", noutraCasa)}
            {existe(noutraCasa.chave)
              ? <Ligacao espera={ocupada} para={enderecoDa(noutraCasa.chave)} substituir>Escreva-lhe lá.</Ligacao>
              : "Ainda não há conversa com a gestão dessa casa; os contactos estão na ficha do inquilino."}
          </Nota>
        )}
        {jaNaoLe && (
          <Nota>
            {`${jaNaoLe.nome.split(" ")[0]} já não tem o contrato da casa e não lê este grupo. `}
            {existe(chaveDaConversa(c.casa.id, jaNaoLe.id))
              ? <Ligacao espera={ocupada} para={enderecoDa(chaveDaConversa(c.casa.id, jaNaoLe.id))} substituir>Escreva-lhe à parte.</Ligacao>
              : <Ligacao espera={ocupada} para={fichaDoInquilino(jaNaoLe.id)}>Os contactos estão na ficha do inquilino.</Ligacao>}
          </Nota>
        )}
        {semConta && (
          <Nota>
            {`${nome} ainda não entra na app: a mensagem fica guardada, e lê-a quando entrar. `}
            <Ligacao espera={ocupada} para={fichaDoInquilino(c.pessoa!.id)}>Preparar a ligação para a app</Ligacao>
          </Nota>
        )}
        {!c.pessoa && c.contrato?.situacao === "emVigor" && (
          <Nota>{`Lêem esta conversa ${quemDaConversa(c)}, que têm o contrato da casa, e as pessoas da gestão.`}</Nota>
        )}
        <ListaDaConversa
          conversa={c.chave}
          mensagens={c.mensagens}
          eMinha={(m) => m.autorId === AUTOR_GESTAO}
          quem={quem}
          nomeNasMinhas
        />
      </div>
    </Folha>
  );
}

/** Uma ligação que espera enquanto a mensagem segue: sair da ficha a meio perdia
 *  a recusa e o texto. */
function Ligacao({ para, espera, substituir, children }: {
  para: string | { pathname: string; search: string };
  espera: boolean;
  substituir?: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      to={para}
      replace={substituir}
      aria-disabled={espera || undefined}
      onClick={(e) => { if (espera) e.preventDefault(); }}
    >
      {children}
    </Link>
  );
}
