import { useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { Pagina } from "../paginas/Pagina";
import { CampoDePesquisa } from "../componentes/CampoDePesquisa";
import { EstadoVazio } from "../componentes/EstadoVazio";
import { FiltroEmMenu, ListaDeOpcoes } from "../componentes/FiltroEmMenu";
import { Nota } from "../componentes/Nota";
import { Seletor } from "../componentes/Seletor";
import { Icone } from "../lib/Icone";
import { contagem, diaEMes, hora, isoEmLisboa } from "../lib/formato";
import { BotaoDeGuardar } from "../componentes/BotaoDeGuardar";
import { EtiquetaDoEstado } from "./EtiquetaDoEstado";
import { FichaDaPessoa } from "./FichaDaPessoa";
import { FolhaDaJuncao } from "./FolhaDaJuncao";
import { FolhaDaPessoa } from "./FolhaDaPessoa";
import { FolhaDoEnvio } from "./FolhaDoEnvio";
import { LigacoesPorLingua } from "./LigacoesPorLingua";
import { apagarPessoa, mudarEstado, useHoob } from "./loja";
import { AREAS, ORIGENS, areaDe, casaDe, encontra, estadosDe, ligacaoDoWhatsApp, linguaDe, nomeDe, numeroDoWhatsApp, ordenar, resumoDoPedido, semRepetidas } from "./modelo";
import type { Area, Estado, Pessoa } from "./modelo";
import { LINGUAS } from "./areas";
import { comOMesmoTelemovel } from "./repetidos";
import "./hoob.css";

const AVISOS = [{ id: "sim", nome: "Autorizou novidades" }, { id: "nao", nome: "Só sobre o pedido" }];

/** "há 20 min", "há 3 h", "ontem", "há 4 dias". */
export function haQuanto(iso: string, aEsperar = false): string {
  const minutos = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  if (minutos < 60) return minutos < 2 ? (aEsperar ? "desde agora" : "agora mesmo") : `há ${minutos} min`;
  if (minutos < 24 * 60) return `há ${Math.round(minutos / 60)} h`;
  const dias = Math.round(minutos / 1440);
  return dias === 1 ? (aEsperar ? "desde ontem" : "ontem") : `há ${dias} dias`;
}
export const diaEHora = (iso: string) => {
  const local = isoEmLisboa(new Date(iso));
  return `${diaEMes(local.slice(0, 10))}, ${hora(local)}`;
};

/** As pessoas do Hoob: a lista e o quadro, com as áreas e o caminho por cima.
 *
 *  **A área vem primeiro**: a Hooses tem quatro (a app, a consultoria, o arrendamento e a venda, `areas.ts`), e o que cada
 *  pessoa quer é a primeira coisa que se lê — no azulejo, com o ícone e o nome. A cor fica só para o estado. Quem se
 *  interessa por duas áreas aparece nas duas, cada uma com o seu estado.
 *
 *  **O caminho é o filtro.** Cada passo tem a sua cor, o seu ícone e quantas pessoas lá estão, e carregar nele mostra só
 *  essas: é a mesma cor da etiqueta de cada pessoa e da coluna do quadro. **O que se vê é quem recebe**: "Escrever a
 *  várias" parte das pessoas que os filtros deixam à vista. */
export function Hoob() {
  const local = useLocation();
  const emExemplo = import.meta.env.DEV && local.pathname.startsWith("/hoob/exemplo");
  const { pessoas, movimentos, pares, pronta, erro, tentarOutraVez } = useHoob(emExemplo);
  const [endereco, setEndereco] = useSearchParams();
  const campo = useRef<HTMLInputElement>(null);
  const [nova, setNova] = useState(false);
  const [aEditar, setAEditar] = useState<Pessoa | null>(null);
  const [envio, setEnvio] = useState<{ pessoas: Pessoa[]; vez: number } | null>(null);
  const [recusa, setRecusa] = useState<string | null>(null);
  const [comparar, setComparar] = useState<[string, string] | null>(null);
  const [aArrastar, setAArrastar] = useState<string | null>(null);
  /* A pessoa cujo cartão pergunta se é mesmo para eliminar, e a última que saiu, para quem ouve. */
  const [aEliminar, setAEliminar] = useState<string | null>(null);
  const [saiu, setSaiu] = useState("");

  const lista = (chave: string) => (endereco.get(chave) ?? "").split(",").filter(Boolean);
  const mudar = (chave: string, v: string) => setEndereco((antes) => {
    const p = new URLSearchParams(antes);
    if (v) p.set(chave, v); else p.delete(chave);
    return p;
  }, { replace: chave !== "pedido" });
  const area = (AREAS.find((a) => a.id === endereco.get("area"))?.id ?? null) as Area | null;
  const estados = lista("estado"), origens = lista("origem"), avisos = lista("avisos"), linguas = lista("lingua");
  const procura = endereco.get("procura") ?? "";
  const emQuadro = endereco.get("vista") === "quadro";

  /* Os repetidos procuram-se em todas as áreas: a mesma pessoa pode ter chegado por duas. */
  const parecidas = useMemo(() => comOMesmoTelemovel(pessoas, pares), [pessoas, pares]);
  const porDecidir = (p: Pessoa) => parecidas.get(p.id)?.find((x) => !x.diferentes);
  const repetidas = new Set(pessoas.filter(porDecidir).map((p) => p.id));
  const soRepetidas = endereco.get("repetidos") === "sim" && repetidas.size > 0;

  /* As que passam em tudo menos no estado: é delas que o caminho conta, para os números não irem a zero ao filtrar. */
  const daArea = area ? pessoas.filter((p) => p.area === area) : pessoas;
  const semEstado = useMemo(() => daArea.filter((p) =>
    (!origens.length || origens.includes(p.origem))
    && (!avisos.length || avisos.includes(p.avisosEm && !p.naoContactarEm ? "sim" : "nao"))
    && (!linguas.length || linguas.includes(linguaDe(p)?.id ?? ""))
    && (!soRepetidas || repetidas.has(p.id))
    && (!procura.trim() || encontra(p, procura))), // eslint-disable-next-line react-hooks/exhaustive-deps
  [pessoas, area, origens.join(), avisos.join(), linguas.join(), procura, soRepetidas, parecidas]);
  /* Sem filtro, quem ficou sem seguimento não aparece na lista; a pesquisa encontra-o. */
  const visiveis = semEstado
    .filter((p) => (estados.length ? estados.includes(p.estado) : emQuadro || soRepetidas || p.estado !== "fora" || !!procura.trim()))
    /* Só os repetidos: cada ficha ao lado da que se parece com ela. */
    .sort(soRepetidas ? (a, b) => (numeroDoWhatsApp(a.telefone) ?? "").localeCompare(numeroDoWhatsApp(b.telefone) ?? "") || ordenar(a, b) : ordenar);

  const aberta = pessoas.find((p) => p.interesse === endereco.get("pedido")) ?? null;
  const filtrado = !!(soRepetidas || estados.length || origens.length || avisos.length || linguas.length || procura.trim());
  const porFalar = daArea.filter((p) => p.estado === "novo").length;
  const quantas = (l: Pessoa[]) => new Set(l.map((p) => p.id)).size;
  const recebem = semRepetidas(visiveis);

  async function passar(p: Pessoa, estado: Estado) {
    const r = await mudarEstado(p, estado);
    setRecusa(r.ok ? null : `${p.nome}: ${r.razao}`);
    /* Uma visita marcada precisa do dia, e é na ficha que se escreve. */
    if (r.ok && estado === "visita" && !p.visitaEm) mudar("pedido", p.interesse);
  }

  /* Elimina-se no próprio cartão, com uma pergunta no lugar dos botões: apaga a pessoa e o histórico, em todas as áreas. */
  async function eliminar(p: Pessoa) {
    const r = await apagarPessoa(p);
    setRecusa(r.ok ? null : `${p.nome}: ${r.razao}`);
    setAEliminar(null);
    if (r.ok) setSaiu(`${p.nome}: eliminado.`);
  }
  function pergunta(p: Pessoa) {
    const outras = pessoas.filter((x) => x.id === p.id && x.interesse !== p.interesse).map((x) => areaDe(x.area).nome);
    return (
      <div className="hoob-pessoa__eliminar" role="group" aria-label={`Eliminar ${p.nome}`}
        onKeyDown={(e) => { if (e.key === "Escape") setAEliminar(null); }}>
        <span>{outras.length ? `Eliminar? Sai também de ${outras.join(" e ")}.` : "Eliminar? Não se desfaz."}</span>
        <div>
          <button type="button" className="o-btn o-btn--ghost o-btn--sm" autoFocus onClick={() => setAEliminar(null)}>Voltar</button>
          <BotaoDeGuardar className="o-btn o-btn--danger o-btn--sm" aoCarregar={() => eliminar(p)}>Eliminar</BotaoDeGuardar>
        </div>
      </div>
    );
  }

  const menu = (chave: string, rotulo: string, icone: string, opcoes: readonly { id: string; nome: string }[], escolhidas: string[], de: (p: Pessoa) => string) => (
    <FiltroEmMenu rotulo={rotulo} icone={icone}
      resumo={escolhidas.length === 0 ? null : escolhidas.length === 1 ? nomeDe(opcoes, escolhidas[0]) : `${escolhidas.length} escolhidas`}>
      <ListaDeOpcoes rotulo={rotulo} escolhidas={escolhidas} aoMudar={(ids) => mudar(chave, ids.join(","))} unidade={["contacto", "contactos"]}
        opcoes={opcoes.map((o) => ({ ...o, conta: daArea.filter((p) => de(p) === o.id).length }))} />
    </FiltroEmMenu>
  );

  const botoes = (
    <div className="hoob__accoes">
      <button type="button" className="o-btn o-btn--secondary" disabled={!recebem.length}
        onClick={() => setEnvio({ pessoas: recebem, vez: Date.now() })}>
        <Icone nome="mail" tamanho={16} />{recebem.length === 1 ? "Escrever a um" : `Escrever aos ${recebem.length}`}
      </button>
      <button type="button" className="o-btn o-btn--primary" onClick={() => setNova(true)}>
        <Icone nome="plus" tamanho={16} />Novo contacto
      </button>
    </div>
  );

  const cartao = (p: Pessoa) => (
    <article key={p.interesse} className="o-card o-lift hoob-pessoa" data-estado={p.estado} data-a-arrastar={aArrastar === p.interesse || undefined}
      draggable={emQuadro} onDragStart={(e) => { e.dataTransfer.setData("text/plain", p.interesse); e.dataTransfer.effectAllowed = "move"; setAArrastar(p.interesse); }}
      onDragEnd={() => setAArrastar(null)}>
      {!emQuadro && <span className="hoob-azulejo" aria-hidden="true"><Icone nome={areaDe(p.area).icone} tamanho={24} /></span>}
      <div className="hoob-pessoa__texto">
        <p className="hoob-pessoa__area">{emQuadro && <Icone nome={areaDe(p.area).icone} tamanho={16} />}<strong>{areaDe(p.area).nome}</strong>{!emQuadro && casaDe(p) && <span>{casaDe(p)}</span>}</p>
        <button type="button" className="hoob-pessoa__nome" onClick={() => mudar("pedido", p.interesse)}>{p.nome}</button>
        {!emQuadro && resumoDoPedido(p) && <p>{resumoDoPedido(p)}</p>}
        <p className="hoob-pessoa__quando">
          {p.estado === "visita" && p.visitaEm
            ? <strong>{diaEHora(p.visitaEm)}</strong>
            : p.estado === "novo" ? `À espera ${haQuanto(p.estadoEm, true)}` : `${emQuadro ? "Falou-se" : "Último contacto"} ${haQuanto(p.ultimoContactoEm)}`}
          {!emQuadro && ` · ${nomeDe(ORIGENS, p.origem)}`}
          {!emQuadro && linguaDe(p) && linguaDe(p)!.id !== "pt" && <> · <strong>{linguaDe(p)!.nome}</strong></>}
        </p>
        {porDecidir(p) && (
          <button type="button" className="hoob-repetido o-pressable" onClick={() => setComparar([p.id, porDecidir(p)!.id])}
            aria-label={`Possível repetido: comparar ${p.nome} com ${pessoas.find((x) => x.id === porDecidir(p)!.id)?.nome}`}>
            <Icone nome="copy" tamanho={16} />Possível repetido</button>
        )}
      </div>
      <div className="hoob-pessoa__lado">{aEliminar === p.interesse ? pergunta(p) : <>
        {!emQuadro && <EtiquetaDoEstado estado={p.estado} area={p.area} nome={p.nome} aoMudar={(e) => void passar(p, e)} />}
        <div className="hoob-pessoa__falar">
          {ligacaoDoWhatsApp(p.telefone) && (
            <a className="o-btn o-btn--icon o-btn--ghost o-pressable" href={ligacaoDoWhatsApp(p.telefone)!} target="_blank" rel="noopener"
              aria-label={`Escrever a ${p.nome} no WhatsApp`} title="WhatsApp"><Icone nome="chat" /></a>
          )}
          {p.telefone && <a className="o-btn o-btn--icon o-btn--ghost o-pressable" href={`tel:${p.telefone.replace(/[^\d+]/g, "")}`} aria-label={`Telefonar a ${p.nome}`} title="Telefonar"><Icone nome="phone" /></a>}
          {p.email && <a className="o-btn o-btn--icon o-btn--ghost o-pressable" href={`mailto:${p.email}`} aria-label={`Mandar um email a ${p.nome}`} title="Email"><Icone nome="mail" /></a>}
          <button type="button" className="o-btn o-btn--icon o-btn--ghost o-pressable" onClick={() => setAEliminar(p.interesse)}
            aria-label={`Eliminar ${p.nome}`} title="Eliminar"><Icone nome="trash" /></button>
          {emQuadro && <EtiquetaDoEstado soOIcone estado={p.estado} area={p.area} nome={p.nome} aoMudar={(e) => void passar(p, e)} />}
        </div>
      </>}</div>
    </article>
  );

  return (
    <Pagina titulo="Contactos" acoes={pessoas.length ? botoes : undefined}
      subtitulo={pronta && pessoas.length ? `${porFalar ? `${porFalar} por contactar · ` : ""}${contagem(quantas(daArea.filter((p) => p.estado !== "fora")), "contacto", "contactos")}` : undefined}>
      {emExemplo && <Nota>Contactos inventados, para experimentar. Nada do que fizer aqui se guarda nem se envia.</Nota>}
      {erro && (
        <div className="hoob__erro"><Nota tom="alerta">{erro}</Nota>
          <button type="button" className="o-btn o-btn--secondary" onClick={() => void tentarOutraVez()}>Tentar outra vez</button></div>
      )}
      {pronta && pessoas.length === 0 && (
        <EstadoVazio titulo="Ainda não há ninguém" ligacao={<button type="button" className="o-btn o-btn--primary" onClick={() => setNova(true)}>Novo contacto</button>}>
          Quem preencher um formulário do site entra aqui sozinho. Quem lhe escreve no WhatsApp ou lhe telefona regista-se com "Novo contacto".
        </EstadoVazio>
      )}
      {pessoas.length > 0 && (
        <>
          <nav className="hoob-areas" aria-label="Áreas da Hooses">
            {[null, ...AREAS].map((a) => {
              const la = pessoas.filter((p) => (!a || p.area === a.id) && p.estado !== "fora");
              const novas = la.filter((p) => p.estado === "novo").length;
              return (
                <button key={a?.id ?? "todas"} type="button" aria-current={area === (a?.id ?? null) ? "page" : undefined}
                  onClick={() => mudar("area", a?.id ?? "")}>
                  <Icone nome={a?.icone ?? "users"} />
                  <span className="hoob-areas__nome">{a?.nome ?? "Todos"}</span>
                  <span className="hoob-areas__conta">{quantas(la)}</span>
                  <span className="hoob-areas__quem">{novas ? <strong>{novas} por contactar</strong> : a?.quem ?? "As quatro áreas da Hooses"}</span>
                </button>
              );
            })}
          </nav>
          {area && <LigacoesPorLingua area={area} pessoas={pessoas} emExemplo={emExemplo} />}
          <div className="hoob-caminho" role="group" aria-label="Filtrar pelo estado">
            {estadosDe(area).map((e) => {
              const n = semEstado.filter((p) => p.estado === e.id).length;
              const ligado = estados.includes(e.id);
              return (
                <button key={e.id} type="button" data-estado={e.id} aria-pressed={ligado} title={e.dica}
                  className={`hoob-caminho__passo${n === 0 ? " is-vazio" : ""}`}
                  onClick={() => mudar("estado", ligado ? estados.filter((x) => x !== e.id).join(",") : [...estados, e.id].join(","))}>
                  <span className="hoob-caminho__cor"><Icone nome={e.icone} tamanho={16} /></span>
                  <span className="hoob-caminho__conta">{n}</span>
                  <span className="hoob-caminho__nome">{e.nome}</span>
                </button>
              );
            })}
          </div>
          <div className="hoob__filtros">
            <CampoDePesquisa campo={campo} rotulo="Pesquisar nome, email, telemóvel ou nota" valor={procura} aoMudar={(t) => mudar("procura", t)} />
            {menu("origem", "Origem", "megaphone", ORIGENS, origens, (p) => p.origem)}
            {daArea.some((p) => linguaDe(p)) && menu("lingua", "Língua", "globe", LINGUAS, linguas, (p) => linguaDe(p)?.id ?? "")}
            {menu("avisos", "Novidades", "bell", AVISOS, avisos, (p) => (p.avisosEm && !p.naoContactarEm ? "sim" : "nao"))}
{repetidas.size > 0 && (
              <button type="button" className="o-btn o-btn--secondary filtro__gatilho" aria-pressed={soRepetidas} data-activo={soRepetidas || undefined}
                onClick={() => setEndereco((antes) => { const p = new URLSearchParams(antes); if (soRepetidas) p.delete("repetidos"); else { p.set("repetidos", "sim"); p.delete("area"); p.delete("estado"); } return p; }, { replace: true })}>
                <Icone nome="copy" tamanho={16} />Possíveis repetidos <span className="filtro__quantos">{repetidas.size}</span>
              </button>
            )}
            <Seletor rotulo="Vista" classe="quartos__vista" opcoes={[{ id: null, nome: "Lista" }, { id: "quadro", nome: "Quadro" }]}
              escolhida={emQuadro ? "quadro" : null} aoEscolher={(id) => mudar("vista", id ?? "")} />
          </div>
          <p className="o-sr-only" role="status">{saiu}</p>
          <div className="hoob__recusa" aria-live="polite">{recusa && <Nota tom="alerta">{recusa}</Nota>}</div>
          {filtrado && (
            <p className="hoob__resultado">{contagem(quantas(visiveis), "contacto", "contactos")}
              <button type="button" className="o-btn o-btn--ghost o-btn--sm" onClick={() => setEndereco({ ...(area ? { area } : {}), ...(emQuadro ? { vista: "quadro" } : {}) }, { replace: true })}>Limpar filtros</button></p>
          )}
          {emQuadro ? (
            <div className="hoob-quadro">
              {estadosDe(area).filter((e) => !estados.length || estados.includes(e.id)).map((e) => (
                <Coluna key={e.id} estado={e.id} nome={e.nome} icone={e.icone} aReceber={!!aArrastar}
                  aoLargar={(id) => { const p = pessoas.find((x) => x.interesse === id); setAArrastar(null); if (p && p.estado !== e.id) void passar(p, e.id); }}>
                  {visiveis.filter((p) => p.estado === e.id)}{cartao}
                </Coluna>
              ))}
            </div>
          ) : visiveis.length ? <div className="hoob-lista">{visiveis.map(cartao)}</div> : <p className="hoob__resultado">{filtrado ? "Ninguém corresponde a estes filtros." : area ? `Ainda ninguém chegou por ${areaDe(area).pagina}.` : "Ninguém está à espera."}</p>}
        </>
      )}

      <FichaDaPessoa pessoa={aEditar || envio || comparar ? null : aberta} pessoas={pessoas} movimentos={movimentos} parecidas={parecidas} aoComparar={setComparar} aoFechar={() => mudar("pedido", "")} aoAbrir={(i) => mudar("pedido", i)} aoEditar={setAEditar} />
      <FolhaDaPessoa aberta={nova || !!aEditar} pessoa={aEditar} area={area} pessoas={pessoas} aoFechar={() => { setNova(false); setAEditar(null); }}
        aoAbrir={(id) => { setNova(false); setAEditar(null); mudar("pedido", id); }} />
      <FolhaDaJuncao par={comparar} pessoas={pessoas} movimentos={movimentos} aoFechar={() => setComparar(null)}
        aoJuntar={(interesse) => { setComparar(null); mudar("pedido", interesse); }} />
      <FolhaDoEnvio key={envio?.vez ?? 0} aberta={!!envio} pessoas={envio?.pessoas ?? []} parecidas={parecidas} aoFechar={() => setEnvio(null)} />
    </Pagina>
  );
}

function Coluna({ estado, nome, icone, aReceber, aoLargar, children: [pessoas, desenhar] }: {
  estado: Estado; nome: string; icone: string; aReceber: boolean; aoLargar: (id: string) => void; children: [Pessoa[], (p: Pessoa) => ReactNode];
}) {
  const [porCima, setPorCima] = useState(false);
  return (
    <section className="hoob-coluna" data-estado={estado} data-por-cima={(porCima && aReceber) || undefined} aria-label={nome}
      onDragOver={(e) => { e.preventDefault(); if (!porCima) setPorCima(true); }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPorCima(false); }}
      onDrop={(e) => { e.preventDefault(); setPorCima(false); aoLargar(e.dataTransfer.getData("text/plain")); }}>
      <h2 className="hoob-coluna__titulo"><Icone nome={icone} tamanho={16} />{nome}<span>{pessoas.length}</span></h2>
      {pessoas.map(desenhar)}
    </section>
  );
}
