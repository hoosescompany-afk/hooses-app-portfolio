import { useId, useState } from "react";
import { Folha } from "./Folha";
import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { CampoDoFormulario } from "./CampoDoFormulario";
import { Linhas } from "./Fichas";
import { Nota } from "./Nota";
import { ComSufixo, Pilulas } from "./PecasDosCampos";
import { Icone } from "../lib/Icone";
import { euros, nomeDoMes } from "../lib/formato";
import { jaAcabou, valorNoBanco } from "../dados/seed";
import type { Contrato, TipoDaParcela } from "../dados/seed";
import type { LinhaDeContrato } from "../gestao/dados";
import { nomesDosTitulares, ondeFica } from "../gestao/contratos";
import { dia } from "../gestao/quartos";
import { caucaoPassouNaRenovacao, consumosPorAcertar, contasDaCaucao, dividaDeConsumos } from "../contratos/caucao";
import { eDia } from "../contratos/cessacao";
import { acertarCaucao, encerrarCaso } from "../contratos/terminar";
import type { ParteRetida } from "../contratos/terminar";
import { eurosParaEscrever, lerEuros } from "../contratacao/preparacao";

/** O acerto simples da caução (o Bruno, a 17 de Dezembro de 2026: "às vezes eu
 *  devolvo apenas uma parte"; "às vezes considero essa caução a última renda").
 *  Uma pergunta, em vez da liquidação parcela a parcela: devolvi tudo, devolvi
 *  uma parte, ou fiquei com ela. Por baixo é a mesma liquidação
 *  (`acertar_caucao`), e por isso as Receitas e os Relatórios contam igual; a
 *  detalhada, com cláusulas, continua na secção da caução.
 *
 *  O motivo e a nota são só da gestão (`casos_dos_contratos`). O inquilino com
 *  conta vê os valores, e nunca o porquê. */

const cent = (v: number) => Math.round(v * 100);
const mesPorExtenso = (mes: string) => `${nomeDoMes(mes)} de ${mes.slice(0, 4)}`;

type OQueFez = "tudo" | "parte" | "fiquei";
type Porque = "renda" | "aviso" | "estragos" | "outro";

const PORQUES: readonly { id: Porque; nome: string }[] = [
  { id: "renda", nome: "Foi a última renda" },
  { id: "aviso", nome: "Saiu sem avisar a tempo" },
  { id: "estragos", nome: "Estragos ou limpeza" },
  { id: "outro", nome: "Outro motivo" },
];

/** O tipo da parcela de cada motivo: os que são renda contam como renda, com a
 *  comissão de gestão, e os outros não. */
const TIPO_DE: Record<Porque, TipoDaParcela> = {
  renda: "preaviso", aviso: "penal", estragos: "dano", outro: "outra",
};

/** O que falta acertar da caução: tudo, sem nada registado; com uma liquidação,
 *  o que ela deixa por devolver. */
export const faltaAcertar = (c: Contrato) => contasDaCaucao(c)?.falta ?? c.caucao;

/** Se a caução se acerta por aqui: o contrato acabou (ou já saiu), ela não
 *  passou para a renovação, e ainda há o que dizer dela. Uma que entrou na app
 *  já arrumada, sem liquidação, também se acerta: refaz-se. */
export function podeAcertar(linha: LinhaDeContrato, hoje: string): boolean {
  const { contrato: c, renovadoPor } = linha;
  if (c.caucao <= 0 || (!c.saida && !jaAcabou(c, hoje))) return false;
  if (renovadoPor && caucaoPassouNaRenovacao(c, renovadoPor)) return false;
  if (c.cessacao?.caucaoVoltou && !c.caucaoRecebidaEm) return false;
  return c.liquidacao ? cent(faltaAcertar(c)) > 0 : true;
}

/** Se o caso se pode encerrar: o contrato acabou e ainda está entre os ativos. */
export const podeEncerrar = (linha: LinhaDeContrato, hoje: string) =>
  !linha.contrato.caso?.encerradoEm && (Boolean(linha.contrato.saida) || jaAcabou(linha.contrato, hoje));

/** As rendas que a caução pode ter pago: as em atraso e as que só a regra do dia
 *  8 dá por pagas, da mais recente para trás. */
const rendasPossiveis = (linha: LinhaDeContrato) =>
  linha.pagamentos
    .filter((p) => (p.pelaRegra || !p.data) && p.cobertoPelaCaucao === undefined && !p.abatidoNaCaucao)
    .sort((a, b) => b.mes.localeCompare(a.mes));

export function FolhaDoAcertoDaCaucao({ aberta, aoFechar, linha, hoje, aoFeito }: {
  aberta: boolean;
  aoFechar: () => void;
  linha: LinhaDeContrato;
  hoje: string;
  aoFeito: (frase: string) => void;
}) {
  const id = useId();
  const c = linha.contrato;
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [fez, setFez] = useState<OQueFez | null>(null);
  const [valor, setValor] = useState("");
  const [resto, setResto] = useState<"devolver" | "fico">("devolver");
  const [porque, setPorque] = useState<Porque>("renda");
  const [mes, setMes] = useState("");
  const [em, setEm] = useState(hoje);
  const [nota, setNota] = useState("");
  const [encerrar, setEncerrar] = useState(true);
  const [razao, setRazao] = useState<string | null>(null);
  const [tentou, setTentou] = useState(false);
  /* O que faltava ao abrir: depois de gravar, a folha sai com as contas que
     mostrou. */
  const [falta, setFalta] = useState(0);

  const rendas = rendasPossiveis(linha);
  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setFez(null);
      setValor("");
      setResto("devolver");
      setPorque(rendas.length > 0 ? "renda" : "aviso");
      setMes(rendas[0]?.mes ?? "");
      setEm(hoje);
      setNota("");
      setEncerrar(true);
      setRazao(null);
      setTentou(false);
      setFalta(faltaAcertar(c));
    }
  }

  const jaMexida = cent(falta) < cent(c.caucao);
  const escrito = lerEuros(valor);
  const devolvido = fez === "tudo" ? falta : fez === "parte" ? escrito ?? 0 : 0;
  const sobra = Math.max(0, cent(falta) - cent(devolvido)) / 100;
  const retido = fez === "fiquei" ? falta : fez === "parte" && resto === "fico" ? sobra : 0;
  const porDevolver = fez === "parte" && resto === "devolver" ? sobra : 0;
  const fechada = fez !== null && cent(porDevolver) === 0;
  const erroDoValor = fez !== "parte"
    ? null
    : escrito === undefined || escrito <= 0
      ? "Escreva quanto devolveu."
      : cent(escrito) >= cent(falta)
        ? `Uma parte é menos do que ${euros(falta)}. Se devolveu esse valor, escolha "${jaMexida ? "Devolvi o resto" : "Devolvi tudo"}".`
        : null;
  const erroDoDia = !eDia(em) ? "Escreva o dia." : em > hoje ? "O dia não pode ser depois de hoje."
    : c.caucaoRecebidaEm && em < c.caucaoRecebidaEm ? `A caução só entrou a ${dia(c.caucaoRecebidaEm)}.` : null;
  const renda = porque === "renda" ? rendas.find((p) => p.mes === mes) : undefined;
  const consumos = c.liquidacao ? 0 : consumosPorAcertar(c).valor;

  /* O que se reteve, para a base. Uma renda vale até ao que ela pede, e o que
     passar fica retido à parte. O que o inquilino lê não diz porquê. */
  function partes(): ParteRetida[] {
    if (cent(retido) <= 0) return [];
    const generica = { descricao: cent(retido) < cent(c.caucao) ? "Parte da caução retida" : "Caução retida", motivo: "Retida à saída." };
    if (porque !== "renda" || !renda) return [{ tipo: TIPO_DE[porque], valor: retido, ...generica }];
    const daRenda = Math.min(cent(retido), cent(valorNoBanco(renda)));
    const passa = cent(retido) - daRenda;
    return [
      {
        tipo: "renda", mes: renda.mes, valor: daRenda / 100,
        descricao: `Renda de ${mesPorExtenso(renda.mes)}, paga com a caução`, motivo: "Última renda, paga com a caução.",
      },
      ...(passa > 0 ? [{ tipo: "outra" as const, valor: passa / 100, descricao: "Parte da caução retida", motivo: "Retida à saída." }] : []),
    ];
  }

  async function guardar() {
    setTentou(true);
    if (!fez || erroDoValor || erroDoDia) return;
    const r = await acertarCaucao(c.id, {
      em, devolvido, retido: partes(), encerrar: fechada && encerrar,
      ...(retido > 0 ? { motivo: PORQUES.find((p) => p.id === porque)!.nome } : {}),
      ...(nota.trim() ? { nota: nota.trim() } : {}),
    });
    if (!r.ok) {
      setRazao(r.razao);
      return;
    }
    aoFechar();
    const ditos = [
      devolvido > 0 ? `devolveu ${euros(devolvido)}` : null,
      retido > 0 ? `ficou com ${euros(retido)}` : null,
      porDevolver > 0 ? `faltam devolver ${euros(porDevolver)}` : null,
    ].filter(Boolean).join(", ");
    aoFeito(`Guardado: ${ditos}.${fechada && encerrar ? " O caso ficou encerrado, e o contrato saiu dos ativos." : ""}`);
  }

  const opcoes: { id: OQueFez; nome: string }[] = [
    { id: "tudo", nome: jaMexida ? "Devolvi o resto" : "Devolvi tudo" },
    { id: "parte", nome: jaMexida ? "Devolvi mais uma parte" : "Devolvi uma parte" },
    { id: "fiquei", nome: jaMexida ? "Fiquei com o resto" : "Fiquei com ela" },
  ];

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="O que fez com a caução?"
      subtitulo={`${nomesDosTitulares(linha.titulares)} · ${ondeFica(linha)}`}
      rodape={
        <>
          <button type="button" className="o-btn marcar__voltar" onClick={aoFechar}>Cancelar</button>
          <BotaoDeGuardar className="o-btn o-btn--primary" aoCarregar={guardar} desligado={!fez}>Guardar</BotaoDeGuardar>
        </>
      }
    >
      <div className="liquidacao">
        <Linhas linhas={[
          { rotulo: "Caução", valor: euros(c.caucao) },
          ...(jaMexida ? [{ rotulo: "Falta acertar", valor: euros(falta) }] : []),
        ]} />

        <Pilulas
          rotulo="O que fez"
          opcoes={opcoes}
          escolhidas={fez ? [fez] : []}
          aoAlternar={(x) => { setFez(x); setRazao(null); }}
        />

        {fez === "parte" && (
          <>
            <CampoDoFormulario
              id={`${id}-valor`}
              rotulo="Quanto devolveu"
              erro={(tentou || cent(escrito ?? 0) >= cent(falta)) ? erroDoValor : null}
            >
              {(ligacao) => (
                <ComSufixo sufixo="€">
                  <input
                    {...ligacao}
                    className="o-input"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder={eurosParaEscrever(Math.round(cent(falta) / 2) / 100)}
                    value={valor}
                    onChange={(e) => { setValor(e.target.value); setRazao(null); }}
                  />
                </ComSufixo>
              )}
            </CampoDoFormulario>
            <Pilulas
              rotulo={!erroDoValor ? `E os outros ${euros(sobra)}?` : "E o resto?"}
              opcoes={[{ id: "devolver", nome: "Ainda vou devolver" }, { id: "fico", nome: "Fico com eles" }]}
              escolhidas={[resto]}
              aoAlternar={(x) => setResto(x as "devolver" | "fico")}
            />
          </>
        )}

        {(fez === "fiquei" || (fez === "parte" && resto === "fico")) && (
          <>
            <Pilulas
              rotulo="Porquê"
              opcoes={PORQUES}
              escolhidas={[porque]}
              aoAlternar={setPorque}
            />
            {porque === "renda" && rendas.length > 1 && (
              <CampoDoFormulario id={`${id}-mes`} rotulo="Que renda não pagaram">
                {(ligacao) => (
                  <span className="o-select-wrap">
                    <select {...ligacao} className="o-select" value={mes} onChange={(e) => setMes(e.target.value)}>
                      {rendas.map((p) => <option key={p.mes} value={p.mes}>{mesPorExtenso(p.mes)}</option>)}
                    </select>
                  </span>
                )}
              </CampoDoFormulario>
            )}
          </>
        )}

        {fez && (
          <>
            <CampoDoFormulario
              id={`${id}-em`}
              rotulo={fez === "fiquei" ? "Quando decidiu" : "Quando devolveu"}
              erro={erroDoDia}
            >
              {(ligacao) => (
                <input
                  {...ligacao}
                  className="o-input"
                  type="date"
                  max={hoje}
                  value={em}
                  onChange={(e) => { setEm(e.target.value); setRazao(null); }}
                />
              )}
            </CampoDoFormulario>
            <CampoDoFormulario id={`${id}-nota`} rotulo="Nota só para si" opcional dica="O inquilino não a vê, nem o motivo. Vê só os valores.">
              {(ligacao) => (
                <textarea
                  {...ligacao}
                  className="o-input"
                  rows={2}
                  maxLength={1000}
                  value={nota}
                  onChange={(e) => setNota(e.target.value)}
                />
              )}
            </CampoDoFormulario>
            {fechada && (
              <label className="o-choice">
                <input type="checkbox" checked={encerrar} onChange={(e) => setEncerrar(e.target.checked)} />
                <span className="o-choice__box" />
                <span className="o-choice__text">
                  <span>Dar o caso por encerrado</span>
                  <span className="o-choice__desc">O contrato sai dos ativos. Pode reabri-lo quando quiser.</span>
                </span>
              </label>
            )}
            {!erroDoValor && (
              <Linhas linhas={[
                ...(devolvido > 0 ? [{ rotulo: "Devolve", valor: euros(devolvido) }] : []),
                ...(retido > 0 ? [{ rotulo: "Fica com", valor: euros(retido) }] : []),
                ...(porDevolver > 0 ? [{ rotulo: "Falta devolver", valor: euros(porDevolver) }] : []),
              ]} />
            )}
            {consumos > 0 && (
              <Nota>
                Há {euros(consumos)} de consumos acima do limite, que assim não se cobram. Para os descontar, use a
                liquidação detalhada.
              </Nota>
            )}
          </>
        )}
        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
    </Folha>
  );
}

/** "Dar o caso por encerrado", sem passar pela caução: o que ficar por resolver
 *  diz-se antes, e deixa de se pedir. Nada se apaga. */
export function FolhaDeEncerrar({ aberta, aoFechar, linha, aoFeito }: {
  aberta: boolean;
  aoFechar: () => void;
  linha: LinhaDeContrato;
  aoFeito: (frase: string) => void;
}) {
  const id = useId();
  const c = linha.contrato;
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [nota, setNota] = useState("");
  const [razao, setRazao] = useState<string | null>(null);
  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setNota("");
      setRazao(null);
    }
  }

  const rendas = linha.emDivida.reduce((s, p) => s + cent(valorNoBanco(p)), 0) / 100;
  const contas = contasDaCaucao(c);
  const fora = (cent(contas?.dividaPorPagar ?? 0) + Math.max(0, cent(dividaDeConsumos(c).saldo))) / 100;
  const caucao = linha.caucao === "porDevolver" || linha.caucao === "porConfirmar" ? contas?.falta ?? c.caucao : 0;
  const pendentes = [
    ...(rendas > 0 ? [{ rotulo: "Rendas por pagar", valor: euros(rendas) }] : []),
    ...(fora > 0 ? [{ rotulo: "Consumos e outras dívidas", valor: euros(fora) }] : []),
    ...(caucao > 0 ? [{ rotulo: "Caução por acertar", valor: euros(caucao) }] : []),
  ];

  async function encerrar() {
    const r = await encerrarCaso(c.id, nota.trim());
    if (!r.ok) {
      setRazao(r.razao);
      return;
    }
    aoFechar();
    aoFeito("Caso encerrado: o contrato saiu dos ativos.");
  }

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Dar o caso por encerrado?"
      subtitulo={`${nomesDosTitulares(linha.titulares)} · ${ondeFica(linha)}`}
      rodape={
        <>
          <button type="button" className="o-btn marcar__voltar" onClick={aoFechar}>Cancelar</button>
          <BotaoDeGuardar className="o-btn o-btn--primary" aoCarregar={encerrar}>Encerrar</BotaoDeGuardar>
        </>
      }
    >
      <div className="liquidacao">
        {pendentes.length > 0 && <Linhas linhas={pendentes} />}
        <p className="o-body">
          O contrato passa a Terminado e sai dos ativos, dos Inquilinos e do Painel.
          {pendentes.length > 0 ? " O que está por resolver deixa de se pedir, e não conta como recebido." : ""}
          {" "}Nada se apaga, e pode reabri-lo quando quiser.
        </p>
        {caucao > 0 && (
          <Nota>Para as contas ficarem certas, diga antes o que fez com a caução, em "Acertar a caução".</Nota>
        )}
        <CampoDoFormulario id={`${id}-nota`} rotulo="Nota só para si" opcional>
          {(ligacao) => (
            <textarea
              {...ligacao} className="o-input" rows={2} maxLength={1000} value={nota}
              onChange={(e) => setNota(e.target.value)}
            />
          )}
        </CampoDoFormulario>
        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
    </Folha>
  );
}

/** O botão que abre o acerto, o mesmo no cartão do contrato e na secção da
 *  caução. */
export function BotaoDeAcertar({ aoAbrir, rotulo = "Acertar a caução" }: { aoAbrir: () => void; rotulo?: string }) {
  return (
    <button
      type="button"
      className="o-btn o-btn--primary o-btn--sm ficha-do-contrato__accao"
      aria-haspopup="dialog"
      onClick={aoAbrir}
    >
      <Icone nome="safe" tamanho={16} />
      {rotulo}
    </button>
  );
}
