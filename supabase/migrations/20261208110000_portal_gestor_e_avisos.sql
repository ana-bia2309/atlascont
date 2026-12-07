-- Portal do solicitante, parte 2 (dez/2026):
-- 1) Gestor do contrato: pessoa do cliente que, ao entrar no portal, vê o painel do contrato
--    (o que precisa de atenção, indicadores, chamados de todas as unidades, documentos e medições)
--    e pode cadastrar quem abre chamados.
-- 2) E-mail para quem abriu o chamado quando ele muda de etapa.
-- 3) Chamados abertos pelo portal também avisam a equipe por e-mail.

create table if not exists public.contrato_gestores (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  contrato_id uuid not null references public.contratos(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint contrato_gestores_unico unique (contrato_id, profile_id)
);
create index if not exists contrato_gestores_company_idx on public.contrato_gestores (company_id);
create index if not exists contrato_gestores_profile_idx on public.contrato_gestores (profile_id);
alter table public.contrato_gestores enable row level security;

drop policy if exists contrato_gestores_ler on public.contrato_gestores;
create policy contrato_gestores_ler on public.contrato_gestores for select to authenticated
  using (company_id = (select public.get_my_company_id()) and (
    profile_id = (select public.portal_meu_profile_id())
    or (select public.has_permission('medicao.visualizar'))
    or (select public.has_role((select auth.uid()), 'administrador'::app_role))));
drop policy if exists contrato_gestores_incluir on public.contrato_gestores;
create policy contrato_gestores_incluir on public.contrato_gestores for insert to authenticated
  with check (company_id = (select public.get_my_company_id()) and (
    (select public.has_permission('medicao.editar')) or (select public.has_role((select auth.uid()), 'administrador'::app_role)))
    and exists (select 1 from public.contratos c where c.id = contrato_id and c.company_id = contrato_gestores.company_id)
    and exists (select 1 from public.profiles p where p.id = profile_id and p.company_id = contrato_gestores.company_id));
drop policy if exists contrato_gestores_remover on public.contrato_gestores;
create policy contrato_gestores_remover on public.contrato_gestores for delete to authenticated
  using (company_id = (select public.get_my_company_id()) and (
    (select public.has_permission('medicao.editar')) or (select public.has_role((select auth.uid()), 'administrador'::app_role))));

-- Pessoas que o gestor cadastrou para abrir chamados (gravado pela função de convite)
create table if not exists public.contrato_convites (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  contrato_id uuid not null references public.contratos(id) on delete cascade,
  profile_id uuid references public.profiles(id) on delete set null,
  nome text,
  email text,
  convidado_por uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists contrato_convites_contrato_idx on public.contrato_convites (contrato_id);
create index if not exists contrato_convites_company_idx on public.contrato_convites (company_id);
create index if not exists contrato_convites_profile_idx on public.contrato_convites (profile_id);
create index if not exists contrato_convites_por_idx on public.contrato_convites (convidado_por);
alter table public.contrato_convites enable row level security;
drop policy if exists contrato_convites_ler on public.contrato_convites;
create policy contrato_convites_ler on public.contrato_convites for select to authenticated
  using (company_id = (select public.get_my_company_id()) and (
    (select public.has_permission('medicao.visualizar'))
    or (select public.has_role((select auth.uid()), 'administrador'::app_role))
    or exists (select 1 from public.contrato_gestores g where g.contrato_id = contrato_convites.contrato_id
               and g.profile_id = (select public.portal_meu_profile_id()))));

-- Usuários da empresa para escolher como gestor (só nome e e-mail; para a tela Medição)
create or replace function public.usuarios_para_gestor()
returns table (id uuid, nome text, email text) language sql stable security definer set search_path = public as $$
  select p.id, p.nome, p.email from profiles p
  where p.company_id = public.get_my_company_id() and coalesce(p.status::text, 'ativo') = 'ativo'
    and (public.has_permission('medicao.editar') or public.has_role(auth.uid(), 'administrador'::app_role))
  order by p.nome;
$$;
revoke execute on function public.usuarios_para_gestor() from public, anon;
grant execute on function public.usuarios_para_gestor() to authenticated;

-- portal_inicio passa a dizer de quais contratos a pessoa é gestora
create or replace function public.portal_inicio()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_company uuid := public.get_my_company_id();
  v_me uuid := public.portal_meu_profile_id();
  v_nome text; v_email text; v_cargo text;
  v_ultimo jsonb; v_empresa jsonb; v_blocos jsonb; v_contratos jsonb;
begin
  if auth.uid() is null or v_company is null then raise exception 'Faça login novamente.'; end if;
  select nullif(btrim(p.nome), ''), p.email, p.job_title into v_nome, v_email, v_cargo from profiles p where p.id = v_me;
  v_email := coalesce(v_email, (select u.email from auth.users u where u.id = auth.uid()));
  select jsonb_build_object('nome', c.name, 'logo_url', c.logo_url, 'telefone', c.telefone) into v_empresa from companies c where c.id = v_company;
  select jsonb_build_object('bloco_id', c.bloco_id, 'bloco_nome', c.bloco_nome, 'andar', c.andar, 'sala', c.sala,
                            'ramal', c.ramal, 'telefone', c.telefone, 'nome', c.solicitante_nome)
    into v_ultimo
  from chamados c where c.solicitante_id = v_me and v_me is not null order by c.created_at desc limit 1;
  select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'nome', b.nome) order by b.nome), '[]'::jsonb) into v_blocos
  from blocos b where b.company_id = v_company and coalesce(b.status, '') not ilike 'inativ%';
  select coalesce(jsonb_agg(jsonb_build_object('id', ct.id, 'numero', ct.numero, 'cliente_nome', ct.cliente_nome) order by ct.cliente_nome), '[]'::jsonb)
    into v_contratos
  from contrato_gestores g join contratos ct on ct.id = g.contrato_id
  where g.profile_id = v_me and v_me is not null and ct.company_id = v_company and ct.ativo;
  return jsonb_build_object(
    'nome', coalesce(v_nome, v_ultimo->>'nome', split_part(coalesce(v_email, ''), '@', 1)),
    'email', v_email, 'cargo', v_cargo, 'tem_perfil', v_me is not null,
    'empresa', v_empresa, 'ultimo_local', v_ultimo, 'blocos', v_blocos, 'contratos_gestor', v_contratos);
end; $$;
revoke execute on function public.portal_inicio() from public, anon;
grant execute on function public.portal_inicio() to authenticated;

-- ── E-mail para quem abriu o chamado ────────────────────────────────────────
create or replace function public.fila_email_solicitante(p_chamado_id uuid, p_etapa text)
returns void language plpgsql security definer set search_path = public as $$
declare
  c record;
  v_email text;
begin
  select ch.*, o.codigo_os, o.prazo as os_prazo,
         (select string_agg(distinct p.nome, ', ') from os_responsaveis r join profiles p on p.id = r.profile_id where r.os_id = ch.os_id) as tecnicos
    into c
  from chamados ch left join ordens_servico o on o.id = ch.os_id where ch.id = p_chamado_id;
  if not found or c.solicitante_id is null or c.cancelado_em is not null then return; end if;
  select nullif(btrim(email), '') into v_email from profiles where id = c.solicitante_id and coalesce(status::text, 'ativo') = 'ativo';
  if v_email is null then return; end if;
  insert into email_fila (company_id, tipo, referencia, dados)
  values (c.company_id, 'solicitante', c.id::text || ':' || p_etapa, jsonb_build_object(
    'para', v_email, 'nome', c.solicitante_nome, 'etapa', p_etapa, 'codigo', c.codigo, 'descricao', left(c.descricao_problema, 300),
    'ativo', c.ativo_nome, 'local', concat_ws(' · ', c.bloco_nome, c.andar, c.sala), 'os', c.codigo_os,
    'tecnicos', c.tecnicos, 'prazo', c.os_prazo, 'motivo', c.justificativa_recusa))
  on conflict do nothing;
end; $$;
revoke execute on function public.fila_email_solicitante(uuid, text) from public, anon, authenticated;

create or replace function public.trg_email_solicitante_chamado()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.solicitante_id is not null and new.cancelado_em is null
     and old.status = 'Em análise' and new.status = 'Encerrado' then
    perform public.fila_email_solicitante(new.id, case when new.os_id is not null then 'aceito' else 'recusado' end);
  end if;
  return new;
end; $$;
revoke execute on function public.trg_email_solicitante_chamado() from public, anon, authenticated;
drop trigger if exists trg_email_solicitante_chamado on public.chamados;
create trigger trg_email_solicitante_chamado after update of status on public.chamados
  for each row execute function public.trg_email_solicitante_chamado();

create or replace function public.trg_email_solicitante_os()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  r record;
begin
  if new.status is distinct from old.status and new.status in ('Em execução', 'Concluída') then
    for r in select id from chamados where os_id = new.id and solicitante_id is not null and cancelado_em is null loop
      perform public.fila_email_solicitante(r.id, case when new.status = 'Concluída' then 'concluido' else 'em_execucao' end);
    end loop;
  end if;
  return new;
end; $$;
revoke execute on function public.trg_email_solicitante_os() from public, anon, authenticated;
drop trigger if exists trg_email_solicitante_os on public.ordens_servico;
create trigger trg_email_solicitante_os after update of status on public.ordens_servico
  for each row execute function public.trg_email_solicitante_os();

-- ── Chamado aberto pelo portal também avisa a equipe ────────────────────────
create or replace function public.fila_email_chamado_qr()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.canal in ('qr', 'portal') and new.company_id is not null then
    insert into email_fila (company_id, tipo, referencia, dados)
    values (new.company_id, 'chamado_qr', new.id::text, jsonb_build_object(
      'codigo', new.codigo, 'ativo', new.ativo_nome, 'ativo_codigo', new.ativo_codigo, 'unidade', new.bloco_nome,
      'andar', new.andar, 'sala', new.sala, 'descricao', new.descricao_problema, 'canal', new.canal,
      'solicitante', new.solicitante_nome, 'telefone', coalesce(new.telefone, new.ramal)))
    on conflict do nothing;
  end if;
  return new;
end; $$;
revoke execute on function public.fila_email_chamado_qr() from public, anon, authenticated;
