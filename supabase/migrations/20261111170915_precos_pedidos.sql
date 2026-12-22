-- O histórico do preço pedido de cada unidade (caderno docs/cadernos/2026-11-11-quartos.md, decisão 5).
--
-- Uma linha de cada vez que a renda habitacional, a provisão de consumos ou a taxa de serviços de uma unidade mudam,
-- escrita por um gatilho da base, e não pela app, para nenhuma mudança lhe escapar: o "Nova casa", a folha do quarto,
-- a da casa inteira, outro aparelho, ou a API. O gravar_casas grava as unidades com insert ... on conflict do update,
-- que põe as três colunas no update de todas as unidades que manda, mudem ou não (mudar o nome de um quarto também
-- as escreve): por isso o gatilho só escreve quando alguma delas difere da última linha da unidade.
--
-- Começa a contar hoje: cada unidade que já existe ganha uma linha com o preço de hoje, marcada como a primeira
-- (inicial), que a app lê "pelo menos desde". Uma unidade criada daqui em diante nasce com a sua linha, que não é
-- inicial: o preço vale desde que a unidade existe. Guarda-se quando, e não quem.
--
-- Lê-a só a gestão da organização e o super admin, como o investimento e os créditos; ninguém a escreve pela API.
-- Um quarto retirado leva o histórico com ele (a chave estrangeira para a unidade, em cascata), e uma casa também.

create table public.precos_pedidos (
  id bigint generated always as identity primary key,
  organizacao_id text not null references public.organizacoes (id) on delete cascade,
  casa_id text not null,
  unidade_id text not null,
  -- Em euros, como nas unidades.
  renda_habitacional numeric(10, 2) not null check (renda_habitacional >= 0),
  provisao_de_consumos numeric(10, 2) not null check (provisao_de_consumos >= 0),
  taxa_de_servicos numeric(10, 2) not null check (taxa_de_servicos >= 0),
  desde timestamptz not null default now(),
  inicial boolean not null default false,
  foreign key (unidade_id, organizacao_id) references public.unidades (id, organizacao_id) on delete cascade,
  foreign key (casa_id, organizacao_id) references public.casas (id, organizacao_id) on delete cascade
);

comment on table public.precos_pedidos is
  'O histórico do preço pedido de cada unidade (caderno 2026-11-11-quartos.md, decisão 5): uma linha de cada vez que a '
  'renda, a provisão ou a taxa mudam, escrita só pelo gatilho precos_pedidos_ao_mudar. Começa a 11 Nov 2026.';
comment on column public.precos_pedidos.desde is
  'O instante em que o preço passou a valer. Numa linha inicial, o dia em que a app começou a guardá-lo: o preço já '
  'valia antes, e a app lê "pelo menos desde".';
comment on column public.precos_pedidos.inicial is
  'A linha da passagem, de uma unidade que já existia quando o histórico começou (11 Nov 2026): uma por unidade.';

create index precos_pedidos_unidade on public.precos_pedidos (unidade_id, desde);
create index precos_pedidos_organizacao on public.precos_pedidos (organizacao_id);
create index precos_pedidos_casa on public.precos_pedidos (casa_id, organizacao_id);
create unique index precos_pedidos_uma_inicial on public.precos_pedidos (unidade_id) where inicial;

-- --- O gatilho -------------------------------------------------------------------------------------

-- Uma unidade nova escreve sempre a sua linha. Uma unidade que muda escreve uma só quando a renda, a provisão ou a taxa
-- diferem da última linha dela (a mais recente, e, no mesmo instante, a escrita por último). O instante é o do relógio
-- (clock_timestamp), e não o do início da transacção: duas mudanças ao mesmo quarto em transacções que se cruzam
-- esperam uma pela outra no bloqueio da linha da unidade, e a que escreve depois fica também depois no histórico.
create or replace function privado.registar_preco_pedido()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  ultimo record;
begin
  if tg_op = 'UPDATE' then
    select p.renda_habitacional, p.provisao_de_consumos, p.taxa_de_servicos into ultimo
    from public.precos_pedidos p
    where p.unidade_id = new.id
    order by p.desde desc, p.id desc
    limit 1;
    if found then
      if (ultimo.renda_habitacional, ultimo.provisao_de_consumos, ultimo.taxa_de_servicos)
          is not distinct from (new.renda_habitacional, new.provisao_de_consumos, new.taxa_de_servicos) then
        return null;
      end if;
    end if;
  end if;

  insert into public.precos_pedidos (
    organizacao_id, casa_id, unidade_id, renda_habitacional, provisao_de_consumos, taxa_de_servicos, desde
  ) values (
    new.organizacao_id, new.casa_id, new.id, new.renda_habitacional, new.provisao_de_consumos,
    new.taxa_de_servicos, clock_timestamp()
  );
  return null;
end;
$function$;
comment on function privado.registar_preco_pedido() is
  'Escreve o histórico do preço pedido (public.precos_pedidos): uma linha por unidade nova, e uma por mudança da renda, '
  'da provisão ou da taxa face à última linha da unidade. Só o gatilho a chama.';
revoke all on function privado.registar_preco_pedido() from public, anon, authenticated;

-- O gatilho cria-se antes da passagem: tranca as unidades contra escritas até ao fim desta migração, e nenhuma mudança
-- fica entre a fotografia de hoje e o gatilho.
create trigger precos_pedidos_ao_mudar
  after insert or update of renda_habitacional, provisao_de_consumos, taxa_de_servicos on public.unidades
  for each row execute function privado.registar_preco_pedido();

-- --- A passagem ------------------------------------------------------------------------------------

-- Cada unidade que já existe, com o preço de hoje, marcada como a primeira. Os contratos de antes não têm pedido
-- conhecido, e nada se inventa para eles.
insert into public.precos_pedidos (
  organizacao_id, casa_id, unidade_id, renda_habitacional, provisao_de_consumos, taxa_de_servicos, desde, inicial
)
select u.organizacao_id, u.casa_id, u.id, u.renda_habitacional, u.provisao_de_consumos, u.taxa_de_servicos, now(), true
from public.unidades u
where not exists (select 1 from public.precos_pedidos p where p.unidade_id = u.id);

-- --- O acesso --------------------------------------------------------------------------------------

-- Lê a gestão da organização (gestor ou proprietário) e o super admin, como o investimento e os créditos; o inquilino
-- não. Ninguém escreve pela API: só o gatilho, com os privilégios dele.
alter table public.precos_pedidos enable row level security;
revoke all on table public.precos_pedidos from public, anon, authenticated;
grant select on table public.precos_pedidos to authenticated;
create policy "A gestão da organização lê os preços pedidos" on public.precos_pedidos for select to authenticated
  using (organizacao_id in (select privado.minhas_organizacoes()) or (select privado.e_superadmin()));

-- Uma mudança feita noutro aparelho chega às páginas abertas pelo Supabase Realtime.
alter publication supabase_realtime add table public.precos_pedidos;
