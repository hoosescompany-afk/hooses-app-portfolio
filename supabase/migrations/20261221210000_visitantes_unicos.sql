-- Os visitantes únicos do site, sem cookies e sem guardar o IP. Cada pessoa é, em cada dia, um código feito do resumo do IP
-- e do browser com uma chave ao acaso que só vive nesse dia. A chave troca-se por cima da anterior: passada a noite, já
-- ninguém consegue refazer o código, nem ligar o de um dia ao de outro. Quem volta noutro dia conta outra vez.
-- E o país de cada visita, que chega com o pedido (só o país: nem a cidade, nem o IP). Vazio quando não se sabe, como nas
-- visitas de antes.
alter table public.visitas_das_paginas add column pais text not null default '' check (pais ~ '^([A-Z]{2})?$');
alter table public.visitas_das_paginas drop constraint visitas_das_paginas_pkey, add primary key (dia, pagina, lingua, pais);

create table privado.chave_das_visitas (
  unica boolean primary key default true check (unica),
  dia date not null,
  chave bytea not null
);
create table privado.visitantes_do_site (
  dia date not null,
  quem text not null,
  pagina text not null,
  lingua text not null,
  pais text not null,
  primary key (dia, quem, pagina, lingua, pais)
);
revoke all on privado.chave_das_visitas, privado.visitantes_do_site from public, anon, authenticated;
alter table privado.chave_das_visitas enable row level security;
alter table privado.visitantes_do_site enable row level security;

create function privado.chave_de_hoje() returns bytea
language plpgsql security definer set search_path to '' as $$
declare v_chave bytea; v_hoje date := (now() at time zone 'Europe/Lisbon')::date;
begin
  insert into privado.chave_das_visitas as c (unica, dia, chave) values (true, v_hoje, extensions.gen_random_bytes(32))
  on conflict (unica) do update set dia = excluded.dia, chave = excluded.chave where c.dia <> excluded.dia;
  select chave into v_chave from privado.chave_das_visitas;
  return v_chave;
end $$;
revoke all on function privado.chave_de_hoje() from public, anon, authenticated;

-- A de antes, sem quem, sai: com as duas, a API não sabia qual chamar. O `p_quem` é opcional, para a função Edge no ar
-- continuar a contar até à nova chegar.
drop function public.contar_visita(text, text, boolean);
create function public.contar_visita(p_pagina text, p_lingua text, p_entrada boolean, p_quem text default null, p_pais text default null) returns void
language plpgsql security definer set search_path to '' as $$
declare
  v_hoje date := (now() at time zone 'Europe/Lisbon')::date;
  v_pais text := case when p_pais ~ '^[A-Z]{2}$' and p_pais <> 'XX' then p_pais else '' end;
begin
  insert into public.visitas_das_paginas as v (dia, pagina, lingua, pais, vistas, entradas)
  values (v_hoje, p_pagina, p_lingua, v_pais, 1, case when p_entrada then 1 else 0 end)
  on conflict (dia, pagina, lingua, pais) do update set vistas = v.vistas + 1, entradas = v.entradas + excluded.entradas;
  if p_quem ~ '^[0-9a-f]{64}$' then
    insert into privado.visitantes_do_site (dia, quem, pagina, lingua, pais)
    values (v_hoje, encode(extensions.digest(privado.chave_de_hoje() || decode(p_quem, 'hex'), 'sha256'), 'hex'), p_pagina, p_lingua, v_pais)
    on conflict do nothing;
  end if;
end $$;
revoke all on function public.contar_visita(text, text, boolean, text, text) from public, anon, authenticated;
grant execute on function public.contar_visita(text, text, boolean, text, text) to service_role;

-- O que o Hoob lê: em cada dia, quantas pessoas passaram pelas mesmas páginas, nas mesmas línguas e do mesmo país
-- ("/venda|pt|PT"). Nunca o código. É o que chega para contar pessoas em qualquer junção de filtros sem as repetir.
create function public.visitantes_do_site(p_desde date) returns table (dia date, passou text[], pessoas integer)
language plpgsql stable security definer set search_path to '' as $$
begin
  if not privado.e_superadmin() then raise exception 'Só a administração da Hooses.' using errcode = '42501'; end if;
  return query
    select x.dia, x.passou, count(*)::integer from (
      select v.dia, v.quem, array_agg(concat_ws('|', v.pagina, v.lingua, v.pais) order by v.pagina, v.lingua, v.pais) as passou
      from privado.visitantes_do_site v where v.dia >= p_desde group by v.dia, v.quem
    ) x group by x.dia, x.passou order by x.dia, x.passou;
end $$;
revoke all on function public.visitantes_do_site(date) from public, anon;
grant execute on function public.visitantes_do_site(date) to authenticated;

-- Sem visitas durante a noite, a chave troca-se na mesma.
select cron.schedule('hooses-chave-das-visitas', '5 0 * * *', 'select privado.chave_de_hoje()');
