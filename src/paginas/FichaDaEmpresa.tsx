import { useState } from "react";
import type { ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { Pagina } from "./Pagina";
import { VoltarALista } from "../componentes/VoltarALista";
import { Nota } from "../componentes/Nota";
import { BotaoDeGuardar } from "../componentes/BotaoDeGuardar";
import { FolhaDaEmpresa } from "../componentes/FolhaDaEmpresa";
import { LigacaoDaEmpresa } from "../componentes/LigacaoDaEmpresa";
import { Linhas, OuPorPreencher, Seccao, somaNoBanco } from "../componentes/Fichas";
import { Icone } from "../lib/Icone";
import { euros } from "../lib/formato";
import { useGestao } from "../gestao/dados";
import type { LinhaDeContrato } from "../gestao/dados";
import {
  estadoDoContrato, fichaDoContrato, fichaDoRascunho, legendaDaFase, ondeFica, periodoEfectivo, textoDaCaucao,
  textoDoPeriodo,
} from "../gestao/contratos";
import { TAXA_DE_RETENCAO_ESCRITA, caucaoPorAcertar } from "../dados/seed";
import { deOndeVemADivida, dividaDaSaidaPorPagar } from "../contratos/caucao";
import { nomeDaGestora } from "../organizacao/gestora";
import { mudarRetencao, useEmpresas } from "../empresas/loja";
import { emFaltaNaEmpresa, nipcEscrito, representantesEmFrase, sedeCompleta } from "../empresas/modelo";
import { useTopoDaFicha } from "../lib/scroll";
import "../app/empresa.css";

/** A ficha de uma empresa que arrenda, em `/empresas/:id` (caderno
 *  `docs/cadernos/2026-11-11-empresa-arrendataria.md`).
 *
 *  É a empresa como coisa: os dados que o contrato escreve, com "Por preencher"
 *  no que falta, a ligação por onde ela os escreve, e os contratos dela — os em
 *  preparação à cabeça, e os assinados, cada um com o residente e a levar à sua
 *  ficha. Sem lugar no menu: chega-se pela ficha do contrato e do rascunho, e o
 *  Voltar leva aos Contratos. */
export function FichaDaEmpresa() {
  const { id } = useParams();
  const gestao = useGestao();
  const empresas = useEmpresas();
  const [aEditar, setAEditar] = useState(false);
  const [frase, setFrase] = useState<string | null>(null);
  const [razao, setRazao] = useState<string | null>(null);
  useTopoDaFicha(id);

  if (!gestao) return null;
  const voltar = <VoltarALista destino="/contratos" rotulo="Contratos" />;
  const empresa = empresas.find((e) => e.id === id);
  if (!empresa) {
    return (
      <div className="ficha-do-inquilino__topo">
        {voltar}
        <Pagina titulo="Empresa não encontrada" subtitulo="Esta empresa não existe, ou não é desta organização." />
      </div>
    );
  }

  const contratos = gestao.contratos
    .filter((c) => c.contrato.empresa === empresa.id)
    .sort((a, b) => b.contrato.inicio.localeCompare(a.contrato.inicio));
  const rascunhos = gestao.rascunhos.filter((r) => r.rascunho.empresaId === empresa.id && !r.rascunho.assinadoEm);
  const falta = emFaltaNaEmpresa(empresa);

  /* O que cada contrato deve: as mensalidades em atraso pelo que entra no banco,
     e o que ficou fora das rendas (a saída, os consumos). A legenda diz de onde
     vem, como a ficha do contrato. */
  const comDivida = contratos
    .map((c) => {
      const meses = Math.round(somaNoBanco(c.emDivida) * 100);
      const fora = Math.round(dividaDaSaidaPorPagar(c.contrato) * 100);
      const partes = [
        meses > 0 ? `${c.emDivida.length === 1 ? "um mês" : `${c.emDivida.length} meses`} em atraso, ${euros(meses / 100)}` : null,
        fora > 0 ? `${euros(fora / 100)} ${deOndeVemADivida(c.contrato)}` : null,
      ].filter(Boolean);
      const legenda = partes.join(" e ");
      return { linha: c, deve: (meses + fora) / 100, legenda: legenda.charAt(0).toUpperCase() + legenda.slice(1) };
    })
    .filter((d) => d.deve > 0);
  const totalEmDivida = comDivida.reduce((s, d) => s + Math.round(d.deve * 100), 0) / 100;
  /* As cauções por devolver ou por confirmar: são da empresa, que as pagou. */
  const caucoes = contratos.filter((c) => caucaoPorAcertar(c.caucao));
  const porDevolver = caucoes.filter((c) => c.caucao === "porDevolver");
  const porConfirmar = caucoes.filter((c) => c.caucao === "porConfirmar");
  const dizer = (f: string) => { setFrase(f); setRazao(null); };

  async function trocarRetencao() {
    const feito = await mudarRetencao(empresa!.id, !empresa!.retemNaFonte);
    if (!feito.ok) { setRazao(feito.razao); return; }
    dizer(feito.frase);
  }

  return (
    <>
      <div className="ficha-do-inquilino__topo">
        {voltar}
        <Pagina
          titulo={empresa.firma}
          subtitulo={contratos.length + rascunhos.length === 0
            ? "Ainda sem contratos"
            : `${contratos.length} ${contratos.length === 1 ? "contrato" : "contratos"}${rascunhos.length ? `, ${rascunhos.length} em preparação` : ""}`}
        />
      </div>

      <div role="status" className="percurso__feito">
        {frase && (
          <p className="percurso__frase">
            <Icone nome="info" tamanho={16} />
            <span>{frase}</span>
          </p>
        )}
      </div>

      <div className="ficha-do-inquilino">
        <div className="ficha-do-inquilino__coluna">
          <Cartao>
            <Seccao nivel={2} titulo="A empresa">
              <Linhas
                linhas={[
                  { rotulo: "Firma", valor: empresa.firma },
                  { rotulo: "NIPC", valor: <OuPorPreencher valor={empresa.nipc ? nipcEscrito(empresa.nipc) : null} /> },
                  { rotulo: "Sede", valor: <OuPorPreencher valor={sedeCompleta(empresa)} /> },
                  { rotulo: "Certidão permanente", valor: empresa.certidaoPermanente ?? <span className="o-text-tertiary">Sem código</span> },
                  { rotulo: "Assina", valor: <OuPorPreencher valor={representantesEmFrase(empresa)} /> },
                ]}
              />
              {falta.length > 0 && (
                <Nota tom="aviso">
                  Falta {falta.join(", ")}. Sem isso, o contrato não identifica a empresa: a ligação pede-o a ela.
                </Nota>
              )}
              <div className="ficha-da-empresa__accoes">
                <button
                  type="button"
                  className="o-btn o-btn--secondary o-btn--sm"
                  aria-haspopup="dialog"
                  onClick={() => { setFrase(null); setAEditar(true); }}
                >
                  <Icone nome="edit" tamanho={16} />
                  Editar
                </button>
              </div>
            </Seccao>
          </Cartao>

          <Cartao>
            <Seccao nivel={2} titulo="O contacto para a renda">
              <Linhas
                linhas={[
                  { rotulo: "Quem trata", valor: <OuPorPreencher valor={empresa.contactoNome ?? null} /> },
                  {
                    rotulo: "Email",
                    valor: empresa.email ? <a href={`mailto:${empresa.email}`}>{empresa.email}</a> : <OuPorPreencher valor={null} />,
                  },
                  {
                    rotulo: "Telefone",
                    valor: empresa.telefone ? <a href={`tel:${empresa.telefone.replace(/\s/g, "")}`}>{empresa.telefone}</a> : <OuPorPreencher valor={null} />,
                  },
                ]}
              />
            </Seccao>
          </Cartao>

          <Cartao>
            <Seccao nivel={2} titulo="Os dados pela ligação">
              <LigacaoDaEmpresa empresa={empresa} assinatura={nomeDaGestora(gestao.entidadeGestora)} aoDizer={dizer} />
            </Seccao>
          </Cartao>
        </div>

        <div className="ficha-do-inquilino__coluna">
          {rascunhos.length > 0 && (
            <Cartao>
              <Seccao nivel={2} titulo="Em preparação">
                <ul className="consumos__conta ficha-do-inquilino__contratos">
                  {rascunhos.map((r) => (
                    <li key={r.rascunho.id}>
                      <Link className="residente__alvo residente__item ficha-do-inquilino__contrato" to={fichaDoRascunho(r.rascunho.id)}>
                        <span className="residente__texto">
                          <span className="ficha-do-inquilino__periodo">{`${r.unidade.nome} · ${r.casa.nome}`}</span>
                          <span className="o-caption">
                            {r.titulares.length ? r.titulares.map((t) => t.nome).join(" e ") : "Sem residente"}
                          </span>
                        </span>
                        <span className="o-badge">{legendaDaFase(r)}</span>
                        <Icone nome="chevronRight" tamanho={16} className="residente__seta" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </Seccao>
            </Cartao>
          )}

          {/* O dinheiro da empresa (caderno da empresa arrendatária, decisão 7):
              a dívida e a caução dos contratos dela são dela, e não dos
              residentes. As mensalidades contam pelo que entra no banco
              (`somaNoBanco`): o retido na fonte nunca é dívida. */}
          {contratos.length > 0 && (
            <Cartao>
              <Seccao nivel={2} titulo="O que deve">
                {comDivida.length === 0 ? (
                  <p className="o-body-sm o-text-secondary">Nada em dívida nos contratos desta empresa.</p>
                ) : (
                  <>
                    <Nota tom="aviso">
                      A {empresa.firma} deve {euros(totalEmDivida)}
                      {comDivida.length > 1 ? `, em ${comDivida.length} contratos` : ""}.
                    </Nota>
                    <ul className="consumos__conta ficha-do-inquilino__contratos">
                      {comDivida.map(({ linha: c, deve, legenda }) => (
                        <li key={c.contrato.id}>
                          <Link className="residente__alvo residente__item ficha-do-inquilino__contrato" to={fichaDoContrato(c.contrato.id)}>
                            <span className="residente__texto">
                              <span className="ficha-do-inquilino__periodo">{ondeFica(c)}</span>
                              <span className="o-caption">{legenda}</span>
                            </span>
                            <span className="ficha-do-inquilino__periodo">{euros(deve)}</span>
                            <Icone nome="chevronRight" tamanho={16} className="residente__seta" />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </Seccao>
            </Cartao>
          )}

          {caucoes.length > 0 && (
            <Cartao>
              <Seccao nivel={2} titulo="Cauções por acertar">
                {/* Pelo estado de cada uma: a por devolver entrou e pagou-a a
                    empresa; a por confirmar nunca se registou como recebida, e
                    não se diz que alguém a pagou. */}
                {porDevolver.length > 0 && (
                  <>
                    <p className="o-body-sm o-text-secondary">
                      {porDevolver.length === 1
                        ? "Por devolver: pagou-a a empresa, e é a ela que se devolve. Liquida-se na ficha do contrato."
                        : "Por devolver: pagou-as a empresa, e é a ela que se devolvem. Liquidam-se na ficha de cada contrato."}
                    </p>
                    <ListaDeCaucoes linhas={porDevolver} />
                  </>
                )}
                {porConfirmar.length > 0 && (
                  <>
                    <p className="o-body-sm o-text-secondary">
                      {porConfirmar.length === 1
                        ? "Por confirmar: paga-a a empresa, e nunca se registou que entrou. Regista-se na ficha do contrato, se entrou, antes de se liquidar."
                        : "Por confirmar: paga-as a empresa, e nunca se registou que entraram. Registam-se na ficha de cada contrato, se entraram, antes de se liquidarem."}
                    </p>
                    <ListaDeCaucoes linhas={porConfirmar} />
                  </>
                )}
              </Seccao>
            </Cartao>
          )}

          <Cartao>
            <Seccao nivel={2} titulo="Contratos">
              {contratos.length === 0 ? (
                <p className="o-body-sm o-text-secondary">Ainda nenhum contrato assinado com esta empresa.</p>
              ) : (
                <ul className="consumos__conta ficha-do-inquilino__contratos">
                  {contratos.map((c) => {
                    const estado = estadoDoContrato(c);
                    return (
                      <li key={c.contrato.id}>
                        <Link className="residente__alvo residente__item ficha-do-inquilino__contrato" to={fichaDoContrato(c.contrato.id)}>
                          <span className="residente__texto">
                            <span className="ficha-do-inquilino__periodo">{textoDoPeriodo(periodoEfectivo(c.contrato))}</span>
                            <span className="o-caption">
                              {ondeFica(c)} · {c.titulares.map((t) => t.nome).join(" e ") || "Sem residente"}
                            </span>
                          </span>
                          <span className={estado.classe}>{estado.nome}</span>
                          <Icone nome="chevronRight" tamanho={16} className="residente__seta" />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Seccao>
          </Cartao>

          <Cartao>
            <Seccao nivel={2} titulo="Retenção na fonte">
              <p className="o-body-sm">
                {empresa.retemNaFonte
                  ? `A empresa retém ${TAXA_DE_RETENCAO_ESCRITA} de IRS sobre a renda habitacional e entrega-o às Finanças em nome do senhorio (art. 101.º do CIRS). O senhorio recebe o resto, e a retenção desconta-se no IRS dele.`
                  : "A empresa não retém IRS na fonte: o senhorio recebe a renda inteira. Acontece quando o senhorio tem a dispensa do art. 101.º-B do CIRS, que diz no recibo."}
              </p>
              <Nota>
                Vale para os contratos novos com esta empresa; uma renovação fica com a do contrato que renova. Cada
                contrato tem a sua, que se muda na ficha dele: a dispensa é do senhorio, e não da empresa.
              </Nota>
              <div className="ficha-da-empresa__accoes">
                <BotaoDeGuardar className="o-btn o-btn--ghost o-btn--sm" aoCarregar={trocarRetencao}>
                  {empresa.retemNaFonte ? "Marcar que não retém" : "Marcar que retém"}
                </BotaoDeGuardar>
              </div>
              {razao && <Nota tom="alerta">{razao}</Nota>}
            </Seccao>
          </Cartao>
        </div>
      </div>

      <FolhaDaEmpresa
        aberta={aEditar}
        empresa={empresa}
        aoFechar={() => setAEditar(false)}
        aoGuardar={(_e, f) => { setAEditar(false); dizer(f); }}
      />
    </>
  );
}

function Cartao({ children }: { children: ReactNode }) {
  return (
    <div className="o-card">
      <div className="o-card__body">{children}</div>
    </div>
  );
}

/** As cauções de um estado, cada uma a levar à ficha do contrato. */
function ListaDeCaucoes({ linhas }: { linhas: readonly LinhaDeContrato[] }) {
  return (
    <ul className="consumos__conta ficha-do-inquilino__contratos">
      {linhas.map((c) => (
        <li key={c.contrato.id}>
          <Link className="residente__alvo residente__item ficha-do-inquilino__contrato" to={fichaDoContrato(c.contrato.id)}>
            <span className="residente__texto">
              <span className="ficha-do-inquilino__periodo">{ondeFica(c)}</span>
              <span className="o-caption">{textoDaCaucao(c)}</span>
            </span>
            <span className="ficha-do-inquilino__periodo">{euros(c.contrato.caucao)}</span>
            <Icone nome="chevronRight" tamanho={16} className="residente__seta" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

