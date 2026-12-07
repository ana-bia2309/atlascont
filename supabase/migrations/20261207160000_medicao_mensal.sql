-- Fase 5b (dez/2026) — Contratos e medição mensal (boletim de medição).

create table if not exists public.contratos (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  numero text not null,
  cliente_nome text not null,
  cliente_documento text,
  objeto text,
  valor_mensal numeric not null default 0 check (valor_mensal >= 0),
  data_inicio date,
  data_fim date,
  bloco_ids uuid[] not null default '{}',
  cobrar_materiais boolean not null default true,
  faixas_imr jsonb not null default '[]'::jsonb,
  ativo boolean not null default true,
  observacoes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists contratos_company on public.contratos (company_id);

create table if not exists public.medicoes (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  contrato_id uuid not null references public.contratos(id) on delete cascade,
  competencia date not null,
  periodo_inicio date not null,
  periodo_fim date not null,
  valor_fixo numeric not null default 0,
  valor_eventuais numeric not null default 0,
  imr numeric,
  desconto_imr_pct numeric not null default 0,
  valor_desconto_imr numeric not null default 0,
  outros_descontos numeric not null default 0,
  valor_total numeric not null default 0,
  itens_os jsonb not null default '[]'::jsonb,
  descontos jsonb not null default '[]'::jsonb,
  indicadores jsonb not null default '{}'::jsonb,
  status text not null default 'rascunho' check (status in ('rascunho', 'fechada')),
  fechada_em timestamptz,
  fechada_por_nome text,
  observacoes text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint medicoes_unica unique (contrato_id, competencia)
);
create index if not exists medicoes_company on public.medicoes (company_id);

-- Preenche empresa e data de alteração
create or replace function public.contratos_medicoes_defaults()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and new.company_id is null then new.company_id := public.get_my_company_id(); end if;
  new.updated_at := now();
  return new;
end; $$;
revoke execute on function public.contratos_medicoes_defaults() from public, anon, authenticated;
drop trigger if exists trg_contratos_defaults on public.contratos;
create trigger trg_contratos_defaults before insert or update on public.contratos
  for each row execute function public.contratos_medicoes_defaults();
drop trigger if exists trg_medicoes_defaults on public.medicoes;
create trigger trg_medicoes_defaults before insert or update on public.medicoes
  for each row execute function public.contratos_medicoes_defaults();

-- Medição fechada fica travada; só quem pode "fechar" consegue fechar ou reabrir
create or replace function public.medicoes_trava()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if old.status = 'fechada' then raise exception 'Medição fechada não pode ser excluída. Reabra antes.'; end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    if new.status = 'fechada' and not public.has_permission('medicao.fechar') then
      raise exception 'Você não tem permissão para fechar medições.';
    end if;
    if new.status = 'fechada' then new.fechada_em := now(); end if;
    return new;
  end if;
  if old.status = 'fechada' and new.status = 'fechada' then
    raise exception 'Medição fechada não pode ser alterada. Reabra antes.';
  end if;
  if new.status is distinct from old.status then
    if not public.has_permission('medicao.fechar') then
      raise exception 'Você não tem permissão para fechar ou reabrir medições.';
    end if;
    if new.status = 'fechada' then new.fechada_em := now(); else new.fechada_em := null; new.fechada_por_nome := null; end if;
  end if;
  return new;
end; $$;
revoke execute on function public.medicoes_trava() from public, anon, authenticated;
drop trigger if exists trg_medicoes_trava on public.medicoes;
create trigger trg_medicoes_trava before insert or update or delete on public.medicoes
  for each row execute function public.medicoes_trava();

alter table public.contratos enable row level security;
create policy contratos_select on public.contratos for select to authenticated
  using (company_id = public.get_my_company_id() and public.has_permission('medicao.visualizar'));
create policy contratos_insert on public.contratos for insert to authenticated
  with check (company_id = public.get_my_company_id() and public.has_permission('medicao.editar'));
create policy contratos_update on public.contratos for update to authenticated
  using (company_id = public.get_my_company_id() and public.has_permission('medicao.editar'))
  with check (company_id = public.get_my_company_id());
create policy contratos_delete on public.contratos for delete to authenticated
  using (company_id = public.get_my_company_id() and public.has_permission('medicao.editar'));

alter table public.medicoes enable row level security;
create policy medicoes_select on public.medicoes for select to authenticated
  using (company_id = public.get_my_company_id() and public.has_permission('medicao.visualizar'));
create policy medicoes_insert on public.medicoes for insert to authenticated
  with check (company_id = public.get_my_company_id() and public.has_permission('medicao.editar')
    and exists (select 1 from public.contratos c where c.id = contrato_id and c.company_id = public.get_my_company_id()));
create policy medicoes_update on public.medicoes for update to authenticated
  using (company_id = public.get_my_company_id() and (public.has_permission('medicao.editar') or public.has_permission('medicao.fechar')))
  with check (company_id = public.get_my_company_id()
    and exists (select 1 from public.contratos c where c.id = contrato_id and c.company_id = public.get_my_company_id()));
create policy medicoes_delete on public.medicoes for delete to authenticated
  using (company_id = public.get_my_company_id() and public.has_permission('medicao.editar'));
