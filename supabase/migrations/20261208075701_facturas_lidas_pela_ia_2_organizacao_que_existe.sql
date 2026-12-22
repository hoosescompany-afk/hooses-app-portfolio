-- A leitura recusa também uma organização que não existe (o super admin passava, e a linha rebentava na chave).

create or replace function public.registar_leitura_de_fatura(organizacao text)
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
