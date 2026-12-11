-- Aviso de aparelho novo também por e-mail.
-- Quando a conta entra por um aparelho novo, além do aviso no sino, entra na fila de e-mails
-- um aviso de segurança para o dono da conta, e a fila é processada na hora.

create or replace function public.registrar_aparelho(p_chave text, p_descricao text)
returns boolean language plpgsql security definer set search_path to 'public' as $$
declare
  v_uid uuid := auth.uid();
  v_primeiro boolean;
  v_id uuid;
  v_desc text := left(coalesce(nullif(p_descricao, ''), 'Aparelho'), 120);
  v_perfil record;
begin
  if v_uid is null or p_chave is null or length(p_chave) not between 8 and 100 then
    return false;
  end if;
  -- A conta compartilhada da demonstração não é acompanhada
  if exists (select 1 from demo_config d where d.visitante_user_id = v_uid) then
    return false;
  end if;

  update aparelhos_conhecidos
     set ultimo_acesso = now(), descricao = left(coalesce(nullif(p_descricao, ''), descricao), 120)
   where user_id = v_uid and chave = p_chave;
  if found then return false; end if;

  v_primeiro := not exists (select 1 from aparelhos_conhecidos where user_id = v_uid);
  insert into aparelhos_conhecidos (user_id, chave, descricao, aviso_pendente)
  values (v_uid, p_chave, v_desc, not v_primeiro)
  on conflict (user_id, chave) do nothing
  returning id into v_id;

  if v_id is null or v_primeiro then
    return false;
  end if;

  -- E-mail de segurança para o dono da conta
  select p.nome, coalesce(nullif(p.email, ''), u.email) as email, p.company_id
    into v_perfil
    from auth.users u left join profiles p on p.user_id = u.id
   where u.id = v_uid
   limit 1;
  if v_perfil.company_id is not null and v_perfil.email is not null then
    insert into email_fila (company_id, tipo, referencia, dados)
    values (v_perfil.company_id, 'acesso_novo', v_id::text, jsonb_build_object(
      'para', v_perfil.email, 'nome', v_perfil.nome, 'descricao', v_desc, 'quando', now()
    ))
    on conflict (tipo, referencia) do nothing;

    -- Processa a fila agora, sem esperar o agendador de 10 minutos
    begin
      perform net.http_post(
        url := 'https://tayxbbpyxbomiatbiirx.supabase.co/functions/v1/emails-automaticos',
        headers := jsonb_build_object('Content-Type', 'application/json',
          'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'emails_cron_secret')),
        body := jsonb_build_object('acao', 'processar'),
        timeout_milliseconds := 30000
      );
    exception when others then
      null; -- se falhar, o agendador envia em até 10 minutos
    end;
  end if;

  return true;
end; $$;
revoke all on function public.registrar_aparelho(text, text) from public, anon;
grant execute on function public.registrar_aparelho(text, text) to authenticated;
