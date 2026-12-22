import type { Contrato, Dano } from "../dados/seed";
import { fimEfectivo } from "../dados/seed";
import type { LinhaDeContrato } from "../gestao/dados";
import { dia } from "../gestao/quartos";
import { euros } from "../lib/formato";
import { eFicheiroDeContrato } from "../lib/tiposDeFicheiro";
import { eurosParaEscrever } from "../contratacao/preparacao";
import { eDia } from "../contratos/cessacao";
import type { TextosDoContrato } from "../contratos/cessacao";
import { baseDoDano, podeRegistarASaida, totalDosDanos } from "../contratos/saida";
import type { DanoEscrito, SaidaEscrita } from "../contratos/saida";

/** As palavras e as contas da secção "A saída" da ficha do contrato e da folha
 *  dela (`SaidaDoContrato.tsx`), à parte do componente para se poderem ensaiar
 *  sem o React e para a página saber, pela mesma regra, se a secção aparece.
 *  As regras do que se grava são as do núcleo (`contratos/saida.ts`); aqui fica
 *  só o que o ecrã diz delas. */

const cent = (v: number) => Math.round(v * 100);

/** Se a ficha do contrato mostra a secção "A saída": sempre que há uma saída
 *  registada; sem ela, quando a base a deixa registar (`podeRegistarASaida`),
 *  menos num contrato que outro renova — quem lá mora continua, e a caução passa
 *  para o contrato novo — e num cuja caução já voltou, que está arrumado: um
 *  "Registar a saída" em cada contrato antigo era uma lista de dívidas que não
 *  existem. Numa caução liquidada sem saída que ainda não fechou, a secção
 *  aparece, mas sem "Registar a saída", que a base recusa com a liquidação em
 *  vigor: diz que se desfaz primeiro a liquidação (`SaidaDoContrato`). */
export function mostraASaida(
  linha: Pick<LinhaDeContrato, "contrato" | "renovadoPor" | "caucao">,
  hoje: string,
): boolean {
  if (linha.contrato.saida) return true;
  return podeRegistarASaida(linha.contrato, hoje) && !linha.renovadoPor && linha.caucao !== "devolvida";
}

/** O que a folha abre: a saída que lá está, para a mudar, ou uma nova. Numa
 *  nova, as chaves propõem-se no último dia do contrato quando ele já passou, e
 *  hoje quando não: é o dia em que quase sempre se entregam, e o campo diz-se
 *  logo por cima. O resto fica em branco, e todas as chaves vieram até se dizer
 *  o contrário. */
export function saidaEscrita(c: Pick<Contrato, "fim" | "terminaEm" | "saida">, hoje: string): SaidaEscrita {
  const s = c.saida;
  if (s) {
    return {
      chavesEm: s.chavesEm,
      chavesTodas: s.chavesTodas,
      vistoriaEm: s.vistoriaEm ?? "",
      presentes: s.presentes ?? "",
      danos: s.danos.map(danoEscrito),
      nota: s.nota ?? "",
    };
  }
  const fim = fimEfectivo(c);
  return { chavesEm: fim < hoje ? fim : hoje, chavesTodas: true, vistoriaEm: "", presentes: "", danos: [], nota: "" };
}

/** Um dano como a folha o escreve: o valor em texto, como o campo o mostra. */
export const danoEscrito = (d: Dano): DanoEscrito => ({ ...d, valor: eurosParaEscrever(d.valor) });

/* Um id para um dano novo, único na lista da folha: a base guarda os danos como
   vieram, e o id só serve para a folha saber de que dano é cada campo. */
let contador = 0;
export const novoIdDoDano = () => `d${Date.now().toString(36)}${(contador++).toString(36)}`;

/** O valor que as regras dão a um dano do recheio ou do tarifário: o de
 *  referência com o acréscimo, ou a mão de obra com o valor do artigo. `null`
 *  num dano escrito à mão, que não tem proposta. */
export function valorProposto(d: Pick<Dano, "origem" | "referencia" | "acrescimo" | "soma">): number | null {
  if (d.origem === "mao" || d.referencia === undefined) return null;
  if (d.origem === "recheio") return Math.round(d.referencia * (100 + (d.acrescimo ?? 0))) / 100;
  return (cent(d.referencia) + cent(d.soma?.valor ?? 0)) / 100;
}

const percento = (n: number) => `${n} %`;

/** De onde vem o valor de um dano, na lista da secção: "Recheio, 150,00 € +
 *  20 %", "Tarifário, 25,00 € + Fechadura de quarto (30,00 €)", "À mão". Um
 *  valor que o gestor mudou diz-se, para a conta de cima não parecer errada. */
export function deOndeVem(d: Pick<Dano, "origem" | "referencia" | "acrescimo" | "soma" | "valor">): string {
  if (d.origem === "mao" || d.referencia === undefined) return "À mão";
  const proposto = valorProposto(d);
  const acertado = proposto !== null && cent(proposto) !== cent(d.valor) ? " · valor acertado" : "";
  if (d.origem === "recheio") {
    return `Recheio, ${euros(d.referencia)}${d.acrescimo ? ` + ${percento(d.acrescimo)}` : ""}${acertado}`;
  }
  const soma = d.soma ? ` + ${d.soma.artigo} (${euros(d.soma.valor)})` : "";
  return `Tarifário, ${euros(d.referencia)}${soma}${acertado}`;
}

/** A dica do campo do valor de um dano, na folha: a conta das regras e de onde
 *  vem, com a cláusula quando o regulamento é o da Hooses (`baseDoDano`). */
export function dicaDoValor(
  d: Pick<Dano, "origem" | "referencia" | "acrescimo" | "soma">,
  textos: TextosDoContrato,
): string {
  const base = baseDoDano(d, textos);
  const fonte = base ? ` (${base})` : "";
  if (d.origem === "mao" || d.referencia === undefined) {
    return `O que custar a repor ou a reparar, com a factura${fonte}.`;
  }
  const proposto = valorProposto(d) ?? d.referencia;
  if (d.origem === "recheio") {
    return d.acrescimo
      ? `Valor de referência ${euros(d.referencia)}, mais ${percento(d.acrescimo)}: ${euros(proposto)}${fonte}.`
      : `Valor de referência ${euros(d.referencia)}, sem acréscimo${fonte}.`;
  }
  return d.soma
    ? `Mão de obra ${euros(d.referencia)}, mais «${d.soma.artigo}», ${euros(d.soma.valor)}: ${euros(proposto)}${fonte}.`
    : `Valor do tarifário: ${euros(d.referencia)}${fonte}.`;
}

/** As regras dos danos, por baixo da lista da folha. **Só com o regulamento da
 *  Hooses** se citam cláusulas: no quarto, o recheio com os 20 % (10.5 e 11.1),
 *  sem a inflação, que a app não sabe, e o não previsto pela factura (11.8); na
 *  casa inteira, sem os 20 % (7.4 e 8.2), cada valor justificado por escrito
 *  (8.5) e o não previsto pela factura (8.7); e, nos dois, só o valor mais alto
 *  quando o mesmo dano pede reparação e substituição (11.6, 8.6). Com um
 *  regulamento próprio, a app não conhece as regras, e di-lo. */
export function notasDosDanos(textos: TextosDoContrato): string[] {
  if (!textos.regulamentoDaHooses) {
    return [
      "O regulamento desta casa não é o da Hooses, e a app não conhece as regras dele: propõe o valor de referência do "
        + "recheio e do tarifário, sem acréscimo. Acerte cada valor pelo que o regulamento disser.",
    ];
  }
  if (textos.tipo === "quarto") {
    return [
      "Um artigo do recheio vale o valor de referência mais 20 % (10.5 e 11.1 do regulamento). A app não lhe soma a "
        + "inflação desde a compra, que não sabe: acerte o valor quando a souber. O que não está no recheio nem no "
        + "tarifário vale o que custar, com a factura (11.8).",
      "Quando o mesmo dano pede limpeza ou reparação e também a substituição, conta só o valor mais alto, e não os "
        + "dois (11.6 do regulamento).",
    ];
  }
  return [
    "Um artigo do recheio vale o valor de referência, sem os 20 % do regulamento de quarto (7.4 e 8.2 do "
      + "regulamento), e cada valor justifica-se por escrito, com o orçamento ou a factura (8.5). A app não lhe soma a "
      + "inflação desde a compra, que não sabe. O que não está previsto vale o que custar, com a factura (8.7).",
    "Quando o mesmo dano pede limpeza ou reparação e também a substituição, conta só o valor mais alto, e não os "
      + "dois (8.6 do regulamento).",
  ];
}

/** Uma saída antes do dia de efeito não o muda: a renda é devida até lá (10.4
 *  do regulamento de quarto, 13.3 do contrato de casa inteira). Com um texto
 *  próprio, diz-se só o que a app faz, sem a regra que não conhece. `null`
 *  quando as chaves vieram no último dia ou depois. */
export function notaDaSaidaAntesDoFim(
  c: Pick<Contrato, "fim" | "terminaEm">,
  chavesEm: string,
  textos: TextosDoContrato,
): string | null {
  const fim = fimEfectivo(c);
  if (!eDia(chavesEm) || chavesEm >= fim) return null;
  const base = textos.tipo === "quarto"
    ? (textos.regulamentoDaHooses ? "10.4 do regulamento" : null)
    : (textos.contratoDaHooses ? "13.3 do contrato" : null);
  const comeco = `As chaves vieram antes de o contrato acabar, a ${dia(fim)}: o contrato continua a acabar nesse dia`;
  return base ? `${comeco}, e a renda é devida até lá (${base}).` : `${comeco}.`;
}

/** O que falta, na secção de um contrato sem saída registada. */
export function fraseDoQueFalta(c: Pick<Contrato, "fim" | "terminaEm" | "caucao">, hoje: string): string {
  const fim = fimEfectivo(c);
  if (fim >= hoje) {
    return `O contrato acaba ${fim === hoje ? "hoje" : `a ${dia(fim)}`}. Quando as chaves forem entregues, registe aqui `
      + "a saída e a vistoria.";
  }
  return `O contrato acabou a ${dia(fim)}. Falta registar a entrega das chaves e a vistoria`
    + `${c.caucao > 0 ? ". A caução pode acertar-se sem isso." : "."}`;
}

/** "Nenhum", "1 dano · 180,00 €", "3 danos · 230,00 €". */
export function textoDosDanos(danos: readonly Pick<Dano, "valor">[]): string {
  if (danos.length === 0) return "Nenhum";
  return `${danos.length === 1 ? "1 dano" : `${danos.length} danos`} · ${euros(totalDosDanos(danos))}`;
}

/** A frase que a secção mostra depois de gravar. */
export function fraseDaSaida(
  lida: { chavesEm: string; danos: readonly Pick<Dano, "valor">[] },
  { mudada, autoTirado }: { mudada: boolean; autoTirado: boolean },
): string {
  const n = lida.danos.length;
  const danos = n === 0 ? "sem danos" : `${n === 1 ? "um dano" : `${n} danos`}, ${euros(totalDosDanos(lida.danos))}`;
  return `${mudada ? "Saída mudada" : "Saída registada"}: as chaves entregues a ${dia(lida.chavesEm)}, ${danos}.`
    + `${autoTirado ? " O auto da vistoria foi tirado." : ""}`;
}

/** O que o contentor dos ficheiros aceita: até 25 MB (`file_size_limit` do
 *  contentor `contratos`), em PDF ou em fotografia. */
const MAXIMO_DO_AUTO = 25 * 1024 * 1024;

/** O auto escolhido, ou porque não serve. Um tipo que o browser diz, ou, quando
 *  não diz, a extensão do nome, como no contrato importado. */
export function problemaDoAuto(f: File): string | null {
  if (f.size === 0) return "O ficheiro está vazio. Escolha o PDF ou a fotografia do auto.";
  if (!eFicheiroDeContrato(f)) return "O auto tem de ser um PDF ou uma fotografia em JPEG, PNG, WebP ou HEIC.";
  if (f.size > MAXIMO_DO_AUTO) return "O auto vai até 25 MB.";
  return null;
}
