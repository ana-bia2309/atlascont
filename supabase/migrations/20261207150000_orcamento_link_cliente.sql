-- Fase 5a: orçamento aprovado pelo cliente por link (sem login)

create table if not exists public.orcamento_links (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  os_id uuid not null references public.ordens_servico(id) on delete cascade,
  token text not null unique,
  criado_por uuid,
  created_at timestamptz not null default now(),
  expira_em timestamptz not null default now() + interval '30 days',
  revogado boolean not null default false,
  total_enviado numeric not null default 0,
  itens_enviados jsonb not null default '[]'::jsonb,
  respondido_em timestamptz,
  decisao text check (decisao in ('aprovado', 'reprovado')),
  cliente_nome text,
  cliente_documento text,
  justificativa text,
  assinatura text
);
create index if not exists orcamento_links_os on public.orcamento_links (os_id);
alter table public.orcamento_links enable row level security;
create policy orcamento_links_select on public.orcamento_links for select to authenticated
  using (company_id = public.get_my_company_id());

-- Gera o link (só quem pode editar O.S. na própria empresa)
create or replace function public.criar_link_orcamento(p_os_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  o record;
  v_token text;
  v_itens jsonb;
  v_total numeric;
begin
  select id, company_id, orcamento_status into o from ordens_servico where id = p_os_id;
  if not found or o.company_id is distinct from public.get_my_company_id() then
    raise exception 'O.S. não encontrada.';
  end if;
  if not (public.has_permission('painel_os.editar') or public.has_role(auth.uid(), 'administrador')) then
    raise exception 'Você não tem permissão para enviar orçamentos.';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
           'nome', mo.nome_material, 'quantidade', mo.quantidade, 'unidade', mo.unidade,
           'valor_unitario', mo.custo_unitario, 'total', coalesce(mo.custo_total_item, mo.quantidade * mo.custo_unitario)
         ) order by mo.created_at), '[]'::jsonb),
         coalesce(sum(coalesce(mo.custo_total_item, mo.quantidade * mo.custo_unitario)), 0)
    into v_itens, v_total
  from materiais_os mo where mo.os_id = p_os_id;
  if jsonb_array_length(v_itens) = 0 then raise exception 'A O.S. não tem materiais ou serviços no orçamento.'; end if;

  update orcamento_links set revogado = true where os_id = p_os_id and respondido_em is null and not revogado;
  v_token := encode(extensions.gen_random_bytes(24), 'hex');
  insert into orcamento_links (company_id, os_id, token, criado_por, total_enviado, itens_enviados)
  values (o.company_id, p_os_id, v_token, (select id from profiles where user_id = auth.uid() limit 1), v_total, v_itens);
  if o.orcamento_status is null or o.orcamento_status = 'reprovado' then
    update ordens_servico set orcamento_status = 'pendente' where id = p_os_id;
  end if;
  return v_token;
end; $$;
revoke execute on function public.criar_link_orcamento(uuid) from public, anon;
grant execute on function public.criar_link_orcamento(uuid) to authenticated;

-- Dados do orçamento para a página pública
create or replace function public.orcamento_publico(p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare l record; o record; c record; v_situacao text;
begin
  select * into l from orcamento_links where token = p_token;
  if not found then return null; end if;
  select codigo_os, titulo, descricao, observacoes, andar, sala, data_inicio, data_termino, prazo, bloco_id into o from ordens_servico where id = l.os_id;
  select name, logo_url, telefone into c from companies where id = l.company_id;
  v_situacao := case when l.respondido_em is not null then 'respondido' when l.revogado then 'revogado' when l.expira_em < now() then 'expirado' else 'aberto' end;
  return jsonb_build_object(
    'situacao', v_situacao,
    'empresa', c.name, 'logo_url', c.logo_url, 'telefone', c.telefone,
    'codigo_os', o.codigo_os, 'titulo', o.titulo, 'descricao', coalesce(o.observacoes, o.descricao),
    'unidade', (select nome from blocos where id = o.bloco_id), 'andar', o.andar, 'sala', o.sala,
    'data_inicio', o.data_inicio, 'data_termino', coalesce(o.data_termino, o.prazo),
    'itens', l.itens_enviados, 'total', l.total_enviado,
    'enviado_em', l.created_at, 'expira_em', l.expira_em,
    'decisao', l.decisao, 'cliente_nome', l.cliente_nome, 'respondido_em', l.respondido_em
  );
end; $$;
revoke execute on function public.orcamento_publico(text) from public;
grant execute on function public.orcamento_publico(text) to anon, authenticated;

-- Resposta do cliente
create or replace function public.responder_orcamento(
  p_token text, p_decisao text, p_nome text, p_documento text, p_justificativa text, p_assinatura text
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  l record;
  v_total numeric;
  v_nome text := btrim(coalesce(p_nome, ''));
  v_just text := nullif(btrim(coalesce(p_justificativa, '')), '');
begin
  select * into l from orcamento_links where token = p_token for update;
  if not found then raise exception 'Link de orçamento inválido.'; end if;
  if l.respondido_em is not null then raise exception 'Este orçamento já foi respondido.'; end if;
  if l.revogado then raise exception 'Este link foi substituído por um mais recente. Peça o link atualizado à empresa.'; end if;
  if l.expira_em < now() then raise exception 'Este link expirou. Peça um novo link à empresa.'; end if;
  if p_decisao not in ('aprovado', 'reprovado') then raise exception 'Decisão inválida.'; end if;
  if length(v_nome) < 3 or length(v_nome) > 150 then raise exception 'Informe o seu nome completo.'; end if;
  if p_decisao = 'reprovado' and v_just is null then raise exception 'Informe o motivo da reprovação.'; end if;
  if p_decisao = 'aprovado' and (p_assinatura is null or p_assinatura !~ '^data:image/png;base64,' or length(p_assinatura) > 400000) then
    raise exception 'Assine no quadro para aprovar.';
  end if;
  if length(coalesce(p_justificativa, '')) > 2000 or length(coalesce(p_documento, '')) > 30 then raise exception 'Texto muito longo.'; end if;

  select coalesce(sum(coalesce(custo_total_item, quantidade * custo_unitario)), 0) into v_total from materiais_os where os_id = l.os_id;
  if abs(v_total - l.total_enviado) > 0.01 then
    raise exception 'O orçamento foi alterado depois do envio. Peça o link atualizado à empresa.';
  end if;

  update orcamento_links set respondido_em = now(), decisao = p_decisao, cliente_nome = v_nome,
    cliente_documento = nullif(btrim(coalesce(p_documento, '')), ''), justificativa = v_just,
    assinatura = case when p_decisao = 'aprovado' then p_assinatura end
  where id = l.id;

  update ordens_servico set
    orcamento_status = p_decisao,
    status = case when p_decisao = 'aprovado' then 'Orçamento Aprovado' else 'Orçamento Reprovado' end,
    aprovado_por_nome = v_nome || ' (cliente, via link)',
    aprovado_em = now(),
    observacoes_fiscais = coalesce(v_just, 'Aprovado pelo cliente pelo link de orçamento.')
  where id = l.os_id;

  update os_notifications set read = true where os_id = l.os_id and tipo = 'orcamento';
  if l.criado_por is not null then
    insert into os_notifications (os_id, user_id, tipo, titulo, mensagem, read)
    values (l.os_id, l.criado_por, 'orcamento_resposta',
      case when p_decisao = 'aprovado' then 'Orçamento aprovado pelo cliente' else 'Orçamento reprovado pelo cliente' end,
      v_nome || case when p_decisao = 'aprovado' then ' aprovou o orçamento pelo link.' else ' reprovou o orçamento: ' || v_just end, false);
  end if;
  insert into historico_os (ordem_servico_id, acao, detalhes, usuario_nome, company_id)
  values (l.os_id, case when p_decisao = 'aprovado' then 'Orçamento aprovado pelo cliente' else 'Orçamento reprovado pelo cliente' end,
    'Resposta pelo link: ' || v_nome || coalesce(' — ' || v_just, ''), v_nome, l.company_id);

  return jsonb_build_object('decisao', p_decisao);
end; $$;
revoke execute on function public.responder_orcamento(text, text, text, text, text, text) from public;
grant execute on function public.responder_orcamento(text, text, text, text, text, text) to anon, authenticated;
