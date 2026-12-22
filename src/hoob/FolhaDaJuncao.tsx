import { useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { BotaoDeGuardar } from "../componentes/BotaoDeGuardar";
import { Folha } from "../componentes/Folha";
import { Nota } from "../componentes/Nota";
import { Icone } from "../lib/Icone";
import { contagem, data, isoEmLisboa } from "../lib/formato";
import { juntarFichas, saoDiferentes } from "./loja";
import { ORIGENS, areaDe, estadoDe, nomeDe, resumoDoPedido } from "./modelo";
import type { Movimento, Pessoa } from "./modelo";
import { aQueFica, oQueAcontece } from "./repetidos";

const dia = (iso: string) => data(isoEmLisboa(new Date(iso)).slice(0, 10));

/** Duas fichas com o mesmo telemóvel, lado a lado. **É o Bruno que diz se são a mesma pessoa**: "São pessoas diferentes"
 *  guarda-se e o par não volta a aparecer; "É a mesma pessoa" leva ao segundo passo, que diz o que vai acontecer antes de
 *  juntar, porque não se desfaz. */
export function FolhaDaJuncao({ par, pessoas, movimentos, aoFechar, aoJuntar }: {
  par: [string, string] | null; pessoas: Pessoa[]; movimentos: Movimento[]; aoFechar: () => void; aoJuntar: (interesse: string) => void;
}) {
  /* O último par fica desenhado enquanto a folha sai, e enquanto a lista já mudou por baixo dela. */
  const actual = par && par.map((id) => pessoas.filter((p) => p.id === id));
  const valido = !!actual?.every((f) => f.length);
  const [ultimo, setUltimo] = useState<Pessoa[][] | null>(null);
  if (valido && actual && actual.some((f, i) => f.length !== ultimo?.[i]?.length || f.some((p, j) => p !== ultimo[i][j]))) setUltimo(actual);
  const fichas = valido ? actual : ultimo;
  /* Cada abertura começa na comparação, também a do mesmo par. */
  const [abertura, setAbertura] = useState({ par, vez: 0 });
  if (par && par !== abertura.par) setAbertura({ par, vez: abertura.vez + 1 });
  return (
    <Folha aberta={!!par} aoFechar={aoFechar} titulo="São a mesma pessoa?" classe="hoob-ficha"
      subtitulo={fichas ? `Duas fichas com o mesmo telemóvel: ${fichas[0][0].telefone ?? fichas[1][0].telefone ?? ""}` : undefined}>
      {fichas && <Corpo key={abertura.vez} fichas={fichas} movimentos={movimentos} aoFechar={aoFechar} aoJuntar={aoJuntar} />}
    </Folha>
  );
}

function Corpo({ fichas, movimentos, aoFechar, aoJuntar }: { fichas: Pessoa[][]; movimentos: Movimento[]; aoFechar: () => void; aoJuntar: (interesse: string) => void }) {
  const id = useId();
  const [a, b] = fichas.map((f) => f[0]);
  const [aJuntar, setAJuntar] = useState(false);
  const [fica, setFica] = useState(() => aQueFica(a, b).id);
  const [recusa, setRecusa] = useState<string | null>(null);
  const daQueFica = fichas.find((f) => f[0].id === fica)!, daQueSai = fichas.find((f) => f[0].id !== fica)!;

  const linha = (rotulo: string, valor: (p: Pessoa, f: Pessoa[]) => ReactNode) => (
    <div role="row"><span role="rowheader">{rotulo}</span>{fichas.map((f) => <div role="cell" key={f[0].id}>{valor(f[0], f) || <span className="hoob-comparar__nada">Nada</span>}</div>)}</div>
  );

  /* Cada par, e cada passo, começa no princípio: a folha é a mesma e guardava a rolagem do par anterior. */
  const topo = useRef<HTMLDivElement>(null);
  useEffect(() => { for (let el = topo.current?.parentElement; el; el = el.closest("dialog") === el ? null : el.parentElement) el.scrollTop = 0; }, [aJuntar]);

  return (
    <div className="hoob-formulario" ref={topo}>
      {!aJuntar ? (
        <>
          <div className="hoob-comparar" role="table" aria-label="As duas fichas">
            {linha("Nome", (p) => <strong>{p.nome}</strong>)}
            {linha("Email", (p) => [p.email, ...p.outros.map((o) => o.email)].filter(Boolean).join(", "))}
            {linha("Interesse", (_, f) => f.map((i) => {
              const e = estadoDe(i.estado, i.area);
              return <p key={i.interesse} className="hoob-comparar__interesse"><span><Icone nome={areaDe(i.area).icone} tamanho={16} />{areaDe(i.area).nome}</span><span className="hoob-recebem__estado" data-estado={i.estado}>{e.nome}</span></p>;
            }))}
            {linha("O que pediu", (_, f) => f.map(resumoDoPedido).filter(Boolean).join("; "))}
            {linha("Chegou", (p, f) => `${dia(f.map((i) => i.criadoEm).sort()[0])}, ${nomeDe(ORIGENS, p.origem).toLowerCase()}`)}
            {linha("Último contacto", (p) => dia(p.ultimoContactoEm))}
            {linha("Novidades", (p) => (p.naoContactarEm ? "Pediu para não receber" : p.avisosEm ? "Autorizou" : "Não autorizou"))}
            {linha("Nota", (p) => p.nota)}
            {linha("Histórico", (p) => { const n = movimentos.filter((m) => m.pessoaId === p.id).length; return n ? contagem(n, "registo", "registos") : null; })}
          </div>
          <Nota>Um telemóvel pode ser de um casal, ou ter vindo mal escrito. Na dúvida, pergunte antes de juntar.</Nota>
          {recusa && <Nota tom="alerta">{recusa}</Nota>}
          <div className="hoob-registo__botoes">
            <BotaoDeGuardar className="o-btn o-btn--secondary" aoCarregar={async () => {
              const r = await saoDiferentes(a.id, b.id);
              if (r.ok) aoFechar(); else setRecusa(r.razao);
            }}>São pessoas diferentes</BotaoDeGuardar>
            <button type="button" className="o-btn o-btn--primary" onClick={() => { setRecusa(null); setAJuntar(true); }}>É a mesma pessoa</button>
          </div>
        </>
      ) : (
        <>
          <section className="hoob-acontece">
            <h3 id={`${id}-qual`}>O nome e o email principais</h3>
            <div className="hoob-escolha" role="radiogroup" aria-labelledby={`${id}-qual`}>
            {fichas.map(([p]) => {
              const outra = p.id === a.id ? b : a;
              return (
                <label key={p.id}><input type="radio" name={`${id}-fica`} checked={fica === p.id} disabled={!p.email && !!outra.email} onChange={() => setFica(p.id)} />
                  <span><strong>{p.nome}</strong>{p.email ?? "Sem email"}</span></label>
              );
            })}
            </div>
          </section>
          <section className="hoob-acontece" aria-live="polite">
            <h3>O que vai acontecer</h3>
            <ul>{oQueAcontece(daQueFica, daQueSai).map((f) => <li key={f}><Icone nome="check" tamanho={16} /><span>{f}</span></li>)}</ul>
          </section>
          <Nota tom="aviso">Depois de juntar, não se volta a separar.</Nota>
          {recusa && <Nota tom="alerta">{recusa}</Nota>}
          <div className="hoob-registo__botoes">
            <button type="button" className="o-btn o-btn--ghost" autoFocus onClick={() => { setAJuntar(false); setRecusa(null); }}>Voltar</button>
            <BotaoDeGuardar className="o-btn o-btn--primary" aoCarregar={async () => {
              const r = await juntarFichas(fica, daQueSai[0].id);
              if (r.ok) aoJuntar(r.interesse); else setRecusa(r.razao);
            }}>Juntar as fichas</BotaoDeGuardar>
          </div>
        </>
      )}
    </div>
  );
}
