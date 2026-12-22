import { Pagina } from "./Pagina";
import { SeccaoDosModelos } from "../componentes/SeccaoDosModelos";
import { SeccaoDoRecheio } from "../componentes/SeccaoDoRecheio";
import { SeccaoDaComissao } from "../componentes/SeccaoDaComissao";
import { SeccaoDosImpostos } from "../componentes/SeccaoDosImpostos";
import { SeccaoDaGestora } from "../componentes/SeccaoDaGestora";
import { SeccaoDoFormulario } from "../componentes/SeccaoDoFormulario";
import { resumoDosModelos } from "../componentes/escritaDosModelos";
import { useGestao } from "../gestao/dados";
import { useModelosDaOrganizacao } from "../modelos/loja";

/** As Definições: o que é da organização, e não de uma casa (caderno
 *  `docs/cadernos/2026-10-11-modelos-e-importar-contrato.md`, secção 2, e "O
 *  que muda a 12 de outubro de 2026").
 *
 *  **Sete secções**, por esta ordem:
 *    **Entidade gestora** — quem gere as casas, uma empresa ou um prestador
 *    independente, como os contratos e o regulamento a escrevem, e quem fala
 *    pela gestão aos residentes (`SeccaoDaGestora`, 13 de outubro de 2026): à
 *    cabeça, porque é a identidade da organização, e sem ela nenhum contrato
 *    segue para assinatura;
 *    **Formulário de interesse** — as ligações públicas onde quem procura um
 *    quarto deixa o pedido, a geral e as por canal (`SeccaoDoFormulario`,
 *    caderno `2026-11-18-interessados.md`, decisões 3 e 9): logo a seguir à
 *    gestora, porque nenhuma abre sem a denominação e o email dela;
 *    **Comissão de gestão** — a percentagem das rendas que a gestão cobra e o
 *    IVA dela, que os Relatórios descontam (`SeccaoDaComissao`, caderno
 *    `2026-10-12-relatorios.md`), que conta todos os meses em todas as casas;
 *    **Impostos do senhorio** — o imposto sobre as rendas, uma percentagem da
 *    organização, e o imposto do selo dos contratos novos, que se conta sozinho
 *    (`SeccaoDosImpostos`, caderno `2026-10-30-impostos-e-media.md`): ao lado da
 *    comissão, no molde dela, porque os Relatórios descontam os dois antes do
 *    resultado;
 *    **Modelos de contrato** — os seis lugares (os quatro de pessoas e os
 *    dois de uma empresa arrendatária), cada um com o modelo em uso e as ações (`SeccaoDosModelos`);
 *    **Modelos do regulamento** — os dois, o das casas por quartos e o das
 *    arrendadas inteiras, com as mesmas ações;
 *    **Recheio e intervenções** — o recheio-tipo (11.2) e o tarifário (11.4)
 *    da organização, que o regulamento de todas as casas escreve
 *    (`SeccaoDoRecheio`), logo a seguir aos modelos do regulamento: são duas
 *    tabelas dele, e lêem-se como a continuação dessa secção.
 *
 *  Podem mexer o gestor, o proprietário e o super admin, os três papéis da
 *  gestão, e a guarda das rotas já só deixa cá chegar esses.
 *
 *  **Carrega à parte** (`lazy`, em `App.tsx`): a verificação dos modelos e a
 *  lista das marcas lêem os modelos da Hooses inteiros, como as fichas do
 *  contrato e do rascunho, e o Word só se converte quando se carrega um
 *  ficheiro, noutro pedaço ainda (`modelos/word.ts`). A terceira secção é
 *  importada aqui, e não passada de `App.tsx`, para os pop-ups dela ficarem no
 *  pedaço da página e não pesarem em todas as entradas. */
export function Definicoes() {
  const gestao = useGestao();
  /* Lido uma vez para as duas secções: volta a desenhar quando um modelo se
     troca, aqui ou noutro aparelho. */
  const modelos = useModelosDaOrganizacao();

  /* A guarda das rotas já só deixa cá chegar a gestão. */
  if (!gestao) return null;

  const organizacao = { entidadeGestora: gestao.entidadeGestora, organizacao: gestao.organizacao };

  return (
    <Pagina
      titulo="Definições"
      subtitulo={`O que é da organização e vale para todas as casas · ${resumoDosModelos(modelos.emUso)}`}
    >
      <div className="definicoes">
        <SeccaoDaGestora />
        <SeccaoDoFormulario casas={gestao.casas} />
        <SeccaoDaComissao />
        <SeccaoDosImpostos />
        <SeccaoDosModelos documento="contrato" modelos={modelos} organizacao={organizacao} />
        <SeccaoDosModelos documento="regulamento" modelos={modelos} organizacao={organizacao} />
        {/* O mesmo cartão das outras duas, que não se eleva: é secção, e não
            item de lista. A secção traz o título e as listas; o cartão é da
            página, como na ficha da casa. */}
        <div className="o-card definicoes__seccao" id="recheio-e-intervencoes">
          <div className="o-card__body">
            <SeccaoDoRecheio />
          </div>
        </div>
      </div>
    </Pagina>
  );
}
