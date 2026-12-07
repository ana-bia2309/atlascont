-- Fase 6 (dez/2026) — remove regras antigas que liberavam mais do que os Perfis de Acesso.
-- Ex.: qualquer usuário via Gastos e podia excluir Chamados mesmo sem a permissão.
-- Continuam valendo as regras novas, que conferem a empresa E a permissão do perfil.
drop policy if exists "Users can view anexos_os from same company" on public.anexos_os;
drop policy if exists "Users can delete chamados from same company" on public.chamados;
drop policy if exists "Users can insert chamados from same company" on public.chamados;
drop policy if exists "Users can view chamados from same company" on public.chamados;
drop policy if exists "Users can update chamados from same company" on public.chamados;
drop policy if exists "Users can view cronogramas from same company" on public.cronogramas;
drop policy if exists "Users can view gastos from same company" on public.gastos;
drop policy if exists "Admins can manage perfis_acesso" on public.perfis_acesso;
