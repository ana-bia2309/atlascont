-- Fase 7 (dez/2026) — o que entra na fila de e-mails todo dia / todo mês, e o agendamento.

-- Empresa de demonstração: não envia e-mails (o endereço demo@ não é uma caixa real)
insert into public.email_config (company_id, ativo)
select id, false from public.companies where slug = 'demonstracao-atlas'
on conflict (company_id) do update set ativo = false;

-- Diário: documentos que entraram em "vencendo" ou "vencido" e O.S. que ficaram atrasadas.
-- Cada item entra uma única vez na fila (a referência inclui a data/etapa), então ninguém recebe repetido.
create or replace function public.enfileirar_avisos_diarios()
returns integer language plpgsql security definer set search_path = public as $$
declare v_hoje date := (now() at time zone 'America/Sao_Paulo')::date; v_n integer := 0; v_x integer;
begin
  insert into email_fila (company_id, tipo, referencia, dados)
  select d.company_id, 'documento',
         'doc:' || d.id || ':' || d.data_validade || ':' || case when d.data_validade < v_hoje then 'vencido' else 'vencendo' end,
         jsonb_build_object('id', d.id, 'tipo_doc', d.tipo, 'titulo', d.titulo, 'numero', d.numero,
           'unidade', (select nome from blocos b where b.id = d.bloco_id), 'data_validade', d.data_validade,
           'dias', d.data_validade - v_hoje)
  from documentos_prediais d
  where d.data_validade is not null and d.data_validade - v_hoje <= coalesce(d.alertar_dias, 30)
  on conflict do nothing;
  get diagnostics v_x = row_count; v_n := v_n + v_x;

  insert into email_fila (company_id, tipo, referencia, dados)
  select o.company_id, 'os_atrasada', 'os:' || o.id || ':' || o.prazo,
         jsonb_build_object('id', o.id, 'codigo_os', o.codigo_os, 'titulo', o.titulo, 'prazo', o.prazo, 'status', o.status,
           'unidade', (select nome from blocos b where b.id = o.bloco_id), 'dias_atraso', v_hoje - o.prazo)
  from ordens_servico o
  where o.company_id is not null and coalesce(o.arquivada, false) = false and o.prazo < v_hoje
    and lower(coalesce(o.status, '')) not in ('concluída', 'concluida', 'cancelada')
  on conflict do nothing;
  get diagnostics v_x = row_count; v_n := v_n + v_x;
  return v_n;
end; $$;
revoke execute on function public.enfileirar_avisos_diarios() from public, anon, authenticated;

-- Mensal (dia 1): números do mês anterior de cada empresa
create or replace function public.enfileirar_relatorio_mensal()
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_ini date := (date_trunc('month', v_hoje) - interval '1 month')::date;
  v_fim date := (date_trunc('month', v_hoje) - interval '1 day')::date;
  v_n integer;
begin
  insert into email_fila (company_id, tipo, referencia, dados)
  select c.id, 'relatorio_mensal', 'mes:' || to_char(v_ini, 'YYYY-MM'),
    jsonb_build_object(
      'competencia', to_char(v_ini, 'YYYY-MM'),
      'os_abertas', (select count(*) from ordens_servico o where o.company_id = c.id and (o.created_at at time zone 'America/Sao_Paulo')::date between v_ini and v_fim),
      'os_concluidas', (select count(*) from ordens_servico o where o.company_id = c.id and o.status = 'Concluída' and (o.finalizado_em at time zone 'America/Sao_Paulo')::date between v_ini and v_fim),
      'os_com_prazo', (select count(*) from ordens_servico o where o.company_id = c.id and o.status = 'Concluída' and o.prazo is not null and (o.finalizado_em at time zone 'America/Sao_Paulo')::date between v_ini and v_fim),
      'os_no_prazo', (select count(*) from ordens_servico o where o.company_id = c.id and o.status = 'Concluída' and o.prazo is not null and (o.finalizado_em at time zone 'America/Sao_Paulo')::date between v_ini and v_fim and (o.finalizado_em at time zone 'America/Sao_Paulo')::date <= o.prazo),
      'custo_materiais', (select coalesce(sum(m.custo_total_item), 0) from materiais_os m join ordens_servico o on o.id = m.os_id where o.company_id = c.id and o.status = 'Concluída' and (o.finalizado_em at time zone 'America/Sao_Paulo')::date between v_ini and v_fim),
      'chamados', (select count(*) from chamados h where h.company_id = c.id and (h.created_at at time zone 'America/Sao_Paulo')::date between v_ini and v_fim),
      'chamados_qr', (select count(*) from chamados h where h.company_id = c.id and h.canal = 'qr' and (h.created_at at time zone 'America/Sao_Paulo')::date between v_ini and v_fim),
      'preventivas_previstas', (select count(*) from ordens_preventivas p where p.company_id = c.id and p.data_inicio between v_ini and v_fim),
      'preventivas_executadas', (select count(*) from ordens_preventivas p where p.company_id = c.id and p.status = 'Concluída' and (p.finalizado_em at time zone 'America/Sao_Paulo')::date between v_ini and v_fim),
      'avaliacao_media', (select round(avg(a.nota_geral)::numeric, 2) from avaliacoes_os a join ordens_servico o on o.id = a.os_id where o.company_id = c.id and a.rascunho = false and (o.finalizado_em at time zone 'America/Sao_Paulo')::date between v_ini and v_fim),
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

-- Senha interna para o agendador chamar a função de envio (guardada no cofre do Supabase)
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'emails_cron_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'emails_cron_secret', 'Chave do agendador de e-mails automáticos');
  end if;
end $$;

create or replace function public.conferir_segredo_cron_emails(p_segredo text)
returns boolean language sql security definer set search_path = public as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'emails_cron_secret' and decrypted_secret = p_segredo);
$$;
revoke execute on function public.conferir_segredo_cron_emails(text) from public, anon, authenticated;
grant execute on function public.conferir_segredo_cron_emails(text) to service_role;

-- Agendamentos (horário de Brasília = UTC-3)
select cron.unschedule(jobid) from cron.job where jobname in ('emails-avisos-diarios', 'emails-relatorio-mensal', 'emails-enviar');
select cron.schedule('emails-avisos-diarios', '5 11 * * *', $$select public.enfileirar_avisos_diarios()$$);      -- todo dia 08:05
select cron.schedule('emails-relatorio-mensal', '15 11 1 * *', $$select public.enfileirar_relatorio_mensal()$$); -- dia 1, 08:15
select cron.schedule('emails-enviar', '*/10 * * * *', $$
  select net.http_post(
    url := 'https://tayxbbpyxbomiatbiirx.supabase.co/functions/v1/emails-automaticos',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'emails_cron_secret')),
    body := '{"acao":"processar"}'::jsonb,
    timeout_milliseconds := 30000)
$$);
