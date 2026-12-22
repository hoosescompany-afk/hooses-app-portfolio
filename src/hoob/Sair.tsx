import { useState } from "react";
import { useParams } from "react-router-dom";
import { Arranque } from "../auth/Arranque";
import { BotaoDeGuardar } from "../componentes/BotaoDeGuardar";
import { Nota } from "../componentes/Nota";
import { ligacao } from "../lib/supabase";
import type { SupabaseClient } from "@supabase/supabase-js";

/** "Deixar de receber", pela ligação de cada mensagem do Hoob: sem conta. Só conta ao carregar no botão, porque há
 *  programas de correio que abrem as ligações sozinhos. */
export function SairDoHoob() {
  const { token = "" } = useParams();
  const [estado, setEstado] = useState<"perguntar" | "feito" | "desconhecida" | "erro">("perguntar");

  async function sair() {
    if (!/^[0-9a-f-]{36}$/i.test(token)) { setEstado("desconhecida"); return; }
    const { data, error } = await (ligacao() as unknown as SupabaseClient).rpc("hoob_sair", { p_token: token });
    setEstado(error ? "erro" : data ? "feito" : "desconhecida");
  }

  if (estado === "feito") {
    return <Arranque rodape={null} titulo="Está feito" subtitulo="Não volta a receber mensagens nossas. Se mudar de ideias, escreva para info@hooses.com.">{null}</Arranque>;
  }
  if (estado === "desconhecida") {
    return <Arranque rodape={null} titulo="Esta ligação já não existe" subtitulo="Para deixar de receber, escreva para info@hooses.com e tratamos disso.">{null}</Arranque>;
  }
  return (
    <Arranque rodape={null} titulo="Deixar de receber mensagens da Hooses?" subtitulo="Confirme, e retiramos o seu contacto de todos os envios.">
      {estado === "erro" && <Nota tom="alerta">Não foi possível agora. Tente outra vez daqui a pouco.</Nota>}
      <BotaoDeGuardar className="o-btn o-btn--primary o-btn--lg o-btn--block" aoCarregar={sair}>Deixar de receber</BotaoDeGuardar>
    </Arranque>
  );
}
