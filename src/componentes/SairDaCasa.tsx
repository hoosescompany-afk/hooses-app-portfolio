import { Link } from "react-router-dom";
import { Nota } from "./Nota";
import { Icone } from "../lib/Icone";
import { mailto } from "../lib/partilhar";
import type { Casa, Contrato, Unidade } from "../dados/seed";
import { fimEfectivo } from "../dados/seed";
import { dia } from "../gestao/quartos";
import { FORMAS_DA_CESSACAO } from "../gestao/contratos";
import { regrasParaSair } from "../contratos/cessacao";
import type { TextosDoContrato } from "../contratos/cessacao";

/** "Sair da casa", no Início do residente (caderno do terminar e renovar,
 *  secção 6): as regras do contrato dele para sair, contadas para hoje
 *  (`regrasParaSair`), e "Escrever à gestão", que abre o programa de correio.
 *  **Não regista nada**: a cessação regista-a a gestão, quando recebe o aviso,
 *  e é ela que confirma a recepção (14.2 do regulamento de quarto). Com a
 *  cessação já registada, diz como e quando o contrato acaba, e mais nada.
 *
 *  **Com a renovação já assinada, conta-se pela renovação**: a pessoa continua
 *  nela a seguir ao fim do prazo, e sair no fim do prazo sem avisar era sair
 *  sem o pré-aviso do contrato que já assinou. A secção diz que o contrato
 *  continua, de quando a quando, e as regras são as da renovação — que é o
 *  contrato que a gestão termina, e o único cuja cessação ela pode registar.
 *  `textos` são os do contrato por que se conta: a renovação, quando a há.
 *
 *  No quarto o aviso vale por email, e o texto do email vem escrito com o dia;
 *  na casa inteira a denúncia é por carta registada ou em mão (16.2), e o email
 *  é só para falar com a gestão. Com uma empresa arrendatária, quem lê é um
 *  residente que ela indicou, que não termina o contrato: a secção diz que a
 *  saída se combina com a empresa e com a gestão, sem dia, pré-aviso nem
 *  caução (`regrasParaSair`), e fica o "Escrever à gestão". Sem o email da gestora, não se promete o
 *  programa de correio: diz-se como lho pedir. Uma secção da página, e não um
 *  item: não se eleva. */
export function SairDaCasa({
  contrato, renovacao, unidade, casa, textos, hoje, emailDaGestao, telefoneDaGestao, nome,
}: {
  contrato: Contrato;
  /** A renovação já assinada deste contrato, que chega a vigorar, ou `null`. */
  renovacao: Contrato | null;
  unidade: Pick<Unidade, "nome" | "tipo">;
  casa: Pick<Casa, "nome">;
  /** De que textos se lêem as regras: os da renovação, quando a há. */
  textos: TextosDoContrato;
  /** "AAAA-MM-DD". */
  hoje: string;
  /** O email da gestora, ou vazio quando a gestão ainda não o escreveu. */
  emailDaGestao: string;
  /** O telefone da gestora, ou vazio. */
  telefoneDaGestao: string;
  /** O nome de quem lê, para assinar o email. */
  nome: string;
}) {
  const onde = unidade.tipo === "casa" ? casa.nome : `${unidade.nome} · ${casa.nome}`;
  /* O contrato que obriga a pessoa: a renovação, quando já se assinou. */
  const vinculo = renovacao ?? contrato;
  const { cessacao } = vinculo;

  if (cessacao) {
    const fim = fimEfectivo(vinculo);
    return (
      <section className="o-card" aria-labelledby="sair-da-casa">
        <div className="o-card__body o-stack">
          <h2 id="sair-da-casa" className="cartao__titulo">Sair da casa</h2>
          <p className="o-body">
            {cessacao.forma === "caducidade"
              ? `O contrato não se renova e acaba a ${dia(fim)}.`
              : `${FORMAS_DA_CESSACAO[cessacao.forma]} registada pela gestão: o contrato acaba a ${dia(fim)}.`}
          </p>
          <Nota>
            {/* Com empresa, a saída combina-se também com ela, que é quem
                restitui a casa (18.6 do quarto, 21.7 da casa inteira). */}
            {textos.empresa
              ? "Combine com a empresa e com a gestão o dia da entrega das chaves e da vistoria."
              : "Combine com a gestão o dia da entrega das chaves e da vistoria."}
          </Nota>
        </div>
      </section>
    );
  }

  const regras = regrasParaSair(vinculo, textos, hoje, dia);
  const { porEmail, sairA, semAviso } = regras;
  /* Com empresa, quem assinou a renovação foi ela, e a saída do residente não
     se conta por contrato nenhum: diz-se só até quando o contrato vai. */
  const frases = renovacao
    ? [
      textos.empresa
        ? `O contrato foi renovado, de ${dia(renovacao.inicio)} até ${dia(renovacao.fim)}.`
        : `Assinou a renovação deste contrato, que começa a ${dia(renovacao.inicio)} e vai até ${dia(renovacao.fim)}: `
          + "a saída conta-se por ela, mesmo antes de começar.",
      ...regras.frases,
    ]
    : regras.frases;
  const assunto = `Sair da casa · ${onde}`;
  const corpo = porEmail && sairA
    ? `Olá,\n\nVenho comunicar que pretendo sair do ${unidade.nome}, na casa ${casa.nome}, a ${dia(sairA)}.\n\n${nome}`
    : `Olá,\n\n\n\n${nome}`;
  const telefone = telefoneDaGestao.trim();

  return (
    <section className="o-card" aria-labelledby="sair-da-casa">
      <div className="o-card__body o-stack">
        <h2 id="sair-da-casa" className="cartao__titulo">Sair da casa</h2>
        {frases.map((f) => <p key={f} className="o-body sair-da-casa__frase">{f}</p>)}
        {emailDaGestao ? (
          <a className="o-btn o-btn--secondary o-btn--sm sair-da-casa__escrever" href={mailto([emailDaGestao], assunto, corpo)}>
            <Icone nome="mail" tamanho={16} />
            Escrever à gestão
          </a>
        ) : (
          <Link className="o-btn o-btn--secondary o-btn--sm sair-da-casa__escrever" to="/residente/grupo?com=gestao">
            <Icone nome="chat" tamanho={16} />
            Falar com a gestão
          </Link>
        )}
        <Nota>
          {textos.empresa
            ? "A app não regista a sua saída: o contrato continua até a empresa o terminar, e é a gestão que o regista."
            : semAviso && !renovacao
            ? "Para sair no fim do prazo não há aviso a fazer: combine com a gestão o dia da entrega das chaves e da vistoria."
            : !porEmail
            ? "A app não regista a denúncia: é a gestão que a regista quando a receber."
            : emailDaGestao
              ? "A app não regista o aviso: abre o seu programa de correio com o email escrito. Conta o dia em que a "
                + "gestão o recebe."
              : "A app não regista o aviso, e a gestão ainda não indicou o email para onde o enviar: peça-lho numa "
                + `mensagem à gestão${telefone ? `, ou pelo ${telefone}` : ""}. Conta o dia em que a gestão o recebe.`}
        </Nota>
      </div>
    </section>
  );
}
