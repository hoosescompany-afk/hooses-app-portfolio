import { Suspense, lazy } from "react";
import type { ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes, useParams } from "react-router-dom";
import { ProvedorDeSessao } from "./auth/sessao";
import { Guarda, SoVisitantes } from "./auth/Guarda";
import { Casca, CascaDoResidente } from "./app/Casca";
import { NAV_GESTOR, NAV_HOOB } from "./app/navegacao";
import { Entrar } from "./paginas/Entrar";
import { RecuperarPalavraPasse } from "./paginas/RecuperarPalavraPasse";
import { NovaPalavraPasse } from "./paginas/NovaPalavraPasse";
import { CriarConta } from "./paginas/CriarConta";
import { ConcluirRegisto } from "./paginas/ConcluirRegisto";
import { Painel } from "./paginas/Painel";
import { Casas } from "./paginas/Casas";
import { FichaDaCasa } from "./paginas/FichaDaCasa";
import { Quartos } from "./paginas/Quartos";
import { Inquilinos } from "./paginas/Inquilinos";
import { Interessados } from "./paginas/Interessados";
import { FichaDoInquilino } from "./paginas/FichaDoInquilino";
import { FichaDaEmpresa } from "./paginas/FichaDaEmpresa";
import { Contratos } from "./paginas/Contratos";
import { fichaDoContrato, fichaDoRascunho } from "./gestao/contratos";
import { Utilizacao as UtilizacaoDaGestao } from "./paginas/Utilizacao";
import { Manutencao } from "./paginas/Manutencao";
import { Mensagens } from "./paginas/Mensagens";
import { Despesas } from "./paginas/Despesas";
import { Receitas } from "./paginas/Receitas";
import { Relatorios } from "./paginas/Relatorios";
import { Inicio as InicioResidente } from "./paginas/residente/Inicio";
import { Reservas as ReservasResidente } from "./paginas/residente/Reservas";
import { Ocorrencias } from "./paginas/residente/Ocorrencias";
import { Rendas } from "./paginas/residente/Rendas";
import { Consumos } from "./paginas/residente/Consumos";
import { Acessos } from "./paginas/residente/Acessos";
import { Grupo } from "./paginas/residente/Grupo";
import { Utilizacao } from "./paginas/residente/Utilizacao";
import { Instrucoes } from "./paginas/residente/Instrucoes";
import { Documentos } from "./paginas/residente/Documentos";

/* As páginas que carregam à parte. A ficha do contrato e a do rascunho lêem o
   documento do contrato para contar o que lhe falta, e o documento traz
   consigo os quatro modelos inteiros (uns 200 KB de texto); as Definições
   também, porque verificam os modelos próprios contra as marcas e mostram a
   lista delas; o formulário do convite e o regulamento de uma casa são as
   páginas de quem não tem conta, e abrem-se num telemóvel que não precisa do
   resto da app. Carregados com o resto, pesavam em todas as entradas. O PDF —
   a biblioteca, a letra e os modelos — vai ainda mais à parte, e só quando
   alguém o pede (`contratacao/pdf`), e a leitura do Word também, só quando se
   carrega um (`modelos/word.ts`). */
const FichaDoContrato = lazy(() => import("./paginas/FichaDoContrato").then((m) => ({ default: m.FichaDoContrato })));
const FichaDoRascunho = lazy(() => import("./paginas/FichaDoRascunho").then((m) => ({ default: m.FichaDoRascunho })));
const Definicoes = lazy(() => import("./paginas/Definicoes").then((m) => ({ default: m.Definicoes })));
const Convite = lazy(() => import("./paginas/Convite").then((m) => ({ default: m.Convite })));
const Acesso = lazy(() => import("./paginas/Acesso").then((m) => ({ default: m.Acesso })));
const Regulamento = lazy(() => import("./paginas/Regulamento").then((m) => ({ default: m.Regulamento })));
const Privacidade = lazy(() => import("./paginas/Privacidade").then((m) => ({ default: m.Privacidade })));
const Termos = lazy(() => import("./paginas/Termos").then((m) => ({ default: m.Termos })));
const Empresa = lazy(() => import("./paginas/Empresa").then((m) => ({ default: m.Empresa })));
const Interesse = lazy(() => import("./paginas/Interesse").then((m) => ({ default: m.Interesse })));
const ConfirmarInteresse = lazy(() => import("./paginas/Interesse").then((m) => ({ default: m.ConfirmarInteresse })));
const SairDoInteresse = lazy(() => import("./paginas/Interesse").then((m) => ({ default: m.SairDoInteresse })));

/* O Hoob, o backoffice da Hooses: só a administração o abre, e mais ninguém o carrega. */
const Hoob = lazy(() => import("./hoob/Hoob").then((m) => ({ default: m.Hoob })));
const VisitasDoHoob = lazy(() => import("./hoob/Visitas").then((m) => ({ default: m.Visitas })));
const SairDoHoob = lazy(() => import("./hoob/Sair").then((m) => ({ default: m.SairDoHoob })));

/* Enquanto o pedaço chega não se mostra nada: localmente é um instante, e a
   atmosfera do fundo já lá está. */
const aParte = (pagina: ReactNode) => <Suspense fallback={null}>{pagina}</Suspense>;

/** O endereço antigo do documento de um contrato, que a 11 de outubro de 2026
 *  deixou de ser página: o documento é o PDF, e abre-se da ficha (caderno
 *  `docs/cadernos/2026-10-07-documento-em-pdf.md`). Uma ligação guardada de
 *  antes leva à ficha respetiva, por cima da entrada do histórico, em vez de
 *  dar "não encontrado"; a ficha de um rascunho já assinado leva, por sua vez,
 *  à do contrato que dele saiu. */
function DoDocumentoParaAFicha({ de }: { de: "contrato" | "rascunho" }) {
  const { id = "" } = useParams();
  return <Navigate to={de === "rascunho" ? fichaDoRascunho(id) : fichaDoContrato(id)} replace />;
}

const GESTAO = ["superadmin", "proprietario", "gestor"] as const;

export default function App() {
  return (
    <BrowserRouter>
      <ProvedorDeSessao>
        <Routes>
          {/* Arranque: quem já entrou é devolvido ao início do seu papel. */}
          <Route element={<SoVisitantes />}>
            <Route path="/entrar" element={<Entrar />} />
            <Route path="/criar-conta" element={<CriarConta />} />
            <Route path="/recuperar" element={<RecuperarPalavraPasse />} />
          </Route>

          {/* Onde a ligação do email de "Esqueci-me da palavra-passe" leva: com a
              sessão que a ligação abriu, e por isso fora do arranque, que
              mandava quem tem sessão para o início. */}
          <Route path="/nova-palavra-passe" element={<NovaPalavraPasse />} />

          {/* Onde a ligação do "Criar conta" leva: a palavra-passe e a organização
              escolhem-se com a sessão que ela abriu, e por isso também fora do
              arranque. */}
          <Route path="/criar-conta/continuar" element={<ConcluirRegisto />} />

          {/* O formulário de um convite: fora da área autenticada, porque quem
              o abre ainda não tem conta, e fora do arranque, porque um gestor
              com sessão também o pode abrir para ver o que o inquilino vê. O
              token é a única chave (`contratacao/vistaDoConvite.ts`). */}
          <Route path="/convite/:token" element={aParte(<Convite />)} />

          {/* O convite para a app, que a gestão manda da ficha do inquilino a quem
              não veio por um convite da contratação: fora das guardas, porque quem
              o abre ainda não tem conta, ou tem uma sem casa. O token é a única
              chave (`acesso/vista.ts`). */}
          <Route path="/acesso/:token" element={aParte(<Acesso />)} />

          {/* A ligação dos dados de uma empresa que arrenda, que a gestão manda a
              quem trata do arrendamento nela: fora das guardas, como o convite. O
              token é a única chave (`empresas/vistaDaEmpresa.ts`). */}
          <Route path="/empresa/:token" element={aParte(<Empresa />)} />
          {/* O formulário de interesse de cada organização, a confirmação pelo email e a saída: sem conta, como o
              regulamento. A chave é a da ligação (interessados/vistaPublica.ts). */}
          <Route path="/interesse/confirmar/:token" element={aParte(<ConfirmarInteresse />)} />
          <Route path="/interesse/sair/:token" element={aParte(<SairDoInteresse />)} />
          <Route path="/interesse/:chave" element={aParte(<Interesse />)} />

          {/* O regulamento de uma casa, pela ligação que os Documentos dos dois
              lados copiam e partilham: fora da área autenticada, porque é para
              quem o precise de ler — um futuro inquilino, quem faz a limpeza,
              um técnico —, e fora do arranque, porque quem tem sessão também
              o abre. A chave é a única porta, e não é o id da casa
              (`Casa.chaveDoRegulamento`). */}
          <Route path="/regulamento/:chave" element={aParte(<Regulamento />)} />

          {/* A política de privacidade, que se lê sem conta: a do "Criar conta" e
              a que a Google pede para o "Continuar com Google" (fase 6). */}
          <Route path="/privacidade" element={aParte(<Privacidade />)} />
          {/* Os termos de utilização, que o "Criar conta" pede para aceitar (23 Nov 2026). */}
          <Route path="/termos" element={aParte(<Termos />)} />

          {/* O Hoob (caderno docs/cadernos/2026-12-17-hoob.md): o backoffice da Hooses, só para o super admin. A saída dos
              envios abre sem conta; o exemplo, com pessoas inventadas, só existe no servidor de desenvolvimento. */}
          <Route path="/hoob/sair/:token" element={aParte(<SairDoHoob />)} />
          {import.meta.env.DEV && (
            <Route element={<Casca destinos={NAV_HOOB} inicio="/hoob" nome="Hoob" />}>
              <Route path="/hoob/exemplo" element={aParte(<Hoob />)} />
              <Route path="/hoob/exemplo/visitas" element={aParte(<VisitasDoHoob />)} />
            </Route>
          )}
          <Route element={<Guarda papeis={["superadmin"]} />}>
            <Route element={<Casca destinos={NAV_HOOB} inicio="/hoob" nome="Hoob" />}>
              <Route path="/hoob" element={aParte(<Hoob />)} />
              <Route path="/hoob/visitas" element={aParte(<VisitasDoHoob />)} />
            </Route>
          </Route>

          {/* Residente. Fica debaixo de /residente para que /reservas de um
              lado e do outro não signifiquem a mesma coisa. As rotas são as
              mesmas para todos; o menu é que se corta pela casa de quem vê. */}
          <Route element={<Guarda papeis={["inquilino"]} />}>
            <Route element={<CascaDoResidente />}>
              <Route path="/residente" element={<InicioResidente />} />
              <Route path="/residente/reservas" element={<ReservasResidente />} />
              <Route path="/residente/utilizacao" element={<Utilizacao />} />
              <Route path="/residente/acessos" element={<Acessos />} />
              <Route path="/residente/grupo" element={<Grupo />} />
              <Route path="/residente/ocorrencias" element={<Ocorrencias />} />
              <Route path="/residente/rendas" element={<Rendas />} />
              <Route path="/residente/consumos" element={<Consumos />} />
              <Route path="/residente/instrucoes" element={<Instrucoes />} />
              {/* A mesma página, com uma instrução aberta. É o que se
                  manda a alguém. */}
              <Route path="/residente/instrucoes/:id" element={<Instrucoes />} />
              <Route path="/residente/documentos" element={<Documentos />} />
            </Route>
          </Route>

          {/* Gestão. */}
          <Route element={<Guarda papeis={[...GESTAO]} />}>
            <Route element={<Casca destinos={NAV_GESTOR} inicio="/" />}>
              <Route index element={<Painel />} />
              <Route path="casas" element={<Casas />} />
              {/* A casa é página própria, como a pessoa e o contrato: junta
                  numa ficha longa os donos, a conta, os papéis, os quartos e o
                  que lá se passa, e tem de ter endereço — a lista das Casas
                  abre-a, e a ficha do inquilino leva a ela pelo nome da casa. */}
              <Route path="casas/:id" element={<FichaDaCasa />} />
              <Route path="quartos" element={<Quartos />} />
              <Route path="interessados" element={<Interessados />} />
              <Route path="inquilinos" element={<Inquilinos />} />
              {/* A ficha de uma pessoa é página própria, e não folha por cima
                  da lista: é a mais longa da app, e com endereço a ficha da
                  unidade, nos Quartos, liga a ela. */}
              <Route path="inquilinos/:id" element={<FichaDoInquilino />} />
              {/* A empresa que arrenda: os dados, a ligação e os contratos dela.
                  Página própria, como a da pessoa, e sem lugar no menu: chega-se
                  a ela pela ficha do contrato, do rascunho e do residente. */}
              <Route path="empresas/:id" element={<FichaDaEmpresa />} />
              <Route path="contratos" element={<Contratos />} />
              {/* Página própria, como a da pessoa e pelas mesmas razões: é
                  longa — pagamentos de anos, recibos, documentos — e tem de
                  ter endereço, porque as fichas da pessoa e da unidade levam a
                  ela pelo "Ver contrato". */}
              <Route path="contratos/:id" element={aParte(<FichaDoContrato />)} />
              {/* Um contrato em preparação tem ficha própria, ao lado da dos
                  contratos e com o mesmo Voltar: é a lista dos Contratos que
                  os mostra, à cabeça. O documento de cada um já não é página:
                  é o PDF, que as fichas abrem, e o endereço que tinha leva à
                  ficha. */}
              <Route path="contratos/rascunho/:id" element={aParte(<FichaDoRascunho />)} />
              <Route path="contratos/rascunho/:id/documento" element={<DoDocumentoParaAFicha de="rascunho" />} />
              <Route path="contratos/:id/documento" element={<DoDocumentoParaAFicha de="contrato" />} />
              {/* A Utilização chamou-se Reservas, e era um calendário das
                  marcações, até 12 de outubro de 2026 (caderno
                  `docs/cadernos/2026-10-12-utilizacao.md`). O endereço antigo
                  leva à página nova, para nenhuma ligação dar "não encontrado". */}
              <Route path="utilizacao" element={<UtilizacaoDaGestao />} />
              <Route path="reservas" element={<Navigate to="/utilizacao" replace />} />
              <Route path="mensagens" element={<Mensagens />} />
              <Route path="manutencao" element={<Manutencao />} />
              <Route path="despesas" element={<Despesas />} />
              <Route path="receitas" element={<Receitas />} />
              <Route path="relatorios" element={<Relatorios />} />
              {/* O que é da organização, e não de uma casa: os modelos de
                  contrato e do regulamento e o recheio e as intervenções. Os
                  três papéis da gestão mexem, e é a guarda de cima que o diz. */}
              <Route path="definicoes" element={aParte(<Definicoes />)} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ProvedorDeSessao>
    </BrowserRouter>
  );
}
