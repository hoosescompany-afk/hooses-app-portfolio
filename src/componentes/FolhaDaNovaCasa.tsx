import { useId, useLayoutEffect, useRef, useState } from "react";
import type { InputHTMLAttributes, ReactNode } from "react";
import { Folha } from "./Folha";
import { BarraDePassos } from "./BarraDePassos";
import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { Nota } from "./Nota";
import { Pessoa } from "./Pessoa";
import { Linhas } from "./Fichas";
import type { Linha } from "./Fichas";
import { CampoDoFormulario, ErroDoCampo } from "./CampoDoFormulario";
import { CamposDoProprietario } from "./CamposDaCasa";
import { Icone } from "../lib/Icone";
import { contagem, euros } from "../lib/formato";
import type { Proprietario, Regime } from "../dados/seed";
import { useGestao } from "../gestao/dados";
import type { VistaDaGestao } from "../gestao/dados";
import { criarCasa, useCasas } from "../casas/loja";
import { CamposDoInvestimento } from "./CamposDoInvestimento";
import { definirInvestimento } from "../investimento/loja";
import {
  INVESTIMENTO_VAZIO, investimentoVazio, lerInvestimento, problemasDoInvestimento, totalDaAquisicao,
} from "../investimento/modelo";
import type { CampoDoInvestimento, InvestimentoEscrito } from "../investimento/modelo";
import {
  CAMPOS_DO_PRECO, ESPACOS_DO_CONJUNTO_TIPICO, MAXIMO_DE_QUARTOS,
  NOVA_CASA_VAZIA, PROPRIETARIO_VAZIO, SEM_PROPRIETARIOS, aplicarATodos, comPreco,
  comQuantosQuartos, dadosDaCasaEscrita, dadosDoProprietarioEscrito, emFrase, errosDaCasa, errosDaConta,
  errosDoProprietario, errosDosQuartos,
  ibanParaMostrar, lerCasaInteira, lerPrecoEscrito, moradaDaCasaEscrita, passosComErros, pedidoDaNovaCasa,
  porPreencherDoProprietario, quartosPropostos, textoDoEspaco, titularProposto,
} from "../casas/novaCasa";
import type {
  CampoDaCasa, CampoDoPreco, CasaEscrita, ContaEscrita, DonoEscrito, NovaCasaEscrita, ProprietarioEscrito,
  QuartoEscrito,
} from "../casas/novaCasa";

/** Os passos, pela ordem do caderno da casa configurável (secção 2): a casa, o
 *  que ela arrenda — os quartos, ou a renda da casa inteira —, o senhorio — os
 *  proprietários e a conta da renda —, os espaços, que só uma casa por quartos
 *  tem, e rever. */
type IdDoPasso = "casa" | "quartos" | "renda" | "senhorio" | "espacos" | "compra" | "rever";

/* Nomes curtos, porque são cinco colunas num telemóvel: "Senhorio" é a palavra
   do contrato para quem é dono e recebe a renda, e cabe onde "Proprietários e
   conta" não cabia. */
const PASSOS: Record<IdDoPasso, { nome: string; dica: string }> = {
  casa: { nome: "Casa", dica: "Onde fica" },
  quartos: { nome: "Quartos", dica: "Nomes e preços" },
  renda: { nome: "Renda", dica: "O preço" },
  senhorio: { nome: "Senhorio", dica: "Donos e conta" },
  espacos: { nome: "Espaços", dica: "O que se reserva" },
  /* O investimento, opcional (caderno `2026-10-12-rentabilidade.md`, ponto 2):
     o Bruno, "são dados que também devemos incluir aquando da criação de uma
     casa". */
  compra: { nome: "Compra", dica: "Opcional" },
  rever: { nome: "Rever", dica: "Confirmar" },
};

const REGIMES: { id: Regime; nome: string; descricao: string }[] = [
  { id: "quartos", nome: "Por quartos", descricao: "Cada quarto com o seu contrato. É o normal." },
  {
    id: "inteira", nome: "Arrendada inteira",
    descricao: "A casa toda a uma pessoa, a um casal ou a uma família, num contrato só.",
  },
];

/* Os nomes curtos das rubricas, como nos campos do "Novo contrato". */
const ROTULOS_DO_PRECO: Record<CampoDoPreco, string> = {
  rendaHabitacional: "Renda", provisaoDeConsumos: "Consumos", taxaDeServicos: "Serviços",
};

/** "Nova casa": o pop-up que regista uma casa, da página Casas.
 *
 *  Uma `Folha` em passos com as peças do "Novo contrato" — a barra dos passos
 *  presa ao topo, o painel branco de cada passo a entrar do lado de onde se vem,
 *  o Voltar em madeira —, porque é o mesmo gesto: escolhas que dependem umas das
 *  outras. O regime decide os passos que vêm a seguir (os quartos ou a renda da
 *  casa inteira, e os espaços só por quartos), e a tipologia propõe quantos
 *  quartos há.
 *
 *  Os dados legais não entram: completam-se na ficha da casa, que já diz o que
 *  falta e que sem eles não se gera um contrato. Os atributos dos quartos, as
 *  regras da casa e o que cada espaço tem também lá ficam: aqui é o que basta
 *  para a casa existir e se poder arrendar.
 *
 *  O que se lê, o que está mal e o pedido que vai à loja vivem em
 *  `casas/novaCasa.ts`, com as palavras da loja; aqui só se ordenam os passos
 *  e se desenham. **Criar casa** chama a loja das casas (`criarCasa`) e entrega
 *  a casa nova a quem abriu o pop-up, que abre a ficha dela. O que deixa de
 *  valer depois de passado — uma casa do mesmo nome criada noutro separador,
 *  entretanto — leva, ao carregar em "Criar casa", ao primeiro passo com erros,
 *  com o erro junto ao campo. Uma recusa da loja que os passos não previssem
 *  aparece no passo de rever, com a razão. */
export function FolhaDaNovaCasa({ aberta, aoFechar, aoCriar }: {
  aberta: boolean;
  aoFechar: () => void;
  /** A casa foi criada: quem abriu leva à ficha dela. */
  aoCriar: (casaId: string) => void;
}) {
  const gestao = useGestao();
  const { casas } = useCasas();
  const id = useId();
  const painel = useRef<HTMLDivElement>(null);
  const proximaChave = useRef(1);

  const [abertaAntes, setAbertaAntes] = useState(false);
  const [passo, setPasso] = useState(0);
  const [sentido, setSentido] = useState<"frente" | "tras">("frente");
  const [escrita, setEscrita] = useState<NovaCasaEscrita>(NOVA_CASA_VAZIA);
  const [quantosEscrito, setQuantosEscrito] = useState("1");
  const [quartosMexidos, setQuartosMexidos] = useState(false);
  const [titularMexido, setTitularMexido] = useState(false);
  const [tentou, setTentou] = useState(false);
  const [deixados, setDeixados] = useState<ReadonlySet<string>>(new Set());
  const [aplicado, setAplicado] = useState<string | null>(null);
  /* O proprietário novo que se está a escrever, e qual é quando se muda um que
     já se acrescentou (`chave`). */
  const [novo, setNovo] = useState<{ chave: string | null; dados: ProprietarioEscrito } | null>(null);
  const [tentouNovo, setTentouNovo] = useState(false);
  const [razao, setRazao] = useState<string | null>(null);
  const [investimento, setInvestimento] = useState<InvestimentoEscrito>(INVESTIMENTO_VAZIO);

  /* Cada abertura começa do princípio. Arruma-se ao abrir, e não ao fechar,
     para a folha sair com o que mostrava em vez de saltar para o primeiro passo
     a meio da animação. */
  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setPasso(0);
      setSentido("frente");
      setEscrita(NOVA_CASA_VAZIA);
      setQuantosEscrito("1");
      setQuartosMexidos(false);
      setTitularMexido(false);
      setTentou(false);
      setDeixados(new Set());
      setAplicado(null);
      setNovo(null);
      setTentouNovo(false);
      setRazao(null);
      setInvestimento(INVESTIMENTO_VAZIO);
    }
  }

  /* Cada passo começa no topo. O corpo da folha é o que rola, e não se
     desenha de novo entre passos: vindo do fim de uma lista de seis quartos, o
     passo do senhorio abria a meio, com o princípio escondido. */
  useLayoutEffect(() => {
    const corpo = painel.current?.closest(".o-modal__body");
    if (corpo) corpo.scrollTop = 0;
  }, [passo]);

  if (!gestao) return null;
  const { hoje } = gestao;

  const porQuartos = escrita.casa.regime === "quartos";
  const ids: IdDoPasso[] = porQuartos
    ? ["casa", "quartos", "senhorio", "espacos", "compra", "rever"]
    : ["casa", "renda", "senhorio", "compra", "rever"];
  const atual = ids[Math.min(passo, ids.length - 1)];

  const erros = passosComErros(escrita, casas);
  const problemasDaCompra = problemasDoInvestimento(investimento, hoje);
  const pedido = pedidoDaNovaCasa(escrita, casas);
  const valido: Record<IdDoPasso, boolean> = {
    casa: !erros.casa,
    quartos: !erros.quartos,
    renda: !erros.casaInteira,
    /* Um proprietário a meio de se escrever não passa: ou se acrescenta, ou se
       cancela. Deixá-lo para trás em silêncio era perdê-lo. */
    senhorio: !erros.senhorio && !novo,
    espacos: true,
    compra: Object.keys(problemasDaCompra).length === 0,
    rever: pedido !== null && !novo,
  };

  /* --- Os erros: quando se mostram ----------------------------------------------
     Um campo a meio não é um erro: o erro aparece quando se sai do campo, ou
     quando se tenta avançar, como no "Novo contrato". */
  const erroDe = (chave: string, erro: string | undefined) => (tentou || deixados.has(chave) ? erro : undefined);
  const sair = (chave: string) => {
    if (!deixados.has(chave)) setDeixados(new Set(deixados).add(chave));
  };

  /* --- Andar entre os passos ------------------------------------------------------ */

  /* Avançar com um passo por acertar não avança: mostra os erros todos e leva o
     foco ao primeiro, que é onde se tem de escrever. Depois de o React os
     desenhar, e por isso no quadro seguinte. */
  function avancar() {
    if (!valido[atual]) {
      setTentou(true);
      if (novo) setTentouNovo(true);
      requestAnimationFrame(() => {
        painel.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-primeiro-erro]')?.focus();
      });
      return;
    }
    /* Saindo da casa, os quartos propõem-se pela tipologia — o T4 com quatro —,
       enquanto não se lhes mexeu. Quem volta atrás e muda a tipologia antes de
       os tocar vê a proposta nova. */
    if (atual === "casa" && porQuartos && !quartosMexidos) {
      const quartos = comQuantosQuartos(escrita.quartos, quartosPropostos(escrita.casa.tipologia));
      setEscrita({ ...escrita, quartos });
      setQuantosEscrito(String(quartos.length));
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
    if (i < passo) {
      setTentou(false);
      setRazao(null);
      setSentido("tras");
      setPasso(i);
    } else if (i === passo + 1) {
      avancar();
    }
  }

  /* --- A casa ----------------------------------------------------------------------- */

  const mudarCasa = (campo: CampoDaCasa, valor: string) =>
    setEscrita({ ...escrita, casa: { ...escrita.casa, [campo]: valor } });

  /* --- Os quartos --------------------------------------------------------------------- */

  function mudarQuartos(quartos: QuartoEscrito[]) {
    setEscrita({ ...escrita, quartos });
    setQuartosMexidos(true);
    setAplicado(null);
  }

  function mudarQuantos(n: number) {
    const quartos = comQuantosQuartos(escrita.quartos, n);
    mudarQuartos(quartos);
    setQuantosEscrito(String(quartos.length));
  }

  /* O número escreve-se também à mão. Só passa a contar quando é um número da
     regra; até lá fica o que estava, e ao sair do campo volta a ele. */
  function escreverQuantos(texto: string) {
    setQuantosEscrito(texto);
    const n = /^\d{1,2}$/.test(texto.trim()) ? Number(texto.trim()) : NaN;
    if (n >= 1 && n <= MAXIMO_DE_QUARTOS && n !== escrita.quartos.length) {
      mudarQuartos(comQuantosQuartos(escrita.quartos, n));
    }
  }

  function mudarQuarto(i: number, campo: "nome" | CampoDoPreco, valor: string) {
    mudarQuartos(escrita.quartos.map((q, j) => {
      if (j !== i) return q;
      return campo === "nome" ? { ...q, nome: valor } : { ...q, ...comPreco(q, campo, valor) };
    }));
  }

  function aplicar() {
    mudarQuartos(aplicarATodos(escrita.quartos));
    const outros = escrita.quartos.length - 1;
    setAplicado(`Os valores do ${escrita.quartos[0].nome.trim() || "primeiro quarto"} passaram ${
      outros === 1 ? "ao outro quarto" : `aos outros ${outros} quartos`}.`);
  }

  /* --- O senhorio --------------------------------------------------------------------- */

  const nomeDoDono = (d: DonoEscrito) =>
    ("novo" in d ? d.novo.nome : gestao.proprietariosParaEscolher.find((p) => p.id === d.id)?.nome ?? "");

  /* Os donos mudam, e o titular da conta acompanha-os enquanto ninguém o
     escreveu: é quase sempre o nome do dono, ou os dos dois num casal. Escrito à
     mão, é de quem o escreveu. */
  function mudarDonos(donos: DonoEscrito[]) {
    const conta = titularMexido ? escrita.conta : { ...escrita.conta, titular: titularProposto(donos.map(nomeDoDono)) };
    setEscrita({ ...escrita, donos, conta });
  }

  const escolher = (proprietarioId: string) => mudarDonos([...escrita.donos, { id: proprietarioId }]);
  const tirar = (i: number) => mudarDonos(escrita.donos.filter((_, j) => j !== i));

  function abrirNovo(chave: string | null) {
    const dono = chave ? escrita.donos.find((d) => "novo" in d && d.chave === chave) : undefined;
    setNovo({ chave, dados: dono && "novo" in dono ? dono.novo : PROPRIETARIO_VAZIO });
    setTentouNovo(false);
    requestAnimationFrame(() => painel.current?.querySelector<HTMLElement>(".nova-casa__novo input")?.focus());
  }

  function guardarNovo() {
    if (!novo) return;
    if (!dadosDoProprietarioEscrito(novo.dados)) {
      setTentouNovo(true);
      requestAnimationFrame(() => {
        painel.current?.querySelector<HTMLElement>('.nova-casa__novo [aria-invalid="true"]')?.focus();
      });
      return;
    }
    const chave = novo.chave ?? `novo-${proximaChave.current++}`;
    const dono: DonoEscrito = { chave, novo: novo.dados };
    const ja = escrita.donos.some((d) => "novo" in d && d.chave === chave);
    mudarDonos(ja ? escrita.donos.map((d) => ("novo" in d && d.chave === chave ? dono : d)) : [...escrita.donos, dono]);
    setNovo(null);
    setTentouNovo(false);
    /* O formulário sai da página com o botão que tinha o foco; o foco vai para o
       botão de acrescentar outro, que fica no mesmo sítio. */
    requestAnimationFrame(() => document.getElementById(`${id}-acrescentar`)?.focus());
  }

  function cancelarNovo() {
    setNovo(null);
    setTentouNovo(false);
    requestAnimationFrame(() => document.getElementById(`${id}-acrescentar`)?.focus());
  }

  function mudarConta(campo: keyof ContaEscrita, valor: string) {
    if (campo === "titular") setTitularMexido(true);
    setEscrita({ ...escrita, conta: { ...escrita.conta, [campo]: valor } });
  }

  /* --- Criar ---------------------------------------------------------------------------- */

  async function confirmar() {
    if (!pedido) {
      /* O que estava certo deixou de estar depois de se passar o passo — uma
         casa com o mesmo nome criada noutro separador, entretanto, que chega
         pelo evento `storage` —: volta-se ao primeiro passo com erros, com os
         erros à vista e o foco no primeiro, como ao tentar avançar. Ficar
         parado no Rever, sem razão nenhuma, era o pior das duas coisas. */
      const comErros: Record<IdDoPasso, boolean> = {
        casa: erros.casa, quartos: erros.quartos, renda: erros.casaInteira, senhorio: erros.senhorio,
        espacos: false, compra: Object.keys(problemasDaCompra).length > 0, rever: false,
      };
      const i = ids.findIndex((p) => comErros[p]);
      if (i < 0) return;
      setTentou(true);
      setRazao(null);
      setSentido("tras");
      setPasso(i);
      requestAnimationFrame(() => {
        painel.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-primeiro-erro]')?.focus();
      });
      return;
    }
    const criada = await criarCasa(pedido);
    if (!criada.ok) {
      setRazao(criada.razao);
      return;
    }
    /* O investimento guarda-se depois da casa, que é quem lhe dá o id. Lido
       outra vez aqui: o passo dele já o deixou passar. Se a base não o guardar,
       a casa fica criada na mesma, e o investimento escreve-se depois na ficha
       dela, que é onde se vai a seguir. */
    const lido = lerInvestimento(investimento, hoje);
    if (lido && !investimentoVazio(lido)) await definirInvestimento(criada.casa.id, lido);
    aoFechar();
    aoCriar(criada.casa.id);
  }

  /* --- O que se mostra -------------------------------------------------------------------- */

  const feito = (p: IdDoPasso) => passo > ids.indexOf(p);
  const marcados = escrita.espacos.filter(Boolean).length;
  const renda = lerCasaInteira(escrita.casaInteira).preco;
  const precoDaCompra = lerInvestimento(investimento, hoje)?.compra?.valor;
  const valores: Record<IdDoPasso, string | null> = {
    casa: feito("casa") ? escrita.casa.nome.trim() : null,
    quartos: feito("quartos") ? contagem(escrita.quartos.length, "quarto", "quartos") : null,
    renda: feito("renda") && renda ? euros(renda.rendaHabitacional) : null,
    senhorio: feito("senhorio") ? contagem(escrita.donos.length, "proprietário", "proprietários") : null,
    espacos: feito("espacos") ? (marcados === 0 ? "Nenhum" : contagem(marcados, "espaço", "espaços")) : null,
    compra: feito("compra") ? (precoDaCompra ? euros(precoDaCompra) : "Sem dados") : null,
    rever: null,
  };

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Nova casa"
      subtitulo="Os dados legais completam-se depois, na ficha"
      cabecalho={
        <BarraDePassos
          rotulo="Passos da nova casa"
          passos={ids.map((p) => ({ ...PASSOS[p], valor: valores[p] }))}
          passo={passo}
          seguinteAlcancavel={valido[atual]}
          aoIr={irPara}
        />
      }
      rodape={
        <>
          <button type="button" className="o-btn marcar__voltar" onClick={passo === 0 ? aoFechar : voltar}>
            {passo === 0 ? "Cancelar" : "Voltar"}
          </button>
          {atual === "rever" ? (
            <BotaoDeGuardar className="o-btn o-btn--primary" aoCarregar={confirmar}>
              Criar casa
            </BotaoDeGuardar>
          ) : (
            <button type="button" className="o-btn o-btn--primary" onClick={avancar}>
              Continuar
            </button>
          )}
        </>
      }
    >
      <div className="marcar nova-casa" data-sentido={sentido}>
        {/* A chave é o passo: o painel de fora sai e o novo entra, que é o que
            dá a transição sem uma linha de JavaScript (`casca.css`). */}
        <div key={atual} ref={painel} className="marcar__ecra nova-casa__ecra">
          {atual === "casa" && (
            <PassoDaCasa
              id={id}
              casa={escrita.casa}
              erros={errosDaCasa(escrita.casa, casas)}
              erroDe={erroDe}
              aoMudar={mudarCasa}
              aoSair={sair}
              aoEscolherRegime={(regime) => setEscrita({ ...escrita, casa: { ...escrita.casa, regime } })}
            />
          )}

          {atual === "quartos" && (
            <PassoDosQuartos
              id={id}
              quartos={escrita.quartos}
              quantosEscrito={quantosEscrito}
              erroDe={erroDe}
              aoSair={sair}
              aoMudarQuantos={mudarQuantos}
              aoEscreverQuantos={escreverQuantos}
              aoAcertarQuantos={() => setQuantosEscrito(String(escrita.quartos.length))}
              aoMudarQuarto={mudarQuarto}
              aoAplicar={aplicar}
              aplicado={aplicado}
            />
          )}

          {atual === "renda" && (
            <PassoDaRenda
              id={id}
              valor={escrita.casaInteira.rendaHabitacional}
              erro={erroDe("renda", lerCasaInteira(escrita.casaInteira).erro)}
              aoMudar={(v) => setEscrita({ ...escrita, casaInteira: { rendaHabitacional: v } })}
              aoSair={() => sair("renda")}
            />
          )}

          {atual === "senhorio" && (
            <PassoDoSenhorio
              id={id}
              gestao={gestao}
              donos={escrita.donos}
              conta={escrita.conta}
              erroDe={erroDe}
              aoSair={sair}
              mostrarSemDonos={tentou && escrita.donos.length === 0}
              aoEscolher={escolher}
              aoTirar={tirar}
              aoAbrirNovo={abrirNovo}
              aoMudarConta={mudarConta}
              novo={novo && (
                <ProprietarioNovo
                  key={novo.chave ?? "novo"}
                  id={id}
                  dados={novo.dados}
                  aMudar={novo.chave !== null}
                  tentou={tentouNovo}
                  pendente={tentou}
                  aoMudar={(dados) => setNovo({ ...novo, dados })}
                  aoGuardar={guardarNovo}
                  aoCancelar={cancelarNovo}
                />
              )}
            />
          )}

          {atual === "espacos" && (
            <PassoDosEspacos
              marcados={escrita.espacos}
              aoMarcar={(i, marcado) =>
                setEscrita({ ...escrita, espacos: escrita.espacos.map((m, j) => (j === i ? marcado : m)) })}
            />
          )}

          {atual === "compra" && (
            <div className="folha-da-casa">
              <CamposDoInvestimento
                id={`${id}-compra`}
                escrita={investimento}
                aoMudar={setInvestimento}
                erroDe={(campo: CampoDoInvestimento) => erroDe(`compra.${campo}`, problemasDaCompra[campo])}
                aoSair={(campo: CampoDoInvestimento) => sair(`compra.${campo}`)}
                comAvaliacao={false}
              />
            </div>
          )}

          {atual === "rever" && (
            <Rever escrita={escrita} nomeDoDono={nomeDoDono} razao={razao} investimento={lerInvestimento(investimento, hoje)} />
          )}
        </div>
      </div>
    </Folha>
  );
}

/* --- Os campos -------------------------------------------------------------------------- */

/** Um campo de escrever, com a etiqueta, a dica e o erro ligados a ele
 *  (`CampoDoFormulario`). O resto dos atributos — o tipo, o teclado, o
 *  preenchimento automático — é de cada campo. */
function CampoEscrito({ id, rotulo, dica, erro, opcional, valor, aoMudar, aoSair, ...atributos }: {
  id: string;
  rotulo: string;
  dica?: ReactNode;
  erro?: string;
  opcional?: boolean;
  valor: string;
  aoMudar: (valor: string) => void;
  aoSair: () => void;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "value" | "onChange" | "onBlur" | "className">) {
  return (
    <CampoDoFormulario id={id} rotulo={rotulo} dica={dica} erro={erro} opcional={opcional}>
      {(ligacao) => (
        <input
          {...atributos}
          {...ligacao}
          className="o-input"
          value={valor}
          onChange={(e) => aoMudar(e.target.value)}
          onBlur={aoSair}
        />
      )}
    </CampoDoFormulario>
  );
}

/** Um valor em euros: o campo com o "€" dentro, à direita, como as rubricas do
 *  "Novo contrato". */
function CampoEmEuros({ id, rotulo, dica, erro, valor, aoMudar, aoSair }: {
  id: string;
  rotulo: string;
  dica?: ReactNode;
  erro?: string;
  valor: string;
  aoMudar: (valor: string) => void;
  aoSair: () => void;
}) {
  return (
    <CampoDoFormulario id={id} rotulo={rotulo} dica={dica} erro={erro}>
      {(ligacao) => (
        <span className="o-input-group o-input-group--trail">
          <input
            {...ligacao}
            className="o-input"
            inputMode="decimal"
            autoComplete="off"
            value={valor}
            onChange={(e) => aoMudar(e.target.value)}
            onBlur={aoSair}
          />
          <span className="o-input-group__trail condicoes__sufixo" aria-hidden="true">€</span>
        </span>
      )}
    </CampoDoFormulario>
  );
}

/* Quem escreve aqui é o gestor, a registar a casa e os dados de outra pessoa:
   sem preenchimento automático, que o browser oferecia-lhe a morada e o nome
   dele. */
const SEM_AUTOMATICO = { autoComplete: "off" } as const;

/* --- 1. A casa ---------------------------------------------------------------------------- */

const DICAS_DA_CASA: Partial<Record<CampoDaCasa, string>> = {
  nome: "O que aparece em toda a app, como Barreiro T4.",
  morada: "A rua, o número e o andar ou a fração.",
  codigoPostal: "Como 2830-000.",
  tipologia: "Como na caderneta: T2, T3, T3+1.",
};

/** O que a casa é e onde fica, e como se arrenda. O código postal e a
 *  localidade lado a lado, e o concelho e o distrito, enquanto couberem: são as
 *  duas metades da mesma pergunta. */
function PassoDaCasa({ id, casa, erros, erroDe, aoMudar, aoSair, aoEscolherRegime }: {
  id: string;
  casa: CasaEscrita;
  erros: Partial<Record<CampoDaCasa, string>>;
  erroDe: (chave: string, erro: string | undefined) => string | undefined;
  aoMudar: (campo: CampoDaCasa, valor: string) => void;
  aoSair: (chave: string) => void;
  aoEscolherRegime: (regime: Regime) => void;
}) {
  const rotulos: Record<CampoDaCasa, string> = {
    nome: "Nome", morada: "Morada", codigoPostal: "Código postal", localidade: "Localidade", concelho: "Concelho",
    distrito: "Distrito", tipologia: "Tipologia",
  };
  const campo = (c: CampoDaCasa, atributos: Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "value"> = {}) => (
    <CampoEscrito
      {...SEM_AUTOMATICO}
      {...atributos}
      id={`${id}-casa-${c}`}
      rotulo={rotulos[c]}
      dica={DICAS_DA_CASA[c]}
      erro={erroDe(`casa.${c}`, erros[c])}
      valor={casa[c]}
      aoMudar={(v) => aoMudar(c, v)}
      aoSair={() => aoSair(`casa.${c}`)}
    />
  );
  return (
    <>
      {campo("nome", { autoCapitalize: "words", spellCheck: false })}
      {campo("morada", { autoCapitalize: "words" })}
      <div className="condicoes__par">
        {campo("codigoPostal", { inputMode: "numeric", spellCheck: false })}
        {campo("localidade", { autoCapitalize: "words" })}
      </div>
      <div className="condicoes__par">
        {campo("concelho", { autoCapitalize: "words" })}
        {campo("distrito", { autoCapitalize: "words" })}
      </div>
      <div className="nova-casa__curto">
        {campo("tipologia", { autoCapitalize: "characters", spellCheck: false })}
      </div>

      {/* Duas opções à vista, com a linha inteira por alvo: escolhem-se com um
          toque, e a descrição diz o que cada uma muda. */}
      <fieldset className="nova-casa__opcoes">
        <legend className="o-field__label">Como se arrenda</legend>
        {REGIMES.map((r) => (
          <label key={r.id} className="o-choice o-choice--radio nova-casa__opcao">
            <input
              type="radio"
              name={`${id}-regime`}
              value={r.id}
              checked={casa.regime === r.id}
              onChange={() => aoEscolherRegime(r.id)}
            />
            <span className="o-choice__box" />
            <span className="o-choice__text">
              <span>{r.nome}</span>
              <span className="o-choice__desc">{r.descricao}</span>
            </span>
          </label>
        ))}
      </fieldset>
    </>
  );
}

/* --- 2. Os quartos --------------------------------------------------------------------------- */

/** Quantos quartos, e o nome e o preço de cada um.
 *
 *  O número escolhe-se com o campo numérico da biblioteca, com o menos e o mais
 *  à mão, e propõe-se pela tipologia. Cada quarto é um grupo com o nome e as
 *  quatro parcelas, e o total por baixo, como as condições do "Novo contrato".
 *  **"Aplicar a todos" vive no primeiro**: o gesto é preencher um e passar os
 *  valores aos outros, e depois acertar a renda dos que pedem outra. */
function PassoDosQuartos({
  id, quartos, quantosEscrito, erroDe, aoSair, aoMudarQuantos, aoEscreverQuantos, aoAcertarQuantos, aoMudarQuarto,
  aoAplicar, aplicado,
}: {
  id: string;
  quartos: QuartoEscrito[];
  quantosEscrito: string;
  erroDe: (chave: string, erro: string | undefined) => string | undefined;
  aoSair: (chave: string) => void;
  aoMudarQuantos: (n: number) => void;
  aoEscreverQuantos: (texto: string) => void;
  aoAcertarQuantos: () => void;
  aoMudarQuarto: (i: number, campo: "nome" | CampoDoPreco, valor: string) => void;
  aoAplicar: () => void;
  aplicado: string | null;
}) {
  const n = quartos.length;
  const { erros } = errosDosQuartos(quartos);
  /* O número escrito à mão que não é da regra diz-se logo — não há nada a meio
     num "40" —, e o vazio não, que é quem apagou para escrever outro. */
  const quantos = quantosEscrito.trim();
  const erroDosQuantos = quantos && !(/^\d{1,2}$/.test(quantos) && Number(quantos) >= 1 && Number(quantos) <= MAXIMO_DE_QUARTOS)
    ? `De 1 a ${MAXIMO_DE_QUARTOS} quartos.`
    : undefined;
  return (
    <>
      <p className="o-body">
        O nome e o preço pedido de cada quarto: a renda, a provisão de consumos e a taxa de serviços, que somam a
        mensalidade. A provisão é também o plafond, o que o quarto pode gastar em água, luz e gás sem acerto.
      </p>
      <CampoDoFormulario
        id={`${id}-quantos`}
        rotulo="Quantos quartos"
        dica="A app cria-os como Quarto 1, Quarto 2, e assim por diante. Os que se acrescentam trazem o preço do primeiro."
        erro={erroDosQuantos}
      >
        {(ligacao) => (
          <div className="o-number nova-casa__quantos">
            <button
              type="button"
              className="o-number__step"
              aria-label="Menos um quarto"
              disabled={n <= 1}
              onClick={() => aoMudarQuantos(n - 1)}
            >
              <Icone nome="minus" tamanho={16} />
            </button>
            <input
              {...ligacao}
              className="o-number__input"
              inputMode="numeric"
              autoComplete="off"
              value={quantosEscrito}
              onChange={(e) => aoEscreverQuantos(e.target.value)}
              onBlur={aoAcertarQuantos}
            />
            <button
              type="button"
              className="o-number__step"
              aria-label="Mais um quarto"
              disabled={n >= MAXIMO_DE_QUARTOS}
              onClick={() => aoMudarQuantos(n + 1)}
            >
              <Icone nome="plus" tamanho={16} />
            </button>
          </div>
        )}
      </CampoDoFormulario>

      {quartos.map((q, i) => {
        const chave = (campo: string) => `quarto.${i}.${campo}`;
        const total = lerPrecoEscrito(q).total;
        return (
          /* A chave é a posição: os quartos só entram e saem pelo fim. */
          <fieldset key={i} className="nova-casa__quarto">
            <legend className="o-overline">{q.nome.trim() || `Quarto ${i + 1}`}</legend>
            <CampoEscrito
              {...SEM_AUTOMATICO}
              id={`${id}-quarto-${i}-nome`}
              rotulo="Nome"
              autoCapitalize="sentences"
              erro={erroDe(chave("nome"), erros[i]?.nome)}
              valor={q.nome}
              aoMudar={(v) => aoMudarQuarto(i, "nome", v)}
              aoSair={() => aoSair(chave("nome"))}
            />
            <div className="nova-casa__rubricas">
              {CAMPOS_DO_PRECO.map((c) => (
                <CampoEmEuros
                  key={c}
                  id={`${id}-quarto-${i}-${c}`}
                  rotulo={ROTULOS_DO_PRECO[c]}
                  erro={erroDe(chave(c), erros[i]?.[c])}
                  valor={q[c]}
                  aoMudar={(v) => aoMudarQuarto(i, c, v)}
                  aoSair={() => aoSair(chave(c))}
                />
              ))}
            </div>
            <p className="condicoes__total">
              <span>Total mensal</span>
              <span className="condicoes__valor">{total !== undefined ? euros(total) : "Por acertar"}</span>
            </p>
            {i === 0 && n > 1 && (
              <>
                <button type="button" className="o-btn o-btn--secondary o-btn--sm nova-casa__aplicar" onClick={aoAplicar}>
                  <Icone nome="copy" tamanho={16} />
                  Aplicar estes valores a todos
                </button>
                {/* Viva desde o princípio, para o que se fez se ouvir. */}
                <div role="status">{aplicado && <Nota>{aplicado}</Nota>}</div>
              </>
            )}
          </fieldset>
        );
      })}

      <Nota>
        A área, a casa de banho, a cama, a varanda ou a janela e a mobília de cada quarto acrescentam-se depois, na
        ficha da casa.
      </Nota>
    </>
  );
}

/* --- 2. A renda da casa inteira ------------------------------------------------------------------- */

/** Numa casa inteira, só a renda: as outras rubricas vão a zero, e a nota diz
 *  porquê (`CasaInteiraEscrita`). */
function PassoDaRenda({ id, valor, erro, aoMudar, aoSair }: {
  id: string;
  valor: string;
  erro?: string;
  aoMudar: (valor: string) => void;
  aoSair: () => void;
}) {
  return (
    <>
      <p className="o-body">A renda que se pede pela casa toda, por mês.</p>
      <div className="nova-casa__curto">
        <CampoEmEuros id={`${id}-renda`} rotulo="Renda" erro={erro} valor={valor} aoMudar={aoMudar} aoSair={aoSair} />
      </div>
      <Nota>
        Numa casa inteira cobra-se só a renda: a água e a luz ficam em nome de quem arrenda, e o modelo de contrato de
        casa inteira não tem provisão de consumos nem taxa de serviços.
      </Nota>
    </>
  );
}

/* --- 3. O senhorio ------------------------------------------------------------------------------ */

/** Quem é dono da casa, e para onde vai a renda.
 *
 *  Em cima os escolhidos, pela ordem do contrato — é a ordem por que se
 *  escolhem —, cada um com o tirar e, os novos, o mudar. Em baixo os que a
 *  organização já tem e ainda não estão escolhidos, cada um a escolher-se com
 *  um toque, e o "Acrescentar proprietário novo", que abre o formulário no
 *  próprio passo. A conta da renda fecha o passo. */
function PassoDoSenhorio({
  id, gestao, donos, conta, erroDe, aoSair, mostrarSemDonos, aoEscolher, aoTirar, aoAbrirNovo, aoMudarConta, novo,
}: {
  id: string;
  gestao: VistaDaGestao;
  donos: DonoEscrito[];
  conta: ContaEscrita;
  erroDe: (chave: string, erro: string | undefined) => string | undefined;
  aoSair: (chave: string) => void;
  mostrarSemDonos: boolean;
  aoEscolher: (proprietarioId: string) => void;
  aoTirar: (i: number) => void;
  aoAbrirNovo: (chave: string | null) => void;
  aoMudarConta: (campo: keyof ContaEscrita, valor: string) => void;
  /** O formulário do proprietário novo, quando está aberto. */
  novo: ReactNode;
}) {
  const escolhidos = new Set(donos.flatMap((d) => ("id" in d ? [d.id] : [])));
  const porEscolher = gestao.proprietariosParaEscolher.filter((p) => !escolhidos.has(p.id));
  const errosDaContaEscrita = errosDaConta(conta);
  /* As casas de cada um, para se saber quem é quem: há donos com o mesmo
     apelido, e é pela casa que o gestor os conhece. */
  const casasDe = (p: Proprietario) => {
    const dele = gestao.casas.filter((c) => c.proprietarios.includes(p.id)).map((c) => c.nome);
    return dele.length > 0 ? emFrase(dele) : "Sem casa";
  };
  const idDoErro = `${id}-sem-donos-erro`;

  return (
    <>
      <p className="o-body">
        Quem é dono da casa e assina os contratos como Senhorio. Com mais de um, assinam todos, pela ordem por que se
        escolhem aqui.
      </p>

      <section className="nova-casa__seccao" aria-labelledby={`${id}-donos`}>
        <h3 id={`${id}-donos`} className="o-overline">Proprietários</h3>
        {donos.length > 0 && (
          <ol className="nova-casa__lista">
            {donos.map((d, i) => {
              const proprietario = "id" in d ? gestao.proprietariosParaEscolher.find((p) => p.id === d.id) : undefined;
              const nome = "novo" in d ? d.novo.nome.trim() : proprietario?.nome ?? "";
              const falta = "novo" in d ? porPreencherDoProprietario(d.novo) : [];
              const legenda = "novo" in d
                ? (falta.length > 0 ? `Novo · por preencher: ${emFrase(falta)}` : "Novo")
                : proprietario ? casasDe(proprietario) : "";
              return (
                <li key={"novo" in d ? d.chave : d.id} className="o-card o-lift nova-casa__dono">
                  <span className="o-card__body residente__item">
                    <Pessoa />
                    <span className="residente__texto">
                      <span className="residente__nome">{nome}</span>
                      <span className="o-caption">{legenda}</span>
                    </span>
                    {"novo" in d && (
                      <button
                        type="button"
                        className="o-btn o-btn--icon o-btn--ghost"
                        aria-label={`Mudar os dados de ${nome}`}
                        onClick={() => aoAbrirNovo(d.chave)}
                      >
                        <Icone nome="edit" tamanho={20} />
                      </button>
                    )}
                    <button
                      type="button"
                      className="o-btn o-btn--icon o-btn--ghost"
                      aria-label={`Tirar ${nome} da casa`}
                      onClick={() => aoTirar(i)}
                    >
                      <Icone nome="trash" tamanho={20} />
                    </button>
                  </span>
                </li>
              );
            })}
          </ol>
        )}
        {mostrarSemDonos && <ErroDoCampo id={idDoErro}>{SEM_PROPRIETARIOS}</ErroDoCampo>}

        {porEscolher.length > 0 && (
          <div className="nova-casa__lista" role="group" aria-labelledby={`${id}-escolher`}>
            <p id={`${id}-escolher`} className="o-caption">Os que a organização já tem:</p>
            {porEscolher.map((p, i) => (
              <button
                key={p.id}
                type="button"
                className="o-card o-card--interactive residente__alvo nova-casa__escolher"
                onClick={() => aoEscolher(p.id)}
                /* Sem donos, o foco vai ao primeiro que se pode escolher — a não
                   ser que se esteja a escrever um novo, e então é lá. */
                data-primeiro-erro={mostrarSemDonos && !novo && i === 0 ? true : undefined}
                aria-describedby={mostrarSemDonos ? idDoErro : undefined}
              >
                <span className="o-card__body residente__item">
                  <Pessoa />
                  <span className="residente__texto">
                    <span className="residente__nome"><span className="o-sr-only">Escolher </span>{p.nome}</span>
                    <span className="o-caption">{casasDe(p)}</span>
                  </span>
                  <Icone nome="plus" className="residente__seta" />
                </span>
              </button>
            ))}
          </div>
        )}

        {novo ?? (
          <button
            type="button"
            id={`${id}-acrescentar`}
            className="o-btn o-btn--secondary nova-casa__acrescentar"
            onClick={() => aoAbrirNovo(null)}
            data-primeiro-erro={mostrarSemDonos && porEscolher.length === 0 ? true : undefined}
          >
            <Icone nome="userPlus" tamanho={20} />
            Acrescentar proprietário novo
          </button>
        )}
      </section>

      <section className="nova-casa__seccao" aria-labelledby={`${id}-conta`}>
        <h3 id={`${id}-conta`} className="o-overline">Conta da renda</h3>
        <CampoEscrito
          {...SEM_AUTOMATICO}
          id={`${id}-conta-iban`}
          rotulo="IBAN"
          dica="A conta do senhorio, e nunca a da gestão: é para lá que a renda se transfere."
          autoCapitalize="characters"
          spellCheck={false}
          erro={erroDe("conta.iban", errosDaContaEscrita.iban)}
          valor={conta.iban}
          aoMudar={(v) => aoMudarConta("iban", v)}
          aoSair={() => aoSair("conta.iban")}
        />
        <CampoEscrito
          {...SEM_AUTOMATICO}
          id={`${id}-conta-titular`}
          rotulo="Titular da conta"
          dica="O nome que o banco mostra a quem transfere. Começa pelo dos proprietários."
          autoCapitalize="words"
          spellCheck={false}
          erro={erroDe("conta.titular", errosDaContaEscrita.titular)}
          valor={conta.titular}
          aoMudar={(v) => aoMudarConta("titular", v)}
          aoSair={() => aoSair("conta.titular")}
        />
      </section>
    </>
  );
}

/** O proprietário novo, no próprio passo do senhorio: o nome, o email e o
 *  telemóvel, que chegam para começar, e o resto do que o contrato pede, que
 *  pode ficar "Por preencher" — como nos inquilinos.
 *
 *  **Os campos são os da folha "Editar proprietário"** (`CamposDoProprietario`,
 *  com a escrita de `escritaDaCasa.ts`): o estado civil da lista, o regime de
 *  bens à parte e o cônjuge que consente só quando a pergunta faz sentido. O
 *  que se escreve aqui edita-se depois na ficha da casa sem se perder nada.
 *
 *  Tem os seus próprios erros e o seu "Acrescentar": é um formulário dentro do
 *  passo, e não o passo. Os erros mostram-se quando se sai de um campo, quando
 *  se carrega em "Acrescentar", ou quando se tenta continuar com ele aberto
 *  (`pendente`), que é quando se diz que falta acabá-lo. */
function ProprietarioNovo({ id, dados, aMudar, tentou, pendente, aoMudar, aoGuardar, aoCancelar }: {
  id: string;
  dados: ProprietarioEscrito;
  aMudar: boolean;
  tentou: boolean;
  pendente: boolean;
  aoMudar: (dados: ProprietarioEscrito) => void;
  aoGuardar: () => void;
  aoCancelar: () => void;
}) {
  const [deixados, setDeixados] = useState<ReadonlySet<string>>(new Set());
  const erros: Readonly<Record<string, string | undefined>> = errosDoProprietario(dados);
  const erroDe = (campo: string) => (tentou || deixados.has(campo) ? erros[campo] : undefined);
  const sair = (campo: string) => {
    if (!deixados.has(campo)) setDeixados(new Set(deixados).add(campo));
  };

  return (
    <div className="nova-casa__novo" role="group" aria-labelledby={`${id}-novo-titulo`}>
      <h4 id={`${id}-novo-titulo`} className="o-overline">
        {aMudar ? "Mudar o proprietário novo" : "Proprietário novo"}
      </h4>
      <CamposDoProprietario
        escrito={dados}
        aoMudar={(mudanca) => aoMudar({ ...dados, ...mudanca })}
        erroDe={erroDe}
        aoSair={sair}
      />

      {pendente && (
        <Nota tom="aviso">Acrescente este proprietário à casa, ou cancele-o, antes de continuar.</Nota>
      )}
      <div className="nova-casa__accoes">
        {/* Com tudo certo e por acrescentar, é aqui que o foco vai quando se
            tenta continuar: é o que falta fazer. */}
        <button
          type="button"
          className="o-btn o-btn--secondary"
          onClick={aoGuardar}
          data-primeiro-erro={pendente ? true : undefined}
        >
          {aMudar ? "Guardar" : "Acrescentar à casa"}
        </button>
        <button type="button" className="o-btn o-btn--ghost" onClick={aoCancelar}>Cancelar</button>
      </div>
    </div>
  );
}

/* --- 4. Os espaços ------------------------------------------------------------------------------ */

/** O conjunto típico da tabela 5.2, já marcado, para tirar o que a casa não
 *  tem. O resto — o que cada um tem, onde fica, os horários, os espaços que não
 *  se reservam — faz-se na ficha da casa, onde a folha do espaço tem os campos
 *  todos. */
function PassoDosEspacos({ marcados, aoMarcar }: {
  marcados: boolean[];
  aoMarcar: (i: number, marcado: boolean) => void;
}) {
  const nenhum = marcados.every((m) => !m);
  return (
    <>
      <p className="o-body">
        Os espaços e equipamentos comuns que os residentes reservam. Vêm marcados os da tabela 5.2 do Regulamento
        Interno: desmarque os que a casa não tem.
      </p>
      <div className="nova-casa__lista">
        {ESPACOS_DO_CONJUNTO_TIPICO.map((e, i) => (
          /* O cartão inteiro é o alvo da caixa, e eleva-se como os itens das
             outras listas; o foco vê-se na caixa. */
          <label key={e.nome} className="o-card o-card--interactive residente__alvo nova-casa__marcavel">
            <span className="o-card__body residente__item">
              <span className="residente__icone"><Icone nome={e.icone} tamanho={24} /></span>
              <span className="residente__texto">
                <span className="residente__nome">{e.nome}</span>
                <span className="o-caption">{textoDoEspaco(e)}</span>
              </span>
              <span className="o-choice">
                <input type="checkbox" checked={marcados[i]} onChange={(ev) => aoMarcar(i, ev.target.checked)} />
                <span className="o-choice__box" />
              </span>
            </span>
          </label>
        ))}
      </div>
      {nenhum ? (
        <Nota tom="aviso">
          Sem espaços, os residentes desta casa não têm Reservas nem Utilização no menu, até se acrescentarem na ficha.
        </Nota>
      ) : (
        <Nota>
          O que cada um tem, onde fica e os horários, e outros espaços — os que não se reservam, como a entrada e o
          corredor —, acrescentam-se e mudam-se na ficha da casa.
        </Nota>
      )}
    </>
  );
}

/* --- 5. Rever ----------------------------------------------------------------------------------- */

/** O resumo do que se vai criar, e o que acontece a seguir. Os valores um a um,
 *  para se conferirem antes de a casa existir: depois mudam-se na ficha, mas a
 *  morada e o código postal são os que o contrato vai escrever. */
function Rever({ escrita, nomeDoDono, razao, investimento }: {
  escrita: NovaCasaEscrita;
  nomeDoDono: (d: DonoEscrito) => string;
  razao: string | null;
  /** O que se escreveu no passo da compra, lido; vazio sem nada. */
  investimento: ReturnType<typeof lerInvestimento>;
}) {
  const dados = dadosDaCasaEscrita(escrita.casa);
  const porQuartos = escrita.casa.regime === "quartos";
  const renda = lerCasaInteira(escrita.casaInteira).preco;
  const espacos = ESPACOS_DO_CONJUNTO_TIPICO.filter((_, i) => escrita.espacos[i]).map((e) => e.nome);
  const nomes = escrita.donos.map((d) => nomeDoDono(d).trim());

  const doQueSeArrenda: Linha[] = porQuartos
    ? escrita.quartos.map((q) => {
      const total = lerPrecoEscrito(q).total;
      return { rotulo: q.nome.trim(), valor: total !== undefined ? euros(total) : "" };
    })
    : [{ rotulo: "Renda", valor: renda ? euros(renda.rendaHabitacional) : "" }];

  return (
    <div className="o-stack nova-casa__rever">
      <Linhas
        linhas={[
          { rotulo: "Casa", valor: dados.nome },
          { rotulo: "Morada", valor: moradaDaCasaEscrita(escrita.casa) },
          { rotulo: "Concelho", valor: dados.concelho },
          { rotulo: "Distrito", valor: dados.distrito },
          { rotulo: "Tipologia", valor: dados.tipologia },
          {
            rotulo: "Regime",
            valor: porQuartos ? `Por quartos · ${contagem(escrita.quartos.length, "quarto", "quartos")}` : "Arrendada inteira",
          },
        ]}
      />
      <section className="o-stack">
        <h3 className="o-overline">{porQuartos ? "Mensalidade pedida" : "Preço pedido"}</h3>
        <Linhas linhas={doQueSeArrenda} />
      </section>
      <section className="o-stack">
        <h3 className="o-overline">Senhorio</h3>
        <Linhas
          linhas={[
            { rotulo: nomes.length > 1 ? "Proprietários" : "Proprietário", valor: emFrase(nomes) },
            { rotulo: "IBAN", valor: ibanParaMostrar(escrita.conta.iban) },
            { rotulo: "Titular da conta", valor: escrita.conta.titular.trim() },
          ]}
        />
      </section>
      {porQuartos && (
        <section className="o-stack">
          <h3 className="o-overline">A casa</h3>
          <Linhas
            linhas={[
              { rotulo: "Espaços", valor: espacos.length > 0 ? emFrase(espacos) : "Nenhum" },
              { rotulo: "Regras da casa", valor: "As do Regulamento Interno" },
            ]}
          />
        </section>
      )}
      {investimento && !investimentoVazio(investimento) && (
        <section className="o-stack">
          <h3 className="o-overline">Investimento</h3>
          <Linhas
            linhas={[
              ...(investimento.compra ? [{ rotulo: "Preço de compra", valor: euros(investimento.compra.valor) }] : []),
              ...(investimento.aquisicao ? [{ rotulo: "Custos de aquisição", valor: euros(totalDaAquisicao(investimento.aquisicao)) }] : []),
              ...(investimento.area ? [{ rotulo: "Área", valor: `${investimento.area.toLocaleString("pt-PT")} m²` }] : []),
            ]}
          />
        </section>
      )}
      <section className="o-stack">
        <h3 className="o-overline">A seguir</h3>
        <ol className="novo-contrato__seguir">
          <li>A casa entra nas Casas, e abre-se a ficha dela.</li>
          <li>
            Na ficha completam-se os dados legais: a identificação predial, o certificado energético e a licença de
            utilização. Sem eles não se gera um contrato desta casa.
          </li>
          <li>
            Os créditos da casa, também o que pagou a compra, acrescentam-se na ficha, na secção Créditos: as Despesas
            e os Relatórios contam as prestações a partir deles.
          </li>
          <li>
            {porQuartos
              ? "Os quartos ficam logo no \"Novo contrato\", para se prepararem os contratos de cada um."
              : "A casa fica logo no \"Novo contrato\", para se preparar o contrato de quem a vai arrendar."}
          </li>
        </ol>
      </section>
      <Nota>
        A casa fica guardada no servidor, e aparece logo em todos os aparelhos de quem gere a organização.
      </Nota>
      <div role="status">{razao && <Nota tom="alerta">{razao}</Nota>}</div>
    </div>
  );
}
