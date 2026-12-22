import { useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Folha } from "./Folha";
import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { Nota } from "./Nota";
import { CampoDoFormulario, ErroDoCampo } from "./CampoDoFormulario";
import { Linhas, OuPorPreencher, Seccao } from "./Fichas";
import { CampoDeHora, ComSufixo, Pilulas } from "./PecasDosCampos";
import { Icone } from "../lib/Icone";
import { regrasDe } from "../dados/seed";
import type { Casa } from "../dados/seed";
import { REGRAS_DO_REGULAMENTO, SERVICOS_DA_TAXA } from "../gestao/casas";
import { definirRegras, useCasas } from "../casas/loja";
import {
  AGUA_QUENTE, DIAS_EM_PILULAS, NO_REGULAMENTO, comOuSemServico, diferenteDoRegulamento, errosDasRegras,
  escritasDasRegras, faltaODiaDaLimpeza, fraseDasRegrasGuardadas, linhasDasRegras, mudancaDasRegras, notaDasRegras,
  regrasParaEscrever,
} from "./escritaDasRegras";
import type { RegraQuePodeFalhar, RegrasEscritas } from "./escritaDasRegras";

/** As regras da casa na ficha da casa (caderno `2026-10-07-casa-configuravel.md`,
 *  secções 1 e 3): a secção inteira, pronta a pôr num cartão — as regras como
 *  valem nesta casa, o que ela muda ao Regulamento Interno, e "Editar", que abre
 *  a folha das regras.
 *
 *  Cada regra com o valor desta casa, que é o do Regulamento quando a casa não
 *  diz outro (`regrasDe`); por baixo, uma nota diz quais é que a casa muda. O dia
 *  da limpeza só aparece quando a limpeza semanal é um dos serviços da taxa, que
 *  é quando o regulamento o escreve — e então, sem ele, avisa-se.
 *
 *  **Só nas casas por quartos**: numa casa arrendada inteira não há convivência
 *  entre arrendatários a regular, e não desenha nada. */
export function SeccaoDasRegras({ casa, nivel = 2 }: {
  casa: Pick<Casa, "id" | "regime" | "regras">;
  /** O nível do título: 2 numa página, 3 dentro de uma folha. */
  nivel?: 2 | 3;
}) {
  const [aberta, setAberta] = useState(false);
  const [feito, setFeito] = useState<string | null>(null);
  /* A frase é desta casa: andar para a ficha de outra não a leva. */
  const [casaAntes, setCasaAntes] = useState(casa.id);
  if (casa.id !== casaAntes) {
    setCasaAntes(casa.id);
    setAberta(false);
    setFeito(null);
  }

  const regras = regrasDe(casa);
  if (!regras) return null;

  return (
    <>
      <Seccao nivel={nivel} titulo="Regras da casa">
        {/* Viva desde o princípio, para cada frase se ouvir quando muda. */}
        <div role="status" className="percurso__feito">
          {feito && (
            <p className="percurso__frase">
              <Icone nome="info" tamanho={16} />
              <span>{feito}</span>
            </p>
          )}
        </div>
        <Linhas
          linhas={linhasDasRegras(regras).map((l) => ({ rotulo: l.rotulo, valor: <OuPorPreencher valor={l.valor} /> }))}
        />
        <Nota>{notaDasRegras(regras)}</Nota>
        {faltaODiaDaLimpeza(regras) && (
          <Nota tom="aviso">
            Falta o dia da limpeza semanal. O regulamento da casa escreve-o na ficha da casa, e sem ele fica lá a
            falta.
          </Nota>
        )}
        <div className="editar-casa__accoes">
          <button
            type="button"
            className="o-btn o-btn--secondary o-btn--sm"
            aria-haspopup="dialog"
            aria-label="Editar as regras da casa"
            onClick={() => setAberta(true)}
          >
            <Icone nome="edit" tamanho={16} />
            Editar
          </button>
        </div>
      </Seccao>

      <FolhaDasRegras
        aberta={aberta}
        aoFechar={() => setAberta(false)}
        casaId={casa.id}
        aoFeito={(frase) => {
          setAberta(false);
          setFeito(frase);
        }}
      />
    </>
  );
}

/** A folha das regras da casa: as sete regras do Regulamento Interno que cada
 *  casa por quartos pode dizer à sua maneira (`RegrasDaCasa`), cada uma com o
 *  valor desta casa e, por baixo, o do Regulamento — com "Repor o do
 *  Regulamento" quando são diferentes.
 *
 *  **Guarda-se só o que difere**: a loja deixa cair a regra que ficou igual à do
 *  Regulamento (`definirRegras`), e por isso repor uma e guardar é o mesmo que a
 *  casa nunca a ter mudado. Os erros dizem-se junto à regra, com as palavras da
 *  loja (`errosDasRegras`), e só depois de se tentar guardar. O que está nos
 *  campos e como passa à loja vive em `escritaDasRegras.ts`.
 *
 *  O dia da limpeza só se pergunta quando a limpeza semanal é um dos serviços da
 *  taxa; sem ela, guarda-se sem dia, que não há limpeza a marcar. Não tem "Repor":
 *  o Regulamento não o diz (13.2), deixa-o para cada casa.
 *
 *  Não fecha sozinha: diz o que fez em `aoFeito`, e quem a abriu fecha-a. */
export function FolhaDasRegras({ aberta, aoFechar, casaId, aoFeito }: {
  aberta: boolean;
  aoFechar: () => void;
  /** Uma casa por quartos. Numa inteira a loja recusa, e a folha di-lo. */
  casaId: string;
  /** "Regras da casa guardadas." ou "As regras ficaram como estavam." Quem chama
   *  fecha a folha. */
  aoFeito: (frase: string) => void;
}) {
  const id = useId();
  const { casas } = useCasas();
  const painel = useRef<HTMLDivElement>(null);
  const casa = casas.find((c) => c.id === casaId);

  const [abertaAntes, setAbertaAntes] = useState(false);
  const [escritas, setEscritas] = useState<RegrasEscritas>(() => escritasDasRegras(regrasParaEscrever(casa)));
  const [tentou, setTentou] = useState(false);
  const [razao, setRazao] = useState<string | null>(null);

  /* Cada abertura começa das regras como estão agora. */
  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setEscritas(escritasDasRegras(regrasParaEscrever(casa)));
      setTentou(false);
      setRazao(null);
    }
  }

  const mudanca = mudancaDasRegras(escritas);
  const erros = errosDasRegras(mudanca);
  const erroDe = (regra: RegraQuePodeFalhar) => (tentou ? erros[regra] : null);
  const doRegulamento = escritasDasRegras(REGRAS_DO_REGULAMENTO);
  const diferente = (regra: keyof typeof NO_REGULAMENTO) => diferenteDoRegulamento(mudanca, regra);
  const comLimpeza = escritas.servicos.includes("limpeza");

  /* Qualquer mudança nos campos apaga a recusa que lá estivesse. */
  function mudar(parte: Partial<RegrasEscritas>) {
    setEscritas((e) => ({ ...e, ...parte }));
    setRazao(null);
  }

  /* Guardar com uma regra por acertar não guarda: mostra os erros todos e leva
     o foco ao primeiro, depois de o React os desenhar. */
  async function guardar() {
    if (!casa) return;
    if (Object.values(erros).some(Boolean)) {
      setTentou(true);
      requestAnimationFrame(() => painel.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    const r = await definirRegras(casa.id, mudanca);
    if (!r.ok) {
      setRazao(r.razao);
      return;
    }
    aoFeito(fraseDasRegrasGuardadas(regrasDe(casa), regrasDe(r.casa)));
  }

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Regras da casa"
      subtitulo={casa?.nome}
      rodape={
        <>
          <button type="button" className="o-btn marcar__voltar" onClick={aoFechar}>Cancelar</button>
          <BotaoDeGuardar className="o-btn o-btn--primary" aoCarregar={guardar}>Guardar</BotaoDeGuardar>
        </>
      }
    >
      <div ref={painel} className="editar-casa__ecra">
        <p className="o-body">
          Cada regra vem com o valor desta casa. Por baixo, o do Regulamento Interno, que é o que vale quando a casa
          não diz outro.
        </p>

        <Regra
          titulo="Silêncio"
          omissao={NO_REGULAMENTO.silencio}
          diferente={diferente("silencio")}
          aoRepor={() => mudar({
            uteisDas: doRegulamento.uteisDas, uteisAs: doRegulamento.uteisAs,
            fimDas: doRegulamento.fimDas, fimAs: doRegulamento.fimAs,
          })}
          erro={erroDe("silencio")}
        >
          <ParDeHoras
            id={`${id}-uteis`}
            titulo="Nos dias úteis"
            das={escritas.uteisDas}
            ate={escritas.uteisAs}
            erro={Boolean(erroDe("silencio"))}
            aoMudar={(das, ate) => mudar({ uteisDas: das, uteisAs: ate })}
          />
          <ParDeHoras
            id={`${id}-fim`}
            titulo="Aos sábados, domingos e feriados"
            das={escritas.fimDas}
            ate={escritas.fimAs}
            erro={Boolean(erroDe("silencio"))}
            aoMudar={(das, ate) => mudar({ fimDas: das, fimAs: ate })}
          />
        </Regra>

        <Regra
          titulo="Pernoitas de visitas"
          omissao={NO_REGULAMENTO.pernoitas}
          diferente={diferente("pernoitas")}
          aoRepor={() => mudar({ noites: doRegulamento.noites, emDias: doRegulamento.emDias })}
          erro={erroDe("pernoitas")}
        >
          <div className="condicoes__par">
            <CampoDeNumero
              id={`${id}-noites`}
              rotulo="Noites"
              valor={escritas.noites}
              erro={Boolean(erroDe("pernoitas"))}
              aoMudar={(noites) => mudar({ noites })}
            />
            <CampoDeNumero
              id={`${id}-dias`}
              rotulo="Em cada"
              sufixo="dias"
              valor={escritas.emDias}
              erro={Boolean(erroDe("pernoitas"))}
              aoMudar={(emDias) => mudar({ emDias })}
            />
          </div>
          <span className="o-field__hint">Quantas noites uma visita fica sem autorização escrita do Senhorio.</span>
        </Regra>

        <Regra
          titulo="Água quente"
          omissao={NO_REGULAMENTO.aguaQuente}
          diferente={diferente("aguaQuente")}
          aoRepor={() => mudar({ aguaQuente: doRegulamento.aguaQuente })}
        >
          <Pilulas
            rotulo="Como se aquece"
            opcoes={(["acumulacao", "instantanea"] as const).map((a) => ({ id: a, nome: AGUA_QUENTE[a].nome }))}
            escolhidas={[escritas.aguaQuente]}
            aoAlternar={(aguaQuente) => mudar({ aguaQuente })}
            dica={AGUA_QUENTE[escritas.aguaQuente].dica}
          />
        </Regra>

        <Regra
          titulo="Videovigilância"
          omissao={NO_REGULAMENTO.videovigilancia}
          diferente={diferente("videovigilancia")}
          aoRepor={() => mudar({ camaras: doRegulamento.camaras })}
        >
          <Pilulas
            rotulo="Nas zonas comuns de acesso"
            opcoes={[{ id: "nao", nome: "Não há" }, { id: "sim", nome: "Há câmaras" }]}
            escolhidas={[escritas.camaras ? "sim" : "nao"]}
            aoAlternar={(c) => mudar({ camaras: c === "sim" })}
          />
          {escritas.camaras && (
            <CampoDoFormulario
              id={`${id}-onde`}
              rotulo="Onde estão"
              erro={erroDe("videovigilancia")}
              dica={"Como entra na ficha da casa do regulamento: «à entrada, virada para a porta da rua». Só nas "
                + "zonas comuns de acesso, nunca nos quartos nem nas casas de banho."}
            >
              {(ligacao) => (
                <input
                  {...ligacao}
                  className="o-input"
                  type="text"
                  autoComplete="off"
                  value={escritas.onde}
                  onChange={(e) => mudar({ onde: e.target.value })}
                />
              )}
            </CampoDoFormulario>
          )}
        </Regra>

        <Regra
          titulo="Serviços da taxa"
          omissao={NO_REGULAMENTO.servicos}
          diferente={diferente("servicos")}
          aoRepor={() => mudar({ servicos: doRegulamento.servicos })}
        >
          <div className="editar-casa__caixas" role="group" aria-label="Serviços incluídos na Taxa de Serviços e Manutenção">
            {SERVICOS_DA_TAXA.map((s) => (
              <label key={s.id} className="o-choice">
                <input
                  type="checkbox"
                  checked={escritas.servicos.includes(s.id)}
                  onChange={() => {
                    setEscritas((e) => comOuSemServico(e, s.id));
                    setRazao(null);
                  }}
                />
                <span className="o-choice__box" />
                <span className="o-choice__text">{s.nome}</span>
              </label>
            ))}
          </div>
          <span className="o-field__hint">
            Os que a Taxa de Serviços e Manutenção inclui nesta casa. Uma moradia não tem condomínio.
          </span>
          {comLimpeza && (
            <Pilulas
              rotulo="Dia da limpeza semanal"
              opcoes={DIAS_EM_PILULAS}
              escolhidas={escritas.diaDaLimpeza ? [escritas.diaDaLimpeza] : []}
              aoAlternar={(diaDaLimpeza) => mudar({ diaDaLimpeza })}
              dica={"O Regulamento deixa-o para a entrada (13.2): é o regulamento da casa que o diz, na ficha da "
                + "casa. Sem ele, fica lá a falta."}
            />
          )}
        </Regra>

        <Regra
          titulo="Grupo de residentes"
          omissao={NO_REGULAMENTO.grupoDeResidentes}
          diferente={diferente("grupoDeResidentes")}
          aoRepor={() => mudar({ grupo: doRegulamento.grupo })}
        >
          <CampoDoFormulario
            id={`${id}-grupo`}
            rotulo="Onde se trata a convivência do dia a dia"
            erro={erroDe("grupoDeResidentes")}
            dica="Como entra na tabela dos canais do regulamento, a meio da frase: «grupo de WhatsApp da casa»."
          >
            {(ligacao) => (
              <input
                {...ligacao}
                className="o-input"
                type="text"
                autoComplete="off"
                value={escritas.grupo}
                onChange={(e) => mudar({ grupo: e.target.value })}
              />
            )}
          </CampoDoFormulario>
        </Regra>

        <Nota>
          O que guardar aqui passa ao regulamento da casa e ao anexo dos contratos que se gerarem a seguir. Os
          contratos já assinados não mudam.
        </Nota>
        {/* Viva desde o princípio, para a recusa se ouvir quando aparece. */}
        <div role="alert" className="editar-casa__razao">
          {razao && <Nota tom="alerta">{razao}</Nota>}
        </div>
      </div>
    </Folha>
  );
}

/* --- Peças ----------------------------------------------------------------------- */

/** Uma regra da folha: o título, os campos, o erro dela e, por baixo, o que o
 *  Regulamento Interno diz, com "Repor o do Regulamento" quando a casa diz
 *  outra coisa. O botão é descrito pelo título, para quem o ouve saber de que
 *  regra é. */
function Regra({ titulo, omissao, diferente, aoRepor, erro, children }: {
  titulo: string;
  omissao: string;
  diferente: boolean;
  aoRepor: () => void;
  erro?: string | null;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section className="editar-casa__grupo" aria-labelledby={`${id}-titulo`}>
      <h3 id={`${id}-titulo`} className="o-overline">{titulo}</h3>
      {children}
      {erro && <ErroDoCampo id={`${id}-erro`}>{erro}</ErroDoCampo>}
      <div className="editar-casa__omissao">
        <span>No Regulamento Interno: {omissao}.</span>
        {diferente && (
          <button
            type="button"
            className="o-btn o-btn--ghost o-btn--sm"
            aria-describedby={`${id}-titulo`}
            onClick={aoRepor}
          >
            Repor o do Regulamento
          </button>
        )}
      </div>
    </section>
  );
}


/** Um período do dia, das tantas às tantas: dois campos de hora num grupo com
 *  o seu nome. Pode atravessar a meia-noite, como o silêncio. O erro é da
 *  regra, e vive por baixo dela. */
function ParDeHoras({ id, titulo, das, ate, erro, aoMudar }: {
  id: string;
  titulo: string;
  das: string;
  ate: string;
  erro: boolean;
  aoMudar: (das: string, ate: string) => void;
}) {
  return (
    <div className="editar-casa__horas" role="group" aria-labelledby={`${id}-titulo`}>
      <span id={`${id}-titulo`} className="o-field__label">{titulo}</span>
      <div className="condicoes__par">
        <CampoDeHora id={`${id}-das`} rotulo="Das" valor={das} erro={erro} aoMudar={(v) => aoMudar(v, ate)} />
        <CampoDeHora id={`${id}-ate`} rotulo="Às" valor={ate} erro={erro} aoMudar={(v) => aoMudar(das, v)} />
      </div>
    </div>
  );
}

/** Um número de escrever, com a unidade dentro do campo quando a tem. O erro é
 *  da regra, e vive por baixo dela. */
function CampoDeNumero({ id, rotulo, sufixo, valor, erro, aoMudar }: {
  id: string;
  rotulo: string;
  sufixo?: string;
  valor: string;
  erro: boolean;
  aoMudar: (valor: string) => void;
}) {
  const caixa = (
    <input
      id={id}
      className="o-input"
      type="text"
      inputMode="numeric"
      autoComplete="off"
      value={valor}
      aria-invalid={erro ? true : undefined}
      onChange={(e) => aoMudar(e.target.value)}
    />
  );
  return (
    <div className={erro ? "o-field is-error" : "o-field"}>
      <label className="o-field__label" htmlFor={id}>{rotulo}</label>
      {sufixo ? <ComSufixo sufixo={sufixo}>{caixa}</ComSufixo> : caixa}
    </div>
  );
}
