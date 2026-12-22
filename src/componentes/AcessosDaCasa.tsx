import { useEffect, useState } from "react";
import { FolhaDoCodigo } from "./FolhaDoCodigo";
import { Folha } from "./Folha";
import { Seccao } from "./Fichas";
import { Nota } from "./Nota";
import { Segredo } from "./Segredo";
import { Icone } from "../lib/Icone";
import type { Codigo, Unidade } from "../dados/seed";
import { useSessao } from "../auth/sessao";
import { historicoDosCodigos, recarregarCodigosDaGestao, useCodigosDaGestao, valoresDosCodigos } from "../codigos/loja";
import type { CodigoDaGestao } from "../codigos/loja";
import { codigosPorFamilia, fraseDoHistorico, legendaDoCodigo } from "../gestao/codigos";
import type { LinhaDoHistorico } from "../gestao/codigos";
import { data, isoEmLisboa } from "../lib/formato";

/** "21 Out 2026, 15:28", na hora de Lisboa. */
const quandoFoi = (instante: string) => {
  const l = isoEmLisboa(new Date(instante));
  return `${data(l.slice(0, 10))}, ${l.slice(11, 16)}`;
};

type CodigoComValores = CodigoDaGestao & Pick<Codigo, "campos" | "nota">;
/* Na lista, um código com os valores da mesma versão, ou à espera deles. */
type LinhaDoCodigo = CodigoDaGestao & { valores: Pick<Codigo, "campos" | "nota"> | null };

/** Os códigos de acesso de uma casa, na ficha da casa (caderno
 *  `2026-10-21-a-vida-da-casa.md`, decisões 1, 2, 11 e 13): as portas, os
 *  cacifos, a rede e os serviços, com os valores tapados pelo `Segredo`, como os
 *  residentes os vêem, revelados um de cada vez por um toque. "Novo código" e o
 *  lápis de cada um abrem a folha (`FolhaDoCodigo`); "Histórico" diz quem mudou o
 *  quê, sem os valores.
 *
 *  **Só quem gere a casa os vê** (o gestor, e, na demonstração, quem a vê,
 *  `gereOsCodigos`): um proprietário lê uma frase a dizê-lo, e a base não lhe dá
 *  nenhum. **Os valores lêem-se ao abrir a ficha**, desta casa e de mais
 *  nenhuma (`valoresDosCodigos`), e outra vez quando um código muda; a loja da
 *  gestão só traz os nomes e as datas. */
export function AcessosDaCasa({ casaId, casa, quartos, hoje }: {
  casaId: string;
  casa: string;
  /** Os quartos da casa; vazio numa casa inteira. */
  quartos: readonly Unidade[];
  hoje: string;
}) {
  const { gereOsCodigos } = useSessao();
  const todos = useCodigosDaGestao();
  const [aberta, setAberta] = useState(false);
  const [aMudar, setAMudar] = useState<CodigoComValores | null>(null);
  const [feito, setFeito] = useState<string | null>(null);
  const [historicoAberto, setHistoricoAberto] = useState(false);

  /* A frase é desta casa: andar para a ficha de outra não a leva. */
  const [casaAntes, setCasaAntes] = useState(casaId);
  if (casaId !== casaAntes) {
    setCasaAntes(casaId);
    setAberta(false);
    setFeito(null);
    setHistoricoAberto(false);
  }

  const daCasa = todos.filter((c) => c.casaId === casaId);
  /* Lê-se outra vez quando muda o que a loja diz desta casa: um código novo, um
     apagado, uma versão nova. */
  const assinatura = daCasa.map((c) => `${c.id}:${c.versao}`).sort().join(",");
  const [valores, setValores] = useState<{
    de: string; mapa: Map<string, Pick<Codigo, "campos" | "nota"> & { versao: number }>;
  } | null>(null);
  /* O erro é da casa onde aconteceu: andar para outra ficha não o leva. */
  const [erro, setErro] = useState<{ de: string; mensagem: string } | null>(null);
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    if (!gereOsCodigos) return;
    let vivo = true;
    valoresDosCodigos(casaId)
      .then((mapa) => {
        if (!vivo) return;
        setValores({ de: casaId, mapa });
        setErro(null);
      })
      .catch((causa: unknown) => {
        if (vivo) setErro({ de: casaId, mensagem: causa instanceof Error ? causa.message : "Não foi possível ler os códigos." });
      });
    return () => { vivo = false; };
  }, [casaId, assinatura, gereOsCodigos, tentativa]);

  /* Valores mais novos do que a loja (o aviso do Realtime perdeu-se, ou uma
     leitura de fundo falhou): pede-se à loja que se leia outra vez, uma vez por
     estado, para a linha não ficar em "A actualizar…" à espera de um aviso que
     pode não vir. */
  const atrasada = valores?.de === casaId
    && daCasa.some((c) => (valores.mapa.get(c.id)?.versao ?? 0) > c.versao);
  useEffect(() => {
    if (atrasada) void recarregarCodigosDaGestao();
  }, [atrasada, assinatura]);

  if (!gereOsCodigos) {
    return (
      <Seccao nivel={2} titulo="Acessos">
        <p className="o-caption">Os códigos de acesso só os vê e muda quem gere a casa.</p>
      </Seccao>
    );
  }

  const mapa = valores?.de === casaId ? valores.mapa : null;
  const erroDosValores = erro?.de === casaId ? erro.mensagem : null;
  /* Só se junta um código aos valores da mesma versão: com versões diferentes
     (outro separador mudou-o, e a leitura nova ainda não chegou), a linha fica no
     lugar dela, com "A actualizar…" e o lápis por usar, sem valores velhos por
     baixo do nome novo, e a folha nunca abre com eles. A lista não se desmonta: o
     foco volta ao lápis que abriu a folha. */
  const linhas: LinhaDoCodigo[] = daCasa.map((c) => {
    const v = mapa?.get(c.id);
    return { ...c, valores: v && v.versao === c.versao ? { campos: v.campos, ...(v.nota ? { nota: v.nota } : {}) } : null };
  });
  const grupos = codigosPorFamilia(linhas, casaId);
  const aLer = daCasa.length > 0 && !mapa && !erroDosValores;

  function abrir(c: LinhaDoCodigo | null) {
    if (c && !c.valores) return;
    setAMudar(c && c.valores ? { ...c, ...c.valores } : null);
    setAberta(true);
  }

  return (
    <>
      <Seccao nivel={2} titulo="Acessos">
        <div role="status" className="percurso__feito">
          {feito && (
            <p className="percurso__frase">
              <Icone nome="info" tamanho={16} />
              <span>{feito}</span>
            </p>
          )}
        </div>

        {daCasa.length === 0 ? (
          <p className="o-caption">
            Esta casa ainda não tem códigos. A porta, o cacifo de cada quarto, a rede e as contas da casa ficam aqui, e
            quem mora nela vê-os nos Acessos.
          </p>
        ) : aLer ? (
          <p className="o-caption">A ler os códigos…</p>
        ) : erroDosValores ? (
          <>
            <Nota tom="alerta">{erroDosValores}</Nota>
            <div className="editar-casa__accoes">
              <button type="button" className="o-btn o-btn--secondary o-btn--sm" onClick={() => setTentativa((t) => t + 1)}>
                <Icone nome="refresh" tamanho={16} />
                Tentar outra vez
              </button>
            </div>
          </>
        ) : (
          <>
            {grupos.map((g) => (
              <div key={g.id} className="o-stack">
                <h3 className="o-overline">{g.nome}</h3>
                <ul className="consumos__conta ficha-da-casa__lista">
                  {g.lista.map((c) => (
                    <li key={c.id} className="ficha-da-casa__codigo">
                      <div className="ficha-da-casa__codigo-cabeca">
                        <span className="residente__texto">
                          <span className="ficha-da-casa__nome">{c.nome}</span>
                          <span className="o-caption">{legendaDoCodigo(c, quartos, hoje)}</span>
                        </span>
                        <button
                          type="button"
                          className="o-btn o-btn--icon o-btn--ghost o-btn--sm o-pressable"
                          aria-haspopup="dialog"
                          aria-label={c.valores ? `Mudar ${c.nome}` : `Mudar ${c.nome} (a actualizar)`}
                          aria-disabled={c.valores ? undefined : true}
                          title={`Mudar ${c.nome}`}
                          onClick={() => abrir(c)}
                        >
                          <Icone nome="edit" tamanho={16} />
                        </button>
                      </div>
                      {c.valores ? (
                        <div className="acesso__campos">
                          {c.valores.campos.map((x, i) => (
                            <Segredo key={`${i}-${x.rotulo}`} rotulo={x.rotulo} valor={x.valor} secreto={x.secreto} de={c.nome} />
                          ))}
                        </div>
                      ) : (
                        <p className="o-caption">A actualizar…</p>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            <Nota>
              Os valores estão tapados: toque num para o ver durante quinze segundos. Quem mora na casa vê os da casa e
              os do seu quarto; quem já saiu não vê nenhum.
            </Nota>
          </>
        )}

        <div className="editar-casa__accoes">
          <button type="button" className="o-btn o-btn--secondary o-btn--sm" aria-haspopup="dialog" onClick={() => abrir(null)}>
            <Icone nome="plus" tamanho={16} />
            Novo código
          </button>
          <button type="button" className="o-btn o-btn--ghost o-btn--sm" aria-haspopup="dialog" onClick={() => setHistoricoAberto(true)}>
            <Icone nome="history" tamanho={16} />
            Histórico
          </button>
        </div>
      </Seccao>

      <FolhaDoCodigo
        aberta={aberta}
        aoFechar={() => setAberta(false)}
        casaId={casaId}
        casa={casa}
        quartos={quartos}
        codigo={aMudar}
        aoFeito={(frase) => {
          setAberta(false);
          setFeito(frase);
        }}
      />

      <HistoricoDosCodigos aberta={historicoAberto} aoFechar={() => setHistoricoAberto(false)} casaId={casaId} casa={casa} />
    </>
  );
}

/** O histórico dos códigos de uma casa, do mais recente para trás: quem criou,
 *  mudou ou apagou cada um, e o que mudou, **sem os valores** (decisão 13). Um
 *  histórico com os valores antigos seria um molho de chaves que muitas vezes
 *  ainda abrem. Lê-se ao abrir. */
function HistoricoDosCodigos({ aberta, aoFechar, casaId, casa }: {
  aberta: boolean;
  aoFechar: () => void;
  casaId: string;
  casa: string;
}) {
  const [linhas, setLinhas] = useState<LinhaDoHistorico[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  /* Cada abertura lê outra vez: arruma-se ao abrir, durante o desenho. */
  const [abertaAntes, setAbertaAntes] = useState(false);
  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setLinhas(null);
      setErro(null);
    }
  }

  useEffect(() => {
    if (!aberta) return;
    let vivo = true;
    historicoDosCodigos(casaId)
      .then((l) => { if (vivo) setLinhas(l); })
      .catch((causa: unknown) => { if (vivo) setErro(causa instanceof Error ? causa.message : "Não foi possível ler o histórico."); });
    return () => { vivo = false; };
  }, [aberta, casaId]);

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Histórico dos códigos"
      subtitulo={casa}
      rodape={<button type="button" className="o-btn o-btn--primary" onClick={aoFechar}>Fechar</button>}
    >
      <div className="editar-casa__ecra">
        {erro ? (
          <Nota tom="alerta">{erro}</Nota>
        ) : !linhas ? (
          <p className="o-caption">A ler o histórico…</p>
        ) : linhas.length === 0 ? (
          <p className="o-caption">Ainda ninguém criou nem mudou um código desta casa na app.</p>
        ) : (
          <ul className="consumos__conta ficha-da-casa__lista">
            {linhas.map((l, i) => (
              <li key={`${l.quando}-${i}`} className="ficha-da-casa__codigo">
                <span className="residente__texto">
                  <span className="ficha-da-casa__nome">{l.codigo}</span>
                  <span className="o-body-sm">{fraseDoHistorico(l)}</span>
                  <span className="o-caption">{quandoFoi(l.quando)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
        <Nota>O histórico não guarda os valores: diz quem mudou o quê e quando.</Nota>
      </div>
    </Folha>
  );
}
