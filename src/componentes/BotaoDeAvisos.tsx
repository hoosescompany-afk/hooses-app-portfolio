import { useState } from "react";
import { Icone } from "../lib/Icone";
import { Folha } from "./Folha";
import { estadoDaPermissao, pedirPermissao, podeNotificar } from "../residente/conversa";

/** Ligar os avisos de mensagem nova.
 *
 *  **Só aparece quando há alguma coisa a fazer.** Com a permissão já dada, o
 *  botão sai da barra: um interruptor que só tem uma posição é ruído, e desligar
 *  não é connosco — isso vive nas definições do browser, e um botão nosso a
 *  dizer "desligar" que na verdade não desliga nada seria mentira.
 *
 *  **E não se pede sozinho.** O pedido do browser aparece uma vez na vida deste
 *  site: gasto num momento em que a pessoa não percebe porquê, fica gasto para
 *  sempre — negado, e a app não o pode voltar a pedir. Por isso é um gesto
 *  explícito, com um sino e uma palavra, e não um sobressalto ao abrir a
 *  página. Houve aqui um pedido automático à primeira mensagem enviada; saiu
 *  quando este botão entrou, porque dois caminhos para a mesma caixa do sistema
 *  é um a mais. */
export function BotaoDeAvisos() {
  const [estado, setEstado] = useState(estadoDaPermissao());
  const [aviso, setAviso] = useState<"indisponivel" | "recusado" | null>(null);

  /* Com a permissão dada não há nada a fazer, e o botão sai. Nos outros casos
     fica — **inclusive quando a API não existe**. Esteve a desaparecer nesse
     caso, e o resultado foi o pior dos dois mundos: no telemóvel, onde a app se
     abre por um endereço `http` da rede local, o Chrome esconde o `Notification`
     por inteiro e o botão simplesmente não aparecia. Quem olha não distingue
     "isto aqui não dá" de "isto está avariado". Agora aparece e diz. */
  if (estado === "granted") return null;

  async function ligar() {
    if (!podeNotificar()) { setAviso("indisponivel"); return; }
    if (Notification.permission === "denied") { setAviso("recusado"); return; }
    const resposta = await pedirPermissao();
    setEstado(resposta === "indisponivel" ? "denied" : resposta);
    if (resposta === "denied") setAviso("recusado");
  }

  return (
    <>
      <button
        type="button"
        className="o-btn o-btn--icon o-btn--ghost o-pressable"
        aria-label="Avisar-me quando chegar uma mensagem"
        title="Avisar-me quando chegar uma mensagem"
        onClick={ligar}
      >
        <Icone nome="bell" tamanho={20} />
      </button>

      {aviso && (
        <Folha
          aberta
          aoFechar={() => setAviso(null)}
          titulo={aviso === "recusado"
            ? "Os avisos ficaram bloqueados"
            : "Os avisos não estão disponíveis aqui"}
          rodape={(
            <button
              type="button"
              className="o-btn o-btn--primary o-pressable"
              onClick={() => setAviso(null)}
            >
              Entendido
            </button>
          )}
        >
          {aviso === "recusado" ? (
            <div className="o-stack">
              <p className="o-body">
                O browser guardou a resposta e a app não volta a perguntar —
                insistir num pedido que já levou não é o caminho.
              </p>
              <p className="o-body">
                Para mudar: carregue no cadeado ao lado do endereço, procure as
                notificações e ponha-as em <strong>Permitir</strong>.
              </p>
            </div>
          ) : (
            <div className="o-stack">
              <p className="o-body">
                Os avisos do sistema só existem em páginas servidas em{" "}
                <strong>https</strong> ou em <strong>localhost</strong>. Esta está
                aberta num endereço da rede local em http, e aí o browser esconde a
                API por inteiro — é a mesma razão por que o microfone também não
                funciona daqui.
              </p>
              <p className="o-body">
                No iPhone há ainda uma condição a mais: os avisos web só funcionam
                com a app instalada no ecrã principal, a partir do iOS 16.4.
              </p>
              <p className="o-body">
                E, mesmo com tudo isso, <strong>um aviso com a app fechada
                precisa de servidor</strong> — hoje só chegam com a página aberta,
                ainda que noutro separador.
              </p>
            </div>
          )}
        </Folha>
      )}
    </>
  );
}
