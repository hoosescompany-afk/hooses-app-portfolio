import type { Contrato, FormaDaCessacao, MeioDaComunicacao } from "../dados/seed";

/** As regras do fim de um contrato, lidas dos modelos da Hooses e contadas para
 *  um dia: o dia em que uma comunicação produz efeito, o pré-aviso, o terço do
 *  prazo e o que falta quando não se cumprem (caderno
 *  `docs/cadernos/2026-10-12-terminar-e-renovar.md`, secção 2, e a
 *  transcrição das cláusulas que o acompanha).
 *
 *  **A app propõe o que os textos dizem, com a cláusula de cada coisa, e o
 *  gestor decide.** Nada aqui grava: a folha "Terminar contrato" e o "Sair da
 *  casa" do residente lêem as mesmas regras, para os dois lados não dizerem
 *  coisas diferentes. Com um modelo próprio da organização a app não conhece as
 *  cláusulas: não propõe dias nem cita números, e diz porquê.
 *
 *  As datas são "AAAA-MM-DD", contadas em UTC para não depender do fuso. */

/* --- Os textos de que se lêem as regras ----------------------------------------- */

/** De que texto se lêem as regras de um contrato: o tipo da unidade, se o
 *  contrato e o regulamento anexo são os da Hooses, e se o contrato veio de
 *  fora (importado). As cláusulas da denúncia e da caução (10.1, 10.2, 13.ª e
 *  15.ª) estão no contrato; o mês da saída, a permanência mínima, o pré-aviso
 *  do quarto e a restituição da caução (2.7, 10.3 a 10.7, 14.2), no
 *  regulamento de quarto.
 *
 *  `empresa` diz se o contrato é com uma empresa arrendatária (os lugares
 *  "quarto-empresa" e "casa-empresa"): a numeração do fim é a mesma, mas quem
 *  denuncia é a empresa, os titulares são os residentes que ela indica e a
 *  saída deles não faz cessar o contrato (18.2 e 18.7 do quarto; 13.5, 21.2 e
 *  21.8 da casa inteira), e o 10.2 do quarto já não fala dos 4 meses.
 *
 *  `retencaoAntesDoTerco` diz que texto do 10.2 do quarto o contrato assinou
 *  (`retencaoAntesDoTerco`, a função): "inteira" no de 18 de novembro de 2026,
 *  que retém a caução toda numa saída antes do terço do prazo e metade sem o
 *  pré-aviso depois dele, e já não fala dos 4 meses; "metade" no de antes, que
 *  retém metade nos dois casos. Só conta num quarto com os textos da Hooses. */
export type TextosDoContrato = {
  tipo: "quarto" | "casa";
  contratoDaHooses: boolean;
  regulamentoDaHooses: boolean;
  titulares: number;
  importado: boolean;
  empresa: boolean;
  retencaoAntesDoTerco: RetencaoAntesDoTerco;
};

/* --- A versão do 10.2 do quarto ------------------------------------------------------ */

/** O dia em que os modelos de quarto da Hooses passaram a reter a totalidade da
 *  caução numa saída antes do terço do prazo (o Bruno, a 18 de novembro de
 *  2026: "Se uma pessoa sair antes do 1/3 do contrato, sofrerá uma penalização
 *  na totalidade da caução e não de metade"). O texto da Hooses não tem
 *  versões, como no imposto do selo (`DESDE_O_IMPOSTO_DO_SELO`): conta o dia
 *  em que o documento se gerou. */
export const DESDE_A_CAUCAO_INTEIRA = "2026-11-18";

/** Quanto da caução o 10.2 do quarto retém numa saída antes do terço do prazo. */
export type RetencaoAntesDoTerco = "inteira" | "metade";

/** O texto do 10.2 que um contrato assinou, numa regra só: **"inteira"** num
 *  contrato que saiu de um rascunho gerado a partir de `DESDE_A_CAUCAO_INTEIRA`
 *  com o modelo de contrato da Hooses (pelos modelos que o rascunho fixou);
 *  **"metade"** nos gerados antes, nos da demonstração, que não têm rascunho, e
 *  nos importados, cujo papel é o de antes (o do Base44 retém metade). Com um
 *  modelo próprio a app não propõe retenção nenhuma (`conhecemosAsRegras`), e o
 *  valor não conta. `geradoEm` é o do rascunho de onde o contrato saiu. */
export function retencaoAntesDoTerco(x: {
  contratoDaHooses: boolean;
  importado: boolean;
  geradoEm?: string;
}): RetencaoAntesDoTerco {
  return x.contratoDaHooses && !x.importado && Boolean(x.geradoEm) && x.geradoEm! >= DESDE_A_CAUCAO_INTEIRA
    ? "inteira" : "metade";
}

/** Se o 10.2 do contrato retém a caução toda numa saída antes do terço. */
export const reteATotalidade = (t: Pick<TextosDoContrato, "retencaoAntesDoTerco">) =>
  t.retencaoAntesDoTerco === "inteira";

/** As regras da Hooses só se citam quando o contrato se escreveu com elas. Um
 *  importado conta como escrito com os da Hooses, como o caderno pede, e a
 *  folha di-lo. **No quarto, também o regulamento**: o mês da saída, o
 *  pré-aviso contado da recepção e a permanência mínima estão no regulamento
 *  de quarto (2.7, 10.3, 10.4, 14.2), e com um regulamento próprio a app não os
 *  conhece. Na casa inteira, a denúncia está toda no contrato (13.ª e 16.2). */
export const conhecemosAsRegras = (t: TextosDoContrato) =>
  t.contratoDaHooses && (t.tipo === "casa" || t.regulamentoDaHooses);

/* --- Datas ------------------------------------------------------------------------ */

const DIA = /^(\d{4})-(\d{2})-(\d{2})$/;
const utc = (iso: string) => {
  const m = DIA.exec(iso);
  return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : new Date(Number.NaN);
};
const iso = (d: Date) => d.toISOString().slice(0, 10);

export const somarDias = (dia: string, n: number) => {
  const d = utc(dia);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
};

/** O último dia do mês de um dia. */
export const ultimoDiaDoMes = (dia: string) => {
  const d = utc(dia);
  return iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)));
};

/** O mesmo dia `n` meses depois, ou o último do mês quando esse não existe
 *  (31 Jan + 1 mês = 28 Fev). */
export const somarMeses = (dia: string, n: number) => {
  const d = utc(dia);
  const ultimo = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n + 1, 0)).getUTCDate();
  return iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, Math.min(d.getUTCDate(), ultimo))));
};

/** Dias de calendário de `de` até `ate` (art. 279.º, al. b), do CC: não se
 *  conta o dia em que o prazo começa). */
export const diasDe = (de: string, ate: string) => Math.round((utc(ate).getTime() - utc(de).getTime()) / 86_400_000);

/** A duração do contrato em meses inteiros, quando o prazo acaba na véspera do
 *  mesmo dia do mês (1 Set a 31 Ago); `null` quando não é um número inteiro de
 *  meses. */
export function duracaoEmMeses(c: Pick<Contrato, "inicio" | "fim">): number | null {
  const a = utc(c.inicio);
  const seguinte = utc(somarDias(c.fim, 1));
  const meses = (seguinte.getUTCFullYear() - a.getUTCFullYear()) * 12 + seguinte.getUTCMonth() - a.getUTCMonth();
  return meses > 0 && somarMeses(c.inicio, meses) === iso(seguinte) ? meses : null;
}

/* --- O terço do prazo e o pré-aviso ------------------------------------------------- */

/** O último dia do primeiro terço do prazo: início + duração/3 meses − 1 dia
 *  (12 meses a 1 Set 2026 → 31 Dez 2026); numa duração que não se divide por
 *  três, por dias (10 meses a 1 Set 2026 → 10 Dez 2026). É a permanência mínima
 *  do 10.1 e do 10.3 (quarto) e o prazo do 13.1 e do 13.4 (casa). */
export function fimDoTerco(c: Pick<Contrato, "inicio" | "fim">): string {
  const meses = duracaoEmMeses(c);
  if (meses !== null && meses % 3 === 0) return somarDias(somarMeses(c.inicio, meses / 3), -1);
  const dias = diasDe(c.inicio, c.fim) + 1;
  return somarDias(c.inicio, Math.floor(dias / 3) - 1);
}

/** O último dia dos "4 meses" do 10.2 do contrato de quarto, que num contrato de
 *  um ano é o fim do terço (10.3 do regulamento). */
export const fimDosQuatroMeses = (c: Pick<Contrato, "inicio">) => somarDias(somarMeses(c.inicio, 4), -1);

/** O fim da permanência mínima que o 10.2 do quarto conta para a retenção da
 *  caução, quando não é o terço: os 4 meses nos modelos de pessoas de antes de
 *  18 de novembro de 2026, que podem não concordar com o terço do 10.1. No
 *  modelo com empresa, e no texto novo dos de pessoas, o 10.2 remete para o
 *  terço do 10.1, e é o terço: assim nunca há divergência. */
export const fimDosQuatroMesesDe = (
  c: Pick<Contrato, "inicio" | "fim">,
  textos: Pick<TextosDoContrato, "empresa" | "retencaoAntesDoTerco">,
) => (textos.empresa || reteATotalidade(textos) ? fimDoTerco(c) : fimDosQuatroMeses(c));

/** A antecedência da denúncia na casa inteira: 120 dias, ou 60 num contrato de
 *  menos de um ano (13.1; art. 1098.º, n.º 3, do CC). */
export function antecedenciaDaCasa(c: Pick<Contrato, "inicio" | "fim">): 120 | 60 {
  return somarMeses(c.inicio, 12) <= somarDias(c.fim, 1) ? 120 : 60;
}

/* --- O dia de efeito ------------------------------------------------------------------ */

/** O dia em que uma comunicação produz efeito, pelas regras do modelo, ou `null`
 *  quando a app não o pode propor (um modelo próprio, uma revogação, que é o dia
 *  que as partes acordarem, ou uma comunicação sem dia). Nunca depois do prazo:
 *  um contrato que acaba antes por si acaba no fim do prazo, e esse é o dia.
 *
 *  - **Quarto, denúncia**: o último dia do mês seguinte ao da recepção (exemplo
 *    do 10.4 do regulamento: "O aviso feito no decurso de um mês … só produz
 *    efeitos no final do mês seguinte"); com um dia pretendido mais tarde, o fim
 *    do mês dele.
 *  - **Casa, denúncia**: o fim do mês em que cai a comunicação mais 120 dias (60
 *    num contrato de menos de um ano), ou o do dia pretendido, se for mais tarde
 *    (13.1 e 13.2); comunicada antes de cumprido um terço do prazo, a
 *    antecedência conta-se do fim do terço (13.4).
 *  - **Resolução**: um mês depois da comunicação, quando a desocupação é
 *    exigível (art. 1087.º do CC; 14.6 da casa inteira).
 *  - **Caducidade**: o fim do prazo. */
export function diaDeEfeitoProposto(
  c: Pick<Contrato, "inicio" | "fim">,
  textos: TextosDoContrato,
  forma: FormaDaCessacao,
  comunicadaEm: string | undefined,
  pretendido?: string,
): string | null {
  if (forma === "caducidade") return c.fim;
  if (!conhecemosAsRegras(textos) || !comunicadaEm || !DIA.test(comunicadaEm)) return null;
  let proposto: string | null = null;
  if (forma === "denuncia") {
    if (textos.tipo === "quarto") {
      proposto = ultimoDiaDoMes(somarMeses(`${comunicadaEm.slice(0, 7)}-01`, 1));
    } else {
      const terco = fimDoTerco(c);
      const desde = comunicadaEm < terco ? terco : comunicadaEm;
      proposto = ultimoDiaDoMes(somarDias(desde, antecedenciaDaCasa(c)));
    }
    if (pretendido && DIA.test(pretendido) && ultimoDiaDoMes(pretendido) > proposto) proposto = ultimoDiaDoMes(pretendido);
  } else if (forma === "resolucao") {
    proposto = somarMeses(comunicadaEm, 1);
  }
  if (proposto === null) return null;
  return proposto > c.fim ? c.fim : proposto;
}

/* --- O que se diz ao gestor ----------------------------------------------------------- */

/** Quem assina a denúncia de uma casa inteira, para a meio de uma frase: nada
 *  com um titular, "pelos dois arrendatários" com dois (13.5 do modelo de dois
 *  arrendatários, "subscrita por ambos"), e "por todos os arrendatários" com
 *  mais, que um importado pode ter (a importação não tem o limite dos
 *  modelos). */
const pelosArrendatarios = (titulares: number) =>
  titulares > 2 ? " por todos os arrendatários" : titulares === 2 ? " pelos dois arrendatários" : "";

export type AvisoDaCessacao = {
  /** "aviso" quando há uma consequência para o dinheiro ou um texto que não se
   *  cumpre; "neutro" quando é só a regra. */
  tom: "neutro" | "aviso";
  texto: string;
};

/** A advertência das notas para revisão jurídica dos modelos de quarto (secção
 *  6), escrita no ecrã quando a app propõe alguma coisa com base no 10.1 ou no
 *  10.2 (caderno, secção 8). */
export const ADVERTENCIA_DO_QUARTO =
  "As notas para revisão jurídica pedem que, até à revisão, não se fundem comunicações nem ações no 10.1 e no 10.2 "
  + "dos contratos de quarto: o pré-aviso de 30 dias contraria o art. 1098.º, n.º 3, do Código Civil, que é "
  + "imperativo, e a retenção de metade da caução e o prazo mínimo de 4 meses podem ser uma cláusula penal "
  + "desproporcionada (DL 446/85, art. 19.º, al. c)).";

/** A mesma advertência num quarto com empresa: o modelo herda o 10.1 e a
 *  retenção do 10.2 sem correcção (as notas para revisão jurídica dele), mas
 *  já não tem os 4 meses, que se corrigiram nele. */
export const ADVERTENCIA_DO_QUARTO_COM_EMPRESA =
  "As notas para revisão jurídica pedem que, até à revisão, não se fundem comunicações nem ações no 10.1 e no 10.2 "
  + "dos contratos de quarto, que o contrato com empresa herda deles: o pré-aviso de 30 dias contraria o art. 1098.º, "
  + "n.º 3, do Código Civil, que é imperativo, e a retenção de metade da caução pode ser uma cláusula penal "
  + "desproporcionada (DL 446/85, art. 19.º, al. c)).";

/** A advertência no texto de 18 de novembro de 2026, que retém a caução toda
 *  antes do terço: além da desproporção, o tribunal pode reduzir a pena por
 *  manifestamente excessiva (as notas para revisão jurídica, com essa data). */
export const ADVERTENCIA_DA_CAUCAO_INTEIRA =
  "As notas para revisão jurídica pedem que, até à revisão, não se fundem comunicações nem ações no 10.1 e no 10.2 "
  + "dos contratos de quarto: o pré-aviso de 30 dias contraria o art. 1098.º, n.º 3, do Código Civil, que é "
  + "imperativo, e a retenção da caução inteira antes de cumprido um terço do prazo, ou de metade dela sem o "
  + "pré-aviso, pode ser uma cláusula penal desproporcionada (DL 446/85, art. 19.º, al. c)), que o tribunal pode "
  + "reduzir por manifestamente excessiva (art. 812.º do Código Civil).";

/** A mesma, num quarto com empresa. */
export const ADVERTENCIA_DA_CAUCAO_INTEIRA_COM_EMPRESA =
  "As notas para revisão jurídica pedem que, até à revisão, não se fundem comunicações nem ações no 10.1 e no 10.2 "
  + "dos contratos de quarto, que o contrato com empresa herda deles: o pré-aviso de 30 dias contraria o art. 1098.º, "
  + "n.º 3, do Código Civil, que é imperativo, e a retenção da caução inteira antes de cumprido um terço do prazo, ou "
  + "de metade dela sem o pré-aviso, pode ser uma cláusula penal desproporcionada (DL 446/85, art. 19.º, al. c)), que "
  + "o tribunal pode reduzir por manifestamente excessiva (art. 812.º do Código Civil).";

/** A advertência que vale para os textos do contrato. */
export const advertenciaDoQuarto = (textos: Pick<TextosDoContrato, "empresa" | "retencaoAntesDoTerco">) =>
  reteATotalidade(textos)
    ? (textos.empresa ? ADVERTENCIA_DA_CAUCAO_INTEIRA_COM_EMPRESA : ADVERTENCIA_DA_CAUCAO_INTEIRA)
    : textos.empresa ? ADVERTENCIA_DO_QUARTO_COM_EMPRESA : ADVERTENCIA_DO_QUARTO;

/** Se um texto é uma das formas da advertência, para a folha a pôr junto da
 *  parcela da cláusula penal. */
export const eAdvertenciaDoQuarto = (texto: string) =>
  texto === ADVERTENCIA_DO_QUARTO || texto === ADVERTENCIA_DO_QUARTO_COM_EMPRESA
  || texto === ADVERTENCIA_DA_CAUCAO_INTEIRA || texto === ADVERTENCIA_DA_CAUCAO_INTEIRA_COM_EMPRESA;

/** O que a folha diz de uma cessação antes de se gravar: a regra que se
 *  aplicou, o que falta quando o pré-aviso ou o terço não se cumprem, e a
 *  forma da comunicação. `euros` escreve os valores, para este módulo não
 *  depender da formatação. */
export function avisosDaCessacao(
  c: Pick<Contrato, "inicio" | "fim" | "rendaHabitacional" | "caucao">,
  textos: TextosDoContrato,
  cessacao: { forma: FormaDaCessacao; comunicadaEm?: string; meio?: MeioDaComunicacao; efeitoEm?: string },
  escrever: { dia: (iso: string) => string; euros: (v: number) => string },
): AvisoDaCessacao[] {
  const { forma, comunicadaEm, meio, efeitoEm } = cessacao;
  const { dia, euros } = escrever;
  const avisos: AvisoDaCessacao[] = [];

  if (forma === "caducidade" && !conhecemosAsRegras(textos)) {
    avisos.push({ tom: "neutro", texto: `O contrato não se renova e acaba no fim do prazo, a ${dia(c.fim)}.` });
    return avisos;
  }

  if (!conhecemosAsRegras(textos)) {
    avisos.push({
      tom: "neutro",
      texto: (textos.contratoDaHooses
        ? "O regulamento deste contrato é um modelo próprio da organização"
        : "Este contrato foi escrito com um modelo próprio da organização")
        + ": a app não conhece as cláusulas dele, e por isso não propõe o dia em que acaba nem diz o pré-aviso. "
        + "Escreva o dia que o contrato e a comunicação ditam.",
    });
    return avisos;
  }
  if (textos.importado) {
    avisos.push({
      tom: "neutro",
      texto: "Este contrato foi importado: as regras propostas são as dos modelos da Hooses. Confira-as com o "
        + "contrato assinado.",
    });
  }

  const terco = fimDoTerco(c);
  /* Com empresa é o terço, e as duas contas abaixo dão o mesmo. */
  const quatro = fimDosQuatroMesesDe(c, textos);

  if (forma === "caducidade") {
    avisos.push({
      tom: "neutro",
      texto: `O contrato não se renova e acaba no fim do prazo, a ${dia(c.fim)}, sem precisar de comunicação `
        + (textos.tipo === "quarto" ? "(2.3 e 2.4)." : `(2.2). O Senhorio pode lembrar ${textos.empresa ? "à empresa" : "ao inquilino"}, `
          + "por escrito, o dia do termo e da restituição da casa."),
    });
    return avisos;
  }

  if (forma === "revogacao") {
    avisos.push({
      tom: "neutro",
      texto: `A revogação faz-se por acordo escrito das partes, e acaba no dia que o acordo disser (${textos.tipo === "quarto" ? "2.5" : "2.4"}).`,
    });
    if (efeitoEm && efeitoEm < c.inicio) {
      avisos.push({ tom: "neutro", texto: "O contrato não chega a começar: não há renda, nem ninguém chega a morar lá." });
    }
    return avisos;
  }

  if (forma === "resolucao") {
    avisos.push({
      tom: "neutro",
      texto: textos.tipo === "quarto"
        ? "A resolução pelo Senhorio comunica-se por carta registada com aviso de receção (14.2 do regulamento; "
          + "art. 9.º do NRAU), e a desocupação só é exigível um mês depois (art. 1087.º do Código Civil)."
        : "A resolução pelo Senhorio comunica-se por notificação avulsa, por contacto pessoal de advogado, "
          + "solicitador ou agente de execução, ou por carta registada com aviso de receção (14.4), e a desocupação "
          + `é exigível um mês depois (14.6). Na mora de três meses, fica sem efeito se ${textos.empresa ? "a empresa" : "o inquilino"} `
          + "pagar no prazo de um mês, uma só vez (14.3).",
    });
    if (textos.tipo === "quarto") avisos.push({ tom: "aviso", texto: "As notas para revisão jurídica pedem que não se fundem comunicações nem ações nos pontos 6.2 a 6.4 dos contratos de quarto até à revisão: a resolução por violação do regulamento é decretada em tribunal (art. 1084.º, n.º 2, do Código Civil)." });
    return avisos;
  }

  // Denúncia pelo arrendatário.
  if (textos.tipo === "quarto") {
    avisos.push({
      tom: "neutro",
      texto: "A denúncia comunica-se por escrito e por email, e conta do dia em que chega; o Senhorio confirma a "
        + "receção por escrito em 2 dias úteis (14.2 do regulamento). Produz efeito no último dia do mês seguinte "
        + "ao da receção, e a renda desse mês é devida por inteiro (10.4 do regulamento; 2.7).",
    });
    /* Com empresa, a denúncia é dela, e o regulamento conta a saída por ela
       (18.4); um residente que sai não termina nada. */
    if (textos.empresa) {
      avisos.push({
        tom: "neutro",
        texto: "Quem denuncia é a Arrendatária, a empresa (10.1). A saída do Residente sem substituição não faz "
          + "cessar o contrato (18.7), e o Residente não o pode denunciar (18.2): para o regulamento, a saída é a "
          + "denúncia ou a restituição do quarto pela empresa (18.4).",
      });
    }
    const proposto = diaDeEfeitoProposto(c, textos, forma, comunicadaEm);
    const sai = efeitoEm;
    /* Sem caução (zero, ou não cobrada na importação) não há caução para reter. */
    const comCaucao = c.caucao > 0;
    const inteira = reteATotalidade(textos);
    /* Sair no último dia do terço é ter cumprido o terço: só uma saída antes dele conta. */
    const antesDoTerco = Boolean(sai && sai < terco && sai < quatro);
    let falta = false;
    if (sai && proposto && sai < proposto) {
      falta = true;
      /* No texto de 18 de novembro de 2026, metade é só da falta do pré-aviso
         depois do terço; antes dele, retém-se a caução toda, e o aviso do terço
         di-lo. */
      const metadePeloPreAviso = comCaucao && !(inteira && antesDoTerco);
      avisos.push({
        tom: "aviso",
        texto: `Sem os 30 dias de pré-aviso: a renda é devida até ${dia(proposto)} (10.4 do regulamento)`
          + (metadePeloPreAviso ? `, e metade da caução, ${euros(c.caucao / 2)}, pode ficar retida (10.2).` : "."),
      });
    }
    /* O terço e os 4 meses só contam para a retenção da caução. */
    if (comCaucao && antesDoTerco) {
      falta = true;
      avisos.push({
        tom: "aviso",
        texto: inteira
          ? `Antes de cumprido um terço do prazo, a ${dia(terco)}: a caução inteira, ${euros(c.caucao)}, pode ficar `
            + "retida, uma só vez (10.2 do contrato; 10.3 do regulamento)."
          : `Antes de cumprido um terço do prazo, a ${dia(terco)}: metade da caução, ${euros(c.caucao / 2)}, pode `
            + "ficar retida, uma só vez (10.2 do contrato; 10.3 do regulamento).",
      });
    } else if (comCaucao && sai && (sai < terco) !== (sai < quatro)) {
      /* Nunca com empresa nem no texto novo: o 10.2 deles só fala do terço (`fimDosQuatroMesesDe`). */
      falta = true;
      avisos.push({
        tom: "aviso",
        texto: `O 10.2 diz 4 meses (até ${dia(quatro)}) e o 10.1 e o 10.3 do regulamento um terço do prazo, que neste `
          + `contrato acaba a ${dia(terco)}: os textos não concordam sobre esta saída, e a retenção de metade fica `
          + "à decisão da gestão.",
      });
    }
    if (falta) avisos.push({ tom: "aviso", texto: advertenciaDoQuarto(textos) });
    return avisos;
  }

  // Casa inteira.
  const antecedencia = antecedenciaDaCasa(c);
  avisos.push({
    tom: "neutro",
    /* Com empresa, o 13.5 é outro: assina quem a obriga, e os titulares da app
       são os residentes, que não são partes (21.2) nem a casa é morada de
       família de ninguém que arrende. */
    texto: textos.empresa
      ? "A denúncia é da Arrendatária, a empresa: comunica-se por escrito assinado por quem tenha poderes para a "
        + "obrigar, por carta registada com aviso de receção ou entregue em mão (13.5 e 16.2), com "
        + `${antecedencia} dias de antecedência, e produz efeito no fim de um mês (13.1 e 13.2). Os Residentes não a `
        + "representam: uma comunicação feita por eles, ou entregue a eles, não vale (16.6)."
      : `A denúncia comunica-se por escrito assinado${pelosArrendatarios(textos.titulares)}, por `
        + "carta registada com aviso de receção ou entregue em mão (13.5 e 16.2), com "
        + `${antecedencia} dias de antecedência, e produz efeito no fim de um mês (13.1 e 13.2). Sendo a casa a morada `
        + "de família, carece do consentimento dos dois cônjuges (13.5).",
  });
  if (meio === "email") {
    avisos.push({
      tom: "aviso",
      texto: "Na casa inteira, a denúncia não pode ser feita por email nem por mensagem (16.2): peça-a por carta "
        + "registada ou em mão.",
    });
  }
  if (textos.empresa) {
    avisos.push({
      tom: "neutro",
      texto: "A saída dos Residentes, de algum ou de todos, não faz cessar o contrato (13.5 e 21.8): aqui termina-se "
        + "o contrato da empresa.",
    });
  } else if (textos.titulares > 1) {
    const muitos = textos.titulares > 2;
    avisos.push({
      tom: "neutro",
      texto: `Se só um dos arrendatários sai, o contrato continua com ${muitos ? "os outros" : "o outro"} (13.6). Isso a `
        + `app ainda não regista: aqui termina-se o contrato ${muitos ? "de todos" : "dos dois"}.`,
    });
  }
  if (comunicadaEm && efeitoEm) {
    if (comunicadaEm < terco) {
      avisos.push({
        tom: "aviso",
        texto: `Comunicada antes de cumprido um terço do prazo (a ${dia(terco)}): sem acordo escrito, o contrato só `
          + `cessa no fim do mês em que caem ${antecedencia} dias contados desse dia, e as rendas são devidas até lá, `
          + "menos as de um novo arrendamento do mesmo período (13.4).",
      });
    } else {
      /* Nunca para lá do prazo: o contrato caduca no termo, e depois dele não
         há renda devida. */
      const semCorte = somarDias(comunicadaEm, antecedencia);
      const limite = semCorte > c.fim ? c.fim : semCorte;
      const emFalta = diasDe(efeitoEm, limite);
      if (emFalta > 0) {
        const valor = Math.round((c.rendaHabitacional * 12 / 365) * emFalta * 100) / 100;
        avisos.push({
          tom: "aviso",
          texto: `Sem os ${antecedencia} dias de pré-aviso: são devidas as rendas dos ${emFalta} dias em falta, até `
            + `${dia(limite)}, cerca de ${euros(valor)}`
            /* O 13.3 do modelo com empresa não tem as excepções do de pessoas. */
            + (textos.empresa
              ? " (13.3)."
              : ", a não ser que a saída resulte de desemprego involuntário, incapacidade permanente ou morte (13.3)."),
        });
      }
    }
  }
  return avisos;
}

/* --- As palavras ---------------------------------------------------------------------- */

/** Se o que um campo de data deu é um dia ("AAAA-MM-DD"), e não vazio. */
export const eDia = (x: string) => DIA.test(x);

export const MEIOS_DA_COMUNICACAO: Record<MeioDaComunicacao, string> = {
  email: "Email",
  "carta-registada": "Carta registada",
  "em-mao": "Em mão",
  outro: "Outro",
};

/** Onde está a regra do dia proposto, para a dica do campo: "10.4 do
 *  regulamento", "13.1 e 13.2". `null` quando a app não propõe. */
export function baseDoDiaProposto(textos: TextosDoContrato, forma: FormaDaCessacao): string | null {
  if (forma === "caducidade") return textos.tipo === "quarto" ? "2.3 e 2.4" : "2.2";
  if (!conhecemosAsRegras(textos)) return null;
  if (forma === "denuncia") return textos.tipo === "quarto" ? "10.4 do regulamento" : "13.1, 13.2 e 13.4";
  if (forma === "resolucao") return textos.tipo === "quarto" ? "art. 1087.º do Código Civil" : "14.6";
  return null;
}

/* --- O que se escreve na folha ---------------------------------------------------------- */

/** O que a folha "Terminar contrato" tem escrito: as datas como o campo as dá
 *  ("AAAA-MM-DD", ou vazio), e o resto como se escolheu. */
export type CessacaoEscrita = {
  forma: FormaDaCessacao | null;
  comunicadaEm: string;
  meio: MeioDaComunicacao | null;
  efeitoEm: string;
  nota: string;
};

export type CampoDaCessacao = "forma" | "comunicadaEm" | "efeitoEm" | "nota";

/** O que se grava: a forma, a comunicação (nenhuma na caducidade), o dia de
 *  efeito e a nota. **Um dia de efeito antes do início guarda-se como a véspera
 *  dele**: o contrato não chega a começar, que é como a base o lê
 *  (`chegouAVigorar`), e o dia que se escreveu não tem outro sentido. */
export type CessacaoLida = {
  forma: FormaDaCessacao;
  comunicadaEm?: string;
  meio?: MeioDaComunicacao;
  efeitoEm: string;
  nota?: string;
};

/** Até quantos caracteres vai a nota, como na base. */
export const NOTA_MAXIMA = 1000;

/** O dia que a caducidade grava, e o que o campo mostra: o fim do prazo. */
export const efeitoDaCaducidade = (c: Pick<Contrato, "fim">) => c.fim;

/** A leitura do que se escreveu, com a razão de cada campo que não passa, nas
 *  palavras da base (`privado.terminar_contrato`), que as volta a conferir. Só
 *  há `lida` sem erros. */
export function lerCessacao(
  c: Pick<Contrato, "inicio" | "fim" | "liquidacao">,
  e: CessacaoEscrita,
  hoje: string,
  dia: (iso: string) => string,
): { lida?: CessacaoLida; erros: Partial<Record<CampoDaCessacao, string>> } {
  const erros: Partial<Record<CampoDaCessacao, string>> = {};
  if (!e.forma) erros.forma = "Escolha como acaba o contrato.";
  /* Com a caução liquidada, um fim mais cedo deixava fora do contrato as rendas
     que a liquidação pôs nela (`terminar_contrato`, com as mesmas palavras).
     Não renovar não muda o último dia. */
  else if (c.liquidacao && e.forma !== "caducidade") {
    erros.forma = "A caução deste contrato já está liquidada: desfaça primeiro a liquidação.";
  }
  const forma = e.forma;
  const comComunicacao = forma !== null && forma !== "caducidade";
  const acordo = forma === "revogacao";

  if (comComunicacao) {
    if (!DIA.test(e.comunicadaEm)) {
      erros.comunicadaEm = acordo ? "Escreva o dia em que se assinou o acordo." : "Escreva o dia em que a comunicação chegou.";
    } else if (e.comunicadaEm > hoje) {
      erros.comunicadaEm = acordo
        ? "O acordo não pode ter sido assinado depois de hoje."
        : "A comunicação não pode ter chegado depois de hoje.";
    }
  }

  const efeito = forma === "caducidade" ? efeitoDaCaducidade(c) : e.efeitoEm;
  if (forma && forma !== "caducidade") {
    if (!DIA.test(efeito)) erros.efeitoEm = "Escreva o dia em que o contrato acaba.";
    else if (efeito > c.fim) erros.efeitoEm = `O contrato não pode acabar depois do prazo, a ${dia(c.fim)}.`;
    /* Um contrato que já começou não acaba antes do início: um ano trocado
       anulava-o sem volta, com as rendas recebidas fora das contas. */
    else if (efeito < c.inicio && c.inicio <= hoje) {
      erros.efeitoEm = `O contrato já começou, a ${dia(c.inicio)}: não pode acabar antes disso.`;
    }
    /* Uma denúncia ou uma resolução não produzem efeito antes de chegarem; um
       acordo pode dizer que o inquilino já saiu. */
    else if (!acordo && !erros.comunicadaEm && DIA.test(e.comunicadaEm) && efeito < e.comunicadaEm) {
      erros.efeitoEm = `O contrato não pode acabar antes de a comunicação chegar, a ${dia(e.comunicadaEm)}.`;
    }
  }

  const nota = e.nota.trim();
  if (nota.length > NOTA_MAXIMA) erros.nota = `A nota vai até ${NOTA_MAXIMA} caracteres.`;

  if (!forma || Object.keys(erros).length > 0) return { erros };
  const vespera = somarDias(c.inicio, -1);
  return {
    erros,
    lida: {
      forma,
      ...(comComunicacao ? { comunicadaEm: e.comunicadaEm } : {}),
      ...(comComunicacao && e.meio ? { meio: e.meio } : {}),
      efeitoEm: efeito < c.inicio ? vespera : efeito,
      ...(nota ? { nota } : {}),
    },
  };
}

/** A partir de quantos dias antes do fim do prazo a ficha do contrato pergunta
 *  se se renova ou se deixa acabar: as notas para revisão jurídica pedem o
 *  aviso a 120 dias (§5), e a lista continua a pôr "A terminar" nos 60. */
export const AVISO_DO_TERMO_EM_DIAS = 120;

/* --- O que o residente lê para sair -------------------------------------------------- */

/** As regras para sair, contadas para hoje, que o residente lê em "Sair da casa"
 *  (caderno, secção 6). Com uma empresa arrendatária, só que a saída se combina
 *  com ela e com a gestão. Sem empresa: no quarto, até quando avisar para sair no fim do mês
 *  seguinte (10.4 e 14.2 do regulamento); na casa inteira, a forma da denúncia e
 *  a antecedência, contada do dia em que a denúncia chega (13.1, 13.2, 13.5 e
 *  16.2). Com um modelo próprio, só que as regras estão no contrato. **Não
 *  regista nada**: a cessação regista-a a gestão, que confirma a recepção.
 *  `porEmail` diz se o aviso vale por email (no quarto), para a página oferecer
 *  escrevê-lo.
 *
 *  **Um importado lê-se como um modelo próprio**, deste lado: foi escrito fora
 *  da app, e as cláusulas da Hooses — o número de cada uma, o "não se renova
 *  sozinho" — podem não ser as do papel que a pessoa assinou (um contrato
 *  português renova-se muitas vezes sozinho, art. 1096.º do Código Civil). A
 *  folha da gestão propõe-lhas com a ressalva (`avisosDaCessacao`); ao
 *  residente não se afirma o que o contrato dele pode não dizer. */
export function regrasParaSair(
  c: Pick<Contrato, "inicio" | "fim">,
  textos: TextosDoContrato,
  hoje: string,
  dia: (iso: string) => string,
): { frases: string[]; porEmail: boolean; sairA: string | null; semAviso: boolean } {
  /* Com uma empresa arrendatária, quem lê é um residente que ela indicou: não é
     parte do contrato, não o pode denunciar, e a saída dele não o faz cessar
     (18.2 e 18.7 do quarto; 13.5, 21.2 e 21.8 da casa inteira). A caução é da
     empresa (15.3, e 18.4 no quarto). Não se lhe propõe dia, pré-aviso nem
     caução: a saída combina-se com a empresa e com a gestão (decisão 8 do
     caderno da empresa arrendatária). Vale também num modelo próprio ou num
     importado, que a lei diz o mesmo de quem não é parte. */
  if (textos.empresa) {
    return {
      frases: [
        "O contrato é da empresa que o assinou: só ela o pode terminar, e a sua saída não o faz acabar.",
        "Para sair, combine com a empresa e com a gestão o dia em que sai, a entrega das chaves e a vistoria.",
      ],
      porEmail: false,
      sairA: null,
      semAviso: false,
    };
  }
  if (!conhecemosAsRegras(textos) || textos.importado) {
    return {
      frases: [textos.importado
        ? "As regras para sair estão no contrato que assinou, que está nos seus Documentos. Se tiver dúvidas, "
          + "escreva à gestão."
        : "As regras para sair estão no seu contrato. Se tiver dúvidas, escreva à gestão."],
      porEmail: false,
      sairA: null,
      semAviso: false,
    };
  }
  const proposto = diaDeEfeitoProposto(c, textos, "denuncia", hoje);
  const terco = fimDoTerco(c);
  const frases: string[] = [];
  const noFim = proposto === c.fim;
  if (textos.tipo === "quarto") {
    if (noFim) {
      frases.push(`O contrato acaba a ${dia(c.fim)} e não se renova sozinho (2.3 e 2.4): para sair nesse dia, não `
        + "precisa de avisar.");
    } else if (proposto) {
      frases.push(`Para sair a ${dia(proposto)}, avise a gestão até ${dia(ultimoDiaDoMes(hoje))}, por escrito e por `
        + "email. O aviso conta do dia em que chega, e a gestão confirma que o recebeu em 2 dias úteis (14.2 do "
        + "regulamento); produz efeito no último dia do mês seguinte (10.4 do regulamento).");
    }
    frases.push("A renda do mês em que sai paga-se por inteiro (2.7 do regulamento).");
    if (hoje < terco) {
      frases.push(reteATotalidade(textos)
        ? `Saindo antes de ${dia(terco)}, quando se cumpre um terço do prazo, a caução pode ficar retida por inteiro; `
          + "depois disso, sem o pré-aviso, metade dela (10.2 do contrato; 10.3 e 10.4 do regulamento)."
        : `Saindo antes de ${dia(terco)}, quando se cumpre um terço do prazo, ou sem o pré-aviso, metade da `
          + "caução pode ficar retida (10.2 do contrato; 10.3 do regulamento).");
    }
    return { frases, porEmail: true, sairA: proposto, semAviso: noFim };
  }
  const antecedencia = antecedenciaDaCasa(c);
  frases.push("A denúncia faz-se por escrito e assinada"
    + `${pelosArrendatarios(textos.titulares)}, por carta registada com aviso de receção ou `
    + "entregue em mão, e nunca por email ou mensagem (13.5 e 16.2).");
  if (noFim) {
    frases.push(`O contrato acaba a ${dia(c.fim)} e não se renova sozinho (2.2): para sair nesse dia, não precisa de `
      + "denunciar.");
  } else if (proposto) {
    /* Pela recepção, e não pelo envio: uma carta registada enviada hoje chega
       noutro dia, e a antecedência conta-se de quando chega (16.3; art. 224.º
       do Código Civil). Qualquer recepção até `ate` dá o mesmo fim de mês, e
       `ate` nunca é antes de hoje: o proposto é pelo menos hoje (ou o fim do
       terço) mais a antecedência. */
    const ate = somarDias(proposto, -antecedencia);
    const seguinte = ultimoDiaDoMes(somarDias(proposto, 1));
    const depois = seguinte > c.fim
      ? `no fim do prazo, a ${dia(c.fim)}`
      : "só no fim do mês seguinte";
    frases.push(`Precisa de ${antecedencia} dias de antecedência, contados do dia em que a denúncia chega ao `
      + `senhorio, e produz efeito no fim de um mês (13.1 e 13.2): recebida até ${dia(ate)}, o contrato acaba a `
      + `${dia(proposto)}; recebida depois, ${depois}.`);
  }
  if (hoje < terco) {
    frases.push(`Antes de cumprido um terço do prazo, a ${dia(terco)}, a antecedência conta-se a partir desse dia (13.4).`);
  }
  return { frases, porEmail: false, sairA: proposto, semAviso: noFim };
}
