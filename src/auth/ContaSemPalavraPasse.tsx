import { useState } from "react";
import type { FormEvent } from "react";
import { Arranque, Erro } from "./Arranque";
import { CampoDaPalavraPasse } from "./PecasDaConta";
import { useSessao } from "./sessao";

/** O ecrã de uma conta de email que ainda não escolheu a palavra-passe, desde 15
 *  de outubro de 2026: entrou só pela ligação do email (do "Criar conta", do
 *  convite ou do convite para a app) e saiu antes de a escolher. Confirmar o
 *  email anula a palavra-passe que lá estivesse, que podia ser de outra pessoa
 *  (`privado.anular_palavra_passe_por_provar`), e sem nenhuma a pessoa não volta
 *  a entrar quando a sessão acabar. Por isso as guardas mostram-no no lugar de
 *  qualquer página, antes até do ecrã de criar a organização, e só ele: escolhida
 *  a palavra-passe, a conta lê-se outra vez e a página aparece. */
export function ContaSemPalavraPasse() {
  const { utilizadorDaConta, contaSemOrganizacao, definirPalavraPasse, sair } = useSessao();
  const email = utilizadorDaConta?.email ?? contaSemOrganizacao?.email ?? "";
  const [palavraPasse, setPalavraPasse] = useState("");
  const [aGuardar, setAGuardar] = useState(false);
  const [erro, setErro] = useState("");

  async function submeter(evento: FormEvent) {
    evento.preventDefault();
    if (aGuardar) return;
    setErro("");
    setAGuardar(true);
    try {
      await definirPalavraPasse(palavraPasse);
    } catch (causa) {
      setErro(causa instanceof Error ? causa.message : "Não foi possível guardar a palavra-passe.");
    } finally {
      /* Com a conta relida, o ecrã sai; se ainda cá estiver, não fica preso. */
      setAGuardar(false);
    }
  }

  return (
    <Arranque
      titulo="Escolha a palavra-passe"
      subtitulo={`A conta ${email} entrou pela ligação do email e ainda não tem palavra-passe. Escolha-a agora: é `
        + "com ela que volta a entrar."}
      rodape={
        <button type="button" className="o-btn o-btn--ghost" onClick={sair}>
          Sair e entrar com outra conta
        </button>
      }
    >
      <form className="arranque__forma" onSubmit={submeter} noValidate>
        {erro && <Erro mensagem={erro} />}
        <CampoDaPalavraPasse id="palavra-passe-da-conta" email={email} valor={palavraPasse} desativado={aGuardar} aoMudar={setPalavraPasse} />
        <button
          type="submit"
          className={`o-btn o-btn--primary o-btn--lg o-btn--block${aGuardar ? " is-loading" : ""}`}
          disabled={aGuardar}
        >
          Guardar e entrar
        </button>
      </form>
    </Arranque>
  );
}
