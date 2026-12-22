-- Três recusas escreviam a data do fim do prazo sem o "a" que a app lhe põe ("no fim do prazo, a 30 Nov 2026",
-- src/contratos/cessacao.ts): com "30/11/2026" lia-se como aposto, com "30 Nov 2026" não. Trocas exactas sobre o
-- corpo em vigor, como na 20261015054817, e cada uma recusa se não encaixar uma vez.
create function pg_temp.trocar(def text, o text, n text, vezes int) returns text language plpgsql as $t$
begin
  if (length(def) - length(replace(def, o, ''))) <> vezes * length(o) then raise exception 'troca falhou: %', o; end if;
  return replace(def, o, n);
end $t$;
do $do$
declare
  def text;
begin
  def := pg_get_functiondef('privado.terminar_contrato'::regproc);
  def := pg_temp.trocar(def, '    raise exception ''O contrato não pode acabar depois do prazo, %.'', privado.dia(k.fim) using errcode = ''P0001'';',
    '    raise exception ''O contrato não pode acabar depois do prazo, a %.'', privado.dia(k.fim) using errcode = ''P0001'';', 1);
  def := pg_temp.trocar(def, '    raise exception ''Sem renovação, o contrato acaba no fim do prazo, %.'', privado.dia(k.fim)',
    '    raise exception ''Sem renovação, o contrato acaba no fim do prazo, a %.'', privado.dia(k.fim)', 1);
  execute def;
  def := pg_get_functiondef('privado.registar_saida'::regproc);
  def := pg_temp.trocar(def, 'antes do fim do prazo, %. Registe primeiro como acaba o contrato.''',
    'antes do fim do prazo, a %. Registe primeiro como acaba o contrato.''', 1);
  execute def;
end
$do$;
