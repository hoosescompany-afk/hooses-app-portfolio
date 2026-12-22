import { useId, useRef } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { ErroDoCampo } from "./CampoDoFormulario";
import { Icone } from "../lib/Icone";

/** Peças dos formulários das folhas de edição da casa (a do espaço e a das
 *  regras), que qualquer outra folha pode usar: a escolha em pílulas, a unidade
 *  dentro do campo e o campo de hora. Feitas das classes que já havia, e não de
 *  CSS novo. */

/** Um grupo de escolhas em pílulas, como o "Onde" de levantar uma ocorrência e
 *  a duração da reserva: as pílulas soltas do painel branco
 *  (`o-segment__item marcar__duracao`, em `levantar__pilulas`), a quebrar para a
 *  linha de baixo em vez de rolarem.
 *
 *  **Uma escolha só é um grupo de rádio**, e anda-se nele pelas setas, como no
 *  `Seletor`: é uma paragem de Tab só, a da escolhida, e as setas escolhem.
 *  **Várias escolhas** (`multipla`) são caixas de escolha, e cada pílula é a sua
 *  paragem. As duas vestem-se pelo `aria-checked`, que é o que a biblioteca pinta.
 *
 *  O erro e a dica são do grupo, por baixo dele, e o primeiro botão leva o
 *  `aria-invalid` quando há erro: é aí que o foco vai quando se tenta guardar. */
export function Pilulas<T extends string | number>({
  rotulo, opcoes, escolhidas, aoAlternar, multipla = false, erro, dica,
}: {
  rotulo: string;
  /** Cada opção, com o ícone à frente do nome quando o tem (16, da biblioteca). */
  opcoes: readonly { id: T; nome: string; icone?: string }[];
  /** As escolhidas: uma, ou nenhuma, num grupo de rádio. */
  escolhidas: readonly T[];
  /** Num grupo de rádio só se chama com uma opção que ainda não estava
   *  escolhida; com `multipla`, a cada toque, para marcar ou desmarcar. */
  aoAlternar: (id: T) => void;
  multipla?: boolean;
  erro?: string | null;
  dica?: ReactNode;
}) {
  const id = useId();
  const grupo = useRef<HTMLDivElement>(null);
  /* Sem nenhuma escolhida, a paragem é a primeira: o grupo tem de se poder
     alcançar na mesma. */
  const paragem = (opcoes.find((o) => escolhidas.includes(o.id)) ?? opcoes[0])?.id;
  const descrito = [erro ? `${id}-erro` : null, dica ? `${id}-dica` : null].filter(Boolean).join(" ") || undefined;

  function aoTeclar(evento: KeyboardEvent<HTMLDivElement>) {
    if (multipla) return;
    const botoes = [...(grupo.current?.querySelectorAll<HTMLButtonElement>("[role='radio']") ?? [])];
    const daqui = botoes.indexOf(evento.target as HTMLButtonElement);
    if (daqui < 0) return;
    const ultimo = botoes.length - 1;
    const destino = evento.key === "ArrowRight" || evento.key === "ArrowDown" ? (daqui === ultimo ? 0 : daqui + 1)
      : evento.key === "ArrowLeft" || evento.key === "ArrowUp" ? (daqui === 0 ? ultimo : daqui - 1)
        : evento.key === "Home" ? 0
          : evento.key === "End" ? ultimo
            : null;
    if (destino === null) return;
    evento.preventDefault();
    botoes[destino].focus();
    if (!escolhidas.includes(opcoes[destino].id)) aoAlternar(opcoes[destino].id);
  }

  return (
    <div className={erro ? "o-field is-error" : "o-field"}>
      <span className="o-field__label" id={`${id}-rotulo`}>{rotulo}</span>
      <div
        ref={grupo}
        className="levantar__pilulas"
        role={multipla ? "group" : "radiogroup"}
        aria-labelledby={`${id}-rotulo`}
        aria-describedby={descrito}
        onKeyDown={aoTeclar}
      >
        {opcoes.map((o, i) => {
          const sim = escolhidas.includes(o.id);
          return (
            <button
              key={String(o.id)}
              type="button"
              role={multipla ? "checkbox" : "radio"}
              aria-checked={sim}
              aria-invalid={erro && i === 0 ? true : undefined}
              tabIndex={multipla || o.id === paragem ? 0 : -1}
              className="o-segment__item marcar__duracao o-pressable"
              onClick={() => { if (multipla || !sim) aoAlternar(o.id); }}
            >
              {o.icone && <Icone nome={o.icone} tamanho={16} />}
              {o.nome}
            </button>
          );
        })}
      </div>
      {erro && <ErroDoCampo id={`${id}-erro`}>{erro}</ErroDoCampo>}
      {dica && <span className="o-field__hint" id={`${id}-dica`}>{dica}</span>}
    </div>
  );
}

/** A unidade do valor dentro do campo, à direita: "dias", "pessoas". É a do
 *  "Novo contrato" (`condicoes__sufixo`), do tamanho do que se escreve ao lado,
 *  e não se carrega nela. */
export function ComSufixo({ sufixo, children }: { sufixo: string; children: ReactNode }) {
  return (
    <span className="o-input-group o-input-group--trail">
      {children}
      <span
        className={`o-input-group__trail condicoes__sufixo${sufixo.length > 1 ? " condicoes__sufixo--longo" : ""}`}
        aria-hidden="true"
      >
        {sufixo}
      </span>
    </span>
  );
}

/** Um campo de hora, "HH:MM", com o seletor do aparelho. Sem erro nem dica
 *  próprios: um campo de hora anda quase sempre aos pares (abre e fecha, das e
 *  às), e o erro e a dica são do par, por baixo dele — `descrito` aponta-lhes. */
export function CampoDeHora({ id, rotulo, valor, erro = false, descrito, aoMudar }: {
  id: string;
  rotulo: string;
  valor: string;
  erro?: boolean;
  descrito?: string;
  aoMudar: (valor: string) => void;
}) {
  return (
    <div className={erro ? "o-field is-error" : "o-field"}>
      <label className="o-field__label" htmlFor={id}>{rotulo}</label>
      <input
        id={id}
        className="o-input"
        type="time"
        value={valor}
        aria-invalid={erro ? true : undefined}
        aria-describedby={descrito}
        onChange={(e) => aoMudar(e.target.value)}
      />
    </div>
  );
}
