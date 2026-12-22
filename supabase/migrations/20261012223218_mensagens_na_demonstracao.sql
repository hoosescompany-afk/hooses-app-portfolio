-- Na demonstração, a gestão vê a app pelos olhos de um residente ("Ver a app como") e
-- escreve em nome dele (privado.pode_agir_como). Para o que vê ser o que ele vê, lê
-- também as conversas directas entre residentes, que fora da demonstração são só das
-- duas pontas. As pessoas da demonstração são de exemplo.

create function privado.demonstracoes_que_vejo()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select o.id from public.organizacoes o
  where o.demonstracao
    and (o.id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));
$$;
revoke execute on function privado.demonstracoes_que_vejo() from public;
grant execute on function privado.demonstracoes_que_vejo() to authenticated;

drop policy "Quem está na conversa lê as mensagens" on public.mensagens;
create policy "Quem está na conversa lê as mensagens"
  on public.mensagens for select to authenticated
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
        and (mensagens.enviada at time zone 'Europe/Lisbon')::date between k.inicio and k.fim
    ))
  );
