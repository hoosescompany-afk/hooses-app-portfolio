import type { Area, Estado, Movimento, Origem, Pessoa } from "./modelo";

/* Pessoas inventadas, só para o servidor de desenvolvimento (`/hoob/exemplo`). Os números não existem. */
const DIA = 86_400_000;
const ha = (dias: number, horas = 0) => new Date(Date.now() - dias * DIA - horas * 3_600_000).toISOString();

type Linha = [nome: string, area: Area, origem: Origem, estado: Estado, chegou: number, ultimo: number, avisos: boolean, respostas: Record<string, unknown>, nota?: string, mesmoNumeroDe?: string];
const LINHAS: Linha[] = [
  ["Inês Carvalho", "arrendamento", "questionario", "novo", 0.1, 0.1, true, { lingua: "en", quem: "so", quando: "proximo", tempo: "mais12", rendimento: "1000a1500", fuma: "nao", visitas: "mes", organizacao: 8, limpeza: 9, respeito: 10 }],
  ["Tomás Vieira", "arrendamento", "questionario", "novo", 1.2, 1.2, false, { lingua: "pt", quem: "casal", quando: "ja", tempo: "7a12", rendimento: "mais2000", fuma: "nao", visitas: "nao", organizacao: 7, limpeza: 8, respeito: 9 }],
  ["Leonor Pires", "arrendamento", "whatsapp", "novo", 0.4, 0.4, false, {}, "Perguntou pelo quarto com varanda."],
  ["Helena Matos", "app", "calculadora", "novo", 2.5, 2.5, true, { perfil: "proprietario", concelho: "Seixal", tipologia: "T4", quartos: 4, area: 120, renda_de_hoje: 1100 }],
  ["Duarte Lemos", "arrendamento", "whatsapp", "contactado", 4, 1, true, { quem: "so", quando: "dois_tres", tempo: "mais12" }],
  ["Sofia Antunes", "arrendamento", "questionario", "contactado", 5, 2, true, { lingua: "es", quem: "filho", quando: "proximo", tempo: "mais12", rendimento: "1500a2000", fuma: "nao", visitas: "mes", organizacao: 9, limpeza: 9, respeito: 9 }],
  ["Rui Sequeira", "app", "calculadora", "contactado", 9, 3, false, { perfil: "gestor", concelho: "Almada", tipologia: "T5", quartos: 5 }],
  ["Marta Figueira", "arrendamento", "questionario", "visita", 6, 1, true, { quem: "so", quando: "ja", tempo: "7a12", rendimento: "1000a1500", fuma: "nao", visitas: "quinzena", organizacao: 8, limpeza: 8, respeito: 10 }],
  ["André Moura", "arrendamento", "telefone", "visita", 7, 2, false, {}, "Trabalha por turnos. Só pode à tarde."],
  ["Carolina Reis", "arrendamento", "questionario", "visitou", 12, 3, true, { quem: "casal", quando: "proximo", tempo: "mais12", rendimento: "mais2000", fuma: "nao", visitas: "nao", organizacao: 9, limpeza: 10, respeito: 10 }],
  ["Paulo Nogueira", "consultoria", "recomendacao", "proposta", 20, 4, true, { perfil: "proprietario", concelho: "Barreiro", tipologia: "T3" }],
  ["Joana Teles", "arrendamento", "questionario", "cliente", 40, 10, true, { quem: "so", quando: "ja", tempo: "mais12" }],
  ["Teresa Pinho", "app", "email", "visita", 8, 2, true, { perfil: "gestor", tipologia: "T4", concelho: "Setúbal" }, "Gere sete casas em folhas de cálculo."],
  ["Henrique Salgado", "consultoria", "telefone", "novo", 0.8, 0.8, false, { perfil: "proprietario", concelho: "Lisboa" }, "Tem um prédio e acha que rende pouco."],
  ["Isabel Duarte", "venda", "questionario", "novo", 0.3, 0.3, false, { lingua: "fr", objetivo: "investir", compra: "tres_meses", credito: "aprovado", seguinte: "as_duas" }],
  ["Jorge Fialho", "venda", "recomendacao", "visitou", 15, 5, true, {}, "Compra para arrendar. Pediu as contas do último ano."],
  ["Miguel Saraiva", "arrendamento", "whatsapp", "fora", 33, 25, false, {}, "Encontrou casa em Lisboa."],
  /* Fichas com o mesmo telemóvel: a mesma pessoa noutra área, um casal, a mesma pessoa na mesma área, e uma que pediu para não receber. */
  ["Inês M. Carvalho", "venda", "questionario", "novo", 0.2, 0.2, false, { objetivo: "a_ver", compra: "mais_tarde" }, "", "Inês Carvalho"],
  ["Rita Vieira", "arrendamento", "questionario", "novo", 0.9, 0.9, true, { quem: "casal", quando: "ja" }, "", "Tomás Vieira"],
  ["Carolina Martins Reis", "arrendamento", "questionario", "novo", 0.6, 0.6, false, { quem: "casal", quando: "ja", tempo: "7a12", rendimento: "mais2000" }, "Prefere falar ao fim do dia.", "Carolina Reis"],
  ["Miguel F. Saraiva", "app", "calculadora", "novo", 1.5, 1.5, true, { perfil: "proprietario", concelho: "Lisboa", tipologia: "T2" }, "", "Miguel Saraiva"],
];

export function exemplo(): { pessoas: Pessoa[]; movimentos: Movimento[] } {
  const pessoas: Pessoa[] = [];
  const movimentos: Movimento[] = [];
  const amanha = new Date(Date.now() + DIA);
  amanha.setHours(18, 0, 0, 0);
  LINHAS.forEach(([nome, area, origem, estado, chegou, ultimo, avisos, respostas, nota = "", mesmoNumeroDe], i) => {
    const id = `exemplo-${i}`;
    const semAcento = nome.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[ .]+/g, ".");
    pessoas.push({
      id, interesse: `${id}-a`, area, casa: area === "arrendamento" || area === "venda" ? "hakuna" : null, criadoEm: ha(chegou), nome, email: origem === "whatsapp" || origem === "telefone" ? (i % 2 ? null : `${semAcento}@example.com`) : `${semAcento}@example.com`,
      telefone: `910 000 ${String(100 + (mesmoNumeroDe ? LINHAS.findIndex((l) => l[0] === mesmoNumeroDe) : i))}`, origem, estado, estadoEm: ha(ultimo),
      visitaEm: estado === "visita" ? new Date(amanha.getTime() + (i === 8 ? DIA : 0)).toISOString() : estado === "visitou" ? ha(3) : null,
      nota, respostas, avisosEm: avisos ? ha(chegou) : null, avisosComo: avisos ? "Questionário do site" : null,
      naoContactarEm: estado === "fora" ? ha(25) : null, ultimoContactoEm: ha(ultimo),
      conservarAte: estado === "cliente" ? null : new Date(Date.now() + (avisos ? 700 : 88) * DIA).toISOString().slice(0, 10), outros: [],
    });
    const m = (quando: string, tipo: Movimento["tipo"], canal: Movimento["canal"], texto = "", dados: Record<string, unknown> = {}) =>
      movimentos.push({ id: `${id}-${movimentos.length}`, pessoaId: id, quando, tipo, canal, area, texto, dados });
    if (origem === "questionario" || origem === "calculadora") m(ha(chegou), "pedido", origem, "", respostas);
    if (estado !== "novo") {
      m(ha(ultimo, 2), "contacto", origem === "telefone" ? "telefone" : "whatsapp", i % 2 ? "Falámos dos preços e do que está incluído." : "");
      m(ha(ultimo, 1), "estado", null, "", { de: "novo", para: estado });
    }
  });
  /* Uma pessoa em duas áreas: proprietária, quer a app e também a consultoria. */
  const helena = pessoas.find((p) => p.nome === "Helena Matos")!;
  pessoas.push({ ...helena, interesse: `${helena.id}-b`, area: "consultoria", origem: "telefone", estado: "contactado", estadoEm: ha(1), respostas: {} });
  return { pessoas, movimentos };
}
