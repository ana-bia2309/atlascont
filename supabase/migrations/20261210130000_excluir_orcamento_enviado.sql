-- Comercial: excluir um orçamento enviado.
-- O link para de funcionar (o cliente vê "link cancelado"), o orçamento sai da tela
-- "Orçamentos enviados" e da lista de Clientes, e o pedido de orçamento ligado à O.S.
-- volta para "Montando orçamento". A O.S. e os materiais dela não são apagados.

create or replace function public.excluir_orcamento_enviado(p_link_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  l record;
begin
  select id, company_id, os_id into l from orcamento_links where id = p_link_id;
  if not found or l.company_id is distinct from public.get_my_company_id() then
    raise exception 'Orçamento não encontrado.';
  end if;
  if not public.empresa_tem_modulo(l.company_id, 'comercial') then
    raise exception 'O pacote Comercial não está ativo para a sua empresa.';
  end if;
  if not public.has_permission('orcamentos_enviados.excluir') then
    raise exception 'Você não tem permissão para excluir orçamentos.';
  end if;

  -- todos os links dessa O.S., para nenhum envio antigo voltar a aparecer
  update orcamento_links set revogado = true where os_id = l.os_id and company_id = l.company_id and not revogado;

  update pedidos_orcamento set status = 'em_orcamento', atualizado_em = now()
   where os_id = l.os_id and company_id = l.company_id and status in ('enviado', 'aprovado', 'recusado');
end; $$;

revoke all on function public.excluir_orcamento_enviado(uuid) from public, anon;
grant execute on function public.excluir_orcamento_enviado(uuid) to authenticated;
