import { useId, useRef, useState } from "react";
import { Folha } from "./Folha";
import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { CampoDoFormulario } from "./CampoDoFormulario";
import { Linhas } from "./Fichas";
import type { Linha } from "./Fichas";
import { Nota } from "./Nota";
import { euros } from "../lib/formato";
import type { Contrato } from "../dados/seed";
import { chegouAVigorar, fimEfectivo } from "../dados/seed";
import type { LinhaDeContrato } from "../gestao/dados";
import { nomesDosTitulares } from "../gestao/contratos";
import { dia } from "../gestao/quartos";
import {
  errosDaRenovacao, novoTermoProposto, prazoDaComunicacao, problemaDaComunicacao,
} from "../gestao/alertasLegais";
import type { CampoDaRenovacao } from "../gestao/alertasLegais";
import { caucaoPassaParaARenovacao } from "../contratos/caucao";
import { duracaoEmMeses, eDia, somarDias } from "../contratos/cessacao";
import type { TextosDoContrato } from "../contratos/cessacao";
import {
  mudarRenovacaoAutomatica, novoIdDaRenovacao, registarComunicacaoAsFinancas, registarRenovacao, renovacaoGravada,
  terminarContrato,
} from "../contratos/terminar";
import { lerContratos, recarregarContratos } from "../contratos/loja";

/* As folhas dos alertas legais, na ficha do contrato (caderno
   `docs/cadernos/2026-10-28-alertas-legais.md`, decisões 2 e 6): registar a
   renovação por aditamento, marcar a comunicação às Finanças, mudar a renovação
   automática e registar que um contrato expirado cessou.

   Cada uma é uma `Folha` de um passo, com as peças das folhas da caução: o
   painel branco do que já se sabe, os campos com a dica e o erro no sítio
   deles, o Cancelar em madeira e a acção num `BotaoDeGuardar`. As regras são as
   de `gestao/alertasLegais.ts`, com as frases da base, que as confere outra vez
   ao gravar; uma recusa dela fica dentro da folha, numa nota de alerta. Nenhuma
   se fecha sem dizer o que fez: a ficha mostra a frase (`OQueSeFez`) no cartão
   de onde a folha se abriu. */

/** O subtítulo das folhas: onde, e com quem. O mesmo das folhas da caução. */
const subtituloDe = (linha: LinhaDeContrato) =>
  `${linha.unidade.nome} · ${linha.casa.nome} · ${nomesDosTitulares(linha.titulares)}`;

/* Guardar com um campo por acertar não guarda: mostra os erros e leva o foco ao
   primeiro, depois de o React os desenhar. */
function focarOPrimeiroErro(corpo: HTMLElement | null) {
  requestAnimationFrame(() => corpo?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
}

/** O rodapé de uma folha de um passo: o Cancelar em madeira e a acção. */
function Rodape({ aoFechar, aoGuardar, rotulo }: {
  aoFechar: () => void;
  aoGuardar: () => Promise<void>;
  rotulo: string;
}) {
  return (
    <>
      <button type="button" className="o-btn marcar__voltar" onClick={aoFechar}>Cancelar</button>
      <BotaoDeGuardar className="o-btn o-btn--primary" aoCarregar={aoGuardar}>{rotulo}</BotaoDeGuardar>
    </>
  );
}

/** Um campo de data. */
function CampoDeDia({ id, rotulo, valor, erro, dica, min, max, aoMudar, aoSair }: {
  id: string;
  rotulo: string;
  valor: string;
  erro?: string;
  dica?: string;
  min?: string;
  max?: string;
  aoMudar: (v: string) => void;
  aoSair: () => void;
}) {
  return (
    <CampoDoFormulario id={id} rotulo={rotulo} erro={erro} dica={dica}>
      {(ligacao) => (
        <input
          {...ligacao}
          className="o-input"
          type="date"
          min={min}
          max={max}
          value={valor}
          onChange={(e) => aoMudar(e.target.value)}
          onBlur={aoSair}
        />
      )}
    </CampoDoFormulario>
  );
}

/** Duas escolhas, uma por linha, com a caixa redonda da biblioteca: o desenho
 *  das opções da folha da casa e das formas de terminar. */
function DuasEscolhas<T extends string>({ nome, legenda, opcoes, escolhida, aoEscolher }: {
  nome: string;
  legenda: string;
  opcoes: readonly { id: T; nome: string; descricao: string }[];
  escolhida: T;
  aoEscolher: (id: T) => void;
}) {
  return (
    <fieldset className="folha-da-casa__opcoes">
      <legend className="o-field__label">{legenda}</legend>
      {opcoes.map((o) => (
        <label key={o.id} className="o-choice o-choice--radio folha-da-casa__opcao">
          <input type="radio" name={nome} checked={escolhida === o.id} onChange={() => aoEscolher(o.id)} />
          <span className="o-choice__box" />
          <span className="o-choice__text">
            <span>{o.nome}</span>
            <span className="o-choice__desc">{o.descricao}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

/* --- Registar a renovação por aditamento -------------------------------------------- */

/** O que acontece à caução na renovação por aditamento, que tem a mesma caução
 *  do contrato que continua: passa pela regra de sempre
 *  (`caucaoPassaParaARenovacao`, a mesma da base), e quando não passa diz-se
 *  porquê e o que fazer. */
function fraseDaCaucao(c: Contrato): string {
  if (caucaoPassaParaARenovacao(c, c.caucao)) {
    return `A caução de ${euros(c.caucao)} passa para a renovação, no dia em que ela começa: nenhum dinheiro entra `
      + "nem sai.";
  }
  if (Math.round(c.caucao * 100) === 0) return "O contrato não tem caução, e a renovação também não.";
  if (c.liquidacao || c.caucaoDevolvida) {
    return `A caução deste contrato já foi liquidada ou devolvida, e não passa: a da renovação, de ${euros(c.caucao)}, `
      + "regista-se recebida na ficha dela quando entrar.";
  }
  return "A caução deste contrato não está registada como recebida, e assim não passa para a renovação. Se já "
    + "entrou, registe-a primeiro na caução deste contrato, e a renovação a seguir.";
}

/** "Registar renovação": o aditamento de renovação que se assinou fora da app
 *  (decisão 2 do caderno). Pede o dia em que se assinou, hoje por omissão, e a
 *  nova data de termo, proposta um ano depois do prazo de agora
 *  (`novoTermoProposto`), e diz antes o que a base vai fazer: um contrato novo
 *  que continua este, com a mesma unidade, os mesmos titulares e as mesmas
 *  condições, a começar no dia a seguir ao prazo; a caução a passar pela regra
 *  de sempre; nenhum documento a gerar, que o documento é este contrato e o
 *  aditamento; e o prazo da comunicação às Finanças que daí nasce.
 *
 *  **O id da renovação fixa-se ao abrir** (`novoIdDaRenovacao`): um "Registar"
 *  repetido depois de uma resposta perdida manda o mesmo, e a base aceita a
 *  repetição igual em vez de criar outra renovação.
 *
 *  Os erros de cada campo aparecem ao sair dele ou ao tentar registar; o que não
 *  depende do que se escreve (uma renovação que outro separador já registou, uma
 *  cessação) diz-se logo, numa nota de alerta. */
export function FolhaDaRenovacaoPorAditamento({ aberta, aoFechar, linha, contratos, hoje, aoRegistar }: {
  aberta: boolean;
  aoFechar: () => void;
  linha: LinhaDeContrato;
  /** Os contratos da organização, onde se procuram a renovação que já houver e
   *  a sobreposição a outro contrato da unidade. */
  contratos: readonly Contrato[];
  hoje: string;
  /** Gravado: a frase do que se fez, que a ficha mostra. */
  aoRegistar: (frase: string) => void;
}) {
  const id = useId();
  const corpo = useRef<HTMLDivElement>(null);
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [novoId, setNovoId] = useState("");
  const [aditamento, setAditamento] = useState("");
  const [novoFim, setNovoFim] = useState("");
  const [deixados, setDeixados] = useState<ReadonlySet<CampoDaRenovacao>>(new Set());
  const [tentou, setTentou] = useState(false);
  const [razao, setRazao] = useState<string | null>(null);
  /* O que a folha diz da caução, contado ao abrir: gravada a renovação, o
     contrato relido já traz a caução "passada", e a folha (ainda a guardar, ou a
     sair) dizia que ela não passava. */
  const [caucao, setCaucao] = useState({ frase: "", passa: false });
  const { contrato } = linha;

  /* Cada abertura começa do princípio, com um id novo. Arruma-se ao abrir, e
     não ao fechar, para a folha sair com o que mostrava. */
  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setCaucao({ frase: fraseDaCaucao(contrato), passa: caucaoPassaParaARenovacao(contrato, contrato.caucao) });
      setNovoId(novoIdDaRenovacao());
      /* Num contrato que se renova sozinho, o dia é o em que se renovou: o dia a
         seguir ao prazo, ou hoje, se ainda não chegou. */
      const seguinte = somarDias(contrato.fim, 1);
      setAditamento(contrato.renovaAutomaticamente && seguinte < hoje ? seguinte : hoje);
      setNovoFim(novoTermoProposto(contrato));
      setDeixados(new Set());
      setTentou(false);
      setRazao(null);
    }
  }

  const comeca = somarDias(contrato.fim, 1);
  /* Um contrato que se renova sozinho: não há aditamento nem alteração a
     comunicar às Finanças (`eRenovacaoAutomatica`), e a folha di-lo. */
  const sozinho = Boolean(contrato.renovaAutomaticamente);
  /* A renovação desta folha não conta como "a que já há": gravada, entra nos
     contratos antes de a folha fechar (e enquanto sai), e a folha dizia que
     falhou ou que se sobrepunha a si própria. */
  const erros = errosDaRenovacao(contrato, aditamento, novoFim, hoje, contratos.filter((c) => c.id !== novoId));
  const mostrar = (campo: CampoDaRenovacao) => (tentou || deixados.has(campo) ? erros[campo] : undefined);
  const deixar = (campo: CampoDaRenovacao) => setDeixados((d) => (d.has(campo) ? d : new Set(d).add(campo)));
  const meses = eDia(novoFim) && novoFim > contrato.fim ? duracaoEmMeses({ inicio: comeca, fim: novoFim }) : null;
  const prazo = eDia(aditamento) && !erros.aditamento ? prazoDaComunicacao(aditamento) : null;

  async function registar() {
    const feitoAqui = () => {
      aoFechar();
      aoRegistar(`Renovação registada, de ${dia(comeca)} a ${dia(novoFim)}${caucao.passa ? ", com a caução" : ""}.`
        + (sozinho
          ? ""
          : ` Comunique-a às Finanças até ${dia(prazoDaComunicacao(aditamento))}, e marque-o na ficha da renovação.`));
    };
    /* Um "Registar" cuja resposta se perdeu, e que a loja já trouxe depois: é
       esta renovação, e ficou. */
    if (renovacaoGravada(contrato.id, novoId, aditamento, novoFim)) {
      feitoAqui();
      return;
    }
    if (erros.contrato || erros.aditamento || erros.novoFim) {
      setTentou(true);
      focarOPrimeiroErro(corpo.current);
      return;
    }
    const feito = await registarRenovacao(contrato.id, novoId, aditamento, novoFim);
    if (!feito.ok) {
      setRazao(feito.razao);
      return;
    }
    feitoAqui();
  }

  const linhas: Linha[] = [
    { rotulo: "Prazo de agora", valor: dia(contrato.fim) },
    { rotulo: "Mensalidade", valor: euros(linha.mensalidade) },
    { rotulo: "Caução", valor: euros(contrato.caucao) },
  ];

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Registar renovação"
      subtitulo={subtituloDe(linha)}
      rodape={<Rodape aoFechar={aoFechar} aoGuardar={registar} rotulo="Registar renovação" />}
    >
      <div ref={corpo} className="terminar">
        <Linhas linhas={linhas} />
        {erros.contrato && <Nota tom="alerta">{erros.contrato}</Nota>}
        <CampoDeDia
          id={`${id}-aditamento`}
          rotulo={sozinho ? "Renovou-se a" : "Aditamento assinado a"}
          dica={sozinho
            ? "O contrato renova-se sozinho: o dia em que se renovou, normalmente o dia a seguir ao prazo."
            : "O dia em que o Senhorio e o inquilino assinaram o aditamento de renovação."}
          valor={aditamento}
          min={contrato.inicio}
          max={hoje}
          erro={mostrar("aditamento")}
          aoMudar={(v) => {
            setAditamento(v);
            setRazao(null);
          }}
          aoSair={() => deixar("aditamento")}
        />
        <CampoDeDia
          id={`${id}-fim`}
          rotulo="Nova data de termo"
          dica={`A renovação começa a ${dia(comeca)}, no dia a seguir ao prazo de agora${meses
            ? `, e dura ${meses === 12 ? "um ano" : meses === 1 ? "1 mês" : `${meses} meses`}`
            : ""}.`}
          valor={novoFim}
          min={comeca}
          erro={mostrar("novoFim")}
          aoMudar={(v) => {
            setNovoFim(v);
            setRazao(null);
          }}
          aoSair={() => deixar("novoFim")}
        />
        <section className="o-stack">
          <h3 className="o-overline">A seguir</h3>
          <ol className="novo-contrato__seguir">
            <li>
              A renovação entra nos Contratos, ligada a este{eDia(novoFim) && !erros.novoFim
                ? `, de ${dia(comeca)} a ${dia(novoFim)}`
                : ""}, com a mesma unidade, os mesmos titulares e as mesmas condições.
            </li>
            <li>{caucao.frase}</li>
            {sozinho ? (
              <li>
                Uma renovação automática faz-se pela cláusula do próprio contrato, e não é uma alteração: não há nada a
                comunicar às Finanças, e os alertas legais não a lembram.
              </li>
            ) : (
              <li>
                {prazo
                  ? `Comunique a alteração às Finanças até ${dia(prazo)}`
                  : "Comunique a alteração às Finanças até ao fim do mês seguinte ao do aditamento"}
                {": Portal das Finanças > Contratos > Comunicar Alteração, com a nova data de termo. Os alertas legais "
                  + "lembram-no até se marcar a comunicação na ficha da renovação."}
              </li>
            )}
          </ol>
        </section>
        <Nota>
          {sozinho
            ? "Não há documento a gerar: o contrato continua a ser este, renovado pela cláusula dele, até à nova data "
              + "de termo."
            : "Não há documento a gerar: o contrato continua a ser este, com a nova data de termo que o aditamento "
              + "escreve, assinado fora da app."}
        </Nota>
        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
    </Folha>
  );
}

/* --- A comunicação às Finanças ------------------------------------------------------ */

type EstadoDaComunicacao = "comunicado" | "porComunicar";

/** "Marcar como comunicado à AT", ou mudar o dia: o dia em que o Senhorio
 *  comunicou o contrato às Finanças, ou, numa renovação por aditamento, a
 *  alteração da data de termo. Hoje por omissão, ou o que já está. É o que
 *  fecha os alertas da comunicação.
 *
 *  Numa já comunicada, a folha deixa também dizer que ainda não foi ("Ainda não
 *  foi comunicado"), que tira o dia e faz o contrato voltar a estar por
 *  comunicar (`registarComunicacaoAsFinancas` com `null`).
 *
 *  A app não comunica nada: a folha diz o caminho no Portal das Finanças, e
 *  guarda só o dia. */
export function FolhaDaComunicacaoAsFinancas({ aberta, aoFechar, linha, hoje, aoGuardar }: {
  aberta: boolean;
  aoFechar: () => void;
  linha: LinhaDeContrato;
  hoje: string;
  /** Gravado: a frase do que se fez, que a ficha mostra. */
  aoGuardar: (frase: string) => void;
}) {
  const id = useId();
  const corpo = useRef<HTMLDivElement>(null);
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [estado, setEstado] = useState<EstadoDaComunicacao>("comunicado");
  const [escrito, setEscrito] = useState("");
  const [deixou, setDeixou] = useState(false);
  const [tentou, setTentou] = useState(false);
  const [razao, setRazao] = useState<string | null>(null);
  const [jaAoAbrir, setJaAoAbrir] = useState<string | undefined>(undefined);
  const { contrato } = linha;
  const ja = contrato.comunicadoAsFinancas;
  const alteracao = Boolean(contrato.aditamentoEm);

  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setJaAoAbrir(ja);
      setEstado("comunicado");
      setEscrito(ja ?? hoje);
      setDeixou(false);
      setTentou(false);
      setRazao(null);
    }
  }

  const erro = estado === "comunicado" ? problemaDaComunicacao(contrato, escrito, hoje) : null;
  const prazo = prazoDaComunicacao(contrato.aditamentoEm ?? contrato.inicio);
  const oQue = alteracao ? "A renovação" : "O contrato";

  async function guardar() {
    if (erro) {
      setTentou(true);
      focarOPrimeiroErro(corpo.current);
      return;
    }
    const oDia = estado === "comunicado" ? escrito : null;
    /* Sem mudança, não se grava nada. */
    if ((oDia ?? undefined) === ja) {
      aoFechar();
      return;
    }
    const feito = await registarComunicacaoAsFinancas(contrato.id, oDia);
    if (!feito.ok) {
      setRazao(feito.razao);
      return;
    }
    /* "O alerta fecha-se" só quando o havia: a folha abre-se também pelas
       Condições, num contrato por começar, terminado ou que não chegou a
       vigorar, que não têm o alerta (a regra de `contarAlertas`). */
    const haviaAlerta = chegouAVigorar(contrato)
      && (alteracao || (contrato.inicio <= hoje && hoje <= fimEfectivo(contrato)));
    aoFechar();
    aoGuardar(oDia === null
      ? `${oQue} volta a estar por comunicar às Finanças.`
      : ja
        ? `O dia da comunicação às Finanças passou a ${dia(oDia)}.`
        : `Comunicação às Finanças marcada a ${dia(oDia)}${haviaAlerta ? ": o alerta fecha-se" : ""}.`);
  }

  const linhas: Linha[] = [
    { rotulo: "Comunica-se", valor: alteracao ? "A alteração da data de termo" : "O contrato" },
    ...(alteracao ? [{ rotulo: "Nova data de termo", valor: dia(contrato.fim) }] : []),
    { rotulo: "Prazo", valor: dia(prazo) },
  ];

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo={jaAoAbrir ? "Comunicação às Finanças" : "Marcar como comunicado à AT"}
      subtitulo={subtituloDe(linha)}
      rodape={
        <Rodape aoFechar={aoFechar} aoGuardar={guardar} rotulo={jaAoAbrir ? "Guardar" : "Marcar como comunicado"} />
      }
    >
      <div ref={corpo} className="terminar">
        <Linhas linhas={linhas} />
        {/* O título, o botão e as escolhas ficam como a folha abriu: gravado o
            dia, ela sai sem mudar de forma enquanto fecha. */}
        {jaAoAbrir && (
          <DuasEscolhas<EstadoDaComunicacao>
            nome={`${id}-estado`}
            legenda="A comunicação"
            opcoes={[
              { id: "comunicado", nome: "Foi comunicado", descricao: "No dia que escrever a seguir." },
              {
                id: "porComunicar",
                nome: "Ainda não foi comunicado",
                descricao: `O dia sai, e ${oQue.toLowerCase()} volta a estar por comunicar.`,
              },
            ]}
            escolhida={estado}
            aoEscolher={(e) => {
              setEstado(e);
              setRazao(null);
            }}
          />
        )}
        {estado === "comunicado" && (
          <CampoDeDia
            id={`${id}-dia`}
            rotulo="Comunicado a"
            dica={alteracao
              ? "O dia em que se comunicou a alteração no Portal das Finanças."
              : "O dia em que se registou o contrato no Portal das Finanças."}
            valor={escrito}
            min={contrato.aditamentoEm ?? contrato.celebradoEm}
            max={hoje}
            erro={tentou || deixou ? erro ?? undefined : undefined}
            aoMudar={(v) => {
              setEscrito(v);
              setRazao(null);
            }}
            aoSair={() => setDeixou(true)}
          />
        )}
        <Nota>
          {alteracao
            ? `No Portal das Finanças: Contratos > Comunicar Alteração, com a nova data de termo ${dia(contrato.fim)}. `
            : "No Portal das Finanças: Contratos > Registar Contrato. "}
          A app não comunica nada: guarda o dia, que é o que fecha o alerta.
        </Nota>
        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
    </Folha>
  );
}

/* --- A renovação automática ---------------------------------------------------------- */

type Renova = "nao" | "sim";

/** "Renovação automática": se o contrato diz que se renova sozinho no termo,
 *  como alguns contratos de fora dizem. Com ela, calam-se os alertas da
 *  renovação (decidir e expirado); **a app não renova nada**, e o contrato
 *  continua a acabar no termo, que a folha diz. Num contrato escrito com os
 *  modelos da Hooses, que afastam a renovação automática, a escolha "sim" leva
 *  um aviso com as cláusulas. */
export function FolhaDaRenovacaoAutomatica({ aberta, aoFechar, linha, textos, aoGuardar }: {
  aberta: boolean;
  aoFechar: () => void;
  linha: LinhaDeContrato;
  /** De que textos se escreveu o contrato, para o aviso dos modelos da Hooses. */
  textos: TextosDoContrato;
  /** Gravado: a frase do que se fez, que a ficha mostra. */
  aoGuardar: (frase: string) => void;
}) {
  const id = useId();
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [escolha, setEscolha] = useState<Renova>("nao");
  const [razao, setRazao] = useState<string | null>(null);
  const { contrato } = linha;
  const agora: Renova = contrato.renovaAutomaticamente ? "sim" : "nao";

  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setEscolha(agora);
      setRazao(null);
    }
  }

  async function guardar() {
    if (escolha === agora) {
      aoFechar();
      return;
    }
    const feito = await mudarRenovacaoAutomatica(contrato.id, escolha === "sim");
    if (!feito.ok) {
      setRazao(feito.razao);
      return;
    }
    aoFechar();
    aoGuardar(escolha === "sim"
      ? "O contrato passou a renovar-se automaticamente: os alertas da renovação calam-se."
      : "O contrato deixou de se renovar automaticamente: os alertas da renovação voltam a contar.");
  }

  const daHooses = textos.contratoDaHooses && !textos.importado;

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Renovação automática"
      subtitulo={subtituloDe(linha)}
      rodape={<Rodape aoFechar={aoFechar} aoGuardar={guardar} rotulo="Guardar" />}
    >
      <div className="terminar">
        <DuasEscolhas<Renova>
          nome={`${id}-renova`}
          legenda="No termo, o contrato"
          opcoes={[
            {
              id: "nao",
              nome: "Não se renova sozinho",
              descricao: "Decide-se se renova, e os alertas legais lembram-no: a 60 dias do termo, e depois dele se "
                + "nada se registar.",
            },
            {
              id: "sim",
              nome: "Renova-se automaticamente",
              descricao: "O contrato diz que se renova no termo, sem aditamento. Os alertas da renovação calam-se.",
            },
          ]}
          escolhida={escolha}
          aoEscolher={(e) => {
            setEscolha(e);
            setRazao(null);
          }}
        />
        {escolha === "sim" && daHooses && (
          <Nota tom="aviso">
            Este contrato escreveu-se com o modelo da Hooses, que diz que não se renova sozinho
            ({textos.tipo === "quarto" ? "2.3 e 2.4" : "2.2"}). Confirme no papel antes de mudar.
          </Nota>
        )}
        <Nota>
          A app não renova nada: com ou sem esta escolha, o contrato acaba a {dia(fimEfectivo(contrato))}, e uma
          renovação regista-se nesta ficha.
        </Nota>
        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
    </Folha>
  );
}

/* --- O contrato cessado ------------------------------------------------------------- */

/** "Contrato cessado", do alerta de um contrato que passou o termo sem decisão
 *  (decisão 6): a pergunta antes de registar que acabou no fim do prazo, sem
 *  renovação. É a caducidade de sempre, a mesma do "Não renovar"
 *  (`terminarContrato` com o efeito no termo), que a base aceita depois do
 *  termo; numa folha curta, e não na de terminar, porque já não há nada a
 *  escolher: a forma e o dia são esses. O dia já passou, e por isso a cessação
 *  não se desfaz depois, que a folha diz. */
export function FolhaDoContratoCessado({ aberta, aoFechar, linha, aoRegistar }: {
  aberta: boolean;
  aoFechar: () => void;
  linha: LinhaDeContrato;
  /** Gravado: a frase do que se fez, que a ficha mostra. */
  aoRegistar: (frase: string) => void;
}) {
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [razao, setRazao] = useState<string | null>(null);
  const { contrato } = linha;
  const varios = linha.titulares.length > 1;

  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) setRazao(null);
  }

  async function registar() {
    const feito = await terminarContrato(contrato.id, { forma: "caducidade", efeitoEm: contrato.fim });
    if (!feito.ok) {
      /* A base pode ter gravado e a resposta ter-se perdido: repetido, recusava
         com "desfaça-a primeiro", que aqui não se pode. Lê-se a loja outra vez
         (também depois de uma recusa, para a ficha mostrar a cessação e tirar o
         alerta), e com a caducidade lá, ficou. */
      await recarregarContratos();
      const agora = lerContratos().contratos.find((c) => c.id === contrato.id);
      if (agora?.terminaEm === contrato.fim && agora.cessacao?.forma === "caducidade") {
        aoFechar();
        aoRegistar(`Registado: o contrato acabou a ${dia(contrato.fim)}, sem renovação.`);
        return;
      }
      setRazao(feito.razao);
      return;
    }
    aoFechar();
    const reservas = feito.canceladas === 0
      ? ""
      : feito.canceladas === 1
        ? " Uma reserva dos titulares cancelou-se."
        : ` ${feito.canceladas} reservas dos titulares cancelaram-se.`;
    aoRegistar(`Registado: o contrato acabou a ${dia(contrato.fim)}, sem renovação.${reservas}`);
  }

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Registar o contrato como cessado?"
      subtitulo={subtituloDe(linha)}
      rodape={<Rodape aoFechar={aoFechar} aoGuardar={registar} rotulo="Registar a cessação" />}
    >
      <div className="o-stack">
        <p className="o-body">
          Fica registado que o contrato de {nomesDosTitulares(linha.titulares)} acabou no fim do prazo, a{" "}
          {dia(contrato.fim)}, e não se renovou. O alerta fecha-se, e o que falta acertar, a saída e a caução, segue
          nesta ficha.
        </p>
        <p className="o-body">
          As reservas que {varios ? "os titulares tenham" : "o titular tenha"} marcado nesta casa para depois desse dia
          cancelam-se, com o motivo à vista. O dia já passou: depois de registada, a cessação não se desfaz.
        </p>
        <Nota>Se o inquilino continua na casa com um aditamento assinado, registe antes a renovação.</Nota>
        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
    </Folha>
  );
}
