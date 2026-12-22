-- As contas do excedente, parte 2 (caderno docs/cadernos/2026-10-22-contas-do-excedente.md, decisão 3): os consumos
-- que cada casa tem, que é o que diz que facturas tem de haver para um mês estar completo. A provisão cobre-os todos,
-- o gás incluído (pergunta 1, decidida pelo Bruno a 25 de outubro de 2026).

create or replace function privado.consumos_validos(c text[])
 returns boolean
 language sql
 immutable
 set search_path to ''
as $function$
  select c is not null and cardinality(c) >= 1 and c <@ array['agua', 'eletricidade', 'gas']::text[]
    and cardinality(c) = (select count(distinct x) from unnest(c) as x)
$function$;
revoke execute on function privado.consumos_validos(text[]) from public;
grant execute on function privado.consumos_validos(text[]) to authenticated, service_role;

alter table public.casas add column consumos text[] not null default '{agua,eletricidade}';
alter table public.casas add constraint casas_consumos_validos check (privado.consumos_validos(consumos));

-- As casas que já têm facturas ficam com os consumos delas.
update public.casas c set consumos = array(
  select t.x from unnest(array['agua', 'eletricidade', 'gas']::text[]) with ordinality as t(x, n)
  where t.x = any(c.consumos)
    or t.x in (select unnest(f.abrange) from public.faturas f where f.casa_id = c.id and f.apagado_em is null)
  order by t.n
)
where exists (
  select 1 from public.faturas f where f.casa_id = c.id and f.apagado_em is null and not (f.abrange <@ c.consumos)
);

-- Carregar uma factura de um consumo que a casa não tem liga-o (decisão 3).
create or replace function privado.ligar_consumos_da_fatura()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  if new.apagado_em is null then
    update public.casas c set consumos = array(
      select t.x from unnest(array['agua', 'eletricidade', 'gas']::text[]) with ordinality as t(x, n)
      where t.x = any(c.consumos) or t.x = any(new.abrange)
      order by t.n
    )
    where c.id = new.casa_id and c.organizacao_id = new.organizacao_id and not (new.abrange <@ c.consumos);
  end if;
  return new;
end;
$function$;
revoke execute on function privado.ligar_consumos_da_fatura() from public;

create trigger faturas_ligam_os_consumos_da_casa
  after insert or update of abrange, apagado_em on public.faturas
  for each row execute function privado.ligar_consumos_da_fatura();

-- A app grava as casas por esta, que chama o gravar_casas de sempre e escreve a seguir os consumos de cada casa
-- guardada que os traz, tudo junto ou nada. O gravar_casas fica como estava: uma casa nova nasce com a água e a
-- eletricidade, e uma app de antes, que só o chama, não mexe nos consumos.
create or replace function public.gravar_casas_com_consumos(organizacao text, mudancas jsonb)
 returns void
 language plpgsql
 set search_path to ''
as $function$
begin
  if exists (
    select 1 from jsonb_to_recordset(coalesce(mudancas #> '{casas,guardadas}', '[]')) as x(consumos text[])
    where x.consumos is not null and cardinality(x.consumos) = 0
  ) then
    raise exception 'Escolha pelo menos um consumo: são as facturas que a casa recebe e que a provisão de consumos paga.'
      using errcode = 'P0001';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(coalesce(mudancas #> '{casas,guardadas}', '[]')) as x(consumos text[])
    where x.consumos is not null and not privado.consumos_validos(x.consumos)
  ) then
    raise exception 'Os consumos de uma casa são a água, a eletricidade e o gás.' using errcode = 'P0001';
  end if;

  perform public.gravar_casas(organizacao, mudancas);

  update public.casas c set consumos = x.consumos
  from jsonb_to_recordset(coalesce(mudancas #> '{casas,guardadas}', '[]')) as x(id text, consumos text[])
  where c.id = x.id and c.organizacao_id = organizacao and x.consumos is not null
    and c.consumos is distinct from x.consumos;
end;
$function$;
revoke execute on function public.gravar_casas_com_consumos(text, jsonb) from public, anon;
grant execute on function public.gravar_casas_com_consumos(text, jsonb) to authenticated, service_role;
