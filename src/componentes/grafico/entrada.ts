import { useEffect, useState } from "react";

/** Se a entrada em cascata já acabou.
 *
 *  Existe para separar duas coisas que o CSS sozinho confunde: a **entrada** e a
 *  **actualização**. As barras nascem da linha de base em cascata de 45 ms, que
 *  é o que a casa faz com tudo o que entra junto. Mas o atraso da cascata vive
 *  no `transition-delay`, e um `transition-delay` aplica-se a *todas* as
 *  transições daquela propriedade — incluindo a que acontece quando alguém
 *  troca o filtro dos dias.
 *
 *  O resultado era um defeito a sério: ao passar para "Fim de semana", a última
 *  das dezoito colunas esperava 765 ms antes de sequer começar a mexer-se. Uma
 *  cascata numa entrada é ritmo; numa actualização é lentidão, porque o que se
 *  quer ver é o conjunto mudar de uma vez para se poder comparar.
 *
 *  Depois de a entrada acabar, o atraso sai e não volta. */
export function useEntrada(itens: number) {
  const [entrou, setEntrou] = useState(false);

  useEffect(() => {
    if (entrou) return;
    const raiz = getComputedStyle(document.documentElement);
    const cascata = Number.parseFloat(raiz.getPropertyValue("--o-stagger")) || 45;
    const duracao = Number.parseFloat(raiz.getPropertyValue("--o-dur-menu")) || 180;
    /* O último item parte a `itens × cascata` e demora `duracao`. A folga é
       para o atraso sair depois de a última barra assentar, e não a meio. */
    const t = setTimeout(() => setEntrou(true), itens * cascata + duracao + 60);
    return () => clearTimeout(t);
  }, [itens, entrou]);

  return entrou;
}
