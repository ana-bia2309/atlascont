-- Agenda de manutenção no portal do cliente: o cliente vê as preventivas e visitas
-- programadas das unidades do contrato e confirma o acesso ou pede outro horário.
-- As respostas chegam pelo portal (função portal-cliente, com o link ou o login do gestor).

create table if not exists public.agenda_acesso (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  contrato_id uuid not null references public.contratos(id) on delete cascade,
  tipo text not null check (tipo in ('os', 'preventiva')),
  item_id uuid not null,
  situacao text not null check (situacao in ('confirmado', 'outro_horario')),
  sugestao text check (sugestao is null or length(sugestao) <= 200),
  observacao text check (observacao is null or length(observacao) <= 500),
  nome text check (nome is null or length(nome) <= 120),
  via text not null default 'link' check (via in ('link', 'gestor')),
  respondido_em timestamptz not null default now(),
  visto_em timestamptz,
  visto_por uuid,
  unique (tipo, item_id)
);
create index if not exists agenda_acesso_empresa on public.agenda_acesso (company_id, visto_em, respondido_em desc);

alter table public.agenda_acesso enable row level security;
drop policy if exists agenda_acesso_ler on public.agenda_acesso;
create policy agenda_acesso_ler on public.agenda_acesso for select to authenticated
  using (company_id = public.get_my_company_id() and (public.has_permission('painel_os.visualizar') or public.has_permission('ordens_preventivas.visualizar')));

-- A equipe marca como visto o pedido de outro horário
create or replace function public.agenda_acesso_visto(p_id uuid)
returns void language sql security definer set search_path to 'public' as $$
  update agenda_acesso set visto_em = now(), visto_por = auth.uid()
  where id = p_id and company_id = public.get_my_company_id()
    and (public.has_permission('painel_os.editar') or public.has_permission('ordens_preventivas.editar'));
$$;
revoke all on function public.agenda_acesso_visto(uuid) from public, anon;
grant execute on function public.agenda_acesso_visto(uuid) to authenticated;

-- Quando a O.S./preventiva é remarcada, a resposta antiga deixa de valer
create or replace function public.agenda_acesso_limpar()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.data_inicio is distinct from old.data_inicio then
    delete from agenda_acesso where item_id = new.id and tipo = case when tg_table_name = 'ordens_preventivas' then 'preventiva' else 'os' end;
  end if;
  return new;
end; $$;
revoke execute on function public.agenda_acesso_limpar() from public, anon, authenticated;
drop trigger if exists trg_agenda_acesso_os on public.ordens_servico;
create trigger trg_agenda_acesso_os after update of data_inicio on public.ordens_servico for each row execute function public.agenda_acesso_limpar();
drop trigger if exists trg_agenda_acesso_prev on public.ordens_preventivas;
create trigger trg_agenda_acesso_prev after update of data_inicio on public.ordens_preventivas for each row execute function public.agenda_acesso_limpar();

select public.aplicar_demo_somente_leitura();
