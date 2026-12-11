-- Códigos de recuperação da confirmação em duas etapas.
-- Ao ativar o código do celular, a pessoa recebe 8 códigos de uso único. Se perder o
-- celular, entra com a senha + um desses códigos: o celular antigo é desligado da conta
-- e ela cadastra o novo. Os códigos ficam guardados só embaralhados (bcrypt).

create table if not exists public.codigos_recuperacao (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  hash text not null,
  usado_em timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists codigos_recuperacao_user on public.codigos_recuperacao (user_id);

create table if not exists public.tentativas_recuperacao (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  ok boolean not null,
  created_at timestamptz not null default now()
);
create index if not exists tentativas_recuperacao_user on public.tentativas_recuperacao (user_id, created_at);

-- Ninguém lê nem grava direto: só pelas funções abaixo
alter table public.codigos_recuperacao enable row level security;
alter table public.tentativas_recuperacao enable row level security;
revoke all on public.codigos_recuperacao from anon, authenticated;
revoke all on public.tentativas_recuperacao from anon, authenticated;

-- Deixa o código só com letras e números, em maiúsculas
create or replace function public.normalizar_codigo_recuperacao(p text)
returns text language sql immutable set search_path to 'public' as $$
  select upper(regexp_replace(coalesce(p, ''), '[^A-Za-z0-9]', '', 'g'));
$$;

-- Gera 8 códigos novos (apaga os antigos). Só depois de confirmar o código do celular.
create or replace function public.gerar_codigos_recuperacao()
returns text[] language plpgsql security definer set search_path to 'public' as $$
declare
  v_uid uuid := auth.uid();
  v_alfabeto constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea;
  v_bruto text;
  v_lista text[] := '{}';
begin
  if v_uid is null then raise exception 'Faça login novamente.'; end if;
  if exists (select 1 from demo_config d where d.visitante_user_id = v_uid) then
    raise exception 'Indisponível na demonstração.';
  end if;
  if not exists (select 1 from auth.mfa_factors f where f.user_id = v_uid and f.status = 'verified') then
    raise exception 'Ative a confirmação em duas etapas antes de gerar os códigos.';
  end if;
  if coalesce(auth.jwt() ->> 'aal', '') <> 'aal2' then
    raise exception 'Confirme o código do celular antes de gerar os códigos.';
  end if;

  delete from codigos_recuperacao where user_id = v_uid;
  for i in 1..8 loop
    v_bytes := extensions.gen_random_bytes(10);
    v_bruto := '';
    for j in 0..9 loop
      v_bruto := v_bruto || substr(v_alfabeto, (get_byte(v_bytes, j) % 32) + 1, 1);
    end loop;
    insert into codigos_recuperacao (user_id, hash)
    values (v_uid, extensions.crypt(v_bruto, extensions.gen_salt('bf', 8)));
    v_lista := v_lista || (substr(v_bruto, 1, 5) || '-' || substr(v_bruto, 6, 5));
  end loop;
  return v_lista;
end; $$;
revoke all on function public.gerar_codigos_recuperacao() from public, anon;
grant execute on function public.gerar_codigos_recuperacao() to authenticated;

-- Quantos códigos ainda não foram usados
create or replace function public.codigos_recuperacao_restantes()
returns integer language sql stable security definer set search_path to 'public' as $$
  select count(*)::int from codigos_recuperacao where user_id = auth.uid() and usado_em is null;
$$;
revoke all on function public.codigos_recuperacao_restantes() from public, anon;
grant execute on function public.codigos_recuperacao_restantes() to authenticated;

-- Usa um código (depois de entrar com a senha). Certo: desliga o celular antigo da conta.
-- No máximo 5 tentativas erradas a cada 15 minutos.
create or replace function public.usar_codigo_recuperacao(p_codigo text)
returns boolean language plpgsql security definer set search_path to 'public' as $$
declare
  v_uid uuid := auth.uid();
  v_codigo text := public.normalizar_codigo_recuperacao(p_codigo);
  v_id uuid;
begin
  if v_uid is null then raise exception 'Faça login novamente.'; end if;
  if not exists (select 1 from auth.mfa_factors f where f.user_id = v_uid and f.status = 'verified') then
    raise exception 'A confirmação em duas etapas não está ativa nesta conta.';
  end if;
  if (select count(*) from tentativas_recuperacao t
       where t.user_id = v_uid and not t.ok and t.created_at > now() - interval '15 minutes') >= 5 then
    raise exception 'Muitas tentativas erradas. Espere 15 minutos e tente de novo.';
  end if;

  if length(v_codigo) = 10 then
    select c.id into v_id
      from codigos_recuperacao c
     where c.user_id = v_uid and c.usado_em is null and c.hash = extensions.crypt(v_codigo, c.hash)
     limit 1;
  end if;

  if v_id is null then
    insert into tentativas_recuperacao (user_id, ok) values (v_uid, false);
    return false;
  end if;

  update codigos_recuperacao set usado_em = now() where id = v_id;
  insert into tentativas_recuperacao (user_id, ok) values (v_uid, true);
  -- Desliga o celular antigo; os códigos que sobraram deixam de valer (novos são gerados no novo cadastro)
  delete from auth.mfa_factors where user_id = v_uid;
  delete from codigos_recuperacao where user_id = v_uid and usado_em is null;
  return true;
end; $$;
revoke all on function public.usar_codigo_recuperacao(text) from public, anon;
grant execute on function public.usar_codigo_recuperacao(text) to authenticated;
