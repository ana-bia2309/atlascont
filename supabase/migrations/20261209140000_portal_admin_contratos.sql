-- Portal: o administrador da empresa também vê a aba "Contrato" (painel do gestor)
-- de todos os contratos ativos da empresa, além de quem foi cadastrado como gestor.

create or replace function public.portal_inicio()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_company uuid := public.get_my_company_id();
  v_me uuid := public.portal_meu_profile_id();
  v_nome text; v_email text; v_cargo text;
  v_ultimo jsonb; v_empresa jsonb; v_blocos jsonb; v_contratos jsonb; v_avisos jsonb; v_dicas jsonb;
begin
  if auth.uid() is null or v_company is null then raise exception 'Faça login novamente.'; end if;
  select nullif(btrim(p.nome), ''), p.email, p.job_title into v_nome, v_email, v_cargo from profiles p where p.id = v_me;
  v_email := coalesce(v_email, (select u.email from auth.users u where u.id = auth.uid()));
  select jsonb_build_object('nome', c.name, 'logo_url', c.logo_url, 'telefone', c.telefone) into v_empresa from companies c where c.id = v_company;
  select jsonb_build_object('bloco_id', c.bloco_id, 'bloco_nome', c.bloco_nome, 'andar', c.andar, 'sala', c.sala,
                            'ramal', c.ramal, 'telefone', c.telefone, 'nome', c.solicitante_nome)
    into v_ultimo
  from chamados c where c.solicitante_id = v_me and v_me is not null order by c.created_at desc limit 1;
  select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'nome', b.nome) order by b.nome), '[]'::jsonb) into v_blocos
  from blocos b where b.company_id = v_company and coalesce(b.status, '') not ilike 'inativ%';
  select coalesce(jsonb_agg(jsonb_build_object('id', ct.id, 'numero', ct.numero, 'cliente_nome', ct.cliente_nome) order by ct.cliente_nome), '[]'::jsonb)
    into v_contratos
  from contratos ct
  where ct.company_id = v_company and ct.ativo
    and (exists (select 1 from contrato_gestores g where g.contrato_id = ct.id and g.profile_id = v_me and v_me is not null)
         or public.has_role(auth.uid(), 'administrador'::app_role));
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', a.id, 'tipo', a.tipo, 'titulo', a.titulo, 'mensagem', a.mensagem, 'inicio', a.inicio, 'fim', a.fim,
      'bloco_id', a.bloco_id, 'bloco_nome', b.nome, 'ativo_nome', at.nome, 'ativo_codigo', at.codigo_identificacao
    ) order by a.inicio), '[]'::jsonb) into v_avisos
  from avisos_predio a
  left join blocos b on b.id = a.bloco_id
  left join ativos at on at.id = a.ativo_id
  where a.company_id = v_company and a.publicado
    and (a.fim is null or a.fim >= now()) and a.inicio <= now() + interval '14 days';
  select coalesce(jsonb_agg(jsonb_build_object('categoria', d.categoria, 'problema', d.problema, 'texto', d.texto) order by d.created_at), '[]'::jsonb)
    into v_dicas
  from portal_dicas d where d.company_id = v_company and d.ativo;
  return jsonb_build_object(
    'nome', coalesce(v_nome, v_ultimo->>'nome', split_part(coalesce(v_email, ''), '@', 1)),
    'email', v_email, 'cargo', v_cargo, 'tem_perfil', v_me is not null,
    'empresa', v_empresa, 'ultimo_local', v_ultimo, 'blocos', v_blocos, 'contratos_gestor', v_contratos,
    'avisos', v_avisos, 'dicas', v_dicas,
    'eh_admin', public.has_role(auth.uid(), 'administrador'::app_role),
    'dicas_padrao', coalesce((select dicas_padrao from portal_config where company_id = v_company), true));
end; $$;
revoke execute on function public.portal_inicio() from public, anon;
grant execute on function public.portal_inicio() to authenticated;
