-- O índice da ligação da versão em uso (aviso de desempenho do Supabase).
create index modelos_em_uso_versao on public.modelos_em_uso (organizacao_id, lugar, versao);
