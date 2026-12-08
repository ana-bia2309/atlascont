-- Portal do cliente: relatório do mês do contrato e planta baixa (só para ver).
-- As duas funções abaixo são usadas só pela função portal-cliente (chave de serviço),
-- que já confere o link ou o gestor e passa as unidades do contrato.

create or replace function public.resumo_mes_contrato(p_company uuid, p_blocos uuid[], p_mes date)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare
  v_ini date := date_trunc('month', p_mes)::date;
  v_fim date := (date_trunc('month', p_mes) + interval '1 month' - interval '1 day')::date;
  tz constant text := 'America/Sao_Paulo';
begin
  return jsonb_build_object(
    'competencia', to_char(v_ini, 'YYYY-MM'),
    'os_abertas', (select count(*) from ordens_servico o where o.company_id = p_company and o.bloco_id = any(p_blocos) and coalesce(o.arquivada, false) = false and (o.created_at at time zone tz)::date between v_ini and v_fim),
    'os_concluidas', (select count(*) from ordens_servico o where o.company_id = p_company and o.bloco_id = any(p_blocos) and o.status = 'Concluída' and (o.finalizado_em at time zone tz)::date between v_ini and v_fim),
    'os_com_prazo', (select count(*) from ordens_servico o where o.company_id = p_company and o.bloco_id = any(p_blocos) and o.status = 'Concluída' and o.prazo is not null and (o.finalizado_em at time zone tz)::date between v_ini and v_fim),
    'os_no_prazo', (select count(*) from ordens_servico o where o.company_id = p_company and o.bloco_id = any(p_blocos) and o.status = 'Concluída' and o.prazo is not null and (o.finalizado_em at time zone tz)::date between v_ini and v_fim and (o.finalizado_em at time zone tz)::date <= o.prazo),
    'tempo_medio_horas', (select round((avg(extract(epoch from o.finalizado_em - o.created_at)) / 3600)::numeric, 1) from ordens_servico o where o.company_id = p_company and o.bloco_id = any(p_blocos) and o.status = 'Concluída' and o.finalizado_em > o.created_at and (o.finalizado_em at time zone tz)::date between v_ini and v_fim),
    'os_por_tipo', (select coalesce(jsonb_agg(jsonb_build_object('nome', t.nome, 'qtd', t.qtd) order by t.qtd desc), '[]'::jsonb) from (
        select coalesce(nullif(trim(o.tipo_servico), ''), 'Sem tipo') nome, count(*) qtd from ordens_servico o
        where o.company_id = p_company and o.bloco_id = any(p_blocos) and (o.created_at at time zone tz)::date between v_ini and v_fim
        group by 1 order by 2 desc limit 6) t),
    'ativos_mais_os', (select coalesce(jsonb_agg(jsonb_build_object('nome', t.nome, 'codigo', t.codigo, 'qtd', t.qtd) order by t.qtd desc), '[]'::jsonb) from (
        select a.nome, a.codigo_identificacao codigo, count(*) qtd from ordens_servico o join ativos a on a.id = o.ativo_id
        where o.company_id = p_company and o.bloco_id = any(p_blocos) and (o.created_at at time zone tz)::date between v_ini and v_fim
        group by a.id, a.nome, a.codigo_identificacao order by 3 desc limit 5) t),
    'chamados', (select count(*) from chamados h where h.company_id = p_company and h.bloco_id = any(p_blocos) and (h.created_at at time zone tz)::date between v_ini and v_fim),
    'chamados_viraram_os', (select count(*) from chamados h where h.company_id = p_company and h.bloco_id = any(p_blocos) and h.os_id is not null and (h.created_at at time zone tz)::date between v_ini and v_fim),
    'chamados_respondidos_com_prazo', (select count(*) from chamados h where h.company_id = p_company and h.bloco_id = any(p_blocos) and h.sla_resposta_limite is not null and h.analisado_em is not null and (h.created_at at time zone tz)::date between v_ini and v_fim),
    'chamados_respondidos_no_prazo', (select count(*) from chamados h where h.company_id = p_company and h.bloco_id = any(p_blocos) and h.sla_resposta_limite is not null and h.analisado_em <= h.sla_resposta_limite and (h.created_at at time zone tz)::date between v_ini and v_fim),
    'preventivas_previstas', (select count(*) from ordens_preventivas p where p.company_id = p_company and p.bloco_id = any(p_blocos) and p.data_inicio between v_ini and v_fim),
    'preventivas_executadas', (select count(*) from ordens_preventivas p where p.company_id = p_company and p.bloco_id = any(p_blocos) and p.status = 'Concluída' and (p.finalizado_em at time zone tz)::date between v_ini and v_fim),
    'avaliacao_media', (select round(avg(a.nota_geral)::numeric, 2) from avaliacoes_os a join ordens_servico o on o.id = a.os_id where o.company_id = p_company and o.bloco_id = any(p_blocos) and a.rascunho = false and (o.finalizado_em at time zone tz)::date between v_ini and v_fim),
    'avaliacoes', (select count(*) from avaliacoes_os a join ordens_servico o on o.id = a.os_id where o.company_id = p_company and o.bloco_id = any(p_blocos) and a.rascunho = false and (o.finalizado_em at time zone tz)::date between v_ini and v_fim),
    'servicos', (select coalesce(jsonb_agg(jsonb_build_object('codigo', t.codigo, 'titulo', t.titulo, 'unidade', t.unidade, 'tipo', t.tipo, 'concluida_em', t.concluida_em, 'no_prazo', t.no_prazo) order by t.concluida_em), '[]'::jsonb) from (
        select o.codigo_os codigo, o.titulo, b.nome unidade, 'O.S.' tipo, (o.finalizado_em at time zone tz)::date concluida_em,
          case when o.prazo is null then null else (o.finalizado_em at time zone tz)::date <= o.prazo end no_prazo
        from ordens_servico o left join blocos b on b.id = o.bloco_id
        where o.company_id = p_company and o.bloco_id = any(p_blocos) and o.status = 'Concluída' and (o.finalizado_em at time zone tz)::date between v_ini and v_fim
        union all
        select p.codigo_op, p.titulo, b.nome, 'Preventiva', (p.finalizado_em at time zone tz)::date, null
        from ordens_preventivas p left join blocos b on b.id = p.bloco_id
        where p.company_id = p_company and p.bloco_id = any(p_blocos) and p.status = 'Concluída' and (p.finalizado_em at time zone tz)::date between v_ini and v_fim
        order by 5 limit 150) t)
  );
end; $$;
revoke all on function public.resumo_mes_contrato(uuid, uuid[], date) from public, anon, authenticated;

-- Situação dos pontos da planta, por empresa (a versão da tela usa a empresa de quem está logado)
create or replace function public.planta_situacao_empresa(p_company uuid, p_planta uuid)
returns table (
  ponto_id uuid, ativo_id uuid, x numeric, y numeric, nome text, codigo text, sala text,
  situacao text, os_abertas integer, os_atrasadas integer, parado boolean, ordens jsonb
) language plpgsql stable security definer set search_path to 'public' as $$
declare v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if not exists (select 1 from plantas p where p.id = p_planta and p.company_id = p_company) then return; end if;
  return query
  with abertas as (
    select pp.id as ponto, o.id, o.codigo_os, o.titulo, o.status, o.prazo,
      (o.prazo < v_hoje or o.sla_prazo_limite < now()) as atrasada
    from planta_pontos pp
    join ordens_servico o on o.company_id = p_company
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
revoke all on function public.planta_situacao_empresa(uuid, uuid) from public, anon, authenticated;

create or replace function public.planta_situacao(p_planta uuid)
returns table (
  ponto_id uuid, ativo_id uuid, x numeric, y numeric, nome text, codigo text, sala text,
  situacao text, os_abertas integer, os_atrasadas integer, parado boolean, ordens jsonb
) language plpgsql stable security definer set search_path to 'public' as $$
declare v_empresa uuid := public.get_my_company_id();
begin
  if v_empresa is null or not (public.has_permission('plantas.visualizar') or public.has_permission('painel_os.visualizar')) then return; end if;
  return query select * from public.planta_situacao_empresa(v_empresa, p_planta);
end; $$;
revoke all on function public.planta_situacao(uuid) from public, anon;
grant execute on function public.planta_situacao(uuid) to authenticated;
