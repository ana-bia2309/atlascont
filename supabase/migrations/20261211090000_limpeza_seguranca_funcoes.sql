-- Funções de gatilho não precisam ser chamadas pela internet (os gatilhos continuam funcionando)
revoke execute on function public.trg_chamado_classificar() from public, anon, authenticated;
revoke execute on function public.trg_chamado_sla() from public, anon, authenticated;
revoke execute on function public.trg_os_sla() from public, anon, authenticated;
revoke execute on function public.trg_pedido_orcamento_os() from public, anon, authenticated;
alter function public.trg_pedido_orcamento_os() set search_path = public;
