import type { ReactNode } from "react";
import { Icone } from "../lib/Icone";

/** O que um campo de escrever recebe para ser acessível: o id que a etiqueta
 *  aponta, se está em erro, e o que o descreve. Espalha-se no `<input>`. */
export type LigacaoDoCampo = {
  id: string;
  "aria-invalid"?: true;
  "aria-describedby"?: string;
};

/** Um campo de formulário com a etiqueta, a dica e o erro no sítio deles: o
 *  `.o-field` da biblioteca, com a ligação entre as peças feita uma vez.
 *
 *  Nasceu para o formulário do convite, onde há catorze campos e cada um
 *  precisa das mesmas quatro coisas: um `<label>` real, `aria-invalid` quando
 *  está em erro, `aria-describedby` a apontar para o erro e para a dica (o
 *  erro primeiro, que é o que importa ouvir), e o erro por palavras, com o
 *  ícone alinhado pela primeira linha. Escritas à mão catorze vezes, uma
 *  acabava sem o `htmlFor` e outra com o id da dica trocado.
 *
 *  O campo em si é de quem o usa — `<input>`, `<select>`, de data, de
 *  telefone —, e recebe a ligação pela função: assim o componente não tem de
 *  saber que tipo de campo é, nem repetir as dezenas de atributos de um
 *  `<input>`.
 *
 *  **O erro mostra-se quando quem usa o decide**: aqui só se desenha o que vier
 *  em `erro`. Quando o mostrar — depois de sair do campo, ou ao tentar avançar —
 *  é da página, que é quem sabe se a pessoa ainda está a meio de escrever. */
export function CampoDoFormulario({ id, rotulo, dica, erro, opcional = false, children }: {
  id: string;
  rotulo: string;
  dica?: ReactNode;
  /** O erro a mostrar, por palavras, ou nada. */
  erro?: string | null;
  /** Escreve "opcional" na etiqueta. Os obrigatórios não levam marca: são
   *  quase todos, e um asterisco em cada um não diz nada. */
  opcional?: boolean;
  children: (ligacao: LigacaoDoCampo) => ReactNode;
}) {
  const idDoErro = `${id}-erro`;
  const idDaDica = `${id}-dica`;
  const descrito = [erro ? idDoErro : null, dica ? idDaDica : null].filter(Boolean).join(" ");
  return (
    <div className={`o-field${erro ? " is-error" : ""}`}>
      <label className="o-field__label" htmlFor={id}>
        {rotulo}
        {opcional && <span className="campo__opcional">opcional</span>}
      </label>
      {children({
        id,
        ...(erro ? { "aria-invalid": true as const } : {}),
        ...(descrito ? { "aria-describedby": descrito } : {}),
      })}
      {erro && <ErroDoCampo id={idDoErro}>{erro}</ErroDoCampo>}
      {dica && <span className="o-field__hint" id={idDaDica}>{dica}</span>}
    </div>
  );
}

/** O erro de um campo, ou de um grupo de opções: o ícone de alerta à frente,
 *  pela primeira linha, e a frase que diz o que fazer. Fica fora dos campos de
 *  escrever para servir também um `<fieldset>` e uma caixa de escolha, que
 *  não passam pelo `CampoDoFormulario`. */
export function ErroDoCampo({ id, children }: { id: string; children: ReactNode }) {
  return (
    <span className="o-field__error" id={id}>
      <Icone nome="alertCircle" tamanho={16} />
      <span>{children}</span>
    </span>
  );
}
