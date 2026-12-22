-- As datas e os valores das mensagens da base escritos como a app os escreve: "1 Set 2025" e não
-- "01/09/2025", "19 Out" e não "19/10", "Setembro de 2026" e não "09/2026", e "1 640,00 €" com o espaço fino
-- nos milhares e o espaço inquebrável antes do €, como o euros() de src/lib/formato.ts. Estavam no "Por
-- decidir" do CLAUDE.md: as recusas das funções apareciam nas folhas ao lado das datas da app.
--
-- Quatro funções de formato, puras, e as dez funções que escreviam datas ou valores numa recusa (ou no motivo
-- do cancelamento de uma reserva, no terminar_contrato) a usá-las. As dez mudam por trocas exactas, linha a
-- linha, sobre o corpo em vigor (pg_get_functiondef), e cada troca recusa se não encaixar o número de vezes
-- esperado: assim a migração cabe no conector do Supabase sem repetir 38 KB de funções. O corpo que fica foi
-- conferido pelo md5 contra a versão expandida (a última migração de cada uma, com as mesmas trocas), e a
-- versão em vigor destas dez lê-se na base, com pg_get_functiondef. Os limites escritos à mão nas recusas
-- ("de 0,01 € a 99 999,99 €") ficam como estão, como os da app.

-- "1 Set 2025", como o data() e o dia() da app: o dia sem zero à esquerda e o mês em três letras, com
-- maiúscula.
create function privado.dia(d date)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select extract(day from d)::int || ' '
    || (array['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'])[extract(month from d)::int]
    || ' ' || extract(year from d)::int;
$$;

-- "19 Out", sem o ano, como o diaEMes() da app.
create function privado.dia_e_mes(d date)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select extract(day from d)::int || ' '
    || (array['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'])[extract(month from d)::int];
$$;

-- "Setembro de 2026", de um mês "AAAA-MM", como a ficha do contrato o escreve.
create function privado.mes_por_extenso(mes text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select (array['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro',
      'Novembro', 'Dezembro'])[substr(mes, 6, 2)::int]
    || ' de ' || substr(mes, 1, 4);
$$;

-- "1 640,00 €": os milhares separados por espaço fino inquebrável (U+202F) e o € depois de um espaço
-- inquebrável (U+00A0), como o euros() da app.
create function privado.euros(v numeric)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select case when v < 0 then '-' else '' end
    || replace(replace(to_char(abs(v), 'FM999,999,999,990.00'), ',', chr(8239)), '.', ',')
    || chr(160) || '€';
$$;

revoke execute on function privado.dia(date) from public, anon;
revoke execute on function privado.dia_e_mes(date) from public, anon;
revoke execute on function privado.mes_por_extenso(text) from public, anon;
revoke execute on function privado.euros(numeric) from public, anon;
grant execute on function privado.dia(date) to authenticated;
grant execute on function privado.dia_e_mes(date) to authenticated;
grant execute on function privado.mes_por_extenso(text) to authenticated;
grant execute on function privado.euros(numeric) to authenticated;

create function pg_temp.trocar(def text, o text, n text, vezes int) returns text language plpgsql as $t$
begin
  if (length(def) - length(replace(def, o, ''))) <> vezes * length(o) then raise exception 'troca falhou: %', o; end if;
  return replace(def, o, n);
end $t$;
do $do$
declare
  def text;
begin
  def := pg_get_functiondef('privado.conferir_o_renovado'::regproc);
  def := pg_temp.trocar(def, '      to_char(a.termina_em, ''DD/MM/YYYY'') using errcode = ''P0001'';',
    '      privado.dia(a.termina_em) using errcode = ''P0001'';', 1);
  execute def;
  def := pg_get_functiondef('privado.desfazer_cessacao'::regproc);
  def := pg_temp.trocar(def, '    raise exception ''O contrato já acabou, a %: a cessação já não se desfaz.'', to_char(c.efeito_em, ''DD/MM/YYYY'')',
    '    raise exception ''O contrato já acabou, a %: a cessação já não se desfaz.'', privado.dia(c.efeito_em)', 1);
  def := pg_temp.trocar(def, '        to_char(coalesce(renovado.termina_em, renovado.fim), ''DD/MM/YYYY'') using errcode = ''P0001'';',
    '        privado.dia(coalesce(renovado.termina_em, renovado.fim)) using errcode = ''P0001'';', 1);
  def := pg_temp.trocar(def, '      to_char(c.efeito_em, ''DD/MM/YYYY'') using errcode = ''P0001'';',
    '      privado.dia(c.efeito_em) using errcode = ''P0001'';', 1);
  execute def;
  def := pg_get_functiondef('privado.desfazer_liquidacao'::regproc);
  def := pg_temp.trocar(def, '      to_char(to_date(mes_marcado || ''-01'', ''YYYY-MM-DD''), ''MM/YYYY'') using errcode = ''P0001'';',
    '      privado.mes_por_extenso(mes_marcado) using errcode = ''P0001'';', 1);
  execute def;
  def := pg_get_functiondef('privado.liquidar_caucao'::regproc);
  def := pg_temp.trocar(def, '      to_char(k.caucao_recebida_em, ''DD/MM/YYYY'') using errcode = ''P0001'';',
    '      privado.dia(k.caucao_recebida_em) using errcode = ''P0001'';', 1);
  def := pg_temp.trocar(def, '    raise exception ''O valor congelado vai de 0 até à caução, % €.'', replace(to_char(k.caucao, ''FM9999990.00''), ''.'', '','')',
    '    raise exception ''O valor congelado vai de 0 até à caução, %.'', privado.euros(k.caucao)', 1);
  execute def;
  def := pg_get_functiondef('privado.marcar_reserva'::regproc);
  def := pg_temp.trocar(def, '      case when antecedencia = 1 then ''dia'' else ''dias'' end, to_char(hoje + antecedencia, ''DD/MM'')',
    '      case when antecedencia = 1 then ''dia'' else ''dias'' end, privado.dia_e_mes(hoje + antecedencia)', 1);
  execute def;
  def := pg_get_functiondef('privado.mudar_congelado'::regproc);
  def := pg_temp.trocar(def, '      raise exception ''O acerto não pode ser antes da liquidação, a %.'', to_char(l.liquidada_em, ''DD/MM/YYYY'')',
    '      raise exception ''O acerto não pode ser antes da liquidação, a %.'', privado.dia(l.liquidada_em)', 1);
  execute def;
  def := pg_get_functiondef('privado.registar_devolucao'::regproc);
  def := pg_temp.trocar(def, '      to_char(k.caucao_recebida_em, ''DD/MM/YYYY'') using errcode = ''P0001'';',
    '      privado.dia(k.caucao_recebida_em) using errcode = ''P0001'';', 1);
  def := pg_temp.trocar(def, '    raise exception ''O que se devolve não pode passar o que a liquidação deixa devolver, % €. Para devolver mais, desfaça a liquidação e faça-a outra vez.'',',
    '    raise exception ''O que se devolve não pode passar o que a liquidação deixa devolver, %. Para devolver mais, desfaça a liquidação e faça-a outra vez.'',', 1);
  def := pg_temp.trocar(def, '      replace(to_char(greatest(0, pode - ja), ''FM9999990.00''), ''.'', '','') using errcode = ''P0001'';',
    '      privado.euros(greatest(0, pode - ja)) using errcode = ''P0001'';', 1);
  execute def;
  def := pg_get_functiondef('privado.registar_divida_paga'::regproc);
  def := pg_temp.trocar(def, '      raise exception ''A dívida não pode ter sido paga antes da liquidação, a %.'', to_char(l.liquidada_em, ''DD/MM/YYYY'')',
    '      raise exception ''A dívida não pode ter sido paga antes da liquidação, a %.'', privado.dia(l.liquidada_em)', 1);
  execute def;
  def := pg_get_functiondef('privado.registar_saida'::regproc);
  def := pg_temp.trocar(def, '      to_char(k.fim, ''DD/MM/YYYY'') using errcode = ''P0001'';',
    '      privado.dia(k.fim) using errcode = ''P0001'';', 1);
  def := pg_temp.trocar(def, '      to_char(k.inicio, ''DD/MM/YYYY'') using errcode = ''P0001'';',
    '      privado.dia(k.inicio) using errcode = ''P0001'';', 2);
  execute def;
  def := pg_get_functiondef('privado.terminar_contrato'::regproc);
  def := pg_temp.trocar(def, '    raise exception ''O contrato não pode acabar depois do prazo, %.'', to_char(k.fim, ''DD/MM/YYYY'') using errcode = ''P0001'';',
    '    raise exception ''O contrato não pode acabar depois do prazo, %.'', privado.dia(k.fim) using errcode = ''P0001'';', 1);
  def := pg_temp.trocar(def, '    raise exception ''O contrato não pode acabar antes de começar, a %.'', to_char(k.inicio, ''DD/MM/YYYY'')',
    '    raise exception ''O contrato não pode acabar antes de começar, a %.'', privado.dia(k.inicio)', 1);
  def := pg_temp.trocar(def, '    raise exception ''O contrato já começou, a %: não pode acabar antes disso.'', to_char(k.inicio, ''DD/MM/YYYY'')',
    '    raise exception ''O contrato já começou, a %: não pode acabar antes disso.'', privado.dia(k.inicio)', 1);
  def := pg_temp.trocar(def, '    raise exception ''Sem renovação, o contrato acaba no fim do prazo, %.'', to_char(k.fim, ''DD/MM/YYYY'')',
    '    raise exception ''Sem renovação, o contrato acaba no fim do prazo, %.'', privado.dia(k.fim)', 1);
  def := pg_temp.trocar(def, '    raise exception ''O contrato não pode acabar antes de a comunicação chegar, a %.'', to_char(recebida, ''DD/MM/YYYY'')',
    '    raise exception ''O contrato não pode acabar antes de a comunicação chegar, a %.'', privado.dia(recebida)', 1);
  def := pg_temp.trocar(def, '      to_char(renovacao.inicio, ''DD/MM/YYYY'') using errcode = ''P0001'';',
    '      privado.dia(renovacao.inicio) using errcode = ''P0001'';', 1);
  def := pg_temp.trocar(def, '    ''contratoId'', k.id, ''fechoId'', '''', ''motivo'', ''O contrato acaba a '' || to_char(efeito, ''DD/MM/YYYY'') || ''.'',',
    '    ''contratoId'', k.id, ''fechoId'', '''', ''motivo'', ''O contrato acaba a '' || privado.dia(efeito) || ''.'',', 1);
  execute def;
end
$do$;
