-- Novidades: avisos curtos do que mudou no sistema, escritos pelo super admin
-- e mostrados uma vez para cada usuário (com um botão "Novidades" no topo para rever).

create table if not exists public.novidades (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (length(trim(titulo)) between 3 and 120),
  resumo text not null default '' check (length(resumo) <= 600),
  itens text[] not null default '{}',
  -- pacote da empresa (company-modules); null = todos veem
  modulo text,
  -- 'todos' ou só 'administradores' da empresa
  publico text not null default 'todos' check (publico in ('todos', 'administradores')),
  -- tela para o botão "Ver agora" (ex.: /orcamentos-enviados)
  rota text check (rota is null or rota ~ '^/[a-z0-9/_-]*$'),
  publicada boolean not null default false,
  publicada_em timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists novidades_publicadas_idx on public.novidades (publicada_em desc) where publicada;

alter table public.novidades enable row level security;

drop policy if exists novidades_ler on public.novidades;
create policy novidades_ler on public.novidades for select to authenticated
  using (publicada or auth.email() = 'anafranca00@icloud.com');

drop policy if exists novidades_super_admin on public.novidades;
create policy novidades_super_admin on public.novidades for all to authenticated
  using (auth.email() = 'anafranca00@icloud.com')
  with check (auth.email() = 'anafranca00@icloud.com');

-- Ao publicar, marca a data (é ela que decide quem ainda não viu)
create or replace function public.trg_novidade_publicada()
returns trigger language plpgsql set search_path to 'public' as $$
begin
  if new.publicada and (tg_op = 'INSERT' or not old.publicada) then
    new.publicada_em := now();
  elsif not new.publicada then
    new.publicada_em := null;
  end if;
  return new;
end; $$;

drop trigger if exists trg_novidade_publicada on public.novidades;
create trigger trg_novidade_publicada before insert or update of publicada on public.novidades
  for each row execute function public.trg_novidade_publicada();

-- Quando cada pessoa viu as novidades pela última vez (vazio = desde que a conta foi criada)
alter table public.profiles add column if not exists novidades_vistas_em timestamptz;

create or replace function public.marcar_novidades_vistas()
returns void language sql security definer set search_path to 'public' as $$
  update profiles set novidades_vistas_em = now() where user_id = auth.uid();
$$;
revoke all on function public.marcar_novidades_vistas() from public, anon;
grant execute on function public.marcar_novidades_vistas() to authenticated;

-- Rascunhos de exemplo (não aparecem para ninguém até serem publicados)
insert into public.novidades (titulo, resumo, itens, modulo, publico, rota)
select * from (values
  ('Novo menu Comercial',
   'Os pedidos de orçamento ganharam um menu próprio, com duas telas novas.',
   array['Orçamentos enviados: quem aprovou, quem falta responder e quanto já foi aprovado',
         'Clientes: todos que pediram orçamento, com o histórico de cada um e exportação para Excel',
         'Cada tela tem permissão própria em Perfis de acesso'],
   'comercial', 'administradores', '/orcamentos-enviados'),
  ('Converse com quem abriu o chamado',
   'Agora dá para trocar mensagens com o solicitante direto no chamado, sem precisar de WhatsApp.',
   array['A pessoa recebe a sua resposta no portal e por e-mail',
         'Um aviso mostra quando há mensagem nova para ler'],
   'os', 'todos', '/chamados-externos')
) as v(titulo, resumo, itens, modulo, publico, rota)
where not exists (select 1 from public.novidades);
