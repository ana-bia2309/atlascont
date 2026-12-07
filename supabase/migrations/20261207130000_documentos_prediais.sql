-- Fase 4a (dez/2026) — Documentos e vencimentos. Já aplicado no banco em 07/12/2026.
create table if not exists public.documentos_prediais (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  bloco_id uuid references public.blocos(id) on delete set null,
  ativo_id uuid references public.ativos(id) on delete set null,
  tipo text not null,
  titulo text,
  numero text,
  orgao_emissor text,
  responsavel text,
  data_emissao date,
  data_validade date,
  alertar_dias integer not null default 30 check (alertar_dias between 0 and 365),
  observacoes text,
  arquivo_path text,
  arquivo_nome text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists documentos_prediais_company_validade on public.documentos_prediais (company_id, data_validade);

create or replace function public.documentos_prediais_defaults()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.company_id is null then new.company_id := public.get_my_company_id(); end if;
    if new.created_by is null then new.created_by := (select id from profiles where user_id = auth.uid() limit 1); end if;
  end if;
  new.updated_at := now();
  return new;
end; $$;
revoke execute on function public.documentos_prediais_defaults() from public, anon, authenticated;
drop trigger if exists trg_documentos_prediais_defaults on public.documentos_prediais;
create trigger trg_documentos_prediais_defaults before insert or update on public.documentos_prediais
  for each row execute function public.documentos_prediais_defaults();

alter table public.documentos_prediais enable row level security;
create policy documentos_select on public.documentos_prediais for select to authenticated
  using (company_id = public.get_my_company_id() and (public.has_permission('documentos.visualizar') or public.has_permission('pmoc.visualizar')));
create policy documentos_insert on public.documentos_prediais for insert to authenticated
  with check (company_id = public.get_my_company_id() and public.has_permission('documentos.criar'));
create policy documentos_update on public.documentos_prediais for update to authenticated
  using (company_id = public.get_my_company_id() and public.has_permission('documentos.editar'))
  with check (company_id = public.get_my_company_id());
create policy documentos_delete on public.documentos_prediais for delete to authenticated
  using (company_id = public.get_my_company_id() and public.has_permission('documentos.excluir'));

insert into storage.buckets (id, name, public, file_size_limit)
values ('documentos', 'documentos', false, 20971520)
on conflict (id) do update set public = false, file_size_limit = 20971520;
drop policy if exists documentos_arquivos_ler on storage.objects;
create policy documentos_arquivos_ler on storage.objects for select to authenticated
  using (bucket_id = 'documentos' and (storage.foldername(name))[1] = public.get_my_company_id()::text);
drop policy if exists documentos_arquivos_enviar on storage.objects;
create policy documentos_arquivos_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'documentos' and (storage.foldername(name))[1] = public.get_my_company_id()::text);
drop policy if exists documentos_arquivos_apagar on storage.objects;
create policy documentos_arquivos_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'documentos' and (storage.foldername(name))[1] = public.get_my_company_id()::text);
