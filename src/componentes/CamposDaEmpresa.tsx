import { Icone } from "../lib/Icone";
import { CampoDoFormulario } from "./CampoDoFormulario";
import { MAXIMO_DE_REPRESENTANTES, QUALIDADES, REPRESENTANTE_VAZIO } from "../empresas/modelo";
import type { CampoDaEmpresa, EmpresaEscrita, ProblemasDaEmpresa, RepresentanteEscrito } from "../empresas/modelo";
import { TIPOS_DE_DOCUMENTO } from "../contratacao/formularioDoConvite";

/** Os campos de uma empresa que arrenda (`empresas/modelo.ts`): os mesmos no
 *  formulário da ligação, que a empresa preenche, e na folha da gestão. Três
 *  grupos, pela ordem em que o contrato a identifica: a empresa, quem assina
 *  por ela, e o contacto para a renda.
 *
 *  `completa` marca como obrigatório o que o contrato escreve (na ligação); na
 *  folha da gestão só a firma e o email o são, e o resto diz "opcional". */
export function CamposDaEmpresa({ id, escrita, problemas, vistos, completa, mudar, ver }: {
  id: string;
  escrita: EmpresaEscrita;
  problemas: ProblemasDaEmpresa;
  /** Os campos de onde se saiu, ou todos depois de tentar guardar. */
  vistos: ReadonlySet<string>;
  completa: boolean;
  mudar: (parte: Partial<EmpresaEscrita>) => void;
  ver: (campo: string) => void;
}) {
  const erroDe = (campo: Exclude<CampoDaEmpresa, "representantes">) => (vistos.has(campo) ? problemas[campo] ?? null : null);
  const opcional = !completa;

  const campo = (c: Exclude<CampoDaEmpresa, "representantes">, rotulo: string, dica: string, atributos: {
    tipo?: string; modo?: "email" | "tel" | "numeric"; completar?: string; sempreOpcional?: boolean; obrigatorio?: boolean;
  } = {}) => (
    <CampoDoFormulario
      key={c}
      id={`${id}-${c}`}
      rotulo={rotulo}
      dica={dica}
      erro={erroDe(c)}
      opcional={atributos.sempreOpcional || (opcional && !atributos.obrigatorio)}
    >
      {(ligacao) => (
        <input
          {...ligacao}
          className="o-input"
          type={atributos.tipo ?? "text"}
          inputMode={atributos.modo}
          autoComplete={atributos.completar ?? "off"}
          value={escrita[c]}
          onChange={(e) => mudar({ [c]: e.target.value })}
          onBlur={() => ver(c)}
        />
      )}
    </CampoDoFormulario>
  );

  const mudarRepresentante = (i: number, parte: Partial<RepresentanteEscrito>) =>
    mudar({ representantes: escrita.representantes.map((r, j) => (j === i ? { ...r, ...parte } : r)) });

  return (
    <div className="campos-da-empresa">
      <fieldset className="campos-da-empresa__grupo">
        <legend className="o-overline">A empresa</legend>
        {campo("firma", "Firma", "Como está na certidão permanente: «Construções Silva, Lda.».", { completar: "organization", obrigatorio: true })}
        {campo("nipc", "NIPC", "O número de pessoa coletiva, nove algarismos.", { modo: "numeric" })}
        {campo("sede", "Sede", "A rua e o número.", { completar: "street-address" })}
        <div className="campos-da-empresa__par">
          {campo("codigoPostal", "Código postal", "Como 2830-000.", { modo: "numeric", completar: "postal-code" })}
          {campo("localidade", "Localidade", "A localidade do código postal.", { completar: "address-level2" })}
        </div>
        {campo(
          "certidaoPermanente", "Código da certidão permanente",
          "Para a gestão confirmar quem pode assinar pela empresa: 1234-5678-9012.",
          { sempreOpcional: true },
        )}
      </fieldset>

      <fieldset className="campos-da-empresa__grupo">
        <legend className="o-overline">Quem assina pela empresa</legend>
        {problemas.representantes && vistos.has("representantes") && (
          <p className="o-field__error campos-da-empresa__erro" role="alert">
            <Icone nome="alertCircle" tamanho={16} />
            <span>{problemas.representantes}</span>
          </p>
        )}
        {escrita.representantes.map((r, i) => {
          const erros = problemas.porRepresentante?.[i];
          const visto = vistos.has(`representante-${i}`) || vistos.has("representantes");
          return (
            <div key={i} className="campos-da-empresa__representante">
              <div className="campos-da-empresa__cabeca">
                <span className="o-overline">{escrita.representantes.length > 1 ? `Representante ${i + 1}` : "Representante"}</span>
                <button
                  type="button"
                  className="o-btn o-btn--ghost o-btn--sm"
                  onClick={() => mudar({ representantes: escrita.representantes.filter((_, j) => j !== i) })}
                >
                  Tirar
                </button>
              </div>
              <CampoDoFormulario
                id={`${id}-rep-${i}-nome`} rotulo="Nome completo" dica="Como está no documento de identificação."
                erro={visto ? erros?.nome ?? null : null}
              >
                {(ligacao) => (
                  <input
                    {...ligacao} className="o-input" autoComplete="off" value={r.nome}
                    onChange={(e) => mudarRepresentante(i, { nome: e.target.value })}
                    onBlur={() => ver(`representante-${i}`)}
                  />
                )}
              </CampoDoFormulario>
              <CampoDoFormulario
                id={`${id}-rep-${i}-qualidade`} rotulo="Qualidade" dica="Em que qualidade assina: gerente, administrador, procurador."
                erro={visto ? erros?.qualidade ?? null : null}
              >
                {(ligacao) => (
                  <>
                    <input
                      {...ligacao} className="o-input" autoComplete="off" list={`${id}-qualidades`} value={r.qualidade}
                      onChange={(e) => mudarRepresentante(i, { qualidade: e.target.value })}
                      onBlur={() => ver(`representante-${i}`)}
                    />
                    <datalist id={`${id}-qualidades`}>
                      {QUALIDADES.map((q) => <option key={q} value={q} />)}
                    </datalist>
                  </>
                )}
              </CampoDoFormulario>
              <div className="campos-da-empresa__par">
                <CampoDoFormulario id={`${id}-rep-${i}-tipo`} rotulo="Documento" opcional>
                  {(ligacao) => (
                    <span className="o-select-wrap">
                      <select
                        {...ligacao} className="o-select" value={r.documentoTipo}
                        onChange={(e) => mudarRepresentante(i, { documentoTipo: e.target.value })}
                      >
                        <option value="">Escolha</option>
                        {TIPOS_DE_DOCUMENTO.map((t) => <option key={t} value={t}>{t}</option>)}
                      </select>
                    </span>
                  )}
                </CampoDoFormulario>
                <CampoDoFormulario id={`${id}-rep-${i}-numero`} rotulo="Número do documento" opcional>
                  {(ligacao) => (
                    <input
                      {...ligacao} className="o-input" autoComplete="off" value={r.documentoNumero}
                      onChange={(e) => mudarRepresentante(i, { documentoNumero: e.target.value })}
                    />
                  )}
                </CampoDoFormulario>
              </div>
            </div>
          );
        })}
        {escrita.representantes.length < MAXIMO_DE_REPRESENTANTES && (
          <div>
            <button
              type="button"
              className="o-btn o-btn--secondary o-btn--sm"
              onClick={() => mudar({ representantes: [...escrita.representantes, REPRESENTANTE_VAZIO] })}
            >
              <Icone nome="userPlus" tamanho={16} />
              {escrita.representantes.length === 0 ? "Acrescentar quem assina" : "Acrescentar outra pessoa"}
            </button>
          </div>
        )}
      </fieldset>

      <fieldset className="campos-da-empresa__grupo">
        <legend className="o-overline">O contacto para a renda</legend>
        {campo("contactoNome", "Quem trata do arrendamento", "Na empresa, quem a gestão contacta sobre pagamentos.", { completar: "name" })}
        {campo("email", "Email", "Para onde vão a ligação dos dados, os recibos e os assuntos da renda.", {
          tipo: "email", modo: "email", completar: "email", obrigatorio: true,
        })}
        {campo("telefone", "Telefone", "Com o indicativo do país, se não for português.", { tipo: "tel", modo: "tel", completar: "tel" })}
      </fieldset>
    </div>
  );
}
