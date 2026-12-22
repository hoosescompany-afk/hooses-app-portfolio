import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Folha } from "./Folha";
import { Nota } from "./Nota";
import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { CampoDoFormulario } from "./CampoDoFormulario";
import { Icone } from "../lib/Icone";
import { contagem, data, euros, nomeDoMes } from "../lib/formato";
import { iconeDosConsumos, nomeDosConsumos } from "../dados/seed";
import type { Fatura } from "../dados/seed";
import { fecharComDiasEmFalta } from "../consumos/loja";
import { diaDeLisboa } from "../consumos/modelo";
import { etiquetaDoMes, fraseDaFalta, fraseDaOrigem, fraseDoDestino } from "../gestao/mesesDeConsumos";
import type { MesDaCasa, NomesDosContratos } from "../gestao/mesesDeConsumos";

/** Os meses de consumos de uma casa, na Utilização da gestão (caderno das contas
 *  do excedente, decisões 2, 6, 7 e 10): a lista dos meses, cada um com o
 *  estado, e o acerto do escolhido. **O acerto é do mês do calendário**: o custo
 *  de cada dia vem de todas as facturas que o cobrem, e o que a casa passa do
 *  limite (a soma das provisões de quem lá morou, cada uma pelos dias) reparte-se pelos dias de cada
 *  contrato. A base fecha o mês sozinha quando tem as facturas todas; até lá a
 *  conta é a da app, provisória, e não se cobra nada. */

const mesPorExtenso = (mes: string) => `${nomeDoMes(mes)} de ${mes.slice(0, 4)}`;

/** Os meses mostram-se aos seis, dos mais recentes para trás. */
const DE_CADA_VEZ = 6;

/** A lista dos meses: cada um leva ao seu acerto (`?acerto=`), com o estado e o
 *  essencial numa linha. */
export function ListaDosMeses({ meses, escolhido, enderecoDoMes, aoEscolher }: {
  meses: readonly MesDaCasa[];
  escolhido: string;
  enderecoDoMes: (mes: string) => { pathname: string; search: string };
  aoEscolher: () => void;
}) {
  const [quantos, setQuantos] = useState(DE_CADA_VEZ);
  /* O escolhido fica sempre à vista, mesmo que seja mais antigo. */
  const indice = meses.findIndex((m) => m.mes === escolhido);
  const visiveis = meses.slice(0, Math.max(quantos, indice + 1));
  const restantes = meses.length - visiveis.length;

  return (
    <section className="o-card">
      <div className="o-card__body painel__cartao">
        <div className="grafico__titulos">
          <h2 className="grafico__titulo">Os meses</h2>
          <p className="o-caption grafico__subtitulo">O acerto de cada mês do calendário, do mais recente para trás</p>
        </div>
        <ul className="consumos__conta painel__lista uso__lista">
          {visiveis.map((m) => {
            const etiqueta = etiquetaDoMes(m);
            const agora = m.mes === escolhido;
            return (
              <li key={m.mes}>
                <Link
                  className="residente__alvo residente__item uso__linha uso__linha--ligacao uso__mes"
                  to={enderecoDoMes(m.mes)}
                  aria-current={agora ? "true" : undefined}
                  data-escolhido={agora ? "" : undefined}
                  replace
                  onClick={aoEscolher}
                >
                  <span className="residente__icone uso__icone" aria-hidden="true">
                    <Icone nome={m.estado === "fechado" ? "calendarCheck" : "calendar"} tamanho={20} />
                  </span>
                  <span className="residente__texto">
                    <span className="uso__titulo">{mesPorExtenso(m.mes)}</span>
                    <span className="o-caption">{legendaDoMes(m)}</span>
                  </span>
                  <span className="uso__direita">
                    <span className={etiqueta.classe}>{etiqueta.texto}</span>
                  </span>
                  <Icone nome="chevronRight" tamanho={16} className="residente__seta" />
                </Link>
              </li>
            );
          })}
        </ul>
        {restantes > 0 && (
          <button type="button" className="o-btn o-btn--ghost" onClick={() => setQuantos((q) => q + DE_CADA_VEZ)}>
            Mostrar {contagem(Math.min(restantes, DE_CADA_VEZ), "mês anterior", "meses anteriores")}
          </button>
        )}
      </div>
    </section>
  );
}

/** A linha de um mês na lista: o que se gastou e o que passou do limite, ou o
 *  que falta. */
function legendaDoMes(m: MesDaCasa): string {
  if (m.antesDoAcerto) {
    return m.falta.length > 0 ? `${fraseDaFalta(m.falta, data)} Sem acerto na app.` : `${euros(m.total)} de consumos · sem acerto na app`;
  }
  if (m.estado === "semAcerto") return "Ninguém pagou provisão de consumos";
  const gasto = `${euros(m.total)} de consumos`;
  const amais = m.excesso > 0 ? ` · ${euros(m.excesso)} acima do limite` : " · dentro do limite";
  if (m.estado === "fechado") return `${gasto}${amais}`;
  if (!m.acabou) return `${gasto} até agora · provisório`;
  if (m.estado === "completo") return `${gasto}${amais} · fecha-se esta noite`;
  return fraseDaFalta(m.falta, data);
}

/** O acerto de um mês: em que ponto está, a conta da casa, o que cada contrato
 *  paga a mais e para onde vai, os dias sem quem pague e as facturas de onde
 *  tudo vem. */
export function AcertoDoMes({ mes, faturas, nomes, enderecoDaFatura, aoFecharComFalta }: {
  mes: MesDaCasa;
  /** As facturas da casa, para dizer por qual o mês fechou. */
  faturas: readonly Fatura[];
  nomes: NomesDosContratos;
  enderecoDaFatura: (id: string) => { pathname: string; search: string };
  /** Abre a folha de fechar com dias em falta; só num mês acabado por completar. */
  aoFecharComFalta: () => void;
}) {
  const etiqueta = etiquetaDoMes(mes);
  const fechado = mes.estado === "fechado";
  const pagantes = Math.round((mes.total - mes.naoAtribuido) * 100) / 100;

  return (
    <section className="o-card" aria-labelledby="acerto-do-mes">
      <div className="o-card__body painel__cartao">
        <div className="grafico__titulos">
          <h2 id="acerto-do-mes" className="grafico__titulo">O acerto de {mesPorExtenso(mes.mes).replace(/^./, (c) => c.toLowerCase())}</h2>
          <p className="o-caption grafico__subtitulo">
            <span className={etiqueta.classe}>{etiqueta.texto}</span>{" "}
            {subtituloDoMes(mes, faturas, nomes)}
          </p>
        </div>

        {mes.estado === "provisorio" && mes.acabou && (
          <Nota tom="aviso">
            {fraseDaFalta(mes.falta, data)} O mês fecha-se sozinho quando chegarem as facturas que faltam, e até lá a conta
            é provisória e não se cobra nada. Se uma factura não vai chegar (um intervalo entre fornecedores, um consumo
            pago por outro), feche-o com os dias em falta: esses dias ficam para o senhorio.
          </Nota>
        )}
        {mes.estado === "provisorio" && mes.acabou && (
          <div>
            <button type="button" className="o-btn" onClick={aoFecharComFalta}>
              <Icone nome="lock" tamanho={20} />
              Fechar com dias em falta
            </button>
          </div>
        )}
        {fechado && mes.falta.length > 0 && (
          <Nota>
            Fechou com dias em falta, que ficaram para o senhorio: {fraseDaFalta(mes.falta, data).replace(/^Faltam? /, "").replace(/\.$/, "")}.
            {mes.motivo && ` Motivo: ${mes.motivo}`}
          </Nota>
        )}
        {mes.mudancas.length > 0 && (
          <Nota>
            {mes.mudancas.length === 1 ? "Mudou depois de fechado" : "Mudou depois de fechado, mais de uma vez"}:{" "}
            {mes.mudancas.map((d) => `a ${data(diaDeLisboa(d.em))}, ${fraseDaOrigem(d.origem, faturas, nomes)} (${d.valor === 0 ? "sem diferença no que cada um paga" : `${d.valor > 0 ? "+" : ""}${euros(d.valor)}`})`).join("; ")}.
            Cada diferença lançou-se à parte, sem mexer no que já se tinha cobrado, e foi para onde cada contrato diz.
          </Nota>
        )}

        {mes.estado !== "semAcerto" && (
          <p className="o-caption">
            {mes.acabou ? "A casa gastou" : "Até agora, a casa gastou"} {euros(mes.total)}
            {mes.naoAtribuido > 0 && `, dos quais ${euros(mes.naoAtribuido)} ficam para o senhorio (os dias de casa vazia e a parte de quem não paga provisão)`}.
            {" "}O limite é {euros(mes.limite)}, a soma das provisões de quem lá morou, cada uma pelos dias em que lá morou nesse mês.{" "}
            {mes.excesso > 0
              ? `Os ${euros(mes.excesso)} a mais repartem-se pelos dias de cada contrato.`
              : pagantes > 0 ? "Ficou dentro do limite: ninguém paga a mais." : ""}
          </p>
        )}

        {(mes.linhas.length > 0 || mes.naoAtribuido > 0) && (
          <ul className="consumos__conta painel__lista uso__lista">
            {mes.linhas.map((l) => (
              <li key={l.contratoId} className="residente__item uso__linha">
                <span className="residente__icone uso__icone" aria-hidden="true">
                  <Icone nome="bed" tamanho={20} />
                </span>
                <span className="residente__texto">
                  <span className="uso__titulo">{[l.quarto, l.titulares.join(" e ")].filter(Boolean).join(" · ")}</span>
                  <span className="o-caption">{contagem(l.dias, "dia", "dias")} · provisão de {euros(l.limite)}</span>
                </span>
                <span className="uso__direita">
                  {l.excedente !== 0 ? (
                    <>
                      <span className="uso__hora">{euros(l.excedente)}</span>
                      <span className="o-caption legenda-de-valor">
                        {fechado
                          ? l.destinos.map((d) => fraseDoDestino(d, l.contratoId)).join(" · ") || "a mais"
                          : "provisório"}
                      </span>
                    </>
                  ) : (
                    <span className="o-badge o-badge--success">Dentro do limite</span>
                  )}
                </span>
              </li>
            ))}
            {mes.naoAtribuido > 0 && (
              <li className="residente__item uso__linha">
                <span className="residente__icone uso__icone" aria-hidden="true">
                  <Icone nome="door" tamanho={20} />
                </span>
                <span className="residente__texto">
                  <span className="uso__titulo">Sem quem pague</span>
                  <span className="o-caption">Os dias de casa vazia e a parte de quem não paga provisão: fica para o senhorio</span>
                </span>
                <span className="uso__direita">
                  <span className="uso__hora">{euros(mes.naoAtribuido)}</span>
                </span>
              </li>
            )}
          </ul>
        )}

        {/* Cada factura abre a sua ficha, onde se abre o ficheiro, se muda e se
            apaga; uma apagada depois de o mês fechar fica só com o que contou. */}
        {mes.faturas.length > 0 ? (
          <ul className="consumos__conta painel__lista uso__lista">
            {mes.faturas.map((f) => {
              const conteudo = (
                <>
                  <span className="residente__icone uso__icone" aria-hidden="true">
                    <Icone nome={f.fatura ? iconeDosConsumos(f.fatura.abrange) : "receipt"} tamanho={20} />
                  </span>
                  <span className="residente__texto">
                    <span className="uso__titulo">{f.fatura ? nomeDosConsumos(f.fatura.abrange) : "Factura apagada"}</span>
                    <span className="o-caption">
                      {f.fatura ? `${f.fatura.fornecedor} · ` : ""}{data(f.inicio)} a {data(f.fim)}
                    </span>
                  </span>
                  <span className="uso__direita">
                    <span className="uso__hora">{euros(f.noMes)}</span>
                    {f.noMes !== f.valor && <span className="o-caption legenda-de-valor">de {euros(f.valor)}</span>}
                  </span>
                </>
              );
              return (
                <li key={f.id}>
                  {f.fatura ? (
                    <Link className="residente__alvo residente__item uso__linha uso__linha--ligacao" to={enderecoDaFatura(f.id)}>
                      {conteudo}
                      <Icone nome="chevronRight" tamanho={16} className="residente__seta" />
                    </Link>
                  ) : (
                    <div className="residente__item uso__linha">{conteudo}</div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="o-caption">Nenhuma factura cobre este mês.</p>
        )}
      </div>
    </section>
  );
}

function subtituloDoMes(m: MesDaCasa, faturas: readonly Fatura[], nomes: NomesDosContratos): string {
  switch (m.estado) {
    case "fechado": {
      const pelo = m.origem ? fraseDaOrigem(m.origem, faturas, nomes) : "";
      return `a ${data(diaDeLisboa(m.fechadoEm ?? ""))}${pelo ? `, ${pelo}` : ""}. O que cada contrato paga a mais já tem destino.`;
    }
    case "completo":
      return "Tem as facturas todas, e a base fecha-o sozinha, o mais tardar esta noite.";
    case "semAcerto":
      return m.antesDoAcerto
        ? `É de antes de o acerto dos consumos desta casa começar na app, em ${nomeDoMes(m.antesDoAcerto).toLowerCase()} de ${m.antesDoAcerto.slice(0, 4)}: o que se gastou conta como custo nos relatórios, e não se acerta com ninguém.`
        : "Ninguém pagou provisão de consumos neste mês: o que se gastou fica para o senhorio.";
    default:
      return m.acabou
        ? "Falta pelo menos uma factura: a conta é provisória."
        : "O mês ainda não acabou: a conta é provisória, com as facturas que já cobrem dias dele.";
  }
}

/** "Fechar com dias em falta" (decisão 6): o único fecho que a gestão faz à mão,
 *  quando uma factura não vai chegar. Pede o motivo, que fica no fecho; os dias
 *  em falta ficam fora do acerto, como custo do senhorio. A base confere tudo
 *  outra vez e diz as recusas por palavras. */
export function FolhaDeFecharComFalta({ aberta, aoFechar, casaId, casa, mes, aoFeito }: {
  aberta: boolean;
  aoFechar: () => void;
  casaId: string;
  casa: string;
  mes: MesDaCasa | null;
  aoFeito: (frase: string) => void;
}) {
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [tentou, setTentou] = useState(false);
  const [razao, setRazao] = useState<string | null>(null);
  const abertura = useRef(0);

  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setMotivo("");
      setTentou(false);
      setRazao(null);
    }
  }
  useEffect(() => {
    abertura.current += 1;
  }, [aberta]);

  /* A frase da base, palavra por palavra. */
  const erro = tentou && !motivo.trim() ? "Escreva porque é que o mês se fecha sem as facturas todas." : null;

  async function fechar() {
    if (!mes) return;
    if (!motivo.trim()) {
      setTentou(true);
      return;
    }
    const esta = abertura.current;
    const r = await fecharComDiasEmFalta(casaId, mes.mes, motivo.trim());
    if (esta !== abertura.current) return;
    if (!r.ok) {
      setRazao(r.razao);
      return;
    }
    aoFeito(`${mesPorExtenso(mes.mes)} ficou fechado com os dias em falta. O que cada contrato paga a mais já tem destino.`);
  }

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Fechar com dias em falta"
      subtitulo={mes ? `${casa} · ${mesPorExtenso(mes.mes)}` : casa}
      rodape={(
        <>
          <button type="button" className="o-btn marcar__voltar" onClick={aoFechar}>Cancelar</button>
          <BotaoDeGuardar className="o-btn o-btn--primary" aoCarregar={fechar}>Fechar o mês</BotaoDeGuardar>
        </>
      )}
    >
      <div className="editar-casa__ecra">
        {mes && <Nota tom="aviso">{fraseDaFalta(mes.falta, data)}</Nota>}
        <p className="o-caption">
          Esses dias ficam fora do acerto, como custo do senhorio, e o mês fecha-se já com as facturas que tem: o que
          cada contrato paga a mais segue para as rendas, como num mês completo. Uma factura desses dias que chegue depois
          muda o mês, e a diferença lança-se sozinha.
        </p>
        <CampoDoFormulario
          id="falta-motivo"
          rotulo="Motivo"
          erro={erro}
          dica="Porque é que a factura não vai chegar: fica no fecho, à vista na Utilização."
        >
          {(ligacao) => (
            <textarea
              {...ligacao}
              className="o-textarea"
              rows={3}
              maxLength={1000}
              value={motivo}
              onChange={(e) => { setMotivo(e.target.value); setRazao(null); }}
            />
          )}
        </CampoDoFormulario>
        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
    </Folha>
  );
}
