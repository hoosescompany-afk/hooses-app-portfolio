import { useEffect, useMemo, useState } from "react";
import type {
  Casa, CasaDoRegulamento, DadosDaOrganizacao, EntidadeGestora, FonteDoRegulamento, Zona,
} from "../dados/seed";
import { enderecoDoRegulamento, regulamentoPelaChave } from "../dados/seed";
import { casaDaLinha, zonaDaLinha } from "../casas/naBase";
import type { Database } from "../lib/tiposDaBase";
import { supabase } from "../lib/supabase";
import { organizacaoDoRecheioGuardado } from "../organizacao/loja";
import { entidadeDaGestora, gestoraDaLinha } from "../organizacao/gestora";
import { modelosEmUsoHoje } from "../modelos/guardados";
import type { VersaoGuardada } from "../modelos/guardados";
import { eLugar } from "../modelos/lugares";
import type { FonteComModelos } from "./regulamento";
import type { VistaDaGestao } from "../gestao/dados";
import { ligacaoParaCa } from "../lib/partilhar";
import type { Falta } from "./documento";
import { carregarFaltasDoRegulamento, nomeDoFicheiroDoRegulamento } from "./pdf";

/** O regulamento de uma casa como os ecrãs o pedem: o que o motor lê, de que
 *  casa é, o endereço e a ligação que se partilha, e o nome do ficheiro.
 *
 *  É o par do `vistaDoConvite.ts` para o regulamento, e chega-se a ele por dois
 *  caminhos, que dão o mesmo:
 *    **pela gestão** (`vistaDoRegulamentoDaCasa`), a partir da vista dela, que
 *    só deixa ver as casas que o utilizador gere — a ficha da casa, onde o
 *    regulamento é o primeiro dos documentos;
 *    **sem sessão, pela chave** (`useRegulamentoPelaChave`), para a página
 *    pública `/regulamento/:chave`, que abre a quem tiver a ligação: a casa e
 *    os espaços vêm da base, pela função pública `regulamento_da_casa`, desde a
 *    fase 1 da passagem ao servidor (12 de outubro de 2026), com o recheio-tipo
 *    e o tarifário da organização da casa desde a fase 5, e por isso abre igual
 *    em qualquer aparelho. Uma chave que não é de casa nenhuma não diz que
 *    casas há.
 *  O residente tem o seu já montado (`r.regulamento`), e passa-o a
 *  `vistaDoRegulamento`. Os três caminhos lêem o recheio e o tarifário da base,
 *  e por isso o regulamento de uma casa é o mesmo em todos.
 *
 *  **Leve**, como o `dadosDoDocumento.ts`: nenhum modelo vem com isto. O PDF
 *  gera-se por `pdfDoRegulamento(vista.fonte)` e as faltas carregam-se à parte
 *  (`useFaltasDoRegulamento`), as duas coisas por `import()`. */
export type VistaDoRegulamento = {
  /** O que o motor do regulamento lê: para `pdfDoRegulamento` e para o anexo
   *  do contrato (`ContratoParaPdf.regulamento`). */
  fonte: FonteComModelos;
  /** De que casa é, para a página o dizer antes de o PDF chegar e onde o
   *  browser não o mostra. Nada que não seja de quem só o vem ler. */
  casa: Pick<CasaDoRegulamento, "nome" | "morada" | "localidade" | "regime">;
  /** O caminho dentro da app, `/regulamento/<chave>`, para uma ligação da app. */
  endereco: string;
  /** A ligação inteira, com a origem: a que se copia e se partilha, como a do
   *  convite. Um caminho relativo não se cola numa conversa. */
  ligacao: string;
  /** "Regulamento interno - Barreiro T4": o nome do ficheiro e o título do
   *  PDF (`nomeDoFicheiroDoRegulamento`). */
  nomeDoFicheiro: string;
};

/** A vista de um regulamento já montado (`FonteDoRegulamento`). */
export function vistaDoRegulamento(fonte: FonteComModelos): VistaDoRegulamento {
  const { nome, morada, localidade, regime, chaveDoRegulamento } = fonte.casa;
  const endereco = enderecoDoRegulamento(chaveDoRegulamento);
  return {
    fonte,
    casa: { nome, morada, localidade, regime },
    endereco,
    ligacao: ligacaoParaCa(endereco),
    nomeDoFicheiro: nomeDoFicheiroDoRegulamento(fonte.casa),
  };
}

/** O regulamento de uma casa que a gestão gere, ou `null` quando não é dela. */
export function vistaDoRegulamentoDaCasa(
  gestao: Pick<VistaDaGestao, "regulamentoDaCasa">,
  casaId: string,
): VistaDoRegulamento | null {
  const fonte = gestao.regulamentoDaCasa(casaId);
  return fonte ? vistaDoRegulamento(fonte) : null;
}

/** O regulamento da casa de uma chave, para a página pública; ou `null` quando
 *  a chave não é de casa nenhuma, e a página diz só que a ligação não é
 *  válida. A casa, as zonas, o modelo e o recheio são os que se lhe dão — na
 *  página, os da base (`casaDaChave`): o modelo próprio em uso na organização da
 *  casa, ou `null`, o da Hooses; e o recheio-tipo e o tarifário dela, no lugar
 *  dos da `gestao` do seed, que a fonte (`regulamentoPelaChave`) traz. */
export function vistaDoRegulamentoPelaChave(
  chave: string | undefined,
  fonte: {
    casas: readonly Casa[]; zonas: readonly Zona[]; modelo?: VersaoGuardada | null; entidadeGestora?: EntidadeGestora;
  },
  organizacao: DadosDaOrganizacao = organizacaoDoRecheioGuardado(null),
): VistaDoRegulamento | null {
  const regulamento = chave ? regulamentoPelaChave(chave, fonte) : null;
  if (!regulamento) return null;
  /* A gestora e o nome comercial da organização da casa, que a fonte trazia da
     `gestao` do seed. */
  const comAGestora = fonte.entidadeGestora ? { ...regulamento, entidadeGestora: fonte.entidadeGestora } : regulamento;
  return vistaDoRegulamento({
    ...comAOrganizacao(comAGestora, organizacao),
    ...(fonte.modelo !== undefined ? { modeloDaLigacao: fonte.modelo } : {}),
  });
}

/** Um regulamento com o recheio-tipo e o tarifário de outra organização — a
 *  marca fica a da fonte. É o que a página pública faz com o do seed, e o que
 *  serve quem quiser escrever o anexo de um contrato com os valores de outro
 *  dia (por exemplo, os que um rascunho fixasse ao ser gerado). */
export function comAOrganizacao(
  fonte: FonteDoRegulamento,
  organizacao: Pick<DadosDaOrganizacao, "recheio" | "tarifario"> & { marca?: string },
): FonteDoRegulamento {
  return {
    ...fonte,
    organizacao: {
      marca: organizacao.marca ?? fonte.organizacao.marca, recheio: organizacao.recheio, tarifario: organizacao.tarifario,
    },
  };
}

type LinhaDaCasa = Database["public"]["Tables"]["casas"]["Row"];
type CasaPublica = Pick<
  LinhaDaCasa,
  "id" | "nome" | "morada" | "codigo_postal" | "localidade" | "concelho" | "distrito" | "tipologia" | "regime"
  | "chave_do_regulamento" | "regras"
>;

/** O modelo próprio do regulamento que a função pública manda com a casa. */
type ModeloPublico = {
  lugar: string; versao: number; ficheiro: string; formato: string; carregado_em: string; caracteres: number;
  texto: string;
};

function modeloDaLinha(m: ModeloPublico | null | undefined): VersaoGuardada | null {
  if (!m || !eLugar(m.lugar) || (m.formato !== "md" && m.formato !== "docx")) return null;
  return {
    lugar: m.lugar, versao: m.versao, ficheiro: m.ficheiro, formato: m.formato, carregadoEm: m.carregado_em,
    caracteres: m.caracteres, texto: m.texto,
  };
}

/** A casa e os espaços de uma chave, lidos da base pela função pública
 *  `regulamento_da_casa`, que abre sem conta e só devolve o que o regulamento
 *  escreve, com o modelo próprio do regulamento em uso na organização, quando
 *  o há, e o recheio-tipo e o tarifário dela. `null` quando a chave não é de
 *  casa nenhuma. O resto da casa — a conta da renda, os proprietários, os dados
 *  legais, os consumos — não vem, e fica vazio. */
export async function casaDaChave(chave: string): Promise<CasaDaChave | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("regulamento_da_casa", { chave });
  if (error) throw new Error("Não foi possível abrir o regulamento agora.");
  if (!data) return null;
  const { casa, zonas, modelo, recheio, gestora } = data as unknown as {
    casa: CasaPublica;
    zonas: Omit<Database["public"]["Tables"]["zonas"]["Row"], "organizacao_id">[];
    modelo?: ModeloPublico | null;
    recheio?: { recheio?: unknown; tarifario?: unknown } | null;
    gestora?: Record<string, unknown> | null;
  };
  const daGestora = gestoraDaLinha(gestora ?? null);
  const linha: LinhaDaCasa = {
    ...casa,
    conta_iban: "", conta_titular: "", identificacao_predial: null, certificado_energetico: null,
    licenca_de_utilizacao: null, ordem: 0, organizacao_id: "", criada_em: "", consumos: [], acerto_desde: null,
  };
  return {
    casas: [casaDaLinha(linha, [])], zonas: zonas.map(zonaDaLinha), modelo: modeloDaLinha(modelo),
    organizacao: organizacaoDoRecheioGuardado(recheio, daGestora.marca),
    entidadeGestora: entidadeDaGestora(daGestora),
  };
}

type CasaDaChave = {
  casas: Casa[]; zonas: Zona[]; modelo: VersaoGuardada | null; organizacao: DadosDaOrganizacao;
  entidadeGestora: EntidadeGestora;
};

type CasaLida = { chave: string; casa: CasaDaChave | null | "erro" };

/** O regulamento de uma chave, para a página: `undefined` enquanto a casa vem
 *  da base, `"erro"` quando não veio (sem rede, por exemplo), e depois a vista,
 *  ou `null` quando a chave não é de casa nenhuma. */
export function useRegulamentoPelaChave(chave: string | undefined): VistaDoRegulamento | null | undefined | "erro" {
  const [lida, setLida] = useState<CasaLida | null>(null);
  useEffect(() => {
    if (!chave) return;
    let presa = true;
    casaDaChave(chave).then(
      (casa) => { if (presa) setLida({ chave, casa }); },
      () => { if (presa) setLida({ chave, casa: "erro" }); },
    );
    return () => { presa = false; };
  }, [chave]);
  return useMemo(() => {
    if (!chave) return null;
    if (!lida || lida.chave !== chave) return undefined;
    if (lida.casa === "erro") return "erro";
    return lida.casa ? vistaDoRegulamentoPelaChave(chave, lida.casa, lida.casa.organizacao) : null;
  }, [chave, lida]);
}

/** O que falta ao regulamento de uma casa, para a lista do que falta
 *  (`FaltasDoDocumento`): `null` enquanto os modelos do regulamento carregam
 *  (por `import()`, como o PDF), e depois as faltas — vazias, nada falta. Se
 *  não carregarem, fica `null`, e a lista não aparece: o PDF, que se pede pela
 *  mesma via, diz então que não foi possível gerá-lo.
 *
 *  **Conta-se pelo conteúdo, e não pelo objeto**: a vista da gestão monta o
 *  regulamento de novo a cada chamada (`regulamentoDaCasa`), e um efeito preso
 *  ao objeto voltava a ler os modelos a cada desenho. O conteúdo leva também
 *  os modelos próprios em uso, que escrevem o regulamento: um modelo trocado
 *  nas Definições volta a contar as faltas na vez seguinte em que a página se
 *  desenha (a ficha da casa subscreve-os). */
export function useFaltasDoRegulamento(fonte: FonteDoRegulamento | null | undefined): readonly Falta[] | null {
  const chave = fonte ? JSON.stringify({ fonte, emUso: modelosEmUsoHoje() }) : null;
  const [lidas, setLidas] = useState<{ chave: string; faltas: Falta[] } | null>(null);
  useEffect(() => {
    if (!chave) return;
    let presa = true;
    carregarFaltasDoRegulamento((JSON.parse(chave) as { fonte: FonteDoRegulamento }).fonte).then(
      (faltas) => { if (presa) setLidas({ chave, faltas }); },
      () => { /* Fica `null`: ver acima. */ },
    );
    return () => { presa = false; };
  }, [chave]);
  return lidas && lidas.chave === chave ? lidas.faltas : null;
}
