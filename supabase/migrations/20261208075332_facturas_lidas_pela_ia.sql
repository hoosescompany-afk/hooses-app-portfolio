-- As facturas lidas pela IA (caderno docs/cadernos/2026-12-08-facturas-lidas-pela-ia.md, decisão 2).
--
-- A função Edge `ler-fatura` chama `registar_leitura_de_fatura` com a sessão de quem pede, antes de mandar a factura à
-- Anthropic: só a gestão da organização (um membro) ou o super admin lê, e no máximo 200 leituras por organização em
-- 24 horas. Guarda-se só a organização e a hora: nem quem leu, nem o ficheiro, nem o que se leu.

create table privado.leituras_de_faturas (
  id bigint generated always as identity primary key,
  organizacao_id text not null references public.organizacoes(id) on delete cascade,
  lida_em timestamptz not null default now()
);
create index leituras_de_faturas_por_organizacao on privado.leituras_de_faturas (organizacao_id, lida_em);
alter table privado.leituras_de_faturas enable row level security;

-- Devolve null quando a leitura pode seguir (e conta-a), ou a frase da recusa.
create function public.registar_leitura_de_fatura(organizacao text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null
    or not exists (select 1 from public.organizacoes o where o.id = organizacao)
    or not (organizacao in (select privado.minhas_organizacoes()) or privado.e_superadmin()) then
    return 'Só a gestão da organização lê facturas.';
  end if;
  perform pg_advisory_xact_lock(hashtext('leituras_de_faturas:' || organizacao));
  if (select count(*) from privado.leituras_de_faturas l
      where l.organizacao_id = organizacao and l.lida_em > now() - interval '24 hours') >= 200 then
    return 'Esta organização já leu 200 facturas nas últimas 24 horas. Preencha os campos à mão, ou volte a tentar amanhã.';
  end if;
  insert into privado.leituras_de_faturas (organizacao_id) values (organizacao);
  return null;
end;
$$;
revoke all on function public.registar_leitura_de_fatura(text) from public, anon;
grant execute on function public.registar_leitura_de_fatura(text) to authenticated;
