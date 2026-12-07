-- Estoque abaixo do mínimo entra no e-mail "Avisos do dia" (dez/2026).
-- O aviso sai uma vez quando o material cai para o mínimo ou abaixo; só volta a avisar
-- depois que o estoque for reposto acima do mínimo e cair de novo.
alter table public.estoque add column if not exists aviso_baixo_enviado boolean not null default false;

create or replace function public.enfileirar_estoque_baixo()
returns integer language plpgsql security definer set search_path = public as $$
declare v_hoje date := (now() at time zone 'America/Sao_Paulo')::date; v_n integer;
begin
  -- repostos: libera para avisar de novo no futuro
  update estoque set aviso_baixo_enviado = false
  where aviso_baixo_enviado and not (coalesce(quantidade_minima, 0) > 0 and coalesce(quantidade_disponivel, 0) <= quantidade_minima);

  with baixos as (
    update estoque e set aviso_baixo_enviado = true
    where not e.aviso_baixo_enviado and e.company_id is not null
      and coalesce(e.quantidade_minima, 0) > 0 and coalesce(e.quantidade_disponivel, 0) <= e.quantidade_minima
      and exists (select 1 from materiais m where m.id = e.material_id and coalesce(m.categoria, '') <> 'Serviço')
    returning e.*
  )
  insert into email_fila (company_id, tipo, referencia, dados)
  select b.company_id, 'estoque', 'estoque:' || b.id || ':' || v_hoje,
         jsonb_build_object('material', m.descricao, 'codigo', m.codigo, 'unidade', m.unidade,
           'disponivel', b.quantidade_disponivel, 'minimo', b.quantidade_minima)
  from baixos b join materiais m on m.id = b.material_id
  on conflict do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end; $$;
revoke execute on function public.enfileirar_estoque_baixo() from public, anon, authenticated;

-- Roda junto com os outros avisos diários (08:05)
select cron.unschedule(jobid) from cron.job where jobname = 'emails-avisos-diarios';
select cron.schedule('emails-avisos-diarios', '5 11 * * *',
  $$select public.enfileirar_avisos_diarios(); select public.enfileirar_estoque_baixo();$$);
