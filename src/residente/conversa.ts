import { useEffect, useRef } from "react";
import type { Anexo, Mensagem, TipoDeAnexo } from "../dados/seed";
import { ALFABETO_DAS_LIGACOES, AUTOR_GESTAO } from "../dados/seed";
import { isoLocal } from "../lib/formato";
import { json } from "../lib/linhas";
import { criarLojaDaBase, lerOrganizacaoAtiva, lerTodas } from "../lib/lojaDaBase";
import { erroDaBase, ligacao } from "../lib/supabase";
import type { Database } from "../lib/tiposDaBase";
import { criarAssinador, criarNovasTentativas, enderecoDaApp } from "../lib/ligacoesAssinadas";
import { paraSubir, tipoDoAnexo, tipoDoFicheiro } from "../lib/tiposDeFicheiro";

/** As mensagens da casa: o grupo e as conversas directas, com os anexos.
 *
 *  **Na base de dados**, desde a fase 4 da passagem ao servidor (migração
 *  `20261012222600_mensagens_e_casa.sql`), na tabela `mensagens`, em memória
 *  (`lib/lojaDaBase.ts`), e com o Realtime a trazer as que chegam. A base diz quem
 *  lê o quê: o grupo de uma casa só a quem lá tem contrato, e só nas datas dele;
 *  uma directa só às duas pontas — nem a gestão a lê quando não é com ela, menos
 *  na demonstração, onde vê a app pelos olhos de um residente. Escrever
 *  passa por uma função da base (`enviar_mensagem`), que confere quem escreve, que
 *  no grupo só escreve quem mora lá hoje, e que à parte só se fala com quem mora lá
 *  hoje (ou com a gestão).
 *
 *  **Os anexos vão para o armazenamento de ficheiros**, no contentor privado
 *  `anexos`, em `<organização>/<mensagem>/<nome>`, antes de a mensagem se gravar;
 *  lê-os quem lê a mensagem, por ligações assinadas. Os do exemplo são ficheiros
 *  da app e ficam como estão.
 *
 *  **Desde 21 de outubro de 2026** (as três migrações `…_mensagens_seguranca_…`), a
 *  base confere cada anexo — um caminho na pasta desta mensagem, num ficheiro
 *  guardado por quem envia, de um tipo da lista (`lib/tiposDeFicheiro.ts`), dez no
 *  máximo — e recusa um endereço; guarda o id do ficheiro (`objeto`), e só lê esse
 *  ficheiro quem lê a mensagem que o lista, ou quem o guardou; e a pasta de uma
 *  mensagem enviada não recebe mais ficheiros, por isso um anexo não se troca
 *  depois de enviado (apagado por quem o mandou, fica sem endereço). Quem gravou a
 *  mensagem guarda-se fora da API (`privado.autoria_das_mensagens`). A leitura pede
 *  as colunas uma a uma (`COLUNAS`): uma coluna nova não chega a quem lê sem se
 *  pedir. */

const COLUNAS = "id, organizacao_id, casa_id, autor_id, para, texto, anexos, enviada, voz_da_gestao";

type Linha = Pick<Database["public"]["Tables"]["mensagens"]["Row"],
  "id" | "organizacao_id" | "casa_id" | "autor_id" | "para" | "texto" | "anexos" | "enviada" | "voz_da_gestao">;

const CONTENTOR = "anexos";
/** O máximo da base e o do contentor `anexos` (26 214 400 bytes). */
const MAXIMO_DE_ANEXOS = 10;
const MAXIMO_DO_ANEXO = 25 * 1024 * 1024;

type AnexoGuardado = { tipo: TipoDeAnexo; nome: string; caminho?: string; url?: string; segundos?: number; bytes?: number };

function anexosDaLinha(anexos: unknown): AnexoGuardado[] {
  return Array.isArray(anexos) ? (anexos as AnexoGuardado[]).filter((a) => a && typeof a.nome === "string") : [];
}

/* As ligações assinadas guardam-se de uma leitura para a seguinte
   (`lib/ligacoesAssinadas.ts`). Um ficheiro enviado já não se troca no mesmo
   caminho, e por isso uma ligação guardada é sempre a do ficheiro da mensagem. */
const ligacoesAssinadas = criarAssinador(CONTENTOR);

function mensagemDaLinha(l: Linha, ligacoes: ReadonlyMap<string, string>, falhados: ReadonlySet<string>): Mensagem {
  const anexos: Anexo[] = anexosDaLinha(l.anexos).map((a) => ({
    tipo: a.tipo,
    nome: a.nome,
    url: a.caminho ? ligacoes.get(a.caminho) ?? "" : enderecoDaApp(a.url),
    ...(a.caminho ? { caminho: a.caminho } : {}),
    ...(a.caminho && falhados.has(a.caminho) ? { naoAbriu: true } : {}),
    ...(a.segundos !== undefined ? { segundos: a.segundos } : {}),
    ...(a.bytes !== undefined ? { bytes: a.bytes } : {}),
  }));
  return {
    id: l.id,
    casaId: l.casa_id,
    autorId: l.autor_id,
    ...(l.para ? { para: l.para } : {}),
    ...(l.texto ? { texto: l.texto } : {}),
    ...(anexos.length > 0 ? { anexos } : {}),
    enviada: isoLocal(new Date(l.enviada)),
    ...(l.voz_da_gestao ? { voz: l.voz_da_gestao } : {}),
  };
}

const loja = criarLojaDaBase<Mensagem[]>({
  nome: "mensagens",
  vazio: [],
  tabelas: [{ tabela: "mensagens" }],
  carregar: async (organizacao) => {
    try {
      const linhas = await lerTodas<Linha>((de, ate) => ligacao().from("mensagens").select(COLUNAS)
        .eq("organizacao_id", organizacao).order("enviada").order("id").range(de, ate));
      const { ligacoes, falhados } = await ligacoesAssinadas(
        organizacao,
        linhas.flatMap((l) => anexosDaLinha(l.anexos).flatMap((a) => (a.caminho ? [a.caminho] : []))),
      );
      /* Os que não abriram tentam outra vez sozinhos, numa leitura silenciosa, de
         cada vez mais espaçada; uma leitura que os abre volta ao princípio. */
      tentarOutraVez(falhados.size);
      return linhas.map((l) => mensagemDaLinha(l, ligacoes, falhados));
    } catch (causa) {
      /* Uma leitura que falha (a rede) também tenta outra vez: sem isso, uma
         nova tentativa sem rede era a última. */
      tentarOutraVez(1);
      throw causa;
    }
  },
});

const tentarOutraVez = criarNovasTentativas(() => loja.recarregar());

/** Lê outra vez as mensagens da organização, sem esperar pelo Realtime: a caixa de
 *  entrada pede-o quando a base recusa marcar uma conversa porque chegou uma
 *  mensagem que a ficha ainda não mostrava (um aviso do Realtime perdido). */
export const recarregarMensagens = () => loja.recarregar();

/** As mensagens que quem está na sessão pode ler, da mais antiga para a mais
 *  recente. */
export const useMensagens = () => loja.use();

function aoAcaso(tamanho: number): string {
  const bytes = new Uint8Array(tamanho);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => ALFABETO_DAS_LIGACOES[b % ALFABETO_DAS_LIGACOES.length]).join("");
}

function paraOCaminho(nome: string): string {
  let binario = "";
  for (const byte of new TextEncoder().encode(nome)) binario += String.fromCharCode(byte);
  return btoa(binario).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Se a mensagem já está na base: depois de uma falha de rede no envio, a função
 *  pode ter gravado a mensagem sem a resposta chegar. `null` quando nem isso se
 *  consegue saber. */
async function jaGravada(id: string): Promise<boolean | null> {
  const { data, error } = await ligacao().from("mensagens").select("id").eq("id", id).maybeSingle();
  return error ? null : data !== null;
}

/* A mesma frase da base (`privado.anexos_conferidos`), com o que se aceita. */
const FRASE_DO_TIPO = "mande-o como fotografia (JPEG, PNG, WebP, GIF, HEIC), vídeo (MP4, MOV, WebM), áudio, PDF, "
  + "documento do Office ou do LibreOffice, texto ou zip.";

/** O que impede os anexos de seguir, antes de se guardar o que quer que seja: as
 *  mesmas regras da base e do contentor, com o nome do ficheiro na frase (a base
 *  só as diz depois de tudo subir, e o contentor numa frase que mandava tentar
 *  outra vez). */
function problemaDosAnexos(anexos: readonly Anexo[]): string | null {
  if (anexos.length > MAXIMO_DE_ANEXOS) return `Uma mensagem leva no máximo ${MAXIMO_DE_ANEXOS} anexos.`;
  for (const a of anexos) {
    /* Um anexo vai sempre com o ficheiro, que se guarda na pasta desta mensagem:
       a base recusa um endereço, ou o caminho de outra mensagem. Nenhum ecrã
       manda um sem ficheiro, e por isso não se reenvia o que já foi. */
    if (!a.ficheiro) return "Um dos anexos já não está à mão. Tire-o e escolha-o outra vez.";
    if (!tipoDoAnexo(tipoDoFicheiro(a.ficheiro))) return `O ficheiro ${a.nome} não se envia nas mensagens: ${FRASE_DO_TIPO}`;
    if (a.ficheiro.size === 0) return `O ficheiro ${a.nome} está vazio.`;
    if (a.ficheiro.size > MAXIMO_DO_ANEXO) return `O ficheiro ${a.nome} passa dos 25 MB, o máximo de um anexo.`;
  }
  return null;
}

/** A recusa do armazenamento num anexo, por palavras: o tamanho ou o tipo, que
 *  a app já confere, mas podem mudar no contentor. */
function erroDoArmazenamento(causa: unknown): string | null {
  const { status, statusCode, message = "" } = (causa ?? {}) as { status?: number; statusCode?: string; message?: string };
  const codigo = String(statusCode ?? status ?? "");
  if (codigo === "413" || /maximum allowed size|too large/i.test(message)) {
    return "Um dos anexos passa dos 25 MB, o máximo de um anexo.";
  }
  if (codigo === "415" || /mime type/i.test(message)) return `Um dos anexos não se envia nas mensagens: ${FRASE_DO_TIPO}`;
  return null;
}

/** Envia uma mensagem: guarda os anexos e depois a mensagem, que a base confere.
 *  Recusada, os anexos que se guardaram apagam-se. Devolve a razão de uma recusa,
 *  por palavras, ou `null`. Nunca rejeita.
 *
 *  Os anexos apagam-se só quando se sabe que a mensagem não ficou: uma falha ao
 *  guardá-los, ou uma recusa da base (que vem com código). Uma falha sem código
 *  depois de chamar a base (a rede) não diz se a mensagem ficou, e pergunta-se:
 *  gravada, é um envio; não gravada, ou sem resposta, os ficheiros ficam (a base
 *  podia estar ainda a gravá-la, e apagá-los tirava o ficheiro a uma mensagem do
 *  grupo; um ficheiro solto só o lê quem o guardou), e a frase diz para ver a
 *  conversa antes de mandar outra vez, que a repetição duplicava. */
export async function escrever(m: Omit<Mensagem, "id" | "enviada" | "voz">): Promise<string | null> {
  return enviar("enviar_mensagem", m);
}

/** Envia uma mensagem da gestão (a caixa de entrada, `gestao/mensagens.ts`): à
 *  parte a uma pessoa (`para`), ou ao grupo de uma casa arrendada inteira. Pelo
 *  mesmo caminho do `escrever`, com a função da base da gestão
 *  (`enviar_mensagem_da_gestao`), que confere que quem está na sessão é membro da
 *  organização da casa e fixa na mensagem a voz com que se escreve. Devolve a
 *  razão de uma recusa, ou `null`. Nunca rejeita. */
export async function escreverComoGestao(
  m: Pick<Mensagem, "casaId" | "para" | "texto" | "anexos">,
): Promise<string | null> {
  return enviar("enviar_mensagem_da_gestao", { ...m, autorId: AUTOR_GESTAO });
}

async function enviar(
  funcao: "enviar_mensagem" | "enviar_mensagem_da_gestao",
  m: Omit<Mensagem, "id" | "enviada" | "voz">,
): Promise<string | null> {
  const organizacao = lerOrganizacaoAtiva()?.id;
  if (!organizacao) return "Os dados da casa ainda não chegaram. Tente outra vez daqui a pouco.";
  const problema = problemaDosAnexos(m.anexos ?? []);
  if (problema) return problema;
  const id = `m-${aoAcaso(10)}`;
  const guardados: AnexoGuardado[] = [];
  let chamouABase = false;
  try {
    for (const a of m.anexos ?? []) {
      if (!a.ficheiro) continue;
      const tipoDoFicheiroGuardado = tipoDoFicheiro(a.ficheiro);
      const caminho = `${organizacao}/${id}/${aoAcaso(4)}-${paraOCaminho(a.nome)}`;
      /* Com o tipo sem os parâmetros (`paraSubir`): o contentor compara-o com a
         lista, e o "audio/webm;codecs=opus" do gravador não está lá. */
      const { error } = await ligacao().storage.from(CONTENTOR).upload(caminho, paraSubir(a.ficheiro));
      if (error) throw error;
      guardados.push({
        tipo: tipoDoAnexo(tipoDoFicheiroGuardado) ?? a.tipo, nome: a.nome, caminho,
        ...(a.segundos !== undefined ? { segundos: a.segundos } : {}),
        ...(a.bytes !== undefined ? { bytes: a.bytes } : {}),
      });
    }
    chamouABase = true;
    const { error } = await ligacao().rpc(funcao, {
      mensagem: json({
        id, casa_id: m.casaId, autor_id: m.autorId, para: m.para ?? null, texto: m.texto ?? null, anexos: guardados,
      }) as never,
    });
    if (error) throw error;
  } catch (causa) {
    const caminhos = guardados.flatMap((a) => (a.caminho ? [a.caminho] : []));
    const apagar = () => { if (caminhos.length > 0) void ligacao().storage.from(CONTENTOR).remove(caminhos); };
    if (!chamouABase) {
      apagar();
      return erroDoArmazenamento(causa) ?? erroDaBase(causa);
    }
    if ((causa as { code?: string } | null)?.code) {
      apagar();
      return erroDaBase(causa);
    }
    /* "Não gravada" também não é certo: a base podia ainda estar a gravá-la
       noutra ligação. A frase é a mesma, para a repetição não a duplicar. */
    if (await jaGravada(id)) {
      await loja.recarregar();
      return null;
    }
    /* A conversa relê-se em silêncio: se ficou, aparece, mesmo que o aviso do
       Realtime se tenha perdido com a ligação. */
    void loja.recarregar();
    return "Não foi possível confirmar se a mensagem seguiu. Veja a conversa antes de a mandar outra vez.";
  }
  await loja.recarregar();
  return null;
}

/* --- Notificações ---------------------------------------------------------
   O que o browser dá e o que não dá, dito antes de se ler o código.

   **Dá**: pedir permissão e mostrar uma notificação do sistema enquanto a
   página está aberta, mesmo com o separador em segundo plano ou minimizado.
   É o que está feito aqui, e é real.

   **Não dá, sem servidor**: notificar com a app fechada. Isso é a Push API, e
   precisa de três coisas que não existem neste projecto — um service worker,
   um servidor com chaves VAPID e um serviço de push. Não é código que falte,
   é infraestrutura.

   **No iPhone** há ainda uma condição a mais: as notificações web só funcionam
   se a app estiver instalada no ecrã principal, e só a partir do iOS 16.4. Num
   Safari normal não aparecem, por mais permissões que se peçam.

   Não se pede a permissão ao entrar na página. Um pedido que aparece antes de
   se perceber para que serve é um pedido negado — e uma permissão negada não
   se volta a pedir, fica negada até a pessoa a ir mudar às definições do
   browser. Pede-se quando se carrega no sino, e não antes. */
export function podeNotificar() {
  return typeof Notification !== "undefined";
}

export function estadoDaPermissao(): NotificationPermission | "indisponivel" {
  return podeNotificar() ? Notification.permission : "indisponivel";
}

export async function pedirPermissao() {
  if (!podeNotificar()) return "indisponivel" as const;
  return Notification.requestPermission();
}

/** Mostra a notificação, e só quando a janela não está à frente.
 *
 *  Notificar o que já se está a ver é ruído: quem tem a conversa aberta lê a
 *  mensagem quando ela chega, e o sistema a apitar por cima disso é a razão
 *  pela qual as pessoas desligam as notificações de tudo. */
export function notificar(titulo: string, corpo: string) {
  if (!podeNotificar() || Notification.permission !== "granted") return;
  if (document.visibilityState === "visible" && document.hasFocus()) return;

  const n = new Notification(titulo, {
    body: corpo,
    icon: "/marca/favicon.svg",
    /* Uma etiqueta só: uma conversa que chega em rajada substitui a
       notificação anterior em vez de empilhar cinco. */
    tag: "hooses-conversa",
  });
  n.onclick = () => { window.focus(); n.close(); };
}

/** Avisa, pela notificação do sistema, das mensagens que chegam enquanto a app
 *  está aberta: as que não são da própria pessoa e não estavam cá antes. As que
 *  já estavam quando a página abriu não avisam — são histórico. Vive na casca do
 *  residente, que está sempre montada. */
export function useAvisoDeMensagensNovas(
  minhas: { conversa: readonly Mensagem[]; diretas: readonly Mensagem[]; eu: string } | null,
) {
  const vistas = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!minhas) return;
    const todas = [...minhas.conversa, ...minhas.diretas];
    if (!vistas.current) {
      vistas.current = new Set(todas.map((m) => m.id));
      return;
    }
    for (const m of todas) {
      if (vistas.current.has(m.id)) continue;
      vistas.current.add(m.id);
      if (m.autorId === minhas.eu) continue;
      notificar(m.para ? "Nova mensagem" : "Grupo da casa", m.texto ?? "Enviou um anexo.");
    }
  }, [minhas]);
}

const NOME_SEM_NOME: Record<TipoDeAnexo, string> = {
  imagem: "Imagem", video: "Vídeo", audio: "Áudio", documento: "Documento",
};

/** O nome com que o anexo se guarda. Um ficheiro colado ou largado pode vir sem
 *  nome, e a base recusa um anexo sem ele: fica o do tipo, que a pessoa não tem
 *  onde escrever outro. E até 255 caracteres, como a base, a guardar a extensão. */
function nomeDoAnexo(nome: string, tipo: TipoDeAnexo): string {
  const limpo = nome.trim() || NOME_SEM_NOME[tipo];
  const letras = [...limpo];
  if (letras.length <= 255) return limpo;
  const extensao = [.../\.[^.]{1,10}$/.exec(limpo)?.[0] ?? ""];
  return letras.slice(0, 255 - extensao.length).join("") + extensao.join("");
}

/** Um anexo a partir de um ficheiro escolhido ou gravado.
 *
 *  A URL é de objecto, para se ver antes de se enviar; o ficheiro vai junto,
 *  e é ele que se guarda no armazenamento ao enviar (`escrever`). */
export function anexoDe(ficheiro: File, segundos?: number): Anexo {
  /* Pelas listas que a base aceita: um tipo que lá não está (um SVG, um ficheiro
     sem tipo) fica como documento, à espera, e o envio diz porque não segue. */
  const tipo = tipoDoAnexo(tipoDoFicheiro(ficheiro)) ?? "documento";
  return {
    tipo,
    nome: nomeDoAnexo(ficheiro.name, tipo),
    url: URL.createObjectURL(ficheiro),
    bytes: ficheiro.size,
    segundos,
    ficheiro,
  };
}
