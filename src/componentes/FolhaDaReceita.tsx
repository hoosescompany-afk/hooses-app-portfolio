import { useId, useRef, useState } from "react";
import { Folha } from "./Folha";
import { Nota } from "./Nota";
import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { CampoDoFormulario } from "./CampoDoFormulario";
import { ComSufixo, Pilulas } from "./PecasDosCampos";
import { EscolhaDaCasa } from "./EscolhaDaCasa";
import { useSessao } from "../auth/sessao";
import { CATEGORIAS_DE_RECEITA, escritaDaReceita, problemasDaReceita } from "../receitas/modelo";
import type { CampoDaReceita, ReceitaAvulsa, ReceitaEscrita } from "../receitas/modelo";
import { criarReceita, mudarReceita } from "../receitas/loja";
import type { VistaDaGestao } from "../gestao/dados";

/** "Nova receita", ou "Editar", de uma receita avulsa (caderno
 *  `2026-10-12-receitas.md`, ponto 4): a casa, o que é, o que foi, o valor, o dia
 *  em que entrou e, opcional, o contrato de quem pagou. É o único sítio onde uma
 *  receita avulsa entra, como a folha das despesas nas Despesas. Mostra o erro
 *  de um campo ao sair dele ou ao tentar guardar, e não se fecha sozinha: chama
 *  `aoGuardar` com a receita e a frase. */
export function FolhaDaReceita({ aberta, aoFechar, receita, gestao, aoGuardar }: {
  aberta: boolean;
  aoFechar: () => void;
  /** A que se edita; sem ela, uma nova. */
  receita: ReceitaAvulsa | null;
  gestao: Pick<VistaDaGestao, "casas" | "contratos" | "hoje">;
  aoGuardar: (feito: { receita: ReceitaAvulsa; frase: string }) => void;
}) {
  const { utilizador } = useSessao();
  const id = useId();
  const corpo = useRef<HTMLDivElement>(null);
  const [abertaAntes, setAbertaAntes] = useState(false);
  const vazia = (): ReceitaEscrita => ({
    casaId: gestao.casas.length === 1 ? gestao.casas[0].id : "", categoria: "", descricao: "", valor: "", data: gestao.hoje, contratoId: "",
  });
  const [escrita, setEscrita] = useState<ReceitaEscrita>(vazia);
  const [deixados, setDeixados] = useState<ReadonlySet<CampoDaReceita>>(new Set());
  const [tentou, setTentou] = useState(false);
  const [razao, setRazao] = useState<string | null>(null);

  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setEscrita(receita ? escritaDaReceita(receita) : vazia());
      setDeixados(new Set());
      setTentou(false);
      setRazao(null);
    }
  }

  const problemas = problemasDaReceita(escrita, gestao.hoje);
  const erroDe = (campo: CampoDaReceita) => (tentou || deixados.has(campo) ? problemas[campo] : undefined);
  const ver = (campo: CampoDaReceita) => setDeixados((d) => (d.has(campo) ? d : new Set(d).add(campo)));
  const mudar = (m: Partial<ReceitaEscrita>) => { setEscrita({ ...escrita, ...m }); setRazao(null); };
  /* Os contratos da casa escolhida que tocam o dia: quem lá mora, ou morou. */
  const contratos = gestao.contratos.filter((c) => c.casa.id === escrita.casaId);

  async function guardar() {
    if (Object.keys(problemas).length > 0) {
      setTentou(true);
      requestAnimationFrame(() => corpo.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    const feito = await (receita ? mudarReceita(receita.id, escrita) : criarReceita(escrita, utilizador?.nome ?? "Gestão"));
    if (!feito.ok) { setRazao(feito.razao); return; }
    aoGuardar({ receita: feito.receita, frase: feito.frase });
  }

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo={receita ? "Editar a receita" : "Nova receita"}
      subtitulo="Fora das mensalidades: um reembolso, o estacionamento, a lavandaria, uma multa"
      rodape={(
        <>
          <button type="button" className="o-btn marcar__voltar" onClick={aoFechar}>Cancelar</button>
          <BotaoDeGuardar className="o-btn o-btn--primary" aoCarregar={guardar}>{receita ? "Guardar" : "Registar"}</BotaoDeGuardar>
        </>
      )}
    >
      <div ref={corpo} className="ficha o-stack despesa">
        {gestao.casas.length > 1 && (
          <EscolhaDaCasa
            casas={gestao.casas}
            escolhida={escrita.casaId}
            vazio="Escolha a casa"
            aoEscolher={(casaId) => { mudar({ casaId, contratoId: "" }); ver("casa"); }}
            erro={erroDe("casa")}
          />
        )}

        <Pilulas
          rotulo="O que é"
          opcoes={CATEGORIAS_DE_RECEITA}
          escolhidas={escrita.categoria ? [escrita.categoria] : []}
          aoAlternar={(categoria) => { mudar({ categoria }); ver("categoria"); }}
          erro={erroDe("categoria")}
        />

        <CampoDoFormulario id={`${id}-descricao`} rotulo="O que foi" erro={erroDe("descricao")}>
          {(ligacao) => (
            <input
              {...ligacao}
              className="o-input"
              type="text"
              placeholder="Reembolso da chave suplente"
              value={escrita.descricao}
              onChange={(e) => mudar({ descricao: e.target.value })}
              onBlur={() => ver("descricao")}
            />
          )}
        </CampoDoFormulario>

        <div className="condicoes__par">
          <CampoDoFormulario id={`${id}-valor`} rotulo="Valor" erro={erroDe("valor")}>
            {(ligacao) => (
              <ComSufixo sufixo="€">
                <input
                  {...ligacao}
                  className="o-input"
                  type="text"
                  inputMode="decimal"
                  placeholder="0,00"
                  value={escrita.valor}
                  onChange={(e) => mudar({ valor: e.target.value })}
                  onBlur={() => ver("valor")}
                />
              </ComSufixo>
            )}
          </CampoDoFormulario>
          <CampoDoFormulario id={`${id}-data`} rotulo="Dia em que entrou" erro={erroDe("data")}>
            {(ligacao) => (
              <input
                {...ligacao}
                className="o-input"
                type="date"
                max={gestao.hoje}
                value={escrita.data}
                onChange={(e) => mudar({ data: e.target.value })}
                onBlur={() => ver("data")}
              />
            )}
          </CampoDoFormulario>
        </div>

        {escrita.casaId && contratos.length > 0 && (
          <CampoDoFormulario id={`${id}-contrato`} rotulo="Quem pagou" opcional dica="O contrato do inquilino, quando foi um.">
            {(ligacao) => (
              <select {...ligacao} className="o-select" value={escrita.contratoId} onChange={(e) => mudar({ contratoId: e.target.value })}>
                <option value="">Ninguém em particular</option>
                {contratos.map((c) => (
                  <option key={c.contrato.id} value={c.contrato.id}>
                    {c.unidade.tipo === "casa" ? "Casa inteira" : c.unidade.nome} · {c.titulares.map((t) => t.nome).join(" e ")}
                  </option>
                ))}
              </select>
            )}
          </CampoDoFormulario>
        )}

        <Nota>Conta nos Relatórios em "Outras receitas", e não na base da comissão de gestão, que é a renda.</Nota>
        {/* O reembolso do imposto do selo de um contrato que o põe a cargo de
            quem arrenda já entra nos Relatórios, presumido pago na assinatura. */}
        {(escrita.categoria === "reembolso" || escrita.categoria === "outra") && (
          <Nota>
            O imposto do selo que quem arrenda reembolsa, num contrato que o põe a cargo dele, conta-se sozinho nos
            Relatórios: registado também aqui, contava duas vezes.
          </Nota>
        )}
        {razao && <Nota tom="alerta">{razao}</Nota>}
      </div>
    </Folha>
  );
}
