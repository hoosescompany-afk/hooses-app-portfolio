import type { Contrato, Rubricas, TipoDeUnidade, Unidade } from "../dados/seed";
import { MAXIMO_DE_TITULARES, fimEfectivo, maximoDeTitulares, totalMensal } from "../dados/seed";
import { euros } from "../lib/formato";
import { dia } from "../gestao/quartos";
import {
  DURACAO_MAXIMA_EM_MESES, DURACAO_MINIMA_EM_MESES, MAXIMO_DO_MOTIVO_DO_PRAZO, caucaoPorOmissao,
  contratosQueSobrepoem, diaValido, duracaoMinima, fimDoContrato, motivoGuardado, pedeMotivoDoPrazo,
} from "./rascunhos";
import type { TitularPedido } from "./rascunhos";

/** O que o gestor escreve ao preparar um contrato — as condições e os
 *  titulares —, lido dos campos e dito por palavras quando não serve.
 *
 *  Serve o pop-up "Novo contrato" e o "Mudar condições" da ficha do rascunho,
 *  que são os mesmos campos com as mesmas regras. Fica fora dos componentes
 *  para se provar num script, e porque um ficheiro de componentes que exporte
 *  funções soltas perde o recarregamento rápido do Vite.
 *
 *  **Os campos guardam texto, e não números.** Quem escreve "1 2" a caminho de
 *  "1 200" não pode ver o campo corrigir-se debaixo dos dedos, e "950," é um
 *  valor a meio, não um erro. O texto lê-se quando é preciso — para mostrar o
 *  total, o fim e os erros, e para criar o rascunho — e as regras de fundo são
 *  as da loja (`rascunhos.ts`), que recusa na mesma o que aqui escapasse. */

/* --- As condições ---------------------------------------------------------------- */

/** As condições como estão escritas nos campos. O início vem do
 *  `<input type="date">`, que já o dá em "AAAA-MM-DD".
 *
 *  `anexarCertificadoEnergetico` é a caixa "Juntar ao Anexo II a cópia do
 *  certificado energético", a única que não é texto: não há nada a meio numa
 *  caixa. Desligada por omissão, e só se mostra numa casa inteira, que é o único
 *  modelo com Anexo II (`RascunhoDeContrato.anexarCertificadoEnergetico`).
 *
 *  `motivoDoPrazo` é o porquê de um contrato com empresa durar menos de um
 *  ano (art. 1095.º, n.º 3, do Código Civil). Escreve-se sempre como texto, e
 *  só se lê — e só se pede — quando o contrato o leva (`pedeMotivoDoPrazo`):
 *  quem escreveu seis meses e um motivo, e depois mudou para doze, não perde o
 *  que escreveu se voltar aos seis antes de guardar. */
export type CondicoesEscritas = {
  inicio: string;
  duracaoMeses: string;
  rendaHabitacional: string;
  provisaoDeConsumos: string;
  taxaDeServicos: string;
  caucao: string;
  anexarCertificadoEnergetico: boolean;
  motivoDoPrazo: string;
};

/** Os campos de texto, que se lêem e podem ter erro. A caixa do certificado
 *  muda-se à parte. */
export type CampoDasCondicoes = Exclude<keyof CondicoesEscritas, "anexarCertificadoEnergetico">;

/** As condições lidas, prontas para a loja, com o fim já contado. */
export type CondicoesLidas = {
  inicio: string;
  duracaoMeses: number;
  fim: string;
  rubricas: Rubricas;
  caucao: number;
  anexarCertificadoEnergetico: boolean;
  /** Só quando o contrato o leva: com empresa e abaixo de doze meses. */
  motivoDoPrazo?: string;
};

/** O que os campos dizem: as condições, quando todos servem, e o erro de cada
 *  campo que não serve, por palavras. Um campo que serve não tem entrada. */
export type LeituraDasCondicoes = {
  lidas?: CondicoesLidas;
  erros: Partial<Record<CampoDasCondicoes, string>>;
  /** As três rubricas, quando as três se leem, e o total delas: o "Total
   *  mensal" e a caução proposta vão mudando enquanto se escreve, mesmo com
   *  outro campo ainda por acertar. */
  rubricas?: Rubricas;
  mensalidade?: number;
  /** O último dia, quando o início e a duração já servem. */
  fim?: string;
};

/** Um valor em euros como a pessoa o escreve — "950", "950,50", "1 200",
 *  "1.200,00 €" — em número, ao cêntimo. `undefined` quando não é um valor.
 *
 *  A vírgula é a decimal, como em Portugal; o ponto só é decimal quando não
 *  há vírgula e vem seguido de uma ou duas casas ("950.5"), que é como sai de
 *  uma folha de cálculo inglesa. Os espaços — os normais e os finos que a app
 *  usa nos milhares — e o símbolo do euro saem antes de ler. */
export function lerEuros(texto: string): number | undefined {
  let t = texto.replace(/[\s  €]/g, "");
  if (!t) return undefined;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return undefined;
  return Math.round(Number(t) * 100) / 100;
}

/** Um valor para pôr num campo, para editar: "950", "950,50". Sem os milhares
 *  agrupados, que num campo são caracteres a mais por onde o cursor passa. */
export const eurosParaEscrever = (valor: number) =>
  (Number.isInteger(valor) ? String(valor) : valor.toFixed(2).replace(".", ","));

/** Um número inteiro de meses, como se escreveu. */
function lerMeses(texto: string): number | undefined {
  const t = texto.trim();
  return /^\d{1,3}$/.test(t) ? Number(t) : undefined;
}

/** As condições escritas a partir de valores: os de uma unidade, ao preparar,
 *  ou os de um rascunho, ao mudar. Sem a escolha da cópia do certificado, é a
 *  omissão: não vai. Sem motivo do prazo, o campo fica vazio. */
export function condicoesEscritas(c: {
  inicio: string;
  duracaoMeses: number;
  rubricas: Rubricas;
  caucao: number;
  anexarCertificadoEnergetico?: boolean;
  motivoDoPrazo?: string;
}): CondicoesEscritas {
  return {
    inicio: c.inicio,
    duracaoMeses: String(c.duracaoMeses),
    rendaHabitacional: eurosParaEscrever(c.rubricas.rendaHabitacional),
    provisaoDeConsumos: eurosParaEscrever(c.rubricas.provisaoDeConsumos),
    taxaDeServicos: eurosParaEscrever(c.rubricas.taxaDeServicos),
    caucao: eurosParaEscrever(c.caucao),
    anexarCertificadoEnergetico: Boolean(c.anexarCertificadoEnergetico),
    motivoDoPrazo: c.motivoDoPrazo ?? "",
  };
}

/** A caução que se propõe, e que acompanha as rubricas enquanto o gestor não
 *  a escrever ele mesmo:
 *    num quarto, duas mensalidades — as três rubricas —, que é a omissão da
 *    loja (`caucaoPorOmissao`);
 *    numa casa inteira, **duas rendas**, porque é o que o modelo escreve
 *    (3.6: "A caução, correspondente a duas rendas"). A renda é a habitacional;
 *    numa casa inteira as outras duas rubricas são quase sempre zero, e então
 *    as duas contas dão o mesmo — quando não dão, vale a do modelo. */
export function caucaoSugerida(tipo: TipoDeUnidade, rubricas: Rubricas): number {
  if (tipo === "casa") return (2 * Math.round(rubricas.rendaHabitacional * 100)) / 100;
  return caucaoPorOmissao(rubricas);
}

/** Lê os campos. Os erros dizem o que fazer, e cada um é do seu campo, para
 *  aparecer junto a ele.
 *
 *  O prazo depende de quem arrenda (`empresa`), com as regras da loja
 *  (`condicoesRecusadas`, em `rascunhos.ts`): a pessoas, de 12 a 360 meses; a
 *  uma empresa, de 1 a 360, e abaixo de 12 com o motivo. A quem escreve menos de
 *  um ano sem empresa, a frase diz que só com uma, que é a saída. */
export function lerCondicoes(e: CondicoesEscritas, opcoes: { empresa?: boolean } = {}): LeituraDasCondicoes {
  const empresa = Boolean(opcoes.empresa);
  const erros: LeituraDasCondicoes["erros"] = {};

  if (!e.inicio) erros.inicio = "Escolha o dia em que o contrato começa.";
  else if (!diaValido(e.inicio)) erros.inicio = "Esse dia não existe no calendário.";

  const meses = lerMeses(e.duracaoMeses);
  const minimo = duracaoMinima(empresa);
  if (!empresa && meses !== undefined && meses >= 1 && meses < DURACAO_MINIMA_EM_MESES) {
    erros.duracaoMeses = `De ${DURACAO_MINIMA_EM_MESES} a ${DURACAO_MAXIMA_EM_MESES} meses. Menos de um ano, só com uma `
      + "empresa arrendatária, para fins especiais transitórios (art. 1095.º, n.º 3, do Código Civil).";
  } else if (meses === undefined || meses < minimo || meses > DURACAO_MAXIMA_EM_MESES) {
    erros.duracaoMeses = `Em meses inteiros, de ${minimo} a ${DURACAO_MAXIMA_EM_MESES} (art. 1095.º do Código Civil).`;
  }

  /* O motivo só conta quando o contrato o leva; noutro caso o que lá estiver
     escrito fica no campo, e não se lê. */
  const comMotivo = meses !== undefined && !erros.duracaoMeses && pedeMotivoDoPrazo(meses, empresa);
  const motivo = e.motivoDoPrazo.trim();
  if (comMotivo && !motivo) {
    erros.motivoDoPrazo = "Escreva porque é que o contrato dura menos de um ano: o contrato tem de o dizer.";
  } else if (comMotivo && [...motivo].length > MAXIMO_DO_MOTIVO_DO_PRAZO) {
    erros.motivoDoPrazo = `Até ${MAXIMO_DO_MOTIVO_DO_PRAZO} caracteres: uma frase ou duas chegam.`;
  }

  const renda = lerEuros(e.rendaHabitacional);
  if (renda === undefined) erros.rendaHabitacional = "Escreva a renda em euros, por exemplo 450.";
  else if (renda <= 0) erros.rendaHabitacional = "A renda tem de ser maior do que zero.";
  const consumos = lerEuros(e.provisaoDeConsumos);
  if (consumos === undefined) erros.provisaoDeConsumos = "Escreva um valor em euros. Zero quer dizer que não se cobra.";
  const servicos = lerEuros(e.taxaDeServicos);
  if (servicos === undefined) erros.taxaDeServicos = "Escreva um valor em euros. Zero quer dizer que não se cobra.";
  const caucao = lerEuros(e.caucao);
  if (caucao === undefined) erros.caucao = "Escreva a caução em euros.";

  const fim = !erros.inicio && !erros.duracaoMeses && meses !== undefined ? fimDoContrato(e.inicio, meses) : undefined;
  const rubricas = renda !== undefined && consumos !== undefined && servicos !== undefined
    ? { rendaHabitacional: renda, provisaoDeConsumos: consumos, taxaDeServicos: servicos }
    : undefined;
  const mensalidade = rubricas && totalMensal(rubricas);

  if (Object.keys(erros).length > 0 || meses === undefined || !rubricas || caucao === undefined || fim === undefined) {
    return { erros, rubricas, mensalidade, fim };
  }
  return {
    erros,
    rubricas,
    mensalidade,
    fim,
    lidas: {
      inicio: e.inicio, duracaoMeses: meses, fim, rubricas, caucao,
      anexarCertificadoEnergetico: e.anexarCertificadoEnergetico,
      ...(comMotivo ? { motivoDoPrazo: motivoGuardado(motivo, meses, empresa) } : {}),
    },
  };
}

/** A cópia do certificado energético, como o "Rever" do "Novo contrato" e a
 *  ficha do rascunho a dizem, ao lado de "Cópia do certificado". Só numa casa
 *  inteira. */
export const textoDaCopiaDoCertificado = (anexar: boolean | undefined) => (anexar ? "No Anexo II" : "Não vai anexa");

/** "1 mês", "6 meses", "12 meses". O contrato escreve "1 (um) ano"; a
 *  interface fica com os meses, que é o que se escreveu no campo. Um mês só
 *  existe com uma empresa arrendatária, que pode arrendar abaixo de um ano. */
export const textoDosMeses = (meses: number) => (meses === 1 ? "1 mês" : `${meses} meses`);

/** O que os modelos de contrato não sabem escrever, ditos ao gestor antes de o
 *  rascunho existir — e não só quando o documento já tem a falta, à espera de
 *  assinatura. São as faltas que o documento marca em vez de mudar texto
 *  jurídico (`CORRECOES_AOS_MODELOS` e `VALOR_CAUCAO`, em `documento.ts`):
 *    um quarto com outro prazo que não um ano — o 2.2 dos modelos de quarto
 *    diz "pelo prazo de um ano". Não com uma empresa (`empresa`): o modelo de
 *    quarto com empresa escreve o prazo que se escolher ({{DURACAO_CONTRATO}});
 *    um quarto sem caução — o 3.4 cobra-a e o 10.2 retém-na, e uma
 *    caução de zero não é uma cláusula que se assine;
 *    uma casa inteira com uma caução que não seja de duas rendas — o 3.6. A
 *    de zero também, e é este o aviso que a diz.
 *  Avisos e não erros: o rascunho cria-se na mesma, e o documento di-lo no
 *  sítio dele, com as mesmas palavras. Mudam no dia em que o Bruno mudar os
 *  modelos, e então a regra muda aqui e lá. */
export function avisosDoModelo(
  tipo: TipoDeUnidade,
  c: Pick<CondicoesLidas, "duracaoMeses" | "rubricas" | "caucao">,
  empresa = false,
): string[] {
  const avisos: string[] = [];
  /* A caução fica igual com empresa: o quarto com empresa cobra-a no 3.4 e
     retém-na no 10.2, e a casa inteira com empresa fixa-a em duas rendas no
     3.6, como os de pessoas. */
  if (tipo === "quarto" && !empresa && c.duracaoMeses !== 12) {
    avisos.push(
      `O modelo de contrato de quarto fixa o prazo em um ano (ponto 2.2). Com ${textoDosMeses(c.duracaoMeses)}, `
      + "o documento fica com essa falta e não segue para assinatura até o modelo mudar.",
    );
  }
  if (tipo === "quarto" && c.caucao === 0) {
    avisos.push(
      `O modelo de contrato de quarto prevê uma caução (ponto 3.4). Com ${euros(0)}, o documento fica com essa falta `
      + "e não segue para assinatura até o modelo mudar.",
    );
  }
  const duasRendas = caucaoSugerida("casa", c.rubricas);
  if (tipo === "casa" && Math.round(c.caucao * 100) !== Math.round(duasRendas * 100)) {
    avisos.push(
      `O modelo de casa inteira fixa a caução em duas rendas (ponto 3.6), que são ${euros(duasRendas)}. `
      + "Com outro valor, o documento não segue para assinatura até o modelo mudar.",
    );
  }
  return avisos;
}

/* --- O início que se propõe -------------------------------------------------- */

const doisDigitos = (n: number) => String(n).padStart(2, "0");

/** O primeiro dia do mês a seguir a um dia, em "AAAA-MM-DD". */
function primeiroDoMesSeguinte(iso: string): string {
  const ano = Number(iso.slice(0, 4));
  const mes = Number(iso.slice(5, 7));
  return mes === 12 ? `${ano + 1}-01-01` : `${ano}-${doisDigitos(mes + 1)}-01`;
}

/** O início que se propõe para uma unidade:
 *    o dia em que ela fica livre (`livreDesde`), quando é depois de hoje — o
 *    dia a seguir ao último dia de facto do contrato de quem lá está, ou do
 *    que já está assinado para vir;
 *    livre hoje, o dia 1 do mês que vem, ou hoje se hoje for dia 1. Os contratos
 *    da casa começam a 1 e acabam no último dia de um mês, que é o que deixa
 *    as rendas certas em meses inteiros — e é só uma proposta: o campo muda-se.
 *  As duas datas em "AAAA-MM-DD". */
export function inicioProposto(livreDesde: string, hoje: string): string {
  if (livreDesde > hoje) return livreDesde;
  return hoje.endsWith("-01") ? hoje : primeiroDoMesSeguinte(hoje);
}

/** Doze meses por omissão: é o que os modelos de quarto escrevem, e o mínimo
 *  do Código Civil. Também com uma empresa: abaixo de um ano é a excepção, com
 *  o motivo, e escolhe-se. */
export const DURACAO_PROPOSTA_EM_MESES = 12;

/* --- As datas contra os contratos que já há --------------------------------------- */

/** O contrato que tira à unidade as datas escritas, e a frase que o diz.
 *
 *  Um contrato em preparação não reserva nada, mas também não se prepara por
 *  cima de um contrato assinado: é o que se diz ao gestor logo no passo das
 *  condições, em vez de o deixar chegar à assinatura e ver a loja recusá-la. A
 *  frase diz qual é o contrato e desde quando a unidade fica livre, que é a
 *  saída — e o pop-up oferece-a num botão.
 *
 *  `contratos` são os da gestão, já com os assinados pelo percurso; o primeiro
 *  a começar é o que se diz, até ao último dia de facto (`fimEfectivo`), que é
 *  o que ocupa a unidade e o que dá o `livreDesde` ao lado: sem isso, um
 *  contrato que acaba antes do prazo dizia o prazo ao lado de um "Fica livre"
 *  meses antes dele.
 *  `undefined` quando nenhum toca as datas. */
export function sobreposicaoDasDatas(
  contratos: readonly Contrato[],
  unidade: Pick<Unidade, "id" | "nome" | "tipo">,
  inicio: string,
  fim: string,
  livreDesde: string,
): { frase: string; livreDesde: string } | undefined {
  const contrato = contratosQueSobrepoem(contratos, unidade.id, inicio, fim)
    .sort((a, b) => a.inicio.localeCompare(b.inicio))[0];
  if (!contrato) return undefined;
  const qual = unidade.tipo === "casa" ? "A casa" : `O ${unidade.nome}`;
  return {
    frase: `${qual} tem um contrato de ${dia(contrato.inicio)} a ${dia(fimEfectivo(contrato))}, que se sobrepõe a `
      + `estas datas. Fica livre a ${dia(livreDesde)}.`,
    livreDesde,
  };
}

/* --- Os titulares ------------------------------------------------------------- */

/** Um titular como está escrito nos campos. O telemóvel não tem campo: vem do
 *  interessado de onde se preparou o contrato, e passa ao convite novo. */
export type TitularEscrito = { nome: string; email: string; telemovel?: string };

/** O que os campos dos titulares dizem: os titulares prontos para a loja, e o
 *  erro de cada campo de cada linha, pela ordem das linhas.
 *
 *  **Uma linha toda vazia não conta**, e não é erro: é o lugar do titular que
 *  ainda não se sabe quem é. Um contrato em preparação pode nascer sem
 *  titulares — é a primeira fase dele — e ganhá-los depois, na ficha. Meia
 *  linha é que é erro: um nome sem email não tem para onde mandar o convite. */
export type LeituraDosTitulares = {
  titulares: TitularPedido[];
  /** O telemóvel não tem campo, e por isso nunca tem erro. */
  erros: { nome?: string; email?: string; telemovel?: string }[];
  /** Se há algum erro em alguma linha. */
  comErros: boolean;
};

/* O mesmo email válido da loja (`rascunhos.ts`) e da entrada (`auth/sessao.tsx`):
   algo, arroba, algo, ponto, duas letras. A loja volta a conferi-lo ao criar. */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function lerTitulares(linhas: readonly TitularEscrito[]): LeituraDosTitulares {
  const titulares: TitularPedido[] = [];
  const vistos = new Set<string>();
  const erros = linhas.map((l) => {
    const nome = l.nome.trim();
    const email = l.email.trim().toLowerCase();
    if (!nome && !email) return {};
    const erro: { nome?: string; email?: string } = {};
    if (!nome) erro.nome = "Escreva o nome de quem vai assinar.";
    if (!email) erro.email = "Escreva o email: é para lá que vai a ligação do formulário.";
    else if (!EMAIL.test(email)) erro.email = "Esse email não parece completo.";
    else if (vistos.has(email)) erro.email = "Já há um titular com este email. Cada um recebe a sua ligação.";
    if (email) vistos.add(email);
    const telemovel = l.telemovel?.trim();
    if (!erro.nome && !erro.email) titulares.push(telemovel ? { nome, email, telemovel } : { nome, email });
    return erro;
  });
  return { titulares, erros, comErros: erros.some((e) => e.nome || e.email) };
}

/** Quantos titulares cabem num contrato: os dos modelos, de 1 e de 2
 *  arrendatários, ou, numa casa inteira com empresa, os residentes de uma casa
 *  (`maximoDeTitulares`). Passam por aqui porque as páginas não lêem o seed. */
export { MAXIMO_DE_TITULARES, maximoDeTitulares };
