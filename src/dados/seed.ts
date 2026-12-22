/** Dados de exemplo. Espelham os ecrãs desenhados no canvas de referência.
 *  Substituídos pelo Supabase quando o modelo estabilizar. */
import { percentagem } from "../lib/formato";

export type EstadoPagamento = "pago" | "pendente" | "atraso";

/** O que se arrenda: um quarto, ou a casa toda. */
export type TipoDeUnidade = "quarto" | "casa";

/** Como a casa se arrenda: por quartos (o normal) ou inteira.
 *
 *  Por quartos é o negócio principal e o que uma casa traz por omissão. Inteira
 *  é para quem arrenda a casa toda a uma pessoa, a um casal ou a uma família —
 *  e então a casa tem **uma só** unidade, do tipo casa. É o regime que decide
 *  que unidades a casa tem, e não o contrário: assim não há maneira de
 *  arrendar a casa inteira e um quarto dela ao mesmo tempo, porque a casa
 *  inteira não tem quartos para arrendar. A exclusão é estrutural, e não uma
 *  regra que alguém tem de se lembrar de verificar. */
export type Regime = "quartos" | "inteira";

/** **O número de quartos conta-se e não se escreve** (`numeroDeQuartos`): numa
 *  casa por quartos é o das unidades quarto dela, e numa casa inteira o da
 *  tipologia — a Moita T2 arrendada inteira tem dois. Até 12 de outubro de 2026
 *  havia um `quartos` escrito à mão, que contradizia as unidades — a Moita dizia
 *  2 com uma unidade só — e que nada impedia de dizer 7 numa casa de três
 *  quartos. Saiu, e quem precisa do número conta-o.
 *
 *  **A morada** é a que se lê nas fichas, sem o código postal: a rua, o número e
 *  o andar ou a fração, e nas casas do seed a localidade no fim. O código postal
 *  vive à parte (`codigoPostal`, "2830-000"), e quem precisa da morada inteira —
 *  o contrato, que a pede com o código postal e a localidade — pede-a a
 *  `moradaCompleta`, que os junta sem repetir a localidade. Quem a escreve sem o
 *  código postal mas com a terra — o regulamento, a página dele e o convite —
 *  pede-a a `moradaComLocalidade`: nenhum leitor escreve `morada` crua, porque
 *  numa casa criada no "Nova casa" ela não traz a localidade.
 *
 *  **Os dados legais são opcionais**, como o NIF de um inquilino, e pela mesma
 *  razão: chegam aos poucos. Uma casa entra na app antes de alguém ir buscar a
 *  caderneta predial, e o que falta não se esconde — o documento do contrato
 *  escreve "Falta a identificação predial da casa" e não deixa enviar para
 *  assinatura. A conta da renda e os proprietários não são opcionais: sem eles
 *  não há a quem pagar nem quem assine.
 *
 *  As casas do seed e as que se criam neste browser (`casas/loja.ts`) lêem-se
 *  juntas, e ninguém sabe de onde veio cada uma. */
export type Casa = {
  id: string; nome: string; morada: string;
  /** "2830-000": quatro algarismos, um hífen e três, como os CTT o escrevem.
   *  Desde 12 de outubro de 2026, para o contrato o escrever no locado. */
  codigoPostal: string;
  localidade: string; concelho: string; distrito: string;
  /** "T2", "T3+1": é dela que sai o número de quartos de uma casa inteira. */
  tipologia: string; regime: Regime;
  /** Os ids dos proprietários, pela ordem por que aparecem no contrato. Pelo
   *  menos um; dois ou mais quando a casa é de um casal ou de uma herança, e
   *  então **todos assinam**, como Senhorio, cada um com o seu parágrafo nos
   *  outorgantes (decisão do Bruno, 7 de outubro de 2026). Quem o garante é
   *  `proprietariosCoerentes`. */
  proprietarios: string[];
  /** Para onde vai a renda: a conta do senhorio, e nunca a da gestão. **Uma
   *  por casa, mesmo com vários proprietários** — é a que o contrato escreve
   *  na cláusula do pagamento, e um contrato só tem uma. */
  contaDaRenda: ContaDaRenda;
  /** A frase do registo, tal como entra no contrato logo a seguir à morada:
   *  "inscrito na matriz predial urbana da freguesia de … sob o artigo …[,
   *  fração …], e descrito na Conservatória do Registo Predial de … sob o n.º
   *  …". Uma frase e não seis campos, por agora: é o que os quatro modelos
   *  pedem, e quem a escreve copia-a da caderneta predial. O dia em que a app
   *  a compuser a partir das partes, ganha os campos. */
  identificacaoPredial?: string;
  certificadoEnergetico?: CertificadoEnergetico;
  licencaDeUtilizacao?: LicencaDeUtilizacao;
  /** A chave do endereço do regulamento desta casa, `/regulamento/:chave`
   *  (`enderecoDoRegulamento`), que é a ligação que se partilha com quem o
   *  precise de ler — um futuro inquilino, quem faz a limpeza, um técnico — e
   *  que abre sem conta.
   *
   *  **Longa e ao acaso, e não o id da casa.** O id adivinha-se (c1, c2…), e
   *  quem tivesse a ligação de uma casa chegava às outras mudando um
   *  algarismo; vinte e quatro símbolos de `ALFABETO_DAS_LIGACOES` são 120
   *  bits, que ninguém percorre. Fixa: é um endereço que se imprime, se cola
   *  numa conversa e se guarda nos favoritos, e uma chave que mudasse partia
   *  todas essas cópias. Uma casa nova ganha a sua ao nascer
   *  (`novaChaveDoRegulamento`). `casasCoerentes` confere que são únicas e do
   *  alfabeto. */
  chaveDoRegulamento: string;
  /** As regras desta casa que o Regulamento Interno escreve: o silêncio, as
   *  pernoitas, a água quente, a videovigilância, os serviços da taxa, o dia da
   *  limpeza e o grupo de residentes. **Só nas casas por quartos** — numa casa
   *  arrendada inteira não há convivência entre arrendatários a regular, e
   *  `casasCoerentes` não as deixa lá.
   *
   *  **Cada uma só quando difere do Regulamento**, e por isso parcial: o que a
   *  casa não disser vale o que o Regulamento diz (`REGRAS_DO_REGULAMENTO`), e
   *  quem as lê lê-as já juntas, por `regrasDe`. Escritas por inteiro em cada
   *  casa, uma regra nova que se acrescentasse um dia deixava as casas
   *  guardadas antes sem ela. */
  regras?: Partial<RegrasDaCasa>;
  /** Os consumos que a casa tem, pela ordem de `CONSUMOS` (caderno das contas do
   *  excedente, decisão 3): é o que diz que facturas tem de haver para um mês da
   *  casa estar completo. A provisão cobre-os todos, o gás incluído (pergunta 1
   *  do caderno, decidido pelo Bruno a 25 de outubro de 2026). Sem o campo, os de
   *  uma casa nova: a água e a eletricidade (`consumosDaCasa`). Carregar uma
   *  factura de um consumo que a casa não tem liga-o, na base; desliga-se na
   *  ficha da casa. Numa casa inteira não conta, que não há provisão. */
  consumos?: Consumo[];
  /** O primeiro mês ("AAAA-MM") com acerto dos consumos na app, numa casa que
   *  veio de outra ferramenta e acertou lá os de antes (a Hakuna, do Base44,
   *  desde outubro de 2026): as facturas dos meses de antes contam o custo nos
   *  relatórios e no gráfico do ano, e não se acertam. Sem o campo, desde a
   *  primeira factura. Escreve-o a base (`casas.acerto_desde`). */
  acertoDesde?: string;
};

/** Quantos quartos diz uma tipologia: o T2 tem dois, o T3+1 tem três (o "+1"
 *  é uma divisão que não é quarto), o T0 nenhum. `undefined` quando a tipologia
 *  não se lê — e então é `casasCoerentes` que o diz. */
export function quartosDaTipologia(tipologia: string): number | undefined {
  const m = /^T(\d+)(?:\+\d+)?$/i.exec(tipologia.trim());
  return m ? Number(m[1]) : undefined;
}

/** Quantos quartos tem uma casa, contados e nunca escritos:
 *    por quartos  as unidades quarto dela, que são os que se arrendam — o
 *                 Barreiro T4 tem cinco, porque a sala passou a quarto;
 *    inteira      os da tipologia, que a casa arrenda-se toda e tem uma unidade
 *                 só: a Moita T2 tem dois. Zero quando a tipologia não se lê.
 *  As unidades podem vir todas: contam-se as desta casa. */
export function numeroDeQuartos(
  casa: Pick<Casa, "id" | "regime" | "tipologia">,
  unidades: readonly Pick<Unidade, "casaId" | "tipo">[],
): number {
  if (casa.regime === "inteira") return quartosDaTipologia(casa.tipologia) ?? 0;
  return unidades.filter((u) => u.casaId === casa.id && u.tipo === "quarto").length;
}

/** A morada como o contrato a pede (`MORADA_IMOVEL`): a rua, o número e o
 *  andar, o código postal e a localidade — "Rua de exemplo 12, 2830-000
 *  Barreiro".
 *
 *  A `morada` pode já acabar na localidade, como as do seed ("Rua de exemplo 12,
 *  Barreiro"), ou não, como a de uma casa que se escreveu campo a campo no "Nova
 *  casa"; nos dois casos a localidade entra uma vez, a seguir ao código postal.
 *  Uma morada que já traga o código postal fica como está. Sem código postal, a
 *  morada vai como foi escrita. */
export function moradaCompleta(casa: Pick<Casa, "morada" | "codigoPostal" | "localidade">): string {
  const morada = casa.morada.trim();
  const codigo = (casa.codigoPostal ?? "").trim();
  const localidade = casa.localidade.trim();
  if (!codigo || morada.includes(codigo)) return morada;
  return [ruaSemALocalidade(casa), `${codigo} ${localidade}`.trim()].filter(Boolean).join(", ");
}

/** A morada com a localidade e sem o código postal — "Rua Nova 5, 2.º Esq.,
 *  Almada" —, que é como a escrevem o regulamento (a linha "Morada" da ficha da
 *  casa, no anexo de todos os contratos), a página pública dele e as condições
 *  do convite. O regulamento decidiu não escrever o código postal; a terra,
 *  escreve-a sempre.
 *
 *  Uma morada que já acabe na localidade, como as do seed ("…, Barreiro"), ou
 *  que a traga a seguir ao código postal ("…, 2800-100 Almada"), fica como
 *  está, e por isso os regulamentos e os convites das casas do seed não mudam.
 *  Sem morada, devolve vazio, para quem a lê dizer que falta, e não escrever só
 *  a terra. */
export function moradaComLocalidade(casa: Pick<Casa, "morada" | "localidade">): string {
  const morada = casa.morada.trim();
  const localidade = casa.localidade.trim();
  if (!morada) return "";
  if (!localidade) return morada;
  const emMinusculas = morada.toLocaleLowerCase("pt-PT");
  const terra = localidade.toLocaleLowerCase("pt-PT");
  const antes = morada.charAt(morada.length - terra.length - 1);
  const jaATraz = emMinusculas.endsWith(terra) && (antes === " " || antes === ",");
  return jaATraz ? morada : `${morada}, ${localidade}`;
}

/** A morada sem a localidade no fim, quando a traz: "Rua de exemplo 12,
 *  Barreiro" dá "Rua de exemplo 12"; "Rua Nova 5, 2.º Esq." fica igual. */
function ruaSemALocalidade(casa: Pick<Casa, "morada" | "localidade">): string {
  const morada = casa.morada.trim();
  const localidade = casa.localidade.trim();
  const fim = `, ${localidade}`.toLocaleLowerCase("pt-PT");
  return localidade && morada.toLocaleLowerCase("pt-PT").endsWith(fim)
    ? morada.slice(0, morada.length - fim.length)
    : morada;
}

/** "HH:MM" a "HH:MM", como o horário das zonas. Pode atravessar a meia-noite:
 *  o silêncio vai das 23:00 às 08:00. */
export type PeriodoDoDia = { das: string; as: string };

export type DiaDaSemana = "segunda" | "terca" | "quarta" | "quinta" | "sexta" | "sabado" | "domingo";

/** Os dias da semana pela ordem portuguesa, a começar à segunda, com o nome
 *  por extenso e em minúscula, que é como entra a meio de uma frase ("à
 *  sexta-feira"). */
export const DIAS_DA_SEMANA: { id: DiaDaSemana; nome: string }[] = [
  { id: "segunda", nome: "segunda-feira" },
  { id: "terca", nome: "terça-feira" },
  { id: "quarta", nome: "quarta-feira" },
  { id: "quinta", nome: "quinta-feira" },
  { id: "sexta", nome: "sexta-feira" },
  { id: "sabado", nome: "sábado" },
  { id: "domingo", nome: "domingo" },
];

/** Um dos serviços que a Taxa de Serviços e Manutenção pode incluir (2.4 do
 *  Regulamento Interno, 3.3 do contrato). */
export type ServicoDaTaxa =
  | "limpeza" | "condominio" | "reparacoes" | "internet" | "entretenimento" | "reservas" | "manutencao";

/** Os serviços da taxa, pela ordem do ponto 2.4.
 *    `nome`           o rótulo curto, para uma lista ou uma caixa de escolha;
 *    `noRegulamento`  as palavras do 2.4, tal e qual, artigo incluído, para o
 *                     regulamento as juntar sem mudar uma vírgula ao texto
 *                     jurídico. O do condomínio leva a condição que o original
 *                     lhe põe. */
export const SERVICOS_DA_TAXA: { id: ServicoDaTaxa; nome: string; noRegulamento: string }[] = [
  { id: "limpeza", nome: "Limpeza semanal das zonas comuns", noRegulamento: "a limpeza semanal das zonas comuns" },
  {
    id: "condominio", nome: "Despesas de condomínio",
    noRegulamento: "as despesas de condomínio quando o imóvel esteja integrado em propriedade horizontal",
  },
  { id: "reparacoes", nome: "Reparações", noRegulamento: "as reparações" },
  { id: "internet", nome: "Internet", noRegulamento: "o acesso à internet" },
  {
    id: "entretenimento", nome: "Plataformas de entretenimento",
    noRegulamento: "o acesso a plataformas de entretenimento",
  },
  { id: "reservas", nome: "Gestão de reservas", noRegulamento: "a gestão de reservas através da aplicação" },
  { id: "manutencao", nome: "Manutenção de equipamentos", noRegulamento: "a manutenção de equipamentos" },
];

/** As regras de uma casa por quartos que o Regulamento Interno escreve, cada
 *  uma no ponto de onde vem:
 *    `silencio`          12.7 · o período de silêncio obrigatório, nos dias
 *                        úteis e aos sábados, domingos e feriados;
 *    `pernoitas`         8.2 · quantas noites uma visita pode ficar, em cada
 *                        período de quantos dias, sem autorização escrita;
 *    `aguaQuente`        6.1 · por acumulação (termoacumulador partilhado, com
 *                        os limites de banhos seguidos) ou instantânea
 *                        (esquentador ou caldeira, sem eles);
 *    `videovigilancia`   8.4 · se há câmaras nas zonas comuns de acesso, e
 *                        onde. Nunca dentro dos quartos nem das casas de banho,
 *                        que o próprio 8.4 proíbe — e por isso o sítio é escrito
 *                        e não escolhido de uma lista que um dia os tivesse;
 *    `servicos`          2.4 · os serviços que a taxa inclui nesta casa, pela
 *                        ordem de `SERVICOS_DA_TAXA`: uma moradia não tem
 *                        condomínio;
 *    `diaDaLimpeza`      13.2 · o dia da limpeza semanal das zonas comuns. Não
 *                        tem valor no Regulamento, que o deixa para a entrada:
 *                        uma casa que não o diga fica com a falta escrita no
 *                        regulamento dela, como um dado que falta a um
 *                        contrato;
 *    `grupoDeResidentes` 14.1 e 14.3 · onde se trata a convivência do dia a
 *                        dia, como entra na tabela dos canais. */
export type RegrasDaCasa = {
  silencio: { diasUteis: PeriodoDoDia; fimDeSemana: PeriodoDoDia };
  pernoitas: { noites: number; emDias: number };
  aguaQuente: "acumulacao" | "instantanea";
  videovigilancia: { existe: false } | { existe: true; onde: string };
  servicos: ServicoDaTaxa[];
  diaDaLimpeza?: DiaDaSemana;
  grupoDeResidentes: string;
};

/** O que o Regulamento Interno diz quando a casa não diz outra coisa: os
 *  valores do original (`template_regulation/`), e mais nenhuns.
 *
 *  A água quente por acumulação é a que o 6.1 descreve e a que limita os
 *  banhos; a instantânea é a excepção que lá se ressalva. A videovigilância
 *  não existe, que é o que o 8.4 supõe até a casa dizer que a tem. Os serviços
 *  são os sete do 2.4. O dia da limpeza não está aqui porque o original não o
 *  tem. */
export const REGRAS_DO_REGULAMENTO: RegrasDaCasa = {
  silencio: { diasUteis: { das: "23:00", as: "08:00" }, fimDeSemana: { das: "00:00", as: "09:00" } },
  pernoitas: { noites: 3, emDias: 30 },
  aguaQuente: "acumulacao",
  videovigilancia: { existe: false },
  servicos: SERVICOS_DA_TAXA.map((s) => s.id),
  grupoDeResidentes: "grupo de WhatsApp da casa",
};

/** As regras de uma casa, já juntas: as que ela diz e, no resto, as do
 *  Regulamento. `null` numa casa arrendada inteira, que não as tem.
 *
 *  Regra a regra e não com um `...`: uma regra que a casa escrevesse a
 *  `undefined` apagava a do Regulamento em vez de a deixar valer. */
export function regrasDe(casa: Pick<Casa, "regime" | "regras">): RegrasDaCasa | null {
  if (casa.regime !== "quartos") return null;
  const r = casa.regras ?? {};
  const d = REGRAS_DO_REGULAMENTO;
  const diaDaLimpeza = r.diaDaLimpeza ?? d.diaDaLimpeza;
  return {
    silencio: r.silencio ?? d.silencio,
    pernoitas: r.pernoitas ?? d.pernoitas,
    aguaQuente: r.aguaQuente ?? d.aguaQuente,
    videovigilancia: r.videovigilancia ?? d.videovigilancia,
    servicos: r.servicos ?? d.servicos,
    ...(diaDaLimpeza ? { diaDaLimpeza } : {}),
    grupoDeResidentes: r.grupoDeResidentes ?? d.grupoDeResidentes,
  };
}

/* --- O endereço do regulamento ---------------------------------------------- */

/** O alfabeto das chaves e das ligações: o dos tokens do convite
 *  (`contratacao/rascunhos.ts`), sem 0 e o, 1 e l, que se confundem quando
 *  alguém dita uma ligação ao telefone. Trinta e dois símbolos, para o resto da
 *  divisão de um byte não pender para nenhum. */
export const ALFABETO_DAS_LIGACOES = "abcdefghijkmnpqrstuvwxyz23456789";

/** Quantos símbolos tem a chave do regulamento: os do token do convite, 120
 *  bits. */
export const TAMANHO_DA_CHAVE_DO_REGULAMENTO = 24;

/** Uma chave nova, para a casa que nasce. Ao acaso pelo `crypto` do browser,
 *  e só pelo `Math.random` onde ele não exista — que não é nenhum browser onde
 *  a app corra. */
export function novaChaveDoRegulamento(): string {
  const bytes = new Uint8Array(TAMANHO_DA_CHAVE_DO_REGULAMENTO);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (b) => ALFABETO_DAS_LIGACOES[b % ALFABETO_DAS_LIGACOES.length]).join("");
}

/** O caminho do regulamento de uma casa, dentro da app. A ligação inteira, a
 *  que se copia, junta-lhe a origem (`ligacaoParaCa`, em `lib/partilhar.ts`),
 *  como a do convite: um caminho relativo não se cola numa conversa. */
export const enderecoDoRegulamento = (chave: string) => `/regulamento/${chave}`;

/** A casa de uma chave do regulamento, ou `undefined` quando a chave não é de
 *  nenhuma. Compara a chave inteira, e só ela: uma chave a que falte um
 *  símbolo, ou com maiúsculas, não é a mesma chave. */
export const casaDaChaveDoRegulamento = (chave: string, lista: readonly Casa[]) =>
  lista.find((c) => c.chaveDoRegulamento === chave);

/** A conta para onde a renda se transfere.
 *    `iban`     em grupos de quatro, como se lê num banco e como os modelos o
 *               querem escrito: "PT50 0000 0001 1111 1111 1111 1".
 *    `titular`  o nome como o banco o mostra a quem transfere. Numa conta de
 *               dois, os dois.
 *
 *  **É do senhorio, sempre.** A renda paga-se para a conta do proprietário até
 *  ao dia 8 do próprio mês (decisão do Bruno, 7 de outubro de 2026), e os
 *  modelos de casa inteira dizem-no com todas as letras: o pagamento a
 *  terceiro, a entidade gestora incluída, não libera o arrendatário (3.4). Até
 *  essa data a app mostrava aos residentes o IBAN da Hooses, Lda., que era
 *  mandá-los pagar a quem não pode receber. */
export type ContaDaRenda = { iban: string; titular: string };

/** O certificado de desempenho energético do imóvel. `validade` em
 *  "AAAA-MM-DD". A classe não está aqui porque nenhum modelo a pede; está no
 *  documento da casa, que é onde se vem confirmar. */
export type CertificadoEnergetico = { numero: string; validade: string };

/** A licença de utilização, nas três situações que os modelos de casa inteira
 *  preveem (DL 160/2006, art. 5.º, n.os 1 a 3), e das quais sai uma só:
 *    `emitida`     a normal: número, data e a câmara que a emitiu;
 *    `dispensada`  prédio anterior ao RGEU, de 7 de agosto de 1951, que não a
 *                  exige. Não leva mais nada: o documento autêntico que prova a
 *                  data de construção vai no Anexo II;
 *    `requerida`   pedida e ainda não emitida, com a data do pedido e a câmara
 *                  a que se pediu.
 *  Uma união e não três campos opcionais lado a lado: uma licença emitida e
 *  dispensada ao mesmo tempo não tem como se escrever.
 *
 *  `camara` é o nome completo da entidade, "Câmara Municipal do Barreiro", e
 *  não só o concelho: o "do" e o "de" não se adivinham.
 *
 *  **Os modelos de quarto só conhecem a emitida.** Uma casa por quartos com a
 *  licença dispensada ou requerida não tem como se escrever neles, e o
 *  documento diz que falta a licença. */
export type LicencaDeUtilizacao =
  | { situacao: "emitida"; numero: string; emitidaEm: string; camara: string }
  | { situacao: "dispensada" }
  | { situacao: "requerida"; pedidaEm: string; camara: string };

/** Quem é dono de uma casa e a dá de arrendamento: o Senhorio dos contratos.
 *
 *  Tudo o que os modelos pedem dele. **O nome, o email e o telemóvel sempre; o
 *  resto pode faltar**, como num inquilino, desde 12 de outubro de 2026: até lá
 *  os proprietários vinham todos do seed, completos, e com a casa configurável
 *  passaram a acrescentar-se no "Nova casa", muitas vezes antes de alguém ter o
 *  cartão de cidadão do dono à frente. O que falta não se esconde — a ficha
 *  escreve "Por preencher", e o documento do contrato escreve a falta no sítio
 *  dela e não segue para assinatura sem ela. Os do seed estão completos.
 *    `estadoCivil`    como se escreve no contrato, no género da pessoa e, sendo
 *                     casada, com o regime de bens: "casado sob o regime da
 *                     comunhão de adquiridos". É o regime que decide se o
 *                     cônjuge tem de consentir;
 *    `naturalidade`   freguesia e concelho, ou o país;
 *    `dataNascimento` "AAAA-MM-DD";
 *    `morada`         completa e com código postal: é o domicílio convencionado
 *                     para as cartas registadas do contrato.
 *
 *  **O cônjuge que não é dono.** Quem é casado num regime que não a separação
 *  de bens precisa do consentimento do cônjuge para dar de arrendamento (CC,
 *  art. 1682.º-A, n.º 1, al. a)), e os modelos de casa inteira têm um bloco
 *  para isso. `conjuge` existe só nesse caso: quando os dois são donos, os dois
 *  são proprietários e assinam como Senhorio, e não há nada a consentir. */
export type Proprietario = {
  id: string;
  nome: string;
  /** Nove algarismos, escritos em três grupos, como o dos inquilinos. */
  nif?: string;
  estadoCivil?: string;
  naturalidade?: string;
  dataNascimento?: string;
  documento?: DocumentoDeIdentificacao;
  morada?: string;
  email: string;
  telemovel: string;
  conjuge?: { nome: string; nif: string; documento: DocumentoDeIdentificacao };
};

/** Os proprietários de uma casa, pela ordem dela. Um id que não esteja na lista
 *  não aparece: é `proprietariosCoerentes` que o apanha, e não quem desenha. */
export const proprietariosDe = (casa: Pick<Casa, "proprietarios">, lista: readonly Proprietario[]) =>
  casa.proprietarios
    .map((id) => lista.find((p) => p.id === id))
    .filter((p): p is Proprietario => Boolean(p));

/** As três rubricas do pagamento mensal, com os nomes da cláusula terceira do
 *  contrato de arrendamento. A app não lhes inventa nomes: o que o inquilino lê
 *  na conta tem de ser o que assinou.
 *
 *  Vivem na unidade — que é o preço pedido —, no contrato — que é o preço
 *  acordado — e em cada pagamento — que é o preço daquele mês. Repetidas de
 *  propósito: a cláusula quarta manda actualizar a renda todos os anos, e um
 *  recibo de há dois anos tem de continuar a dizer o que na altura se pagou.
 *
 *  **Numa casa inteira, duas delas são quase sempre zero.** A água e a luz
 *  estão em nome de quem arrenda, e então não há provisão, não há taxa de
 *  serviços nem plafond, e não há acerto. Zero aqui quer dizer "não se cobra",
 *  e não "custa zero": quem as mostra pergunta primeiro a
 *  `rubricasCobradas`, e quem conta consumos pergunta a
 *  `temProvisaoDeConsumos`. */
export type Rubricas = {
  /** 3.1 · Renda Habitacional. O usufruto do quarto e das partes comuns, ou
   *  da casa toda quando se arrenda inteira.
   *  É a única das três que a cláusula quarta manda actualizar todos os anos
   *  pelo coeficiente do INE — "a renda estipulada por este contrato" é esta,
   *  e não o total. Aplicar o coeficiente à soma seria cobrar a mais sobre a
   *  água, a luz e a limpeza, todos os anos e de forma composta. */
  rendaHabitacional: number;
  /** 3.2 · Provisão para Encargos de Consumo (água e eletricidade). Valor mensal
   *  fixo, mas sujeito a acerto de contas se a facturação global exceder o
   *  limite do ponto 2.3 do Regulamento Interno. Zero quando a água e a luz
   *  estão em nome de quem arrenda, e aí não há acerto nenhum. */
  provisaoDeConsumos: number;
  /** 3.3 · Taxa de Serviços e Manutenção: limpeza semanal, despesas de
   *  condomínio, reparações, streaming, internet, gestão de reservas pela app e
   *  manutenção de equipamentos. Fixa, não sujeita a acerto de contas. */
  taxaDeServicos: number;
};

/** O que o residente paga num mês: as três rubricas somadas. Não é "a renda"
 *  — a renda é uma das três. */
export const totalMensal = (r: Rubricas) =>
  r.rendaHabitacional + r.provisaoDeConsumos + r.taxaDeServicos;

/** O que conta como renda para a Autoridade Tributária: só a Renda
 *  Habitacional. A provisão de consumos é dinheiro que passa pela gestão para
 *  pagar água e luz, e a taxa de serviços é a contrapartida de um serviço —
 *  nenhuma das duas é renda.
 *
 *  É por isto que as três rubricas são três campos e não um só. Juntá-las
 *  parece uma simplificação óbvia, porque andam quase sempre juntas, mas a
 *  informação perdida não se recupera: o recibo passaria a declarar o total, e
 *  um erro desses não dá erro em lado nenhum — dá uma nota de liquidação.
 *
 *  A app mantém os três separados e diz qual é a base. Se a repartição é aceite
 *  como está desenhada é matéria de quem faz a contabilidade, não desta app. */
export const baseTributavel = (r: Rubricas) => r.rendaHabitacional;

/** Os nomes das rubricas, tal como a cláusula terceira os escreve. O curto é
 *  para caber numa linha de lista; o longo é o que vai numa ficha ou num
 *  recibo, e não se abrevia. */
export const RUBRICAS: { campo: keyof Rubricas; longo: string; curto: string; clausula: string }[] = [
  { campo: "rendaHabitacional", longo: "Renda Habitacional", curto: "Renda", clausula: "3.1" },
  {
    campo: "provisaoDeConsumos",
    longo: "Provisão para Encargos de Consumo",
    curto: "Consumos",
    clausula: "3.2",
  },
  {
    campo: "taxaDeServicos",
    longo: "Taxa de Serviços e Manutenção",
    curto: "Serviços",
    clausula: "3.3",
  },
];

/** As rubricas que um preço cobra mesmo, pela ordem da cláusula terceira.
 *
 *  A renda habitacional fica sempre — é o arrendamento, e uma renda de zero
 *  seria um erro a mostrar e não a esconder. As outras duas só quando não são
 *  zero: numa casa inteira com a água e a luz em nome de quem lá mora, "Provisão
 *  para Encargos de Consumo 0,00 €" é uma linha a explicar uma coisa que o
 *  contrato não tem. */
export const rubricasCobradas = (r: Rubricas) =>
  RUBRICAS.filter((x) => x.campo === "rendaHabitacional" || r[x.campo] > 0);

/** Se há provisão de consumos, e portanto plafond, facturas a repartir e
 *  acerto. É a pergunta que se faz antes de qualquer conta de consumos, para
 *  que nenhuma divida por um plafond que não existe. */
export const temProvisaoDeConsumos = (r: Pick<Rubricas, "provisaoDeConsumos">) =>
  r.provisaoDeConsumos > 0;

/** O que um contrato arrenda — um quarto, ou a casa inteira —, e o preço que
 *  se pede por isso.
 *
 *  É a unidade de cobrança do SaaS: paga-se por unidade activa, que é a que tem
 *  um contrato em vigor. Uma casa arrendada inteira conta como uma, tenha os
 *  quartos que tiver — ver `unidadesActivas`, na camada da gestão.
 *
 *  **Não diz se está ocupada nem quem lá mora**, e não é esquecimento. O quarto
 *  teve `estado` e `inquilinoId`, e os dois repetiam o que os contratos já
 *  dizem — ocupado é ter um contrato em vigor hoje, reservado é ter um assinado
 *  que ainda não começou, disponível é o resto. Guardados ao lado, chegaram a
 *  contradizê-los em quatro quartos: "ocupado" sem contrato nenhum. Um estado
 *  escrito à mão fica velho no dia em que um contrato acaba, e um contado não
 *  fica nunca. Conta-se na camada da gestão, a partir dos contratos.
 *
 *  O tipo tem de bater com o regime da casa: quartos numa casa por quartos, uma
 *  só do tipo casa numa casa inteira, com o nome `NOME_DA_CASA_INTEIRA`. Quem o
 *  garante é `casasCoerentes`. */
export type Unidade = {
  id: string; casaId: string; tipo: TipoDeUnidade; nome: string;
  /** Igual à provisão de consumos, desde 25 de outubro de 2026 (caderno das
   *  contas do excedente, decisão 1): o limite de cada contrato é a provisão que
   *  ele assinou (`plafondDoContrato`), como o 2.3 do Regulamento Interno diz, e
   *  já não se escreve à parte. A coluna da base é obrigatória, e a loja das
   *  casas escreve-lhe a provisão até ela se apagar. Só o gráfico do ano do
   *  residente ainda a lê, até as contas passarem à base. */
  plafondDeConsumo: number;
} & Rubricas & AtributosDoQuarto;

/** O que distingue um quarto de outro na mesma casa, além do preço (decisão do
 *  Bruno, 7 de outubro de 2026). **Só nos quartos** — uma casa inteira não tem
 *  "casa de banho privativa" —, e `casasCoerentes` não os deixa numa unidade do
 *  tipo casa. **Todos opcionais**: chegam quando alguém vai ver o quarto com uma
 *  fita métrica, e o que falta lê-se "Por preencher", como o NIF de um inquilino.
 *    `area`         em metros quadrados, com décimas se as houver;
 *    `casaDeBanho`  privativa (dentro do quarto, só dele) ou partilhada;
 *    `cama`         de solteiro ou de casal;
 *    `exterior`     varanda, janela para a rua, ou nenhum dos dois — um quarto
 *                   interior, com janela para um saguão ou para o corredor. O
 *                   "nenhum" é uma resposta, e não a falta dela;
 *    `mobilado`     se tem mobília. */
export type AtributosDoQuarto = {
  area?: number;
  casaDeBanho?: CasaDeBanhoDoQuarto;
  cama?: CamaDoQuarto;
  exterior?: ExteriorDoQuarto;
  mobilado?: boolean;
};

export type CasaDeBanhoDoQuarto = "privativa" | "partilhada";
export type CamaDoQuarto = "solteiro" | "casal";
export type ExteriorDoQuarto = "varanda" | "janela" | "nenhum";

/** Os nomes dos atributos do quarto, pela ordem por que se lêem. Uma lista só,
 *  para `casasCoerentes`, a loja e quem os escreve não discordarem sobre quais
 *  são. */
export const ATRIBUTOS_DO_QUARTO: readonly (keyof AtributosDoQuarto)[] = [
  "area", "casaDeBanho", "cama", "exterior", "mobilado",
];

/** O nome da unidade de uma casa arrendada inteira. É um só e é fixo: é o que
 *  a coluna dos quartos e a ficha escrevem, e o que `casasCoerentes` exige. */
export const NOME_DA_CASA_INTEIRA = "Casa inteira";

/** Quem arrenda, ou arrendou.
 *
 *  **Não diz onde mora.** Teve `quartoId`, que repetia o contrato e tinha de
 *  bater com ele à mão — é a regra de sempre, o que se pode contar não se
 *  guarda. A unidade e a casa de alguém saem do contrato dessa pessoa, por
 *  `contratoActualDe`.
 *
 *  Não tem `desde`. Tinha, e estava errado em quatro dos cinco: é o início do
 *  primeiro contrato da pessoa, e isso conta-se.
 *
 *  **O NIF, o documento e o contacto de emergência são opcionais**, e não por
 *  desleixo: a ficha do inquilino é feita para mostrar o que falta. Quem assina
 *  hoje e entra daqui a um mês ainda está a entregar os papéis, e a gestão tem
 *  de ver "Por preencher" na linha — esconder a linha era esconder o trabalho
 *  que há para fazer. O mesmo vale para o estado civil, a naturalidade e a data
 *  de nascimento, que chegaram a 7 de outubro de 2026 com a contratação: o DL
 *  160/2006 (art. 2.º, al. a)) pede-os no contrato, e quem os dá é a própria
 *  pessoa, no formulário do convite. */
export type Inquilino = {
  id: string; nome: string; email: string; telemovel: string;
  /** A fotografia que a pessoa carregou, quando carregou. Sem ela, a app
   *  desenha o ícone de pessoa no azulejo dos outros ícones, e nunca as
   *  iniciais (ver componentes/Pessoa.tsx). */
  fotografia?: string;
  /** Nove algarismos, escritos em três grupos: "123 456 789". É o que vai no
   *  recibo de renda do Portal das Finanças, e por isso a gestão precisa dele
   *  antes do primeiro recibo. */
  nif?: string;
  documento?: DocumentoDeIdentificacao;
  emergencia?: ContactoDeEmergencia;
  /** Como se escreve no contrato, no género que a pessoa escolheu: "solteira",
   *  "casado". Escolhido por ela e não deduzido do nome, pela razão do
   *  `tratamento` da gestão. */
  estadoCivil?: string;
  /** Freguesia e concelho, ou o país: "Setúbal", "Recife, Brasil". */
  naturalidade?: string;
  /** "AAAA-MM-DD". */
  dataNascimento?: string;
};

/** O documento com que a pessoa se identificou ao assinar. Um só: é o que
 *  está no contrato, e quem o renova traz o novo. */
export type DocumentoDeIdentificacao = {
  tipo: "Cartão de Cidadão" | "Passaporte" | "Título de residência";
  numero: string;
  /** "AAAA-MM-DD". Um documento caducado não invalida o contrato, mas é a
   *  gestão que tem de pedir o novo. */
  validade: string;
};

/** A quem ligar se acontecer alguma coisa a quem lá mora. Quase nunca é outro
 *  titular do mesmo contrato: numa urgência, quem mora ao lado já lá está. */
export type ContactoDeEmergencia = {
  nome: string;
  /** "Mãe", "Irmão", "Companheira": a relação dita pela pessoa, e não um
   *  valor de uma lista. */
  relacao: string;
  /** No formato dos outros telemóveis, "+351 91 234 56 78". */
  telemovel: string;
};
export type Contrato = {
  id: string; unidadeId: string;
  /** Quem assina, o principal primeiro. Um num quarto; um casal ou uma família
   *  numa casa inteira. O principal é quem a gestão contacta primeiro e quem
   *  aparece sozinho onde só cabe um nome; os outros têm os mesmos direitos
   *  dentro da app — a conta, as rendas, o grupo, os documentos. */
  titulares: string[];
  inicio: string; fim: string;
  /** 3.4 · paga na assinatura, devolvida após vistoria de saída (3.5). */
  caucao: number;
  /** O id do contrato que este renova: a mesma unidade e os mesmos titulares,
   *  a começar depois de o outro acabar. Aponta para trás, e só para trás — o
   *  contrato que renova é que sabe o que renova; o renovado não se reescreve
   *  quando a renovação se assina, e a ida no outro sentido conta-se
   *  (`renovacaoDe`). Quem muda de quarto não renova: assina outro contrato,
   *  noutra unidade. */
  renovaDe?: string;
  /** "AAAA-MM-DD" em que a caução entrou. Paga-se na assinatura (3.4); sem
   *  data, ainda está por receber. O estado conta-se com `estadoDaCaucao`. */
  caucaoRecebidaEm?: string;
  /** A devolução, depois da vistoria de saída (3.5). Um `valor` abaixo da
   *  `caucao` quer dizer que se reteve a diferença, e então o `motivo` é
   *  obrigatório: uma retenção sem razão escrita é a primeira coisa que o
   *  inquilino contesta, e com razão. Quanto se reteve conta-se
   *  (`caucaoRetida`), não se guarda. */
  caucaoDevolvida?: { data: string; valor: number; motivo?: string };
  /** "AAAA-MM-DD" em que o senhorio comunicou o contrato às Finanças. É dele
   *  a obrigação, e não da app: aqui fica só a data, para a gestão ver de
   *  relance os que ainda faltam. Numa renovação por aditamento é o dia em que
   *  se comunicou a alteração (a nova data de termo), e não o contrato. Marca-se
   *  na ficha (`registar_comunicacao_as_financas`), e é o que fecha os alertas da
   *  comunicação (`gestao/alertasLegais.ts`). */
  comunicadoAsFinancas?: string;
  /** "AAAA-MM-DD" em que se assinou o aditamento de renovação, só numa
   *  renovação que nasceu dele (`registar_renovacao`, desde 28 de outubro de
   *  2026, caderno `docs/cadernos/2026-10-28-alertas-legais.md`). É o mesmo
   *  contrato do anterior com outra data de termo: a mesma unidade, os mesmos
   *  titulares e as mesmas condições, sem documento gerado, e nas Finanças uma
   *  alteração, que se comunica até ao fim do mês seguinte ao do aditamento. */
  aditamentoEm?: string;
  /** Se o contrato se renova sozinho no termo, como alguns contratos de fora
   *  dizem. Os modelos da Hooses afastam-no (2.3 e 2.4 do quarto, 2.2 da casa
   *  inteira), e por isso só existe, verdadeiro, quando a gestão o escolheu na
   *  importação ou na ficha. A app não renova nada: o contrato continua a acabar
   *  no termo, e só se calam os alertas da renovação. */
  renovaAutomaticamente?: boolean;
  /** A empresa que arrenda, quando é uma empresa (caderno
   *  `docs/cadernos/2026-11-11-empresa-arrendataria.md`): o id dela, na loja das
   *  empresas. É ela a arrendatária — assina, paga e recebe os recibos —, e os
   *  `titulares` são os residentes que ela indica: são eles que moram, e tudo o
   *  que é do residente (a conta, o grupo, as reservas, os códigos) continua a
   *  ler os titulares. Só existe quando há empresa. */
  empresa?: string;
  /** Se a empresa retém IRS na fonte sobre a renda habitacional (art. 101.º,
   *  n.º 1, al. e), do CIRS; caderno da empresa arrendatária, decisão 6). Só
   *  existe, verdadeiro, num contrato com empresa que retém. Fixa-se ao nascer o
   *  contrato, a partir da empresa, e a gestão muda-o na ficha (a dispensa do
   *  art. 101.º-B é do senhorio, e não da empresa). Conta para todos os meses do
   *  contrato. É o contrato que o diz, e não a empresa, porque o residente não
   *  lê as empresas e tem de contar o mesmo que a gestão. */
  retemNaFonte?: true;
  /** De onde veio, quando não veio dos modelos da app: `"importado"` num
   *  contrato que já estava assinado fora dela e a gestão importou, com o
   *  ficheiro (`contratacao/importados.ts`, desde 12 de outubro de 2026). Só
   *  existe nesses. É o que a ficha mostra, o que diz que o documento é o
   *  ficheiro e não o texto dos modelos, e o que tira o contrato do limite de
   *  dois titulares, que é dos modelos e não da lei. Os pormenores da
   *  importação vivem nos três campos de baixo, desde a fase 3 da passagem ao
   *  servidor, em que o importado passou a gravar o contrato na base. */
  origem?: "importado";
  /** Num importado: o dia em que se celebrou ("AAAA-MM-DD"), que a lei pede e
   *  que é a data do documento. */
  celebradoEm?: string;
  /** Num importado: quando se importou, "AAAA-MM-DDTHH:MM". */
  importadoEm?: string;
  /** Quando o contrato entrou na app, como a base o guarda: o instante, com o
   *  fuso ("2026-11-12T10:30:00.123+00:00"). É o dia em que se fez, num
   *  contrato que não foi importado, e é por ele que os Quartos lêem o preço que
   *  se pedia quando se fez (`pedidoADataDoContrato`, caderno
   *  `docs/cadernos/2026-11-11-quartos.md`, decisão 6). Só o lê a base (a coluna
   *  `criado_em`, que a base escreve); um contrato do exemplo não o tem. */
  criadoEm?: string;
  /** Num contrato que saiu de um rascunho: quando o rascunho se preparou, na
   *  hora de Lisboa e sem fuso ("AAAA-MM-DDTHH:MM", o `criadoEm` do rascunho).
   *  É quando as condições se propuseram do preço pedido da unidade, e é por ele,
   *  e não pela assinatura, que os Quartos lêem o que se pedia
   *  (`pedidoADataDoContrato`). Não se guarda no contrato: a vista da gestão
   *  junta-o do rascunho (`fonteDaGestao`). */
  preparadoEm?: string;
  /** Num importado: o ficheiro, o nome, o tipo e o tamanho. Os bytes estão no
   *  armazenamento de ficheiros (`lib/documentos.ts`). */
  ficheiro?: { nome: string; tipo: string; bytes: number };
  /** "AAAA-MM-DD": o último dia do contrato quando acabou, ou vai acabar, antes
   *  do prazo, ou o próprio `fim` quando a gestão registou que não se renova.
   *  Só existe com uma cessação registada, e escreve-o a base (a coluna
   *  `termina_em`, que só as funções da cessação escrevem). O `fim` continua a
   *  ser o prazo assinado, que é o que o PDF escreve; quem quer saber se o
   *  contrato ainda está vivo lê `fimEfectivo` (caderno
   *  `docs/cadernos/2026-10-12-terminar-e-renovar.md`, secção 1). Num contrato
   *  revogado antes de começar é a véspera do início (`chegouAVigorar`). */
  terminaEm?: string;
  /** A cessação em vigor, quando a há: como acaba, quando chegou a comunicação
   *  e quando produz efeito. Vem da tabela `cessacoes`, pela loja dos
   *  contratos. */
  cessacao?: Cessacao;
  /** A saída, quando se registou: as chaves, a vistoria e os danos (tabela
   *  `saidas`, caderno do terminar e renovar, secção 3). */
  saida?: Saida;
  /** A liquidação da caução, quando se fez: o que se retém, parcela a parcela,
   *  o valor congelado para os consumos e o acerto dele (tabela `liquidacoes`,
   *  secção 4). Com ela, o `caucaoDevolvida` conta-se dela e das devoluções
   *  (`contratos/caucao.ts`). */
  liquidacao?: Liquidacao;
  /** As vezes em que se devolveu dinheiro da caução, pela ordem dos dias
   *  (tabela `devolucoes_de_caucao`). */
  devolucoes?: Devolucao[];
  /** Os pagamentos da dívida do contrato fora das rendas: a da saída e a de
   *  consumos, cada um com o dia e o valor (tabela `pagamentos_de_dividas`,
   *  caderno das contas do excedente, decisão 14). */
  dividasPagas?: PagamentoDeDivida[];
  /** O que a gestão decidiu sobre um contrato que acabou (tabela
   *  `casos_dos_contratos`, que o inquilino não lê). **Encerrado, deixa de ser
   *  trabalho**: a dívida e a caução que tiver não contam como pendências, e o
   *  contrato é um "Terminado". Com `semConsumos`, a caução acertou-se sem
   *  cobrar os consumos acima do limite. */
  caso?: { encerradoEm?: string; motivo?: string; nota?: string; semConsumos?: true };
  /** O que o contrato paga a mais nos consumos, mês a mês, e para onde vai: os
   *  lançamentos dele, e os que vão para a caução dele (vindos de um contrato
   *  que este renova). Junta-os a fonte da gestão e a do residente, da loja dos
   *  meses de consumos (`consumos/loja.ts`); a loja dos contratos não os traz. */
  consumos?: LancamentoDoContrato[];
} & Rubricas;

/** Um lançamento do excedente dos consumos, como um contrato o lê: o mês, o que
 *  se lançou (a mais, ou a menos), para onde vai e onde já entrou, e o dia em
 *  que o mês fechou (ou em que o lançamento mudou de destino). */
export type LancamentoDoContrato = {
  id: number;
  contratoId: string;
  /** "AAAA-MM". */
  mes: string;
  lancado: number;
  destino?: "renda" | "caucao" | "divida" | "devolver";
  rendaContratoId?: string;
  rendaMes?: string;
  caucaoContratoId?: string;
  naLiquidacao?: string;
  noAcerto?: number;
  em: string;
};

/** Um pagamento de uma dívida do contrato fora das rendas: a da saída (o que a
 *  liquidação deixou para lá da caução) ou a de consumos. Negativo, numa dívida
 *  de consumos, é dinheiro que voltou a quem pagou a mais. */
export type PagamentoDeDivida = {
  id: string;
  origem: "saida" | "consumos";
  data: string;
  valor: number;
  nota?: string;
  /** Num acerto entre a diferença a devolver dos consumos e a dívida da saída
   *  (`acertar_as_dividas`), o registo do outro lado: desfazer um desfaz os dois. */
  compensa?: string;
};

/** Um acerto do valor congelado: os consumos que esperavam pela caução (os
 *  meses fechados depois da liquidação), com o excedente líquido deles, e se
 *  devolveu o que sobrava do congelado (`liberta`), que é quando a caução deixa
 *  de receber excedentes. Há tantos quantos for preciso (decisão 13). */
export type AcertoDoCongelado = {
  id: number;
  em: string;
  excedente: number;
  liberta: boolean;
  nota?: string;
};

/** Como acaba um contrato, quando a gestão o regista: a **denúncia** é do
 *  arrendatário; a **revogação**, das duas partes, por escrito; a
 *  **resolução**, do Senhorio, por incumprimento; a **caducidade** é o fim do
 *  prazo, quando se regista que não se renova. Os modelos não têm oposição à
 *  renovação nem denúncia pelo Senhorio: os contratos não se renovam sozinhos e
 *  caducam no termo (2.3 e 2.4 do quarto, 2.2 e 2.3 da casa inteira). */
export type FormaDaCessacao = "denuncia" | "revogacao" | "resolucao" | "caducidade";

/** Como chegou a comunicação. Na casa inteira a denúncia é por carta registada
 *  com aviso de recepção ou em mão, nunca por email (13.5 e 16.2); no quarto
 *  conta a recepção, também por email (14.2 do regulamento). */
export type MeioDaComunicacao = "email" | "carta-registada" | "em-mao" | "outro";

export type Cessacao = {
  id: string;
  forma: FormaDaCessacao;
  /** "AAAA-MM-DD": o dia em que a comunicação chegou, o do acordo escrito, ou o
   *  da decisão de não renovar. Opcional só na caducidade. */
  comunicadaEm?: string;
  meio?: MeioDaComunicacao;
  /** "AAAA-MM-DD": o último dia do contrato. É o `terminaEm` dele. */
  efeitoEm: string;
  nota?: string;
  /** Quando se registou, "AAAA-MM-DDTHH:MM". */
  registadaEm: string;
  /** Numa renovação revogada antes de começar, se a caução que tinha passado do
   *  contrato anterior voltou para ele (`privado.devolver_caucao_ao_anterior`):
   *  a renovação fica sem caução recebida, e não por confirmar. */
  caucaoVoltou?: true;
};

/** De onde vem o valor de um dano encontrado na vistoria: um artigo do
 *  recheio-tipo, uma intervenção do tarifário (os das Definições), ou escrito à
 *  mão, com a factura (11.8 do regulamento de quarto, 8.7 do de casa inteira). */
export type OrigemDoDano = "recheio" | "tarifario" | "mao";

/** Um dano da vistoria de saída. Guarda-se a fotografia do que se aplicou — o
 *  nome, o valor de referência, o acréscimo e o valor final —, e não só a
 *  linha do recheio, que pode mudar ou sair nas Definições. */
export type Dano = {
  id: string;
  origem: OrigemDoDano;
  descricao: string;
  /** O valor de referência do recheio ou do tarifário (a mão de obra, numa
   *  intervenção que soma o valor de um artigo). */
  referencia?: number;
  /** A percentagem acrescida ao valor de referência: os 20 % do 10.5 do
   *  regulamento de quarto, no recheio; zero nos outros. */
  acrescimo?: number;
  /** Numa intervenção que soma o valor de um artigo ("Mão de obra, somada ao
   *  valor da fechadura"), o artigo e o valor dele. */
  soma?: { artigo: string; valor: number };
  /** O que se imputa. */
  valor: number;
};

/** A saída de um contrato: o dia em que as chaves foram entregues — todas, com
 *  as cópias (5.2 do regulamento de casa inteira) —, a vistoria e os danos.
 *  Uma saída antes do dia de efeito não muda o dia de efeito: a renda é devida
 *  até lá (10.4 do regulamento de quarto, 13.3 da casa inteira). */
export type Saida = {
  id: string;
  chavesEm: string;
  chavesTodas: boolean;
  vistoriaEm?: string;
  presentes?: string;
  danos: Dano[];
  nota?: string;
  /** Quando se registou ou mudou por último, "AAAA-MM-DDTHH:MM". */
  registadaEm: string;
};

/** O que é uma parcela retida da caução. Contam como renda, e entram na base
 *  da comissão, as rendas (que ficam pagas, "abatidas na caução"), as do
 *  pré-aviso em falta e a cláusula penal; os danos, a limpeza, os consumos, os
 *  encargos e as outras são receita sem comissão (decisão 7 do caderno do
 *  terminar e renovar). */
export type TipoDaParcela = "renda" | "preaviso" | "penal" | "dano" | "limpeza" | "consumos" | "encargos" | "outra";

export type ParcelaDaCaucao = {
  id: string;
  tipo: TipoDaParcela;
  descricao: string;
  valor: number;
  /** A cláusula ou o ponto que a funda ("10.4 do regulamento"). */
  base?: string;
  /** Numa renda, o mês ("AAAA-MM") que fica pago com a caução. */
  mes?: string;
  /** Obrigatório numa parcela sem base: o que a funda, por escrito. */
  motivo?: string;
  /** Na parcela dos consumos que a base escreve ao liquidar: os lançamentos dos
   *  meses fechados que ela leva (caderno das contas do excedente, decisão 13). */
  lancamentos?: number[];
  /** Só na proposta: o lugar dessa parcela, que a base preenche com os
   *  lançamentos que esperam pela caução nesse instante. */
  automatica?: true;
};

/** A liquidação da caução: o que se retém, o valor congelado para os consumos
 *  por facturar (10.6 do regulamento de quarto) e o acerto dele quando a
 *  factura chega. O que se devolve e o que fica em dívida contam-se
 *  (`contratos/caucao.ts`). */
export type Liquidacao = {
  id: string;
  liquidadaEm: string;
  parcelas: ParcelaDaCaucao[];
  /** O valor congelado; zero quando não há. */
  congelado: number;
  congeladoAte?: string;
  congeladoMotivo?: string;
  /** Os acertos do valor congelado, pela ordem em que se fizeram (tabela
   *  `acertos_do_congelado`): o que passar do congelado fica em dívida de
   *  consumos. */
  acertos: AcertoDoCongelado[];
  /** Até quando se devolve o resto: 10 dias depois da vistoria no quarto
   *  (10.7), 30 depois da restituição na casa inteira (15.3). */
  devolverAte?: string;
  nota?: string;
  registadaEm: string;
};

/** Uma vez em que se devolveu dinheiro da caução: o resto, na liquidação, e o
 *  que sobrou do congelado, no acerto. */
export type Devolucao = { id: string; data: string; valor: number; nota?: string };

/** Se uma pessoa assina um contrato, seja ou não a principal. */
export const eTitular = (c: Pick<Contrato, "titulares">, inquilinoId: string) =>
  c.titulares.includes(inquilinoId);

/** Em que ponto está um contrato num dia: já começou e ainda não acabou, ainda
 *  não começou, ou já acabou. Os dois extremos contam como dias do contrato,
 *  como em `contratoActualDe`.
 *
 *  É a mesma palavra e o mesmo critério da `Situacao` do residente
 *  (`residente/dados.ts`), escritos aqui como função para os dois lados os
 *  contarem da mesma maneira: a gestão não pode dizer "Saiu" de quem, do lado
 *  dele, ainda lá mora. */
export type SituacaoDoContrato = "emVigor" | "porComecar" | "terminado";

/** O último dia de um contrato, de facto: o da cessação, quando a há, e o prazo
 *  assinado quando não. É o que quer dizer "o contrato ainda está vivo", "a
 *  unidade fica livre", "até quando há rendas e consumos"; o `fim` sozinho é o
 *  prazo, para o PDF, a duração e a renovação. */
export const fimEfectivo = (c: Pick<Contrato, "fim" | "terminaEm">): string => c.terminaEm ?? c.fim;

/** Se o contrato chegou a ter um dia: um revogado antes de começar acaba na
 *  véspera do início, não ocupa a unidade, não deve renda e não pôs ninguém a
 *  morar lá. */
export const chegouAVigorar = (c: Pick<Contrato, "inicio" | "fim" | "terminaEm">) => fimEfectivo(c) >= c.inicio;

/** O dia em que um contrato acabou, para contar "há quantos dias" e desde
 *  quando a caução está por devolver: o fim efectivo, ou, num que não chegou a
 *  começar, o dia da revogação, que é quando se soube; o fim efectivo dele é a
 *  véspera do início, que pode ainda estar por vir. */
export function acabouEm(c: Pick<Contrato, "inicio" | "fim" | "terminaEm" | "cessacao">): string {
  const fim = fimEfectivo(c);
  if (chegouAVigorar(c)) return fim;
  const comunicada = c.cessacao?.comunicadaEm;
  return comunicada && comunicada < fim ? comunicada : fim;
}

/** Se um contrato já acabou num dia, para a caução: o fim efectivo já passou,
 *  ou, num que não chegou a começar, já se revogou (`acabouEm`) — a véspera do
 *  início pode estar semanas à frente, e a caução fica por devolver desde a
 *  revogação. É o mesmo critério para o estado da caução (`estadoDaCaucao`) e
 *  para a liquidar, para nunca ficar uma pendência sem gesto que a resolva. */
export const jaAcabou = (c: Pick<Contrato, "inicio" | "fim" | "terminaEm" | "cessacao">, dia: string) =>
  (chegouAVigorar(c) ? fimEfectivo(c) < dia : acabouEm(c) <= dia);

/** Os dias do contrato, de facto, incluem um dia: do início ao fim efectivo,
 *  os dois incluídos. */
export const vigoraEm = (c: Pick<Contrato, "inicio" | "fim" | "terminaEm">, dia: string) =>
  c.inicio <= dia && dia <= fimEfectivo(c);

export function situacaoDoContrato(
  c: Pick<Contrato, "inicio" | "fim" | "terminaEm">,
  hoje = new Date(),
): SituacaoDoContrato {
  const dia = diaEmIso(hoje);
  if (!chegouAVigorar(c)) return "terminado";
  if (c.inicio > dia) return "porComecar";
  if (fimEfectivo(c) < dia) return "terminado";
  return "emVigor";
}

/** O contrato de uma pessoa: o que está em vigor; não havendo, o próximo que
 *  vai começar; não havendo também, o último que teve. `undefined` para quem
 *  não tem contrato nenhum — e quem não tem contrato não tem casa.
 *
 *  É daqui que sai a casa e a unidade de alguém, em todo o lado. Quem renova ou
 *  muda de quarto tem dois — o Alberto renovou —, e o primeiro que a lista
 *  encontrar não é por força o de agora.
 *
 *  Os dois extremos contam: no primeiro dia já se mora lá, e no último ainda. */
export function contratoActualDe(inquilinoId: string, lista: Contrato[], hoje = new Date()) {
  const dia = diaEmIso(hoje);
  const dela = lista.filter((c) => eTitular(c, inquilinoId));
  /* Pelo fim efectivo, e os que chegaram a vigorar primeiro: um contrato
     revogado antes de começar não é a casa de quem teve outro de facto. Só
     quando é o único que a pessoa tem é que o devolve, e acabado. */
  const vigoraram = dela.filter(chegouAVigorar);
  return vigoraram.find((c) => vigoraEm(c, dia))
    ?? vigoraram.filter((c) => c.inicio > dia).sort((a, b) => a.inicio.localeCompare(b.inicio))[0]
    ?? vigoraram.filter((c) => fimEfectivo(c) < dia).sort((a, b) => fimEfectivo(b).localeCompare(fimEfectivo(a)))[0]
    ?? dela.sort((a, b) => b.inicio.localeCompare(a.inicio))[0];
}

/** O contrato que este renova, se renova algum. */
export const contratoRenovado = (c: Pick<Contrato, "renovaDe">, lista: Contrato[]) =>
  c.renovaDe === undefined ? undefined : lista.find((x) => x.id === c.renovaDe);

/** O contrato que renova este, se já se assinou. É o caminho de volta do
 *  `renovaDe`, e conta-se em vez de se guardar: guardado dos dois lados, o
 *  primeiro acerto a um deles punha os dois a discordar sobre quem renova
 *  quem. */
export const renovacaoDe = (c: Pick<Contrato, "id">, lista: Contrato[]) =>
  lista.find((x) => x.renovaDe === c.id);

/** Onde está a caução de um contrato num dia:
 *    `porReceber`   ainda não entrou, e o contrato ainda não acabou;
 *    `porConfirmar` o contrato acabou e nunca se registou que ela entrou: é
 *                   uma pendência, como a de devolver, e não um contrato
 *                   arrumado (caderno do terminar e renovar, secção 4) — os
 *                   contratos da contratação e os importados não tinham onde
 *                   o registar;
 *    `recebida`     entrou, e o contrato ainda não acabou — ou ainda nem
 *                   começou, para quem já a pagou na assinatura;
 *    `porDevolver`  o contrato acabou, ou a caução já se liquidou, e ela ainda
 *                   não voltou: é uma pendência,
 *                   como uma renda em dívida, e mantém o contrato e quem o
 *                   assinou à vista da gestão até se resolver;
 *    `devolvida`    voltou, por inteiro ou com parte retida (3.5).
 *
 *  Contado e nunca guardado, como o estado de um pagamento. As datas contam a
 *  partir do próprio dia: uma devolução marcada para amanhã ainda não
 *  aconteceu. */
export type EstadoDaCaucao = "porReceber" | "recebida" | "porDevolver" | "porConfirmar" | "devolvida";

/** Se a caução é uma pendência depois do fim: por devolver, ou por confirmar
 *  que entrou. Mantém o contrato e quem o assinou à vista até se acertar. */
export const caucaoPorAcertar = (e: EstadoDaCaucao) => e === "porDevolver" || e === "porConfirmar";

export function estadoDaCaucao(
  c: Pick<Contrato, "inicio" | "fim" | "terminaEm" | "cessacao" | "caucao" | "caucaoRecebidaEm" | "caucaoDevolvida">
    & Partial<Pick<Contrato, "liquidacao" | "caso">>,
  hoje = new Date(),
): EstadoDaCaucao {
  const dia = diaEmIso(hoje);
  /* Um caso encerrado pela gestão não tem caução por acertar. */
  if (c.caso?.encerradoEm) return "devolvida";
  if (c.caucaoDevolvida && c.caucaoDevolvida.data <= dia) return "devolvida";
  /* Um contrato que não chegou a começar deixa a caução por devolver desde o
     dia da revogação, e não da véspera do início. */
  const acabou = jaAcabou(c, dia);
  /* Numa renovação revogada antes de começar, a caução que tinha passado voltou
     ao contrato anterior (`Cessacao.caucaoVoltou`): não há nada por confirmar. */
  if (!c.caucaoRecebidaEm) return acabou && c.caucao > 0 && !c.cessacao?.caucaoVoltou ? "porConfirmar" : "porReceber";
  if (c.caucaoRecebidaEm > dia) return "porReceber";
  /* Liquidada antes do fim (depois da saída), e ainda por fechar, já é uma
     caução por devolver. */
  return acabou || c.liquidacao ? "porDevolver" : "recebida";
}

/** Quanto da caução ficou retido na devolução: zero quando voltou por inteiro
 *  e quando ainda não voltou. Em cêntimos inteiros, como todo o dinheiro que
 *  se subtrai, e devolvido em euros. */
export function caucaoRetida(c: Pick<Contrato, "caucao" | "caucaoDevolvida">): number {
  if (!c.caucaoDevolvida) return 0;
  return Math.max(0, Math.round(c.caucao * 100) - Math.round(c.caucaoDevolvida.valor * 100)) / 100;
}

/** O que está mal entre casas, unidades e contratos, uma frase por problema.
 *  Vazio quando está tudo certo.
 *
 *  Três regras, e são as que o modelo não consegue dizer só com tipos:
 *  - **cada casa tem as unidades do seu regime** — quartos numa casa por
 *    quartos, uma só do tipo casa, chamada "Casa inteira", numa casa inteira;
 *  - **cada contrato aponta para uma unidade que existe** e tem um ou dois
 *    titulares, sem repetidos — dois é o que os modelos de contrato preveem
 *    (`MAXIMO_DE_TITULARES`), e por isso um importado, que não saiu deles,
 *    pode ter mais;
 *  - **nenhuma unidade tem dois contratos sobrepostos no tempo**: seria a
 *    mesma unidade arrendada duas vezes. O último dia de um pode ser o primeiro
 *    do seguinte, que é o dia da troca, e só esse (`contratosQueSobrepoem`, em
 *    `contratacao/rascunhos.ts`).
 *  Com as duas primeiras, a terceira chega para garantir que uma casa nunca
 *  está arrendada inteira e aos quartos no mesmo dia.
 *
 *  E duas que vieram com os campos do contrato que não são preço:
 *  - **uma renovação renova mesmo** — aponta para um contrato que existe, da
 *    mesma unidade e com os mesmos titulares, que acabou antes de ela
 *    começar, e que nenhuma outra renovação já renova;
 *  - **a caução bate certo** — só se devolve o que se recebeu, nunca mais do
 *    que a caução, nunca antes do fim do contrato, e uma parte retida leva
 *    sempre o motivo.
 *
 *  E as que vieram com o regulamento de cada casa, a 11 de outubro de 2026:
 *  - **cada casa tem a sua chave do regulamento**, do tamanho e do alfabeto
 *    das ligações, e nenhuma outra casa tem a mesma — duas casas com a mesma
 *    chave eram uma ligação a abrir o regulamento de outra casa;
 *  - **as regras só nas casas por quartos**, e as que lá estão dizem-se bem:
 *    horas que são horas, contagens inteiras, a câmara com o sítio, os
 *    serviços da lista e sem repetidos;
 *  - com as `zonas`, **cada zona é de uma casa por quartos que existe**, e
 *    **uma zona que se reserva tem blocos** da lista (`BLOCOS_DE_RESERVA`) e um
 *    horário que aguenta os de menos de um dia. A Moita, arrendada inteira, não
 *    tem espaços comuns. As zonas são o quarto argumento, e opcional, para quem
 *    já chamava isto com três não ter de mudar; sem elas, as zonas não se
 *    conferem.
 *
 *  E as da casa configurável, a 12 de outubro de 2026, que vieram com a loja das
 *  casas (`casas/loja.ts`) e o que nela se escreve à mão:
 *  - **o número de quartos conta-se**: uma casa por quartos tem pelo menos um
 *    quarto, e uma casa inteira tem uma tipologia de onde ele se lê ("T2");
 *  - **o código postal tem a forma dos CTT**, "2830-000";
 *  - **os atributos do quarto só nos quartos**, e com valores que existem: uma
 *    área de metros quadrados, a casa de banho, a cama e o exterior das listas;
 *  - **nenhum id se repete**, nas casas nem nas unidades, e **nenhuma casa tem
 *    duas unidades com o mesmo nome** — seriam dois "Quarto 3" na mesma lista.
 *
 *  Corre nos scripts de verificação e não na app: o seed é escrito à mão e é
 *  aí que se engana. Quando o Supabase entrar, isto passa a ser restrições da
 *  base — uma exclusão por intervalo de datas na tabela dos contratos. */
export function casasCoerentes(
  casas: Casa[], unidades: Unidade[], contratos: Contrato[], zonas: readonly Zona[] = [],
): string[] {
  const problemas: string[] = [];

  problemas.push(...chavesERegrasCoerentes(casas), ...zonasCoerentes(casas, zonas));

  for (const casa of casas) {
    if (casas.find((c) => c.id === casa.id) !== casa) problemas.push(`Há duas casas com o id ${casa.id}.`);
    if (!/^\d{4}-\d{3}$/.test(casa.codigoPostal ?? "")) {
      problemas.push(`${casa.nome}: o código postal escreve-se "0000-000"; tem "${casa.codigoPostal ?? ""}".`);
    }
    const dela = unidades.filter((u) => u.casaId === casa.id);
    if (casa.regime === "quartos") {
      const fora = dela.filter((u) => u.tipo !== "quarto");
      if (fora.length) {
        problemas.push(`${casa.nome} arrenda-se por quartos e tem unidades do tipo casa: ${fora.map((u) => u.id).join(", ")}.`);
      }
      if (numeroDeQuartos(casa, unidades) === 0) problemas.push(`${casa.nome} arrenda-se por quartos e não tem nenhum quarto.`);
    } else {
      if (dela.length !== 1 || dela[0].tipo !== "casa") {
        problemas.push(`${casa.nome} arrenda-se inteira e tem de ter uma só unidade do tipo casa; tem ${dela.length}.`);
      } else if (dela[0].nome !== NOME_DA_CASA_INTEIRA) {
        problemas.push(`${casa.nome}: a unidade da casa inteira chama-se "${dela[0].nome}".`);
      }
      if (quartosDaTipologia(casa.tipologia) === undefined) {
        problemas.push(`${casa.nome} arrenda-se inteira e a tipologia "${casa.tipologia}" não diz quantos quartos tem.`);
      }
    }
    const nomes = dela.map((u) => u.nome.trim().toLocaleLowerCase("pt-PT"));
    if (new Set(nomes).size !== nomes.length) problemas.push(`${casa.nome} tem duas unidades com o mesmo nome.`);
  }
  for (const u of unidades) {
    if (!casas.some((c) => c.id === u.casaId)) problemas.push(`A unidade ${u.id} aponta para uma casa que não existe: ${u.casaId}.`);
    if (unidades.find((x) => x.id === u.id) !== u) problemas.push(`Há duas unidades com o id ${u.id}.`);
    problemas.push(...atributosCoerentes(u));
  }

  for (const c of contratos) {
    if (!unidades.some((u) => u.id === c.unidadeId)) {
      problemas.push(`O contrato ${c.id} aponta para uma unidade que não existe: ${c.unidadeId}.`);
    }
    if (c.titulares.length === 0) problemas.push(`O contrato ${c.id} não tem titulares.`);
    /* O limite é dos modelos: um contrato importado não foi escrito por eles,
       e tem os titulares que tem; e uma renovação por aditamento é o mesmo
       contrato do anterior, com os titulares dele. */
    /* Com uma empresa, os titulares são os residentes, e numa casa inteira o
       modelo repete-os (`MAXIMO_DE_RESIDENTES_NUMA_CASA`). */
    const maximo = c.empresa ? MAXIMO_DE_RESIDENTES_NUMA_CASA : MAXIMO_DE_TITULARES;
    if (c.titulares.length > maximo && c.origem !== "importado" && c.aditamentoEm === undefined) {
      problemas.push(`O contrato ${c.id} tem ${c.titulares.length} titulares; os modelos preveem no máximo ${maximo}.`);
    }
    if (new Set(c.titulares).size !== c.titulares.length) problemas.push(`O contrato ${c.id} repete um titular.`);
    if (c.inicio > c.fim) problemas.push(`O contrato ${c.id} acaba antes de começar.`);
    /* O fim de facto cabe no prazo, como na base (`contratos_termina_em_check`):
       uma cessação nunca o estica, e a caducidade é o próprio prazo. O mais cedo
       é a véspera do início, de um contrato revogado antes de começar. */
    if (c.terminaEm !== undefined && (c.terminaEm > c.fim || c.terminaEm < diasDepois(c.inicio, -1))) {
      problemas.push(`O contrato ${c.id} acaba de facto fora do prazo: a ${c.terminaEm}.`);
    }

    if (c.renovaDe !== undefined) {
      const renovado = contratos.find((x) => x.id === c.renovaDe);
      const mesmos = (a: string[], b: string[]) =>
        a.length === b.length && [...a].sort().join() === [...b].sort().join();
      if (!renovado) {
        problemas.push(`O contrato ${c.id} renova um contrato que não existe: ${c.renovaDe}.`);
      } else {
        if (renovado.unidadeId !== c.unidadeId) problemas.push(`O contrato ${c.id} renova ${renovado.id}, que é de outra unidade.`);
        if (!mesmos(renovado.titulares, c.titulares)) problemas.push(`O contrato ${c.id} renova ${renovado.id} com outros titulares.`);
        if (c.inicio <= renovado.fim) problemas.push(`O contrato ${c.id} começa antes de ${renovado.id} acabar.`);
      }
      /* Dita uma vez por cada renovação a mais, e não duas por cada par. Uma
         renovação revogada antes de começar não conta: não chegou a ser. */
      if (chegouAVigorar(c) && contratos.find((x) => x.renovaDe === c.renovaDe && chegouAVigorar(x)) !== c) {
        problemas.push(`O contrato ${c.renovaDe} tem mais do que uma renovação: ${c.id} é a segunda.`);
      }
    }

    const devolvida = c.caucaoDevolvida;
    if (devolvida) {
      if (!c.caucaoRecebidaEm) problemas.push(`O contrato ${c.id} devolve uma caução que não recebeu.`);
      if (devolvida.valor < 0 || devolvida.valor > c.caucao) problemas.push(`O contrato ${c.id} devolve ${devolvida.valor} de uma caução de ${c.caucao}.`);
      if (devolvida.data < acabouEm(c)) problemas.push(`O contrato ${c.id} devolve a caução antes de acabar.`);
      if (devolvida.valor < c.caucao && !devolvida.motivo) problemas.push(`O contrato ${c.id} retém parte da caução sem motivo.`);
    }
  }

  for (const u of unidades) {
    /* Pelo fim efectivo, como a restrição da base (contratos_sem_sobreposicao):
       um contrato que acabou antes do prazo deixa a unidade livre no dia em que
       acaba, para quem entra nesse dia (o dia da troca), e um que nunca começou
       não ocupa nada. No mesmo início, o que acaba primeiro vem primeiro, para a
       conta não depender da ordem da lista. */
    const dela = contratos
      .filter((c) => c.unidadeId === u.id && chegouAVigorar(c))
      .sort((a, b) => a.inicio.localeCompare(b.inicio) || fimEfectivo(a).localeCompare(fimEfectivo(b)));
    for (let k = 1; k < dela.length; k++) {
      /* Até ao último dia, que fica livre para quem entra nele; num contrato de
         um dia só, até ao seguinte (`ocupaAte`, em `contratacao/rascunhos.ts`). */
      const antes = dela[k - 1];
      const ate = fimEfectivo(antes) > antes.inicio ? fimEfectivo(antes) : diasDepois(antes.inicio, 1);
      if (dela[k].inicio < ate) {
        problemas.push(`${u.id}: os contratos ${dela[k - 1].id} e ${dela[k].id} sobrepõem-se.`);
      }
    }
  }

  return problemas;
}

/** Os atributos de uma unidade: só num quarto, e com valores que existem. */
function atributosCoerentes(u: Unidade): string[] {
  const problemas: string[] = [];
  const tem = ATRIBUTOS_DO_QUARTO.filter((a) => u[a] !== undefined);
  if (u.tipo !== "quarto") {
    if (tem.length) problemas.push(`A unidade ${u.id} não é um quarto e tem atributos de quarto: ${tem.join(", ")}.`);
    return problemas;
  }
  if (u.area !== undefined && !(Number.isFinite(u.area) && u.area > 0)) {
    problemas.push(`O quarto ${u.id} tem uma área que não é de metros quadrados: ${u.area}.`);
  }
  if (u.casaDeBanho !== undefined && u.casaDeBanho !== "privativa" && u.casaDeBanho !== "partilhada") {
    problemas.push(`O quarto ${u.id} tem uma casa de banho que não existe: ${u.casaDeBanho}.`);
  }
  if (u.cama !== undefined && u.cama !== "solteiro" && u.cama !== "casal") {
    problemas.push(`O quarto ${u.id} tem uma cama que não existe: ${u.cama}.`);
  }
  if (u.exterior !== undefined && !["varanda", "janela", "nenhum"].includes(u.exterior)) {
    problemas.push(`O quarto ${u.id} tem um exterior que não existe: ${u.exterior}.`);
  }
  if (u.mobilado !== undefined && typeof u.mobilado !== "boolean") {
    problemas.push(`O quarto ${u.id} diz que é mobilado de uma maneira que não é sim nem não.`);
  }
  return problemas;
}

/* "HH:MM" de um dia, das 00:00 às 23:59; e "24:00", que só pode fechar. */
const eHora = (hhmm: string | undefined, podeSer24 = false) =>
  hhmm !== undefined && /^\d\d:\d\d$/.test(hhmm)
  && (Number(hhmm.slice(0, 2)) < 24 ? Number(hhmm.slice(3)) < 60 : podeSer24 && hhmm === "24:00");
const minutosDe = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
const eInteiroPositivo = (n: number | undefined) => n !== undefined && Number.isInteger(n) && n > 0;

/** As chaves do regulamento e as regras das casas: a parte de `casasCoerentes`
 *  que só precisa das casas. */
function chavesERegrasCoerentes(casas: readonly Casa[]): string[] {
  const problemas: string[] = [];
  const doAlfabeto = new RegExp(`^[${ALFABETO_DAS_LIGACOES}]{${TAMANHO_DA_CHAVE_DO_REGULAMENTO}}$`);

  for (const casa of casas) {
    const chave = casa.chaveDoRegulamento;
    if (!doAlfabeto.test(chave ?? "")) {
      problemas.push(`${casa.nome}: a chave do regulamento tem de ter ${TAMANHO_DA_CHAVE_DO_REGULAMENTO} símbolos de ${ALFABETO_DAS_LIGACOES}; tem "${chave ?? ""}".`);
    }
    /* Dita uma vez, na segunda casa com a mesma chave. */
    if (chave && casas.find((c) => c.chaveDoRegulamento === chave) !== casa) {
      problemas.push(`${casa.nome} tem a mesma chave do regulamento que outra casa.`);
    }

    const r = casa.regras;
    if (r === undefined) continue;
    if (casa.regime !== "quartos") {
      problemas.push(`${casa.nome} arrenda-se inteira e tem regras da casa; só as casas por quartos as têm.`);
      continue;
    }
    for (const [quando, periodo] of Object.entries(r.silencio ?? {})) {
      if (!eHora(periodo.das) || !eHora(periodo.as) || periodo.das === periodo.as) {
        problemas.push(`${casa.nome}: o silêncio de ${quando} não é um período do dia (${periodo.das} às ${periodo.as}).`);
      }
    }
    if (r.pernoitas && (!eInteiroPositivo(r.pernoitas.noites) || !eInteiroPositivo(r.pernoitas.emDias)
      || r.pernoitas.noites > r.pernoitas.emDias)) {
      problemas.push(`${casa.nome}: as pernoitas não se contam assim (${r.pernoitas.noites} em ${r.pernoitas.emDias} dias).`);
    }
    if (r.videovigilancia?.existe && !r.videovigilancia.onde.trim()) {
      problemas.push(`${casa.nome} tem videovigilância sem dizer onde.`);
    }
    if (r.servicos) {
      const fora = r.servicos.filter((s) => !SERVICOS_DA_TAXA.some((x) => x.id === s));
      if (fora.length) problemas.push(`${casa.nome}: serviços da taxa que não existem: ${fora.join(", ")}.`);
      if (new Set(r.servicos).size !== r.servicos.length) problemas.push(`${casa.nome} repete um serviço da taxa.`);
    }
    if (r.diaDaLimpeza !== undefined && !DIAS_DA_SEMANA.some((d) => d.id === r.diaDaLimpeza)) {
      problemas.push(`${casa.nome}: o dia da limpeza não é um dia da semana (${r.diaDaLimpeza}).`);
    }
    if (r.grupoDeResidentes !== undefined && !r.grupoDeResidentes.trim()) {
      problemas.push(`${casa.nome} tem o grupo de residentes em branco.`);
    }
  }
  return problemas;
}

/** As zonas de cada casa: a parte de `casasCoerentes` que precisa delas. */
function zonasCoerentes(casas: readonly Casa[], zonas: readonly Zona[]): string[] {
  const problemas: string[] = [];
  for (const z of zonas) {
    const casa = casas.find((c) => c.id === z.casaId);
    if (!casa) {
      problemas.push(`A zona ${z.id} aponta para uma casa que não existe: ${z.casaId}.`);
    } else if (casa.regime !== "quartos") {
      problemas.push(`${casa.nome} arrenda-se inteira e tem um espaço comum: ${z.id}. Numa casa inteira não há o que partilhar.`);
    }
    if (zonas.find((x) => x.id === z.id) !== z) problemas.push(`Há duas zonas com o id ${z.id}.`);
    if (!z.nome.trim()) problemas.push(`A zona ${z.id} não tem nome.`);
    if (!TIPOS_DE_ESPACO.some((t) => t.id === z.tipoDeEspaco)) {
      problemas.push(`A zona ${z.id} é de um tipo de espaço que não existe: ${z.tipoDeEspaco}.`);
    }
    if (z.capacidade !== undefined && !eInteiroPositivo(z.capacidade)) {
      problemas.push(`A zona ${z.id} tem uma capacidade que não se conta: ${z.capacidade}.`);
    }

    if (!z.reservavel) continue;
    if (z.blocos.length === 0) problemas.push(`A zona ${z.id} reserva-se e não tem blocos.`);
    if (!z.blocos.every(eInteiroPositivo)) problemas.push(`A zona ${z.id} tem blocos que não são minutos: ${z.blocos.join(", ")}.`);
    const foraDaLista = z.blocos.filter((b) => !BLOCOS_DE_RESERVA.includes(b));
    if (foraDaLista.length) problemas.push(`A zona ${z.id} tem blocos que não estão na lista: ${foraDaLista.join(", ")}.`);
    if (new Set(z.blocos).size !== z.blocos.length) problemas.push(`A zona ${z.id} repete um bloco.`);
    if (z.passo !== undefined && !eInteiroPositivo(z.passo)) problemas.push(`A zona ${z.id} tem um passo que não é minutos: ${z.passo}.`);
    if (z.abre !== undefined && !eHora(z.abre)) problemas.push(`A zona ${z.id} abre a uma hora que não existe: ${z.abre}.`);
    if (z.fecha !== undefined && !eHora(z.fecha, true)) problemas.push(`A zona ${z.id} fecha a uma hora que não existe: ${z.fecha}.`);
    /* Os mesmos valores por omissão de `regimeDaZona` (dados/zonas.ts), que
       não se importa daqui: esse módulo é que importa o seed. Um bloco de
       menos de um dia que seja maior do que a janela do dia não tem hora
       nenhuma na folha de reserva. Os de um dia ou mais — o estendal de 48
       horas do 5.2 — começam dentro da janela e acabam à mesma hora um ou dois
       dias depois (secção 4 do caderno da casa configurável), e não cabem nela
       por definição. */
    const abre = z.abre && eHora(z.abre) ? minutosDe(z.abre) : 7 * 60;
    const fecha = z.fecha && eHora(z.fecha, true) ? minutosDe(z.fecha) : 23 * 60;
    if (abre >= fecha) problemas.push(`A zona ${z.id} fecha antes de abrir (${z.abre ?? "07:00"} às ${z.fecha ?? "23:00"}).`);
    const maior = Math.max(0, ...z.blocos.filter((b) => b < UM_DIA_EM_MINUTOS));
    if (abre + maior > fecha) {
      problemas.push(`A zona ${z.id} tem um bloco de ${maior} min que não cabe no horário dela; a folha de reserva não o deixava marcar.`);
    }
    if (z.limite && (!eInteiroPositivo(z.limite.vezes) || (z.limite.por !== "dia" && z.limite.por !== "semana"))) {
      problemas.push(`A zona ${z.id} tem um limite que não se conta: ${z.limite.vezes} por ${z.limite.por}.`);
    }
    if (z.antecedenciaMaxima !== undefined && !eInteiroPositivo(z.antecedenciaMaxima)) {
      problemas.push(`A zona ${z.id} tem uma antecedência que não é dias: ${z.antecedenciaMaxima}.`);
    }
  }
  return problemas;
}

/** Quantos titulares cabem num contrato: os modelos são de um e de dois
 *  arrendatários, e um terceiro não tem onde se escrever. Decidido para a
 *  contratação, a 7 de outubro de 2026; o formulário de preparação di-lo a
 *  quem tenta acrescentar o terceiro. */
export const MAXIMO_DE_TITULARES = 2;

/** Quantos residentes cabem num contrato de casa inteira com uma empresa
 *  arrendatária (caderno `docs/cadernos/2026-11-11-empresa-arrendataria.md`,
 *  decisão 5): o modelo repete-os num bloco, e o limite é só o de uma casa. */
export const MAXIMO_DE_RESIDENTES_NUMA_CASA = 8;

/** Quantos titulares (ou residentes) cabem num contrato que se prepara: dois,
 *  menos numa casa inteira com empresa. */
export const maximoDeTitulares = (tipo: "quarto" | "casa", comEmpresa: boolean) =>
  (comEmpresa && tipo === "casa" ? MAXIMO_DE_RESIDENTES_NUMA_CASA : MAXIMO_DE_TITULARES);

/** O que está mal entre casas e proprietários, uma frase por problema. Vazio
 *  quando está tudo certo.
 *
 *  À parte de `casasCoerentes` para não lhe mudar a assinatura: quem já a
 *  chama continua a chamá-la como chamava. As regras:
 *  - **cada casa tem pelo menos um proprietário**, todos existem e nenhum se
 *    repete — sem eles o contrato não tem Senhorio;
 *  - **a conta da renda tem IBAN e titular**: é para lá que os residentes
 *    pagam, e uma conta a meio é uma renda que não chega;
 *  - **um proprietário com cônjuge não o tem também como co-proprietário** da
 *    mesma casa: quem é dono assina como Senhorio, e não consente ao lado;
 *  - desde a casa configurável, que os acrescenta à mão, **nenhum id se
 *    repete**, **todos têm nome, email e telemóvel**, e um NIF, quando o há,
 *    tem nove algarismos.
 *  Corre nos scripts, como a outra. */
export function proprietariosCoerentes(casas: Casa[], proprietarios: Proprietario[]): string[] {
  const problemas: string[] = [];
  for (const p of proprietarios) {
    if (proprietarios.find((x) => x.id === p.id) !== p) problemas.push(`Há dois proprietários com o id ${p.id}.`);
    if (!p.nome.trim() || !p.email.trim() || !p.telemovel.trim()) {
      problemas.push(`O proprietário ${p.id} não tem o nome, o email e o telemóvel todos.`);
    }
    if (p.nif !== undefined && p.nif.replace(/\D/g, "").length !== 9) {
      problemas.push(`O NIF de ${p.nome} não tem nove algarismos: ${p.nif}.`);
    }
  }
  for (const casa of casas) {
    if (casa.proprietarios.length === 0) problemas.push(`${casa.nome} não tem proprietários.`);
    if (new Set(casa.proprietarios).size !== casa.proprietarios.length) {
      problemas.push(`${casa.nome} repete um proprietário.`);
    }
    for (const id of casa.proprietarios) {
      if (!proprietarios.some((p) => p.id === id)) problemas.push(`${casa.nome} aponta para um proprietário que não existe: ${id}.`);
    }
    if (!casa.contaDaRenda.iban.trim() || !casa.contaDaRenda.titular.trim()) {
      problemas.push(`${casa.nome} tem a conta da renda por preencher.`);
    }
    const donos = proprietariosDe(casa, proprietarios);
    for (const p of donos) {
      const nifDoConjuge = p.conjuge?.nif.replace(/\D/g, "");
      if (nifDoConjuge && donos.some((outro) => outro.nif?.replace(/\D/g, "") === nifDoConjuge)) {
        problemas.push(`${casa.nome}: o cônjuge de ${p.nome} é também proprietário; assina como Senhorio, e não como cônjuge que consente.`);
      }
    }
  }
  return problemas;
}

/** Uma renda de um mês.
 *    `mes`         "AAAA-MM", que é a chave por onde a app a procura.
 *    `data`        quando entrou, se entrou.
 *    `referencia`  o que se escreve na transferência para a gestão saber a que
 *                  mês e a que unidade pertence o dinheiro que chegou: o nome
 *                  do quarto, ou o da casa quando é a casa inteira.
 *    `estado`      não é um facto, é uma conta: sai de `estadoDoPagamento`,
 *                  sobre o mês e a data, no momento em que os dados se montam.
 *                  Fica no registo porque o lado do residente o lê, mas nunca
 *                  se escreve à mão — um "atraso" escrito no dia 1 é mentira
 *                  até ao dia 9. */
export type Pagamento = {
  id: string; contratoId: string; mes: string;
  /** O acerto de contas da provisão de consumos, quando a facturação global
   *  excede o limite do Regulamento Interno. Positivo é a pagar, negativo é a
   *  devolver. Só existe nos meses em que houve acerto. */
  acertoDeConsumos?: number;
  estado: EstadoPagamento; data?: string; referencia?: string;
  /** Quando a mensalidade ficou paga com a caução, na liquidação dela: o dia da
   *  liquidação, que é também o `data` (caderno do terminar e renovar, secção
   *  4: "Abatido na caução a …"). */
  abatidoNaCaucao?: string;
  /** Só nas mensalidades que a regra do dia 8 deu por pagas, sem registo nem
   *  marca do gestor: o pagamento é presumido. A liquidação da caução pergunta
   *  por ele para propor as rendas até ao dia de efeito que podem não ter
   *  entrado (`pagamentos/regra.ts`). */
  pelaRegra?: true;
  /** Numa renda que a liquidação da caução só cobriu em parte: o que a caução
   *  pagou dela. As rubricas valem então só o resto, que se deve, e a parte
   *  coberta conta como caução retida (`pagamentos/regra.ts`). */
  cobertoPelaCaucao?: number;
  /** Numa renda que a liquidação cobriu por inteiro e que também entrou à
   *  parte (um registo, ou marcada como recebida): fica como entrou, e a
   *  liquidação não a devia ter posto na caução. */
  tambemNaCaucao?: true;
  /** O IRS que a empresa arrendatária retém sobre a renda habitacional deste
   *  mês e entrega às Finanças por conta do senhorio (`retidoSobreARenda`). Só
   *  existe num contrato que retém, e nunca numa renda paga com a caução, que a
   *  empresa não pagou. As rubricas continuam brutas, que é o que o recibo
   *  declara: o que entra no banco é `valorNoBanco`. Põe-no a regra do dia 8,
   *  num sítio só (`pagamentos/regra.ts`). */
  retidoNaFonte?: number;
} & Rubricas;

/** O recibo de renda electrónico — o documento que vale para a Autoridade
 *  Tributária.
 *
 *  Este a app não o emite, e não é uma limitação técnica: quem o emite é o
 *  senhorio, no Portal das Finanças, e é lá que ele ganha número e fica
 *  comunicado à AT no momento em que se passa. O que a app faz é guardar o
 *  ficheiro que de lá sai e entregá-lo sem ser preciso pedir.
 *
 *  **O recibo tem período próprio, e não é o mês.** Pode cobrir um mês, pode
 *  cobrir um ano, pode cobrir o arrendamento inteiro — há quem passe um só no
 *  fim para não passar doze. Por isso o recibo não vive pendurado num
 *  pagamento: é uma coisa à parte, com início e fim, e são os pagamentos que
 *  caem dentro dele. Preso a um mês, um recibo anual ou ficava repetido doze
 *  vezes ou desaparecia de onze.
 *
 *  É a mesma forma da factura de consumos, e pela mesma razão: o período do
 *  documento é do documento, não do calendário de quem o lê.
 *
 *  `valor` é o que vai declarado como renda no período todo, e não o que o
 *  inquilino transferiu. São coisas diferentes quando a mensalidade está
 *  segmentada: o recibo leva a Renda Habitacional, e as outras duas rubricas
 *  pagam-se com ela mas não são renda. */
export type ReciboDeRenda = {
  id: string;
  contratoId: string;
  /** O número que o Portal lhe deu. */
  numero: string;
  emitidoEm: string;
  /** O período que cobre, em meses "AAAA-MM". Iguais quando é de um mês só. */
  inicio: string;
  fim: string;
  /** O total declarado como renda no período. */
  valor: number;
  ficheiro: { nome: string; url: string };
};

/** O período de um recibo, em palavras: "Julho de 2026", "Março a Agosto de
 *  2026", "Setembro de 2026 a Agosto de 2027". Um ano civil inteiro diz-se pelo
 *  ano e mais nada, que é como se lhe chama. */
export function periodoDoRecibo(r: ReciboDeRenda) {
  const [anoI, mesI] = r.inicio.split("-");
  const [anoF, mesF] = r.fim.split("-");
  if (r.inicio === r.fim) return `${nomeDoMesEm(r.inicio)} de ${anoI}`;
  if (anoI === anoF) {
    if (mesI === "01" && mesF === "12") return anoI;
    return `${nomeDoMesEm(r.inicio)} a ${nomeDoMesEm(r.fim)} de ${anoI}`;
  }
  return `${nomeDoMesEm(r.inicio)} de ${anoI} a ${nomeDoMesEm(r.fim)} de ${anoF}`;
}

/* Os nomes dos meses vivem em lib/formato, mas esta função é do modelo e o
   modelo não importa da camada de apresentação. Doze cadeias não são
   duplicação que custe; uma dependência ao contrário custava. */
const MESES_DO_RECIBO = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];
const nomeDoMesEm = (anoMes: string) => MESES_DO_RECIBO[Number(anoMes.slice(5, 7)) - 1];

/** O recibo que cobre um mês, se houver algum. */
export const reciboDoMes = (mes: string, lista: ReciboDeRenda[]) =>
  lista.find((r) => r.inicio <= mes && mes <= r.fim);

/** O que se transfere num mês: as três rubricas mais o acerto, se o houver.
 *  Conta-se, não se guarda. Um total guardado ao lado das parcelas é um convite
 *  a que os dois discordem — basta corrigir um cêntimo numa rubrica e esquecer
 *  o total — e aí já não se sabe qual dos dois é que é o recibo. */
export const valorAPagar = (p: Pagamento) => totalMensal(p) + (p.acertoDeConsumos ?? 0);

/** A taxa da retenção na fonte sobre as rendas, em percentagem (art. 101.º,
 *  n.º 1, al. e), do CIRS). Um dado num sítio só: o contabilista confirma-a. */
export const TAXA_DE_RETENCAO_DAS_RENDAS = 25;

/** A taxa como se escreve, "25 %", com o espaço fino que não parte. */
export const TAXA_DE_RETENCAO_ESCRITA = percentagem(TAXA_DE_RETENCAO_DAS_RENDAS / 100);

/** "Retido na fonte pela empresa (25 % da renda)": o rótulo do retido no recibo,
 *  na ficha de uma mensalidade e nas Receitas, num sítio só. */
export const ROTULO_DO_RETIDO_NA_FONTE = `Retido na fonte pela empresa (${TAXA_DE_RETENCAO_ESCRITA} da renda)`;

/** O que a empresa retém sobre uma renda habitacional, ao cêntimo. Só sobre a
 *  renda: a provisão de consumos, a taxa de serviços e o acerto não são renda. */
export const retidoSobreARenda = (rendaHabitacional: number) =>
  Math.round(Math.round(rendaHabitacional * 100) * TAXA_DE_RETENCAO_DAS_RENDAS / 100) / 100;

/** O que entra na conta do senhorio por um mês: a mensalidade menos o que a
 *  empresa reteve na fonte. É o que se deve, o que se cobra e o que se recebe
 *  no banco; o retido nunca é dívida. `valorAPagar` continua a ser o bruto, que
 *  é o recibo e as receitas dos Relatórios. */
export const valorNoBanco = (p: Pagamento) =>
  (Math.round(valorAPagar(p) * 100) - Math.round((p.retidoNaFonte ?? 0) * 100)) / 100;

/** Quando se vence a mensalidade de um mês: o dia indicado do próprio mês.
 *
 *  Nasce aqui e em mais lado nenhum. Escrever "dia 8" à mão numa página é o
 *  caminho mais curto para o escrever do mês errado, e o erro custa ao
 *  inquilino os 20 % da cláusula 3.7. É o próprio mês, como a cláusula 3.6
 *  diz desde 6 de outubro de 2026 (ver a nota do `diaDeVencimento`). */
export function vencimentoDe(mes: string, dia: number) {
  const [ano, numeroDoMes] = mes.split("-").map(Number);
  return diaEmIso(new Date(ano, numeroDoMes - 1, dia));
}

/** Um dia em cadeia local, "AAAA-MM-DD". Sem `toISOString()`: esse passa por
 *  UTC, e entre a meia-noite e a uma da manhã de Lisboa dava o dia de ontem.
 *  O `isoLocal` de lib/formato faz o mesmo com hora, mas o modelo não importa
 *  da camada de apresentação — ver os nomes dos meses, mais acima. */
function diaEmIso(d: Date) {
  const dois = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
}

/** As regras do pagamento da renda: o dia em que vence e a mora. São da
 *  organização e iguais para todas as casas.
 *
 *  **Para onde se paga já não está aqui.** Esteve — o IBAN e o titular da
 *  Hooses, Lda., um por organização — até 7 de outubro de 2026, e estava
 *  errado: a renda paga-se sempre para a conta do proprietário, e a gestora
 *  nem a pode receber em nome dele. A conta é da casa, em `Casa.contaDaRenda`,
 *  e o residente lê a da casa dele.
 *  Não há aqui gateway nenhum, e é de propósito: os contratos dizem
 *  transferência bancária. O dia em que houver débito directo ou Multibanco,
 *  isto ganha mais campos. */
export type DadosDePagamento = {
  /** O dia em que a mensalidade se vence, dentro do próprio mês a que diz
   *  respeito: a de setembro paga-se até 8 de setembro.
   *
   *  É a realidade, decidida pelo Bruno a 6 de outubro de 2026: a de janeiro
   *  paga-se até 8 de janeiro. A cláusula 3.6 dos modelos de contrato dizia
   *  "até ao dia 8 do mês anterior àquele a que diz respeito", que era pagar um
   *  mês adiantado e não é o que se faz; foi a cláusula que mudou, e não esta
   *  linha. Os contratos assinados antes disso ainda trazem o texto antigo. */
  diaDeVencimento: number;
  /** 3.7 · a indemnização por atraso, em percentagem do que for devido.
   *
   *  "O que for devido" é a mensalidade inteira em dívida, e não só a renda
   *  habitacional: a simetria é desconfortável — a renda actualiza-se sozinha,
   *  a dívida penaliza-se inteira — mas é o que o contrato diz.
   *
   *  Não se calcula ao voo nem se mostra a quem está atrasado dois dias: o
   *  direito cessa se a mora acabar nos oito dias seguintes ao seu começo, e
   *  até lá ainda não é devido nada. Só se escreve depois de consolidado. */
  percentagemDeMora: number;
  diasDeToleranciaNaMora: number;
};

/* Declarado aqui, e não junto dos outros dados, porque os pagamentos lá mais
   abaixo já precisam dele para saber o estado de cada mês. Um `const` lido
   antes da linha onde nasce não dá `undefined`, dá erro — e dá-o ao carregar
   o módulo, que é a app inteira a não abrir. */
export const dadosDePagamento: DadosDePagamento = {
  diaDeVencimento: 8,
  percentagemDeMora: 20,
  diasDeToleranciaNaMora: 8,
};

/** O estado de uma mensalidade, contado a partir do que aconteceu.
 *
 *  - **Paga** quando há data de entrada, venha ela quando vier: paga tarde
 *    continua a ser paga.
 *  - **Em atraso** quando não há data e o dia do vencimento já passou — para o
 *    mês corrente, a partir do dia 9. É o sentido corrente e o jurídico: a
 *    mora começa no dia seguinte ao vencimento.
 *  - **Por pagar** (`pendente`) no resto: o mês ainda não venceu.
 *
 *  A tolerância de oito dias da cláusula 3.7 (`diasDeToleranciaNaMora`) **não
 *  muda o rótulo**. Muda só se a indemnização de 20 % chega a ser devida — o
 *  direito cessa se a mora acabar dentro desses dias —, e essa indemnização
 *  ainda não se mostra em lado nenhum. Quem pagar no dia 12 esteve quatro dias
 *  em atraso, e a app di-lo; a indemnização é que não chegou a ser devida.
 *  Juntar as duas coisas era chamar "por pagar" a uma renda que o contrato já
 *  dá por vencida.
 *
 *  Compara dias e não instantes: o vencimento é um dia inteiro, e às onze da
 *  noite do dia 8 ainda se está a tempo. */
export function estadoDoPagamento(
  p: { mes: string; data?: string },
  hoje = new Date(),
  regras: Pick<DadosDePagamento, "diaDeVencimento"> = dadosDePagamento,
): EstadoPagamento {
  if (p.data) return "pago";
  return diaEmIso(hoje) > vencimentoDe(p.mes, regras.diaDeVencimento) ? "atraso" : "pendente";
}

/** Há quantos dias está em atraso: contados desde o vencimento, e zero quando
 *  não está. No dia 9 é um dia, que é o primeiro dia de mora. */
export function diasDeAtraso(
  p: { mes: string; data?: string },
  hoje = new Date(),
  regras: Pick<DadosDePagamento, "diaDeVencimento"> = dadosDePagamento,
) {
  if (estadoDoPagamento(p, hoje, regras) !== "atraso") return 0;
  /* Ao meio-dia dos dois lados: à meia-noite, a mudança da hora de verão punha
     um dia com 23 horas e o arredondamento a perder um. */
  const meioDia = (iso: string) => new Date(`${iso}T12:00`).getTime();
  return Math.round(
    (meioDia(diaEmIso(hoje)) - meioDia(vencimentoDe(p.mes, regras.diaDeVencimento))) / 86_400_000,
  );
}

/** Um espaço ou equipamento comum, reservável ou não. Tudo o que o distingue é
 *  dado, não código: cada casa tem os seus, e nem a cozinha de uma é a cozinha
 *  de outra. O gestor cria-os e edita-os na ficha da casa desde 12 de outubro de
 *  2026 (`casas/loja.ts`), e nada na app do residente precisou de mudar por
 *  causa disso.
 *
 *  O que se reserva:
 *    `reservavel`  se se marca na app. Há zonas comuns que não se reservam — o
 *                  hall, uma casa de banho de serviço, um estendal à janela — e
 *                  que o regulamento tem de nomear na mesma (1.4 e)). As
 *                  reservas do residente só vêem as reserváveis;
 *    `blocos`  as durações que este espaço oferece, em minutos. Um chuveiro
 *              dá-se em dez; uma sala comum em duas ou quatro horas. Vazio numa
 *              zona que não se reserva, e nunca vazio numa que se reserva —
 *              `casasCoerentes` confere-o;
 *    `passo`   de quanto em quanto tempo começa uma reserva. Por omissão 30,
 *              ou o bloco mais curto quando for menor — de nada serve oferecer
 *              blocos de dez minutos de meia em meia hora.
 *    `abre`/`fecha`  a janela do dia, "HH:MM". Por omissão 07:00 às 23:00.
 *    `limite`  quantas vezes por quarto, e por dia ou por semana: a máquina de
 *              lavar do 5.2, "1 utilização por semana por quarto". Um quarto de
 *              dois titulares conta como um (4.6). Sem limite, não há;
 *    `antecedenciaMaxima`  com quantos dias, no máximo, se reserva. Por omissão
 *              os sete do 5.4 (`antecedenciaDe`);
 *    `nota`    a regra da casa para aquele espaço, que aparece ao marcar.
 *
 *  O que é, que o regulamento escreve na ficha da casa, espaço a espaço:
 *    `tipo`          a cozinha é um espaço, a máquina de lavar é um equipamento;
 *    `tipoDeEspaco`  de que género é (`TIPOS_DE_ESPACO`): é o que propõe o
 *                    ícone e a lista do que pode ter. Um equipamento tem-no
 *                    também — a máquina de lavar é da lavandaria, mesmo quando
 *                    está na cozinha;
 *    `descricao`     curta, quando o nome não chega;
 *    `localizacao`   onde fica: "piso 1", "na cozinha", "ao fundo do corredor";
 *    `tem`           o que tem: primeiro os da lista do tipo de espaço, pela
 *                    ordem dela e com as palavras dela, e depois o que se
 *                    escreveu à mão no campo livre. Uma lista só, e não duas:
 *                    um texto livre que a lista um dia passe a ter torna-se da
 *                    lista sem se mexer em nada;
 *    `capacidade`    quantas pessoas, quando importa — a sala, o terraço. */
export type Zona = {
  id: string; casaId: string; nome: string; icone: string;
  blocos: number[];
  passo?: number;
  abre?: string;
  fecha?: string;
  nota?: string;
  tipo: "espaco" | "equipamento";
  reservavel: boolean;
  limite?: { vezes: number; por: "dia" | "semana" };
  antecedenciaMaxima?: number;
  tipoDeEspaco: TipoDeEspaco;
  descricao?: string;
  localizacao?: string;
  tem: string[];
  capacidade?: number;
};

/** De que género é um espaço comum. É o que dá o ícone proposto e a lista do
 *  que o espaço pode ter. */
export type TipoDeEspaco =
  | "cozinha" | "casaDeBanho" | "sala" | "lavandaria" | "terracoOuVaranda" | "estendal" | "entradaECorredor"
  | "outro";

/** Os tipos de espaço, com o ícone que propõem e a lista do que cada um pode
 *  ter. **São dados e não código**: acrescentar uma coisa a uma lista, ou um
 *  tipo novo, não mexe em ecrã nenhum. As palavras de `tem` são as que entram
 *  no regulamento ("Cozinha · placa, forno, micro-ondas…"), em minúscula, que
 *  é como se escrevem a meio da frase. Os tipos sem lista têm só o campo livre. */
export const TIPOS_DE_ESPACO: { id: TipoDeEspaco; nome: string; icone: string; tem: string[] }[] = [
  {
    id: "cozinha", nome: "Cozinha", icone: "cozinha",
    tem: [
      "placa", "forno", "micro-ondas", "frigorífico", "congelador", "máquina de lavar loiça",
      "uma prateleira por quarto no frigorífico", "um armário por quarto",
    ],
  },
  {
    id: "casaDeBanho", nome: "Casa de banho", icone: "bath",
    tem: ["duche", "banheira", "lavatório", "sanita", "bidé", "aquecimento"],
  },
  { id: "sala", nome: "Sala", icone: "sofa", tem: ["sofá", "televisão", "mesa de refeições"] },
  {
    id: "lavandaria", nome: "Lavandaria", icone: "droplet",
    tem: ["máquina de lavar roupa", "máquina de secar", "estendal", "ferro e tábua"],
  },
  { id: "terracoOuVaranda", nome: "Terraço ou varanda", icone: "sun", tem: ["mesa", "cadeiras", "estendal"] },
  { id: "estendal", nome: "Estendal", icone: "sun", tem: [] },
  { id: "entradaECorredor", nome: "Entrada e corredor", icone: "door", tem: [] },
  { id: "outro", nome: "Outro", icone: "home", tem: [] },
];

/** Com quantos dias, no máximo, se reserva quando a zona não diz: uma semana,
 *  para os melhores horários não ficarem sempre com os mesmos (5.4). */
export const ANTECEDENCIA_POR_OMISSAO = 7;

/** A antecedência máxima de uma zona, em dias: a dela, ou a do 5.4. */
export const antecedenciaDe = (zona: Pick<Zona, "antecedenciaMaxima">) =>
  zona.antecedenciaMaxima ?? ANTECEDENCIA_POR_OMISSAO;

/** As zonas que se marcam na app, pela ordem da lista. */
export const reservaveis = <Z extends Pick<Zona, "reservavel">>(lista: readonly Z[]): Z[] =>
  lista.filter((z) => z.reservavel);

/** Um dia, em minutos: a partir daqui um bloco já não cabe na janela de um dia
 *  e marca-se de outra maneira — começa a uma hora e acaba à mesma hora um ou
 *  dois dias depois. */
export const UM_DIA_EM_MINUTOS = 24 * 60;

/** Os blocos de duração que um espaço pode oferecer, em minutos, pela ordem por
 *  que se escolhem (secção 3 do caderno da casa configurável): dos dez minutos
 *  de um duche às quatro horas de uma sala, e as 24 e 48 horas de um estendal.
 *  Uma lista e não um campo livre, para as reservas caberem na grelha de quem
 *  as marca e o regulamento as escrever por extenso. */
export const BLOCOS_DE_RESERVA: readonly number[] = [
  10, 15, 20, 30, 45, 60, 90, 120, 180, 240, UM_DIA_EM_MINUTOS, 2 * UM_DIA_EM_MINUTOS,
];

/** Um espaço ou equipamento antes de ser de uma casa: o que se escolhe para a
 *  criar. */
export type EspacoSemCasa = Omit<Zona, "id" | "casaId">;

/** O conjunto típico de espaços e equipamentos de uma casa por quartos: os da
 *  tabela 5.2 do Regulamento Interno, com os tempos de lá (secção 2 do caderno
 *  da casa configurável). É o que vem marcado no "Nova casa" e o que se oferece
 *  a uma casa sem nenhum ("Começar pelo conjunto típico"), para tirar ou
 *  ajustar depois.
 *    a cozinha, de 60, 90 ou 120 minutos — a tabela dá "até 90", e os 120 são
 *    para o domingo de quem cozinha para a semana, como nas casas do seed;
 *    o duche, de 20 minutos, de dez em dez: o espaço é a casa de banho, que o
 *    regulamento nomeia entre as zonas comuns, e o que se marca é o duche;
 *    a máquina de lavar roupa, de 120 minutos, uma vez por semana por quarto,
 *    que é um equipamento e não um espaço;
 *    o estendal, de 48 horas, que se marca por dias.
 *  O que cada um tem fica por dizer: não se sabe antes de se ir à casa, e uma
 *  lista inventada entrava no regulamento como verdade. */
export const CONJUNTO_TIPICO_DE_ESPACOS: readonly EspacoSemCasa[] = [
  {
    nome: "Cozinha", icone: "cozinha", tipo: "espaco", tipoDeEspaco: "cozinha", reservavel: true,
    blocos: [60, 90, 120], tem: [],
  },
  {
    nome: "Casa de banho", icone: "bath", tipo: "espaco", tipoDeEspaco: "casaDeBanho", reservavel: true,
    blocos: [20], passo: 10, tem: ["duche"],
    nota: "A reserva é do duche. A sanita e o lavatório usam-se sem marcação.",
  },
  {
    nome: "Máquina de lavar roupa", icone: "droplet", tipo: "equipamento", tipoDeEspaco: "lavandaria",
    reservavel: true, blocos: [120], limite: { vezes: 1, por: "semana" }, tem: ["máquina de lavar roupa"],
  },
  {
    nome: "Estendal", icone: "sun", tipo: "espaco", tipoDeEspaco: "estendal", reservavel: true,
    blocos: [2 * UM_DIA_EM_MINUTOS], tem: [],
  },
];
export type Reserva = { id: string; zonaId: string; inquilinoId: string; inicio: string; minutos: number };
/** Uma factura de água ou de luz da casa, carregada por quem gere.
 *
 *  É da casa e não de um quarto: o contador é um só e a factura vem em nome do
 *  senhorio. O que se reparte pelos quartos é o que passa do plafond, e essa
 *  conta faz-se em dados/consumos.ts. Numa casa inteira com a água e a luz em
 *  nome de quem lá mora não há factura nenhuma aqui: chegam-lhe a casa e
 *  pagam-se lá.
 *
 *  Os residentes vêem-nas todas. É o único modo de o acerto não ser um número
 *  que aparece: quem paga um excedente tem direito a ver de onde ele veio. */
/** O que uma factura cobre.
 *
 *  O gás vem quase sempre dentro da factura da luz — o comercializador é o
 *  mesmo e o documento é um só —, mas pode vir à parte, e há casas sem gás
 *  nenhum. Por isso a factura diz o que cobre e não o que é: um tipo único
 *  obrigava a inventar um "eletricidadeEGás" e, atrás dele, todos os pares que
 *  faltassem.
 *
 *  Para o apuramento isto não conta — o que se reparte é o total do documento
 *  no período dele, venha o que vier lá dentro. Conta para o dizer pelo nome
 *  certo a quem o paga. */
export type Consumo = "agua" | "eletricidade" | "gas";

/** A ordem desta lista é a ordem por que os consumos se escrevem em toda a
 *  app: uma factura de luz e gás chama-se sempre "Eletricidade e gás" e nunca
 *  o contrário. Duas facturas iguais não podem ter dois nomes. */
export const CONSUMOS: { id: Consumo; nome: string; icone: string }[] = [
  { id: "agua", nome: "Água", icone: "droplet" },
  { id: "eletricidade", nome: "Eletricidade", icone: "zap" },
  { id: "gas", nome: "Gás", icone: "chama" },
];

export type Fatura = {
  id: string;
  casaId: string;
  /** O mês de arrumação, "AAAA-MM", que a conta deixou de ler: desde as contas
   *  do excedente, o acerto é do mês do calendário, pelos dias de cada factura
   *  (decisão 2). A base ainda o guarda, e a folha escreve o mês do início. */
  mes: string;
  /** O período que a factura cobre, que é dela e não do calendário. É este que
   *  manda no apuramento: uma conta da luz de 1 de agosto a 5 de setembro não
   *  é "a de agosto", e arrumá-la num mês seria decidir por ela. */
  inicio: string;
  fim: string;
  /** O que esta factura cobre. Quase sempre um consumo; dois quando o
   *  comercializador junta a luz e o gás no mesmo documento. */
  abrange: Consumo[];
  fornecedor: string;
  valor: number;
  /** O dia em que quem gere a carregou, posto pela base ao carregar e que não
   *  muda quando a factura se muda. A renda onde o excedente entra decide-a a
   *  base ao fechar o mês (caderno das contas do excedente, decisão 9). */
  carregadaEm: string;
  /** O ficheiro: o caminho no contentor privado `faturas`, com a ligação
   *  assinada da última leitura (`url`); ou, no exemplo, um ficheiro da app,
   *  como a base o guarda (`original`). `naoAbriu` quando a ligação não se
   *  conseguiu pedir agora (`faturas/loja.ts`). */
  ficheiro: { nome: string; url: string; caminho?: string; original?: string; bytes?: number; naoAbriu?: boolean };
  /** A versão, que a folha da gestão confere ao gravar. */
  versao?: number;
};

/** Os consumos de uma casa nova: a água e a eletricidade. O gás liga-se com a
 *  primeira factura dele, ou na ficha da casa. */
export const CONSUMOS_DE_UMA_CASA_NOVA: readonly Consumo[] = ["agua", "eletricidade"];

/** Os consumos que a casa tem (`Casa.consumos`), ou os de uma casa nova. */
export const consumosDaCasa = (casa: Pick<Casa, "consumos">): Consumo[] =>
  [...(casa.consumos ?? CONSUMOS_DE_UMA_CASA_NOVA)];

/** "Água", "Eletricidade e gás", "Água, eletricidade e gás". Só o primeiro
 *  leva maiúscula: é o começo da frase e os outros são nomes comuns. */
export function nomeDosConsumos(abrange: Consumo[]) {
  const nomes = CONSUMOS
    .filter((c) => abrange.includes(c.id))
    .map((c, i) => (i === 0 ? c.nome : c.nome.toLocaleLowerCase("pt-PT")));
  if (nomes.length === 0) return "Consumos";
  if (nomes.length === 1) return nomes[0];
  return `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`;
}

/** Um ícone só para uma factura que pode cobrir mais do que um consumo. A
 *  energia manda sobre a água e a luz manda sobre o gás, que é a ordem por que
 *  o documento se apresenta. */
export function iconeDosConsumos(abrange: Consumo[]) {
  const ordem: Consumo[] = ["eletricidade", "gas", "agua"];
  const primeiro = ordem.find((c) => abrange.includes(c));
  return CONSUMOS.find((c) => c.id === primeiro)?.icone ?? "receipt";
}

/** Tudo o que um conjunto de facturas cobre, sem repetições e pela ordem da
 *  casa. Serve os subtítulos: uma casa sem gás não o deve anunciar. */
export const consumosDe = (lista: Fatura[]) =>
  CONSUMOS.map((c) => c.id).filter((id) => lista.some((f) => f.abrange.includes(id)));

/** Um documento que o inquilino pode abrir.
 *
 *  Os nomes são os do contrato e não os nossos: quem assinou reconhece a
 *  "Licença de utilização" e não "papéis da casa". A cláusula vai com cada um
 *  pela mesma razão — é por ela que se discute, e um documento sem origem é
 *  um PDF solto numa pasta.
 *
 *  Duas famílias, e não se misturam. O que é do **contrato** nasce da assinatura
 *  e só diz respeito a quem assinou. O que é da **casa** existia antes dele e
 *  continua depois: vale para toda a gente que lá mora.
 *
 *  Os recibos não estão aqui. Saem dos pagamentos, mês a mês, porque um recibo
 *  não é um ficheiro que alguém carregou — é o comprovativo de uma coisa que
 *  aconteceu, e a coisa já está registada. */
export type Documento = {
  id: string;
  familia: "contrato" | "casa";
  /** O nome exacto por que o contrato lhe chama. */
  nome: string;
  /** A cláusula que o cria ou que o invoca. */
  clausula?: string;
  descricao: string;
  /** Quando foi emitido, ou assinado. */
  emitidoEm?: string;
  /** O ficheiro, quando há um. */
  ficheiro?: { nome: string; url: string };
  /** Um documento que não é ficheiro nosso e vive num endereço de fora: abre
   *  noutro separador, com a seta de sair da app. Nenhum do seed o usa desde
   *  que o Regulamento Interno, que chegou a ser entregue assim, passou a ser
   *  gerado por casa (`Casa.chaveDoRegulamento`). */
  ligacao?: string;
  /** O que o documento diz de si próprio: número, validade, entidade. Vai na
   *  lista porque é o que se vem cá confirmar sem abrir nada. */
  campos?: { rotulo: string; valor: string }[];
  casaId?: string;
  contratoId?: string;
};


/** Um anexo de uma mensagem.
 *
 *  Quatro tipos e não um campo livre, porque cada um se mostra de maneira
 *  diferente: uma fotografia vê-se, um vídeo toca, um áudio toca sem imagem, e
 *  um documento só se abre. Um `mime` cru obrigava cada ecrã a adivinhar. */
export type TipoDeAnexo = "imagem" | "video" | "audio" | "documento";
export type Anexo = {
  tipo: TipoDeAnexo;
  nome: string;
  /** O que o leitor abre: um ficheiro da app, uma ligação assinada do
   *  armazenamento, ou, num acabado de escolher, uma URL de objeto. */
  url: string;
  /** Onde está guardado, no contentor `anexos`, desde a fase 4 da passagem ao
   *  servidor. Os do exemplo são ficheiros da app, e não o têm. */
  caminho?: string;
  /** Só num acabado de escolher, até se enviar. */
  ficheiro?: File;
  /** Sem `url` porque o pedido das ligações falhou agora (a rede, o
   *  armazenamento em baixo), e não porque o ficheiro foi apagado: o balão diz
   *  que não abriu, e a leitura seguinte tenta outra vez. */
  naoAbriu?: boolean;
  /** No áudio e no vídeo. */
  segundos?: number;
  /** No documento, para se saber se vale a pena descarregar em dados móveis. */
  bytes?: number;
};

/** Uma mensagem, no grupo da casa ou numa conversa directa.
 *
 *  **Sem `para` é do grupo**, que é uma só e tem os inquilinos de contrato vivo
 *  mais quem gere. **Com `para` é entre duas pessoas**, e mais ninguém a vê —
 *  nem os outros residentes, nem a gestão quando não é com ela.
 *
 *  As directas existem por uma razão concreta: há coisas que se dizem a uma
 *  pessoa e não à casa — combinar uma troca de turno no chuveiro, avisar que se
 *  partiu um copo, pedir à gestão uma coisa do próprio contrato. Sem elas, ou se
 *  diz à frente de toda a gente ou se sai da app, e sair da app é o que faz uma
 *  casa voltar ao grupo de WhatsApp.
 *
 *  Quem sai deixa de ver. As mensagens ficam, porque uma conversa sem as
 *  respostas de quem já saiu deixa de fazer sentido, mas o acesso acaba com o
 *  contrato. */
export type Mensagem = {
  id: string;
  casaId: string;
  /** O id do inquilino, ou `"gestao"`. */
  autorId: string;
  /** O destinatário, quando é directa. Sem isto, é do grupo. */
  para?: string;
  texto?: string;
  anexos?: Anexo[];
  /** ISO com hora. */
  enviada: string;
  /** Numa mensagem da gestão, o nome com que se escreveu: o "quem fala pela
   *  gestão" desse momento, que a base fixa (`voz_da_gestao`, desde a caixa de
   *  entrada, a 27 de outubro de 2026). Sem ela, as da demonstração, lê-se o de
   *  hoje. */
  voz?: string;
};

/** O autor que não é um inquilino. */
export const AUTOR_GESTAO = "gestao";

/** Quem gere a casa, do lado de lá da conversa.
 *
 *  **O tratamento é escrito e não deduzido do nome.** Adivinhar o género a
 *  partir do primeiro nome erra — erra em nomes de outras línguas, erra em
 *  nomes dos dois, e erra em cima de uma pessoa, que é o pior sítio para errar.
 *  Quem cria a conta escolhe como quer ser tratado e a app repete; quando o
 *  Supabase entrar, isto é uma coluna do perfil e mais nada.
 *
 *  **E é também a entidade gestora dos contratos**, desde 7 de outubro de
 *  2026: a empresa que gere a casa por conta do senhorio, que os modelos de
 *  casa inteira identificam — denominação, NIPC e sede — e cujos contactos dão
 *  para as comunicações do dia a dia. Não é parte no contrato nem pode receber
 *  a renda (3.4). O `nome` e o `tratamento` são da pessoa que fala na conversa;
 *  o resto é da empresa. Quando houver organizações, isto separa-se em duas
 *  tabelas, e a entidade passa a ser da organização. */
export type Gestao = {
  id: string;
  nome: string;
  tratamento: "Gestor" | "Gestora";
  /** O da pessoa na conversa, e o oficial da gestora nos contratos: hoje são o
   *  mesmo. As notas para a revisão jurídica deixam por decidir se o oficial é
   *  este ou outro; o dia em que for outro, ganha campo próprio. */
  email: string;
  /** A firma, como está no registo: "Hooses, Lda.". */
  denominacao: string;
  /** O número de pessoa colectiva, nove algarismos em três grupos. */
  nipc: string;
  /** A sede, com código postal. */
  morada: string;
  telefone: string;
  /** O nome da marca, como abre o cabeçalho do regulamento: "Hooses", e não
   *  a firma, que leva o "Lda.". */
  marca: string;
  /** O recheio-tipo do quarto e o que vale cada artigo (11.2 do Regulamento
   *  Interno): é por esta lista que se valoriza o que falte ou se estrague na
   *  vistoria de saída. Da organização e não de cada casa — o 11.2 di-lo
   *  "comum às casas em que este Regulamento seja adotado" —, e editável nas
   *  Definições quando a obra dos modelos as trouxer. */
  recheio: CategoriaDoRecheio[];
  /** O tarifário das intervenções (11.4): o que custa limpar, reparar ou repor
   *  em parte o que não ficou inutilizado. Da organização, como o recheio. */
  tarifario: Intervencao[];
};

/** Uma categoria do recheio-tipo, com os artigos pela ordem do 11.2. O nome
 *  escreve-se como numa frase ("Trabalho e iluminação"); o regulamento põe-no
 *  em maiúsculas no título da tabela, como o original. */
export type CategoriaDoRecheio = { categoria: string; artigos: ArtigoDoRecheio[] };

/** Um artigo do recheio e o seu valor de referência, em euros: o custo de
 *  aquisição, que o 10.5 actualiza pela inflação e acresce de 20 %. */
export type ArtigoDoRecheio = { artigo: string; valor: number };

/** Uma intervenção do tarifário e o seu valor, em euros.
 *
 *  Quase todas têm um valor fixo. A fechadura não: custa a fechadura e mais a
 *  mão de obra, e o original escreve-o assim, "Valor da fechadura acrescido de
 *  25€ de mão de obra". Então `valor` é a mão de obra — um número que se edita
 *  como os outros — e `somaAoValor` diz de que artigo é o valor a que se soma,
 *  com o artigo definido como entra na frase ("da fechadura"), que o "da" e o
 *  "do" não se adivinham. */
export type Intervencao = { intervencao: string; valor: number; somaAoValor?: string };

/** O que é da organização e vale para todas as casas dela: a marca, o
 *  recheio-tipo e o tarifário. É o que o regulamento lê da organização, além
 *  dos contactos da entidade gestora (14.1) e do dia de vencimento (2.1). */
export type DadosDaOrganizacao = Pick<Gestao, "marca" | "recheio" | "tarifario">;

/** O que os contratos dizem da gestora, e nada da pessoa. É o que a vista da
 *  gestão entrega a quem gera um contrato. */
/** Uma empresa ("colectiva": firma, NIPC e sede) ou um prestador independente,
 *  em nome próprio ("singular": nome, NIF e domicílio). */
export type NaturezaDaGestora = "colectiva" | "singular";

/** O que os documentos escrevem da gestora. A de cada organização vem da base
 *  (`organizacao/gestora.ts`); a `gestao` daqui é só a da demonstração. O
 *  `marca` e a `natureza` são opcionais: a `gestao` não tem natureza, e um
 *  documento sem ela escreve a gestora como o modelo a escreve. */
export type EntidadeGestora = Pick<Gestao, "denominacao" | "nipc" | "morada" | "email" | "telefone">
  & { marca?: string; natureza?: NaturezaDaGestora };

/* O NIPC é inventado e inválido de propósito, como os NIF: o algarismo de
   controlo está trocado. Um contrato de demonstração que saia da app nunca
   identifica uma empresa real. */
export const gestao: Gestao = {
  id: AUTOR_GESTAO,
  nome: "Bruno Ambrósio",
  tratamento: "Gestor",
  email: "bruno@hooses.pt",
  denominacao: "Hooses, Lda.",
  nipc: "516 482 739",
  morada: "Avenida de exemplo 10, 2830-000 Barreiro",
  telefone: "+351 21 000 00 00",
  marca: "Hooses",
  /* Os valores do Regulamento Interno da Hooses, tal e qual (11.2 e 11.4 de
     `template_regulation/Regulamento Interno (Hooses) _ Anexo I.md`), pela
     ordem de lá. */
  recheio: [
    {
      categoria: "Descanso",
      artigos: [
        { artigo: "Cama de solteiro, estrutura", valor: 120 },
        { artigo: "Cama de casal, estrutura", valor: 180 },
        { artigo: "Estrado de solteiro", valor: 60 },
        { artigo: "Estrado de casal", valor: 90 },
        { artigo: "Colchão de solteiro", valor: 180 },
        { artigo: "Colchão de casal", valor: 280 },
        { artigo: "Resguardo de colchão", valor: 20 },
        { artigo: "Almofada", valor: 15 },
        { artigo: "Protetor de almofada", valor: 8 },
        { artigo: "Edredão", valor: 35 },
        { artigo: "Capa de edredão", valor: 25 },
        { artigo: "Conjunto de lençóis", valor: 25 },
      ],
    },
    {
      categoria: "Arrumação",
      artigos: [
        { artigo: "Roupeiro", valor: 200 },
        { artigo: "Porta de roupeiro", valor: 70 },
        { artigo: "Cabide", valor: 1 },
        { artigo: "Mesa de cabeceira", valor: 45 },
        { artigo: "Cómoda ou módulo de gavetas", valor: 90 },
      ],
    },
    {
      categoria: "Trabalho e iluminação",
      artigos: [
        { artigo: "Secretária", valor: 90 },
        { artigo: "Cadeira de secretária", valor: 70 },
        { artigo: "Candeeiro de secretária", valor: 25 },
        { artigo: "Candeeiro de teto", valor: 35 },
      ],
    },
    {
      categoria: "Janelas e acabamentos",
      artigos: [
        { artigo: "Cortinado blackout", valor: 45 },
        { artigo: "Calha ou varão", valor: 20 },
        { artigo: "Estore", valor: 80 },
        { artigo: "Espelho", valor: 25 },
        { artigo: "Tapete", valor: 30 },
      ],
    },
    {
      categoria: "Utilitários",
      artigos: [
        { artigo: "Cesto de roupa", valor: 15 },
        { artigo: "Caixote do lixo", valor: 10 },
        { artigo: "Aquecedor", valor: 60 },
      ],
    },
    {
      categoria: "Segurança e acesso",
      artigos: [
        { artigo: "Cofre com combinação", valor: 40 },
        { artigo: "Sinalética numerada do quarto", valor: 10 },
        { artigo: "Fechadura de quarto", valor: 45 },
        { artigo: "Cópia de chave de quarto", valor: 8 },
      ],
    },
  ],
  tarifario: [
    { intervencao: "Limpeza profissional de colchão", valor: 60 },
    { intervencao: "Limpeza profissional de tapete ou cortinado", valor: 30 },
    { intervencao: "Limpeza profissional do quarto por odor persistente a tabaco", valor: 120 },
    { intervencao: "Desinfestação por permanência de animal", valor: 150 },
    { intervencao: "Reparação e pintura de parede até 1 m²", valor: 45 },
    { intervencao: "Repintura integral do quarto", valor: 180 },
    { intervencao: "Reparação de furo, risco ou mossa em mobiliário ou porta", valor: 40 },
    { intervencao: "Reposição do código do cofre por perda", valor: 20 },
    { intervencao: "Substituição de fechadura por perda de chave", valor: 25, somaAoValor: "da fechadura" },
    { intervencao: "Limpeza geral do quarto entregue em estado não conforme", valor: 70 },
  ],
};

/** A marca, o recheio-tipo e o tarifário de uma gestão, e nada da pessoa nem
 *  da firma. */
export const organizacaoDe = (g: DadosDaOrganizacao): DadosDaOrganizacao => ({
  marca: g.marca, recheio: g.recheio, tarifario: g.tarifario,
});

/** O que os contratos dizem de uma gestora (`EntidadeGestora`), tirado de uma
 *  gestão que traz também a pessoa. */
export const entidadeDe = (g: EntidadeGestora): EntidadeGestora => ({
  denominacao: g.denominacao, nipc: g.nipc, morada: g.morada, email: g.email, telefone: g.telefone,
  ...(g.marca !== undefined ? { marca: g.marca } : {}),
  ...(g.natureza ? { natureza: g.natureza } : {}),
});

/** Um código de acesso: o que abre uma porta, uma rede ou uma conta.
 *
 *  Vive na app porque a alternativa é pior. Hoje isto anda num grupo de
 *  WhatsApp, num papel colado por dentro do armário da cozinha e na cabeça de
 *  quem cá está há mais tempo — e quando um inquilino sai, o código sai com ele
 *  e fica a saber-se para sempre. Aqui, muda-se num sítio.
 *
 *  **O que é de quem.** Um cacifo é de um quarto e só esse quarto o vê; a rede e
 *  os serviços são da casa e vêm-nos todos. É a filtragem que `residente/dados.ts`
 *  faz, e é a única coisa que impede o ecrã dos códigos de ser um molho de
 *  chaves de toda a gente. Numa casa inteira a distinção não existe: há uma
 *  unidade só, e tudo o que é da casa é dela. */
export type Codigo = {
  id: string;
  casaId: string;
  /** Arruma a lista e escolhe o ícone. */
  familia: "porta" | "cacifo" | "rede" | "servico";
  nome: string;
  /** Só nos que são de uma unidade. Sem isto é da casa. */
  unidadeId?: string;
  /** Os campos, pela ordem em que se usam: primeiro o utilizador, depois a
   *  chave. `secreto` diz quais se tapam — um nome de rede não é segredo, a
   *  palavra-passe dela é. */
  campos: { rotulo: string; valor: string; secreto: boolean }[];
  nota?: string;
  /** Quando a gestão o mudou pela última vez. Interessa: um código que não muda
   *  há dois anos é um código que meia rua conhece. Só muda quando muda um
   *  valor (a base escreve-o). */
  atualizado: string;
  /** Quando se criou, "AAAA-MM-DD" (na hora de Lisboa): o sino distingue um
   *  código novo de um que mudou. */
  criadoEm?: string;
  /** A versão, que a folha da gestão manda ao guardar: a base recusa quando
   *  outro separador o mudou entretanto. */
  versao?: number;
};

/** Uma instrução: como se faz uma coisa nesta casa.
 *
 *  Nasce sempre do mesmo: a máquina de lavar tem um programa que ninguém
 *  adivinha, o esquentador apaga-se e há um botão para o voltar a acender, o
 *  contentor amarelo sai à segunda. A gestão explica uma vez e deixa de o
 *  explicar a cada inquilino que entra.
 *
 *  Duas proveniências, e não uma. **Vídeo** é um ficheiro que a gestão
 *  carregou: é nosso, vê-se dentro da app e não depende de mais ninguém.
 *  **Ligação** é o que já existe lá fora — o tutorial do fabricante, a página
 *  da câmara sobre a recolha — e abre-se onde vive. Tratar as duas como a
 *  mesma coisa era pôr uma página de terceiros dentro de um leitor de vídeo.
 *
 *  `onde` usa os mesmos locais das ocorrências, de propósito: quem reporta que
 *  a máquina deixa água e quem procura como a pôr a trabalhar estão a pensar
 *  no mesmo sítio da casa. */
export type Instrucao = {
  id: string;
  casaId: string;
  titulo: string;
  descricao: string;
  /** O id de um espaço desta casa, "quarto" (os quartos, numa casa por quartos)
   *  ou "casa" (a casa em geral). Um espaço apagado, ou a casa passada a
   *  inteira, passa as instruções dele para "casa" (a base, por gatilhos). */
  onde: string;
  /** Quatro proveniências. **Vídeo** é um ficheiro nosso. **Embutido** é um
   *  vídeo que vive no YouTube ou no Vimeo e se vê aqui dentro na mesma.
   *  **Ligação** é uma página, e página nenhuma se mete dentro de um leitor de
   *  vídeo. **Documento** é o manual em PDF, desde 21 de outubro de 2026, que
   *  abre num separador. */
  tipo: "video" | "embutido" | "ligacao" | "documento";
  /** No vídeo e no PDF: o ficheiro. Desde 21 de outubro de 2026 vive no
   *  contentor privado `instrucoes` (`caminho`, com o id do ficheiro e os bytes
   *  que o armazenamento diz), e o `url` é a ligação assinada que a loja lhe dá;
   *  os três vídeos do exemplo são ficheiros da app (`url` sem `caminho`).
   *  `naoAbriu` quando a ligação não se conseguiu agora. No vídeo, quanto tempo
   *  dura, em segundos: a duração escreve-se na lista porque é a pergunta que se
   *  faz antes de carregar em reproduzir — tenho dois minutos para isto agora?
   *
   *  As medidas vêm com o ficheiro porque quem filma isto filma com o
   *  telemóvel na mão, e o telemóvel na mão está ao alto. Guardadas, a caixa
   *  do leitor nasce com a forma certa e não há salto quando o vídeo carrega.
   *  São opcionais: quando faltam, o leitor mede-se a si próprio. */
  ficheiro?: {
    nome: string;
    url: string;
    caminho?: string;
    /** Num ficheiro da app, o `url` como a base o guarda ("/instrucoes/…"); o
     *  `url` é o mesmo, já resolvido. */
    original?: string;
    bytes?: number;
    largura?: number;
    altura?: number;
    naoAbriu?: boolean;
  };
  segundos?: number;
  /** Na ligação e no embutido: para onde vai e de quem é o sítio. No embutido
   *  é o endereço tal como quem publica o colou — `watch?v=`, `youtu.be`,
   *  `shorts`, o que for — e é `lib/embutir.ts` que o traduz.
   *
   *  A fonte vai à vista antes de se carregar. Na ligação porque sair da app é
   *  uma coisa que se avisa; no embutido porque abrir a folha vai contactar o
   *  servidor deles, e quem não quiser tem direito a saber antes. */
  ligacao?: string;
  fonte?: string;
  /** Só no embutido, e só quando não é 16:9. Um Short do YouTube é 0.5625 e
   *  pede a folha estreita, como um vídeo nosso filmado ao alto. Não se mede
   *  sozinho: o que está dentro de uma `iframe` de outro domínio não se lê. */
  proporcao?: number;
  autor: string;
  publicada: string;
  /** A versão, que a base sobe a cada mudança: a folha da gestão manda a que
   *  abriu, e a base recusa a mudança quando já não é essa. */
  versao?: number;
};

/** Aviso da gestão para todos os residentes de uma casa. `data` é o dia em que
 *  se publicou, e `autor` quem fala pela gestão nesse dia (a base escreve os
 *  dois); `ate`, opcional, o último dia em que aparece no Início dos residentes;
 *  `mudadoEm`, quando o título ou o texto mudaram depois de publicado (o
 *  "Mudado a" dos residentes), e `alteradoEm`, quando mudou fosse o que fosse,
 *  também o "mostrar até" (a regra de quem saiu), as duas na hora de Lisboa,
 *  "AAAA-MM-DDTHH:MM"; `publicadoEm`, o instante da publicação como a base o
 *  dá, com os microssegundos, só para ordenar os avisos do mesmo dia. Escreve-o
 *  a gestão na ficha da casa (caderno `2026-10-21-a-vida-da-casa.md`). */
export type Aviso = {
  id: string;
  casaId: string;
  titulo: string;
  texto: string;
  data: string;
  autor: string;
  ate?: string;
  mudadoEm?: string;
  alteradoEm?: string;
  publicadoEm?: string;
};

/** O que um residente levanta à gestão.
 *
 *  Um só objeto para o problema e para a sugestão, porque o percurso é o
 *  mesmo: alguém escreve, a gestão lê, responde e fecha. O que muda é a
 *  palavra com que se diz cada estado — uma sugestão não se resolve,
 *  aceita-se — e isso é rotulagem, não é modelo.
 *    `onde`      o id de uma zona, ou "quarto", "casa" ou "gestao".
 *    `urgencia`  só nos problemas: uma sugestão não tem pressa.
 *    `fotos`     as fotografias, no armazenamento de ficheiros desde a fase 4
 *                da passagem ao servidor (`residente/ocorrencias.ts`). */
/** Uma fotografia anexada. O nome e o tamanho vão com o ficheiro porque são
 *  dele, e porque é por eles que se distingue uma das outras ao editar — uma
 *  URL não diz nada a ninguém.
 *    `url`       o que o `<img>` mostra: uma ligação assinada do armazenamento,
 *                ou, numa acabada de escolher, uma URL de objeto;
 *    `caminho`   onde está guardada, no contentor `ocorrencias`;
 *    `ficheiro`  só numa acabada de escolher, até se guardar. */
export type Foto = { url: string; nome: string; bytes: number; caminho?: string; ficheiro?: File };
export type TipoDeOcorrencia = "problema" | "sugestao";
export type EstadoDeOcorrencia = "recebida" | "emCurso" | "concluida" | "semSeguimento";
export type Urgencia = "podeEsperar" | "incomoda" | "urgente";
export type Ocorrencia = {
  id: string;
  casaId: string;
  autorId: string;
  tipo: TipoDeOcorrencia;
  onde: string;
  assunto: string;
  descricao: string;
  criada: string;
  /** Quando o próprio a alterou depois de enviada. A gestão precisa de saber
   *  que o texto a que respondeu deixou de ser aquele. */
  editada?: string;
  estado: EstadoDeOcorrencia;
  urgencia?: Urgencia;
  fotos?: Foto[];
  /** Enviada sem nome.
   *
   *  O autorId continua guardado, e tem de continuar: é por ele que esta
   *  lista sabe quais são as minhas. O que a marca promete é outra coisa —
   *  que o lado da gestão não mostra quem escreveu. Promessa que tem de ser
   *  cumprida lá, e que, quando o Supabase entrar, tem de ser uma política de
   *  acesso e não um hábito: anónimo que depende de a interface se lembrar de
   *  esconder o nome não é anónimo nenhum. */
  anonima?: boolean;
  resposta?: { autor: string; texto: string; data: string };
};

/* Os donos das quatro casas, inventados. Os casos estão escolhidos para a
   contratação ter de os saber escrever todos:
   - o Barreiro é de um só, divorciado: o caso simples;
   - o Lavradio é de dois irmãos, por herança, e a conta da renda está só em
     nome da irmã, que é quem trata dela — uma conta para dois proprietários,
     com um titular só. O irmão é casado em separação de bens, e por isso o
     cônjuge não tem de consentir;
   - o Seixal é de um só, casado em comunhão de adquiridos, e a casa veio-lhe
     por herança: é bem próprio, mas o regime pede o consentimento da mulher,
     que não é dona. É o único `conjuge` destes dados;
   - a Moita é de um casal, os dois donos e os dois na conta: assinam os dois
     como Senhorio, e ninguém consente ao lado.
   Os NIF, os números dos documentos e os IBAN são inventados e inválidos de
   propósito, como os dos inquilinos: o algarismo de controlo do NIF está
   trocado, e o IBAN não passa na conta de verificação, de modo que nenhuma
   transferência de demonstração chega a uma conta real. */
export const proprietarios: Proprietario[] = [
  {
    id: "p1", nome: "Manuel Duarte Fonseca", nif: "178 432 905",
    estadoCivil: "divorciado", naturalidade: "Barreiro", dataNascimento: "1962-05-14",
    documento: { tipo: "Cartão de Cidadão", numero: "71234567", validade: "2029-05-14" },
    morada: "Rua de exemplo 25, 2830-000 Barreiro",
    email: "manuel.fonseca@exemplo.pt", telemovel: "+351 91 300 10 01",
  },
  {
    id: "p2", nome: "Carla Ventura Simões", nif: "193 527 846",
    estadoCivil: "divorciada", naturalidade: "Lavradio, Barreiro", dataNascimento: "1970-09-03",
    documento: { tipo: "Cartão de Cidadão", numero: "72345678", validade: "2030-09-03" },
    morada: "Rua de exemplo 60, 2835-000 Baixa da Banheira",
    email: "carla.simoes@exemplo.pt", telemovel: "+351 93 300 20 02",
  },
  {
    id: "p3", nome: "Paulo Ventura Simões", nif: "184 609 375",
    estadoCivil: "casado sob o regime da separação de bens", naturalidade: "Lavradio, Barreiro",
    dataNascimento: "1974-01-22",
    documento: { tipo: "Cartão de Cidadão", numero: "73456789", validade: "2031-01-22" },
    morada: "Rua de exemplo 9, 1000-000 Lisboa",
    email: "paulo.simoes@exemplo.pt", telemovel: "+351 96 300 30 03",
  },
  {
    id: "p4", nome: "Jorge Almeida Pinto", nif: "169 254 813",
    estadoCivil: "casado sob o regime da comunhão de adquiridos", naturalidade: "Seixal",
    dataNascimento: "1958-11-08",
    documento: { tipo: "Cartão de Cidadão", numero: "74567890", validade: "2028-11-08" },
    morada: "Rua de exemplo 31, 2840-000 Seixal",
    email: "jorge.pinto@exemplo.pt", telemovel: "+351 91 300 40 04",
    conjuge: {
      nome: "Lúcia Ramos Pinto", nif: "205 817 364",
      documento: { tipo: "Cartão de Cidadão", numero: "75678901", validade: "2032-02-17" },
    },
  },
  {
    id: "p5", nome: "António Barros Neves", nif: "198 736 425",
    estadoCivil: "casado sob o regime da comunhão de adquiridos", naturalidade: "Moita",
    dataNascimento: "1966-04-29",
    documento: { tipo: "Cartão de Cidadão", numero: "76789012", validade: "2030-04-29" },
    morada: "Rua de exemplo 14, 2860-000 Moita",
    email: "antonio.neves@exemplo.pt", telemovel: "+351 92 300 50 05",
  },
  {
    id: "p6", nome: "Helena Soares Neves", nif: "213 648 590",
    estadoCivil: "casada sob o regime da comunhão de adquiridos", naturalidade: "Montijo",
    dataNascimento: "1968-07-12",
    documento: { tipo: "Cartão de Cidadão", numero: "77890123", validade: "2033-07-12" },
    morada: "Rua de exemplo 14, 2860-000 Moita",
    email: "helena.neves@exemplo.pt", telemovel: "+351 96 300 60 06",
  },
];

/* O certificado e a licença do Barreiro estão na casa e nos documentos dela,
   com os mesmos números: escrevem-se aqui uma vez, e os dois sítios leem
   daqui. Escritos duas vezes, a primeira correcção a um deles punha o contrato
   e o documento a discordar. */
const CERTIFICADO_DO_BARREIRO: CertificadoEnergetico = { numero: "SCE1249873021", validade: "2032-04-18" };
const LICENCA_DO_BARREIRO = {
  situacao: "emitida", numero: "148/2019", emitidaEm: "2019-07-02", camara: "Câmara Municipal do Barreiro",
} as const satisfies LicencaDeUtilizacao;

/* Três casas arrendadas por quartos, que é o negócio, e uma arrendada inteira,
   que é o caso que a app tem de saber servir sem se desenhar à volta dele.

   As três por quartos têm a licença emitida, que é a única que os modelos de
   quarto sabem escrever. A Moita é um prédio anterior a 1951, com a licença
   dispensada: é a casa inteira que exercita o bloco condicional dos modelos.

   As regras escrevem só o que difere do Regulamento Interno, e o que difere sai
   do que estes dados já dizem de cada casa: o Barreiro e o Lavradio têm
   esquentador (as instruções e a avaria do Lavradio falam dele), e a água
   quente é instantânea; o Seixal é uma moradia — sem fração na matriz —, e não
   tem condomínio, mas tem a única câmara destes dados, à entrada; o Lavradio
   não tem plataformas de entretenimento, que só o Barreiro tem nos acessos. O
   dia da limpeza é de cada casa, e o Regulamento não lhe dá valor. O grupo do
   Barreiro e do Seixal é o Grupo da app; o Lavradio fica no do Regulamento.
   A Moita, arrendada inteira, não tem regras.

   As chaves do regulamento foram tiradas ao acaso uma vez, com o alfabeto e o
   tamanho do token do convite, e ficam: são as ligações que se partilham.

   Os códigos postais são os das localidades com "-000", inventados como as
   ruas e com o ar dos das moradas dos proprietários. As moradas acabam na
   localidade, como sempre se leram nas fichas; o contrato junta-lhes o código
   postal (`moradaCompleta`). Quantos quartos tem cada casa conta-se
   (`numeroDeQuartos`): cinco, três e seis pelas unidades, e dois na Moita, pela
   tipologia. */
export const casas: Casa[] = [
  {
    id: "c1", nome: "Barreiro T4", morada: "Rua de exemplo 12, Barreiro", codigoPostal: "2830-000",
    localidade: "Barreiro", concelho: "Barreiro", distrito: "Setúbal", tipologia: "T4", regime: "quartos",
    proprietarios: ["p1"],
    contaDaRenda: { iban: "PT50 0000 0001 1111 1111 1111 1", titular: "Manuel Duarte Fonseca" },
    identificacaoPredial: "inscrito na matriz predial urbana da União das Freguesias de Barreiro e "
      + "Lavradio sob o artigo 4127, fração C, e descrito na Conservatória do Registo Predial do "
      + "Barreiro sob o n.º 2318",
    certificadoEnergetico: CERTIFICADO_DO_BARREIRO,
    licencaDeUtilizacao: LICENCA_DO_BARREIRO,
    chaveDoRegulamento: "ru35c8qhfua6653bwagtftf3",
    regras: { aguaQuente: "instantanea", diaDaLimpeza: "sexta", grupoDeResidentes: "Grupo da casa, na aplicação" },
    /* A luz e o gás vêm na mesma factura, nas facturas do exemplo. */
    consumos: ["agua", "eletricidade", "gas"],
  },
  {
    id: "c2", nome: "Lavradio T3", morada: "Rua de exemplo 40, Lavradio", codigoPostal: "2835-000",
    localidade: "Lavradio", concelho: "Barreiro", distrito: "Setúbal", tipologia: "T3", regime: "quartos",
    proprietarios: ["p2", "p3"],
    contaDaRenda: { iban: "PT50 0000 0002 2222 2222 2222 2", titular: "Carla Ventura Simões" },
    identificacaoPredial: "inscrito na matriz predial urbana da União das Freguesias de Barreiro e "
      + "Lavradio sob o artigo 1893, fração A, e descrito na Conservatória do Registo Predial do "
      + "Barreiro sob o n.º 905",
    certificadoEnergetico: { numero: "SCE1310457782", validade: "2031-09-30" },
    licencaDeUtilizacao: {
      situacao: "emitida", numero: "63/2004", emitidaEm: "2004-03-15", camara: "Câmara Municipal do Barreiro",
    },
    chaveDoRegulamento: "k44pbd8cv7isk9n2eevy2rd5",
    regras: {
      aguaQuente: "instantanea",
      servicos: ["limpeza", "condominio", "reparacoes", "internet", "reservas", "manutencao"],
      diaDaLimpeza: "quarta",
    },
  },
  {
    id: "c3", nome: "Seixal T5", morada: "Rua de exemplo 7, Seixal", codigoPostal: "2840-000",
    localidade: "Seixal", concelho: "Seixal", distrito: "Setúbal", tipologia: "T5", regime: "quartos",
    proprietarios: ["p4"],
    contaDaRenda: { iban: "PT50 0000 0003 3333 3333 3333 3", titular: "Jorge Almeida Pinto" },
    identificacaoPredial: "inscrito na matriz predial urbana da União das Freguesias do Seixal, "
      + "Arrentela e Aldeia de Paio Pires sob o artigo 6602, e descrito na Conservatória do Registo "
      + "Predial do Seixal sob o n.º 3471",
    certificadoEnergetico: { numero: "SCE1288130654", validade: "2030-06-11" },
    licencaDeUtilizacao: {
      situacao: "emitida", numero: "211/2011", emitidaEm: "2011-10-24", camara: "Câmara Municipal do Seixal",
    },
    chaveDoRegulamento: "s86wv8spbi7yge6xcphfxa85",
    regras: {
      videovigilancia: { existe: true, onde: "à entrada, virada para a porta da rua e para o portão do quintal" },
      servicos: ["limpeza", "reparacoes", "internet", "entretenimento", "reservas", "manutencao"],
      diaDaLimpeza: "segunda",
      grupoDeResidentes: "Grupo da casa, na aplicação",
    },
  },
  {
    id: "c4", nome: "Moita T2", morada: "Rua de exemplo 3, Moita", codigoPostal: "2860-000",
    localidade: "Moita", concelho: "Moita", distrito: "Setúbal", tipologia: "T2", regime: "inteira",
    proprietarios: ["p5", "p6"],
    contaDaRenda: {
      iban: "PT50 0000 0004 4444 4444 4444 4", titular: "António Barros Neves e Helena Soares Neves",
    },
    identificacaoPredial: "inscrito na matriz predial urbana da freguesia da Moita sob o artigo 812, "
      + "e descrito na Conservatória do Registo Predial da Moita sob o n.º 1975",
    certificadoEnergetico: { numero: "SCE1402276319", validade: "2034-01-20" },
    licencaDeUtilizacao: { situacao: "dispensada" },
    chaveDoRegulamento: "sq49zhatzecgxxiqe4v6wpnv",
  },
];

/* Os inquilinos pela ordem das unidades, que é a ordem por que o menu "Ver a
   app como" os mostra dentro de cada casa. Os do Lavradio e os dois primeiros do
   Seixal têm os nomes que o canvas lhes dá; os do Quarto 3 ao 6 do Seixal, o
   casal da Moita e o Diogo, que já saiu do Barreiro, são inventados.

   **Os NIF são inventados e inválidos de propósito**: o nono algarismo, o de
   controlo, está trocado — o módulo 11 sobre os oito primeiros dá outro. Assim
   nenhum pode ser o de uma pessoa real, nem por acaso, e um NIF destes que
   apareça um dia num recibo verdadeiro denuncia-se no primeiro validador. Os
   números dos documentos também são inventados, e com ar disso: sequências que
   ninguém confunde com um número a sério. As validades são datas fixas, longe
   o bastante para não caducarem durante a demonstração.

   Faltam dados a três pessoas, e é de propósito, para a ficha ter de mostrar o
   que está por preencher: a Carolina, que só entra no mês que vem, ainda não
   entregou o NIF nem o documento, nem disse o estado civil, a naturalidade e a
   data de nascimento; o Nuno e o Diogo nunca deram um contacto de emergência.
   O estado civil, a naturalidade e a data de nascimento dos outros são
   inventados, como o resto, e escritos como no contrato: o estado civil no
   género de cada um, a naturalidade pelo concelho ou pelo país. */
export const inquilinos: Inquilino[] = [
  {
    id: "i1", nome: "Marta Silva", email: "marta@exemplo.pt", telemovel: "+351 91 111 11 11",
    nif: "212 345 673",
    estadoCivil: "solteira", naturalidade: "Setúbal", dataNascimento: "1998-04-17",
    documento: { tipo: "Cartão de Cidadão", numero: "12345678", validade: "2031-03-03" },
    emergencia: { nome: "Ana Silva", relacao: "Mãe", telemovel: "+351 91 900 01 01" },
  },
  {
    id: "i2", nome: "Edson Lima", email: "edson@exemplo.pt", telemovel: "+351 91 222 22 22",
    nif: "223 456 781",
    estadoCivil: "solteiro", naturalidade: "Recife, Brasil", dataNascimento: "1996-11-02",
    documento: { tipo: "Passaporte", numero: "AB123456", validade: "2030-07-14" },
    emergencia: { nome: "Cláudia Lima", relacao: "Irmã", telemovel: "+351 92 900 02 02" },
  },
  {
    id: "i3", nome: "João Pereira", email: "joao@exemplo.pt", telemovel: "+351 91 234 56 78",
    nif: "234 567 890",
    estadoCivil: "solteiro", naturalidade: "Viseu", dataNascimento: "1997-02-23",
    documento: { tipo: "Cartão de Cidadão", numero: "11223344", validade: "2029-11-20" },
    emergencia: { nome: "Rosa Pereira", relacao: "Mãe", telemovel: "+351 96 900 03 03" },
  },
  {
    id: "i4", nome: "Nádia Costa", email: "nadia@exemplo.pt", telemovel: "+351 91 444 44 44",
    nif: "245 678 914",
    estadoCivil: "solteira", naturalidade: "Braga", dataNascimento: "2001-09-08",
    documento: { tipo: "Cartão de Cidadão", numero: "22334455", validade: "2034-02-09" },
    emergencia: { nome: "Luís Costa", relacao: "Pai", telemovel: "+351 93 900 04 04" },
  },
  {
    id: "i6", nome: "Alberto Sousa", email: "alberto@exemplo.pt", telemovel: "+351 91 666 66 66",
    nif: "256 789 127",
    estadoCivil: "divorciado", naturalidade: "Barreiro", dataNascimento: "1987-06-30",
    documento: { tipo: "Cartão de Cidadão", numero: "33445566", validade: "2028-05-17" },
    emergencia: { nome: "Fernanda Sousa", relacao: "Irmã", telemovel: "+351 91 900 06 06" },
  },
  {
    id: "i7", nome: "Mónica Reis", email: "monica@exemplo.pt", telemovel: "+351 91 777 77 77",
    nif: "267 891 238",
    estadoCivil: "solteira", naturalidade: "Coimbra", dataNascimento: "1999-12-12",
    documento: { tipo: "Cartão de Cidadão", numero: "44556677", validade: "2032-09-30" },
    emergencia: { nome: "Paulo Reis", relacao: "Irmão", telemovel: "+351 96 900 07 07" },
  },
  {
    id: "i8", nome: "Mário Antunes", email: "mario@exemplo.pt", telemovel: "+351 91 888 88 88",
    nif: "278 912 347",
    estadoCivil: "solteiro", naturalidade: "Leiria", dataNascimento: "1994-03-05",
    documento: { tipo: "Cartão de Cidadão", numero: "55667788", validade: "2033-01-12" },
    emergencia: { nome: "Sara Lopes", relacao: "Companheira", telemovel: "+351 92 900 08 08" },
  },
  {
    /* Assinou e entra no mês que vem: o NIF e o documento ainda não chegaram. */
    id: "i5", nome: "Carolina Martins", email: "carolina@exemplo.pt", telemovel: "+351 91 555 55 55",
    emergencia: { nome: "Isabel Martins", relacao: "Mãe", telemovel: "+351 91 900 05 05" },
  },
  {
    id: "i10", nome: "Ambrósio Neto", email: "ambrosio@exemplo.pt", telemovel: "+351 92 101 01 01",
    nif: "289 123 454",
    estadoCivil: "solteiro", naturalidade: "Luanda, Angola", dataNascimento: "1993-08-19",
    documento: { tipo: "Título de residência", numero: "TR1234567", validade: "2027-06-30" },
    emergencia: { nome: "Lurdes Neto", relacao: "Irmã", telemovel: "+351 93 900 10 10" },
  },
  {
    id: "i11", nome: "Inês Carvalho", email: "ines@exemplo.pt", telemovel: "+351 96 311 42 08",
    nif: "291 234 560",
    estadoCivil: "solteira", naturalidade: "Évora", dataNascimento: "2000-05-27",
    documento: { tipo: "Cartão de Cidadão", numero: "66778899", validade: "2030-10-05" },
    emergencia: { nome: "Miguel Carvalho", relacao: "Irmão", telemovel: "+351 96 900 11 11" },
  },
  {
    id: "i12", nome: "Rui Tavares", email: "rui@exemplo.pt", telemovel: "+351 93 254 18 90",
    nif: "213 579 244",
    estadoCivil: "solteiro", naturalidade: "Faro", dataNascimento: "1995-10-14",
    documento: { tipo: "Cartão de Cidadão", numero: "77889900", validade: "2031-12-01" },
    emergencia: { nome: "Catarina Tavares", relacao: "Irmã", telemovel: "+351 91 900 12 12" },
  },
  {
    id: "i13", nome: "Sofia Mendes", email: "sofia@exemplo.pt", telemovel: "+351 91 487 33 15",
    nif: "224 681 355",
    estadoCivil: "solteira", naturalidade: "Aveiro", dataNascimento: "1998-01-31",
    documento: { tipo: "Cartão de Cidadão", numero: "88990011", validade: "2035-04-22" },
    emergencia: { nome: "Pedro Almeida", relacao: "Companheiro", telemovel: "+351 93 900 13 13" },
  },
  {
    id: "i14", nome: "Tiago Ferreira", email: "tiago@exemplo.pt", telemovel: "+351 92 640 75 21",
    nif: "235 792 463",
    estadoCivil: "solteiro", naturalidade: "Porto", dataNascimento: "1999-07-09",
    documento: { tipo: "Cartão de Cidadão", numero: "99001122", validade: "2029-08-08" },
    emergencia: { nome: "Graça Ferreira", relacao: "Mãe", telemovel: "+351 92 900 14 14" },
  },
  /* O casal que arrenda a Moita inteira. Dois titulares no mesmo contrato, a
     Rita primeiro: é ela a principal, e é por ela que a gestão os conhece. O
     contacto de emergência da Rita é a mãe, e não o Nuno, que mora com ela; o
     Nuno não deu nenhum. */
  {
    id: "i16", nome: "Rita Cardoso", email: "rita@exemplo.pt", telemovel: "+351 96 482 10 37",
    nif: "246 813 572",
    estadoCivil: "casada", naturalidade: "Almada", dataNascimento: "1991-02-16",
    documento: { tipo: "Cartão de Cidadão", numero: "10203040", validade: "2032-03-15" },
    emergencia: { nome: "Teresa Gomes", relacao: "Mãe", telemovel: "+351 96 900 16 16" },
  },
  {
    id: "i17", nome: "Nuno Cardoso", email: "nuno@exemplo.pt", telemovel: "+351 93 507 64 12",
    nif: "257 924 681",
    estadoCivil: "casado", naturalidade: "Seixal", dataNascimento: "1989-11-25",
    documento: { tipo: "Cartão de Cidadão", numero: "50607080", validade: "2033-06-21" },
  },
  /* O ex-inquilino do Quarto 5 do Barreiro, que saiu há dois meses. É a razão
     de o quarto estar vago e a única pessoa que saiu destes dados — o outro
     contrato terminado é o primeiro do Alberto, que renovou e lá continua —:
     sem ele a app não tinha rotação nenhuma para mostrar, nem um "vago desde".
     Saiu com a caução por devolver, que é a pendência que o mantém à vista
     da gestão (ver `montarContratos`). Fica no
     fim e fora do menu de perfis — ver `perfisDeDemonstracao`. Sem contacto
     de emergência: nunca o deu, e agora já não se lhe pede. */
  {
    id: "i15", nome: "Diogo Matos", email: "diogo@exemplo.pt", telemovel: "+351 93 715 20 46",
    nif: "268 135 798",
    estadoCivil: "solteiro", naturalidade: "Santarém", dataNascimento: "1997-05-03",
    documento: { tipo: "Cartão de Cidadão", numero: "90807060", validade: "2030-02-28" },
  },
];

/* O total de cada quarto é o que era; o que muda é estar repartido pelas três
   rubricas do contrato. A provisão de consumos e a taxa de serviços são iguais
   para todos — a água, a luz, a limpeza e a internet não dependem do tamanho do
   quarto — e o que distingue um quarto do outro é a renda habitacional.
   Catorze quartos, os que as três casas por quartos declaram: cinco, três e
   seis. E uma casa inteira, a da Moita.

   Os quartos do Barreiro têm os atributos da casa configurável (12 de outubro
   de 2026), escolhidos para baterem com as rendas: o Quarto 5, o mais caro, é o
   maior, com casa de banho privativa e varanda; o Quarto 3 também tem a sua; o
   Quarto 2, o mais barato, é o pequeno, de cama de solteiro; o Quarto 4 é
   interior, sem varanda nem janela para a rua. Os do Lavradio e do Seixal ficam
   sem nenhum, de propósito: a ficha da unidade tem de mostrar o que está por
   preencher. */
export const unidades: Unidade[] = [
  { id: "q1", casaId: "c1", tipo: "quarto", nome: "Quarto 1", rendaHabitacional: 355, provisaoDeConsumos: 30, plafondDeConsumo: 30, taxaDeServicos: 35,
    area: 13, casaDeBanho: "partilhada", cama: "casal", exterior: "janela", mobilado: true },
  { id: "q2", casaId: "c1", tipo: "quarto", nome: "Quarto 2", rendaHabitacional: 325, provisaoDeConsumos: 30, plafondDeConsumo: 30, taxaDeServicos: 35,
    area: 10, casaDeBanho: "partilhada", cama: "solteiro", exterior: "janela", mobilado: true },
  { id: "q3", casaId: "c1", tipo: "quarto", nome: "Quarto 3", rendaHabitacional: 385, provisaoDeConsumos: 30, plafondDeConsumo: 30, taxaDeServicos: 35,
    area: 14, casaDeBanho: "privativa", cama: "casal", exterior: "janela", mobilado: true },
  { id: "q4", casaId: "c1", tipo: "quarto", nome: "Quarto 4", rendaHabitacional: 345, provisaoDeConsumos: 30, plafondDeConsumo: 30, taxaDeServicos: 35,
    area: 12, casaDeBanho: "partilhada", cama: "casal", exterior: "nenhum", mobilado: true },
  { id: "q5", casaId: "c1", tipo: "quarto", nome: "Quarto 5", rendaHabitacional: 405, provisaoDeConsumos: 30, plafondDeConsumo: 30, taxaDeServicos: 35,
    area: 16, casaDeBanho: "privativa", cama: "casal", exterior: "varanda", mobilado: true },
  { id: "q6", casaId: "c2", tipo: "quarto", nome: "Quarto 1", rendaHabitacional: 315, provisaoDeConsumos: 30, plafondDeConsumo: 30, taxaDeServicos: 35 },
  { id: "q7", casaId: "c2", tipo: "quarto", nome: "Quarto 2", rendaHabitacional: 335, provisaoDeConsumos: 30, plafondDeConsumo: 30, taxaDeServicos: 35 },
  { id: "q8", casaId: "c2", tipo: "quarto", nome: "Quarto 3", rendaHabitacional: 295, provisaoDeConsumos: 30, plafondDeConsumo: 30, taxaDeServicos: 35 },
  { id: "q9", casaId: "c3", tipo: "quarto", nome: "Quarto 1", rendaHabitacional: 365, provisaoDeConsumos: 30, plafondDeConsumo: 30, taxaDeServicos: 35 },
  { id: "q10", casaId: "c3", tipo: "quarto", nome: "Quarto 2", rendaHabitacional: 335, provisaoDeConsumos: 30, plafondDeConsumo: 30, taxaDeServicos: 35 },
  { id: "q11", casaId: "c3", tipo: "quarto", nome: "Quarto 3", rendaHabitacional: 345, provisaoDeConsumos: 30, plafondDeConsumo: 30, taxaDeServicos: 35 },
  { id: "q12", casaId: "c3", tipo: "quarto", nome: "Quarto 4", rendaHabitacional: 375, provisaoDeConsumos: 30, plafondDeConsumo: 30, taxaDeServicos: 35 },
  { id: "q13", casaId: "c3", tipo: "quarto", nome: "Quarto 5", rendaHabitacional: 325, provisaoDeConsumos: 30, plafondDeConsumo: 30, taxaDeServicos: 35 },
  { id: "q14", casaId: "c3", tipo: "quarto", nome: "Quarto 6", rendaHabitacional: 355, provisaoDeConsumos: 30, plafondDeConsumo: 30, taxaDeServicos: 35 },
  /* A Moita inteira. A água e a luz estão em nome de quem lá mora, como é
     costume numa casa arrendada inteira: sem provisão, sem taxa de serviços e
     sem plafond, e portanto sem acerto. O id não começa por "q" porque não é um
     quarto; de resto é tão opaco como os outros. */
  { id: "u15", casaId: "c4", tipo: "casa", nome: NOME_DA_CASA_INTEIRA, rendaHabitacional: 950, provisaoDeConsumos: 0, plafondDeConsumo: 0, taxaDeServicos: 0 },
];

/* --- O dinheiro ----------------------------------------------------------
   Contado a partir de hoje, pela mesma razão das reservas: um contrato que
   acabou há três meses e um histórico que pára em setembro não mostram nada.

   Dezasseis contratos: quinze de quartos — um por inquilino, e dois do
   Alberto, que renovou — e o da Moita, com dois titulares. Os ecrãs da gestão
   precisam de ver de tudo — um a acabar este mês, dois a acabar em menos de
   três, um por começar, um que já acabou com a caução por devolver, uma
   renovação e uma casa inteira —, e o lado do residente precisa de que trocar
   de perfil dê sempre uma conta com conteúdo, que é a maneira de ver esta app
   por dentro.

   Os auxiliares recebem `hoje`, que por omissão é agora. É o que deixa provar
   fora do browser que os dados fazem sentido no dia 1, no dia 9 e no dia 31,
   sem esperar pelo calendário. */
const doMes = (mesesDaqui: number, hoje = new Date()) => {
  const d = new Date(hoje);
  d.setDate(1);
  d.setMonth(d.getMonth() + mesesDaqui);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

/** O primeiro ou o último dia de um mês, a contar de hoje. O último dia
 *  apanha-se pedindo o dia zero do mês seguinte, que o Date resolve sozinho. */
const aoMes = (mesesDaqui: number, dia: number | "fim", hoje = new Date()) => {
  const d = new Date(hoje);
  d.setDate(1);
  d.setMonth(d.getMonth() + mesesDaqui + (dia === "fim" ? 1 : 0));
  if (dia === "fim") d.setDate(0);
  else d.setDate(dia);
  return diaEmIso(d);
};

/** Os contratos, contados a partir de `hoje`.
 *
 *  Começam no dia 1 e acabam no último dia de um mês, que é como estes se
 *  assinam. As rubricas copiam-se da unidade e a caução é de duas mensalidades
 *  (3.4) — copiadas e não apontadas, porque a unidade é o preço pedido e o
 *  contrato o acordado, e no dia em que o quarto subir o contrato fica onde
 *  estava. Os fins estão escolhidos para os ecrãs terem o que mostrar: a
 *  Mónica acaba no fim deste mês, a Inês no do próximo, a Marta dois depois, e
 *  os restantes espalham-se entre seis e catorze meses.
 *
 *  O que não é preço segue as mesmas regras para todos, e **nenhuma data fica
 *  no futuro**, como nos pagamentos — o que ainda não aconteceu não tem data:
 *  - a caução entra no dia em que o contrato começa, que nestes dados é o da
 *    assinatura (3.4) e o do primeiro mês, em `gerarPagamentos`. A Carolina,
 *    que só entra no mês que vem, ainda não a pagou;
 *  - o senhorio comunica cada contrato às Finanças uns dias depois de ele
 *    começar, uns mais depressa do que outros. O da Carolina ainda não, e o da
 *    Nádia só a partir do dia 4: até lá está por comunicar, como estaria;
 *  - numa renovação, a caução do contrato antigo passa para o novo. Ver o fim
 *    da função. */
export function montarContratos(hoje = new Date()): Contrato[] {
  const hojeIso = diaEmIso(hoje);
  const jaFoi = (iso: string) => (iso <= hojeIso ? iso : undefined);

  const contrato = (
    id: string, unidadeId: string, titulares: string[],
    inicio: [number, number | "fim"], fim: [number, number | "fim"],
    /* Quantos dias depois do início o senhorio o comunicou às Finanças. */
    diasAteAsFinancas: number,
    renovaDe?: string,
  ): Contrato => {
    const unidade = unidades.find((u) => u.id === unidadeId);
    if (!unidade) throw new Error(`O contrato ${id} aponta para uma unidade que não existe: ${unidadeId}.`);
    const rubricas: Rubricas = {
      rendaHabitacional: unidade.rendaHabitacional,
      provisaoDeConsumos: unidade.provisaoDeConsumos,
      taxaDeServicos: unidade.taxaDeServicos,
    };
    const comeca = aoMes(inicio[0], inicio[1], hoje);
    const recebida = jaFoi(comeca);
    const comunicado = jaFoi(diasDepois(comeca, diasAteAsFinancas));
    /* Os campos que ainda não têm valor não existem, em vez de irem a
       `undefined`: é o que o tipo diz, e é como chegam da base. */
    return {
      id, unidadeId, titulares,
      inicio: comeca,
      fim: aoMes(fim[0], fim[1], hoje),
      ...rubricas,
      caucao: 2 * totalMensal(rubricas),
      ...(renovaDe ? { renovaDe } : {}),
      ...(recebida ? { caucaoRecebidaEm: recebida } : {}),
      ...(comunicado ? { comunicadoAsFinancas: comunicado } : {}),
    };
  };

  const lista = [
    /* Barreiro T4. */
    contrato("ct1", "q1", ["i1"], [-16, 1], [2, "fim"], 11),
    contrato("ct2", "q2", ["i2"], [-8, 1], [4, "fim"], 5),
    /* Dois anos e meio, e não seis meses: é o único modo de a lista de rendas
       ter de se agrupar por ano, que é o problema que um contrato longo traz. */
    contrato("ct3", "q3", ["i3"], [-30, 1], [6, "fim"], 9),
    /* A Nádia entrou no dia 1 deste mês. Não tem histórico, e não paga um
       cêntimo dos consumos dos meses em que não cá estava — é o caso que o
       apuramento por dia existe para resolver. */
    contrato("ct4", "q4", ["i4"], [0, 1], [12, "fim"], 3),
    /* O do Diogo, que acabou no fim do mês antes do passado. Saiu com a
       caução por devolver — a vistoria de saída ainda não fechou as contas —,
       e é o único contrato com uma pendência depois de acabar: é o caso que
       mostra que quem saiu com assuntos por fechar continua à vista. */
    contrato("ct5", "q5", ["i15"], [-13, 1], [-2, "fim"], 7),
    /* Lavradio T3. O Alberto é o mais antigo da casa: entrou há quase dois
       anos e meio com um contrato de um ano, e renovou-o por mais dois. É a
       renovação destes dados, e é por ela que ele é inquilino desde antes do
       contrato em vigor. */
    contrato("ct6a", "q6", ["i6"], [-29, 1], [-18, "fim"], 12),
    contrato("ct6", "q6", ["i6"], [-17, 1], [6, "fim"], 6, "ct6a"),
    contrato("ct7", "q7", ["i7"], [-11, 1], [0, "fim"], 4),
    contrato("ct8", "q8", ["i8"], [-3, 1], [8, "fim"], 8),
    /* Seixal T5. A Carolina só entra no mês que vem: o Quarto 1 está reservado. */
    contrato("ct9", "q9", ["i5"], [1, 1], [13, "fim"], 6),
    contrato("ct10", "q10", ["i10"], [-14, 1], [9, "fim"], 10),
    contrato("ct11", "q11", ["i11"], [-10, 1], [1, "fim"], 5),
    contrato("ct12", "q12", ["i12"], [-5, 1], [7, "fim"], 2),
    contrato("ct13", "q13", ["i13"], [-1, 1], [10, "fim"], 7),
    contrato("ct14", "q14", ["i14"], [-9, 1], [14, "fim"], 13),
    /* Moita T2, inteira. Dois anos, assinados pelo casal, a Rita primeiro:
       entraram há dez meses e o contrato acaba daqui a uns catorze. */
    contrato("ct15", "u15", ["i16", "i17"], [-10, 1], [13, "fim"], 9),
  ];

  /* Numa renovação, a caução do contrato antigo não volta à mão de quem
     renova: passa para o novo. Escreve-se como fica nas contas — devolvida
     por inteiro no dia em que o novo a recebe, que é o dia em que ele começa
     —, e assim o contrato que acabou não fica com uma pendência que não
     existe, e o novo tem a sua caução como todos os outros. Sem isto, o
     primeiro contrato do Alberto ficava "por devolver" ao lado de um segundo
     que já a tem. */
  return lista.map((c) => {
    const passouEm = renovacaoDe(c, lista)?.caucaoRecebidaEm;
    if (!passouEm || !c.caucaoRecebidaEm) return c;
    return { ...c, caucaoDevolvida: { data: passouEm, valor: c.caucao } };
  });
}

/** O dia que fica `dias` depois de outro, os dois em "AAAA-MM-DD". Ao meio-dia,
 *  pela razão de sempre: à meia-noite, a mudança da hora comia um dia. */
function diasDepois(iso: string, dias: number) {
  const d = new Date(`${iso}T12:00`);
  d.setDate(d.getDate() + dias);
  return diaEmIso(d);
}

/** Como cada pessoa paga, escrito como hábito e não como lista de datas.
 *    `dia`       o dia do mês em que costuma pagar quando paga a tempo. Nunca
 *                depois do vencimento.
 *    `tarde`     a probabilidade de um mês do histórico entrar depois do
 *                vencimento. Só no histórico: no mês corrente, quem não deve
 *                nada paga no seu dia, e assim os atrasos de hoje são os que
 *                estão escritos aqui e não um acaso do sorteio.
 *    `emDivida`  os meses por pagar, contados a partir do corrente: 0 é este,
 *                −1 o anterior. Configurados, e não sorteados. */
type Habito = { dia: number; tarde: number; emDivida?: number[] };

const HABITOS: Record<string, Habito> = {
  /* A Marta deve o mês passado e este. O passado está sempre em atraso, e é
     isso que a mantém "em atraso" em qualquer dia do mês: no dia 1 o mês
     corrente ainda não venceu, e só com ele estaria apenas por pagar. Paga às
     vezes tarde, que é o caminho por onde se chega a dever dois meses. */
  ct1: { dia: 6, tarde: 0.3, emDivida: [-1, 0] },
  /* O Edson deve este mês: por pagar até ao dia 8, em atraso a partir do 9.
     Paga sempre cedo, e não é feitio: os recibos mensais dele são emitidos
     entre o dia 6 e o 9, e um recibo com data anterior ao dinheiro não existe. */
  ct2: { dia: 4, tarde: 0, emDivida: [0] },
  /* O João e a Nádia em dia. */
  ct3: { dia: 2, tarde: 0 },
  ct4: { dia: 1, tarde: 0 },
  ct5: { dia: 5, tarde: 0.1 },
  /* O Alberto paga no dia 3, nos dois contratos. Os dois sorteiam com a mesma
     semente de contrato — o "6" do id —, e não faz mal: os meses não se
     cruzam, e a semente leva o mês. */
  ct6a: { dia: 3, tarde: 0 },
  ct6: { dia: 3, tarde: 0 },
  ct7: { dia: 7, tarde: 0.1 },
  ct8: { dia: 5, tarde: 0.05 },
  /* O Ambrósio paga quase sempre depois do dia 8, e este mês ainda não pagou. */
  ct10: { dia: 8, tarde: 0.85, emDivida: [0] },
  ct11: { dia: 5, tarde: 0.1 },
  ct12: { dia: 2, tarde: 0 },
  ct13: { dia: 4, tarde: 0 },
  ct14: { dia: 6, tarde: 0.05 },
  /* O casal da Moita paga no dia 3, sempre a tempo. */
  ct15: { dia: 3, tarde: 0 },
};

/** Um gerador pseudo-aleatório com semente (mulberry32). Não precisa de ser
 *  bom: precisa de dar amanhã o que deu hoje, e de dar números sem parentesco a
 *  sementes seguidas — um congruencial simples, com o mês como semente, punha
 *  os atrasos de três em três meses, e isso via-se. */
function sorteador(semente: number) {
  let x = semente >>> 0;
  return () => {
    x = (x + 0x6d2b79f5) >>> 0;
    let t = x;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** O mês a seguir a um "AAAA-MM", e quantos meses vão de um a outro. */
const mesSeguinte = (mes: string) => {
  const [ano, numero] = mes.split("-").map(Number);
  return numero === 12 ? `${ano + 1}-01` : `${ano}-${String(numero + 1).padStart(2, "0")}`;
};
const mesesEntre = (de: string, ate: string) => {
  const absoluto = (mes: string) => Number(mes.slice(0, 4)) * 12 + Number(mes.slice(5, 7));
  return absoluto(ate) - absoluto(de);
};

/** As mensalidades de todos os contratos, do mês em que cada um começou ao
 *  mais cedo entre o mês em que acaba e o corrente — o terminado incluído.
 *
 *  O dia em que cada uma entrou sorteia-se, mas com semente fixa, o número do
 *  contrato e o mês absoluto: Março de 2026 da Marta é sempre o mesmo dia,
 *  hoje e daqui a um ano, como o sábado das reservas geradas. Nunca
 *  `Math.random()` — um histórico que muda a cada recarga não se discute.
 *
 *  O que não se sorteia:
 *  - o primeiro mês paga-se no dia em que se assina, com a caução (3.4);
 *  - **nenhuma data fica no futuro.** Uma mensalidade do mês corrente cujo dia
 *    ainda não chegou não está paga: fica sem data, e o estado sai "por
 *    pagar". No dia 1 ninguém pagou ainda o mês, tirando quem assinou nesse
 *    dia;
 *  - os meses em dívida, que vêm de `HABITOS`;
 *  - o estado, que se conta com `estadoDoPagamento` e não se escreve.
 *
 *  Exportada, com `hoje` e as regras por argumento, para se poder correr fora
 *  da app e ver o que dá no dia 1, no dia 9 ou no dia 20. */
export function gerarPagamentos(
  lista: Contrato[],
  hoje = new Date(),
  regras: Pick<DadosDePagamento, "diaDeVencimento"> = dadosDePagamento,
): Pagamento[] {
  const corrente = doMes(0, hoje);
  const hojeIso = diaEmIso(hoje);
  const dois = (n: number) => String(n).padStart(2, "0");
  const resultado: Pagamento[] = [];

  for (const contrato of lista) {
    /* Um contrato que ainda não começou ainda não deve nada, e um que não
       chegou a vigorar não deve nunca. */
    if (contrato.inicio > hojeIso || !chegouAVigorar(contrato)) continue;

    const habito = HABITOS[contrato.id] ?? { dia: regras.diaDeVencimento, tarde: 0 };
    const unidade = unidades.find((u) => u.id === contrato.unidadeId);
    const casa = unidade && casas.find((c) => c.id === unidade.casaId);
    /* A referência diz a que mês e a que unidade pertence o dinheiro. Num
       quarto é o nome do quarto, como sempre foi; numa casa inteira "Casa
       inteira" não distingue nada de nada, e quem a distingue é o nome da
       casa. */
    const nomeNaReferencia = unidade?.tipo === "casa" && casa ? casa.nome : (unidade?.nome ?? contrato.unidadeId);
    const rubricas: Rubricas = {
      rendaHabitacional: contrato.rendaHabitacional,
      provisaoDeConsumos: contrato.provisaoDeConsumos,
      taxaDeServicos: contrato.taxaDeServicos,
    };
    const primeiro = contrato.inicio.slice(0, 7);
    /* Até ao mês em que acaba de facto, como a regra do dia 8
       (`pagamentos/regra.ts`): depois da saída não há mensalidade. Os contratos
       do exemplo não têm cessação, e por isso é o prazo. */
    const acaba = fimEfectivo(contrato).slice(0, 7);
    const ultimo = acaba < corrente ? acaba : corrente;

    for (let mes = primeiro; mes <= ultimo; mes = mesSeguinte(mes)) {
      const desdeHoje = -mesesEntre(mes, corrente);
      let data: string | undefined;

      if (!habito.emDivida?.includes(desdeHoje)) {
        if (mes === primeiro) {
          data = contrato.inicio;
        } else if (desdeHoje === 0) {
          data = `${mes}-${dois(Math.min(habito.dia, regras.diaDeVencimento))}`;
        } else {
          const sorte = sorteador(
            Number(contrato.id.replace(/\D/g, "")) * 1_000_000 + Number(mes.replace("-", "")),
          );
          /* Tarde é entre o dia seguinte ao vencimento e duas semanas depois;
             a tempo é o dia do costume, com um dia de folga para cada lado. */
          const dia = sorte() < habito.tarde
            ? regras.diaDeVencimento + 1 + Math.floor(sorte() * 14)
            : Math.min(regras.diaDeVencimento, Math.max(1, habito.dia - 1 + Math.floor(sorte() * 3)));
          data = `${mes}-${dois(dia)}`;
        }
        if (data > hojeIso) data = undefined;
      }

      resultado.push({
        id: `${contrato.id}-${mes}`, contratoId: contrato.id, mes,
        ...rubricas,
        ...(data ? { data } : {}),
        estado: estadoDoPagamento({ mes, data }, hoje, regras),
        referencia: `${mes} · ${nomeNaReferencia}`,
      });
    }
  }

  return resultado;
}

/* Os contratos e os pagamentos contam-se do mesmo instante. Com um `new Date()`
   a cada um, um carregamento à meia-noite do último dia do mês punha os
   contratos num mês e as mensalidades no seguinte. */
const AGORA = new Date();
export const contratos: Contrato[] = montarContratos(AGORA);
export const pagamentos: Pagamento[] = gerarPagamentos(contratos, AGORA);

/* Os recibos de renda, e os dois modos de os passar.

   O normal é o do João: **um recibo por período**, aqui a cobrir seis meses de
   uma vez. O Portal deixa — o recibo tem data de início e data de fim — e é o
   que a maior parte dos senhorios faz, que passar doze dá doze vezes o
   trabalho. O Edson tem a alternativa, um por mês. A Marta não tem nenhum: os
   meses que pagou ainda não lhe foram passados, e os dois que deve não o serão
   enquanto não entrarem, que o recibo só se passa do que entrou. Os contratos
   do Lavradio e do Seixal também não têm, e o ecrã tem de viver sem eles.

   Os três casos estão aqui de propósito, e o do João é o primeiro porque é o
   perfil por onde se entra: o ecrã tem de saber dizer "um recibo cobre estes
   seis meses" sem que os cinco meses do meio pareçam estar em falta. */

/** Os períodos que têm PDF próprio em `public/documentos`, pelo nome do
 *  ficheiro: `recibo-renda-2025.pdf`, `recibo-renda-2026-07.pdf`.
 *
 *  Os recibos andam com o calendário — são sempre os dos últimos meses e dos
 *  últimos anos —, e os PDF de exemplo não: foram feitos uma vez, em setembro
 *  de 2026. Com o mês a mudar, o recibo mais recente do Edson passou a apontar
 *  para um ficheiro que não existe, e a ligação abria a app numa rota
 *  desconhecida em vez do PDF. Um recibo sem PDF próprio abre o de exemplo,
 *  que diz o que é. Acrescentar um PDF à pasta é acrescentá-lo aqui; o script
 *  de verificação confirma que cada recibo abre um ficheiro que existe. */
const RECIBOS_COM_PDF = new Set(["2024", "2025", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07"]);

/** O PDF de um recibo, pelo período: o próprio, quando o há, ou o de exemplo. */
function pdfDoRecibo(periodo: string): ReciboDeRenda["ficheiro"] {
  const nome = RECIBOS_COM_PDF.has(periodo) ? `recibo-renda-${periodo}.pdf` : "recibo-renda-exemplo.pdf";
  return { nome, url: `/documentos/${nome}` };
}

/** Um recibo por cada ano civil já fechado do contrato.
 *
 *  É o modo mais comum de os passar quando o arrendamento se arrasta: um
 *  documento por ano, em vez de doze. O primeiro ano do contrato quase nunca
 *  começa em janeiro, e por isso o período dele não é o ano inteiro — o
 *  `periodoDoRecibo` escreve os dois casos de maneira diferente, e é de
 *  propósito. */
function recibosAnuais(contratoId: string, renda: number, mesesAtras: number): ReciboDeRenda[] {
  const primeiro = doMes(-mesesAtras);
  const anoDeAgora = Number(doMes(0).slice(0, 4));
  const lista: ReciboDeRenda[] = [];
  for (let ano = Number(primeiro.slice(0, 4)); ano < anoDeAgora; ano++) {
    const inicio = ano === Number(primeiro.slice(0, 4)) ? primeiro : `${ano}-01`;
    const fim = `${ano}-12`;
    const meses = 12 - Number(inicio.slice(5, 7)) + 1;
    lista.push({
      id: `rec-${contratoId}-${ano}`,
      contratoId,
      numero: `${ano}/${900 + (ano % 100)}`,
      emitidoEm: `${ano + 1}-01-15`,
      inicio,
      fim,
      valor: renda * meses,
      ficheiro: pdfDoRecibo(String(ano)),
    });
  }
  return lista;
}

export const recibos: ReciboDeRenda[] = [
  {
    id: "rec-ct3-periodo",
    contratoId: "ct3",
    numero: `${doMes(-1).slice(0, 4)}/1440`,
    emitidoEm: aoMes(-1, 12),
    inicio: doMes(-6),
    fim: doMes(-1),
    /* Seis meses de Renda Habitacional num documento só. */
    valor: 385 * 6,
    ficheiro: {
      nome: "recibo-renda-periodo.pdf",
      url: "/documentos/recibo-renda-periodo.pdf",
    },
  },
  ...recibosAnuais("ct3", 385, 30),
  ...[6, 5, 4, 3, 2].map((atras) => ({
    id: `rec-ct2-${doMes(-atras)}`,
    contratoId: "ct2",
    numero: `${doMes(-atras).slice(0, 4)}/${1200 + atras}`,
    emitidoEm: aoMes(-atras, 6 + (atras % 4)),
    inicio: doMes(-atras),
    fim: doMes(-atras),
    valor: 325,
    ficheiro: pdfDoRecibo(doMes(-atras)),
  })),
];

/* Os espaços e equipamentos comuns das três casas por quartos. A Moita,
   arrendada inteira, não tem nenhum.

   Os cinco do Barreiro T4 servem também de exemplo do que a estrutura aguenta:
   um chuveiro de dez em dez minutos ao lado de uma sala de quatro horas, cada
   um com o seu horário e a sua regra. São os de sempre, com as mesmas regras de
   marcação, e ganharam a 11 de outubro de 2026 o que o regulamento escreve
   deles: o que são e o que têm, tirado do que estes dados já contam — o
   toldo do terraço das instruções, a televisão da sala onde está a IPTV, o
   cacifo da lavandaria. Todos se reservam, e nenhum tem limite: as marcações
   geradas das oito semanas (`dados/historico.ts`) não o respeitariam.

   O Lavradio e o Seixal ganharam os seus no mesmo dia, os de uma casa
   portuguesa desse tamanho. Os que se reservam têm os blocos do conjunto típico
   da casa configurável, que são os da tabela 5.2 do Regulamento: a cozinha de
   60, 90 ou 120 minutos, o duche de 20 de dez em dez, a máquina de lavar de 120
   uma vez por semana por quarto. Os outros nomeiam-se e não se marcam: a casa de
   banho de serviço, a sala do Lavradio e o estendal das duas.
   - O Lavradio T3 tem três quartos e a sala inteira, uma casa de banho com
     duche e outra de serviço, e a máquina de lavar na cozinha, como é costume
     num apartamento destes.
   - O Seixal T5 é uma moradia de dois pisos com seis quartos: a sala passou a
     quarto, e não há sala. Tem duas casas de banho com duche, uma lavandaria
     no anexo do quintal e o estendal no quintal.
   **O estendal não se reserva, nas duas**: o do 5.2 marca-se por 48 horas, e
   a folha de reserva só marca dentro de um dia — um bloco desses não teria
   hora nenhuma para escolher. Passa a reservável quando a folha o souber
   marcar.

   **Espaço ou equipamento** (`tipo`) é o que decide se o 1.4 e) do
   regulamento o nomeia entre as zonas comuns: uma casa de banho e um estendal
   são sítios da casa, e são espaços — mesmo quando o que se marca é só o
   duche, como no "Chuveiro · WC grande" do Barreiro e na casa de banho do
   Lavradio —; a máquina de lavar na cozinha do Lavradio é um equipamento, que
   o 5.1 nomeia por se reservar e o 1.4 e) não. O original conta as casas de
   banho e o estendal entre as zonas comuns (revisão de 11 de outubro de
   2026). */
export const zonas: Zona[] = [
  {
    id: "z1", casaId: "c1", nome: "Cozinha", icone: "cozinha", blocos: [60, 90, 120],
    tipo: "espaco", reservavel: true, tipoDeEspaco: "cozinha",
    tem: ["placa", "forno", "micro-ondas", "frigorífico", "congelador", "uma prateleira por quarto no frigorífico",
      "um armário por quarto"],
  },
  {
    id: "z2", casaId: "c1", nome: "Sala comum", icone: "sofa", blocos: [120, 240],
    tipo: "espaco", reservavel: true, tipoDeEspaco: "sala",
    tem: ["sofá", "televisão", "mesa de refeições"], capacidade: 8,
  },
  {
    id: "z3", casaId: "c1", nome: "Lavandaria", icone: "droplet", blocos: [90],
    abre: "08:00", fecha: "22:00",
    nota: "A máquina não trabalha depois das dez da noite, por causa do barulho.",
    tipo: "espaco", reservavel: true, tipoDeEspaco: "lavandaria",
    tem: ["máquina de lavar roupa", "ferro e tábua", "cacifo com os produtos de limpeza"],
  },
  {
    id: "z4", casaId: "c1", nome: "Terraço", icone: "sun", blocos: [120, 240],
    tipo: "espaco", reservavel: true, tipoDeEspaco: "terracoOuVaranda",
    tem: ["mesa", "cadeiras", "toldo"], capacidade: 6,
  },
  {
    id: "z5", casaId: "c1", nome: "Chuveiro · WC grande", icone: "bath",
    blocos: [10, 20, 30], passo: 10, abre: "06:30", fecha: "23:30",
    tipo: "espaco", reservavel: true, tipoDeEspaco: "casaDeBanho",
    descricao: "O duche da casa de banho grande. Marca-se o duche; o resto usa-se sem marcação.",
    tem: ["duche", "lavatório", "sanita"],
  },

  /* Lavradio T3. */
  {
    id: "z6", casaId: "c2", nome: "Cozinha", icone: "cozinha", blocos: [60, 90, 120],
    tipo: "espaco", reservavel: true, tipoDeEspaco: "cozinha",
    tem: ["placa", "forno", "micro-ondas", "frigorífico", "congelador", "uma prateleira por quarto no frigorífico",
      "um armário por quarto"],
  },
  {
    id: "z7", casaId: "c2", nome: "Casa de banho", icone: "bath", blocos: [20], passo: 10,
    tipo: "espaco", reservavel: true, tipoDeEspaco: "casaDeBanho",
    localizacao: "ao fundo do corredor",
    tem: ["duche", "lavatório", "sanita", "bidé"],
    nota: "A reserva é do duche. A sanita e o lavatório usam-se sem marcação, e há a casa de banho de serviço.",
  },
  {
    id: "z8", casaId: "c2", nome: "Casa de banho de serviço", icone: "bath", blocos: [],
    tipo: "espaco", reservavel: false, tipoDeEspaco: "casaDeBanho",
    localizacao: "junto à entrada",
    tem: ["lavatório", "sanita"],
  },
  {
    id: "z9", casaId: "c2", nome: "Sala", icone: "sofa", blocos: [],
    tipo: "espaco", reservavel: false, tipoDeEspaco: "sala",
    tem: ["sofá", "televisão", "mesa de refeições"], capacidade: 6,
  },
  {
    id: "z10", casaId: "c2", nome: "Máquina de lavar roupa", icone: "droplet", blocos: [120],
    abre: "08:00", fecha: "22:00", limite: { vezes: 1, por: "semana" },
    nota: "Uma lavagem por semana por quarto. Não se põe a trabalhar depois das dez da noite.",
    tipo: "equipamento", reservavel: true, tipoDeEspaco: "lavandaria",
    localizacao: "na cozinha",
    tem: ["máquina de lavar roupa"],
  },
  {
    id: "z11", casaId: "c2", nome: "Estendal", icone: "sun", blocos: [],
    tipo: "espaco", reservavel: false, tipoDeEspaco: "estendal",
    localizacao: "na marquise da cozinha",
    tem: [],
  },

  /* Seixal T5. */
  {
    id: "z12", casaId: "c3", nome: "Cozinha", icone: "cozinha", blocos: [60, 90, 120],
    tipo: "espaco", reservavel: true, tipoDeEspaco: "cozinha",
    localizacao: "piso 0",
    tem: ["placa", "forno", "micro-ondas", "frigorífico", "congelador", "máquina de lavar loiça",
      "uma prateleira por quarto no frigorífico", "um armário por quarto", "mesa de refeições para seis"],
  },
  {
    id: "z13", casaId: "c3", nome: "Casa de banho do piso 0", icone: "bath", blocos: [20], passo: 10,
    tipo: "espaco", reservavel: true, tipoDeEspaco: "casaDeBanho",
    localizacao: "piso 0, junto à cozinha",
    tem: ["duche", "lavatório", "sanita"],
  },
  {
    id: "z14", casaId: "c3", nome: "Casa de banho do piso 1", icone: "bath", blocos: [20], passo: 10,
    tipo: "espaco", reservavel: true, tipoDeEspaco: "casaDeBanho",
    localizacao: "piso 1, ao fundo do corredor",
    tem: ["duche", "banheira", "lavatório", "sanita", "bidé", "aquecimento"],
  },
  {
    id: "z15", casaId: "c3", nome: "Lavandaria", icone: "droplet", blocos: [120],
    abre: "08:00", fecha: "22:00", limite: { vezes: 1, por: "semana" },
    nota: "Uma lavagem por semana por quarto. Não se põe a trabalhar depois das dez da noite.",
    tipo: "espaco", reservavel: true, tipoDeEspaco: "lavandaria",
    localizacao: "no anexo do quintal",
    tem: ["máquina de lavar roupa", "máquina de secar", "ferro e tábua"],
  },
  {
    id: "z16", casaId: "c3", nome: "Estendal", icone: "sun", blocos: [],
    tipo: "espaco", reservavel: false, tipoDeEspaco: "estendal",
    localizacao: "no quintal",
    tem: [],
  },
];

/* --- O que o regulamento de uma casa lê --------------------------------------- */

/** A casa como o regulamento a escreve: o nome e a morada, para a ficha da casa
 *  e para dizer de que casa é; o regime, que escolhe o modelo (o de quarto ou o
 *  da casa inteira); e a chave, para a ligação.
 *
 *  **Nada mais, e é de propósito.** A página do regulamento abre sem conta, a
 *  quem tiver a ligação, e a conta da renda, os proprietários e os dados legais
 *  não são de quem só o vem ler. */
export type CasaDoRegulamento = Pick<
  Casa, "id" | "nome" | "morada" | "localidade" | "concelho" | "tipologia" | "regime" | "chaveDoRegulamento"
>;

/** Tudo o que o regulamento de uma casa precisa, e de onde vem:
 *    `casa`             o que se diz da casa (`CasaDoRegulamento`);
 *    `espacos`          os espaços e equipamentos comuns dela, reserváveis ou
 *                       não, pela ordem em que a casa os tem: os que o 1.4 e)
 *                       nomeia, os reserváveis do 5.1 e da tabela 5.2, e a
 *                       ficha da casa. Vazio numa casa inteira;
 *    `regras`           as regras da casa, já com as do Regulamento no que ela
 *                       não disser (`regrasDe`). `null` numa casa inteira;
 *    `organizacao`      a marca do cabeçalho, o recheio-tipo (11.2) e o
 *                       tarifário (11.4);
 *    `entidadeGestora`  os canais do 14.1, o email e o telefone, e o resto do
 *                       que os contratos dizem da gestora;
 *    `diaDeVencimento`  o dia do 2.1, que é o da organização e do próprio mês.
 *
 *  Monta-se igual pelos dois caminhos: pela vista da gestão
 *  (`regulamentoDaCasa`), cortada pelas casas que o utilizador gere, e sem
 *  sessão pela chave (`regulamentoPelaChave`), para a página pública. */
export type FonteDoRegulamento = {
  casa: CasaDoRegulamento;
  espacos: Zona[];
  regras: RegrasDaCasa | null;
  organizacao: DadosDaOrganizacao;
  entidadeGestora: EntidadeGestora;
  diaDeVencimento: number;
};

/** O que o regulamento de uma casa lê, a partir das listas que se lhe dão. As
 *  zonas podem vir todas: ficam as desta casa. Uma casa inteira fica sem
 *  espaços nem regras, mesmo que as listas por engano lhos dessem. */
export function fonteDoRegulamento(
  casa: Casa,
  todasAsZonas: readonly Zona[],
  organizacao: DadosDaOrganizacao,
  entidadeGestora: EntidadeGestora,
  diaDeVencimento: number,
): FonteDoRegulamento {
  const { id, nome, morada, localidade, concelho, tipologia, regime, chaveDoRegulamento } = casa;
  return {
    casa: { id, nome, morada, localidade, concelho, tipologia, regime, chaveDoRegulamento },
    espacos: regime === "quartos" ? todasAsZonas.filter((z) => z.casaId === casa.id) : [],
    regras: regrasDe(casa),
    organizacao: organizacaoDe(organizacao),
    entidadeGestora: entidadeDe(entidadeGestora),
    diaDeVencimento,
  };
}

/** O regulamento da casa de uma chave, para a página pública
 *  (`/regulamento/:chave`): `null` quando a chave não é de casa nenhuma, e a
 *  página diz só que a ligação não é válida.
 *
 *  Lê as casas e as zonas que se lhe dão — por omissão as do seed — e os dados
 *  da organização, e nada mais: nem a contratação, nem as alterações de uma
 *  visita, e quem a abre não tem sessão. A página pública dá-lhe a casa e os
 *  espaços que a função pública da base devolve pela chave (`casaDaChave`, em
 *  `contratacao/vistaDoRegulamento.ts`), e por isso abre igual em qualquer
 *  aparelho. */
export function regulamentoPelaChave(
  chave: string,
  fonte: { casas: readonly Casa[]; zonas: readonly Zona[] } = { casas, zonas },
): FonteDoRegulamento | null {
  const casa = casaDaChaveDoRegulamento(chave, fonte.casas);
  return casa
    ? fonteDoRegulamento(casa, fonte.zonas, gestao, gestao, dadosDePagamento.diaDeVencimento)
    : null;
}

/* As reservas contam-se a partir do dia em que se abre a app, e não de uma data
   fixa. Estavam presas a 22 de setembro de 2026 e a demonstração envelhecia: no
   dia seguinte já nada era "hoje" e o Início abria a dizer que ninguém tinha
   reservado nada. O mesmo aconteceu depois aos avisos, que saíram da janela de
   sete dias do sino sem ninguém lhes tocar, e às facturas, que se contam a
   partir de hoje desde 21 de outubro de 2026.

   Sem `toISOString()`: a app lê estas cadeias como hora local, e passar pelo
   UTC trocava a hora a quem não estivesse em Lisboa. */
function aoDia(diasDaqui: number, hora: string) {
  return `${diaDaqui(diasDaqui)}T${hora}`;
}

/** Só o dia, "AAAA-MM-DD", para o que não tem hora — um aviso é de um dia. */
function diaDaqui(diasDaqui: number) {
  const d = new Date();
  d.setDate(d.getDate() + diasDaqui);
  return diaEmIso(d);
}

/** A meia hora em curso, para haver sempre uma reserva a decorrer — que é o
 *  único estado que não se consegue mostrar com horas fixas. */
function meiaHoraEmCurso() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${d.getMinutes() < 30 ? "00" : "30"}`;
}

export const reservas: Reserva[] = [
  /* Ontem e anteontem, para a lista ter passado. */
  { id: "r1", zonaId: "z5", inquilinoId: "i2", inicio: aoDia(-2, "07:30"), minutos: 20 },
  { id: "r2", zonaId: "z1", inquilinoId: "i3", inicio: aoDia(-1, "19:30"), minutos: 90 },

  /* Hoje: a manhã já passou, a sala está ocupada agora, e a cozinha é minha
     ao jantar. */
  { id: "r3", zonaId: "z3", inquilinoId: "i1", inicio: aoDia(0, "08:00"), minutos: 90 },
  { id: "r4", zonaId: "z5", inquilinoId: "i4", inicio: aoDia(0, "08:20"), minutos: 20 },
  { id: "r5", zonaId: "z2", inquilinoId: "i1", inicio: aoDia(0, meiaHoraEmCurso()), minutos: 120 },
  { id: "r6", zonaId: "z4", inquilinoId: "i2", inicio: aoDia(0, "17:00"), minutos: 120 },
  { id: "r7", zonaId: "z1", inquilinoId: "i3", inicio: aoDia(0, "19:00"), minutos: 90 },
  { id: "r8", zonaId: "z1", inquilinoId: "i4", inicio: aoDia(0, "20:30"), minutos: 60 },

  /* E os dias a seguir, que é o que a página das reservas mostra por baixo. */
  { id: "r9", zonaId: "z4", inquilinoId: "i4", inicio: aoDia(1, "18:00"), minutos: 120 },
  { id: "r10", zonaId: "z3", inquilinoId: "i3", inicio: aoDia(2, "10:00"), minutos: 90 },
  { id: "r11", zonaId: "z2", inquilinoId: "i1", inicio: aoDia(4, "15:00"), minutos: 240 },
  { id: "r12", zonaId: "z1", inquilinoId: "i2", inicio: aoDia(6, "13:00"), minutos: 60 },

  /* O Lavradio e o Seixal, que passaram a ter espaços comuns a 11 de outubro
     de 2026: umas poucas de cada casa, de ontem para a frente, para quem lá mora
     não abrir as Reservas numa página vazia. Cada uma na grelha da zona — a
     hora de abertura mais um número de passos —, como a folha de reserva as
     marca, e a máquina de lavar uma vez por semana por quarto. Não têm
     histórico das oito semanas: os perfis de `dados/historico.ts` são os das
     zonas do Barreiro. */
  { id: "r13", zonaId: "z7", inquilinoId: "i8", inicio: aoDia(-1, "07:40"), minutos: 20 },
  { id: "r14", zonaId: "z6", inquilinoId: "i6", inicio: aoDia(0, "19:30"), minutos: 90 },
  { id: "r15", zonaId: "z7", inquilinoId: "i6", inicio: aoDia(1, "07:20"), minutos: 20 },
  { id: "r16", zonaId: "z10", inquilinoId: "i7", inicio: aoDia(1, "10:00"), minutos: 120 },
  { id: "r17", zonaId: "z6", inquilinoId: "i8", inicio: aoDia(3, "20:00"), minutos: 60 },
  { id: "r18", zonaId: "z13", inquilinoId: "i11", inicio: aoDia(-1, "08:00"), minutos: 20 },
  { id: "r19", zonaId: "z12", inquilinoId: "i10", inicio: aoDia(0, "13:00"), minutos: 60 },
  { id: "r20", zonaId: "z14", inquilinoId: "i12", inicio: aoDia(0, "21:30"), minutos: 20 },
  { id: "r21", zonaId: "z15", inquilinoId: "i13", inicio: aoDia(2, "09:00"), minutos: 120 },
  { id: "r22", zonaId: "z12", inquilinoId: "i14", inicio: aoDia(2, "19:30"), minutos: 90 },
  { id: "r23", zonaId: "z15", inquilinoId: "i10", inicio: aoDia(5, "18:00"), minutos: 120 },
];

/* A conversa da casa. As horas contam-se a partir de hoje, como as reservas e
   as ocorrências: uma demonstração que abre com a última mensagem de há três
   meses não parece uma conversa, parece um arquivo.
   Os anexos apontam para ficheiros que a app já serve — não se inventam URLs
   que dão 404 num ecrã de demonstração. */
export const mensagens: Mensagem[] = [
  {
    id: "m1", casaId: "c1", autorId: "i1",
    texto: "Bom dia. Alguém sabe se o senhorio já falou com o técnico da máquina?",
    enviada: aoDia(-2, "09:12"),
  },
  {
    id: "m2", casaId: "c1", autorId: AUTOR_GESTAO,
    texto: "Bom dia, Marta. Falei ontem. Passa na quinta de manhã, entre as 9h e as 12h.",
    enviada: aoDia(-2, "09:31"),
  },
  {
    id: "m3", casaId: "c1", autorId: "i3",
    texto: "Perfeito. Eu estou em casa nessa manhã, abro-lhe a porta.",
    enviada: aoDia(-2, "09:44"),
  },
  {
    id: "m4", casaId: "c1", autorId: "i2",
    texto: "Deixei isto à porta da lavandaria. É de alguém?",
    anexos: [{
      tipo: "imagem", nome: "caixa-na-lavandaria.webp",
      url: "/marca/perguntas/habito.webp",
    }],
    enviada: aoDia(-1, "18:05"),
  },
  {
    id: "m5", casaId: "c1", autorId: "i4",
    texto: "É minha, desculpem. Tiro hoje à noite.",
    enviada: aoDia(-1, "18:22"),
  },
  {
    id: "m6", casaId: "c1", autorId: AUTOR_GESTAO,
    texto: "Aproveito para deixar aqui a lista de artigos actualizada. É a que vale "
      + "na vistoria de saída.",
    anexos: [{
      tipo: "documento", nome: "Preços dos artigos.pdf",
      url: "/documentos/precos-dos-artigos.pdf", bytes: 184_320,
    }],
    enviada: aoDia(-1, "19:40"),
  },
  {
    /* Uma mensagem de voz, para o leitor de áudio ter o que mostrar sem ser
       preciso gravar. O ficheiro é um WAV curto gerado para isto: ruído com
       envolvente de fala, sílabas e pausas, para a onda ter picos verdadeiros.
       Sai com o resto dos dados de exemplo quando o Supabase entrar. */
    id: "m7", casaId: "c1", autorId: "i1",
    texto: "Não consegui filmar, mas gravámos o barulho da máquina à noite.",
    anexos: [{
      tipo: "audio", nome: "Mensagem de voz",
      url: "/voz/mensagem-de-voz.wav", bytes: 192_044, segundos: 6,
    }],
    enviada: aoDia(-1, "21:05"),
  },
  {
    /* Esteve com o id da anterior, e duas mensagens com o mesmo id são duas
       linhas com a mesma `key` no Grupo: o React deixa de saber qual é qual e
       pode desenhar uma por cima da outra. */
    id: "m8", casaId: "c1", autorId: "i1",
    texto: "O esquentador voltou a apagar-se com o vento. Gravei isto para se perceber o barulho.",
    anexos: [{
      tipo: "video", nome: "esquentador.mp4",
      url: "/instrucoes/esquentador.mp4", segundos: 2,
    }],
    enviada: aoDia(0, "08:15"),
  },
  {
    id: "m9", casaId: "c1", autorId: AUTOR_GESTAO,
    texto: "Obrigado. Já está na lista do técnico para quinta, junto com a máquina.",
    enviada: aoDia(0, "08:31"),
  },
  /* No grupo da Moita, que é a conversa dos titulares com a gestão: uma
     pergunta da Rita de ontem, por responder, para a caixa de entrada mostrar o
     grupo de uma casa arrendada inteira (caderno da caixa de entrada, secção
     5). Dentro do contrato dela e do Nuno. */
  {
    id: "m10", casaId: "c4", autorId: "i16",
    texto: "Bom dia. O técnico da caldeira pode vir na segunda à tarde? Estamos os dois em casa a partir das 17h.",
    enviada: aoDia(-1, "09:05"),
  },
];

/* As conversas directas, para a lista de contactos ter o que mostrar. São
   todas do i3, que é quem entra na demonstração: uma com a gestão, do próprio
   contrato, já respondida, e outra com a Marta, do dia-a-dia da casa. E, desde
   a caixa de entrada (27 de outubro de 2026), uma pergunta do João à gestão de há
   dois dias, sem resposta, para a caixa, o sino e a linha do Painel se verem. A
   d2 diz o que os modelos de quarto dizem: o contrato não renova sozinho (2.3) e
   acaba no fim do prazo (2.4); até essa data dizia o contrário. */
export const diretas: Mensagem[] = [
  {
    id: "d1", casaId: "c1", autorId: "i3", para: AUTOR_GESTAO,
    /* Sem nomear meses: o contrato do João conta-se a partir de hoje, e um
       "em Março" escrito à mão deixava de bater com ele ao fim de um mês. */
    texto: "Boa tarde. O meu contrato está a chegar à renovação — tenho de dizer alguma "
      + "coisa antes, ou renova sozinho?",
    enviada: aoDia(-3, "16:20"),
  },
  {
    id: "d2", casaId: "c1", autorId: AUTOR_GESTAO, para: "i3",
    texto: "Boa tarde, João. Não renova sozinho: o contrato acaba no fim do prazo, e para ficar faz-se um "
      + "acordo de renovação por escrito antes disso. Aviso-o com tempo para tratarmos disso.",
    enviada: aoDia(-3, "17:05"),
  },
  {
    id: "d3", casaId: "c1", autorId: "i1", para: "i3",
    texto: "João, trocas comigo o chuveiro de amanhã? Tenho consulta às 8h30.",
    enviada: aoDia(-1, "21:14"),
  },
  {
    id: "d4", casaId: "c1", autorId: "i3", para: "i1",
    texto: "Claro. Fico com o teu das 8h10 e tu ficas com o meu.",
    enviada: aoDia(-1, "21:22"),
  },
  {
    id: "d5", casaId: "c1", autorId: "i3", para: AUTOR_GESTAO,
    texto: "Boa tarde. Vou receber uma encomenda grande na sexta de manhã. Pode ficar na entrada até eu "
      + "chegar, ao fim da tarde?",
    enviada: aoDia(-2, "18:40"),
  },
];

/* No Barreiro, um aviso dentro da janela de sete dias do sino e outro fora dela,
   para o sino ter o que mostrar e a página ter mais do que o sino mostra, e um
   que já saiu do Início (o "mostrar até" passou), para a ficha da casa ter a
   lista dos antigos. Nas outras casas, um em cada, para a gestão os ver casa a
   casa e quem lá mora os ler no "Ver a app como": no Lavradio, dentro da janela
   do sino e com "mostrar até"; no Seixal, fora dela; na Moita, a casa inteira,
   com "mostrar até". Os ids têm o formato dos que a app cria (av- e dez
   símbolos), para a gestão os poder mudar na demonstração como muda os seus. */
export const avisos: Aviso[] = [
  {
    id: "av-quinta7rev", casaId: "c1", data: diaDaqui(-2), autor: "Bruno Ambrósio",
    titulo: "Revisão da caldeira na quinta-feira",
    texto: "O técnico passa entre as 9h e as 12h. A água quente fica indisponível cerca de uma hora.",
  },
  {
    id: "av-terca7embs", casaId: "c1", data: diaDaqui(-12), autor: "Bruno Ambrósio",
    titulo: "Recolha de embalagens passou para terça",
    texto: "O contentor amarelo sai à segunda à noite. Ficam as tampas para baixo, por causa do vento.",
  },
  {
    id: "av-andaimesvz", casaId: "c1", data: diaDaqui(-40), ate: diaDaqui(-26), autor: "Bruno Ambrósio",
    titulo: "Andaimes no prédio ao lado",
    texto: "As obras do prédio ao lado montam andaimes durante duas semanas. As janelas das traseiras ficam "
      + "fechadas de manhã, por causa do pó.",
  },
  {
    id: "av-aguaterca2", casaId: "c2", data: diaDaqui(-1), ate: diaDaqui(7), autor: "Bruno Ambrósio",
    titulo: "Corte de água na rua",
    texto: "A câmara corta a água da rua na próxima terça-feira, entre as 9h e as 13h, para trocar uma conduta.\n"
      + "Guardem uns garrafões na véspera.",
  },
  {
    id: "av-escadaseix", casaId: "c3", data: diaDaqui(-20), autor: "Bruno Ambrósio",
    titulo: "Limpeza das escadas do prédio às quintas",
    texto: "A empresa do condomínio passa às quintas de manhã. Nesse dia, os sapatos e as bicicletas ficam "
      + "dentro de casa, e não no patamar.",
  },
  {
    id: "av-gasinspec2", casaId: "c4", data: diaDaqui(-4), ate: diaDaqui(10), autor: "Bruno Ambrósio",
    titulo: "Inspecção do gás no prédio",
    texto: "O técnico da distribuidora precisa de entrar na cozinha para ver o esquentador. Combinem connosco a "
      + "hora até sexta, por mensagem.",
  },
];

/* As ocorrências contam-se a partir de hoje pela mesma razão das reservas: uma
   caixa de entrada com tudo de há três meses não mostra o ecrã que se quer ver.
   As do Barreiro são quase todas do i3, que é quem entra na demonstração — e há
   uma de outra pessoa, para se provar que o lado do residente não a deixa
   passar. As do Lavradio e do Seixal são as que a gestão precisa de ver
   noutras casas: uma urgente por abrir e uma em curso. Foram escritas antes de
   essas casas terem espaços comuns registados, e o sítio é o quarto ou a casa.
   A da Moita é da Rita, e o sítio só pode ser a casa: numa casa inteira não há
   "o meu quarto" nem espaços comuns. */
export const ocorrencias: Ocorrencia[] = [
  {
    id: "oc1", casaId: "c1", autorId: "i3", tipo: "problema", onde: "z3",
    assunto: "A máquina de lavar deixa água no tambor",
    descricao: "No fim do programa fica um dedo de água. Tirei o filtro e estava limpo, "
      + "por isso deve ser a bomba. Dá para usar, mas a roupa sai húmida.",
    criada: aoDia(-3, "21:10"), estado: "emCurso", urgencia: "incomoda",
    resposta: {
      autor: "Bruno Ambrósio",
      texto: "Falei com o técnico e passa na quinta de manhã. Até lá, ponham a centrifugação no máximo.",
      data: aoDia(-2, "09:20"),
    },
  },
  {
    id: "oc2", casaId: "c1", autorId: "i3", tipo: "problema", onde: "quarto",
    assunto: "O estore encrava a meio",
    descricao: "Sobe até meio e prende. Forçando vai, mas faz barulho de correia a saltar.",
    criada: aoDia(-1, "08:35"), estado: "recebida", urgencia: "podeEsperar",
  },
  {
    id: "oc3", casaId: "c1", autorId: "i3", tipo: "sugestao", onde: "gestao",
    assunto: "Os recibos todos no mesmo sítio",
    anonima: true,
    descricao: "Recebo o recibo por email e depois nunca sei onde está. Se ficassem em "
      + "Documentos, mês a mês, resolvia-se sozinho.",
    criada: aoDia(-6, "19:02"), estado: "recebida",
  },
  {
    id: "oc4", casaId: "c1", autorId: "i3", tipo: "sugestao", onde: "casa",
    assunto: "Um cesto para o vidro na despensa",
    descricao: "O vidro acaba sempre ao pé do caixote e depois vai tudo junto.",
    criada: aoDia(-12, "13:40"), estado: "concluida",
    resposta: {
      autor: "Bruno Ambrósio",
      texto: "Comprado e já está na despensa, ao lado da porta.",
      data: aoDia(-9, "17:15"),
    },
  },
  {
    id: "oc5", casaId: "c1", autorId: "i3", tipo: "problema", onde: "z1",
    assunto: "O bico da frente não acende",
    descricao: "Faz faísca mas não pega. Os outros três trabalham.",
    criada: aoDia(-20, "20:05"), estado: "semSeguimento",
    urgencia: "incomoda",
    /* Sem seguimento é fechar sem mexer em nada, e a resposta tem de o dizer.
       Dizia que se tinha reparado, e uma reparação é uma ocorrência resolvida. */
    resposta: {
      autor: "Bruno Ambrósio",
      texto: "Experimentei na visita desta semana e acenderam os quatro à primeira. Fica "
        + "assim por agora; se voltar a falhar, abra outra e chamo o técnico do gás.",
      data: aoDia(-16, "11:00"),
    },
  },
  {
    id: "oc6", casaId: "c1", autorId: "i1", tipo: "problema", onde: "z2",
    assunto: "A luz da sala pisca",
    descricao: "À noite pisca de vez em quando, como se tivesse mau contacto.",
    criada: aoDia(-4, "22:30"), estado: "recebida", urgencia: "podeEsperar",
  },
  {
    /* O esquentador do Lavradio, como no canvas: urgente e ainda por abrir. */
    id: "oc7", casaId: "c2", autorId: "i8", tipo: "problema", onde: "casa",
    assunto: "O esquentador não acende",
    descricao: "Desde ontem à noite que não há água quente. Carrega-se no botão, ouve-se o "
      + "clique, mas a chama não pega. Já experimentei com o gás aberto até ao fim.",
    criada: aoDia(-1, "07:40"), estado: "recebida", urgencia: "urgente",
  },
  {
    id: "oc8", casaId: "c3", autorId: "i10", tipo: "problema", onde: "quarto",
    assunto: "A janela do quarto não fecha",
    descricao: "O puxador roda mas a janela fica encostada, sem trancar. Com vento abre "
      + "sozinha durante a noite.",
    criada: aoDia(-5, "21:15"), estado: "emCurso", urgencia: "incomoda",
    resposta: {
      autor: "Bruno Ambrósio",
      texto: "O serralheiro já tem a peça e passa na segunda de manhã. Até lá, a fita "
        + "por dentro do caixilho segura-a.",
      data: aoDia(-4, "10:05"),
    },
  },
  {
    id: "oc9", casaId: "c2", autorId: "i6", tipo: "problema", onde: "quarto",
    assunto: "A torneira do lavatório pinga",
    descricao: "Fechada até ao fim continua a pingar, uma gota de dois em dois segundos.",
    criada: aoDia(-8, "18:50"), estado: "recebida", urgencia: "podeEsperar",
  },
  {
    id: "oc10", casaId: "c4", autorId: "i16", tipo: "problema", onde: "casa",
    assunto: "Infiltração no tecto da casa de banho",
    descricao: "Apareceu uma mancha escura por cima do chuveiro, que cresce depois dos banhos. "
      + "Ao canto já pinga um pouco. Parece vir do andar de cima.",
    criada: aoDia(-2, "19:20"), estado: "recebida", urgencia: "incomoda",
  },
];

/* As facturas do Barreiro T4: oito fechos de água, luz e gás, a contar de hoje,
   como os contratos. Estavam presas a janeiro e agosto de 2026, e a demonstração
   envelhecia: meses depois, o acerto mais recente já não era de ninguém que lá
   morasse. O fecho mais recente é o de há dois meses, carregado no dia 12 do mês
   corrente, e cada fecho para trás um mês antes; quem gere carrega-as depois de as
   receber, e é essa desfasagem que faz o acerto de um mês só aparecer quando o
   mês já acabou. O caso de não haver nada a pagar quem o dá é a Nádia, que entrou
   este mês e não estava cá em nenhum destes períodos.

   Os valores são os de cada mês do ano, e não da posição do fecho: no inverno a
   energia quase duplica face ao verão e a água desce, que é o que uma casa faz
   quando ninguém rega nada e se toma banho mais depressa. Assim o gráfico do ano
   tem sempre a forma de uma casa, corra o script em que mês correr.

   A água vem de leitura em leitura, do dia 6 de um mês ao dia 5 do seguinte (a do
   fecho mais antigo começa a 1): duas facturas do mesmo consumo nunca cobrem o
   mesmo dia, que a base recusa (até 21 de outubro de 2026 começavam todas a 1, e os
   cinco dias de cada mês contavam duas vezes).

   O gás aparece das duas maneiras, que é como aparece na realidade. No quinto e no
   sexto fechos para trás vinha à parte, num documento só dele, de um tarifário que
   a casa teve nesses meses; nos outros, a luz e o gás vêm na mesma factura. O total
   do mês não muda com isso — dois documentos ou um, o que a casa gastou é o mesmo
   —, e é exactamente esse o ponto: o apuramento soma o que está facturado no
   período e não conta documentos.

   Os ficheiros são da app (`public/faturas/`), e escreve-os o
   `scripts/demonstracao.mjs`, com os meses do dia em que corre. */
/** O dia 12 de um mês, a contar de hoje, e nunca depois de hoje: a base não
 *  aceita uma factura carregada no futuro, e o script da demonstração corre em
 *  qualquer dia do mês. */
const carregadaNoDia12 = (mesesDaqui: number) => {
  const dia = aoMes(mesesDaqui, 12);
  const hoje = diaEmIso(new Date());
  return dia > hoje ? hoje : dia;
};

/** O que a casa gasta em cada mês do ano (de janeiro a dezembro), em euros. */
const CONSUMOS_DO_ANO: { agua: number; eletricidade: number; gas: number }[] = [
  { agua: 36.10, eletricidade: 121.30, gas: 47.10 },
  { agua: 34.80, eletricidade: 111.00, gas: 43.20 },
  { agua: 39.55, eletricidade: 55.10, gas: 19.20 },
  { agua: 43.68, eletricidade: 68.20, gas: 28.21 },
  { agua: 46.90, eletricidade: 84.40, gas: 23.82 },
  { agua: 44.15, eletricidade: 109.50, gas: 21.57 },
  { agua: 51.20, eletricidade: 117.60, gas: 21.34 },
  { agua: 47.83, eletricidade: 104.90, gas: 19.66 },
  { agua: 45.20, eletricidade: 92.10, gas: 22.30 },
  { agua: 41.30, eletricidade: 96.80, gas: 27.90 },
  { agua: 38.90, eletricidade: 108.40, gas: 36.20 },
  { agua: 37.40, eletricidade: 119.70, gas: 42.80 },
];

/** Quantos fechos para trás, e em quais o gás veio à parte. */
const FECHOS_DO_EXEMPLO = 8;
const GAS_A_PARTE = new Set([4, 5]);

const somaEmEuros = (...valores: number[]) => valores.reduce((s, v) => s + Math.round(v * 100), 0) / 100;

export const faturas: Fatura[] = Array.from({ length: FECHOS_DO_EXEMPLO }, (_, k) => {
  const mes = doMes(-2 - k);
  const doAno = CONSUMOS_DO_ANO[Number(mes.slice(5, 7)) - 1];
  const carregadaEm = carregadaNoDia12(-k);
  const agua: Fatura = {
    id: `f-agua-${mes}`, casaId: "c1", mes, abrange: ["agua"],
    inicio: `${mes}-${k === FECHOS_DO_EXEMPLO - 1 ? "01" : "06"}`, fim: aoMes(-1 - k, 5),
    fornecedor: "Serviços Municipalizados", valor: doAno.agua, carregadaEm,
    ficheiro: { nome: `fatura-agua-${mes}.pdf`, url: `/faturas/fatura-agua-${mes}.pdf` },
  };
  const doMesInteiro = { casaId: "c1", mes, inicio: `${mes}-01`, fim: aoMes(-2 - k, "fim"), fornecedor: "Comercializador de Energia", carregadaEm };
  const energia: Fatura[] = GAS_A_PARTE.has(k)
    ? [
      {
        ...doMesInteiro, id: `f-eletricidade-${mes}`, abrange: ["eletricidade"], valor: doAno.eletricidade,
        ficheiro: { nome: `fatura-eletricidade-${mes}.pdf`, url: `/faturas/fatura-eletricidade-${mes}.pdf` },
      },
      {
        ...doMesInteiro, id: `f-gas-${mes}`, abrange: ["gas"], valor: doAno.gas,
        ficheiro: { nome: `fatura-gas-${mes}.pdf`, url: `/faturas/fatura-gas-${mes}.pdf` },
      },
    ]
    : [{
      ...doMesInteiro, id: `f-energia-${mes}`, abrange: ["eletricidade", "gas"], valor: somaEmEuros(doAno.eletricidade, doAno.gas),
      ficheiro: { nome: `fatura-energia-${mes}.pdf`, url: `/faturas/fatura-energia-${mes}.pdf` },
    }];
  return [agua, ...energia];
}).flat();

/* Os documentos do Barreiro T4 e do contrato do João.

   Só os que existem mesmo. O contrato prevê mais — o auto de vistoria da
   entrega, o acordo de renovação, a comunicação de actualização de renda — e
   esses nascem quando acontecerem; a página tem de saber não os mostrar.

   O contrato assina-se no dia do início dele, e tem essa data e não uma à
   parte: estava com uma data fixa a meio do contrato, que é dizer que se
   assinou depois de se ter entrado.

   O Regulamento Interno não está aqui. Até 11 de outubro de 2026 era um PDF de
   exemplo pendurado no contrato do João, como Anexo I; desde então cada casa
   tem o seu, gerado dos dados dela, dentro do PDF de cada contrato e numa
   ligação própria (`Casa.chaveDoRegulamento`), que os Documentos dos dois lados
   mostram sempre à cabeça dos da casa. */
const assinadoEm = (contratoId: string) => contratos.find((c) => c.id === contratoId)?.inicio;

export const documentos: Documento[] = [
  {
    id: "doc-contrato-ct3", familia: "contrato", contratoId: "ct3",
    nome: "Contrato de arrendamento",
    clausula: "17",
    descricao:
      "O exemplar original único, assinado electronicamente pelas duas partes. É também a "
      + "quitação do primeiro pagamento e da caução, nos termos do ponto 3.4.",
    emitidoEm: assinadoEm("ct3"),
    ficheiro: { nome: "contrato-arrendamento.pdf", url: "/documentos/contrato-arrendamento.pdf" },
  },
  {
    id: "doc-precos-c1", familia: "casa", casaId: "c1",
    nome: "Preço dos artigos, equipamentos e móveis",
    clausula: "12.1",
    descricao:
      "O ponto 11 do Regulamento, também parte integrante do contrato. É por esta lista que "
      + "se avalia o que falte ou se estrague, na vistoria de saída.",
    ficheiro: { nome: "precos-dos-artigos.pdf", url: "/documentos/precos-dos-artigos.pdf" },
  },
  {
    id: "doc-energia-c1", familia: "casa", casaId: "c1",
    nome: "Certificado de desempenho energético",
    clausula: "1.2",
    descricao: "Do imóvel, emitido antes do contrato.",
    campos: [
      { rotulo: "Número", valor: CERTIFICADO_DO_BARREIRO.numero },
      { rotulo: "Classe", valor: "C" },
      { rotulo: "Válido até", valor: CERTIFICADO_DO_BARREIRO.validade },
    ],
    ficheiro: { nome: "certificado-energetico.pdf", url: "/documentos/certificado-energetico.pdf" },
  },
  {
    id: "doc-licenca-c1", familia: "casa", casaId: "c1",
    nome: "Licença de utilização",
    clausula: "1.3",
    descricao: "Do imóvel, emitida pela Câmara Municipal.",
    campos: [
      { rotulo: "Número", valor: LICENCA_DO_BARREIRO.numero },
      { rotulo: "Emitida em", valor: LICENCA_DO_BARREIRO.emitidaEm },
      { rotulo: "Entidade", valor: LICENCA_DO_BARREIRO.camara },
    ],
    ficheiro: { nome: "licenca-utilizacao.pdf", url: "/documentos/licenca-utilizacao.pdf" },
  },
];

/* As instruções do Barreiro T4.

   Duas de vídeo e três de ligação, que é a proporção real: filma-se o que é
   desta casa e aponta-se para o resto. O vídeo de exemplo é a animação do
   logotípo — é o único ficheiro de vídeo que existe no projecto — e serve só
   para o leitor ter o que reproduzir. */
export const codigos: Codigo[] = [
  {
    id: "cod1", casaId: "c1", familia: "porta", nome: "Porta da rua",
    campos: [{ rotulo: "Código", valor: "4718", secreto: true }],
    nota: "Marca-se e espera-se pelo clique. Três erros seguidos bloqueiam o "
      + "teclado durante dois minutos.",
    atualizado: aoMes(-2, 14),
  },
  {
    id: "cod2", casaId: "c1", familia: "porta", nome: "Porta do prédio",
    campos: [{ rotulo: "Código", valor: "2059", secreto: true }],
    nota: "É do condomínio e muda quando eles quiserem. Se deixar de funcionar, "
      + "avise a gestão em vez de tocar a um vizinho.",
    atualizado: aoMes(-7, 3),
  },
  {
    id: "cod3", casaId: "c1", familia: "cacifo", nome: "Cacifo do Quarto 3",
    unidadeId: "q3",
    campos: [{ rotulo: "Código", valor: "8362", secreto: true }],
    nota: "Só o seu quarto vê este código. Para o mudar, fale com a gestão.",
    atualizado: aoMes(-30, 2),
  },
  {
    id: "cod4", casaId: "c1", familia: "cacifo", nome: "Cacifo geral da lavandaria",
    campos: [{ rotulo: "Código", valor: "1140", secreto: true }],
    nota: "É onde estão o detergente, o esfregão e a chave de purga dos radiadores.",
    atualizado: aoMes(-4, 9),
  },
  {
    id: "cod5", casaId: "c1", familia: "rede", nome: "Wi-Fi da casa",
    campos: [
      { rotulo: "Rede", valor: "Hooses-Barreiro-T4", secreto: false },
      { rotulo: "Palavra-passe", valor: "mar3-Azul-2026", secreto: true },
    ],
    nota: "A mesma em toda a casa. No terraço apanha mal — há um repetidor no "
      + "corredor, com a mesma rede.",
    atualizado: aoMes(-5, 20),
  },
  {
    id: "cod6", casaId: "c1", familia: "servico", nome: "Netflix",
    campos: [
      { rotulo: "Conta", valor: "casa.barreiro@hooses.pt", secreto: false },
      { rotulo: "Palavra-passe", valor: "Tv-Comum-4417", secreto: true },
      { rotulo: "Perfil", valor: "Quarto 3", secreto: false },
    ],
    nota: "Use o perfil do seu quarto. A conta é partilhada pela casa e o histórico "
      + "de cada perfil é de quem o usa.",
    atualizado: aoMes(-1, 6),
  },
  /* Três campos, e não dois. Um acesso nem sempre é "um código" ou "utilizador
     e palavra-passe": configurar um IPTV pede também o endereço do portal, e há
     serviços que pedem um número de contrato ou um PIN por cima disso. É por
     isso que `campos` é uma lista e não dois campos fixos — e por isso que cada
     um diz de si se é segredo.
     O endereço NÃO é segredo: sozinho não abre nada, é longo, e tem de ser
     escrito exactamente numa caixa de texto de uma televisão. Tapá-lo e proibir
     a cópia era castigar quem está a configurar sem proteger coisa nenhuma. */
  {
    id: "cod7", casaId: "c1", familia: "servico", nome: "IPTV",
    campos: [
      { rotulo: "Utilizador", valor: "casabarreiro4", secreto: false },
      { rotulo: "Palavra-passe", valor: "kR7pd2MXa9", secreto: true },
      { rotulo: "Endereço", valor: "http://portal-exemplo.tv:80", secreto: false },
    ],
    nota: "Só na televisão da sala comum. A licença é de um ecrã de cada vez: se "
      + "alguém estiver a ver, o segundo não entra.",
    atualizado: aoMes(-3, 11),
  },
];

export const instrucoes: Instrucao[] = [
  {
    id: "ins1", casaId: "c1", onde: "z3", tipo: "video",
    titulo: "Pôr a máquina de lavar a trabalhar",
    descricao:
      "O programa curto é o de baixo à direita e não o primeiro. O doseador de detergente "
      + "é a gaveta do meio.",
    ficheiro: { nome: "maquina-de-lavar.mp4", url: "/instrucoes/maquina-de-lavar.mp4", largura: 1920, altura: 1080 },
    segundos: 104,
    autor: "Bruno Ambrósio", publicada: aoMes(-4, 12),
  },
  {
    id: "ins2", casaId: "c1", onde: "casa", tipo: "video",
    titulo: "Quando falta água quente",
    descricao:
      "O esquentador apaga-se sozinho quando há vento. Acende-se outra vez com o botão "
      + "vermelho, sem chamar ninguém.",
    ficheiro: { nome: "esquentador.mp4", url: "/instrucoes/esquentador.mp4", largura: 1920, altura: 1080 },
    segundos: 52,
    autor: "Bruno Ambrósio", publicada: aoMes(-2, 8),
  },
  /* Do YouTube, e visto cá dentro. Nem tudo o que uma casa precisa de explicar
     vale a pena filmar outra vez: purgar um radiador já está explicado, e bem,
     por quem sabe. A gestão cola o endereço e escreve por cima o que muda
     nesta casa — onde está a chave, qual é o radiador que dá problemas. */
  {
    id: "ins7", casaId: "c1", onde: "casa", tipo: "embutido",
    titulo: "Purgar um radiador quando faz barulho",
    descricao:
      "O ar preso faz o radiador gorgolejar e aquecer só por baixo. A chave de "
      + "purga está pendurada no quadro do corredor, e o radiador do costume é o "
      + "da sala.",
    ligacao: "https://www.youtube.com/watch?v=kEzMutWtX0I",
    fonte: "YouTube",
    segundos: 226,
    autor: "Bruno Ambrósio", publicada: aoMes(-3, 4),
  },
  /* Este é ao alto, e é o caso comum e não a excepção: filma-se com o
     telemóvel na mão, e o telemóvel na mão está ao alto. Os dois de cima, em
     16:9, é que são o caso raro — alguém que se lembrou de virar o dispositivo. */
  {
    id: "ins6", casaId: "c1", onde: "casa", tipo: "video",
    titulo: "Fechar bem a porta da rua",
    descricao:
      "O trinco encosta mas não tranca. Fica a porta a bater com o vento e a "
      + "escada toda a ouvir. Puxa-se e dá-se meia volta à chave.",
    ficheiro: {
      nome: "porta-da-rua.mp4", url: "/instrucoes/porta-da-rua.mp4",
      largura: 720, altura: 1280,
    },
    segundos: 41,
    autor: "Bruno Ambrósio", publicada: aoMes(-1, 19),
  },
  {
    id: "ins3", casaId: "c1", onde: "casa", tipo: "ligacao",
    titulo: "Separar o lixo e os dias da recolha",
    descricao:
      "O que vai em cada contentor e a que horas saem. O amarelo sai à segunda à noite, o "
      + "resto está na página da câmara.",
    ligacao: "https://www.cm-barreiro.pt/pages/1078",
    fonte: "Câmara Municipal do Barreiro",
    autor: "Bruno Ambrósio", publicada: aoMes(-6, 15),
  },
  {
    id: "ins4", casaId: "c1", onde: "z1", tipo: "ligacao",
    titulo: "A placa de indução e o bloqueio dos botões",
    descricao:
      "Quando a placa não liga, quase sempre é o bloqueio de segurança. O manual do "
      + "fabricante explica-o na página 12.",
    ligacao: "https://www.bosch-home.pt/",
    fonte: "Bosch",
    autor: "Bruno Ambrósio", publicada: aoMes(-5, 9),
  },
  {
    id: "ins5", casaId: "c1", onde: "z4", tipo: "ligacao",
    titulo: "Recolher o toldo antes do vento",
    descricao:
      "Com vento forte o toldo parte-se, e o aviso da meteorologia chega com um dia. "
      + "Recolhe-se pela manivela, até ao fim.",
    ligacao: "https://www.ipma.pt/pt/otempo/prev.localidade/",
    fonte: "IPMA",
    autor: "Bruno Ambrósio", publicada: aoMes(-1, 6),
  },
  /* O manual em PDF (decisão 17 do caderno da vida da casa): o guia que a gestão
     escreveu para o primeiro dia. Sem códigos, que vivem nos Acessos: o guia pode
     andar impresso, e um código impresso fica na mesa da sala. Um ficheiro da
     app, como os vídeos do exemplo, e com o id no formato dos que a app cria. */
  {
    id: "in-guiadacasa", casaId: "c1", onde: "casa", tipo: "documento",
    titulo: "Guia da casa para o primeiro dia",
    descricao:
      "Onde ficam o quadro eléctrico e a torneira de corte da água, o que fazer quando falta a água quente ou "
      + "cheira a gás, e quem chamar. Duas páginas, para ler antes da primeira noite.",
    ficheiro: { nome: "guia-da-casa.pdf", url: "/instrucoes/guia-da-casa.pdf", bytes: 22144 },
    autor: "Bruno Ambrósio", publicada: aoMes(-1, 3),
  },
];
