-- Fase 1 (dez/2026) — já aplicado no banco em 04/12/2026.

-- 1) Histórico dos equipamentos: os registros automáticos eram gravados sem
--    empresa e por isso não apareciam na tela. Agora a empresa vem do equipamento.
create or replace function public.historico_ativos_set_company()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.company_id is null then
    select a.company_id into new.company_id from ativos a where a.id = new.ativo_id;
  end if;
  return new;
end; $$;
revoke execute on function public.historico_ativos_set_company() from public, anon, authenticated;
drop trigger if exists trg_historico_ativos_company on public.historico_ativos;
create trigger trg_historico_ativos_company before insert on public.historico_ativos
  for each row execute function public.historico_ativos_set_company();
update public.historico_ativos h set company_id = a.company_id from public.ativos a where h.ativo_id = a.id and h.company_id is null;

-- 2) Registro de erros que acontecem na tela dos usuários (só o super admin vê)
create table if not exists public.erros_sistema (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  company_id uuid references public.companies(id) on delete set null,
  user_id uuid,
  user_email text,
  rota text,
  mensagem text not null,
  detalhes text,
  navegador text,
  origem text,
  resolvido_em timestamptz,
  constraint erros_sistema_tamanho check (length(mensagem) <= 1000 and length(coalesce(detalhes, '')) <= 8000 and length(coalesce(rota, '')) <= 500)
);
create index if not exists erros_sistema_created_idx on public.erros_sistema (created_at desc);
alter table public.erros_sistema enable row level security;
create policy erros_sistema_insert_auth on public.erros_sistema for insert to authenticated
  with check ((user_id is null or user_id = auth.uid()) and (company_id is null or company_id = public.get_my_company_id()) and resolvido_em is null);
create policy erros_sistema_insert_anon on public.erros_sistema for insert to anon
  with check (user_id is null and company_id is null and resolvido_em is null);
create policy erros_sistema_select on public.erros_sistema for select to authenticated
  using (auth.email() = 'anafranca00@icloud.com');
create policy erros_sistema_update on public.erros_sistema for update to authenticated
  using (auth.email() = 'anafranca00@icloud.com') with check (auth.email() = 'anafranca00@icloud.com');
create policy erros_sistema_delete on public.erros_sistema for delete to authenticated
  using (auth.email() = 'anafranca00@icloud.com');

-- 3) Fotos de antes e depois (opcionalmente obrigatórias para concluir a O.S.)
alter table public.os_photos add column if not exists momento text;
alter table public.os_photos drop constraint if exists os_photos_momento_check;
alter table public.os_photos add constraint os_photos_momento_check check (momento is null or momento in ('antes', 'depois'));

create or replace function public.exigir_fotos_antes_depois()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'Concluída' and old.status is distinct from new.status
     and coalesce(new.arquivada, false) = false
     and exists (select 1 from os_campos_config c where c.company_id = new.company_id and c.campo = 'fotos_antes_depois' and c.obrigatorio)
     and (not exists (select 1 from os_photos p where p.os_id = new.id and p.momento = 'antes')
          or not exists (select 1 from os_photos p where p.os_id = new.id and p.momento = 'depois')) then
    raise exception 'Para concluir a O.S. % anexe pelo menos uma foto de "antes" e uma de "depois" (aba Fotos).', coalesce(new.codigo_os, '')
      using errcode = 'P0001';
  end if;
  return new;
end; $$;
revoke execute on function public.exigir_fotos_antes_depois() from public, anon, authenticated;
drop trigger if exists trg_exigir_fotos_antes_depois on public.ordens_servico;
create trigger trg_exigir_fotos_antes_depois before update of status on public.ordens_servico
  for each row execute function public.exigir_fotos_antes_depois();
