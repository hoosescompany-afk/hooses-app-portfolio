import { useNavigate, useParams } from "react-router-dom";
import { Pagina } from "../Pagina";
import { Icone } from "../../lib/Icone";
import { FolhaDeInstrucao } from "../../componentes/FolhaDeInstrucao";
import { useResidente } from "../../residente/dados";
import { locaisDaCasa } from "../../residente/ocorrencias";
import { BotaoDePartilha } from "../../componentes/BotaoDePartilha";
import { ligacaoParaCa } from "../../lib/partilhar";
import { lerEmbutido } from "../../lib/embutir";
import type { Instrucao } from "../../dados/seed";
import { chegouAVigorar } from "../../dados/seed";
import type { Situacao } from "../../residente/dados";

/** As instruções: como se fazem as coisas nesta casa.
 *
 *  Existe porque a mesma explicação se dá vezes sem conta — o programa da
 *  máquina de lavar, o botão do esquentador, o dia do contentor amarelo — e
 *  porque quem chega a meio do ano não estava cá quando se explicou. A gestão
 *  publica uma vez e fica publicado.
 *
 *  Não é a página dos Documentos e não se confunde com ela. Um documento
 *  prova; uma instrução ensina. O contrato lê-se uma vez e guarda-se; isto
 *  abre-se de pé à frente de uma máquina, com pressa, e por isso a lista diz
 *  de antemão as duas coisas que decidem se se abre agora: quanto tempo leva e
 *  se sai da app.
 *
 *  Agrupadas por sítio, e não por data. Ninguém procura "a instrução de
 *  Setembro": procura-se a da lavandaria, e procura-se com a máquina à frente.
 *
 *  Cada instrução tem endereço próprio, `/residente/instrucoes/<id>`. Nasceu da
 *  partilha — uma ligação que não aponta para nada em concreto não se manda a
 *  ninguém — e trouxe de borla o botão de voltar a fechar a folha, que é o que
 *  toda a gente tenta fazer no telemóvel. */
export function Instrucoes() {
  const r = useResidente();
  const { id } = useParams();
  const navegar = useNavigate();

  if (!r) return null;

  /* Os sítios das ocorrências, sem a gestão, que não é um sítio onde se faça
     alguma coisa (as instruções deixaram de a ter a 21 de outubro de 2026). */
  const locais = locaisDaCasa(r.unidade, r.espacosEEquipamentos).filter((l) => l.id !== "gestao");

  /* O endereço é que manda na folha, e não um estado à parte: assim uma
     ligação partilhada abre já aberta, sem nada de especial no arranque.
     Abrem folha os vídeos, os nossos e os do YouTube ou Vimeo, e o PDF; uma
     ligação vive fora e vai-se ver onde vive. */
  const aVer = r.instrucoes.find((i) => i.id === id && abreFolha(i)) ?? null;

  /* Um grupo por sítio, pela ordem em que os sítios aparecem na casa — a mesma
     de sempre: o quarto, os espaços comuns, a casa em geral. Uma instrução de
     um sítio que já não está na lista (um espaço apagado agora mesmo, que a base
     passa para a casa em geral) vai já para a casa em geral, e não desaparece
     nem deixa a página em branco. */
  const grupoDe = (i: Instrucao) => (locais.some((l) => l.id === i.onde) ? i.onde : "casa");
  const porLocal = locais
    .map((l) => ({ local: l, lista: r.instrucoes.filter((i) => grupoDe(i) === l.id) }))
    .filter((g) => g.lista.length > 0);

  return (
    <Pagina
      titulo="Instruções"
      subtitulo="Como se fazem as coisas"
    >
      {r.instrucoes.length === 0 ? (
        /* A lista vem vazia por duas razões, e só uma é a casa não ter
           instruções: a quem já saiu a base não as dá. */
        <p className="o-caption">
          {chegouAVigorar(r.contrato)
            ? SEM_INSTRUCOES[r.situacao]
            : "As instruções são de quem mora na casa, e o contrato não chegou a começar."}
        </p>
      ) : (
        porLocal.map(({ local, lista }) => (
          <section key={local.id} className="o-stack">
            <h2 className="o-overline">{local.nome}</h2>
            <div className="residente__lista o-stagger o-stagger--fade">
              {lista.map((i) => (
                <LinhaDeInstrucao
                  key={i.id}
                  instrucao={i}
                  aoAbrir={() => navegar(`/residente/instrucoes/${i.id}`)}
                />
              ))}
            </div>
          </section>
        ))
      )}

      <FolhaDeInstrucao
        instrucao={aVer}
        locais={locais}
        aoFechar={() => navegar("/residente/instrucoes", { replace: true })}
      />
    </Pagina>
  );
}

/** Porque é que a lista está vazia, conforme o ponto em que está o contrato. */
const SEM_INSTRUCOES: Record<Situacao, string> = {
  emVigor: "A gestão ainda não publicou nenhuma instrução para esta casa. Quando publicar, os vídeos, as ligações e "
    + "os manuais aparecem aqui, arrumados por sítio.",
  porComecar: "A gestão ainda não publicou nenhuma instrução para esta casa. Quando publicar, os vídeos, as ligações e "
    + "os manuais aparecem aqui, arrumados por sítio.",
  terminado: "As instruções são de quem mora na casa e deixaram de estar disponíveis no fim do contrato.",
};

/** O que se manda a alguém, e que não é o mesmo nos dois casos.
 *
 *  De uma **ligação** manda-se o endereço de lá fora: a página da câmara sobre
 *  o lixo abre a qualquer pessoa, com app ou sem ela, e mandar em vez disso um
 *  endereço nosso era obrigar quem recebe a entrar aqui para ir parar ao mesmo
 *  sítio.
 *
 *  De um **vídeo** ou de um **PDF** manda-se o endereço daqui, porque o
 *  ficheiro é nosso e não vive noutro lado. Quem recebe precisa de entrar na app, e isso é uma
 *  limitação real: serve para mandar ao vizinho do lado, não ao canalizador. */
function oQueSePartilha(i: Instrucao) {
  const fora = lerEmbutido(i.tipo === "embutido" ? i.ligacao : undefined);
  if (fora) return fora.paraAPagina;
  /* Uma ligação, ou um endereço do YouTube que a app não sabe mostrar. */
  if ((i.tipo === "ligacao" || i.tipo === "embutido") && i.ligacao) return i.ligacao;
  return ligacaoParaCa(`/residente/instrucoes/${i.id}`);
}

/** Abre folha o que se vê aqui dentro: o vídeo, o do YouTube ou do Vimeo que a
 *  app sabe mostrar, e o PDF, que se abre a partir dela. A ligação não — vai-se
 *  ver onde vive —, nem um endereço do YouTube que a app não reconhece, que
 *  abriria uma folha só com texto: esse vai-se ver lá. */
function abreFolha(i: Instrucao) {
  return i.tipo === "video" || i.tipo === "documento" || (i.tipo === "embutido" && lerEmbutido(i.ligacao) !== null);
}

/** O nome do sítio de uma ligação, quando a gestão não o escreveu: o do
 *  endereço. */
function sitioDe(i: Instrucao) {
  if (i.fonte) return i.fonte;
  try {
    return new URL(i.ligacao ?? "").hostname.replace(/^www\./, "");
  } catch {
    return "outro sítio";
  }
}

/** Uma instrução na lista.
 *
 *  O cartão inteiro continua a ser o alvo, como em todas as listas da app. O
 *  que mudou foi a maneira de o conseguir: antes o cartão ERA o botão, e agora
 *  é uma caixa com o título esticado por cima dela toda. A troca foi por causa
 *  da partilha — um `<button>` dentro de um `<a>` não é HTML válido, e um leitor
 *  de ecrã não sabe o que fazer com isso —, e o resultado para quem usa é o
 *  mesmo: um alvo grande para abrir, e um alvo pequeno, por cima, para mandar. */
function LinhaDeInstrucao({ instrucao, aoAbrir }: {
  instrucao: Instrucao;
  aoAbrir: () => void;
}) {
  const naFolha = abreFolha(instrucao);
  const ePdf = instrucao.tipo === "documento";
  const deFora = instrucao.tipo === "embutido";
  const minutos = instrucao.segundos ? Math.max(1, Math.round(instrucao.segundos / 60)) : null;

  return (
    <div className="o-card o-card--interactive residente__alvo residente__cartao">
      <span className="o-card__body residente__item">
        <span className="residente__icone">
          <Icone nome={ePdf ? "fileText" : naFolha ? "play" : "externalLink"} tamanho={24} />
        </span>
        <span className="residente__texto">
          {/* O título é o alvo, e o `::after` estica-o por cima do cartão todo.
              Fica aqui, e não à volta de tudo, porque é ele que dá o nome à
              acção: quem ouve o ecrã ouve "Pôr a máquina de lavar a trabalhar",
              e não o cartão inteiro lido de uma ponta à outra. */}
          {naFolha ? (
            <button type="button" className="residente__nome residente__abrir" onClick={aoAbrir}>
              {instrucao.titulo}
            </button>
          ) : (
            <a
              className="residente__nome residente__abrir"
              href={instrucao.ligacao}
              target="_blank"
              rel="noreferrer noopener"
            >
              {instrucao.titulo}
            </a>
          )}
          <span className="o-caption">{instrucao.descricao}</span>
          <span className="o-caption instrucao__fonte">
            {/* O que decide se se abre agora: quanto tempo leva, ou para onde
                leva. Sair da app avisa-se antes e não depois. */}
            {ePdf ? (
              <>
                <Icone nome="fileText" tamanho={16} />
                Manual em PDF
              </>
            ) : naFolha ? (
              <>
                <Icone nome="clock" tamanho={16} />
                {/* Sem a duração (um vídeo do YouTube em que a gestão não a
                    escreveu), diz só que é um vídeo. */}
                {minutos ? <>Vídeo de {minutos} {minutos === 1 ? "minuto" : "minutos"}</> : "Vídeo"}
                {/* De onde vem, quando não é nosso. Abrir a folha vai contactar
                    o servidor deles, e isso diz-se antes e não depois — mas
                    diz-se em surdina, porque o vídeo vê-se cá na mesma e não é
                    uma saída da app como a ligação é. */}
                {deFora && <> · {instrucao.fonte}</>}
              </>
            ) : (
              <>
                <Icone nome="globe" tamanho={16} />
                Abre em {sitioDe(instrucao)}
              </>
            )}
          </span>
        </span>

        <BotaoDePartilha
          titulo={instrucao.titulo}
          texto={instrucao.descricao}
          url={oQueSePartilha(instrucao)}
        />
        <Icone nome={naFolha ? "chevronRight" : "externalLink"} className="residente__seta" />
      </span>
    </div>
  );
}
