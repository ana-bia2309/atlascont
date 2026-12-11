-- Proteção de login (parte 2): aparelhos conhecidos, lista de acessos da empresa
-- e "Desconectar de todos os aparelhos".

create table if not exists public.aparelhos_conhecidos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  chave text not null,
  descricao text not null default 'Aparelho',
  primeiro_acesso timestamptz not null default now(),
  ultimo_acesso timestamptz not null default now(),
  aviso_pendente boolean not null default false,
  unique (user_id, chave)
);

alter table public.aparelhos_conhecidos enable row level security;
drop policy if exists "aparelhos_ver_proprios" on public.aparelhos_conhecidos;
create policy "aparelhos_ver_proprios" on public.aparelhos_conhecidos
  for select to authenticated using (user_id = auth.uid());
revoke insert, update, delete on public.aparelhos_conhecidos from anon, authenticated;
revoke all on public.aparelhos_conhecidos from anon;

-- Registra o aparelho a cada entrada. Devolve true quando é um aparelho novo
-- (o primeiro aparelho de cada pessoa é registrado sem aviso).
create or replace function public.registrar_aparelho(p_chave text, p_descricao text)
returns boolean language plpgsql security definer set search_path to 'public' as $$
declare
  v_uid uuid := auth.uid();
  v_primeiro boolean;
begin
  if v_uid is null or p_chave is null or length(p_chave) not between 8 and 100 then
    return false;
  end if;
  -- A conta compartilhada da demonstração não é acompanhada
  if exists (select 1 from demo_config d where d.visitante_user_id = v_uid) then
    return false;
  end if;

  update aparelhos_conhecidos
     set ultimo_acesso = now(), descricao = left(coalesce(nullif(p_descricao, ''), descricao), 120)
   where user_id = v_uid and chave = p_chave;
  if found then return false; end if;

  v_primeiro := not exists (select 1 from aparelhos_conhecidos where user_id = v_uid);
  insert into aparelhos_conhecidos (user_id, chave, descricao, aviso_pendente)
  values (v_uid, p_chave, left(coalesce(nullif(p_descricao, ''), 'Aparelho'), 120), not v_primeiro)
  on conflict (user_id, chave) do nothing;
  return not v_primeiro;
end; $$;
revoke all on function public.registrar_aparelho(text, text) from public, anon;
grant execute on function public.registrar_aparelho(text, text) to authenticated;

-- A pessoa confirma que o acesso novo foi ela ("Fui eu")
create or replace function public.confirmar_aparelho(p_id uuid)
returns void language sql security definer set search_path to 'public' as $$
  update aparelhos_conhecidos set aviso_pendente = false where id = p_id and user_id = auth.uid();
$$;
revoke all on function public.confirmar_aparelho(uuid) from public, anon;
grant execute on function public.confirmar_aparelho(uuid) to authenticated;

-- Para o administrador: quem da empresa entrou, quando e de quais aparelhos
create or replace function public.acessos_empresa()
returns table (
  profile_id uuid, nome text, email text, administrador boolean,
  ultimo_login timestamptz, sessoes jsonb, aparelhos jsonb
)
language sql stable security definer set search_path to 'public' as $$
  select p.id, p.nome, p.email,
    exists (select 1 from user_roles ur where ur.user_id = p.id and ur.role = 'administrador'),
    u.last_sign_in_at,
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'criada', s.created_at,
        'ultima_atividade', greatest(s.updated_at, (s.refreshed_at at time zone 'UTC')),
        'navegador', s.user_agent,
        'duas_etapas', s.aal::text = 'aal2'
      ) order by greatest(s.updated_at, (s.refreshed_at at time zone 'UTC')) desc)
      from auth.sessions s
      where s.user_id = p.user_id and (s.not_after is null or s.not_after > now())
    ), '[]'::jsonb),
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'descricao', a.descricao, 'primeiro', a.primeiro_acesso, 'ultimo', a.ultimo_acesso
      ) order by a.ultimo_acesso desc)
      from aparelhos_conhecidos a where a.user_id = p.user_id
    ), '[]'::jsonb)
  from profiles p
  join auth.users u on u.id = p.user_id
  where p.company_id = public.get_my_company_id()
    and exists (select 1 from profiles eu join user_roles r on r.user_id = eu.id and r.role = 'administrador'
                where eu.user_id = auth.uid())
  order by u.last_sign_in_at desc nulls last, p.nome;
$$;
revoke all on function public.acessos_empresa() from public, anon;
grant execute on function public.acessos_empresa() to authenticated;

-- Para o administrador: encerra todas as sessões de uma pessoa da empresa.
-- Ela sai de todos os aparelhos na próxima renovação da sessão (até 1 hora).
create or replace function public.desconectar_usuario(p_profile uuid)
returns integer language plpgsql security definer set search_path to 'public' as $$
declare v_alvo uuid; v_qtd integer;
begin
  if not exists (select 1 from profiles eu join user_roles r on r.user_id = eu.id and r.role = 'administrador'
                 where eu.user_id = auth.uid() and eu.company_id = public.get_my_company_id()) then
    raise exception 'Só administradores podem desconectar outra pessoa.';
  end if;
  select p.user_id into v_alvo from profiles p where p.id = p_profile and p.company_id = public.get_my_company_id();
  if v_alvo is null then raise exception 'Usuário não encontrado.'; end if;
  delete from auth.sessions where user_id = v_alvo;
  get diagnostics v_qtd = row_count;
  return v_qtd;
end; $$;
revoke all on function public.desconectar_usuario(uuid) from public, anon;
grant execute on function public.desconectar_usuario(uuid) to authenticated;
