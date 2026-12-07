-- Fase 6 (dez/2026) — pequenos ajustes de segurança apontados pelo verificador do Supabase.
do $$
declare f record;
begin
  -- funções sem search_path fixo
  for f in
    select p.oid::regprocedure as assinatura from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f'
      and p.proname in ('next_os_numero','gerar_preventivas_automaticas','set_avaliacoes_os_updated_at','set_company_id','auto_set_company_id',
                        'marcar_analise_chamado_interno','next_material_codigo','next_pedido_numero','set_company_id_gastos','create_company_for_current_user')
      and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')
  loop
    execute format('alter function %s set search_path = public', f.assinatura);
  end loop;
  -- funções de gatilho (trigger) não precisam ser chamadas pela API
  for f in
    select p.oid::regprocedure as assinatura from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prorettype = 'trigger'::regtype
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.assinatura);
  end loop;
end $$;
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
