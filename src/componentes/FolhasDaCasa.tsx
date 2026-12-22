import { useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Folha } from "./Folha";
import { Nota } from "./Nota";
import { Pessoa } from "./Pessoa";
import { CampoDoFormulario } from "./CampoDoFormulario";
import { Pilulas } from "./PecasDosCampos";
import {
  CampoDeEscolha, CampoDeTexto, CamposDaConta, CamposDoPreco, CamposDoProprietario, CamposDosAtributos,
  CamposDosDadosDaCasa,
} from "./CamposDaCasa";
import {
  ATRIBUTOS_VAZIOS, DADOS_DA_CASA_VAZIOS, MAXIMO_DE_QUARTOS_DE_UMA_VEZ, PRECO_DA_CASA_INTEIRA_VAZIO,
  PRECO_DO_QUARTO_VAZIO, PROPRIETARIO_VAZIO, atributosEscritos, dadosDaCasaEscritos, dadosLegaisEscritos,
  errosDaConta, errosDosDadosDaCasa, fraseDasConsequencias, legendaDoProprietario, lerAtributosEscritos,
  lerDadosLegaisEscritos, lerPrecoEscrito, lerProprietarioEscrito, lerRegimeEscrito, mudancaDaCasa,
  mudancaDoProprietario, porQueNaoSeRetira, precoEscrito, precoProposto, problemaDoNomeDoQuarto,
  proprietarioEscrito, quantosQuartos, quartosPropostos, semOsPorPreencher, useErrosAMostrar,
} from "./escritaDaCasa";
import type {
  AtributosEscritos, CampoDoPreco, DadosLegaisEscritos, PrecoEscrito, ProprietarioEscrito, RegimeEscrito,
} from "./escritaDaCasa";
import { Icone } from "../lib/Icone";
import { euros } from "../lib/formato";
import { CONSUMOS, consumosDaCasa, totalMensal } from "../dados/seed";
import type { Consumo, ContaDaRenda, LicencaDeUtilizacao, Proprietario, Regime, Unidade } from "../dados/seed";
import type { DadosDaCasa, MudancaDaCasa, MudancaDaUnidade } from "../casas/operacoes";
import { nomeDoProximoQuarto, problemaDosConsumos } from "../casas/operacoes";
import {
  acrescentarProprietario, acrescentarQuarto, consequenciasDoRegime, definirContaDaRenda, definirDadosLegais,
  editarCasa, editarProprietario, editarUnidade, escolherProprietario, mudarRegime, reordenarProprietarios,
  retirarProprietario, retirarQuarto,
} from "../casas/loja";
import { useGestao } from "../gestao/dados";
import { useInstrucoes } from "../instrucoes/loja";
import { useFaturas } from "../faturas/loja";
import { RECUSA_DO_REGIME } from "../gestao/faturas";
import { fraseDasInstrucoesQuePassam } from "../gestao/instrucoes";
import { fraseDeDesligarConsumos } from "../gestao/mesesDeConsumos";

/** As folhas de edição da ficha da casa: a casa, um quarto, os proprietários,
 *  a conta da renda e os dados legais (caderno
 *  `2026-10-07-casa-configuravel.md`, secção 3). Cada secção da ficha ganha o
 *  seu "Editar", e o "Editar" abre uma destas.
 *
 *  **Cada uma é uma `Folha`**, como toda a entrada de dados da app — modal
 *  centrado no computador, folha que sobe de baixo no telemóvel —, com o Voltar
 *  em madeira à esquerda e a ação à direita. Os campos são os de
 *  `CamposDaCasa.tsx`, que servem também o "Nova casa".
 *
 *  **Gravam pela loja das casas** (`casas/loja.ts`), e só por ela: as regras —
 *  o que se pode mudar e o que não, e porquê — são dela, e a folha diz a razão
 *  dela quando ela recusa, numa nota de alerta, sem fechar. O erro de cada
 *  campo também é da loja, lido campo a campo (`escritaDaCasa.ts`).
 *
 *  **Abrem sempre com o que está guardado**, e não com o que se escreveu da
 *  última vez: arruma-se ao abrir, e não ao fechar, para a folha sair com o que
 *  mostrava em vez de se esvaziar a meio da animação. Lêem a casa pela vista da
 *  gestão, e por isso acompanham o que mudar noutro separador enquanto estão
 *  abertas.
 *
 *  **Quem as abre decide o que fazer depois.** As que guardam chamam
 *  `aoGuardar` com a frase do que se fez, e não se fecham sozinhas: a página
 *  fecha-a e mostra a frase, como a ficha do rascunho faz com as dela. A dos
 *  proprietários é uma lista que se arruma, e cada mudança grava-se logo — diz
 *  o que fez dentro dela. */

/* Avançar com campos por acertar não avança: mostra os erros todos e leva o
   foco ao primeiro, que é onde se tem de escrever. Depois de o React os
   desenhar, e por isso no quadro seguinte. */
function focarOPrimeiroErro(corpo: HTMLElement | null) {
  requestAnimationFrame(() => corpo?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
}

/* A folha fechada, para quando a casa que se pediu não está na vista: nunca
   uma folha aberta em branco. Uma função e não um componente, para a raiz
   continuar a ser a mesma `Folha` e o React a fechar — com o `close` nativo,
   que avisa quem a abriu —, em vez de a tirar da página aberta. */
const fechada = (aoFechar: () => void) => <Folha aberta={false} aoFechar={aoFechar} titulo="">{null}</Folha>;

/** O rodapé das folhas que gravam: Cancelar em madeira, e a ação. */
function Rodape({ aoCancelar, cancelar = "Cancelar", accao, perigo = false, aoConfirmar }: {
  aoCancelar: () => void;
  cancelar?: string;
  accao: string;
  /** Vermelho, para o que não tem volta. */
  perigo?: boolean;
  /** O que o botão faz. Quando grava na base, devolve a promessa, e o botão fica
   *  "a guardar" e não se carrega outra vez até ela acabar. */
  aoConfirmar: () => void | Promise<void>;
}) {
  const [aGuardar, setAGuardar] = useState(false);
  async function confirmar() {
    if (aGuardar) return;
    setAGuardar(true);
    try {
      await aoConfirmar();
    } finally {
      setAGuardar(false);
    }
  }
  return (
    <>
      <button type="button" className="o-btn marcar__voltar" disabled={aGuardar} onClick={aoCancelar}>{cancelar}</button>
      <button
        type="button"
        className={`${perigo ? "o-btn o-btn--danger" : "o-btn o-btn--primary"}${aGuardar ? " is-loading" : ""}`}
        disabled={aGuardar}
        onClick={() => void confirmar()}
      >
        {accao}
      </button>
    </>
  );
}

/* --- A casa --------------------------------------------------------------------- */

/* As palavras do passo "A casa" do "Nova casa", que é o mesmo campo. */
const REGIMES: { id: Regime; nome: string; descricao: string }[] = [
  { id: "quartos", nome: "Por quartos", descricao: "Cada quarto com o seu contrato. É o normal." },
  {
    id: "inteira", nome: "Arrendada inteira",
    descricao: "A casa toda a uma pessoa, a um casal ou a uma família, num contrato só.",
  },
];

/** "Editar a casa": os dados do passo "A casa" do "Nova casa" — o nome, a
 *  morada, o código postal, a localidade, o concelho, o distrito e a
 *  tipologia — e o regime.
 *
 *  **O regime só muda sem contratos** — em vigor, por começar ou em
 *  preparação — **e sem histórico**, porque mudá-lo troca as unidades todas
 *  (`consequenciasDoRegime`, da loja). Quando não pode, a outra opção fica
 *  apagada e a nota por baixo diz porquê, antes de se lhe tocar. Quando pode e
 *  se escolhe, a folha pede o que a casa passa a arrendar — o preço da casa
 *  inteira, ou quantos quartos e o preço com que começam — e diz numa nota de
 *  alerta o que sai, que não volta: os quartos, os espaços comuns, as reservas
 *  que ainda não acabaram, as regras, as fotografias e os códigos de acesso dos
 *  quartos. O botão passa a dizê-lo
 *  também, e a vermelho.
 *
 *  Guardar grava primeiro os dados e só depois o regime, que é assim que a
 *  tipologia nova conta para os quartos de uma casa que passa a inteira. Os
 *  dois verificam-se antes de gravar o primeiro; se o regime ainda assim for
 *  recusado — outro separador assinou um contrato entretanto —, a folha diz
 *  que os dados ficaram e o regime não. */
export function FolhaDaCasa({ aberta, aoFechar, casaId, aoGuardar }: {
  aberta: boolean;
  aoFechar: () => void;
  casaId: string;
  /** Depois de gravar, com a frase do que se fez. A folha não se fecha
   *  sozinha. */
  aoGuardar: (frase: string) => void;
}) {
  const gestao = useGestao();
  const id = useId();
  const corpo = useRef<HTMLDivElement>(null);
  const erros = useErrosAMostrar();
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [escritos, setEscritos] = useState<DadosDaCasa>(DADOS_DA_CASA_VAZIOS);
  const [regime, setRegime] = useState<Regime>("quartos");
  const [doRegime, setDoRegime] = useState<RegimeEscrito>({ quantosQuartos: "1", preco: PRECO_DO_QUARTO_VAZIO });
  const [consumos, setConsumos] = useState<Consumo[]>([]);
  const [razao, setRazao] = useState<string | null>(null);
  const instrucoes = useInstrucoes();
  const faturas = useFaturas();

  const linha = gestao?.linhasDasCasas.find((l) => l.casa.id === casaId);
  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta && linha) {
      setEscritos(dadosDaCasaEscritos(linha.casa));
      setRegime(linha.casa.regime);
      setConsumos(consumosDaCasa(linha.casa));
      setDoRegime({
        quantosQuartos: quartosPropostos(linha.casa.tipologia),
        preco: linha.casa.regime === "quartos" ? PRECO_DA_CASA_INTEIRA_VAZIO : PRECO_DO_QUARTO_VAZIO,
      });
      erros.recomecar();
      setRazao(null);
    }
  }
  if (!gestao || !linha) return fechada(aoFechar);

  const { casa } = linha;
  const errosDosDados = errosDosDadosDaCasa(escritos, gestao.casas.filter((c) => c.id !== casa.id));
  /* Uma casa por quartos com facturas não passa a inteira: as facturas são de
     quem partilha a casa, e a base recusa-o (`privado.faturas_da_casa_inteira`).
     Pergunta-se primeiro às regras de sempre (os contratos e o histórico): numa
     casa que nunca muda de regime, mandar apagar as facturas era perdê-las sem
     ganhar nada. */
  const comFaturas = casa.regime === "quartos" && faturas.some((f) => f.casaId === casa.id);
  const pelasRegras = consequenciasDoRegime(casa.id);
  const consequencias = pelasRegras.ok && comFaturas ? { ok: false as const, razao: RECUSA_DO_REGIME } : pelasRegras;
  const mudaORegime = regime !== casa.regime;
  const lidoORegime = mudaORegime ? lerRegimeEscrito(regime, doRegime) : undefined;
  /* Os consumos são de quem partilha a casa e paga a provisão: só numa casa por
     quartos que continua por quartos (caderno das contas do excedente, decisão 3). */
  const comConsumos = casa.regime === "quartos" && regime === "quartos";
  const mudaramOsConsumos = comConsumos && consumos.join() !== consumosDaCasa(casa).join();
  const erroDosConsumos = comConsumos ? problemaDosConsumos(consumos) : null;
  /* Desligar um consumo não se recusa, mas diz-se o que muda nos meses por
     fechar e nas facturas que já estão carregadas. */
  const avisoDeDesligar = comConsumos && !erroDosConsumos
    ? fraseDeDesligarConsumos(
      consumosDaCasa(casa).filter((c) => !consumos.includes(c)),
      gestao.consumosDaCasa(casa.id)?.meses ?? [],
      faturas.filter((f) => f.casaId === casa.id),
    )
    : null;
  const todosOsErros: Record<string, string | undefined> = {
    ...errosDosDados, ...lidoORegime?.erros, ...(erroDosConsumos ? { consumos: erroDosConsumos } : {}),
  };
  const erroDe = (campo: string) => erros.erroDe(todosOsErros, campo);

  function mudarPreco(campo: CampoDoPreco, valor: string) {
    setDoRegime({ ...doRegime, preco: { ...doRegime.preco, [campo]: valor } });
  }

  async function guardar() {
    setRazao(null);
    const comErros = Object.keys(errosDosDados).length > 0 || Boolean(erroDosConsumos)
      || (mudaORegime && (!consequencias.ok || !lidoORegime?.pedido));
    if (comErros) {
      erros.tentar();
      focarOPrimeiroErro(corpo.current);
      return;
    }
    const frases: string[] = [];
    const mudanca: MudancaDaCasa = { ...mudancaDaCasa(escritos, casa), ...(mudaramOsConsumos ? { consumos } : {}) };
    if (Object.keys(mudanca).length > 0) {
      const r = await editarCasa(casa.id, mudanca);
      if (!r.ok) {
        setRazao(r.razao);
        return;
      }
      frases.push(Object.keys(mudanca).length === 1 && mudanca.consumos
        ? "Os consumos da casa ficaram guardados."
        : "Os dados da casa ficaram guardados.");
    }
    if (mudaORegime && lidoORegime?.pedido) {
      const r = await mudarRegime(casa.id, lidoORegime.pedido);
      if (!r.ok) {
        setRazao(frases.length > 0 ? `Os dados da casa ficaram guardados, mas o regime não mudou. ${r.razao}` : r.razao);
        return;
      }
      frases.push(r.casa.regime === "inteira"
        ? "A casa passou a arrendar-se inteira."
        : `A casa passou a arrendar-se por quartos, com ${quantosQuartos(r.unidades.length)}.`);
    }
    aoGuardar(frases.length > 0 ? frases.join(" ") : "A casa ficou como estava.");
  }

  const consequenciasEmFrase = mudaORegime && consequencias.ok ? fraseDasConsequencias(consequencias) : "";
  /* As instruções dos quartos e dos espaços que saem não se perdem: a base
     passa-as para a casa em geral (caderno da vida da casa, decisão 18). */
  const instrucoesQuePassam = mudaORegime && consequencias.ok && casa.regime === "quartos"
    ? fraseDasInstrucoesQuePassam(
      instrucoes.filter((i) => i.casaId === casa.id
        && (i.onde === "quarto" || consequencias.espacosQueSaem.some((z) => z.id === i.onde))).length,
      "dos quartos e dos espaços",
    )
    : "";

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Editar a casa"
      subtitulo={casa.nome}
      rodape={(
        <Rodape
          aoCancelar={aoFechar}
          accao={mudaORegime ? "Guardar e mudar o regime" : "Guardar"}
          perigo={mudaORegime}
          aoConfirmar={guardar}
        />
      )}
    >
      <div ref={corpo} className="folha-da-casa">
        <CamposDosDadosDaCasa
          escritos={escritos}
          aoMudar={(campo, valor) => setEscritos({ ...escritos, [campo]: valor })}
          erroDe={erroDe}
          aoSair={erros.deixar}
        />

        <fieldset className="folha-da-casa__opcoes">
          <legend className="o-field__label">Regime</legend>
          {REGIMES.map((r) => (
            <label key={r.id} className="o-choice o-choice--radio folha-da-casa__opcao">
              <input
                type="radio"
                name={`${id}-regime`}
                value={r.id}
                checked={regime === r.id}
                disabled={r.id !== casa.regime && !consequencias.ok}
                onChange={() => { setRegime(r.id); setRazao(null); }}
              />
              <span className="o-choice__box" />
              <span className="o-choice__text">
                <span>{r.nome}</span>
                <span className="o-choice__desc">{r.descricao}</span>
              </span>
            </label>
          ))}
        </fieldset>
        {!consequencias.ok && <Nota tom="aviso">{consequencias.razao}</Nota>}

        {comConsumos && (
          <Pilulas
            rotulo="Consumos da casa"
            multipla
            opcoes={CONSUMOS.map((c) => ({ id: c.id, nome: c.nome, icone: c.icone }))}
            escolhidas={consumos}
            aoAlternar={(c) => {
              setConsumos(CONSUMOS.map((x) => x.id).filter((id) => (id === c ? !consumos.includes(id) : consumos.includes(id))));
              erros.deixar("consumos");
            }}
            erro={erroDe("consumos")}
            dica="As facturas que a casa recebe, que a provisão de consumos paga. Uma factura de um consumo que não está aqui liga-o sozinha."
          />
        )}
        {avisoDeDesligar && <Nota tom="aviso">{avisoDeDesligar}</Nota>}

        {mudaORegime && consequencias.ok && (
          <>
            {regime === "quartos" && (
              <CampoDeTexto
                id={`${id}-quantos`}
                rotulo="Quantos quartos"
                dica={`Nascem com os nomes Quarto 1, Quarto 2… De 1 a ${MAXIMO_DE_QUARTOS_DE_UMA_VEZ}; mais acrescentam-se depois.`}
                erro={erroDe("quantosQuartos")}
                valor={doRegime.quantosQuartos}
                aoMudar={(v) => setDoRegime({ ...doRegime, quantosQuartos: v })}
                aoSair={() => erros.deixar("quantosQuartos")}
                modo="numeric"
              />
            )}
            <CamposDoPreco
              escrito={doRegime.preco}
              aoMudar={mudarPreco}
              erroDe={erroDe}
              aoSair={erros.deixar}
              tipo={regime === "inteira" ? "casa" : "quarto"}
              legenda={regime === "inteira" ? "Preço pedido pela casa" : "Preço pedido por cada quarto"}
            />
            {regime === "quartos" && (
              <Nota>
                Todos começam com este preço. O de cada um, e o que cada quarto tem, mudam-se depois na ficha dele. A
                casa começa sem espaços comuns, que se acrescentam na ficha.
              </Nota>
            )}
            <Nota tom="alerta">
              {consequenciasEmFrase}{instrucoesQuePassam && ` ${instrucoesQuePassam}`} As fotografias da casa e dos quartos deixam de aparecer
              {casa.regime === "quartos" ? ", e os códigos de acesso de cada quarto (um cacifo, por exemplo) apagam-se com ele" : ""}.
              Não há volta: o que sai não regressa se o regime voltar a mudar.
            </Nota>
          </>
        )}

        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
    </Folha>
  );
}

/* --- Um quarto ------------------------------------------------------------------- */

/** O que a folha do quarto devolve a quem a abriu, além da frase: o quarto que
 *  se gravou, e se saiu da casa — a ficha da unidade que estivesse aberta por
 *  cima dele fecha-se. */
/** O que a folha do quarto gravou: a unidade, se saiu da casa, e se o preço
 *  pedido mudou (alguma das rubricas), para a ficha da unidade dizer a frase por
 *  cima do Preço pedido, e não da secção O quarto, quando foi o preço que mudou
 *  pelo "Editar quarto". */
export type QuartoGravado = { unidadeId: string; retirado: boolean; precoMudou?: boolean };

/** Um quarto: acrescentar um, ou editar o nome, o preço e os atributos de um
 *  que já existe — e, de lá, retirá-lo. Numa casa arrendada inteira, a mesma
 *  folha edita o preço da casa, e só esse: a unidade chama-se sempre "Casa
 *  inteira" e não tem atributos de quarto.
 *
 *  **O preço é o pedido**: o que o "Novo contrato" propõe daqui em diante. Os
 *  contratos já assinados ficam com o que se acordou, e a nota di-lo.
 *
 *  **Ao acrescentar**, o nome que se propõe é o seguinte da casa ("Quarto 6"),
 *  e o preço o do último quarto, que é quase sempre parecido — a nota diz de
 *  onde veio. Os atributos podem ficar para depois.
 *
 *  **Retirar** vive no fim da edição, longe do que se muda todos os dias, e
 *  passa por uma pergunta antes de se fazer. Um quarto só se retira sem
 *  contratos — em vigor, por começar ou em preparação — e sem histórico, e
 *  nunca o último da casa: quando não pode, a pergunta dá lugar à razão, que é
 *  a da loja palavra por palavra (`porQueNaoSeRetira`).
 *
 *  **Só o preço** (`soOPreco`), desde 11 de novembro de 2026: o "Mudar o preço
 *  pedido" da secção Preço pedido da ficha da unidade (caderno
 *  `docs/cadernos/2026-11-11-quartos.md`, decisão 4) abre a mesma folha só com as
 *  rubricas, como numa casa inteira, sem o nome, os atributos nem "Retirar
 *  quarto", que são do "Editar quarto". O histórico do preço escreve-o a base,
 *  com um gatilho, ao gravar a unidade. */
export function FolhaDoQuarto({ aberta, aoFechar, casaId, unidadeId, aoGuardar, soOPreco = false }: {
  aberta: boolean;
  aoFechar: () => void;
  casaId: string;
  /** O quarto a editar — ou a unidade de uma casa inteira —, ou `null` para
   *  acrescentar um quarto. */
  unidadeId: string | null;
  aoGuardar: (frase: string, gravado: QuartoGravado) => void;
  /** Só o preço pedido de um quarto que já existe. Numa casa inteira é sempre
   *  assim. */
  soOPreco?: boolean;
}) {
  const gestao = useGestao();
  const id = useId();
  const corpo = useRef<HTMLDivElement>(null);
  const erros = useErrosAMostrar();
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [ecra, setEcra] = useState<"campos" | "retirar">("campos");
  const [sentido, setSentido] = useState<"frente" | "tras">("frente");
  const [nome, setNome] = useState("");
  const [preco, setPreco] = useState<PrecoEscrito>(PRECO_DO_QUARTO_VAZIO);
  const [atributos, setAtributos] = useState<AtributosEscritos>(ATRIBUTOS_VAZIOS);
  const [propostoDe, setPropostoDe] = useState<string | undefined>(undefined);
  const [razao, setRazao] = useState<string | null>(null);
  /* A última versão do quarto que se mostrou: um quarto retirado sai da vista
     no mesmo instante, e a folha ainda tem de sair com ele à mostra, em vez de
     encolher ao cabeçalho a meio da animação — como a ficha da unidade. */
  const [ultima, setUltima] = useState<Unidade | undefined>(undefined);

  const linha = gestao?.linhasDasCasas.find((l) => l.casa.id === casaId);
  const atual = unidadeId ? linha?.unidades.find((l) => l.unidade.id === unidadeId)?.unidade : undefined;
  if (atual && atual !== ultima) setUltima(atual);
  const unidade = atual ?? (unidadeId && ultima?.id === unidadeId ? ultima : undefined);
  /* Retirado, aqui ou noutro separador: a folha fecha-se. */
  const perdida = Boolean(unidadeId) && !atual;
  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta && gestao) {
      setEcra("campos");
      setSentido("frente");
      if (unidade) {
        setNome(unidade.nome);
        setPreco(precoEscrito(unidade));
        setAtributos(atributosEscritos(unidade));
        setPropostoDe(undefined);
      } else {
        const todas = gestao.unidades.map((l) => l.unidade);
        const proposto = precoProposto(casaId, todas);
        setNome(nomeDoProximoQuarto(casaId, todas));
        setPreco(proposto.preco);
        setAtributos(ATRIBUTOS_VAZIOS);
        setPropostoDe(proposto.de);
      }
      erros.recomecar();
      setRazao(null);
    }
  }
  if (!gestao || !linha || (unidadeId && !unidade)) return fechada(aoFechar);

  const { casa } = linha;
  const tipo = unidade?.tipo ?? "quarto";
  /* Só as rubricas: numa casa inteira, sempre; num quarto, pelo "Mudar o preço
     pedido". O nome e os atributos não se lêem nem se gravam. */
  const precoSo = tipo === "casa" || (soOPreco && Boolean(unidade));
  const lidoOPreco = lerPrecoEscrito(preco);
  const lidosOsAtributos = lerAtributosEscritos(atributos);
  /* Acrescentar um quarto a uma casa inteira não se faz: muda-se o regime. A
     página não devia abrir a folha assim, e se abrir é a loja que diz porquê,
     no lugar dos campos. */
  const naCasaInteira = !unidade && casa.regime !== "quartos";
  const erroDoNome = tipo === "quarto" && !precoSo ? problemaDoNomeDoQuarto(gestao, casaId, unidadeId, nome) : null;
  const todosOsErros: Record<string, string | undefined> = {
    ...lidoOPreco.erros,
    ...(!precoSo ? lidosOsAtributos.erros : {}),
    ...(erroDoNome && !naCasaInteira ? { nome: erroDoNome } : {}),
  };
  const erroDe = (campo: string) => erros.erroDe(todosOsErros, campo);

  function mudarPreco(campo: CampoDoPreco, valor: string) {
    setPreco({ ...preco, [campo]: valor });
  }

  function irPara(proximo: "campos" | "retirar") {
    setRazao(null);
    setSentido(proximo === "retirar" ? "frente" : "tras");
    setEcra(proximo);
  }

  async function guardar() {
    setRazao(null);
    const { preco: lido } = lidoOPreco;
    const { atributos: lidos } = lidosOsAtributos;
    if (naCasaInteira) return;
    if (!lido || (!lidos && !precoSo) || erroDoNome) {
      erros.tentar();
      focarOPrimeiroErro(corpo.current);
      return;
    }
    if (!unidade) {
      if (!lidos) return;
      const r = await acrescentarQuarto(casaId, { nome, ...lido, ...semOsPorPreencher(lidos) });
      if (!r.ok) {
        setRazao(r.razao);
        return;
      }
      aoGuardar(
        `O ${r.unidade.nome} entrou na casa, a pedir ${euros(totalMensal(r.unidade))} por mês.`,
        { unidadeId: r.unidade.id, retirado: false },
      );
      return;
    }
    /* Numa casa inteira só a renda: as outras rubricas ficam como estão. Num
       quarto, só o preço, ou tudo o que a folha tem. */
    const mudanca: MudancaDaUnidade = tipo === "casa"
      ? { rendaHabitacional: lido.rendaHabitacional }
      : precoSo || !lidos ? { ...lido } : { nome, ...lido, ...lidos };
    const r = await editarUnidade(unidade.id, mudanca);
    if (!r.ok) {
      setRazao(r.razao);
      return;
    }
    const antes = totalMensal(unidade);
    const depois = totalMensal(r.unidade);
    const quem = tipo === "casa" ? "A casa inteira" : `O ${r.unidade.nome}`;
    const emCentimos = (v: number) => Math.round(v * 100);
    const precoMudou = (["rendaHabitacional", "provisaoDeConsumos", "taxaDeServicos"] as const)
      .some((k) => emCentimos(unidade[k]) !== emCentimos(r.unidade[k]));
    aoGuardar(
      antes !== depois
        ? `${quem} passa a pedir ${euros(depois)} por mês. Os contratos já assinados ficam com o preço acordado.`
        : precoMudou
          ? `${quem} continua a pedir ${euros(depois)} por mês, com as rubricas mudadas.`
          : `${quem} ficou guardado${tipo === "casa" ? "a" : ""}.`,
      { unidadeId: r.unidade.id, retirado: false, precoMudou },
    );
  }

  async function retirar() {
    if (!unidade) return;
    const r = await retirarQuarto(unidade.id);
    if (!r.ok) {
      setRazao(r.razao);
      return;
    }
    aoGuardar(`O ${unidade.nome} saiu da casa.`, { unidadeId: unidade.id, retirado: true });
  }

  /* --- O que se mostra ---------------------------------------------------------- */

  if (ecra === "retirar" && unidade) {
    const naoSe = porQueNaoSeRetira(gestao, unidade.id);
    return (
      <Folha
        aberta={aberta && !perdida}
        aoFechar={aoFechar}
        titulo={naoSe ? `O ${unidade.nome} não se retira` : `Retirar o ${unidade.nome}?`}
        subtitulo={casa.nome}
        rodape={naoSe ? (
          <button type="button" className="o-btn marcar__voltar" onClick={() => irPara("campos")}>Voltar</button>
        ) : (
          <Rodape aoCancelar={() => irPara("campos")} cancelar="Voltar" accao="Retirar quarto" perigo aoConfirmar={retirar} />
        )}
      >
        <div key="retirar" className="folha-da-casa folha-da-casa__ecra" data-sentido={sentido}>
          {naoSe ? (
            <Nota tom="aviso">{naoSe}</Nota>
          ) : (
            <>
              <p className="o-body">
                O {unidade.nome} sai da casa, da lista dos Quartos e do "Novo contrato". Não tem contratos nem
                histórico, e por isso não se perde nada do que se pagou.
              </p>
              <Nota>As fotografias e os códigos de acesso dele (o cacifo, por exemplo) apagam-se com ele.</Nota>
            </>
          )}
          {razao && <Nota tom="alerta">{razao}</Nota>}
        </div>
      </Folha>
    );
  }

  const titulo = !unidade
    ? "Acrescentar quarto"
    : tipo === "casa" ? "Preço da casa inteira" : precoSo ? "Preço pedido" : "Editar quarto";
  return (
    <Folha
      aberta={aberta && !perdida}
      aoFechar={aoFechar}
      titulo={titulo}
      subtitulo={unidade && tipo === "quarto" ? `${unidade.nome} · ${casa.nome}` : casa.nome}
      rodape={naCasaInteira ? (
        <button type="button" className="o-btn o-btn--primary" onClick={aoFechar}>Fechar</button>
      ) : (
        <Rodape aoCancelar={aoFechar} accao={unidade ? "Guardar" : "Acrescentar quarto"} aoConfirmar={guardar} />
      )}
    >
      {naCasaInteira ? (
        <div className="folha-da-casa">
          <Nota tom="aviso">{erroDoNome}</Nota>
        </div>
      ) : (
        <div ref={corpo} key="campos" className="folha-da-casa folha-da-casa__ecra" data-sentido={sentido}>
          {tipo === "quarto" && !precoSo && (
            <CampoDeTexto
              id={`${id}-nome`}
              rotulo="Nome"
              dica={unidade ? "Como aparece nos Quartos, nos contratos e na app de quem lá mora." : "Em branco, fica com o nome seguinte da casa."}
              erro={erroDe("nome")}
              valor={nome}
              aoMudar={setNome}
              aoSair={() => erros.deixar("nome")}
              autoCapitalize="sentences"
            />
          )}
          <CamposDoPreco escrito={preco} aoMudar={mudarPreco} erroDe={erroDe} aoSair={erros.deixar} tipo={tipo} />
          {propostoDe ? (
            <Nota>O preço vem do {propostoDe}: mude o que este pedir de diferente.</Nota>
          ) : unidade ? (
            <Nota>É o preço que se pede daqui em diante. Os contratos já assinados ficam com o que se acordou.</Nota>
          ) : null}
          {tipo === "quarto" && !precoSo && (
            <CamposDosAtributos
              escritos={atributos}
              aoMudar={(campo, valor) => setAtributos({ ...atributos, [campo]: valor })}
              erroDe={erroDe}
              aoSair={erros.deixar}
            />
          )}
          {razao && <Nota tom="alerta">{razao}</Nota>}
          {/* O que não tem volta fica no fim, longe do que se muda todos os dias,
              e passa por uma pergunta. */}
          {unidade && tipo === "quarto" && !precoSo && (
            <button type="button" className="o-btn o-btn--danger-quiet folha-da-casa__fim" onClick={() => irPara("retirar")}>
              <Icone nome="trash" tamanho={20} />
              Retirar quarto
            </button>
          )}
        </div>
      )}
    </Folha>
  );
}

/* --- Os proprietários ------------------------------------------------------------- */

/** Os proprietários de uma casa, que são o Senhorio dos contratos: escolher um
 *  que a organização já tem, acrescentar um novo, mudar a ordem — que é a do
 *  contrato —, editar os dados de cada um e retirá-lo, nunca o último.
 *
 *  **É uma lista que se arruma, e cada mudança grava-se logo**: subir, descer,
 *  retirar e juntar fazem-se com um toque, e a frase por baixo da lista diz o
 *  que se fez. Nada disto perde dados — quem sai da casa continua entre os
 *  proprietários da organização, para se voltar a escolher —, e por isso não
 *  há pergunta antes. Acrescentar e editar abrem os campos do proprietário no
 *  lugar da lista, com o Voltar para ela.
 *
 *  O único sem "Retirar" é o último, e a nota diz porquê: é quem assina. A
 *  regra do cônjuge — um dono que está como cônjuge de outro dono — é da loja,
 *  e a razão dela aparece aqui. */
export function FolhaDosProprietarios({ aberta, aoFechar, casaId }: {
  aberta: boolean;
  aoFechar: () => void;
  casaId: string;
}) {
  const gestao = useGestao();
  const id = useId();
  const corpo = useRef<HTMLDivElement>(null);
  const erros = useErrosAMostrar();
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [ecra, setEcra] = useState<"lista" | "novo" | "editar">("lista");
  const [sentido, setSentido] = useState<"frente" | "tras">("frente");
  const [aEditar, setAEditar] = useState<string | null>(null);
  const [escrito, setEscrito] = useState<ProprietarioEscrito>(PROPRIETARIO_VAZIO);
  const [escolhido, setEscolhido] = useState("");
  const [feito, setFeito] = useState<string | null>(null);
  const [razao, setRazao] = useState<string | null>(null);
  /* Uma mudança da lista a caminho da base: os botões da lista esperam por ela. */
  const [ocupado, setOcupado] = useState(false);

  const linha = gestao?.linhasDasCasas.find((l) => l.casa.id === casaId);
  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setEcra("lista");
      setSentido("frente");
      setAEditar(null);
      setEscolhido("");
      setFeito(null);
      setRazao(null);
      erros.recomecar();
    }
  }
  if (!gestao || !linha) return fechada(aoFechar);

  const { casa } = linha;
  const donos = linha.proprietarios;
  const paraEscolher = gestao.proprietariosParaEscolher.filter((p) => !casa.proprietarios.includes(p.id));
  const editado = aEditar ? gestao.proprietariosParaEscolher.find((p) => p.id === aEditar) : undefined;
  const lido = lerProprietarioEscrito(escrito);
  const erroDe = (campo: string) => erros.erroDe(lido.erros, campo);

  async function dizer(pedido: Promise<{ ok: true } | { ok: false; razao: string }>, frase: string) {
    setOcupado(true);
    const r = await pedido;
    setOcupado(false);
    if (r.ok) {
      setFeito(frase);
      setRazao(null);
    } else {
      setFeito(null);
      setRazao(r.razao);
    }
    return r.ok;
  }

  function irPara(proximo: "lista" | "novo" | "editar", p?: Proprietario) {
    setSentido(proximo === "lista" ? "tras" : "frente");
    setEcra(proximo);
    setRazao(null);
    erros.recomecar();
    if (proximo === "novo") setEscrito(PROPRIETARIO_VAZIO);
    if (proximo === "editar" && p) {
      setAEditar(p.id);
      setEscrito(proprietarioEscrito(p));
    }
  }

  function mover(i: number, para: number) {
    const ids = donos.map((p) => p.id);
    [ids[i], ids[para]] = [ids[para], ids[i]];
    void dizer(reordenarProprietarios(casa.id, ids), `${donos[i].nome} passou a ${para + 1}.º na ordem do contrato.`);
  }

  function retirar(p: Proprietario) {
    void dizer(
      retirarProprietario(casa.id, p.id),
      `${p.nome} saiu dos proprietários desta casa. Continua entre os da organização, para se voltar a escolher.`,
    );
  }

  async function juntar() {
    const p = paraEscolher.find((x) => x.id === escolhido);
    if (!p) return;
    if (await dizer(escolherProprietario(casa.id, p.id), `${p.nome} entrou como proprietário desta casa, em último na ordem do contrato.`)) {
      setEscolhido("");
    }
  }

  async function gravar() {
    if (!lido.dados) {
      erros.tentar();
      focarOPrimeiroErro(corpo.current);
      return;
    }
    if (ecra === "novo") {
      const r = await acrescentarProprietario(casa.id, lido.dados);
      if (!r.ok) {
        setRazao(r.razao);
        return;
      }
      irPara("lista");
      setFeito(`${r.proprietario.nome} entrou como proprietário desta casa, em último na ordem do contrato.`);
      return;
    }
    if (!editado) return;
    const r = await editarProprietario(editado.id, mudancaDoProprietario(lido.dados));
    if (!r.ok) {
      setRazao(r.razao);
      return;
    }
    irPara("lista");
    setFeito(`Os dados de ${r.proprietario.nome} ficaram guardados.`);
  }

  if (ecra !== "lista") {
    /* As casas de que a pessoa é dona, além desta: os dados mudam em todas. */
    const outrasCasas = editado ? gestao.casas.filter((c) => c.id !== casa.id && c.proprietarios.includes(editado.id)) : [];
    return (
      <Folha
        aberta={aberta}
        aoFechar={aoFechar}
        titulo={ecra === "novo" ? "Acrescentar proprietário" : "Editar proprietário"}
        subtitulo={casa.nome}
        rodape={(
          <Rodape
            aoCancelar={() => irPara("lista")}
            cancelar="Voltar"
            accao={ecra === "novo" ? "Acrescentar" : "Guardar"}
            aoConfirmar={gravar}
          />
        )}
      >
        <div ref={corpo} key={ecra} className="folha-da-casa folha-da-casa__ecra" data-sentido={sentido}>
          <CamposDoProprietario
            escrito={escrito}
            aoMudar={(mudanca) => setEscrito({ ...escrito, ...mudanca })}
            erroDe={erroDe}
            aoSair={erros.deixar}
          />
          {outrasCasas.length > 0 && (
            <Nota>
              É a mesma pessoa em {outrasCasas.map((c) => c.nome).join(", ")}: os dados mudam também
              {outrasCasas.length > 1 ? " nessas casas" : " nessa casa"}.
            </Nota>
          )}
          {razao && <Nota tom="alerta">{razao}</Nota>}
        </div>
      </Folha>
    );
  }

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo={donos.length > 1 ? "Proprietários" : "Proprietário"}
      subtitulo={casa.nome}
      rodape={<button type="button" className="o-btn o-btn--primary" onClick={aoFechar}>Fechar</button>}
    >
      <div ref={corpo} key="lista" className="folha-da-casa folha-da-casa__ecra" data-sentido={sentido}>
        <section className="folha-da-casa__seccao" aria-labelledby={`${id}-donos`}>
          <h3 id={`${id}-donos`} className="o-overline">Pela ordem do contrato</h3>
          <ol className="consumos__conta ficha-da-casa__lista folha-da-casa__donos">
            {donos.map((p, i) => (
              <li key={p.id} className="residente__item">
                <Pessoa />
                <span className="residente__texto">
                  <span className="ficha-da-casa__nome">{p.nome}</span>
                  <span className="o-caption">{legendaDoProprietario(p)}</span>
                </span>
                <span className="folha-da-casa__accoes">
                  {donos.length > 1 && (
                    <>
                      <BotaoDoDono
                        icone="arrowUp"
                        rotulo={`Subir ${p.nome} na ordem`}
                        desligado={i === 0 || ocupado}
                        aoCarregar={() => mover(i, i - 1)}
                      />
                      <BotaoDoDono
                        icone="arrowDown"
                        rotulo={`Descer ${p.nome} na ordem`}
                        desligado={i === donos.length - 1 || ocupado}
                        aoCarregar={() => mover(i, i + 1)}
                      />
                    </>
                  )}
                  <BotaoDoDono icone="edit" rotulo={`Editar os dados de ${p.nome}`} aoCarregar={() => irPara("editar", p)} />
                  {donos.length > 1 && (
                    <BotaoDoDono
                      icone="trash"
                      rotulo={`Retirar ${p.nome} desta casa`}
                      desligado={ocupado}
                      aoCarregar={() => retirar(p)}
                    />
                  )}
                </span>
              </li>
            ))}
          </ol>
          {/* Viva desde o princípio, para cada frase se ouvir quando muda; vazia,
              não ocupa o vão da pilha (`.percurso__feito`). */}
          <div role="status" className="percurso__feito">
            {feito && (
              <p className="percurso__frase">
                <Icone nome="check" tamanho={16} />
                <span>{feito}</span>
              </p>
            )}
          </div>
          {razao && <Nota tom="alerta">{razao}</Nota>}
          <Nota>
            {donos.length > 1
              ? "Todos assinam os contratos desta casa como Senhorio, por esta ordem. Os contratos já assinados não mudam."
              : "É quem assina os contratos como Senhorio, e uma casa tem sempre pelo menos um. Para o trocar, junte o novo e retire depois este."}
          </Nota>
        </section>

        <section className="folha-da-casa__seccao" aria-labelledby={`${id}-juntar`}>
          <h3 id={`${id}-juntar`} className="o-overline">Juntar outro</h3>
          {paraEscolher.length > 0 && (
            <div className="folha-da-casa__juntar">
              <CampoDeEscolha
                id={`${id}-escolhido`}
                rotulo="Um que a organização já tem"
                valor={escolhido}
                opcoes={paraEscolher.map((p) => ({ id: p.id, nome: p.nome }))}
                vazio="Escolha"
                aoMudar={setEscolhido}
                aoSair={() => undefined}
              />
              <button
                type="button"
                className={`o-btn o-btn--secondary${ocupado ? " is-loading" : ""}`}
                disabled={!escolhido || ocupado}
                onClick={() => void juntar()}
              >
                Juntar à casa
              </button>
            </div>
          )}
          <button type="button" className="o-btn o-btn--secondary folha-da-casa__fim" onClick={() => irPara("novo")}>
            <Icone nome="userPlus" tamanho={20} />
            Acrescentar um novo
          </button>
        </section>
      </div>
    </Folha>
  );
}

/** Um botão de ícone de uma linha de proprietário: o rótulo diz a quem se
 *  faz o quê, porque o ícone sozinho não o diz a quem ouve o ecrã. */
function BotaoDoDono({ icone, rotulo, desligado = false, aoCarregar }: {
  icone: string;
  rotulo: string;
  desligado?: boolean;
  aoCarregar: () => void;
}) {
  return (
    <button
      type="button"
      className="o-btn o-btn--icon o-btn--ghost o-btn--sm o-pressable"
      aria-label={rotulo}
      title={rotulo}
      disabled={desligado}
      onClick={aoCarregar}
    >
      <Icone nome={icone} tamanho={16} />
    </button>
  );
}

/* --- A conta da renda --------------------------------------------------------------- */

/** A conta para onde a renda se transfere: o titular e o IBAN. Uma por casa,
 *  a do senhorio e nunca a da gestão.
 *
 *  Mudá-la muda o que os residentes vêem na app para pagar, e o que os
 *  contratos gerados a seguir escrevem; os contratos já assinados ficam com a
 *  conta que lá está escrita, e a nota di-lo. */
export function FolhaDaContaDaRenda({ aberta, aoFechar, casaId, aoGuardar }: {
  aberta: boolean;
  aoFechar: () => void;
  casaId: string;
  aoGuardar: (frase: string) => void;
}) {
  const gestao = useGestao();
  const corpo = useRef<HTMLDivElement>(null);
  const erros = useErrosAMostrar();
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [escrita, setEscrita] = useState<ContaDaRenda>({ iban: "", titular: "" });
  const [razao, setRazao] = useState<string | null>(null);

  const linha = gestao?.linhasDasCasas.find((l) => l.casa.id === casaId);
  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta && linha) {
      setEscrita({ ...linha.casa.contaDaRenda });
      erros.recomecar();
      setRazao(null);
    }
  }
  if (!gestao || !linha) return fechada(aoFechar);

  const { casa } = linha;
  const errosDaEscrita = errosDaConta(escrita);

  async function guardar() {
    setRazao(null);
    if (Object.keys(errosDaEscrita).length > 0) {
      erros.tentar();
      focarOPrimeiroErro(corpo.current);
      return;
    }
    const r = await definirContaDaRenda(casa.id, escrita);
    if (!r.ok) {
      setRazao(r.razao);
      return;
    }
    const igual = r.casa.contaDaRenda.iban === casa.contaDaRenda.iban && r.casa.contaDaRenda.titular === casa.contaDaRenda.titular;
    aoGuardar(igual
      ? "A conta da renda ficou como estava."
      : "A conta da renda mudou. Os contratos gerados a seguir escrevem esta; os já assinados ficam com a que lá está.");
  }

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Conta da renda"
      subtitulo={casa.nome}
      rodape={<Rodape aoCancelar={aoFechar} accao="Guardar" aoConfirmar={guardar} />}
    >
      <div ref={corpo} className="folha-da-casa">
        <CamposDaConta
          escrita={escrita}
          aoMudar={(campo, valor) => setEscrita({ ...escrita, [campo]: valor })}
          erroDe={(campo) => erros.erroDe(errosDaEscrita, campo)}
          aoSair={erros.deixar}
        />
        <Nota>
          É a conta do senhorio, e nunca a da gestão. {casa.regime === "inteira" ? "Quem arrenda esta casa passa" : "Os residentes desta casa passam"} a
          vê-la na app para pagar, e os contratos gerados a seguir escrevem-na. Os já assinados ficam com a que lá está.
        </Nota>
        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
    </Folha>
  );
}

/* --- Os dados legais ---------------------------------------------------------------- */

const SITUACOES_DA_LICENCA: { id: LicencaDeUtilizacao["situacao"] | ""; nome: string; descricao?: string }[] = [
  { id: "emitida", nome: "Emitida", descricao: "Com número, data e a câmara que a emitiu." },
  { id: "dispensada", nome: "Dispensada", descricao: "Prédio anterior a 7 de agosto de 1951, que não a exige." },
  { id: "requerida", nome: "Requerida", descricao: "Pedida à câmara e ainda por emitir." },
  { id: "", nome: "Por preencher" },
];

/** Os dados legais que a contratação pede para gerar um contrato da casa: a
 *  identificação predial, o certificado energético (número e validade) e a
 *  licença de utilização, nas três situações que os modelos de casa inteira
 *  conhecem — emitida, dispensada (prédio anterior a 1951) e requerida —, cada
 *  uma com os seus campos.
 *
 *  **Podem ficar a meio**, como a loja deixa: chegam aos poucos, e a ficha e o
 *  documento do contrato dizem o que falta. Só uma data que não existe se
 *  recusa. A licença que os modelos de quarto não sabem escrever — dispensada
 *  ou requerida numa casa por quartos — guarda-se na mesma, que é verdade, e a
 *  nota diz que trava os contratos de quarto. */
export function FolhaDosDadosLegais({ aberta, aoFechar, casaId, aoGuardar }: {
  aberta: boolean;
  aoFechar: () => void;
  casaId: string;
  aoGuardar: (frase: string) => void;
}) {
  const gestao = useGestao();
  const id = useId();
  const corpo = useRef<HTMLDivElement>(null);
  const erros = useErrosAMostrar();
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [escritos, setEscritos] = useState<DadosLegaisEscritos>(dadosLegaisEscritos({}));
  const [razao, setRazao] = useState<string | null>(null);

  const linha = gestao?.linhasDasCasas.find((l) => l.casa.id === casaId);
  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta && linha) {
      setEscritos(dadosLegaisEscritos(linha.casa));
      erros.recomecar();
      setRazao(null);
    }
  }
  if (!gestao || !linha) return fechada(aoFechar);

  const { casa } = linha;
  const lidos = lerDadosLegaisEscritos(escritos);
  const erroDe = (campo: string) => erros.erroDe(lidos.erros, campo);
  const mudar = (campo: keyof DadosLegaisEscritos) => (valor: string) => setEscritos({ ...escritos, [campo]: valor });
  const campo = (c: keyof DadosLegaisEscritos, rotulo: string, extra: { dica?: ReactNode; data?: boolean } = {}) => (
    <CampoDeTexto
      id={`${id}-${c}`}
      rotulo={rotulo}
      dica={extra.dica}
      erro={erroDe(c)}
      valor={escritos[c]}
      aoMudar={mudar(c)}
      aoSair={() => erros.deixar(c)}
      tipo={extra.data ? "date" : "text"}
      autoCapitalize={extra.data ? undefined : "characters"}
    />
  );

  async function guardar() {
    setRazao(null);
    if (!lidos.mudanca) {
      erros.tentar();
      focarOPrimeiroErro(corpo.current);
      return;
    }
    const r = await definirDadosLegais(casa.id, lidos.mudanca);
    if (!r.ok) {
      setRazao(r.razao);
      return;
    }
    aoGuardar("Os dados legais ficaram guardados.");
  }

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Dados legais"
      subtitulo={casa.nome}
      rodape={<Rodape aoCancelar={aoFechar} accao="Guardar" aoConfirmar={guardar} />}
    >
      <div ref={corpo} className="folha-da-casa">
        <CampoDoFormulario
          id={`${id}-predial`}
          rotulo="Identificação predial"
          dica={(
            <>
              A frase da caderneta predial, como o contrato a escreve a seguir à morada: "inscrito na matriz predial
              urbana da freguesia de … sob o artigo …, e descrito na Conservatória do Registo Predial de … sob o n.º …".
            </>
          )}
        >
          {(ligacao) => (
            <textarea
              {...ligacao}
              className="o-textarea"
              rows={4}
              autoComplete="off"
              value={escritos.identificacaoPredial}
              onChange={(e) => mudar("identificacaoPredial")(e.target.value)}
            />
          )}
        </CampoDoFormulario>

        <fieldset className="folha-da-casa__grupo">
          <legend className="o-overline">Certificado energético</legend>
          <div className="condicoes__par">
            {campo("certificadoNumero", "Número", { dica: "Como SCE1249873021." })}
            {campo("certificadoValidade", "Válido até", { data: true })}
          </div>
        </fieldset>

        <fieldset className="folha-da-casa__grupo">
          <legend className="o-overline">Licença de utilização</legend>
          <div className="folha-da-casa__opcoes">
            {SITUACOES_DA_LICENCA.map((s) => (
              <label key={s.id || "por-preencher"} className="o-choice o-choice--radio folha-da-casa__opcao">
                <input
                  type="radio"
                  name={`${id}-licenca`}
                  value={s.id}
                  checked={escritos.licenca === s.id}
                  onChange={() => setEscritos({ ...escritos, licenca: s.id })}
                />
                <span className="o-choice__box" />
                <span className="o-choice__text">
                  <span>{s.nome}</span>
                  {s.descricao && <span className="o-choice__desc">{s.descricao}</span>}
                </span>
              </label>
            ))}
          </div>
          {escritos.licenca === "emitida" && (
            <div className="condicoes__par">
              {campo("licencaNumero", "Número", { dica: "Como 148/2019." })}
              {campo("licencaEmitidaEm", "Emitida a", { data: true })}
            </div>
          )}
          {escritos.licenca === "requerida" && campo("licencaPedidaEm", "Pedida a", { data: true })}
          {(escritos.licenca === "emitida" || escritos.licenca === "requerida") && (
            <CampoDeTexto
              id={`${id}-camara`}
              rotulo="Câmara municipal"
              dica="O nome completo, como o contrato o escreve: Câmara Municipal do Barreiro."
              erro={erroDe("licencaCamara")}
              valor={escritos.licencaCamara}
              aoMudar={mudar("licencaCamara")}
              aoSair={() => erros.deixar("licencaCamara")}
              autoCapitalize="words"
            />
          )}
          {escritos.licenca === "dispensada" && (
            <Nota>O documento que prova a data de construção do prédio vai no Anexo II do contrato.</Nota>
          )}
          {casa.regime === "quartos" && (escritos.licenca === "dispensada" || escritos.licenca === "requerida") && (
            <Nota tom="aviso">
              O modelo de contrato de quarto só prevê a licença emitida. Com esta, não se gera um contrato de quarto
              desta casa até o modelo a prever.
            </Nota>
          )}
        </fieldset>

        <Nota>
          Podem ficar a meio e completar-se depois: a ficha diz o que falta, e sem eles não se gera um contrato desta
          casa.
        </Nota>
        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
    </Folha>
  );
}
