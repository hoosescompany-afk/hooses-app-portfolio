import { useEffect, useLayoutEffect, useRef, useState } from "react";

/** A mecânica de um painel pendurado num botão da barra.
 *
 *  Sai para o fim do documento, por portal, e por isso precisa de saber onde
 *  se pendurar. Dentro da barra não podia ficar: a barra tem `backdrop-filter`,
 *  e um desfoque aninhado só amostra o que está dentro dele — o painel perdia
 *  o vidro e deixava ler o conteúdo por baixo.
 *
 *  Vive aqui e não dentro de cada painel porque já são dois — a conta e as
 *  notificações — e o que se repete não é a aparência, é o comportamento:
 *  medir antes de pintar, fechar ao carregar fora, fechar no Escape e devolver
 *  o foco a quem o abriu. Um painel que fica preso aberto é pior do que não
 *  haver painel. */
export function usePainelAncorado() {
  const [aberto, setAberto] = useState(false);
  const [ancora, setAncora] = useState({ topo: 0, direita: 0 });
  const botao = useRef<HTMLButtonElement>(null);
  const painel = useRef<HTMLDivElement>(null);

  /* Medir antes de pintar evita ver o painel a saltar para o sítio. */
  useLayoutEffect(() => {
    if (!aberto) return;
    function medir() {
      const r = botao.current?.getBoundingClientRect();
      if (r) setAncora({ topo: r.bottom, direita: window.innerWidth - r.right });
    }
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, [aberto]);

  useEffect(() => {
    if (!aberto) return;
    function fora(evento: PointerEvent) {
      const alvo = evento.target as Node;
      if (botao.current?.contains(alvo) || painel.current?.contains(alvo)) return;
      setAberto(false);
    }
    function aoEscape(evento: KeyboardEvent) {
      if (evento.key !== "Escape") return;
      setAberto(false);
      botao.current?.focus();
    }
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", aoEscape);
    return () => {
      document.removeEventListener("pointerdown", fora);
      document.removeEventListener("keydown", aoEscape);
    };
  }, [aberto]);

  return { aberto, setAberto, ancora, botao, painel };
}
