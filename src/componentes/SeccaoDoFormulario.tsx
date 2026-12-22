import { useId, useRef, useState } from "react";
import { Nota } from "./Nota";
import { FolhaDaLigacao } from "./FolhaDaLigacao";
import { Icone } from "../lib/Icone";
import { copiar } from "../lib/partilhar";
import { contagem, data } from "../lib/formato";
import { useGestora } from "../organizacao/gestora";
import { useInteressados } from "../interessados/loja";
import { NOMES_DOS_CANAIS, enderecoDoFormulario } from "../interessados/modelo";
import type { LigacaoDeInteresse } from "../interessados/modelo";
import type { Casa } from "../dados/seed";
import "../app/contratacao.css";
import "../app/definicoes.css";
import "../app/editar-casa.css";
import "../app/formularioDeInteresse.css";

/** O formulário de interesse nas Definições (caderno
 *  `docs/cadernos/2026-11-18-interessados.md`, decisões 3 e 9): as ligações
 *  públicas do formulário (`/interesse/:chave`), a geral da organização — sem
 *  canal, quem chega diz como soube — e as que a gestão faz por canal, cada uma
 *  com o nome, o canal, a casa quando está presa a uma, e o estado.
 *
 *  **Nenhuma ligação abre enquanto a entidade gestora não tiver a denominação e
 *  o email**, que são o que o formulário dá como responsável (a base responde
 *  "sem gestora" a quem a abrir, `interesse_por_chave`): a secção di-lo, e leva
 *  à secção da gestora.
 *
 *  Cada ligação tem "Copiar ligação", que mostra o endereço selecionado quando o
 *  browser recusa a cópia, e "Código para o site", um `<a href>` pronto a colar.
 *  **As recusas das últimas 24 horas** (o campo escondido, o tempo mínimo e os
 *  limites da base, `recusas_do_formulario`) dizem-se na ligação, com "Fazer uma
 *  ligação nova" ao lado: quem esgota os limites tapa a ligação, e a saída é
 *  outra chave. As desligadas ficam por baixo, escondidas até se pedirem.
 *
 *  O cartão das outras secções, que não se eleva: é secção, e não item de
 *  lista. As ligações são linhas de um painel, e o que se carrega vive nelas. */
export function SeccaoDoFormulario({ casas }: { casas: readonly Casa[] }) {
  const gestora = useGestora();
  const { ligacoes, recusas } = useInteressados();
  const [folha, setFolha] = useState<{ ligacao: LigacaoDeInteresse | null; pedirNova: boolean } | null>(null);
  const [feito, setFeito] = useState<string | null>(null);
  const [verDesligadas, setVerDesligadas] = useState(false);

  const semGestora = !gestora.denominacao.trim() || !gestora.email.trim();
  const ordenadas = [...ligacoes].sort(ordem);
  const ligadas = ordenadas.filter((l) => !l.desligadaEm);
  const desligadas = ordenadas.filter((l) => l.desligadaEm);
  const nomeDaCasa = (id?: string) => (id ? casas.find((c) => c.id === id)?.nome ?? "Uma casa que já não existe" : null);

  const abrir = (ligacao: LigacaoDeInteresse | null, pedirNova = false) => {
    setFeito(null);
    setFolha({ ligacao, pedirNova });
  };

  const linha = (l: LigacaoDeInteresse) => (
    <LinhaDaLigacao
      key={l.id}
      ligacao={l}
      casa={nomeDaCasa(l.casaId)}
      semGestora={semGestora}
      recusas={recusas[l.id] ?? 0}
      aoDizer={setFeito}
      aoEditar={() => abrir(l)}
      aoPedirNova={() => abrir(l, true)}
    />
  );

  return (
    <section className="o-card definicoes__seccao" id="formulario-de-interesse" aria-labelledby="formulario-titulo">
      <div className="o-card__body">
        <h2 className="o-overline" id="formulario-titulo">Formulário de interesse</h2>
        <p className="definicoes__explica">
          A ligação onde quem procura um quarto deixa o pedido, que chega aos Interessados depois de confirmar o email.
          Cole-a no anúncio, na bio do Instagram, na resposta automática do WhatsApp ou no site. Uma ligação por canal
          diz de onde veio cada pedido sem o perguntar.
        </p>

        {/* Viva desde o princípio, para cada frase se ouvir quando muda. */}
        <div role="status" className="percurso__feito">
          {feito && (
            <p className="percurso__frase">
              <Icone nome="info" tamanho={16} />
              <span>{feito}</span>
            </p>
          )}
        </div>

        {semGestora && (
          <Nota tom="aviso">
            Nenhuma ligação abre enquanto a entidade gestora não tiver {gestora.natureza === "singular" ? "o nome completo" : "a firma"} e o
            email: são eles que o formulário dá como responsável pelos dados de quem pede.{" "}
            <a href="#gestora">Preencher a entidade gestora</a>
          </Nota>
        )}

        {ligadas.length > 0 ? (
          <ul className="definicoes__lugares formulario-de-interesse__ligacoes">{ligadas.map(linha)}</ul>
        ) : (
          <p className="definicoes__explica">
            {ligacoes.length === 0
              ? "Ainda não há nenhuma ligação. Faça a primeira em «Nova ligação»: sem canal, é a ligação geral da organização, onde quem chega diz como soube."
              : "Não há nenhuma ligação ligada. Faça uma nova, ou ligue outra vez uma das desligadas."}
          </p>
        )}

        {desligadas.length > 0 && (
          <>
            <button
              type="button"
              className="o-btn o-btn--ghost o-btn--sm formulario-de-interesse__mostrar"
              aria-expanded={verDesligadas}
              onClick={() => setVerDesligadas((v) => !v)}
            >
              {verDesligadas
                ? "Esconder as desligadas"
                : desligadas.length === 1
                  ? "Mostrar a desligada"
                  : `Mostrar as ${desligadas.length} desligadas`}
            </button>
            {verDesligadas && (
              <ul className="definicoes__lugares formulario-de-interesse__ligacoes">{desligadas.map(linha)}</ul>
            )}
          </>
        )}

        <div className="editar-casa__accoes">
          <button
            type="button"
            className="o-btn o-btn--secondary o-btn--sm"
            aria-haspopup="dialog"
            onClick={() => abrir(null)}
          >
            <Icone nome="plus" tamanho={16} />
            Nova ligação
          </button>
        </div>
      </div>

      <FolhaDaLigacao
        aberta={folha !== null}
        ligacao={folha?.ligacao ?? null}
        pedirNova={folha?.pedirNova ?? false}
        casas={casas}
        semGestora={semGestora}
        aoFechar={() => setFolha(null)}
        aoFeito={(frase) => { setFolha(null); setFeito(frase); }}
      />
    </section>
  );
}

/* As gerais (sem canal) primeiro, que são a ligação da organização; depois as
   por canal, cada grupo pela ordem em que se fizeram. */
function ordem(a: LigacaoDeInteresse, b: LigacaoDeInteresse) {
  const geral = Number(Boolean(a.canal)) - Number(Boolean(b.canal));
  if (geral !== 0) return geral;
  return a.criadaEm.localeCompare(b.criadaEm) || a.id.localeCompare(b.id);
}

/** O `<a href>` que se cola no site. */
export const codigoParaOSite = (endereco: string) =>
  `<a href="${endereco}" target="_blank" rel="noopener">Quero arrendar</a>`;

function LinhaDaLigacao({ ligacao, casa, semGestora, recusas, aoDizer, aoEditar, aoPedirNova }: {
  ligacao: LigacaoDeInteresse;
  casa: string | null;
  semGestora: boolean;
  recusas: number;
  aoDizer: (frase: string) => void;
  aoEditar: () => void;
  aoPedirNova: () => void;
}) {
  const id = useId();
  const campoDoCodigo = useRef<HTMLInputElement>(null);
  const [aMostrar, setAMostrar] = useState(false);
  const [verCodigo, setVerCodigo] = useState(false);
  const endereco = enderecoDoFormulario(ligacao.chave);
  const codigo = codigoParaOSite(endereco);
  const desligada = Boolean(ligacao.desligadaEm);

  const etiqueta = desligada
    ? { nome: "Desligada", classe: "o-badge" }
    : semGestora
      ? { nome: "À espera da gestora", classe: "o-badge o-badge--warning" }
      : { nome: "Ligada", classe: "o-badge o-badge--success" };

  const sobre = [
    ligacao.canal ? NOMES_DOS_CANAIS[ligacao.canal] : "Sem canal: quem chega diz como soube",
    casa ? `Só ${casa}` : "Todas as casas",
    desligada && ligacao.desligadaEm ? `Desligada a ${data(ligacao.desligadaEm)}` : `Feita a ${data(ligacao.criadaEm)}`,
  ].join(" · ");

  async function copiarLigacao() {
    if ((await copiar(endereco)) === "copiado") {
      setAMostrar(false);
      aoDizer(`Ligação «${ligacao.nome}» copiada. Cole-a onde quer receber os pedidos.`);
    } else {
      setAMostrar(true);
      aoDizer("Não deu para copiar sozinho. A ligação está por baixo, selecionada: copie-a à mão.");
    }
  }

  async function copiarCodigo() {
    if ((await copiar(codigo)) === "copiado") {
      aoDizer(`Código da ligação «${ligacao.nome}» copiado. Cole-o no site, onde quer o botão.`);
    } else {
      campoDoCodigo.current?.focus();
      campoDoCodigo.current?.select();
      aoDizer("Não deu para copiar sozinho. O código está selecionado: copie-o à mão.");
    }
  }

  return (
    <li className="definicoes__lugar">
      <div className="definicoes__sobre">
        <span className="definicoes__nome">
          {ligacao.nome} <span className={etiqueta.classe}>{etiqueta.nome}</span>
        </span>
        <span className="o-caption">{sobre}</span>
        {recusas > 0 && (
          <span className="o-caption formulario-de-interesse__recusas">
            {contagem(recusas, "pedido recusado", "pedidos recusados")} nas últimas 24 horas
          </span>
        )}
      </div>
      <div className="definicoes__accoes">
        {!desligada && (
          <>
            <button type="button" className="o-btn o-btn--secondary o-btn--sm" onClick={copiarLigacao}>
              <Icone nome="copy" tamanho={16} />
              Copiar ligação
            </button>
            <button
              type="button"
              className="o-btn o-btn--secondary o-btn--sm"
              aria-expanded={verCodigo}
              aria-controls={`${id}-codigo`}
              onClick={() => setVerCodigo((v) => !v)}
            >
              <Icone nome="code" tamanho={16} />
              Código para o site
            </button>
          </>
        )}
        {recusas > 0 && !desligada && (
          <button type="button" className="o-btn o-btn--secondary o-btn--sm" aria-haspopup="dialog" onClick={aoPedirNova}>
            <Icone nome="refresh" tamanho={16} />
            Fazer uma ligação nova
          </button>
        )}
        <button
          type="button"
          className="o-btn o-btn--ghost o-btn--sm"
          aria-haspopup="dialog"
          aria-label={`Editar a ligação «${ligacao.nome}»`}
          onClick={aoEditar}
        >
          <Icone nome="edit" tamanho={16} />
          Editar
        </button>
      </div>

      {aMostrar && !desligada && (
        <div className="o-field formulario-de-interesse__campo">
          <label className="o-field__label" htmlFor={`${id}-ligacao`}>A ligação</label>
          <input
            id={`${id}-ligacao`} className="o-input" readOnly value={endereco} autoFocus
            onFocus={(e) => e.currentTarget.select()}
          />
        </div>
      )}

      {verCodigo && !desligada && (
        <div className="o-field formulario-de-interesse__campo" id={`${id}-codigo`}>
          <label className="o-field__label" htmlFor={`${id}-codigo-campo`}>Código para o site</label>
          <div className="formulario-de-interesse__codigo">
            <input
              ref={campoDoCodigo}
              id={`${id}-codigo-campo`}
              className="o-input"
              readOnly
              value={codigo}
              onFocus={(e) => e.currentTarget.select()}
            />
            <button type="button" className="o-btn o-btn--secondary o-btn--sm" onClick={copiarCodigo}>
              <Icone nome="copy" tamanho={16} />
              Copiar
            </button>
          </div>
          <span className="o-field__hint">
            Uma ligação que abre o formulário num separador novo. O texto, «Quero arrendar», muda-se no site depois de
            colar.
          </span>
        </div>
      )}
    </li>
  );
}
