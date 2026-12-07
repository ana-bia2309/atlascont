-- Teste automático de isolamento entre empresas (RLS).
-- Roda dentro de uma transação desfeita no fim: não grava nada.
-- Como usar: cole no SQL Editor do Supabase e rode. O resultado lista cada verificação;
-- qualquer linha com ok = false é um problema que precisa ser olhado.
--
-- O que ele confere, tabela por tabela (todas as que têm a coluna company_id):
--   1. um usuário da empresa de demonstração não enxerga NENHUMA linha de outra empresa;
--   2. um visitante sem login (anon) não enxerga nenhuma linha;
--   3. o usuário enxerga as linhas da própria empresa (para saber que o teste é válido).

begin;

create temp table resultado (verificacao text, tabela text, valor bigint, ok boolean);
grant all on resultado to authenticated, anon;

do $$
declare
  v_user uuid;
  v_empresa uuid;
  t record;
  n bigint;
  publicas text[] := array['planos', 'erros_sistema'];  -- tabelas que podem ser lidas sem login de propósito
begin
  select id into v_user from auth.users where email = 'demo@atlascontrol.systems';
  select id into v_empresa from public.companies where slug = 'demonstracao-atlas';
  if v_user is null or v_empresa is null then raise exception 'Empresa/usuário de demonstração não encontrados'; end if;

  for t in
    select c.table_name
    from information_schema.columns c
    join information_schema.tables tb on tb.table_schema = c.table_schema and tb.table_name = c.table_name and tb.table_type = 'BASE TABLE'
    where c.table_schema = 'public' and c.column_name = 'company_id'
    order by c.table_name
  loop
    -- 1. Usuário da demonstração tentando ver outras empresas
    perform set_config('request.jwt.claims', json_build_object('sub', v_user, 'role', 'authenticated')::text, true);
    set local role authenticated;
    begin
      execute format('select count(*) from public.%I where company_id is not null and company_id <> %L', t.table_name, v_empresa) into n;
    exception when insufficient_privilege then n := 0;
    end;
    reset role;
    insert into resultado values ('outra empresa visível', t.table_name, n, n = 0);

    -- 3. Usuário vê a própria empresa (só informativo)
    set local role authenticated;
    begin
      execute format('select count(*) from public.%I where company_id = %L', t.table_name, v_empresa) into n;
    exception when insufficient_privilege then n := -1;
    end;
    reset role;
    insert into resultado values ('própria empresa visível (info)', t.table_name, n, true);

    -- 2. Visitante sem login
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    set local role anon;
    begin
      execute format('select count(*) from public.%I', t.table_name) into n;
    exception when insufficient_privilege then n := 0;
    end;
    reset role;
    insert into resultado values ('visível sem login', t.table_name, n, n = 0 or t.table_name = any(publicas));
  end loop;

  -- Arquivos de anexos de O.S.: sem login não lista nada
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  set local role anon;
  select count(*) into n from storage.objects where bucket_id = 'anexos-os';
  reset role;
  insert into resultado values ('anexos de O.S. sem login', 'storage.anexos-os', n, n = 0);

  -- Arquivos de anexos de O.S.: usuário só vê os da própria empresa
  perform set_config('request.jwt.claims', json_build_object('sub', v_user, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from storage.objects o
   where o.bucket_id = 'anexos-os'
     and not exists (select 1 from public.ordens_servico s where s.id::text = (storage.foldername(o.name))[1] and s.company_id = v_empresa);
  reset role;
  insert into resultado values ('anexos de outra empresa visíveis', 'storage.anexos-os', n, n = 0);
end $$;

select verificacao, tabela, valor, ok from resultado
order by ok, verificacao, tabela;

rollback;
