import type { Casa, EspacoSemCasa, Regime } from "../dados/seed";
import {
  CONJUNTO_TIPICO_DE_ESPACOS, NOME_DA_CASA_INTEIRA, TIPOS_DE_ESPACO, moradaCompleta, quartosDaTipologia,
  totalMensal,
} from "../dados/seed";
import { limiteEmPalavras } from "../dados/zonas";
import { textoDosBlocos } from "../gestao/casas";
import { lerCondicoes } from "../contratacao/preparacao";
import {
  codigoPostalEscrito, ibanEscrito, problemaDaConta, problemaDoPreco, problemaDosDadosDaCasa,
} from "./operacoes";
import type { DadosDaCasa, DadosDoProprietario, PedidoDeCasa, PedidoDeQuarto, PrecoDaUnidade } from "./operacoes";
import { emFaltaNoProprietario, lerProprietarioEscrito } from "../componentes/escritaDaCasa";
import type { ProprietarioEscrito } from "../componentes/escritaDaCasa";

/** O que o gestor escreve no "Nova casa", lido dos campos e dito por palavras
 *  quando não serve (caderno `2026-10-07-casa-configuravel.md`, secção 2).
 *
 *  É o irmão de `contratacao/preparacao.ts`, pela mesma razão: o pop-up
 *  (`componentes/FolhaDaNovaCasa.tsx`) só ordena os passos e desenha, e o que
 *  se lê, o que está mal e o pedido que vai à loja vivem aqui, onde um script
 *  os prova sem desenhar nada — e onde um ficheiro de componentes não perde o
 *  recarregamento rápido por exportar funções.
 *
 *  **Os campos guardam texto**, como os do "Novo contrato": "1 2" a caminho de
 *  "1 200" e "2830" a caminho de "2830-000" são valores a meio, e não erros.
 *
 *  **As razões são as da loja, palavra por palavra.** A loja das casas tem uma
 *  leitura por passo (`problemaDosDadosDaCasa`, `problemaDoProprietario`,
 *  `problemaDaConta`…), que dá a primeira coisa que está mal; um pop-up quer o
 *  erro junto do campo. Pergunta-se então campo a campo: os outros vão com um
 *  valor que a loja aceita, e o que ela recusar é daquele campo. Assim a frase
 *  junto ao campo é a mesma que a loja daria ao recusar, e a regra vive num
 *  sítio só. As rubricas dizem-se com as palavras do "Novo contrato"
 *  (`lerCondicoes`), para o mesmo engano se dizer da mesma maneira nos dois
 *  pop-ups. */

/* --- A casa ---------------------------------------------------------------------- */

/** O passo "A casa", como está escrito. O regime é uma escolha e não texto: não
 *  há regime a meio. Começa por quartos, que é o normal. */
export type CasaEscrita = { [K in keyof DadosDaCasa]: string } & { regime: Regime };

export type CampoDaCasa = keyof DadosDaCasa;

/** Os campos do passo, pela ordem por que aparecem na folha. */
export const CAMPOS_DA_CASA: readonly CampoDaCasa[] = [
  "nome", "morada", "codigoPostal", "localidade", "concelho", "distrito", "tipologia",
];

export const CASA_VAZIA: CasaEscrita = {
  nome: "", morada: "", codigoPostal: "", localidade: "", concelho: "", distrito: "", tipologia: "", regime: "quartos",
};

/* Dados que a loja aceita, para perguntar por um campo de cada vez. O nome só se
   compara com as outras casas quando é ele o perguntado. */
const CASA_ACEITE: DadosDaCasa = {
  nome: "Casa", morada: "Rua", codigoPostal: "1000-000", localidade: "Localidade", concelho: "Concelho",
  distrito: "Distrito", tipologia: "T1",
};

/** O erro de cada campo do passo "A casa", com as palavras da loja. `outras`
 *  são as casas com que o nome não pode coincidir — todas as da junção. */
export function errosDaCasa(casa: CasaEscrita, outras: readonly Casa[]): Partial<Record<CampoDaCasa, string>> {
  const erros: Partial<Record<CampoDaCasa, string>> = {};
  for (const campo of CAMPOS_DA_CASA) {
    const problema = problemaDosDadosDaCasa({ ...CASA_ACEITE, [campo]: casa[campo] }, campo === "nome" ? outras : []);
    if (problema) erros[campo] = problema;
  }
  return erros;
}

/** Os dados da casa como a loja os quer, já com o código postal e a tipologia
 *  arrumados — os mesmos que ela vai guardar —, para o passo de rever. */
export function dadosDaCasaEscrita(casa: CasaEscrita): DadosDaCasa {
  return {
    nome: casa.nome.trim(), morada: casa.morada.trim(),
    codigoPostal: codigoPostalEscrito(casa.codigoPostal.trim()) ?? casa.codigoPostal.trim(),
    localidade: casa.localidade.trim(), concelho: casa.concelho.trim(), distrito: casa.distrito.trim(),
    tipologia: casa.tipologia.trim().toUpperCase(),
  };
}

/** "Rua Nova 5, 2.º esq., 2800-100 Almada": a morada como o contrato a vai
 *  escrever (`moradaCompleta`), para se conferir antes de criar. */
export const moradaDaCasaEscrita = (casa: CasaEscrita) => moradaCompleta(dadosDaCasaEscrita(casa));

/* --- Os preços -------------------------------------------------------------------- */

/** O preço pedido por uma unidade, como está escrito: as três rubricas. O
 *  plafond é a provisão (caderno das contas do excedente, decisão 1), e não se
 *  escreve. */
export type PrecoEscrito = { [K in keyof Required<PrecoDaUnidade>]: string };
export type CampoDoPreco = keyof PrecoEscrito;

export const CAMPOS_DO_PRECO: readonly CampoDoPreco[] = [
  "rendaHabitacional", "provisaoDeConsumos", "taxaDeServicos",
];

export const PRECO_VAZIO: PrecoEscrito = {
  rendaHabitacional: "", provisaoDeConsumos: "", taxaDeServicos: "",
};

/** Muda um campo do preço. */
export function comPreco(preco: PrecoEscrito, campo: CampoDoPreco, valor: string): PrecoEscrito {
  return { ...preco, [campo]: valor };
}

/** O que os campos de um preço dizem: o preço, quando todos servem, o total da
 *  mensalidade, quando as três rubricas se lêem, e o erro de cada campo. */
export type LeituraDoPreco = {
  preco?: Required<PrecoDaUnidade>;
  total?: number;
  erros: Partial<Record<CampoDoPreco, string>>;
};

export function lerPrecoEscrito(p: PrecoEscrito): LeituraDoPreco {
  /* As rubricas pelas palavras do "Novo contrato": as datas e a caução vão com
     valores que servem, e só os erros das rubricas se aproveitam. */
  const condicoes = lerCondicoes({
    inicio: "2026-01-01", duracaoMeses: "12", caucao: "0", anexarCertificadoEnergetico: false, motivoDoPrazo: "",
    rendaHabitacional: p.rendaHabitacional, provisaoDeConsumos: p.provisaoDeConsumos, taxaDeServicos: p.taxaDeServicos,
  });
  const erros: LeituraDoPreco["erros"] = {
    ...(condicoes.erros.rendaHabitacional ? { rendaHabitacional: condicoes.erros.rendaHabitacional } : {}),
    ...(condicoes.erros.provisaoDeConsumos ? { provisaoDeConsumos: condicoes.erros.provisaoDeConsumos } : {}),
    ...(condicoes.erros.taxaDeServicos ? { taxaDeServicos: condicoes.erros.taxaDeServicos } : {}),
  };
  const rubricas = condicoes.rubricas;
  if (!rubricas || Object.keys(erros).length > 0) {
    return { erros, total: rubricas && totalMensal(rubricas) };
  }
  const preco = { ...rubricas };
  /* A loja volta a ler, e o que ela recusar — não devia haver nada, que os
     campos já não deixam passar um valor negativo — diz-se na renda. */
  const problema = problemaDoPreco(preco);
  if (problema) return { erros: { rendaHabitacional: problema }, total: totalMensal(rubricas) };
  return { preco, total: totalMensal(rubricas), erros };
}

/* --- Os quartos ------------------------------------------------------------------- */

/** Um quarto como está escrito: o nome e o preço. Os atributos (a área, a cama…)
 *  não entram no "Nova casa": completam-se na ficha, quando alguém lá for com a
 *  fita métrica. */
export type QuartoEscrito = { nome: string } & PrecoEscrito;

/** Mais do que isto é um engano no teclado, e não uma casa: um campo de "120"
 *  desenhava cento e vinte quartos para preencher. */
export const MAXIMO_DE_QUARTOS = 30;

const NUMERO_DO_QUARTO = /^Quarto (\d+)$/i;

/* O nome que se propõe ao quarto seguinte: o número a seguir ao maior dos que
   se chamam "Quarto N", ou ao número de quartos — a mesma conta da loja
   (`nomeDoProximoQuarto`), aqui sobre o que está escrito. */
function proximoNome(quartos: readonly QuartoEscrito[]): string {
  const numeros = quartos.map((q) => NUMERO_DO_QUARTO.exec(q.nome.trim())?.[1]).filter(Boolean).map(Number);
  return `Quarto ${Math.max(quartos.length, ...numeros) + 1}`;
}

/** Quantos quartos se propõem para uma tipologia: os dela, o T4 com quatro, e
 *  pelo menos um, que uma casa por quartos sem quartos não existe. É só a
 *  proposta: no Barreiro T4 a sala passou a quarto, e são cinco. */
export function quartosPropostos(tipologia: string): number {
  return Math.min(MAXIMO_DE_QUARTOS, Math.max(1, quartosDaTipologia(tipologia) ?? 1));
}

/* O preço de um quarto, sem o nome. */
const precoDe = (q: QuartoEscrito): PrecoEscrito => ({
  rendaHabitacional: q.rendaHabitacional, provisaoDeConsumos: q.provisaoDeConsumos,
  taxaDeServicos: q.taxaDeServicos,
});

/** Os quartos com outro número. **Os que entram levam o preço do primeiro**,
 *  que é o que mais vezes se repete numa casa, e o nome "Quarto N" seguinte; os
 *  que saem saem do fim. Os que ficam não mudam. */
export function comQuantosQuartos(quartos: readonly QuartoEscrito[], quantos: number): QuartoEscrito[] {
  const n = Math.min(MAXIMO_DE_QUARTOS, Math.max(1, Math.round(quantos)));
  if (n <= quartos.length) return quartos.slice(0, n);
  const modelo: PrecoEscrito = quartos[0] ? precoDe(quartos[0]) : PRECO_VAZIO;
  const novos = [...quartos];
  while (novos.length < n) novos.push({ nome: proximoNome(novos), ...modelo });
  return novos;
}

/** "Aplicar a todos": o preço do primeiro quarto em todos os outros. Os nomes
 *  ficam. */
export function aplicarATodos(quartos: readonly QuartoEscrito[]): QuartoEscrito[] {
  if (quartos.length === 0) return [];
  const preco = precoDe(quartos[0]);
  return quartos.map((q, i) => (i === 0 ? q : { ...q, ...preco }));
}

/** Os erros de um quarto: o nome e os campos do preço. */
export type ErrosDoQuarto = Partial<Record<"nome" | CampoDoPreco, string>>;

const mesmoNome = (a: string, b: string) => a.trim().toLocaleLowerCase("pt-PT") === b.trim().toLocaleLowerCase("pt-PT");

/** Os erros de cada quarto, pela ordem deles, e se há algum.
 *
 *  O nome não pode ficar em branco — a loja dava-lhe um "Quarto N" que o gestor
 *  não escolheu nem viu —, nem repetir outro da casa, nem ser o da unidade de
 *  uma casa inteira. As frases destes dois são as da loja, que recusaria na
 *  mesma ao criar; o repetido marca-se no segundo, que é o que se escreveu
 *  depois. */
export function errosDosQuartos(quartos: readonly QuartoEscrito[]): { erros: ErrosDoQuarto[]; comErros: boolean } {
  const erros = quartos.map((q, i): ErrosDoQuarto => {
    const nome = q.nome.trim();
    const erro: ErrosDoQuarto = { ...lerPrecoEscrito(q).erros };
    if (!nome) erro.nome = "Escreva o nome do quarto, como Quarto 1.";
    else if (mesmoNome(nome, NOME_DA_CASA_INTEIRA)) {
      erro.nome = `"${NOME_DA_CASA_INTEIRA}" é o nome da unidade de uma casa arrendada inteira.`;
    } else if (quartos.slice(0, i).some((outro) => mesmoNome(outro.nome, nome))) {
      erro.nome = `Já há um ${nome} nesta casa. Cada quarto tem o seu nome.`;
    }
    return erro;
  });
  return { erros, comErros: erros.some((e) => Object.keys(e).length > 0) };
}

/** A renda de uma casa inteira, como está escrita. **Só a renda**: a água e a luz
 *  ficam em nome de quem arrenda, e os modelos de casa inteira não têm provisão
 *  de consumos nem taxa de serviços — escrevem só a renda (`VALOR_RENDA`; as
 *  outras duas marcas são só dos modelos de quarto). Uma provisão aqui seguia
 *  para os contratos com o valor da unidade, sem campo no "Novo contrato" e sem
 *  cláusula no modelo. As outras rubricas vão a zero, que quer dizer "não se
 *  cobra". */
export type CasaInteiraEscrita = { rendaHabitacional: string };

export function lerCasaInteira(c: CasaInteiraEscrita): { preco?: Required<PrecoDaUnidade>; erro?: string } {
  const leitura = lerPrecoEscrito({
    rendaHabitacional: c.rendaHabitacional, provisaoDeConsumos: "0", taxaDeServicos: "0",
  });
  return leitura.preco ? { preco: leitura.preco } : { erro: leitura.erros.rendaHabitacional };
}

/* --- Os proprietários --------------------------------------------------------------- */

/* **Um proprietário novo escreve-se como nas folhas da ficha da casa**, com a
   mesma escrita (`componentes/escritaDaCasa.ts`: `ProprietarioEscrito`,
   `lerProprietarioEscrito`) e os mesmos campos (`CamposDoProprietario`). Até 12
   de outubro de 2026 o "Nova casa" tinha a sua, com o estado civil em texto
   livre e a caixa do cônjuge solta dele: deixava criar um solteiro com cônjuge
   que consente, e um "Casado sob o regime…" com maiúscula que a folha "Editar
   proprietário" não sabia partir — e que, guardado sem mexer, apagava o cônjuge.
   Uma escrita só, e o que se cria aqui edita-se lá sem perder nada. */

export { PROPRIETARIO_VAZIO } from "../componentes/escritaDaCasa";
export type { ProprietarioEscrito } from "../componentes/escritaDaCasa";

/** O proprietário novo como a loja o quer, ou `undefined` enquanto algum campo
 *  tiver erro: o que ficou em branco não existe — fica "Por preencher" —, e o
 *  cônjuge só casado num regime que não a separação de bens. */
export const dadosDoProprietarioEscrito = (p: ProprietarioEscrito): DadosDoProprietario | undefined =>
  lerProprietarioEscrito(p).dados;

/** O erro de cada campo do proprietário novo, com as palavras da loja, pelos
 *  nomes dos campos de `CamposDoProprietario` ("nome", "documento.tipo",
 *  "conjuge.nif"…). Vazio quando se pode acrescentar. */
export const errosDoProprietario = (p: ProprietarioEscrito) => lerProprietarioEscrito(p).erros;

/** O que ainda falta a um proprietário novo, do que o contrato pede, pela ordem
 *  da ficha: "o NIF, o documento e a morada". Vazio quando não falta nada. É o
 *  "Por preencher" que a ficha da casa vai mostrar (`emFaltaNoProprietario`),
 *  dito antes de criar. */
export function porPreencherDoProprietario(p: ProprietarioEscrito): string[] {
  const dados = dadosDoProprietarioEscrito(p);
  return dados ? emFaltaNoProprietario(dados) : [];
}

/** Uma lista em frase: "o NIF", "o NIF e a morada", "o NIF, o documento e a
 *  morada". Serve também os nomes do titular da conta. */
export function emFrase(partes: readonly string[]): string {
  if (partes.length <= 1) return partes[0] ?? "";
  return `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}`;
}

/** Um dono da casa nova, pela ordem do contrato: um que a organização já tem,
 *  pelo id, ou um novo, escrito aqui. A `chave` distingue os novos uns dos
 *  outros enquanto a casa não existe — ainda não têm id. */
export type DonoEscrito = { id: string } | { chave: string; novo: ProprietarioEscrito };

/** O titular que a conta da renda propõe: o nome do dono, ou os dos donos
 *  juntos — "António Barros Neves e Helena Soares Neves", como no banco de um
 *  casal. É só a proposta: no Lavradio a conta é só da irmã que trata dela. */
export const titularProposto = (nomes: readonly string[]) => emFrase(nomes.map((n) => n.trim()).filter(Boolean));

/* --- A conta da renda ---------------------------------------------------------------- */

export type ContaEscrita = { iban: string; titular: string };

/* Uma conta que a loja aceita, para perguntar por um campo de cada vez. */
const CONTA_ACEITE: ContaEscrita = { iban: `PT50${"0".repeat(21)}`, titular: "Titular" };

/** O erro do IBAN e o do titular, com as palavras da loja. */
export function errosDaConta(c: ContaEscrita): Partial<Record<keyof ContaEscrita, string>> {
  const iban = problemaDaConta({ ...CONTA_ACEITE, iban: c.iban });
  const titular = problemaDaConta({ ...CONTA_ACEITE, titular: c.titular });
  return { ...(iban ? { iban } : {}), ...(titular ? { titular } : {}) };
}

/** "PT50 0000 0001 1111 1111 1111 1", como a loja o vai guardar. */
export const ibanParaMostrar = (iban: string) => ibanEscrito(iban.trim()) ?? iban.trim();

/* --- Os espaços e equipamentos ------------------------------------------------------- */

/** O conjunto típico da tabela 5.2, que o passo "Espaços" traz marcado. Passa
 *  por aqui porque o pop-up não lê o seed. */
export const ESPACOS_DO_CONJUNTO_TIPICO: readonly EspacoSemCasa[] = CONJUNTO_TIPICO_DE_ESPACOS;

/** A linha de baixo de um espaço do conjunto típico: o que é e como se marca —
 *  "Espaço · 60, 90 ou 120 min", "Equipamento · 120 min · uma utilização por
 *  semana por quarto". As palavras dos blocos são as da ficha da casa
 *  (`textoDosBlocos`) e as do limite as do regulamento (`limiteEmPalavras`). */
export function textoDoEspaco(e: EspacoSemCasa): string {
  const tipo = e.tipo === "equipamento" ? "Equipamento" : "Espaço";
  const blocos = e.reservavel ? textoDosBlocos(e.blocos) : "Não se reserva";
  return [tipo, blocos, e.limite ? limiteEmPalavras(e.limite) : null].filter(Boolean).join(" · ");
}

/** O nome do tipo de espaço, "Cozinha", "Lavandaria". */
export const nomeDoTipoDeEspaco = (e: EspacoSemCasa) => TIPOS_DE_ESPACO.find((t) => t.id === e.tipoDeEspaco)?.nome ?? "";

/* --- O pedido ------------------------------------------------------------------------ */

/** Tudo o que o "Nova casa" tem escrito, passo a passo. Os quartos e a renda da
 *  casa inteira guardam-se os dois, para quem muda o regime e volta atrás não
 *  perder o que escreveu no outro. */
export type NovaCasaEscrita = {
  casa: CasaEscrita;
  quartos: QuartoEscrito[];
  casaInteira: CasaInteiraEscrita;
  donos: DonoEscrito[];
  conta: ContaEscrita;
  /** Os espaços do conjunto típico que vão, pela ordem dele: todos marcados ao
   *  começar, para tirar os que a casa não tem. */
  espacos: boolean[];
};

export const NOVA_CASA_VAZIA: NovaCasaEscrita = {
  casa: CASA_VAZIA,
  quartos: comQuantosQuartos([], 1),
  casaInteira: { rendaHabitacional: "" },
  donos: [],
  conta: { iban: "", titular: "" },
  espacos: ESPACOS_DO_CONJUNTO_TIPICO.map(() => true),
};

/** A frase de quando não há proprietário nenhum: a da loja ao criar. */
export const SEM_PROPRIETARIOS = "Uma casa tem pelo menos um proprietário: é quem assina os contratos como Senhorio.";

/** O que está mal em cada passo, para o "Continuar" e para o "Criar casa".
 *  `outras` são as casas da junção, com que o nome não pode coincidir. */
export function passosComErros(e: NovaCasaEscrita, outras: readonly Casa[]) {
  return {
    casa: Object.keys(errosDaCasa(e.casa, outras)).length > 0,
    quartos: errosDosQuartos(e.quartos).comErros,
    casaInteira: lerCasaInteira(e.casaInteira).preco === undefined,
    senhorio: e.donos.length === 0
      || e.donos.some((d) => "novo" in d && !dadosDoProprietarioEscrito(d.novo))
      || Object.keys(errosDaConta(e.conta)).length > 0,
  };
}

/** O pedido que o "Criar casa" leva à loja (`criarCasa`), ou `null` enquanto
 *  algum passo tiver erros. Por quartos, os quartos e os espaços marcados; inteira,
 *  só a renda, e nem espaços nem regras — que uma casa inteira não tem. **As
 *  regras da casa não vão**: ficam as do Regulamento Interno, e mudam-se na
 *  ficha. */
export function pedidoDaNovaCasa(e: NovaCasaEscrita, outras: readonly Casa[]): PedidoDeCasa | null {
  const erros = passosComErros(e, outras);
  const porQuartos = e.casa.regime === "quartos";
  if (erros.casa || erros.senhorio || (porQuartos ? erros.quartos : erros.casaInteira)) return null;

  /* Os novos já passaram em `passosComErros`: os dados existem. */
  const proprietarios = e.donos.map((d) =>
    ("novo" in d ? { novo: dadosDoProprietarioEscrito(d.novo) as DadosDoProprietario } : { id: d.id }));
  const base = {
    ...dadosDaCasaEscrita(e.casa),
    proprietarios,
    contaDaRenda: { iban: e.conta.iban.trim(), titular: e.conta.titular.trim() },
  };
  if (!porQuartos) {
    const { preco } = lerCasaInteira(e.casaInteira);
    return preco ? { ...base, regime: "inteira", casaInteira: preco } : null;
  }
  const quartos: PedidoDeQuarto[] = e.quartos.map((q) => ({
    nome: q.nome.trim(),
    ...(lerPrecoEscrito(q).preco as Required<PrecoDaUnidade>),
  }));
  return {
    ...base,
    regime: "quartos",
    quartos,
    espacos: ESPACOS_DO_CONJUNTO_TIPICO.filter((_, i) => e.espacos[i]).map((x) => ({ ...x })),
  };
}
