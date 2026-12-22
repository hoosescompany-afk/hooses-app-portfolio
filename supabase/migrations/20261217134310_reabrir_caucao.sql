-- Uma caução que entrou já arrumada (importada, ou vinda de outra ferramenta), sem liquidação, volta a estar por
-- devolver: só assim se liquida, com as rendas que a caução pagou e o que se devolve, de uma vez ou em várias. O
-- registo de antes guarda-se fora da API, com quem o refez.
create table if not exists privado.caucoes_reabertas (
  id bigint generated always as identity primary key,
  contrato_id text not null,
  organizacao_id text not null,
  antes jsonb not null,
  reaberta_por uuid,
  reaberta_em timestamptz not null default now()
);
alter table privado.caucoes_reabertas enable row level security;
revoke all on privado.caucoes_reabertas from public, anon, authenticated;

create or replace function privado.reabrir_caucao(qual text)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  k public.contratos := privado.contrato_da_gestao(qual, 'Só a gestão do contrato refaz o registo da caução.');
begin
  if exists (select 1 from public.liquidacoes l where l.contrato_id = k.id and l.desfeita_em is null) then
    raise exception 'A caução está liquidada. Para a mudar, desfaça a liquidação.' using errcode = 'P0001';
  end if;
  if k.caucao_devolvida is null then
    raise exception 'A caução deste contrato já está por devolver.' using errcode = 'P0001';
  end if;
  if k.caucao_recebida_em is null then
    raise exception 'Registe primeiro o dia em que a caução foi recebida.' using errcode = 'P0001';
  end if;
  -- A que passou para a renovação está lá: refazê-la aqui devolvia-a duas vezes.
  if exists (select 1 from public.contratos n where n.renova_de = k.id
      and coalesce(n.termina_em, n.fim) >= n.inicio and n.caucao_recebida_em = n.inicio
      and (k.caucao_devolvida ->> 'data') = to_char(n.inicio, 'YYYY-MM-DD')
      and (k.caucao_devolvida ->> 'valor')::numeric = k.caucao) then
    raise exception 'A caução passou para o contrato que renova este: é lá que se liquida.' using errcode = 'P0001';
  end if;
  insert into privado.caucoes_reabertas (contrato_id, organizacao_id, antes, reaberta_por)
  values (k.id, k.organizacao_id, k.caucao_devolvida, (select auth.uid()));
  update public.contratos set caucao_devolvida = null where id = k.id;
end;
$function$;

create or replace function public.reabrir_caucao(qual text)
 returns void
 language sql
 set search_path to ''
as $function$ select privado.reabrir_caucao(qual); $function$;

revoke all on function privado.reabrir_caucao(text) from public, anon;
revoke all on function public.reabrir_caucao(text) from public, anon;
grant execute on function privado.reabrir_caucao(text) to authenticated;
grant execute on function public.reabrir_caucao(text) to authenticated;
