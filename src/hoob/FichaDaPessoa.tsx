import { useEffect, useState } from "react";
import { BotaoDeGuardar } from "../componentes/BotaoDeGuardar";
import { Folha } from "../componentes/Folha";
import { Nota } from "../componentes/Nota";
import { Icone } from "../lib/Icone";
import { data, isoEmLisboa } from "../lib/formato";
import { diaEHora } from "./Hoob";
import { apagarPessoa, juntarInteresse, mudarAvisos, mudarEstado, mudarNota, registarContacto, tornarPrincipal } from "./loja";
import type { Resultado } from "./loja";
import { AREAS, CANAIS_DE_CONTACTO, CASAS, ESTADOS, ORIGENS, areaDe, casaDe, estadoDe, estadosDe, ligacaoDoWhatsApp, nomeDe, numeroDoWhatsApp, primeiroNome, respostasPorExtenso } from "./modelo";
import type { Area, Canal, Estado, Movimento, Pessoa } from "./modelo";
import type { Parecida } from "./repetidos";

function dizer(m: Movimento): { icone: string; texto: string } {
  const canal = m.canal ? nomeDe(CANAIS_DE_CONTACTO, m.canal) : "";
  switch (m.tipo) {
    case "pedido": return { icone: "inbox", texto: `Preencheu: ${nomeDe(ORIGENS, m.canal ?? "")}` };
    case "contacto": return { icone: m.canal === "telefone" ? "phone" : m.canal === "email" ? "mail" : "chat", texto: `Falou-se com a pessoa · ${canal}` };
    case "recebida": return { icone: "chat", texto: `Escreveu · ${canal}` };
    case "envio": return { icone: m.canal === "email" ? "mail" : "chat", texto: m.canal === "email" ? "Email enviado" : "Mensagem aberta no WhatsApp" };
    case "estado": { const e = estadoDe(m.dados.para as Estado, m.area); return { icone: e.icone, texto: `Passou a ${e.nome.toLowerCase()}` }; }
    case "avisos": return { icone: "bell", texto: "Autorizou novidades" };
    case "saida": return { icone: "close", texto: "Pediu para não receber mais mensagens" };
  }
}

/** A ficha de uma pessoa, por cima da lista e no endereço (`?pedido=`): as áreas em que está, onde vai no caminho de cada uma, falar com ela, o que
 *  respondeu, a nota, o que autorizou e o histórico. */
export function FichaDaPessoa({ pessoa, pessoas, movimentos, parecidas, aoFechar, aoAbrir, aoEditar, aoComparar }: {
  pessoa: Pessoa | null; pessoas: Pessoa[]; movimentos: Movimento[]; parecidas: Map<string, Parecida[]>; aoComparar: (par: [string, string]) => void; aoFechar: () => void; aoAbrir: (interesse: string) => void; aoEditar: (p: Pessoa) => void;
}) {
  /* A última pessoa fica desenhada enquanto a folha sai. */
  const [ultima, setUltima] = useState(pessoa);
  if (pessoa && pessoa !== ultima) setUltima(pessoa);
  const p = pessoa ?? ultima;
  return (
    <Folha aberta={!!pessoa} aoFechar={aoFechar} titulo={p?.nome ?? ""} classe="hoob-ficha"
      subtitulo={p ? `${nomeDe(ORIGENS, p.origem)}, ${data(isoEmLisboa(new Date(p.criadoEm)).slice(0, 10))}` : undefined}>
      {p && <Corpo key={p.interesse} p={p} areas={pessoas.filter((x) => x.id === p.id)} aoAbrir={aoAbrir} movimentos={movimentos.filter((m) => m.pessoaId === p.id)} aoFechar={aoFechar} aoEditar={() => aoEditar(p)}
        parecidas={(parecidas.get(p.id) ?? []).flatMap((x) => { const outra = pessoas.find((y) => y.id === x.id); return outra ? [{ ...x, nome: outra.nome }] : []; })} aoComparar={(outra) => aoComparar([p.id, outra])} />}
    </Folha>
  );
}

function Corpo({ p, areas, movimentos, parecidas, aoFechar, aoAbrir, aoEditar, aoComparar }: { parecidas: (Parecida & { nome: string })[]; aoComparar: (outra: string) => void; p: Pessoa; areas: Pessoa[]; movimentos: Movimento[]; aoFechar: () => void; aoAbrir: (interesse: string) => void; aoEditar: () => void }) {
  const [falou, setFalou] = useState<Canal | null>(null);
  const [oQue, setOQue] = useState("");
  const [nota, setNota] = useState(p.nota);
  const [aApagar, setAApagar] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; mau?: boolean } | null>(null);
  useEffect(() => setNota(p.nota), [p.nota]);

  const dizerResultado = (r: Resultado, bom: string) => setAviso(r.ok ? { texto: bom } : { texto: r.razao, mau: true });
  const passo = ESTADOS.findIndex((e) => e.id === p.estado);
  const whatsapp = ligacaoDoWhatsApp(p.telefone);
  const respostas = respostasPorExtenso(p.respostas);
  const visita = p.visitaEm ? isoEmLisboa(new Date(p.visitaEm)).slice(0, 16) : "";
  const emCliente = areas.some((x) => x.estado === "cliente");
  const area = areaDe(p.area);
  const porJuntar = AREAS.filter((a) => !areas.some((x) => x.area === a.id));

  return (
    <div className="hoob-corpo">
      {parecidas.filter((x) => !x.diferentes).map((x) => (
        <div key={x.id} className="hoob-parecida"><Nota tom="aviso">Possível repetido: {x.nome} tem o mesmo telemóvel.</Nota>
          <button type="button" className="o-btn o-btn--secondary o-btn--sm" onClick={() => aoComparar(x.id)}>Comparar as fichas</button></div>
      ))}
      {/* As áreas da pessoa: a que se vê, as outras em que está, e "Juntar área". */}
      <div className="hoob-interesses" role="group" aria-label="O que lhe interessa">
        {[...areas].sort((a, b) => AREAS.findIndex((x) => x.id === a.area) - AREAS.findIndex((x) => x.id === b.area)).map((x) => (
          <button key={x.interesse} type="button" aria-pressed={x.interesse === p.interesse} onClick={() => x.interesse !== p.interesse && aoAbrir(x.interesse)}>
            <span className="hoob-azulejo"><Icone nome={areaDe(x.area).icone} /></span>
            <span><strong>{areaDe(x.area).nome}</strong>{casaDe(x) ?? estadoDe(x.estado, x.area).nome}</span>
          </button>
        ))}
        {porJuntar.length > 0 && (
          <span className="hoob-juntar o-pressable"><Icone nome="plus" tamanho={16} />Juntar área
            <select aria-label="Juntar área" value="" onChange={async (ev) => {
              const nova = ev.target.value as Area;
              const r = await juntarInteresse(p, nova, areaDe(nova).temCasa ? CASAS[0].id : null, "outro");
              if (r.ok) aoAbrir(r.interesse); else setAviso({ texto: r.razao, mau: true });
            }}><option value="" disabled>Juntar área</option>{porJuntar.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}</select>
          </span>
        )}
      </div>
      <div className="hoob-trilho" role="group" aria-label={`Estado em ${area.nome}`}>
        {estadosDe(p.area).map((e, i) => (
          <button key={e.id} type="button" data-estado={e.id} aria-pressed={e.id === p.estado} title={e.dica}
            className={p.estado !== "fora" && i < passo ? "is-feito" : undefined}
            onClick={async () => { const r = await mudarEstado(p, e.id); if (!r.ok) dizerResultado(r, ""); else setAviso(null); }}>
            <span><Icone nome={e.icone} tamanho={16} /></span>{e.nome}
          </button>
        ))}
      </div>
      {(p.estado === "visita" || (p.estado === "visitou" && p.visitaEm)) && (
        <label className="hoob-visita" data-estado="visita">
          <span>{p.estado === "visita" ? area.dia : area.foi}</span>
          <input className="o-input" type="datetime-local" defaultValue={visita} key={visita}
            onBlur={async (ev) => {
              const v = ev.target.value;
              if (v === visita) return;
              dizerResultado(await mudarEstado(p, p.estado, v ? new Date(v).toISOString() : null), v ? "O dia ficou guardado." : "Ficou sem dia marcado.");
            }} />
        </label>
      )}

      <div className="hoob-falar">
        {whatsapp && <a className="o-btn o-btn--primary" href={whatsapp} target="_blank" rel="noopener" onClick={() => setFalou("whatsapp")}><Icone nome="chat" tamanho={16} />WhatsApp</a>}
        {p.telefone && <a className="o-btn o-btn--secondary" href={`tel:${p.telefone.replace(/[^\d+]/g, "")}`} onClick={() => setFalou("telefone")}><Icone nome="phone" tamanho={16} />Telefonar</a>}
        {p.email && <a className="o-btn o-btn--secondary" href={`mailto:${p.email}`} onClick={() => setFalou("email")}><Icone nome="mail" tamanho={16} />Email</a>}
        {!falou && <button type="button" className="o-btn o-btn--ghost" onClick={() => setFalou("pessoalmente")}>Registar um contacto</button>}
      </div>
      {falou && (
        <div className="hoob-registo">
          <p className="hoob-registo__pergunta">Falou com {primeiroNome(p.nome)}?</p>
          <div className="hoob-registo__canais" role="group" aria-label="Por onde">
            {CANAIS_DE_CONTACTO.map((c) => <button key={c.id} type="button" className="o-chip" aria-pressed={falou === c.id} onClick={() => setFalou(c.id)}>{c.nome}</button>)}
          </div>
          <textarea className="o-textarea" rows={2} maxLength={4000} placeholder="O que ficou combinado (opcional)" aria-label="O que ficou combinado" value={oQue} onChange={(e) => setOQue(e.target.value)} />
          <div className="hoob-registo__botoes">
            <button type="button" className="o-btn o-btn--ghost" onClick={() => setFalou(null)}>Não falei</button>
            <BotaoDeGuardar className="o-btn o-btn--primary" aoCarregar={async () => {
              const r = await registarContacto(p, falou, oQue);
              dizerResultado(r, "O contacto ficou no histórico.");
              if (r.ok) { setFalou(null); setOQue(""); }
            }}>Sim, registar</BotaoDeGuardar>
          </div>
        </div>
      )}
      <div aria-live="polite">{aviso && <Nota tom={aviso.mau ? "alerta" : "neutro"}>{aviso.texto}</Nota>}</div>

      <section>
        <header><h3>Contactos</h3><button type="button" className="o-btn o-btn--ghost o-btn--sm" onClick={aoEditar}><Icone nome="edit" tamanho={16} />Editar</button></header>
        <dl><div><dt>Telemóvel</dt><dd>{p.telefone ?? "Por preencher"}</dd></div><div><dt>Email</dt><dd>{p.email ?? "Por preencher"}</dd></div></dl>
        {p.outros.filter((o) => o.email || (o.telefone && numeroDoWhatsApp(o.telefone) !== numeroDoWhatsApp(p.telefone))).map((o) => (
          <div key={o.id} className="hoob-outro">
            <p>Também {[o.email, numeroDoWhatsApp(o.telefone) !== numeroDoWhatsApp(p.telefone) && o.telefone].filter(Boolean).join(" e ")}{o.email && o.avisosEm ? `. Com este email autorizou novidades, a ${data(o.avisosEm.slice(0, 10))}` : ""}.</p>
            {o.email && <BotaoDeGuardar className="o-btn o-btn--ghost o-btn--sm" aoCarregar={async () => dizerResultado(await tornarPrincipal(p, o), `O email principal passou a ser ${o.email}.`)}>Tornar principal</BotaoDeGuardar>}
          </div>
        ))}
        {parecidas.filter((x) => x.diferentes).map((x) => (
          <div key={x.id} className="hoob-outro"><p>{x.nome} tem o mesmo telemóvel, e já disse que são pessoas diferentes.</p>
            <button type="button" className="o-btn o-btn--ghost o-btn--sm" onClick={() => aoComparar(x.id)}>Comparar outra vez</button></div>
        ))}
      </section>

      {respostas.length > 0 && (
        <section><h3>O que respondeu</h3><dl>{respostas.map((r) => <div key={r.rotulo}><dt>{r.rotulo}</dt><dd>{r.valor}</dd></div>)}</dl></section>
      )}

      <section>
        <h3><label htmlFor={`nota-${p.id}`}>Nota</label></h3>
        <textarea id={`nota-${p.id}`} className="o-textarea" rows={3} maxLength={4000} value={nota} placeholder="O que convém lembrar"
          onChange={(e) => setNota(e.target.value)}
          onBlur={async () => { if (nota.trim() !== p.nota) dizerResultado(await mudarNota(p, nota.trim()), "A nota ficou guardada."); }} />
      </section>

      <section>
        <h3>Novidades</h3>
        <p>{p.naoContactarEm ? `Pediu para não receber, a ${data(p.naoContactarEm.slice(0, 10))}. Fica fora de todos os envios.`
          : p.avisosEm ? `Autorizou a ${data(p.avisosEm.slice(0, 10))}${p.avisosComo ? ` (${p.avisosComo})` : ""}.`
            : "Ainda não autorizou. Só se lhe escreve sobre o que pediu."}</p>
        <div className="hoob-falar">
          {!p.avisosEm && <BotaoDeGuardar className="o-btn o-btn--secondary o-btn--sm" aoCarregar={async () => dizerResultado(await mudarAvisos(p, true, "Dito à Hooses"), "A autorização ficou registada, com o dia de hoje.")}>Disse que sim</BotaoDeGuardar>}
          {!p.naoContactarEm && <BotaoDeGuardar className="o-btn o-btn--ghost o-btn--sm" aoCarregar={async () => dizerResultado(await mudarAvisos(p, false, ""), "Fica fora de todos os envios.")}>Não quer receber</BotaoDeGuardar>}
        </div>
      </section>

      <section>
        <h3>Histórico</h3>
        <ol className="hoob-historico">
          {/* As fichas que se juntaram a esta não são um movimento: lêem-se delas, com o dia em que se juntaram. */}
          {[...movimentos.map((m) => ({ ...m, d: dizer(m) })), ...p.outros.map((o) => ({
            id: o.id, quando: o.juntaEm, tipo: "juncao" as const, area: null, texto: [o.email, o.telefone].filter(Boolean).join(" · "), dados: {} as Record<string, unknown>,
            d: { icone: "users", texto: `Juntou-se a ficha de ${o.nome}` },
          }))].sort((a, b) => b.quando.localeCompare(a.quando)).map(({ d, ...m }) => {
            return (
              <li key={m.id} data-estado={m.tipo === "estado" ? String(m.dados.para) : undefined}>
                <span><Icone nome={d.icone} tamanho={16} /></span>
                <div><p>{d.texto}{areas.length > 1 && m.area ? ` · ${areaDe(m.area).nome}` : ""}</p>{m.texto && <p className="hoob-historico__texto">{m.texto}</p>}<time dateTime={m.quando}>{diaEHora(m.quando)}</time></div>
              </li>
            );
          })}
          {movimentos.length === 0 && p.outros.length === 0 && <li><span><Icone nome="userPlus" tamanho={16} /></span><div><p>Registada à mão</p><time>{diaEHora(p.criadoEm)}</time></div></li>}
        </ol>
      </section>

      <footer>
        <p>{emCliente ? "É cliente: fica guardada enquanto o for." : p.conservarAte ? `Guarda-se até ${data(p.conservarAte)}. Cada contacto novo recomeça o prazo.` : ""}</p>
        {aApagar ? (
          <div className="hoob-falar">
            <span>Eliminar {primeiroNome(p.nome)} e o histórico? Não se desfaz.</span>
            <button type="button" className="o-btn o-btn--ghost o-btn--sm" autoFocus onClick={() => setAApagar(false)}>Voltar</button>
            <BotaoDeGuardar className="o-btn o-btn--danger o-btn--sm" aoCarregar={async () => { const r = await apagarPessoa(p); if (r.ok) aoFechar(); else dizerResultado(r, ""); }}>Eliminar</BotaoDeGuardar>
          </div>
        ) : <button type="button" className="o-btn o-btn--ghost o-btn--sm" onClick={() => setAApagar(true)}><Icone nome="trash" tamanho={16} />Eliminar contacto</button>}
      </footer>
    </div>
  );
}
