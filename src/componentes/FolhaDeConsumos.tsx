import { useEffect, useRef, useState } from "react";
import { Nota } from "./Nota";
import { Folha } from "./Folha";
import { Icone } from "../lib/Icone";
import { data, euros, nomeDoMes } from "../lib/formato";
import { consumosDe, iconeDosConsumos, nomeDosConsumos } from "../dados/seed";
import type { Fatura, TipoDeUnidade } from "../dados/seed";
import { diasDoMesCalendario } from "../dados/contaDoMes";
import { fraseDaFalta } from "../gestao/mesesDeConsumos";
import { fraseDosDestinos } from "../residente/consumos";
import type { MesDoResidente } from "../residente/consumos";
import { ligacaoParaAbrir } from "../faturas/loja";
import { abrirEndereco } from "../contratacao/pdf/separador";

/** A conta de um mês, linha a linha.
 *
 *  Um número que aparece na conta sem explicação é um número que se contesta.
 *  Aqui está o que o 2.3 do regulamento pede para a conferir: o facturado à
 *  casa no mês e o limite da casa, os dias de quem está a ler, o custo desses
 *  dias, o seu limite e o que paga a mais, para onde vai, e as próprias
 *  facturas, que se abrem (caderno das contas do excedente, decisão 16).
 *
 *  **A app não calcula**: tudo o que se paga é o que a base lançou ao fechar o
 *  mês. Num mês por fechar diz-se o que já se facturou e o que falta, e nenhum
 *  número a pagar.
 *
 *  O que a casa passou do limite não se diz: conta-se só nos dias com contratos
 *  e sem a parte de quem não paga provisão, e o residente recebe os vizinhos sem
 *  ela (`residente/vizinhos.ts`). O tipo da unidade é para as palavras. */
export function FolhaDeConsumos({ mes, tipo, contratoDeHoje, aoFechar }: {
  mes: MesDoResidente | null;
  tipo: TipoDeUnidade;
  /** O contrato da página, para a renda de outro contrato se dizer. */
  contratoDeHoje: string;
  aoFechar: () => void;
}) {
  if (!mes) return <Folha aberta={false} aoFechar={aoFechar} titulo="">{null}</Folha>;

  const { inicio, fim } = diasDoMesCalendario(mes.mes);
  const diasDoMes = Number(fim.slice(8, 10));
  const fechado = mes.estado === "fechado";
  /* Com dois contratos no mês (uma mudança de quarto, uma renovação a meio
     dele), o excedente lançou-se em cada um: mostra-se a conta de cada um. */
  const varios = mes.contas.length > 1 ? mes.contas : null;
  const so = mes.contas.length === 1 ? mes.contas[0] : null;
  const linhas = [
    { rotulo: fechado ? "Facturado à casa" : "Facturado à casa até agora", valor: euros(mes.total) },
    { rotulo: "Limite da casa", valor: euros(mes.limite) },
    ...(mes.morava ? [{ rotulo: "Os seus dias", valor: `${mes.dias} de ${diasDoMes}` }] : []),
    ...(so ? [
      { rotulo: "O custo dos seus dias", valor: euros(so.parte) },
      { rotulo: "O seu limite", valor: euros(so.limite) },
    ] : []),
  ];
  const destinos = fraseDosDestinos(mes.destinos, contratoDeHoje);
  const falta = fraseDaFalta(mes.falta, data);

  return (
    <Folha
      aberta
      aoFechar={aoFechar}
      titulo={`Consumos de ${nomeDoMes(mes.mes)}`}
      subtitulo={`${data(inicio)} a ${data(fim)}`
        + (mes.faturas.length > 0 ? ` · ${nomeDosConsumos(consumosDe(mes.faturas)).toLocaleLowerCase("pt-PT")}` : "")}
      rodape={
        <button type="button" className="o-btn o-btn--primary" onClick={aoFechar}>
          Fechar
        </button>
      }
    >
      <div className="consumos o-stack">
        <dl className="consumos__conta">
          {linhas.map((l) => (
            <div key={l.rotulo} className="consumos__linha">
              <dt>{l.rotulo}</dt>
              <dd>{l.valor}</dd>
            </div>
          ))}
          {varios?.map((c) => (
            <div key={c.contratoId} className="consumos__linha">
              <dt>
                {c.quarto} · {c.dias === 1 ? "1 dia" : `${c.dias} dias`}
                <span className="o-caption legenda-de-valor">
                  {c.quando && `contrato de ${c.quando} · `}custo {euros(c.parte)}, limite {euros(c.limite)}
                </span>
              </dt>
              <dd>{c.excedente > 0 ? `+ ${euros(c.excedente)}` : "Sem acerto"}</dd>
            </div>
          ))}
          {fechado && mes.morava && (
            <div className="consumos__linha is-minha">
              <dt>A pagar a mais</dt>
              <dd>{euros(mes.excedente)}</dd>
            </div>
          )}
        </dl>

        {!mes.morava ? (
          <Nota>
            Não morava cá neste mês, e por isso não paga nada destas facturas. O consumo é de quem
            cá estava.
          </Nota>
        ) : mes.estado === "semAcerto" ? (
          <Nota>Ninguém pagava provisão de consumos neste mês: não há acerto.</Nota>
        ) : mes.estado === "completo" ? (
          <Nota>
            Este mês já tem as facturas todas: a conta fecha-se esta noite, e aparece aqui o que lhe cabe, que entra
            na primeira mensalidade que vence depois disso.
          </Nota>
        ) : !fechado ? (
          <Nota>
            {mes.acabou ? "Este mês ainda não fechou" : "Este mês ainda está a decorrer"}
            {falta ? `: ${falta.charAt(0).toLowerCase()}${falta.slice(1)}` : "."} Quando as facturas
            chegarem todas, a conta fecha-se e aparece aqui o que lhe cabe, que entra na primeira
            mensalidade que vence depois disso.
          </Nota>
        ) : mes.excedente > 0 || destinos ? (
          <Nota>
            O que a casa gastou acima do limite, nos dias com contratos, reparte-se por quem lá morou,
            pelos dias de cada um: não é o custo dos seus dias menos o seu limite. O limite{" "}
            {tipo === "casa" ? "da casa" : "do quarto"} conta inteiro, também no mês em que se entra
            ou se sai.
            {varios && " Com dois contratos, o excedente lança-se em cada um."}
            {destinos && ` ${destinos}`}
          </Nota>
        ) : (
          <Nota>
            A casa ficou dentro do limite neste mês. Não há nada a acertar.
          </Nota>
        )}
        {fechado && mes.falta.length > 0 && (
          <Nota>
            O mês fechou com dias sem factura ({falta.charAt(0).toLowerCase()}{falta.slice(1, -1)}): esses
            dias ficaram fora do acerto, por conta do senhorio.
          </Nota>
        )}

        {mes.faturas.length > 0 && (
          <section className="o-stack">
            <h3 className="o-overline">As facturas</h3>
            <div className="residente__lista">
              {mes.faturas.map((f) => <CartaoDaFatura key={f.id} fatura={f} />)}
            </div>
          </section>
        )}
      </div>
    </Folha>
  );
}

/** Quanto se espera pela ligação do ficheiro antes de dizer que não abriu. */
const ESPERA_DA_LIGACAO = 15_000;

/** Uma factura, que se abre num separador com uma ligação pedida no clique: a
 *  da última leitura pode ter caducado, e a gestão pode ter trocado o ficheiro
 *  (`ligacaoParaAbrir`). Um ficheiro que já não está diz-se, e o cartão deixa de
 *  ser um alvo (uma superfície que se eleva, sem seta). */
function CartaoDaFatura({ fatura: f }: { fatura: Fatura }) {
  const [estado, setEstado] = useState<{ caminho: string; estado: "a abrir" | "nao abriu" | "em falta" } | null>(null);
  const pedido = useRef(0);
  const montado = useRef(true);
  /* Volta a true ao montar outra vez: o modo estrito do React monta, desmonta e monta,
     e sem isto ficava a false com a folha aberta. */
  useEffect(() => {
    montado.current = true;
    return () => { montado.current = false; };
  }, []);
  const doFicheiro = estado && estado.caminho === f.ficheiro.caminho ? estado.estado : null;
  const emFalta = (!f.ficheiro.naoAbriu && !f.ficheiro.url) || doFicheiro === "em falta";

  async function abrir() {
    if (!f.ficheiro.caminho) {
      if (f.ficheiro.url) window.open(f.ficheiro.url, "_blank", "noopener,noreferrer");
      return;
    }
    const caminho = f.ficheiro.caminho;
    const este = ++pedido.current;
    setEstado({ caminho, estado: "a abrir" });
    let porque: "nao abriu" | "em falta" = "nao abriu";
    try {
      await abrirEndereco(async () => {
        const endereco = await Promise.race([
          ligacaoParaAbrir(caminho).catch(() => null),
          new Promise<null>((resolver) => { setTimeout(() => resolver(null), ESPERA_DA_LIGACAO); }),
        ]);
        if (endereco === "em falta") porque = "em falta";
        if (endereco === null || endereco === "em falta") throw new Error(porque);
        return endereco;
      }, f.ficheiro.nome || "Factura", "fatura");
      if (montado.current && este === pedido.current) setEstado(null);
    } catch {
      if (montado.current && este === pedido.current) setEstado({ caminho, estado: porque });
    }
  }

  const corpo = (
    <span className="o-card__body residente__item">
      <span className="residente__icone">
        <Icone nome={iconeDosConsumos(f.abrange)} tamanho={24} />
      </span>
      <span className="residente__texto">
        <span className="residente__nome">{nomeDosConsumos(f.abrange)}</span>
        <span className="o-caption">
          {emFalta ? "O ficheiro já não está disponível" : `${data(f.inicio)} a ${data(f.fim)} · ${f.fornecedor}`}
        </span>
      </span>
      <span className="consumos__valor">{euros(f.valor)}</span>
      {/* `download` e não `externalLink`: a factura é um ficheiro desta app, e o
          `externalLink` está reservado ao que sai para outro domínio. */}
      {!emFalta && <Icone nome="download" className="residente__seta" />}
    </span>
  );

  if (emFalta) return <div className="o-card o-lift">{corpo}</div>;
  return (
    <>
      <button
        type="button"
        className="o-card o-card--interactive residente__alvo"
        aria-busy={doFicheiro === "a abrir" ? true : undefined}
        disabled={doFicheiro === "a abrir"}
        onClick={() => void abrir()}
      >
        {corpo}
      </button>
      {doFicheiro === "nao abriu" && <Nota tom="aviso">A factura não abriu agora. Tente outra vez daqui a pouco.</Nota>}
    </>
  );
}
