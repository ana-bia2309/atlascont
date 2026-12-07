-- Pedido de orçamento por link público
-- Qualquer pessoa abre /pedir-orcamento/<código da empresa>, preenche os dados e o que precisa.
-- O pedido chega na tela "Pedidos de orçamento"; de lá vira O.S., o orçamento é montado
-- e enviado pelo link de aprovação que já existe (orcamento_links). A resposta do cliente
-- atualiza o pedido sozinha.

-- ── Código do link da empresa ───────────────────────────────────────────────
alter table public.companies add column if not exists pedido_orcamento_token text;
create unique index if not exists companies_pedido_orcamento_token_key on public.companies (pedido_orcamento_token) where pedido_orcamento_token is not null;

create or replace function public.gerar_link_pedido_orcamento(p_trocar boolean default false)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_company uuid := public.get_my_company_id();
  v_token text;
begin
  if v_company is null then raise exception 'Faça login novamente.'; end if;
  if not (public.has_role(auth.uid(), 'administrador'::app_role) or public.has_permission('chamados_externos.analisar')) then
    raise exception 'Sem permissão.';
  end if;
  select pedido_orcamento_token into v_token from companies where id = v_company;
  if v_token is null or p_trocar then
    v_token := encode(extensions.gen_random_bytes(12), 'hex');
    update companies set pedido_orcamento_token = v_token where id = v_company;
  end if;
  return v_token;
end; $$;
revoke execute on function public.gerar_link_pedido_orcamento(boolean) from public, anon;
grant execute on function public.gerar_link_pedido_orcamento(boolean) to authenticated;

-- ── Pedidos ─────────────────────────────────────────────────────────────────
create table if not exists public.pedidos_orcamento (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  codigo text not null,
  nome text not null,
  empresa_cliente text,
  documento text,
  email text not null,
  telefone text not null,
  endereco text not null,
  tipo_servico text,
  urgencia text not null default 'normal' check (urgencia in ('sem_pressa', 'normal', 'urgente')),
  descricao text not null,
  fotos text[] not null default '{}',
  status text not null default 'novo' check (status in ('novo', 'em_orcamento', 'enviado', 'aprovado', 'recusado', 'descartado')),
  os_id uuid references public.ordens_servico(id) on delete set null,
  observacao_interna text,
  motivo_descarte text,
  created_at timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (company_id, codigo)
);
create index if not exists idx_pedidos_orcamento_company on public.pedidos_orcamento (company_id, created_at desc);
create index if not exists idx_pedidos_orcamento_os on public.pedidos_orcamento (os_id);
alter table public.pedidos_orcamento enable row level security;

drop policy if exists pedidos_orcamento_ler on public.pedidos_orcamento;
create policy pedidos_orcamento_ler on public.pedidos_orcamento for select to authenticated
  using (company_id = public.get_my_company_id() and (
    public.has_role(auth.uid(), 'administrador'::app_role) or public.has_permission('chamados_externos.visualizar')
    or public.has_permission('painel_os.visualizar')));
drop policy if exists pedidos_orcamento_alterar on public.pedidos_orcamento;
create policy pedidos_orcamento_alterar on public.pedidos_orcamento for update to authenticated
  using (company_id = public.get_my_company_id() and (
    public.has_role(auth.uid(), 'administrador'::app_role) or public.has_permission('chamados_externos.analisar')
    or public.has_permission('painel_os.criar')))
  with check (company_id = public.get_my_company_id());

-- Fotos do pedido: a equipe da empresa vê
drop policy if exists pedidos_orcamento_fotos_ler on storage.objects;
create policy pedidos_orcamento_fotos_ler on storage.objects for select to authenticated
  using (bucket_id = 'chamados-fotos' and exists (
    select 1 from public.pedidos_orcamento p
    where p.company_id = public.get_my_company_id() and storage.objects.name = any (p.fotos)));

-- ── Página pública ──────────────────────────────────────────────────────────
create or replace function public.pedido_orcamento_empresa(p_token text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('nome', c.name, 'logo_url', c.logo_url, 'telefone', c.telefone)
  from companies c
  where p_token ~ '^[0-9a-f]{24}$' and c.pedido_orcamento_token = p_token and coalesce(c.is_active, true);
$$;
revoke execute on function public.pedido_orcamento_empresa(text) from public;
grant execute on function public.pedido_orcamento_empresa(text) to anon, authenticated;

create or replace function public.enviar_pedido_orcamento(
  p_token text, p_nome text, p_empresa text, p_documento text, p_email text, p_telefone text,
  p_endereco text, p_tipo text, p_urgencia text, p_descricao text, p_fotos text[]
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_company uuid;
  v_codigo text;
  v_id uuid;
  v_nome text := btrim(coalesce(p_nome, ''));
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_tel text := btrim(coalesce(p_telefone, ''));
  v_end text := btrim(coalesce(p_endereco, ''));
  v_desc text := btrim(coalesce(p_descricao, ''));
  v_fotos text[] := coalesce(p_fotos, '{}');
  f text;
begin
  if p_token !~ '^[0-9a-f]{24}$' then raise exception 'Link inválido.'; end if;
  select id into v_company from companies where pedido_orcamento_token = p_token and coalesce(is_active, true);
  if v_company is null then raise exception 'Este link não está mais ativo. Fale com a empresa.'; end if;

  if length(v_nome) < 2 or length(v_nome) > 120 then raise exception 'Informe o seu nome.'; end if;
  if v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' or length(v_email) > 200 then raise exception 'Informe um e-mail válido.'; end if;
  if length(regexp_replace(v_tel, '\D', '', 'g')) < 10 or length(v_tel) > 30 then raise exception 'Informe um telefone com DDD.'; end if;
  if length(v_end) < 5 or length(v_end) > 300 then raise exception 'Informe o endereço onde o serviço será feito.'; end if;
  if length(v_desc) < 10 then raise exception 'Conte com um pouco mais de detalhe o que você precisa.'; end if;
  if length(v_desc) > 3000 then raise exception 'Descrição muito longa (máximo de 3.000 caracteres).'; end if;
  if coalesce(p_urgencia, 'normal') not in ('sem_pressa', 'normal', 'urgente') then raise exception 'Urgência inválida.'; end if;
  if array_length(v_fotos, 1) > 5 then raise exception 'Envie no máximo 5 fotos.'; end if;
  foreach f in array v_fotos loop
    if f !~ '^publico/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$' then raise exception 'Foto inválida.'; end if;
  end loop;

  -- Limites contra abuso: 30 pedidos por hora por empresa, 3 por hora pelo mesmo e-mail
  if (select count(*) from pedidos_orcamento where company_id = v_company and created_at > now() - interval '1 hour') >= 30
     or (select count(*) from pedidos_orcamento where company_id = v_company and email = v_email and created_at > now() - interval '1 hour') >= 3 then
    raise exception 'Recebemos muitos pedidos agora. Tente de novo mais tarde ou fale com a empresa por telefone.';
  end if;

  perform pg_advisory_xact_lock(hashtext('pedido_orcamento:' || v_company::text));
  select 'PO-' || lpad((coalesce(max(nullif(regexp_replace(codigo, '\D', '', 'g'), '')::int), 0) + 1)::text, 4, '0')
    into v_codigo from pedidos_orcamento where company_id = v_company;

  insert into pedidos_orcamento (company_id, codigo, nome, empresa_cliente, documento, email, telefone, endereco,
                                 tipo_servico, urgencia, descricao, fotos)
  values (v_company, v_codigo, v_nome, nullif(left(btrim(coalesce(p_empresa, '')), 150), ''),
          nullif(left(btrim(coalesce(p_documento, '')), 30), ''), v_email, v_tel, v_end,
          nullif(left(btrim(coalesce(p_tipo, '')), 60), ''), coalesce(p_urgencia, 'normal'), v_desc, v_fotos)
  returning id into v_id;

  -- Aviso por e-mail para a equipe e confirmação para quem pediu
  insert into email_fila (company_id, tipo, referencia, dados) values
    (v_company, 'pedido_orcamento', v_id::text, jsonb_build_object('codigo', v_codigo, 'nome', v_nome, 'empresa', p_empresa,
      'email', v_email, 'telefone', v_tel, 'endereco', v_end, 'tipo', p_tipo, 'urgencia', p_urgencia, 'descricao', left(v_desc, 600))),
    (v_company, 'pedido_orcamento_cliente', v_id::text, jsonb_build_object('para', v_email, 'codigo', v_codigo, 'nome', v_nome,
      'descricao', left(v_desc, 600)))
  on conflict do nothing;

  return jsonb_build_object('codigo', v_codigo);
end; $$;
revoke execute on function public.enviar_pedido_orcamento(text, text, text, text, text, text, text, text, text, text, text[]) from public;
grant execute on function public.enviar_pedido_orcamento(text, text, text, text, text, text, text, text, text, text, text[]) to anon, authenticated;

-- ── O pedido acompanha o orçamento enviado pelo link ────────────────────────
create or replace function public.trg_pedido_orcamento_link()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update pedidos_orcamento set status = 'enviado', atualizado_em = now()
    where os_id = new.os_id and status in ('novo', 'em_orcamento', 'enviado', 'recusado');
  elsif new.respondido_em is not null and old.respondido_em is null then
    update pedidos_orcamento
       set status = case when new.decisao = 'aprovado' then 'aprovado' else 'recusado' end, atualizado_em = now()
     where os_id = new.os_id and status <> 'descartado';
  end if;
  return new;
end; $$;
revoke execute on function public.trg_pedido_orcamento_link() from public, anon, authenticated;
drop trigger if exists trg_pedido_orcamento_link on public.orcamento_links;
create trigger trg_pedido_orcamento_link after insert or update of respondido_em on public.orcamento_links
  for each row execute function public.trg_pedido_orcamento_link();

-- Quando a O.S. é ligada ao pedido, ele passa para "em orçamento"
create or replace function public.trg_pedido_orcamento_os()
returns trigger language plpgsql as $$
begin
  if new.os_id is not null and old.os_id is null and new.status = 'novo' then
    new.status := 'em_orcamento';
  end if;
  new.atualizado_em := now();
  return new;
end; $$;
drop trigger if exists trg_pedido_orcamento_os on public.pedidos_orcamento;
create trigger trg_pedido_orcamento_os before update on public.pedidos_orcamento
  for each row execute function public.trg_pedido_orcamento_os();
