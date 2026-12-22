import { useEffect, useId, useRef, useState } from "react";
import { Folha } from "./Folha";
import { Nota } from "./Nota";
import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { CampoDoFormulario, ErroDoCampo } from "./CampoDoFormulario";
import { ComSufixo, Pilulas } from "./PecasDosCampos";
import { useGestao } from "../gestao/dados";
import { useInteressados, gravarInteressado, recarregarInteressados } from "../interessados/loja";
import {
  CANAIS, ESCRITO_VAZIO, NOMES_DA_DURACAO, NOMES_DA_OCUPACAO, NOMES_DA_PROCURA, NOMES_DOS_CANAIS,
  novoIdDoInteressado, problemasDoInteressado, telemovelCanonico,
} from "../interessados/modelo";
import type {
  Canal, Duracao, Interessado, InteressadoEscrito, Ocupacao, ProblemasDoInteressado, Procura,
} from "../interessados/modelo";
import "../app/contratacao.css";
import "../app/folhas-da-casa.css";
import "../app/editar-casa.css";
import "../app/interessados.css";

type CampoDaFolha = keyof ProblemasDoInteressado | "pediu";

/** Quantos dias se guarda um interessado registado à mão, sem consentimento
 *  (decisão 22; `privado.prazo_do_interessado`). */
const DIAS_SEM_CONSENTIMENTO = 90;

/** O interessado que já tem este email ou este telemóvel, se algum. */
function jaExiste(interessados: readonly Interessado[], email: string, telemovel: string): Interessado | undefined {
  const e = email.trim().toLowerCase();
  const t = telemovel.trim() ? telemovelCanonico(telemovel.trim()) : null;
  return interessados.find((i) =>
    (e !== "" && i.email === e)
    || (t !== null && (i.telemovelCanonico ?? (i.telemovel ? telemovelCanonico(i.telemovel) : null)) === t));
}

/** "Novo interessado", a acção da página Interessados (caderno
 *  `docs/cadernos/2026-11-18-interessados.md`, decisão 10): quem telefona, quem
 *  escreveu pelo Idealista, quem foi recomendado.
 *
 *  **Os campos do formulário**, mas obrigatórios só os que a base pede à gestão:
 *  o nome, um contacto (o telemóvel ou o email: quem telefona raramente dá o
 *  email) e o canal — da lista `CANAIS`, que é dados. O que procura e a partir de
 *  quando ficam por dizer quando a pessoa não os disse (migração 4); o resto
 *  também é opcional, e um dado que não se escreveu não filtra os quartos que
 *  lhe servem. O que procura só
 *  oferece o que a organização arrenda, e as casas são as desse regime.
 *
 *  **O fundamento é o pedido da pessoa**: a folha pede que a gestão confirme
 *  que ela pediu para ser contactada, e diz que, sem o consentimento do
 *  formulário, o registo se guarda pelo prazo curto.
 *
 *  **Com o email ou o telemóvel de alguém que já está na lista**, a folha
 *  di-lo enquanto se escreve e leva à ficha dele, em vez de registar outra
 *  vez (a base recusava-o na mesma).
 *
 *  **O id fixa-se ao abrir** (`novoIdDoInteressado`): "Registar" outra vez
 *  depois de uma resposta perdida não duplica. Os erros junto aos campos são os
 *  do núcleo, com as frases da base, e aparecem ao tentar guardar ou ao sair de
 *  um campo escrito; a recusa da base fica dentro da folha, numa nota, e rola
 *  até à vista. Registado, quem a abriu fecha-a e abre a ficha do novo. */
export function FolhaDoNovoInteressado({ aberta, aoFechar, aoRegistado, aoAbrirExistente }: {
  aberta: boolean;
  aoFechar: () => void;
  /** Gravado: o id do novo, para a página abrir a ficha. */
  aoRegistado: (id: string) => void;
  /** O email ou o telemóvel já é de alguém: abre a ficha dele. */
  aoAbrirExistente: (id: string) => void;
}) {
  const id = useId();
  const gestao = useGestao();
  const { interessados } = useInteressados();
  const painel = useRef<HTMLDivElement>(null);
  const aRazao = useRef<HTMLDivElement>(null);
  /* Cada abertura tem o seu número: o resultado de uma gravação que acaba
     depois de a folha se fechar não cai na seguinte. */
  const abertura = useRef(0);
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [escrito, setEscrito] = useState<InteressadoEscrito>(ESCRITO_VAZIO);
  const [pediu, setPediu] = useState(false);
  const [tentou, setTentou] = useState(false);
  const [deixados, setDeixados] = useState<ReadonlySet<CampoDaFolha>>(new Set());
  const [razao, setRazao] = useState<string | null>(null);
  const [idNovo, setIdNovo] = useState(() => novoIdDoInteressado());

  const hoje = gestao?.hoje ?? "";
  const casas = gestao?.casas ?? [];
  /* Só o que a organização arrenda: a base recusa o resto ("Esta gestão não
     arrenda o que escolheu."). */
  const temQuartos = casas.some((c) => c.regime === "quartos");
  const temInteiras = casas.some((c) => c.regime === "inteira");
  const procuras: Procura[] = [
    ...(temQuartos ? (["quarto", "quarto_casal"] as const) : []),
    ...(temInteiras ? (["casa"] as const) : []),
  ];

  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      /* Uma organização que só arrenda casas inteiras tem uma resposta só para
         o que procura, e a folha escreve-a. */
      setEscrito(procuras.length === 1 ? { ...ESCRITO_VAZIO, procura: procuras[0] } : ESCRITO_VAZIO);
      setPediu(false);
      setTentou(false);
      setDeixados(new Set());
      setRazao(null);
      setIdNovo(novoIdDoInteressado());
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

  const casasDaProcura = escrito.procura === ""
    ? casas
    : casas.filter((c) => (escrito.procura === "casa" ? c.regime === "inteira" : c.regime === "quartos"));

  const problemas: Partial<Record<CampoDaFolha, string>> = {
    ...problemasDoInteressado(escrito, hoje, { doFormulario: false }),
    ...(pediu ? {} : { pediu: "Confirme que a pessoa pediu para ser contactada." }),
  };
  const erroDe = (campo: CampoDaFolha) => (tentou || deixados.has(campo) ? problemas[campo] ?? null : null);
  const sair = (campo: CampoDaFolha) => setDeixados((d) => (d.has(campo) ? d : new Set(d).add(campo)));
  const mudar = (parte: Partial<InteressadoEscrito>) => {
    setEscrito((e) => ({ ...e, ...parte }));
    setRazao(null);
  };

  const existente = jaExiste(interessados, escrito.email, escrito.telemovel);

  async function registar() {
    if (existente) return;
    if (Object.keys(problemas).length > 0) {
      setTentou(true);
      requestAnimationFrame(() => painel.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    const esta = abertura.current;
    /* As casas que já não são do regime escolhido não seguem: a pessoa mudou de
       ideias sobre o que procura. */
    const doRegime = escrito.casas.filter((c) => casasDaProcura.some((x) => x.id === c));
    const feito = await gravarInteressado(idNovo, 0, { ...escrito, casas: doRegime }, true);
    if (esta !== abertura.current) return;
    if (!feito.ok) {
      setRazao(feito.razao);
      return;
    }
    /* A ficha abre-se já com o novo na memória: a leitura que a gravação pediu
       ainda vai a caminho. Uma falha aqui não desfaz o registo, que a ficha
       mostra quando a loja se reler. */
    try {
      await recarregarInteressados();
    } catch {
      /* A loja relê-se sozinha. */
    }
    if (esta !== abertura.current) return;
    aoRegistado(idNovo);
  }

  const rodape = (
    <>
      <button type="button" className="o-btn marcar__voltar" onClick={aoFechar}>Cancelar</button>
      <BotaoDeGuardar className="o-btn o-btn--primary" aoCarregar={registar} desligado={!!existente}>
        Registar
      </BotaoDeGuardar>
    </>
  );

  const texto = (
    campo: "nome" | "email" | "telemovel",
    rotulo: string,
    opcoes: { tipo: string; autoComplete: string; inputMode?: "email" | "tel"; opcional?: boolean; dica?: string },
  ) => (
    <CampoDoFormulario id={`${id}-${campo}`} rotulo={rotulo} opcional={opcoes.opcional} dica={opcoes.dica} erro={erroDe(campo)}>
      {(ligacao) => (
        <input
          {...ligacao}
          className="o-input"
          type={opcoes.tipo}
          inputMode={opcoes.inputMode}
          autoComplete={opcoes.autoComplete}
          value={escrito[campo]}
          onChange={(e) => mudar({ [campo]: e.target.value })}
          onBlur={() => sair(campo)}
        />
      )}
    </CampoDoFormulario>
  );

  const acompanhante = escrito.acompanhante;
  const mudarAcompanhante = (parte: Partial<InteressadoEscrito["acompanhante"]>) =>
    mudar({ acompanhante: { ...acompanhante, ...parte } });

  return (
    <Folha aberta={aberta} aoFechar={aoFechar} titulo="Novo interessado" subtitulo="Registado pela gestão" rodape={rodape}>
      <div ref={painel} className="folha-da-casa novo-interessado">
        {texto("nome", "Nome", { tipo: "text", autoComplete: "off" })}

        <fieldset className="folha-da-casa__grupo">
          <legend className="o-overline">Contactos</legend>
          <Nota>Basta um dos dois: quem telefona raramente dá o email.</Nota>
          <div className="condicoes__par">
            {texto("telemovel", "Telemóvel", { tipo: "tel", inputMode: "tel", autoComplete: "off", opcional: true })}
            {texto("email", "Email", { tipo: "email", inputMode: "email", autoComplete: "off", opcional: true })}
          </div>
          {existente && (
            <div className="novo-interessado__existente">
              <Nota tom="aviso">
                {escrito.email.trim() && existente.email === escrito.email.trim().toLowerCase()
                  ? "Este email"
                  : "Este telemóvel"} já é de {existente.nome}, que está na lista. Abra a ficha para registar o que mudou,
                em vez de registar a pessoa outra vez.
              </Nota>
              <button type="button" className="o-btn o-btn--secondary" onClick={() => aoAbrirExistente(existente.id)}>
                Abrir a ficha de {existente.nome}
              </button>
            </div>
          )}
        </fieldset>

        <CampoDoFormulario id={`${id}-canal`} rotulo="Por onde chegou" erro={erroDe("canal")}>
          {(ligacao) => (
            <span className="o-select-wrap">
              <select
                {...ligacao}
                className="o-select"
                autoComplete="off"
                value={escrito.canal}
                onChange={(e) => mudar({ canal: e.target.value as Canal | "" })}
                onBlur={() => sair("canal")}
              >
                <option value="">Escolha o canal</option>
                {CANAIS.map((c) => <option key={c} value={c}>{NOMES_DOS_CANAIS[c]}</option>)}
              </select>
            </span>
          )}
        </CampoDoFormulario>

        <fieldset className="folha-da-casa__grupo">
          <legend className="o-overline">O que procura</legend>
          {procuras.length === 0 && (
            <Nota tom="aviso">
              A organização ainda não tem casas, e o que procura escolhe-se do que ela arrenda. Crie a primeira casa
              nas Casas antes de registar alguém.
            </Nota>
          )}
          <Pilulas
            rotulo="Procura"
            opcoes={procuras.map((p) => ({ id: p, nome: NOMES_DA_PROCURA[p] }))}
            escolhidas={escrito.procura ? [escrito.procura] : []}
            aoAlternar={(procura) => { mudar({ procura }); sair("procura"); }}
            erro={erroDe("procura")}
            dica="Opcional. Sem ela, os quartos que lhe servem não se filtram pelo tipo."
          />

          <div className="novo-interessado__entrada">
            <CampoDoFormulario id={`${id}-entrada`} rotulo="A partir de quando" opcional erro={erroDe("entrada")}>
              {(ligacao) => (
                <input
                  {...ligacao}
                  className="o-input"
                  type="date"
                  min={hoje}
                  disabled={escrito.maisCedo}
                  value={escrito.maisCedo ? "" : escrito.entrada}
                  onChange={(e) => mudar({ entrada: e.target.value })}
                  onBlur={() => sair("entrada")}
                />
              )}
            </CampoDoFormulario>
            <label className="o-choice">
              <input
                type="checkbox"
                checked={escrito.maisCedo}
                onChange={(e) => { mudar({ maisCedo: e.target.checked }); sair("entrada"); }}
              />
              <span className="o-choice__box" />
              <span className="o-choice__text">
                <span>O mais cedo possível</span>
              </span>
            </label>
          </div>

          <Pilulas
            rotulo="Por quanto tempo, mais ou menos"
            opcoes={(Object.keys(NOMES_DA_DURACAO) as Duracao[]).map((d) => ({ id: d, nome: NOMES_DA_DURACAO[d] }))}
            escolhidas={escrito.duracao ? [escrito.duracao] : []}
            aoAlternar={(duracao) => mudar({ duracao })}
            dica={escrito.duracao && escrito.duracao !== "ano"
              ? "Opcional. Os contratos de quarto escrevem-se por doze meses ou mais: a ficha di-lo."
              : "Opcional."}
          />

          <CampoDoFormulario
            id={`${id}-orcamento`}
            rotulo="Até quanto pode pagar por mês, tudo incluído"
            opcional
            erro={erroDe("orcamento")}
            dica="Sem valor, o orçamento não filtra os quartos que lhe servem."
          >
            {(ligacao) => (
              <ComSufixo sufixo="€">
                <input
                  {...ligacao}
                  className="o-input"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  value={escrito.orcamento}
                  onChange={(e) => mudar({ orcamento: e.target.value })}
                  onBlur={() => sair("orcamento")}
                />
              </ComSufixo>
            )}
          </CampoDoFormulario>

          {casasDaProcura.length > 0 && (
            <div className="o-field" role="group" aria-labelledby={`${id}-casas`}>
              <span className="o-field__label" id={`${id}-casas`}>
                As casas que lhe interessam
                <span className="campo__opcional">opcional</span>
              </span>
              <div className="novo-interessado__casas">
                {casasDaProcura.map((c) => (
                  <label key={c.id} className="o-choice">
                    <input
                      type="checkbox"
                      checked={escrito.casas.includes(c.id)}
                      onChange={(e) => mudar({
                        casas: e.target.checked ? [...escrito.casas, c.id] : escrito.casas.filter((x) => x !== c.id),
                      })}
                    />
                    <span className="o-choice__box" />
                    <span className="o-choice__text">
                      <span>{c.nome}</span>
                      <span className="o-choice__desc">{c.localidade}</span>
                    </span>
                  </label>
                ))}
              </div>
              <span className="o-field__hint">Nenhuma marcada é qualquer uma.</span>
            </div>
          )}
        </fieldset>

        {escrito.procura !== "" && escrito.procura !== "quarto" && (
          <fieldset className="folha-da-casa__grupo">
            <legend className="o-overline">Com quem vem</legend>
            <CampoDoFormulario id={`${id}-acompanhante-nome`} rotulo="Nome" opcional>
              {(ligacao) => (
                <input
                  {...ligacao}
                  className="o-input"
                  type="text"
                  autoComplete="off"
                  value={acompanhante.nome}
                  onChange={(e) => mudarAcompanhante({ nome: e.target.value })}
                />
              )}
            </CampoDoFormulario>
            <div className="condicoes__par">
              <CampoDoFormulario id={`${id}-acompanhante-telemovel`} rotulo="Telemóvel" opcional>
                {(ligacao) => (
                  <input
                    {...ligacao}
                    className="o-input"
                    type="tel"
                    inputMode="tel"
                    autoComplete="off"
                    value={acompanhante.telemovel}
                    onChange={(e) => mudarAcompanhante({ telemovel: e.target.value })}
                  />
                )}
              </CampoDoFormulario>
              <CampoDoFormulario id={`${id}-acompanhante-email`} rotulo="Email" opcional>
                {(ligacao) => (
                  <input
                    {...ligacao}
                    className="o-input"
                    type="email"
                    inputMode="email"
                    autoComplete="off"
                    value={acompanhante.email}
                    onChange={(e) => mudarAcompanhante({ email: e.target.value })}
                    onBlur={() => sair("acompanhante")}
                  />
                )}
              </CampoDoFormulario>
            </div>
            {erroDe("acompanhante") && <ErroDoCampo id={`${id}-acompanhante-erro`}>{erroDe("acompanhante")}</ErroDoCampo>}
          </fieldset>
        )}

        <Pilulas
          rotulo="Estuda ou trabalha"
          opcoes={(Object.keys(NOMES_DA_OCUPACAO) as Ocupacao[]).map((o) => ({ id: o, nome: NOMES_DA_OCUPACAO[o] }))}
          escolhidas={escrito.ocupacao ? [escrito.ocupacao] : []}
          aoAlternar={(ocupacao) => mudar({ ocupacao })}
          dica="Opcional."
        />

        <CampoDoFormulario
          id={`${id}-mensagem`}
          rotulo="O que disse"
          opcional
          erro={erroDe("mensagem")}
          dica="Não escreva nada sobre origem, nacionalidade, religião, saúde, sexo ou deficiência: a pessoa pode pedir para ler esta ficha."
        >
          {(ligacao) => (
            <textarea
              {...ligacao}
              className="o-textarea"
              rows={3}
              value={escrito.mensagem}
              onChange={(e) => mudar({ mensagem: e.target.value })}
              onBlur={() => sair("mensagem")}
            />
          )}
        </CampoDoFormulario>

        <div className={`o-field${erroDe("pediu") ? " is-error" : ""}`}>
          <label className="o-choice">
            <input
              type="checkbox"
              checked={pediu}
              aria-invalid={erroDe("pediu") ? true : undefined}
              aria-describedby={erroDe("pediu") ? `${id}-pediu-erro` : undefined}
              onChange={(e) => { setPediu(e.target.checked); setRazao(null); }}
            />
            <span className="o-choice__box" />
            <span className="o-choice__text">
              <span>A pessoa pediu para ser contactada</span>
              <span className="o-choice__desc">
                É o fundamento para guardar os dados dela: responder ao que pediu. Sem o consentimento do formulário,
                guardam-se {DIAS_SEM_CONSENTIMENTO} dias desde o último contacto dela; na ficha, "Enviar a ligação do
                formulário" deixa-a escolher receber outros quartos durante 12 meses.
              </span>
            </span>
          </label>
          {erroDe("pediu") && <ErroDoCampo id={`${id}-pediu-erro`}>{erroDe("pediu")}</ErroDoCampo>}
        </div>

        <div ref={aRazao} role="status">{razao && <Nota tom="alerta">{razao}</Nota>}</div>
      </div>
    </Folha>
  );
}
