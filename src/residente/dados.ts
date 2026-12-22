import { useMemo } from "react";
import type { Contrato, EntidadeGestora, Mensagem, Reserva, Rubricas } from "../dados/seed";
import {
  chegouAVigorar, contratoActualDe, eTitular, estadoDaCaucao, fimEfectivo, fonteDoRegulamento, reservaveis,
  retidoSobreARenda, situacaoDoContrato, temProvisaoDeConsumos, totalMensal, vencimentoDe, vigoraEm,
} from "../dados/seed";
import { caucaoPassouNaRenovacao, contasDaCaucao, rendasNaLiquidacao } from "../contratos/caucao";
import { anoMesDe, euros, isoEmLisboa, isoLocal, nomeDoMes } from "../lib/formato";
import { useSessao } from "../auth/sessao";
import { AUTOR_GESTAO, dadosDePagamento, proprietariosDe } from "../dados/seed";
import { entidadeDaGestora, quemFalaPelaGestao, useGestora } from "../organizacao/gestora";
import { useFaturas } from "../faturas/loja";
import { useContratos } from "../contratos/loja";
import { comOsAssinadosDoSeed, useContratacao } from "../contratacao/loja";
import { eImportado, idDoDocumentoDoImportado, idDoImportadoDoContrato } from "../contratacao/importados";
import { useCasas } from "../casas/loja";
import { useOcorrencias } from "./ocorrencias";
import { comOsVizinhos, useVizinhos } from "./vizinhos";
import { contratoDoResidente } from "./contratoDoResidente";
import { useMensagens } from "./conversa";
import { useDaCasa } from "./daCasa";
import { useInstrucoes } from "../instrucoes/loja";
import { doMaisRecente } from "../gestao/avisos";
import { familiaDe } from "../gestao/codigos";
import { diaSeguinte } from "../gestao/quartos";
import { useReservas } from "../reservas/loja";
import { useOrganizacao } from "../organizacao/loja";
import { comARegraDoDia8, comValor } from "../pagamentos/regra";
import { useMarcasDosPagamentos } from "../pagamentos/loja";
import { idDoDocumentoDoRascunho, idDoRascunhoDoContrato } from "../contratacao/rascunhos";
import { dadosDoDocumentoDoRascunho } from "../contratacao/dadosDoDocumento";
import { nomeDoFicheiroDoContrato } from "../contratacao/pdf";
import type { ContratoParaPdf } from "../contratacao/pdf";
import { consumoAnualDaCasa } from "../dados/consumoAnual";
import { acertosDasRendas, comOsConsumos, diaDeLisboa, lancamentosEmVigor } from "../consumos/modelo";
import { useMesesDeConsumos } from "../consumos/loja";
import { chaveDaMarca } from "../pagamentos/regra";
import { fraseDoDestinoDoResidente, fraseDosDestinos, juntarDestinos, limitesDaCasa, mesesDoResidente } from "./consumos";
import { diasDoMesCalendario } from "../dados/contaDoMes";
import { historicoDeReservas } from "../dados/historico";
import { UMA_HORA, procuraDaCasa } from "../dados/utilizacao";
import { eventosDe, perguntaDaSemana, receitasDaSemana, tempoPorLocalidade } from "../dados/comunidade";

/** Em que ponto está, hoje, o contrato de quem vê. Quem já saiu continua a
 *  poder entrar — as rendas que pagou e os recibos são dele —, mas não vê o
 *  que é de quem lá mora agora.
 *
 *  Não há "sem contrato": quem não tem contrato nenhum não tem casa, e a
 *  camada devolve `null` em vez de uma casa inventada. */
export type Situacao = "emVigor" | "porComecar" | "terminado";

/** Tudo o que o residente pode ver, e nada mais.
 *
 *  Todas as páginas do lado do inquilino leem por aqui. A regra entra agora,
 *  com dados de exemplo, e não quando o Supabase chegar: se as páginas se
 *  habituarem a importar o seed inteiro, mais cedo ou mais tarde uma delas
 *  mostra a renda do vizinho, e o mau hábito custa mais a tirar do que o
 *  código. Nunca devolve rendas, contratos nem contactos de terceiros.
 *
 *  **E tudo o que é "da casa" é desta casa.** Com gente no Lavradio e no
 *  Seixal, uma lista lida inteira deixa de ser inofensiva: os contratos todos
 *  como "quem mora aqui" punham o Lavradio a reservar a cozinha do Barreiro.
 *
 *  **O caminho é sempre o mesmo: pessoa, contrato, unidade, casa.** A pessoa
 *  não guarda onde mora; o contrato dela é que o diz, por `contratoActualDe`.
 *  Quem não tem contrato nenhum não tem casa, e a camada devolve `null` — é
 *  convidado pelo gestor quando há contrato, e até lá não há nada para ver.
 *
 *  **As pessoas, os contratos e os documentos são os da junção**
 *  (`comOsAssinadosDoSeed`), e não as listas do seed: um contrato assinado pelo
 *  percurso da contratação conta aqui como os outros — quem o assinou entra,
 *  vê a casa, e é vizinho de quem lá mora —, e a utilização da casa conta-se
 *  com os mesmos contratos que a gestão usa. **E as casas, as unidades, os
 *  espaços e os proprietários também**, desde 12 de outubro de 2026: os da loja
 *  das casas (`casas/loja.ts`), com o que a gestão criou e mudou neste browser —
 *  um espaço novo aparece nas Reservas, um apagado sai, e a casa nova de quem lá
 *  assinou é a casa dele. **E os contratos importados**, desde o mesmo dia:
 *  quem está num contrato que a gestão importou entra e vê a casa como quem
 *  assinou pela app. Desde a fase 3 da passagem ao servidor, uns e outros são
 *  contratos da base, e chegam na loja dos contratos. **E o recheio-tipo e o tarifário** da loja
 *  da organização (`organizacao/loja.ts`), que o regulamento da casa escreve:
 *  os que a gestão mudou nas Definições, como a gestão e a ligação os lêem.
 *  Subscreve as quatro lojas, como a gestão: o que muda noutro separador chega
 *  sem recarregar. */
export function useResidente() {
  const { utilizador } = useSessao();
  const contratacao = useContratacao();
  const dasCasas = useCasas();
  const organizacao = useOrganizacao();
  const marcas = useMarcasDosPagamentos();
  const dosContratos = useContratos();
  const ocorrenciasDaBase = useOcorrencias();
  const reservas = useReservas();
  const vizinhos = useVizinhos();
  const mensagens = useMensagens();
  const { avisos, codigos } = useDaCasa();
  const instrucoes = useInstrucoes();
  const faturas = useFaturas();
  const gestora = useGestora();
  const dosMeses = useMesesDeConsumos();

  return useMemo(() => {
    if (!utilizador || utilizador.papel !== "inquilino") return null;

    /* Os pagamentos e os recibos que se registaram, da base, como os contratos e
       as pessoas (`contratos/loja.ts`). */
    const { pagamentos, recibos } = dosContratos;
    const {
      contratos: assinados, inquilinos: pessoasDaBase, documentos, casas, unidades, zonas, proprietarios,
    } = comOsAssinadosDoSeed(dasCasas, dosContratos);
    /* Os mesmos contratos e pagamentos que a gestão conta: a regra do dia 8,
       com as marcas e as rendas abatidas na caução (`gestao/dados.ts`,
       `fonteDaGestao`). E os vizinhos, que um inquilino com a sua conta não lê
       da base: só o nome próprio, a fotografia, o quarto e as datas
       (`residente/vizinhos.ts`). */
    const juntos = comOsVizinhos(pessoasDaBase, assinados, vizinhos);
    const { inquilinos } = juntos;
    /* Com os lançamentos do excedente que a base fechou (`Contrato.consumos`), que
       a caução e a dívida de consumos lêem, como na gestão. O residente lê os dos
       seus contratos; os dos vizinhos não lhe chegam. */
    const contratos = comOsConsumos(juntos.contratos, dosMeses);
    /* O excedente que entra em cada mensalidade (decisão 12): a regra do dia 8
       soma-o, como na gestão. */
    const acertos = acertosDasRendas(lancamentosEmVigor(dosMeses));

    /* Pelo email, sem contar maiúsculas nem espaços, como a base compara: o da
       conta vem do Supabase em minúsculas, e o do inquilino como a gestão o
       escreveu. */
    const doUtilizador = utilizador.email.trim().toLowerCase();
    const inquilino = inquilinos.find((i) => i.email.trim().toLowerCase() === doUtilizador);
    if (!inquilino) return null;

    /* O dia de hoje em hora local. Pelo `toISOString()` era o de Greenwich, e
       entre a meia-noite e a uma da manhã de Lisboa ainda era ontem. */
    const agora = new Date();
    const hoje = isoLocal(agora).slice(0, 10);
    const hojeEmLisboa = isoEmLisboa(agora).slice(0, 10);

    /* Quem já entregou as chaves de uma casa e mora noutra, com o contrato
       antigo ainda a correr até ao dia de efeito, vê a casa onde mora
       (`contratoDoResidente`, que a caixa de entrada da gestão também lê). Na
       mesma casa (quem muda de quarto) fica o de sempre, e os acessos contam-se
       sobre os dois. */
    const casaDe = (x: (typeof contratos)[number]) => unidades.find((u) => u.id === x.unidadeId)?.casaId;
    const contrato = contratoDoResidente(inquilino.id, contratos, casaDe, agora);
    const unidade = contrato && unidades.find((u) => u.id === contrato.unidadeId);
    const casa = unidade && casas.find((c) => c.id === unidade.casaId);
    if (!contrato || !unidade || !casa) return null;

    /* Em que ponto está esse contrato hoje. É o que separa o que é de quem
       mora — os códigos da porta, as reservas, as conversas com os vizinhos, o
       mês corrente das rendas — do que continua a ser de quem ainda não entrou
       ou já saiu, que é só o que é seu. Pela mesma função da gestão, que conta
       pelo fim efectivo: quem saiu antes do prazo já saiu, e um contrato que
       não chegou a vigorar acabou sem nunca ter começado. */
    const situacao: Situacao = situacaoDoContrato(contrato, agora);

    /* Os contratos das unidades desta casa. Tudo o que pergunta "quem mora
       aqui" pergunta-o a esta lista, e nunca a `contratos` inteiro. */
    const unidadesDaCasa = unidades.filter((u) => u.casaId === casa.id);
    const idsDasUnidades = new Set(unidadesDaCasa.map((u) => u.id));
    const contratosDaCasa = contratos.filter((c) => idsDasUnidades.has(c.unidadeId));

    /* O nome que distingue alguém dentro da casa: o do quarto, numa casa por
       quartos. Numa casa inteira não distingue ninguém — os titulares moram
       todos na mesma unidade —, e por isso fica vazio em vez de repetir "Casa
       inteira" debaixo de cada nome. */
    const quartoDe = (unidadeId?: string) => {
      const u = unidadesDaCasa.find((x) => x.id === unidadeId);
      return u?.tipo === "quarto" ? u.nome : "";
    };

    /* Água e luz pela gestão: há provisão, plafond, facturas e acerto. Sem
       provisão estão em nome de quem lá mora, e nada disso existe aqui. */
    const pagaConsumos = temProvisaoDeConsumos(contrato);

    /* Os espaços e equipamentos comuns da casa, todos; e, deles, os que se
       reservam, que são os únicos que as reservas, a utilização e o menu
       conhecem. Uma casa de banho de serviço ou um estendal à janela existem e
       o regulamento nomeia-os, mas não se marcam. */
    const espacosDaCasa = zonas.filter((z) => z.casaId === casa.id);
    const zonasDaCasa = reservaveis(espacosDaCasa);
    const idsDasZonas = new Set(zonasDaCasa.map((z) => z.id));

    /* Se uma mensagem do grupo cabe na janela do contrato. Uma regra só para
       as duas origens — o seed e o que se escreve nesta visita —, porque a
       segunda chegava ao Grupo filtrada só pela casa, e quem ainda não tinha
       entrado lia o que os vizinhos escreviam hoje.
       O dia é o local: o seed guarda as horas sem fuso, e o que se escreve na
       visita vem do `toISOString()`, em Greenwich. */
    const noContrato = (m: Pick<Mensagem, "casaId" | "enviada">) => {
      if (m.casaId !== casa.id) return false;
      const dia = isoLocal(new Date(m.enviada)).slice(0, 10);
      return vigoraEm(contrato, dia);
    };

    /* As marcações que alimentam os dois apuramentos: as de sempre, mais o
       histórico gerado. Montada uma vez e reutilizada, porque são duzentas e
       cinquenta linhas e não há razão para as construir duas vezes. */
    const paraApurar = [
      ...historicoDeReservas(zonasDaCasa, contratosDaCasa, reservas),
      ...reservas.filter((r) => idsDasZonas.has(r.zonaId)),
    ];

    /* O contrato que tem os papéis. Numa renovação por aditamento
       (`aditamentoEm`, caderno dos alertas legais, decisão 2) é o de que ela vem,
       subindo enquanto houver aditamento: o documento é esse contrato e o
       aditamento, assinado fora da app, e a renovação não tem documento seu nem
       PDF dos modelos. Nos outros, o próprio. */
    let comOsPapeis = contrato;
    for (const vistos = new Set([contrato.id]); comOsPapeis.aditamentoEm && comOsPapeis.renovaDe;) {
      const anterior = contratos.find((x) => x.id === comOsPapeis.renovaDe);
      if (!anterior || vistos.has(anterior.id)) break;
      vistos.add(anterior.id);
      comOsPapeis = anterior;
    }
    /* O rascunho de onde saiu o contrato, quando saiu do percurso da
       contratação: é dele que se escreve o PDF, com os dados que cada titular
       confirmou, como na ficha do contrato da gestão. Os do seed não têm. */
    const idDoRascunho = idDoRascunhoDoContrato(comOsPapeis.id);
    const origem = idDoRascunho
      ? contratacao.rascunhos.find((x) => x.id === idDoRascunho && x.assinadoEm)
      : undefined;
    /* A gestora da organização onde mora (`organizacao/gestora.ts`), como a
       vista da gestão a lê: a do contrato e a do regulamento. */
    const entidadeGestora: EntidadeGestora = entidadeDaGestora(gestora);
    /* Quem fala pela gestão no Grupo: o nome que a gestora escreveu nas
       Definições, ou o comercial. */
    const nomeDaGestao = quemFalaPelaGestao(gestora);

    /* O que o regulamento desta casa lê, montado como a gestão e a página
       pública o montam, com o recheio e o tarifário da organização em uso. Vai
       para o cartão dos Documentos e para o anexo do contrato em PDF: uma
       fonte só, para os dois não poderem discordar. */
    const regulamento = fonteDoRegulamento(
      casa, zonas, organizacao, entidadeGestora, dadosDePagamento.diaDeVencimento,
    );
    /* A renovação já assinada deste contrato, que chega a vigorar: é nela que
       a pessoa continua depois do prazo, e a caução passa para ela. */
    const renovacao = contratos.find((x) => x.renovaDe === contrato.id && eTitular(x, inquilino.id) && chegouAVigorar(x))
      ?? null;
    /* Os contratos desta pessoa nesta casa que chegaram a vigorar: quem muda de
       quarto tem dois ao mesmo tempo, o do quarto antigo (que pode ter já as
       chaves entregues) e o do novo. */
    const naCasa = contratos.filter((x) => eTitular(x, inquilino.id) && chegouAVigorar(x)
      && unidades.find((u) => u.id === x.unidadeId)?.casaId === casa.id);
    /* As facturas que se lêem, como a base decide (decisão 4 do caderno da vida
       da casa, e decisão 16 do das contas do excedente,
       `privado.meses_do_meu_tempo`): as da casa toda a quem tem nela um contrato em
       vigor ou por começar; a quem já saiu, as que tocam um mês do seu tempo, para
       a conta desse mês ser a mesma. Repete-se aqui para o "Ver a app como", que lê
       com a sessão da gestão. */
    const faturasDaCasa = faturas.filter((f) => f.casaId === casa.id);
    const moraOuVaiMorar = naCasa.some((x) => fimEfectivo(x) >= hojeEmLisboa);
    const faturasQueLe = moraOuVaiMorar
      ? faturasDaCasa
      : faturasDaCasa.filter((f) => naCasa.some((x) => f.inicio <= diasDoMesCalendario(fimEfectivo(x).slice(0, 7)).fim
        && f.fim >= `${x.inicio.slice(0, 7)}-01`));
    /* Os meses de consumos da casa, como a base os dá (decisão 16): o total e o
       limite da casa, e os lançamentos dos meus contratos nos fechados. */
    const meses = !pagaConsumos ? [] : mesesDoResidente({
      casaId: casa.id,
      dados: dosMeses,
      faturas: faturasQueLe,
      meus: naCasa,
      quartoDe: (id) => {
        const u = unidades.find((x) => x.id === naCasa.find((c) => c.id === id)?.unidadeId);
        return u?.tipo === "quarto" ? u.nome : "Casa inteira";
      },
      soDoMeuTempo: !moraOuVaiMorar,
      hoje: hojeEmLisboa,
      diaDeVencimento: dadosDePagamento.diaDeVencimento,
    });
    /* Os que dão os códigos hoje, como a base conta
       (`privado.unidades_com_codigos_hoje`, no dia de Lisboa): em vigor e sem as
       chaves entregues. Os códigos de um quarto são de quem tem contrato nele. */
    const entregou = (x: typeof contrato) => Boolean(x.saida?.chavesEm && x.saida.chavesEm <= hojeEmLisboa);
    const comCodigos = naCasa.filter((x) => vigoraEm(x, hojeEmLisboa) && !entregou(x));
    const entregouAsChaves = comCodigos.length === 0 && naCasa.some((x) => vigoraEm(x, hojeEmLisboa) && entregou(x));
    /* Desde quando mora nesta casa sem interrupção: para trás pelos contratos
       dela na casa que se sobrepõem ou se seguem sem um dia de intervalo (uma
       renovação, o quarto antigo de quem mudou). */
    let moraDesde = contrato.inicio;
    for (let mudou = true; mudou;) {
      mudou = false;
      for (const x of naCasa) {
        if (x.inicio < moraDesde && diaSeguinte(fimEfectivo(x)) >= moraDesde) {
          moraDesde = x.inicio;
          mudou = true;
        }
      }
    }
    const titularesDoContrato = contrato.titulares
      .map((id) => inquilinos.find((i) => i.id === id))
      .filter((i): i is NonNullable<typeof i> => Boolean(i));

    return {
      inquilino,
      /** Quem fala pela gestão, no Grupo e nas conversas à parte. */
      nomeDaGestao,
      /** O que o contrato arrenda: um quarto, ou a casa inteira. */
      unidade,
      casa,
      contrato,
      /** Se o contrato é da casa toda. Está aqui para os textos — "Casa inteira
       *  · Moita T2" em vez de "Quarto" —, e não para decidir o que se mostra:
       *  isso decide-se pelo que a casa tem (`zonas`, `pagaConsumos`), e é o
       *  que `destinosDoResidente` faz com o menu. */
      eCasaInteira: unidade.tipo === "casa",
      /** Quem mais assina este contrato, pela ordem do contrato. Vazio num
       *  quarto; o resto do casal ou da família numa casa inteira. Só o nome:
       *  os contactos de uma pessoa são dela, mesmo para quem assina ao lado. */
      outrosTitulares: contrato.titulares
        .filter((id) => id !== inquilino.id)
        .map((id) => inquilinos.find((i) => i.id === id))
        .filter((i): i is NonNullable<typeof i> => Boolean(i))
        .map((i) => ({ id: i.id, nome: i.nome })),
      /** Se a água e a luz passam pela gestão. Com provisão há plafond,
       *  facturas e acerto, e há a página dos Consumos; sem ela, nada disso. */
      pagaConsumos,
      situacao,
      /** Só quem mora marca espaços. Quem ainda não entrou vê as marcações da
       *  casa onde vai morar; quem saiu vê-as e não marca nada numa casa que
       *  já não é a sua. */
      podeReservar: situacao === "emVigor",
      /** Se mora nesta casa num dia ("AAAA-MM-DD"): algum contrato seu numa
       *  unidade dela vigora nesse dia, pelo fim efectivo. É a pergunta que a
       *  base faz ao marcar (`marcar_reserva`: "Nesse dia já não mora na
       *  casa."), e por isso conta qualquer contrato da pessoa na casa, e não só
       *  o de agora: com uma renovação, ou outro quarto na mesma casa, os dias
       *  dela também são seus. A folha de reservar e as regras de
       *  `dados/zonas.ts` recebem-na sempre, como os fechos: um dia depois da
       *  saída não se oferece. */
      moraNoDia: (dia: string) => contratosDaCasa.some((c) => eTitular(c, inquilino.id) && vigoraEm(c, dia)),
      /** O contrato que renova este, já assinado, quando chega a vigorar: é nele
       *  que a pessoa continua depois do fim do prazo, e é por ele que se conta a
       *  saída ("Sair da casa"). Uma renovação revogada antes de começar não
       *  conta, e o contrato acaba no prazo, como se não a houvesse. `null` sem
       *  renovação. */
      renovacao,
      pagamentos: comARegraDoDia8(contratos.filter((c) => c.id === contrato.id), pagamentos, marcas, hoje, dadosDePagamento.diaDeVencimento, acertos)
        .filter((p) => p.contratoId === contrato.id)
        .sort((a, b) => b.mes.localeCompare(a.mes)),
      /** Os pagamentos de todos os contratos da pessoa nesta casa (o do quarto
       *  antigo e o do novo, numa mudança de quarto), com a mesma regra: é por
       *  eles que o próximo pagamento se procura (`proximaObrigacao`), que o mês
       *  por pagar pode ser de outro contrato que não o de hoje. */
      pagamentosNaCasa: comARegraDoDia8(naCasa, pagamentos, marcas, hoje, dadosDePagamento.diaDeVencimento, acertos)
        .filter((p) => naCasa.some((x) => x.id === p.contratoId)),
      /** A caução deste contrato, para as Rendas (caderno do terminar e
       *  renovar, secção 6): onde está hoje (`estadoDaCaucao`), as contas da
       *  liquidação depois da saída (`contasDaCaucao`, `null` antes dela), e o
       *  dia em que passou do contrato que este renova, quando passou — então
       *  não entrou dinheiro nenhum, e o "recebida" é esse dia. E, do outro
       *  lado, o dia em que passa para a renovação já assinada (`passaEm`): até
       *  lá a caução não se devolve, nem se liquida. */
      caucao: (() => {
        const renovado = contrato.renovaDe ? contratos.find((c) => c.id === contrato.renovaDe) : undefined;
        const passou = Boolean(renovado && caucaoPassouNaRenovacao(renovado, contrato));
        return {
          estado: estadoDaCaucao(contrato, agora),
          contas: contasDaCaucao(contrato),
          passouEm: passou ? contrato.inicio : null,
          passaEm: renovacao && caucaoPassouNaRenovacao(contrato, renovacao) ? renovacao.inicio : null,
        };
      })(),
      /** Os recibos de renda deste contrato, do mais recente para o mais
       *  antigo. São do contrato e não do mês: um deles pode cobrir meio ano. */
      recibos: recibos
        .filter((rec) => rec.contratoId === contrato.id)
        .sort((a, b) => b.fim.localeCompare(a.fim)),
      /** Para onde vai a renda: a conta do senhorio desta casa, o IBAN e o
       *  titular como o banco o mostra. É da casa e não da organização desde 7
       *  de outubro de 2026 — a renda paga-se sempre ao proprietário, e a
       *  gestora não a pode receber —, e por isso dois residentes de casas
       *  diferentes pagam para contas diferentes. Só a conta: quem é o
       *  proprietário e como se contacta não passa por aqui. */
      contaDaRenda: casa.contaDaRenda,
      /** O dia em que a renda vence e as regras da mora. Estas são da
       *  organização e iguais para todos, mas passam por aqui como tudo o
       *  resto: as páginas leem de um sítio só. */
      regrasDePagamento: dadosDePagamento,
      /** Os meses de consumos da casa, do mais recente para trás (decisão 16 do
       *  caderno das contas do excedente): de cada um, o total facturado e o
       *  limite da casa, fechado ou não, as facturas, e, num fechado, o que os
       *  contratos desta pessoa pagam a mais e para onde vai. As facturas são da
       *  casa e vêem-se todas enquanto se mora nela ou se vai morar (quem paga um
       *  excedente tem direito a ver de onde ele veio), e as do seu tempo depois
       *  de sair; a parte dos vizinhos nunca.
       *
       *  Vazio a quem não paga provisão: não tem limite, e um acerto contra um
       *  limite que não existe é a factura inteira a fingir de excedente. */
      meses,
      /** O excedente que os lançamentos põem em cada mensalidade, pela chave do
       *  contrato e do mês da renda (`chaveDaMarca`): o próximo pagamento lê-o
       *  num mês que ainda não tem registo. */
      acertosDasRendas: acertos,
      /** Os documentos que pode abrir: os do contrato dele e os da casa onde
       *  mora. Nunca os de outro contrato — um contrato é entre duas partes, e
       *  o do vizinho não tem nenhuma delas em comum com quem está a ver. Numa
       *  renovação por aditamento, também os do contrato que ela continua, que
       *  é o mesmo contrato e é onde os papéis estão (`contratoComOsPapeis`). */
      documentos: documentos.filter(
        (d) => d.contratoId === contrato.id || d.contratoId === comOsPapeis.id || d.casaId === casa.id,
      ),
      /** O contrato que tem os papéis: o próprio, ou, numa renovação por
       *  aditamento, o de que ela vem. É por ele que os Documentos abrem o
       *  assinado ou o ficheiro importado. */
      contratoComOsPapeis: comOsPapeis,
      /** Se o contrato é a renovação automática do anterior, registada na ficha
       *  (a regra de `eRenovacaoAutomatica`, dos alertas legais): renovou-se pela
       *  cláusula dele, sem aditamento. */
      renovacaoAutomatica: Boolean(contrato.aditamentoEm && contrato.renovaDe
        && contratos.find((x) => x.id === contrato.renovaDe)?.renovaAutomaticamente),
      /** O contrato em PDF, para o documento dele que não tem ficheiro: o
       *  "Contrato de arrendamento" de um contrato assinado pelo percurso da
       *  contratação, cujo exemplar assinado se guarda só no browser onde a
       *  gestão o juntou (`lib/documentos.ts`). Os Documentos abrem esse
       *  assinado, se estiver guardado aqui, e senão este PDF, gerado dos
       *  dados do rascunho de onde o contrato saiu. `null` num contrato do
       *  seed, cujos documentos têm ficheiro.
       *
       *  Traz os dados dos proprietários e dos outros titulares, que a regra
       *  de cima não deixa sair: são as partes do contrato que esta pessoa
       *  assinou, e estão escritos no papel que ela tem.
       *
       *  **`null` num contrato com uma empresa arrendatária**: o residente não
       *  lê a tabela das empresas (só a firma, e nunca o NIPC, a sede, quem a
       *  representa nem os contactos), e o PDF gerado sairia com essas faltas
       *  escritas no sítio delas, como se o contrato estivesse incompleto. O
       *  que ele assinou foi a declaração do regulamento, no fim do contrato que
       *  a empresa assinou: vê o assinado, o ficheiro que a gestão juntou, pelo
       *  `contratoSoAssinado`. */
      contratoEmPdf: origem && !origem.empresaId
        ? {
          /** O documento que este PDF abre, nos `documentos`. */
          documentoId: idDoDocumentoDoRascunho(origem.id),
          pdf: {
            dados: dadosDoDocumentoDoRascunho(
              { rascunho: origem, unidade, casa, proprietarios: proprietariosDe(casa, proprietarios) },
              entidadeGestora,
            ),
            nome: nomeDoFicheiroDoContrato({ unidade, casa, titulares: titularesDoContrato }),
            /* O regulamento da casa, que vai anexo a todos os contratos. */
            regulamento,
          } satisfies ContratoParaPdf,
        }
        : null,
      /** O contrato com uma empresa arrendatária que saiu do percurso, para o
       *  documento dele: abre-se só o assinado, o ficheiro que a gestão juntou
       *  ao marcá-lo (`lerAssinadoDoContrato`, pelo id do contrato que tem os
       *  papéis), e nunca o PDF gerado, pela razão do `contratoEmPdf`. Sem o
       *  ficheiro, o cartão não abre nada. `null` sem empresa, ou num contrato
       *  que não saiu de um rascunho. */
      contratoSoAssinado: origem?.empresaId
        ? {
          /** O documento que abre o assinado, nos `documentos`. */
          documentoId: idDoDocumentoDoRascunho(origem.id),
          /** O nome com que o separador se abre e o ficheiro se descarrega. O
           *  residente não sabe a firma por aqui, e o nome fica com os titulares. */
          nome: nomeDoFicheiroDoContrato({ unidade, casa, titulares: titularesDoContrato }),
        }
        : null,
      /** O contrato importado, para o documento dele: o "Contrato de
       *  arrendamento" de um contrato que a gestão importou já assinado, cujo
       *  ficheiro está no armazenamento de ficheiros (`lib/documentos.ts`). Os
       *  Documentos abrem esse ficheiro (`ficheiroDoContratoImportado`), e só
       *  ele: **nunca o PDF dos modelos**, que não escreveram este contrato.
       *  Sem o ficheiro à mão, o cartão não abre nada — que é a verdade. `null`
       *  num contrato que não foi importado. */
      contratoImportado: eImportado(comOsPapeis) && idDoImportadoDoContrato(comOsPapeis.id)
        ? {
          /** O documento que abre o ficheiro, nos `documentos`. */
          documentoId: idDoDocumentoDoImportado(idDoImportadoDoContrato(comOsPapeis.id) ?? ""),
          /** O nome com que o separador se abre e o ficheiro se descarrega. */
          nome: nomeDoFicheiroDoContrato({ unidade, casa, titulares: titularesDoContrato }),
        }
        : null,
      /** A conversa da casa, do início do contrato desta pessoa para a frente.
       *
       *  **Quem chega não lê o que veio antes**, e é a regra que separa isto de
       *  um grupo de WhatsApp: lá, quem entra hoje lê dois anos de casa alheia —
       *  queixas, contas, desentendimentos, fotografias de quem já saiu. Aqui a
       *  conversa começa no dia em que se assinou.
       *
       *  **E quem sai não lê o que veio depois.** A conversa acaba no último
       *  dia do contrato, que é a promessa do tipo `Mensagem`: as mensagens
       *  ficam, o acesso não. Sem este limite, um ex-inquilino continuava a
       *  ler a casa de onde saiu.
       *  Numa casa inteira, o grupo é a conversa dos titulares com a gestão. */
      conversa: mensagens
        .filter((m) => !m.para && (noContrato(m) || (m.casaId === casa.id && m.autorId === inquilino.id)))
        .sort((a, b) => a.enviada.localeCompare(b.enviada)),
      /** A mesma janela, para as mensagens do grupo escritas nesta visita. */
      noContrato,
      /** Quem está na conversa, e com quem se pode falar à parte.
       *
       *  Os titulares dos contratos vivos hoje, mais a gestão. Um contrato que
       *  acabou sai da lista: deixa de ver o grupo e deixa de se poder abordar
       *  em privado. E vale ao contrário: quem não mora lá hoje — já saiu, ou
       *  ainda não entrou — não aborda os que moram. Fala com a gestão, e só
       *  com ela. */
      naConversa: (() => {
        const vivos = situacao === "emVigor"
          ? contratosDaCasa.filter((c) => vigoraEm(c, hoje))
          : [];
        const gente = vivos.flatMap((c) => c.titulares.flatMap((id) => {
          const i = inquilinos.find((x) => x.id === id);
          return i ? [{
            id: i.id,
            nome: i.id === inquilino.id ? "Você" : i.nome.split(" ")[0],
            /* A linha de baixo: o quarto, para quem mora; o tratamento, para
               quem gere. É a mesma pergunta — quem é esta pessoa nesta casa —
               respondida de duas maneiras conforme o lado. Numa casa inteira
               fica vazia: o quarto não distingue ninguém. */
            abaixo: quartoDe(c.unidadeId),
            fotografia: i.fotografia,
            eu: i.id === inquilino.id,
          }] : [];
        }));
        /* A gestão vem à frente dos vizinhos, logo a seguir ao grupo. É quem se
           procura primeiro — uma avaria, uma renda, um contrato — e é a única
           fila da lista que não muda quando alguém sai da casa. */
        return [
          /* A gestão não tem fotografia no modelo, e leva o ícone de pessoa. */
          { id: AUTOR_GESTAO, nome: nomeDaGestao, abaixo: "Gestão", fotografia: undefined as string | undefined, eu: false },
          ...gente,
        ];
      })(),
      /** As conversas directas desta pessoa, e só as dela.
       *
       *  Uma directa tem exactamente duas pontas, e o filtro é essa definição
       *  escrita: ou fui eu que escrevi, ou foi para mim. Não chega aqui uma
       *  única mensagem entre outras duas pessoas, e por isso nenhuma página a
       *  jusante a pode mostrar por engano.
       *  Não começam com o contrato: uma directa só tem duas pontas, e o que se
       *  combinou com a gestão antes de entrar é da própria pessoa.
       *
       *  **A conversa com a gestão também não acaba com ele**, desde a caixa de
       *  entrada (caderno `docs/cadernos/2026-10-15-caixa-de-entrada.md`, pergunta
       *  6): a caução, o valor congelado e a dívida da saída resolvem-se semanas
       *  depois das chaves, e quem saiu, ou tem o contrato revogado antes de
       *  começar, vê o que escreve e a resposta, como a base já deixa e o Grupo
       *  promete. As conversas com os vizinhos acabam no fim efectivo, como o
       *  grupo: a base já não deixa escrever-lhes depois de um dos dois sair. */
      diretas: mensagens
        .filter((m) => Boolean(m.para) && m.casaId === casa.id
          && (m.autorId === inquilino.id || m.para === inquilino.id)
          && (m.autorId === AUTOR_GESTAO || m.para === AUTOR_GESTAO
            || m.enviada.slice(0, 10) <= fimEfectivo(contrato)))
        .sort((a, b) => a.enviada.localeCompare(b.enviada)),
      /** Os acessos que este residente pode ver.
       *
       *  Os da casa — portas, rede, serviços — são de todos. Os que têm
       *  unidade são só dela: o cacifo do Quarto 3 é do Quarto 3, e um ecrã de
       *  códigos com os cacifos de toda a gente é um molho de chaves.
       *  O filtro é aqui e não na página, pela mesma razão de sempre: um filtro
       *  numa página é um filtro que alguém tira um dia sem pensar.
       *
       *  E só a quem mora lá hoje. Um código abre uma porta: quem saiu não o
       *  leva — é exactamente o que esta lista existe para impedir —, e quem
       *  ainda não entrou recebe-o no dia em que entra. Quem já entregou as
       *  chaves deixa de os ver nesse dia, mesmo com o contrato ainda a correr
       *  até ao dia de efeito, como a base decide
       *  (`privado.unidades_com_codigos_hoje`): a gestão muda a porta depois
       *  da saída, e o código novo não é de quem saiu. */
      acessos: comCodigos.length > 0
        ? codigos.filter((c) => c.casaId === casa.id && (!c.unidadeId || comCodigos.some((x) => x.unidadeId === c.unidadeId)))
        : [],
      /** Se já entregou as chaves (a saída registada) e não tem outro contrato
       *  nesta casa que lhe dê os códigos, mesmo que o contrato ainda corra até
       *  ao dia de efeito. */
      entregouAsChaves,
      /** Os contratos da pessoa nesta casa que chegaram a começar (uma
       *  renovação, uma mudança de quarto), com os lançamentos do excedente
       *  (`consumos`): o próximo pagamento procura-se por todos eles, e a dívida
       *  de consumos soma-os. */
      contratosNaCasa: naCasa,
      /** Desde quando mora nesta casa sem interrupção: o início do contrato, ou
       *  o do primeiro de uma cadeia de renovações (o sino conta os códigos
       *  mudados depois de a pessoa entrar, e numa renovação ela já lá estava). */
      moraDesde,
      /** As instruções desta casa, da mais recente para trás. São da casa e não
       *  de quem lá mora: valem para toda a gente que entra por aquela porta,
       *  enquanto tem nela um contrato em vigor ou por começar, como a base
       *  decide (`privado.casas_com_instrucoes`); quem já saiu deixa de as ler. A
       *  regra repete-se aqui para o "Ver a app como", que lê com a sessão da
       *  gestão. */
      instrucoes: naCasa.some((x) => fimEfectivo(x) >= hojeEmLisboa)
        ? instrucoes
          .filter((i) => i.casaId === casa.id)
          .sort((a, b) => b.publicada.localeCompare(a.publicada) || a.titulo.localeCompare(b.titulo, "pt"))
        : [],
      /** Os espaços comuns que se reservam: os das Reservas, da Utilização e
       *  do menu (`destinosDoResidente`). */
      zonas: zonasDaCasa,
      /** Os espaços e equipamentos comuns todos, os que se reservam e os que
       *  não, com o que cada um é e tem. Vazio numa casa inteira. É deles que
       *  saem os sítios de uma ocorrência e de uma instrução (`locaisDaCasa`):
       *  a sala que não se marca também avaria. */
      espacosEEquipamentos: espacosDaCasa,
      /** O que o regulamento desta casa lê (`FonteDoRegulamento`), montado como
       *  a gestão e a página pública o montam: para o anexo do contrato em PDF
       *  e para o cartão dos Documentos. A ligação que se partilha sai da chave,
       *  `casa.chaveDoRegulamento` (`enderecoDoRegulamento`). */
      regulamento,
      /** Os avisos da casa que estão em vigor: sem "mostrar até", ou com ele
       *  ainda por passar. Um aviso é para quem lá está agora, e não um arquivo
       *  como a conversa. E só os do tempo deste contrato, com a regra da base
       *  (`vida_da_casa_2_avisos_revisao`), repetida aqui para o "Ver a app como"
       *  da demonstração, que lê com a sessão da gestão e recebe todos: os
       *  publicados até ao fim efectivo, em vigor depois do início, sem mudanças
       *  depois do fim (nem ao "mostrar até", `alteradoEm`), e nenhum de um
       *  contrato revogado antes de começar. O "em vigor" conta-se no dia de
       *  Lisboa, como a ficha da casa o conta na gestão. */
      avisos: avisos
        .filter((a) => a.casaId === casa.id && chegouAVigorar(contrato)
          && a.data <= fimEfectivo(contrato)
          && (!a.ate || a.ate >= contrato.inicio)
          && (!a.alteradoEm || a.alteradoEm.slice(0, 10) <= fimEfectivo(contrato))
          && (!a.ate || a.ate >= hojeEmLisboa))
        .sort(doMaisRecente),
      /** O que levantei à gestão, e só o que levantei eu.
       *
       *  Uma ocorrência é uma conversa entre quem a escreve e quem gere a
       *  casa, e há de tudo lá dentro: uma queixa de ruído nomeia um vizinho,
       *  uma avaria no quarto diz o que lá está. Nada disso é de quem mora ao
       *  lado. Se um dia fizer sentido mostrar as da casa — para não se
       *  reportar duas vezes a mesma avaria — será uma lista diferente, com
       *  outra regra, e não esta com o filtro tirado. */
      ocorrencias: ocorrenciasDaBase
        .filter((o) => o.autorId === inquilino.id)
        .sort((a, b) => b.criada.localeCompare(a.criada)),
      /** As reservas da casa toda: as horas ocupadas mostram quem reservou. */
      reservasDaCasa: reservas.filter((r) => idsDasZonas.has(r.zonaId)),
      /** A procura dos espaços comuns, nas últimas oito semanas.
       *
       *  Sai daqui **já somada**: intervalos de duas horas e fracções de tempo
       *  aberto, e mais nada. Nenhum `inquilinoId` chega à página, e por isso
       *  nenhuma página a jusante pode dizer quem reservou o quê — nem por
       *  engano, nem por um filtro que alguém tire um dia sem pensar. É a regra
       *  do cabeçalho deste ficheiro, um degrau mais apertada: aqui os dados
       *  são de oito semanas e não de uma tarde.
       *
       *  O histórico vive noutro ficheiro e não entra em `reservasDaCasa`: a
       *  folha de marcação percorre esse array a cada toque no passo da hora, e
       *  vinte vezes mais linhas por causa de uma página de consulta era o pior
       *  negócio que há. */
      procura: procuraDaCasa(zonasDaCasa, paraApurar, undefined, undefined, UMA_HORA),
      /** O que a casa gastou em água, luz e gás, mês a mês, no ano corrente.
       *  É da casa e não de quem lá mora: as facturas são visíveis a todos os
       *  residentes (a quem saiu, as do seu tempo), e o que aqui sai já vem
       *  somado por mês.
       *  Numa casa sem provisão o plafond é zero e os meses vêm vazios: quem o
       *  desenha pergunta antes a `pagaConsumos`, e não divide por ele. */
      consumoAnual: consumoAnualDaCasa(casa.id, faturasQueLe, unidades, agora, contratos, limitesDaCasa(meses)),
      /* Só as de espaços que ainda existem: um apagado na ficha da casa leva as
         reservas dele para fora de todas as listas. */
      minhasReservas: reservas.filter((r) => r.inquilinoId === inquilino.id && zonas.some((z) => z.id === r.zonaId)),
      /* O que faz a casa: o tempo e os eventos vêm da localidade, o
         pensamento e as receitas do dia, iguais para todos os residentes. */
      tempo: tempoPorLocalidade[casa.localidade],
      pergunta: perguntaDaSemana(),
      eventos: eventosDe(casa.concelho),
      receitas: receitasDaSemana(),

      /** Quem reservou e de que quarto.
       *
       *  Numa casa arrendada por quartos, o quarto é metade da identificação:
       *  é assim que as pessoas se referem umas às outras e é o que resolve
       *  dois nomes parecidos. Continua a não sair daqui renda, contrato nem
       *  contacto de ninguém — só o nome próprio e o quarto.
       *
       *  O quarto sai do contrato da pessoa **nesta casa**, e não de um campo
       *  da pessoa. Numa casa inteira vem vazio, como na conversa. */
      vizinho: (id: string) => {
        const eu = id === inquilino.id;
        const pessoa = inquilinos.find((i) => i.id === id);
        const contratoDele = pessoa && contratoActualDe(pessoa.id, contratosDaCasa, agora);
        return {
          eu,
          nome: eu ? "Você" : (pessoa?.nome.split(" ")[0] ?? "Alguém"),
          iniciais: (pessoa?.nome ?? "?")
            .split(/\s+/)
            .map((parte) => parte[0])
            .slice(0, 2)
            .join("")
            .toUpperCase(),
          quarto: quartoDe(contratoDele?.unidadeId),
        };
      },
    };
  }, [
    utilizador, contratacao, dasCasas, organizacao, marcas, dosContratos, ocorrenciasDaBase, reservas,
    vizinhos, mensagens, avisos, codigos, instrucoes, faturas, gestora, dosMeses,
  ]);
}

/** O que há de novo para um residente: avisos da casa, respostas da gestão às
 *  suas ocorrências e códigos de acesso novos ou mudados (sem o valor), dos
 *  últimos sete dias.
 *
 *  Não é "por ler" — não há estado de lido em lado nenhum, e inventar um que
 *  nunca se apaga era pior do que não ter —, é "recente". Quando houver
 *  servidor e o lido existir, é esta função que passa a contá-lo, e o sino não
 *  dá por nada.
 *
 *  Cada uma leva para onde vive: uma notificação que não é um caminho é só um
 *  aviso de que se perdeu alguma coisa. */
const SETE_DIAS = 7 * 24 * 60 * 60 * 1000;

export type Novidade = {
  id: string;
  icone: string;
  titulo: string;
  detalhe: string;
  quando: string;
  /** O texto todo. É o que se vem ver ao abrir: uma notificação que só dá o
   *  título obriga a ir procurar o resto a outro lado. */
  texto: string;
  /** A ocorrência de que isto é resposta, quando é uma. Quem clica numa
   *  resposta quer a ocorrência, e não um resumo dela com um botão para a ir
   *  buscar: com isto, o sino abre a ficha directamente. */
  ocorrenciaId?: string;
  /** Para onde leva, e com que palavras. Só existe quando há mesmo mais para
   *  ver — e do outro lado não está já uma ficha própria, que se abre aqui
   *  mesmo. Um aviso cabe inteiro no pop-up, e um botão que leva a uma página
   *  onde está o mesmo texto é um caminho para lado nenhum. */
  para?: string;
  acao?: string;
};

export function novidadesDe(r: ReturnType<typeof useResidente>): Novidade[] {
  if (!r) return [];
  const agora = Date.now();
  const recente = (iso?: string) =>
    Boolean(iso) && agora - new Date(`${iso}T12:00`).getTime() < SETE_DIAS;

  const avisos: Novidade[] = r.avisos
    .filter((a) => recente(a.data))
    .map((a) => ({
      id: `aviso-${a.id}`,
      icone: "megaphone",
      titulo: a.titulo,
      detalhe: `Aviso de ${a.autor}`,
      quando: a.data,
      texto: a.texto,
    }));

  const respostas: Novidade[] = r.ocorrencias
    .filter((o) => recente(o.resposta?.data?.slice(0, 10)))
    .map((o) => ({
      id: `resposta-${o.id}`,
      icone: "chat",
      titulo: o.assunto,
      detalhe: `Respondida por ${o.resposta?.autor ?? "a gestão"}`,
      quando: o.resposta?.data?.slice(0, 10) ?? o.criada.slice(0, 10),
      texto: o.resposta?.texto ?? o.descricao,
      ocorrenciaId: o.id,
    }));

  /* Um código novo ou mudado desde que se mora na casa (decisão 6 do caderno da
     vida da casa): diz qual, e nunca o valor, que se vê tapado nos Acessos. Só
     os de quem mora hoje (`acessos`, vazio depois de entregar as chaves), e só
     os mudados depois do dia em que entrou (`moraDesde`, que atravessa as
     renovações): quem chega recebe-os já assim, também os mudados no próprio
     dia. */
  const codigos: Novidade[] = r.acessos
    .filter((c) => recente(c.atualizado) && c.atualizado > r.moraDesde)
    .map((c) => {
      const novo = c.criadoEm === c.atualizado;
      return {
        id: `codigo-${c.id}-${c.atualizado}`,
        icone: familiaDe(c.familia).icone,
        titulo: novo ? `Acesso novo: ${c.nome}` : `${c.nome} mudou`,
        detalhe: "Acessos da casa",
        quando: c.atualizado,
        texto: novo
          ? `A gestão juntou ${c.nome} aos Acessos da casa. O valor está lá, tapado até lhe tocar.`
          : `A gestão mudou ${c.nome}. O valor novo está nos Acessos, tapado até lhe tocar; o antigo deixa de servir.`,
        para: "/residente/acessos",
        acao: "Ver nos Acessos",
      };
    });

  /* Um mês de consumos que a base fechou nos últimos sete dias (decisão 16 do
     caderno das contas do excedente): diz o que cabe aos contratos da pessoa
     acima do limite e para onde vai, ou que ficou dentro dele. Só os meses em que
     morou cá. Os que fecham no mesmo dia (uma factura que completa dois meses, ou
     o primeiro fecho de uma casa com histórico) dizem-se num aviso só. Um mês que
     mudou depois de fechado avisa à parte, e só quando a mudança lhe lançou alguma
     coisa: a de um vizinho que sai não é sua. */
  const doMeu = (destinos: Parameters<typeof juntarDestinos>[0], excedente: number) => {
    const juntos = juntarDestinos(destinos);
    if (juntos.length === 1 && juntos[0].valor > 0 && Math.round(juntos[0].valor * 100) === Math.round(excedente * 100)) {
      return `, ${fraseDoDestinoDoResidente(juntos[0], r.contrato.id, "plural")}.`;
    }
    const frase = fraseDosDestinos(juntos, r.contrato.id);
    return frase ? `: ${frase.charAt(0).toLowerCase()}${frase.slice(1)}` : ".";
  };
  const porDia = new Map<string, typeof r.meses>();
  const mudados: Novidade[] = [];
  for (const m of r.meses) {
    if (m.estado !== "fechado" || m.contas.length === 0) continue;
    if (m.mudouEm) {
      const quando = diaDeLisboa(m.mudouEm);
      const diferenca = juntarDestinos(m.diferenca);
      if (!recente(quando) || diferenca.length === 0) continue;
      const doMes = nomeDoMes(m.mes).toLowerCase();
      const soma = diferenca.reduce((t, d) => t + Math.round(d.valor * 100), 0) / 100;
      mudados.push({
        id: `acerto-${m.mes}-${quando}`,
        icone: "receipt",
        titulo: `A conta dos consumos de ${doMes} mudou`,
        detalhe: "Consumos da casa",
        quando,
        texto: `A conta de ${doMes} mudou depois de fechar, e a diferença que lhe cabe é de ${soma > 0 ? "mais" : "menos"} `
          + `${euros(Math.abs(soma))}${doMeu(diferenca, soma)}`,
        para: "/residente/consumos",
        acao: "Ver os consumos",
      });
      continue;
    }
    const quando = diaDeLisboa(m.fechadoEm ?? "");
    if (recente(quando)) porDia.set(quando, [...(porDia.get(quando) ?? []), m]);
  }
  const acertos: Novidade[] = [...mudados, ...[...porDia].map(([quando, meses]): Novidade => {
    const ordenados = [...meses].sort((x, y) => x.mes.localeCompare(y.mes));
    const nomes = ordenados.map((m) => nomeDoMes(m.mes).toLowerCase());
    const deQuais = nomes.length === 1 ? nomes[0] : `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`;
    const excedente = ordenados.reduce((soma, m) => soma + Math.round(m.excedente * 100), 0) / 100;
    const destinos = ordenados.flatMap((m) => m.destinos);
    const facturado = ordenados.length === 1 ? ` com ${euros(ordenados[0].total)} facturados à casa` : "";
    const aConta = ordenados.length === 1 ? `A conta de ${deQuais} fechou` : `As contas de ${deQuais} fecharam`;
    return {
      id: `acerto-${ordenados.map((m) => m.mes).join("-")}-${quando}`,
      icone: "receipt",
      titulo: `Os consumos de ${deQuais} fecharam`,
      detalhe: "Consumos da casa",
      quando,
      texto: excedente === 0 && juntarDestinos(destinos).length === 0
        ? `${aConta}${facturado}, dentro do limite: não há nada a acrescentar à renda.`
        : `${aConta}${facturado}: cabem-lhe ${euros(excedente)} acima do limite${doMeu(destinos, excedente)}`,
      para: "/residente/consumos",
      acao: "Ver os consumos",
    };
  })];

  return [...avisos, ...respostas, ...codigos, ...acertos].sort((a, b) => b.quando.localeCompare(a.quando));
}

/** O próximo pagamento, por inteiro: o mês, o dia em que vence, as três
 *  rubricas do contrato e o acerto de consumos que lhe vier agarrado.
 *
 *  Vive aqui e não na página porque três ecrãs precisam do mesmo número — o
 *  Início resume-o, as Rendas abrem-no, os Consumos explicam a parcela deles —
 *  e a mesma conta escrita em três sítios acaba sempre por divergir num deles.
 *
 *  É o próximo por vencer e não o do mês que vem: se a mensalidade deste mês
 *  ainda não foi paga, é essa que se deve, mesmo com o dia já passado. */
export type Obrigacao = {
  mes: string;
  /** O contrato de que é a mensalidade: o de hoje, ou outro da pessoa na casa
   *  (o quarto novo, a renovação). */
  contratoId: string;
  /** O dia do vencimento ao meio-dia local: à meia-noite, um fuso a oeste
   *  passava-o para o dia anterior na altura de o escrever. */
  vence: string;
  rubricas: Rubricas;
  mensalidade: number;
  /** O acerto de consumos que vem agarrado a esta mensalidade, e de que meses
   *  vem ("AAAA-MM"). Zero quando não há nada a acertar. */
  acerto: number;
  acertoDe?: string[];
  /** A mensalidade com o acerto: o que o recibo declara e as receitas contam. */
  total: number;
  /** Num contrato com uma empresa arrendatária (caderno da empresa
   *  arrendatária, decisão 8): é a empresa que paga, e não quem mora. */
  pagaPelaEmpresa: boolean;
  /** O IRS que a empresa retém na fonte sobre a renda habitacional desta
   *  mensalidade e entrega às Finanças (`retidoSobreARenda`). Zero sem retenção,
   *  e numa renda que a caução pagou por inteiro, que a empresa não pagou. */
  retidoNaFonte: number;
  /** O que entra no banco do senhorio: o total menos o retido na fonte. É o
   *  que se deve; o retido nunca é dívida (`valorNoBanco`). */
  noBanco: number;
};

export function proximaObrigacao(
  r: ReturnType<typeof useResidente>,
  agora = new Date(),
): Obrigacao | null {
  if (!r?.contrato) return null;

  /* Todos os contratos da pessoa nesta casa que chegaram a vigorar, o de hoje à
     cabeça: numa mudança de quarto, o mês por pagar pode ser do quarto novo com o
     do antigo já pago (pela regra, ou pela caução na liquidação), e numa
     renovação é na nova que a pessoa continua. Um que não chegou a vigorar não
     tem pagamento nenhum (`pagamentos/regra.ts`). */
  const contratos = [r.contrato, ...r.contratosNaCasa.filter((c) => c.id !== r.contrato.id)].filter(chegouAVigorar);
  if (contratos.length === 0) return null;
  const mesAtual = anoMesDe(agora);
  const seguinte = (m: string) => anoMesDe(new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 1));
  /* O fim de facto, que quem sai antes do prazo deixa de pagar no mês em que sai. */
  const cobre = (c: Contrato, m: string) => c.inicio.slice(0, 7) <= m && fimEfectivo(c).slice(0, 7) >= m;
  const ultimo = contratos.map((c) => fimEfectivo(c).slice(0, 7)).sort().pop()!;
  const registoDe = (c: Contrato, m: string) =>
    r.pagamentosNaCasa.find((p) => p.contratoId === c.id && p.mes === m);
  /* Se um contrato deve o mês: pelo registo, quando o há (a regra do dia 8 cria-os
     até ao mês corrente, por pagar até ao dia de vencimento, ou até ao início
     quando é depois); um mês sem registo é um mês por vir, ou o primeiro de um
     contrato que ainda não começou (a regra só os cria a partir do início), e
     deve-se, a não ser que a liquidação da caução já o tenha pago por inteiro (a
     renda até ao dia de efeito, depois das chaves). */
  const hoje = isoLocal(agora).slice(0, 10);
  const deve = (c: Contrato, m: string) => {
    const registo = registoDe(c, m);
    if (registo) return registo.estado !== "pago";
    const naLiquidacao = rendasNaLiquidacao(c).get(m);
    if (naLiquidacao) return Math.round(naLiquidacao.coberto * 100) < Math.round(naLiquidacao.valor * 100);
    return m > mesAtual || c.inicio > hoje;
  };

  /* O excedente que a base lançou na renda de um contrato num mês (decisão 12):
     o registo já o traz pela regra do dia 8, e um mês por vir lê-o dos
     lançamentos. Um registo com o seu acerto fica com o dele. */
  const acertoDaRenda = (c: Contrato, m: string) => {
    const registo = registoDe(c, m);
    return registo ? registo.acertoDeConsumos ?? 0 : r.acertosDasRendas.get(chaveDaMarca(c.id, m)) ?? 0;
  };
  const levaAcerto = (c: Contrato, m: string) => acertoDaRenda(c, m) !== 0;
  /* O primeiro mês, a partir do corrente, que algum deles deve: a deste mês
     enquanto não estiver paga, mesmo com o dia já passado, e a seguinte quando
     estiver. Dois contratos no mesmo mês: o que leva o excedente desse mês, para
     ele nunca ficar sem se anunciar; depois o de hoje, e depois o que começou
     mais tarde, que é onde a pessoa continua. */
  let mes = mesAtual;
  let contrato: Contrato | undefined;
  for (let voltas = 0; mes <= ultimo && voltas < 400; voltas += 1, mes = seguinte(mes)) {
    const m = mes;
    contrato = contratos
      .filter((c) => cobre(c, m) && deve(c, m))
      .sort((a, b) => Number(levaAcerto(b, m)) - Number(levaAcerto(a, m))
        || Number(b.id === r.contrato.id) - Number(a.id === r.contrato.id)
        || b.inicio.localeCompare(a.inicio))[0];
    if (contrato) break;
  }
  if (!contrato) return null;

  /* Coberta em parte pela caução, deve-se o resto, como a regra do dia 8 o
     contará quando o mês chegar (`comValor`). */
  const registo = registoDe(contrato, mes);
  const naLiquidacao = registo ? undefined : rendasNaLiquidacao(contrato).get(mes);
  const rubricas: Rubricas = registo
    ?? (naLiquidacao
      ? comValor({ ...contrato, id: "", contratoId: contrato.id, mes, estado: "pendente" },
        (Math.round(naLiquidacao.valor * 100) - Math.round(naLiquidacao.coberto * 100)) / 100)
      : contrato);
  /* O primeiro mês de um contrato que começa depois do dia de vencimento vence no
     início, como a regra do dia 8 o conta. */
  const vencimento = vencimentoDe(mes, r.regrasDePagamento.diaDeVencimento);
  const dia = contrato.inicio > vencimento ? contrato.inicio : vencimento;

  /* O acerto é o que a base lançou nesta renda (decisão 12 do caderno das contas
     do excedente): a primeira mensalidade que vence depois de o mês fechar, e
     nunca uma que já venceu. Os meses de onde vem são os dos lançamentos. */
  const doContrato = contrato;
  const acerto = acertoDaRenda(doContrato, mes);
  const acertoDe = [...new Set(r.contratosNaCasa.flatMap((c) => c.consumos ?? [])
    .filter((l) => l.destino === "renda" && l.rendaContratoId === doContrato.id && l.rendaMes === mes && l.lancado !== 0)
    .map((l) => l.mes))].sort();

  /* A retenção na fonte (caderno da empresa arrendatária, decisões 6 e 8): o
     registo já a traz pela regra do dia 8; um mês sem registo conta-a como a
     regra a contará, sobre a renda que fica — `comValor` larga-a, e numa renda
     coberta em parte pela caução retém-se só sobre o resto, que a empresa paga.
     Uma paga por inteiro com a caução não chega aqui, que já não se deve. */
  const retidoNaFonte = registo
    ? registo.retidoNaFonte ?? 0
    : contrato.retemNaFonte ? retidoSobreARenda(rubricas.rendaHabitacional) : 0;
  const total = totalMensal(rubricas) + acerto;

  return {
    mes,
    contratoId: contrato.id,
    vence: dia + "T12:00",
    rubricas,
    mensalidade: totalMensal(rubricas),
    acerto,
    ...(acerto !== 0 && acertoDe.length > 0 ? { acertoDe } : {}),
    total,
    pagaPelaEmpresa: Boolean(contrato.empresa),
    retidoNaFonte,
    noBanco: (Math.round(total * 100) - Math.round(retidoNaFonte * 100)) / 100,
  };
}

/** O acerto de consumos que os lançamentos põem na mensalidade deste mês do
 *  contrato de hoje, quando ela ainda não tem registo: com registo, a regra do dia
 *  8 já o somou ao pagamento (`acertoDeConsumos`), e o cartão do mês e o aviso
 *  das Rendas e o atraso do Início lêem-no de lá. `undefined` quando não há nada
 *  a somar: o mês já tem registo, a próxima obrigação é de outro mês ou de outro
 *  contrato da pessoa (o quarto novo), ou o contrato de hoje não está em vigor. */
export function acertoDoMesCorrente(
  r: ReturnType<typeof useResidente>,
  obrigacao: Obrigacao | null,
  mes: string,
): number | undefined {
  if (!r?.contrato || r.situacao !== "emVigor" || !obrigacao) return undefined;
  if (obrigacao.mes !== mes || obrigacao.contratoId !== r.contrato.id || obrigacao.acerto <= 0) return undefined;
  return r.pagamentos.some((p) => p.mes === mes) ? undefined : obrigacao.acerto;
}

/** Quando uma reserva acaba, em milissegundos desde a época.
 *  Vive aqui e não no componente que a desenha: é uma conta sobre o modelo, e
 *  a página das reservas precisa dela sem desenhar nada. */
export const fimDaReserva = (x: Reserva) => new Date(x.inicio).getTime() + x.minutos * 60_000;

/** Quem reservou, como o `vizinho()` acima o devolve. */
export type Quem = { eu: boolean; nome: string; quarto: string };
