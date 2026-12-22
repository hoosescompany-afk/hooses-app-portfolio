import type { ReactNode } from "react";
import { CampoDoFormulario } from "./CampoDoFormulario";
import { ComSufixo } from "./PecasDosCampos";
import { Nota } from "./Nota";
import { CUSTOS_DE_AQUISICAO } from "../investimento/modelo";
import type { CampoDoInvestimento, InvestimentoEscrito } from "../investimento/modelo";
import "../app/contratacao.css";
import "../app/folhas-da-casa.css";

/** Os campos do investimento de uma casa (caderno
 *  `docs/cadernos/2026-10-12-rentabilidade.md`, ponto 2): a compra, os custos
 *  de comprar, a área e, na ficha, uma avaliação. Servem a folha da ficha da
 *  casa e o passo "Compra" do "Nova casa", com as mesmas palavras.
 *
 *  Tudo opcional, e diz-se à cabeça. As obras não estão aqui: registam-se nas
 *  Despesas, como "Obras e equipamento", e a nota di-lo. Os créditos também não,
 *  desde 30 de outubro de 2026 (caderno `2026-10-30-creditos.md`, decisão 2):
 *  acrescentam-se na ficha da casa, na secção Créditos, e a nota também o diz.
 *  Quem os mostra decide quando aparece o erro de cada um (`erroDe`). */
export function CamposDoInvestimento({ id, escrita, aoMudar, erroDe, aoSair, comAvaliacao = true }: {
  id: string;
  escrita: InvestimentoEscrito;
  aoMudar: (escrita: InvestimentoEscrito) => void;
  erroDe: (campo: CampoDoInvestimento) => string | undefined;
  aoSair: (campo: CampoDoInvestimento) => void;
  /** A avaliação escrita, que no "Nova casa" não se pede. */
  comAvaliacao?: boolean;
}) {
  const euro = (campo: CampoDoInvestimento, rotulo: string, valor: string, mudar: (v: string) => void, dica?: ReactNode) => (
    <CampoDoFormulario id={`${id}-${campo}`} rotulo={rotulo} dica={dica} erro={erroDe(campo)}>
      {(ligacao) => (
        <ComSufixo sufixo="€">
          <input
            {...ligacao}
            className="o-input"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={valor}
            onChange={(e) => mudar(e.target.value)}
            onBlur={() => aoSair(campo)}
          />
        </ComSufixo>
      )}
    </CampoDoFormulario>
  );
  const dia = (campo: CampoDoInvestimento, rotulo: string, valor: string, mudar: (v: string) => void) => (
    <CampoDoFormulario id={`${id}-${campo}`} rotulo={rotulo} erro={erroDe(campo)}>
      {(ligacao) => (
        <input
          {...ligacao}
          className="o-input"
          type="date"
          value={valor}
          onChange={(e) => mudar(e.target.value)}
          onBlur={() => aoSair(campo)}
        />
      )}
    </CampoDoFormulario>
  );
  const comSufixo = (campo: CampoDoInvestimento, rotulo: string, sufixo: string, valor: string, mudar: (v: string) => void, dica?: string) => (
    <CampoDoFormulario id={`${id}-${campo}`} rotulo={rotulo} dica={dica} erro={erroDe(campo)}>
      {(ligacao) => (
        <ComSufixo sufixo={sufixo}>
          <input
            {...ligacao}
            className="o-input"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={valor}
            onChange={(e) => mudar(e.target.value)}
            onBlur={() => aoSair(campo)}
          />
        </ComSufixo>
      )}
    </CampoDoFormulario>
  );

  return (
    <>
      <Nota>
        Tudo opcional. Com o preço e o dia da compra, os Relatórios mostram a rentabilidade do investimento. As obras e o
        equipamento registam-se nas Despesas, como "Obras e equipamento", e somam a este investimento. Os créditos,
        também o que pagou a compra, acrescentam-se {comAvaliacao ? "" : "depois "}na ficha da casa, na secção Créditos.
      </Nota>

      <fieldset className="folha-da-casa__grupo">
        <legend className="o-overline">A compra</legend>
        <div className="condicoes__par">
          {euro("preco", "Preço de compra", escrita.preco, (preco) => aoMudar({ ...escrita, preco }), "O da escritura.")}
          {dia("dataDaCompra", "Dia da compra", escrita.dataDaCompra, (dataDaCompra) => aoMudar({ ...escrita, dataDaCompra }))}
        </div>
        {comSufixo(
          "area", "Área", "m²", escrita.area, (area) => aoMudar({ ...escrita, area }),
          "A área bruta privativa da caderneta. Serve para estimar quanto vale a casa hoje, pelo INE.",
        )}
      </fieldset>

      <fieldset className="folha-da-casa__grupo">
        <legend className="o-overline">Custos de aquisição</legend>
        <div className="condicoes__par">
          {CUSTOS_DE_AQUISICAO.map((c) => (
            <div key={c.campo}>
              {euro(c.campo, c.nome, escrita.aquisicao[c.campo], (v) => aoMudar({ ...escrita, aquisicao: { ...escrita.aquisicao, [c.campo]: v } }))}
            </div>
          ))}
        </div>
      </fieldset>

      {comAvaliacao && (
        <fieldset className="folha-da-casa__grupo">
          <legend className="o-overline">Avaliação</legend>
          <div className="condicoes__par">
            {euro("valorDaAvaliacao", "Valor da avaliação", escrita.avaliacao.valor, (valor) => aoMudar({ ...escrita, avaliacao: { ...escrita.avaliacao, valor } }))}
            {dia("dataDaAvaliacao", "Dia da avaliação", escrita.avaliacao.data, (data) => aoMudar({ ...escrita, avaliacao: { ...escrita.avaliacao, data } }))}
          </div>
          <CampoDoFormulario id={`${id}-quem`} rotulo="Quem avaliou" opcional>
            {(ligacao) => (
              <input
                {...ligacao}
                className="o-input"
                type="text"
                autoComplete="off"
                placeholder="Banco, perito avaliador"
                value={escrita.avaliacao.quem}
                onChange={(e) => aoMudar({ ...escrita, avaliacao: { ...escrita.avaliacao, quem: e.target.value } })}
              />
            )}
          </CampoDoFormulario>
          <Nota>Uma avaliação do banco ou de um perito manda sobre a estimativa do INE. Sem ela, a app estima pela área.</Nota>
        </fieldset>
      )}
    </>
  );
}
