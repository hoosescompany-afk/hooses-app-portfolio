import { useId } from "react";
import type { ReactNode } from "react";
import { Nota } from "./Nota";
import { contagem } from "../lib/formato";
import type { Falta } from "../contratacao/documento";

/** O que se diz por baixo da lista quando quem a mostra não diz outra coisa:
 *  é o caso do contrato em preparação, que é o que as faltas travam. */
const NOTA_POR_OMISSAO = "Enquanto faltar algum, o contrato não pode seguir para assinatura. No documento, cada um "
  + "está assinalado no sítio dele, por extenso.";

/** O que falta ao documento do contrato, numa lista: quantos são no título, e
 *  cada um pela frase inteira, para se ler sem abrir o PDF.
 *
 *  Viveu por cima da folha do contrato, na página do documento, até essa
 *  página sair (caderno de 7 de outubro de 2026, "O contrato abre em PDF"):
 *  passou a viver na ficha do rascunho, no passo do envio, e na ficha do
 *  contrato, no cartão do contrato. A anatomia é a de lá — o título com a
 *  contagem, as frases, a nota.
 *
 *  **Recebe as faltas, não as conta**: quem a mostra já as tem
 *  (`faltasDoDocumento`, ou as `faltas` de um `preencherDocumento`), e contá-las
 *  aqui outra vez lia os quatro modelos por cada lista. Sem faltas, não
 *  aparece.
 *
 *  É uma parte de um cartão e não um cartão: não traz superfície própria, e
 *  não se eleva (regra 6). Quem a quiser sozinha dá-lhe a classe `cartao`. */
export function FaltasDoDocumento({ faltas, nota = NOTA_POR_OMISSAO, nivel = 3, className }: {
  /** As faltas, sem repetições e pela ordem do texto, como o preenchimento as
   *  dá. Só se lê a frase. */
  faltas: readonly Pick<Falta, "frase">[];
  /** A nota de baixo, sempre de aviso. Por omissão, a do contrato em
   *  preparação; `null` tira-a, para quando o cartão já a diz por cima. Um
   *  contrato já assinado precisa de outra: o que lá falta é ao documento que a
   *  app gera, e não ao que se assinou. */
  nota?: ReactNode;
  /** O nível do título. Por omissão 3, porque vive dentro de um cartão que já
   *  tem o seu título de secção. */
  nivel?: 2 | 3 | 4;
  /** Uma classe a mais na caixa, como `cartao` para a mostrar sozinha. */
  className?: string;
}) {
  const idDoTitulo = useId();
  if (faltas.length === 0) return null;
  const Titulo = `h${nivel}` as const;

  return (
    <section
      className={className ? `faltas-do-documento ${className}` : "faltas-do-documento"}
      aria-labelledby={idDoTitulo}
    >
      <Titulo id={idDoTitulo} className="o-overline">
        {contagem(faltas.length, "dado por preencher", "dados por preencher")}
      </Titulo>
      <ul className="faltas-do-documento__lista">
        {faltas.map((f) => <li key={f.frase}>{f.frase}</li>)}
      </ul>
      {nota !== null && <Nota tom="aviso">{nota}</Nota>}
    </section>
  );
}
