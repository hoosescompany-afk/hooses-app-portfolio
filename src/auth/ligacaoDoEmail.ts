import { useEffect, useState } from "react";

/** Os ganchos dos ecrãs que mandam uma ligação para o email e esperam por ela: o
 *  "Criar conta", o passo dele (`ConcluirRegisto`) e o fim do convite da
 *  contratação. O convite para a app (`paginas/Acesso.tsx`) tem os seus, que
 *  foram o modelo. */

/** O que se escreve na barra de endereço quando a ligação do email volta com um
 *  erro (já usada, ou passou a hora): o Supabase põe-no no fragmento. E o
 *  marcador com que a app o troca (`MARCA_DA_LIGACAO_SEM_EFEITO`). */
const ERRO_NO_ENDERECO = /(?:^|[#&])error(?:_code)?=|^#ligacao-sem-efeito$/;

/** O fragmento que fica no lugar do erro do Supabase: sobrevive a recarregar a
 *  página, e sai quando se navega para outra. O Supabase não o lê como resposta
 *  de uma ligação, que só reconhece `access_token`, `error` e companhia. */
const MARCA_DA_LIGACAO_SEM_EFEITO = "#ligacao-sem-efeito";

/** Quanto tempo o Supabase pede entre dois emails para o mesmo endereço. */
export const ESPERA_ENTRE_EMAILS = 60;

/** A ligação do email que voltou com erro, lida uma vez ao abrir a página. Com
 *  ela, a página diz que a ligação já não vale, mesmo que o browser tenha outra
 *  sessão aberta: o Supabase não a tira quando a ligação falha, e a página
 *  mostrava essa conta como se tivesse entrado pela ligação. O erro do Supabase
 *  sai da barra de endereço, e fica um marcador no lugar dele: ao recarregar, a
 *  página diz o mesmo, em vez de mostrar o formulário da outra conta. */
export function useErroDaLigacao(): boolean {
  const [erro] = useState(() => {
    if (typeof window === "undefined" || !ERRO_NO_ENDERECO.test(window.location.hash)) return false;
    window.history.replaceState(null, "", window.location.pathname + window.location.search + MARCA_DA_LIGACAO_SEM_EFEITO);
    return true;
  });
  return erro;
}

/** Os segundos que faltam para se poder pedir outro email, e o que os começa a
 *  contar. O botão diz quanto falta, como no convite para a app: um segundo
 *  pedido dentro do minuto voltava com "muitas tentativas", depois de uma só. */
export function useEsperaEntreEmails(): [number, () => void] {
  const [espera, setEspera] = useState(0);
  useEffect(() => {
    if (espera <= 0) return;
    const relogio = setTimeout(() => setEspera((s) => s - 1), 1000);
    return () => clearTimeout(relogio);
  }, [espera]);
  return [espera, () => setEspera(ESPERA_ENTRE_EMAILS)];
}

/** O texto do botão que manda outra ligação, com o que falta esperar. */
export const textoDeMandarOutra = (texto: string, espera: number) =>
  (espera > 0 ? `${texto} (daqui a ${espera} s)` : texto);
