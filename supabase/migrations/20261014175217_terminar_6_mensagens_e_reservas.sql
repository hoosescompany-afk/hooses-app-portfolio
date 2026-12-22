-- Terminar e renovar um contrato: escrever no grupo e à parte, e marcar uma reserva, pelo fim efectivo. Quem mora
-- hoje e os titulares do quarto num dia contam até coalesce(termina_em, fim), e o dia de uma reserva tem de caber num
-- contrato da pessoa nesta casa (quem sai a 30 não marca o estendal para dia 2).

-- Escrever no grupo e à parte: quem mora hoje é pelo fim efectivo.
create or replace function privado.enviar_mensagem(mensagem jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  quem text := mensagem ->> 'autor_id';
  destino text := nullif(mensagem ->> 'para', '');
  casa public.casas;
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  mora_hoje boolean;
begin
  if quem is null or quem = 'gestao' or not privado.pode_agir_como(quem) then
    raise exception 'Só o próprio residente escreve em seu nome.' using errcode = 'P0001';
  end if;
  select c.* into casa from public.casas c where c.id = mensagem ->> 'casa_id';
  if not found then
    raise exception 'Esta casa já não existe.' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public.contrato_titulares t
    join public.contratos k on k.id = t.contrato_id
    join public.unidades u on u.id = k.unidade_id and u.organizacao_id = k.organizacao_id
    where t.inquilino_id = quem and u.casa_id = casa.id
  ) then
    raise exception 'Esta casa não é a de quem escreve.' using errcode = 'P0001';
  end if;
  select exists (
    select 1 from public.contrato_titulares t
    join public.contratos k on k.id = t.contrato_id
    join public.unidades u on u.id = k.unidade_id and u.organizacao_id = k.organizacao_id
    where t.inquilino_id = quem and u.casa_id = casa.id and k.inicio <= hoje and coalesce(k.termina_em, k.fim) >= hoje
  ) into mora_hoje;
  if destino is null and not mora_hoje then
    raise exception 'Só quem mora na casa escreve no grupo dela.' using errcode = 'P0001';
  end if;
  if destino is not null and destino <> 'gestao' then
    if not mora_hoje or not exists (
      select 1 from public.contrato_titulares t
      join public.contratos k on k.id = t.contrato_id
      join public.unidades u on u.id = k.unidade_id and u.organizacao_id = k.organizacao_id
      where t.inquilino_id = destino and u.casa_id = casa.id and k.inicio <= hoje
        and coalesce(k.termina_em, k.fim) >= hoje
    ) then
      raise exception 'Só se fala à parte com quem mora na casa hoje.' using errcode = 'P0001';
    end if;
  end if;
  if nullif(btrim(coalesce(mensagem ->> 'texto', '')), '') is null
    and jsonb_array_length(coalesce(mensagem -> 'anexos', '[]'::jsonb)) = 0 then
    raise exception 'A mensagem está vazia.' using errcode = 'P0001';
  end if;
  insert into public.mensagens (id, organizacao_id, casa_id, autor_id, para, texto, anexos)
  values (mensagem ->> 'id', casa.organizacao_id, casa.id, quem, destino,
    nullif(btrim(coalesce(mensagem ->> 'texto', '')), ''), coalesce(mensagem -> 'anexos', '[]'::jsonb));
end;
$$;

-- Marcar uma reserva: quem mora hoje e os titulares do quarto no dia são pelo fim efectivo, e o dia da reserva tem de
-- caber num contrato da pessoa nesta casa (quem sai a 30 não marca o estendal para dia 2).
create or replace function privado.marcar_reserva(reserva jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  quem text := reserva ->> 'inquilino_id';
  z public.zonas;
  duracao integer := (reserva ->> 'minutos')::integer;
  hoje date := (now() at time zone 'Europe/Lisbon')::date;
  hora_local timestamp := (reserva ->> 'inicio')::timestamp;
  dia date := (reserva ->> 'inicio')::timestamp::date;
  comeca timestamptz := privado.de_lisboa(reserva ->> 'inicio');
  acaba timestamptz;
  quarto text;
  abre integer;
  fecha integer;
  passo integer;
  minuto integer;
  usos integer;
  antecedencia integer;
begin
  if quem is null or not privado.pode_agir_como(quem) then
    raise exception 'Só o próprio residente marca uma reserva.' using errcode = 'P0001';
  end if;
  select * into z from public.zonas x where x.id = reserva ->> 'zona_id';
  if not found then
    raise exception 'Esse espaço já não existe.' using errcode = 'P0001';
  end if;
  if not z.reservavel then
    raise exception '% não se reserva.', z.nome using errcode = 'P0001';
  end if;
  if duracao is null or not (duracao = any (z.blocos)) then
    raise exception '% não se marca por esse tempo.', z.nome using errcode = 'P0001';
  end if;
  select k.unidade_id into quarto
  from public.contrato_titulares t
  join public.contratos k on k.id = t.contrato_id
  join public.unidades u on u.id = k.unidade_id and u.organizacao_id = k.organizacao_id
  where t.inquilino_id = quem and u.casa_id = z.casa_id and k.inicio <= hoje and coalesce(k.termina_em, k.fim) >= hoje
  limit 1;
  if not found then
    raise exception 'Só quem mora na casa marca os espaços dela.' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public.contrato_titulares t
    join public.contratos k on k.id = t.contrato_id
    join public.unidades u on u.id = k.unidade_id and u.organizacao_id = k.organizacao_id
    where t.inquilino_id = quem and u.casa_id = z.casa_id and k.inicio <= dia and coalesce(k.termina_em, k.fim) >= dia
  ) then
    raise exception 'Nesse dia já não mora na casa.' using errcode = 'P0001';
  end if;
  acaba := comeca + make_interval(mins => duracao);
  antecedencia := coalesce(z.antecedencia_maxima, 7);
  if dia < hoje then
    raise exception 'Esse dia já passou.' using errcode = 'P0001';
  end if;
  if dia > hoje + antecedencia then
    raise exception 'Marca-se com até % % de antecedência, até %.', antecedencia,
      case when antecedencia = 1 then 'dia' else 'dias' end, to_char(hoje + antecedencia, 'DD/MM')
      using errcode = 'P0001';
  end if;
  if z.limite is not null then
    select count(*) into usos
    from public.reservas r
    where r.zona_id = z.id and r.cancelamento is null
      and r.inquilino_id in (
        select t.inquilino_id from public.contrato_titulares t
        join public.contratos k on k.id = t.contrato_id
        where k.unidade_id = quarto and k.inicio <= dia and coalesce(k.termina_em, k.fim) >= dia
      )
      and case when z.limite ->> 'por' = 'dia'
        then (r.inicio at time zone 'Europe/Lisbon')::date = dia
        else date_trunc('week', r.inicio at time zone 'Europe/Lisbon') = date_trunc('week', hora_local) end;
    if usos >= (z.limite ->> 'vezes')::integer then
      raise exception 'Esse quarto já chegou ao limite deste espaço.' using errcode = 'P0001';
    end if;
  end if;
  abre := coalesce(privado.minutos_do_dia(z.abre), 420);
  fecha := coalesce(privado.minutos_do_dia(z.fecha), 1380);
  passo := coalesce(z.passo, least(30, (select min(b) from unnest(z.blocos) as b)));
  minuto := extract(hour from hora_local)::integer * 60 + extract(minute from hora_local)::integer;
  if minuto < abre or (minuto - abre) % passo <> 0
    or (case when duracao >= 1440 then minuto >= fecha else minuto + duracao > fecha end) then
    raise exception '% não começa reservas a essa hora.', z.nome using errcode = 'P0001';
  end if;
  if comeca < now() then
    raise exception 'Essa hora já passou.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.fechos f
    where z.id = any (f.zona_ids) and tstzrange(f.inicio, f.fim) && tstzrange(comeca, acaba)
  ) then
    raise exception 'Essa hora está fechada pela gestão.' using errcode = 'P0001';
  end if;
  begin
    insert into public.reservas (id, organizacao_id, zona_id, inquilino_id, inicio, fim, minutos)
    values (reserva ->> 'id', z.organizacao_id, z.id, quem, comeca, acaba, duracao);
  exception when exclusion_violation then
    raise exception 'Essa hora já está reservada.' using errcode = 'P0001';
  end;
end;
$$;
