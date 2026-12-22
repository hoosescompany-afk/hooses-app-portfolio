/** A forma curta das etiquetas que não cabem num cartão estreito, pelo nome
 *  inteiro. Só as compridas têm entrada; as outras ficam como são.
 *
 *  Pelo nome e não por um campo da etiqueta porque, a 7 de outubro de 2026,
 *  os estados estavam a ser mexidos por outra obra; quando assentarem, isto
 *  passa a um `curto` no tipo `Etiqueta` e o mapa desaparece. */
const CURTAS: Record<string, string> = {
  "Caução por devolver": "Caução",
};

/** A etiqueta do estado no lado direito de um cartão de lista — Quartos,
 *  Inquilinos, Contratos —, numa linha só, sempre.
 *
 *  Uma etiqueta não parte. Esteve a partir num cartão estreito, e "Caução por
 *  devolver" ficava em três linhas por cima de um fundo com a altura de uma: a
 *  `.o-badge` da biblioteca tem altura fixa, e nasceu para uma linha. Agora,
 *  num cartão estreito, as compridas passam à forma curta ("Caução"), que cabe
 *  ao lado do nome sem o espremer até "Quarto 5" partir em dois. Quem decide é
 *  a largura do cartão (`gestao.css`, a regra do `@container`).
 *
 *  Quem ouve tem sempre o nome inteiro: a forma inteira esconde-se só à vista,
 *  e a curta vai escondida do leitor de ecrã. A tabela, o filtro e a ficha
 *  dizem sempre o nome inteiro. */
export function EtiquetaDoCartao({ etiqueta }: { etiqueta: { nome: string; classe: string } }) {
  const curta = CURTAS[etiqueta.nome];
  if (!curta) return <span className={etiqueta.classe}>{etiqueta.nome}</span>;
  return (
    <span className={`${etiqueta.classe} etiqueta-do-cartao`}>
      <span className="etiqueta-do-cartao__inteira">{etiqueta.nome}</span>
      <span className="etiqueta-do-cartao__curta" aria-hidden="true">{curta}</span>
    </span>
  );
}
