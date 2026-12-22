import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Folha } from "./Folha";
import { BarraDePassos } from "./BarraDePassos";
import { Nota } from "./Nota";
import { Linhas } from "./Fichas";
import type { Linha } from "./Fichas";
import { CamposDasCondicoes } from "./CamposDasCondicoes";
import { ConvitesDosTitulares, NotaDaLigacaoNesteComputador } from "./EnvioDoConvite";
import { LigacaoDaEmpresa } from "./LigacaoDaEmpresa";
import { Icone } from "../lib/Icone";
import { euros } from "../lib/formato";
import { RUBRICAS, totalMensal } from "../dados/seed";
import type { Contrato, Rubricas } from "../dados/seed";
import { useGestao } from "../gestao/dados";
import type { LinhaDeContrato, LinhaDeRascunho, LinhaDeUnidade, VistaDaGestao } from "../gestao/dados";
import { fichaDoRascunho, nomesDosTitulares, ondeFica, textoDoPeriodo } from "../gestao/contratos";
import { somarDias } from "../contratos/cessacao";
import { caucaoPassaParaARenovacao } from "../contratos/caucao";
import { dia, diaCurto } from "../gestao/quartos";
import { criarRascunho, lerContratacao, lerContratacaoOutraVez, useContratacao } from "../contratacao/loja";
import { doQueSeArrenda } from "../contratacao/mensagensDoConvite";
import type { OndeSeArrenda } from "../contratacao/mensagensDoConvite";
import type { RascunhoDeContrato } from "../contratacao/rascunhos";
import { nomeDaGestora } from "../organizacao/gestora";
import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { contratoComModeloDaHooses, contratoEscreveOImpostoDoSelo, useModelosDaOrganizacao } from "../modelos/loja";
import { textoDoImpostoDoSelo } from "../contratacao/impostoDoSelo";
import { ligarRascunhoAoInteressado } from "../interessados/loja";
import { PESSOAS, QuemArrenda, firmaDe, garantirEmpresa, problemasDeQuemArrenda } from "./QuemArrenda";
import type { QuemArrendaEscolhido } from "./QuemArrenda";
import { empresaPorId, useEmpresas } from "../empresas/loja";
import { empresaCompleta, estadoDaLigacao, novoIdDaEmpresa } from "../empresas/modelo";
import type { Empresa } from "../empresas/modelo";
import {
  DURACAO_PROPOSTA_EM_MESES, MAXIMO_DE_TITULARES, caucaoSugerida, condicoesEscritas, eurosParaEscrever,
  inicioProposto, lerCondicoes, lerTitulares, maximoDeTitulares, sobreposicaoDasDatas, textoDaCopiaDoCertificado,
  textoDosMeses,
} from "../contratacao/preparacao";
import type {
  CampoDasCondicoes, CondicoesEscritas, CondicoesLidas, TitularEscrito,
} from "../contratacao/preparacao";

/** Os passos, pela ordem do caderno de 7 de outubro de 2026: a unidade, as
 *  condições, os titulares, e rever. A unidade salta quando se vem da ficha de
 *  uma unidade, que já a escolheu.
 *
 *  **Quem arrenda vai à cabeça das condições**, desde a fase 2 da empresa
 *  arrendatária (caderno `docs/cadernos/2026-11-11-empresa-arrendataria.md`): é
 *  dele que depende o prazo que se aceita — uma empresa pode arrendar abaixo de
 *  um ano, com o motivo — e o modelo que escreve o contrato. No passo dos
 *  titulares ficam só eles, ou, com uma empresa, os residentes. */
type IdDoPasso = "unidade" | "condicoes" | "titulares" | "rever";

const PASSOS: Record<IdDoPasso, { nome: string; dica: string }> = {
  unidade: { nome: "Unidade", dica: "Qual" },
  condicoes: { nome: "Condições", dica: "Quem arrenda e datas" },
  titulares: { nome: "Titulares", dica: "Quem assina" },
  rever: { nome: "Rever", dica: "Confirmar" },
};

/** O que a ligação dos dados da empresa ainda tem a fazer, como o cartão
 *  `LigacaoDaEmpresa` o mostra, para as frases não prometerem uma ligação que o
 *  cartão não tem: "pede" (faltam dados e ela ainda não os confirmou: há uma
 *  ligação a mandar, ou a fazer), "completa" (tem os dados que o contrato
 *  escreve, e o cartão não tem botões de envio) ou "confirmada" (confirmou-os,
 *  mas falta algum, que se escreve na ficha dela). Uma empresa nova, criada ao
 *  preparar, pede. */
type LigacaoDaEmpresaPede = "pede" | "completa" | "confirmada";

function oQueALigacaoPede(empresa: Empresa): LigacaoDaEmpresaPede {
  if (empresaCompleta(empresa)) return "completa";
  return estadoDaLigacao(empresa) === "preenchida" ? "confirmada" : "pede";
}

/** O passo dos titulares, com uma empresa: são os residentes que ela indica. */
const PASSO_DOS_RESIDENTES = { nome: "Residentes", dica: "Quem mora" };

const LINHA_VAZIA: TitularEscrito = { nome: "", email: "" };

const ORDINAIS = ["Primeiro", "Segundo", "Terceiro", "Quarto", "Quinto", "Sexto", "Sétimo", "Oitavo"];

/** O nome de cada linha dos titulares: "Titular principal" e "Segundo
 *  titular"; com uma empresa, "Residente" quando é um, e "Primeiro residente",
 *  "Segundo residente"… quando são vários, que numa casa inteira podem ser oito. */
function nomeDaLinha(i: number, quantos: number, comEmpresa: boolean): string {
  if (!comEmpresa) return i === 0 ? "Titular principal" : "Segundo titular";
  if (quantos === 1) return "Residente";
  return `${ORDINAIS[i] ?? `${i + 1}.º`} residente`;
}

/** As condições que se propõem para uma unidade: o início em que ela fica livre
 *  (`inicioProposto`), doze meses, o preço que a unidade pede e a caução que
 *  dele sai. O preço é o da unidade e não o do contrato de quem lá está: é o
 *  preço pedido, e o gestor muda-o se acordou outro. */
function propostas(gestao: VistaDaGestao, linha: LinhaDeUnidade): CondicoesEscritas {
  const { unidade } = linha;
  const rubricas: Rubricas = {
    rendaHabitacional: unidade.rendaHabitacional,
    provisaoDeConsumos: unidade.provisaoDeConsumos,
    taxaDeServicos: unidade.taxaDeServicos,
  };
  return condicoesEscritas({
    inicio: inicioProposto(gestao.livreDesde(unidade.id), gestao.hoje),
    duracaoMeses: DURACAO_PROPOSTA_EM_MESES,
    rubricas,
    caucao: caucaoSugerida(unidade.tipo, rubricas),
  });
}

/** O interessado de onde se prepara o contrato (caderno
 *  `docs/cadernos/2026-11-18-interessados.md`, decisão 21): a pessoa e quem vem
 *  com ela, a unidade e o início quando já se escolheu um quarto. */
export type InteressadoDoContrato = {
  id: string;
  titulares: { nome: string; email: string; telemovel?: string }[];
  unidadeId?: string;
  inicio?: string;
};

/** O início que veio do interessado, quando a unidade o pode dar: não antes de
 *  hoje nem do dia em que ela fica livre (`livreDesde`). Compara-se com esse
 *  dia, e não com o início proposto, que numa unidade já livre salta para o dia
 *  1 do mês seguinte: a mensagem ao interessado disse "livre a partir de" o dia
 *  dele, e é esse que o contrato propõe. Mais cedo do que isso, a unidade ainda
 *  não está livre, e fica o dia dela. */
function inicioDoInteressado(
  gestao: VistaDaGestao, linha: LinhaDeUnidade, inicio: string | undefined,
): string | undefined {
  if (!inicio || !/^\d{4}-\d{2}-\d{2}$/.test(inicio)) return undefined;
  return inicio >= gestao.hoje && inicio >= gestao.livreDesde(linha.unidade.id) ? inicio : undefined;
}

/** As condições propostas para a unidade, com o início do interessado quando
 *  ela o pode dar (`inicioDoInteressado`). */
function propostasComOInicio(
  gestao: VistaDaGestao, linha: LinhaDeUnidade, inicio: string | undefined,
): CondicoesEscritas {
  const c = propostas(gestao, linha);
  const dele = inicioDoInteressado(gestao, linha, inicio);
  return dele ? { ...c, inicio: dele } : c;
}

/** Uma linha dos titulares, com a pessoa do interessado de onde veio (o índice
 *  em `InteressadoDoContrato.titulares`), quando veio de lá: é dela o
 *  telemóvel, e só dela. */
type LinhaDoTitular = TitularEscrito & { deQuem?: number };

/** As condições que se propõem para renovar um contrato (caderno do terminar e
 *  renovar, secção 5): o início no dia a seguir ao fim, doze meses — no quarto,
 *  o que os modelos escrevem; na casa inteira, um ano é o mínimo (2.3) —, as
 *  rubricas do contrato, que são o preço acordado, e a mesma caução, que passa
 *  do contrato anterior ao assinar. A actualização da renda pelo coeficiente do
 *  INE não está na app: o passo di-lo. */
function condicoesDaRenovacao(l: LinhaDeContrato): CondicoesEscritas {
  return condicoesEscritas({
    inicio: somarDias(l.contrato.fim, 1),
    duracaoMeses: DURACAO_PROPOSTA_EM_MESES,
    rubricas: l.rubricas,
    caucao: l.contrato.caucao,
  });
}

/** "Novo contrato": o pop-up que prepara um contrato, da página dos Contratos
 *  ou, com a unidade já escolhida, da ficha de uma unidade disponível
 *  ("Preparar contrato"). **Renovar**, na ficha de um contrato em vigor, abre-o
 *  com tudo proposto a partir dele (`renova`): a unidade, as datas, as
 *  rubricas, a caução e os titulares; assinado, a renovação liga-se ao
 *  anterior sozinha (`contratoQueRenova`), se o início e os titulares não
 *  mudarem, e a caução passa para ela.
 *
 *  Uma `Folha` em passos, como a da reserva e com as mesmas peças — a barra dos
 *  passos presa ao topo, o painel branco de cada passo a entrar do lado de onde
 *  se vem, o Voltar em madeira —, porque é o mesmo gesto: escolhas que
 *  dependem umas das outras. As condições dependem da unidade (o preço é o
 *  dela, e as datas também, que é quando ela fica livre), e quem assina não
 *  muda nada do que vem antes, mas fica à frente dos olhos sozinho.
 *
 *  Ao confirmar, cria o rascunho na loja e, **com titulares, não fecha**:
 *  passa a um último ecrã, "Enviar o convite" (`EnviarOConvite`), com cada
 *  titular e as três maneiras de lhe mandar a ligação, as mesmas da ficha do
 *  rascunho (`ConvitesDosTitulares`), e "Abrir a ficha do contrato", que é onde
 *  o percurso continua: o estado dos convites, o documento, a assinatura. Foi
 *  pedido do Bruno a 11 de novembro de 2026: "preenchi todos os dados e em
 *  nenhuma altura me apareceu um botão ou ação para enviar o convite" — os
 *  botões estavam só na ficha, um passo depois de o pop-up fechar. Fechar o
 *  ecrã pelo X, pelo fundo ou pelo Escape fecha só o pop-up: o rascunho já está
 *  à cabeça da lista dos Contratos. **Sem titulares**, fecha e abre a ficha,
 *  que é onde eles se acrescentam. **Não envia nada**: o passo de rever diz o
 *  que acontece a seguir, e quem o faz. **Com uma empresa arrendatária**, o
 *  ecrã é o mesmo do primeiro passo da ficha do rascunho ("Os dados da empresa
 *  e do residente"): a ligação dos dados da empresa (`LigacaoDaEmpresa`) e a de
 *  cada residente, com as mesmas mensagens, e as palavras dizem "residente".
 *
 *  **Fechada a meio da gravação**, o contrato fica criado na mesma (fechar não
 *  o desfaz): sem a folha se abrir outra vez, vai-se para a ficha dele, como
 *  antes; aberta outra vez entretanto, a abertura nova diz numa nota que ele
 *  ficou criado. Cada abertura conta-se (`aberturas`), para a gravação de uma
 *  não mexer na seguinte.
 *
 *  As regras são as da loja (`contratacao/rascunhos.ts`) e as dos campos
 *  (`contratacao/preparacao.ts`); aqui só se ordenam e se dizem. Uma recusa da
 *  loja — que só aconteceria com dados que os passos já não deixam passar —
 *  aparece no passo de rever, com a razão. */
export function FolhaDoNovoContrato({ aberta, aoFechar, unidadeId, renova, interessado }: {
  aberta: boolean;
  aoFechar: () => void;
  /** A unidade, quando já está escolhida: o passo dela salta. */
  unidadeId?: string | null;
  /** O contrato que este renova, quando se abre do "Renovar": a unidade, as
   *  condições e os titulares vêm dele. */
  renova?: string | null;
  /** O interessado de onde se prepara, da ficha dele: os titulares vêm escritos
   *  (até ao máximo do modelo), a unidade e o início quando vierem, e o convite
   *  novo de quem ainda não é inquilino parte do telemóvel que deu. Criado o
   *  rascunho, liga-se a ele, e o interessado passa a Proposta. */
  interessado?: InteressadoDoContrato | null;
}) {
  const gestao = useGestao();
  const navegar = useNavigate();
  const id = useId();
  const painel = useRef<HTMLDivElement>(null);

  const [abertaAntes, setAbertaAntes] = useState(false);
  const [fixa, setFixa] = useState(false);
  const [passo, setPasso] = useState(0);
  const [sentido, setSentido] = useState<"frente" | "tras">("frente");
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const [condicoes, setCondicoes] = useState<CondicoesEscritas | null>(null);
  const [datasMexidas, setDatasMexidas] = useState(false);
  const [caucaoMexida, setCaucaoMexida] = useState(false);
  const [titulares, setTitulares] = useState<LinhaDoTitular[]>([LINHA_VAZIA]);
  const [anterior, setAnterior] = useState<string | null>(null);
  const [deixados, setDeixados] = useState<ReadonlySet<string>>(new Set());
  const [terceiro, setTerceiro] = useState(false);
  const [tentou, setTentou] = useState(false);
  const [razao, setRazao] = useState<string | null>(null);
  /* O rascunho que "Preparar" criou, quando tem titulares, como a loja o
     devolveu, e de que se fala: a folha passa ao ecrã de enviar o convite, e os
     passos ficam todos feitos. Guarda-se inteiro, e não só o id, para os
     cartões não dependerem de a memória da loja o ter nesse instante. */
  const [criado, setCriado] = useState<{ rascunho: RascunhoDeContrato; onde: OndeSeArrenda } | null>(null);
  /* O interessado desta abertura, fixado ao abrir, e a frase de quando o
     rascunho não se conseguiu ligar a ele: o rascunho fica, e di-lo uma nota. */
  const [doInteressado, setDoInteressado] = useState<InteressadoDoContrato | null>(null);
  const [falhaDoInteressado, setFalhaDoInteressado] = useState<string | null>(null);
  /* O "resposta até" da proposta, opcional: o prazo do interessado, e não uma
     reserva do quarto (decisão 11 do caderno). */
  const [respostaAte, setRespostaAte] = useState("");
  /* O rascunho que uma abertura anterior criou depois de a folha se fechar e
     abrir outra vez a meio da gravação: esta abertura di-lo, e não o mostra. */
  const [deixado, setDeixado] = useState<string | null>(null);
  /* Se a folha ainda está na mesma abertura quando a gravação acaba: cada
     abertura conta uma (`aberturas`), e fechar e abrir outra vez a meio não
     mete o ecrã do convite do rascunho de antes na folha nova. Nos efeitos de
     disposição, e não nos outros, para não ficar um instante entre a folha se
     abrir e a conta mudar em que a gravação acabe e a leia errada. */
  const abertaAgora = useRef(aberta);
  const aberturas = useRef(0);
  useLayoutEffect(() => {
    abertaAgora.current = aberta;
    if (aberta) aberturas.current += 1;
  }, [aberta]);
  /* Quem arrenda: pessoas, como sempre, ou uma empresa (caderno da empresa
     arrendatária). O id de uma empresa nova fixa-se ao abrir, para um "Preparar
     contrato" repetido depois de uma resposta perdida não a duplicar. */
  const empresas = useEmpresas();
  const [quem, setQuem] = useState<QuemArrendaEscolhido>(PESSOAS);
  const [idDaEmpresaNova, setIdDaEmpresaNova] = useState(novoIdDaEmpresa);

  /* Cada abertura começa do princípio — e com a unidade da ficha, quando a há.
     Arruma-se ao abrir, e não ao fechar, para a folha sair com o que mostrava
     em vez de saltar para o primeiro passo a meio da animação. */
  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      const renovado = renova ? gestao?.contratos.find((l) => l.contrato.id === renova) : undefined;
      const doInt = !renovado && interessado ? interessado : null;
      const daFicha = gestao?.unidades.find((l) =>
        l.unidade.id === (renovado?.unidade.id ?? unidadeId ?? doInt?.unidadeId));
      setFixa(Boolean(daFicha));
      setPasso(0);
      setSentido("frente");
      setEscolhida(daFicha?.unidade.id ?? null);
      setCondicoes(renovado
        ? condicoesDaRenovacao(renovado)
        : daFicha && gestao ? propostasComOInicio(gestao, daFicha, doInt?.inicio) : null);
      /* As datas contam como escritas na renovação e quando o início do
         interessado se aplicou de facto; um que a unidade não podia dar não. */
      setDatasMexidas(Boolean(renovado)
        || Boolean(daFicha && gestao && inicioDoInteressado(gestao, daFicha, doInt?.inicio)));
      setDoInteressado(doInt);
      setFalhaDoInteressado(null);
      setRespostaAte("");
      /* Na renovação, a caução é a do contrato anterior, que passa para esta:
         não acompanha as rubricas. */
      setCaucaoMexida(Boolean(renovado));
      setTitulares(renovado
        ? renovado.titulares.map((t) => ({ nome: t.nome, email: t.email }))
        : doInt ? titularesDoInteressado(doInt, daFicha?.unidade.tipo) : [LINHA_VAZIA]);
      setAnterior(renovado?.contrato.id ?? null);
      setQuem(renovado?.contrato.empresa ? { tipo: "empresa", empresaId: renovado.contrato.empresa } : PESSOAS);
      setIdDaEmpresaNova(novoIdDaEmpresa());
      setDeixados(new Set());
      setTerceiro(false);
      setTentou(false);
      setRazao(null);
      setCriado(null);
      setDeixado(null);
    }
  }

  if (!gestao) return null;

  const ids: IdDoPasso[] = fixa ? ["condicoes", "titulares", "rever"] : ["unidade", "condicoes", "titulares", "rever"];
  const renovado = anterior ? gestao.contratos.find((l) => l.contrato.id === anterior) : undefined;
  const atual = ids[Math.min(passo, ids.length - 1)];
  /* O ecrã de enviar o convite não é um passo da barra: é o fim dela, com os
     quatro feitos. */
  const noConvite = criado !== null;
  const linhaCriada = criado ? gestao.rascunhos.find((l) => l.rascunho.id === criado.rascunho.id) : undefined;
  const linha = gestao.unidades.find((l) => l.unidade.id === escolhida);
  const tipo = linha?.unidade.tipo ?? "quarto";

  const comEmpresa = quem.tipo !== "pessoas";
  const quemEmFalta = Object.keys(problemasDeQuemArrenda(quem, empresas)).length > 0;
  /* Uma empresa nova nasce ao preparar, com a ligação feita; uma da loja pode
     já ter os dados todos, e então não há ligação a mandar. */
  const empresaEscolhida = quem.tipo === "empresa" ? empresaPorId(empresas, quem.empresaId ?? undefined) : undefined;
  const ligacaoDaEmpresaNoRever: LigacaoDaEmpresaPede = empresaEscolhida ? oQueALigacaoPede(empresaEscolhida) : "pede";
  const leitura = condicoes ? lerCondicoes(condicoes, { empresa: comEmpresa }) : undefined;
  const lidas = leitura?.lidas;
  const sobre = linha && lidas
    ? sobreposicaoDasDatas(
      gestao.contratos.map((l) => l.contrato), linha.unidade, lidas.inicio, lidas.fim, gestao.livreDesde(linha.unidade.id),
    )
    : undefined;
  const dosTitulares = lerTitulares(titulares);
  /* Quantos cabem: dois, menos numa casa inteira com empresa. Quem escreveu
     mais residentes numa casa inteira com empresa e depois voltou às condições
     e passou a pessoas, ou a um quarto, fica com linhas a mais: o passo dos
     titulares di-lo e não deixa seguir até se tirarem. */
  const maximo = maximoDeTitulares(tipo, comEmpresa);
  const aMais = dosTitulares.titulares.length > maximo;
  /* As datas que o gestor já escreveu, quando voltou à unidade depois de as
     escrever: a escolha da unidade passa a mostrar só as livres nelas. As que
     vêm da proposta não contam — são as da unidade escolhida, e mudam com
     ela. */
  const datasEscritas = datasMexidas && condicoes && leitura?.fim && !leitura.erros.inicio
    ? { inicio: condicoes.inicio, fim: leitura.fim }
    : undefined;

  const erroDaResposta = doInteressado && respostaAte ? problemaDaRespostaAte(respostaAte, gestao.hoje) : undefined;

  const valido: Record<IdDoPasso, boolean> = {
    unidade: Boolean(linha),
    condicoes: Boolean(lidas) && !sobre && !quemEmFalta,
    titulares: !dosTitulares.comErros && !aMais,
    rever: Boolean(linha && lidas && !sobre && !quemEmFalta && !dosTitulares.comErros && !aMais && !erroDaResposta),
  };

  /* --- Andar entre os passos -------------------------------------------------- */

  /* Avançar com um passo por acertar não avança: mostra os erros todos e leva o
     foco ao primeiro, que é onde se tem de escrever. Depois de o React os
     desenhar, e por isso no quadro seguinte. */
  function avancar() {
    if (!valido[atual]) {
      setTentou(true);
      requestAnimationFrame(() => {
        painel.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-primeiro-erro]')?.focus();
      });
      return;
    }
    setTentou(false);
    setSentido("frente");
    setPasso(passo + 1);
  }

  function voltar() {
    setTentou(false);
    setRazao(null);
    setSentido("tras");
    setPasso(passo - 1);
  }

  function irPara(i: number) {
    if (noConvite) return;
    if (i < passo) {
      setTentou(false);
      setRazao(null);
      setSentido("tras");
      setPasso(i);
    } else if (i === passo + 1) {
      avancar();
    }
  }

  /* --- As escolhas ------------------------------------------------------------- */

  /* Outra unidade traz o preço dela e, se ainda ninguém lhes mexeu, as datas
     dela também. Datas já escritas ficam: o gestor pode estar a procurar a
     unidade para um início que já combinou, e a lista só lhe mostrou as que as
     têm livres. */
  function escolherUnidade(l: LinhaDeUnidade) {
    if (!gestao) return;
    if (l.unidade.id !== escolhida) {
      const novas = propostasComOInicio(gestao, l, doInteressado?.inicio);
      setCondicoes(condicoes && datasMexidas
        ? { ...novas, inicio: condicoes.inicio, duracaoMeses: condicoes.duracaoMeses, motivoDoPrazo: condicoes.motivoDoPrazo }
        : novas);
      setCaucaoMexida(false);
    }
    setEscolhida(l.unidade.id);
    setTentou(false);
    setSentido("frente");
    setPasso(passo + 1);
  }

  /* A caução acompanha as rubricas — duas mensalidades, ou duas rendas numa
     casa inteira — até o gestor a escrever ele mesmo. Daí em diante é dele. */
  function mudarCondicao(campo: CampoDasCondicoes, valor: string) {
    if (!condicoes) return;
    const novas = { ...condicoes, [campo]: valor };
    if (campo === "inicio" || campo === "duracaoMeses") setDatasMexidas(true);
    if (campo === "caucao") setCaucaoMexida(true);
    else if (!caucaoMexida) {
      const rubricas = lerCondicoes(novas, { empresa: comEmpresa }).rubricas;
      if (rubricas) novas.caucao = eurosParaEscrever(caucaoSugerida(tipo, rubricas));
    }
    setCondicoes(novas);
  }

  /* A cópia do certificado não mexe em mais nada: não é dinheiro nem data. */
  function escolherACopia(anexar: boolean) {
    if (condicoes) setCondicoes({ ...condicoes, anexarCertificadoEnergetico: anexar });
  }

  /* O telemóvel que veio do interessado é da pessoa de que a linha veio
     (`deQuem`): fica enquanto a linha ainda tiver o nome ou o email dela, e sai
     quando a linha passa a ser outra pessoa — também o outro titular que veio
     do interessado —, para não ir parar ao formulário de quem não o deu. */
  function mudarTitular(i: number, campo: keyof TitularEscrito, valor: string) {
    setTitulares(titulares.map((t, j) => {
      if (j !== i) return t;
      const novo: LinhaDoTitular = { ...t, [campo]: valor };
      if (!novo.telemovel || aindaEDeQuem(novo, doInteressado)) return novo;
      const { telemovel: _, deQuem: __, ...semTelemovel } = novo;
      return semTelemovel;
    }));
  }

  /* O terceiro não entra: os modelos são de um e de dois arrendatários (ou,
     numa casa inteira com empresa, até aos residentes de uma casa). O botão
     fica, e diz porquê quando se carrega nele, em vez de desaparecer sem
     explicação. */
  function acrescentarTitular() {
    if (titulares.length >= maximo) {
      setTerceiro(true);
      return;
    }
    setTitulares([...titulares, LINHA_VAZIA]);
  }

  function tirarTitular(i: number) {
    setTitulares(titulares.filter((_, j) => j !== i));
    setDeixados(new Set());
    setTerceiro(false);
  }

  async function confirmar() {
    if (!linha || !lidas || sobre || dosTitulares.comErros || aMais || quemEmFalta || erroDaResposta) return;
    const esta = aberturas.current;
    const naMesmaAbertura = () => abertaAgora.current && aberturas.current === esta;
    const onde: OndeSeArrenda = { unidade: linha.unidade, casa: linha.casa };
    /* Uma empresa nova cria-se primeiro, e a escolha passa a ser ela: se o
       rascunho for recusado, um segundo "Preparar contrato" não a cria outra vez.
       Fechada a folha a meio, segue-se na mesma para o rascunho, como sem
       empresa; só não se mexe na escolha de uma abertura nova. */
    const daEmpresa = await garantirEmpresa(quem, idDaEmpresaNova);
    if (!daEmpresa.ok) {
      if (naMesmaAbertura()) setRazao(daEmpresa.razao);
      return;
    }
    if (daEmpresa.empresaId && naMesmaAbertura()) setQuem({ tipo: "empresa", empresaId: daEmpresa.empresaId });
    const feito = await criarRascunho({
      unidadeId: linha.unidade.id,
      inicio: lidas.inicio,
      duracaoMeses: lidas.duracaoMeses,
      rubricas: lidas.rubricas,
      caucao: lidas.caucao,
      anexarCertificadoEnergetico: tipo === "casa" && lidas.anexarCertificadoEnergetico,
      titulares: dosTitulares.titulares,
      ...(daEmpresa.empresaId ? { empresaId: daEmpresa.empresaId } : {}),
      ...(daEmpresa.empresaId && lidas.motivoDoPrazo ? { motivoDoPrazo: lidas.motivoDoPrazo } : {}),
    });
    if (!feito.ok) {
      if (naMesmaAbertura()) setRazao(feito.razao);
      return;
    }
    /* Do interessado de onde veio: o rascunho fica a saber dele, e ele passa a
       Proposta. Uma falha não desfaz o rascunho, que está criado: diz-se numa
       nota no ecrã do convite. */
    if (doInteressado) {
      const ligado = await ligarRascunhoAoInteressado(
        doInteressado.id, feito.rascunho.id, emailDoInteressado(dosTitulares.titulares, doInteressado),
        respostaAte || null,
      );
      if (!ligado.ok && naMesmaAbertura()) {
        setFalhaDoInteressado(`O contrato ficou criado, mas não se ligou ao interessado: ${ligado.razao} `
          + "Na ficha dele, o estado continua o de antes.");
      }
    }
    /* Conta-se depois de todas as esperas, a do interessado incluída: fechada a
       folha durante ela, o caminho é o de fechada a meio da gravação. */
    const mesma = naMesmaAbertura();
    /* Fechada a meio da gravação e aberta outra vez: a folha nova é outro
       contrato, e diz só que o de antes ficou criado, com a ligação à ficha. */
    if (!mesma && abertaAgora.current) {
      setDeixado(feito.rascunho.id);
      return;
    }
    /* Sem titulares, a ficha é onde se acrescentam; e fechada a meio, sem se
       abrir outra vez, também se vai para lá: carregou-se em "Preparar", e o
       contrato ficou criado — fechar não o desfez, e calado ficava sem se
       saber, numa página (o Painel, a ficha da casa) que não o mostra. */
    if (!mesma || feito.rascunho.convites.length === 0) {
      if (mesma) aoFechar();
      navegar(fichaDoRascunho(feito.rascunho.id));
      return;
    }
    setSentido("frente");
    setCriado({ rascunho: feito.rascunho, onde });
  }

  /* --- O que se mostra --------------------------------------------------------- */

  const valores: Record<IdDoPasso, string | null> = {
    unidade: linha ? linha.unidade.nome : null,
    condicoes: lidas ? diaCurto(lidas.inicio, gestao.hoje) : null,
    titulares: passo > ids.indexOf("titulares")
      ? (dosTitulares.titulares.length === 0 ? "Depois" : String(dosTitulares.titulares.length))
      : null,
    rever: noConvite ? "Preparado" : null,
  };

  const erroDoTitular = (i: number, campo: keyof TitularEscrito) =>
    (tentou || deixados.has(`${i}-${campo}`) ? dosTitulares.erros[i]?.[campo] : undefined);

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo={renovado ? "Renovar contrato" : "Novo contrato"}
      subtitulo={fixa && linha ? ondeFica(linha) : "Prepara-se aqui, assina-se fora da app"}
      cabecalho={
        <BarraDePassos
          rotulo="Passos do novo contrato"
          passos={ids.map((p) => ({
            ...(p === "titulares" && comEmpresa ? PASSO_DOS_RESIDENTES : PASSOS[p]),
            valor: valores[p],
          }))}
          passo={noConvite ? ids.length : passo}
          seguinteAlcancavel={!noConvite && valido[atual]}
          aoIr={irPara}
          fechada={noConvite}
        />
      }
      rodape={noConvite ? (
        /* Só a ação principal: a folha fecha-se pelo X, pelo fundo ou pelo
           Escape, e o rascunho fica à cabeça da lista dos Contratos. */
        <Link className="o-btn o-btn--primary" to={fichaDoRascunho(criado.rascunho.id)} onClick={aoFechar}>
          Abrir a ficha do contrato
        </Link>
      ) : (
        <>
          <button type="button" className="o-btn marcar__voltar" onClick={passo === 0 ? aoFechar : voltar}>
            {passo === 0 ? "Cancelar" : "Voltar"}
          </button>
          {atual === "rever" ? (
            <BotaoDeGuardar className="o-btn o-btn--primary" aoCarregar={confirmar}>
              {botaoDePreparar(dosTitulares.titulares.length)}
            </BotaoDeGuardar>
          ) : (
            <button
              type="button"
              className="o-btn o-btn--primary"
              disabled={atual === "unidade" && !linha}
              onClick={avancar}
            >
              Continuar
            </button>
          )}
        </>
      )}
    >
      <div className="marcar novo-contrato" data-sentido={sentido}>
        {/* A chave é o passo: o painel de fora sai e o novo entra, que é o que
            dá a transição sem uma linha de JavaScript (`casca.css`). */}
        <div key={noConvite ? "convite" : atual} ref={painel} className="marcar__ecra novo-contrato__ecra">
          {deixado && !noConvite && (
            <div className="novo-contrato__deixado">
              <Nota>
                O contrato que estava a preparar quando fechou ficou criado, e está à cabeça da lista dos
                Contratos. <Link to={fichaDoRascunho(deixado)} onClick={aoFechar}>Abrir a ficha dele</Link>
              </Nota>
            </div>
          )}
          {noConvite && falhaDoInteressado && (
            <div className="novo-contrato__deixado">
              <Nota tom="aviso">{falhaDoInteressado}</Nota>
            </div>
          )}
          {noConvite && (
            <EnviarOConvite
              criado={criado.rascunho}
              onde={criado.onde}
              linha={linhaCriada}
              denominacao={nomeDaGestora(gestao.entidadeGestora)}
              hoje={gestao.hoje}
              empresa={empresaPorId(empresas, criado.rascunho.empresaId)}
            />
          )}

          {!noConvite && atual === "unidade" && (
            <EscolhaDaUnidade gestao={gestao} escolhida={escolhida} datas={datasEscritas} aoEscolher={escolherUnidade} />
          )}

          {/* Quem arrenda primeiro: decide o prazo que se aceita, o campo do motivo
              e o modelo, de que dependem os avisos e a caixa da cópia. */}
          {!noConvite && atual === "condicoes" && condicoes && linha && (
            <QuemArrenda
              id={`${id}-quem`}
              escolha={quem}
              empresas={empresas}
              mostrarErros={tentou}
              aoMudar={(q) => { setQuem(q); setRazao(null); }}
            />
          )}

          {!noConvite && atual === "condicoes" && condicoes && linha && renovado && (
            <Nota>
              As condições são as do contrato que se renova, a começar no dia a seguir ao fim dele. A renda não se
              actualiza sozinha: a app não tem o coeficiente do INE. Se a actualizar, mude-a aqui.
            </Nota>
          )}

          {!noConvite && atual === "condicoes" && condicoes && linha && (
            <CamposDasCondicoes
              escritas={condicoes}
              aoMudar={mudarCondicao}
              aoEscolherACopia={escolherACopia}
              tipo={tipo}
              mostrarErros={tentou}
              empresa={comEmpresa}
              sobreAsDatas={sobre && (
                <div className="condicoes__choque">
                  <Nota tom="alerta">{sobre.frase}</Nota>
                  <button
                    type="button"
                    className="o-btn o-btn--secondary o-btn--sm"
                    data-primeiro-erro
                    onClick={() => mudarCondicao("inicio", sobre.livreDesde)}
                  >
                    Começar a {dia(sobre.livreDesde)}
                  </button>
                </div>
              )}
            />
          )}

          {!noConvite && atual === "titulares" && (
            <div className="novo-contrato__titulares">
              <p className="o-body">
                {comEmpresa
                  ? "O nome e o email de quem vai morar, indicado pela empresa. Recebe a sua ligação para dar os seus "
                    + "dados, e é com ela que entra na app da casa."
                  : "O nome e o email de quem vai assinar, o principal primeiro. Cada um recebe a sua ligação para "
                    + "dar os dados que o contrato pede."}
              </p>
              {titulares.map((t, i) => (
                <fieldset key={i} className="novo-contrato__titular">
                  <legend className="o-overline">{nomeDaLinha(i, titulares.length, comEmpresa)}</legend>
                  <CampoDoTitular
                    id={`${id}-${i}-nome`}
                    rotulo="Nome"
                    valor={t.nome}
                    erro={erroDoTitular(i, "nome")}
                    aoMudar={(v) => mudarTitular(i, "nome", v)}
                    aoSair={() => setDeixados(new Set(deixados).add(`${i}-nome`))}
                  />
                  <CampoDoTitular
                    id={`${id}-${i}-email`}
                    rotulo="Email"
                    tipoDoCampo="email"
                    valor={t.email}
                    erro={erroDoTitular(i, "email")}
                    aoMudar={(v) => mudarTitular(i, "email", v)}
                    aoSair={() => setDeixados(new Set(deixados).add(`${i}-email`))}
                  />
                  {titulares.length > 1 && (
                    <button
                      type="button"
                      className="o-btn o-btn--ghost o-btn--sm novo-contrato__tirar"
                      onClick={() => tirarTitular(i)}
                    >
                      <Icone nome="trash" tamanho={16} />
                      Tirar o {nomeDaLinha(i, titulares.length, comEmpresa).toLowerCase()}
                    </button>
                  )}
                </fieldset>
              ))}
              <button type="button" className="o-btn o-btn--secondary novo-contrato__acrescentar" onClick={acrescentarTitular}>
                <Icone nome="userPlus" tamanho={20} />
                {comEmpresa ? "Acrescentar outro residente" : "Acrescentar outro titular"}
              </button>
              {/* Viva desde o princípio, para o aviso do terceiro se ouvir
                  quando aparece. */}
              <div role="status">
                {terceiro && !aMais && titulares.length >= maximo && (
                  <Nota tom="aviso">
                    {!comEmpresa
                      ? `Os modelos de contrato preveem no máximo ${MAXIMO_DE_TITULARES} titulares, um ou dois arrendatários.`
                      : tipo === "casa"
                        ? `O modelo de casa inteira com empresa prevê no máximo ${maximo} residentes.`
                        : `O modelo de quarto com empresa prevê no máximo ${maximo} residentes.`}
                  </Nota>
                )}
              </div>
              {aMais && (
                <Nota tom="alerta">
                  {comEmpresa
                    ? `Com uma empresa neste ${tipo === "casa" ? "contrato de casa inteira" : "quarto"} cabem no máximo `
                      + `${maximo} residentes, e há ${dosTitulares.titulares.length}. Tire os que estão a mais.`
                    : `Com pessoas a arrendar cabem no máximo ${maximo} titulares, e há ${dosTitulares.titulares.length}. `
                      + "Tire os que estão a mais, ou volte às condições e escolha uma empresa."}
                </Nota>
              )}
              {doInteressado && (
                <Nota>
                  {comEmpresa ? "Os residentes vêm do interessado." : "Os titulares vêm do interessado."}
                  {titulares.some((t) => t.telemovel)
                    ? " Quem ainda não é inquilino recebe o formulário com o telemóvel que deu, para o confirmar."
                    : ""}
                  {" O NIF escreve-o a própria pessoa."}
                  {doInteressado.titulares.filter((t) => t.nome.trim() || t.email.trim()).length > MAXIMO_DE_TITULARES
                    ? ` Os modelos preveem no máximo ${MAXIMO_DE_TITULARES} titulares: ficaram os primeiros.`
                    : ""}
                </Nota>
              )}
              {renovado && (
                <Nota>
                  Quem já é inquilino recebe o formulário preenchido com o que a ficha dele tem: só confirma e
                  completa.
                </Nota>
              )}
              {dosTitulares.titulares.length === 0 && !dosTitulares.comErros && (
                <Nota>
                  Pode deixar os titulares para depois: acrescentam-se na ficha do contrato em preparação, e é de
                  lá que se lhes manda a ligação.
                </Nota>
              )}
            </div>
          )}

          {!noConvite && atual === "rever" && linha && lidas && (
            <Rever
              linha={linha}
              lidas={lidas}
              titulares={dosTitulares.titulares}
              renova={renovado}
              razao={razao}
              empresa={comEmpresa ? firmaDe(quem, empresas) ?? "" : null}
              empresaId={quem.tipo === "empresa" ? quem.empresaId : quem.tipo === "nova" ? "nova" : null}
              ligacaoDaEmpresa={ligacaoDaEmpresaNoRever}
            />
          )}
          {!noConvite && atual === "rever" && linha && lidas && doInteressado && (
            <RespostaAte
              id={`${id}-resposta`}
              valor={respostaAte}
              hoje={gestao.hoje}
              erro={erroDaResposta}
              aoMudar={(v) => { setRespostaAte(v); setRazao(null); }}
            />
          )}
        </div>
      </div>
    </Folha>
  );
}

const igualSemCaixa = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** A linha ainda é a pessoa do interessado de que veio (`deQuem`): tem o nome
 *  ou o email dela, e não os de outra. Ter o nome ou o email de outro dos que
 *  vieram com o interessado não conta: o telemóvel é de quem o deu. */
function aindaEDeQuem(t: LinhaDoTitular, i: InteressadoDoContrato | null): boolean {
  const o = i && t.deQuem !== undefined ? i.titulares[t.deQuem] : undefined;
  if (!o) return false;
  return (o.nome.trim() !== "" && igualSemCaixa(o.nome, t.nome))
    || (o.email.trim() !== "" && igualSemCaixa(o.email, t.email));
}

/** O email com que o rascunho se liga ao interessado: o do titular que tem o
 *  email do interessado, ou, sem nenhum, o do titular com o nome dele (quando o
 *  interessado não tinha email e a gestão o escreveu). Sem nenhum dos dois, a
 *  pessoa do interessado já não está entre os titulares, e manda-se vazio: a
 *  base só guarda o email no interessado quando ele ainda não o tem, e o de
 *  outra pessoa ficava na ficha dele. */
function emailDoInteressado(titulares: readonly TitularEscrito[], i: InteressadoDoContrato): string {
  const pessoa = i.titulares[0];
  if (!pessoa) return "";
  const pelo = (campo: "email" | "nome") => (pessoa[campo].trim()
    ? titulares.find((t) => igualSemCaixa(t[campo], pessoa[campo]))
    : undefined);
  return (pelo("email") ?? pelo("nome"))?.email ?? "";
}

/** O "resposta até" escrito, ou porque não serve. */
function problemaDaRespostaAte(valor: string, hoje: string): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor) || Number.isNaN(Date.parse(`${valor}T00:00:00Z`))) return "Este dia não existe.";
  if (valor < hoje) return "O prazo de resposta não pode ser antes de hoje.";
  return undefined;
}

/** O prazo que o interessado tem para responder à proposta, opcional. Não
 *  reserva o quarto: passado, o "A completar" propõe escrever-lhe. */
function RespostaAte({ id, valor, hoje, erro, aoMudar }: {
  id: string;
  valor: string;
  hoje: string;
  erro?: string;
  aoMudar: (valor: string) => void;
}) {
  return (
    <div className={erro ? "o-field is-error" : "o-field"}>
      <label className="o-field__label" htmlFor={id}>Resposta até, se combinou um prazo</label>
      <input
        id={id}
        className="o-input"
        type="date"
        min={hoje}
        value={valor}
        aria-invalid={erro ? true : undefined}
        aria-describedby={erro ? `${id}-erro` : `${id}-ajuda`}
        onChange={(e) => aoMudar(e.target.value)}
      />
      {erro ? (
        <span id={`${id}-erro`} className="o-field__error">
          <Icone nome="alertCircle" tamanho={16} />
          {erro}
        </span>
      ) : (
        <span id={`${id}-ajuda`} className="o-field__hint">
          O interessado passa a Proposta. O prazo não reserva o quarto: quando passar, o Painel lembra que é altura de lhe escrever.
        </span>
      )}
    </div>
  );
}

/** Os titulares que vêm de um interessado, até ao máximo dos modelos de
 *  pessoas (um quarto, ou a casa inteira quando já se sabe). Sem nenhum com
 *  nome, a linha vazia de sempre. */
function titularesDoInteressado(i: InteressadoDoContrato, tipo: "quarto" | "casa" | undefined): LinhaDoTitular[] {
  const linhas: LinhaDoTitular[] = i.titulares
    .map((t, deQuem) => ({ t, deQuem }))
    .filter(({ t }) => t.nome.trim() || t.email.trim())
    .slice(0, maximoDeTitulares(tipo ?? "quarto", false))
    .map(({ t, deQuem }) => (t.telemovel?.trim()
      ? { nome: t.nome, email: t.email, telemovel: t.telemovel.trim(), deQuem }
      : { nome: t.nome, email: t.email }));
  return linhas.length > 0 ? linhas : [LINHA_VAZIA];
}

/** A escolha da unidade, casa a casa, pela ordem da gestão. Cada unidade diz
 *  quando fica livre e o preço que pede.
 *
 *  **Sem datas escritas estão todas**, e não só as livres hoje: um quarto que
 *  vaga no fim do mês é o caso mais comum de um contrato novo, e o início que
 *  se propõe é o dia em que ele fica livre.
 *
 *  **Com datas escritas, só as livres nelas** (`unidadesLivres`), como o
 *  caderno pede: é o gestor que voltou das condições à procura de uma unidade
 *  para um início que já combinou, e uma unidade ocupada nessas datas só lhe
 *  dava a mesma sobreposição no passo seguinte. Uma frase diz que a lista está
 *  cortada e porquê, e como ver as outras.
 *
 *  Uma escolhida carrega e avança, como os espaços da reserva. */
function EscolhaDaUnidade({ gestao, escolhida, datas, aoEscolher }: {
  gestao: VistaDaGestao;
  escolhida: string | null;
  /** O início e o fim que o gestor escreveu, "AAAA-MM-DD". */
  datas?: { inicio: string; fim: string };
  aoEscolher: (linha: LinhaDeUnidade) => void;
}) {
  const id = useId();
  const unidades = datas ? gestao.unidadesLivres(datas.inicio, datas.fim) : gestao.unidades;
  const casas = gestao.casas.filter((c) => unidades.some((l) => l.casa.id === c.id));
  /* Sem nenhuma unidade nas casas que gere, o passo dizia nada e o "Continuar"
     ficava apagado sem razão: diz-se porquê, e onde se começa. */
  if (!datas && gestao.unidades.length === 0) {
    return (
      <div className="novo-contrato__unidades">
        <p className="o-body">
          Ainda não há casas para arrendar. Um contrato é de um quarto ou de uma casa inteira, e a casa regista-se
          primeiro, nas Casas.
        </p>
        <Link className="o-btn o-btn--secondary" to="/casas">Ir às Casas</Link>
      </div>
    );
  }
  return (
    <div className="novo-contrato__unidades">
      {casas.map((casa) => (
        <section key={casa.id} className="novo-contrato__casa" aria-labelledby={`${id}-${casa.id}`}>
          <h3 id={`${id}-${casa.id}`} className="o-overline">{casa.nome}</h3>
          <div className="marcar__espacos">
            {unidades.filter((l) => l.casa.id === casa.id).map((l) => {
              const livre = gestao.livreDesde(l.unidade.id);
              const eEsta = l.unidade.id === escolhida;
              return (
                <button
                  key={l.unidade.id}
                  type="button"
                  className={`o-card o-card--interactive residente__alvo escolha${eEsta ? " is-escolhida" : ""}`}
                  aria-pressed={eEsta}
                  onClick={() => aoEscolher(l)}
                >
                  <span className="o-card__body residente__item">
                    <span className="residente__icone">
                      <Icone nome={l.unidade.tipo === "casa" ? "home" : "bed"} tamanho={24} />
                    </span>
                    <span className="residente__texto">
                      <span className="residente__nome">{l.unidade.nome}</span>
                      <span className="o-caption">
                        {datas ? "Livre nessas datas" : livre <= gestao.hoje ? "Livre" : `Livre a partir de ${dia(livre)}`}
                      </span>
                    </span>
                    <span className="quartos__valor">{euros(totalMensal(l.unidade))}</span>
                    <Icone nome="chevronRight" className="residente__seta" />
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ))}
      {/* Depois da lista, que é o que explica. */}
      {datas && (
        <Nota>
          {unidades.length === 0
            ? `Nenhuma unidade está livre de ${dia(datas.inicio)} a ${dia(datas.fim)}, as datas que escreveu nas `
              + "condições. Para ver outras, mude as datas."
            : `Só as unidades livres de ${dia(datas.inicio)} a ${dia(datas.fim)}, as datas que escreveu nas `
              + "condições. Para ver as outras, mude as datas."}
        </Nota>
      )}
    </div>
  );
}

/** Um campo de um titular: o nome ou o email, com o erro junto. Sem
 *  preenchimento automático — é o gestor a escrever os dados de outra pessoa,
 *  e o browser oferecia-lhe os dele. Serve também o "Acrescentar titular" da
 *  ficha do rascunho. */
export function CampoDoTitular({ id, rotulo, tipoDoCampo = "text", valor, erro, aoMudar, aoSair }: {
  id: string;
  rotulo: string;
  tipoDoCampo?: "text" | "email";
  valor: string;
  erro?: string;
  aoMudar: (valor: string) => void;
  aoSair: () => void;
}) {
  return (
    <div className={erro ? "o-field is-error" : "o-field"}>
      <label className="o-field__label" htmlFor={id}>{rotulo}</label>
      <input
        id={id}
        className="o-input"
        type={tipoDoCampo}
        inputMode={tipoDoCampo === "email" ? "email" : undefined}
        autoComplete="off"
        spellCheck={false}
        value={valor}
        aria-invalid={erro ? true : undefined}
        aria-describedby={erro ? `${id}-erro` : undefined}
        onChange={(e) => aoMudar(e.target.value)}
        onBlur={aoSair}
      />
      {erro && (
        <span id={`${id}-erro`} className="o-field__error">
          <Icone nome="alertCircle" tamanho={16} />
          {erro}
        </span>
      )}
    </div>
  );
}

/** O último passo: o resumo do que se vai criar e o que acontece a seguir, por
 *  quem. Os valores que se cobram, um a um, para se conferirem antes de haver
 *  rascunho — depois mudam-se na ficha, mas um engano aqui já foi para os
 *  convites. */
function Rever({ linha, lidas, titulares, renova, razao, empresa, empresaId, ligacaoDaEmpresa }: {
  linha: LinhaDeUnidade;
  lidas: CondicoesLidas;
  titulares: TitularEscrito[];
  /** A firma da empresa que arrenda, quando é uma empresa (vazia só se a
   *  empresa já não estiver na loja): os titulares são então os residentes, e
   *  o contrato escreve-se com o modelo com empresa. `null` com pessoas. */
  empresa: string | null;
  /** O id da empresa que arrenda ("nova" para uma que se cria ao confirmar):
   *  com outra arrendatária, o contrato não renova o anterior. */
  empresaId: string | null;
  /** O que a ligação dos dados da empresa ainda tem a fazer (só conta com
   *  empresa): uma que já tem os dados todos não recebe ligação nenhuma. */
  ligacaoDaEmpresa: LigacaoDaEmpresaPede;
  /** O contrato que se renova, quando se abriu do "Renovar". */
  renova?: LinhaDeContrato;
  razao: string | null;
}) {
  /* Assinado, liga-se ao anterior só com o início no dia a seguir ao fim dele e
     os mesmos titulares (`contratoQueRenova`): com outros, é um contrato novo, e
     a caução não passa. Diz-se antes de criar, para não haver surpresa. */
  const emails = (lista: readonly { email: string }[]) => lista.map((t) => t.email.trim().toLowerCase()).sort().join();
  const continuaARenovar = renova
    && lidas.inicio === somarDias(renova.contrato.fim, 1)
    && emails(titulares) === emails(renova.titulares)
    && (renova.contrato.empresa ?? null) === empresaId;
  const rubricas: Linha[] = RUBRICAS
    .filter((r) => r.campo === "rendaHabitacional" || lidas.rubricas[r.campo] > 0)
    .map((r) => ({ rotulo: r.curto, valor: euros(lidas.rubricas[r.campo]) }));
  /* A cópia do certificado é uma alínea do texto da Hooses (caderno dos
     modelos, 12 de outubro de 2026): com os titulares já indicados, o lugar é
     um só, e a linha só aparece se esse lugar for o da Hooses — a mesma regra
     da ficha do rascunho. Sem titulares ainda, como a caixa das condições: se
     algum dos dois o for. Subscrita, para mudar quando o modelo muda. */
  useModelosDaOrganizacao();
  const comEmpresa = empresa !== null;
  const comACopia = linha.unidade.tipo === "casa"
    && contratoComModeloDaHooses("casa", titulares.length, undefined, comEmpresa);
  /* O imposto do selo a cargo do arrendatário, que o contrato escreve com o valor
     (`contratacao/impostoDoSelo.ts`): só quando o modelo que o vai escrever o
     refere. Sem titulares ainda, se algum dos dois lugares o referir; com uma
     empresa, o lugar é um só, o do modelo com empresa. */
  const comOSelo = contratoEscreveOImpostoDoSelo(linha.unidade.tipo, titulares.length, undefined, undefined, comEmpresa);
  return (
    <div className="o-stack novo-contrato__rever">
      <Linhas
        linhas={[
          { rotulo: "Unidade", valor: ondeFica(linha) },
          { rotulo: "Período", valor: textoDoPeriodo(lidas) },
          { rotulo: "Duração", valor: textoDosMeses(lidas.duracaoMeses) },
          ...(lidas.motivoDoPrazo ? [{ rotulo: "Motivo do prazo", valor: lidas.motivoDoPrazo }] : []),
          ...rubricas,
          { rotulo: "Total mensal", valor: euros(totalMensal(lidas.rubricas)) },
          { rotulo: "Caução", valor: euros(lidas.caucao) },
          ...(comOSelo
            ? [{
              rotulo: "Imposto do selo",
              valor: textoDoImpostoDoSelo(lidas.rubricas, linha.unidade.tipo, titulares.length, comEmpresa),
            }]
            : []),
          ...(comACopia
            ? [{ rotulo: "Cópia do certificado", valor: textoDaCopiaDoCertificado(lidas.anexarCertificadoEnergetico) }]
            : []),
          ...(comEmpresa ? [{ rotulo: "Arrendatária", valor: empresa || "Por indicar" }] : []),
          {
            rotulo: comEmpresa ? (titulares.length > 1 ? "Residentes" : "Residente") : titulares.length > 1 ? "Titulares" : "Titular",
            valor: titulares.length > 0 ? nomesDosTitulares(titulares) : "Por indicar",
          },
        ]}
      />
      <section className="o-stack">
        <h3 className="o-overline">A seguir</h3>
        <ol className="novo-contrato__seguir">
          <li>
            {titulares.length > 0
              ? "O contrato fica em preparação, à cabeça da lista dos Contratos."
              : "O contrato fica em preparação, à cabeça da lista dos Contratos, e abre-se a ficha dele."}
          </li>
          <li>
            {comEmpresa
              ? titulares.length > 0
                ? ligacaoDaEmpresa === "pede"
                  ? `Ao preparar, manda logo daqui à empresa a ligação dos dados dela e ${
                    titulares.length > 1 ? "a cada residente" : "ao residente"} a do formulário: por email, por WhatsApp `
                    + "ou copiadas para onde quiser. As ligações ficam também na ficha do contrato, em \"Os dados da "
                    + "empresa e do residente\"."
                  : `${ligacaoDaEmpresa === "completa"
                    ? "A empresa já tem os dados que o contrato escreve."
                    : "A empresa já confirmou os dados, e o que lhe falta escreve-se na ficha dela."} Ao preparar, manda logo daqui ${
                    titulares.length > 1 ? "a cada residente" : "ao residente"} a ligação do formulário: por email, por `
                    + "WhatsApp ou copiada para onde quiser. A ligação fica também na ficha do contrato, em \"Os dados da "
                    + "empresa e do residente\"."
                : ligacaoDaEmpresa === "pede"
                  ? "Na ficha, manda à empresa a ligação dos dados dela, acrescenta os residentes e manda a cada um a "
                    + "ligação do formulário."
                  : `${ligacaoDaEmpresa === "completa"
                    ? "A empresa já tem os dados que o contrato escreve."
                    : "A empresa já confirmou os dados, e o que lhe falta escreve-se na ficha dela."} Na ficha do contrato, `
                    + "acrescenta os residentes e manda a cada um a ligação do formulário."
              : titulares.length > 0
                ? `Ao preparar, manda logo daqui ${titulares.length > 1 ? "a cada um" : "ao titular"} a ligação do `
                  + "formulário: por email, por WhatsApp ou copiada para onde quiser. A ligação fica também na ficha do "
                  + "contrato, em \"Os dados dos titulares\"."
                : "Na ficha, acrescenta os titulares e manda a cada um a ligação do formulário."}
          </li>
          <li>
            {comEmpresa
              ? "Com os dados de todos, gera o contrato e envia-o para assinar à empresa, aos residentes (que assinam a "
                + "declaração do regulamento) e aos proprietários."
              : "Com os dados de todos, gera o contrato e envia-o para assinar aos titulares e aos proprietários."}
          </li>
          <li>Quando voltar assinado, marca-o como assinado. Só aí a unidade fica reservada.</li>
          {continuaARenovar && (
            <li>
              Assinado, fica a renovar o contrato de {dia(renova.contrato.inicio)} a {dia(renova.contrato.fim)}
              {fraseDaCaucaoNaRenovacao(renova.contrato, lidas.caucao)}
            </li>
          )}
        </ol>
      </section>
      {renova && !continuaARenovar && (
        <Nota tom="aviso">
          Com outro início, outros titulares ou outra arrendatária, este contrato não fica a renovar o de {dia(renova.contrato.inicio)} a
          {" "}{dia(renova.contrato.fim)}: é um contrato novo, e a caução do anterior não passa para ele.
        </Nota>
      )}
      {/* Um contrato novo escrito volta a pagar o imposto do selo, e o modelo volta
          a pô-lo a cargo de quem arrenda (quando se paga é o que o modelo diz: na
          assinatura no quarto, com a primeira renda na casa inteira); o senhorio
          comunica-o às Finanças como contrato novo. Uma renovação sem aumento de
          renda, que não paga outra vez o imposto, regista-se por aditamento, na
          ficha do contrato (caderno dos alertas legais, decisão 2). */}
      {renova && comOSelo && (
        <Nota>
          Este contrato é um contrato novo escrito: volta a pôr o imposto do selo a cargo de quem arrenda, e o
          senhorio comunica-o às Finanças como contrato novo. Uma renovação sem aumento de renda, que não paga outra
          vez o imposto, regista-se por aditamento, na ficha do contrato (Registar renovação).
        </Nota>
      )}
      <Nota>A app não envia nada sozinha: cada email abre-se no seu programa de correio, já escrito.</Nota>
      {razao && <Nota tom="alerta">{razao}</Nota>}
    </div>
  );
}

/** O botão do passo de rever diz o que vem a seguir: com titulares (ou, com
 *  uma empresa, residentes), o ecrã de lhes mandar a ligação; sem eles, a
 *  ficha, onde se acrescentam. */
const botaoDePreparar = (titulares: number) =>
  (titulares === 0
    ? "Preparar contrato"
    : titulares === 1 ? "Preparar e enviar o convite" : "Preparar e enviar os convites");

/** O último ecrã, depois de "Preparar": o contrato já está em preparação, e
 *  cada titular com as três maneiras de lhe mandar a ligação do formulário
 *  (`ConvitesDosTitulares`, a peça da ficha do rascunho, com as mesmas
 *  mensagens), o que cada uma fez numa frase viva, e as notas de que a app não
 *  envia nada sozinha e de que o estado dos convites se segue na ficha.
 *
 *  Chega com o foco no título, que diz onde se está a quem ouve: o botão que
 *  se carregou saiu com o passo de rever. A frase do que se fez vem logo por
 *  baixo do título, antes dos cartões, como na ficha do rascunho, e vai à vista
 *  quando muda: por baixo do último cartão, com dois titulares, ficava abaixo
 *  da dobra no telemóvel, e o toque parecia não ter feito nada.
 *
 *  Os cartões são do rascunho como a vista da gestão o mostra, que traz o
 *  estado de cada convite; enquanto ela não o tiver — uma leitura de fundo
 *  começada antes de a base o gravar pode tirá-lo da memória por um instante —,
 *  do rascunho que "Preparar" devolveu (`criado`), que tem as mesmas ligações.
 *  Só se diz que já não está quando a loja o mostra assinado, ou quando uma
 *  leitura feita a seguir confirma que saiu (`lerContratacaoOutraVez`).
 *
 *  Com uma empresa arrendatária, como o primeiro passo da ficha do rascunho: a
 *  empresa e a ligação dos dados dela à cabeça (`LigacaoDaEmpresa`), e os
 *  convites são dos residentes que ela indica. Uma empresa que não esteja na
 *  loja não se nomeia aqui; a ficha é que diz que já lá não está. */
function EnviarOConvite({ criado, onde, linha, denominacao, hoje, empresa }: {
  criado: RascunhoDeContrato;
  onde: OndeSeArrenda;
  linha: LinhaDeRascunho | undefined;
  denominacao: string;
  hoje: string;
  /** A empresa que arrenda, quando o rascunho a tem e está na loja. */
  empresa?: Empresa;
}) {
  const titulo = useRef<HTMLHeadingElement>(null);
  const frase = useRef<HTMLDivElement>(null);
  const [feito, setFeito] = useState<string | null>(null);
  const { rascunhos } = useContratacao();
  /* O último que a vista mostrou, para um convite já aberto não voltar a "por
     abrir" enquanto a linha falta. */
  const [visto, setVisto] = useState<RascunhoDeContrato>(criado);
  if (linha && linha.rascunho !== visto) setVisto(linha.rascunho);
  const naLoja = rascunhos.find((r) => r.id === criado.id);
  const estaNaLoja = Boolean(naLoja);
  const [saiu, setSaiu] = useState(false);
  if (estaNaLoja && saiu) setSaiu(false);

  useEffect(() => { titulo.current?.focus(); }, []);

  /* Fora da memória: lê-se outra vez, e só se dá por apagado se continuar fora. */
  useEffect(() => {
    if (estaNaLoja) return;
    let vale = true;
    lerContratacaoOutraVez().then(() => {
      if (vale && !lerContratacao().rascunhos.some((r) => r.id === criado.id)) setSaiu(true);
    }, () => { /* Sem resposta, fica o que se mostrava. */ });
    return () => { vale = false; };
  }, [estaNaLoja, criado.id]);

  /* A frase nova à vista, sem tirar o foco da ligação que a cópia recusada pôs
     num campo para se copiar à mão. */
  useEffect(() => {
    if (!feito) return;
    if (document.activeElement instanceof HTMLInputElement) return;
    frase.current?.scrollIntoView({ block: "nearest" });
  }, [feito]);

  const assinado = Boolean(naLoja?.assinadoEm);
  const fora = assinado || saiu;
  const rascunho = linha?.rascunho ?? visto;
  const varios = rascunho.convites.length > 1;
  const comEmpresa = Boolean(rascunho.empresaId);
  /* Só se promete a ligação da empresa quando o cartão dela a tem para mandar. */
  const ligacaoDaEmpresa = empresa ? oQueALigacaoPede(empresa) : null;
  const pedeLigacaoDaEmpresa = ligacaoDaEmpresa === "pede";
  return (
    <div className="novo-contrato__convite">
      <div className="novo-contrato__convite-topo">
        <h3 ref={titulo} tabIndex={-1} className="percurso__titulo novo-contrato__convite-titulo">
          {varios ? "Enviar os convites" : "Enviar o convite"}
        </h3>
        {!fora && (
          <p className="percurso__texto">
            {comEmpresa
              ? "O contrato está em preparação, à cabeça da lista dos Contratos. "
                + (ligacaoDaEmpresa === "completa"
                  ? "A empresa já tem os dados que o contrato escreve. "
                  : ligacaoDaEmpresa === "confirmada"
                    ? "A empresa já confirmou os dados, e o que lhe falta diz-se por baixo. "
                    : "")
                + (pedeLigacaoDaEmpresa
                  ? `A empresa recebe uma ligação para os dados dela, e ${varios ? "cada residente" : "o residente"} `
                    + "a sua, para dar os dados dele e entrar na app da casa"
                  : `${varios ? "Cada residente" : "O residente"} recebe a sua ligação, para dar os seus dados e `
                    + "entrar na app da casa")
                + `: ${pedeLigacaoDaEmpresa || varios
                  ? "mande-as já, por email, por WhatsApp ou copiadas"
                  : "mande-a já, por email, por WhatsApp ou copiada"} para onde quiser.`
              : "O contrato está em preparação, à cabeça da lista dos Contratos. Cada titular recebe a sua ligação para "
                + "dar os dados que o contrato pede: mande-a já, por email, por WhatsApp ou copiada para onde quiser."}
          </p>
        )}
      </div>
      {fora ? (
        <Nota tom="aviso">
          {assinado
            ? "Este contrato já foi marcado como assinado noutro sítio, e os convites já não são precisos. A ficha diz o que aconteceu."
            : "Este contrato em preparação já não está aqui: foi apagado noutro sítio."}
        </Nota>
      ) : (
        <>
          {/* Viva desde o princípio, para cada frase se ouvir quando muda. */}
          <div ref={frase} role="status" className="percurso__feito">
            {feito && (
              <p className="percurso__frase">
                <Icone nome="info" tamanho={16} />
                <span>{feito}</span>
              </p>
            )}
          </div>
          {empresa && (
            <div className="percurso__empresa">
              <p className="percurso__texto">
                <strong>Arrenda: </strong>
                {empresa.firma}
              </p>
              <LigacaoDaEmpresa empresa={empresa} assinatura={denominacao} aoDizer={setFeito} para={doQueSeArrenda(onde)} />
            </div>
          )}
          <ConvitesDosTitulares
            linha={{ ...onde, rascunho }}
            denominacao={denominacao}
            hoje={hoje}
            aoDizer={setFeito}
            comEstado={false}
          />
          <Nota>
            A app não envia nada sozinha: o email abre-se no seu programa de correio e a mensagem no WhatsApp, já
            escritos, e é de lá que seguem. O estado de cada convite segue-se na ficha do contrato: muda sozinho
            quando a pessoa abre a ligação e quando confirma os dados.
          </Nota>
          <NotaDaLigacaoNesteComputador />
        </>
      )}
    </div>
  );
}

/** O que acontece à caução, no fim da frase "Assinado, fica a renovar o
 *  contrato de … a …", pela regra que decide (`caucaoPassaParaARenovacao`), e
 *  com a razão certa quando não passa. */
function fraseDaCaucaoNaRenovacao(
  anterior: Pick<Contrato, "caucao" | "caucaoRecebidaEm" | "caucaoDevolvida" | "liquidacao" | "terminaEm">,
  nova: number,
): string {
  if (caucaoPassaParaARenovacao(anterior, nova)) return ", e a caução passa do anterior para este.";
  const cent = (v: number) => Math.round(v * 100);
  const daNova = cent(nova) > 0 ? ", e a deste regista-se recebida quando entrar" : "";
  if (cent(anterior.caucao) === 0) return cent(nova) > 0 ? `. O anterior não tinha caução${daNova}.` : ".";
  if (anterior.liquidacao || anterior.caucaoDevolvida) {
    return `. A caução do anterior já foi liquidada ou devolvida, e não passa para este${daNova}.`;
  }
  const porque = !anterior.caucaoRecebidaEm
    ? "não está registada como recebida"
    : anterior.terminaEm !== undefined
      ? "o anterior tem a cessação registada"
      : cent(nova) > cent(anterior.caucao) ? "a deste é maior" : "a deste é menor";
  return `. A caução do anterior não passa para este (${porque}): o anterior liquida-se na ficha dele${daNova}.`;
}
