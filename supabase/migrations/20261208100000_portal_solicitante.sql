-- Portal do solicitante (dez/2026): abrir chamado pelo QR/código, acompanhar, complementar,
-- cancelar e avaliar. Tudo por funções que só enxergam os chamados da própria pessoa,
-- então quem só abre chamados não precisa de permissão no restante do sistema.

alter table public.chamados add column if not exists cancelado_em timestamptz;
alter table public.chamados add column if not exists avaliacao_comentario text;
alter table public.chamados add column if not exists avaliado_em timestamptz;

create table if not exists public.chamados_complementos (
  id uuid primary key default gen_random_uuid(),
  chamado_id uuid not null references public.chamados(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  autor_profile_id uuid references public.profiles(id) on delete set null,
  autor_nome text,
  texto text,
  foto_path text,
  created_at timestamptz not null default now()
);
create index if not exists chamados_complementos_chamado_idx on public.chamados_complementos (chamado_id);
create index if not exists chamados_complementos_company_idx on public.chamados_complementos (company_id);
create index if not exists chamados_complementos_autor_idx on public.chamados_complementos (autor_profile_id);
create index if not exists chamados_solicitante_idx on public.chamados (solicitante_id);
alter table public.chamados_complementos enable row level security;

-- A equipe (quem vê chamados) lê os complementos da própria empresa; ninguém grava direto.
drop policy if exists chamados_complementos_ler on public.chamados_complementos;
create policy chamados_complementos_ler on public.chamados_complementos for select to authenticated
  using (company_id = (select public.get_my_company_id()) and (
    (select public.has_permission('chamados_externos.visualizar'))
    or (select public.has_permission('chamados_os.visualizar'))
    or (select public.has_role((select auth.uid()), 'administrador'::app_role))
  ));

-- ── utilidades ───────────────────────────────────────────────────────────────
create or replace function public.portal_meu_profile_id()
returns uuid language sql stable security definer set search_path = public as $$
  select p.id from profiles p
  where p.user_id = auth.uid() and p.company_id = public.get_my_company_id()
  order by p.created_at limit 1;
$$;
revoke execute on function public.portal_meu_profile_id() from public, anon;
grant execute on function public.portal_meu_profile_id() to authenticated;

-- Foto que a pessoa pode ver: a do próprio chamado, a dos complementos dele
-- e as fotos da O.S. gerada a partir dele.
create or replace function public.portal_foto_visivel(p_bucket text, p_name text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  v_me uuid := public.portal_meu_profile_id();
  v_os text;
begin
  if v_me is null or p_name is null then return false; end if;
  if p_bucket = 'chamados-fotos' then
    return exists (select 1 from chamados c where c.solicitante_id = v_me and c.foto_path = p_name)
        or exists (select 1 from chamados_complementos k join chamados c on c.id = k.chamado_id
                   where c.solicitante_id = v_me and k.foto_path = p_name);
  elsif p_bucket = 'anexos-os' then
    v_os := split_part(p_name, '/', 1);
    if v_os !~ '^[0-9a-f-]{36}$' then return false; end if;
    return exists (select 1 from chamados c where c.solicitante_id = v_me and c.os_id = v_os::uuid);
  end if;
  return false;
end; $$;
revoke execute on function public.portal_foto_visivel(text, text) from public, anon;
grant execute on function public.portal_foto_visivel(text, text) to authenticated;

drop policy if exists chamados_fotos_ler_solicitante on storage.objects;
create policy chamados_fotos_ler_solicitante on storage.objects for select to authenticated
  using (bucket_id = 'chamados-fotos' and public.portal_foto_visivel(bucket_id, name));
drop policy if exists anexos_os_ler_solicitante on storage.objects;
create policy anexos_os_ler_solicitante on storage.objects for select to authenticated
  using (bucket_id = 'anexos-os' and public.portal_foto_visivel(bucket_id, name));
-- A equipe também precisa ver as fotos enviadas como complemento
drop policy if exists chamados_fotos_ler_complemento on storage.objects;
create policy chamados_fotos_ler_complemento on storage.objects for select to authenticated
  using (bucket_id = 'chamados-fotos' and exists (
    select 1 from public.chamados_complementos k where k.foto_path = storage.objects.name
  ));

-- ── início do portal: nome, empresa, último local usado e prédios ────────────
create or replace function public.portal_inicio()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_company uuid := public.get_my_company_id();
  v_me uuid := public.portal_meu_profile_id();
  v_nome text; v_email text; v_cargo text;
  v_ultimo jsonb; v_empresa jsonb; v_blocos jsonb;
begin
  if auth.uid() is null or v_company is null then raise exception 'Faça login novamente.'; end if;
  select nullif(btrim(p.nome), ''), p.email, p.job_title into v_nome, v_email, v_cargo from profiles p where p.id = v_me;
  v_email := coalesce(v_email, (select u.email from auth.users u where u.id = auth.uid()));
  select jsonb_build_object('nome', c.name, 'logo_url', c.logo_url) into v_empresa from companies c where c.id = v_company;
  select jsonb_build_object('bloco_id', c.bloco_id, 'bloco_nome', c.bloco_nome, 'andar', c.andar, 'sala', c.sala,
                            'ramal', c.ramal, 'telefone', c.telefone, 'nome', c.solicitante_nome)
    into v_ultimo
  from chamados c where c.solicitante_id = v_me and v_me is not null order by c.created_at desc limit 1;
  select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'nome', b.nome) order by b.nome), '[]'::jsonb) into v_blocos
  from blocos b where b.company_id = v_company and coalesce(b.status, '') not ilike 'inativ%';
  return jsonb_build_object(
    'nome', coalesce(v_nome, v_ultimo->>'nome', split_part(coalesce(v_email, ''), '@', 1)),
    'email', v_email, 'cargo', v_cargo, 'tem_perfil', v_me is not null,
    'empresa', v_empresa, 'ultimo_local', v_ultimo, 'blocos', v_blocos);
end; $$;
revoke execute on function public.portal_inicio() from public, anon;
grant execute on function public.portal_inicio() to authenticated;

-- ── procurar o equipamento pelo código da etiqueta ou pelo QR ────────────────
create or replace function public.portal_buscar_equipamento(p_codigo text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_company uuid := public.get_my_company_id();
  v_txt text := btrim(coalesce(p_codigo, ''));
  v_uuid text;
  v_norm text;
  a ativos%rowtype;
  v_aberto jsonb;
begin
  if auth.uid() is null or v_company is null then raise exception 'Faça login novamente.'; end if;
  if length(v_txt) < 2 or length(v_txt) > 300 then return null; end if;
  -- O QR da etiqueta traz o endereço da página do equipamento (…/ativo/<id>)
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

  -- Já existe chamado aberto para este equipamento?
  select jsonb_build_object('codigo', c.codigo, 'created_at', c.created_at,
           'meu', c.solicitante_id is not distinct from public.portal_meu_profile_id(),
           'situacao', case when c.os_id is null then 'Em análise' else coalesce(o.status, 'Em andamento') end)
    into v_aberto
  from chamados c left join ordens_servico o on o.id = c.os_id
  where c.ativo_id = a.id and c.company_id = v_company and c.cancelado_em is null
    and c.created_at > now() - interval '60 days'
    and (c.status = 'Em análise' or (c.os_id is not null and coalesce(o.status, '') not in ('Concluída', 'Cancelada')))
  order by c.created_at desc limit 1;

  return jsonb_build_object('id', a.id, 'nome', a.nome, 'codigo', a.codigo_identificacao, 'categoria', a.categoria,
    'tipo', a.tipo, 'marca', a.marca, 'modelo', a.modelo,
    'bloco_id', a.bloco_id, 'bloco_nome', (select b.nome from blocos b where b.id = a.bloco_id),
    'andar', a.andar, 'sala', coalesce(nullif(a.sala, ''), a.identificacao_ambiente),
    'chamado_aberto', v_aberto);
end; $$;
revoke execute on function public.portal_buscar_equipamento(text) from public, anon;
grant execute on function public.portal_buscar_equipamento(text) to authenticated;

-- ── abrir chamado ───────────────────────────────────────────────────────────
create or replace function public.portal_abrir_chamado(
  p_ativo_id uuid, p_descricao text, p_foto_path text, p_bloco_id uuid,
  p_andar text, p_sala text, p_nome text, p_ramal text, p_telefone text
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_company uuid := public.get_my_company_id();
  v_me uuid := public.portal_meu_profile_id();
  a ativos%rowtype;
  v_bloco_id uuid := p_bloco_id;
  v_bloco_nome text;
  v_desc text := btrim(coalesce(p_descricao, ''));
  v_nome text := btrim(coalesce(p_nome, ''));
  v_andar text := btrim(coalesce(p_andar, ''));
  v_sala text := btrim(coalesce(p_sala, ''));
  v_ramal text := nullif(btrim(coalesce(p_ramal, '')), '');
  v_tel text := nullif(btrim(coalesce(p_telefone, '')), '');
  v_id uuid; v_codigo text;
begin
  if auth.uid() is null or v_company is null then raise exception 'Faça login novamente.'; end if;
  if p_ativo_id is not null then
    select * into a from ativos where id = p_ativo_id and company_id = v_company;
    if not found or coalesce(a.status, '') ilike 'exclu%' then raise exception 'Equipamento não encontrado.'; end if;
    v_bloco_id := coalesce(v_bloco_id, a.bloco_id);
  end if;
  if v_bloco_id is not null then
    select nome into v_bloco_nome from blocos where id = v_bloco_id and company_id = v_company;
    if not found then raise exception 'Prédio não encontrado.'; end if;
  end if;
  if length(v_desc) < 5 then raise exception 'Descreva o problema (pelo menos algumas palavras).'; end if;
  if length(v_desc) > 2000 then raise exception 'A descrição está muito longa (máximo de 2.000 caracteres).'; end if;
  if v_bloco_id is null then raise exception 'Informe o prédio.'; end if;
  if length(v_andar) > 60 or length(v_sala) > 120 then raise exception 'Andar ou sala muito longos.'; end if;
  if length(v_sala) < 1 then raise exception 'Informe a sala ou o ambiente.'; end if;
  if length(v_nome) < 2 or length(v_nome) > 120 then raise exception 'Informe o seu nome.'; end if;
  if v_ramal is null and v_tel is null then raise exception 'Informe um ramal ou telefone.'; end if;
  if length(coalesce(v_ramal, '')) > 30 or length(coalesce(v_tel, '')) > 40 then raise exception 'Ramal ou telefone muito longos.'; end if;
  if p_foto_path is null or p_foto_path !~ '^publico/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$' then
    raise exception 'Envie uma foto do problema.';
  end if;
  if (select count(*) from chamados where solicitante_id = v_me and v_me is not null and created_at > now() - interval '1 hour') >= 15 then
    raise exception 'Você abriu muitos chamados na última hora. Aguarde um pouco e tente de novo.';
  end if;

  insert into chamados (ativo_id, ativo_nome, ativo_codigo, bloco_id, bloco_nome, andar, sala, descricao_problema,
    status, solicitante_id, solicitante_nome, ramal, telefone, company_id, canal, foto_path)
  values (a.id, a.nome, a.codigo_identificacao, v_bloco_id, v_bloco_nome, nullif(v_andar, ''), v_sala, v_desc,
    'Em análise', v_me, v_nome, v_ramal, v_tel, v_company, 'portal', p_foto_path)
  returning id, codigo into v_id, v_codigo;
  return jsonb_build_object('id', v_id, 'codigo', v_codigo);
end; $$;
revoke execute on function public.portal_abrir_chamado(uuid, text, text, uuid, text, text, text, text, text) from public, anon;
grant execute on function public.portal_abrir_chamado(uuid, text, text, uuid, text, text, text, text, text) to authenticated;

-- ── meus chamados, com o andamento da O.S. ───────────────────────────────────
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
      order by c.created_at desc limit 200
    ) x), '[]'::jsonb);
end; $$;
revoke execute on function public.portal_meus_chamados() from public, anon;
grant execute on function public.portal_meus_chamados() to authenticated;

-- ── acrescentar informação ou foto ───────────────────────────────────────────
create or replace function public.portal_complementar_chamado(p_chamado_id uuid, p_texto text, p_foto_path text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := public.portal_meu_profile_id();
  c record;
  v_txt text := nullif(btrim(coalesce(p_texto, '')), '');
begin
  select ch.*, o.status as os_status into c from chamados ch left join ordens_servico o on o.id = ch.os_id
  where ch.id = p_chamado_id and ch.solicitante_id = v_me and v_me is not null;
  if not found then raise exception 'Chamado não encontrado.'; end if;
  if c.cancelado_em is not null or (c.status = 'Encerrado' and c.os_id is null) or c.os_status in ('Concluída', 'Cancelada') then
    raise exception 'Este chamado já foi encerrado.';
  end if;
  if v_txt is null and p_foto_path is null then raise exception 'Escreva algo ou envie uma foto.'; end if;
  if length(coalesce(v_txt, '')) > 2000 then raise exception 'Texto muito longo (máximo de 2.000 caracteres).'; end if;
  if p_foto_path is not null and p_foto_path !~ '^publico/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$' then
    raise exception 'Foto inválida.';
  end if;
  if (select count(*) from chamados_complementos where chamado_id = c.id) >= 30 then
    raise exception 'Este chamado já recebeu muitas informações. Fale com a manutenção.';
  end if;
  insert into chamados_complementos (chamado_id, company_id, autor_profile_id, autor_nome, texto, foto_path)
  values (c.id, c.company_id, v_me, (select nome from profiles where id = v_me), v_txt, p_foto_path);
end; $$;
revoke execute on function public.portal_complementar_chamado(uuid, text, text) from public, anon;
grant execute on function public.portal_complementar_chamado(uuid, text, text) to authenticated;

-- ── cancelar (só enquanto ainda está em análise) ─────────────────────────────
create or replace function public.portal_cancelar_chamado(p_chamado_id uuid, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := public.portal_meu_profile_id();
  v_motivo text := nullif(btrim(coalesce(p_motivo, '')), '');
begin
  if length(coalesce(v_motivo, '')) > 500 then raise exception 'Motivo muito longo.'; end if;
  update chamados set status = 'Encerrado', cancelado_em = now(), analisado_em = coalesce(analisado_em, now()),
    analisado_por_nome = coalesce(analisado_por_nome, solicitante_nome),
    justificativa_recusa = 'Cancelado pelo solicitante' || coalesce(': ' || v_motivo, '')
  where id = p_chamado_id and solicitante_id = v_me and v_me is not null and status = 'Em análise' and os_id is null;
  if not found then raise exception 'Este chamado não pode mais ser cancelado (a manutenção já o analisou).'; end if;
end; $$;
revoke execute on function public.portal_cancelar_chamado(uuid, text) from public, anon;
grant execute on function public.portal_cancelar_chamado(uuid, text) to authenticated;

-- ── avaliar o atendimento (depois de concluído) ──────────────────────────────
create or replace function public.portal_avaliar_chamado(p_chamado_id uuid, p_nota int, p_comentario text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_me uuid := public.portal_meu_profile_id();
  v_com text := nullif(btrim(coalesce(p_comentario, '')), '');
begin
  if p_nota is null or p_nota < 1 or p_nota > 5 then raise exception 'Escolha de 1 a 5 estrelas.'; end if;
  if length(coalesce(v_com, '')) > 1000 then raise exception 'Comentário muito longo.'; end if;
  update chamados c set avaliacao = p_nota, avaliacao_comentario = v_com, avaliado_em = now()
  from ordens_servico o
  where c.id = p_chamado_id and c.solicitante_id = v_me and v_me is not null
    and o.id = c.os_id and o.status = 'Concluída';
  if not found then raise exception 'Só é possível avaliar depois que o serviço for concluído.'; end if;
end; $$;
revoke execute on function public.portal_avaliar_chamado(uuid, int, text) from public, anon;
grant execute on function public.portal_avaliar_chamado(uuid, int, text) to authenticated;
