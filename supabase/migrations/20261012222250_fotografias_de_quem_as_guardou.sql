-- Correcção à correcção das fotografias das ocorrências: o armazenamento só apaga um
-- ficheiro a quem também o pode ler, e a regra das fotografias "órfãs" valia só para
-- apagar. Passa a ser mais simples: quem guardou uma fotografia pode sempre lê-la e
-- apagá-la (owner_id, que o armazenamento preenche), e a regra das órfãs sai.
drop policy "A gestão e o autor leem as fotografias das ocorrências" on storage.objects;
create policy "A gestão e o autor leem as fotografias das ocorrências"
  on storage.objects for select to authenticated
  using (bucket_id = 'ocorrencias' and (
    (storage.foldername(name))[1] in (select privado.minhas_organizacoes()) or (select privado.e_superadmin())
    or (storage.foldername(name))[2] in (select privado.minhas_ocorrencias())
    or owner_id = (select auth.uid())::text));

drop policy "O autor e a gestão apagam fotografias das ocorrências" on storage.objects;
create policy "O autor e a gestão apagam fotografias das ocorrências"
  on storage.objects for delete to authenticated
  using (bucket_id = 'ocorrencias' and (
    (storage.foldername(name))[1] in (select privado.minhas_organizacoes()) or (select privado.e_superadmin())
    or (storage.foldername(name))[2] in (select privado.minhas_ocorrencias())
    or owner_id = (select auth.uid())::text));

drop function privado.ocorrencia_existe(text);
