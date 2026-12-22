/* Os contactos repetidos do Hoob (caderno `docs/cadernos/2026-12-17-hoob.md`): duas fichas com o mesmo telemóvel podem ser
   a mesma pessoa, ou um casal. **A app avisa e é o Bruno que decide**: nada se junta sozinho. Aqui está quem se parece com
   quem, e o que acontece ao juntar, para se ler antes de carregar; a base faz o mesmo em `hoob_juntar` (migração
   `hoob_6_repetidos`), e mudar uma é mudar a outra. */

import { ESTADOS, areaDe, estadoDe } from "./areas";
import type { Estado } from "./areas";
import { numeroDoWhatsApp } from "./modelo";
import type { Pessoa } from "./modelo";

/** Um par guardado na base como "são pessoas diferentes". */
export type Par = { uma: string; outra: string };
export type Parecida = { id: string; diferentes: boolean };

const numerosDe = (p: Pessoa) => new Set([p.telefone, ...p.outros.map((o) => o.telefone)].map(numeroDoWhatsApp).filter((n): n is string => !!n));
/** A ficha e as que já se juntaram a ela: uma decisão sobre qualquer delas vale para todas. */
const membrosDe = (p: Pessoa) => [p.id, ...p.outros.map((o) => o.id)];

/** De cada pessoa, as outras fichas com o mesmo telemóvel, e se já se disse que são pessoas diferentes. */
export function comOMesmoTelemovel(pessoas: Pessoa[], pares: Par[]): Map<string, Parecida[]> {
  const uma = new Map(pessoas.map((p) => [p.id, p]));
  const porNumero = new Map<string, string[]>();
  for (const p of uma.values()) for (const n of numerosDe(p)) porNumero.set(n, [...(porNumero.get(n) ?? []), p.id]);
  const ditos = new Set(pares.flatMap((x) => [`${x.uma}|${x.outra}`, `${x.outra}|${x.uma}`]));
  const de = new Map<string, Parecida[]>();
  for (const ids of porNumero.values()) {
    for (const a of ids) for (const b of ids) {
      if (a === b || de.get(a)?.some((x) => x.id === b)) continue;
      const diferentes = membrosDe(uma.get(a)!).some((x) => membrosDe(uma.get(b)!).some((y) => ditos.has(`${x}|${y}`)));
      de.set(a, [...(de.get(a) ?? []), { id: b, diferentes }]);
    }
  }
  return de;
}

/** A ficha que se propõe deixar: a que tem email, depois a que autorizou novidades, depois a do último contacto. */
export function aQueFica(a: Pessoa, b: Pessoa): Pessoa {
  if (!a.email !== !b.email) return a.email ? a : b;
  if (!a.avisosEm !== !b.avisosEm) return a.avisosEm ? a : b;
  return b.ultimoContactoEm > a.ultimoContactoEm ? b : a;
}

const AVANCO: Estado[] = ["fora", ...ESTADOS.map((e) => e.id).filter((e) => e !== "fora")];
const avanca = (a: Estado, b: Estado) => AVANCO.indexOf(a) > AVANCO.indexOf(b);

/** As linhas da ficha que fica (uma por área), com o que vem da que sai. */
export function juntas(fica: Pessoa[], sai: Pessoa[]): Pessoa[] {
  const f = fica[0], s = sai[0];
  const nao = [f.naoContactarEm, s.naoContactarEm].filter(Boolean).sort()[0] ?? null;
  const daOutra = !f.email && !f.avisosEm;
  const pessoa = {
    id: f.id, nome: f.nome, email: f.email, telefone: f.telefone ?? s.telefone, conservarAte: f.conservarAte,
    nota: !s.nota || s.nota === f.nota ? f.nota : f.nota ? `${f.nota}\n\n${s.nota}` : s.nota,
    naoContactarEm: nao, ultimoContactoEm: f.ultimoContactoEm > s.ultimoContactoEm ? f.ultimoContactoEm : s.ultimoContactoEm,
    avisosEm: nao ? null : daOutra ? s.avisosEm : f.avisosEm, avisosComo: nao ? null : daOutra ? s.avisosComo : f.avisosComo,
    outros: [...f.outros, ...s.outros, { id: s.id, nome: s.nome, email: s.email, telefone: s.telefone, avisosEm: s.avisosEm, juntaEm: new Date().toISOString() }]
      .map((o) => (nao ? { ...o, avisosEm: null } : o)),
  };
  const daFica = fica.map((i) => {
    const o = sai.find((x) => x.area === i.area);
    if (!o) return { ...i, ...pessoa };
    const dela = avanca(o.estado, i.estado), recente = o.criadoEm > i.criadoEm;
    return {
      ...i, ...pessoa, ...(dela ? { estado: o.estado, estadoEm: o.estadoEm } : {}),
      visitaEm: dela ? o.visitaEm ?? i.visitaEm : i.visitaEm ?? o.visitaEm,
      respostas: recente ? { ...i.respostas, ...o.respostas } : { ...o.respostas, ...i.respostas },
      casa: recente ? o.casa ?? i.casa : i.casa ?? o.casa, criadoEm: recente ? i.criadoEm : o.criadoEm,
      origem: [i.origem, o.origem].includes("calculadora") ? "calculadora" as const : recente ? i.origem : o.origem,
    };
  });
  return [...daFica, ...sai.filter((o) => !fica.some((i) => i.area === o.area)).map((o) => ({ ...o, ...pessoa }))];
}

/** O que vai acontecer, por palavras, com a ficha que se escolheu para ficar. */
export function oQueAcontece(fica: Pessoa[], sai: Pessoa[]): string[] {
  const f = fica[0], s = sai[0];
  const depois = juntas(fica, sai);
  const frases = [`Fica a ficha de ${f.nome}${f.email ? `, com ${f.email}` : ""}.`];
  if (s.email) frases.push(`${s.email} continua guardado na ficha. Se a pessoa voltar a preencher um formulário com ele, é reconhecida.`);
  for (const d of depois) {
    const antes = fica.find((x) => x.area === d.area), outra = sai.find((x) => x.area === d.area);
    if (!outra) continue;
    const estado = `"${estadoDe(d.estado, d.area).nome}"`;
    frases.push(!antes ? `${areaDe(d.area).nome}: passa para esta ficha, em ${estado}.`
      : antes.estado === outra.estado ? `${areaDe(d.area).nome}: as duas estão em ${estado}, e fica assim.`
        : `${areaDe(d.area).nome}: fica em ${estado}, o passo mais avançado das duas.`);
  }
  frases.push("As respostas, as notas e o histórico das duas ficam juntos.");
  if (f.naoContactarEm || s.naoContactarEm) frases.push("Uma das fichas pediu para não receber mensagens: a pessoa fica fora de todos os envios.");
  else if (s.avisosEm && !f.avisosEm && f.email) {
    frases.push(s.email ? `Só ${s.email} autorizou novidades. Enquanto o principal for ${f.email}, a pessoa não as recebe.`
      : `A autorização para novidades não se deu com ${f.email}. Fica guardada, mas a pessoa não as recebe nesse email.`);
  }
  return frases;
}
