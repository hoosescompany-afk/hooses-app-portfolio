# Escala de texto · a norma

Três regras, e não há uma quarta. Ficam aqui porque foram descobertas a doer,
uma de cada vez, e porque a alternativa é voltar a discuti-las de página em
página.

## 1 · Texto de apoio dentro de um cartão ou de um pop-up

**14 px no desktop, 13 px no telemóvel.**

Vale em toda a app e nos dois lados do produto: cartões de lista, cartões de
carrossel, cartões de gráfico, folhas e modais. O corte é aos 640 px, o mesmo
que o resto da app usa.

A `.o-caption` da biblioteca vale 12, e continua a valer onde é mesmo legenda —
o e-mail na gaveta, a duração ao lado de uma escolha, uma nota de rodapé solta.
Dentro de um cartão não é legenda: é o conteúdo. Quem reservou, a que horas, de
que cláusula é o documento, quanto dura o vídeo — é por causa disso que se abre
o cartão, e a 12 px estava a pedir desculpa por existir.

Os 13 do telemóvel não são um arredondamento. Uma coluna de texto estreita
enche-se depressa, e o píxel que sai do corpo poupa uma linha inteira em cada
parágrafo.

### Como se escreve

```css
/* Já está feito para .o-caption e .o-body-sm dentro de .o-card e .o-modal. */
.uma-classe-nova { font-size: var(--o-texto-apoio); }
```

**A norma é um token e não uma lista de classes**, e isso veio de um varrimento:
havia quatro sítios a 13 px que uma regra por classe não apanhava, porque não
usavam `.o-caption`. Uma norma que depende de uma classe única falha sempre no
quinto caso. Qualquer texto de apoio escreve `var(--o-texto-apoio)` e está
conforme, hoje e daqui a um ano.

## 2 · A nota

**12 px, em qualquer contexto.** É o único texto da app que fica nos 12, e é o
único porque é a única coisa mesmo secundária: quem ler o ecrã sem a ler não
perde nada de essencial.

Escreve-se sempre com o componente, nunca à mão:

```tsx
<Nota>O que explica o que está por cima.</Nota>
<Nota icone="clock">Quando é uma questão de tempo.</Nota>
<Nota icone="megaphone">Quando vem da gestão.</Nota>
<Nota tom="aviso">O que merece atenção.</Nota>
<Nota tom="alerta">O que não tem volta.</Nota>
<Nota comoSpan>Dentro de um rodapé, onde um &lt;p&gt; não é HTML válido.</Nota>
```

Três coisas ficam fixas e não se negoceiam por página:

- **12 px**, dentro de cartão, dentro de pop-up ou solta;
- **ícone sempre**, alinhado pelo topo com a primeira linha. Uma nota sem
  símbolo à frente não se lê como nota: lê-se como uma frase que sobrou;
- **o mesmo afastamento** do que ela explica, em toda a app — `--o-nota-acima`,
  que é `--o-space-6`. Dentro de uma pilha, o vão da pilha é descontado para o
  resultado ser o mesmo dos dois lados.

O componente substituiu seis classes que faziam isto de seis maneiras:
`conta__nota`, `documentos__aviso`, `consumos__regra`, `ficha__aviso`,
`levantar__aviso` e `marcar__nota`. Não se recria nenhuma.

## 3 · O que fica de fora, e porquê

| O quê | Tamanho | Porquê |
|---|---|---|
| Títulos de cartão (`.residente__nome`, `.residente__abrir`, `.conta__nome`, `.cartao__titulo`, `.grafico__titulo`) | 14 px | São títulos. Ao mesmo tamanho do apoio, o cartão perde toda a hierarquia |
| **Rótulos de controlo**: botões (`.o-btn`, **em todos os tamanhos**: o pequeno `.o-btn--sm` e o grande `.o-btn--lg` também) e segmentos (`.o-segment__item` e as suas variantes `.marcar__duracao` e `.marcar__hora`) | 14 px | **Um controlo não é conteúdo.** Têm altura fixa — 38 e 39 píxeis — e são alvos de dedo: encolher o rótulo no telemóvel encolhe o alvo aparente sem encolher a caixa, e deixa a pílula com ar a mais por dentro. Vale para os dois juntos, senão um botão e um segmento lado a lado ficavam com um degrau de diferença |
| **Campos de escrever** (`.o-input`, `.o-textarea`, `.o-select`) | 14 px no computador, **16 no telemóvel** | São controlos e não conteúdo, como os botões. No telemóvel sobem a 16 porque o Safari do iPhone amplia a página ao focar um campo com letra abaixo disso, e não desfaz a ampliação ao sair dele. Não se trava o zoom com `maximum-scale`, que é de quem precisa dele. A regra está no `casca.css`, no bloco dos campos |
| Contadores de tempo (`.gravador__tempo`, `.conversa__contador`) | 14 px | São números a correr dentro de uma barra de controlos, e não texto de um cartão. A 13 dançavam ao lado de um botão de 14 |
| Etiquetas em caixa alta (`.o-overline`, e o que vai em caixa alta a 11: os cabeçalhos das tabelas e a data no título de um cartão, `.cartao__titulo-nota`) | 11 px | Regra de marca: 11 px, peso 600, tracking 0,09em. A data de "Próximo pagamento · até 8 Nov" desce ao tamanho das etiquetas porque o título do cartão também é caixa alta |
| Eixos e legendas de gráfico | 11 px | A lei dos gráficos do `CLAUDE.md`. Um rótulo de eixo a 14 deixa de ser régua |
| Pílulas de estado (`.o-badge`) | 12 px | Componente da biblioteca, com escala própria. A 14 muda a proporção da pílula |
| **Legenda de valor** (`.o-caption.legenda-de-valor`) | **12 px**, nos dois tamanhos | O pormenor colado a uma etiqueta de estado, a uma data ou a um número, que diz quando, há quanto tempo, quanto falta ou quanto soma: "há 28 dias" por baixo de "Em atraso", "faltam 25 dias" por baixo de uma data, "Entra a 1 Nov" por baixo de um nome, a data ao lado de "Paga", a hora ao lado do dia de um evento, "12 meses · 5 400 €" ao lado de um ano. Fica ao tamanho da etiqueta que acompanha: a 14 empatava com o valor que qualifica. **Não confundir** com a segunda linha que descreve um item ("Barreiro T4 · Marta Silva", "Recibo n.º … · emitido a …"), que é texto de apoio e fica no token. Decisão do Bruno a 6 de outubro de 2026 |
| **A hora, quem escreveu e a duração de um áudio, dentro de um balão do Grupo** (`.conversa__hora`, `.conversa__quem`, `.conversa__audio .o-audio__time`) | 12 px, nos dois tamanhos | São a legenda de valor do balão: dizem quando e quem, e não são a mensagem, que vai no token. Até 27 de outubro de 2026 a hora e a duração iam a 11, o tamanho das etiquetas em caixa alta |
| Título de pop-up (`.o-modal__title`) | 18 px | É o título do ecrã em que se está, e o único de cada folha |
| Cabeçalho de um ano, nas Rendas do residente (`.conta__ano-nome`) | 16 px | É o título de um grupo de meses, entre o título de cartão (14) e o da secção (18). Na gestão os anos dos pagamentos são separadores, e vão a 14 como os outros controlos |
| Destinos da gaveta do telemóvel (`.gaveta__item`) | 16 px | São o índice da app, em linhas de 48 píxeis com o ícone ao lado, e não um botão dentro de uma página. A 14 a gaveta ficava com ar a mais por dentro de cada linha |
| Números de destaque | **22 px, e é o tecto** | A temperatura, o montante do mês e os indicadores do Painel. São o conteúdo, não o apoio. **Nenhum número da app passa dos 22**, em nenhum dos dois lados: um número maior do que o título da secção compete com ele em vez de o servir. Até 6 de outubro de 2026 o montante das Rendas e do recibo ia a 28 |
| A pergunta da semana (`.widget-dia__pergunta .o-body-sm`) | 16 px | O único texto da app que se lê **sobre uma ilustração inteira**, e não sobre branco. A 14 desaparece contra o que tem atrás. É também o conteúdo daquele cartão e não o apoio dele. A regra está no `casca.css` com a razão ao lado, e a classe a mais é o que lhe dá peso para vencer a norma sem um `!important` |
| Legenda por baixo do nome no selector do Grupo (`.seletor__legenda`, até 6 de outubro de 2026 `.grupo__legenda`) | **10 px** | O único degrau abaixo da escala, e o único sítio onde existe. Não é para ler: é para desempatar dois nomes parecidos de relance, dentro de uma pílula de trinta e poucos píxeis. A 12 empatava em peso com o próprio nome. Sai por `--o-texto-micro`, declarado no `casca.css` — quem o quiser usar noutro sítio escreve primeiro a linha aqui |

Nenhuma destas usa `.o-caption` nem `.o-body-sm`, e é por isso que a norma não
lhes toca. Foi felicidade e não desenho — mas agora está escrito, e quem mexer
nelas sabe que sai da norma de propósito.

**A linha que separa as duas colunas**, e que estava por escrever até 24 de
setembro de 2026: **o conteúdo escala, o controlo não.** Um parágrafo, um rótulo
de rubrica, uma dica de campo, o subtítulo de uma página — tudo isso é conteúdo
e desce a 13 no telemóvel. Um botão, um segmento, uma etiqueta de estado é um
objecto com geometria própria e fica onde está. Foi esta a linha que resolveu
sete dúvidas de uma só vez e que evita a próxima.

## 4 · O que mudou a 24 de setembro de 2026

Um varrimento medido das onze páginas, nos dois tamanhos de ecrã, apanhou seis
sítios a escrever o tamanho à mão em vez de usarem o token de papel. Todos
passaram a `var(--o-texto-apoio)`:

| Onde | Escrevia | Porquê |
|---|---|---|
| `.conta__rubricas dt` e `dd` | 14 fixo | As rubricas do cartão de tinta. No telemóvel ficavam maiores do que o texto ao lado, dentro do mesmo cartão |
| `.consumos__linha dt` e `dd` | 14 fixo | A mesma relação rótulo/valor, noutro ecrã |
| `.residente__linha dt` | 14 fixo | E outra vez a mesma, no Status do Início |
| `.subtitulo` | 14 fixo | Sete dos oito usos são texto de apoio dentro de um cartão |
| `.arranque__rodape` | **13 fixo** | O único ao contrário: no computador ficava um degrau abaixo de tudo |
| `.comunidade__preparacao` | 14 fixo | Tinha argumento escrito — uma receita lê-se de pé — e não chegou: a instrução ao lado, lida nas mesmas condições, já ia a 13 |
| `.o-modal .o-body` | 16 (da biblioteca) | O parágrafo de um pop-up nascia maior do que o título a partir do telemóvel |
| `.o-dropzone__title` | 14 fixo | A dica logo abaixo já ia no token: duas linhas do mesmo bloco a dois tamanhos |

## 5 · O que mudou a 22 de outubro de 2026

O mapa da app (`scripts/mapa-da-app`) mediu todos os textos dos 97 ecrãs nos
dois tamanhos e encontrou quatro incoerências, todas da escala da biblioteca a
passar por baixo da norma:

| Onde | Escrevia | Passou a | Porquê |
|---|---|---|---|
| `.o-btn--sm` | 13 (da biblioteca) | 14 | 71 botões em 15 ecrãs da gestão ("Editar", "Copiar IBAN", "Acrescentar quarto") um degrau abaixo dos botões médios ao lado. A altura e o recuo do pequeno ficam os da biblioteca: muda só a letra |
| `.o-btn--lg` | 16 (da biblioteca) | 14 | Os botões das páginas de entrada e de alguns ecrãs do residente, um degrau acima dos campos de 14 por cima deles e dos botões médios das outras páginas |
| `.o-field__count`, o "opcional" ao fim de uma etiqueta | 11, em letra mono | o token, em Exo | Mais pequeno do que a etiqueta da mesma linha. É texto de apoio do campo, como a etiqueta e a dica |
| `.o-field__count`, o contador ("0/600") | 11, em letra mono | o token, em Exo | A mesma classe, ao fim da etiqueta do assunto e da descrição de uma ocorrência |

As regras estão no `casca.css`, no bloco dos componentes de formulário. O botão
de um cartão da comunidade (`.comunidade__accao`), que no telemóvel passa à
escala do pequeno, passou também a 14: continua em duas linhas.

## 6 · O que mudou a 27 de outubro de 2026

O Bruno pediu, a partir da análise do mapa, que a app ficasse coerente no
computador e no telemóvel. A app de hoje mediu-se outra vez, nos mesmos ecrãs e
nos dois tamanhos, agora com a classe de cada texto, e sobravam cinco sítios fora
da norma:

| Onde | Escrevia | Passou a | Porquê |
|---|---|---|---|
| A barra dos passos da reserva de um espaço (`.passos__nome`, `.passos__bola`, `.passos__nota`) | 12, e 11 no valor | o token | As outras duas barras, a dos pop-ups da gestão e a do formulário do convite, já seguiam o texto de apoio, cada uma com a sua regra. A regra passou para a barra, e as duas cópias saíram |
| O valor de cada mês nos Consumos do residente (`.conta__montante`, `.consumos__valor`) | 14, herdado do cartão | o token | Os valores à direita das outras listas (`.quartos__valor`, `.despesa__valor`, `.uso__hora`) descem a 13 no telemóvel; estes ficavam nos 14 |
| O valor de uma linha do Status do Início (`.residente__linha dd`) | 14, herdado do cartão | o token | "Quarto 3 · Barreiro T4" a 14 ao lado do rótulo "Quarto" a 13. É o par que o 24 de setembro acertou do lado do rótulo |
| A hora e a duração de um áudio num balão do Grupo (`.conversa__hora`, `.conversa__audio .o-audio__time`) | 11 | 12 | O 11 é só das etiquetas em caixa alta e dos gráficos. Ficam ao tamanho de quem escreveu, por cima do balão |
| Os parágrafos e as listas da política de privacidade (`.politica .o-body-sm`, `.politica__lista`) | 14 nos dois tamanhos | o token | O conteúdo escala: no telemóvel ficavam maiores do que a data por baixo do título, que já descia |

A maior parte do que o mapa marcava a rever **estava certo**, e era a medição que
não o sabia: os títulos de cartão que não são `h1` a `h4`, um `select` (campo, a 16
no telemóvel, e não botão), as linhas das listas da ficha da casa e os links de
secção (conteúdo, e não botão), os valores dos indicadores que são palavras ou
datas ("Cozinha", "2 Nov"), as escolhas em pílula e em cartão, e as datas em caixa
alta. A medição (`medirTextosNaPagina`, em `scripts/mapa-da-app/comum.mjs`) passou
a reconhecê-los pela classe, e guarda a classe de cada texto, para a próxima
análise dizer logo de que regra vem cada tamanho.

## Como verificar

Não se verifica a ler CSS, verifica-se a medir. Com a app a correr, na consola
do browser:

```js
const LEI = ['o-overline', 'coluna__eixo', 'grafico__legenda-item', 'o-badge'];
for (const c of document.querySelectorAll('.o-card, .o-modal')) {
  for (const el of c.querySelectorAll('*')) {
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const cls = typeof el.className === 'string' ? el.className : '';
    if (LEI.some((k) => cls.includes(k)) || cls.includes('nota')) continue;
    // O texto dentro de uma etiqueta é da etiqueta (a forma inteira e a curta
    // do `EtiquetaDoCartao` vivem em spans dentro da `.o-badge`).
    if (el.closest('.o-badge')) continue;
    const px = parseFloat(getComputedStyle(el).fontSize);
    if (px < 14) console.warn(px, cls, el.textContent.trim().slice(0, 30));
  }
}
```

A 375 px de largura o limiar é 13. O que aparecer no aviso ou é um caso novo a
corrigir, ou é uma excepção que tem de entrar na tabela acima.
