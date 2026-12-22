import { useId, useState } from "react";
import { BotaoDeGuardar } from "../componentes/BotaoDeGuardar";
import { CampoDoFormulario } from "../componentes/CampoDoFormulario";
import { Folha } from "../componentes/Folha";
import { Nota } from "../componentes/Nota";
import { Icone } from "../lib/Icone";
import { contagem } from "../lib/formato";
import { contarWhatsApp, enviarEmail, novoEnvio } from "./loja";
import { areaDe, comONome, estadoDe, ligacaoDoWhatsApp, numeroDoWhatsApp, porArea, porqueNaoRecebe } from "./modelo";
import type { Natureza, Pessoa } from "./modelo";
import type { Parecida } from "./repetidos";

/** Escrever a várias pessoas de uma vez: as que os filtros deixaram à vista.
 *
 *  **Por email**, segue sozinho, um a cada pessoa, com o nome dela e a ligação para deixar de receber. **Pelo WhatsApp**,
 *  enquanto o número não estiver ligado ao Hoob, abre-se uma conversa de cada vez, com a mensagem já escrita.
 *  Quem não pode receber diz-se, e porquê, e não entra na conta. E, com pessoas de áreas diferentes, avisa: quem quer
 *  arrendar um quarto não espera uma mensagem sobre a app. **Ao mesmo telemóvel abre-se uma conversa só**: as outras
 *  pessoas desse número ficam por marcar, e é quem envia que decide se lhes escreve também. */
export function FolhaDoEnvio({ aberta, pessoas, parecidas, aoFechar }: { aberta: boolean; pessoas: Pessoa[]; parecidas: Map<string, Parecida[]>; aoFechar: () => void }) {
  const id = useId();
  const [envio] = useState(novoEnvio);
  const [canal, setCanal] = useState<"email" | "whatsapp">("email");
  const [natureza, setNatureza] = useState<Natureza>("pedido");
  const [assunto, setAssunto] = useState("");
  const [texto, setTexto] = useState("Olá {nome},\n\n");
  const [fora, setFora] = useState<string[]>([]);
  const [dentro, setDentro] = useState<string[]>([]);
  const [passo, setPasso] = useState<"escrever" | "confirmar" | "whatsapp" | "feito">("escrever");
  const [abertas, setAbertas] = useState<string[]>([]);
  const [tentou, setTentou] = useState(false);
  const [recusa, setRecusa] = useState<string | null>(null);
  const [feito, setFeito] = useState("");

  const recebem = pessoas.filter((p) => !porqueNaoRecebe(p, canal, natureza));
  const naoRecebem = pessoas.filter((p) => porqueNaoRecebe(p, canal, natureza));
  /* No WhatsApp, quem tem o número de alguém que já está acima na lista. */
  const aMesma = (p: Pessoa) => (canal === "whatsapp" ? recebem.slice(0, recebem.indexOf(p)).find((x) => numeroDoWhatsApp(x.telefone) === numeroDoWhatsApp(p.telefone)) : undefined);
  const escolhida = (p: Pessoa) => !fora.includes(p.id) && (!aMesma(p) || dentro.includes(p.id));
  const trocar = (p: Pessoa) => {
    const tira = escolhida(p);
    setFora((f) => (tira ? [...f, p.id] : f.filter((x) => x !== p.id)));
    setDentro((d) => (tira ? d.filter((x) => x !== p.id) : [...d, p.id]));
  };
  const escolhidas = recebem.filter(escolhida);
  const deFora = recebem.filter((p) => aMesma(p) && !escolhida(p) && !fora.includes(p.id)).length;
  const emDobro = escolhidas.filter((p) => parecidas.get(p.id)?.some((x) => !x.diferentes && escolhidas.some((y) => y.id === x.id)));
  const n = escolhidas.length;
  const areas = porArea(escolhidas);
  const faltaAssunto = canal === "email" && !assunto.trim();
  const faltaTexto = !texto.replace(/\{\s*nome\s*\}/gi, "").replace(/ol[áa]|[\s,.!]/gi, "");

  function seguir() {
    setTentou(true);
    if (faltaAssunto || faltaTexto || !n) return;
    setPasso(canal === "email" ? "confirmar" : "whatsapp");
  }

  const exemplo = escolhidas[0];
  const titulo = { escrever: "Escrever a vários contactos", confirmar: `Enviar a ${contagem(n, "contacto", "contactos")}?`, whatsapp: "Abrir as conversas", feito: "Está feito" }[passo];

  return (
    <Folha aberta={aberta} aoFechar={aoFechar} titulo={titulo} classe="hoob-ficha"
      subtitulo={passo === "whatsapp" ? `${abertas.length} de ${n} abertas` : undefined}>
      <div className="hoob-formulario">
        {passo === "escrever" && (
          <>
            <div className="hoob-escolha" role="radiogroup" aria-label="Por onde">
              {([["email", "mail", "Email", "Segue sozinho, um a cada contacto"], ["whatsapp", "chat", "WhatsApp", "Abre cada conversa, já escrita"]] as const).map(([c, icone, nome, dica]) => (
                <label key={c}><input type="radio" name={`${id}-canal`} checked={canal === c} onChange={() => setCanal(c)} />
                  <span><Icone nome={icone} /><strong>{nome}</strong>{dica}</span></label>
              ))}
            </div>
            <div className="hoob-escolha" role="radiogroup" aria-label="Sobre o quê">
              {([["pedido", "Sobre o que pediram", "Visitas, quartos disponíveis, respostas"], ["novidades", "Novidades da Hooses", "Só a quem autorizou"]] as const).map(([x, nome, dica]) => (
                <label key={x}><input type="radio" name={`${id}-natureza`} checked={natureza === x} onChange={() => setNatureza(x)} />
                  <span><strong>{nome}</strong>{dica}</span></label>
              ))}
            </div>
            {canal === "email" && (
              <CampoDoFormulario id={`${id}-assunto`} rotulo="Assunto" erro={tentou && faltaAssunto ? "Falta o assunto." : null}>
                {(l) => <input {...l} className="o-input" maxLength={200} value={assunto} onChange={(e) => setAssunto(e.target.value)} />}
              </CampoDoFormulario>
            )}
            <CampoDoFormulario id={`${id}-texto`} rotulo="Mensagem" dica="{nome} passa a ser o primeiro nome de cada contacto." erro={tentou && faltaTexto ? "Falta escrever a mensagem." : null}>
              {(l) => <textarea {...l} className="o-textarea" rows={7} maxLength={5000} value={texto} onChange={(e) => setTexto(e.target.value)} />}
            </CampoDoFormulario>
            <details className="hoob-recebem">
              <summary><strong>{contagem(n, "contacto recebe", "contactos recebem")}</strong>{naoRecebem.length > 0 && `, ${naoRecebem.length} não`}<Icone nome="chevronDown" tamanho={16} /></summary>
              <ul>
                {recebem.map((p) => (
                  <li key={p.id}><label className="o-choice"><input type="checkbox" checked={escolhida(p)} onChange={() => trocar(p)} /><span className="o-choice__box" /><span className="o-choice__text">{p.nome}{aMesma(p) && <small> mesmo telemóvel que {aMesma(p)!.nome}</small>}</span></label>
                    <span className="hoob-recebem__estado" data-estado={p.estado}>{areas.length > 1 && `${areaDe(p.area).nome} · `}{estadoDe(p.estado, p.area).nome}</span></li>
                ))}
                {naoRecebem.map((p) => <li key={p.id} className="is-fora"><span>{p.nome}</span><span>{porqueNaoRecebe(p, canal, natureza)}</span></li>)}
              </ul>
            </details>
            {areas.length > 1 && <Nota tom="aviso">Estes contactos vieram por motivos diferentes: {areas.map((a) => `${a.nome} ${a.conta}`).join(", ")}. Escreva algo que sirva a todos, ou escolha primeiro uma área.</Nota>}
            {deFora > 0 && <Nota tom="aviso">{deFora === 1 ? "Um contacto tem o telemóvel de outro desta lista e ficou" : `${deFora} contactos têm o telemóvel de outro desta lista e ficaram`} por marcar, para o mesmo número não receber duas vezes. Se quiser escrever-lhe também, marque-o na lista de quem recebe.</Nota>}
            {emDobro.length > 0 && <Nota tom="aviso">{emDobro.map((p) => p.nome).join(", ")}: há fichas com o mesmo telemóvel que podem ser a mesma pessoa, e assim recebe mais do que uma vez. Compare-as antes, ou desmarque uma.</Nota>}
            {tentou && n === 0 && <Nota tom="aviso">Nenhum destes contactos pode receber esta mensagem.</Nota>}
            <div className="hoob-registo__botoes"><button type="button" className="o-btn o-btn--primary" onClick={seguir}>{canal === "email" ? "Rever o email" : "Continuar"}</button></div>
          </>
        )}

        {passo === "confirmar" && exemplo && (
          <>
            <p>Como {exemplo.nome} o vai ler:</p>
            <div className="hoob-previa"><strong>{comONome(assunto, exemplo.nome)}</strong><p>{comONome(texto, exemplo.nome).trim()}</p></div>
            <Nota>Cada contacto recebe o seu, sem ver os outros. As respostas chegam a info@hooses.com.</Nota>
            {recusa && <Nota tom="alerta">{recusa}</Nota>}
            <div className="hoob-registo__botoes">
              <button type="button" className="o-btn o-btn--ghost" onClick={() => { setPasso("escrever"); setRecusa(null); }}>Voltar</button>
              <BotaoDeGuardar className="o-btn o-btn--primary" aoCarregar={async () => {
                const r = await enviarEmail({ id: envio, natureza, area: areas.length === 1 ? areas[0].id : null, assunto: assunto.trim(), texto: texto.trim(), pessoas: escolhidas.map((p) => p.id) });
                if (!r.ok) { setRecusa(r.razao); return; }
                setFeito(`O email seguiu para ${contagem(r.enviados, "contacto", "contactos")}.${r.falhados ? ` ${contagem(r.falhados, "não foi aceite", "não foram aceites")}: veja o histórico de cada um.` : ""}`);
                setPasso("feito");
              }}>Enviar agora</BotaoDeGuardar>
            </div>
          </>
        )}

        {passo === "whatsapp" && (
          <>
            <Nota>Cada botão abre a conversa com a mensagem escrita. No WhatsApp, carregue em enviar e volte aqui para a seguinte.</Nota>
            <ul className="hoob-fila">
              {escolhidas.map((p) => {
                const ja = abertas.includes(p.id);
                const mensagem = comONome(texto, p.nome).trim();
                return (
                  <li key={p.id}><span>{p.nome}</span>
                    <a className={`o-btn o-btn--sm ${ja ? "o-btn--ghost" : "o-btn--primary"}`} href={ligacaoDoWhatsApp(p.telefone, mensagem)!} target="_blank" rel="noopener"
                      onClick={() => { if (!ja) { setAbertas((a) => [...a, p.id]); void contarWhatsApp(p, mensagem); } }}>
                      <Icone nome={ja ? "check" : "chat"} tamanho={16} />{ja ? "Aberta" : "Abrir conversa"}</a></li>
                );
              })}
            </ul>
            <div className="hoob-registo__botoes"><button type="button" className="o-btn o-btn--secondary" onClick={aoFechar}>Fechar</button></div>
          </>
        )}

        {passo === "feito" && (
          <><p role="status">{feito} Ficou no histórico de cada um.</p>
            <div className="hoob-registo__botoes"><button type="button" className="o-btn o-btn--primary" onClick={aoFechar}>Fechar</button></div></>
        )}
      </div>
    </Folha>
  );
}
