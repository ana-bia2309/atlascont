-- Garantia de serviço e reincidência.
-- * Ao concluir uma O.S., ela ganha uma garantia (padrão da empresa: 90 dias).
-- * Se o mesmo equipamento ganhar uma O.S. nova dentro da garantia, ela é marcada como
--   retrabalho da anterior (dá para desmarcar) e a tela avisa quem fez o serviço.
-- * Equipamento com 3 ou mais O.S. em 60 dias aparece como reincidente.

alter table public.companies add column if not exists garantia_padrao_dias integer not null default 90
  check (garantia_padrao_dias between 0 and 1825);
alter table public.ordens_servico add column if not exists garantia_dias integer check (garantia_dias is null or garantia_dias between 0 and 1825);
alter table public.ordens_servico add column if not exists garantia_ate date;
alter table public.ordens_servico add column if not exists retrabalho_de uuid references public.ordens_servico(id) on delete set null;
create index if not exists ordens_servico_garantia on public.ordens_servico (company_id, ativo_id, garantia_ate) where garantia_ate is not null;
create index if not exists ordens_servico_retrabalho on public.ordens_servico (retrabalho_de) where retrabalho_de is not null;

create or replace function public.os_garantia()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_dias integer; v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  -- Garantia: calculada quando conclui (ou quando mudam os dias de uma O.S. já concluída)
  if new.status = 'Concluída' then
    if tg_op = 'INSERT' or old.status is distinct from 'Concluída' or old.garantia_dias is distinct from new.garantia_dias then
      select coalesce(new.garantia_dias, c.garantia_padrao_dias, 90) into v_dias from companies c where c.id = new.company_id;
      v_dias := coalesce(v_dias, new.garantia_dias, 90);
      new.garantia_ate := case when v_dias > 0
        then (coalesce(new.finalizado_em, now()) at time zone 'America/Sao_Paulo')::date + v_dias end;
    end if;
  elsif tg_op = 'UPDATE' and old.status = 'Concluída' then
    new.garantia_ate := null; -- reaberta: a garantia volta a contar quando concluir de novo
  end if;

  -- Retrabalho: O.S. nova para um equipamento que está na garantia de outra
  if new.ativo_id is not null and new.retrabalho_de is null and coalesce(new.status, '') <> 'Concluída'
     and (tg_op = 'INSERT' or old.ativo_id is distinct from new.ativo_id) then
    select o.id into new.retrabalho_de from ordens_servico o
    where o.company_id = new.company_id and o.ativo_id = new.ativo_id and o.id <> new.id
      and o.status = 'Concluída' and o.garantia_ate >= v_hoje
    order by o.finalizado_em desc nulls last limit 1;
  end if;
  return new;
end; $$;
revoke execute on function public.os_garantia() from public, anon, authenticated;
drop trigger if exists trg_os_garantia on public.ordens_servico;
create trigger trg_os_garantia before insert or update of status, garantia_dias, ativo_id, finalizado_em on public.ordens_servico
  for each row execute function public.os_garantia();

-- O.S. já concluídas ganham a garantia padrão a partir da data em que foram finalizadas
update public.ordens_servico o set garantia_ate = (coalesce(o.finalizado_em, o.editado_em, o.created_at) at time zone 'America/Sao_Paulo')::date + 90
where o.status = 'Concluída' and o.garantia_ate is null;

-- Quem fez o serviço (técnicos responsáveis e empresa terceirizada), em texto
create or replace function public.os_quem_fez(p_os uuid)
returns text language sql stable security definer set search_path to 'public' as $$
  select nullif(concat_ws(' · ',
    (select string_agg(distinct p.nome, ', ') from os_responsaveis r join profiles p on p.id = r.profile_id where r.os_id = p_os),
    (select f.nome from ordens_servico o join fornecedores f on f.id = o.fornecedor_id where o.id = p_os)
  ), '');
$$;
revoke all on function public.os_quem_fez(uuid) from public, anon, authenticated;

-- Aviso na O.S.: o equipamento está na garantia de outro serviço?
create or replace function public.garantia_do_ativo(p_ativo uuid)
returns table (os_id uuid, codigo_os text, titulo text, finalizado_em timestamptz, garantia_ate date, quem_fez text)
language sql stable security definer set search_path to 'public' as $$
  select o.id, o.codigo_os, o.titulo, o.finalizado_em, o.garantia_ate, public.os_quem_fez(o.id)
  from ordens_servico o
  where o.company_id = public.get_my_company_id() and public.has_permission('painel_os.visualizar')
    and o.ativo_id = p_ativo and o.status = 'Concluída'
    and o.garantia_ate >= (now() at time zone 'America/Sao_Paulo')::date
  order by o.finalizado_em desc nulls last limit 1;
$$;
revoke all on function public.garantia_do_ativo(uuid) from public, anon;
grant execute on function public.garantia_do_ativo(uuid) to authenticated;

-- Detalhe da O.S. de origem de um retrabalho
create or replace function public.origem_retrabalho(p_os uuid)
returns table (os_id uuid, codigo_os text, titulo text, finalizado_em timestamptz, garantia_ate date, quem_fez text)
language sql stable security definer set search_path to 'public' as $$
  select o.id, o.codigo_os, o.titulo, o.finalizado_em, o.garantia_ate, public.os_quem_fez(o.id)
  from ordens_servico n join ordens_servico o on o.id = n.retrabalho_de
  where n.id = p_os and n.company_id = public.get_my_company_id() and public.has_permission('painel_os.visualizar');
$$;
revoke all on function public.origem_retrabalho(uuid) from public, anon;
grant execute on function public.origem_retrabalho(uuid) to authenticated;

-- Equipamentos com 3+ O.S. (não canceladas) abertas nos últimos N dias
create or replace function public.equipamentos_reincidentes(p_dias integer default 60, p_minimo integer default 3)
returns table (ativo_id uuid, nome text, codigo text, local text, qtd integer, ultima timestamptz, ordens jsonb)
language plpgsql stable security definer set search_path to 'public' as $$
declare v_empresa uuid := public.get_my_company_id();
begin
  if v_empresa is null or not public.has_permission('painel_os.visualizar') then return; end if;
  return query
  with os_ativo as (
    select distinct o.id, coalesce(v.ativo_id, o.ativo_id) as ativo, o.codigo_os, o.titulo, o.status, o.created_at
    from ordens_servico o
    left join os_ativos_vinculados v on v.os_id = o.id
    where o.company_id = v_empresa and o.status <> 'Cancelada'
      and o.created_at >= now() - make_interval(days => greatest(1, least(p_dias, 365)))
      and coalesce(v.ativo_id, o.ativo_id) is not null
  )
  select a.id, a.nome, a.codigo_identificacao,
    nullif(concat_ws(' · ', b.nome, a.andar, a.sala), ''),
    count(*)::int, max(x.created_at),
    jsonb_agg(jsonb_build_object('id', x.id, 'codigo_os', x.codigo_os, 'titulo', x.titulo, 'status', x.status, 'created_at', x.created_at) order by x.created_at desc)
  from os_ativo x join ativos a on a.id = x.ativo left join blocos b on b.id = a.bloco_id
  group by a.id, a.nome, a.codigo_identificacao, b.nome, a.andar, a.sala
  having count(*) >= greatest(2, p_minimo)
  order by count(*) desc, max(x.created_at) desc;
end; $$;
revoke all on function public.equipamentos_reincidentes(integer, integer) from public, anon;
grant execute on function public.equipamentos_reincidentes(integer, integer) to authenticated;

-- Tela "Garantias e reincidência": garantias vigentes, retrabalhos e quem mais retrabalha
create or replace function public.garantias_painel(p_dias integer default 180)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v_empresa uuid := public.get_my_company_id(); v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_desde timestamptz := now() - make_interval(days => greatest(30, least(p_dias, 730)));
begin
  if v_empresa is null or not public.has_permission('garantias.visualizar') then return null; end if;
  return jsonb_build_object(
    'garantia_padrao_dias', (select garantia_padrao_dias from companies where id = v_empresa),
    'vigentes', coalesce((
      select jsonb_agg(jsonb_build_object('id', o.id, 'codigo_os', o.codigo_os, 'titulo', o.titulo, 'garantia_ate', o.garantia_ate,
        'finalizado_em', o.finalizado_em, 'ativo', a.nome, 'ativo_codigo', a.codigo_identificacao, 'quem_fez', public.os_quem_fez(o.id)) order by o.garantia_ate)
      from ordens_servico o left join ativos a on a.id = o.ativo_id
      where o.company_id = v_empresa and o.status = 'Concluída' and o.garantia_ate >= v_hoje and o.ativo_id is not null), '[]'::jsonb),
    'retrabalhos', coalesce((
      select jsonb_agg(jsonb_build_object('id', n.id, 'codigo_os', n.codigo_os, 'titulo', n.titulo, 'status', n.status, 'created_at', n.created_at,
        'origem_id', o.id, 'origem_codigo', o.codigo_os, 'origem_finalizado_em', o.finalizado_em, 'ativo', a.nome,
        'quem_fez', public.os_quem_fez(o.id)) order by n.created_at desc)
      from ordens_servico n join ordens_servico o on o.id = n.retrabalho_de left join ativos a on a.id = n.ativo_id
      where n.company_id = v_empresa and n.created_at >= v_desde and n.status <> 'Cancelada'), '[]'::jsonb),
    'ranking', coalesce((
      with feitas as (
        select o.id, o.fornecedor_id,
          exists (select 1 from ordens_servico n where n.retrabalho_de = o.id and n.status <> 'Cancelada') as voltou
        from ordens_servico o
        where o.company_id = v_empresa and o.status = 'Concluída' and o.finalizado_em >= v_desde
      ), por_quem as (
        select 'tecnico' as tipo, p.nome, f.voltou from feitas f join os_responsaveis r on r.os_id = f.id join profiles p on p.id = r.profile_id
        union all
        select 'fornecedor', fo.nome, f.voltou from feitas f join fornecedores fo on fo.id = f.fornecedor_id
      )
      select jsonb_agg(jsonb_build_object('tipo', tipo, 'nome', nome, 'concluidas', concluidas, 'retrabalhos', retrabalhos) order by retrabalhos desc, concluidas desc)
      from (select tipo, nome, count(*)::int as concluidas, count(*) filter (where voltou)::int as retrabalhos from por_quem group by tipo, nome) t
    ), '[]'::jsonb)
  );
end; $$;
revoke all on function public.garantias_painel(integer) from public, anon;
grant execute on function public.garantias_painel(integer) to authenticated;

-- Garantia padrão da empresa
create or replace function public.definir_garantia_padrao(p_dias integer)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.has_permission('garantias.editar') then raise exception 'Sem permissão para alterar a garantia padrão'; end if;
  if p_dias is null or p_dias < 0 or p_dias > 1825 then raise exception 'Use de 0 a 1825 dias'; end if;
  update companies set garantia_padrao_dias = p_dias where id = public.get_my_company_id();
end; $$;
revoke all on function public.definir_garantia_padrao(integer) from public, anon;
grant execute on function public.definir_garantia_padrao(integer) to authenticated;

-- Demonstração: pode ver a tela
do $$
declare v_perfil uuid;
begin
  select perfil_acesso_id into v_perfil from public.demo_config limit 1;
  if v_perfil is not null then
    insert into public.permissoes_perfil (perfil_acesso_id, permissao)
    select v_perfil, 'garantias.visualizar'
    where not exists (select 1 from public.permissoes_perfil where perfil_acesso_id = v_perfil and permissao = 'garantias.visualizar');
  end if;
end $$;
