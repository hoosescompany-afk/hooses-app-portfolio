import { useEffect, useMemo, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { Pagina } from "../paginas/Pagina";
import { Grafico } from "../componentes/grafico/Grafico";
import { Colunas } from "../componentes/grafico/Colunas";
import { Pistas } from "../componentes/grafico/Pistas";
import { Indicadores } from "../componentes/Indicadores";
import { Nota } from "../componentes/Nota";
import { Seletor } from "../componentes/Seletor";
import { topoDaEscala } from "../gestao/painel";
import { Icone } from "../lib/Icone";
import { contagem, data, isoEmLisboa } from "../lib/formato";
import { LINGUAS } from "./areas";
import { lerContagem, useHoob } from "./loja";
import { linguaDe } from "./modelo";
import { INICIO_DA_CONTAGEM, INICIO_DOS_VISITANTES, PERIODOS, SITIOS, anteriorA, barrasDe, comparar, contarPessoas, daPagina, diasDe, inteiro, intervaloDe, noIntervalo, nomeDoPais, somar, somarDias } from "./contagem";
import type { Contagem, Intervalo, Periodo, Sitio } from "./contagem";
import { useMediaQuery } from "../lib/ecra";
import "./hoob.css";

const DO_SITE = ["questionario", "calculadora", "formulario"];

/** As visitas ao site: quantas, quando e a que página, que é o mesmo que dizer a que público.
 *
 *  **As etiquetas são o filtro**, como o caminho nos Contactos: cada página do site tem a sua, com quem a procura, e
 *  carregar numa (ou em várias) muda os números e o gráfico para essas. Tudo vive no endereço. */
export function Visitas() {
  const local = useLocation();
  const emExemplo = import.meta.env.DEV && local.pathname.startsWith("/hoob/exemplo");
  const { pessoas, pronta } = useHoob(emExemplo);
  const [endereco, setEndereco] = useSearchParams();
  const estreito = useMediaQuery("(max-width: 720px)");
  const [contado, setContado] = useState<Contagem | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [vez, setVez] = useState(0);

  const hoje = isoEmLisboa(new Date()).slice(0, 10);
  const inicio = emExemplo ? somarDias(hoje, -199) : INICIO_DA_CONTAGEM;
  const periodo: Periodo = PERIODOS.find((p) => p.id === endereco.get("periodo"))?.id ?? "30";
  const intervalo = intervaloDe(periodo, hoje, inicio, endereco.get("de"), endereco.get("ate"));
  const antes = anteriorA(intervalo, inicio);
  const sitios = (endereco.get("paginas") ?? "").split(",").filter((s): s is Sitio => SITIOS.some((x) => x.id === s));
  const lingua = LINGUAS.find((l) => l.id === endereco.get("lingua"))?.id ?? null;

  const pais = endereco.get("pais");
  const emVisitantes = endereco.get("medir") === "visitantes";
  const linhas = contado?.visitas ?? null;

  const mudar = (novas: Record<string, string>) => setEndereco((p0) => {
    const p = new URLSearchParams(p0);
    for (const [k, v] of Object.entries(novas)) if (v) p.set(k, v); else p.delete(k);
    return p;
  }, { replace: true });

  /* Lê-se desde o que se compara, e pelo menos a última semana, que é o que o gráfico de hoje mostra. */
  const desde = [antes?.de ?? intervalo.de, somarDias(hoje, -6)].sort()[0];
  useEffect(() => {
    let vivo = true;
    lerContagem(desde, emExemplo ? hoje : null).then((l) => { if (vivo) { setContado(l); setFalhou(false); } }, () => { if (vivo) setFalhou(true); });
    return () => { vivo = false; };
  }, [desde, emExemplo, hoje, vez]);
  useEffect(() => {
    const voltar = () => { if (document.visibilityState === "visible") setVez((v) => v + 1); };
    document.addEventListener("visibilitychange", voltar);
    return () => document.removeEventListener("visibilitychange", voltar);
  }, []);

  /* Ao site todo conta-se quem chega de fora; a uma página, cada vez que se abre (ver `somar`). */
  const campo = sitios.length ? "vistas" as const : "entradas" as const;
  const passam = useMemo(() => (linhas ?? []).filter((v) => (!sitios.length || daPagina(v, sitios)) && (!lingua || v.lingua === lingua) && (pais === null || v.pais === pais)), // eslint-disable-next-line react-hooks/exhaustive-deps
    [linhas, sitios.join(), lingua, pais]);
  const agora = passam.filter((v) => noIntervalo(v, intervalo));
  const total = somar(agora, campo);
  const totalAntes = antes ? somar(passam.filter((v) => noIntervalo(v, antes)), campo) : null;
  /* As pessoas diferentes, com os mesmos filtros; `so` troca o das páginas ou o da língua, para as etiquetas e as listas. */
  const pessoasEm = (i: Intervalo, so: { sitios?: readonly string[]; lingua?: string | null; pais?: string | null } = {}) => {
    const f = { sitios, lingua, pais, ...so };
    const paginas = SITIOS.filter((s) => f.sitios.includes(s.id)).flatMap((s) => [...s.paginas] as string[]);
    return contarPessoas(contado?.pessoas ?? [], i, (p, l, q) => (!paginas.length || paginas.includes(p)) && (!f.lingua || l === f.lingua) && (f.pais === null || q === f.pais));
  };
  const visitantes = pessoasEm(intervalo);
  const inicioDosVisitantes = emExemplo ? inicio : INICIO_DOS_VISITANTES;
  const visitantesAntes = antes && antes.de >= inicioDosVisitantes ? pessoasEm(antes) : null;
  const dias = diasDe({ de: intervalo.de < inicio ? inicio : intervalo.de, ate: intervalo.ate });

  const doPeriodo = (linhas ?? []).filter((v) => noIntervalo(v, intervalo));
  const naLingua = doPeriodo.filter((v) => (!lingua || v.lingua === lingua) && (pais === null || v.pais === pais));
  const pedidos = pessoas.filter((p) => {
    const dia = isoEmLisboa(new Date(p.criadoEm)).slice(0, 10);
    return DO_SITE.includes(p.origem) && dia >= intervalo.de && dia <= intervalo.ate && dia >= inicio && (!lingua || linguaDe(p)?.id === lingua);
  });
  const pedidosDe = (ids: readonly string[]) => pedidos.filter((p) => ids.includes(p.area)).length;
  const temFormulario = !sitios.length || sitios.some((s) => ["app", "consultoria", "arrendamento", "venda"].includes(s));
  const quantosPedidos = sitios.length ? pedidosDe(sitios) : pedidos.length;

  const soUmDia = diasDe(intervalo) === 1;
  const doGrafico = soUmDia ? { de: somarDias(intervalo.ate, -6), ate: intervalo.ate } : { ...intervalo, de: intervalo.de < inicio ? inicio : intervalo.de };
  const { unidade, barras } = barrasDe(doGrafico, estreito);
  const colunas = barras.map((b) => ({ ...b, valor: emVisitantes ? pessoasEm(b) : somar(passam.filter((v) => noIntervalo(v, b)), campo) }));
  /* A primeira barra pode apanhar só uma parte da semana ou do mês: diz-se, para não se ler como uma queda. */
  const diasDaPrimeira = barras.length > 1 && unidade !== "dia" ? diasDe(barras[0]) : 0;
  const primeiraCurta = diasDaPrimeira > 0 && diasDaPrimeira < (unidade === "semana" ? 7 : 28);
  const ultima = colunas.length - 1;
  const melhor = colunas.reduce((m, c, i) => (c.valor > colunas[m].valor ? i : m), 0);
  const nomes = SITIOS.filter((s) => sitios.includes(s.id)).map((s) => s.nome);
  const medida = emVisitantes ? "Visitantes" : "Visitas";
  const oQue = nomes.length === 0 ? `${medida} ${emVisitantes ? "do" : "ao"} site` : nomes.length === 1 ? `${medida} ${emVisitantes ? "de" : "a"} ${nomes[0]}` : `${medida} ${emVisitantes ? "de" : "a"} ${nomes.length} páginas`;
  const [um, varios]: [string, string] = emVisitantes ? ["visitante", "visitantes"] : ["visita", "visitas"];
  const doMedido = colunas.reduce((s, c) => s + c.valor, 0);
  const quando = periodo === "hoje" ? "Hoje" : soUmDia ? data(intervalo.de) : `${data(doGrafico.de)} a ${data(intervalo.ate)}`;

  const nasPaginas = doPeriodo.filter((v) => !sitios.length || daPagina(v, sitios));
  const contar = (so: { lingua: string } | { pais: string }) => (emVisitantes ? pessoasEm(intervalo, so)
    : somar(nasPaginas.filter((v) => ("lingua" in so ? v.lingua === so.lingua && (pais === null || v.pais === pais) : v.pais === so.pais && (!lingua || v.lingua === lingua))), campo));
  const porLingua = LINGUAS.map((l) => ({ id: l.id as string, nome: l.nome as string, n: contar({ lingua: l.id }) }));
  /* Os oito países com mais, e sempre o escolhido, mesmo que não esteja entre eles. */
  const todosOsPaises = [...new Set(nasPaginas.map((v) => v.pais))].map((id) => ({ id: id || "nenhum", nome: nomeDoPais(id), n: contar({ pais: id }) }))
    .filter((p) => p.n > 0).sort((a, b) => b.n - a.n);
  const paisEscolhido = pais === null ? null : pais || "nenhum";
  const porPais = todosOsPaises.filter((p, i) => i < 8 || p.id === paisEscolhido);
  const lista = (titulo: string, subtitulo: string, itens: { id: string; nome: string; n: number }[], escolhido: string | null, aoEscolher: (id: string) => void) => (
    <section className="o-card">
      <div className="o-card__body">
        <Grafico titulo={titulo} eixo="pistas" legenda={[{ marca: "solido", nome: medida }]} subtitulo={subtitulo}>
          <Pistas itens={itens.map((l) => ({ chave: l.id, rotulo: l.nome, meta: l.n, valor: l.n }))} maximo={Math.max(1, ...itens.map((l) => l.n))}
            destaque={escolhido ? itens.findIndex((l) => l.id === escolhido) : null} formato={inteiro} aoEscolher={aoEscolher} />
        </Grafico>
      </div>
    </section>
  );

  return (
    <Pagina titulo="Visitas ao site" subtitulo={quando}>
      {emExemplo && <Nota>Números inventados, para experimentar.</Nota>}
      <div className="hoob__filtros">
        <Seletor rotulo="Período" opcoes={PERIODOS} escolhida={periodo}
          aoEscolher={(id) => mudar(id === "datas" ? { periodo: id, de: intervalo.de, ate: intervalo.ate } : { periodo: id === "30" ? "" : id, de: "", ate: "" })} />
        {periodo === "datas" && (
          <div className="hoob-datas">
            <label>De <input type="date" className="o-input" min={inicio} max={hoje} value={intervalo.de} onChange={(e) => { if (e.target.value) mudar({ de: e.target.value }); }} /></label>
            <label>a <input type="date" className="o-input" min={inicio} max={hoje} value={intervalo.ate} onChange={(e) => { if (e.target.value) mudar({ ate: e.target.value }); }} /></label>
          </div>
        )}
        {(sitios.length > 0 || lingua || pais !== null) && (
          <button type="button" className="o-btn o-btn--ghost o-btn--sm" onClick={() => mudar({ paginas: "", lingua: "", pais: "" })}>Limpar filtros</button>
        )}
      </div>
      {falhou && (
        <div className="hoob__erro"><Nota tom="alerta">Não foi possível ler as visitas agora.</Nota>
          <button type="button" className="o-btn o-btn--secondary" onClick={() => setVez((v) => v + 1)}>Tentar outra vez</button></div>
      )}
      {linhas && (
        <>
          <div className="hoob-sitios" role="group" aria-label="Filtrar pela página do site">
            {SITIOS.map((s) => {
              const n = somar(naLingua.filter((v) => (s.paginas as readonly string[]).includes(v.pagina)), "vistas");
              const ligado = sitios.includes(s.id);
              const ped = pais === null ? pedidosDe([s.id]) : 0;
              const quem = pessoasEm(intervalo, { sitios: [s.id] });
              return (
                <button key={s.id} type="button" aria-pressed={ligado} data-vazio={n === 0 || undefined}
                  onClick={() => mudar({ paginas: (ligado ? sitios.filter((x) => x !== s.id) : [...sitios, s.id]).join(",") })}>
                  <span className="hoob-sitios__etiqueta"><Icone nome={s.icone} tamanho={16} />{s.nome}</span>
                  <span className="hoob-sitios__conta">{inteiro(n)}<span className="o-sr-only"> {n === 1 ? "visita" : "visitas"}</span></span>
                  <span className="hoob-sitios__quem">{s.quem}</span>
                  <span className="hoob-sitios__resto">{contagem(quem, "visitante", "visitantes")}{ped ? `, ${contagem(ped, "pedido", "pedidos")}` : ""}</span>
                </button>
              );
            })}
          </div>
          <Indicadores itens={[
            { icone: "eye", etiqueta: sitios.length ? "Visitas" : "Visitas ao site", valor: inteiro(total), legenda: comparar(total, totalAntes, intervalo) ?? "sem período anterior para comparar" },
            { icone: "users", etiqueta: "Visitantes únicos", valor: inteiro(visitantes), legenda: comparar(visitantes, visitantesAntes, intervalo) ?? "pessoas diferentes em cada dia" },
            sitios.length
              ? { icone: "enter", etiqueta: "Chegaram de fora", valor: inteiro(somar(agora, "entradas")), legenda: "entraram no site por aqui" }
              : { icone: "layers", etiqueta: "Páginas abertas", valor: inteiro(somar(agora, "vistas")), legenda: total ? `${(somar(agora, "vistas") / total).toFixed(1).replace(".", ",")} por visita` : null },
            { icone: "inbox", etiqueta: "Pedidos pelo site", valor: temFormulario && pronta && pais === null ? inteiro(quantosPedidos) : "—", legenda: !temFormulario ? "esta página não tem formulário" : pais !== null ? "os pedidos não têm país" : total && pronta ? `${((quantosPedidos / total) * 100).toFixed(1).replace(".", ",")}\u202F% das visitas` : null },
          ]} />
          <section className="o-card">
            <div className="o-card__body">
              <Grafico titulo={oQue} eixo="colunas" legenda={[{ marca: "solido", nome: medida }]}
                controlo={<Seletor rotulo="O que contar" opcoes={[{ id: null, nome: "Visitas" }, { id: "visitantes", nome: "Visitantes únicos" }]}
                  escolhida={emVisitantes ? "visitantes" : null} aoEscolher={(id) => mudar({ medir: id ?? "" })} />}
                subtitulo={soUmDia ? `${medida} por dia, na semana que acaba neste dia` : `${medida} por ${unidade}${dias > 1 ? `, em média ${(doMedido / dias).toFixed(doMedido / dias < 10 ? 1 : 0).replace(".", ",")} por dia` : ""}`}
                rodape={<Nota comoSpan>{doMedido === 0 ? `Ainda não há ${varios} neste período.`
                  : `${unidade === "semana" ? "A melhor semana" : unidade === "mês" ? "O melhor mês" : "O melhor dia"} foi ${unidade === "semana" ? "de " : ""}${colunas[melhor].nome}, com ${contagem(colunas[melhor].valor, um, varios)}.${primeiraCurta ? ` A primeira barra tem só ${contagem(diasDaPrimeira, "dia", "dias")}.` : ""}`}</Nota>}>
                <Colunas idioma="meta" itens={colunas.map((c) => ({ chave: c.chave, rotulo: c.rotulo, meta: c.valor, valor: c.valor }))}
                  maximo={Math.max(4, topoDaEscala(colunas.map((c) => c.valor)))} destaque={ultima} formato={inteiro}
                  rotularDeEm={estreito ? Math.ceil(colunas.length / 5) : colunas.length > 16 ? 2 : 1} />
              </Grafico>
            </div>
          </section>
          <div className="hoob-listas">
            {lista("De que país", `${medida} por país; carregue num para ver só esse`, porPais, paisEscolhido, (id) => setEndereco((p0) => {
              const p = new URLSearchParams(p0);
              if (id === paisEscolhido) p.delete("pais"); else p.set("pais", id === "nenhum" ? "" : id);
              return p;
            }, { replace: true }))}
            {lista("Em que língua", `${medida} por língua da página; carregue numa para ver só essa`, porLingua, lingua, (id) => mudar({ lingua: id === lingua ? "" : id }))}
          </div>
          <Nota>
            {`Visitas contadas desde ${data(inicio)}${inicioDosVisitantes > inicio ? `, visitantes e países desde ${data(inicioDosVisitantes)}` : ""}. `}Uma visita ao site conta-se quando alguém chega de fora; uma visita a uma página, de cada vez que ela se abre. Um visitante é uma pessoa num dia: contamos sem cookies, e por isso quem volta noutro dia conta outra vez. As suas visitas também contam.
          </Nota>
        </>
      )}
    </Pagina>
  );
}
