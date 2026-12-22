/** O texto do contrato a caminho do PDF, onde só há uma letra.
 *
 *  No ecrã, um carácter que a Exo não tenha vai buscar-se a outra letra e
 *  ninguém dá por isso. No PDF só há a Exo embutida, e o que lhe falta sai como
 *  um quadrado no papel. Medido nos seis estáticos de `fonts/static/` a 11 de
 *  outubro de 2026: tem os acentos, `º`, `ª`, `§`, `€`, as aspas curvas, o
 *  travessão, o espaço inquebrável (U+00A0), o espaço fino (U+2009), o de
 *  pontuação (U+2008) e o capilar (U+200A); não tem o espaço fino inquebrável
 *  (U+202F), o hífen inquebrável (U+2011), o juntor de palavras (U+2060) nem o
 *  espaço inquebrável de largura zero (U+FEFF). O script de verificação passa
 *  todos os caracteres dos contratos de exemplo pela letra.
 *
 *  Só funções puras, sem a biblioteca: o motor usa-as, e o script testa-as
 *  sem gerar nada. */

/** O que a Exo não tem, e o que vai no lugar.
 *
 *  O U+202F é o que o `euros()` (`lib/formato.ts`) põe nos milhares e o
 *  `percentagem()` antes do sinal. O espaço fino U+2009 vê-se igual no papel, e
 *  **não deixa partir a linha**: o motor de texto da biblioteca só parte nos
 *  espaços normais (U+0020), e com a separação silábica desligada
 *  (`umaPalavraSo`) um "1 640,00 €" é uma palavra só, do primeiro algarismo
 *  ao euro.
 *
 *  O hífen inquebrável passa a hífen, que pela mesma razão também não parte a
 *  linha; os dois de largura zero saem, que não se vêem nem mudam a quebra. */
const SUBSTITUTOS: readonly [RegExp, string][] = [
  [/\u202F/g, "\u2009"],
  [/\u2011/g, "-"],
  [/[\u2060\uFEFF]/g, ""],
];

/** Um pedaço de texto do contrato pronto para o PDF: com os caracteres que a
 *  Exo tem, e com os espaços seguidos reduzidos a um.
 *
 *  Os espaços seguidos são restos da exportação dos modelos ("exclusivo meio a
 *  correspondente", no 3.4 dos de quarto, leva dois), que o ecrã juntava num
 *  só, como todo o HTML; no papel também se juntam, para o vão entre duas
 *  palavras ser sempre o mesmo. Foi também por eles que se deu pela primeira
 *  vez com o hífen que a biblioteca (4.9) acrescenta onde não há espaço:
 *  tomava os dois por um ponto de separação silábica e saía "meio a-" no fim
 *  da linha. Esse hífen fecha-o agora o motor, em todo o lado (`SEM_HIFENES`,
 *  em `motor.tsx`). */
export function paraOPdf(texto: string): string {
  return SUBSTITUTOS.reduce((t, [de, para]) => t.replace(de, para), texto).replace(/ {2,}/g, " ");
}

/** A separação silábica da biblioteca, desligada. A que ela traz é a do
 *  inglês, que num texto em português parte as palavras nos sítios errados; o
 *  contrato no ecrã não se hifeniza, alinhado à esquerda, e no papel também
 *  não. Cada palavra fica inteira. */
export const umaPalavraSo = (palavra: string): string[] => [palavra];

/** Os pedaços de um endereço da web entre os quais a linha pode partir: antes
 *  de cada barra que não seja a dupla do protocolo, como manda o costume
 *  tipográfico (o *Chicago Manual of Style* parte depois de `//` e antes de
 *  `/`), e nunca deixando a última barra sozinha.
 *
 *  É preciso porque a ligação ao Regulamento Interno, nos modelos de quarto, é
 *  um endereço de 85 caracteres sem espaços: a 12 pt mede uns 541 pt, e a linha
 *  do A4 com as margens tem 482. Sem pontos de quebra saía pela margem direita
 *  fora. O ecrã resolve isto com `overflow-wrap: anywhere`; o motor de texto da
 *  biblioteca só parte nos espaços, e um ponto de quebra pela separação
 *  silábica acrescentava um hífen ao endereço, que é um carácter válido num
 *  endereço e o tornava outro. Quem junta os pedaços é o motor, com um espaço
 *  de largura quase nula entre eles (`motor.tsx`, na ligação).
 *
 *  Um texto que não seja um endereço volta inteiro. */
export function pedacosDoEndereco(texto: string): string[] {
  if (!/^https?:\/\/\S+$/i.test(texto)) return [texto];
  return texto.split(/(?<!\/)(?=\/(?!\/)[^/])/);
}
