import { Link } from "react-router-dom";
import { CampoDoFormulario } from "./CampoDoFormulario";
import { Nota } from "./Nota";
import { EMPRESA_VAZIA, emFaltaNaEmpresa, fichaDaEmpresa, problemaDoNipc, problemasDaEmpresa } from "../empresas/modelo";
import type { Empresa, EmpresaEscrita } from "../empresas/modelo";
import { criarEmpresa } from "../empresas/loja";
import "../app/empresa.css";
import "../app/folhas-da-casa.css";

/** Quem arrenda, no "Novo contrato" e no "Importar contrato" (caderno
 *  `docs/cadernos/2026-11-11-empresa-arrendataria.md`, decisão 3): **pessoas**,
 *  como sempre — os titulares assinam e moram —, ou **uma empresa**, que assina
 *  e paga, e os titulares passam a ser os residentes que ela indica.
 *
 *  A empresa escolhe-se entre as da organização, ou acrescenta-se ali mesmo com
 *  o que basta para lhe mandar a ligação: a firma, quem trata do arrendamento e
 *  o email. Não abre outro pop-up por cima deste (os pop-ups não se
 *  empilham): a empresa nova cria-se ao confirmar (`garantirEmpresa`), e o
 *  resto dos dados chega pela ligação dela. */

export type QuemArrendaEscolhido =
  | { tipo: "pessoas" }
  | { tipo: "empresa"; empresaId: string | null }
  | { tipo: "nova"; firma: string; contactoNome: string; email: string; nipc: string };

export const PESSOAS: QuemArrendaEscolhido = { tipo: "pessoas" };

/** Os erros da escolha, por campo, ou nada. */
export function problemasDeQuemArrenda(
  q: QuemArrendaEscolhido,
  empresas: readonly Empresa[],
  opcoes: { completa?: boolean } = {},
): { empresa?: string; firma?: string; email?: string; contactoNome?: string; nipc?: string } {
  if (q.tipo === "pessoas") return {};
  if (q.tipo === "empresa") {
    const e = empresas.find((x) => x.id === q.empresaId);
    if (!e) return { empresa: "Escolha a empresa, ou acrescente uma nova." };
    if (opcoes.completa) {
      const falta = emFaltaNaEmpresa(e).filter((f) => f === "o NIPC");
      if (falta.length) return { empresa: "Falta o NIPC da empresa, que a lei pede no contrato. Escreva-o na ficha dela." };
    }
    return {};
  }
  const p = problemasDaEmpresa(escritaDaNova(q), { completa: false, outras: empresas });
  return {
    ...(p.firma ? { firma: p.firma } : {}),
    ...(p.email ? { email: p.email } : {}),
    ...(q.contactoNome.trim() ? {} : { contactoNome: "Diga quem trata do arrendamento na empresa." }),
    ...((opcoes.completa || q.nipc.trim()) && problemaDoNipc(q.nipc) ? { nipc: problemaDoNipc(q.nipc)! } : {}),
  };
}

const escritaDaNova = (q: Extract<QuemArrendaEscolhido, { tipo: "nova" }>): EmpresaEscrita => ({
  ...EMPRESA_VAZIA, firma: q.firma, contactoNome: q.contactoNome, email: q.email, nipc: q.nipc,
});

/** O id da empresa da escolha: a escolhida, ou a nova, que se cria aqui com o
 *  id que a folha fixou ao abrir. `null` para pessoas. */
export async function garantirEmpresa(
  q: QuemArrendaEscolhido,
  idNovo: string,
): Promise<{ ok: true; empresaId: string | null } | { ok: false; razao: string }> {
  if (q.tipo === "pessoas") return { ok: true, empresaId: null };
  if (q.tipo === "empresa") return q.empresaId ? { ok: true, empresaId: q.empresaId } : { ok: false, razao: "Escolha a empresa." };
  const feito = await criarEmpresa(escritaDaNova(q), idNovo);
  return feito.ok ? { ok: true, empresaId: feito.empresa.id } : { ok: false, razao: feito.razao };
}

/** A firma da escolha, para o resumo: "Construções Silva, Lda.". */
export function firmaDe(q: QuemArrendaEscolhido, empresas: readonly Empresa[]): string | null {
  if (q.tipo === "nova") return q.firma.trim() || null;
  if (q.tipo === "empresa") return empresas.find((e) => e.id === q.empresaId)?.firma ?? null;
  return null;
}

export function QuemArrenda({ id, escolha, empresas, mostrarErros, completa = false, aoMudar }: {
  id: string;
  escolha: QuemArrendaEscolhido;
  empresas: readonly Empresa[];
  mostrarErros: boolean;
  /** Na importação, a empresa tem de ter o NIPC: o contrato já está assinado. */
  completa?: boolean;
  aoMudar: (q: QuemArrendaEscolhido) => void;
}) {
  const erros = mostrarErros ? problemasDeQuemArrenda(escolha, empresas, { completa }) : {};
  const comEmpresa = escolha.tipo !== "pessoas";
  const escolhida = escolha.tipo === "empresa" ? empresas.find((e) => e.id === escolha.empresaId) : undefined;
  const nova = escolha.tipo === "nova" ? escolha : null;

  return (
    <div className="quem-arrenda">
      <fieldset className="folha-da-casa__opcoes">
        <legend className="o-field__label">Quem arrenda</legend>
        <label className="o-choice o-choice--radio folha-da-casa__opcao">
          <input type="radio" name={`${id}-quem`} checked={!comEmpresa} onChange={() => aoMudar(PESSOAS)} />
          <span className="o-choice__box" />
          <span className="o-choice__text">
            <span>Quem vai morar</span>
            <span className="o-choice__desc">Uma ou duas pessoas, que assinam e pagam.</span>
          </span>
        </label>
        <label className="o-choice o-choice--radio folha-da-casa__opcao">
          <input
            type="radio"
            name={`${id}-quem`}
            checked={comEmpresa}
            onChange={() => aoMudar({ tipo: "empresa", empresaId: empresas.length === 1 ? empresas[0].id : null })}
          />
          <span className="o-choice__box" />
          <span className="o-choice__text">
            <span>Uma empresa</span>
            <span className="o-choice__desc">
              A empresa assina, paga e recebe os recibos; quem lá vai morar é o residente que ela indica.
            </span>
          </span>
        </label>
      </fieldset>

      {comEmpresa && (
        <div className="quem-arrenda__empresa">
          <CampoDoFormulario id={`${id}-empresa`} rotulo="A empresa" erro={erros.empresa ?? null}>
            {(ligacao) => (
              <span className="o-select-wrap">
                <select
                  {...ligacao}
                  className="o-select"
                  value={escolha.tipo === "nova" ? "nova" : escolha.empresaId ?? ""}
                  onChange={(e) => aoMudar(e.target.value === "nova"
                    ? { tipo: "nova", firma: "", contactoNome: "", email: "", nipc: "" }
                    : { tipo: "empresa", empresaId: e.target.value || null })}
                >
                  <option value="">Escolha</option>
                  {empresas.map((e) => <option key={e.id} value={e.id}>{e.firma}</option>)}
                  <option value="nova">Uma empresa nova</option>
                </select>
              </span>
            )}
          </CampoDoFormulario>

          {escolhida && (
            <p className="o-body-sm o-text-secondary">
              {emFaltaNaEmpresa(escolhida).length === 0
                ? "Tem os dados que o contrato escreve."
                : `Falta ${emFaltaNaEmpresa(escolhida).join(", ")}: a empresa escreve-o pela ligação dela.`}{" "}
              <Link to={fichaDaEmpresa(escolhida.id)} target="_blank" rel="noopener noreferrer">Ver a empresa</Link>
            </p>
          )}

          {nova && (
            <>
              <CampoDoFormulario id={`${id}-firma`} rotulo="Firma" dica="Como está na certidão permanente." erro={erros.firma ?? null}>
                {(ligacao) => (
                  <input
                    {...ligacao} className="o-input" autoComplete="off" value={nova.firma}
                    onChange={(e) => aoMudar({ ...nova, firma: e.target.value })}
                  />
                )}
              </CampoDoFormulario>
              <CampoDoFormulario
                id={`${id}-nipc`} rotulo="NIPC" dica="O número de pessoa coletiva, nove algarismos."
                erro={erros.nipc ?? null} opcional={!completa}
              >
                {(ligacao) => (
                  <input
                    {...ligacao} className="o-input" inputMode="numeric" autoComplete="off" value={nova.nipc}
                    onChange={(e) => aoMudar({ ...nova, nipc: e.target.value })}
                  />
                )}
              </CampoDoFormulario>
              <CampoDoFormulario id={`${id}-contacto`} rotulo="Quem trata do arrendamento" erro={erros.contactoNome ?? null}>
                {(ligacao) => (
                  <input
                    {...ligacao} className="o-input" autoComplete="off" value={nova.contactoNome}
                    onChange={(e) => aoMudar({ ...nova, contactoNome: e.target.value })}
                  />
                )}
              </CampoDoFormulario>
              <CampoDoFormulario
                id={`${id}-email`} rotulo="Email" dica="Para onde vai a ligação dos dados da empresa."
                erro={erros.email ?? null}
              >
                {(ligacao) => (
                  <input
                    {...ligacao} className="o-input" type="email" inputMode="email" autoComplete="off" spellCheck={false}
                    value={nova.email} onChange={(e) => aoMudar({ ...nova, email: e.target.value })}
                  />
                )}
              </CampoDoFormulario>
              <Nota>
                A empresa fica guardada ao confirmar, e recebe uma ligação para escrever o NIPC, a sede e quem assina por
                ela. Serve depois para outros contratos.
              </Nota>
            </>
          )}
        </div>
      )}
    </div>
  );
}
