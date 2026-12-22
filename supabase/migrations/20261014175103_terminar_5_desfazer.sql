-- Terminar e renovar um contrato: desfazer uma cessação, até ao dia em que produz efeito (o inquilino mudou de
-- ideias). A cessação desfeita não se apaga: fica marcada, com quem a desfez e quando, e um contrato pode voltar a
-- ter outra. Só uma por contrato está em vigor de cada vez. (Também porque o conector do Supabase pede confirmação
-- a qualquer instrução que apague linhas.)

alter table public.cessacoes add column id text not null default privado.novo_id('ce-');
alter table public.cessacoes add column desfeita_em timestamptz;
alter table public.cessacoes add column desfeita_por uuid references auth.users (id) on delete set null;
alter table public.cessacoes drop constraint cessacoes_pkey;
alter table public.cessacoes add primary key (id);
create unique index cessacoes_uma_em_vigor on public.cessacoes (contrato_id, organizacao_id) where desfeita_em is null;
create index cessacoes_desfeita_por on public.cessacoes (desfeita_por);

create or replace function privado.terminar_contrato(cessacao jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  k public.contratos;
  casa text;
  qual text := cessacao ->> 'forma';
  recebida date := nullif(cessacao ->> 'comunicada_em', '')::date;
  como text := nullif(cessacao ->> 'meio', '');
  efeito date := nullif(cessacao ->> 'efeito_em', '')::date;
  escrita text := nullif(btrim(coalesce(cessacao ->> 'nota', '')), '');
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  renovacao public.contratos;
  canceladas integer;
begin
  select * into k from public.contratos x where x.id = cessacao ->> 'contrato_id' for update;
  if not found or not (k.organizacao_id in (select privado.minhas_organizacoes()) or privado.e_superadmin()) then
    raise exception 'Só a gestão do contrato o termina.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.cessacoes c
    where c.contrato_id = k.id and c.organizacao_id = k.organizacao_id and c.desfeita_em is null
  ) then
    raise exception 'Este contrato já tem a cessação registada. Para a mudar, desfaça-a primeiro.' using errcode = 'P0001';
  end if;
  if qual is null or qual not in ('denuncia', 'revogacao', 'resolucao', 'caducidade') then
    raise exception 'Escolha como acaba o contrato.' using errcode = 'P0001';
  end if;
  if como is not null and como not in ('email', 'carta-registada', 'em-mao', 'outro') then
    raise exception 'Escolha como chegou a comunicação.' using errcode = 'P0001';
  end if;
  if efeito is null then
    raise exception 'Escreva o dia em que o contrato acaba.' using errcode = 'P0001';
  end if;
  if efeito > k.fim then
    raise exception 'O contrato não pode acabar depois do prazo, %.', to_char(k.fim, 'DD/MM/YYYY') using errcode = 'P0001';
  end if;
  if efeito < k.inicio - 1 then
    raise exception 'O contrato não pode acabar antes de começar, a %.', to_char(k.inicio, 'DD/MM/YYYY')
      using errcode = 'P0001';
  end if;
  if qual = 'caducidade' and efeito <> k.fim then
    raise exception 'Sem renovação, o contrato acaba no fim do prazo, %.', to_char(k.fim, 'DD/MM/YYYY')
      using errcode = 'P0001';
  end if;
  if qual <> 'caducidade' and recebida is null then
    raise exception 'Escreva o dia em que a comunicação chegou.' using errcode = 'P0001';
  end if;
  if recebida > hoje then
    raise exception 'A comunicação não pode ter chegado depois de hoje.' using errcode = 'P0001';
  end if;
  if char_length(escrita) > 1000 then
    raise exception 'A nota vai até 1000 caracteres.' using errcode = 'P0001';
  end if;
  -- Uma renovação assinada promete a unidade aos mesmos titulares no dia a seguir ao prazo: terminar antes deixava
  -- um vazio entre os dois, com a renovação a dizer que não o há.
  select * into renovacao from public.contratos x
  where x.renova_de = k.id and x.organizacao_id = k.organizacao_id limit 1;
  if found then
    raise exception 'Este contrato já tem uma renovação assinada, a começar a %. Termine primeiro a renovação.',
      to_char(renovacao.inicio, 'DD/MM/YYYY') using errcode = 'P0001';
  end if;

  insert into public.cessacoes (organizacao_id, contrato_id, forma, comunicada_em, meio, efeito_em, nota)
  values (k.organizacao_id, k.id, qual, recebida, como, efeito, escrita);
  update public.contratos set termina_em = efeito where id = k.id and organizacao_id = k.organizacao_id;

  -- As reservas que os titulares marcaram nos espaços desta casa para depois do último dia cancelam-se, como as de um
  -- fecho, com o contrato no lugar do fecho: quem as tinha lê porquê. Ficam as de quem tem outro contrato na mesma
  -- casa nesse dia (quem muda de quarto).
  select u.casa_id into casa from public.unidades u where u.id = k.unidade_id and u.organizacao_id = k.organizacao_id;
  update public.reservas r set cancelamento = jsonb_build_object(
    'contratoId', k.id, 'fechoId', '', 'motivo', 'O contrato acaba a ' || to_char(efeito, 'DD/MM/YYYY') || '.',
    'de', '', 'ate', '', 'autor', 'A gestão', 'canceladaEm', to_char(now() at time zone 'Europe/Lisbon', 'YYYY-MM-DD"T"HH24:MI'))
  from public.zonas z
  where z.id = r.zona_id and z.casa_id = casa and r.cancelamento is null and r.fim > now()
    and (r.inicio at time zone 'Europe/Lisbon')::date > efeito
    and r.inquilino_id in (select t.inquilino_id from public.contrato_titulares t where t.contrato_id = k.id)
    and not exists (
      select 1 from public.contrato_titulares t2
      join public.contratos k2 on k2.id = t2.contrato_id
      join public.unidades u2 on u2.id = k2.unidade_id and u2.organizacao_id = k2.organizacao_id
      where t2.inquilino_id = r.inquilino_id and k2.id <> k.id and u2.casa_id = casa
        and k2.inicio <= (r.inicio at time zone 'Europe/Lisbon')::date
        and coalesce(k2.termina_em, k2.fim) >= (r.inicio at time zone 'Europe/Lisbon')::date
    );
  get diagnostics canceladas = row_count;
  return canceladas;
end;
$$;

-- Desfazer: até ao dia de efeito, inclusive. As reservas canceladas não voltam (quem as tinha já foi avisado), como
-- nos fechos. Recusa-se quando a unidade já tem outro contrato a começar depois do efeito.
create function privado.desfazer_cessacao(qual text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.cessacoes;
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
begin
  select * into c from public.cessacoes x where x.contrato_id = qual and x.desfeita_em is null for update;
  if not found or not (c.organizacao_id in (select privado.minhas_organizacoes()) or privado.e_superadmin()) then
    raise exception 'Este contrato não tem cessação registada.' using errcode = 'P0001';
  end if;
  if c.efeito_em < hoje then
    raise exception 'O contrato já acabou, a %: a cessação já não se desfaz.', to_char(c.efeito_em, 'DD/MM/YYYY')
      using errcode = 'P0001';
  end if;
  begin
    update public.contratos set termina_em = null where id = c.contrato_id and organizacao_id = c.organizacao_id;
  exception when exclusion_violation then
    raise exception 'A unidade já tem outro contrato a começar depois de %: a cessação não se desfaz.',
      to_char(c.efeito_em, 'DD/MM/YYYY') using errcode = 'P0001';
  end;
  update public.cessacoes set desfeita_em = now(), desfeita_por = auth.uid() where id = c.id;
end;
$$;
revoke execute on function privado.desfazer_cessacao(text) from public, anon;
grant execute on function privado.desfazer_cessacao(text) to authenticated;

create function public.desfazer_cessacao(qual text)
returns void language sql security invoker set search_path = ''
as $$ select privado.desfazer_cessacao(qual); $$;
revoke execute on function public.desfazer_cessacao(text) from public, anon;
grant execute on function public.desfazer_cessacao(text) to authenticated;
