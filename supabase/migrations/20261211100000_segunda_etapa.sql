-- Confirmação em duas etapas (senha + código do app autenticador).
-- * Obrigatória para administradores (exceto na empresa de demonstração); opcional para os demais.
-- * Quem ativou só acessa os dados depois de digitar o código: o banco confere isso
--   (get_my_company_id e has_permission devolvem "sem acesso" enquanto o código não for digitado).
-- * Um administrador pode desativar a confirmação de outra pessoa da empresa (ex.: perdeu o celular).

create or replace function public.segunda_etapa_ok()
returns boolean language sql stable security definer set search_path to 'public' as $$
  select auth.uid() is null
    or coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
    or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified');
$$;
revoke all on function public.segunda_etapa_ok() from public, anon;
grant execute on function public.segunda_etapa_ok() to authenticated;

create or replace function public.get_my_company_id()
returns uuid language sql stable security definer set search_path to 'public' as $$
  select p.company_id
  from public.profiles p
  where p.user_id = auth.uid() and public.segunda_etapa_ok()
  limit 1
$$;

create or replace function public.has_permission(_permission text)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select public.segunda_etapa_ok() and (
    exists (
      select 1 from public.user_roles ur
      join public.profiles p on p.id = ur.user_id
      where p.user_id = auth.uid() and ur.role = 'administrador'
    )
    or
    exists (
      select 1 from public.profiles p
      join public.permissoes_perfil pp on pp.perfil_acesso_id = p.perfil_acesso_id
      where p.user_id = auth.uid() and pp.permissao = _permission
    )
    or
    exists (
      select 1 from public.permissoes_usuario_extra pe
      join public.profiles p on p.user_id = pe.user_id and p.company_id = pe.company_id
      where pe.user_id = auth.uid() and pe.permissao = _permission
    )
  )
$$;

-- Administrador (fora da demonstração) precisa ter a confirmação em duas etapas
create or replace function public.segunda_etapa_obrigatoria()
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from public.profiles p
    join public.user_roles ur on ur.user_id = p.id and ur.role = 'administrador'
    where p.user_id = auth.uid()
      and not exists (select 1 from public.demo_config d where d.company_id = p.company_id)
  );
$$;
revoke all on function public.segunda_etapa_obrigatoria() from public, anon;
grant execute on function public.segunda_etapa_obrigatoria() to authenticated;

-- Para o administrador: quem da empresa tem a confirmação ativa
create or replace function public.segunda_etapa_usuarios()
returns table (profile_id uuid, nome text, email text, administrador boolean, ativa boolean, ativada_em timestamptz)
language sql stable security definer set search_path to 'public' as $$
  select p.id, p.nome, p.email,
    exists (select 1 from user_roles ur where ur.user_id = p.id and ur.role = 'administrador'),
    f.created_at is not null, f.created_at
  from profiles p
  left join lateral (
    select min(m.created_at) created_at from auth.mfa_factors m where m.user_id = p.user_id and m.status = 'verified'
  ) f on true
  where p.company_id = public.get_my_company_id() and p.user_id is not null
    and exists (select 1 from profiles eu join user_roles r on r.user_id = eu.id and r.role = 'administrador' where eu.user_id = auth.uid())
  order by p.nome;
$$;
revoke all on function public.segunda_etapa_usuarios() from public, anon;
grant execute on function public.segunda_etapa_usuarios() to authenticated;

-- Para o administrador: desativa a confirmação de alguém da empresa (a pessoa cadastra de novo no próximo acesso)
create or replace function public.desativar_segunda_etapa(p_profile uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_alvo uuid;
begin
  if not exists (select 1 from profiles eu join user_roles r on r.user_id = eu.id and r.role = 'administrador'
                 where eu.user_id = auth.uid() and eu.company_id = public.get_my_company_id()) then
    raise exception 'Só administradores podem desativar a confirmação de outra pessoa.';
  end if;
  select p.user_id into v_alvo from profiles p where p.id = p_profile and p.company_id = public.get_my_company_id();
  if v_alvo is null then raise exception 'Usuário não encontrado.'; end if;
  if v_alvo = auth.uid() then raise exception 'Para a sua própria conta, use a tela Segurança.'; end if;
  delete from auth.mfa_factors where user_id = v_alvo;
end; $$;
revoke all on function public.desativar_segunda_etapa(uuid) from public, anon;
grant execute on function public.desativar_segunda_etapa(uuid) to authenticated;

-- Conta de visitante da demonstração é compartilhada: a confirmação em duas etapas não vale para ela
create or replace function public.segunda_etapa_ok()
returns boolean language sql stable security definer set search_path to 'public' as $$
  select auth.uid() is null
    or coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
    or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified')
    or exists (select 1 from public.demo_config d where d.visitante_user_id = auth.uid());
$$;
