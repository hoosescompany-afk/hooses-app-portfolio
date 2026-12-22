import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { useMemo, useState } from "react";
import { Folha } from "./Folha";
import { Nota } from "./Nota";
import { BotaoDoPdf } from "./Fichas";
import { FolhaDoModeloProprio } from "./FolhaDoModeloProprio";
import { FolhaDasMarcas } from "./FolhaDasMarcas";
import {
  SECCOES_DOS_MODELOS, avisoDoModeloEmUso, exemploDoModelo, gerarExemplo, lugaresDaSeccao, modelosEmUsoDe,
  nomeCompleto, nomeDoPdfDoExemplo, nomeNaSeccao, verificacaoDoEmUso,
} from "./escritaDosModelos";
import type { DaOrganizacao, DocumentoDosModelos, VerificacaoDoEmUso } from "./escritaDosModelos";
import { Icone } from "../lib/Icone";
import type { LugarDoModelo } from "../modelos/lugares";
import { definicaoDoLugar } from "../modelos/lugares";
import { descricaoDoLugar, voltarAoModeloDaHooses } from "../modelos/loja";
import type { EstadoDosModelos } from "../modelos/loja";

/** O que se diz quando o PDF de um exemplo não se conseguiu gerar: aqui o que
 *  se gera é um modelo, e "do modelo" diz-o melhor do que o aviso do
 *  `BotaoDoPdf`, que diz o contrato ou o regulamento. O separador, esse, diz o
 *  documento (`oQue`). */
const AVISO_DO_PDF = "Não foi possível gerar o PDF do modelo. Tente outra vez daqui a pouco; se voltar a falhar, "
  + "recarregue a página.";

/** Uma secção dos modelos nas Definições — "Modelos de contrato", com os seis
 *  lugares (os quatro de pessoas e os dois de uma empresa arrendatária), ou "Modelos do regulamento", com os dois (caderno
 *  `docs/cadernos/2026-10-11-modelos-e-importar-contrato.md`, secção 2, e "O
 *  que muda a 12 de outubro de 2026").
 *
 *  **Um cartão por secção, com os lugares num painel branco**, como as secções
 *  da ficha da casa e como a terceira secção destas Definições (o recheio e as
 *  intervenções, `SeccaoDoRecheio`): a página lê-se como três coisas do mesmo
 *  feitio. Cada lugar é uma linha do painel — o nome, qual está em uso ("Modelo
 *  da Hooses", ou "Modelo próprio · contrato-quarto.docx · carregado a 11 Out
 *  2026", de `descricaoDoLugar`) e as ações, que descem para baixo do nome
 *  quando não cabem ao lado. As linhas não são cartões de uma lista, e não se
 *  elevam; o cartão é secção, e também não.
 *
 *  **As ações, cada uma no seu sítio**:
 *    "Ver o modelo" gera o PDF com dados de exemplo e abre-o, pelo motor de
 *    sempre e pelo botão de sempre (`BotaoDoPdf`): como o "Ver contrato", o
 *    documento é o PDF e abre-se num separador novo, sem pop-up pelo meio;
 *    "Carregar modelo próprio" abre o pop-up do ficheiro e da verificação
 *    (`FolhaDoModeloProprio`);
 *    "Voltar ao da Hooses", só num lugar com modelo próprio, pergunta antes,
 *    num pop-up, e só então chama a loja (`voltarAoModeloDaHooses`);
 *    "Lista das marcas", no fim da secção, abre a lista para consultar e
 *    copiar (`FolhaDasMarcas`).
 *  O que se fez diz-se por cima das linhas, numa frase viva, como na ficha da
 *  casa.
 *
 *  **Um modelo próprio em uso diz o que lhe falta** na linha dele, enquanto
 *  estiver em uso: as marcas que ficam por preencher travam os contratos, e o
 *  pop-up onde isso se disse primeiro já fechou. */
export function SeccaoDosModelos({ documento, modelos, organizacao }: {
  documento: DocumentoDosModelos;
  /** `useModelosDaOrganizacao()`, lido pela página uma vez para as duas
   *  secções. */
  modelos: EstadoDosModelos;
  /** A entidade gestora e o que é da organização, da vista da gestão, para os
   *  exemplos dizerem o que os documentos dela vão dizer. */
  organizacao: DaOrganizacao;
}) {
  const seccao = SECCOES_DOS_MODELOS[documento];
  const lugares = lugaresDaSeccao(documento);
  const [folha, setFolha] = useState<"carregar" | "voltar" | "marcas" | null>(null);
  /* O lugar da folha aberta. Fica quando ela fecha, para a folha sair com o que
     mostrava. */
  const [lugarDaFolha, setLugarDaFolha] = useState<LugarDoModelo>(lugares[0].lugar);
  const [feito, setFeito] = useState<string | null>(null);
  const [razaoDoVoltar, setRazaoDoVoltar] = useState<string | null>(null);
  /* O ficheiro do modelo próprio de que se volta, guardado ao abrir: voltado ao
     da Hooses, o lugar já não o tem, e a folha sai a dizer o que dizia. */
  const [ficheiroDaFolha, setFicheiroDaFolha] = useState<string | null>(null);
  const [avisosDoPdf, setAvisosDoPdf] = useState<Partial<Record<LugarDoModelo, boolean>>>({});

  const { emUso } = modelos;
  /* O que os modelos próprios em uso deixam por preencher. Conta-se de novo
     quando o estado dos modelos muda: o estado é um objeto novo de cada vez
     (`useModelosDaOrganizacao`). */
  const verificacoes = useMemo(() => {
    const saida: Partial<Record<LugarDoModelo, VerificacaoDoEmUso>> = {};
    for (const { lugar } of lugaresDaSeccao(documento)) {
      const modelo = modelos.emUso[lugar];
      if (modelo) saida[lugar] = verificacaoDoEmUso(lugar, modelo);
    }
    return saida;
  }, [modelos, documento]);
  const emUsoHoje = modelosEmUsoDe(emUso);

  function abrir(qual: "carregar" | "voltar", lugar: LugarDoModelo) {
    setLugarDaFolha(lugar);
    setFicheiroDaFolha(emUso[lugar]?.ficheiro ?? null);
    setRazaoDoVoltar(null);
    setFolha(qual);
  }
  const fechar = () => setFolha(null);

  async function voltar() {
    const r = await voltarAoModeloDaHooses(lugarDaFolha);
    if (!r.ok) {
      setRazaoDoVoltar(r.razao);
      return;
    }
    setFolha(null);
    setFeito(`${nomeCompleto(definicaoDoLugar(lugarDaFolha))}: voltou a estar em uso o modelo da Hooses.`);
  }

  return (
    <>
      <section className="o-card definicoes__seccao" id={seccao.id} aria-labelledby={`${seccao.id}-titulo`}>
        <div className="o-card__body">
          <h2 className="o-overline" id={`${seccao.id}-titulo`}>{seccao.titulo}</h2>
          <p className="definicoes__explica">{seccao.explica}</p>

          <div role="status" className="percurso__feito">
            {feito && (
              <p className="percurso__frase">
                <Icone nome="info" tamanho={16} />
                <span>{feito}</span>
              </p>
            )}
          </div>

          <ul className="consumos__conta definicoes__lugares">
            {lugares.map((def) => {
              const { lugar } = def;
              const proprio = emUso[lugar];
              const verificacao = verificacoes[lugar];
              const aviso = verificacao?.estado === "pronto" ? avisoDoModeloEmUso(def, verificacao.verificacao) : null;
              const exemplo = exemploDoModelo(lugar, emUsoHoje, organizacao);
              /* O que se ouve diz o lugar e o documento: há um "Ver o modelo"
                 em cada linha, e "Casa inteira" há nas duas secções. */
              const deQue = nomeCompleto(def);
              return (
                <li key={lugar} className="definicoes__lugar">
                  <div className="definicoes__sobre">
                    <h3 className="definicoes__nome">{nomeNaSeccao(def)}</h3>
                    <p className="o-caption">{descricaoDoLugar(lugar)}</p>
                    {aviso && <Nota tom="aviso">{aviso}</Nota>}
                    {verificacao?.estado === "perdido" && (
                      <Nota tom="alerta">
                        O texto deste modelo não se encontrou no servidor, e os documentos gerados com ele dizem
                        que falta. Carregue o ficheiro outra vez, ou volte ao modelo da Hooses.
                      </Nota>
                    )}
                    {avisosDoPdf[lugar] && <Nota tom="aviso">{AVISO_DO_PDF}</Nota>}
                  </div>
                  <div className="definicoes__accoes">
                    {exemplo && (
                      <BotaoDoPdf
                        gerar={gerarExemplo(exemplo)}
                        nome={nomeDoPdfDoExemplo(def)}
                        oQue={def.documento}
                        className="o-btn o-btn--secondary o-btn--sm"
                        rotulo="Ver o modelo"
                        antes={<Icone nome="eye" tamanho={16} />}
                        depois={<span className="o-sr-only">: {deQue}</span>}
                        aoFalhar={(falhou) => setAvisosDoPdf((a) => ({ ...a, [lugar]: falhou !== null }))}
                      />
                    )}
                    <button
                      type="button"
                      className="o-btn o-btn--secondary o-btn--sm"
                      aria-haspopup="dialog"
                      aria-label={`${proprio ? "Carregar outro modelo próprio" : "Carregar modelo próprio"}: ${deQue}`}
                      onClick={() => abrir("carregar", lugar)}
                    >
                      <Icone nome="upload" tamanho={16} />
                      {proprio ? "Carregar outro" : "Carregar modelo próprio"}
                    </button>
                    {proprio && (
                      <button
                        type="button"
                        className="o-btn o-btn--ghost o-btn--sm"
                        aria-haspopup="dialog"
                        aria-label={`Voltar ao modelo da Hooses: ${deQue}`}
                        onClick={() => abrir("voltar", lugar)}
                      >
                        <Icone nome="refresh" tamanho={16} />
                        Voltar ao da Hooses
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="editar-casa__accoes">
            <button
              type="button"
              className="o-btn o-btn--secondary o-btn--sm"
              aria-haspopup="dialog"
              aria-label={`Lista das marcas dos ${seccao.titulo.toLowerCase()}`}
              onClick={() => setFolha("marcas")}
            >
              <Icone nome="fileText" tamanho={16} />
              Lista das marcas
            </button>
          </div>
        </div>
      </section>

      {/* As folhas fora do cartão: são da secção, mas não vivem dentro do vidro
          dela. */}
      <FolhaDoModeloProprio
        aberta={folha === "carregar"}
        aoFechar={fechar}
        lugar={lugarDaFolha}
        aoGuardar={(frase) => {
          setFolha(null);
          setFeito(frase);
        }}
      />
      <FolhaDasMarcas aberta={folha === "marcas"} aoFechar={fechar} documento={documento} />
      <Folha
        aberta={folha === "voltar"}
        aoFechar={fechar}
        titulo="Voltar ao modelo da Hooses"
        subtitulo={nomeCompleto(definicaoDoLugar(lugarDaFolha))}
        rodape={(
          <>
            <button type="button" className="o-btn marcar__voltar" onClick={fechar}>Cancelar</button>
            <BotaoDeGuardar className="o-btn o-btn--danger" aoCarregar={voltar}>Voltar ao da Hooses</BotaoDeGuardar>
          </>
        )}
      >
        <div className="o-stack">
          <p className="o-body">
            {documento === "contrato"
              ? "Os contratos deste lugar gerados a partir de agora escrevem-se com o modelo da Hooses."
              : `O regulamento das casas ${definicaoDoLugar(lugarDaFolha).unidade === "quarto" ? "arrendadas por quartos" : "arrendadas inteiras"} `
                + "passa a escrever-se com o modelo da Hooses, na ligação de cada uma e no anexo dos contratos gerados a "
                + "partir de agora."}
            {" "}Os contratos já gerados com {ficheiroDaFolha ?? "o modelo próprio"} continuam com ele. Para o
            voltar a usar, carrega-se outra vez o ficheiro: a app não guarda uma cópia que se possa repor.
          </p>
          {razaoDoVoltar && <Nota tom="alerta">{razaoDoVoltar}</Nota>}
        </div>
      </Folha>
    </>
  );
}
