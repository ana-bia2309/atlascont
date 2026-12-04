-- Exportação completa dos dados de uma empresa (para cumprir os Termos de Uso:
-- o cliente pode pedir a exportação dos dados ao encerrar o contrato).
-- Só o super admin pode chamar.
create or replace function public.exportar_dados_empresa(p_company_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
set statement_timeout = '120s'
as $$
declare
  v_result jsonb;
  v_rows jsonb;
  t record;
begin
  if coalesce(auth.email(), '') <> 'anafranca00@icloud.com' then
    raise exception 'Apenas o super admin pode exportar os dados de uma empresa.' using errcode = '42501';
  end if;
  if not exists (select 1 from companies where id = p_company_id) then
    raise exception 'Empresa não encontrada.';
  end if;

  select jsonb_build_object(
    'gerado_em', now(),
    'empresa', to_jsonb(c),
    'tabelas', '{}'::jsonb
  ) into v_result
  from companies c where c.id = p_company_id;

  -- Tabelas que têm company_id
  for t in
    select c.table_name
    from information_schema.columns c
    join information_schema.tables tb on tb.table_schema = c.table_schema and tb.table_name = c.table_name and tb.table_type = 'BASE TABLE'
    where c.table_schema = 'public' and c.column_name = 'company_id'
      and c.table_name not in ('user_profiles', 'materiais_seq', 'pedidos_compra_seq')
    order by c.table_name
  loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x where x.company_id = $1', t.table_name)
      into v_rows using p_company_id;
    v_result := jsonb_set(v_result, array['tabelas', t.table_name], v_rows, true);
  end loop;

  -- Tabelas "filhas" sem company_id: ligadas a um registro da empresa
  for t in select * from (values
      ('os_fiscais', 'os_id', 'ordens_servico'),
      ('os_notifications', 'os_id', 'ordens_servico'),
      ('pedidos_compra_itens', 'pedido_id', 'pedidos_compra'),
      ('permissoes_perfil', 'perfil_acesso_id', 'perfis_acesso'),
      ('permissoes_menu_perfil', 'perfil_acesso_id', 'perfis_acesso'),
      ('comentarios_op', 'op_id', 'ordens_preventivas'),
      ('emprestimo_historico', 'emprestimo_id', 'emprestimos'),
      ('emprestimo_itens', 'emprestimo_id', 'emprestimos'),
      ('estoque_anexos', 'movimentacao_id', 'estoque_movimentacoes'),
      ('kanban_colunas', 'projeto_id', 'kanban_projetos'),
      ('canvas_elementos', 'board_id', 'canvas_boards'),
      ('memorial_materiais_quantidades', 'memorial_id', 'memorial_materiais'),
      ('reajustes_materiais_itens', 'reajuste_id', 'reajustes_materiais')
    ) as v(tabela, coluna, pai)
  loop
    begin
      execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x where x.%I in (select p.id from public.%I p where p.company_id = $1)',
        t.tabela, t.coluna, t.pai)
        into v_rows using p_company_id;
      v_result := jsonb_set(v_result, array['tabelas', t.tabela], v_rows, true);
    exception when others then
      null; -- tabela/coluna inexistente: ignora
    end;
  end loop;

  begin
    select coalesce(jsonb_agg(to_jsonb(k)), '[]'::jsonb) into v_rows
    from public.kanban_cards k
    where k.coluna_id in (select kc.id from public.kanban_colunas kc where kc.projeto_id in (select kp.id from public.kanban_projetos kp where kp.company_id = p_company_id));
    v_result := jsonb_set(v_result, array['tabelas', 'kanban_cards'], v_rows, true);
  exception when others then null;
  end;

  return v_result;
end;
$$;

revoke execute on function public.exportar_dados_empresa(uuid) from public, anon;
grant execute on function public.exportar_dados_empresa(uuid) to authenticated;
