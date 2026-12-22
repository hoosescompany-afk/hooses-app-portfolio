import { useState } from "react";
import type { ReactNode } from "react";
import type { PapelDeRegisto } from "./sessao";
import { Icone } from "../lib/Icone";

/** A moldura dos ecrãs de arranque: atmosfera atrás, painel de vidro ao meio.
 *  É o único ecrã centrado da app; tudo o resto alinha à esquerda.
 *  O `destaque` é uma linha curta por baixo do subtítulo, em caixa alta e
 *  madeira, para o que o ecrã quer que se leve dele.
 *
 *  Com `figuras`, duas marionetas do elenco (da série Madeira & Índigo)
 *  espreitam por trás das arestas do painel, com os dedos na borda: a Marta,
 *  a inquilina, à esquerda, a acenar; e o Mário, o proprietário, à direita, a
 *  estender a chave da casa. Pedidas pelo Bruno a 18 de novembro de
 *  2026 para o "Entrar" e o "Criar conta": são decorativas (`alt` vazio), não
 *  mudam o painel nem o fundo, e só aparecem onde há largura para elas (ver
 *  `.arranque__figura`, em `casca.css`). */
export function Arranque({ titulo, subtitulo, destaque, figuras, children, rodape }: {
  titulo: string;
  subtitulo?: string;
  destaque?: string;
  figuras?: boolean;
  children: ReactNode;
  rodape: ReactNode;
}) {
  /* O logótipo anima uma vez ao abrir. Um GIF não se trava por CSS, por isso
     quem pede movimento reduzido recebe o SVG parado. Lido uma só vez: mudar
     de ideias a meio da sessão não deve trocar a imagem por baixo dos olhos. */
  const [comMovimento] = useState(
    () => !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );

  return (
    <div className="arranque">
      <div className="arranque__palco">
      {figuras && (
        <>
          <img className="arranque__figura arranque__figura--esquerda" src="/arranque/marta.webp" alt="" width={390} height={1150} />
          <img className="arranque__figura arranque__figura--direita" src="/arranque/mario.webp" alt="" width={539} height={1150} />
        </>
      )}
      <main className="arranque__painel o-card o-enter">
        <div className="arranque__corpo">
          <header className="arranque__cabecalho">
            <img
              className={`arranque__marca${comMovimento ? " arranque__marca--animado" : ""}`}
              src={comMovimento ? "/marca/logo-animado-uma-vez.gif" : "/marca/logotipo-indigo.svg"}
              alt="Hooses"
            />
            <h1 className="o-h2">{titulo}</h1>
            {subtitulo && <p className="o-body-sm o-text-secondary">{subtitulo}</p>}
            {destaque && <p className="o-overline arranque__destaque">{destaque}</p>}
          </header>
          {children}
        </div>
        <footer className="arranque__rodape">{rodape}</footer>
      </main>
      </div>
    </div>
  );
}

/* O inquilino não aparece aqui: entra por convite do gestor quando assina um
   contrato, de um quarto ou de uma casa inteira, e não por registo próprio. */
const PAPEIS: { valor: PapelDeRegisto; nome: string; nota: string }[] = [
  {
    valor: "proprietario",
    nome: "Sou proprietário",
    nota: "Giro apenas casas minhas para arrendar por quartos ou inteiras.",
  },
  {
    valor: "gestor",
    nome: "Sou gestor",
    nota: "Giro casas minhas e/ou de terceiros para arrendar por quartos ou inteiras.",
  },
];

/** "Qual o seu perfil?", com as mesmas palavras no "Criar conta" e na conta
 *  que ainda não tem organização (`ContaSemOrganizacao`). */
export function EscolhaDoPapel({ papel, desativado, aoMudar }: {
  papel: PapelDeRegisto;
  desativado: boolean;
  aoMudar: (papel: PapelDeRegisto) => void;
}) {
  return (
    <fieldset className="arranque__papeis">
      <legend className="o-field__label">Qual o seu perfil?</legend>
      {PAPEIS.map((opcao) => (
        <label key={opcao.valor} className={`arranque__papel${papel === opcao.valor ? " is-selected" : ""}`}>
          <input
            type="radio"
            name="papel"
            className="o-sr-only"
            value={opcao.valor}
            checked={papel === opcao.valor}
            disabled={desativado}
            onChange={() => aoMudar(opcao.valor)}
          />
          <Icone nome={opcao.valor === "proprietario" ? "key" : "building"} />
          <span className="arranque__papel-texto">
            <span className="arranque__papel-nome">{opcao.nome}</span>
            <span className="o-caption">{opcao.nota}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

/** O nome da organização que a conta cria, opcional nos dois perfis. */
export const ROTULO_DA_ORGANIZACAO = "Organização";
export const EXEMPLO_DA_ORGANIZACAO = "O nome do seu projeto, marca ou empresa.";

/** Separador entre o caminho do Google e o do correio eletrónico. */
export function Ou() {
  return <div className="arranque__ou o-caption">ou</div>;
}

/** Botão do Google. O símbolo é multicolor e vive como recurso de marca, não
 *  no sprite de ícones, que é monocromático e de traço. */
export function BotaoGoogle({ aEsperar, desativado, onClick, texto }: {
  aEsperar: boolean;
  desativado: boolean;
  onClick: () => void;
  texto: string;
}) {
  return (
    <button
      type="button"
      className={`o-btn o-btn--secondary o-btn--lg o-btn--block${aEsperar ? " is-loading" : ""}`}
      disabled={desativado}
      onClick={onClick}
    >
      <img src="/marca/google.svg" alt="" width={18} height={18} />
      {texto}
    </button>
  );
}

/** Mensagem de erro do formulário. Um erro de cada vez, com ícone e rótulo. */
export function Erro({ mensagem }: { mensagem: string }) {
  return (
    <div className="o-alert o-alert--danger o-enter--fade" role="alert">
      <span className="o-alert__icon">
        <Icone nome="alertCircle" />
      </span>
      <div className="o-alert__body">
        <span className="o-alert__text">{mensagem}</span>
      </div>
    </div>
  );
}
