import { useState } from "react";
import { Nota } from "../../componentes/Nota";
import { Pagina } from "../Pagina";
import { BotaoDePartilha } from "../../componentes/BotaoDePartilha";
import { BotaoDoPdf, CartaoDoRegulamento } from "../../componentes/Fichas";
import { Icone } from "../../lib/Icone";
import { useResidente } from "../../residente/dados";
import { data } from "../../lib/formato";
import { ligacaoParaCa } from "../../lib/partilhar";
import {
  assinadoOuGerado, ficheiroDoContratoImportado, lerAssinadoDoContrato, useAssinadoDoContrato,
} from "../../lib/documentos";
import { pdfDoContrato } from "../../contratacao/pdf";
import { vistaDoRegulamento } from "../../contratacao/vistaDoRegulamento";
import type { VistaDoRegulamento } from "../../contratacao/vistaDoRegulamento";
import type { Documento } from "../../dados/seed";

/** Como se abre um documento que não tem ficheiro nem endereço, quando a app
 *  o sabe abrir: o contrato assinado pelo percurso da contratação, ou o
 *  ficheiro de um contrato importado. */
type AbrirEmPdf = { gerar: () => Promise<Blob>; nome: string };

/** Os documentos: o que assinou, o que pagou e o que é da casa.
 *
 *  Dois blocos: o contrato primeiro, porque é o que responde à pergunta que traz
 *  cá a maior parte das pessoas — o que é que eu assinei — e a casa a seguir,
 *  que se lê uma vez e fica sabida.
 *
 *  **Dinheiro não está aqui**, nem os pagamentos, nem os recibos de renda, nem
 *  sequer um atalho para eles. Tudo o que se paga e tudo o que o prova vive nas
 *  Rendas, e essa é uma entrada do menu — quem procura dinheiro não precisa de
 *  passar por aqui para o encontrar. Uma lista mantida em dois sítios acaba por
 *  discordar, e um atalho é só uma lista de um item.
 *
 *  O que se perde é pequeno e vale a pena saber: um recibo que cobre um ano
 *  inteiro não pertence a mês nenhum, e chegar a ele obriga a abrir um mês
 *  qualquer desse ano. Se um dia isso incomodar, o sítio da lista de recibos é
 *  nas Rendas, por cima dos meses — não aqui.
 *
 *  Os nomes são os do contrato e não os nossos. Quem assinou reconhece o
 *  "Regulamento Interno" e não "regras da casa", e vai a cláusula com cada um
 *  porque é por ela que se discute. Um documento sem origem é um PDF perdido
 *  numa pasta.
 *
 *  **O regulamento interno da casa é o primeiro da casa**, desde 11 de outubro
 *  de 2026 (caderno `docs/cadernos/2026-10-07-regulamento-da-casa.md`), e está
 *  sempre: não é um ficheiro que a gestão tenha de carregar, é o da casa de
 *  quem vê, gerado dos dados dela, e abre-se pela ligação da casa, que é a que o
 *  botão de partilha manda. Até esse dia era um PDF de exemplo pendurado no
 *  contrato do João, que só ele via. Por isso "A casa" existe sempre, e a
 *  página nunca fica só com o título.
 *
 *  O que ainda não aconteceu não aparece. O contrato prevê mais documentos do
 *  que os que existem hoje — o auto de vistoria da entrega, o acordo de
 *  renovação, a comunicação da actualização anual da renda — e cada um nasce no
 *  seu dia. Uma lista com lugares vazios à espera seria uma lista de dívidas.
 *
 *  **O contrato assinado pelo percurso da contratação** não tem endereço: a
 *  gestão juntou o ficheiro, e ele guarda-se só no browser onde foi junto
 *  (`lib/documentos.ts`). Abre esse assinado, se estiver guardado aqui; senão,
 *  o PDF que a app gera do contrato, com os dados que cada titular confirmou.
 *  Até 11 de outubro de 2026 levava à raiz do site.
 *
 *  **O contrato importado** (caderno dos modelos e do contrato importado, 12
 *  de outubro de 2026) abre o ficheiro que a gestão importou, e só ele: nunca
 *  o PDF dos modelos, que não o escreveram (`ficheiroDoContratoImportado`).
 *  Guarda-se só no browser onde foi importado, e por isso o cartão só abre
 *  quando o ficheiro está cá; noutro browser fica uma superfície, sem seta,
 *  como a descrição do documento já diz.
 *
 *  **Uma renovação por aditamento** (caderno dos alertas legais, 28 de outubro
 *  de 2026) não tem documento seu: o contrato é o anterior com a nova data de
 *  termo, e os papéis são os dele (`contratoComOsPapeis`), que abrem como
 *  abririam nesse contrato. Uma nota diz porquê, com o dia do aditamento. */
export function Documentos() {
  const r = useResidente();
  /* Antes da guarda, pela ordem dos hooks: o assinado de um contrato
     importado, ou de um contrato com uma empresa arrendatária, que só abre o
     assinado (`contratoSoAssinado`). Nos outros não encontra nada, e não se usa. */
  const doAssinado = useAssinadoDoContrato(
    r?.contratoImportado || r?.contratoSoAssinado ? r.contratoComOsPapeis.id : null,
  );

  if (!r) return null;

  const doContrato = r.documentos.filter((d) => d.familia === "contrato");
  const daCasa = r.documentos.filter((d) => d.familia === "casa");

  const regulamento = vistaDoRegulamento(r.regulamento);
  const emPdf = r.contratoEmPdf;
  const importado = r.contratoImportado;
  const soAssinado = r.contratoSoAssinado;
  /* O contrato que tem os papéis: numa renovação por aditamento, o de que ela
     vem, que é o mesmo contrato. */
  const contratoId = r.contratoComOsPapeis.id;
  const aditamento = r.contrato.aditamentoEm;
  const abrirEmPdf = (d: Documento): AbrirEmPdf | undefined => {
    if (emPdf && d.id === emPdf.documentoId) {
      return { gerar: () => assinadoOuGerado(contratoId, () => pdfDoContrato(emPdf.pdf)), nome: emPdf.pdf.nome };
    }
    if (importado && d.id === importado.documentoId && doAssinado.assinado) {
      return { gerar: () => ficheiroDoContratoImportado(contratoId), nome: importado.nome };
    }
    /* Com uma empresa arrendatária, o assinado e mais nada: o PDF gerado
       sairia com as faltas dos dados da empresa, que o residente não lê. Sem o
       ficheiro, o cartão fica sem abrir, como o de um importado noutro sítio. */
    if (soAssinado && d.id === soAssinado.documentoId && doAssinado.assinado) {
      return {
        gerar: async () => {
          const ficheiro = await lerAssinadoDoContrato(contratoId);
          if (!ficheiro) throw new Error("O contrato assinado não se encontrou no servidor.");
          return ficheiro;
        },
        nome: soAssinado.nome,
      };
    }
    return undefined;
  };

  return (
    <Pagina
      titulo="Documentos"
      subtitulo="O que assinou e o que é da casa"
    >
      {/* O contrato esconde-se quando não tem documentos: uma secção com um
          lugar vazio à espera seria uma dívida. A casa tem sempre o
          regulamento. */}
      {doContrato.length > 0 && (
        <section className="o-stack">
          <h2 className="o-overline">O seu contrato</h2>
          {/* Dito uma vez, e no sítio onde importa. Partilhar um documento manda
              o próprio ficheiro, e tem de ser assim: quem recebe é o banco, a
              contabilidade ou as Finanças, e uma ligação para dentro desta app
              não lhes serve de nada. Mas o contrato tem lá dentro o nome, o
              número de contribuinte e a morada, e quem tiver a ligação abre-o.
              Isso avisa-se antes e não depois — e avisa-se aqui e não em cada
              cartão, porque um aviso repetido cinco vezes deixa de se ler. */}
          <Nota>
            Partilhar manda a ligação do ficheiro, e quem a receber abre o documento.
            Estes têm os seus dados pessoais.
          </Nota>
          {/* Numa renovação por aditamento, o contrato é o mesmo, com outra
              data de termo: os papéis são os do contrato de que ela vem, e o
              aditamento assinou-se fora da app. Numa renovação automática, não
              há aditamento. */}
          {aditamento && (r.renovacaoAutomatica ? (
            <Nota>
              O seu contrato renovou-se automaticamente a {data(aditamento)}, até {data(r.contrato.fim)}, pela cláusula
              dele. O contrato é este, com a nova data de termo.
            </Nota>
          ) : (
            <Nota>
              O seu contrato renovou-se por aditamento, assinado a {data(aditamento)}, até {data(r.contrato.fim)}. O
              contrato é este, com a nova data de termo; o aditamento fica com os seus papéis.
            </Nota>
          ))}
          {/* Com uma empresa arrendatária abre-se só o assinado: sem ele, o
              cartão fica sem seta, e diz-se porquê e o que fazer, em vez de o
              deixar mudo. Só depois de ir ver ao servidor, para não o dizer
              enquanto carrega; e uma leitura que falhou diz-se como falha, que
              o ficheiro pode lá estar. */}
          {soAssinado && doAssinado.carregado && !doAssinado.assinado
            && doContrato.some((d) => d.id === soAssinado.documentoId) && (doAssinado.erro ? (
            <Nota tom="aviso">{doAssinado.erro}</Nota>
          ) : (
            <Nota>O contrato assinado ainda não está na app. Pode pedi-lo à gestão.</Nota>
          ))}
          <div className="residente__lista o-stagger o-stagger--fade">
            {doContrato.map((d) => <LinhaDeDocumento key={d.id} documento={d} emPdf={abrirEmPdf(d)} />)}
          </div>
        </section>
      )}

      <section className="o-stack">
        <h2 className="o-overline">A casa</h2>
        <div className="residente__lista o-stagger o-stagger--fade">
          <RegulamentoDaCasa regulamento={regulamento} />
          {daCasa.map((d) => <LinhaDeDocumento key={d.id} documento={d} />)}
        </div>
      </section>

    </Pagina>
  );
}

/** O regulamento interno da casa de quem vê, a abrir a ligação dele, com o
 *  botão de partilha a mandar a ligação inteira: é para isso que ela existe —
 *  mostrar as regras a quem vem visitar, a quem vai fazer uma reparação, a
 *  quem está a pensar mudar-se para cá. Não leva o aviso dos dados pessoais
 *  do contrato, porque não os tem: diz a casa e as regras, e mais nada. */
function RegulamentoDaCasa({ regulamento }: { regulamento: VistaDoRegulamento }) {
  return (
    <CartaoDoRegulamento
      endereco={regulamento.endereco}
      legenda="As regras da casa, parte integrante do seu contrato. A ligação abre sem conta, para quem as precise de ler."
      accao={(
        <BotaoDePartilha
          titulo={`Regulamento interno · ${regulamento.casa.nome}`}
          texto={`O regulamento interno da casa ${regulamento.casa.nome}, em PDF.`}
          url={regulamento.ligacao}
          nota="Ligação do regulamento copiada"
        />
      )}
    />
  );
}

/** Uma linha de documento. Abre o ficheiro: não há ficha pelo meio, porque o
 *  que a ficha diria está todo aqui — o nome, a cláusula, o que é, e os campos
 *  que se vêm cá confirmar sem abrir nada, como o número de um certificado.
 *
 *  Sem ficheiro nem endereço, abre o PDF quando a app o sabe fazer (`emPdf`):
 *  o título passa a botão, que diz "A preparar…" enquanto o PDF se gera, e o
 *  botão de partilha sai, porque não há endereço para mandar — o do ficheiro
 *  gerado só vale neste separador. Sem nada que abrir, o cartão fica, sem
 *  seta e sem mão: é uma superfície (`o-lift`, regra 6). */
function LinhaDeDocumento({ documento, emPdf }: { documento: Documento; emPdf?: AbrirEmPdf }) {
  const url = documento.ficheiro?.url ?? documento.ligacao;
  const externa = !documento.ficheiro && Boolean(documento.ligacao);
  /* O aviso de um PDF que não se gerou: dentro do texto do cartão, onde um
     `<p>` não é HTML válido, e por isso vem para aqui e não para o botão. */
  const [aviso, setAviso] = useState<string | null>(null);
  const abre = Boolean(url || emPdf);

  return (
    /* O cartão é uma caixa e o nome do documento é que é a ligação, esticada por
       cima dela toda pelo `::after`. O alvo continua a ser o cartão inteiro,
       como em todas as listas da app; o que isto permite é ter ao lado um
       segundo botão sem o meter dentro de uma âncora, que não é HTML válido. */
    <div className={abre ? "o-card o-card--interactive residente__alvo residente__cartao" : "o-card o-lift"}>
      <span className="o-card__body residente__item">
        <span className="residente__icone">
          <Icone nome={documento.familia === "contrato" ? "contract" : "building"} tamanho={24} />
        </span>
        <span className="residente__texto">
          {url ? (
            <a
              className="residente__nome residente__abrir"
              href={url}
              target="_blank"
              rel="noreferrer"
            >
              {documento.nome}
            </a>
          ) : emPdf ? (
            <BotaoDoPdf
              className="residente__nome residente__abrir"
              gerar={emPdf.gerar}
              nome={emPdf.nome}
              rotulo={documento.nome}
              aoFalhar={setAviso}
            />
          ) : (
            <span className="residente__nome">{documento.nome}</span>
          )}
          <span className="o-caption">
            {documento.clausula && <>Cláusula {documento.clausula} · </>}
            {documento.descricao}
          </span>
          {documento.campos && (
            <span className="documento__campos">
              {documento.campos.map((c) => (
                <span key={c.rotulo} className="o-caption documento__campo">
                  {c.rotulo}
                  {": "}
                  <strong>{/^\d{4}-\d{2}-\d{2}$/.test(c.valor) ? data(c.valor) : c.valor}</strong>
                </span>
              ))}
            </span>
          )}
          {aviso && <Nota tom="aviso" comoSpan>{aviso}</Nota>}
        </span>
        {/* Só um documento com endereço se partilha: sem ele, a ligação era a
            raiz do site. */}
        {url && (
          <BotaoDePartilha
            titulo={documento.nome}
            texto={documento.descricao}
            url={externa ? url : ligacaoParaCa(url)}
            nota="Ligação do ficheiro copiada"
          />
        )}
        {abre && <Icone nome={externa ? "externalLink" : "download"} className="residente__seta" />}
      </span>
    </div>
  );
}
