import type { Consumo, Fatura } from "../dados/seed";
import type { FicheiroDaFatura } from "../gestao/faturas";
import { problemaDoFicheiroDaFatura } from "../gestao/faturas";
import { json } from "../lib/linhas";
import { criarAssinador, criarNovasTentativas, enderecoDaApp, ligacaoAgora } from "../lib/ligacoesAssinadas";
import { criarLojaDaBase, lerOrganizacaoAtiva, lerTodas } from "../lib/lojaDaBase";
import { aoAcaso, nomeParaGuardar, paraOCaminho } from "../lib/nomesDosFicheiros";
import { erroDaBase, ligacao } from "../lib/supabase";
import type { Database } from "../lib/tiposDaBase";
import { paraSubir } from "../lib/tiposDeFicheiro";

/** As facturas de água, luz e gás de cada casa, de onde saem os consumos e o
 *  acerto do excedente (`dados/consumos.ts`, `dados/consumoAnual.ts`).
 *
 *  **Na base de dados**, desde a fase 4 da passagem ao servidor, na tabela
 *  `faturas`, em memória (`lib/lojaDaBase.ts`); **escreve-as a gestão**, desde 21
 *  de outubro de 2026 (caderno `2026-10-21-a-vida-da-casa.md`, decisões 20 a 23;
 *  migração `20261021201918_vida_da_casa_14_faturas.sql`), pelas funções da base
 *  (`gravar_fatura`, `apagar_fatura`), que conferem tudo outra vez com as frases de
 *  `gestao/faturas.ts`.
 *
 *  **Quem lê** diz a base: a gestão as da organização; quem tem na casa um
 *  contrato em vigor ou por começar, as da casa; quem já saiu, as dos fechos que
 *  tocam o seu tempo. A leitura pede as colunas uma a uma (`COLUNAS`) e deixa de
 *  fora as apagadas.
 *
 *  **Os ficheiros** vivem no contentor privado `faturas`, em
 *  `<organização>/<casa>/<factura>/<ficheiro>`, e chegam às páginas por ligações
 *  assinadas, guardadas de uma leitura para a seguinte (`lib/ligacoesAssinadas.ts`);
 *  quem abre uma pede outra no clique (`ligacaoParaAbrir`). Os PDF do exemplo são
 *  ficheiros da app, e só esses: um endereço de fora não chega a uma ligação. */

const COLUNAS = "id, casa_id, mes, inicio, fim, abrange, fornecedor, valor, carregada_em, ficheiro, versao";

type Linha = Pick<Database["public"]["Tables"]["faturas"]["Row"],
  "id" | "casa_id" | "mes" | "inicio" | "fim" | "abrange" | "fornecedor" | "valor" | "carregada_em" | "ficheiro" | "versao">;

const CONTENTOR = "faturas";

/** O ficheiro como a base o guarda. */
type FicheiroGuardado = { nome: string; caminho?: string; url?: string; bytes?: number };

function ficheiroDaLinha(f: unknown): FicheiroGuardado | null {
  if (!f || typeof f !== "object" || Array.isArray(f)) return null;
  const x = f as Record<string, unknown>;
  if (typeof x.nome !== "string") return null;
  return {
    nome: x.nome,
    ...(typeof x.caminho === "string" ? { caminho: x.caminho } : {}),
    ...(typeof x.url === "string" ? { url: x.url } : {}),
    ...(typeof x.bytes === "number" && Number.isFinite(x.bytes) && x.bytes > 0 ? { bytes: x.bytes } : {}),
  };
}

const ligacoesAssinadas = criarAssinador(CONTENTOR);

const loja = criarLojaDaBase<Fatura[]>({
  nome: "faturas",
  vazio: [],
  tabelas: [{ tabela: "faturas" }],
  carregar: async (organizacao) => {
    try {
      return await lerFaturas(organizacao);
    } catch (causa) {
      /* Uma leitura que falha (a rede) tenta outra vez sozinha. */
      tentarOutraVez(1);
      throw causa;
    }
  },
});

async function lerFaturas(organizacao: string): Promise<Fatura[]> {
  const linhas = await lerTodas<Linha>((de, ate) => ligacao().from("faturas").select(COLUNAS)
    .eq("organizacao_id", organizacao).is("apagado_em", null)
    .order("mes", { ascending: false }).order("id").range(de, ate));
  const ficheiros = new Map(linhas.flatMap((l) => {
    const f = ficheiroDaLinha(l.ficheiro);
    return f ? [[l.id, f] as const] : [];
  }));
  const { ligacoes, falhados } = await ligacoesAssinadas(
    organizacao,
    [...ficheiros.values()].flatMap((f) => (f.caminho ? [f.caminho] : [])),
  );
  /* Os que não abriram tentam outra vez sozinhos, numa leitura silenciosa. */
  tentarOutraVez(falhados.size);
  return linhas.map((l): Fatura => {
    const f = ficheiros.get(l.id);
    return {
      id: l.id,
      casaId: l.casa_id,
      mes: l.mes,
      inicio: l.inicio,
      fim: l.fim,
      abrange: l.abrange as Consumo[],
      fornecedor: l.fornecedor,
      valor: Number(l.valor),
      carregadaEm: l.carregada_em,
      ficheiro: {
        nome: f?.nome ?? "",
        url: f?.caminho ? ligacoes.get(f.caminho) ?? "" : enderecoDaApp(f?.url),
        ...(f?.caminho ? { caminho: f.caminho } : {}),
        /* O de um ficheiro da app, como a base o guarda: a folha manda-o outra
           vez tal e qual quando o mantém, e a base compara-o. */
        ...(!f?.caminho && f?.url ? { original: f.url } : {}),
        ...(f?.bytes !== undefined ? { bytes: f.bytes } : {}),
        ...(f?.caminho && falhados.has(f.caminho) ? { naoAbriu: true } : {}),
      },
      versao: l.versao,
    };
  });
}

const tentarOutraVez = criarNovasTentativas(() => loja.recarregar());

/** As facturas que quem está na sessão pode ver, do fecho mais recente para trás. */
export const useFaturas = () => loja.use();

/** Uma ligação nova para abrir agora o ficheiro de uma factura, num separador:
 *  a guardada pode ter caducado, e a factura pode ter mudado de ficheiro ou ter
 *  sido apagada (o Realtime não avisa do que deixa de se poder ver). `"em falta"`
 *  quando o ficheiro já não está, e então a loja relê-se; `null` quando não houve
 *  resposta. */
export async function ligacaoParaAbrir(caminho: string): Promise<string | "em falta" | null> {
  const endereco = await ligacaoAgora(CONTENTOR, caminho);
  if (endereco === "em falta") {
    ligacoesAssinadas.esquecer(caminho);
    void loja.recarregar();
  }
  return endereco;
}

/** O id de uma factura nova, no formato que a base confere (ft- e dez
 *  símbolos). A folha tira-o uma vez, ao abrir. */
export const novoIdDaFatura = () => `ft-${aoAcaso(10)}`;

/** A recusa do armazenamento por palavras: o tamanho ou o tipo, que a app já
 *  confere, mas podem mudar no contentor. */
function erroDoArmazenamento(causa: unknown): string | null {
  const { status, statusCode, message = "" } = (causa ?? {}) as { status?: number; statusCode?: string; message?: string };
  const codigo = String(statusCode ?? status ?? "");
  if (codigo === "413" || /maximum allowed size|too large/i.test(message)) return "O ficheiro passa dos 10 MB.";
  if (codigo === "415" || /mime type/i.test(message)) return "O ficheiro não é um PDF nem uma fotografia em JPEG, PNG ou WebP.";
  return null;
}

/** Apaga ficheiros que deixaram de se usar, sem esperar nem falhar: um que fique
 *  é um ficheiro solto, que só a gestão lê. */
function apagarFicheiros(caminhos: readonly (string | null | undefined)[]) {
  const lista = caminhos.filter((c): c is string => typeof c === "string" && c.length > 0);
  if (lista.length > 0) void ligacao().storage.from(CONTENTOR).remove(lista);
}

export type FaturaParaGravar = {
  id: string;
  casaId: string;
  /** A versão que a folha abriu, ou 0 numa factura nova. */
  versao: number;
  mes: string;
  inicio: string;
  fim: string;
  abrange: Consumo[];
  fornecedor: string;
  valor: number;
  ficheiro: FicheiroDaFatura;
  /** O caminho do ficheiro que a factura tinha quando a folha abriu. */
  caminhoAntes?: string;
};

/** `incerto` quando a rede caiu e não se sabe o que a base fez. */
export type ResultadoDaFatura = { ok: true } | { ok: false; razao: string; incerto?: true };

/** Se a factura está na base como se mandou, campo a campo: depois de uma falha
 *  de rede, a base pode tê-la gravado sem a resposta chegar. Devolve também o
 *  caminho do ficheiro que ela tem agora, para só se apagar o de antes quando já
 *  não o usa. `null` quando não se sabe. */
async function ficouComoSeMandou(
  f: FaturaParaGravar,
  ficheiro: Record<string, unknown>,
): Promise<{ ficou: boolean; caminhoAtual?: string } | null> {
  const { data, error } = await ligacao().from("faturas")
    .select("mes, inicio, fim, abrange, fornecedor, valor, ficheiro, versao")
    .eq("id", f.id).is("apagado_em", null).maybeSingle();
  if (error) return null;
  if (!data) return { ficou: false };
  const atual = ficheiroDaLinha(data.ficheiro);
  const ficou = data.versao > f.versao && data.mes === f.mes && data.inicio === f.inicio && data.fim === f.fim
    && [...data.abrange].sort().join() === [...new Set(f.abrange)].sort().join()
    && data.fornecedor === f.fornecedor.trim() && Math.round(Number(data.valor) * 100) === Math.round(f.valor * 100)
    && (typeof ficheiro.caminho === "string" ? atual?.caminho === ficheiro.caminho : atual?.url === ficheiro.url);
  return { ficou, ...(atual?.caminho ? { caminhoAtual: atual.caminho } : {}) };
}

/** Carrega uma factura nova ou muda uma que já existe. Um ficheiro novo sobe
 *  primeiro, para a pasta da factura, e só depois a factura se grava, que a base
 *  confere (o ficheiro tem de ser de quem grava, do tipo e do tamanho certos).
 *  Recusada, o ficheiro novo apaga-se; gravada, apaga-se o que deixou de se usar.
 *  Uma falha de rede depois de chamar a base não diz se ficou, e pergunta-se.
 *  Nunca rejeita. */
export async function gravarFatura(f: FaturaParaGravar): Promise<ResultadoDaFatura> {
  const organizacao = lerOrganizacaoAtiva()?.id;
  if (!organizacao) return { ok: false, razao: "Os dados da casa ainda não chegaram. Tente outra vez daqui a pouco." };
  let ficheiro: Record<string, unknown>;
  let caminhoNovo: string | undefined;

  if ("novo" in f.ficheiro) {
    const problema = problemaDoFicheiroDaFatura(f.ficheiro.novo);
    if (problema) return { ok: false, razao: problema };
    const nome = nomeParaGuardar(f.ficheiro.novo, "Factura.pdf");
    caminhoNovo = `${organizacao}/${f.casaId}/${f.id}/${aoAcaso(4)}-${paraOCaminho(nome)}`;
    /* Com o tipo da lista (`paraSubir`): o contentor compara-o com a dele. */
    const { error } = await ligacao().storage.from(CONTENTOR).upload(caminhoNovo, paraSubir(f.ficheiro.novo));
    if (error) return { ok: false, razao: erroDoArmazenamento(error) ?? erroDaBase(error) };
    ficheiro = { nome, caminho: caminhoNovo };
  } else {
    /* O que a base tem, tal e qual: o caminho, ou o `url` de um ficheiro da app
       como a base o guarda. */
    const { mantido } = f.ficheiro;
    ficheiro = mantido.caminho
      ? { nome: mantido.nome, caminho: mantido.caminho }
      : mantido.original ? { nome: mantido.nome, url: mantido.original } : { nome: mantido.nome };
  }

  const { data, error } = await ligacao().rpc("gravar_fatura", {
    fatura: json({
      id: f.id,
      casa_id: f.casaId,
      versao: f.versao,
      mes: f.mes,
      inicio: f.inicio,
      fim: f.fim,
      abrange: f.abrange,
      fornecedor: f.fornecedor,
      valor: f.valor,
      ficheiro,
    }) as never,
  });
  if (error) {
    if ((error as { code?: string }).code) {
      apagarFicheiros([caminhoNovo]);
      void loja.recarregar();
      return { ok: false, razao: erroDaBase(error) };
    }
    /* A rede: pergunta-se à base se ficou como se mandou. Gravada, o ficheiro de
       antes apaga-se se a factura já não o usa; não gravada ou sem resposta, o
       novo fica (a base podia estar ainda a gravá-la). */
    const lida = await ficouComoSeMandou(f, ficheiro);
    if (lida?.ficou) {
      if (f.caminhoAntes && f.caminhoAntes !== lida.caminhoAtual) apagarFicheiros([f.caminhoAntes]);
      await loja.recarregar();
      return { ok: true };
    }
    void loja.recarregar();
    return {
      ok: false,
      razao: "Não foi possível confirmar se a factura ficou guardada. Veja a lista antes de a guardar outra vez.",
      incerto: true,
    };
  }
  apagarFicheiros([typeof data === "string" ? data : null]);
  await loja.recarregar();
  return { ok: true };
}

/** Apaga uma factura: sai do acerto do fecho dela, e o ficheiro apaga-se.
 *  `versao` é a que a ficha abriu. Nunca rejeita. */
export async function apagarFatura(id: string, versao: number, caminho?: string): Promise<ResultadoDaFatura> {
  const { data, error } = await ligacao().rpc("apagar_fatura", { qual: id, versao_aberta: versao });
  if (error) {
    if (!(error as { code?: string }).code) {
      /* A rede: a gestão lê também as apagadas, e pergunta-se se ficou. */
      const lida = await ligacao().from("faturas").select("apagado_em").eq("id", id).maybeSingle();
      if (!lida.error && lida.data?.apagado_em) {
        apagarFicheiros([caminho]);
        await loja.recarregar();
        return { ok: true };
      }
      void loja.recarregar();
      return {
        ok: false,
        razao: "Não foi possível confirmar se a factura se apagou. Veja a lista antes de a apagar outra vez.",
        incerto: true,
      };
    }
    void loja.recarregar();
    return { ok: false, razao: erroDaBase(error) };
  }
  apagarFicheiros([typeof data === "string" ? data : null]);
  await loja.recarregar();
  return { ok: true };
}
