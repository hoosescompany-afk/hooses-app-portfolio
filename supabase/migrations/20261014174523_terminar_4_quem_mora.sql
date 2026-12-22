-- Terminar e renovar um contrato: quem mora hoje, as casas, os vizinhos e o grupo passam a ler o fim efectivo,
-- coalesce(termina_em, fim). Sem isto, quem saiu antes do prazo continuava a abrir a porta (os códigos), a ler o
-- grupo e a aparecer aos vizinhos até ao fim do prazo assinado. A regra das mensagens muda-se com alter policy, que
-- o conector do Supabase aplica sem pedir confirmação, ao contrário de um drop.
create or replace function privado.unidades_onde_moro_hoje()
returns setof text
language sql
stable security definer
set search_path = ''
as $$
  select k.unidade_id from public.contratos k
  where k.id in (select privado.contratos_que_tenho())
    and k.inicio <= (now() at time zone 'Europe/Lisbon')::date
    and coalesce(k.termina_em, k.fim) >= (now() at time zone 'Europe/Lisbon')::date;
$$;

-- As casas de que a pessoa lê os dados: qualquer contrato, passado ou por vir, menos um que acabou antes de começar.
create or replace function privado.casas_onde_moro()
returns setof text
language sql
stable security definer
set search_path = ''
as $$
  select distinct u.casa_id from public.contratos c
  join public.unidades u on u.id = c.unidade_id and u.organizacao_id = c.organizacao_id
  where c.id in (select privado.contratos_que_tenho())
    and coalesce(c.termina_em, c.fim) >= c.inicio;
$$;

-- Os vizinhos levam também o dia em que o contrato acaba de facto, para a app o contar como conta os seus.
create or replace function privado.vizinhos()
returns jsonb
language sql
stable security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'contrato_id', k.id, 'unidade_id', k.unidade_id, 'inicio', k.inicio, 'fim', k.fim, 'termina_em', k.termina_em,
    'titulares', (
      select jsonb_agg(jsonb_build_object(
        'id', i.id, 'nome', split_part(btrim(i.nome), ' ', 1), 'fotografia', i.fotografia
      ) order by t.ordem)
      from public.contrato_titulares t join public.inquilinos i on i.id = t.inquilino_id
      where t.contrato_id = k.id
    )
  )), '[]'::jsonb)
  from public.contratos k
  join public.unidades u on u.id = k.unidade_id and u.organizacao_id = k.organizacao_id
  where u.casa_id in (select privado.casas_onde_moro());
$$;

-- O grupo de uma casa lê-se dentro das datas de um contrato nela: até ao fim efectivo. (Muda-se com alter policy,
-- que o conector do Supabase aplica sem pedir confirmação, ao contrário de um drop.)
alter policy "Quem está na conversa lê as mensagens"
  on public.mensagens
  using (
    ((organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()))
      and (para is null or para = 'gestao' or autor_id = 'gestao'))
    or organizacao_id in (select privado.demonstracoes_que_vejo())
    or autor_id in (select privado.inquilinos_que_sou())
    or para in (select privado.inquilinos_que_sou())
    or (para is null and exists (
      select 1 from public.contratos k
      join public.unidades u on u.id = k.unidade_id and u.organizacao_id = k.organizacao_id
      where k.id in (select privado.contratos_que_tenho()) and u.casa_id = mensagens.casa_id
        and (mensagens.enviada at time zone 'Europe/Lisbon')::date between k.inicio and coalesce(k.termina_em, k.fim)
    ))
  );

