import { useEffect, useId, useRef, useState } from "react";
import type { DragEvent as EventoDeArrasto } from "react";
import { Folha } from "./Folha";
import { Nota } from "./Nota";
import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { CampoDoFormulario, ErroDoCampo } from "./CampoDoFormulario";
import type { LigacaoDoCampo } from "./CampoDoFormulario";
import { ComSufixo, Pilulas } from "./PecasDosCampos";
import { EscolhaDaCasa } from "./EscolhaDaCasa";
import { Icone } from "../lib/Icone";
import { data, euros, tamanhoDeFicheiro } from "../lib/formato";
import { eImagem, tipoDoFicheiro } from "../lib/tiposDeFicheiro";
import { CONSUMOS, nomeDosConsumos } from "../dados/seed";
import type { Consumo, Fatura } from "../dados/seed";
import { lerEuros } from "../contratacao/preparacao";
import {
  ACEITA_FATURAS, abrangePorOrdem, errosDaFatura, escritoDaFatura, fraseDaFaturaGuardada, fraseDepoisDeFechada,
  legendaDaFatura, problemaDoFicheiroDaFatura, temErros,
} from "../gestao/faturas";
import type { EfeitoNaConta, FaturaEscrita } from "../gestao/mesesDeConsumos";
import type { CampoDaFatura, EscritoDaFatura, FicheiroDaFatura } from "../gestao/faturas";
import { gravarFatura, novoIdDaFatura } from "../faturas/loja";
import { fraseDoQueFaltou, leituraParaOsCampos, lerFatura } from "../faturas/leitura";
import { Linhas } from "./Fichas";
import "../app/utilizacao-da-gestao.css";

const TODOS_OS_CAMPOS: CampoDaFatura[] = ["casa", "abrange", "inicio", "fim", "periodo", "fornecedor", "valor", "ficheiro"];

/** A leitura da factura pela IA, numa factura nova (caderno
 *  `2026-12-08-facturas-lidas-pela-ia.md`, decisões 6 e 7). */
type Leitura =
  | { estado: "a ler" }
  | { estado: "lida"; porLer: string[]; avisos: string[] }
  | { estado: "falhou"; razao: string };

/** A folha que carrega uma factura, ou muda uma que já existe (caderno
 *  `2026-10-21-a-vida-da-casa.md`, decisões 1, 21 a 23): a casa, o que cobre, o
 *  período, o fornecedor, o valor e o ficheiro, obrigatório.
 *
 *  Um ecrã só, como o "Fechar um espaço": são campos curtos. **Sem o mês de
 *  arrumação** desde as contas do excedente (decisão 2): o acerto é do mês do
 *  calendário, e a factura conta em todos os que cobre, pelos dias de cada um. A
 *  base ainda pede a coluna, e a folha manda-lhe o mês do início, sem uso. Antes
 *  de gravar, as notas dizem o que a gravação vai fazer a cada mês
 *  (`efeitosDaFatura`, decisão 10): fechá-lo, refazê-lo, ou lançar a diferença
 *  num que já entrou numa renda ou na caução.
 *
 *  Os erros aparecem junto ao campo, com as frases da base (`errosDaFatura`),
 *  quando se sai de um campo escrito, ao escolher o ficheiro, ou ao guardar. A
 *  folha fixa ao abrir o id de uma factura nova (um "Carregar" repetido depois de
 *  uma falha de rede não a duplica) e a versão que abriu, que a base confere.
 *  Uma gravação que acaba com a folha já fechada (um ficheiro grande a subir) diz
 *  o que fez na página (`aoAcabarDepois`). Apaga-se na ficha, e não aqui.
 *
 *  **Numa factura nova, a IA lê-a** (caderno `2026-12-08-facturas-lidas-pela-ia.md`):
 *  a folha começa pelo ficheiro, e ao escolher manda-o à função `ler-fatura`. Com
 *  tudo lido e sem erros, mostra só o resumo, para confirmar, com "Corrigir os
 *  dados"; com alguma coisa por ler ou um erro, os campos já preenchidos, com o
 *  que faltou numa nota. "Mudar" uma factura não relê nada. */
export function FolhaDaFatura({
  aberta, aoFechar, casas, casaInicial, fatura, faturas, hoje, efeitos, aoFeito, aoAcabarDepois,
}: {
  aberta: boolean;
  aoFechar: () => void;
  /** As casas da gestão com provisão de consumos (decisão 22). */
  casas: readonly { id: string; nome: string; morada: string; codigoPostal: string }[];
  /** A casa da página. */
  casaInicial?: string;
  /** A factura a mudar, ou `null` para carregar uma nova. */
  fatura: Fatura | null;
  /** As facturas da organização que se lêem (sem as apagadas): as da mesma casa
   *  dizem a sobreposição e o fecho. */
  faturas: readonly Fatura[];
  /** O dia de Lisboa, "AAAA-MM-DD". */
  hoje: string;
  /** O que gravar vai fazer aos meses da casa (`VistaDaGestao.efeitosDaFatura`). */
  efeitos: (casaId: string, antes: Fatura | null, depois: FaturaEscrita) => EfeitoNaConta[];
  aoFeito: (frase: string, fatura: { id: string; inicio: string; casaId: string }) => void;
  /** O que aconteceu a uma gravação que acabou com a folha já fechada, com a casa
   *  e a factura, para a página só o dizer onde ainda faz sentido. */
  aoAcabarDepois: (frase: string, casaId: string, faturaId: string) => void;
}) {
  const id = useId();
  const painel = useRef<HTMLDivElement>(null);
  const aRazao = useRef<HTMLDivElement>(null);
  /* Cada abertura tem o seu número: o resultado de uma gravação que acaba depois
     de a folha se fechar não cai na seguinte. */
  const abertura = useRef(0);
  const casaPedida = casas.some((c) => c.id === casaInicial) ? casaInicial! : casas.length === 1 ? casas[0].id : "";

  const [abertaAntes, setAbertaAntes] = useState(false);
  const [escrito, setEscrito] = useState<EscritoDaFatura>(() => escritoDaFatura(fatura, casaPedida));
  const [vistos, setVistos] = useState<ReadonlySet<CampoDaFatura>>(new Set());
  const [razao, setRazao] = useState<string | null>(null);
  const [aArrastar, setAArrastar] = useState(false);
  /* Conta as aberturas, para o botão que grava começar solto numa abertura nova. */
  const [aberturas, setAberturas] = useState(0);
  const [idDaFatura, setIdDaFatura] = useState(() => fatura?.id ?? novoIdDaFatura());
  const [versao, setVersao] = useState(() => fatura?.versao ?? 0);
  const [leitura, setLeitura] = useState<Leitura | null>(null);
  const [corrigir, setCorrigir] = useState(false);
  /* Cada ficheiro tem a sua leitura: a de um ficheiro trocado entretanto não cai. */
  const leituraAtual = useRef(0);

  /* Cada abertura começa da factura como está agora, ou vazia. */
  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setEscrito(escritoDaFatura(fatura, casaPedida));
      setVistos(new Set());
      setRazao(null);
      setAArrastar(false);
      setIdDaFatura(fatura?.id ?? novoIdDaFatura());
      setVersao(fatura?.versao ?? 0);
      setLeitura(null);
      setCorrigir(false);
      setAberturas((n) => n + 1);
    }
  }

  useEffect(() => {
    abertura.current += 1;
  }, [aberta]);

  useEffect(() => {
    if (!razao) return;
    const suave = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    aRazao.current?.scrollIntoView({ block: "nearest", behavior: suave ? "smooth" : "auto" });
  }, [razao]);

  /* A própria factura não conta, também uma nova que um "Carregar" sem resposta
     já gravou (a loja trá-la, com o id que a folha fixou ao abrir). */
  const erros = errosDaFatura(escrito, faturas, hoje, idDaFatura);
  const erroDe = (campo: CampoDaFatura) => (vistos.has(campo) ? erros[campo] ?? null : null);
  const ver = (...campos: CampoDaFatura[]) => setVistos((v) => new Set([...v, ...campos]));

  function mudar(parte: Partial<EscritoDaFatura>) {
    setEscrito((e) => ({ ...e, ...parte }));
    setRazao(null);
  }

  function alternar(consumo: Consumo) {
    mudar({
      abrange: escrito.abrange.includes(consumo)
        ? escrito.abrange.filter((c) => c !== consumo)
        : abrangePorOrdem([...escrito.abrange, consumo]),
    });
    ver("abrange");
  }

  function receberFicheiro(lista: FileList | null) {
    const ficheiro = lista?.[0];
    if (!ficheiro) return;
    mudar({ ficheiro: { novo: ficheiro } });
    /* Um ficheiro que não serve diz-se logo, e não só ao guardar. */
    ver("ficheiro");
    if (!fatura && !problemaDoFicheiroDaFatura(ficheiro)) void ler(ficheiro);
  }

  async function ler(ficheiro: File) {
    const esta = ++leituraAtual.current;
    const daAbertura = abertura.current;
    setLeitura({ estado: "a ler" });
    setCorrigir(false);
    const r = await lerFatura(ficheiro);
    if (esta !== leituraAtual.current || daAbertura !== abertura.current) return;
    if (!r.ok) {
      setLeitura({ estado: "falhou", razao: r.razao });
      return;
    }
    const { parte, porLer, avisos } = leituraParaOsCampos(r.lida, casas);
    setEscrito((e) => ({ ...e, ...parte }));
    /* Os erros do que se leu dizem-se logo, junto ao campo. */
    setVistos(new Set(TODOS_OS_CAMPOS));
    setLeitura({ estado: "lida", porLer, avisos });
  }

  function largarFicheiro(evento: EventoDeArrasto<HTMLLabelElement>) {
    evento.preventDefault();
    setAArrastar(false);
    receberFicheiro(evento.dataTransfer.files);
  }

  /* O que a gravação vai fazer aos meses: só com o que conta para as contas já
     escrito sem erros (a casa, o que cobre, o período e o valor). */
  const valorLido = lerEuros(escrito.valor);
  const contaPronta = !erros.casa && !erros.abrange && !erros.inicio && !erros.fim && !erros.periodo && !erros.valor
    && valorLido !== undefined;
  const avisos = contaPronta
    ? efeitos(escrito.casaId, fatura, { inicio: escrito.inicio, fim: escrito.fim, valor: valorLido, abrange: abrangePorOrdem(escrito.abrange) })
    : [];

  async function guardar() {
    if (leitura?.estado === "a ler") return;
    if (temErros(erros)) {
      setCorrigir(true);
      setVistos(new Set(TODOS_OS_CAMPOS));
      requestAnimationFrame(() => painel.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    if (!escrito.ficheiro) return;
    const esta = abertura.current;
    const gravada = {
      abrange: abrangePorOrdem(escrito.abrange),
      inicio: escrito.inicio,
      fim: escrito.fim,
    };
    const r = await gravarFatura({
      id: idDaFatura,
      casaId: escrito.casaId,
      versao,
      ...gravada,
      /* A coluna do fecho, que a base ainda pede e já não se usa: o mês do início. */
      mes: escrito.inicio.slice(0, 7),
      fornecedor: escrito.fornecedor.trim(),
      valor: lerEuros(escrito.valor) ?? 0,
      ficheiro: escrito.ficheiro,
      ...(fatura?.ficheiro.caminho ? { caminhoAntes: fatura.ficheiro.caminho } : {}),
    });
    /* A folha fechou-se entretanto: o que aconteceu diz-se na página. */
    if (esta !== abertura.current) {
      aoAcabarDepois(r.ok ? fraseDaFaturaGuardada(fatura, gravada) : fraseDepoisDeFechada(gravada, false, r),
        escrito.casaId, idDaFatura);
      return;
    }
    if (!r.ok) {
      setRazao(r.razao);
      return;
    }
    aoFeito(fraseDaFaturaGuardada(fatura, gravada), { id: idDaFatura, inicio: gravada.inicio, casaId: escrito.casaId });
  }

  const casa = casas.find((c) => c.id === escrito.casaId);
  /* O resumo, para confirmar: só numa factura nova, lida por inteiro e sem erros. */
  const resumo = !fatura && !corrigir && leitura?.estado === "lida" && leitura.porLer.length === 0 && !temErros(erros);
  const campoDoFicheiro = (
    <CampoDoFicheiro
      id={`${id}-ficheiro`}
      ficheiro={escrito.ficheiro}
      erro={erroDe("ficheiro")}
      aArrastar={aArrastar}
      aoArrastar={setAArrastar}
      aoReceber={receberFicheiro}
      aoLargar={largarFicheiro}
      aoTirar={() => { leituraAtual.current += 1; setLeitura(null); mudar({ ficheiro: null }); ver("ficheiro"); }}
      lida={!fatura}
    />
  );
  /* Um erro do par (acaba antes de começar, ou sobrepõe-se a outra) diz-se por
     baixo dos dois campos, e os dois apontam para ele. */
  const comOPeriodo = (ligacao: LigacaoDoCampo): Partial<LigacaoDoCampo> => (erroDe("periodo")
    ? { "aria-invalid": true, "aria-describedby": [ligacao["aria-describedby"], `${id}-periodo`].filter(Boolean).join(" ") }
    : {});

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo={fatura ? "Mudar a factura" : "Carregar factura"}
      subtitulo={fatura ? legendaDaFatura(fatura) : casa ? `A água, a luz ou o gás · ${casa.nome}` : "A água, a luz ou o gás de uma casa"}
      rodape={(
        <>
          <button type="button" className="o-btn" onClick={aoFechar}>Cancelar</button>
          <BotaoDeGuardar key={`guardar-${aberturas}`} className="o-btn o-btn--primary" aoCarregar={guardar}>
            {fatura ? "Guardar" : "Carregar factura"}
          </BotaoDeGuardar>
        </>
      )}
    >
      <div ref={painel} className="ficha o-stack">
        {!fatura && campoDoFicheiro}
        {!fatura && (
          <div aria-live="polite" className="o-stack">
            {leitura?.estado === "a ler" && <Nota>A ler a factura…</Nota>}
            {leitura?.estado === "falhou" && <Nota tom="aviso">{leitura.razao}</Nota>}
            {leitura?.estado === "lida" && leitura.porLer.length > 0 && !corrigir && (
              <Nota tom="aviso">{fraseDoQueFaltou(leitura.porLer)}</Nota>
            )}
            {leitura?.estado === "lida" && leitura.avisos.map((a) => <Nota key={a} tom="aviso">{a}</Nota>)}
          </div>
        )}

        {resumo ? (
          <>
            <Linhas
              linhas={[
                { rotulo: "Casa", valor: casa?.nome ?? "Por escolher" },
                { rotulo: "Cobre", valor: nomeDosConsumos(abrangePorOrdem(escrito.abrange)) },
                { rotulo: "Período", valor: `${data(escrito.inicio)} a ${data(escrito.fim)}` },
                { rotulo: "Fornecedor", valor: escrito.fornecedor.trim() },
                { rotulo: "Valor", valor: valorLido !== undefined ? euros(valorLido) : escrito.valor },
              ]}
            />
            <div>
              <button type="button" className="o-btn o-btn--sm" onClick={() => setCorrigir(true)}>
                Corrigir os dados
              </button>
            </div>
          </>
        ) : (
          <>
        {!fatura && casas.length > 1 && (
          <EscolhaDaCasa
            casas={casas}
            escolhida={escrito.casaId}
            aoEscolher={(casaId) => { mudar({ casaId }); ver("casa"); }}
            erro={erroDe("casa")}
          />
        )}

        <Pilulas
          rotulo="O que cobre"
          multipla
          opcoes={CONSUMOS.map((c) => ({ id: c.id, nome: c.nome, icone: c.icone }))}
          escolhidas={escrito.abrange}
          aoAlternar={alternar}
          erro={erroDe("abrange")}
          dica="A luz e o gás na mesma factura: escolha os dois."
        />

        <div className="editar-casa__pilha-curta">
          <div className="condicoes__par">
            <CampoDoFormulario id={`${id}-inicio`} rotulo="De" erro={erroDe("inicio")}>
              {(ligacao) => (
                <input
                  {...ligacao}
                  className="o-input"
                  type="date"
                  max={hoje}
                  value={escrito.inicio}
                  {...comOPeriodo(ligacao)}
                  onChange={(e) => mudar({ inicio: e.target.value })}
                  onBlur={() => ver("inicio", "periodo")}
                />
              )}
            </CampoDoFormulario>
            <CampoDoFormulario id={`${id}-fim`} rotulo="A" erro={erroDe("fim")}>
              {(ligacao) => (
                <input
                  {...ligacao}
                  className="o-input"
                  type="date"
                  max={hoje}
                  value={escrito.fim}
                  {...comOPeriodo(ligacao)}
                  onChange={(e) => mudar({ fim: e.target.value })}
                  onBlur={() => ver("fim", "periodo")}
                />
              )}
            </CampoDoFormulario>
          </div>
          <span id={`${id}-periodo`} className="editar-casa__sob-o-par">
            {erroDe("periodo") && <ErroDoCampo id={`${id}-periodo-erro`}>{erroDe("periodo")}</ErroDoCampo>}
          </span>
        </div>

        <div className="condicoes__par">
          <CampoDoFormulario id={`${id}-fornecedor`} rotulo="Fornecedor" erro={erroDe("fornecedor")}>
            {(ligacao) => (
              <input
                {...ligacao}
                className="o-input"
                type="text"
                autoComplete="off"
                placeholder="Serviços Municipalizados"
                value={escrito.fornecedor}
                onChange={(e) => mudar({ fornecedor: e.target.value })}
                onBlur={() => ver("fornecedor")}
              />
            )}
          </CampoDoFormulario>
          <CampoDoFormulario id={`${id}-valor`} rotulo="Valor" erro={erroDe("valor")}>
            {(ligacao) => (
              <ComSufixo sufixo="€">
                <input
                  {...ligacao}
                  className="o-input"
                  type="text"
                  inputMode="decimal"
                  placeholder="0,00"
                  value={escrito.valor}
                  onChange={(e) => mudar({ valor: e.target.value })}
                  onBlur={() => ver("valor")}
                />
              </ComSufixo>
            )}
          </CampoDoFormulario>
        </div>

        {fatura && campoDoFicheiro}
          </>
        )}

        {avisos.map((a) => <Nota key={a.texto} tom={a.aviso ? "aviso" : undefined}>{a.texto}</Nota>)}

        <div ref={aRazao}>{razao && <Nota tom="alerta">{razao}</Nota>}</div>
      </div>
    </Folha>
  );
}

/** O campo do ficheiro da factura: a zona de largar, o ficheiro escolhido, e o
 *  erro dele logo ao escolher. */
function CampoDoFicheiro({ id, ficheiro, erro, aArrastar, aoArrastar, aoReceber, aoLargar, aoTirar, lida }: {
  id: string;
  ficheiro: FicheiroDaFatura | null;
  erro: string | null;
  aArrastar: boolean;
  aoArrastar: (sim: boolean) => void;
  aoReceber: (lista: FileList | null) => void;
  aoLargar: (evento: EventoDeArrasto<HTMLLabelElement>) => void;
  aoTirar: () => void;
  /** Numa factura nova, a IA lê o ficheiro: a zona de largar di-lo. */
  lida?: boolean;
}) {
  const idDoErro = `${id}-erro`;
  const nome = ficheiro ? ("novo" in ficheiro ? ficheiro.novo.name || "Ficheiro escolhido" : ficheiro.mantido.nome || "Ficheiro da factura") : null;
  const bytes = ficheiro ? ("novo" in ficheiro ? ficheiro.novo.size : ficheiro.mantido.bytes) : undefined;
  const imagem = ficheiro && "novo" in ficheiro ? eImagem(tipoDoFicheiro(ficheiro.novo)) : false;
  const legenda = bytes !== undefined ? tamanhoDeFicheiro(bytes) : "";
  const descrito = [erro ? idDoErro : null, `${id}-formatos`].filter(Boolean).join(" ");
  return (
    <div className="o-field">
      <span className="o-field__label" id={`${id}-rotulo`}>Ficheiro</span>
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
            {ficheiro ? "Escolher outro ficheiro" : "Largue aqui a factura ou toque para a escolher"}
          </span>
          <span className="o-dropzone__hint" id={`${id}-formatos`}>
            PDF, ou uma fotografia em JPEG, PNG ou WebP, até 10 MB{lida ? ". A app lê os dados da factura." : ""}
          </span>
          <input
            className="o-sr-only"
            type="file"
            accept={ACEITA_FATURAS}
            aria-labelledby={`${id}-rotulo`}
            aria-invalid={erro ? true : undefined}
            aria-describedby={descrito}
            onChange={(e) => { aoReceber(e.target.files); e.target.value = ""; }}
          />
        </label>
        {ficheiro && nome && (
          <div className="o-filelist">
            <div className="o-file assinado__ficheiro">
              <span className="o-file__icon">
                <Icone nome={imagem ? "image" : "fileText"} tamanho={20} />
              </span>
              <span className="o-file__name o-truncate">{nome}</span>
              {legenda && <span className="o-file__meta">{legenda}</span>}
              <button
                type="button"
                className="o-btn o-btn--icon o-btn--sm o-btn--ghost o-pressable o-file__action"
                aria-label={`Tirar ${nome}`}
                onClick={aoTirar}
              >
                <Icone nome="trash" tamanho={16} />
              </button>
            </div>
          </div>
        )}
      </div>
      <span className="o-sr-only" aria-live="polite">{ficheiro && nome ? [nome, legenda].filter(Boolean).join(", ") : ""}</span>
      {erro && <ErroDoCampo id={idDoErro}>{erro}</ErroDoCampo>}
    </div>
  );
}
