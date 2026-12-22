-- As funções do residente nas ocorrências passam para o esquema privado, que a API
-- não mostra, e o esquema público fica com portas simples que correm com as
-- permissões de quem chama (o aviso de segurança do Supabase sobre funções com
-- permissões elevadas no esquema público).
alter function public.levantar_ocorrencia(jsonb) set schema privado;
alter function public.corrigir_ocorrencia(jsonb) set schema privado;
alter function public.eliminar_ocorrencia(text) set schema privado;
revoke execute on function privado.levantar_ocorrencia(jsonb) from public, anon;
revoke execute on function privado.corrigir_ocorrencia(jsonb) from public, anon;
revoke execute on function privado.eliminar_ocorrencia(text) from public, anon;
grant execute on function privado.levantar_ocorrencia(jsonb) to authenticated;
grant execute on function privado.corrigir_ocorrencia(jsonb) to authenticated;
grant execute on function privado.eliminar_ocorrencia(text) to authenticated;

create function public.levantar_ocorrencia(ocorrencia jsonb)
returns void language sql security invoker set search_path = ''
as $$ select privado.levantar_ocorrencia(ocorrencia); $$;
create function public.corrigir_ocorrencia(ocorrencia jsonb)
returns void language sql security invoker set search_path = ''
as $$ select privado.corrigir_ocorrencia(ocorrencia); $$;
create function public.eliminar_ocorrencia(qual text)
returns void language sql security invoker set search_path = ''
as $$ select privado.eliminar_ocorrencia(qual); $$;
revoke execute on function public.levantar_ocorrencia(jsonb) from public, anon;
revoke execute on function public.corrigir_ocorrencia(jsonb) from public, anon;
revoke execute on function public.eliminar_ocorrencia(text) from public, anon;
grant execute on function public.levantar_ocorrencia(jsonb) to authenticated;
grant execute on function public.corrigir_ocorrencia(jsonb) to authenticated;
grant execute on function public.eliminar_ocorrencia(text) to authenticated;
