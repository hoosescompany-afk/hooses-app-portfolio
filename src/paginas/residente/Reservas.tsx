import { useState } from "react";
import { Link } from "react-router-dom";
import { Pagina } from "../Pagina";
import { Icone } from "../../lib/Icone";
import { FolhaDeReserva } from "../../componentes/FolhaDeReserva";
import { LinhaDeReserva } from "../../componentes/LinhaDeReserva";
import { LinhaDoFecho } from "../../componentes/LinhaDoFecho";
import { FichaDeReserva } from "../../componentes/FichaDeReserva";
import { Seletor } from "../../componentes/Seletor";
import { useResidente } from "../../residente/dados";
import { desmarcar, useReservasDaVisita } from "../../residente/marcadas";
import { fechosPorAcabar } from "../../reservas/fechos";
import { useFechosDosEspacos } from "../../reservas/loja";
import type { Reserva } from "../../dados/seed";
import { chaveDoDia, reservasPorDia, somarDias } from "../../dados/zonas";
import { data, diaDaSemanaCurto } from "../../lib/formato";

/** A página das reservas: o que está marcado na casa, e o botão que marca.
 *
 *  A entrada de dados é por pop-up, como em toda a app: modal no desktop,
 *  folha que sobe no telemóvel. O fluxo tem uma ordem e não se salta — espaço,
 *  dia, duração, hora — porque cada espaço tem os seus blocos e as horas livres
 *  só se sabem depois de se saber quanto tempo se quer. */
export function Reservas() {
  const r = useResidente();
  const [aberta, setAberta] = useState(false);
  const [soMinhas, setSoMinhas] = useState(false);
  const [aVer, setAVer] = useState<Reserva | null>(null);
  /* As da casa, com as marcadas nesta visita e sem as desmarcadas. Antes do
     `return` antecipado, como todos os ganchos: o `r` começa a null. */
  const todas = useReservasDaVisita(r?.reservasDaCasa ?? [], r?.zonas ?? []);
  const fechos = useFechosDosEspacos(r?.zonas ?? []);

  const agora = new Date();

  /* De hoje para a frente, por dia; a que começou antes de hoje e ainda dura
     — uma de dois dias — vai para hoje (`reservasPorDia`). O que já passou de
     todo sai da lista: esta página é para saber o que vem aí, não para
     arquivo. */
  const dias = reservasPorDia(
    soMinhas ? todas.filter((x) => x.inquilinoId === r?.inquilino.id) : todas,
    agora,
  ).map((d) => ({ ...d, rotulo: rotuloDoDia(d.chave, agora) }));
  /* Os fechos da gestão a decorrer e por vir, num troço à cabeça e não pelos
     dias: um fecho de uma semana repetido em sete troços era a mesma notícia
     sete vezes. Vêem-se com "As minhas" também, que fecham para todos. */
  const porAcabar = fechosPorAcabar(fechos, agora);

  if (!r) return null;

  return (
    <Pagina
      titulo="Reservas"
      subtitulo="Espaços/equipamentos comuns"
      acoes={
        /* Marca quem mora lá hoje. Quem ainda não entrou, ou já saiu, vê. */
        r.zonas.length > 0 && r.podeReservar && (
          <button
            type="button"
            className="o-btn o-btn--primary o-btn--lg residente__accao"
            onClick={() => setAberta(true)}
          >
            <Icone nome="plus" tamanho={20} />
            Fazer reserva
          </button>
        )
      }
    >
      {/* O menu já não traz cá quem não tem espaços comuns, mas o endereço
          traz. O "ainda" é de uma casa por quartos à espera de que a gestão os
          registe; numa casa inteira não vai haver nenhum, e dizê-lo assim
          evita a pergunta. */}
      {r.zonas.length === 0 ? (
        <p className="o-caption">
          {r.eCasaInteira
            ? "Esta casa está arrendada inteira, e por isso não tem espaços comuns para reservar."
            : "Esta casa ainda não tem espaços comuns para reservar."}
        </p>
      ) : (
        <>
          <Seletor
            rotulo="Que reservas mostrar"
            classe="residente__filtro"
            opcoes={[
              { id: "casa", nome: "Da casa", icone: "home" },
              { id: "minhas", nome: "As minhas", icone: "user" },
            ]}
            escolhida={soMinhas ? "minhas" : "casa"}
            aoEscolher={(id) => setSoMinhas(id === "minhas")}
          />

          {/* A utilização também está na gaveta, e este atalho fica na mesma: é
              aqui que a pergunta nasce — a hora que eu queria está tomada — e
              obrigar a passar pelo menu para a responder era mandá-la procurar
              o que já tem à frente.
              Não vai para a ranhura das acções: ali está a pílula de tinta, que é
              a única acção primária do ecrã, e um segundo caminho ao lado dela
              disputava-lhe a atenção. Também não é um terceiro item do segmento:
              aquele filtra uma lista, não troca de vista. */}
          <Link to="/residente/utilizacao" className="o-caption residente__atalho">
            <Icone nome="chart" tamanho={16} />
            Ver a procura dos espaços
            <Icone nome="chevronRight" tamanho={16} />
          </Link>

          {porAcabar.length > 0 && (
            <div className="reservas__grupo o-stack">
              <h2 className="o-overline">Espaços fechados</h2>
              <div className="residente__lista o-stagger o-stagger--fade">
                {porAcabar.map((f) => <LinhaDoFecho key={f.id} fecho={f} zonas={r.zonas} agora={agora} />)}
              </div>
            </div>
          )}

          {dias.length === 0 ? (
            <p className="o-caption">
              {soMinhas ? "Não tem nada marcado." : "Ninguém marcou nada nos próximos dias."}
            </p>
          ) : (
            <div className="reservas o-stack">
              {dias.map((d) => (
                <div key={d.chave} className="reservas__grupo o-stack">
                  <h2 className="o-overline">{d.rotulo}</h2>
                  <div className="residente__lista o-stagger o-stagger--fade">
                    {d.reservas.map((x) => (
                      <LinhaDeReserva
                        key={x.id}
                        reserva={x}
                        zona={r.zonas.find((z) => z.id === x.zonaId)}
                        quem={r.vizinho(x.inquilinoId)}
                        agora={agora}
                        aoAbrir={() => setAVer(x)}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      <FichaDeReserva
        reserva={aVer}
        zona={aVer ? r.zonas.find((z) => z.id === aVer.zonaId) : undefined}
        quem={r.vizinho(aVer?.inquilinoId ?? "")}
        agora={agora}
        aoFechar={() => setAVer(null)}
        aoDesmarcar={async (x) => {
          const feito = await desmarcar(x.id);
          if (!feito.ok) return feito.razao;
          setAVer(null);
          return null;
        }}
      />

      <FolhaDeReserva
        aberta={aberta}
        aoFechar={() => setAberta(false)}
        zonas={r.zonas}
        reservas={todas}
        fechos={fechos}
        inquilinoId={r.inquilino.id}
        vizinho={r.vizinho}
        moraNoDia={r.moraNoDia}
        agora={agora}
      />
    </Pagina>
  );
}

/** "Hoje", "Amanhã", ou "Sexta, 25 Set 2026" para o resto. */
function rotuloDoDia(chave: string, agora: Date) {
  const hoje = chaveDoDia(agora);
  if (chave === hoje) return "Hoje";
  if (chave === somarDias(hoje, 1)) return "Amanhã";
  /* Ao meio-dia, e não à meia-noite: uma chave só-data lê-se como UTC, e fora
     de Portugal isso muda o dia. O meio-dia local nunca cai no dia errado. */
  return `${diaDaSemanaCurto(new Date(`${chave}T12:00`))}, ${data(`${chave}T12:00`)}`;
}
