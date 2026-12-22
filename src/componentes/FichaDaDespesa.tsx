import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { Folha } from "./Folha";
import { Nota } from "./Nota";
import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { OQueSeFez } from "./FichaDaUnidade";
import { CampoDoFormulario } from "./CampoDoFormulario";
import { Seccao } from "./Fichas";
import { Icone } from "../lib/Icone";
import { contagem, data, diaEMes, euros } from "../lib/formato";
import { PASSAR_PARA_OS_CREDITOS, categoriaDe, resumoDaRegular, total, vezesDaRegular } from "../despesas/modelo";
import { oQueFaltaAoPlano, planoDoCredito, taxaEscrita } from "../creditos/modelo";
import type { Despesa, DespesaRegular } from "../despesas/modelo";
import { apagar, marcarNaoFeita, terminarRegular } from "../despesas/loja";
import { creditosDaCasa, fichaDaCasa } from "../gestao/casas";
import { fichaDoContrato } from "../gestao/contratos";
import type { LinhaDeDespesa } from "../gestao/despesas";
import "../app/despesas.css";

/** O que a ficha mostra: uma linha da lista (uma avulsa, uma vez de uma regular
 *  ou a prestação de um crédito), ou uma regular inteira, a regra. */
export type AbertaNaFicha =
  | { tipo: "linha"; linha: LinhaDeDespesa; despesa?: Despesa }
  | {
    tipo: "regular"; regular: DespesaRegular; casa: string; onde: string; quem: string;
    /** O nome do crédito para onde passou, na passagem (`deRegular`): então já
     *  não conta, e a ficha só a apaga. */
    passouPara?: string;
  };

/** A ficha de uma despesa (caderno `2026-10-12-despesas.md`), por cima da lista.
 *
 *  **Uma avulsa** diz tudo o que é — o dia, a casa, o sítio, quem paga, o
 *  fornecedor, a ocorrência e o contrato a que está ligada — e edita-se ou
 *  apaga-se. **Uma vez de uma regular** diz o mesmo, e é aí que se marca como
 *  não feita (e se repõe); a regra vê-se à parte. **Uma regular** diz a regra,
 *  as vezes até hoje e quanto somam, e edita-se, termina-se num dia — o que
 *  passou fica — ou apaga-se com as vezes todas, depois de o dizer. **A
 *  prestação de um crédito** (caderno `2026-10-30-creditos.md`, decisão 6) é só
 *  de leitura: conta-se dos créditos da casa, e muda-se na ficha dela.
 *
 *  Não fecha ao fazer: diz o que fez numa frase por cima, como as outras
 *  fichas da gestão. Apagar fecha-a, que já não há o que mostrar. */
export function FichaDaDespesa({ aberta, frase, hoje, aoFechar, aoEditar, aoVerRegra }: {
  aberta: AbertaNaFicha | null;
  frase: string | null;
  hoje: string;
  aoFechar: () => void;
  aoEditar: (o: { despesa: Despesa } | { regular: DespesaRegular }) => void;
  aoVerRegra: (regularId: string) => void;
}) {
  if (!aberta) return <Folha aberta={false} aoFechar={aoFechar} titulo="">{null}</Folha>;
  const chave = aberta.tipo === "linha" ? aberta.linha.lancamento.id : aberta.regular.id;
  if (aberta.tipo === "linha" && aberta.linha.doCredito) {
    return <FichaDaPrestacao key={chave} linha={aberta.linha} aoFechar={aoFechar} />;
  }
  return aberta.tipo === "linha" ? (
    <FichaDaLinha key={chave} aberta={aberta} frase={frase} aoFechar={aoFechar} aoEditar={aoEditar} aoVerRegra={aoVerRegra} />
  ) : (
    <FichaDaRegular key={chave} aberta={aberta} frase={frase} hoje={hoje} aoFechar={aoFechar} aoEditar={aoEditar} />
  );
}

function FichaDaLinha({ aberta, frase, aoFechar, aoEditar, aoVerRegra }: {
  aberta: Extract<AbertaNaFicha, { tipo: "linha" }>;
  frase: string | null;
  aoFechar: () => void;
  aoEditar: (o: { despesa: Despesa }) => void;
  aoVerRegra: (regularId: string) => void;
}) {
  const { linha, despesa } = aberta;
  const l = linha.lancamento;
  const [feito, setFeito] = useState(frase);
  const [aApagar, setAApagar] = useState(false);
  const [recusa, setRecusa] = useState<string | null>(null);
  const categoria = categoriaDe(l.categoria);

  async function alternarFeita() {
    if (!l.regularId) return;
    const resultado = await marcarNaoFeita(l.regularId, l.data, !l.naoFeita);
    if (!resultado.ok) { setRecusa(resultado.razao); return; }
    setRecusa(null);
    setFeito(l.naoFeita ? "Reposta: esta vez volta a contar." : "Marcada como não feita: esta vez deixa de contar.");
  }

  async function confirmarApagar() {
    const resultado = await apagar(l.id);
    if (!resultado.ok) { setRecusa(resultado.razao); return; }
    aoFechar();
  }

  return (
    <Folha
      aberta
      aoFechar={aoFechar}
      titulo={l.descricao}
      subtitulo={`${categoria.nome} · ${linha.casa.nome}`}
      rodape={aApagar ? (
        <>
          <button type="button" className="o-btn" onClick={() => { setAApagar(false); setRecusa(null); }}>Voltar</button>
          <BotaoDeGuardar className="o-btn o-btn--danger" aoCarregar={confirmarApagar}>Apagar</BotaoDeGuardar>
        </>
      ) : l.regularId ? (
        <>
          <button type="button" className="o-btn" onClick={() => aoVerRegra(l.regularId!)}>Ver a regra</button>
          <BotaoDeGuardar className="o-btn o-btn--primary" aoCarregar={alternarFeita}>
            {l.naoFeita ? "Repor esta vez" : "Não foi feita"}
          </BotaoDeGuardar>
        </>
      ) : (
        <>
          <button type="button" className="o-btn" onClick={() => { setAApagar(true); setFeito(null); }}>
            <Icone nome="trash" tamanho={16} />
            Apagar
          </button>
          {despesa && (
            <button type="button" className="o-btn o-btn--primary" onClick={() => aoEditar({ despesa })}>
              <Icone nome="edit" tamanho={16} />
              Editar
            </button>
          )}
        </>
      )}
    >
      <div className="ficha o-stack">
        <OQueSeFez frase={feito} />
        <div className="ficha__estado">
          <span className="o-caption ocorrencia__meta">
            <span><Icone nome="calendar" tamanho={16} />{data(l.data)}</span>
            <span><Icone nome="building" tamanho={16} /><Link to={fichaDaCasa(linha.casa.id)}>{linha.casa.nome}</Link></span>
            <span><Icone nome="mapPin" tamanho={16} />{linha.onde}</span>
            {l.fornecedor && <span><Icone nome="users" tamanho={16} />{l.fornecedor}</span>}
          </span>
          <span className="despesa__valor">{euros(l.valor)}</span>
        </div>

        {l.naoFeita && <Nota tom="aviso">Esta vez não foi feita, e não conta nos totais.</Nota>}
        {l.categoria === "creditos" && <Nota tom="aviso">{PASSAR_PARA_OS_CREDITOS}</Nota>}

        <section className="o-stack">
          <h3 className="o-overline">Quem paga</h3>
          <p className="o-body-sm">
            {linha.quem}
            {linha.contrato && l.quemPaga === "inquilino" && (
              <> · <Link to={fichaDoContrato(linha.contrato.id)}>{linha.contrato.quarto}, ver o contrato</Link></>
            )}
          </p>
        </section>

        {(linha.ocorrencia || (linha.contrato && l.quemPaga !== "inquilino") || linha.regular) && (
          <section className="o-stack">
            <h3 className="o-overline">Ligada a</h3>
            <ul className="despesa__ligacoes">
              {linha.ocorrencia && (
                <li><Icone nome="wrench" tamanho={16} /><Link to={linha.ocorrencia.para}>Ocorrência: {linha.ocorrencia.assunto}</Link></li>
              )}
              {linha.contrato && l.quemPaga !== "inquilino" && (
                <li>
                  <Icone nome="contract" tamanho={16} />
                  <Link to={fichaDoContrato(linha.contrato.id)}>
                    Contrato de {linha.contrato.nomes.join(" e ")}, {linha.contrato.quarto}
                  </Link>
                </li>
              )}
              {linha.regular && (
                <li><Icone nome="refresh" tamanho={16} />Despesa regular: {resumoDaRegular(linha.regular)}</li>
              )}
            </ul>
          </section>
        )}

        {aApagar && <Nota tom="alerta">A despesa sai da lista e dos totais, e não volta.</Nota>}
        {recusa && <Nota tom="alerta">{recusa}</Nota>}
      </div>
    </Folha>
  );
}

/** A prestação de um crédito num mês, só de leitura: o dia, a casa e o valor; com
 *  o plano, os juros, o capital e o que fica em dívida; sem ele, o que falta para
 *  a partir. "Ver os créditos" leva à ficha da casa, onde o crédito se muda. Não
 *  tem "Apagar" nem "Não foi feita": não é uma despesa guardada. */
function FichaDaPrestacao({ linha, aoFechar }: { linha: LinhaDeDespesa; aoFechar: () => void }) {
  const l = linha.lancamento;
  const p = linha.doCredito!;
  const plano = planoDoCredito(p.credito);
  const qual = p.de ? `Prestação ${p.numero} de ${p.de}` : `Prestação ${p.numero}`;
  const comPlano = plano && p.juros !== undefined && p.capital !== undefined && p.emDivida !== undefined;
  return (
    <Folha
      aberta
      aoFechar={aoFechar}
      titulo={l.descricao}
      subtitulo={`Créditos · ${linha.casa.nome}`}
      rodape={(
        <>
          <button type="button" className="o-btn" onClick={aoFechar}>Fechar</button>
          <Link className="o-btn o-btn--primary" to={creditosDaCasa(linha.casa.id)}>
            <Icone nome="building" tamanho={16} />
            Ver os créditos
          </Link>
        </>
      )}
    >
      <div className="ficha o-stack">
        <div className="ficha__estado">
          <span className="o-caption ocorrencia__meta">
            <span><Icone nome="calendar" tamanho={16} />{data(l.data)}</span>
            <span><Icone nome="building" tamanho={16} /><Link to={fichaDaCasa(linha.casa.id)}>{linha.casa.nome}</Link></span>
            <span><Icone nome="creditCard" tamanho={16} />{qual}</span>
          </span>
          <span className="despesa__valor">{euros(l.valor)}</span>
        </div>

        {comPlano ? (
          <Seccao
            titulo="A prestação partida"
            linhas={[
              { rotulo: "Juros", valor: euros(p.juros!) },
              { rotulo: "Capital amortizado", valor: euros(p.capital!) },
              { rotulo: "Fica em dívida", valor: euros(p.emDivida!) },
              ...(p.ultima ? [{ rotulo: "Última prestação", valor: data(p.ultima) }] : []),
            ]}
          />
        ) : (
          p.ultima && <Seccao titulo="O crédito" linhas={[{ rotulo: "Última prestação", valor: data(p.ultima) }]} />
        )}

        {comPlano ? (
          <Nota>
            Nos Relatórios, os juros contam como custo do mês, e o capital, que só desce a dívida, sai do fluxo de caixa.
            {plano.calculado === "taxa" && ` A TAN, ${taxaEscrita(Math.round(plano.taxaAnual * 1000) / 1000)}, calcula-se do montante, da prestação e do prazo.`}
            {plano.calculado === "montante" && ` O montante, ${euros(plano.montante)}, calcula-se da prestação, do prazo e da TAN.`}
          </Nota>
        ) : (
          <Nota>
            {p.semPlano} Escreva {oQueFaltaAoPlano(p.credito)} na ficha da casa, e a prestação parte-se em juros e capital
            sozinha, também nos meses que já passaram.
          </Nota>
        )}

        <Nota>
          Conta-se dos créditos da casa, e não se guarda aqui: muda-se, dá-se por terminado ou apaga-se na ficha da casa,
          na secção Créditos.
        </Nota>
      </div>
    </Folha>
  );
}

function FichaDaRegular({ aberta, frase, hoje, aoFechar, aoEditar }: {
  aberta: Extract<AbertaNaFicha, { tipo: "regular" }>;
  frase: string | null;
  hoje: string;
  aoFechar: () => void;
  aoEditar: (o: { regular: DespesaRegular }) => void;
}) {
  const id = useId();
  const { regular } = aberta;
  const [feito, setFeito] = useState(frase);
  const [acao, setAcao] = useState<"terminar" | "apagar" | null>(null);
  const [fim, setFim] = useState(hoje);
  const [recusa, setRecusa] = useState<string | null>(null);
  const vezes = vezesDaRegular(regular, regular.desde, hoje, hoje);
  const feitas = vezes.filter((v) => !regular.naoFeitas.includes(v));
  const soma = total(feitas.map(() => ({ valor: regular.valor, naoFeita: false })));
  const terminada = Boolean(regular.ate && regular.ate < hoje);
  const { passouPara } = aberta;

  async function confirmar() {
    if (acao === "apagar") {
      const apagada = await apagar(regular.id);
      if (!apagada.ok) { setRecusa(apagada.razao); return; }
      aoFechar();
      return;
    }
    const resultado = await terminarRegular(regular.id, fim);
    if (!resultado.ok) { setRecusa(resultado.razao); return; }
    setAcao(null);
    setRecusa(null);
    setFeito(`Termina a ${diaEMes(fim)}: as vezes até lá ficam, e não há mais.`);
  }

  return (
    <Folha
      aberta
      aoFechar={aoFechar}
      titulo={regular.descricao}
      subtitulo={`Despesa regular · ${aberta.casa}`}
      rodape={acao ? (
        <>
          <button type="button" className="o-btn" onClick={() => { setAcao(null); setRecusa(null); }}>Voltar</button>
          <BotaoDeGuardar className={`o-btn ${acao === "apagar" ? "o-btn--danger" : "o-btn--primary"}`} aoCarregar={confirmar}>
            {acao === "apagar" ? "Apagar" : "Terminar"}
          </BotaoDeGuardar>
        </>
      ) : (
        <>
          <button type="button" className="o-btn" onClick={() => { setAcao("apagar"); setFeito(null); }}>
            <Icone nome="trash" tamanho={16} />
            Apagar
          </button>
          {/* Uma que passou para um crédito já não conta: só se apaga. */}
          {!terminada && !passouPara && (
            <button type="button" className="o-btn" onClick={() => { setAcao("terminar"); setFeito(null); }}>Terminar</button>
          )}
          {!passouPara && (
            <button type="button" className="o-btn o-btn--primary" onClick={() => aoEditar({ regular })}>
              <Icone nome="edit" tamanho={16} />
              Editar
            </button>
          )}
        </>
      )}
    >
      <div className="ficha o-stack">
        <OQueSeFez frase={feito} />
        <div className="ficha__estado">
          <span className="o-caption ocorrencia__meta">
            <span><Icone nome="refresh" tamanho={16} />{resumoDaRegular(regular)}</span>
            <span><Icone nome="mapPin" tamanho={16} />{aberta.onde}</span>
            <span><Icone nome="key" tamanho={16} />Paga: {aberta.quem}</span>
            {regular.fornecedor && <span><Icone nome="users" tamanho={16} />{regular.fornecedor}</span>}
          </span>
          {passouPara ? <span className="o-badge">Já não conta</span> : terminada && <span className="o-badge">Terminada</span>}
        </div>

        {passouPara ? (
          <Nota>
            Passou para o crédito {passouPara}, na secção Créditos da ficha da casa: as vezes desta regra já não contam nas
            Despesas nem nos Relatórios, que a prestação se conta do crédito. Fica guardada até se apagar, e apagá-la não muda
            nenhum total.
          </Nota>
        ) : (
          <>
            {regular.categoria === "creditos" && <Nota tom="aviso">{PASSAR_PARA_OS_CREDITOS}</Nota>}
            <Nota>
              Até hoje, {contagem(vezes.length, "vez", "vezes")}
              {vezes.length > feitas.length ? `, ${vezes.length - feitas.length} delas não feitas` : ""}: {euros(soma)} ao todo.
              Uma vez que não aconteça marca-se na lista, na própria vez.
            </Nota>
          </>
        )}

        {acao === "terminar" && (
          <CampoDoFormulario id={`${id}-fim`} rotulo="Termina a" dica="O último dia em que conta. As vezes até lá ficam.">
            {(ligacao) => (
              <input {...ligacao} className="o-input" type="date" min={regular.desde} value={fim} onChange={(e) => setFim(e.target.value)} />
            )}
          </CampoDoFormulario>
        )}
        {acao === "apagar" && (passouPara ? (
          <Nota tom="alerta">A regra sai da base, e não volta. Nenhum total muda: as prestações contam-se do crédito {passouPara}.</Nota>
        ) : (
          <Nota tom="alerta">
            Apagar a regra apaga também {vezes.length === 1 ? "a vez que já contou" : `as ${vezes.length} vezes que já contou`},
            e os totais dos meses passados mudam. Para deixar de contar daqui para a frente, termine-a.
          </Nota>
        ))}
        {recusa && <Nota tom="alerta">{recusa}</Nota>}
      </div>
    </Folha>
  );
}
