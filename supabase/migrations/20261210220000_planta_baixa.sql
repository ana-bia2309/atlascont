-- Planta baixa interativa: a planta de cada andar/bloco com os equipamentos marcados.
-- Cor do ponto: verde (tudo certo), amarelo (O.S. aberta), vermelho (O.S. atrasada ou equipamento parado).

-- Arquivos das plantas (imagem; PDF é convertido em imagem no navegador antes de enviar)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('plantas', 'plantas', false, 15728640, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists plantas_arquivos_ler on storage.objects;
create policy plantas_arquivos_ler on storage.objects for select to authenticated
  using (bucket_id = 'plantas' and (storage.foldername(name))[1] = public.get_my_company_id()::text);
drop policy if exists plantas_arquivos_enviar on storage.objects;
create policy plantas_arquivos_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'plantas' and (storage.foldername(name))[1] = public.get_my_company_id()::text and public.has_permission('plantas.editar'));
drop policy if exists plantas_arquivos_alterar on storage.objects;
create policy plantas_arquivos_alterar on storage.objects for update to authenticated
  using (bucket_id = 'plantas' and (storage.foldername(name))[1] = public.get_my_company_id()::text and public.has_permission('plantas.editar'));
drop policy if exists plantas_arquivos_apagar on storage.objects;
create policy plantas_arquivos_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'plantas' and (storage.foldername(name))[1] = public.get_my_company_id()::text and public.has_permission('plantas.editar'));

create table if not exists public.plantas (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  nome text not null check (length(trim(nome)) between 2 and 120),
  bloco_id uuid references public.blocos(id) on delete set null,
  andar text,
  arquivo_path text,
  -- Imagem fixa do próprio site (usada nos exemplos da demonstração)
  imagem_url text check (imagem_url is null or imagem_url ~ '^/[A-Za-z0-9/_.-]+$'),
  largura integer,
  altura integer,
  ordem integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists plantas_empresa on public.plantas (company_id, bloco_id, ordem);

create table if not exists public.planta_pontos (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  planta_id uuid not null references public.plantas(id) on delete cascade,
  ativo_id uuid not null references public.ativos(id) on delete cascade,
  x numeric(6,3) not null check (x between 0 and 100),
  y numeric(6,3) not null check (y between 0 and 100),
  created_at timestamptz not null default now(),
  unique (planta_id, ativo_id)
);
create index if not exists planta_pontos_ativo on public.planta_pontos (ativo_id);

create or replace function public.plantas_defaults()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and new.company_id is null then new.company_id := public.get_my_company_id(); end if;
  if tg_table_name = 'plantas' then new.updated_at := now(); end if;
  return new;
end; $$;
revoke execute on function public.plantas_defaults() from public, anon, authenticated;
drop trigger if exists trg_plantas_defaults on public.plantas;
create trigger trg_plantas_defaults before insert or update on public.plantas for each row execute function public.plantas_defaults();
drop trigger if exists trg_planta_pontos_defaults on public.planta_pontos;
create trigger trg_planta_pontos_defaults before insert on public.planta_pontos for each row execute function public.plantas_defaults();

alter table public.plantas enable row level security;
alter table public.planta_pontos enable row level security;

drop policy if exists plantas_ler on public.plantas;
create policy plantas_ler on public.plantas for select to authenticated
  using (company_id = public.get_my_company_id() and (public.has_permission('plantas.visualizar') or public.has_permission('painel_os.visualizar')));
drop policy if exists plantas_criar on public.plantas;
create policy plantas_criar on public.plantas for insert to authenticated
  with check (company_id = public.get_my_company_id() and public.has_permission('plantas.editar'));
drop policy if exists plantas_alterar on public.plantas;
create policy plantas_alterar on public.plantas for update to authenticated
  using (company_id = public.get_my_company_id() and public.has_permission('plantas.editar'))
  with check (company_id = public.get_my_company_id());
drop policy if exists plantas_apagar on public.plantas;
create policy plantas_apagar on public.plantas for delete to authenticated
  using (company_id = public.get_my_company_id() and public.has_permission('plantas.editar'));

drop policy if exists planta_pontos_ler on public.planta_pontos;
create policy planta_pontos_ler on public.planta_pontos for select to authenticated
  using (company_id = public.get_my_company_id() and (public.has_permission('plantas.visualizar') or public.has_permission('painel_os.visualizar')));
drop policy if exists planta_pontos_criar on public.planta_pontos;
create policy planta_pontos_criar on public.planta_pontos for insert to authenticated
  with check (company_id = public.get_my_company_id() and public.has_permission('plantas.editar')
    and exists (select 1 from public.plantas p where p.id = planta_id and p.company_id = public.get_my_company_id())
    and exists (select 1 from public.ativos a where a.id = ativo_id and a.company_id = public.get_my_company_id()));
drop policy if exists planta_pontos_alterar on public.planta_pontos;
create policy planta_pontos_alterar on public.planta_pontos for update to authenticated
  using (company_id = public.get_my_company_id() and public.has_permission('plantas.editar'))
  with check (company_id = public.get_my_company_id());
drop policy if exists planta_pontos_apagar on public.planta_pontos;
create policy planta_pontos_apagar on public.planta_pontos for delete to authenticated
  using (company_id = public.get_my_company_id() and public.has_permission('plantas.editar'));

-- Situação de cada equipamento marcado na planta (cor do ponto + O.S. abertas)
create or replace function public.planta_situacao(p_planta uuid)
returns table (
  ponto_id uuid, ativo_id uuid, x numeric, y numeric, nome text, codigo text, sala text,
  situacao text, os_abertas integer, os_atrasadas integer, parado boolean, ordens jsonb
) language plpgsql stable security definer set search_path to 'public' as $$
declare v_empresa uuid := public.get_my_company_id(); v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if v_empresa is null or not (public.has_permission('plantas.visualizar') or public.has_permission('painel_os.visualizar')) then return; end if;
  if not exists (select 1 from plantas p where p.id = p_planta and p.company_id = v_empresa) then return; end if;
  return query
  with abertas as (
    select pp.id as ponto, o.id, o.codigo_os, o.titulo, o.status, o.prazo,
      (o.prazo < v_hoje or o.sla_prazo_limite < now()) as atrasada
    from planta_pontos pp
    join ordens_servico o on o.company_id = v_empresa
      and o.status not in ('Concluída', 'Cancelada') and coalesce(o.arquivada, false) = false
      and (o.ativo_id = pp.ativo_id or exists (select 1 from os_ativos_vinculados v where v.os_id = o.id and v.ativo_id = pp.ativo_id))
    where pp.planta_id = p_planta
  )
  select pp.id, a.id, pp.x, pp.y, a.nome, a.codigo_identificacao, a.sala,
    case
      when a.disponibilidade_status = 'indisponivel' then 'parado'
      when exists (select 1 from abertas ab where ab.ponto = pp.id and ab.atrasada) then 'atrasada'
      when exists (select 1 from abertas ab where ab.ponto = pp.id) then 'os_aberta'
      else 'ok' end,
    (select count(*)::int from abertas ab where ab.ponto = pp.id),
    (select count(*)::int from abertas ab where ab.ponto = pp.id and ab.atrasada),
    coalesce(a.disponibilidade_status = 'indisponivel', false),
    coalesce((select jsonb_agg(jsonb_build_object('id', ab.id, 'codigo_os', ab.codigo_os, 'titulo', ab.titulo, 'status', ab.status, 'prazo', ab.prazo, 'atrasada', ab.atrasada) order by ab.atrasada desc, ab.prazo nulls last)
      from abertas ab where ab.ponto = pp.id), '[]'::jsonb)
  from planta_pontos pp join ativos a on a.id = pp.ativo_id
  where pp.planta_id = p_planta;
end; $$;
revoke all on function public.planta_situacao(uuid) from public, anon;
grant execute on function public.planta_situacao(uuid) to authenticated;

-- Onde o equipamento está (mini-mapa na O.S. e no equipamento)
create or replace function public.planta_do_ativo(p_ativo uuid)
returns table (planta_id uuid, nome text, arquivo_path text, imagem_url text, x numeric, y numeric)
language sql stable security definer set search_path to 'public' as $$
  select p.id, p.nome, p.arquivo_path, p.imagem_url, pp.x, pp.y
  from planta_pontos pp join plantas p on p.id = pp.planta_id
  where pp.ativo_id = p_ativo and pp.company_id = public.get_my_company_id()
    and (public.has_permission('plantas.visualizar') or public.has_permission('painel_os.visualizar'))
  order by p.ordem, p.nome limit 1;
$$;
revoke all on function public.planta_do_ativo(uuid) from public, anon;
grant execute on function public.planta_do_ativo(uuid) to authenticated;

-- Demonstração: permissão de ver, regras de só leitura e uma planta de exemplo
do $$
declare v_perfil uuid;
begin
  select perfil_acesso_id into v_perfil from public.demo_config limit 1;
  if v_perfil is not null then
    insert into public.permissoes_perfil (perfil_acesso_id, permissao)
    select v_perfil, 'plantas.visualizar'
    where not exists (select 1 from public.permissoes_perfil where perfil_acesso_id = v_perfil and permissao = 'plantas.visualizar');
  end if;
end $$;
select public.aplicar_demo_somente_leitura();

do $$
declare v_empresa uuid; v_bloco uuid; v_planta uuid;
begin
  select company_id into v_empresa from public.demo_config limit 1;
  if v_empresa is null or exists (select 1 from public.plantas where company_id = v_empresa) then return; end if;
  select id into v_bloco from public.blocos where company_id = v_empresa and nome = 'Centro Empresarial Ipê' limit 1;
  insert into public.plantas (company_id, nome, bloco_id, andar, imagem_url, largura, altura)
    values (v_empresa, 'Centro Empresarial Ipê — Térreo', v_bloco, 'Térreo', '/plantas-demo/ipe-terreo.svg', 1200, 800)
    returning id into v_planta;
  insert into public.planta_pontos (company_id, planta_id, ativo_id, x, y)
  select v_empresa, v_planta, a.id, p.x, p.y
  from (values ('CA-001', 14.0, 24.0), ('CF-001', 23.0, 32.0), ('PA-001', 43.0, 36.0), ('AC-004', 34.0, 66.0), ('AC-003', 75.0, 34.0))
    as p(codigo, x, y)
  join public.ativos a on a.company_id = v_empresa and a.codigo_identificacao = p.codigo;
end $$;
