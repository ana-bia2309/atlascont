-- Modelos de O.S.: serviços que se repetem (limpeza de split, troca de lâmpadas,
-- desentupimento…) cadastrados uma vez, com tipo, prioridade, prazo, descrição,
-- atividades (passo a passo) e materiais. Ao abrir uma O.S., "Usar modelo" preenche tudo.

create table if not exists public.modelos_os (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  nome text not null check (length(trim(nome)) between 2 and 120),
  descricao text,
  tipo_servico text,
  natureza_servico text,
  prioridade text,
  prazo_dias integer check (prazo_dias is null or prazo_dias between 0 and 365),
  atividades text[] not null default '{}',
  -- [{material_id, nome_material, unidade, quantidade, custo_unitario}]
  materiais jsonb not null default '[]'::jsonb check (jsonb_typeof(materiais) = 'array'),
  vezes_usado integer not null default 0,
  ativo boolean not null default true,
  criado_por uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists modelos_os_empresa on public.modelos_os (company_id, ativo, nome);

create or replace function public.modelos_os_defaults()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.company_id is null then new.company_id := public.get_my_company_id(); end if;
    if new.criado_por is null then new.criado_por := auth.uid(); end if;
  end if;
  new.updated_at := now();
  return new;
end; $$;
revoke execute on function public.modelos_os_defaults() from public, anon, authenticated;
drop trigger if exists trg_modelos_os_defaults on public.modelos_os;
create trigger trg_modelos_os_defaults before insert or update on public.modelos_os
  for each row execute function public.modelos_os_defaults();

alter table public.modelos_os enable row level security;
drop policy if exists modelos_os_ler on public.modelos_os;
create policy modelos_os_ler on public.modelos_os for select to authenticated
  using (company_id = public.get_my_company_id() and public.has_permission('modelos_os.visualizar'));
drop policy if exists modelos_os_criar on public.modelos_os;
create policy modelos_os_criar on public.modelos_os for insert to authenticated
  with check (company_id = public.get_my_company_id() and public.has_permission('modelos_os.editar'));
drop policy if exists modelos_os_alterar on public.modelos_os;
create policy modelos_os_alterar on public.modelos_os for update to authenticated
  using (company_id = public.get_my_company_id() and public.has_permission('modelos_os.editar'))
  with check (company_id = public.get_my_company_id());
drop policy if exists modelos_os_apagar on public.modelos_os;
create policy modelos_os_apagar on public.modelos_os for delete to authenticated
  using (company_id = public.get_my_company_id() and public.has_permission('modelos_os.editar'));

-- Lista para o botão "Usar modelo": quem pode criar O.S. usa os modelos da empresa,
-- mesmo sem acesso à tela de cadastro dos modelos.
create or replace function public.modelos_os_opcoes()
returns setof public.modelos_os
language sql stable security definer set search_path to 'public' as $$
  select m.* from modelos_os m
  where m.company_id = public.get_my_company_id() and m.ativo
    and (public.has_permission('painel_os.criar') or public.has_permission('modelos_os.visualizar'))
  order by m.vezes_usado desc, m.nome;
$$;
revoke all on function public.modelos_os_opcoes() from public, anon;
grant execute on function public.modelos_os_opcoes() to authenticated;

-- Conta quantas vezes cada modelo foi usado (ordena os mais usados primeiro)
create or replace function public.registrar_uso_modelo_os(p_modelo uuid)
returns void language sql security definer set search_path to 'public' as $$
  update modelos_os set vezes_usado = vezes_usado + 1
  where id = p_modelo and company_id = public.get_my_company_id() and public.has_permission('painel_os.criar');
$$;
revoke all on function public.registrar_uso_modelo_os(uuid) from public, anon;
grant execute on function public.registrar_uso_modelo_os(uuid) to authenticated;

-- Demonstração: permissão de ver, regras de só leitura e exemplos
do $$
declare v_perfil uuid;
begin
  select perfil_acesso_id into v_perfil from public.demo_config limit 1;
  if v_perfil is not null then
    insert into public.permissoes_perfil (perfil_acesso_id, permissao)
    select v_perfil, 'modelos_os.visualizar'
    where not exists (select 1 from public.permissoes_perfil where perfil_acesso_id = v_perfil and permissao = 'modelos_os.visualizar');
  end if;
end $$;
select public.aplicar_demo_somente_leitura();

do $$
declare v_empresa uuid;
begin
  select company_id into v_empresa from public.demo_config limit 1;
  if v_empresa is null or exists (select 1 from public.modelos_os where company_id = v_empresa) then return; end if;
  insert into public.modelos_os (company_id, nome, descricao, tipo_servico, natureza_servico, prioridade, prazo_dias, atividades, materiais, vezes_usado) values
  (v_empresa, 'Limpeza de ar-condicionado split',
   'Limpeza completa do split: filtros, serpentina da evaporadora, bandeja e dreno. Conferir funcionamento ao final.',
   'Climatização', 'Manutenção', 'Média', 3,
   '{"Desligar o disjuntor do equipamento","Retirar e lavar os filtros","Aplicar limpador na serpentina","Limpar bandeja e desobstruir o dreno","Religar e medir a temperatura de saída"}',
   '[{"material_id":null,"nome_material":"Limpador de serpentina","unidade":"L","quantidade":1,"custo_unitario":38},{"material_id":null,"nome_material":"Pano de microfibra","unidade":"un","quantidade":2,"custo_unitario":6.5}]',
   12),
  (v_empresa, 'Troca de lâmpadas',
   'Substituição de lâmpadas queimadas por LED equivalente. Registrar quantidade trocada por ambiente.',
   'Elétrica', 'Manutenção', 'Baixa', 5,
   '{"Desligar o circuito","Trocar as lâmpadas queimadas","Testar o acendimento","Descartar as lâmpadas antigas no coletor"}',
   '[{"material_id":null,"nome_material":"Lâmpada LED tubular 18W","unidade":"un","quantidade":4,"custo_unitario":21.9}]',
   7),
  (v_empresa, 'Desentupimento de pia/ralo',
   'Desobstrução de pia, ralo ou vaso sanitário. Verificar se há vazamento após o serviço.',
   'Hidráulica', 'Manutenção', 'Alta', 1,
   '{"Isolar a área","Desobstruir com sonda ou desentupidor","Testar o escoamento","Conferir vazamentos e limpar o local"}',
   '[]',
   4);
end $$;
