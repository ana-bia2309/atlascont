-- Proteção dos pacotes no banco de dados.
--
-- Hoje o bloqueio de módulos vale na tela. Isto acrescenta uma camada no banco:
-- uma empresa sem o módulo contratado não consegue ler nem gravar esses dados
-- nem chamando a API diretamente.
--
-- As regras são RESTRITIVAS: somam-se às regras que já existem (que continuam
-- valendo) e só podem negar acesso, nunca liberar. Empresa sem restrição
-- (modulos_habilitados nulo) e o super admin não são afetados.
--
-- Só os módulos Gestão Financeira e Almoxarifado (estoque/compras) são protegidos
-- aqui. Ordens de Serviço e Cadastros (unidades, ativos) não, porque as telas de
-- O.S. dependem dessas tabelas — bloqueá-las quebraria o próprio sistema.

create or replace function public.modulo_liberado(p_company_id uuid, p_modulo text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(auth.email(), '') = 'anafranca00@icloud.com'
      or p_company_id is null
      or coalesce(
           (select c.modulos_habilitados is null or p_modulo = any(c.modulos_habilitados)
            from companies c where c.id = p_company_id),
           true);
$$;

grant execute on function public.modulo_liberado(uuid, text) to authenticated;

-- Gestão Financeira
drop policy if exists modulo_financeiro_gastos on public.gastos;
create policy modulo_financeiro_gastos on public.gastos
  as restrictive for all to authenticated
  using (public.modulo_liberado(company_id, 'financeiro'))
  with check (public.modulo_liberado(company_id, 'financeiro'));

drop policy if exists modulo_financeiro_tipos_gasto on public.tipos_gasto;
create policy modulo_financeiro_tipos_gasto on public.tipos_gasto
  as restrictive for all to authenticated
  using (public.modulo_liberado(company_id, 'financeiro'))
  with check (public.modulo_liberado(company_id, 'financeiro'));

drop policy if exists modulo_financeiro_boletos on public.boletos;
create policy modulo_financeiro_boletos on public.boletos
  as restrictive for all to authenticated
  using (public.modulo_liberado(company_id, 'financeiro'))
  with check (public.modulo_liberado(company_id, 'financeiro'));

-- Almoxarifado (estoque e compras; o cadastro de materiais continua liberado
-- porque é usado no orçamento das O.S.)
drop policy if exists modulo_almoxarifado_estoque on public.estoque;
create policy modulo_almoxarifado_estoque on public.estoque
  as restrictive for all to authenticated
  using (public.modulo_liberado(company_id, 'almoxarifado'))
  with check (public.modulo_liberado(company_id, 'almoxarifado'));

drop policy if exists modulo_almoxarifado_estoque_mov on public.estoque_movimentacoes;
create policy modulo_almoxarifado_estoque_mov on public.estoque_movimentacoes
  as restrictive for all to authenticated
  using (public.modulo_liberado(company_id, 'almoxarifado'))
  with check (public.modulo_liberado(company_id, 'almoxarifado'));

drop policy if exists modulo_almoxarifado_pedidos on public.pedidos_compra;
create policy modulo_almoxarifado_pedidos on public.pedidos_compra
  as restrictive for all to authenticated
  using (public.modulo_liberado(company_id, 'almoxarifado'))
  with check (public.modulo_liberado(company_id, 'almoxarifado'));
