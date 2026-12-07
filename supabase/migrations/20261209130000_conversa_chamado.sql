-- Conversa no chamado: a equipe responde ao solicitante pelo próprio chamado.
-- Reaproveita chamados_complementos (que já guardava as mensagens do solicitante)
-- e marca quem escreveu: 'solicitante' ou 'equipe'.

alter table public.chamados_complementos
  add column if not exists autor_tipo text not null default 'solicitante';
do $$ begin
  alter table public.chamados_complementos add constraint chamados_complementos_autor_tipo_chk check (autor_tipo in ('solicitante', 'equipe'));
exception when duplicate_object then null; end $$;

alter table public.chamados
  add column if not exists solicitante_visto_em timestamptz,
  add column if not exists equipe_visto_em timestamptz;

-- ── E-mail para o solicitante (e quem acompanha) ────────────────────────────
-- Agora aceita dados extras (ex.: o texto da mensagem) e um sufixo na referência,
-- para que cada mensagem gere o seu próprio e-mail.
drop function if exists public.fila_email_solicitante(uuid, text);
-- (também corrige a versão anterior: a variável do laço tinha o mesmo nome de um apelido da consulta)
create or replace function public.fila_email_solicitante(p_chamado_id uuid, p_etapa text, p_extra jsonb default null, p_ref text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  c record;
  pessoa record;
begin
  select ch.*, o.codigo_os, o.prazo as os_prazo,
         (select string_agg(distinct pf.nome, ', ') from os_responsaveis orr join profiles pf on pf.id = orr.profile_id where orr.os_id = ch.os_id) as tecnicos
    into c
  from chamados ch left join ordens_servico o on o.id = ch.os_id where ch.id = p_chamado_id;
  if not found or c.cancelado_em is not null then return; end if;
  for pessoa in
    select p.id, nullif(btrim(p.email), '') as email, p.nome, coalesce(p.id = c.solicitante_id, false) as dono
    from profiles p
    where (p.id = c.solicitante_id or p.id in (select ap.profile_id from chamados_apoios ap where ap.chamado_id = c.id))
      and coalesce(p.status::text, 'ativo') = 'ativo'
  loop
    continue when pessoa.email is null;
    insert into email_fila (company_id, tipo, referencia, dados)
    values (c.company_id, 'solicitante',
      c.id::text || ':' || p_etapa || coalesce(':' || p_ref, '') || case when pessoa.dono then '' else ':' || pessoa.id::text end,
      jsonb_build_object(
        'para', pessoa.email, 'nome', case when pessoa.dono then c.solicitante_nome else pessoa.nome end, 'etapa', p_etapa, 'codigo', c.codigo,
        'descricao', left(c.descricao_problema, 300), 'acompanhando', not pessoa.dono,
        'ativo', c.ativo_nome, 'local', concat_ws(' · ', c.bloco_nome, c.andar, c.sala), 'os', c.codigo_os,
        'tecnicos', c.tecnicos, 'prazo', c.os_prazo, 'motivo', c.justificativa_recusa) || coalesce(p_extra, '{}'::jsonb))
    on conflict do nothing;
  end loop;
end; $$;
revoke execute on function public.fila_email_solicitante(uuid, text, jsonb, text) from public, anon, authenticated;

-- ── Equipe responde ─────────────────────────────────────────────────────────
create or replace function public.equipe_responder_chamado(p_chamado_id uuid, p_texto text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_company uuid := public.get_my_company_id();
  v_txt text := nullif(btrim(coalesce(p_texto, '')), '');
  v_perfil record;
  v_id uuid;
  c record;
begin
  if v_company is null then raise exception 'Faça login novamente.'; end if;
  if not (public.has_permission('chamados_externos.visualizar') or public.has_permission('chamados_os.visualizar')
          or public.has_role(auth.uid(), 'administrador'::app_role)) then
    raise exception 'Sem permissão para responder chamados.';
  end if;
  if v_txt is null then raise exception 'Escreva a mensagem.'; end if;
  if length(v_txt) > 2000 then raise exception 'Mensagem muito longa (máximo de 2.000 caracteres).'; end if;
  select * into c from chamados where id = p_chamado_id and company_id = v_company;
  if not found then raise exception 'Chamado não encontrado.'; end if;
  select id, nome into v_perfil from profiles where user_id = auth.uid() and company_id = v_company order by created_at limit 1;
  insert into chamados_complementos (chamado_id, company_id, autor_profile_id, autor_nome, texto, autor_tipo)
  values (c.id, c.company_id, v_perfil.id, v_perfil.nome, v_txt, 'equipe')
  returning id into v_id;
  update chamados set equipe_visto_em = now() where id = c.id;
  return jsonb_build_object('id', v_id, 'autor_nome', v_perfil.nome, 'created_at', now());
end; $$;
revoke execute on function public.equipe_responder_chamado(uuid, text) from public, anon;
grant execute on function public.equipe_responder_chamado(uuid, text) to authenticated;

create or replace function public.equipe_marcar_chamado_visto(p_chamado_id uuid)
returns void language sql security definer set search_path = public as $$
  update chamados set equipe_visto_em = now()
  where id = p_chamado_id and company_id = public.get_my_company_id()
    and (public.has_permission('chamados_externos.visualizar') or public.has_permission('chamados_os.visualizar')
         or public.has_role(auth.uid(), 'administrador'::app_role));
$$;
revoke execute on function public.equipe_marcar_chamado_visto(uuid) from public, anon;
grant execute on function public.equipe_marcar_chamado_visto(uuid) to authenticated;

create or replace function public.portal_marcar_visto(p_chamado_id uuid)
returns void language sql security definer set search_path = public as $$
  update chamados set solicitante_visto_em = now()
  where id = p_chamado_id and solicitante_id = public.portal_meu_profile_id();
$$;
revoke execute on function public.portal_marcar_visto(uuid) from public, anon;
grant execute on function public.portal_marcar_visto(uuid) to authenticated;

-- Aviso por e-mail quando a equipe escreve
create or replace function public.trg_email_mensagem_equipe()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.autor_tipo = 'equipe' and coalesce(new.texto, '') <> '' then
    perform public.fila_email_solicitante(new.chamado_id, 'mensagem',
      jsonb_build_object('mensagem', left(new.texto, 1000), 'autor', new.autor_nome), new.id::text);
  end if;
  return new;
end; $$;
revoke execute on function public.trg_email_mensagem_equipe() from public, anon, authenticated;
drop trigger if exists trg_email_mensagem_equipe on public.chamados_complementos;
create trigger trg_email_mensagem_equipe after insert on public.chamados_complementos
  for each row execute function public.trg_email_mensagem_equipe();

-- ── Solicitante: limite conta só as mensagens dele ──────────────────────────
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
  if (select count(*) from chamados_complementos where chamado_id = c.id and autor_tipo = 'solicitante') >= 50 then
    raise exception 'Este chamado já recebeu muitas mensagens. Fale com a manutenção.';
  end if;
  insert into chamados_complementos (chamado_id, company_id, autor_profile_id, autor_nome, texto, foto_path, autor_tipo)
  values (c.id, c.company_id, v_me, (select nome from profiles where id = v_me), v_txt, p_foto_path, 'solicitante');
  update chamados set solicitante_visto_em = now() where id = c.id;
end; $$;
revoke execute on function public.portal_complementar_chamado(uuid, text, text) from public, anon;
grant execute on function public.portal_complementar_chamado(uuid, text, text) to authenticated;

-- ── Lista do portal: mensagens com o autor e contagem de não lidas ──────────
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
        'nao_lidas', case when c.solicitante_id = v_me then
            (select count(*) from chamados_complementos k where k.chamado_id = c.id and k.autor_tipo = 'equipe'
               and k.created_at > coalesce(c.solicitante_visto_em, '-infinity'::timestamptz))
          else 0 end,
        'os', case when o.id is null then null else jsonb_build_object(
          'codigo', o.codigo_os, 'status', o.status, 'prazo', o.prazo, 'data_inicio', o.data_inicio,
          'finalizado_em', coalesce(o.finalizado_em, case when o.status = 'Concluída' then o.data_termino::timestamptz end),
          'tecnicos', (select coalesce(jsonb_agg(distinct p.nome), '[]'::jsonb) from os_responsaveis r join profiles p on p.id = r.profile_id where r.os_id = o.id),
          'fotos', (select coalesce(jsonb_agg(f.photo_url order by f.created_at desc), '[]'::jsonb)
                    from (select photo_url, created_at from os_photos where os_id = o.id and o.status = 'Concluída'
                          order by created_at desc limit 4) f)
        ) end,
        'complementos', (select coalesce(jsonb_agg(jsonb_build_object('texto', k.texto, 'foto_path', k.foto_path,
                           'created_at', k.created_at, 'autor_nome', k.autor_nome, 'autor_tipo', k.autor_tipo) order by k.created_at), '[]'::jsonb)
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
