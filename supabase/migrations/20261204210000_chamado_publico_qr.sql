-- Fase 2 (dez/2026) — chamado aberto pelo QR code, sem login. Já aplicado no banco em 04/12/2026.
alter table public.chamados add column if not exists canal text not null default 'interno';
alter table public.chamados add column if not exists foto_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chamados-fotos', 'chamados-fotos', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists chamados_fotos_upload on storage.objects;
create policy chamados_fotos_upload on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'chamados-fotos' and name ~ '^publico/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$');
drop policy if exists chamados_fotos_ler on storage.objects;
create policy chamados_fotos_ler on storage.objects for select to authenticated
  using (bucket_id = 'chamados-fotos' and exists (
    select 1 from public.chamados c where c.foto_path = storage.objects.name and c.company_id = public.get_my_company_id()
  ));

-- Abrir chamado sem login: descrição, prédio, andar, sala, nome, telefone/ramal e foto obrigatórios
drop function if exists public.abrir_chamado_publico(uuid, text, text, text, text);
create or replace function public.abrir_chamado_publico(
  p_ativo_id uuid, p_nome text, p_contato text, p_descricao text, p_foto_path text,
  p_predio text, p_andar text, p_sala text
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  a record;
  v_codigo text;
  v_nome text := btrim(coalesce(p_nome, ''));
  v_desc text := btrim(coalesce(p_descricao, ''));
  v_contato text := btrim(coalesce(p_contato, ''));
  v_predio text := btrim(coalesce(p_predio, ''));
  v_andar text := btrim(coalesce(p_andar, ''));
  v_sala text := btrim(coalesce(p_sala, ''));
begin
  select id, nome, codigo_identificacao, bloco_id, company_id, status into a
  from ativos where id = p_ativo_id;
  if not found or a.company_id is null or coalesce(a.status, '') ilike 'exclu%' then
    raise exception 'Equipamento não encontrado.';
  end if;
  if length(v_desc) < 5 then raise exception 'Descreva o problema (pelo menos algumas palavras).'; end if;
  if length(v_desc) > 2000 then raise exception 'A descrição está muito longa (máximo de 2.000 caracteres).'; end if;
  if length(v_predio) < 1 or length(v_predio) > 120 then raise exception 'Informe o prédio.'; end if;
  if length(v_andar) < 1 or length(v_andar) > 60 then raise exception 'Informe o andar.'; end if;
  if length(v_sala) < 1 or length(v_sala) > 120 then raise exception 'Informe a sala.'; end if;
  if length(v_nome) < 2 or length(v_nome) > 120 then raise exception 'Informe o seu nome.'; end if;
  if length(v_contato) < 3 or length(v_contato) > 60 then raise exception 'Informe um telefone ou ramal.'; end if;
  if p_foto_path is null or p_foto_path !~ '^publico/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$' then
    raise exception 'Envie uma foto do problema.';
  end if;
  if (select count(*) from chamados where ativo_id = a.id and canal = 'qr' and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'Este equipamento já recebeu vários chamados na última hora. A equipe de manutenção já foi avisada.';
  end if;
  if (select count(*) from chamados where company_id = a.company_id and canal = 'qr' and created_at > now() - interval '1 hour') >= 40 then
    raise exception 'Muitos chamados recebidos agora. Tente novamente em alguns minutos.';
  end if;
  insert into chamados (ativo_id, ativo_nome, ativo_codigo, bloco_id, bloco_nome, andar, sala, descricao_problema,
    status, solicitante_nome, telefone, company_id, canal, foto_path)
  values (a.id, a.nome, a.codigo_identificacao, a.bloco_id, v_predio, v_andar, v_sala,
    v_desc, 'Em análise', v_nome, v_contato, a.company_id, 'qr', p_foto_path)
  returning codigo into v_codigo;
  return jsonb_build_object('codigo', v_codigo);
end; $$;
revoke execute on function public.abrir_chamado_publico(uuid, text, text, text, text, text, text, text) from public;
grant execute on function public.abrir_chamado_publico(uuid, text, text, text, text, text, text, text) to anon, authenticated;
