import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { Folha } from "./Folha";
import { Nota } from "./Nota";
import { Seletor } from "./Seletor";
import { CampoDoFormulario } from "./CampoDoFormulario";
import { OQueSeFez } from "./FichaDaUnidade";
import { Icone } from "../lib/Icone";
import { data, diaEMes, euros, hora, isoLocal } from "../lib/formato";
import { useSessao } from "../auth/sessao";
import { ESTADOS, mudarPelaGestao } from "../residente/ocorrencias";
import type { EstadoDeOcorrencia } from "../dados/seed";
import { etiquetaDaOcorrencia, fichaDaCasa } from "../gestao/casas";
import { fichaDoInquilino } from "../gestao/inquilinos";
import {
  MAXIMO_DA_RESPOSTA, fraseDoQueSeGuardou, pressaDaOcorrencia, problemaDaResposta,
} from "../gestao/manutencao";
import type { LinhaDeOcorrencia } from "../gestao/manutencao";
import { useCustosDaOcorrencia } from "../despesas/loja";
import { total } from "../despesas/modelo";
import "../app/manutencao.css";

const ESTADOS_PELA_ORDEM: EstadoDeOcorrencia[] = ["recebida", "emCurso", "concluida", "semSeguimento"];

/** A ficha de uma ocorrência do lado da gestão: o que o residente escreveu e,
 *  por baixo, o que a gestão faz com ela — o estado e a resposta.
 *
 *  É a ficha do residente (`FichaDeOcorrencia`) vista do outro lado: as mesmas
 *  peças — o sítio e o dia com o estado à direita, o texto, a pressa, as
 *  fotografias —, a casa e quem escreveu a mais, e no lugar de "Editar" e
 *  "Eliminar", que são de quem escreveu, o estado e a resposta, que são da
 *  gestão. A gestão não muda o texto de ninguém.
 *
 *  **De uma anónima não se diz quem**, nem o quarto, e a ficha di-lo: a linha
 *  chega aqui já sem autor (`ocorrenciasDaGestao`).
 *
 *  **Nada se guarda sem "Guardar"**, e a ficha não se fecha ao guardar: diz o
 *  que se fez numa frase por cima do que mudou, como as secções da ficha da
 *  casa, e fica aberta para quem quiser ler o que escreveu. A resposta leva o
 *  nome de quem está na sessão e a hora; mudar só o estado deixa a resposta
 *  que lá estava, com o nome e a hora dela. Guarda-se na base
 *  (`mudarPelaGestao`), e o residente vê-a na ficha dele e no sino.
 *
 *  Abre-se pelo endereço (`?ocorrencia=`), e por isso a ficha recebe a linha
 *  da lista e não uma cópia: acompanha o que mudar enquanto está aberta.
 *
 *  **Os custos**, desde 12 de outubro de 2026 (caderno `2026-10-12-despesas.md`):
 *  as despesas da lista das Despesas ligadas a esta ocorrência, cada uma a abrir
 *  lá. **Lêem-se aqui, e registam-se só nas Despesas** — o Bruno: "a inserção
 *  terá de ser feita única e exclusivamente pela página de despesas para evitar
 *  duplas entradas de dados" —, com o campo Ocorrência da folha. */
export function FichaDaOcorrenciaNaGestao({ linha, aoFechar }: {
  linha: LinhaDeOcorrencia | null;
  aoFechar: () => void;
}) {
  /* A folha continua montada sem linha para a saída ter o que animar; sem
     conteúdo, não desenha nada. */
  if (!linha) return <Folha aberta={false} aoFechar={aoFechar} titulo="">{null}</Folha>;
  /* Uma ficha nova para cada ocorrência: o que se escreveu numa não passa para
     a seguinte. */
  return <Ficha key={linha.ocorrencia.id} linha={linha} aoFechar={aoFechar} />;
}

function Ficha({ linha, aoFechar }: { linha: LinhaDeOcorrencia; aoFechar: () => void }) {
  const { utilizador } = useSessao();
  const id = useId();
  const o = linha.ocorrencia;
  const [estado, setEstado] = useState<EstadoDeOcorrencia>(o.estado);
  const [resposta, setResposta] = useState(o.resposta?.texto ?? "");
  const [tentou, setTentou] = useState(false);
  const [feito, setFeito] = useState<string | null>(null);
  const [recusa, setRecusa] = useState<string | null>(null);
  const custos = useCustosDaOcorrencia(linha.ocorrencia.id);

  const problema = problemaDaResposta(estado, resposta);
  const mudou = estado !== o.estado || resposta.trim() !== (o.resposta?.texto ?? "");
  const etiqueta = etiquetaDaOcorrencia(o);
  /* O texto mudou depois de a gestão responder: o que se respondeu foi a
     outra versão, e é preciso sabê-lo antes de responder outra vez. */
  const editadaDepois = Boolean(o.editada && o.resposta && o.editada > o.resposta.data);

  async function guardar() {
    setTentou(true);
    if (problema || !mudou) return;
    const texto = resposta.trim();
    const mesmaResposta = texto === (o.resposta?.texto ?? "");
    setRecusa(null);
    const r = await mudarPelaGestao(o.id, {
      estado,
      resposta: !texto ? undefined
        : mesmaResposta ? o.resposta
          : { autor: utilizador?.nome ?? "A gestão", texto, data: isoLocal(new Date()) },
    });
    if (!r.ok) {
      setRecusa(r.razao);
      return;
    }
    setFeito(fraseDoQueSeGuardou(o, { estado, resposta: texto }, linha.autor?.nome));
    setTentou(false);
  }

  return (
    <Folha
      aberta
      aoFechar={aoFechar}
      titulo={o.assunto}
      subtitulo={`${o.tipo === "problema" ? "Problema" : "Sugestão"} · ${linha.casa.nome}`}
      rodape={(
        <>
          <button type="button" className="o-btn" onClick={aoFechar}>Fechar</button>
          <BotaoDeGuardar className="o-btn o-btn--primary" aoCarregar={guardar} desligado={!mudou}>
            Guardar
          </BotaoDeGuardar>
        </>
      )}
    >
      <div className="ficha o-stack">
        <OQueSeFez frase={feito} />
        {recusa && <Nota tom="alerta">{recusa}</Nota>}

        {/* O onde, a casa, quem e quando à esquerda, o estado de agora — o
            guardado, e não o que se está a escolher — à direita, como na
            ficha do residente. */}
        <div className="ficha__estado">
          <span className="o-caption ocorrencia__meta">
            <span>
              <Icone nome="mapPin" tamanho={16} />
              {linha.onde}
            </span>
            <span>
              <Icone nome="building" tamanho={16} />
              <Link to={fichaDaCasa(linha.casa.id)}>{linha.casa.nome}</Link>
            </span>
            {!o.anonima && linha.autor && (
              <span>
                <Icone nome="user" tamanho={16} />
                <Link to={fichaDoInquilino(linha.autor.id)}>{linha.autor.nome}</Link>
              </span>
            )}
            <span>
              <Icone nome="calendar" tamanho={16} />
              {data(o.criada)}, {hora(o.criada)}
            </span>
            {o.editada && (
              <span>
                <Icone nome="edit" tamanho={16} />
                Editada a {data(o.editada)}
              </span>
            )}
          </span>
          <span className={etiqueta.classe}>{etiqueta.nome}</span>
        </div>

        {o.anonima && (
          <Nota>Enviada sem nome. A app não mostra quem a escreveu, nem o quarto, que o diria.</Nota>
        )}

        <p className="o-body-sm ficha__texto">{o.descricao}</p>

        {/* A pressa é dos problemas; numa sugestão diria "Sugestão", que o
            subtítulo já diz. */}
        {o.tipo === "problema" && <Nota>{pressaDaOcorrencia(o)}</Nota>}

        {o.fotos && o.fotos.length > 0 && (
          <div className="ficha__fotos">
            {o.fotos.map((foto) => (
              <img key={foto.url} className="ficha__foto" src={foto.url} alt={foto.nome} />
            ))}
          </div>
        )}

        {editadaDepois && (
          <Nota tom="aviso">
            Quem escreveu mudou o texto a {data(o.editada!)}, depois da resposta: o que se respondeu foi à versão
            anterior.
          </Nota>
        )}

        <section className="o-stack manutencao__resposta">
          <h3 className="o-overline">O que a gestão faz</h3>
          <div className="o-field">
            {/* O grupo já se chama "Estado da ocorrência" para quem ouve; isto é
                a etiqueta à vista, como a dos campos. */}
            <span className="o-field__label" aria-hidden="true">Estado</span>
            <Seletor
              rotulo="Estado da ocorrência"
              opcoes={ESTADOS_PELA_ORDEM.map((e) => ({ id: e, nome: ESTADOS[o.tipo][e] }))}
              escolhida={estado}
              aoEscolher={(e) => { setEstado(e); setFeito(null); }}
            />
          </div>
          <CampoDoFormulario
            id={`${id}-resposta`}
            rotulo="Resposta"
            opcional={estado !== "semSeguimento"}
            dica={o.anonima
              ? "Quem a escreveu lê-a na ficha da ocorrência e no sino, com o seu nome."
              : `${linha.autor?.nome.split(" ")[0] ?? "Quem a escreveu"} lê-a na ficha da ocorrência e no sino, com o seu nome.`}
            erro={tentou ? problema : null}
          >
            {(ligacao) => (
              <textarea
                {...ligacao}
                className="o-textarea"
                rows={4}
                maxLength={MAXIMO_DA_RESPOSTA + 200}
                placeholder={estado === "semSeguimento"
                  ? "Porque fica sem seguimento"
                  : "O que se vai fazer, e quando"}
                value={resposta}
                onChange={(e) => { setResposta(e.target.value); setFeito(null); }}
              />
            )}
          </CampoDoFormulario>
          {o.resposta && (
            <p className="o-caption manutencao__quem-respondeu">
              Respondida por {o.resposta.autor} a {data(o.resposta.data)}, {hora(o.resposta.data)}.
            </p>
          )}
        </section>

        <section className="o-stack manutencao__custos">
          <h3 className="o-overline">Custos</h3>
          {custos.length === 0 ? (
            <p className="o-caption">
              Ainda sem custos. Registam-se nas <Link to="/despesas">Despesas</Link>, com esta ocorrência no campo
              Ocorrência, e aparecem aqui.
            </p>
          ) : (
            <ul className="manutencao__lista-de-custos">
              {custos.map((d) => (
                <li key={d.id}>
                  <Link to={`/despesas?mes=${d.data.slice(0, 7)}&despesa=${d.id}`}>{d.descricao}</Link>
                  <span className="o-caption">{diaEMes(d.data)}{d.quemPaga !== "senhorio" ? ` · paga ${d.quemPaga === "inquilino" ? "o inquilino" : "a gestora"}` : ""}</span>
                  <span className="manutencao__custo">{euros(d.valor)}</span>
                </li>
              ))}
              {custos.length > 1 && (
                <li className="manutencao__total">
                  <span>Total</span>
                  <span className="manutencao__custo">{euros(total(custos.map((d) => ({ valor: d.valor, naoFeita: false }))))}</span>
                </li>
              )}
            </ul>
          )}
        </section>
      </div>
    </Folha>
  );
}
