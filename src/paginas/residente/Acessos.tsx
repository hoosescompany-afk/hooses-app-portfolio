import { Pagina } from "../Pagina";
import { Icone } from "../../lib/Icone";
import { Nota } from "../../componentes/Nota";
import { Segredo } from "../../componentes/Segredo";
import { useResidente } from "../../residente/dados";
import type { Situacao } from "../../residente/dados";
import { data } from "../../lib/formato";
import type { Codigo } from "../../dados/seed";
import { codigosPorFamilia } from "../../gestao/codigos";

/** Os acessos: o que abre as portas, os cacifos, a rede e as contas da casa.
 *
 *  Existe porque hoje isto anda num grupo de WhatsApp, num papel colado por
 *  dentro do armário da cozinha e na cabeça de quem cá está há mais tempo. E
 *  porque quando um inquilino sai, o código sai com ele: fica a saber-se para
 *  sempre, e ninguém o muda porque ninguém sabe a quem o dizer outra vez.
 *
 *  **O que se protege, e o que não se consegue proteger.** Não há maneira de
 *  impedir uma captura de ecrã num browser — ver o cabeçalho de `Segredo.tsx`,
 *  que explica porquê. O que se faz é reduzir a janela e o proveito: tapado por
 *  omissão, um de cada vez, a tapar-se sozinho, sem cópia e sem sair na
 *  impressão. Trava o descuido, que é o que na prática espalha um código.
 *
 *  **Cada um vê o que é seu.** O cacifo do Quarto 3 é do Quarto 3 e mais
 *  ninguém o vê; a rede e os serviços são da casa. A filtragem é no hook, e não
 *  aqui: um filtro numa página é um filtro que alguém tira um dia. */
export function Acessos() {
  const r = useResidente();

  if (!r) return null;

  /* Arrumados como na ficha da casa: por família e, dentro dela, os da casa
     antes dos do quarto, pelo nome. */
  const grupos = codigosPorFamilia(r.acessos, r.casa.id);

  return (
    <Pagina titulo="Acessos" subtitulo="Códigos, redes e contas da casa">
      {r.acessos.length === 0 ? (
        /* A lista vem vazia por duas razões, e só uma é a casa não ter códigos:
           a quem não mora lá hoje o hook não os dá. Dizer-lhe que a gestão não
           registou nenhum era dar uma razão falsa, numa casa que os tem. */
        <p className="o-caption">
          {r.entregouAsChaves
            ? "Os acessos deixaram de estar disponíveis no dia em que entregou as chaves."
            : SEM_ACESSOS[r.situacao]}
        </p>
      ) : (
        <>
          <Nota>
            Os códigos estão tapados. Toque num para o ver durante quinze segundos — não se
            copiam, não saem na impressão e tapam-se sozinhos quando sai desta janela. Uma
            fotografia ao ecrã nenhuma app consegue impedir: o que aqui está é seu e da casa.
          </Nota>

          {grupos.map((g) => (
            <section key={g.id} className="o-stack">
              <h2 className="o-overline">{g.nome}</h2>
              <div className="residente__lista o-stagger o-stagger--fade">
                {g.lista.map((c) => <CartaoDeAcesso key={c.id} codigo={c} icone={g.icone} />)}
              </div>
            </section>
          ))}
        </>
      )}
    </Pagina>
  );
}

/** Porque é que a lista está vazia, conforme o ponto em que está o contrato. */
const SEM_ACESSOS: Record<Situacao, string> = {
  emVigor: "A gestão ainda não registou nenhum acesso para esta casa.",
  porComecar: "Ficam disponíveis no dia em que o contrato começa.",
  terminado: "Os acessos são de quem mora na casa e deixaram de estar disponíveis no fim do contrato.",
};


function CartaoDeAcesso({ codigo, icone }: { codigo: Codigo; icone: string }) {
  return (
    /* `o-lift` e não `o-card--interactive`, e a diferença é uma promessa. Os
       dois elevam ao passar o rato; só o segundo põe o cursor de mão, e esse
       diz "carrega em mim que eu levo-te a algum lado". Este cartão não leva:
       o que se carrega é a chave lá dentro, uma de cada vez. A elevação dá a
       coerência com as outras listas da app, o cursor mentiria. */
    <article className="o-card o-lift acesso">
      <div className="o-card__body acesso__corpo">
        <div className="acesso__cabeca">
          <span className="residente__icone">
            <Icone nome={icone} tamanho={24} />
          </span>
          <span className="residente__texto">
            <span className="residente__nome">{codigo.nome}</span>
            <span className="o-caption">Actualizado a {data(codigo.atualizado)}</span>
          </span>
        </div>

        <div className="acesso__campos">
          {codigo.campos.map((c, i) => (
            <Segredo key={`${i}-${c.rotulo}`} rotulo={c.rotulo} valor={c.valor} secreto={c.secreto} de={codigo.nome} />
          ))}
        </div>

        {codigo.nota && <Nota>{codigo.nota}</Nota>}
      </div>
    </article>
  );
}
