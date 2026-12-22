-- Da revisão da calculadora: o consentimento grava-se com a versão do texto que a pessoa aceitou, e o das novidades
-- com o dia em que se deu; o consentimento_em deixa de ter valor por omissão (escreve-o a função, depois de o
-- conferir). O índice do limite por email passa a servir a consulta, que filtra pelo email já em minúsculas.
alter table public.leads_do_site
  add column versao_do_consentimento text not null default 'sem versão' check (char_length(versao_do_consentimento) <= 20),
  add column novidades_em timestamptz,
  alter column consentimento_em drop default;
create index leads_do_site_email_criado_2 on public.leads_do_site (email, criado_em desc);
create index leads_do_site_criado on public.leads_do_site (criado_em desc);
