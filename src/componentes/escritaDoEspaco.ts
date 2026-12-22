import { contagem } from "../lib/formato";
import { ANTECEDENCIA_POR_OMISSAO } from "../dados/seed";
import type { TipoDeEspaco, Zona } from "../dados/seed";
import { ABRE, FECHA, PASSO, aHora, limiteEmPalavras } from "../dados/zonas";
import { BLOCOS_DE_RESERVA, CONJUNTO_TIPICO_DE_ESPACOS, TIPOS_DE_ESPACO, textoDosBlocos } from "../gestao/casas";
import { iguais, problemaDaZona } from "../casas/operacoes";
import type { MudancaDaZona, PedidoDeZona } from "../casas/operacoes";
import { fraseDasInstrucoesQuePassam } from "../gestao/instrucoes";

/** A escrita de um espaço ou equipamento comum: o que está nos campos da folha
 *  do espaço (`FolhaDoEspaco`), como passa ao pedido que a loja lê, os erros de
 *  cada campo e as palavras da lista dos espaços (`ListaDeEspacos`).
 *
 *  À parte dos componentes, como a escrita das outras folhas da casa
 *  (`escritaDaCasa.ts`), para se provar num script, sem React e sem DOM: o que
 *  aqui se decide — o que fica por escrever, o que vai a `null`, que frase diz
 *  cada campo — é o que faz um espaço do seed guardado sem mexer continuar do
 *  seed, e isso não se vê a olhar para a folha. */

/* --- O que está nos campos ------------------------------------------------------ */

/** O espaço como está nos campos: o texto de cada um, por ler.
 *    `tem`     o que está marcado, da lista do tipo ou escrito à mão;
 *    `livres`  o que se escreveu à mão — marcado ou não, fica à vista enquanto
 *              a folha está aberta, para se voltar a marcar sem o reescrever;
 *    `passo`   vazio quando vale o de omissão;
 *    `fecha`   como o campo de hora o mostra: a meia-noite é "00:00", que o
 *              campo sabe escrever, e guarda-se "24:00", que é o que a loja
 *              entende por fechar ao fim do dia. */
export type EscritoDoEspaco = {
  tipoDeEspaco: TipoDeEspaco | null;
  nome: string;
  tipo: Zona["tipo"];
  descricao: string;
  localizacao: string;
  capacidade: string;
  tem: string[];
  livres: string[];
  reservavel: boolean;
  blocos: number[];
  passo: string;
  abre: string;
  fecha: string;
  comLimite: boolean;
  vezes: string;
  por: "dia" | "semana";
  antecedencia: string;
  nota: string;
};

/** O horário de omissão, como o campo de hora o escreve: "07:00" e "23:00". */
export const ABRE_POR_OMISSAO = aHora(ABRE);
export const FECHA_POR_OMISSAO = aHora(FECHA);

/** O que os campos mostram ao abrir a folha. Um espaço novo começa sem tipo,
 *  que é a primeira escolha e a que propõe o resto, e sem reserva: um espaço que
 *  se reserva pede blocos, e um "sim" por omissão obrigava a escolhê-los até
 *  para o corredor. O horário, o passo e a antecedência aparecem com o que
 *  valem, escritos ou não. */
export function escritoDoEspaco(zona: Zona | null): EscritoDoEspaco {
  if (!zona) {
    return {
      tipoDeEspaco: null, nome: "", tipo: "espaco", descricao: "", localizacao: "", capacidade: "", tem: [], livres: [],
      reservavel: false, blocos: [], passo: "", abre: ABRE_POR_OMISSAO, fecha: FECHA_POR_OMISSAO, comLimite: false,
      vezes: "1", por: "semana", antecedencia: String(ANTECEDENCIA_POR_OMISSAO), nota: "",
    };
  }
  const lista = listaDoTipo(zona.tipoDeEspaco);
  return {
    tipoDeEspaco: zona.tipoDeEspaco,
    nome: zona.nome,
    tipo: zona.tipo,
    descricao: zona.descricao ?? "",
    localizacao: zona.localizacao ?? "",
    capacidade: zona.capacidade !== undefined ? String(zona.capacidade) : "",
    tem: [...zona.tem],
    livres: zona.tem.filter((t) => !naLista(lista, t)),
    reservavel: zona.reservavel,
    blocos: [...zona.blocos],
    passo: zona.passo !== undefined ? String(zona.passo) : "",
    abre: zona.abre ?? ABRE_POR_OMISSAO,
    fecha: zona.fecha === "24:00" ? "00:00" : zona.fecha ?? FECHA_POR_OMISSAO,
    comLimite: Boolean(zona.limite),
    vezes: String(zona.limite?.vezes ?? 1),
    por: zona.limite?.por ?? "semana",
    antecedencia: String(zona.antecedenciaMaxima ?? ANTECEDENCIA_POR_OMISSAO),
    nota: zona.nota ?? "",
  };
}

/* --- Mudar o que está nos campos ------------------------------------------------- */

/** Outro tipo de espaço. Traz outra lista: o que estava marcado da antiga e a
 *  nova não tem passa a escrito à mão, marcado na mesma — continua a ser verdade
 *  que o espaço o tem, e fica à vista para se tirar —, e o que estava escrito à
 *  mão e a nova tem passa a ser dela. **Num espaço novo**, o nome acompanha o
 *  tipo enquanto for o que o tipo propôs ("Cozinha", "Sala"; o "Outro" não
 *  propõe nenhum); num que já existe, o nome nunca muda sozinho. */
export function comOTipo(e: EscritoDoEspaco, tipo: TipoDeEspaco, novo: boolean): EscritoDoEspaco {
  const antiga = listaDoTipo(e.tipoDeEspaco);
  const nova = listaDoTipo(tipo);
  const passam = e.tem.filter((t) => naLista(antiga, t) && !naLista(nova, t));
  const livres = [...e.livres.filter((t) => !naLista(nova, t)), ...passam.filter((t) => !naLista(e.livres, t))];
  const nomeAntigo = TIPOS_DE_ESPACO.find((t) => t.id === e.tipoDeEspaco)?.nome;
  const proposto = tipo === "outro" ? "" : TIPOS_DE_ESPACO.find((t) => t.id === tipo)?.nome ?? "";
  const nome = novo && (!e.nome.trim() || e.nome === nomeAntigo) ? proposto : e.nome;
  return { ...e, tipoDeEspaco: tipo, livres, nome };
}

/** Marca ou desmarca uma coisa do que o espaço tem. */
export const comOuSem = (e: EscritoDoEspaco, item: string): EscritoDoEspaco => ({
  ...e,
  tem: naLista(e.tem, item) ? e.tem.filter((t) => chave(t) !== chave(item)) : [...e.tem, item],
});

/** O que se escreveu à mão, a entrar marcado. Se a lista do tipo já o tem,
 *  marca-se o da lista, com as palavras dela; se já estava escrito, volta a
 *  marcar-se, sem o repetir. Vazio não muda nada. */
export function comOEscrito(e: EscritoDoEspaco, texto: string): EscritoDoEspaco {
  const item = comoNoRegulamento(texto);
  if (!item) return e;
  const daLista = listaDoTipo(e.tipoDeEspaco).find((t) => chave(t) === chave(item));
  const jaEscrito = e.livres.find((t) => chave(t) === chave(item));
  const marcado = daLista ?? jaEscrito ?? item;
  return {
    ...e,
    livres: daLista || jaEscrito ? e.livres : [...e.livres, item],
    tem: naLista(e.tem, marcado) ? e.tem : [...e.tem, marcado],
  };
}

/** Escolhe ou tira um bloco; ficam pela ordem da duração. */
export const comOuSemBloco = (e: EscritoDoEspaco, bloco: number): EscritoDoEspaco => ({
  ...e,
  blocos: e.blocos.includes(bloco) ? e.blocos.filter((b) => b !== bloco) : [...e.blocos, bloco].sort((a, b) => a - b),
});

/* --- Do que está nos campos ao que a loja lê ---------------------------------------- */

/* Um número escrito: vazio é nenhum, e o que não for número segue como NaN,
   para a loja dizer o que espera com as palavras dela. */
const numero = (s: string) => (s.trim() === "" ? undefined : Number(s.trim()));

/* Um valor que tem omissão fica por escrever enquanto for o da omissão e o
   espaço não o tinha escrito. */
function semOmissao<T>(valor: T | undefined, omissao: T, antes: T | undefined): T | undefined {
  if (valor === undefined) return undefined;
  return antes === undefined && valor === omissao ? undefined : valor;
}

/* Um campo opcional: vazio não vai. */
const opcional = <K extends string, V>(k: K, v: V | undefined): Partial<Record<K, V>> =>
  (v === undefined || v === "" ? {} : ({ [k]: v } as Record<K, V>));

/** O pedido que a loja lê (`criarZona`), a partir dos campos. O que está em
 *  branco não vai; num espaço que não se reserva, nada do que é das reservas
 *  vai.
 *
 *  **O que vale por omissão não se escreve**: o horário, o passo e a
 *  antecedência só vão quando diferem da omissão, ou quando o espaço já os
 *  tinha escritos (`antes`). Um espaço do seed aberto e guardado sem mexer não
 *  passa assim a "mudado neste browser" por ganhar um "07:00" que já valia, e
 *  um que tinha "07:00" escrito continua a tê-lo. Um campo de hora em branco é
 *  a omissão. */
export function pedidoDoEspaco(e: EscritoDoEspaco, antes: Zona | null): PedidoDeZona {
  const base: PedidoDeZona = {
    nome: e.nome,
    tipo: e.tipo,
    /* Sem tipo, vai sem tipo: é a loja que diz "Escolha o tipo de espaço". */
    tipoDeEspaco: e.tipoDeEspaco as TipoDeEspaco,
    reservavel: e.reservavel,
    tem: e.tem,
    ...opcional("descricao", e.descricao.trim()),
    ...opcional("localizacao", e.localizacao.trim()),
    ...opcional("capacidade", numero(e.capacidade)),
    ...opcional("nota", e.nota.trim()),
  };
  if (!e.reservavel) return base;
  const fecha = e.fecha === "00:00" ? "24:00" : e.fecha;
  return {
    ...base,
    blocos: e.blocos,
    ...opcional("passo", e.passo ? Number(e.passo) : undefined),
    ...opcional("abre", semOmissao(e.abre || undefined, ABRE_POR_OMISSAO, antes?.abre)),
    ...opcional("fecha", semOmissao(fecha || undefined, FECHA_POR_OMISSAO, antes?.fecha)),
    ...(e.comLimite ? { limite: { vezes: numero(e.vezes) ?? Number.NaN, por: e.por } } : {}),
    ...opcional("antecedenciaMaxima",
      semOmissao(numero(e.antecedencia), ANTECEDENCIA_POR_OMISSAO, antes?.antecedenciaMaxima)),
  };
}

/** O pedido como mudança (`editarZona`): o que não vem passa a `null`, que é o
 *  que apaga um campo opcional na loja — uma descrição apagada tem de sair do
 *  espaço, e não ficar a valer a de antes. O ícone não vai, para acompanhar o
 *  tipo de espaço como a loja o faz. */
export function mudancaDoEspaco(pedido: PedidoDeZona): MudancaDaZona {
  const mudanca: MudancaDaZona = { ...pedido };
  const opcionais = [
    "descricao", "localizacao", "capacidade", "nota", "passo", "abre", "fecha", "limite", "antecedenciaMaxima",
  ] as const;
  for (const k of opcionais) if (pedido[k] === undefined) mudanca[k] = null;
  return mudanca;
}

/* --- Os erros de cada campo ------------------------------------------------------- */

/** Os campos que podem estar mal. O horário é um só: o par abre e fecha. */
export type CampoDoEspaco =
  | "tipoDeEspaco" | "nome" | "capacidade" | "blocos" | "janela" | "passo" | "limite" | "antecedencia";

/* Um espaço que passa em tudo, para cada campo se ler sozinho por cima dele. */
const QUE_PASSA: PedidoDeZona = { nome: "Espaço", tipo: "espaco", tipoDeEspaco: "outro", reservavel: false };
const QUE_SE_RESERVA: PedidoDeZona = { ...QUE_PASSA, reservavel: true, blocos: [BLOCOS_DE_RESERVA[0]] };

/** O erro de cada campo, ou `null`, com as palavras da loja: cada um pergunta
 *  pelo seu pedaço (`problemaDaZona`), com o resto num espaço que passa. O
 *  horário pergunta com os blocos escolhidos, porque um bloco que não cabe no
 *  horário é do horário que se trata — os blocos escolhem-se de uma lista que já
 *  cabe num dia. Os campos das reservas só contam num espaço que se reserva.
 *    `daCasa`  os espaços da casa, com que o nome não pode coincidir;
 *    `zonaId`  ao mudar um espaço, o dele, que não coincide consigo mesmo. */
export function errosDoEspaco(
  pedido: PedidoDeZona, daCasa: readonly Zona[], zonaId?: string,
): Record<CampoDoEspaco, string | null> {
  const ler = (p: PedidoDeZona, outras: readonly Zona[] = []) => problemaDaZona(p, outras, zonaId);
  const reserva = pedido.reservavel;
  return {
    tipoDeEspaco: ler({ ...QUE_PASSA, tipoDeEspaco: pedido.tipoDeEspaco }),
    nome: ler({ ...QUE_PASSA, nome: pedido.nome }, daCasa),
    capacidade: ler({ ...QUE_PASSA, capacidade: pedido.capacidade }),
    blocos: reserva ? ler({ ...QUE_SE_RESERVA, blocos: pedido.blocos }) : null,
    janela: reserva
      ? ler({
        ...QUE_SE_RESERVA,
        blocos: pedido.blocos?.length ? pedido.blocos : QUE_SE_RESERVA.blocos,
        abre: pedido.abre,
        fecha: pedido.fecha,
      })
      : null,
    passo: reserva ? ler({ ...QUE_SE_RESERVA, passo: pedido.passo }) : null,
    limite: reserva ? ler({ ...QUE_SE_RESERVA, limite: pedido.limite }) : null,
    antecedencia: reserva ? ler({ ...QUE_SE_RESERVA, antecedenciaMaxima: pedido.antecedenciaMaxima }) : null,
  };
}

/* --- Palavras ---------------------------------------------------------------------- */

const chave = (s: string) => s.trim().toLocaleLowerCase("pt-PT");

/** Se uma lista tem uma coisa, sem olhar a maiúsculas nem a espaços. */
export const naLista = (lista: readonly string[], item: string) => lista.some((t) => chave(t) === chave(item));

/** O que um tipo de espaço pode ter, pela ordem dele; nada sem tipo. */
export const listaDoTipo = (tipo: TipoDeEspaco | null) => TIPOS_DE_ESPACO.find((t) => t.id === tipo)?.tem ?? [];

/** "Placa", a partir de "placa": numa lista de caixas, cada uma começa por
 *  maiúscula; no regulamento, a meio da frase, fica como está. */
export const comMaiuscula = (s: string) => (s ? s[0].toLocaleUpperCase("pt-PT") + s.slice(1) : s);

/** O que se escreve à mão, como o regulamento o escreve a meio da frase ("Tem:
 *  mesa, cadeiras e toldo"): sem os espaços a mais e com a primeira letra
 *  pequena — a menos que a palavra seja toda em maiúsculas, como "TV". */
export function comoNoRegulamento(texto: string): string {
  const t = texto.trim().replace(/\s+/g, " ");
  return /^\p{Lu}\p{Ll}/u.test(t) ? t[0].toLocaleLowerCase("pt-PT") + t.slice(1) : t;
}

/** O passo que vale quando o espaço não diz outro: meia hora, ou o bloco mais
 *  curto quando é menor (`regimeDaZona`). */
export const passoPorOmissao = (blocos: readonly number[]) => Math.min(PASSO, ...(blocos.length ? blocos : [PASSO]));

/* Os passos que se oferecem: os que dividem os blocos da lista. */
const PASSOS = [5, 10, 15, 20, 30, 45, 60, 90, 120];

/** Os passos da lista por onde se escolhe, e o que o espaço já tiver, se for
 *  outro: um passo escrito noutro sítio não desaparece por não estar na lista. */
export function opcoesDoPasso(atual: string): number[] {
  const n = Number(atual);
  return atual && !PASSOS.includes(n) ? [...PASSOS, n].sort((a, b) => a - b) : PASSOS;
}

const nomeDoTipo = (tipo: Zona["tipo"]) => (tipo === "espaco" ? "Espaço" : "Equipamento");

/** "a, b e c". */
export const enumerar = (itens: readonly string[]) =>
  (itens.length < 2 ? itens.join("") : `${itens.slice(0, -1).join(", ")} e ${itens[itens.length - 1]}`);

/** A segunda linha de um espaço na lista: "Espaço · 60, 90 ou 120 min",
 *  "Equipamento · 120 min, uma utilização por semana por quarto", "Espaço ·
 *  Usa-se sem reserva". */
export function legendaDoEspaco(z: Pick<Zona, "tipo" | "reservavel" | "blocos" | "limite">): string {
  if (!z.reservavel) return `${nomeDoTipo(z.tipo)} · Usa-se sem reserva`;
  return `${nomeDoTipo(z.tipo)} · ${textoDosBlocos(z.blocos)}${z.limite ? `, ${limiteEmPalavras(z.limite)}` : ""}`;
}

/** O que o conjunto típico traz, para se saber antes de carregar: "cozinha (60,
 *  90 ou 120 min), casa de banho (20 min), máquina de lavar roupa (120 min, uma
 *  utilização por semana por quarto) e estendal (48 horas)". Lido dos dados, e
 *  não escrito aqui: muda com eles. */
export const TEXTO_DO_CONJUNTO_TIPICO = enumerar(CONJUNTO_TIPICO_DE_ESPACOS.map((e) => {
  const nome = e.nome[0].toLocaleLowerCase("pt-PT") + e.nome.slice(1);
  const como = e.reservavel
    ? `${textoDosBlocos(e.blocos)}${e.limite ? `, ${limiteEmPalavras(e.limite)}` : ""}`
    : "sem reserva";
  return `${nome} (${como})`;
}));

/** O que a ficha diz depois de guardar: acrescentado, guardado, ou que ficou
 *  como estava — a loja devolve sempre um espaço, e só a comparação sabe. */
export function fraseDoEspacoGuardado(antes: Zona | null, depois: Zona): string {
  if (!antes) return `${nomeDoTipo(depois.tipo)} acrescentado: ${depois.nome}.`;
  if (iguais(antes, depois)) return `${depois.nome} ficou como estava.`;
  return `${nomeDoTipo(depois.tipo)} guardado: ${depois.nome}.`;
}

/** O que a confirmação de apagar diz: o que se perde, contado no momento de
 *  perguntar. */
export function fraseDeApagar(z: Pick<Zona, "reservavel" | "tipo">, reservasPorAcabar: number, instrucoes = 0): string {
  const n = reservasPorAcabar;
  /* As instruções do espaço não se perdem: a base passa-as para a casa em geral
     (caderno da vida da casa, decisão 18). */
  const dasInstrucoes = fraseDasInstrucoesQuePassam(instrucoes, z.tipo === "espaco" ? "deste espaço" : "deste equipamento");
  const fim = dasInstrucoes ? ` ${dasInstrucoes}` : "";
  if (n > 0) {
    return `Tem ${contagem(n, "reserva", "reservas")} por acabar, que ${n === 1 ? "deixa" : "deixam"} de aparecer a `
      + `quem ${n === 1 ? "a" : "as"} marcou. Sai das Reservas e do regulamento da casa, e não tem volta.${fim}`;
  }
  return (z.reservavel
    ? "Não tem reservas por acabar. Sai das Reservas e do regulamento da casa, e não tem volta."
    : "Sai do regulamento da casa, e não tem volta.") + fim;
}

/** O que a ficha diz depois de apagar. */
export function fraseDoEspacoApagado(z: Pick<Zona, "tipo" | "nome">, reservasPorAcabar: number, instrucoes = 0): string {
  const n = reservasPorAcabar;
  const dasInstrucoes = fraseDasInstrucoesQuePassam(instrucoes, "que tinha", true);
  return `${nomeDoTipo(z.tipo)} apagado: ${z.nome}.`
    + (n === 0 ? "" : n === 1
      ? " A reserva que tinha por acabar deixou de aparecer."
      : ` As ${n} reservas que tinha por acabar deixaram de aparecer.`)
    + (dasInstrucoes ? ` ${dasInstrucoes}` : "");
}

/** O que a ficha diz depois de começar pelo conjunto típico. */
export const fraseDoConjuntoTipico = (zonas: readonly Pick<Zona, "nome">[]) =>
  `Acrescentado o conjunto típico: ${enumerar(zonas.map((z) => z.nome))}. Abra cada um para o ajustar ao que a casa `
  + "tem.";
