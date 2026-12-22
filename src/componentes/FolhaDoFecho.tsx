import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { useId, useState } from "react";
import { Folha } from "./Folha";
import { Nota } from "./Nota";
import { CampoDoFormulario, ErroDoCampo } from "./CampoDoFormulario";
import { CampoDeHora, Pilulas } from "./PecasDosCampos";
import { EscolhaDaCasa } from "./EscolhaDaCasa";
import { useSessao } from "../auth/sessao";
import { chaveDoDia } from "../dados/zonas";
import { contagem, diaEMes, hora } from "../lib/formato";
import { fecharEspacos } from "../reservas/loja";
import {
  MAXIMO_DO_MOTIVO, MOTIVOS_PROPOSTOS, lerFechoEscrito, problemasDoFecho, reservasQueCancela,
} from "../reservas/fechos";
import type { CampoDoFecho, FechoDeEspaco, FechoEscrito, ReservaCancelada } from "../reservas/fechos";
import type { EspacoDaGestao, ReservaDaGestao } from "../gestao/utilizacao";
import "../app/utilizacao-da-gestao.css";

const TODOS_OS_CAMPOS: CampoDoFecho[] = ["espacos", "inicio", "fim", "motivo"];

/** A hora cheia seguinte, e três horas depois: o tamanho de uma limpeza. */
function propostaDeHoras(agora: Date) {
  const inicio = new Date(agora);
  inicio.setMinutes(0, 0, 0);
  inicio.setHours(inicio.getHours() + 1);
  const fim = new Date(inicio.getTime() + 3 * 3_600_000);
  const hh = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:00`;
  return { diaDeInicio: chaveDoDia(inicio), horaDeInicio: hh(inicio), diaDeFim: chaveDoDia(fim), horaDeFim: hh(fim) };
}

/** A folha que fecha espaços: a casa, os espaços dela, de quando a quando, e o
 *  motivo (caderno `2026-10-12-reservas.md`, pontos 5 e 6).
 *
 *  Um ecrã só, e não passos: são quatro coisas curtas, e a que pesa — o que se
 *  vai cancelar — só se sabe com as quatro escritas. Diz-se por cima do botão,
 *  numa nota que muda enquanto se escreve, com o espaço, a hora e quem: quem
 *  fecha a cozinha ao jantar vê de quem são as reservas antes de as cancelar.
 *
 *  Os erros aparecem junto ao campo, com as palavras da loja
 *  (`problemasDoFecho`), quando se sai de um campo escrito ou se tenta fechar.
 *  Começa vazia de cada vez que abre, com a casa dos filtros da página, o
 *  início na hora cheia seguinte e o fim três horas depois. */
export function FolhaDoFecho({ aberta, aoFechar, espacos, reservas, fechos, casaInicial, aoFecharEspacos }: {
  aberta: boolean;
  aoFechar: () => void;
  /** Os espaços que se reservam, de todas as casas. */
  espacos: readonly EspacoDaGestao[];
  /** As reservas como a gestão as vê agora, sem as canceladas. */
  reservas: readonly ReservaDaGestao[];
  fechos: readonly FechoDeEspaco[];
  /** A casa escolhida nos filtros da página, quando é uma. */
  casaInicial?: string;
  aoFecharEspacos: (fecho: FechoDeEspaco, canceladas: ReservaCancelada[]) => void;
}) {
  const { utilizador } = useSessao();
  const id = useId();
  const casas = [...new Map(espacos.map((e) => [e.casa.id, e.casa])).values()];
  const vazio = (): FechoEscrito => ({
    casaId: casas.some((c) => c.id === casaInicial) ? casaInicial! : casas.length === 1 ? casas[0].id : "",
    zonaIds: [],
    ...propostaDeHoras(new Date()),
    motivo: "",
  });
  const [escrito, setEscrito] = useState<FechoEscrito>(vazio);
  const [vistos, setVistos] = useState<ReadonlySet<CampoDoFecho>>(new Set());
  const [recusa, setRecusa] = useState<string | null>(null);

  /* Cada abertura começa do princípio: o que se escreveu num fecho que não se
     fez não fica à espera do seguinte. Durante o render, e não num efeito, para
     não haver um primeiro desenho com o que lá estava. */
  const [abertaAntes, setAbertaAntes] = useState(aberta);
  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setEscrito(vazio());
      setVistos(new Set());
      setRecusa(null);
    }
  }

  const agora = new Date();
  const zonas = espacos.map((e) => e.zona);
  const daCasa = espacos.filter((e) => e.casa.id === escrito.casaId);
  const problemas = problemasDoFecho(escrito, zonas, fechos, agora);
  const erroDe = (campo: CampoDoFecho) => (vistos.has(campo) ? problemas[campo] ?? null : null);
  const mudar = (parte: Partial<FechoEscrito>) => { setEscrito((e) => ({ ...e, ...parte })); setRecusa(null); };
  const ver = (campo: CampoDoFecho) => setVistos((v) => new Set(v).add(campo));

  /* O que se cancelaria, com as contas da loja, quando o que está escrito já se
     percebe. */
  const percebe = Boolean(escrito.zonaIds.length > 0 && !problemas.espacos && !problemas.inicio && !problemas.fim);
  const aCancelar = percebe
    ? reservasQueCancela(lerFechoEscrito(escrito), reservas.map((r) => r.reserva), agora)
      .flatMap((x) => reservas.filter((r) => r.reserva === x))
    : [];
  const quantos = escrito.zonaIds.length;

  async function fechar() {
    setVistos(new Set(TODOS_OS_CAMPOS));
    if (Object.keys(problemas).length > 0) return;
    const feito = await fecharEspacos(escrito, zonas, reservas.map((r) => r.reserva), utilizador?.nome ?? "A gestão");
    if (!feito.ok) {
      setRecusa(feito.razao);
      return;
    }
    aoFecharEspacos(feito.fecho, feito.canceladas);
  }

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Fechar um espaço"
      subtitulo="Ninguém o reserva enquanto estiver fechado"
      rodape={(
        <>
          <button type="button" className="o-btn" onClick={aoFechar}>Cancelar</button>
          <BotaoDeGuardar className="o-btn o-btn--primary" aoCarregar={fechar}>
            {quantos <= 1 ? "Fechar o espaço" : `Fechar ${quantos} espaços`}
          </BotaoDeGuardar>
        </>
      )}
    >
      <div className="ficha o-stack fecho">
        {casas.length > 1 && (
          <EscolhaDaCasa
            casas={casas}
            escolhida={escrito.casaId}
            aoEscolher={(casaId) => mudar({ casaId, zonaIds: [] })}
            erro={!escrito.casaId && vistos.has("espacos") ? "Escolha a casa." : null}
          />
        )}

        {escrito.casaId && (
          <div className="o-stack fecho__espacos">
            <Pilulas
              rotulo="Espaços"
              multipla
              opcoes={daCasa.map((e) => ({ id: e.zona.id, nome: e.zona.nome, icone: e.zona.icone }))}
              escolhidas={escrito.zonaIds}
              aoAlternar={(zonaId) => {
                mudar({
                  zonaIds: escrito.zonaIds.includes(zonaId)
                    ? escrito.zonaIds.filter((x) => x !== zonaId)
                    : [...escrito.zonaIds, zonaId],
                });
                ver("espacos");
              }}
              erro={erroDe("espacos")}
              dica="Os que se reservam. Um corte de água fecha vários de uma vez."
            />
            {daCasa.length > 1 && (
              <button
                type="button"
                className="o-btn o-btn--ghost fecho__todos"
                onClick={() => {
                  mudar({ zonaIds: quantos === daCasa.length ? [] : daCasa.map((e) => e.zona.id) });
                  ver("espacos");
                }}
              >
                {quantos === daCasa.length ? "Desmarcar todos" : "Marcar todos"}
              </button>
            )}
          </div>
        )}

        <div className="editar-casa__pilha-curta">
          <div className="condicoes__par">
            <CampoDoFormulario id={`${id}-dia-de-inicio`} rotulo="Fecha a">
              {(ligacao) => (
                <input
                  {...ligacao}
                  className="o-input"
                  type="date"
                  min={chaveDoDia(agora)}
                  value={escrito.diaDeInicio}
                  aria-invalid={erroDe("inicio") ? true : undefined}
                  aria-describedby={`${id}-inicio`}
                  onChange={(e) => mudar({ diaDeInicio: e.target.value })}
                  onBlur={() => ver("inicio")}
                />
              )}
            </CampoDoFormulario>
            <CampoDeHora
              id={`${id}-hora-de-inicio`}
              rotulo="às"
              valor={escrito.horaDeInicio}
              erro={Boolean(erroDe("inicio"))}
              descrito={`${id}-inicio`}
              aoMudar={(horaDeInicio) => { mudar({ horaDeInicio }); ver("inicio"); }}
            />
          </div>
          <span id={`${id}-inicio`} className="editar-casa__sob-o-par">
            {erroDe("inicio") && <ErroDoCampo id={`${id}-inicio-erro`}>{erroDe("inicio")}</ErroDoCampo>}
          </span>
        </div>

        <div className="editar-casa__pilha-curta">
          <div className="condicoes__par">
            <CampoDoFormulario id={`${id}-dia-de-fim`} rotulo="Reabre a">
              {(ligacao) => (
                <input
                  {...ligacao}
                  className="o-input"
                  type="date"
                  min={escrito.diaDeInicio || chaveDoDia(agora)}
                  value={escrito.diaDeFim}
                  aria-invalid={erroDe("fim") ? true : undefined}
                  aria-describedby={`${id}-fim`}
                  onChange={(e) => mudar({ diaDeFim: e.target.value })}
                  onBlur={() => ver("fim")}
                />
              )}
            </CampoDoFormulario>
            <CampoDeHora
              id={`${id}-hora-de-fim`}
              rotulo="às"
              valor={escrito.horaDeFim}
              erro={Boolean(erroDe("fim"))}
              descrito={`${id}-fim`}
              aoMudar={(horaDeFim) => { mudar({ horaDeFim }); ver("fim"); }}
            />
          </div>
          <span id={`${id}-fim`} className="editar-casa__sob-o-par">
            {erroDe("fim") && <ErroDoCampo id={`${id}-fim-erro`}>{erroDe("fim")}</ErroDoCampo>}
            <span className="o-field__hint">A partir desta hora já se pode marcar outra vez.</span>
          </span>
        </div>

        <div className="o-stack fecho__motivo">
          <Pilulas
            rotulo="Motivo"
            opcoes={MOTIVOS_PROPOSTOS.map((m) => ({ id: m, nome: m }))}
            escolhidas={MOTIVOS_PROPOSTOS.filter((m) => m === escrito.motivo.trim())}
            aoAlternar={(motivo) => { mudar({ motivo }); ver("motivo"); }}
          />
          <CampoDoFormulario
            id={`${id}-motivo`}
            rotulo="O que os residentes lêem"
            dica="Na folha de reservar, nas Reservas e no sino de quem mora na casa."
            erro={erroDe("motivo")}
          >
            {(ligacao) => (
              <input
                {...ligacao}
                className="o-input"
                type="text"
                maxLength={MAXIMO_DO_MOTIVO + 40}
                placeholder="Escolha um acima, ou escreva"
                value={escrito.motivo}
                onChange={(e) => mudar({ motivo: e.target.value })}
                onBlur={() => ver("motivo")}
              />
            )}
          </CampoDoFormulario>
        </div>

        {percebe && (
          aCancelar.length === 0 ? (
            <Nota>Não há reservas nessas horas. Quem mora na casa vê o fecho no sino e na folha de reservar.</Nota>
          ) : (
            <Nota tom="aviso">
              {aCancelar.length === 1
                ? "Cancela 1 reserva, e quem a marcou vê porquê no sino: "
                : `Cancela ${contagem(aCancelar.length, "reserva", "reservas")}, e quem as marcou vê porquê no sino: `}
              {aCancelar
                .map((r) => `${r.espaco.zona.nome}, ${diaEMes(r.reserva.inicio)} às ${hora(r.reserva.inicio)} (${r.quem.nome})`)
                .join("; ")}
              .
            </Nota>
          )
        )}

        {recusa && <Nota tom="alerta">{recusa}</Nota>}
      </div>
    </Folha>
  );
}
