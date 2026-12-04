-- Correções de segurança (dez/2026)
-- 1) Excluir empresa: só o servidor (Edge Function delete-company, que já
--    confere se quem pediu é o super admin) pode chamar a função.
revoke execute on function public.delete_company_cascade(uuid) from public, anon, authenticated;
grant execute on function public.delete_company_cascade(uuid) to service_role;

-- 2) Avaliações: remove leitura sem login (não usada por nenhuma tela).
drop policy if exists avaliacoes_os_public_read on public.avaliacoes_os;

-- 3) Função antiga que deixava qualquer usuário criar uma empresa para si.
revoke execute on function public.create_company_for_current_user(text, text) from public, anon, authenticated;
grant execute on function public.create_company_for_current_user(text, text) to service_role;

-- 4) Limpeza: funções internas que não precisam ser chamadas pela API.
--    Os gatilhos (triggers) continuam funcionando normalmente.
revoke execute on function public.resync_estoque_os(uuid) from public, anon, authenticated;
revoke execute on function public.protect_company_modules() from public, anon, authenticated;
revoke execute on function public.sync_user_profiles_from_profiles() from public, anon, authenticated;
revoke execute on function public.sync_user_profiles_role_from_user_roles() from public, anon, authenticated;
revoke execute on function public.trg_resync_estoque_os() from public, anon, authenticated;
revoke execute on function public.marcar_boas_vindas_vista() from public, anon;
grant execute on function public.resync_estoque_os(uuid) to service_role;
