-- Fase 4b (dez/2026) — PMOC. Já aplicado no banco em 07/12/2026.
create table if not exists public.pmoc_planos (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  bloco_id uuid not null references public.blocos(id) on delete cascade,
  proprietario_nome text,
  proprietario_documento text,
  rt_nome text,
  rt_formacao text,
  rt_registro text,
  rt_art text,
  rt_telefone text,
  rt_email text,
  data_inicio date,
  observacoes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pmoc_planos_bloco_unico unique (company_id, bloco_id)
);

create or replace function public.pmoc_planos_defaults()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and new.company_id is null then new.company_id := public.get_my_company_id(); end if;
  new.updated_at := now();
  return new;
end; $$;
revoke execute on function public.pmoc_planos_defaults() from public, anon, authenticated;
drop trigger if exists trg_pmoc_planos_defaults on public.pmoc_planos;
create trigger trg_pmoc_planos_defaults before insert or update on public.pmoc_planos
  for each row execute function public.pmoc_planos_defaults();

alter table public.pmoc_planos enable row level security;
create policy pmoc_select on public.pmoc_planos for select to authenticated
  using (company_id = public.get_my_company_id() and public.has_permission('pmoc.visualizar'));
create policy pmoc_insert on public.pmoc_planos for insert to authenticated
  with check (company_id = public.get_my_company_id() and public.has_permission('pmoc.editar'));
create policy pmoc_update on public.pmoc_planos for update to authenticated
  using (company_id = public.get_my_company_id() and public.has_permission('pmoc.editar'))
  with check (company_id = public.get_my_company_id());
create policy pmoc_delete on public.pmoc_planos for delete to authenticated
  using (company_id = public.get_my_company_id() and public.has_permission('pmoc.editar'));

alter table public.planos_manutencao add column if not exists pmoc_id uuid references public.pmoc_planos(id) on delete set null;
