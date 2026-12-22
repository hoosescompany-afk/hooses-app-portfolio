import { useEffect, useRef, useState } from "react";
import { Folha } from "./Folha";
import { Nota } from "./Nota";
import { BotaoDeGuardar } from "./BotaoDeGuardar";
import { CampoDoFormulario } from "./CampoDoFormulario";
import { Pilulas } from "./PecasDosCampos";
import { Icone } from "../lib/Icone";
import type { Codigo, Unidade } from "../dados/seed";
import { apagarCodigo, gravarCodigo, novoIdDoCodigo } from "../codigos/loja";
import {
  FAMILIAS_DOS_CODIGOS, MAXIMO_DA_NOTA, MAXIMO_DE_CAMPOS, MAXIMO_DO_NOME, MAXIMO_DO_ROTULO, MAXIMO_DO_VALOR,
  camposDaFamilia, errosDoCodigo, escritoDoCodigo, familiaDe, fraseDoCodigoApagado, fraseDoCodigoGuardado, temErros,
} from "../gestao/codigos";
import type { CampoDoCodigo, EscritoDoCodigo, FamiliaDoCodigo } from "../gestao/codigos";

/* Uma chave por campo da folha, que o acompanha quando outro sai da lista. */
let ultimaChave = 0;
const novaChave = () => ++ultimaChave;

/** A folha de um código de acesso: criá-lo numa casa, ou mudá-lo e apagá-lo
 *  (caderno `2026-10-21-a-vida-da-casa.md`, decisões 11 a 15). Abre-se da secção
 *  Acessos da ficha da casa (`AcessosDaCasa`), só a quem gere a casa.
 *
 *  O que abre (a família), o nome, para quem é (a casa toda ou um quarto, numa
 *  casa por quartos), os campos e a nota. Cada campo tem um nome ("Código",
 *  "Palavra-passe"), o valor e se se tapa; a família propõe os de um código novo,
 *  e trocá-la troca-os enquanto não se mexeu neles. Os valores escrevem-se às
 *  claras, porque abrir esta folha já é o gesto que os revela; a lista tapa-os.
 *  Os campos do valor não se guardam no gestor de palavras-passe do browser: são
 *  as chaves da casa, e não as de quem as escreve.
 *
 *  Cada abertura fixa o id de um código novo, para um "Criar" repetido depois de
 *  uma falha de rede não o duplicar, e a versão de um que já existe, que a base
 *  confere: se outro separador o mudou entretanto, recusa, em vez de repor o
 *  valor antigo. Os erros junto aos campos são os da base, palavra por palavra
 *  (`errosDoCodigo`), e aparecem ao tentar guardar; a recusa da base diz-se no
 *  fim. Nenhuma folha se fecha sozinha: diz o que fez, e quem a abriu fecha-a e
 *  mostra a frase. */
export function FolhaDoCodigo({ aberta, aoFechar, casaId, casa, quartos, codigo, aoFeito }: {
  aberta: boolean;
  aoFechar: () => void;
  casaId: string;
  /** O nome da casa, para o subtítulo. */
  casa: string;
  /** Os quartos da casa, para "para quem é"; vazio numa casa inteira. */
  quartos: readonly Unidade[];
  /** O código a mudar, com os valores, ou `null` para um novo. */
  codigo: (Codigo & { versao: number }) | null;
  aoFeito: (frase: string) => void;
}) {
  const painel = useRef<HTMLDivElement>(null);
  const aRazao = useRef<HTMLDivElement>(null);
  const oApagar = useRef<HTMLButtonElement>(null);
  const oDesistir = useRef<HTMLButtonElement>(null);
  const pediuAConfirmacao = useRef(false);
  const oAcrescentar = useRef<HTMLButtonElement>(null);
  /* Cada abertura tem o seu número: o resultado de uma gravação que acaba depois
     de a folha se fechar (Escape, "Cancelar", outra casa) não cai na seguinte. */
  const abertura = useRef(0);

  const [abertaAntes, setAbertaAntes] = useState(false);
  const [escrito, setEscrito] = useState<EscritoDoCodigo>(() => escritoDoCodigo(codigo));
  const [camposMexidos, setCamposMexidos] = useState(false);
  const [id, setId] = useState(() => codigo?.id ?? novoIdDoCodigo());
  const [tentou, setTentou] = useState(false);
  const [razao, setRazao] = useState<string | null>(null);
  const [aConfirmar, setAConfirmar] = useState(false);
  const [chaves, setChaves] = useState<number[]>(() => escritoDoCodigo(codigo).campos.map(() => novaChave()));

  /* Cada abertura começa do código como está agora. Arruma-se ao abrir, e não ao
     fechar, para a folha sair com o que mostrava. */
  if (aberta !== abertaAntes) {
    setAbertaAntes(aberta);
    if (aberta) {
      const inicial = escritoDoCodigo(codigo);
      setEscrito(inicial);
      setChaves(inicial.campos.map(() => novaChave()));
      setCamposMexidos(false);
      setId(codigo?.id ?? novoIdDoCodigo());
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

  useEffect(() => {
    if (!pediuAConfirmacao.current) return;
    pediuAConfirmacao.current = false;
    (aConfirmar ? oDesistir : oApagar).current?.focus();
  }, [aConfirmar]);

  function confirmarApagar(sim: boolean) {
    pediuAConfirmacao.current = true;
    setAConfirmar(sim);
  }

  const erros = errosDoCodigo(escrito);
  const visivel = (erro?: string) => (tentou ? erro ?? null : null);

  function mudar(parte: Partial<EscritoDoCodigo>) {
    setEscrito((e) => ({ ...e, ...parte }));
    setRazao(null);
  }

  function mudarCampo(i: number, parte: Partial<CampoDoCodigo>) {
    setCamposMexidos(true);
    mudar({ campos: escrito.campos.map((c, j) => (j === i ? { ...c, ...parte } : c)) });
  }

  /* Num código novo, a família propõe os campos enquanto não se mexeu neles. */
  function escolherFamilia(familia: FamiliaDoCodigo) {
    if (!codigo && !camposMexidos) {
      const campos = camposDaFamilia(familia);
      setChaves(campos.map(() => novaChave()));
      mudar({ familia, campos });
    } else {
      mudar({ familia });
    }
  }

  function acrescentarCampo() {
    setCamposMexidos(true);
    setChaves((cs) => [...cs, novaChave()]);
    mudar({ campos: [...escrito.campos, { rotulo: "", valor: "", secreto: true }] });
  }

  /* Ao retirar um campo, o foco passa ao "Acrescentar campo", que fica sempre (a
     lista desce de seis): nunca cai no botão do campo seguinte, nem no vazio. */
  function retirarCampo(i: number) {
    setCamposMexidos(true);
    setChaves((cs) => cs.filter((_, j) => j !== i));
    mudar({ campos: escrito.campos.filter((_, j) => j !== i) });
    requestAnimationFrame(() => oAcrescentar.current?.focus());
  }

  async function guardar() {
    if (temErros(erros)) {
      setTentou(true);
      requestAnimationFrame(() => painel.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    const esta = abertura.current;
    const r = await gravarCodigo({ id, casaId, escrito, versao: codigo ? codigo.versao : 0 });
    if (esta !== abertura.current) return;
    if (!r.ok) {
      setRazao(r.razao);
      return;
    }
    aoFeito(fraseDoCodigoGuardado(codigo, escrito, quartos));
  }

  async function apagar() {
    if (!codigo) return;
    const esta = abertura.current;
    const r = await apagarCodigo(codigo.id, codigo.versao);
    if (esta !== abertura.current) return;
    setAConfirmar(false);
    if (!r.ok) {
      setRazao(r.razao);
      return;
    }
    aoFeito(fraseDoCodigoApagado(codigo));
  }

  const rodape = aConfirmar && codigo ? (
    <>
      <span className="editar-casa__confirmacao">
        <Nota tom="alerta" comoSpan>O código sai dos Acessos de quem mora na casa, e a app esquece os valores dele.</Nota>
      </span>
      <button ref={oDesistir} type="button" className="o-btn" onClick={() => confirmarApagar(false)}>Cancelar</button>
      <BotaoDeGuardar className="o-btn o-btn--danger" aoCarregar={apagar}>
        <Icone nome="trash" tamanho={20} />
        Apagar código
      </BotaoDeGuardar>
    </>
  ) : (
    <>
      {codigo && (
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
      <BotaoDeGuardar className="o-btn o-btn--primary" aoCarregar={guardar}>{codigo ? "Guardar" : "Criar"}</BotaoDeGuardar>
    </>
  );

  return (
    <Folha aberta={aberta} aoFechar={aoFechar} titulo={codigo ? codigo.nome : "Novo código"} subtitulo={casa} rodape={rodape}>
      <div ref={painel} className="editar-casa__ecra">
        <Pilulas
          rotulo="O que abre"
          opcoes={FAMILIAS_DOS_CODIGOS.map((f) => ({ id: f.id, nome: f.singular, icone: f.icone }))}
          escolhidas={[escrito.familia]}
          aoAlternar={escolherFamilia}
        />

        <CampoDoFormulario id="codigo-nome" rotulo="Nome" erro={visivel(erros.nome)}>
          {(ligacao) => (
            <input
              {...ligacao}
              className="o-input"
              type="text"
              maxLength={MAXIMO_DO_NOME}
              placeholder={familiaDe(escrito.familia).exemplo}
              value={escrito.nome}
              onChange={(e) => mudar({ nome: e.target.value })}
            />
          )}
        </CampoDoFormulario>

        {quartos.length > 0 && (
          <CampoDoFormulario
            id="codigo-quarto"
            rotulo="Para quem é"
            dica="O de um quarto só o vê quem mora nele, como o cacifo dele."
          >
            {(ligacao) => (
              <select
                {...ligacao}
                className="o-select"
                value={escrito.unidadeId}
                onChange={(e) => mudar({ unidadeId: e.target.value })}
              >
                <option value="">A casa toda</option>
                {quartos.map((q) => <option key={q.id} value={q.id}>{q.nome}</option>)}
              </select>
            )}
          </CampoDoFormulario>
        )}

        {escrito.campos.map((c, i) => (
          <fieldset key={chaves[i] ?? `campo-${i}`} className="folha-da-casa__grupo">
            <legend className="o-overline">{escrito.campos.length > 1 ? `Campo ${i + 1}` : "Campo"}</legend>
            <CampoDoFormulario id={`codigo-rotulo-${i}`} rotulo="Nome do campo" erro={visivel(erros.porCampo[i]?.rotulo)}>
              {(ligacao) => (
                <input
                  {...ligacao}
                  className="o-input"
                  type="text"
                  maxLength={MAXIMO_DO_ROTULO}
                  placeholder="Código, Palavra-passe, Utilizador"
                  value={c.rotulo}
                  onChange={(e) => mudarCampo(i, { rotulo: e.target.value })}
                />
              )}
            </CampoDoFormulario>
            <CampoDoFormulario id={`codigo-valor-${i}`} rotulo="Valor" erro={visivel(erros.porCampo[i]?.valor)}>
              {(ligacao) => (
                <input
                  {...ligacao}
                  className="o-input"
                  type="text"
                  maxLength={MAXIMO_DO_VALOR}
                  autoComplete="off"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  data-1p-ignore=""
                  data-lpignore="true"
                  data-bwignore=""
                  value={c.valor}
                  onChange={(e) => mudarCampo(i, { valor: e.target.value })}
                />
              )}
            </CampoDoFormulario>
            <label className="o-choice">
              <input type="checkbox" checked={c.secreto} onChange={(e) => mudarCampo(i, { secreto: e.target.checked })} />
              <span className="o-choice__box" />
              <span className="o-choice__text">
                <span>Tapar este campo</span>
                <span className="o-choice__desc">
                  Quem mora na casa toca nele para o ver durante quinze segundos. Um nome de rede ou uma conta não
                  precisam.
                </span>
              </span>
            </label>
            {escrito.campos.length > 1 && (
              <div className="editar-casa__accoes">
                <button type="button" className="o-btn o-btn--ghost o-btn--sm" onClick={() => retirarCampo(i)}>
                  <Icone nome="trash" tamanho={16} />
                  {escrito.campos.length > 1 ? `Retirar o campo ${i + 1}` : "Retirar este campo"}
                </button>
              </div>
            )}
          </fieldset>
        ))}
        {tentou && erros.campos && <Nota tom="alerta">{erros.campos}</Nota>}

        {escrito.campos.length < MAXIMO_DE_CAMPOS && (
          <div className="editar-casa__accoes">
            <button ref={oAcrescentar} type="button" className="o-btn o-btn--secondary o-btn--sm" onClick={acrescentarCampo}>
              <Icone nome="plus" tamanho={16} />
              Acrescentar campo
            </button>
          </div>
        )}

        <CampoDoFormulario
          id="codigo-nota"
          rotulo="Nota"
          opcional
          erro={visivel(erros.nota)}
          dica="O que ajuda a usar o código: como se marca, onde fica, a quem avisar se deixar de funcionar."
        >
          {(ligacao) => (
            <textarea
              {...ligacao}
              className="o-textarea"
              rows={3}
              maxLength={MAXIMO_DA_NOTA}
              value={escrito.nota}
              onChange={(e) => mudar({ nota: e.target.value })}
            />
          )}
        </CampoDoFormulario>

        <Nota>
          {codigo
            ? "Mudar um valor põe o \"Actualizado a\" de hoje e avisa no sino quem mora na casa, sem o valor. O histórico guarda quem mudou o quê, sem os valores."
            : "Aparece nos Acessos de quem mora na casa (o de um quarto, só a quem mora nele), tapado até se tocar. Quem já saiu não o vê."}
        </Nota>

        <div ref={aRazao}>{razao && <Nota tom="alerta">{razao}</Nota>}</div>
      </div>
    </Folha>
  );
}
