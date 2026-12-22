-- O convite para a app, segunda parte: o token ao acaso. 24 símbolos do alfabeto das ligações: 256 é múltiplo de
-- 32, e o resto da divisão não puxa por nenhum.

create function privado.ligacao_ao_acaso()
returns text language sql volatile set search_path = ''
as $$
  select string_agg(substr('abcdefghijkmnpqrstuvwxyz23456789', 1 + get_byte(b.bytes, n) % 32, 1), '' order by n)
  from (select extensions.gen_random_bytes(24) as bytes) b, generate_series(0, 23) as n;
$$;
revoke execute on function privado.ligacao_ao_acaso() from public, anon, authenticated;
