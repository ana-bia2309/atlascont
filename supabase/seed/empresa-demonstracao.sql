-- Empresa de demonstração ("Demonstração Atlas") com dados fictícios.
-- JÁ FOI EXECUTADO em 04/12/2026. Guardado só como referência:
-- para recriar, primeiro exclua a empresa "Demonstração Atlas" e o usuário demo@atlascontrol.systems.

do $$
declare
  cid uuid := gen_random_uuid();
  uid uuid := gen_random_uuid();
  pid uuid;
  t_clima uuid; t_eletr uuid; t_hidr uuid; t_pred uuid; fisc uuid; gest uuid;
  b uuid[] := '{}';
  v_id uuid; v_id2 uuid;
  r record;
  i int; j int; n int;
  d_criada timestamptz; d_fim timestamptz; v_prazo date; v_status text; v_prio text; v_origem text; v_tec uuid;
  v_dias numeric; v_tipo text; v_titulo text; v_ativo record; v_codigo text;
  mats uuid[] := '{}';
  os_concluidas uuid[] := '{}';
  os_chamado uuid[] := '{}';
  tg uuid[] := '{}';
  plano uuid; op uuid;
  titulos_clima text[] := array['Ar-condicionado não está gelando','Vazamento de água na evaporadora','Ruído anormal na condensadora','Limpeza e higienização do equipamento','Troca de capacitor do compressor','Recarga de gás refrigerante','Controle remoto sem resposta','Dreno entupido'];
  titulos_eletr text[] := array['Disjuntor desarmando com frequência','Tomadas sem energia na sala','Troca de lâmpadas queimadas','Reaperto de conexões do quadro','Iluminação de emergência com falha','Instalação de novo ponto elétrico','Aquecimento em barramento do quadro','Teste de gerador com falha na partida'];
  titulos_hidr text[] := array['Vazamento na prumada','Bomba de recalque desligando sozinha','Torneira com vazamento no banheiro','Descarga com defeito','Baixa pressão de água no andar','Limpeza de caixa de gordura','Registro com vazamento','Infiltração no teto do banheiro'];
  titulos_pred text[] := array['Porta de vidro desalinhada','Pintura de parede danificada','Troca de forro danificado','Fechadura emperrada','Reparo em piso solto','Elevador parando fora do nível','Interfone sem áudio','Portão da garagem travando'];
  locais text[] := array['Térreo','1º andar','2º andar','3º andar','5º andar','8º andar','Subsolo','Cobertura'];
  salas text[] := array['Recepção','Sala de reuniões','Copa','Banheiro masculino','Banheiro feminino','Escritório 201','Escritório 305','Auditório','Casa de máquinas','Garagem'];
  solicitantes text[] := array['Juliana Rocha','Pedro Martins','Camila Duarte','Bruno Teixeira','Larissa Costa','Thiago Nunes'];
begin
  perform setseed(0.4242);

  -- ── Login de demonstração ────────────────────────────────────────────────
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token,
    email_change_token_new, email_change, email_change_token_current, phone_change, phone_change_token,
    reauthentication_token, is_sso_user, is_anonymous)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', 'demo@atlascontrol.systems',
    extensions.crypt('Demo@Atlas2026', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{"nome":"Equipe Demonstração"}'::jsonb, now(), now(),
    '', '', '', '', '', '', '', '', false, false);
  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (uid::text, uid, jsonb_build_object('sub', uid::text, 'email', 'demo@atlascontrol.systems', 'email_verified', true),
    'email', now(), now(), now());

  -- ── Empresa ──────────────────────────────────────────────────────────────
  insert into companies (id, name, slug, plan, is_active, owner_id, endereco, telefone, modulos_habilitados, plano_id)
  values (cid, 'Demonstração Atlas', 'demonstracao-atlas', 'basic', true, uid, 'Brasília/DF', '(61) 3000-0000',
    array['os','financeiro','almoxarifado','cadastros'], (select id from planos_modulos where nome = 'Completo' limit 1));

  select id into pid from profiles where user_id = uid;
  update profiles set company_id = cid, nome = 'Equipe Demonstração', status = 'ativo', job_title = 'Administrador' where id = pid;
  delete from user_roles where user_id = pid;
  insert into user_roles (user_id, role, company_id) values (pid, 'administrador', cid);

  -- ── Equipe fictícia (sem login) ─────────────────────────────────────────
  insert into profiles (nome, email, status, company_id, job_title) values ('Carlos Mendes', 'carlos.mendes@demo.atlascontrol.systems', 'ativo', cid, 'Técnico de climatização') returning id into t_clima;
  insert into profiles (nome, email, status, company_id, job_title) values ('Rafael Lima', 'rafael.lima@demo.atlascontrol.systems', 'ativo', cid, 'Eletricista') returning id into t_eletr;
  insert into profiles (nome, email, status, company_id, job_title) values ('João Pereira', 'joao.pereira@demo.atlascontrol.systems', 'ativo', cid, 'Encanador') returning id into t_hidr;
  insert into profiles (nome, email, status, company_id, job_title) values ('Marcos Oliveira', 'marcos.oliveira@demo.atlascontrol.systems', 'ativo', cid, 'Técnico predial') returning id into t_pred;
  insert into profiles (nome, email, status, company_id, job_title) values ('Fernanda Alves', 'fernanda.alves@demo.atlascontrol.systems', 'ativo', cid, 'Fiscal de contrato') returning id into fisc;
  insert into profiles (nome, email, status, company_id, job_title) values ('Patrícia Gomes', 'patricia.gomes@demo.atlascontrol.systems', 'ativo', cid, 'Gestora de manutenção') returning id into gest;
  insert into user_roles (user_id, role, company_id) values
    (t_clima, 'tecnico', cid), (t_eletr, 'tecnico', cid), (t_hidr, 'tecnico', cid), (t_pred, 'tecnico', cid),
    (fisc, 'visualizacao', cid), (gest, 'gestor', cid)
  on conflict do nothing;

  -- ── Tipos ────────────────────────────────────────────────────────────────
  insert into tipos_atividade (nome, ativo, company_id)
  select x, true, cid from unnest(array['Inspeção','Limpeza','Medição','Lubrificação','Substituição','Teste','Ajuste']) x;
  with ins as (
    insert into tipos_gasto (nome, ativo, company_id)
    select x, true, cid from unnest(array['Mão de obra terceirizada','Peças e componentes','Locação de equipamentos','Deslocamento','Serviços especializados']) x
    returning id)
  select array_agg(id) into tg from ins;

  -- ── Unidades ─────────────────────────────────────────────────────────────
  insert into blocos (nome, codigo, descricao, status, company_id, classificacao, cidade, estado, pais, endereco, cep, resp_classificacao, resp_razao_social, resp_telefone)
  values ('Edifício Aurora', 'ED-AUR', 'Torre comercial com 12 andares e 2 subsolos', 'Ativo', cid, 'Jurídica', 'Brasília', 'DF', 'Brasil', 'Rua das Acácias, 120 — Centro', '70000-000', 'Física', 'Síndico (exemplo)', '(61) 3000-0101')
  returning id into v_id; b := b || v_id;
  insert into blocos (nome, codigo, descricao, status, company_id, classificacao, cidade, estado, pais, endereco, cep, resp_classificacao, resp_razao_social, resp_telefone)
  values ('Centro Empresarial Ipê', 'CE-IPE', 'Complexo de escritórios com 3 blocos e auditório', 'Ativo', cid, 'Jurídica', 'Brasília', 'DF', 'Brasil', 'Av. Central, 2450 — Setor Norte', '70000-100', 'Jurídica', 'Administração do condomínio (exemplo)', '(61) 3000-0202')
  returning id into v_id; b := b || v_id;
  insert into blocos (nome, codigo, descricao, status, company_id, classificacao, cidade, estado, pais, endereco, cep, resp_classificacao, resp_razao_social, resp_telefone)
  values ('Residencial Jardim das Águas', 'RS-JDA', 'Condomínio residencial com 2 torres e área de lazer', 'Ativo', cid, 'Jurídica', 'Brasília', 'DF', 'Brasil', 'Alameda dos Ipês, 88 — Jardim Botânico', '70000-200', 'Física', 'Síndica (exemplo)', '(61) 3000-0303')
  returning id into v_id; b := b || v_id;

  -- ── Equipamentos ─────────────────────────────────────────────────────────
  insert into ativos (nome, codigo_identificacao, categoria, sistema, bloco_id, andar, sala, marca, modelo, status, data_instalacao, company_id, disponibilidade, disponibilidade_status, capacidade_btu, tipo, data_ultima_manutencao)
  select a.nome, a.cod, a.cat, a.sis, b[a.bl], a.andar, a.sala, a.marca, a.modelo, 'ativo',
         (date '2019-01-01' + (random()*1800)::int), cid, 'disponivel', 'disponivel', a.btu, a.tipo,
         now() - ((5 + random()*60)::int || ' days')::interval
  from (values
    ('Split Hi-Wall 24.000 BTU — Sala de reuniões','AC-001','Climatização','Ar-condicionado',1,'3º andar','Sala de reuniões','Springer','Xtreme Save',24000,'Split'),
    ('Split Hi-Wall 18.000 BTU — Recepção','AC-002','Climatização','Ar-condicionado',1,'Térreo','Recepção','LG','Dual Inverter',18000,'Split'),
    ('Split Piso-Teto 36.000 BTU — Auditório','AC-003','Climatização','Ar-condicionado',2,'Térreo','Auditório','Carrier','Space',36000,'Piso-teto'),
    ('Split Cassete 48.000 BTU — Hall','AC-004','Climatização','Ar-condicionado',2,'Térreo','Hall','Daikin','SkyAir',48000,'Cassete'),
    ('Split Hi-Wall 12.000 BTU — Escritório 201','AC-005','Climatização','Ar-condicionado',1,'2º andar','Escritório 201','Samsung','WindFree',12000,'Split'),
    ('Split Hi-Wall 12.000 BTU — Escritório 305','AC-006','Climatização','Ar-condicionado',2,'3º andar','Escritório 305','Elgin','Eco Inverter',12000,'Split'),
    ('Sistema VRF — Torre comercial','AC-007','Climatização','Ar-condicionado central',1,'Cobertura','Casa de máquinas','Daikin','VRV IV',null,'VRF'),
    ('Split Hi-Wall 9.000 BTU — Salão de festas','AC-008','Climatização','Ar-condicionado',3,'Térreo','Salão de festas','Midea','Xtreme',9000,'Split'),
    ('Exaustor da garagem','EX-001','Climatização','Ventilação',1,'Subsolo','Garagem','Otam','RLS 400',null,'Exaustor'),
    ('Quadro geral de baixa tensão','QE-001','Elétrica','Distribuição',1,'Subsolo','Sala elétrica','Schneider','Prisma',null,'Quadro'),
    ('Quadro de distribuição — 3º andar','QE-002','Elétrica','Distribuição',1,'3º andar','Shaft','Siemens','8US',null,'Quadro'),
    ('Quadro de distribuição — Bloco B','QE-003','Elétrica','Distribuição',2,'1º andar','Shaft','WEG','QDW',null,'Quadro'),
    ('Grupo gerador 150 kVA','GE-001','Elétrica','Geração',2,'Subsolo','Casa do gerador','Cummins','C150D6',null,'Gerador'),
    ('Nobreak 20 kVA — CPD','NB-001','Elétrica','Energia estabilizada',2,'2º andar','CPD','SMS','Sinus Triad',null,'Nobreak'),
    ('Iluminação de emergência — Escadas','IE-001','Elétrica','Iluminação',1,'Todos','Escadas','Intelbras','LEA 150',null,'Iluminação'),
    ('Quadro geral — Residencial','QE-004','Elétrica','Distribuição',3,'Térreo','Sala elétrica','Schneider','Prisma',null,'Quadro'),
    ('Bomba de recalque 1','BR-001','Hidráulica','Água potável',1,'Subsolo','Casa de bombas','Schneider','BC-92',null,'Bomba'),
    ('Bomba de recalque 2','BR-002','Hidráulica','Água potável',1,'Subsolo','Casa de bombas','Schneider','BC-92',null,'Bomba'),
    ('Bomba de recalque — Residencial','BR-003','Hidráulica','Água potável',3,'Subsolo','Casa de bombas','KSB','Hydrobloc',null,'Bomba'),
    ('Reservatório superior','RS-001','Hidráulica','Água potável',1,'Cobertura','Barrilete','Fortlev','Tanque 20.000 L',null,'Reservatório'),
    ('Bomba de piscina','BP-001','Hidráulica','Lazer',3,'Térreo','Casa de máquinas da piscina','Dancor','Pratika',null,'Bomba'),
    ('Elevador social 1','EL-001','Elevadores','Transporte vertical',1,'Todos','Poço do elevador','Atlas Schindler','5500',null,'Elevador'),
    ('Elevador social 2','EL-002','Elevadores','Transporte vertical',1,'Todos','Poço do elevador','Atlas Schindler','5500',null,'Elevador'),
    ('Elevador — Torre A','EL-003','Elevadores','Transporte vertical',3,'Todos','Poço do elevador','Otis','Gen2',null,'Elevador'),
    ('Bomba de incêndio (jockey)','BI-001','Incêndio','Combate a incêndio',1,'Subsolo','Casa de bombas','Schneider','ME-AL',null,'Bomba'),
    ('Central de alarme de incêndio','CA-001','Incêndio','Detecção',2,'Térreo','Portaria','Intelbras','CIE 1125',null,'Central'),
    ('Portão automático da garagem','PG-001','Predial','Acesso',3,'Térreo','Garagem','PPA','Jet Flex',null,'Portão'),
    ('Interfonia — Portaria','IN-001','Predial','Comunicação',3,'Térreo','Portaria','Intelbras','Comunic',null,'Interfone'),
    ('Portas automáticas da recepção','PA-001','Predial','Acesso',2,'Térreo','Recepção','Dorma','ES 200',null,'Porta automática'),
    ('Sistema de CFTV','CF-001','Predial','Segurança',2,'Térreo','Portaria','Hikvision','DS-7616',null,'CFTV')
  ) as a(nome,cod,cat,sis,bl,andar,sala,marca,modelo,btu,tipo);

  -- ── Materiais e estoque ──────────────────────────────────────────────────
  for r in select * from (values
    ('Gás refrigerante R-410A','kg',68.00,'Material','Climatização',40,10),
    ('Filtro de ar para split','un',35.00,'Material','Climatização',60,15),
    ('Capacitor 35+5 µF','un',42.00,'Material','Climatização',30,6),
    ('Bactericida para higienização','un',29.90,'Material','Climatização',30,8),
    ('Mangueira de dreno 3/4"','m',4.50,'Material','Climatização',100,20),
    ('Disjuntor monopolar 20 A','un',18.00,'Material','Elétrica',40,10),
    ('Disjuntor tripolar 63 A','un',96.00,'Material','Elétrica',16,4),
    ('Lâmpada LED tubular 18 W','un',14.90,'Material','Elétrica',120,30),
    ('Cabo flexível 2,5 mm²','m',3.20,'Material','Elétrica',500,100),
    ('Tomada 2P+T 10 A','un',12.50,'Material','Elétrica',50,10),
    ('Bateria 12 V 7 Ah','un',89.00,'Material','Elétrica',20,4),
    ('Fita isolante','un',6.90,'Material','Elétrica',40,10),
    ('Selo mecânico para bomba','un',120.00,'Material','Hidráulica',12,3),
    ('Reparo de válvula de descarga','un',45.00,'Material','Hidráulica',20,5),
    ('Registro de esfera 3/4"','un',38.00,'Material','Hidráulica',15,4),
    ('Tubo PVC soldável 25 mm','m',7.80,'Material','Hidráulica',60,12),
    ('Fita veda-rosca','un',5.50,'Material','Hidráulica',50,10),
    ('Tinta acrílica branca 18 L','un',289.00,'Material','Predial',14,3),
    ('Luva de proteção','un',9.90,'EPI','Geral',60,20),
    ('Óculos de proteção','un',14.00,'EPI','Geral',30,10),
    ('Limpeza técnica de dutos','serviço',850.00,'Serviço','Climatização',0,0),
    ('Manutenção de elevador (visita)','serviço',650.00,'Serviço','Elevadores',0,0)
  ) as m(descr,un,valor,cat,sis,qtd,minimo)
  loop
    insert into materiais (company_id, codigo, descricao, unidade, valor_unitario, tipo_sistema, status, categoria, fornecedor, data_compra)
    values (cid, next_material_codigo(cid), r.descr, r.un, r.valor, r.sis, 'ativo', r.cat,
            case when r.cat = 'Serviço' then 'Prestadora parceira (exemplo)' else 'Distribuidora Central (exemplo)' end,
            current_date - (30 + (random()*60)::int))
    returning id into v_id;
    mats := mats || v_id;
    if r.cat <> 'Serviço' then
      insert into estoque (material_id, company_id, quantidade_disponivel, quantidade_minima, quantidade_maxima)
      values (v_id, cid, r.qtd, r.minimo, r.qtd * 2);
      insert into estoque_movimentacoes (material_id, company_id, tipo, quantidade, data_movimentacao, fornecedor, numero_nf, observacoes, created_by)
      values (v_id, cid, 'entrada', r.qtd, current_date - 100, 'Distribuidora Central (exemplo)', 'NF ' || (10000 + (random()*8999)::int), 'Estoque inicial', pid);
    end if;
  end loop;

  -- ── Ordens de serviço (últimos ~100 dias) ───────────────────────────────
  for i in 1..64 loop
    select a.* into v_ativo from ativos a where a.company_id = cid order by random() limit 1;
    v_tipo := case v_ativo.categoria when 'Elevadores' then 'Predial' when 'Incêndio' then 'Hidráulica' else v_ativo.categoria end;
    v_titulo := case v_tipo
      when 'Climatização' then titulos_clima[1 + floor(random()*8)::int]
      when 'Elétrica' then titulos_eletr[1 + floor(random()*8)::int]
      when 'Hidráulica' then titulos_hidr[1 + floor(random()*8)::int]
      else titulos_pred[1 + floor(random()*8)::int] end;
    v_tec := case v_tipo when 'Climatização' then t_clima when 'Elétrica' then t_eletr when 'Hidráulica' then t_hidr else t_pred end;

    v_dias := greatest(0.2, 100 - i * 1.55 + random() * 2);
    d_criada := now() - (v_dias || ' days')::interval;
    v_prio := (array['Baixa','Média','Média','Média','Alta','Alta','Crítica'])[1 + floor(random()*7)::int];
    v_prazo := (d_criada + ((case v_prio when 'Crítica' then 1 when 'Alta' then 3 when 'Média' then 7 else 15 end) || ' days')::interval)::date;
    v_origem := (array['Corretiva','Corretiva','Corretiva','Corretiva','Chamado','Preventiva'])[1 + floor(random()*6)::int];

    if v_dias > 18 then
      v_status := (array['Concluída','Concluída','Concluída','Concluída','Concluída','Concluída','Concluída','Concluída','Cancelada','Em execução','Aguardando material'])[1 + floor(random()*11)::int];
    else
      v_status := (array['Concluída','Concluída','Em execução','Em execução','Não Iniciada','Não Iniciada','Em triagem','Aguardando material','Aguardando acesso','Suspenso'])[1 + floor(random()*10)::int];
    end if;
    d_fim := null;
    if v_status = 'Concluída' then
      d_fim := least(now() - interval '2 hours', d_criada + ((0.3 + random() * (case when random() < 0.82 then (v_prazo - d_criada::date) else (v_prazo - d_criada::date) + 4 end)) || ' days')::interval);
    end if;
    v_codigo := 'OS-' || lpad(i::text, 6, '0');

    insert into ordens_servico (titulo, descricao, bloco_id, status, created_at, codigo_os, prazo, data_inicio, data_termino,
      equipamentos, andar, sala, ativo_id, ativo_codigo, criado_por, finalizado_por, finalizado_em, prioridade, tipo_servico,
      sla_prazo_limite, responsible_user_id, origem, company_id, natureza_servico, time_tracking_mode, arquivada, editado_em)
    values (v_titulo || ' — ' || v_ativo.codigo_identificacao,
      'Atendimento em ' || v_ativo.nome || '. ' || case v_origem when 'Chamado' then 'Aberto a partir de chamado do usuário.' when 'Preventiva' then 'Identificado durante a manutenção preventiva.' else 'Solicitado pela administração do prédio.' end,
      v_ativo.bloco_id, v_status, d_criada, v_codigo, v_prazo, d_criada::date, v_prazo,
      v_ativo.nome, v_ativo.andar, v_ativo.sala, v_ativo.id, v_ativo.codigo_identificacao, gest,
      case when d_fim is not null then v_tec end, d_fim, v_prio, v_tipo,
      d_criada + ((case v_prio when 'Crítica' then 24 when 'Alta' then 72 when 'Média' then 168 else 360 end) || ' hours')::interval,
      v_tec, v_origem, cid, (array['Manutenção','Manutenção','Reparo','Instalação'])[1 + floor(random()*4)::int], 'atividades', false,
      coalesce(d_fim, d_criada + interval '3 hours'))
    returning id into v_id;

    insert into os_responsaveis (os_id, profile_id, company_id) values (v_id, v_tec, cid);
    insert into os_fiscais (os_id, profile_id) values (v_id, fisc);
    if random() < 0.25 and v_tec <> t_pred then
      insert into os_colaboradores (os_id, profile_id, company_id) values (v_id, t_pred, cid);
    end if;

    -- Atividades da O.S.
    n := 1 + floor(random()*3)::int;
    for j in 1..n loop
      insert into atividades_os (os_id, nome, data_inicio, data_termino, status, responsavel, company_id, tipo_atividade)
      values (v_id,
        (array['Diagnóstico no local','Execução do reparo','Teste de funcionamento','Limpeza da área','Registro fotográfico'])[j + floor(random()*2)::int],
        d_criada::date + (j - 1), least(v_prazo, d_criada::date + j),
        case when v_status = 'Concluída' then 'Concluído'
             when v_status in ('Em execução','Aguardando material','Aguardando acesso','Suspenso') and j = 1 then 'Concluído'
             when v_status in ('Em execução') and j = 2 then 'Em andamento'
             else 'Não iniciado' end,
        (select nome from profiles where id = v_tec), cid,
        (array['Inspeção','Ajuste','Teste','Limpeza'])[1 + floor(random()*4)::int]);
    end loop;

    -- Materiais usados
    if v_status <> 'Cancelada' and random() < 0.62 then
      for r in select m.id, m.descricao, m.unidade, m.valor_unitario
               from materiais m
               where m.company_id = cid and (m.tipo_sistema = v_tipo or (m.tipo_sistema = 'Geral' and random() < 0.3)
                     or (v_ativo.categoria = 'Elevadores' and m.tipo_sistema = 'Elevadores'))
               order by random() limit 1 + floor(random()*2)::int
      loop
        j := case when r.unidade in ('m') then 2 + floor(random()*10)::int when r.unidade = 'kg' then 1 + floor(random()*3)::int else 1 + floor(random()*3)::int end;
        if r.unidade = 'serviço' then j := 1; end if;
        insert into materiais_os (os_id, nome_material, quantidade, unidade, custo_unitario, company_id, material_id, fornecedor)
        values (v_id, r.descricao, j, r.unidade, r.valor_unitario, cid, r.id,
                case when r.unidade = 'serviço' then 'Prestadora parceira (exemplo)' else null end);
      end loop;
    end if;

    -- Avaliação do fiscal
    if v_status = 'Concluída' then
      os_concluidas := os_concluidas || v_id;
      if random() < 0.72 then
        insert into avaliacoes_os (os_id, company_id, status, decisao, rascunho, avaliado_por, avaliado_por_nome, avaliado_em,
          nota_qualidade_execucao, nota_cumprimento_prazo, nota_organizacao_limpeza, nota_atendimento_expectativas, comentarios_fiscal)
        values (v_id, cid, 'avaliada', 'aprovado', false, fisc, 'Fernanda Alves', least(now() - interval '1 hour', d_fim + interval '1 day'),
          (array[3,4,4,5,5,5])[1 + floor(random()*6)::int], (array[3,4,4,5,5])[1 + floor(random()*5)::int],
          (array[4,4,5,5,5])[1 + floor(random()*5)::int], (array[3,4,5,5,5])[1 + floor(random()*5)::int],
          (array['Serviço bem executado e área entregue limpa.','Atendimento rápido, problema resolvido.','Bom trabalho, manter o padrão.','Resolvido, mas houve atraso na chegada do material.'])[1 + floor(random()*4)::int]);
      end if;
    end if;
    if v_origem = 'Chamado' then os_chamado := os_chamado || v_id; end if;
  end loop;

  -- ── Chamados ─────────────────────────────────────────────────────────────
  for i in 1..coalesce(array_length(os_chamado, 1), 0) loop
    select o.* into r from ordens_servico o where o.id = os_chamado[i];
    insert into chamados (ativo_id, ativo_nome, ativo_codigo, bloco_id, bloco_nome, andar, sala, descricao_problema, status,
      solicitante_nome, created_at, os_id, analisado_em, analisado_por, analisado_por_nome, company_id, avaliacao, ramal)
    values (r.ativo_id, r.equipamentos, r.ativo_codigo, r.bloco_id, (select nome from blocos where id = r.bloco_id), r.andar, r.sala,
      r.titulo, 'Encerrado', solicitantes[1 + floor(random()*6)::int], r.created_at - interval '2 hours', r.id, r.created_at,
      gest, 'Patrícia Gomes', cid, case when r.status = 'Concluída' then (array[4,5,5])[1 + floor(random()*3)::int] end,
      (2000 + floor(random()*300))::int::text);
  end loop;
  for i in 1..4 loop
    select a.* into v_ativo from ativos a where a.company_id = cid order by random() limit 1;
    insert into chamados (ativo_id, ativo_nome, ativo_codigo, bloco_id, bloco_nome, andar, sala, descricao_problema, status,
      solicitante_nome, created_at, company_id, ramal, justificativa_recusa, analisado_em, analisado_por_nome)
    values (v_ativo.id, v_ativo.nome, v_ativo.codigo_identificacao, v_ativo.bloco_id, (select nome from blocos where id = v_ativo.bloco_id),
      v_ativo.andar, v_ativo.sala,
      (array['Ar-condicionado pingando sobre a mesa','Lâmpada piscando no corredor','Porta do banheiro não fecha','Cheiro de queimado perto do quadro'])[i],
      case when i = 4 then 'Encerrado' else 'Em análise' end, solicitantes[i], now() - ((i * 9) || ' hours')::interval, cid,
      (2100 + i)::text,
      case when i = 4 then 'Equipamento em garantia: acionado o fabricante.' end,
      case when i = 4 then now() - interval '1 hour' end, case when i = 4 then 'Patrícia Gomes' end);
  end loop;

  -- ── Planos de manutenção e ordens preventivas ───────────────────────────
  for r in select * from (values
    ('Limpeza e higienização dos splits','mensal','Climatização','AC-',t_clima, array['Limpar filtros','Higienizar evaporadora com bactericida','Verificar dreno','Medir temperatura de insuflamento']),
    ('Inspeção dos quadros elétricos','trimestral','Elétrica','QE-',t_eletr, array['Reapertar conexões','Termografia dos barramentos','Testar disjuntores DR']),
    ('Revisão das bombas de recalque','mensal','Hidráulica','BR-',t_hidr, array['Verificar ruído e vibração','Conferir pressão de trabalho','Testar alternância das bombas']),
    ('Teste do grupo gerador','mensal','Elétrica','GE-',t_eletr, array['Partida em vazio por 15 minutos','Verificar nível de óleo e combustível','Registrar horímetro']),
    ('Inspeção do sistema de incêndio','semestral','Hidráulica','BI-',t_hidr, array['Testar bomba jockey','Verificar central de alarme','Conferir pressão da rede'])
  ) as p(nome, freq, tipo, prefixo, resp, ativs)
  loop
    insert into planos_manutencao (nome, descricao, status, frequencia, prioridade, tipo_servico, tipo_atividade, responsavel_id, automatico, data_inicio, company_id)
    values (r.nome, 'Plano de manutenção preventiva (exemplo)', 'ativo', r.freq, 'Média', r.tipo, 'Inspeção', r.resp, false, current_date - 120, cid)
    returning id into plano;
    insert into plano_ativos (plano_id, ativo_id, company_id)
    select plano, a.id, cid from ativos a where a.company_id = cid and a.codigo_identificacao like r.prefixo || '%';
    for j in 1..array_length(r.ativs, 1) loop
      insert into plano_atividades (plano_id, nome, frequencia, prioridade, tipo_servico, ordem, responsavel_id, tipo_atividade, company_id)
      values (plano, r.ativs[j], r.freq, 'Média', r.tipo, j, r.resp, (array['Limpeza','Inspeção','Teste','Medição'])[1 + (j % 4)], cid);
    end loop;

    -- Execuções: meses anteriores concluídas, mês atual em andamento/não iniciada
    n := case r.freq when 'mensal' then 4 when 'trimestral' then 2 else 1 end;
    for i in 0..n-1 loop
      v_prazo := (date_trunc('month', current_date) - ((case r.freq when 'mensal' then i when 'trimestral' then i*3 else 0 end) || ' months')::interval)::date + 9;
      v_status := case when i = 0 then (case when r.freq = 'mensal' and r.tipo = 'Climatização' then 'Em execução' else 'Não Iniciada' end) else 'Concluída' end;
      if r.freq = 'semestral' then v_status := 'Concluída'; v_prazo := current_date - 40; end if;
      insert into ordens_preventivas (ativo_id, bloco_id, responsible_user_id, titulo, status, prioridade, tipo_servico, equipamentos,
        data_inicio, data_termino, prazo, finalizado_em, finalizado_por, criado_por, company_id, observacoes)
      select (select a.id from ativos a where a.company_id = cid and a.codigo_identificacao like r.prefixo || '%' order by a.codigo_identificacao limit 1),
        (select a.bloco_id from ativos a where a.company_id = cid and a.codigo_identificacao like r.prefixo || '%' order by a.codigo_identificacao limit 1),
        r.resp, r.nome, v_status, 'Média', r.tipo,
        (select string_agg(a.codigo_identificacao, ', ' order by a.codigo_identificacao) from ativos a where a.company_id = cid and a.codigo_identificacao like r.prefixo || '%'),
        v_prazo - 7, v_prazo, v_prazo,
        case when v_status = 'Concluída' then (v_prazo - (floor(random()*4))::int)::timestamptz + interval '15 hours' end,
        case when v_status = 'Concluída' then r.resp end, gest, cid, 'Gerada a partir do plano de manutenção (exemplo)'
      returning id into op;
      for j in 1..array_length(r.ativs, 1) loop
        insert into atividades_ordem_preventiva (ordem_preventiva_id, nome, status, data_inicio, data_termino, ordem, responsavel, tipo_atividade, concluido, concluido_em, company_id)
        values (op, r.ativs[j],
          case when v_status = 'Concluída' or (v_status = 'Em execução' and j = 1) then 'Concluído' else 'Não iniciado' end,
          v_prazo - 7, v_prazo, j, (select nome from profiles where id = r.resp), 'Inspeção',
          v_status = 'Concluída' or (v_status = 'Em execução' and j = 1),
          case when v_status = 'Concluída' then v_prazo::timestamptz + interval '14 hours' end, cid);
      end loop;
    end loop;
  end loop;

  -- ── Pedidos de compra ────────────────────────────────────────────────────
  for r in select * from (values
    ('pendente', 3, 'Reposição de filtros para os splits', array[2,4]),
    ('em_compra', 6, 'Materiais elétricos para o 3º andar', array[6,8,9]),
    ('comprado', 12, 'Peças para bombas de recalque', array[13,15]),
    ('recebido', 25, 'Reposição de lâmpadas LED', array[8,12]),
    ('recebido', 48, 'Gás refrigerante e capacitores', array[1,3])
  ) as p(st, dias, obs, itens)
  loop
    insert into pedidos_compra (company_id, numero, solicitante_id, responsavel_id, prazo, status, observacoes, created_at, estoque_entrada_por, estoque_entrada_em)
    values (cid, next_pedido_numero(cid), t_pred, gest, current_date - r.dias + 7, r.st, r.obs, now() - (r.dias || ' days')::interval,
      case when r.st = 'recebido' then pid end, case when r.st = 'recebido' then now() - ((r.dias - 5) || ' days')::interval end)
    returning id into v_id;
    for j in 1..array_length(r.itens, 1) loop
      n := (array[10, 20, 30, 6, 4])[1 + floor(random()*5)::int];
      insert into pedidos_compra_itens (pedido_id, material_id, nome_material, quantidade, unidade)
      select v_id, m.id, m.descricao, n, m.unidade from materiais m where m.id = mats[r.itens[j]];
      if r.st = 'recebido' then
        insert into estoque_movimentacoes (material_id, company_id, tipo, quantidade, data_movimentacao, fornecedor, numero_nf, observacoes, created_by, pedido_compra_id)
        values (mats[r.itens[j]], cid, 'entrada', n, current_date - r.dias + 5, 'Distribuidora Central (exemplo)', 'NF ' || (20000 + (random()*8999)::int), 'Entrada do pedido de compra', pid, v_id);
        update estoque set quantidade_disponivel = quantidade_disponivel + n, updated_at = now() where material_id = mats[r.itens[j]] and company_id = cid;
      end if;
    end loop;
  end loop;

  -- ── Gastos (últimos 4 meses) ─────────────────────────────────────────────
  for i in 1..26 loop
    v_dias := 3 + floor(random() * 115);
    j := 1 + floor(random()*5)::int;
    insert into gastos (descricao, valor, data_gasto, tipo_gasto, tipo_gasto_id, company_id, user_id, os_id, created_at)
    values (
      (array['Serviço de técnico terceirizado','Compra de peças de reposição','Locação de plataforma elevatória','Deslocamento da equipe','Limpeza técnica especializada'])[j],
      round((array[850, 420, 1200, 180, 950])[j] * (0.6 + random() * 0.9))::numeric,
      current_date - v_dias::int,
      (select nome from tipos_gasto where id = tg[j]), tg[j], cid, uid,
      case when random() < 0.5 then os_concluidas[1 + floor(random() * array_length(os_concluidas, 1))::int] end,
      now() - (v_dias || ' days')::interval);
  end loop;

  -- ── Boletos ──────────────────────────────────────────────────────────────
  insert into boletos (company_id, descricao, favorecido, valor, data_vencimento, status, data_pagamento, valor_pago, categoria, recorrencia, created_by)
  values
    (cid, 'Contrato de manutenção de elevadores — setembro', 'Elevadores Exemplo Ltda', 2480.00, current_date - 70, 'pago', current_date - 72, 2480.00, 'Contrato', 'mensal', uid),
    (cid, 'Contrato de manutenção de elevadores — outubro', 'Elevadores Exemplo Ltda', 2480.00, current_date - 40, 'pago', current_date - 41, 2480.00, 'Contrato', 'mensal', uid),
    (cid, 'Contrato de manutenção de elevadores — novembro', 'Elevadores Exemplo Ltda', 2480.00, current_date - 10, 'pago', current_date - 12, 2480.00, 'Contrato', 'mensal', uid),
    (cid, 'Contrato de manutenção de elevadores — dezembro', 'Elevadores Exemplo Ltda', 2480.00, current_date + 20, 'pendente', null, null, 'Contrato', 'mensal', uid),
    (cid, 'Recarga de extintores', 'Extintores Modelo ME', 1350.00, current_date - 25, 'pago', current_date - 26, 1350.00, 'Serviço', null, uid),
    (cid, 'Análise de potabilidade da água', 'Laboratório Exemplo', 640.00, current_date + 8, 'pendente', null, null, 'Serviço', 'semestral', uid),
    (cid, 'Peças para bombas de recalque', 'Distribuidora Central (exemplo)', 890.00, current_date - 3, 'vencido', null, null, 'Material', null, uid),
    (cid, 'Locação de plataforma elevatória', 'Locadora Exemplo', 1200.00, current_date + 15, 'pendente', null, null, 'Locação', null, uid);

  raise notice 'empresa %, usuario %', cid, uid;
end $$;
