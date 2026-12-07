-- Portal do cliente (dez/2026): link (sem login) para o cliente de um contrato acompanhar
-- chamados e O.S. das unidades dele, baixar as medições fechadas e os documentos (AVCB, PMOC...).
create table if not exists public.portal_links (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  contrato_id uuid not null references public.contratos(id) on delete cascade,
  token text not null unique,
  criado_por uuid,
  created_at timestamptz not null default now(),
  revogado boolean not null default false,
  ultimo_acesso timestamptz
);
create index if not exists idx_portal_links_company on public.portal_links (company_id);
create index if not exists idx_portal_links_contrato on public.portal_links (contrato_id);
alter table public.portal_links enable row level security;
create policy portal_links_select on public.portal_links for select to authenticated
  using (company_id = (select public.get_my_company_id()) and (select public.has_permission('medicao.visualizar')));

-- Cria um link novo para o contrato (o anterior deixa de funcionar)
create or replace function public.gerar_link_portal(p_contrato_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare v_empresa uuid := public.get_my_company_id(); v_token text;
begin
  if not exists (select 1 from contratos where id = p_contrato_id and company_id = v_empresa) then
    raise exception 'Contrato não encontrado.';
  end if;
  if not public.has_permission('medicao.editar') then raise exception 'Você não tem permissão para compartilhar o portal.'; end if;
  update portal_links set revogado = true where contrato_id = p_contrato_id and not revogado;
  v_token := encode(extensions.gen_random_bytes(24), 'hex');
  insert into portal_links (company_id, contrato_id, token, criado_por)
  values (v_empresa, p_contrato_id, v_token, (select id from profiles where user_id = auth.uid() and company_id = v_empresa limit 1));
  return v_token;
end; $$;
revoke execute on function public.gerar_link_portal(uuid) from public, anon;
grant execute on function public.gerar_link_portal(uuid) to authenticated;

-- Desliga o link do contrato
create or replace function public.revogar_link_portal(p_contrato_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from contratos where id = p_contrato_id and company_id = public.get_my_company_id()) then
    raise exception 'Contrato não encontrado.';
  end if;
  if not public.has_permission('medicao.editar') then raise exception 'Sem permissão.'; end if;
  update portal_links set revogado = true where contrato_id = p_contrato_id and not revogado;
end; $$;
revoke execute on function public.revogar_link_portal(uuid) from public, anon;
grant execute on function public.revogar_link_portal(uuid) to authenticated;
