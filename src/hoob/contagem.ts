/* As visitas ao site, contadas por dia, página e língua (`visitas_das_paginas`): só somas, sem nada de quem as fez.
   Aqui estão as contas e as palavras do separador Visitas; a leitura está em `loja.ts`. */
import { contagem, data, diaEMes, nomeDoMes } from "../lib/formato";

/** Uma página, num dia e numa língua. `vistas`: vezes que se abriu; `entradas`: as que vieram de fora do site. */
export type VisitaDoDia = { dia: string; pagina: string; lingua: string; pais: string; vistas: number; entradas: number };

/** Quantas pessoas, num dia, passaram exactamente pelas mesmas páginas, na mesma língua e do mesmo país ("/venda|pt|PT").
 *  Cada pessoa está numa linha só do dia, e por isso contam-se sem se repetirem, sejam quais forem os filtros. */
export type PessoasDoDia = { dia: string; passou: string[]; pessoas: number };
export type Contagem = { visitas: VisitaDoDia[]; pessoas: PessoasDoDia[] };

/** O dia em que se começou a contar visitantes e países: antes dele só há visitas. */
export const INICIO_DOS_VISITANTES = "2026-12-21";

/** O dia em que o site começou a contar. Antes dele não há números, e não se inventam. */
export const INICIO_DA_CONTAGEM = "2026-12-21";

/** Os sítios do site: cada um tem o seu propósito e o seu público, e é a etiqueta com que se lê uma visita. */
export const SITIOS = [
  { id: "app", nome: "App", icone: "grid", paginas: ["/"], endereco: "hooses.com", quem: "Quem gere casas" },
  { id: "consultoria", nome: "Consultoria", icone: "trendingUp", paginas: ["/consultoria"], endereco: "/consultoria", quem: "Quem já arrenda e quer render mais" },
  { id: "arrendamento", nome: "Arrendamento", icone: "bed", paginas: ["/arrendamento"], endereco: "/arrendamento", quem: "Quem procura quarto" },
  { id: "venda", nome: "Venda", icone: "home", paginas: ["/venda"], endereco: "/venda", quem: "Quem quer comprar uma casa" },
  { id: "contas", nome: "Contas da casa", icone: "chart", paginas: ["/venda/contas"], endereco: "/venda/contas", quem: "Quem confere os números da venda" },
  { id: "suporte", nome: "Suporte", icone: "chat", paginas: ["/suporte"], endereco: "/suporte", quem: "Quem precisa de ajuda" },
  { id: "legal", nome: "Termos", icone: "shield", paginas: ["/termos", "/privacidade"], endereco: "/termos e /privacidade", quem: "Quem lê os termos e a privacidade" },
] as const;
export type Sitio = (typeof SITIOS)[number]["id"];

export const PERIODOS = [
  { id: "hoje", nome: "Hoje" }, { id: "7", nome: "7 dias" }, { id: "30", nome: "30 dias" }, { id: "mes", nome: "Este mês" },
  { id: "ano", nome: "Este ano" }, { id: "tudo", nome: "Tudo" }, { id: "datas", nome: "Entre datas" },
] as const;
export type Periodo = (typeof PERIODOS)[number]["id"];
export type Intervalo = { de: string; ate: string };

export const somarDias = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export const diasDe = ({ de, ate }: Intervalo) => Math.round((Date.parse(ate) - Date.parse(de)) / 86_400_000) + 1;
const eDia = (t: string | null): t is string => !!t && /^\d{4}-\d{2}-\d{2}$/.test(t) && !Number.isNaN(Date.parse(t));

/** Os dias de um período, até hoje. Umas datas trocadas, ou por vir, acertam-se em vez de darem uma página vazia. */
export function intervaloDe(periodo: Periodo, hoje: string, inicio: string, de: string | null, ate: string | null): Intervalo {
  if (periodo === "hoje") return { de: hoje, ate: hoje };
  if (periodo === "7" || periodo === "30") return { de: somarDias(hoje, 1 - Number(periodo)), ate: hoje };
  if (periodo === "mes") return { de: `${hoje.slice(0, 7)}-01`, ate: hoje };
  if (periodo === "ano") return { de: `${hoje.slice(0, 4)}-01-01`, ate: hoje };
  if (periodo === "tudo") return { de: inicio, ate: hoje };
  const [a, b] = [eDia(de) ? de : somarDias(hoje, -6), eDia(ate) ? ate : hoje].map((d) => (d > hoje ? hoje : d)).sort();
  return { de: a, ate: b };
}
/** O período igual, logo antes: é com ele que se compara, e só quando a contagem já existia nele inteiro. */
export function anteriorA(i: Intervalo, inicio: string): Intervalo | null {
  const de = somarDias(i.de, -diasDe(i));
  return de >= inicio ? { de, ate: somarDias(i.de, -1) } : null;
}

export const noIntervalo = (v: VisitaDoDia, i: Intervalo) => v.dia >= i.de && v.dia <= i.ate;
export const daPagina = (v: VisitaDoDia, sitios: readonly string[]) => SITIOS.some((s) => sitios.includes(s.id) && (s.paginas as readonly string[]).includes(v.pagina));

/** **O que é uma visita depende da pergunta.** Ao site todo, é cada vez que alguém chega de fora, e abrir mais páginas
 *  não a repete. A uma página, é cada vez que se abre, venha a pessoa de fora ou de outra página do site. */
export const somar = (l: readonly VisitaDoDia[], campo: "vistas" | "entradas") => l.reduce((s, v) => s + v[campo], 0);

/** As pessoas diferentes de cada dia, somadas. Não há cookies: quem volta noutro dia conta outra vez. */
export const contarPessoas = (l: readonly PessoasDoDia[], i: Intervalo, passa: (pagina: string, lingua: string, pais: string) => boolean) =>
  l.reduce((s, p) => (p.dia >= i.de && p.dia <= i.ate && p.passou.some((x) => { const [pagina, lingua, pais = ""] = x.split("|"); return passa(pagina, lingua, pais); }) ? s + p.pessoas : s), 0);

const PAISES = new Intl.DisplayNames(["pt-PT"], { type: "region" });
export const nomeDoPais = (id: string) => { try { return id ? PAISES.of(id) ?? id : "País por saber"; } catch { return id; } };

export type Barra = { chave: string; rotulo: string; nome: string; de: string; ate: string };
/** As barras do gráfico: por dia, por semana ou por mês, conforme o que cabe. As semanas contam-se de hoje para trás,
 *  para a última ser inteira. */
export function barrasDe(i: Intervalo, estreito: boolean): { unidade: "dia" | "semana" | "mês"; barras: Barra[] } {
  const n = diasDe(i);
  if (n <= (estreito ? 14 : 31)) {
    return { unidade: "dia", barras: Array.from({ length: n }, (_, k) => {
      const d = somarDias(i.de, k);
      return { chave: d, rotulo: n > 7 ? String(Number(d.slice(8))) : diaEMes(d), nome: data(d), de: d, ate: d };
    }) };
  }
  if (n <= (estreito ? 63 : 184)) {
    const barras: Barra[] = [];
    for (let ate = i.ate; ate >= i.de; ate = somarDias(ate, -7)) {
      const de = somarDias(ate, -6) < i.de ? i.de : somarDias(ate, -6);
      barras.unshift({ chave: de, rotulo: diaEMes(de), nome: `${diaEMes(de)} a ${data(ate)}`, de, ate });
    }
    return { unidade: "semana", barras };
  }
  const barras: Barra[] = [];
  for (let m = i.de.slice(0, 7); m <= i.ate.slice(0, 7); m = somarDias(`${m}-28`, 7).slice(0, 7)) {
    const fim = somarDias(`${somarDias(`${m}-28`, 7).slice(0, 7)}-01`, -1);
    barras.push({ chave: m, rotulo: nomeDoMes(m).slice(0, 3), nome: `${nomeDoMes(m)} de ${m.slice(0, 4)}`, de: m === i.de.slice(0, 7) ? i.de : `${m}-01`, ate: fim > i.ate ? i.ate : fim });
  }
  return { unidade: "mês", barras };
}

export const inteiro = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, "\u202F");
/** "+18 % face aos 30 dias anteriores", ou o número de ontem, que a meio do dia diz mais do que uma percentagem. */
export function comparar(agora: number, antes: number | null, i: Intervalo): string | null {
  if (antes === null) return null;
  const n = diasDe(i);
  if (n === 1) return `${inteiro(antes)} no dia anterior`;
  const quando = `${contagem(n, "dia anterior", "dias anteriores")}`;
  if (!antes) return `nenhuma nos ${quando}`;
  const p = Math.round((agora / antes - 1) * 100);
  return p === 0 ? `igual aos ${quando}` : `${p > 0 ? "+" : "−"}${inteiro(Math.abs(p))}\u202F% face aos ${quando}`;
}
