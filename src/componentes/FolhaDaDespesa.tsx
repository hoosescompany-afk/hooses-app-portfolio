import { useId, useState } from "react";
import { Folha } from "./Folha";
import { Nota } from "./Nota";
import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { CampoDoFormulario } from "./CampoDoFormulario";
import { ComSufixo, Pilulas } from "./PecasDosCampos";
import { EscolhaDaCasa } from "./EscolhaDaCasa";
import { useSessao } from "../auth/sessao";
import { diaEMes, euros } from "../lib/formato";
import {
  CATEGORIAS, CATEGORIAS_DE_ESCOLHA, FREQUENCIAS, PASSAR_PARA_OS_CREDITOS, QUEM_PAGA, escritaDe, lerValor,
  problemasDaDespesa, regraEmPalavras,
} from "../despesas/modelo";
import type { CampoDaDespesa, Despesa, DespesaEscrita, DespesaRegular, Frequencia } from "../despesas/modelo";
import { criarDespesa, mudarDespesa, mudarRegular } from "../despesas/loja";
import type { VistaDaGestao } from "../gestao/dados";
import "../app/despesas.css";

/** Para que abre a folha: uma despesa nova (com o que já se sabe dela, quando
 *  vem de uma ocorrência), ou mudar uma avulsa ou uma regular. */
export type ModoDaFolhaDaDespesa =
  | { tipo: "nova"; inicial?: Partial<DespesaEscrita> }
  | { tipo: "despesa"; despesa: Despesa }
  | { tipo: "regular"; regular: DespesaRegular };

const TODOS: CampoDaDespesa[] = ["casa", "categoria", "descricao", "valor", "contrato", "data", "ate"];

/** A folha de uma despesa (caderno `2026-10-12-despesas.md`): o que foi, quanto,
 *  quando, onde e quem paga, e, numa nova, se se repete.
 *
 *  **Um ecrã só, como a do fecho**: são campos curtos, e todos à vista dizem
 *  logo o que uma despesa é. Os erros aparecem junto ao campo, com as palavras
 *  da loja (`problemasDaDespesa`), quando se sai de um campo escrito ou se tenta
 *  guardar.
 *
 *  **Quem paga é o senhorio por omissão**, e muda-se; o inquilino pede o
 *  contrato. Numa regular, a frequência e a primeira vez dizem a regra, e o dia
 *  da semana (ou do mês) é o da primeira vez.
 *
 *  **É o único sítio onde uma despesa entra**, decidido pelo Bruno a 12 de
 *  outubro de 2026: "a inserção terá de ser feita única e exclusivamente pela
 *  página de despesas para evitar duplas entradas de dados". A Utilização e a
 *  ficha de uma ocorrência mostram as despesas, e não as registam. O custo de
 *  uma ocorrência é uma avulsa ligada a ela pelo campo **Ocorrência**: escolhê-la
 *  propõe o sítio dela, e a ficha da ocorrência passa a mostrar o custo. */
export function FolhaDaDespesa({ aberta, aoFechar, modo, gestao, aoGuardar }: {
  aberta: boolean;
  aoFechar: () => void;
  modo: ModoDaFolhaDaDespesa;
  gestao: Pick<VistaDaGestao, "hoje" | "casas" | "linhasDasCasas" | "unidades" | "contratos" | "ocorrencias" | "inquilinos" | "temConsumos">;
  aoGuardar: (feito: { despesaId?: string; regularId?: string; frase: string }) => void;
}) {
  const { utilizador } = useSessao();
  const id = useId();
  const inicial = (): DespesaEscrita => {
    if (modo.tipo === "despesa") return escritaDe(modo.despesa);
    if (modo.tipo === "regular") return escritaDe(modo.regular);
    return {
      casaId: gestao.casas.length === 1 ? gestao.casas[0].id : "",
      categoria: "", descricao: "", valor: "", quemPaga: "senhorio", contratoId: "", onde: "", fornecedor: "",
      repete: "", data: gestao.hoje, ate: "", ocorrenciaId: "",
      ...modo.inicial,
    };
  };
  const [escrito, setEscrito] = useState<DespesaEscrita>(inicial);
  const [vistos, setVistos] = useState<ReadonlySet<CampoDaDespesa>>(new Set());
  const [recusa, setRecusa] = useState<string | null>(null);

  /* Cada abertura começa do princípio, com o que o modo diz. Durante o render,
     e não num efeito, para não haver um primeiro desenho com o que lá estava. */
  const [abertaAntes, setAbertaAntes] = useState(aberta);
  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setEscrito(inicial());
      setVistos(new Set());
      setRecusa(null);
    }
  }

  const problemas = problemasDaDespesa(escrito);
  const erroDe = (campo: CampoDaDespesa) => (vistos.has(campo) ? problemas[campo] ?? null : null);
  const mudar = (parte: Partial<DespesaEscrita>) => { setEscrito((e) => ({ ...e, ...parte })); setRecusa(null); };
  const ver = (campo: CampoDaDespesa) => setVistos((v) => new Set(v).add(campo));

  const casa = gestao.casas.find((c) => c.id === escrito.casaId);
  const linhaDaCasa = gestao.linhasDasCasas.find((l) => l.casa.id === escrito.casaId);
  const espacos = linhaDaCasa?.espacosEEquipamentos ?? [];
  const quartos = gestao.unidades.filter((u) => u.unidade.casaId === escrito.casaId && u.unidade.tipo === "quarto");
  /* Os contratos da casa, os vivos primeiro: é de um desses que um inquilino
     paga, e uma limpeza de saída liga-se ao que acabou. */
  const contratos = gestao.contratos
    .filter((c) => c.casa.id === escrito.casaId)
    .sort((a, b) => Number(b.situacao === "emVigor") - Number(a.situacao === "emVigor") || b.contrato.inicio.localeCompare(a.contrato.inicio));
  const emQuarto = escrito.onde.startsWith("quarto:");
  /* As ocorrências da casa, as mais recentes primeiro, para ligar o custo a uma. */
  const ocorrencias = gestao.ocorrencias
    .filter((o) => o.casaId === escrito.casaId)
    .sort((a, b) => b.criada.localeCompare(a.criada));
  /* O sítio de uma ocorrência como a despesa o escreve: o espaço, ou o quarto
     de quem escreveu — nunca numa anónima, que o quarto diria quem. */
  const ondeDaOcorrencia = (o: (typeof ocorrencias)[number]) => {
    if (o.onde !== "quarto" && o.onde !== "casa" && o.onde !== "gestao") return `espaco:${o.onde}`;
    if (o.onde !== "quarto" || o.anonima || !o.autorId) return "";
    const unidade = gestao.inquilinos.find((i) => i.inquilino.id === o.autorId)?.unidade;
    return unidade && unidade.tipo === "quarto" ? `quarto:${unidade.id}` : "";
  };
  const mostraContrato = escrito.quemPaga === "inquilino" || emQuarto;
  /* Os créditos escrevem-se na ficha da casa, e a categoria deles não se escolhe
     numa despesa nova (caderno `2026-10-30-creditos.md`, decisão 6). Numa antiga
     que já a tem, a pílula fica, para a escolha não mudar sozinha ao guardar. */
  const eraCredito = modo.tipo === "despesa" ? modo.despesa.categoria === "creditos"
    : modo.tipo === "regular" ? modo.regular.categoria === "creditos" : false;
  const repete = modo.tipo === "regular" || escrito.repete !== "";

  async function guardar() {
    setVistos(new Set(TODOS));
    if (Object.keys(problemas).length > 0) return;
    const autor = utilizador?.nome ?? "A gestão";
    if (modo.tipo === "despesa") {
      const feito = await mudarDespesa(modo.despesa.id, escrito);
      if (!feito.ok) { setRecusa(feito.razao); return; }
      aoGuardar({ despesaId: feito.despesa.id, frase: "Guardada." });
      return;
    }
    if (modo.tipo === "regular") {
      const feito = await mudarRegular(modo.regular.id, escrito);
      if (!feito.ok) { setRecusa(feito.razao); return; }
      aoGuardar({ regularId: feito.regular.id, frase: "Guardada. A regra vale para as vezes passadas e para as que vêm." });
      return;
    }
    const feito = await criarDespesa(escrito, autor);
    if (!feito.ok) { setRecusa(feito.razao); return; }
    if ("regular" in feito) {
      const r = feito.regular;
      aoGuardar({
        regularId: r.id,
        frase: `Registada: ${euros(r.valor)}, ${regraEmPalavras(r).toLowerCase()}, desde ${diaEMes(r.desde)}. `
          + "A app conta-a sozinha até se terminar.",
      });
    } else {
      aoGuardar({ despesaId: feito.despesa.id, frase: `Registada: ${euros(feito.despesa.valor)} a ${diaEMes(feito.despesa.data)}.` });
    }
  }

  const titulo = modo.tipo === "nova" ? "Nova despesa"
    : modo.tipo === "regular" ? "Editar despesa regular" : "Editar despesa";
  const valorLido = lerValor(escrito.valor);

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo={titulo}
      subtitulo={casa?.nome}
      rodape={(
        <>
          <button type="button" className="o-btn" onClick={aoFechar}>Cancelar</button>
          <BotaoDeGuardar className="o-btn o-btn--primary" aoCarregar={guardar}>
            {modo.tipo === "nova" ? "Registar" : "Guardar"}
          </BotaoDeGuardar>
        </>
      )}
    >
      <div className="ficha o-stack despesa">
        {gestao.casas.length > 1 && (
          <EscolhaDaCasa
            casas={gestao.casas}
            escolhida={escrito.casaId}
            aoEscolher={(casaId) => { mudar({ casaId, onde: "", contratoId: "", ocorrenciaId: "" }); ver("casa"); }}
            erro={erroDe("casa")}
          />
        )}

        <Pilulas
          rotulo="Categoria"
          opcoes={eraCredito ? CATEGORIAS : CATEGORIAS_DE_ESCOLHA}
          escolhidas={escrito.categoria ? [escrito.categoria] : []}
          aoAlternar={(categoria) => { mudar({ categoria }); ver("categoria"); }}
          erro={erroDe("categoria")}
        />
        {escrito.categoria === "obras" && (
          <Nota>
            É investimento na casa, e não custo do mês: paga pelo senhorio, soma ao que a casa custou e fica fora do
            resultado do mês nos Relatórios.
          </Nota>
        )}
        {escrito.categoria === "creditos" && <Nota tom="aviso">{PASSAR_PARA_OS_CREDITOS}</Nota>}
        {/* Os Relatórios contam sozinhos o imposto sobre as rendas e o do selo
            dos contratos novos (caderno `2026-10-30-impostos-e-media.md`):
            registados também aqui, saíam duas vezes do resultado. */}
        {escrito.categoria === "impostos" && (
          <Nota>
            O imposto sobre as rendas e o imposto do selo dos contratos novos contam-se sozinhos nos Relatórios:
            registados também aqui, contavam duas vezes. Aqui ficam o IMI, o AIMI e as outras taxas.
          </Nota>
        )}
        {/* As facturas da água, da luz e do gás têm o seu sítio (caderno
            `2026-10-21-a-vida-da-casa.md`, decisão 1): registadas aqui, entravam
            duas vezes nos Relatórios e ficavam fora do acerto do excedente. */}
        {(escrito.categoria === "servicos" || escrito.categoria === "outra")
          && (!escrito.casaId || gestao.temConsumos(escrito.casaId)) && (
          <Nota>
            Numa casa com provisão de consumos, a água, a luz e o gás carregam-se como facturas na Utilização,
            separador Consumos: registados também aqui, contavam duas vezes nos Relatórios.
          </Nota>
        )}

        <CampoDoFormulario id={`${id}-descricao`} rotulo="O que foi" erro={erroDe("descricao")}>
          {(ligacao) => (
            <input
              {...ligacao}
              className="o-input"
              type="text"
              placeholder="Limpeza das zonas comuns"
              value={escrito.descricao}
              onChange={(e) => mudar({ descricao: e.target.value })}
              onBlur={() => ver("descricao")}
            />
          )}
        </CampoDoFormulario>

        <div className="condicoes__par">
          <CampoDoFormulario
            id={`${id}-valor`}
            rotulo="Valor"
            erro={erroDe("valor")}
            dica={repete && !Number.isNaN(valorLido) && valorLido > 0 ? "Cada vez." : undefined}
          >
            {(ligacao) => (
              <ComSufixo sufixo="€">
                <input
                  {...ligacao}
                  className="o-input"
                  type="text"
                  inputMode="decimal"
                  placeholder="0,00"
                  value={escrito.valor}
                  onChange={(e) => mudar({ valor: e.target.value })}
                  onBlur={() => ver("valor")}
                />
              </ComSufixo>
            )}
          </CampoDoFormulario>
          <CampoDoFormulario id={`${id}-data`} rotulo={repete ? "Primeira vez" : "Dia"} erro={erroDe("data")}>
            {(ligacao) => (
              <input
                {...ligacao}
                className="o-input"
                type="date"
                value={escrito.data}
                onChange={(e) => mudar({ data: e.target.value })}
                onBlur={() => ver("data")}
              />
            )}
          </CampoDoFormulario>
        </div>

        {modo.tipo !== "despesa" && (
          <Pilulas
            rotulo="Repete-se"
            opcoes={[
              ...(modo.tipo === "nova" ? [{ id: "" as Frequencia | "", nome: "Não se repete" }] : []),
              ...FREQUENCIAS,
            ]}
            escolhidas={[escrito.repete]}
            aoAlternar={(repete) => mudar({ repete })}
            dica={repete && escrito.data
              ? `${regraEmPalavras({ frequencia: (escrito.repete || "semanal") as Frequencia, desde: escrito.data })}, a partir da primeira vez. A app conta-a sozinha até ao dia de hoje, e uma vez que não aconteça marca-se na lista.`
              : undefined}
          />
        )}

        {repete && (
          <CampoDoFormulario id={`${id}-ate`} rotulo="Até" opcional erro={erroDe("ate")} dica="O último dia em que conta. Sem ele, conta até se terminar.">
            {(ligacao) => (
              <input
                {...ligacao}
                className="o-input"
                type="date"
                min={escrito.data || undefined}
                value={escrito.ate}
                onChange={(e) => mudar({ ate: e.target.value })}
                onBlur={() => ver("ate")}
              />
            )}
          </CampoDoFormulario>
        )}

        {escrito.casaId && !repete && ocorrencias.length > 0 && (
          <CampoDoFormulario
            id={`${id}-ocorrencia`}
            rotulo="Ocorrência"
            opcional
            dica="Quando é o custo de uma ocorrência da Manutenção: aparece também na ficha dela."
          >
            {(ligacao) => (
              <span className="o-select-wrap">
                <select
                  {...ligacao}
                  className="o-select"
                  value={escrito.ocorrenciaId}
                  onChange={(e) => {
                    const escolhida = ocorrencias.find((o) => o.id === e.target.value);
                    /* Escolher a ocorrência propõe o sítio dela, se ainda não há
                       nenhum escrito; um que já lá esteja não se troca. */
                    mudar({
                      ocorrenciaId: e.target.value,
                      ...(escolhida && !escrito.onde ? { onde: ondeDaOcorrencia(escolhida) } : {}),
                    });
                  }}
                >
                  <option value="">Nenhuma</option>
                  {ocorrencias.map((o) => (
                    <option key={o.id} value={o.id}>{o.assunto} · {diaEMes(o.criada)}</option>
                  ))}
                </select>
              </span>
            )}
          </CampoDoFormulario>
        )}

        {escrito.casaId && (
          <CampoDoFormulario id={`${id}-onde`} rotulo="Onde" opcional>
            {(ligacao) => (
              <span className="o-select-wrap">
                <select
                  {...ligacao}
                  className="o-select"
                  value={escrito.onde}
                  onChange={(e) => mudar({ onde: e.target.value })}
                >
                  <option value="">A casa em geral</option>
                  {espacos.length > 0 && (
                    <optgroup label="Espaços e equipamentos">
                      {espacos.map((z) => <option key={z.id} value={`espaco:${z.id}`}>{z.nome}</option>)}
                    </optgroup>
                  )}
                  {quartos.length > 0 && (
                    <optgroup label="Quartos">
                      {quartos.map((q) => <option key={q.unidade.id} value={`quarto:${q.unidade.id}`}>{q.unidade.nome}</option>)}
                    </optgroup>
                  )}
                </select>
              </span>
            )}
          </CampoDoFormulario>
        )}

        <Pilulas
          rotulo="Quem paga"
          opcoes={QUEM_PAGA}
          escolhidas={[escrito.quemPaga]}
          aoAlternar={(quemPaga) => { mudar({ quemPaga }); ver("contrato"); }}
          dica="Quase sempre o senhorio. Como se cobra a um inquilino fica para as rendas."
        />

        {mostraContrato && escrito.casaId && (
          <CampoDoFormulario
            id={`${id}-contrato`}
            rotulo={escrito.quemPaga === "inquilino" ? "De que inquilino" : "Contrato ligado"}
            opcional={escrito.quemPaga !== "inquilino"}
            dica={escrito.quemPaga === "inquilino" ? undefined : "Numa limpeza de saída, o contrato que acabou."}
            erro={erroDe("contrato")}
          >
            {(ligacao) => (
              <span className="o-select-wrap">
                <select
                  {...ligacao}
                  className="o-select"
                  value={escrito.contratoId}
                  onChange={(e) => mudar({ contratoId: e.target.value })}
                  onBlur={() => ver("contrato")}
                >
                  <option value="">{escrito.quemPaga === "inquilino" ? "Escolha o contrato" : "Nenhum"}</option>
                  {contratos.map((c) => (
                    <option key={c.contrato.id} value={c.contrato.id}>
                      {c.unidade.nome} · {c.titulares.map((t) => t.nome).join(" e ")}
                      {c.situacao === "terminado" ? " (terminado)" : c.situacao === "porComecar" ? " (por começar)" : ""}
                    </option>
                  ))}
                </select>
              </span>
            )}
          </CampoDoFormulario>
        )}

        <CampoDoFormulario id={`${id}-fornecedor`} rotulo="Fornecedor" opcional>
          {(ligacao) => (
            <input
              {...ligacao}
              className="o-input"
              type="text"
              placeholder="Quem fez ou quem cobrou"
              value={escrito.fornecedor}
              onChange={(e) => mudar({ fornecedor: e.target.value })}
            />
          )}
        </CampoDoFormulario>

        {recusa && <Nota tom="alerta">{recusa}</Nota>}
      </div>
    </Folha>
  );
}
