import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { DragEvent as EventoDeArrasto, InputHTMLAttributes, ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { Folha } from "./Folha";
import { BarraDePassos } from "./BarraDePassos";
import { Nota } from "./Nota";
import { Linhas } from "./Fichas";
import type { Linha } from "./Fichas";
import { CampoDoFormulario, ErroDoCampo } from "./CampoDoFormulario";
import { Seletor } from "./Seletor";
import {
  aplicarLeitura, camposAVista, chaveDoCampo, devolucaoPossivel, eImagem, escritaDoContratoLido, fimEscrito,
  fraseDoCampo, importacaoEmBranco, juntarProblemas, lerValor, pedidoDaImportacao, problemasDoFormulario,
  problemasSemCampo, temOpcionais, textoDaDuracao, titularEmBranco,
} from "./escritaDaImportacao";
import type { ImportacaoEscrita, LeituraNaFolha, PrazoPor, TitularEscrito } from "./escritaDaImportacao";
import { TEXTO_MINIMO, arrumarTexto, lerContrato } from "../contratacao/leituraDoContrato";
import { textoDoPdf } from "../contratacao/textoDoPdf";
import { Icone } from "../lib/Icone";
import { euros } from "../lib/formato";
import { RUBRICAS, totalMensal } from "../dados/seed";
import type { DocumentoDeIdentificacao, Inquilino, TipoDeUnidade } from "../dados/seed";
import { useGestao } from "../gestao/dados";
import type { LinhaDeUnidade, VistaDaGestao } from "../gestao/dados";
import {
  SEM_PAGAMENTOS_DO_IMPORTADO, fichaDoContrato, nomesDosTitulares, ondeFica, textoDasFinancas, textoDoPeriodo,
} from "../gestao/contratos";
import { dia, diaCurto } from "../gestao/quartos";
import { importarContrato, verificarImportacao } from "../contratacao/lojaDosImportados";
import { PESSOAS, QuemArrenda, garantirEmpresa, problemasDeQuemArrenda } from "./QuemArrenda";
import type { QuemArrendaEscolhido } from "./QuemArrenda";
import { useEmpresas } from "../empresas/loja";
import { novoIdDaEmpresa } from "../empresas/modelo";
import { PASSOS_DA_IMPORTACAO, TIPOS_DO_FICHEIRO_IMPORTADO, primeiroPassoPorAcertar } from "../contratacao/importados";
import type { PassoDaImportacao, PedidoDeImportacao, ProblemaDaImportacao } from "../contratacao/importados";
import { ESTADOS_CIVIS, TIPOS_DE_DOCUMENTO, comMaiuscula } from "../contratacao/formularioDoConvite";

/** Os passos, pela ordem do caderno de 11 de outubro de 2026 (secção 3): o
 *  ficheiro, a unidade, as condições, os titulares, e rever. Os quatro
 *  primeiros são os de `importados.ts`, que diz o que falta em cada um. */
type IdDoPasso = PassoDaImportacao | "rever";

const IDS: readonly IdDoPasso[] = [...PASSOS_DA_IMPORTACAO, "rever"];

const PASSOS: Record<IdDoPasso, { nome: string; dica: string }> = {
  ficheiro: { nome: "Ficheiro", dica: "O assinado" },
  unidade: { nome: "Unidade", dica: "Qual" },
  condicoes: { nome: "Condições", dica: "Datas e valores" },
  titulares: { nome: "Titulares", dica: "Quem assinou" },
  rever: { nome: "Rever", dica: "Confirmar" },
};

/** Em que vai a leitura do ficheiro: nenhum, a ler, lido (os passos vêm
 *  preenchidos), um PDF lido em que não se encontrou nada do que a importação
 *  pede, uma fotografia ou um PDF sem texto (preenchem-se à mão), ou uma
 *  leitura que falhou. */
type EstadoDaLeitura = "nada" | "aLer" | "lida" | "nadaEncontrado" | "imagem" | "semTexto" | "falhou";

/** Uma leitura sem nada, para desfazer a anterior com o `aplicarLeitura`. */
const SEM_LEITURA: LeituraNaFolha = { escrita: {}, titulares: [], porLer: [], avisos: [] };

const ePdf = (f: File) => f.type === "application/pdf" || (!f.type && /\.pdf$/i.test(f.name));

/** Tudo o que há por acertar, contra o que a app sabe agora: as regras da loja
 *  (`verificarImportacao`, que lê as lojas no momento) e o algarismo de
 *  controlo do NIF, que é só do formulário. */
function problemasDe(pedido: PedidoDeImportacao, pessoas: readonly Inquilino[]): ProblemaDaImportacao[] {
  const daLoja = verificarImportacao(pedido);
  return juntarProblemas(daLoja, problemasDoFormulario(pedido, daLoja, pessoas));
}

/** "Importar contrato": o pop-up que traz para a app um contrato já assinado
 *  fora dela, com o ficheiro (caderno `docs/cadernos/2026-10-11-modelos-e-
 *  importar-contrato.md`, secção 3).
 *
 *  **As peças são as do "Novo contrato"**, e de propósito: a `Folha` em passos,
 *  a barra dos passos presa ao topo, o painel branco de cada passo a entrar do
 *  lado de onde se vem, as unidades em cartões, os campos das condições, os
 *  grupos dos titulares e o Voltar em madeira. Quem preparou um contrato sabe
 *  importar outro. O que muda é o que se pede: aqui copia-se um papel que já
 *  está assinado, e por isso nada se propõe — nem a renda que a unidade pede,
 *  nem doze meses —, há a data em que se celebrou, o prazo pode ser de um mês
 *  ou pelo dia em que acaba, e os titulares são quantos o contrato tiver.
 *
 *  **Nenhum passo deixa seguir sem os obrigatórios, e cada um diz o que
 *  falta**, junto ao campo: as frases são as das regras (`importados.ts`), e
 *  aparecem quando se sai do campo ou quando se tenta avançar, como no "Novo
 *  contrato". A sobreposição a outro contrato da mesma unidade diz-se nas
 *  condições, no início, e o email que já é de outra pessoa no titular dele —
 *  são as recusas da contratação, ditas antes de se carregar em "Importar".
 *
 *  "Importar" confere tudo outra vez (outro separador pode ter mudado alguma
 *  coisa), guarda o ficheiro no servidor e o contrato na loja
 *  (`importarContrato`), e abre a ficha do contrato. Uma recusa leva ao passo
 *  por acertar; a que não é de passo nenhum — o browser que não guardou o
 *  ficheiro — diz-se no passo de rever, com a razão. */
export function FolhaDeImportar({ aberta, aoFechar }: { aberta: boolean; aoFechar: () => void }) {
  const gestao = useGestao();
  const navegar = useNavigate();
  const id = useId();
  const painel = useRef<HTMLDivElement>(null);
  /* Se a folha ainda está aberta quando a importação acaba: fechada a meio, o
     contrato importa-se na mesma, e aparece na lista, mas não se arrasta quem
     já saiu para a ficha dele. */
  const viva = useRef(aberta);
  /* Cada leitura de um PDF tem um número: a resposta de uma que já não é a de
     agora (outro ficheiro, a folha fechada e aberta de novo) não se usa. */
  const pedidoDeLeitura = useRef(0);
  useEffect(() => {
    viva.current = aberta;
    pedidoDeLeitura.current += 1;
  }, [aberta]);

  const [abertaAntes, setAbertaAntes] = useState(false);
  const [passo, setPasso] = useState(0);
  const [sentido, setSentido] = useState<"frente" | "tras">("frente");
  const [escrita, setEscrita] = useState<ImportacaoEscrita>(importacaoEmBranco);
  const [proximaChave, setProximaChave] = useState(1);
  const [tentou, setTentou] = useState(false);
  const [deixados, setDeixados] = useState<ReadonlySet<string>>(new Set());
  const [abertos, setAbertos] = useState<ReadonlySet<number>>(new Set());
  const [aArrastar, setAArrastar] = useState(false);
  const [aImportar, setAImportar] = useState(false);
  const [razao, setRazao] = useState<string | null>(null);
  const [leitura, setLeitura] = useState<LeituraNaFolha | null>(null);
  const [estadoDaLeitura, setEstadoDaLeitura] = useState<EstadoDaLeitura>("nada");
  /* Quem arrenda: pessoas, ou uma empresa, que é a parte do contrato e tem de
     ter o NIPC (caderno da empresa arrendatária). A empresa nova cria-se ao
     importar, com o id fixado ao abrir. */
  const empresas = useEmpresas();
  const [quem, setQuem] = useState<QuemArrendaEscolhido>(PESSOAS);
  const [idDaEmpresaNova, setIdDaEmpresaNova] = useState(novoIdDaEmpresa);
  /* O que a folha tem agora, para a leitura de um PDF, que acaba depois de um
     `await`, escrever por cima do que lá está e não do que lá estava. */
  const agora = useRef({ escrita, proximaChave, leitura });
  useEffect(() => { agora.current = { escrita, proximaChave, leitura }; });

  /* Cada abertura começa do princípio. Arruma-se ao abrir, e não ao fechar,
     para a folha sair com o que mostrava em vez de saltar para o primeiro
     passo a meio da animação. */
  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setPasso(0);
      setSentido("frente");
      setEscrita(importacaoEmBranco());
      setProximaChave(1);
      setTentou(false);
      setDeixados(new Set());
      setAbertos(new Set());
      setAArrastar(false);
      setAImportar(false);
      setRazao(null);
      setLeitura(null);
      setEstadoDaLeitura("nada");
      setQuem(PESSOAS);
      setIdDaEmpresaNova(novoIdDaEmpresa());
    }
  }

  const hoje = gestao?.hoje ?? "";
  const linha = gestao?.unidades.find((l) => l.unidade.id === escrita.unidadeId);
  const tipo = linha?.unidade.tipo;
  const pessoas = gestao ? gestao.inquilinos.map((l) => l.inquilino) : [];
  /* Com uma empresa, o pedido leva-a: a nova vai como "nova" até se criar. */
  const comAEmpresa = (p: PedidoDeImportacao): PedidoDeImportacao => (quem.tipo === "pessoas"
    ? p
    : { ...p, empresaId: quem.tipo === "empresa" ? quem.empresaId ?? "" : "nova" });
  const pedido = comAEmpresa(pedidoDaImportacao(escrita, tipo, hoje));
  /* Contados de novo quando os campos mudam e quando muda o que a gestão vê —
     o `useGestao` muda com as lojas, e é contra elas que se confere. Conferir
     lê as lojas, e por isso não se faz a cada desenho. */
  const problemas = useMemo(() => {
    if (!gestao) return [];
    const doTipo = gestao.unidades.find((l) => l.unidade.id === escrita.unidadeId)?.unidade.tipo;
    const daEmpresa = Object.values(problemasDeQuemArrenda(quem, empresas, { completa: true }))
      .map((frase): ProblemaDaImportacao => ({ passo: "titulares", campo: "empresa", frase }));
    return [
      ...problemasDe(comAEmpresa(pedidoDaImportacao(escrita, doTipo, gestao.hoje)), gestao.inquilinos.map((l) => l.inquilino)),
      ...daEmpresa,
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gestao, escrita, quem, empresas]);

  if (!gestao) return null;

  const atual = IDS[Math.min(passo, IDS.length - 1)];
  const doPasso = (p: IdDoPasso) => (p === "rever" ? problemas : problemas.filter((x) => x.passo === p));
  const valido = (p: IdDoPasso) => doPasso(p).length === 0;

  /* --- Os erros ---------------------------------------------------------------
     Um campo a meio não é um erro: o erro de um campo aparece quando se sai
     dele, ou quando se tenta avançar. */
  const titularDe = (i?: number) => (i === undefined ? undefined : escrita.titulares[i]);
  const erroDe = (campo: string, i?: number) =>
    (tentou || deixados.has(chaveDoCampo(campo, titularDe(i))) ? fraseDoCampo(problemas, campo, i) : undefined);
  const deixar = (campo: string, i?: number) => {
    const chave = chaveDoCampo(campo, titularDe(i));
    if (!deixados.has(chave)) setDeixados(new Set(deixados).add(chave));
  };

  /* --- Andar entre os passos -------------------------------------------------- */

  /* Leva o foco ao primeiro campo em erro, depois de o React o desenhar. */
  function focarOPrimeiroErro() {
    requestAnimationFrame(() => {
      painel.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-primeiro-erro]')?.focus();
    });
  }

  function avancar() {
    /* Enquanto o PDF se lê, os passos seguintes ainda vão mudar. */
    if (estadoDaLeitura === "aLer") return;
    if (!valido(atual)) {
      setTentou(true);
      focarOPrimeiroErro();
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
    if (i < passo) {
      setTentou(false);
      setRazao(null);
      setSentido("tras");
      setPasso(i);
    } else if (i === passo + 1) {
      avancar();
    }
  }

  /* Para o primeiro passo com alguma coisa por acertar, com os erros à vista:
     é para onde o "Importar" leva quando a conferência de agora já não é a de
     quando se passou por ele. */
  function irAoPorAcertar(lista: readonly ProblemaDaImportacao[]): boolean {
    const onde = primeiroPassoPorAcertar(lista);
    if (!onde) return false;
    setTentou(true);
    setSentido("tras");
    setPasso(IDS.indexOf(onde));
    focarOPrimeiroErro();
    return true;
  }

  /* --- As escolhas ------------------------------------------------------------- */

  const mudar = (mais: Partial<ImportacaoEscrita>) => setEscrita({ ...escrita, ...mais });

  /* Outro ficheiro, ou nenhum: o que a leitura do anterior escreveu e ninguém
     mudou sai logo, antes de se saber se o novo se lê, numa só escrita com o
     ficheiro de agora. Sem isto, trocar o PDF de um contrato pela fotografia de
     outro deixava nos passos as datas, os valores e as pessoas do primeiro, com
     a nota a dizer que se preenchem à mão. O que a gestão mudou fica. */
  function trocarFicheiro(ficheiro: File | null) {
    const feito = aplicarLeitura(escrita, leitura, SEM_LEITURA, proximaChave);
    const nova = { ...feito.escrita, ficheiro };
    setEscrita(nova);
    setProximaChave(feito.proximaChave);
    setLeitura(null);
    /* A leitura do novo, que acaba depois de um `await`, escreve por cima disto,
       e não do que estava antes de o desenho seguinte acertar o `agora`. */
    agora.current = { escrita: nova, proximaChave: feito.proximaChave, leitura: null };
  }

  function receberFicheiro(lista: FileList | null) {
    const primeiro = lista?.[0];
    if (!primeiro) return;
    trocarFicheiro(primeiro);
    /* Um ficheiro que não serve diz-se logo, e não só ao avançar. */
    deixar("ficheiro");
    setRazao(null);
    void lerOFicheiro(primeiro);
  }

  /* O PDF lê-se aqui, no browser (`textoDoPdf`), e o que se leu vai para os
     passos seguintes (`escritaDoContratoLido`), que a troca do ficheiro já
     limpou do que a leitura de outro lá tinha posto. Uma fotografia, ou um PDF
     que é uma digitalização, não tem texto, e um PDF de outra coisa (o
     regulamento, uma liquidação) não diz nada do que a importação pede: os
     passos preenchem-se à mão, como antes, e o passo do ficheiro di-lo. */
  async function lerOFicheiro(ficheiro: File) {
    const pedido = ++pedidoDeLeitura.current;
    if (!ePdf(ficheiro)) {
      setEstadoDaLeitura(eImagem(ficheiro) ? "imagem" : "nada");
      return;
    }
    setEstadoDaLeitura("aLer");
    try {
      const texto = await textoDoPdf(await ficheiro.arrayBuffer());
      if (pedido !== pedidoDeLeitura.current || !gestao) return;
      if (arrumarTexto(texto).length < TEXTO_MINIMO) {
        setEstadoDaLeitura("semTexto");
        return;
      }
      /* Os emails que não são de arrendatários: o da gestora e os dos
         proprietários, que o contrato escreve nos canais de comunicação. */
      const fora = [gestao.entidadeGestora.email, ...gestao.proprietariosParaEscolher.map((p) => p.email)]
        .filter((e) => e.trim() !== "");
      const nova = escritaDoContratoLido(lerContrato(texto, fora), gestao.unidades);
      if (Object.keys(nova.escrita).length === 0 && nova.titulares.length === 0) {
        setEstadoDaLeitura("nadaEncontrado");
        return;
      }
      const { escrita: atual, proximaChave: chave } = agora.current;
      const feito = aplicarLeitura(atual, null, nova, chave);
      setEscrita({ ...feito.escrita, ficheiro });
      setProximaChave(feito.proximaChave);
      setLeitura(feito.leitura);
      setEstadoDaLeitura("lida");
    } catch {
      if (pedido === pedidoDeLeitura.current) setEstadoDaLeitura("falhou");
    }
  }

  function tirarFicheiro() {
    pedidoDeLeitura.current += 1;
    setEstadoDaLeitura("nada");
    trocarFicheiro(null);
  }

  function largarFicheiro(evento: EventoDeArrasto<HTMLLabelElement>) {
    evento.preventDefault();
    setAArrastar(false);
    receberFicheiro(evento.dataTransfer.files);
  }

  /* Escolher a unidade avança, como os espaços da reserva — a não ser que ela
     não sirva (a casa sem proprietários, que são o senhorio): então fica, e
     diz porquê. */
  function escolherUnidade(l: LinhaDeUnidade) {
    const nova = { ...escrita, unidadeId: l.unidade.id };
    setEscrita(nova);
    const daUnidade = problemasDe(pedidoDaImportacao(nova, l.unidade.tipo, hoje), pessoas)
      .filter((p) => p.passo === "unidade");
    if (daUnidade.length > 0) {
      setTentou(true);
      return;
    }
    setTentou(false);
    setSentido("frente");
    setPasso(passo + 1);
  }

  /* Passar da duração ao dia em que acaba leva o dia que a duração dava, para
     não se ter de escrever de novo o que já se lia. */
  function escolherPrazo(por: PrazoPor) {
    const fim = fimEscrito(escrita);
    mudar(por === "fim" && !escrita.fim && fim ? { prazoPor: por, fim } : { prazoPor: por });
  }

  function mudarTitular(i: number, mais: Partial<TitularEscrito>) {
    setEscrita({ ...escrita, titulares: escrita.titulares.map((t, j) => (j === i ? { ...t, ...mais } : t)) });
  }

  function acrescentarTitular() {
    setEscrita({ ...escrita, titulares: [...escrita.titulares, titularEmBranco(proximaChave)] });
    setProximaChave(proximaChave + 1);
  }

  function tirarTitular(i: number) {
    setEscrita({ ...escrita, titulares: escrita.titulares.filter((_, j) => j !== i) });
  }

  function alternarOpcionais(chave: number) {
    const proximos = new Set(abertos);
    if (proximos.has(chave)) proximos.delete(chave);
    else proximos.add(chave);
    setAbertos(proximos);
  }

  async function importar() {
    if (aImportar || !gestao) return;
    /* Outra vez, contra o que há agora: outro separador pode ter importado ou
       assinado um contrato da mesma unidade desde o último desenho. */
    if (irAoPorAcertar(problemas)) return;
    setAImportar(true);
    setRazao(null);
    const daEmpresa = await garantirEmpresa(quem, idDaEmpresaNova);
    if (!daEmpresa.ok) {
      setAImportar(false);
      setRazao(daEmpresa.razao);
      return;
    }
    if (daEmpresa.empresaId) setQuem({ tipo: "empresa", empresaId: daEmpresa.empresaId });
    const feito = await importarContrato(
      daEmpresa.empresaId ? { ...pedido, empresaId: daEmpresa.empresaId } : pedido,
    );
    setAImportar(false);
    if (feito.ok) {
      if (viva.current) {
        aoFechar();
        navegar(fichaDoContrato(feito.contrato.id));
      }
      return;
    }
    /* Uma recusa que é de um passo leva lá; a que não é — o browser que não
       guardou o ficheiro — fica aqui, com a razão. */
    if (!irAoPorAcertar(problemasDe(pedido, pessoas))) setRazao(feito.razao);
  }

  /* --- O que se mostra --------------------------------------------------------- */

  const lidas = valido("rever") && linha ? pedido : null;
  const valores: Record<IdDoPasso, string | null> = {
    ficheiro: escrita.ficheiro ? (eImagem(escrita.ficheiro) ? "Imagem" : "PDF") : null,
    unidade: linha ? linha.unidade.nome : null,
    condicoes: passo > IDS.indexOf("condicoes") && escrita.inicio ? diaCurto(escrita.inicio, hoje) : null,
    titulares: passo > IDS.indexOf("titulares") ? String(escrita.titulares.length) : null,
    rever: null,
  };
  /* O que está por acertar num passo e não tem campo à vista: diz-se no fim
     dele, para não ficar um "Continuar" que não continua sem razão. */
  const semCampo = atual === "rever" ? [] : problemasSemCampo(problemas, atual, escrita, tipo, hoje);

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Importar contrato"
      subtitulo="Um contrato já assinado fora da app"
      cabecalho={
        <BarraDePassos
          rotulo="Passos da importação"
          passos={IDS.map((p) => ({ ...PASSOS[p], valor: valores[p] }))}
          passo={passo}
          seguinteAlcancavel={valido(atual)}
          aoIr={irPara}
        />
      }
      rodape={
        <>
          <button type="button" className="o-btn marcar__voltar" onClick={passo === 0 ? aoFechar : voltar}>
            {passo === 0 ? "Cancelar" : "Voltar"}
          </button>
          {atual === "rever" ? (
            <button
              type="button"
              className="o-btn o-btn--primary"
              aria-disabled={aImportar || undefined}
              onClick={() => { void importar(); }}
            >
              {aImportar ? "A importar…" : "Importar"}
            </button>
          ) : (
            <button
              type="button"
              className="o-btn o-btn--primary"
              aria-disabled={estadoDaLeitura === "aLer" || undefined}
              onClick={avancar}
            >
              {estadoDaLeitura === "aLer" ? "A ler o contrato…" : "Continuar"}
            </button>
          )}
        </>
      }
    >
      <div className="marcar novo-contrato importar" data-sentido={sentido}>
        {/* A chave é o passo: o painel de fora sai e o novo entra, que é o que
            dá a transição sem uma linha de JavaScript (`casca.css`). */}
        <div key={atual} ref={painel} className="marcar__ecra novo-contrato__ecra importar__ecra">
          {atual === "ficheiro" && (
            <PassoDoFicheiro
              id={id}
              ficheiro={escrita.ficheiro}
              erro={erroDe("ficheiro")}
              aArrastar={aArrastar}
              aoArrastar={setAArrastar}
              aoReceber={receberFicheiro}
              aoLargar={largarFicheiro}
              aoTirar={tirarFicheiro}
              estadoDaLeitura={estadoDaLeitura}
              leitura={leitura}
              escrita={escrita}
              linha={linha}
            />
          )}

          {atual === "unidade" && (
            <PassoDaUnidade
              id={id}
              gestao={gestao}
              escolhida={escrita.unidadeId}
              erro={erroDe("unidadeId")}
              aoEscolher={escolherUnidade}
            />
          )}

          {atual === "condicoes" && (
            <PassoDasCondicoes
              id={id}
              escrita={escrita}
              tipo={tipo}
              hoje={hoje}
              erroDe={erroDe}
              aoMudar={mudar}
              aoSair={deixar}
              aoEscolherPrazo={escolherPrazo}
            />
          )}

          {atual === "titulares" && (
            <QuemArrenda
              id={`${id}-quem`}
              escolha={quem}
              empresas={empresas}
              mostrarErros={tentou}
              completa
              aoMudar={(q) => { setQuem(q); setRazao(null); }}
            />
          )}
          {atual === "titulares" && (
            <PassoDosTitulares
              id={id}
              titulares={escrita.titulares}
              pessoas={pessoas}
              abertos={abertos}
              erroDe={erroDe}
              aoMudar={mudarTitular}
              aoSair={deixar}
              aoAlternar={alternarOpcionais}
              aoAcrescentar={acrescentarTitular}
              aoTirar={tirarTitular}
            />
          )}

          {atual === "rever" && (lidas && linha ? (
            <Rever
              escrita={escrita}
              pedido={lidas}
              linha={linha}
              gestao={gestao}
              razao={razao}
            />
          ) : (
            /* Só se chega aqui com tudo certo; isto é o que fica se, entretanto,
               outro separador mudou alguma coisa. "Importar" leva ao passo. */
            <Nota tom="alerta">{problemas[0]?.frase ?? "Falta escolher a unidade."}</Nota>
          ))}

          {semCampo.length > 0 && (tentou || semCampo.some((p) => deixados.has(chaveDoCampo(p.campo)))) && (
            <div role="status" className="importar__por-acertar">
              {semCampo.map((p) => (
                <Nota key={`${p.campo}-${p.titular ?? ""}-${p.frase}`} tom="alerta">{p.frase}</Nota>
              ))}
            </div>
          )}
        </div>
      </div>
    </Folha>
  );
}

/* --- Os campos ------------------------------------------------------------------------ */

/** Um campo de escrever, com a etiqueta, a dica e o erro ligados a ele
 *  (`CampoDoFormulario`). O resto dos atributos — o tipo, o teclado — é de cada
 *  campo. Sem preenchimento automático: é o gestor a escrever os dados de outra
 *  pessoa, e o browser oferecia-lhe os dele. */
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
          autoComplete="off"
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

/** Um valor com a unidade dentro do campo, à direita — "€", "meses" —, como as
 *  rubricas do "Novo contrato". */
function CampoComSufixo({ id, rotulo, dica, erro, opcional, valor, sufixo, modo, aoMudar, aoSair, desligado }: {
  id: string;
  rotulo: string;
  dica?: ReactNode;
  erro?: string;
  opcional?: boolean;
  valor: string;
  sufixo: string;
  modo: "decimal" | "numeric";
  aoMudar: (valor: string) => void;
  aoSair: () => void;
  /** O campo fica à vista e não conta (a caução que não foi cobrada). */
  desligado?: boolean;
}) {
  return (
    <CampoDoFormulario id={id} rotulo={rotulo} dica={dica} erro={erro} opcional={opcional}>
      {(ligacao) => (
        <span className="o-input-group o-input-group--trail">
          <input
            {...ligacao}
            className="o-input"
            inputMode={modo}
            autoComplete="off"
            disabled={desligado}
            value={valor}
            onChange={(e) => aoMudar(e.target.value)}
            onBlur={aoSair}
          />
          <span
            className={`o-input-group__trail condicoes__sufixo${sufixo.length > 1 ? " condicoes__sufixo--longo" : ""}`}
            aria-hidden="true"
          >
            {sufixo}
          </span>
        </span>
      )}
    </CampoDoFormulario>
  );
}

/** Uma lista de escolher, com "Escolha" enquanto não se escolheu. Um valor que
 *  não é da lista — escrito por outra versão da app — aparece como opção, em
 *  vez de o campo fingir que está vazio, como no formulário do convite. */
function CampoDeEscolha({ id, rotulo, erro, opcional, valor, opcoes, nomeDe, aoMudar, aoSair }: {
  id: string;
  rotulo: string;
  erro?: string;
  opcional?: boolean;
  valor: string;
  opcoes: readonly string[];
  nomeDe?: (opcao: string) => string;
  aoMudar: (valor: string) => void;
  aoSair: () => void;
}) {
  const todas = valor && !opcoes.includes(valor) ? [valor, ...opcoes] : opcoes;
  return (
    <CampoDoFormulario id={id} rotulo={rotulo} erro={erro} opcional={opcional}>
      {(ligacao) => (
        <span className="o-select-wrap">
          <select
            {...ligacao}
            className="o-select"
            autoComplete="off"
            value={valor}
            onChange={(e) => aoMudar(e.target.value)}
            onBlur={aoSair}
          >
            <option value="">Escolha</option>
            {todas.map((o) => <option key={o} value={o}>{nomeDe ? nomeDe(o) : o}</option>)}
          </select>
        </span>
      )}
    </CampoDoFormulario>
  );
}

/* --- 1. O ficheiro ------------------------------------------------------------------ */

/** O contrato assinado, em PDF ou em fotografia: a zona de largar e o ficheiro
 *  escolhido, os do "Marcar como assinado". É o que se importa, e o que "Ver
 *  contrato" vai abrir. */
function PassoDoFicheiro({
  id, ficheiro, erro, aArrastar, aoArrastar, aoReceber, aoLargar, aoTirar, estadoDaLeitura, leitura, escrita, linha,
}: {
  id: string;
  ficheiro: File | null;
  erro?: string;
  aArrastar: boolean;
  aoArrastar: (sim: boolean) => void;
  aoReceber: (lista: FileList | null) => void;
  aoLargar: (evento: EventoDeArrasto<HTMLLabelElement>) => void;
  aoTirar: () => void;
  estadoDaLeitura: EstadoDaLeitura;
  leitura: LeituraNaFolha | null;
  escrita: ImportacaoEscrita;
  linha: LinhaDeUnidade | undefined;
}) {
  const idDoErro = `${id}-ficheiro-erro`;
  return (
    <>
      <p className="o-body">
        O contrato assinado por todos, em PDF ou em fotografia. Num PDF, a app lê o contrato e preenche os passos
        seguintes com o que ele diz, para os confirmar. O ficheiro fica como o documento do contrato, e é ele que abre
        em "Ver contrato".
      </p>
      <div className="o-upload assinado">
        <label
          className={`o-dropzone${aArrastar ? " is-dragover" : ""}`}
          onDragOver={(e) => { e.preventDefault(); aoArrastar(true); }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) aoArrastar(false);
          }}
          onDrop={aoLargar}
        >
          <span className="o-dropzone__icon">
            <Icone nome="uploadCloud" tamanho={24} />
          </span>
          <span className="o-dropzone__title">
            {ficheiro ? "Escolher outro ficheiro" : "Largue aqui o contrato assinado ou toque para o escolher"}
          </span>
          <span className="o-dropzone__hint">PDF ou imagem</span>
          <input
            className="o-sr-only"
            type="file"
            accept={TIPOS_DO_FICHEIRO_IMPORTADO}
            aria-invalid={erro ? true : undefined}
            aria-describedby={erro ? idDoErro : undefined}
            onChange={(e) => { aoReceber(e.target.files); e.target.value = ""; }}
          />
        </label>
        {ficheiro && (
          <div className="o-filelist">
            <div className="o-file assinado__ficheiro">
              <span className="o-file__icon">
                <Icone nome={eImagem(ficheiro) ? "image" : "fileText"} tamanho={20} />
              </span>
              <span className="o-file__name o-truncate">{ficheiro.name}</span>
              <button
                type="button"
                className="o-btn o-btn--icon o-btn--sm o-btn--ghost o-pressable o-file__action"
                aria-label={`Tirar ${ficheiro.name}`}
                onClick={aoTirar}
              >
                <Icone nome="trash" tamanho={16} />
              </button>
            </div>
          </div>
        )}
      </div>
      {erro && <ErroDoCampo id={idDoErro}>{erro}</ErroDoCampo>}
      {/* Sempre montada, com a frase de cada desfecho, para quem ouve saber
          como a leitura acabou, e não só que começou; o resumo vai fora dela,
          que não é para se ler de seguida. */}
      <div role="status" className="o-stack">
        {ficheiro && estadoDaLeitura === "aLer" && <Nota>A ler o contrato…</Nota>}
        {ficheiro && estadoDaLeitura === "lida" && leitura && (
          <Nota>
            Os passos seguintes vêm preenchidos com o que o contrato diz. Confirme cada um com o contrato à frente
            antes de importar.
          </Nota>
        )}
        {ficheiro && estadoDaLeitura === "nadaEncontrado" && (
          <Nota tom="aviso">
            Não se encontrou neste PDF nada do que a importação pede. Confirme que é o contrato assinado: se for, os
            passos seguintes preenchem-se à mão, com o contrato à frente.
          </Nota>
        )}
        {ficheiro && estadoDaLeitura === "imagem" && (
          <Nota>
            Numa fotografia não há texto que a app leia: os passos seguintes preenchem-se à mão, com o contrato à
            frente.
          </Nota>
        )}
        {ficheiro && estadoDaLeitura === "semTexto" && (
          <Nota>
            Este PDF não tem texto que a app leia, é uma digitalização: os passos seguintes preenchem-se à mão, com o
            contrato à frente.
          </Nota>
        )}
        {ficheiro && estadoDaLeitura === "falhou" && (
          <Nota tom="aviso">
            Não deu para ler este PDF. Os passos seguintes preenchem-se à mão; o ficheiro importa-se na mesma.
          </Nota>
        )}
      </div>
      {ficheiro && estadoDaLeitura === "lida" && leitura && (
        <ResumoDaLeitura leitura={leitura} escrita={escrita} linha={linha} />
      )}
      <Nota>
        O PDF lê-se neste browser, e não vai para nenhum serviço de fora. Ao importar, o ficheiro fica guardado no
        servidor, como o assinado de um contrato preparado na app. Guarde o original com os papéis da casa.
      </Nota>
    </>
  );
}

/** O que se leu do PDF, como está agora nos passos (a gestão pode já ter
 *  mudado alguma coisa), o que o contrato não disse e o que se leu e não se
 *  usou. É um resumo para conferir de relance: os valores confirmam-se nos
 *  passos, um a um. O que a leitura não encontrou diz-se no passado, que é o
 *  que ela foi: a gestão pode já o ter escrito nos passos, e as linhas de cima
 *  dizem como está agora. */
function ResumoDaLeitura({ leitura, escrita: e, linha }: {
  leitura: LeituraNaFolha;
  escrita: ImportacaoEscrita;
  linha: LinhaDeUnidade | undefined;
}) {
  const fim = fimEscrito(e);
  const renda = lerValor(e.rendaHabitacional);
  const quarto = linha?.unidade.tipo !== "casa";
  const rubricas = {
    rendaHabitacional: renda ?? 0,
    provisaoDeConsumos: quarto ? lerValor(e.provisaoDeConsumos) ?? 0 : 0,
    taxaDeServicos: quarto ? lerValor(e.taxaDeServicos) ?? 0 : 0,
  };
  const caucao = lerValor(e.caucao);
  const valido = (n: number | null): n is number => n !== null && Number.isFinite(n);
  const nomes = e.titulares.map((t) => t.nome.trim()).filter(Boolean);
  const linhas: Linha[] = [
    { rotulo: "Unidade", valor: linha ? ondeFica(linha) : "Por escolher" },
    { rotulo: "Celebrado a", valor: e.celebradoEm ? dia(e.celebradoEm) : "Por ler" },
    { rotulo: "Período", valor: e.inicio && fim ? textoDoPeriodo({ inicio: e.inicio, fim }) : "Por ler" },
    {
      rotulo: "Total mensal",
      valor: valido(renda) && Object.values(rubricas).every(Number.isFinite) ? euros(totalMensal(rubricas)) : "Por ler",
    },
    {
      rotulo: "Caução",
      valor: e.caucaoNaoCobrada ? "Não cobrada" : valido(caucao) ? euros(caucao) : "Por ler",
    },
    {
      rotulo: e.titulares.length > 1 ? "Titulares" : "Titular",
      valor: nomes.length > 0 ? nomesDosTitulares(nomes.map((nome) => ({ nome }))) : "Por ler",
    },
  ];
  return (
    <>
      <Linhas linhas={linhas} />
      {leitura.porLer.length > 0 && (
        <Nota tom="aviso">
          A leitura não encontrou no contrato {emFrase(leitura.porLer)}.
        </Nota>
      )}
      {leitura.avisos.map((a) => <Nota key={a} tom="aviso">{a}</Nota>)}
    </>
  );
}

/** "a, b e c". */
function emFrase(partes: readonly string[]): string {
  return partes.length <= 1 ? partes.join("") : `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}`;
}

/* --- 2. A unidade ------------------------------------------------------------------- */

/** A unidade, casa a casa, das casas que se gerem (as do seed e as registadas
 *  neste browser). Todas, e não só as livres: um contrato importado pode ser de
 *  um quarto que a app julga vago, ou um antigo que já acabou. Cada uma diz
 *  quando fica livre, como no "Novo contrato": é a pista de que um contrato
 *  nessas datas se vai sobrepor a outro. */
function PassoDaUnidade({ id, gestao, escolhida, erro, aoEscolher }: {
  id: string;
  gestao: VistaDaGestao;
  escolhida: string;
  erro?: string;
  aoEscolher: (linha: LinhaDeUnidade) => void;
}) {
  const casas = gestao.casas.filter((c) => gestao.unidades.some((l) => l.casa.id === c.id));
  const idDoErro = `${id}-unidade-erro`;
  if (casas.length === 0) {
    return (
      <p className="o-body">
        Ainda não há casas para arrendar. Um contrato é de um quarto ou de uma casa inteira, e a casa regista-se
        primeiro, nas Casas.
      </p>
    );
  }
  return (
    <>
      <p className="o-body">
        O quarto, ou a casa inteira, que o contrato arrenda. O senhorio são os proprietários da casa.
      </p>
      <div className="novo-contrato__unidades">
        {casas.map((casa) => (
          <section key={casa.id} className="novo-contrato__casa" aria-labelledby={`${id}-${casa.id}`}>
            <h3 id={`${id}-${casa.id}`} className="o-overline">{casa.nome}</h3>
            <div className="marcar__espacos">
              {gestao.unidades.filter((l) => l.casa.id === casa.id).map((l) => {
                const livre = gestao.livreDesde(l.unidade.id);
                const eEsta = l.unidade.id === escolhida;
                return (
                  <button
                    key={l.unidade.id}
                    type="button"
                    className={`o-card o-card--interactive residente__alvo escolha${eEsta ? " is-escolhida" : ""}`}
                    aria-pressed={eEsta}
                    aria-describedby={eEsta && erro ? idDoErro : undefined}
                    data-primeiro-erro={eEsta && erro ? "" : undefined}
                    onClick={() => aoEscolher(l)}
                  >
                    <span className="o-card__body residente__item">
                      <span className="residente__icone">
                        <Icone nome={l.unidade.tipo === "casa" ? "home" : "bed"} tamanho={24} />
                      </span>
                      <span className="residente__texto">
                        <span className="residente__nome">{l.unidade.nome}</span>
                        <span className="o-caption">
                          {livre <= gestao.hoje ? "Livre" : `Livre a partir de ${dia(livre)}`}
                        </span>
                      </span>
                      <Icone nome="chevronRight" className="residente__seta" />
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
      {erro && <ErroDoCampo id={idDoErro}>{erro}</ErroDoCampo>}
    </>
  );
}

/* --- 3. As condições ---------------------------------------------------------------- */

/** As condições como o contrato as diz: quando se celebrou, o início e o prazo,
 *  a mensalidade, a caução e onde ela está, e a comunicação às Finanças.
 *
 *  Os obrigatórios são os que a lei pede a um contrato (art. 2.º do DL
 *  160/2006): a data de celebração, o início e o prazo, a renda e a caução, em
 *  que zero é um valor. Os outros dizem-se "opcional" na etiqueta, e ficam em
 *  branco enquanto não se sabem — a ficha diz então "Por receber" e "Por
 *  comunicar", que é o que a gestão tem de ir saber.
 *
 *  O prazo escreve-se como o contrato o escreve: em meses, ou pelo dia em que
 *  acaba. Numa casa inteira só há a renda, como no "Novo contrato". A
 *  devolução da caução só aparece num contrato que já acabou: é a de um
 *  contrato antigo que se traz para ter o histórico, e sem ela ficava "Caução
 *  por devolver" para sempre. */
function PassoDasCondicoes({ id, escrita: e, tipo, hoje, erroDe, aoMudar, aoSair, aoEscolherPrazo }: {
  id: string;
  escrita: ImportacaoEscrita;
  tipo: TipoDeUnidade | undefined;
  hoje: string;
  erroDe: (campo: string) => string | undefined;
  aoMudar: (mais: Partial<ImportacaoEscrita>) => void;
  aoSair: (campo: string) => void;
  aoEscolherPrazo: (por: PrazoPor) => void;
}) {
  const fim = fimEscrito(e);
  const quarto = tipo !== "casa";
  /* O total enquanto se escreve, quando as rubricas se lêem: em branco é zero,
     menos a renda, que tem de lá estar. */
  const renda = lerValor(e.rendaHabitacional);
  const consumos = quarto ? lerValor(e.provisaoDeConsumos) ?? 0 : 0;
  const servicos = quarto ? lerValor(e.taxaDeServicos) ?? 0 : 0;
  const total = renda !== null && [renda, consumos, servicos].every((v) => Number.isFinite(v))
    ? totalMensal({ rendaHabitacional: renda, provisaoDeConsumos: consumos, taxaDeServicos: servicos })
    : undefined;
  const caucao = lerValor(e.caucao);
  const devolucao = devolucaoPossivel(e, hoje);
  const devolvido = lerValor(e.valorDevolvido);
  const comRetencao = caucao !== null && devolvido !== null && Number.isFinite(devolvido) && devolvido < caucao;
  const erroDaDevolucao = devolucao && e.devolvida ? erroDe("caucaoDevolvida") : undefined;
  const idDaDevolucao = `${id}-devolucao-erro`;
  const campos = camposAVista("condicoes", e, tipo, hoje);

  return (
    <div className="condicoes">
      <div className="condicoes__par">
        <CampoEscrito
          id={`${id}-celebradoEm`} rotulo="Celebrado a" type="date" max={hoje}
          dica="O dia em que se assinou, como está no contrato."
          valor={e.celebradoEm} erro={erroDe("celebradoEm")}
          aoMudar={(v) => aoMudar({ celebradoEm: v })} aoSair={() => aoSair("celebradoEm")}
        />
        <CampoEscrito
          id={`${id}-inicio`} rotulo="Início" type="date"
          dica="O primeiro dia do contrato."
          valor={e.inicio} erro={erroDe("inicio")}
          aoMudar={(v) => aoMudar({ inicio: v })} aoSair={() => aoSair("inicio")}
        />
      </div>

      <fieldset className="importar__grupo">
        <legend className="o-field__label">Prazo</legend>
        <Seletor<PrazoPor>
          rotulo="Como o contrato escreve o prazo"
          opcoes={[{ id: "duracao", nome: "Em meses" }, { id: "fim", nome: "Até ao dia" }]}
          escolhida={e.prazoPor}
          aoEscolher={aoEscolherPrazo}
        />
        <div className="importar__curto">
          {e.prazoPor === "duracao" ? (
            <CampoComSufixo
              id={`${id}-prazo`} rotulo="Duração" sufixo="meses" modo="numeric"
              dica={fim ? <>Termina a <strong>{dia(fim)}</strong>.</> : "Em meses inteiros, até 360."}
              valor={e.duracaoMeses} erro={erroDe("prazo")}
              aoMudar={(v) => aoMudar({ duracaoMeses: v })} aoSair={() => aoSair("prazo")}
            />
          ) : (
            <CampoEscrito
              id={`${id}-prazo`} rotulo="Último dia" type="date" min={e.inicio || undefined}
              dica="O dia em que o contrato acaba, que ainda é dele."
              valor={e.fim} erro={erroDe("prazo")}
              aoMudar={(v) => aoMudar({ fim: v })} aoSair={() => aoSair("prazo")}
            />
          )}
        </div>
      </fieldset>

      <fieldset className="condicoes__grupo">
        <legend className="o-field__label">Mensalidade</legend>
        <div className={quarto ? "condicoes__rubricas" : "condicoes__rubricas condicoes__rubricas--uma"}>
          <CampoComSufixo
            id={`${id}-rendaHabitacional`} rotulo="Renda" sufixo="€" modo="decimal"
            valor={e.rendaHabitacional} erro={erroDe("rendaHabitacional")}
            aoMudar={(v) => aoMudar({ rendaHabitacional: v })} aoSair={() => aoSair("rendaHabitacional")}
          />
          {quarto && (
            <CampoComSufixo
              id={`${id}-provisaoDeConsumos`} rotulo="Consumos" sufixo="€" modo="decimal"
              valor={e.provisaoDeConsumos} erro={erroDe("provisaoDeConsumos")}
              aoMudar={(v) => aoMudar({ provisaoDeConsumos: v })} aoSair={() => aoSair("provisaoDeConsumos")}
            />
          )}
          {quarto && (
            <CampoComSufixo
              id={`${id}-taxaDeServicos`} rotulo="Serviços" sufixo="€" modo="decimal"
              valor={e.taxaDeServicos} erro={erroDe("taxaDeServicos")}
              aoMudar={(v) => aoMudar({ taxaDeServicos: v })} aoSair={() => aoSair("taxaDeServicos")}
            />
          )}
        </div>
        {quarto && (
          <span className="o-field__hint">
            Os consumos e os serviços em branco são zero: o contrato não os cobra.
          </span>
        )}
        <p className="condicoes__total">
          <span>Total mensal</span>
          <span className="condicoes__valor">{total !== undefined ? euros(total) : "Por acertar"}</span>
        </p>
      </fieldset>

      <div className="condicoes__par">
        <div className="importar__curto">
          <CampoComSufixo
            id={`${id}-caucao`} rotulo="Caução" sufixo="€" modo="decimal"
            dica={e.caucaoNaoCobrada
              ? "O que o contrato escreve. Não conta: a caução não foi cobrada."
              : "Zero, se o contrato não tem caução."}
            valor={e.caucao} erro={e.caucaoNaoCobrada ? undefined : erroDe("caucao")}
            desligado={e.caucaoNaoCobrada}
            aoMudar={(v) => aoMudar({ caucao: v })} aoSair={() => aoSair("caucao")}
          />
        </div>
        {campos.includes("caucaoRecebidaEm") && (
          <CampoEscrito
            id={`${id}-caucaoRecebidaEm`} rotulo="Caução recebida a" type="date" max={hoje} opcional
            dica="Se já se sabe. Sem o dia, a ficha diz que está por receber."
            valor={e.caucaoRecebidaEm} erro={erroDe("caucaoRecebidaEm")}
            aoMudar={(v) => aoMudar({ caucaoRecebidaEm: v })} aoSair={() => aoSair("caucaoRecebidaEm")}
          />
        )}
      </div>

      {/* A caução que o contrato escreve e que não se cobrou (pedido do Bruno a
          11 de novembro de 2026): sobrepõe-se ao papel, e o contrato entra sem
          caução, sem dia em que se recebeu e sem nada por devolver. */}
      <label className="o-choice">
        <input
          type="checkbox"
          checked={e.caucaoNaoCobrada}
          onChange={(evento) => aoMudar({ caucaoNaoCobrada: evento.target.checked })}
        />
        <span className="o-choice__box" />
        <span className="o-choice__text">
          <span>A caução não foi cobrada</span>
          <span className="o-choice__desc">
            Mesmo que o contrato diga que se pagou. O contrato entra na app sem caução: nada por receber, nada por
            devolver.
          </span>
        </span>
      </label>

      {devolucao && (
        <div className="importar__devolucao">
          <label className="o-choice">
            <input
              type="checkbox"
              checked={e.devolvida}
              onChange={(evento) => aoMudar({ devolvida: evento.target.checked })}
            />
            <span className="o-choice__box" />
            <span className="o-choice__text">
              <span>A caução já foi devolvida</span>
              <span className="o-choice__desc">
                O contrato já acabou. Sem a devolução, a caução fica por devolver na ficha do contrato.
              </span>
            </span>
          </label>
          {e.devolvida && (
            <>
              <div className="condicoes__par">
                <CampoEscrito
                  id={`${id}-devolvidaEm`} rotulo="Devolvida a" type="date" min={fim || undefined} max={hoje}
                  valor={e.devolvidaEm}
                  aria-invalid={erroDaDevolucao ? true : undefined}
                  aria-describedby={erroDaDevolucao ? idDaDevolucao : undefined}
                  aoMudar={(v) => aoMudar({ devolvidaEm: v })} aoSair={() => aoSair("caucaoDevolvida")}
                />
                <CampoComSufixo
                  id={`${id}-valorDevolvido`} rotulo="Valor devolvido" sufixo="€" modo="decimal"
                  dica={caucao !== null && Number.isFinite(caucao) ? `De zero a ${euros(caucao)}.` : undefined}
                  valor={e.valorDevolvido}
                  aoMudar={(v) => aoMudar({ valorDevolvido: v })} aoSair={() => aoSair("caucaoDevolvida")}
                />
              </div>
              {comRetencao && (
                <CampoEscrito
                  id={`${id}-motivoDaRetencao`} rotulo="Motivo da retenção"
                  dica="O que se reteve e porquê: é a primeira coisa que se contesta."
                  valor={e.motivoDaRetencao}
                  aoMudar={(v) => aoMudar({ motivoDaRetencao: v })} aoSair={() => aoSair("caucaoDevolvida")}
                />
              )}
              {erroDaDevolucao && <ErroDoCampo id={idDaDevolucao}>{erroDaDevolucao}</ErroDoCampo>}
            </>
          )}
        </div>
      )}

      <div className="importar__curto">
        <CampoEscrito
          id={`${id}-comunicadoAsFinancas`} rotulo="Comunicado às Finanças a" type="date" max={hoje} opcional
          dica="Se já se sabe. Sem o dia, a ficha diz que está por comunicar."
          valor={e.comunicadoAsFinancas} erro={erroDe("comunicadoAsFinancas")}
          aoMudar={(v) => aoMudar({ comunicadoAsFinancas: v })} aoSair={() => aoSair("comunicadoAsFinancas")}
        />
      </div>

      {/* A renovação automática, que alguns contratos de fora escrevem (caderno
          dos alertas legais, decisão 1). Desligada por omissão, como tudo o que
          esta folha não propõe: ligada por engano, calava os alertas de um
          contrato que acaba no termo. */}
      <label className="o-choice">
        <input
          type="checkbox"
          checked={e.renovaAutomaticamente}
          onChange={(evento) => aoMudar({ renovaAutomaticamente: evento.target.checked })}
        />
        <span className="o-choice__box" />
        <span className="o-choice__text">
          <span>O contrato renova-se automaticamente</span>
          <span className="o-choice__desc">
            Só se o contrato o diz. Cala os alertas da renovação; a app continua a acabar o contrato no termo, e uma
            renovação regista-se na ficha dele.
          </span>
        </span>
      </label>
    </div>
  );
}

/* --- 4. Os titulares ---------------------------------------------------------------- */

/** "Titular principal", "2.º titular": o nome de cada grupo, e o que o botão de
 *  o tirar diz. */
const nomeDoTitular = (i: number) => (i === 0 ? "Titular principal" : `${i + 1}.º titular`);

/** Quem assinou como arrendatário, o principal primeiro, quantos o contrato
 *  tiver: aqui não há o limite de dois dos modelos, que o contrato já está
 *  escrito.
 *
 *  Os quatro obrigatórios à vista — nome, NIF, email e telemóvel —, os
 *  contactos por decisão do Bruno (11 de outubro de 2026): é por eles que a
 *  pessoa entra na app e que a gestão a contacta. Os opcionais são os que a
 *  ficha do inquilino diz "Por preencher" — o documento, o nascimento, a
 *  naturalidade, o estado civil e o contacto de emergência —, e ficam numa caixa
 *  que se abre: a gestão muitas vezes ainda não os tem, e catorze campos por
 *  pessoa escondiam os quatro que contam. Com alguma coisa escrita, ficam
 *  abertos.
 *
 *  **Quem já está nos Inquilinos reconhece-se pelo email**, como na contratação,
 *  e o campo do email di-lo assim que o reconhece: fica a mesma pessoa, com os
 *  dados escritos aqui. Um email de outra pessoa — sem o nome nem o NIF dela —
 *  diz-se como erro, com a frase das regras. */
function PassoDosTitulares({
  id, titulares, pessoas, abertos, erroDe, aoMudar, aoSair, aoAlternar, aoAcrescentar, aoTirar,
}: {
  id: string;
  titulares: TitularEscrito[];
  pessoas: readonly Inquilino[];
  abertos: ReadonlySet<number>;
  erroDe: (campo: string, i?: number) => string | undefined;
  aoMudar: (i: number, mais: Partial<TitularEscrito>) => void;
  aoSair: (campo: string, i?: number) => void;
  aoAlternar: (chave: number) => void;
  aoAcrescentar: () => void;
  aoTirar: (i: number) => void;
}) {
  return (
    <div className="novo-contrato__titulares">
      <p className="o-body">
        Quem assinou o contrato como arrendatário, o principal primeiro, como está no papel. Quem já está nos
        Inquilinos reconhece-se pelo email.
      </p>
      {titulares.map((t, i) => {
        const base = `${id}-t${t.chave}`;
        const erroDoEmail = erroDe("email", i);
        const conhecida = !erroDoEmail && t.email.trim()
          ? pessoas.find((p) => p.email.trim().toLowerCase() === t.email.trim().toLowerCase())
          : undefined;
        const comOpcionais = temOpcionais(t);
        const aVista = comOpcionais || abertos.has(t.chave);
        const erroDoDocumento = erroDe("documento", i);
        const erroDaEmergencia = erroDe("emergencia", i);
        return (
          <fieldset key={t.chave} className="novo-contrato__titular">
            <legend className="o-overline">{nomeDoTitular(i)}</legend>
            <CampoEscrito
              id={`${base}-nome`} rotulo="Nome" autoCapitalize="words" spellCheck={false}
              dica="Como está no contrato."
              valor={t.nome} erro={erroDe("nome", i)}
              aoMudar={(v) => aoMudar(i, { nome: v })} aoSair={() => aoSair("nome", i)}
            />
            <div className="condicoes__par">
              <CampoEscrito
                id={`${base}-nif`} rotulo="NIF" inputMode="numeric" spellCheck={false}
                dica="Os nove algarismos."
                valor={t.nif} erro={erroDe("nif", i)}
                aoMudar={(v) => aoMudar(i, { nif: v })} aoSair={() => aoSair("nif", i)}
              />
              <CampoEscrito
                id={`${base}-telemovel`} rotulo="Telemóvel" type="tel" inputMode="tel"
                dica="Com o indicativo do país, se não for português."
                valor={t.telemovel} erro={erroDe("telemovel", i)}
                aoMudar={(v) => aoMudar(i, { telemovel: v })} aoSair={() => aoSair("telemovel", i)}
              />
            </div>
            <CampoEscrito
              id={`${base}-email`} rotulo="Email" type="email" inputMode="email" autoCapitalize="none"
              spellCheck={false}
              dica={conhecida
                ? `É de ${conhecida.nome}, que já está nos Inquilinos: fica a mesma pessoa, com os dados que `
                  + "escrever aqui."
                : "É por ele que a pessoa entra na app."}
              valor={t.email} erro={erroDoEmail}
              aoMudar={(v) => aoMudar(i, { email: v })} aoSair={() => aoSair("email", i)}
            />

            {!comOpcionais && (
              <button
                type="button"
                className="o-btn o-btn--ghost o-btn--sm importar__mais"
                aria-expanded={aVista}
                aria-controls={`${base}-opcionais`}
                onClick={() => aoAlternar(t.chave)}
              >
                <Icone nome="chevronDown" tamanho={16} />
                {aVista ? "Esconder os outros dados" : "Os outros dados, opcionais"}
              </button>
            )}
            {aVista && (
              <div id={`${base}-opcionais`} className="importar__opcionais">
                <fieldset className="importar__grupo">
                  <legend className="o-field__label">Documento de identificação</legend>
                  <div className="condicoes__par">
                    <CampoDeEscolha
                      id={`${base}-documento-tipo`} rotulo="Tipo" opcional
                      valor={t.documento.tipo} opcoes={TIPOS_DE_DOCUMENTO}
                      aoMudar={(v) => aoMudar(i, {
                        documento: { ...t.documento, tipo: v as DocumentoDeIdentificacao["tipo"] | "" },
                      })}
                      aoSair={() => aoSair("documento", i)}
                    />
                    <CampoEscrito
                      id={`${base}-documento-numero`} rotulo="Número" opcional autoCapitalize="characters"
                      spellCheck={false}
                      valor={t.documento.numero}
                      aria-invalid={erroDoDocumento ? true : undefined}
                      aria-describedby={erroDoDocumento ? `${base}-documento-erro` : undefined}
                      aoMudar={(v) => aoMudar(i, { documento: { ...t.documento, numero: v } })}
                      aoSair={() => aoSair("documento", i)}
                    />
                    <CampoEscrito
                      id={`${base}-documento-validade`} rotulo="Válido até" type="date" opcional
                      valor={t.documento.validade}
                      aoMudar={(v) => aoMudar(i, { documento: { ...t.documento, validade: v } })}
                      aoSair={() => aoSair("documento", i)}
                    />
                  </div>
                  {erroDoDocumento && <ErroDoCampo id={`${base}-documento-erro`}>{erroDoDocumento}</ErroDoCampo>}
                </fieldset>
                <div className="condicoes__par">
                  <CampoEscrito
                    id={`${base}-dataNascimento`} rotulo="Data de nascimento" type="date" opcional
                    valor={t.dataNascimento} erro={erroDe("dataNascimento", i)}
                    aoMudar={(v) => aoMudar(i, { dataNascimento: v })} aoSair={() => aoSair("dataNascimento", i)}
                  />
                  <CampoEscrito
                    id={`${base}-naturalidade`} rotulo="Naturalidade" opcional autoCapitalize="words"
                    valor={t.naturalidade} erro={erroDe("naturalidade", i)}
                    aoMudar={(v) => aoMudar(i, { naturalidade: v })} aoSair={() => aoSair("naturalidade", i)}
                  />
                </div>
                <div className="importar__curto">
                  <CampoDeEscolha
                    id={`${base}-estadoCivil`} rotulo="Estado civil" opcional
                    valor={t.estadoCivil} opcoes={ESTADOS_CIVIS} nomeDe={comMaiuscula}
                    erro={erroDe("estadoCivil", i)}
                    aoMudar={(v) => aoMudar(i, { estadoCivil: v })} aoSair={() => aoSair("estadoCivil", i)}
                  />
                </div>
                <fieldset className="importar__grupo">
                  <legend className="o-field__label">Contacto de emergência</legend>
                  <div className="condicoes__par">
                    <CampoEscrito
                      id={`${base}-emergencia-nome`} rotulo="Nome" opcional autoCapitalize="words" spellCheck={false}
                      valor={t.emergencia.nome}
                      aria-invalid={erroDaEmergencia ? true : undefined}
                      aria-describedby={erroDaEmergencia ? `${base}-emergencia-erro` : undefined}
                      aoMudar={(v) => aoMudar(i, { emergencia: { ...t.emergencia, nome: v } })}
                      aoSair={() => aoSair("emergencia", i)}
                    />
                    <CampoEscrito
                      id={`${base}-emergencia-relacao`} rotulo="Quem é" opcional dica="Mãe, irmão, amiga."
                      valor={t.emergencia.relacao}
                      aoMudar={(v) => aoMudar(i, { emergencia: { ...t.emergencia, relacao: v } })}
                      aoSair={() => aoSair("emergencia", i)}
                    />
                  </div>
                  <div className="importar__curto">
                    <CampoEscrito
                      id={`${base}-emergencia-telemovel`} rotulo="Telemóvel" type="tel" inputMode="tel" opcional
                      valor={t.emergencia.telemovel}
                      aoMudar={(v) => aoMudar(i, { emergencia: { ...t.emergencia, telemovel: v } })}
                      aoSair={() => aoSair("emergencia", i)}
                    />
                  </div>
                  {erroDaEmergencia && <ErroDoCampo id={`${base}-emergencia-erro`}>{erroDaEmergencia}</ErroDoCampo>}
                </fieldset>
              </div>
            )}

            {titulares.length > 1 && (
              <button
                type="button"
                className="o-btn o-btn--ghost o-btn--sm novo-contrato__tirar"
                onClick={() => aoTirar(i)}
              >
                <Icone nome="trash" tamanho={16} />
                Tirar {i === 0 ? "o titular principal" : `o ${i + 1}.º titular`}
              </button>
            )}
          </fieldset>
        );
      })}
      <button type="button" className="o-btn o-btn--secondary novo-contrato__acrescentar" onClick={aoAcrescentar}>
        <Icone nome="userPlus" tamanho={20} />
        Acrescentar outro titular
      </button>
    </div>
  );
}

/* --- 5. Rever ----------------------------------------------------------------------- */

/** "Não cobrada (o contrato diz 450,00 €)", ou só "Não cobrada". */
const textoDaNaoCobrada = (escrita: number | null) =>
  (escrita !== null && Number.isFinite(escrita) && escrita > 0
    ? `Não cobrada (o contrato diz ${euros(escrita)})`
    : "Não cobrada");

/** O último passo: o que se vai importar, valor a valor, para se conferir com o
 *  papel na mão antes de haver contrato — depois não se edita: desfaz-se a
 *  importação e importa-se de novo —, e o que acontece a seguir. */
function Rever({ escrita, pedido, linha, gestao, razao }: {
  escrita: ImportacaoEscrita;
  pedido: PedidoDeImportacao;
  linha: LinhaDeUnidade;
  gestao: VistaDaGestao;
  razao: string | null;
}) {
  /* Com tudo certo, os valores lêem-se. */
  const rubricas = {
    rendaHabitacional: pedido.rendaHabitacional ?? 0,
    provisaoDeConsumos: pedido.provisaoDeConsumos ?? 0,
    taxaDeServicos: pedido.taxaDeServicos ?? 0,
  };
  const fim = fimEscrito(escrita);
  const caucao = pedido.caucao ?? 0;
  const recebida = caucao > 0 ? pedido.caucaoRecebidaEm : "";
  const devolvida = pedido.caucaoDevolvida;
  const meses = "duracaoMeses" in pedido.prazo ? pedido.prazo.duracaoMeses : null;
  const linhas: Linha[] = [
    { rotulo: "Ficheiro", valor: escrita.ficheiro?.name ?? "" },
    { rotulo: "Unidade", valor: ondeFica(linha) },
    { rotulo: "Senhorio", valor: nomesDosTitulares(gestao.proprietariosDaCasa(linha.casa.id)) },
    { rotulo: "Celebrado a", valor: dia(pedido.celebradoEm) },
    { rotulo: "Período", valor: textoDoPeriodo({ inicio: pedido.inicio, fim }) },
    ...(meses !== null ? [{ rotulo: "Duração", valor: textoDaDuracao(meses) }] : []),
    ...RUBRICAS
      .filter((r) => r.campo === "rendaHabitacional" || rubricas[r.campo] > 0)
      .map((r) => ({ rotulo: r.curto, valor: euros(rubricas[r.campo]) })),
    { rotulo: "Total mensal", valor: euros(totalMensal(rubricas)) },
    { rotulo: "Caução", valor: escrita.caucaoNaoCobrada ? textoDaNaoCobrada(lerValor(escrita.caucao)) : euros(caucao) },
    ...(caucao > 0 ? [{ rotulo: "Caução recebida", valor: recebida ? dia(recebida) : "Por receber" }] : []),
    ...(devolvida && devolvida.valor !== null
      ? [{ rotulo: "Caução devolvida", valor: `${euros(devolvida.valor)} a ${dia(devolvida.data)}` }]
      : []),
    {
      rotulo: "Finanças",
      valor: textoDasFinancas({ comunicadoAsFinancas: pedido.comunicadoAsFinancas || undefined }),
    },
    { rotulo: "Renovação automática", valor: pedido.renovaAutomaticamente ? "Sim" : "Não" },
    {
      rotulo: pedido.titulares.length > 1 ? "Titulares" : "Titular",
      valor: nomesDosTitulares(pedido.titulares.map((t) => ({ nome: t.nome.trim() }))),
    },
  ];
  return (
    <>
      <Linhas linhas={linhas} />
      <section className="o-stack">
        <h3 className="o-overline">A seguir</h3>
        <ol className="novo-contrato__seguir">
          <li>O contrato entra nos Contratos como os outros, e abre-se a ficha dele, com a origem à vista.</li>
          <li>
            Quem ainda não estava nos Inquilinos passa a estar; quem já estava continua a ser a mesma pessoa, com os
            dados escritos aqui.
          </li>
          <li>"Ver contrato" abre o ficheiro importado. {SEM_PAGAMENTOS_DO_IMPORTADO}</li>
        </ol>
      </section>
      <Nota>
        Um contrato importado não se edita: para corrigir alguma coisa, desfaz-se a importação na ficha dele e
        importa-se de novo. Só a comunicação às Finanças e a renovação automática se mudam depois, na ficha.
      </Nota>
      {razao && <Nota tom="alerta">{razao}</Nota>}
    </>
  );
}
