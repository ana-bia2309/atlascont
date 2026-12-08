-- Primeiros passos: o progresso de implantação de cada empresa (unidades, equipamentos,
-- equipe, QR Codes, preventiva e divulgação dos links). Os passos se marcam sozinhos
-- a partir dos dados; "imprimiu os QR Codes" e "divulgou os links" ficam registrados aqui.

create table if not exists public.implantacao_marcos (
  company_id uuid not null references public.companies(id) on delete cascade,
  passo text not null check (passo in ('qr', 'links', 'oculto')),
  feito_em timestamptz not null default now(),
  feito_por uuid,
  primary key (company_id, passo)
);
alter table public.implantacao_marcos enable row level security;
-- sem políticas: só as funções abaixo leem e gravam

create or replace function public.progresso_implantacao_empresa(p_company uuid)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'unidades', (select count(*) from blocos where company_id = p_company),
    'equipamentos', (select count(*) from ativos where company_id = p_company),
    'pessoas', (select count(*) from profiles where company_id = p_company and user_id is not null),
    'planos', (select count(*) from planos_manutencao where company_id = p_company),
    'qr_em', (select feito_em from implantacao_marcos where company_id = p_company and passo = 'qr'),
    'links_em', (select feito_em from implantacao_marcos where company_id = p_company and passo = 'links'),
    'oculto_em', (select feito_em from implantacao_marcos where company_id = p_company and passo = 'oculto')
  );
$$;
revoke all on function public.progresso_implantacao_empresa(uuid) from public, anon, authenticated;

-- Para o administrador da empresa (os demais recebem null e o cartão não aparece)
create or replace function public.progresso_implantacao()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v_empresa uuid := public.get_my_company_id();
begin
  if v_empresa is null or not public.has_role(auth.uid(), 'administrador') then return null; end if;
  return public.progresso_implantacao_empresa(v_empresa);
end; $$;
revoke all on function public.progresso_implantacao() from public, anon;
grant execute on function public.progresso_implantacao() to authenticated;

-- 'qr' (imprimiu etiquetas), 'links' (copiou os links), 'oculto' (escondeu o cartão), 'mostrar' (voltar a mostrar)
create or replace function public.marcar_implantacao(p_passo text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_empresa uuid := public.get_my_company_id();
begin
  if v_empresa is null or not public.has_role(auth.uid(), 'administrador') then return; end if;
  if p_passo = 'mostrar' then
    delete from implantacao_marcos where company_id = v_empresa and passo = 'oculto';
  elsif p_passo in ('qr', 'links', 'oculto') then
    insert into implantacao_marcos (company_id, passo, feito_por) values (v_empresa, p_passo, auth.uid())
    on conflict (company_id, passo) do nothing;
  else
    raise exception 'Passo desconhecido.';
  end if;
end; $$;
revoke all on function public.marcar_implantacao(text) from public, anon;
grant execute on function public.marcar_implantacao(text) to authenticated;

-- Para o super admin: o progresso de todas as empresas (tela Gerenciar Empresas)
create or replace function public.progresso_implantacao_todas()
returns table (company_id uuid, dados jsonb) language plpgsql stable security definer set search_path to 'public' as $$
begin
  if coalesce(auth.email(), '') <> 'anafranca00@icloud.com' then raise exception 'Somente o super admin.'; end if;
  return query select c.id, public.progresso_implantacao_empresa(c.id) from companies c;
end; $$;
revoke all on function public.progresso_implantacao_todas() from public, anon;
grant execute on function public.progresso_implantacao_todas() to authenticated;
