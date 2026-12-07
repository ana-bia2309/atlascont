-- Prazo por prioridade (SLA)
-- 1. Prazo para responder ao chamado (aceitar ou recusar), por prioridade
-- 2. Chamados ganham prioridade e "responder até"
-- 3. O.S. calcula o prazo de SLA no banco, para qualquer forma de criação
--    (tela, chamado, preventiva, celular). Usa a regra por tipo de serviço
--    quando existe; senão a regra geral da prioridade.

alter table public.prioridade_regras add column if not exists resposta_horas integer;
update public.prioridade_regras
   set resposta_horas = case prioridade when 'Crítica' then 2 when 'Alta' then 4 when 'Média' then 24 else 48 end
 where resposta_horas is null;

alter table public.chamados
  add column if not exists prioridade text,
  add column if not exists prioridade_origem text,
  add column if not exists sla_resposta_limite timestamptz;

comment on column public.chamados.prioridade_origem is 'padrao | ia | manual — quem definiu a prioridade';
comment on column public.chamados.sla_resposta_limite is 'Até quando a equipe deve aceitar ou recusar o chamado';

create index if not exists idx_chamados_sla_resposta on public.chamados (company_id, sla_resposta_limite) where status = 'Em análise';
create index if not exists idx_os_sla on public.ordens_servico (company_id, sla_prazo_limite);

-- Horas de SLA de uma O.S.: regra por tipo de serviço > regra da empresa > regra geral
create or replace function public.sla_horas(p_company uuid, p_tipo text, p_prioridade text)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(
    (select prazo_horas from sla_definicoes
      where company_id = p_company and tipo_servico = p_tipo and prioridade = p_prioridade limit 1),
    (select prazo_horas::numeric from prioridade_regras where company_id = p_company and prioridade = p_prioridade limit 1),
    (select prazo_horas::numeric from prioridade_regras where company_id is null and prioridade = p_prioridade limit 1)
  );
$$;

-- Horas para responder a um chamado
create or replace function public.resposta_horas(p_company uuid, p_prioridade text)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(
    (select resposta_horas::numeric from prioridade_regras where company_id = p_company and prioridade = p_prioridade limit 1),
    (select resposta_horas::numeric from prioridade_regras where company_id is null and prioridade = p_prioridade limit 1),
    case p_prioridade when 'Crítica' then 2 when 'Alta' then 4 when 'Média' then 24 else 48 end
  );
$$;

create or replace function public.trg_os_sla()
returns trigger language plpgsql security definer set search_path = public as $$
declare h numeric;
begin
  if new.prioridade is null or new.company_id is null then return new; end if;
  if tg_op = 'INSERT' then
    if new.sla_prazo_limite is not null then return new; end if;
  else
    -- prazo informado pela tela: respeita
    if new.sla_prazo_limite is distinct from old.sla_prazo_limite then return new; end if;
    -- nada que mude o prazo
    if old.sla_prazo_limite is not null
       and new.prioridade is not distinct from old.prioridade
       and new.tipo_servico is not distinct from old.tipo_servico then
      return new;
    end if;
  end if;
  h := public.sla_horas(new.company_id, new.tipo_servico, new.prioridade);
  if h is not null and h > 0 then
    new.sla_prazo_limite := coalesce(new.created_at, now()) + make_interval(secs => h * 3600);
  end if;
  return new;
end $$;

drop trigger if exists trg_os_sla on public.ordens_servico;
create trigger trg_os_sla
  before insert or update of prioridade, tipo_servico, sla_prazo_limite on public.ordens_servico
  for each row execute function public.trg_os_sla();

create or replace function public.trg_chamado_sla()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.prioridade is null or new.prioridade = '' then
    new.prioridade := 'Média';
    new.prioridade_origem := coalesce(new.prioridade_origem, 'padrao');
  end if;
  if tg_op = 'INSERT' or new.prioridade is distinct from old.prioridade or new.sla_resposta_limite is null then
    new.sla_resposta_limite := coalesce(new.created_at, now())
      + make_interval(secs => public.resposta_horas(new.company_id, new.prioridade) * 3600);
  end if;
  return new;
end $$;

drop trigger if exists trg_chamado_sla on public.chamados;
create trigger trg_chamado_sla
  before insert or update of prioridade on public.chamados
  for each row execute function public.trg_chamado_sla();

-- Preenche o que já existe
update public.chamados set prioridade = null where prioridade is null;
update public.chamados set prioridade_origem = 'padrao' where prioridade_origem is null;
update public.ordens_servico set prioridade = prioridade where sla_prazo_limite is null and prioridade is not null;

revoke execute on function public.sla_horas(uuid, text, text) from anon;
revoke execute on function public.resposta_horas(uuid, text) from anon;
