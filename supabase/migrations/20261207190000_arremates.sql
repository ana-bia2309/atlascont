-- Arremates (dez/2026)

-- 1) Permissões extras por usuário (Controle de Acesso) passam a valer também no banco.
--    Antes o menu aparecia, mas o banco ignorava a permissão extra e a tela vinha vazia.
create or replace function public.has_permission(_permission text)
returns boolean language sql stable security definer set search_path = public as $$
  select
    -- administradores sempre passam
    exists (
      select 1 from public.user_roles ur
      join public.profiles p on p.id = ur.user_id
      where p.user_id = auth.uid() and ur.role = 'administrador'
    )
    or
    -- permissão do perfil de acesso
    exists (
      select 1 from public.profiles p
      join public.permissoes_perfil pp on pp.perfil_acesso_id = p.perfil_acesso_id
      where p.user_id = auth.uid() and pp.permissao = _permission
    )
    or
    -- permissão extra dada só para esta pessoa, na empresa dela
    exists (
      select 1 from public.permissoes_usuario_extra pe
      join public.profiles p on p.user_id = pe.user_id and p.company_id = pe.company_id
      where pe.user_id = auth.uid() and pe.permissao = _permission
    )
$$;

-- 2) Permissões de menu: administrador só mexe nas da própria empresa
--    (antes um administrador de uma empresa podia alterar/apagar as de outra).
drop policy if exists "Admins can manage permissoes_menu" on public.permissoes_menu_perfil;
create policy permissoes_menu_perfil_admin on public.permissoes_menu_perfil for all to authenticated
  using ((select public.has_role((select auth.uid()), 'administrador'::app_role))
    and exists (select 1 from public.perfis_acesso pa where pa.id = perfil_acesso_id and pa.company_id = (select public.get_my_company_id())))
  with check ((select public.has_role((select auth.uid()), 'administrador'::app_role))
    and exists (select 1 from public.perfis_acesso pa where pa.id = perfil_acesso_id and pa.company_id = (select public.get_my_company_id())));

-- 3) Cadastro de usuário completo: todo usuário com login precisa da linha em user_profiles
--    (a sincronização automática já existe; isto cobre quem foi criado antes dela).
insert into public.user_profiles (id, company_id, full_name, role)
select p.user_id, p.company_id, p.nome, 'viewer'
from public.profiles p
where p.user_id is not null
  and not exists (select 1 from public.user_profiles up where up.id = p.user_id)
on conflict (id) do nothing;

-- 4) Registro de atividades: os registros de "acesso" (quem abriu qual tela) são mantidos por 12 meses.
--    Os registros de alterações (criou, editou, excluiu) continuam guardados sem prazo.
create or replace function public.limpar_registros_de_acesso_antigos()
returns integer language plpgsql security definer set search_path = public as $$
declare v_n integer;
begin
  delete from activity_logs where action_type = 'acesso' and created_at < now() - interval '12 months';
  get diagnostics v_n = row_count;
  return v_n;
end; $$;
revoke execute on function public.limpar_registros_de_acesso_antigos() from public, anon, authenticated;
create index if not exists activity_logs_tipo_data on public.activity_logs (action_type, created_at);
select cron.unschedule(jobid) from cron.job where jobname = 'limpar-registros-acesso';
select cron.schedule('limpar-registros-acesso', '30 6 2 * *', $$select public.limpar_registros_de_acesso_antigos()$$); -- dia 2 de cada mês, 03:30
