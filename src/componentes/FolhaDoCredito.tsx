import { useEffect, useId, useRef, useState } from "react";
import { Folha } from "./Folha";
import { Nota } from "./Nota";
import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { CampoDoFormulario } from "./CampoDoFormulario";
import { ComSufixo } from "./PecasDosCampos";
import { Icone } from "../lib/Icone";
import { euros } from "../lib/formato";
import {
  MAXIMO_DO_NOME, escritaDoCredito, fraseSemPlano, numerosDaEscrita, oQueFaltaAoPlano, planoDoCredito,
  problemaDoFim, problemasDoCredito, taxaEscrita,
} from "../creditos/modelo";
import type { CampoDoCredito, Credito, CreditoEscrito } from "../creditos/modelo";
import { apagarCredito, criarCredito, mudarCredito, novoIdDoCredito, terminarCredito } from "../creditos/loja";
import { useDespesas } from "../despesas/loja";
import "../app/contratacao.css";
import "../app/folhas-da-casa.css";
import "../app/editar-casa.css";

/** A folha de um crédito, na ficha da casa (caderno `2026-10-30-creditos.md`,
 *  decisão 2): acrescentá-lo, mudá-lo, dá-lo por terminado e apagá-lo.
 *
 *  **O nome e a primeira prestação** (o dia, como se vê no extracto, e não a data
 *  da escritura) e, opcionais, **o montante, o prazo em meses, a TAN e a
 *  prestação**. A folha diz o plano enquanto se escreve (`planoDoCredito`): com o
 *  montante, o prazo e a TAN, a prestação calcula-se, e o campo dela sai; com a
 *  prestação, o prazo e a TAN, calcula-se o montante; com o montante, a prestação
 *  e o prazo, a TAN, por aproximação. Sem plano, a prestação escreve-se e conta
 *  inteira, e a folha diz o que falta para a partir.
 *
 *  **"Dar por terminado"** pede o dia em que se acabou de pagar (o Bruno: "quando
 *  os terminar de pagar, eu dou-os como finalizados na app"); num terminado, o
 *  dia fica num campo da folha, e apagá-lo põe o crédito outra vez em curso.
 *  **Apagar pergunta antes.** Os erros junto aos campos são os da loja, palavra
 *  por palavra, e aparecem ao tentar guardar ou ao sair de um campo escrito; a
 *  recusa da base fica dentro da folha, e rola até à vista. Não se fecha
 *  sozinha: diz o que fez, e quem a abriu fecha-a e mostra a frase.
 *
 *  **O foco segue a troca**, como na folha dos avisos: pedir "Apagar" passa-o
 *  ao "Voltar" da confirmação, "Dar por terminado" ao campo do dia, e voltar
 *  devolve-o ao botão que abriu a confirmação. **Um crédito novo fixa o id ao
 *  abrir a folha** (`novoIdDoCredito`): "Acrescentar" outra vez depois de uma
 *  resposta perdida não o duplica. */
export function FolhaDoCredito({ aberta, aoFechar, casaId, casa, credito, hoje, aoFeito }: {
  aberta: boolean;
  aoFechar: () => void;
  casaId: string;
  /** O nome da casa, para o subtítulo. */
  casa: string;
  /** O crédito a mudar, ou `null` para um novo. */
  credito: Credito | null;
  hoje: string;
  aoFeito: (frase: string) => void;
}) {
  const id = useId();
  const painel = useRef<HTMLDivElement>(null);
  const aRazao = useRef<HTMLDivElement>(null);
  const oApagar = useRef<HTMLButtonElement>(null);
  const oTerminar = useRef<HTMLButtonElement>(null);
  const oVoltar = useRef<HTMLButtonElement>(null);
  const oFim = useRef<HTMLInputElement>(null);
  /* O botão que abriu a confirmação, para lhe devolver o foco ao voltar; `null`
     quando a troca não foi pedida por um botão (a folha a abrir). */
  const trocaPedida = useRef<"apagar" | "terminar" | null>(null);
  /* Para dizer, ao apagar, se a regular de onde o crédito veio volta a contar:
     só enquanto ela existir. */
  const regulares = useDespesas().regulares;
  /* Cada abertura tem o seu número: o resultado de uma gravação que acaba depois
     de a folha se fechar não cai na seguinte. */
  const abertura = useRef(0);
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [escrito, setEscrito] = useState<CreditoEscrito>(() => escritaDoCredito(credito));
  const [tentou, setTentou] = useState(false);
  const [deixados, setDeixados] = useState<ReadonlySet<CampoDoCredito>>(new Set());
  const [razao, setRazao] = useState<string | null>(null);
  const [acao, setAcao] = useState<"terminar" | "apagar" | null>(null);
  const [fim, setFim] = useState(hoje);
  const [idNovo, setIdNovo] = useState(() => novoIdDoCredito());

  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setEscrito(escritaDoCredito(credito));
      setTentou(false);
      setDeixados(new Set());
      setRazao(null);
      setAcao(null);
      setFim(hoje);
      setIdNovo(novoIdDoCredito());
    }
  }

  useEffect(() => {
    abertura.current += 1;
    trocaPedida.current = null;
  }, [aberta]);

  useEffect(() => {
    if (!razao) return;
    const suave = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    aRazao.current?.scrollIntoView({ block: "nearest", behavior: suave ? "smooth" : "auto" });
  }, [razao]);

  /* O rodapé (e, ao terminar, o corpo) troca ao pedir a confirmação: o foco vai
     para o "Voltar" dela, ou para o campo do dia, e volta ao botão que a abriu
     quando se desiste. Só depois de uma troca pedida. */
  useEffect(() => {
    const pedida = trocaPedida.current;
    if (!pedida) return;
    if (acao === "apagar") oVoltar.current?.focus();
    else if (acao === "terminar") oFim.current?.focus();
    else {
      trocaPedida.current = null;
      (pedida === "apagar" ? oApagar : oTerminar).current?.focus();
    }
  }, [acao]);

  function pedir(qual: "terminar" | "apagar") {
    trocaPedida.current = qual;
    setAcao(qual);
    setRazao(null);
  }

  function voltar() {
    setAcao(null);
    setRazao(null);
  }

  const problemas = problemasDoCredito(escrito, hoje);
  const erroDe = (campo: CampoDoCredito) => (tentou || deixados.has(campo) ? problemas[campo] ?? null : null);
  const sair = (campo: CampoDoCredito) => setDeixados((d) => (d.has(campo) ? d : new Set(d).add(campo)));
  const mudar = (parte: Partial<CreditoEscrito>) => {
    setEscrito((e) => ({ ...e, ...parte }));
    setRazao(null);
  };

  /* O plano do que está escrito, para o dizer enquanto se escreve. */
  const numeros = numerosDaEscrita(escrito, hoje);
  const plano = planoDoCredito(numeros);
  const calculaAPrestacao = plano?.calculado === "prestacao";
  const semPlano = !plano && numeros.prestacao !== undefined ? fraseSemPlano(numeros) : null;
  const problemaDoFimAgora = acao === "terminar" ? problemaDoFim(fim, credito?.primeiraPrestacao ?? "", hoje) : null;

  async function guardar() {
    if (Object.keys(problemas).length > 0) {
      setTentou(true);
      requestAnimationFrame(() => painel.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    const esta = abertura.current;
    const feito = credito ? await mudarCredito(credito.id, escrito, hoje) : await criarCredito(casaId, escrito, hoje, idNovo);
    if (esta !== abertura.current) return;
    if (!feito.ok) {
      setRazao(feito.razao);
      return;
    }
    aoFeito(feito.frase);
  }

  async function confirmar() {
    if (!credito) return;
    const esta = abertura.current;
    if (acao === "apagar") {
      const feito = await apagarCredito(credito.id);
      if (esta !== abertura.current) return;
      if (!feito.ok) {
        setRazao(feito.razao);
        return;
      }
      aoFeito(feito.frase);
      return;
    }
    if (problemaDoFimAgora) return;
    const feito = await terminarCredito(credito.id, fim, hoje);
    if (esta !== abertura.current) return;
    if (!feito.ok) {
      setRazao(feito.razao);
      return;
    }
    aoFeito(feito.frase);
  }

  const euro = (campo: "montante" | "prestacao", rotulo: string, dica?: string) => (
    <CampoDoFormulario id={`${id}-${campo}`} rotulo={rotulo} opcional={campo === "montante"} dica={dica} erro={erroDe(campo)}>
      {(ligacao) => (
        <ComSufixo sufixo="€">
          <input
            {...ligacao}
            className="o-input"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={escrito[campo]}
            onChange={(e) => mudar({ [campo]: e.target.value })}
            onBlur={() => sair(campo)}
          />
        </ComSufixo>
      )}
    </CampoDoFormulario>
  );

  const rodape = acao && credito ? (
    <>
      <span className="editar-casa__confirmacao">
        {acao === "apagar" ? (
          <Nota tom="alerta" comoSpan>
            As prestações deste crédito deixam de contar nas Despesas e nos Relatórios, também nos meses que já
            passaram.{credito.deRegular && regulares.some((r) => r.id === credito.deRegular) ? " A despesa regular de onde veio volta a contar nas Despesas." : ""} Para
            deixar de contar só daqui para a frente, dê-o por terminado.
          </Nota>
        ) : (
          <Nota comoSpan>As prestações até esse dia ficam; as que viriam depois deixam de contar.</Nota>
        )}
      </span>
      <button ref={oVoltar} type="button" className="o-btn" onClick={voltar}>Voltar</button>
      <BotaoDeGuardar className={`o-btn ${acao === "apagar" ? "o-btn--danger" : "o-btn--primary"}`} aoCarregar={confirmar}>
        {acao === "apagar" ? (
          <>
            <Icone nome="trash" tamanho={20} />
            Apagar crédito
          </>
        ) : "Terminar"}
      </BotaoDeGuardar>
    </>
  ) : (
    <>
      {credito && (
        <button ref={oApagar} type="button" className="o-btn o-btn--danger-quiet ficha__eliminar" onClick={() => pedir("apagar")}>
          <Icone nome="trash" tamanho={20} />
          Apagar
        </button>
      )}
      {credito && !credito.terminadoEm && credito.primeiraPrestacao <= hoje && (
        <button ref={oTerminar} type="button" className="o-btn" onClick={() => pedir("terminar")}>Dar por terminado</button>
      )}
      <button type="button" className="o-btn marcar__voltar" onClick={aoFechar}>Cancelar</button>
      <BotaoDeGuardar className="o-btn o-btn--primary" aoCarregar={guardar}>{credito ? "Guardar" : "Acrescentar"}</BotaoDeGuardar>
    </>
  );

  return (
    <Folha aberta={aberta} aoFechar={aoFechar} titulo={credito ? credito.nome : "Novo crédito"} subtitulo={casa} rodape={rodape}>
      <div ref={painel} className="folha-da-casa">
        {acao === "terminar" && credito ? (
          <CampoDoFormulario
            id={`${id}-fim`}
            rotulo="Terminado em"
            erro={problemaDoFimAgora}
            dica="O dia em que se acabou de pagar. A prestação desse mês conta se o dia dela não passar deste."
          >
            {(ligacao) => (
              <input
                {...ligacao}
                ref={oFim}
                className="o-input"
                type="date"
                min={credito.primeiraPrestacao}
                max={hoje}
                value={fim}
                onChange={(e) => setFim(e.target.value)}
              />
            )}
          </CampoDoFormulario>
        ) : (
          <>
            <CampoDoFormulario id={`${id}-nome`} rotulo="Nome" erro={erroDe("nome")} dica="Como se lê no extracto: o banco ou a financeira.">
              {(ligacao) => (
                <input
                  {...ligacao}
                  className="o-input"
                  type="text"
                  autoComplete="off"
                  placeholder="BPI"
                  maxLength={MAXIMO_DO_NOME}
                  value={escrito.nome}
                  onChange={(e) => mudar({ nome: e.target.value })}
                  onBlur={() => sair("nome")}
                />
              )}
            </CampoDoFormulario>

            <CampoDoFormulario
              id={`${id}-primeira`}
              rotulo="Primeira prestação"
              erro={erroDe("primeiraPrestacao")}
              dica="O dia em que saiu a primeira, como no extracto, e não o da escritura. As outras caem no mesmo dia do mês."
            >
              {(ligacao) => (
                <input
                  {...ligacao}
                  className="o-input"
                  type="date"
                  value={escrito.primeiraPrestacao}
                  onChange={(e) => mudar({ primeiraPrestacao: e.target.value })}
                  onBlur={() => sair("primeiraPrestacao")}
                />
              )}
            </CampoDoFormulario>

            <fieldset className="folha-da-casa__grupo">
              <legend className="o-overline">O plano</legend>
              <Nota>
                Com o prazo e duas de três coisas — o montante, a prestação ou a TAN —, a app parte cada prestação em juros,
                que são custo, e capital, que só desce a dívida. Sem elas, a prestação conta inteira.
              </Nota>
              <div className="condicoes__par">
                {euro("montante", "Montante do empréstimo")}
                <CampoDoFormulario id={`${id}-prazo`} rotulo="Prazo" opcional erro={erroDe("prazoEmMeses")}>
                  {(ligacao) => (
                    <ComSufixo sufixo="meses">
                      <input
                        {...ligacao}
                        className="o-input"
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        value={escrito.prazoEmMeses}
                        onChange={(e) => mudar({ prazoEmMeses: e.target.value })}
                        onBlur={() => sair("prazoEmMeses")}
                      />
                    </ComSufixo>
                  )}
                </CampoDoFormulario>
              </div>
              <div className="condicoes__par">
                <CampoDoFormulario
                  id={`${id}-taxa`}
                  rotulo="Taxa anual (TAN)"
                  opcional
                  erro={erroDe("taxaAnual")}
                  dica="A de hoje, numa taxa variável."
                >
                  {(ligacao) => (
                    <ComSufixo sufixo="%">
                      <input
                        {...ligacao}
                        className="o-input"
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        value={escrito.taxaAnual}
                        onChange={(e) => mudar({ taxaAnual: e.target.value })}
                        onBlur={() => sair("taxaAnual")}
                      />
                    </ComSufixo>
                  )}
                </CampoDoFormulario>
                {!calculaAPrestacao && euro("prestacao", "Prestação", "A de cada mês, como no extracto, sem seguros.")}
              </div>
              {plano && plano.calculado === "prestacao" && (
                <Nota>
                  Prestação de {euros(plano.prestacao)} por mês, pelo método francês: calcula-se, e não se escreve. Se a do
                  banco for outra, confira a taxa; os seguros que o banco junta registam-se à parte, nas Despesas.
                </Nota>
              )}
              {plano && plano.calculado === "montante" && (
                <Nota>O montante, {euros(plano.montante)}, calcula-se da prestação, do prazo e da TAN.</Nota>
              )}
              {plano && plano.calculado === "taxa" && (
                <Nota>
                  A TAN, {taxaEscrita(Math.round(plano.taxaAnual * 1000) / 1000)}, calcula-se do montante, da prestação e do
                  prazo, por aproximação.
                </Nota>
              )}
              {semPlano && (
                <Nota tom="aviso">
                  {semPlano} Com {oQueFaltaAoPlano(numeros)}, parte-se em juros e capital, também nos meses que já passaram.
                </Nota>
              )}
            </fieldset>

            {credito?.terminadoEm && (
              <CampoDoFormulario
                id={`${id}-terminado`}
                rotulo="Terminado em"
                opcional
                erro={erroDe("terminadoEm")}
                dica="Sem o dia, o crédito volta a estar em curso, até ao fim do prazo."
              >
                {(ligacao) => (
                  <input
                    {...ligacao}
                    className="o-input"
                    type="date"
                    max={hoje}
                    value={escrito.terminadoEm}
                    onChange={(e) => mudar({ terminadoEm: e.target.value })}
                    onBlur={() => sair("terminadoEm")}
                  />
                )}
              </CampoDoFormulario>
            )}
          </>
        )}

        <div ref={aRazao} role="status">{razao && <Nota tom="alerta">{razao}</Nota>}</div>
      </div>
    </Folha>
  );
}
