import { useId, useState } from "react";
import { Folha } from "./Folha";
import { Nota } from "./Nota";
import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { CampoDoFormulario } from "./CampoDoFormulario";
import { ComSufixo } from "./PecasDosCampos";
import {
  comissaoDaCasa, definirComissaoDaCasa, definirComissaoDaOrganizacao, definirComissaoDoSenhorio, percentagemEscrita,
  problemaDaPercentagem, taxa, useComissao,
} from "../comissao/loja";
import "../app/folhas-da-casa.css";

/** Os pop-ups da comissão de gestão (caderno
 *  `docs/cadernos/2026-10-12-relatorios.md`, ponto 3): o da organização, nas
 *  Definições, e o de uma casa, na ficha dela, que muda também a do senhorio.
 *
 *  Como as folhas da casa: abrem com o que está guardado, gravam pela loja
 *  (`comissao/loja.ts`), que diz a razão quando recusa, e não se fecham
 *  sozinhas — chamam `aoGuardar` com a frase do que se fez, e quem as abriu
 *  fecha-as e mostra-a. */

export function Rodape({ aoCancelar, aoGuardar }: { aoCancelar: () => void; aoGuardar: () => Promise<void> }) {
  return (
    <>
      <button type="button" className="o-btn marcar__voltar" onClick={aoCancelar}>Cancelar</button>
      <BotaoDeGuardar className="o-btn o-btn--primary" aoCarregar={aoGuardar}>Guardar</BotaoDeGuardar>
    </>
  );
}

/** Um campo de percentagem, com o "%" por dentro. A folha dos impostos usa-o
 *  também (`FolhasDosImpostos.tsx`). */
export function CampoDaPercentagem({ id, rotulo, valor, erro, dica, aoMudar }: {
  id: string;
  rotulo: string;
  valor: string;
  erro: string | null;
  dica: string;
  aoMudar: (valor: string) => void;
}) {
  return (
    <CampoDoFormulario id={id} rotulo={rotulo} erro={erro} dica={dica}>
      {(ligacao) => (
        <ComSufixo sufixo="%">
          <input
            {...ligacao}
            className="o-input"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={valor}
            onChange={(e) => aoMudar(e.target.value)}
          />
        </ComSufixo>
      )}
    </CampoDoFormulario>
  );
}

/** A comissão da organização: a percentagem das rendas e o IVA, para todas as
 *  casas que não tenham a sua. */
export function FolhaDaComissao({ aberta, aoFechar, aoGuardar }: {
  aberta: boolean;
  aoFechar: () => void;
  aoGuardar: (frase: string) => void;
}) {
  const comissao = useComissao();
  const id = useId();
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [escrita, setEscrita] = useState({ percentagem: "", iva: "" });
  const [tentou, setTentou] = useState(false);
  const [razao, setRazao] = useState<string | null>(null);

  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setEscrita({ percentagem: percentagemEscrita(comissao.percentagem), iva: percentagemEscrita(comissao.iva) });
      setTentou(false);
      setRazao(null);
    }
  }

  const proprias = Object.keys(comissao.porCasa).length + Object.keys(comissao.porProprietario).length;

  async function guardar() {
    setTentou(true);
    const feito = await definirComissaoDaOrganizacao(escrita);
    if (!feito.ok) {
      setRazao(feito.razao);
      return;
    }
    aoGuardar(feito.frase);
  }

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Comissão de gestão"
      subtitulo="A da organização, para todas as casas"
      rodape={<Rodape aoCancelar={aoFechar} aoGuardar={guardar} />}
    >
      <div className="folha-da-casa">
        <CampoDaPercentagem
          id={`${id}-percentagem`}
          rotulo="Percentagem das rendas"
          valor={escrita.percentagem}
          erro={tentou ? problemaDaPercentagem(escrita.percentagem, "comissão") : null}
          dica="Sobre a renda habitacional que entra. A provisão de consumos e a taxa de serviços ficam de fora."
          aoMudar={(percentagem) => { setEscrita({ ...escrita, percentagem }); setRazao(null); }}
        />
        <CampoDaPercentagem
          id={`${id}-iva`}
          rotulo="IVA da comissão"
          valor={escrita.iva}
          erro={tentou ? problemaDaPercentagem(escrita.iva, "IVA") : null}
          dica={`${taxa(23)} no continente. Uma gestora isenta escreve 0.`}
          aoMudar={(iva) => { setEscrita({ ...escrita, iva }); setRazao(null); }}
        />
        {proprias > 0 && (
          <Nota>
            As casas e os senhorios com percentagem própria ficam com ela. O IVA vale para todos.
          </Nota>
        )}
        <Nota>Os relatórios contam a comissão de cada vez: uma mudança aqui vale também para os meses que já passaram.</Nota>
        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
    </Folha>
  );
}

/** Um senhorio da casa, com o nome, e quantas outras casas tem na organização. */
export type SenhorioDaComissao = { id: string; nome: string; outrasCasas: number };

type Escolha = "organizacao" | "senhorio" | "casa";

/** A comissão de uma casa (o Bruno, a 13 de outubro de 2026: "posso querer
 *  cobrar uma comissão diferente para cada senhorio e para cada casa"): a da
 *  organização, a do senhorio — que vale em todas as casas dele que não têm a
 *  sua —, ou uma só desta casa. O IVA é sempre o da organização.
 *
 *  O senhorio de que se fala é o que já dá a percentagem a esta casa, ou, sem
 *  nenhum, o primeiro pela ordem do contrato: é o que `comissaoDaCasa` lê. Mudar
 *  a dele muda as outras casas dele, e a folha di-lo antes de se guardar. */
export function FolhaDaComissaoDaCasa({ aberta, aoFechar, casaId, casa, senhorios, aoGuardar }: {
  aberta: boolean;
  aoFechar: () => void;
  casaId: string;
  /** O nome, para o subtítulo. */
  casa: string;
  /** Os senhorios da casa, pela ordem do contrato. */
  senhorios: readonly SenhorioDaComissao[];
  aoGuardar: (frase: string) => void;
}) {
  const comissao = useComissao();
  const id = useId();
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [escolha, setEscolha] = useState<Escolha>("organizacao");
  const [daCasa, setDaCasa] = useState("");
  const [doSenhorio, setDoSenhorio] = useState("");
  const [tentou, setTentou] = useState(false);
  const [razao, setRazao] = useState<string | null>(null);

  const agora = comissaoDaCasa(comissao, casaId, senhorios.map((x) => x.id));
  const senhorio = agora.origem.de === "senhorio"
    ? senhorios.find((x) => x.id === (agora.origem as { proprietarioId: string }).proprietarioId) ?? senhorios[0]
    : senhorios[0];
  const doSenhorioAgora = senhorio ? comissao.porProprietario[senhorio.id] : undefined;

  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setEscolha(agora.origem.de);
      setDaCasa(percentagemEscrita(agora.percentagem));
      setDoSenhorio(percentagemEscrita(doSenhorioAgora ?? comissao.percentagem));
      setTentou(false);
      setRazao(null);
    }
  }

  const escrita = escolha === "casa" ? daCasa : escolha === "senhorio" ? doSenhorio : null;
  const erro = tentou && escrita !== null ? problemaDaPercentagem(escrita, "comissão") : null;

  async function guardar() {
    setTentou(true);
    if (escrita !== null && problemaDaPercentagem(escrita, "comissão")) return;
    /* A da casa primeiro: é ela que manda, e um senhorio mudado com a casa
       ainda com a sua não mudava nada nesta casa. */
    const daCasaFeito = await definirComissaoDaCasa(casaId, escolha === "casa" ? daCasa : null);
    if (!daCasaFeito.ok) { setRazao(daCasaFeito.razao); return; }
    if (escolha === "casa" || !senhorio) { aoGuardar(daCasaFeito.frase); return; }
    const doSenhorioFeito = await definirComissaoDoSenhorio(senhorio.id, escolha === "senhorio" ? doSenhorio : null);
    if (!doSenhorioFeito.ok) { setRazao(doSenhorioFeito.razao); return; }
    aoGuardar(
      doSenhorioFeito.frase === "A comissão ficou como estava." ? daCasaFeito.frase : doSenhorioFeito.frase,
    );
  }

  const outras = senhorio?.outrasCasas ?? 0;
  const nasOutras = outras === 0 ? "" : outras === 1 ? " Vale também na outra casa dele." : ` Vale também nas outras ${outras} casas dele.`;

  const opcoes: { valor: Escolha; nome: string; descricao: string }[] = [
    {
      valor: "organizacao",
      nome: "A da organização",
      descricao: `${taxa(comissao.percentagem)} das rendas. Muda-se nas Definições.`,
    },
    ...(senhorio ? [{
      valor: "senhorio" as const,
      nome: `A do senhorio, ${senhorio.nome}`,
      descricao: doSenhorioAgora === undefined
        ? `Uma percentagem para todas as casas dele que não tenham a sua.`
        : `${taxa(doSenhorioAgora)}, em todas as casas dele que não têm a sua.`,
    }] : []),
    { valor: "casa", nome: "Só desta casa", descricao: "Manda sobre a do senhorio e a da organização." },
  ];

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Comissão de gestão"
      subtitulo={casa}
      rodape={<Rodape aoCancelar={aoFechar} aoGuardar={guardar} />}
    >
      <div className="folha-da-casa">
        <fieldset className="folha-da-casa__opcoes">
          <legend className="o-field__label">Que percentagem vale nesta casa</legend>
          {opcoes.map((o) => (
            <label key={o.valor} className="o-choice o-choice--radio folha-da-casa__opcao">
              <input
                type="radio"
                name={`${id}-qual`}
                checked={escolha === o.valor}
                onChange={() => { setEscolha(o.valor); setRazao(null); }}
              />
              <span className="o-choice__box" />
              <span className="o-choice__text">
                <span>{o.nome}</span>
                <span className="o-choice__desc">{o.descricao}</span>
              </span>
            </label>
          ))}
        </fieldset>
        {escolha === "senhorio" && senhorio && (
          <CampoDaPercentagem
            id={`${id}-senhorio`}
            rotulo={`Comissão de ${senhorio.nome}`}
            valor={doSenhorio}
            erro={erro}
            dica={`Sobre a renda habitacional que entra.${nasOutras}`}
            aoMudar={(v) => { setDoSenhorio(v); setRazao(null); }}
          />
        )}
        {escolha === "casa" && (
          <CampoDaPercentagem
            id={`${id}-percentagem`}
            rotulo="Percentagem das rendas"
            valor={daCasa}
            erro={erro}
            dica="Sobre a renda habitacional que entra nesta casa."
            aoMudar={(v) => { setDaCasa(v); setRazao(null); }}
          />
        )}
        {escolha === "organizacao" && senhorio && doSenhorioAgora !== undefined && (
          <Nota tom="aviso">
            {senhorio.nome} deixa de ter comissão própria.{nasOutras.replace("Vale também", "Passa a valer a da organização também")}
          </Nota>
        )}
        {senhorios.length > 1 && (
          <Nota>
            Com vários senhorios, vale a do primeiro no contrato que tenha a sua. Para outra, dê a esta casa uma só dela.
          </Nota>
        )}
        <Nota>
          O IVA é o da organização, {taxa(comissao.iva)}. Os relatórios contam a comissão de cada vez: uma mudança aqui
          vale também para os meses que já passaram.
        </Nota>
        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
    </Folha>
  );
}
