import { useEffect, useId, useRef, useState } from "react";
import { Folha } from "./Folha";
import { BarraDePassos } from "./BarraDePassos";
import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { CampoDoFormulario, ErroDoCampo } from "./CampoDoFormulario";
import { Linhas } from "./Fichas";
import type { Linha } from "./Fichas";
import { Nota } from "./Nota";
import { Pilulas } from "./PecasDosCampos";
import { euros, nomeDoMes } from "../lib/formato";
import { valorNoBanco } from "../dados/seed";
import type { FormaDaCessacao, MeioDaComunicacao, Pagamento } from "../dados/seed";
import type { LinhaDeContrato } from "../gestao/dados";
import { chaveDoEstadoDoContrato, nomesDosTitulares } from "../gestao/contratos";
import { dia, diaCurto } from "../gestao/quartos";
import { rendasPagasDepoisDe } from "../pagamentos/regra";
import {
  MEIOS_DA_COMUNICACAO, avisosDaCessacao, baseDoDiaProposto, conhecemosAsRegras, diaDeEfeitoProposto,
  eDia, efeitoDaCaducidade, lerCessacao, somarDias,
} from "../contratos/cessacao";
import type { CampoDaCessacao, CessacaoEscrita, CessacaoLida, TextosDoContrato } from "../contratos/cessacao";
import { terminarContrato } from "../contratos/terminar";
import { useInteressadosDaGestao } from "../gestao/interessadosDaGestao";
import { fichaDoInteressado, interessadosQueServem } from "../gestao/interessados";
import { interessadosDaUnidade } from "../gestao/painel";
import { useGestao } from "../gestao/dados";

/** Os passos, pela ordem do caderno do terminar e renovar (secção 2): como
 *  acaba, quando, e rever. */
type IdDoPasso = "como" | "quando" | "rever";
const IDS: IdDoPasso[] = ["como", "quando", "rever"];

const PASSOS: Record<IdDoPasso, { nome: string; dica: string }> = {
  como: { nome: "Como acaba", dica: "A forma" },
  quando: { nome: "Quando", dica: "As datas" },
  rever: { nome: "Rever", dica: "Confirmar" },
};

/** As quatro formas, como se escolhem. **Não há oposição à renovação nem
 *  denúncia pelo Senhorio**: os modelos não se renovam sozinhos e caducam no
 *  termo (2.3 e 2.4 do quarto, 2.2 e 2.3 da casa), e o passo di-lo. */
/*  Num contrato com uma empresa arrendatária (`TextosDoContrato.empresa`), quem
    denuncia, acorda e incumpre é a empresa, e não o residente: as palavras
    mudam com ela (caderno da empresa arrendatária, decisão 7). */
const formasDe = (empresa: boolean): { forma: FormaDaCessacao; nome: string; descricao: (fim: string) => string }[] => [
  {
    forma: "denuncia",
    nome: empresa ? "Denúncia pela empresa" : "Denúncia pelo inquilino",
    descricao: () => (empresa
      ? "A empresa avisa por escrito que o contrato acaba antes do fim do prazo."
      : "O inquilino avisa por escrito que sai antes do fim do prazo."),
  },
  {
    forma: "revogacao",
    nome: "Revogação por acordo",
    descricao: () => `Senhorio e ${empresa ? "empresa" : "inquilino"} acordam por escrito o dia em que o contrato acaba.`,
  },
  {
    forma: "resolucao",
    nome: "Resolução pelo Senhorio",
    descricao: () => `Por incumprimento ${empresa ? "da empresa" : "do inquilino"}, como a falta de pagamento das rendas.`,
  },
  {
    forma: "caducidade",
    nome: "Sem renovação",
    descricao: (fim) => `Acaba no fim do prazo, a ${fim}, e não se renova.`,
  },
];

const nomeDaForma = (forma: FormaDaCessacao, empresa: boolean) =>
  formasDe(empresa).find((f) => f.forma === forma)!.nome;

/** O rótulo do dia da comunicação, que muda com a forma: numa revogação não há
 *  comunicação, há um acordo. */
const rotuloDaComunicacao = (forma: Exclude<FormaDaCessacao, "caducidade">, empresa: boolean) =>
  ({
    denuncia: "A denúncia chegou a",
    revogacao: "Acordo assinado a",
    resolucao: empresa ? "Comunicada à empresa a" : "Comunicada ao inquilino a",
  })[forma];

const dicaDaComunicacao = (forma: Exclude<FormaDaCessacao, "caducidade">, empresa: boolean) =>
  ({
    denuncia: "O dia em que a gestão a recebeu: é daí que se conta o pré-aviso.",
    revogacao: "O dia em que as partes assinaram o acordo de revogação.",
    resolucao: `O dia em que ${empresa ? "a empresa" : "o inquilino"} recebeu a comunicação.`,
  })[forma];

const MEIOS = (Object.keys(MEIOS_DA_COMUNICACAO) as MeioDaComunicacao[])
  .map((id) => ({ id, nome: MEIOS_DA_COMUNICACAO[id] }));

const VAZIA = (forma: FormaDaCessacao | null, hoje: string): CessacaoEscrita => ({
  forma,
  comunicadaEm: hoje,
  meio: null,
  efeitoEm: "",
  nota: "",
});

/** "Terminar contrato": o pop-up que regista como e quando um contrato acaba,
 *  na ficha do contrato (caderno `docs/cadernos/2026-10-12-terminar-e-renovar.md`,
 *  secção 2).
 *
 *  Uma `Folha` em passos, com as peças do "Novo contrato" — a barra dos passos,
 *  o painel branco de cada passo, o Voltar em madeira. **A app propõe o que os
 *  textos dizem, com a cláusula de cada coisa, e o gestor decide**: o dia de
 *  efeito propõe-se pelas regras do modelo (`diaDeEfeitoProposto`) e acompanha
 *  o dia da comunicação até o gestor o escrever ele mesmo; o que falta quando o
 *  pré-aviso ou o terço não se cumprem diz-se por baixo, com a advertência das
 *  notas jurídicas no quarto (`avisosDaCessacao`). Com um modelo próprio da
 *  organização a app não conhece as cláusulas: não propõe nem cita, e di-lo.
 *
 *  As regras dos campos são as de `lerCessacao`, com as palavras da base, que
 *  as confere outra vez ao gravar. Um dia de efeito antes do início é o de um
 *  contrato que não chega a começar, e o passo di-lo.
 *
 *  `forma` abre a folha com uma forma já escolhida: "Não renovar", do aviso do
 *  termo, abre-a na caducidade. */
export function FolhaDeTerminar({ aberta, aoFechar, linha, textos, hoje, forma, aoTerminar }: {
  aberta: boolean;
  aoFechar: () => void;
  linha: LinhaDeContrato;
  textos: TextosDoContrato;
  hoje: string;
  forma?: FormaDaCessacao;
  /** Gravado: a frase do que se fez, que a ficha mostra, e, quando a unidade
   *  serve interessados, para onde os ver (caderno dos interessados, decisão 24). */
  aoTerminar: (frase: string, interessados?: { para: string; rotulo: string }) => void;
}) {
  const id = useId();
  const painel = useRef<HTMLDivElement>(null);
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [passo, setPasso] = useState(0);
  const [sentido, setSentido] = useState<"frente" | "tras">("frente");
  const [escrita, setEscrita] = useState<CessacaoEscrita>(() => VAZIA(forma ?? null, hoje));
  const [efeitoMexido, setEfeitoMexido] = useState(false);
  const [deixados, setDeixados] = useState<ReadonlySet<CampoDaCessacao>>(new Set());
  const [tentou, setTentou] = useState(false);
  const [razao, setRazao] = useState<string | null>(null);
  /* A frase do que se fez espera pela vista com a cessação, para os
     interessados que a unidade serve se contarem com o dia em que fica livre. */
  const [gravada, setGravada] = useState<string | null>(null);
  const gestao = useGestao();
  const dosInteressados = useInteressadosDaGestao();

  /* Cada abertura começa do princípio. Arruma-se ao abrir, e não ao fechar,
     para a folha sair com o que mostrava. */
  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setPasso(0);
      setSentido("frente");
      setEscrita(VAZIA(forma ?? null, hoje));
      setEfeitoMexido(false);
      setDeixados(new Set());
      setTentou(false);
      setRazao(null);
    }
  }

  const { contrato } = linha;
  const atual = IDS[passo];

  /* O dia de efeito acompanha a proposta até o gestor o escrever; na
     caducidade é sempre o fim do prazo. */
  const proposto = escrita.forma
    ? diaDeEfeitoProposto(contrato, textos, escrita.forma, eDia(escrita.comunicadaEm) ? escrita.comunicadaEm : undefined)
    : null;
  const efeitoVisto = escrita.forma === "caducidade"
    ? efeitoDaCaducidade(contrato)
    : efeitoMexido ? escrita.efeitoEm : proposto ?? escrita.efeitoEm;
  const leitura = lerCessacao(contrato, { ...escrita, efeitoEm: efeitoVisto }, hoje, dia);
  const { lida, erros } = leitura;

  const avisos = escrita.forma
    ? avisosDaCessacao(
      contrato,
      textos,
      {
        forma: escrita.forma,
        comunicadaEm: eDia(escrita.comunicadaEm) ? escrita.comunicadaEm : undefined,
        meio: escrita.meio ?? undefined,
        efeitoEm: eDia(efeitoVisto) ? efeitoVisto : undefined,
      },
      { dia, euros },
    )
    : [];

  const valido: Record<IdDoPasso, boolean> = {
    como: Boolean(escrita.forma),
    quando: Boolean(escrita.forma) && !erros.comunicadaEm && !erros.efeitoEm && !erros.nota,
    rever: Boolean(lida),
  };

  /* --- Andar entre os passos ------------------------------------------------- */

  function avancar() {
    if (!valido[atual]) {
      setTentou(true);
      requestAnimationFrame(() => {
        painel.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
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
    if (i < passo) {
      setTentou(false);
      setRazao(null);
      setSentido("tras");
      setPasso(i);
    } else if (i === passo + 1) {
      avancar();
    }
  }

  /* --- As escolhas ----------------------------------------------------------- */

  /* Outra forma é outra regra: o dia de efeito volta a ser o proposto, e a
     comunicação fica, que é o mesmo papel. */
  function escolherForma(f: FormaDaCessacao) {
    setEscrita({ ...escrita, forma: f, efeitoEm: "", meio: f === "revogacao" ? null : escrita.meio });
    setEfeitoMexido(false);
    setDeixados(new Set());
    setRazao(null);
  }

  function mudar<K extends keyof CessacaoEscrita>(campo: K, valor: CessacaoEscrita[K]) {
    setEscrita({ ...escrita, [campo]: valor });
    setRazao(null);
  }

  /* O botão sai depois do clique: o foco passa para o campo, que é onde o
     dia proposto aparece, em vez de cair no fundo da página. */
  function usarOProposto() {
    setEfeitoMexido(false);
    mudar("efeitoEm", "");
    requestAnimationFrame(() => document.getElementById(`${id}-efeito`)?.focus());
  }

  function escreverEfeito(valor: string) {
    setEfeitoMexido(true);
    mudar("efeitoEm", valor);
  }

  async function confirmar() {
    if (!lida) return;
    const feito = await terminarContrato(contrato.id, lida);
    if (!feito.ok) {
      setRazao(feito.razao);
      return;
    }
    aoFechar();
    setGravada(fraseDoQueSeFez(lida, contrato.inicio, hoje, feito.canceladas));
  }

  /* Depois de gravar, quantos interessados esta unidade serve, agora que ela
     fica livre mais cedo (ou no fim do prazo): a loja dos contratos já se releu
     quando `terminarContrato` respondeu, e este desenho já tem a vista nova.
     Sem a loja dos interessados, a frase vai sem eles. */
  useEffect(() => {
    if (gravada === null) return;
    setGravada(null);
    const unidadeId = linha.unidade.id;
    const servem = gestao && dosInteressados
      ? interessadosQueServem(unidadeId, dosInteressados.linhas, gestao).filter((x) => !x.quase)
      : [];
    if (servem.length === 0) {
      aoTerminar(gravada);
      return;
    }
    const oQue = linha.unidade.tipo === "casa" ? "Esta casa" : "Este quarto";
    const quantos = servem.length === 1 ? "um interessado" : `${servem.length} interessados`;
    aoTerminar(
      `${gravada} ${oQue} serve ${quantos} à procura.`,
      servem.length === 1
        ? { para: fichaDoInteressado(servem[0].linha.interessado.id), rotulo: `Ver ${servem[0].linha.interessado.nome}` }
        : { para: interessadosDaUnidade(unidadeId), rotulo: `Ver os ${servem.length} interessados` },
    );
  }, [gravada, gestao, dosInteressados, linha, aoTerminar]);

  const erroDe = (campo: CampoDaCessacao) => (tentou || deixados.has(campo) ? erros[campo] : undefined);
  const deixar = (campo: CampoDaCessacao) => {
    if (!deixados.has(campo)) setDeixados(new Set(deixados).add(campo));
  };

  const valores: Record<IdDoPasso, string | null> = {
    como: escrita.forma ? nomeDaForma(escrita.forma, textos.empresa) : null,
    quando: passo > 1 && lida ? (lida.efeitoEm < contrato.inicio ? "Não começa" : diaCurto(lida.efeitoEm, hoje)) : null,
    rever: null,
  };

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Terminar contrato"
      subtitulo={`${linha.unidade.nome} · ${linha.casa.nome} · ${nomesDosTitulares(linha.titulares)}`}
      cabecalho={
        <BarraDePassos
          rotulo="Passos de terminar o contrato"
          passos={IDS.map((p) => ({ ...PASSOS[p], valor: valores[p] }))}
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
              Terminar contrato
            </BotaoDeGuardar>
          ) : (
            <button type="button" className="o-btn o-btn--primary" onClick={avancar}>Continuar</button>
          )}
        </>
      }
    >
      <div className="marcar novo-contrato" data-sentido={sentido}>
        <div key={atual} ref={painel} className="marcar__ecra novo-contrato__ecra">
          {atual === "como" && (
            <div className="terminar">
              <fieldset className="folha-da-casa__opcoes">
                <legend className="o-field__label">Como acaba o contrato</legend>
                {formasDe(textos.empresa).map((f, i) => (
                  <label key={f.forma} className="o-choice o-choice--radio folha-da-casa__opcao">
                    <input
                      type="radio"
                      name={`${id}-forma`}
                      checked={escrita.forma === f.forma}
                      aria-invalid={i === 0 && tentou && !escrita.forma ? true : undefined}
                      aria-describedby={tentou && erros.forma ? `${id}-forma-erro` : undefined}
                      onChange={() => escolherForma(f.forma)}
                    />
                    <span className="o-choice__box" />
                    <span className="o-choice__text">
                      <span>{f.nome}</span>
                      <span className="o-choice__desc">{f.descricao(dia(contrato.fim))}</span>
                    </span>
                  </label>
                ))}
                {tentou && erros.forma && <ErroDoCampo id={`${id}-forma-erro`}>{erros.forma}</ErroDoCampo>}
              </fieldset>
              {contrato.liquidacao && (
                <Nota tom="aviso">
                  A caução já está liquidada, com as contas do fim de agora: só se regista que não se renova. Para o
                  terminar antes do prazo, desfaça primeiro a liquidação na ficha do contrato.
                </Nota>
              )}
              {conhecemosAsRegras(textos) && (
                <Nota>
                  O Senhorio não denuncia o contrato nem se opõe à renovação: os contratos não se renovam sozinhos e
                  acabam no fim do prazo ({textos.tipo === "quarto" ? "2.3 e 2.4" : "2.2 e 2.3"}).
                </Nota>
              )}
            </div>
          )}

          {atual === "quando" && escrita.forma && (
            <div className="terminar">
              {escrita.forma === "caducidade" ? (
                <Linhas linhas={[{ rotulo: "Acaba a", valor: dia(contrato.fim) }]} />
              ) : (
                <>
                  <CampoDoFormulario
                    id={`${id}-comunicada`}
                    rotulo={rotuloDaComunicacao(escrita.forma, textos.empresa)}
                    dica={dicaDaComunicacao(escrita.forma, textos.empresa)}
                    erro={erroDe("comunicadaEm")}
                  >
                    {(ligacao) => (
                      <input
                        {...ligacao}
                        className="o-input"
                        type="date"
                        max={hoje}
                        value={escrita.comunicadaEm}
                        onChange={(e) => mudar("comunicadaEm", e.target.value)}
                        onBlur={() => deixar("comunicadaEm")}
                      />
                    )}
                  </CampoDoFormulario>

                  {escrita.forma !== "revogacao" && (
                    <Pilulas
                      rotulo={escrita.forma === "denuncia" ? "Como chegou" : "Como se comunicou"}
                      opcoes={MEIOS}
                      escolhidas={escrita.meio ? [escrita.meio] : []}
                      aoAlternar={(m) => mudar("meio", m)}
                    />
                  )}

                  <div className="terminar__efeito">
                    <CampoDoFormulario
                      id={`${id}-efeito`}
                      rotulo="Acaba a"
                      dica={<DicaDoEfeito
                        textos={textos}
                        forma={escrita.forma}
                        proposto={proposto}
                        visto={efeitoVisto}
                        inicio={contrato.inicio}
                        hoje={hoje}
                      />}
                      erro={erroDe("efeitoEm")}
                    >
                      {(ligacao) => (
                        <input
                          {...ligacao}
                          className="o-input"
                          type="date"
                          max={contrato.fim}
                          value={efeitoVisto}
                          onChange={(e) => escreverEfeito(e.target.value)}
                          onBlur={() => deixar("efeitoEm")}
                        />
                      )}
                    </CampoDoFormulario>
                    {proposto && efeitoVisto !== proposto && (
                      <button
                        type="button"
                        className="o-btn o-btn--secondary o-btn--sm terminar__proposto"
                        onClick={usarOProposto}
                      >
                        Usar o dia proposto, {dia(proposto)}
                      </button>
                    )}
                  </div>
                </>
              )}

              {avisos.map((a) => <Nota key={a.texto} tom={a.tom}>{a.texto}</Nota>)}

              <CampoDoFormulario
                id={`${id}-nota`}
                rotulo="Nota"
                opcional
                dica="Fica registada com a cessação."
                erro={erroDe("nota")}
              >
                {(ligacao) => (
                  <textarea
                    {...ligacao}
                    className="o-textarea"
                    rows={3}
                    value={escrita.nota}
                    onChange={(e) => mudar("nota", e.target.value)}
                    onBlur={() => deixar("nota")}
                  />
                )}
              </CampoDoFormulario>
            </div>
          )}

          {atual === "rever" && lida && (
            <Rever
              linha={linha}
              empresa={textos.empresa}
              lida={lida}
              hoje={hoje}
              avisos={avisos.filter((a) => a.tom === "aviso").map((a) => a.texto)}
              razao={razao}
            />
          )}
        </div>
      </div>
    </Folha>
  );
}

/** A dica do dia de efeito: o dia que as regras do contrato dão, e de onde,
 *  quando a app o pode propor; senão, porque não. E, num contrato que ainda não
 *  começou, que um dia antes do início é o de um contrato que não chega a
 *  começar; num que já começou, esse dia é um erro, e o campo di-lo. */
function DicaDoEfeito({ textos, forma, proposto, visto, inicio, hoje }: {
  textos: TextosDoContrato;
  forma: FormaDaCessacao;
  proposto: string | null;
  visto: string;
  inicio: string;
  hoje: string;
}) {
  const base = baseDoDiaProposto(textos, forma);
  const antes = eDia(visto) && visto < inicio && inicio > hoje
    ? ` Antes do início, a ${dia(inicio)}: o contrato não chega a começar.`
    : "";
  if (proposto && base) return <>Pelas regras do contrato, a {dia(proposto)} ({base}).{antes}</>;
  if (!conhecemosAsRegras(textos)) return <>O dia que o contrato e a comunicação ditarem.{antes}</>;
  if (forma === "revogacao") return <>O dia que o acordo disser.{antes}</>;
  return <>Escreva primeiro o dia da comunicação.{antes}</>;
}

/** O último passo: o que fica registado, o que se avisou, e o que acontece a
 *  seguir.
 *
 *  **As mensalidades que já entraram de meses que a cessação deixa de fora** — num
 *  contrato que não chega a começar, todas; noutro, as dos meses depois do do
 *  último dia — dizem-se numa nota de aviso antes de confirmar: deixam de contar
 *  nas Receitas, e são dinheiro a devolver ao inquilino, à parte da caução, que
 *  a liquidação não devolve (`rendasPagasDepoisDe`). Só as que entraram de facto,
 *  por registo ou marcadas recebidas; as que a regra do dia 8 só presume pagas
 *  não são dinheiro nenhum. A folha avisa e não recusa: um acordo pode pôr o fim
 *  no passado.
 *
 *  **Uma caução já liquidada** fez as contas com o fim de antes: com o fim mais
 *  cedo, as rendas que pôs na caução de meses que ficam de fora já não teriam
 *  mensalidade. Por isso só se regista "não renovar", que não muda o último dia
 *  (`lerCessacao` e `terminar_contrato` recusam as outras formas, com as mesmas
 *  palavras).
 *
 *  **O que a lista dos Contratos vai mostrar** diz-se pela mesma regra da lista
 *  (`chaveDoEstadoDoContrato`, com a cessação que se vai gravar), e só quando é
 *  verdade: um contrato por começar só fica "A terminar" quando começa, e um com
 *  dívidas fica "Em atraso" enquanto as tiver. */
function Rever({ linha, empresa, lida, hoje, avisos, razao }: {
  linha: LinhaDeContrato;
  /** Se o contrato é com uma empresa arrendatária: o dinheiro devolve-se a ela. */
  empresa: boolean;
  lida: CessacaoLida;
  hoje: string;
  avisos: string[];
  razao: string | null;
}) {
  const { contrato } = linha;
  const naoComeca = lida.efeitoEm < contrato.inicio;
  const linhas: Linha[] = [
    { rotulo: "Como acaba", valor: nomeDaForma(lida.forma, empresa) },
    ...(lida.comunicadaEm && lida.forma !== "caducidade"
      ? [{
        rotulo: rotuloDaComunicacao(lida.forma, empresa),
        valor: `${dia(lida.comunicadaEm)}${lida.meio ? ` · ${MEIOS_DA_COMUNICACAO[lida.meio]}` : ""}`,
      }]
      : []),
    { rotulo: "Acaba a", valor: naoComeca ? "Não chega a começar" : dia(lida.efeitoEm) },
    ...(lida.efeitoEm !== contrato.fim ? [{ rotulo: "Prazo", valor: dia(contrato.fim) }] : []),
  ];
  const seguinte = (iso: string) => somarDias(iso, 1);
  /* Num que não chega a começar, os meses que ficam de fora são todos, desde o
     do início: conta-se a partir da véspera do primeiro dia desse mês. Uma que a
     caução também cobriu fica a valer o resto, que pode ser zero, e zero não é
     dinheiro a devolver. */
  const pagasDepois = rendasPagasDepoisDe(
    linha.pagamentos,
    naoComeca ? somarDias(`${contrato.inicio.slice(0, 7)}-01`, -1) : lida.efeitoEm,
  ).filter((p) => Math.round(valorNoBanco(p) * 100) > 0);
  const naLista = chaveDoEstadoDoContrato({
    ...linha,
    contrato: { ...linha.contrato, cessacao: { ...lida, id: "", registadaEm: "" } },
  });
  const comALista = naLista === "aTerminar"
    ? ' Até lá, está nos Contratos como "A terminar".'
    : naLista === "atraso"
      ? ' Enquanto houver dívidas por pagar, está nos Contratos como "Em atraso".'
      : linha.situacao === "porComecar"
        ? ` A partir de ${dia(contrato.inicio)}, está nos Contratos como "A terminar".`
        : "";

  return (
    <div className="o-stack novo-contrato__rever">
      <Linhas linhas={linhas} />
      {lida.nota && <Nota>{lida.nota}</Nota>}
      {avisos.map((a) => <Nota key={a} tom="aviso">{a}</Nota>)}
      {pagasDepois.length > 0 && (
        <Nota tom="aviso">
          {avisoDasRendasPagas(
            pagasDepois,
            naoComeca ? null : lida.efeitoEm,
            empresa ? "à empresa" : linha.titulares.length > 1 ? "aos inquilinos" : "ao inquilino",
          )}
        </Nota>
      )}
      <section className="o-stack">
        <h3 className="o-overline">A seguir</h3>
        <ol className="novo-contrato__seguir">
          <li>
            {naoComeca
              ? "O contrato fica terminado sem ter começado, e a unidade fica livre para outro."
              : lida.efeitoEm < hoje
                ? `O contrato fica terminado a ${dia(lida.efeitoEm)}, e a unidade livre desde ${dia(seguinte(lida.efeitoEm))}.`
                : `O contrato passa a acabar a ${dia(lida.efeitoEm)}, e a unidade fica livre a partir de `
                  + `${dia(seguinte(lida.efeitoEm))}; quem entra pode entrar no próprio dia ${dia(lida.efeitoEm)}, `
                  + `à tarde.${comALista}`}
          </li>
          <li>
            As reservas que {linha.titulares.length > 1
              ? (empresa ? "os residentes tinham" : "os titulares tinham")
              : (empresa ? "o residente tinha" : "o titular tinha")} marcado nesta
            casa para depois desse dia cancelam-se, com o motivo à vista.
          </li>
          <li>
            {lida.efeitoEm < hoje
              ? "O dia já passou: depois de registada, a cessação não se desfaz."
              : contrato.saida
                ? `Até ${dia(lida.efeitoEm)}, a cessação desfaz-se na ficha do contrato, depois de `
                  + `${contrato.liquidacao
                    ? "desfeitas a liquidação da caução e a saída, que já estão registadas."
                    : "desfeita a saída, que já está registada."}`
                : `Até ${dia(lida.efeitoEm)},${naoComeca ? "" : " e enquanto a saída não estiver registada,"} a `
                  + "cessação desfaz-se na ficha do contrato"
                  + `${lida.forma === "denuncia" ? `, se ${empresa ? "a empresa" : "o inquilino"} mudar de ideias` : ""}.`}
          </li>
        </ol>
      </section>
      <Nota>
        A app não avisa {empresa ? "a empresa" : "o inquilino"}: a confirmação da receção faz-se por escrito, fora dela.
      </Nota>
      {razao && <Nota tom="alerta">{razao}</Nota>}
    </div>
  );
}

/** "A mensalidade de outubro de 2026 (490,00 €, a 3 Out 2026) já entrou. Com o
 *  contrato a acabar a 30 Set 2026, deixa de contar nas Receitas e é dinheiro a
 *  devolver ao inquilino, à parte da caução." Mensalidade, e não renda, que é a
 *  palavra das Receitas e o valor inteiro, com a provisão e a taxa. `efeito` é
 *  `null` num contrato que não chega a começar.
 *
 *  O valor é o que entrou no banco (`valorNoBanco`): num contrato com uma
 *  empresa que retém na fonte, o retido foi para as Finanças, e não é dinheiro
 *  que se devolva. `aQuem`: "ao inquilino", "aos inquilinos" ou "à empresa". */
function avisoDasRendasPagas(pagas: readonly Pagamento[], efeito: string | null, aQuem: string): string {
  const cada = pagas.map((p) => `de ${nomeDoMes(p.mes).toLowerCase()} de ${p.mes.slice(0, 4)} `
    + `(${euros(valorNoBanco(p))}, a ${dia(p.data ?? "")})`);
  const umaSo = cada.length === 1;
  const lista = umaSo ? cada[0] : `${cada.slice(0, -1).join(", ")} e ${cada[cada.length - 1]}`;
  const total = pagas.reduce((s, p) => s + Math.round(valorNoBanco(p) * 100), 0) / 100;
  const quando = efeito ? `Com o contrato a acabar a ${dia(efeito)}` : "Com o contrato a terminar sem ter começado";
  return umaSo
    ? `A mensalidade ${lista} já entrou. ${quando}, deixa de contar nas Receitas e é dinheiro a devolver ${aQuem}, à `
      + "parte da caução."
    : `As mensalidades ${lista} já entraram. ${quando}, deixam de contar nas Receitas e são dinheiro a devolver `
      + `${aQuem}, à parte da caução: ${euros(total)} ao todo.`;
}

/** A frase que a ficha mostra depois de gravar. */
function fraseDoQueSeFez(lida: CessacaoLida, inicio: string, hoje: string, canceladas: number): string {
  const acaba = lida.efeitoEm < inicio
    ? "o contrato não chega a começar"
    : `o contrato ${lida.efeitoEm < hoje ? "acabou" : "acaba"} a ${dia(lida.efeitoEm)}`;
  const reservas = canceladas === 0
    ? ""
    : canceladas === 1
      ? " Uma reserva dos titulares cancelou-se."
      : ` ${canceladas} reservas dos titulares cancelaram-se.`;
  return `Registado: ${acaba}.${reservas}`;
}
