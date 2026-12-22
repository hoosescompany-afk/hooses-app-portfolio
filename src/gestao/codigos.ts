import type { Codigo, Contrato, Unidade } from "../dados/seed";
import { chegouAVigorar, fimEfectivo, renovacaoDe } from "../dados/seed";
import { diaCurto, diaSeguinte } from "./quartos";
import { emFrase } from "../organizacao/gestora";

/** Os códigos de acesso vistos pela gestão (caderno `2026-10-21-a-vida-da-casa.md`,
 *  decisões 11 a 16): o que se confere ao escrever, com as frases da base
 *  (`privado.gravar_codigo`), as famílias, os campos que cada uma propõe, as
 *  palavras da lista, do histórico e das frases do que se fez, e o que o "A
 *  completar" propõe mudar depois de uma saída. Funções puras; a escrita vive na
 *  loja (`codigos/loja.ts`). */

export type FamiliaDoCodigo = Codigo["familia"];

/** As famílias, pela ordem em que se precisa delas: primeiro entra-se em casa,
 *  depois guarda-se o que é nosso, depois liga-se o telemóvel, e por fim vê-se
 *  televisão. O nome no plural arruma as listas; o singular escolhe-se na folha;
 *  o exemplo é a sugestão do nome. `play` e não `tv`: o sprite não tem
 *  televisão, e o que se acede aqui é o serviço. */
export const FAMILIAS_DOS_CODIGOS: readonly {
  id: FamiliaDoCodigo; nome: string; singular: string; icone: string; exemplo: string;
}[] = [
  { id: "porta", nome: "Portas", singular: "Porta", icone: "key", exemplo: "Porta da rua" },
  { id: "cacifo", nome: "Cacifos", singular: "Cacifo", icone: "safe", exemplo: "Cacifo do quarto" },
  { id: "rede", nome: "Rede", singular: "Rede", icone: "wifi", exemplo: "Wi-Fi da casa" },
  { id: "servico", nome: "Serviços", singular: "Serviço", icone: "play", exemplo: "Netflix" },
];

export const familiaDe = (id: FamiliaDoCodigo) => FAMILIAS_DOS_CODIGOS.find((f) => f.id === id)!;

export const MAXIMO_DO_NOME = 120;
export const MAXIMO_DE_CAMPOS = 6;
export const MAXIMO_DO_ROTULO = 60;
export const MAXIMO_DO_VALOR = 500;
export const MAXIMO_DA_NOTA = 1000;

export type CampoDoCodigo = Codigo["campos"][number];

/** Os campos que cada família propõe num código novo. Um nome de rede ou uma
 *  conta não são segredo; o código e a palavra-passe são. */
export function camposDaFamilia(familia: FamiliaDoCodigo): CampoDoCodigo[] {
  if (familia === "rede") {
    return [{ rotulo: "Rede", valor: "", secreto: false }, { rotulo: "Palavra-passe", valor: "", secreto: true }];
  }
  if (familia === "servico") {
    return [{ rotulo: "Conta", valor: "", secreto: false }, { rotulo: "Palavra-passe", valor: "", secreto: true }];
  }
  return [{ rotulo: "Código", valor: "", secreto: true }];
}

/** O que está nos campos da folha do código, como se escreveu. `unidadeId`
 *  vazio quer dizer "a casa toda". */
export type EscritoDoCodigo = {
  familia: FamiliaDoCodigo;
  nome: string;
  unidadeId: string;
  campos: CampoDoCodigo[];
  nota: string;
};

export const escritoDoCodigo = (c: Codigo | null): EscritoDoCodigo => (c
  ? { familia: c.familia, nome: c.nome, unidadeId: c.unidadeId ?? "", campos: c.campos.map((x) => ({ ...x })), nota: c.nota ?? "" }
  : { familia: "porta", nome: "", unidadeId: "", campos: camposDaFamilia("porta"), nota: "" });

export type ErrosDoCodigo = {
  nome?: string;
  nota?: string;
  /** O que impede o conjunto dos campos (nenhum, ou mais de seis). */
  campos?: string;
  /** Por campo, pela ordem da lista. */
  porCampo: { rotulo?: string; valor?: string }[];
};

const comprimento = (t: string) => [...t].length;

/** O que impede de guardar, com as palavras da base. */
export function errosDoCodigo(e: EscritoDoCodigo): ErrosDoCodigo {
  const erros: ErrosDoCodigo = { porCampo: e.campos.map(() => ({})) };
  const nome = e.nome.trim();
  if (!nome) erros.nome = "O código precisa de um nome.";
  else if (comprimento(nome) > MAXIMO_DO_NOME) erros.nome = "O nome passa dos 120 caracteres.";
  if (e.campos.length === 0) erros.campos = "O código precisa de pelo menos um campo.";
  else if (e.campos.length > MAXIMO_DE_CAMPOS) erros.campos = "Um código tem no máximo seis campos.";
  const vistos = new Set<string>();
  e.campos.forEach((c, i) => {
    const rotulo = c.rotulo.trim();
    if (!rotulo) erros.porCampo[i].rotulo = "Cada campo precisa de um nome, como \"Código\" ou \"Palavra-passe\".";
    else if (comprimento(rotulo) > MAXIMO_DO_ROTULO) erros.porCampo[i].rotulo = "O nome de um campo passa dos 60 caracteres.";
    else if (vistos.has(rotulo.toLowerCase())) erros.porCampo[i].rotulo = `Dois campos têm o mesmo nome, "${rotulo}".`;
    if (rotulo) vistos.add(rotulo.toLowerCase());
    const nomeDoCampo = rotulo || "sem nome";
    if (!c.valor.trim()) erros.porCampo[i].valor = `O campo "${nomeDoCampo}" está vazio.`;
    else if (comprimento(c.valor) > MAXIMO_DO_VALOR) erros.porCampo[i].valor = `O campo "${nomeDoCampo}" passa dos 500 caracteres.`;
  });
  if (comprimento(e.nota.trim()) > MAXIMO_DA_NOTA) erros.nota = "A nota passa dos 1 000 caracteres.";
  return erros;
}

export const temErros = (e: ErrosDoCodigo) =>
  Boolean(e.nome || e.nota || e.campos || e.porCampo.some((c) => c.rotulo || c.valor));

/** Os códigos de uma casa como a ficha os mostra: por família, e, dentro dela,
 *  os da casa antes dos de um quarto, pelo nome. */
export function codigosPorFamilia<T extends Pick<Codigo, "familia" | "nome" | "unidadeId" | "casaId">>(
  codigos: readonly T[], casaId: string,
) {
  const daCasa = codigos.filter((c) => c.casaId === casaId);
  return FAMILIAS_DOS_CODIGOS
    .map((f) => ({
      ...f,
      lista: daCasa.filter((c) => c.familia === f.id)
        .sort((a, b) => Number(Boolean(a.unidadeId)) - Number(Boolean(b.unidadeId)) || a.nome.localeCompare(b.nome, "pt")),
    }))
    .filter((g) => g.lista.length > 0);
}

/** A legenda de um código na lista: "Actualizado a 14 Ago · Quarto 3". */
export function legendaDoCodigo(c: Pick<Codigo, "atualizado" | "unidadeId">, unidades: readonly Unidade[], hoje: string): string {
  const quarto = c.unidadeId ? unidades.find((u) => u.id === c.unidadeId)?.nome : null;
  return [`Actualizado a ${diaCurto(c.atualizado, hoje)}`, quarto].filter(Boolean).join(" · ");
}

/** Para quem é: a casa toda, ou um quarto. */
export const paraQuem = (unidadeId: string, unidades: readonly Unidade[]) => {
  const quarto = unidadeId ? unidades.find((u) => u.id === unidadeId)?.nome : null;
  return quarto ? `quem mora no ${quarto}` : "quem mora na casa";
};

/** A frase viva por cima da lista, depois de guardar. */
export function fraseDoCodigoGuardado(antes: Codigo | null, escrito: EscritoDoCodigo, unidades: readonly Unidade[]): string {
  const nome = escrito.nome.trim();
  const quem = paraQuem(escrito.unidadeId, unidades);
  if (!antes) return `O código "${nome}" está nos Acessos de ${quem}.`;
  return valoresMudaram(antes.campos, escrito.campos)
    ? `O código "${nome}" mudou. ${quem.charAt(0).toUpperCase()}${quem.slice(1)} vê o valor novo, e o sino avisa.`
    : `O código "${nome}" ficou guardado.`;
}

/** Se algum valor mudou, com a conta da base (`privado.gravar_codigo`), que é a
 *  do "Actualizado a": um campo que já existia (pelo nome, sem contar
 *  maiúsculas) mudou quando o valor é outro, também quando os valores trocam de
 *  campo; um de nome novo, quando o valor não estava em campo nenhum (renomear
 *  não é mudar); um que saiu, quando o valor não ficou em campo nenhum. */
export function valoresMudaram(antes: readonly CampoDoCodigo[], depois: readonly CampoDoCodigo[]): boolean {
  const nome = (c: CampoDoCodigo) => c.rotulo.trim().toLowerCase();
  const novoMudou = depois.some((n) => {
    const doMesmoNome = antes.filter((o) => nome(o) === nome(n));
    return doMesmoNome.length > 0
      ? !doMesmoNome.some((o) => o.valor === n.valor)
      : !antes.some((o) => o.valor === n.valor);
  });
  const saiuMudou = antes.some((o) => !depois.some((n) => nome(n) === nome(o)) && !depois.some((n) => n.valor === o.valor));
  return novoMudou || saiuMudou;
}

export const fraseDoCodigoApagado = (c: Pick<Codigo, "nome">) =>
  `O código "${c.nome}" foi apagado e saiu dos Acessos de quem mora na casa.`;

/* --- O histórico ------------------------------------------------------------------- */

/** Uma linha do histórico, como a base a dá (`historico_dos_codigos`): sem
 *  valores nenhuns. */
export type LinhaDoHistorico = {
  quando: string;
  quem: string;
  accao: "criado" | "mudado" | "apagado";
  codigo: string;
  valores: string[];
  outros: string[];
};

const OUTROS: Record<string, string> = {
  nome: "o nome",
  familia: "o que abre",
  quarto: "o quarto",
  nota: "a nota",
  campos: "os campos (o nome deles, a ordem ou o que se tapa)",
};

/** "Bruno Fonseca mudou o valor de Código e a nota". */
export function fraseDoHistorico(l: LinhaDoHistorico): string {
  if (l.accao === "criado") return `${l.quem} criou o código`;
  if (l.accao === "apagado") return `${l.quem} apagou o código`;
  const partes = [
    ...(l.valores.length === 1 ? [`o valor de ${l.valores[0]}`] : l.valores.length > 1 ? [`os valores de ${emFrase(l.valores)}`] : []),
    ...l.outros.map((o) => OUTROS[o] ?? o),
  ];
  return partes.length > 0 ? `${l.quem} mudou ${emFrase(partes)}` : `${l.quem} mudou o código`;
}

/* --- Depois de uma saída ------------------------------------------------------------- */

/** Quantos dias o "A completar" propõe mudar os códigos depois de alguém sair.
 *  Passado esse tempo deixa de o propor: um código que não se muda (o do
 *  condomínio, que não é da gestão) não fica para sempre na lista. */
export const DIAS_PARA_MUDAR_DEPOIS_DE_SAIR = 30;

/** Uma saída que deixa códigos por mudar: o contrato, o dia (o das chaves, ou o
 *  fim do contrato sem a saída registada) e se quem saiu só mudou de quarto na
 *  mesma casa. */
export type SaidaComCodigos = {
  contrato: Contrato;
  desde: string;
  mudouDeQuarto: boolean;
  /** Os titulares que saíram da casa (numa mudança de quarto, nenhum). */
  sairam: string[];
};

/** Os códigos de uma casa que alguém que saiu ainda sabe (decisão 12): as portas
 *  da casa e o cacifo do quarto de onde saiu, actualizados até ao dia em que
 *  devolveu as chaves (antes desse dia: nele já não os via) ou, sem a saída
 *  registada, até ao fim do contrato. A rede e os serviços ficam de fora. Quem só
 *  mudou de quarto na mesma casa, com todos os titulares, continua a entrar pela
 *  porta da rua: dele propõe-se só o que era do quarto antigo (o cacifo, a porta
 *  do quarto); quem fica no mesmo quarto com um contrato novo não saiu. Só as saídas dos últimos
 *  `DIAS_PARA_MUDAR_DEPOIS_DE_SAIR`, de contratos que chegaram a começar e não
 *  continuam numa renovação que também começou; uma linha por casa, com todas as
 *  saídas que lhe deixam códigos e o dia da mais antiga. */
export function codigosPorMudar<C extends Pick<Codigo, "id" | "casaId" | "familia" | "nome" | "unidadeId" | "atualizado">>(
  linhas: readonly { contrato: Contrato; casa: { id: string }; unidade: { id: string } }[],
  contratos: Contrato[],
  codigos: readonly C[],
  hoje: string,
): { casaId: string; saidas: SaidaComCodigos[]; desde: string; codigos: C[] }[] {
  const limite = new Date(`${hoje}T12:00`);
  limite.setDate(limite.getDate() - DIAS_PARA_MUDAR_DEPOIS_DE_SAIR);
  const desdeLimite = `${limite.getFullYear()}-${String(limite.getMonth() + 1).padStart(2, "0")}-${String(limite.getDate()).padStart(2, "0")}`;
  const vigoraram = contratos.filter(chegouAVigorar);

  const porCasa = new Map<string, { casaId: string; saidas: SaidaComCodigos[]; desde: string; codigos: C[] }>();
  for (const l of linhas) {
    const c = l.contrato;
    if (!chegouAVigorar(c) || renovacaoDe(c, vigoraram)) continue;
    const chaves = c.saida?.chavesEm;
    if (chaves ? chaves > hoje : fimEfectivo(c) >= hoje) continue;
    const desde = chaves ?? fimEfectivo(c);
    if (desde < desdeLimite) continue;
    /* Quem continua na casa: cada titular com outro contrato nela, que começou
       depois deste, sem um dia de intervalo (quem volta meses depois saiu), e
       dura pelo menos até ao dia da saída. Se algum não continua,
       é uma saída da casa. Se todos continuam no mesmo quarto, ninguém saiu. Se
       todos continuam e algum noutro quarto, mudou de quarto. */
    const seguintes = linhas.filter((o) => o.contrato.id !== c.id && o.casa.id === l.casa.id
      && chegouAVigorar(o.contrato) && o.contrato.inicio > c.inicio
      && o.contrato.inicio <= diaSeguinte(fimEfectivo(c)) && fimEfectivo(o.contrato) >= desde);
    const continuam = c.titulares.every((t) => seguintes.some((o) => o.contrato.titulares.includes(t)));
    const comEles = seguintes.filter((o) => o.contrato.titulares.some((t) => c.titulares.includes(t)));
    if (continuam && comEles.every((o) => o.unidade.id === l.unidade.id)) continue;
    const mudouDeQuarto = continuam;
    /* Quem entregou as chaves deixou de ver os códigos nesse dia (a base conta
       assim): um código mudado nesse dia já não o viu. Sem a saída registada, viu
       os códigos até ao último dia do contrato, e mudados nesse dia também. */
    const sabia = (x: C) => (chaves ? x.atualizado < chaves : x.atualizado <= desde);
    const porMudar = codigos.filter((x) => x.casaId === l.casa.id && sabia(x) && (mudouDeQuarto
      ? x.unidadeId === l.unidade.id && (x.familia === "porta" || x.familia === "cacifo")
      : (x.familia === "porta" && (!x.unidadeId || x.unidadeId === l.unidade.id))
        || (x.familia === "cacifo" && x.unidadeId === l.unidade.id)));
    if (porMudar.length === 0) continue;
    const linha = porCasa.get(l.casa.id) ?? { casaId: l.casa.id, saidas: [], desde, codigos: [] };
    const sairam = c.titulares.filter((t) => !seguintes.some((o) => o.contrato.titulares.includes(t)));
    linha.saidas.push({ contrato: c, desde, mudouDeQuarto, sairam });
    if (desde < linha.desde) linha.desde = desde;
    for (const x of porMudar) if (!linha.codigos.some((y) => y.id === x.id)) linha.codigos.push(x);
    porCasa.set(l.casa.id, linha);
  }
  return [...porCasa.values()]
    .map((l) => ({ ...l, saidas: [...l.saidas].sort((a, b) => a.desde.localeCompare(b.desde)) }))
    .sort((a, b) => a.desde.localeCompare(b.desde));
}
