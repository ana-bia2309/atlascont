-- Controle de gás refrigerante: carga e recolhimento por equipamento, com alerta de vazamento recorrente.

alter table public.ativos
  add column if not exists gas_tipo text,
  add column if not exists gas_carga_kg numeric(8,3) check (gas_carga_kg is null or (gas_carga_kg > 0 and gas_carga_kg <= 2000));

create table if not exists public.gas_refrigerante (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  ativo_id uuid not null references public.ativos(id) on delete cascade,
  os_id uuid references public.ordens_servico(id) on delete set null,
  data date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  operacao text not null check (operacao in ('carga', 'recolhimento')),
  tipo_gas text not null check (length(trim(tipo_gas)) between 2 and 30),
  quantidade_kg numeric(8,3) not null check (quantidade_kg > 0 and quantidade_kg <= 500),
  motivo text not null default 'manutencao' check (motivo in ('instalacao', 'vazamento', 'manutencao', 'troca_componente', 'desmontagem', 'outro')),
  observacao text check (observacao is null or length(observacao) <= 500),
  registrado_por uuid references public.profiles(id) on delete set null,
  registrado_por_nome text,
  created_at timestamptz not null default now()
);
create index if not exists gas_refrigerante_ativo on public.gas_refrigerante (ativo_id, data desc);
create index if not exists gas_refrigerante_empresa on public.gas_refrigerante (company_id, data desc);
create index if not exists gas_refrigerante_os on public.gas_refrigerante (os_id);

-- Empresa e quem registrou vêm do login (o navegador não escolhe)
create or replace function public.trg_gas_refrigerante_dono()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_perfil record;
begin
  select p.id, p.nome, p.company_id into v_perfil from profiles p where p.user_id = auth.uid() limit 1;
  if tg_op = 'INSERT' then
    new.company_id := coalesce(v_perfil.company_id, new.company_id);
    new.registrado_por := v_perfil.id;
    new.registrado_por_nome := v_perfil.nome;
  else
    new.company_id := old.company_id;
    new.registrado_por := old.registrado_por;
    new.registrado_por_nome := old.registrado_por_nome;
    new.created_at := old.created_at;
  end if;
  if not exists (select 1 from ativos a where a.id = new.ativo_id and a.company_id = new.company_id) then
    raise exception 'Equipamento não encontrado.';
  end if;
  if new.os_id is not null and not exists (select 1 from ordens_servico o where o.id = new.os_id and o.company_id = new.company_id) then
    raise exception 'O.S. não encontrada.';
  end if;
  new.tipo_gas := upper(trim(new.tipo_gas));
  return new;
end; $$;
revoke all on function public.trg_gas_refrigerante_dono() from public, anon, authenticated;
drop trigger if exists gas_refrigerante_dono on public.gas_refrigerante;
create trigger gas_refrigerante_dono before insert or update on public.gas_refrigerante
  for each row execute function public.trg_gas_refrigerante_dono();

alter table public.gas_refrigerante enable row level security;
revoke all on public.gas_refrigerante from anon;
drop policy if exists gas_ver on public.gas_refrigerante;
drop policy if exists gas_criar on public.gas_refrigerante;
drop policy if exists gas_editar on public.gas_refrigerante;
drop policy if exists gas_apagar on public.gas_refrigerante;
create policy gas_ver on public.gas_refrigerante for select to authenticated
  using (company_id = public.get_my_company_id());
create policy gas_criar on public.gas_refrigerante for insert to authenticated
  with check (company_id = public.get_my_company_id()
    and (public.has_permission('painel_os.editar') or public.has_permission('ativos.editar')));
create policy gas_editar on public.gas_refrigerante for update to authenticated
  using (company_id = public.get_my_company_id()
    and (public.has_permission('painel_os.editar') or public.has_permission('ativos.editar')))
  with check (company_id = public.get_my_company_id());
create policy gas_apagar on public.gas_refrigerante for delete to authenticated
  using (company_id = public.get_my_company_id()
    and (public.has_permission('painel_os.editar') or public.has_permission('ativos.editar')));

-- Resumo do período: total por tipo de gás e por equipamento, com alerta de vazamento recorrente
-- (2 ou mais recargas por vazamento em 12 meses, ou recargas somando 20% ou mais da carga nominal)
create or replace function public.gas_refrigerante_resumo(p_ini date, p_fim date)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  with emp as (select public.get_my_company_id() as id),
  hoje as (select (now() at time zone 'America/Sao_Paulo')::date as d),
  periodo as (
    select g.* from gas_refrigerante g, emp
     where g.company_id = emp.id and g.data between p_ini and p_fim
  ),
  doze as (
    select g.ativo_id,
           count(*) filter (where g.operacao = 'carga' and g.motivo = 'vazamento') as recargas_vazamento,
           coalesce(sum(g.quantidade_kg) filter (where g.operacao = 'carga' and g.motivo in ('vazamento', 'manutencao', 'troca_componente', 'outro')), 0) as recarga_kg
      from gas_refrigerante g, emp, hoje
     where g.company_id = emp.id and g.data > hoje.d - 365
     group by g.ativo_id
  ),
  por_ativo as (
    select a.id, a.nome, a.codigo_identificacao as codigo, a.gas_tipo, a.gas_carga_kg,
           b.nome as unidade,
           coalesce(sum(p.quantidade_kg) filter (where p.operacao = 'carga'), 0) as carga_kg,
           coalesce(sum(p.quantidade_kg) filter (where p.operacao = 'recolhimento'), 0) as recolhido_kg,
           count(p.id) as registros,
           max(p.data) as ultimo,
           coalesce(d.recargas_vazamento, 0) as recargas_vazamento_12m,
           coalesce(d.recarga_kg, 0) as recarga_12m_kg
      from ativos a
      join emp on a.company_id = emp.id
      left join blocos b on b.id = a.bloco_id
      left join periodo p on p.ativo_id = a.id
      left join doze d on d.ativo_id = a.id
     where p.id is not null or d.ativo_id is not null
     group by a.id, a.nome, a.codigo_identificacao, a.gas_tipo, a.gas_carga_kg, b.nome, d.recargas_vazamento, d.recarga_kg
  )
  select jsonb_build_object(
    'por_tipo', coalesce((select jsonb_agg(jsonb_build_object('tipo', t.tipo_gas, 'carga_kg', t.carga, 'recolhido_kg', t.recolhido, 'registros', t.n) order by t.carga desc)
                            from (select tipo_gas, coalesce(sum(quantidade_kg) filter (where operacao = 'carga'), 0) carga,
                                         coalesce(sum(quantidade_kg) filter (where operacao = 'recolhimento'), 0) recolhido, count(*) n
                                    from periodo group by tipo_gas) t), '[]'::jsonb),
    'equipamentos', coalesce((select jsonb_agg(jsonb_build_object(
                        'ativo_id', x.id, 'nome', x.nome, 'codigo', x.codigo, 'unidade', x.unidade,
                        'gas_tipo', x.gas_tipo, 'carga_nominal_kg', x.gas_carga_kg,
                        'carga_kg', x.carga_kg, 'recolhido_kg', x.recolhido_kg, 'registros', x.registros, 'ultimo', x.ultimo,
                        'recargas_vazamento_12m', x.recargas_vazamento_12m, 'recarga_12m_kg', x.recarga_12m_kg,
                        'pct_nominal_12m', case when x.gas_carga_kg > 0 then round(x.recarga_12m_kg / x.gas_carga_kg * 100, 1) end,
                        'alerta', coalesce(x.recargas_vazamento_12m >= 2 or (x.gas_carga_kg > 0 and x.recarga_12m_kg >= x.gas_carga_kg * 0.2), false)
                      ) order by coalesce(x.recargas_vazamento_12m >= 2 or (x.gas_carga_kg > 0 and x.recarga_12m_kg >= x.gas_carga_kg * 0.2), false) desc, x.carga_kg desc, x.nome)
                      from por_ativo x), '[]'::jsonb),
    'registros', coalesce((select jsonb_agg(jsonb_build_object(
                    'id', p.id, 'data', p.data, 'ativo', a.nome, 'ativo_codigo', a.codigo_identificacao, 'os', o.codigo_os,
                    'operacao', p.operacao, 'tipo_gas', p.tipo_gas, 'quantidade_kg', p.quantidade_kg, 'motivo', p.motivo,
                    'observacao', p.observacao, 'por', p.registrado_por_nome) order by p.data desc, p.created_at desc)
                    from (select * from periodo order by data desc, created_at desc limit 1000) p
                    join ativos a on a.id = p.ativo_id
                    left join ordens_servico o on o.id = p.os_id), '[]'::jsonb)
  );
$$;
revoke all on function public.gas_refrigerante_resumo(date, date) from public, anon;
grant execute on function public.gas_refrigerante_resumo(date, date) to authenticated;

-- Conta da demonstração: só leitura também nesta tabela
select public.aplicar_demo_somente_leitura();
