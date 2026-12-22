import { contagem } from "../lib/formato";
import { regrasDe } from "../dados/seed";
import type { Casa, DiaDaSemana, PeriodoDoDia, RegrasDaCasa, ServicoDaTaxa } from "../dados/seed";
import { DIAS_DA_SEMANA, REGRAS_DO_REGULAMENTO, SERVICOS_DA_TAXA } from "../gestao/casas";
import { iguais, problemaDasRegras } from "../casas/operacoes";
import type { MudancaDasRegras } from "../casas/operacoes";

/** A escrita das regras da casa: o que está nos campos da folha das regras
 *  (`FolhaDasRegras`), como passa à mudança que a loja lê (`definirRegras`), os
 *  erros de cada regra e as palavras com que a ficha da casa as diz
 *  (`SeccaoDasRegras`).
 *
 *  À parte dos componentes, como a do espaço (`escritaDoEspaco.ts`), para se
 *  provar num script, sem React e sem DOM. */

/* --- O que está nos campos ------------------------------------------------------ */

/** As regras como estão nos campos. As horas em "HH:MM", como o campo de hora
 *  as dá; as pernoitas em texto, por ler; o sítio das câmaras guardado mesmo com
 *  "Não há", para voltar se se voltar a "Há câmaras" antes de guardar. */
export type RegrasEscritas = {
  uteisDas: string;
  uteisAs: string;
  fimDas: string;
  fimAs: string;
  noites: string;
  emDias: string;
  aguaQuente: RegrasDaCasa["aguaQuente"];
  camaras: boolean;
  onde: string;
  servicos: ServicoDaTaxa[];
  diaDaLimpeza: DiaDaSemana | null;
  grupo: string;
};

/** As regras de uma casa, já com as do Regulamento no que ela não diz
 *  (`regrasDe`); as do Regulamento enquanto a casa não chega, ou numa casa
 *  inteira, que não as tem e onde a loja recusa. */
export const regrasParaEscrever = (casa: Pick<Casa, "regime" | "regras"> | undefined): RegrasDaCasa =>
  (casa && regrasDe(casa)) ?? REGRAS_DO_REGULAMENTO;

/** O que os campos mostram: as regras como valem. */
export function escritasDasRegras(r: RegrasDaCasa): RegrasEscritas {
  return {
    uteisDas: r.silencio.diasUteis.das,
    uteisAs: r.silencio.diasUteis.as,
    fimDas: r.silencio.fimDeSemana.das,
    fimAs: r.silencio.fimDeSemana.as,
    noites: String(r.pernoitas.noites),
    emDias: String(r.pernoitas.emDias),
    aguaQuente: r.aguaQuente,
    camaras: r.videovigilancia.existe,
    onde: r.videovigilancia.existe ? r.videovigilancia.onde : "",
    servicos: [...r.servicos],
    diaDaLimpeza: r.diaDaLimpeza ?? null,
    grupo: r.grupoDeResidentes,
  };
}

/** Marca ou desmarca um serviço da taxa; ficam pela ordem do 2.4. */
export function comOuSemServico(e: RegrasEscritas, servico: ServicoDaTaxa): RegrasEscritas {
  const com = e.servicos.includes(servico) ? e.servicos.filter((s) => s !== servico) : [...e.servicos, servico];
  return { ...e, servicos: SERVICOS_DA_TAXA.map((s) => s.id).filter((s) => com.includes(s)) };
}

/* Um número escrito; o que não for número segue como NaN, para a loja dizer o
   que espera com as palavras dela. */
const numero = (s: string) => (s.trim() === "" ? Number.NaN : Number(s.trim()));

/** As regras todas, como a loja as quer. **Vão todas**, e a loja guarda só as
 *  que diferem do Regulamento (`definirRegras`): repor uma e guardar é o mesmo
 *  que a casa nunca a ter mudado, e uma casa do seed guardada sem mexer continua
 *  do seed.
 *
 *  Sem limpeza semanal, o dia vai a `null`: não há limpeza para marcar, e um dia
 *  esquecido lá dentro voltava a aparecer no dia em que a limpeza voltasse. O
 *  sítio das câmaras vai só com câmaras. */
export function mudancaDasRegras(e: RegrasEscritas): MudancaDasRegras & Pick<RegrasDaCasa, "silencio" | "pernoitas"> {
  return {
    silencio: { diasUteis: { das: e.uteisDas, as: e.uteisAs }, fimDeSemana: { das: e.fimDas, as: e.fimAs } },
    pernoitas: { noites: numero(e.noites), emDias: numero(e.emDias) },
    aguaQuente: e.aguaQuente,
    videovigilancia: e.camaras ? { existe: true, onde: e.onde } : { existe: false },
    servicos: e.servicos,
    diaDaLimpeza: e.servicos.includes("limpeza") ? e.diaDaLimpeza : null,
    grupoDeResidentes: e.grupo,
  };
}

/** As regras que se escrevem à mão e podem estar mal. As que se escolhem de uma
 *  lista — a água quente, os serviços, o dia — não têm como estar. */
export type RegraQuePodeFalhar = "silencio" | "pernoitas" | "videovigilancia" | "grupoDeResidentes";

/** O erro de cada regra, ou `null`, com as palavras da loja
 *  (`problemaDasRegras`). */
export function errosDasRegras(m: MudancaDasRegras): Record<RegraQuePodeFalhar, string | null> {
  return {
    silencio: problemaDasRegras({ silencio: m.silencio }),
    pernoitas: problemaDasRegras({ pernoitas: m.pernoitas }),
    videovigilancia: problemaDasRegras({ videovigilancia: m.videovigilancia }),
    grupoDeResidentes: problemaDasRegras({ grupoDeResidentes: m.grupoDeResidentes }),
  };
}

/** Se uma regra, como está escrita, difere da do Regulamento: é quando a folha
 *  oferece "Repor o do Regulamento". */
export const diferenteDoRegulamento = (m: MudancaDasRegras, regra: keyof RegrasDaCasa) =>
  !iguais(m[regra] ?? undefined, REGRAS_DO_REGULAMENTO[regra]);

/** O que a ficha diz depois de guardar. */
export const fraseDasRegrasGuardadas = (antes: RegrasDaCasa | null, depois: RegrasDaCasa | null) =>
  (iguais(antes, depois) ? "As regras ficaram como estavam." : "Regras da casa guardadas.");

/* --- Palavras ------------------------------------------------------------------ */

/** As regras que têm valor no Regulamento, e que uma casa pode mudar. O dia da
 *  limpeza não tem: dizê-lo não é mudar nada (13.2). */
export const REGRAS_COM_OMISSAO = [
  "silencio", "pernoitas", "aguaQuente", "videovigilancia", "servicos", "grupoDeResidentes",
] as const;

const NOMES_DAS_REGRAS: Record<(typeof REGRAS_COM_OMISSAO)[number], string> = {
  silencio: "o silêncio",
  pernoitas: "as pernoitas",
  aguaQuente: "a água quente",
  videovigilancia: "a videovigilância",
  servicos: "os serviços da taxa",
  grupoDeResidentes: "o grupo de residentes",
};

/** As duas águas quentes, com o que cada uma quer dizer no 6.1. */
export const AGUA_QUENTE: Record<RegrasDaCasa["aguaQuente"], { nome: string; dica: string }> = {
  acumulacao: {
    nome: "Por acumulação",
    dica: "Um termoacumulador partilhado por toda a casa. O regulamento avisa que aguenta poucos banhos seguidos e "
      + "precisa de duas a três horas para recuperar.",
  },
  instantanea: {
    nome: "Instantânea ou individual",
    dica: "Esquentador, caldeira ou um sistema por quarto. As limitações de banhos seguidos não se aplicam.",
  },
};

/** Os dias da semana como pílulas: "Segunda", "Sábado". */
export const DIAS_EM_PILULAS = DIAS_DA_SEMANA.map((d) => ({ id: d.id, nome: comMaiuscula(d.nome.replace("-feira", "")) }));

function comMaiuscula(s: string) {
  return s ? s[0].toLocaleUpperCase("pt-PT") + s.slice(1) : s;
}

/* "a, b e c". */
const enumerar = (itens: readonly string[]) =>
  (itens.length < 2 ? itens.join("") : `${itens.slice(0, -1).join(", ")} e ${itens[itens.length - 1]}`);

/** "das 23:00 às 08:00". */
export const periodoEmTexto = (p: PeriodoDoDia) => `das ${p.das} às ${p.as}`;

/** "3 noites em cada 30 dias". */
export const pernoitasEmTexto = (p: RegrasDaCasa["pernoitas"]) =>
  `${contagem(p.noites, "noite", "noites")} em cada ${contagem(p.emDias, "dia", "dias")}`;

/** "Não há", ou "Sim, à entrada, virada para a porta da rua": o sítio escreve-se
 *  a meio da frase, como entra no regulamento. */
export const camarasEmTexto = (v: RegrasDaCasa["videovigilancia"]) => (v.existe ? `Sim, ${v.onde}` : "Não há");

/** "Todos", "Todos, menos despesas de condomínio", ou, quando faltam muitos, os
 *  que há: é o que se lê mais depressa de cada vez. */
export function servicosEmTexto(servicos: readonly ServicoDaTaxa[]): string {
  const minuscula = (s: string) => s[0].toLocaleLowerCase("pt-PT") + s.slice(1);
  const faltam = SERVICOS_DA_TAXA.filter((s) => !servicos.includes(s.id)).map((s) => minuscula(s.nome));
  const ha = SERVICOS_DA_TAXA.filter((s) => servicos.includes(s.id)).map((s) => s.nome);
  if (faltam.length === 0) return "Todos";
  if (ha.length === 0) return "Nenhum";
  if (faltam.length <= 3) return `Todos, menos ${enumerar(faltam)}`;
  return comMaiuscula(enumerar(ha.map(minuscula)));
}

/** "à sexta-feira", "ao sábado". */
export function diaEmTexto(dia: DiaDaSemana): string {
  const nome = DIAS_DA_SEMANA.find((d) => d.id === dia)?.nome ?? dia;
  return `${/-feira$/.test(nome) ? "à" : "ao"} ${nome}`;
}

/** O que o Regulamento Interno diz de cada regra, por baixo dela na folha, com
 *  o ponto de onde vem. */
export const NO_REGULAMENTO: Record<(typeof REGRAS_COM_OMISSAO)[number], string> = {
  silencio: `${periodoEmTexto(REGRAS_DO_REGULAMENTO.silencio.diasUteis)} nos dias úteis, e `
    + `${periodoEmTexto(REGRAS_DO_REGULAMENTO.silencio.fimDeSemana)} aos fins de semana e feriados (12.7)`,
  pernoitas: `${pernoitasEmTexto(REGRAS_DO_REGULAMENTO.pernoitas)} (8.2)`,
  aguaQuente: `${AGUA_QUENTE[REGRAS_DO_REGULAMENTO.aguaQuente].nome.toLocaleLowerCase("pt-PT")} (6.1)`,
  videovigilancia: `${REGRAS_DO_REGULAMENTO.videovigilancia.existe ? "há" : "não há"} (8.4)`,
  servicos: REGRAS_DO_REGULAMENTO.servicos.length === SERVICOS_DA_TAXA.length
    ? `os ${SERVICOS_DA_TAXA.length} do 2.4`
    : `${servicosEmTexto(REGRAS_DO_REGULAMENTO.servicos).toLocaleLowerCase("pt-PT")} (2.4)`,
  grupoDeResidentes: `${REGRAS_DO_REGULAMENTO.grupoDeResidentes} (14.3)`,
};

/** As linhas da secção das regras na ficha da casa, rótulo e valor; o valor
 *  `null` é o que falta, e a ficha escreve "Por preencher". O dia da limpeza só
 *  quando a limpeza semanal é um dos serviços, que é quando o regulamento o
 *  escreve. */
export function linhasDasRegras(regras: RegrasDaCasa): { rotulo: string; valor: string | null }[] {
  return [
    { rotulo: "Silêncio, dias úteis", valor: comMaiuscula(periodoEmTexto(regras.silencio.diasUteis)) },
    { rotulo: "Silêncio, fins de semana e feriados", valor: comMaiuscula(periodoEmTexto(regras.silencio.fimDeSemana)) },
    { rotulo: "Pernoitas de visitas", valor: pernoitasEmTexto(regras.pernoitas) },
    { rotulo: "Água quente", valor: AGUA_QUENTE[regras.aguaQuente].nome },
    { rotulo: "Videovigilância", valor: camarasEmTexto(regras.videovigilancia) },
    { rotulo: "Serviços da taxa", valor: servicosEmTexto(regras.servicos) },
    ...(regras.servicos.includes("limpeza")
      ? [{ rotulo: "Limpeza semanal", valor: regras.diaDaLimpeza ? comMaiuscula(diaEmTexto(regras.diaDaLimpeza)) : null }]
      : []),
    { rotulo: "Grupo de residentes", valor: comMaiuscula(regras.grupoDeResidentes) },
  ];
}

/** A nota por baixo das regras: as que a casa muda ao Regulamento, ou que não
 *  muda nenhuma. */
export function notaDasRegras(regras: RegrasDaCasa): string {
  const mudadas = REGRAS_COM_OMISSAO.filter((k) => !iguais(regras[k], REGRAS_DO_REGULAMENTO[k]));
  return mudadas.length === 0
    ? "São as do Regulamento Interno: esta casa não muda nenhuma."
    : `Esta casa muda ${enumerar(mudadas.map((k) => NOMES_DAS_REGRAS[k]))}. O resto é o que o Regulamento Interno diz.`;
}

/** Se falta o dia da limpeza que o regulamento da casa tem de escrever. */
export const faltaODiaDaLimpeza = (regras: RegrasDaCasa) =>
  regras.servicos.includes("limpeza") && !regras.diaDaLimpeza;
