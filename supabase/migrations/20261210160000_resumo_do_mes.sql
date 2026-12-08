-- Resumo do mês: os números de um mês da empresa, numa função só.
-- Usada pela tela "Resumo do mês" (com PDF) e pelo e-mail automático do dia 1,
-- assim a tela e o e-mail mostram sempre os mesmos números.

create or replace function public.resumo_mes_empresa(p_company uuid, p_mes date)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare
  v_ini date := date_trunc('month', p_mes)::date;
  v_fim date := (date_trunc('month', p_mes) + interval '1 month' - interval '1 day')::date;
  tz constant text := 'America/Sao_Paulo';
begin
  return jsonb_build_object(
    'competencia', to_char(v_ini, 'YYYY-MM'),
    -- Ordens de serviço
    'os_abertas', (select count(*) from ordens_servico o where o.company_id = p_company and (o.created_at at time zone tz)::date between v_ini and v_fim),
    'os_concluidas', (select count(*) from ordens_servico o where o.company_id = p_company and o.status = 'Concluída' and (o.finalizado_em at time zone tz)::date between v_ini and v_fim),
    'os_canceladas', (select count(*) from ordens_servico o where o.company_id = p_company and o.status = 'Cancelada' and (coalesce(o.finalizado_em, o.created_at) at time zone tz)::date between v_ini and v_fim),
    'os_com_prazo', (select count(*) from ordens_servico o where o.company_id = p_company and o.status = 'Concluída' and o.prazo is not null and (o.finalizado_em at time zone tz)::date between v_ini and v_fim),
    'os_no_prazo', (select count(*) from ordens_servico o where o.company_id = p_company and o.status = 'Concluída' and o.prazo is not null and (o.finalizado_em at time zone tz)::date between v_ini and v_fim and (o.finalizado_em at time zone tz)::date <= o.prazo),
    'tempo_medio_horas', (select round((avg(extract(epoch from o.finalizado_em - o.created_at)) / 3600)::numeric, 1) from ordens_servico o where o.company_id = p_company and o.status = 'Concluída' and o.finalizado_em > o.created_at and (o.finalizado_em at time zone tz)::date between v_ini and v_fim),
    'os_por_tipo', (select coalesce(jsonb_agg(jsonb_build_object('nome', t.nome, 'qtd', t.qtd) order by t.qtd desc), '[]'::jsonb) from (
        select coalesce(nullif(trim(o.tipo_servico), ''), 'Sem tipo') nome, count(*) qtd from ordens_servico o
        where o.company_id = p_company and (o.created_at at time zone tz)::date between v_ini and v_fim
        group by 1 order by 2 desc limit 6) t),
    'ativos_mais_os', (select coalesce(jsonb_agg(jsonb_build_object('nome', t.nome, 'codigo', t.codigo, 'qtd', t.qtd) order by t.qtd desc), '[]'::jsonb) from (
        select a.nome, a.codigo_identificacao codigo, count(*) qtd from ordens_servico o join ativos a on a.id = o.ativo_id
        where o.company_id = p_company and (o.created_at at time zone tz)::date between v_ini and v_fim
        group by a.id, a.nome, a.codigo_identificacao order by 3 desc limit 5) t),
    -- Custos
    'custo_materiais', (select coalesce(sum(m.custo_total_item), 0) from materiais_os m join ordens_servico o on o.id = m.os_id where o.company_id = p_company and o.status = 'Concluída' and (o.finalizado_em at time zone tz)::date between v_ini and v_fim),
    'gastos_total', (select coalesce(sum(g.valor), 0) from gastos g where g.company_id = p_company and g.data_gasto between v_ini and v_fim),
    'gastos_por_tipo', (select coalesce(jsonb_agg(jsonb_build_object('nome', t.nome, 'valor', t.valor) order by t.valor desc), '[]'::jsonb) from (
        select coalesce(tg.nome, nullif(trim(g.tipo_gasto), ''), 'Outros') nome, sum(g.valor) valor from gastos g left join tipos_gasto tg on tg.id = g.tipo_gasto_id
        where g.company_id = p_company and g.data_gasto between v_ini and v_fim group by 1 order by 2 desc limit 6) t),
    -- Chamados
    'chamados', (select count(*) from chamados h where h.company_id = p_company and (h.created_at at time zone tz)::date between v_ini and v_fim),
    'chamados_qr', (select count(*) from chamados h where h.company_id = p_company and h.canal = 'qr' and (h.created_at at time zone tz)::date between v_ini and v_fim),
    'chamados_viraram_os', (select count(*) from chamados h where h.company_id = p_company and h.os_id is not null and (h.created_at at time zone tz)::date between v_ini and v_fim),
    'chamados_respondidos_com_prazo', (select count(*) from chamados h where h.company_id = p_company and h.sla_resposta_limite is not null and h.analisado_em is not null and (h.created_at at time zone tz)::date between v_ini and v_fim),
    'chamados_respondidos_no_prazo', (select count(*) from chamados h where h.company_id = p_company and h.sla_resposta_limite is not null and h.analisado_em <= h.sla_resposta_limite and (h.created_at at time zone tz)::date between v_ini and v_fim),
    -- Preventivas
    'preventivas_previstas', (select count(*) from ordens_preventivas p where p.company_id = p_company and p.data_inicio between v_ini and v_fim),
    'preventivas_executadas', (select count(*) from ordens_preventivas p where p.company_id = p_company and p.status = 'Concluída' and (p.finalizado_em at time zone tz)::date between v_ini and v_fim),
    -- Avaliações
    'avaliacao_media', (select round(avg(a.nota_geral)::numeric, 2) from avaliacoes_os a join ordens_servico o on o.id = a.os_id where o.company_id = p_company and a.rascunho = false and (o.finalizado_em at time zone tz)::date between v_ini and v_fim),
    'avaliacoes', (select count(*) from avaliacoes_os a join ordens_servico o on o.id = a.os_id where o.company_id = p_company and a.rascunho = false and (o.finalizado_em at time zone tz)::date between v_ini and v_fim),
    -- Comercial (orçamentos por link)
    'orcamentos_enviados', (select count(*) from orcamento_links l where l.company_id = p_company and not l.revogado and (l.created_at at time zone tz)::date between v_ini and v_fim),
    'orcamentos_aprovados', (select count(*) from orcamento_links l where l.company_id = p_company and not l.revogado and l.decisao = 'aprovado' and (l.respondido_em at time zone tz)::date between v_ini and v_fim),
    'orcamentos_valor_aprovado', (select coalesce(sum(l.total_enviado), 0) from orcamento_links l where l.company_id = p_company and not l.revogado and l.decisao = 'aprovado' and (l.respondido_em at time zone tz)::date between v_ini and v_fim),
    'pedidos_orcamento', (select count(*) from pedidos_orcamento p where p.company_id = p_company and (p.created_at at time zone tz)::date between v_ini and v_fim)
  );
end; $$;
revoke all on function public.resumo_mes_empresa(uuid, date) from public, anon, authenticated;

-- Para a tela: só a empresa de quem está logado e só quem pode ver relatórios
create or replace function public.resumo_do_mes(p_mes date)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v_empresa uuid := public.get_my_company_id();
begin
  if v_empresa is null then raise exception 'Empresa não encontrada.'; end if;
  if not public.has_permission('relatorios.visualizar') then raise exception 'Você não tem permissão para ver relatórios.'; end if;
  return public.resumo_mes_empresa(v_empresa, p_mes);
end; $$;
revoke all on function public.resumo_do_mes(date) from public, anon;
grant execute on function public.resumo_do_mes(date) to authenticated;

-- E-mail do dia 1: passa a usar a mesma conta da tela (mais os avisos "para hoje")
create or replace function public.enfileirar_relatorio_mensal()
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_ini date := (date_trunc('month', v_hoje) - interval '1 month')::date;
  v_n integer;
begin
  insert into email_fila (company_id, tipo, referencia, dados)
  select c.id, 'relatorio_mensal', 'mes:' || to_char(v_ini, 'YYYY-MM'),
    public.resumo_mes_empresa(c.id, v_ini) || jsonb_build_object(
      'os_em_aberto_hoje', (select count(*) from ordens_servico o where o.company_id = c.id and coalesce(o.arquivada, false) = false and lower(coalesce(o.status, '')) not in ('concluída', 'concluida', 'cancelada')),
      'os_atrasadas_hoje', (select count(*) from ordens_servico o where o.company_id = c.id and coalesce(o.arquivada, false) = false and o.prazo < v_hoje and lower(coalesce(o.status, '')) not in ('concluída', 'concluida', 'cancelada')),
      'documentos_30_dias', (select count(*) from documentos_prediais d where d.company_id = c.id and d.data_validade between v_hoje and v_hoje + 30),
      'documentos_vencidos', (select count(*) from documentos_prediais d where d.company_id = c.id and d.data_validade < v_hoje)
    )
  from companies c
  where coalesce(c.is_active, true)
  on conflict do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end; $$;
revoke execute on function public.enfileirar_relatorio_mensal() from public, anon, authenticated;
