-- As instruções ganham o tipo "documento", o manual em PDF (caderno docs/cadernos/2026-10-21-a-vida-da-casa.md,
-- decisão 17). A restrição dos tipos troca-se pela de quatro.

alter table public.instrucoes drop constraint instrucoes_tipo_check;
alter table public.instrucoes add constraint instrucoes_tipo_check
  check (tipo in ('video', 'embutido', 'ligacao', 'documento'));
