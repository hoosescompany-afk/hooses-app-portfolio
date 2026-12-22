-- Terminar e renovar um contrato, primeira parte: o fim efectivo e as cessações (caderno
-- docs/cadernos/2026-10-12-terminar-e-renovar.md, secção 1).
--
-- O fim de um contrato (contratos.fim) é o prazo assinado, e não muda: é o que o PDF escreve. Uma cessação
-- (denúncia, revogação por acordo, resolução, ou o fim do prazo sem renovação) guarda-se em public.cessacoes, e o
-- dia em que produz efeito copia-se para contratos.termina_em, que só as funções da cessação escrevem. Quem quer
-- saber se um contrato ainda está vivo lê coalesce(termina_em, fim): a sobreposição das unidades, quem mora hoje,
-- as reservas, as mensagens e os vizinhos.
--
-- Um contrato revogado antes de começar acaba na véspera do início (termina_em = inicio - 1): o intervalo dele fica
-- vazio, e não ocupa nada.

-- --- O fim efectivo nos contratos ---------------------------------------------------

alter table public.contratos add column termina_em date;

alter table public.contratos add constraint contratos_termina_em_check
  check (termina_em is null or (termina_em >= inicio - 1 and termina_em <= fim));

-- Meio aberto e com mais um dia: o mesmo intervalo de antes em todos os contratos, e vazio num contrato que acabou
-- antes de começar (daterange(inicio, inicio - 1, '[]') dava erro). Um intervalo vazio não se sobrepõe a nada.
alter table public.contratos drop constraint contratos_sem_sobreposicao;
alter table public.contratos add constraint contratos_sem_sobreposicao
  exclude using gist (unidade_id with =, daterange(inicio, coalesce(termina_em, fim) + 1, '[)') with &&);

-- Ninguém escreve termina_em pela API: só as funções da cessação, que correm com os privilégios do dono. As outras
-- colunas ficam como estavam para quem já as escrevia (privado.gravar_contrato, que corre como quem chama). O anon
-- nunca escreveu contratos (as regras de acesso não o deixavam) e deixa de ter a permissão.
revoke insert, update on public.contratos from anon, authenticated;
grant insert (id, organizacao_id, unidade_id, inicio, fim, renda_habitacional, provisao_de_consumos, taxa_de_servicos,
  caucao, renova_de, caucao_recebida_em, caucao_devolvida, comunicado_as_financas, origem, criado_em, celebrado_em,
  importado_em, ficheiro) on public.contratos to authenticated;
grant update (id, organizacao_id, unidade_id, inicio, fim, renda_habitacional, provisao_de_consumos, taxa_de_servicos,
  caucao, renova_de, caucao_recebida_em, caucao_devolvida, comunicado_as_financas, origem, criado_em, celebrado_em,
  importado_em, ficheiro) on public.contratos to authenticated;

-- --- As cessações -------------------------------------------------------------------

-- Uma por contrato. A forma diz quem acaba e como: a denúncia é do arrendatário; a revogação, das duas partes, por
-- escrito; a resolução, do Senhorio, por incumprimento; a caducidade é o fim do prazo, quando a gestão regista que
-- não se renova. Os modelos não têm oposição à renovação nem denúncia pelo Senhorio: os contratos não se renovam
-- sozinhos e caducam no termo.
create table public.cessacoes (
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  contrato_id text not null,
  forma text not null check (forma in ('denuncia', 'revogacao', 'resolucao', 'caducidade')),
  -- O dia em que a comunicação chegou (a denúncia conta da recepção, 14.2 do regulamento de quarto), o do acordo
  -- escrito, ou o da decisão de não renovar. Opcional só na caducidade.
  comunicada_em date,
  meio text check (meio in ('email', 'carta-registada', 'em-mao', 'outro')),
  -- O último dia do contrato: é o que vai para contratos.termina_em.
  efeito_em date not null,
  -- O que a gestão quiser escrever: o fundamento de uma resolução, o que se acordou numa revogação.
  nota text check (char_length(nota) <= 1000),
  registada_por uuid default auth.uid() references auth.users (id) on delete set null,
  registada_em timestamptz not null default now(),
  primary key (organizacao_id, contrato_id),
  -- Um contrato que se apaga (desfazer uma importação) leva a cessação com ele.
  foreign key (contrato_id, organizacao_id) references public.contratos (id, organizacao_id) on delete cascade,
  check (forma = 'caducidade' or comunicada_em is not null)
);
create index cessacoes_contrato on public.cessacoes (contrato_id, organizacao_id);
create index cessacoes_registada_por on public.cessacoes (registada_por);

alter table public.cessacoes enable row level security;

-- Lê a gestão da organização e quem assina o contrato (o "Sai a …" e o "Sair da casa" do residente). Ninguém escreve
-- pela API: só as funções de baixo.
create policy "A gestão e o inquilino leem cessacoes"
  on public.cessacoes for select to authenticated
  using (
    organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin())
    or contrato_id in (select privado.contratos_que_tenho())
  );
revoke insert, update, delete, truncate on public.cessacoes from anon, authenticated;

alter publication supabase_realtime add table public.cessacoes;
