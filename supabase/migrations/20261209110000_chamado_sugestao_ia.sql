-- Prioridade e tipo de serviço sugeridos pela IA quando um chamado é aberto.
-- O banco chama a função "classificar-chamado" logo após a abertura; ela grava
-- a sugestão no próprio chamado (sem passar por cima de prioridade escolhida à mão).

alter table public.chamados
  add column if not exists tipo_servico_sugerido text,
  add column if not exists ia_motivo text,
  add column if not exists ia_fonte text,
  add column if not exists ia_em timestamptz;

comment on column public.chamados.ia_fonte is 'ia | palavras — se a sugestão veio da IA ou do plano B por palavras-chave';

create or replace function public.trg_chamado_classificar()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.descricao_problema, '') = '' then return new; end if;
  begin
    perform net.http_post(
      url := 'https://tayxbbpyxbomiatbiirx.supabase.co/functions/v1/classificar-chamado',
      headers := jsonb_build_object('Content-Type', 'application/json',
        'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'emails_cron_secret')),
      body := jsonb_build_object('chamado_id', new.id),
      timeout_milliseconds := 30000);
  exception when others then
    -- Nunca impede a abertura do chamado
    null;
  end;
  return new;
end $$;

drop trigger if exists trg_chamado_classificar on public.chamados;
create trigger trg_chamado_classificar
  after insert on public.chamados
  for each row execute function public.trg_chamado_classificar();
