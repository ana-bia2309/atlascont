-- Portal do solicitante:
-- 1. "Eu também tenho esse problema": em vez de abrir outro chamado, a pessoa
--    se junta ao que já existe e passa a acompanhá-lo.
-- 2. Mural de avisos do prédio (manutenções programadas, interrupções…).
-- 3. Dicas antes de abrir o chamado (padrão do sistema + dicas da empresa).

-- ── 1. Quem também foi afetado ──────────────────────────────────────────────
create table if not exists public.chamados_apoios (
  id uuid primary key default gen_random_uuid(),
  chamado_id uuid not null references public.chamados(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  company_id uuid not null,
  comentario text,
  created_at timestamptz not null default now(),
  unique (chamado_id, profile_id)
);
create index if not exists idx_chamados_apoios_chamado on public.chamados_apoios (chamado_id);
create index if not exists idx_chamados_apoios_profile on public.chamados_apoios (profile_id);
alter table public.chamados_apoios enable row level security;
drop policy if exists chamados_apoios_ler on public.chamados_apoios;
create policy chamados_apoios_ler on public.chamados_apoios for select to authenticated
  using (company_id = public.get_my_company_id());

create or replace function public.portal_tambem_afetado(p_chamado_id uuid, p_comentario text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := public.portal_meu_profile_id();
  v_company uuid := public.get_my_company_id();
  c record;
begin
  if v_me is null or v_company is null then raise exception 'Faça login novamente.'; end if;
  select ch.*, o.status as os_status into c from chamados ch left join ordens_servico o on o.id = ch.os_id
  where ch.id = p_chamado_id and ch.company_id = v_company;
  if not found then raise exception 'Chamado não encontrado.'; end if;
  if c.solicitante_id = v_me then raise exception 'Este chamado já é seu.'; end if;
  if c.cancelado_em is not null or (c.status = 'Encerrado' and c.os_id is null) or c.os_status in ('Concluída', 'Cancelada') then
    raise exception 'Este chamado já foi encerrado.';
  end if;
  insert into chamados_apoios (chamado_id, profile_id, company_id, comentario)
  values (p_chamado_id, v_me, v_company, nullif(left(btrim(coalesce(p_comentario, '')), 1000), ''))
  on conflict (chamado_id, profile_id) do update set comentario = coalesce(excluded.comentario, chamados_apoios.comentario);
end; $$;
revoke execute on function public.portal_tambem_afetado(uuid, text) from public, anon;
grant execute on function public.portal_tambem_afetado(uuid, text) to authenticated;

create or replace function public.portal_deixar_de_acompanhar(p_chamado_id uuid)
returns void language sql security definer set search_path = public as $$
  delete from chamados_apoios where chamado_id = p_chamado_id and profile_id = public.portal_meu_profile_id();
$$;
revoke execute on function public.portal_deixar_de_acompanhar(uuid) from public, anon;
grant execute on function public.portal_deixar_de_acompanhar(uuid) to authenticated;

-- ── 2. Mural de avisos ──────────────────────────────────────────────────────
create table if not exists public.avisos_predio (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  bloco_id uuid references public.blocos(id) on delete set null,
  ativo_id uuid references public.ativos(id) on delete set null,
  preventiva_id uuid,
  tipo text not null default 'manutencao' check (tipo in ('manutencao', 'interrupcao', 'aviso')),
  titulo text not null check (length(btrim(titulo)) between 3 and 150),
  mensagem text check (mensagem is null or length(mensagem) <= 2000),
  inicio timestamptz not null default now(),
  fim timestamptz,
  publicado boolean not null default true,
  criado_por uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (fim is null or fim >= inicio)
);
create index if not exists idx_avisos_predio_company on public.avisos_predio (company_id, inicio);
alter table public.avisos_predio enable row level security;
drop policy if exists avisos_predio_ler on public.avisos_predio;
create policy avisos_predio_ler on public.avisos_predio for select to authenticated
  using (company_id = public.get_my_company_id());
drop policy if exists avisos_predio_gravar on public.avisos_predio;
create policy avisos_predio_gravar on public.avisos_predio for all to authenticated
  using (company_id = public.get_my_company_id() and public.has_permission('chamados_externos.analisar'))
  with check (company_id = public.get_my_company_id() and public.has_permission('chamados_externos.analisar'));

-- ── 3. Dicas ────────────────────────────────────────────────────────────────
create table if not exists public.portal_dicas (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  categoria text not null check (categoria in ('ar', 'elevador', 'iluminacao', 'hidraulica', 'eletrica', 'geral')),
  problema text,
  texto text not null check (length(btrim(texto)) between 5 and 500),
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists idx_portal_dicas_company on public.portal_dicas (company_id, categoria);
alter table public.portal_dicas enable row level security;
drop policy if exists portal_dicas_ler on public.portal_dicas;
create policy portal_dicas_ler on public.portal_dicas for select to authenticated
  using (company_id = public.get_my_company_id());
drop policy if exists portal_dicas_gravar on public.portal_dicas;
create policy portal_dicas_gravar on public.portal_dicas for all to authenticated
  using (company_id = public.get_my_company_id() and public.has_permission('chamados_externos.analisar'))
  with check (company_id = public.get_my_company_id() and public.has_permission('chamados_externos.analisar'));

create table if not exists public.portal_config (
  company_id uuid primary key,
  dicas_padrao boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.portal_config enable row level security;
drop policy if exists portal_config_ler on public.portal_config;
create policy portal_config_ler on public.portal_config for select to authenticated
  using (company_id = public.get_my_company_id());
drop policy if exists portal_config_gravar on public.portal_config;
create policy portal_config_gravar on public.portal_config for all to authenticated
  using (company_id = public.get_my_company_id() and public.has_permission('chamados_externos.analisar'))
  with check (company_id = public.get_my_company_id() and public.has_permission('chamados_externos.analisar'));

-- Quantas vezes a dica resolveu (chamados evitados)
create table if not exists public.portal_dicas_uso (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  profile_id uuid references public.profiles(id) on delete set null,
  categoria text,
  problema text,
  resolveu boolean not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_portal_dicas_uso_company on public.portal_dicas_uso (company_id, created_at);
alter table public.portal_dicas_uso enable row level security;
drop policy if exists portal_dicas_uso_ler on public.portal_dicas_uso;
create policy portal_dicas_uso_ler on public.portal_dicas_uso for select to authenticated
  using (company_id = public.get_my_company_id());

create or replace function public.portal_registrar_dica(p_categoria text, p_problema text, p_resolveu boolean)
returns void language plpgsql security definer set search_path = public as $$
declare v_company uuid := public.get_my_company_id();
begin
  if v_company is null then return; end if;
  -- no máximo 30 registros por pessoa por dia
  if (select count(*) from portal_dicas_uso where profile_id = public.portal_meu_profile_id() and created_at > now() - interval '1 day') >= 30 then return; end if;
  insert into portal_dicas_uso (company_id, profile_id, categoria, problema, resolveu)
  values (v_company, public.portal_meu_profile_id(), left(p_categoria, 30), left(p_problema, 80), coalesce(p_resolveu, false));
end; $$;
revoke execute on function public.portal_registrar_dica(text, text, boolean) from public, anon;
grant execute on function public.portal_registrar_dica(text, text, boolean) to authenticated;

-- ── Funções do portal atualizadas ───────────────────────────────────────────
create or replace function public.portal_inicio()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_company uuid := public.get_my_company_id();
  v_me uuid := public.portal_meu_profile_id();
  v_nome text; v_email text; v_cargo text;
  v_ultimo jsonb; v_empresa jsonb; v_blocos jsonb; v_contratos jsonb; v_avisos jsonb; v_dicas jsonb;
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
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', a.id, 'tipo', a.tipo, 'titulo', a.titulo, 'mensagem', a.mensagem, 'inicio', a.inicio, 'fim', a.fim,
      'bloco_id', a.bloco_id, 'bloco_nome', b.nome, 'ativo_nome', at.nome, 'ativo_codigo', at.codigo_identificacao
    ) order by a.inicio), '[]'::jsonb) into v_avisos
  from avisos_predio a
  left join blocos b on b.id = a.bloco_id
  left join ativos at on at.id = a.ativo_id
  where a.company_id = v_company and a.publicado
    and (a.fim is null or a.fim >= now()) and a.inicio <= now() + interval '14 days';
  select coalesce(jsonb_agg(jsonb_build_object('categoria', d.categoria, 'problema', d.problema, 'texto', d.texto) order by d.created_at), '[]'::jsonb)
    into v_dicas
  from portal_dicas d where d.company_id = v_company and d.ativo;
  return jsonb_build_object(
    'nome', coalesce(v_nome, v_ultimo->>'nome', split_part(coalesce(v_email, ''), '@', 1)),
    'email', v_email, 'cargo', v_cargo, 'tem_perfil', v_me is not null,
    'empresa', v_empresa, 'ultimo_local', v_ultimo, 'blocos', v_blocos, 'contratos_gestor', v_contratos,
    'avisos', v_avisos, 'dicas', v_dicas,
    'dicas_padrao', coalesce((select dicas_padrao from portal_config where company_id = v_company), true));
end; $$;
revoke execute on function public.portal_inicio() from public, anon;
grant execute on function public.portal_inicio() to authenticated;

create or replace function public.portal_buscar_equipamento(p_codigo text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_company uuid := public.get_my_company_id();
  v_me uuid := public.portal_meu_profile_id();
  v_txt text := btrim(coalesce(p_codigo, ''));
  v_uuid text;
  v_norm text;
  a ativos%rowtype;
  v_aberto jsonb;
  v_aviso jsonb;
begin
  if auth.uid() is null or v_company is null then raise exception 'Faça login novamente.'; end if;
  if length(v_txt) < 2 or length(v_txt) > 300 then return null; end if;
  v_uuid := substring(lower(v_txt) from '([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})');
  if v_uuid is not null then
    select at.* into a from ativos at where at.id = v_uuid::uuid and at.company_id = v_company;
  end if;
  if a.id is null then
    v_norm := upper(regexp_replace(v_txt, '[^A-Za-z0-9]', '', 'g'));
    if length(v_norm) < 2 then return null; end if;
    select at.* into a from ativos at
    where at.company_id = v_company
      and (upper(regexp_replace(coalesce(at.codigo_identificacao, ''), '[^A-Za-z0-9]', '', 'g')) = v_norm
        or upper(regexp_replace(coalesce(at.patrimonio, ''), '[^A-Za-z0-9]', '', 'g')) = v_norm)
    order by (upper(regexp_replace(coalesce(at.codigo_identificacao, ''), '[^A-Za-z0-9]', '', 'g')) = v_norm) desc
    limit 1;
  end if;
  if a.id is null or coalesce(a.status, '') ilike 'exclu%' then return null; end if;

  select jsonb_build_object('id', c.id, 'codigo', c.codigo, 'created_at', c.created_at,
           'meu', c.solicitante_id is not distinct from v_me,
           'eu_tambem', exists (select 1 from chamados_apoios p where p.chamado_id = c.id and p.profile_id = v_me),
           'afetados', 1 + (select count(*) from chamados_apoios p where p.chamado_id = c.id),
           'descricao', left(c.descricao_problema, 200),
           'situacao', case when c.os_id is null then 'Em análise' else coalesce(o.status, 'Em andamento') end)
    into v_aberto
  from chamados c left join ordens_servico o on o.id = c.os_id
  where c.ativo_id = a.id and c.company_id = v_company and c.cancelado_em is null
    and c.created_at > now() - interval '60 days'
    and (c.status = 'Em análise' or (c.os_id is not null and coalesce(o.status, '') not in ('Concluída', 'Cancelada')))
  order by c.created_at desc limit 1;

  select jsonb_build_object('tipo', av.tipo, 'titulo', av.titulo, 'mensagem', av.mensagem, 'inicio', av.inicio, 'fim', av.fim)
    into v_aviso
  from avisos_predio av
  where av.company_id = v_company and av.publicado and av.ativo_id = a.id
    and av.inicio <= now() + interval '1 day' and (av.fim is null or av.fim >= now())
  order by av.inicio limit 1;

  return jsonb_build_object('id', a.id, 'nome', a.nome, 'codigo', a.codigo_identificacao, 'categoria', a.categoria,
    'tipo', a.tipo, 'marca', a.marca, 'modelo', a.modelo, 'sistema', a.sistema,
    'bloco_id', a.bloco_id, 'bloco_nome', (select b.nome from blocos b where b.id = a.bloco_id),
    'andar', a.andar, 'sala', coalesce(nullif(a.sala, ''), a.identificacao_ambiente),
    'chamado_aberto', v_aberto, 'aviso', v_aviso);
end; $$;
revoke execute on function public.portal_buscar_equipamento(text) from public, anon;
grant execute on function public.portal_buscar_equipamento(text) to authenticated;

create or replace function public.portal_meus_chamados()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_me uuid := public.portal_meu_profile_id();
begin
  if v_me is null then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(x.j order by x.created_at desc) from (
      select c.created_at, jsonb_build_object(
        'id', c.id, 'codigo', c.codigo, 'status', c.status, 'canal', c.canal, 'created_at', c.created_at,
        'descricao', c.descricao_problema, 'foto_path', c.foto_path,
        'ativo_nome', c.ativo_nome, 'ativo_codigo', c.ativo_codigo,
        'bloco_nome', c.bloco_nome, 'andar', c.andar, 'sala', c.sala,
        'analisado_em', c.analisado_em, 'analisado_por_nome', c.analisado_por_nome,
        'justificativa_recusa', c.justificativa_recusa, 'cancelado_em', c.cancelado_em,
        'avaliacao', c.avaliacao, 'avaliacao_comentario', c.avaliacao_comentario, 'avaliado_em', c.avaliado_em,
        'acompanhando', c.solicitante_id is distinct from v_me,
        'afetados', 1 + (select count(*) from chamados_apoios p where p.chamado_id = c.id),
        'os', case when o.id is null then null else jsonb_build_object(
          'codigo', o.codigo_os, 'status', o.status, 'prazo', o.prazo, 'data_inicio', o.data_inicio,
          'finalizado_em', coalesce(o.finalizado_em, case when o.status = 'Concluída' then o.data_termino::timestamptz end),
          'tecnicos', (select coalesce(jsonb_agg(distinct p.nome), '[]'::jsonb) from os_responsaveis r join profiles p on p.id = r.profile_id where r.os_id = o.id),
          'fotos', (select coalesce(jsonb_agg(f.photo_url order by f.created_at desc), '[]'::jsonb)
                    from (select photo_url, created_at from os_photos where os_id = o.id and o.status = 'Concluída'
                          order by created_at desc limit 4) f)
        ) end,
        'complementos', (select coalesce(jsonb_agg(jsonb_build_object('texto', k.texto, 'foto_path', k.foto_path,
                           'created_at', k.created_at, 'autor_nome', k.autor_nome) order by k.created_at), '[]'::jsonb)
                         from chamados_complementos k where k.chamado_id = c.id)
      ) j
      from chamados c left join ordens_servico o on o.id = c.os_id
      where c.solicitante_id = v_me
         or exists (select 1 from chamados_apoios p where p.chamado_id = c.id and p.profile_id = v_me)
      order by c.created_at desc limit 200
    ) x), '[]'::jsonb);
end; $$;
revoke execute on function public.portal_meus_chamados() from public, anon;
grant execute on function public.portal_meus_chamados() to authenticated;

-- Fotos (do chamado e da O.S.) também podem ser vistas por quem está acompanhando
create or replace function public.portal_foto_visivel(p_bucket text, p_name text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  v_me uuid := public.portal_meu_profile_id();
  v_os text;
begin
  if v_me is null or p_name is null then return false; end if;
  if p_bucket = 'chamados-fotos' then
    return exists (
      select 1 from chamados c
      where (c.foto_path = p_name or exists (select 1 from chamados_complementos k where k.chamado_id = c.id and k.foto_path = p_name))
        and (c.solicitante_id = v_me or exists (select 1 from chamados_apoios a where a.chamado_id = c.id and a.profile_id = v_me)));
  elsif p_bucket = 'anexos-os' then
    v_os := split_part(p_name, '/', 1);
    if v_os !~ '^[0-9a-f-]{36}$' then return false; end if;
    return exists (select 1 from chamados c where c.os_id = v_os::uuid
      and (c.solicitante_id = v_me or exists (select 1 from chamados_apoios a where a.chamado_id = c.id and a.profile_id = v_me)));
  end if;
  return false;
end; $$;
revoke execute on function public.portal_foto_visivel(text, text) from public, anon;
grant execute on function public.portal_foto_visivel(text, text) to authenticated;

-- Avisos por e-mail também para quem está acompanhando
create or replace function public.fila_email_solicitante(p_chamado_id uuid, p_etapa text)
returns void language plpgsql security definer set search_path = public as $$
declare
  c record;
  r record;
begin
  select ch.*, o.codigo_os, o.prazo as os_prazo,
         (select string_agg(distinct p.nome, ', ') from os_responsaveis r join profiles p on p.id = r.profile_id where r.os_id = ch.os_id) as tecnicos
    into c
  from chamados ch left join ordens_servico o on o.id = ch.os_id where ch.id = p_chamado_id;
  if not found or c.cancelado_em is not null then return; end if;
  for r in
    select p.id, nullif(btrim(p.email), '') as email, p.nome, coalesce(p.id = c.solicitante_id, false) as dono
    from profiles p
    where (p.id = c.solicitante_id or p.id in (select profile_id from chamados_apoios where chamado_id = c.id))
      and coalesce(p.status::text, 'ativo') = 'ativo'
  loop
    continue when r.email is null;
    insert into email_fila (company_id, tipo, referencia, dados)
    values (c.company_id, 'solicitante',
      c.id::text || ':' || p_etapa || case when r.dono then '' else ':' || r.id::text end,
      jsonb_build_object(
        'para', r.email, 'nome', case when r.dono then c.solicitante_nome else r.nome end, 'etapa', p_etapa, 'codigo', c.codigo,
        'descricao', left(c.descricao_problema, 300), 'acompanhando', not r.dono,
        'ativo', c.ativo_nome, 'local', concat_ws(' · ', c.bloco_nome, c.andar, c.sala), 'os', c.codigo_os,
        'tecnicos', c.tecnicos, 'prazo', c.os_prazo, 'motivo', c.justificativa_recusa))
    on conflict do nothing;
  end loop;
end; $$;
revoke execute on function public.fila_email_solicitante(uuid, text) from public, anon, authenticated;
