/** Os destinos de cada papel. O gestor trabalha em largura, muitas casas e
 *  muitas unidades; o residente em profundidade, uma unidade e um contrato. */
export type Destino = { para: string; nome: string; icone: string };

/** O Hoob, o backoffice da Hooses (caderno docs/cadernos/2026-12-17-hoob.md). */
export const NAV_HOOB: Destino[] = [{ para: "/hoob", nome: "Contactos", icone: "users" }, { para: "/hoob/visitas", nome: "Visitas ao site", icone: "chart" }];

/* Onze destinos. Acrescentar destinos é o caminho fácil e quase sempre o
   errado (ver o residente, mais abaixo), e os últimos a entrar tiveram de o
   justificar.

   **A ordem é a do trabalho**: o Painel; as coisas que se gerem — as casas, os
   quartos, as pessoas, os contratos —; o que se faz no dia a dia — a
   manutenção, as despesas —; e, no fim, as duas páginas de análise juntas, a
   Utilização e os Relatórios (pedido do Bruno a 12 de outubro de 2026: "a página
   de utilização deve aparecer antes da página de relatórios, uma vez que são
   ambas páginas mais analíticas").

   Os **contratos** entraram a 6 de outubro de 2026, a seguir aos Inquilinos.
   O contrato é o centro do modelo — liga a pessoa à unidade e a unidade à
   casa — e é o único sítio do dinheiro e dos papéis: os pagamentos, os
   recibos e os documentos penduram-se nele, e não na pessoa nem no quarto.
   Casas, Quartos e Inquilinos continuam a ser portas para o mesmo conjunto,
   cada uma pelo seu objeto, e levam ao contrato quando é preciso pormenor;
   mas as perguntas que são só dele — que contratos estão a terminar sem
   renovação, que cauções estão por devolver, quem começa a seguir — não
   tinham onde se fazer, e cada uma pedia que se percorresse pessoa a pessoa.

   As **definições** entraram a 12 de outubro de 2026, com os modelos de cada
   organização. O que é da organização e vale para todas as casas — os modelos
   de contrato e do regulamento, o recheio-tipo e o tarifário — não tinha onde
   viver: posto numa casa, mudava-se numa e valia em todas sem o dizer. **Não é
   um destino deste menu**, desde o mesmo dia: vive só no menu da conta, no
   canto de cima, junto ao "Ver a app como" — que é onde se procura o que se
   configura uma vez e se deixa —, pedido do Bruno ("as definições não devem
   estar visíveis no menu, apenas no canto superior direito").

   A **utilização** substituiu as Reservas a 12 de outubro de 2026: um
   calendário das marcações dizia quem marcou o quê, que não é a pergunta de
   quem gere; a de quem gere é como cada casa usa os espaços e o que gasta.

   As **despesas** entraram no mesmo dia, como destino próprio, porque o Bruno
   as pediu como o sítio central — "uma página para centralizar as despesas" —
   e porque nenhuma página de uma casa ou de uma ocorrência responde a "quanto
   se gastou este mês, e em quê". Ficam a seguir à Manutenção, de onde nasce o
   custo de uma ocorrência.

   As **receitas** entraram no mesmo dia, logo a seguir às Despesas, pedidas
   pelo Bruno ("adiciona a página de receitas logo seguida das despesas"): é o
   par delas — o que entra, mês a mês —, e é lá que se marca a excepção à regra
   de que as rendas se pagam até ao dia 8, e se regista o destino das cauções.

   As **mensagens** entraram a 27 de outubro de 2026, com a caixa de entrada
   (caderno `docs/cadernos/2026-10-15-caixa-de-entrada.md`, pergunta 1): os
   residentes já escreviam à gestão, e nenhuma página respondia a "quem está à
   espera de uma resposta minha, em todas as casas". O Painel e o sino apontam
   para lá, mas uma conversa não cabe em nenhum deles. Ficam logo antes da
   Manutenção, porque as duas são o que os residentes levantam, e muitas
   ocorrências começam por uma mensagem; antes, e não depois, para não partir o
   par Manutenção e Despesas. */
export const NAV_GESTOR: Destino[] = [
  { para: "/", nome: "Painel", icone: "home" },
  { para: "/casas", nome: "Casas", icone: "building" },
  { para: "/quartos", nome: "Quartos", icone: "bed" },
  { para: "/interessados", nome: "Interessados", icone: "userPlus" },
  { para: "/inquilinos", nome: "Inquilinos", icone: "users" },
  { para: "/contratos", nome: "Contratos", icone: "contract" },
  { para: "/mensagens", nome: "Mensagens", icone: "chat" },
  { para: "/manutencao", nome: "Manutenção", icone: "wrench" },
  { para: "/despesas", nome: "Despesas", icone: "receipt" },
  { para: "/receitas", nome: "Receitas", icone: "euro" },
  { para: "/utilizacao", nome: "Utilização", icone: "trendingUp" },
  { para: "/relatorios", nome: "Relatórios", icone: "chart" },
];

/* Dez destinos. O princípio mantém-se — acrescentar destinos é o caminho fácil
   e quase sempre o errado — e cada um dos três últimos teve de o justificar.

   Os **consumos** são a única rubrica do contrato com acerto de contas, ou seja
   a única em que se paga um valor que não estava no que se assinou, e trazem
   artefactos que mais nada aqui tem: facturas, que se abrem e se leem.

   As **instruções** estiveram prometidas aos Documentos, e estava errado. Um
   documento prova e uma instrução ensina: o contrato lê-se uma vez e guarda-se,
   um vídeo da máquina de lavar abre-se de pé à frente dela, com pressa. São
   dois momentos diferentes do dia e duas maneiras diferentes de procurar.

   A **utilização** nasceu como sub-rota das Reservas, por este mesmo princípio:
   consulta-se a propósito de marcar, e o momento parecia ser o mesmo. Estava
   errado por uma razão simples — escondida lá dentro, não se encontrava. Uma
   página que responde a "a que horas é que a cozinha está livre" não se descobre
   por acaso a meio de uma lista de marcações; ou está na gaveta ou não existe.

   Os **acessos** são o único ecrã da app que se abre à pressa e de pé à frente
   de uma fechadura, e o único que se protege de si próprio — códigos tapados,
   sem cópia, a tapar-se sozinhos. Enterrado dentro de outra página, era
   procurado com a porta fechada nas costas.

   O resto continua a caber: avisos da casa no Painel inicial, recibos nas
   Rendas. */
export const NAV_RESIDENTE: Destino[] = [
  { para: "/residente", nome: "Painel inicial", icone: "home" },
  { para: "/residente/reservas", nome: "Reservas", icone: "calendarCheck" },
  { para: "/residente/ocorrencias", nome: "Ocorrências", icone: "flag" },
  { para: "/residente/instrucoes", nome: "Instruções", icone: "book" },
  { para: "/residente/rendas", nome: "Rendas", icone: "euro" },
  { para: "/residente/consumos", nome: "Consumos", icone: "zap" },
  { para: "/residente/utilizacao", nome: "Utilização", icone: "chart" },
  { para: "/residente/acessos", nome: "Acessos", icone: "key" },
  { para: "/residente/grupo", nome: "Grupo", icone: "chat" },
  { para: "/residente/documentos", nome: "Documentos", icone: "contract" },
];

/** O que o menu precisa de saber da casa de quem vê, e nada mais. É um pedaço
 *  do que `useResidente` devolve, escrito à parte para a navegação não depender
 *  da camada inteira — e para se poder provar sem React. */
export type CasaDoResidente = {
  /** Os espaços comuns reserváveis da casa. */
  zonas: readonly unknown[];
  /** Se a água e a luz passam pela gestão, com provisão, facturas e acerto. */
  pagaConsumos: boolean;
};

/** O menu do residente, cortado pelo que a casa dele tem.
 *
 *  **Decide-se pelo que existe, e não pelo tipo da unidade.** Um destino só
 *  aparece se do outro lado houver alguma coisa:
 *    Reservas e Utilização  há espaços comuns que se reservam;
 *    Consumos               a água e a luz passam pela gestão.
 *  Uma casa inteira com a água e a luz em nome de quem a arrenda não tem
 *  nenhuma das três, e fica sem os três destinos sem que a palavra "casa
 *  inteira" apareça aqui.
 *
 *  A Utilização anda com as Reservas, e não com os Consumos, embora mostre os
 *  dois. Sem espaços comuns a página pára logo no estado vazio, antes do
 *  gráfico do ano, e um destino que leva sempre a "esta casa ainda não tem
 *  espaços comuns" é uma porta que dá para uma parede. Pela mesma regra, uma
 *  casa por quartos sem nenhum espaço que se reserve fica sem as duas, e
 *  ganha-as no dia em que a gestão marcar um como reservável. Não perde nada
 *  com isso: as duas páginas só lhe mostravam o vazio. Uma sala ou um estendal
 *  que não se reservam não as abrem — não há lá nada para marcar nem procura
 *  para medir —, e é por isso que o corte lê `zonas` e não os espaços todos.
 *  Nas casas por quartos destes dados não acontece: o Barreiro, o Lavradio e o
 *  Seixal têm todos espaços que se reservam (os dois últimos desde a obra do
 *  regulamento, que lhes registou os espaços comuns).
 *
 *  O resto fica sempre: Painel inicial, Ocorrências, Instruções, Rendas,
 *  Acessos, Grupo e Documentos são de toda a gente que tem contrato. Numa casa
 *  inteira, o Grupo é a conversa dos titulares com a gestão.
 *
 *  As páginas cortadas continuam a responder a quem lá chegar pelo endereço:
 *  isto tira o caminho, não a porta. Sem casa (`null`), o menu vai inteiro, que
 *  é o que acontecia antes de haver corte. */
export function destinosDoResidente(casa: CasaDoResidente | null): Destino[] {
  if (!casa) return NAV_RESIDENTE;
  const temEspacosComuns = casa.zonas.length > 0;
  const fora = new Set<string>([
    ...(temEspacosComuns ? [] : ["/residente/reservas", "/residente/utilizacao"]),
    ...(casa.pagaConsumos ? [] : ["/residente/consumos"]),
  ]);
  return NAV_RESIDENTE.filter((d) => !fora.has(d.para));
}
