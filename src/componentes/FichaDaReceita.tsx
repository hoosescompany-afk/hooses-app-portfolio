import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { Folha } from "./Folha";
import { Nota } from "./Nota";
import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { Email, Linhas, Telemovel } from "./Fichas";
import { OQueSeFez } from "./FichaDaUnidade";
import { CampoDoFormulario } from "./CampoDoFormulario";
import { Icone } from "../lib/Icone";
import { data, diaEMes, euros, nomeDoMes, percentagem } from "../lib/formato";
import { TAXA_DE_RETENCAO_DAS_RENDAS, vencimentoDe } from "../dados/seed";
import { marcarPagamento } from "../pagamentos/loja";
import { apagarReceita } from "../receitas/loja";
import { categoriaDaReceita } from "../receitas/modelo";
import type { ReceitaAvulsa } from "../receitas/modelo";
import { fichaDaCasa } from "../gestao/casas";
import { fichaDoContrato } from "../gestao/contratos";
import { fichaDaEmpresa } from "../empresas/modelo";
import { empresaDe, rubricasDaMensalidade, rubricasDaRetencao, tituloDaLinha } from "../gestao/receitas";
import type { LinhaDeReceita } from "../gestao/receitas";
import "../app/despesas.css";

/** A ficha de uma receita, por cima da lista das Receitas (caderno
 *  `2026-10-12-receitas.md`).
 *
 *  **Uma mensalidade** diz o que pedia, rubrica a rubrica, e como está; e é aqui
 *  que se marca: "Marcar como recebida", com o dia em que entrou, também antes
 *  do vencimento e por cima do dia que a regra presumiu (o Bruno, a 3 de
 *  novembro de 2026: "quero ter a oportunidade de apontar as receitas também
 *  manualmente assim que elas me forem pagas"); e, depois do vencimento, "Marcar
 *  em atraso". Sem marca, vale a regra do dia 8. Uma marca desfaz-se, e a
 *  mensalidade volta ao que dizia; uma que ficou paga com a caução, na
 *  liquidação dela, não se marca aqui. **Uma receita avulsa** edita-se ou
 *  apaga-se. **Uma caução retida** diz quanto, de quê e se entra na base da
 *  comissão, e leva à ficha do contrato, que é onde a caução se liquida.
 *
 *  Não fecha ao fazer: diz o que fez numa frase por cima, como as outras fichas
 *  da gestão, e lê a linha da página, que já traz o que mudou. */
export function FichaDaReceita({ linha, frase, hoje, diaDeVencimento, aoFechar, aoEditar }: {
  linha: LinhaDeReceita | null;
  frase: string | null;
  hoje: string;
  diaDeVencimento: number;
  aoFechar: () => void;
  aoEditar: (receita: ReceitaAvulsa) => void;
}) {
  if (!linha) return <Folha aberta={false} aoFechar={aoFechar} titulo="">{null}</Folha>;
  if (linha.tipo === "mensalidade") {
    return <FichaDaMensalidade key={linha.id} linha={linha} frase={frase} hoje={hoje} diaDeVencimento={diaDeVencimento} aoFechar={aoFechar} />;
  }
  if (linha.tipo === "avulsa") return <FichaDaAvulsa key={linha.id} linha={linha} frase={frase} aoFechar={aoFechar} aoEditar={aoEditar} />;
  return <FichaDaCaucaoRetida key={linha.id} linha={linha} aoFechar={aoFechar} />;
}

const ESTADO: Record<"recebida" | "atraso" | "porVencer", { texto: string; classe: string }> = {
  recebida: { texto: "Recebida", classe: "o-badge--success" },
  atraso: { texto: "Em atraso", classe: "o-badge--danger" },
  porVencer: { texto: "Por vencer", classe: "" },
};

function FichaDaMensalidade({ linha, frase, hoje, diaDeVencimento, aoFechar }: {
  linha: Extract<LinhaDeReceita, { tipo: "mensalidade" }>;
  frase: string | null;
  hoje: string;
  diaDeVencimento: number;
  aoFechar: () => void;
}) {
  const id = useId();
  const { contrato, pagamento, marca, estado } = linha;
  const [feito, setFeito] = useState(frase);
  /* O dia que se propõe: o da marca, o que a regra presumiu (se já passou), ou hoje. */
  const [dia, setDia] = useState(() => marca?.tipo === "recebida"
    ? marca.data
    : pagamento.pelaRegra && pagamento.data && pagamento.data <= hoje ? pagamento.data : hoje);
  const [recusa, setRecusa] = useState<string | null>(null);
  /* A recusa da base, quando não guardou a marca. */
  const [falha, setFalha] = useState<string | null>(null);
  const vence = vencimentoDe(pagamento.mes, diaDeVencimento);
  /* Paga com a caução, na liquidação: é a liquidação que a paga, e é na ficha
     do contrato que se muda. Uma marca não lhe muda nada. */
  const comACaucao = pagamento.abatidoNaCaucao;
  /* Coberta só em parte pela caução: as rubricas valem o resto, que se deve, e
     a parte coberta é caução retida, que tem a sua linha. Coberta por inteiro e
     também entrada à parte (um registo, ou uma marca de recebida), fica como
     entrou (`tambemNaCaucao`): foi paga duas vezes, e a liquidação é que está a
     mais. */
  const cobertoPelaCaucao = pagamento.cobertoPelaCaucao;
  const semResto = Boolean(pagamento.tambemNaCaucao);
  const liquidadaEm = contrato.contrato.liquidacao?.liquidadaEm;
  const naLiquidacao = liquidadaEm ? `, na liquidação dela a ${data(liquidadaEm)}` : ", na liquidação dela";
  const nomeDoMesDela = nomeDoMes(pagamento.mes).toLowerCase();
  /* Num contrato com empresa, é ela que paga e que deve (caderno da empresa
     arrendatária, decisões 4, 6 e 7): a firma, ou "empresa" quando já não está
     na loja; e, quando retém na fonte, o que entra no banco é o valor da linha. */
  const empresa = empresaDe(contrato);
  const empresaId = contrato.contrato.empresa;
  const retido = linha.retidoNaFonte;
  const transfere = empresa === null
    ? ""
    : `, e a ${empresa} transfere ${euros(linha.valor)}${retido ? `, sem os ${euros(retido)} que retém na fonte` : ""}`;

  /* Grava a marca e, aceite, diz o que se fez; recusada, diz porquê. */
  async function marcar(nova: Parameters<typeof marcarPagamento>[2], frase: string) {
    setFalha(null);
    const r = await marcarPagamento(contrato.contrato.id, pagamento.mes, nova);
    if (!r.ok) { setFalha(r.razao); return; }
    setFeito(frase);
  }
  const emAtraso = () => marcar(
    { tipo: "atraso" },
    `Marcada em atraso: a mensalidade de ${nomeDoMesDela} deixa de contar como recebida e entra nas dívidas do contrato.`,
  );
  async function recebida() {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) { setRecusa("Escreva o dia em que entrou."); return; }
    if (dia > hoje) { setRecusa("O dia não pode ser depois de hoje."); return; }
    if (marca?.tipo === "recebida" && marca.data === dia) { setRecusa("Já está marcada como recebida nesse dia."); return; }
    setRecusa(null);
    await marcar({ tipo: "recebida", data: dia }, `Marcada como recebida a ${diaEMes(dia)}.`);
  }
  const desfazer = () => marcar(
    null, "A marca saiu: a mensalidade volta ao que estava registado, ou à regra do dia de pagamento.",
  );

  /* O dia em que entrou escreve-se em tudo o que não tem um pagamento
     registado: por vencer, em atraso, dada por paga pela regra (que só presume
     o dia), ou já marcada (para o mudar). Um registo com dia fica como está. */
  const pelaRegra = estado === "recebida" && !marca && Boolean(pagamento.pelaRegra);
  const dizODia = !comACaucao && (estado !== "recebida" || pelaRegra || marca?.tipo === "recebida");
  const botaoRecebida = (rotulo: string) => (
    <BotaoDeGuardar className="o-btn o-btn--primary" aoCarregar={recebida}>{rotulo}</BotaoDeGuardar>
  );
  const rodape = comACaucao ? undefined : estado !== "recebida" ? (
    <>
      {marca && <BotaoDeGuardar className="o-btn" aoCarregar={desfazer}>Desfazer a marca</BotaoDeGuardar>}
      {botaoRecebida("Marcar como recebida")}
    </>
  ) : marca?.tipo === "recebida" ? (
    <>
      <BotaoDeGuardar className="o-btn" aoCarregar={desfazer}>Desfazer a marca</BotaoDeGuardar>
      {botaoRecebida("Mudar o dia")}
    </>
  ) : pelaRegra ? (
    <>
      <BotaoDeGuardar className="o-btn" aoCarregar={emAtraso}>Marcar em atraso</BotaoDeGuardar>
      {botaoRecebida("Marcar como recebida")}
    </>
  ) : (
    <>
      {marca && <BotaoDeGuardar className="o-btn" aoCarregar={desfazer}>Desfazer a marca</BotaoDeGuardar>}
      <BotaoDeGuardar className="o-btn o-btn--primary" aoCarregar={emAtraso}>Marcar em atraso</BotaoDeGuardar>
    </>
  );

  return (
    <Folha
      aberta
      aoFechar={aoFechar}
      titulo={`Mensalidade de ${nomeDoMesDela} · ${tituloDaLinha(linha, false)}`}
      subtitulo={linha.casa.nome}
      rodape={rodape}
    >
      <div className="ficha o-stack">
        <OQueSeFez frase={feito} />
        <div className="ficha__estado">
          <span className="o-caption ocorrencia__meta">
            {empresa !== null && empresaId && (
              <span><Icone nome="building" tamanho={16} />Paga pela <Link to={fichaDaEmpresa(empresaId)}>{empresa}</Link></span>
            )}
            <span><Icone nome="user" tamanho={16} />{contrato.titulares.map((t) => t.nome).join(" e ")}</span>
            <span><Icone nome="calendar" tamanho={16} />Vence a {data(vence)}</span>
            <span><Icone nome="contract" tamanho={16} /><Link to={fichaDoContrato(contrato.contrato.id)}>Ver o contrato</Link></span>
          </span>
          <span className={`o-badge ${ESTADO[estado].classe}`.trim()}>
            {comACaucao ? "Paga com a caução" : ESTADO[estado].texto}
          </span>
        </div>

        <Linhas linhas={[...rubricasDaMensalidade(pagamento), ...rubricasDaRetencao(linha)]} />

        {retido !== undefined && (
          <Nota>
            A {empresa ?? "empresa"} retém na fonte {euros(retido)}, {percentagem(TAXA_DE_RETENCAO_DAS_RENDAS / 100)} da renda
            habitacional, e entrega-os às Finanças por conta do IRS do senhorio. Não se devem: o recibo declara a
            mensalidade inteira, e o retido desconta-se no IRS do ano.
          </Nota>
        )}

        {comACaucao && (
          <Nota>
            Paga com a caução a {data(comACaucao)}, na liquidação dela. Não passou por transferência: a caução
            liquida-se, e muda-se, na ficha do contrato.
          </Nota>
        )}
        {!comACaucao && cobertoPelaCaucao !== undefined && (semResto ? (
          <Nota tom="aviso">
            A caução cobriu esta mensalidade por inteiro{naLiquidacao}, mas ela também entrou à parte: a liquidação não
            a devia ter posto na caução. Desfaça a liquidação na ficha do contrato e faça-a outra vez sem esta renda.
          </Nota>
        ) : (
          <Nota>
            A caução cobriu {euros(cobertoPelaCaucao)} desta mensalidade{naLiquidacao}. O valor desta linha é o resto,
            {estado === "recebida" ? " que já entrou" : " que falta pagar"}: a parte coberta conta como caução retida, e a
            liquidação muda-se na ficha do contrato.
          </Nota>
        ))}
        {!comACaucao && estado === "recebida" && pagamento.data && (
          <Nota>
            {marca?.tipo === "recebida"
              ? `Marcada como recebida a ${data(pagamento.data)}. Para outro dia, escreva-o e carregue em "Mudar o dia".`
              : pelaRegra
                ? `Dada por recebida a ${data(pagamento.data)}, pela regra: as mensalidades contam-se pagas até ao dia ${diaDeVencimento}${transfere}. Se entrou noutro dia, escreva-o e marque-a como recebida; se não entrou, marque-a em atraso.`
                : `Recebida a ${data(pagamento.data)}.`}
          </Nota>
        )}
        {estado === "porVencer" && (
          <Nota>
            Vence a {data(vence)}. Se já entrou, marque-a como recebida, com o dia. Sem marca, conta como recebida no
            dia {diaDeVencimento}{transfere}, e a partir do dia seguinte pode marcá-la em atraso.
          </Nota>
        )}
        {estado === "atraso" && (
          <Nota tom="aviso">
            {marca?.tipo === "atraso" ? "Marcada em atraso." : "Em atraso."}
            {empresa !== null ? ` A ${empresa} deve ${euros(linha.valor)}.` : ""} Quando entrar, marque-a como recebida, com o dia.
          </Nota>
        )}
        {estado === "atraso" && contrato.empresa && (contrato.empresa.email || contrato.empresa.telefone) && (
          <Linhas
            linhas={[
              ...(contrato.empresa.contactoNome ? [{ rotulo: "Contacto", valor: contrato.empresa.contactoNome }] : []),
              ...(contrato.empresa.email ? [{ rotulo: "Email", valor: <Email endereco={contrato.empresa.email} /> }] : []),
              ...(contrato.empresa.telefone ? [{ rotulo: "Telefone", valor: <Telemovel numero={contrato.empresa.telefone} /> }] : []),
            ]}
          />
        )}
        {dizODia && (
          <CampoDoFormulario id={`${id}-dia`} rotulo="Dia em que entrou" erro={recusa}>
            {(ligacao) => (
              <input {...ligacao} className="o-input" type="date" value={dia} max={hoje} onChange={(e) => setDia(e.target.value)} />
            )}
          </CampoDoFormulario>
        )}
        {falha && <Nota tom="alerta">{falha}</Nota>}
      </div>
    </Folha>
  );
}

function FichaDaAvulsa({ linha, frase, aoFechar, aoEditar }: {
  linha: Extract<LinhaDeReceita, { tipo: "avulsa" }>;
  frase: string | null;
  aoFechar: () => void;
  aoEditar: (receita: ReceitaAvulsa) => void;
}) {
  const [aApagar, setAApagar] = useState(false);
  const [recusa, setRecusa] = useState<string | null>(null);
  const r = linha.receita;
  const categoria = categoriaDaReceita(r.categoria);

  async function confirmarApagar() {
    const razao = await apagarReceita(r.id);
    if (razao) { setRecusa(razao); return; }
    aoFechar();
  }
  return (
    <Folha
      aberta
      aoFechar={aoFechar}
      titulo={r.descricao}
      subtitulo={`${categoria.nome} · ${linha.casa.nome}`}
      rodape={aApagar ? (
        <>
          <button type="button" className="o-btn" onClick={() => { setAApagar(false); setRecusa(null); }}>Voltar</button>
          <BotaoDeGuardar className="o-btn o-btn--danger" aoCarregar={confirmarApagar}>Apagar</BotaoDeGuardar>
        </>
      ) : (
        <>
          <button type="button" className="o-btn" onClick={() => setAApagar(true)}>
            <Icone nome="trash" tamanho={16} />
            Apagar
          </button>
          <button type="button" className="o-btn o-btn--primary" onClick={() => aoEditar(r)}>
            <Icone nome="edit" tamanho={16} />
            Editar
          </button>
        </>
      )}
    >
      <div className="ficha o-stack">
        <OQueSeFez frase={frase} />
        <div className="ficha__estado">
          <span className="o-caption ocorrencia__meta">
            <span><Icone nome="calendar" tamanho={16} />{data(r.data)}</span>
            <span><Icone nome="building" tamanho={16} /><Link to={fichaDaCasa(linha.casa.id)}>{linha.casa.nome}</Link></span>
            {linha.contrato && (
              <span>
                <Icone nome="user" tamanho={16} />
                <Link to={fichaDoContrato(linha.contrato.contrato.id)}>{linha.contrato.titulares.map((t) => t.nome).join(" e ")}</Link>
              </span>
            )}
          </span>
          <span className="despesa__valor">{euros(r.valor)}</span>
        </div>
        <Nota>Conta nos Relatórios em "Outras receitas". Não entra na base da comissão de gestão, que é a renda.</Nota>
        {aApagar && <Nota tom="alerta">A receita sai da lista e dos totais, e não volta.</Nota>}
        {recusa && <Nota tom="alerta">{recusa}</Nota>}
      </div>
    </Folha>
  );
}

/** Uma parte retida da caução: o que é — as parcelas que cobriu, numa caução
 *  liquidada, ou o motivo da devolução, numa sem liquidação —, se conta como
 *  renda, na base da comissão, e a ficha do contrato, que é onde a caução se
 *  liquida e se muda. Aqui não se mexe em nada. A dívida da saída dada por
 *  paga vem pela mesma linha, com as parcelas que pagou, e diz "Pago" em vez de
 *  "Retido": entrou à parte, e não da caução. */
function FichaDaCaucaoRetida({ linha, aoFechar }: {
  linha: Extract<LinhaDeReceita, { tipo: "caucao" }>;
  aoFechar: () => void;
}) {
  const c = linha.contrato.contrato;
  /* A dívida que a liquidação deixou fora da caução, dada por paga num dia
     ("Dívida da saída paga", `receitasDaLiquidacao`): é dinheiro que entrou à
     parte, e não caução retida. */
  const dividaPaga = linha.dividaPaga;
  return (
    <Folha
      aberta
      aoFechar={aoFechar}
      titulo={tituloDaLinha(linha, false)}
      subtitulo={linha.casa.nome}
      rodape={<Link className="o-btn o-btn--primary" to={fichaDoContrato(c.id)}>Ver contrato</Link>}
    >
      <div className="ficha o-stack">
        <div className="ficha__estado">
          <span className="o-caption ocorrencia__meta">
            <span><Icone nome="calendar" tamanho={16} />{data(linha.data)}</span>
            <span><Icone nome="user" tamanho={16} />{linha.contrato.titulares.map((t) => t.nome).join(" e ")}</span>
          </span>
          <span className="despesa__valor">{euros(linha.valor)}</span>
        </div>
        {linha.liquidada ? (
          /* Não pelas `Linhas`, que levam o rótulo por chave: duas parcelas
             podem ter o mesmo nome (duas cadeiras partidas). */
          <dl className="consumos__conta">
            {linha.partes.map((p, i) => (
              <div key={`${i}-${p.descricao}`} className="consumos__linha">
                <dt>{p.descricao}</dt>
                <dd>
                  {Math.round(p.coberto * 100) < Math.round(p.valor * 100)
                    ? `${euros(p.coberto)} de ${euros(p.valor)}`
                    : euros(p.coberto)}
                </dd>
              </div>
            ))}
            <div className="consumos__linha">
              <dt>{dividaPaga ? "Pago" : "Retido"}</dt>
              <dd>{euros(linha.valor)}</dd>
            </div>
          </dl>
        ) : (
          <Linhas
            linhas={[
              { rotulo: "Caução", valor: euros(c.caucao) },
              { rotulo: "Devolvida", valor: euros(c.caucaoDevolvida?.valor ?? 0) },
              { rotulo: "Retida", valor: euros(linha.valor) },
              { rotulo: "Motivo", valor: linha.motivo || "—" },
            ]}
          />
        )}
        <Nota>
          {linha.comoRenda
            ? "Conta como receita e como renda: entra na base da comissão de gestão."
            : "Conta nos Relatórios em \"Outras receitas\". Não entra na base da comissão de gestão, que é a renda."}
          {dividaPaga
            ? ` Pago à parte a ${data(linha.data)}: é o que a caução não cobria na liquidação. Regista-se, e desfaz-se,`
              + " na ficha do contrato."
            : linha.liquidada
              ? " Saiu da liquidação da caução, que se faz e se muda na ficha do contrato."
              : " A caução muda-se na ficha do contrato."}
        </Nota>
      </div>
    </Folha>
  );
}
