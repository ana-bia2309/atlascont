-- Baixa automática de estoque ao concluir uma O.S. (e estorno ao reabrir/cancelar).
--
-- Regra: enquanto a O.S. estiver "Concluída", o material lançado nela deve estar
-- baixado do estoque (saída). Em qualquer outro status, nada fica baixado.
-- A função compara o que já foi baixado para a O.S. com o que deveria estar e
-- registra só a diferença — então pode rodar várias vezes sem duplicar nada.
-- Vale para qualquer caminho: web, app mobile, mudança em lote, arquivamento,
-- e também quando o material de uma O.S. já concluída é editado.

create or replace function public.resync_estoque_os(p_os_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_os record;
  v_concluida boolean;
  r record;
  v_net numeric;
  v_alvo numeric;
  v_delta numeric;
  v_est_id uuid;
begin
  if p_os_id is null then return; end if;

  select id, company_id, status, codigo_os into v_os
  from ordens_servico where id = p_os_id;
  if not found then return; end if;

  -- Empresa que não contratou o Almoxarifado não controla estoque
  if exists (select 1 from companies c where c.id = v_os.company_id
             and c.modulos_habilitados is not null
             and not ('almoxarifado' = any(c.modulos_habilitados))) then
    return;
  end if;

  v_concluida := lower(trim(coalesce(v_os.status, ''))) in ('concluída', 'concluida');

  for r in
    select x.material_id, sum(x.qtd) as qtd
    from (
      select mo.material_id, coalesce(mo.quantidade, 0)::numeric as qtd
      from materiais_os mo
      join materiais m on m.id = mo.material_id
      where mo.os_id = p_os_id and coalesce(m.categoria, '') <> 'Serviço'
      union all
      -- materiais que já tiveram baixa mas foram removidos da O.S. (para estornar)
      select em.material_id, 0
      from estoque_movimentacoes em
      where em.os_id = p_os_id and em.tipo in ('saida', 'entrada')
    ) x
    where x.material_id is not null
    group by x.material_id
  loop
    select coalesce(sum(case when tipo = 'saida' then quantidade
                             when tipo = 'entrada' then -quantidade else 0 end), 0)
      into v_net
    from estoque_movimentacoes
    where os_id = p_os_id and material_id = r.material_id and tipo in ('saida', 'entrada');

    v_alvo := case when v_concluida then r.qtd else 0 end;
    v_delta := v_alvo - v_net;
    if v_delta = 0 then continue; end if;

    insert into estoque_movimentacoes
      (material_id, company_id, tipo, quantidade, data_movimentacao, observacoes, os_id, created_by)
    values
      (r.material_id, v_os.company_id,
       case when v_delta > 0 then 'saida' else 'entrada' end,
       abs(v_delta), current_date,
       case when v_delta > 0 then 'Baixa automática — O.S. ' else 'Estorno automático — O.S. ' end
         || coalesce(v_os.codigo_os, ''),
       p_os_id, auth.uid());

    select id into v_est_id from estoque
    where material_id = r.material_id and company_id = v_os.company_id
    limit 1;

    if v_est_id is null then
      insert into estoque (material_id, company_id, quantidade_disponivel)
      values (r.material_id, v_os.company_id, -v_delta);
    else
      update estoque
      set quantidade_disponivel = quantidade_disponivel - v_delta, updated_at = now()
      where id = v_est_id;
    end if;
  end loop;
end $$;

create or replace function public.trg_resync_estoque_os()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_table_name = 'ordens_servico' then
    if new.status is distinct from old.status then
      perform public.resync_estoque_os(new.id);
    end if;
    return new;
  end if;

  -- materiais_os
  if tg_op = 'DELETE' then
    perform public.resync_estoque_os(old.os_id);
    return old;
  end if;
  perform public.resync_estoque_os(new.os_id);
  if tg_op = 'UPDATE' and new.os_id is distinct from old.os_id then
    perform public.resync_estoque_os(old.os_id);
  end if;
  return new;
end $$;

drop trigger if exists trg_estoque_os_status on public.ordens_servico;
create trigger trg_estoque_os_status
  after update of status on public.ordens_servico
  for each row execute function public.trg_resync_estoque_os();

drop trigger if exists trg_estoque_materiais_os on public.materiais_os;
create trigger trg_estoque_materiais_os
  after insert or update or delete on public.materiais_os
  for each row execute function public.trg_resync_estoque_os();

-- O.S. que já estavam concluídas antes desta mudança: registra a saída só como
-- histórico, SEM mexer no saldo (o saldo real será corrigido pela contagem física
-- na tela "Ajuste de inventário"). Assim elas deixam de contar como empenhadas e
-- não são baixadas de novo se alguém editar o material depois.
insert into estoque_movimentacoes
  (material_id, company_id, tipo, quantidade, data_movimentacao, observacoes, os_id)
select mo.material_id, os.company_id, 'saida', sum(mo.quantidade),
       coalesce(os.data_termino, current_date),
       'Registro histórico (sem alterar saldo) — O.S. ' || coalesce(os.codigo_os, ''),
       os.id
from ordens_servico os
join materiais_os mo on mo.os_id = os.id
join materiais m on m.id = mo.material_id
where lower(trim(coalesce(os.status, ''))) in ('concluída', 'concluida')
  and coalesce(m.categoria, '') <> 'Serviço'
  and not exists (
    select 1 from estoque_movimentacoes em
    where em.os_id = os.id and em.material_id = mo.material_id
  )
group by mo.material_id, os.company_id, os.id, os.codigo_os, os.data_termino
having sum(mo.quantidade) > 0;
