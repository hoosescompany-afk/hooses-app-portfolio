-- Os interessados, quarta parte (as restrições): no registo à mão (origem "gestao"), obrigatórios só o nome, o canal e
-- um contacto (decisão 10 do caderno docs/cadernos/2026-11-18-interessados.md): quem telefona nem sempre diz o que
-- procura nem a partir de quando. O formulário público continua a pedir os dois, e a tabela também, para o que dele
-- vem. Tira uma restrição (`drop constraint`) e o `not null` da procura; as funções estão na parte seguinte
-- (`…_interessados_4_lacunas.sql`).

alter table public.interessados alter column procura drop not null;

-- Era `check (entrada is not null or mais_cedo)`, sem nome.
alter table public.interessados drop constraint interessados_check1;

alter table public.interessados add constraint interessados_entrada_do_formulario
  check (origem = 'gestao' or entrada is not null or mais_cedo);
alter table public.interessados add constraint interessados_procura_do_formulario
  check (origem = 'gestao' or procura is not null);
