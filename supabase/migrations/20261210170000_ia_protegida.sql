-- IA protegida: só quem está logado usa a IA, com limite por dia, e cada pergunta fica registrada.
-- As funções claude-proxy e openai-proxy passam a conferir o login e estes limites antes de chamar a IA.

-- Limites (uma linha só; o super admin muda na tela Super Admin › Uso da IA)
create table if not exists public.ia_config (
  id boolean primary key default true check (id),
  limite_usuario_dia integer not null default 50 check (limite_usuario_dia between 0 and 10000),
  limite_demo_visita integer not null default 10 check (limite_demo_visita between 0 and 1000),
  limite_demo_dia integer not null default 100 check (limite_demo_dia between 0 and 10000),
  max_tokens_usuario integer not null default 6000 check (max_tokens_usuario between 500 and 16000),
  max_tokens_demo integer not null default 2000 check (max_tokens_demo between 500 and 16000),
  updated_at timestamptz not null default now()
);
insert into public.ia_config (id) values (true) on conflict (id) do nothing;

alter table public.ia_config enable row level security;
drop policy if exists ia_config_super_admin on public.ia_config;
create policy ia_config_super_admin on public.ia_config for all to authenticated
  using (auth.email() = 'anafranca00@icloud.com') with check (auth.email() = 'anafranca00@icloud.com');

-- Cada pergunta respondida (gravado só pelo servidor)
create table if not exists public.ia_uso (
  id bigserial primary key,
  user_id uuid not null,
  company_id uuid references public.companies(id) on delete cascade,
  demo boolean not null default false,
  sessao text,
  funcao text not null default 'ia_atlas',
  modelo text,
  tokens_entrada integer not null default 0,
  tokens_saida integer not null default 0,
  custo_usd numeric(12, 6) not null default 0,
  criado_em timestamptz not null default now()
);
create index if not exists ia_uso_usuario_idx on public.ia_uso (user_id, criado_em desc);
create index if not exists ia_uso_empresa_idx on public.ia_uso (company_id, criado_em desc);
create index if not exists ia_uso_demo_idx on public.ia_uso (criado_em desc) where demo;

alter table public.ia_uso enable row level security;
drop policy if exists ia_uso_super_admin on public.ia_uso;
create policy ia_uso_super_admin on public.ia_uso for select to authenticated
  using (auth.email() = 'anafranca00@icloud.com');

-- Conferência de limite (chamada pelo servidor antes de cada pergunta).
-- Devolve null quando pode perguntar, ou o motivo: 'usuario_dia', 'demo_visita', 'demo_dia'.
create or replace function public.ia_verificar_limite(p_user uuid, p_demo boolean, p_sessao text)
returns text language plpgsql stable security definer set search_path to 'public' as $$
declare
  c public.ia_config;
  v_hoje timestamptz := date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
begin
  select * into c from ia_config where id;
  if p_demo then
    if p_sessao is not null and (select count(*) from ia_uso where demo and sessao = p_sessao and criado_em >= v_hoje) >= c.limite_demo_visita then
      return 'demo_visita';
    end if;
    if (select count(*) from ia_uso where demo and criado_em >= v_hoje) >= c.limite_demo_dia then
      return 'demo_dia';
    end if;
  elsif (select count(*) from ia_uso where user_id = p_user and criado_em >= v_hoje) >= c.limite_usuario_dia then
    return 'usuario_dia';
  end if;
  return null;
end; $$;
revoke all on function public.ia_verificar_limite(uuid, boolean, text) from public, anon, authenticated;

-- Resumo para o super admin: uso por empresa (e a demonstração separada)
create or replace function public.ia_uso_resumo(p_dias integer default 30)
returns table (
  empresa text, company_id uuid, demo boolean,
  perguntas_hoje bigint, perguntas_7_dias bigint, perguntas_periodo bigint,
  usuarios bigint, tokens_entrada bigint, tokens_saida bigint, custo_usd numeric, ultima timestamptz
) language plpgsql stable security definer set search_path to 'public' as $$
declare v_hoje timestamptz := date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
begin
  if coalesce(auth.email(), '') <> 'anafranca00@icloud.com' then raise exception 'Somente o super admin.'; end if;
  return query
  select
    case when u.demo then 'Visitantes da demonstração' else coalesce(c.name, 'Sem empresa') end,
    case when u.demo then null else u.company_id end,
    u.demo,
    count(*) filter (where u.criado_em >= v_hoje),
    count(*) filter (where u.criado_em >= now() - interval '7 days'),
    count(*),
    count(distinct u.user_id),
    coalesce(sum(u.tokens_entrada), 0)::bigint,
    coalesce(sum(u.tokens_saida), 0)::bigint,
    coalesce(sum(u.custo_usd), 0),
    max(u.criado_em)
  from ia_uso u left join companies c on c.id = u.company_id
  where u.criado_em >= now() - make_interval(days => greatest(1, least(p_dias, 365)))
  group by 1, 2, 3
  order by 6 desc;
end; $$;
revoke all on function public.ia_uso_resumo(integer) from public, anon;
grant execute on function public.ia_uso_resumo(integer) to authenticated;
