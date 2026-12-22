import { Nota } from "../../componentes/Nota";
import { useState } from "react";
import { Pagina } from "../Pagina";
import { Icone } from "../../lib/Icone";
import { FolhaDeConsumos } from "../../componentes/FolhaDeConsumos";
import { proximaObrigacao, useResidente } from "../../residente/dados";
import { fraseDosDestinos } from "../../residente/consumos";
import type { MesDoResidente } from "../../residente/consumos";
import { plafondDoContrato } from "../../dados/consumos";
import { euros, nomeDoMes } from "../../lib/formato";
import { consumosDe, nomeDosConsumos } from "../../dados/seed";

/** Os consumos da casa: o que a água, a luz e o gás custaram, mês a mês, e o
 *  que disso cabe a quem está a ver. Só existem para quem paga provisão de
 *  consumos.
 *
 *  Tem página própria e não é um bloco das Rendas, por duas razões. É a
 *  única rubrica do contrato com acerto de contas, e por isso a única em que o
 *  inquilino paga um valor que não estava no que assinou — isso merece a conta
 *  toda à vista e não um número no fim de uma lista. E tem artefactos que mais
 *  nada nesta app tem: facturas, que se abrem e se leem.
 *
 *  **A app não calcula aqui** (caderno das contas do excedente, decisão 16): a
 *  base fecha cada mês quando tem as facturas todas, e o que cada contrato paga a
 *  mais e para onde vai é o que ela lançou. De cada mês, a página mostra o total
 *  facturado e o limite da casa, para quem quiser conferir a conta como o 2.3 do
 *  regulamento pede; um mês por fechar diz o que já se facturou e o que falta, e
 *  nenhum número a pagar. */
export function Consumos() {
  const r = useResidente();
  /* O mês aberto, pelo nome: a folha relê-o a cada leitura (um ficheiro trocado
     pela gestão, um mês que fechou entretanto), e fecha-se se ele deixar de
     existir. */
  const [mesAVer, setMesAVer] = useState<string | null>(null);

  if (!r) return null;
  const aVer: MesDoResidente | null = r.meses.find((m) => m.mes === mesAVer) ?? null;

  /* A mensalidade que vem a caminho e o acerto que lhe vem agarrado, como a base
     o lançou (`proximaObrigacao`): os mesmos números do Início e das Rendas. Sem
     mensalidades por vir (o contrato acabou), não há onde somar. */
  const obrigacao = proximaObrigacao(r, new Date());
  /* Num contrato com uma empresa arrendatária, é ela que paga a mensalidade, e
     o que passar do limite cobra-se-lhe nela (caderno da empresa arrendatária,
     decisão 8). */
  const daEmpresa = Boolean(r.contrato.empresa);
  const nomes = (meses: readonly string[]) => {
    const n = meses.map((m) => nomeDoMes(m).toLowerCase());
    return n.length <= 1 ? n.join("") : `${n.slice(0, -1).join(", ")} e ${n[n.length - 1]}`;
  };
  /* O mês mais recente em que se morou cá e que já fechou, para dizer como ficou
     quando não há nada a somar; e o que ainda está por fechar, que é o que vem a
     seguir. */
  const ultimoFechado = r.meses.find((m) => m.estado === "fechado" && m.morava);
  const porFechar = r.meses.filter((m) => m.estado !== "fechado" && m.estado !== "semAcerto" && m.morava);
  const fraseDoCartao = (() => {
    if (!obrigacao) {
      /* O que os meses fechados mandaram para a caução e ela ainda não levou. */
      const naCaucao = r.meses.flatMap((m) => m.destinos)
        .filter((d) => d.destino === "caucao" && !d.entrou)
        .reduce((soma, d) => soma + Math.round(d.valor * 100), 0) / 100;
      return naCaucao > 0
        ? `Este contrato já não tem mensalidades por vir: ${euros(naCaucao)} de consumos acima do limite acertam-se na `
          + "caução. Um mês que ainda feche acerta-se também nela, enquanto estiver por acertar, e senão fica em dívida."
        : "Este contrato já não tem mensalidades por vir: o excedente de um mês que ainda feche acerta-se na caução, "
          + "enquanto estiver por acertar, e senão fica em dívida.";
    }
    if (obrigacao.acertoDe && obrigacao.acertoDe.length > 0 && obrigacao.acerto < 0) {
      return `A conta de ${nomes(obrigacao.acertoDe)} mudou depois de cobrada, e veio a menos: desconta-se nesta `
        + "mensalidade.";
    }
    if (obrigacao.acertoDe && obrigacao.acertoDe.length > 0) {
      /* Com um mês que veio a menos no meio, não se diz que todos passaram do limite. */
      const comMenos = r.contratosNaCasa.flatMap((c) => c.consumos ?? [])
        .some((l) => l.destino === "renda" && l.rendaContratoId === obrigacao.contratoId && l.rendaMes === obrigacao.mes
          && l.lancado < 0);
      return `${comMenos ? `Dos acertos dos consumos de ${nomes(obrigacao.acertoDe)}` : `Do consumo de ${nomes(obrigacao.acertoDe)}, acima do limite`}. `
        + "Cada mês acerta-se quando as facturas dele chegam todas, na primeira mensalidade que vence depois disso.";
    }
    if (obrigacao.acerto !== 0) return "O acerto de consumos que a gestão juntou a esta mensalidade.";
    if (porFechar.length > 0 && !ultimoFechado) {
      return `O consumo de ${nomes(porFechar.map((m) => m.mes).reverse())} ainda não fechou: acerta-se quando as `
        + "facturas chegarem todas.";
    }
    if (!ultimoFechado) return "Ainda não há meses fechados para acertar.";
    const doMes = nomeDoMes(ultimoFechado.mes).toLowerCase();
    if (ultimoFechado.excedente > 0) {
      const destinos = fraseDosDestinos(ultimoFechado.destinos, r.contrato.id);
      return `O acerto de ${doMes}, ${euros(ultimoFechado.excedente)}`
        + (destinos ? `: ${destinos.charAt(0).toLowerCase()}${destinos.slice(1)}` : ".");
    }
    return `Ficou dentro do limite em ${doMes}. Não há nada a acrescentar.`;
  })();

  return (
    <Pagina
      titulo="Consumos"
      /* O subtítulo diz o que as facturas desta casa cobrem, e não uma lista
         fixa: nem todas têm gás, e anunciar o que não se cobra é prometer uma
         factura que nunca aparece. */
      subtitulo={nomeDosConsumos(consumosDe(r.meses.flatMap((m) => m.faturas)))}
    >
      {/* Sem provisão, a água e a luz estão em nome de quem lá mora: as
          facturas chegam-lhe a casa, e não há limite nem acerto do lado de cá.
          O menu já não traz cá ninguém nesse caso; quem vier pelo endereço lê
          porquê, em vez de ficar à espera de facturas que nunca vão chegar. */}
      {!r.pagaConsumos ? (
        <p className="o-caption">
          A água e a luz desta casa estão em seu nome: as facturas chegam-lhe directamente, e não
          há provisão de consumos nem acertos a fazer com a gestão.
        </p>
      ) : r.meses.length === 0 ? (
        <p className="o-caption">
          {r.contratosNaCasa.length === 0
            ? "O seu contrato não chegou a começar: não há consumos seus nesta casa."
            : r.situacao === "terminado"
              ? "Ainda não há facturas do tempo em que cá morou. As que chegarem desse tempo aparecem aqui, com a parte que lhe cabe."
              : "Ainda não há facturas carregadas para esta casa. Quando a gestão as carregar, aparece aqui a conta de cada mês e a parte que lhe cabe."}
        </p>
      ) : (
        <>
          {/* O que está a caminho, e não o que já passou: quem abre esta página
              quer saber quanto vai pagar a mais no próximo pagamento. O
              histórico está logo por baixo, mês a mês, para quem o quiser. */}
          <section className="o-card cartao--noite conta__mes">
            <div className="o-card__body o-stack">
              {obrigacao ? (
                <p className="cartao__titulo">
                  {obrigacao.acerto < 0 ? "A descontar na mensalidade de" : "A somar à mensalidade de"}{" "}
                  <span className="cartao__titulo-mes">{nomeDoMes(obrigacao.mes)}</span>
                </p>
              ) : (
                <p className="cartao__titulo">Sem mensalidades por vir</p>
              )}
              <div className="conta__valor">
                <strong>
                  {!obrigacao || obrigacao.acerto === 0 ? "Nada"
                    : obrigacao.acerto > 0 ? `+ ${euros(obrigacao.acerto)}` : `− ${euros(-obrigacao.acerto)}`}
                </strong>
              </div>
              <p className="o-caption conta__quando">{fraseDoCartao}</p>
            </div>
          </section>

          {/* Numa casa inteira com provisão — rara, mas o modelo deixa — não há
              limites para somar nem partes: a unidade é uma, o contrato é um, e o
              excedente é dele. */}
          <Nota>
            {r.eCasaInteira ? (
              <>
                A casa tem um limite de {euros(plafondDoContrato(r.contrato))} por mês, que é a Provisão
                para Encargos de Consumo que {daEmpresa ? "a empresa já paga" : "já paga"} na mensalidade. O que a
                casa gastar acima dele cabe por inteiro ao contrato.
                {daEmpresa && " Cobra-se à empresa, na mensalidade que ela paga."}
              </>
            ) : (
              <>
                Cada mês, a casa tem um limite: a soma das provisões de consumos dos contratos desse mês, cada uma pelos dias
                em que se morou na casa
                (a {daEmpresa ? "do seu contrato" : "sua"} é {euros(plafondDoContrato(r.contrato))},{" "}
                {daEmpresa ? "que a empresa já paga" : "já paga"} na mensalidade). O que a casa
                gastar acima dele reparte-se por quem lá morou, pelos dias de cada um.
                {daEmpresa && " A sua parte cobra-se à empresa, na mensalidade que ela paga."}
              </>
            )}
          </Nota>

          <section className="o-stack">
            <h2 className="o-overline">Mês a mês</h2>
            <div className="residente__lista o-stagger o-stagger--fade">
              {r.meses.map((m) => (
                <button
                  key={m.mes}
                  type="button"
                  className="o-card o-card--interactive residente__alvo"
                  onClick={() => setMesAVer(m.mes)}
                >
                  <span className="o-card__body residente__item">
                    <span className="residente__icone">
                      <Icone
                        /* `euro` e não `zap`: o `zap` é a electricidade, no
                           gráfico e na factura, e aqui quer dizer "tem valor a
                           pagar". `clock`, um mês que ainda não fechou. */
                        nome={!m.morava ? "minus" : m.estado !== "fechado" ? "clock" : m.excedente > 0 ? "euro" : "check"}
                        tamanho={24}
                      />
                    </span>
                    <span className="residente__texto">
                      <span className="residente__nome">
                        {nomeDoMes(m.mes)} de {m.mes.slice(0, 4)}
                      </span>
                      <span className="o-caption">
                        {euros(m.total)} facturados{m.estado === "fechado" ? "" : " até agora"} · limite da casa{" "}
                        {euros(m.limite)}
                      </span>
                    </span>
                    <span className="conta__montante">
                      {!m.morava
                        ? "Não estava cá"
                        : m.estado === "semAcerto"
                          ? "Sem acerto"
                          : m.estado !== "fechado"
                            ? "Por fechar"
                            : m.excedente > 0 ? `+ ${euros(m.excedente)}` : "Dentro do limite"}
                    </span>
                    <Icone nome="chevronRight" className="residente__seta" />
                  </span>
                </button>
              ))}
            </div>
          </section>
        </>
      )}

      <FolhaDeConsumos
        mes={aVer}
        tipo={r.unidade.tipo}
        contratoDeHoje={r.contrato.id}
        aoFechar={() => setMesAVer(null)}
      />
    </Pagina>
  );
}
