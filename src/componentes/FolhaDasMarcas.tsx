import { useMemo, useRef, useState } from "react";
import { Folha } from "./Folha";
import { Nota } from "./Nota";
import { Seletor } from "./Seletor";
import { paraCopiar } from "./escritaDosModelos";
import type { DocumentoDosModelos } from "./escritaDosModelos";
import { Icone } from "../lib/Icone";
import { lugarDoContrato, lugarDoRegulamento } from "../modelos/lugares";
import { marcasDoLugar } from "../modelos/marcas";
import type { MarcaNaLista } from "../modelos/marcas";

/** A lista das marcas de uma secção das Definições, para consultar e copiar
 *  (caderno `docs/cadernos/2026-10-11-modelos-e-importar-contrato.md`, secção
 *  1): cada marca com o que escreve e um exemplo, agrupadas — no contrato, o
 *  senhorio, os titulares (ou a empresa e os residentes), o locado, as
 *  condições, a entidade gestora e os blocos; no regulamento, a organização, a casa e cada lista com as marcas que
 *  vivem dentro dela.
 *
 *  **Uma por secção, e não uma por lugar**: os seis lugares de contrato têm
 *  quase as mesmas marcas — o de dois titulares tem as do segundo, o de quarto
 *  tem a do quarto, o de uma empresa as dela e as dos residentes no lugar das da
 *  pessoa que arrenda —, e seis botões iguais, um em cada linha, eram ruído.
 *  Escolhe-se o lugar lá dentro, pelas perguntas que o decidem (o que se
 *  arrenda, quem arrenda e, com pessoas, quantas assinam), presas ao topo da
 *  folha.
 *
 *  **A lista sai do código** (`marcasDoLugar`): uma marca nova numa tabela
 *  aparece aqui no mesmo dia, e o exemplo é o que o documento escreveria. Aqui
 *  só se desenha.
 *
 *  **Copiar copia a marca tal como se escreve** (`paraCopiar`); quando o browser
 *  recusa a área de transferência, a marca já está seleccionável de um toque, e
 *  diz-se isso. As linhas não são cartões — são as linhas de um painel, como as
 *  das fichas — e não se elevam. */
export function FolhaDasMarcas({ aberta, aoFechar, documento }: {
  aberta: boolean;
  aoFechar: () => void;
  documento: DocumentoDosModelos;
}) {
  const [unidade, setUnidade] = useState<"quarto" | "casa">("quarto");
  const [arrendatario, setArrendatario] = useState<"pessoas" | "empresa">("pessoas");
  const [titulares, setTitulares] = useState<"1" | "2">("1");
  const [copiada, setCopiada] = useState<{ marca: string; ok: boolean } | null>(null);
  const relogio = useRef<number | undefined>(undefined);

  const lugar = documento === "contrato"
    ? lugarDoContrato(unidade, Number(titulares), arrendatario === "empresa")
    : lugarDoRegulamento(unidade);
  const grupos = useMemo(() => marcasDoLugar(lugar), [lugar]);

  async function copiar(m: MarcaNaLista) {
    window.clearTimeout(relogio.current);
    try {
      await navigator.clipboard.writeText(paraCopiar(m));
      setCopiada({ marca: m.marca, ok: true });
      relogio.current = window.setTimeout(() => setCopiada((c) => (c?.marca === m.marca ? null : c)), 2400);
    } catch {
      setCopiada({ marca: m.marca, ok: false });
    }
  }

  return (
    <Folha
      aberta={aberta}
      aoFechar={aoFechar}
      titulo="Lista das marcas"
      subtitulo={documento === "contrato" ? "Modelos de contrato" : "Modelos do regulamento"}
      cabecalho={(
        <div className="marcas__escolha">
          <Seletor
            rotulo={documento === "contrato" ? "O que se arrenda" : "Como se arrenda a casa"}
            opcoes={documento === "contrato"
              ? [{ id: "quarto", nome: "Quarto" }, { id: "casa", nome: "Casa inteira" }]
              : [{ id: "quarto", nome: "Casa por quartos" }, { id: "casa", nome: "Casa inteira" }]}
            escolhida={unidade}
            aoEscolher={(id) => setUnidade(id)}
          />
          {documento === "contrato" && (
            <Seletor
              rotulo="Quem arrenda"
              opcoes={[{ id: "pessoas", nome: "Pessoas" }, { id: "empresa", nome: "Uma empresa" }]}
              escolhida={arrendatario}
              aoEscolher={(id) => setArrendatario(id)}
            />
          )}
          {/* Com uma empresa, assina ela, e os residentes não escolhem o lugar. */}
          {documento === "contrato" && arrendatario === "pessoas" && (
            <Seletor
              rotulo="Quantos assinam"
              opcoes={[{ id: "1", nome: "1 arrendatário" }, { id: "2", nome: "2 arrendatários" }]}
              escolhida={titulares}
              aoEscolher={(id) => setTitulares(id)}
            />
          )}
        </div>
      )}
    >
      <div className="marcas">
        <p className="o-body">
          {documento === "contrato"
            ? "Escrevem-se no modelo tal como estão aqui, com as chavetas, no Word ou em Markdown, e a app troca cada "
              + "uma pelo dado do contrato quando o gera. Uma marca pode ir a negrito ou em itálico, desde que vá inteira."
            : "Escrevem-se no modelo tal como estão aqui, com as chavetas, no Word ou em Markdown, e a app troca cada "
              + "uma pelo que é da casa e da organização quando escreve o regulamento. Uma marca pode ir a negrito ou "
              + "em itálico, desde que vá inteira."}
        </p>
        {grupos.map((g) => (
          <section key={g.nome} className="marcas__grupo">
            <h3 className="o-overline">{g.nome}</h3>
            <ul className="consumos__conta marcas__lista">
              {g.marcas.map((m) => {
                const esta = copiada?.marca === m.marca ? copiada : null;
                return (
                  <li key={m.marca} className="marcas__item">
                    <div className="marcas__cabeca">
                      <span className="marcas__marca">{m.marca}</span>
                      <button
                        type="button"
                        className="o-btn o-btn--icon o-btn--ghost o-btn--sm o-pressable"
                        aria-label={`Copiar ${m.marca}`}
                        title="Copiar"
                        onClick={() => { void copiar(m); }}
                      >
                        <Icone nome={esta?.ok ? "check" : "copy"} tamanho={16} />
                      </button>
                    </div>
                    <p className="marcas__escreve">{m.escreve}</p>
                    {m.exemplo !== "—" && (
                      <p className="marcas__exemplo">
                        <span className="marcas__rotulo">{m.bloco ? "No modelo da Hooses: " : "Exemplo: "}</span>
                        {m.exemplo}
                      </p>
                    )}
                    {esta && !esta.ok && (
                      <Nota tom="aviso">
                        O browser não deixou copiar. A marca fica seleccionada com um toque: copie-a à mão.
                      </Nota>
                    )}
                  </li>
                );
              })}
            </ul>
            {g.nota && <Nota>{g.nota}</Nota>}
          </section>
        ))}
        {/* Só para quem ouve o ecrã: o visto no botão é para quem vê. */}
        <p className="o-sr-only" role="status">{copiada?.ok ? `${copiada.marca} copiada.` : ""}</p>
      </div>
    </Folha>
  );
}
