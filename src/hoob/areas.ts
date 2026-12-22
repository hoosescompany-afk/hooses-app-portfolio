/* As quatro áreas da Hooses. **O Hoob é o backoffice das quatro, e tudo o que se fizer nele parte daqui**: cada pessoa
   chega por uma delas, e cada uma tem a sua página, o seu público, as palavras do seu caminho e a razão que os emails
   dizem. Uma área nova é uma linha aqui, outra na base (`hoob_interesses.area`) e outra no email
   (`_shared/emails/mensagem-do-hoob.js`). */

export const ESTADOS = [
  { id: "novo", nome: "Novo", icone: "sparkles", dica: "Ainda ninguém lhe falou" },
  { id: "contactado", nome: "Contactado", icone: "chat", dica: "Já se falou com a pessoa" },
  { id: "visita", nome: "Dia marcado", icone: "calendarCheck", dica: "Tem dia marcado" },
  { id: "visitou", nome: "Já viu", icone: "eye", dica: "Já viu, e está a decidir" },
  { id: "proposta", nome: "Proposta", icone: "contract", dica: "Tem proposta ou contrato a caminho" },
  { id: "cliente", nome: "Cliente", icone: "star", dica: "Ficou com a Hooses" },
  { id: "fora", nome: "Sem seguimento", icone: "minus", dica: "Desistiu, ou não seguimos" },
] as const;
export type Estado = (typeof ESTADOS)[number]["id"];

/** As casas do portefólio, as que se arrendam e se vendem. Com uma só, não há nada a escolher. */
export const CASAS = [{ id: "hakuna", nome: "Hakuna Matata" }] as const;

/** As línguas do site, pela ordem do selector dele. */
export const LINGUAS = [
  { id: "pt", nome: "Português" }, { id: "en", nome: "Inglês" }, { id: "es", nome: "Espanhol" }, { id: "fr", nome: "Francês" }, { id: "de", nome: "Alemão" },
] as const;
export type Lingua = (typeof LINGUAS)[number]["id"];

export const AREAS = [
  {
    id: "app", nome: "App", icone: "grid", pagina: "www.hooses.com", quem: "Querem gerir casas com a app",
    temCasa: false, estados: { visita: "Demonstração", visitou: "Já viu a app" }, dia: "Dia e hora da demonstração", foi: "Viu a app a",
  },
  {
    id: "consultoria", nome: "Consultoria", icone: "trendingUp", pagina: "www.hooses.com/gestao", quem: "Querem mais rentabilidade",
    temCasa: false, estados: { visita: "Reunião marcada", visitou: "Reunião feita" }, dia: "Dia e hora da reunião", foi: "Reuniu a",
  },
  {
    id: "arrendamento", nome: "Arrendamento", icone: "bed", pagina: "www.hooses.com/arrendamento", quem: "Procuram quarto ou casa",
    temCasa: true, estados: { visita: "Visita marcada", visitou: "Já visitou", cliente: "Inquilino" }, dia: "Dia e hora da visita", foi: "Visitou a",
  },
  {
    id: "venda", nome: "Venda", icone: "home", pagina: "www.hooses.com/venda", quem: "Querem comprar uma casa",
    temCasa: true, estados: { visita: "Visita marcada", visitou: "Já visitou", cliente: "Comprador" }, dia: "Dia e hora da visita", foi: "Visitou a",
  },
] as const;
/** O endereço de cada área em cada língua, como o site os tem (`NOMES`, em scripts/idiomas/config.mjs): não mudam. */
export const ENDERECOS: Record<(typeof AREAS)[number]["id"], Record<Lingua, string>> = {
  app: { pt: "/", en: "/en", es: "/es", fr: "/fr", de: "/de" },
  consultoria: { pt: "/gestao", en: "/en/management", es: "/es/gestion", fr: "/fr/gestion", de: "/de/verwaltung" },
  arrendamento: { pt: "/arrendamento", en: "/en/rooms-for-rent", es: "/es/alquiler", fr: "/fr/location", de: "/de/zimmer-mieten" },
  venda: { pt: "/venda", en: "/en/for-sale", es: "/es/venta", fr: "/fr/vente", de: "/de/verkauf" },
};
export type Area = (typeof AREAS)[number]["id"];
export const areaDe = (id: Area) => AREAS.find((a) => a.id === id) ?? AREAS[0];

/** Um estado com as palavras da área: na venda, um cliente é um comprador. A cor e o ícone são sempre os mesmos. */
export function estadoDe(id: Estado, area?: Area | null): { id: Estado; nome: string; icone: string; dica: string } {
  const e = ESTADOS.find((x) => x.id === id) ?? ESTADOS[0];
  const nomes: Partial<Record<Estado, string>> = area ? areaDe(area).estados : {};
  return { ...e, nome: nomes[e.id] ?? e.nome };
}
export const estadosDe = (area?: Area | null) => ESTADOS.map((e) => estadoDe(e.id, area));
