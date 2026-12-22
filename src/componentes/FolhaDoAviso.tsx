import { useEffect, useRef, useState } from "react";
import { Folha } from "./Folha";
import { Nota } from "./Nota";
import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { CampoDoFormulario } from "./CampoDoFormulario";
import { Icone } from "../lib/Icone";
import type { Aviso } from "../dados/seed";
import { apagarAviso, gravarAviso, novoIdDoAviso } from "../residente/daCasa";
import {
  MAXIMO_DO_TEXTO, MAXIMO_DO_TITULO, errosDoAviso, escritoDoAviso, fraseDoAvisoApagado, fraseDoAvisoGuardado,
} from "../gestao/avisos";
import type { CampoDoAviso, EscritoDoAviso } from "../gestao/avisos";

/** A folha de um aviso: publicá-lo numa casa, ou mudá-lo e apagá-lo (caderno
 *  `2026-10-21-a-vida-da-casa.md`, decisões 7 a 9). Abre-se da secção Avisos da
 *  ficha da casa (`AvisosDaCasa`).
 *
 *  Três campos: o título, o texto e o "Mostrar até", opcional. O dia da
 *  publicação e quem assina não se escrevem: põe-nos a base (o dia de hoje, e
 *  quem fala pela gestão nas Definições). Mudar o título ou o texto de um aviso
 *  publicado deixa à vista "Mudado a …" para os residentes; mudar só o "Mostrar
 *  até" não. Apagar pergunta antes, e tira-o do Início e do sino de todos.
 *
 *  Os erros junto aos campos são os da base, palavra por palavra
 *  (`errosDoAviso`), contados com o dia de Lisboa que a lista lhe passa, que é o
 *  da base, e aparecem
 *  ao tentar guardar; a recusa da base, se ainda assim vier, diz-se no fim.
 *  Nenhuma folha se fecha sozinha: diz o que fez, e quem a abriu fecha-a e
 *  mostra a frase.
 *
 *  Cada abertura fixa duas coisas: o id de um aviso novo, para carregar outra vez
 *  em "Publicar" depois de uma falha de rede não o duplicar; e o aviso como
 *  estava, que vai para a base (`antes`, nulo num aviso novo), para uma mudança
 *  feita noutro separador entretanto não ser reposta sem se ver, nem um aviso
 *  que um "Publicar" sem resposta já gravou ser mudado sem conferir. */
export function FolhaDoAviso({ aberta, aoFechar, casaId, casa, aviso, hoje, aoFeito }: {
  aberta: boolean;
  aoFechar: () => void;
  casaId: string;
  /** O nome da casa, para o subtítulo. */
  casa: string;
  /** O aviso a mudar, ou `null` para um novo. */
  aviso: Aviso | null;
  /** O dia de Lisboa, o mesmo da lista. */
  hoje: string;
  aoFeito: (frase: string) => void;
}) {
  const painel = useRef<HTMLDivElement>(null);
  const aRazao = useRef<HTMLDivElement>(null);
  const oApagar = useRef<HTMLButtonElement>(null);
  const oDesistir = useRef<HTMLButtonElement>(null);
  const pediuAConfirmacao = useRef(false);
  /* Cada abertura tem o seu número: o resultado de uma gravação que acaba depois
     de a folha se fechar (Escape, "Cancelar", outra casa) não cai na seguinte. */
  const abertura = useRef(0);

  const [abertaAntes, setAbertaAntes] = useState(false);
  const [escrito, setEscrito] = useState<EscritoDoAviso>(() => escritoDoAviso(aviso));
  const [tentou, setTentou] = useState(false);
  const [razao, setRazao] = useState<string | null>(null);
  const [aConfirmar, setAConfirmar] = useState(false);
  const [id, setId] = useState(() => aviso?.id ?? novoIdDoAviso());

  /* Cada abertura começa do aviso como está agora. Arruma-se ao abrir, e não ao
     fechar, para a folha sair com o que mostrava. */
  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      setEscrito(escritoDoAviso(aviso));
      setId(aviso?.id ?? novoIdDoAviso());
      setTentou(false);
      setRazao(null);
      setAConfirmar(false);
    }
  }

  /* Abrir e fechar mudam o número da abertura. */
  useEffect(() => {
    abertura.current += 1;
  }, [aberta]);

  useEffect(() => {
    if (!razao) return;
    const suave = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    aRazao.current?.scrollIntoView({ block: "nearest", behavior: suave ? "smooth" : "auto" });
  }, [razao]);

  /* O rodapé troca de botões ao pedir a confirmação: o foco passa ao "Cancelar"
     dela, e volta ao "Apagar" quando se desiste. */
  useEffect(() => {
    if (!pediuAConfirmacao.current) return;
    pediuAConfirmacao.current = false;
    (aConfirmar ? oDesistir : oApagar).current?.focus();
  }, [aConfirmar]);

  function confirmarApagar(sim: boolean) {
    pediuAConfirmacao.current = true;
    setAConfirmar(sim);
  }

  const erros = errosDoAviso(escrito, hoje, aviso?.data);
  const erroDe = (campo: CampoDoAviso) => (tentou ? erros[campo] ?? null : null);

  function mudar(parte: Partial<EscritoDoAviso>) {
    setEscrito((e) => ({ ...e, ...parte }));
    setRazao(null);
  }

  async function guardar() {
    if (Object.values(erros).some(Boolean)) {
      setTentou(true);
      requestAnimationFrame(() => painel.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    const esta = abertura.current;
    const r = await gravarAviso({
      id,
      casaId,
      titulo: escrito.titulo.trim(),
      texto: escrito.texto.trim(),
      ...(escrito.ate ? { ate: escrito.ate } : {}),
      antes: aviso ? { titulo: aviso.titulo, texto: aviso.texto, ...(aviso.ate ? { ate: aviso.ate } : {}) } : null,
    });
    if (esta !== abertura.current) return;
    if (!r.ok) {
      setRazao(r.razao);
      return;
    }
    aoFeito(fraseDoAvisoGuardado(aviso, escrito, hoje));
  }

  async function apagar() {
    if (!aviso) return;
    const esta = abertura.current;
    const r = await apagarAviso(aviso.id);
    if (esta !== abertura.current) return;
    setAConfirmar(false);
    if (!r.ok) {
      setRazao(r.razao);
      return;
    }
    aoFeito(fraseDoAvisoApagado(aviso, hoje));
  }

  const rodape = aConfirmar && aviso ? (
    <>
      <span className="editar-casa__confirmacao">
        <Nota tom="alerta" comoSpan>O aviso sai do Início e do sino de todos os residentes, e não volta.</Nota>
      </span>
      <button ref={oDesistir} type="button" className="o-btn" onClick={() => confirmarApagar(false)}>Cancelar</button>
      <BotaoDeGuardar className="o-btn o-btn--danger" aoCarregar={apagar}>
        <Icone nome="trash" tamanho={20} />
        Apagar aviso
      </BotaoDeGuardar>
    </>
  ) : (
    <>
      {aviso && (
        <button
          ref={oApagar}
          type="button"
          className="o-btn o-btn--danger-quiet ficha__eliminar"
          onClick={() => confirmarApagar(true)}
        >
          <Icone nome="trash" tamanho={20} />
          Apagar
        </button>
      )}
      <button type="button" className="o-btn marcar__voltar" onClick={aoFechar}>Cancelar</button>
      <BotaoDeGuardar className="o-btn o-btn--primary" aoCarregar={guardar}>{aviso ? "Guardar" : "Publicar"}</BotaoDeGuardar>
    </>
  );

  return (
    <Folha aberta={aberta} aoFechar={aoFechar} titulo={aviso ? aviso.titulo : "Novo aviso"} subtitulo={casa} rodape={rodape}>
      <div ref={painel} className="editar-casa__ecra">
        <CampoDoFormulario id="aviso-titulo" rotulo="Título" erro={erroDe("titulo")}>
          {(ligacao) => (
            <input
              {...ligacao}
              className="o-input"
              type="text"
              maxLength={MAXIMO_DO_TITULO}
              value={escrito.titulo}
              onChange={(e) => mudar({ titulo: e.target.value })}
            />
          )}
        </CampoDoFormulario>

        <CampoDoFormulario
          id="aviso-texto"
          rotulo="Texto"
          opcional
          erro={erroDe("texto")}
          dica="O que os residentes precisam de saber: o quê, quando e o que têm de fazer."
        >
          {(ligacao) => (
            <textarea
              {...ligacao}
              className="o-textarea"
              rows={5}
              maxLength={MAXIMO_DO_TEXTO}
              value={escrito.texto}
              onChange={(e) => mudar({ texto: e.target.value })}
            />
          )}
        </CampoDoFormulario>

        <CampoDoFormulario
          id="aviso-ate"
          rotulo="Mostrar até"
          opcional
          erro={erroDe("ate")}
          dica="Passado este dia, o aviso sai do Início dos residentes. Sem data, fica até o apagar."
        >
          {(ligacao) => (
            <input
              {...ligacao}
              className="o-input"
              type="date"
              min={aviso ? aviso.data : hoje}
              value={escrito.ate}
              onChange={(e) => mudar({ ate: e.target.value })}
            />
          )}
        </CampoDoFormulario>

        <Nota>
          {aviso
            ? "Mudar o título ou o texto deixa à vista, para os residentes, o dia em que mudou."
            : "Aparece no Início e no sino de quem mora na casa, em nome de quem fala pela gestão nas Definições."}
        </Nota>

        <div ref={aRazao}>{razao && <Nota tom="alerta">{razao}</Nota>}</div>
      </div>
    </Folha>
  );
}
