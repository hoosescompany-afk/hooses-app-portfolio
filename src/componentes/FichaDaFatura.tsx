import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Folha } from "./Folha";
import { Nota } from "./Nota";
import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { Linhas } from "./Fichas";
import { OQueSeFez } from "./FichaDaUnidade";
import { Icone } from "../lib/Icone";
import { data, euros, nomeDoMes, tamanhoDeFicheiro } from "../lib/formato";
import type { Fatura } from "../dados/seed";
import { fichaDaCasa } from "../gestao/casas";
import { fraseDaFaturaApagada, fraseDepoisDeFechada, temFicheiro, tituloDaFatura } from "../gestao/faturas";
import { etiquetaDoMes } from "../gestao/mesesDeConsumos";
import type { EfeitoNaConta, MesDaCasa } from "../gestao/mesesDeConsumos";
import { apagarFatura, ligacaoParaAbrir } from "../faturas/loja";
import { abrirEndereco } from "../contratacao/pdf/separador";
import "../app/utilizacao-da-gestao.css";

/** Quanto se espera pela ligação do ficheiro antes de dizer que não abriu. */
const ESPERA_DA_LIGACAO = 15_000;

/** A ficha de uma factura, por cima da Utilização (separador Consumos), aberta
 *  pelo endereço (`?fatura=`), como a ficha de um fecho de espaços (caderno
 *  `2026-10-21-a-vida-da-casa.md`, decisão 1): o que cobre, o período, o
 *  fornecedor, o valor, quando se carregou e os meses em que conta, com o estado
 *  de cada um; "Abrir a factura", que pede a ligação do ficheiro no clique;
 *  "Mudar", que abre a folha (a ficha esconde-se enquanto ela está aberta); e
 *  "Apagar", que pergunta antes e diz o que isso faz a cada mês
 *  (`efeitosDaFatura`, caderno das contas do excedente, decisão 10). */
export function FichaDaFatura({ fatura, ...resto }: {
  fatura: Fatura | null;
  casa: { id: string; nome: string } | null;
  /** Os meses da casa que a factura toca, com o estado de cada um. */
  meses: readonly MesDaCasa[];
  /** O que apagar a factura faz a esses meses. */
  efeitosAoApagar: readonly EfeitoNaConta[];
  /** O que se fez a esta factura (a página só a passa à ficha dela). */
  frase: string | null;
  /** Falso numa casa que deixou de ter provisão de consumos: a base já não grava
   *  facturas dela, e a ficha só deixa apagar. */
  podeMudar: boolean;
  aoFechar: () => void;
  aoMudar: (fatura: Fatura) => void;
  /** Apagou-se: diz-se onde ainda faz sentido, esteja a ficha aberta ou não (a
   *  loja tira a factura da lista antes de a resposta chegar, e a ficha fecha). */
  aoApagada: (frase: string, faturaId: string, casaId: string) => void;
  /** Uma recusa ou uma falha de um apagar que acabou com a ficha já fechada, para
   *  a página o dizer onde ainda faz sentido. */
  aoAcabarDepois: (frase: string, casaId: string, faturaId: string) => void;
}) {
  /* A folha continua montada sem factura para a saída ter o que animar. */
  if (!fatura) return <Folha aberta={false} aoFechar={resto.aoFechar} titulo="">{null}</Folha>;
  return <Ficha key={fatura.id} fatura={fatura} {...resto} />;
}

function Ficha({ fatura, casa, meses, efeitosAoApagar, frase, podeMudar, aoFechar, aoMudar, aoApagada, aoAcabarDepois }: {
  fatura: Fatura;
  casa: { id: string; nome: string } | null;
  meses: readonly MesDaCasa[];
  efeitosAoApagar: readonly EfeitoNaConta[];
  frase: string | null;
  podeMudar: boolean;
  aoFechar: () => void;
  aoMudar: (fatura: Fatura) => void;
  aoApagada: (frase: string, faturaId: string, casaId: string) => void;
  aoAcabarDepois: (frase: string, casaId: string, faturaId: string) => void;
}) {
  const [feito, setFeito] = useState<string | null>(frase);
  const [aConfirmar, setAConfirmar] = useState(false);
  const [aApagar, setAApagar] = useState(false);
  const [recusa, setRecusa] = useState<string | null>(null);
  /* O rodapé troca de botões ao pedir a confirmação: o foco passa ao "Cancelar"
     dela, e volta ao "Apagar" quando se desiste. */
  const oApagar = useRef<HTMLButtonElement>(null);
  const oDesistir = useRef<HTMLButtonElement>(null);
  const pediuAConfirmacao = useRef(false);
  useEffect(() => {
    if (!pediuAConfirmacao.current) return;
    pediuAConfirmacao.current = false;
    (aConfirmar ? oDesistir : oApagar).current?.focus();
  }, [aConfirmar]);
  function confirmarApagar(sim: boolean) {
    pediuAConfirmacao.current = true;
    setAConfirmar(sim);
    if (sim) {
      setFeito(null);
      setRecusa(null);
    }
  }
  /* O ficheiro pede uma ligação nova no clique: o que aconteceu, pelo ficheiro
     que se pediu. Os pedidos numeram-se, e só o último muda o que a ficha diz. */
  const [abrir, setAbrir] = useState<{ caminho: string; estado: "a abrir" | "nao abriu" | "em falta" } | null>(null);
  const pedido = useRef(0);
  const montada = useRef(true);
  /* Volta a true ao montar outra vez: o modo estrito do React monta, desmonta e monta,
     e sem isto ficava a false com a ficha aberta. */
  useEffect(() => {
    montada.current = true;
    return () => { montada.current = false; };
  }, []);

  /* A frase da página muda quando se volta da folha com outra coisa feita. */
  const [fraseAntes, setFraseAntes] = useState(frase);
  if (frase !== fraseAntes) {
    setFraseAntes(frase);
    setFeito(frase);
  }

  const f = fatura.ficheiro;
  const semFicheiro = !temFicheiro(fatura);
  const emFalta = !f.naoAbriu && !f.url;
  const doAbrir = abrir && f.caminho === abrir.caminho ? abrir.estado : null;
  /* "setembro (fechado) e outubro (por completar)". */
  const nosMeses = meses.map((m) => `${nomeDoMes(m.mes).toLowerCase()} de ${m.mes.slice(0, 4)} (${etiquetaDoMes(m).texto.toLowerCase()})`);
  const listaDosMeses = nosMeses.length < 2 ? nosMeses.join("")
    : `${nosMeses.slice(0, -1).join(", ")} e ${nosMeses[nosMeses.length - 1]}`;
  const algumFechado = meses.some((m) => m.estado === "fechado");

  async function abrirFicheiro() {
    if (!f.caminho) {
      if (f.url) window.open(f.url, "_blank", "noopener,noreferrer");
      return;
    }
    const caminho = f.caminho;
    const este = ++pedido.current;
    setAbrir({ caminho, estado: "a abrir" });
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
      }, f.nome || "Factura", "fatura");
      if (montada.current && este === pedido.current) setAbrir(null);
    } catch {
      if (montada.current && este === pedido.current) setAbrir({ caminho, estado: porque });
    }
  }

  async function apagar() {
    setAApagar(true);
    const r = await apagarFatura(fatura.id, fatura.versao ?? 0, f.caminho);
    /* Apagada, a loja já a tirou da lista, e a ficha quase sempre já se fechou:
       a página di-lo e tira-a do endereço. */
    if (r.ok) {
      if (montada.current) setAApagar(false);
      aoApagada(fraseDaFaturaApagada(fatura), fatura.id, fatura.casaId);
      return;
    }
    /* A ficha fechou-se entretanto: a recusa diz-se na página. */
    if (!montada.current) {
      aoAcabarDepois(fraseDepoisDeFechada(fatura, true, r), fatura.casaId, fatura.id);
      return;
    }
    setAApagar(false);
    setRecusa(r.incerto ? fraseDepoisDeFechada(fatura, true, r) : r.razao);
    pediuAConfirmacao.current = true;
    setAConfirmar(false);
  }

  return (
    <Folha
      aberta
      aoFechar={aoFechar}
      titulo={tituloDaFatura(fatura)}
      subtitulo={`${casa?.nome ?? "Casa"} · ${data(fatura.inicio)} a ${data(fatura.fim)}`}
      rodape={aConfirmar ? (
        <>
          <span className="editar-casa__confirmacao">
            <Nota tom="alerta" comoSpan>
              {`A factura sai dos acertos dos meses que cobre${f.caminho ? ", e o ficheiro dela apaga-se" : ""}.`}
              {efeitosAoApagar.map((e) => ` ${e.texto}`).join("")}
            </Nota>
          </span>
          <button ref={oDesistir} type="button" className="o-btn" disabled={aApagar} onClick={() => confirmarApagar(false)}>
            Cancelar
          </button>
          <BotaoDeGuardar className="o-btn o-btn--danger" aoCarregar={apagar}>
            <Icone nome="trash" tamanho={20} />
            Apagar factura
          </BotaoDeGuardar>
        </>
      ) : (
        <>
          <button
            ref={oApagar}
            type="button"
            className="o-btn o-btn--danger-quiet ficha__eliminar"
            onClick={() => confirmarApagar(true)}
          >
            <Icone nome="trash" tamanho={20} />
            Apagar
          </button>
          <button type="button" className={podeMudar ? "o-btn" : "o-btn o-btn--primary"} onClick={aoFechar}>Fechar</button>
          {podeMudar && (
            <button type="button" className="o-btn o-btn--primary" onClick={() => aoMudar(fatura)}>
              <Icone nome="edit" tamanho={20} />
              Mudar
            </button>
          )}
        </>
      )}
    >
      <div className="ficha o-stack">
        <OQueSeFez frase={feito} />

        <Linhas
          linhas={[
            { rotulo: "Fornecedor", valor: fatura.fornecedor },
            { rotulo: "Período", valor: `${data(fatura.inicio)} a ${data(fatura.fim)}` },
            { rotulo: "Valor", valor: euros(fatura.valor) },
            { rotulo: "Carregada a", valor: data(fatura.carregadaEm) },
            ...(casa ? [{ rotulo: "Casa", valor: <Link to={fichaDaCasa(casa.id)}>{casa.nome}</Link> }] : []),
          ]}
        />

        {listaDosMeses && (
          <Nota>
            {`Conta nos acertos de ${listaDosMeses}, pelos dias de cada mês.`}
            {algumFechado && " Mudar ou apagar esta factura muda os meses já fechados: a folha diz antes o que vai acontecer."}
          </Nota>
        )}

        {semFicheiro ? (
          <Nota>
            {podeMudar
              ? "Esta factura entrou sem o ficheiro. Mude a factura para o juntar."
              : "Esta factura entrou sem o ficheiro."}
          </Nota>
        ) : emFalta || doAbrir === "em falta" ? (
          <Nota tom="aviso">
            {podeMudar
              ? "O ficheiro desta factura já não está disponível. Mude a factura e escolha-o outra vez."
              : "O ficheiro desta factura já não está disponível."}
          </Nota>
        ) : (
          <div className="o-stack">
            <button
              type="button"
              className={`o-btn o-btn--secondary${doAbrir === "a abrir" ? " is-loading" : ""}`}
              disabled={doAbrir === "a abrir"}
              onClick={() => void abrirFicheiro()}
            >
              <Icone nome="externalLink" tamanho={20} />
              Abrir a factura
            </button>
            <span className="o-caption">
              {[f.nome, f.bytes !== undefined ? tamanhoDeFicheiro(f.bytes) : null].filter(Boolean).join(" · ")}
            </span>
            {doAbrir === "nao abriu" && <Nota tom="aviso">A factura não abriu agora. Tente outra vez daqui a pouco.</Nota>}
          </div>
        )}

        {!podeMudar && (
          <Nota>A casa deixou de ter provisão de consumos: esta factura já não se muda, só se apaga.</Nota>
        )}

        {recusa && <Nota tom="alerta">{recusa}</Nota>}
      </div>
    </Folha>
  );
}
