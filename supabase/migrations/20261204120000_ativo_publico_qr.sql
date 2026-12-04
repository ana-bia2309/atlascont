-- Página pública do equipamento (QR code).
--
-- A página /ativo/:id é aberta pela câmera do celular, normalmente sem login.
-- As regras de segurança das tabelas não deixam um visitante ler "ativos",
-- então a página sempre mostrava "Ativo não encontrado".
--
-- Esta função devolve só o necessário para a etiqueta: identificação, local,
-- status e as últimas O.S./preventivas. Dados internos (nº de série,
-- patrimônio, observações e responsável técnico) só vão para quem está logado
-- na mesma empresa do equipamento. O link usa o id do ativo (UUID), que não dá
-- para adivinhar: só abre quem tem a etiqueta.

create or replace function public.ativo_publico(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_ativo ativos%rowtype;
  v_interno boolean;
  v_bloco text;
  v_os jsonb;
  v_op jsonb;
begin
  select * into v_ativo from ativos where id = p_id;
  if not found then
    return null;
  end if;

  v_interno := auth.uid() is not null
    and exists (select 1 from profiles p where p.user_id = auth.uid() and p.company_id = v_ativo.company_id);

  select nome into v_bloco from blocos where id = v_ativo.bloco_id;

  select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb) into v_os
  from (
    select os.id, os.codigo_os, os.status, os.prazo, os.created_at
    from ordens_servico os
    where (os.ativo_id = p_id
           or os.id in (select v.os_id from os_ativos_vinculados v where v.ativo_id = p_id))
      and coalesce(os.status, '') <> 'Cancelada'
    order by os.created_at desc
    limit 10
  ) x;

  select coalesce(jsonb_agg(y order by y.created_at desc), '[]'::jsonb) into v_op
  from (
    select op.id, op.codigo_op, op.status, op.prazo, op.data_inicio, op.finalizado_em, op.created_at
    from ordens_preventivas op
    where op.ativo_id = p_id and coalesce(op.status, '') <> 'Cancelada'
    order by op.created_at desc
    limit 10
  ) y;

  return jsonb_build_object(
    'ativo', jsonb_build_object(
      'id', v_ativo.id,
      'nome', v_ativo.nome,
      'codigo_identificacao', v_ativo.codigo_identificacao,
      'sistema', v_ativo.sistema,
      'tipo', v_ativo.tipo,
      'grupo_equipamentos', v_ativo.grupo_equipamentos,
      'marca', v_ativo.marca,
      'modelo', v_ativo.modelo,
      'data_instalacao', v_ativo.data_instalacao,
      'bloco_id', v_ativo.bloco_id,
      'andar', v_ativo.andar,
      'sala', v_ativo.sala,
      'grupo_areas', v_ativo.grupo_areas,
      'area_pavimento', v_ativo.area_pavimento,
      'identificacao_ambiente', v_ativo.identificacao_ambiente,
      'status', v_ativo.status,
      'numero_serie', case when v_interno then v_ativo.numero_serie end,
      'patrimonio', case when v_interno then v_ativo.patrimonio end,
      'observacoes', case when v_interno then v_ativo.observacoes end,
      'responsavel_tecnico', case when v_interno then v_ativo.responsavel_tecnico end
    ),
    'interno', v_interno,
    'bloco_nome', v_bloco,
    'os', v_os,
    'op', v_op
  );
end $$;

revoke all on function public.ativo_publico(uuid) from public;
grant execute on function public.ativo_publico(uuid) to anon, authenticated;
