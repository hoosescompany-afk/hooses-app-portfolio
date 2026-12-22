import { useId, useState } from "react";
import type { ReactNode } from "react";
import { Nota } from "./Nota";
import { Icone } from "../lib/Icone";
import { euros } from "../lib/formato";
import type { TipoDeUnidade } from "../dados/seed";
import { dia } from "../gestao/quartos";
import { avisosDoModelo, caucaoSugerida, lerCondicoes } from "../contratacao/preparacao";
import {
  DURACAO_MAXIMA_EM_MESES, DURACAO_MINIMA_EM_MESES, MAXIMO_DO_MOTIVO_DO_PRAZO, duracaoMinima, pedeMotivoDoPrazo,
} from "../contratacao/rascunhos";
import type { CampoDasCondicoes, CondicoesEscritas } from "../contratacao/preparacao";
import { contratoComModeloDaHooses, useModelosDaOrganizacao } from "../modelos/loja";

/** As condições de um contrato, em campos: o início, a duração com o fim já
 *  escrito, as rubricas e a caução. São as do passo "Condições" do "Novo
 *  contrato" e as do "Mudar condições" da ficha do rascunho — os mesmos campos,
 *  as mesmas regras (`contratacao/preparacao.ts`).
 *
 *  **Os erros dizem-se junto ao campo, e só quando servem.** Um campo a meio não
 *  é um erro: o erro aparece quando se sai do campo, ou quando se tenta avançar
 *  (`mostrarErros`), e quem chama põe então o foco no primeiro. Até lá, as
 *  dicas dizem o que se espera.
 *
 *  O que se lê enquanto se escreve fica à vista: o dia em que acaba, o total
 *  da mensalidade e a caução que se propõe. E o que os modelos de contrato não
 *  sabem escrever diz-se aqui, antes de o rascunho existir (`avisosDoModelo`).
 *
 *  Numa casa inteira só há a renda: a provisão de consumos e a taxa de serviços
 *  são zero (a água e a luz ficam em nome de quem arrenda), e os modelos de casa
 *  inteira não as escrevem. Ficam com o valor da unidade, sem campo.
 *
 *  E numa casa inteira, no fim, a caixa da cópia do certificado energético no
 *  Anexo II, desligada por omissão (decisão do Bruno a 11 de outubro de 2026).
 *  Os modelos de quarto não têm Anexo II, e num quarto não aparece.
 *
 *  **A caixa e os avisos são do texto da Hooses**, e desde 12 de outubro de
 *  2026 só aparecem quando o contrato se vai escrever com ele (caderno
 *  `docs/cadernos/2026-10-11-modelos-e-importar-contrato.md`, "O que muda a 12
 *  de outubro"): a cópia é uma alínea do Anexo II dos modelos da Hooses, e o
 *  prazo de um ano, a caução do quarto e as duas rendas da casa inteira são
 *  frases deles. Num modelo próprio da organização não há nada disso a dizer —
 *  as correcções e as condicionais não lhe tocam —, e a dica da caução deixa
 *  de falar do modelo. Pergunta-se à loja dos modelos
 *  (`contratoComModeloDaHooses`), subscrita, para a caixa aparecer ou sair
 *  quando outro separador troca um modelo. Sem `titulares` — no "Novo
 *  contrato", antes do passo deles —, basta que um dos dois lugares do tipo
 *  seja o da Hooses: o contrato ainda pode acabar por se escrever com ele.
 *
 *  **Com uma empresa arrendatária** (`empresa`) o lugar é um só, o do modelo
 *  com empresa, e o prazo pode ficar abaixo de um ano (art. 1095.º, n.º 3, do
 *  Código Civil): de 1 a 360 meses, e abaixo de 12 aparece, logo a seguir às
 *  datas, o campo do motivo, que o contrato escreve e que é obrigatório. */
export function CamposDasCondicoes({
  escritas, aoMudar, aoEscolherACopia, tipo, mostrarErros, sobreAsDatas, titulares, empresa = false,
}: {
  escritas: CondicoesEscritas;
  aoMudar: (campo: CampoDasCondicoes, valor: string) => void;
  /** A caixa da cópia do certificado, que não é texto e não passa pelos
   *  erros. */
  aoEscolherACopia: (anexar: boolean) => void;
  /** Quarto ou casa inteira: decide as rubricas que se mostram e os avisos. */
  tipo: TipoDeUnidade;
  /** Mostrar os erros de todos os campos, e não só dos que já se deixaram:
   *  quem chama liga-o quando se tenta avançar. */
  mostrarErros: boolean;
  /** O que se diz das datas contra os contratos que já há, logo a seguir a
   *  elas (`sobreposicaoDasDatas`). */
  sobreAsDatas?: ReactNode;
  /** Quantos titulares o contrato já tem, quando já se sabe: é o que escolhe
   *  o modelo (de um ou de dois arrendatários). No "Mudar condições" são os
   *  convites do rascunho; no "Novo contrato" ainda não se sabe. */
  titulares?: number;
  /** Se quem arrenda é uma empresa: escolhe o modelo com empresa, o prazo que
   *  se aceita e o campo do motivo. */
  empresa?: boolean;
}) {
  const id = useId();
  /* Só para voltar a desenhar quando um modelo se troca: a pergunta de baixo
     lê a loja. */
  useModelosDaOrganizacao();
  const daHooses = contratoComModeloDaHooses(tipo, titulares, undefined, empresa);
  const [deixados, setDeixados] = useState<ReadonlySet<CampoDasCondicoes>>(new Set());
  const leitura = lerCondicoes(escritas, { empresa });
  const erroDe = (campo: CampoDasCondicoes) =>
    (mostrarErros || deixados.has(campo) ? leitura.erros[campo] : undefined);
  const deixar = (campo: CampoDasCondicoes) => {
    if (!deixados.has(campo)) setDeixados(new Set(deixados).add(campo));
  };

  const avisos = leitura.lidas && daHooses ? avisosDoModelo(tipo, leitura.lidas, empresa) : [];
  /* O motivo aparece quando a duração escrita já diz menos de um ano, mesmo com
     outro campo por acertar: quem escreve "6" vê logo o que mais lhe pedem. */
  const mesesEscritos = /^\d{1,3}$/.test(escritas.duracaoMeses.trim()) ? Number(escritas.duracaoMeses.trim()) : undefined;
  const comMotivo = mesesEscritos !== undefined && mesesEscritos >= duracaoMinima(empresa)
    && pedeMotivoDoPrazo(mesesEscritos, empresa);
  /* A caução que se propõe, para a dica: das rubricas que já se leem. */
  const proposta = leitura.rubricas && caucaoSugerida(tipo, leitura.rubricas);

  /* Um campo, com o rótulo, a dica e o erro ligados a ele: o leitor de ecrã
     lê a dica ao entrar e o erro quando o há. */
  const campo = (c: CampoDasCondicoes, rotulo: string, dica: ReactNode, entrada: {
    tipoDoCampo?: "date" | "text";
    modo?: "numeric" | "decimal";
    sufixo?: string;
    /** Um texto de uma frase ou duas, numa caixa de várias linhas. */
    linhas?: number;
  }) => {
    const erro = erroDe(c);
    const idDoCampo = `${id}-${c}`;
    const descricao = [dica && `${idDoCampo}-dica`, erro && `${idDoCampo}-erro`].filter(Boolean).join(" ");
    const caixa = entrada.linhas ? (
      <textarea
        id={idDoCampo}
        className="o-textarea"
        rows={entrada.linhas}
        value={escritas[c]}
        aria-invalid={erro ? true : undefined}
        aria-describedby={descricao || undefined}
        onChange={(e) => aoMudar(c, e.target.value)}
        onBlur={() => deixar(c)}
      />
    ) : (
      <input
        id={idDoCampo}
        className="o-input"
        type={entrada.tipoDoCampo ?? "text"}
        inputMode={entrada.modo}
        autoComplete="off"
        value={escritas[c]}
        aria-invalid={erro ? true : undefined}
        aria-describedby={descricao || undefined}
        onChange={(e) => aoMudar(c, e.target.value)}
        onBlur={() => deixar(c)}
      />
    );
    return (
      <div className={erro ? "o-field is-error" : "o-field"}>
        <label className="o-field__label" htmlFor={idDoCampo}>{rotulo}</label>
        {entrada.sufixo ? (
          <span className="o-input-group o-input-group--trail">
            {caixa}
            <span
              className={`o-input-group__trail condicoes__sufixo${entrada.sufixo.length > 1 ? " condicoes__sufixo--longo" : ""}`}
              aria-hidden="true"
            >
              {entrada.sufixo}
            </span>
          </span>
        ) : caixa}
        {dica && <span id={`${idDoCampo}-dica`} className="o-field__hint">{dica}</span>}
        {erro && (
          <span id={`${idDoCampo}-erro`} className="o-field__error">
            <Icone nome="alertCircle" tamanho={16} />
            {erro}
          </span>
        )}
      </div>
    );
  };

  return (
    <div className="condicoes">
      <div className="condicoes__par">
        {campo("inicio", "Início", "O primeiro dia do contrato.", { tipoDoCampo: "date" })}
        {campo(
          "duracaoMeses",
          "Duração",
          leitura.fim
            ? <>Termina a <strong>{dia(leitura.fim)}</strong>.</>
            : empresa
              ? `De ${duracaoMinima(true)} a ${DURACAO_MAXIMA_EM_MESES} meses. Abaixo de ${DURACAO_MINIMA_EM_MESES}, com o motivo.`
              : `De ${DURACAO_MINIMA_EM_MESES} a ${DURACAO_MAXIMA_EM_MESES} meses.`,
          { modo: "numeric", sufixo: "meses" },
        )}
      </div>
      {comMotivo && campo(
        "motivoDoPrazo",
        "Motivo do prazo",
        <>
          Porque dura menos de um ano: um fim especial transitório, como a deslocação profissional de quem a empresa
          aloja (art. 1095.º, n.º 3, do Código Civil). O contrato escreve-o a seguir a dois pontos, e por isso começa
          em minúscula. Até {MAXIMO_DO_MOTIVO_DO_PRAZO} caracteres.
        </>,
        { linhas: 3 },
      )}
      {sobreAsDatas}

      <fieldset className="condicoes__grupo">
        <legend className="o-field__label">Mensalidade</legend>
        <div className={tipo === "casa" ? "condicoes__rubricas condicoes__rubricas--uma" : "condicoes__rubricas"}>
          {campo("rendaHabitacional", "Renda", null, { modo: "decimal", sufixo: "€" })}
          {tipo === "quarto" && campo("provisaoDeConsumos", "Consumos", null, { modo: "decimal", sufixo: "€" })}
          {tipo === "quarto" && campo("taxaDeServicos", "Serviços", null, { modo: "decimal", sufixo: "€" })}
        </div>
        <p className="condicoes__total">
          <span>Total mensal</span>
          <span className="condicoes__valor">
            {leitura.mensalidade !== undefined ? euros(leitura.mensalidade) : "Por acertar"}
          </span>
        </p>
      </fieldset>

      {campo(
        "caucao",
        "Caução",
        tipo === "casa"
          ? <>
            Duas rendas{daHooses ? ", como o modelo de casa inteira escreve" : " por omissão"}
            {proposta !== undefined && <>: {euros(proposta)}</>}.
          </>
          : <>Duas mensalidades por omissão{proposta !== undefined && <>: {euros(proposta)}</>}.</>,
        { modo: "decimal", sufixo: "€" },
      )}

      {/* Uma escolha do documento, e não um valor: fica depois do dinheiro,
          e a linha de baixo diz o que acontece sem ela e o que fazer com ela —
          a app não junta a cópia ao PDF. Só com o modelo da Hooses, que é o que
          tem a alínea. */}
      {tipo === "casa" && daHooses && (
        <label className="o-choice">
          <input
            type="checkbox"
            checked={escritas.anexarCertificadoEnergetico}
            onChange={(e) => aoEscolherACopia(e.target.checked)}
          />
          <span className="o-choice__box" />
          <span className="o-choice__text">
            <span>Juntar ao Anexo II a cópia do certificado energético</span>
            <span className="o-choice__desc">
              Sem ela, o contrato identifica o certificado pelo número e pela validade. Com ela, a cópia vai no
              email com o contrato: a app não a junta ao PDF.
            </span>
          </span>
        </label>
      )}

      {avisos.map((a) => <Nota key={a} tom="aviso">{a}</Nota>)}
    </div>
  );
}
