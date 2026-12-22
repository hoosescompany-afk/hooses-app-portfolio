import { Nota } from "../../componentes/Nota";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Icone } from "../../lib/Icone";
import { Gravador } from "../../componentes/Gravador";
import { FolhaDeAnexo } from "../../componentes/FolhaDeAnexo";
import { BotaoDeAvisos } from "../../componentes/BotaoDeAvisos";
import { Seletor } from "../../componentes/Seletor";
import { ListaDaConversa } from "../../componentes/Conversa";
import { ICONES_DOS_ANEXOS } from "../../componentes/iconesDosAnexos";
import { useResidente } from "../../residente/dados";
import { anexoDe, escrever } from "../../residente/conversa";
import { useSessao } from "../../auth/sessao";
import { data } from "../../lib/formato";
import { AUTOR_GESTAO, chegouAVigorar, fimEfectivo } from "../../dados/seed";
import type { Anexo, Mensagem } from "../../dados/seed";

/** O grupo da casa: onde se fala.
 *
 *  A página chama-se Grupo e o que lá vive é uma conversa — daí o CSS e a loja
 *  de sessão ficarem com esse nome. Um é o sítio, o outro é a coisa.
 *
 *  **O grupo e as directas.** O grupo é o que se abre primeiro: os inquilinos de
 *  contrato vivo e quem gere. À esquerda fica a lista, e de lá abre-se uma
 *  conversa com uma pessoa só. Dizia aqui que privadas não havia, por princípio;
 *  mas o que aconteceu foi as pessoas trocarem o número e a casa perder a
 *  conversa toda — combinar um duche, pedir para descer o som, falar com a
 *  gestão sobre a renda. O que se combina sobre a casa não tem de ser à frente
 *  de todos; tem é de ficar no mesmo sítio.
 *
 *  **Quem chega não lê o que veio antes.** Cada residente vê da data do seu
 *  contrato para a frente. É a regra que separa isto de um grupo de WhatsApp,
 *  onde quem entra hoje lê dois anos de casa alheia — queixas, contas,
 *  desentendimentos, fotografias de quem já saiu. A filtragem é no hook, como
 *  todas as outras.
 *
 *  **É a única página sem cabeçalho.** Não tem título, nem subtítulo, nem nota:
 *  só a lista, a conversa e a caixa de escrever. Um título a dizer "Grupo" por
 *  cima de uma lista de conversas repete o que a gaveta já disse para lá vir, e
 *  cada linha que fique em cima é uma linha de conversa que sai do ecrã — que é
 *  a razão pela qual nenhuma aplicação de mensagens tem cabeçalho de página.
 *  O `h1` fica, escondido, para quem navega com leitor de ecrã.
 *
 *  O que se escreve guarda-se na base, e chega aos outros pelo Realtime
 *  (`residente/conversa.ts`). */
export function Grupo() {
  const r = useResidente();
  const { podeVerComo } = useSessao();
  const [parametros] = useSearchParams();
  /* Qual conversa está aberta: `null` é o grupo, um id é a directa com essa
     pessoa, e `undefined` é a que a página propõe: a que o endereço pedir
     (`?com=gestao`, o "Falar com a gestão" do "Sair da casa"), e sem ele o grupo a
     quem mora lá hoje e a conversa com a gestão a quem não mora, que é a única
     onde pode escrever. Um pedido novo no endereço volta à proposta. */
  const pedida = parametros.get("com");
  const [aberta, setAberta] = useState<string | null | undefined>(undefined);
  const [pedidaAntes, setPedidaAntes] = useState(pedida);
  if (pedidaAntes !== pedida) {
    setPedidaAntes(pedida);
    setAberta(undefined);
  }
  const [texto, setTexto] = useState("");
  const [porEnviar, setPorEnviar] = useState<Anexo[]>([]);
  const [aEnviar, setAEnviar] = useState(false);
  const [recusa, setRecusa] = useState<string | null>(null);
  const [aJuntar, setAJuntar] = useState(false);
  /* Largar em cima da conversa inteira, e não só dentro da folha: é o caminho
     mais curto no computador e não abre janela nenhuma. */
  const [aLargar, setALargar] = useState(false);
  const caixa = useRef<HTMLTextAreaElement>(null);

  /* A conversa aberta só vale enquanto a outra ponta estiver na lista de quem
     se pode abordar. O estado sobrevive à troca de perfil de demonstração — com
     o mesmo papel a casca não navega, e a página não se remonta —, e sem isto a
     Rita herdava a directa que a Marta tinha aberta com o João, de outra casa, e
     o Nuno a da Rita, consigo próprio. Fora da lista volta-se ao grupo: é o
     "fecha-se sozinho" que a casca promete. Daqui para baixo lê-se esta, e não
     `aberta`. */
  /* Um pedido no endereço só vale para alguém da lista; fora dela, a proposta. */
  const pedidaNaLista = pedida !== null && r?.naConversa.some((p) => p.id === pedida && !p.eu) ? pedida : null;
  const escolhida = aberta !== undefined
    ? aberta
    : pedidaNaLista ?? (r && r.situacao !== "emVigor" ? AUTOR_GESTAO : null);
  const actual = r && escolhida !== null && r.naConversa.some((p) => p.id === escolhida && !p.eu)
    ? escolhida : null;

  /* O grupo é o que não tem destinatário; uma directa tem duas pontas e as duas
     têm de bater certo. Uma mensagem entre outras duas pessoas nunca chega aqui
     — a base e o hook já a deixaram de fora — e este filtro é a terceira tranca. */
  const todas = !r ? [] : actual === null
    ? r.conversa
    : r.diretas.filter(
      (m) => (m.autorId === r.inquilino.id && m.para === actual)
        || (m.autorId === actual && m.para === r.inquilino.id),
    ).sort((a, b) => a.enviada.localeCompare(b.enviada));

  /* A caixa cresce com o que se escreve e pára ao fim de umas linhas, como a
     do WhatsApp. Mede-se em cada mudança: põe-se a altura a `auto` para o
     `scrollHeight` deixar de contar a altura anterior, e só depois se lê. Sem
     esse passo a caixa cresce e nunca mais encolhe. */
  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [texto]);

  if (!r) return null;

  const podeEnviar = texto.trim().length > 0 || porEnviar.length > 0;
  /* No grupo só escreve quem lá mora hoje. Quem já saiu, ou ainda não entrou,
     lê a sua janela do contrato e fala com a gestão à parte — é a regra de
     `naConversa`, e valia para as directas e não para o grupo: a caixa estava
     lá, e o que se escrevia chegava a quem mora, que lê pela janela do seu
     contrato e não pela de quem escreveu. */
  const podeEscrever = actual !== null || r.situacao === "emVigor";

  async function enviar() {
    /* A segunda tranca: sem a caixa não se chega aqui, mas um filtro na página
       é um filtro que alguém tira um dia sem pensar. */
    if (!podeEnviar || !podeEscrever || !r || aEnviar) return;
    /* A caixa esvazia-se logo, como em qualquer conversa; se a base recusar, o
       que se escreveu volta, com a razão por cima. */
    const oTexto = texto;
    const osAnexos = porEnviar;
    setTexto("");
    setPorEnviar([]);
    setRecusa(null);
    setAEnviar(true);
    const razao = await escrever({
      casaId: r.casa.id,
      autorId: r.inquilino.id,
      para: actual ?? undefined,
      texto: oTexto.trim() || undefined,
      anexos: osAnexos.length > 0 ? osAnexos : undefined,
    });
    setAEnviar(false);
    if (razao) {
      setTexto(oTexto);
      setPorEnviar(osAnexos);
      setRecusa(razao);
      return;
    }
    for (const a of osAnexos) if (a.ficheiro) URL.revokeObjectURL(a.url);
  }

  const comQuem = actual === null ? null : r.naConversa.find((p) => p.id === actual);

  return (
    <>
      <h1 className="o-sr-only">
        {comQuem ? `Conversa com ${comQuem.nome}` : "Grupo da casa"}
      </h1>

      {/* A lista à esquerda e a conversa à direita, como no WhatsApp Web. No
          telemóvel não há largura para duas colunas: a lista deita-se numa fila
          que rola na horizontal por cima da conversa, que é a forma de manter as
          pessoas à vista sem gastar meio ecrã com elas. */}
      <div className="grupo">
        {/* O selector das conversas. Nasceu aqui e é hoje o de toda a app
            (componentes/Seletor.tsx), com as regras que daqui saíram: a calha
            do tamanho do que leva, as setas dentro dela só do lado onde há
            mais, o bordo esbatido, e a cara de cada um. Aqui é de separadores,
            porque a escolha troca a conversa que está por baixo. */}
        <Seletor
          modo="separadores"
          rotulo="Conversas"
          classe="grupo__menu"
          rotulosDasSetas={["Ver as conversas anteriores", "Ver mais conversas"]}
          opcoes={[
            { id: null, nome: "Grupo da casa", icone: "home" },
            ...r.naConversa.filter((p) => !p.eu).map((p) => ({
              id: p.id, nome: p.nome, abaixo: p.abaixo, pessoa: true, fotografia: p.fotografia,
            })),
          ]}
          escolhida={actual}
          aoEscolher={(id) => setAberta(id)}
        />

        <div
          className="grupo__janela"
          data-a-largar={aLargar ? "" : undefined}
          /* Sem caixa de escrever, largar não junta nada — o anexo ficava à
             espera, escondido, e aparecia na conversa seguinte. O
             `preventDefault` fica nos dois casos: sem ele, o browser abria o
             ficheiro no lugar da app. */
          onDragOver={(e) => { e.preventDefault(); if (podeEscrever) setALargar(true); }}
          onDragLeave={(e) => {
            /* Só quando se sai mesmo da janela, e não ao passar de um balão para
               o seguinte: o `dragleave` dispara em cada filho. */
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setALargar(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setALargar(false);
            if (!podeEscrever) return;
            const lista = [...e.dataTransfer.files];
            if (lista.length > 0) setPorEnviar((x) => [...x, ...lista.map((f) => anexoDe(f))]);
          }}
        >
      <ListaDaConversa
        conversa={actual ?? "grupo"}
        mensagens={todas}
        eMinha={(m) => m.autorId === r.inquilino.id}
        quem={(m) => nomeDe(m, r)}
        antes={<Nota>{quemLe(actual, r.casa.regime === "inteira", podeVerComo)}</Nota>}
      />

      {/* Fora do contrato, a barra fica no sítio dela, com o mesmo vidro, e diz
          porquê, em vez de uma caixa que escreve para quem já não é vizinho, ou
          ainda não é. Na directa com a gestão a caixa volta. */}
      {!podeEscrever ? (
      <div className="conversa__escrever">
        <p className="o-caption">
          {r.situacao === "porComecar"
            ? `O grupo é de quem mora na casa, e escreve-se nele a partir de ${data(r.contrato.inicio)}. `
              + `Até lá, pode falar à parte com ${r.nomeDaGestao}.`
            : !chegouAVigorar(r.contrato)
              ? `O grupo é de quem mora na casa, e o contrato não chegou a começar. Com ${r.nomeDaGestao} pode falar `
                + "à parte."
              : `O grupo é de quem mora na casa, e o contrato terminou a ${data(fimEfectivo(r.contrato))}. `
                + `Com ${r.nomeDaGestao} pode continuar a falar à parte.`}
        </p>
      </div>
      ) : (
      <div className="conversa__escrever">
        {porEnviar.length > 0 && (
          <ul className="conversa__espera">
            {porEnviar.map((a) => (
              <li key={a.url} className="conversa__espera-item">
                <Icone nome={ICONES_DOS_ANEXOS[a.tipo]} tamanho={16} />
                <span className="conversa__espera-nome">{a.nome}</span>
                <button
                  type="button"
                  className="o-btn o-btn--icon o-btn--ghost o-pressable"
                  aria-label={`Tirar ${a.nome}`}
                  onClick={() => setPorEnviar((x) => x.filter((y) => y.url !== a.url))}
                >
                  <Icone nome="close" tamanho={16} />
                </button>
              </li>
            ))}
          </ul>
        )}

        {/* `data-a-escrever` diz à barra que já há alguma coisa para mandar. No
            telemóvel, é o que faz o microfone e o sino saírem de cena para o campo
            crescer — o mesmo que o WhatsApp faz, e pela mesma razão: a partir do
            momento em que se escreve, o gesto seguinte é enviar e mais nenhum. */}
        {recusa && <Nota tom="alerta">{recusa}</Nota>}
        <div className="conversa__barra" data-a-escrever={podeEnviar ? "" : undefined}>
          {/* O clipe abre a folha da casa, e não a janela do sistema. A janela
              continua a existir — é do sistema operativo e nenhum browser deixa
              mudá-la — mas passa a ser o último passo em vez do primeiro, e vai
              já filtrada. */}
          <button
            type="button"
            className="o-btn o-btn--icon o-btn--ghost o-pressable"
            aria-label="Adicionar à conversa"
            onClick={() => setAJuntar(true)}
          >
            <Icone nome="attach" tamanho={20} />
          </button>

          <Gravador aoGravar={(f, s) => setPorEnviar((x) => [...x, anexoDe(f, s)])} />

          {/* O sino vive aqui, entre os controlos, e não numa faixa por cima da
              conversa. Desaparece assim que a permissão estiver decidida. */}
          <BotaoDeAvisos />

          {/* Uma caixa de várias linhas, e o Enter parte a linha em vez de
              enviar. É o que o WhatsApp faz no telemóvel, que é onde quase toda a
              gente escreve, e é o comportamento que evita a mensagem enviada a
              meio de uma frase — o erro que ninguém consegue desfazer.
              Envia-se pelo botão. No computador, quem escreve depressa tem o
              atalho de sempre: Ctrl ou Cmd com Enter. É acrescento e não
              substituição — quem não o souber não perde nada. */}
          <textarea
            ref={caixa}
            className="o-textarea conversa__campo"
            value={texto}
            rows={1}
            placeholder="Escreva uma mensagem"
            aria-label="Escreva uma mensagem"
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); enviar(); }
            }}
            /* Colar uma imagem da área de transferência junta-a como anexo. É como
               metade das capturas de ecrã chega a uma conversa, e não abre janela
               nenhuma. Texto colado segue o caminho de sempre. */
            onPaste={(e) => {
              const colados = [...e.clipboardData.files];
              if (colados.length === 0) return;
              e.preventDefault();
              setPorEnviar((x) => [...x, ...colados.map((f) => anexoDe(f))]);
            }}
          />

          <button
            type="button"
            /* Sem `--primary`: este botão deixou de ser a pílula de tinta e passou
               a ter cor própria. A razão está no `casca.css`, ao lado da regra. */
            className={`o-btn o-btn--icon conversa__enviar o-pressable${aEnviar ? " is-loading" : ""}`}
            aria-label="Enviar"
            disabled={!podeEnviar || aEnviar}
            onClick={enviar}
          >
            {/* Seta para cima e não avião de papel: o sprite da casa não tem
                avião, e o que lá estava — `send` — não existe, o que deixava o
                botão mais usado da página a mostrar um quadrado vazio. A seta
                para cima é verdadeira aqui: a caixa está em baixo e a mensagem
                sobe para a conversa. */}
            <Icone nome="arrowUp" tamanho={20} />
          </button>
        </div>
      </div>
      )}
        </div>
      </div>

      <FolhaDeAnexo
        aberta={aJuntar}
        aoFechar={() => setAJuntar(false)}
        aoJuntar={(novos) => setPorEnviar((x) => [...x, ...novos])}
      />
    </>
  );
}

function nomeDe(m: Mensagem, r: NonNullable<ReturnType<typeof useResidente>>) {
  /* O mesmo nome que o selector mostra. Dizer "Gestão da casa" no balão e
     "Bruno Ambrósio" na pílula era a mesma pessoa com dois nomes no mesmo ecrã.
     Numa resposta da gestão, o nome com que se escreveu (`voz`): um balão antigo
     com outro nome é quem respondeu nessa altura, e é de propósito; o selector
     continua com o de hoje, porque é com quem se fala agora. */
  if (m.autorId === AUTOR_GESTAO) return m.voz ?? r.nomeDaGestao;
  if (m.autorId === r.inquilino.id) return "Você";
  return r.vizinho(m.autorId).nome || "Alguém";
}

/** Quem lê a conversa aberta, dito antes da primeira mensagem, com a regra que a
 *  base aplica (caderno da caixa de entrada, secção 4). Na demonstração a gestão
 *  lê todas, para ver a app pelos olhos de cada um, e di-lo. */
function quemLe(aberta: string | null, casaInteira: boolean, demonstracao: boolean): string {
  if (demonstracao) return "Na demonstração, a gestão lê todas as conversas, para ver a app pelos olhos de cada um.";
  if (aberta === AUTOR_GESTAO) return "Lêem esta conversa você e as pessoas da gestão. Mais ninguém da casa a lê.";
  if (aberta !== null) return "Só vocês os dois lêem esta conversa. A gestão não a lê.";
  return casaInteira
    ? "Lêem o que se escreve aqui as pessoas da gestão e quem tem o contrato da casa no dia em que se escreve."
    : "Lêem o que se escreve aqui as pessoas da gestão e quem mora na casa no dia em que se escreve, também "
      + "depois de sair.";
}
