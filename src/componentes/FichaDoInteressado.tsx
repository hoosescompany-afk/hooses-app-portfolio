import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Folha } from "./Folha";
import { Nota } from "./Nota";
import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { OQueSeFez } from "./FichaDaUnidade";
import { Email, Seccao, Telemovel } from "./Fichas";
import { FolhaDoNovoContrato } from "./FolhaDoNovoContrato";
import {
  FolhaDaDisponibilidade, FolhaDaMensagem, FolhaDaVisita, FolhaDeApagar, FolhaDePrepararContrato, FolhaDoContacto,
  FolhaDoEstado, FolhaDoInteressado, FolhaDoResultado,
} from "./FolhasDoInteressado";
import type { EnvioAberto, InteressadoNoContrato } from "./FolhasDoInteressado";
import { Icone } from "../lib/Icone";
import { contagem, data, euros, isoEmLisboa } from "../lib/formato";
import { useGestao } from "../gestao/dados";
import type { VistaDaGestao } from "../gestao/dados";
import { fichaDaCasa } from "../gestao/casas";
import { fichaDoContrato, fichaDoRascunho } from "../gestao/contratos";
import { useInteressadosDaGestao } from "../gestao/interessadosDaGestao";
import {
  DIAS_PARA_PROPOR_DESISTIR, ESTADOS_ACTIVOS, canaisDoInteressado, etiquetaDoInteressado, mensagemDaDisponibilidade,
  mensagemDoFormulario, mensagemDoQuartoOcupado, mensagemLivre, nomeDaUnidade, quandoDaVisita, quartosQueServem,
  resumoDaProcura, textoDoCanal, textoDoMotivo, textoDoMovimento, unidadesPropostas,
} from "../gestao/interessados";
import type { LinhaDeInteressado, Mensagem, QuartoOcupado, Sugestao } from "../gestao/interessados";
import { mudarEstado, registarMovimento, useInteressados, usarDadosDoPedido } from "../interessados/loja";
import {
  NOMES_DA_DURACAO, NOMES_DA_OCUPACAO, NOMES_DA_PROCURA, enderecoDoFormulario, novoIdDoMovimento,
} from "../interessados/modelo";
import type { Interessado, LigacaoDeInteresse } from "../interessados/modelo";
import { quemFalaPelaGestao, useGestora } from "../organizacao/gestora";
import "../app/editar-casa.css";
import "../app/fichaDoInteressado.css";

/** A ficha de um interessado (caderno `docs/cadernos/2026-11-18-interessados.md`):
 *  quem é e por onde se lhe escreve, o que procura, em que estado está, os
 *  quartos que lhe servem, o histórico e até quando se guardam os dados. Abre-se
 *  por cima da lista dos Interessados e vive no endereço (`?interessado=`), como
 *  a ficha de uma ocorrência na Manutenção: lê a linha da lista, e acompanha o
 *  que mudar enquanto está aberta.
 *
 *  **Cada gesto é um pop-up** (`FolhasDoInteressado.tsx`), e os pop-ups não se
 *  empilham: a ficha esconde-se enquanto um está aberto e volta quando ele
 *  fecha, com a frase do que se fez.
 *
 *  **Nada diz "enviado" antes de a gestão o dizer** (decisão 18): o email abre o
 *  programa de correio e o WhatsApp a conversa da própria pessoa; depois, a ficha
 *  pergunta "Enviou?", e só o "Sim" o regista no histórico. */
export function FichaDoInteressado({ id, aoFechar }: { id: string; aoFechar: () => void }) {
  const gestao = useGestao();
  const contados = useInteressadosDaGestao();
  const linha = contados?.linhas.find((l) => l.interessado.id === id) ?? null;
  /* Um id que não exista (apagado noutro aparelho, ou a loja ainda a chegar)
     não abre nada; a folha fica montada para a saída ter o que animar. */
  if (!gestao || !contados || !linha) return <Folha aberta={false} aoFechar={aoFechar} titulo="">{null}</Folha>;
  /* Uma ficha nova para cada interessado: o que se fez numa não passa para a
     seguinte. */
  return <Ficha key={id} linha={linha} linhas={contados.linhas} vista={gestao} aoFechar={aoFechar} />;
}

/** As folhas que a ficha abre; uma de cada vez. */
type Aberta =
  | "editar" | "contacto" | "visita" | "resultado" | "estado" | "disponibilidade" | "mensagem" | "preparar"
  | "contrato" | "apagar";

/** A mensagem que a folha das mensagens mostra: a livre, a ligação do
 *  formulário ou o aviso de um quarto ocupado. */
type MensagemAberta = {
  titulo: string;
  mensagem: Mensagem;
  escreve: boolean;
  resumo: string;
  dados: Record<string, unknown>;
  tipo: "envio" | "aviso";
  so?: "email" | "whatsapp";
};

function Ficha({ linha, linhas, vista, aoFechar }: {
  linha: LinhaDeInteressado;
  linhas: readonly LinhaDeInteressado[];
  vista: VistaDaGestao;
  aoFechar: () => void;
}) {
  const i = linha.interessado;
  const gestora = useGestora();
  const voz = quemFalaPelaGestao(gestora);
  const { ligacoes } = useInteressados();
  const [aberta, setAberta] = useState<Aberta | null>(null);
  /* O que cada folha precisa e não se perde enquanto ela anima a saída. */
  const [mensagem, setMensagem] = useState<MensagemAberta | null>(null);
  const [apagarComo, setApagarComo] = useState<{ naoContactar: boolean }>({ naoContactar: false });
  const [paraOContrato, setParaOContrato] = useState<InteressadoNoContrato | null>(null);
  const [feito, setFeito] = useState<string | null>(null);
  const [recusa, setRecusa] = useState<string | null>(null);
  const [envio, setEnvio] = useState<EnvioAberto | null>(null);
  /* O id do "Avisei" de cada quarto ocupado, fixado no primeiro clique: depois de
     uma resposta perdida, carregar outra vez manda o mesmo, e a base não o grava
     duas vezes. */
  const idsDosAvisos = useRef(new Map<string, string>());

  /* A ficha esconde-se enquanto uma folha dela está aberta (os pop-ups não se
     empilham), e esconder fecha o <dialog>, que dispara o `close`: sem isto, o
     aoFechar da lista tirava a ficha do endereço e a folha ia com ela. Só fecha
     de vez quando não há folha nenhuma aberta. */
  const folhaAberta = useRef<Aberta | null>(null);
  folhaAberta.current = aberta;
  const fecharAFicha = () => {
    if (folhaAberta.current === null) aoFechar();
  };

  const q = quartosQueServem(i, vista, unidadesPropostas(linhas));
  const canais = canaisDoInteressado(i);
  const activo = ESTADOS_ACTIVOS.includes(linha.estado) || linha.estado === "sem_resposta";
  const etiqueta = etiquetaDoInteressado(linha.estado);
  const proposta = linha.movimentos.find((m) => m.tipo === "estado" && m.dados.estado === "proposta");
  const rascunhoDaProposta = typeof proposta?.dados.rascunho === "string"
    && vista.rascunhos.some((r) => r.rascunho.id === proposta.dados.rascunho) ? proposta.dados.rascunho : null;
  const ligacaoDoFormulario = escolherLigacao(ligacoes);
  const gestoraPronta = !!gestora.denominacao.trim() && !!gestora.email.trim();

  function abrir(qual: Aberta) {
    setFeito(null);
    setRecusa(null);
    setAberta(qual);
  }
  function fechar() {
    setAberta(null);
  }
  function feitoCom(frase: string) {
    setAberta(null);
    setFeito(frase);
  }
  /* Abriu o correio ou o WhatsApp: a folha fecha-se e a ficha pergunta. */
  function aoAbrir(e: EnvioAberto) {
    setAberta(null);
    setFeito(null);
    setRecusa(null);
    setEnvio(e);
  }
  function abrirMensagem(m: MensagemAberta) {
    setMensagem(m);
    abrir("mensagem");
  }

  async function confirmarEnvio() {
    if (!envio) return;
    const r = await registarMovimento({
      id: envio.id, interessadoId: i.id, tipo: envio.tipo, deQuem: "gestao", dados: envio.dados,
    });
    if (!r.ok) {
      setRecusa(r.razao);
      return;
    }
    setEnvio(null);
    setFeito(envio.tipo === "aviso" ? "Registámos o aviso no histórico." : "Registámos o envio no histórico.");
  }

  async function avisei(o: QuartoOcupado) {
    setFeito(null);
    setRecusa(null);
    const chave = `${o.unidade.unidade.id}@${o.contrato.contrato.id}`;
    const id = idsDosAvisos.current.get(chave) ?? novoIdDoMovimento();
    idsDosAvisos.current.set(chave, id);
    const r = await registarMovimento({
      id, interessadoId: i.id, tipo: "aviso", deQuem: "gestao",
      dados: { unidade: o.unidade.unidade.id },
    });
    if (!r.ok) setRecusa(r.razao);
    else setFeito("Registámos o aviso no histórico.");
  }

  async function desistiu() {
    setFeito(null);
    setRecusa(null);
    const r = await mudarEstado(i.id, i.versao, "desistiu", "sem_resposta", "");
    if (!r.ok) setRecusa(r.razao);
    else setFeito("Passou a Desistiu · deixou de responder.");
  }

  async function usarDados(movimentoId: string) {
    setFeito(null);
    setRecusa(null);
    const r = await usarDadosDoPedido(i.id, i.versao, movimentoId);
    if (!r.ok) setRecusa(r.razao);
    else setFeito("Passámos os contactos do pedido para a ficha.");
  }

  const nomeDoOcupado = (o: QuartoOcupado) => nomeDaUnidade(vista, o.unidade.unidade.id) ?? o.unidade.casa.nome;

  const rodape = (
    <>
      <button type="button" className="o-btn marcar__voltar" onClick={aoFechar}>Fechar</button>
      {activo && (canais.email || canais.whatsapp) && (
        <button type="button" className="o-btn o-btn--primary" aria-haspopup="dialog" onClick={() => abrir("disponibilidade")}>
          <Icone nome="bed" tamanho={20} />
          Enviar disponibilidade
        </button>
      )}
      {activo && !canais.email && !canais.whatsapp && (
        <button type="button" className="o-btn o-btn--primary" aria-haspopup="dialog" onClick={() => abrir("contacto")}>
          <Icone nome="phone" tamanho={20} />
          Registar contacto
        </button>
      )}
    </>
  );

  return (
    <>
      <Folha
        aberta={aberta === null}
        aoFechar={fecharAFicha}
        titulo={i.nome}
        subtitulo={resumoDaProcura(i)}
        rodape={rodape}
      >
        <div className="o-stack interessado">
          <OQueSeFez frase={feito} />
          {recusa && <Nota tom="alerta">{recusa}</Nota>}

          {/* Abriu-se o correio ou o WhatsApp: só a gestão sabe se a mensagem
              seguiu, e só o "Sim" a regista (decisão 18). */}
          {envio && (
            <div className="interessado__enviou" role="status">
              <p className="interessado__pergunta">Abriu {envio.resumo}. Enviou?</p>
              <div className="percurso__accoes">
                <BotaoDeGuardar className="o-btn o-btn--primary o-btn--sm" aoCarregar={confirmarEnvio}>
                  Sim, enviei
                </BotaoDeGuardar>
                <button type="button" className="o-btn o-btn--secondary o-btn--sm" onClick={() => setEnvio(null)}>
                  Não
                </button>
              </div>
            </div>
          )}

          <AvisosDaFicha
            linha={linha}
            nomeDoOcupado={nomeDoOcupado}
            aoAvisar={(o) => abrirMensagem({
              titulo: "Avisar do quarto ocupado",
              mensagem: mensagemDoQuartoOcupado(i, o, q.servem, voz),
              escreve: false,
              resumo: "o aviso do quarto ocupado",
              dados: { mensagem: "ocupado", unidade: o.unidade.unidade.id },
              tipo: "aviso",
            })}
            aoAvisei={avisei}
            aoDesistiu={desistiu}
            aoUsarDados={usarDados}
            aoMudarEstado={() => abrir("estado")}
          />

          <Seccao
            titulo="Contactos"
            linhas={[
              ...(i.telemovel
                ? [{
                    rotulo: "Telemóvel",
                    valor: (
                      <>
                        <Telemovel numero={i.telemovel} />
                        {i.origem === "formulario" && <span className="interessado__origem"> · dado pela pessoa</span>}
                      </>
                    ),
                  }]
                : [{ rotulo: "Telemóvel", valor: "Não deu" }]),
              { rotulo: "Email", valor: i.email ? <Email endereco={i.email} /> : "Não deu" },
              ...(i.acompanhante && (i.acompanhante.nome || i.acompanhante.email || i.acompanhante.telemovel)
                ? [{ rotulo: "Com quem vem", valor: textoDoAcompanhante(i) }]
                : []),
              { rotulo: "Chegou", valor: `${diaEmLisboa(i.criadoEm)}, por ${textoDoCanal(linha)}` },
            ]}
          >
            <div className="editar-casa__accoes">
              <button type="button" className="o-btn o-btn--secondary o-btn--sm" aria-haspopup="dialog"
                onClick={() => abrir("editar")}>
                <Icone nome="edit" tamanho={16} />
                Editar
              </button>
              <button type="button" className="o-btn o-btn--secondary o-btn--sm" aria-haspopup="dialog"
                onClick={() => abrir("contacto")}>
                <Icone nome="phone" tamanho={16} />
                Registar contacto
              </button>
              {canais.email && (
                <button type="button" className="o-btn o-btn--secondary o-btn--sm" aria-haspopup="dialog"
                  onClick={() => abrirMensagem({
                    titulo: "Escrever por email", mensagem: mensagemLivre(i, voz), escreve: true, resumo: "uma mensagem",
                    dados: { mensagem: "livre" }, tipo: "envio", so: "email",
                  })}>
                  <Icone nome="mail" tamanho={16} />
                  Escrever por email
                </button>
              )}
              {canais.whatsapp && (
                <button type="button" className="o-btn o-btn--secondary o-btn--sm" aria-haspopup="dialog"
                  onClick={() => abrirMensagem({
                    titulo: "Escrever por WhatsApp", mensagem: mensagemLivre(i, voz), escreve: true,
                    resumo: "uma mensagem", dados: { mensagem: "livre" }, tipo: "envio", so: "whatsapp",
                  })}>
                  <Icone nome="chat" tamanho={16} />
                  Escrever por WhatsApp
                </button>
              )}
            </div>
            {i.telemovel && !canais.whatsapp && (
              <p className="o-caption">O WhatsApp só a quem o consentiu ou fez o pedido por ele.</p>
            )}
          </Seccao>

          <Seccao titulo="O que procura" linhas={linhasDaProcura(i, vista)}>
            {(i.duracao === "curta" || i.duracao === "media") && (
              <Nota>
                Pediu menos de um ano. Os modelos da Hooses só escrevem contratos de pessoas com doze meses ou mais, e os
                quartos que lhe servem contam-se por doze meses.
              </Nota>
            )}
          </Seccao>

          <Seccao titulo="Estado" linhas={linhasDoEstado(linha, vista, etiqueta, rascunhoDaProposta)}>
            <div className="editar-casa__accoes">
              {linha.estado === "visita" && (
                <button type="button" className="o-btn o-btn--secondary o-btn--sm" aria-haspopup="dialog"
                  onClick={() => abrir("resultado")}>
                  <Icone nome="calendarCheck" tamanho={16} />
                  Como correu a visita
                </button>
              )}
              {activo && (
                <button type="button" className="o-btn o-btn--secondary o-btn--sm" aria-haspopup="dialog"
                  onClick={() => abrir("visita")}>
                  <Icone nome="calendar" tamanho={16} />
                  {i.visitaEm ? "Mudar a visita" : "Marcar visita"}
                </button>
              )}
              {linha.estado !== "ficou" && (
                <button type="button" className="o-btn o-btn--secondary o-btn--sm" aria-haspopup="dialog"
                  onClick={() => abrir("estado")}>
                  <Icone nome="refresh" tamanho={16} />
                  Mudar estado
                </button>
              )}
            </div>
          </Seccao>

          <Seccao titulo="Quartos que lhe servem">
            <QuartosQueServem servem={q.servem} quase={q.quase} />
            {q.semDados.length > 0 && <p className="o-caption">{q.semDados.join(" ")}</p>}
            {activo && (
              <div className="editar-casa__accoes">
                {(canais.email || canais.whatsapp) && (
                  <button type="button" className="o-btn o-btn--secondary o-btn--sm" aria-haspopup="dialog"
                    onClick={() => abrir("disponibilidade")}>
                    <Icone nome="bed" tamanho={16} />
                    Enviar disponibilidade
                  </button>
                )}
                {linha.estado !== "proposta" && (
                  <button type="button" className="o-btn o-btn--secondary o-btn--sm" aria-haspopup="dialog"
                    onClick={() => abrir("preparar")}>
                    <Icone nome="contract" tamanho={16} />
                    Preparar contrato
                  </button>
                )}
              </div>
            )}
          </Seccao>

          <Seccao titulo="Histórico">
            {linha.movimentos.length === 0 ? (
              <p className="o-caption">Ainda nada aconteceu.</p>
            ) : (
              <ol className="consumos__conta interessado__historico">
                {linha.movimentos.map((m) => {
                  const t = textoDoMovimento(m, vista);
                  return (
                    <li key={m.id} className="interessado__movimento">
                      <span className="interessado__frase">{t.frase}</span>
                      {t.nota && <span className="interessado__nota">{t.nota}</span>}
                      <span className="interessado__quando">{quandoNoHistorico(m.quando)}</span>
                    </li>
                  );
                })}
              </ol>
            )}
          </Seccao>

          <Seccao titulo="Os dados" linhas={linhasDosDados(i)}>
            {i.consentimentoEm ? null : (
              <Nota>
                {i.origem === "gestao"
                  ? "Registado à mão, a pedido da pessoa: guarda-se 90 dias. Se ela preencher o formulário e consentir, "
                    + "passa a 12 meses, e pode receber outros quartos."
                  : "Não consentiu receber outros quartos: guarda-se 90 dias, só para responder ao pedido."}
              </Nota>
            )}
            {linha.aApagar && (
              <Nota tom="aviso">Apaga-se a {data(i.conservarAte)}, com o histórico.</Nota>
            )}
            <div className="editar-casa__accoes">
              {!i.consentimentoEm && activo && (canais.email || canais.whatsapp) && ligacaoDoFormulario && gestoraPronta && (
                <button type="button" className="o-btn o-btn--secondary o-btn--sm" aria-haspopup="dialog"
                  onClick={() => abrirMensagem({
                    titulo: "Enviar a ligação do formulário",
                    mensagem: mensagemDoFormulario(i, enderecoDoFormulario(ligacaoDoFormulario.chave), voz),
                    escreve: false,
                    resumo: "a ligação do formulário",
                    dados: { mensagem: "formulario" },
                    tipo: "envio",
                  })}>
                  <Icone nome="link" tamanho={16} />
                  Enviar a ligação do formulário
                </button>
              )}
              <button type="button" className="o-btn o-btn--secondary o-btn--sm" aria-haspopup="dialog"
                onClick={() => { setApagarComo({ naoContactar: true }); abrir("apagar"); }}>
                Pediu para não ser contactado
              </button>
              <button type="button" className="o-btn o-btn--secondary o-btn--sm" aria-haspopup="dialog"
                onClick={() => { setApagarComo({ naoContactar: false }); abrir("apagar"); }}>
                <Icone nome="trash" tamanho={16} />
                Apagar
              </button>
            </div>
            {!i.consentimentoEm && activo && (!ligacaoDoFormulario || !gestoraPronta) && (
              <p className="o-caption">
                {!gestoraPronta
                  ? "A ligação do formulário só abre quando a entidade gestora tiver a denominação e o email, nas Definições."
                  : "Não há nenhuma ligação do formulário ligada: faz-se nas Definições."}
              </p>
            )}
          </Seccao>
        </div>
      </Folha>

      <FolhaDoInteressado
        aberta={aberta === "editar"}
        aoFechar={fechar}
        interessado={i}
        casas={vista.casas}
        hoje={vista.hoje}
        aoFeito={(frase) => feitoCom(frase)}
      />
      <FolhaDoContacto aberta={aberta === "contacto"} aoFechar={fechar} interessado={i} aoFeito={feitoCom} />
      <FolhaDaVisita
        aberta={aberta === "visita"}
        aoFechar={fechar}
        interessado={i}
        vista={vista}
        voz={voz}
        proposta={q.servem[0]
          ? { casaId: q.servem[0].linha.casa.id, unidadeId: q.servem[0].linha.unidade.tipo === "quarto" ? q.servem[0].linha.unidade.id : null }
          : undefined}
        aoFeito={feitoCom}
        aoAbrir={aoAbrir}
      />
      <FolhaDoResultado aberta={aberta === "resultado"} aoFechar={fechar} interessado={i} aoFeito={feitoCom} />
      <FolhaDoEstado aberta={aberta === "estado"} aoFechar={fechar} interessado={i} aoFeito={feitoCom} />
      <FolhaDaDisponibilidade
        aberta={aberta === "disponibilidade"}
        aoFechar={fechar}
        interessado={i}
        servem={q.servem}
        quase={q.quase}
        escrever={(quartos) => mensagemDaDisponibilidade(i, quartos, voz)}
        aoAbrir={aoAbrir}
      />
      {mensagem && (
        <FolhaDaMensagem
          aberta={aberta === "mensagem"}
          aoFechar={fechar}
          interessado={i}
          titulo={mensagem.titulo}
          mensagem={mensagem.mensagem}
          escreve={mensagem.escreve}
          resumo={mensagem.resumo}
          dados={mensagem.dados}
          tipo={mensagem.tipo}
          so={mensagem.so}
          aoAbrir={aoAbrir}
        />
      )}
      <FolhaDePrepararContrato
        aberta={aberta === "preparar"}
        aoFechar={fechar}
        interessado={i}
        servem={q.servem}
        hoje={vista.hoje}
        aoContinuar={(pedido) => {
          setParaOContrato(pedido);
          setAberta("contrato");
        }}
      />
      <FolhaDoNovoContrato
        aberta={aberta === "contrato"}
        aoFechar={fechar}
        unidadeId={paraOContrato?.unidadeId ?? null}
        interessado={paraOContrato}
      />
      <FolhaDeApagar
        aberta={aberta === "apagar"}
        aoFechar={fechar}
        interessado={i}
        naoContactar={apagarComo.naoContactar}
        aoFeito={() => {
          setAberta(null);
          aoFechar();
        }}
      />
    </>
  );
}

/* As notas que pedem um gesto, à cabeça da ficha: um quarto mostrado que ficou
   ocupado (decisão 23), o prazo de uma proposta que passou, a proposta de dar
   por desistido quem não responde há 14 dias (decisão 11), e um pedido com
   contactos novos (decisão 8). */
function AvisosDaFicha({ linha, nomeDoOcupado, aoAvisar, aoAvisei, aoDesistiu, aoUsarDados, aoMudarEstado }: {
  linha: LinhaDeInteressado;
  nomeDoOcupado: (o: QuartoOcupado) => string;
  aoAvisar: (o: QuartoOcupado) => void;
  aoAvisei: (o: QuartoOcupado) => Promise<void>;
  aoDesistiu: () => Promise<void>;
  aoUsarDados: (movimentoId: string) => Promise<void>;
  aoMudarEstado: () => void;
}) {
  const i = linha.interessado;
  const pedido = linha.pedidoComContactos;
  const contactos = (pedido?.dados.contactos ?? {}) as Record<string, string | undefined>;
  const diferentes = [
    contactos.nome && `o nome ${contactos.nome}`,
    contactos.telemovel && `o telemóvel ${contactos.telemovel}`,
    contactos.email && `o email ${contactos.email}`,
  ].filter((x): x is string => !!x);
  const proporDesistir = linha.estado === "sem_resposta" && (linha.diasSemResposta ?? 0) >= DIAS_PARA_PROPOR_DESISTIR;
  return (
    <>
      {linha.quartosOcupados.map((o) => (
        <div key={o.unidade.unidade.id} className="interessado__aviso">
          <Nota tom="aviso">
            {`O ${nomeDoOcupado(o)} ficou ocupado a ${diaEmLisboa(o.desde)}. Diga-lho, com os quartos que ainda lhe servem.`}
          </Nota>
          <div className="editar-casa__accoes">
            <button type="button" className="o-btn o-btn--secondary o-btn--sm" aria-haspopup="dialog"
              onClick={() => aoAvisar(o)}>
              Avisar
            </button>
            <BotaoDeGuardar className="o-btn o-btn--secondary o-btn--sm" aoCarregar={() => aoAvisei(o)}>
              Avisei
            </BotaoDeGuardar>
          </div>
        </div>
      ))}

      {linha.respostaPassou && i.respostaAte && (
        <div className="interessado__aviso">
          <Nota tom="aviso">{`O prazo para responder à proposta acabou a ${data(i.respostaAte)}.`}</Nota>
          <div className="editar-casa__accoes">
            <button type="button" className="o-btn o-btn--secondary o-btn--sm" aria-haspopup="dialog" onClick={aoMudarEstado}>
              Mudar estado
            </button>
          </div>
        </div>
      )}

      {proporDesistir && (
        <div className="interessado__aviso">
          <Nota tom="aviso">
            {`Não responde há ${contagem(linha.diasSemResposta ?? 0, "dia", "dias")}. Pode passar a Desistiu, porque deixou de responder.`}
          </Nota>
          <div className="editar-casa__accoes">
            <BotaoDeGuardar className="o-btn o-btn--secondary o-btn--sm" aoCarregar={aoDesistiu}>
              Desistiu · deixou de responder
            </BotaoDeGuardar>
          </div>
        </div>
      )}

      {pedido && diferentes.length > 0 && (
        <div className="interessado__aviso">
          <Nota tom="aviso">
            {`Pediu outra vez, a ${diaEmLisboa(pedido.quando)}, com ${diferentes.join(" e ")}. A ficha fica como está até `
              + "escolher usar estes dados."}
          </Nota>
          <div className="editar-casa__accoes">
            <BotaoDeGuardar className="o-btn o-btn--secondary o-btn--sm" aoCarregar={() => aoUsarDados(pedido.id)}>
              Usar estes dados
            </BotaoDeGuardar>
          </div>
        </div>
      )}

      {linha.voltouAPedir && (
        <Nota>Voltou a pedir pelo formulário, depois de a gestão não ter seguido. O estado fica o que era.</Nota>
      )}
    </>
  );
}

/* Os quartos que servem e, por baixo, os que quase servem (decisão 14). */
function QuartosQueServem({ servem, quase }: { servem: readonly Sugestao[]; quase: readonly Sugestao[] }) {
  if (servem.length === 0 && quase.length === 0) {
    return <p className="o-caption">Agora não há quartos que lhe sirvam, nas datas e no preço que indicou.</p>;
  }
  const item = (s: Sugestao, eQuase: boolean) => {
    const u = s.linha.unidade;
    const detalhe = [
      eQuase ? s.porque : `Livre a partir de ${data(s.livreEm)}.`,
      s.aviso,
    ].filter(Boolean).join(" ");
    return (
      <li key={u.id} className="interessado__quarto">
        <span className="interessado__texto">
          <span className="interessado__nome">
            {u.tipo === "casa" ? `${s.linha.casa.nome} (casa inteira)` : `${u.nome} · ${s.linha.casa.nome}`}
          </span>
          <span className="interessado__detalhe">{detalhe}</span>
        </span>
        <span className="interessado__valor">{euros(s.total)}</span>
      </li>
    );
  };
  return (
    <>
      {servem.length > 0 && <ul className="consumos__conta interessado__lista">{servem.map((s) => item(s, false))}</ul>}
      {quase.length > 0 && (
        <>
          <p className="interessado__subtitulo">Quase servem</p>
          <ul className="consumos__conta interessado__lista">{quase.map((s) => item(s, true))}</ul>
        </>
      )}
    </>
  );
}

/* A ligação do formulário a mandar a quem foi registado à mão: a geral, sem
   canal nem casa, que pergunta como soube; sem ela, a primeira ligada. */
/* O dia de um instante que a base guarda com fuso, na hora de Lisboa, como a
   lista o escreve, e não na do aparelho; um dia só ("AAAA-MM-DD") fica como vem. */
function diaEmLisboa(quando: string): string {
  return data(quando.length === 10 ? quando : isoEmLisboa(new Date(quando)).slice(0, 10));
}

/* "22 Set 2026, 18:00", na hora de Lisboa. */
function quandoNoHistorico(quando: string): string {
  const l = isoEmLisboa(new Date(quando));
  return `${data(l.slice(0, 10))}, ${l.slice(11)}`;
}

function escolherLigacao(ligacoes: readonly LigacaoDeInteresse[]): LigacaoDeInteresse | undefined {
  const ligadas = ligacoes.filter((l) => !l.desligadaEm);
  return ligadas.find((l) => !l.canal && !l.casaId) ?? ligadas[0];
}

function textoDoAcompanhante(i: Interessado): string {
  const a = i.acompanhante ?? {};
  return [a.nome, a.telemovel, a.email].filter(Boolean).join(" · ") || "Sem dados";
}

function linhasDaProcura(i: Interessado, vista: VistaDaGestao) {
  const casas = i.casas
    .map((id) => vista.casas.find((c) => c.id === id))
    .filter((c): c is VistaDaGestao["casas"][number] => !!c);
  return [
    { rotulo: "Procura", valor: i.procura ? NOMES_DA_PROCURA[i.procura] : "Não disse" },
    { rotulo: "A partir de", valor: i.maisCedo ? "O mais cedo possível" : i.entrada ? data(i.entrada) : "Não disse" },
    { rotulo: "Por quanto tempo", valor: i.duracao ? NOMES_DA_DURACAO[i.duracao] : "Não disse" },
    { rotulo: "Até quanto por mês", valor: i.orcamento !== undefined ? `${euros(i.orcamento)}, tudo incluído` : "Não disse" },
    {
      rotulo: "Casas",
      valor: casas.length === 0 ? "Qualquer uma" : (
        <>
          {casas.map((c, n) => (
            <span key={c.id}>
              {n > 0 && ", "}
              <Link to={fichaDaCasa(c.id)}>{c.nome}</Link>
            </span>
          ))}
        </>
      ),
    },
    { rotulo: "Estuda ou trabalha", valor: i.ocupacao ? NOMES_DA_OCUPACAO[i.ocupacao] : "Não disse" },
    ...(i.mensagem ? [{ rotulo: "O que disse", valor: <span className="interessado__mensagem-dita">{i.mensagem}</span> }] : []),
  ];
}

function linhasDoEstado(
  linha: LinhaDeInteressado,
  vista: VistaDaGestao,
  etiqueta: { nome: string; classe: string },
  rascunho: string | null,
) {
  const i = linha.interessado;
  const motivo = textoDoMotivo(i);
  const ondeDaVisita = nomeDaUnidade(vista, i.visitaUnidadeId)
    ?? vista.casas.find((c) => c.id === i.visitaCasaId)?.nome;
  return [
    {
      rotulo: "Estado",
      valor: (
        <span className="interessado__etiquetas">
          <span className={etiqueta.classe}>{etiqueta.nome}</span>
          {linha.voltouAPedir && <span className="o-badge">Voltou a pedir</span>}
        </span>
      ),
    },
    ...(motivo ? [{ rotulo: "Porquê", valor: motivo }] : []),
    ...(i.notaDoEstado ? [{ rotulo: "Nota", valor: i.notaDoEstado }] : []),
    ...(linha.estado === "sem_resposta" && linha.diasSemResposta !== undefined
      ? [{ rotulo: "Sem resposta há", valor: contagem(linha.diasSemResposta, "dia", "dias") }]
      : []),
    ...(i.visitaEm
      ? [{ rotulo: "Visita", valor: `${quandoDaVisita(i.visitaEm)}${ondeDaVisita ? `, ${ondeDaVisita}` : ""}` }]
      : []),
    ...(linha.faltas > 0 ? [{ rotulo: "Visitas", valor: `Faltou ${contagem(linha.faltas, "vez", "vezes")}` }] : []),
    ...(rascunho && linha.estado === "proposta"
      ? [{ rotulo: "Proposta", valor: <Link to={fichaDoRascunho(rascunho)}>Ver o contrato em preparação</Link> }]
      : []),
    ...(i.respostaAte && linha.estado === "proposta" ? [{ rotulo: "Resposta até", valor: data(i.respostaAte) }] : []),
    ...(linha.contrato
      ? [{
          rotulo: "Ficou com",
          valor: (
            <Link to={fichaDoContrato(linha.contrato.contrato.id)}>
              {nomeDaUnidade(vista, linha.contrato.unidade.id) ?? "o contrato"}
            </Link>
          ),
        }]
      : []),
  ];
}

function linhasDosDados(i: Interessado) {
  const canais = i.consentimentoCanais.length === 2 ? "por email e WhatsApp"
    : i.consentimentoCanais.includes("whatsapp") ? "por WhatsApp" : "por email";
  return [
    {
      rotulo: "Outros quartos",
      valor: i.consentimentoEm ? `Consentiu a ${diaEmLisboa(i.consentimentoEm)}, ${canais}` : "Não consentiu",
    },
    { rotulo: "Guarda-se até", valor: data(i.conservarAte) },
  ];
}
