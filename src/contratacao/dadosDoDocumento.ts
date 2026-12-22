import type { Casa, EntidadeGestora, Inquilino, LicencaDeUtilizacao, Proprietario } from "../dados/seed";
import { moradaCompleta } from "../dados/seed";
import type { LinhaDeContrato, LinhaDeRascunho } from "../gestao/dados";
import type { Empresa } from "../empresas/modelo";
import { sedeCompleta } from "../empresas/modelo";
import type {
  AssinaturaNoContrato, DadosDoDocumento, EmpresaNoContrato, PessoaNoContrato, ProprietarioNoContrato,
  SituacaoDaLicenca,
} from "./documento";
import type { DadosDoConvite } from "./rascunhos";
import { telemovelEscrito } from "./rascunhos";

/** O objeto de entrada do documento do contrato (`DadosDoDocumento`), montado a
 *  partir do que a gestão vê: de um contrato em preparação, ou de um contrato.
 *
 *  É o único sítio que sabe de onde vem cada dado do documento, e o documento
 *  (`documento.ts`) não sabe nada disso. Quase tudo é cópia, porque os nomes dos
 *  campos são os do seed; o que se converte diz-se onde se converte.
 *
 *  **Só tipos de `documento.ts`**, e nenhuma função: esse módulo traz os quatro
 *  modelos inteiros, uns 200 KB, e só as páginas que mostram o documento os
 *  carregam (`App.tsx`, com `lazy`). Isto pode ser importado por qualquer uma.
 *
 *  `empresas/modelo.ts` pode entrar com funções: são regras puras, sem modelos
 *  nem base, e a sede escreve-se como a ficha da empresa a mostra.
 *
 *  Um dado que falta não se inventa: vai vazio, e o documento escreve "Falta…"
 *  no sítio dele.
 *
 *  **O regulamento da casa, que vai anexo ao PDF, não passa por aqui**: é de
 *  uma casa e não de um contrato, e já se monta pela vista de quem o pede
 *  (`gestao.regulamentoDaCasa`, `r.regulamento`), igual ao que o endereço do
 *  regulamento abre. Junta-se ao lado destes dados, em
 *  `ContratoParaPdf.regulamento` (`pdf/index.ts`). */

/* --- As peças ------------------------------------------------------------------ */

/** A licença com os nomes do documento. O seed escreve `emitidaEm` e `pedidaEm`,
 *  que é como o modelo de dados fala de datas; o documento pede `data` e
 *  `dataDoPedido`, que é como as marcas se chamam. */
function licencaNoDocumento(licenca: LicencaDeUtilizacao | undefined): SituacaoDaLicenca | undefined {
  if (!licenca) return undefined;
  switch (licenca.situacao) {
    case "emitida":
      return { situacao: "emitida", numero: licenca.numero, data: licenca.emitidaEm, camara: licenca.camara };
    case "dispensada":
      return { situacao: "dispensada" };
    case "requerida":
      return { situacao: "requerida", dataDoPedido: licenca.pedidaEm, camara: licenca.camara };
  }
}

/** A casa como o documento a escreve. A morada vai inteira, com o código postal
 *  e a localidade (`moradaCompleta`), que é como os quatro modelos a pedem no
 *  locado ("Rua, número, andar ou fração, código postal e localidade"): até 12
 *  de outubro de 2026 ia como se lê nas fichas, sem código postal, que a `Casa`
 *  ainda não tinha. */
export function casaNoDocumento(casa: Casa): DadosDoDocumento["casa"] {
  return {
    morada: moradaCompleta(casa),
    tipologia: casa.tipologia,
    identificacaoPredial: casa.identificacaoPredial,
    certificadoEnergetico: casa.certificadoEnergetico,
    licenca: licencaNoDocumento(casa.licencaDeUtilizacao),
    contaDaRenda: casa.contaDaRenda,
  };
}

/** As assinaturas guardadas dos proprietários, pelo id de cada um, como
 *  `assinaturasParaOContrato` (`lib/assinaturas.ts`) as lê deste browser. */
export type AssinaturasDosProprietarios = ReadonlyMap<string, AssinaturaNoContrato>;

/** Um proprietário como Senhorio. O cônjuge só vem quando o há — é ele que
 *  faz aparecer o bloco do consentimento nos modelos de casa inteira. O que
 *  falte a um proprietário acrescentado na casa configurável — o documento, o
 *  NIF, a morada — vai vazio, e o documento escreve a falta no sítio dele. A
 *  assinatura guardada só vem quando quem chama a passa (ver
 *  `dadosDoDocumentoDoRascunho`). */
export function proprietarioNoDocumento(p: Proprietario, assinatura?: AssinaturaNoContrato): ProprietarioNoContrato {
  return {
    nome: p.nome,
    estadoCivil: p.estadoCivil,
    naturalidade: p.naturalidade,
    dataNascimento: p.dataNascimento,
    documento: { tipo: p.documento?.tipo, numero: p.documento?.numero },
    nif: p.nif,
    morada: p.morada,
    email: p.email,
    telemovel: p.telemovel,
    ...(p.conjuge
      ? {
          conjuge: {
            nome: p.conjuge.nome,
            nif: p.conjuge.nif,
            documento: { tipo: p.conjuge.documento.tipo, numero: p.conjuge.documento.numero },
          },
        }
      : {}),
    ...(assinatura ? { assinatura } : {}),
  };
}

/** Um titular a partir do que preencheu no convite. Os campos vazios — de quem
 *  ainda não acabou — vão vazios, e o documento conta-os como falta. O
 *  telemóvel arruma-se como a app o escreve, que é como fica no inquilino
 *  depois de assinar. */
export function titularDoConvite(d: DadosDoConvite): PessoaNoContrato {
  return {
    nome: d.nome,
    estadoCivil: d.estadoCivil,
    naturalidade: d.naturalidade,
    dataNascimento: d.dataNascimento,
    documento: { tipo: d.documento.tipo || undefined, numero: d.documento.numero, validade: d.documento.validade },
    nif: d.nif,
    email: d.email,
    telemovel: d.telemovel && telemovelEscrito(d.telemovel),
  };
}

/** Um titular a partir do inquilino em que se tornou. */
export function titularDoInquilino(i: Inquilino): PessoaNoContrato {
  return {
    nome: i.nome,
    estadoCivil: i.estadoCivil,
    naturalidade: i.naturalidade,
    dataNascimento: i.dataNascimento,
    documento: i.documento,
    nif: i.nif,
    email: i.email,
    telemovel: i.telemovel,
  };
}

/** A empresa arrendatária como o contrato a escreve: a firma, o NIPC, a sede
 *  numa frase (com o código postal e a localidade, `sedeCompleta`), quem a
 *  representa na assinatura, pela ordem, e o contacto para a renda e as
 *  comunicações. O que a empresa ainda não preencheu vai vazio, e o documento
 *  escreve a falta no sítio dele. */
export function empresaNoDocumento(e: Empresa): EmpresaNoContrato {
  return {
    firma: e.firma,
    nipc: e.nipc,
    sede: sedeCompleta(e) ?? undefined,
    representantes: e.representantes.map((r) => ({ nome: r.nome, qualidade: r.qualidade })),
    email: e.email,
    telefone: e.telefone,
  };
}

/** A empresa de um contrato, como quem chama a sabe: `undefined` quando o
 *  contrato não tem empresa; `null` quando a tem mas ela já não está na loja (a
 *  gestão apagou-a, ou ainda não chegou). **Nesse caso vai vazia, e não
 *  ausente**: sem ela o documento escolhia o modelo de pessoas e escrevia um
 *  contrato com os residentes como arrendatários, que não é o que se assina; vazia,
 *  escolhe o da empresa e diz o que falta. */
function empresaDoContrato(empresa: Empresa | null | undefined): Pick<DadosDoDocumento, "empresa"> {
  if (empresa === undefined) return {};
  return { empresa: empresa ? empresaNoDocumento(empresa) : {} };
}

/* --- O documento de um rascunho ----------------------------------------------- */

/** O documento de um contrato em preparação, com o que já houver:
 *    os titulares saem dos convites, pela ordem deles, com o que cada pessoa
 *    escreveu no formulário;
 *    a data do contrato é o dia em que se gerou (`geradoEm`), que se fixa ao
 *    gerar — antes disso falta, e o documento di-lo;
 *    a localidade onde se celebra é a da casa;
 *    a cópia do certificado energético vai no Anexo II se o rascunho o
 *    escolheu, e só então;
 *    os modelos — o do contrato e o do regulamento anexo — são os que o
 *    rascunho fixou ao gerar-se (`RascunhoDeContrato.modelos`): um contrato
 *    gerado não muda de texto quando a organização troca um modelo. Antes de
 *    gerado, os de hoje; um rascunho gerado antes de 12 de outubro de 2026
 *    lê-se com `{}`, os da Hooses, que eram os únicos (`lerRascunho`).
 *  Serve também o rascunho já assinado, cujo documento é o que se gerou: quem
 *  o chama passa a unidade, a casa e os proprietários da linha do contrato, e
 *  o PDF do contrato que dele saiu segue a escolha que se assinou.
 *
 *  `assinaturas` são as que os proprietários guardaram neste browser (caderno
 *  da casa configurável, secção 3-A), e o PDF põe cada uma na linha do
 *  Senhorio. **Só a ficha do rascunho as passa**, ao gerar o PDF que se vai
 *  mandar assinar: é esse o "contrato gerado" que o proprietário autorizou.
 *  O PDF de um rascunho já assinado — na ficha do contrato e nos documentos do
 *  residente, quando o assinado não está guardado neste browser — sai sem
 *  elas: é a reconstrução do que se assinou, e com a imagem passava por ser o
 *  original assinado, que não é.
 *
 *  `empresa` é a arrendatária, quando o rascunho a tem (`empresaId`): a
 *  `Empresa` da loja, ou `null` quando já lá não está (ver `empresaDoContrato`).
 *  Os titulares continuam a ser quem mora, os residentes que ela indica; o
 *  motivo de um prazo abaixo de um ano vai com as condições. */
export function dadosDoDocumentoDoRascunho(
  linha: Pick<LinhaDeRascunho, "rascunho" | "unidade" | "casa" | "proprietarios">,
  entidadeGestora: EntidadeGestora,
  assinaturas?: AssinaturasDosProprietarios,
  empresa?: Empresa | null,
): DadosDoDocumento {
  const { rascunho, unidade, casa } = linha;
  return {
    unidade: { tipo: unidade.tipo, nome: unidade.nome },
    casa: casaNoDocumento(casa),
    proprietarios: linha.proprietarios.map((p) => proprietarioNoDocumento(p, assinaturas?.get(p.id))),
    titulares: rascunho.convites.map((c) => titularDoConvite(c.dados)),
    ...empresaDoContrato(empresa),
    contrato: {
      inicio: rascunho.inicio,
      fim: rascunho.fim,
      duracaoMeses: rascunho.duracaoMeses,
      ...(rascunho.motivoDoPrazo ? { motivoDoPrazo: rascunho.motivoDoPrazo } : {}),
      rubricas: rascunho.rubricas,
      caucao: rascunho.caucao,
      localidade: casa.localidade,
      data: rascunho.geradoEm?.slice(0, 10),
      anexarCertificadoEnergetico: Boolean(rascunho.anexarCertificadoEnergetico),
    },
    entidadeGestora,
    ...(rascunho.geradoEm && rascunho.modelos ? { modelos: rascunho.modelos } : {}),
  };
}

/* --- O documento de um contrato ------------------------------------------------ */

/** O nome do documento que é o próprio contrato assinado, nos documentos de um
 *  contrato: é o mesmo nos do seed e no que entra ao marcar um rascunho como
 *  assinado (`rascunhos.ts`). */
const CONTRATO_ASSINADO = "Contrato de arrendamento";

/** O documento de um contrato que já existe, escrito hoje com os dados que a
 *  app tem dele:
 *    os titulares são os inquilinos, com o que a ficha deles tiver — a quem
 *    falte o NIF ou o documento, o documento di-lo;
 *    a duração conta-se das datas, que é o que o documento faz quando não vem;
 *    a data do contrato é o dia em que o assinado entrou nos documentos, quando
 *    lá está. Quando não está, a app não sabe quando se assinou, e falta;
 *    a cópia do certificado energético não vai no Anexo II, que é a omissão: o
 *    `Contrato` não guarda essa escolha, que só existe no rascunho.
 *  Não é o assinado: esse é o ficheiro dos documentos do contrato. É o mesmo
 *  texto, dos modelos de hoje, e é o PDF que a ficha de um contrato que não
 *  saiu do percurso (os do seed) abre em "Ver contrato". Por isso não leva as
 *  assinaturas guardadas dos proprietários, como o de um rascunho já
 *  assinado (`dadosDoDocumentoDoRascunho`).
 *
 *  `empresa`, como no de um rascunho: a de hoje, e não a do dia da assinatura,
 *  que é uma reconstrução como a das pessoas. O `Contrato` não guarda o motivo
 *  de um prazo curto (só o rascunho o tem), e um contrato com empresa abaixo de
 *  um ano que não saiu de um rascunho escreve-o como falta. */
export function dadosDoDocumentoDoContrato(
  linha: Pick<LinhaDeContrato, "contrato" | "unidade" | "casa" | "titulares" | "documentos">,
  proprietarios: readonly Proprietario[],
  entidadeGestora: EntidadeGestora,
  empresa?: Empresa | null,
): DadosDoDocumento {
  const { contrato, unidade, casa } = linha;
  return {
    unidade: { tipo: unidade.tipo, nome: unidade.nome },
    casa: casaNoDocumento(casa),
    proprietarios: proprietarios.map((p) => proprietarioNoDocumento(p)),
    titulares: linha.titulares.map(titularDoInquilino),
    ...empresaDoContrato(empresa),
    contrato: {
      inicio: contrato.inicio,
      fim: contrato.fim,
      rubricas: {
        rendaHabitacional: contrato.rendaHabitacional,
        provisaoDeConsumos: contrato.provisaoDeConsumos,
        taxaDeServicos: contrato.taxaDeServicos,
      },
      caucao: contrato.caucao,
      localidade: casa.localidade,
      data: linha.documentos.find((d) => d.nome === CONTRATO_ASSINADO)?.emitidoEm,
    },
    entidadeGestora,
  };
}
