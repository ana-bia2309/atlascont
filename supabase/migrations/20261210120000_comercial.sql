-- Menu "Comercial" (pacote próprio): pedidos de orçamento, orçamentos enviados e clientes.
-- - Novo módulo "comercial" por empresa. APA e Demonstração já ligadas; o plano "Completo" também.
-- - Permissões próprias: pedidos_orcamento.(visualizar|atender|gerenciar_link),
--   orcamentos_enviados.visualizar, clientes.(visualizar|exportar). Administrador tem todas.
-- - Com o módulo desligado, o link público de pedido de orçamento para de funcionar.

update public.companies
   set modulos_habilitados = array_append(modulos_habilitados, 'comercial')
 where modulos_habilitados is not null and not ('comercial' = any (modulos_habilitados))
   and name in ('APA Refrigeração e Climatização', 'Demonstração Atlas');

update public.planos_modulos
   set modulos = array_append(modulos, 'comercial')
 where nome = 'Completo' and not ('comercial' = any (modulos));

create or replace function public.empresa_tem_modulo(p_company uuid, p_modulo text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select c.modulos_habilitados is null or p_modulo = any (c.modulos_habilitados)
                   from companies c where c.id = p_company), false);
$$;
revoke execute on function public.empresa_tem_modulo(uuid, text) from public, anon;
grant execute on function public.empresa_tem_modulo(uuid, text) to authenticated;

-- Quem vê e quem atende os pedidos
drop policy if exists pedidos_orcamento_ler on public.pedidos_orcamento;
create policy pedidos_orcamento_ler on public.pedidos_orcamento for select to authenticated
  using (company_id = public.get_my_company_id()
         and public.empresa_tem_modulo(company_id, 'comercial')
         and (public.has_permission('pedidos_orcamento.visualizar') or public.has_permission('clientes.visualizar')));
drop policy if exists pedidos_orcamento_alterar on public.pedidos_orcamento;
create policy pedidos_orcamento_alterar on public.pedidos_orcamento for update to authenticated
  using (company_id = public.get_my_company_id()
         and public.empresa_tem_modulo(company_id, 'comercial')
         and public.has_permission('pedidos_orcamento.atender'))
  with check (company_id = public.get_my_company_id());

drop policy if exists pedidos_orcamento_fotos_ler on storage.objects;
create policy pedidos_orcamento_fotos_ler on storage.objects for select to authenticated
  using (bucket_id = 'chamados-fotos' and exists (
    select 1 from public.pedidos_orcamento p
    where p.company_id = public.get_my_company_id() and storage.objects.name = any (p.fotos)
      and public.has_permission('pedidos_orcamento.visualizar')));

create or replace function public.gerar_link_pedido_orcamento(p_trocar boolean default false)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_company uuid := public.get_my_company_id();
  v_token text;
begin
  if v_company is null then raise exception 'Faça login novamente.'; end if;
  if not public.empresa_tem_modulo(v_company, 'comercial') then raise exception 'O módulo Comercial não está liberado para esta empresa.'; end if;
  if not public.has_permission('pedidos_orcamento.gerenciar_link') then raise exception 'Sem permissão para gerenciar o link.'; end if;
  select pedido_orcamento_token into v_token from companies where id = v_company;
  if v_token is null or p_trocar then
    v_token := encode(extensions.gen_random_bytes(12), 'hex');
    update companies set pedido_orcamento_token = v_token where id = v_company;
  end if;
  return v_token;
end; $$;

-- Página pública: só funciona com o módulo ligado
create or replace function public.pedido_orcamento_empresa(p_token text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('nome', c.name, 'logo_url', c.logo_url, 'telefone', c.telefone)
  from companies c
  where p_token ~ '^[0-9a-f]{24}$' and c.pedido_orcamento_token = p_token and coalesce(c.is_active, true)
    and (c.modulos_habilitados is null or 'comercial' = any (c.modulos_habilitados));
$$;

-- Envio: confere o módulo antes de tudo (o resto da função continua igual)
create or replace function public.pedido_orcamento_empresa_ativa(p_token text)
returns uuid language sql stable security definer set search_path = public as $$
  select c.id from companies c
  where p_token ~ '^[0-9a-f]{24}$' and c.pedido_orcamento_token = p_token and coalesce(c.is_active, true)
    and (c.modulos_habilitados is null or 'comercial' = any (c.modulos_habilitados));
$$;
revoke execute on function public.pedido_orcamento_empresa_ativa(text) from public, anon, authenticated;

create or replace function public.enviar_pedido_orcamento_v2(p_token text, p_dados jsonb, p_fotos text[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_company uuid;
  v_codigo text;
  v_id uuid;
  v_acomp text;
  d jsonb := coalesce(p_dados, '{}'::jsonb);
  v_nome text := btrim(coalesce(d->>'nome', ''));
  v_email text := lower(btrim(coalesce(d->>'email', '')));
  v_tel text := btrim(coalesce(d->>'telefone', ''));
  v_cep text := regexp_replace(coalesce(d->>'cep', ''), '\D', '', 'g');
  v_rua text := btrim(coalesce(d->>'logradouro', ''));
  v_num text := btrim(coalesce(d->>'numero', ''));
  v_compl text := nullif(btrim(coalesce(d->>'complemento', '')), '');
  v_bairro text := btrim(coalesce(d->>'bairro', ''));
  v_cidade text := btrim(coalesce(d->>'cidade', ''));
  v_uf text := upper(btrim(coalesce(d->>'uf', '')));
  v_desc text := btrim(coalesce(d->>'descricao', ''));
  v_urg text := coalesce(nullif(d->>'urgencia', ''), 'normal');
  v_pessoa text := nullif(d->>'tipo_pessoa', '');
  v_contato text := nullif(d->>'contato_preferido', '');
  v_periodos text[] := coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(d->'periodo_visita', '[]'::jsonb)) x
                                 where x in ('manha', 'tarde', 'sabado')), '{}');
  v_prazo date;
  v_endereco text;
  v_fotos text[] := coalesce(p_fotos, '{}');
  f text;
begin
  if p_token !~ '^[0-9a-f]{24}$' then raise exception 'Link inválido.'; end if;
  v_company := public.pedido_orcamento_empresa_ativa(p_token);
  if v_company is null then raise exception 'Este link não está mais ativo. Fale com a empresa.'; end if;

  if length(v_nome) < 2 or length(v_nome) > 120 then raise exception 'Informe o seu nome.'; end if;
  if v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' or length(v_email) > 200 then raise exception 'Informe um e-mail válido.'; end if;
  if length(regexp_replace(v_tel, '\D', '', 'g')) not between 10 and 13 then raise exception 'Informe um telefone com DDD.'; end if;
  if length(v_cep) <> 8 then raise exception 'Informe o CEP com 8 números.'; end if;
  if length(v_rua) < 3 or length(v_rua) > 200 then raise exception 'Informe a rua do endereço.'; end if;
  if v_num = '' or length(v_num) > 20 then raise exception 'Informe o número (ou marque "sem número").'; end if;
  if length(v_bairro) < 2 or length(v_bairro) > 120 then raise exception 'Informe o bairro.'; end if;
  if length(v_cidade) < 2 or length(v_cidade) > 120 then raise exception 'Informe a cidade.'; end if;
  if v_uf !~ '^[A-Z]{2}$' then raise exception 'Informe a UF (ex.: DF).'; end if;
  if length(coalesce(v_compl, '')) > 120 then raise exception 'Complemento muito longo.'; end if;
  if length(v_desc) < 10 then raise exception 'Conte com um pouco mais de detalhe o que você precisa.'; end if;
  if length(v_desc) > 3000 then raise exception 'Descrição muito longa (máximo de 3.000 caracteres).'; end if;
  if v_urg not in ('sem_pressa', 'normal', 'urgente') then raise exception 'Urgência inválida.'; end if;
  if v_pessoa is not null and v_pessoa not in ('fisica', 'juridica') then raise exception 'Tipo de pessoa inválido.'; end if;
  if v_contato is not null and v_contato not in ('whatsapp', 'ligacao', 'email') then raise exception 'Forma de contato inválida.'; end if;
  begin
    v_prazo := nullif(d->>'prazo_desejado', '')::date;
  exception when others then raise exception 'Data desejada inválida.';
  end;
  if v_prazo is not null and (v_prazo < current_date or v_prazo > current_date + 730) then raise exception 'Data desejada inválida.'; end if;
  if array_length(v_fotos, 1) > 5 then raise exception 'Envie no máximo 5 fotos.'; end if;
  foreach f in array v_fotos loop
    if f !~ '^publico/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$' then raise exception 'Foto inválida.'; end if;
  end loop;

  if (select count(*) from pedidos_orcamento where company_id = v_company and created_at > now() - interval '1 hour') >= 30
     or (select count(*) from pedidos_orcamento where company_id = v_company and email = v_email and created_at > now() - interval '1 hour') >= 3 then
    raise exception 'Recebemos muitos pedidos agora. Tente de novo mais tarde ou fale com a empresa por telefone.';
  end if;

  v_endereco := concat_ws(', ', v_rua, v_num, v_compl) || ' — ' || v_bairro || ', ' || v_cidade || '/' || v_uf
                || ' — CEP ' || substr(v_cep, 1, 5) || '-' || substr(v_cep, 6, 3);

  perform pg_advisory_xact_lock(hashtext('pedido_orcamento:' || v_company::text));
  select 'PO-' || lpad((coalesce(max(nullif(regexp_replace(codigo, '\D', '', 'g'), '')::int), 0) + 1)::text, 4, '0')
    into v_codigo from pedidos_orcamento where company_id = v_company;

  insert into pedidos_orcamento (company_id, codigo, nome, tipo_pessoa, empresa_cliente, documento, email, telefone,
      endereco, cep, logradouro, numero, complemento, bairro, cidade, uf, tipo_imovel,
      tipo_servico, urgencia, descricao, fotos, contato_preferido, periodo_visita, prazo_desejado)
  values (v_company, v_codigo, v_nome, v_pessoa, nullif(left(btrim(coalesce(d->>'empresa', '')), 150), ''),
      nullif(left(btrim(coalesce(d->>'documento', '')), 30), ''), v_email, v_tel,
      v_endereco, v_cep, v_rua, v_num, v_compl, v_bairro, v_cidade, v_uf, nullif(left(btrim(coalesce(d->>'tipo_imovel', '')), 40), ''),
      nullif(left(btrim(coalesce(d->>'tipo', '')), 60), ''), v_urg, v_desc, v_fotos, v_contato, v_periodos, v_prazo)
  returning id, acompanhamento_token into v_id, v_acomp;

  insert into email_fila (company_id, tipo, referencia, dados) values
    (v_company, 'pedido_orcamento', v_id::text, jsonb_build_object('codigo', v_codigo, 'nome', v_nome, 'empresa', d->>'empresa',
      'email', v_email, 'telefone', v_tel, 'endereco', v_endereco, 'tipo', d->>'tipo', 'urgencia', v_urg,
      'tipo_imovel', d->>'tipo_imovel', 'descricao', left(v_desc, 600))),
    (v_company, 'pedido_orcamento_cliente', v_id::text, jsonb_build_object('para', v_email, 'codigo', v_codigo, 'nome', v_nome,
      'descricao', left(v_desc, 600), 'acompanhar', '/acompanhar-pedido/' || v_acomp))
  on conflict do nothing;

  return jsonb_build_object('codigo', v_codigo, 'acompanhamento', v_acomp);
end; $$;
revoke execute on function public.enviar_pedido_orcamento_v2(text, jsonb, text[]) from public;
grant execute on function public.enviar_pedido_orcamento_v2(text, jsonb, text[]) to anon, authenticated;

-- Versão antiga do envio (antes do endereço completo): não é mais usada pelo site
create or replace function public.enviar_pedido_orcamento(
  p_token text, p_nome text, p_empresa text, p_documento text, p_email text, p_telefone text,
  p_endereco text, p_tipo text, p_urgencia text, p_descricao text, p_fotos text[]
) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  raise exception 'Atualize a página e tente de novo.';
end; $$;
