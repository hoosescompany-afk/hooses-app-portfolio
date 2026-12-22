import { useId, useRef, useState } from "react";
import { Folha } from "./Folha";
import { Nota } from "./Nota";
import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { CampoDoFormulario } from "./CampoDoFormulario";
import { EscolhaDaCasa } from "./EscolhaDaCasa";
import { CANAIS, NOMES_DOS_CANAIS, novoIdDaLigacao } from "../interessados/modelo";
import type { Canal, LigacaoDeInteresse } from "../interessados/modelo";
import { gravarLigacao, lerInteressados, recarregarInteressados } from "../interessados/loja";
import type { Casa } from "../dados/seed";
import "../app/folhas-da-casa.css";
import "../app/formularioDeInteresse.css";

/** O valor do menu das casas que quer dizer "nenhuma presa". Os ids das casas
 *  começam por `c-`, e este não se confunde com nenhum. */
const TODAS = "todas";
const MAXIMO_DO_NOME = 120;

/** As frases da base (`gravar_ligacao_de_interesse`, migração
 *  `20261118235038_interessados_1.sql`), ditas antes de gravar. */
function problemaDoNome(nome: string): string | null {
  const n = nome.trim();
  if (!n) return "Dê um nome à ligação.";
  if (n.length > MAXIMO_DO_NOME) return "O nome passa dos 120 caracteres.";
  return null;
}

/* Depois de uma resposta perdida a base pode já ter gravado a mudança, e a
   versão que a folha abriu ficou para trás: a segunda tentativa seria recusada
   por "mudou entretanto". Relê-se a loja, e se a ligação está como se mandou,
   numa versão mais nova do que a aberta, dá-se por feita. */
async function jaFicou(id: string, versaoAberta: number, quer: {
  nome: string; canal: string | null; casaId: string | null; desligada: boolean;
}): Promise<boolean> {
  if (versaoAberta === 0) return false;
  await recarregarInteressados();
  const l = lerInteressados().ligacoes.find((x) => x.id === id);
  return Boolean(
    l && l.versao > versaoAberta && l.nome === quer.nome && (l.canal ?? null) === quer.canal
      && (l.casaId ?? null) === quer.casaId && Boolean(l.desligadaEm) === quer.desligada,
  );
}

/** A folha de uma ligação do formulário de interesse, nas Definições (caderno
 *  `docs/cadernos/2026-11-18-interessados.md`, decisões 3 e 9): o nome, o canal
 *  (vazio na ligação geral, e então quem chega diz como soube), a casa a que
 *  está presa, opcional, e, numa que já existe, ligada ou desligada.
 *
 *  **"Fazer uma ligação nova"** pergunta antes, e então faz outra com o mesmo
 *  nome, canal e casa e uma chave nova, e desliga esta: a chave antiga deixa de
 *  abrir, e os pedidos que vieram por ela ficam com a ligação de onde vieram. É
 *  a saída quando uma ligação foi abusada. Faz-se pela ordem que não perde
 *  nada: primeiro a nova, depois desligar a antiga.
 *
 *  **Os ids fixam-se ao abrir** (`novoIdDaLigacao`), o desta ligação e o da
 *  nova, com a versão que a folha abriu: carregar outra vez depois de uma
 *  resposta perdida não duplica nada, e uma mudança feita noutro sítio
 *  recusa-se. Não se fecha sozinha: diz o que fez, e a secção mostra a frase. */
export function FolhaDaLigacao({ aberta, ligacao, pedirNova, casas, semGestora, aoFechar, aoFeito }: {
  aberta: boolean;
  /** A ligação a mudar, ou `null` para uma nova. */
  ligacao: LigacaoDeInteresse | null;
  /** Abre já na pergunta de fazer uma ligação nova (o botão das recusas). */
  pedirNova: boolean;
  casas: readonly Casa[];
  /** A gestora sem a denominação ou o email: nenhuma ligação abre. */
  semGestora: boolean;
  aoFechar: () => void;
  aoFeito: (frase: string) => void;
}) {
  const id = useId();
  const corpo = useRef<HTMLDivElement>(null);
  const [abertaAntes, setAbertaAntes] = useState(false);
  const [idDaNova, setIdDaNova] = useState("");
  const [idDaOutra, setIdDaOutra] = useState("");
  const [versao, setVersao] = useState(0);
  const [nome, setNome] = useState("");
  const [canal, setCanal] = useState<Canal | "">("");
  const [casaId, setCasaId] = useState(TODAS);
  const [desligada, setDesligada] = useState(false);
  const [viuONome, setViuONome] = useState(false);
  const [razao, setRazao] = useState<string | null>(null);
  const [aTrocar, setATrocar] = useState(false);
  /* A nova já feita, numa troca a meio: carregar outra vez só desliga a antiga. */
  const [novaFeita, setNovaFeita] = useState(false);

  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setIdDaNova(novoIdDaLigacao());
      setIdDaOutra(novoIdDaLigacao());
      setVersao(ligacao?.versao ?? 0);
      setNome(ligacao?.nome ?? "");
      setCanal(ligacao?.canal ?? "");
      setCasaId(ligacao?.casaId ?? TODAS);
      setDesligada(Boolean(ligacao?.desligadaEm));
      setViuONome(false);
      setRazao(null);
      setATrocar(Boolean(ligacao) && pedirNova);
      setNovaFeita(false);
    }
  }

  const erroDoNome = viuONome ? problemaDoNome(nome) : null;
  const casa = casaId === TODAS ? null : casaId;
  const mudar = () => setRazao(null);

  async function guardar() {
    setViuONome(true);
    if (problemaDoNome(nome)) {
      requestAnimationFrame(() => corpo.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    const nomeLimpo = nome.trim();
    const pedido = {
      id: ligacao?.id ?? idDaNova,
      versao,
      nome: nomeLimpo,
      canal: canal || null,
      casaId: casa,
      desligada: ligacao ? desligada : undefined,
    };
    const feito = await gravarLigacao(pedido);
    if (!feito.ok && !(await jaFicou(pedido.id, versao, { ...pedido, desligada }))) {
      setRazao(feito.razao);
      return;
    }
    if (!ligacao) {
      aoFeito(`Ligação «${nomeLimpo}» feita. Copie-a e cole-a onde quer receber os pedidos.`);
    } else if (desligada && !ligacao.desligadaEm) {
      aoFeito(`Ligação «${nomeLimpo}» desligada. Quem a abrir lê que já não aceita pedidos.`);
    } else if (!desligada && ligacao.desligadaEm) {
      aoFeito(`Ligação «${nomeLimpo}» ligada outra vez.`);
    } else {
      aoFeito(`Ligação «${nomeLimpo}» guardada.`);
    }
  }

  async function fazerNova() {
    if (!ligacao) return;
    if (!novaFeita) {
      const nova = await gravarLigacao({
        id: idDaOutra,
        versao: 0,
        nome: ligacao.nome,
        canal: ligacao.canal ?? null,
        casaId: ligacao.casaId ?? null,
      });
      if (!nova.ok) { setRazao(nova.razao); return; }
      setNovaFeita(true);
    }
    const desligar = {
      id: ligacao.id,
      versao,
      nome: ligacao.nome,
      canal: ligacao.canal ?? null,
      casaId: ligacao.casaId ?? null,
      desligada: true,
    };
    const antiga = await gravarLigacao(desligar);
    if (!antiga.ok && !(await jaFicou(ligacao.id, versao, desligar))) {
      setRazao(`A ligação nova ficou feita, mas a antiga continua a abrir: ${antiga.razao}`);
      return;
    }
    aoFeito(
      `Ligação nova de «${ligacao.nome}» feita, e a antiga desligada. Troque-a onde a tinha colado: a de antes já não `
        + "aceita pedidos.",
    );
  }

  const aTrocando = aTrocar && ligacao !== null;
  const opcoesDasCasas = [{ id: TODAS, nome: "Todas as casas" }, ...casas.map((c) => ({ id: c.id, nome: c.nome }))];

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo={aTrocando ? "Fazer uma ligação nova" : ligacao ? "Editar ligação" : "Nova ligação"}
      subtitulo={aTrocando && ligacao ? ligacao.nome : "Formulário de interesse"}
      rodape={aTrocando ? (
        <>
          <button type="button" className="o-btn marcar__voltar" onClick={() => (pedirNova ? aoFechar() : setATrocar(false))}>
            Voltar
          </button>
          <BotaoDeGuardar className="o-btn o-btn--primary" aoCarregar={fazerNova}>
            Fazer a ligação nova
          </BotaoDeGuardar>
        </>
      ) : (
        <>
          <button type="button" className="o-btn marcar__voltar" onClick={aoFechar}>Cancelar</button>
          <BotaoDeGuardar className="o-btn o-btn--primary" aoCarregar={guardar}>
            {ligacao ? "Guardar" : "Fazer a ligação"}
          </BotaoDeGuardar>
        </>
      )}
    >
      {aTrocando ? (
        <div className="folha-da-casa">
          <p className="formulario-de-interesse__texto">
            Faz-se outra ligação com o mesmo nome, canal e casa, e esta desliga-se: quem abrir a de agora lê que já não
            aceita pedidos. Os pedidos que já chegaram por ela ficam como estão.
          </p>
          <Nota tom="aviso">
            Troque a ligação em todos os sítios onde a colou, no anúncio, na bio ou no site. Não há maneira de voltar à
            chave de antes.
          </Nota>
          {razao && <Nota tom="alerta">{razao}</Nota>}
        </div>
      ) : (
      <div ref={corpo} className="folha-da-casa">
        <CampoDoFormulario
          id={`${id}-nome`}
          rotulo="Nome"
          dica="Para a reconhecer aqui e nos Interessados: «Idealista, Barreiro»."
          erro={erroDoNome}
        >
          {(l) => (
            <input
              {...l}
              className="o-input"
              type="text"
              autoComplete="off"
              maxLength={MAXIMO_DO_NOME + 20}
              value={nome}
              onChange={(e) => { setNome(e.target.value); mudar(); }}
              onBlur={() => setViuONome(true)}
            />
          )}
        </CampoDoFormulario>

        <CampoDoFormulario
          id={`${id}-canal`}
          rotulo="Canal"
          dica="Onde a vai colar. Sem canal, o formulário pergunta a quem chega como soube."
        >
          {(l) => (
            <span className="o-select-wrap">
              <select
                {...l}
                className="o-select"
                value={canal}
                onChange={(e) => { setCanal(e.target.value as Canal | ""); mudar(); }}
              >
                <option value="">Sem canal</option>
                {CANAIS.map((c) => <option key={c} value={c}>{NOMES_DOS_CANAIS[c]}</option>)}
              </select>
            </span>
          )}
        </CampoDoFormulario>

        <EscolhaDaCasa
          casas={opcoesDasCasas}
          escolhida={casaId}
          aoEscolher={(c) => { setCasaId(c); mudar(); }}
          rotulo="Casa"
        />
        <p className="o-field__hint formulario-de-interesse__dica">
          Presa a uma casa, o formulário já vem com ela escolhida. Com todas, quem pede escolhe as que lhe interessam.
        </p>

        {ligacao && (
          <fieldset className="folha-da-casa__opcoes">
            <legend className="o-field__label">Estado</legend>
            {[
              { valor: false, nome: "Ligada", descricao: "Aceita pedidos." },
              { valor: true, nome: "Desligada", descricao: "Quem a abrir lê que já não aceita pedidos. Liga-se outra vez quando quiser." },
            ].map((o) => (
              <label key={o.nome} className="o-choice o-choice--radio folha-da-casa__opcao">
                <input
                  type="radio"
                  name={`${id}-estado`}
                  checked={desligada === o.valor}
                  onChange={() => { setDesligada(o.valor); mudar(); }}
                />
                <span className="o-choice__box" />
                <span className="o-choice__text">
                  <span>{o.nome}</span>
                  <span className="o-choice__desc">{o.descricao}</span>
                </span>
              </label>
            ))}
          </fieldset>
        )}

        {semGestora && (
          <Nota tom="aviso">
            A ligação fica feita, mas só abre quando a entidade gestora tiver a denominação e o email, que o formulário dá
            como responsável.
          </Nota>
        )}

        {ligacao && !ligacao.desligadaEm && (
          <div className="formulario-de-interesse__trocar">
            <button type="button" className="o-btn o-btn--ghost o-btn--sm" onClick={() => { setRazao(null); setATrocar(true); }}>
              Fazer uma ligação nova
            </button>
            <span className="o-field__hint">Para quando esta foi abusada: a chave de agora deixa de abrir.</span>
          </div>
        )}

        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
      )}
    </Folha>
  );
}
