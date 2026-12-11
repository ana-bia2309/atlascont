-- Relatório do mês enviado sozinho por e-mail para o cliente de cada contrato.

alter table public.contratos
  add column if not exists relatorio_mensal_ativo boolean not null default false,
  add column if not exists relatorio_mensal_emails text[] not null default '{}';

-- Monta o e-mail de um contrato para um mês (números do mês e do anterior, serviços e link do portal)
create or replace function public.montar_relatorio_contrato(p_contrato uuid, p_mes date)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare
  c record;
  v_blocos uuid[];
  v_ini date := date_trunc('month', p_mes)::date;
  v_token text;
begin
  select * into c from contratos where id = p_contrato;
  if c.id is null then return null; end if;
  v_blocos := coalesce(nullif(c.bloco_ids, '{}'), (select array_agg(b.id) from blocos b where b.company_id = c.company_id), '{}');
  select l.token into v_token from portal_links l where l.contrato_id = c.id and not l.revogado order by l.created_at desc limit 1;
  return jsonb_build_object(
    'contrato_id', c.id,
    'numero', c.numero,
    'cliente', c.cliente_nome,
    'para', to_jsonb(c.relatorio_mensal_emails),
    'atual', public.resumo_mes_contrato(c.company_id, v_blocos, v_ini),
    'anterior', public.resumo_mes_contrato(c.company_id, v_blocos, (v_ini - interval '1 month')::date),
    'link', case when v_token is not null then '/cliente/' || v_token || '?aba=relatorio&mes=' || to_char(v_ini, 'YYYY-MM') end
  );
end; $$;
revoke all on function public.montar_relatorio_contrato(uuid, date) from public, anon, authenticated;

-- Dia 1º: um e-mail por contrato vigente com o envio ligado
create or replace function public.enfileirar_relatorio_contratos()
returns integer language plpgsql security definer set search_path to 'public' as $$
declare
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_ini date := (date_trunc('month', v_hoje) - interval '1 month')::date;
  v_n integer;
begin
  insert into email_fila (company_id, tipo, referencia, dados)
  select c.company_id, 'relatorio_contrato', 'contrato:' || c.id || ':' || to_char(v_ini, 'YYYY-MM'),
         public.montar_relatorio_contrato(c.id, v_ini)
    from contratos c join companies e on e.id = c.company_id
   where c.ativo and c.relatorio_mensal_ativo and cardinality(c.relatorio_mensal_emails) > 0
     and coalesce(e.is_active, true)
     and (c.data_fim is null or c.data_fim >= v_ini)
  on conflict do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end; $$;
revoke all on function public.enfileirar_relatorio_contratos() from public, anon, authenticated;

-- "Enviar agora": relatório do mês anterior para os e-mails do contrato, na hora
create or replace function public.enviar_relatorio_contrato_agora(p_contrato uuid)
returns integer language plpgsql security definer set search_path to 'public' as $$
declare
  c record;
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_ini date := (date_trunc('month', v_hoje) - interval '1 month')::date;
begin
  if not public.has_permission('medicao.editar') then
    raise exception 'Sem permissão para enviar o relatório.';
  end if;
  select * into c from contratos where id = p_contrato and company_id = public.get_my_company_id();
  if c.id is null then raise exception 'Contrato não encontrado.'; end if;
  if cardinality(c.relatorio_mensal_emails) = 0 then raise exception 'Cadastre pelo menos um e-mail e salve o contrato.'; end if;

  insert into email_fila (company_id, tipo, referencia, dados)
  values (c.company_id, 'relatorio_contrato', 'manual:' || c.id || ':' || to_char(now(), 'YYYYMMDDHH24MISS'),
          public.montar_relatorio_contrato(c.id, v_ini));

  begin
    perform net.http_post(
      url := 'https://tayxbbpyxbomiatbiirx.supabase.co/functions/v1/emails-automaticos',
      headers := jsonb_build_object('Content-Type', 'application/json',
        'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'emails_cron_secret')),
      body := jsonb_build_object('acao', 'processar'),
      timeout_milliseconds := 30000
    );
  exception when others then
    null; -- o agendador envia em até 10 minutos
  end;
  return cardinality(c.relatorio_mensal_emails);
end; $$;
revoke all on function public.enviar_relatorio_contrato_agora(uuid) from public, anon;
grant execute on function public.enviar_relatorio_contrato_agora(uuid) to authenticated;

-- Agendamento: dia 1º às 8h20 (horário de Brasília)
select cron.unschedule('emails-relatorio-contratos') where exists (select 1 from cron.job where jobname = 'emails-relatorio-contratos');
select cron.schedule('emails-relatorio-contratos', '20 11 1 * *', 'select public.enfileirar_relatorio_contratos()');
