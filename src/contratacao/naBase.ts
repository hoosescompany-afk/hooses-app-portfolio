import { json, ouNull } from "../lib/linhas";
import type { Database } from "../lib/tiposDaBase";
import { VERSAO_GUARDADA, lerEstadoGuardado } from "./rascunhos";
import type { EstadoDaContratacao, RascunhoDeContrato } from "./rascunhos";

/** Os rascunhos e os convites na base de dados e na app: as linhas das tabelas
 *  `rascunhos` e `convites` (migração `20261012210841_contratacao.sql`) e os
 *  objetos que a app sempre leu (`RascunhoDeContrato`, com os `Convite` dentro).
 *
 *  **Lê-se pela leitura de sempre** (`lerEstadoGuardado`, em `rascunhos.ts`): as
 *  linhas passam ao objeto que o `localStorage` guardava, e a leitura confere-o
 *  peça a peça — o estado de cada convite conta-se das datas, o fim do início e
 *  da duração, os modelos de um rascunho gerado —, como fazia com o que vinha do
 *  browser. */

type Tabelas = Database["public"]["Tables"];
type Linha<T extends keyof Tabelas> = Tabelas[T]["Row"];

/** O estado da contratação a partir das linhas, já conferido. */
export function estadoDasLinhas(rascunhos: Linha<"rascunhos">[], convites: Linha<"convites">[]): EstadoDaContratacao {
  const convitesDe = (id: string) => convites
    .filter((c) => c.rascunho_id === id)
    .sort((a, b) => a.ordem - b.ordem)
    .map((c) => ({
      token: c.token,
      nome: c.nome,
      email: c.email,
      criadoEm: c.criado_em,
      abertoEm: c.aberto_em ?? undefined,
      preenchidoEm: c.preenchido_em ?? undefined,
      dados: c.dados,
      inquilinoId: c.inquilino_id ?? undefined,
    }));
  return lerEstadoGuardado({
    versao: VERSAO_GUARDADA,
    rascunhos: rascunhos.map((r) => ({
      id: r.id,
      unidadeId: r.unidade_id,
      inicio: r.inicio,
      duracaoMeses: r.duracao_meses,
      rubricas: {
        rendaHabitacional: Number(r.renda_habitacional),
        provisaoDeConsumos: Number(r.provisao_de_consumos),
        taxaDeServicos: Number(r.taxa_de_servicos),
      },
      caucao: Number(r.caucao),
      anexarCertificadoEnergetico: r.anexar_certificado_energetico ?? undefined,
      empresaId: r.empresa_id ?? undefined,
      motivoDoPrazo: r.motivo_do_prazo ?? undefined,
      criadoEm: r.criado_em,
      convites: convitesDe(r.id),
      geradoEm: r.gerado_em ?? undefined,
      modelos: r.modelos ?? undefined,
      enviadoParaAssinaturaEm: r.enviado_para_assinatura_em ?? undefined,
      assinaturasNoEnvio: r.assinaturas_no_envio ?? undefined,
      assinadoEm: r.assinado_em ?? undefined,
      ficheiroAssinado: r.ficheiro_assinado ?? undefined,
      renovaDe: r.renova_de ?? undefined,
    })),
  });
}

/** O rascunho como `gravar_rascunho` o pede: as condições e as fases que a
 *  gestão escreve. A assinatura grava-se à parte (`assinar_rascunho`). */
export const rascunhoParaLinha = (r: RascunhoDeContrato) => ({
  id: r.id,
  unidade_id: r.unidadeId,
  inicio: r.inicio,
  duracao_meses: r.duracaoMeses,
  fim: r.fim,
  renda_habitacional: r.rubricas.rendaHabitacional,
  provisao_de_consumos: r.rubricas.provisaoDeConsumos,
  taxa_de_servicos: r.rubricas.taxaDeServicos,
  caucao: r.caucao,
  anexar_certificado_energetico: ouNull(r.anexarCertificadoEnergetico),
  /* Grava-se pela função que embrulha o `gravar_rascunho` (`gravar_rascunho_com_empresa`). */
  empresa_id: ouNull(r.empresaId),
  /* Pela mesma função: o `gravar_rascunho` de sempre não conhece a coluna, e a
     verificação adiada da base recusa um rascunho de menos de um ano sem ela. */
  motivo_do_prazo: ouNull(r.motivoDoPrazo),
  criado_em: r.criadoEm,
  gerado_em: ouNull(r.geradoEm),
  modelos: json(r.modelos),
  enviado_para_assinatura_em: ouNull(r.enviadoParaAssinaturaEm),
  assinaturas_no_envio: json(r.assinaturasNoEnvio),
});

/** Os convites de um rascunho, pela ordem. Dos que já existem, a base só muda o
 *  nome, o email e a ordem: o resto é de quem preenche. */
export const convitesParaLinhas = (r: RascunhoDeContrato) => r.convites.map((c, i) => ({
  token: c.token,
  ordem: i + 1,
  nome: c.nome,
  email: c.email,
  criado_em: c.criadoEm,
  aberto_em: ouNull(c.abertoEm),
  preenchido_em: ouNull(c.preenchidoEm),
  dados: json(c.dados),
}));
