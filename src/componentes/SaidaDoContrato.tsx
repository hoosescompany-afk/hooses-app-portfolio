import { useId, useRef, useState } from "react";
import type { DragEvent as EventoDeArrasto } from "react";
import { Folha } from "./Folha";
import { Nota } from "./Nota";
import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { CampoDoFormulario, ErroDoCampo } from "./CampoDoFormulario";
import { CampoDeTexto } from "./CamposDaCasa";
import { Linhas, Seccao } from "./Fichas";
import type { Linha } from "./Fichas";
import { OQueSeFez } from "./FichaDaUnidade";
import { useErrosAMostrar } from "./escritaDaCasa";
import {
  danoEscrito, deOndeVem, dicaDoValor, fraseDaSaida, fraseDoQueFalta, notaDaSaidaAntesDoFim, notasDosDanos,
  novoIdDoDano, problemaDoAuto, saidaEscrita, textoDosDanos, valorProposto,
} from "./escritaDaSaida";
import { Icone } from "../lib/Icone";
import { euros } from "../lib/formato";
import { apagarAutoDaVistoria, guardarAutoDaVistoria, useAutoDaVistoria } from "../lib/documentos";
import type { AssinadoGuardado } from "../lib/documentos";
import type { LinhaDeContrato } from "../gestao/dados";
import { nomesDosTitulares } from "../gestao/contratos";
import { dia } from "../gestao/quartos";
import { lerEuros, eurosParaEscrever } from "../contratacao/preparacao";
import { useRecheioDaOrganizacao } from "../organizacao/loja";
import type { ArtigoDaOrganizacao, CategoriaDaOrganizacao } from "../organizacao/recheio";
import type { TextosDoContrato } from "../contratos/cessacao";
import {
  MAXIMO_DE_DANOS, artigoDaSoma, danoDoRecheio, danoDoTarifario, lerSaida, totalDosDanos,
} from "../contratos/saida";
import type { DanoEscrito, SaidaEscrita } from "../contratos/saida";
import { desfazerSaida, registarSaida } from "../contratos/terminar";
import { ACEITA_DE_CONTRATO, mostraSe } from "../lib/tiposDeFicheiro";

/** A saída e a vistoria de um contrato, na ficha dele (caderno
 *  `docs/cadernos/2026-10-12-terminar-e-renovar.md`, secção 3): o dia em que as
 *  chaves foram entregues, se vieram todas, a vistoria, os danos e o auto.
 *
 *  **A secção é uma superfície da ficha**, e não se eleva; os danos são itens de
 *  uma lista, e elevam-se (`o-lift`: o cartão não leva a lado nenhum). Sem
 *  saída, diz o que falta e tem "Registar a saída"; a página só a monta quando
 *  há o que mostrar (`mostraASaida`). Com ela, as linhas, os danos um a um com
 *  de onde vem o valor, a nota, o auto, e "Mudar a saída" e "Desfazer a saída"
 *  — que a base recusa depois de a caução estar liquidada com esta saída, e por
 *  isso dão lugar a uma nota que o diz. Pela mesma razão, numa caução liquidada
 *  sem saída (um contrato que acabou sem ela, `podeLiquidar`), "Registar a
 *  saída" dá lugar a uma nota: a base recusa registar uma saída com uma
 *  liquidação em vigor, e a secção não esconde porquê.
 *
 *  O que se fez diz-se numa frase por cima (`OQueSeFez`), deste contrato:
 *  saltar para a ficha de outro não a leva. O auto que não ficou guardado
 *  diz-se numa nota, pelo estado do armazenamento (`useAutoDaVistoria`). */
export function SaidaDoContrato({ linha, textos, hoje }: {
  linha: LinhaDeContrato;
  textos: TextosDoContrato;
  hoje: string;
}) {
  const { contrato } = linha;
  const { saida, liquidacao } = contrato;
  const auto = useAutoDaVistoria(saida ? contrato.id : null);
  const [aRegistar, setARegistar] = useState(false);
  const [aDesfazer, setADesfazer] = useState(false);
  const [feito, setFeito] = useState<{ contratoId: string; frase: string } | null>(null);
  const dizer = (frase: string) => setFeito({ contratoId: contrato.id, frase });

  const textoDoAuto = !auto.carregado
    ? "A carregar…"
    : auto.aGuardar
      ? "A guardar…"
      : auto.assinado
        ? `Guardado a ${dia(auto.assinado.guardadoEm.slice(0, 10))}`
        : "Sem auto";

  const linhas: Linha[] | undefined = saida
    ? [
        { rotulo: "Chaves entregues a", valor: dia(saida.chavesEm) },
        { rotulo: "Chaves", valor: saida.chavesTodas ? "Todas, com as cópias" : "Faltam chaves ou cópias" },
        { rotulo: "Vistoria a", valor: saida.vistoriaEm ? dia(saida.vistoriaEm) : "Sem dia registado" },
        ...(saida.presentes ? [{ rotulo: "Quem esteve", valor: saida.presentes }] : []),
        { rotulo: "Danos", valor: textoDosDanos(saida.danos) },
        { rotulo: "Auto da vistoria", valor: textoDoAuto },
      ]
    : undefined;
  const antesDoFim = saida ? notaDaSaidaAntesDoFim(contrato, saida.chavesEm, textos) : null;

  return (
    <Seccao nivel={2} titulo="A saída" linhas={linhas}>
      <OQueSeFez frase={feito?.contratoId === contrato.id ? feito.frase : null} />
      {!saida && !liquidacao && <p className="o-caption">{fraseDoQueFalta(contrato, hoje)}</p>}
      {saida && saida.danos.length > 0 && (
        <ul className="saida__danos" aria-label="Danos da vistoria">
          {saida.danos.map((d) => (
            <li key={d.id} className="o-card o-lift">
              <div className="o-card__body residente__item">
                <span className="residente__texto">
                  <span className="residente__nome">{d.descricao}</span>
                  <span className="o-caption">{deOndeVem(d)}</span>
                </span>
                <span className="quartos__valor">{euros(d.valor)}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
      {saida?.nota && <Nota>{saida.nota}</Nota>}
      {antesDoFim && <Nota>{antesDoFim}</Nota>}
      {saida && auto.assinado && (
        /* Um auto em HEIC não se mostra num separador: descarrega-se com o nome. */
        <a
          className="residente__atalho"
          href={auto.assinado.url}
          target="_blank"
          rel="noreferrer"
          download={mostraSe(auto.assinado.tipo) ? undefined : auto.assinado.nome}
        >
          Ver o auto da vistoria
          <Icone nome="chevronRight" tamanho={16} />
        </a>
      )}
      {auto.erro && <Nota tom="aviso">{auto.erro}</Nota>}
      {saida && liquidacao && (
        <Nota>
          A caução já está liquidada com esta saída. Para mudar ou desfazer a saída, desfaça primeiro a liquidação.
        </Nota>
      )}
      {!saida && liquidacao && (
        <Nota>
          A caução foi liquidada sem a saída registada. Para registar a saída, desfaça primeiro a liquidação.
        </Nota>
      )}

      {!saida && !liquidacao && (
        <button
          type="button"
          className="o-btn o-btn--secondary o-btn--sm ficha-do-contrato__accao"
          onClick={() => setARegistar(true)}
        >
          <Icone nome="key" tamanho={16} />
          Registar a saída
        </button>
      )}
      {saida && !liquidacao && (
        <div className="o-row o-row--wrap">
          <button type="button" className="o-btn o-btn--secondary o-btn--sm" onClick={() => setARegistar(true)}>
            <Icone nome="edit" tamanho={16} />
            Mudar a saída
          </button>
          <button type="button" className="o-btn o-btn--secondary o-btn--sm" onClick={() => setADesfazer(true)}>
            <Icone nome="refresh" tamanho={16} />
            Desfazer a saída
          </button>
        </div>
      )}

      {/* Sempre montadas: registada ou desfeita a saída, os botões trocam, e a
          folha tem de poder fechar-se com a animação dela e devolver o foco. */}
      <FolhaDaSaida
        aberta={aRegistar}
        aoFechar={() => setARegistar(false)}
        linha={linha}
        textos={textos}
        hoje={hoje}
        auto={auto.assinado}
        aoFeito={(frase) => {
          setARegistar(false);
          dizer(frase);
        }}
      />
      <FolhaDeDesfazerASaida
        aberta={aDesfazer}
        aoFechar={() => setADesfazer(false)}
        contratoId={contrato.id}
        comAuto={Boolean(auto.assinado)}
        aoDesfazer={(frase) => {
          setADesfazer(false);
          dizer(frase);
        }}
      />
    </Seccao>
  );
}

/* --- Registar ou mudar a saída ------------------------------------------------------ */

/** De onde vem um dano, por baixo do nome dele na folha. */
const ORIGEM: Record<DanoEscrito["origem"], string> = {
  recheio: "Do recheio",
  tarifario: "Do tarifário",
  mao: "Escrito à mão",
};

/** O valor do `<select>` do artigo de uma intervenção quando o artigo guardado
 *  já não está no recheio da organização (mudou de nome ou de valor nas
 *  Definições): fica como estava, e escolhe-se outro se se quiser. */
const ARTIGO_GUARDADO = "guardado";

/** "Registar a saída", e "Mudar a saída" com o que lá está: um pop-up só, sem
 *  passos — as chaves, a vistoria, os danos, o auto e a nota.
 *
 *  **Os danos escolhem-se do recheio-tipo e do tarifário da organização** (os
 *  das Definições), ou escrevem-se à mão. A escolha abre-se dentro da folha, por
 *  baixo da lista — os pop-ups não se empilham —, e o valor de cada dano
 *  propõe-se pelas regras do regulamento (`danoDoRecheio`, `danoDoTarifario`),
 *  com a conta por baixo do campo, e muda-se à mão. Numa intervenção que soma o
 *  valor de um artigo, o artigo propõe-se pelo nome (`artigoDaSoma`) e
 *  escolhe-se outro no próprio dano. As regras dizem-se por baixo da lista, com
 *  as cláusulas só quando o regulamento é o da Hooses (`notasDosDanos`).
 *
 *  **Gravar**: as regras de `lerSaida`, com as palavras da base, mostram-se
 *  junto a cada campo depois de se sair dele ou de se tentar guardar, e o foco
 *  vai ao primeiro por acertar. A saída grava-se primeiro (`registarSaida`), e
 *  só depois o auto, sem esperar por ele: uma escrita do auto que falhe não
 *  desfaz a saída, e a secção di-lo. A recusa da base fica no pop-up, numa nota
 *  de alerta. Arruma-se ao abrir, e não ao fechar, para a folha sair com o que
 *  mostrava. */
function FolhaDaSaida({ aberta, aoFechar, linha, textos, hoje, auto, aoFeito }: {
  aberta: boolean;
  aoFechar: () => void;
  linha: LinhaDeContrato;
  textos: TextosDoContrato;
  hoje: string;
  /** O auto que já está guardado, quando o há. */
  auto: AssinadoGuardado | null;
  /** Gravado: a frase do que se fez. A secção fecha a folha. */
  aoFeito: (frase: string) => void;
}) {
  const id = useId();
  const corpo = useRef<HTMLDivElement>(null);
  const recheio = useRecheioDaOrganizacao();
  const erros = useErrosAMostrar();
  const { contrato } = linha;
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [aMudar, setAMudar] = useState(false);
  const [escrita, setEscrita] = useState<SaidaEscrita>(() => saidaEscrita(contrato, hoje));
  const [escolha, setEscolha] = useState<"recheio" | "tarifario" | null>(null);
  const [escolhido, setEscolhido] = useState("");
  const [ficheiro, setFicheiro] = useState<File | null>(null);
  const [tirarOAuto, setTirarOAuto] = useState(false);
  const [aArrastar, setAArrastar] = useState(false);
  const [razao, setRazao] = useState<string | null>(null);

  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setAMudar(Boolean(contrato.saida));
      setEscrita(saidaEscrita(contrato, hoje));
      setEscolha(null);
      setEscolhido("");
      setFicheiro(null);
      setTirarOAuto(false);
      setAArrastar(false);
      setRazao(null);
      erros.recomecar();
    }
  }

  const artigos: ArtigoDaOrganizacao[] = recheio.categorias.flatMap((c) => c.artigos);
  const leitura = lerSaida(contrato, escrita, hoje, dia);
  const erroDoFicheiro = ficheiro ? problemaDoAuto(ficheiro) : null;
  const antesDoFim = notaDaSaidaAntesDoFim(contrato, escrita.chavesEm, textos);
  const autoAVista = ficheiro ? null : tirarOAuto ? null : auto;
  const cheia = escrita.danos.length >= MAXIMO_DE_DANOS;
  const total = totalDosDanos(escrita.danos.map((d) => ({ valor: lerEuros(d.valor) ?? 0 })));

  const erroDe = (campo: "chavesEm" | "vistoriaEm" | "presentes" | "nota") => erros.erroDe(leitura.erros, campo);
  const erroDoDano = (danoId: string, campo: "descricao" | "valor") => {
    const chave = `dano:${danoId}:${campo}`;
    return erros.erroDe({ [chave]: leitura.errosDosDanos[danoId]?.[campo] }, chave);
  };
  const idDoCampo = (danoId: string, campo: string) => `${id}-dano-${danoId}-${campo}`;
  const focar = (alvo: string) => requestAnimationFrame(() => document.getElementById(alvo)?.focus());

  /* --- As mudanças ------------------------------------------------------------ */

  function mudar(parte: Partial<SaidaEscrita>) {
    setEscrita({ ...escrita, ...parte });
    setRazao(null);
  }

  const trocarDano = (novo: DanoEscrito) => mudar({ danos: escrita.danos.map((d) => (d.id === novo.id ? novo : d)) });

  function acrescentar(d: DanoEscrito, foco: "descricao" | "valor") {
    mudar({ danos: [...escrita.danos, d] });
    focar(idDoCampo(d.id, foco));
  }

  function tirar(d: DanoEscrito) {
    mudar({ danos: escrita.danos.filter((x) => x.id !== d.id) });
  }

  /* Abrir a escolha do recheio ou do tarifário, ou fechá-la quando já está
     aberta nesse; o foco vai à lista, que é o que se faz a seguir. */
  function abrirEscolha(qual: "recheio" | "tarifario") {
    if (escolha === qual) {
      setEscolha(null);
      return;
    }
    setEscolha(qual);
    setEscolhido("");
    focar(`${id}-escolhido`);
  }

  function acrescentarEscolhido() {
    if (escolha === "recheio") {
      const artigo = artigos.find((a) => a.id === escolhido);
      if (!artigo) return;
      acrescentar(danoEscrito(danoDoRecheio(artigo, textos, novoIdDoDano())), "valor");
    } else if (escolha === "tarifario") {
      const intervencao = recheio.intervencoes.find((i) => i.id === escolhido);
      if (!intervencao) return;
      const artigo = intervencao.somaAoValor ? artigoDaSoma(intervencao.somaAoValor, artigos) : null;
      acrescentar(danoEscrito(danoDoTarifario(intervencao, artigo, novoIdDoDano())), "valor");
    }
    setEscolha(null);
    setEscolhido("");
  }

  function acrescentarAMao() {
    setEscolha(null);
    acrescentar({ id: novoIdDoDano(), origem: "mao", descricao: "", valor: "" }, "descricao");
  }

  /* Outro artigo numa intervenção que soma o valor de um: o valor volta a ser o
     proposto, a mão de obra com o artigo novo, ou só ela. */
  function mudarArtigo(d: DanoEscrito, artigoId: string) {
    if (artigoId === ARTIGO_GUARDADO) return;
    const artigo = artigos.find((a) => a.id === artigoId);
    const novo: DanoEscrito = { ...d };
    delete novo.soma;
    if (artigo) novo.soma = { artigo: artigo.artigo, valor: artigo.valor };
    const proposto = valorProposto(novo);
    trocarDano({ ...novo, valor: proposto === null ? d.valor : eurosParaEscrever(proposto) });
  }

  function receberFicheiro(lista: FileList | null) {
    const primeiro = lista?.[0];
    if (!primeiro) return;
    setFicheiro(primeiro);
    setRazao(null);
  }

  function largarFicheiro(evento: EventoDeArrasto<HTMLLabelElement>) {
    evento.preventDefault();
    setAArrastar(false);
    receberFicheiro(evento.dataTransfer.files);
  }

  function tirarFicheiro() {
    if (ficheiro) setFicheiro(null);
    else setTirarOAuto(true);
  }

  async function guardar() {
    setRazao(null);
    const { lida } = leitura;
    if (!lida || erroDoFicheiro) {
      erros.tentar();
      requestAnimationFrame(() => corpo.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    const mudada = Boolean(contrato.saida);
    const feito = await registarSaida(contrato.id, lida);
    if (!feito.ok) {
      setRazao(feito.razao);
      return;
    }
    /* O auto vai depois, e não se espera por ele: a secção mostra-o "a
       guardar", e diz se não ficou. */
    const autoTirado = !ficheiro && tirarOAuto && Boolean(auto);
    if (ficheiro) void guardarAutoDaVistoria(contrato.id, ficheiro);
    else if (autoTirado) void apagarAutoDaVistoria(contrato.id);
    aoFeito(fraseDaSaida(lida, { mudada, autoTirado }));
  }

  /* --- O pop-up --------------------------------------------------------------- */

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo={aMudar ? "Mudar a saída" : "Registar a saída"}
      subtitulo={`${linha.unidade.nome} · ${linha.casa.nome} · ${nomesDosTitulares(linha.titulares)}`}
      rodape={
        <>
          <button type="button" className="o-btn marcar__voltar" onClick={aoFechar}>Cancelar</button>
          <BotaoDeGuardar className="o-btn o-btn--primary" aoCarregar={guardar}>
            {aMudar ? "Guardar" : "Registar a saída"}
          </BotaoDeGuardar>
        </>
      }
    >
      <div ref={corpo} className="folha-da-casa">
        <fieldset className="folha-da-casa__grupo">
          <legend className="o-overline">Chaves</legend>
          <CampoDeTexto
            id={`${id}-chaves`}
            rotulo="Entregues a"
            dica="O dia em que o inquilino entregou as chaves."
            erro={erroDe("chavesEm")}
            valor={escrita.chavesEm}
            aoMudar={(chavesEm) => mudar({ chavesEm })}
            aoSair={() => erros.deixar("chavesEm")}
            tipo="date"
            min={contrato.inicio}
            max={hoje}
          />
          <label className="o-choice">
            <input
              type="checkbox"
              checked={escrita.chavesTodas}
              onChange={(e) => mudar({ chavesTodas: e.target.checked })}
            />
            <span className="o-choice__box" />
            <span className="o-choice__text">
              <span>Vieram todas as chaves, com as cópias</span>
              <span className="o-choice__desc">
                {textos.tipo === "casa" && textos.regulamentoDaHooses
                  ? "As chaves recebidas na entrada e as cópias que delas se fizeram (5.2 do regulamento)."
                  : "As chaves recebidas na entrada e as cópias que delas se fizeram."}
              </span>
            </span>
          </label>
          {antesDoFim && <Nota>{antesDoFim}</Nota>}
        </fieldset>

        <fieldset className="folha-da-casa__grupo">
          <legend className="o-overline">Vistoria</legend>
          <div className="condicoes__par">
            <CampoDeTexto
              id={`${id}-vistoria`}
              rotulo="Feita a"
              opcional
              erro={erroDe("vistoriaEm")}
              valor={escrita.vistoriaEm}
              aoMudar={(vistoriaEm) => mudar({ vistoriaEm })}
              aoSair={() => erros.deixar("vistoriaEm")}
              tipo="date"
              min={contrato.inicio}
              max={hoje}
            />
            <CampoDeTexto
              id={`${id}-presentes`}
              rotulo="Quem esteve"
              opcional
              dica="Quem fez a vistoria e quem a acompanhou."
              erro={erroDe("presentes")}
              valor={escrita.presentes}
              aoMudar={(presentes) => mudar({ presentes })}
              aoSair={() => erros.deixar("presentes")}
              autoCapitalize="words"
            />
          </div>
        </fieldset>

        <section className="folha-da-casa__seccao" aria-labelledby={`${id}-danos`}>
          <h3 id={`${id}-danos`} className="o-overline">Danos</h3>
          {escrita.danos.length === 0 ? (
            <p className="o-caption">Nenhum dano registado. Acrescente os que a vistoria encontrou.</p>
          ) : (
            <ul className="saida__danos">
              {escrita.danos.map((d) => (
                <DanoNaFolha
                  key={d.id}
                  dano={d}
                  idDoCampo={(campo) => idDoCampo(d.id, campo)}
                  textos={textos}
                  artigos={artigos}
                  categorias={recheio.categorias}
                  pedeArtigo={d.origem === "tarifario" && (Boolean(d.soma)
                    || Boolean(recheio.intervencoes.find((i) => i.intervencao === d.descricao)?.somaAoValor))}
                  erroDe={(campo) => erroDoDano(d.id, campo)}
                  aoSair={(campo) => erros.deixar(`dano:${d.id}:${campo}`)}
                  aoMudar={trocarDano}
                  aoMudarArtigo={(artigoId) => mudarArtigo(d, artigoId)}
                  aoTirar={() => tirar(d)}
                />
              ))}
            </ul>
          )}
          {escrita.danos.length > 0 && <Linhas linhas={[{ rotulo: "Total dos danos", valor: euros(total) }]} />}
          {erros.tentou && leitura.erros.danos && (
            <ErroDoCampo id={`${id}-danos-erro`}>{leitura.erros.danos}</ErroDoCampo>
          )}

          <div className="o-row o-row--wrap">
            <button
              type="button"
              className="o-btn o-btn--secondary o-btn--sm"
              aria-expanded={escolha === "recheio"}
              disabled={cheia}
              onClick={() => abrirEscolha("recheio")}
            >
              <Icone nome="sofa" tamanho={16} />
              Do recheio
            </button>
            <button
              type="button"
              className="o-btn o-btn--secondary o-btn--sm"
              aria-expanded={escolha === "tarifario"}
              disabled={cheia}
              onClick={() => abrirEscolha("tarifario")}
            >
              <Icone nome="wrench" tamanho={16} />
              Do tarifário
            </button>
            <button type="button" className="o-btn o-btn--secondary o-btn--sm" disabled={cheia} onClick={acrescentarAMao}>
              <Icone nome="edit" tamanho={16} />
              À mão
            </button>
          </div>

          {escolha && (
            <div className="folha-da-casa__juntar">
              <CampoDoFormulario
                id={`${id}-escolhido`}
                rotulo={escolha === "recheio" ? "Artigo do recheio" : "Intervenção do tarifário"}
              >
                {(ligacao) => (
                  <span className="o-select-wrap">
                    <select
                      {...ligacao}
                      className="o-select"
                      autoComplete="off"
                      value={escolhido}
                      onChange={(e) => setEscolhido(e.target.value)}
                    >
                      <option value="">Escolha</option>
                      {escolha === "recheio"
                        ? recheio.categorias.map((c) => (
                            <optgroup key={c.id} label={c.categoria}>
                              {c.artigos.map((a) => (
                                <option key={a.id} value={a.id}>{`${a.artigo} · ${euros(a.valor)}`}</option>
                              ))}
                            </optgroup>
                          ))
                        : recheio.intervencoes.map((i) => (
                            <option key={i.id} value={i.id}>
                              {`${i.intervencao} · ${euros(i.valor)}${i.somaAoValor ? ` mais o valor ${i.somaAoValor}` : ""}`}
                            </option>
                          ))}
                    </select>
                  </span>
                )}
              </CampoDoFormulario>
              <button
                type="button"
                className="o-btn o-btn--secondary"
                disabled={!escolhido}
                onClick={acrescentarEscolhido}
              >
                <Icone nome="plus" tamanho={20} />
                Acrescentar
              </button>
            </div>
          )}

          {notasDosDanos(textos).map((n) => <Nota key={n}>{n}</Nota>)}
        </section>

        <section className="folha-da-casa__seccao" aria-labelledby={`${id}-auto`}>
          <h3 id={`${id}-auto`} className="o-overline">Auto da vistoria</h3>
          <div className="o-upload assinado">
            <label
              className={`o-dropzone${aArrastar ? " is-dragover" : ""}`}
              onDragOver={(e) => { e.preventDefault(); setAArrastar(true); }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setAArrastar(false);
              }}
              onDrop={largarFicheiro}
            >
              <span className="o-dropzone__icon">
                <Icone nome="uploadCloud" tamanho={24} />
              </span>
              <span className="o-dropzone__title">
                {ficheiro || autoAVista
                  ? "Escolher outro ficheiro"
                  : "Largue aqui o auto da vistoria ou toque para o escolher"}
              </span>
              <span className="o-dropzone__hint">PDF ou imagem, opcional</span>
              <input
                className="o-sr-only"
                type="file"
                accept={ACEITA_DE_CONTRATO}
                aria-invalid={erroDoFicheiro ? true : undefined}
                aria-describedby={erroDoFicheiro ? `${id}-auto-erro` : undefined}
                onChange={(e) => { receberFicheiro(e.target.files); e.target.value = ""; }}
              />
            </label>
            {(ficheiro || autoAVista) && (
              <div className="o-filelist">
                <div className="o-file assinado__ficheiro">
                  <span className="o-file__icon">
                    <Icone
                      nome={(ficheiro?.type ?? autoAVista?.tipo ?? "").startsWith("image/") ? "image" : "fileText"}
                      tamanho={20}
                    />
                  </span>
                  <span className="o-file__name o-truncate">{ficheiro?.name ?? autoAVista?.nome}</span>
                  <button
                    type="button"
                    className="o-btn o-btn--icon o-btn--sm o-btn--ghost o-pressable o-file__action"
                    aria-label={`Tirar ${ficheiro?.name ?? autoAVista?.nome}`}
                    onClick={tirarFicheiro}
                  >
                    <Icone nome="trash" tamanho={16} />
                  </button>
                </div>
              </div>
            )}
          </div>
          {erroDoFicheiro && <ErroDoCampo id={`${id}-auto-erro`}>{erroDoFicheiro}</ErroDoCampo>}
          {auto && tirarOAuto && !ficheiro && (
            <Nota>O auto que estava guardado apaga-se ao guardar. Para o manter, cancele.</Nota>
          )}
          <Nota>
            O auto fica guardado no servidor, com o contrato. Guarde também o original com os papéis da casa.
          </Nota>
        </section>

        <CampoDoFormulario
          id={`${id}-nota`}
          rotulo="Nota"
          opcional
          dica="Fica registada com a saída."
          erro={erroDe("nota")}
        >
          {(ligacao) => (
            <textarea
              {...ligacao}
              className="o-textarea"
              rows={3}
              value={escrita.nota}
              onChange={(e) => mudar({ nota: e.target.value })}
              onBlur={() => erros.deixar("nota")}
            />
          )}
        </CampoDoFormulario>

        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
    </Folha>
  );
}

/** Um dano, na folha: um cartão da lista, com o nome e de onde vem por cima,
 *  e o que se escreve — o que é, num dano à mão; o artigo, numa intervenção que
 *  soma o valor de um; e o valor, sempre, com a conta das regras por baixo — e
 *  "Tirar". O cartão é uma superfície: o que se carrega vive lá dentro, e por
 *  isso eleva-se pelo `o-lift` (regra 6). */
function DanoNaFolha({
  dano, idDoCampo, textos, artigos, categorias, pedeArtigo, erroDe, aoSair, aoMudar, aoMudarArtigo, aoTirar,
}: {
  dano: DanoEscrito;
  idDoCampo: (campo: string) => string;
  textos: TextosDoContrato;
  artigos: readonly ArtigoDaOrganizacao[];
  categorias: readonly CategoriaDaOrganizacao[];
  pedeArtigo: boolean;
  erroDe: (campo: "descricao" | "valor") => string | undefined;
  aoSair: (campo: "descricao" | "valor") => void;
  aoMudar: (d: DanoEscrito) => void;
  aoMudarArtigo: (artigoId: string) => void;
  aoTirar: () => void;
}) {
  const aMao = dano.origem === "mao";
  const nome = aMao ? dano.descricao.trim() || "este dano" : dano.descricao;
  const idDoTitulo = idDoCampo("titulo");
  /* O artigo escolhido, pelo nome e pelo valor que o dano guardou: um artigo
     mudado depois nas Definições já não é o mesmo, e fica como estava. */
  const artigoAtual = dano.soma
    ? artigos.find((a) => a.artigo === dano.soma?.artigo && Math.round(a.valor * 100) === Math.round(dano.soma.valor * 100))
      ?.id ?? ARTIGO_GUARDADO
    : "";

  return (
    <li className="o-card o-lift saida__dano">
      <div className="o-card__body saida__dano-corpo" role="group" aria-labelledby={idDoTitulo}>
        <div className="saida__dano-topo">
          <span className="residente__texto">
            <span id={idDoTitulo} className="residente__nome">{aMao ? ORIGEM.mao : dano.descricao}</span>
            {!aMao && <span className="o-caption">{ORIGEM[dano.origem]}</span>}
          </span>
          <button
            type="button"
            className="o-btn o-btn--ghost o-btn--sm"
            aria-label={`Tirar ${nome}`}
            onClick={aoTirar}
          >
            <Icone nome="trash" tamanho={16} />
            Tirar
          </button>
        </div>

        {aMao && (
          <CampoDeTexto
            id={idDoCampo("descricao")}
            rotulo="O que é"
            dica="O que se estragou ou falta, e onde: «Estore da janela partido»."
            erro={erroDe("descricao")}
            valor={dano.descricao}
            aoMudar={(descricao) => aoMudar({ ...dano, descricao })}
            aoSair={() => aoSair("descricao")}
            autoCapitalize="sentences"
          />
        )}

        {pedeArtigo && (
          <CampoDoFormulario
            id={idDoCampo("artigo")}
            rotulo="Artigo a que se soma"
            dica="Proposto pelo nome da intervenção. Escolha outro, se não for este."
          >
            {(ligacao) => (
              <span className="o-select-wrap">
                <select
                  {...ligacao}
                  className="o-select"
                  autoComplete="off"
                  value={artigoAtual}
                  onChange={(e) => aoMudarArtigo(e.target.value)}
                >
                  <option value="">Nenhum: só a mão de obra</option>
                  {artigoAtual === ARTIGO_GUARDADO && dano.soma && (
                    <option value={ARTIGO_GUARDADO}>{`${dano.soma.artigo} · ${euros(dano.soma.valor)}`}</option>
                  )}
                  {categorias.map((c) => (
                    <optgroup key={c.id} label={c.categoria}>
                      {c.artigos.map((a) => (
                        <option key={a.id} value={a.id}>{`${a.artigo} · ${euros(a.valor)}`}</option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </span>
            )}
          </CampoDoFormulario>
        )}

        <div className="saida__valor">
          <CampoDeTexto
            id={idDoCampo("valor")}
            rotulo="Valor"
            dica={dicaDoValor(dano, textos)}
            erro={erroDe("valor")}
            valor={dano.valor}
            aoMudar={(valor) => aoMudar({ ...dano, valor })}
            aoSair={() => aoSair("valor")}
            modo="decimal"
            sufixo="€"
          />
        </div>
      </div>
    </li>
  );
}

/* --- Desfazer a saída ------------------------------------------------------------- */

/** "Desfazer a saída": a pergunta antes de a entrega das chaves, a vistoria e os
 *  danos deixarem de contar. A saída fica na base, marcada como desfeita; o
 *  auto, que é um ficheiro só por contrato, apaga-se, para não ficar preso à
 *  saída que se registar a seguir. A base recusa depois de a caução estar
 *  liquidada com esta saída, e a razão aparece aqui. A pergunta fixa-se ao
 *  abrir: desfeita a saída, o auto sai, e a folha tem de sair com o que
 *  perguntou. */
function FolhaDeDesfazerASaida({ aberta, aoFechar, contratoId, comAuto, aoDesfazer }: {
  aberta: boolean;
  aoFechar: () => void;
  contratoId: string;
  comAuto: boolean;
  aoDesfazer: (frase: string) => void;
}) {
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [comOAuto, setComOAuto] = useState(false);
  const [razao, setRazao] = useState<string | null>(null);

  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setComOAuto(comAuto);
      setRazao(null);
    }
  }

  async function desfazer() {
    const feito = await desfazerSaida(contratoId);
    if (!feito.ok) {
      setRazao(feito.razao);
      return;
    }
    void apagarAutoDaVistoria(contratoId);
    aoDesfazer("Saída desfeita: as chaves, a vistoria e os danos deixaram de contar. Pode registá-la outra vez.");
  }

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Desfazer a saída?"
      rodape={
        <>
          <button type="button" className="o-btn marcar__voltar" onClick={aoFechar}>Cancelar</button>
          <BotaoDeGuardar className="o-btn o-btn--danger" aoCarregar={desfazer}>Desfazer a saída</BotaoDeGuardar>
        </>
      }
    >
      <div className="o-stack">
        <p className="o-body">
          A entrega das chaves, a vistoria e os danos deixam de contar
          {comOAuto ? ", e o auto da vistoria apaga-se do servidor" : ""}. A saída pode registar-se outra vez.
        </p>
        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
    </Folha>
  );
}
