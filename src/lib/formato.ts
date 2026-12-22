/** Moeda, datas e durações à portuguesa: 1 640,00 €, 22 Set 2026, 19:00, 1 h 30. */

/* O Intl em pt-PT não agrupa quatro dígitos (dava "3210,00 €") e usa espaço
   normal; força-se o agrupamento e troca-se por espaço fino inquebrável. */
const numeroPT = new Intl.NumberFormat("pt-PT", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  useGrouping: "always",
});
export const euros = (v: number) => `${numeroPT.format(v).replace(/\s/g, "\u202F")}\u00A0€`;

/** Uma fracção de 0 a 1 escrita como percentagem inteira.
 *
 *  Com espaço fino antes do sinal, como o `euros()` faz com o €: é a norma
 *  portuguesa e é a mesma regra tipográfica nos dois casos. Sem casas
 *  decimais, porque numa casa de quatro pessoas a décima do ponto
 *  percentual é uma marcação de vinte minutos e não um facto. */
export const percentagem = (v: number) => `${Math.round(v * 100)}\u202F%`;

/** "1 quarto", "12 quartos". O número e a palavra na forma que lhe cabe.
 *
 *  As duas formas vão escritas, e não se deduz uma da outra: "disponível" faz
 *  "disponíveis" e "casa" faz "casas", e uma regra de acrescentar um "s"
 *  acertava numa e errava na outra. O zero leva o plural, como na fala. */
export const contagem = (n: number, singular: string, plural: string) =>
  `${n} ${n === 1 ? singular : plural}`;

/** "Carolina M." a partir de "Carolina Martins": o apelido fica só na
 *  inicial, e o resto do nome fica como está ("Maria João S.").
 *
 *  As partículas que ficavam a meio — "Ana da Silva" — caem com o apelido, e
 *  dá "Ana S." e não "Ana da S.", que é como se diz. Um nome de uma palavra só
 *  não tem apelido a encurtar e volta inteiro. */
const PARTICULAS = new Set(["de", "da", "do", "das", "dos", "e"]);
export function abreviarApelido(nome: string) {
  const palavras = nome.trim().split(/\s+/);
  if (palavras.length < 2) return nome;
  const apelido = palavras.pop()!;
  while (palavras.length > 1 && PARTICULAS.has(palavras[palavras.length - 1].toLowerCase())) palavras.pop();
  return `${palavras.join(" ")} ${apelido[0].toUpperCase()}.`;
}

/** "Jan", "Fev", … a partir do índice 0-11. Para eixos de gráfico, onde o
 *  nome por extenso não cabe em doze colunas. */
export const nomeDoMesCurto = (indice: number) => MESES[indice].slice(0, 3);

/* Os meses levam maiúscula inicial em toda a interface. É desvio deliberado à
   norma ortográfica, que os escreve em minúscula: é decisão de marca, e está
   aqui num sítio só para não haver duas grafias na app. */
const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
               "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const DIAS_DA_SEMANA = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira",
                        "Quinta-feira", "Sexta-feira", "Sábado"];

/* Uma data só com o dia, "AAAA-MM-DD", lê-se ao meio-dia local. O `new Date()`
   lê-a como meia-noite de Greenwich, e a oeste de Greenwich — nos Açores no
   inverno, no Brasil — isso já é o dia anterior: o contrato começava um dia
   antes no lado do residente do que no da gestão. Com hora, lê-se como vem. */
const lerData = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00` : iso);

/** 22 Set 2026. O Intl devolvia "22 set. 2026", em minúscula e com ponto. */
export const data = (iso: string) => {
  const d = lerData(iso);
  /* As três primeiras letras da mesma lista: uma só fonte para o nome do mês
     evita "Set" aqui e "set" ali. */
  return `${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`;
};

/** Sem o ano, para o que é desta semana: 22 Set. */
export const diaEMes = (iso: string) => data(iso).replace(/ \d{4}$/, "");

/** Relativo quando ajuda, absoluto quando não: hoje, amanhã, ou 25 Set. */
export const diaRelativo = (iso: string, hoje = new Date()) => {
  const d = lerData(iso);
  const umDia = 86_400_000;
  const inicioDe = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diferenca = Math.round((inicioDe(d) - inicioDe(hoje)) / umDia);
  if (diferenca === 0) return "hoje";
  if (diferenca === 1) return "amanhã";
  return diaEMes(iso);
};

export const hora = (iso: string) =>
  new Intl.DateTimeFormat("pt-PT", { hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/** 90 → 1 h 30 · 60 → 1 h · 45 → 45 min */
export const duracao = (minutos: number) => {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${String(m).padStart(2, "0")}`;
};

/** "2026-09" → Setembro */
export const nomeDoMes = (anoMes: string) => MESES[Number(anoMes.slice(5, 7)) - 1];

/* Um mês escrito em minúscula, como palavra inteira: "maio" sim, "maior" não. */
const MES_EM_MINUSCULA = new RegExp(`(?<!\\p{L})(${MESES.map((m) => m.toLowerCase()).join("|")})(?!\\p{L})`, "gu");

/** Nos emails, os meses levam maiúscula também a meio de uma frase ("o relatório
 *  de Setembro de 2026"), decidido pelo Bruno a 21 de outubro de 2026. O texto de
 *  um email sai de frases que o ecrã também usa, e que lá escrevem o mês em
 *  minúscula a meio da frase; por isso a regra aplica-se onde o email se escreve
 *  (`mailto`), e o ecrã fica como está. */
export const comOsMesesEmMaiuscula = (texto: string) =>
  texto.replace(MES_EM_MINUSCULA, (m) => m[0].toUpperCase() + m.slice(1));

/** 2026-09-22 → "2026-09" */
export const anoMesDe = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

/** Terça-feira, 22 de Setembro de 2026.
 *  Montada à mão em vez de pelo Intl: o Intl devolve o dia e o mês em
 *  minúscula, e capitalizar só a primeira letra da frase deixava o mês por
 *  corrigir no meio dela. */
export const dataPorExtenso = (d: Date) =>
  `${DIAS_DA_SEMANA[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`;

/** 23 de Setembro, 2026. O mês por extenso sem o dia da semana, para onde a
 *  data é a legenda de uma coisa e não o cabeçalho do dia. Sai da mesma lista
 *  de meses que tudo o resto. */
export const dataLonga = (d: Date) =>
  `${d.getDate()} de ${MESES[d.getMonth()]}, ${d.getFullYear()}`;

/** "21 a 27 de Setembro, 2026", e com os dois meses quando a semana os
 *  atravessa. O ano escreve-se uma vez, no fim, mesmo quando a semana muda de
 *  ano — aí escreve-se dos dois lados, que é o único caso em que é preciso. */
export const semana = (inicio: Date, fim: Date) => {
  const mi = MESES[inicio.getMonth()];
  const mf = MESES[fim.getMonth()];
  if (inicio.getFullYear() !== fim.getFullYear()) {
    return `${inicio.getDate()} de ${mi}, ${inicio.getFullYear()} a `
      + `${fim.getDate()} de ${mf}, ${fim.getFullYear()}`;
  }
  if (mi !== mf) return `${inicio.getDate()} de ${mi} a ${fim.getDate()} de ${mf}, ${fim.getFullYear()}`;
  return `${inicio.getDate()} a ${fim.getDate()} de ${mf}, ${fim.getFullYear()}`;
};

/** Terça-feira → Terça. Para etiquetas estreitas, onde o "-feira" não cabe.
 *  Sai da mesma lista do `dataPorExtenso`: os nomes dos dias escrevem-se num
 *  sítio só, tal como os dos meses, para não haver duas grafias na app. */
export const diaDaSemanaCurto = (d: Date) => DIAS_DA_SEMANA[d.getDay()].replace("-feira", "");

/** Bom dia até ao meio-dia, boa tarde até às oito, boa noite depois. */
export const saudacao = (d = new Date()) => {
  const h = d.getHours();
  if (h < 12) return "Bom dia";
  if (h < 20) return "Boa tarde";
  return "Boa noite";
};

/** Dias inteiros de hoje até uma data. Negativo se já passou. */
export const diasAte = (iso: string, hoje = new Date()) => {
  const inicioDe = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  return Math.round((inicioDe(lerData(iso)) - inicioDe(hoje)) / 86_400_000);
};

/** Uma data e hora em cadeia local, "AAAA-MM-DDTHH:MM".
 *
 *  É a forma em que o seed guarda tudo o que tem hora, e a que o `new Date()`
 *  lê como hora local. O `toISOString()` faria o contrário: passa por UTC e,
 *  fora de Portugal, muda o dia a uma reserva das onze da noite. */
export const isoLocal = (d: Date) => {
  const dois = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`
    + `T${dois(d.getHours())}:${dois(d.getMinutes())}`;
};

/** Uma data e hora como se lê em Lisboa, "AAAA-MM-DDTHH:MM", seja qual for o fuso
 *  do aparelho. É a hora com que a base escreve os dias (`now() at time zone
 *  'Europe/Lisbon'`): uma regra que a app confere antes da base, como o "antes de
 *  hoje" de um aviso, conta com ela, e um instante que a base guarda com fuso (o
 *  "mudado a") lê-se nela, para o dia ser o mesmo dos dois lados. */
const EM_LISBOA = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Lisbon", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
export const isoEmLisboa = (d: Date) => {
  const p = Object.fromEntries(EM_LISBOA.formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
};

/** O tamanho de um ficheiro como se escreve em português: "3,6 MB".
 *  Vírgula decimal e um só decimal — num anexo, a casa das centésimas não
 *  muda decisão nenhuma. */
export const tamanhoDeFicheiro = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} kB`;
  return `${(kb / 1024).toFixed(1).replace(".", ",")} MB`;
};
