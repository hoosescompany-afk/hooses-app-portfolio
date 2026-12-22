import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { BotaoDoPdf } from "./Fichas";
import { Nota } from "./Nota";
import { Icone } from "../lib/Icone";
import { mailto } from "../lib/partilhar";
import { useGestao } from "../gestao/dados";
import type { LinhaDeContrato } from "../gestao/dados";
import { useContratacao } from "../contratacao/loja";
import { pdfDaLiquidacao } from "../contratacao/pdf";
import { textosDoContrato } from "../contratos/terminar";
import { documentoDaLiquidacao, emailDaLiquidacao } from "../contratos/documentoDaLiquidacao";
import { fichaDaEmpresa } from "../empresas/modelo";
import { nomeDaGestora } from "../organizacao/gestora";

/** A liquidação da caução para fora da app (caderno
 *  `docs/cadernos/2026-10-12-terminar-e-renovar.md`, secção 4): "Descarregar
 *  PDF", a discriminação escrita de cada dedução que o 10.7 do regulamento de
 *  quarto e o 15.3 da casa inteira pedem, e "Enviar ao inquilino", que abre o
 *  programa de correio com o resumo, como o envio para assinatura. **O PDF não
 *  vai no email** — o browser não o pode juntar —, e a nota di-lo; nada diz
 *  "enviado", que a app não sabe se o email saiu.
 *
 *  **Num contrato com uma empresa arrendatária** (caderno da empresa
 *  arrendatária, decisão 7), a caução pagou-a ela, e é a ela que se escreve: o
 *  documento diz a empresa como Arrendatária e os residentes à parte, e "Enviar
 *  à empresa" vai para o contacto dela, nunca para os residentes. Sem o email da
 *  empresa, ou com a empresa que já não está na loja (`linha.empresa` a `null`),
 *  não há botão: uma nota diz porquê e leva à ficha da empresa, quando a há.
 *
 *  Só desenha alguma coisa num contrato com a liquidação feita. As palavras e
 *  as contas são de `contratos/documentoDaLiquidacao.ts`. */
export function PartilhaDaLiquidacao({ linha }: { linha: LinhaDeContrato }) {
  const gestao = useGestao();
  const { rascunhos } = useContratacao();
  /* O contrato para que se abriu o email: outro contrato na mesma página não
     herda a frase. */
  const [abriuPara, setAbriuPara] = useState<string | null>(null);
  const [avisoDoPdf, setAvisoDoPdf] = useState<string | null>(null);

  const documento = useMemo(() => {
    if (!gestao || !linha.contrato.liquidacao) return null;
    return documentoDaLiquidacao({
      contrato: linha.contrato,
      unidade: linha.unidade,
      casa: linha.casa,
      titulares: linha.titulares,
      proprietarios: gestao.proprietariosDaCasa(linha.casa.id),
      entidadeGestora: gestao.entidadeGestora,
      gestora: nomeDaGestora(gestao.entidadeGestora),
      textos: textosDoContrato(linha.contrato, linha.unidade.tipo, rascunhos, gestao.contratos.map((l) => l.contrato)),
      pagamentos: linha.pagamentos,
      ...(linha.empresa !== undefined ? { empresa: linha.empresa } : {}),
    });
  }, [gestao, rascunhos, linha]);

  if (!gestao || !documento) return null;
  const { hoje } = gestao;
  const email = emailDaLiquidacao(documento);
  const comEmpresa = linha.empresa !== undefined;
  const varios = documento.destinatarios.length > 1;
  const abriu = abriuPara === linha.contrato.id;
  const quem = comEmpresa
    ? linha.empresa?.firma ?? "a empresa"
    : documento.destinatarios.map((t) => t.nome.trim().split(/\s+/)[0]).join(" e ");

  return (
    <div className="o-stack">
      <div className="percurso__accoes">
        <BotaoDoPdf
          gerar={() => pdfDaLiquidacao(documento, hoje)}
          nome={documento.nome}
          oQue="liquidacao"
          descarregar
          className="o-btn o-btn--secondary"
          rotulo="Descarregar PDF"
          antes={<Icone nome="download" tamanho={20} />}
          aoFalhar={setAvisoDoPdf}
        />
        {email.para.length > 0 && (
          <a
            className="o-btn o-btn--secondary"
            href={mailto(email.para, email.assunto, email.corpo)}
            onClick={() => setAbriuPara(linha.contrato.id)}
          >
            <Icone nome="mail" tamanho={20} />
            {comEmpresa ? "Enviar à empresa" : varios ? "Enviar aos inquilinos" : "Enviar ao inquilino"}
          </a>
        )}
      </div>
      {avisoDoPdf && <Nota tom="aviso">{avisoDoPdf}</Nota>}
      {comEmpresa && email.para.length === 0 && (
        <Nota tom="aviso">
          {linha.empresa ? (
            <>
              A liquidação manda-se à empresa, que pagou a caução, e a {linha.empresa.firma} não tem email
              registado. <Link to={fichaDaEmpresa(linha.empresa.id)}>Escreva-o na ficha da empresa</Link>, ou
              descarregue o PDF e entregue-o de outra maneira.
            </>
          ) : (
            "A liquidação manda-se à empresa, que pagou a caução, e a empresa deste contrato já não está entre as da "
              + "organização: descarregue o PDF e entregue-o de outra maneira."
          )}
        </Nota>
      )}
      {email.para.length > 0 && (
        <div role="status">
          <Nota>
            {abriu
              ? `Se o programa de correio abriu, a mensagem para ${quem} já vai escrita, com o resumo. O PDF não vai `
                + "junto, que o browser não o pode juntar: descarregue-o e junte-o à mensagem antes de enviar."
              : "O PDF não vai no email, que o browser não o pode juntar: descarregue-o e junte-o à mensagem antes de "
                + "enviar."}
          </Nota>
        </div>
      )}
    </div>
  );
}
