import { useMemo } from "react";
import { ALFABETO_DAS_LIGACOES } from "../dados/seed";
import type { Reserva, Zona } from "../dados/seed";
import { isoLocal } from "../lib/formato";
import { json } from "../lib/linhas";
import { criarLojaDaBase, lerTodas } from "../lib/lojaDaBase";
import { erroDaBase, ligacao } from "../lib/supabase";
import type { Database } from "../lib/tiposDaBase";
import {
  fechosDosEspacos, lerFechoEscrito, problemasDoFecho, reservasQueCancela,
} from "./fechos";
import type { FechoDeEspaco, FechoEscrito, ReservaCancelada } from "./fechos";

/** Onde vivem as reservas dos espaços comuns e os fechos da gestão.
 *
 *  **Na base de dados**, desde a fase 4 da passagem ao servidor (migração
 *  `20261012221501_reservas.sql`), nas tabelas `reservas` e `fechos`, da
 *  organização em que se está, em memória (`lib/lojaDaBase.ts`): a gestão lê as
 *  da organização, e o residente as das casas onde tem contrato. **Marcar e
 *  desmarcar** passam por funções da base (`marcar_reserva`, `desmarcar_reserva`,
 *  em `residente/marcadas.ts`), que repetem as regras de `dados/zonas.ts` com as
 *  mesmas palavras; e a base recusa duas reservas sobrepostas no mesmo espaço.
 *  **Fechar** (`fechar_espacos`) grava o fecho e cancela as reservas que ainda não
 *  acabaram nesse período numa operação só, para nenhuma entrar entre as duas; e
 *  reabrir (`reabrir_fecho`) apaga o que ainda não começou e acaba agora o que já
 *  começou. Uma reserva cancelada fica, com o cancelamento, para o residente ser
 *  avisado no sino; deixa de ocupar a hora e de contar para o limite do quarto.
 *
 *  As horas guardam-se com o fuso, a partir da hora de Lisboa que a app escreve
 *  ("AAAA-MM-DDTHH:MM"), e voltam a ela ao ler. Lêem-se as reservas das últimas
 *  dez semanas para a frente: a Utilização conta oito. */

type LinhaDaReserva = Database["public"]["Tables"]["reservas"]["Row"];
type LinhaDoFecho = Database["public"]["Tables"]["fechos"]["Row"];

export type DadosDasReservas = {
  /** As que contam: as que nenhum fecho cancelou. */
  reservas: Reserva[];
  fechos: FechoDeEspaco[];
  canceladas: ReservaCancelada[];
};

const VAZIO: DadosDasReservas = { reservas: [], fechos: [], canceladas: [] };

/* A hora de Lisboa de um instante da base, como a app a escreve. */
const local = (instante: string) => isoLocal(new Date(instante)).slice(0, 16);

const DEZ_SEMANAS = 70 * 24 * 60 * 60 * 1000;

function reservaDaLinha(l: LinhaDaReserva): Reserva {
  return { id: l.id, zonaId: l.zona_id, inquilinoId: l.inquilino_id, inicio: local(l.inicio), minutos: l.minutos };
}

function fechoDaLinha(l: LinhaDoFecho): FechoDeEspaco {
  return {
    id: l.id, casaId: l.casa_id, zonaIds: l.zona_ids, inicio: local(l.inicio), fim: local(l.fim), motivo: l.motivo,
    autor: l.autor, criadoEm: l.criado_em,
  };
}

function canceladaDaLinha(l: LinhaDaReserva): ReservaCancelada | null {
  const c = l.cancelamento as Partial<Omit<ReservaCancelada, "reserva">> | null;
  if (!c) return null;
  return {
    reserva: reservaDaLinha(l),
    fechoId: String(c.fechoId ?? ""),
    /* Quando foi o fim de um contrato que a cancelou (`terminar_contrato`), e
       não um fecho. */
    ...(c.contratoId ? { contratoId: String(c.contratoId) } : {}),
    motivo: String(c.motivo ?? ""),
    de: String(c.de ?? ""),
    ate: String(c.ate ?? ""),
    autor: String(c.autor ?? "A gestão"),
    canceladaEm: String(c.canceladaEm ?? ""),
  };
}

const loja = criarLojaDaBase<DadosDasReservas>({
  nome: "reservas",
  vazio: VAZIO,
  tabelas: [{ tabela: "reservas" }, { tabela: "fechos" }],
  carregar: async (organizacao) => {
    const base = ligacao();
    const desde = new Date(Date.now() - DEZ_SEMANAS).toISOString();
    const [reservas, fechos] = await Promise.all([
      lerTodas((de, ate) => base.from("reservas").select("*").eq("organizacao_id", organizacao).gte("fim", desde)
        .order("inicio").order("id").range(de, ate)),
      lerTodas((de, ate) => base.from("fechos").select("*").eq("organizacao_id", organizacao)
        .order("inicio").order("id").range(de, ate)),
    ]);
    return {
      reservas: reservas.filter((l) => !l.cancelamento).map(reservaDaLinha),
      fechos: fechos.map(fechoDaLinha),
      canceladas: reservas.flatMap((l) => {
        const c = canceladaDaLinha(l);
        return c ? [c] : [];
      }),
    };
  },
});

/** As reservas que contam, os fechos e as canceladas, agora. */
export const lerReservas = () => loja.ler();
export const recarregarReservas = () => loja.recarregar();

/** As reservas que contam, num componente: as que nenhum fecho cancelou. */
export const useReservas = () => loja.use().reservas;

/** Os fechos e as reservas que eles cancelaram, num componente. */
export function useFechos() {
  const { fechos, canceladas } = loja.use();
  return useMemo(() => ({ fechos, canceladas }), [fechos, canceladas]);
}

/** O mesmo, fora de um componente. */
export const lerFechos = () => {
  const { fechos, canceladas } = loja.ler();
  return { fechos, canceladas };
};

/** Os fechos que fecham pelo menos um destes espaços: os de uma casa, para o
 *  residente. */
export function useFechosDosEspacos(zonas: readonly Pick<Zona, "id">[]) {
  const { fechos } = loja.use();
  return useMemo(() => fechosDosEspacos(fechos, zonas.map((z) => z.id)), [fechos, zonas]);
}

/* --- Os ids ---------------------------------------------------------------------- */

function aoAcaso(tamanho: number): string {
  const bytes = new Uint8Array(tamanho);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => ALFABETO_DAS_LIGACOES[b % ALFABETO_DAS_LIGACOES.length]).join("");
}

/** `f-`, `r-`… e oito símbolos ao acaso, como os ids das casas. */
export const novoId = (prefixo: string) => `${prefixo}${aoAcaso(8)}`;

/* --- As ações -------------------------------------------------------------------- */

export type Recusa = { ok: false; razao: string };

/** Fecha os espaços que se escreveram, e cancela o que lá estava marcado.
 *
 *  `zonas` são os espaços que se reservam (de todas as casas ou só da do
 *  fecho); `reservas`, as que a gestão vê nesses espaços agora; `autor`, o nome
 *  de quem está na sessão. Recusa com as palavras do primeiro campo que não
 *  serve, as mesmas da folha (`problemasDoFecho`), e a base confere outra vez —
 *  outro aparelho pode ter fechado entretanto. Devolve o fecho e as reservas que
 *  cancelou, contadas como a base as conta. Nunca rejeita. */
export async function fecharEspacos(
  escrito: FechoEscrito,
  zonas: readonly Zona[],
  reservas: readonly Reserva[],
  autor: string,
  agora = new Date(),
): Promise<{ ok: true; fecho: FechoDeEspaco; canceladas: ReservaCancelada[] } | Recusa> {
  const atual = loja.ler();
  const problemas = problemasDoFecho(escrito, zonas, atual.fechos, agora);
  const razao = problemas.espacos ?? problemas.inicio ?? problemas.fim ?? problemas.motivo;
  if (razao) return { ok: false, razao };

  const lido = lerFechoEscrito(escrito);
  const fecho: FechoDeEspaco = {
    ...lido,
    id: novoId("f-"),
    /* Pela ordem da casa, e não pela ordem em que se marcaram as caixas. */
    zonaIds: zonas.filter((z) => lido.zonaIds.includes(z.id)).map((z) => z.id),
    autor,
    criadoEm: isoLocal(agora),
  };
  try {
    const { error } = await ligacao().rpc("fechar_espacos", {
      fecho: json({
        id: fecho.id, casa_id: fecho.casaId, zona_ids: fecho.zonaIds, inicio: fecho.inicio, fim: fecho.fim,
        motivo: fecho.motivo, autor: fecho.autor, criado_em: fecho.criadoEm,
      }) as never,
    });
    if (error) return { ok: false, razao: erroDaBase(error) };
  } catch (causa) {
    return { ok: false, razao: erroDaBase(causa) };
  }
  /* As que se cancelaram: as das que a gestão via que a base também tinha. */
  const canceladas = reservasQueCancela(fecho, reservas, agora).map((reserva): ReservaCancelada => ({
    reserva,
    fechoId: fecho.id,
    motivo: fecho.motivo,
    de: fecho.inicio,
    ate: fecho.fim,
    autor: fecho.autor,
    canceladaEm: fecho.criadoEm,
  }));
  await loja.recarregar();
  const naBase = new Set(loja.ler().canceladas.filter((c) => c.fechoId === fecho.id).map((c) => c.reserva.id));
  return { ok: true, fecho, canceladas: canceladas.filter((c) => naBase.has(c.reserva.id)) };
}

/** Reabre um fecho. Um que ainda não começou apaga-se; um que já começou acaba
 *  agora, e o que passou fica no calendário. As reservas que cancelou não voltam
 *  (ver `ReservaCancelada`). Nunca rejeita. */
export async function reabrir(id: string): Promise<{ ok: true; apagado: boolean } | Recusa> {
  try {
    const { data, error } = await ligacao().rpc("reabrir_fecho", { qual: id });
    if (error) return { ok: false, razao: erroDaBase(error) };
    await loja.recarregar();
    return { ok: true, apagado: data === true };
  } catch (causa) {
    return { ok: false, razao: erroDaBase(causa) };
  }
}

/** Grava uma reserva pela função da base, que a confere. Para `residente/marcadas.ts`. */
export async function gravarReserva(reserva: Reserva): Promise<{ ok: true } | Recusa> {
  try {
    const { error } = await ligacao().rpc("marcar_reserva", {
      reserva: json({
        id: reserva.id, zona_id: reserva.zonaId, inquilino_id: reserva.inquilinoId, inicio: reserva.inicio,
        minutos: reserva.minutos,
      }) as never,
    });
    if (error) return { ok: false, razao: erroDaBase(error) };
  } catch (causa) {
    return { ok: false, razao: erroDaBase(causa) };
  }
  loja.mudar((d) => ({ ...d, reservas: [...d.reservas.filter((x) => x.id !== reserva.id), reserva] }));
  return { ok: true };
}

/** Apaga uma reserva pela função da base, que confere quem é. */
export async function apagarReserva(id: string): Promise<{ ok: true } | Recusa> {
  try {
    const { error } = await ligacao().rpc("desmarcar_reserva", { qual: id });
    if (error) return { ok: false, razao: erroDaBase(error) };
  } catch (causa) {
    return { ok: false, razao: erroDaBase(causa) };
  }
  loja.mudar((d) => ({ ...d, reservas: d.reservas.filter((x) => x.id !== id) }));
  return { ok: true };
}
