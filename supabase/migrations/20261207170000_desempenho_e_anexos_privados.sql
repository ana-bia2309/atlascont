-- Fase 6 (dez/2026) — desempenho do banco e anexos de O.S. privados.

-- 1) Índices para todas as chaves estrangeiras que ainda não tinham (buscas e exclusões mais rápidas)
do $$
declare r record; v_nome text;
begin
  for r in
    select c.conrelid::regclass as tabela, c.conname,
           (select string_agg(quote_ident(a.attname), ', ' order by k.ord)
              from unnest(c.conkey) with ordinality k(attnum, ord)
              join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum) as colunas,
           (select relname from pg_class where oid = c.conrelid) as nome_tabela
    from pg_constraint c
    join pg_namespace n on n.oid = c.connamespace
    where c.contype = 'f' and n.nspname = 'public'
      and not exists (
        select 1 from pg_index i
        where i.indrelid = c.conrelid
          and (string_to_array(i.indkey::text, ' ')::int2[])[1:array_length(c.conkey, 1)] = c.conkey
      )
  loop
    v_nome := left('idx_' || r.nome_tabela || '_' || replace(replace(r.colunas, '"', ''), ', ', '_'), 63);
    execute format('create index if not exists %I on %s (%s)', v_nome, r.tabela, r.colunas);
  end loop;
end $$;

-- 2) Restrição repetida em user_roles (havia duas iguais)
alter table public.user_roles drop constraint if exists user_roles_user_company_unique;

-- 3) Regras de acesso (RLS): as funções de "quem é o usuário / qual a empresa / tem permissão"
--    passam a ser calculadas uma vez por consulta, e não uma vez por linha. O resultado é o mesmo.
do $$
declare p record; v_q text; v_c text; v_sql text;
begin
  for p in select schemaname, tablename, policyname, cmd, qual, with_check from pg_policies where schemaname = 'public' loop
    v_q := p.qual; v_c := p.with_check;
    v_q := regexp_replace(v_q, '(?<!SELECT )auth\.uid\(\)', '( SELECT auth.uid() AS uid)', 'g');
    v_c := regexp_replace(v_c, '(?<!SELECT )auth\.uid\(\)', '( SELECT auth.uid() AS uid)', 'g');
    v_q := regexp_replace(v_q, '(?<!SELECT )auth\.email\(\)', '( SELECT auth.email() AS email)', 'g');
    v_c := regexp_replace(v_c, '(?<!SELECT )auth\.email\(\)', '( SELECT auth.email() AS email)', 'g');
    v_q := regexp_replace(v_q, '(?<!SELECT )get_my_company_id\(\)', '( SELECT get_my_company_id() AS get_my_company_id)', 'g');
    v_c := regexp_replace(v_c, '(?<!SELECT )get_my_company_id\(\)', '( SELECT get_my_company_id() AS get_my_company_id)', 'g');
    v_q := regexp_replace(v_q, '(?<!SELECT )has_permission\(''([a-z_\.]+)''::text\)', '( SELECT has_permission(''\1''::text) AS has_permission)', 'g');
    v_c := regexp_replace(v_c, '(?<!SELECT )has_permission\(''([a-z_\.]+)''::text\)', '( SELECT has_permission(''\1''::text) AS has_permission)', 'g');
    v_q := regexp_replace(v_q, '(?<!SELECT )modulo_liberado\(''([a-z_\.]+)''::text\)', '( SELECT modulo_liberado(''\1''::text) AS modulo_liberado)', 'g');
    v_c := regexp_replace(v_c, '(?<!SELECT )modulo_liberado\(''([a-z_\.]+)''::text\)', '( SELECT modulo_liberado(''\1''::text) AS modulo_liberado)', 'g');
    v_q := regexp_replace(v_q, '(?<!SELECT )has_role\(\( SELECT auth\.uid\(\) AS uid\), ''(\w+)''::app_role\)', '( SELECT has_role(( SELECT auth.uid() AS uid), ''\1''::app_role) AS has_role)', 'g');
    v_c := regexp_replace(v_c, '(?<!SELECT )has_role\(\( SELECT auth\.uid\(\) AS uid\), ''(\w+)''::app_role\)', '( SELECT has_role(( SELECT auth.uid() AS uid), ''\1''::app_role) AS has_role)', 'g');
    if v_q is distinct from p.qual or v_c is distinct from p.with_check then
      v_sql := format('alter policy %I on %I.%I', p.policyname, p.schemaname, p.tablename);
      if v_q is not null then v_sql := v_sql || ' using (' || v_q || ')'; end if;
      if v_c is not null then v_sql := v_sql || ' with check (' || v_c || ')'; end if;
      execute v_sql;
    end if;
  end loop;
end $$;

-- 4) Anexos e fotos de O.S. deixam de ser públicos.
--    Antes, qualquer pessoa com o endereço do site podia ler, enviar e APAGAR arquivos de qualquer empresa.
--    Agora só usuários logados da empresa dona da O.S. (a primeira pasta do arquivo é o id da O.S.).
update storage.buckets set public = false where id = 'anexos-os';
drop policy if exists "Anyone can read anexos-os" on storage.objects;
drop policy if exists "Anyone can upload to anexos-os" on storage.objects;
drop policy if exists "Anyone can delete from anexos-os" on storage.objects;

create policy anexos_os_ler on storage.objects for select to authenticated
  using (bucket_id = 'anexos-os' and exists (
    select 1 from public.ordens_servico s
    where s.id::text = (storage.foldername(name))[1] and s.company_id = (select public.get_my_company_id())));
create policy anexos_os_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'anexos-os' and exists (
    select 1 from public.ordens_servico s
    where s.id::text = (storage.foldername(name))[1] and s.company_id = (select public.get_my_company_id())));
create policy anexos_os_alterar on storage.objects for update to authenticated
  using (bucket_id = 'anexos-os' and exists (
    select 1 from public.ordens_servico s
    where s.id::text = (storage.foldername(name))[1] and s.company_id = (select public.get_my_company_id())));
create policy anexos_os_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'anexos-os' and exists (
    select 1 from public.ordens_servico s
    where s.id::text = (storage.foldername(name))[1] and s.company_id = (select public.get_my_company_id())));

-- 5) Fotos e comprovantes de boletos: o bucket usado pela tela não existia (o envio falhava sem avisar).
--    Bucket privado, uma pasta por empresa.
insert into storage.buckets (id, name, public) values ('boletos', 'boletos', false) on conflict (id) do nothing;
create policy boletos_arquivos_ler on storage.objects for select to authenticated
  using (bucket_id = 'boletos' and (storage.foldername(name))[1] = (select public.get_my_company_id())::text);
create policy boletos_arquivos_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'boletos' and (storage.foldername(name))[1] = (select public.get_my_company_id())::text);
create policy boletos_arquivos_alterar on storage.objects for update to authenticated
  using (bucket_id = 'boletos' and (storage.foldername(name))[1] = (select public.get_my_company_id())::text);
create policy boletos_arquivos_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'boletos' and (storage.foldername(name))[1] = (select public.get_my_company_id())::text);
