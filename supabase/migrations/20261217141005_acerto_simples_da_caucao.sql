-- O acerto simples da caução, e o caso encerrado (o Bruno, a 17 de Dezembro de 2026: "quero que a aplicação me permita de
-- uma forma mais intuitiva gerir essa informação"; "dei o caso por encerrado, não me faz mais sentido aparecer como caso
-- ativo"). Por baixo é a liquidação de sempre: num gesto só, o que se devolveu e o que se reteve.

-- 1. O que a gestão decidiu sobre um contrato que acabou. Só a gestão o lê: o inquilino não vê a nota nem o motivo.
create table if not exists public.casos_dos_contratos (
  contrato_id text primary key,
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  encerrado_em date,
  motivo text check (char_length(motivo) <= 120),
  nota text check (char_length(nota) <= 1000),
  -- Os consumos acima do limite não se cobram a quem saiu: acertou-se a caução sem eles.
  sem_consumos boolean not null default false,
  mudado_em timestamptz not null default now(),
  foreign key (contrato_id, organizacao_id) references public.contratos (id, organizacao_id) on delete cascade
);
create index if not exists casos_dos_contratos_organizacao on public.casos_dos_contratos (organizacao_id);
alter table public.casos_dos_contratos enable row level security;
revoke all on public.casos_dos_contratos from public, anon, authenticated;
grant select on public.casos_dos_contratos to authenticated;
create policy "A gestão da organização lê os casos" on public.casos_dos_contratos for select to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));
alter publication supabase_realtime add table public.casos_dos_contratos;

-- 2. Encerrar e reabrir. Não apaga nem perdoa nada: o contrato só deixa de ser trabalho.
create or replace function privado.encerrar_caso(qual text, escrita text)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  k public.contratos := privado.contrato_da_gestao(qual, 'Só a gestão do contrato encerra o caso.');
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  a_nota text := nullif(btrim(coalesce(escrita, '')), '');
begin
  if coalesce(k.termina_em, k.fim) >= hoje and coalesce(k.termina_em, k.fim) >= k.inicio
    and not exists (select 1 from public.saidas s where s.contrato_id = k.id and s.desfeita_em is null) then
    raise exception 'Só se encerra um contrato que já acabou.' using errcode = 'P0001';
  end if;
  if char_length(a_nota) > 1000 then
    raise exception 'A nota vai até 1000 caracteres.' using errcode = 'P0001';
  end if;
  insert into public.casos_dos_contratos as c (contrato_id, organizacao_id, encerrado_em, nota)
  values (k.id, k.organizacao_id, hoje, a_nota)
  on conflict (contrato_id) do update
  set encerrado_em = hoje, nota = coalesce(excluded.nota, c.nota), mudado_em = now();
end;
$function$;

create or replace function privado.reabrir_caso(qual text)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  k public.contratos := privado.contrato_da_gestao(qual, 'Só a gestão do contrato reabre o caso.');
begin
  update public.casos_dos_contratos set encerrado_em = null, mudado_em = now() where contrato_id = k.id;
end;
$function$;

-- 3. Acertar: o que se devolveu e o que se reteve desta vez. O que sobrar fica por devolver, para outra vez.
create or replace function privado.acertar_caucao(acerto jsonb)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  k public.contratos := privado.contrato_da_gestao(acerto ->> 'contrato_id', 'Só a gestão do contrato acerta a caução.');
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  em date := nullif(acerto ->> 'em', '')::date;
  devolvido numeric := coalesce((acerto ->> 'devolvido')::numeric, 0);
  partes jsonb := coalesce(acerto -> 'retido', '[]'::jsonb);
  retido numeric := 0;
  o_motivo text := nullif(btrim(coalesce(acerto ->> 'motivo', '')), '');
  a_nota text := nullif(btrim(coalesce(acerto ->> 'nota', '')), '');
  l public.liquidacoes;
  nova boolean := false;
  ja numeric;
  pode numeric;
  p jsonb;
  n integer;
begin
  if em is null then
    raise exception 'Escreva o dia.' using errcode = 'P0001';
  end if;
  if em > hoje then
    raise exception 'O dia não pode ser depois de hoje.' using errcode = 'P0001';
  end if;
  if jsonb_typeof(partes) <> 'array' or jsonb_array_length(partes) > 2 then
    raise exception 'O que se reteve não se deixa ler.' using errcode = 'P0001';
  end if;
  if devolvido <> 0 and not privado.e_valor(acerto -> 'devolvido') then
    raise exception 'O valor devolvido vai de 0,01 € a 99 999,99 €, com cêntimos no máximo.' using errcode = 'P0001';
  end if;
  if char_length(a_nota) > 1000 or char_length(o_motivo) > 120 then
    raise exception 'A nota vai até 1000 caracteres.' using errcode = 'P0001';
  end if;
  for p in select x from jsonb_array_elements(partes) x loop
    if coalesce(p ->> 'tipo', '') not in ('renda', 'preaviso', 'penal', 'dano', 'limpeza', 'outra')
      or nullif(btrim(coalesce(p ->> 'descricao', '')), '') is null or char_length(p ->> 'descricao') > 200
      or nullif(btrim(coalesce(p ->> 'motivo', '')), '') is null or char_length(p ->> 'motivo') > 500
      or (p ? 'mes' and (p ->> 'tipo' <> 'renda' or coalesce(p ->> 'mes', '') !~ '^\d{4}-(0[1-9]|1[0-2])$')) then
      raise exception 'O que se reteve não se deixa ler.' using errcode = 'P0001';
    end if;
    if not privado.e_valor(p -> 'valor') then
      raise exception 'O valor retido vai de 0,01 € a 99 999,99 €, com cêntimos no máximo.' using errcode = 'P0001';
    end if;
    retido := retido + (p ->> 'valor')::numeric;
  end loop;
  if devolvido = 0 and retido = 0 then
    raise exception 'Diga quanto devolveu, ou com quanto ficou.' using errcode = 'P0001';
  end if;

  select * into l from public.liquidacoes x where x.contrato_id = k.id and x.desfeita_em is null for update;
  if not found then
    -- Uma caução que nunca se registou como recebida dá-se por recebida no início do contrato: só se acerta uma que entrou.
    if k.caucao_recebida_em is null then
      update public.contratos set caucao_recebida_em = least(k.inicio, em) where id = k.id;
    end if;
    if k.caucao_devolvida is not null then
      perform privado.reabrir_caucao(k.id);
    end if;
    perform privado.liquidar_caucao(jsonb_build_object('contrato_id', k.id, 'liquidada_em', to_char(em, 'YYYY-MM-DD'),
      'congelado', 0, 'parcelas', '[]'::jsonb));
    select * into l from public.liquidacoes x where x.contrato_id = k.id and x.desfeita_em is null for update;
    -- Os consumos acima do limite, que a liquidação punha numa parcela, não se descontam: conta o que a gestão diz.
    if jsonb_array_length(l.parcelas) > 0 then
      update public.liquidacoes set parcelas = '[]'::jsonb where id = l.id returning * into l;
    end if;
    nova := true;
  end if;

  select coalesce(sum(d.valor), 0) into ja from public.devolucoes_de_caucao d
  where d.contrato_id = k.id and d.desfeita_em is null;
  pode := greatest(0, privado.a_devolver_da_liquidacao(l, k.caucao) - ja);
  if devolvido + retido > pode then
    raise exception 'O que devolveu e o que reteve passam o que falta acertar da caução, %.', privado.euros(pode)
      using errcode = 'P0001';
  end if;

  if retido > 0 then
    n := jsonb_array_length(l.parcelas);
    -- Retida mais tarde, sem nada retido antes: conta no dia em que se decidiu.
    update public.liquidacoes x set
      parcelas = x.parcelas || (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', 's' || (n + o), 'tipo', e ->> 'tipo',
        'descricao', btrim(e ->> 'descricao'), 'valor', (e ->> 'valor')::numeric, 'mes', e ->> 'mes',
        'motivo', btrim(e ->> 'motivo'))) order by o) from jsonb_array_elements(partes) with ordinality as t(e, o)),
      liquidada_em = case when n = 0 and x.congelado = 0 and em > x.liquidada_em then em else x.liquidada_em end
    where x.id = l.id;
  end if;
  if devolvido > 0 then
    perform privado.registar_devolucao(jsonb_build_object('contrato_id', k.id, 'data', to_char(em, 'YYYY-MM-DD'),
      'valor', devolvido));
  end if;

  insert into public.casos_dos_contratos as c (contrato_id, organizacao_id, motivo, nota, sem_consumos)
  values (k.id, k.organizacao_id, o_motivo, a_nota, nova)
  on conflict (contrato_id) do update set motivo = coalesce(excluded.motivo, c.motivo),
    nota = coalesce(excluded.nota, c.nota), sem_consumos = c.sem_consumos or excluded.sem_consumos,
    encerrado_em = null, mudado_em = now();
  if privado.sim(acerto -> 'encerrar') then
    perform privado.encerrar_caso(k.id, null);
  end if;
end;
$function$;

-- 4. Recomeçar: desfaz as devoluções, a liquidação e o caso, de uma vez. Nada se apaga, fica marcado como desfeito.
create or replace function privado.recomecar_caucao(qual text)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  k public.contratos := privado.contrato_da_gestao(qual, 'Só a gestão do contrato acerta a caução.');
  d text;
begin
  for d in select x.id from public.devolucoes_de_caucao x where x.contrato_id = k.id and x.desfeita_em is null
    order by x.data desc, x.registada_em desc loop
    perform privado.desfazer_devolucao(d);
  end loop;
  perform privado.desfazer_liquidacao(k.id);
  update public.casos_dos_contratos set encerrado_em = null, motivo = null, nota = null, sem_consumos = false,
    mudado_em = now() where contrato_id = k.id;
end;
$function$;

create or replace function public.encerrar_caso(qual text, escrita text) returns void language sql set search_path to ''
as $function$ select privado.encerrar_caso(qual, escrita); $function$;
create or replace function public.reabrir_caso(qual text) returns void language sql set search_path to ''
as $function$ select privado.reabrir_caso(qual); $function$;
create or replace function public.acertar_caucao(acerto jsonb) returns void language sql set search_path to ''
as $function$ select privado.acertar_caucao(acerto); $function$;
create or replace function public.recomecar_caucao(qual text) returns void language sql set search_path to ''
as $function$ select privado.recomecar_caucao(qual); $function$;

revoke all on function privado.encerrar_caso(text, text), privado.reabrir_caso(text), privado.acertar_caucao(jsonb),
  privado.recomecar_caucao(text), public.encerrar_caso(text, text), public.reabrir_caso(text),
  public.acertar_caucao(jsonb), public.recomecar_caucao(text) from public, anon;
grant execute on function privado.encerrar_caso(text, text), privado.reabrir_caso(text), privado.acertar_caucao(jsonb),
  privado.recomecar_caucao(text), public.encerrar_caso(text, text), public.reabrir_caso(text),
  public.acertar_caucao(jsonb), public.recomecar_caucao(text) to authenticated;
