-- Lista de compras: o material que as O.S. e preventivas programadas vão usar
-- até uma data, comparado com o estoque e com o que já foi pedido.
-- Preventivas não têm materiais; dá para dizer qual Modelo de O.S. cada preventiva
-- usa (pelo título, vale para as próximas com o mesmo título).

create table if not exists public.preventiva_modelo (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  titulo_chave text not null,
  modelo_os_id uuid not null references public.modelos_os(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (company_id, titulo_chave)
);
alter table public.preventiva_modelo enable row level security;
drop policy if exists preventiva_modelo_ler on public.preventiva_modelo;
create policy preventiva_modelo_ler on public.preventiva_modelo for select to authenticated
  using (company_id = public.get_my_company_id());

create or replace function public.chave_titulo(p text)
returns text language sql immutable set search_path = public as $$
  select lower(regexp_replace(trim(coalesce(p, '')), '\s+', ' ', 'g'));
$$;

-- Define (ou tira, com p_modelo nulo) o modelo usado pelas preventivas com este título
create or replace function public.definir_modelo_preventiva(p_titulo text, p_modelo uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_empresa uuid := public.get_my_company_id();
begin
  if not (public.has_permission('ordens_preventivas.editar') or public.has_permission('pedidos_compra.criar')) then
    raise exception 'Sem permissão para alterar.';
  end if;
  if public.chave_titulo(p_titulo) = '' then raise exception 'Preventiva sem título.'; end if;
  if p_modelo is null then
    delete from preventiva_modelo where company_id = v_empresa and titulo_chave = public.chave_titulo(p_titulo);
    return;
  end if;
  if not exists (select 1 from modelos_os where id = p_modelo and company_id = v_empresa) then raise exception 'Modelo não encontrado.'; end if;
  insert into preventiva_modelo (company_id, titulo_chave, modelo_os_id) values (v_empresa, public.chave_titulo(p_titulo), p_modelo)
  on conflict (company_id, titulo_chave) do update set modelo_os_id = excluded.modelo_os_id;
end; $$;
revoke all on function public.definir_modelo_preventiva(text, uuid) from public, anon;
grant execute on function public.definir_modelo_preventiva(text, uuid) to authenticated;

create or replace function public.lista_compras(p_ate date)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v_empresa uuid := public.get_my_company_id();
begin
  if v_empresa is null or not (public.has_permission('pedidos_compra.visualizar') or public.has_permission('estoque.visualizar')) then return null; end if;
  return (
    with os_periodo as (
      select o.id, o.codigo_os codigo, o.titulo, coalesce(o.data_inicio, o.prazo) data
      from ordens_servico o
      where o.company_id = v_empresa and coalesce(o.arquivada, false) = false
        and o.status not in ('Concluída', 'Cancelada') and coalesce(o.data_inicio, o.prazo) <= p_ate
    ),
    prev_periodo as (
      select p.id, p.codigo_op codigo, p.titulo, coalesce(p.data_inicio, p.prazo) data, pm.modelo_os_id
      from ordens_preventivas p
      left join preventiva_modelo pm on pm.company_id = v_empresa and pm.titulo_chave = public.chave_titulo(p.titulo)
      where p.company_id = v_empresa and p.status not in ('Concluída', 'Cancelada') and coalesce(p.data_inicio, p.prazo) <= p_ate
    ),
    demanda as (
      -- materiais lançados nas O.S.
      select mo.material_id, coalesce(m.descricao, mo.nome_material) nome, coalesce(m.unidade, mo.unidade) unidade,
        mo.quantidade::numeric qtd, 'os' tipo, x.codigo, x.titulo, x.data
      from os_periodo x join materiais_os mo on mo.os_id = x.id
      left join materiais m on m.id = mo.material_id
      where coalesce(m.categoria, 'Material') <> 'Serviço'
      union all
      -- materiais do modelo de cada preventiva
      select (it->>'material_id')::uuid, coalesce(m.descricao, it->>'nome_material'), coalesce(m.unidade, it->>'unidade', 'un'),
        coalesce((it->>'quantidade')::numeric, 1), 'preventiva', x.codigo, x.titulo, x.data
      from prev_periodo x join modelos_os mod on mod.id = x.modelo_os_id
      cross join lateral jsonb_array_elements(mod.materiais) it
      left join materiais m on m.id = nullif(it->>'material_id', '')::uuid
      where coalesce(m.categoria, 'Material') <> 'Serviço'
    ),
    pedidos_abertos as (
      select i.material_id, sum(i.quantidade) qtd
      from pedidos_compra_itens i join pedidos_compra pc on pc.id = i.pedido_id
      where pc.company_id = v_empresa and pc.status not in ('recebido', 'cancelado') and i.material_id is not null
      group by i.material_id
    ),
    por_material as (
      select d.material_id, min(d.nome) nome, min(d.unidade) unidade, sum(d.qtd) necessario,
        jsonb_agg(jsonb_build_object('tipo', d.tipo, 'codigo', d.codigo, 'titulo', d.titulo, 'data', d.data, 'qtd', d.qtd) order by d.data) origens
      from demanda d
      group by d.material_id, case when d.material_id is null then lower(d.nome) end
    )
    select jsonb_build_object(
      'ate', p_ate,
      'os', (select count(*) from os_periodo),
      'preventivas', (select count(*) from prev_periodo),
      'preventivas_sem_modelo', coalesce((
        select jsonb_agg(jsonb_build_object('titulo', t.titulo, 'qtd', t.qtd, 'proxima', t.proxima) order by t.proxima)
        from (select min(titulo) titulo, count(*) qtd, min(data) proxima from prev_periodo where modelo_os_id is null and public.chave_titulo(titulo) <> '' group by public.chave_titulo(titulo)) t), '[]'::jsonb),
      'itens', coalesce((
        select jsonb_agg(jsonb_build_object(
          'material_id', pm.material_id, 'nome', pm.nome, 'unidade', pm.unidade, 'codigo', m.codigo,
          'necessario', pm.necessario, 'em_estoque', e.quantidade_disponivel, 'minimo', e.quantidade_minima,
          'ja_pedido', coalesce(pa.qtd, 0), 'valor_unitario', m.valor_unitario, 'fornecedor', m.fornecedor,
          'origens', pm.origens) order by pm.nome)
        from por_material pm
        left join materiais m on m.id = pm.material_id
        left join estoque e on e.material_id = pm.material_id and e.company_id = v_empresa
        left join pedidos_abertos pa on pa.material_id = pm.material_id), '[]'::jsonb)
    )
  );
end; $$;
revoke all on function public.lista_compras(date) from public, anon;
grant execute on function public.lista_compras(date) to authenticated;

select public.aplicar_demo_somente_leitura();
