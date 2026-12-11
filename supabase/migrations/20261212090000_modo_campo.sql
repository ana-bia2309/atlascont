-- Modo campo: o técnico trabalha nas O.S. dele sem internet.
-- O celular guarda um "pacote" com as O.S. abertas e envia as alterações quando o sinal volta.
-- As três funções rodam com as permissões de quem chama (security invoker): as regras de
-- acesso das tabelas continuam valendo exatamente como no resto do sistema.

-- 1) Pacote que o celular guarda: O.S. abertas do técnico + catálogo de materiais
create or replace function public.campo_minhas_os()
returns jsonb
language plpgsql
stable
security invoker
set search_path to 'public'
as $$
declare
  v_perfil record;
  v_ids uuid[];
  v_res jsonb;
begin
  select p.id, p.nome, p.company_id into v_perfil
    from profiles p where p.user_id = auth.uid() limit 1;
  if v_perfil.id is null then
    raise exception 'Perfil não encontrado' using errcode = 'P0001';
  end if;

  -- Mesmas ligações da tela Minhas O.S.: responsável, auxiliar, responsável antigo
  -- e nome dentro do responsável de alguma atividade
  select coalesce(array_agg(distinct s.x), '{}') into v_ids from (
    select r.os_id as x from os_responsaveis r where r.profile_id = v_perfil.id
    union select c.os_id from os_colaboradores c where c.profile_id = v_perfil.id
    union select o.id from ordens_servico o
      where o.responsible_user_id = v_perfil.id and o.company_id = v_perfil.company_id
    union select a.os_id from atividades_os a
      where a.company_id = v_perfil.company_id
        and length(trim(coalesce(v_perfil.nome, ''))) > 0
        and position(lower(trim(v_perfil.nome)) in lower(coalesce(a.responsavel, ''))) > 0
  ) s where s.x is not null;

  with os as (
    select o.*
      from ordens_servico o
     where o.id = any (v_ids)
       and o.company_id = v_perfil.company_id
       and coalesce(o.arquivada, false) = false
       and coalesce(o.origem, '') not in ('Preventiva', 'Chamado')
       and lower(trim(coalesce(o.status, ''))) not in ('concluída', 'concluida', 'cancelada')
     order by o.prazo nulls last, o.created_at desc
     limit 100
  )
  select jsonb_build_object(
    'perfil', jsonb_build_object('id', v_perfil.id, 'nome', v_perfil.nome, 'company_id', v_perfil.company_id),
    'pode_editar', (public.has_permission('painel_os.editar') or public.has_permission('minhas_os.editar')),
    'pode_finalizar', public.has_permission('painel_os.editar'),
    'gerado_em', now(),
    'ordens', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', os.id,
        'codigo_os', os.codigo_os,
        'titulo', os.titulo,
        'descricao', os.descricao,
        'observacoes', os.observacoes,
        'status', os.status,
        'prioridade', os.prioridade,
        'prazo', os.prazo,
        'orcamento_status', os.orcamento_status,
        'sou_responsavel', (os.responsible_user_id = v_perfil.id),
        'local', nullif(concat_ws(' · ', b.nome, nullif(trim(os.andar), ''), nullif(trim(os.sala), '')), ''),
        'equipamento', coalesce(at.nome, nullif(trim(os.equipamentos), '')),
        'exige_fotos', exists (
          select 1 from os_campos_config cc
           where cc.company_id = os.company_id and cc.campo = 'fotos_antes_depois' and cc.obrigatorio),
        'fotos', jsonb_build_object(
          'antes', (select count(*) from os_photos f where f.os_id = os.id and f.momento = 'antes'),
          'depois', (select count(*) from os_photos f where f.os_id = os.id and f.momento = 'depois'),
          'total', (select count(*) from os_photos f where f.os_id = os.id)),
        'atividades', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', a.id,
            'nome', a.nome,
            'status', a.status,
            'responsavel', a.responsavel,
            'timer_status', a.timer_status,
            'timer_total_seconds', coalesce(a.timer_total_seconds, 0),
            'timer_started_at', a.timer_started_at,
            'data_inicio', a.data_inicio,
            'data_termino', a.data_termino
          ) order by a.data_inicio nulls last, a.nome)
          from atividades_os a where a.os_id = os.id), '[]'::jsonb),
        'materiais', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', m.id, 'nome_material', m.nome_material, 'quantidade', m.quantidade, 'unidade', m.unidade
          ) order by m.created_at)
          from materiais_os m where m.os_id = os.id), '[]'::jsonb),
        'comentarios', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', c.id, 'texto', c.texto, 'autor_nome', c.autor_nome, 'created_at', c.created_at
          ) order by c.created_at)
          from (select * from comentarios_os c0
                 where c0.os_id = os.id and c0.deleted_at is null
                 order by c0.created_at desc limit 15) c), '[]'::jsonb)
      ) order by os.prazo nulls last, os.created_at desc)
      from os
      left join blocos b on b.id = os.bloco_id
      left join ativos at on at.id = os.ativo_id
    ), '[]'::jsonb),
    'catalogo', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', mt.id, 'codigo', mt.codigo, 'descricao', mt.descricao, 'unidade', mt.unidade,
        'valor_unitario', mt.valor_unitario, 'categoria', mt.categoria
      ) order by mt.descricao)
      from (select * from materiais m2
             where m2.company_id = v_perfil.company_id and m2.status = 'ativo'
             order by m2.descricao limit 3000) mt
    ), '[]'::jsonb)
  ) into v_res;

  return v_res;
end;
$$;

revoke all on function public.campo_minhas_os() from public, anon;
grant execute on function public.campo_minhas_os() to authenticated;

-- 2) Cronômetro da atividade com a hora em que o técnico apertou o botão.
--    Repetir o mesmo pedido não duplica nada (ex.: pausar o que já está pausado não faz nada).
create or replace function public.campo_cronometro(p_atividade uuid, p_acao text, p_quando timestamptz)
returns jsonb
language plpgsql
security invoker
set search_path to 'public'
as $$
declare
  a record;
  v_perfil uuid;
  v_quando timestamptz := least(coalesce(p_quando, now()), now());
  v_seg integer := 0;
begin
  if p_acao not in ('iniciar', 'pausar', 'concluir') then
    return jsonb_build_object('ok', false, 'mensagem', 'Ação desconhecida');
  end if;
  select id into v_perfil from profiles where user_id = auth.uid() limit 1;
  select * into a from atividades_os where id = p_atividade;
  if a.id is null then
    return jsonb_build_object('ok', false, 'mensagem', 'Atividade não encontrada (pode ter sido apagada)');
  end if;

  -- Tempo da sessão que estava correndo (se estava)
  if a.timer_status = 'running' and a.timer_started_at is not null then
    v_seg := greatest(0, floor(extract(epoch from (v_quando - a.timer_started_at))))::integer;
  end if;

  if p_acao = 'iniciar' then
    if a.timer_status in ('running', 'stopped') then
      return jsonb_build_object('ok', true, 'ignorado', true);
    end if;
    update ordens_servico set time_tracking_mode = 'atividades' where id = a.os_id;
    if a.timer_status = 'paused' then
      update atividades_os
         set timer_status = 'running', timer_started_at = v_quando, timer_paused_at = null
       where id = a.id;
    else
      update atividades_os
         set timer_status = 'running', timer_started_at = v_quando, timer_paused_at = null,
             timer_user_id = v_perfil, status = 'Em andamento'
       where id = a.id;
      update ordens_servico set status = 'Em execução' where id = a.os_id;
    end if;
    return jsonb_build_object('ok', true);
  end if;

  -- pausar ou concluir: registra a sessão em horas trabalhadas
  if v_seg > 0 then
    insert into horas_atividade (tipo, atividade_id, os_id, user_id, company_id, data_registro,
                                 hora_inicio, hora_fim, total_minutos, descricao, origem)
    values ('Corretiva', a.id, a.os_id, v_perfil, a.company_id,
            (a.timer_started_at at time zone 'UTC')::date,
            (a.timer_started_at at time zone 'UTC')::time(0),
            (v_quando at time zone 'UTC')::time(0),
            greatest(1, ceil(v_seg / 60.0))::integer,
            'Sessão automática do cronômetro (Modo campo)', 'cronometro');
  end if;

  if p_acao = 'pausar' then
    if coalesce(a.timer_status, '') <> 'running' then
      return jsonb_build_object('ok', true, 'ignorado', true);
    end if;
    update atividades_os
       set timer_status = 'paused',
           timer_total_seconds = coalesce(timer_total_seconds, 0) + v_seg,
           timer_paused_at = v_quando, timer_started_at = null
     where id = a.id;
    return jsonb_build_object('ok', true);
  end if;

  -- concluir
  if a.timer_status = 'stopped' then
    return jsonb_build_object('ok', true, 'ignorado', true);
  end if;
  update atividades_os
     set timer_status = 'stopped',
         timer_total_seconds = coalesce(timer_total_seconds, 0) + v_seg,
         timer_started_at = null, timer_paused_at = v_quando,
         timer_user_id = v_perfil, status = 'Concluído'
   where id = a.id;
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.campo_cronometro(uuid, text, timestamptz) from public, anon;
grant execute on function public.campo_cronometro(uuid, text, timestamptz) to authenticated;

-- 3) Finalizar a O.S. com as mesmas regras da tela de O.S.
create or replace function public.finalizar_os_campo(p_os uuid, p_quando timestamptz, p_data date default null)
returns jsonb
language plpgsql
security invoker
set search_path to 'public'
as $$
declare
  v_perfil record;
  o record;
  m record;
  v_quando timestamptz := least(coalesce(p_quando, now()), now());
  v_data date;
  v_disp numeric;
  v_emp numeric;
  v_rows integer;
  v_cod text;
begin
  select p.id, p.nome, p.company_id into v_perfil from profiles p where p.user_id = auth.uid() limit 1;
  if v_perfil.id is null then
    return jsonb_build_object('ok', false, 'mensagem', 'Perfil não encontrado');
  end if;
  if not public.has_permission('painel_os.editar') then
    return jsonb_build_object('ok', false, 'mensagem', 'Você não tem permissão para finalizar O.S. Peça ao administrador.');
  end if;

  select * into o from ordens_servico where id = p_os and company_id = v_perfil.company_id;
  if o.id is null then
    return jsonb_build_object('ok', false, 'mensagem', 'O.S. não encontrada');
  end if;
  v_cod := coalesce(o.codigo_os, o.id::text);

  if lower(trim(coalesce(o.status, ''))) in ('concluída', 'concluida') then
    return jsonb_build_object('ok', true, 'ignorado', true, 'mensagem', 'A O.S. ' || v_cod || ' já estava concluída');
  end if;
  if lower(trim(coalesce(o.status, ''))) = 'cancelada' then
    return jsonb_build_object('ok', false, 'mensagem', 'A O.S. ' || v_cod || ' foi cancelada');
  end if;

  -- Orçamento
  if exists (select 1 from materiais_os mo where mo.os_id = o.id) and o.orcamento_status is null then
    return jsonb_build_object('ok', false, 'mensagem', 'Esta O.S. possui materiais mas o orçamento ainda não foi enviado para aprovação.');
  end if;
  if o.orcamento_status = 'pendente' then
    return jsonb_build_object('ok', false, 'mensagem', 'O orçamento está aguardando aprovação. Aguarde antes de finalizar.');
  end if;
  if o.orcamento_status = 'reprovado' then
    return jsonb_build_object('ok', false, 'mensagem', 'O orçamento foi reprovado. Revise os materiais e reenvie para aprovação.');
  end if;

  -- Estoque (só para quem usa o Almoxarifado; serviços não têm estoque físico)
  if public.empresa_tem_modulo(o.company_id, 'almoxarifado') then
    for m in
      select mo.nome_material, mo.quantidade, mo.material_id
        from materiais_os mo
        left join materiais mt on mt.id = mo.material_id
       where mo.os_id = o.id and mo.material_id is not null
         and coalesce(mt.categoria, '') <> 'Serviço'
    loop
      select coalesce(sum(e.quantidade_disponivel), 0) into v_disp
        from estoque e where e.material_id = m.material_id and e.company_id = o.company_id;
      select coalesce(sum(mo2.quantidade), 0) into v_emp
        from materiais_os mo2
        join ordens_servico x on x.id = mo2.os_id
       where mo2.material_id = m.material_id and mo2.os_id <> o.id
         and x.company_id = o.company_id and x.orcamento_status = 'aprovado'
         and lower(trim(coalesce(x.status, ''))) not in ('concluída', 'concluida', 'cancelada');
      if coalesce(m.quantidade, 0) > v_disp - v_emp then
        return jsonb_build_object('ok', false, 'mensagem',
          format('O material ''%s'' está com estoque insuficiente (disponível: %s, necessário: %s). Regularize o estoque antes de prosseguir.',
                 m.nome_material, trim(to_char(v_disp - v_emp, 'FM999999990.###')), trim(to_char(m.quantidade, 'FM999999990.###'))));
      end if;
    end loop;
  end if;

  v_data := coalesce(p_data, (v_quando at time zone 'America/Sao_Paulo')::date);
  begin
    update ordens_servico
       set status = 'Concluída', data_termino = v_data,
           finalizado_por = v_perfil.id, finalizado_em = v_quando
     where id = o.id and company_id = v_perfil.company_id;
    get diagnostics v_rows = row_count;
  exception when others then
    -- Ex.: empresa exige fotos de "antes" e "depois"
    return jsonb_build_object('ok', false, 'mensagem', sqlerrm);
  end;
  if v_rows = 0 then
    return jsonb_build_object('ok', false, 'mensagem', 'Você não tem permissão para finalizar esta O.S.');
  end if;

  begin
    insert into historico_os (ordem_servico_id, company_id, acao, detalhes, usuario_id, usuario_nome, old_value, new_value)
    values (o.id, o.company_id, 'Finalização', 'Finalizou O.S. ' || v_cod || ' (Modo campo)',
            v_perfil.id, v_perfil.nome,
            jsonb_build_object('status', o.status, 'data_termino', o.data_termino),
            jsonb_build_object('status', 'Concluída', 'data_termino', v_data));
  exception when others then
    null; -- o histórico nunca impede a finalização
  end;

  begin
    insert into activity_logs (user_id, user_name, company_id, action_type, module, description, device)
    values (auth.uid(), v_perfil.nome, o.company_id, 'finalizacao', 'Ordens de Serviço',
            'Finalizou O.S. ' || v_cod || ' (Modo campo)', 'Modo campo');
  exception when others then
    null; -- o registro de atividade nunca impede a finalização
  end;

  return jsonb_build_object('ok', true, 'mensagem', 'O.S. ' || v_cod || ' finalizada');
end;
$$;

revoke all on function public.finalizar_os_campo(uuid, timestamptz, date) from public, anon;
grant execute on function public.finalizar_os_campo(uuid, timestamptz, date) to authenticated;
