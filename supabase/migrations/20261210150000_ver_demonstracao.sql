-- "Ver demonstração": qualquer pessoa entra na empresa de demonstração como
-- visitante, vê tudo e não consegue alterar nada.
--
-- Como fica só leitura: cada tabela ganha regras "restritivas" que barram
-- inserir/alterar/apagar quando quem está logado é o visitante. Para o resto
-- das pessoas nada muda. Tabela nova criada depois? Rode de novo:
--   select public.aplicar_demo_somente_leitura();

create table if not exists public.demo_config (
  id boolean primary key default true check (id),
  company_id uuid not null references public.companies(id) on delete cascade,
  perfil_acesso_id uuid references public.perfis_acesso(id) on delete set null,
  visitante_user_id uuid,
  updated_at timestamptz not null default now()
);
alter table public.demo_config enable row level security;
-- sem políticas: só o servidor (função entrar-demo) lê e escreve

create or replace function public.eh_visitante_demo()
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from demo_config where visitante_user_id = auth.uid());
$$;
grant execute on function public.eh_visitante_demo() to authenticated, anon;

create or replace function public.aplicar_demo_somente_leitura()
returns integer language plpgsql set search_path to 'public' as $$
declare t record; n integer := 0;
begin
  for t in
    select c.relname from pg_class c join pg_namespace s on s.oid = c.relnamespace
    where s.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity
      and c.relname not in ('erros_sistema', 'activity_logs', 'demo_config')
  loop
    execute format('drop policy if exists demo_somente_leitura_ins on public.%I', t.relname);
    execute format('drop policy if exists demo_somente_leitura_upd on public.%I', t.relname);
    execute format('drop policy if exists demo_somente_leitura_del on public.%I', t.relname);
    execute format('create policy demo_somente_leitura_ins on public.%I as restrictive for insert to authenticated with check (not (select public.eh_visitante_demo()))', t.relname);
    execute format('create policy demo_somente_leitura_upd on public.%I as restrictive for update to authenticated using (not (select public.eh_visitante_demo())) with check (not (select public.eh_visitante_demo()))', t.relname);
    execute format('create policy demo_somente_leitura_del on public.%I as restrictive for delete to authenticated using (not (select public.eh_visitante_demo()))', t.relname);
    n := n + 1;
  end loop;
  return n;
end; $$;
revoke all on function public.aplicar_demo_somente_leitura() from public, anon, authenticated;

select public.aplicar_demo_somente_leitura();

-- Fotos e arquivos: o visitante também não envia nem apaga
do $$ begin
  drop policy if exists demo_somente_leitura_ins on storage.objects;
  drop policy if exists demo_somente_leitura_upd on storage.objects;
  drop policy if exists demo_somente_leitura_del on storage.objects;
  create policy demo_somente_leitura_ins on storage.objects as restrictive for insert to authenticated with check (not (select public.eh_visitante_demo()));
  create policy demo_somente_leitura_upd on storage.objects as restrictive for update to authenticated using (not (select public.eh_visitante_demo()));
  create policy demo_somente_leitura_del on storage.objects as restrictive for delete to authenticated using (not (select public.eh_visitante_demo()));
exception when insufficient_privilege then
  raise notice 'Sem permissão para storage.objects: arquivos do visitante não foram bloqueados';
end $$;

-- Perfil "Demonstração (só leitura)": pode ver e exportar tudo, nada além disso
do $$
declare v_empresa uuid; v_perfil uuid;
begin
  select id into v_empresa from public.companies where name = 'Demonstração Atlas' limit 1;
  if v_empresa is null then return; end if;

  select id into v_perfil from public.perfis_acesso where company_id = v_empresa and nome = 'Demonstração (só leitura)';
  if v_perfil is null then
    insert into public.perfis_acesso (nome, descricao, company_id, nivel_rls)
    values ('Demonstração (só leitura)', 'Usado pelo botão Ver demonstração do site. Pode ver tudo, não altera nada.', v_empresa, 'gestor')
    returning id into v_perfil;
  end if;

  insert into public.permissoes_perfil (perfil_acesso_id, permissao)
  select v_perfil, p from unnest(array['ativos.exportar', 'ativos.visualizar', 'avaliacoes.exportar', 'avaliacoes.visualizar', 'blocos.visualizar', 'chamados_externos.visualizar', 'chamados_os.visualizar', 'checklist_templates.visualizar', 'clientes.exportar', 'clientes.visualizar', 'controle_acesso.visualizar', 'cronogramas.exportar', 'cronogramas.visualizar', 'dashboard.visualizar', 'documentos.visualizar', 'emails_automaticos.visualizar', 'estoque.exportar', 'estoque.visualizar', 'gastos.exportar', 'gastos.visualizar', 'materiais.exportar', 'materiais.visualizar', 'medicao.exportar', 'medicao.visualizar', 'minhas_os.baixar', 'minhas_os.visualizar', 'minhas_os.visualizar_atividades', 'minhas_os.visualizar_historico', 'orcamentos_enviados.visualizar', 'ordens_preventivas.visualizar', 'painel_os.baixar', 'painel_os.exportar', 'painel_os.visualizar', 'painel_os.visualizar_atividades', 'painel_os.visualizar_historico', 'pedidos_compra.visualizar', 'pedidos_orcamento.visualizar', 'perfis_acesso.visualizar', 'pmoc.exportar', 'pmoc.visualizar', 'preventivas.visualizar', 'relatorio_hh.baixar', 'relatorio_hh.exportar', 'relatorio_hh.visualizar', 'relatorio_mensal.baixar', 'relatorio_mensal.exportar', 'relatorio_mensal.visualizar', 'relatorios.baixar', 'relatorios.exportar', 'relatorios.visualizar', 'sla.visualizar', 'tipos_gasto.visualizar']) as p
  where not exists (select 1 from public.permissoes_perfil x where x.perfil_acesso_id = v_perfil and x.permissao = p);

  insert into public.demo_config (company_id, perfil_acesso_id) values (v_empresa, v_perfil)
  on conflict (id) do update set company_id = excluded.company_id, perfil_acesso_id = excluded.perfil_acesso_id, updated_at = now();
end $$;
