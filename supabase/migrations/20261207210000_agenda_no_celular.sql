-- Agenda no celular (dez/2026): link de calendário (iCal) por pessoa, para assinar no Google Agenda / iPhone.
create table if not exists public.agenda_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,                      -- usuário do login (auth)
  company_id uuid not null references public.companies(id) on delete cascade,
  escopo text not null check (escopo in ('minhas', 'empresa')),
  token text not null unique,
  created_at timestamptz not null default now(),
  ultimo_acesso timestamptz,
  constraint agenda_links_unico unique (user_id, company_id, escopo)
);
create index if not exists idx_agenda_links_company on public.agenda_links (company_id);
alter table public.agenda_links enable row level security;
create policy agenda_links_ver_proprios on public.agenda_links for select to authenticated
  using (user_id = (select auth.uid()) and company_id = (select public.get_my_company_id()));
create policy agenda_links_apagar_proprios on public.agenda_links for delete to authenticated
  using (user_id = (select auth.uid()) and company_id = (select public.get_my_company_id()));

-- Cria (ou troca) o link. "empresa" mostra a agenda de todos e exige permissão de ver O.S. ou preventivas.
create or replace function public.gerar_link_agenda(p_escopo text)
returns text language plpgsql security definer set search_path = public as $$
declare v_empresa uuid := public.get_my_company_id(); v_token text;
begin
  if auth.uid() is null or v_empresa is null then raise exception 'Faça login novamente.'; end if;
  if p_escopo not in ('minhas', 'empresa') then raise exception 'Opção inválida.'; end if;
  if p_escopo = 'empresa' and not (public.has_permission('painel_os.visualizar') or public.has_permission('ordens_preventivas.visualizar')) then
    raise exception 'Você não tem permissão para ver a agenda de toda a empresa.';
  end if;
  v_token := encode(extensions.gen_random_bytes(24), 'hex');
  insert into agenda_links (user_id, company_id, escopo, token) values (auth.uid(), v_empresa, p_escopo, v_token)
  on conflict (user_id, company_id, escopo) do update set token = excluded.token, created_at = now(), ultimo_acesso = null;
  return v_token;
end; $$;
revoke execute on function public.gerar_link_agenda(text) from public, anon;
grant execute on function public.gerar_link_agenda(text) to authenticated;
