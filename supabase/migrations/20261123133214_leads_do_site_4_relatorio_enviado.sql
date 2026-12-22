-- O relatório da calculadora segue sozinho para a pessoa que o pediu (função lead-do-site). Guarda-se quando o Resend o
-- aceitou, como o avisado_em do aviso a info@hooses.com.
alter table public.leads_do_site add column if not exists relatorio_enviado_em timestamptz;
