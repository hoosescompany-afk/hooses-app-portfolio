import { useId, useState } from "react";
import { BotaoDeGuardar } from "../componentes/BotaoDeGuardar";
import { CampoDoFormulario } from "../componentes/CampoDoFormulario";
import { Folha } from "../componentes/Folha";
import { Nota } from "../componentes/Nota";
import { Icone } from "../lib/Icone";
import { gravarPessoa, juntarInteresse } from "./loja";
import { AREAS, CASAS, ORIGENS, ORIGENS_A_MAO, areaDe, numeroDoWhatsApp, problemasDaPessoa } from "./modelo";
import type { Area, Origem, Pessoa, PessoaEscrita } from "./modelo";

/** A casa do portefólio de uma área: enquanto houver uma só, é essa, sem se perguntar. */
const casaDaArea = (area: Area) => (areaDe(area).temCasa ? CASAS[0].id : null);

/** "Novo contacto" e "Editar": o que a pessoa quer, e depois dois campos. Aberta numa área, a área já vem escolhida; em
 *  "Todas", pergunta-se, que é ela que decide o caminho e o que se lhe escreve. */
export function FolhaDaPessoa({ aberta, pessoa, area, pessoas, aoFechar, aoAbrir }: {
  aberta: boolean; area: Area | null; pessoa: Pessoa | null; pessoas: Pessoa[]; aoFechar: () => void; aoAbrir: (interesse: string) => void;
}) {
  return (
    <Folha aberta={aberta} aoFechar={aoFechar} titulo={pessoa ? "Editar contacto" : "Novo contacto"}>
      {aberta && <Formulario key={pessoa?.interesse ?? "nova"} pessoa={pessoa} area={area} pessoas={pessoas} aoAbrir={aoAbrir} />}
    </Folha>
  );
}

function Formulario({ pessoa, area, pessoas, aoAbrir }: { pessoa: Pessoa | null; area: Area | null; pessoas: Pessoa[]; aoAbrir: (interesse: string) => void }) {
  const id = useId();
  const [e, setE] = useState<Omit<PessoaEscrita, "area"> & { area: Area | null }>(pessoa
    ? { nome: pessoa.nome, email: pessoa.email ?? "", telefone: pessoa.telefone ?? "", area: pessoa.area, casa: pessoa.casa, origem: pessoa.origem, avisos: !!pessoa.avisosEm, nota: pessoa.nota }
    : { nome: "", email: "", telefone: "", area, casa: area && casaDaArea(area), origem: "whatsapp", avisos: false, nota: "" });
  const [tentou, setTentou] = useState(false);
  const [recusa, setRecusa] = useState<string | null>(null);
  const email = e.email.trim().toLowerCase();
  /* Um dos outros emails da própria ficha não se escreve por cima do principal: troca-se, que cada um traz a sua autorização. */
  const problemas = { ...problemasDaPessoa(e), ...(email && pessoa?.outros.some((o) => o.email === email) ? { email: "Este email já está nesta ficha. Torne-o principal nos contactos dela." } : {}) };
  const erros = tentou ? problemas : {};
  const tomadas = pessoa ? pessoas.filter((p) => p.id === pessoa.id && p.interesse !== pessoa.interesse).map((p) => p.area) : [];
  const numero = numeroDoWhatsApp(e.telefone);
  const repetidas = pessoas.filter((p) => p.id !== pessoa?.id && [p, ...p.outros].some((c) => (email && c.email === email) || (numero && numeroDoWhatsApp(c.telefone) === numero)));
  const jaExiste = repetidas.find((p) => p.area === e.area) ?? repetidas[0];
  const mudar = (x: Partial<typeof e>) => setE((a) => ({ ...a, ...x }));

  async function guardar() {
    setTentou(true);
    if (!e.area) requestAnimationFrame(() => document.getElementById(`${id}-area`)?.scrollIntoView({ block: "center" }));
    if (!e.area || Object.keys(problemas).length) return;
    const r = await gravarPessoa({ ...e, area: e.area }, pessoa);
    if (r.ok) aoAbrir(r.interesse); else setRecusa(r.razao);
  }

  return (
    <form className="hoob-formulario" noValidate onSubmit={(ev) => { ev.preventDefault(); void guardar(); }}>
      <fieldset className="hoob-escolha hoob-escolha--areas" aria-describedby={tentou && !e.area ? `${id}-area` : undefined}>
        <legend>O que lhe interessa</legend>
        {AREAS.map((a) => (
          <label key={a.id}><input type="radio" name={`${id}-area`} checked={e.area === a.id} disabled={tomadas.includes(a.id)} onChange={() => mudar({ area: a.id, casa: casaDaArea(a.id) })} />
            <span><Icone nome={a.icone} /><strong>{a.nome}</strong>{a.quem}</span></label>
        ))}
        {tentou && !e.area && <div id={`${id}-area`} className="hoob-escolha__erro" role="alert"><Nota tom="alerta">Escolha o que interessa a esta pessoa.</Nota></div>}
      </fieldset>
      <CampoDoFormulario id={`${id}-nome`} rotulo="Nome" erro={erros.nome}>
        {(l) => <input {...l} className="o-input" autoComplete="off" autoFocus={!!area && !pessoa} value={e.nome} onChange={(ev) => mudar({ nome: ev.target.value })} />}
      </CampoDoFormulario>
      <div className="hoob-formulario__par">
        <CampoDoFormulario id={`${id}-telefone`} rotulo="Telemóvel" erro={erros.telefone}>
          {(l) => <input {...l} className="o-input" type="tel" inputMode="tel" autoComplete="off" value={e.telefone} onChange={(ev) => mudar({ telefone: ev.target.value })} />}
        </CampoDoFormulario>
        <CampoDoFormulario id={`${id}-email`} rotulo="Email" erro={erros.email} opcional>
          {(l) => <input {...l} className="o-input" type="email" inputMode="email" autoComplete="off" value={e.email} onChange={(ev) => mudar({ email: ev.target.value })} />}
        </CampoDoFormulario>
      </div>
      {jaExiste && (
        <div className="hoob__erro"><Nota tom="aviso">{jaExiste.nome} já está na lista{e.area && jaExiste.area !== e.area ? `, em ${areaDe(jaExiste.area).nome}` : ""}.</Nota>
          {e.area && !pessoa && jaExiste.area !== e.area
            ? <button type="button" className="o-btn o-btn--secondary o-btn--sm" onClick={async () => { const r = await juntarInteresse(jaExiste, e.area!, e.casa, e.origem); if (r.ok) aoAbrir(r.interesse); else setRecusa(r.razao); }}>Juntar {areaDe(e.area).nome} à ficha</button>
            : <button type="button" className="o-btn o-btn--secondary o-btn--sm" onClick={() => aoAbrir(jaExiste.interesse)}>Abrir a ficha</button>}</div>
      )}
        <CampoDoFormulario id={`${id}-origem`} rotulo="Por onde chegou">
          {(l) => <span className="o-select-wrap"><select {...l} className="o-select" value={e.origem} onChange={(ev) => mudar({ origem: ev.target.value as Origem })}>
            {(ORIGENS_A_MAO.some((o) => o.id === e.origem) ? ORIGENS_A_MAO : ORIGENS).map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}</select></span>}
        </CampoDoFormulario>
      {!pessoa && (
        <>
          <CampoDoFormulario id={`${id}-nota`} rotulo="Nota" opcional>
            {(l) => <textarea {...l} className="o-textarea" rows={2} maxLength={4000} value={e.nota} onChange={(ev) => mudar({ nota: ev.target.value })} />}
          </CampoDoFormulario>
          <label className="o-choice"><input type="checkbox" checked={e.avisos} onChange={(ev) => mudar({ avisos: ev.target.checked })} /><span className="o-choice__box" /><span className="o-choice__text">A pessoa disse que quer receber novidades da Hooses</span></label>
        </>
      )}
      {recusa && <Nota tom="alerta">{recusa}</Nota>}
      <div className="hoob-registo__botoes"><BotaoDeGuardar className="o-btn o-btn--primary" aoCarregar={guardar}>{pessoa ? "Guardar" : "Guardar contacto"}</BotaoDeGuardar></div>
    </form>
  );
}
