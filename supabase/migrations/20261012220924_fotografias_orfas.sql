-- Correcção à migração das ocorrências: o residente não conseguia apagar as
-- fotografias de uma ocorrência que acabou de eliminar (ou que a base recusou ao
-- levantar), porque a regra só o deixava apagar as das ocorrências que existem, e
-- ela já não existia. Passa a poder apagar também as que já não são de ocorrência
-- nenhuma, na organização onde mora.
create function privado.ocorrencia_existe(qual text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.ocorrencias o where o.id = qual);
$$;
revoke execute on function privado.ocorrencia_existe(text) from public;
grant execute on function privado.ocorrencia_existe(text) to authenticated;

drop policy "O autor e a gestão apagam fotografias das ocorrências" on storage.objects;
create policy "O autor e a gestão apagam fotografias das ocorrências"
  on storage.objects for delete to authenticated
  using (bucket_id = 'ocorrencias' and (
    (storage.foldername(name))[1] in (select privado.minhas_organizacoes()) or (select privado.e_superadmin())
    or (storage.foldername(name))[2] in (select privado.minhas_ocorrencias())
    or ((storage.foldername(name))[1] in (select privado.organizacoes_onde_moro())
      and not privado.ocorrencia_existe((storage.foldername(name))[2]))));
