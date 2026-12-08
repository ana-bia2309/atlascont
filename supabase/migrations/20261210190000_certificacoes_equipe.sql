-- Certificações da equipe: NR-10, NR-35, ASO, treinamentos… de cada pessoa, com validade,
-- aviso antes de vencer e (opcional) bloqueio de designar técnico com certificação vencida.

create table if not exists public.certificacoes_equipe (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  tipo text not null check (length(trim(tipo)) between 2 and 120),
  descricao text,
  instituicao text,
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
create index if not exists certificacoes_equipe_validade on public.certificacoes_equipe (company_id, data_validade);
create index if not exists certificacoes_equipe_pessoa on public.certificacoes_equipe (profile_id);

create or replace function public.certificacoes_equipe_defaults()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.company_id is null then new.company_id := public.get_my_company_id(); end if;
    if new.created_by is null then new.created_by := (select id from profiles where user_id = auth.uid() limit 1); end if;
  end if;
  -- a pessoa precisa ser da mesma empresa
  if not exists (select 1 from profiles p where p.id = new.profile_id and p.company_id = new.company_id) then
    raise exception 'Pessoa não encontrada nesta empresa.';
  end if;
  new.updated_at := now();
  return new;
end; $$;
revoke execute on function public.certificacoes_equipe_defaults() from public, anon, authenticated;
drop trigger if exists trg_certificacoes_equipe_defaults on public.certificacoes_equipe;
create trigger trg_certificacoes_equipe_defaults before insert or update on public.certificacoes_equipe
  for each row execute function public.certificacoes_equipe_defaults();

alter table public.certificacoes_equipe enable row level security;
drop policy if exists certificacoes_ler on public.certificacoes_equipe;
create policy certificacoes_ler on public.certificacoes_equipe for select to authenticated
  using (company_id = public.get_my_company_id() and public.has_permission('certificacoes.visualizar'));
drop policy if exists certificacoes_criar on public.certificacoes_equipe;
create policy certificacoes_criar on public.certificacoes_equipe for insert to authenticated
  with check (company_id = public.get_my_company_id() and public.has_permission('certificacoes.editar'));
drop policy if exists certificacoes_alterar on public.certificacoes_equipe;
create policy certificacoes_alterar on public.certificacoes_equipe for update to authenticated
  using (company_id = public.get_my_company_id() and public.has_permission('certificacoes.editar'))
  with check (company_id = public.get_my_company_id());
drop policy if exists certificacoes_apagar on public.certificacoes_equipe;
create policy certificacoes_apagar on public.certificacoes_equipe for delete to authenticated
  using (company_id = public.get_my_company_id() and public.has_permission('certificacoes.editar'));

-- Para a tela da O.S.: quem da empresa está com certificação vencida (só tipo e data,
-- sem arquivo), para avisar ao designar o técnico. Qualquer pessoa da empresa pode consultar.
create or replace function public.certificacoes_vencidas()
returns table (profile_id uuid, tipo text, data_validade date)
language sql stable security definer set search_path to 'public' as $$
  select c.profile_id, c.tipo, c.data_validade
  from certificacoes_equipe c
  where c.company_id = public.get_my_company_id()
    and c.data_validade < (now() at time zone 'America/Sao_Paulo')::date
    -- se a pessoa já tem uma certificação mais nova do mesmo tipo e válida, a antiga não conta
    and not exists (
      select 1 from certificacoes_equipe n
      where n.profile_id = c.profile_id and lower(n.tipo) = lower(c.tipo)
        and (n.data_validade is null or n.data_validade >= (now() at time zone 'America/Sao_Paulo')::date)
    );
$$;
revoke all on function public.certificacoes_vencidas() from public, anon;
grant execute on function public.certificacoes_vencidas() to authenticated;

-- Demonstração: o perfil só leitura também vê as certificações; e as regras de só leitura
-- passam a valer também para as tabelas novas
do $$
declare v_perfil uuid;
begin
  select perfil_acesso_id into v_perfil from public.demo_config limit 1;
  if v_perfil is not null then
    insert into public.permissoes_perfil (perfil_acesso_id, permissao)
    select v_perfil, 'certificacoes.visualizar'
    where not exists (select 1 from public.permissoes_perfil where perfil_acesso_id = v_perfil and permissao = 'certificacoes.visualizar');
  end if;
end $$;
select public.aplicar_demo_somente_leitura();

-- Exemplos na empresa de demonstração (só se ainda não houver nenhuma)
do $$
declare v_empresa uuid; hoje date := (now() at time zone 'America/Sao_Paulo')::date; p record; i integer := 0;
begin
  select company_id into v_empresa from public.demo_config limit 1;
  if v_empresa is null or exists (select 1 from public.certificacoes_equipe where company_id = v_empresa) then return; end if;
  for p in select id from public.profiles where company_id = v_empresa and user_id is null order by nome loop
    i := i + 1;
    insert into public.certificacoes_equipe (company_id, profile_id, tipo, instituicao, data_emissao, data_validade) values
      (v_empresa, p.id, 'NR-10 — Segurança em instalações elétricas', 'SENAI', hoje - 400, hoje - 400 + 730),
      (v_empresa, p.id, 'NR-35 — Trabalho em altura', 'SENAI', hoje - (700 + i * 10), hoje - (700 + i * 10) + 730),
      (v_empresa, p.id, 'ASO — Atestado de saúde ocupacional', 'Clínica Saúde Ocupacional', hoje - (340 + i * 15), hoje - (340 + i * 15) + 365);
  end loop;
end $$;
