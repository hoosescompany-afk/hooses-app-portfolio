import type { Contagem, PessoasDoDia, VisitaDoDia } from "./contagem";
import { useEffect, useSyncExternalStore } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { erroDaBase, ligacao } from "../lib/supabase";
import { lerTodas } from "../lib/lojaDaBase";
import type { Area, Canal, Estado, Movimento, Natureza, Origem, OutroContacto, Pessoa, PessoaEscrita } from "./modelo";
import { juntas } from "./repetidos";
import type { Par } from "./repetidos";

/* As pessoas do Hoob, lidas da base. Não passam pelas lojas da organização (`criarLojaDaBase`): são da Hooses, e só o
   super admin as lê, pelas regras de acesso das tabelas. No servidor de desenvolvimento, `/hoob/exemplo` usa pessoas
   inventadas em memória, sem sessão (`exemplo.ts`), para se ver e experimentar o ecrã. */

type Estado_ = { pessoas: Pessoa[]; movimentos: Movimento[]; pares: Par[]; pronta: boolean; erro: string | null };
let valor: Estado_ = { pessoas: [], movimentos: [], pares: [], pronta: false, erro: null };
let exemplo = false;
const ouvintes = new Set<() => void>();
const definir = (proximo: Partial<Estado_>) => { valor = { ...valor, ...proximo }; for (const f of ouvintes) f(); };

/** As tabelas do Hoob, com os nomes das colunas como a base os tem. */
const base = () => ligacao() as unknown as SupabaseClient;
export type Resultado = { ok: true; id?: string } | { ok: false; razao: string };
const recusa = (erro: unknown): Resultado => ({ ok: false, razao: (erro as { code?: string })?.code === "23505"
  ? "Este contacto já está na lista, com este email ou nesta área." : erroDaBase(erro) });

/* eslint-disable @typescript-eslint/no-explicit-any */
const daPessoa = (l: any) => ({
  id: l.id, nome: l.nome, email: l.email, telefone: l.telefone, nota: l.nota,
  avisosEm: l.avisos_em, avisosComo: l.avisos_como, naoContactarEm: l.nao_contactar_em, ultimoContactoEm: l.ultimo_contacto_em,
  conservarAte: l.conservar_ate,
});
const doInteresse = (l: any) => ({
  interesse: l.id, area: l.area, casa: l.casa, origem: l.origem, criadoEm: l.criado_em,
  estado: l.estado, estadoEm: l.estado_em, visitaEm: l.visita_em, respostas: l.respostas ?? {},
});
const doMovimento = (l: any): Movimento => ({
  id: l.id, pessoaId: l.pessoa_id, quando: l.quando, tipo: l.tipo, canal: l.canal, area: l.area, texto: l.texto, dados: l.dados ?? {},
});

/** Quantas vezes se abriu cada página do site em cada língua: só somas, sem nada de quem as abriu. */
export type Visita = { pagina: string; lingua: string; entradas: number };
export async function visitasPorLingua(dias: number, emExemplo: boolean): Promise<Visita[]> {
  if (emExemplo) return [["/arrendamento", [184, 61, 38, 9, 4]], ["/venda", [72, 40, 6, 21, 12]], ["/consultoria", [33, 3, 1, 0, 0]], ["/", [58, 7, 4, 2, 1]]]
    .flatMap(([pagina, v]) => ["pt", "en", "es", "fr", "de"].map((lingua, i) => ({ pagina: pagina as string, lingua, entradas: (v as number[])[i] })));
  const desde = new Date(Date.now() - dias * 86_400_000).toISOString().slice(0, 10);
  return lerTodas<any>((de, ate) => base().from("visitas_das_paginas").select("pagina, lingua, entradas").gte("dia", desde).order("dia").order("pagina").order("lingua").range(de, ate));
}

/** As visitas e as pessoas de cada dia, desde um dia. No exemplo (com o dia de hoje), números inventados mas sempre os mesmos. */
export async function lerContagem(desde: string, hojeDoExemplo: string | null): Promise<Contagem> {
  if (!hojeDoExemplo) {
    const [visitas, pessoas] = await Promise.all([
      lerTodas<any>((de, ate) => base().from("visitas_das_paginas").select("dia, pagina, lingua, pais, vistas, entradas").gte("dia", desde).order("dia").order("pagina").order("lingua").order("pais").range(de, ate)),
      lerTodas<any>((de, ate) => base().rpc("visitantes_do_site", { p_desde: desde }).range(de, ate)),
    ]);
    return { visitas, pessoas };
  }
  /* Pessoas inventadas, cada uma com o seu país, a sua língua e as páginas por onde passou; as visitas saem delas. */
  const paises: [string, string, number][] = [["PT", "pt", 0.5], ["BR", "pt", 0.13], ["DE", "de", 0.09], ["FR", "fr", 0.06], ["ES", "es", 0.06], ["GB", "en", 0.06], ["IN", "en", 0.05], ["US", "en", 0.03], ["CH", "de", 0.02]];
  const caminhos: [string[], number][] = [[["/arrendamento"], 0.45], [["/venda", "/venda/contas"], 0.14], [["/venda"], 0.14], [["/"], 0.12], [["/consultoria"], 0.06], [["/", "/arrendamento"], 0.05], [["/suporte"], 0.02], [["/privacidade", "/termos"], 0.02]];
  const acaso = (n: number) => Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1;
  const tirar = <T extends readonly [...unknown[], number]>(l: T[], r: number): T => { let s = 0; return l.find((x) => (s += x[x.length - 1] as number) > r) ?? l[0]; };
  const visitas = new Map<string, VisitaDoDia>(), pessoas = new Map<string, PessoasDoDia>();
  for (let k = 0; k < 200; k++) {
    const dia = new Date(Date.parse(hojeDoExemplo) - k * 86_400_000).toISOString().slice(0, 10);
    if (dia < desde) break;
    const quantas = Math.round(42 * (0.6 + acaso(k + 1) * 0.8) * (1.2 - k / 220) * (k === 0 ? 0.5 : 1));
    for (let n = 0; n < quantas; n++) {
      const [pais, lingua] = tirar(paises, acaso(k * 97 + n * 7 + 3)), [paginas] = tirar(caminhos, acaso(k * 31 + n * 13 + 5));
      const vezes = acaso(k * 17 + n * 11) > 0.75 ? 2 : 1, passou = paginas.map((p) => `${p}|${lingua}|${pais}`);
      const grupo = `${dia} ${passou.join()}`, g = pessoas.get(grupo);
      if (g) g.pessoas++; else pessoas.set(grupo, { dia, passou, pessoas: 1 });
      paginas.forEach((pagina, i) => {
        const chave = `${dia} ${passou[i]}`, v = visitas.get(chave) ?? { dia, pagina, lingua, pais, vistas: 0, entradas: 0 };
        visitas.set(chave, { ...v, vistas: v.vistas + vezes, entradas: v.entradas + (i ? 0 : vezes) });
      });
    }
  }
  return { visitas: [...visitas.values()], pessoas: [...pessoas.values()] };
}

let pedido = 0;
async function carregar() {
  if (exemplo) return;
  const este = ++pedido;
  try {
    const [linhas, interesses, movimentos, pares] = await Promise.all([
      lerTodas<any>((de, ate) => base().from("hoob_pessoas").select("*").order("criado_em").order("id").range(de, ate)),
      lerTodas<any>((de, ate) => base().from("hoob_interesses").select("*").order("criado_em").order("id").range(de, ate)),
      lerTodas<any>((de, ate) => base().from("hoob_movimentos").select("id, pessoa_id, quando, tipo, canal, area, texto, dados").order("quando").order("id").range(de, ate)),
      /* Sem esta leitura, um par já decidido volta a aparecer como possível repetido: não vale parar o Hoob por isso. */
      lerTodas<any>((de, ate) => base().from("hoob_pares_diferentes").select("uma, outra").order("uma").order("outra").range(de, ate)).catch(() => []),
    ]);
    /* Uma ficha junta a outra não se vê sozinha: o que era dela vai em `outros`, na que ficou. */
    const outros = new Map<string, OutroContacto[]>();
    for (const l of linhas) if (l.junta_a) outros.set(l.junta_a, [...(outros.get(l.junta_a) ?? []), { id: l.id, nome: l.nome, email: l.email, telefone: l.telefone, avisosEm: l.avisos_em, juntaEm: l.junta_em }]);
    const quem = new Map(linhas.filter((l) => !l.junta_a).map((l) => [l.id, { ...daPessoa(l), outros: outros.get(l.id) ?? [] }]));
    if (este === pedido) definir({ pessoas: interesses.flatMap((i) => (quem.has(i.pessoa_id) ? [{ ...quem.get(i.pessoa_id)!, ...doInteresse(i) }] : [])), movimentos: movimentos.map(doMovimento), pares, pronta: true, erro: null });
  } catch (causa) {
    if (este === pedido && !valor.pronta) definir({ erro: causa instanceof Error ? causa.message : "Não foi possível ler os contactos." });
  }
}

/** Liga a loja enquanto o Hoob estiver aberto: lê, e lê outra vez quando a base avisa ou o separador volta. */
export function useHoob(modoDeExemplo: boolean) {
  const estado = useSyncExternalStore((f) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; }, () => valor, () => valor);
  useEffect(() => {
    exemplo = modoDeExemplo;
    if (modoDeExemplo) {
      if (import.meta.env.DEV) void import("./exemplo").then((m) => definir({ ...m.exemplo(), pares: [], pronta: true, erro: null }));
      return;
    }
    definir({ pessoas: [], movimentos: [], pares: [], pronta: false, erro: null });
    void carregar();
    let espera: ReturnType<typeof setTimeout> | undefined;
    const agendar = () => { clearTimeout(espera); espera = setTimeout(() => void carregar(), 300); };
    const canal = base().channel(`hoob-${Math.random().toString(36).slice(2)}`);
    for (const table of ["hoob_pessoas", "hoob_interesses", "hoob_movimentos"]) canal.on("postgres_changes", { event: "*", schema: "public", table }, agendar);
    canal.subscribe();
    const aoVoltar = () => { if (document.visibilityState === "visible") agendar(); };
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      pedido++;
      clearTimeout(espera);
      document.removeEventListener("visibilitychange", aoVoltar);
      void base().removeChannel(canal);
    };
  }, [modoDeExemplo]);
  return { ...estado, tentarOutraVez: carregar };
}

const agora = () => new Date().toISOString();
const novoId = () => crypto.randomUUID();

/** Grava campos da pessoa (em todas as áreas dela) ou de um interesse só. A lista muda logo, e volta atrás se a base
 *  recusar: o estado toca-se dezenas de vezes por dia, e esperar pelo servidor em cada toque sentia-se. */
async function mudar(p: Pessoa, onde: "pessoa" | "interesse", campos: Record<string, unknown>, local: Partial<Pessoa>): Promise<Resultado> {
  const eEsta = (x: Pessoa) => (onde === "pessoa" ? x.id === p.id : x.interesse === p.interesse);
  const antes = valor.pessoas.filter(eEsta);
  if (!antes.length) return { ok: false, razao: "Este contacto já não está na lista." };
  const trocar = (f: (x: Pessoa) => Pessoa) => definir({ pessoas: valor.pessoas.map((x) => (eEsta(x) ? f(x) : x)) });
  trocar((x) => ({ ...x, ...local }));
  if (exemplo) return { ok: true };
  const { data, error } = await base().from(onde === "pessoa" ? "hoob_pessoas" : "hoob_interesses").update(campos)
    .eq("id", onde === "pessoa" ? p.id : p.interesse).select("*").maybeSingle();
  if (error || !data) {
    trocar((x) => antes.find((a) => a.interesse === x.interesse) ?? x);
    return error ? recusa(error) : { ok: false, razao: "Este contacto já não está na lista." };
  }
  trocar((x) => ({ ...x, ...(onde === "pessoa" ? daPessoa(data) : doInteresse(data)) }));
  return { ok: true };
}

async function contar(pessoaId: string, m: Pick<Movimento, "tipo" | "canal" | "texto"> & { area?: Area | null; dados?: Record<string, unknown> }) {
  const movimento: Movimento = { id: novoId(), pessoaId, quando: agora(), area: null, dados: {}, ...m };
  if (exemplo || m.tipo === "estado") { definir({ movimentos: [...valor.movimentos, movimento] }); return null; }
  const { error } = await base().from("hoob_movimentos").insert({
    id: movimento.id, pessoa_id: pessoaId, tipo: m.tipo, canal: m.canal, area: movimento.area, texto: m.texto, dados: movimento.dados,
  });
  if (!error) definir({ movimentos: [...valor.movimentos.filter((x) => x.id !== movimento.id), movimento] });
  return error;
}

/** Muda o estado. O histórico conta-o a base; no exemplo, conta-o a loja. */
export async function mudarEstado(p: Pessoa, estado: Estado, visitaEm?: string | null): Promise<Resultado> {
  if (p.estado === estado && visitaEm === undefined) return { ok: true };
  const visita = visitaEm === undefined ? {} : { visita_em: visitaEm };
  const r = await mudar(p, "interesse", { estado, ...visita }, { estado, ...(p.estado === estado ? {} : { estadoEm: agora() }), ...(visitaEm === undefined ? {} : { visitaEm }) });
  if (r.ok && exemplo && p.estado !== estado) await contar(p.id, { tipo: "estado", canal: null, area: p.area, texto: "", dados: { de: p.estado, para: estado } });
  return r;
}

export const mudarNota = (p: Pessoa, nota: string) => mudar(p, "pessoa", { nota }, { nota });

/** Regista que se falou com a pessoa. Um novo passa a contactado, e o prazo de conservação conta-se daqui. */
export async function registarContacto(p: Pessoa, canal: Canal, texto: string): Promise<Resultado> {
  const erro = await contar(p.id, { tipo: "contacto", canal, area: p.area, texto: texto.trim() });
  if (erro) return recusa(erro);
  const quando = agora();
  const r = await mudar(p, "pessoa", { ultimo_contacto_em: quando }, { ultimoContactoEm: quando });
  return r.ok && p.estado === "novo" ? mudarEstado({ ...p, ultimoContactoEm: quando }, "contactado") : r;
}

export async function mudarAvisos(p: Pessoa, aceita: boolean, como: string): Promise<Resultado> {
  const quando = agora();
  const r = aceita
    ? await mudar(p, "pessoa", { avisos_em: quando, avisos_como: como, nao_contactar_em: null }, { avisosEm: quando, avisosComo: como, naoContactarEm: null })
    : await mudar(p, "pessoa", { avisos_em: null, avisos_como: null, nao_contactar_em: quando }, { avisosEm: null, avisosComo: null, naoContactarEm: quando });
  if (r.ok) await contar(p.id, aceita ? { tipo: "avisos", canal: null, texto: como } : { tipo: "saida", canal: null, texto: "Registado pela Hooses" });
  return r;
}

export type Gravada = { ok: true; interesse: string } | { ok: false; razao: string };

export async function gravarPessoa(e: PessoaEscrita, antes: Pessoa | null): Promise<Gravada> {
  const campos = { nome: e.nome.trim(), email: e.email.trim().toLowerCase() || null, telefone: e.telefone.trim() || null };
  if (antes) {
    const r = await mudar(antes, "pessoa", campos, campos);
    if (!r.ok) return r;
    const doPedido = { area: e.area, casa: e.casa, origem: e.origem };
    if (antes.area !== e.area || antes.casa !== e.casa || antes.origem !== e.origem) {
      const i = await mudar(antes, "interesse", doPedido, doPedido);
      if (!i.ok) return i;
    }
    return { ok: true, interesse: antes.interesse };
  }
  const id = novoId();
  let interesse: string = novoId();
  if (!exemplo) {
    const { data, error } = await base().rpc("hoob_nova_pessoa", {
      p_id: id, p_nome: campos.nome, p_email: campos.email, p_telefone: campos.telefone, p_nota: e.nota.trim(), p_avisos: e.avisos,
      p_area: e.area, p_casa: e.casa, p_origem: e.origem,
    });
    if (error) return recusa(error) as Gravada;
    interesse = data as string;
  }
  const quando = agora();
  definir({ pessoas: [...valor.pessoas.filter((p) => p.id !== id), {
    ...campos, id, interesse, area: e.area, casa: e.casa, origem: e.origem, criadoEm: quando, estado: "novo", estadoEm: quando, visitaEm: null,
    nota: e.nota.trim(), respostas: {}, avisosEm: e.avisos ? quando : null, avisosComo: e.avisos ? "Registado pela Hooses" : null,
    naoContactarEm: null, ultimoContactoEm: quando, conservarAte: null, outros: [],
  }] });
  return { ok: true, interesse };
}

/** Junta outra área a uma pessoa que já está na lista: entra como nova nessa área, e nas outras fica como estava. */
export async function juntarInteresse(p: Pessoa, area: Area, casa: string | null, origem: Origem): Promise<Gravada> {
  const jaTem = valor.pessoas.find((x) => x.id === p.id && x.area === area);
  if (jaTem) return { ok: true, interesse: jaTem.interesse };
  const quando = agora();
  const local = { area, casa, origem, criadoEm: quando, estado: "novo" as const, estadoEm: quando, visitaEm: null, respostas: {} };
  if (exemplo) {
    const interesse = novoId();
    definir({ pessoas: [...valor.pessoas, { ...p, ...local, interesse }] });
    return { ok: true, interesse };
  }
  const { data, error } = await base().from("hoob_interesses").insert({ pessoa_id: p.id, area, casa, origem }).select("*").single();
  if (error) return recusa(error) as Gravada;
  definir({ pessoas: [...valor.pessoas.filter((x) => x.interesse !== data.id), { ...p, ...doInteresse(data) }] });
  return { ok: true, interesse: data.id };
}

export async function apagarPessoa(p: Pessoa): Promise<Resultado> {
  if (!exemplo) {
    const { error } = await base().from("hoob_pessoas").delete().eq("id", p.id);
    if (error) return recusa(error);
  }
  definir({ pessoas: valor.pessoas.filter((x) => x.id !== p.id), movimentos: valor.movimentos.filter((m) => m.pessoaId !== p.id) });
  return { ok: true };
}

/* --- Os repetidos (`repetidos.ts`) --- */

/** "São pessoas diferentes": guarda-se, e o par deixa de aparecer. */
export async function saoDiferentes(a: string, b: string): Promise<Resultado> {
  const [uma, outra] = [a, b].sort();
  if (!exemplo) {
    const { error } = await base().from("hoob_pares_diferentes").insert({ uma, outra });
    if (error && error.code !== "23505") return recusa(error);
  }
  definir({ pares: [...valor.pares, { uma, outra }] });
  return { ok: true };
}

/** Junta a ficha `sai` à ficha `fica`, numa operação só da base. Devolve o interesse que se deve abrir a seguir. */
export async function juntarFichas(fica: string, sai: string): Promise<Gravada> {
  const de = (id: string) => valor.pessoas.filter((p) => p.id === id);
  const [f, s] = [de(fica), de(sai)];
  if (!f.length || !s.length) return { ok: false, razao: "Uma destas fichas já não está na lista. Feche e veja outra vez." };
  if (!exemplo) {
    const { error } = await base().rpc("hoob_juntar", { p_fica: fica, p_sai: sai });
    if (error) return recusa(error) as Gravada;
  }
  /* O mesmo que a base fez, já à vista; a leitura a seguir traz o que ela gravou. */
  const depois = juntas(f, s);
  definir({
    pessoas: [...valor.pessoas.filter((p) => p.id !== fica && p.id !== sai), ...depois],
    movimentos: valor.movimentos.map((m) => (m.pessoaId === sai ? { ...m, pessoaId: fica } : m)),
  });
  if (!exemplo) void carregar();
  return { ok: true, interesse: (depois.find((p) => p.area === s[0].area) ?? depois[0]).interesse };
}

/** Passa um dos outros emails da ficha a principal, cada um com a autorização que deu. */
export async function tornarPrincipal(p: Pessoa, outro: OutroContacto): Promise<Resultado> {
  if (!exemplo) {
    const { error } = await base().rpc("hoob_email_principal", { p_pessoa: p.id, p_outra: outro.id });
    if (error) return recusa(error);
    await carregar();
    return { ok: true };
  }
  const vale = !!outro.avisosEm && (!p.naoContactarEm || outro.avisosEm > p.naoContactarEm);
  definir({ pessoas: valor.pessoas.map((x) => (x.id !== p.id ? x : {
    ...x, email: outro.email, avisosEm: vale ? outro.avisosEm : null, avisosComo: vale ? "Questionário do site" : null, naoContactarEm: vale ? null : x.naoContactarEm,
    outros: x.outros.map((o) => (o.id === outro.id ? { ...o, email: p.email, avisosEm: p.avisosEm } : o)),
  })) });
  return { ok: true };
}

/* --- Escrever a várias --- */

export type Envio = { id: string; natureza: Natureza; area: Area | null; assunto: string; texto: string; pessoas: string[] };
export type ResultadoDoEnvio = { ok: true; enviados: number; falhados: number } | { ok: false; razao: string };
export const novoEnvio = novoId;

/** Manda o email pela função `hoob-enviar`, que confere outra vez quem pode receber. O mesmo id nunca vai duas vezes. */
export async function enviarEmail(e: Envio): Promise<ResultadoDoEnvio> {
  if (exemplo) {
    await new Promise((ok) => setTimeout(ok, 700));
    for (const id of e.pessoas) await contar(id, { tipo: "envio", canal: "email", area: e.area, texto: `${e.assunto}\n\n${e.texto}` });
    return { ok: true, enviados: e.pessoas.length, falhados: 0 };
  }
  const { data, error } = await base().functions.invoke("hoob-enviar", { body: e });
  if (error) {
    const corpo = await (error as { context?: Response }).context?.json?.().catch(() => null) as { message?: string } | null;
    return { ok: false, razao: corpo?.message ?? "Não se confirmou o envio. Veja o histórico de um dos contactos antes de enviar outra vez." };
  }
  void carregar();
  return { ok: true, enviados: data.enviados, falhados: data.falhados };
}

/** No WhatsApp, as conversas abrem-se uma a uma: cada uma fica no histórico quando se abre. */
export const contarWhatsApp = (p: Pessoa, texto: string) => contar(p.id, { tipo: "envio", canal: "whatsapp", area: p.area, texto });
