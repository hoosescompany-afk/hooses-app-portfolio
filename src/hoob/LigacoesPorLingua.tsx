import { useEffect, useRef, useState } from "react";
import { Nota } from "../componentes/Nota";
import { Icone } from "../lib/Icone";
import { ENDERECOS, LINGUAS, areaDe } from "./areas";
import type { Area, Lingua } from "./areas";
import { visitasPorLingua } from "./loja";
import type { Visita } from "./loja";
import { linguaDe } from "./modelo";
import type { Pessoa } from "./modelo";

const SITE = "https://www.hooses.com";
const DIAS = 30;

/** A página da área em cada língua: a ligação para partilhar com cada público, quantas visitas teve e quantas pessoas
 *  chegaram por ela, nos últimos 30 dias. As visitas são só somas; não se sabe de quem. */
export function LigacoesPorLingua({ area, pessoas, emExemplo }: { area: Area; pessoas: Pessoa[]; emExemplo: boolean }) {
  const [aberta, setAberta] = useState(false);
  const [visitas, setVisitas] = useState<Visita[] | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [copiada, setCopiada] = useState<Lingua | null>(null);
  const [aMao, setAMao] = useState<string | null>(null);
  const relogio = useRef(0);
  useEffect(() => () => clearTimeout(relogio.current), []);
  useEffect(() => { setCopiada(null); setAMao(null); }, [area]);
  useEffect(() => {
    if (!aberta) return;
    let vivo = true;
    visitasPorLingua(DIAS, emExemplo).then((v) => { if (vivo) { setVisitas(v); setFalhou(false); } }, () => { if (vivo) setFalhou(true); });
    return () => { vivo = false; };
  }, [aberta, emExemplo]);

  const enderecos = ENDERECOS[area];
  const desde = Date.now() - DIAS * 86_400_000;
  const daArea = pessoas.filter((p) => p.area === area && Date.parse(p.criadoEm) >= desde);
  const linhas = LINGUAS.map((l) => ({
    ...l, url: SITE + enderecos[l.id],
    visitas: visitas?.filter((v) => v.lingua === l.id && (v.pagina === enderecos.pt || (area === "venda" && v.pagina.startsWith("/venda/")))).reduce((s, v) => s + v.entradas, 0),
    pedidos: daArea.filter((p) => linguaDe(p)?.id === l.id).length,
  }));

  async function copiar(l: Lingua, url: string) {
    try { await navigator.clipboard.writeText(url); setAMao(null); setCopiada(l); } catch { setCopiada(null); setAMao(url); }
    clearTimeout(relogio.current);
    relogio.current = window.setTimeout(() => setCopiada(null), 2500);
  }

  return (
    <details className="hoob-linguas" open={aberta} onToggle={(e) => setAberta(e.currentTarget.open)}>
      <summary><Icone nome="link" tamanho={16} />Ligações para partilhar, por língua<Icone nome="chevronDown" tamanho={16} /></summary>
      <table>
        <caption className="o-sr-only">{`A página ${areaDe(area).pagina} em cada língua, nos últimos ${DIAS} dias`}</caption>
        <thead><tr><th scope="col">Língua</th><th scope="col">Visitas</th><th scope="col">Pedidos</th><th scope="col"><span className="o-sr-only">Ligação</span></th></tr></thead>
        <tbody>
          {linhas.map((l) => (
            <tr key={l.id}>
              <th scope="row">{l.nome}<a href={l.url} target="_blank" rel="noopener">{enderecos[l.id] === "/" ? "www.hooses.com" : enderecos[l.id]}</a></th>
              <td>{l.visitas ?? "—"}</td><td>{l.pedidos}</td>
              <td><button type="button" className="o-btn o-btn--secondary o-btn--sm" onClick={() => void copiar(l.id, l.url)} aria-label={`Copiar a ligação em ${l.nome.toLowerCase()}`}>
                <Icone nome={copiada === l.id ? "check" : "copy"} tamanho={16} />{copiada === l.id ? "Copiada" : "Copiar"}</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="o-sr-only" role="status">{copiada ? "Ligação copiada." : ""}</p>
      {aMao && <Nota tom="aviso">O browser não deixou copiar. A ligação é {aMao}</Nota>}
      {falhou && <Nota tom="aviso">Não foi possível ler as visitas agora.</Nota>}
      <Nota>Últimos {DIAS} dias. A ligação portuguesa já abre na língua do browser de cada pessoa; as outras abrem sempre nessa língua, e são as certas para um anúncio ou um grupo estrangeiro. Os pedidos contam os que chegaram pelo formulário.</Nota>
    </details>
  );
}
