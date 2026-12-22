-- Quantas vezes cada página do site se abre em cada língua, dia a dia. Só somas: nem quem, nem o IP, nem o aparelho.
-- Escreve-a a função Edge `contar-visita`, com a chave de serviço; lê-a a administração da Hooses, no Hoob.
create table public.visitas_das_paginas (
  dia date not null default (now() at time zone 'Europe/Lisbon')::date,
  pagina text not null check (pagina in ('/', '/arrendamento', '/consultoria', '/venda', '/venda/contas', '/suporte', '/termos', '/privacidade')),
  lingua text not null check (lingua in ('pt', 'en', 'es', 'fr', 'de')),
  vistas integer not null default 0 check (vistas >= 0),
  entradas integer not null default 0 check (entradas >= 0),
  primary key (dia, pagina, lingua)
);
comment on table public.visitas_das_paginas is 'Somas por dia, página e língua. `entradas` são as que vieram de fora do site.';
alter table public.visitas_das_paginas enable row level security;
revoke all on public.visitas_das_paginas from anon, authenticated;
grant select on public.visitas_das_paginas to authenticated;
create policy "Só a administração da Hooses" on public.visitas_das_paginas for select to authenticated using ((select privado.e_superadmin()));

create function public.contar_visita(p_pagina text, p_lingua text, p_entrada boolean) returns void
language sql security invoker set search_path to '' as $$
  insert into public.visitas_das_paginas as v (pagina, lingua, vistas, entradas)
  values (p_pagina, p_lingua, 1, case when p_entrada then 1 else 0 end)
  on conflict (dia, pagina, lingua) do update set vistas = v.vistas + 1, entradas = v.entradas + excluded.entradas;
$$;
revoke all on function public.contar_visita(text, text, boolean) from public, anon, authenticated;
grant execute on function public.contar_visita(text, text, boolean) to service_role;
