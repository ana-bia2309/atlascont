-- Pedido de orçamento: endereço completo (CEP, rua, número, bairro, cidade, UF),
-- tipo de imóvel, forma de contato preferida, melhor período para a visita e prazo desejado.
-- O campo "endereco" continua existindo com o endereço montado em uma linha.

alter table public.pedidos_orcamento
  add column if not exists tipo_pessoa text check (tipo_pessoa in ('fisica', 'juridica')),
  add column if not exists cep text,
  add column if not exists logradouro text,
  add column if not exists numero text,
  add column if not exists complemento text,
  add column if not exists bairro text,
  add column if not exists cidade text,
  add column if not exists uf text,
  add column if not exists tipo_imovel text,
  add column if not exists contato_preferido text check (contato_preferido in ('whatsapp', 'ligacao', 'email')),
  add column if not exists periodo_visita text[] not null default '{}',
  add column if not exists prazo_desejado date;

-- Nova versão do envio: recebe os dados num objeto (mais fácil de crescer depois)
create or replace function public.enviar_pedido_orcamento_v2(p_token text, p_dados jsonb, p_fotos text[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_company uuid;
  v_codigo text;
  v_id uuid;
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
  select id into v_company from companies where pedido_orcamento_token = p_token and coalesce(is_active, true);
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
  returning id into v_id;

  insert into email_fila (company_id, tipo, referencia, dados) values
    (v_company, 'pedido_orcamento', v_id::text, jsonb_build_object('codigo', v_codigo, 'nome', v_nome, 'empresa', d->>'empresa',
      'email', v_email, 'telefone', v_tel, 'endereco', v_endereco, 'tipo', d->>'tipo', 'urgencia', v_urg,
      'tipo_imovel', d->>'tipo_imovel', 'descricao', left(v_desc, 600))),
    (v_company, 'pedido_orcamento_cliente', v_id::text, jsonb_build_object('para', v_email, 'codigo', v_codigo, 'nome', v_nome,
      'descricao', left(v_desc, 600)))
  on conflict do nothing;

  return jsonb_build_object('codigo', v_codigo);
end; $$;
revoke execute on function public.enviar_pedido_orcamento_v2(text, jsonb, text[]) from public;
grant execute on function public.enviar_pedido_orcamento_v2(text, jsonb, text[]) to anon, authenticated;
