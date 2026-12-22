/** Ícone da biblioteca da Hooses: grelha 24, traço 1,6, pontas redondas.
 *  O sprite é injetado por src/lib/icons.js, importado uma vez em main.tsx. */
type Props = { nome: string; tamanho?: 16 | 20 | 24; rotulo?: string; className?: string };

export function Icone({ nome, tamanho = 20, rotulo, className }: Props) {
  return (
    <svg
      className={["o-icon", className].filter(Boolean).join(" ")}
      style={{ width: tamanho, height: tamanho }}
      role={rotulo ? "img" : undefined}
      aria-label={rotulo}
      aria-hidden={rotulo ? undefined : true}
    >
      <use href={`#i-${nome}`} />
    </svg>
  );
}
