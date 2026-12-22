import { Folha } from "./Folha";
import { Icone } from "../lib/Icone";
import { data } from "../lib/formato";
import type { Novidade } from "../residente/dados";

/** O conteúdo de uma notificação, por inteiro.
 *
 *  Abrir uma notificação tem de dar o que ela anuncia, e não atirar para uma
 *  página onde é preciso voltar a encontrá-la. O texto está aqui; o botão do
 *  rodapé leva a onde aquilo vive, para quem quiser o contexto à volta — e diz
 *  o destino pelo nome, em vez de um "ver mais" que serve para tudo e não
 *  promete nada. */
export function FolhaDeNovidade({ novidade, aoFechar, aoIr }: {
  novidade: Novidade | null;
  aoFechar: () => void;
  aoIr: (para: string) => void;
}) {
  if (!novidade) return <Folha aberta={false} aoFechar={aoFechar} titulo="">{null}</Folha>;

  return (
    <Folha
      aberta
      aoFechar={aoFechar}
      titulo={novidade.titulo}
      subtitulo={`${novidade.detalhe} · ${data(novidade.quando)}`}
      rodape={
        /* O botão só aparece quando há mesmo mais para ver. O aviso cabe
           inteiro aqui: mandá-lo para uma página onde está o mesmo texto era
           dar-lhe um caminho para lado nenhum. */
        novidade.para ? (
          <>
            <button type="button" className="o-btn marcar__voltar" onClick={aoFechar}>
              Fechar
            </button>
            <button
              type="button"
              className="o-btn o-btn--primary"
              onClick={() => aoIr(novidade.para as string)}
            >
              <Icone nome="arrowRight" tamanho={20} />
              {novidade.acao}
            </button>
          </>
        ) : (
          <button type="button" className="o-btn o-btn--primary" onClick={aoFechar}>
            Fechar
          </button>
        )
      }
    >
      {/* `pre-line` guarda as mudanças de linha de quem escreveu: um aviso da
          gestão vem muitas vezes em parágrafos curtos, e juntá-los tira-lhe o
          fio. */}
      <p className="o-body-sm ficha__texto">{novidade.texto}</p>
    </Folha>
  );
}
