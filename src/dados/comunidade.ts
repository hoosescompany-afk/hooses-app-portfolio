import { diaDaSemanaCurto } from "../lib/formato";

/** O que faz do Início uma página de casa e não um extrato: tempo, pensamento
 *  do dia, o que há para fazer à volta e o que se pode cozinhar.
 *
 *  Os eventos são reais, colhidos do Viral Agenda. O tempo, o pensamento e as
 *  receitas ainda são de exemplo, e cada bloco diz, no sítio, por onde entra o
 *  serviço verdadeiro quando chegar. */

export type Tempo = {
  localidade: string;
  temperatura: number;
  descricao: string;
  humidade: number;
  vento: number;
  /** Nome no sprite de ícones. */
  icone: string;
};

export type Evento = {
  id: string;
  /** Concelho, que é como a fonte organiza a agenda: /pt/<distrito>/<concelho>. */
  concelho: string;
  /** Freguesia ou sítio, quando a fonte o diz. Vai para o cartão. */
  localidade: string;
  titulo: string;
  descricao: string;
  /** ISO com hora e fuso, tal como vem da fonte. */
  quando: string;
  local: string;
  /** Cartaz do evento, servido pelo CDN da fonte. */
  imagem?: string;
  /** Página do evento na fonte, para dar o crédito e o caminho. */
  fonte: string;
};

export type Receita = {
  id: string;
  nome: string;
  /** Uma linha, para o cartão. O resto vive na folha. */
  descricao: string;
  /** Fotografia do prato. Aqui é fotografia real e não o universo ilustrativo
   *  da marca: a lei "Madeira & Índigo" proíbe pigmento quente, e comida sem
   *  quente não apetece. As marionetas ficam para a marca. */
  imagem: string;
  minutosPreparacao: number;
  minutosTotal: number;
  dificuldade: "Fácil" | "Média" | "Difícil";
  doses: number;
  ingredientes: string[];
  passos: string[];
};

/* --- Tempo ----------------------------------------------------------------
   Por localidade. Quando for a sério: Open-Meteo serve previsão por
   coordenadas sem chave nem conta, o que evita guardar credenciais. Falta à
   Casa a latitude e a longitude. */
export const tempoPorLocalidade: Record<string, Tempo> = {
  Barreiro: { localidade: "Barreiro", temperatura: 32, descricao: "Céu limpo", humidade: 25, vento: 12, icone: "sun" },
  Lavradio: { localidade: "Lavradio", temperatura: 31, descricao: "Sol com algumas nuvens", humidade: 28, vento: 9, icone: "sun" },
  Seixal: { localidade: "Seixal", temperatura: 30, descricao: "Nublado", humidade: 34, vento: 15, icone: "moon" },
  /* Sem esta linha o Início da Moita perdia o cartão do dia inteiro, e com ele
     o Status, que vive lá dentro: uma localidade sem tempo não é uma casa sem
     tempo, é um dado de exemplo em falta. */
  Moita: { localidade: "Moita", temperatura: 31, descricao: "Céu limpo", humidade: 27, vento: 11, icone: "sun" },
};

/* --- Pergunta do dia -------------------------------------------------------
   Uma pergunta por dia, igual para toda a casa: é o que a torna conversa ao
   jantar em vez de mais um cartão. Sem linguagem de guru.

   **A ilustração é por pergunta e nunca da secção.** Uma imagem fixa estaria a
   ilustrar uma das doze e a mentir nas outras onze, e já esteve: durante meses
   onze perguntas caíram na mesa das duas chávenas, que só é verdade para a da
   conversa. Cada uma tem agora a sua, feita para o que ela pergunta.

   **Pergunta nova é imagem nova, e as duas coisas fazem-se juntas.** Não há
   imagem genérica para onde cair: acrescentar uma linha a esta lista sem
   ilustração deixa o cartão sem fundo, e é de propósito que assim seja. As
   ilustrações geram-se no universo Madeira & Índigo, em 16:9, e são cenas de
   objectos e de lugares: a pergunta é íntima, e o que a ilustra é o sítio onde
   ela se pensa e não alguém a pensá-la. */
export type Pergunta = { texto: string; imagem: string };

const PERGUNTAS: Pergunta[] = [
  { texto: "Qual é a memória mais feliz da sua infância?", imagem: "/marca/perguntas/infancia.webp" },
  { texto: "O que faria hoje se soubesse que ninguém ia julgar?", imagem: "/marca/perguntas/julgar.webp" },
  { texto: "De que conversa se lembra com mais gosto?", imagem: "/marca/perguntas/conversa.webp" },
  { texto: "O que mudou em si no último ano?", imagem: "/marca/perguntas/mudou.webp" },
  { texto: "Que pequena coisa lhe melhora sempre o dia?", imagem: "/marca/perguntas/pequena-coisa.webp" },
  { texto: "A quem devia um telefonema há demasiado tempo?", imagem: "/marca/perguntas/telefonema.webp" },
  { texto: "O que está a adiar por receio, e não por falta de tempo?", imagem: "/marca/perguntas/adiar.webp" },
  { texto: "Que lugar lhe dá sossego só de pensar nele?", imagem: "/marca/perguntas/sossego.webp" },
  { texto: "O que aprendeu esta semana sem dar por isso?", imagem: "/marca/perguntas/aprendeu.webp" },
  { texto: "Que hábito seu agradeceria ao seu eu de há cinco anos?", imagem: "/marca/perguntas/habito.webp" },
  { texto: "O que é que já não lhe custa e há uns anos custava?", imagem: "/marca/perguntas/ja-nao-custa.webp" },
  { texto: "Que decisão pequena mudou mais do que parecia na altura?", imagem: "/marca/perguntas/decisao.webp" },
];

/* --- A semana ------------------------------------------------------------
   A pergunta é semanal e muda à segunda-feira. Diária pedia doze perguntas
   novas por quinzena e ninguém as escreve a esse ritmo — e uma pergunta que se
   vê uma vez não chega a ser conversa na casa. Uma por semana dá tempo a que
   duas pessoas que não se cruzam no corredor vejam a mesma.

   A conta faz-se sobre a data local convertida a UTC de propósito: a mudança
   da hora acontece a um domingo de madrugada, e uma conta em milissegundos
   locais fazia a pergunta saltar nessa noite. */
const SEMANA_EM_MS = 7 * 86_400_000;
/** 5 de janeiro de 1970 foi uma segunda-feira, e é daqui que se contam. */
const PRIMEIRA_SEGUNDA = Date.UTC(1970, 0, 5);

/** A segunda-feira da semana a que um dia pertence, à meia-noite local. */
export function segundaDaSemana(hoje = new Date()) {
  const desdeSegunda = (hoje.getDay() + 6) % 7;
  return new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - desdeSegunda);
}

/** O domingo que fecha a mesma semana. */
export function domingoDaSemana(hoje = new Date()) {
  const s = segundaDaSemana(hoje);
  return new Date(s.getFullYear(), s.getMonth(), s.getDate() + 6);
}

/** A mesma semana dá sempre a mesma pergunta, e a casa toda vê a mesma. */
export function perguntaDaSemana(hoje = new Date()): Pergunta {
  const s = segundaDaSemana(hoje);
  const semanas = Math.round(
    (Date.UTC(s.getFullYear(), s.getMonth(), s.getDate()) - PRIMEIRA_SEGUNDA) / SEMANA_EM_MS,
  );
  return PERGUNTAS[((semanas % PERGUNTAS.length) + PERGUNTAS.length) % PERGUNTAS.length];
}

/* --- Eventos --------------------------------------------------------------- */
/* Colhidos de viralagenda.com/pt/setubal/barreiro a 22 de setembro de 2026.
   Ainda são um instantâneo escrito à mão: a recolha ao vivo precisa de um
   servidor, porque o CORS impede o browser de ler o HTML deles. Ver o adaptador
   em viralagenda.ts, que já sabe fazer a leitura quando houver onde correr. */
export const eventos: Evento[] = [
  {
    id: "1841773", concelho: "Barreiro", localidade: "Barreiro",
    titulo: "Quando menos se espera",
    descricao: "Comédia a 24 e 25 de Setembro, às nove. Quando menos se espera, tudo pode acontecer.",
    quando: "2026-09-24T21:00:00+01:00",
    local: "Auditório Municipal Augusto Cabrita",
    imagem: "https://cdn.viralagenda.com/images/events/ext/1841773-1def28c33d6bddd5a8f73fd4fd125f9e-r.jpeg",
    fonte: "https://www.viralagenda.com/pt/events/1841773/quando-menos-se-espera",
  },
  {
    id: "1841264", concelho: "Barreiro", localidade: "Lavradio",
    titulo: "Introdução à permacultura",
    descricao: "Quatro horas de oficina prática sobre desenhar espaços produtivos e resilientes.",
    quando: "2026-09-26T09:00:00+01:00",
    local: "Coletivo Fuso",
    imagem: "https://cdn.viralagenda.com/images/events/b69d6a1f60be51a9e4b1861b9b54f250-large.png",
    fonte: "https://www.viralagenda.com/pt/events/1841264/introducao-a-permacultura",
  },
  {
    id: "1846443", concelho: "Barreiro", localidade: "Barreiro",
    titulo: "Desenho de modelo ao vivo",
    descricao: "Sessão do Barreiro Drawing Club, das duas e meia às quatro e meia, no átrio.",
    quando: "2026-09-26T14:00:00+01:00",
    local: "ESTB, Escola Superior de Tecnologia do Barreiro",
    imagem: "https://cdn.viralagenda.com/images/events/60406e6137cee2ede94dd78995f3baeb-large.png",
    fonte: "https://www.viralagenda.com/pt/events/1846443/sessao-de-desenho-de-modelo-ao-vivo-26-de-setembro-das-14-00-as-16-30-barreiro-drawing-club",
  },
  {
    id: "1851770", concelho: "Barreiro", localidade: "Barreiro",
    titulo: "PADA 59: exposição e ateliês abertos",
    descricao: "A galeria do Parque Industrial abre o portão para mostrar o mês de residência.",
    quando: "2026-09-26T18:00:00+01:00",
    local: "PADA Studios",
    imagem: "https://cdn.viralagenda.com/images/events/2a1472c7c951983bd1ed3659719b4b28-large.png",
    fonte: "https://www.viralagenda.com/pt/events/1851770/pada-59-exhibition-open-studios",
  },
  {
    id: "1851987", concelho: "Barreiro", localidade: "Barreiro",
    titulo: "Memórias da Rua Aguiar",
    descricao: "Exposição sobre a coluna vertebral do Barreiro antigo, até 27 de Setembro.",
    quando: "2026-09-27T10:00:00+01:00",
    local: "Escola Conde Ferreira",
    imagem: "https://cdn.viralagenda.com/images/events/ext/1851987-d6aa577b50982d205cdbe0202b353898-r.jpeg",
    fonte: "https://www.viralagenda.com/pt/events/1851987/exposicao-memorias-da-rua-aguiar-coluna-vertebral-do-barreiro-antigo",
  },
  {
    id: "1775220", concelho: "Barreiro", localidade: "Barreiro",
    titulo: "OUT.FEST 2026",
    descricao: "O vigésimo segundo OUT.FEST, de 1 a 4 de Outubro, pelos espaços da cidade.",
    quando: "2026-10-01T00:00:00+01:00",
    local: "Vários espaços do Barreiro",
    imagem: "https://cdn.viralagenda.com/images/events/ext/1775220-f08ea648ce83bc520e145ae2dc2d94cc-r.jpeg",
    fonte: "https://www.viralagenda.com/pt/events/1775220/out-fest-2026",
  },
  {
    id: "1840793", concelho: "Barreiro", localidade: "Barreiro",
    titulo: "O essencial do feng shui",
    descricao: "Oficina sobre pequenos ajustes em casa e o que eles mudam em quem lá vive.",
    quando: "2026-10-18T15:00:00+01:00",
    local: "Espaço MatYou",
    imagem: "https://cdn.viralagenda.com/images/events/3d9d262f1e6eebd41b79f5732922f952-large.jpg",
    fonte: "https://www.viralagenda.com/pt/events/1840793/essencial-do-feng-shui",
  },
  {
    id: "1783216", concelho: "Barreiro", localidade: "Barreiro",
    titulo: "A minha, a tua, a nossa Constituição",
    descricao: "Cinquenta anos da Constituição, pela sua força histórica e pela atualidade.",
    quando: "2026-11-07T17:00:00+00:00",
    local: "Espaço Memória, CGTP-IN",
    imagem: "https://cdn.viralagenda.com/images/events/ext/1783216-c7efd00cc0bd100eb9e0b7b5062dc275-r.jpeg",
    fonte: "https://www.viralagenda.com/pt/events/1783216/a-minha-a-tua-a-nossa-constituicao-da-republica-portuguesa",
  },
  {
    id: "1853618", concelho: "Seixal", localidade: "Seixal",
    titulo: "Terra Nossa",
    descricao: "O programa da SIC grava no Seixal, com histórias da terra e de quem cá vive.",
    quando: "2026-09-23T21:00:00+01:00",
    local: "Fórum Cultural do Seixal",
    imagem: "https://cdn.viralagenda.com/images/events/ext/1853618-2678de0e6f88575f5b611b594cb8f960-r.jpeg",
    fonte: "https://www.viralagenda.com/pt/events/1853618/terra-nossa-seixal",
  },
];

/** Por concelho, que é a unidade da fonte: /pt/setubal/barreiro dá 29 eventos,
 *  chega e sobra para a secção. A freguesia aparece no cartão. */
export const eventosDe = (concelho: string, hoje = new Date()) =>
  eventos
    .filter((e) => e.concelho === concelho && new Date(e.quando) >= hoje)
    .sort((a, b) => a.quando.localeCompare(b.quando));

/* --- Receitas --------------------------------------------------------------
   Práticas, de tacho só, para quem partilha cozinha e tem uma hora de reserva.
   Quando for a sério: uma lista gerida pela Hooses, ou um serviço de receitas. */
export const receitas: Receita[] = [
  {
    id: "rc1", imagem: "/receitas/rc1.webp", nome: "Massada de atum",
    descricao: "De tacho só, com o que costuma haver na despensa.", minutosPreparacao: 5, minutosTotal: 15,
    dificuldade: "Fácil", doses: 2,
    ingredientes: [
      "200 g de massa curta", "2 latas de atum ao natural", "1 cebola",
      "2 dentes de alho", "1 lata de tomate pelado", "Azeite, sal e louro",
    ],
    passos: [
      "Refogue a cebola e o alho picados no azeite até amolecerem.",
      "Junte o tomate e o louro, e deixe apurar cinco minutos.",
      "Acrescente meio litro de água a ferver e a massa, e cozinhe o tempo do pacote.",
      "Fora do lume, envolva o atum escorrido e prove o sal.",
    ],
  },
  {
    id: "rc2", imagem: "/receitas/rc2.webp", nome: "Arroz de feijão com ovo escalfado",
    descricao: "Barato, enche, e o ovo faz o molho.", minutosPreparacao: 10, minutosTotal: 30,
    dificuldade: "Fácil", doses: 2,
    ingredientes: [
      "1 chávena de arroz agulha", "1 lata de feijão encarnado", "1 cebola",
      "2 dentes de alho", "2 ovos", "Azeite, sal e coentros",
    ],
    passos: [
      "Refogue a cebola e o alho, junte o feijão escorrido e deixe tomar gosto.",
      "Adicione o arroz e duas chávenas e meia de água a ferver.",
      "Cozinhe quinze minutos em lume brando, tapado.",
      "Escalfe os ovos à parte em água com um fio de vinagre e sirva por cima.",
    ],
  },
  {
    id: "rc3", imagem: "/receitas/rc3.webp", nome: "Lombinhos de porco com ananás",
    descricao: "O mel carameliza e o ananás corta a gordura.", minutosPreparacao: 15, minutosTotal: 40,
    dificuldade: "Média", doses: 2,
    ingredientes: [
      "400 g de lombinho de porco", "4 rodelas de ananás", "1 colher de sopa de mel",
      "1 colher de sopa de mostarda", "Batatas pequenas", "Azeite, sal e pimenta",
    ],
    passos: [
      "Tempere a carne com sal, pimenta e mostarda, e deixe repousar dez minutos.",
      "Coza as batatas com pele em água temperada.",
      "Aloure os lombinhos numa frigideira bem quente, de todos os lados.",
      "Junte o ananás e o mel, baixe o lume e deixe caramelizar cinco minutos.",
    ],
  },
  {
    id: "rc4", imagem: "/receitas/rc4.webp", nome: "Sopa de grão com espinafres",
    descricao: "Rende quatro e aquece o que sobrar melhor do que no primeiro dia.", minutosPreparacao: 10, minutosTotal: 25,
    dificuldade: "Fácil", doses: 4,
    ingredientes: [
      "1 frasco de grão cozido", "2 mãos-cheias de espinafres", "1 batata",
      "1 cebola", "2 dentes de alho", "Azeite, sal e um fio de vinagre",
    ],
    passos: [
      "Refogue a cebola e o alho, junte a batata aos cubos e cubra com água.",
      "Deixe cozer quinze minutos e triture metade, para a sopa ficar encorpada.",
      "Junte o grão escorrido e deixe levantar fervura.",
      "Fora do lume, envolva os espinafres e acabe com azeite cru.",
    ],
  },
  {
    id: "rc5", imagem: "/receitas/rc5.webp", nome: "Bifanas no tacho",
    descricao: "Meia hora de tacho e um pão que vale a refeição toda.", minutosPreparacao: 10, minutosTotal: 35,
    dificuldade: "Fácil", doses: 3,
    ingredientes: [
      "6 bifanas de porco", "4 dentes de alho", "1 folha de louro",
      "1 dl de vinho branco", "Massa de pimentão", "Azeite, sal e pão",
    ],
    passos: [
      "Barre as bifanas com massa de pimentão e alho esmagado, e deixe meia hora se puder.",
      "Aqueça o azeite com o louro e sele a carne trinta segundos de cada lado.",
      "Junte o vinho, tape e deixe apurar quinze minutos em lume brando.",
      "Sirva no pão, com o molho do tacho por cima.",
    ],
  },
  {
    id: "rc6", imagem: "/receitas/rc6.webp", nome: "Grelhado de legumes com ovo",
    descricao: "Uma grelha, tudo de seguida, e louça quase nenhuma.", minutosPreparacao: 10, minutosTotal: 30,
    dificuldade: "Fácil", doses: 2,
    ingredientes: [
      "1 courgette", "1 beringela", "1 cebola roxa", "2 ovos",
      "Pão de véspera", "Azeite, orégãos e sal grosso",
    ],
    passos: [
      "Corte os legumes em rodelas grossas e tempere com azeite, sal e orégãos.",
      "Grelhe de ambos os lados até marcarem, sem os mexer muito.",
      "Torre o pão na mesma grelha, para apanhar o gosto.",
      "Estrele os ovos e sirva por cima dos legumes.",
    ],
  },
  {
    id: "rc7", imagem: "/receitas/rc7.webp", nome: "Frango assado com limão",
    descricao: "Uma assadeira, quarenta minutos de forno, e sobra para o dia seguinte.", minutosPreparacao: 10, minutosTotal: 55,
    dificuldade: "Fácil", doses: 4,
    ingredientes: [
      "1 frango em pedaços", "2 limões", "6 batatas pequenas",
      "4 dentes de alho", "1 raminho de alecrim", "Azeite, sal e pimenta",
    ],
    passos: [
      "Tempere o frango com sumo de um limão, alho esmagado, sal e pimenta.",
      "Disponha na assadeira com as batatas em metades e o segundo limão às rodelas.",
      "Regue com azeite e leve ao forno a 200 graus, quarenta minutos.",
      "A meio, vire os pedaços e regue com o molho que se formou.",
    ],
  },
];

/** As sete sugestões da semana, uma por dia.
 *
 *  O conjunto acima É a semana: são sete e não mais, e renovam-se quando forem
 *  substituídas, não por rotação. Quando a geração for a sério, um trabalho ao
 *  domingo de manhã produz sete pratos novos e reescreve a lista; até lá estes
 *  são os de exemplo.
 *
 *  `semanaDe` existe para esse trabalho saber se o que está guardado ainda é
 *  desta semana: a semana vira à meia-noite de domingo. */

/** Domingos inteiros decorridos desde a época. Vira à meia-noite de domingo. */
export function semanaDe(hoje = new Date()) {
  const domingo = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - hoje.getDay());
  return Math.floor(domingo.getTime() / 604_800_000);
}

export type SugestaoDoDia = { receita: Receita; dia: string; eHoje: boolean };

export function receitasDaSemana(hoje = new Date()): SugestaoDoDia[] {
  /* O domingo da semana corrente, para dar nome a cada um dos sete dias sem
     ter aqui uma segunda lista de dias: os nomes vivem no formato.ts. */
  const domingo = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - hoje.getDay());
  return receitas.slice(0, 7).map((receita, i) => {
    const dia = new Date(domingo.getFullYear(), domingo.getMonth(), domingo.getDate() + i);
    return { receita, dia: diaDaSemanaCurto(dia), eHoje: i === hoje.getDay() };
  });
}
