-- O índice da ligação de uma anónima à sua ocorrência (aviso de desempenho do Supabase).
create index ocorrencias_anonimas_ocorrencia on public.ocorrencias_anonimas (ocorrencia_id, organizacao_id);
