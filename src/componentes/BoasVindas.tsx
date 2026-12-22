import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Icone } from "../lib/Icone";
import type { useResidente } from "../residente/dados";

type Residente = NonNullable<ReturnType<typeof useResidente>>;

/** Onde se lembra, neste aparelho, que a pessoa já viu as boas-vindas de cada
 *  casa: uma preferência de quem vê, como as outras que ficam no browser. Por
 *  casa, para quem muda de casa ser recebido outra vez. */
const CHAVE = "hooses-boas-vindas-vistas";

function vistas(): string[] {
  try {
    const valor = JSON.parse(localStorage.getItem(CHAVE) ?? "[]");
    return Array.isArray(valor) ? valor.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function marcarVista(casaId: string) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify([...new Set([...vistas(), casaId])]));
  } catch {
    /* Sem armazenamento (navegação privada), o cartão sai nesta visita e volta
       na próxima: é o menos mau. */
  }
}

/** Depois de "Já vi" o cartão sai, e o foco não pode ficar num botão que já
 *  não existe: passa para o título da secção seguinte do Início, sem mexer na
 *  página, ou, sem nenhuma, para o título da página. */
function focarDepois(seccao: HTMLElement | null) {
  const seguinte = seccao?.nextElementSibling?.querySelector<HTMLElement>("h2, h3")
    ?? document.querySelector<HTMLElement>("main h1, h1");
  if (!seguinte) return;
  if (!seguinte.hasAttribute("tabindex")) seguinte.setAttribute("tabindex", "-1");
  seguinte.focus({ preventScroll: true });
}

/** As boas-vindas à casa, no Início do residente (caderno
 *  `docs/cadernos/2026-10-28-primeiro-uso-e-imagens.md`): por onde começar na
 *  app, numa lista com o molde dos primeiros passos do Painel, e só com o que a
 *  casa dele tem — os acessos só com códigos, as reservas só com espaços que se
 *  reservam e só a quem lá mora hoje. Vem depois do cartão do dia e dos avisos,
 *  que são o que a pessoa vem ler, e sai com "Já vi". Só a quem mora lá ou vai
 *  morar, e não a quem já entregou as chaves. O Início monta-o com a casa por
 *  chave, para quem muda de casa o ver outra vez. */
export function BoasVindas({ r }: { r: Residente }) {
  const [vista, setVista] = useState(() => vistas().includes(r.casa.id));
  const seccao = useRef<HTMLElement>(null);
  if (vista || r.situacao === "terminado" || r.entregouAsChaves) return null;

  const linhas: { chave: string; icone: string; titulo: string; apoio: string; para: string }[] = [
    /* Num contrato com uma empresa arrendatária, quem paga é ela, e quem mora
       só vê as rendas. */
    r.contrato.empresa
      ? {
        chave: "rendas", icone: "euro", titulo: "As rendas do contrato",
        apoio: "O valor de cada mês, pago pela empresa",
        para: "/residente/rendas",
      }
      : {
        chave: "rendas", icone: "euro", titulo: "Como pagar a renda",
        apoio: "O valor de cada mês e o que já pagou",
        para: "/residente/rendas",
      },
    ...(r.acessos.length > 0 ? [{
      chave: "acessos", icone: "key", titulo: "Os acessos da casa",
      apoio: "Os códigos da porta e da rede, guardados para quando precisar",
      para: "/residente/acessos",
    }] : []),
    ...(r.zonas.length > 0 && r.podeReservar ? [{
      chave: "reservas", icone: "calendarCheck", titulo: "Reservar um espaço comum",
      apoio: "Os espaços comuns da casa, à hora que lhe der jeito",
      para: "/residente/reservas",
    }] : []),
    {
      chave: "regulamento", icone: "fileText", titulo: "O regulamento da casa",
      apoio: "As regras da casa, o contrato e os outros documentos",
      para: "/residente/documentos",
    },
    r.eCasaInteira || r.situacao !== "emVigor"
      ? {
        chave: "gestao", icone: "chat", titulo: "Falar com a gestão",
        apoio: "Uma dúvida, um pedido: escreve-se aqui e a gestão responde",
        para: "/residente/grupo?com=gestao",
      }
      : {
        chave: "grupo", icone: "chat", titulo: "Dizer olá à casa",
        apoio: "A conversa de quem mora consigo, e à parte a da gestão",
        para: "/residente/grupo",
      },
  ];

  return (
    <section ref={seccao} className="o-card boas-vindas o-enter o-enter--fade" aria-labelledby="boas-vindas-titulo">
      <div className="o-card__body painel__cartao">
        <div className="boas-vindas__cabecalho">
          <div className="grafico__titulos">
            <h2 id="boas-vindas-titulo" className="grafico__titulo">Boas-vindas a {r.casa.nome}</h2>
            <p className="o-caption grafico__subtitulo">Por onde começar na app da casa</p>
          </div>
          <button
            type="button"
            className="o-btn o-btn--ghost o-btn--sm"
            aria-label="Já vi as boas-vindas"
            onClick={() => { marcarVista(r.casa.id); focarDepois(seccao.current); setVista(true); }}
          >
            Já vi
          </button>
        </div>
        <ul className="consumos__conta painel__lista o-stagger o-stagger--fade">
          {linhas.map((l) => (
            <li key={l.chave}>
              <Link className="residente__alvo residente__item painel__linha" to={l.para}>
                <span className="residente__icone painel__icone" aria-hidden="true">
                  <Icone nome={l.icone} tamanho={20} />
                </span>
                <span className="residente__texto">
                  <span className="painel__titulo">{l.titulo}</span>
                  <span className="o-caption">{l.apoio}</span>
                </span>
                <Icone nome="chevronRight" tamanho={16} className="residente__seta" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
