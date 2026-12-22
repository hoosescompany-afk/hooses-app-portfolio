import { useId } from "react";
import type { HTMLInputTypeAttribute, ReactNode } from "react";
import { CampoDoFormulario } from "./CampoDoFormulario";
import { Nota } from "./Nota";
import { euros } from "../lib/formato";
import type { ContaDaRenda, TipoDeUnidade } from "../dados/seed";
import type { DadosDaCasa } from "../casas/operacoes";
import { CAMAS_DO_QUARTO, CASAS_DE_BANHO_DO_QUARTO, EXTERIORES_DO_QUARTO } from "../gestao/quartos";
import { ESTADOS_CIVIS, TIPOS_DE_DOCUMENTO, comMaiuscula } from "../contratacao/formularioDoConvite";
import { REGIMES_DE_BENS, eCasado, mostraOConjuge, perguntaPeloConjuge, totalDoPrecoEscrito } from "./escritaDaCasa";
import type {
  AtributosEscritos, CampoDoPreco, DocumentoEscrito, PrecoEscrito, ProprietarioEscrito,
} from "./escritaDaCasa";

/** Os campos da casa configurável, em grupos: os dados da casa, o preço de uma
 *  unidade, os atributos de um quarto, um proprietário e a conta da renda
 *  (caderno `2026-10-07-casa-configuravel.md`, secções 2 e 3).
 *
 *  São os das folhas de edição da ficha da casa (`FolhasDaCasa.tsx`) e servem
 *  também os passos do "Nova casa": os mesmos campos, as mesmas palavras, os
 *  mesmos erros. Cada grupo só desenha — o que se escreveu chega de fora, e
 *  cada letra volta por `aoMudar` —, e os erros chegam já decididos (`erroDe`,
 *  de `useErrosAMostrar`): quem os mostra, e quando, é a folha.
 *
 *  Os campos são os da biblioteca pelo `CampoDoFormulario` — a etiqueta, a dica
 *  e o erro ligados ao campo —, com as regras do `casca.css`: a 16 no
 *  telemóvel, para o Safari não ampliar a página. Sem preenchimento automático
 *  onde não há um certo: é o gestor a escrever os dados de outra pessoa, e o
 *  browser oferecia-lhe os dele. */

/** O que todos os grupos recebem para os erros: o de cada campo, já decidido
 *  se é de mostrar, e o aviso de que se saiu de um. */
type LigacaoDosErros = {
  erroDe: (campo: string) => string | undefined;
  aoSair: (campo: string) => void;
};

/* --- Os campos soltos ------------------------------------------------------------ */

/** Um campo de escrever, com a etiqueta, a dica, o erro e, quando o valor tem
 *  unidade, a unidade dentro do campo à direita ("€", "m²"), como nas
 *  condições do contrato. */
export function CampoDeTexto({
  id, rotulo, dica, erro, opcional, valor, aoMudar, aoSair, tipo = "text", modo, autoCapitalize, sufixo, min, max,
}: {
  id: string;
  rotulo: string;
  dica?: ReactNode;
  erro?: string;
  /** Escreve "opcional" na etiqueta (`CampoDoFormulario`). */
  opcional?: boolean;
  valor: string;
  aoMudar: (valor: string) => void;
  aoSair: () => void;
  tipo?: HTMLInputTypeAttribute;
  modo?: "text" | "numeric" | "decimal" | "email" | "tel";
  autoCapitalize?: "none" | "words" | "characters" | "sentences";
  sufixo?: string;
  min?: string;
  max?: string;
}) {
  return (
    <CampoDoFormulario id={id} rotulo={rotulo} dica={dica} erro={erro} opcional={opcional}>
      {(ligacao) => {
        const caixa = (
          <input
            {...ligacao}
            className="o-input"
            type={tipo}
            inputMode={modo}
            autoComplete="off"
            autoCapitalize={autoCapitalize}
            spellCheck={false}
            min={min}
            max={max}
            value={valor}
            onChange={(e) => aoMudar(e.target.value)}
            onBlur={aoSair}
          />
        );
        if (!sufixo) return caixa;
        return (
          <span className="o-input-group o-input-group--trail">
            {caixa}
            <span className="o-input-group__trail condicoes__sufixo" aria-hidden="true">{sufixo}</span>
          </span>
        );
      }}
    </CampoDoFormulario>
  );
}

/** Uma escolha numa lista que abre. A primeira opção, sem valor, é a de quem
 *  ainda não respondeu — "Por preencher", nos campos que podem ficar por
 *  responder —, e um valor guardado que a lista não tenha entra como opção, em
 *  vez de o campo fingir que está vazio. */
export function CampoDeEscolha<T extends string>({
  id, rotulo, dica, erro, opcional, valor, opcoes, vazio = "Por preencher", aoMudar, aoSair,
}: {
  id: string;
  rotulo: string;
  dica?: ReactNode;
  erro?: string;
  opcional?: boolean;
  valor: T | "";
  opcoes: readonly { id: T; nome: string }[];
  /** O que diz a opção sem valor. */
  vazio?: string;
  aoMudar: (valor: T | "") => void;
  aoSair: () => void;
}) {
  const todas = valor && !opcoes.some((o) => o.id === valor) ? [{ id: valor, nome: comMaiuscula(valor) }, ...opcoes] : opcoes;
  return (
    <CampoDoFormulario id={id} rotulo={rotulo} dica={dica} erro={erro} opcional={opcional}>
      {(ligacao) => (
        <span className="o-select-wrap">
          <select
            {...ligacao}
            className="o-select"
            autoComplete="off"
            value={valor}
            onChange={(e) => aoMudar(e.target.value as T | "")}
            onBlur={aoSair}
          >
            <option value="">{vazio}</option>
            {todas.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
          </select>
        </span>
      )}
    </CampoDoFormulario>
  );
}

/* --- A casa ------------------------------------------------------------------------ */

/** Os dados da casa: o nome, a morada, o código postal e a localidade, o
 *  concelho e o distrito, e a tipologia. O código postal e a localidade lado a
 *  lado, como se escrevem num envelope; o concelho e o distrito também, que
 *  são a mesma pergunta — onde fica — a outra escala. */
export function CamposDosDadosDaCasa({ escritos, aoMudar, erroDe, aoSair }: {
  escritos: DadosDaCasa;
  aoMudar: (campo: keyof DadosDaCasa, valor: string) => void;
} & LigacaoDosErros) {
  const id = useId();
  const campo = (c: keyof DadosDaCasa, rotulo: string, dica?: ReactNode, extra: {
    modo?: "numeric" | "text";
    autoCapitalize?: "words" | "characters";
  } = {}) => (
    <CampoDeTexto
      id={`${id}-${c}`}
      rotulo={rotulo}
      dica={dica}
      erro={erroDe(c)}
      valor={escritos[c]}
      aoMudar={(v) => aoMudar(c, v)}
      aoSair={() => aoSair(c)}
      modo={extra.modo}
      autoCapitalize={extra.autoCapitalize}
    />
  );
  return (
    <>
      {campo("nome", "Nome", "O que aparece em toda a app, como Barreiro T4.", { autoCapitalize: "words" })}
      {campo("morada", "Morada", "A rua, o número e o andar ou a fração.")}
      <div className="condicoes__par">
        {campo("codigoPostal", "Código postal", "Como 2830-000.", { modo: "numeric" })}
        {campo("localidade", "Localidade", undefined, { autoCapitalize: "words" })}
      </div>
      <div className="condicoes__par">
        {campo("concelho", "Concelho", undefined, { autoCapitalize: "words" })}
        {campo("distrito", "Distrito", undefined, { autoCapitalize: "words" })}
      </div>
      {campo("tipologia", "Tipologia", "Como na caderneta: T2, T3, T3+1.", { autoCapitalize: "characters" })}
    </>
  );
}

/* --- O preço ----------------------------------------------------------------------- */

/** O preço que uma unidade pede: num quarto, as três rubricas da cláusula
 *  terceira numa fila, com o total por baixo, e uma nota de que a provisão é o
 *  plafond (caderno das contas do excedente, decisão 1); numa casa inteira, só
 *  a renda — a água e a luz estão em nome de quem lá mora, e
 *  os modelos de casa inteira não escrevem as outras duas.
 *
 *  É o grupo da mensalidade das condições do contrato (`CamposDasCondicoes`),
 *  com as mesmas peças: o preço pedido aqui é o que o "Novo contrato" propõe. */
export function CamposDoPreco({ escrito, aoMudar, erroDe, aoSair, tipo, legenda = "Preço pedido" }: {
  escrito: PrecoEscrito;
  aoMudar: (campo: CampoDoPreco, valor: string) => void;
  tipo: TipoDeUnidade;
  /** A etiqueta do grupo. */
  legenda?: string;
} & LigacaoDosErros) {
  const id = useId();
  const campo = (c: CampoDoPreco, rotulo: string, dica?: ReactNode) => (
    <CampoDeTexto
      id={`${id}-${c}`}
      rotulo={rotulo}
      dica={dica}
      erro={erroDe(c)}
      valor={escrito[c]}
      aoMudar={(v) => aoMudar(c, v)}
      aoSair={() => aoSair(c)}
      modo="decimal"
      sufixo="€"
    />
  );
  const total = totalDoPrecoEscrito(escrito);
  return (
    <fieldset className="condicoes__grupo">
      <legend className="o-field__label">{legenda}</legend>
      <div className={tipo === "casa" ? "condicoes__rubricas condicoes__rubricas--uma" : "condicoes__rubricas"}>
        {campo("rendaHabitacional", "Renda")}
        {tipo === "quarto" && campo("provisaoDeConsumos", "Consumos")}
        {tipo === "quarto" && campo("taxaDeServicos", "Serviços")}
      </div>
      {tipo === "quarto" && (
        <>
          <p className="condicoes__total">
            <span>Total mensal</span>
            <span className="condicoes__valor">{total !== undefined ? euros(total) : "Por acertar"}</span>
          </p>
          <Nota>
            A provisão de consumos é o plafond do quarto: o que a casa gastar acima da soma das provisões de quem lá
            mora, cada uma pelos dias em que lá morou no mês, reparte-se por todos, e acerta-se à parte.
          </Nota>
        </>
      )}
    </fieldset>
  );
}

/* --- Os atributos do quarto -------------------------------------------------------- */

const MOBILIA = [
  { id: "sim", nome: "Mobilado" },
  { id: "nao", nome: "Sem mobília" },
] as const;

/** A área, a casa de banho, a cama, o exterior e a mobília, com as palavras de
 *  `gestao/quartos.ts`, as mesmas da ficha. Todos podem ficar por preencher —
 *  chegam quando alguém vai ver o quarto com uma fita métrica —, e a ficha diz
 *  o que falta. As escolhas são listas que abrem, e não opções à vista: são
 *  quatro perguntas de duas ou três respostas, mais a de quem ainda não sabe, e
 *  à vista enchiam a folha. */
export function CamposDosAtributos({ escritos, aoMudar, erroDe, aoSair }: {
  escritos: AtributosEscritos;
  aoMudar: <K extends keyof AtributosEscritos>(campo: K, valor: AtributosEscritos[K]) => void;
} & LigacaoDosErros) {
  const id = useId();
  return (
    <fieldset className="folha-da-casa__grupo">
      <legend className="o-overline">O quarto</legend>
      <div className="condicoes__par">
        <CampoDeTexto
          id={`${id}-area`}
          rotulo="Área"
          erro={erroDe("area")}
          valor={escritos.area}
          aoMudar={(v) => aoMudar("area", v)}
          aoSair={() => aoSair("area")}
          modo="decimal"
          sufixo="m²"
        />
        <CampoDeEscolha
          id={`${id}-casa-de-banho`}
          rotulo="Casa de banho"
          valor={escritos.casaDeBanho}
          opcoes={CASAS_DE_BANHO_DO_QUARTO}
          aoMudar={(v) => aoMudar("casaDeBanho", v)}
          aoSair={() => aoSair("casaDeBanho")}
        />
        <CampoDeEscolha
          id={`${id}-cama`}
          rotulo="Cama"
          valor={escritos.cama}
          opcoes={CAMAS_DO_QUARTO}
          aoMudar={(v) => aoMudar("cama", v)}
          aoSair={() => aoSair("cama")}
        />
        <CampoDeEscolha
          id={`${id}-mobilia`}
          rotulo="Mobília"
          valor={escritos.mobilado}
          opcoes={MOBILIA}
          aoMudar={(v) => aoMudar("mobilado", v)}
          aoSair={() => aoSair("mobilado")}
        />
      </div>
      <CampoDeEscolha
        id={`${id}-exterior`}
        rotulo="Varanda ou janela para a rua"
        valor={escritos.exterior}
        opcoes={EXTERIORES_DO_QUARTO}
        aoMudar={(v) => aoMudar("exterior", v)}
        aoSair={() => aoSair("exterior")}
      />
      <Nota>Podem ficar por preencher: a ficha do quarto diz o que falta.</Nota>
    </fieldset>
  );
}

/* --- O proprietário ---------------------------------------------------------------- */

const OPCOES_DO_ESTADO_CIVIL = ESTADOS_CIVIS.map((e) => ({ id: e, nome: comMaiuscula(e) }));
const OPCOES_DO_REGIME = REGIMES_DE_BENS.map((r) => ({ id: r, nome: comMaiuscula(r) }));
const OPCOES_DO_DOCUMENTO = TIPOS_DE_DOCUMENTO.map((t) => ({ id: t, nome: t }));

/** Um proprietário, pelos blocos em que o contrato o escreve: quem é e como se
 *  contacta, a identificação, o documento e, quando é casado num regime que
 *  não a separação de bens, o cônjuge que consente.
 *
 *  **Só o nome, o email e o telemóvel são obrigatórios**, como num inquilino: o
 *  proprietário entra muitas vezes antes de alguém ter o cartão de cidadão dele
 *  à frente. Os outros levam "opcional" na etiqueta, como no "Nova casa", e a
 *  nota por baixo dos três obrigatórios diz o que o "opcional" não diz: que o
 *  contrato os pede, e que o que faltar fica "Por preencher" e trava a
 *  assinatura. O cônjuge que consente, quando o há, vai inteiro.
 *
 *  O estado civil é o da lista do convite, e, sendo casado, o regime de bens à
 *  parte, que o contrato junta numa frase ("casado sob o regime da comunhão de
 *  adquiridos"): é o regime que decide se o cônjuge tem de consentir (CC, art.
 *  1682.º-A). O cônjuge que também é dono não consente — entra como
 *  proprietário e assina como Senhorio —, e a caixa di-lo. */
export function CamposDoProprietario({ escrito, aoMudar, erroDe, aoSair }: {
  escrito: ProprietarioEscrito;
  aoMudar: (mudanca: Partial<ProprietarioEscrito>) => void;
} & LigacaoDosErros) {
  const id = useId();
  /* Só o nome, o email e o telemóvel são obrigatórios: os outros dizem-no na
     etiqueta, como no "Nova casa". */
  const opcional = (c: string) => !["nome", "email", "telemovel"].includes(c);
  const campo = (
    c: "nome" | "email" | "telemovel" | "nif" | "naturalidade" | "dataNascimento" | "morada",
    rotulo: string,
    dica?: ReactNode,
    extra: { tipo?: HTMLInputTypeAttribute; modo?: "numeric" | "email" | "tel"; autoCapitalize?: "words" | "none" } = {},
  ) => (
    <CampoDeTexto
      id={`${id}-${c}`}
      rotulo={rotulo}
      dica={dica}
      erro={erroDe(c)}
      opcional={opcional(c)}
      valor={escrito[c]}
      aoMudar={(v) => aoMudar({ [c]: v } as Partial<ProprietarioEscrito>)}
      aoSair={() => aoSair(c)}
      tipo={extra.tipo}
      modo={extra.modo}
      autoCapitalize={extra.autoCapitalize}
    />
  );
  /* O bloco do cônjuge mostra-se quando o estado civil pergunta por ele, e
     também quando já há um cônjuge escrito que o estado civil deixou de pedir:
     escondido, guardar apagava-o sem ninguém o ver (`mostraOConjuge`). */
  const conjuge = mostraOConjuge(escrito);
  const conjugeSemPergunta = escrito.temConjuge && !perguntaPeloConjuge(escrito);

  return (
    <>
      <fieldset className="folha-da-casa__grupo">
        <legend className="o-overline">Contactos</legend>
        {campo("nome", "Nome completo", "Como está no documento de identificação.", { autoCapitalize: "words" })}
        {campo("email", "Email", "É para aqui que o contrato segue, para assinar.", {
          tipo: "email", modo: "email", autoCapitalize: "none",
        })}
        {campo("telemovel", "Telemóvel", "Com o indicativo do país, se não for português.", { tipo: "tel", modo: "tel" })}
        {/* Por baixo dos três que são obrigatórios, que é o que ela explica. */}
        <Nota>
          O nome, o email e o telemóvel bastam para guardar. O resto é o que o contrato pede: o que faltar fica por
          preencher, e o contrato não segue para assinatura sem ele.
        </Nota>
      </fieldset>

      <fieldset className="folha-da-casa__grupo">
        <legend className="o-overline">Identificação</legend>
        {campo("nif", "NIF", "O número de contribuinte, com nove algarismos.", { modo: "numeric" })}
        <div className="condicoes__par">
          <CampoDeEscolha
            id={`${id}-estado-civil`}
            rotulo="Estado civil"
            erro={erroDe("estadoCivil")}
            opcional
            valor={escrito.estadoCivil}
            opcoes={OPCOES_DO_ESTADO_CIVIL}
            aoMudar={(v) => aoMudar({ estadoCivil: v, ...(eCasado(v) ? {} : { regimeDeBens: "" }) })}
            aoSair={() => aoSair("estadoCivil")}
          />
          {eCasado(escrito.estadoCivil) && (
            <CampoDeEscolha
              id={`${id}-regime`}
              rotulo="Regime de bens"
              erro={erroDe("regimeDeBens")}
              valor={escrito.regimeDeBens}
              opcoes={OPCOES_DO_REGIME}
              vazio="Escolha"
              aoMudar={(v) => aoMudar({ regimeDeBens: v })}
              aoSair={() => aoSair("regimeDeBens")}
            />
          )}
        </div>
        <div className="condicoes__par">
          {campo("naturalidade", "Naturalidade", "A freguesia e o concelho, ou o país.", { autoCapitalize: "words" })}
          {campo("dataNascimento", "Data de nascimento", undefined, { tipo: "date" })}
        </div>
        {campo("morada", "Morada", "Completa, com o código postal: é para aqui que vão as cartas do contrato.")}
      </fieldset>

      <CamposDoDocumento
        prefixo="documento"
        titulo="Documento de identificação"
        escrito={escrito.documento}
        aoMudar={(documento) => aoMudar({ documento: { ...escrito.documento, ...documento } })}
        erroDe={erroDe}
        aoSair={aoSair}
      />

      {conjuge && (
        <fieldset className="folha-da-casa__grupo">
          <legend className="o-overline">Cônjuge</legend>
          <label className="o-choice">
            <input
              type="checkbox"
              checked={escrito.temConjuge}
              onChange={(e) => aoMudar({ temConjuge: e.target.checked })}
            />
            <span className="o-choice__box" />
            <span className="o-choice__text">
              <span>O cônjuge não é proprietário desta casa e tem de consentir</span>
              <span className="o-choice__desc">
                Casado neste regime, dar de arrendamento pede o consentimento do cônjuge, que entra no contrato. Se o
                cônjuge também é dono, acrescente-o como proprietário: assina como Senhorio.
              </span>
            </span>
          </label>
          {conjugeSemPergunta && (
            <Nota tom="aviso">
              O cônjuge só consente casado num regime que não a separação de bens. Acerte o estado civil, ou desmarque a
              caixa: desmarcada, o cônjuge sai dos dados deste proprietário e do contrato.
            </Nota>
          )}
          {escrito.temConjuge && (
            <>
              <CampoDeTexto
                id={`${id}-conjuge-nome`}
                rotulo="Nome do cônjuge"
                erro={erroDe("conjuge.nome")}
                valor={escrito.conjuge.nome}
                aoMudar={(v) => aoMudar({ conjuge: { ...escrito.conjuge, nome: v } })}
                aoSair={() => aoSair("conjuge.nome")}
                autoCapitalize="words"
              />
              <CampoDeTexto
                id={`${id}-conjuge-nif`}
                rotulo="NIF do cônjuge"
                erro={erroDe("conjuge.nif")}
                valor={escrito.conjuge.nif}
                aoMudar={(v) => aoMudar({ conjuge: { ...escrito.conjuge, nif: v } })}
                aoSair={() => aoSair("conjuge.nif")}
                modo="numeric"
              />
              <CamposDoDocumento
                prefixo="conjuge.documento"
                escrito={escrito.conjuge.documento}
                aoMudar={(documento) => aoMudar({
                  conjuge: { ...escrito.conjuge, documento: { ...escrito.conjuge.documento, ...documento } },
                })}
                erroDe={erroDe}
                aoSair={aoSair}
              />
            </>
          )}
        </fieldset>
      )}
    </>
  );
}

/** O documento de identificação: o tipo, o número e a validade. Com `titulo`,
 *  é um bloco à parte e opcional — o do proprietário —; sem ele, vive dentro
 *  de outro, e é obrigatório — o do cônjuge que consente. */
function CamposDoDocumento({ prefixo, titulo, escrito, aoMudar, erroDe, aoSair }: {
  prefixo: string;
  titulo?: string;
  escrito: DocumentoEscrito;
  aoMudar: (mudanca: Partial<DocumentoEscrito>) => void;
} & LigacaoDosErros) {
  const id = useId();
  const opcional = Boolean(titulo);
  const campos = (
    <>
      <CampoDeEscolha
        id={`${id}-tipo`}
        rotulo={titulo ? "Tipo" : "Documento do cônjuge"}
        opcional={opcional}
        erro={erroDe(`${prefixo}.tipo`)}
        valor={escrito.tipo}
        opcoes={OPCOES_DO_DOCUMENTO}
        aoMudar={(tipo) => aoMudar({ tipo })}
        aoSair={() => aoSair(`${prefixo}.tipo`)}
      />
      <div className="condicoes__par">
        <CampoDeTexto
          id={`${id}-numero`}
          rotulo="Número"
          erro={erroDe(`${prefixo}.numero`)}
          opcional={opcional}
          valor={escrito.numero}
          aoMudar={(numero) => aoMudar({ numero })}
          aoSair={() => aoSair(`${prefixo}.numero`)}
          autoCapitalize="characters"
        />
        <CampoDeTexto
          id={`${id}-validade`}
          rotulo="Válido até"
          erro={erroDe(`${prefixo}.validade`)}
          opcional={opcional}
          valor={escrito.validade}
          aoMudar={(validade) => aoMudar({ validade })}
          aoSair={() => aoSair(`${prefixo}.validade`)}
          tipo="date"
        />
      </div>
    </>
  );
  if (!titulo) return campos;
  return (
    <fieldset className="folha-da-casa__grupo">
      <legend className="o-overline">{titulo}</legend>
      {campos}
    </fieldset>
  );
}

/* --- A conta da renda -------------------------------------------------------------- */

/** A conta para onde a renda se transfere: o titular, como o banco o mostra, e
 *  o IBAN. Uma por casa, a do senhorio e nunca a da gestão. */
export function CamposDaConta({ escrita, aoMudar, erroDe, aoSair }: {
  escrita: ContaDaRenda;
  aoMudar: (campo: keyof ContaDaRenda, valor: string) => void;
} & LigacaoDosErros) {
  const id = useId();
  return (
    <>
      <CampoDeTexto
        id={`${id}-titular`}
        rotulo="Titular"
        dica="O nome que o banco mostra a quem transfere. Com vários proprietários, pode ser só um deles."
        erro={erroDe("titular")}
        valor={escrita.titular}
        aoMudar={(v) => aoMudar("titular", v)}
        aoSair={() => aoSair("titular")}
        autoCapitalize="words"
      />
      <CampoDeTexto
        id={`${id}-iban`}
        rotulo="IBAN"
        dica="Numa conta portuguesa, começa por PT50."
        erro={erroDe("iban")}
        valor={escrita.iban}
        aoMudar={(v) => aoMudar("iban", v)}
        aoSair={() => aoSair("iban")}
        autoCapitalize="characters"
      />
    </>
  );
}
