import type { ReactNode } from "react";
import { useMediaQuery } from "../lib/ecra";
import { Fotografia } from "./Fotografia";

/** As cenas que um estado vazio pode levar, da série Madeira & Índigo (o
 *  "Universo ilustrativo" da Hooses): por agora as quatro dos indicadores do
 *  Painel, que se aceitam até cada página ter a sua. Uma página sem cena do seu
 *  tema fica só com o texto, e não leva a cena de outro. */
export type CenaDoVazio = "casas" | "quartos" | "rendas" | "manutencao";

const CENAS: Record<CenaDoVazio, string> = {
  casas: "/painel/casas.webp",
  quartos: "/painel/quartos.webp",
  rendas: "/painel/rendas.webp",
  manutencao: "/painel/manutencao.webp",
};

/** Até onde a cena não se desenha: o corte dos indicadores do Painel, que no
 *  telemóvel também a deixam de fora para não descarregar uma imagem que o ecrã
 *  estreito só mostraria em tira. */
const SEM_CENA = "(max-width: 599px)";

/** O vazio de uma página inteira, quando ainda não há nada: o que vai aparecer
 *  ali e de onde vem, numa secção da página, com a cena do tema ao lado.
 *
 *  Só para o vazio de todo, e com os dados já lidos: um filtro sem resultados,
 *  um mês sem despesas ou uma secção de uma ficha ficam com a frase curta de
 *  sempre, que esses vazios são passageiros e vêem-se muitas vezes.
 *
 *  É uma secção e não um item, e por isso não se eleva (regra 6). A acção da
 *  página fica no cabeçalho e não se repete aqui; `ligacao` é para as páginas
 *  sem acção, que dizem onde os dados nascem ("Ir às Casas"). A cena é
 *  decorativa: o que ela diz está no título e no texto, e quem ouve não pára
 *  nela. */
export function EstadoVazio({ titulo, cena, ligacao, children }: {
  titulo: string;
  cena?: CenaDoVazio;
  ligacao?: ReactNode;
  children: ReactNode;
}) {
  const semCena = useMediaQuery(SEM_CENA);
  const comCena = cena && !semCena;
  return (
    <section className={`o-card estado-vazio o-enter o-enter--fade${comCena ? " estado-vazio--com-cena" : ""}`}>
      <div className="o-card__body estado-vazio__corpo">
        <div className="estado-vazio__texto">
          <h2 className="grafico__titulo">{titulo}</h2>
          <div className="estado-vazio__apoio">{children}</div>
          {ligacao && <div className="estado-vazio__ligacao">{ligacao}</div>}
        </div>
        {comCena && <Fotografia src={CENAS[cena]} prioritaria classe="estado-vazio__cena comunidade__capa--foto" />}
      </div>
    </section>
  );
}
