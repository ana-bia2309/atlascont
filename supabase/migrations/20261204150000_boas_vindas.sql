-- Painel de boas-vindas: aparece uma única vez para cada usuário, no primeiro
-- acesso. A coluna guarda quando a pessoa já viu o painel (vazio = ainda não viu).

alter table public.profiles add column if not exists boas_vindas_vista_em timestamptz;

-- Quem já usa o sistema não precisa ver de novo: marca todos como "já viu",
-- exceto a conta principal da Ana, que pediu para ver o painel uma vez.
update public.profiles p
set boas_vindas_vista_em = now()
where p.boas_vindas_vista_em is null
  and not exists (
    select 1 from auth.users u
    where u.id = p.user_id and lower(u.email) = 'anafranca00@icloud.com'
  );

-- Marca o painel como visto para o usuário logado (usado ao fechar o painel).
create or replace function public.marcar_boas_vindas_vista()
returns void
language sql
security definer
set search_path = public
as $$
  update profiles set boas_vindas_vista_em = now()
  where user_id = auth.uid() and boas_vindas_vista_em is null;
$$;

revoke all on function public.marcar_boas_vindas_vista() from public;
grant execute on function public.marcar_boas_vindas_vista() to authenticated;
