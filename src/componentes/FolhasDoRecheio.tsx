import { useEffect, useId, useRef, useState } from "react";
import type { RefObject } from "react";
import { Folha } from "./Folha";
import { Nota } from "./Nota";
import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { CampoDeTexto } from "./CamposDaCasa";
import { useErrosAMostrar } from "./escritaDaCasa";
import {
  CATEGORIA_VAZIA, artigoEscrito, fraseDaCategoriaAcrescentada, fraseDaCategoriaGuardada, fraseDaCategoriaRetirada,
  fraseDaIntervencaoAcrescentada, fraseDaIntervencaoGuardada, fraseDaIntervencaoRetirada, fraseDaSoma, fraseDaVolta,
  fraseDeRetirarACategoria, fraseDoArtigoAcrescentado, fraseDoArtigoGuardado, fraseDoArtigoRetirado, fraseDoQueVolta,
  intervencaoEscrita, lerArtigoEscrito, lerCategoriaEscrita, lerIntervencaoEscrita,
} from "./escritaDoRecheio";
import type { ArtigoEscrito, CategoriaEscrita, IntervencaoEscrita } from "./escritaDoRecheio";
import { Icone } from "../lib/Icone";
import {
  acrescentarArtigo, acrescentarCategoria, acrescentarIntervencao, editarArtigo, editarCategoria, editarIntervencao,
  retirarArtigo, retirarCategoria, retirarIntervencao, useRecheioDaOrganizacao, valoresDoRegulamento,
  voltarAosValoresDoRegulamento,
} from "../organizacao/loja";
import {
  porQueNaoSeRetiraACategoria, porQueNaoSeRetiraAIntervencao, porQueNaoSeRetiraOArtigo,
} from "../organizacao/recheio";
import type {
  ArtigoDaOrganizacao, CategoriaDaOrganizacao, IntervencaoDaOrganizacao,
} from "../organizacao/recheio";

/** Os pop-ups da secção do recheio-tipo e do tarifário, nas Definições
 *  (`SeccaoDoRecheio`): um artigo, uma categoria, uma intervenção, e a
 *  confirmação de voltar aos valores do Regulamento.
 *
 *  **Cada um é uma `Folha`**, como toda a entrada de dados da app, com o
 *  Cancelar em madeira e a ação à direita; o Retirar vive à esquerda do
 *  rodapé, e passa por uma pergunta no próprio rodapé antes de se fazer, como o
 *  Apagar de um espaço (`FolhaDoEspaco`). Quando não se pode retirar — o único
 *  artigo de uma categoria, a última categoria, a última intervenção —, a
 *  pergunta dá lugar à razão, que é a da loja palavra por palavra.
 *
 *  **Gravam pela loja da organização** (`organizacao/loja.ts`), e só por ela.
 *  O erro de cada campo é a razão da loja, lido campo a campo
 *  (`escritaDoRecheio.ts`), e mostra-se depois de se sair do campo ou de se
 *  tentar guardar (`useErrosAMostrar`, o das folhas da casa). Uma recusa que
 *  chegue na mesma — outro separador mudou a lista entretanto — diz-se numa
 *  nota de alerta, sem fechar.
 *
 *  **Abrem com o que está guardado**: arruma-se ao abrir, e não ao fechar, para
 *  a folha sair com o que mostrava. A linha que se edita chega como estava ao
 *  abrir, para o título não mudar enquanto a folha sai depois de a retirar; se
 *  outro separador a retirar com a folha aberta, a folha fecha-se.
 *
 *  **Não se fecham sozinhas**: dizem o que fizeram em `aoFeito`, e a secção
 *  fecha-as e mostra a frase. */

/* Guardar com um campo por acertar não guarda: mostra os erros todos e leva o
   foco ao primeiro, depois de o React os desenhar. */
function focarOPrimeiroErro(corpo: HTMLElement | null) {
  requestAnimationFrame(() => corpo?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
}

/* --- Retirar, com a pergunta no rodapé --------------------------------------------- */

type Confirmacao = {
  aConfirmar: boolean;
  oRetirar: RefObject<HTMLButtonElement | null>;
  oDesistir: RefObject<HTMLButtonElement | null>;
  pedir: (sim: boolean) => void;
  recomecar: () => void;
};

/* O rodapé troca de botões ao pedir a confirmação, e o que tinha o foco
   desaparece com eles. O foco passa ao Cancelar da pergunta, que é o que não tem
   volta nenhuma, e volta ao Retirar quando se desiste. Só quando foi um destes
   botões a trocar: ao abrir a folha, o foco é da folha. */
function useConfirmacao(): Confirmacao {
  const [aConfirmar, setAConfirmar] = useState(false);
  const oRetirar = useRef<HTMLButtonElement>(null);
  const oDesistir = useRef<HTMLButtonElement>(null);
  const pediu = useRef(false);
  useEffect(() => {
    if (!pediu.current) return;
    pediu.current = false;
    (aConfirmar ? oDesistir : oRetirar).current?.focus();
  }, [aConfirmar]);
  return {
    aConfirmar,
    oRetirar,
    oDesistir,
    pedir: (sim) => {
      pediu.current = true;
      setAConfirmar(sim);
    },
    recomecar: () => setAConfirmar(false),
  };
}

/** O rodapé das folhas que gravam: o Retirar à esquerda, quando o há, o
 *  Cancelar em madeira e a ação. A pedir confirmação, a pergunta ocupa a linha
 *  de cima e os botões passam a ser os dela — ou, quando não se pode retirar, a
 *  razão e o Voltar. */
function Rodape({ confirmacao, retirar, accao, aoCancelar, aoGuardar }: {
  confirmacao: Confirmacao;
  /** O que retirar faz, numa linha que já existe; nada numa nova. */
  retirar?: {
    /** "Retirar artigo". */
    rotulo: string;
    /** A pergunta: o que sai, e onde deixa de aparecer. */
    pergunta: string;
    /** Porque não se retira, ou `null` quando se pode. */
    naoSe: string | null;
    aoRetirar: () => void | Promise<unknown>;
  };
  accao: string;
  aoCancelar: () => void;
  aoGuardar: () => void | Promise<unknown>;
}) {
  const { aConfirmar, oRetirar, oDesistir, pedir } = confirmacao;
  if (aConfirmar && retirar) {
    return retirar.naoSe ? (
      <>
        <span className="editar-casa__confirmacao">
          <Nota tom="aviso" comoSpan>{retirar.naoSe}</Nota>
        </span>
        <button ref={oDesistir} type="button" className="o-btn marcar__voltar" onClick={() => pedir(false)}>Voltar</button>
      </>
    ) : (
      <>
        <span className="editar-casa__confirmacao">
          <Nota tom="alerta" comoSpan>{retirar.pergunta}</Nota>
        </span>
        <button ref={oDesistir} type="button" className="o-btn" onClick={() => pedir(false)}>Cancelar</button>
        <BotaoDeGuardar className="o-btn o-btn--danger" aoCarregar={retirar.aoRetirar}>
          <Icone nome="trash" tamanho={20} />
          {retirar.rotulo}
        </BotaoDeGuardar>
      </>
    );
  }
  return (
    <>
      {retirar && (
        <button
          ref={oRetirar}
          type="button"
          className="o-btn o-btn--danger-quiet ficha__eliminar"
          onClick={() => pedir(true)}
        >
          <Icone nome="trash" tamanho={20} />
          Retirar
        </button>
      )}
      <button type="button" className="o-btn marcar__voltar" onClick={aoCancelar}>Cancelar</button>
      <BotaoDeGuardar className="o-btn o-btn--primary" aoCarregar={aoGuardar}>{accao}</BotaoDeGuardar>
    </>
  );
}

/** Os dois campos de um artigo: o nome e o valor de referência. Servem o
 *  artigo e o primeiro artigo de uma categoria nova. */
function CamposDoArtigo({ id, escrito, aoMudar, erroDe, aoSair }: {
  id: string;
  escrito: ArtigoEscrito;
  aoMudar: (escrito: ArtigoEscrito) => void;
  erroDe: (campo: "artigo" | "valor") => string | undefined;
  aoSair: (campo: "artigo" | "valor") => void;
}) {
  return (
    <>
      <CampoDeTexto
        id={`${id}-artigo`}
        rotulo="Artigo"
        dica="Como aparece na tabela do regulamento: «Cama de solteiro, estrutura»."
        erro={erroDe("artigo")}
        valor={escrito.artigo}
        aoMudar={(artigo) => aoMudar({ ...escrito, artigo })}
        aoSair={() => aoSair("artigo")}
        autoCapitalize="sentences"
      />
      <CampoDeTexto
        id={`${id}-valor`}
        rotulo="Valor de referência"
        dica="O custo de aquisição do artigo, que é por onde se valoriza o que falte ou se estrague na vistoria de saída."
        erro={erroDe("valor")}
        valor={escrito.valor}
        aoMudar={(valor) => aoMudar({ ...escrito, valor })}
        aoSair={() => aoSair("valor")}
        modo="decimal"
        sufixo="€"
      />
    </>
  );
}

/* --- Um artigo ------------------------------------------------------------------------- */

/** Um artigo do recheio-tipo: acrescentar um a uma categoria, ou mudar o nome e
 *  o valor de um que já existe — e, de lá, retirá-lo. */
export function FolhaDoArtigo({ aberta, aoFechar, categoria, artigo, aoFeito }: {
  aberta: boolean;
  aoFechar: () => void;
  /** A categoria do artigo, como estava ao abrir a folha. */
  categoria: CategoriaDaOrganizacao | null;
  /** O artigo a mudar, como estava ao abrir; `null` para acrescentar um. */
  artigo: ArtigoDaOrganizacao | null;
  aoFeito: (frase: string) => void;
}) {
  const id = useId();
  const emUso = useRecheioDaOrganizacao();
  const corpo = useRef<HTMLDivElement>(null);
  const erros = useErrosAMostrar();
  const confirmacao = useConfirmacao();
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [escrito, setEscrito] = useState<ArtigoEscrito>(() => artigoEscrito(artigo));
  const [razao, setRazao] = useState<string | null>(null);

  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setEscrito(artigoEscrito(artigo));
      setRazao(null);
      erros.recomecar();
      confirmacao.recomecar();
    }
  }

  /* A categoria de agora: a do artigo, onde estiver, ou a que se pediu. Sem
     ela — retirada noutro separador —, a folha fecha-se. */
  const atual = artigo
    ? emUso.categorias.find((c) => c.artigos.some((a) => a.id === artigo.id))
    : emUso.categorias.find((c) => c.id === categoria?.id);
  const perdida = !atual;
  const daCategoria = atual ?? categoria ?? { categoria: "", artigos: [] };
  const lido = lerArtigoEscrito(escrito, daCategoria, artigo?.id);
  const erroDe = (campo: "artigo" | "valor") => erros.erroDe(lido.erros, campo);

  function mudar(proximo: ArtigoEscrito) {
    setEscrito(proximo);
    setRazao(null);
  }

  async function guardar() {
    setRazao(null);
    if (!lido.pedido || !atual) {
      erros.tentar();
      focarOPrimeiroErro(corpo.current);
      return;
    }
    if (artigo) {
      const r = await editarArtigo(artigo.id, lido.pedido);
      if (!r.ok) {
        setRazao(r.razao);
        return;
      }
      aoFeito(fraseDoArtigoGuardado(r.antes, r.artigo));
      return;
    }
    const r = await acrescentarArtigo(atual.id, lido.pedido);
    if (!r.ok) {
      setRazao(r.razao);
      return;
    }
    aoFeito(fraseDoArtigoAcrescentado(r.categoria, r.artigo));
  }

  async function retirar() {
    if (!artigo) return;
    const r = await retirarArtigo(artigo.id);
    confirmacao.pedir(false);
    if (!r.ok) {
      setRazao(r.razao);
      return;
    }
    aoFeito(fraseDoArtigoRetirado(r.categoria, r.artigo));
  }

  return (
    <Folha
      aberta={aberta && !perdida}
      aoFechar={aoFechar}
      titulo={artigo ? artigo.artigo : "Novo artigo"}
      subtitulo={daCategoria.categoria || undefined}
      rodape={(
        <Rodape
          confirmacao={confirmacao}
          retirar={artigo ? {
            rotulo: "Retirar artigo",
            pergunta: `«${artigo.artigo}» sai de «${daCategoria.categoria}», e deixa de aparecer no regulamento de todas as casas.`,
            naoSe: porQueNaoSeRetiraOArtigo(emUso, artigo.id),
            aoRetirar: retirar,
          } : undefined}
          accao={artigo ? "Guardar" : "Acrescentar"}
          aoCancelar={aoFechar}
          aoGuardar={guardar}
        />
      )}
    >
      <div ref={corpo} className="folha-da-casa">
        <CamposDoArtigo
          id={id}
          escrito={escrito}
          aoMudar={mudar}
          erroDe={erroDe}
          aoSair={erros.deixar}
        />
        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
    </Folha>
  );
}

/* --- Uma categoria ------------------------------------------------------------------- */

/** Uma categoria do recheio-tipo: acrescentar uma, com o primeiro artigo — uma
 *  categoria vazia deixava a falta no regulamento —, ou mudar o nome de uma que
 *  já existe e, de lá, retirá-la com os artigos todos. Os artigos mudam-se um
 *  a um, na lista. */
export function FolhaDaCategoria({ aberta, aoFechar, categoria, aoFeito }: {
  aberta: boolean;
  aoFechar: () => void;
  /** A categoria a mudar, como estava ao abrir; `null` para acrescentar uma. */
  categoria: CategoriaDaOrganizacao | null;
  aoFeito: (frase: string) => void;
}) {
  const id = useId();
  const emUso = useRecheioDaOrganizacao();
  const corpo = useRef<HTMLDivElement>(null);
  const erros = useErrosAMostrar();
  const confirmacao = useConfirmacao();
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [escrito, setEscrito] = useState<CategoriaEscrita>(CATEGORIA_VAZIA);
  const [razao, setRazao] = useState<string | null>(null);

  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setEscrito(categoria ? { ...CATEGORIA_VAZIA, categoria: categoria.categoria } : CATEGORIA_VAZIA);
      setRazao(null);
      erros.recomecar();
      confirmacao.recomecar();
    }
  }

  const atual = categoria ? emUso.categorias.find((c) => c.id === categoria.id) : undefined;
  const perdida = Boolean(categoria) && !atual;
  const lido = lerCategoriaEscrita(escrito, emUso.categorias, categoria?.id);
  const erroDe = (campo: "categoria" | "artigo" | "valor") => erros.erroDe(lido.erros, campo);

  function mudar(proximo: CategoriaEscrita) {
    setEscrito(proximo);
    setRazao(null);
  }

  async function guardar() {
    setRazao(null);
    if (!lido.pedido) {
      erros.tentar();
      focarOPrimeiroErro(corpo.current);
      return;
    }
    if (categoria) {
      const r = await editarCategoria(categoria.id, { categoria: lido.pedido.categoria });
      if (!r.ok) {
        setRazao(r.razao);
        return;
      }
      aoFeito(fraseDaCategoriaGuardada(r.antes, r.categoria));
      return;
    }
    if (!lido.pedido.artigo) return;
    const r = await acrescentarCategoria({ categoria: lido.pedido.categoria, artigo: lido.pedido.artigo });
    if (!r.ok) {
      setRazao(r.razao);
      return;
    }
    aoFeito(fraseDaCategoriaAcrescentada(r.categoria));
  }

  async function retirar() {
    if (!categoria) return;
    const r = await retirarCategoria(categoria.id);
    confirmacao.pedir(false);
    if (!r.ok) {
      setRazao(r.razao);
      return;
    }
    aoFeito(fraseDaCategoriaRetirada(r.categoria));
  }

  return (
    <Folha
      aberta={aberta && !perdida}
      aoFechar={aoFechar}
      titulo={categoria ? categoria.categoria : "Nova categoria"}
      subtitulo="Recheio-tipo"
      rodape={(
        <Rodape
          confirmacao={confirmacao}
          retirar={categoria ? {
            rotulo: "Retirar categoria",
            pergunta: fraseDeRetirarACategoria(atual ?? categoria),
            naoSe: porQueNaoSeRetiraACategoria(emUso, categoria.id),
            aoRetirar: retirar,
          } : undefined}
          accao={categoria ? "Guardar" : "Acrescentar categoria"}
          aoCancelar={aoFechar}
          aoGuardar={guardar}
        />
      )}
    >
      <div ref={corpo} className="folha-da-casa">
        <CampoDeTexto
          id={`${id}-categoria`}
          rotulo="Categoria"
          dica="Como numa frase, «Trabalho e iluminação»: o regulamento escreve-a em maiúsculas, por cima da tabela dela."
          erro={erroDe("categoria")}
          valor={escrito.categoria}
          aoMudar={(nome) => mudar({ ...escrito, categoria: nome })}
          aoSair={() => erros.deixar("categoria")}
          autoCapitalize="sentences"
        />
        {categoria ? (
          <Nota>Os artigos mudam-se um a um, na lista da categoria.</Nota>
        ) : (
          <fieldset className="folha-da-casa__grupo">
            <legend className="o-overline">O primeiro artigo</legend>
            <CamposDoArtigo
              id={id}
              escrito={escrito.primeiro}
              aoMudar={(primeiro) => mudar({ ...escrito, primeiro })}
              erroDe={erroDe}
              aoSair={erros.deixar}
            />
            <Nota>Uma categoria tem pelo menos um artigo. Os outros acrescentam-se depois, na lista.</Nota>
          </fieldset>
        )}
        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
    </Folha>
  );
}

/* --- Uma intervenção ------------------------------------------------------------------ */

/* As duas maneiras de cobrar uma intervenção. */
const COMO_SE_COBRA = [
  { soma: false, nome: "Valor fixo", descricao: "O que se cobra pela intervenção, sempre o mesmo." },
  {
    soma: true,
    nome: "Mão de obra, somada ao valor de um artigo",
    descricao: "Como a troca da fechadura: o valor dela e mais a mão de obra.",
  },
] as const;

/** Uma intervenção do tarifário: acrescentar uma, ou mudar uma que já existe —
 *  o nome, o valor e como se cobra — e, de lá, retirá-la.
 *
 *  Uma intervenção cobra-se por um valor fixo, ou pela mão de obra somada ao
 *  valor de um artigo, como o original escreve a da fechadura ("Valor da
 *  fechadura acrescido de 25€ de mão de obra"). Na segunda, o artigo
 *  escreve-se com o "da" ou o "do" com que entra na frase, que não se
 *  adivinham, e a dica mostra a linha como o regulamento a vai escrever. */
export function FolhaDaIntervencao({ aberta, aoFechar, intervencao, aoFeito }: {
  aberta: boolean;
  aoFechar: () => void;
  /** A intervenção a mudar, como estava ao abrir; `null` para acrescentar uma. */
  intervencao: IntervencaoDaOrganizacao | null;
  aoFeito: (frase: string) => void;
}) {
  const id = useId();
  const emUso = useRecheioDaOrganizacao();
  const corpo = useRef<HTMLDivElement>(null);
  const erros = useErrosAMostrar();
  const confirmacao = useConfirmacao();
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [escrito, setEscrito] = useState<IntervencaoEscrita>(() => intervencaoEscrita(intervencao));
  const [razao, setRazao] = useState<string | null>(null);

  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setEscrito(intervencaoEscrita(intervencao));
      setRazao(null);
      erros.recomecar();
      confirmacao.recomecar();
    }
  }

  const perdida = Boolean(intervencao) && !emUso.intervencoes.some((i) => i.id === intervencao?.id);
  const lido = lerIntervencaoEscrita(escrito, emUso.intervencoes, intervencao?.id);
  const erroDe = (campo: "intervencao" | "valor" | "somaAoValor") => erros.erroDe(lido.erros, campo);
  const linha = escrito.soma ? fraseDaSoma(escrito) : null;

  function mudar(parte: Partial<IntervencaoEscrita>) {
    setEscrito({ ...escrito, ...parte });
    setRazao(null);
  }

  async function guardar() {
    setRazao(null);
    if (!lido.pedido) {
      erros.tentar();
      focarOPrimeiroErro(corpo.current);
      return;
    }
    if (intervencao) {
      const r = await editarIntervencao(intervencao.id, lido.pedido);
      if (!r.ok) {
        setRazao(r.razao);
        return;
      }
      aoFeito(fraseDaIntervencaoGuardada(r.antes, r.intervencao));
      return;
    }
    const r = await acrescentarIntervencao(lido.pedido);
    if (!r.ok) {
      setRazao(r.razao);
      return;
    }
    aoFeito(fraseDaIntervencaoAcrescentada(r.intervencao));
  }

  async function retirar() {
    if (!intervencao) return;
    const r = await retirarIntervencao(intervencao.id);
    confirmacao.pedir(false);
    if (!r.ok) {
      setRazao(r.razao);
      return;
    }
    aoFeito(fraseDaIntervencaoRetirada(r.intervencao));
  }

  return (
    <Folha
      aberta={aberta && !perdida}
      aoFechar={aoFechar}
      titulo={intervencao ? intervencao.intervencao : "Nova intervenção"}
      subtitulo="Tarifário das intervenções"
      rodape={(
        <Rodape
          confirmacao={confirmacao}
          retirar={intervencao ? {
            rotulo: "Retirar intervenção",
            pergunta: `«${intervencao.intervencao}» sai do tarifário, e deixa de aparecer no regulamento de todas as casas.`,
            naoSe: porQueNaoSeRetiraAIntervencao(emUso, intervencao.id),
            aoRetirar: retirar,
          } : undefined}
          accao={intervencao ? "Guardar" : "Acrescentar"}
          aoCancelar={aoFechar}
          aoGuardar={guardar}
        />
      )}
    >
      <div ref={corpo} className="folha-da-casa">
        <CampoDeTexto
          id={`${id}-intervencao`}
          rotulo="Intervenção"
          dica="Limpar, reparar ou repor em parte o que não ficou inutilizado: «Limpeza profissional de colchão»."
          erro={erroDe("intervencao")}
          valor={escrito.intervencao}
          aoMudar={(nome) => mudar({ intervencao: nome })}
          aoSair={() => erros.deixar("intervencao")}
          autoCapitalize="sentences"
        />
        <fieldset className="folha-da-casa__opcoes">
          <legend className="o-field__label">Como se cobra</legend>
          {COMO_SE_COBRA.map((o) => (
            <label key={String(o.soma)} className="o-choice o-choice--radio folha-da-casa__opcao">
              <input
                type="radio"
                name={`${id}-como`}
                checked={escrito.soma === o.soma}
                onChange={() => mudar({ soma: o.soma })}
              />
              <span className="o-choice__box" />
              <span className="o-choice__text">
                <span>{o.nome}</span>
                <span className="o-choice__desc">{o.descricao}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <CampoDeTexto
          id={`${id}-valor`}
          rotulo={escrito.soma ? "Mão de obra" : "Valor"}
          dica={escrito.soma ? "O que se soma ao valor do artigo, por cada vez." : "O que se cobra por cada vez."}
          erro={erroDe("valor")}
          valor={escrito.valor}
          aoMudar={(valor) => mudar({ valor })}
          aoSair={() => erros.deixar("valor")}
          modo="decimal"
          sufixo="€"
        />
        {escrito.soma && (
          <CampoDeTexto
            id={`${id}-soma`}
            rotulo="Artigo a que se soma"
            dica={linha
              ? `O regulamento escreve: «${linha}».`
              : "Com o «da» ou o «do» com que entra na frase: «da fechadura»."}
            erro={erroDe("somaAoValor")}
            valor={escrito.somaAoValor}
            aoMudar={(somaAoValor) => mudar({ somaAoValor })}
            aoSair={() => erros.deixar("somaAoValor")}
            autoCapitalize="none"
          />
        )}
        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
    </Folha>
  );
}

/* --- Voltar aos valores do Regulamento ---------------------------------------------- */

/** A pergunta antes de voltar aos valores do Regulamento Interno: o que volta —
 *  só as partes que se mudaram —, que o que se mudou se perde, e onde vale.
 *  Abrindo sem nada mudado, di-lo e só fecha.
 *
 *  A pergunta fixa-se ao abrir, e não acompanha a loja: voltar muda a loja no
 *  mesmo instante, e a folha tem de sair com a pergunta que fez, e não com "não
 *  há nada a repor". Se outro separador voltar primeiro, voltar aqui não muda
 *  nada, e a frase di-lo. */
export function FolhaDosValoresDoRegulamento({ aberta, aoFechar, aoFeito }: {
  aberta: boolean;
  aoFechar: () => void;
  aoFeito: (frase: string) => void;
}) {
  const emUso = useRecheioDaOrganizacao();
  const [razao, setRazao] = useState<string | null>(null);
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [pergunta, setPergunta] = useState<string | null>(null);
  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setRazao(null);
      setPergunta(emUso.mudado.recheio || emUso.mudado.tarifario ? fraseDoQueVolta(emUso, valoresDoRegulamento()) : null);
    }
  }

  async function voltar() {
    const antes = emUso.mudado;
    const r = await voltarAosValoresDoRegulamento();
    if (!r.ok) {
      setRazao(r.razao);
      return;
    }
    aoFeito(antes.recheio || antes.tarifario
      ? fraseDaVolta(antes)
      : "O recheio-tipo e o tarifário já estavam nos valores do Regulamento Interno.");
  }
  const mudado = pergunta !== null;

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Voltar aos valores do Regulamento?"
      subtitulo="Recheio e intervenções"
      rodape={mudado ? (
        <>
          <button type="button" className="o-btn marcar__voltar" onClick={aoFechar}>Cancelar</button>
          <BotaoDeGuardar className="o-btn o-btn--danger" aoCarregar={voltar}>
            <Icone nome="refresh" tamanho={20} />
            Voltar aos valores do Regulamento
          </BotaoDeGuardar>
        </>
      ) : (
        <button type="button" className="o-btn o-btn--primary" onClick={aoFechar}>Fechar</button>
      )}
    >
      <div className="folha-da-casa">
        {mudado ? (
          <>
            <p className="o-body">{pergunta}</p>
            <Nota>Vale para o regulamento de todas as casas e para os contratos gerados a partir de agora.</Nota>
          </>
        ) : (
          <Nota>O recheio-tipo e o tarifário já são os do Regulamento Interno: não há nada a repor.</Nota>
        )}
        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
    </Folha>
  );
}
