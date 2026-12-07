-- Fase 7 (dez/2026) — e-mails automáticos (alertas e relatório mensal).

-- Configuração por empresa
create table if not exists public.email_config (
  company_id uuid primary key references public.companies(id) on delete cascade,
  ativo boolean not null default true,
  enviar_para_admins boolean not null default true,
  destinatarios_extras text[] not null default '{}',
  alertas jsonb not null default '{"documentos": true, "os_atrasadas": true, "orcamento": true, "chamado_qr": true, "relatorio_mensal": true}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.email_config enable row level security;
create policy email_config_select on public.email_config for select to authenticated
  using (company_id = (select public.get_my_company_id()) and (select public.has_permission('emails_automaticos.visualizar')));
create policy email_config_insert on public.email_config for insert to authenticated
  with check (company_id = (select public.get_my_company_id()) and (select public.has_permission('emails_automaticos.editar')));
create policy email_config_update on public.email_config for update to authenticated
  using (company_id = (select public.get_my_company_id()) and (select public.has_permission('emails_automaticos.editar')))
  with check (company_id = (select public.get_my_company_id()));

-- Fila de avisos imediatos (orçamento respondido, chamado pelo QR). Só o servidor lê.
create table if not exists public.email_fila (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  tipo text not null,
  referencia text not null,
  dados jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  processado_em timestamptz,
  constraint email_fila_unica unique (tipo, referencia)
);
create index if not exists email_fila_pendentes on public.email_fila (created_at) where processado_em is null;
create index if not exists idx_email_fila_company on public.email_fila (company_id);
alter table public.email_fila enable row level security;

-- Histórico do que foi enviado (também evita mandar o mesmo aviso duas vezes)
create table if not exists public.emails_enviados (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  tipo text not null,
  referencia text not null,
  para text[] not null default '{}',
  assunto text not null,
  status text not null check (status in ('enviado', 'simulado', 'erro', 'sem_destinatario')),
  erro text,
  created_at timestamptz not null default now(),
  constraint emails_enviados_unico unique (company_id, tipo, referencia)
);
create index if not exists emails_enviados_company_data on public.emails_enviados (company_id, created_at desc);
alter table public.emails_enviados enable row level security;
create policy emails_enviados_select on public.emails_enviados for select to authenticated
  using (company_id = (select public.get_my_company_id()) and (select public.has_permission('emails_automaticos.visualizar')));

-- Orçamento respondido pelo cliente → aviso imediato
create or replace function public.fila_email_orcamento()
returns trigger language plpgsql security definer set search_path = public as $$
declare o record;
begin
  if new.respondido_em is not null and old.respondido_em is null then
    select codigo_os, titulo into o from ordens_servico where id = new.os_id;
    insert into email_fila (company_id, tipo, referencia, dados)
    values (new.company_id, 'orcamento', new.id::text, jsonb_build_object(
      'os_id', new.os_id, 'codigo_os', o.codigo_os, 'titulo', o.titulo, 'decisao', new.decisao,
      'cliente_nome', new.cliente_nome, 'total', new.total_enviado, 'justificativa', new.justificativa))
    on conflict do nothing;
  end if;
  return new;
end; $$;
revoke execute on function public.fila_email_orcamento() from public, anon, authenticated;
drop trigger if exists trg_fila_email_orcamento on public.orcamento_links;
create trigger trg_fila_email_orcamento after update on public.orcamento_links
  for each row execute function public.fila_email_orcamento();

-- Chamado aberto pelo QR Code → aviso imediato
create or replace function public.fila_email_chamado_qr()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.canal = 'qr' and new.company_id is not null then
    insert into email_fila (company_id, tipo, referencia, dados)
    values (new.company_id, 'chamado_qr', new.id::text, jsonb_build_object(
      'codigo', new.codigo, 'ativo', new.ativo_nome, 'ativo_codigo', new.ativo_codigo, 'unidade', new.bloco_nome,
      'andar', new.andar, 'sala', new.sala, 'descricao', new.descricao_problema,
      'solicitante', new.solicitante_nome, 'telefone', coalesce(new.telefone, new.ramal)))
    on conflict do nothing;
  end if;
  return new;
end; $$;
revoke execute on function public.fila_email_chamado_qr() from public, anon, authenticated;
drop trigger if exists trg_fila_email_chamado_qr on public.chamados;
create trigger trg_fila_email_chamado_qr after insert on public.chamados
  for each row execute function public.fila_email_chamado_qr();
