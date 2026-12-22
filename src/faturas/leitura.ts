import type { Consumo } from "../dados/seed";
import { CONSUMOS } from "../dados/seed";
import { eurosParaEscrever } from "../contratacao/preparacao";
import { emFrase } from "../casas/novaCasa";
import { casaPelaMorada } from "../componentes/escritaDaImportacao";
import { abrangePorOrdem, dataValida, MAXIMO_DO_FORNECEDOR, MAXIMO_DO_VALOR } from "../gestao/faturas";
import type { EscritoDaFatura } from "../gestao/faturas";
import { lerOrganizacaoAtiva } from "../lib/lojaDaBase";
import { ligacao } from "../lib/supabase";
import { tipoDoFicheiro } from "../lib/tiposDeFicheiro";

/** A factura lida pela IA (caderno `docs/cadernos/2026-12-08-facturas-lidas-pela-ia.md`):
 *  o pedido à função `ler-fatura`, com a fotografia reduzida antes de seguir
 *  (decisão 8), e a passagem do que ela leu para os campos da folha. O que se lê
 *  é uma proposta: a folha passa-a pelas regras de sempre (`errosDaFatura`). */

/** O que a função devolve, como o modelo o escreveu: texto, "" no que não leu. */
export type FaturaLida = {
  eFatura: boolean;
  morada: string;
  consumos: string[];
  inicio: string;
  fim: string;
  fornecedor: string;
  valor: string;
};

export type ResultadoDaLeitura = { ok: true; lida: FaturaLida } | { ok: false; razao: string };

/** O lado maior de uma fotografia que segue para a leitura: a API aceita
 *  imagens até 5 MB, e uma fotografia de telemóvel passa disso. */
const LADO_MAIOR = 2000;

const emBase64 = (bytes: ArrayBuffer) => {
  const vista = new Uint8Array(bytes);
  let texto = "";
  for (let i = 0; i < vista.length; i += 0x8000) texto += String.fromCharCode(...vista.subarray(i, i + 0x8000));
  return btoa(texto);
};

/** A fotografia reduzida, em JPEG; o ficheiro que se guarda é o original. */
async function fotografiaReduzida(ficheiro: File): Promise<{ tipo: string; dados: string }> {
  const imagem = await createImageBitmap(ficheiro);
  const escala = Math.min(1, LADO_MAIOR / Math.max(imagem.width, imagem.height));
  const tela = document.createElement("canvas");
  tela.width = Math.round(imagem.width * escala);
  tela.height = Math.round(imagem.height * escala);
  const contexto = tela.getContext("2d");
  if (!contexto) throw new Error("sem canvas");
  contexto.fillStyle = "white"; // o fundo de um PNG transparente, que o JPEG não tem
  contexto.fillRect(0, 0, tela.width, tela.height);
  contexto.drawImage(imagem, 0, 0, tela.width, tela.height);
  imagem.close();
  const blob = await new Promise<Blob | null>((feito) => tela.toBlob(feito, "image/jpeg", 0.85));
  if (!blob) throw new Error("sem jpeg");
  return { tipo: "image/jpeg", dados: emBase64(await blob.arrayBuffer()) };
}

const FALHOU = "A leitura da factura falhou. Tente outra vez, ou preencha os campos à mão.";

/** Manda a factura à função e devolve o que ela leu, ou a frase do que correu mal. */
export async function lerFatura(ficheiro: File): Promise<ResultadoDaLeitura> {
  const organizacao = lerOrganizacaoAtiva()?.id;
  if (!organizacao) return { ok: false, razao: FALHOU };
  let corpo: { organizacao: string; tipo: string; dados: string };
  try {
    const tipo = tipoDoFicheiro(ficheiro);
    corpo = tipo === "application/pdf"
      ? { organizacao, tipo, dados: emBase64(await ficheiro.arrayBuffer()) }
      : { organizacao, ...(await fotografiaReduzida(ficheiro)) };
  } catch {
    return { ok: false, razao: "Este ficheiro não se abriu para a leitura. Preencha os campos à mão." };
  }
  try {
    const { data, error } = await ligacao().functions.invoke("ler-fatura", { body: corpo });
    if (error) {
      const resposta = (error as { context?: unknown }).context;
      if (resposta instanceof Response) {
        const lido = await resposta.json().catch(() => null) as { razao?: string } | null;
        if (lido?.razao) return { ok: false, razao: lido.razao };
      }
      return { ok: false, razao: FALHOU };
    }
    const r = data as { ok: boolean; razao?: string; leitura?: FaturaLida };
    if (!r?.ok || !r.leitura) return { ok: false, razao: r?.razao ?? FALHOU };
    return { ok: true, lida: r.leitura };
  } catch {
    return { ok: false, razao: FALHOU };
  }
}

/** O que a leitura pôs nos campos, o que ficou por preencher e os avisos. */
export type LeituraNaFolha = {
  parte: Partial<Omit<EscritoDaFatura, "ficheiro">>;
  porLer: string[];
  avisos: string[];
};

const CONSUMOS_LIDOS = new Set<string>(CONSUMOS.map((c) => c.id));

/** Passa o que a IA leu para os campos. A casa reconhece-se pela morada (a regra
 *  do contrato importado, `casaPelaMorada`), só quando uma bate sozinha; sem ela
 *  fica a casa que a folha tinha. Nada que não se leia bem entra nos campos. */
export function leituraParaOsCampos(
  lida: FaturaLida,
  casas: readonly { id: string; nome: string; morada: string; codigoPostal: string }[],
): LeituraNaFolha {
  const parte: LeituraNaFolha["parte"] = {};
  const porLer: string[] = [];
  const avisos: string[] = [];

  if (!lida.eFatura) {
    avisos.push("Este documento não parece uma factura de água, luz ou gás. Confirme os dados antes de a carregar.");
  }

  const casa = casaPelaMorada(lida.morada.trim() || undefined, casas);
  if (casa) parte.casaId = casa.id;
  else if (lida.morada.trim()) {
    avisos.push(`A morada da factura (${lida.morada.trim()}) não é de nenhuma casa com consumos: confirme a casa.`);
  }

  const abrange = abrangePorOrdem(lida.consumos.filter((c): c is Consumo => CONSUMOS_LIDOS.has(c)));
  if (abrange.length > 0) parte.abrange = abrange;
  else porLer.push("o que cobre");

  const inicio = lida.inicio.trim();
  const fim = lida.fim.trim();
  if (dataValida(inicio)) parte.inicio = inicio;
  if (dataValida(fim)) parte.fim = fim;
  if (!dataValida(inicio) || !dataValida(fim)) porLer.push("o período");

  const fornecedor = lida.fornecedor.trim().slice(0, MAXIMO_DO_FORNECEDOR);
  if (fornecedor) parte.fornecedor = fornecedor;
  else porLer.push("o fornecedor");

  const valor = Number(lida.valor.trim());
  if (/^\d+(\.\d{1,2})?$/.test(lida.valor.trim()) && valor > 0 && valor <= MAXIMO_DO_VALOR) {
    parte.valor = eurosParaEscrever(valor);
  } else porLer.push("o valor");

  return { parte, porLer, avisos };
}

/** "A leitura não encontrou na factura o período e o valor." */
export const fraseDoQueFaltou = (porLer: readonly string[]) =>
  `A leitura não encontrou na factura ${emFrase(porLer)}. Preencha à mão o que falta.`;
