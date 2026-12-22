import { useEffect, useId, useRef, useState } from "react";
import { Folha } from "./Folha";
import { Nota } from "./Nota";
import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { CampoDoFormulario, ErroDoCampo } from "./CampoDoFormulario";
import { CampoDeHora, ComSufixo, Pilulas } from "./PecasDosCampos";
import { Icone } from "../lib/Icone";
import { ANTECEDENCIA_POR_OMISSAO } from "../dados/seed";
import type { Zona } from "../dados/seed";
import { limiteEmPalavras } from "../dados/zonas";
import { BLOCOS_DE_RESERVA, TIPOS_DE_ESPACO, nomeDoBloco } from "../gestao/casas";
import { apagarZona, criarZona, editarZona, reservasFuturas, useCasas } from "../casas/loja";
import { useInstrucoes } from "../instrucoes/loja";
import { instrucoesNoSitio } from "../gestao/instrucoes";
import {
  ABRE_POR_OMISSAO, FECHA_POR_OMISSAO, comMaiuscula, comOEscrito, comOTipo, comOuSem, comOuSemBloco,
  errosDoEspaco, escritoDoEspaco, fraseDeApagar, fraseDoEspacoApagado, fraseDoEspacoGuardado, listaDoTipo,
  mudancaDoEspaco, naLista, opcoesDoPasso, passoPorOmissao, pedidoDoEspaco,
} from "./escritaDoEspaco";
import type { CampoDoEspaco, EscritoDoEspaco } from "./escritaDoEspaco";

/** A folha de um espaço ou equipamento comum: acrescentá-lo a uma casa por
 *  quartos, ou mudá-lo e apagá-lo (caderno `2026-10-07-casa-configuravel.md`,
 *  secção 3). Abre-se da lista dos espaços na ficha da casa (`ListaDeEspacos`).
 *
 *  Três grupos, pela ordem em que se pensa num espaço: **o que é** (o tipo, que
 *  propõe o ícone, a lista do que tem e, num espaço novo, o nome; o nome; espaço
 *  ou equipamento; a descrição, onde fica e a capacidade), **o que tem** (a
 *  lista do tipo, e o que se escreve à mão) e **como se usa** (se se reserva e,
 *  se sim, os blocos, o horário, o passo, o limite por quarto e a antecedência;
 *  e a nota, que entra no regulamento mesmo num espaço que não se reserva).
 *  Uma folha só, e não passos: é um "Editar", e quem vem mudar o horário da
 *  lavandaria não tem de atravessar o nome e a lista para lá chegar.
 *
 *  **As regras são as da loja** (`casas/operacoes.ts`), e as frases também: o
 *  erro junto a cada campo é palavra por palavra o que a loja recusaria
 *  (`errosDoEspaco`), e aparece quando se tenta guardar. A recusa da loja, se
 *  ainda assim vier — outro separador apagou o espaço, ou criou um com o mesmo
 *  nome —, diz-se no fim. O que está nos campos e como passa ao que a loja lê
 *  vive em `escritaDoEspaco.ts`, que é onde se decide o que fica por escrever.
 *
 *  O ícone acompanha o tipo de espaço e não se escolhe à parte: a loja muda-o
 *  com o tipo enquanto for o que o tipo propunha (`editarZona`).
 *
 *  Não fecha sozinha: diz o que fez em `aoFeito`, e quem a abriu fecha-a e
 *  mostra a frase, como as folhas da ficha do rascunho. */
export function FolhaDoEspaco({ aberta, aoFechar, casaId, zona, aoFeito }: {
  aberta: boolean;
  aoFechar: () => void;
  /** A casa por quartos onde o espaço fica, ou vai ficar. */
  casaId: string;
  /** O espaço a mudar, como estava quando se abriu a folha; `null` para
   *  acrescentar um. */
  zona: Zona | null;
  /** O que se fez, numa frase para a ficha: "Espaço acrescentado: Sala.",
   *  "Equipamento apagado: Máquina de lavar roupa. A reserva que tinha por
   *  acabar deixou de aparecer." Quem chama fecha a folha. */
  aoFeito: (frase: string) => void;
}) {
  const id = useId();
  const { casas, zonas } = useCasas();
  const painel = useRef<HTMLDivElement>(null);
  const aRazao = useRef<HTMLDivElement>(null);
  const oApagar = useRef<HTMLButtonElement>(null);
  const oDesistir = useRef<HTMLButtonElement>(null);
  const pediuAConfirmacao = useRef(false);

  const [abertaAntes, setAbertaAntes] = useState(false);
  const [escrito, setEscrito] = useState<EscritoDoEspaco>(() => escritoDoEspaco(zona));
  const [outra, setOutra] = useState("");
  const [tentou, setTentou] = useState(false);
  const [razao, setRazao] = useState<string | null>(null);
  const [aConfirmar, setAConfirmar] = useState(false);
  /* As instruções deste espaço, que a base passa para a casa em geral ao
     apagá-lo: a confirmação di-lo antes, e a frase depois. */
  const instrucoes = useInstrucoes();
  const instrucoesDoEspaco = zona ? instrucoesNoSitio(instrucoes, zona.casaId, zona.id) : 0;

  /* Cada abertura começa do que o espaço é agora. Arruma-se ao abrir, e não ao
     fechar, para a folha sair com o que mostrava. */
  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setEscrito(escritoDoEspaco(zona));
      setOutra("");
      setTentou(false);
      setRazao(null);
      setAConfirmar(false);
    }
  }

  /* A recusa da loja vive no fim da folha, depois de tudo; vai-se lá ter quando
     aparece, que é a seguir a carregar em "Guardar". */
  useEffect(() => {
    if (!razao) return;
    const suave = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    aRazao.current?.scrollIntoView({ block: "nearest", behavior: suave ? "smooth" : "auto" });
  }, [razao]);

  /* O rodapé troca de botões ao pedir a confirmação, e o que tinha o foco
     desaparece com eles. O foco passa ao "Cancelar" da confirmação, que é o que
     não tem volta nenhuma, e volta ao "Apagar" quando se desiste. Só quando foi
     um destes botões a trocar: ao abrir a folha, o foco é da folha. */
  useEffect(() => {
    if (!pediuAConfirmacao.current) return;
    pediuAConfirmacao.current = false;
    (aConfirmar ? oDesistir : oApagar).current?.focus();
  }, [aConfirmar]);

  function confirmarApagar(sim: boolean) {
    pediuAConfirmacao.current = true;
    setAConfirmar(sim);
  }

  const casa = casas.find((c) => c.id === casaId);
  const daCasa = zonas.filter((z) => z.casaId === casaId);
  const pedido = pedidoDoEspaco(escrito, zona);
  const erros = errosDoEspaco(pedido, daCasa, zona?.id);
  const erroDe = (campo: CampoDoEspaco) => (tentou ? erros[campo] : null);
  const lista = listaDoTipo(escrito.tipoDeEspaco);
  const omissaoDoPasso = passoPorOmissao(escrito.blocos);

  /* Qualquer mudança nos campos apaga a recusa que lá estivesse: já não é sobre
     o que se vê. */
  function aplicar(proximo: (e: EscritoDoEspaco) => EscritoDoEspaco) {
    setEscrito(proximo);
    setRazao(null);
  }
  const mudar = (parte: Partial<EscritoDoEspaco>) => aplicar((e) => ({ ...e, ...parte }));

  function acrescentarOutra() {
    aplicar((e) => comOEscrito(e, outra));
    setOutra("");
  }

  /* Guardar com um campo por acertar não guarda: mostra os erros todos e leva o
     foco ao primeiro, depois de o React os desenhar. */
  async function guardar() {
    if (Object.values(erros).some(Boolean)) {
      setTentou(true);
      requestAnimationFrame(() => painel.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    const r = await (zona ? editarZona(zona.id, mudancaDoEspaco(pedido)) : criarZona(casaId, pedido));
    if (!r.ok) {
      setRazao(r.razao);
      return;
    }
    aoFeito(fraseDoEspacoGuardado(zona, r.zona));
  }

  async function apagar() {
    if (!zona) return;
    const passam = instrucoesDoEspaco;
    const r = await apagarZona(zona.id);
    setAConfirmar(false);
    if (!r.ok) {
      setRazao(r.razao);
      return;
    }
    aoFeito(fraseDoEspacoApagado(r.zona, r.reservasFuturas, passam));
  }

  const rodape = aConfirmar && zona ? (
    <>
      <span className="editar-casa__confirmacao">
        <Nota tom="alerta" comoSpan>{fraseDeApagar(zona, reservasFuturas(zona.id), instrucoesDoEspaco)}</Nota>
      </span>
      <button ref={oDesistir} type="button" className="o-btn" onClick={() => confirmarApagar(false)}>Cancelar</button>
      <BotaoDeGuardar className="o-btn o-btn--danger" aoCarregar={apagar}>
        <Icone nome="trash" tamanho={20} />
        Apagar {zona.tipo === "espaco" ? "espaço" : "equipamento"}
      </BotaoDeGuardar>
    </>
  ) : (
    <>
      {zona && (
        <button
          ref={oApagar}
          type="button"
          className="o-btn o-btn--danger-quiet ficha__eliminar"
          onClick={() => confirmarApagar(true)}
        >
          <Icone nome="trash" tamanho={20} />
          Apagar
        </button>
      )}
      <button type="button" className="o-btn marcar__voltar" onClick={aoFechar}>Cancelar</button>
      <BotaoDeGuardar className="o-btn o-btn--primary" aoCarregar={guardar}>{zona ? "Guardar" : "Acrescentar"}</BotaoDeGuardar>
    </>
  );

  const limiteLido = pedido.limite && !erros.limite ? limiteEmPalavras(pedido.limite) : null;


  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo={zona ? zona.nome : "Novo espaço ou equipamento"}
      subtitulo={casa?.nome}
      rodape={rodape}
    >
      <div ref={painel} className="editar-casa__ecra">
        <section className="editar-casa__grupo" aria-labelledby={`${id}-o-que-e`}>
          <h3 id={`${id}-o-que-e`} className="o-overline">O que é</h3>
          <Pilulas
            rotulo="Tipo de espaço"
            opcoes={TIPOS_DE_ESPACO.map((t) => ({ id: t.id, nome: t.nome, icone: t.icone }))}
            escolhidas={escrito.tipoDeEspaco ? [escrito.tipoDeEspaco] : []}
            aoAlternar={(tipo) => aplicar((e) => comOTipo(e, tipo, !zona))}
            erro={erroDe("tipoDeEspaco")}
            dica="Dá o ícone e a lista do que o espaço pode ter. Uma máquina é do tipo do sítio a que pertence: a de lavar roupa é da lavandaria, mesmo na cozinha."
          />
          <CampoDoFormulario
            id={`${id}-nome`}
            rotulo="Nome"
            erro={erroDe("nome")}
            dica="Como aparece nas Reservas e no regulamento: «Cozinha», «Casa de banho do piso 1»."
          >
            {(ligacao) => (
              <input
                {...ligacao}
                className="o-input"
                type="text"
                autoComplete="off"
                value={escrito.nome}
                onChange={(e) => mudar({ nome: e.target.value })}
              />
            )}
          </CampoDoFormulario>
          <Pilulas
            rotulo="Espaço ou equipamento"
            opcoes={[{ id: "espaco", nome: "Espaço" }, { id: "equipamento", nome: "Equipamento" }]}
            escolhidas={[escrito.tipo]}
            aoAlternar={(tipo) => mudar({ tipo })}
            dica="Um espaço é um sítio da casa, como a cozinha ou o estendal, e o regulamento nomeia-o entre as zonas comuns. Um equipamento é uma máquina, como a de lavar roupa."
          />
          <CampoDoFormulario
            id={`${id}-descricao`}
            rotulo="Descrição"
            opcional
            dica="Curta, quando o nome não chega."
          >
            {(ligacao) => (
              <input
                {...ligacao}
                className="o-input"
                type="text"
                autoComplete="off"
                value={escrito.descricao}
                onChange={(e) => mudar({ descricao: e.target.value })}
              />
            )}
          </CampoDoFormulario>
          <div className="condicoes__par">
            <CampoDoFormulario
              id={`${id}-onde`}
              rotulo="Onde fica"
              opcional
              dica="«piso 1», «ao fundo do corredor»."
            >
              {(ligacao) => (
                <input
                  {...ligacao}
                  className="o-input"
                  type="text"
                  autoComplete="off"
                  value={escrito.localizacao}
                  onChange={(e) => mudar({ localizacao: e.target.value })}
                />
              )}
            </CampoDoFormulario>
            <CampoDoFormulario
              id={`${id}-capacidade`}
              rotulo="Capacidade"
              opcional
              erro={erroDe("capacidade")}
              dica="Quando importa, como numa sala."
            >
              {(ligacao) => (
                <ComSufixo sufixo="pessoas">
                  <input
                    {...ligacao}
                    className="o-input"
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    value={escrito.capacidade}
                    onChange={(e) => mudar({ capacidade: e.target.value })}
                  />
                </ComSufixo>
              )}
            </CampoDoFormulario>
          </div>
        </section>

        <section className="editar-casa__grupo" aria-labelledby={`${id}-tem`}>
          <h3 id={`${id}-tem`} className="o-overline">O que tem</h3>
          {lista.length + escrito.livres.length > 0 ? (
            <div className="editar-casa__caixas" role="group" aria-labelledby={`${id}-tem`}>
              {[...lista, ...escrito.livres].map((item) => (
                <label key={item} className="o-choice">
                  <input type="checkbox" checked={naLista(escrito.tem, item)} onChange={() => aplicar((e) => comOuSem(e, item))} />
                  <span className="o-choice__box" />
                  <span className="o-choice__text">{comMaiuscula(item)}</span>
                </label>
              ))}
            </div>
          ) : (
            <p className="o-body">
              {escrito.tipoDeEspaco
                ? "Este tipo de espaço não traz lista. Escreva o que ele tem, uma coisa de cada vez."
                : "Escolha primeiro o tipo de espaço: é ele que traz a lista. Pode também escrever o que ele tem, "
                  + "uma coisa de cada vez."}
            </p>
          )}
          <div className="o-field">
            <label className="o-field__label" htmlFor={`${id}-outra`}>
              Outra coisa que tenha
            </label>
            <div className="editar-casa__acrescentar">
              <input
                id={`${id}-outra`}
                className="o-input"
                type="text"
                autoComplete="off"
                value={outra}
                aria-describedby={`${id}-outra-dica`}
                onChange={(e) => setOutra(e.target.value)}
                onKeyDown={(e) => {
                  /* Enter acrescenta, e não submete nada: não há formulário à
                     volta, mas um browser podia procurar o botão primário. */
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  acrescentarOutra();
                }}
              />
              <button
                type="button"
                className="o-btn o-btn--secondary"
                disabled={!outra.trim()}
                onClick={acrescentarOutra}
              >
                <Icone nome="plus" tamanho={20} />
                Acrescentar
              </button>
            </div>
            <span className="o-field__hint" id={`${id}-outra-dica`}>
              O que a lista não tem, como «cacifo com os produtos de limpeza». Entra no regulamento a meio da
              frase, depois das da lista.
            </span>
          </div>
        </section>

        <section className="editar-casa__grupo" aria-labelledby={`${id}-uso`}>
          <h3 id={`${id}-uso`} className="o-overline">Como se usa</h3>
          <label className="o-choice">
            <input
              type="checkbox"
              checked={escrito.reservavel}
              onChange={(e) => mudar({ reservavel: e.target.checked })}
            />
            <span className="o-choice__box" />
            <span className="o-choice__text">
              <span>Reserva-se na app</span>
              <span className="o-choice__desc">
                {escrito.reservavel
                  ? "Aparece nas Reservas dos residentes, com os blocos que escolher."
                  : "Usa-se sem reserva. O regulamento da casa nomeia-o na mesma."}
              </span>
            </span>
          </label>

          {escrito.reservavel && (
            <>
              <Pilulas
                multipla
                rotulo="Blocos de duração"
                opcoes={BLOCOS_DE_RESERVA.map((b) => ({ id: b, nome: nomeDoBloco(b) }))}
                escolhidas={escrito.blocos}
                aoAlternar={(bloco) => aplicar((e) => comOuSemBloco(e, bloco))}
                erro={erroDe("blocos")}
                dica="Quem reserva escolhe um destes. Os de 24 e 48 horas começam a uma hora e acabam à mesma hora um ou dois dias depois."
              />

              <div className="editar-casa__pilha-curta">
                <div className="condicoes__par">
                  <CampoDeHora
                    id={`${id}-abre`}
                    rotulo="Abre às"
                    valor={escrito.abre}
                    erro={Boolean(erroDe("janela"))}
                    descrito={`${id}-janela`}
                    aoMudar={(abre) => mudar({ abre })}
                  />
                  <CampoDeHora
                    id={`${id}-fecha`}
                    rotulo="Fecha às"
                    valor={escrito.fecha}
                    erro={Boolean(erroDe("janela"))}
                    descrito={`${id}-janela`}
                    aoMudar={(fecha) => mudar({ fecha })}
                  />
                </div>
                <span id={`${id}-janela`} className="editar-casa__sob-o-par">
                  {erroDe("janela") && <ErroDoCampo id={`${id}-janela-erro`}>{erroDe("janela")}</ErroDoCampo>}
                  <span className="o-field__hint">
                    As reservas começam e acabam dentro deste horário; as de um dia ou mais começam nele. Para
                    fechar à meia-noite, 00:00. Sem mudar, das {ABRE_POR_OMISSAO} às {FECHA_POR_OMISSAO}.
                  </span>
                </span>
              </div>

              <CampoDoFormulario
                id={`${id}-passo`}
                rotulo="As reservas começam"
                erro={erroDe("passo")}
                dica="Às horas certas, às meias horas, ou de dez em dez minutos, como num duche."
              >
                {(ligacao) => (
                  <span className="o-select-wrap">
                    <select
                      {...ligacao}
                      className="o-select"
                      value={escrito.passo}
                      onChange={(e) => mudar({ passo: e.target.value })}
                    >
                      <option value="">De {omissaoDoPasso} em {omissaoDoPasso} min, como por omissão</option>
                      {opcoesDoPasso(escrito.passo).map((n) => (
                        <option key={n} value={String(n)}>De {n} em {n} min</option>
                      ))}
                    </select>
                  </span>
                )}
              </CampoDoFormulario>

              <label className="o-choice">
                <input
                  type="checkbox"
                  checked={escrito.comLimite}
                  onChange={(e) => mudar({ comLimite: e.target.checked })}
                />
                <span className="o-choice__box" />
                <span className="o-choice__text">
                  <span>Limitar as reservas de cada quarto</span>
                  <span className="o-choice__desc">Um quarto de dois titulares conta como um.</span>
                </span>
              </label>
              {escrito.comLimite && (
                <div className="editar-casa__pilha-curta">
                  <div className="condicoes__par">
                    <CampoDoFormulario id={`${id}-vezes`} rotulo="Quantas vezes" erro={erroDe("limite")}>
                      {(ligacao) => (
                        <input
                          {...ligacao}
                          className="o-input"
                          type="text"
                          inputMode="numeric"
                          autoComplete="off"
                          value={escrito.vezes}
                          onChange={(e) => mudar({ vezes: e.target.value })}
                        />
                      )}
                    </CampoDoFormulario>
                    <Pilulas
                      rotulo="Em cada"
                      opcoes={[{ id: "dia", nome: "Dia" }, { id: "semana", nome: "Semana" }]}
                      escolhidas={[escrito.por]}
                      aoAlternar={(por) => mudar({ por })}
                    />
                  </div>
                  {limiteLido && (
                    <span className="o-field__hint">
                      {comMaiuscula(limiteLido)}{escrito.por === "semana" ? ", de segunda a domingo" : ""}.
                    </span>
                  )}
                </div>
              )}

              <CampoDoFormulario
                id={`${id}-antecedencia`}
                rotulo="Antecedência máxima"
                erro={erroDe("antecedencia")}
                dica={`Com quantos dias, no máximo, se reserva. O Regulamento Interno diz uma semana (5.4): ${ANTECEDENCIA_POR_OMISSAO} dias.`}
              >
                {(ligacao) => (
                  <ComSufixo sufixo="dias">
                    <input
                      {...ligacao}
                      className="o-input"
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      value={escrito.antecedencia}
                      onChange={(e) => mudar({ antecedencia: e.target.value })}
                    />
                  </ComSufixo>
                )}
              </CampoDoFormulario>
            </>
          )}

          <CampoDoFormulario
            id={`${id}-nota`}
            rotulo="Nota da casa"
            opcional
            dica={escrito.reservavel
              ? "A regra da casa para este espaço. Aparece a quem reserva, e no regulamento da casa."
              : "A regra da casa para este espaço, que o regulamento da casa escreve."}
          >
            {(ligacao) => (
              <textarea
                {...ligacao}
                className="o-textarea"
                rows={3}
                value={escrito.nota}
                onChange={(e) => mudar({ nota: e.target.value })}
              />
            )}
          </CampoDoFormulario>
        </section>

        <Nota>
          O que guardar aqui passa ao regulamento da casa e ao anexo dos contratos que se gerarem a seguir. Os
          contratos já assinados não mudam.
        </Nota>
        {/* Viva desde o princípio, para a recusa se ouvir quando aparece. */}
        <div ref={aRazao} role="alert" className="editar-casa__razao">
          {razao && <Nota tom="alerta">{razao}</Nota>}
        </div>
      </div>
    </Folha>
  );
}
