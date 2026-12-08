-- Fornecedores e terceirizados: quem presta serviço ou fornece material, com contato,
-- documentos (contrato, seguro, certidões — usando Documentos e Vencimentos), as O.S.
-- que executaram e a nota média dessas O.S.

create table if not exists public.fornecedores (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  nome text not null check (length(trim(nome)) between 2 and 160),
  tipo text not null default 'servico' check (tipo in ('servico', 'material', 'ambos')),
  categorias text[] not null default '{}',
  documento text,
  contato_nome text,
  telefone text,
  email text,
  endereco text,
  observacoes text,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists fornecedores_empresa on public.fornecedores (company_id, ativo, nome);

create or replace function public.fornecedores_defaults()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and new.company_id is null then new.company_id := public.get_my_company_id(); end if;
  new.updated_at := now();
  return new;
end; $$;
revoke execute on function public.fornecedores_defaults() from public, anon, authenticated;
drop trigger if exists trg_fornecedores_defaults on public.fornecedores;
create trigger trg_fornecedores_defaults before insert or update on public.fornecedores
  for each row execute function public.fornecedores_defaults();

alter table public.fornecedores enable row level security;
drop policy if exists fornecedores_ler on public.fornecedores;
create policy fornecedores_ler on public.fornecedores for select to authenticated
  using (company_id = public.get_my_company_id() and public.has_permission('fornecedores.visualizar'));
drop policy if exists fornecedores_criar on public.fornecedores;
create policy fornecedores_criar on public.fornecedores for insert to authenticated
  with check (company_id = public.get_my_company_id() and public.has_permission('fornecedores.editar'));
drop policy if exists fornecedores_alterar on public.fornecedores;
create policy fornecedores_alterar on public.fornecedores for update to authenticated
  using (company_id = public.get_my_company_id() and public.has_permission('fornecedores.editar'))
  with check (company_id = public.get_my_company_id());
drop policy if exists fornecedores_apagar on public.fornecedores;
create policy fornecedores_apagar on public.fornecedores for delete to authenticated
  using (company_id = public.get_my_company_id() and public.has_permission('fornecedores.editar'));

-- A O.S. pode ser executada por uma empresa terceirizada
alter table public.ordens_servico add column if not exists fornecedor_id uuid references public.fornecedores(id) on delete set null;
create index if not exists ordens_servico_fornecedor on public.ordens_servico (fornecedor_id) where fornecedor_id is not null;

-- Documentos do fornecedor (contrato, seguro, certidões) ficam em Documentos e Vencimentos
alter table public.documentos_prediais add column if not exists fornecedor_id uuid references public.fornecedores(id) on delete cascade;
create index if not exists documentos_prediais_fornecedor on public.documentos_prediais (fornecedor_id) where fornecedor_id is not null;

-- Lista curta para escolher na O.S. (qualquer pessoa da empresa que abre O.S. pode ver os nomes)
create or replace function public.fornecedores_opcoes()
returns table (id uuid, nome text, categorias text[])
language sql stable security definer set search_path to 'public' as $$
  select f.id, f.nome, f.categorias from fornecedores f
  where f.company_id = public.get_my_company_id() and f.ativo order by f.nome;
$$;
revoke all on function public.fornecedores_opcoes() from public, anon;
grant execute on function public.fornecedores_opcoes() to authenticated;

-- Números de cada fornecedor: O.S., custo, nota média das avaliações e documentos
create or replace function public.fornecedores_resumo()
returns table (
  fornecedor_id uuid, os_total bigint, os_abertas bigint, ultima_os timestamptz,
  custo_total numeric, nota_media numeric, avaliacoes bigint, docs_vencidos bigint, docs_vencendo bigint
) language plpgsql stable security definer set search_path to 'public' as $$
declare v_empresa uuid := public.get_my_company_id(); v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if v_empresa is null or not public.has_permission('fornecedores.visualizar') then return; end if;
  return query
  select f.id,
    (select count(*) from ordens_servico o where o.fornecedor_id = f.id),
    (select count(*) from ordens_servico o where o.fornecedor_id = f.id and o.status not in ('Concluída', 'Cancelada')),
    (select max(o.created_at) from ordens_servico o where o.fornecedor_id = f.id),
    (select coalesce(sum(o.custo_total), 0) from ordens_servico o where o.fornecedor_id = f.id and o.status = 'Concluída'),
    (select round(avg(a.nota_geral)::numeric, 2) from avaliacoes_os a join ordens_servico o on o.id = a.os_id where o.fornecedor_id = f.id and a.rascunho = false),
    (select count(*) from avaliacoes_os a join ordens_servico o on o.id = a.os_id where o.fornecedor_id = f.id and a.rascunho = false),
    (select count(*) from documentos_prediais d where d.fornecedor_id = f.id and d.data_validade < v_hoje),
    (select count(*) from documentos_prediais d where d.fornecedor_id = f.id and d.data_validade between v_hoje and v_hoje + d.alertar_dias)
  from fornecedores f
  where f.company_id = v_empresa;
end; $$;
revoke all on function public.fornecedores_resumo() from public, anon;
grant execute on function public.fornecedores_resumo() to authenticated;

-- Demonstração: permissão de ver, regras de só leitura e exemplos
do $$
declare v_perfil uuid;
begin
  select perfil_acesso_id into v_perfil from public.demo_config limit 1;
  if v_perfil is not null then
    insert into public.permissoes_perfil (perfil_acesso_id, permissao)
    select v_perfil, 'fornecedores.visualizar'
    where not exists (select 1 from public.permissoes_perfil where perfil_acesso_id = v_perfil and permissao = 'fornecedores.visualizar');
  end if;
end $$;
select public.aplicar_demo_somente_leitura();

do $$
declare v_empresa uuid; hoje date := (now() at time zone 'America/Sao_Paulo')::date; f_clima uuid; f_eletrica uuid; f_elevador uuid;
begin
  select company_id into v_empresa from public.demo_config limit 1;
  if v_empresa is null or exists (select 1 from public.fornecedores where company_id = v_empresa) then return; end if;
  insert into public.fornecedores (company_id, nome, tipo, categorias, documento, contato_nome, telefone, email)
    values (v_empresa, 'FrioSul Climatização', 'servico', '{Climatização}', '11.222.333/0001-81', 'Ricardo', '(61) 99999-1001', 'contato@friosul.exemplo')
    returning id into f_clima;
  insert into public.fornecedores (company_id, nome, tipo, categorias, documento, contato_nome, telefone, email)
    values (v_empresa, 'Volt Engenharia Elétrica', 'servico', '{Elétrica}', '22.333.444/0001-05', 'Marina', '(61) 99999-1002', 'obras@volt.exemplo')
    returning id into f_eletrica;
  insert into public.fornecedores (company_id, nome, tipo, categorias, documento, contato_nome, telefone, email)
    values (v_empresa, 'Ascende Elevadores', 'servico', '{Elevadores}', '33.444.555/0001-10', 'Paulo', '(61) 99999-1003', 'suporte@ascende.exemplo')
    returning id into f_elevador;
  update public.ordens_servico set fornecedor_id = f_clima where company_id = v_empresa and tipo_servico = 'Climatização';
  update public.ordens_servico set fornecedor_id = f_eletrica where company_id = v_empresa and tipo_servico = 'Elétrica';
  insert into public.documentos_prediais (company_id, fornecedor_id, tipo, titulo, data_emissao, data_validade) values
    (v_empresa, f_clima, 'Contrato de prestação de serviço', 'Contrato de manutenção dos splits', hoje - 300, hoje + 65),
    (v_empresa, f_clima, 'Seguro de responsabilidade civil', 'Apólice RC', hoje - 340, hoje + 25),
    (v_empresa, f_eletrica, 'Contrato de prestação de serviço', 'Contrato de manutenção elétrica', hoje - 200, hoje + 165),
    (v_empresa, f_elevador, 'Contrato de prestação de serviço', 'Contrato de conservação dos elevadores', hoje - 380, hoje - 15);
end $$;
