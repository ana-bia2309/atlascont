-- Segurança (dez/2026): usuário comum não pode mais mudar a própria empresa
-- nem dar a si mesmo um perfil de acesso mais poderoso.

-- 1) user_profiles é mantida automaticamente pelo sistema; ninguém edita pela API.
drop policy if exists user_profiles_update_self on public.user_profiles;

-- 2) Campos sensíveis do cadastro de usuário (profiles)
create or replace function public.proteger_campos_perfil()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- Servidor e funções internas do banco passam (não são chamadas do navegador)
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  -- Super admin (dona do sistema)
  if coalesce(auth.email(), '') = 'anafranca00@icloud.com' then
    return new;
  end if;

  if new.user_id is distinct from old.user_id or new.company_id is distinct from old.company_id then
    raise exception 'Não é permitido alterar a empresa ou o login de um usuário.' using errcode = '42501';
  end if;

  if (new.perfil_acesso_id is distinct from old.perfil_acesso_id
      or new.status is distinct from old.status
      or new.email is distinct from old.email)
     and not (public.has_permission('controle_acesso.editar') or public.has_role(auth.uid(), 'administrador')) then
    raise exception 'Você não tem permissão para alterar perfil de acesso, situação ou e-mail de usuários.' using errcode = '42501';
  end if;

  if new.perfil_acesso_id is not null and new.perfil_acesso_id is distinct from old.perfil_acesso_id
     and not exists (select 1 from public.perfis_acesso pa where pa.id = new.perfil_acesso_id and pa.company_id = old.company_id) then
    raise exception 'Perfil de acesso inválido para esta empresa.' using errcode = '42501';
  end if;

  return new;
end;
$$;
revoke execute on function public.proteger_campos_perfil() from public, anon, authenticated;

drop trigger if exists trg_proteger_campos_perfil on public.profiles;
create trigger trg_proteger_campos_perfil
  before update on public.profiles
  for each row execute function public.proteger_campos_perfil();

-- 3) Editar o cadastro de OUTRAS pessoas da empresa exige a permissão de Controle de Acesso
drop policy if exists profiles_update_same_company on public.profiles;
create policy profiles_update_same_company on public.profiles
  for update to authenticated
  using (company_id = public.get_my_company_id() and public.has_permission('controle_acesso.editar'))
  with check (company_id = public.get_my_company_id());

-- 4) Criar o próprio cadastro só sem empresa e sem perfil (quem vincula é o convite)
drop policy if exists profiles_insert_self on public.profiles;
create policy profiles_insert_self on public.profiles
  for insert to authenticated
  with check (user_id = auth.uid() and company_id is null and perfil_acesso_id is null);
